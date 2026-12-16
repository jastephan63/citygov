const state = {service:'all', tab:'home', sub:'felder'};
// scrolling to a target glides — unless the reader's system asks for reduced motion
const MOTION=(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)?'auto':'smooth';
// ---- German labels: ONE source (citygov/core/labels.py -> data_export.json -> DATA.labels) ----
// A code that has no label renders visibly as ⟨code⟩ — never raw, never silently.
const LAB=DATA.labels||{};
const lab=(m,c)=>(c==null||c==='')?'':(((m||{})[c])||('⟨'+c+'⟩'));
const ESH_STATUS=LAB.esh_status||{entwurf:'Entwurf'};
const DFTYPE=LAB.dftype||{}, SENS=LAB.sens||{}, HSENS=SENS, OUTCOME_DE=LAB.outcome||{}, RM_DE=LAB.rm||{},
  RM_STATUS=LAB.rm_status||{}, HALTER_DE=LAB.halter||{}, OBLIG_DE=LAB.oblig||{}, CHAN_DE=LAB.chan||{},
  ENDPOINT_DE=LAB.endpoint||{}, DVSH_STATUS=LAB.dvsh_status||{}, MODE_DE=LAB.mode||{}, DIV_DE=LAB.div||{},
  CHECK_DE=LAB.check||{}, JUR_DE=LAB.jur||{}, ASPECT=LAB.aspect||{}, SCOPE_DE=LAB.scope||{},
  KAT_DE=LAB.kat||{}, TRIGGER_DE=LAB.trigger||{}, DISP_DE=LAB.disposition||{}, MINMAX_DE=LAB.minmax||{},
  TODO_ART=LAB.todo_art||{}, TODO_CATS=LAB.todo_cats||[];
