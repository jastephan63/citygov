#!/usr/bin/env python3
"""Ingest EU acts the DVSH names as legal bases into law+article (jurisdiction_level 'eu'), from
the German XHTML of the EU Publications Office (Cellar) — the official source of EUR-Lex.

Input: a folder a Cellar download wrote (manifest.json {CELEX of the act: {celex_akt, celex_fassung,
fassung (yyyymmdd of a consolidated version, else null), sha256, abgerufen, titel_metadaten,
ohne_deutsches_xhtml}} and <CELEX>.xhtml per act). Every file is checked against its sha256 first.

Read from the file: every article («Artikel 12», «Artikel 4a») with its heading — in a consolidated
text (class title-article-norm / stitle-article-norm) or in the act as published in the Official
Journal (oj-ti-art / oj-sti-art); an article whose whole text is «gestrichen»/«aufgehoben» is not
citable and skipped, an article without a heading takes its first words. Numbers are stored as
«Art. 12», like every other article in the databank.

The law row: title = the German expression title of the act in the Cellar metadata (verbatim, the
«Text von Bedeutung für den EWR» note dropped, with or without parentheses); short title = the designation
at the head of that title («Verordnung (EG) Nr. 1069/2009»); slug celex-<celex>; celex = the CELEX number
(citations name the act «CELEX 32009R1069»); no SR/SHR number; source_note names the
CELEX numbers and the edition read («Fassung d.m.yyyy» for a consolidated version — read by
gesetz_stand.py — or «Fassung des Amtsblatts» for the act as published, with the consolidated versions
that had no German XHTML); last_checked 'verified' (the official text, as ingest_fed.py does for Fedlex).

A databank whose law table predates the level 'eu' gets the wider CHECK first: the table is rebuilt
from schema.sql (CITYGOV_SCHEMA) with every row kept (foreign keys off for the copy, checked afterwards);
one that has the level but not yet the column celex gets the column as schema.sql declares it.
artikel() also returns each article's text (heading excluded) — extract_quotes.py and the quote gate of
the migrations read it.
Writes go staging -> validate -> swap; idempotent (articles are upserted by number).

    python3 scripts/ingest_eu.py <download folder> [<CELEX> ...]     # default: every act of the manifest
"""
import hashlib
import html as H
import json
import os
import re
import shutil
import sqlite3
import sys

from citygov.core.common import DB_PATH, SCHEMA_PATH, connect
from citygov.checks.validate_db import validate

TITEL_ART = re.compile(r'<p\b[^>]*class="(?:title-article-norm|oj-ti-art)"[^>]*>(.*?)</p>', re.S)
UNTER = re.compile(r'<p\b[^>]*class="(?:stitle-article-norm|oj-sti-art)"[^>]*>(.*?)</p>', re.S)
NUMMER = re.compile(r"Artikel\s+(\d+[a-z]*)$")
GESTRICHEN = re.compile(r"^(?:[▼►◄]\w*\s*)*\(?(?:gestrichen|aufgehoben)\)?\.?$", re.I)
EWR = re.compile(r"\s*\(?Text von Bedeutung für den EWR\)?\.?\s*$")
KURZ = re.compile(r"^((?:Delegierte |Durchführungs)?[Vv]erordnung \((?:EU|EG|EWG)\) (?:Nr\. )?\d+/\d+|"
                  r"Richtlinie (?:\((?:EU|EG|EWG)\) )?\d+/\d+(?:/(?:EU|EG|EWG))?)")


def text(s):
    s = re.sub(r"<[^>]+>", " ", s or "")
    return re.sub(r"\s+", " ", H.unescape(s).replace("\xa0", " ")).strip()


def artikel(path):
    """[{no, heading, text}] of an EU act in Cellar XHTML (text: the article without its heading)."""
    x = open(path, encoding="utf-8", errors="replace").read()
    x = re.sub(r'src="data:[^"]*"', "", x)                      # embedded images of the annexes
    treffer = list(TITEL_ART.finditer(x))
    arts, seen = [], set()
    for i, m in enumerate(treffer):
        nr = NUMMER.match(text(m.group(1)).replace("▼", "").strip().split("  ")[0].strip())
        if not nr:
            continue                                              # «Artikel 3 Absatz 1» in an amendment note etc.
        ende = treffer[i + 1].start() if i + 1 < len(treffer) else len(x)
        body = x[m.end():ende]
        # the annexes follow the last article: never read them as its text
        anhang = re.search(r'class="(?:title-annex-1|oj-ti-annex|title-annex)"', body)
        if anhang:
            body = body[:anhang.start()]
        sub = UNTER.match(body.lstrip()) or UNTER.search(body[:600])
        head = text(sub.group(1)) if sub else ""
        rest = body[sub.end():] if sub else body
        inhalt = text(rest)
        if GESTRICHEN.match(inhalt) or (not inhalt and not head):
            continue
        if not head:
            head = inhalt[:80]
        no = "Art. " + nr.group(1)
        if no in seen:
            continue
        seen.add(no)
        arts.append({"no": no, "heading": head[:120], "text": inhalt})
    return arts


