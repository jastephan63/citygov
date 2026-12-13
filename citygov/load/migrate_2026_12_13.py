#!/usr/bin/env python3
"""One-off data correction of 2026-12-13 — the DVSH sweep, phase 1, with its evidence, applied
staging -> validate -> swap. Idempotent: a second run changes nothing and reports so.

Owner, 2026-12-13: «I want to do another sweep of differences between my dashboard and the DVSH and
really identify where the differences are and why they emerged and then assess whether they belong in
the dashboard», then, on the review list (docs/abgleich_2026-12-13.md): «the legal grundlagen in the
DVSH should be treated as correct and we need to adjust the dashboard accordingly … Do what you think
best and makes most sense for the three formulare, Beilage and so forth and fix in the suggested
order». All 2,103 differences between the databank and the DVSH harvest of 26.11.2026 were judged
(judge + sceptical second review, harmonised per pattern); phase 1 carries out the corrections that
need no new law text, each checked again against the databank and the files by a second panel
(quellen/dokumente/panel_2026-12-13/). One evidence file:

  quellen/korrekturen/abgleich_2026-12-13.json

Steps (all gates first — nothing is written when one fails):
  1. Service rows: the DVSH title as name (the former name kept in name_alt), the office as the DVSH
     names it (Betreibungs-/Konkursamt rows keep the databank's office row and department: the 18 rows
     wait for one decision), in_dvsh=0 where no harvest holds a model any more, the note of 535.
  2. New office rows with the DVSH contact; office rows no service and no Formular names any more
     (sh.ch folder names such as «Weitere Dienste») go.
  3. Formulare: titles, stale dvsh_match notes, the online check of 251 (with its next due date).
  4. form_dvsh_verweis: a DVSH model that links the Formular's file only by its address (no sha256)
     gives it the DVSH mark (citygov/domain/quelldokumente.marken).
  5. Beilagen: new rows (verbatim from the DVSH unterlagen or the Formular, through the same gate as
     load_verfahren.py: load_verfahren.rueckfuehrbar, or contiguously in the Formular's file text),
     corrected rows, rows that are no document. A row to correct or remove is found by its id or, when
     load_verfahren.py has re-created it under a new id, by (Formular, former wording); a corrected row
     that is gone altogether is inserted again (it has passed the gate).
  6. The open points decided now (Formulare 151, 435, 426), as the evidence says; the Spitex edition
     (decision D513) is a later step of its own.
  7. dvsh_abgleich (our own verdicts on the comparison): the proposals carried out get «umgesetzt».
Only the dashboard changes: the DVSH modeller is never touched, and the harvest tables dvsh_service and
dvsh_organisation must hash the same before and after, or nothing is swapped (owner 2026-12-13:
«Nothing in the DVSH should change», «only our dashboard should change»). What the DVSH itself seems to
lack or misspell is only reported (docs/abgleich_2026-12-13.md), never corrected here.
Then validate and swap. kennungen.py (a build step) gives new objects their identifier and marks
removed ones «entfallen»; the identifiers of Formular 435 are «abgelöst» by those of 425 through
quellen/kennung_abloesungen.json. Needs pypdf (the Formular file texts): run it with a Python that has it.

    python3 scripts/migrate_2026_12_13.py [--trocken]
"""
import json, os, re, shutil, sys, zipfile
from citygov.core.common import ROOT, DB_PATH, connect, norm_ascii
from citygov.checks.validate_db import validate
from citygov.domain.rollen import formular_text, _xml_text
from citygov.load.load_verfahren import beilage_quellen, rueckfuehrbar, HALTER, OBLIG

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "abgleich_2026-12-13.json")
HERKUNFT = "agent (Abgleich 2026-12-13, quellen-rückgeführt)"   # «agent%»: a later Verfahren panel replaces it
SERVICE_FELDER = ("name", "name_alt", "in_dvsh", "notes")
FORM_FELDER = ("title", "dvsh_match", "publisher_dienststelle")
VERWEIS_ARTEN = ("byte_gleich", "titel_gleich", "aeltere_ausgabe")
DDL = """
CREATE TABLE IF NOT EXISTS form_dvsh_verweis (
    form_id     INTEGER PRIMARY KEY REFERENCES form(id) ON DELETE CASCADE,
    dvsh_id     INTEGER NOT NULL,
    url         TEXT NOT NULL,
    art         TEXT NOT NULL CHECK (art IN ('byte_gleich','titel_gleich','aeltere_ausgabe')),
    beleg       TEXT NOT NULL,
    datum       TEXT NOT NULL);
"""


