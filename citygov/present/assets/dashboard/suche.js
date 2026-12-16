// ---------- global search over everything the databank holds ----------
// the types of a hit, in the order the results page lists them (the pages and lists first, then the
// reader's objects); a group with a name that equals the query moves up, below the pages (viewSearch)
const SUCH_GRUPPEN=['Seite','Was fehlt','Formular','Service','Sammlung','Dienststelle','Thema','Angabe im Überblick','Angabe','Bezeichnung','Beilage','Gesetz','Artikel','Regel','Empfänger','eCH-Standard','eSH-Entwurf','Register','Glossar','Gestaltung','Rolle','Konzept','Quelldatei'];
const SUCH_MEHRZAHL={Seite:'Seiten des Dashboards','Was fehlt':'Was den Formularen fehlt','Angabe im Überblick':'Angaben über alle Formulare',Formular:'Formulare',Service:'Services',Sammlung:'Sammlungen',Dienststelle:'Dienststellen',Thema:'Themen',Angabe:'Angaben in Formularen',Bezeichnung:'Bezeichnungen',Beilage:'Beilagen',Gesetz:'Gesetze',Regel:'Regeln zum Umgang mit Daten','eCH-Standard':'eCH-Standards','eSH-Entwurf':'eSH-Entwürfe',Rolle:'Rollen',Konzept:'Konzepte',Quelldatei:'Dateien der Quellen'};
// further words under which a reader looks for a page: the names it had before, and words of its content
// (retention and deletion periods: the two pages that treat them)
const FRIST_WORT='Aufbewahrungsfrist Aufbewahrungsfristen Löschfrist Löschfristen Löschung';
const SEITE_WORT={home:'Übersicht',
  formulare:'Services Dienststellen Was fehlt Handlungsbedarf Lebenslage Lebenslagen Für Dienststellen Für den Kanton Recherche Bürgersicht',
  gestaltung:'Gestaltung der Formulare Erscheinungsbild Aussehen',
  katalog:'Datenkatalog', begriffe:'Begriffe', esh:'eSH Entwurf eSH-Katalog (Entwurf)',
  onceonly:'Once-Only Register Vorbefüllung vorbefüllbar Zugriff',
  recht:'Gesetzesstand Wirkung', rules:'Datenhandhabung Leitfaden Aufbewahrung Fristen '+FRIST_WORT,
  register:'Verzeichnis der Bearbeitungstätigkeiten Aufbewahrung '+FRIST_WORT,
  datenfluss:'Empfänger Bekanntgabe Weitergabe', methode:'Glossar Verlauf Farben Quellen Kennzahlen',
  abgleich:'DVSH SHEP Live-Portal services.sh.ch Quellen', datenmodell:'Parteien Rollen Konzepte Kennungen Exportvertrag JSON Schema'};
// common names of a law that its title does not hold (by level and SR/SHR number: the canton and the
// federation may use the same number). «AHV», «IV», «EO» need none: the abbreviation finds its laws
// (AHVG, AHVV) by itself (suchToks)
const GESETZ_AUCH={'cantonal|641.100':'Steuergesetz','cantonal|174.100':'Datenschutzgesetz','federal|235.1':'Datenschutzgesetz',
  'cantonal|172.200':'Verwaltungsrechtspflegegesetz'};
// usual short names of a Dienststelle that its name does not hold (by its name in the data)
const DST_AUCH={'Strassenverkehrs- und Schifffahrtsamt':['Strassenverkehrsamt'],'Betreibungs- und Konkursamt':['Betreibungsamt'],
  'SVA Schaffhausen':['Sozialversicherungsanstalt'],'Kindes- und Erwachsenenschutzbehörde':['KESB']};
// the names a kind of open point had before (printed lists, older links, some chips); a hit found only by
// one of them says so in its line («auch «Pflicht uneinheitlich»»). «Handlungsbedarf», the old name of
// all of them together, finds the page «Alle Formulare» (SEITE_WORT)
const FEHLT_AUCH={divergenz:['Standard-Divergenz angleichen'],divergenz_offen:['Mal Pflicht, mal freiwillig','Pflicht uneinheitlich'],
  dsfa:['DSFA-Entscheid offen'],dup:['Duplikat-Verdacht unentschieden'],echalt:['eCH-Standard nicht in Kraft'],
  entscheid_art:['Verfahrens-Ergebnis nicht belegt'],ermitteln:['Rechtsgrundlage zu ermitteln'],'keine-felder':['Datenfeld-Schicht fehlt'],
  offen:['Aufgabenbedarf offen'],ohne:['Felder ohne Grundlage bereinigen'],pruefung_faellig:['Online-Prüfung fällig'],
  rechtsmittel_default:['Rechtsmittel ohne Prüfvermerk'],sensibel_art5:['Grundlage nach KDSG Art. 5 benennen'],
  veraltet:['Formular-Fassung prüfen'],zuordnung:['eCH-Zuordnung korrigieren']};
