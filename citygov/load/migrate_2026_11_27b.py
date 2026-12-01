#!/usr/bin/env python3
"""One-off data correction of 2026-11-27 (second) — only current Formulare and services stay.
Evidence: quellen/korrekturen/entfernt_2026-11-27.json. Staging -> validate -> swap.
Idempotent: a second run changes nothing and reports so.

Owner, 2026-11-27: «Get rid of expired and foreign Formulare in the collection and the older
editions. We only want the current up to date services and Formulare», with «Formulare no
longer offered». Each Formular of the evidence goes, with every row that hangs on it:

  1. Gates first (nothing is written when one fails): the Formular sits under the recorded
     service and holds the recorded file (sha256); an older edition names a Formular that
     exists and stays; a dissolved service holds no other Formular and has no DVSH, SHEP,
     live or online row.
  2. What only an older edition holds and that is valid for the newer one moves over first
     (the evidence names it): for 363 -> 361 the Beilagen from the DVSH Unterlagen of the
     service, the outcome with its remedy verdict and its second review. Citations held only
     by an older edition were checked against the law text and do not apply (recorded).
  3. The online check's counterpart of an eForm that pointed at a removed Formular takes the
     reviewed value of quellen/dokumente/online_2026-11-26.json (load_online.py does the same).
  4. The inventory row of the file (table document) points at the newer edition, as for
     document 420 -> Formular 188; without a newer edition it goes.
  5. Every row on the Formular, its Datenfelder and Teilfelder goes (fields, parts, citations,
     Beilagen, outcome, remedy verdict, flow, disclosures, parties, look, online check,
     similarity, the comparison's verdict, legacy form_field rows, reviews), and the naming
     rows whose last unit was on it (as migrate_2026_09_27.py); a proposed term that stood only
     on a removed Formular goes with its element's label verdicts (listed in the evidence).
  6. A service row the evidence lists is dissolved with its legacy rows (no target exists).
The identifiers turn «entfallen» at the next build; an older edition's identifier is
«abgelöst» by its newer edition through quellen/kennung_abloesungen.json.

    python3 scripts/migrate_2026_11_27b.py
"""
import json, os, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect, norm_label
from citygov.core import entfernt
from citygov.checks.validate_db import validate

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "entfernt_2026-11-27.json")
ONLINE = os.path.join(ROOT, "quellen", "dokumente", "online_2026-11-26.json")
NIE = ("dvsh_service", "shep_service", "portal_service", "online_ziel", "online_formular_seite", "online_datei")
# rows on a Formular (form_id) and on its Datenfelder (data_field_id) — every FK of schema.sql
AUF_FORM = ("formflow", "form_check", "form_disclosure", "retention_decision", "form_outcome", "rechtsmittel_verdikt",
            "finding", "form_gestaltung", "formular_partei", "datenpunkt_partei", "partei_urteil", "beilage")
AUF_FELD = ("data_subfield", "data_field_legal_basis", "beilage", "datenpunkt_partei")


def units(c):
    """(ech_element_id, label_norm) of every judged field and part — the key of the naming tables."""
    return {(r[0], norm_label(r[1])) for r in c.execute(
        "SELECT ech_element_id, name FROM data_field WHERE ech_element_id IS NOT NULL "
        "UNION ALL SELECT ech_element_id, name FROM data_subfield WHERE ech_element_id IS NOT NULL")}


