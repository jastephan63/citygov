"""German labels for every enumerated value the databank stores — ONE place.

The dashboard (scripts/build_dashboard.py, via data_export.json -> DATA.labels),
the dossiers (scripts/export_dossiers.py) and the LLM export read the same
dicts, so a code such as beilage.halter = 'kanton_andere' can never print raw on
one surface and translated on another. A code that is missing here is a bug:
render_label() marks it visibly (⟨code⟩) instead of hiding it.

Keys mirror the DB vocabularies (schema.sql). Keep the wording Swiss-German
(ss, not ß) and consistent with the terms the UI introduces on the home page:
Service · Formular · Dienststelle · Datenfeld · Teilfeld · Datenpunkt.
"""

DFTYPE = {"text": "Text", "date": "Datumsangabe", "number": "Zahl", "money": "Betrag",
          "boolean": "Ja/Nein", "enum": "Auswahl", "multiselect": "Mehrfachauswahl",
          "composite": "Zusammengesetzt", "attachment": "Beilage", "signature": "Unterschrift"}

SENS = {"gesundheit": "Gesundheit", "religion_weltanschauung": "Religion/Weltanschauung",
        "politik": "Politische oder gewerkschaftliche Ansichten", "ethnie_herkunft": "Ethnische Herkunft",
        "genetik_biometrie": "Genetik/Biometrie", "strafen_verfahren": "Verfolgungen und Sanktionen",
        "sozialhilfe": "Massnahmen der sozialen Hilfe"}

OUTCOME = {"bewilligung": "Bewilligung", "verfuegung": "Verfügung", "bestaetigung": "Bestätigung/Ausweis",
           "registereintrag": "Registereintrag", "auszahlung": "Auszahlung",
           "kein_entscheid": "kein Entscheid (Meldung)", "unbekannt": "aus dem DVSH-Text nicht belegbar"}

RM = {"einsprache": "Einsprache", "rekurs": "Rekurs", "beschwerde": "Beschwerde",
      "verwaltungsgerichtsbeschwerde": "Verwaltungsgerichtsbeschwerde", "verweis": "Rechtsmittel nach Verweis"}

# form_outcome.rechtsmittel_status (export_json.py): why a form shows the remedy it shows
RM_STATUS = {"beurteilt_offen": "geprüft, aus dem zitierten Recht nicht bestimmbar",
             "nicht_beurteilt": "noch nicht geprüft",
             "default_allgemein": "allgemeine Regel des VRG — noch ohne Prüfvermerk",
             "entscheidart_offen": "Verfahrens-Ergebnis nicht belegt — Rechtsmittelfrage noch nicht erreicht"}

HALTER = {"privat": "nur bei der Person", "einwohnerregister": "Einwohnerregister",
          "handelsregister": "Handelsregister", "betreibungsregister": "Betreibungsregister",
          "strafregister": "Strafregister", "steuerverwaltung": "Steuerverwaltung", "grundbuch": "Grundbuch",
          "kanton_andere": "andere kantonale Stelle", "bund": "Bund", "unbekannt": "Halter unbekannt"}

OBLIG = {"zwingend": "zwingend", "bedingt": "bedingt", "fakultativ": "fakultativ", "unbekannt": "unbekannt"}

CHAN = {"online_formular": "Online-Formular", "pdf": "PDF-Einreichung", "schalter": "Schalter",
        "unbekannt": "Kanal unbekannt"}

SIG = {"handschriftlich": "handschriftlich", "keine": "keine", "sig_widget": "digitale Signatur vorgesehen",
       "unbekannt": "unbekannt"}

# dvsh_service.endpoint_typ — the channel the modeller records for a service
ENDPOINT = {"eformular": "eFormular (Online-Service)", "formular_pdf": "PDF-Formular", "email": "E-Mail",
            "telefon": "Telefon", "externer_link": "externer Link", "vor_ort": "vor Ort"}

DVSH_STATUS = {"uebergeben": "übergeben", "draft": "Entwurf"}

MODE = {"systematisch": "systematisch", "auf_anfrage": "auf Anfrage"}

# pflicht_uneinheitlich and standard_alt are named below, after TODO_CATS
DIV = {"pflicht": "Pflicht ↔ optional", "pflicht_uneinheitlich": "",
       "format": "Andere Form derselben Angabe", "codeliste": "Eigene Werte statt der offiziellen Codes",
       "element_offen": "Element im Standard offen", "standard_ohne_elemente": "Standard ohne Elementkatalog",
       "standard_entwurf": "Standard bei eCH in Arbeit", "standard_alt": "",
       "kein_standard": "Kein eCH-Standard",
       "ungeprueft": "Noch nicht geprüft"}
DIV_CLS = {k: "st-" + v for k, v in {"pflicht": "act", "pflicht_uneinheitlich": "dec", "format": "act", "codeliste": "act", "element_offen": "open", "standard_ohne_elemente": "ok", "standard_entwurf": "dec", "standard_alt": "open", "kein_standard": "dec", "ungeprueft": "open"}.items()}

CHECK = {"aktuell": "aktuell", "veraltet": "neuere Fassung online", "veraltet_verdacht": "evtl. veraltet",
         "nicht_auffindbar": "nicht mehr online", "nicht_gefunden": "online nicht gefunden"}

JUR = {"federal": "Bund", "cantonal": "Kanton", "communal": "Gemeinde", "interkantonal": "interkantonal", "eu": "EU"}

ASPECT = {"erhebung": "Erhebung", "bearbeitung": "Bearbeitung", "speicherung": "Speicherung",
          "aufbewahrung": "Aufbewahrung", "loeschung": "Löschung", "archivierung": "Archivierung",
          "bekanntgabe": "Bekanntgabe", "sicherheit": "Sicherheit", "betroffenenrechte": "Betroffenenrechte"}

SCOPE = {"allgemein": "allgemein", "besonders_schuetzenswert": "besonders schützenswert", "sektoral": "sektoral"}

KAT = {"privat": "Privatpersonen", "unternehmen": "Unternehmen"}

