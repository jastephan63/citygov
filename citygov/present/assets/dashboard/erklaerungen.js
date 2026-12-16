// ---------- explanations without a mouse ----------
// Every element that carries a title but is not itself a link or a control (badge, chip,
// marker, bar segment, a point of a trend line, a count in a clickable row) becomes
// focusable; a click, a tap, Enter or Space opens a small box with the title text, which a
// polite live region also announces. Esc, Tab or a click elsewhere closes it.
//  * a link or a control keeps its own action — its status is readable without hovering
//    (tone + short label) — and nothing inside it becomes an explanation
//  * inside a clickable row (a table row, a toggle) or a <summary>, a
//    titled badge explains itself: its click does not also open the row (data-tip="in");
//    the row keeps its action everywhere else and through the link it carries
//  * a titled chip with an action of its own (⛨ and a rule chip → «Umgang mit Daten»)
//    explains itself first; the box offers that action as a button (data-tip="self", the
//    button text from data-tipgo)
// Clickable elements that are neither links nor buttons (a row without a link, a
// toggle, a link without an address, a filter chip) are made reachable by keyboard:
// focusable, Enter acts, Space too except on a link (data-act).
const TIP_CTRL='a,button,input,select,textarea,label,[role="link"]:not([data-act]),[role="button"]:not([data-tip]):not([data-act])';
const _clickable=x=>typeof x.onclick==='function'||x.hasAttribute('data-act');
function tipCtx(el){
  if(el.tagName==='SUMMARY'||el.closest(TIP_CTRL)) return 'ctrl';
  if(_clickable(el)) return 'self';
  for(let x=el.parentElement; x&&x.nodeType===1&&x!==document.body; x=x.parentElement)
    if(x.tagName==='SUMMARY'||_clickable(x)) return 'in';
  return 'plain';
}
function tipText(el){
  const t=el.getAttribute('title');
  if(t) return t;
  const c=[...el.children].find(n=>n.tagName&&n.tagName.toLowerCase()==='title');
  return c?c.textContent:'';
}
function enhanceTips(root){
  if(!root) return;
  const els=[...root.querySelectorAll('[title]:not([data-tip]):not([data-notip])')];
  root.querySelectorAll('g:not([data-tip]):not([data-notip])>title').forEach(t=>els.push(t.parentNode));
  els.forEach(el=>{
    if(el.hasAttribute('data-tip')||el.hasAttribute('data-notip')) return;
    // a list item stays a list item (a list whose items are buttons is no list): its
    // explanation moves to the label inside it, which becomes the button that opens it
    if(el.tagName==='LI'&&el.hasAttribute('title')){
      const lbl=[...el.children].reverse().find(c=>/^(span|b)$/i.test(c.tagName)&&!c.hasAttribute('title')&&!c.hasAttribute('data-tip'));
      if(lbl){lbl.setAttribute('title',el.getAttribute('title')); el.removeAttribute('title'); el.setAttribute('data-notip',''); el=lbl;}}
    const ctx=tipText(el).trim()?tipCtx(el):'ctrl';
    if(ctx==='ctrl'){el.setAttribute('data-notip',''); return;}
    el.setAttribute('data-tip',ctx==='plain'?'':ctx);
    if(!el.hasAttribute('tabindex')) el.setAttribute('tabindex','0');
    // a generic element becomes a button that opens the explanation; a table cell or a
    // list item keeps its own role (the table stays a table), the live region speaks for it
    if(!el.hasAttribute('role')&&/^(span|i|b|div|g|sup|small|em|strong)$/i.test(el.tagName)){
      el.setAttribute('role','button'); el.setAttribute('aria-haspopup','dialog'); el.setAttribute('aria-expanded','false');}
  });
}
// runs after enhanceTips: an element that explains itself (data-tip) keeps Enter for its box
function enhanceActs(root){
  if(!root) return;
  const all=root.getElementsByTagName('*');
  for(let i=0;i<all.length;i++){const x=all[i];
    if(typeof x.onclick!=='function'||x.hasAttribute('data-act')||x.hasAttribute('data-tip')||x.hasAttribute('data-noact')||x.hasAttribute('tabindex')) continue;
    const tag=x.tagName.toLowerCase();
    if(/^(button|input|select|textarea|summary|label|option)$/.test(tag)||(tag==='a'&&x.hasAttribute('href'))) continue;
    // a row whose action a link inside it already carries needs no second stop
    if(x.querySelector('[data-rowlink]')||(tag==='tr'&&x.querySelector('a[href]'))) continue;
    x.setAttribute('data-act',''); x.setAttribute('tabindex','0');
    // a role only where it is true for the whole element: a link without address, a
    // toggle with nothing focusable inside; a row stays a row
    if(!x.hasAttribute('role')&&!/^(tr|td|th|svg)$/.test(tag)){
      if(tag==='a') x.setAttribute('role','link');
      else if(!x.querySelector('a[href],button,[tabindex],[title]')) x.setAttribute('role','button');}
  }
}
let _tipEl=null, _tipPass=false;
const fireClick=el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
function tipClose(refocus){
  const box=document.getElementById('tipbox'); if(box) box.hidden=true;
  const el=_tipEl; _tipEl=null;
  if(el){if(el.hasAttribute('aria-expanded')) el.setAttribute('aria-expanded','false'); if(refocus&&el.isConnected&&el.focus) el.focus({preventScroll:true});}
}
function tipOpen(el,kb){
  const box=document.getElementById('tipbox'); const txt=tipText(el);
  if(!box||!txt) return;
  if(_tipEl===el&&!box.hidden){tipClose(!!kb); return;}   // a second click closes it again
  if(_tipEl&&_tipEl.hasAttribute('aria-expanded')) _tipEl.setAttribute('aria-expanded','false');
  _tipEl=el; box.querySelector('.tipt').textContent=txt;
  box.style.left='0px'; box.style.top='0px';   // measured unconstrained, never at an old position
  // a chip with an action of its own offers it here
  const go=box.querySelector('.tipgo'), act=el.getAttribute('data-tip')==='self';
  if(go){go.hidden=!act; go.textContent=act?(el.getAttribute('data-tipgo')||'Öffnen ›'):'';}
  box.hidden=false;
  if(el.hasAttribute('aria-expanded')) el.setAttribute('aria-expanded','true');
  // below the element, kept inside the window; above it when there is no room below
  const r=el.getBoundingClientRect(), bw=box.offsetWidth, bh=box.offsetHeight;
  const vw=document.documentElement.clientWidth, sx=window.scrollX, sy=window.scrollY;
  const x=Math.max(8,Math.min(r.left,vw-bw-8));
  const y=(r.bottom+bh+10>window.innerHeight&&r.top>bh+10)?r.top-bh-6:r.bottom+6;
  box.style.left=(x+sx)+'px'; box.style.top=(y+sy)+'px';
  // a box that does not fit on the screen (a chip at the lower edge) is brought into view —
  // the reader opened it to read it
  const rb=box.getBoundingClientRect();
  if(rb.top<0||rb.bottom>window.innerHeight) box.scrollIntoView({block:'nearest',behavior:MOTION});
  const live=document.getElementById('tiplive');
  if(live){live.textContent=''; setTimeout(()=>{if(_tipEl===el) live.textContent=txt;},40);}
  // opened by keyboard: the action waits in the box — focus goes there, Esc returns; the box
  // is already in view (and never taller than the window), so the focus itself must not
  // scroll again: a second scroll would push the beginning of the text off the screen
  if(kb&&act&&go) go.focus({preventScroll:true});
}
// the action of the explained chip, run as its own click (past the capture below)
function tipGo(){
  const el=_tipEl; if(!el||!el.isConnected) return;
  tipClose(false);
  _tipPass=true; try{fireClick(el);}finally{_tipPass=false;}
}
// capture phase: a badge inside a clickable row or a <summary>, and a chip with an action
// of its own, explain themselves before the row, the summary or the chip act
document.addEventListener('click',e=>{
  if(_tipPass) return;
  const tg=e.target, t=tg&&tg.closest?tg.closest('[data-tip="in"],[data-tip="self"]'):null;
  if(!t) return;
  // a link or control inside the explained element keeps its own action
  const c=tg.closest(TIP_CTRL); if(c&&t.contains(c)&&c!==t) return;
  e.preventDefault(); e.stopPropagation(); tipOpen(t);
},true);
document.addEventListener('click',e=>{
  if(_tipPass) return;
  const box=document.getElementById('tipbox'), tg=e.target;
  if(box&&tg&&box.contains(tg)){
    if(tg.closest('.tipx')) tipClose(true);
    else if(tg.closest('.tipgo')) tipGo();
    return;}
  const t=tg&&tg.closest?tg.closest('[data-tip]'):null;
  // a link or control inside an explained element keeps its own action
  const c=tg&&tg.closest?tg.closest(TIP_CTRL):null;
  if(t&&!(c&&t.contains(c)&&c!==t)){tipOpen(t); return;}
  if(_tipEl) tipClose(false);
});
document.addEventListener('keydown',e=>{
  const box=document.getElementById('tipbox');
  if(e.key==='Escape'&&_tipEl){e.preventDefault(); tipClose(true); return;}
  // Tab out of the box: back to the explained element, the browser moves on from there
  if(e.key==='Tab'&&_tipEl&&box&&box.contains(document.activeElement)){tipClose(true); return;}
  // Tab moves on from an explained element: its box closes (the browser still moves the focus)
  if(e.key==='Tab'&&_tipEl) tipClose(false);
  if(e.key==='Escape'&&!_tipEl){const l=document.getElementById('legbox');
    if(l&&l.open){e.preventDefault(); l.open=false; const s=l.querySelector('summary'); if(s) s.focus(); return;}}
  const t=e.target;
  if(!t||!t.hasAttribute||(box&&box.contains(t))) return;
  if((e.key==='Enter'||e.key===' ')&&t.hasAttribute('data-tip')){e.preventDefault(); tipOpen(t,true); return;}
  if(t.hasAttribute('data-act')&&(e.key==='Enter'||(e.key===' '&&t.getAttribute('role')!=='link'))){e.preventDefault(); fireClick(t);}
});
// an inner scroll (a wide table, a long list) would leave the box behind: close it
window.addEventListener('scroll',e=>{if(_tipEl&&e.target!==document&&!(e.target&&e.target.id==='tipbox')) tipClose(false);},true);
window.addEventListener('resize',()=>{if(_tipEl) tipClose(false);});
// a table without a name is named by the heading or summary above it (aria-labelledby), so a
// screen reader's list of tables says what each one holds
let _tn=0;
function nameTables(root){
  if(!root) return;
  for(const t of root.getElementsByTagName('table')){
    if(t.hasAttribute('data-tn')||t.hasAttribute('aria-label')||t.hasAttribute('aria-labelledby')||t.caption) continue;
    t.setAttribute('data-tn',''); let h=null;
    for(let e=t;e&&e!==root&&!h;e=e.parentElement)
      for(let s=e.previousElementSibling;s&&!h;s=s.previousElementSibling)
        // a heading folded away in an earlier closed part names that part, not this table
        h=/^(H[1-6]|SUMMARY)$/.test(s.tagName)?s:[...s.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(q=>{const d=q.closest('details'); return !d||d.contains(t);}).pop()||null;
    if(!h) continue;
    if(!h.id) h.id='tn-'+(++_tn);
    t.setAttribute('aria-labelledby',h.id);
  }
}
// content drawn after render() (the filter of «Bezeichnungen», Datenfluss details, «alle anzeigen»)
try{const mo=new MutationObserver(()=>{const mn=document.getElementById('main'); enhanceTips(mn); enhanceActs(mn); nameTables(mn); renderLegend();});
  const mn=document.getElementById('main'); if(mn) mo.observe(mn,{childList:true,subtree:true});}catch(e){}
