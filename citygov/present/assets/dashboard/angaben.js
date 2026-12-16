// ---------- the area «Angaben»: one row per element of a standard, its names, its Formulare ----------
// The catalogue (DATA.attribut_katalog) names every eCH or eSH element the Formulare ask for; which
// Formulare ask, how and under which name is read from the data points themselves (angabe_kennung —
// the key the export writes on both sides), so a row and the Formular page can never differ.
let _ANG=null;
function angIndex(){
  if(_ANG) return _ANG;
  const by={}, ohne=[];
  const eshT=Object.fromEntries((DATA.esh_katalog||[]).map(k=>[k.code,k.titel]));
  const bez=Object.fromEntries((DATA.begriffe||[]).filter(b=>b.angabe_kennung).map(b=>[b.angabe_kennung,b]));
  (DATA.attribut_katalog||[]).forEach(a=>{
    const b=bez[a.kennung]||null, std=a.ech_standard||String(a.esh_key||'').split(':')[0], el=a.ech_element||String(a.esh_key||'').split(':').slice(1).join(':');
    by[a.kennung]={a,b,std,el,esh:!a.ech_standard,name:b?b.vorschlag:a.label,forms:new Map(),namen:{},n:0,reg:{},arten:new Set(),unklar:{req:0,opt:0},unklarI:[],abP:{req:0,opt:0},
      titel:a.ech_standard?(ECH_TITEL[std]||''):(eshT[std]||''),ech:null};});
  DATA.forms.forEach(f=>{
    // what this Formular asks differently, per data point (divKey: Datenfeld|Teilfeld)
    const div={}; (((f.standard_divergenzen||{}).angleichen)||[]).forEach(i=>{(div[divKey(i)]=div[divKey(i)]||[]).push(i);});
    (f.data_fields||[]).forEach(d=>{const subs=(d.subfields||[]).filter(s=>s&&typeof s==='object');
      (subs.length?subs:[d]).forEach(u=>{
        const A=by[u.angabe_kennung];
        if(!A){ohne.push({f,u,std:(u.ech||{}).standard||u.ech_standard_code||null}); return;}
        let x=A.forms.get(f.id); if(!x) A.forms.set(f.id,x={f,namen:{},req:0,opt:0,div:[]});
        A.n++; A.ech=A.ech||u.ech||null; A.namen[u.name]=(A.namen[u.name]||0)+1; x.namen[u.name]=1;
        if(d.required) x.req++; else x.opt++;
        ((u.register_bezug||{}).bestaetigt||[]).forEach(r=>{A.reg[r]=(A.reg[r]||0)+1;});
        // a point that deviates (red) is not counted under divergenz_offen as well — as in the open points
        const L=(div[d.name+'|'+(subs.length?u.name:'')]||[]).filter(i=>i.standard===A.std&&i.element===A.el);
        const rot=L.filter(i=>i.art!=='pflicht_uneinheitlich');
        (rot.length?rot:L).forEach(i=>{A.arten.add(i.art); if(!x.div.includes(i)) x.div.push(i);});
        // an open field keeps its items (their «andere» is the export's comparison); a field that departs
        // from a clear practice of Pflicht is counted by its own kind — the other side of an open Angabe
        if(L.length&&!rot.length){A.unklar[d.required?'req':'opt']++; A.unklarI.push(...L);}
        if(rot.some(i=>i.art==='pflicht')) A.abP[d.required?'req':'opt']++;});});});
  const alle=(DATA.attribut_katalog||[]).map(a=>by[a.kennung]);
  const da=new Set();
  alle.forEach(A=>{
    // the same element under a second parent of its standard: the parent tells the rows apart
    const k=A.std+'·'+A.el; A.code=A.el+(da.has(k)?' ('+String(A.a.kennung).split(':').pop()+')':''); da.add(k);
    A.key=[A.name,A.a.label,Object.keys(A.namen).join(' '),A.std,A.el,A.std+'·'+A.el,A.titel].join(' ').toLowerCase();});
  return _ANG={by,alle,ohne};
}
const angTreffer=(key,q)=>String(q||'').toLowerCase().split(/\s+/).filter(Boolean).every(t=>key.includes(t));
// an eSH code is the canton's draft, never official eCH: violet, dashed, «Entwurf»
const eshMark=code=>`<span class="eshb">${esc(code)}<span class="ent">Entwurf</span></span>`;
// a row that opens: on the left what it is, then up to two numbers, below — built when it opens — the detail
const anZeile=(id,links,zahlen,attr)=>`<details class="anz"${id?` id="${id}"`:''}${attr||''}><summary><span class="anl">${links}</span>${
  zahlen.map(z=>`<span class="ann">${z}</span>`).join('')}</summary><div class="anb" data-lazy></div></details>`;
// fills a folded part the first time it opens — by a click, an address or a return with Back
function anFuellen(root,bau){
  root.querySelectorAll('details.anz:not([data-da])').forEach(d=>{d.setAttribute('data-da',''); d.ontoggle=()=>{
    const z=d.querySelector(':scope>.anb'); if(!d.open||z.firstChild) return;
    z.innerHTML=bau(d); dmWire(z); wireGo(z); anFuellen(z,bau);};});
}
// the Formulare behind a name: one is linked directly, several are listed when the row opens
const anFormLinks=ids=>dmFormList([...new Set(ids)]);
const anEinFormular=id=>{const f=formById[id]; return f?formLink(f.service_id,f.id,esc(f.title),'dlink lt'):'';};

// ---------- Alle Angaben (#katalog) ----------
// Address: f-ohne | f-uneinheitlich | f-register, with w-<kind of difference> or w-<register code>,
// and q-<text> (name, code or standard). The search of the page head links to q-eCH-0044.
const ANG_ART=['pflicht','pflicht_uneinheitlich','format','codeliste'];
// the kind the canton settles is the open-point category divergenz_offen: it carries that name (labels.py)
const ANG_ART_TXT={
  pflicht:['Pflicht weicht ab','Mindestens zwei Drittel der übrigen Formulare halten es gleich — als Pflicht oder als optionale Angabe —, einzelne weichen ab. Anzugleichen, oder die andere Rechtsgrundlage ist zu dokumentieren.'],
  pflicht_uneinheitlich:[todoCat('divergenz_offen')[1],'Ohne klare Praxis: Die Formulare verlangen die Angabe teils als Pflicht, teils optional, und keines ist die Ausnahme. Der Kanton legt einmal je Angabe fest, ob sie Pflicht ist.'],
  format:['andere Form','Einzelne Formulare verlangen die Angabe in einer anderen Form (zum Beispiel als Text statt als Auswahl) als mindestens zwei Drittel der übrigen.'],
  codeliste:['eigene Werte','Das Formular bietet eigene Werte an statt der offiziellen Codes des Standards. Im Formular darf der Klartext stehen; beim Austausch ist er auf die Codes abzubilden.']};
