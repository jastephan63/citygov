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
"""
import glob, json, os
from citygov.core.common import ROOT

MUSTER = os.path.join(ROOT, "quellen", "korrekturen", "entfernt_*.json")
GRUENDE = ("abgelaufen", "ausserkantonal", "aeltere_ausgabe", "nicht_mehr_angeboten")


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


def dateien():
    return {e["sha256"]: e for e in formulare().values() if e.get("sha256")}
