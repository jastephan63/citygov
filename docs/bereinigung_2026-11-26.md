# Cleanup plan of 2026-11-26 — for the owner's decision

Part of this plan was applied on 2026-11-27 by the owner's decisions on the rows that are no service of their own and on keeping only current Formulare and services (see the notes «Applied 2026-11-27»), most of the rest on 2026-11-30 by the strict review (`docs/bereinigung_2026-11-30.md`, notes «Applied 2026-11-30»); §6 and §7 are still open for the owner. It combines the quality check of 2026-11-26 (duplicates, redundancy, dashboard; every finding second-reviewed) and the DVSH comparison of 2026-11-26 (every service and Formular without the DVSH mark, judged and second-reviewed; `quellen/dokumente/dvsh_abgleich_2026-11-26.json`, shown per item on the dashboard). Each step names what stays, what goes and what is carried over first, so no reviewed layer (legal bases, purpose, Beilagen, remedies, flows, online-form judgements) is lost. Removing a row is never silent: its identifier is marked «entfallen» (`kennungen.py`), and the change goes through a migration with its evidence under `quellen/korrekturen/`.

**A step that removes or merges a service row** would lift the owner decision of 2026-11-26 that every service stays (MAINTAINING.md rule 3) for exactly that row. On 2026-11-27 the owner lifted it for the rows the comparison judged no service of their own (§3/§4 and parts of §2/§5, applied); still open: 450, 535, 570 (§5) and the swap of 339/340 (§3). Without the owner's yes these stay, as the dashboard shows them now: with their marks and the reason why the DVSH model lacks them.

## 1. The same file held twice — merge

**Applied 2026-11-30 (owner: «delete the duplicates», `scripts/migrate_2026_11_30.py`):** 154 and 410 are removed, 498 and 499 stay; carried over first: purpose, publisher, recipients and online check (the same file). The citations of 154 and 410 were judged on a coarser field model and are recorded in `quellen/korrekturen/entfernt_2026-11-30.json` for the legal-basis review of 498 and 499, not carried over.

- Formular 154 «Fragebogen zur Klärung der örtlichen Zuständigkeit bei unklaren Zuständigkeitsfällen» and Formular 498 «Fragebogen zur Klärung der örtlichen Zuständigkeit»: byte-identical. Keep 498 (full field model; the file DVSH offers). Carry over from 154 first: its legal-basis links, basis types, purpose, disclosures, Beilagen, publisher, online check, title where it is the printed one. Then remove 154.
- Formular 410 «Gesuch für die Einfuhr oder Wiedereinfuhr von Hunden, Katzen oder Frettchen aus einem Tollwut-Risikoland» and Formular 499 «Gesuch für die Einfuhr oder Wiedereinfuhr von Hunden, Katzen oder Frettchen aus einem Tollwut-Risikoland»: byte-identical. Keep 499 (full field model; the file DVSH offers). Carry over from 410 first: its legal-basis links, basis types, purpose, disclosures, Beilagen, publisher, online check, title where it is the printed one. Then remove 410.

## 2. An older edition next to the newer one — only the newest edition stays (rule 5)

**Applied 2026-11-27 (owner's decision «We only want the current up to date services and Formulare», `scripts/migrate_2026_11_27b.py`, evidence `quellen/korrekturen/entfernt_2026-11-27.json`):** the older editions 385, 363, 384, 386, 391, 420, 407, 213 and 395 are removed. Carried over first: for 363 -> 361 the Beilagen from the DVSH Unterlagen, the outcome with its remedy verdict and the guided flow (rebuilt for 361's fields); the citations only 384, 407 and 213 held were checked against the law text and do not apply to the newer edition (reasons in the evidence). The files DVSH still offers (385, 363) are recorded as older editions of 53 and 361; the eForm HRA_neu_KLG, which follows the 2018 wording of 363, has no counterpart in the databank any more. 395 had no newer edition in the databank: service 395 stays without a Formular until the Energiefachstelle names the current edition. The text below is the plan as it stood.

**Applied in part 2026-11-27 (earlier):** Formular 407 now sits under service 189 and Formular 213 under service 212 (their own rows dissolved); the edition question below — carry over, then remove the older edition — is still open for every pair.

Before removing the older row, carry over what only it holds (citations, Beilagen, outcome, remedy verdict, flow — rebuilt for the newer fields).