const ANG_SEITE=100;
// the colour of a tone as a word that opens a sentence («Rot», «Orange»; labels.py TON)
const angFarbe=t=>{const f=String((TON[t]||{}).farbe||tonLabel(t)); return f.charAt(0).toUpperCase()+f.slice(1);};
// do all Formulare ask the same way? Compared are Angaben with an eCH element; Pflicht from three
// Formulare on. With a kind of difference chosen (w) the cell speaks of that kind only
// what the two lines of such a row count, said once above the list
const ANG_OFFEN_SATZ='Gezählt sind je Zeile die Felder, bei denen das offen ist, und — sind sie alle gleich — die Felder anderer Formulare, die dieselbe Angabe derselben Person anders verlangen. Ein offenes Feld, das zudem in Form oder Werten abweicht, zählt unter «'+ANG_ART_TXT.format[0]+'» oder «'+ANG_ART_TXT.codeliste[0]+'».';
// the fields on which it is open whether the Angabe is Pflicht (A.unklar). Only those: a field that departs
// from a clear practice counts as «Pflicht weicht ab», so one side may be empty here — angGegen names it
const angOffen=U=>{const n=U.req+U.opt, F=`${nf(n)}&nbsp;${n===1?'Feld':'Feldern'}`;
  return U.req&&U.opt?`${F}: ${nf(U.req)}×&nbsp;Pflicht, ${nf(U.opt)}×&nbsp;optional`:`${F}, ${n===1?'':n===2?'beide ':'alle '}${U.req?'Pflicht':'optional'}`;};
