#!/usr/bin/env python3
"""One-off data correction of 2026-11-30 — the strict review of services and Formulare, with its
evidence, applied staging -> validate -> swap. Idempotent: a second run changes nothing and reports so.

Owner, 2026-11-30: «Make sure they are actually part of a service … I want to take a stricter view of
what formulare are modelled», with the goal «to bring my dashboard into greater concordance with the
DVSH» and the rule «When in doubt, do what the DVSH does». Every service row and Formular was judged
in 22 groups (judge + sceptical second review), harmonised across the groups and matched against the
full text of all DVSH models (quellen/dokumente/panel_2026-11-30/strenge_pruefung/); the owner decided
the open points (docs/bereinigung_2026-11-30.md §9). Two evidence files:

  quellen/korrekturen/entfernt_2026-11-30.json   what leaves the databank (read by citygov.core.entfernt)
  quellen/korrekturen/einordnung_2026-11-30.json where everything else goes

Steps (all gates first — nothing is written when one fails):
  1. Carry-over from a duplicate to the Formular that keeps the same file: purpose and publisher where
     the kept one has none, its recipients (form_disclosure) and its online check where the kept one
     has none; the inventory row points at the kept Formular. Field citations are not carried over (the
     kept Formular has a finer field model) — the evidence records them for its legal-basis review.
  2. The Formulare of entfernt_2026-11-30.json go with every row on them (migrate_2026_11_27b.entfernen),
     and the naming rows whose last unit was on them; a proposed term that stood only on a removed
     Formular goes with its element's label verdicts (exactly those the evidence lists).
  3. The three categories (service.art 'sammlung') are created; they replace the collection «Formulare
     ohne Service» (685). The new row «Meldungen an die Heimaufsicht» is created with its Themengruppe.
  4. Formulare move under their procedure (verschieben), into the new row, or into a category
     (in_kategorie); each Formular in a category and each Formular DVSH keeps against the strict verdict
     gets its row in form_einordnung (who owns the procedure, the procedure it supports, the strict
     verdict, the reason, the evidence).
  5. The office of the EU social-insurance rows is corrected (buero).
  6. The rows of «aufloesen» are dissolved once empty (a merged row's SHEP page follows its target; its
     legacy rows follow the target, else the category of its Formulare); the service rows of
     entfernt_2026-11-30.json go; the old collection goes last.
  7. Nothing may still point at a removed Formular or row; validate; swap.
The identifiers turn «entfallen» at the next build; merged rows and duplicates are «abgelöst» through
quellen/kennung_abloesungen.json.

    python3 scripts/migrate_2026_11_30.py
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect
from citygov.core import entfernt
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_11_27b import entfernen, aufloesen as service_entfernen, units, has

K = os.path.join(ROOT, "quellen", "korrekturen")
ENTF = os.path.join(K, "entfernt_2026-11-30.json")
EINO = os.path.join(K, "einordnung_2026-11-30.json")
NIE = ("dvsh_service", "portal_service", "online_ziel", "online_formular_seite", "online_datei")
STRENG = ("behalten", "service_wechseln", "beilage_erfassen", "kein_formular", "nicht_kantonal",
          "nicht_in_gebrauch", "entscheid_noetig")
STELLEN = ("bund", "eu", "interkantonal", "anderer_kanton", "gemeinde", "privat")
DDL = f"""
CREATE TABLE IF NOT EXISTS form_einordnung (
    form_id          INTEGER PRIMARY KEY REFERENCES form(id) ON DELETE CASCADE,
    art              TEXT NOT NULL CHECK (art IN ('kategorie','dvsh_vorrang')),
    streng           TEXT NOT NULL CHECK (streng IN ({','.join(repr(x) for x in STRENG)})),
    stelle           TEXT CHECK (stelle IS NULL OR stelle IN ({','.join(repr(x) for x in STELLEN)})),
    bezug_service_id INTEGER REFERENCES service(id),
    begruendung      TEXT NOT NULL,
    beleg            TEXT NOT NULL,
    datum            TEXT NOT NULL);
