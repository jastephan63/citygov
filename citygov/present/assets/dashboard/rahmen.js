// ---------- the frame: four areas, the pages inside them, and where old addresses lead ----------
// ONE table names every page a reader can choose: the bar at the top draws the areas, the row below
// it the pages of the current area, the Start page the same table as a table of contents, and the
// footer the area «Über die Databank». A page that is not in this table is reached from another page
// (a service, a Formular, a law) and belongs to the area BEREICH_VON names.
//   seiten: [tab, name in the navigation, what the reader finds there (Start page, title)]
//   extern: a page of its own file, opened beside the dashboard
const BEREICHE=[
  {key:'home',label:'Start',seiten:[['home','Start','']]},
  {key:'formulare',label:'Formulare',frage:'Was verlangt ein Formular — und was fehlt ihm?',seiten:[
    ['formulare','Alle Formulare','nach Dienststelle, Thema oder Lücke filtern; jedes Formular mit seinen Angaben, Beilagen und Rechtsgrundlagen'],
    ['gestaltung','Gestaltung im Vergleich','Schrift, Farben, Barrierefreiheit, Kontaktangaben']],
   extern:[['dossiers/index.html','Dossiers zum Drucken','eine druckbare Seite je Service']]},
  {key:'angaben',label:'Angaben',frage:'Welche Daten verlangt der Kanton — und heissen sie überall gleich?',seiten:[
    ['katalog','Alle Angaben','je Element eines Standards eine Zeile, mit den Formularen, die danach fragen'],
    ['begriffe','Bezeichnungen','gleiche Angabe, gleicher Name: was anzugleichen ist'],
    ['esh','Ohne eCH-Standard','Angaben, für die kein eCH-Standard gilt, und der Entwurf eSH des Kantons'],
    ['onceonly','Was Register schon wissen','Angaben und Beilagen, die eine Behörde schon hat']]},
  {key:'recht',label:'Recht',frage:'Auf welchem Gesetz beruht eine Angabe — und wie ist mit ihr umzugehen?',seiten:[
    ['recht','Gesetze und Artikel','jedes zitierte Gesetz mit den Formularen, die sich darauf stützen'],
    ['rules','Umgang mit Daten','Regeln zum Speichern, Weitergeben und Löschen, im Wortlaut oder in einfacher Sprache'],
    ['register','Zweck, Empfänger, Fristen','je Dienststelle und Formular: wozu, an wen, wie lange'],
    ['datenfluss','Datenfluss','wer wem Daten weitergibt']]},
  {key:'ueber',label:'Über die Databank',fuss:true,frage:'Wie ist die Databank gebaut, und woher stammen ihre Daten?',seiten:[
    ['methode','Methode und Quellen','wie geprüft wird, was Farben heissen, Glossar, Verlauf'],
    ['abgleich','Abgleich mit DVSH, SHEP und Live-Portal','was die Quellen führen und was hier fehlt oder dazukommt'],
    ['datenmodell','Datenmodell','Rollen, Konzepte, dauerhafte Kennungen, Exporte']]}];
// pages without an entry of their own in the navigation, and the area they belong to
const BEREICH_VON={fields:'formulare'};
BEREICHE.forEach(b=>b.seiten.forEach(([t])=>{BEREICH_VON[t]=b.key;}));
const bereichVon=tab=>BEREICHE.find(b=>b.key===BEREICH_VON[tab])||null;
// the name a page carries in the navigation (and as its title), for a link or a heading that names it
const seiteName=tab=>{for(const b of BEREICHE) for(const x of b.seiten) if(x[0]===tab) return x[1]; return tab;};