// the other side when all open fields are of one kind. Each open item carries the export's comparison
// («39× Pflicht, 20× optional (59 Angaben) auf 42 anderen Formularen»: the same person on the other
// Formulare); its other kind is named. «Pflicht weicht ab» is said only when this row has exactly that
// many deviating fields of that kind — otherwise where they stand is not known here and is not said
function angGegen(A){
  const U=A.unklar, s=U.req?'opt':'req'; if(!(U.req+U.opt)||(U.req&&U.opt)) return '';
  const N=A.unklarI.map(i=>{const m=/^([\d'’]+)× Pflicht, ([\d'’]+)× optional/.exec(String(i.andere||''));
    return m?+m[s==='req'?1:2].replace(/\D/g,''):NaN;});
  if(!N.length||N.some(x=>!(x>0))) return '';
  const lo=Math.min(...N), hi=Math.max(...N), wie=s==='req'?'Pflicht':'optional';
  const wo=lo<hi?`bei ${nf(lo)} bis ${nf(hi)} Feldern anderer Formulare`:lo===1?'bei einem Feld eines anderen Formulars':`bei ${nf(lo)} Feldern anderer Formulare`;
  return `${wie} ${wo}${lo===hi&&A.abP[s]===lo?` <span class="nowrap">(unter «${esc(ANG_ART_TXT.pflicht[0])}»)</span>`:''}`;
}
const angRot=(A,w)=>[...A.forms.values()].filter(x=>x.div.some(i=>w?i.art===w:tonOf('div',i.art)==='act')).length;
function angGleich(A,w){
  const dec=A.arten.has('pflicht_uneinheitlich')&&(!w||w==='pflicht_uneinheitlich'), rot=w==='pflicht_uneinheitlich'?0:angRot(A,w);
  if(!rot&&!dec) return A.esh||A.forms.size<3?'<span class="muted">—</span>':`<span class="nowrap">${SW('ok')}gleich</span>`;
  const g=dec&&w?angGegen(A):'';
  return (rot?`<div>${stBadge('act',`${pl(rot,'Formular weicht','Formulare weichen')} ab`)}</div>`:'')
    +(dec?`<div>${stBadge('dec',esc(ANG_ART_TXT.pflicht_uneinheitlich[0]))}${w?`<div class="small">offen bei ${angOffen(A.unklar)}${g?';':''}</div>${g?`<div class="small">${g}</div>`:''}`:''}</div>`:'');
}
// a difference of form («date · TT.MM.JJJJ auf 15 Feldern») in the page's words: the type as on the
// Formular page (DFTYPE); with the same type on both sides only the given format differs
function anFormTxt(i){
  const h=/^([a-z]+)(?: · (.*))?$/.exec(String(i.hier||'')), o=/^([a-z]+)(?: · (.*))? (auf [\d’'.]+ Feldern?)$/.exec(String(i.andere||''));
  if(!h||!o) return `hier ${esc(i.hier)} — sonst ${esc(i.andere)}`;
  const fm=t=>t?`«${esc(t)}»`:'ohne Formatvorgabe', typ=(t,v)=>esc(lab(DFTYPE,t))+(v?` «${esc(v)}»`:'');
  return h[1]===o[1]?`hier ${fm(h[2])} — sonst ${fm(o[2])} ${esc(o[3])}`:`hier ${typ(h[1],h[2])} — sonst ${typ(o[1],o[2])} ${esc(o[3])}`;
}
const angRegs=A=>Object.entries(A.reg).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([c,n])=>({c,n}));
// the opened row: what the Angabe is, then the Formulare that ask for it and how
function angDetail(A){
  const fact=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';
  const namen=Object.entries(A.namen).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'de')), e=A.ech||{};
  const cl=e.codelist_key?(DATA.ech_codelists||{})[e.codelist_key]:null;
  let cats=[]; try{cats=JSON.parse(A.a.sensitive_categories||'[]');}catch(x){}
  const std=A.esh?`${eshMark(A.std)} ${esc(A.titel.replace(/^Datenstandard /,''))} — kein offizieller Standard. ${goLink('esh',A.std,'Zum Entwurf ›','inl')}`
    :`${e.url?`<a class="inl" href="${esc(e.url)}" target="_blank" rel="noreferrer">${esc(A.std)} ↗</a>`:`<b>${esc(A.std)}</b>`} ${esc(A.titel)}<br><span class="muted">Element <code>${esc(A.el)}</code>${e.datatype?`, Datentyp <code>${esc(e.datatype)}</code>`:''}</span>`;
  const bl=A.b?A.b.labels.length:0, dec=A.arten.has('pflicht_uneinheitlich');
  const fs=[...A.forms.values()], rot=fs.filter(x=>x.div.some(i=>tonOf('div',i.art)==='act'));
  const wie=x=>x.req&&x.opt?'teils Pflicht':x.req?'Pflicht':'optional';
  const nm=x=>{const L=Object.keys(x.namen); return L.slice(0,2).map(n=>`«${esc(n)}»`).join(', ')+(L.length>2?` und ${nf(L.length-2)} weitere`:'');};
  // the Formulare that deviate, each with every deviating field, what it asks and what the others do
  const ab=ANG_ART.filter(k=>tonOf('div',k)==='act'&&A.arten.has(k)).map(k=>{
    const L=rot.map(x=>({x,I:x.div.filter(i=>i.art===k)})).filter(y=>y.I.length);
    const was=i=>k==='codeliste'?`hier «${esc(i.hier)}»`:k==='format'?anFormTxt(i):`hier ${esc(i.hier)} — sonst ${esc(String(i.andere).replace(/ \([\d’'.]+ Angaben?\)/,''))}`;
    return `<p class="anab">${SW('act')}<b>${esc(ANG_ART_TXT[k][0])}</b> auf ${pl(L.length,'Formular','Formularen')}</p>`
      // the others are the fields about the same party (the export's datum_key), not all fields of the element
      +(k==='pflicht'?'<p class="anhin">Verglichen wird nur mit derselben Person: Kind mit Kind, Ehepartner mit Ehepartner.</p>':'')
      +dmFormList(L.map(({x,I})=>({id:x.f.id,extra:I.map(i=>`«${esc(i.feld)}»: ${was(i)}`).join('; ')})),'div');}).join('');
  const nP=fs.filter(x=>x.req&&!x.opt).length, nO=fs.filter(x=>x.opt&&!x.req).length, nB=fs.length-nP-nO;
  const pfl=[nP&&`auf ${nf(nP)} Pflicht`,nO&&`auf ${nf(nO)} optional`,nB&&`auf ${nf(nB)} beides, weil mehrmals danach gefragt wird`].filter(Boolean).join(', ');
  return `<dl class="dmfacts">${fact('Standard',std)}${
      fact('Auf Formularen',namen.length>1||A.b?namen.slice(0,5).map(([n,k])=>`«${esc(n)}»${k>1?' '+nf(k)+'×':''}`).join(', ')+(namen.length>5?` und ${nf(namen.length-5)} weitere Bezeichnungen`:'')
        +(bl?`. ${goLink('begriffe',begSub('alle',A.std+' '+A.el),'Welche gelten soll ›','inl')}`:''):'')}${
      fact('Im Register',angRegs(A).map(r=>`${goLink('onceonly','r-'+r.c,esc(regKurz(r.c)),'dlink lt')} <span class="muted">(${r.n===A.n?(A.n===1?'das Feld':'alle '+nf(A.n)+' Felder'):nf(r.n)+' der '+nf(A.n)+' Felder'})</span>`).join(', '))}${
      fact('Besonders schützenswert',cats.length?`auf mindestens einem Formular (${cats.map(c=>esc(lab(HSENS,c))).join(', ')})`:'')}${
      fact('Offizielle Codes',cl&&cl.length?cl.slice(0,12).map(c=>`<code>${esc(c.value)}</code>${c.doc?' '+esc(c.doc):''}`).join(' · ')+(cl.length>12?` und ${nf(cl.length-12)} weitere`:''):'')}</dl>
    ${ab}<p class="anab"><b>${A.forms.size===1?'Verlangt auf 1 Formular':`Verlangt auf ${nf(A.forms.size)} Formularen`}</b>${A.forms.size>1?`: ${pfl}`:''}</p>
    ${dec?`<p class="anhin">${SW('dec')}${esc(ANG_ART_TXT.pflicht_uneinheitlich[1])} Offen ist es bei ${angOffen(A.unklar)}${(g=>g?'; '+g:'')(angGegen(A))}.</p>`:''}
    ${dmFormList(fs.map(x=>({id:x.f.id,rang:dec?(x.req?2:1):0,extra:`${nm(x)}, ${wie(x)}`})))}`;
}
function viewKatalog(){
  const m=document.getElementById('main'), IX=angIndex();
  _dmN=0; Object.keys(_dmRest).forEach(k=>{delete _dmRest[k];});
  const asked=state.sub, F=filterLesen(asked);
  const regN={}; IX.alle.forEach(A=>Object.keys(A.reg).forEach(r=>{regN[r]=(regN[r]||0)+1;}));
  const W={uneinheitlich:ANG_ART.map(k=>[k,ANG_ART_TXT[k][0],IX.alle.filter(A=>A.arten.has(k)).length,tonOf('div',k)]).filter(x=>x[2]),
    register:Object.entries(regN).sort((a,b)=>b[1]-a[1]).map(([c,n])=>[c,regKurz(c),n])};
  const ist={ohne:A=>A.esh,uneinheitlich:A=>A.arten.size>0,register:A=>Object.keys(A.reg).length>0};
  // f-ohne: the rows of an eSH element (the page «Ohne eCH-Standard» counts more: also Angaben without any element)
  const ART=[['','alle'],['ohne','nur im Entwurf eSH'],['uneinheitlich','nicht überall gleich verlangt'],['register','in einem Register vorhanden']]
    .map(([k,l])=>[k,l,k?IX.alle.filter(ist[k]).length:IX.alle.length]);
  let f=ist[F.f]?F.f:'', w=(W[f]||[]).some(x=>x[0]===F.w)?F.w:'', q=F.q||'';
  const bad=asked!=='felder'&&((F.f&&!f)||(F.w&&!w)||!Object.keys(F).length);
  const subNow=()=>filterSub({f,w,q});
  if(bad) state.sub=subNow();
  // the Angaben without a row of their own: a data point that carries no element of a standard
  const OZ={}; IX.ohne.forEach(x=>{OZ[x.u.ech_state]=(OZ[x.u.ech_state]||0)+1;});
  const chip=(k,l,n,on,t,attr)=>`<button type="button" class="tcat${on?' on':''}" aria-pressed="${on?'true':'false'}" ${attr}="${esc(k)}">${t?SW(t):''}${esc(l)} <b>${nf(n)}</b></button>`;
  m.innerHTML=(bad?`<div class="nores">Diesen Filter gibt es hier nicht — gezeigt ${f||q?'wird, was sich lesen liess':'werden alle Angaben'}.</div>`:'')
    +pageHead('Alle Angaben',`${nf(IX.alle.length)} ${term('ech-element','Elemente')} aus eCH-Standards und dem Entwurf eSH, nach denen die Formulare fragen — je Element eine Zeile, darum kann dieselbe Angabe mehrmals vorkommen.`,
      `Eine Zeile je Element eines eCH-Standards oder des Entwurfs eSH, dem die Databank ein Feld zugeordnet hat. Führen mehrere Standards dieselbe Angabe, oder ein Standard an zwei Stellen, hat sie mehrere Zeilen, zum Beispiel das Geburtsdatum. Der Name ist der Vorschlag für die einheitliche Bezeichnung, sonst die häufigste Bezeichnung auf den Formularen. ${nf(IX.ohne.length)} verlangte Angaben ohne Element haben keine Zeile; sie sind unter der Tabelle aufgeschlüsselt.`,'',
      '«Gleich verlangt» vergleicht Angaben mit eCH-Standard: Pflicht ab drei Formularen, dazu die Form und die Auswahlwerte. «—» heisst: nicht verglichen. «Register» nennt Register, die die Angabe laut einer amtlichen Quelle führen — nicht, dass eine Dienststelle sie dort beziehen darf.')
    +`<div class="anbar"><input id="katq" type="search" class="anq" aria-label="Angaben filtern" placeholder="Name, Code oder Standard, z. B. Geburtsdatum" autocomplete="off" value="${esc(q)}">
      <div class="todocats" id="katf" role="group" aria-label="Filter">${ART.map(([k,l,n])=>chip(k,l,n,k===f,'','data-f')).join('')}</div></div>
    <div id="katw"></div><div id="katl"></div>
    <p class="kznote">Keine Zeile haben ${nf(IX.ohne.length)} verlangte Angaben, für die kein Element eines Standards feststeht: ${nf(OZ.kein_standard||0)} ohne eCH-Standard und ohne Entwurf, ${nf(OZ.standard_entwurf||0)} mit einem eCH-Standard, der erst im Entwurf vorliegt (beide unter ${goLink('esh','','Ohne eCH-Standard ›','inl')}), ${nf(OZ.standard_ohne_elemente||0)}, deren Standard keine Elemente führt, und ${nf(OZ.standard_alt||0)}, deren Standard nicht mehr in Kraft ist.</p>
    ${codelistenAbgleich()}`;
  // the second row of filters and the sentence that says what the chosen filter means
  const hinweis=()=>f==='ohne'?`Für diese Angaben gilt kein eCH-Standard; der Kanton hat dafür einen Entwurf (eSH) geschrieben. ${goLink('esh','','Zu den Entwürfen ›','inl')}`
    :f==='uneinheitlich'?(w?esc(ANG_ART_TXT[w][1])+(w==='pflicht_uneinheitlich'?' '+ANG_OFFEN_SATZ:''):`${esc(angFarbe('act'))}: einzelne Formulare weichen von der Praxis der übrigen ab (${nf((KAT.divergenz||{}).n)}× auf ${fehltLink('divergenz',pl((KAT.divergenz||{}).formulare||0,'Formular','Formularen'),'inl')}). ${esc(angFarbe('dec'))}: es gibt keine klare Praxis, der Kanton legt fest (${nf((KAT.divergenz_offen||{}).n)}× auf ${fehltLink('divergenz_offen',pl((KAT.divergenz_offen||{}).formulare||0,'Formular','Formularen'),'inl')}).`)
    :f==='register'?`${w?`Laut einer amtlichen Quelle führt sie: ${goLink('onceonly','r-'+w,esc(regName(w)),'inl')}.`:'Laut einer amtlichen Quelle führt mindestens ein Register diese Angaben.'} Ob eine Dienststelle sie dort beziehen darf, ist offen. ${goLink('onceonly','','Was Register schon wissen ›','inl')}`:'';
  const zeichneW=neu=>{const z=document.getElementById('katw');
    if(neu) z.innerHTML=`${W[f]?`<div class="todocats" role="group" aria-label="Genauer">${W[f].map(([k,l,n,t])=>chip(k,l,n,k===w,t||'','data-w')).join('')}</div>`:''}<p class="anhin"></p>`;
    else z.querySelectorAll('[data-w]').forEach(b=>{const on=b.dataset.w===w; b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on));});
    const p=z.querySelector('.anhin'); p.innerHTML=hinweis(); p.hidden=!p.innerHTML; wireGo(p);
    z.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{w=b.dataset.w===w?'':b.dataset.w; setSub(subNow()); zeichneW(); zeichne();});};
  const zeile=A=>{const R=angRegs(A);
    return `<tr class="katrow" data-noact data-k="${esc(A.a.kennung)}"><td><button type="button" class="anbtn" aria-expanded="false">${esc(A.name)}</button>${
        sameName(A.name,A.a.label)?'':`<span class="anmeist">meist «${esc(A.a.label)}»</span>`}</td>
      <td>${A.esh?eshMark(A.std):`<b class="nowrap">${esc(A.std)}</b>`}<span class="ancode">${esc(A.code)}</span></td>
      <td class="num">${ML('Formulare')}${nf(A.forms.size)}</td><td>${ML('Gleich verlangt')}${angGleich(A,f==='uneinheitlich'?w:'')}</td>
      <td>${ML('Register')}${R.length?R.slice(0,2).map(r=>esc(regKurz(r.c))).join(', ')+(R.length>2?` und ${nf(R.length-2)} weitere`:''):'<span class="muted">—</span>'}</td></tr>
      <tr class="katforms" hidden><td colspan="5" data-lazy></td></tr>`;};
  const wire=root=>root.querySelectorAll('tr.katrow').forEach(tr=>tr.onclick=e=>{
    // the row opens by its button or anywhere on the row; a badge keeps its explanation
    if(e&&e.target&&e.target.closest&&e.target.closest('a,[data-tip]')) return;
    const nx=tr.nextElementSibling, on=nx.hidden, td=nx.firstElementChild;
    if(on&&!td.firstChild){td.innerHTML=angDetail(IX.by[tr.dataset.k]); dmWire(td); wireGo(td);}
    nx.hidden=!on; tr.classList.toggle('offen',on); tr.querySelector('.anbtn').setAttribute('aria-expanded',String(on));});
  let L=[], n=0;
  // the next hundred rows, as a part of the table with a mark: Back draws as many again (placeBack)
  const mehr=()=>{const box=document.getElementById('katl'), b=box.querySelector('[data-showmore]'), had=b&&document.activeElement===b;
    const T=L.slice(n,n+ANG_SEITE), nr=n/ANG_SEITE; n+=T.length;
    const tb=document.createElement('tbody'); if(nr) tb.setAttribute('data-shown','k'+nr); tb.innerHTML=T.map(zeile).join('');
    box.querySelector('table').appendChild(tb); wire(tb);
    if(b){if(n>=L.length) b.remove(); else {b.setAttribute('data-showmore','k'+n/ANG_SEITE); b.textContent=`weitere anzeigen (noch ${nf(L.length-n)})`;}}
    if(had) tb.querySelector('button').focus({preventScroll:true});};
  const zeichne=()=>{
    const ql=q.toLowerCase(), rang=A=>{const a=A.name.toLowerCase(), b=String(A.a.label).toLowerCase(); return a===ql||b===ql?0:a.startsWith(ql)||b.startsWith(ql)?1:a.includes(ql)||b.includes(ql)?2:3;};
    L=IX.alle.filter(A=>(!f||ist[f](A))&&(!w||(f==='register'?A.reg[w]:A.arten.has(w)))&&angTreffer(A.key,q));
    if(q) L=L.map((A,i)=>({A,i,r:rang(A)})).sort((x,y)=>x.r-y.r||x.i-y.i).map(x=>x.A);
    // a name that has no row here (neither eCH nor eSH) is listed on the page «Ohne eCH-Standard»
    const nO=q&&!f?new Set(IX.ohne.filter(x=>x.u.ech_state==='kein_standard').map(x=>x.u.name).filter(x=>angTreffer(x.toLowerCase(),q))).size:0;
    n=0; const box=document.getElementById('katl');
    box.innerHTML=`<p class="ancount" role="status">${L.length?`<b>${pl(L.length,'Angabe','Angaben')}</b>${q?` mit «${esc(q)}»`:''}${L.length>1?(q?', passende Namen zuerst':', die häufigste zuerst'):''}`:`Keine Angabe${q?` mit «${esc(q)}»`:''}${f?' in diesem Filter':''}.${q&&f?' <button type="button" class="gmorebtn" data-alle>In allen Angaben suchen</button>':''}`}${
        nO?` ${goLink('esh','ohne~q-'+filterTeil(q),`Dazu ${pl(nO,'Angabe','Angaben')} ohne Standard und ohne Entwurf ›`,'inl')}`:''}</p>
      ${L.length?`<div class="card tscroll"><table class="ft antab dmstack"><thead><tr><th>Angabe</th><th>Standard</th><th class="num">Formulare</th><th>Gleich verlangt?</th><th>Register</th></tr></thead></table></div>`:''}
      ${L.length>ANG_SEITE?`<button type="button" class="srcbtn anmehr" data-showmore="k1">weitere anzeigen (noch ${nf(L.length-ANG_SEITE)})</button>`:''}`;
    if(L.length) mehr();
    const b=box.querySelector('[data-showmore]'); if(b){b.setAttribute('data-showmore','k1'); b.textContent=`weitere anzeigen (noch ${nf(L.length-n)})`; b.onclick=mehr;}
    const al=box.querySelector('[data-alle]'); if(al) al.onclick=()=>{setzeF(''); document.getElementById('katq').focus();};
    wireGo(box.querySelector('.ancount'));
    // a single hit is what the reader asked for: it opens at once
    if(L.length===1) box.querySelector('tr.katrow').onclick();};
  const setzeF=k=>{f=k; w=''; setSub(subNow());
    m.querySelectorAll('#katf [data-f]').forEach(b=>{const on=b.dataset.f===f; b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on));});
    zeichneW(true); zeichne();};
  m.querySelectorAll('#katf [data-f]').forEach(b=>b.onclick=()=>setzeF(b.dataset.f));
  const iq=document.getElementById('katq'); let t=null;
  iq.oninput=()=>{clearTimeout(t); t=setTimeout(()=>{if(!iq.isConnected) return; q=iq.value.trim(); setSub(subNow()); zeichne();},150);};
  zeichneW(true); zeichne(); wireGo(m);
  // a link of the folded comparison filters this very page: its answer stands at the top
  m.querySelectorAll('.anfold a[data-go]').forEach(a=>{const g=a.onclick; a.onclick=e=>{g(e); if(e.defaultPrevented) window.scrollTo(0,0);};});
}
// the value lists of the Formulare against the official codes of the eCH standards (folded): the whole
// list, one row per Datenfeld element with a code list
function codelistenAbgleich(){
  const CL=DATA.ech_codelists||{}, S={};
  DATA.forms.forEach(f=>(f.data_fields||[]).forEach(d=>{
    if(!(d.ech&&d.ech.element&&d.ech.datatype)) return;
    const cl=CL[d.ech.codelist_key||(d.ech.standard+'|'+d.ech.datatype)], vals=(d.allowed_values||[]).map(String); if(!cl||!vals.length) return;
    const codes=new Set(cl.map(c=>c.value)), A=angIndex().by[d.angabe_kennung], k=d.ech.standard+'·'+d.ech.element;
    const x=S[k]=S[k]||{k,std:d.ech.standard,el:d.ech.element,name:A?A.name:d.name,n:0,ok:0,vals:vals.slice(0,4),cl};
    x.n++; if(vals.every(v=>codes.has(v))) x.ok++;}));
  const L=Object.values(S).sort((a,b)=>b.n-a.n||a.k.localeCompare(b.k)); if(!L.length) return '';
  return `<details class="gfl anfold"><summary>Auswahlwerte der Formulare und offizielle Codes im Vergleich (${pl(L.length,'Angabe','Angaben')})</summary>
    <p class="anhin">Ein Formular lässt zum Beispiel «ledig / verheiratet» ankreuzen, der Standard tauscht die Codes 1, 2 … aus. Beim Austausch ist der Klartext auf die Codes abzubilden.</p>
    <div class="card tscroll"><table class="ft dmstack"><thead><tr><th>Angabe</th><th class="num">offizielle Codes</th><th class="num">Felder mit Auswahl</th><th class="num">davon eigene Werte</th><th>Werte auf einem Formular</th></tr></thead><tbody>
    ${L.map(x=>`<tr><td>${goLink('katalog','q-'+filterTeil(x.std+' '+x.el),esc(x.name),'dlink lt')}<span class="ancode">${codeBrk(x.std+' · '+x.el)}</span></td>
      <td class="num">${ML('Codes')}${nf(x.cl.length)}</td><td class="num">${ML('Felder')}${nf(x.n)}</td><td class="num">${ML('eigene Werte')}${nf(x.n-x.ok)}</td><td class="small muted dmw brk">${esc(x.vals.join(' · '))}</td></tr>`).join('')}</tbody></table></div></details>`;
}