let SIDX=null;
function searchIndex(){
  if(SIDX) return SIDX;
  // keys are built as written (kt) and read in small letters; their words in capitals stay apart (kz,
  // the abbreviation rule of suchToks)
  const ix=[]; const kt=s=>(s||'').toString();
  const formsByLaw={}, formsByArt={};
  DATA.forms.forEach(f=>(f.data_fields||[]).forEach(d=>(d.legal_basis||[]).forEach(b=>{
    if(b.law_id==null) return; (formsByLaw[b.law_id]=formsByLaw[b.law_id]||new Set()).add(f);
    (formsByArt[b.law_id+'|'+b.article_no]=formsByArt[b.law_id+'|'+b.article_no]||new Set()).add(f);})));
  const fmLink=f=>({tab:'fields',service:f.service_id,sub:'form-'+f.id,label:f.title});
  // the pages of the dashboard (BEREICHE), also under their former names
  // (the Start page too, also under its former name «Übersicht»; its line names the areas it leads to)
  const bereiche=BEREICHE.filter(b=>b.frage&&!b.fuss).map(b=>b.label);
  BEREICHE.forEach(b=>b.seiten.forEach(([t,n,w])=>{
    const sub=t==='home'?'Übersicht: die Bereiche '+bereiche.slice(0,-1).join(', ')+' und '+bereiche.slice(-1)+' mit ihren Seiten':b.label+(w?' · '+w:'');
    ix.push({t:'Seite',label:n,sub,key:kt(n+' '+w+' '+b.label+' '+(SEITE_WORT[t]||'')),go:{tab:t,service:'all',sub:'felder'}});}));
  const sp=GUIDE.find(g=>g.id==='speichern');
  if(sp) ix.push({t:'Seite',label:'Schutzstufe der Daten (ISV)',sub:'Umgang mit Daten · '+sp.frage,
    key:kt('Schutzstufe Informationssicherheit Informatiksicherheit ISV '+sp.frage),go:{tab:'rules',service:'all',sub:'speichern'}});
  // the three lists by who acts next (#formulare/all/f-wer-<tone>), also under the label of the tone that
  // every open point carries («Kanton entscheidet»); counted in the export
  const OP=((DATA.kopfzahlen||{}).offene_punkte)||{};
  FX_TONE.forEach(t=>ix.push({t:'Was fehlt',label:FX_WER[t][1],sub:`${tonLabel(t)} · ${pl(OP[t]||0,'offener Punkt','offene Punkte')}`,
    key:kt(tonLabel(t)+' '+FX_WER[t][1]),go:{tab:'formulare',service:'all',sub:'f-wer-'+t}}));
  // every kind of open point with its list of Formulare (#formulare/all/f-<kind>), counted in the export;
  // the key holds only words a reader sees: the name and its former names
  CAT_ORDER.filter(k=>TODO_BY[k]&&(KAT[k]||{}).formulare).forEach(k=>ix.push({t:'Was fehlt',label:fehltName(k),auch:FEHLT_AUCH[k]||[],
    sub:`${tonLabel(catTon(k))} · ${pl(KAT[k].formulare,'Formular','Formulare')}`,key:kt(fehltName(k)+' '+(FEHLT_AUCH[k]||[]).join(' ')),go:{tab:'formulare',service:'all',sub:'f-'+k}}));
  // every row of «Alle Angaben» once: which Formulare ask for it, before the single fields
  angIndex().alle.forEach(A=>ix.push({t:'Angabe im Überblick',label:A.name,
    sub:`${A.std} ${A.code}${A.esh?' (Entwurf des Kantons)':''} · auf ${pl(A.forms.size,'Formular','Formularen')}`,
    key:kt(A.name+' '+Object.keys(A.namen).join(' ')+' '+A.std+' '+A.el),go:{tab:'katalog',service:'all',sub:'q-'+filterTeil(A.std+'·'+A.el)}}));
  DATA.services.forEach(s=>ix.push({t:s.art==='sammlung'?'Sammlung':'Service',label:s.name,sub:[s.dienststelle,s.name_alt?'auch: '+s.name_alt:''].filter(Boolean).join(' · '),
    key:kt(s.name+' '+(s.name_alt||'')+' '+(s.dienststelle||'')),go:{tab:'fields',service:s.id,sub:'felder'}}));
  const qd={};
  DATA.services.forEach(s=>(s.dokumente||[]).forEach(d=>{if(d.stand==='erfasst') return;
    const e=qd[d.sha256]=qd[d.sha256]||{d,svcs:[]}; e.svcs.push(s);}));
  Object.values(qd).forEach(({d,svcs})=>ix.push({t:'Quelldatei',label:d.titel||d.datei||d.sha256.slice(0,12),
    sub:[lab(DOK_STAND,d.stand),svcs.map(s=>s.name).join(' · ')].join(' — '),key:kt((d.titel||'')+' '+(d.datei||'')+' '+(d.titel_gedruckt||'')),
    go:{tab:'fields',service:svcs[0].id,sub:'felder'}}));
  const recip={}, beil={}, ech={};
  // a title that occurs twice in one Service is told apart by the name of its file
  const doppelt={}; DATA.forms.forEach(f=>{const k=f.service_id+'|'+f.title; doppelt[k]=(doppelt[k]||0)+1;});
  DATA.forms.forEach(f=>{
    const svc=svcById[f.service_id];
    ix.push({t:'Formular',label:f.title,sub:[svc?svc.name:'',doppelt[f.service_id+'|'+f.title]>1?fpDatei(f)||f.kennung:''].filter(Boolean).join(' · '),
      key:kt(f.title+' '+(f.purpose||'')+' '+(f.kennung||'')+' '+(svc?svc.name+' '+(svc.dienststelle||''):'')+' '+(f.dienststelle||'')),go:fmLink(f)});
    (f.data_fields||[]).forEach((d,i)=>{
      // the key covers the Teilfelder and the eSH codes too; the hit opens the field on the page
      // of its Formular (…~feld-<i>)
      const ss=(d.subfields||[]).filter(s=>s&&typeof s==='object'&&s.name);
      const key=d.name+' '+(d.definition||'')+' '+(d.ech?d.ech.standard+' '+(d.ech.element||''):'')+' '+(d.esh?d.esh.code+' '+(d.esh.element||''):'')
        +' '+ss.map(s=>s.name+' '+(s.ech?s.ech.standard+' '+(s.ech.element||''):'')+' '+(s.esh?s.esh.code+' '+(s.esh.element||''):'')).join(' ');
      ix.push({t:'Angabe',label:d.name,
        sub:f.title+(d.ech&&d.ech.element?' · '+d.ech.standard+' '+d.ech.element:'')+(ss.length?' · Teilfelder: '+ss.slice(0,6).map(s=>s.name).join(', ')+(ss.length>6?' …':''):''),
        key:kt(key),go:Object.assign(fmLink(f),{sub:'form-'+f.id+'~feld-'+i})});
      if(d.ech&&d.ech.standard){const e=ech[d.ech.standard]=ech[d.ech.standard]||{titel:d.ech.standard_titel||'',n:0};e.n++;}
    });
    (f.disclosures||[]).forEach(x=>{const e=recip[x.empfaenger]=recip[x.empfaenger]||{forms:new Set(),arts:new Set()};e.forms.add(f);e.arts.add(`${x.short_title} ${x.article_no}`);});
    (f.beilagen||[]).forEach(b=>{const e=beil[b.bezeichnung]=beil[b.bezeichnung]||{forms:new Set(),halter:b.halter};e.forms.add(f);});
  });
  Object.entries(recip).forEach(([n,e])=>ix.push({t:'Empfänger',label:n,sub:`Bekanntgabe aus ${pl(e.forms.size,'Formular','Formularen')} · ${[...e.arts].slice(0,3).join(', ')}`,key:kt(n),go:{tab:'datenfluss',service:'all',sub:'e-'+filterTeil(n)}}));
  Object.entries(beil).forEach(([n,e])=>ix.push({t:'Beilage',label:n,sub:`verlangt in ${pl(e.forms.size,'Formular','Formularen')}${e.halter?' · Halter: '+lab(HALTER_DE,e.halter):''}`,key:kt(n),links:[...e.forms].slice(0,6).map(fmLink)}));
  Object.entries(ech).forEach(([c,e])=>ix.push({t:'eCH-Standard',label:c,sub:`${e.titel} · ${pl(e.n,'Datenfeld','Datenfelder')}`,key:kt(c+' '+e.titel),go:{tab:'katalog',service:'all',sub:'q-'+filterTeil(c)}}));
  (DATA.esh_katalog||[]).forEach(k=>ix.push({t:'eSH-Entwurf',label:k.code+' — '+k.titel,sub:`${pl(k.n_live||0,'Angabe','Angaben')} · kantonaler Entwurf, nicht offiziell`,
    key:kt(k.code+' '+k.titel+' '+(k.beschreibung||'')),go:{tab:'esh',service:'all',sub:k.code}}));
  // every law and every article with a page of its own (#recht/all/g-…, a-…); a law no Formular
  // cites is listed too — its page says so
  const gz=[];
  (DATA.laws||[]).filter(l=>l.last_checked!=='zitiert (unverifiziert)').forEach(l=>{
    const fms=formsByLaw[l.id]||new Set(), jl=lab(JUR_DE,l.jurisdiction_level);
    const nr=refNo(l.jurisdiction_level,l.sr_number,l.cantonal_ref,l.celex);
    const auch=GESETZ_AUCH[l.jurisdiction_level+'|'+l.sr_number]||'';
    // nm: the name the ranking reads — the common name counts as part of it; ga, nF, eb: the common
    // name, the number of Formulare and the level, for the order among equal hits (fo, below)
    ix.push(gz[gz.push({t:'Gesetz',label:lawKurz(l)+(lawLang(l)?' — '+lawLang(l):''),nm:auch?lawKurz(l)+(lawLang(l)?' — '+lawLang(l):'')+' '+auch:'',
      ga:auch,nF:fms.size,eb:EBENEN.includes(l.jurisdiction_level)?EBENEN.indexOf(l.jurisdiction_level):EBENEN.length,
      sub:`${jl}${nr?' · '+nr:''}${auch?' · auch «'+auch+'»':''}${fms.size?' · '+pl(fms.size,'Formular stützt','Formulare stützen')+' sich darauf':' · kein Formular stützt sich darauf'}`,
      key:kt(l.title+' '+(l.short_title||'')+' '+(l.sr_number||'')+' '+(l.cantonal_ref||'')+' '+(l.celex||'')+' '+auch),go:{tab:'recht',service:'all',sub:'g-'+l.id}})-1]);
    (l.articles||[]).forEach(a=>{const fa=formsByArt[l.id+'|'+a.article_no]||new Set();
      if(!a.heading&&!fa.size) return;
      ix.push({t:'Artikel',label:`${artLabel(a.article_no)} ${l.short_title||l.title}${a.heading?' — '+a.heading:''}`,
        sub:`${jl}${nr?' · '+nr:''}${fa.size?' · verlangt Angaben in '+pl(fa.size,'Formular','Formularen'):''}`,
        key:kt(artLabel(a.article_no)+' '+a.article_no+' '+(l.short_title||'')+' '+l.title+' '+(a.heading||'')+' '+(nr||'')),
        go:{tab:'recht',service:'all',sub:a.id!=null?'a-'+a.id:'g-'+l.id}});});
  });
  // the order of equal law hits (fo, suchFolge): the law more Formulare rest on first, then by level
  // (Bund, Kanton, …); laws of the same common name stand together, the cantonal one first
  // («Datenschutzgesetz»: KDSG, then DSG)
  const kant=EBENEN.indexOf('cantonal'), gleichN={};
  gz.forEach(e=>{if(e.ga) (gleichN[e.ga]=gleichN[e.ga]||[]).push(e);});
  const pos=new Map(gz.map((e,i)=>[e,i]));
  gz.forEach(e=>{const G=e.ga&&gleichN[e.ga].length>1?gleichN[e.ga]:null, g=G||[e];
    e.fo=[-Math.max(...g.map(x=>x.nF)),Math.min(...g.map(x=>x.eb)),Math.min(...g.map(x=>pos.get(x))),G&&e.eb===kant?0:1];});
  (DATA.datenhandhabung||[]).forEach((r,i)=>ix.push({t:'Regel',label:r.summary,sub:`${r.short_title||r.law_title} ${artLabel(r.article_no)} · ${lab(ASPECT,r.aspect)} · ${lab(SCOPE_DE,r.scope)}`,
    key:kt(r.summary+' '+(r.quote||'')+' '+(r.short_title||'')+' '+r.article_no),go:{tab:'rules',service:'all',sub:'wortlaut',anchor:'regel-'+i}}));
  (DATA.themenkatalog||[]).filter(t=>t.n_services).forEach(t=>ix.push({t:'Thema',label:t.gruppe,
    sub:`${t.bereich} · ${lab(KAT_DE,t.katalog)} · ${pl(t.n_services,'Service','Services')} — Themengruppe nach eCH-0049`,
    key:kt('Thema Lebenslage '+t.gruppe+' '+t.bereich+' '+lab(KAT_DE,t.katalog)),go:{tab:'formulare',service:'all',sub:'t-'+t.id}}));
  // the address carries the term as the filter, so the card is there even beyond the first 60
  (DATA.begriffe||[]).forEach(b=>ix.push({t:'Bezeichnung',label:b.vorschlag,
    sub:`${b.standard} ${b.element} · ${pl(b.labels.filter(l=>l.klasse==='variante').length,'Bezeichnung','Bezeichnungen')} anzugleichen`,
    key:kt(b.vorschlag+' '+b.labels.map(l=>l.label).join(' ')+' '+b.element),go:{tab:'begriffe',service:'all',sub:'alle~q-'+filterTeil(b.vorschlag),anchor:'beg-'+b.element_id}}));
  // a Dienststelle hit opens the list of its Formulare; its contact is drawn by the one contact
  // helper (viewSearch)
  DST.forEach(u=>{
    const o=u.offen||{}, nF=(u.formulare||[]).length, k=u.kontakt||[], auch=DST_AUCH[u.name]||[];
    ix.push({t:'Dienststelle',label:u.name,auch,nm:[u.name,...auch].join(' '),nF,sub:(u.department||'')
      +(nF?` · ${pl(nF,'Formular','Formulare')} · offene Punkte: ${nf(o.act)} ${tonLabel('act')}, ${nf(o.dec)} ${tonLabel('dec')}, ${nf(o.open)} ${tonLabel('open')}`:' · kein Formular in der Databank'),
      kontakt:k, key:kt([u.name,u.department||'',...auch].join(' ')),go:{tab:'formulare',service:'all',sub:'d-'+u.slug}});});
  // the Gestaltung der Formulare: its groups, its Merkmale and the canton's open decisions (the page is a «Seite»)
  if(GEST){
    const gg=sub=>({tab:'gestaltung',service:'all',sub});
    GGRP.forEach(g=>ix.push({t:'Gestaltung',label:g.label,sub:g.frage,key:kt('Gestaltung '+g.label+' '+g.frage),go:gg(g.key)}));
    (GEST.merkmale||[]).forEach(x=>ix.push({t:'Gestaltung',label:x.label,sub:`${lab(GL.gruppe,x.gruppe)} · ${x.frage}`,
      key:kt('Gestaltung '+x.label+' '+x.frage+' '+lab(GL.gruppe,x.gruppe)),go:gg('m-'+x.key)}));
    (GEST.entscheide||[]).forEach(e=>ix.push({t:'Gestaltung',label:e.label,sub:'Gestaltung der Formulare · ohne klare Praxis oder Regel — der Kanton legt fest',
      key:kt('Gestaltung Festlegung Kanton Praxis '+e.label),go:gg('e-'+e.key)}));
  }
  // Datenmodell & Once-Only: the roles, the concepts, the registers (the pages are «Seiten»)
  const dmg=(tab,sub)=>({tab,service:'all',sub:sub||'felder'});
  (PAR?PAR.rollen:[]).forEach(r=>{const x=((DM.parteien||{}).rollen||{})[r.code]||{};
    ix.push({t:'Rolle',label:r.label,sub:`${entRolle(r.entitaet)} · ${pl(x.parteien||0,'Partei','Parteien')} in ${pl(x.formulare||0,'Formular','Formularen')} · Vorschlag der Databank — ${r.erklaerung}`,
      key:kt('Rolle Partei '+r.label+' '+r.erklaerung),go:dmg('datenmodell','parteien')});});
  ((KONZ&&KONZ.konzepte)||[]).forEach(k=>ix.push({t:'Konzept',label:k.label,
    sub:`${k.gruppe} · ${pl(k.n_punkte,'Angabe','Angaben')} in ${pl(k.n_formulare,'Formular','Formularen')} · ${(k.mitglieder||[]).slice(0,4).map(e=>e.standard+' '+e.element).join(', ')}${(k.mitglieder||[]).length>4?' …':''}`,
    key:kt('Konzept '+k.label+' '+k.gruppe+' '+(k.mitglieder||[]).map(e=>e.standard+' '+e.element).join(' ')),go:dmg('datenmodell','k-'+k.code)}));
  if(REG){
    Object.values(REG_BY).forEach(k=>ix.push({t:'Register',label:k.name,sub:`${lab(DML.register_ebene,k.ebene)} · ${k.inhaber||''} · ${pl((k.zahlen||{}).bestaetigt||0,'Angabe','Angaben')} der Formulare`,
      key:kt('Register '+k.name+' '+(k.inhaber||'')+' '+(k.inhalt||'')+' '+(k.schluessel||'')),go:dmg('onceonly','r-'+k.code)}));
  }
  // the glossary of «Methode und Quellen»: a term is found by its word and by its explanation
  GLOSSAR.forEach(g=>ix.push({t:'Glossar',label:g.wort,sub:g.text,key:kt(g.wort+' '+g.text),
    go:{tab:'methode',service:'all',sub:'gl-'+g.id}}));
  // byte-identical entries never appear twice
  const seen=new Set();
  return SIDX=ix.filter(e=>{const k=e.t+'|'+e.label+'|'+(e.sub||'')+'|'+JSON.stringify(e.go||null)+'|'+JSON.stringify(e.links||[])+'|'+JSON.stringify(e.kontakt||null); if(seen.has(k)) return false; seen.add(k); return true;})
    .map(e=>{e.kz=(e.key.match(SUCH_KZ)||[]).join(' '); e.key=e.key.toLowerCase(); return e;});
}
// the characters of a word, and the words of a key that begin with two capitals (AHVG, AHVN13, AHVeasy)
const SUCH_WZ='A-Za-z0-9ÄÖÜäöüß', SUCH_KZ=new RegExp('(?<!['+SUCH_WZ+'])[A-ZÄÖÜ]{2}['+SUCH_WZ+']*','g');
// highlight BEFORE escaping: split the raw text on the tokens, escape each piece,
// wrap only the matches — a query like «amp» or «lt» can never break an entity. A token that the
// search reads as a whole word ({t, ganz}, suchToks) is marked only as a whole word («DSG» not in «KDSG»),
// or as the start of a word it begins («AHV» in «AHVG», stamm); longer words first, so «die» never
// cuts «Dienststelle». Case is matched by hand (ci): the start of a word must be in capitals
function hl(text,toks){
  const ci=w=>[...w].map(c=>{const k=c.toLowerCase(), g=c.toUpperCase();
    return k!==g&&k.length===1&&g.length===1?'['+k+g+']':c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}).join('');
  const T=toks.filter(Boolean).map(x=>typeof x==='string'?{t:x}:x).sort((a,b)=>b.t.length-a.t.length).map(x=>{
    if(!x.ganz) return ci(x.t);
    const ganz='(?<!['+SUCH_WZ+'])'+ci(x.t)+'(?!['+SUCH_WZ+'])';
    return x.stamm?ganz+'|(?<!['+SUCH_WZ+'])'+x.roh+'(?='+x.stamm+'(?!['+SUCH_WZ+']))':ganz;});
  const s=text==null?'':String(text);
  if(!T.length) return esc(s);
  const re=new RegExp('('+T.join('|')+')','g');
  return s.split(re).map((p,i)=>i%2?`<mark class="hl">${esc(p)}</mark>`:esc(p)).join('');
}
// the address of a search target, as the hash writes it
function hrefOf(g){
  if(!g) return '';
  const svc=g.tab==='fields'?String(g.service==null?'all':g.service):'all', sub=g.sub||'felder';
  return '#'+g.tab+(svc!=='all'||sub!=='felder'?'/'+encodeURIComponent(svc):'')+(sub!=='felder'?'/'+sub:'');
}
function goTo(g){
  if(!g) return;
  // ids are strings everywhere in state (hash segments, dataset values); a
  // numeric id from the index would never match String(s.id)
  state.tab=g.tab; state.service=g.service==null?'all':String(g.service); state.sub=g.sub||'felder';
  umleiten(); render();
  if(g.anchor){const t=document.getElementById(g.anchor);
    if(t){for(let d=t.closest('details');d;d=d.parentElement&&d.parentElement.closest('details')) d.open=true;
      t.scrollIntoView({behavior:MOTION});t.classList.add('flash');setTimeout(()=>t.classList.remove('flash'),1600);}
    else {const m=document.getElementById('main'); if(m) m.insertAdjacentHTML('afterbegin',`<div class="nores">Der gesuchte Eintrag wird auf dieser Seite nicht dargestellt (Anker «${esc(g.anchor)}» nicht gefunden) — die Seite zeigt den Gesamtbestand.</div>`);}}
}
// the words of a query: two characters or more, or a one-digit number («Art. 5»). A number and an
// abbreviation in capitals («DSG», «KESB», 2 to 7 characters) count as whole words (ganz). The
// abbreviation also finds the word it begins (stamm, tested in the original case): its law with «G»
// or «V» (AHVG, IVV, EOG, GBV), a number (AHVN13, ALV1) and, from three letters on, a name in small
// letters (AHVeasy) — never another abbreviation (IVSE, IVZ, GBP), and not at all when it names a law
// or a Dienststelle itself (BV, DSG, SVA: BVG and SVAG are other things).
// «Abs. 1», «lit. b», «Ziff. 3», «Bst. a» are left out: an article has one page, not one per paragraph
// (weg counts the left-out parts, for the line above the hits; roh keeps the word as typed); if
// nothing else was typed, the words are searched as typed. ql: the query without those parts, for
// «the name equals the query»
const SUCH_TEIL=new Set(['abs.','abs','lit.','lit','ziff.','ziff','bst.','bst']);
let SUCH_NAMEN=null;
const suchNamen=()=>SUCH_NAMEN||(SUCH_NAMEN=new Set([...(DATA.laws||[]).map(l=>l.short_title),
  ...DST.flatMap(u=>u.name.split(/[^A-Za-zÄÖÜäöüß0-9]+/))].filter(Boolean)));