"""


def sid_of(c, slug):
    r = c.execute("SELECT id, art FROM service WHERE slug=?", [slug]).fetchone()
    return (r["id"], r["art"]) if r else (None, None)


def pruefen(c, ent, ein):
    fehler = []
    weg_f = {e["form_id"] for e in ent["formulare"]}
    weg_s = {s["service_id"] for s in ent["services"]}
    loesen = {a["service_id"] for a in ein["aufloesen"]}
    kat_slugs = {k["slug"] for k in ein["kategorien"].values()}
    neu_slug = ein["neue_zeile"]["slug"]
    for e in ent["formulare"]:
        if e["grund"] not in entfernt.GRUENDE:
            fehler.append(f"Formular {e['form_id']}: Grund {e['grund']!r} unbekannt"); continue
        f = c.execute("SELECT service_id, file_hash FROM form WHERE id=?", [e["form_id"]]).fetchone()
        if f is None:
            continue
        if (f["service_id"], f["file_hash"]) != (e["service_id"], e["sha256"]):
            fehler.append(f"Formular {e['form_id']}: Service oder Datei weichen vom Beleg ab"); continue
        bleibt = e.get("neuere_ausgabe") or e.get("behalten_als")
        if (e["grund"] in ("aeltere_ausgabe", "duplikat")) != (bleibt is not None):
            fehler.append(f"Formular {e['form_id']}: Grund und Nachfolger passen nicht zusammen"); continue
        if bleibt is not None and (bleibt in weg_f or not c.execute("SELECT 1 FROM form WHERE id=?", [bleibt]).fetchone()):
            fehler.append(f"Formular {e['form_id']}: Formular {bleibt}, das bleiben soll, fehlt oder geht selbst")
        if e["grund"] == "duplikat":
            h = c.execute("SELECT file_hash FROM form WHERE id=?", [bleibt]).fetchone()
            if h and h[0] != e["sha256"]:
                fehler.append(f"Formular {e['form_id']}: Duplikat, aber {bleibt} hält eine andere Datei")
        if has(c, "online_formular") and c.execute("SELECT 1 FROM online_formular WHERE gegenstueck_form_id=?",
                                                   [e["form_id"]]).fetchone():
            fehler.append(f"Formular {e['form_id']}: ein eForm nennt es als Gegenstück")
    for s in ent["services"]:
        if s.get("grund", "ohne_formular") not in entfernt.GRUENDE_SERVICE:
            fehler.append(f"Service {s['service_id']}: Grund {s.get('grund')!r} unbekannt")
        if not c.execute("SELECT 1 FROM service WHERE id=?", [s["service_id"]]).fetchone():
            continue
        rest = {r[0] for r in c.execute("SELECT id FROM form WHERE service_id=?", [s["service_id"]])} - weg_f
        if rest:
            fehler.append(f"Service {s['service_id']}: hält weitere Formulare {sorted(rest)}")
        for t in NIE:
            if has(c, t) and c.execute(f"SELECT 1 FROM {t} WHERE service_id=?", [s["service_id"]]).fetchone():
                fehler.append(f"Service {s['service_id']}: hat eine Zeile in {t}")
    weg_alle = weg_s | loesen | {ein["sammlung_alt"]["service_id"]}
    for m in ein["verschieben"]:
        f = c.execute("SELECT service_id FROM form WHERE id=?", [m["form_id"]]).fetchone()
        z = c.execute("SELECT art FROM service WHERE id=?", [m["nach_service_id"]]).fetchone()
        if f is None or z is None or z["art"] != "service" or m["nach_service_id"] in weg_alle or m["form_id"] in weg_f:
            fehler.append(f"Formular {m['form_id']}: Formular oder Ziel {m['nach_service_id']} nicht gültig"); continue
        if f["service_id"] not in (m["von_service_id"], m["nach_service_id"]):
            fehler.append(f"Formular {m['form_id']}: steht unter {f['service_id']}, nicht {m['von_service_id']}")
    kat_ids = {sid_of(c, s)[0] for s in kat_slugs} - {None}
    for m in ein["in_kategorie"]:
        f = c.execute("SELECT service_id FROM form WHERE id=?", [m["form_id"]]).fetchone()
        if f is None or m["form_id"] in weg_f:
            fehler.append(f"Formular {m['form_id']}: fehlt oder wird entfernt"); continue
        if m["kategorie"] not in ein["kategorien"]:
            fehler.append(f"Formular {m['form_id']}: Kategorie {m['kategorie']!r} unbekannt"); continue
        if f["service_id"] != m["von_service_id"] and f["service_id"] not in kat_ids:
            fehler.append(f"Formular {m['form_id']}: steht unter {f['service_id']}, nicht {m['von_service_id']}")
        if m["streng"] not in STRENG or (m["kategorie"] == "andere_stellen") != (m.get("stelle") in STELLEN):
            fehler.append(f"Formular {m['form_id']}: Urteil oder Stelle ausserhalb des Vokabulars")
        if m["kategorie"] == "vorlagen":
            b = m.get("bezug_service_id")
            z = c.execute("SELECT art FROM service WHERE id=?", [b]).fetchone() if b else None
            if z is None or z["art"] != "service" or b in weg_alle:
                fehler.append(f"Formular {m['form_id']}: Bezugs-Service {b} nicht gültig")
    nz = ein["neue_zeile"]
    nz_id = sid_of(c, neu_slug)[0]
    for fid in nz["formulare"]:
        f = c.execute("SELECT service_id FROM form WHERE id=?", [fid]).fetchone()
        if f is None or f["service_id"] not in (nz["von_service_id"], nz_id):
            fehler.append(f"Formular {fid}: nicht unter {nz['von_service_id']}")
    for t in nz["themen"]:
        if not c.execute("SELECT 1 FROM themenkatalog WHERE id=?", [t]).fetchone():
            fehler.append(f"Themengruppe {t} fehlt")
    for d in ein["dvsh_vorrang"]:
        if d["streng"] not in STRENG or not c.execute("SELECT 1 FROM form WHERE id=?", [d["form_id"]]).fetchone():
            fehler.append(f"Formular {d['form_id']}: fehlt oder Urteil ausserhalb des Vokabulars")
    for a in ein["aufloesen"]:
        if a.get("nach_service_id"):
            z = c.execute("SELECT art FROM service WHERE id=?", [a["nach_service_id"]]).fetchone()
            if z is None or z["art"] != "service" or a["nach_service_id"] in weg_alle:
                fehler.append(f"Service {a['service_id']}: Ziel {a['nach_service_id']} nicht gültig")
        if c.execute("SELECT 1 FROM service WHERE id=?", [a["service_id"]]).fetchone():
            for t in NIE:
                if has(c, t) and c.execute(f"SELECT 1 FROM {t} WHERE service_id=?", [a["service_id"]]).fetchone():
                    fehler.append(f"Service {a['service_id']}: hat eine Zeile in {t}")
    for b in ein["buero"]:
        tab = "service" if b["art"] == "service" else "form"
        if not c.execute(f"SELECT 1 FROM {tab} WHERE id=?", [b["id"]]).fetchone():
            fehler.append(f"{b['art']} {b['id']}: fehlt")
    return fehler


def uebertragen(c, ent, n):
    for key, u in ent.get("uebertrag", {}).items():
        alt, neu = (int(x) for x in key.split("_"))
        if not c.execute("SELECT 1 FROM form WHERE id=?", [alt]).fetchone():
            continue
        for col in u["felder"]:
            n["uebertrag"] += c.execute(f"UPDATE form SET {col}=(SELECT {col} FROM form WHERE id=?) WHERE id=? AND {col} IS NULL",
                                        [alt, neu]).rowcount
        if "form_disclosure" in u["tabellen"] and not c.execute("SELECT 1 FROM form_disclosure WHERE form_id=?", [neu]).fetchone():
            n["uebertrag"] += c.execute("INSERT INTO form_disclosure(form_id, empfaenger, mode, article_id, last_checked) "
                                        "SELECT ?, empfaenger, mode, article_id, last_checked FROM form_disclosure WHERE form_id=?",
                                        [neu, alt]).rowcount
        if "form_check" in u["tabellen"] and not c.execute("SELECT 1 FROM form_check WHERE form_id=?", [neu]).fetchone():
            cols = [r[1] for r in c.execute("PRAGMA table_info(form_check)") if r[1] != "form_id"]
            n["uebertrag"] += c.execute(f"INSERT INTO form_check(form_id, {', '.join(cols)}) SELECT ?, {', '.join(cols)} "
                                        f"FROM form_check WHERE form_id=?", [neu, alt]).rowcount


def anlegen(c, slug, name, beschreibung, art, dienststelle=None, department=None):
    sid, a = sid_of(c, slug)
    if sid is None:
        c.execute("INSERT INTO service(slug, name, description, dienststelle, department, in_dvsh, art) VALUES(?,?,?,?,?,0,?)",
                  [slug, name, beschreibung, dienststelle, department, art])
        return c.execute("SELECT last_insert_rowid()").fetchone()[0], 1
    if a != art:
        raise SystemExit(f"ABBRUCH — Slug {slug} gehört einer Zeile der Art {a}")
    return sid, 0


def main():
    ent = json.load(open(ENTF, encoding="utf-8"))
    ein = json.load(open(EINO, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n = {k: 0 for k in ("uebertrag", "formulare", "services", "zeilen", "begriffe", "inventar", "angelegt", "verschoben",
                        "kategorie", "einordnung", "buero", "aufgeloest", "altzeilen", "thema")}
    c.executescript(DDL)
    fehler = pruefen(c, ent, ein)
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    # 1-2: carry-over, then the removals
    uebertragen(c, ent, n)
    vorher = units(c)
    labels = "SELECT lower(trim(name)) FROM data_field UNION SELECT lower(trim(name)) FROM data_subfield"
    hatte = {r[0] for r in c.execute(labels)}
    for e in ent["formulare"]:
        if c.execute("SELECT 1 FROM form WHERE id=?", [e["form_id"]]).fetchone():
            entfernen(c, e, n, datum="30.11.2026")
    nachher = units(c)
    for eid, lab in vorher - nachher:
        n["begriffe"] += c.execute("DELETE FROM begriff_label WHERE ech_element_id=? AND label_norm=?", [eid, lab]).rowcount
    for eid in {e for e, _ in vorher - nachher} - {e for e, _ in nachher}:
        n["begriffe"] += c.execute("DELETE FROM begriff_vorschlag WHERE ech_element_id=?", [eid]).rowcount
    hat = {r[0] for r in c.execute(labels)}
    ohne = {r[0] for r in c.execute("SELECT ech_element_id, term FROM begriff_vorschlag")
            if (r[1] or "").strip().lower() in hatte - hat}
    soll = {x["ech_element_id"] for x in (ent.get("begriffe_ohne_vorschlag") or {}).get("elemente", [])}
    if n["formulare"] and ohne != soll:
        fehler.append(f"Begriffsvorschläge ohne Bezeichnung: {sorted(ohne)}, im Beleg: {sorted(soll)}")
    for eid in ohne:
        n["begriffe"] += c.execute("DELETE FROM begriff_vorschlag WHERE ech_element_id=?", [eid]).rowcount
        n["begriffe"] += c.execute("DELETE FROM begriff_label WHERE ech_element_id=?", [eid]).rowcount
    # 3: categories and the new row
    kat = {}
    for k, v in ein["kategorien"].items():
        kat[k], neu = anlegen(c, v["slug"], v["name"], v["beschreibung"], "sammlung")
        n["angelegt"] += neu
    nz = ein["neue_zeile"]
    nz_id, neu = anlegen(c, nz["slug"], nz["name"], nz["beschreibung"], "service", nz["dienststelle"], nz["department"])
    n["angelegt"] += neu
    for rang, t in enumerate(nz["themen"], 1):
        n["thema"] += c.execute("INSERT OR IGNORE INTO service_thema(service_id, thema_id, rang) VALUES(?,?,?)",
                                [nz_id, t, rang]).rowcount
    n["thema"] += c.execute("INSERT OR IGNORE INTO service_thema_grund(service_id, grund, zweitgeprueft) VALUES(?,?,0)",
                            [nz_id, nz["thema_grund"]]).rowcount
    # 4: moves, the new row, the categories, the notes
    for m in ein["verschieben"]:
        n["verschoben"] += c.execute("UPDATE form SET service_id=? WHERE id=? AND service_id=?",
                                     [m["nach_service_id"], m["form_id"], m["von_service_id"]]).rowcount
    for fid in nz["formulare"]:
        n["verschoben"] += c.execute("UPDATE form SET service_id=? WHERE id=? AND service_id=?",
                                     [nz_id, fid, nz["von_service_id"]]).rowcount
    for m in ein["in_kategorie"]:
        n["kategorie"] += c.execute("UPDATE form SET service_id=? WHERE id=? AND service_id=?",
                                    [kat[m["kategorie"]], m["form_id"], m["von_service_id"]]).rowcount
    datum = ein["datum"]
    for m in ein["in_kategorie"]:
        n["einordnung"] += c.execute(
            "INSERT OR REPLACE INTO form_einordnung(form_id, art, streng, stelle, bezug_service_id, begruendung, beleg, datum) "
            "SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM form_einordnung WHERE form_id=? AND art='kategorie' "
            "AND streng=? AND begruendung=?)",
            [m["form_id"], "kategorie", m["streng"], m.get("stelle"), m.get("bezug_service_id"), m["befund"], m["beleg"],
             datum, m["form_id"], m["streng"], m["befund"]]).rowcount
    for d in ein["dvsh_vorrang"]:
        n["einordnung"] += c.execute(
            "INSERT OR REPLACE INTO form_einordnung(form_id, art, streng, stelle, bezug_service_id, begruendung, beleg, datum) "
            "SELECT ?,?,?,NULL,NULL,?,?,? WHERE NOT EXISTS (SELECT 1 FROM form_einordnung WHERE form_id=? AND art='dvsh_vorrang' "
            "AND streng=? AND begruendung=?)",
            [d["form_id"], "dvsh_vorrang", d["streng"], d["befund"], d["beleg"], datum, d["form_id"], d["streng"], d["befund"]]).rowcount
    # 5: the office of the EU social-insurance rows
    for b in ein["buero"]:
        if b["art"] == "service":
            n["buero"] += c.execute("UPDATE service SET dienststelle=?, department=? WHERE id=? AND "
                                    "(dienststelle IS NOT ? OR department IS NOT ?)",
                                    [b["dienststelle"], b["department"], b["id"], b["dienststelle"], b["department"]]).rowcount
        else:
            n["buero"] += c.execute("UPDATE form SET publisher_dienststelle=? WHERE id=? AND publisher_dienststelle IS NOT ?",
                                    [b["publisher_dienststelle"], b["id"], b["publisher_dienststelle"]]).rowcount
    # 6: dissolve, remove, the old collection last
    refs = []
    for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
        for fk in c.execute(f"PRAGMA foreign_key_list({t})").fetchall():
            if fk[2] == "service" and fk[4] == "id":
                refs.append((t, fk[3]))
    kat_von = {}
    for m in ein["in_kategorie"]:
        kat_von.setdefault(m["von_service_id"], kat[m["kategorie"]])
    alt = ein["sammlung_alt"]["service_id"]
    for a in ein["aufloesen"] + [{"service_id": alt}]:
        sid = a["service_id"]
        if not c.execute("SELECT 1 FROM service WHERE id=?", [sid]).fetchone():
            continue
        if c.execute("SELECT 1 FROM form WHERE service_id=?", [sid]).fetchone():
            fehler.append(f"Service {sid}: hält noch Formulare"); continue
        if a.get("nach_service_id"):
            c.execute("UPDATE shep_service SET service_id=? WHERE service_id=?", [a["nach_service_id"], sid])
        elif has(c, "shep_service") and c.execute("SELECT 1 FROM shep_service WHERE service_id=?", [sid]).fetchone():
            fehler.append(f"Service {sid}: hat eine SHEP-Seite, aber kein Ziel"); continue
        ziel = a.get("nach_service_id") or kat_von.get(sid)
        for t in ("finding", "service_requirement"):
            if has(c, t):
                if ziel:
                    n["altzeilen"] += c.execute(f"UPDATE OR IGNORE {t} SET service_id=? WHERE service_id=?", [ziel, sid]).rowcount
                n["altzeilen"] += c.execute(f"DELETE FROM {t} WHERE service_id=?", [sid]).rowcount
        c.execute("UPDATE dvsh_abgleich SET ziel_service_id=NULL WHERE ziel_service_id=?", [sid])
        c.execute("DELETE FROM dvsh_abgleich WHERE art='service' AND ref_id=?", [sid])
        for t, col in refs:
            if t not in ("service", "form", "dvsh_abgleich", "finding", "service_requirement", "shep_service"):
                n["zeilen"] += c.execute(f"DELETE FROM {t} WHERE {col}=?", [sid]).rowcount
        c.execute("DELETE FROM service WHERE id=?", [sid])
        n["aufgeloest"] += 1
    for s in ent["services"]:
        service_entfernen(c, s, n)
    # 7: nothing may point at a removed Formular, Datenfeld or row
    ids = [e["form_id"] for e in ent["formulare"]]
    for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
        for fk in c.execute(f"PRAGMA foreign_key_list({t})").fetchall():
            if fk[2] == "form" and c.execute(f"SELECT 1 FROM {t} WHERE {fk[3]} IN ({','.join('?' * len(ids))})", ids).fetchone():
                fehler.append(f"{t}.{fk[3]} zeigt noch auf ein entferntes Formular")
            if fk[2] in ("data_field", "form_field", "service") and c.execute(
                    f"SELECT 1 FROM {t} x WHERE {fk[3]} IS NOT NULL AND NOT EXISTS "
                    f"(SELECT 1 FROM {fk[2]} y WHERE y.id=x.{fk[3]})").fetchone():
                fehler.append(f"{t}.{fk[3]} zeigt auf eine Zeile von {fk[2]}, die es nicht gibt")
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:5], sep="\n  "); sys.exit(1)
    if not any(n.values()):
        os.remove(st); print("migrate_2026_11_30: nichts zu tun (schon angewendet)"); return
    os.replace(st, DB_PATH)
    print(f"migrate_2026_11_30: {n['formulare']} Formulare und {n['services']} Services entfernt ({n['uebertrag']} Angaben "
          f"übertragen, {n['zeilen']} abhängige Zeilen, {n['begriffe']} Begriffs-Zeilen); {n['angelegt']} Zeilen angelegt "
          f"({n['thema']} Themen-Zeilen); {n['verschoben']} Formulare unter ihr Verfahren, {n['kategorie']} in eine Kategorie, "
          f"{n['einordnung']} Einordnungen; {n['buero']} Dienststellen berichtigt; {n['aufgeloest']} Zeilen aufgelöst, "
          f"{n['altzeilen']} Altzeilen")


if __name__ == "__main__":
    main()