# retention_term.trigger_event / retention_decision.trigger_event: what starts the clock
TRIGGER = {"unbestimmt": "Beginn der Frist im Erlass nicht bestimmt",
           "abschluss_behandlung": "nach Abschluss der Behandlung",
           "letzte_bearbeitung": "nach der letzten Bearbeitung",
           "ablauf_mindestaufbewahrungsfrist": "nach Ablauf der Mindestaufbewahrungsfrist",
           "ablauf_vernichtungsfrist": "nach Ablauf der Vernichtungsfrist",
           "aufhebung_oder_anordnung": "nach Aufhebung oder Anordnung",
           "beendigung_datenbearbeitung": "nach Beendigung der Datenbearbeitung",
           "bezeichnung_archivwuerdig": "sobald als archivwürdig bezeichnet",
           "bezeichnung_nicht_archivwuerdig": "sobald als nicht archivwürdig bezeichnet",
           "ende_registraturperiode": "nach Ende der Registraturperiode",
           "loeschung_kantonales_system": "nach Löschung im kantonalen System",
           "meldung_edoeb": "ab der Meldung an den EDÖB",
           "nicht_mehr_benoetigt": "sobald nicht mehr benötigt",
           "nicht_mehr_erforderlich": "sobald nicht mehr erforderlich",
           "nicht_mehr_staendig_benoetigt": "sobald nicht mehr ständig benötigt",
           "nichtuebernahme_staatsarchiv": "nach Nichtübernahme durch das Staatsarchiv",
           "verlangen_betroffene_person": "auf Verlangen der betroffenen Person",
           "vernichtung_waffe": "nach Vernichtung der Waffe",
           "vertragsende": "nach Vertragsende",
           "wegfall_oeffentliches_interesse": "nach Wegfall des öffentlichen Interesses",
           "zustimmung_bundesarchiv": "nach Zustimmung des Bundesarchivs"}

DISPOSITION = {"vernichten": "vernichten", "anonymisieren": "anonymisieren",
               "anbieten_staatsarchiv": "dem Staatsarchiv anbieten", "loeschen_vermerken": "löschen und vermerken"}

MINMAX = {"min": "mindestens", "max": "höchstens", "exakt": "genau"}

BASIS_TYP = {"artikel": "Artikel belegt", "aufgabe": "aufgabennotwendig", "ohne": "ohne Grundlage",
             "offen": "Bedarf unklar"}

SUBJEKT = {"natuerliche_person": "natürliche Person", "organisation": "Organisation", "sache": "Sache",
           "behoerde": "Behörde", "gemischt": "gemischt"}

BEGRIFF_KLASSE = {"vorschlag": "Vorschlag", "variante": "angleichen", "rolle": "Rolle",
                  "pruefen": "prüfen (Feld aufteilen oder eCH-Zuordnung korrigieren)",
                  "aufteilen": "Feld aufteilen", "zuordnung": "eCH-Zuordnung korrigieren"}

ESH_STATUS = {"entwurf": "Entwurf"}

# law.jurisdiction_level as the LEVEL OF LAW a decision rests on (sentence form),
# next to JUR (the short «Bund/Kanton/Gemeinde» chip)
EBENE = {"federal": "Bundesrecht", "cantonal": "kantonales Recht", "communal": "kommunales Recht",
         "interkantonal": "interkantonales Recht", "eu": "EU-Recht"}

# the open points of a Formular: category -> (label, badge class, kind, meaning). The RULES that
# emit an item live in export_json.py (fm['handlungsbedarf']); this is only the wording. The label
# is the one name of a category on every surface: list, filter, Methode, CSV and dossiers.
# the kind of a category says who acts next (the tone, see TON below) — ONE dict
TON_OF_ART = {"bereinigung": "act", "entscheid": "dec", "recherche": "open"}
TODO_ART = {"recherche": "Recherche (Databank)", "entscheid": "Entscheid (Kanton)",
            "bereinigung": "Bereinigung (Dienststelle)"}
