#!/usr/bin/env python3
"""Apply the reviewed reader wording to the databank's own explanations.

In everyday German «Datum» is a calendar date. The databank's explanations
often used it for «a piece of data» («Gleiches Datum; …»), which readers take
as «same date». quellen/wortwahl_datum.json holds, per text as the website
shows it, the reviewed rewrite («Gleiche Angabe; …») or the verdict that
«Datum» there really is a calendar date (list «behalten»). Every entry was
judged by one reviewer and re-checked by a second.

Scope: the texts the databank writes itself and the website shows —
begriff_label (grund, pruefart_grund, rolle), begriff_vorschlag (begruendung,
pruefung), data_field (definition, basis_begruendung). Quotes from forms, laws,
eCH, DVSH and SHEP are never touched.

Replacement is exact and whole-text: a text changes only when it equals an
«alt» entry (compared after common.klartext, which is how the website shows
the naming texts). Idempotent. Staging -> validate -> swap.

The naming chain (scripts/run_begriffe.py) rebuilds those texts from the
panel outputs and therefore runs this script as its last step. export_json.py
refuses to export a naming or basis text that still says «Datum» without a
verdict here, so a new text cannot slip through unreviewed. Both read the
verdicts through citygov/domain/wortwahl.py (lade, offen).

    python3 scripts/apply_wortwahl.py
"""
import os, shutil, sys
from citygov.core.common import DB_PATH, connect, klartext
from citygov.checks.validate_db import validate
from citygov.domain.wortwahl import lade

# (table, text column, shown through klartext?)
SPALTEN = [
    ("begriff_label", "grund", True),
    ("begriff_label", "pruefart_grund", True),
    ("begriff_label", "rolle", False),
    ("begriff_vorschlag", "begruendung", True),
    ("begriff_vorschlag", "pruefung", True),
    ("data_field", "definition", False),
    ("data_field", "basis_begruendung", False),
]


def main():
    ersetzen, behalten = lade()
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n = {}
    for tab, col, kl in SPALTEN:
        for r in c.execute(f'SELECT rowid AS k, "{col}" AS v FROM {tab} WHERE "{col}" LIKE \'%Datum%\'').fetchall():
            gezeigt = klartext(r["v"]) if kl else r["v"]
            neu = ersetzen.get(gezeigt)
            if neu is not None and neu != r["v"]:
                c.execute(f'UPDATE {tab} SET "{col}"=? WHERE rowid=?', [neu, r["k"]])
                n[f"{tab}.{col}"] = n.get(f"{tab}.{col}", 0) + 1
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st)
        print("ABORT:", *errs[:5], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    for k, v in sorted(n.items()):
        print(f"  {k}: {v} Zeile(n) umformuliert")
    if not n:
        print("  nichts zu ändern (bereits angewandt)")


if __name__ == "__main__":
    main()
