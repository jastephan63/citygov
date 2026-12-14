"""The quote and basis gates of migrate_2026_12_13b.py (2026-12-14, after the adversarial review of the
legal-basis panel and the review of the gates): a footnote-glued number line counts only with a real Fedlex
footnote below it, only the Fedlex XML article counts for a federal law that has an XML file (a repealed or
missing article carries nothing), a U+2011 hyphen compares as «-», and «zu ermitteln» needs a governing law
that is not ingested, however the text names it. No file, no pypdf: the readers are replaced per test."""

import sqlite3
from unittest import mock

from tests import TestCase


def M():
    from citygov.load import migrate_2026_12_13b
    return migrate_2026_12_13b


class FussnoteArtikel(TestCase):
    def lauf(self, zeilen, no="Art. 285"):
        m = M()
        with mock.patch.object(m, "gesetzestext", return_value=zeilen):
            return m.fussnote_artikel("SR 210", no)

    def test_fedlex_fussnote_traegt_die_zeile(self):
        t = self.lauf(["Art. 284 Zuständigkeit", "1 Text.", "Art. 285363 1 Der Unterhaltsbeitrag soll den Bedürfnissen",
                       "des Kindes entsprechen.", "Art. 285a364 Familienzulagen", "1 Andere.",
                       "363 Fassung gemäss Ziff. I 1 des BG vom 20. März 2015, in Kraft seit 1. Jan. 2017",
                       "364 Eingefügt durch Ziff. I 1 des BG vom 20. März 2015"])
        self.assertTrue(t.startswith("Art. 285363 1 Der Unterhaltsbeitrag"))
        self.assertNotIn("Familienzulagen", t)      # ends at the next (glued) article line

    def test_absatz_mit_derselben_zahl_ist_keine_fussnote(self):
        # «12 Die Kantone …» is a paragraph, not a footnote: the glued line «Art. 28512» does not count
        self.assertIsNone(self.lauf(["Art. 28512 Irgendwas", "1 Text.", "12 Die Kantone regeln das Verfahren."]))

    def test_zwei_treffer_sind_keiner(self):
        self.assertIsNone(self.lauf(["Art. 2851 A", "Art. 2852 B", "1 Fassung gemäss X", "2 Fassung gemäss Y"]))

    def test_punktierte_nummer_beendet_den_artikel(self):
        t = self.lauf(["Art. 2853 Text des Artikels", "Art. 286.1 Folgeartikel", "3 Fassung gemäss BG"])
        self.assertEqual(t, "Art. 2853 Text des Artikels")


class Artikeltexte(TestCase):
    def lauf(self, pdf, fuss, xml, mit_xml_datei=True):
        import os, tempfile
        m = M()
        d = tempfile.mkdtemp()
        if mit_xml_datei:
            open(os.path.join(d, "210.xml"), "w").close()
        with mock.patch.object(m, "BUND_DIR", d), mock.patch.object(m, "artikeltext", return_value=pdf), \
                mock.patch.object(m, "fussnote_artikel", return_value=fuss), \
                mock.patch.object(m, "xml_artikel", return_value=xml):
            return m.artikeltexte("SR 210", "Art. 41")

    def test_nur_der_xml_artikel_zaehlt(self):
        # the plain PDF reader runs past «Art. 41a59» (glued footnote mark) into Art. 41a/41b: never counted
        xml = "Ausweise 1 Ausländerinnen und Ausländer erhalten einen Ausweis."
        pdf = "Art. 41 " + xml + " Art. 41a59 Sicherheit und Lesen des Datenchips"
        self.assertEqual(self.lauf(pdf, None, xml), [xml])

    def test_aufgehoben_oder_fehlend_traegt_nichts(self):
        # repealed in the XML (only <num> with «Aufgehoben») -> xml_artikel None -> no text, even if a PDF line exists
        self.assertEqual(self.lauf(None, "Art. 151212 2. Abschnitt: Pflanzengesundheit213", None), [])

    def test_ohne_xml_datei_die_pdf_texte(self):
        self.assertEqual(self.lauf("Art. 7 Text", None, None, mit_xml_datei=False), ["Art. 7 Text"])

    def test_geschuetzter_bindestrich(self):
        self.assertEqual(M().vgl("Lebens\u2011, Renten- und"), M().vgl("Lebens-, Renten- und"))


