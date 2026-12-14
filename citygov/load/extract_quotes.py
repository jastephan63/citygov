#!/usr/bin/env python3
"""Fill article.text_excerpt with the real text of every article cited by a
data_field_legal_basis row, copied mechanically from the official law PDF —
no judgement involved, so the never-type-a-citation-from-memory rule holds.

Pages are streamed with pypdf and split into articles at 'Art. N' / '§ N'
headings. Extracted headings often have footnote counters glued onto the
number (e.g. 'Art. 91' comes out as 'Art. 911'); since article numbers only
increase within a law, deglue() recovers the real number. A line that only continues a
sentence of the text with a cross-reference is no heading (verweiszeile(), the tests of the
full-text reader of ingest_laws.py): before 2026-11-27 «Art. 269–279 sowie Art. 281 StPO
gelten sinngemäss.» in PolG Art. 24i became «Art. 26» (deglue: 269 -> 26), and since the
first span of a number wins, the real Art. 26 was lost. Excerpts are capped,
repeating page headers are stripped, and the DB write follows the usual
staging -> validate -> swap pattern. A federal article the PDF segmentation does not
find (lettered numbers such as «Art. 66a» set as superscript) is taken from the Fedlex
XML next to the PDF (<SR>.xml) when there is one. An EU act (law.celex) has no PDF: its
articles come from the Cellar XHTML ../Gesetze/EU/<CELEX>.xhtml, read by ingest_eu.artikel
(heading and text of the article, the annexes excluded).

    python3 scripts/extract_quotes.py <fed-pdf-dir>
"""
import json, os, re, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate
from citygov.load.ingest_laws import XREF, LAWABBR   # the cross-reference tests of the full-text reader
from citygov.load.ingest_eu import artikel as eu_artikel

HERE = os.path.join(ROOT, "scripts")   # the folder scripts/, as before the move to citygov/load/
ARTLINE = re.compile(r"^(Art\.|§)\s*(\d+)([a-z]{0,6})\b\.?\s*(.*)$")
PAGEHDR = re.compile(r"^\d+\s*/\s*\d+$|^\d{3}(\.\d+)*$|^[A-ZÄÖÜ][\wäöüÄÖÜ .,()/-]{0,70}\d*$")
CAP = 1600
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


def pdf_zeilen(pdf):
    """The text lines of a law PDF, page by page (pypdf); none when the file cannot be read."""
    from pypdf import PdfReader
    try:
        r = PdfReader(pdf)
    except Exception:
        return
    for pg in r.pages:
        try:
            txt = pg.extract_text() or ""
        except Exception:
            continue
        yield from txt.splitlines()


def segments(pdf):
    """Ordered {'<kind> <no>': text} spans from a law PDF."""
    return spans_aus_zeilen(pdf_zeilen(pdf))


def spans_aus_zeilen(zeilen):
    """Ordered {'<kind> <no>': text} spans from the text lines of a law PDF."""
    spans = {}
    cur = None
    buf = []
    last = 0
    hdr_seen = {}
    def flush():
        nonlocal buf
        if cur and cur not in spans:
            t = re.sub(r"\s+", " ", " ".join(buf)).strip()
            # Undo PDF artifacts: re-join words split by a hyphen at a line
            # break (but keep compound enumerations like "Alters- und ..."),
            # then strip footnote counters glued onto word ends.
            t = re.sub(r"([a-zäöüß])- (?!(?:und|oder|bzw|sowie|resp|beziehungsweise)\b)([a-zäöü])", r"\1\2", t)
            t = re.sub(r"([A-Za-zäöüÄÖÜ]{3,})\d{1,4}(\s|$)", r"\1\2", t)
            spans[cur] = t[:CAP]
        buf = []
    for raw in zeilen:
        line = raw.strip()
        if not line:
            continue
        # drop repeating page-header lines (law title, page counter, SR no.)
        hdr_seen[line] = hdr_seen.get(line, 0) + 1
        if hdr_seen[line] > 3 and len(line) < 80:
            continue
        if re.match(r"^\d+\s*/\s*\d+$", line):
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


