// ---------- PRIMARY: fields & legal basis ----------
// consistent page header: the title, ONE visible sentence, and the details —
// what the page shows, where its data comes from, how to read it — folded into
// «Mehr zu dieser Seite», so a reader who wants the page is not held up by its method
function pageHead(title, kurz, was, quelle, lesen){
  const more=[[was,'Was zeigt diese Seite'],[quelle,'Datenherkunft'],[lesen,'Lesehinweis']]
    .filter(([t])=>t&&t!=='—').map(([t,l])=>`<div><span class="phl">${l}</span>${t}</div>`).join('');
  return `<h1 class="view" tabindex="-1">${title}</h1>
  <div class="pagehead"><p class="phkurz">${kurz}</p>${more?`<details class="phmore"><summary>Mehr zu dieser Seite</summary>${more}</details>`:''}</div>`;
}
// ---------- tones: the colour says who acts next (DATA.labels.ton — one source) ----------
// ok = geklärt · act = Dienststelle handelt · dec = Kanton entscheidet · open = Databank
// recherchiert (the databank's own homework, never a finding about the administration)
const TON=LAB.ton||{};
const tonLabel=t=>(TON[t]&&TON[t].label)||('⟨'+t+'⟩');
const tonTip=t=>(TON[t]&&TON[t].bedeutung)||'';
// in-page links carry a real href (copyable, opens in a new tab) and change the
// state as the bar at the top does
function wireGo(root){
  root.querySelectorAll('a[data-go]').forEach(a=>a.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button) return;
    e.preventDefault(); state.tab=a.dataset.go; state.service='all'; state.sub=a.dataset.sub||'felder';
    umleiten(); render();});
  // links into a service or a Formular (#fields/<id>[/form-<id>]) carry the whole
  // address in their href and are routed the way the hash itself would be
  root.querySelectorAll('a[data-nav]').forEach(a=>a.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button) return;
    e.preventDefault(); goHref(a.getAttribute('href'));});
}
function goHref(h){
  const p=String(h||'').replace(/^#/,'').split('/');
  state.tab=p[0]||'home'; state.service=p[1]||'all'; state.sub=p[2]||'felder';
  umleiten(); render();
}
// tab and sub are escaped here (a slug or a key of the data); txt is html the caller escaped
const goLink=(tab,sub,txt,cls)=>`<a class="${cls||'kzlink'}" href="#${esc(tab)}${sub?'/all/'+esc(sub):''}" data-go="${esc(tab)}"${sub?` data-sub="${esc(sub)}"`:''}>${txt}</a>`;
const svcLink=(sid,txt,cls)=>`<a class="${cls||'dlink'}" href="#fields/${encodeURIComponent(sid)}" data-nav="1">${txt}</a>`;
// sec opens the page at a section (service.js FP_SEC); 'div': its Angaben, filtered to what deviates (#…/form-<id>~div)
const formLink=(sid,fid,txt,cls,sec)=>`<a class="${cls||'dlink'}" href="#fields/${encodeURIComponent(sid)}/form-${encodeURIComponent(fid)}${sec?'~'+sec:''}" data-nav="1">${txt}</a>`;
// the categories whose details that filter shows
const DIV_SEC=k=>(k==='divergenz'||k==='begriff'||k==='divergenz_offen')?'div':'';
// an element code («eCH-0129·typeOfConstructionProject», escaped) may break after its standard
const codeBrk=s=>esc(s).replace(/·/g,'·<wbr>');
// a share in words — ONE precision wherever a share stands (headline, table,
// trend): one decimal. It never rounds a gap away: «100.0 %» only when nothing is missing
const pctTxt=(a,b)=>{if(!b) return '—'; const p=Math.round(1000*a/b)/10;
  return a<b&&p>=100?'> 99.9 %':(a>0&&p<=0?'< 0.1 %':nf1(p)+' %');};

// ---------- worklists: who acts next (tone), priority tier, the Dienststellen pages ----------
// tone and tier of a point are computed once in export_json (item.ton, item.stufe);
// the category mapping from DATA.labels is only the fallback for a point without them
const AKTION=LAB.aktion||{};
const CAT_ORDER=(()=>{const o=(LAB.cat_order||[]).slice(); TODO_CATS.forEach(c=>{if(!o.includes(c[0])) o.push(c[0]);}); return o;})();
const STUFEN=(LAB.stufen||[]).map(s=>({n:Number(s[0]),name:String(s[1]||''),text:String(s[2]||'')}));
const LAST_STUFE=STUFEN.length?STUFEN[STUFEN.length-1].n:4;
const stufeLabel=n=>{const s=STUFEN.find(x=>x.n===Number(n)); return s?`Stufe ${s.n} — ${s.name}`:`Stufe ⟨${n}⟩`;};
// a category or status without a tone is not settled: grey, never green; the tone class
// of a category is DATA.labels.todo_cats[*][2] (st-act · st-dec · st-open)
const catTon=k=>{const x=/^st-(ok|act|dec|open)$/.exec(String(todoCat(k)[2]||'')); return x?x[1]:'open';};
const catStufe=k=>Number((LAB.stufe_of_cat||{})[k]||LAST_STUFE);
const itemTon=i=>i.ton||catTon(i.cat);
const itemStufe=i=>Number(i.stufe||catStufe(i.cat));
const catRank=k=>{const i=CAT_ORDER.indexOf(k); return i<0?999:i;};
const byPrio=(a,b)=>itemStufe(a)-itemStufe(b)||catRank(a.cat)-catRank(b.cat)||b.n-a.n;
// what ONE point of a category counts: DATA.labels.einheit[cat] = [singular, plural]; a
// category missing there is about the whole form and counts Formulare
const EINHEIT=LAB.einheit||{};
const formCat=k=>!EINHEIT[k];
const catUnitOf=k=>{const u=EINHEIT[k]; return Array.isArray(u)&&u.length>1?u:['Formular','Formulare'];};
const catWord=(k,n)=>{const u=catUnitOf(k); return plw(n,u[0],u[1]);};
// the open points of every category over all Formulare, counted once in export_json
// (kopfzahlen.kategorien[cat] = {n: points, formulare: forms concerned})
const KAT=(DATA.kopfzahlen||{}).kategorien||{};
const CAT_N=Object.fromEntries(Object.entries(KAT).map(([k,v])=>[k,v.n]));
// a point as a chip: swatch + label (+ count), tinted in its tone; the label arrives escaped
const tonChip=(t,label,n,tip,attrs)=>`<span class="tchip badge st-${t}"${attrs||''} title="${esc(tip||tonLabel(t))}"><i class="sw t-${t}"></i>${label}${n!=null?` <b>${nf(n)}</b>`:''}</span>`;
// three counts side by side — red Dienststelle, amber Kanton, grey Databank; the tone is
// also said in words for screen readers and in the title
function tonNums(o, ts){
  return `<span class="tnum">${(ts||['act','dec','open']).map(t=>{const n=(o&&o[t])||0;
    return `<span${n?'':' class="z"'} title="${esc(tonLabel(t))}: ${nf(n)}"><i class="sw t-${t}"></i><span class="vh">${esc(tonLabel(t))}: </span>${nf(n)}</span>`;}).join('')}</span>`;
}
// The eCH states of a set of data points arrive from the export twice: every state with its
// number (standard.ech / kopfzahlen.standard_ech.ech) and the four parts a bar draws
// (…ech_ton: ok · ok2 = settled at standard level, light green · dec · open). The grey part
// holds every state the databank still works on — an element it assigned although the label
// means another Angabe (zuordnung_falsch) included; a bar draws ech_ton as it is.
// The grey part in words — every state it holds, each with its number
function stdOpenLabel(ech){
  const E=ech||{}, alt=Number(E.standard_alt)||0, rest=(Number(E.element_offen)||0)+(Number(E.ungeprueft)||0),
    zf=Number(E.zuordnung_falsch)||0;
  const parts=[rest&&`eCH-Zuordnung noch offen (${nf(rest)})`, zf&&`eCH-Zuordnung wird von der Databank korrigiert (${nf(zf)})`,
    alt&&`Standard nicht mehr in Kraft — sistiert, aufgehoben oder abgelöst (${nf(alt)})`].filter(Boolean);
  if(!parts.length) return 'eCH-Zuordnung noch offen';
  return parts.join(' · ')+' — die Databank ordnet zu';
}
// the green part in words: the headline counts every point that carries an element, the green
// part only those whose mapping stands — where the two differ, the label says by how many
const echOkLabel=zf=>zf?`mit eCH-Element (ohne die ${nf(zf)}, deren Zuordnung die Databank korrigiert)`:'mit eCH-Element';
// the amber part: exactly the points of the category «Kein geltender eCH-Standard»
const KS_LABEL=()=>`${esc(todoCat('kein_standard')[1])} (keiner vorhanden oder erst im Entwurf): der Kanton legt fest (eSH)`;
// the title of every eCH standard the field layer uses (visible where a code alone says little)
const ECH_TITEL=(()=>{const t={}; DATA.forms.forEach(f=>(f.data_fields||[]).forEach(d=>[d,...(d.subfields||[])].forEach(u=>{
  const e=u&&typeof u==='object'&&u.ech; if(e&&e.standard&&e.standard_titel&&!t[e.standard]) t[e.standard]=e.standard_titel;}))); return t;})();
// the unit «Feld» of DATA.labels.einheit, as the page names it elsewhere
const UNIT_WORD=w=>w==='Felder'?'Datenfelder':w==='Feld'?'Datenfeld':w;
// the naming verdicts of the whole canton, one per Datenpunkt with an eCH element
// (kopfzahlen.standard_benannt, counted in export_json): teile.variante = rename, .aufteilen =
// split — both «Bezeichnung angleichen oder Feld aufteilen» —, .zuordnung = a wrong eCH mapping
// the databank corrects, .rest = no deviation recorded; formulare_teile = forms concerned
const BEN=(DATA.kopfzahlen||{}).standard_benannt||{}, BEN_T=BEN.teile||{}, BEN_F=BEN.formulare_teile||{};
// «Kein geltender eCH-Standard» (kopfzahlen.kein_standard, the amber part of the data
// standard) by the decision the canton faces: teile.esh = an eSH draft exists · .ohne =
// neither eCH nor eSH · .ech_entwurf = an eCH standard only in the works; formulare = forms
// concerned, codes = Datenpunkte per draft. The eSH catalogue's own counts (esh_katalog[]
// .n_live) come from the export as well, on the atomic unit like every other figure
const KS=(DATA.kopfzahlen||{}).kein_standard||{}, KS_T=KS.teile||{}, KS_F=KS.formulare||{}, KS_C=KS.codes||{};
// the Massnahmen of a Dienststelle (dienststellen_uebersicht[].massnahmen, built in
// export_json): one entry per red category, summed over all its forms, in priority order
// (tier, then DATA.labels.cat_order) — n points in `formulare` forms, the three largest
// forms (gross), the imperative (aktion) and, for divergences, their kinds (mix)
const massnahmenOf=d=>(d.massnahmen||[]).map(g=>Object.assign({mix:{}},g,
  {gross:(g.gross||[]).map(x=>({f:formById[x.form_id],n:x.n})).filter(x=>x.f)}));
// how a Massnahme names a Formular: by its service (the name a reader knows), the form's
// own title only where it says something else
const sameName=(a,b)=>String(a||'').toLowerCase().replace(/[^a-z0-9äöüéèà]+/g,'')===String(b||'').toLowerCase().replace(/[^a-z0-9äöüéèà]+/g,'');
// the Dienststellen (DATA.dienststellen_uebersicht, computed once in export_json)
const DST=DATA.dienststellen_uebersicht||[];
const dstBySlug=Object.fromEntries(DST.map(d=>[d.slug,d]));
const dstByName=Object.fromEntries(DST.map(d=>[d.name,d]));
const dstLink=(name,cls)=>{const d=dstByName[name]; return d?listLink({d:d.slug},esc(name),cls):esc(name);};
const formById={}; DATA.forms.forEach(f=>{formById[f.id]=f;});
// whose Formular it is (form.dienststelle, answered once in export_json)
const dstOf=f=>f.dienststelle;
// ---------- a contact: ONE rendering for every page ----------
// «Kontakt (laut DVSH): Adresse · Tel. … · E-Mail …» — on the service page, in the
// list of Formulare and in search results. The parts are those of the DVSH model
// (dienststellen_uebersicht[].kontakt) and are shown exactly as stored — a number or an
// address is never rewritten; only the target of a telephone link is put into the
// international form (tel:+41…; a «(0)» in «+41 (0)52 …» is dropped). Address first, then
// telephone, then e-mail, each named — the words are labels.KONTAKT (DATA.labels.kontakt),
// the same the dossiers read.
// opt.wer (HTML) names the Dienststelle where the page's heading does not.
const kontaktOf=name=>(dstByName[name]||{}).kontakt||[];
const telHref=p=>{let d=String(p).replace(/\(0\)/g,'').replace(/[^\d+]/g,''); if(/^00/.test(d)) d='+'+d.slice(2); else if(/^0/.test(d)) d='+41'+d.slice(1); return 'tel:'+d;};
function kontaktHtml(k, opt){
  const o=opt||{}, adr=[], tel=[], mail=[], KL=LAB.kontakt;
  (k||[]).forEach(x=>String(x||'').split(' · ').forEach(p=>{p=p.trim(); if(!p) return;
    if(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(p)) mail.push(`<span class="kp">${esc(KL.mail)} <a class="inl" href="mailto:${esc(p)}">${esc(p)}</a></span>`);
    else if(/^\+?[\d\s()\/.-]+$/.test(p)&&(p.match(/\d/g)||[]).length>=9) tel.push(`<span class="kp">${esc(KL.tel)} <a class="inl" href="${esc(telHref(p))}">${esc(p)}</a></span>`);
    else adr.push(esc(p));}));
  const parts=[...adr,...tel,...mail];
  return `<span class="kontakt"><span class="klbl">${esc(KL.label)}<span class="kc">:</span></span> <span class="kval">${
    [o.wer,parts.length?parts.join(' · '):`<span class="muted">${esc(KL.leer)}</span>`].filter(Boolean).join(parts.length?' · ':' — ')}</span></span>`;
}
// segmented bar: one segment per part, widths proportional, a 2px surface gap
// between them; every part is also a legend row with its number and the tone in
// words, so no statement rests on colour alone. t: ok | ok2 | act | dec | open | rest
function tonBar(parts, aria){
  const tot=parts.reduce((a,p)=>a+(p.n||0),0);
  const tw=p=>p.t==='rest'||p.bare?'':` <span class="tw">· ${esc(p.t==='ok2'?tonLabel('ok')+' (Standard-Ebene)':tonLabel(p.t))}</span>`;
  const tip=p=>{const d=document.createElement('div'); d.innerHTML=p.label;
    return `${d.textContent}: ${nf(p.n)} (${nf1(tot?100*p.n/tot:0)} %)${p.t==='rest'?'':' '+tonWords(p.t==='ok2'?'ok':p.t)}`;};
  return `<div class="tbar" role="img" aria-label="${esc(aria)}">${parts.filter(p=>p.n>0).map(p=>
      `<i class="t-${p.t}" style="flex-grow:${p.n}" data-notip></i>`).join('')}</div>
    <ul class="tleg">${parts.map(p=>`<li${p.n?'':' class="zero"'}${p.n?` title="${esc(tip(p))}"`:''}><i class="sw t-${p.t}"></i><b>${nf(p.n)}</b><span>${p.label}${tw(p)}${p.link?' '+p.link:''}</span></li>`).join('')}</ul>`;
}
// ---------- Verlauf: are we getting better? (DATA.verlauf, one entry per day) ----------
const VERLAUF=(DATA.verlauf||[]).filter(e=>e&&e.datum).slice().sort((a,b)=>String(a.datum).localeCompare(String(b.datum)));
const isGit=e=>/^git/.test(String(e.quelle||''));
const vDay=e=>Date.parse(String(e.datum).slice(0,10)+'T00:00:00Z');
// the notes of every stand after `from` up to `to` — a jump is explained where it is shown
const notesBetween=(from,to)=>VERLAUF.filter(e=>e.bemerkung&&e.datum>from&&e.datum<=to);
// trend of one figure: compared with the LAST EARLIER entry that has it (a figure not
// yet recorded in a stand is None there, never 0); get(e) -> {n, von} | null, von
// null = an absolute count; the notes in between always stand beside a trend that
// moved, otherwise a correction reads as a setback (an unchanged figure has no jump
// to explain, so a note about another figure does not land on it). A note is named by its number and
// linked to its text in the section «Verlauf» of «Methode und Quellen»
const bemNr=e=>VERLAUF.filter(x=>x.bemerkung).indexOf(e)+1;
function trendLine(get, what){
  const L=VERLAUF.map(e=>({e,r:get(e)})).filter(x=>x.r&&x.r.n!=null);
  if(!L.length) return '';
  const c=L[L.length-1], p=L[L.length-2];
  if(!p) return `<div class="kztrend">Verlauf: erster erfasster Stand am ${fmtDate(c.e.datum)} — noch kein Vergleich möglich.</div>`;
  let d, cnt;
  if(c.r.von&&p.r.von){
    const dp=100*c.r.n/c.r.von-100*p.r.n/p.r.von;
    d=Math.abs(dp)<0.05?'unverändert':(dp>0?'+':'−')+nf1(Math.abs(dp))+' Prozentpunkte';
    cnt=c.r.n===p.r.n&&c.r.von===p.r.von?`${nf(c.r.n)} von ${nf(c.r.von)}`
      :c.r.von===p.r.von?`${nf(p.r.n)} → ${nf(c.r.n)} von ${nf(c.r.von)}`
      :`${nf(p.r.n)} von ${nf(p.r.von)} → ${nf(c.r.n)} von ${nf(c.r.von)}`;
  } else {
    const dn=c.r.n-p.r.n, w=Array.isArray(what)?plw(Math.abs(dn),what[0],what[1]):(what||'');
    d=dn===0?'unverändert':(dn>0?'+':'−')+nf(Math.abs(dn))+' '+w;
    cnt=dn===0?nf(c.r.n):`${nf(p.r.n)} → ${nf(c.r.n)}`;
  }
  const notes=d==='unverändert'?[]:notesBetween(p.e.datum,c.e.datum);
  return `<div class="kztrend"><b>${d}</b> gegenüber ${fmtDate(p.e.datum)}${isGit(p.e)?' (rekonstruierter Stand)':''}: ${cnt}.${
    notes.map(e=>` ${goLink('methode','n-'+bemNr(e),`Anmerkung ${bemNr(e)} ›`,'inl')}`).join('')}</div>`;
}
// compact trend line over all stands: x follows time and is shared by every
// sparkline on the page (stands a day apart are pushed at least SPARK_GAP px apart,
// so no point hides another), y = the enclosing 10-%-band (printed at the left);
// hollow point = stand reconstructed from the Git history; a small number = a note
// on that stand where this figure moved (listed under the sparklines); hover names
// date, value and that note
const SPARK_W=320, SPARK_LP=40, SPARK_RP=12, SPARK_GAP=14;
function sparkX(){
  const x0=SPARK_LP, x1=SPARK_W-SPARK_RP, n=VERLAUF.length, m=new Map();
  if(!n) return m;
  const ts=VERLAUF.map(vDay), t0=Math.min(...ts), t1=Math.max(...ts);
  let xs=ts.map(t=>x0+(t1>t0?(t-t0)/(t1-t0):1)*(x1-x0));
  for(let i=1;i<n;i++) xs[i]=Math.max(xs[i],xs[i-1]+SPARK_GAP);
  if(xs[n-1]>x1){xs[n-1]=x1; for(let i=n-2;i>=0;i--) xs[i]=Math.min(xs[i],xs[i+1]-SPARK_GAP);}
  if(n>1&&xs[0]<x0) xs=xs.map((_,i)=>x0+i*(x1-x0)/(n-1));   // too many stands: even spacing
  VERLAUF.forEach((e,i)=>m.set(e,xs[i]));
  return m;
}
function sparkline(get, name, noteNo){
  const P=VERLAUF.map(e=>({e,r:get(e)})).filter(x=>x.r&&x.r.n!=null&&x.r.von).map(x=>Object.assign(x,{p:100*x.r.n/x.r.von}));
  if(!P.length) return '<div class="vlrow">Noch kein Stand erfasst.</div>';
  const W=SPARK_W,H=84,Lp=SPARK_LP,Rp=SPARK_RP,Tp=16,Bp=20;
  const XS=sparkX(), X=e=>XS.get(e);
  // a note is marked only where this figure moved against the previous stand
  const moved=i=>i>0&&(P[i].r.n!==P[i-1].r.n||P[i].r.von!==P[i-1].r.von);
  const noteOf=i=>moved(i)&&P[i].e.bemerkung?noteNo[P[i].e.datum]:0;
  let lo=Math.floor(Math.min(...P.map(x=>x.p))/10)*10, hi=Math.ceil(Math.max(...P.map(x=>x.p))/10)*10;
  if(hi<=lo) hi=lo+10;
  const Y=v=>Tp+(hi-v)/(hi-lo)*(H-Tp-Bp);
  const r1=x=>Math.round(x*10)/10;
  let s=`<svg class="spark" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(name)}: ${P.map(x=>fmtDate(x.e.datum)+' '+nf1(x.p)+' %').join(', ')}">`;
  [hi,lo].forEach(v=>{s+=`<line class="sg" x1="${Lp}" x2="${W-Rp}" y1="${r1(Y(v))}" y2="${r1(Y(v))}"/><text class="sl" x="${Lp-6}" y="${r1(Y(v)+3)}" text-anchor="end">${v} %</text>`;});
  const d0=VERLAUF[0], d1=VERLAUF[VERLAUF.length-1];
  s+=`<text class="sl" x="${Lp}" y="${H-4}">${fmtDate(d0.datum)}</text>`;
  if(d1!==d0) s+=`<text class="sl" x="${W-Rp}" y="${H-4}" text-anchor="end">${fmtDate(d1.datum)}</text>`;
  if(P.length>1) s+=`<path class="sp" d="${P.map((x,i)=>(i?'L':'M')+r1(X(x.e))+' '+r1(Y(x.p))).join(' ')}"/>`;
  P.forEach((x,i)=>{
    const cx=r1(X(x.e)), cy=r1(Y(x.p)), n=noteOf(i), last=i===P.length-1;
    const tip=`${fmtDate(x.e.datum)}: ${nf1(x.p)} % (${nf(x.r.n)} von ${nf(x.r.von)})${isGit(x.e)?' — aus der Git-Historie rekonstruiert':''}${n?' — Anmerkung: '+x.e.bemerkung:''}`;
    s+=`<g><title>${esc(tip)}</title><circle class="hit" cx="${cx}" cy="${cy}" r="${SPARK_GAP/2}"/><circle class="pt${isGit(x.e)?' git':''}${last?' cur':''}" cx="${cx}" cy="${cy}" r="4"/>${n?`<text class="nn" x="${cx}" y="${r1(cy-8)}" text-anchor="middle">${n}</text>`:''}</g>`;
  });
  s+='</svg>';
  const tail=P.slice(-6);
  const off=P.length-tail.length;
  return s+`<div class="vlrow">${off?'… ':''}${tail.map((x,j)=>{const n=noteOf(off+j);return `${fmtDate(x.e.datum).slice(0,6)} <b>${nf1(x.p)} %</b>${n?`<sup>${n}</sup>`:''}`;}).join(' · ')}</div>`
    +(P[0].e!==VERLAUF[0]?`<div class="vlrow">erhoben ab ${fmtDate(P[0].e.datum)}; frühere Stände kannten diese Kennzahl noch nicht</div>`:'');
}
// ---------- Gestaltung der Formulare: the layer's data and words ----------
// Computed once in citygov/domain/gestaltung_export.py — per Formular form.gestaltung, the overview
// DATA.gestaltung — and only drawn here. Its vocabulary is its own (DATA.gestaltung.labels): a
// verdict and its tone (urteil) and what each tone means in this layer (ton) — never the generic
// meaning of the tone «Dienststelle handelt» (DATA.labels.ton). Its figures never enter the counts of the data
// standard or the open points.
const GEST=DATA.gestaltung||null;
const GL=(GEST&&GEST.labels)||{};
const GM=Object.fromEntries(((GEST&&GEST.merkmale)||[]).map(m=>[m.key,m]));
const GGRP=(GEST&&GEST.gruppen)||[];
// ---------- Glossar: the terms the headline figures rest on, each said once ----------
// One list for three places: the explanation of a term where a headline card uses it
// (term() — a click, a tap or Enter opens it, like every explanation), the section «Glossar»
// on «Methode und Quellen», and the search index (type «Glossar»). Plain German; a law is
// named with the title and number the databank holds (DATA.laws), an example comes from
// the data (the most frequent eCH element of the term «Familienname»).
const GLOSSAR=(()=>{
  const law=k=>(DATA.laws||[]).find(l=>l.short_title===k);
  const kdsg=law('KDSG');
  const fam=(DATA.begriffe||[]).filter(b=>b.vorschlag==='Familienname'&&b.standard&&b.element)
    .map(b=>({b,n:(b.labels||[]).reduce((a,l)=>a+(Number(l.n)||0),0)})).sort((x,y)=>y.n-x.n)[0];
  const ex=fam?` — zum Beispiel «${fam.b.element}» in ${fam.b.standard} für den Familiennamen`:'';
  return [
    ['ech','eCH','Der Verein eCH gibt in der Schweiz die Standards für die digitale Verwaltung heraus (ech.ch) — unter anderem dafür, wie Behörden eine Angabe benennen, aufbauen und elektronisch austauschen. Jeder eCH-Standard trägt eine Nummer, zum Beispiel eCH-0044.'],
    ['ech-element','eCH-Element',`Der Baustein eines eCH-Standards für genau eine Angabe${ex}. Ein Element zählt nur, wenn es in der offiziellen technischen Beschreibung des Standards (XSD) steht.`],
    ['esh','eSH','Der Entwurf des Kantons für Angaben, die kein eCH-Standard abdeckt (E-Schaffhausen-Standard). Kein offizieller Standard: überall violett gestrichelt und als «Entwurf» markiert.'],
    ['eformular','eFormular','Ein Online-Formular, das im Dienstleistungsmodell DVSH mit seinen Feldern beschrieben ist. Es hat keine eigene Datei; seine Felder übernimmt die Databank aus dem DVSH.'],
    ['formularfeld','Formularfeld','Das rohe Eingabeelement, wie es im Formular steht.'],
    ['datenfeld','Datenfeld','Zusammengehörige Formularfelder, als ein Feld geführt — zum Beispiel «Personalien».'],
    ['teilfeld','Teilfeld','Der einzelne Teil eines zusammengesetzten Datenfelds: Name, Vorname und Geburtsdatum in «Personalien».'],
    ['datenpunkt','Angabe (Datenpunkt)','Eine einzelne Information, die ein Formular verlangt — zum Beispiel der Familienname. So zählt die Databank beim Datenstandard: jedes Teilfeld, oder das Datenfeld, wenn es keine Teilfelder hat. Steht dieselbe Angabe auf zwei Formularen, zählt sie zweimal.'],
    ['attribut','Verschiedene Angaben (Attribut)','Ein Element eines eCH-Standards oder des Entwurfs eSH, nach dem die Formulare fragen. Auf der Seite «Alle Angaben» hat jedes Element eine Zeile, egal auf wie vielen Formularen es steht; führen mehrere Standards dieselbe Angabe, oder ein Standard an zwei Stellen, hat sie mehrere Zeilen.'],
    ['luecke','Lücke','Ein offener Punkt: etwas ist noch zu klären, zu entscheiden oder zu belegen. Die Farbe sagt, wer als Nächstes handelt — die Dienststelle, der Kanton oder die Databank.'
      +(GEST?' In der Gestaltung der Formulare heisst Lücke: ein geprüftes Merkmal fehlt, etwa ein Mindestmerkmal der Barrierefreiheit — ein Befund über die Datei, kein offener Punkt des Datenstandards.':'')],
    ['dvsh','DVSH','Das Dienstleistungsmodell des Kantons (amtliches Modellierungswerkzeug): massgebliche Quelle für Verfahren und Rechtsgrundlage, nur lesend übernommen. Auch die Kontakte der Dienststellen stammen von dort.'],
    ['shep','SHEP','Das Service-Portal unter shep.meetfrida.agency — was Bürgerinnen und Bürger zu einem Service sehen; im Betrieb unter services.sh.ch (Live-Portal).'],
    (DATA.quellenabgleich||{}).portal&&['live','Live-Portal','services.sh.ch, das Service-Portal des Kantons im Betrieb. Die Databank liest es wie DVSH und SHEP nur ab und erkennt jede angebotene Datei an ihrem Fingerabdruck — so steht bei jedem Formular, ob es dort live ist.'],
    kdsg&&['kdsg','KDSG',`${kdsg.title}${kdsg.sr_number?' (SHR '+kdsg.sr_number+')':''} — das Datenschutzgesetz des Kantons; es gilt für die öffentlichen Organe des Kantons und der Gemeinden.`],
    ['besonders-schuetzenswert','Besonders schützenswert (⛨)','Besonders schützenswerte Personendaten nach KDSG Art. 2 Abs. 1 lit. d. Für sie genügt «aufgabennotwendig» nicht: die Grundlage nach KDSG Art. 5 Abs. 1 muss benannt sein.'],
    ['dsfa','DSFA','Datenschutz-Folgenabschätzung (KDSG Art. 14b). Die Databank berechnet nur einen Anhaltspunkt aus der Zahl der besonders schützenswerten Felder; ob eine DSFA nötig ist, ist ein Entscheid, kein Rechenergebnis.'],
    ['once-only','Once-Only (↺)','Eine Angabe nur einmal erheben. Die Marke ↺ zeigt, dass das Einwohnerregister die Angabe führt — bei der einreichenden Person wie bei anderen Personen des Formulars; sie gilt nur für Daten natürlicher Personen. Ob der Kanton die Angabe aus dem Register beziehen darf, ist rechtlich offen.'
      +(DATA.register?' Welche Angaben und Beilagen weitere Register halten, zeigt die Seite «Was Register schon wissen».':'')],
    DATA.parteien&&['partei','Partei','Wem eine Angabe gehört: der Person oder Organisation, die das Formular einreicht, einem Familienmitglied, einer Vertretung, einem Arbeitgeber — oder einer Sache wie einem Grundstück. Jede Partei eines Formulars trägt eine Rolle und eine Art (natürliche Person, Organisation, Sache, Behörde); jeder Datenpunkt gehört genau einer Partei oder ist «unklar», mit einem Grund.'],
    DATA.parteien&&['rolle','Rolle','Was eine Partei im Verfahren ist — Gesuchsteller/in, Ehepartner/in, Kind, Vertreter/in, Arbeitgeber/in, Gegenstand und so weiter. Die Liste der Rollen ist ein Vorschlag der Databank, gebildet aus den Rollenwörtern der Formulare; der Kanton bestätigt sie.'],
    DATA.kennungen&&['kennung','Kennung','Ein dauerhafter Name für ein Objekt der Databank — Service, Formular, Datenfeld, Teilfeld, Angabe, Gesetz, Artikel, Regel —, auf den andere Systeme verweisen können, zum Beispiel «sh:formular:…». Eine Kennung bezeichnet immer dasselbe Objekt und wird nie neu vergeben.'],
    DATA.wirkung&&['gesetzesstand','Gesetzesstand','Die Fassung eines Gesetzes, aus der die Databank die zitierten Artikel gelesen hat — benannt nach dem Tag, ab dem sie gilt —, verglichen mit der Fassung, die bei der amtlichen Quelle heute in Kraft ist. Bei einer neueren Fassung liest die Databank die zitierten Artikel nach.'],
    DATA.register&&['register','Register','Ein amtliches Verzeichnis, das eine Behörde führt — das Einwohnerregister, das Handelsregister, das Grundbuch. Die Databank hält je Register Inhaber, Inhalt, Schlüssel und Quelle und zählt die Angaben und Beilagen der Formulare, die es laut Quelle hält; ob eine Dienststelle sie beziehen darf, ist eine eigene Rechtsfrage.'],
    DATA.vorbefuellung&&['vorbefuellung','Vorbefüllung','Vorbefüllbar heisst: Die Angabe liesse sich einsetzen, statt sie noch einmal zu verlangen. Das gilt nur für eine Angabe mit der Marke ↺, die der einreichenden Person (natürliche Person) gehört, nach dem heutigen Wert fragt und nicht mehrdeutig ist; Angaben von Familienangehörigen erst nach einem Entscheid des Kantons. Die Zahl beschreibt, was sich vorbefüllen liesse, nicht, was eine Dienststelle heute vorbefüllt; ob der Kanton die Angabe aus dem Register beziehen darf, ist offen.'],
    GEST&&['gestaltung','Gestaltung der Formulare','Wie ein Formular aussieht und aufgebaut ist — Schrift, Farben, die Mindestmerkmale der Barrierefreiheit, Kontaktangaben und Aufbau —, gemessen an den veröffentlichten Dateien und mit den übrigen Formularen verglichen. Die Seite «Gestaltung im Vergleich» beschreibt, was sich unterscheidet; ihre Zahlen gehören nicht zu den offenen Punkten.'],
    GEST&&['praxis','Praxis (Gestaltung)',`Der Wert, den mindestens zwei Drittel der gemessenen Formulare in einem Merkmal teilen${GM.schrift&&GM.schrift.praxis?' — zum Beispiel die Schrift '+GM.schrift.praxis.w:''}. Er ist der Massstab, weil der Databank kein Corporate-Design-Handbuch des Kantons vorliegt: «weicht von der Praxis ab» heisst nicht, dass eine Vorgabe verletzt ist. Erreicht kein Wert zwei Drittel, gibt es keine klare Praxis, und der Kanton legt fest.`],
    GEST&&['mindestmerkmale','Mindestmerkmale (Barrierefreiheit)',`Was sich an einer Datei maschinell prüfen lässt und worauf sich ein Screenreader (Vorleseprogramm) stützt: ${(GEST.merkmale||[]).filter(m=>m.gruppe==='barrierefrei').map(m=>m.label).join(', ')}. Ein fehlendes Merkmal ist eine Lücke; ein vorhandenes ist kein Nachweis der Barrierefreiheit — kein Test nach eCH-0059, WCAG oder PDF/UA.`],
  ].filter(Boolean).map(([id,wort,text])=>({id,wort,text}));})();
const GLOSS_BY=Object.fromEntries(GLOSSAR.map(g=>[g.id,g]));
// a term of the glossary inside a text: its explanation opens like every other one
const term=(id,txt)=>{const g=GLOSS_BY[id]; return g?`<span title="${esc(g.wort+' — '+g.text)}">${txt}</span>`:txt;};
// ---------- the layers laws, parties, registers and concepts, shared by several areas ----------
// Computed once in citygov/export/export_json.py and only drawn here: the parties of every data point
// (DATA.parteien, citygov/domain/rollen.py), one preferred element per Angabe and role (DATA.konzepte,
// citygov/domain/konzepte.py), the change-impact index with the edition of every law (DATA.wirkung,
// citygov/domain/wirkung.py), the registers and the prefill rule (DATA.register, DATA.vorbefuellung,
// citygov/domain/register_map.py), the permanent identifiers (DATA.kennungen, citygov/core/kennungen.py) and
// the figures of the two pages (DATA.datenmodell, export_json._datenmodell). None of them enters
// the headline figures or the open points. A Vorschlag the canton confirms and
// a decision it takes are amber; an edition in force green, a newer one grey (the databank re-reads
// the articles); everything else is neutral.
const PAR=DATA.parteien&&(DATA.parteien.rollen||[]).length?DATA.parteien:null;
const KONZ=DATA.konzepte||null, WIRK=DATA.wirkung||null, REG=DATA.register||null, VORB=DATA.vorbefuellung||null;
const DM=DATA.datenmodell||{}, DML=DM.labels||{}, KENN=DATA.kennungen||null;
const ROLLE=Object.fromEntries(((PAR&&PAR.rollen)||[]).map(r=>[r.code,r]));
const rolleLabel=c=>(ROLLE[c]&&ROLLE[c].label)||('⟨'+c+'⟩');
const entLabel=c=>lab(DML.entitaet,c);
const W_LAW={}, W_ART={};
((WIRK&&WIRK.gesetze)||[]).forEach(g=>{W_LAW[g.id]=g; (g.artikel||[]).forEach(a=>{W_ART[a.id]={g,a};});});
const REG_BY=Object.fromEntries(((REG&&REG.katalog)||[]).map(k=>[k.code,k]));
const regName=c=>(REG_BY[c]&&REG_BY[c].name)||('⟨'+c+'⟩');
const REG_GRP=DM.register_gruppen||[];
// an abbreviation («FamZG», «AHVV») names a law; a generic or cut short title («Gesetz») does not
const isAbk=k=>/^[A-ZÄÖÜ][A-Za-zÄÖÜäöü0-9-]{1,14}$/.test(k||'')&&((String(k).match(/[A-ZÄÖÜ]/g)||[]).length>=2);
const lawName=g=>g?(isAbk(g.kurz)?g.kurz:g.titel):'';
const entRolle=c=>lab(DML.entitaet_rolle||DML.entitaet,c);
// the days of the latest currency check of the cited laws (wirkung.uebersicht.geprueft_von … _am):
// one day, or a range when the laws were last asked on different days
function pruefTage(WU){
  const a=(WU||{}).geprueft_von, b=(WU||{}).geprueft_am;
  if(!b) return '—'; if(!a||a===b) return fmtDate(b);
  const A=fmtDate(a), B=fmtDate(b);
  return A.slice(3)===B.slice(3)?`${A.slice(0,3)}–${B}`:`${A} bis ${B}`;
}
// the edition of a law as the latest currency check found it (wirkung.gesetze[].pruefung): in force
// green, a newer edition grey — the databank re-reads the cited articles (wirkung.ton)
function standChip(lawId){
  const g=W_LAW[lawId]; if(!g||!WIRK) return '';
  const p=g.pruefung||{}, L=WIRK.labels||{}, e=p.ergebnis||'nicht_geprueft', t=(WIRK.ton||{})[e]||'open';
  const lbl=e==='aktuell'?'aktuell':e==='neuer_stand'?(p.stand_aktuell?'neuerer Stand seit '+fmtDate(p.stand_aktuell):'neuerer Stand')
    :(e==='nicht_geprueft'||e==='nicht_pruefbar')?'nicht geprüft':(e==='stand_unbekannt'||!p.stand_gelesen)?'Stand unbekannt':lab(L.ergebnis,e);
  const gelesen=p.stand_gelesen||(g.stand||{}).stand;
  const tip=[`Gesetzesstand: Artikel gelesen in der Fassung vom ${gelesen?fmtDate(gelesen):'— (unbekannt)'}`,
    p.stand_aktuell?`in Kraft: Fassung vom ${fmtDate(p.stand_aktuell)}`:'',
    p.geprueft_am&&p.quelle!=='keine'?`${lab(L.ergebnis,e)} — geprüft ${fmtDate(p.geprueft_am)} bei der Quelle «${lab(L.pruef_quelle,p.quelle)}»`:'Ob sie noch in Kraft ist, ist nicht geprüft',
    // the reason the check gives (no official number, EU act, contradictory answer …) — one sentence from the data;
    // a column name in it is said in words, the name of the EU's database left out
    (e!=='aktuell'&&e!=='neuer_stand'&&p.grund)?'Grund: '+String(p.grund).replace(/die gelesene Fassung nennt law\.source_note/g,'welche Fassung gelesen ist, sagt die Quellenangabe des Erlasses').replace(/law\.source_note/g,'die Quellenangabe des Erlasses').replace(/ \(Cellar\)/g,''):'',
    e==='neuer_stand'?'Die Databank liest die zitierten Artikel nicht von selbst neu; sie stehen zur Durchsicht an.':''].filter(Boolean).join('\n');
  return stBadge(t,esc(lbl),tip,'stchip');
}
// a list of Formulare, each a link to its page (sec opens a panel there); the first
// DMCAP are drawn, «weitere N anzeigen» draws the rest (Back/Forward draws it again)
const DMCAP=24; let _dmN=0; const _dmRest={};
function dmFormItem(x,sec){
  const f=formById[x.id]; if(!f) return `<li>Formular ${esc(x.id)}</li>`;
  const datei=String(f.source_file||'').split('/').pop();
  const wer=x.dup?` · Nr. ${esc(f.id)}${datei?`, Datei «${esc(datei)}»`:f.file_type==='eformular'?', eFormular':''}`:'';
  return `<li>${formLink(f.service_id,f.id,esc(f.title),'dlink lt',sec)} <span class="small muted">· ${esc(f.dienststelle||'')}${wer}${x.extra?' · '+x.extra:''}</span></li>`;
}
function dmFormList(items,sec){
  const L=(items||[]).map(x=>typeof x==='object'?Object.assign({},x):{id:x}).filter(x=>formById[x.id])
    .sort((a,b)=>(b.rang||0)-(a.rang||0)||String(formById[a.id].title).localeCompare(String(formById[b.id].title),'de')||a.id-b.id);
  // two Formulare of one Dienststelle with the same title cannot be told apart by it: they say which they are
  const nT={}; L.forEach(x=>{const f=formById[x.id], k=f.title+'|'+(f.dienststelle||''); nT[k]=(nT[k]||0)+1;});
  L.forEach(x=>{const f=formById[x.id]; if(nT[f.title+'|'+(f.dienststelle||'')]>1) x.dup=true;});
  const id='dl'+(_dmN++), rest=L.slice(DMCAP);
  if(rest.length) _dmRest[id]={items:rest,sec};
  return `<ul class="gfll" id="${id}">${L.slice(0,DMCAP).map(x=>dmFormItem(x,sec)).join('')}</ul>${
    rest.length?`<button type="button" class="gmorebtn" data-showmore="${id}">weitere ${nf(rest.length)} anzeigen</button>`:''}`;
}
function dmWire(root){
  root.querySelectorAll('button.gmorebtn[data-showmore]').forEach(b=>{if(!_dmRest[b.dataset.showmore]) return; b.onclick=()=>{
    const id=b.dataset.showmore, r=_dmRest[id], ul=document.getElementById(id); if(!r||!ul) return;
    const had=document.activeElement===b, n0=ul.children.length;
    ul.insertAdjacentHTML('beforeend',r.items.map(x=>dmFormItem(x,r.sec)).join(''));
    ul.setAttribute('data-shown',id); b.remove(); wireGo(ul);
    if(had){const a=ul.children[n0]&&ul.children[n0].querySelector('a'); if(a) a.focus({preventScroll:true});}};});
  root.querySelectorAll('button.copybtn[data-copy]').forEach(b=>b.onclick=()=>copyText(b.dataset.copy,b));
}
