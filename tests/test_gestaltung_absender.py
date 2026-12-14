"""The sender mark of form_gestaltung is measured against the office the databank names.

scan_gestaltung.py once read only service.dienststelle: a Formular in a category without a service has
none there, its office is form.publisher_dienststelle (export_json's rule). A re-measurement on
2026-12-14 therefore turned 32 measured senders into «Die Databank kennt … keine Dienststelle»."""
import json

from tests import TestCase, lesen

from citygov.load import scan_gestaltung


class Absender(TestCase):
    def test_jede_messung_kennt_die_dienststelle_der_databank(self):
        conn = lesen()
        self.addCleanup(conn.close)
        falsch = []
        for r in conn.execute("SELECT g.form_id, g.profil, COALESCE(s.dienststelle, f.publisher_dienststelle) AS amt "
                              "FROM form_gestaltung g JOIN form f ON f.id = g.form_id LEFT JOIN service s ON s.id = f.service_id"):
            a = ((json.loads(r["profil"] or "{}").get("elemente") or {}).get("absender")) or {}
            # kanton is NULL too when the page has no readable text: then nothing was asked
            if r["amt"] and a.get("kanton") is not None and a.get("dienststelle") is None:
                falsch.append(r["form_id"])
        self.assertEqual(falsch, [], "neu messen: scripts/scan_gestaltung.py --only …")

    def test_der_messlauf_fragt_nach_der_herausgebenden_dienststelle(self):
        conn = lesen()
        self.addCleanup(conn.close)
        amt = {r["id"]: r["dienststelle"] for r in scan_gestaltung.formulare(conn)}
        ohne = [r["id"] for r in conn.execute("SELECT id FROM form WHERE source_file IS NOT NULL AND source_file != '' "
                                              "AND publisher_dienststelle IS NOT NULL") if not amt.get(r["id"])]
        self.assertEqual(ohne, [])