def has(c, t):
    return bool(c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", [t]).fetchone())


def pruefen(c, ev):
    fehler, weg = [], []
    ids = {e["form_id"] for e in ev["formulare"]}
    for e in ev["formulare"]:
        if e["grund"] not in entfernt.GRUENDE:
            fehler.append(f"Formular {e['form_id']}: Grund {e['grund']!r} unbekannt"); continue
        f = c.execute("SELECT service_id, file_hash FROM form WHERE id=?", [e["form_id"]]).fetchone()
        if f is None:
            continue                                               # already removed (idempotent)
        if (f["service_id"], f["file_hash"]) != (e["service_id"], e["sha256"]):
            fehler.append(f"Formular {e['form_id']}: Service oder Datei weichen vom Beleg ab"); continue
        neu = e.get("neuere_ausgabe")
        if neu is not None and (neu in ids or not c.execute("SELECT 1 FROM form WHERE id=?", [neu]).fetchone()):
            fehler.append(f"Formular {e['form_id']}: neuere Ausgabe {neu} fehlt oder wird selbst entfernt"); continue
        if (neu is not None and e["grund"] != "aeltere_ausgabe") or \
                (neu is None and e["grund"] == "aeltere_ausgabe" and not e.get("ohne_nachfolger")):
            fehler.append(f"Formular {e['form_id']}: neuere Ausgabe und Grund passen nicht zusammen"); continue
        weg.append(e)
    for s in ev["services"]:
        if not c.execute("SELECT 1 FROM service WHERE id=?", [s["service_id"]]).fetchone():
            continue
        rest = {r[0] for r in c.execute("SELECT id FROM form WHERE service_id=?", [s["service_id"]])} - ids
        if rest:
            fehler.append(f"Service {s['service_id']}: hält weitere Formulare {sorted(rest)}")
        for t in NIE:
            if has(c, t) and c.execute(f"SELECT 1 FROM {t} WHERE service_id=?", [s["service_id"]]).fetchone():
                fehler.append(f"Service {s['service_id']}: hat eine Zeile in {t}")
    return weg, fehler


def uebertragen(c, ev, n):
    """363 -> 361: what is valid for the procedure moves to the newer edition."""
    u = ev["uebertrag"]["363_361"]
    if not c.execute("SELECT 1 FROM form WHERE id=363").fetchone():
        return []
    fehler = []
    cols = "obligatorium, bedingung, halter, fetchable, source, last_checked"
    for b in u["beilagen_uebernehmen"]:
        r = c.execute(f"SELECT {cols} FROM beilage WHERE form_id=363 AND bezeichnung=? AND source='dvsh'", [b]).fetchone()
        if r is None:
            fehler.append(f"Beilage «{b}»: nicht als DVSH-Beilage von 363 vorhanden"); continue
        n["beilagen"] += c.execute(f"INSERT OR IGNORE INTO beilage(form_id, data_field_id, bezeichnung, {cols}) "
                                   f"VALUES(361, NULL, ?, ?,?,?,?,?,?)", [b, *r]).rowcount
    for z in u["beilagen_zusammenlegen"]:
        alt = c.execute("SELECT 1 FROM beilage WHERE form_id=363 AND bezeichnung=? AND source='dvsh'", [z["alt"]]).fetchone()
        ziel = c.execute("SELECT source FROM beilage WHERE form_id=361 AND bezeichnung=?", [z["in"]]).fetchone()
        if not alt or not ziel or ziel["source"] not in ("formular", "beide"):
            fehler.append(f"Beilage «{z['alt']}» -> «{z['in']}»: Zeilen nicht wie im Beleg"); continue
        n["beilagen"] += c.execute("UPDATE beilage SET source='beide' WHERE form_id=361 AND bezeichnung=? "
                                   "AND source='formular'", [z["in"]]).rowcount
    o = c.execute("SELECT * FROM form_outcome WHERE form_id=363").fetchone()
    if o is not None:
        hier = c.execute("SELECT entscheid_art FROM form_outcome WHERE form_id=361").fetchone()
        if hier is not None and hier[0] != o["entscheid_art"]:
            fehler.append("Ergebnis: 361 hat schon ein anderes Verfahrensergebnis")
        elif hier is None:
            k = [x for x in o.keys() if x != "form_id"]
            c.execute(f"INSERT INTO form_outcome(form_id, {', '.join(k)}) VALUES(361, {', '.join('?' * len(k))})",
                      [o[x] for x in k])
            n["ergebnis"] += 1
    v = c.execute("SELECT * FROM rechtsmittel_verdikt WHERE form_id=363").fetchone()
    if v is not None and not c.execute("SELECT 1 FROM rechtsmittel_verdikt WHERE form_id=361").fetchone():
        c.execute("INSERT INTO rechtsmittel_verdikt(form_id, regel_id, quelle, begruendung, last_checked) VALUES(361,?,?,?,?)",
                  [v["regel_id"], v["quelle"], v["begruendung"], v["last_checked"]])
        c.execute("INSERT OR IGNORE INTO panel_review(kind, item_id, urteil, grund) "
                  "SELECT kind, 361, urteil, grund FROM panel_review WHERE kind='rmverdict' AND item_id=363")
        n["ergebnis"] += 1
    return fehler


def gegenstueck(c, weg, n):
    """An eForm whose counterpart is a removed Formular takes the reviewed value of the online evidence."""
    ids = {e["form_id"] for e in weg}
    if not ids or not has(c, "online_formular"):
        return []
    soll = {}
    for z in json.load(open(ONLINE, encoding="utf-8"))["ziele"]:
        for e in z.get("eformulare", []):
            soll[e["id"]] = e["gegenstueck"]
    fehler = []
    for r in c.execute(f"SELECT id FROM online_formular WHERE gegenstueck_form_id IN ({','.join('?' * len(ids))})",
                       sorted(ids)).fetchall():
        g = soll.get(r["id"])
        if not g or g.get("form_id") in ids:
            fehler.append(f"eForm {r['id']}: der Beleg {os.path.basename(ONLINE)} zeigt noch auf ein entferntes Formular"); continue
        c.execute("UPDATE online_formular SET gegenstueck_art=?, gegenstueck_form_id=?, gegenstueck_sha256=?, beleg=? WHERE id=?",
                  [g["art"], g.get("form_id"), g.get("pdf_sha256"), g.get("beleg"), r["id"]])
        n["gegenstueck"] += 1
    return fehler


def entfernen(c, e, n, datum="27.11.2026"):
    fid, neu = e["form_id"], e.get("neuere_ausgabe") or e.get("behalten_als")
    fids = [r[0] for r in c.execute("SELECT id FROM data_field WHERE form_id=?", [fid])]
    ph = ",".join("?" * len(fids)) or "NULL"
    if neu:
        c.execute("UPDATE document SET form_id=?, classification_note=coalesce(classification_note,'') || ? WHERE form_id=?",
                  [neu, f" | {'Duplikat' if e.get('behalten_als') else 'ältere Ausgabe'}; modelliert wird Formular #{neu} "
                        f"(Formular {fid} entfernt am {datum})", fid])
    else:
        n["inventar"] += c.execute("DELETE FROM document WHERE form_id=?", [fid]).rowcount
    if has(c, "panel_review"):
        n["zeilen"] += c.execute(f"DELETE FROM panel_review WHERE kind IN ('basis','subjekt') AND item_id IN ({ph})", fids).rowcount
        n["zeilen"] += c.execute("DELETE FROM panel_review WHERE kind IN ('partei','rmverdict') AND item_id=?", [fid]).rowcount
    for t in AUF_FELD:
        if has(c, t):
            n["zeilen"] += c.execute(f"DELETE FROM {t} WHERE data_field_id IN ({ph})", fids).rowcount
    for t in AUF_FORM:
        if has(c, t):
            n["zeilen"] += c.execute(f"DELETE FROM {t} WHERE form_id=?", [fid]).rowcount
    n["zeilen"] += c.execute("DELETE FROM form_similarity WHERE form_a=? OR form_b=?", [fid, fid]).rowcount
    if has(c, "field_mapping"):
        n["zeilen"] += c.execute("DELETE FROM field_mapping WHERE form_field_id IN (SELECT id FROM form_field WHERE form_id=?)",
                                 [fid]).rowcount
    n["zeilen"] += c.execute("DELETE FROM form_field WHERE form_id=?", [fid]).rowcount
    if has(c, "dvsh_abgleich"):
        n["zeilen"] += c.execute("DELETE FROM dvsh_abgleich WHERE art='formular' AND ref_id=?", [fid]).rowcount
    n["zeilen"] += c.execute(f"DELETE FROM data_field WHERE id IN ({ph})", fids).rowcount
    c.execute("DELETE FROM form WHERE id=?", [fid])
    n["formulare"] += 1


def aufloesen(c, s, n):
    sid = s["service_id"]
    if not c.execute("SELECT 1 FROM service WHERE id=?", [sid]).fetchone():
        return
    c.execute("UPDATE dvsh_abgleich SET ziel_service_id=NULL WHERE ziel_service_id=?", [sid])
    c.execute("DELETE FROM dvsh_abgleich WHERE art='service' AND ref_id=?", [sid])
    for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
        if t in ("service", "form", "dvsh_abgleich"):
            continue
        for fk in c.execute(f"PRAGMA foreign_key_list({t})").fetchall():
            if fk[2] == "service" and fk[4] == "id":
                n["zeilen"] += c.execute(f"DELETE FROM {t} WHERE {fk[3]}=?", [sid]).rowcount
    c.execute("DELETE FROM service WHERE id=?", [sid])
    n["services"] += 1


def main():
    ev = json.load(open(BELEG, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    n = {k: 0 for k in ("formulare", "services", "beilagen", "ergebnis", "gegenstueck", "inventar", "zeilen", "begriffe")}
    weg, fehler = pruefen(c, ev)
    if not fehler:
        fehler += uebertragen(c, ev, n)
        fehler += gegenstueck(c, weg, n)
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    vorher = units(c)
    labels = "SELECT lower(trim(name)) FROM data_field UNION SELECT lower(trim(name)) FROM data_subfield"
    hatte = {r[0] for r in c.execute(labels)}
    for e in weg:
        entfernen(c, e, n)
    nachher = units(c)
    for eid, lab in vorher - nachher:
        n["begriffe"] += c.execute("DELETE FROM begriff_label WHERE ech_element_id=? AND label_norm=?", [eid, lab]).rowcount
    for eid in {e for e, _ in vorher - nachher} - {e for e, _ in nachher}:
        n["begriffe"] += c.execute("DELETE FROM begriff_vorschlag WHERE ech_element_id=?", [eid]).rowcount
    # a proposed term must be a label some Formular uses: a term that stood only on a removed
    # Formular goes (exactly the ones the evidence lists — never a surprise), and with it the
    # element's label verdicts, which are measured against it (kept in the evidence for a new
    # naming run; every begriff_label element has a proposal, as the export counts them)
    hat = {r[0] for r in c.execute(labels)}
    ohne = {r[0] for r in c.execute("SELECT ech_element_id, term FROM begriff_vorschlag")
            if (r[1] or "").strip().lower() in hatte - hat}
    soll = {x["ech_element_id"] for x in (ev.get("begriffe_ohne_vorschlag") or {}).get("elemente", [])}
    if weg and ohne != soll:
        fehler.append(f"Begriffsvorschläge ohne Bezeichnung: {sorted(ohne)}, im Beleg: {sorted(soll)}")
    for eid in ohne:
        n["begriffe"] += c.execute("DELETE FROM begriff_vorschlag WHERE ech_element_id=?", [eid]).rowcount
        n["begriffe"] += c.execute("DELETE FROM begriff_label WHERE ech_element_id=?", [eid]).rowcount
    for s in ev["services"]:
        aufloesen(c, s, n)
    # nothing may still point at a removed Formular or Datenfeld
    ids = [e["form_id"] for e in ev["formulare"]]
    for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
        for fk in c.execute(f"PRAGMA foreign_key_list({t})").fetchall():
            if fk[2] == "form" and c.execute(f"SELECT 1 FROM {t} WHERE {fk[3]} IN ({','.join('?' * len(ids))})", ids).fetchone():
                fehler.append(f"{t}.{fk[3]} zeigt noch auf ein entferntes Formular")
            if fk[2] in ("data_field", "form_field") and c.execute(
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
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    if not any(n.values()):
        os.remove(st); print("migrate_2026_11_27b: nichts zu tun (schon angewendet)"); return
    os.replace(st, DB_PATH)
    print(f"migrate_2026_11_27b: {n['formulare']} Formulare und {n['services']} Services entfernt; übertragen: "
          f"{n['beilagen']} Beilagen, {n['ergebnis']} Ergebnis/Urteil; {n['gegenstueck']} eForm-Gegenstück; "
          f"{n['inventar']} Inventarzeilen entfernt; {n['zeilen']} abhängige Zeilen; {n['begriffe']} Begriffs-Zeilen")


if __name__ == "__main__":
    main()