// ---------- Bezeichnungen (#begriffe): one Angabe, one name ----------
// Address: angleichen (default) | pruefen | alle, and ~q-<text>. The verdict per name comes from the
// export (DATA.begriffe: klasse, pruefart, rolle, grund), with the Formulare that use it.
const BEG_F=['angleichen','pruefen','alle'], BEG_SEITE=60;
const begSub=(f,q)=>q?f+'~q-'+filterTeil(q):(f==='angleichen'?'felder':f);
// the kinds of a name, in the order of the list: key, heading, what it means
const BEG_ART=[
  ['variante','angleichen','dieselbe Angabe unter anderem Namen'],
  ['aufteilen','Feld aufteilen','das Feld fasst mehrere Angaben zusammen, die der Standard trennt'],
  ['zuordnung','Zuordnung korrigieren','die Bezeichnung meint eine andere Angabe — die Databank korrigiert ihre Zuordnung'],
  ['pruefen','prüfen','noch nicht eingeordnet'],
  ['vorschlag','Vorschlag','so heisst die Angabe schon richtig'],
  ['rolle','in Ordnung','die Bezeichnung sagt, wessen oder welche Angabe gemeint ist']];
const begArt=l=>l.klasse==='pruefen'?(l.pruefart||'pruefen'):l.klasse;
// a reason as the reader needs it: without the working note that the second check wrote it
const begGrund=t=>String(t||'').replace(/^Zweitprüfung: */,'');
function begDetail(b){
  return `${b.begruendung?`<p class="anhin">Vorschlag «${esc(b.vorschlag)}»: ${esc(begGrund(b.begruendung))}${b.herkunft==='korpus'?' Der Name steht auf anderen Formularen des Kantons; die Formulare dieser Angabe verwenden keinen eindeutigen.':''}</p>`:''}${BEG_ART.map(([k,t,w])=>{
    const L=b.labels.filter(l=>begArt(l)===k).sort((x,y)=>y.n-x.n||x.label.localeCompare(y.label,'de')); if(!L.length) return '';
    return `<p class="anab">${SW(tonOf('begriff',k))}<b>${esc(t)}</b> — ${esc(w)} (${nf(L.length)})</p><div class="anunter">${L.map(l=>{
      const G=l.rolle||begGrund(l.grund), ids=l.formulare||[], txt=`«${esc(l.label)}»${l.n>1?` <span class="muted">${nf(l.n)}×</span>`:''}`;
      return ids.length===1?`<div class="an1">${txt} <span class="muted">—</span> ${anEinFormular(ids[0])}${G?` <span class="small muted">(${esc(G)})</span>`:''}</div>`
        :anZeile('',`${txt}${G?` <span class="small muted">${esc(G)}</span>`:''}`,[pl(l.n_formulare,'Formular','Formulare')],` data-ids="${ids.join(',')}"`);}).join('')}</div>`;}).join('')}`;
}
function viewBegriffe(){
  const m=document.getElementById('main'), B=DATA.begriffe||[], BS=DATA.begriffe_stats||{};
  _dmN=0; Object.keys(_dmRest).forEach(k=>{delete _dmRest[k];});
  const asked=state.sub, p0=String(asked||'').split('~')[0];
  let f=BEG_F.includes(p0)?p0:'angleichen';
  let q=filterLesen(asked).q||'';
  const bad=asked&&asked!=='felder'&&!BEG_F.includes(p0)&&!/^q-/.test(p0);
  state.sub=begSub(f,q);
  const hat=k=>b=>b.labels.some(l=>l.klasse===k), ist={angleichen:hat('variante'),pruefen:hat('pruefen'),alle:()=>true};
  const nL=k=>B.reduce((n,b)=>n+b.labels.filter(l=>begArt(l)===k).length,0);
  // the list behind both filters holds the Formulare with a name to align AND those with a field to split
  const begListe=fehltLink('begriff',`Alle ${pl((KAT.begriff||{}).formulare||0,'Formular','Formulare')} mit einer Bezeichnung zum Angleichen oder einem Feld zum Aufteilen ›`,'inl');
  const HIN={
    angleichen:`${nf(nL('variante'))} Bezeichnungen sind anzugleichen; sie kommen ${nf(BEN_T.variante)}× vor, auf ${pl(BEN_F.variante||0,'Formular','Formularen')}. ${begListe}`,
    pruefen:`${nf(nL('aufteilen'))} Bezeichnungen fassen mehrere Angaben zusammen, zum Beispiel «PLZ, Ort»: Das Feld ist aufzuteilen (${nf(BEN_T.aufteilen)}× auf ${pl(BEN_F.aufteilen||0,'Formular','Formularen')}). ${nf(nL('zuordnung'))} weitere meinen eine andere Angabe: Dort korrigiert die Databank ihre Zuordnung. ${begListe}`,
    alle:`${nf(nL('rolle'))} Bezeichnungen sind in Ordnung, weil sie sagen, wessen Angabe gemeint ist («Name des Kindes»).${BS.n_elemente_eine_bezeichnung?` Weitere ${nf(BS.n_elemente_eine_bezeichnung)} Angaben haben nur eine Bezeichnung und sind nicht geprüft.`:''}`};
  m.innerHTML=(bad?`<div class="nores">Diesen Filter gibt es hier nicht — gezeigt werden die Angaben, deren Bezeichnung anzugleichen ist.</div>`:'')
    +pageHead('Bezeichnungen','Dieselbe Angabe hat auf den Formularen verschiedene Namen. Hier steht, welcher überall gelten soll — immer einer, der auf einem Formular des Kantons schon vorkommt.',
      '',`Geprüft sind Angaben mit eCH-Element, die unter mindestens zwei Bezeichnungen verlangt werden. Vorschlag und Einordnung sind maschinell erarbeitet und je Eintrag ein zweites Mal unabhängig geprüft (${goLink('methode','','Methode und Quellen','inl')}).`,'')
    +`<div class="anbar"><input id="begq" type="search" class="anq" aria-label="Bezeichnungen filtern" placeholder="Bezeichnung oder Code, z. B. Nachname" autocomplete="off" value="${esc(q)}">
      <div class="todocats" id="begf" role="group" aria-label="Filter">${[['angleichen','Name angleichen'],['pruefen','Feld aufteilen oder prüfen'],['alle','alle']].map(([k,l])=>
        `<button type="button" class="tcat${k===f?' on':''}" aria-pressed="${k===f}" data-f="${k}">${l} <b>${nf(B.filter(ist[k]).length)}</b></button>`).join('')}</div></div>
    <p class="anhin" id="beghin"></p><div id="beglist"></div>`;
  let L=[], n=0;
  // a card: the proposed name, the names that are to change, and folded every name with its Formulare
  const chip=l=>`<span class="bgl">«${esc(l.label)}»${l.n>1?` <span class="muted">${nf(l.n)}×</span>`:''}</span>`;
  const reihe=(b,k,txt)=>{const R=b.labels.filter(l=>begArt(l)===k).sort((x,y)=>y.n-x.n); if(!R.length) return '';
    return `<div class="bgrow"><span class="bgart">${SW(tonOf('begriff',k))}${txt}</span><span class="bgls">${R.slice(0,8).map(chip).join('')}${R.length>8?`<span class="small muted">und ${nf(R.length-8)} weitere</span>`:''}</span></div>`;};
  const karte=b=>{const A=angIndex().by[b.angabe_kennung], k0=b.labels.length;
    return `<div class="card bgcard" id="beg-${esc(String(b.element_id))}"><div class="bghead"><h2 class="bgvor">${esc(b.vorschlag)}</h2>${
        b.vorbehalt?stBadge(tonOf('begriff','vorbehalt'),'unter Vorbehalt',(b.begruendung?begGrund(b.begruendung)+'\n':'')+'Über die einheitliche Bezeichnung entscheidet der Kanton.'):''}
        <span class="ancode">${codeBrk(b.standard+' · '+b.element)}</span>${A?`<span class="bgwo">${goLink('katalog','q-'+filterTeil(b.standard+' '+b.element),`auf ${pl(A.forms.size,'Formular','Formularen')} ›`,'inl')}</span>`:''}</div>
      ${f!=='pruefen'?reihe(b,'variante','heisst auch — angleichen'):''}
      ${f!=='angleichen'?reihe(b,'aufteilen','Feld aufteilen')+reihe(b,'zuordnung','Zuordnung korrigieren')+reihe(b,'pruefen','prüfen'):''}
      ${anZeile('',`${k0===1?'Die Bezeichnung':`Alle ${nf(k0)} Bezeichnungen`} mit ihren Formularen`,[],` data-e="${esc(String(b.element_id))}"`)}</div>`;};
  const byE=Object.fromEntries(B.map(b=>[String(b.element_id),b]));
  const bau=d=>d.dataset.ids?anFormLinks(d.dataset.ids.split(',').map(Number)):begDetail(byE[d.dataset.e]);
  const mehr=()=>{const box=document.getElementById('beglist'), b=box.querySelector('[data-showmore]'), had=b&&document.activeElement===b;
    const T=L.slice(n,n+BEG_SEITE), nr=n/BEG_SEITE; n+=T.length;
    const t=document.createElement('div'); if(nr) t.setAttribute('data-shown','b'+nr); t.innerHTML=T.map(karte).join('');
    if(b) b.before(t); else box.appendChild(t);
    anFuellen(t,bau); wireGo(t);
    if(b){if(n>=L.length) b.remove(); else {b.setAttribute('data-showmore','b'+n/BEG_SEITE); b.textContent=`weitere anzeigen (noch ${nf(L.length-n)})`;}}
    if(had){const s=t.querySelector('a,summary'); if(s) s.focus({preventScroll:true});}};
  const draw=()=>{
    const hin=document.getElementById('beghin'); hin.innerHTML=HIN[f]; wireGo(hin);
    const passt=b=>angTreffer((b.vorschlag+' '+b.labels.map(l=>l.label).join(' ')+' '+b.standard+' '+b.element).toLowerCase(),q);
    const ql=q.toLowerCase(), alle=B.filter(passt);
    L=alle.filter(ist[f]); if(q) L=[...L.filter(b=>b.vorschlag.toLowerCase().startsWith(ql)),...L.filter(b=>!b.vorschlag.toLowerCase().startsWith(ql))];
    n=0; const box=document.getElementById('beglist');
    box.innerHTML=`<p class="ancount" role="status">${L.length?`<b>${pl(L.length,'Angabe','Angaben')}</b>`:'Keine Angabe'}${q?` mit «${esc(q)}»`:''}${L.length>BEG_SEITE?`, gezeigt die ersten ${nf(BEG_SEITE)}`:''}${
      q&&alle.length>L.length?` <button type="button" class="gmorebtn" data-alle>${nf(alle.length)} unter allen Bezeichnungen</button>`:''}</p>${
      L.length>BEG_SEITE?`<button type="button" class="srcbtn anmehr" data-showmore="b1"></button>`:''}`;
    mehr(); const b=box.querySelector('[data-showmore]'); if(b) b.onclick=mehr;
    const al=box.querySelector('[data-alle]'); if(al) al.onclick=()=>{setzeF('alle'); document.getElementById('begq').focus();};
    if(L.length===1){const d=box.querySelector('details.anz'); if(d) d.open=true;}};
  const setzeF=k=>{f=k; setSub(begSub(f,q)); m.querySelectorAll('#begf [data-f]').forEach(b=>{const on=b.dataset.f===f; b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on));}); draw();};
  m.querySelectorAll('#begf [data-f]').forEach(b=>b.onclick=()=>setzeF(b.dataset.f));
  const iq=document.getElementById('begq'); iq.oninput=()=>{const v=iq.value.trim(); if(v===q) return; q=v; setSub(begSub(f,q)); draw();};
  draw(); wireGo(m);
}

