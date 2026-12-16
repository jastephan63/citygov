# scripts/ — how the databank is built and loaded

New here? Start with `MAINTAINING.md` (set-up, publishing, the rules that are never relaxed, the
harvests, the intake recipe and the open work); the review protocol of an intake is
`docs/pruefprotokoll.md`.

`citygov.db` is the only data source. `./build.sh` regenerates every file it
lists from it (its first three steps, `init_register.py`, `kennungen.py` and
`rollen.py ableiten`, rewrite only derived data inside the DB, each through
staging → validate → swap); `verlauf.json` keeps one snapshot per build day, and
`schema/` and `exportvertrag.json` (the export contract) are rewritten by the
exporters whenever a build changes a structure or a count
(`export_vertrag.Vertrag.festschreiben()`). The code, `schema.sql` and
`quellen/` are maintained by hand, except the evidence two loaders write
into `quellen/` (`register_katalog.py --abrufen`: `quellen/register/`;
`load_gesetz_titel.py --lesen`: the law-title file). `formulare/` (`ingest_new.py`),
`ech_xsd/` (`sweep_ech_xsd.py`) and `inventory/` (`build_gesetze_index.py`,
`fetch_rechtsbuch.py`) are inputs written by loaders, never by `./build.sh`.
`citygov.db` is changed only by loaders, and every loader works the same way:
copy the DB to `citygov.db.staging`, write, run `validate_db.validate()`, and
only then swap the staging copy over the real file — a failed loader step
leaves `citygov.db` as it was before that step. `run_begriffe.py` runs several
such steps, each swapped on its own: when a later one fails, the earlier ones
stay applied, so rerun the whole chain. `sweep_ech_xsd.py` keeps the XSD files
it downloaded even when its database write fails. Curated
content (a citation, a standard, a rule quote, a remedy, a topic group, a
term) never enters without its proof gate: the article must exist in the
ingested law text, the eCH element in the swept catalogue, the quote verbatim
in the official PDF.

## Rebuild every generated surface

```bash
./build.sh            # init_register → kennungen → rollen ableiten → export_json → theme --check
                      # → export_llm → export_ech_schema → build_dashboard (after the
                      # exports: the page «Datenmodell» shows the version every export was stamped with)
                      # → export_vertrag (contract check) → kennungen --pruefen → export_dossiers
                      # → build_index → validate_db → the tests (python3 -m unittest; a failing test fails the
                      # build) → check_pages (page check; skipped without Node or Chrome)
./build.sh --pdf      # + dossiers/*.pdf (needs Google Chrome in /Applications; local only, ignored by Git)
python3 -m citygov build [--pdf]   # the same build: ./build.sh runs it; the steps and what each
                      # one does are listed in citygov/cli.py (BUILD), python3 -m citygov list prints them
```

The build reads nothing outside the repository: `export_json.py`,
`export_llm.py` and `export_ech_schema.py` refuse to write
a text that names a local path (`common.assert_no_local_paths`).

`export_json.py` also computes the data-model layers once, each from a module
of its own (standard library only): the party of every data point
(`rollen.parteien_anhaengen`, from the tables `rollen.py ableiten` wrote), the
change-impact index per law and article with the edition read and its latest
check (`wirkung.py`), the register map with the corrected
«vorbefüllbar» count and its time rule (`register_map.prefill_korrigieren`, `export_register`),
the concept layer (`konzepte.py`: per concept and party role the element the
Formulare mostly use, from the reviewed `quellen/konzepte.json`), and the
figures of the pages «Datenmodell» and «Was Register schon wissen»
(`export_json._datenmodell`, with the audit sample
`quellen/parteien_stichprobe_2026-10-05.json`), each checked against its layer
before anything is written; a missing table is skipped loudly like any layer. Then every exporter puts the
permanent identifiers on its objects (`kennungen.anreichern`: `kennung` next
to every id, `formular_kennung`, `artikel_kennung`, `angabe_kennung` next to
every reference; an identifier that does not resolve stops the export) and
stamps its version (`export_vertrag.fertigstellen`); after its files are
written, `Vertrag.festschreiben()` writes the JSON Schema under `schema/` and
`exportvertrag.json` — only when the structure or a count changed. The rules:
a removed required key path, a changed type or an object that became a map
raises the major version, an added key path, a removed optional one or a
changed nullability or presence the minor version, a moved count (not the
trend history `verlauf`, which grows by one entry per build day) or a changed
schema wording the patch; objects keyed by states or codes are maps (a state
reaching zero is a moved count), every identifier key carries the pattern of
its scheme, and a reviewed note in
`quellen/exportvertrag_hinweise.json` can raise it where a key
kept its name but changed its meaning. `export_vertrag.py` checks all seven
exports read-only at the end of the build.

`export_json.py` also computes the comparison of the Gestaltung: it imports
`gestaltung_export.py` (standard library only; of the measuring modules it
imports only `gestaltung_text.py`, so the build needs no pypdf), which reads
the stored measurement in `form_gestaltung` and holds every Formular against
the practice of the others. The measurement itself (`scan_gestaltung.py`) is
a loader and never a step of the build: a Formular with a file but without a
row is shown as «noch nicht gemessen», and a row whose profile lacks what
method `gestaltung-2` measures stops the export.

Every step stops the chain rather than write something wrong (`set -e`):
`export_json.py` ends with «ABBRUCH export_json.py — nichts geschrieben» and
leaves `data_export.json` and `verlauf.json` untouched when a layer fails (a
missing column, a failing helper, a wording gate), a sum does not add up, one
of the Gestaltung's own invariants fails (`gestaltung_export.pruefen()`) or
`verlauf.json` is unreadable — only a table that `schema.sql` declares and
that is genuinely missing is skipped, loudly, and listed in
`datenstand.uebersprungen`; `theme.py --check` stops on a colour pair below
4.5:1 or a colour, size or font literal in one of the three page generators or
in their files under `citygov/present/assets/`;
`export_json.py` also stops when a figure of the data-model layers does not
add up (the corrected «vorbefüllbar» against its parts, the parties counted
again on the data points, the register figures against the Formulare) or
`wirkung.pruefen()` finds a count of the change-impact index that the
citations do not back; `export_llm.py` stops when its prefill map and the
dashboard's «vorbefüllbar» disagree on a Formular or when a prefilled point
belongs, by `citygov.db`, to anyone but the applicant; `export_vertrag.py` stops
on an export whose version, schema file or counts differ from
`exportvertrag.json` (a hand-edited schema file stops the next export, too);
`kennungen.py --pruefen` stops when an object has no active identifier or an
identifier no longer names its object; `build_dashboard.py` stops with «ABORT — data_export.json fehlt, was die Seite
ohne eigene Berechnung liest» on an export that lacks a key the page reads
without computing it — the full list is `REQUIRED` and `missing_keys()` in
`citygov/present/build_dashboard.py`: the top-level blocks `labels`, `kopfzahlen`, `dienststellen_uebersicht`,
`forms`, `services`, `laws`, `zitate`, `datenstand`, `verlauf`, `gestaltung`
and the data-model blocks `parteien`, `konzepte`, `wirkung`, `register`,
`vorbefuellung`, `kennungen`, `vertrag` and `datenmodell`; inside them, among
others, `labels.ton` / `ton_map` / `kontakt`, `kopfzahlen.standard_ech.ech_ton`,
`standard_benannt.teile`, `kein_standard`, `kategorien`, `verzeichnis.teile`,
`gestaltung.bestand` and `gestaltung.labels`; and on every object
`forms[].dienststelle`, `forms[].standard` (the data-standard figures of one
Formular on the atomic unit — its header), `forms[].gestaltung`,
`data_fields[].ech_state` / `basis_state` and `services[].dossier_slug`. It also
stops with «ABBRUCH build_dashboard.py: exportvertrag.json fehlt oder ist nicht
lesbar» (or «… nennt keinen Export») when the contract file is missing,
unreadable or names no export. `export_dossiers.py` stops, writing nothing,
when a Datenfeld of the export lacks `ech_state` / `basis_state`, and
`export_llm.py` when no Datenfeld carries a `basis_state`. The page
check at the end fails the build after every file has been written.

## The automatic page check

`scripts/check_pages.mjs` is the last step of `./build.sh`. It opens the built
pages of the repository root in a local headless Chrome (Node, no npm package;
the browser is driven through a pipe and cannot reach the network) and fails
the build with one plain message per finding. Without Node or Chrome it prints
«Seitenprüfung übersprungen: Node oder Chrome nicht gefunden» and the build
goes on; a Chrome that is found but does not start (a crash, a sandbox refusal
in a container) is a finding — «Seitenprüfung fehlgeschlagen: …» names the
cause and the build stops, because no page was checked. `CHROME_FLAGS=--no-sandbox`
is the usual cure in a container; `CHECK_PAGES=skip` builds without the check
on purpose and says so. A full run takes about 10 seconds (more than 30 dashboard
routes, the old addresses and 6 documents); `--only` one check is faster.

```bash
node scripts/check_pages.mjs                   # every check
node scripts/check_pages.mjs --only kontrast   # one check (several: --only summen,links)
node scripts/check_pages.mjs --verbose         # every measured value and every finding
node scripts/check_pages.mjs --root <dir>      # the pages of another directory (a copy, an older build)
node scripts/check_pages.mjs --breite 1024     # a window of 1024 px instead of 1280 (the dashboard
                                               # changes its table layout at 1340 and 700 px)
```

| Check | Fails when |
|---|---|
| `syntax` | an inline script of `dashboard.html` or `404.html` does not parse, the inlined data is not valid JSON, or a `</script>` is missing (file cut off) |
| `seiten` | a page of the dashboard or another document (`index.html`,  `404.html`, `dossiers/index.html`, the largest and the smallest dossier) does not start, shows too little text, «Unbekannte Seite» or an error message, writes an error to the console, asks another host for anything, shows a program word («undefined», «NaN», «[object Object]») in its text — not counted inside a verbatim quote marked `data-wortlaut` (the remarks of the measurement of a Formular, which may quote a placeholder found in the file) —, holds a data table (two rows or more) without any header cell `th`, folded or not, the navigation offers a page that is not in the list, or an address of an earlier version (`ALTE_ADRESSEN`) does not lead to the page named there |
| `summen` | the segments of a bar, the numbers of its legend and the total its card states do not agree; or the numbers (`.sumn`) of a list that states its total (`.sumbox`) do not add up to its one total (`.sumtot`), column by column where a table pairs them by `data-s` — the value lists, finding counts and the Dienststellen table of the Gestaltung (Abweichungen and Lücken apart) |
| `kontrast` | a text colour has less than 4.5:1 against its background (3:1 for large text, WCAG 2.1 AA); measured on the pages marked `contrast: true` and in the largest dossier |
| `links` | a link has no colour rule and is drawn in the browser's default blue |
| `schrift` | visible text is smaller than 12 px (`sup`/`sub` excepted; text in an SVG counts at its drawn size) |
| `groesse` | `dashboard.html` reaches 95 MiB — GitHub refuses files over 100 MB, so the push would fail; from 50 MiB GitHub only warns, which the check reports as information |
| `tastatur` | something reacts to a click but is neither a native control nor has a `tabindex`, and holds no such element |

**A new page of the dashboard must be added to the constant `PAGES` at the
top of the file** (the other places a new page is registered: «Adding a
dashboard page» below) — the check fails when the navigation offers a page that is
not listed there; `contrast: true` also measures its colours, and `open: true`
opens every folded part of the page and presses every «weitere …» / «alle …
zeigen» button first, so that text a reader can unfold is measured too. A
list that states its total belongs in a `.sumbox` so that the check adds it
up (several columns of one table: each `.sumn` and its `.sumtot` carry the
same `data-s`). For the Gestaltung the list holds `gestaltung` (colours
measured, everything unfolded), the section address `gestaltung/all/grenzen`
(how it was measured and the limits, unfolded; colours measured) and the Formular
view `fields/115/form-116~gest` with its panel «Gestaltung» open (colours
measured, everything unfolded). For the laws it holds one law and one article at their
address (`recht/all/g-270`, `recht/all/a-447`). For the data model it holds `datenmodell`
and `onceonly` (both unfolded), one concept
(`datenmodell/all/k-vorname`), one register (`onceonly/all/r-einwohnerregister`
— it draws the whole page, so it must not follow `onceonly` directly: the
check compares each page with the one before), the Formular view
`fields/115/form-115~part` with its panels «Parteien» and «Was Register
schon wissen» open and `fields/238/form-238~reg`, opened at the second; all
with their colours measured. The limits
(`MIN_TEXT`, `TEXT_FLOOR_PX`, `MAX_DASHBOARD_MIB`, the 1280 × 900 window) are
constants beside it. Chrome is looked up in the usual places;
`CHROME=/path/to/chrome` overrides. Not seen by the check: text drawn by CSS
(`::before`), text on a picture or gradient and the colours of text inside an
SVG (both counted, see `--verbose`), and whatever appears only after a click
(an opened explanation).

## Load or refresh data (in this order)

The loaders read the canton's source folders next to the repository
(`../Gesetze`, `../Verwaltung`, `../DVSH`, `../SHEP`; `MAINTAINING.md` says what each holds and how
it is produced), which are not part of it. Text
extraction from law PDFs (`extract_law.py`) and from Word files needs macOS.
`scan_gestaltung.py` reads the Formular files from `formulare/` only and needs no macOS.

