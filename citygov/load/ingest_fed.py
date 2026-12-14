#!/usr/bin/env python3
"""Ingest federal laws into law+article from files fetched from the official
Fedlex filestore, and optionally dump a JSON per law as mapping input.
Article numbers and headings are read from the actual file: from the PDF
(extract_law.py --index), or — when the path ends in .xml — from the Fedlex XML
(Akoma Ntoso) of the same consolidated edition, where every <article> carries its
number and heading; footnotes are dropped and repealed articles («Aufgehoben») are
not citable and skipped. The PDF index of some laws glues footnote numbers to the
article number («Art. 1417» for Art. 14 + note 17) and misses articles whose heading
stands on the next line: use the XML there. Rows get last_checked='verified' because
Fedlex is the official source. Writes go staging -> validate -> swap.
--manifest <file>: the manifest a Fedlex download wrote ({SR: {eli, titel, kurz, stand, abgerufen}});
the law row then names its edition in source_note («Fedlex SR …, <url> (Fassung d.m.yyyy, abgerufen …)»,
read by gesetz_stand.py), and an empty title/short title in the spec is taken from it; the file of the
spec must be the file the manifest describes (dateien.xml/pdf sha256), else the run stops. Without any
short title the abbreviation in the title's parentheses is used («… (ArGV 3) (Gesundheitsschutz)» ->
«ArGV 3», «(…; AMBV)» -> «AMBV», never «mit Anhang» or a subtitle); none found -> no short title.
--bereinigen: after the upsert, an article of the law that the file no longer has (an annex article or
a misread number of an earlier run) is deleted when no row of the databank refers to it (every declared
foreign key to article and every column named …article_id); one that is referred to stays and is named.
A row with the same number on another level (a cantonal SHR equal to an SR number) is never touched.

    python3 scripts/ingest_fed.py <SR>=<pdf_or_xml_path>=<title>=<short> [...] [--out <dir>] [--manifest <file>] [--bereinigen]
"""
import hashlib, json, os, re, shutil, subprocess, sys
from citygov.core.common import DB_PATH, ROOT, connect
from citygov.checks.validate_db import validate

HERE = os.path.join(ROOT, "scripts")   # runs scripts/extract_law.py, as before the move
ART = re.compile(r"^\s*\d+:\s*((?:Art\.|§)\s*[\w.]+[a-z]?)\s+(.+?)\s*$")
DATEY = re.compile(r"\d{2}\.\d{2}\.\d{4}")


def articles(path):
    try:
        out = subprocess.run(["python3", os.path.join(HERE, "extract_law.py"), path, "--index"],
                             capture_output=True, text=True, timeout=120).stdout
    except Exception:
        return []
    arts, seen = [], set()
    for ln in out.splitlines():
        m = ART.match(ln)
        if not m:
            continue
        no, head = re.sub(r"\s+", " ", m.group(1).strip()), m.group(2).strip()
        if DATEY.search(ln) or len(head) < 3 or not re.search(r"[A-Za-zÄÖÜäöü]{3,}", head) or no in seen:
            continue
        seen.add(no)
        arts.append({"no": no, "heading": head[:120]})
    return arts


def xml_struktur(path):
    """({article eId in <body>}, {article eId: margin heading}) of a Fedlex Akoma-Ntoso XML. The body
    holds the act; an annex (<doc name="annex…"> after it) has its own article numbers (the FZA, SR
    0.142.112.681: Annex I Art. 26–34 are no articles of the agreement). Many acts (SchKG, NHG, VStrR …)
    put the Randtitel on the enclosing <level fedlex:role="marginal"><heading>, not inside <article>:
    every article directly in such a level gets the heading of the innermost one."""
    import xml.etree.ElementTree as ET
    root = ET.parse(path).getroot()
    loc = lambda e: e.tag.rsplit("}", 1)[-1]
    body = next((e for e in root.iter() if loc(e) == "body"), None)
    im_body = {a.get("eId") for a in body.iter() if loc(a) == "article"} if body is not None else set()
    rand = {}

    def text_ohne_noten(e):
        """The text of an element without its footnotes (<authorialNote>); <br/> reads as a space."""
        teile = [e.text or ""]
        for k in e:
            if loc(k) == "br":
                teile.append(" ")
            elif loc(k) != "authorialNote":
                teile.append(text_ohne_noten(k))
            teile.append(k.tail or "")
        return "".join(teile)

    def gehe(e, randtitel):
        for k in e:
            if loc(k) == "level" and any(v == "marginal" for n, v in k.attrib.items() if n.endswith("role")):
                h = next((x for x in k if loc(x) == "heading"), None)
                t = re.sub(r"\s+", " ", text_ohne_noten(h)).strip() if h is not None else ""
                gehe(k, t or randtitel)
            elif loc(k) == "article":
                if randtitel:
                    rand[k.get("eId")] = randtitel
            else:
                gehe(k, randtitel)
    gehe(root, None)
    return im_body, rand