- Formular 385 «Vorabklärung für den Entzug von Wärme mittels Erdsonden» is the older edition (2014) of Formular 53 «Vorabklärung für den Entzug von Wärme mittels Erdsonden» (2026). DVSH 221 offers this older file (sha256 65b106b0…): record it as the older edition of 53 — 53 then carries the DVSH mark — and report to the office that DVSH 221 still offers 2014; then remove 385.
- Formular 363 «Neueintragung einer Kollektivgesellschaft» is the 2018 edition of Formular 361 «Anmeldung an das Handelsregisteramt des Kantons Schaffhausen: Neueintragung einer Kollektivgesellschaft (KLG)» (2022). DVSH 84 offers the 2018 file (sha256 b31c12d8…) and the eForm HRA_neu_KLG on services.sh.ch is judged as its counterpart (online_formular, reviewed 2026-11-26; its wording follows 2018): first move that judgement to 361 by a reviewed change of `quellen/dokumente/online_2026-11-26.json`, or keep it as the counterpart of the older edition; record the 2018 file as the older edition of 361; report the old edition to the office; then remove 363.
- Formular 384 «Gesuch um Erteilung einer Bewilligung für den Entzug von Wärme mittels Erdsonden / Erdkörben / Erdkollektoren» is the 2014 edition of Formular 52 «Gesuch um Erteilung einer Bewilligung für den Entzug von Wärme mittels Erdsonden, Erdkörben, Erdkollektoren». DVSH 216 names only the old file name in a URL, without file and without sha256; check the Energiegesetz citations only 384 holds before removing it.
- Formular 386 «Vorabklärung für den Entzug von Wärme mittels Erdkörben oder Erdkollektoren» is the older edition of Formular 54 «Vorabklärung für den Entzug von Wärme mittels Erdkörben oder Erdkollektoren». DVSH 217 offers the newer edition (54/158/159); no DVSH, SHEP or portal row names the old file. Remove 386 after the carry-over.
- Formular 391 «Formular zur Meldung von Hundebissverletzungen beim Tier» is the older edition of Formular 158 «Formular zur Meldung von Hundebissverletzungen beim Tier». DVSH 135 offers the newer edition (54/158/159); no DVSH, SHEP or portal row names the old file. Remove 391 after the carry-over.
- Formular 420 «Untersuchungsantrag auf Trichinellen» is the older edition of Formular 159 «Untersuchungsantrag auf Trichinellen». DVSH 110 offers the newer edition (54/158/159); no DVSH, SHEP or portal row names the old file. Remove 420 after the carry-over.
- Formular 407 «Gesuch Zulassung im Einzelfall von VKF-anerkannten Bauteilen» (edition 2008) is the older edition of Formular 189 «Gesuchsformular 160 Zulassung im Einzelfall» (2020); no source offers 407 any longer (sh.ch offers 20200529 = 189). service 407 «Zulassung im Einzelfall von VKF-anerkannten Bauteilen» is then empty and merges into service 189 «Gesuchsformular 160 Zulassung im Einzelfall».
- Formular 213 «Meldung der Mitarbeiter» (Einsatzmeldung.pdf, 2014; not found online since 2026-07-31) is probably the older edition of Formular 212 «Meldeformular für den Einsatz von Sicherheitspersonal im öffentlichen Raum des Kantons Schaffhausen»: the same core (firm, client, place, duration, lead), but no edition note, another title and layout — the quality check lists the pair as «different content». The Fachstelle Sicherheitsdienste confirms whether 213 is the older edition of 212 or goes as in §5. Either way service 213 «Meldung der Mitarbeiter für einen Einsatz» merges into service 212 «Meldung des Einsatzes von Sicherheitspersonal im öffentlichen Raum»; carry over first, remove only after the confirmation.
- For 384, 386, 391, 420, 407 and 213 no DVSH, SHEP or portal row names the old file, so «ältere Ausgabe» cannot be loaded as `dokument_urteil` (its gate refuses a sha256 no source lists); the link to the newer edition goes through the `document` classification (as document 420 → Formular 188).
- Formular 395 «Gesuch um Erteilung einer Zulassung zur Privaten Kontrolle» holds the 2013 edition. The collection has «Qualifikation_für_Private_Kontrolle_SH_V5.pdf» (2021); the online check of 2026-07-31 found «Antragsformular_für_Private_Kontrolle_SH_2024-02-22.pdf» on the Energiefachstelle's page. On 2026-11-26 that page offers neither: its only file, «Private Kontrolle TG SH Stand 2.7.26.pdf», is the list of accredited professionals, not a form (checked once with the owner's yes; the list was not kept because it holds personal data). So no newer edition of the application is online today; ask the Energiefachstelle which edition applies before porting the 2021 file.