DVSH_TABELLEN = ("dvsh_service", "dvsh_organisation")   # the read-only harvest of the modeller: never written


def dvsh_abdruck(c):
    """sha256 over every row of the DVSH harvest tables — equal before and after, or nothing is swapped
    (owner 2026-12-13: «Nothing in the DVSH should change», «only our dashboard should change»)."""
    import hashlib
    h = hashlib.sha256()
    for t in DVSH_TABELLEN:
        for r in c.execute(f"SELECT * FROM {t} ORDER BY 1"):
            h.update(json.dumps(list(r), ensure_ascii=False, default=str).encode("utf-8"))
    return h.hexdigest()


_DATEI = {}


def datei_text(c, fid):
    """Normalised text of the Formular's own file (citygov.domain.rollen.formular_text: PDF text layer
    incl. field labels, Office XML, eFormular definition), plus the text boxes of an .xlsx drawing (the
    checkbox labels of a Beilagen list live there), once as read and once with line-end hyphens joined
    («Immatrikula-/tionsbestätigung»). Needs pypdf for PDF files: run with /usr/local/bin/python3."""
    if fid not in _DATEI:
        txt, _ = formular_text(c, fid)
        sf = (c.execute("SELECT source_file FROM form WHERE id=?", [fid]).fetchone() or [None])[0]
        if sf and sf.lower().endswith((".xlsx", ".xlsm")) and os.path.exists(os.path.join(ROOT, sf)):
            z = zipfile.ZipFile(os.path.join(ROOT, sf))
            txt += " " + " ".join(_xml_text(z.read(n)) for n in sorted(z.namelist())
                                  if re.match(r"xl/drawings/drawing\d+\.xml$", n))
        _DATEI[fid] = norm_ascii(txt) + " | " + norm_ascii(re.sub(r"(\w)-[ \t]*\n\s*(\w)", r"\1\2", txt))
    return _DATEI[fid]


def im_formular(c, fid, bez):
    """A Beilage the Formular names in its text (not as a field): its normalised wording, up to 60
    characters, stands contiguous in the file text — stricter than the word rule of load_verfahren."""
    k = norm_ascii(bez)[:60]
    return bool(k.strip()) and k in datei_text(c, fid)


def beilage_ok(c, att, txt, dv, fid, bez, source, dfid=None):
    """The Beilagen gate of this migration: an attachment field of the Formular, or load_verfahren's
    gate (field names, checklist values, the unterlagen of ONE DVSH model), or — for «formular» and
    «beide» — the wording in the Formular's own file text."""
    return bool(dfid) or rueckfuehrbar(txt, dv, fid, bez, source) or \
        (source in ("formular", "beide") and im_formular(c, fid, bez))


def zeile(c, sql, args):
    r = c.execute(sql, args).fetchone()
    return dict(r) if r else None


def dvsh_text(c, dvsh_id):
    r = c.execute("SELECT * FROM dvsh_service WHERE dvsh_id=?", [dvsh_id]).fetchone()
    return " ".join(str(r[k] or "") for k in r.keys()) if r else None


def asset_ok(c, e):
    """A DVSH model that holds the Formular's file as source material, recorded in the read-only asset
    manifest of a harvest (../DVSH/dvsh_assets_<date>.json, sources/<id>: dvsh_id, sha): same model,
    same sha256 as the Formular, and the url names that source."""
    a = e.get("asset")
    if not a:
        return False
    pfad = os.path.normpath(os.path.join(ROOT, a["datei"]))
    if not os.path.exists(pfad):
        return False
    src = json.load(open(pfad, encoding="utf-8")).get("sources", {}).get(str(a["source_id"])) or {}
    fh = (c.execute("SELECT file_hash FROM form WHERE id=?", [e["form_id"]]).fetchone() or [None])[0]
    return src.get("dvsh_id") == e["dvsh_id"] and bool(fh) and src.get("sha") == fh and \
        e["url"].endswith(f"/api/source/{a['source_id']}/file")


def pdf_seiten(pfad):
    import pypdf
    return [" ".join((p.extract_text() or "").split()) for p in pypdf.PdfReader(pfad).pages]


