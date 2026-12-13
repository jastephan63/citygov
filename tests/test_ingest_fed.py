"""The Fedlex XML reader of ingest_fed.py (articles_xml) on Akoma-Ntoso shapes found on 2026-12-13:
annex articles after the body (FZA, SR 0.142.112.681), the Randtitel on the enclosing marginal
level (SchKG, NHG, VStrR …), «<b>Art.</b><b>76</b><i>a</i>» (ATSG), a renumbering stub inside a
marginal level, and the short title taken from a federal title."""

import os
import tempfile

from tests import TestCase

NS = ('xmlns="http://docs.oasis-open.org/legaldocml/ns/akn/3.0" '
      'xmlns:fedlex="http://www.fedlex.admin.ch/eli/fedlex/1.0"')
XML = f"""<?xml version="1.0" encoding="UTF-8"?>
<akomaNtoso {NS}><act><body>
<level eId="lvl_u1" fedlex:role="marginal"><num>A. </num><heading>Zweck<sup><authorialNote><p>Fassung gemäss AS 1996 214</p></authorialNote></sup></heading>
<article eId="art_1"><num><b>Art. 1</b></num><paragraph><content><p>Dieses Gesetz hat zum Zweck, die Natur zu schützen.</p></content></paragraph></article>
<level eId="lvl_u1/lvl_1" fedlex:role="marginal"><num>1. </num><heading>Pflichten <br/>von Bund</heading>
<article eId="art_2"><num><b>Art. 2</b></num><paragraph><content><p>Der Bund sorgt dafür.</p></content></paragraph></article>
<article eId="art_2a"><num><b>Art. 2</b><i>a</i></num><paragraph><content><p></p></content></paragraph></article>
</level></level>
<article eId="art_3"><num><b>Art. 3</b></num><heading>Eigene Überschrift</heading><paragraph><content><p>Text.</p></content></paragraph></article>
<article eId="art_76_a"><num><b>Art.</b><b>76</b><i>a</i></num><heading>Bearbeitung</heading><paragraph><content><p>Text.</p></content></paragraph></article>
</body></act>
<doc name="annex"><mainBody><article eId="annex_I/art_26"><num><b>Art. 26</b></num><heading>Allgemeines</heading><paragraph><content><p>Text.</p></content></paragraph></article></mainBody></doc>
</akomaNtoso>"""


class ArtikelXml(TestCase):
    @classmethod
    def setUpClass(cls):
        from citygov.load.ingest_fed import articles_xml
        fd, cls.pfad = tempfile.mkstemp(suffix=".xml")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(XML)
        cls.arts = {a["no"]: a["heading"] for a in articles_xml(cls.pfad)}

    @classmethod
    def tearDownClass(cls):
        os.remove(cls.pfad)

    def test_randtitel_der_ebene(self):
        self.assertEqual(self.arts.get("Art. 1"), "Zweck")              # footnote of the heading dropped
        self.assertEqual(self.arts.get("Art. 2"), "Pflichten von Bund")  # innermost level, <br/> as a space

    def test_eigene_ueberschrift_geht_vor(self):
        self.assertEqual(self.arts.get("Art. 3"), "Eigene Überschrift")

    def test_nummer_mit_leerschlag(self):
        self.assertIn("Art. 76a", self.arts)
        self.assertNotIn("Art.76a", self.arts)

    def test_anhang_ist_kein_artikel(self):
        self.assertNotIn("Art. 26", self.arts)

    def test_stub_in_randtitel_ebene_kein_artikel(self):
        self.assertNotIn("Art. 2a", self.arts)


class KurzAusTitel(TestCase):
    def test_abkuerzung_in_klammer(self):
        from citygov.load.ingest_fed import kurz_aus_titel
        self.assertEqual(kurz_aus_titel("Verordnung 3 zum Arbeitsgesetz (Gesundheitsschutz, ArGV 3)"), "ArGV 3")
        self.assertEqual(kurz_aus_titel("Verordnung über die Bewilligungen im Arzneimittelbereich "
                                        "(Arzneimittel-Bewilligungsverordnung; AMBV)"), "AMBV")

    def test_keine_abkuerzung(self):
        from citygov.load.ingest_fed import kurz_aus_titel
        self.assertIsNone(kurz_aus_titel("Bundesgesetz über den Natur- und Heimatschutz"))
        self.assertIsNone(kurz_aus_titel("Verordnung über die Anerkennung von Zustellplattformen (mit Anhang)"))