## 3. Not a service of its own — the Formular moves; a service row left empty goes

**Applied 2026-11-30 (strict review):** Formular 306 is removed as the older copy of 371 (its file, which DVSH still offers under «Amtliche Beglaubigungen», is recorded as the older edition of 371). Of 339/340, the vineyard Formular 340 moved to service 339; the direct-payment Formular 339 stays under 339, where DVSH attaches its file (owner: «When in doubt, do what the DVSH does»), so service 340 keeps only its online form.

**Applied 2026-11-27 (owner's decision, `scripts/migrate_2026_11_27.py`):** every row the comparison judged no service of its own (except 74, which stays) — its Formular moved under the procedure the comparison names, or into the collection «Formulare ohne Service» (including the Feuerwehr fitness forms 195, 198, 199 and §4's sheets, which stay Formulare there). Still open from this section: Formular 306 (under service 371) and the swap of 339/340.

- Formular 11 «Angaben zur Unternehmung / Selbstdeklaration – Fragebogen für Anbieterinnen und Anbieter im Submissionsverfahren» → service 10 «Teilnahmeantrag für die erste Stufe des selektiven Verfahrens» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 112 «Arbeitslosenversicherung – Arbeitgeberbescheinigung» → service 111 «Antrag auf Arbeitslosenentschädigung (Formular 10000d)» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 132 «Fragebogen zur Anmeldung: Kapitalbezüge aus der 2. Säule (BVG) und der Säule 3a» → service 131 «Anmeldung für Ergänzungsleistungen (EL)» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 195 «Selbstdeklaration zur Atemschutztauglichkeit» → service 199 «Tauglichkeitsuntersuchung Feuerwehr (FKS-03, Fragebogen für Angehörige der Feuerwehr)» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 198 «Tauglichkeitsuntersuchung für Feuerwehrleute – Formular für die/den Ärztin/Arzt» → service 199 «Tauglichkeitsuntersuchung Feuerwehr (FKS-03, Fragebogen für Angehörige der Feuerwehr)» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 204 «Rapport Ausbildungszentrum Oberwiesen "Durchgeführte Übungen"» → service 200 «Reservation von Ausbildungsanlagen im Ausbildungszentrum Oberwiesen» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 266 «Arbeitszeitbestätigung des Arbeitgebers» → service 441 «Download Steuersoftware für Natürliche Personen und eFiling» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 267 «Bestätigung des Arbeitgebers über die Benützung / Bereithaltung des privaten Motorfahrzeuges für Berufsfahrten» → service 441 «Download Steuersoftware für Natürliche Personen und eFiling» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 269 «Form. 11: Lohnausweis – Certificat de salaire – Certificato di salario» → service 441 «Download Steuersoftware für Natürliche Personen und eFiling» (a Beilage or step of that procedure; evidence in the comparison).
- Formular 304 «Einverständniserklärung für ein mit nur einem Elternteil reisendes Kind» → service 651 «Amtliche Beglaubigungen»: DVSH 381 «Amtliche Beglaubigungen» offers exactly this file.
- Formular 305 «Bewilligung für ein ohne Eltern reisendes Kind» → service 651 «Amtliche Beglaubigungen»: DVSH 381 «Amtliche Beglaubigungen» offers exactly this file.
- Formular 306 «Bewilligung zur Benutzung eines Fahrzeugs durch Drittpersonen» → service 651 «Amtliche Beglaubigungen» likewise; service 371 «Ermächtigung der Nutzung eines Fahrzeugs durch Drittpersonen» keeps its own Formular 371.
- service 492 «Nur Identitätskarte bestellen»: DVSH deleted its model (in the trash since 2026-11-04) and folded «Nur Identitätskarte» into DVSH 234 = service 491 «Schweizer Pass und Identitätskarte zusammen (Kombi) oder nur den Schweizer Pass beantragen»; the live page of 491 now covers it → merge 492 into 491.
- Services 339/340: their Formulare sit crosswise — Formular 340 «Meldeformular Bewirtschafterwechsel Rebbetrieb ohne DZ» (vineyard without direct payments) belongs to service 339 «Bewirtschafterwechsel NICHT-DZ-Betrieb» (DVSH 125), Formular 339 «Meldeformular Bewirtschafterwechsel» to the eForm service 340 «Bewirtschafterwechsel». Swap them; the live-portal correction of 2026-11-26 says the same.