// ---------- Ohne eCH-Standard (#esh) ----------
// The Angaben without an eCH standard in force (kopfzahlen.kein_standard) in their three parts: the
// canton's draft eSH covers them · neither eCH nor eSH · an eCH standard only in the works. Address:
// entwurf | ohne[~q-<text>] | ech, or an eSH code (its row opens); the anchors esh-<code> stay.
function viewEsh(){
  const m=document.getElementById('main'), K=DATA.esh_katalog||[], IX=angIndex();
  _dmN=0; Object.keys(_dmRest).forEach(k=>{delete _dmRest[k];});
  const sub=state.sub&&state.sub!=='felder'?state.sub.split('~')[0]:null, code=K.some(k=>k.code===sub), bad=sub&&!code&&!['entwurf','ohne','ech'].includes(sub);
  let q=sub==='ohne'?filterLesen(state.sub).q||'':'';
  if(bad) state.sub='felder';
  const ET=((DATA.kopfzahlen||{}).standard_ech||{}), nE=KS_T.esh||0, nO=KS_T.ohne||0, nW=KS_T.ech_entwurf||0;
  const byName=L=>{const S={}; L.forEach(x=>{const y=S[x.u.name]=S[x.u.name]||{name:x.u.name,n:0,ids:new Set()}; y.n++; y.ids.add(x.f.id);});
    return Object.values(S).sort((a,b)=>b.ids.size-a.ids.size||b.n-a.n||a.name.localeCompare(b.name,'de'));};
  const nix=byName(IX.ohne.filter(x=>x.u.ech_state==='kein_standard')), entw={};
  IX.ohne.filter(x=>x.u.ech_state==='standard_entwurf').forEach(x=>{(entw[x.std]=entw[x.std]||[]).push(x);});
  const zeileName=x=>x.ids.size===1?`<div class="an1">${esc(x.name)}${x.n>1?` <span class="muted">${nf(x.n)}×</span>`:''} <span class="muted">—</span> ${anEinFormular([...x.ids][0])}</div>`
    :anZeile('',`${esc(x.name)}`,[pl(x.ids.size,'Formular','Formulare')],` data-ids="${[...x.ids].join(',')}"`);
  const teil=(id,z,t,w)=>`<a class="door" href="#esh/all/${id}" data-go="esh" data-sub="${id}"><span class="dz"><b>${nf(z)}</b></span><span class="dt">${t}</span><span class="dn">${w}</span></a>`;
  const angE=Object.fromEntries(K.map(k=>[k.code,IX.alle.filter(A=>A.esh&&A.std===k.code)]));
  const formE=L=>{const s=new Set(); L.forEach(A=>A.forms.forEach((x,id)=>s.add(id))); return s.size;};
  const nF=40;
  m.innerHTML=(bad?`<div class="nores">Den Abschnitt «${esc(sub)}» gibt es auf dieser Seite nicht — gezeigt wird die ganze Seite.</div>`:'')
    +pageHead('Ohne eCH-Standard',`Für ${nf(KS.von||0)} der ${nf(ET.von||0)} verlangten Angaben ist kein eCH-Standard in Kraft. Der Kanton legt fest, was für sie gilt.`)
    +`<div class="doors andrei">${teil('entwurf',nE,'Entwurf eSH liegt vor',`auf ${pl(KS_F.esh||0,'Formular','Formularen')} — der Kanton entscheidet, ob der Entwurf gilt`)}${
      teil('ohne',nO,'weder eCH noch eSH',`auf ${pl(KS_F.ohne||0,'Formular','Formularen')} — eSH ergänzen oder bei eCH einen Standard beantragen`)}${
      teil('ech',nW,'eCH-Standard erst im Entwurf',`auf ${pl(KS_F.ech_entwurf||0,'Formular','Formularen')} — eCH abwarten oder den Entwurf vorläufig übernehmen`)}</div>`
    +dmSec('oe','entwurf',`Entwurf eSH — ${pl(K.length,'Datenstandard','Datenstandards')} des Kantons`,
      `<div class="band entwurf" role="note"><b>Entwurf</b>Vom Kanton entworfen, kein offizieller eCH-Standard. Ein eSH-Code steht nur dort, wo kein eCH-Standard die Angabe abdeckt.</div>
       ${K.length?`<div class="card anlist">${K.map(k=>anZeile('esh-'+k.code,`${eshMark(k.code)} <b>${esc(String(k.titel).replace(/^Datenstandard /,''))}</b>`,
          [pl(angE[k.code].length,'Angabe','Angaben'),nf(k.n_live||0)+'× verlangt'],` data-esh="${esc(k.code)}"`)).join('')}</div>`:'<div class="nores">Noch kein Entwurf geladen.</div>'}`)
    +dmSec('oe','ohne','Weder eCH noch eSH',
      `<p class="gfrage">${nf(nO)}-mal fragt ein Formular nach einer Angabe, die weder ein Standard noch ein Entwurf beschreibt — unter ${nf(nix.length)} Bezeichnungen. Die verbreitetsten zuerst.</p>
       <div class="anbar"><input id="oeq" type="search" class="anq" aria-label="Angaben ohne Standard filtern" placeholder="Bezeichnung, z. B. Wohnsitz" autocomplete="off" value="${esc(q)}"></div>
       <div id="oenix"></div>`)
    +dmSec('oe','ech',`eCH-Standard erst im Entwurf — ${pl(Object.keys(entw).length,'Standard','Standards')}`,
      `<p class="gfrage">Der Verein eCH arbeitet an diesen Standards; sie sind noch nicht in Kraft.</p>
       <div class="card anlist">${Object.entries(entw).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])).map(([c,L])=>
         anZeile('',`<b class="nowrap">${esc(c)}</b> ${esc(ECH_TITEL[c]||'')}`,[pl(new Set(L.map(x=>x.f.id)).size,'Formular','Formulare'),nf(L.length)+'× verlangt'],` data-ech="${esc(c)}"`)).join('')}</div>`)
    +`<p class="kznote">Gezählt ist jedes Mal, wo ein Formular nach einer Angabe fragt. Nicht dazu gehören ${nf((ET.ech||{}).standard_ohne_elemente||0)} Angaben, deren Standard keine einzelnen Elemente führt (geklärt), und ${nf((ET.ech||{}).standard_alt||0)}, deren Standard nicht mehr in Kraft ist (${fehltLink('echalt','die Databank ersetzt ihn','inl')}). ${fehltLink('kein_standard','Alle Formulare mit Angaben ohne eCH-Standard ›','inl')}</p>`;
  const bau=d=>{
    if(d.dataset.ids) return anFormLinks(d.dataset.ids.split(',').map(Number));
    if(d.dataset.ech) return byName(entw[d.dataset.ech]).map(zeileName).join('');
    const k=K.find(x=>x.code===d.dataset.esh), L=angE[k.code]; let th=[]; try{th=JSON.parse(k.themen||'[]');}catch(e){}
    return `<p class="anhin">${esc(k.beschreibung||'')}</p>${th.length?`<p class="anhin"><b>Umfasst:</b> ${th.map(esc).join(' · ')}</p>`:''}
      <p class="anhin"><b>Am häufigsten verlangt:</b> ${L.slice(0,8).map(A=>`${goLink('katalog','q-'+filterTeil(A.std+' '+A.el),esc(A.name),'dlink lt')}${A.forms.size>1?` <span class="muted">(${nf(A.forms.size)} Formulare)</span>`:''}`).join(', ')}</p>
      <p class="anhin">${goLink('katalog','q-'+k.code,`Alle ${nf(L.length)} Angaben dieses Entwurfs, auf ${pl(formE(L),'Formular','Formularen')} ›`,'inl')} <span class="muted">Status: ${esc(lab(ESH_STATUS,k.status||'entwurf'))}</span></p>`;};
  anFuellen(m,bau);
  // the names without any standard: the first forty, the rest on demand
  const zeichne=()=>{const box=document.getElementById('oenix'), L=nix.filter(x=>angTreffer(x.name.toLowerCase(),q));
    box.innerHTML=`${q?`<p class="ancount" role="status">${L.length?`<b>${pl(L.length,'Bezeichnung','Bezeichnungen')}</b>`:'Keine Bezeichnung'} mit «${esc(q)}»</p>`:''}${L.length?`<div class="card anlist">${L.slice(0,nF).map(zeileName).join('')}</div>`:''}${
      L.length>nF?`<button type="button" class="srcbtn anmehr" data-showmore="oenixmehr">weitere anzeigen (noch ${nf(L.length-nF)})</button>`:''}`;
    anFuellen(box,bau); wireGo(box);
    const b=box.querySelector('.anmehr'), z=box.querySelector('.anlist'); if(b) b.onclick=()=>{const had=document.activeElement===b;
      z.insertAdjacentHTML('beforeend',L.slice(nF).map(zeileName).join('')); z.setAttribute('data-shown','oenixmehr'); b.remove(); anFuellen(z,bau); wireGo(z);
      if(had){const s=z.children[nF].querySelector('a,summary'); if(s) s.focus({preventScroll:true});}};};
  const iq=document.getElementById('oeq'); iq.oninput=()=>{q=iq.value.trim(); setSub('ohne'+(q?'~q-'+filterTeil(q):'')); zeichne();};
  zeichne(); wireGo(m);
  if(sub&&!bad) dmFocus(m,code?'esh-'+sub:'oe-'+sub);
}