TODO_CATS = [
    ("ermitteln", "Rechtsgrundlage noch zu ermitteln", "b-unver", "recherche",
     "Für das Feld ist noch keine Rechtsgrundlage recherchiert — weder ein Artikel noch ein Befund "
     "«aufgabennotwendig». Eine Wissenslücke der Databank, keine Aussage über die Verwaltung."),
    ("offen", "Unklar, ob die Aufgabe die Angabe braucht", "b-unver", "entscheid",
     "Keine Norm nennt das Feld; ob die gesetzliche Aufgabe es zwingend braucht (KDSG Art. 4 Abs. 1 lit. b), "
     "konnte aus dem Formular allein nicht entschieden werden."),
    ("ohne", "Angaben ohne Grundlage", "b-over", "bereinigung",
     "Weder eine Norm noch die Aufgabe verlangt das Feld. Optionen: Feld streichen, oder die Zustimmung der "
     "Person einholen (KDSG Art. 4 Abs. 1 lit. c; bei ⛨-Feldern KDSG Art. 5 Abs. 1 lit. b) — ausdrücklich "
     "oder nach den Umständen unzweifelhaft vorausgesetzt; in der Praxis ausdrücklich einholen."),
    ("sensibel_art5", "Grundlage für besonders schützenswerte Angaben nicht benannt", "b-sens", "recherche",
     "Eine besonders schützenswerte Angabe ist als aufgabennotwendig beurteilt; für solche Daten reicht die "
     "Aufgabe allein nicht — es braucht ein formelles Gesetz, das die Aufgabe klar umschreibt (KDSG Art. 5 "
     "Abs. 1 lit. a), oder die Zustimmung der Person — ausdrücklich oder nach den Umständen unzweifelhaft "
     "vorausgesetzt (lit. b). Diese Grundlage ist noch nicht benannt."),
    ("zweck", "Zweck nicht erfasst", "b-unver", "recherche",
     "Der Bearbeitungszweck — Kernangabe jedes Verzeichnisses (Struktur nach KDSG Art. 17b Abs. 2) — ist für "
     "dieses Formular noch nicht festgehalten."),
    ("empf", "Empfänger nicht dokumentiert", "b-unver", "recherche",
     "Keine belegte Bekanntgabe erfasst. Entweder es gibt keine (dann ist genau das festzuhalten) oder sie ist "
     "noch nicht mit Artikel dokumentiert."),
    ("dsfa", "Datenschutz-Folgenabschätzung: Entscheid offen", "b-sens", "entscheid",
     "Das Formular verlangt mindestens drei besonders schützenswerte Datenfelder, oder mindestens die Hälfte "
     "seiner Datenfelder ist besonders schützenswert. Das ist ein berechneter Anhaltspunkt (vgl. KDSV § 6: "
     "Sammlung vieler besonders schützenswerter Personendaten). Ob eine Datenschutz-Folgenabschätzung nötig "
     "ist, ist noch nicht entschieden. Durchzuführen hat sie das verantwortliche öffentliche Organ "
     "(KDSG Art. 14b)."),
    ("ech", "eCH-Zuordnung offen", "b-unver", "recherche",
     "Das Feld ist noch nicht gegen den eCH-Katalog geprüft, oder es ist nur der Standard, nicht das konkrete "
     "XML-Element bestimmt (nur bei Standards, die einen Elementkatalog haben)."),
    ("echalt", "eCH-Standard nicht mehr in Kraft", "b-over", "recherche",
     "Der zugeordnete eCH-Standard ist aufgehoben, abgelöst oder sistiert — die Zuordnung ist durch den "
     "Nachfolger zu ersetzen."),
    ("veraltet", "Fassung des Formulars prüfen", "b-over", "bereinigung",
     "Die Online-Prüfung meldet eine neuere Fassung, einen Verdacht darauf, oder das Formular wird online "
     "nicht mehr angeboten."),
    ("pruefung_faellig", "Fassung wieder zu prüfen", "b-unver", "recherche",
     "Die letzte Prüfung der Online-Fassung liegt hinter der Wiedervorlage (oder hat nie stattgefunden); ob "
     "die Kopie in der Databank noch die aktuelle Fassung ist, ist unbekannt — kein Befund, eine Lücke."),
    ("dup", "Sehr ähnliches Formular vorhanden", "b-unver", "entscheid",
     "Ein anderes Formular verlangt einen sehr ähnlichen Feldsatz. Ob die beiden zusammengelegt werden "
     "sollen, ist nicht beurteilt."),
    ("keine-felder", "Angaben noch nicht erfasst", "b-unver", "recherche",
     "Für dieses Formular sind noch keine Datenfelder modelliert — alle anderen Prüfungen sind blind."),
    ("divergenz", "Anders verlangt als auf den übrigen Formularen", "b-over", "bereinigung",
     "Dieselbe Angabe wird auf diesem Formular anders verlangt als auf den übrigen. Pflicht statt optional "
     "oder eine andere Form: das Formular angleichen oder die abweichende Rechtsgrundlage dokumentieren. "
     "Eigene Werte statt der offiziellen Codes: beim Austausch auf die eCH-Codes abbilden — im Formular "
     "darf der Klartext stehen bleiben."),
    ("kein_standard", "Kein geltender eCH-Standard", "b-unver", "entscheid",
     "Für diese Angaben gibt es keinen eCH-Standard, oder er ist bei eCH erst in Arbeit. Der Kanton "
     "entscheidet, ob der kantonale Entwurf eSH gilt oder ob er bei eCH einen Standard beantragt."),
    ("divergenz_offen", "Mal Pflicht, mal optional", "b-unver", "entscheid",
     "Dieselbe Angabe ist über die Formulare hinweg mal Pflicht, mal optional, ohne erkennbare Praxis — hier "
     "ist nicht ein Formular die Ausnahme, sondern es fehlt eine kantonale Festlegung."),
    ("begriff", "Bezeichnung angleichen oder Feld aufteilen", "b-over", "bereinigung",
     "Das Feld benennt eine Angabe anders als der einheitliche Begriff (Seite «Bezeichnungen») oder bündelt mehrere "
     "Angaben, die der Standard trennt — im Formular umbenennen bzw. aufteilen."),
    ("zuordnung", "eCH-Zuordnung zu korrigieren", "b-unver", "recherche",
     "Die Bezeichnung meint eine andere Angabe als das eCH-Element, dem die Databank das Feld zugeordnet hat "
     "— ein Fehler der Databank, nicht des Formulars."),
    ("rechtsmittel", "Rechtsmittel nicht bestimmt", "b-unver", "recherche",
     "Das Verfahren endet mit einem anfechtbaren Entscheid, aber weder eine Spezialnorm noch die allgemeine "
     "VRG-Regel konnte belegt zugeordnet werden (z. B. Registerverfahren nach Bundesrecht)."),
    ("rechtsmittel_default", "Rechtsmittel noch nicht geprüft", "b-unver", "recherche",
     "Das Formular zeigt die allgemeine Regel des VRG als Rückfall, ohne dass ein Prüfvermerk bestätigt hat, "
     "dass kein Fachgesetz vorgeht. Die Aussage ist die beste belegte, aber noch nicht die geprüfte."),
    ("entscheid_art", "Ergebnis des Verfahrens nicht belegt", "b-unver", "recherche",
     "Was das Verfahren zurückgibt (Bewilligung, Verfügung, Eintrag …), liess sich aus dem DVSH-Ablauftext "
     "nicht belegen — bis das feststeht, ist auch die Rechtsmittelfrage nicht erreicht."),
]
# the badge class of a category follows its tone (who acts next), never a colour of its own
TODO_CATS = [(c[0], c[1], "st-" + TON_OF_ART[c[3]], c[3], c[4]) for c in TODO_CATS]
TODO_BY = {c[0]: c for c in TODO_CATS}
# two kinds of divergence are the same Angaben as a category of open points: they carry its name,
# so a dossier never names one thing twice
DIV["pflicht_uneinheitlich"] = TODO_BY["divergenz_offen"][1]
DIV["standard_alt"] = TODO_BY["echalt"][1]
# what n counts, per category (singular, plural)
EINHEIT = {
    "divergenz": ("Angabe", "Angaben"), "divergenz_offen": ("Angabe", "Angaben"),
    "kein_standard": ("Angabe", "Angaben"), "echalt": ("Angabe", "Angaben"),
    # a naming verdict sits on the atomic unit (a Teilfeld, or a Datenfeld without parts)
    "begriff": ("Angabe", "Angaben"), "zuordnung": ("Angabe", "Angaben"), "ech": ("Feld", "Felder"),
    "ermitteln": ("Feld", "Felder"), "offen": ("Feld", "Felder"), "ohne": ("Feld", "Felder"),
    "sensibel_art5": ("Feld", "Felder"), "dup": ("Formularpaar", "Formularpaare"),
}   # every other category counts Formulare


