# Maintaining citygov — start here

This is the guide for whoever keeps the databank and the dashboard running. `README.md` explains
what the data means and how it is verified; `scripts/README.md` lists every command in its order;
`quellen/README.md` lists every evidence file; `docs/pruefprotokoll.md` keeps the review protocol
of an intake. This file says how the work is actually done, what must never be done, and what is
still open (state of the handover, 2026-11-05).

## 1. The one rule behind everything

The consumer of this data is an administration and a program that will act on it. A wrong
statement is worse than a gap: **a gap stays a gap** («zu ermitteln», «offen», «unbekannt»), every
claim has its evidence, and nothing is typed from memory.

## 2. Setting up

* **Machine.** macOS. The law readers use PDFKit through `osascript` (`scripts/extract_law.py`)
  and Word Formulare are read with `textutil`; on another system `ingest_laws.py`, `ingest_fed.py`
  (from a PDF; from the Fedlex XML it reads anywhere), `gesetz_stand.py`, `load_data_rules.py`,
  `load_rechtsmittel.py`, `load_themenkatalog.py` and the migrations that read law text find no
  text (`extract_quotes.py` reads the cantonal PDFs with pypdf). The build itself
  (`./build.sh`) runs anywhere with Python 3.11+.
* **Python.** One virtual environment with the pinned packages:
  ```bash
  python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
  ```
  `build.sh` uses `.venv/bin/python3` when it exists; run the loaders with the same interpreter
  (`.venv/bin/python3 scripts/<name>.py …`). The versions in `requirements.txt` are the ones the
  measurement of the Gestaltung was tested with (`scan_gestaltung.py` runs a self-test and stops
  under another pypdf). A Python from python.org has no certificates for HTTPS until its «Install
  Certificates.command» has run. `harvest_portal.py` then stops (`seiten`: «ABBRUCH: /de/services
  antwortet None», `online`: «die meisten Abrufe scheiterten»); `capture_eforms.py abrufen` does
  NOT stop — it writes the error into each `eforms/<id>/meta.json` and `capture_log.json` and exits
  0, so check `capture_log.json` for `"ok": false` before judging.
  For a single run, `SSL_CERT_FILE=<pem>` works (`security find-certificate -a -p
  /System/Library/Keychains/SystemRootCertificates.keychain > roots.pem`).
* **Page check.** Node 16+ and a local Chrome, Chromium or Edge; without them the last build step
  is skipped and the build still succeeds.
* **Source folders next to the repository** (not in Git; the build needs none of them, the
  loaders need all of them — keep a copy on team storage):

  | Folder | What it holds | Produced by |
  |---|---|---|
  | `../Gesetze/` | cantonal law PDFs (`<SHR>-….pdf`), federal ones in `../Gesetze/Bund/<SR>.pdf` and `<SR>.xml` | `scripts/fetch_rechtsbuch.py <SHR>`; Fedlex filestore (section 5) |
  | `../Verwaltung/` | the Formular files as the offices hold them | the offices; `scripts/ingest_new.py` copies new ones into `formulare/` |
  | `../DVSH/` | `dvsh_harvest_<date>.json`, `assets_<date>/` | the DVSH harvest (section 5) |
  | `../SHEP/` | `<date>/` (SHEP pages), `live-<date>/` (services.sh.ch pages, links, `online/` eForm captures, `steuer/` …) | the portal harvests (section 5) |
  | `../formflows/` | the three hand-built prototypes the guided flows follow | — |

## 3. Daily work

```bash
./build.sh                         # every generated file from citygov.db, then tests and page check
python3 scripts/validate_db.py     # the integrity gate alone
python3 -m citygov list            # every command by layer
```

**Publishing** (the site is this repository on GitHub Pages — branch `main`, folder `/`). Pages
runs only while the repository is **public** (on this account's plan GitHub does not serve Pages
from a private repository): switching it to private takes the site down and every link to it
answers 404. That happened on 2026-11-26; the repository was set public again and Pages
re-enabled (`gh repo edit … --visibility public --accept-visibility-change-consequences`, then
`gh api -X POST repos/<owner>/citygov/pages -f "source[branch]=main" -f "source[path]=/"`).
1. Run the loaders, then `./build.sh` until it is green.
2. Every build that moves a count bumps the export contract once. Before committing, restore it
   and build exactly once: `git checkout -- exportvertrag.json schema/ && ./build.sh`.
