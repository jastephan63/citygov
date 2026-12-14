#!/usr/bin/env python3
"""Formular 74 after its re-read of 2026-12-14 (decision D513, final review).

The final review of D513 had Formular 74 (edition for hospitals and nursing homes of the
«Berichtsformular Ausbildungsoffensive») read afresh from both of its workbooks
(quellen/dokumente/panel_2026-12-14/formular_74/: fields, then eCH, legal basis, Verfahren, parties
and remedy, each with a first judgement and a sceptical second review). The loaders wrote those
layers; this migration applies what they leave out, with the kinds and gates of
scripts/migrate_2026_12_14c.py, from quellen/korrekturen/d513_formular74_2026-12-14.json:

  basis   basis_typ «artikel» for the cited fields (load_field_legal.py writes citations only), with
          the second opinion on the new basis — as scripts/migrate_2026_12_14b.py did for 602
  esh     the eSH draft element the same Angabe carries on 602, only on units without an eCH standard —
          empty in this file: propagate_ech_names.py copied 602's element together with its eCH verdict
          when 74 was reloaded, and the eCH second review confirmed each of those rows
  definitionen  one data_field.definition, reworded as on 602 (re-check of the same day, F3)
  aehnlichkeit  the verdict on the pair 74/602 of the Duplikat-Radar: two editions, no duplicate (D513)

Every item is in its «vorher» or already in its «nachher» state, else nothing is written; the DVSH
harvest tables hash the same before and after. Staging -> validate -> swap; idempotent.

    python3 scripts/migrate_2026_12_14d.py [--trocken]
"""
import os
from citygov.core.common import ROOT
from citygov.load import migrate_2026_12_14c as m

BELEG = os.path.join(ROOT, "quellen", "korrekturen", "d513_formular74_2026-12-14.json")

if __name__ == "__main__":
    m.main(BELEG, "Formular 74 nach der Neuerfassung")
