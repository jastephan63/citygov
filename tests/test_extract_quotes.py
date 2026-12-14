"""The article segmentation of extract_quotes.py (spans_aus_zeilen) on line sequences as pypdf
reads the official law PDFs (the cases of 2026-11-27: PolG Art. 24i–26, StG Art. 19/65,
SHR 850.111 § 69, GG Art. 82–88, LwG Art. 165f/165fbis, AHVG Art. 54). It needs no pypdf.

The page furniture (rumpf: running header, page number, footnotes) and the Fedlex XML are tested on the
case that showed the fault on 2026-12-14, KVG Art. 39, and on GesG Art. 38; their lines and the XML are
copied from the official files.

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


def seiten(*texte):
    """The spans of a law given page by page, each page as pypdf reads it."""
    from citygov.load.extract_quotes import rumpf, spans_aus_zeilen
    zeilen, note = [], 0
    for t in texte:
        z, note = rumpf(t.strip("\n").split("\n"), note)
        zeilen += z
    return spans_aus_zeilen(zeilen)


# SR 832.10 (Stand 1. Januar 2025), pages 21 and 22 of the Fedlex PDF, shortened by whole lines
KVG_21 = """
Krankenversicherung. BG
21 / 80
832.10
Art. 38115 Ärzte und Ärztinnen sowie weitere Leistungserbringer: Aufsicht
1 Jeder Kanton bezeichnet eine Behörde, die die Leistungserbringer nach Artikel  35
Absatz 2 Buchstaben a–g, m und n beaufsichtigt.
Art. 39 Spitäler und andere Einrichtungen
1 Anstalten oder deren Abteilungen, die der stationären Behandlung akuter Krankhei-
ten oder der stationären Durchführung von Massnahmen der medizinischen Rehabili-
tation dienen (Spitäler), sind zugelassen, wenn sie:
a. ausreichende ärztliche Betreuung gewährleisten;
b. über das erforderliche Fachpersonal verfügen;
c. über zweckentsprechende medizinische Einrichtungen verfügen und eine
zweckentsprechende pharmazeutische Versorgung gewährleisten;

112 Fassung gemäss Ziff. I des BG vom 17. März 2023 (Ausnahmen von der Pflicht einer
dreijährigen Tätigkeit), in Kraft vom 18. März 2023 bis zum 31. Dez. 2027
(AS 2023 134; BBl 2022 3125; 2023 343).
113  SR 816.1
114 Fassung gemäss Ziff. II des BG vom 15. März 2024 (Übergangsfinanzierung, Einwilli-
gung und Zugriff auf Abfragedienste), in Kraft seit 1. Okt. 2024 (AS 2024 458;
BBl 2023 2181).
115 Fassung gemäss Ziff. I des BG vom 19. Juni 2020 (Zulassung von Leistungserbringern),
in Kraft seit 1. Jan. 2022 (AS 2021 413; BBl 2018 3125).
"""
KVG_22 = """
Kranken- und Unfallversicherung
22 / 80
832.10
d. der von einem oder mehreren Kantonen gemeinsam aufgestellten Planung für
eine bedarfsgerechte Spi talversorgung entsprechen, wobei private Trä ger-
schaften angemessen in die Planung einzubeziehen sind;
e. auf der nach Leistungsaufträgen in Kategorien gegliederten Spitalliste des
Kantons aufgeführt sind;
f.116 sich einer zertifizierten Gemeinschaft oder Stammgemeinschaft nach Arti-
kel 11 Buchstabe a EPDG117 anschliessen.
1bis Der Kanton legt im Leistungsauftrag nach Absatz 1 Buchstabe e insbesondere die
zu erbringenden Ausbildungsleistungen im Bereich der praktischen Ausbildung von
Pflegefachpersonen fest. Er berücksichtigt dabei die Kriterien nach Artikel 3 des Bun-
desgesetzes vom 16.  Dezember 2022118 über die Förderung der Ausbildung im Be-
reich der Pflege und das Ausbildungskonzept nach Artikel 4 des genannten Geset-
zes.119
2 Die Kantone koordinieren ihre Planung.120