```bash
# 1. laws (official PDFs in ../Gesetze, ../Gesetze/Bund; text extraction needs macOS)
python3 scripts/build_gesetze_index.py            # inventory/gesetze_index.json from the PDF folder
python3 scripts/fetch_rechtsbuch.py <SHR> ...     # fetch a cantonal law PDF from rechtsbuch.sh.ch
python3 scripts/ingest_laws.py <SHR> ... [--out <dir>]                       # cantonal law + articles from the full PDF text
                                                  # (an «Art. N»/«§ N» line followed by its first paragraph; a wrapped
                                                  # cross-reference «Art. 65 sinngemäss.», the change table and «…»
                                                  # (repealed) are no articles; no heading of its own -> the section
                                                  # heading above, else the first sentence; a paragraph range «1–2» / «…»
                                                  # repeals only those paragraphs; annex «§ A1a-2» and transitional
                                                  # «Art. T1» provisions are articles). Upserts, never deletes; a citation
                                                  # takes its article's verification level; a stored bare number («88»)
                                                  # gets the notation («Art. 88»: same row, same identifier);
                                                  # a new law's title loses the line «Vom … (Stand …)», its short title
                                                  # follows the title correction (gesetz_titel.kurztitel); a title the index
                                                  # cut short is completed by load_gesetz_titel.py --lesen (pypdf), then applied
python3 scripts/ingest_fed.py <SR>=<pdf|xml>=<title>=<short> ... [--out <dir>] [--manifest <file>] [--bereinigen]   # federal laws from Fedlex PDF/XML; --manifest: edition into source_note (and the file's sha256 checked); --bereinigen: delete an article the file no longer has, unless a row refers to it
                                                  # or, better, from the Fedlex XML (Akoma Ntoso, same filestore path with
                                                  # /xml/ and .xml): a <file> ending in .xml is read article by article
                                                  # (<article><num><heading>), so the PDF index artefacts («Art. 1417», a
                                                  # register read as articles) cannot occur; repealed articles and renumbering
                                                  # stubs are skipped, «<b>Art. 66</b><i>a</i>» is read as «Art. 66a»; annexes and
                                                  # the final/transitional provisions (eId «disp_…»: ZGB Schlusstitel and the
                                                  # earlier wording it reproduces) are no articles of the act (2026-12-14)
python3 scripts/ingest_eu.py <cellar folder> [<CELEX> ...]   # EU acts the DVSH names (level 'eu'), German XHTML from Cellar; widens law's CHECK once
python3 scripts/ingest_bigcode.py <SR>=<pdf>=<title>=<short> ... [--out <dir>]   # ZGB/OR/StGB-sized codes (page streaming)
python3 scripts/extract_quotes.py ../Gesetze/Bund # article.text_excerpt, the whole article without footnotes, for
                                                  # every cited article and every one that already holds a text:
                                                  # federal from the Fedlex XML <dir>/<SR>.xml when it is the edition
                                                  # of <dir>/<SR>.pdf (else from the PDF, and the run says so), cantonal
                                                  # via inventory/gesetze_index.json from ../Gesetze, page by page without
                                                  # running header, page number and footnotes (rumpf()); only a text over
                                                  # 6,000 characters is shortened, after a paragraph, marked «[…]»;
                                                  # a line that only continues a sentence («Art. 269–279 sowie …»,
                                                  # «Art. 65 sinngemäss.») is text, not an article start (verweiszeile())

# 2. services and Formulare
python3 scripts/load_dvsh_harvest.py ../DVSH/dvsh_harvest_<date>.json [--vorher <date>]   # DVSH modeller (read-only
                                                  # source of truth); records what the harvest changed (quellen_aenderung,
                                                  # quellen_abzug); a new service row takes the office spelling of the databank
                                                  # and stays «Themengruppe noch nicht zugeordnet» until placed. A new DVSH
                                                  # service is matched by evidence first: our slug, the slug of a live page
                                                  # already tied to a service, its own submission file we hold (sha256;
                                                  # stops when that and the title name different services), then the
                                                  # title (dvsh_service.match_kind says which; a rerun keeps it)
python3 scripts/load_shep.py <pages-dir> [--vorher <date>]   # SHEP portal pages (published citizen view), the files each
                                                  # page links (shep_service.dokumente, with sha256) and the change log
python3 scripts/harvest_portal.py seiten|online ../SHEP/live-<date>   # harvest services.sh.ch READ-ONLY (GETs only):
                                                  # seiten = overview, every page, the sh.ch files they link;
                                                  # online = the «Online erledigen» targets and their documents
python3 scripts/load_portal.py ../SHEP/live-<date> [--services quellen/korrekturen/portal_services_<date>.json]
                                                  # the LIVE portal services.sh.ch (same template): pages/<slug>.html
                                                  # (one GET per slug of /de/services) and links/manifest.json (the sh.ch files
                                                  # the pages link, each fetched once, with sha256) -> portal_service, log 'Portal'
python3 scripts/migrate_2026_11_03.py             # harvest-log entry the old SHEP parser produced (quellen/korrekturen/quellen_log_2026-11-03.json)
python3 scripts/capture_eforms.py ziele|abrufen ../SHEP/live-<date>/online   # the eForms behind «Online erledigen»,
                                                  # opened READ-ONLY (start page + one «Weiter» only where page 1 asks for
                                                  # nothing; never typed, ticked, uploaded or sent) -> eforms/<mandant>__<kennung>/
python3 scripts/load_online.py ../SHEP/live-<date>/online quellen/dokumente/online_<date>.json \
        [--shch <manifest.json> ...] [--korrekturen quellen/korrekturen/portal_korrekturen_<date>.json]
                                                  # what «Online erledigen» of each live page leads to, every eForm behind
                                                  # it (read only, nothing sent) and the Formular that is it; the documents
                                                  # those pages link -> online_* tables. --shch adds documents fetched from a
                                                  # sh.ch page a live page names (online_datei herkunft 'shch'); --korrekturen
                                                  # what is to be corrected on the live portal, with the right target
                                                  # (portal_korrektur). Every run rebuilds all five tables
python3 scripts/migrate_2026_10_28.py             # service level of the 2026-10-28 harvests: removed/merged/split
                                                  # services, Themengruppen of the new ones (quellen/korrekturen/dvsh_abzug_2026-10-28.json)
python3 scripts/load_uebernahme.py quellen/dokumente/uebernahme_<date>.json   # new Formulare and newer editions from
                                                  # the harvested files (sha256-checked) into formulare/ and form
python3 scripts/migrate_ausgaben_2026_10_28.py [quellen/dokumente/ausgaben_<date>.json]   # the fields of the swapped
                                                  # editions ported (default: ausgaben_2026-10-28.json; 2026-11-03: the A1 and
                                                  # the live PDFs of six file-less eFormulare)
python3 scripts/load_dokument_urteile.py [quellen/dokumente]   # what each file DVSH/SHEP/the live portal offers is when no Formular holds
                                                  # its bytes (Merkblatt, edition of a held Formular …), from the reviewed
                                                  # verdicts in quellen/dokumente/urteile_*.json -> dokument_urteil
python3 scripts/load_dvsh_abgleich.py quellen/dokumente/dvsh_abgleich_<date>.json   # why the DVSH model lacks
                                                  # each service / Formular without the DVSH mark, and whether the
                                                  # databank holds it rightly (panel + sceptical review) -> dvsh_abgleich
python3 scripts/classify.py "../Verwaltung/<Departement>/<Amt>"   # formular vs calculation_tool vs helper
python3 scripts/ingest_new.py <names.json>        # new files only (JSON list of names under ../Verwaltung);
                                                  # copies each into formulare/, never touches existing forms
python3 scripts/consolidate_services.py           # stage 1: fold Formular-era service rows into their DVSH service
                                                  # (filename gate)
python3 scripts/apply_consolidation.py <dir-with-cons_out_*.json>   # stage 2: gated verdicts for the ambiguous rest
python3 scripts/link_dvsh_eforms.py               # eFormulare from DVSH form definitions; tentative title matches marked
python3 scripts/load_data_fields.py <dir>         # logical data dictionary per form (refuses to
                                                  # overwrite curated layers without --force; --force also drops the
                                                  # citations and the basis/subjekt second opinions of the replaced
                                                  # fields; definition and format up to 400 characters each)
python3 scripts/init_subfields.py                 # composite parts -> data_subfield (keeps eCH+eSH; renumbers the ids)
python3 scripts/init_subfields.py --nur-neue      # only fields without part rows (new Formulare): every existing id stays
python3 scripts/scan_documents.py                 # PDF facts: signature, AcroForm, hash; needs pypdf
python3 scripts/scan_gestaltung.py [--only <form_id> ...] [--dry]   # how each Formular looks: fonts, sizes, colours,
                                                  # accessibility facts of the file, printed phone numbers, edition mark
                                                  # -> form_gestaltung, method gestaltung-2. After scan_documents.py (a
                                                  # row is tied to form.file_hash; scan_documents.py removes the row of
                                                  # a file that changed). Needs pypdf: run it with a Python that has
                                                  # it; without one the script refuses to start, and the self-tests of
                                                  # the measuring modules, run first, stop the scan when a pypdf other
                                                  # than 6.13 reads a PDF differently. Idempotent: writes only rows
                                                  # that differ, and «nichts zu tun» leaves citygov.db untouched;
                                                  # --dry prints the rows as JSON and writes nothing. Not part of
                                                  # ./build.sh
python3 scripts/init_verfahren.py                 # Verfahren layer DDL + channel/contact harvest
python3 scripts/build_similarity.py               # Duplikat-Radar

# 3. standards
python3 scripts/load_ech_map.py <dir> ...         # eCH standard/element per field, catalogue-gated
python3 scripts/load_subfield_ech.py <dir|file.json> [--inputs=<dir>]   # per (parent, part) pair
python3 scripts/load_ech_verdicts.py <dir>        # sceptical second pass on the assignments
python3 scripts/load_ech_gaps.py <dir>
python3 scripts/propagate_ech_names.py            # consistent name-keyed verdicts -> new forms (ech_herkunft 'propagiert')
python3 scripts/load_ech_verdicts_new.py <dir> [--from=<form_id> | --nur=<id>,<id> | --nur-offene=<id>]   # verification:
                                                  # newest forms only (--from), exactly the named forms with their judged
                                                  # rows (--nur), or only the not yet judged rows of one form (--nur-offene);
                                                  # a «korrekt» verdict marks a propagated row «zweitgeprüft»
python3 scripts/load_esh.py <katalog.json> <dir>  # the cantonal DRAFT standard where eCH has nothing
python3 scripts/sweep_ech_xsd.py [--offline]      # XSD versions + code lists (files in ech_xsd/)

# 4. law layer per field, governance rules, register, Verfahren
python3 scripts/load_field_legal.py <dir>         # article citations, gated against the law text
python3 scripts/load_basis_typ.py <dir>           # aufgabe / ohne / offen for fields without an article
python3 scripts/load_subjekt.py <dir>             # whose datum (natural person / organisation / ...)
python3 scripts/load_sensitiv.py <dir>            # besonders schützenswerte Personendaten (data_field.sensitive), never overwrites
python3 scripts/rollen.py ableiten                  # Parteien und Rollen, stage B1 (deterministic; also a step of ./build.sh)
python3 scripts/rollen.py bericht [--json F]        # coverage: per rule, per Formular, the ambiguous register points
python3 scripts/rollen.py stichprobe [N] [SEED]     # random settled assignments to check against the Formular text
python3 scripts/rollen.py vorbereiten DIR [ID …|--pilot N]   # stage B2 input, one in_<id>.json per Formular
python3 scripts/rollen.py laden DIR                 # stage B2 verdicts out_<id>.json through the gates, then B1 again;
                                                  # a second review loads the same way (panel_review 'partei'), and
                                                  # so did the corrections after the audit of 2026-10-05 (reason
                                                  # «Audit 2026-10-05 …»; a subjekt that blocked a named party went
                                                  # through load_panel_reviews.py, folder subjekt/). The audit itself
                                                  # is kept in quellen/parteien_stichprobe_2026-10-05.json.
                                                  # Needs pypdf (the quotes are checked in the Formular text):
                                                  # run it with a Python that has it
python3 scripts/rollen.py pruefen                   # the gate plus completeness, standalone
python3 scripts/load_data_rules.py <dir> ...      # storage/processing/disclosure rules, quotes PDF-verified
python3 scripts/init_register.py                  # derived: canonical attributes, format codes («chf» only as a
                                                  # word of its own; a code it set earlier is not reset)
python3 scripts/kennungen.py                      # permanent identifiers (also a step of ./build.sh, right after
                                                  # init_register.py): new objects get one, gone ones become
                                                  # «entfallen», none is reused; writes nothing when nothing changed.
                                                  # A rename keeps its identifier only on evidence a re-inserted row
                                                  # cannot fake (same element, or same definition); refuses to mint
                                                  # into a missing or empty table (first issue only with
                                                  # --erstausgabe, never once data_export.json carries identifiers).
                                                  # --abloesungen <json> applies reviewed «abgelöst durch» decisions
                                                  # (default quellen/kennung_abloesungen.json);
                                                  # quellen/kennung_trennungen.json names identifiers that must not
                                                  # follow a rename (reviewed);
                                                  # --aufloesen <kennung> resolves one (read-only)
python3 scripts/load_register.py <dir> [--nur <ids>]   # purposes, recipients, Fristen (number must be in the quote);
                                                  # --nur: purposes of those Formulare, their recipients fanned out from the
                                                  # recipients the databank holds per sectoral rule, Fristen untouched
python3 scripts/load_verfahren.py <dir> [--nur <ids>]   # Beilagen + Entscheide; without --nur EVERY agent row is
                                                  # replaced by the directory's content, with --nur only those Formulare's.
                                                  # The Entscheid's phrase must stand in the DVSH text (every model of the
                                                  # service) or on its live page (then «Beleg auf services.sh.ch»);
                                                  # afterwards load_rechtsmittel.py again (the rows are replaced)
python3 scripts/register_katalog.py --abrufen     # network, read-only GETs: refresh quellen/register/ (unchanged texts keep their file)
python3 scripts/register_katalog.py               # register catalogue: holder, level, content, key, eCH links — every claim quoted from a fetched source
                                                  # («unverändert» when the database holds it already); --pruefen: the gate only, writes nothing
python3 scripts/register_map.py                   # Angabe × entity -> register, Beilage terms, access articles (after load_verfahren.py
                                                  # and register_katalog.py); --pruefen: the gate only, writes nothing
python3 scripts/register_map.py --bericht         # the register figures and the «vorbefüllbar» count with its time rule on today's
                                                  # data (builds the export in memory, writes nothing)
# concepts («Eine Angabe — ein Element»): no loader and no table — export_json.py computes them from the reviewed
# quellen/konzepte.json (konzepte.py); after a reviewed edit of that file, check it before ./build.sh:
python3 scripts/konzepte.py [--konzept <code>]    # the cells per concept × role with the Vorschlag (reads only)
python3 scripts/konzepte.py --selbsttest          # every invariant must fire on tampered copies (reads only)
python3 scripts/load_rechtsmittel.py [<dir>]      # VRG general rule + sektoral provisions, PDF-gated
python3 scripts/load_rechtsmittel_verdicts.py <dir>   # which provision governs a form; then load_rechtsmittel.py again;
                                                  # a new verdict carries the review mark 'offen' until load_panel_reviews.py
python3 scripts/load_panel_reviews.py <dir>       # second opinions on basis_typ / subjekt / remedies
                                                  # (<dir> holds basis/ subjekt/ rmrules/ rmverdicts/)
python3 scripts/apply_panel.py <layer> quellen/dokumente/panel_<date> <panel-output.json>   # an intake's reviewed
                                                  # panel outputs -> evidence files + the loaders above, layer by layer:
                                                  # felder, ech, verfahren, recht (ersetzen first for a completion or an
                                                  # Angleichung), subjekt, rechtsmittel — docs/pruefprotokoll.md

# 5. naming and topic groups — ONE chain, in this order only (the steps refuse to run alone)
python3 scripts/load_themenkatalog.py             # eCH-0049 catalogue, verbatim-gated against quellen/ech-0049/*.pdf
python3 scripts/run_begriffe.py <review-dir>      # begriffe -> pruefart -> vorschlag_check -> konsistenz
                                                  # -> rollen -> themen -> the quellen/korrekturen/ files that
                                                  # carry naming keys (today begriffe*.json)
                                                  # -> apply_wortwahl.py (reader wording, see below)
                                                  # (<review-dir> holds begriffe/ pruefart/ vorschlag/
                                                  # konsistenz/ rolle2/ themen/)

# 6. currency
python3 scripts/check_online.py <out> [--limit N] # is our copy still the current edition? (sh.ch)
python3 scripts/load_currency.py <out> <dvsh-out> [--only-found]   # --only-found: CMS-only re-check, writes only
                                                  # «aktuell»/«aktualisiert», never downgrades a row
python3 scripts/fill_pdf.py <form_id> <answers.json>   # no loader: writes given answers into a copy of the PDF

# 7. law editions (Gesetzesstand) — loaders, not build steps; after the law chain of step 1 and
# after load_field_legal.py / extract_quotes.py, whose article.last_checked and text_excerpt they read
python3 scripts/gesetz_stand.py                   # per law the edition (Stand) the articles were read from:
                                                  # article/law last_checked, law.source_note, the head of the
                                                  # PDF the loaders read (../Gesetze, ../Gesetze/Bund), the cited
                                                  # texts found again in that file -> gesetz_stand; needs macOS
                                                  # PDFKit (extract_law.py); idempotent («nichts zu tun»); again
                                                  # after every ingest_laws.py / ingest_fed.py / ingest_eu.py / extract_quotes.py
python3 scripts/check_gesetz_stand.py [--roh <dir>]   # read-only GETs: rechtsbuch.sh.ch (cantonal) and the Fedlex
                                                  # SPARQL endpoint (federal), one per law, 1.5 s apart -> one
                                                  # dated row per law in gesetz_stand_pruefung; lists laws whose
                                                  # current edition is newer; a later Fedlex edition counts only
                                                  # when it is published (an announced one without publication
                                                  # date and text stays in details); re-reads nothing; stops when
                                                  # gesetz_stand is incomplete or stale; --aus <dir> re-runs from
                                                  # kept answers (rows dated as the answers, the address they
                                                  # asked), --trocken writes nothing, --liste shows the latest
                                                  # result per law
# then ./build.sh (export_json.py computes the change-impact index, scripts/wirkung.py)

# evidence-backed corrections (evidence under quellen/ or in the docstring of the module,
# citygov/load/migrate_*.py; `python3 -m citygov list` shows where each command's code lives)
python3 scripts/migrate_2026_09_26.py             # idempotent; see its docstring
python3 scripts/migrate_2026_09_27.py             # services that bundled several DVSH services, split or renamed
                                                  # (quellen/korrekturen/dvsh_aufteilung_2026-09-27.json); again after run_begriffe.py
python3 scripts/migrate_2026_10_01.py             # idempotent clean-up of 2026-10-01; see its docstring
python3 scripts/migrate_2026_10_05.py             # two article rows that are ingest artefacts (SR 831.20 «Art. 27»,
                                                  # SR 510.10 «Art. 48»), quellen/korrekturen/artikel_artefakte_2026-10-05.json;
                                                  # then gesetz_stand.py (their laws' evidence changed) and
                                                  # kennungen.py (their identifiers become «entfallen»)
python3 scripts/migrate_2026_11_05.py             # six article rows of SHR 641.100/641.111 that are wrapped cross-
                                                  # references the old line-index reader took for articles,
                                                  # quellen/korrekturen/artikel_artefakte_2026-11-05.json (gated on the PDF
                                                  # line and on the full-text reader); then gesetz_stand.py, kennungen.py
python3 scripts/migrate_2026_11_05b.py            # after ingest_laws.py for every cantonal law (all 125, 2026-11-05):
                                                  # the citations of 8 article rows that are wrapped cross-references
                                                  # re-judged (moved to the article that governs the Formular, or dropped
                                                  # where the field cites the provision the line stands in), Rechtsmittel
                                                  # rule 87 moved to § 27 PolV, then the 112 rows the full-text reader does
                                                  # not read removed (73 cross-reference lines, 39 repealed articles),
                                                  # quellen/korrekturen/artikel_artefakte_2026-11-05b.json (quotes and lines
                                                  # gated on the PDF text); then gesetz_stand.py, kennungen.py
python3 scripts/migrate_2026_11_05c.py            # Formulare 275 and 280: their citations of GG Art. 73 (only Abs. 3 in
                                                  # force) re-judged field by field (panel with second review,
                                                  # quellen/dokumente/panel_2026-11-05/recht/art73/), result in
                                                  # quellen/korrekturen/zitate_gg73_2026-11-05.json (quotes gated on the
                                                  # PDF text); then gesetz_stand.py, extract_quotes.py
python3 scripts/migrate_2026_11_27.py             # owner decision 2026-11-27: rows the DVSH comparison judged no service
                                                  # -> Formular under its procedure, or into «Formulare ohne Service»
                                                  # (service.art 'sammlung'); emptied rows dissolved
                                                  # (quellen/korrekturen/formulare_ohne_service_2026-11-27.json)
python3 scripts/migrate_2026_11_27b.py            # owner decision 2026-11-27: only current Formulare and services stay
                                                  # (quellen/korrekturen/entfernt_2026-11-27.json); then
python3 scripts/load_dokument_urteile.py          #   the older editions DVSH still offers (urteile_2026-11-27_vorgaenger.json)
python3 scripts/gesetz_stand.py                   #   the cited articles changed: refresh the law editions
python3 scripts/migrate_2026_11_27c.py            # owner decision 2026-11-27: the six security-service Formulare re-judged
                                                  # (Polizeigesetz Art. 26 -> Art. 27/27a, PolV §§ 31a-32a; zitate_polg26_2026-11-27.json); then
/usr/local/bin/python3 scripts/extract_quotes.py ../Gesetze/Bund   # texts of the newly cited articles (needs pypdf)
python3 scripts/gesetz_stand.py
python3 scripts/migrate_2026_11_30.py             # owner decisions 2026-11-30/12-01: the strict review — categories instead of
                                                  # «Formulare ohne Service», merges, moves, removals (einordnung_/entfernt_2026-11-30.json); then
python3 scripts/load_dokument_urteile.py          #   the file of the removed duplicate 306 DVSH still offers (urteile_2026-11-30_duplikate.json)
python3 scripts/load_dvsh_abgleich.py quellen/dokumente/dvsh_abgleich_2026-11-26.json   # verdicts on dissolved rows drop out
python3 scripts/gesetz_stand.py                   #   the cited articles changed: refresh the law editions
/usr/local/bin/python3 scripts/migrate_2026_12_13.py [--trocken]   # owner decision 2026-12-13 on the DVSH comparison
                                                  # (docs/abgleich_2026-12-13.md), phase 1: office, name and DVSH mark of
                                                  # services, DVSH marks by address (form_dvsh_verweis), Beilagen, the
                                                  # decisions on Formulare 151/435/426 (abgleich_/entfernt_2026-12-13.json).
                                                  # Needs pypdf (Beilagen quoted from the Formular file). Run it again after
                                                  # load_verfahren.py, load_dvsh_abgleich.py or run_begriffe.py: they rebuild
                                                  # rows it set (agent Beilagen, verdicts, Themengruppen); idempotent
python3 scripts/ingest_fed.py $(python3 -c "import json;print(' '.join(f'{s}=../Gesetze/Bund/{s}.xml==' for s in json.load(open('quellen/gesetze_2026-12-14/fedlex_manifest.json'))))") --manifest quellen/gesetze_2026-12-14/fedlex_manifest.json --bereinigen
                                                  # phase 3c (2026-12-14): the 43 federal laws read only from their PDF get
                                                  # complete article tables from the Fedlex XML of the edition the databank
                                                  # holds (BSG 747.201: 1.7.2020, the held 1.1.2020 has no XML); 35 PDFs
                                                  # replaced by the file Fedlex serves for that edition. Run it again after
                                                  # migrate_2026_12_13b: --bereinigen then drops the rows no field cites any
                                                  # more (LwG Art. 151 repealed, AHVV «Art. 143443» misread)
python3 scripts/migrate_2026_12_14.py [--trocken] # rule quotes to the wording of that edition: 2 AHVV data rules, 7 remedy rules
                                                  # (quellen/korrekturen/regelzitate_2026-12-14.json)
/usr/local/bin/python3 scripts/migrate_2026_12_13b.py [--pruefen]   # phase 3/2 of 2026-12-13 (after the law intake): per
                                                  # data field the citations to remove and to add (each quote gated on the
                                                  # official file; federal: the Fedlex XML only), basis_typ without an article
                                                  # («zu ermitteln» only with the non-ingested law in gesetz_fehlt), sensitive
                                                  # category, second review in panel_review 'basis' (quellen/korrekturen/
                                                  # zitate_abgleich_2026-12-13.json: first panel + re-check of 2026-12-14;
                                                  # records in quellen/dokumente/panel_2026-12-13/recht/ and recht_nachpruefung/);
                                                  # --pruefen writes nothing; then
/usr/local/bin/python3 scripts/extract_quotes.py ../Gesetze/Bund   #   texts of the newly cited articles
python3 scripts/gesetz_stand.py                   #   the cited articles changed: refresh the law editions
python3 scripts/load_rechtsmittel.py              #   remedy candidates come from the citations
python3 scripts/load_uebernahme.py quellen/dokumente/uebernahme_2026-12-13.json   # decision D513: the Spitex edition of the
                                                  # «Berichtsformular Ausbildungsoffensive» as its own Formular under service 513
python3 scripts/migrate_2026_12_13c.py [--trocken]   # decision D513, then: the office of the new Formular, document 78 moved,
                                                  # Formular 74 gives up the Spitex parts (subfields, party points, values),
                                                  # dvsh_abgleich (quellen/korrekturen/spitex_D513_2026-12-13.json); then the
                                                  # fields and layers of the new Formular, only then kennungen.py and ./build.sh
                                                  # (not repeatable once 74 is read afresh below: it stops, nothing written)
/usr/local/bin/python3 scripts/scan_documents.py  # the new file's hash and size; then scan_gestaltung.py (same interpreter)
python3 scripts/apply_panel.py felder quellen/dokumente/panel_2026-12-14 <output.json>   # D513: the layers of the new
                                                  # Formular 602 in the order of docs/pruefprotokoll.md — felder, ech,
                                                  # verfahren, recht (602 and its sibling 74, after «ersetzen» with
                                                  # recht/angleichung_602_74.json), rechtsmittel; subjekt has no field
                                                  # with a register standard here; then the eCH Angleichung of both editions:
python3 scripts/load_ech_verdicts_new.py quellen/dokumente/panel_2026-12-14/ech/harmonie/74 --nur=74
python3 scripts/migrate_2026_12_14b.py [--trocken]   # D513: the cited fields of 602 get basis_typ «artikel»
                                                  # (load_field_legal.py sets citations only;
                                                  # quellen/korrekturen/d513_basis_2026-12-14.json)
python3 scripts/load_ech_verdicts_new.py quellen/dokumente/panel_2026-12-14/ech/endpruefung/602 --nur=602   # final review
python3 scripts/load_ech_verdicts_new.py quellen/dokumente/panel_2026-12-14/ech/nachpruefung/283 --nur=283   # re-check: a
python3 scripts/load_ech_verdicts_new.py quellen/dokumente/panel_2026-12-14/ech/nachpruefung/430 --nur=430   # person's workload
                                                  # is not eCH-0260 workweekPercentage (the sum of a whole business)
python3 scripts/migrate_2026_12_14c.py [--trocken]   # final review of D513 (d513_endpruefung_2026-12-14.json); BEFORE the
                                                  # reload of 74: it renames a proposed term only an old part of 74 bore
python3 scripts/kennungen.py --abloesungen ""     # number 602 and the corrected 74 BEFORE the reload: the evidence of a
                                                  # rename is the element the old parts carry now; without the committed
                                                  # list, which names successors that exist only after the reload
                                                  # (a replay on an older databank also needs its data_export.json)
python3 scripts/load_data_fields.py quellen/dokumente/panel_2026-12-14/formular_74/felder --force   # Formular 74 read afresh
python3 scripts/init_subfields.py --nur-neue      #   its parts; then propagate_ech_names.py (602's eCH and eSH by name)
python3 scripts/apply_panel.py <ech|verfahren|recht> quellen/dokumente/panel_2026-12-14/formular_74 <output.json>
python3 scripts/rollen.py laden quellen/dokumente/panel_2026-12-14/formular_74/parteien/erst   # parties of 74 and 602,
python3 scripts/rollen.py laden quellen/dokumente/panel_2026-12-14/formular_74/parteien        #   then their second review
python3 scripts/build_similarity.py               # Duplikat-Radar: the pair 74/602
python3 scripts/migrate_2026_12_14d.py [--trocken]   # basis_typ «artikel» for the cited fields of the new 74, the verdict on
                                                  # the pair 74/602; then extract_quotes.py, gesetz_stand.py,
                                                  # load_rechtsmittel.py as above, kennungen.py (once, with the committed
                                                  # list) and scan_gestaltung.py --only 74 602
python3 scripts/migrate_2026_12_14e.py [--trocken]   # owner decision 2026-12-14: the guided forms go — the table formflow
                                                  # is dropped, every other table stays as it is
python3 scripts/migrate_2026_11_26.py             # form.dvsh_match: 19 texts named our service id after «DVSH» instead of
                                                  # the DVSH id (quellen/korrekturen/dvsh_match_ids_2026-11-26.json);
                                                  # dvsh_service.match_kind: 44 kinds a rerun had overwritten with «kept»
                                                  # (quellen/korrekturen/dvsh_match_kind_2026-11-26.json)
python3 scripts/apply_wortwahl.py                 # «Angabe», not «Datum», where the databank means a piece of data
                                                  # (quellen/wortwahl_datum.json, reviewed per text); idempotent
python3 scripts/load_rechtsmittel.py quellen/rechtsmittel           # SHR 822.101 § 8/§ 9 (Arbeitsinspektorat), quotes PDF-gated
python3 scripts/load_rechtsmittel_verdicts.py quellen/rechtsmittel  # sektoral verdicts for forms 296 and 455
python3 scripts/load_rechtsmittel.py quellen/rechtsmittel           # re-apply so form_outcome reflects the verdicts
python3 scripts/load_subfield_ech.py quellen/korrekturen/prefill_inhalt_2026-10-05     # prefill review of 2026-10-05: parts whose
                                                  # element names another Angabe than the Formular asks for (9 by row)
python3 scripts/load_ech_verdicts.py quellen/korrekturen/prefill_inhalt_2026-10-05    # … the name-keyed field verdicts (11, on 14 fields)
python3 scripts/load_ech_verdicts_new.py quellen/korrekturen/prefill_inhalt_2026-10-05/ab_512 --from=512   # … from Formular 512 on
                                                  # (1 field; scoped so that the same name on Formular 471 is not hit).
                                                  # The first two take --dry-run; all three are idempotent; then ./build.sh
python3 scripts/register_map.py --korrekturen     # every quote of those files found again in its Formular
                                                  # text and each file pending or applied; writes nothing. Needs pypdf
                                                  # for PDF texts: run it with a Python that has it (the .venv after
                                                  # pip install -r requirements.txt)
python3 scripts/load_gesetz_titel.py --lesen      # law titles from the title block of the PDF the articles
                                                  # were read from (../Gesetze; after gesetz_stand.py, whose file and
                                                  # SHA-256 it takes) -> quellen/korrekturen/gesetz_titel_2026-10-05.json
                                                  # (entries already there are kept: an applied correction is evidence);
                                                  # needs pypdf: run it with a Python that has it, like the line above
python3 scripts/load_gesetz_titel.py              # apply them: staging -> validate -> swap; «unverändert» once applied;
                                                  # --pruefen: the gate only, writes nothing
python3 scripts/load_subfield_ech.py quellen/korrekturen/subfield_ech_form131_2026-09-26.json   # row-keyed part verdicts
python3 scripts/load_subfield_ech.py quellen/korrekturen/subfield_ech_form122_2026-09-26.json
BEGRIFFE_CHAIN=1 python3 scripts/load_korrekturen.py quellen/korrekturen/begriffe_2026-09-26.json  # the korrektur step alone
                                                  # (run apply_wortwahl.py after it)
```