# ---- one status language -------------------------------------------------------
# The colour of every status says WHO has to act next. Four tones, used the same
# way on every page (CSS classes st-ok / st-act / st-dec / st-open):
TON = {
    "ok":   {"label": "geklärt", "farbe": "grün",
             "bedeutung": "Erledigt oder belegt — niemand muss etwas tun."},
    "act":  {"label": "Dienststelle handelt", "farbe": "rot",
             "bedeutung": "Der Punkt liegt bei der Dienststelle: angleichen, bereinigen oder begründen."},
    "dec":  {"label": "Kanton entscheidet", "farbe": "orange",
             "bedeutung": "Es braucht einen Entscheid des Kantons (Datenschutz, Standard, Fristen)."},
    "open": {"label": "Databank recherchiert", "farbe": "grau",
             "bedeutung": "Noch nicht recherchiert oder belegt — eine Hausaufgabe der Databank, kein Befund über die Verwaltung."},
}

# per domain: code -> tone. A code missing here is shown grey (not yet settled).
TON_MAP = {
    # is the databank right to hold a service / Formular the DVSH model lacks (dvsh_abgleich):
    # right = settled; wrong, partly or open = the databank corrects or decides about its own
    # inventory (grey) — not a decision of the canton
    "dvsh_korrekt": {"ja": "ok", "nein": "open", "teilweise": "open", "unklar": "open"},
    # the legal question of a data field
    "basis": {"artikel": "ok", "aufgabe": "ok", "art5_offen": "open", "ohne": "act",
              "offen": "dec", "zu_ermitteln": "open"},
    # verification level of a citation
    "verif": {"verified": "ok", "quelle_pdf": "ok", "unverifiziert": "open"},
    # remedy of a Verfahren (rechtsmittel_status; absent status + a rule = confirmed)
    "rechtsmittel": {"bestaetigt": "ok", "kein_entscheid": "ok", "default_allgemein": "open", "beurteilt_offen": "open",
                     "nicht_beurteilt": "open", "entscheidart_offen": "open"},
    # eCH mapping of a data point
    "ech": {"element": "ok", "zuordnung_falsch": "open", "standard_ohne_elemente": "ok", "element_offen": "open", "ungeprueft": "open",
            "kein_standard": "dec", "standard_entwurf": "dec", "standard_alt": "open"},
    # standard divergences
    "div": {"pflicht": "act", "format": "act", "codeliste": "act", "pflicht_uneinheitlich": "dec",
            "element_offen": "open", "standard_ohne_elemente": "ok", "standard_entwurf": "dec", "standard_alt": "open",
            "kein_standard": "dec", "ungeprueft": "open"},
    # one datum, one name
    "begriff": {"vorschlag": "ok", "rolle": "ok", "variante": "act", "aufteilen": "act",
                "zuordnung": "open", "vorbehalt": "dec"},
    # currency of the Formular
    "check": {"aktuell": "ok", "veraltet": "act", "veraltet_verdacht": "act", "nicht_auffindbar": "act",
              "nicht_gefunden": "act", "faellig": "open", "nie": "open"},
    # register (Verzeichnis) items and cantonal decisions
    "dsfa": {"entschieden": "ok", "indiziert": "dec", "nicht_indiziert": "ok"},
    "schutzstufe": {"festgelegt": "ok", "fehlt": "dec"},
    "dup": {"entschieden": "ok", "offen": "dec"},
    # a file DVSH or SHEP offers for a service (citygov/domain/quelldokumente.py): an
    # older edition in the source is the Dienststelle's to replace there
    "dok": {"erfasst": "ok", "gleicher_inhalt": "ok", "begleitdokument": "ok", "aeltere_ausgabe": "act",
            "offen": "open", "nicht_lesbar": "open", "ungeprueft": "open"},
    # a Formular on the live portal services.sh.ch: an older edition there is the
    # Dienststelle's to replace, a newer one the databank's to take over; «service_live»
    # and «nicht_live» are facts about the portal, not a task — they carry no tone
    "live": {"datei_live": "ok", "inhalt_live": "ok", "online_live": "ok", "neuere_live": "open", "aeltere_live": "act"},
    # a correction for the live portal: the Dienststelle acts
    "korrektur": {k: "act" for k in ("leer", "falsches_ziel", "ziel_nicht_erreichbar", "sitzungslink", "aeltere_ausgabe", "falsche_datei")},
    # an online form behind «Online erledigen»: matched to a Formular = geklärt; a paper version
    # found but not yet taken over, or none found = the databank's homework
    "online": {"databank_formular": "ok", "databank_dvsh_eformular": "ok", "pdf_kandidat": "open", "keins": "open"},
}

# the files DVSH and SHEP offer per service: state against the databank
DOK_STAND = {"erfasst": "als Formular erfasst", "gleicher_inhalt": "gleicher Inhalt wie ein erfasstes Formular",
             "aeltere_ausgabe": "ältere Ausgabe als das erfasste Formular",
             "begleitdokument": "Begleitdokument (kein Formular)", "offen": "Formular, noch nicht übernommen",
             "nicht_lesbar": "nicht lesbar", "ungeprueft": "noch nicht geprüft"}
DOK_ART = {"formular": "Formular", "merkblatt": "Merkblatt", "wegleitung": "Wegleitung", "liste": "Liste",
           "gesetz": "Rechtstext", "brief": "Schreiben", "uebersetzung": "Übersetzung", "anderes": "anderes Dokument"}
