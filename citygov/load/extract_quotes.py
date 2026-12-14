#!/usr/bin/env python3
"""Fill article.text_excerpt with the real text of every article cited by a
data_field_legal_basis row (and of every other article that already holds a text), copied
mechanically from the official law file — no judgement involved, so the
never-type-a-citation-from-memory rule holds.

Where the text comes from
  federal    the Fedlex XML <SR>.xml next to the PDF (xml_spans): exact article borders, footnotes
             marked as such (<authorialNote>). Only an XML of the edition the PDF states counts
             (xml_stand); without one the PDF is read.
  cantonal   the PDF of inventory/gesetze_index.json (pypdf), page by page.
  EU         the Cellar XHTML ../Gesetze/EU/<CELEX>.xhtml, read by ingest_eu.artikel (heading and
             text of the article, the annexes excluded).

Reading a PDF. rumpf() first takes off what a page prints around the text: the running header, the
page number, the footnotes and, cantonal, the mark «1)» in the text a footnote belongs to. Until
2026-12-14 only repeating header lines went, so 476 federal quotes carried footnotes in the middle of
a sentence (KVG Art. 39 «… gewährleisten; 112 Fassung gemäss Ziff. I des BG …») and cantonal ones
«2)SR 455.1. 3 455.200 Kanton Schaffhausen». spans_aus_zeilen() then splits the lines into articles at
'Art. N' / '§ N' headings. Extracted headings often have footnote counters glued onto the
number (e.g. 'Art. 91' comes out as 'Art. 911'); since article numbers only
increase within a law, deglue() recovers the real number. A line that only continues a
sentence of the text with a cross-reference is no heading (verweiszeile(), the tests of the
full-text reader of ingest_laws.py): before 2026-11-27 «Art. 269–279 sowie Art. 281 StPO
gelten sinngemäss.» in PolG Art. 24i became «Art. 26» (deglue: 269 -> 26), and since the
first span of a number wins, the real Art. 26 was lost.

A text is the whole article. Only one longer than MAX_ZEICHEN is shortened, at the end of a
paragraph and with the mark «[…]» (kappen()); until 2026-12-14 every text broke off after 1600
characters, mid-word and unmarked. The DB write follows the usual staging -> validate -> swap pattern.

    python3 scripts/extract_quotes.py <fed-pdf-dir>
"""
import json, os, re, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate
# the cross-reference tests and the running header of the full-text reader
from citygov.load.ingest_laws import XREF, LAWABBR, PAGEHDR as KOPF_KANTON
from citygov.load.ingest_eu import artikel as eu_artikel
from citygov.load.ingest_fed import xml_struktur
from citygov.domain.gesetz_stand import kopf_stand

HERE = os.path.join(ROOT, "scripts")   # the folder scripts/, as before the move to citygov/load/
ARTLINE = re.compile(r"^(Art\.|§)\s*(\d+)([a-z]{0,6})\b\.?\s*(.*)$")
MAX_ZEICHEN = 6000      # the longest cited article has 5,764 (ELG Art. 10): a guard, not a usual length
GEKUERZT = " […]"
# where a text may be shortened: before a paragraph («2 Der …», «1bis Der …»), else before a list item
ABSATZ = re.compile(r"(?<=[.:;!?…»)*])\s+(?=\d{1,2}(?:bis|ter|quater|quinquies|sexies|septies|octies)?\s+[A-ZÄÖÜ«*])")
LITERA = re.compile(r"(?<=[.:;,])\s+(?=(?:[a-z]{1,2}|\d{1,2})(?:bis|ter|quater)?[.)]\s)")
# a federal page: «Krankenversicherung. BG» / «31 / 80» / «832.10» (older files: the page number alone)
SEITENZAHL = re.compile(r"^\d+\s*/\s*\d+$|^\d{1,3}$")
SR_ZEILE = re.compile(r"^\d{3}$|^\d{1,3}(?:\.\d+)+$")
NOTE_BUND = re.compile(r"^(\d{1,4})\s+\S")
NOTE_WORT = re.compile(r"^\d{1,4}\s+(?:Fassung|Eingefügt|Aufgehoben|Ursprünglich|Berichtigt|Bereinigt|Ausdruck|SR \d|AS \d{4}|BBl \d{4}|\[)")
# above the first numbered note: the source of the act on its first page («AS 1959 679», «BS 8 281»), «* Mit …»
NOTE_OHNE_NR = re.compile(r"^(?:(?:AS|BS|BBl|SR)\s+\d|\*\s)")
# a cantonal footnote: «2)SR 455.1.», several on one line «5)SHR 812.113.6)SR 0.631.112.136.». pypdf gives it
# without a space, unlike a list item («7) zu mindestens 50 Prozent …»): so in all 380 cantonal files
NOTE_KANTON = re.compile(r"^(\d{1,3})\)\w")
# «Art. 54 b. Errichtung …», «Art. 50 b) Genehmigung …»: a marginal letter before the heading
RANDBUCHSTABE = re.compile(r"^[a-z]{1,2}[.)]\s+\S")
# a line that is only a number range or pair, the heading of repealed articles
# («Art. 83–85 * …», «§ 45–45a * …», «Art. 49 und 5094», «Art. 11a–11b42»)
BEREICH = re.compile(r"^(?:\s*[–-]\s*|\s+und\s+|\s+bis\s+)(\d+)([a-z]*)(?:\s*\d+)?(?:\s*[*…])*\s*$")
# a Latin suffix set apart from its number, then the heading («Art. 165f bis 238 Zentrales …»
# is Art. 165fbis, not a second Art. 165f)
LATEIN_GETRENNT = re.compile(r"^\s+(?:bis|ter|quater|quinquies|sexies|septies|octies|novies|decies)\b(?:\s*\d+)?\s+[A-ZÄÖÜ]")


