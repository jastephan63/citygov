#!/usr/bin/env python3
"""Load WHY the DVSH model lacks a service or Formular the databank holds — and whether the
databank is right to hold it so (owner request 2026-11-26: «If i have something it doesnt, I
want to know why and determine whether it is correct»).

Every service without a DVSH model row and every Formular whose file no DVSH model offers was
judged by a panel against the full DVSH harvest (all services incl. drafts and the trash, the
earlier harvests, the files and their sha256), the collection the Formulare came from and the
history of the row — and a sceptical second review re-searched each one for a missed DVSH match
and refuted what its evidence did not carry. Only the second review is loaded; the first verdict
is kept where the review changed it. Evidence: quellen/dokumente/dvsh_abgleich_<date>.json
({abzug, items:[{art, id, titel, grund, korrekt, befund, beleg, vorschlag, dvsh_id,
ziel_service_id, erst_grund?, erst_korrekt?}]}).

Gates: the harvest is a logged DVSH harvest; vocabularies (also of the first verdict); the
service / Formular exists; a named DVSH id is a model of the current harvest or one a logged
harvest removed; «mit DVSH verknüpfen» names a DVSH model, «in einem anderen Service aufgehen» /
«unter einen anderen Service stellen» a target service that exists and is not the item's own;
finding and evidence are written out. The table's CHECKs cover the first verdict too. A verdict
on a row a reviewed migration dissolved (quellen/korrekturen/formulare_ohne_service_*.json and
einordnung_*.json, «aufloesen») or removed (quellen/korrekturen/entfernt_*.json, citygov.core.entfernt)
is not loaded; one that names such a row as its target loses the target. The table is rebuilt from the file (idempotent). Staging -> validate -> swap.

    python3 scripts/load_dvsh_abgleich.py quellen/dokumente/dvsh_abgleich_<date>.json
"""
import glob, json, os, shutil, sys
from citygov.core.common import DB_PATH, ROOT, connect
from citygov.core import entfernt
from citygov.checks.validate_db import validate

GRUND = ("dvsh_dienststelle_nicht_modelliert", "dvsh_dienststelle_teilweise", "dvsh_anders_geschnitten",
         "frueher_im_dvsh", "kein_eigener_service", "intern",
         "service_nicht_im_dvsh", "dvsh_andere_ausgabe", "dvsh_nennt_ohne_datei", "dvsh_kanal_ohne_datei",
         "zusatzformular", "falscher_service", "kein_formular", "duplikat", "veraltet", "sonstiges")
KORREKT = ("ja", "nein", "teilweise", "unklar")
VORSCHLAG = ("behalten", "mit_dvsh_verknuepfen", "in_service_aufgehen", "service_wechseln",
             "kennzeichen_berichtigen", "als_ausgabe_erfassen", "kein_formular_erfassen", "entscheid_noetig")

DDL = f"""
CREATE TABLE IF NOT EXISTS dvsh_abgleich (
    art             TEXT NOT NULL CHECK (art IN ('service','formular')),
    ref_id          INTEGER NOT NULL,
    grund           TEXT NOT NULL CHECK (grund IN ({','.join(repr(g) for g in GRUND)})),
    korrekt         TEXT NOT NULL CHECK (korrekt IN ({','.join(repr(g) for g in KORREKT)})),
    befund          TEXT NOT NULL,
    beleg           TEXT NOT NULL,
    vorschlag       TEXT NOT NULL CHECK (vorschlag IN ({','.join(repr(g) for g in VORSCHLAG)})),
    dvsh_id         INTEGER,
    ziel_service_id INTEGER REFERENCES service(id),
    erst_grund      TEXT CHECK (erst_grund IS NULL OR erst_grund IN ({','.join(repr(g) for g in GRUND)})),
    erst_korrekt    TEXT CHECK (erst_korrekt IS NULL OR erst_korrekt IN ({','.join(repr(g) for g in KORREKT)})),
    abzug           TEXT NOT NULL,
    umgesetzt       TEXT,              -- a proposal the owner carried out (reviewed migration), with date
    PRIMARY KEY (art, ref_id));
"""


