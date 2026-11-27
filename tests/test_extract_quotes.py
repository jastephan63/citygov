"""The article segmentation of extract_quotes.py (spans_aus_zeilen) on line sequences as pypdf
reads the official law PDFs (the cases of 2026-11-27: PolG Art. 24i–26, StG Art. 19/65,
SHR 850.111 § 69, GG Art. 82–88, LwG Art. 165f/165fbis, AHVG Art. 54). It needs no pypdf.

deglue() reads a number in the order of the articles before it (the shortest prefix above the
last number), so every case starts with the short chain of articles a law has before it."""

from tests import TestCase


def spans(text):
    from citygov.load.extract_quotes import spans_aus_zeilen
    return spans_aus_zeilen(text.strip("\n").split("\n"))


class Artikelgrenzen(TestCase):
    def test_bereichsverweis_ist_kein_artikel(self):
        # before 2026-11-27 «Art. 269–279» became «Art. 26» (deglue 269 -> 26) and the real
        # Art. 26 was lost, because the first span of a number wins
        sp = spans("""
Art.  1 Zweck
1 Dieses Gesetz regelt die Aufgaben der Polizei.
Art.  2 Aufgaben
1 Die Polizei sorgt für Sicherheit.
Art.  24i * Technische Überwachung
1 Der Einsatz von technischen Überwachungsgeräten im Sinne von Art.  280
StPO  bedarf  der  Bewilligung  des  Zwangsmassnahmengerichts.  Die
Art. 269–279 sowie Art. 281 StPO gelten sinngemäss.
Art.  25 Waffengebrauch
1 Der Dienst der Polizei erfolgt in der Regel bewaffnet.
Art.  26 Ordnungs- und Sicherheitsdienst bei privaten Grossveranstal-
tungen
1 Werden durch private Grossveranstaltungen ausserordentliche Einsätze
der Polizei notwendig, können den Veranstaltern die dafür anfallenden
Kosten auferlegt werden.
Art.  27
* Private Sicherheitsdienstleistungen
""")
        self.assertEqual(list(sp), ["Art. 1", "Art. 2", "Art. 24i", "Art. 25", "Art. 26", "Art. 27"])
        self.assertTrue(sp["Art. 24i"].endswith("Art. 269–279 sowie Art. 281 StPO gelten sinngemäss."))
        self.assertTrue(sp["Art. 26"].startswith("Ordnungs- und Sicherheitsdienst bei privaten Grossveranstaltungen"))
        self.assertIn("den Veranstaltern die dafür anfallenden Kosten", sp["Art. 26"])

    def test_satzfortsetzung_ist_kein_artikel(self):
        sp = spans("""
Art.  1 Gegenstand
1 Der Kanton erhebt Steuern.
Art.  19 Grundsatz
3 Wird eine Liegenschaft aus dem Geschäftsvermögen übertragen, gilt
Art. 65 sinngemäss.
4 Die Gewinne aus der Veräusserung werden nur bis zur Höhe der Anlagekosten zugerechnet.
Art.  20 Unselbständige Erwerbstätigkeit
1 Steuerbar sind alle Einkünfte aus privatrechtlichem Arbeitsverhältnis.
""")
        self.assertEqual(list(sp), ["Art. 1", "Art. 19", "Art. 20"])
        self.assertIn("Art. 65 sinngemäss. 4 Die Gewinne", sp["Art. 19"])

    def test_gesetzeskuerzel_in_nummernfolge_ist_ueberschrift(self):
        sp = spans("""
§  1 Geltungsbereich
1 Diese Verordnung gilt für die Einrichtungen.
§  6 Zuständigkeit
1 Zuständig ist das Departement.
§  68 Vollzug
1 Das Departement vollzieht die Vereinbarung.
§  69 IVSE: Zuständigkeit Sozialamt
1 Das Sozialamt ist die Verbindungsstelle; die Verfügung wird unter Hinweis auf
Art. 292 StGB eröffnet.
""")
        self.assertEqual(list(sp), ["§ 1", "§ 6", "§ 68", "§ 69"])
        self.assertTrue(sp["§ 69"].startswith("IVSE: Zuständigkeit Sozialamt"))
        self.assertTrue(sp["§ 69"].endswith("Art. 292 StGB eröffnet."))

    def test_aufgehobener_bereich_beendet_den_artikel(self):
        sp = spans("""
Art.  1 Gemeinden
1 Die Gemeinden sind selbständig.
Art.  8 Aufgaben
1 Die Gemeinden erfüllen ihre Aufgaben.
Art.  82 Zeitpunkt der Festsetzung
1 Budget und Steuerfuss müssen vor Beginn des Rechnungsjahres festgesetzt werden.
Art. 83–85 * …
3.1.4 Finanzausgleich
Art. 86–87 * …
Art.  88 Einwohnerregister
1 Die Gemeinden führen ein Einwohnerregister.
""")
        self.assertEqual(list(sp), ["Art. 1", "Art. 8", "Art. 82", "Art. 88"])
        self.assertNotIn("Finanzausgleich", sp["Art. 82"])

    def test_getrenntes_lateinisches_suffix_beendet_den_artikel(self):
        sp = spans("""
Art. 1 Grundsatz
1 Der Bund sorgt für eine nachhaltige Produktion.
Art. 16 Massnahmen
1 Der Bund trifft Massnahmen.
Art. 165f Zentrales Informationssystem zu Nährstoffverschiebungen
1 Das BLW betreibt ein Informationssystem zur Erfassung von Nährstoffverschiebungen.
Art. 165f bis 238 Zentrales Informationssystem zur Verwendung von Pflanzenschutzmitteln
1 Der Bund betreibt ein zentrales Informationssystem.
""")
        self.assertEqual(list(sp), ["Art. 1", "Art. 16", "Art. 165f"])
        self.assertNotIn("Pflanzenschutzmitteln", sp["Art. 165f"])

    def test_randbuchstabe_vor_der_ueberschrift(self):
        sp = spans("""
Art.  5 Beiträge
1 Die Beiträge werden erhoben.
Art.  53 a. Verbandsausgleichskassen
1 Die Ausgleichskassen führen die Versicherung durch.
Art. 54 b. Errichtung von paritätischen Ausgleichskassen
1 Eine Ausgleichskasse kann errichtet werden.
""")
        self.assertEqual(list(sp), ["Art. 5", "Art. 53", "Art. 54"])
        self.assertTrue(sp["Art. 54"].startswith("b. Errichtung"))