def pruefen(c, b):
    """Every gate before anything is written: each «vorher» is the databank's value today (or the
    target is already reached), each target exists, each Beilage traces to its source."""
    f = []
    stellen = {r[0] for r in c.execute("SELECT name FROM dienststelle")} | {d["name"] for d in b["dienststellen_neu"]}
    for e in b["services"]:
        s = zeile(c, "SELECT * FROM service WHERE id=?", [e["id"]])
        if not s:
            f.append(f"Service {e['id']}: fehlt"); continue
        if e["feld"] == "dienststelle":
            ist, soll = [s["dienststelle"], s["department"]], e["nachher"]
            if soll[0] not in stellen:
                f.append(f"Service {e['id']}: Dienststelle {soll[0]!r} weder vorhanden noch neu angelegt")
        elif e["feld"] in SERVICE_FELDER:
            ist, soll = s[e["feld"]], e["nachher"]
        else:
            f.append(f"Service {e['id']}: Feld {e['feld']!r} unbekannt"); continue
        if ist != e["vorher"] and ist != soll:
            f.append(f"Service {e['id']} {e['feld']}: heute {ist!r}, Beleg sagt {e['vorher']!r}")
        if e["feld"] == "name" and not (soll or "").strip():
            f.append(f"Service {e['id']}: leerer Name")
    for e in b["formulare"]:
        fm = zeile(c, "SELECT * FROM form WHERE id=?", [e["id"]])
        if not fm or e["feld"] not in FORM_FELDER:
            f.append(f"Formular {e['id']}: fehlt oder Feld {e['feld']!r} unbekannt"); continue
        if fm[e["feld"]] != e["vorher"] and fm[e["feld"]] != e["nachher"]:
            f.append(f"Formular {e['id']} {e['feld']}: heute {fm[e['feld']]!r:.80}, Beleg sagt {e['vorher']!r:.80}")
        if e["feld"] == "publisher_dienststelle" and e["nachher"] not in stellen:
            f.append(f"Formular {e['id']}: Herausgeber {e['nachher']!r} ist keine Dienststelle")
    for e in b["form_check"]:
        fc = zeile(c, "SELECT status, checked_at FROM form_check WHERE form_id=?", [e["form_id"]])
        if not (e.get("online_url") and e.get("note") and e.get("checked_at") and e.get("next_check_due")):
            f.append(f"form_check {e['form_id']}: Adresse, Vermerk, Prüfdatum oder Wiedervorlage fehlt")
        elif e["next_check_due"] < e["checked_at"]:
            f.append(f"form_check {e['form_id']}: Wiedervorlage vor dem Prüfdatum")
        if not fc:
            f.append(f"form_check {e['form_id']}: Zeile fehlt")
        elif str(fc["checked_at"] or "")[:10] > e["checked_at"]:
            pass        # a later online check stands: it wins, this entry is history
        elif (fc["status"], fc["checked_at"]) not in ((e["vorher"], e["vorher_checked_at"]), (e["nachher"], e["checked_at"])):
            f.append(f"form_check {e['form_id']}: heute {fc['status']!r} vom {fc['checked_at']}, Beleg sagt "
                     f"{e['vorher']!r} vom {e['vorher_checked_at']}")
    for e in b["dvsh_verweis"]:
        t = dvsh_text(c, e["dvsh_id"])
        if not zeile(c, "SELECT id FROM form WHERE id=?", [e["form_id"]]):
            f.append(f"Verweis {e['form_id']}: Formular fehlt")
        if (t is None or e["url"] not in t) and not asset_ok(c, e):
            f.append(f"Verweis {e['form_id']}: DVSH {e['dvsh_id']} nennt {e['url']} nicht")
        if e["art"] not in VERWEIS_ARTEN or not e["beleg"].strip():
            f.append(f"Verweis {e['form_id']}: Art {e['art']!r} oder Beleg fehlt")
    for u in b["abgleich_umgesetzt"]:
        a = zeile(c, "SELECT * FROM dvsh_abgleich WHERE art=? AND ref_id=?", [u["art"], u["ref_id"]])
        if not a:
            if not (u["art"] == "formular" and any(s["art"] == "formular_entfernen" and s["form_id"] == u["ref_id"]
                                                   for s in b["entscheide"]["schritte"])):
                f.append(f"Abgleich {u['art']} {u['ref_id']}: Zeile fehlt")
            continue
        if a["umgesetzt"] != u["text"]:
            f += [f"Abgleich {u['art']} {u['ref_id']}: {k} heute {a[k]!r}, Beleg sagt {v!r}"
                  for k, v in u.get("gate", {}).items() if a[k] != v]
    for s in b["entscheide"]["schritte"]:
        f += entscheid_pruefen(c, s, b)
    # an office row goes only when nobody names it once the steps are applied: no service of the evidence
    # keeps it, no other service, Formular folder or inventory row names it
    for name in b["dienststellen_weg"]:
        bleibt = {e["id"] for e in b["services"] if e["feld"] == "dienststelle" and e["nachher"][0] == name}
        weg_von = {e["id"] for e in b["services"] if e["feld"] == "dienststelle" and e["vorher"][0] == name}
        rest = {x[0] for x in c.execute("SELECT id FROM service WHERE dienststelle=?", [name])} - weg_von | bleibt
        if rest or any(c.execute(q, [name]).fetchone() for q in (
                "SELECT 1 FROM form WHERE publisher_dienststelle=?", "SELECT 1 FROM document WHERE dienststelle=?")):
            f.append(f"Dienststelle {name!r}: wird noch genannt (Services {sorted(rest)[:5]}, Formular- oder Dokumentordner)")
    att, txt, dv = beilage_quellen(c)
    for o in b["beilagen"]:
        wo = (f"Beilage {o['op']} {o.get('beilage_id') or ''} (Formular {o.get('form_id')}, "
              f"«{(o.get('bezeichnung') or o.get('vorher_bezeichnung') or '')[:40]}»)")
        if o["op"] in ("loeschen", "aendern"):
            r = beilage_ziel(c, o)
            alt = zeile(c, "SELECT * FROM beilage WHERE id=?", [o["beilage_id"]])
            # ids are no identity after load_verfahren (SQLite reuses them): a row this migration wrote, or the
            # target of another op, under the same id is not a changed row
            ziele = {(x["form_id"], x["bezeichnung"]) for x in b["beilagen"] if x["op"] in ("neu", "aendern")}
            if (not r and alt and alt["form_id"] == o["vorher_form_id"] and alt["last_checked"] != HERKUNFT
                    and (alt["form_id"], alt["bezeichnung"]) not in ziele):
                f.append(f"{wo}: heute «{alt['bezeichnung'][:40]}»")
            if r and o["op"] == "aendern" and o["form_id"] != o["vorher_form_id"]:
                sv = {x[0] for x in c.execute("SELECT service_id FROM form WHERE id IN (?,?)", [o["form_id"], o["vorher_form_id"]])}
                dvs = {x[0] for x in c.execute("SELECT service_id FROM dvsh_service WHERE service_id IN (SELECT service_id "
                                               "FROM form WHERE id IN (?,?))", [o["form_id"], o["vorher_form_id"]])}
                if not o.get("grund") or not sv or not dvs:
                    f.append(f"{wo}: Verschiebung {o['vorher_form_id']} -> {o['form_id']} ohne Grund oder DVSH-Modell")
        if o["op"] in ("neu", "aendern"):
            if o["halter"] not in HALTER or o["obligatorium"] not in OBLIG or o["source"] not in ("formular", "dvsh", "beide"):
                f.append(f"{wo}: Vokabular"); continue
            if not o["bezeichnung"] or len(o["bezeichnung"]) > 120:
                f.append(f"{wo}: Bezeichnung leer oder über 120 Zeichen")
            dfid = o.get("data_field_id")
            if dfid and dfid not in att.get(o["form_id"], set()):
                f.append(f"{wo}: Feld {dfid} ist kein Beilagenfeld des Formulars")
            if not beilage_ok(c, att, txt, dv, o["form_id"], o["bezeichnung"], o["source"], dfid):
                f.append(f"{wo}: nicht rückführbar auf {o['source']}")
    return f