def xml_spans(path, cap=CAP):
    """{'Art. N': text} from a Fedlex Akoma-Ntoso XML next to the federal PDF (<SR>.xml): heading and
    paragraphs of every article, footnotes (<authorialNote>) removed, inline tags joined without a
    space («<b>Art. 66</b><i>a</i>» is «Art. 66a»). Only a fallback for an article the PDF
    segmentation did not find (lettered numbers set as superscript). cap=None: the whole text
    (the quote gate of migrate_2026_12_13b.py). Only the act's own articles count: the final and
    transitional provisions (eId «disp_…»: the ZGB Schlusstitel, the wording of earlier provisions it
    reproduces, the OR Schlussbestimmungen) number from Art. 1 again, so a repealed article of the act
    must never be filled with the text of a same-numbered provision there (ZGB Art. 180 is repealed;
    «disp_u2/art_180» is the pre-1988 marital-property text)."""
    import html as H
    x = open(path, encoding="utf-8").read()
    x = re.sub(r"<authorialNote\b.*?</authorialNote>", "", x, flags=re.S)
    inline = lambda t: re.sub(r"</?(?:b|i|sup|sub|span|em|strong|inline)\b[^>]*>", "", t or "")
    txt = lambda t: re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", inline(t)))).strip()
    out = {}
    for m in re.finditer(r"<article\b([^>]*)>(.*?)</article>", x, re.S):
        eid = re.search(r'\beId="([^"]*)"', m.group(1))
        if eid and eid.group(1).startswith("disp"):
            continue                                  # final/transitional provisions: not the act's articles
        body = m.group(2)
        num = re.search(r"<num\b[^>]*>(.*?)</num>", body, re.S)
        if not num:
            continue
        no = re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", "", num.group(1)))).strip()
        no = re.sub(r"^(Art\.|§)\s*", r"\1 ", no)       # «<b>Art.</b><b>76</b><i>a</i>» (ATSG) -> «Art. 76a»
        t = txt(body[num.end():])
        if no and t and no not in out:
            out[no] = t[:cap] if cap else t
    return out


def main():
    feddir = sys.argv[1] if len(sys.argv) > 1 else "."
    idx = {g["shr"]: g["file"] for g in
           json.load(open(os.path.join(HERE, "..", "inventory", "gesetze_index.json")))}
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    # Every law that has at least one article cited by a data-field legal basis.
    laws = c.execute("""SELECT DISTINCT l.id lid, l.sr_number sr, l.cantonal_ref cr, l.celex celex FROM law l
        JOIN article a ON a.law_id=l.id
        JOIN data_field_legal_basis d ON d.article_id=a.id""").fetchall()
    filled = missing = nolaw = 0
    for L in laws:
        pdf = None
        if L["celex"]:
            eu = os.path.join(ROOT, "..", "Gesetze", "EU", L["celex"] + ".xhtml")
            if not os.path.exists(eu):
                nolaw += 1
                continue
            spans = {a["no"]: re.sub(r"\s+", " ", (a["heading"] + " " + a["text"]).strip())[:CAP]
                     for a in eu_artikel(eu)}
            xspans = {}
        elif L["sr"] and os.path.exists(os.path.join(feddir, L["sr"] + ".pdf")):
            pdf = os.path.join(feddir, L["sr"] + ".pdf")
        elif L["cr"]:
            f = idx.get(L["cr"].replace("SHR ", ""))
            if f and os.path.exists(os.path.join(ROOT, "..", "Gesetze", f)):
                pdf = os.path.join(ROOT, "..", "Gesetze", f)
        if not L["celex"]:
            if not pdf:
                nolaw += 1
                continue
            spans = segments(pdf)
            xml = os.path.splitext(pdf)[0] + ".xml"
            xspans = xml_spans(xml) if L["sr"] and os.path.exists(xml) else {}
        # The DB may say 'Art. 4' where the PDF says '§ 4' (or vice versa):
        # look up the exact key first, then the same number with the other kind.
        for a in c.execute("""SELECT a.id, a.article_no FROM article a
             JOIN data_field_legal_basis d ON d.article_id=a.id WHERE a.law_id=? GROUP BY a.id""", [L["lid"]]):
            no = re.sub(r"\s+", " ", a["article_no"].strip())
            txt = spans.get(no) or spans.get(no.replace("Art. ", "§ ")) or spans.get(no.replace("§ ", "Art. ")) \
                or xspans.get(no)
            if txt and len(txt) > 40:
                c.execute("UPDATE article SET text_excerpt=? WHERE id=?", [txt, a["id"]])
                filled += 1
            else:
                missing += 1
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    print(f"quotes filled: {filled} articles | not found in PDF: {missing} | laws without PDF: {nolaw}")


if __name__ == "__main__":
    main()