The verdict files of the review passes these loaders read are transient and are not
kept in the repository — except `quellen/rechtsmittel/`, the one kept `out_*.json`
directory, applied with the three commands above. What the reviews produced is
inspectable in the DB (`data_field.derived_by`, `*.last_checked`, `panel_review`,
`begriff_vorschlag.herkunft`); the verified single corrections are in
`quellen/korrekturen/` (applied by the loaders named beside them;
`quellen/README.md` lists which script reads which file).

## Adding a loader, a gate or a command

A new command is a module of the package and a wrapper of the same name here; a new layer
of data adds a table, a loader with its proof gate, and an integrity gate. Each step is needed;
where a test or the build catches a missing one, the step says so.

1. **The module** — `citygov/load/<name>.py` for a loader (an export in `citygov/export/`, a
   page in `citygov/present/`). It imports only its own layer and the layers below it
   (`tests/test_layers.py` fails otherwise). Its docstring starts with one sentence that says
   what it does (`python3 -m citygov list` prints it) and shows its command line. A loader works
   like every loader: copy `DB_PATH` to `DB_PATH + ".staging"`, write there, run
   `citygov.checks.validate_db.validate()` on the staging copy and replace the database
   (`os.replace`) only when it returns no error; otherwise remove the copy, print «ABORT: …» and
   exit 1. There is no shared helper for this; `citygov/load/load_subjekt.py` (62 lines) is the
   reference, with a proof gate that rejects every input row it cannot back and counts it as
   REJECTED.
