"""The gate on review reasons of scripts/migrate_2026_12_14c.py (and 14d): a reason cut at an
abbreviation («… § 11 Abs.») is refused (final review of decision D513, finding daten602#6)."""
import unittest
from citygov.load.migrate_2026_12_14c import grund_ok


class GrundGateTest(unittest.TestCase):
    def test_abgeschnitten(self):
        for t in ("§ 11 Abs. 1 VEG FAP verpflichtet die Einrichtungen nach Art.",
                  "Bericht nach § 11 Abs.", "Gesuch um Verzicht nach Art. 8 Abs. 3 lit.",
                  "Grundlage ist § 13 Ziff.", "Verwiesen wird auf §"):
            self.assertFalse(grund_ok(t), t)

    def test_ganze_saetze(self):
        self.assertTrue(grund_ok("Art. 9 EG FAP macht die Einrichtung selbst auskunftspflichtig."))
        self.assertTrue(grund_ok("Gesuch um Verzicht (Art. 8 Abs. 3 EG FAP)."))

    def test_laenge_und_wortwahl(self):
        self.assertFalse(grund_ok(""))
        self.assertFalse(grund_ok("x" * 381))
        self.assertFalse(grund_ok("Das Datum der Meldung ist Pflicht."))


if __name__ == "__main__":
    unittest.main()
