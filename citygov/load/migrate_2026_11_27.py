#!/usr/bin/env python3
"""One-off data correction of 2026-11-27 — the owner's decision on rows that are no service,
with its evidence (quellen/korrekturen/formulare_ohne_service_2026-11-27.json), applied
staging -> validate -> swap. Idempotent: a second run changes nothing and reports 0.

Owner, 2026-11-27: «Formulare that have a service row of their own should be put in like an
uncategorised Formulare category», scope «Only the ~36 non-services». The rows the DVSH
comparison of 2026-11-26 judged to be no service of their own (reviewed verdicts in
dvsh_abgleich) stop being services:

  1. service.art: 'service' (every row so far) or 'sammlung' — one row «Formulare ohne Service»
     (slug formulare-ohne-service) holds the Formulare that belong to no procedure; it is never
     counted as a service.
  2. A Formular whose procedure is known (the comparison names the target service) moves under
     it. Gates: the Formular sits under the recorded row or already under the target; the
     target exists, is a service and is not itself dissolved.
  3. The other Formulare move into the collection. Gate: under the recorded row or already there.
  4. The emptied rows are dissolved (their Formulare left first; never a row with a DVSH model,
     a live page or an online target; a merged row's SHEP page follows it to its target, as in the
     merges of 2026-10-28, while its harvest-log rows stay (what DVSH removed is a fact about that row);
     a row without target and with such a row stops the run). Legacy rows (finding,
     service_requirement) follow the Formular — to the target, else to the collection.
     Rows pointing at them go: Themengruppen, legacy
     rows, the comparison's verdict on the row; a comparison verdict that names the row as its
     target keeps the verdict and loses the target. The identifiers turn «entfallen» at the next
     build; where a target exists, quellen/kennung_abloesungen.json records «abgelöst durch».

    python3 scripts/migrate_2026_11_27.py
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.core import entfernt
from citygov.checks.validate_db import validate

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "formulare_ohne_service_2026-11-27.json")
NIE = ("dvsh_service", "shep_service", "portal_service", "online_ziel", "online_formular_seite", "online_datei")


def main():
    ev = json.load(open(BELEG, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n = {"spalte": 0, "sammlung": 0, "verschoben": 0, "in_sammlung": 0, "aufgeloest": 0, "altzeilen": 0}
    fehler = []
    if "art" not in {r[1] for r in c.execute("PRAGMA table_info(service)")}:
        c.execute("ALTER TABLE service ADD COLUMN art TEXT NOT NULL DEFAULT 'service' "
                  "CHECK (art IN ('service','sammlung'))")
        n["spalte"] = 1
    sm = ev["sammlung"]
    r = c.execute("SELECT id, art FROM service WHERE slug=?", [sm["slug"]]).fetchone()
    if r is None:
        c.execute("INSERT INTO service(slug, name, description, in_dvsh, art) VALUES(?,?,?,0,'sammlung')",
                  [sm["slug"], sm["name"], sm["beschreibung"]])
        sid_s = c.execute("SELECT last_insert_rowid()").fetchone()[0]
        n["sammlung"] = 1
    elif r["art"] != "sammlung":
        fehler.append(f"Slug {sm['slug']} gehört einem Service")
        sid_s = None
    else:
        sid_s = r["id"]
    weg = {a["service_id"] for a in ev["aufloesen"]}
    # a Formular a later reviewed migration removed (migrate_2026_11_27b.py) is not looked for
    spaeter_weg = set(entfernt.formulare())
    for m in ev["verschieben"]:
        if m["form_id"] in spaeter_weg and not c.execute("SELECT 1 FROM form WHERE id=?", [m["form_id"]]).fetchone():
            continue
        f = c.execute("SELECT service_id FROM form WHERE id=?", [m["form_id"]]).fetchone()
        z = c.execute("SELECT art FROM service WHERE id=?", [m["nach_service_id"]]).fetchone()
        if f is None or z is None or z["art"] != "service" or m["nach_service_id"] in weg:
            fehler.append(f"Formular {m['form_id']}: Formular oder Ziel-Service {m['nach_service_id']} nicht gültig"); continue
        if f["service_id"] == m["nach_service_id"]:
            continue
        if f["service_id"] != m["von_service_id"]:
            fehler.append(f"Formular {m['form_id']}: steht unter {f['service_id']}, nicht {m['von_service_id']}"); continue
        c.execute("UPDATE form SET service_id=? WHERE id=?", [m["nach_service_id"], m["form_id"]])
        n["verschoben"] += 1
    for m in ev["in_sammlung"]:
        f = c.execute("SELECT service_id FROM form WHERE id=?", [m["form_id"]]).fetchone()
        if f is None and m["form_id"] in spaeter_weg:
            continue
        if f is None:
            fehler.append(f"Formular {m['form_id']}: fehlt"); continue
        if f["service_id"] == sid_s:
            continue
        if f["service_id"] != m["von_service_id"]:
            fehler.append(f"Formular {m['form_id']}: steht unter {f['service_id']}, nicht {m['von_service_id']}"); continue
        c.execute("UPDATE form SET service_id=? WHERE id=?", [sid_s, m["form_id"]])
        n["in_sammlung"] += 1
    refs = []
    for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type='table'"):
        for fk in c.execute(f"PRAGMA foreign_key_list({t})"):
            if fk[2] == "service" and fk[4] == "id":
                refs.append((t, fk[3]))
    for a in ev["aufloesen"]:
        sid = a["service_id"]
        if not c.execute("SELECT 1 FROM service WHERE id=?", [sid]).fetchone():
            continue                                              # already dissolved (idempotent)
        if c.execute("SELECT 1 FROM form WHERE service_id=?", [sid]).fetchone():
            fehler.append(f"Service {sid}: hält noch Formulare"); continue
        if a.get("nach_service_id"):     # a merge: the SHEP page follows (as 2026-10-28); the harvest log
            # stays with the dissolved row — «DVSH removed it» is a fact about that row, not about the target
            c.execute("UPDATE shep_service SET service_id=? WHERE service_id=?", [a["nach_service_id"], sid])
        if any(c.execute(f"SELECT 1 FROM {t} WHERE {col}=?", [sid]).fetchone()
               for t, col in refs if t in NIE):
            fehler.append(f"Service {sid}: hat eine DVSH-, SHEP-, Live- oder Online-Zeile"); continue
        # legacy rows (auto-draft era) follow the Formular: to the target, else to the collection —
        # a row the destination already holds is dropped, not duplicated (as apply_consolidation.py)
        ziel = a.get("nach_service_id") or sid_s
        for t in ("finding", "service_requirement"):
            if c.execute("SELECT 1 FROM sqlite_master WHERE name=?", [t]).fetchone():
                n["altzeilen"] += c.execute(f"UPDATE OR IGNORE {t} SET service_id=? WHERE service_id=?", [ziel, sid]).rowcount
        c.execute("UPDATE dvsh_abgleich SET ziel_service_id=NULL WHERE ziel_service_id=?", [sid])
        c.execute("DELETE FROM dvsh_abgleich WHERE art='service' AND ref_id=?", [sid])
        for t, col in refs:
            if t not in ("service", "form", "dvsh_abgleich"):
                c.execute(f"DELETE FROM {t} WHERE {col}=?", [sid])
        c.execute("DELETE FROM service WHERE id=?", [sid])
        n["aufgeloest"] += 1
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    if not any(n.values()):
        os.remove(st); print("migrate_2026_11_27: nichts zu tun (schon angewendet)"); return
    os.replace(st, DB_PATH)
    print(f"migrate_2026_11_27: {n['verschoben']} Formulare unter ihr Verfahren, {n['in_sammlung']} in «Formulare ohne "
          f"Service», {n['aufgeloest']} Zeilen aufgelöst, {n['altzeilen']} Altzeilen umgehängt"
          + (", Sammlung angelegt" if n["sammlung"] else ""))


if __name__ == "__main__":
    main()
