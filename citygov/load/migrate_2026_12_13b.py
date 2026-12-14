#!/usr/bin/env python3
"""DVSH-Abgleich 2026-12-13, legal bases (the citations of Appendix A and the fields never judged),
with its evidence, applied staging -> validate -> swap. Idempotent: a second run changes nothing,
reports «nichts zu tun» and leaves citygov.db untouched.

The owner decided on 2026-12-13 that the legal bases the DVSH names are correct and the databank
follows them («Nothing in the DVSH should change»; «only our dashboard should change»). The DVSH
comparison of that day left 454 reviewed legal-basis findings (docs/abgleich_2026-12-13.md, 3.3 and
Appendix A) and 1,112 data fields in 99 Formulare with no legal-basis verdict at all (Appendix D).
After the laws the DVSH names were ingested (ingest_fed.py, ingest_laws.py, ingest_eu.py), a panel —
one judge per pack of services with all their Formulare, a sceptical second review of every pack —
judged every never-judged field and acted on every finding, reading each article in the official
text; the adjudicated result is quellen/korrekturen/zitate_abgleich_2026-12-13.json:

  per field: the citations to remove, the citations to add (each with a verbatim quote from the
  article), the basis verdict where no article governs the field (aufgabe / ohne / offen with the
  reason, or «zu ermitteln» when the governing law is not in the databank), a category of
  besonders schützenswerte Personendaten where the field carries none yet, and the second review;
  per finding of the comparison: what became of it.

Gates (those of migrate_2026_11_05c.py, widened to EU law and to «offen» / «zu ermitteln»):
  * the field is the recorded one (id, Formular, name);
  * a citation to add is an ingested article (last_checked «Gesetze-PDF …» or «verified», the proof
    gate of load_field_legal.py), unique for its reference «SHR …» / «SR …» (federal only) /
    «CELEX …», whose text in the official file holds the recorded quote (artikeltexte(): cantonal
    PDF as migrate_2026_11_05b.artikeltext reads it; federal: only the article in the Fedlex XML next to
    the PDF — an article it lacks or has without text (repealed) carries no citation; the PDF texts,
    incl. fussnote_artikel() for a number line with its footnote mark glued on («Art. 285363»), only
    for a law without an XML file; EU: the article in the Cellar XHTML);
  * a citation to remove names an ingested article — or one listed in «bereinigte_artikel» (deleted
    by ingest_fed --bereinigen after its last citation was removed; the removal is then a no-op);
  * a field left without a citation has basis_typ aufgabe/ohne/offen and a reason of 8–240
    characters that says «Datum» only where quellen/wortwahl_datum.json keeps it as a calendar
    date («behalten») — or no basis_typ at all («zu ermitteln»), allowed only when the entry names
    the governing law in gesetz_fehlt and the text names no ingested law (number, short title, title);
    never no_basis then;
  * a field with a citation is basis_typ «artikel» (reason cleared, no_basis 0);
  * a sensitive category is a key of labels.SENS with evidence and is only set on a field without
    one (a curated mark is never overwritten, as load_sensitiv.py);
  * the DVSH harvest tables are not touched (hash before = after).
The second review of every changed field is recorded in panel_review (kind 'basis', bestaetigt /
geaendert), replacing an earlier review that judged the old basis.
Afterwards scripts/extract_quotes.py (the texts of the newly cited articles) and scripts/gesetz_stand.py.

    python3 scripts/migrate_2026_12_13b.py [--pruefen]
        --pruefen: the gates only, nothing written (what a run would do)
"""
import hashlib
import json
import os
import re
import shutil
import sys