def deglue(digits, letters, last):
    """Split a real article number off a glued footnote counter.

    Article numbers increase monotonically, so the shortest digit prefix that
    exceeds the previous number is the real one. A Latin suffix (bis, ter,
    quater, quinquies) or a single trailing letter is kept.
    """
    for k in range(1, len(digits) + 1):
        if int(digits[:k]) > last:
            num = digits[:k]
            break
    else:
        num = digits
    suf = ""
    if letters[:3] in ("bis", "ter", "qua", "qui"):
        suf = letters[:3]
    elif letters and letters[0].islower() and len(letters) <= 2:
        suf = letters[0]
    return num + suf, int(num)


def verweiszeile(m, n, letters, last):
    """True when the ARTLINE match m only continues a sentence with a cross-reference, so the
    line is text of the current article, not the start of article n (deglued, after `last`):
    a number glued to a range or list («Art. 269–279 sowie …», «Art. 24a, ernsthaft …»), a
    reference word or a lower-case word after it («Art. 26 lit. k», «§ 23 und § 25 fallen.»,
    «Art. 65 sinngemäss.»), or another law's abbreviation out of number order («Art. 292 StGB
    eröffnet.»; «§ 69 IVSE: Zuständigkeit …» right after § 68 is a heading)."""
    after = m.string[m.end(3):]
    if after[:1] and not after[:1].isspace() and after[:1] != ".":
        return True
    rest = m.group(4).strip()
    if not rest:
        return False
    if XREF.match(rest):
        return True
    if rest[0].islower() and not RANDBUCHSTABE.match(rest):
        return True
    if LAWABBR.match(rest.split()[0]):
        return not (n == last + 1 or (n == last and bool(letters)))
    return False


def rumpf(zeilen, note):
    """(the lines of one page that are text of the law, the number of the last footnote so far).

    Taken off, by their place on the page: the running header, the page number and the footnotes.
    Footnotes are numbered through the whole law; `note` is the last number seen."""
    z = [x.strip() for x in zeilen]
    while z and not z[-1]:
        z.pop()
    while z and not z[0]:
        z.pop(0)
    if not z:
        return [], note
    return _rumpf_kanton(z[1:], note) if KOPF_KANTON.match(z[0]) else _rumpf_bund(z, note)


