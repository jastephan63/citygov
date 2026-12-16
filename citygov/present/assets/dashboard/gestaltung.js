// ---------- Gestaltung im Vergleich (#gestaltung): where the Formulare look different ----------
// One question with a door per group of Merkmale, then one line per Merkmal: the practice (or none)
// and how many Formulare differ; the line opens the measured values as a NEUTRAL list (ink and grey:
// a value is no finding), the findings as chips in their tone and the Formulare concerned. The
// Merkmale without a clear practice, the comparison per Dienststelle and how it was measured follow.
// Every figure is the export's (DATA.gestaltung, also the figure of each door); the page counts
// nothing itself. The texts describe what differs — they never ask an office to change its Formular.
// Section addresses: #gestaltung/all/<gruppe> · m-<merkmal> · e-<merkmal> (an open rule) · kanton ·
// dienststellen · grenzen.
const GTON=['ok','act','dec','open'];
// a finding (verdict) and its tone; its name for one Merkmal (merkmale[].urteil_labels) or for a
// count over many Formulare (labels.urteil_gesamt) where the layer gives one
const gUrteil=(u,o)=>{const x=((GL.urteil||{})[u])||{label:'⟨'+u+'⟩',ton:null}, p=o||{};
  const lbl=(p.m&&p.m.urteil_labels&&p.m.urteil_labels[u])||(p.gesamt&&(GL.urteil_gesamt||{})[u])||x.label;
  return {label:lbl,ton:GTON.includes(x.ton)?x.ton:null};};
// a measured value or a sentence of the layer, escaped; a number keeps its unit on its line («30 %», «8 pt», «+41 …»)
const gx=v=>esc(v).replace(/(\d) (?=%|pt\b|…)/g,'$1 ').replace(/ …/g,' …');
const gMerkmal=k=>(GL.merkmal||{})[k]||('⟨'+k+'⟩');
// the four tones in the words of this layer: the findings of a tone, what the tone adds to them, the
// whole sentence (a tooltip)
const gTonWords=t=>Object.values(GL.urteil||{}).filter(x=>x.ton===t).map(x=>x.label).join(' / ');
const gTonZusatz=t=>(GL.ton_zusatz||{})[t]||'';
const gTonTip=t=>(GL.ton||{})[t]||'';
// a finding as a chip: in its tone (colour, symbol and word), or outlined and neutral where it has
// none (Hinweis, betroffen, entfällt). On a Formular the canton's open decision («keine klare
// Praxis») is neutral as well: it is drawn once per Merkmal, on the page
function gChip(u,n,opt){
  const o=opt||{}, U=gUrteil(u,o), t=o.form&&U.ton==='dec'?null:U.ton;
  const lbl=esc(U.label), num=n!=null?` <b class="sumn">${nf(n)}</b>`:'', tip=o.tip?` title="${esc(o.tip)}"`:'';
  return t?`<span class="tchip badge st-${t}"${tip}><i class="sw t-${t}"></i>${lbl}${num}</span>`
    :`<span class="tchip badge mk"${tip}>${lbl}${num}</span>`;
}
// the amber chip of a Merkmal that waits for the canton: no clear practice, or no rule at all
const gDecChip=m=>m&&m.art==='regel_offen'
  ?`<span class="tchip badge st-dec"><i class="sw t-dec"></i>${esc(lab(GL.art,'regel_offen'))} — der Kanton legt fest</span>`
  :gChip('uneinheitlich');