from citygov.core.common import ROOT, DB_PATH, connect
from citygov.core.labels import SENS
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_11_05b import artikeltext as pdf_artikeltext, gesetzestext, join_hyph, norm
from citygov.load.migrate_2026_11_05c import PANEL_REVIEW
from citygov.load.extract_quotes import xml_spans
from citygov.domain.wortwahl import lade as wortwahl_lade

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "zitate_abgleich_2026-12-13.json")
EU_DIR = os.path.join(ROOT, "..", "Gesetze", "EU")
BUND_DIR = os.path.join(ROOT, "..", "Gesetze", "Bund")
BASIS = {"aufgabe", "ohne", "offen"}
_eu = {}
_xml = {}


def ziel(c, ref, no):
    """(article id, last_checked) of the one ingested article «SHR …» / «SR …» / «CELEX …» + number, else None."""
    if ref.startswith("SHR "):
        sql, key = "l.cantonal_ref=?", ref
    elif ref.startswith("SR "):
        sql, key = "l.jurisdiction_level='federal' AND l.sr_number=?", ref[3:]
    elif ref.startswith("CELEX "):
        sql, key = "l.jurisdiction_level='eu' AND l.celex=?", ref[6:]
    else:
        return None
    r = c.execute(f"SELECT a.id, a.last_checked FROM article a JOIN law l ON l.id=a.law_id WHERE {sql} "
                  "AND a.article_no=? AND (a.last_checked LIKE 'Gesetze-PDF%' OR a.last_checked='verified')",
                  [key, no]).fetchall()
    return tuple(r[0]) if len(r) == 1 else None


# the text of a Fedlex footnote at the foot of the page («363 Fassung gemäss …», «270 SR 831.10»); a line
# of any other shape never counts as the footnote of a glued number (fails closed)
FUSSNOTE = re.compile(r"^(\d{1,4})\s+(?:Fassung|Eingefügt|Aufgehoben|Berichtigt|Berichtigung|Ausdruck|Bezeichnung|"
                      r"Heute|Siehe|Gemäss|Ursprünglich|Die Berichtigung|Die Änderung|SR\b|AS\b|BBl\b|\[AS)")
ARTZEILE = re.compile(r"^Art\. \d+(?:\.\d+)*[a-z]*(?:\s|$|\d)")


def fussnote_artikel(ref, no):
    """A federal article whose number line in the Fedlex PDF text carries its footnote mark glued on
    («Art. 285363» = Art. 285 with footnote 363, the superscript lost in the text layer): the line
    «Art. <number><digits>» counts only when the footnote «<digits> Fassung gemäss …» (FUSSNOTE) follows
    within 120 lines (the same page) and exactly one such line exists; the article ends at the next
    article line, glued or not, dotted numbers included. None otherwise."""
    L = gesetzestext(ref)
    num = re.escape(no.split(None, 1)[1])
    treffer = []
    for i, ln in enumerate(L):
        m = re.match(rf"^Art\. {num}(\d{{1,4}})(\s|$)", ln.strip())
        if not m:
            continue
        for j in range(i + 1, min(len(L), i + 120)):
            fm = FUSSNOTE.match(L[j].strip())
            if fm and fm.group(1) == m.group(1):
                treffer.append(i)
                break
    if len(treffer) != 1:
        return None
    s = treffer[0]
    e = next((i for i in range(s + 1, len(L)) if ARTZEILE.match(L[i].strip())), len(L))
    return norm(join_hyph(L[s:e]))


def vgl(s):
    """norm() for comparing a quote with an official text: the Fedlex XML sets some hyphens as U+2011
    (non-breaking) or U+2010 and may carry soft hyphens; they compare as «-» / nothing."""
    return norm((s or "").replace("\u2011", "-").replace("\u2010", "-").replace("\u00ad", ""))


def xml_artikel(sr, no):
    """The normalised text of a federal article in the Fedlex XML next to the PDF; None without one."""
    if sr not in _xml:
        p = os.path.join(BUND_DIR, sr + ".xml")
        _xml[sr] = xml_spans(p, cap=None) if os.path.exists(p) else {}
    t = _xml[sr].get(no)
    return vgl(t) if t else None


