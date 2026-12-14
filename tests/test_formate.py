"""The prose format mapper of init_register (format hint -> format_code)."""
import unittest
from citygov.load.init_register import prose_trifft


class ProseMapTest(unittest.TestCase):
    def test_chf_nur_als_wort(self):
        # Formular 602 (2026-12-14): «Fachfrau/Fachmann» is no amount in francs
        self.assertFalse(prose_trifft("chf", "3 zeilen (fachfrau/fachmann betreuung efz)"))
        self.assertTrue(prose_trifft("chf", "betrag in chf"))
        self.assertTrue(prose_trifft("chf", "chf"))
        self.assertTrue(prose_trifft("chf", "fr./chf, ohne rappen"))

    def test_andere_schluessel_unveraendert(self):
        self.assertTrue(prose_trifft("telefon", "telefonnummer"))
        self.assertTrue(prose_trifft("anzahl", "gesamtanzahl"))


if __name__ == "__main__":
    unittest.main()
