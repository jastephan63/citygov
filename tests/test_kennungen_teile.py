"""Rename evidence of a Teilfeld identifier (citygov/core/kennungen.py, step 2 of _abgleichen).

Found on the re-read of Formular 74 (2026-12-14): two parts of one Datenfeld carried the same eCH
element (organisationName for the receiving and the giving institution); a part was inserted before
them, and «same position + same element» moved the identifier of the receiving institution onto the
giving one. A shared element is no evidence once positions can have shifted, and an equal number of
parts does not show that they stood still (one dropped, another inserted); a listed identifier
(quellen/kennung_trennungen.json) never follows a rename. Also: a reason of
quellen/kennung_abloesungen.json is a whole sentence, and a corrected one is taken over."""
import sqlite3
import unittest
from collections import defaultdict

from citygov.core import kennungen as K

P = "sh:formular:test:feld:1"


def el(name):
    return K._pruefsumme(name)


def db(alte):
    c = sqlite3.connect(":memory:")
    c.executescript(K.DDL)
    for nr, (zid, pos, element, schluessel) in enumerate(alte, 1):
        c.execute("INSERT INTO kennung(kennung, art, ziel_tabelle, ziel_id, schluessel, merkmal, seit) "
                  "VALUES(?, 'teilfeld', 'data_subfield', ?, ?, ?, '2026-01-01')",
                  [f"{P}:teil:{nr}", zid, schluessel, f"{pos}|{element}"])
    return c


def obj(zid, pos, element, schluessel):
    return dict(ziel_id=zid, eltern=P, schluessel=schluessel, merkmal=f"{pos}|{element}", segment=None, sort=(pos, zid))


def lauf(c, objs, gesperrt=frozenset()):
    stat = defaultdict(int)
    karte = K._abgleichen(c, "teilfeld", objs, "2026-12-14", stat, gesperrt)
    status = dict(c.execute("SELECT kennung, status FROM kennung"))
    return karte, status, stat


