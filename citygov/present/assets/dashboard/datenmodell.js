// a permanent identifier, copyable: the text itself selects as a whole, the button copies it
function copyText(t,btn){
  const done=()=>{const l=document.getElementById('tiplive'); if(l) l.textContent='Kennung kopiert: '+t;
    if(btn){btn.textContent='kopiert'; setTimeout(()=>{btn.textContent='kopieren';},1400);}};
  // the fallback: execCommand answers false (or throws) when nothing was copied — then the identifier
  // stays selected in its own text for copying by hand, and the live region says so
  const fb=()=>{const ta=document.createElement('textarea'); ta.value=t; ta.setAttribute('readonly',''); ta.className='vh';
    document.body.appendChild(ta); ta.select(); let ok=false; try{ok=document.execCommand('copy');}catch(e){ok=false;} ta.remove();
    if(ok){done(); return;}
    const l=document.getElementById('tiplive'); if(l) l.textContent='Kennung nicht kopiert — sie ist markiert und lässt sich von Hand kopieren: '+t;
    const c=btn&&btn.parentElement&&btn.parentElement.querySelector('code.kennc');
    if(c){const r=document.createRange(); r.selectNodeContents(c); const sl=window.getSelection(); sl.removeAllRanges(); sl.addRange(r);}};
  try{if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done,fb); else fb();}catch(e){fb();}
}
// the label of a table cell on a phone, where the table stacks (.dmstack): hidden on a wider screen
const ML=t=>`<span class="dml" aria-hidden="true">${t}</span>`;
const kennTag=(k,was)=>k?`<span class="kenn"><span class="kennl">${esc(was||'Kennung')}</span> <code class="kennc">${esc(k)}</code> <button type="button" class="copybtn" data-copy="${esc(k)}" title="Die Kennung ${esc(k)} in die Zwischenablage kopieren">kopieren</button></span>`:'';
// a section of the two pages, its address #<page>/all/<key>
const dmSec=(pre,id,title,body)=>`<section class="gstsec" id="${pre}-${esc(id)}"><h2>${title}</h2>${body}</section>`;
// a section, a law or a concept named in the address: open it, bring it into view, focus it
function dmFocus(m,id,open){
  if(!id||comingBack()) return;
  setTimeout(()=>{const t=document.getElementById(id); if(!t||!m.contains(t)) return;
    for(let p=t;p&&p!==m;p=p.parentElement) if(p.tagName==='DETAILS') p.open=true;
    (open||[]).forEach(x=>{const d=document.getElementById(x); if(d&&d.tagName==='DETAILS') d.open=true;});
    t.scrollIntoView({behavior:MOTION}); focusIn(t); t.classList.add('flash'); setTimeout(()=>t.classList.remove('flash'),1600);},0);
}
// the data points of a Formular, each with its label («Personalien › Name») and its Datenfeld
function unitsOf(fm){
  const out=[];
  (fm.data_fields||[]).forEach(d=>{const subs=(d.subfields||[]).filter(s=>s&&typeof s==='object');
    (subs.length?subs:[d]).forEach(u=>out.push({d,u,name:subs.length?d.name+' › '+u.name:d.name}));});
  return out;
}

// ---------- Datenmodell (#datenmodell): whose Angabe, one element, identifiers, exports ----------
// Four sections, each with its address: #datenmodell/all/parteien · konzepte · kennungen · exporte; a
// role is r-<code>, a concept k-<code>. The laws and what a change of a law concerns are on «Gesetze
// und Artikel» (#recht); the old addresses lead there (UMLEITUNG).
const DM_SEC=[['parteien','Wessen Angabe ist es?'],['konzepte','Eine Angabe — ein Element'],['kennungen','Dauerhafte Kennungen'],['exporte','Daten für andere Systeme']];
// what an export holds, in one line
const EXPORT_WAS={'data_export.json':'alles, was dieses Dashboard zeigt','citygov_llm.json':'alle Formulare mit Angaben, Verfahren und Regeln, für automatisierte Abläufe',
  'citygov_datafields.jsonl':'eine Zeile je Datenfeld','citygov_datarules.jsonl':'eine Zeile je Regel zum Umgang mit Daten',
  'citygov_ech_schemas.json':'je Formular eine Austauschstruktur nach eCH','citygov_prefill.json':'je Formular die Angaben, die sich vorbefüllen liessen',
  'citygov_verzeichnis.json':'je Formular die Angaben des Verzeichnisses'};