DOK_ROLLE = {"einreichung": "zum Einreichen", "begleitend": "begleitend"}
# a Formular on the live portal services.sh.ch (quelldokumente.live)
LIVE_STAND = {"datei_live": "live auf services.sh.ch", "inhalt_live": "live, gleicher Inhalt",
              "online_live": "live als Online-Formular",
              "neuere_live": "Portal: neuere Ausgabe", "aeltere_live": "Portal: ältere Ausgabe",
              "service_live": "nur der Service live", "nicht_live": "nicht auf services.sh.ch"}
LIVE_ERKL = {"datei_live": "Das Live-Portal bietet genau diese Datei an (gleicher Fingerabdruck).",
             "inhalt_live": "Das Live-Portal bietet eine andere Datei mit demselben Inhalt an (aus dem Inhalt beurteilt).",
             "online_live": "Die Schaltfläche «Online erledigen» des Live-Portals führt zu einem Online-Formular, das dieses Formular ist (aus Feldern und Schritten beurteilt, zweitgeprüft).",
             "neuere_live": "Das Live-Portal bietet eine neuere Ausgabe an, als die Databank hält — die Databank übernimmt sie.",
             "aeltere_live": "Die Databank hält die neuere Ausgabe; das Live-Portal bietet noch eine ältere an — die Dienststelle ersetzt sie dort (siehe «Was auf services.sh.ch zu korrigieren ist»).",
             "service_live": "Der Service hat eine Live-Seite, dieses Formular bietet sie aber nicht an (die Seite führt zum Beispiel «Online erledigen» oder eine andere Datei).",
             "nicht_live": "Der Service hat keine Seite auf dem Live-Portal services.sh.ch."}
# the targets of «Online erledigen» and the online forms behind them (load_online.py)
ONLINE_ZIEL = {"eformular": "Online-Formular", "eformular_beilagen": "Online-Formular nur für Beilagen",
               "fremdformular": "Formular eines anderen Anbieters", "anmeldung": "Anwendung mit Anmeldung",
               "rechner": "Rechner", "termin": "Terminbuchung", "portal": "Portal (Karte, Daten, Stellen)",
               "info": "Informationsseite ohne Formular", "defekt": "Ziel nicht erreichbar", "anderes": "anderes Ziel"}
ONLINE_ZUGANG = {"alle_seiten_sichtbar": "alle Seiten ohne Eingabe einsehbar",
                 "teilweise_sichtbar": "nur die ersten Seiten ohne Eingabe einsehbar",
                 "nur_beilagen": "verlangt nur Beilagen", "nur_einstieg": "nur die Einstiegsseite einsehbar"}
ONLINE_GEGEN = {"databank_formular": "als Formular erfasst", "databank_dvsh_eformular": "als eFormular erfasst",
                "pdf_kandidat": "Papierfassung offen", "keins": "keine Papierfassung"}
ONLINE_GEGEN_ERKL = {"databank_formular": "Ein Formular der Databank ist dieses Online-Formular (aus Feldern und Schritten beurteilt, zweitgeprüft).",
                     "databank_dvsh_eformular": "Die Databank hält dieses Online-Formular als eFormular, gebildet aus dem DVSH-Modell.",
                     "pdf_kandidat": "Eine Papierfassung wurde gefunden, ist aber noch nicht als Formular übernommen.",
                     "keins": "Weder in der Databank noch im DVSH-Modell noch auf den verlinkten Seiten oder bei der Suche im Netz fand sich eine Papierfassung; erfasst sind Name, Schritte und die ohne Eingabe sichtbaren Felder."}
# what is to be corrected on the live portal (portal_korrektur, load_online.py --korrekturen)
KORREKTUR_ART = {"leer": "Schaltfläche ohne Ziel", "falsches_ziel": "führt zum falschen Formular",
                 "ziel_nicht_erreichbar": "Ziel nicht erreichbar", "sitzungslink": "veralteter Sitzungslink",
                 "aeltere_ausgabe": "ältere Ausgabe angeboten", "falsche_datei": "Link liefert eine andere Datei"}
KORREKTUR_ELEMENT = {"schaltflaeche": "Schaltfläche", "link": "Link", "datei": "Datei"}
# what does not fit on a live page (quellenabgleich.portal.auffaelligkeiten)
LIVE_AUFF = {"link_kein_formular": "als Formular beschriftet, die verlinkte Datei ist keines",
             "ohne_aktion": "Seite ohne Schaltfläche — weder Formular noch Online-Zugang"}
# what a harvest changed: the column names of dvsh_service / shep_service
FELD_QUELLE = {"title": "Titel", "kurzbeschreibung": "Kurzbeschreibung", "beschreibung": "Beschreibung",
               "voraussetzungen": "Voraussetzungen", "unterlagen": "Unterlagen", "ablauf": "Ablauf",
               "bearbeitungsdauer": "Bearbeitungsdauer", "fristen": "Fristen", "gebuehren": "Gebühren",
               "recht_kantonal": "kantonale Rechtsgrundlagen", "recht_bund": "Bundesrecht",
               "externe_links": "Links", "submission_endpoint": "Einreichung", "documents": "Dokumente",
               "form_definitions": "eFormular", "vollzugsbehoerde": "Vollzugsbehörde", "email": "E-Mail",
               "phone": "Telefon", "address": "Adresse", "opening_hours": "Öffnungszeiten",
               "status": "Status", "online": "online", "endpoint_typ": "Kanal",
               "formular_url": "Formular-Link", "kontakt_einheit": "Kontakt (Stelle)",
               "kontakt_adresse": "Kontakt (Adresse)", "kontakt_email": "Kontakt (E-Mail)", "dokumente": "Dateien"}
AENDERUNG = {"neu": "neu", "entfernt": "entfernt", "geaendert": "geändert"}