// ---------- the filters of the Formulare list live in its address ----------
// #formulare/all/<part>~<part>… — d-<Dienststelle> · t-<Themengruppe id | ohne> · f-<what is
// missing: a category of DATA.labels.todo_cats, wer-act | wer-dec | wer-open, stufe-1…4> ·
// w-<a further filter of the list> · q-<text>. One part of each kind; the order is free.
const FILTER_ARTEN=['d','t','f','w','q'];
const filterTeil=v=>encodeURIComponent(v).replace(/~/g,'%7E');
function filterLesen(sub){
  const f={}; if(!sub||sub==='felder') return f;
  String(sub).split('~').forEach(x=>{const m=/^([a-z])-(.*)$/.exec(x); if(!m||!FILTER_ARTEN.includes(m[1])||!m[2]) return;
    let v=m[2]; try{v=decodeURIComponent(v);}catch(e){} f[m[1]]=v;});
  return f;
}
const filterSub=f=>FILTER_ARTEN.filter(k=>f[k]!=null&&String(f[k])!=='').map(k=>k+'-'+filterTeil(f[k])).join('~')||'felder';
// the links every page uses for a filtered list — txt is html the caller escaped
const listLink=(f,txt,cls)=>goLink('formulare',filterSub(f)==='felder'?'':filterSub(f),txt,cls||'dlink');
const fehltLink=(key,txt,cls)=>listLink({f:key},txt,cls);
const themaLink=(id,txt,cls)=>listLink({t:String(id)},txt,cls);
// a law or one of its articles on its own page (#recht/all/g-<law id>, #recht/all/a-<article id>)
const lawLink=(lawId,artId,txt,cls)=>goLink('recht',artId!=null?'a-'+artId:'g-'+lawId,txt,cls||'dlink');

// ---------- old addresses ----------
// Every address the dashboard ever published keeps leading to the place where its content lives now
// (printed briefings, the dossiers, e-mails). [tab, sub] of the new place; called by readHash() and
// goHref(), so no page ever sees an old tab. scripts/check_pages.mjs walks ALTE_ADRESSEN.
// An old list address could join two of these filters (#todo/all/wer-act~stufe-1); the list takes one
// of each kind, so the first is kept and render() says so above the page (umleitHinweis)
let umleitHinweis='';
const _fehlt=s=>{const T=String(s||'').split('~').filter(x=>/^wer-(act|dec|open)$/.test(x)||/^stufe-\d$/.test(x)||TODO_BY[x]);
  // the filters in the words of the list (fxWort, formulare.js)
  if(T.length>1) umleitHinweis=`Der frühere Link verband ${T.map(x=>'«'+esc(fxWort('f',x))+'»').join(' und ')}. Die Liste filtert nach einem davon: gezeigt wird «${esc(fxWort('f',T[0]))}».`;
  return T.length?'f-'+T[0]:null;};
const UMLEITUNG={
  dienststellen:s=>['formulare',s==='felder'?'felder':'d-'+s],
  todo:s=>['formulare',_fehlt(s)||(s==='art-recherche'?'f-wer-open':s==='art-entscheid'?'f-wer-dec':s==='art-bereinigung'?'f-wer-act':'felder')],
  kanton:s=>s==='schutzstufe'?['rules','speichern']:['formulare',_fehlt(s)||'f-wer-dec'],
  recherche:s=>['formulare',_fehlt(s)||'f-wer-open'],
  lebenslagen:s=>['formulare',/^g-\d+$/.test(s)?'t-'+s.slice(2):'felder'],
  buerger:()=>['home','felder'],
  guide:()=>['rules','einfach'],
  datenmodell:s=>/^[ga]-\d+$/.test(s)?['recht',s]:s==='gesetzesstand'||s==='wirkung'?['recht','felder']:null};
// the older forms of an address: #tree/<id>, #info/<id>, #dienststellen/<slug>
function umleiten(){
  if(state.tab==='tree'||state.tab==='info'){state.tab='fields';state.sub='gesetze';}
  if(state.tab==='dienststellen'&&state.service!=='all'&&state.sub==='felder') state.sub=state.service;
  // the list of all services was the page #fields without a service
  if(state.tab==='fields'&&state.service==='all'){state.tab='formulare';state.sub='felder';}
  const u=UMLEITUNG[state.tab], z=u&&u(String(state.sub||'felder'));
  if(z){state.tab=z[0];state.sub=z[1];}
  // a service id is meaningful on the service page only
  if(state.tab!=='fields') state.service='all';
}

