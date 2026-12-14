#!/usr/bin/env python3
"""Apply the adversarial verification verdicts for the NEWEST Formulare only
(fields AND subfields), proof-gated.

Like the assignment itself, a verdict is keyed by the NORMALISED field name
(and, for subfields, by the (parent, subfield) pair) — the panel judged one
representative per name, so the verdict applies to every field of that name.
What this loader adds over load_ech_verdicts.py is the SCOPE: it touches only
forms with id >= FROM_FORM, because the fresh assignments share names with
older, already verified forms and a second opinion on a new form must not
silently re-judge those. It also handles subfield verdicts, which the original
loader does not know.

Known limit, stated rather than hidden: two fields that share a name but mean
different things WITHIN the new forms get the same verdict. That is inherent
to name-keyed assignment (same as the original corpus); to judge per field the
panel input would have to carry data_field ids. Rows whose verdict was only
copied from a same-named field are marked `ech_herkunft='propagiert'` by
propagate_ech_names.py, and this loader upgrades them to 'zweitgeprüft' when a
verdict actually covered them.

  korrekt        -> leave the assignment as is; a row only copied by name
                    ('propagiert …') is marked 'zweitgeprüft' (it was looked at)
  besser         -> re-point to (standard, element); gate: the pair must exist
                    in the catalogue, the standard must not be Aufgehoben
  kein_standard  -> drop the assignment, mark 'kein_standard'

Idempotent. Staging -> validate -> swap.

    python3 scripts/load_ech_verdicts_new.py <dir-with-out_*.json> [--from=468]
    python3 scripts/load_ech_verdicts_new.py <dir> --nur-offene=44,164   # only never-judged or name-copied rows of these
    python3 scripts/load_ech_verdicts_new.py <dir> --nur=497   # every row of these Formulare, judged ones too:
                                                                # reviewed corrections of existing assignments
"""
import glob, json, os, re, shutil, sys
from citygov.core.common import DB_PATH, connect, norm_ascii as norm
from citygov.checks.validate_db import validate



def std_code(s):
    m = re.search(r"(\d{1,4})", s or "")
    return f"eCH-{int(m.group(1)):04d}" if m else None