def beilage_ziel(c, o):
    """The row an «aendern»/«loeschen» entry means: by id while that row still has the former (or, for
    «aendern», the new) Formular and wording; else by content — load_verfahren.py deletes every «agent»
    row it rebuilds and inserts it again under a new id, UNIQUE(form_id, bezeichnung) finds it."""
    kenn = {(o["vorher_form_id"], o["vorher_bezeichnung"])}
    if o["op"] == "aendern":
        kenn.add((o["form_id"], o["bezeichnung"]))
    r = zeile(c, "SELECT * FROM beilage WHERE id=?", [o["beilage_id"]])
    if r and (r["form_id"], r["bezeichnung"]) in kenn:
        return r
    # the corrected row first (its twin with the former wording is removed by the caller), else the former one
    for fid, bez in sorted(kenn, key=lambda k: k == (o["vorher_form_id"], o["vorher_bezeichnung"])):
        r = zeile(c, "SELECT * FROM beilage WHERE form_id=? AND bezeichnung=?", [fid, bez])
        if r:
            return r
    return None


def pruef_cli(args):
    """--pruef-beilage FORM_ID SOURCE BEZEICHNUNG: the gate above, read-only (for the panel)."""
    fid, source, bez = int(args[0]), args[1], " ".join(args[2:])
    import sqlite3
    c = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    c.row_factory = sqlite3.Row
    att, txt, dv = beilage_quellen(c)
    wege = [w for w, ok in (("load_verfahren", rueckfuehrbar(txt, dv, fid, bez, source)),
                            ("formulartext", source in ("formular", "beide") and im_formular(c, fid, bez))) if ok]
    print(("JA: " + ", ".join(wege)) if wege else "NEIN", f"({len(bez)} Zeichen)")


