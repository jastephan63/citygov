#!/usr/bin/env python3
"""One-off data correction of 2026-12-13 — the DVSH sweep, decision D513 (the Spitex edition of the
«Berichtsformular Ausbildungsoffensive»), with its evidence, applied staging -> validate -> swap.
Idempotent until Formular 74 is read afresh (2026-12-14, migrate_2026_12_14d.py): that re-read replaced the
fields 3854, 3856 and 3862 this migration changes, so since then a rerun stops at its gates and writes nothing.

The DVSH (service 202, «Kantonale Spitex-Erhebung») demands the «Berichtsformular Ausbildungsoffensive»
from every Spitex organisation as a mandatory document with its own step and deadline, just like the
«Spitex Kennzahlenset» (Formular 559) — but offers no file. The databank held the Spitex edition only as
a further file (document 78) of Formular 74, the edition for hospitals and nursing homes, under a service
the DVSH does not know. Owner, 2026-12-13: «Do what you think best and makes most sense for the three
formulare, Beilage and so forth» and «When in doubt, do what the DVSH does». One evidence file:

  quellen/korrekturen/spitex_D513_2026-12-13.json

Order (the evidence names it): first scripts/load_uebernahme.py quellen/dokumente/uebernahme_2026-12-13.json
takes the file over as a new Formular under service 513; then this migration; then the fields and every
layer of the new Formular; only then kennungen.py and ./build.sh (in between, the identifier of the
angabe eSH-0013 klvHoursProvided would fall «entfallen» for a moment).

Steps (all gates first — nothing is written when one fails):
  1. The new Formular, found by its file_hash (never by a fixed id), gets the office of its file.
  2. document 78 (the Spitex file) moves from Formular 74 to the new Formular.
  3. Formular 74 gives up what only the Spitex edition has: the parts «Anzahl VZÄ Pflege FH/HF» and
     «Anzahl geleistete KLV-Stunden» of field 3856 (rows, their party rows, the raw extraction record),
     the Spitex widgets of fields 3856/3862 and the Spitex organisations among the values of field 3854.
     The two points leave its stage-B2 party verdict too — rollen.urteil_anwenden() drops a verdict whose
     points are not exactly the current ones, and all 49 other points would fall back to stage B1.
  4. dvsh_abgleich (our own verdicts on the comparison of 26.11.2026): Formular 74 «umgesetzt», and a
     verdict row for the new Formular (else it counts as «ohne Urteil»).
The legacy auto-draft rows of Formular 74 (form_field, field_mapping, requirement, service_requirement)
stay as they are: not exported, and a DELETE on form_field fails on field_mapping's foreign key.
Only the dashboard changes: the DVSH tables dvsh_service and dvsh_organisation must hash the same before
and after, or nothing is swapped (owner 2026-12-13: «Nothing in the DVSH should change», «only our
dashboard should change»). The Formular files are never touched.

    python3 scripts/migrate_2026_12_13c.py [--trocken]
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_12_13 import dvsh_abdruck

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "spitex_D513_2026-12-13.json")
FELDER = ("subfields", "source_widgets", "allowed_values")


def neues_formular(c, b):
    rows = c.execute("SELECT id, service_id, publisher_dienststelle FROM form WHERE file_hash=?",
                     [b["neues_formular"]["file_hash"]]).fetchall()
    return rows[0] if len(rows) == 1 else None


def liste(x):
    v = json.loads(x) if x else []
    return v if isinstance(v, list) else []


def pruefen(c, b):
    """Every gate; returns the list of failures (empty = the migration may run)."""
    f = []
    nf = b["neues_formular"]
    r = neues_formular(c, b)
    if not r:
        return [f"das neue Formular (file_hash {nf['file_hash'][:12]}…) fehlt oder ist doppelt — zuerst "
                "scripts/load_uebernahme.py quellen/dokumente/uebernahme_2026-12-13.json"]
    fid = r["id"]
    if r["service_id"] != nf["service_id"]:
        f.append(f"Formular {fid} steht unter Service {r['service_id']}, nicht {nf['service_id']}")
    if r["publisher_dienststelle"] not in (None, nf["publisher_dienststelle"]):
        f.append(f"Formular {fid}: Dienststelle heute {r['publisher_dienststelle']!r}")
    if not c.execute("SELECT 1 FROM dienststelle WHERE name=?", [nf["publisher_dienststelle"]]).fetchone():
        f.append(f"Dienststelle {nf['publisher_dienststelle']!r} fehlt")
    d = b["dokument"]
    r = c.execute("SELECT form_id, source_file FROM document WHERE id=?", [d["id"]]).fetchone()
    if not r or r["source_file"] != d["source_file"] or r["form_id"] not in (d["vorher_form_id"], fid):
        f.append(f"document {d['id']}: heute {r and dict(r)}")
    p = b["partei_urteil"]
    r = c.execute("SELECT file_hash, punkte FROM partei_urteil WHERE form_id=?", [p["form_id"]]).fetchone()
    if not r or r["file_hash"] != p["file_hash"]:
        f.append(f"partei_urteil {p['form_id']}: fehlt oder auf einer anderen Datei")
    elif not all(isinstance(x, dict) and "key" in x for x in liste(r["punkte"])):
        f.append(f"partei_urteil {p['form_id']}: Punkte ohne Schlüssel")
    for t in b["teilfelder_weg"]:
        r = c.execute("SELECT data_field_id, name FROM data_subfield WHERE id=?", [t["id"]]).fetchone()
        if r and (r["data_field_id"], r["name"]) != (t["data_field_id"], t["name"]):
            f.append(f"data_subfield {t['id']}: heute {dict(r)}")
        r = c.execute("SELECT form_id FROM data_field WHERE id=?", [t["data_field_id"]]).fetchone()
        if not r or r["form_id"] != t["form_id"]:
            f.append(f"data_field {t['data_field_id']} gehört nicht zu Formular {t['form_id']}")
    for e in b["felder"]:
        if e["feld"] not in FELDER:
            f.append(f"data_field {e['id']}: Spalte {e['feld']} nicht vorgesehen"); continue
        r = c.execute(f"SELECT form_id, {e['feld']} v FROM data_field WHERE id=?", [e["id"]]).fetchone()
        if not r or r["form_id"] != 74:
            f.append(f"data_field {e['id']} fehlt oder gehört nicht zu Formular 74"); continue
        heute = liste(r["v"])
        if "vorher" in e:
            if heute not in (e["vorher"], e["nachher"]):
                f.append(f"data_field {e['id']}.{e['feld']}: weder vorher noch nachher")
        elif any(x not in heute for x in e["entfernen"]) and any(x in heute for x in e["entfernen"]):
            f.append(f"data_field {e['id']}.{e['feld']}: nur ein Teil der zu entfernenden Werte da")
    u = b["abgleich_umgesetzt"]
    r = c.execute("SELECT vorschlag FROM dvsh_abgleich WHERE art=? AND ref_id=?", [u["art"], u["ref_id"]]).fetchone()
    if not r or r["vorschlag"] != u["vorschlag"]:
        f.append(f"dvsh_abgleich {u['art']} {u['ref_id']}: heute {r and dict(r)}")
    a = b["abgleich_neu"]
    if a["ziel_service_id"] != nf["service_id"] or \
            not c.execute("SELECT 1 FROM dvsh_service WHERE dvsh_id=? AND service_id=?", [a["dvsh_id"], a["ziel_service_id"]]).fetchone():
        f.append(f"DVSH {a['dvsh_id']} gehört nicht zu Service {a['ziel_service_id']}")
    return f


def main():
    trocken = "--trocken" in sys.argv
    b = json.load(open(BELEG, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    fehler = pruefen(c, b)
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH (nichts geschrieben):\n  " + "\n  ".join(fehler))
    abdruck = dvsh_abdruck(c)
    fid = neues_formular(c, b)["id"]
    n = dict.fromkeys(("formular", "dokument", "partei_urteil", "teilfeld_weg", "partei_weg", "feld", "abgleich"), 0)
    # 1: the office of the new Formular
    n["formular"] += c.execute("UPDATE form SET publisher_dienststelle=? WHERE id=? AND publisher_dienststelle IS NULL",
                               [b["neues_formular"]["publisher_dienststelle"], fid]).rowcount
    # 2: the Spitex file follows its Formular
    d = b["dokument"]
    n["dokument"] += c.execute("UPDATE document SET form_id=?, classification_note=? WHERE id=? AND form_id=? AND source_file=?",
                               [fid, d["classification_note"]["nachher"], d["id"], d["vorher_form_id"], d["source_file"]]).rowcount
    # 3: Formular 74 gives up the Spitex parts — verdict, part rows, party rows, raw record
    p = b["partei_urteil"]
    punkte = liste(c.execute("SELECT punkte FROM partei_urteil WHERE form_id=?", [p["form_id"]]).fetchone()[0])
    rest = [x for x in punkte if x["key"] not in p["entfernen_keys"]]
    if len(rest) != len(punkte):
        n["partei_urteil"] += c.execute("UPDATE partei_urteil SET punkte=? WHERE form_id=? AND file_hash=?",
                                        [json.dumps(rest, ensure_ascii=False), p["form_id"], p["file_hash"]]).rowcount
    for t in b["teilfelder_weg"]:
        n["teilfeld_weg"] += c.execute("DELETE FROM data_subfield WHERE id=? AND data_field_id=? AND name=?",
                                       [t["id"], t["data_field_id"], t["name"]]).rowcount
    for z in b["datenpunkt_partei_weg"]:
        n["partei_weg"] += c.execute("DELETE FROM datenpunkt_partei WHERE data_field_id=? AND teil=? AND form_id=?",
                                     [z["data_field_id"], z["teil"], z["form_id"]]).rowcount
    for e in b["felder"]:
        heute = liste(c.execute(f"SELECT {e['feld']} FROM data_field WHERE id=?", [e["id"]]).fetchone()[0])
        neu = e["nachher"] if "vorher" in e else [x for x in heute if x not in e["entfernen"]]
        if neu != heute:
            n["feld"] += c.execute(f"UPDATE data_field SET {e['feld']}=? WHERE id=?",
                                   [json.dumps(neu, ensure_ascii=False), e["id"]]).rowcount
    # 4: our verdicts on the comparison
    u, a = b["abgleich_umgesetzt"], b["abgleich_neu"]
    text = u["text"].replace("<neu>", str(fid))
    n["abgleich"] += c.execute("UPDATE dvsh_abgleich SET umgesetzt=? WHERE art=? AND ref_id=? AND umgesetzt IS NOT ?",
                               [text, u["art"], u["ref_id"], text]).rowcount
    n["abgleich"] += c.execute("INSERT OR IGNORE INTO dvsh_abgleich(art, ref_id, grund, korrekt, befund, beleg, vorschlag, "
                               "dvsh_id, ziel_service_id, abzug) VALUES(?,?,?,?,?,?,?,?,?,?)",
                               [a["art"], fid, a["grund"], a["korrekt"], a["befund"], a["beleg"], a["vorschlag"],
                                a["dvsh_id"], a["ziel_service_id"], a["abzug"]]).rowcount
    c.commit()
    errs = validate(c)
    if dvsh_abdruck(c) != abdruck:
        errs.insert(0, "die DVSH-Tabellen (dvsh_service, dvsh_organisation) hätten sich geändert — nur das Dashboard darf sich ändern")
    c.close()
    if errs:
        os.remove(st); sys.exit("ABORT:\n  " + "\n  ".join(errs[:5]))
    geaendert = sum(n.values())
    if trocken or not geaendert:
        os.remove(st)
        print(("trocken: " if trocken else "") + ("nichts zu tun" if not geaendert else ", ".join(f"{k} {v}" for k, v in n.items() if v)))
        return
    os.replace(st, DB_PATH)
    print(f"Entscheid D513 (Formular {fid}): " + ", ".join(f"{k} {v}" for k, v in n.items() if v))


if __name__ == "__main__":
    main()