function suchToks(q){
  const raw=String(q||'').split(/\s+/).filter(Boolean), r=[], rest=[]; r.weg=0;
  const wort=w=>{const t=w.toLowerCase(); if(t.length<2&&!/^\d$/.test(t)) return;
    const abk=/^[A-ZÄÖÜ][A-ZÄÖÜ0-9]{1,6}$/.test(w);
    r.push({t,roh:w,ganz:/^\d/.test(t)||abk,stamm:abk&&!suchNamen().has(w)?'(?:[GV]|[A-ZÄÖÜ]?\\d{1,3}'+(w.length>2?'|[a-zäöüß]+':'')+')':''});};
  for(let i=0;i<raw.length;i++){const t=raw[i].toLowerCase();
    if(/^(abs|lit|ziff|bst)\.\S+$/.test(t)){r.weg++; continue;}
    if(SUCH_TEIL.has(t)){r.weg++; if(/^(\d+[a-z]*|[a-z]{1,2})[.,;)]?$/.test((raw[i+1]||'').toLowerCase())) i++; continue;}
    rest.push(raw[i]); wort(raw[i]);}
  if(!r.length&&r.weg){r.weg=0; raw.forEach(wort);}
  r.ql=(r.weg?rest.join(' '):String(q||'').trim()).toLowerCase();
  r.forEach(x=>{x.re=ganzWort(x.t); x.st=x.stamm?new RegExp('(?<!['+SUCH_WZ+'])'+x.roh+x.stamm+'(?!['+SUCH_WZ+'])'):null;});
  return r;
}
// short words a page name may leave out («Verzeichnis der Bearbeitungstätigkeiten»)
const SUCH_FUELL=new Set(['der','die','das','und','für','von']);
// the name of a hit for «equals the query»: its label up to « — » («Baugesetz — Gesetz über …», «eSH-0001 — …»)
const suchName=e=>e.label.toLowerCase().split(' — ')[0];
// a word with a boundary on both sides
const ganzWort=t=>new RegExp('(^|[^a-z0-9äöü])'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|[^a-z0-9äöü])');
// the order of two equal hits: by fo (laws, searchIndex). One key for all entries keeps the sort
// consistent; entries of another type keep their order among themselves (the page lists each type apart)
const SUCH_FO0=[0,0,'',1];
const suchFolge=(a,b)=>{const x=a.fo||SUCH_FO0, y=b.fo||SUCH_FO0;
  for(let i=0;i<x.length;i++) if(x[i]!==y[i]) return x[i]<y[i]?-1:1; return 0;};
