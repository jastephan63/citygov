#!/usr/bin/env python3
"""Corrections from the final review of decision D513 (2026-12-14): both editions of the
«Berichtsformular Ausbildungsoffensive» — 602 (Spitex, service 513) and 74 (Spitäler/Pflegeheime,
service 74, read afresh the same day).

An adversarial final review (a reviewer per dimension, then a verifier who tried to refute each
finding; quellen/korrekturen/d513_endpruefung_2026-12-14.json lists the confirmed findings and what
became of each) found defects in what D513 had loaded. This migration applies the ones that are
corrections of databank values; each item records the value before and after:

  review_gruende  second opinions on the legal basis (panel_review, kind 'basis') that were cut
                  in the middle of a citation («… § 11 Abs.») — now whole sentences
  definitionen    data_field.definition («die das Gesuch einreicht» -> the annual report)
  zwecke          form.purpose
  formate         data_field.format the field loader had cut at 80 characters (load_data_fields fixed)
  format_codes    data_field.format_code («Fachfrau» had matched «chf»; init_register fixed)
  esh             eSH draft elements of units without an eCH standard: the same Angabe gets the
                  same element on both editions (load_esh.py's rule «one name, one element»),
                  and a part that moved from Formular 74 to 602 keeps its element
  vorschlaege     the proposed term of an eCH element (begriff_vorschlag) when its label is gone
  begriffe        naming verdicts (begriff_label): a label row follows its Angabe to the new label
                  (ports of the re-read), and counts of terminations are no longer «another datum»
                  where the reviewed eCH harmonisation judged the element right
  begriffe_entfernt  naming verdicts of an eCH element whose labels no unit with it bears any more
                  (they judged another Angabe, since mapped elsewhere)
  aehnlichkeit    the verdict on a pair of the Duplikat-Radar (form_similarity; the pair must exist:
                  build_similarity.py first)
  abgleich        our own verdicts on the DVSH comparison (dvsh_abgleich.umgesetzt)
  basis           basis_typ «artikel» for the cited fields of the newly read Formular 74, as
                  scripts/migrate_2026_12_14b.py did for 602 (load_field_legal.py writes citations
                  only), with the second opinion on the new basis

Gates: every item is in its «vorher» or already in its «nachher» state, else nothing is written;
a term or label is one that a unit carrying the element really bears (norm_label);
review reasons at most 380 characters, without «Datum», not ending in an abbreviation (Art., Abs.,
lit., Ziff., §); an eSH code exists in the draft catalogue, its element is camelCase and the unit
has no eCH standard; cited fields carry exactly the recorded citations; the DVSH harvest tables
hash the same before and after. Staging -> validate -> swap; idempotent.

    python3 scripts/migrate_2026_12_14c.py [--trocken]

scripts/migrate_2026_12_14d.py applies the same kinds with the same gates from its own evidence file,
for Formular 74 after its re-read (its new field ids exist only then).
"""
import json, os, re, shutil, sys
from citygov.core.common import ROOT, DB_PATH, connect, norm_label
from citygov.checks.validate_db import validate
from citygov.load.migrate_2026_12_13 import dvsh_abdruck
from citygov.load.migrate_2026_12_14b import zitate

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "d513_endpruefung_2026-12-14.json")
ABK = re.compile(r"(?:\bArt|\bAbs|\blit|\bZiff|§)\.?\s*$")
EL = re.compile(r"^[a-z][a-zA-Z0-9]{2,50}$")
BEGRIFF_COLS = ("label", "label_norm", "klasse", "rolle", "pruefart", "pruefart_grund", "grund", "zweitgeprueft")
VORSCHLAG_COLS = ("term", "begruendung", "zweitgeprueft", "vorbehalt", "herkunft", "pruefung")


def labels_von(c, el):
    """norm_label of every name a field or part carrying this eCH element bears."""
    return {norm_label(n) for (n,) in c.execute(
        "SELECT name FROM data_field WHERE ech_element_id=? UNION SELECT name FROM data_subfield WHERE ech_element_id=?", [el, el])}


def grund_ok(t):
    return bool(t) and len(t) <= 380 and "Datum" not in t and not ABK.search(t.rstrip())


def zustand(jetzt, v, n):
    """'tun', 'fertig' or None (neither state)."""
    if jetzt == n:
        return "fertig"
    if jetzt == v:
        return "tun"
    return None


