#!/usr/bin/env python3
"""Load the curated Verfahren layer — Beilagen and Entscheide — PROOF-GATED.

Gates:
  * beilage  — every row must be traceable to one of the three real sources:
               an attachment data_field of that form, a value in one of the
               form's Beilagen-checklist fields, or an entry in the DVSH
               unterlagen of the form's service. A document no source names
               is rejected; halter/obligatorium must use the CHECK vocabulary.
  * outcome  — only forms whose service has DVSH data or a services.sh.ch page (owner
               decision 2026-11-26: the live portal is a source of services in its own
               right); the proposed beleg substring must literally occur in the titel/kurz-
               beschreibung/ablauf text of the DVSH model (every model of the service) or of the
               live page (then last_checked says «Beleg auf services.sh.ch»), or the row falls
               back to 'unbekannt'. Beilagen trace to the Formular or the DVSH unterlagen only.

Idempotent (rows whose last_checked starts with 'agent' are replaced wholesale).
--nur <id,id,…> scopes a run to these Formulare: only their agent rows are replaced and
input rows of other Formulare are rejected — the way to add the layer for new Formulare
without the panel files of all the others (those are not kept; a run without --nur
replaces every agent row with what the directory holds). Staging -> validate -> swap.

    python3 scripts/load_verfahren.py <out-dir> [--nur 700,701]
"""
import glob, json, os, re, shutil, sys
from citygov.core.common import DB_PATH, connect, norm_ascii as norm
from citygov.checks.validate_db import validate

HALTER = {"privat", "einwohnerregister", "handelsregister", "betreibungsregister",
          "strafregister", "steuerverwaltung", "grundbuch", "kanton_andere", "bund", "unbekannt"}
OBLIG = {"zwingend", "bedingt", "fakultativ", "unbekannt"}
ARTEN = {"bewilligung", "verfuegung", "bestaetigung", "registereintrag",
         "auszahlung", "kein_entscheid", "unbekannt"}



def beilage_quellen(c):
    """The sources a Beilage may trace to, per Formular: (att, txt, dvsh_txt) — att {form_id: {id of an
    attachment field}}, txt {form_id: [normalised attachment-field names and Beilagen-checklist values]},
    dvsh_txt {form_id: [normalised unterlagen text, one per DVSH model of the service]}. Shared with the
    migrations that add or correct single Beilagen (the same gate as this loader)."""
    att, txt, dvsh_txt = {}, {}, {}
    for r in c.execute("SELECT id, form_id, name, data_type, allowed_values FROM data_field"):
        base = txt.setdefault(r["form_id"], [])
        if r["data_type"] == "attachment":
            att.setdefault(r["form_id"], set()).add(r["id"])
            base.append(norm(r["name"]))
        if r["data_type"] in ("multiselect", "enum") and re.search(r"eilage|nterlagen", r["name"] or ""):
            try:
                base.extend(norm(v) for v in json.loads(r["allowed_values"] or "[]"))
            except Exception:
                pass
    # every DVSH model of the service counts (a service can carry several): one unterlagen list per
    # model (a Beilage must trace to ONE model)
    for r in c.execute("SELECT f.id fid, dv.unterlagen FROM form f JOIN dvsh_service dv ON dv.service_id=f.service_id "
                       "ORDER BY f.id, dv.dvsh_id"):
        try:
            u = json.loads(r["unterlagen"] or "[]")
        except Exception:
            u = []
        dvsh_txt.setdefault(r["fid"], []).append(norm(" ".join(str(x) for x in u)))
    return att, txt, dvsh_txt


def rueckfuehrbar(txt, dvsh_txt, fid, bez, source):
    """Does the Beilage «bez» of Formular fid stand in the source it names (formular / dvsh / beide)?"""
    k = norm(bez)
    toks = [t for t in k.split() if len(t) > 3][:4]

    def hit(hay):
        return hay and (k[:60] in hay or (toks and all(t in hay for t in toks)))
    if source in ("formular", "beide") and hit(" ".join(txt.get(fid, []))):
        return True
    if source in ("dvsh", "beide") and any(hit(t) for t in dvsh_txt.get(fid, [])):
        return True
    return False