// the hits of a query, best first: all words must occur — a number («5», «17b») or an abbreviation in
// capitals only as a whole word or as the start of a word it begins (stamm), so «5» never finds
// Art. 15 or 5a and «DSG» never the KDSG; a page may lack the short words of SUCH_FUELL. Then: the
// name equals the query, every word in the name, the name begins with the first word, every word
// whole; among equal laws suchFolge. With `max` the count may stop early.
function suchTreffer(q,max){
  const W=suchToks(q); if(!W.length) return [];
  const Wk=W.filter(w=>!SUCH_FUELL.has(w.t)), wVon=e=>e.t==='Seite'&&Wk.length?Wk:W;
  // s: the text in small letters, so: the same in its original case (for the start of a word)
  const in1=(s,so,w)=>w.ganz?w.re.test(s)||!!(w.st&&so&&w.st.test(so)):s.includes(w.t);
  const alle=e=>wVon(e).every(w=>in1(e.key,e.kz,w));
  if(max) {const r=[]; for(const e of searchIndex()){if(alle(e)){r.push(e); if(r.length>=max) break;}} return r;}
  const ql=W.ql;
  return searchIndex().filter(alle)
    .map(e=>{const N=e.nm||e.label, L=N.toLowerCase(), V=wVon(e);
      return {e,sc:(suchName(e)===ql?8:0)+(V.every(w=>in1(L,N,w))?4:0)+(L.startsWith(W[0].t)?2:0)+(V.every(w=>w.re.test(e.key))?1:0)};})
    .sort((a,b)=>b.sc-a.sc||suchFolge(a.e,b.e)).map(x=>x.e);
}
// a hit whose name, or one of its former or usual names, equals the query
const suchGleich=(e,ql)=>suchName(e)===ql||(e.auch||[]).some(a=>a.toLowerCase()===ql);
// a Dienststelle looked for by one word of its name («Migrationsamt», «Grundbuchamt», «SVA»): only a word
// that points to no place or level (DST_ALLG, also «Dienststelle» itself) and occurs in no other name
// («Amt», «Abteilung», «Dienst» do), and only a Dienststelle with Formulare in the databank
const DST_ALLG=new Set(['schaffhausen','kanton','kantons','kantonal','kantonale','kantonaler','kantonales',
  'interkantonal','interkantonale','interkantonales','dienststelle']);
