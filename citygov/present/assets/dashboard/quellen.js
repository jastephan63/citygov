// ---------- Abgleich mit DVSH und SHEP (citygov/domain/quelldokumente.py) ----------
// The files DVSH and SHEP offer for a service, each known by its fingerprint (SHA-256), with
// its state against the databank; and what the latest harvests changed. Computed once in the
// export (services[].dokumente, services[].aenderungen, quellenabgleich) — drawn here only.
const DOK_STAND=LAB.dok_stand||{}, DOK_ART=LAB.dok_art||{}, DOK_ROLLE=LAB.dok_rolle||{},
  FELD_QUELLE=LAB.feld_quelle||{}, AENDERUNG=LAB.aenderung||{};
const QA=DATA.quellenabgleich||{dokumente:{},quellen:{}};
const DOK_ORDER=['erfasst','gleicher_inhalt','aeltere_ausgabe','begleitdokument','offen','nicht_lesbar','ungeprueft'];
const dokBadge=d=>stBadge(tonOf('dok',d.stand),esc(lab(DOK_STAND,d.stand)),
  (d.titel_gedruckt?'Titel auf dem Dokument: '+d.titel_gedruckt+'\n':'')+(d.zweitgeprueft?'Urteil aus dem Inhalt, zweitgeprüft':d.stand==='erfasst'?'dieselbe Datei wie ein Formular der Databank (gleicher Fingerabdruck)':''));
const QUELLE_DE={DVSH:['DVSH','im DVSH-Dienstleistungsmodell hinterlegt'],SHEP:['SHEP','auf dem SHEP-Portal (shep.meetfrida.agency) verlinkt'],
  Live:['Live','auf dem Live-Portal services.sh.ch angeboten'],Portal:['Live-Portal','services.sh.ch, das Service-Portal im Betrieb'],
  Online:['Online','auf der Seite verlinkt, zu der «Online erledigen» des Live-Portals führt'],
  'sh.ch':['sh.ch','auf der Seite des Kantons (sh.ch) angeboten, aus der die Formulare dieses Services stammen']};