def main():
    if "--pruef-beilage" in sys.argv:
        return pruef_cli(sys.argv[sys.argv.index("--pruef-beilage") + 1:])
    trocken = "--trocken" in sys.argv
    b = json.load(open(BELEG, encoding="utf-8"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    abdruck = dvsh_abdruck(c)
    c.executescript(DDL)
    fehler = pruefen(c, b)
    if fehler:
        c.close(); os.remove(st)
        sys.exit("ABBRUCH — nichts geschrieben:\n  " + "\n  ".join(fehler))
    n = {k: 0 for k in ("service", "stelle_neu", "stelle_weg", "formular", "check", "verweis", "beilage_neu",
                        "beilage_geaendert", "beilage_weg", "entscheid", "umgesetzt")}
    datum = b["datum"]
    # 2a: new offices first (the services point at them)
    for d in b["dienststellen_neu"]:
        n["stelle_neu"] += c.execute("INSERT OR IGNORE INTO dienststelle(name, department, kontakt) VALUES(?,?,?)",
                                     [d["name"], d["department"], json.dumps(d["kontakt"], ensure_ascii=False)]).rowcount
    # 1: services
    for e in b["services"]:
        if e["feld"] == "dienststelle":
            n["service"] += c.execute("UPDATE service SET dienststelle=?, department=? WHERE id=? AND "
                                      "(dienststelle IS NOT ? OR department IS NOT ?)",
                                      [*e["nachher"], e["id"], *e["nachher"]]).rowcount
        else:
            n["service"] += c.execute(f"UPDATE service SET {e['feld']}=? WHERE id=? AND {e['feld']} IS NOT ?",
                                      [e["nachher"], e["id"], e["nachher"]]).rowcount
    # 3: Formulare and the online check
    for e in b["formulare"]:
        n["formular"] += c.execute(f"UPDATE form SET {e['feld']}=? WHERE id=? AND {e['feld']} IS NOT ?",
                                   [e["nachher"], e["id"], e["nachher"]]).rowcount
    for e in b["form_check"]:
        w = [e["nachher"], e["online_name"], e["online_url"], e["note"], e["checked_at"], e["next_check_due"]]
        n["check"] += c.execute("UPDATE form_check SET status=?, online_name=?, online_url=?, note=?, checked_at=?, "
                                "next_check_due=? WHERE form_id=? AND substr(checked_at,1,10) <= ? AND NOT (status IS ? AND "
                                "online_name IS ? AND online_url IS ? AND note IS ? AND checked_at IS ? AND next_check_due IS ?)",
                                [*w, e["form_id"], e["checked_at"], *w]).rowcount
    # 4: the DVSH links by address
    for e in b["dvsh_verweis"]:
        alt = zeile(c, "SELECT dvsh_id, url, art, beleg FROM form_dvsh_verweis WHERE form_id=?", [e["form_id"]])
        neu = {k: e[k] for k in ("dvsh_id", "url", "art", "beleg")}
        if alt != neu:
            c.execute("INSERT OR REPLACE INTO form_dvsh_verweis(form_id, dvsh_id, url, art, beleg, datum) VALUES(?,?,?,?,?,?)",
                      [e["form_id"], e["dvsh_id"], e["url"], e["art"], e["beleg"], datum])
            n["verweis"] += 1
    # 5: Beilagen
    for o in b["beilagen"]:
        werte = [o.get("bezeichnung"), o.get("obligatorium"), o.get("bedingung"), o.get("halter"),
                 1 if o.get("fetchable") else 0, o.get("source"), o.get("data_field_id")]
        if o["op"] == "loeschen":
            r = beilage_ziel(c, o)
            if r:
                n["beilage_weg"] += c.execute("DELETE FROM beilage WHERE id=?", [r["id"]]).rowcount
        elif o["op"] == "aendern":
            r = beilage_ziel(c, o)
            if not r:       # re-created by nobody: the corrected row comes back as it should be
                n["beilage_geaendert"] += c.execute(
                    "INSERT OR IGNORE INTO beilage(form_id, bezeichnung, obligatorium, bedingung, halter, fetchable, source, "
                    "data_field_id, last_checked) VALUES(?,?,?,?,?,?,?,?,?)", [o["form_id"], *werte, HERKUNFT]).rowcount
                continue
            n["beilage_geaendert"] += c.execute(
                "UPDATE beilage SET form_id=?, bezeichnung=?, obligatorium=?, bedingung=?, halter=?, fetchable=?, source=?, "
                "data_field_id=?, last_checked=? WHERE id=? AND NOT (form_id IS ? AND bezeichnung IS ? AND obligatorium IS ? "
                "AND bedingung IS ? AND halter IS ? AND fetchable IS ? AND source IS ? AND data_field_id IS ?)",
                [o["form_id"], *werte, HERKUNFT, r["id"], o["form_id"], *werte]).rowcount
            if (o["vorher_form_id"], o["vorher_bezeichnung"]) != (o["form_id"], o["bezeichnung"]):
                # a stale twin with the former wording (re-created next to the corrected row) goes
                n["beilage_weg"] += c.execute("DELETE FROM beilage WHERE form_id=? AND bezeichnung=? AND id<>?",
                                              [o["vorher_form_id"], o["vorher_bezeichnung"], r["id"]]).rowcount
        elif o["op"] == "neu":
            n["beilage_neu"] += c.execute(
                "INSERT OR IGNORE INTO beilage(form_id, bezeichnung, obligatorium, bedingung, halter, fetchable, source, "
                "data_field_id, last_checked) VALUES(?,?,?,?,?,?,?,?,?)", [o["form_id"], *werte, HERKUNFT]).rowcount
    # 6: the four open points
    for s in b["entscheide"]["schritte"]:
        n["entscheid"] += entscheid_schritt(c, s, datum)
    # 2b: office rows nobody names any more (only those the evidence lists)
    for name in b["dienststellen_weg"]:      # pruefen() made sure nobody names it any more
        n["stelle_weg"] += c.execute("DELETE FROM dienststelle WHERE name=?", [name]).rowcount
    # 7: proposals of the 2026-11-26 comparison carried out
    for u in b["abgleich_umgesetzt"]:
        n["umgesetzt"] += c.execute("UPDATE dvsh_abgleich SET umgesetzt=? WHERE art=? AND ref_id=? AND umgesetzt IS NOT ?",
                                    [u["text"], u["art"], u["ref_id"], u["text"]]).rowcount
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
    print("Abgleich 2026-12-13: " + ", ".join(f"{k} {v}" for k, v in n.items() if v))


def neue_id(c, slug):
    r = c.execute("SELECT id FROM service WHERE slug=?", [slug]).fetchone()
    return r[0] if r else None


def entscheid_pruefen(c, s, b):
    """Gates of one decided step (docs/abgleich_2026-12-13.md, «Entscheide»): the databank still holds
    what the decision was taken on, or the step is already done."""
    f, art, wo = [], s["art"], f"Entscheid {s.get('entscheid')} ({s['art']})"
    if art == "service_neu":
        r = zeile(c, "SELECT * FROM service WHERE slug=?", [s["slug"]])
        if r and (r["name"], r["dienststelle"]) != (s["name"], s["dienststelle"]):
            f.append(f"{wo}: Slug {s['slug']} gehört schon einem anderen Service")
        if s["dienststelle"] not in {x[0] for x in c.execute("SELECT name FROM dienststelle")}:
            f.append(f"{wo}: Dienststelle {s['dienststelle']!r} fehlt")
        if not s.get("themen") or not s.get("thema_grund") or len(s["thema_grund"]) > 300:
            f.append(f"{wo}: Themengruppen oder Begründung (≤300 Zeichen) fehlen")
        for t in s.get("themen", []):
            if not c.execute("SELECT 1 FROM themenkatalog WHERE id=?", [t["thema_id"]]).fetchone():
                f.append(f"{wo}: Themengruppe {t['thema_id']} fehlt")
    elif art == "formular_service":
        r = zeile(c, "SELECT service_id FROM form WHERE id=?", [s["form_id"]])
        if not r or r["service_id"] not in (s["vorher_service_id"], neue_id(c, s["nach_slug"])):
            f.append(f"{wo}: Formular {s['form_id']} steht heute unter {r and r['service_id']}")
    elif art == "altzeilen_service":
        for rid in s["requirement_ids"]:
            k = (c.execute("SELECT data_point_key FROM requirement WHERE id=?", [rid]).fetchone() or [""])[0]
            if not k.startswith(s["schluessel_praefix"]):
                f.append(f"{wo}: Requirement {rid} gehört nicht zum Formular ({k!r})")
        fd = zeile(c, "SELECT fingerprint FROM finding WHERE id=?", [s["finding_id"]])
        if not fd or fd["fingerprint"] != s["finding_fingerprint"]:
            f.append(f"{wo}: Finding {s['finding_id']} fehlt oder hat einen anderen Fingerabdruck")
    elif art == "abgleich_ziel":
        a = zeile(c, "SELECT ziel_service_id FROM dvsh_abgleich WHERE art=? AND ref_id=?", [s["ref_art"], s["ref_id"]])
        if not a or a["ziel_service_id"] not in (s["vorher"], neue_id(c, s["nach_slug"])):
            f.append(f"{wo}: Abgleich {s['ref_art']} {s['ref_id']} zeigt heute auf {a and a['ziel_service_id']}")
    elif art == "abgleich_service_neu":
        if not all(s.get(k) for k in ("grund", "korrekt", "vorschlag", "befund", "beleg", "abzug")):
            f.append(f"{wo}: Urteil unvollständig")
    elif art == "formular_entfernen":
        r = zeile(c, "SELECT service_id, file_hash, source_file FROM form WHERE id=?", [s["form_id"]])
        k = zeile(c, "SELECT service_id, file_hash, source_file FROM form WHERE id=?", [s["behalten_als"]])
        if not k or k["file_hash"] != s["behalten_sha256"]:
            f.append(f"{wo}: Formular {s['behalten_als']} fehlt oder hat eine andere Datei")
        if r:                                       # still there: the content gate (same pages, not the same file)
            if (r["service_id"], r["file_hash"]) != (s["service_id"], s["sha256"]):
                f.append(f"{wo}: Formular {s['form_id']} steht unter {r['service_id']} mit einer anderen Datei")
            elif k:
                weg, bleibt = pdf_seiten(os.path.join(ROOT, r["source_file"])), pdf_seiten(os.path.join(ROOT, k["source_file"]))
                for a_, b_ in s["seiten"]:
                    if a_ > len(weg) or b_ > len(bleibt) or not weg[a_ - 1] or weg[a_ - 1] != bleibt[b_ - 1]:
                        f.append(f"{wo}: Seite {a_} von {s['form_id']} ist nicht Seite {b_} von {s['behalten_als']}")
            fids = [x[0] for x in c.execute("SELECT id FROM data_field WHERE form_id=?", [s["form_id"]])]
            ph = ",".join("?" * len(fids)) or "NULL"
            ist = {"data_field": len(fids),
                   "data_subfield": c.execute(f"SELECT count(*) FROM data_subfield WHERE data_field_id IN ({ph})", fids).fetchone()[0],
                   "data_field_legal_basis": c.execute(f"SELECT count(*) FROM data_field_legal_basis WHERE data_field_id IN ({ph})", fids).fetchone()[0],
                   "form_field": c.execute("SELECT count(*) FROM form_field WHERE form_id=?", [s["form_id"]]).fetchone()[0]}
            for t, v in ist.items():
                if t in s["zeilen"] and s["zeilen"][t] != v:
                    f.append(f"{wo}: {t} {v} Zeilen, Beleg sagt {s['zeilen'][t]}")
            for t, sp in (("online_formular", "gegenstueck_form_id"), ("portal_korrektur", "richtig_form_id"),
                          ("dokument_urteil", "form_id")):
                if c.execute(f"SELECT 1 FROM sqlite_master WHERE name=?", [t]).fetchone() and \
                        c.execute(f"SELECT 1 FROM {t} WHERE {sp}=?", [s["form_id"]]).fetchone():
                    f.append(f"{wo}: {t}.{sp} zeigt noch auf Formular {s['form_id']}")
    elif art == "formular_bleibt":
        r = zeile(c, "SELECT service_id, submission_channel FROM form WHERE id=?", [s["form_id"]])
        if not r or (r["service_id"], r["submission_channel"]) != (s["service_id"], s["submission_channel"]):
            f.append(f"{wo}: Formular {s['form_id']} heute {r and dict(r)}")
        if s.get("ohne_einordnung") and c.execute("SELECT 1 FROM form_einordnung WHERE form_id=?", [s["form_id"]]).fetchone():
            f.append(f"{wo}: Formular {s['form_id']} hat eine Einordnungszeile")
    else:
        f.append(f"{wo}: unbekannte Art")
    return f


def entscheid_schritt(c, s, datum):
    """One databank step of a decided open point (gated in entscheid_pruefen); returns the rows changed."""
    art = s["art"]
    if art == "service_neu":
        n = c.execute("INSERT OR IGNORE INTO service(slug, name, name_alt, dienststelle, department, in_dvsh, art, "
                      "description, notes) VALUES(?,?,?,?,?,?,?,?,?)",
                      [s["slug"], s["name"], s["name_alt"], s["dienststelle"], s["department"], s["in_dvsh"], s["service_art"],
                       s["description"], s["notes"]]).rowcount
        sid = neue_id(c, s["slug"])
        for t in s["themen"]:
            n += c.execute("INSERT OR IGNORE INTO service_thema(service_id, thema_id, rang) VALUES(?,?,?)",
                           [sid, t["thema_id"], t["rang"]]).rowcount
        n += c.execute("INSERT OR IGNORE INTO service_thema_grund(service_id, grund, zweitgeprueft) VALUES(?,?,0)",
                       [sid, s["thema_grund"]]).rowcount
        return n
    if art == "formular_service":
        return c.execute("UPDATE form SET service_id=? WHERE id=? AND service_id=?",
                         [neue_id(c, s["nach_slug"]), s["form_id"], s["vorher_service_id"]]).rowcount
    if art == "altzeilen_service":      # the legacy auto-draft rows of the Formular follow it (nothing deleted)
        neu, ph = neue_id(c, s["nach_slug"]), ",".join("?" * len(s["requirement_ids"]))
        n = c.execute(f"UPDATE OR IGNORE service_requirement SET service_id=? WHERE service_id=? AND requirement_id IN ({ph})",
                      [neu, s["von_service_id"], *s["requirement_ids"]]).rowcount
        return n + c.execute("UPDATE finding SET service_id=? WHERE id=? AND fingerprint=? AND service_id=?",
                             [neu, s["finding_id"], s["finding_fingerprint"], s["von_service_id"]]).rowcount
    if art == "abgleich_ziel":
        neu = neue_id(c, s["nach_slug"])
        return c.execute("UPDATE dvsh_abgleich SET ziel_service_id=?, umgesetzt=? WHERE art=? AND ref_id=? AND "
                         "(ziel_service_id IS NOT ? OR umgesetzt IS NOT ?)",
                         [neu, s["umgesetzt"], s["ref_art"], s["ref_id"], neu, s["umgesetzt"]]).rowcount
    if art == "abgleich_service_neu":
        return c.execute("INSERT OR IGNORE INTO dvsh_abgleich(art, ref_id, grund, korrekt, befund, beleg, vorschlag, dvsh_id, "
                         "ziel_service_id, abzug) VALUES('service',?,?,?,?,?,?,?,NULL,?)",
                         [neue_id(c, s["slug"]), s["grund"], s["korrekt"], s["befund"], s["beleg"], s["vorschlag"],
                          s["dvsh_id"], s["abzug"]]).rowcount
    if art == "formular_entfernen":     # the removal of 27.11./30.11.2026, every row on the Formular included
        if not c.execute("SELECT 1 FROM form WHERE id=?", [s["form_id"]]).fetchone():
            return 0
        from citygov.load.migrate_2026_11_27b import entfernen
        z = {"formulare": 0, "inventar": 0, "zeilen": 0}
        entfernen(c, {"form_id": s["form_id"], "behalten_als": s["behalten_als"]}, z, datum=s["datum"])
        return z["formulare"] + z["zeilen"]
    if art == "formular_bleibt":
        return 0
    raise SystemExit(f"Schritt {art!r} unbekannt")


if __name__ == "__main__":
    main()