def pruefen(c, b):
    fehler, tun = [], []

    def nimm(art, item, jetzt, v, n, wo):
        z = zustand(jetzt, v, n)
        if z is None:
            fehler.append(f"{wo}: Zustand ist weder «vorher» noch «nachher» (jetzt {jetzt!r})")
        elif z == "tun":
            tun.append((art, item))

    for x in b.get("review_gruende", []):
        wo = f"Zweitmeinung Feld {x['id']}"
        if not grund_ok(x["nachher"]):
            fehler.append(f"{wo}: neuer Grund fehlt, ist länger als 380 Zeichen, sagt «Datum» oder endet auf einer Abkürzung")
            continue
        r = c.execute("SELECT d.form_id, d.name, p.urteil, p.grund FROM data_field d LEFT JOIN panel_review p "
                      "ON p.kind='basis' AND p.item_id=d.id WHERE d.id=?", [x["id"]]).fetchone()
        if not r or (r["form_id"], r["name"], r["urteil"]) != (x["form_id"], x["name"], x["urteil"]):
            fehler.append(f"{wo}: Formular, Name oder Urteil weichen vom Beleg ab"); continue
        nimm("review_grund", x, r["grund"], x["vorher"], x["nachher"], wo)
    for x in b.get("definitionen", []):
        r = c.execute("SELECT form_id, name, definition FROM data_field WHERE id=?", [x["id"]]).fetchone()
        wo = f"Definition Feld {x['id']}"
        if not r or (r["form_id"], r["name"]) != (x["form_id"], x["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        nimm("definition", x, r["definition"], x["vorher"], x["nachher"], wo)
    for x in b.get("zwecke", []):
        r = c.execute("SELECT purpose FROM form WHERE id=?", [x["form_id"]]).fetchone()
        if not r or "Datum" in x["nachher"]:
            fehler.append(f"Zweck Formular {x['form_id']}: Formular fehlt oder der neue Zweck sagt «Datum»"); continue
        nimm("zweck", x, r["purpose"], x["vorher"], x["nachher"], f"Zweck Formular {x['form_id']}")
    for x in b.get("formate", []):
        r = c.execute("SELECT form_id, name, format FROM data_field WHERE id=?", [x["id"]]).fetchone()
        wo = f"Format Feld {x['id']}"
        if not r or (r["form_id"], r["name"]) != (x["form_id"], x["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        if not x["nachher"].startswith(x["vorher"]) or len(x["nachher"]) > 400:
            fehler.append(f"{wo}: der volle Text beginnt nicht mit dem gekürzten oder ist länger als 400 Zeichen"); continue
        nimm("format", x, r["format"], x["vorher"], x["nachher"], wo)
    for x in b.get("format_codes", []):
        r = c.execute("SELECT form_id, name, format_code FROM data_field WHERE id=?", [x["id"]]).fetchone()
        wo = f"Formatcode Feld {x['id']}"
        if not r or (r["form_id"], r["name"]) != (x["form_id"], x["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        nimm("format_code", x, r["format_code"], x["vorher"], x["nachher"], wo)
    codes = {r[0] for r in c.execute("SELECT code FROM esh_standard")}
    for x in b.get("esh", []):
        t = x["tabelle"]
        wo = f"eSH {t} {x['id']} «{x['name']}»"
        if t not in ("data_field", "data_subfield"):
            fehler.append(f"{wo}: unbekannte Tabelle"); continue
        n = x["nachher"]
        if n["code"] not in codes or not EL.match(n["element"] or ""):
            fehler.append(f"{wo}: Code {n['code']!r} nicht im Entwurfskatalog oder Element {n['element']!r} nicht camelCase"); continue
        if t == "data_field":
            r = c.execute("SELECT form_id, name, ech_status, esh_code, esh_element FROM data_field WHERE id=?", [x["id"]]).fetchone()
        else:
            r = c.execute("SELECT d.form_id, s.name, s.ech_status, s.esh_code, s.esh_element FROM data_subfield s "
                          "JOIN data_field d ON d.id=s.data_field_id WHERE s.id=?", [x["id"]]).fetchone()
        if not r or (r["form_id"], r["name"]) != (x["form_id"], x["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        if r["ech_status"] != "kein_standard":
            fehler.append(f"{wo}: hat einen eCH-Standard — eSH tritt nur dort ein, wo eCH nichts hat"); continue
        nimm("esh", x, {"code": r["esh_code"], "element": r["esh_element"]}, x["vorher"], n, wo)
    for x in b.get("vorschlaege", []):
        el, n = x["ech_element_id"], x["nachher"]
        wo = f"Begriffsvorschlag {el}"
        r = c.execute("SELECT " + ", ".join(VORSCHLAG_COLS) + " FROM begriff_vorschlag WHERE ech_element_id=?", [el]).fetchone()
        if not r:
            fehler.append(f"{wo}: fehlt"); continue
        if norm_label(n["term"]) not in labels_von(c, el) or "Datum" in (n["begruendung"] or ""):
            fehler.append(f"{wo}: «{n['term']}» trägt kein Feld und kein Teil mit diesem Element, oder die Begründung sagt «Datum»"); continue
        nimm("vorschlag", x, {k: r[k] for k in VORSCHLAG_COLS}, x["vorher"], n, wo)
    for x in b.get("begriffe", []):
        el, v, n = x["ech_element_id"], x["vorher"], x["nachher"]
        wo = f"Begriff {el} «{v['label']}»"
        if n["label_norm"] != norm_label(n["label"]) or norm_label(n["label"]) not in labels_von(c, el):
            fehler.append(f"{wo}: «{n['label']}» trägt kein Feld und kein Teil mit diesem Element, oder label_norm stimmt nicht"); continue
        if n["klasse"] == "pruefen" and not n["pruefart"]:
            fehler.append(f"{wo}: «pruefen» ohne Prüfart"); continue
        if "Datum" in (n["grund"] or ""):
            fehler.append(f"{wo}: der Grund sagt «Datum»"); continue
        r = None
        for key in dict.fromkeys((v["label_norm"], n["label_norm"])):
            r = r or c.execute("SELECT " + ", ".join(BEGRIFF_COLS) + " FROM begriff_label WHERE ech_element_id=? AND label_norm=?",
                               [el, key]).fetchone()
        if not r:
            fehler.append(f"{wo}: fehlt"); continue
        x = dict(x, _key=r["label_norm"])
        nimm("begriff", x, {k: r[k] for k in BEGRIFF_COLS}, v, n, wo)
    for x in b.get("begriffe_entfernt", []):
        el = x["ech_element_id"]
        wo = f"Begriffe {el}"
        v = c.execute("SELECT term FROM begriff_vorschlag WHERE ech_element_id=?", [el]).fetchone()
        jetzt = [v["term"] if v else None, sorted(r["label"] for r in c.execute(
            "SELECT label FROM begriff_label WHERE ech_element_id=?", [el]))]
        if jetzt != [None, []] and {norm_label(t) for t in x["labels"]} & labels_von(c, el):
            fehler.append(f"{wo}: ein Feld oder Teil mit diesem Element trägt eine der Bezeichnungen noch"); continue
        nimm("begriffe_entfernt", x, jetzt, [x["vorschlag"], sorted(x["labels"])], [None, []], wo)
    for x in b.get("aehnlichkeit", []):
        wo = f"Paar {x['form_a']}/{x['form_b']}"
        r = c.execute("SELECT verdict, note FROM form_similarity WHERE form_a=? AND form_b=?", [x["form_a"], x["form_b"]]).fetchone()
        if not r:
            fehler.append(f"{wo}: steht nicht in form_similarity (zuerst build_similarity.py)"); continue
        nimm("aehnlichkeit", x, {"verdict": r["verdict"], "note": r["note"]}, x["vorher"], x["nachher"], wo)
    for x in b.get("abgleich", []):
        r = c.execute("SELECT umgesetzt FROM dvsh_abgleich WHERE art=? AND ref_id=?", [x["art"], x["ref_id"]]).fetchone()
        wo = f"Abgleich {x['art']} {x['ref_id']}"
        if not r:
            fehler.append(f"{wo}: fehlt"); continue
        nimm("abgleich", x, r["umgesetzt"], x["vorher"], x["nachher"], wo)
    for f in b.get("basis", []):
        wo = f"Grundlage Feld {f['id']}"
        row = c.execute("SELECT form_id, name, basis_typ, basis_begruendung, no_basis FROM data_field WHERE id=?",
                        [f["id"]]).fetchone()
        if not row or (row["form_id"], row["name"]) != (f["form_id"], f["name"]):
            fehler.append(f"{wo}: Formular oder Name weichen vom Beleg ab"); continue
        if zitate(c, f["id"]) != sorted(f["zitate"]) or not f["zitate"]:
            fehler.append(f"{wo}: die Zitate sind nicht die des Panels"); continue
        if not grund_ok(f["nachher"]["review"]["grund"]):
            fehler.append(f"{wo}: Grund der Zweitmeinung fehlt, ist zu lang, sagt «Datum» oder endet auf einer Abkürzung"); continue
        rv = c.execute("SELECT urteil, grund FROM panel_review WHERE kind='basis' AND item_id=?", [f["id"]]).fetchone()
        jetzt = {"basis_typ": row["basis_typ"], "basis_begruendung": row["basis_begruendung"], "no_basis": row["no_basis"],
                 "review": {"urteil": rv["urteil"], "grund": rv["grund"]} if rv else None}
        nimm("basis", f, jetzt, f["vorher"], f["nachher"], wo)
    return tun, fehler


def anwenden(c, tun):
    for art, x in tun:
        if art == "review_grund":
            c.execute("UPDATE panel_review SET grund=? WHERE kind='basis' AND item_id=?", [x["nachher"], x["id"]])
        elif art == "definition":
            c.execute("UPDATE data_field SET definition=? WHERE id=?", [x["nachher"], x["id"]])
        elif art == "zweck":
            c.execute("UPDATE form SET purpose=? WHERE id=?", [x["nachher"], x["form_id"]])
        elif art == "format":
            c.execute("UPDATE data_field SET format=? WHERE id=?", [x["nachher"], x["id"]])
        elif art == "format_code":
            c.execute("UPDATE data_field SET format_code=? WHERE id=?", [x["nachher"], x["id"]])
        elif art == "esh":
            c.execute(f"UPDATE {x['tabelle']} SET esh_code=?, esh_element=? WHERE id=?",
                      [x["nachher"]["code"], x["nachher"]["element"], x["id"]])
        elif art == "vorschlag":
            n = x["nachher"]
            c.execute("UPDATE begriff_vorschlag SET " + ", ".join(f"{k}=?" for k in VORSCHLAG_COLS) +
                      " WHERE ech_element_id=?", [n[k] for k in VORSCHLAG_COLS] + [x["ech_element_id"]])
        elif art == "begriff":
            n = x["nachher"]
            c.execute("UPDATE begriff_label SET " + ", ".join(f"{k}=?" for k in BEGRIFF_COLS) +
                      " WHERE ech_element_id=? AND label_norm=?", [n[k] for k in BEGRIFF_COLS] + [x["ech_element_id"], x["_key"]])
        elif art == "begriffe_entfernt":
            c.execute("DELETE FROM begriff_label WHERE ech_element_id=?", [x["ech_element_id"]])
            c.execute("DELETE FROM begriff_vorschlag WHERE ech_element_id=?", [x["ech_element_id"]])
        elif art == "aehnlichkeit":
            c.execute("UPDATE form_similarity SET verdict=?, note=? WHERE form_a=? AND form_b=?",
                      [x["nachher"]["verdict"], x["nachher"]["note"], x["form_a"], x["form_b"]])
        elif art == "abgleich":
            c.execute("UPDATE dvsh_abgleich SET umgesetzt=? WHERE art=? AND ref_id=?", [x["nachher"], x["art"], x["ref_id"]])
        elif art == "basis":
            n = x["nachher"]
            c.execute("UPDATE data_field SET basis_typ=?, basis_begruendung=?, no_basis=? WHERE id=?",
                      [n["basis_typ"], n["basis_begruendung"], n["no_basis"], x["id"]])
            c.execute("INSERT OR REPLACE INTO panel_review(kind, item_id, urteil, grund) VALUES('basis',?,?,?)",
                      [x["id"], n["review"]["urteil"], n["review"]["grund"]])
    # esh_standard.n_felder stays as it is: a snapshot from the draft's creation (export_json counts live)


def main(beleg=BELEG, titel="Endprüfung D513"):
    trocken = "--trocken" in sys.argv
    b = json.load(open(beleg, encoding="utf-8"))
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
    anwenden(c, tun)
    c.commit()
    errs = validate(c)
    if dvsh_abdruck(c) != abdruck:
        errs.insert(0, "die DVSH-Tabellen (dvsh_service, dvsh_organisation) hätten sich geändert — nur das Dashboard darf sich ändern")
    c.close()
    if errs:
        os.remove(st); sys.exit("ABORT:\n  " + "\n  ".join(errs[:5]))
    from collections import Counter
    n = Counter(a for a, _ in tun)
    text = ", ".join(f"{k} {v}" for k, v in sorted(n.items())) or "nichts zu tun"
    if trocken or not tun:
        os.remove(st)
        print(("trocken: " if trocken else "") + text)
        return
    os.replace(st, DB_PATH)
    print(f"{titel} angewendet: " + text)


if __name__ == "__main__":
    main()