2. **The wrapper** — `scripts/<name>.py`, a copy of `scripts/common.py` with the two module
   names (`runpy.run_module(…)`, `importlib.import_module(…)`) and the docstring changed.
   `tests/test_wrappers.py` holds every wrapper to that template (the docstring aside). Without
   it the command does not exist: `python3 -m citygov list` and `load` find the commands through
   the wrappers only, and the build starts every step through its wrapper.
3. **The table** — every table, column and index in `schema.sql` (`validate_db` fails with
   «tables are not documented in schema.sql» otherwise). The export skips a missing table
   loudly only when `schema.sql` declares it.
4. **The gate** — a `pruefen(conn)` in the domain module of its layer (core for the
   identifiers), never in `load/`: the loader imports it from there, as
   `citygov/load/load_gesetz_titel.py` imports `citygov/domain/gesetz_titel.py`. It returns a
   list of error strings, `[]` when the data is valid and `[]` while its tables are absent. It is
   registered in `citygov/domain/gates.py` and nowhere else: one more line in
   `datenmodell_gates()`, or a function of its own there that imports the gate's module inside
   its body and is passed to `registry.add()` at the end of `gates.py` (then add it to
   `REGISTERED` in `tests/test_gates.py`). A `registry.add()` in the gate's own module is never
   seen — when `validate_db` runs as a script or inside a loader nothing imports that module —
   and `tests/test_gates.py` fails on it.
5. **The test** — a tampered case in `tests/test_gates.py`: a row of `VALIDATE_DB` (SQL that
   breaks the gate on an in-memory copy, and a text its error carries), or a class of its own
   with `test_real_data_passes` and `test_fires_on_a_tampered_copy`.
6. **The documentation** — the gate in the numbered list at the top of
   `citygov/checks/validate_db.py`; the command in «Load or refresh data (in this order)» above
   and in «What each script does» below; a new file under `quellen/` in `quellen/README.md`. A
   command that becomes a build step is a line of `BUILD` in `citygov/cli.py` (with its comment)
   and of the expected steps in `tests/test_cli.py`.

Develop and try a loader on a private copy of the database, never on the shared one
(`<dir>` is any folder outside the repository):

```bash
cp citygov.db schema.sql <dir>/
CITYGOV_DB=<dir>/citygov.db CITYGOV_SCHEMA=<dir>/schema.sql python3 scripts/<name>.py …
CITYGOV_DB=<dir>/citygov.db CITYGOV_SCHEMA=<dir>/schema.sql python3 -m citygov validate <dir>/citygov.db
```

Only the database and its schema move: an exporter or a page builder started this way still
writes the shared generated files at the repository root (see `common.py` in the table below),
so try those in a copy of the whole repository instead. A loader that needs pypdf is started
with a Python that has it (`.venv/bin/python3 scripts/<name>.py …` once `pip install -r
requirements.txt` ran there): `python3 -m citygov load` runs with the Python that starts it.

## Adding a dashboard page

The dashboard has four areas — Start, Formulare, Angaben, Recht — and «Über die Databank» in the
footer. **One table names every page:** `BEREICHE` in `citygov/present/assets/dashboard/rahmen.js`.
The bar at the top, the row of pages below it, the Start page and the footer are drawn from it. The
checklist at the top of `router.js` is inlined into `dashboard.html`; it names the same places.

| File in `citygov/present/assets/dashboard/` | What it holds |
|---|---|
| `page.html`, `boot.js` | the template with the markers, and the guard that says in words why a page did not start |
| `kern.js` | state, address, where a page opens (`placeAfterRender`), badges, number format |
| `rahmen.js` | `BEREICHE`, the addresses of removed pages (`UMLEITUNG`), the filters of the Formulare list in the address (`listLink`, `fehltLink`, `themaLink`), the legend (`TONEX`) |
| `bausteine.js` | what several pages use: `pageHead`, `goLink`, `formLink`, `kontaktHtml`, the glossary (`GLOSSAR`, `term`), shared parts of the data model |
| `erklaerungen.js`, `suche.js`, `router.js` | explanations by click and keyboard · the search · `VIEWS`, `render()`, the checklist |
| `start.js` | Start |
| `formulare.js`, `service.js`, `gestaltung.js`, `quellen.js` | Formulare: the list, one service with its Formulare, the Gestaltung, the states of DVSH, SHEP and the live portal |
| `angaben.js`, `register.js` | Angaben: Alle Angaben, Bezeichnungen, Ohne eCH-Standard · Was Register schon wissen |
| `recht.js` | Recht: Gesetze und Artikel, Umgang mit Daten, Zweck, Empfänger, Fristen (`#register`), Datenfluss |
| `ueber.js`, `abgleich.js`, `datenmodell.js` | Über die Databank: Methode und Quellen, Abgleich, Datenmodell |
| `dashboard.css` + `rahmen.css`, `formulare.css`, `service.css`, `angaben.css`, `recht.css`, `ueber.css` | the shared styles, then one file per area — a style only one area uses goes into that file |

The places a new page is registered:

1. **navigation** — one line in `BEREICHE`: `[tab, name, what a reader finds there]`.
2. **view function** — `function view<Name>()` in the file of its area, starting with
   `pageHead(title, one sentence, was, quelle, lesen)` (one visible sentence, the rest folded); a
   wide table inside `<div class="tscroll">`; handlers set through `.onclick`; a contact through
   `kontaktHtml()`; a new term through `GLOSSAR` + `term()`; no scroll call
   (`placeAfterRender`).
3. **dispatch** — one line in `VIEWS` (`router.js`); the name in `NO_SUB` when the page reads no
   sub-segment, in `DEFAULT_SUB` (`kern.js`) when its default has a name, in `pageKey()` when a
   sub-segment opens a page of its own. A filter or an opened part puts itself into the address
   with `setSub()`.
4. **search index** — the page itself is found by its name and description in `BEREICHE`, and by
   further words (a former name) in `SEITE_WORT`; what it lists goes into `searchIndex()` (type,
   label, key, go), the type into `SUCH_GRUPPEN` (`suche.js`).
5. **legend** — what the four tones mark on the page: `TONEX` in `renderLegend()` (`rahmen.js`).
6. **page check** — its route in `PAGES` of `scripts/check_pages.mjs` (`contrast: true`,
   `open: true`; a list that states its total in a `.sumbox`, see «The automatic page check»).
7. **documents** — the list of views in the docstring of `citygov/present/build_dashboard.py`.
8. **data** — a figure the page shows is computed in `citygov/export/export_json.py`, never in
   the page, and checked by `_summen_pruefen()` when it has parts; its key goes into `REQUIRED`
   (a key every object carries: `missing_keys()`) in `citygov/present/build_dashboard.py`, so
   the page refuses an older export. A new key changes the contract of `data_export.json`: the
   next build raises its minor version and rewrites `schema/data_export.schema.json` and
   `exportvertrag.json` — commit both with the page. Colours and text sizes come from
   `citygov/core/theme.py` only.

**A page that goes** keeps its address: one line in `UMLEITUNG` (`rahmen.js`) leads it to the page
that now answers the question, and one line in `ALTE_ADRESSEN` of `scripts/check_pages.mjs` proves
it. Printed briefings, dossiers and e-mails carry these addresses.

A new file of the page is inlined by a `%%FILE:<name>%%` marker in `page.html`: scripts in the order
they need each other (`kern.js` first, `router.js` last, because it starts the page), styles after
`dashboard.css`.

What catches a missing step: the page check fails when the navigation offers a page that `PAGES`
lacks (steps 1 and 6), on an old address that does not lead where `ALTE_ADRESSEN` says, and on a
listed page that does not draw — «Unbekannte Seite», or less than `MIN_TEXT` (400) characters of
text — (step 3); `build_dashboard.py` stops on a key of `REQUIRED` the export lacks, and
`export_json.py` on a sum that does not add up (step 8). Nothing catches a missing step 4, 5 or 7.

The quick loop while editing the page code, from the repository root (it rewrites
`dashboard.html` from the current `data_export.json`; run `./build.sh` before committing):

```bash
python3 -m citygov load build_dashboard   # dashboard.html, a few seconds
python3 -m citygov load theme --check     # no colour, size or font literal left
python3 -m citygov check-pages            # the page check, about 10 seconds (--only <check>)
```

## Conventions

The ten working rules every loader enforces (the DB is the only place they can
be broken, so the gate `validate_db.py` checks what it can):

1. The catalogue unit is the **service** as modelled in DVSH — one row per DVSH service with its own file or procedure (same-file bundles stay one row, named from DVSH wording); services DVSH has not modelled keep their own row (`in_dvsh=0`); Formulare are its children.
2. **The DVSH modeller and the SHEP portal are read-only sources of truth** — harvested, never written.
3. The unit of a datum is the **atomic part** (Teilfeld), never the composite field.
4. **Proof gates on every machine-written layer**: a citation must exist in an ingested article, an eCH element in the swept catalogue, an eSH code in the draft catalogue, a rule or remedy quote verbatim in the official PDF, a Frist number in that quote; loaders reject the rest.
5. **Never a citation from memory**: what is not in the ingested texts is not cited — it is marked «zu ermitteln».
6. Every citation carries its **verification level**, taken from the article row: «verified» (a federal article read from the official Fedlex text, or an EU article read from the official EU text published by the Publications Office (EUR-Lex/Cellar), when the law was ingested), «Gesetze-PDF» (read from the official law PDF; for cantonal law the Schaffhauser Rechtsbuch) or unverified.
7. **eSH never shadows eCH**: a draft code sits only on a unit eCH does not cover.
8. **Gaps are gaps**: «not researched» never reads as «proven»; «assessed and open» is a different state from «never assessed» (basis_typ, rechtsmittel_status).
9. **Generated files are never edited**; `citygov.db` changes only through loaders (staging → validate → swap) and `./build.sh` rebuilds everything from it.
10. **One computation per figure**: labels, the open points, the «same datum» key, the eCH and legal-basis state of every data point, texts, the Datenstand, the verdicts of the Gestaltung, the party of every data point, the change-impact index, the register map, the «vorbefüllbar» rule with its time rule and the concepts are computed once (`labels.py`, `export_json.py`, `gestaltung_export.py`, `rollen.py`, `wirkung.py`, `register_map.py`, `konzepte.py` — `citygov_prefill.json` and burden.prefillable share `register_map.prefill_punkte`) and read by every surface; the look of every page (fonts, colours, tones, symbols, text sizes) is defined once in `theme.py`.

**Kinds of gate.** The word names four contracts:
- *Integrity gates* — `validate_db.py` and the data-model gates it runs: `gate(conn)` returns a
  list of error strings, `[]` when the data is valid (and `[]` while its tables are absent);
  every loader runs them on its staging copy and swaps only on an empty list. They live in
  `citygov/checks/` and, for a data-model layer, in the module of its layer, registered in
  `citygov/domain/gates.py`. Tests: `VALIDATE_DB` and the class per layer in
  `tests/test_gates.py`.
- *Proof gates* of a loader: they reject an input row they cannot back (an article that is not
  ingested, an element not in the swept catalogue, a quote not verbatim in the PDF) and count it
  as REJECTED; the rows that pass are loaded. They live in the loader under `citygov/load/`; a
  test of one goes in a file of its own under `tests/`.
- *Export gates* — `export_json._summen_pruefen`, `wirkung.pruefen`, `konzepte.pruefen`,
  `gestaltung_export.pruefen` and the wording gate: they raise (or return errors the export
  raises), and the export stops with «ABBRUCH … nichts geschrieben». Tests: `ExportSums` and
  `SelbsttestsDerSchichten` in `tests/test_gates.py`.
- *Build checks* — `theme.py --check`, `export_vertrag.py`, `kennungen.py --pruefen`,
  `validate_db.py` as the last step, the tests and the page check: a command that exits 1 and
  stops the build. Tests: `tests/test_theme.py`, `tests/test_cli.py` and the classes above.