const TODO_BY=Object.fromEntries(TODO_CATS.map(c=>[c[0],c]));
// a category the labels do not know still renders (visibly marked), never crashes the board
const todoCat=k=>TODO_BY[k]||[k,'⟨'+k+'⟩','st-open','recherche',''];
// ---- one status language: the colour says who acts next (DATA.labels.ton / ton_map) ----
// every status is drawn with st-ok · st-act · st-dec · st-open; a code without a tone
// entry is not settled — grey, never green. Kennzeichen (level of law, ⛨, DVSH/SHEP,
// ↺ Once-Only, channel) are neutral and outlined: they mark, they do not judge.
const tonOf=(dom,code)=>((LAB.ton_map||{})[dom]||{})[code]||'open';
const SW=t=>`<i class="sw t-${t}"></i>`;
// the colour in words, for a title: «(rot: Dienststelle handelt)»
const tonWords=t=>{const x=(LAB.ton||{})[t]||{}; return `(${x.farbe||'⟨'+t+'⟩'}: ${x.label||'⟨'+t+'⟩'})`;};
// a status badge: tinted surface, tone border, swatch and a visible short label; the
// title (raw text, escaped here) explains it and names who acts next. label arrives escaped
const stBadge=(t,label,tip,cls,attrs)=>`<span class="badge st-${t}${cls?' '+cls:''}" title="${esc((tip?tip+'\n':'')+tonWords(t))}"${attrs||''}>${SW(t)}${label}</span>`;
// a Kennzeichen as a badge: outlined, neutral — label arrives escaped, tip raw
const mkBadge=(label,tip,cls)=>`<span class="badge mk${cls?' '+cls:''}"${tip?` title="${esc(tip)}"`:''}>${label}</span>`;
// shareable links: state lives in location.hash (#tab/serviceId/sub), read at
// startup and on back/forward, written by render()
// the canonical (omitted) sub per tab: #begriffe === #begriffe/all/angleichen,
// #rules === #rules/all/einfach
const DEFAULT_SUB={begriffe:'angleichen',rules:'einfach'};
const defSub=tab=>DEFAULT_SUB[tab]||'felder';
function readHash(){
  // ALWAYS reset every part: a missing segment means its default, otherwise a
  // stale state.sub survives the browser's Back and the old hash gets
  // re-pushed — the "back button does nothing" loop
  const p=(location.hash||'').replace(/^#/,'').split('/');
  state.tab=p[0]||'home';
  state.service=p[1]||'all';
  state.sub=p[2]||'felder';
  // an address of an earlier version of the dashboard leads to the new place (rahmen.js);
  // writeHash then shows the new address
  umleiten();
}
// hash changes this page wrote itself and whose hashchange event is still to come
let _writingHash=0;
// a render triggered by the URL itself (startup, Back/Forward) may normalise
// the hash, but must REPLACE it — pushing would trap the Back button
let _fromUrl=false;
// history.replaceState can throw on pages opened from a local file in some
// browsers; the hash then simply is not normalised — rendering never depends on it.
// The entry keeps its state (the mark the scroll rule below reads)
function safeReplace(h){try{if(history.replaceState){history.replaceState(history.state,'',h);return true;}}catch(e){}return false;}
// the address of the current state, as the hash writes it
function hashOfState(){
  const svc=state.tab==='fields'?String(state.service):'all';
  const sub=state.sub===defSub(state.tab)?'felder':state.sub;
  return '#'+state.tab+(svc!=='all'||sub!=='felder'?'/'+svc:'')+(sub!=='felder'?'/'+sub:'');
}
function writeHash(){
  const fromUrl=_fromUrl; _fromUrl=false;
  const svc=state.tab==='fields'?String(state.service):'all';
  const sub=state.sub===defSub(state.tab)?'felder':state.sub;
  const h=hashOfState();
  if(location.hash===h) return;
  if(fromUrl&&safeReplace(h)) return;
  // a hand-written or shared link may spell the SAME state non-canonically
  // (#fields/40/felder vs #fields/40). Rewriting it as a new history entry
  // would trap the back button, so normalise in place instead.
  const p=(location.hash||'').replace(/^#/,'').split('/');
  const same=(p[0]||'home')===state.tab&&(p[1]||'all')===svc&&(p[2]||'felder')===sub;
  if(same&&safeReplace(h)) return;
  // successive search queries (debounce while typing) share ONE history entry
  if(/^#search\//.test(location.hash)&&/^#search\//.test(h)&&safeReplace(h)) return;
  // (counted only when the address really changes: only then a hashchange event follows)
  const was=location.href; location.hash=h; if(location.href!==was) _writingHash++;
}
// ---------- where a page opens: ONE rule, applied at the end of render() ----------
// A new page opens at its top. Back and Forward return to the place the reader left, with
// the folded lists as they were. A redraw of the same page (a filter, a segment, a toggle)
// stays where it is. No click handler scrolls on its own; one that leads to an anchor (a
// category card, the block of a Formular) jumps there after render().
// Every history entry carries a mark of its own in history.state (it survives Back,
// Forward and a reload); the place is remembered per mark, for this visit.
try{history.scrollRestoration='manual';}catch(e){}
const _places={}; let _entry=null, _nav=null, _lastPage=null;
const entryMark=()=>{try{const s=history.state; return s&&s.cg?String(s.cg):null;}catch(e){return null;}};
// the mark of the current entry; where the browser refuses a state (some do for local
// files) the address stands in for it
function markEntry(){
  let k=entryMark();
  if(!k){k=Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    try{history.replaceState({cg:k},'');}catch(e){}
    if(entryMark()!==k) k=location.hash||'#';}
  return k;
}
// which page the address names — the filters and segments of one page share it
function pageKey(){
  const s=String(state.sub||'');
  const part=state.tab==='fields'?(s.startsWith('form-')?s.split('~')[0]:'')
    :BEREICH_VON[state.tab]==='recht'?rechtSeite(s)
    :state.tab==='search'?s:'';
  return state.tab+'/'+state.service+'/'+part;
}
// the place on the page as it stands: scroll position, which folded lists are open, which
// hit lists are shown in full
function placeNow(){
  const m=document.getElementById('main');
  if(!m) return null;
  return {page:_lastPage, y:window.scrollY,
    det:[...m.querySelectorAll('details')].map(d=>d.open?'1':'0').join(''),
    rows:[...m.querySelectorAll('tr.katforms')].map(r=>r.hidden?'0':'1').join(''),
    more:[...m.querySelectorAll('[data-shown]')].map(x=>x.getAttribute('data-shown'))};
}
function placeBack(p){
  const m=document.getElementById('main'); if(!m||!p) return;
  (p.more||[]).forEach(id=>{const a=m.querySelector('[data-showmore="'+String(id).replace(/[^a-z0-9]/gi,'')+'"]'); if(a&&a.onclick) a.onclick();});
  // a row or a folded part may be filled only when it opens ([data-lazy]): it is opened by its own
  // handler, and the parts one after the other, so that those inside are there when their turn comes
  const R=[...m.querySelectorAll('tr.katforms')], lazy=x=>!!x.querySelector('[data-lazy]');
  if(R.length===String(p.rows||'').length) R.forEach((r,i)=>{const on=p.rows[i]==='1', t=r.previousElementSibling;
    if(r.hidden!==on) return;
    if(lazy(r)&&t&&t.onclick){t.onclick(); return;}
    r.hidden=!on; if(t) t.setAttribute('aria-expanded',String(on));});
  const det=String(p.det||''), D=()=>m.querySelectorAll('details');
  if(D().length===det.length||lazy(m)) for(let i=0;i<det.length;i++){const d=D()[i], on=det[i]==='1'; if(!d) break;
    d.open=on; if(on&&d.ontoggle&&lazy(d)) d.ontoggle();}
  window.scrollTo(0,Number(p.y)||0);
}
// true while a Back/Forward render returns to a remembered place: the jump to an anchor
// (focusCat, fpZeig) is then left out
const comingBack=()=>!!(_nav&&_nav.traverse&&_places[entryMark()||location.hash||'#']);
// a filter of the page as it stands changed (the view redraws its list itself): the address
// follows, in the same history entry — Back leaves the page, it does not undo filter by filter
function setSub(sub){state.sub=sub||'felder'; _fromUrl=true; writeHash(); _lastRoute=state.tab+'/'+state.service+'/'+state.sub;}
// called at the end of render(): open at the top, return to the place, or stay
function placeAfterRender(){
  const nav=_nav; _nav=null;
  const page=pageKey(), mark=markEntry(), back=nav&&nav.traverse?_places[mark]:null;
  const fresh=_lastPage!==null&&page!==_lastPage;
  _entry=mark; _lastPage=page;
  if(back&&back.page===page) placeBack(back);
  else if(fresh) window.scrollTo(0,0);
}
// a reload returns to the place as well (the browser's own restoration is switched off above)
window.addEventListener('pagehide',()=>{try{sessionStorage.setItem('cgPlace',JSON.stringify({h:location.hash,p:placeNow()}));}catch(e){}});
function placeAfterReload(){
  try{const nt=((performance.getEntriesByType('navigation')||[])[0]||{}).type, s=JSON.parse(sessionStorage.getItem('cgPlace')||'null');
    if((nt==='reload'||nt==='back_forward')&&s&&s.p&&s.h===location.hash&&s.p.page===_lastPage) placeBack(s.p);}catch(e){}
}
// how the latest navigation came about, where the browser has the Navigation API
// ('traverse' = Back/Forward)
let _navType=null;
try{if(window.navigation&&navigation.addEventListener) navigation.addEventListener('navigate',e=>{_navType=e.navigationType;});}catch(e){}
window.addEventListener('hashchange',()=>{
  const type=_navType; _navType=null;
  if(_writingHash>0){_writingHash--;return;}
  const asked=location.hash;
  // Back/Forward: the Navigation API says so; without it, an entry that already carries a
  // mark (or an address with a remembered place) is one the reader has been on before
  _nav={traverse:type?type==='traverse':!!(entryMark()||_places[location.hash||'#'])};
  _fromUrl=true;readHash();render();
  // a link the page had to correct shows its notice at the top
  if(location.hash!==asked) window.scrollTo(0,0);
});
const DEPT_ORDER=['Baudepartement','Departement des Innern','Erziehungsdepartement','Finanzdepartement','Volkswirtschaftsdepartement'];
// departments in that order, any other A–Z after them
const deptCmp=(a,b)=>{const ia=DEPT_ORDER.indexOf(a), ib=DEPT_ORDER.indexOf(b);
  return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b,'de');};
function deptName(s){return (s.department||'(ohne Departement)').trim();}

// ---- indexes + in-browser reconciliation (computed, never stored) ----------
const lawById={}, svcById={};
DATA.laws.forEach(l=>lawById[l.id]=l);
DATA.services.forEach(s=>svcById[s.id]=s);
// the categories (services[].art 'sammlung'; since the strict review of 2026-11-30 «Dokumente anderer Stellen»,
// «Ohne Verfahren: interne Blätter, Bestellungen und Umfragen» and «Vorlagen und Hilfsmittel zu einem Verfahren»,
// before that the one collection «Formulare ohne Service») are no service: never counted, never in the office
// tree; SVCS is the list every service figure reads
const SAMMLUNGEN=DATA.services.filter(s=>s.art==='sammlung'), SVCS=DATA.services.filter(s=>s.art!=='sammlung');
const formsByService={};
DATA.forms.forEach(f=>{(formsByService[f.service_id]=formsByService[f.service_id]||[]).push(f);});
// department -> office -> services
const deptTree={};
SVCS.forEach(s=>{const d=deptName(s), o=(s.dienststelle||'(ohne Dienststelle)').trim();
  (deptTree[d]=deptTree[d]||{})[o]=(deptTree[d][o]||[]); deptTree[d][o].push(s);});

// quotes included: most of this page puts DB text into title="…" attributes,
// and a Gesetzestitel or Feldname containing " would otherwise break the tag
const esc = s => (s==null?'':String(s)).replace(/[&<>"']/g,
  c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el = (h)=>{const d=document.createElement('div');d.innerHTML=h;return d.firstElementChild;};
// the level of a law is a Kennzeichen, never a tone
const jur = j => `<span class="badge mk mk-${esc(j)}">${esc(lab(JUR_DE,j))}</span>`;
// SR = Bundesrecht (Fedlex), SHR = Schaffhauser Rechtsbuch: the prefix follows the
// law's jurisdiction, never the mere presence of a number — «SR 120.100» would send
// a reader to a federal act instead of the Gemeindegesetz
// the number a citation names: «SR …» (federal), «SHR …» (cantonal), «CELEX …» (EU)
const refNo=(j,sr,cref,celex)=>j==='eu'?(celex?'CELEX '+celex:''):sr?(j==='federal'?'SR ':'SHR ')+sr:(cref||'');
// numbers de-CH (1'234), numerus («1 Regel», «2 Regeln» — never a bare plural behind
// a count) and dates dd.mm.yyyy[, hh:mm] from the export's ISO strings — the three
// formatting helpers every view uses
// (one Intl.NumberFormat each, created once — not a locale lookup per number)
const NF=new Intl.NumberFormat('de-CH'), NF1=new Intl.NumberFormat('de-CH',{minimumFractionDigits:1,maximumFractionDigits:1});
const nf=n=>NF.format(Number(n||0));
const nf1=x=>NF1.format(Number(x||0));
const plw=(n,sg,p)=>Number(n)===1?sg:p;
const pl=(n,sg,p)=>`${nf(n)} ${plw(n,sg,p)}`;
const fmtDate=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(String(s||''));
  return m?`${m[3]}.${m[2]}.${m[1]}${m[4]?', '+m[4]:''}`:(s==null?'':String(s));};
// blocker keys are ASCII constants shared with export_json («eCH-Abdeckung < 50%»);
// for the reader the percent sign gets its space («50 %») like every other percentage
const blockerLabel=b=>esc(b).replace(/(\d)%/g,'$1 %');
function unver(lc){   // three verification levels, in their tone (ton_map.verif)
  const v=(k,label,tip)=>' '+stBadge(tonOf('verif',k),label,tip);
  if(!lc || lc==='UNVERIFIED') return v('unverifiziert','unverifiziert','nicht verifiziert, keine Quelle — eine Hausaufgabe der Databank');
  // the levels as the ingest scripts set them: 'verified' = a federal article read from
  // the official Fedlex text (ingest_fed.py) or an EU article from the official EU text
  // (ingest_eu.py), 'Gesetze-PDF …' = read from the official
  // law PDF (ingest_laws.py; cantonal law: the Schaffhauser Rechtsbuch)
  if(lc==='verified') return v('verified','verifiziert','Bundesrecht bzw. EU-Recht: Artikel aus dem amtlichen Text gelesen (Fedlex bzw. EUR-Lex)');
  if(/^Gesetze/.test(lc)) return v('quelle_pdf','Quelle '+esc(lc.replace('Gesetze-PDF ','')),'aus dem amtlichen Gesetzes-PDF gelesen (kantonales Recht: Schaffhauser Rechtsbuch)');
  if(/^zitiert/.test(lc)) return v('unverifiziert','zitiert (unverif.)','im Formular zitiert; noch nicht gegen Gesetze/Fedlex verifiziert');
  // a level this page does not know: not settled — grey
  return v('⟨'+lc+'⟩',esc(lc),'Verifikationsstufe ohne Zuordnung');
}
function artLabel(no){
  if(!no || no==='UNKNOWN') return 'Art. UNBEKANNT';
  return /^(§|Art)/.test(no) ? no : 'Art. '+no;   // Swiss acts use Art. or §
}