def law_ddl():
    """The CREATE TABLE statement of law in schema.sql, up to the line where SQLite sees it complete
    (a «);» inside a comment does not end it)."""
    schema = open(SCHEMA_PATH, encoding="utf-8").read()
    ddl = ""
    for zeile in schema[schema.index("CREATE TABLE IF NOT EXISTS law ("):].splitlines(keepends=True):
        ddl += zeile
        if sqlite3.complete_statement(ddl):
            break
    return ddl


def check_erweitern(c):
    """Rebuild law with the CHECK of schema.sql when it does not allow 'eu' yet (rows kept); add the
    column celex as schema.sql declares it when the table has the level but not the column."""
    row = c.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='law'").fetchone()
    cols = [r[1] for r in c.execute("PRAGMA table_info(law)")]
    if not row:
        return False
    ddl = law_ddl()
    if "'eu'" in row[0]:
        if "celex" in cols:
            return False
        m = re.search(r"^, celex (TEXT CHECK \(celex IS NULL OR jurisdiction_level = 'eu'\))", ddl, re.M)
        assert m, "schema.sql: law has no column celex"
        c.execute(f"ALTER TABLE law ADD COLUMN celex {m.group(1)}")
        c.commit()
        return True
    assert "'eu'" in ddl, "schema.sql: law.jurisdiction_level allows no 'eu'"
    c.commit()
    c.execute("PRAGMA foreign_keys = OFF")
    c.execute("BEGIN")
    c.execute(ddl.replace("CREATE TABLE IF NOT EXISTS law (", "CREATE TABLE law_neu (", 1))
    c.execute(f"INSERT INTO law_neu ({', '.join(cols)}) SELECT {', '.join(cols)} FROM law")
    c.execute("DROP TABLE law")
    c.execute("ALTER TABLE law_neu RENAME TO law")
    fk = c.execute("PRAGMA foreign_key_check").fetchall()
    assert not fk, f"foreign keys broken after the rebuild: {fk[:3]}"
    c.commit()
    c.execute("PRAGMA foreign_keys = ON")
    return True


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    d = args[0]
    man = json.load(open(os.path.join(d, "manifest.json"), encoding="utf-8"))
    wahl = args[1:] or sorted(man)
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    if check_erweitern(c):
        print("  law: um die Ebene 'eu' bzw. die Spalte celex erweitert (Zeilen behalten)")
    nl = na = 0
    for akt in wahl:
        e = man[akt]
        p = os.path.join(d, akt + ".xhtml")
        if hashlib.sha256(open(p, "rb").read()).hexdigest() != e["sha256"]:
            sys.exit(f"ABBRUCH: {p} ist nicht die Datei des Manifests (sha256)")
        titel = [t for t in e.get("titel_metadaten") or []]
        if len(titel) != 1:
            sys.exit(f"ABBRUCH: {akt}: {len(titel)} deutsche Titel in den Cellar-Metadaten")
        titel = EWR.sub("", text(titel[0]))
        kurz = KURZ.match(titel)
        if not kurz:
            sys.exit(f"ABBRUCH: {akt}: keine Bezeichnung am Anfang des Titels «{titel[:60]}»")
        arts = artikel(p)
        if not arts:
            sys.exit(f"ABBRUCH: {akt}: keine Artikel gelesen")
        if e.get("fassung"):
            f = e["fassung"]
            fassung = f"konsolidierte Fassung CELEX {e['celex_fassung']} (Fassung {int(f[6:])}.{int(f[4:6])}.{f[:4]})"
        else:
            fassung = "Fassung des Amtsblatts"
            if e.get("ohne_deutsches_xhtml"):
                fassung += (" — die konsolidierte Fassung " + ", ".join(e["ohne_deutsches_xhtml"])
                            + " gab es bei Cellar nicht als deutsches XHTML")
        note = (f"EUR-Lex CELEX {akt}, https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:{e['celex_fassung']} "
                f"({fassung}; abgerufen {e.get('abgerufen', '')} beim Amt für Veröffentlichungen, Cellar).")
        slug = "celex-" + akt.lower()
        r = c.execute("SELECT id, jurisdiction_level FROM law WHERE slug=?", [slug]).fetchone()
        if r and r["jurisdiction_level"] != "eu":
            sys.exit(f"ABBRUCH: {slug} gehört einem Gesetz der Ebene {r['jurisdiction_level']}")
        if r:
            lid = r["id"]
            c.execute("UPDATE law SET title=?, short_title=?, source_note=?, celex=?, last_checked='verified' WHERE id=?",
                      [titel, kurz.group(1), note, akt, lid])
        else:
            c.execute("INSERT INTO law(slug,title,short_title,jurisdiction_level,celex,source_note,last_checked) "
                      "VALUES(?,?,?,?,?,?,?)", [slug, titel, kurz.group(1), "eu", akt, note, "verified"])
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
        print(f"  {akt}: {len(arts)} Artikel ({kurz.group(1)}; {fassung[:60]})")
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st)
        print("ABBRUCH:", *errs[:3], sep="\n  ")
        sys.exit(1)
    os.replace(st, DB_PATH)
    print(f"ingested: +{nl} EU-Erlasse, +{na} Artikel")


if __name__ == "__main__":
    main()