def main():
    path = sys.argv[1]
    rec = json.load(open(path, encoding="utf-8"))
    abzug = rec["abzug"]
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    c.execute("DROP TABLE IF EXISTS dvsh_abgleich")
    c.executescript(DDL)
    dv = {r[0] for r in c.execute("SELECT dvsh_id FROM dvsh_service")}
    dv |= {int(r[0]) for r in c.execute("SELECT schluessel FROM quellen_aenderung WHERE quelle='DVSH'")
           if str(r[0]).isdigit()}
    # rows a later reviewed migration dissolved (owner decision 2026-11-27, «Formulare ohne Service»):
    # their verdict is history, not loaded; a verdict naming one as its target keeps no target
    aufgeloest, verschoben, gesammelt = set(), {}, {}
    for f in sorted(glob.glob(os.path.join(ROOT, "quellen", "korrekturen", "formulare_ohne_service_*.json"))):
        e = json.load(open(f, encoding="utf-8"))
        aufgeloest |= {a["service_id"] for a in e.get("aufloesen", [])}
        datum = os.path.basename(f)[len("formulare_ohne_service_"):-len(".json")]
        for m in e.get("verschieben", []):
            verschoben[m["form_id"]] = (m["nach_service_id"], f"{datum}: unter «{m['nach_service']}» gestellt (Entscheid des Inhabers)")
        for m in e.get("in_sammlung", []):
            gesammelt[m["form_id"]] = (f"{datum}: in die Sammlung «{(e.get('sammlung') or {}).get('name', 'Formulare ohne Service')}» "
                                       "gestellt (Entscheid des Inhabers)")
    # the strict review of 2026-11-30 (quellen/korrekturen/einordnung_*.json): merged and dissolved rows,
    # Formulare moved under their procedure, into the new row or into a category
    for f in sorted(glob.glob(os.path.join(ROOT, "quellen", "korrekturen", "einordnung_*.json"))):
        e = json.load(open(f, encoding="utf-8"))
        datum = os.path.basename(f)[len("einordnung_"):-len(".json")]
        aufgeloest |= {a["service_id"] for a in e.get("aufloesen", [])} | {(e.get("sammlung_alt") or {}).get("service_id")}
        for m in e.get("verschieben", []):
            verschoben[m["form_id"]] = (m["nach_service_id"], f"{datum}: unter «{m['nach_service']}» gestellt (strenge Prüfung, "
                                                              "Entscheid des Inhabers)")
        nz = e.get("neue_zeile") or {}
        for fid in nz.get("formulare", []):
            verschoben[fid] = (None, f"{datum}: unter die neue Zeile «{nz['name']}» gestellt (Entscheid des Inhabers)")
        for m in e.get("in_kategorie", []):
            gesammelt[m["form_id"]] = f"{datum}: in die Kategorie «{m['sammlung_name']}» gestellt (strenge Prüfung, Entscheid des Inhabers)"
    # Formulare and services a later reviewed migration removed (only current ones stay, 2026-11-27)
    weg_formulare = set(entfernt.formulare())
    aufgeloest |= set(entfernt.services())

    def umgesetzt(it):
        """A proposal the owner carried out: a move that matches the verdict, or the collection where
        the verdict's open question was the service — never another proposal (an edition, «kein
        Formular», whether an expired or recipient-less Formular stays)."""
        if it["art"] != "formular":
            return None
        v = it.get("vorschlag")
        if it["id"] in verschoben:
            nach, txt = verschoben[it["id"]]
            if v in ("service_wechseln", "in_service_aufgehen", "entscheid_noetig") and it.get("ziel_service_id") in (None, nach):
                return txt
        # the collection settles only the question which service a Formular belongs to — not whether an
        # expired, foreign or recipient-less Formular stays at all (grund veraltet / sonstiges stay open)
        if it["id"] in gesammelt and v in ("service_wechseln", "in_service_aufgehen", "entscheid_noetig") \
                and it.get("grund") in ("intern", "zusatzformular", "service_nicht_im_dvsh",
                                        "dvsh_dienststelle_nicht_modelliert", "dvsh_dienststelle_teilweise"):
            return gesammelt[it["id"]]
        return None
    uebersprungen = 0
    fehler, n = [], {"service": 0, "formular": 0}
    if abzug not in {r[0] for r in c.execute("SELECT datum FROM quellen_abzug WHERE quelle='DVSH'")}:
        fehler.append(f"abzug {abzug}: kein protokollierter DVSH-Abzug (quellen_abzug)")
    for it in rec["items"]:
        k = f"{it.get('art')} {it.get('id')}"
        if (it.get("art") == "service" and it.get("id") in aufgeloest) or \
                (it.get("art") == "formular" and it.get("id") in weg_formulare):
            uebersprungen += 1; continue
        if it.get("ziel_service_id") in aufgeloest:
            it = {**it, "ziel_service_id": None, "vorschlag": "entscheid_noetig"
                  if it.get("vorschlag") in ("in_service_aufgehen", "service_wechseln") else it.get("vorschlag")}
        tab = {"service": "service", "formular": "form"}.get(it.get("art"))
        if not tab:
            fehler.append(f"{k}: art"); continue
        if not c.execute(f"SELECT 1 FROM {tab} WHERE id=?", [it["id"]]).fetchone():
            fehler.append(f"{k}: fehlt in der Databank"); continue
        if it["grund"] not in GRUND or it["korrekt"] not in KORREKT or it["vorschlag"] not in VORSCHLAG:
            fehler.append(f"{k}: Vokabular ({it['grund']}, {it['korrekt']}, {it['vorschlag']})"); continue
        if it.get("erst_grund") not in (None, *GRUND) or it.get("erst_korrekt") not in (None, *KORREKT):
            fehler.append(f"{k}: Vokabular erst_* ({it.get('erst_grund')}, {it.get('erst_korrekt')})"); continue
        if it["vorschlag"] == "mit_dvsh_verknuepfen" and it.get("dvsh_id") is None:
            fehler.append(f"{k}: «mit DVSH verknüpfen» ohne DVSH-Modell"); continue
        if it["vorschlag"] in ("in_service_aufgehen", "service_wechseln") and it.get("ziel_service_id") is None:
            fehler.append(f"{k}: «{it['vorschlag']}» ohne Ziel-Service"); continue
        if it.get("dvsh_id") is not None and it["dvsh_id"] not in dv:
            fehler.append(f"{k}: DVSH {it['dvsh_id']} ist kein Modell des Abzugs und keins, das ein Abzug entfernte"); continue
        if it.get("ziel_service_id") is not None and not c.execute("SELECT 1 FROM service WHERE id=?", [it["ziel_service_id"]]).fetchone():
            fehler.append(f"{k}: Ziel-Service {it['ziel_service_id']} fehlt"); continue
        # a move to the item's own service is no move (a Formular a reviewed migration moved under its
        # target is a move carried out, not a slip)
        if it["vorschlag"] in ("in_service_aufgehen", "service_wechseln") and it["id"] not in verschoben:
            eigen = it["id"] if it["art"] == "service" else \
                c.execute("SELECT service_id FROM form WHERE id=?", [it["id"]]).fetchone()[0]
            if it["ziel_service_id"] == eigen:
                fehler.append(f"{k}: Ziel-Service ist der eigene Service"); continue
        if len((it.get("befund") or "").strip()) < 20 or len((it.get("beleg") or "").strip()) < 10:
            fehler.append(f"{k}: Befund oder Beleg fehlt"); continue
        c.execute("INSERT INTO dvsh_abgleich(art,ref_id,grund,korrekt,befund,beleg,vorschlag,dvsh_id,ziel_service_id,"
                  "erst_grund,erst_korrekt,abzug,umgesetzt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  [it["art"], it["id"], it["grund"], it["korrekt"], it["befund"].strip(), it["beleg"].strip(),
                   it["vorschlag"], it.get("dvsh_id"), it.get("ziel_service_id"), it.get("erst_grund"),
                   it.get("erst_korrekt"), abzug,
                   umgesetzt(it)])
        n[it["art"]] += 1
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler[:30]))
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    print(f"dvsh_abgleich: {n['service']} Services, {n['formular']} Formulare (DVSH-Abzug {abzug})"
          + (f"; {uebersprungen} Urteile über aufgelöste oder entfernte Zeilen nicht geladen" if uebersprungen else ""))


if __name__ == "__main__":
    main()