// the kind of a Merkmal as a badge that explains itself (labels.art, labels.art_erklaerung)
const gArt=a=>mkBadge(esc(lab(GL.art,a)),(GL.art_erklaerung||{})[a]||'');
// a finding in a list of the most frequent ones: «Abweichung», «Lücke» (labels.urteil_nomen)
const gNomen=u=>(GL.urteil_nomen||{})[u]||gUrteil(u).label;
// the value one Formular shows for a Merkmal (form.gestaltung — as measured, never recomputed)
const gWert=(f,k)=>{const x=f&&f.gestaltung&&(f.gestaltung.merkmale||[]).find(y=>y.k===k); return x?x.w:null;};
// a list of Formulare, each linking to its page with the panel «Gestaltung» open;
// the first GCAP are drawn, «weitere N anzeigen» draws the rest (Back/Forward draws it again)
const GCAP=24;
let _gN=0; const _gRest={};
function gFormItem(fid,k){
  const f=formById[fid]; if(!f) return `<li>Formular ${esc(fid)}</li>`;
  const w=k?gWert(f,k):null;
  return `<li>${formLink(f.service_id,f.id,esc(f.title),'dlink lt','gest')} <span class="small muted">· ${esc(f.dienststelle||'')}${w?' · '+gx(w):''}</span></li>`;
}
function gFormList(ids,k){
  const by=x=>{const f=formById[x]||{}; return [String((k&&gWert(f,k))||''),String(f.dienststelle||''),String(f.title||'')];};
  const L=(ids||[]).slice().sort((a,b)=>{const x=by(a), y=by(b);
    for(let i=0;i<3;i++){const c=x[i].localeCompare(y[i],'de'); if(c) return c;} return a-b;});
  const id='gl'+(_gN++), rest=L.slice(GCAP);
  if(rest.length) _gRest[id]={ids:rest,k};
  return `<ul class="gfll" id="${id}">${L.slice(0,GCAP).map(x=>gFormItem(x,k)).join('')}</ul>${
    rest.length?`<button type="button" class="gmorebtn" data-showmore="${id}">weitere ${nf(rest.length)} anzeigen</button>`:''}`;
}
const gFolded=(summary,body,open)=>`<details class="gfl"${open?' open':''}><summary>${summary}</summary>${body}</details>`;
// the measured values as a neutral list: value, a grey bar, the number — the practice is named
// («Praxis», bold), never coloured. The numbers add up to the total the caption states (.sumbox)
function gDist(vert,total,cap,praxisW){
  const F=6, L=vert||[];
  const rows=L.map((v,i)=>{const p=praxisW!=null&&v.w===praxisW;
    return `<li${p?' class="gp"':''}${i>=F?' hidden data-gx':''}><span class="gdl">${gx(v.w)}${p?' <span class="gpm">Praxis</span>':''}</span>`
      +`<span class="gdb" aria-hidden="true"><i style="width:${total?(100*v.n/total).toFixed(1):0}%"></i></span><b class="gdn sumn">${nf(v.n)}</b></li>`;}).join('');
  const more=L.length>F?`alle ${nf(L.length)} Werte zeigen`:'';
  return `<div class="sumbox"><div class="gcap">${cap}</div><ul class="gdist">${rows}</ul>${
    more?`<button type="button" class="gmorebtn" data-gx data-label="${more}" aria-expanded="false">${more}</button>`:''}</div>`;
}
// every finding of a Merkmal over all Formulare, in the order of the layer's labels
function gUrteile(m){
  const U=m.urteile||{};
  return `<div class="sumbox"><div class="gcap">Befunde über alle <b class="sumtot">${nf(GEST.bestand.formulare)}</b> Formulare</div><div class="gurt">${
    Object.keys(GL.urteil||{}).filter(u=>U[u]).map(u=>gChip(u,U[u],{m,gesamt:1})).join(' ')}</div></div>`;
}
const gEntscheidOf=k=>(GEST.entscheide||[]).find(e=>e.key===k);
function gPraxis(m){
  if(m.praxis) return `<div class="gpr">Praxis: <b>${gx(m.praxis.w)}</b> — ${nf(m.praxis.n)} von ${nf(m.n_gemessen)} gemessenen Formularen (${nf1(100*m.praxis.anteil)} %)</div>`;
  const e=gEntscheidOf(m.key);
  return e?`<div class="gpr">${gDecChip(m)} ${goLink('gestaltung','e-'+m.key,`Ohne Vorgabe in der Databank: «${esc(e.label)}» ›`,'inl')}</div>`:'';
}
// a list of written forms with their counts: each «form» N on one line, the separator at its end
const gMuster=L=>(L||[]).map((x,i,a)=>`<span class="nowrap">«${esc(x.w)}» ${nf(x.n)}${i<a.length-1?' ·':''}</span>`).join(' ');
// what the layer says beside a Merkmal (merkmale[].zusatz), in plain sentences
function gZusatz(m){
  const z=m.zusatz; if(!z) return '';
  const L=`<b>${esc(z.label)}:</b> `;
  if(m.key==='akzentfarbe') return `<div class="gzus">${L}${nf(z.farben_gemessen)} Formulare mit gemessenen Farben, davon ${nf(z.office)} Word- und Excel-Dateien
    (${nf(z.office_mit_farbe)} mit einer Farbe, ${nf(z.office_ohne_farbe)} ohne) — ihre Farben sind genannt, aber nicht verglichen.
    Unter den PDF-Formularen zeigen ${nf(z.pdf_mit_linkfarbe)} farbige Internet- oder E-Mail-Adressen, ${nf(z.pdf_mit_feldfarbe)} farbige Formularfelder
    und ${nf(z.pdf_mit_kopfmarke)} eine kleine Farbmarke im Kopf der ersten Seite; keine davon zählt als Akzentfarbe.
    Von den ${nf(z.pdf_ohne_akzent)} PDF-Formularen ohne Akzentfarbe tragen ${nf(z.pdf_ohne_akzent_mit_bild)} auf der ersten Seite ein Bild, dessen Farben nicht gemessen sind;
    ${nf(z.pdf_ohne_akzent_farbe_unter_schwelle)} zeigen eine Farbe unter der Schwelle.</div>`;
  if(m.key==='bf_tags') return `<div class="gzus">${L}Von den ${nf(z.getaggt)} getaggten PDF-Formularen binden ${nf(z.ohne_formularfelder)} ihre Formularfelder nicht in den Strukturbaum ein,
    und ${nf(z.ohne_ueberschriften)} tragen dort keine Überschriften.</div>`;
  if(m.key==='tel_erklaerung'&&(z.dienststellen||[]).length) return `<div class="gzus">${L}${z.dienststellen.map(d=>`${listLink({d:d.slug},esc(d.name),'dlink lt')} ${nf(d.n)}`).join(' · ')}</div>`;
  if(m.key==='tel_format') return `<div class="gzus">${L}${nf(z.n_mehrfach)} von ${nf(z.n_nummern)} gedruckten Nummern stehen auf den Formularen in mehr als einer Schreibweise.
    ${gFolded('Schreibweisen anzeigen (9 steht für eine Ziffer)',`<div class="gvw">Alle gedruckten Nummern: ${gMuster(z.schreibweisen)}</div>${
      (z.nummern||[]).length?`<ul class="gfll">${z.nummern.map(x=>`<li><span class="mono">${esc(x.nummer)}</span>: ${(x.schreibweisen||[]).map(y=>`«${esc(y.w)}» auf ${pl(y.n,'Formular','Formularen')}`).join(' · ')}</li>`).join('')}</ul>`:''}`)}</div>`;
  if(m.key==='seitenzahlen') return `<div class="gzus">${L}${gMuster(z.muster)} <span class="small">(n steht für die Seite, N für die Zahl der Seiten)</span></div>`;
  return '';
}
function gBlock(m){
  const lists=Object.keys(m.formulare||{}).map(u=>{const ids=m.formulare[u]||[]; if(!ids.length) return '';
    // a value is shown beside each Formular — not where it would only repeat «nicht messbar»
    return gFolded(`${pl((m.urteile||{})[u]!=null?m.urteile[u]:ids.length,'Formular','Formulare')} anzeigen — ${esc(gUrteil(u,{m,gesamt:1}).label)}`,gFormList(ids,u==='nicht_messbar'||u==='nicht_gemessen'?null:m.key));}).join('');
  // the closed line: the practice, and the findings that are a difference, a gap or a notice
  const U=m.urteile||{}, zeigen=Object.keys(GL.urteil||{}).filter(u=>U[u]&&!['entspricht','vorhanden','uneinheitlich','nicht_messbar','nicht_gemessen','entfaellt','kein_hinweis'].includes(u));
  const kurz=m.praxis?`Praxis: <b>${gx(m.praxis.w)}</b> (${nf1(100*m.praxis.anteil)} %)`:gEntscheidOf(m.key)?gDecChip(m):`<span class="muted">${esc(m.frage)}</span>`;
  return `<details class="klapp gm" id="gm-${esc(m.key)}"><summary><span class="gmz"><b>${esc(m.label)}</b><span>${kurz}</span><span>${zeigen.map(u=>gChip(u,U[u],{m,gesamt:1})).join(' ')}</span></span></summary>
    <p class="gmq">${m.praxis||gEntscheidOf(m.key)?esc(m.frage)+' ':''}${gArt(m.art)}</p>${gPraxis(m)}
    <div class="gcols">${gDist(m.verteilung,m.n_gemessen,`Verteilung: <b class="sumtot">${nf(m.n_gemessen)}</b> ${esc(m.basis)}`,m.praxis?m.praxis.w:null)}${gUrteile(m)}</div>
    ${gZusatz(m)}${lists}
    <details class="gwie"><summary>Wie gemessen</summary><p>${gx(m.erklaerung)}</p></details></details>`;
}
// one Merkmal without a clear practice or rule: what is open, and the Formulare per value
function gEntscheid(e){
  const m=GM[e.key]||{};
  const per=(e.verteilung||[]).map(v=>`<div class="gvw"><b>${gx(v.w)}</b> · ${pl(v.n,'Formular','Formulare')}</div>${gFormList(v.formulare||[],e.key)}`).join('');
  return `<details class="klapp gm" id="ge-${esc(e.key)}"><summary><span class="gmz zwei"><b>${esc(e.label)}</b><span>${gDecChip(m)}</span></span></summary>
    <p class="gpr">${gx(e.was)}</p>${e.frage?`<p class="gzue"><b>Offen ist,</b> ${gx(e.frage)}.</p>`:''}
    ${gFolded('Formulare je Wert anzeigen',per)}<div class="gmlink">${goLink('gestaltung','m-'+e.key,`Zum Merkmal «${esc(gMerkmal(e.key))}» ›`,'inl')}</div></details>`;
}
// per Dienststelle (GEST.dienststellen), by Departement and A–Z inside: Abweichungen and Lücken apart, each adding up to the canton's (.sumbox, data-s)
function gDstTabelle(){
  const K=GEST.kennzahlen, B=GEST.bestand, A=(GEST.dienststellen||[]).filter(d=>d.n_formulare);
  const depOf=Object.fromEntries(DST.map(d=>[d.slug,(d.department||'(ohne Departement)').trim()]));
  const deps={}; A.forEach(d=>{const k=depOf[d.slug]||'(ohne Departement)'; (deps[k]=deps[k]||[]).push(d);});
  // a separator stays at the end of its line, never at the start of the next
  const topL=d=>(d.top||[]).map((t,i,a)=>`<span class="gtop">${goLink('gestaltung','m-'+t.key,esc(gMerkmal(t.key)),'dlink lt')}: ${esc(gNomen(t.u))} bei ${nf(t.n)}${i<a.length-1?' ·':''}</span>`);
  const dash='<span class="muted">—</span>', ml=t=>`<span class="gml" aria-hidden="true">${t}</span>`;
  const row=d=>{const T=topL(d), mess=d.act_je_formular!=null;
    return `<tr><td>${listLink({d:d.slug},esc(d.name))}${T.length?`<div class="nw small">Häufigste Abweichungen und Lücken: ${T.join(' ')}</div>`:''}</td>
    <td class="num">${ml('gemessen')}${nf(d.n_gemessen)} <span class="muted">von ${nf(d.n_formulare)}</span>${d.n_nicht_messbar?`<div class="small muted">${nf(d.n_nicht_messbar)} nicht messbar</div>`:''}</td>
    <td class="num">${ml('Abweichungen')}${mess?`<b class="sumn" data-s="ab">${nf(d.n.abweichungen)}</b>`:dash}</td>
    <td class="num">${ml('Lücken')}${mess?`<b class="sumn" data-s="lu">${nf(d.n.luecken)}</b>`:dash}</td>
    <td class="num">${ml('je Formular')}${mess?nf1(d.act_je_formular):dash}</td>
    <td class="num">${ml('Schriften')}${mess?nf(d.schriften):dash}</td><td class="num">${ml('Grundgrössen')}${mess?nf(d.groessen):dash}</td><td class="num">${ml('Akzentfarben')}${mess?nf(d.akzente):dash}</td>
    <td class="small wd">${T.length?T.map(x=>x.replace(/ ·<\/span>$/,'</span>')).join('<br>'):dash}</td></tr>`;};
  const rows=Object.keys(deps).sort(deptCmp).map(dep=>`<tr class="gdep"><td colspan="9"><b>${esc(dep)}</b> <span class="muted">· ${pl(deps[dep].length,'Dienststelle','Dienststellen')}</span></td></tr>`
    +deps[dep].slice().sort((a,b)=>a.name.localeCompare(b.name,'de')).map(row).join('')).join('');
  const ohne=B.dienststellen_ohne_formular||0;
  return `<div class="card tscroll sumbox"><table class="ft gdst"><thead><tr><th>Dienststelle</th><th class="num">Formulare gemessen</th>
      <th class="num" title="Abweichungen von der Praxis, gezählt je Formular und Merkmal">${SW('act')}Abweichungen von der Praxis</th>
      <th class="num" title="Lücken — ein geprüftes Merkmal fehlt, zum Beispiel ein Mindestmerkmal der Barrierefreiheit; gezählt je Formular und Merkmal">${SW('act')}Lücken</th>
      <th class="num" title="Abweichungen und Lücken je Formular, dessen Inhalt gemessen ist (ohne Dateien in einem alten Format)">je Formular</th>
      <th class="num" title="Verschiedene Schriften unter ihren gemessenen Formularen">Schriften</th>
      <th class="num" title="Verschiedene Grundgrössen der Schrift unter ihren gemessenen Formularen">Grund&shy;grössen</th>
      <th class="num" title="Verschiedene Akzentfarben unter ihren PDF-Formularen — «keine Akzentfarbe» zählt nicht">Akzent&shy;farben</th>
      <th class="wd">Häufigste Abweichungen und Lücken (Formulare)</th></tr></thead><tbody>
    <tr class="dgrp"><td>Ganzer Kanton</td><td class="num">${ml('gemessen')}${nf(B.gemessen)} <span class="muted">von ${nf(B.formulare)}</span></td><td class="num">${ml('Abweichungen')}<b class="sumtot" data-s="ab">${nf(K.abweichungen)}</b></td><td class="num">${ml('Lücken')}<b class="sumtot" data-s="lu">${nf(K.luecken)}</b></td><td></td><td></td><td></td><td></td><td class="wd"></td></tr>
    ${rows}</tbody></table></div>${ohne?`<p class="hint">${pl(ohne,'Dienststelle','Dienststellen')} ohne Formular in der Databank ${plw(ohne,'ist','sind')} nicht aufgeführt. «—»: keine Datei der Dienststelle ist gemessen — ihre Formulare sind eFormulare der Plattform oder in einem alten Format.</p>`:''}`;
}
// the keyboard follows a jump within a page: the heading of the target (or its summary) takes the
// focus without scrolling again — not away from a field the reader is typing in
function focusIn(t){
  const ae=document.activeElement; if(ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
  const h=t.tagName==='DETAILS'?t.querySelector(':scope>summary')
    :(t.querySelector(':scope>h2,:scope>.gmhd>h3,:scope>.cathd,:scope>.dvsub')||t);
  if(!h) return;
  if(h.tagName!=='SUMMARY'&&!h.hasAttribute('tabindex')){h.setAttribute('tabindex','-1'); h.setAttribute('data-jump','');}
  h.focus({preventScroll:true});
}
// a section named in the address: open it and every fold around it, bring it into view and give it
// the focus — after render() has put a new page at its top, hence the timeout
function gFocus(m,k){
  if(!k||comingBack()) return;
  setTimeout(()=>{const id=k.startsWith('m-')?'gm-'+k.slice(2):k.startsWith('e-')?'ge-'+k.slice(2):'gs-'+k;
    const t=document.getElementById(id); if(!t||!m.contains(t)) return;
    for(let p=t;p&&p!==m;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true;
    if(k==='grenzen') t.querySelectorAll('details').forEach(d=>{d.open=true;});
    t.scrollIntoView({behavior:MOTION}); focusIn(t); t.classList.add('flash'); setTimeout(()=>t.classList.remove('flash'),1600);},0);
}
// the buttons of the page: the rest of a list of Formulare, all values of a distribution
function gWire(root){
  root.querySelectorAll('button.gmorebtn[data-showmore]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.showmore, r=_gRest[id], ul=document.getElementById(id); if(!r||!ul) return;
    const had=document.activeElement===b, n0=ul.children.length;
    ul.insertAdjacentHTML('beforeend',r.ids.map(x=>gFormItem(x,r.k)).join(''));
    ul.setAttribute('data-shown',id); b.remove(); wireGo(ul);
    // the keyboard stays in the list: on the first Formular that was added
    if(had){const a=ul.children[n0]&&ul.children[n0].querySelector('a'); if(a) a.focus({preventScroll:true});}});
  root.querySelectorAll('button.gmorebtn[data-gx]').forEach(b=>b.onclick=()=>{
    const box=b.closest('.sumbox'), on=b.getAttribute('aria-expanded')!=='true';
    if(box) box.querySelectorAll('li[data-gx]').forEach(li=>{li.hidden=!on;});
    b.setAttribute('aria-expanded',String(on)); b.textContent=on?'weniger zeigen':b.dataset.label;});
}
function viewGestaltung(){
  const m=document.getElementById('main');
  if(!GEST){m.innerHTML=pageHead('Gestaltung im Vergleich','Dieser Stand enthält keine Messung der Gestaltung.')
    +`<div class="nores">${goLink('home','','Zum Start ›','inl')}</div>`; wireGo(m); return;}
  _gN=0; Object.keys(_gRest).forEach(k=>{delete _gRest[k];});
  const B=GEST.bestand, K=GEST.kennzahlen, MA=GL.messart||{};
  const sub=(state.sub&&state.sub!=='felder')?state.sub:null;
  const known=new Set([...GGRP.map(g=>g.key),'kanton','dienststellen','grenzen',
    ...Object.keys(GM).map(k=>'m-'+k),...(GEST.entscheide||[]).map(e=>'e-'+e.key)]);
  const bad=sub&&!known.has(sub); if(bad) state.sub='felder';
  // one door per group — each with ONE figure of the export (gruppen[].kennzahl) —, then the two other views
  const door=(key,q,f)=>`<a class="door" href="#gestaltung/all/${esc(key)}" data-go="gestaltung" data-sub="${esc(key)}"><span class="dq">${q}</span>${f?`<span class="dz"><b>${f[0]}</b> ${f[1]}</span>`:''}</a>`;
  const doors=GGRP.map(g=>door(g.key,esc(g.label),g.kennzahl?[nf(g.kennzahl.n),esc(g.kennzahl.text)]:null)).join('')
    +door('kanton','Ohne klare Praxis',[nf(K.dec),`${plw(K.dec,'Merkmal','Merkmale')}, bei denen die Formulare kein gemeinsames Muster zeigen oder eine Regel fehlt`])
    +door('dienststellen','Je Dienststelle',[nf(B.dienststellen_gemessen),`${plw(B.dienststellen_gemessen,'Dienststelle','Dienststellen')} gemessen`]);
  const sec=(id,title,body)=>`<section class="gstsec" id="gs-${esc(id)}"><h2>${title}</h2>${body}</section>`;
  // the first use of a term of the glossary explains itself (term())
  const frage=g=>g.key==='barrierefrei'?esc(g.frage).replace('Mindestmerkmale',term('mindestmerkmale','Mindestmerkmale')):esc(g.frage);
  const groups=GGRP.map(g=>sec(g.key,esc(g.label),`<p class="gfrage">${frage(g)}</p>${g.vorbehalt?`<p class="gvorb">${esc(g.vorbehalt)}</p>`:''}`
    +`<div class="card klist">${(GEST.merkmale||[]).filter(x=>x.gruppe===g.key).map(gBlock).join('')}</div>`)).join('');
  const ENT=GEST.entscheide||[];
  const kanton=sec('kanton','Ohne klare Praxis',`<p class="gfrage">Bei ${pl(K.dec,'Merkmal','Merkmalen')} zeigen die Formulare keine klare Praxis, oder es gibt keine Regel.</p>
    <p class="gvorb">${esc(GL.entscheide||'')}</p>`
    +(ENT.length?`<div class="card klist">${ENT.map(gEntscheid).join('')}</div>`:'<div class="nores">Kein Merkmal ohne klare Praxis.</div>'));
  const dst=sec('dienststellen','Je Dienststelle',`<p class="gfrage">Wie oft die Formulare einer Dienststelle von der Praxis abweichen, wie viele Lücken sie zeigen und wie viele verschiedene Schriften, Grössen und Farben sie verwenden.</p>
    <p class="gvorb">Die meisten Lücken sind Eigenschaften der Datei — Dokumenttitel, Feldbeschreibungen, eingebettete Schriften, Struktur-Tags, Dokumentsprache —, nicht das sichtbare Aussehen.</p>`+gDstTabelle());
  const arten=Object.keys(GL.art||{}).map(a=>`<li><b>${esc(lab(GL.art,a))}</b> — ${esc((GL.art_erklaerung||{})[a]||'')}</li>`).join('');
  const grenzen=sec('grenzen','Wie gemessen ist',`<p class="gfrage">Untersucht sind die veröffentlichten Dateien von ${nf(B.gemessen)} der ${nf(B.formulare)} Formulare (${Object.entries(B.messart||{}).map(([k,n])=>`${esc(lab(MA,k))} ${nf(n)}`).join(', ')}), zuletzt am ${fmtDate(GEST.stand)}. ${pl(B.ohne_datei,'eFormular hat','eFormulare haben')} keine eigene Datei. Ein Corporate-Design-Handbuch des Kantons liegt der Databank nicht vor.</p>`
    +gFolded('Was «Praxis», «Prüfpunkt» und «Hinweis» heissen',`<ul class="ggrenz">${arten}</ul>`)
    +gFolded(`${nf((GEST.grenzen||[]).length)} Grenzen — was die Messung nicht sieht und was ein Befund nicht heisst`,`<ul class="ggrenz">${(GEST.grenzen||[]).map(t=>`<li>${gx(t)}</li>`).join('')}</ul>`,sub==='grenzen'));
  m.innerHTML=pageHead('Gestaltung im Vergleich',
    `Wo ein Formular anders aussieht als die ${term('praxis','Praxis')} der übrigen — ein Unterschied, keine Aufforderung, das Formular zu ändern.`)
    +(bad?keinAbschnitt(sub):'')
    +`<section class="hsec"><h2>Worin unterscheiden sich die Formulare?</h2><div class="doors gdoors sieben">${doors}</div></section>
    ${groups}${kanton}${dst}${grenzen}`;
  // an opened Merkmal puts its address into the address bar
  m.querySelectorAll('details.klapp.gm>summary').forEach(x=>x.onclick=()=>{const d=x.parentElement; if(!d.open) setSub((d.id.startsWith('ge-')?'e-':'m-')+d.id.slice(3));});
  gWire(m); wireGo(m); gFocus(m,bad?null:sub);
}
