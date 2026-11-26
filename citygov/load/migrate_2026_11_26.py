#!/usr/bin/env python3
"""One-off data correction of 2026-11-26, with its evidence, applied staging ->
validate -> swap. Idempotent: a second run changes nothing, reports 0 and leaves
citygov.db untouched.

  1. form.dvsh_match: 19 texts name the databank's service id after «DVSH» instead of
     the DVSH id (found by the quality check of 2026-11-26, second-reviewed;
     quellen/korrekturen/dvsh_match_ids_2026-11-26.json). Gates per row: the form
     still sits under the recorded service, the old number equals that service id and
     is not a DVSH model of it, the new number is a DVSH model row of that service.
  2. dvsh_service.match_kind: a rerun of load_dvsh_harvest.py wrote «kept» over how each link was
     first made (fixed the same day: a rerun keeps the first kind); 44 values restored from the
     databank states before and after the first load of the 2026-11-26 harvest
     (quellen/korrekturen/dvsh_match_kind_2026-11-26.json). Gates per row: the DVSH model is
     still linked to the recorded service and its kind is «kept» (else untouched or already done).

    python3 scripts/migrate_2026_11_26.py
"""
import json, os, re, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate

BELEG_IDS = os.path.join(ROOT, "quellen", "korrekturen", "dvsh_match_ids_2026-11-26.json")
BELEG_KIND = os.path.join(ROOT, "quellen", "korrekturen", "dvsh_match_kind_2026-11-26.json")


def match_kind(c):
    with open(BELEG_KIND, encoding="utf-8") as fh:
        liste = json.load(fh)["match_kind"]
    n, fehler = 0, []
    for e in liste:
        r = c.execute("SELECT service_id, match_kind FROM dvsh_service WHERE dvsh_id=?", [e["dvsh_id"]]).fetchone()
        if r is None or r["match_kind"] != "kept":
            continue          # gone from a later harvest, or already restored: nothing to do (idempotent)
        if r["service_id"] != e["service_id"]:
            fehler.append(f"DVSH {e['dvsh_id']}: an Service {r['service_id']} statt {e['service_id']}"); continue
        c.execute("UPDATE dvsh_service SET match_kind=? WHERE dvsh_id=?", [e["match_kind"], e["dvsh_id"]])
        n += 1
    return n, fehler


def dvsh_ids(c):
    with open(BELEG_IDS, encoding="utf-8") as fh:
        liste = json.load(fh)["korrekturen"]
    n, fehler = 0, []
    for e in liste:
        r = c.execute("SELECT service_id, dvsh_match FROM form WHERE id=?", [e["form_id"]]).fetchone()
        if r is None:
            fehler.append(f"Formular {e['form_id']}: fehlt"); continue
        if not re.search(re.escape(e["alt"]) + r"\b", r["dvsh_match"] or ""):
            continue                                              # already corrected (idempotent)
        alt, neu = int(e["alt"].split()[1]), int(e["neu"].split()[1])
        if r["service_id"] != e["service_id"] or alt != r["service_id"]:
            fehler.append(f"Formular {e['form_id']}: Service oder alte Nummer weichen vom Beleg ab"); continue
        if c.execute("SELECT 1 FROM dvsh_service WHERE dvsh_id=? AND service_id=?", [alt, r["service_id"]]).fetchone():
            fehler.append(f"Formular {e['form_id']}: {e['alt']} ist doch ein DVSH-Modell des Services"); continue
        if not c.execute("SELECT 1 FROM dvsh_service WHERE dvsh_id=? AND service_id=?", [neu, r["service_id"]]).fetchone():
            fehler.append(f"Formular {e['form_id']}: {e['neu']} ist kein DVSH-Modell von Service {r['service_id']}"); continue
        c.execute("UPDATE form SET dvsh_match=? WHERE id=?",
                  [re.sub(re.escape(e["alt"]) + r"\b", e["neu"], r["dvsh_match"]), e["form_id"]])
        n += 1
    return n, fehler


def main():
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n1, fehler = dvsh_ids(c)
    n2, f2 = match_kind(c)
    fehler += f2
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    if not (n1 or n2):
        os.remove(st); print("migrate_2026_11_26: nichts zu tun (schon angewendet)"); return
    os.replace(st, DB_PATH)
    print(f"migrate_2026_11_26: {n1} dvsh_match-Texte mit der richtigen DVSH-ID, {n2} match_kind wiederhergestellt")


if __name__ == "__main__":
    main()
