# citygov — Compliance-Databank Kanton Schaffhausen

**▶ Open the dashboard: <https://jastephan63.github.io/citygov/dashboard.html>**
(runs in any current browser, nothing to install). Start page with the dossiers and guided forms: <https://jastephan63.github.io/citygov/>

## What it is

A database of the administrative services of the Kanton Schaffhausen. For each service it shows:

- the **Formulare** it uses and the data they ask for, down to the single field;
- the **laws** behind each piece of data, down to the article;
- the **data standard** each field maps to (eCH, or the draft cantonal standard eSH);
- the **rules** for storing, keeping and passing on that data;
- how far the service is from being **fully digital**.

Gaps are shown as gaps. Where a legal basis or a standard is missing, the dashboard says so.

## In numbers

- **443 services**: 362 modelled in the canton's service modeller DVSH, and 81 real procedures DVSH does not model (mostly of the SVA Schaffhausen and the Schaffhauser Polizei).
- **501 Formulare**: 469 belong to a service; 32 belong to no procedure of the canton and sit in three separate lists that do not count as services (documents of other bodies, internal sheets and order forms, templates).
- **13,284 data points**, 66 % of them mapped to an eCH standard.
- **10,036 legal citations** to 1,572 articles in 203 laws, each checked against the official law text.

The dashboard's start page shows the date of each data source.

## Where the data comes from

- **DVSH**, the canton's own service modeller (read only, never changed). Where the databank and DVSH disagree, DVSH wins.
- **services.sh.ch**, the canton's live service portal.
- The **Formulare** published on sh.ch, svash.ch and shpol.ch.
- **Federal and cantonal law** from Fedlex and the Schaffhauser Rechtsbuch.
- The official **eCH standards** and their XML schemas.

## How it is checked

- Nothing enters the database unchecked: a citation must exist in the official law text, a standard element must exist in the official schema, and a quote must appear word for word in its source.
- Judgements made from the text — the legal basis of a field, its standard, which service a Formular belongs to — are checked by a second, independent review.
- What could not be verified is marked as open, never filled in.

## What is in this repository

| | |
|---|---|
| `dashboard.html` | The dashboard (one large file; best opened from the link above). |
| `flows.html` | Guided, step-by-step questionnaires for 55 of the Formulare (a prototype). |
| `dossiers/` | One printable data-protection dossier per service. |
| `citygov.db` | The database (SQLite). The dashboard, dossiers and exports are generated from it. |
| `citygov_*`, `data_export.json` | Machine-readable exports of the whole databank. |
| `datentresor.db` | An example of how the canton could store the collected data, with synthetic data only. |
| `formulare/` | The original Formular files, exactly as published. |
| `quellen/`, `docs/` | The sources, reviews and documented corrections behind the data. |

## Opening it offline

- **One file:** on the start page, right-click «Dashboard öffnen», save it, and double-click the saved file.
- **Everything:** on GitHub, click **Code → Download ZIP** (about 200 MB), unzip it and open `index.html`.

Do not use GitHub's «Raw» button: it shows the dashboard as source code.