// Datenstand: WHEN the underlying facts were true — not only when the file was built
function datenstandText(){
  const ds=DATA.datenstand||{}, oc=ds.online_check||{}, xs=ds.xsd_sweep||{};
  const p=[];
  if(ds.dvsh_harvest) p.push('DVSH-Abzug '+fmtDate(ds.dvsh_harvest)+(ds.dvsh_stand?' (letzte Änderung im Modell '+fmtDate(ds.dvsh_stand)+')':''));
  else if(ds.dvsh_stand) p.push('DVSH-Modell '+fmtDate(ds.dvsh_stand));
  if(ds.shep_harvest) p.push('SHEP-Abzug '+fmtDate(ds.shep_harvest));
  if(ds.portal_harvest) p.push('Live-Portal services.sh.ch '+fmtDate(ds.portal_harvest));
  if(oc.date) p.push(`Online-Prüfung: vollständig ${fmtDate(oc.full_date||oc.date)}${oc.full_date&&oc.date!==oc.full_date?', Nachprüfung '+fmtDate(oc.date)+' ('+pl(oc.n_recent||0,'Formular','Formulare')+')':''} — ${nf(oc.n_checked)}/${nf(oc.n_forms)} Formulare geprüft${oc.n_overdue?', '+pl(oc.n_overdue,'Wiedervorlage überfällig','Wiedervorlagen überfällig'):''}${oc.n_never?', '+nf(oc.n_never)+' nie geprüft':''}`);
  else p.push('Online-Prüfung: noch keine');
  if(xs.date) p.push(`XSD-Prüfung ${fmtDate(xs.date)} (${pl(xs.n,'Standard','Standards')} geprüft${xs.n_xsd!=null?', '+nf(xs.n_xsd)+' mit eigener XSD, '+nf(xs.n-xs.n_xsd)+' ohne':''})`);
  p.push('Gesetze: Stand je SHR-PDF');
  p.push('erstellt '+fmtDate(ds.build||DATA.generated_at||''));
  // a layer the export had to leave out (its table was missing) is said, never passed over
  if((ds.uebersprungen||[]).length) p.push('beim Export ausgelassen: '+ds.uebersprungen.join('; '));
  return p.join(' · ');
}
// citation verification levels, counted once in export_json (build_dashboard.py refuses an
// export without this key)
const ZIT=DATA.zitate;