def artikeltexte(ref, no):
    """The normalised texts of one article in the official files; [] when not found. Federal: where the
    Fedlex XML of the law lies next to its PDF, ONLY the XML article counts — a PDF text runs past
    lettered articles whose number carries a glued footnote mark («Art. 41a59») and takes in marginal
    headings of the next article, footnotes and page headers; an article the XML does not have, or has
    without text (repealed: <num> with an «Aufgehoben» note only), yields [] and cannot carry a citation.
    Only without an XML file: the PDF texts (plain reader, fussnote_artikel())."""
    if not ref.startswith("SR "):
        return [vgl(t) for t in [artikeltext(ref, no)] if t]
    if os.path.exists(os.path.join(BUND_DIR, ref[3:] + ".xml")):
        x = xml_artikel(ref[3:], no)
        return [x] if x else []
    return [vgl(t) for t in [artikeltext(ref, no), fussnote_artikel(ref, no)] if t]


def artikeltext(ref, no):
    """The normalised text of one article in the official file; None when it is not found."""
    if ref.startswith("CELEX "):
        from citygov.load.ingest_eu import artikel
        celex = ref[6:]
        if celex not in _eu:
            p = os.path.join(EU_DIR, celex + ".xhtml")
            _eu[celex] = {a["no"]: a for a in artikel(p)} if os.path.exists(p) else {}
        a = _eu[celex].get(no)
        return norm(f"{a['heading']} {a['text']}") if a else None
    return pdf_artikeltext(ref, no)


_NUMMER = re.compile(r"\b(SHR|SR|CELEX)(?:[\s-]*Nr\.?)?[\s:]*([0-9][0-9A-Z.]*[0-9A-Z])")


def gesetz_fehlt_pruefen(c, text):
    """«zu ermitteln» only when the governing law is NOT ingested: the entry names it (gesetz_fehlt, with
    «SR …» / «SHR …» / «CELEX …» where it has a number, else its title). Refused when the text names an
    ingested law in any of these ways: its number (also «SR-Nr. 142.20», «SR142.20», «CELEX:3…»), its short
    title as a word («StGB Art. 79b»), or its title (compared case-insensitively over all of Unicode, with
    or without the abbreviation in parentheses). Fails closed: a text that also mentions an ingested law
    in passing must be reworded. Returns the error text, or None when the entry passes."""
    text = re.sub(r"\s+", " ", (text or "")).strip()
    if not text:
        return "«zu ermitteln» braucht gesetz_fehlt: den massgebenden, nicht eingelesenen Erlass"
    for art, nr in _NUMMER.findall(text):
        sql = {"SHR": ("cantonal_ref=?", "SHR " + nr), "SR": ("jurisdiction_level='federal' AND sr_number=?", nr),
               "CELEX": ("celex=?", nr)}[art]
        lid = c.execute(f"SELECT id FROM law WHERE {sql[0]}", [sql[1]]).fetchone()
        if lid:
            return f"gesetz_fehlt nennt {art} {nr}, das als law {lid[0]} eingelesen ist — zitieren oder basis_typ setzen"
    klein = text.casefold()
    for lid, titel, kurz in c.execute("SELECT id, title, short_title FROM law"):
        if kurz and len(kurz) >= 2 and re.search(rf"(?<![\w-]){re.escape(kurz)}(?![\w-])", text):
            return f"gesetz_fehlt nennt «{kurz}» (law {lid}, eingelesen) — zitieren oder basis_typ setzen"
        for t in {titel or "", re.sub(r"\s*\([^)]*\)\s*$", "", titel or "")}:
            t = re.sub(r"\s+", " ", t).strip().casefold()
            if len(t) >= 12 and (t in klein or (len(klein) >= max(12, 0.8 * len(t)) and klein in t)):
                return f"gesetz_fehlt nennt den Titel von law {lid} (eingelesen) — zitieren oder basis_typ setzen"
    return None