class GesetzFehlt(TestCase):
    def db(self):
        c = sqlite3.connect(":memory:")
        c.execute("CREATE TABLE law (id INTEGER PRIMARY KEY, title TEXT, short_title TEXT, jurisdiction_level TEXT, "
                  "sr_number TEXT, cantonal_ref TEXT, celex TEXT)")
        c.execute("INSERT INTO law VALUES (324, 'Schweizerisches Strafgesetzbuch', 'StGB', 'federal', '311.0', NULL, NULL)")
        c.execute("INSERT INTO law VALUES (7, 'Baugesetz', 'BauG', 'cantonal', NULL, 'SHR 700.100', NULL)")
        c.execute("INSERT INTO law VALUES (413, 'Übereinkommen vom 20. Juni 1956 über die Geltendmachung von "
                  "Unterhaltsansprüchen im Ausland', 'Übereinkommen', 'federal', '0.274.15', NULL, NULL)")
        c.execute("INSERT INTO law VALUES (430, 'Verordnung (EG) Nr. 1069/2009', NULL, 'eu', NULL, NULL, '32009R1069')")
        return c

    def test_eingelesenes_gesetz_ist_nie_zu_ermitteln(self):
        self.assertIn("law 324", M().gesetz_fehlt_pruefen(self.db(), "SR 311.0 Art. 79b"))
        self.assertIn("law 7", M().gesetz_fehlt_pruefen(self.db(), "SHR 700.100"))
        self.assertIn("law 324", M().gesetz_fehlt_pruefen(self.db(), "StGB"))
        # the forms the review of 2026-12-14 found passing: short title with an article, other number spellings,
        # the title without its abbreviation, a capital umlaut
        for t in ("StGB Art. 79b", "SR-Nr. 311.0", "SR311.0", "Schweizerisches Strafgesetzbuch (StGB)",
                  "CELEX:32009R1069", "übereinkommen vom 20. juni 1956 über die geltendmachung von unterhaltsansprüchen im ausland"):
            self.assertIsNotNone(M().gesetz_fehlt_pruefen(self.db(), t), t)

    def test_nicht_eingelesenes_gesetz(self):
        self.assertIsNone(M().gesetz_fehlt_pruefen(self.db(), "SR 642.11"))
        self.assertIsNone(M().gesetz_fehlt_pruefen(self.db(), "Gebührenreglement Wasser und Abwasser"))
        self.assertIsNone(M().gesetz_fehlt_pruefen(self.db(), "Verordnung über die Gebühren"))   # «Übereinkommen» ⊄

    def test_ohne_angabe(self):
        self.assertIn("gesetz_fehlt", M().gesetz_fehlt_pruefen(self.db(), ""))


class SchlussbestimmungenNichtImErlass(TestCase):
    """Fedlex numbers the final and transitional provisions (eId «disp_…»: ZGB Schlusstitel, the earlier
    wording it reproduces) from Art. 1 again; a repealed article of the act must stay empty, never take
    the text of a same-numbered provision there (review of 2026-12-14: ZGB Art. 180 read the pre-1988 text)."""
    XML = ('<akomaNtoso><act><body>'
           '<article eId="art_179"><num><b>Art. 179</b></num><paragraph><content><p>Geltender Text.</p></content></paragraph></article>'
           '<article eId="art_180"><num><b>Art. 180</b></num><authorialNote><p>Aufgehoben durch Ziff. I 1 des BG.</p></authorialNote></article>'
           '<article eId="art_181"><num><b>Art. 181</b></num><heading>Güterstand</heading><paragraph><content><p>Text.</p></content></paragraph></article>'
           '<article eId="disp_u1/art_9"><num><b>Art. 9</b><i>a</i></num><paragraph><content><p>Übergang.</p></content></paragraph></article>'
           '<article eId="disp_u2/art_180"><num><b>Art. 180</b></num><paragraph><content><p>Für Abschluss eines Ehevertrages …</p></content></paragraph></article>'
           '</body></act></akomaNtoso>')

    def datei(self):
        import os, tempfile
        d = tempfile.mkdtemp()
        p = os.path.join(d, "210.xml")
        open(p, "w", encoding="utf-8").write(self.XML)
        return p

    def test_xml_spans(self):
        from citygov.load.extract_quotes import xml_spans
        s = xml_spans(self.datei(), cap=None)
        self.assertNotIn("Art. 180", s)
        self.assertNotIn("Art. 9a", s)
        self.assertIn("Art. 181", s)

    def test_articles_xml(self):
        from citygov.load.ingest_fed import articles_xml
        nos = [a["no"] for a in articles_xml(self.datei())]
        self.assertEqual(nos, ["Art. 179", "Art. 181"])