116 Eingefügt durch Art. 25 des BG vom 19. Juni 2015 über das elektronische Patientendos-
sier (AS 2017 2201; BBl 2013 5321). Fassung gemäss Ziff. II des BG vom 15. März 2024
(Übergangsfinanzierung, Einwilligung und Zugriff auf Abfragedienste), in Kraft seit
1. Okt. 2024 (AS 2024 458; BBl 2023 2181).
117  SR 816.1
118 SR 811.22
119 Eingefügt durch Anhang Ziff. 4 des BG vom 16. Dez. 2022 über die Förderung der Aus-
bildung im Bereich der Pflege, in Kraft vom 1. Juli 2024 bis zum 30. Juni 2032
(AS 2024 212; BBl 2022 1498).
120 Fassung gemäss Ziff. I des BG vom 21. Dez. 2007 (Spitalfinanzierung), in Kraft seit
1. Jan. 2009 (AS 2008 2049; BBl 2004 5551).
"""
# Art. 39 Abs. 1 and 1bis in the Fedlex XML of the same edition, without the <ref> tags of the footnotes
KVG_39_XML = (
        '<article eId="art_39"><num><b>Art. 39</b></num><heading>Spitäler und andere Einrichtungen</heading><paragrap'
        'h eId="art_39/para_1"><num>1</num><content><blockList><listIntroduction eId="art_39/para_1/listintro">\xa0Ansta'
        'lten oder deren Abteilungen, die der stationären Behandlung akuter Krankheiten oder der stationären Durchfüh'
        'rung von Massnahmen der medizinischen Rehabilitation dienen (Spitäler), sind zugelassen, wenn sie:</listIntr'
        'oduction><item eId="art_39/para_1/lbl_a"><num>a. </num><p>ausreichende ärztliche Betreuung gewährleisten;</p'
        '></item><item eId="art_39/para_1/lbl_b"><num>b. </num><p>über das erforderliche Fachpersonal verfügen;</p></'
        'item><item eId="art_39/para_1/lbl_c"><num>c. </num><p>über zweckentsprechende medizinische Einrichtungen ver'
        'fügen und eine zweckentsprechende pharmazeutische Versorgung gewährleisten;</p></item><item eId="art_39/para'
        '_1/lbl_d"><num>d. </num><p>der von einem oder mehreren Kantonen gemeinsam aufgestellten Planung für eine bed'
        'arfsgerechte Spitalversorgung entsprechen, wobei private Trägerschaften angemessen in die Planung einzubezie'
        'hen sind;</p></item><item eId="art_39/para_1/lbl_e"><num>e. </num><p>auf der nach Leistungsaufträgen in Kate'
        'gorien gegliederten Spitalliste des Kantons aufgeführt sind;</p></item><item eId="art_39/para_1/lbl_f"><num>'
        'f.<authorialNote><p> Eingefügt durch Art. 25 des BG vom 19. Juni 2015 über das elektronische Patientendossie'
        'r (AS <b>2017</b> 2201; BBl <b>2013</b> 5321). Fassung gemäss Ziff. II des BG vom 15. März 2024 (Übergangsfi'
        'nanzierung, Einwilligung und Zugriff auf Abfragedienste), in Kraft seit  1. Okt. 2024 (AS <b>2024</b> 458; B'
        'Bl <b>2023</b> 2181).</p></authorialNote> </num><p>sich einer zertifizierten Gemeinschaft oder Stammgemeinsc'
        'haft nach Artikel\xa011 Buchstabe\xa0a EPDG<authorialNote><p>  SR <b>816.1</b></p></authorialNote> anschliessen.</'
        'p></item></blockList></content></paragraph><paragraph eId="art_39/para_1_bis"><num>1bis</num><content><p><i>'
        '\xa0</i>Der Kanton legt im Leistungsauftrag nach Absatz 1 Buchstabe e insbesondere die zu erbringenden Ausbildu'
        'ngsleistungen im Bereich der praktischen Ausbildung von Pflegefachpersonen fest. Er berücksichtigt dabei die'
        ' Kriterien nach Artikel\xa03 des Bundesgesetzes vom 16.\xa0Dezember 2022<authorialNote><p> SR <b>811.22</b></p></a'
        'uthorialNote> über die Förderung der Ausbildung im Bereich der Pflege und das Ausbildungskonzept nach Artike'
        'l 4 des genannten Gesetzes.<authorialNote><p> Eingefügt durch Anhang Ziff. 4 des BG vom 16. Dez. 2022 über d'
        'ie Förderung der\xa0Ausbildung im\xa0Bereich der\xa0Pflege, in Kraft vom 1. Juli 2024 bis zum 30. Juni 2032  (AS <b>2'
        '024</b> 212; BBl <b>2022</b> 1498).</p></authorialNote></p></content></paragraph></article>')
# SHR 810.100, pages 13 and 14 of the cantonal PDF, shortened by whole lines
GESG_13 = """
Kanton Schaffhausen 810.100
Art.  36 Behandlungsanspruch
1 Jede Person hat unabhängig von ihrer wirtschaftlichen und sozialen Lage
im Rahmen des Leistungsangebots und der betrieblichen Möglichkeiten des
betreffenden Leistungsanbieters Anspruch:
a) auf jene Behandlung, die aufgrund des Gesundheitszustandes nach
Art.  38 Patienteninformation
1 Die behandelnde Ärztin oder der behandelnde Arzt informiert die betroffene
Person und bei einer fürsorgerischen Unterbringung auch die Vertrauens -
person über alle Umstände, die im Hinblick auf die in Aussicht genommenen
medizinischen  Massnahmen  wesentlich  sind,  insbesondere  über  deren
Gründe, Zweck, Art, Modalitäten, Risiken und Nebenwirkungen, über Folgen
des Unterlassens der Behandlung, über allfällige alternative Behandlungs -
möglichkeiten sowie über die finanziellen Konsequenzen. Bei urteilsunfähi -
gen Personen sind auch die vertretungsberechtigten Personen zu informie -
ren (Art. 377 ZGB4)).
4)SR 210.
13
"""
GESG_14 = """
810.100 Kanton Schaffhausen
2 Die Information kann ausnahmsweise eingeschränkt werden, wenn voraus-
zusehen ist, dass sie die Patientin oder den Patienten übermässig belastet
oder den Krankheitsverlauf ungünstig beeinflusst. Besteht die Patientin oder
der Patient hingegen auf einer umfassenden Information, ist diese zu ertei -
len.
3 Die Information darf ganz unterbleiben, wenn der Verzicht dokumentiert ist.
Art.  39 Zustimmung urteilsfähiger Personen
"""


def xml_datei(artikel, stand="2025-01-01"):
    import os, tempfile
    p = os.path.join(tempfile.mkdtemp(), "832.10.xml")
    with open(p, "w", encoding="utf-8") as fh:
        fh.write('<akomaNtoso><act><meta><FRBRdate date="%s" name="jolux:dateApplicability"/></meta>'
                 '<body>%s</body></act></akomaNtoso>' % (stand, artikel))
    return p


class Fussnoten(TestCase):
    NOTE = ("Fassung gemäss", "Eingefügt durch", "AS 20", "BBl", "SR 8", "Krankenversicherung. BG", "/ 80", "832.10")

    def test_kvg_39_aus_dem_xml(self):
        # the excerpt read «… Versorgung gewährleisten; 112 Fassung gemäss Ziff. I des BG …» and broke off
        # before Abs. 1bis, the paragraph the Formulare 74 and 602 rest on
        from citygov.load.extract_quotes import xml_spans
        t = xml_spans(xml_datei(KVG_39_XML))["Art. 39"]
        for n in self.NOTE:
            self.assertNotIn(n, t)
        self.assertIn("pharmazeutische Versorgung gewährleisten; d. der von einem oder mehreren Kantonen", t)
        self.assertIn("f. sich einer zertifizierten Gemeinschaft", t)        # the note mark of lit. f
        self.assertIn("Buchstabe a EPDG anschliessen. 1bis Der Kanton legt im Leistungsauftrag", t)
        self.assertTrue(t.endswith("nach Artikel 4 des genannten Gesetzes."))

    def test_kvg_39_aus_dem_pdf(self):
        t = seiten(KVG_21, KVG_22)["Art. 39"]
        for n in self.NOTE:
            self.assertNotIn(n, t)
        self.assertIn("pharmazeutische Versorgung gewährleisten; d. der von einem oder mehreren Kantonen", t)
        self.assertIn("1bis Der Kanton legt im Leistungsauftrag", t)
        self.assertIn("2 Die Kantone koordinieren ihre Planung.", t)

    def test_kantonale_fussnote_seitenzahl_und_kopfzeile(self):
        # was «… Personen zu informie - ren (Art. 377 ZGB4)). 4)SR 210. 13 2 Die Information …»
        sp = seiten(GESG_13, GESG_14)
        t = sp["Art. 38"]
        self.assertIn("(Art. 377 ZGB). 2 Die Information kann", t)
        self.assertNotIn("SR 210", t)
        self.assertTrue(t.endswith("wenn der Verzicht dokumentiert ist."))

    def test_gesetzestext_bleibt_stehen(self):
        from citygov.load.extract_quotes import rumpf
        # a paragraph or a list item after a blank line is no footnote: its number follows no note and
        # marks no word above
        z, note = rumpf(["Titel", "5 / 9", "832.10", "1 Der Bund regelt:", "", "2 Er beaufsichtigt den Vollzug."], 40)
        self.assertEqual((z[-1], note), ("2 Er beaufsichtigt den Vollzug.", 40))
        # cantonal: «7) zu mindestens …» (SHR 730.101) is a list item, «2)SR …» a footnote
        z, _ = rumpf(["730.101 Kanton Schaffhausen", "7) zu mindestens 50 Prozent", "gemäss Gesetz2) (Abs. 2)",
                      "2)SR 730.0.", "18"], 1)
        self.assertEqual(z, ["7) zu mindestens 50 Prozent", "gemäss Gesetz (Abs. 2)"])

    def test_wiederholte_zeile_bleibt(self):
        # until 2026-12-14 a line read for the fourth time counted as a page header and was dropped
        satz = "2 Der Regierungsrat regelt das Nähere."
        sp = spans("\n".join(f"Art. {n} Aufgabe {'abcdefg'[n]}\n1 Der Kanton sorgt für Teil {n}.\n{satz}" for n in range(1, 7)))
        self.assertEqual([n for n, t in sp.items() if not t.endswith(satz)], [])


class GanzerArtikel(TestCase):
    def test_kuerzung_am_absatzende_und_sichtbar(self):
        from citygov.load.extract_quotes import kappen
        t = "Titel " + " ".join(f"{n} Der Absatz {'x' * 80} endet hier." for n in range(1, 10))
        self.assertEqual(kappen(t), t)
        k = kappen(t, 400)
        self.assertLessEqual(len(k), 400)
        self.assertTrue(k.endswith("endet hier. […]"))
        self.assertTrue(t.startswith(k[:-4]))
        self.assertTrue(kappen("wort " * 100, 50).endswith("wort […]"))      # no paragraph: never mid-word

    def test_xml_einer_anderen_ausgabe_liefert_keinen_text(self):
        from unittest import mock
        from citygov.load import extract_quotes as Q
        pdf = xml_datei(KVG_39_XML)[:-4] + ".pdf"
        with mock.patch.object(Q, "segments", return_value={"Art. 39": "aus dem PDF"}):
            with mock.patch.object(Q, "pdf_stand", return_value="2025-01-01"):
                self.assertIn("1bis Der Kanton", Q.bund_spans(pdf)[0]["Art. 39"])
            with mock.patch.object(Q, "pdf_stand", return_value="2024-01-01"):
                self.assertEqual(Q.bund_spans(pdf), ({"Art. 39": "aus dem PDF"}, "XML vom 2025-01-01, PDF vom 2024-01-01"))

    def test_anhang_ist_kein_artikel_des_erlasses(self):
        from citygov.load.extract_quotes import xml_spans
        p = xml_datei(KVG_39_XML)
        with open(p, encoding="utf-8") as fh:
            x = fh.read()
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(x.replace("</act>", '<doc name="annex"><mainBody><article eId="annex_1/art_40"><num>Art. 40</num>'
                                         '<paragraph><content><p>Text des Anhangs.</p></content></paragraph></article></mainBody></doc></act>'))
        self.assertEqual(list(xml_spans(p)), ["Art. 39"])