def dvsh_hash(c):
    h = hashlib.sha256()
    for t in ("dvsh_service", "dvsh_organisation"):
        for r in c.execute(f"SELECT * FROM {t} ORDER BY 1"):
            h.update(repr(tuple(r)).encode())
    return h.hexdigest()


def pruefen(c, beleg):
    """[(field id, removals, additions, basis or None, sensitive or None, review)] after every gate, and the errors."""
    tun, fehler = [], []
    datum_behalten = wortwahl_lade()[1]     # texts in which «Datum» is a calendar date (reviewed)
    # articles deleted after their last citation was removed (ingest_fed --bereinigen: the official file has
    # no such article); removing a citation of one of them is then a no-op, any other missing target an error
    bereinigt = {(x["cref"], x["article_no"]) for x in beleg.get("bereinigte_artikel") or []}
    for f in beleg["felder"]:
        did, wo = f["data_field_id"], f"Datenfeld {f['data_field_id']}"
        r = c.execute("SELECT form_id, name, basis_typ, basis_begruendung, no_basis, sensitive FROM data_field "
                      "WHERE id=?", [did]).fetchone()
        if r is None or (r["form_id"], r["name"]) != (f["form_id"], f["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        hat = {row[0] for row in c.execute("SELECT article_id FROM data_field_legal_basis WHERE data_field_id=?", [did])}
        weg = []
        for t in f.get("entfernen") or []:
            hit = ziel(c, t["cref"], t["article_no"])
            if not hit and (t["cref"], t["article_no"]) in bereinigt:
                continue
            if not hit:
                fehler.append(f"{wo}: zu entfernen {t['cref']} {t['article_no']} ist kein eingelesener Artikel"); continue
            if hit[0] in hat:
                weg.append(hit[0])
        dazu = []
        for t in f.get("hinzu") or []:
            hit = ziel(c, t["cref"], t["article_no"])
            if not hit:
                fehler.append(f"{wo}: Ziel {t['cref']} {t['article_no']} nicht eingelesen oder nicht eindeutig"); continue
            texte = artikeltexte(t["cref"], t["article_no"])
            if not t.get("beleg") or not any(vgl(t["beleg"]) in x for x in texte):
                fehler.append(f"{wo}: das Zitat «{(t.get('beleg') or '')[:50]}…» steht nicht in {t['cref']} {t['article_no']}")
                continue
            if hit[0] not in hat and hit not in dazu:
                dazu.append(hit)
        rest = (hat - set(weg)) | {h[0] for h in dazu}
        basis = None
        bt, why = f.get("basis_typ"), (f.get("begruendung") or "").strip()
        if not rest:
            if bt is None:                                        # «zu ermitteln»: the governing law is not ingested
                fehlt = gesetz_fehlt_pruefen(c, f.get("gesetz_fehlt"))
                if fehlt:
                    fehler.append(f"{wo}: {fehlt}"); continue
                if (r["basis_typ"], r["basis_begruendung"], r["no_basis"]) != (None, None, 0):
                    basis = (None, None)
            elif bt not in BASIS or not 8 <= len(why) <= 240:
                fehler.append(f"{wo}: ohne Zitat braucht es basis_typ aufgabe/ohne/offen und eine Begründung"); continue
            elif re.search(r"\bDatums?\b", why) and why not in datum_behalten:
                fehler.append(f"{wo}: die Begründung sagt «Datum» ohne Urteil in quellen/wortwahl_datum.json"); continue
            elif (r["basis_typ"], r["basis_begruendung"], r["no_basis"]) != (bt, why, 1):
                basis = (bt, why)
        elif bt not in (None, "artikel"):
            fehler.append(f"{wo}: hat ein Zitat, basis_typ muss «artikel» sein"); continue
        elif r["basis_typ"] != "artikel" or r["basis_begruendung"] is not None or r["no_basis"] != 0:
            basis = ("artikel", None)
        review = f.get("zweitpruefung")
        if review and (review.get("urteil") not in ("bestaetigt", "geaendert") or not (review.get("grund") or "").strip()):
            fehler.append(f"{wo}: Zweitprüfung braucht urteil bestaetigt/geaendert und einen Grund"); continue
        sens = None
        s = f.get("sensitiv")
        if s and s.get("kategorie"):
            if s["kategorie"] not in SENS or not (s.get("beleg") or "").strip():
                fehler.append(f"{wo}: Kategorie {s['kategorie']!r} unbekannt oder ohne Beleg"); continue
            if r["sensitive"] is None:
                sens = s["kategorie"]
        if not (weg or dazu or basis or sens):
            continue
        tun.append((did, weg, dazu, basis, sens, review))
    return tun, fehler


def anwenden(c, tun):
    c.execute(PANEL_REVIEW)
    n = {"felder": 0, "hinzu": 0, "entfernt": 0, "artikel": 0, "aufgabe": 0, "ohne": 0, "offen": 0,
         "zu_ermitteln": 0, "sensitiv": 0}
    for did, weg, dazu, basis, sens, review in tun:
        for aid, lc in dazu:
            c.execute("INSERT INTO data_field_legal_basis(data_field_id, article_id, last_checked, relation) "
                      "VALUES(?,?,?,?)", [did, aid, lc, "requires"])
        c.executemany("DELETE FROM data_field_legal_basis WHERE data_field_id=? AND article_id=?",
                      [[did, aid] for aid in weg])
        n["hinzu"] += len(dazu); n["entfernt"] += len(weg)
        if basis and basis[0] == "artikel":
            c.execute("UPDATE data_field SET basis_typ='artikel', basis_begruendung=NULL, no_basis=0 WHERE id=?", [did])
            n["artikel"] += 1
        elif basis and basis[0] is None:
            c.execute("UPDATE data_field SET basis_typ=NULL, basis_begruendung=NULL, no_basis=0 WHERE id=?", [did])
            n["zu_ermitteln"] += 1
        elif basis:
            c.execute("UPDATE data_field SET basis_typ=?, basis_begruendung=?, no_basis=1 WHERE id=?",
                      [basis[0], basis[1], did])
            n[basis[0]] += 1
        if (basis or weg or dazu) and review:
            # the second review of the new verdict replaces an earlier one (which judged the old basis)
            c.execute("INSERT OR REPLACE INTO panel_review(kind, item_id, urteil, grund) VALUES('basis',?,?,?)",
                      [did, review["urteil"], review["grund"][:380]])
        if sens:
            c.execute("UPDATE data_field SET sensitive=? WHERE id=? AND sensitive IS NULL", [sens, did])
            n["sensitiv"] += 1
        n["felder"] += 1
    return n


def main():
    with open(BELEG, encoding="utf-8") as fh:
        beleg = json.load(fh)
    c = connect(DB_PATH)
    vorher = dvsh_hash(c)
    tun, fehler = pruefen(c, beleg)
    c.close()
    if fehler:
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    if not tun:
        print("Rechtsgrundlagen nach dem DVSH-Abgleich 2026-12-13: nichts zu tun — citygov.db unverändert")
        return
    if "--pruefen" in sys.argv:
        print(f"Gate bestanden: {len(tun)} Datenfelder würden geändert "
              f"(+{sum(len(t[2]) for t in tun)} / −{sum(len(t[1]) for t in tun)} Zitate) — nichts geschrieben")
        return
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n = anwenden(c, tun)
    c.commit()
    if dvsh_hash(c) != vorher:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — die DVSH-Tabellen hätten sich geändert; nichts geschrieben")
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st)
        sys.exit("ABBRUCH — Validierung, nichts geschrieben:\n  " + "\n  ".join(errs[:10]))
    os.replace(st, DB_PATH)
    print(f"Rechtsgrundlagen nach dem DVSH-Abgleich 2026-12-13: {n} — danach scripts/extract_quotes.py "
          "und scripts/gesetz_stand.py")


if __name__ == "__main__":
    main()