## 4. Not a Formular in the sense of the databank — record as «kein Formular»

**Applied 2026-11-30 (strict review):** 9, 197, 203, 206 and 208 are in the category «Ohne Verfahren: interne Blätter, Bestellungen und Umfragen», which replaced the collection; they stay Formulare there.

**Applied in part 2026-11-27:** the five sheets below sit in the collection «Formulare ohne Service» (their service rows are dissolved); whether they are recorded as «kein Formular» is still open.

The definition shown on the dashboard excludes working and check sheets an office keeps only for itself and surveys without a procedure (`labels.DEFINITION`), as the collection already does for documents 10, 225, 227, 255 and 424.

- Formular 9 «Unbefangenheitserklärung und Meldepflicht» — an internal sheet or a website survey, filed nowhere; its service row 9 would go with it (see the note at the top).
- Formular 197 «Prüfblatt für Atemschutzmasken mit Überdruck» — an internal sheet or a website survey, filed nowhere; its service row 197 would go with it (see the note at the top).
- Formular 203 «Prüfblatt für Flucht- und Rettungsgeräte» — an internal sheet or a website survey, filed nowhere; its service row 203 would go with it (see the note at the top).
- Formular 206 «Atemschutz - Einsatz» — an internal sheet or a website survey, filed nowhere; its service row 206 would go with it (see the note at the top).
- Formular 208 «Feedback Website» — an internal sheet or a website survey, filed nowhere; its service row 208 would go with it (see the note at the top).

## 5. No longer offered or not a cantonal procedure — remove, or keep marked as historical

**Applied 2026-12-01 (owner: «Remove both»):** services 450 and 570 are removed as no procedure of the canton. Service 535 stays (DVSH entry missing, kept on 2026-11-27).

**Applied 2026-11-27 (same decision and evidence as §2):** removed the expired consultation questionnaires 173–175, the Thurgau Formulare 348 and 351, and the Formulare the Dienststelle no longer offers — 97, 388 and, beyond this list, 275, 299, 369 and 424 (the online check of 2026-07-31 no longer found them); services 97, 299, 369 and 388 went with them, 275 and 424 stay (DVSH models them). Still open: services 450, 535 and 570.

**Applied in part 2026-11-27 (earlier):** 173–175, 348 and 351 sit in the collection «Formulare ohne Service»; service 600 (Merkblatt only) and 492 (merged into 491) are dissolved; 97 and 388 keep their service rows. Whether the Formulare stay (as historical) or go is still open.

- Formular 173 «Stellungnahme betreffend Totalrevision des Polizeigesetzes» — consultation questionnaire, deadline passed (2024).
- Formular 174 «Stellungnahme betreffend Teilrevision des Bevölkerungsschutzgesetzes» — consultation questionnaire, deadline passed (2024).
- Formular 175 «Stellungnahme betreffend Teilrevision des Zivilschutzgesetzes» — consultation questionnaire, deadline passed (2024).
- Formular 348 «Pflanzenschutzgeräteprüfung Obst-/Weinbau 2026» — registration with a private Thurgau association, edition 2026 expired.
- Formular 388 «Anmeldung zur logopädischen Abklärung» — edition 2008, gone online (404); the registration now runs online.
- Formular 97 «Selbstdeklaration EPD-Anbindungsfähigkeit» — eHealth Suisse form for software makers, no cantonal recipient, no longer on sh.ch.
- Formular 351 «Gesuch für die Neupflanzung von Reben zur Weinerzeugung» — the Thurgau edition of the vine-planting request (the Schaffhausen one is 329, on DVSH 431): keep, renamed «… (Kanton Thurgau)», or remove.
- service 600 «Anmeldung von Weiden als landwirtschaftliche Nutzfläche» — its only source is a Merkblatt without fields; service 450 «Beratung und Vollzug für den landwirtschaftlichen Obst-, Gemüse- und Beerenbau» and service 535 «Produktionssystembeiträge» have no Formular and left DVSH before 2026-09-03; service 570 «Eröffnung Elektronisches Patientendossier (EPD)» — DVSH deleted the EPD service on 2026-11-02. Keep (the page already says why they carry no DVSH mark) or remove.

## 6. Titles and offices the databank holds wrongly (its own fields, never the Formular file)

