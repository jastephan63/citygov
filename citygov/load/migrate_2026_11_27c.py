#!/usr/bin/env python3
"""One-off data correction of 2026-11-27 (third part), with its evidence, applied staging ->
validate -> swap. Idempotent: a second run changes nothing, reports 0 and leaves citygov.db
untouched.

The six Formulare for private security services — 210 and 224 (running a security company in
the canton: first application, renewal), 211, 225 and 227 (security employees: first
application, renewals) and 217 (company based outside the canton) — cited Polizeigesetz
(SHR 354.100) Art. 26 on almost every field. Art. 26 governs private Grossveranstaltungen; the
citations predate the full ingest of the Polizeigesetz (d128794), and the reading of its text
was itself an artefact until ed0ebf1. The owner asked on 2026-11-27 to re-judge them. A panel —
one judge per family of sibling Formulare, a sceptical second review of each, and a
harmonisation of the same Angabe across the six — judged every field from the Formular text
and the official article texts (Polizeigesetz Art. 26–28a, Polizeiverordnung SHR 354.111
§§ 31a–36a); the adjudicated result is quellen/korrekturen/zitate_polg26_2026-11-27.json:

  per field: the citations to remove, the citations to add (each with a verbatim quote from the
  article), and — where no article governs the field — basis_typ aufgabe/ohne with the reason.

The gates are those of migrate_2026_11_05c.py (whose pruefen()/anwenden() this applies): the
field is the recorded one (id, Formular, name); an added citation is an ingested article whose
text in the official PDF holds the recorded quote; a field left without a citation has
basis_typ aufgabe/ohne and a reason of 8–240 characters without «Datum» for a piece of data; a
field with a citation is basis_typ «artikel». Afterwards scripts/extract_quotes.py (the texts of
the newly cited articles) and scripts/gesetz_stand.py.

    python3 scripts/migrate_2026_11_27c.py
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_11_05c import pruefen, anwenden

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "zitate_polg26_2026-11-27.json")
FORMULARE = {210, 211, 217, 224, 225, 227}


def main():
    with open(BELEG, encoding="utf-8") as fh:
        beleg = json.load(fh)
    fremd = sorted({f["form_id"] for f in beleg["felder"]} - FORMULARE)
    if fremd:
        sys.exit(f"ABBRUCH — der Beleg nennt andere Formulare: {fremd}")
    c = connect(DB_PATH)
    tun, fehler = pruefen(c, beleg)
    c.close()
    if fehler:
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    if not tun:
        print("Zitate der Sicherheitsdienst-Formulare (PolG Art. 26): 0 — nichts zu tun, citygov.db unverändert")
        return
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n = anwenden(c, tun)
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st)
        sys.exit("ABBRUCH — Validierung, nichts geschrieben:\n  " + "\n  ".join(errs[:10]))
    os.replace(st, DB_PATH)
    print(f"Zitate der Sicherheitsdienst-Formulare (PolG Art. 26): {n} Felder neu beurteilt — danach "
          "scripts/extract_quotes.py und scripts/gesetz_stand.py")


if __name__ == "__main__":
    main()