## What each script does

The code lives in the package `citygov/` at the repository root, in six layers
(see `citygov/__init__.py`), each module under its old name:

| Layer | Modules |
|---|---|
| `citygov/core/` | `common`, `labels`, `theme`, `kennzahlen`, `kennungen`, `entfernt` (what reviewed migrations removed, read from `quellen/korrekturen/entfernt_*.json`) |
| `citygov/checks/` | `validate_db`, `registry` (the gates the higher layers add) |
| `citygov/domain/` | `rollen`, `parteiwoerter`, `register_katalog`, `register_map`, `wirkung`, `konzepte`, `gesetz_stand`, `gesetz_titel`, `rechtsmittel`, `wortwahl`, `gestaltung_export`, `gestaltung_text`, `gestaltung_pdf`, `gestaltung_office`, `gates` (the data-model gates `validate_db` runs) |
| `citygov/load/` | every `load_*`, `ingest_*`, `init_*`, `migrate_*` and `apply_*`, `run_begriffe`, `scan_documents`, `scan_gestaltung`, `sweep_ech_xsd`, `build_similarity`, `consolidate_services`, `link_dvsh_eforms`, `propagate_ech_names`, `check_gesetz_stand`, `check_online`, `fetch_rechtsbuch`, `build_gesetze_index`, `extract_law`, `extract_quotes`, `classify`, `commit_proposal`, `auto_draft`, and the command lines `kennungen_cli`, `gesetz_stand_cli` — every loader except three whose write side still shares its module with its gate and its export logic and so lives in domain: `rollen` (`ableiten`, `laden`), `register_katalog` (writes the register tables; `--abrufen` fetches) and the writing run of `register_map` (`main_laden`) |
| `citygov/export/` | `export_json`, `export_llm`, `export_ech_schema`, `export_vertrag`, `backfill_verlauf`, and the command lines `konzepte_cli`, `gestaltung_export_cli`, `register_map_cli` |
| `citygov/present/` | `build_dashboard`, `leitfaden`, `export_dossiers`, `build_index`, `fill_pdf`, and `assets/` (below) |

What a page is made of besides its data is a set of real files under `citygov/present/assets/<page>/`,
read at build time and inlined, so every page stays one file: `dashboard/` (`page.html`, the
template with the page's markers, the scripts and the styles of its areas — the table in «Adding a
dashboard page»), `dossiers/` (`dossiers.css`) and `index/`
(`start.html` for `index.html` and `notfound.html` for `404.html`, filled at their `%%NAME%%`
markers). A template is never named like the page it becomes: `.gitattributes` marks `dashboard.html`,
`index.html` and `404.html` as generated at any depth, and these files are written by
hand. In a template, `%%FILE:<name>%%` stands for the file of that name next to it
(`citygov.present.template()`); a page receives the text of these files unchanged (every line end
read as LF, also from a CRLF checkout), so editing the CSS or the JavaScript means editing these
files. Each is a plain text file that ends with one line end; the one page edge that differs is set
by its generator (`export_dossiers.py` puts an empty line before `dossiers.css`). `theme.py --check` reads them along
with the generators. These files are edited by hand: the banner a built page opens with
(«<!-- GENERATED by scripts/<generator>.py … — do not edit …») is about the page and is written by
its generator, never by a template. Their text, comments included, reaches the built page
unchanged, so correcting a comment changes the page. `tests/test_assets.py` holds the byte rules
(UTF-8 without a byte order mark, no CR, one final line end, no blank first line), `template()` and
`fill()`.

A code comment or a docstring that names `scripts/<name>.py` as the place of some code means the
module `citygov/<layer>/<name>.py` (`python3 -m citygov list` shows the layer); as a command,
`python3 scripts/<name>.py …` stays valid everywhere it is written.

An import goes only to the left of the order core ← checks ← domain ← load / export ←
present, at module level and inside functions, with one exception (the registry trigger,
below); export and present never import load, load never imports export or present. Two
consequences for where code sits:
- The gates `validate_db.py` runs for the data-model layers live in domain (the identifiers'
  in core): each is a `pruefen(conn)` in the module of its layer, never in `load/`, and
  `citygov/domain/gates.py` runs them (`datenmodell_gates()`). Importing the package
  `citygov.domain` adds that function to `citygov.checks.registry`, and `validate_db` imports
  that package once and runs what the registry holds, in the same order as before. That one
  statement, `import citygov.domain` inside `validate_db.datenmodell_checks`, is the registry
  trigger, the one import against the order; checks imports no other domain module. The rule
  for a new gate: it is registered in `citygov/domain/gates.py` and nowhere else — one more line
  in `datenmodell_gates()`, or a function of its own there that imports the gate's module inside
  its body and is passed to `registry.add()` at the end of `gates.py`. A `registry.add()` in the
  gate's own module is never seen: when `validate_db` runs as a script or inside a loader,
  nothing imports that module, so its gate would not run and bad data would pass as valid
  (`tests/test_gates.py` fails on such a call). The contract: `gate(conn)` returns a list of
  error strings, `[]` when valid, and `[]` while its tables are absent.
- What a loader and an export share lives in domain: `cited_laws` (`rechtsmittel`, from
  `load_rechtsmittel.py`), `lade`/`offen` (`wortwahl`, from `apply_wortwahl.py`), the title gate
  (`gesetz_titel`, from `load_gesetz_titel.py`), the party words `PARTY` (`parteiwoerter`, from
  `export_json.py`) and `REGISTER_STDS` (`register_katalog`, from `init_register.py`); the old
  module imports what it still uses from there, under the same names. A command line that needs a higher
  layer than its module lives in that layer as `<module>_cli`: `kennungen.py` (runs the gate)
  and the writing run of `gesetz_stand.py` (reads the PDFs through `extract_law`) in load,
  `konzepte.py`, `gestaltung_export.py` and `register_map.py` (they build the export in
  memory for `--bericht`, the tables and the self-tests) in export.

The file of the same name here is a thin wrapper: every command below
(`python3 scripts/kennungen.py --pruefen`, `python3 scripts/validate_db.py`,
`python3 scripts/run_begriffe.py <dir>` …) takes the same arguments and gives the same
output and exit code; a script that starts another one (`run_begriffe.py`, the ingests,
`scan_gestaltung.py`) still starts it here; and `import common` in a script here gets the
package module (a retired script from `deprecated/` too, once moved back here as its README
says: in `deprecated/` it puts its own folder on `sys.path` and finds no `common`). For the five
commands whose command
line moved up a layer, the wrapper runs `<module>_cli` and an import still gets the module
itself (`import konzepte` gets `citygov.domain.konzepte`).
Only a traceback names the new place: its frames show the file under `citygov/`, and an
export that stops on a failed layer (`export_json.py`, `export_llm.py`) now ends with
`citygov.core.common.LayerError: …` instead of `common.LayerError: …`.

One entry point starts every command (`citygov/__main__.py`, `citygov/cli.py`; from the
repository root, no install): `python3 -m citygov build [--pdf]` (the build,
which `./build.sh` runs), `validate [db]`, `load <name> [args …]` (exactly
`python3 scripts/<name>.py [args …]`, for every name of the table below), `list` (every
command with the first sentence of its docstring, by layer, and the build steps),
`check-pages [args …]` (`node scripts/check_pages.mjs`) and `test [args …]`
(`python3 -m unittest` in the repository root). The package root imports no layer: every
command runs in a process of its own, through its wrapper here. `list` groups a command by
the layer of the code it runs: a `<module>_cli` sits one layer above its module, so `list`
shows `kennungen` under load and `konzepte`, `gestaltung_export` and `register_map` under
export, while the table above names the layer of the module. `build` runs its steps with
`.venv/bin/python3` when it exists; `load`, `validate` and `test` run with the Python that
starts them, so a loader that needs pypdf is started with a Python that has it
(`.venv/bin/python3 -m citygov load scan_gestaltung`, once `pip install -r requirements.txt`
ran there). The plan of the package named the commands `export` and `present` as well; they
were not made: `load` starts every name under `scripts/` — loaders, exporters, page builders
and checks alike (`python3 -m citygov load build_dashboard` builds the page, it loads
nothing) —, and a command of its own per layer would only be a second name for the same
call. The tests live in `tests/`
(`python3 -m unittest`, standard library only, about 45 seconds to two minutes depending on
the machine; one file: `python3 -m unittest tests.test_gates`; `./build.sh` runs them before
the page check):
the layer order (a static scan of every import, also inside functions) and that no package
`__init__` loads `citygov.core.common` on import, every gate on the real
data and on a tampered copy (`validate_db` family by family, `export_json._summen_pruefen`,
`rollen`, `register_map`, `kennungen`, `gesetz_stand`, `gesetz_titel`, and the self-tests of
`konzepte`, `wirkung`, `gestaltung_export`, `gestaltung_text`, `gestaltung_office`,
`gestaltung_pdf`), the registry of the data-model gates (every `registry.add()` in
`citygov/domain/gates.py`, and a fresh interpreter finds exactly the gates of `REGISTERED`),
that the export reads the trend notes from the repository root, the wrappers
(one template; each resolves to its module, runs it as `__main__` with the arguments untouched,
and an import gets the module; every wrapper a loader starts as a subprocess exists),
the two law readers on the line sequences of their known traps (`ingest_laws.articles_text`,
`extract_quotes.spans_aus_zeilen`), the footnotes, page heads and whole articles of
`extract_quotes` (`rumpf`, `xml_spans`, `kappen`),
`theme.check()` and `theme.problems()`, the files under `citygov/present/assets/` (the byte
rules, `template()`, `fill()`, and `node --check` on the scripts, skipped without Node) and
the entry point. They copy `citygov.db` and `schema.sql` into a temporary folder, read-only,
and point `CITYGOV_DB` / `CITYGOV_SCHEMA` there before anything imports `citygov.core.common`
(every other input is read from the repository root); a test tampers only with an in-memory
copy, so no test writes the shared database.

