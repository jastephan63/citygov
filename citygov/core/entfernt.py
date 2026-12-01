#!/usr/bin/env python3
"""Formulare and services a reviewed migration removed from the databank, read from
their evidence (quellen/korrekturen/entfernt_*.json).

Older evidence still names them: the DVSH comparison, the one-off migrations of earlier
days, the online check. Whoever replays such evidence skips what is listed here instead
of stopping on a row that is gone, and the intake of new files (ingest_new.py) never
takes a removed file in again. Removing a row is never silent: each entry carries the
reason, the evidence and, for an older edition, the Formular that holds the newer one.

    from citygov.core import entfernt
    entfernt.formulare()   # {form_id: entry}
    entfernt.services()    # {service_id: entry}   (rows dissolved with their Formular)
    entfernt.dateien()     # {sha256: entry}
    entfernt.felder()      # {data_field.id of a removed Formular}  (evidence from 2026-11-30 on)

A duplicate («duplikat») names the Formular that stays (behalten_als), an older edition the one with
the newer edition (neuere_ausgabe); a service carries its reason (grund, GRUENDE_SERVICE; files
before 2026-11-30 list only services left without a Formular: «ohne_formular»).
"""
import glob, json, os
from citygov.core.common import ROOT

MUSTER = os.path.join(ROOT, "quellen", "korrekturen", "entfernt_*.json")
GRUENDE = ("abgelaufen", "ausserkantonal", "aeltere_ausgabe", "nicht_mehr_angeboten", "duplikat", "vorlage_ohne_verfahren")
GRUENDE_SERVICE = ("ohne_formular", "kein_kantonales_verfahren")


def belege():
    """The evidence files, oldest first, each as (date, document)."""
    out = []
    for f in sorted(glob.glob(MUSTER)):
        datum = os.path.basename(f)[len("entfernt_"):-len(".json")]
        with open(f, encoding="utf-8") as fh:
            out.append((datum, json.load(fh)))
    return out


def formulare():
    return {e["form_id"]: dict(e, datum=d) for d, doc in belege() for e in doc.get("formulare", [])}


def services():
    return {e["service_id"]: dict(e, datum=d) for d, doc in belege() for e in doc.get("services", [])}


def felder():
    """The ids of the Datenfelder of removed Formulare, where the evidence lists them (from 2026-11-30):
    an older correction that names such a field by id is history, not a gate failure."""
    return {i for e in formulare().values() for i in e.get("felder", [])}


def dateien():
    return {e["sha256"]: e for e in formulare().values() if e.get("sha256")}