class TeilfeldUmbenennung(unittest.TestCase):
    def test_geteiltes_element_bei_verschobenen_stellen_ist_kein_beleg(self):
        org, wochen = el("organisationName"), el("trainingWeeks")
        c = db([(11, 1, org, "abnehmende einrichtung"), (12, 2, org, "erbringende einrichtung")])
        karte, status, stat = lauf(c, [obj(21, 1, wochen, "anzahl wochen"),
                                       obj(22, 2, org, "name der abnehmenden einrichtung"),
                                       obj(23, 3, org, "name der erbringenden einrichtung")])
        self.assertEqual(stat["umbenannt"], 0)
        self.assertEqual(status[f"{P}:teil:2"], "entfallen")       # never re-pointed to the other party
        self.assertEqual(status[f"{P}:teil:1"], "entfallen")
        self.assertEqual(len(karte), 3)
        self.assertTrue(all(k not in (f"{P}:teil:1", f"{P}:teil:2") for k in karte.values()))

    def test_geteiltes_element_bei_gleicher_zahl_bleibt_beleg(self):
        org = el("organisationName")
        c = db([(11, 1, org, "abnehmende einrichtung"), (12, 2, org, "erbringende einrichtung")])
        karte, status, stat = lauf(c, [obj(21, 1, org, "name der abnehmenden einrichtung"),
                                       obj(22, 2, org, "name der erbringenden einrichtung")])
        self.assertEqual(stat["umbenannt"], 2)
        self.assertEqual(karte[21], f"{P}:teil:1")
        self.assertEqual(karte[22], f"{P}:teil:2")

    def test_gleiche_zahl_allein_ist_kein_beleg(self):
        # one part dropped, another inserted: still three, but every position moved
        org, wochen = el("organisationName"), el("trainingWeeks")
        c = db([(11, 1, org, "abnehmende einrichtung"), (12, 2, org, "erbringende einrichtung"), (13, 3, K.OHNE, "total")])
        karte, status, stat = lauf(c, [obj(21, 1, wochen, "anzahl wochen"),
                                       obj(22, 2, org, "name der abnehmenden einrichtung"),
                                       obj(23, 3, org, "name der erbringenden einrichtung")])
        self.assertEqual(stat["umbenannt"], 0)
        self.assertEqual({status[f"{P}:teil:{n}"] for n in (1, 2, 3)}, {"entfallen"})

    def test_verschobener_namensgleicher_teil_widerlegt_die_stelle(self):
        # parts without an element: «vorname des kindes» stands at 3 instead of 2 now
        c = db([(11, 1, K.OHNE, "vorname der mutter"), (12, 2, K.OHNE, "vorname des kindes"), (13, 3, K.OHNE, "bemerkung")])
        karte, status, stat = lauf(c, [obj(21, 1, K.OHNE, "rufname des kindes"), obj(22, 2, K.OHNE, "geschlecht"),
                                       obj(23, 3, K.OHNE, "vorname des kindes")])
        self.assertEqual(stat["umbenannt"], 0)
        self.assertEqual(karte[23], f"{P}:teil:2")                 # the same name keeps its identifier
        self.assertEqual(status[f"{P}:teil:1"], "entfallen")

    def test_teil_ohne_element_folgt_wenn_die_stellen_stehen(self):
        c = db([(11, 1, K.OHNE, "alter name"), (12, 2, K.OHNE, "bemerkung")])
        karte, status, stat = lauf(c, [obj(21, 1, el("neu"), "neuer name"), obj(22, 2, K.OHNE, "bemerkung")])
        self.assertEqual(stat["umbenannt"], 1)
        self.assertEqual(karte[21], f"{P}:teil:1")

    def test_eigenes_element_folgt_auch_bei_verschobener_zahl(self):
        a, b = el("elementA"), el("elementB")
        c = db([(11, 1, a, "alter name")])
        karte, status, stat = lauf(c, [obj(21, 1, a, "neuer name"), obj(22, 2, b, "neuer teil")])
        self.assertEqual(stat["umbenannt"], 1)
        self.assertEqual(karte[21], f"{P}:teil:1")

    def test_trennung_sperrt_die_umbenennung(self):
        a, b = el("elementA"), el("elementB")
        c = db([(11, 1, a, "alter name")])
        karte, status, stat = lauf(c, [obj(21, 1, a, "neuer name"), obj(22, 2, b, "neuer teil")],
                                   gesperrt=frozenset({f"{P}:teil:1"}))
        self.assertEqual(stat["umbenannt"], 0)
        self.assertEqual(status[f"{P}:teil:1"], "entfallen")
        self.assertNotEqual(karte[21], f"{P}:teil:1")

    def test_trennungsdatei_braucht_bekannte_kennung_und_grund(self):
        import json, os, tempfile
        c = db([(11, 1, el("a"), "x")])
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "t.json")
            json.dump([{"kennung": f"{P}:teil:1", "grund": "kurz"}], open(p, "w"))
            with self.assertRaises(RuntimeError):
                K._trennungen(c, p)
            json.dump([{"kennung": f"{P}:teil:9", "grund": "ein ausreichend langer Grund"}], open(p, "w"))
            with self.assertRaises(RuntimeError):
                K._trennungen(c, p)
            json.dump([{"kennung": f"{P}:teil:1", "grund": "ein ausreichend langer Grund"}], open(p, "w"))
            self.assertEqual(K._trennungen(c, p), frozenset({f"{P}:teil:1"}))


class Abloesungsgrund(unittest.TestCase):
    def lauf(self, c, grund):
        import json, os, tempfile
        stat = defaultdict(int)
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "a.json")
            json.dump([{"alt": f"{P}:teil:1", "neu": f"{P}:teil:2", "grund": grund}], open(p, "w"))
            K._abloesungen_anwenden(c, p, "2026-12-14", stat)
        return stat

    def test_abgebrochener_grund_wird_abgelehnt_berichtigter_uebernommen(self):
        c = db([(11, 1, el("a"), "x"), (12, 2, el("b"), "y")])
        c.execute("UPDATE kennung SET status='entfallen', ziel_id=NULL, bis='2026-12-14' WHERE kennung=?", [f"{P}:teil:1"])
        with self.assertRaises(RuntimeError):
            self.lauf(c, "Unterkopf F13 «1.")
        self.assertEqual(self.lauf(c, "Unterkopf F13, Spalte F.")["abgeloest"], 1)
        stat = self.lauf(c, "Unterkopf F13 «1. Lehrjahr», Spalte F.")
        self.assertEqual((stat["abgeloest"], stat["grund"]), (0, 1))
        self.assertEqual(c.execute("SELECT grund FROM kennung WHERE kennung=?", [f"{P}:teil:1"]).fetchone()[0],
                         "Unterkopf F13 «1. Lehrjahr», Spalte F.")

    def test_die_gepruefte_liste_hat_ganze_saetze(self):
        import json
        for e in json.load(open(K.ABLOESUNGEN, encoding="utf-8")):
            self.assertFalse(K.grund_abgebrochen(e["grund"]), e["alt"])


if __name__ == "__main__":
    unittest.main()