| Script | Purpose |
|---|---|
| `common.py` | Paths (the environment variables `CITYGOV_DB` and `CITYGOV_SCHEMA` move only the database and its schema, `DB_PATH` and `SCHEMA_PATH`, to a private copy — enough to develop or test a loader without touching the shared database. Every other path stays at the repository root: `data_export.json`, `dashboard.html` and `logs/` here, `verlauf.json` (`kennzahlen.py`), `schema/` and `exportvertrag.json` (`export_vertrag.py`), the `citygov_*` exports and `dossiers/`, so an exporter run against a private database still overwrites the shared generated files. The inputs stay there too: `export_json.py` reads `quellen/verlauf_bemerkungen.json`  from the repository root, never from the folder of `CITYGOV_DB` (until 2026-10-07 it looked for it next to the database file, so a private copy elsewhere lost the trend notes without a warning). A private database without the identifier table, or with an older one, fails the identifier gate against the published `data_export.json` unless `CITYGOV_EXPORTE`, read by `kennungen.py`, names a folder of other published files, e.g. an empty one), `connect()`, the shared normalisations (`norm_ascii`, `norm_label`, and `klartext()`, the display form `apply_wortwahl.py` compares against), `pl()`, the local-path guard `assert_no_local_paths()` the exporters run on their output, and `size_txt()` / `net_size_txt()` (the page sizes the dashboard and the start page state) |
| `labels.py` | German labels for every enumerated value, the four status tones (who acts next), the priority tiers and the words of the contact line (`KONTAKT`: «Kontakt (laut DVSH)», «Tel.», «E-Mail», «nicht hinterlegt») — the single source for dashboard, dossiers and exports |
| `theme.py` | The shared look: fonts (system fonts only), colours, the four tones with their tints and symbols, the eSH violet, the six text sizes (12–28 px on screen, 9–20 pt on paper). The three page generators write their `:root` block from it (`css_root()`) and use only `var(--…)`; `python3 scripts/theme.py` prints tokens, contrast table and findings, `--check` (a step of `./build.sh`) exits 1 on a text colour below 4.5:1 on one of its backgrounds, on a colour, size or font literal left in a generator or in its files under `citygov/present/assets/` — a hex, `rgb()`/`hsl()` or named colour (also `%23…` in a data URI and `el.style.color=`), a font size in px/pt/em/rem/% (also `el.style.fontSize=`), a font family — (a literal kept on purpose carries `theme:keep` and its reason in the same line) or on tone names that differ from `labels.TON` |
| `validate_db.py` | Integrity gate every loader runs on its staging copy (FKs, vocabularies, cross-layer invariants, schema.sql coverage of tables, columns and indices, every `form.source_file` an existing file under `formulare/` with a matching `file_type`, every `form_gestaltung` row measured on the current file and equal to its own profile) and the gates of the data-model layers — each `pruefen()` lives in the module of its layer (core for the identifiers, domain for the others), never in `load/`, and the loader imports it from there (as `load/load_gesetz_titel.py` imports `domain/gesetz_titel.py`): `kennungen.pruefen`, `rollen.pruefen`, `gesetz_stand.pruefen`, `register_map.pruefen` (each skipped while its tables are absent; importing them loads no network code and no pypdf), `konzepte.datei_pruefen` (the curated concept file) and `gesetz_titel.pruefen` (the title corrections of `load_gesetz_titel.py` pending or applied, and no law title with the edition line or the footnote marker «*»); since the layer split they run from `citygov/domain/gates.py` (`datenmodell_gates`) through `citygov.checks.registry`, and a new gate is registered there and nowhere else (see «Adding a loader, a gate or a command») |
| `kennungen.py` | Permanent identifiers («Kennungen») for every service, Formular, Datenfeld, Teilfeld, canonical Angabe, law, article and handling rule, in a neutral scheme (`sh:formular:<slug>:feld:<n>:teil:<m>`, `sh:angabe:<eCH-code>:<element>[:<context>]`, `sh:gesetz:sr-<SR>:art-<no>` …; the base address for resolvable URIs is the one constant `BASIS_URI` in `citygov/core/kennungen.py`, an owner decision). Minted once from the natural key, never changed, reused or re-pointed; a renamed field or part keeps its identifier only on evidence a deleted and re-inserted row cannot fake (the same eCH element or eSH key at the same place, or for a field without one the same definition; never the row id), a gone object becomes «entfallen», «abgelöst durch» only from the reviewed `quellen/kennung_abloesungen.json`. The table `kennung` guards itself with triggers, and the registry itself is guarded: no minting into a missing or empty table without `--erstausgabe`, and `pruefen()` reports every identifier the published `data_export.json` carries that the table lacks. Every identifier that is no longer active is published with status, date, reason and successor (`kennungen` in `data_export.json`, `meta.kennungen` in `citygov_llm.json`). A step of `./build.sh` right after `init_register.py` (which renumbers `canonical_attribute`), `--pruefen` again at its end; `pruefen()` for `validate_db.py`, `anreichern()` for the exporters, `aufloesen()` the resolver |
| `export_vertrag.py` | The contract of the seven published exports: the hook `fertigstellen()` (identifiers via `kennungen.anreichern`, then the version stamp) that `export_json.py`, `export_llm.py` and `export_ech_schema.py` call per file, `Vertrag.festschreiben()` (writes `schema/<export>.schema.json` and `exportvertrag.json` only when the structure or a count changed; deterministic), and the read-only check `python3 scripts/export_vertrag.py` at the end of `./build.sh` (version, schema checksum, the file against its schema, the recorded counts) |
| `check_pages.mjs` | The automatic page check at the end of `./build.sh`: opens the built pages in a headless Chrome and fails with one message per finding (see «The automatic page check») |
| `init_db.py` | Create an empty database from `schema.sql` |
| `export_json.py` | `data_export.json` — one computation of every derived figure (divergences, the open points with tier and tone, the `ech_state` and `basis_state` of every data point, Dienststellen summaries, headline figures, the Themen of eCH-0049, labels, Datenstand); also writes today's snapshot to `verlauf.json`. Both files are written only after every gate passed: it stops with «ABBRUCH … nichts geschrieben» when a layer fails, a sum does not add up (`_summen_pruefen`: every figure with parts sums to its total, each Dienststelle adds up and all together equal the canton), `verlauf.json` is unreadable or a naming or basis text says «Datum» without a verdict (see `apply_wortwahl.py`). It also runs the comparison of the Gestaltung (`gestaltung_export.py`: `forms[].gestaltung` and the overview `gestaltung`), whose figures stay out of the headline figures and the open points; `_summen_pruefen` checks that its Formulare per Dienststelle and its number of Formulare are those of `dienststellen_uebersicht` and `forms`. The data-model layers (parties, change impact, register map and «vorbefüllbar», concepts, identifiers) and the figures of the two pages (`_datenmodell`, with the audit sample counted by `_stichprobe`) are computed here as well, see above; none of them enters the headline figures, the open points or the data-standard figures of a Dienststelle — the corrected «vorbefüllbar» count (`burden.prefillable`) only replaces the former count wherever that was shown |
| `kennzahlen.py` | The one definition of the key figures over time (works on a `citygov.db` of any vintage) and the `verlauf.json` reader/writer |
| `backfill_verlauf.py` | One-off: reconstructs past snapshots from the Git history of `citygov.db` (idempotent; a live build's entry of the same day wins) |
| `build_dashboard.py` | `dashboard.html` from `data_export.json` (+ `leitfaden.py`): the page reads every figure and state from the export and computes none itself; it stops on an older export (see «Rebuild every generated surface»). One contact form on every page (`kontaktHtml`), a glossary on «Methode und Quellen» whose terms are explained where they are used, shares with one decimal everywhere, Back/Forward return to the remembered place; the pages, their files and the places a new page is registered: «Adding a dashboard page». The page «Gestaltung im Vergleich» (`#gestaltung`, with shareable section addresses `#gestaltung/all/<gruppe>`, `m-<merkmal>`, `e-<merkmal>`, `kanton`, `dienststellen`, `grenzen`), and the panel «Gestaltung» of each Formular draw only what `gestaltung_export.py` computed, with the layer's own tone texts. The layers of the data model are drawn on «Datenmodell» (`#datenmodell`, sections `parteien`, `konzepte`, `kennungen`, `exporte`, a role `r-<code>`, a concept `k-<code>`), on «Gesetze und Artikel» (`#recht`: the edition of a law and what a change of it concerns, at a law `g-<law id>` or an article `a-<article id>`) and on «Was Register schon wissen» (`#onceonly`, sections `register`, `g-<group>`, `r-<register>`, `beilagen`, `zeit`, `offen`); each Formular has the panels «Parteien» and «Was Register schon wissen» (and «Eine Angabe — ein Element» where it deviates), every law and article its edition chip and a link to `#recht` — all drawn from `datenmodell`, `parteien`, `konzepte`, `kennungen`, `wirkung`, `register` and `vorbefuellung` of the export. It runs after the exports, because the page shows the version `exportvertrag.json` records for each |
| `leitfaden.py` | The rules in plain German (`#rules`, «Umgang mit Daten»); the build refuses if a bullet cites a rule not in the databank |
| `export_llm.py` | `citygov_llm.json` and the `citygov_*.jsonl/json` exports |
| `export_ech_schema.py` | `citygov_ech_schemas.json` — one eCH-shaped exchange schema per Formular |
| `rollen.py` | Parteien und Rollen — whose Angabe each data point is. The controlled role list (26 roles, «Vorschlag», each grounded in the free-text role strings of the naming layer, the Lebenslagen party words and the labels), the parties of every Formular and the assignment of every data point (Teilfeld, or Datenfeld without parts) to exactly one party or to «unklar» with a reason. Stage B1 (`ableiten`, standard library, a step of `./build.sh` after `kennungen.py`) settles what the begriff role, party words in labels and sections and the subjekt settle; stage B2 (`vorbereiten`, `laden`) loads judged verdicts per Formular through proof gates (role from the list, every point exactly once, every quote found in the Formular text, entity type equal to the field's subjekt) and second reviews (`panel_review` kind `partei`). `pruefen()` is the gate validate_db calls; `parteien_anhaengen()` the hook export_json calls |
| `konzepte.py` | The concept layer («Eine Angabe — ein Element»), computed once inside `export_json.py` (standard library only): reads the reviewed `quellen/konzepte.json` (which eCH elements name the same real-world Angabe — Vorname, Strasse, AHV-Nummer …), admits a member only when its data type and its term from the naming layer fit, and per concept × party role (with the kind of the party) names the element at least two thirds of at least 10 data points use as «Vorschlag», otherwise «der Kanton legt fest»; lists the Formulare that use another element and stamps `forms[].konzepte` (the panel «Eine Angabe — ein Element» of the Formular-Ansicht). `pruefen()` checks every count and every deviation against the cells and stops the export when one fails; `datei_pruefen()` is the structural check `validate_db.py` runs; `python3 scripts/konzepte.py` prints the table, `--selbsttest` makes every invariant fire on tampered copies. Not in the headline figures or the Handlungsbedarf (owner decision later) |
| `load_gesetz_titel.py` | Loader for the law titles of 2026-10-05: `--lesen` (pypdf) reads the title block of the PDF each cantonal law's articles were read from (`gesetz_stand.datei`, same SHA-256) and writes `quellen/korrekturen/gesetz_titel_2026-10-05.json` for every title that broke off mid-title, carried the footnote marker «*» or the line «Vom … (Stand …)», and every short title that was the first 40 characters of the title or only «Gesetz»; without `--lesen` it applies that file (standard library, staging → validate → swap, «unverändert» once applied). Its `pruefen()` is part of `validate_db.py`. Not a build step |
| `wirkung.py` | The change-impact index, computed once inside `export_json.py` (standard library only): per law and per article the citations, Datenfelder, data points (atomic units), Formulare, services and Dienststellen that cite it, other places that rest on the article (data rules, remedies, disclosures, outcomes), the edition read (`gesetz_stand`) and the latest currency check (`gesetz_stand_pruefung`), and the union of everything that cites a law with a newer edition. `pruefen()` checks every count against the databank and the export's Dienststellen and units and stops the export when one fails; `python3 scripts/wirkung.py` prints the overview, `--gesetz`, `--artikel`, `--json`, `--selbsttest` makes every invariant fire on tampered copies |
| `register_katalog.py` / `register_map.py` | Once-only through registers («Was der Kanton schon weiss»). `register_katalog.py` holds the catalogue of 18 Swiss registers and official information systems; every holder, content, key and eCH link is a verbatim quote from a source it fetched read-only (Fedlex filestore, the Rechtsbuch interface, agency pages, ech.ch) and stored as a text snapshot under `quellen/register/`; the gate refuses a claim whose quote is not in its snapshot. `register_map.py` maps canonical Angaben (eCH element by id, or eSH key) × entity type to registers, quoted from the register's content source (an element that identifies its party — UID, EGID, E-GRID, Stammnummer, chip number — confirms by itself; a name, an address or a legal form only with a judged subjekt; a rule may demand or exclude a context: the dog database only for a dog, the GWR not for the heating or the areas a permit applies for, the IVZ no ships), names the documents a register issues (term in the quote), records ingested access articles as «kandidat» or «schranke» (never «erlaubt»; an article not yet ingested waits and is reported), and holds `pruefen()` (called by `validate_db.py`; it ends with `zeit_pruefen()`: every pattern of the time rule compiles, every exception element is named by a quoted Einwohnerregister rule, the 37 labelled examples `ZEIT_BEISPIELE` classify as recorded, and the eCH corrections under `quellen/korrekturen/prefill_inhalt_2026-10-05/` are each pending or applied as a whole), `prefill_punkte()` (the one «vorbefüllbar» rule, with which `export_llm.py` writes `citygov_prefill.json`: the Einwohnerregister mark — a quoted rule names the element of a natural person's field — AND the applicant's own Angabe by the party layer AND not mehrdeutig within that party AND the label asks for today's value — the time rule `zeitbezug()`: a label with an earlier, later or changed value («Frühere Wohnorte», «Zivilstand neu», «Änderung …», «seit», «Zuzug») is never filled from the register's current entry, unless the element itself names that value (the 14 elements of `ZEIT_EREIGNIS`, such as the Zuzug date or the date of the civil status); the death date never (`ZEIT_NIE`)), `prefill_korrigieren()` (sets the mark and burden.prefillable, and lists per reason what the former count took in: no quoted register rule, another party, a party not settled, mehrdeutig, another time) and `export_register()` (levels standard / element / bestaetigt per data point and, for the registers of persons and organisations, whose Angaben the confirmed ones are; Beilagen by halter or document term — never a Formular, a number, a figure about the Gemeinde or a creditor's own claim; model estimate per Formular and Themengruppe; run inside `export_json.py`; the register figures count the element, so the time rule governs the prefill only). `--bericht` prints the figures from an export built in memory, `--korrekturen` (pypdf) finds every quote of the correction files again in its Formular text; both write nothing. Standard library only (the fetch imports urllib only when it runs; `--korrekturen` imports pypdf through `rollen.formular_text`); the snapshots are the evidence and belong in the repository |
| `export_dossiers.py` | `dossiers/<slug>.html` per service + `dossiers/index.html` + `dossiers/_repo.js` (the marker a local dashboard probes); `--pdf` for local PDFs. Reads `ech_state` / `basis_state` from the export and stops, writing nothing, when a Datenfeld lacks them (an older export); takes each file name from `services[].dossier_slug` and computes it again with `common.dossier_slug()` when it is missing or not a plain `[a-z0-9-]` name; the contact line reads as in the dashboard; the look comes from `theme.py`; every value written into a page passes `esc()` A full run removes the dossier pages it no longer writes (a service dissolved or renamed) — only pages that carry its own GENERATED marker; the collection «Formulare ohne Service» gets a dossier too, worded as no service, and the index counts services without it. |
| `build_index.py` | `index.html` — the start page of the website served by GitHub Pages (<https://jastephan63.github.io/citygov/>): the dashboard, its three areas, the dossiers — and `404.html` |
| `extract_law.py` | Text of a law PDF (offline; macOS PDFKit via osascript), the ground truth every citation gate maps against |
| `ingest_laws.py` / `ingest_fed.py` / `ingest_eu.py` / `ingest_bigcode.py` / `fetch_rechtsbuch.py` / `build_gesetze_index.py` / `extract_quotes.py` | The law chain (step 1 above); `ingest_eu.py` reads EU acts (level 'eu', CELEX and edition in source_note) from the Publications Office's German XHTML, checked against the download's sha256 |
| `load_dvsh_harvest.py` / `load_shep.py` / `consolidate_services.py` / `apply_consolidation.py` / `link_dvsh_eforms.py` | Service universe from DVSH and SHEP (read-only harvests). Both harvest loaders call `citygov/load/quellen_log.py` (a helper, no command) before they replace their mirror table: it compares the rows the databank held with the rows just loaded and writes what is new, removed or changed (`quellen_aenderung`, one row per DVSH id / SHEP slug, with the changed columns) and one row per harvest (`quellen_abzug`); a harvest already logged is not compared again. `--vorher <date>` names the earlier harvest when the log has none yet. `load_shep.parse()` also reads the action buttons verbatim («Formular», «Online erledigen», «Per E-Mail erledigen», «Zum Angebot» …; the Formular link is the «Formular» button) and the sh.ch files a page links |
| `load_portal.py` | The live portal services.sh.ch, the production site of the SHEP template, harvested read-only into `../SHEP/live-<date>/` (`pages/<slug>.html`, one plain GET per slug of the overview `/de/services`; `links/manifest.json` with the sha256 of every sh.ch file the pages link, each fetched once) and parsed with `load_shep.parse()` into `portal_service`: action buttons, asset files (sha256), linked sh.ch files (sha256), the sections. Matched by the DVSH slug; a slug the DVSH harvest does not know is matched to the SHEP page it replaced only when that slug is gone from the portal and title and teaser are equal (`zuordnung`). The harvest log records it as source 'Portal' (`quellen_log.py` widens the source check of an older databank). `quelldokumente.live()` computes per Formular `forms[].live` (`datei_live` the portal offers these bytes / `inhalt_live` / `neuere_live` / `aeltere_live` a judged edition / `service_live` only the service page / `nicht_live`), `services[].portal` and `quellenabgleich.portal` (live vs. SHEP pages, what does not fit on a live page); `_summen_pruefen` checks that the states sum to the Formulare. `--services <file>` takes the reviewed mapping of pages the DVSH harvest did not know (renamed, merged, new service); once a later DVSH harvest models such a page itself, DVSH wins — the run says so, and stops only when DVSH names another service than the review did. Idempotent |
| `harvest_portal.py` | Harvests the live portal services.sh.ch read-only (plain GETs, one at a time with a pause) into `../SHEP/live-<date>/`: `seiten` — the overview `/de/services`, every service page, the files on sh.ch they link (`links/manifest.json`; a rerun keeps what is saved and fetches only what is missing); `online` — the targets of «Online erledigen» (`online/ziele.json`), the migrationsamt.sh.ch pages, the documents they and the other target pages link (on sh.ch also the files the page embeds in `CONTENT_LIST_DATA`) and the documents the link annotations inside the Hilfsblatt PDFs point to (`online/dateien/manifest.json`, needs pypdf). Stops when most requests fail (network, certificates) |
| `capture_eforms.py` | Opens the eForms behind the live portal's «Online erledigen» READ-ONLY and saves what a visitor sees for `load_online.py`: `ziele` collects every eforms.sh.ch form (aforms2web AFS) the buttons and the migrationsamt.sh.ch pages reach, with its canonical start URL (a stale session link reduced to its original request); `abrufen` opens each like a browser — start page, the JavaScript-detection redirect and one «Weiter» only where the first page shows no data control, with nothing but the page's own hidden fields — one request per second, each step saved with the number of visible controls. Never types, ticks, uploads or sends (owner rule of 2026-11-03) |
| `load_online.py` | The targets of the live portal's button «Online erledigen» (87 pages on 2026-11-03), harvested read-only into `../SHEP/live-<date>/online/` — the owner's rule «it is important we do not actually submit any of these forms online»: every eForm (eforms.sh.ch, aforms2web AFS) is opened like a browser, «Weiter» is pressed only where the first page asks for nothing, nothing is typed, ticked, uploaded or sent. Facts (name, steps, visible fields) come from the saved pages; the judgements (what a target is, which Formular of the databank or which linked document is the same form) from the reviewed `quellen/dokumente/online_<date>.json`. Writes `online_ziel`, `online_formular`, `online_formular_seite`, `online_datei` (the documents the intermediate migrationsamt.sh.ch pages and their Hilfsblätter link, each fetched once, `dateien/manifest.json`); a document a Formular now holds is linked to it. Gates: vocabularies, every eForm/button of the evidence in the harvest, a named form exists, a named document is one of the harvest's. `quelldokumente.live()` turns it into `services[].online`, the live state «live als Online-Formular» and `quellenabgleich.portal.online`. `--shch <manifest>` adds documents fetched from a sh.ch page a live page names (2026-11-05: the 12 files of «Steuerformulare Juristische Personen», the page the live service «Download Steuersoftware für juristische Personen» points to), `--korrekturen <file>` the reviewed list of what is wrong on the live portal (a button without target, to the wrong Formular, unreachable, a stale session link, an older edition, a link that serves another file) with the right target and the evidence → `portal_korrektur`, shown per service and on #abgleich as «Was auf services.sh.ch zu korrigieren ist»; the portal itself is never changed. Gates also: the slug is a live page, the right Formular exists, every correction has a finding, evidence and a right target or hint. The service of a page is the one `load_portal.py` ties it to now (not the one known at harvest time). Idempotent |
| `migrate_2026_11_03.py` | Harvest-log entries that a parser error produced, not the source (`quellen/korrekturen/quellen_log_2026-11-03.json`): the field is taken out of the logged row, a row left without a field goes. Idempotent |
| `load_dvsh_abgleich.py` | Why the DVSH model lacks a service or Formular the databank holds, and whether the databank is right to hold it so (owner request 2026-11-26): each service without a DVSH model row and each Formular whose file no DVSH model offers, judged against the full DVSH harvest (all models incl. drafts and the trash, the earlier harvests, files and sha256), the June 2026 collection and the row's history; a sceptical second review re-searched each for a missed DVSH match. Writes `dvsh_abgleich` (reason, verdict ja/nein/teilweise/unklar, finding, evidence, proposal, DVSH id, target service). Gates: vocabularies, the item exists, a named DVSH id is a model of the harvest or one a logged harvest removed, the target service exists, finding and evidence written out. `quelldokumente.dvsh_abgleich()` shows the reason on every page without the DVSH mark and the summary with the stated definitions (`labels.DEFINITION`) on #abgleich. Idempotent |
| `load_dokument_urteile.py` | The files DVSH, SHEP and the live portal offer that no Formular holds (by sha256): what each is, judged from its content by a panel with a sceptical second review — Merkblatt or other Begleitdokument, the same / an older / a newer edition of a held Formular, a Formular not yet held — with verbatim evidence; rebuilt from `quellen/dokumente/urteile_*.json` (gates: a file a DVSH/SHEP/live-portal row names, vocabularies, an existing Formular for an edition verdict). `citygov/domain/quelldokumente.py` (standard library only, called by `export_json.py`) computes from it and from `form.file_hash` the state of every file per service (`services[].dokumente`), the changes of the latest harvests (`services[].aenderungen`) and the overview `quellenabgleich` — page «Abgleich DVSH, SHEP & Live» (`#abgleich`), the block «Dateien laut DVSH, SHEP und Live-Portal», the change line and the live-page line of every service page, the live badge of every Formular |
| `load_uebernahme.py` | The Formulare DVSH, SHEP and the targets of the live portal offer that the databank did not hold, from a reviewed plan (a plan entry may name the harvested file under `pfad`) (`quellen/dokumente/uebernahme_<date>.json`): each harvested file is checked against its sha256 and copied into `formulare/`; a new Formular gets its row under the service the plan names (by DVSH id), with the title as printed, the channel the DVSH model records and its provenance in `form.dvsh_match`; a newer edition swaps the file of the held Formular (its fields and curated layers stay; the old file, its Gestaltung row and its currency verdict go). Idempotent |
| `migrate_ausgaben_2026_10_28.py` | Carries the fields of the Formulare whose newer edition arrived on 2026-10-28 over to the new edition, from the reviewed ports in `quellen/dokumente/ausgaben_2026-10-28.json` (or the ports file given, e.g. `ausgaben_2026-11-03.json`): kept fields keep their id and every curated layer, changed ones take the new label, type, options or parts (a kept part keeps its row and eCH element, no id moves), dropped ones go with what hangs on them (a Beilage only loses its link), new Angaben are added. Idempotent |
| `load_sensitiv.py` | Which fields are besonders schützenswerte Personendaten (`data_field.sensitive`, one key of `labels.SENS`), from a panel with a sceptical second review (`<dir>/out_*.json`); never overwrites a field that already carries a category |
| `migrate_2026_10_28.py` | The service level of the harvests of 2026-10-28 (`quellen/korrekturen/dvsh_abzug_2026-10-28.json`): the service DVSH deleted, the new DVSH service that duplicated an existing row (merged; DVSH title kept in `name_alt`), the row split back into its own Formular's service and the DVSH service, and the Themengruppen of the new services (replacing the loader's mark «noch nicht zugeordnet»). Idempotent |
| `classify.py` / `ingest_new.py` / `load_data_fields.py` / `init_subfields.py` | Formulare and their fields |
| `scan_documents.py` / `init_verfahren.py` / `load_verfahren.py` / `build_similarity.py` | Verfahren layer and Duplikat-Radar |
| `scan_gestaltung.py` (+ `gestaltung_pdf.py`, `gestaltung_office.py`, `gestaltung_text.py`) | Gestaltung: how each Formular with a file looks and is presented, as measured facts in `form_gestaltung` — fonts, sizes, colours, the accessibility facts the file carries, printed phone numbers and e-mail types, edition mark, page numbers, sender; what cannot be measured is NULL with the reason, no verdict is stored. The three modules measure a PDF, a Word/Excel file and the text lines (each runs its self-test when started without arguments); `scan_gestaltung.py` runs those self-tests, measures every file and writes only rows that changed (idempotent; method `gestaltung-2`, raised whenever a measuring module returns something else for an unchanged file). Needs pypdf — run it with a Python that has it — and is not part of `./build.sh`: the build imports only `gestaltung_text.py` (standard library only, through `gestaltung_export.py`), never `gestaltung_pdf.py`, `gestaltung_office.py` or `scan_gestaltung.py` |
| `gestaltung_export.py` | The comparison of the Gestaltung, run inside `export_json.py` (standard library only): reads `form_gestaltung` and judges every Formular in 21 Merkmale against the practice of the measured Formulare — a value shared by at least two thirds of them, with at least 30 measured; without one no Formular is the outlier, and the Merkmal carries one open decision of the canton. Accessibility counts as machine-checkable Mindestmerkmale only. Returns `forms[].gestaltung` (per Formular: verdict, value, practice and detail sentences per Merkmal; for an eFormular only the mark that it has no look of its own) and the overview `gestaltung` (groups, Merkmale with their distribution and verdict counts, open decisions, Dienststellen, limits of the measurement, the layer's own labels and tone texts). `pruefen()` holds its invariants (verdict counts add up to the Formulare, every list equals its count, the open decisions a Formular counts are those whose lists name it, the Dienststellen add up to the canton — Abweichungen and Lücken apart —, each door figure of the page equals its source, no «@», no local path, no document title that looks like a person's name) and stops the export when one fails. Numbers are written with a decimal point, as everywhere on the dashboard; a decimal comma that an older run of the measurement stored is read the same way. `python3 scripts/gestaltung_export.py` prints the overview, `--form <id>` one Formular, `--json` both results, `--selbsttest` makes every invariant fire on tampered copies |
| `load_ech_map.py` / `load_subfield_ech.py` / `load_ech_verdicts*.py` / `load_ech_gaps.py` / `propagate_ech_names.py` / `load_esh.py` / `sweep_ech_xsd.py` | Standards |
| `load_field_legal.py` / `load_basis_typ.py` / `load_subjekt.py` / `load_data_rules.py` / `init_register.py` / `load_register.py` | Law layer per field, rules, register |
| `load_rechtsmittel.py` / `load_rechtsmittel_verdicts.py` / `load_panel_reviews.py` | Remedies and second opinions |
| `apply_panel.py` | The glue of an intake: turns each reviewed panel output (first judgement + sceptical second review) into the evidence files under `quellen/dokumente/panel_<date>/` and runs the loaders of that layer — `felder` (load_data_fields, init_subfields --nur-neue, propagate_ech_names), `ech` (load_ech_verdicts_new --nur-offene per Formular), `verfahren` (load_verfahren and load_register --nur), `recht` (load_field_legal, load_basis_typ, load_panel_reviews, load_sensitiv; stops on a «Datum» text not listed as «behalten»), `ersetzen` (folds a completion or an Angleichung into a record by field id), `subjekt` (load_subjekt), `rechtsmittel` (load_rechtsmittel_verdicts, load_panel_reviews, load_rechtsmittel; stops on a reason over 400 characters or with internal review wording). Shapes and instructions: `docs/pruefprotokoll.md` |
| `load_themenkatalog.py` / `run_begriffe.py` (+ `load_begriffe.py`, `load_pruefart.py`, `load_vorschlag_check.py`, `load_begriff_konsistenz.py`, `load_begriff_rollen.py`, `load_themen.py`, `load_korrekturen.py`) | Naming («Eine Angabe, ein Name») and Themengruppen |
| `check_online.py` / `load_currency.py` | Is our copy still the current edition? |
| `gesetz_stand.py` | Loader: per law the edition («Stand») the databank read its articles from, from evidence only — the Stand recorded when the articles were read (`article.last_checked`, `law.last_checked`, `law.source_note`), the Stand printed in the head of the PDF the loaders read (cantonal: the file of `inventory/gesetze_index.json`, as `ingest_laws.py` and `extract_quotes.py` pick it; federal: `../Gesetze/Bund/<SR>.pdf`), and how many cited article texts occur in that file. All sources agree → `belegt`; they disagree → `widerspruch`, none → `unbekannt` (Stand NULL, reason in `grund`). Writes `gesetz_stand` (idempotent; «nichts zu tun» leaves `citygov.db` untouched). Its `pruefen(conn)` is the gate `validate_db.py` runs on `gesetz_stand` and `gesetz_stand_pruefung`; a row whose `basis` no longer matches the databank is stale (shown «veraltet», renewed by the next run), never an error. Needs macOS PDFKit; `--trocken`, `--zeigen <law>`, `--pruefen` |
| `check_gesetz_stand.py` | Loader (network, read-only GETs): asks the Schaffhauser Rechtsbuch (`rechtsbuch.sh.ch/api/de/texts_of_law/<SHR>`, the interface of `fetch_rechtsbuch.py`) and the Fedlex SPARQL endpoint (consolidations of the act under the SR number) for the edition in force, one request per law, 1.5 s apart, and writes one dated row per law into `gesetz_stand_pruefung`: aktuell, neuer_stand (with the number of newer editions), aufgehoben, stand_unbekannt, nicht_gefunden, nicht_pruefbar, fehler or unklar, plus editions already published for later. Lists the laws with a newer edition by number of citations; re-reads no article and changes no citation. `--roh <dir>` keeps every answer, `--aus <dir>` re-runs from kept answers, `--nur`, `--trocken`, `--liste` |
| `fill_pdf.py` | Writes given answers (a JSON file: Datenfeld or field label -> value) into a copy of an official PDF with form fields (needs pypdf); lists what it could not place, never changes the original |
| `commit_proposal.py` / `auto_draft.py` | The retired 2026-06 auto-draft layer, kept because `ingest_new.py` imports it (it drafts the rows of a new file and copies the file into `formulare/`); `auto_draft.py` itself no longer runs as a command (a re-run would overwrite curated rows). Its field drafts are not exported, and its per-service notes reach `citygov_llm.json` only as legacy `findings` |
| `migrate_2026_09_26.py` | One-off, idempotent corrections from the 2026-09-26 quality check |
| `migrate_2026_09_27.py` | One-off, idempotent: one service row per DVSH service with its own file; same-file bundles named from DVSH wording; duplicate form 475 removed |
| `migrate_2026_10_05.py` | One-off, idempotent correction of 2026-10-05: removes the two article rows that are ingest artefacts (a footnote or Amtliche-Sammlung list as «heading», no text, nothing cites them, the real article with the same number is its own row), gated on law, number, heading, the real row and every foreign key; evidence in `quellen/korrekturen/artikel_artefakte_2026-10-05.json` |
| `migrate_2026_11_05.py` | One-off, idempotent correction of 2026-11-05: removes six article rows of the Steuergesetz (SHR 641.100) and its Verordnung (SHR 641.111) that are wrapped lines of the law text beginning with a reference to another article («Art. 24a des Bundesgesetzes …», «§ 28 der Vollzugsverordnung …», the heading line «Art. 78 und 79», three «Art. N … StG» lines in the Verordnung, which counts «§»), gated on law, number, heading, empty text, every foreign key, the line in the PDF text and the full-text reader of `ingest_laws.py` not reading it as an article; evidence in `quellen/korrekturen/artikel_artefakte_2026-11-05.json` |
| `migrate_2026_11_05b.py` | One-off, idempotent correction of 2026-11-05 for the other cantonal laws, after `ingest_laws.py` for all of them: re-judges the citations of the eight article rows that are wrapped cross-reference lines (EG ZGB «Art. 26d» → Art. 269d / Art. 266l and 298 OR, PolV «Art. 27a»/«Art. 27» → Art. 27a / Art. 27 PolG, GesV «Art. 42» → Art. 430 ZGB, Pflegekinderverordnung «Art. 14» → § A1a-2 for the Beilagen; dropped where the field already cites the provision the line stands in or the right one is not ingested — KLV, Art. 25a KVG), moves Rechtsmittel rule 87 to § 27 PolV, then removes the 112 rows the full-text reader does not read (cross-reference lines, repealed articles). Gates: rows, fields and rule as recorded, targets ingested and holding the recorded quote in their PDF text, no field loses its last citation, the PDF line or «…» for every removed row, the reader does not read it, nothing refers to it; evidence in `quellen/korrekturen/artikel_artefakte_2026-11-05b.json` |
| `migrate_2026_11_27.py` | One-off, idempotent: the owner's decision of 2026-11-27 on the rows the DVSH comparison of 2026-11-26 judged to be no service of their own (reasons kein_eigener_service, intern, dvsh_anders_geschnitten, duplikat, veraltet; service 74 stays): adds `service.art` ('service' / 'sammlung') and the one row «Formulare ohne Service»; moves a Formular whose procedure is known under that service (14), the others into the collection (19); dissolves the emptied rows (35; a merged row's SHEP page and harvest-log rows follow its target). Gates: the Formular sits under the recorded row, the target exists, is a service and is not dissolved; a dissolved row holds no Formular, DVSH model, live page or online target. Evidence `quellen/korrekturen/formulare_ohne_service_2026-11-27.json`; the identifiers of rows with a target are «abgelöst» through `quellen/kennung_abloesungen.json` |
| `migrate_2026_11_27b.py` | One-off, idempotent: the owner's decision of 2026-11-27 «We only want the current up to date services and Formulare» — removes the 20 Formulare of `quellen/korrekturen/entfernt_2026-11-27.json` (3 expired consultations, 2 from Thurgau, 9 older editions, 6 no longer offered) with every row on them, their fields and parts, and the 4 services left with neither a Formular nor a DVSH model. First carries over what only an older edition holds and that is valid for the newer one (363 -> 361: the Beilagen from the DVSH Unterlagen, the outcome with its remedy verdict); points the eForm counterpart at the reviewed value of `online_2026-11-26.json`; the inventory row of an older edition's file points at the newer edition, otherwise goes; a naming proposal whose term stood only on a removed Formular goes with its element's label verdicts (kept in the evidence). Gates: Formular under the recorded service with the recorded file; the newer edition exists and stays; a dissolved service has no other Formular and no DVSH, SHEP, live or online row; the dropped naming proposals are exactly the listed ones; nothing still points at a removed row. Older-edition identifiers are «abgelöst» through `quellen/kennung_abloesungen.json` |
| `migrate_2026_11_27c.py` | One-off, idempotent: the owner's decision of 2026-11-27 to re-judge the citations of Polizeigesetz Art. 26 (private Grossveranstaltungen) on the six security-service Formulare 210, 211, 217, 224, 225 and 227 — all 40 fields, from the adjudicated panel result `quellen/korrekturen/zitate_polg26_2026-11-27.json` (judge per family of sibling Formulare, sceptical review, harmonisation; panel in `quellen/dokumente/panel_2026-11-27/recht/polg26/`). Applies `migrate_2026_11_05c.pruefen()`/`anwenden()`: the field is the recorded one, an added citation is an ingested article whose official PDF text holds the recorded quote, a field without a citation has basis_typ aufgabe/ohne with a reason. Then `extract_quotes.py` and `gesetz_stand.py` |
| `migrate_2026_11_30.py` | One-off, idempotent: the owner's strict review of 2026-11-30 («Make sure they are actually part of a service … a stricter view of what formulare are modelled», «When in doubt, do what the DVSH does»; decisions of 2026-11-30 and 2026-12-01, `docs/bereinigung_2026-11-30.md`). From `quellen/korrekturen/entfernt_2026-11-30.json` and `einordnung_2026-11-30.json`: carries over what a duplicate holds for the same file (purpose, publisher, recipients, online check — field citations recorded, not carried over), removes 12 Formulare (with `migrate_2026_11_27b.entfernen`) and 10 service rows, creates the three categories (`service.art = 'sammlung'`) and the row «Meldungen an die Heimaufsicht», moves 24 Formulare under their procedure and 32 into a category, writes `form_einordnung` (whose procedure, the supported procedure, the strict verdict; the 77 DVSH notes), corrects the office of the EU social-insurance rows, dissolves 35 rows (merged rows' SHEP pages follow their target) and the old collection. Gates: every Formular and row where the evidence says; a duplicate holds the same file as the one that stays; targets are services that stay; a removed row holds nothing else and has no DVSH, live or online row; the dropped naming proposals are exactly the listed ones; nothing points at a removed row. Merged rows and duplicates are «abgelöst» through `quellen/kennung_abloesungen.json` |
| `migrate_2026_12_13.py` | One-off, idempotent: the owner's decision of 2026-12-13 on the DVSH comparison («the legal grundlagen in the DVSH should be treated as correct … fix in the suggested order», «only our dashboard should change»; `docs/abgleich_2026-12-13.md`), phase 1 from `quellen/korrekturen/abgleich_2026-12-13.json`: service names = DVSH title (former name in name_alt), offices = DVSH office (new office rows with the DVSH contact), in_dvsh=0 where no harvest holds a model, Formular titles and stale notes, the online check of 251, the DVSH mark by address (`form_dvsh_verweis`, read by `quelldokumente.marken()`), Beilagen added / corrected / removed, the decisions on Formulare 151 (own service row «nicht im DVSH»), 435 (removed as the same pages as 425, with `migrate_2026_11_27b.entfernen`; `entfernt_2026-12-13.json`) and 426 (stays), the proposals of 26.11. marked «umgesetzt». Gates: every «vorher» is today's value; a DVSH link by address stands in the DVSH row or in the harvest's asset manifest with the Formular's sha256; a Beilage traces to an attachment field, to load_verfahren's gate (`beilage_quellen`, `rueckfuehrbar`) or contiguously to the Formular's file text (`--pruef-beilage FORM SOURCE TEXT` runs that gate alone, read-only); a removed Formular's pages equal the kept one's; the DVSH tables `dvsh_service` and `dvsh_organisation` hash the same before and after, or nothing is swapped. A Beilage to correct or remove is found by id or, after `load_verfahren.py` re-created it, by (Formular, former wording), so a re-run applies again. The identifiers of 435 are «abgelöst» by 425 through `quellen/kennung_abloesungen.json`. Needs pypdf |
| `migrate_2026_12_13b.py` | One-off, idempotent: phase 3/2 of the owner's decision of 2026-12-13 («the legal grundlagen in the DVSH should be treated as correct and we need to adjust the dashboard accordingly»), after the law intake of phase 3a: per data field the citations to remove and to add, the basis_typ of a field left without an article (aufgabe / ohne / offen, or none = «zu ermitteln» when the governing law is not ingested), a sensitive category where none is set, from `quellen/korrekturen/zitate_abgleich_2026-12-13.json` (panel of a first judgement and a sceptical second review per pack; raw records in `quellen/dokumente/panel_2026-12-13/recht/`). The evidence was re-checked on 2026-12-14 after the 43 federal article tables were completed (every added citation, every field without one, the confirmed findings of an adversarial review; checker + sceptical second review per pack, raw records in `quellen/dokumente/panel_2026-12-13/recht_nachpruefung/`). Gates: the field is the recorded one; a citation to add is one ingested, verified article whose text in the official file holds the recorded quote (cantonal PDF via the full-text reader; federal: only the article in the Fedlex XML of the edition held, where the law has an XML file — a repealed or missing article carries no text; the PDF text, incl. a number line with its Fedlex footnote mark glued on, only for a law without one; the Cellar XHTML for EU law; U+2011 hyphens compare as «-»); a citation to remove names an ingested article or one listed in `bereinigte_artikel` (stale articles no field cites any more after the re-check); «zu ermitteln» only with `gesetz_fehlt` naming no law row in any form (SR/SHR/CELEX number, short title as a word, full title); a reason saying «Datum» must be kept as a calendar date in `quellen/wortwahl_datum.json`; the DVSH tables hash the same before and after. The second review of each changed field is written to `panel_review` (kind 'basis'); the corrections of the final review (`quellen/dokumente/panel_2026-12-13/recht_endpruefung.json`) are part of the evidence file. `--pruefen` runs the gates only. Then `extract_quotes.py`, `gesetz_stand.py`, `load_rechtsmittel.py`. Needs pypdf |
| `migrate_2026_12_14.py` | One-off, idempotent: after the 43 federal laws read only from their PDF were re-read from the Fedlex XML of the edition held (phase 3c, `quellen/gesetze_2026-12-14/fedlex_manifest.json`; 35 PDFs replaced by the file Fedlex serves for that edition), rules whose stored quote the new PDF lacks: two data rules of the AHVV (Art. 70, 209 — the old file, stamped «Stand am 1. Januar 2025», still had wording replaced on 1.1.2024) and seven remedy rules (same sentence, other glued footnote mark), from `quellen/korrekturen/regelzitate_2026-12-14.json`. Gates: the rule is the recorded one (law, article, «vorher» or already «nachher»); the new quote stands in the law's local PDF text as `load_data_rules.py` / `load_rechtsmittel.py` check it; a remedy rule's Frist still stands in its quote; the DVSH tables hash the same before and after |
| `migrate_2026_12_13c.py` | One-off, idempotent until Formular 74 is read afresh (since then a rerun stops at its gates): decision D513 of 2026-12-13 — the Spitex edition of the «Berichtsformular Ausbildungsoffensive», demanded by DVSH 202 as a mandatory document with its own step, becomes its own Formular under service 513 (taken over first by `load_uebernahme.py quellen/dokumente/uebernahme_2026-12-13.json`, found here by its file_hash): its office, document 78 moved to it, Formular 74 (Spitäler/Pflegeheime) gives up the Spitex subfields 5222/5226, their party rows and points of its B2 verdict, the Spitex widgets and organisations of fields 3854/3856/3862; dvsh_abgleich: 74 «umgesetzt» and a verdict row for the new Formular (`quellen/korrekturen/spitex_D513_2026-12-13.json`). The legacy form_field/field_mapping rows stay. Gates: every «vorher» is today's value; the DVSH tables hash the same before and after. Then the fields and layers of the new Formular, and only then `kennungen.py` (with the «abgelöst» entries in `quellen/kennung_abloesungen.json`) and `./build.sh` |
| `migrate_2026_12_14b.py` | One-off, idempotent: decision D513, Angleichung of 2026-12-14 — the cited fields of the Spitex edition 602 of the «Berichtsformular Ausbildungsoffensive» get basis_typ «artikel» (reason cleared, no_basis 0, as in `migrate_2026_12_13b.py`) and the second opinion on the new basis in panel_review; `load_field_legal.py` writes citations only (`quellen/korrekturen/d513_basis_2026-12-14.json`, ten fields; the eleven entries for the then fields of Formular 74 were applied and removed when the final review had 74 read afresh). Gates: field, Formular and name as recorded; its citations exactly the panel's; state «vorher» or already «nachher» (a reason that `migrate_2026_12_14c.py` records as corrected counts as done); review reason ≤ 380 characters without «Datum»; the DVSH tables hash the same before and after |
| `migrate_2026_12_14c.py` | One-off, idempotent: the final review of decision D513 (`quellen/korrekturen/d513_endpruefung_2026-12-14.json`: every confirmed finding and what became of it, then the corrections, each with its value before and after) — on Formular 602 the review reasons cut at an abbreviation, the definition of «Einrichtung», the purpose, the formats the field loader had cut at 80 characters, two format codes «money.chf», the eSH elements the same Angabe carries on 74; the proposed term and three label rows of eCH element 6244 (the old term was a label only the old 74 bore); the naming verdicts of element 6473 removed (they judged a person's workload, since mapped elsewhere); service 74 «umgesetzt». Runs BEFORE Formular 74 is read afresh (validate_db refuses a proposed term no field bears). Gates: state «vorher» or already «nachher»; reasons ≤ 380 characters, without «Datum», not ending in an abbreviation (`tests/test_grund_gate.py`); an eSH code from the draft catalogue on a unit without an eCH standard; a term or label that a unit with that element bears; the DVSH tables hash the same before and after |
| `migrate_2026_12_14d.py` | One-off, idempotent: Formular 74 after its re-read of 2026-12-14 (`quellen/dokumente/panel_2026-12-14/formular_74/`) — the kinds and gates of `migrate_2026_12_14c.py` from `quellen/korrekturen/d513_formular74_2026-12-14.json`: basis_typ «artikel» with its second opinion for the cited fields, one definition reworded as on 602, the verdict on the pair 74/602 of the Duplikat-Radar (needs `build_similarity.py` first); its list esh is empty — `propagate_ech_names.py` took over 602's eSH elements by name when 74 was reloaded |
| `migrate_2026_12_14e.py` | One-off, idempotent: owner decision of 2026-12-14 — the guided forms (a prototype page with questionnaires for 55 Formulare) and the synthetic example vault leave the project; drops the table `formflow`, the only trace of them in `citygov.db`. Gates: no foreign key points at it; every row of every other table and the definition of every other table, index and trigger hash the same before and after, the DVSH tables also on their own |
| `migrate_2026_11_26.py` | One-off, idempotent correction of 2026-11-26: the 19 `form.dvsh_match` texts that named the databank's service id after «DVSH» instead of the DVSH id (found by the quality check of 2026-11-26, second-reviewed), gated on the form's service, the old number being that service id and not one of its DVSH models, the new number being a DVSH model of it; evidence in `quellen/korrekturen/dvsh_match_ids_2026-11-26.json`. Also restores 44 values of `dvsh_service.match_kind` that reruns of `load_dvsh_harvest.py` had overwritten with «kept» (gated on the model still linked to the recorded service); evidence in `quellen/korrekturen/dvsh_match_kind_2026-11-26.json` |
| `migrate_2026_11_05c.py` | One-off, idempotent correction of 2026-11-05: the fields of Formulare 275 (Vollständigkeitserklärung zur Jahresrechnung) and 280 (Formularsatz Jahresrechnung Zweckverband/Gemeinden) whose citations rested on GG Art. 73 (Abs. 1–2 repealed since 2018), re-judged by a panel with a second review: GG Art. 73 out everywhere; FHG Art. 10/40, GG Art. 53/67/68/107 where they govern the field; the cover-sheet contact persons «aufgabe» (no_basis=1, second review in panel_review 'basis'). Gates: field as recorded, targets ingested and holding the recorded quote in their PDF text, a field without a citation has basis_typ aufgabe/ohne and a reason without «Datum»; evidence in `quellen/korrekturen/zitate_gg73_2026-11-05.json` |
| `migrate_2026_10_01.py` | One-off, idempotent corrections from the clean-up of 2026-10-01: `file_type` of the Word Formulare, the `ech_herkunft` column, the eCH-0147 XSD pin, the auto-draft placeholder descriptions cleared, names stored in composed Unicode (NFC), the file compacted so the cleared texts are gone from it; checks that no exported column holds a local path |
| `apply_wortwahl.py` | Reader wording: in everyday German «Datum» is a calendar date, so the databank's own naming and basis texts say «Angabe» where they mean a piece of data. Applies the reviewed whole-text rewrites of `quellen/wortwahl_datum.json`; runs last in `run_begriffe.py`; `export_json.py` stops on a naming or basis text that says «Datum» without a verdict there |
| `deprecated/` | Retired tools, kept for the record (see its README for what replaced each) |
