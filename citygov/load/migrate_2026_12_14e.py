#!/usr/bin/env python3
"""The table formflow goes: the databank no longer holds guided questionnaires (2026-12-14).

Owner decision of 2026-12-14: two side parts are deleted from the project, because they are no
part of what the databank answers (which data a Formular asks for, on which legal basis):

  * the guided forms — a prototype page with a step-by-step questionnaire for 55 of the
    Formulare, stored as one JSON text per Formular in formflow;
  * the synthetic example vault. It was a file of its own and leaves no trace in citygov.db.

This migration drops formflow (55 rows) and nothing else. No table refers to it, no permanent
identifier names a questionnaire, and the last state stays readable in the Git history of
citygov.db. What the questionnaires were built from (Datenfelder, Teilfelder, eCH elements, parties)
belongs to the databank itself and stays; so does the prefill rule (citygov_prefill.json).

Gates: no foreign key of another table points at formflow; the definition of every other table,
index and trigger and every row of every other table hash the same before and after (the DVSH
harvest tables are named separately, with the hash of scripts/migrate_2026_12_13.py); the
integrity gate passes. The file is then compacted (VACUUM), so that the text of the dropped rows does
not stay readable as free space. Staging -> validate -> swap; idempotent: without the table nothing is
written.

    python3 scripts/migrate_2026_12_14e.py [--trocken]
"""
import hashlib, os, shutil, sys
from citygov.core.common import DB_PATH, connect
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_12_13 import dvsh_abdruck

TABELLE = "formflow"


def tabellen(c):
    """The names of all tables but the one that goes (sqlite's own tables included)."""
    return [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name!=? ORDER BY name", [TABELLE])]


def abdruck(c, t):
    """sha256 over every row of a table, each value with its type, in the order SQLite reads them (nothing
    but formflow is touched, so that order is the same before and after)."""
    h = hashlib.sha256()
    for r in c.execute(f'SELECT * FROM "{t}"'):
        for v in r:
            h.update(f"{type(v).__name__}:{v!r}\x1f".encode("utf-8", "surrogatepass"))
        h.update(b"\x1e")
    return h.hexdigest()


def zustand(c):
    """{table: hash of its rows} and the definitions of everything that does not belong to formflow."""
    definitionen = [tuple(r) for r in c.execute(
        "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE tbl_name!=? ORDER BY type, name", [TABELLE])]
    return {t: abdruck(c, t) for t in tabellen(c)}, definitionen


def main():
    trocken = "--trocken" in sys.argv
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    if not c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", [TABELLE]).fetchone():
        c.close(); os.remove(st)
        print(f"nichts zu tun: die Tabelle {TABELLE} gibt es nicht (mehr)")
        return
    verweise = [t for t in tabellen(c) if any(r["table"] == TABELLE for r in c.execute(f'PRAGMA foreign_key_list("{t}")'))]
    if verweise:
        c.close(); os.remove(st)
        sys.exit(f"ABBRUCH (nichts geschrieben): auf {TABELLE} verweisen noch {', '.join(verweise)}")
    n = c.execute(f"SELECT COUNT(*) FROM {TABELLE}").fetchone()[0]
    vorher, dvsh = zustand(c), dvsh_abdruck(c)
    c.execute(f"DROP TABLE {TABELLE}")
    c.commit()
    nachher = zustand(c)
    errs = validate(c)
    if dvsh_abdruck(c) != dvsh:
        errs.insert(0, "die DVSH-Tabellen hätten sich geändert — nur das Dashboard darf sich ändern")
    if nachher != vorher:
        anders = sorted(t for t in set(vorher[0]) | set(nachher[0]) if vorher[0].get(t) != nachher[0].get(t))
        errs.insert(0, "ausser formflow hätte sich mehr geändert: " + (", ".join(anders) or "eine Definition"))
    if not errs:
        c.execute("VACUUM")                # the text of the dropped rows stays readable as free space otherwise
        if zustand(c) != vorher:
            errs.append("das Verdichten der Datei hätte eine Tabelle geändert")
    c.close()
    if errs:
        os.remove(st); sys.exit("ABORT:\n  " + "\n  ".join(errs[:5]))
    text = f"Tabelle {TABELLE} entfernt ({n} Zeilen); {len(nachher[0])} andere Tabellen unverändert (Abdruck je Tabelle gleich)"
    if trocken:
        os.remove(st)
        print("trocken: " + text)
        return
    os.replace(st, DB_PATH)
    print(text)


if __name__ == "__main__":
    main()