def _rumpf_kanton(z, note):
    """A cantonal page without its header «810.100 Kanton Schaffhausen»: at its foot stand «* Änderungs-
    tabellen am Schluss des Erlasses» (first page), the page number and, above it, the footnotes from the
    first «2)SR 455.1.» on. Their marks in the text («Medizinalberufegesetzes1)») go too, as they point
    to nothing any more."""
    if z and z[-1].startswith("* Änderungstabelle"):
        z = z[:-1]
    if z and re.fullmatch(r"\d{1,3}", z[-1]):
        z = z[:-1]
    i = next((i for i, x in enumerate(z) if NOTE_KANTON.match(x)), None)
    if i is None:
        return z, note
    text, block = "\n".join(z[:i]), "\n".join(z[i:])
    n, ab = int(NOTE_KANTON.match(z[i]).group(1)), 0
    while ab >= 0:                                     # the notes follow each other: 5), 6), 7) …
        text = _ohne_marke(text, n)
        n += 1
        ab = block.find(f"{n})", ab + 1)
    return text.split("\n"), n - 1


def _ohne_marke(text, n):
    """The text of a page without the mark «n)» of its footnote n: glued to a word, a full stop, a closing
    bracket or quotation mark, or a year («… vom 4. Dezember 19471)»); else after a space («(ZUG) 2)»),
    but never a number of its own («Abs. 1)», «Ziff. 1 und 2)»)."""
    neu, k = re.subn(rf"(?:(?<=[A-Za-zÄÖÜäöüß.»\")])|(?<=\b(?:18|19|20)\d\d)){n}\)", "", text, count=1)
    if not k:
        neu = re.sub(rf"(\b(?!(?:und|oder|bis|sowie)\b)[A-Za-zÄÖÜäöüß]{{3,}}\)?) {n}\)", r"\1", text, count=1)
    return neu


def _rumpf_bund(z, note):
    """A federal page: above stand the title, «31 / 80» and the SR number, below, after a blank line, the
    footnotes. A block of footnotes starts with a number higher than `note` that also stands glued to a
    word above («Art. 47b160»), or opens like a change note («112 Fassung gemäss …»), or comes after
    «AS 1959 679» or «* Mit Übergangsbestimmung.»; so «2 Der Bundesrat …» after a blank line is text."""
    for i in range(min(5, len(z))):
        sr = i + 1 < len(z) and bool(SR_ZEILE.match(z[i + 1]))
        if SEITENZAHL.match(z[i]) and ("/" in z[i] or sr):
            z = z[i + 1 + sr:]
            break
    for i in range(1, len(z)):
        if z[i - 1]:
            continue
        j = i
        while j < len(z) and NOTE_OHNE_NR.match(z[j]):
            j += 1
        if j == len(z) and j > i:
            return z[:i], note                         # only «AS 1959 679» or «* Mit Übergangsbestimmung.»
        m = NOTE_BUND.match(z[j]) if j < len(z) else None
        n = int(m.group(1)) if m else 0
        if n <= note or not (j > i or NOTE_WORT.match(z[j])
                             or re.search(rf"[^\s\d]{n}(?!\d)", " ".join(z[:i]))):
            continue
        for x in z[j + 1:]:
            m = NOTE_BUND.match(x)
            if m and int(m.group(1)) == n + 1:
                n += 1
        return z[:i], n
    return z, note


def kappen(text, grenze=MAX_ZEICHEN):
    """The text, shortened at the last paragraph (else list item, sentence, word) that fits into
    `grenze` characters and marked «[…]», so that a reader sees that the article goes on."""
    if not grenze or len(text) <= grenze:
        return text
    kopf = text[:grenze - len(GEKUERZT)]
    for trenner in (ABSATZ, LITERA, re.compile(r"(?<=[a-zäöüß)»][.;])\s+(?=[A-ZÄÖÜ«])"), re.compile(r"\s+")):
        enden = [m.start() for m in trenner.finditer(text, 0, grenze) if m.start() <= len(kopf)]
        if enden and enden[-1] > grenze // 4:
            return text[:enden[-1]].rstrip() + GEKUERZT
    return kopf.rstrip() + GEKUERZT


def pdf_zeilen(pdf):
    """The lines of a law PDF (pypdf) that are text of the law, page by page without header, page number
    and footnotes (rumpf); none when the file cannot be read."""
    from pypdf import PdfReader
    try:
        r = PdfReader(pdf)
    except Exception:
        return
    note = 0
    for pg in r.pages:
        try:
            txt = pg.extract_text() or ""
        except Exception:
            continue
        z, note = rumpf(txt.splitlines(), note)
        yield from z