- Titles taken from stale PDF metadata: Formular 123 «Lohndeklaration 2020 - FAK» and Formular 124 «Lohndeklaration 2020 - Sozialfonds» (content: «Lohndeklaration 2025»), Formular 202 «Definitive Anmeldung WinFAP» (content: Meldeformular für besuchte Kurse ausserkantonal), Formular 169 «Kopie des Ausbildungsnachweises oder des Führungszertifikats «Club Management»» (content: Auszahlungsgesuch Lehrgang «Club Management»).
- Truncated titles that look like duplicates: Formulare 66, 110, 136, 320, 321 — use the printed headings.
- Publisher: Formular 327 «Anmeldung für die Kompetenzliste: Professionelle Bekämpfung von invasiven Neophyten», Formular 330 «Gesuch Bekämpfung invasiver Neophyten», Formular 352 «Meldeformular für Lebensmittelbetriebe, Permanent-Make up und Tätowier-Studios» are published by the Interkantonales Labor, not the office the databank names.
- Publisher: Formular 12 «EN-101a-SH Energienachweis Energiebedarf Standardlösungskombination» and Formular 13 «Energienachweis Eigenstromerzeugung bei Neubauten (EN-104-SH)» are published by the Energiefachstelle (the file is offered on its sh.ch page, form_check 2026-07-31); the databank names the broader «Departementssekretariat Baudepartement».

## 7. DVSH offers the file by link, without a fingerprint

DVSH links the very sh.ch file of these Formulare (an endpoint URL or an external link) but stores no sha256, so the DVSH mark is missing although DVSH offers them.

- Evidence held — a byte comparison at exactly the file DVSH links, no further download needed: Formular 183 (DVSH 288; form_check sh.ch 2026-09-26), Formular 251 (DVSH 85; live harvests 2026-11-03 and 2026-11-26), Formular 259 (DVSH 276) and Formular 260 (DVSH 275) (form_check sh.ch 2026-09-26), and since 2026-11-26 also Formular 273 (the sh.ch file DVSH 283 names as endpoint, fetched once: sha256 8b19a458… = file hash) and Formular 103 (DVSH 238 holds it as source material 4739, fetched read-only from the DVSH modeller: sha256 fb0202bb… = file hash). The mark can be set from this evidence once the databank records «DVSH links or holds this file» (a small extension of the marks).

## 8. Downloads

- Done 2026-11-26 (owner's yes): the 11 files DVSH offers that no verdict knew (read-only from the DVSH asset store; judged from their content, the TPK Formular taken in for service 684), the federal LBV (SR 910.91, Stand 1. Juli 2026, from Fedlex; Formular 599's legal bases re-judged with it), and the evidence files for 103, 273 and 395 (above).

## 9. Decisions without a recommendation (proposal in the comparison: «die Databank entscheidet»)

**Applied 2026-11-30 (strict review):** the templates without a recipient (301, 302, 298, 10, 153, 383) are in «Dokumente anderer Stellen» or «Ohne Verfahren …»; the Quellensteuer forms under 439 stay where DVSH places them (252 removed as the 2021 edition); the Feuerwehr bookings (200, 201), the exercise notice 196 and the Polizei recruitment (209) are in «Ohne Verfahren …», their rows dissolved; the fitness forms 195, 198 and 199 (templates of the FKS and the Ostschweizer Feuerwehrinspektoren) are in «Dokumente anderer Stellen».

- Templates without an authority as recipient (SECO Mutterschutz 301/302, NAV Arbeitszeit 298, the Submission template 10, Gemeinde templates 153/383): does the databank keep Formulare that no cantonal office receives?
- Quellensteuer settlement forms 239, 240 and 243–246 under service 439 (DVSH 85 «clever.tax Quellensteuer»): DVSH models only the employer case; these forms address other payers (241 and 242 are the employer settlement and stay).
- The services of the Feuerwehr (196, 199) and of the Polizei recruitment (209): procedures inside an organisation rather than offers to the public.

Per item (reason, verdict, evidence) on each service and Formular page of the dashboard. The section «Was nur die Databank führt» on the page «Abgleich mit DVSH, SHEP und Live-Portal» (`#abgleich/all/mehr`) counts them per reason and verdict and lists those found wrong or partly wrong. The full list with evidence, including every «Entscheid nötig», is `quellen/dokumente/dvsh_abgleich_2026-11-26.json`.