def articles_xml(path):
    """[{no, heading}] from a Fedlex Akoma-Ntoso XML: the <num> and <heading> of every
    <article> of the act's body (annexes and the final/transitional provisions «disp_…» excluded), footnotes (<authorialNote>) removed; an article
    without its own heading takes the Randtitel of its enclosing marginal level (xml_struktur), only
    then its first words; a repealed article and a renumbering stub without text are skipped. Inline
    tags join without a space, so «<b>Art. 66</b><i>a</i>» is «Art. 66a»; «<b>Art.</b><b>76</b><i>a</i>»
    is normalised to «Art. 76a»."""
    import html as H
    im_body, rand = xml_struktur(path)
    with open(path, encoding="utf-8") as fh:
        x = fh.read()
    x = re.sub(r"<authorialNote\b.*?</authorialNote>", "", x, flags=re.S)
    # inline tags (bold, italic, superscript «bis») join without a space, block tags with one
    inline = lambda s: re.sub(r"</?(?:b|i|sup|sub|span|em|strong|inline)\b[^>]*>", "", s or "")
    txt = lambda s: re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", inline(s)))).strip()
    arts, seen = [], set()
    for m in re.finditer(r"<article\b([^>]*)>(.*?)</article>", x, re.S):
        eid = re.search(r'\beId="([^"]*)"', m.group(1))
        if im_body and (not eid or eid.group(1) not in im_body):
            continue                                              # an annex article
        if eid and eid.group(1).startswith("disp"):
            continue        # final/transitional provisions (ZGB Schlusstitel and the earlier wording it reproduces,
                            # OR Schlussbestimmungen): they number from Art. 1 again — a repealed article of the act
                            # must not be filled with a same-numbered provision there (ZGB Art. 180, 9a, 10 …)
        body = m.group(2)
        num = re.search(r"<num\b[^>]*>(.*?)</num>", body, re.S)
        # «Art. 66 a» (inline tags read as spaces) would fail the pattern and drop every lettered article
        no = re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", "", num.group(1)))).strip() if num else ""
        no = re.sub(r"^(Art\.|§)\s*", r"\1 ", no)                  # «Art.76a» -> «Art. 76a»
        # «Art. 1.01»: a few treaty-based ordinances number by chapter (SR 747.223.1)
        if not re.fullmatch(r"(Art\.|§)\s*\d+(\.\d+)?[a-z]*(\s*(bis|ter|quater|quinquies|sexies|septies|octies))?", no):
            continue
        rest = body[num.end():] if num else body
        if re.fullmatch(r"\s*(…|\.\.\.)?\s*Aufgehoben\.?\s*", txt(re.sub(r"<heading\b.*?</heading>", "", rest, flags=re.S))):
            continue
        hd = re.search(r"<heading\b[^>]*>(.*?)</heading>", body, re.S)
        head = txt(hd.group(1)) if hd else ""
        if not head:
            inhalt = txt(re.sub(r"<num\b.*?</num>", "", rest, flags=re.S))
            if not inhalt:
                continue    # a renumbering stub («Art. 220a», only a footnote «Heute: Art. 205bbis»): no article,
                            # also when its marginal level has a Randtitel (SchKG Art. 25, 29, 47, 350: repealed)
            if eid and eid.group(1) in rand:                       # the Randtitel of the enclosing level
                head = rand[eid.group(1)]
            # an article without any heading: the first words of its text stand in
            head = head or inhalt[:80]
        no = re.sub(r"\s+", " ", no)
        if no in seen:
            continue
        seen.add(no)
        arts.append({"no": no, "heading": head[:120]})
    return arts


def verweise_auf_artikel(c):
    """[(table, column)] of every column that refers to article.id: the declared foreign keys and every
    column named article_id / *_article_id (some older tables declare none)."""
    out = set()
    for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type='table'"):
        for fk in c.execute(f"PRAGMA foreign_key_list({t})"):
            if fk[2] == "article":
                out.add((t, fk[3]))
        for col in c.execute(f"PRAGMA table_info({t})"):
            if t != "article" and (col[1] == "article_id" or col[1].endswith("_article_id")):
                out.add((t, col[1]))
    return sorted(out)


def kurz_aus_titel(title):
    """The abbreviation in the parentheses of a federal title, the last one that is one; None otherwise.
    An abbreviation: one word of at most 15 characters with at least two capitals, optionally a number
    («ArGV 3»); the last part after «;» or «,» of a parenthesis («Arzneimittel-Bewilligungsverordnung;
    AMBV»); «(mit Anhang)», «(Gesundheitsschutz)», «(Istanbul-Konvention)» are no abbreviations."""
    for inhalt in reversed(re.findall(r"\(([^()]*)\)", title or "")):
        teil = re.split(r"[;,]", inhalt)[-1].strip()
        if re.fullmatch(r"[A-ZÄÖÜ][\wÄÖÜäöüß.\-/]*(?: \d+[a-z]?)?", teil) and len(teil) <= 15 \
                and sum(ch.isupper() for ch in teil) >= 2:
            return teil
    return None