def main():
    src = sys.argv[1]
    nur = {int(x) for x in sys.argv[sys.argv.index("--nur") + 1].split(",") if x.strip()} \
        if "--nur" in sys.argv else None
    scope = "" if nur is None else f" AND form_id IN ({','.join(map(str, sorted(nur))) or 'NULL'})"
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    rejected = []

    # source evidence per form: attachment fields, checklist values, DVSH unterlagen (beilage_quellen),
    # and the Entscheid texts of every DVSH model, kept apart by « | »
    att, txt, dvsh_txt = beilage_quellen(c)
    dvsh_raw, portal_raw = {}, {}
    for r in c.execute("SELECT f.id fid, dv.title titel, dv.kurzbeschreibung, dv.ablauf "
                       "FROM form f JOIN dvsh_service dv ON dv.service_id=f.service_id ORDER BY f.id, dv.dvsh_id"):
        fid = r["fid"]
        try:
            ab = " ".join(str(x) for x in json.loads(r["ablauf"] or "[]"))
        except Exception:
            ab = r["ablauf"] or ""
        dvsh_raw[fid] = (dvsh_raw.get(fid, "") + " | " + norm(f"{r['titel']} {r['kurzbeschreibung']} {ab}")).strip(" |")
    # the live page of the service (owner decision 2026-11-26: services.sh.ch is a source of services
    # in its own right) — the published text, sometimes fuller than the DVSH row itself. Kept apart:
    # an Entscheid evidenced only there says so; a Beilage needs the Formular or the DVSH unterlagen
    # (beilage.source knows no portal)
    if c.execute("SELECT 1 FROM sqlite_master WHERE name='portal_service'").fetchone():
        def _text(v, keys):
            try:
                return " ".join(" ".join(str(x.get(k) or "") for k in keys) if isinstance(x, dict) else str(x)
                                for x in json.loads(v or "[]"))
            except Exception:
                return v or ""
        for r in c.execute("SELECT f.id fid, p.unterlagen, p.title titel, p.kurzbeschreibung, p.ablauf "
                           "FROM form f JOIN portal_service p ON p.service_id=f.service_id"):
            fid = r["fid"]
            portal_raw[fid] = (portal_raw.get(fid, "") + " | " +
                               norm(f"{r['titel']} {r['kurzbeschreibung'] or ''} {_text(r['ablauf'], ('titel', 'text'))}")).strip(" |")

    def traceable(fid, bez, source):
        return rueckfuehrbar(txt, dvsh_txt, fid, bez, source)

    c.execute("DELETE FROM beilage WHERE last_checked LIKE 'agent%'" + scope)
    nb = 0
    for jf in sorted(glob.glob(os.path.join(src, "beilagen_*.json"))):
        for b in json.load(open(jf, encoding="utf-8")).get("beilagen", []):
            fid, bez = b.get("form_id"), (b.get("bezeichnung") or "").strip()[:120]
            if nur is not None and fid not in nur:
                rejected.append(f"ausserhalb --nur: #{fid}"); continue
            if not bez or b.get("halter") not in HALTER or (b.get("obligatorium") or "unbekannt") not in OBLIG:
                rejected.append(f"Beilage Vokabular: #{fid} {bez[:30]}"); continue
            dfid = b.get("data_field_id")
            if dfid and dfid not in att.get(fid, set()):
                dfid = None
            if not (dfid or traceable(fid, bez, b.get("source") or "formular")):
                rejected.append(f"Beilage nicht rückführbar: #{fid} {bez[:40]}"); continue
            c.execute("INSERT OR IGNORE INTO beilage(form_id,data_field_id,bezeichnung,obligatorium,"
                      "bedingung,halter,fetchable,source,last_checked) VALUES(?,?,?,?,?,?,?,?,'agent (quellen-rückgeführt)')",
                      [fid, dfid, bez, b.get("obligatorium") or "unbekannt",
                       (b.get("bedingung") or None), b.get("halter"),
                       1 if b.get("fetchable") else 0, b.get("source") or "formular"])
            nb += c.execute("SELECT changes() n").fetchone()["n"]

    c.execute("DELETE FROM form_outcome WHERE last_checked LIKE 'agent%'" + scope)
    no = nu = 0
    of = os.path.join(src, "outcomes.json")
    if os.path.exists(of):
        for o in json.load(open(of, encoding="utf-8")).get("outcomes", []):
            fid, art = o.get("form_id"), o.get("entscheid_art")
            if nur is not None and fid not in nur:
                rejected.append(f"ausserhalb --nur: #{fid}"); continue
            if (fid not in dvsh_raw and fid not in portal_raw) or art not in ARTEN:
                rejected.append(f"Outcome: #{fid} {art}"); continue
            beleg = norm(o.get("beleg") or "")
            # the provenance names what carried the phrase — or, for «unbekannt», what was checked
            geprueft = " und ".join(q for q, d in (("DVSH-Text", dvsh_raw), ("services.sh.ch", portal_raw)) if fid in d)
            if art != "unbekannt" and beleg and beleg in dvsh_raw.get(fid, ""):
                doc, wo = (o.get("ergebnis_dokument") or None), "agent (Beleg im DVSH-Text)"
            elif art != "unbekannt" and beleg and beleg in portal_raw.get(fid, ""):
                doc, wo = (o.get("ergebnis_dokument") or None), "agent (Beleg auf services.sh.ch)"
            elif art != "unbekannt":
                art, doc, wo = "unbekannt", None, f"agent (geprüft: {geprueft})"   # degrades honestly
                nu += 1
            else:
                doc, wo = (o.get("ergebnis_dokument") or None), f"agent (geprüft: {geprueft})"
            c.execute("INSERT OR REPLACE INTO form_outcome(form_id,entscheid_art,ergebnis_dokument,"
                      "last_checked) VALUES(?,?,?,?)", [fid, art, doc, wo])
            no += 1

    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    print(f"Verfahren: {nb} Beilagen, {no} Entscheide ({nu} mangels Beleg auf 'unbekannt' gestuft), "
          f"{len(rejected)} REJECTED")
    for r in rejected[:8]:
        print("    rejected:", r)


if __name__ == "__main__":
    main()