# ---- priority: what comes first on the board ------------------------------------
# The data standard is the core of the databank, so it leads. These are GAPS —
# work still to do — not findings of a risk or a breach. Independent of the tone:
# a grey (research) item can still come first.
STUFEN = [
    (1, "Datenstandard", "Dieselbe Angabe soll überall gleich verlangt, gleich benannt und nach eCH-Standard "
        "ausgetauscht werden: Element, Form, Werteliste, Bezeichnung."),
    (2, "Rechtsgrundlage", "Für jedes Datenfeld soll feststehen, worauf es sich stützt — belegte Norm oder "
        "Aufgabe; wo das noch fehlt, ist es eine Lücke."),
    (3, "Zweck, Empfänger & Verfahren", "Was das Verzeichnis und die betroffene Person brauchen: Zweck, Empfänger, "
        "Rechtsmittel, Verfahrens-Ergebnis, DSFA-Entscheid."),
    (4, "Bestand & Aktualität", "Ist das Formular die geltende Fassung, gibt es Doppelungen, ist es vollständig erfasst?"),
]
STUFE_OF_CAT = {
    "divergenz": 1, "begriff": 1, "ech": 1, "zuordnung": 1, "echalt": 1, "divergenz_offen": 1, "kein_standard": 1,
    "ohne": 2, "offen": 2, "sensibel_art5": 2, "ermitteln": 2,
    "zweck": 3, "empf": 3, "rechtsmittel": 3, "rechtsmittel_default": 3, "entscheid_art": 3, "dsfa": 3,
    "dup": 4, "keine-felder": 4, "veraltet": 4, "pruefung_faellig": 4,
}
# the two marks of every service and Formular (owner decision 2026-11-26), independent of each other —
# quelldokumente.marken()
MARKE = {"dvsh": "DVSH", "live": "Live"}
# the negative wording differs: a Formular «not in DVSH» can sit under a DVSH service — it is its FILE
# the DVSH model does not offer
MARKE_NEIN = {"dvsh": "nicht im DVSH", "live": "nicht live",
              "dvsh_formular": "Datei nicht im DVSH", "live_formular": "nicht live"}
MARKE_ERKL = {"dvsh": "Service: im aktuellen DVSH-Abzug modelliert (amtliches Dienstleistungsmodell, nur lesend "
                      "übernommen).",
              "live": "Service: hat eine Seite auf dem Live-Portal services.sh.ch.",
              "dvsh_formular": "Formular: ein DVSH-Service bietet seine Datei an (dieselben Bytes oder eine andere "
                               "Ausgabe), oder seine Felder stammen aus einer DVSH-Formulardefinition. Ohne diese Marke "
                               "kann das Formular trotzdem unter einem DVSH-Service stehen — dann führt das DVSH-Modell "
                               "nur seine Datei nicht.",
              "live_formular": "Formular: das Live-Portal services.sh.ch bietet seine Datei, ihren Inhalt, eine andere "
                               "Ausgabe oder sein Online-Formular an."}
# why a service lacks the DVSH mark although the databank once linked it (marken.dvsh_weg)
MARKE_DVSH_WEG = {"unbelegt": "als DVSH-Service geführt, aber in keinem DVSH-Abzug seit dem ersten vom {erster} "
                              "enthalten — die Verknüpfung stammt aus der Zeit davor und ist heute nicht mehr belegt",
                  "geloescht": "im DVSH gelöscht (beim Abzug vom {datum} nicht mehr im Modell, im Papierkorb oder "
                               "entfernt) — der Service bleibt in der Databank"}
# the same in a few words, next to the ✗ of the mark
MARKE_DVSH_WEG_KURZ = {"unbelegt": "DVSH-Verknüpfung nicht mehr belegt", "geloescht": "im DVSH gelöscht"}
# where the Entscheid of a Verfahren was read (form_outcome.last_checked -> outcome.beleg_quelle in the export)
ENTSCHEID_BELEG = {"dvsh": "aus dem DVSH-Text abgeleitet", "portal": "aus der Seite auf services.sh.ch abgeleitet"}
ENTSCHEID_GEPRUEFT = {"dvsh": "DVSH-Text geprüft", "portal": "Seite auf services.sh.ch geprüft",
                      "dvsh_portal": "DVSH-Text und Seite auf services.sh.ch geprüft"}