def segments(pdf):
    """Ordered {'<kind> <no>': text} spans from a law PDF."""
    return spans_aus_zeilen(pdf_zeilen(pdf))


def spans_aus_zeilen(zeilen):
    """Ordered {'<kind> <no>': text} spans from the text lines of a law PDF (without page furniture)."""
    spans = {}
    cur = None
    buf = []
    last = 0
    def flush():
        nonlocal buf
        if cur and cur not in spans:
            t = re.sub(r"\s+", " ", " ".join(buf)).strip()
            # Undo PDF artifacts: re-join words split by a hyphen at a line
            # break (but keep compound enumerations like "Alters- und ..."),
            # then strip footnote counters glued onto word ends.
            t = re.sub(r"([a-zäöüß])- (?!(?:und|oder|bzw|sowie|resp|beziehungsweise)\b)([a-zäöü])", r"\1\2", t)
            t = re.sub(r"([A-Za-zäöüÄÖÜ]{3,})\d{1,4}(\s|$)", r"\1\2", t)
            spans[cur] = kappen(t)
        buf = []
    for raw in zeilen:
        line = raw.strip()
        if not line:
            continue
        m = ARTLINE.match(line)
        if m:
            kind, digits, letters, rest = m.groups()
            after = line[m.end(3):]
            bereich = BEREICH.match(after)
            if (bereich or LATEIN_GETRENNT.match(after)) and int(digits) in (last, last + 1):
                # repealed articles in number order, or an article this reader does not key:
                # the current span ends here and nothing is collected until the next article
                flush()
                cur = None
                if bereich:
                    last = deglue(bereich.group(1), bereich.group(2), int(digits))[1]
                continue
            no, n = deglue(digits, letters.strip(), last)
            if verweiszeile(m, n, letters.strip(), last):
                if cur:
                    buf.append(line)                   # a cross-reference inside the current article
                continue
            last = n
            flush()
            cur = f"{'Art.' if kind=='Art.' else '§'} {no}"
            if rest.strip():
                buf.append(rest.strip())
        elif cur:
            buf.append(line)
    flush()
    return spans


def xml_spans(path, cap=MAX_ZEICHEN):
    """{'Art. N': text} from a Fedlex Akoma-Ntoso XML next to the federal PDF (<SR>.xml): heading and
    paragraphs of every article, footnotes (<authorialNote>) removed, inline tags joined without a
    space («<b>Art. 66</b><i>a</i>» is «Art. 66a»). The source of every federal text whose edition
    has an XML. cap=None: the whole text (the quote gate of migrate_2026_12_13b.py).
    Only the act's own articles count: an annex numbers its articles from 1 again (FZA Annex I), and so
    do the final and transitional provisions (eId «disp_…»: the ZGB Schlusstitel, the wording of earlier
    provisions it reproduces, the OR Schlussbestimmungen), so a repealed article of the act must never be
    filled with the text of a same-numbered provision there (ZGB Art. 180 is repealed; «disp_u2/art_180»
    is the pre-1988 marital-property text)."""
    import html as H
    im_body, _ = xml_struktur(path)
    with open(path, encoding="utf-8") as fh:
        x = fh.read()
    x = re.sub(r"<authorialNote\b.*?</authorialNote>", "", x, flags=re.S)
    inline = lambda t: re.sub(r"</?(?:b|i|u|s|sup|sub|span|em|strong|inline)\b[^>]*>", "", t or "")
    txt = lambda t: re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", inline(t)))).strip()
    out = {}
    for m in re.finditer(r"<article\b([^>]*)>(.*?)</article>", x, re.S):
        eid = re.search(r'\beId="([^"]*)"', m.group(1))
        if eid and eid.group(1).startswith("disp"):
            continue                                  # final/transitional provisions: not the act's articles
        if im_body and (not eid or eid.group(1) not in im_body):
            continue                                  # an annex article
        body = m.group(2)
        num = re.search(r"<num\b[^>]*>(.*?)</num>", body, re.S)
        if not num:
            continue
        no = re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", "", num.group(1)))).strip()
        no = re.sub(r"^(Art\.|§)\s*", r"\1 ", no)       # «<b>Art.</b><b>76</b><i>a</i>» (ATSG) -> «Art. 76a»
        t = txt(body[num.end():])
        if no and t and no not in out:
            out[no] = kappen(t, cap)
    return out