def main():
    outdir = None
    if "--out" in sys.argv:
        outdir = sys.argv[sys.argv.index("--out") + 1]
        os.makedirs(outdir, exist_ok=True)
    specs = [a for a in sys.argv[1:] if "=" in a and not a.startswith("--")]
    manifest = json.load(open(sys.argv[sys.argv.index("--manifest") + 1], encoding="utf-8")) \
        if "--manifest" in sys.argv else {}
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    nl = na = nw = 0
    for spec in specs:
        sr, path, title, short = (spec.split("=", 3) + ["", "", ""])[:4]
        m = manifest.get(sr) or {}
        title, short = title or m.get("titel") or "", short or m.get("kurz") or ""
        slug_von = short or f"sr-{sr}"
        if not short and title:
            short = kurz_aus_titel(title) or ""
        if m.get("dateien"):
            art = "xml" if path.lower().endswith(".xml") else "pdf"
            soll = (m["dateien"].get(art) or {}).get("sha256")
            ist = hashlib.sha256(open(path, "rb").read()).hexdigest()
            if not soll or soll != ist:
                c.close(); os.remove(st)
                sys.exit(f"ABBRUCH: SR {sr}: {path} ist nicht die {art}-Datei des Manifests (sha256) — nichts geschrieben")
        note = None
        if m.get("eli") and m.get("stand"):
            y, mo, d = m["stand"].split("-")
            note = (f"Fedlex SR {sr}, https://www.fedlex.admin.ch/{m['eli']}/de "
                    f"(Fassung {int(d)}.{int(mo)}.{y}, abgerufen {m.get('abgerufen', '')}).")
        anders = c.execute("SELECT id, jurisdiction_level FROM law WHERE sr_number=? AND jurisdiction_level<>'federal'",
                           [sr]).fetchone()
        if anders:
            print(f"  SR {sr}: the number belongs to law {anders['id']} ({anders['jurisdiction_level']}) — skipped")
            continue
        arts = articles_xml(path) if path.lower().endswith(".xml") else articles(path)
        if not arts:
            print(f"  SR {sr}: no articles (skipped)")
            continue
        r = c.execute("SELECT id FROM law WHERE sr_number=? AND jurisdiction_level='federal'", [sr]).fetchone()
        if r:
            lid = r["id"]
            if note:
                c.execute("UPDATE law SET source_note=? WHERE id=?", [note, lid])
        else:
            slug = re.sub(r"[^a-z0-9]+", "-", slug_von.lower())[:60].strip("-")
            if c.execute("SELECT 1 FROM law WHERE slug=?", [slug]).fetchone():
                slug = re.sub(r"[^a-z0-9]+", "-", f"sr-{sr}")
            c.execute("INSERT INTO law(slug,title,short_title,jurisdiction_level,sr_number,source_note,last_checked) "
                      "VALUES(?,?,?,?,?,?,?)", [slug, title, short or None, "federal", sr, note, "verified"])
            lid = c.execute("SELECT id FROM law WHERE slug=?", [slug]).fetchone()["id"]
            nl += 1
        for a in arts:
            ex = c.execute("SELECT id FROM article WHERE law_id=? AND article_no=?", [lid, a["no"]]).fetchone()
            if ex:
                c.execute("UPDATE article SET heading=?, last_checked='verified' WHERE id=?", [a["heading"], ex["id"]])
            else:
                c.execute("INSERT INTO article(law_id,article_no,heading,last_checked) VALUES(?,?,?,'verified')",
                          [lid, a["no"], a["heading"]])
                na += 1
        if "--bereinigen" in sys.argv:
            nos = {a["no"] for a in arts}
            ref = verweise_auf_artikel(c)
            for r in c.execute("SELECT id, article_no FROM article WHERE law_id=?", [lid]).fetchall():
                if r["article_no"] in nos:
                    continue
                belegt = [f"{t}.{k}" for t, k in ref
                          if c.execute(f"SELECT 1 FROM {t} WHERE {k}=? LIMIT 1", [r["id"]]).fetchone()]
                if belegt:
                    print(f"  SR {sr}: {r['article_no']} fehlt in der Datei, bleibt (verwiesen von {', '.join(belegt)})")
                else:
                    c.execute("DELETE FROM article WHERE id=?", [r["id"]])
                    nw += 1
                    print(f"  SR {sr}: {r['article_no']} fehlt in der Datei — entfernt")
        if outdir:
            json.dump({"cref": "SR " + sr, "title": title, "stand": "Fedlex", "articles": arts},
                      open(os.path.join(outdir, sr + ".json"), "w"), ensure_ascii=False)
        print(f"  SR {sr}: {len(arts)} articles ({title[:44]})")
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    print(f"ingested: +{nl} federal laws, +{na} articles" + (f", {nw} articles removed" if nw else ""))


if __name__ == "__main__":
    main()