MARKE_KOMBI = {"dvsh_live": "DVSH und Live", "nur_dvsh": "nur DVSH", "nur_live": "nur Live", "keins": "weder DVSH noch Live"}
# why the DVSH model lacks a service / Formular the databank holds (dvsh_abgleich, load_dvsh_abgleich.py)
DVSH_GRUND = {
    "dvsh_dienststelle_nicht_modelliert": "Das DVSH hat die Dienststelle nicht modelliert",
    "dvsh_dienststelle_teilweise": "Das DVSH hat die Dienststelle, aber diesen Service nicht modelliert",
    "dvsh_anders_geschnitten": "Das DVSH führt das Verfahren in einem anderen Service",
    "frueher_im_dvsh": "Früher im DVSH, dort gelöscht",
    "kein_eigener_service": "Kein eigener Service (Teil eines anderen Service oder kein Verfahren bei der kantonalen Verwaltung)",
    "intern": "Internes Verwaltungsverfahren, kein Angebot an die Öffentlichkeit",
    "service_nicht_im_dvsh": "Sein Service ist nicht im DVSH",
    "dvsh_andere_ausgabe": "Das DVSH verweist auf eine andere Ausgabe, die die Databank nicht als Ausgabe dieses Formulars erfasst hat",
    "dvsh_nennt_ohne_datei": "Das DVSH nennt oder verlinkt es, führt die Datei aber nicht selbst",
    "dvsh_kanal_ohne_datei": "Das DVSH modelliert nur einen Kanal (Online, E-Mail, vor Ort), nicht die Papierfassung",
    "zusatzformular": "Zusatzformular, das das DVSH-Modell nicht aufführt",
    "falscher_service": "Steht unter dem falschen Service",
    "kein_formular": "Nach dem Inhalt kein Formular",
    "duplikat": "Doppelt geführt (dasselbe Formular oder Verfahren)",
    "veraltet": "Nicht mehr die geltende Fassung",
    "sonstiges": "Anderer Grund",
}
# what the databank counts as a service / a Formular, and why it holds more than the DVSH model —
# shown on #abgleich («definition») and #methode; owner request 2026-11-26
DEFINITION = {
    "service": "Ein Service ist in der Databank ein Verfahren, das eine Person, eine Firma oder eine Institution bei "
               "der kantonalen Verwaltung auslöst und das ein Ergebnis hat — eine Bewilligung, eine Verfügung, einen "
               "Eintrag, eine Auszahlung, eine Bestätigung. Jeder Service, den das DVSH modelliert, steht in der "
               "Databank. Ein echtes Verfahren des Kantons, das das DVSH nicht modelliert (etwa der SVA Schaffhausen "
               "oder der Schaffhauser Polizei), steht ebenfalls darin, mit dem Hinweis «nicht im DVSH». Ein Formular "
               "allein macht keinen Service: Seit der strengen Prüfung vom 30.11.2026 steht ein Formular, das nur ein "
               "Blatt eines grösseren Verfahrens ist, bei diesem Verfahren, und was zu keinem Verfahren des Kantons "
               "gehört, steht in einer Sammlung, die nicht als Service zählt.",
    "formular": "Ein Formular ist in der Databank ein Dokument, das eine kantonale Stelle in einem ihrer Verfahren "
                "entgegennimmt und das dieses Verfahren verlangt — auf Papier, als ausfüllbares PDF oder Word-Dokument "
                "oder online — und das eine aktuelle Quelle anbietet: das DVSH-Modell, services.sh.ch oder eine Seite "
                "von sh.ch, svash.ch oder shpol.ch. Eine Datei, die das DVSH im Modell eines Services anbietet, verlinkt "
                "oder nennt, ist Formular dieses Services (Regel des Inhabers: «Im Zweifel wie das DVSH»). Was nicht zu "
                "einem Verfahren des Kantons gehört, steht in einer von drei Sammlungen: «Dokumente anderer Stellen» "
                "(das Verfahren gehört dem Bund, der EU, einer Gemeinde oder Privaten), «Ohne Verfahren: interne "
                "Blätter, Bestellungen und Umfragen» und «Vorlagen und Hilfsmittel zu einem Verfahren». Merkblätter, "
                "Wegleitungen und Rechner sind kein Formular. Von einem Formular gilt nur die neueste Ausgabe.",
    "dvsh": "Das DVSH-Modell ist enger. Es modelliert die Dienstleistungen, die der Kanton über sein Portal "
            "anbietet, und je Service meist die Datei, die eingereicht wird, und Begleitdokumente. Ganze Stellen "
            "fehlen: die SVA Schaffhausen und die Schaffhauser Polizei sind im DVSH als Organisation angelegt, aber "
            "ohne einen einzigen Service. Zusatzformulare, Vollmachten, Beilagen und die Papierfassung eines "
            "Online-Formulars führt das Modell oft nicht. Die Databank führt sie, weil auch sie Angaben erheben, "
            "die eine Rechtsgrundlage brauchen.",
}
# a Formular can sit under a DVSH service whose model does not cover its case — the Formular wording
DVSH_GRUND_FORMULAR = {"dvsh_dienststelle_teilweise": "Das DVSH hat die Dienststelle, aber das Verfahren dieses "
                                                      "Formulars nicht modelliert"}
DVSH_KORREKT = {"ja": "richtig so", "nein": "Fehler der Databank", "teilweise": "teilweise richtig",
                "unklar": "Entscheid nötig"}
DVSH_VORSCHLAG = {"behalten": "so behalten", "mit_dvsh_verknuepfen": "mit dem DVSH-Service verknüpfen",
                  "in_service_aufgehen": "in einem anderen Service aufgehen lassen",
                  "service_wechseln": "unter einen anderen Service stellen",
                  "kennzeichen_berichtigen": "DVSH-Kennzeichen berichtigen",
                  "als_ausgabe_erfassen": "als andere Ausgabe erfassen",
                  "kein_formular_erfassen": "als «kein Formular» erfassen",
                  "entscheid_noetig": "die Databank entscheidet"}
# why a reviewed migration removed a Formular or service (quellen/korrekturen/entfernt_*.json,
# citygov.core.entfernt.GRUENDE) — shown on #abgleich and where an old link points at it
ENTFERNT_GRUND = {"abgelaufen": "abgelaufen", "ausserkantonal": "ausserkantonal",
                  "aeltere_ausgabe": "ältere Ausgabe", "nicht_mehr_angeboten": "nicht mehr angeboten",
                  "duplikat": "Duplikat", "vorlage_ohne_verfahren": "Vorlage ohne eigenes Verfahren",
                  "ohne_formular": "ohne Formular und ohne DVSH-Modell",
                  "kein_kantonales_verfahren": "kein Verfahren des Kantons"}
# the strict review of 2026-11-30 (owner: «a stricter view of what formulare are modelled», «When in doubt, do
# what the DVSH does»): the verdict of the strict test per Formular, who owns the procedure of a document in
# «Dokumente anderer Stellen», and the categories that replace the collection «Formulare ohne Service»
STRENG_URTEIL = {"behalten": "gehört zu diesem Service", "service_wechseln": "gehört zu einem anderen Verfahren",
                 "beilage_erfassen": "Vorlage oder Hilfsmittel — das Verfahren verlangt den Inhalt, nicht dieses Blatt",
                 "kein_formular": "kein Verfahren mit Ergebnis", "nicht_kantonal": "Verfahren einer anderen Stelle",
                 "nicht_in_gebrauch": "nicht mehr angeboten", "entscheid_noetig": "Entscheid nötig"}
FREMDE_STELLE = {"bund": "Bund", "eu": "EU", "interkantonal": "interkantonale Stelle", "anderer_kanton": "anderer Kanton",
                 "gemeinde": "Gemeinde", "privat": "Private (Vereinbarung oder Bestellung zwischen Privaten)"}
EINORDNUNG_HINWEIS = {"kategorie": "Diese Sammlung ist kein Service. Strenge Prüfung vom 30.11.2026, beurteilt und zweitgeprüft.",
                      "dvsh_vorrang": "Die strenge Prüfung vom 30.11.2026 urteilte anders; das Formular bleibt bei diesem "
                                      "Service, weil das DVSH es dort anbietet, verlinkt oder nennt (Regel des Inhabers: «Im "
                                      "Zweifel wie das DVSH»)."}
# order of the categories inside a tier (first = shown first)
CAT_ORDER = ["divergenz", "begriff", "ech", "zuordnung", "echalt", "divergenz_offen", "kein_standard",
             "ohne", "offen", "sensibel_art5", "ermitteln",
             "zweck", "empf", "dsfa", "rechtsmittel", "rechtsmittel_default", "entscheid_art",
             "veraltet", "dup", "keine-felder", "pruefung_faellig"]