def main():
    src = [a for a in sys.argv[1:] if not a.startswith("-")][0]
    from_form = int(next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--from=")), "468"))
    st = DB_PATH + ".staging"
    if os.path.exists(st):
        os.remove(st)
    shutil.copy2(DB_PATH, st)
    c = connect(st)
    # ech_herkunft (schema.sql) is written by propagate_ech_names.py; an older
    # database where that loader never ran lacks the column
    for tbl in ("data_field", "data_subfield"):
        if "ech_herkunft" not in {r[1] for r in c.execute(f"PRAGMA table_info({tbl})")}:
            c.execute(f"ALTER TABLE {tbl} ADD COLUMN ech_herkunft TEXT")
    cat = {}
    for r in c.execute("SELECT id, standard, name FROM ech_element"):
        cat.setdefault((r["standard"], r["name"]), r["id"])
        cat.setdefault((r["standard"], r["name"].lower()), r["id"])
    with_xsd = {r["code"] for r in c.execute("SELECT code FROM ech_standard WHERE n_elements>0")}
    known = {r["code"]: r["status"] for r in c.execute("SELECT code, status FROM ech_standard")}

    def resolve(u):
        """('element', id) | ('standard', code) | None(rejected)"""
        s, e = std_code(u.get("standard")), (u.get("element") or "").strip()
        if s not in known or known[s] in ("Aufgehoben", "Abgelöst"):
            return None
        eid = (cat.get((s, e)) or cat.get((s, e.lower()))) if e else None
        if eid:
            return ("element", eid)
        if e and s in with_xsd:
            return None
        return ("standard", s)

    fld, sub = {}, {}
    kfld, ksub = set(), set()          # confirmed «korrekt»: the assignment stays
    ok = rejected = 0
    for jf in sorted(glob.glob(os.path.join(src, "out_*.json"))):
        d = json.load(open(jf, encoding="utf-8"))
        for u in (d.get("urteile", []) if isinstance(d, dict) else d):
            if not isinstance(u, dict):
                continue
            v = (u.get("urteil") or "").strip()
            if v == "korrekt":
                ok += 1
                if u.get("art") == "teilfeld":
                    ksub.add((norm(u.get("elternfeld")), norm(u.get("teilfeld"))))
                else:
                    kfld.add(norm(u.get("feld")))
                continue
            if v == "kein_standard":
                val = ("none", None)
            elif v == "besser":
                val = resolve(u)
                if val is None:
                    rejected += 1; continue
            else:
                rejected += 1; continue
            if u.get("art") == "teilfeld":
                sub[(norm(u.get("elternfeld")), norm(u.get("teilfeld")))] = val
            else:
                fld[norm(u.get("feld"))] = val

    def apply(table, rid, val):
        # a reviewed row is no longer 'propagiert' - it was looked at
        c.execute(f"UPDATE {table} SET ech_herkunft='zweitgeprüft' WHERE id=? AND ech_herkunft IS NOT NULL", [rid])
        # convention 7: eSH never shadows eCH — clear the draft code whenever a
        # real standard is assigned, keep it only for 'kein_standard'
        if val[0] == "element":
            c.execute(f"UPDATE {table} SET ech_element_id=?, ech_standard_code=NULL, ech_status='assigned', "
                      f"esh_code=NULL, esh_element=NULL WHERE id=?", [val[1], rid])
        elif val[0] == "standard":
            c.execute(f"UPDATE {table} SET ech_element_id=NULL, ech_standard_code=?, ech_status='standard_only', "
                      f"esh_code=NULL, esh_element=NULL WHERE id=?", [val[1], rid])
        else:
            c.execute(f"UPDATE {table} SET ech_element_id=NULL, ech_standard_code=NULL, ech_status='kein_standard' WHERE id=?", [rid])

    # --nur-offene=<ids>: rows of these Formulare that were never judged or only copied by
    # name (a ported edition's new Angaben) — every judged row stays as it is
    nur = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--nur-offene=")), None)
    # --nur=<ids>: every row of these Formulare, including judged ones — for a reviewed decision
    # that corrects an existing assignment (the input holds only those decisions)
    nur_alle = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--nur=")), None)
    if nur_alle:
        ids = ",".join(str(int(x)) for x in nur_alle.split(",") if x.strip())
        f_where, s_where, f_args, s_args = f"form_id IN ({ids})", f"d.form_id IN ({ids})", [], []
    elif nur:
        ids = ",".join(str(int(x)) for x in nur.split(",") if x.strip())
        f_where = f"form_id IN ({ids}) AND (ech_status IS NULL OR ech_herkunft LIKE 'propagiert%')"
        s_where = (f"d.form_id IN ({ids}) AND (s.ech_status IS NULL OR s.ech_herkunft LIKE 'propagiert%')")
        f_args = s_args = []
    else:
        f_where, s_where, f_args, s_args = "form_id>=?", "d.form_id>=?", [from_form], [from_form]
    def bestaetigt(table, rid):
        # a confirmed row copied by name was looked at: no longer only 'propagiert'
        c.execute(f"UPDATE {table} SET ech_herkunft='zweitgeprüft' WHERE id=? AND ech_herkunft LIKE 'propagiert%'", [rid])

    nf = ns = 0
    for r in c.execute(f"SELECT id, name FROM data_field WHERE {f_where}", f_args).fetchall():
        v = fld.get(norm(r["name"]))
        if v:
            apply("data_field", r["id"], v); nf += 1
        elif norm(r["name"]) in kfld:
            bestaetigt("data_field", r["id"])
    for r in c.execute("SELECT s.id, d.name p, s.name n FROM data_subfield s JOIN data_field d ON d.id=s.data_field_id "
                       f"WHERE {s_where}", s_args).fetchall():
        v = sub.get((norm(r["p"]), norm(r["n"])))
        if v:
            apply("data_subfield", r["id"], v); ns += 1
        elif (norm(r["p"]), norm(r["n"])) in ksub:
            bestaetigt("data_subfield", r["id"])
    c.commit()
    errs = validate(c)
    c.close()
    if errs:
        os.remove(st); print("ABORT:", *errs[:3], sep="\n  "); sys.exit(1)
    os.replace(st, DB_PATH)
    scope = (f"alle Zeilen der Formulare {nur_alle}" if nur_alle else
             f"offene Zeilen der Formulare {nur}" if nur else f"Formulare ab #{from_form}")
    print(f"Urteile ({scope}): {ok} korrekt, {len(fld)} Feldnamen und {len(sub)} Teilfeld-Paare "
          f"geändert -> {nf} Felder, {ns} Teilfelder; {rejected} REJECTED")


if __name__ == "__main__":
    main()