// ---- what is to be corrected on services.sh.ch (portal_korrektur, load_online.py --korrekturen)
const KORR_ART=LAB.korrektur_art||{}, KORR_EL=LAB.korrektur_element||{};
function korrekturZeile(k,mitService){
  const f=k.richtig_form_id!=null?formById[k.richtig_form_id]:null;
  const sv=mitService&&k.service_id!=null&&svcById[k.service_id]?svcLink(k.service_id,esc(svcById[k.service_id].name))+' · ':'';
  return `<li>${sv}${stBadge(tonOf('korrektur',k.art),esc(lab(KORR_ART,k.art)),k.beleg||'')}
    ${esc(lab(KORR_EL,k.element))} «${esc(k.bezeichnung)}» (<a class="dlink" href="${esc(k.seite)}" target="_blank" rel="noreferrer">Live-Seite ↗</a>): ${esc(k.befund)}
    <div class="small"><b>So wäre es richtig:</b> ${k.richtig_url?`<a class="dlink" href="${esc(k.richtig_url)}" target="_blank" rel="noreferrer">richtiges Ziel ↗</a> — `:''}${esc(k.richtig_hinweis||'')}${f?` · ${formLink(f.service_id,f.id,esc(f.title))}`:''}</div></li>`;
}
const qBadge=q=>mkBadge(esc((QUELLE_DE[q]||[q])[0]),(QUELLE_DE[q]||[])[1]);
// the findings of the online check and of the DVSH review (online.ziele[].befund, online.formulare[].beleg,
// dvsh_abgleich) were written with the names of the harvest: question ids, stored file names, DVSH field
// names. For readers they are said in words when drawn, whole phrases before single words, so that the
// German stays whole; the data stays as it is
const DVSH_LISTE={documents:'Dateiliste',formDefinitions:'Formulardefinitionen',requiredDocuments:'Unterlagenliste',detectedForms:'erkannte Formulare'};
const LESER_WORT=[
  // a bracketed gloss that only repeats the DVSH form definition the sentence already names
  [/(DVSH-(?:[Ff]orm[Dd]efinition|Formulardefinition)\b[^()]{0,40}?)\s*\((?:derived_by\s+)?'?dvsh-formdefinition'?(?:,\s*online_formular)?\)/g,'$1'],
  [/file-less\s*\((?:alle data_field mit )?(?:derived_by\s*)?'?dvsh-formdefinition'?\)/g,'ohne Datei, aus der Formulardefinition im DVSH gebaut'],
  [/\bfile-less\b/g,'ohne Datei'],
  [/\b(?:aus\s+|derived_by\s+|dvsh_match\s+)+'?dvsh-formdefinition'?/g,'aus der Formulardefinition im DVSH'],
  [/\bsubmission_channel\s+online_formular\b/g,'Weg online'],[/\bsource_file leer,\s*/g,''],[/\bsource_file leer\b/g,'keine Datei'],[/\bonline_formular\b/g,'online'],
  [/\s*\(derived_by\s*[«']?agent[»']?\)/g,''],[/\bdvsh-formdefinition\b/g,'aus der Formulardefinition im DVSH'],
  [/\bDVSH-(\d+)-formDefinition\b/g,'Formulardefinition von DVSH $1'],[/\bDVSH-[Ff]orm[Dd]efinitions?\b/g,'Formulardefinition im DVSH'],
  [/«formDefinitions»:\s*\[\]/g,'keine Formulardefinition'],[/«documents»:\s*\[\]/g,'keine Dateien'],[/«detectedForms»:\s*\[\]/g,'keine erkannten Formulare'],
  [/\b(documents|formDefinitions|requiredDocuments|detectedForms)\s*=?\s*\[\]/g,(m,k)=>DVSH_LISTE[k]+' leer'],
  // the lists of a DVSH entry: its files, its required documents, its submission target, its steps
  [/\bin keinem documents-, submissionEndpoint- oder detectedForms-Eintrag\b/g,'in keiner Dateiliste, keinem Einreichungsziel und keiner Liste erkannter Formulare'],
  [/\bin documents, submissionEndpoint oder formDefinitions\b/g,'in den Dateilisten, Einreichungszielen oder Formulardefinitionen'],
  [/\bin keinem documents-Eintrag\b/g,'in keiner Dateiliste'],[/\bdocuments-/g,'Dateilisten-'],
  [/\bweder documents noch requiredDocuments\b/g,'weder Dateien noch Unterlagen'],[/\bweder documents noch\b/g,'weder Dateien noch'],
  [/\bist documents leer\b/g,'ist die Dateiliste leer'],
  [/\bdas formDefinition\b/g,'die Formulardefinition'],[/\bformDefinitions\b/g,'Formulardefinitionen'],[/\bformDefinition\b/g,'Formulardefinition'],
  [/\bdetectedForms\b/g,'erkannte Formulare'],[/\bin den documents\b/g,'in den Dateilisten'],[/\bdocuments\b/g,'Dateiliste'],
  [/\brequiredDocuments\b/g,'Unterlagenliste'],[/\bprerequisites\b/g,'Voraussetzungen'],[/\bdescription\b/g,'Beschreibung'],[/\bdeadlines\b/g,'Fristen'],
  [/\bsubmissionEndpoint\b/g,'Einreichungsziel'],[/\b[Ee]ndpoint\b/g,'Einreichungsziel'],[/,\s*sizeBytes null/g,''],[/\s*\(sizeBytes null\)/g,''],
  [/\bexterner_link\b/g,'Link auf eine andere Website'],[/\bformular_pdf\b/g,'PDF-Formular'],
  [/\bDVSH-processSteps nennen\b/g,'der Ablauf im DVSH nennt'],[/\bprocessSteps beschreiben\b/g,'der Ablauf beschreibt'],
  [/\bin processSteps\b/g,'im Ablauf'],[/\bprocessSteps?\b/g,'Ablauf'],
  [/\bform_definitions ivse_bereich\b/g,'Formulardefinition: Feld «IVSE-Bereich»'],[/\bbietet ivse_bereich\b/g,'bietet das Feld «IVSE-Bereich»'],
  [/«abgabe_an»/g,'«Abgabe an»'],[/\bDVSH abgabe_an\b/g,'der Angabe «Abgabe an» im DVSH'],
  // the marks and fields of the databank's own records
  [/\bin_dvsh=0 (stimmt|ist richtig|trifft zu)/g,'die fehlende DVSH-Marke $1'],[/\bseither steht in_dvsh=0\b/g,'seither fehlt die DVSH-Marke'],
  [/\bin_dvsh=1 seit\b/g,'DVSH-Marke gesetzt seit'],[/\bin_dvsh:\s*1 bis ([^,]+), 0 ab\b/g,'DVSH-Marke gesetzt bis $1, entfernt ab'],
  [/\bin_dvsh=1\b/g,'die DVSH-Marke'],[/\bin_dvsh[ =]0\b/g,'keine DVSH-Marke'],
  [/(^|[.!?:]\s+)(?:DB:\s*)?(?:form\.)?publisher_dienststelle\b(?:\s*=)?/g,'$1Die erfasste herausgebende Dienststelle'],
  [/\b(?:form\.)?publisher_dienststelle\b/g,'die erfasste herausgebende Dienststelle'],
  [/\btitle_content_mismatch steht trotzdem auf 0\b/g,'die Marke «Titel passt nicht zum Inhalt» fehlt trotzdem'],
  [/\b(?:form\.)?title_content_mismatch=0\b/g,'keine Marke «Titel passt nicht zum Inhalt»'],
  [/\bactual_purpose ist leer\b/g,'der tatsächliche Zweck ist nicht erfasst'],[/\bactual_purpose leer\b/g,'tatsächlicher Zweck nicht erfasst'],
  [/\bkein data_field-Name\b/g,'kein Feldname'],[/\bdata_field (\d+) source_widgets \((\d+) Einträge\)/g,'Feld $1 der Databank mit $2 Eingabefeldern der Datei'],
  [/\bdata_field (\d+)\s*[–-]\s*(\d+)/g,'Felder der Databank (Nr. $1–$2)'],[/\bdata_field \d+: (\d+) Felder\b/g,'In der Databank $1 Felder'],
  [/\b(?:Das|das) eine data_field \(id (\d+), composite\b/g,'Das eine Feld der Databank (Nr. $1, zusammengesetzt'],[/\bin data_field\b/g,'in der Databank'],
  [/\bpypdf get_fields \(Namensliste\)/g,'Feldnamen aus der Datei'],[/\bform_field:/g,'Felder der Datei:'],
  [/\bform_similarity\b/g,'Ähnlichkeit'],[/\bjaccard_ech\b/g,'Anteil gleicher eCH-Elemente'],[/\bjaccard_names\b/g,'Anteil gleicher Feldnamen'],
  [/\bdocument\.doc_type\b/g,'Dokumentart'],[/\bdoc_type\b/g,'Art'],[/\bclassification_note\b/g,'Notiz zur Einordnung'],[/\bdocument #?(\d+)/g,'Dokument $1'],
  [/\bmit form_id (\d+)/g,'zu Formular $1'],[/\bform_id (\d+)/g,'Formular $1'],
  // the check of the edition online and the verdict on a file
  [/\bform_check\b/g,'Fassungsprüfung'],[/\b(veraltet_verdacht|nicht_gefunden|nicht_auffindbar)\b/g,(m,k)=>(LAB.check||{})[k]||k],
  [/\bnext_check_due (\S+?) (?:ist )?überfällig\b/g,'nächste Prüfung seit dem $1 fällig'],[/\bnext_check_due\b/g,'nächste Prüfung'],
  [/\s*\(load_currency[^)]*\)/g,''],
  [/\b(?:kein dokument_urteil-Eintrag|dokument_urteil ohne Zeile)\b/g,'kein Urteil über die Datei'],[/\bdokument_urteil\b/g,'Urteil über die Datei'],
  [/'?ersetzt_falsch_zugeordnetes'?/g,'ersetzt ein falsch zugeordnetes Formular'],[/= gleiche_ausgabe\b/g,'= gleiche Ausgabe wie'],
  [/\b(weiteres|kein|gleiche|aeltere)_(formular|ausgabe)\b/g,(m,a,b)=>a.replace('ae','ä')+' '+b[0].toUpperCase()+b.slice(1)],
  [/\b(databank_formular|databank_dvsh_eformular|pdf_kandidat)\b/g,(m,k)=>'«'+((LAB.online_gegen||{})[k]||k)+'»'],
  [/\bdata_export: live online_live\b/g,'In der Databank: live als Online-Formular'],[/\bonline_live\b/g,'live als Online-Formular'],
  [/\bdata_export (\S+): marken \{dvsh:false, live:true\}/g,'In der Databank am $1: Marke Live, keine Marke DVSH'],
  [/,\s*data_export und dashboard\b/g,' und in den Daten der Databank'],[/\bonline_name\b/g,'Name auf der Seite'],
  [/\.?;\s*Dossiertext in export_dossiers\.py Z\. [\d–-]+\./g,'.'],
  // the fingerprint of a file, its PDF metadata, the harvests and how a record was matched
  [/\bsha256 null\b/g,'kein Fingerabdruck'],[/\bvolle sha256\b/g,'voller Fingerabdruck'],[/\bder sha\b/g,'der Fingerabdruck'],
  [/\b(\d+) verschiedene sha256\b/g,'$1 verschiedene Fingerabdrücke'],
  [/\bKeine der (zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|\d+) sha(?:256)?\b/g,'Keiner der $1 Fingerabdrücke'],[/\bden (zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|\d+) sha(?:256)?\b/g,'den $1 Fingerabdrücken'],[/\b(der|die) (zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|\d+) sha(?:256)?\b/g,'$1 $2 Fingerabdrücke'],[/\bTreffer über sha\b/g,'Treffer über den Fingerabdruck'],
  [/= form\.file_hash\b/g,'= der Datei der Databank'],[/\b(?:form\.)?file_hash\b/g,'Fingerabdruck'],
  [/\/?CreationDate\b/g,'erstellt'],[/\/?ModDate\b/g,'geändert'],
  [/\bin dvsh_harvest\b/g,'in den DVSH-Abzügen'],[/\bin dvsh_assets_(\d{4}-\d\d-\d\d)[\w\/]*\.json\b/g,'im DVSH-Asset-Abzug vom $1'],
  [/\bdvsh_assets_(\d{4}-\d\d-\d\d)_formulare\/_info\.json\b/g,'DVSH-Asset-Abzug vom $1 (Formulare, Info)'],[/\bdvsh_assets_(\d{4}-\d\d-\d\d)[\w\/]*\.json\b/g,'DVSH-Asset-Abzug vom $1'],
  [/\b(?:von|des) assets_(\d{4}-\d\d-\d\d)\b/g,'des Asset-Abzugs vom $1'],[/\bin (?:den )?dvsh_assets\b/g,'in den DVSH-Asset-Abzügen'],[/\bdvsh_assets-/g,'DVSH-Asset-'],
  [/\bdvsh_assets\b/g,'DVSH-Asset-Abzüge'],[/\(inkl\. _info\)/g,'(inkl. Info-Abzug)'],
  [/\b(?:quellen\/korrekturen\/)?dvsh_abzug_(\d{4}-\d\d-\d\d)\.json,?\s*aufteilen\[\d+\]/g,'Korrektur zum DVSH-Abzug vom $1, Aufteilung'],
  [/\s*\(quellen\/korrekturen\/[\w.-]+\.json\)/g,''],[/\bquellen\/dokumente\/online_(\d{4}-\d\d-\d\d)\.json:/g,'Abruf der Online-Formulare vom $1:'],
  [/\bquellen\/dokumente\/uebernahme_(\d{4}-\d\d-\d\d)\.json:/g,'Übernahmeliste vom $1:'],[/,\s*wb\/[\w.-]+\.txt\b/g,''],[/^\w+\.py über\b/g,'Suche über'],
  [/\bdvsh_service:?\s*(\d+)/g,'DVSH-Service $1'],[/\bmatch_kind '?file'?/g,'über die Datei zugeordnet'],[/\('fuzzy'\)/g,'(ungefähr zugeordnet)'],
  [/\bdvsh_match\b/g,'Zuordnungsvermerk'],[/\blegacyUrl\b/g,'frühere Adresse'],
  [/\bsource_id (\d+)/g,'Quelle $1'],[/\bsources\b/g,'Quellen'],[/\bsource (\d+)/g,'Quelle $1'],
  [/\boriginalFilename\b/g,'Dateiname'],[/\bsourceCitations\b/g,'Quelle'],[/, parentId (\d+)/g,' (unter Org $1)'],
  [/\bweder portal_service noch shep_service enthält\b/g,'weder das Live-Portal noch SHEP enthält'],[/\bportal_service\b/g,'Live-Portal-Seite'],[/\bshep_service\b/g,'SHEP-Seite'],
  [/\bnotes «auto_draft»/g,'Notiz: automatisch entworfen'],[/\bauto_draft\b/g,'automatischer Entwurf'],
  // the field names of a note in its own words: Service, Formular, Abgabe …
  [/\bservice (\d+)/g,'Service $1'],[/\bform (\d+)/g,'Formular $1'],[/\bdvsh (\d+)/g,'DVSH $1'],[/\bdatei null\b/g,'keine Datei'],[/\brolle endpunkt\b/g,'Rolle Einreichungsziel'],
  [/\b(abgabe|voraussetzungen|kurzbeschreibung|quelle|rolle)(?= ['«]|:)/g,w=>w[0].toUpperCase()+w.slice(1)],
  [/\bnur «loginForm»/g,'nur ein Anmeldeformular'],[/\s*«searchText»/g,''],[/\bper Web[A-Z][a-z]+\b/g,'beim Abruf'],
  [/\b[Dd]er DVSH-End(?:punkt|point)(?: \d+)?/g,m=>(m[0]==='D'?'Das':'das')+' Einreichungsziel im DVSH'],[/\bDVSH-Endpoint\b/g,'Einreichungsziel im DVSH'],[/\bals (?:submission)?Endpoint\b/g,'als Einreichungsziel'],
  [/\bqid\s+(\d+(?:\s*[–-]\s*\d+)?(?:(?:\s*,\s*|\s+und\s+)\d+(?:\s*[–-]\s*\d+)?)*)/g,(m,l)=>(/[,–-]|und/.test(l)?'Fragen ':'Frage ')+l],[/\bcontrol_[a-z]+\s*/g,''],
  [/\s*\(form\.jotform\.com\/\d+(?:,\s*Abruf 200)?\)/g,''],[/\bAbruf 200\b/g,'abgerufen'],[/\s*\(Abruf «LEER»\)/g,''],
  [/\s*\((?:dateien\/)?\d+\.bin\)/g,''],[/\((?:dateien\/)?\d+\.bin,\s*/g,'('],[/\b(in|mit|aus|von|bei|zu)\s+(?:dateien\/)?\d+\.bin\b/g,'$1 einer Datei'],
  [/\bwie (?:dateien\/)?\d+\.bin\b/g,'wie eine Datei'],[/([A-Za-zÄÖÜäöü])\s+(?:dateien\/)?\d+\.bin\b/g,'$1'],
  [/(^|[.!?]\s+)(?:dateien\/)?\d+\.bin\b/g,'$1Eine Datei'],[/(?:dateien\/)?\b\d+\.bin\b/g,'eine Datei'],
  [/\s*\(sha [0-9a-f]{6,}…?\)/g,''],[/\bderselben sha256\b/g,'demselben Fingerabdruck'],[/\bsha(?:256)?\b/g,'Fingerabdruck'],
  [/\s*\((?:setConditions|contentid \d+|migrationsamt_pdfs leer)\)/g,''],
  [/\bB\.json führt für diesen Slug keine Datei\b/g,'die abgerufene Seitenliste nennt für diese Seite keine Datei'],
  [/\bDie Liste databank_formulare im Bundle ist leer\b/g,'Die abgerufenen Daten nennen kein Formular der Databank'],
  [/\bDer alte Slug fehlt in slugs\.txt vom\b/g,'Die alte Adresse fehlt in der Seitenliste vom'],[/\(online_ziel, /g,'('],
  [/\bbeim Slug\b/g,'bei der Seite'],[/\bder Slug\b/g,'die Seite'],[/\bDer Service-Slug nennt\b/g,'Die Seitenadresse des Service nennt'],
  // the three collections (services[].art 'sammlung') are a «Sammlung» on every page; older notes and the label say «Kategorie»
  [/\bin die Kategorie «/g,'in die Sammlung «'],[/\bDiese Kategorie ist kein Service\b/g,'Diese Sammlung ist kein Service']];
// a phrase put in at the start of a sentence starts with a capital
const leserText=t=>LESER_WORT.reduce((s,[re,w])=>s.replace(re,w),String(t||''))
  .replace(/(^|[.!?]\s+)(die (?:abgerufene Seitenliste|erfasste herausgebende|fehlende DVSH-Marke|DVSH-Marke|Marke «Titel)|der (?:Ablauf|tatsächliche)|keine (?:DVSH-Marke|Marke)|kein (?:Urteil|Fingerabdruck|Feldname)|nächste Prüfung|voller Fingerabdruck)/g,(m,a,b)=>a+b[0].toUpperCase()+b.slice(1));
// ---- the live portal services.sh.ch: is the Formular offered there? (forms[].live, services[].portal)
const LIVE_STAND=LAB.live_stand||{}, LIVE_ERKL=LAB.live_erkl||{}, LIVE_AUFF=LAB.live_auff||{}, QP=QA.portal||null;
// the two marks of every service and Formular (owner decision 2026-11-26), independent of each
// other: DVSH (the DVSH model holds it) and Live (services.sh.ch offers it) — quelldokumente.marken()
const MARKE=LAB.marke||{}, MARKE_ERKL=LAB.marke_erkl||{}, MARKE_KOMBI=LAB.marke_kombi||{},
  MARKE_NEIN=LAB.marke_nein||{}, MARKE_DVSH_WEG=LAB.marke_dvsh_weg||{},
  DVSH_GRUND=LAB.dvsh_grund||{}, DVSH_KORREKT=LAB.dvsh_korrekt||{}, DVSH_VORSCHLAG=LAB.dvsh_vorschlag||{}, DEFINITION=LAB.definition||{},
  MARKE_DVSH_WEG_KURZ=LAB.marke_dvsh_weg_kurz||{}, DVSH_GRUND_FORMULAR=LAB.dvsh_grund_formular||{};
// what reviewed migrations removed (quellenabgleich.entfernt): an old link says why and where the newer edition is
const ENTFERNT_GRUND=LAB.entfernt_grund||{}, ENTF=QA.entfernt||{formulare:[],services:[]}, entfF={}, entfS={};
(ENTF.formulare||[]).forEach(e=>{entfF[e.id]=e;}); (ENTF.services||[]).forEach(e=>{entfS[e.id]=e;});
const entfSatz=(e,art)=>`${art==='formular'?'Das Formular':'Der Service'} «${esc(e.titel||e.name||'')}» ist seit dem ${esc(fmtDate(e.datum))} nicht mehr in der Databank — ${esc(lab(ENTFERNT_GRUND,e.grund))}. ${esc(e.befund||'')}`
  +(e.neuere_ausgabe&&formById[e.neuere_ausgabe]?` Die neuere Ausgabe: ${formLink(formById[e.neuere_ausgabe].service_id,e.neuere_ausgabe,esc(formById[e.neuere_ausgabe].title))}.`:'')
  +(e.behalten_als&&formById[e.behalten_als]?` Dieselbe Datei hält: ${formLink(formById[e.behalten_als].service_id,e.behalten_als,esc(formById[e.behalten_als].title))}.`:'');
// the strict review of 2026-11-30 (forms[].einordnung): a Formular in a category says whose procedure it is
// or which procedure it supports; a Formular DVSH keeps against the strict verdict carries the verdict as a note
const STRENG=LAB.streng_urteil||{}, FREMD=LAB.fremde_stelle||{}, EINH=LAB.einordnung_hinweis||{};
function einordnungZeile(fm){
  const e=fm.einordnung; if(!e||e.art!=='kategorie') return '';
  const wo=e.stelle?'Verfahren von: '+esc(lab(FREMD,e.stelle)):(e.bezug_service_id&&svcById[e.bezug_service_id]?'Gehört zum Verfahren '+svcLink(e.bezug_service_id,esc(svcById[e.bezug_service_id].name)):'');
  return `<div class="small" style="margin:2px 0 4px">${wo?wo+' · ':''}<span class="muted">${esc(e.begruendung||'')}</span></div>`;
}
function einordnungBadge(fm){
  const e=fm.einordnung; if(!e) return '';
  const tip=leserText(e.art==='kategorie'?lab(EINH,'kategorie'):lab(EINH,'dvsh_vorrang'))+'\n'+(e.begruendung||'');
  return mkBadge(e.art==='kategorie'?'Strenge Prüfung: '+esc(lab(STRENG,e.streng)):'Strenge Prüfung: '+esc(lab(STRENG,e.streng))+' — bleibt wie im DVSH',tip);
}
// the reason in the wording of a service or of a Formular (a Formular can sit under a DVSH service)
const grundLab=(g,formular)=>formular&&DVSH_GRUND_FORMULAR[g]?DVSH_GRUND_FORMULAR[g]:lab(DVSH_GRUND,g);
// why the DVSH model lacks this service / Formular and whether the databank is right (dvsh_abgleich):
// the reason as a neutral mark, the verdict in the colour of who acts next
function dvshGrund(x, formular){
  const u=x.dvsh_abgleich; if(!u) return '';
  const tip=leserText(u.befund)+(u.vorschlag&&u.vorschlag!=='behalten'?'\nVorschlag: '+lab(DVSH_VORSCHLAG,u.vorschlag):'')+'\nBeleg: '+leserText(u.beleg)+'\nGeprüft gegen den DVSH-Abzug vom '+fmtDate(u.abzug)+' (Urteil und skeptische Zweitprüfung)';
  // a proposal carried out (the Formular now sits under the service the verdict named) is settled
  if(u.umgesetzt) return mkBadge('Warum nicht im DVSH: '+esc(grundLab(u.grund,formular)),tip)+stBadge('ok','Vorschlag umgesetzt',tip+'\n'+leserText(u.umgesetzt));
  return mkBadge('Warum nicht im DVSH: '+esc(grundLab(u.grund,formular)),tip)+stBadge(tonOf('dvsh_korrekt',u.korrekt),esc(lab(DVSH_KORREKT,u.korrekt)),tip);
}
// why a service lacks the DVSH mark although the databank once linked it (marken.dvsh_weg)
function dvshWegText(m){
  if(!m||!m.dvsh_weg) return '';
  return m.dvsh_weg==='unbelegt'?lab(MARKE_DVSH_WEG,'unbelegt').replace('{erster}',QA.marken&&QA.marken.dvsh_erster_abzug?fmtDate(QA.marken.dvsh_erster_abzug):'—')
    :lab(MARKE_DVSH_WEG,'geloescht').replace('{datum}',fmtDate(m.dvsh_weg));
}
// the tooltip of one mark: what the item has — or that the mark is missing, and what it means
const markeTip=(k,ja,key,weg)=>(ja?lab(MARKE,k)+' — '+lab(MARKE_ERKL,key)
  :lab(MARKE_NEIN,key)+' — diese Marke fehlt. Sie bedeutet: '+lab(MARKE_ERKL,key))+(weg?'\n'+weg:'');
function markenBadges(x, formular){
  const m=x.marken; if(!m) return '';
  const b=(k,ja)=>{const key=formular?k+'_formular':k, weg=k==='dvsh'&&!ja?dvshWegText(m):'';
    return `<span class="badge b-marke${ja?'':' muted'}" title="${esc(markeTip(k,ja,key,weg))}">${ja?'✓':'✗'} ${esc(ja?lab(MARKE,k):lab(MARKE_NEIN,key))}${weg?' · '+esc(lab(MARKE_DVSH_WEG_KURZ,m.dvsh_weg==='unbelegt'?'unbelegt':'geloescht')):''}</span>`;};
  return b('dvsh',m.dvsh)+(formular?'':b('live',m.live));
}
const LIVE_ORDER=['datei_live','inhalt_live','aeltere_live','neuere_live','online_live','service_live','nicht_live'];
// ---- the online forms behind «Online erledigen» (services[].online, quellenabgleich.portal.online)
const ONLINE_ZIEL=LAB.online_ziel||{}, ONLINE_ZUGANG=LAB.online_zugang||{}, ONLINE_GEGEN=LAB.online_gegen||{},
  ONLINE_GEGEN_ERKL=LAB.online_gegen_erkl||{};
const ONLINE_GEGEN_ORDER=['databank_formular','databank_dvsh_eformular','pdf_kandidat','keins'];
const gegenBadge=(k,tip)=>stBadge(tonOf('online',k),esc(lab(ONLINE_GEGEN,k)),(ONLINE_GEGEN_ERKL[k]||'')+(tip?'\n'+tip:''));
function onlineGegen(o){
  const f=o.gegenstueck_form_id!=null?formById[o.gegenstueck_form_id]:null;
  return gegenBadge(o.gegenstueck_art,leserText(o.beleg))+(f?` <span class="small">${formLink(f.service_id,f.id,esc(f.title))}</span>`:'');
}
// the online targets of one service (service page)
function onlineSection(s){
  const O=s.online; if(!O) return '';
  const F=O.formulare||[], Z=O.ziele||[];
  return `<h3 id="online">Wohin «Online erledigen» führt</h3>
  ${Z.map(z=>`<div class="small">${mkBadge(esc(lab(ONLINE_ZIEL,z.art)))} ${z.url&&/^https?:\/\/./.test(z.url)?`<a class="dlink" href="${esc(z.url)}" target="_blank" rel="noreferrer">Ziel ↗</a>`:'<span class="muted">kein Ziel hinterlegt</span>'} ${z.befund?'— '+esc(leserText(z.befund)):''}</div>`).join('')}
  ${F.length?`<div class="tscroll"><table class="ft fit stapel"><thead><tr><th>Online-Formular</th><th>Einsehbar</th><th>In der Databank</th></tr></thead><tbody>${F.map(o=>`<tr>
    <td><a class="dlink" href="${esc(o.start_url)}" target="_blank" rel="noreferrer" title="das Online-Formular öffnen (${esc(o.system||'')})">${esc(o.name)} ↗</a>${(o.schritte||[]).length?`<div class="small muted">Schritte: ${esc(o.schritte.join(' › '))}</div>`:''}</td>
    <td class="small">${esc(lab(ONLINE_ZUGANG,o.zugang))}${o.n_felder_sichtbar?` · ${nf(o.n_felder_sichtbar)} Felder sichtbar`:''}</td>
    <td>${onlineGegen(o)}</td></tr>`).join('')}</tbody></table></div>`:''}`;
}
const liveTon=k=>((LAB.ton_map||{}).live||{})[k];
// toned where someone acts (older edition there: the Dienststelle; newer: the databank), neutral where it is a fact
const liveBadgeOf=(k,tip)=>{const t=(LIVE_ERKL[k]||'')+(tip?'\n'+tip:'');
  return liveTon(k)?stBadge(liveTon(k),esc(lab(LIVE_STAND,k)),t):mkBadge(esc(lab(LIVE_STAND,k)),t);};
function liveBadge(fm){
  const L=fm.live; if(!L) return '';
  const wo=L.angebot||[];
  const tip=(wo.length?wo.map(w=>`${w.wie} auf ${w.seite}${w.label&&w.label!=='Formular'?' («'+w.label+'»)':''}`).join('\n')+'\n':'')
    +(QP&&QP.abzug?'Abzug von services.sh.ch vom '+fmtDate(QP.abzug):'');
  return `<span class="hubmeta">${liveBadgeOf(L.stand,tip)}${wo[0]?` <a class="dlink" href="${esc(wo[0].seite)}" target="_blank" rel="noreferrer" title="die Live-Seite auf services.sh.ch öffnen">Live-Seite ↗</a>`:''}</span>`;
}
// a target that names a host: the live portal also holds an empty «https://» (a button without target)
const istUrl=u=>/^https?:\/\/[^/\s]/.test(u||'');
// the service's live page with its buttons (what is to be corrected there stands with the open points)
function portalLine(s){
  if(!QP) return '';
  const P=s.portal||[];
  if(!P.length) return `keine Seite <span class="muted small">(Stand ${esc(fmtDate(QP.abzug))})</span>`;
  return P.map(p=>`<div><a class="dlink lt" href="${esc(p.url)}" target="_blank" rel="noreferrer">Seite des Services ↗</a>${
    p.aktualisiert?` <span class="muted small">aktualisiert ${esc(p.aktualisiert)}</span>`:''} — ${(p.aktionen||[]).length?plw(p.aktionen.length,'Schaltfläche','Schaltflächen')+' '+p.aktionen.map(a=>
      istUrl(a.url)||/^\//.test(a.url||'')?`<a class="dlink lt" href="${esc(/^\//.test(a.url)?QP.basis+a.url:a.url)}" target="_blank" rel="noreferrer">«${esc(a.art)}» ↗</a>`:`«${esc(a.art)}»`).join(', '):'keine Schaltfläche'}${
    p.zuordnung&&p.zuordnung!=='slug'?` <span class="muted small">(Seite umbenannt: ${esc(p.zuordnung)})</span>`:''}</div>`).join('');
}
// a long file name may break only after «_», «-» or «.» (each piece escaped on its own; .dname turns off
// hyphenation); a short one stays whole
const dateiWbr=t=>'<span class="dname">'+String(t||'').split(/(\s+)/).map(w=>w.length>32?w.split(/(?<=[_.\-])/).map(esc).join('<wbr>'):esc(w)).join('')+'</span>';
function dokName(d){
  const n=dateiWbr(d.titel||d.datei||d.sha256.slice(0,12));
  return d.url?`<a class="dlink" href="${esc(d.url)}" target="_blank" rel="noreferrer" title="Datei öffnen (${d.url.includes('shep.')?'SHEP-Portal':d.url.includes('services.sh.ch')?'Live-Portal services.sh.ch':'sh.ch'})">${n} ↗</a>`:n;
}
const dokForm=d=>{const f=d.form_id!=null?formById[d.form_id]:null;
  return f?`<div class="small">${d.stand==='erfasst'?'Formular':'zu Formular'} ${formLink(f.service_id,f.id,esc(f.title).replace(/\//g,'/<wbr>'))}</div>`:'';};
// the files of one service (service page)
function quellDokSection(s){
  const L=s.dokumente||[]; if(!L.length) return '';
  return `<h3 id="qdok">${pl(L.length,'Datei','Dateien')} aus DVSH, SHEP und services.sh.ch</h3>
  <div class="tscroll"><table class="ft fit stapel"><thead><tr><th>Datei</th><th>Rolle</th><th>Quelle</th><th>Stand in der Databank</th></tr></thead><tbody>${
    L.map(d=>`<tr><td>${dokName(d)}${d.datei&&d.datei!==d.titel?`<div class="small muted">${dateiWbr(d.datei)}</div>`:''}</td>
      <td class="small">${esc(lab(DOK_ROLLE,d.rolle))}${d.art&&d.art!=='formular'?' · '+esc(lab(DOK_ART,d.art)):''}</td>
      <td class="small qq">${d.quellen.map(qBadge).join(' ')}</td><td>${dokBadge(d)}${dokForm(d)}</td></tr>`).join('')}</tbody></table></div><p class="small">${goLink('abgleich','','Alle Dateien im Abgleich ›','inl')}</p>`;
}
// what the latest harvest changed for this service, one line per source
function aenderungLine(s){
  return (s.aenderungen||[]).map(a=>`<div>${qBadge(a.quelle)} ${a.art==='geaendert'
    ?`seit dem ${esc(fmtDate(a.vorher))}: ${esc(a.felder.map(f=>lab(FELD_QUELLE,f)).join(', '))}`
    :a.art==='neu'?`neu am ${esc(fmtDate(a.abzug))}`:`am ${esc(fmtDate(a.abzug))} nicht mehr enthalten`}</div>`).join('');
}
