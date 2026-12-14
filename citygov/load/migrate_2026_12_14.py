#!/usr/bin/env python3
"""Rule quotes after a federal law was re-fetched in the edition the databank holds (2026-12-14).

The 43 federal laws read only from their PDF got their article tables from the Fedlex XML of the same
consolidation (quellen/gesetze_2026-12-14/fedlex_manifest.json); 35 of their PDFs were replaced by the
file Fedlex serves now for that consolidation. For the AHVV (SR 831.101) the old file, though stamped
«Stand am 1. Januar 2025», still had wording the amendment in force since 1.1.2024 replaced, and two
data rules quoted it; seven remedy rules quote a sentence whose wording is the same but whose glued
footnote mark changed («ATSG290» -> «ATSG297»). quellen/korrekturen/regelzitate_2026-12-14.json gives
per rule the stored text («vorher») and the new one («nachher»): data rules quote + summary, remedy
rules quote or frist_quote. Gates: the rule is the recorded one (id, law, article, text either «vorher»
or already «nachher»); the new quote stands in the law's local PDF text exactly as load_data_rules.py /
load_rechtsmittel.py check it (whitespace collapsed, line-break hyphens joined); a remedy rule's Frist
still stands in its quote (load_rechtsmittel.frist_ok). The DVSH harvest tables are not touched.
Staging -> validate -> swap; idempotent.

    python3 scripts/migrate_2026_12_14.py [--trocken]
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate
from citygov.load.load_data_rules import law_pdf, normtext, pdf_text
from citygov.load.migrate_2026_12_13 import dvsh_abdruck
from citygov.load.load_rechtsmittel import frist_ok, quote_ok

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "regelzitate_2026-12-14.json")


def pruefen(c, b):
    fehler, tun = [], []
    for r in b["regeln"]:
        row = c.execute("SELECT x.quote, x.summary, l.sr_number, l.jurisdiction_level, a.article_no FROM data_rule x "
                        "JOIN article a ON a.id=x.article_id JOIN law l ON l.id=a.law_id WHERE x.id=?", [r["id"]]).fetchone()
        wo = f"Datenregel {r['id']}"
        if not row or (f"SR {row['sr_number']}", row["article_no"]) != (r["gesetz"], r["artikel"]):
            fehler.append(f"{wo}: Gesetz oder Artikel weichen vom Beleg ab"); continue
        jetzt = (row["quote"], row["summary"])
        if jetzt == (r["nachher"]["quote"], r["nachher"]["summary"]):
            continue
        if jetzt != (r["vorher"]["quote"], r["vorher"]["summary"]):
            fehler.append(f"{wo}: Zitat/Zusammenfassung sind weder «vorher» noch «nachher»"); continue
        pdf = law_pdf(row["sr_number"], row["jurisdiction_level"])
        q = normtext(r["nachher"]["quote"])
        full, dehyph = pdf_text(pdf) if pdf else ("", "")
        if not pdf or (q not in full and q.replace("- ", "") not in dehyph):
            fehler.append(f"{wo}: das neue Zitat steht nicht in der PDF {r['gesetz']}"); continue
        tun.append(r)
    rm = []
    for r in b.get("rechtsmittel") or []:
        wo = f"Rechtsmittelregel {r['id']}"
        if r["feld"] not in ("quote", "frist_quote"):
            fehler.append(f"{wo}: Feld {r['feld']!r}"); continue
        row = c.execute(f"SELECT x.{r['feld']} txt, x.quote, x.frist_quote, x.frist_tage, l.sr_number, l.jurisdiction_level, "
                        "a.article_no FROM rechtsmittel_regel x JOIN article a ON a.id=x.article_id JOIN law l ON l.id=x.law_id "
                        "WHERE x.id=?", [r["id"]]).fetchone()
        if not row or (f"SR {row['sr_number']}", row["article_no"]) != (r["gesetz"], r["artikel"]):
            fehler.append(f"{wo}: Gesetz oder Artikel weichen vom Beleg ab"); continue
        if row["txt"] == r["nachher"]:
            continue
        if row["txt"] != r["vorher"]:
            fehler.append(f"{wo}: {r['feld']} ist weder «vorher» noch «nachher»"); continue
        pdf = law_pdf(row["sr_number"], row["jurisdiction_level"])
        if not quote_ok(r["nachher"], pdf):
            fehler.append(f"{wo}: das neue Zitat steht nicht in der PDF {r['gesetz']}"); continue
        traeger = r["nachher"] if r["feld"] == "frist_quote" or not row["frist_quote"] else row["frist_quote"]
        if row["frist_tage"] is not None and not frist_ok(row["frist_tage"], traeger):
            fehler.append(f"{wo}: die Frist von {row['frist_tage']} Tagen steht nicht mehr im Zitat"); continue
        rm.append(r)
    return tun, rm, fehler


def main():
    trocken = "--trocken" in sys.argv
    b = json.load(open(BELEG, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    tun, rm, fehler = pruefen(c, b)
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH (nichts geschrieben):\n  " + "\n  ".join(fehler))
    abdruck = dvsh_abdruck(c)
    for r in tun:
        c.execute("UPDATE data_rule SET quote=?, summary=?, quote_verified=1 WHERE id=?",
                  [normtext(r["nachher"]["quote"]), r["nachher"]["summary"], r["id"]])
    for r in rm:
        c.execute(f"UPDATE rechtsmittel_regel SET {r['feld']}=?, quote_verified=1 WHERE id=?", [r["nachher"], r["id"]])
    c.commit()
    errs = validate(c)
    if dvsh_abdruck(c) != abdruck:
        errs.insert(0, "die DVSH-Tabellen (dvsh_service, dvsh_organisation) hätten sich geändert — nur das Dashboard darf sich ändern")
    c.close()
    if errs:
        os.remove(st); sys.exit("ABORT:\n  " + "\n  ".join(errs[:5]))
    if trocken or not (tun or rm):
        os.remove(st)
        print(("trocken: " if trocken else "") + (f"{len(tun)} Datenregeln, {len(rm)} Rechtsmittelregeln würden angepasst"
                                                  if tun or rm else "nichts zu tun"))
        return
    os.replace(st, DB_PATH)
    print(f"{len(tun)} Datenregeln ({', '.join(str(r['id']) for r in tun)}), {len(rm)} Rechtsmittelregeln "
          f"({', '.join(str(r['id']) for r in rm)}) angepasst")


if __name__ == "__main__":
    main()