function viewDatenmodell(){
  const m=document.getElementById('main');
  if(!PAR&&!KONZ&&!DM.kennungen){m.innerHTML=pageHead('Datenmodell','Dieser Stand enthält weder Rollen noch Konzepte noch Kennungen.')
    +`<div class="nores">${goLink('home','','Zum Start ›','inl')}</div>`; wireGo(m); return;}
  _dmN=0; Object.keys(_dmRest).forEach(k=>{delete _dmRest[k];});
  const sub=(state.sub&&state.sub!=='felder')?state.sub:null;
  const selK=sub&&/^k-/.test(sub)?((KONZ&&KONZ.konzepte)||[]).find(k=>k.code===sub.slice(2))||null:null;
  const selR=sub&&/^r-/.test(sub)&&PAR&&ROLLE[sub.slice(2)]?sub.slice(2):null;
  const bad=sub&&!DM_SEC.some(x=>x[0]===sub)&&!selK&&!selR; if(bad) state.sub='felder';
  const DP=DM.parteien||null, KN=DM.kennungen||null;
  const sec=(id,b)=>dmSec('dm',id,esc(DM_SEC.find(x=>x[0]===id)[1]),b);
  const zahl=(n,w,s)=>`<span class="rstat">${w} <b>${n}</b>${s?` <span class="muted">${s}</span>`:''}</span>`;

  // ---- (1) parties and roles: the table of the roles, the rest folded
  let sP='';
  if(PAR){
    const Z=PAR.zahlen, R=(DP&&DP.rollen)||{}, MT=(DP&&DP.methode)||null, von=c=>R[c]||{parteien:0,formulare:0,punkte:0}, OBEN=8;
    const rollen=PAR.rollen.slice().sort((a,b)=>von(b.code).punkte-von(a.code).punkte||a.label.localeCompare(b.label,'de'));
    const row=r=>{const x=von(r.code);
      return `<tr id="dr-${esc(r.code)}"><td><b>${esc(r.label)}</b> <span class="small muted">· ${esc(entRolle(r.entitaet))}</span><div class="small muted">${esc(r.erklaerung)}</div></td>
        <td class="num">${ML('Angaben')}<b class="sumn" data-s="pu">${nf(x.punkte)}</b></td><td class="num">${ML('Parteien')}<span class="sumn" data-s="pa">${nf(x.parteien)}</span></td><td class="num">${ML('Formulare')}${nf(x.formulare)}</td></tr>`;};
    const tab=(L,kopf)=>`<div class="tscroll"><table class="ft dmrol dmstack"><thead><tr><th>Rolle</th><th class="num">Angaben</th><th class="num">Parteien</th><th class="num">Formulare</th></tr></thead><tbody>${kopf||''}${L.map(row).join('')}</tbody></table></div>`;
    const alle=`<tr class="dgrp"><td>Alle ${nf(rollen.length)} Rollen</td><td class="num">${ML('Angaben')}<b class="sumtot" data-s="pu">${nf(Z.zugeordnet)}</b></td><td class="num">${ML('Parteien')}<b class="sumtot" data-s="pa">${nf(DP?DP.n_parteien:0)}</b></td><td class="num">${ML('Formulare')}${nf(Z.formulare_mit_partei)}</td></tr>`;
    const rest=rollen.slice(OBEN), nForms=MT?MT.formulare:DATA.forms.length, vert=(DP&&DP.verteilung)||[];
    const verteil=vert.length?gFolded('Wie viele Parteien ein Formular hat',`<div class="card gm"><div class="sumbox"><div class="gcap"><b class="sumtot">${nf(nForms)}</b> Formulare</div><ul class="gdist dmdist">${vert.map(v=>
      `<li><span class="gdl">${esc(v.label)}</span><span class="gdb" aria-hidden="true"><i style="width:${nForms?(100*v.formulare/nForms).toFixed(1):0}%"></i></span><b class="gdn sumn">${nf(v.formulare)}</b></li>`).join('')}</ul></div></div>`):'';
    // the reasons of «unklar»: the codes of the rules, and the reasons written per Angabe in the judgement
    const GR=Z.grund||{}, gk=Object.keys(GR).sort((a,b)=>(a==='urteil')-(b==='urteil')||GR[b]-GR[a]);
    const unklar=gFolded(`Warum ${nf(Z.unklar)} Angaben «unklar» sind`,`<div class="card gm sumbox"><div class="gcap"><b class="sumtot">${nf(Z.unklar)}</b> Angaben, jede mit einem Grund</div><ul class="tleg dmgr">${gk.map(k=>
      `<li><b class="sumn">${nf(GR[k])}</b><span>${k==='urteil'?'Der Text des Formulars sagt es nicht; der Grund steht bei jeder Angabe auf der Seite des Formulars, im Abschnitt «Parteien»':esc(lab(PAR.gruende,k))}</span></li>`).join('')}</ul></div>`);
    // how the assignment was made and checked: hints, the text of the Formular, second review, sample
    let wie='';
    if(MT){const SP=MT.stichprobe, G=(SP&&SP.damals_gesamt)||null;
      wie=gFolded('Wie die Zuordnung entstand und geprüft ist',`<div class="card gm"><ol class="dmwie">
        <li><b>Aus dem Text der Formulare</b> sind ${nf(MT.punkte_urteil.zugeordnet)} Angaben zugeordnet, auf ${pl(MT.formulare_beurteilt,'Formular','Formularen')}. Jede Zuordnung trägt ein Zitat, das im Formular stehen muss.</li>
        <li><b>Aus eindeutigen Hinweisen</b> — einem Rollenwort in der Bezeichnung oder im Abschnitt — sind ${nf(MT.punkte_regel.zugeordnet)} Angaben zugeordnet.</li>
        <li><b>Zweitprüfung:</b> Jedes gelesene Formular ist ein zweites Mal geprüft; bei ${nf(MT.zweitpruefung.geaendert)} Formularen änderte das etwas.</li>
        ${G?`<li><b>Stichprobe vom ${fmtDate(SP.stand)}:</b> Von ${nf(SP.n)} zufällig gezogenen Angaben waren ${nf(G.richtig)} von ${nf(G.zugeordnet)} Zuordnungen richtig${G.falsch?`, ${nf(G.falsch)} falsch (seither korrigiert)`:''}; von ${nf(G.unklar)} «unklaren» blieben ${nf(G.offen)} zu Recht offen, ${nf(G.grenzfall)} ${plw(G.grenzfall,'war ein Grenzfall','waren Grenzfälle')}, ${nf(G.klaerbar)} ${plw(G.klaerbar,'liess','liessen')} sich aus dem Text klären.</li>`:''}</ol></div>`);}
    sP=sec('parteien',`<p class="gfrage">Jede Angabe gehört jemandem: der Person, die das Formular einreicht, ihrer Familie, einer Vertretung, einem Arbeitgeber — oder einer Sache wie einem Grundstück. Die Databank nennt sie die Partei.</p>
      <div class="regstats">${zahl(nf(Z.zugeordnet),'zugeordnet',`von ${nf(Z.punkte)} Angaben (${pctTxt(Z.zugeordnet,Z.punkte)})`)}${zahl(nf(Z.unklar),'unklar')}${zahl(nf(DP?DP.n_parteien:0),'Parteien',`auf ${pl(Z.formulare_mit_partei,'Formular','Formularen')}`)}</div>
      <p class="gvorb">${stBadge('dec','Vorschlag der Databank','Die Rollen sind aus den Wörtern der Formulare gebildet; der Kanton bestätigt die Liste.')} Die Liste der Rollen bestätigt der Kanton. Nur Angaben der einreichenden Person liessen sich aus einem Register vorbefüllen: ${goLink('onceonly','','Was Register schon wissen ›','inl')}</p>
      <div class="card sumbox">${tab(rollen.slice(0,OBEN),alle)}${rest.length?gFolded(`Weitere ${nf(rest.length)} Rollen`,tab(rest),!!selR&&rest.some(r=>r.code===selR)):''}</div>${verteil}${unklar}${wie}`);
  }

  // ---- (2) concepts: one element per Angabe and role
  let sK='';
  if(KONZ){
    const L=KONZ.labels||{}, S=KONZ.summen, MIN=nf((KONZ.regel||{}).mindestens||10), ton=k=>(KONZ.ton||{})[k]||'dec', el=e=>`${esc(e.standard)}·${esc(e.element)}`;
    const zelle=(k,z)=>{
      const st=z.status==='vorschlag'
        ?stBadge(ton('vorschlag'),`Vorschlag: ${el(z.vorschlag)} (${nf(z.vorschlag.anteil)} %)`,`${nf(z.vorschlag.n)} von ${nf(z.n)} Angaben (${nf(z.vorschlag.anteil)} %) nutzen dieses Element; der Kanton bestätigt den Vorschlag`)
        :stBadge(ton('kanton'),esc(lab(L.status,'kanton')),(z.grund==='zu_wenige'?`weniger als ${MIN} Angaben`:'kein Element erreicht zwei Drittel der Angaben')+((z.elemente||[]).length===1?' — alle nutzen dasselbe Element, für einen Vorschlag sind es zu wenige':'')+'; der Kanton legt das Element fest');
      const els=(z.elemente||[]).map(e=>`<span class="nowrap">${el(e)} ${nf(e.n)}</span>`).join(' · ');
      // each Formular opens with its fields filtered to «anderes Element als die meisten Formulare»
      const ab=(z.abweichend||[]).length?gFolded(`${pl(z.n_abweichend,'Angabe','Angaben')} in ${pl(z.n_abweichend_formulare,'Formular','Formularen')} mit einem anderen Element`,
        dmFormList(z.abweichend.map(a=>({id:a.form_id,extra:esc(a.element.replace(':','·'))+(a.n>1?' ('+nf(a.n)+')':'')})),'nur-konzept'),false):'';
      return `<tr><td><b>${esc(rolleLabel(z.rolle))}</b><div class="small muted">${esc(entLabel(z.entitaet))}</div></td><td class="num">${ML('Angaben')}${nf(z.n)}<div class="small muted">${pl(z.n_formulare,'Formular','Formulare')}</div></td>
        <td class="dmw">${st}<div class="small">${els}</div>${ab}</td></tr>`;};
    const kCard=k=>{
      const ctx=e=>e.context?` <span class="small muted">in ${esc(e.context)}</span>`:'';
      const mem=(k.mitglieder||[]).map(e=>`<li><span class="mono">${el(e)}</span>${ctx(e)} — ${pl(e.n,'Angabe','Angaben')}${e.n_zuordnung_falsch?` (${nf(e.n_zuordnung_falsch)} falsch zugeordnet, nicht gezählt)`:''}</li>`).join('');
      const aus=(k.ausserhalb||[]).map(e=>`<li><span class="mono">${el(e)}</span>${ctx(e)} — ${esc(e.grund||'')}</li>`).join('');
      const nab=k.n_abweichend||0, zell=k.zellen||[], gross=zell.filter(z=>z.grund!=='zu_wenige'), klein=zell.filter(z=>z.grund==='zu_wenige');
      const tb=L2=>`<div class="tscroll"><table class="ft dmz dmstack"><thead><tr><th>Rolle</th><th class="num">Angaben</th><th>Element</th></tr></thead><tbody>${L2.map(z=>zelle(k,z)).join('')}</tbody></table></div>`;
      const ohne=[(k.ohne_rolle||{}).n&&`${pl(k.ohne_rolle.n,'Angabe','Angaben')} ohne geklärte Partei`,(k.andere_entitaet||{}).n&&`${pl(k.andere_entitaet.n,'Angabe','Angaben')} einer Partei anderer Art`].filter(Boolean);
      return `<details class="klapp dmk" id="dk-${esc(k.code)}"${selK&&selK.code===k.code?' open':''}><summary><span class="dmkn">${esc(k.label)}</span>
        <span class="dmks"><b class="sumn" data-s="kp">${nf(k.n_punkte)}</b> ${plw(k.n_punkte,'Angabe','Angaben')} in ${pl(k.n_formulare,'Formular','Formularen')}${nab?` · <b class="sumn" data-s="ka">${nf(nab)}</b> mit einem anderen Element als dem Vorschlag`:''}</span></summary>
        <p class="gmq">${esc(k.erklaerung||'')}</p>
        ${gross.length?tb(gross):''}${klein.length?gFolded(`${pl(klein.length,'Rolle','Rollen')} mit weniger als ${MIN} Angaben — ohne Vorschlag`,tb(klein)):''}
        ${ohne.length?`<p class="small muted">Nicht in der Tabelle: ${ohne.join(', ')}.</p>`:''}
        ${gFolded(`Die ${pl((k.mitglieder||[]).length,'Element','Elemente')} dieses Konzepts und warum sie zusammengehören`,`<p class="small">${esc(k.grund||'')}</p><ul class="dmlist small">${mem}</ul>${aus?`<p class="small"><b>Ähnlich, aber eine andere Angabe — nicht gezählt:</b></p><ul class="dmlist small">${aus}</ul>`:''}`)}</details>`;};
    const grp={}; (KONZ.konzepte||[]).forEach(k=>{(grp[k.gruppe]=grp[k.gruppe]||[]).push(k);});
    const parts=[[S.n_punkte_vorschlag,'nutzen das vorgeschlagene Element'],[S.n_abweichend,'nutzen ein anderes Element als den Vorschlag'],
      [S.n_punkte_in_kanton_zellen,`sind ohne Vorschlag: kein Element erreicht zwei Drittel, oder es sind weniger als ${MIN} Angaben`],[S.n_ohne_rolle,'sind keiner Partei zugeordnet'],[S.n_andere_entitaet,'gehören einer Partei anderer Art (Person, Organisation, Sache)']].filter(p=>p[0]);
    // the example: the standards of the concept «Vorname», as its members name them (most Angaben first)
    const v=(KONZ.konzepte||[]).find(k=>k.code==='vorname'), st=[]; ((v&&v.mitglieder)||[]).slice().sort((a,b)=>b.n-a.n).forEach(e=>{if(!st.includes(e.standard)) st.push(e.standard);});
    sK=sec('konzepte',`<p class="gfrage">Mehrere eCH-Standards kennen dieselbe Angabe${st.length>1?` — der Vorname steht in ${st.slice(0,3).join(', ').replace(/, ([^,]*)$/,' und $1')}`:''}. ${pl(S.n_konzepte,'Konzept fasst','Konzepte fassen')} solche Elemente zusammen und ${plw(S.n_konzepte,'zeigt','zeigen')}, welches die Formulare nutzen.</p>
      <p class="gvorb">${stBadge(ton('vorschlag'),esc(lab(L.status,'vorschlag')),'Die Praxis der Formulare; der Kanton bestätigt den Vorschlag')} ist das Element, das für eine Rolle mindestens zwei Drittel von mindestens ${MIN} Angaben nutzen. Der Kanton bestätigt es; wo es keinen Vorschlag gibt, legt er das Element fest. Das zählt nicht zu den offenen Punkten.</p>
      <div class="sumbox"><div class="card gm sumbox"><div class="gcap"><b class="sumtot">${nf(S.n_punkte)}</b> Angaben in ${pl(S.n_formulare,'Formular','Formularen')} gehören zu einem Konzept; davon</div>
        <ul class="tleg dmgr">${parts.map(p=>`<li><b class="sumn">${nf(p[0])}</b><span>${p[1]}</span></li>`).join('')}</ul></div>
      <span class="vh"><b class="sumtot" data-s="kp">${nf(S.n_punkte)}</b> <b class="sumtot" data-s="ka">${nf(S.n_abweichend)}</b></span>
      ${Object.keys(grp).map(g=>`<div class="gfgrp">${esc(g)}</div><div class="card klist">${grp[g].map(kCard).join('')}</div>`).join('')}</div>`);
  }

  // ---- (3) permanent identifiers: the scheme, one example, how many there are
  let sI='';
  if(KN){
    const ART=Object.assign({},DML.kennung_art||{},{regel:'Regel zum Umgang mit Daten'}), A=KN.aktiv||{}, arten=['service','formular','feld','teilfeld','angabe','gesetz','artikel','regel'];
    // one Formular as the example: the first with a Teilfeld that carries an Angabe and a cited article
    let ex=null;
    for(const f of DATA.forms){for(const d of (f.data_fields||[])){
      const s=(d.subfields||[]).find(x=>x&&x.kennung&&x.angabe_kennung), lb=(d.legal_basis||[]).find(b=>b.artikel_kennung&&W_LAW[b.law_id]);
      if(s&&lb&&d.kennung&&f.kennung){ex={f,d,s,lb}; break;}} if(ex) break;}
    const zeile=(art,k,was)=>`<tr><td><b>${esc(lab(ART,art))}</b></td><td class="num">${ML('Anzahl')}<b class="sumn">${nf(A[art]||0)}</b></td><td class="small dmw">${k?`<code class="kennc">${esc(k)}</code><div class="muted">${was||''}</div>`:''}</td></tr>`;
    const E=ex?{service:[(svcById[ex.f.service_id]||{}).kennung,svcById[ex.f.service_id]?svcLink(ex.f.service_id,esc(svcById[ex.f.service_id].name)):''],formular:[ex.f.kennung,formLink(ex.f.service_id,ex.f.id,esc(ex.f.title))],
      feld:[ex.d.kennung,esc(ex.d.name)],teilfeld:[ex.s.kennung,esc(ex.d.name+' › '+ex.s.name)],angabe:[ex.s.angabe_kennung,ex.s.ech?esc(ex.s.ech.standard+' '+ex.s.ech.element):''],
      gesetz:[W_LAW[ex.lb.law_id].kennung,lawLink(ex.lb.law_id,null,esc(lawName(W_LAW[ex.lb.law_id])))],artikel:[ex.lb.artikel_kennung,esc(artLabel(ex.lb.article_no)+' '+(ex.lb.law_short||''))],
      regel:(DATA.datenhandhabung||[])[0]?[DATA.datenhandhabung[0].kennung,esc(DATA.datenhandhabung[0].summary)]:[]}:{};
    const nicht=(KENN&&KENN.nicht_aktiv)||[];
    sI=sec('kennungen',`<p class="gfrage">Jeder Eintrag hat einen dauerhaften Namen, auf den andere Systeme verweisen können. Er bezeichnet immer denselben Eintrag und wird nie neu vergeben.${KENN&&KENN.basis_uri?` Die Webadresse dazu beginnt mit <code>${esc(KENN.basis_uri)}</code>.`:' Eine Webadresse dafür ist noch nicht festgelegt.'}</p>
      <div class="card sumbox"><div class="tscroll"><table class="ft dmkex dmstack"><thead><tr><th>Eintrag</th><th class="num">Kennungen</th><th>Beispiel</th></tr></thead><tbody>
        <tr class="dgrp"><td>Alle</td><td class="num">${ML('Anzahl')}<b class="sumtot">${nf(KN.n_aktiv)}</b></td><td class="small dmw">ein Formular und was dazugehört</td></tr>
        ${arten.map(a=>zeile(a,...(E[a]||[]))).join('')}</tbody></table></div></div>
      ${nicht.length?gFolded(`${pl(nicht.length,'Kennung','Kennungen')} von Einträgen, die es nicht mehr gibt`,`<ul class="dmlist small">${nicht.map(x=>`<li><code class="kennc">${esc(x.kennung)}</code> — ${esc(lab(DML.kennung_status,x.status))} seit ${fmtDate(x.bis)}${x.abgeloest_durch?` · Nachfolger <code class="kennc">${esc(x.abgeloest_durch)}</code>`:''}${x.grund&&x.status==='abgeloest'?` · ${esc(x.grund)}`:''}</li>`).join('')}</ul>`):''}`);
  }

  // ---- (4) the exports other systems read: version and structure of each file
  const V=VERTRAG.exporte||{}, vk=Object.keys(V).sort((a,b)=>(a!=='data_export.json')-(b!=='data_export.json')||a.localeCompare(b));
  const sE=vk.length?sec('exporte',`<p class="gfrage">Der ganze Inhalt der Databank liegt auch als Datei vor, für Programme. Jede Datei trägt eine Version und eine Beschreibung ihres Aufbaus (JSON Schema); jede Änderung daran steht in exportvertrag.json.</p>
    <div class="card"><div class="tscroll"><table class="ft dmvt dmstack"><thead><tr><th>Datei</th><th>Was darin steht</th><th>Version</th><th>seit</th><th>Aufbau</th></tr></thead><tbody>${vk.map(n=>`<tr><td><code>${esc(n)}</code></td><td class="small dmw">${esc(EXPORT_WAS[n]||'')}</td><td>${ML('Version')}<b>${esc(V[n].version)}</b></td><td>${ML('seit')}${fmtDate(V[n].seit)}</td><td class="dmw small"><code>${esc(V[n].schema||'—')}</code></td></tr>`).join('')}</tbody></table></div>
    ${VERTRAG.regeln?gFolded('Wann sich welche Stelle der Version ändert',`<ul class="dmlist small">${Object.entries(VERTRAG.regeln).map(([k,t])=>`<li><b>${esc(k)}</b>: ${esc(t)}</li>`).join('')}</ul>`):''}</div>`):'';

  const da={parteien:sP,konzepte:sK,kennungen:sI,exporte:sE};
  m.innerHTML=pageHead('Datenmodell','Wem eine Angabe gehört, welches eCH-Element für sie steht und wie andere Systeme auf die Databank verweisen.')
    +(bad?keinAbschnitt(sub):'')+inhalt('datenmodell',DM_SEC.filter(([k])=>da[k]))+sP+sK+sI+sE;
  // an opened concept puts its address into the address bar
  m.querySelectorAll('details.dmk>summary').forEach(s=>s.onclick=()=>{const d=s.parentElement; if(!d.open) setSub('k-'+d.id.slice(3));});
  dmWire(m); wireGo(m);
  if(!bad&&sub) dmFocus(m,selK?'dk-'+selK.code:selR?'dr-'+selR:'dm-'+sub);
}