3. `git status`: stage only what the change produced — never local notes, backups or
   `*.staging` files.
4. Commit (a message that says what changed in the data and why), push `main`. A large push may
   need `git -c http.postBuffer=1048576000 -c http.version=HTTP/1.1 push`.
5. Pages deploys in about a minute (`gh run list` shows «pages build and deployment»); pages may
   be cached for up to ten minutes. Open the live site and check the changed page.

## 4. Rules that are never relaxed

1. **The sites are read-only.** DVSH, SHEP, services.sh.ch, eforms.sh.ch, sh.ch: only the GETs a
   visitor's browser makes (on eforms.sh.ch also the one «Weiter» of a first page that asks for
   nothing). Never a change in the DVSH modeller, never a click in its admin UI,
   **never type into, tick, upload to or submit an online form** (`scripts/capture_eforms.py` is
   built that way). What is wrong on the portal is *recorded* with the right target
   (`quellen/korrekturen/portal_korrekturen_<date>.json`); the office corrects it.
2. **Formulare are read-only.** `formulare/` holds the files exactly as published; the databank
   identifies inconsistent points and never prescribes or edits.
3. **DVSH is authoritative for legal bases; services come from DVSH and the live portal.** A
   conflict between a derived citation and the DVSH law set resolves towards DVSH. Owner decision
   of 2026-11-26: the live portal services.sh.ch is a source of services in its own right — a page
   DVSH does not know becomes a service (reviewed record `quellen/korrekturen/portal_services_<date>.json`,
   `load_portal.py --services`) — and every service stays in the databank. Owner decision of
   2026-11-27: a row the DVSH comparison judged to be no service of its own is no service — its
   Formular moves under the procedure it belongs to, or into the collection «Formulare ohne Service»
   (`service.art = 'sammlung'`, one row, never counted as a service); evidence
   `quellen/korrekturen/formulare_ohne_service_2026-11-27.json`, applied by
   `scripts/migrate_2026_11_27.py` (14 Formulare moved, 19 into the collection, 35 rows dissolved,
   their identifiers «abgelöst» in `quellen/kennung_abloesungen.json` where a target exists). Owner
   decision of 2026-11-27 (second): «We only want the current up to date services and Formulare» —
   expired and foreign Formulare, older editions and Formulare the Dienststelle no longer offers are
   removed, and a service only when nothing else holds it (no Formular, no DVSH model); evidence
   `quellen/korrekturen/entfernt_2026-11-27.json` (reason, proof, the newer edition), applied by
   `scripts/migrate_2026_11_27b.py` (20 Formulare, 4 services; what only an older edition held and
   that is valid for the newer one moved over first). A removed row is never silent: its identifier
   stays «entfallen» or «abgelöst», the page «Abgleich DVSH, SHEP & Live» lists it under «Aus der
   Databank entfernt», and an old link to it says why (`quellenabgleich.entfernt`). Replaying older
   evidence skips what `citygov/core/entfernt.py` lists, and `ingest_new.py` never takes a removed
   file in again. Owner decisions of 2026-11-30/2026-12-01 — the strict review («Make sure they are
   actually part of a service … a stricter view of what formulare are modelled», goal «greater
   concordance with the DVSH», rule **«When in doubt, do what the DVSH does»**): every DVSH-modelled
   service stays; a file a DVSH model offers, links or names is a Formular of that DVSH service,
   whatever a stricter test says (the strict verdict is kept as a note, `form_einordnung` art
   'dvsh_vorrang'); a genuine cantonal procedure DVSH does not model stays a service, marked «nicht im
   DVSH»; a Formular alone makes no service — one sheet of a larger procedure sits under that
   procedure, and what belongs to no procedure of the canton sits in one of three categories
   (`service.art = 'sammlung'`, never counted): «Dokumente anderer Stellen» (with whose procedure it
   is), «Ohne Verfahren: interne Blätter, Bestellungen und Umfragen», «Vorlagen und Hilfsmittel zu
   einem Verfahren» (with the procedure it supports); they replaced «Formulare ohne Service». A
   general Vollmacht is a Formular of a service, unless DVSH models it as a service (271, 272, 582,
   583) or, like the SVA's 110 and 136, no single service exists (then its own row, as DVSH does).
   Evidence `quellen/korrekturen/einordnung_2026-11-30.json` and `entfernt_2026-11-30.json`, applied by
   `scripts/migrate_2026_11_30.py`; review list `docs/bereinigung_2026-11-30.md`. A new Formular is
   placed by the same test before it gets a row of its own. A newer edition found online is taken in like any new file (download only with
   the owner's yes), never by keeping the old one. Every service and every
   Formular carries two independent marks: «DVSH» (the CURRENT DVSH harvest models it; for a
   Formular: a DVSH model offers its file in any edition, or its fields come from a DVSH form
   definition — a Formular without the mark can still sit under a DVSH service, the page then says
   «Datei nicht im DVSH») and «Live» (services.sh.ch offers it; for a Formular: its file, content,
   edition or online form) — `services[].marken`, `forms[].marken`, counted in
   `quellenabgleich.marken` (quelldokumente.marken()). A service the databank once linked to DVSH
   but the current harvest lacks carries `marken.dvsh_weg` (harvest date of the removal, or
   «unbelegt» when no harvest on file ever held it) and keeps its row.
4. **Never type a citation from memory, never guess an SR/SHR number.** An article is cited only
   when its text was read in the official PDF/XML and it is a row of `article`; the loaders'
   proof gates reject everything else. Verification level in `article.last_checked`.
5. **Content beats title; only the newest edition.** A newer edition is ported field by field
   (`scripts/migrate_ausgaben_2026_10_28.py <ports.json>`: every existing field keeps its id).
6. **The atomic unit is the part** (`data_subfield`): Name, Vorname, Geburtsdatum each carry their
   own eCH element. A printed cell stays one part («Name, Adresse»); never invent a part.
7. **Gaps, not risk.** «no explicit norm» is not over-collection when the task needs the Angabe
   (`basis_typ` aufgabe/ohne/offen); `no_basis=1` only where no ingested law names it; a field whose
   law is not ingested stays «zu ermitteln». Once-only/prefill marks apply only to natural persons
   (`subjekt = 'natuerliche_person'`, a whitelist).
8. **One source of truth.** `citygov.db`; everything else is generated — regenerate, never edit.
   Every write goes staging → validate → swap and is idempotent.
9. **Wording.** «Datum» only for a calendar date (`quellen/wortwahl_datum.json`); quotes verbatim;
   no «Risiko/Verstoss». Colour = who acts next (green geklärt, red Dienststelle, amber Kanton,
   grey Databank); `citygov/core/labels.py` and `theme.py` are the only definitions.
10. **History is the audit trail.** Never amend, rebase or force-push `main`.
11. **One writer of `citygov.db` at a time.** Two people (or two runs) doing staging → swap at the
    same time silently lose one side's writes, and a binary database cannot be merged. Agree who
    loads, pull before loading, push right after.
12. **Evidence first.** A one-off correction is an evidence file under `quellen/korrekturen/` (with
    the reason per row) plus an idempotent, gated migration `citygov/load/migrate_<date>.py` and its
    wrapper in `scripts/`; panel outputs are kept under `quellen/dokumente/panel_<date>/`.

## 5. Harvests (where the data comes from)

* **DVSH modeller** (modeller.dvsh.ch, login with read access needed). In the logged-in browser,
  open the developer console on the services list: find the react-query `QueryClient` and the tRPC
  client by walking the React fiber tree (`queryClient` prop; the provider's sibling prop `client`
  is the proxy — it answers every property with a function, so test with try/catch). Then
  `await client.admin.services.get.query({id})` for every id of the cached `admin.services.list`
  (concurrency 4), add `organisations.list` from the cache, and save one JSON file via a Blob
  download as `../DVSH/dvsh_harvest_<date>.json` (about 5 MB); the trash comes from the cache key
  `["admin","services","trash"]`. Assets: the same session's GET `/api/service-asset/<id>/<sha256>`
  (a file a model offers), and `/api/source/<source-id>/file` for a model's source material (the
  get-result's `sources[]`, no sha256 there — compute it); hash each file in the page and save them as
  one bundle `../DVSH/dvsh_assets_<date>.json`, unpacked to `../DVSH/assets_<date>/<sha256>`. Load with
  `scripts/load_dvsh_harvest.py <file> [--vorher <date>] [--zuordnung <file>]`. Only GET queries —
  never a mutation.
* **SHEP** (shep.meetfrida.agency): public pages, plain GETs of `/de/services` and each slug into
  `../SHEP/<date>/`; `scripts/load_shep.py <pages-dir> [--vorher <date>]`.
* **Live portal** (services.sh.ch): `scripts/harvest_portal.py seiten ../SHEP/live-<date>` (the
  overview, every service page, the sh.ch files they link, with `links/manifest.json`; a rerun on
  the same day fetches only what is missing) → judge the pages the databank does not know
  (`quellen/korrekturen/portal_services_<date>.json`) → `scripts/load_portal.py ../SHEP/live-<date>
  --services <file>`. Files the portal's asset store offers and nobody knows yet: fetch them by
  their `/api/catalog/assets/<sha256>` address into `live-<date>/assets/` and judge them
  (`quellen/dokumente/urteile_<date>.json`).
* **«Online erledigen»**: `scripts/harvest_portal.py online ../SHEP/live-<date>` (the button targets
  `online/ziele.json`, the migrationsamt.sh.ch pages, the documents they and the other target pages
  link — on sh.ch also the files the page embeds — and the documents the link annotations inside
  the Hilfsblatt PDFs point to; needs pypdf) → `scripts/capture_eforms.py ziele|abrufen
  ../SHEP/live-<date>/online` → judge new targets in `quellen/dokumente/online_<date>.json` (an
  unchanged target keeps its earlier verdict, marked as taken over) → `scripts/load_online.py …
  [--shch …] [--korrekturen …]`. Re-check the recorded portal corrections against the new pages and
  carry the open ones into `quellen/korrekturen/portal_korrekturen_<date>.json`.
* **Laws.** Cantonal: `scripts/fetch_rechtsbuch.py <SHR>` then `scripts/ingest_laws.py <SHR>` (reads
  the full PDF text). Federal: the Fedlex filestore PDF and XML
  (`…/eli/cc/<eli>/<YYYYMMDD>/de/pdf-a/…pdf`, the XML under the same path with `xml`), then
  `scripts/ingest_fed.py <SR>=<file.xml>=<title>=<short>`. Afterwards `extract_quotes.py
  ../Gesetze/Bund`, `gesetz_stand.py`, and for the edition in force `check_gesetz_stand.py`.
* **eCH** catalogue: `scripts/sweep_ech_xsd.py`. **Currency of the Formulare** on sh.ch:
  `scripts/check_online.py` + `scripts/load_currency.py`.

## 6. Taking in new Formulare (an intake)

1. Judge every new file from its content (`quellen/dokumente/urteile_<date>.json` →
   `load_dokument_urteile.py`), plan the intake (`uebernahme_<date>.json` → `load_uebernahme.py`).
2. `scan_documents.py`, then `scan_gestaltung.py` (pypdf interpreter).
3. The layers, each judged and sceptically reviewed (`docs/pruefprotokoll.md`), loaded with
   `scripts/apply_panel.py` in this order: `felder` → `ech` and `verfahren` → `recht` (then
   `ersetzen` for a completion or an Angleichung across sibling Formulare, and `recht` again) →
   `subjekt` → `rechtsmittel`.
4. `extract_quotes.py ../Gesetze/Bund`, `gesetz_stand.py`, `build_similarity.py`, then publish.

Traps that each cost a rerun:
* Never feed a rebuilding loader only the new Formulare: use the scoped modes (`load_verfahren` /
  `load_register --nur <ids>`, `init_subfields --nur-neue`, `load_ech_verdicts_new --nur-offene=<id>`
  or `--nur=<ids>`). `load_esh.py`, `run_begriffe.py` and `load_themen.py` reload whole tables.
* No trial build between loading the fields and the subjekt (it derives party rows early).
* The subjekt layer covers only fields with a register standard (eCH-0044/0010/0011/0007/0008).
* The remedy layer runs after the legal bases (its candidates are the cited laws).
* Sibling Formulare judged one by one diverge: compare same-labelled Angaben across the intake and
  harmonise them (one verdict per Angabe in one procedure, justified differences kept).
* A text layer can hide printed boxes (Formular 7 «PID/UID/FID»): render the page when a sibling
  Formular has them.
* Law readers: the old line-index reader lost articles and took wrapped cross-references
  («Art. 65 sinngemäss.») for articles — check `article` before trusting «kein gültiges Ziel»;
  Fedlex numbers are «<b>Art. 66</b><i>a</i>» (inline tags join without a space). The quote
  reader `extract_quotes.py` (pypdf) had the same trap until 2026-11-27: «Art. 269–279 sowie
  Art. 281 StPO …» became PolG «Art. 26» (its footnote deglue cut 269 to 26) and hid the real
  article, so a stored quote can belong to another article even when the heading is right —
  compare `text_excerpt` with the heading and the PDF before judging a citation by its quote.
  It fills only cited articles: an uncited article (PolG Art. 25) has no quote by design.
* Federal quotes come from the Fedlex XML next to the PDF (`../Gesetze/Bund/<SR>.xml`, same edition:
  fetch both). Until 2026-12-14 they came from the PDF with its footnotes in the middle of a sentence
  (KVG Art. 39 «… gewährleisten; 112 Fassung gemäss …») and every quote broke off after 1,600
  characters: a verdict given before that may rest on a text whose later paragraphs were missing.
* Remedy reasons ≤ 400 characters, without «Kandidat», «Zweitprüfung», «im Material», «Regel N».

## 7. Recurring checks

| Check | Command | Last run | Cadence |
|---|---|---|---|
| DVSH harvest | section 5 → `load_dvsh_harvest.py` (new DVSH services are matched by our slug, the slug of a live page, a held file's sha256, then the title — check `match_kind`), then `load_portal.py` and `load_online.py` again | 2026-11-26 | monthly |
| SHEP and live portal | `harvest_portal.py`, `load_shep.py`, `load_portal.py`, `load_online.py` | 2026-10-28 / 2026-11-26 | monthly |
| Currency of the Formulare | `check_online.py` + `load_currency.py` | 2026-07-31 full, 2026-09-26 partial; as of 2026-11-26 all 393 checked Formulare overdue, 139 never checked (current figure: Datenstand on the dashboard) | every 6 weeks |
| Law editions in force | `check_gesetz_stand.py`, then re-read newer editions | 2026-10-04/05 | quarterly, and before 1 January |
| eCH catalogue | `sweep_ech_xsd.py` | 2026-09-26 | quarterly |
| Duplicate radar | `build_similarity.py` | 2026-11-05 | after each intake |

The dashboard's «Datenstand» names the date of each source; when one ages, it says so.

## 8. Open work at the handover (2026-11-05)

**Data work (the databank's own homework, «Recherche» in the dashboard):**
* Formulare 468–541 (73, from the DVSH model): legal bases, purpose, Beilagen, outcome and remedy
  are missing for 66 of them — the largest open block (about 960 fields «zu ermitteln»).
* Laws not ingested yet: ZPO, SchKG, SVAG, UIDG, BSV/BSO, KLV, KVG Art. 25a (fields of 542+ wait
  for them); a remedy rule for DBG Art. 132 (Einsprache, direkte Bundessteuer) for the tax
  Formulare 589–598; their Entscheid stays «unbekannt» until DVSH describes it.
* 35 cited laws have a newer edition in force than the one read (about half of all citations):
  re-read them and check each citation against the new text.
* eCH: 548 data points whose label means another Angabe than the assigned element; 94 on
  superseded standards. eSH codes are missing on most new «kein Standard» fields (`load_esh.py`
  reloads the whole table — its inputs must be rebuilt first).
* Naming (Begriffe) stopped at the 2026-10-28 intake: `run_begriffe.py` needs its review folder,
  which is no longer available — rebuild it before naming the new Formulare.
* Party (B2) verdicts for Formulare 542–598; 7 remedy items await a second review.
* 13 online-only eForms without a paper version; 4 guided flows are stale (186, 190, 405, 452).
* Article rows `§ A…`/`Art. T…` (annexes, transitional provisions) have no quote text yet.
* The register remark of the Einwohnerregister still says that § 6 of SHR 431.101 is not in the
  databank; it is ingested since 2026-11-05 (headings only, no text yet) — update the remark when
  the article text is read.
* Field 2617 (Formular 280): its definition says «Rechnungsprüfungsorgan», but the cover sheet asks
  for the Zweckverband's president. Left unchanged on 2026-11-05 because a changed definition can
  move a field's identifier — correct it through a reviewed port.

**Decisions for the canton (#kanton in the dashboard):** data points without a standard in force,
fields demanded differently across Formulare, Schutzstufe and DSFA, retention decisions, register
access, the 26 proposed roles and the concepts, the Gestaltung decisions (font sizes, telephone
format, Stand, Absender), the 90 pairs of the duplicate radar.

**Decisions for the team (were the former owner's):**
* the duplicate Formular pairs 154/498 and 410/499 (same file twice under one service);
* the provenance value `derived_by = 'agent'` (6,325 fields) — keep or rename;
* the synthetic AHV and telephone numbers of the Datentresor fall in real number ranges;
* the base address of the permanent identifiers (`citygov/core/kennungen.py`, `BASIS_URI`);
* the prefill points «until the owner decides» and the moved headline figures of 2026-10-05
  (README, «Known gaps»).

**Passed on to the offices:** the six corrections for services.sh.ch (dashboard, Abgleich, «Was
auf services.sh.ch zu korrigieren ist»; state of 2026-11-26: five of 2026-11-05 unchanged, the
Eigentümerbestätigung page gone, new: the page «Bewirtschafterwechsel Rebbau NICHT-DZ-Betrieb»
offers the Direktzahlungen form) — record in the evidence file when an office has fixed one.

**Cleanup plan of 2026-11-26** (`docs/bereinigung_2026-11-26.md`): the duplicates, older editions,
rows that are no service of their own or no Formular, wrong titles and offices, and the downloads
it needs — from the quality check and the DVSH comparison of 2026-11-26, nothing changed yet; the
owner decides. **Findings of 2026-11-26 to decide:** the page «Nichtkommerzielle Tierhaltung / Hobbytierhaltung
melden» names the Landwirtschaftsamt as contact, the databank the Veterinäramt (kept until
decided). The DVSH harvest of 2026-11-26 now holds both: DVSH 109 «Meldeformular Tierbestand
Nichtkommerzielle Tierhalter» (Veterinäramt, not online) and DVSH 425 «Nichtkommerzielle
Tierhaltung / Hobbytierhaltung melden» (Landwirtschaftsamt, online — the live page); both are
linked to service 447. Services 339/340 hold their Formulare crosswise («NICHT-DZ» holds the
Direktzahlungen form, as DVSH 125 links it). The DVSH harvest of 2026-11-26 names the federal LBV
(SR 910.91) as a legal basis of the BZG service (DVSH 418, Formular 599); with the owner's yes it
was fetched from Fedlex (Stand 1. Juli 2026) and ingested the same day, and the legal bases of 599
were judged again with it (the earlier, never loaded panel stays as `recht/gehalten_599.json`).
**Findings of 2026-11-27 to report to the Polizei (Formulare not changed):** the six security-service Formulare (210, 211, 217, 224, 225, 227) cited Polizeigesetz Art. 26 (private Grossveranstaltungen); re-judged with the owner's yes against Polizeigesetz Art. 27/27a and Polizeiverordnung §§ 31a–32a (`quellen/korrekturen/zitate_polg26_2026-11-27.json`, `scripts/migrate_2026_11_27c.py`, panel `quellen/dokumente/panel_2026-11-27/recht/polg26/`). The panel noted where the Formulare and the Verordnung differ: 210 and 224 do not ask for the Strafregisterauszug that § 31a Abs. 3 lit. c and § 31c Abs. 2 lit. c PolV demand (210 also not the Wohnsitzangaben of the last five years); 211 and 225 do not list the copy of the out-of-canton permit that § 32a Abs. 1 PolV demands; the Beilagen for Diensthunde, Detektiv-, Türsteher- and Verkehrsregeldienst rest on no article of the Polizeigesetz or the Polizeiverordnung. «Personal im Gesamtarbeitsvertrag» (217) is now «ohne Grundlage».

## 9. Moving the repository

The site address is written in several places; after a transfer to another account
(`<owner>.github.io/citygov` — GitHub does not redirect Pages addresses) change all of them and
rebuild: `citygov/present/build_index.py` (`SITE`, `REPO`, docstring), `citygov/present/assets/dashboard/boot.js`
(three places), `citygov/present/assets/dashboard/dashboard.js` (one fallback), `build.sh` (comment),
`citygov/cli.py` (comment), `README.md` and `scripts/README.md`. Then `git remote set-url origin …`,
enable Pages for `main` on the new repository, and check the live site.
