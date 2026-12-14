#!/usr/bin/env python3
"""Basis type of the cited fields of both editions of the «Berichtsformular Ausbildungsoffensive»
(decision D513 of 2026-12-13, Angleichung of 2026-12-14).

The legal-basis panel of 2026-12-14 (quellen/dokumente/panel_2026-12-14/recht/: first judgement and
sceptical second review per Formular, then the Angleichung of the Spitex edition 602 with the edition
for hospitals and nursing homes 74, angleichung_602_74.json) gave these fields articles;
scripts/load_field_legal.py writes the citations but not the basis type. The evidence now lists the ten
fields of Formular 602: the eleven entries for the then fields of Formular 74 were applied and later
removed, because the final review had Formular 74 read afresh the same day and those fields replaced
(its new fields: scripts/migrate_2026_12_14d.py; five cut reasons of 602: scripts/migrate_2026_12_14c.py).
quellen/korrekturen/d513_basis_2026-12-14.json
lists per field the citations the panel loaded, the state before and after: basis_typ «artikel»
(reason cleared, no_basis 0, the convention of scripts/migrate_2026_12_13b.py) and the second opinion
on the new basis (panel_review, kind 'basis'). Gates: the field is the recorded one (id, Formular,
name); its citations are exactly the recorded ones; its state is «vorher» or already «nachher» (with
the reason a later migration recorded as its correction); the
review reason is at most 380 characters and does not say «Datum». The DVSH harvest tables are not
touched. Staging -> validate -> swap; idempotent.

    python3 scripts/migrate_2026_12_14b.py [--trocken]
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_12_13 import dvsh_abdruck

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "d513_basis_2026-12-14.json")
# five reasons cut at an abbreviation, replaced by scripts/migrate_2026_12_14c.py (final review, finding daten602#6)
_SPAETER = os.path.join(ROOT, "quellen", "korrekturen", "d513_endpruefung_2026-12-14.json")
SPAETER = ({x["id"]: x["nachher"] for x in json.load(open(_SPAETER, encoding="utf-8")).get("review_gruende", [])}
           if os.path.isfile(_SPAETER) else {})


def zitate(c, did):
    return sorted(f"{r[0]} {r[1]}" for r in c.execute(
        "SELECT COALESCE(l.cantonal_ref, 'SR ' || l.sr_number), a.article_no FROM data_field_legal_basis lb "
        "JOIN article a ON a.id=lb.article_id JOIN law l ON l.id=a.law_id WHERE lb.data_field_id=?", [did]))


def pruefen(c, b):
    fehler, tun = [], []
    for f in b["felder"]:
        wo = f"Feld {f['id']}"
        row = c.execute("SELECT form_id, name, basis_typ, basis_begruendung, no_basis FROM data_field WHERE id=?",
                        [f["id"]]).fetchone()
        if not row or (row["form_id"], row["name"]) != (f["form_id"], f["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        if zitate(c, f["id"]) != sorted(f["zitate"]):
            fehler.append(f"{wo}: die Zitate sind nicht die des Panels"); continue
        grund = f["nachher"]["review"]["grund"] or ""
        if not grund or len(grund) > 380 or "Datum" in grund:
            fehler.append(f"{wo}: Grund der Zweitmeinung fehlt, ist länger als 380 Zeichen oder sagt «Datum»"); continue
        rv = c.execute("SELECT urteil, grund FROM panel_review WHERE kind='basis' AND item_id=?", [f["id"]]).fetchone()
        jetzt = (row["basis_typ"], row["basis_begruendung"], row["no_basis"],
                 {"urteil": rv["urteil"], "grund": rv["grund"]} if rv else None)
        v, n = f["vorher"], f["nachher"]
        if jetzt == (n["basis_typ"], n["basis_begruendung"], n["no_basis"], n["review"]):
            continue
        spaeter = SPAETER.get(f["id"])         # the reason replaced by a later recorded correction counts as done
        if spaeter and rv and jetzt == (n["basis_typ"], n["basis_begruendung"], n["no_basis"],
                                        {"urteil": n["review"]["urteil"], "grund": spaeter}):
            continue
        if jetzt != (v["basis_typ"], v["basis_begruendung"], v["no_basis"], v["review"]):
            fehler.append(f"{wo}: Zustand ist weder «vorher» noch «nachher»"); continue
        tun.append(f)
    return tun, fehler


def main():
    trocken = "--trocken" in sys.argv
    b = json.load(open(BELEG, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    tun, fehler = pruefen(c, b)
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH (nichts geschrieben):\n  " + "\n  ".join(fehler))
    abdruck = dvsh_abdruck(c)
    for f in tun:
        c.execute("UPDATE data_field SET basis_typ='artikel', basis_begruendung=NULL, no_basis=0 WHERE id=?", [f["id"]])
        r = f["nachher"]["review"]
        c.execute("INSERT OR REPLACE INTO panel_review(kind, item_id, urteil, grund) VALUES('basis',?,?,?)",
                  [f["id"], r["urteil"], r["grund"]])
    c.commit()
    errs = validate(c)
    if dvsh_abdruck(c) != abdruck:
        errs.insert(0, "die DVSH-Tabellen (dvsh_service, dvsh_organisation) hätten sich geändert — nur das Dashboard darf sich ändern")
    c.close()
    if errs:
        os.remove(st); sys.exit("ABORT:\n  " + "\n  ".join(errs[:5]))
    if trocken or not tun:
        os.remove(st)
        print(("trocken: " if trocken else "") + (f"{len(tun)} Felder würden «artikel»" if tun else "nichts zu tun"))
        return
    os.replace(st, DB_PATH)
    formulare = sorted({f["form_id"] for f in tun})
    print(f"{len(tun)} Felder der Formulare {', '.join(map(str, formulare))} tragen basis_typ «artikel»")


if __name__ == "__main__":
    main()