// ---------- the bar at the top, the pages of the area, the path, the footer ----------
const plainClick=e=>!(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button);
function renderRahmen(){
  // the search field keeps its words only as long as the results are shown
  const gs=document.getElementById('gsearch'); if(gs&&state.tab!=='search'&&document.activeElement!==gs) gs.value='';
  // the explanation of the colours belongs to the page it was opened on
  const lb=document.getElementById('legbox'); if(lb) lb.open=false;
  const b=bereichVon(state.tab), top=document.getElementById('topnav'), sub=document.getElementById('subnav'), fuss=document.getElementById('fuss');
  const on=x=>x?' class="on" aria-current="page"':'';
  const link=(t,txt,cur,tip)=>`<a href="#${t}" data-go="${t}"${on(cur)}${tip?` title="${esc(tip)}"`:''}>${txt}</a>`;
  if(top){top.innerHTML=BEREICHE.filter(x=>!x.fuss).map(x=>link(x.seiten[0][0],esc(x.label),b===x)).join(''); wireGo(top);}
  if(sub){const S=b&&b.seiten.length+(b.extern||[]).length>1?b:null;
    sub.hidden=!S;
    sub.innerHTML=S?(S.fuss?`<b>${esc(S.label)}</b>`:'')+S.seiten.map(([t,n,w])=>link(t,esc(n),t===state.tab,w)).join('')
      +(S.extern||[]).map(([h,n,w])=>`<a href="${h}" target="_blank" rel="noreferrer" title="${esc(w)}">${esc(n)} ↗</a>`).join(''):'';
    wireGo(sub);}
  if(fuss&&!fuss._da){fuss._da=true; const ds=DATA.datenstand||{}, U=BEREICHE.find(x=>x.fuss);
    const st=[ds.dvsh_harvest&&'DVSH '+fmtDate(ds.dvsh_harvest),ds.portal_harvest&&'Live-Portal '+fmtDate(ds.portal_harvest),'Seite '+fmtDate(String(ds.build||DATA.generated_at||'').slice(0,10))].filter(Boolean);
    fuss.innerHTML=`<span class="fussz"><b>${esc(U.label)}</b>${U.seiten.map(([t,n])=>`<a href="#${t}" data-go="${t}">${esc(n)}</a>`).join('')}</span>
      <span class="fussz fstand" title="${esc('Datenstand: '+datenstandText())}">Stand: ${esc(st.join(' · '))}</span>
      ${ZIT.unverifiziert>0?`<span class="fussz">${stBadge(tonOf('verif','unverifiziert'),esc(`${nf(ZIT.unverifiziert)} von ${nf(ZIT.total)} Zitaten noch unverifiziert`),'unverifiziert = noch nicht am Gesetzestext geprüft — eine Wissenslücke der Databank, kein Befund über die Verwaltung')}</span>`:''}`;
    wireGo(fuss); enhanceTips(fuss);}
}
// the path above a page that is not in the navigation: [html of a link | text, …], the last one the page itself
const krume=teile=>`<nav class="krume" aria-label="Pfad">${teile.filter(Boolean).map((t,i,a)=>`<span${i===a.length-1?' aria-current="page"':''}>${t}</span>`).join('<i aria-hidden="true">›</i>')}</nav>`;
// ---------- legend: «Farbe = wer als Nächstes handelt» + the Kennzeichen of this page ----------
// Drawn after the view, from what #main actually shows: the four tones always as one
// block (a tone the page does not use is faded, «hier:» says what it marks on this page),
// then only the Kennzeichen the page draws («Kennzeichen, keine Bewertung») — the data
// standard first, like everything that has an order. A page without either has no legend.
function renderLegend(){
  const main=document.getElementById('main'), leg=document.getElementById('legend'); if(!main||!leg) return;
  const has=sel=>!!main.querySelector(sel);
  const hasTxt=(sel,ch)=>[...main.querySelectorAll(sel)].some(e=>e.textContent.includes(ch));
  // what each tone marks on this page — the data standard first
  const TONEX={
    formulare: {ok:'kein offener Punkt dieser Art',act:'Punkte, die eine Dienststelle an ihrem Formular ändert',
      dec:'Punkte, die auf einen Entscheid des Kantons warten',open:'Punkte, die die Databank noch nachschlagen muss — kein Befund über die Verwaltung'},
    fields: {ok:'geltender eCH-Standard · Grundlage belegt · Text geprüft · Gesetz und Formular aktuell · live auf services.sh.ch',
      act:'anders verlangt oder anders bezeichnet als auf den übrigen Formularen · Angabe ohne Grundlage · neuere Ausgabe online · auf services.sh.ch zu korrigieren',
      dec:'kein geltender eCH-Standard · mal Pflicht, mal optional · ähnliche Formulare · Folgenabschätzung',
      open:'Standard, Grundlage, Empfänger, Ergebnis oder Rechtsmittel noch nachzuschlagen · nächste Prüfung des Formulars fällig · neuere Fassung eines Gesetzes · Zitat ungeprüft'},
    methode: {ok:'geprüftes Zitat · Artikel belegt oder aufgabennotwendig · Angabe mit eCH-Element',act:'offene Punkte, die eine Dienststelle an ihrem Formular ändert',
      dec:'offene Punkte, die auf einen Entscheid des Kantons warten',open:'offene Punkte, die die Databank noch nachschlagen muss'},
    recht: {ok:'Gesetz in der gelesenen Fassung in Kraft',open:'neuere Fassung des Gesetzes — die Databank liest die zitierten Artikel nach'},
    katalog: {ok:'überall gleich verlangt',act:'einzelne Formulare weichen von der Praxis der übrigen ab',dec:'mal Pflicht, mal optional: der Kanton legt es fest'},
    begriffe: {ok:'der Vorschlag selbst · Bezeichnung in Ordnung',act:'Bezeichnung angleichen · Feld aufteilen',
      dec:'Vorschlag unter Vorbehalt: der Kanton entscheidet',open:'die Databank korrigiert ihre Zuordnung'},
    register: {act:'besonders schützenswerte Datenfelder ohne Grundlage',dec:'Datenschutz-Folgenabschätzung: Entscheid offen',
      open:'Grundlage nach KDSG Art. 5 offen'},
    rules: {dec:'Schutzstufe der Daten (ISV) nicht festgelegt',open:'Zitat unverifiziert'},
    datenmodell: {dec:'Rollenliste und Vorschlag eines Elements: der Kanton bestätigt · ohne klare Praxis legt der Kanton das Element fest'},
    onceonly: {dec:'Zugriff je Register und Angaben von Familienangehörigen: der Kanton entscheidet · Rollenliste: der Kanton bestätigt'},
    abgleich: {ok:'Datei als Formular erfasst · gleicher Inhalt wie ein Formular · Begleitdokument (kein Formular) · live auf services.sh.ch, live mit gleichem Inhalt oder als Online-Formular · Online-Formular als Formular oder eFormular erfasst · DVSH-Abgleich «richtig so»',
      act:'die Quelle bietet eine ältere Ausgabe an als das Formular der Databank · auf services.sh.ch zu korrigieren (Schaltfläche ohne Ziel, falsches Ziel, Sitzungslink, andere Datei)',
      open:'Datei noch nicht geprüft oder nicht lesbar · Formular noch nicht übernommen · Online-Formular ohne Papierfassung · Portal bietet eine neuere Ausgabe an (die Databank übernimmt sie) · DVSH-Abgleich «Fehler der Databank», «teilweise richtig» oder «Entscheid nötig» — die Databank korrigiert oder entscheidet'},
  };
  const tx=TONEX[state.tab]||{};
  // on #gestaltung the tones speak the layer's words (DATA.gestaltung.labels: the findings of a tone
  // and what the tone adds); elsewhere the panel «Gestaltung» of a Formular (.gpanel) lights no tone
  // of the data standard — it gets a block of its own below, in the layer's words
  const gst=state.tab==='gestaltung'&&!!GEST;
  const hasOut=sel=>[...main.querySelectorAll(sel)].some(e=>!e.closest('.gpanel'));
  const drawn=t=>hasOut(`.st-${t},.t-${t}${t==='ok'?',.t-ok2':''}`);
  const T=['ok','act','dec','open'], shown=T.filter(drawn);
  const tonBlk=shown.length?`<div class="legblk"><div class="leghd">${gst?'Farbe nur bei einem Befund — er beschreibt einen Unterschied und verlangt keine Änderung':'Farbe = wer als Nächstes handelt'}</div><ul class="tleg">${
    T.map(t=>{const on=shown.includes(t);
      if(gst) return `<li${on?'':' class="zero"'}>${SW(t)}<span class="legt" title="${esc(gTonTip(t))}"><b>${esc(gTonWords(t))}</b> <span class="tw">${esc((TON[t]||{}).farbe||'')}</span><span class="legex">${esc(gTonZusatz(t))}</span></span></li>`;
      return `<li${on?'':' class="zero"'}>${SW(t)}<span class="legt" title="${esc(tonTip(t))}"><b>${esc(tonLabel(t))}</b> <span class="tw">${esc((TON[t]||{}).farbe||'')}</span>${on&&tx[t]?`<span class="legex">hier: ${esc(tx[t])}</span>`:''}</span></li>`;}).join('')}</ul></div>`:'';
  // the panel «Gestaltung» of a Formular: its tones in the layer's words, apart from «wer handelt»
  const gT=!gst&&GEST&&has('.gpanel')?T.filter(t=>has(`.gpanel .st-${t},.gpanel .t-${t}`)):[];
  const gBlk=gT.length?`<div class="legblk"><div class="leghd">Gestaltung der Formulare — Farbe nur bei einem Befund</div><ul class="tleg">${
    gT.map(t=>`<li>${SW(t)}<span class="legt" title="${esc(gTonTip(t))}"><b>${esc(gTonWords(t))}</b> <span class="legex">${esc(gTonZusatz(t))}</span></span></li>`).join('')}</ul></div>`:'';
  // Kennzeichen: [present on this page?, sample html, text] — the data standard first
  const MK=[
    [()=>has('.edt'),'<span class="edt">⟨Typ⟩</span>','Datentyp laut offiziellem eCH-XSD — in diesem Typ wird die Angabe ausgetauscht (☰: mit offizieller Codeliste)'],
    [()=>has('.eshb,.sfe.esh'),'<span class="eshb">eSH</span>','eSH-Code — Entwurf des Kantons, nie offizielles eCH'],
    [()=>has('.regc'),'<span class="regc">↺</span>','Das Einwohnerregister führt diese Angabe bereits'],
    [()=>hasTxt('.b-sens,.pfc,.badge,th,.rstat','⛨'),'<span class="badge b-sens">⛨</span>','besonders schützenswert (KDSG Art. 2 Abs. 1 lit. d)'],
    [()=>has('.mk-federal,.mk-cantonal,.mk-communal,.mk-interkantonal,.mk-eu,.lawchip .mk-open'),`${jur('federal')} ${jur('cantonal')} ${jur('communal')} ${jur('eu')}`,'Rechtsebene des Erlasses; «Ebene offen» (gestrichelt), wo sie nicht belegbar ist'],
    // the full explanation of each mark stands in its own tooltip (MARKE_ERKL)
    [()=>has('.b-marke,.nodv'),'<span class="badge b-marke">✓ DVSH</span> <span class="badge b-marke">✓ Live</span>','Zwei unabhängige Marken je Service und Formular. DVSH: im Dienstleistungsmodell des Kantons geführt — beim Formular: das DVSH bietet seine Datei an oder beschreibt seine Felder. Live: auf dem Portal services.sh.ch angeboten. In den Listen ◆/◇ DVSH ja/nein, ●/○ Live ja/nein.'],
    [()=>has('.esvc'),'<span class="esvc">ohne Formular</span>','Service ohne Formular in der Databank, mit seinem Kanal laut DVSH (eService, E-Mail, vor Ort …)'],
    [()=>hasTxt('.badge.mk','aus anderen Formularen'),'<span class="badge mk">aus anderen Formularen</span>','Herkunft des Vorschlags: der Begriff stammt aus anderen Formularen des Kantons (nie erfunden)'],
    [()=>has('.flowsvg,.mkline'),'<span class="mkline"></span>','systematisch — regelmässige Meldung von Gesetzes wegen'],
    [()=>has('.flowsvg,.mkline.dash'),'<span class="mkline dash"></span>','auf Anfrage — Amtshilfe im Einzelfall'],
    [()=>has('.llnum'),'<span class="llnum">①</span>','Nummer des Services in der Tabelle der Themengruppe'],
    [()=>has('.gdist:not(.dmdist)'),'<span class="gdbx"></span>','gemessene Werte (Gestaltung) — grau und ohne Bewertung; die Farbe steht nur bei einem Befund'],
    [()=>has('.gurt .badge.mk,.gfr .badge.mk'),'<span class="badge mk">Hinweis</span>','Gestaltung: «Hinweis», «betroffen», «entfällt» — eine Feststellung ohne Farbe. Auf einem Formular steht auch «keine klare Praxis» ohne Farbe: Der Kanton legt einmal je Merkmal fest'],
  ];
  const mks=MK.filter(([t])=>t());
  const mkBlk=mks.length?`<div class="legblk"><div class="leghd">Kennzeichen, keine Bewertung</div><ul class="tleg mkl">${
    mks.map(([,s,l])=>`<li>${s}<span>${esc(l)}</span></li>`).join('')}</ul></div>`:'';
  const lh=document.getElementById('legbox'); if(lh) lh.hidden=!(tonBlk||gBlk||mkBlk);
  const html=tonBlk+gBlk+mkBlk;
  // redrawn only when it changes (the observer calls this after every change in #main)
  if(leg._raw!==html){leg._raw=html; leg.innerHTML=html; enhanceTips(leg);}
}