def xml_stand(path):
    """The day the consolidated edition of a Fedlex XML applies from, as ISO date («2025-01-01»), else None."""
    with open(path, encoding="utf-8") as fh:
        kopf = fh.read(20000)
    m = re.search(r'<FRBRdate\b(?=[^>]*name="jolux:dateApplicability")[^>]*\bdate="(\d{4}-\d{2}-\d{2})"', kopf)
    return m.group(1) if m else None


def pdf_stand(pdf):
    """The «(Stand am …)» on the first page of a federal PDF as ISO date, else None."""
    from pypdf import PdfReader
    try:
        return kopf_stand(PdfReader(pdf).pages[0].extract_text() or "")[0]
    except Exception:
        return None


def bund_spans(pdf):
    """(spans, reason why the PDF was read — None when the XML was) of a federal law: from the Fedlex XML
    next to the PDF when it is the same edition, else from the PDF. The edition the databank states
    (gesetz_stand) is the one of the PDF, so an XML of another day must not supply the texts."""
    xml = os.path.splitext(pdf)[0] + ".xml"
    if not os.path.exists(xml):
        return segments(pdf), "kein XML"
    sx, sp = xml_stand(xml), pdf_stand(pdf)
    if not sx or sx != sp:
        return segments(pdf), f"XML vom {sx}, PDF vom {sp}"
    return xml_spans(xml), None


def main():
    feddir = sys.argv[1] if len(sys.argv) > 1 else "."
    idx = {g["shr"]: g["file"] for g in
           json.load(open(os.path.join(HERE, "..", "inventory", "gesetze_index.json")))}
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    # The articles a data-field legal basis cites, and those that hold a text from an earlier run
    # (cited then) or from load_rechtsmittel.py: a text no run renews would keep old reader errors.
    ziele = """SELECT a.id, a.article_no, a.law_id FROM article a WHERE length(a.text_excerpt) > 0
               OR a.id IN (SELECT article_id FROM data_field_legal_basis)"""
    laws = c.execute(f"""SELECT l.id lid, l.sr_number sr, l.cantonal_ref cr, l.celex celex FROM law l
        WHERE l.id IN (SELECT law_id FROM ({ziele})) ORDER BY l.id""").fetchall()
    filled = missing = nolaw = neu = 0
    for L in laws:
        pdf = None
        if L["celex"]:
            eu = os.path.join(ROOT, "..", "Gesetze", "EU", L["celex"] + ".xhtml")
            if not os.path.exists(eu):
                nolaw += 1
                continue
            spans = {a["no"]: kappen(re.sub(r"\s+", " ", (a["heading"] + " " + a["text"]).strip()))
                     for a in eu_artikel(eu)}
        elif L["sr"] and os.path.exists(os.path.join(feddir, L["sr"] + ".pdf")):
            spans, grund = bund_spans(os.path.join(feddir, L["sr"] + ".pdf"))
            if grund:
                print(f"  SR {L['sr']}: Text aus dem PDF ({grund})")
        else:
            f = idx.get(L["cr"].replace("SHR ", "")) if L["cr"] else None
            if f and os.path.exists(os.path.join(ROOT, "..", "Gesetze", f)):
                pdf = os.path.join(ROOT, "..", "Gesetze", f)
            if not pdf:
                nolaw += 1
                continue
            spans = segments(pdf)
        # The DB may say 'Art. 4' where the PDF says '§ 4' (or vice versa):
        # look up the exact key first, then the same number with the other kind.
        for a in c.execute(f"SELECT * FROM ({ziele}) WHERE law_id=? ORDER BY id", [L["lid"]]).fetchall():
            no = re.sub(r"\s+", " ", a["article_no"].strip())
            txt = spans.get(no) or spans.get(no.replace("Art. ", "§ ")) or spans.get(no.replace("§ ", "Art. "))
            if txt and len(txt) > 40:
                neu += c.execute("UPDATE article SET text_excerpt=? WHERE id=? AND text_excerpt IS NOT ?",
                                 [txt, a["id"], txt]).rowcount
                filled += 1
            else:
                missing += 1
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    print(f"quotes filled: {filled} articles ({neu} changed) | not found in the law file: {missing} | laws without file: {nolaw}")


if __name__ == "__main__":
    main()