# a short imperative per category for the «top 5 actions» of a Dienststelle
AKTION = {
    "ohne": "Felder ohne Grundlage streichen oder die Zustimmung einholen",
    "offen": "Klären, ob die Aufgabe diese Felder wirklich braucht",
    "dsfa": "Über eine Datenschutz-Folgenabschätzung entscheiden",
    "ech": "Datenfelder dem passenden eCH-Element zuordnen lassen",
    "sensibel_art5": "Grundlage nach KDSG Art. 5 für besonders schützenswerte Daten benennen",
    "divergenz": "Abweichung vom Datenstandard angleichen oder ihre Rechtsgrundlage dokumentieren",
    # the same category when only value lists differ: nothing on the form has to change
    "divergenz_codeliste": "Werte beim Austausch auf die eCH-Codes abbilden",
    "divergenz_offen": "Kantonal festlegen, ob die Angabe Pflicht ist",
    "kein_standard": "Festlegen, ob der kantonale Entwurf eSH für diese Daten gilt",
    "begriff": "Bezeichnungen umstellen oder Felder aufteilen",
    "dup": "Entscheiden, ob ähnliche Formulare zusammengelegt werden",
    "veraltet": "Prüfen, welche Fassung des Formulars gilt, und ersetzen",
    # not a category of form.handlungsbedarf: the ISV decision for every field at once (#kanton)
    "schutzstufe": "Schutzbedarf nach den Schutzzielen von ISV Art. 5 festlegen und die Daten nach ISV Art. 6 "
                   "klassifizieren (Verfügbarkeit, Vertraulichkeit, Integrität, Nachvollziehbarkeit, "
                   "Beweistauglichkeit)",
}

# The contact of a Dienststelle or a service as the DVSH model stores it, written the
# same way on every surface — dashboard (kontaktHtml) and dossier (kontakt_html):
# «Kontakt (laut DVSH): Adresse · Tel. … · E-Mail …». The stored values are never
# rewritten; only the target of a tel: link is normalised. Both renderers read these
# words here (as_export -> DATA.labels.kontakt / LABELS.KONTAKT).
KONTAKT = {
    "label": "Kontakt (laut DVSH)",   # the label, written before the colon
    "tel": "Tel.",                    # before a telephone number
    "mail": "E-Mail",                 # before an e-mail address
    "leer": "nicht hinterlegt",       # a Dienststelle without a contact in the DVSH
}


def pl(n, singular, plural):
    """'1 Regel' / '2 Regeln' — never «1 Regeln»."""
    return f"{n} {singular if n == 1 else plural}"


def fmt_date(s):
    """ISO date (or datetime) -> dd.mm.yyyy for readers; anything else unchanged."""
    import re
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", str(s or ""))
    return f"{m[3]}.{m[2]}.{m[1]}" if m else (s or "")


def render_label(mapping, code, missing="⟨{code}⟩"):
    """A code without a label is shown as ⟨code⟩ — visible, never silently raw."""
    if code is None or code == "":
        return ""
    return mapping.get(code) or missing.format(code=code)


def as_export():
    """The dicts as one JSON-able object (data_export.json -> DATA.labels)."""
    return {"dftype": DFTYPE, "sens": SENS, "outcome": OUTCOME, "rm": RM, "rm_status": RM_STATUS,
            "halter": HALTER, "oblig": OBLIG, "chan": CHAN, "sig": SIG, "endpoint": ENDPOINT,
            "dvsh_status": DVSH_STATUS, "mode": MODE, "div": DIV, "div_cls": DIV_CLS, "check": CHECK,
            "jur": JUR, "aspect": ASPECT, "scope": SCOPE, "kat": KAT, "trigger": TRIGGER,
            "disposition": DISPOSITION, "minmax": MINMAX, "basis_typ": BASIS_TYP, "subjekt": SUBJEKT,
            "begriff_klasse": BEGRIFF_KLASSE, "esh_status": ESH_STATUS, "ebene": EBENE,
            "todo_art": TODO_ART, "ton": TON, "ton_of_art": TON_OF_ART, "ton_map": TON_MAP,
            "stufen": [list(x) for x in STUFEN], "stufe_of_cat": STUFE_OF_CAT, "cat_order": CAT_ORDER, "aktion": AKTION, "einheit": EINHEIT,
            "todo_cats": [list(c) for c in TODO_CATS], "kontakt": KONTAKT,
            "dok_stand": DOK_STAND, "dok_art": DOK_ART, "dok_rolle": DOK_ROLLE, "feld_quelle": FELD_QUELLE,
            "aenderung": AENDERUNG, "live_stand": LIVE_STAND, "live_erkl": LIVE_ERKL, "live_auff": LIVE_AUFF,
            "online_ziel": ONLINE_ZIEL, "online_zugang": ONLINE_ZUGANG, "online_gegen": ONLINE_GEGEN,
            "online_gegen_erkl": ONLINE_GEGEN_ERKL, "korrektur_art": KORREKTUR_ART,
            "korrektur_element": KORREKTUR_ELEMENT, "marke": MARKE, "marke_erkl": MARKE_ERKL, "marke_kombi": MARKE_KOMBI,
            "marke_nein": MARKE_NEIN, "marke_dvsh_weg": MARKE_DVSH_WEG,
            "dvsh_grund": DVSH_GRUND, "dvsh_korrekt": DVSH_KORREKT, "dvsh_vorschlag": DVSH_VORSCHLAG,
            "definition": DEFINITION, "marke_dvsh_weg_kurz": MARKE_DVSH_WEG_KURZ,
            "entscheid_beleg": ENTSCHEID_BELEG, "entscheid_geprueft": ENTSCHEID_GEPRUEFT,
            "dvsh_grund_formular": DVSH_GRUND_FORMULAR, "entfernt_grund": ENTFERNT_GRUND,
            "streng_urteil": STRENG_URTEIL, "fremde_stelle": FREMDE_STELLE, "einordnung_hinweis": EINORDNUNG_HINWEIS}
