// ==== A NEW PAGE — the places where it must be registered ==============================
//  1. navigation    one line in BEREICHE (rahmen.js): the page, its name and what a reader finds
//                   there. The bar, the row below it, the Start page and the footer read this table
//  2. view function function view<Name>() in the file of its area: starts with pageHead(title, one
//                   sentence, was, quelle, lesen) — one visible sentence, the rest folded; a wide
//                   table inside <div class="tscroll">; handlers set through .onclick (enhanceActs
//                   then makes them reachable by keyboard); a contact through kontaktHtml(); a new
//                   term through GLOSSAR + term(); no scroll call (placeAfterRender)
//  3. dispatch      one line in VIEWS below; in NO_SUB when the page reads no sub-segment, in
//                   DEFAULT_SUB (kern.js) when its default has a name, in pageKey() when a
//                   sub-segment opens a page of its own. Filters live in the address: the view redraws
//                   its list itself and calls setSub()
//  4. search index  the page is found by its line in BEREICHE (further words: SEITE_WORT); what it
//                   lists: its entries in searchIndex() (suche.js) and their type in SUCH_GRUPPEN
//  5. legend        what the four tones mark on the page: TONEX in renderLegend() (rahmen.js)
//  6. page check    its route in PAGES of scripts/check_pages.mjs (the check fails when the
//                   navigation offers a page that is not listed there); a bar (.tbar, .minibar)
//                   is summed as it is, a list that states its total is put into a .sumbox —
//                   its numbers (.sumn) must add up to its .sumtot (several columns of one
//                   table: each pair .sumn/.sumtot carries the same data-s); `open: true` there
//                   when the page folds much of its text (details, «weitere …»)
//  7. documents     the list of views in the docstring of citygov/present/build_dashboard.py
// A PAGE THAT GOES: its address moves into UMLEITUNG (rahmen.js) and into ALTE_ADRESSEN of the page
// check — a published address never dies. Figures of a page are computed in
// citygov/export/export_json.py (with their sum check) and only drawn here; colours and text sizes
// come from citygov/core/theme.py.
// ========================================================================================
// tabs that read no sub-segment: an unknown one is dropped and said at the top of the page
const NO_SUB=new Set(['home']);
let _lastRoute=null;
// the view of the current page; an unknown page says so (viewUnknown)
const VIEWS={home:()=>viewHome(), search:()=>viewSearch(), fields:()=>viewFields(),
  formulare:()=>viewFormulare(), gestaltung:()=>viewGestaltung(),
  katalog:()=>viewKatalog(), begriffe:()=>viewBegriffe(), esh:()=>viewEsh(), onceonly:()=>viewOnceonly(),
  recht:()=>viewRecht(), rules:()=>viewRules(), register:()=>viewRegister(), datenfluss:()=>viewDatenfluss(),
  methode:()=>viewMethode(), abgleich:()=>viewAbgleich(), datenmodell:()=>viewDatenmodell()};
function drawView(){(Object.prototype.hasOwnProperty.call(VIEWS,state.tab)?VIEWS[state.tab]:viewUnknown)();}
// a mistyped or stale page in a shared link: an explicit notice under the address as typed
function viewUnknown(){const m=document.getElementById('main');
  m.innerHTML=pageHead('Unbekannte Seite','Diese Seite gibt es in der Databank nicht («'+esc(String(state.tab))+'») — der Link ist veraltet oder vertippt.')
    +`<div class="nores">Oben einen Bereich wählen, oder ${goLink('home','','zum Start ›','inl')}</div>`;
  wireGo(m);}
// a view that fails says so in plain words, under the address that was asked for — never
// the previous page under the new address; the other pages keep working
function viewFailed(err){
  const m=document.getElementById('main'); if(!m) return;
  m.innerHTML=`<h1 class="view" tabindex="-1">Seite nicht dargestellt</h1>
    <div class="bootmsg err" role="alert" style="margin:0"><b>Diese Seite konnte nicht dargestellt werden.</b>
    <span>Beim Aufbau der Seite «${esc(hashOfState())}» ist ein Fehler aufgetreten. Die übrigen Seiten sind davon nicht betroffen:
    <a href="#home" data-go="home">zum Start</a> — oder die Seite neu laden.</span>
    <span class="small">Technische Meldung: ${esc(String((err&&err.message)||err||'unbekannt'))}</span></div>`;
  wireGo(m);
  try{console.error(err);}catch(e){}
}
function render(){
  let noSub=null; const uh=umleitHinweis; umleitHinweis='';
  if(NO_SUB.has(state.tab)&&state.sub!=='felder'){noSub=state.sub; state.sub='felder';}
  tipClose(false);
  // the place on the page being left is remembered before anything is redrawn
  if(_lastPage!==null&&_entry) _places[_entry]=placeNow();
  renderRahmen();
  try{drawView();}catch(err){viewFailed(err);}
  if(noSub!=null){let t=noSub; try{t=decodeURIComponent(noSub);}catch(e){}
    const m0=document.getElementById('main'); if(m0) m0.insertAdjacentHTML('afterbegin',`<div class="nores">Filter «${esc(t)}» ist auf dieser Seite unbekannt — gezeigt wird die ganze Seite.</div>`);}
  if(uh){const m0=document.getElementById('main'); if(m0) m0.insertAdjacentHTML('afterbegin',`<div class="nores">${uh}</div>`);}
  // on Start the page has a search field of its own: the one in the head steps back on a phone (dashboard.css)
  document.body.classList.toggle('auf-start',state.tab==='home');
  // explanations and keyboard access for what the view drew, then the legend of THIS page
  const mn=document.getElementById('main'); enhanceTips(mn); enhanceActs(mn); nameTables(mn);
  renderLegend(); enhanceTips(document.querySelector('header'));
  // the page title names the page (browser tab, bookmark, history); after a change of page
  // the focus moves to the page title, which a screen reader then reads — not on the first
  // load, and never away from a field the reader is typing in (that change is announced)
  const h=mn&&mn.querySelector('.view');
  // the page title without tag badges (e.g. «Sammelgruppe im DVSH»), which have no separator in the text
  const hc=h?h.cloneNode(true):null; if(hc) hc.querySelectorAll('.sammel,.badge,.tag').forEach(x=>x.remove());
  const SUF='Compliance-Databank Kanton Schaffhausen', ht=hc?hc.textContent.replace(/\s+/g,' ').trim():'';
  document.title=(ht&&ht!==SUF?ht+' — ':'')+SUF;
  const route=state.tab+'/'+state.service+'/'+state.sub;
  if(_lastRoute!==null&&route!==_lastRoute&&h){const ae=document.activeElement;
    if(ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)){const rl=document.getElementById('routelive'); if(rl) rl.textContent=h.textContent.trim();}
    else {if(!h.hasAttribute('tabindex')) h.setAttribute('tabindex','-1'); h.focus({preventScroll:true});}}
  _lastRoute=route;
  writeHash();
  placeAfterRender();
}
// header search: Enter (or a pause in typing) opens the results page
(()=>{const i=document.getElementById('gsearch'); if(!i) return; let t=null;
  const go=()=>{const q=i.value.trim(); if(!q) return; suchen(q);};
  i.addEventListener('keydown',e=>{if(e.key==='Enter'){clearTimeout(t);go();}});
  i.addEventListener('input',()=>{clearTimeout(t); t=setTimeout(()=>{if(i.value.trim().length>=3)go();},450);});})();
_fromUrl=true;
readHash();
render();
placeAfterReload();
window.__cgStarted=true;