let DST_WORT=null;
const dstWorte=n=>n.toLowerCase().split(/[^a-z0-9äöüß]+/).filter(Boolean);
const dstWort=(e,ql)=>{
  if(!DST_WORT){DST_WORT={}; DST.forEach(u=>new Set(dstWorte(u.name)).forEach(w=>DST_WORT[w]=(DST_WORT[w]||0)+1));}
  return !SUCH_FUELL.has(ql)&&!DST_ALLG.has(ql)&&DST_WORT[ql]===1&&e.nF>0&&dstWorte(e.label).includes(ql);};
// open the results page for a query (the search field in the head, the one on the Start page)
function suchen(q){state.tab='search'; state.service='all'; state.sub=encodeURIComponent(q); render();}
function viewSearch(){
  const m=document.getElementById('main');
  let q=''; try{q=decodeURIComponent(state.sub||'');}catch(e){q=state.sub||'';}
  if(q==='felder') q='';
  // never rewrite the box while the reader is typing after a space: a debounce
  // render must not strip the trailing blank
  const inp=document.getElementById('gsearch'); if(inp&&inp.value.trim()!==q) inp.value=q;
  const tk=suchToks(q), toks=tk.map(x=>x.t);
  let h=pageHead(q?'Suche: «'+esc(q)+'»':'Suche',
    q?'Alle Wörter müssen vorkommen, die Reihenfolge spielt keine Rolle. Ein Kürzel in Grossbuchstaben zählt als ganzes Wort («DSG» nicht im KDSG) und findet seine Gesetze und Nummern («AHV»: AHVG, AHVV, AHVN13).'
      +(tk.weg?' «Abs.», «lit.», «Ziff.» und «Bst.» bleiben weg: gesucht wird der ganze Artikel.':'')
     :'Ein Suchfeld für Seiten, Formulare, Services, Dienststellen, Themen, Angaben, Gesetze und Artikel, Regeln, Standards und Register.');
  if(!toks.length){m.innerHTML=h+'<div class="nores">Mindestens ein Wort mit zwei Zeichen eingeben — z. B. «AHV-Nummer», «Art. 17b», «Steuerverwaltung», «Strafregisterauszug», «eCH-0044», «eSH-0001».</div>';return;}
  const hits=suchTreffer(q);
  const byT={}; hits.forEach(x=>(byT[x.t]=byT[x.t]||[]).push(x));
  // the pages stay on top; then the group with a name that equals the query («Steuerverwaltung», «KESB»:
  // the Dienststelle; «Art. 5 Abs. 1 KDSG»: the article), and the Dienststellen when one word of a name
  // points to one of them (dstWort: «Migrationsamt»)
  const ql=tk.ql, erste=SUCH_GRUPPEN.find(t=>t!=='Seite'&&byT[t]&&byT[t].some(e=>suchGleich(e,ql)));
  const vorne=[erste,erste!=='Dienststelle'&&(byT.Dienststelle||[]).some(e=>dstWort(e,ql))?'Dienststelle':''].filter(Boolean);
  const order=['Seite',...vorne,...SUCH_GRUPPEN.filter(t=>t!=='Seite'&&!vorne.includes(t))];
  // the groups with hits: a jump strip above the results
  h+=`<div class="sgruppen">${order.filter(t=>byT[t]).map(t=>`<button type="button" class="tcat" data-sg="${esc(t)}">${esc(SUCH_MEHRZAHL[t]||t)} <b>${nf(byT[t].length)}</b></button>`).join('')}${hits.length?'':'<span class="rstat">keine Treffer</span>'}</div>`;
  if(!hits.length&&toks.length>1) h+=`<div class="nores">Alle Wörter müssen im selben Eintrag vorkommen. Mit einem einzelnen Begriff suchen (${tk.map(x=>`<a class="simlink" data-q="${esc(x.roh)}">${esc(x.roh)}</a>`).join(' · ')}) oder die Schreibweise des Gesetzestexts verwenden — Fristen stehen dort meist als Zahlwort («zehn Jahre»), nicht als Ziffer.</div>`;
  // only the first ten hits of a group are built — a common word start matches thousands;
  // «weitere N anzeigen» builds the rest of that group when the reader asks for it
  const FIRST=10, linkStore=[], groups={};
  // a hit found only by a former name shows that name, so the reader sees why it is there
  const auchVon=e=>{if(!(e.auch||[]).length||toks.every(t=>e.label.toLowerCase().includes(t))) return '';
    const a=e.auch.find(x=>toks.every(t=>x.toLowerCase().includes(t))); return a?' · auch «'+a+'»':'';};
  const row=(e,t)=>{const li=linkStore.push(e)-1, sub=(e.sub||'')+auchVon(e);
    return `<div class="srow"><div>
        ${e.go?`<a class="slink" data-li="${li}" href="${esc(hrefOf(e.go))}">${hl(e.label,tk)}</a>`:`<div>${hl(e.label,tk)}</div>`}
        ${sub?`<div class="small muted">${hl(sub,tk)}</div>`:''}
        ${e.kontakt?`<div class="small muted">${kontaktHtml(e.kontakt)}</div>`:''}
        ${(e.links||[]).length?`<div class="small">→ ${e.links.map((g,k)=>`<a class="simlink" data-li="${li}" data-k="${k}" href="${esc(hrefOf(g))}">${esc(g.label)}</a>`).join(' · ')}</div>`:''}</div></div>`;};
  let gi=0;
  order.forEach(t=>{const L=byT[t]; if(!L) return; const id='sg'+(gi++); groups[id]={t,L};
    h+=`<div class="card sres" data-sgz="${esc(t)}"><h2 class="sgt">${esc(SUCH_MEHRZAHL[t]||t)} <span class="muted">${nf(L.length)}</span></h2>${L.slice(0,FIRST).map(e=>row(e,t)).join('')}`;
    if(L.length>FIRST) h+=`<a class="simlink small" data-showmore="${id}">weitere ${nf(L.length-FIRST)} anzeigen</a>`;
    h+=`</div>`;});
  m.innerHTML=h;
  m.querySelectorAll('.simlink[data-q]').forEach(a=>a.onclick=()=>{state.sub=encodeURIComponent(a.dataset.q);render();});
  const plain=e=>!(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button);
  const wire=root=>{
    root.querySelectorAll('a.slink').forEach(a=>a.onclick=e=>{if(!plain(e)) return; e.preventDefault(); goTo(linkStore[+a.dataset.li].go);});
    root.querySelectorAll('.simlink[data-k]').forEach(a=>a.onclick=e=>{if(!plain(e)) return; e.preventDefault(); goTo(linkStore[+a.dataset.li].links[+a.dataset.k]);});};
  wire(m);
  m.querySelectorAll('[data-sg]').forEach(b=>b.onclick=()=>{const z=[...m.querySelectorAll('[data-sgz]')].find(x=>x.dataset.sgz===b.dataset.sg); if(z) z.scrollIntoView({behavior:MOTION});});
  m.querySelectorAll('[data-showmore]').forEach(a=>a.onclick=()=>{const g=groups[a.dataset.showmore], card=a.parentElement;
    const n0=card.querySelectorAll('.srow').length, fokus=document.activeElement===a;
    a.insertAdjacentHTML('beforebegin',g.L.slice(FIRST).map(e=>row(e,g.t)).join(''));
    // the group is marked as shown in full: a return by Back/Forward opens it again
    card.setAttribute('data-shown',a.dataset.showmore); a.remove(); wire(card);
    // the keyboard goes on at the first new hit, not at the top of the page
    if(fokus){const r=card.querySelectorAll('.srow')[n0], z=r&&r.querySelector('a'); if(z) z.focus({preventScroll:true});}});
}
