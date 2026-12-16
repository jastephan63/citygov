// ---------- Abgleich mit DVSH, SHEP und Live-Portal (#abgleich) ----------
// Four questions, in this order: what is missing here, what is here in addition, what changed, what
// is to be corrected on services.sh.ch — then the full lists behind the numbers, folded. A finding
// stands in the explanation of its badge, never as running text; how a file is recognised and what
// counts as a Service is said on «Methode und Quellen». Every number leads to its list by an address:
// #abgleich/all/<section> · g-<source> · live-<state> · onl-<state> · dok-<state>.
function viewAbgleich(){
  const m=document.getElementById('main');
  const sub=state.sub&&state.sub!=='felder'?state.sub:null;
  const D=QA.dokumente||{}, Q=QA.quellen||{}, A=QA.dvsh_abgleich||null, MK=QA.marken||null, O=(QP||{}).online||null;
  const zu=(key,txt,cls)=>goLink('abgleich',key,txt,cls||'dlink');
  const sec=(id,titel,body)=>`<section class="gstsec" id="${id}"><h2>${titel}</h2>${body}</section>`;
  // one folded list: the badge or name, how many, and the table behind it
  const liste=(id,kopf,body)=>`<details class="klapp" id="${id}"><summary>${kopf}</summary>${body}</details>`;
  // a table; one of text columns only stacks on a phone (.stapel)
  const tab=(head,rows)=>`<div class="tscroll"><table class="ft fit${head.some(h=>h[1])?'':' stapel'}"><thead><tr>${head.map(h=>`<th${h[1]?' class="num"':''}>${h[0]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const svcName=(id,sonst)=>id!=null&&svcById[id]?svcLink(id,esc(svcById[id].name)):esc(sonst||'');
  const liveSeite=url=>extLink(url,'Live-Seite');
  const byTitle=f=>(a,b)=>String(f(a)||'').localeCompare(String(f(b)||''),'de');

  // ---- (1) is anything missing here? — every source with its entries and those without a place
  const ungeprueft=['offen','nicht_lesbar','ungeprueft'].reduce((n,k)=>n+(D[k]||0),0), G=(O&&O.gegenstueck)||{};
  const ohnePapier=(G.keins||0)+(G.pdf_kandidat||0);
  const QF=[['DVSH','Einträge im Dienstleistungsmodell',QA.dvsh_services||0,QA.dvsh_ohne_service||0],
    ['SHEP','Seiten',QA.shep_seiten||0,QA.shep_ohne_service||0],
    QP&&['Portal','Seiten',QP.seiten||0,(QP.seiten||0)-(QP.zugeordnet||0)]].filter(Boolean);
  const nFehlt=QF.reduce((n,q)=>n+q[3],0)+ungeprueft;
  // the DVSH entries against the Services in the DVSH (the marks below): a Service modelled more than
  // once (services[].dvsh_n) accounts for the difference — said only where the two figures meet exactly
  const dvMehr=SVCS.filter(s=>s.dvsh_n>1), nDvS=MK?(MK.services.dvsh_live||0)+(MK.services.nur_dvsh||0):0;
  const dvSatz=dvMehr.length&&nDvS&&nDvS+dvMehr.reduce((n,s)=>n+s.dvsh_n-1,0)===QA.dvsh_services
    ?`Die ${nf(QA.dvsh_services)} Einträge des DVSH gehören zu ${nf(nDvS)} Services: ${pl(dvMehr.length,'Service hat','Services haben')} dort mehrere Einträge.`:'';
  const fehlt=sec('fehlt','Fehlt hier etwas?',`<div class="card">${tab([['Was die Quellen führen'],['Anzahl',1],['ohne Gegenstück hier',1]],
    QF.map(([q,was,n,ohne])=>`<tr><td>${qBadge(q)} ${was}</td><td class="num">${nf(n)}</td><td class="num"><b>${nf(ohne)}</b></td></tr>`).join('')
    +`<tr><td>${zu('dokumente','Dateien aus allen drei')}</td><td class="num">${nf(QA.n_dokumente||0)}</td><td class="num"><b>${nf(ungeprueft)}</b></td></tr>`
    +(O?`<tr><td>${zu('online','Online-Formulare hinter «Online erledigen»')}</td><td class="num">${nf(O.formulare)}</td><td class="num">${ohnePapier?zu(G.pdf_kandidat?'onl-pdf_kandidat':'onl-keins',`<b>${nf(ohnePapier)}</b>`):'<b>0</b>'}</td></tr>`:''))}</div>
    ${dvSatz?`<p class="hint">${dvSatz}</p>`:''}
    ${ohnePapier?`<p class="hint">Von ${pl(ohnePapier,'Online-Formular','Online-Formularen')} gibt es keine Papierfassung; festgehalten sind Name, Schritte und die Felder, die ohne Eingabe sichtbar sind.</p>`:''}`);

  // ---- (2) what only the databank holds: the marks, why DVSH lacks it, whether it stands here rightly
  const nOhne=t=>MK?(MK[t].nur_live||0)+(MK[t].keins||0):0;
  const X=t=>(A&&A[t])||{}, ohneU=t=>((A&&A.ohne_urteil)||{})[t]||0;
  const zahl=n=>n?nf(n):'<span class="muted">—</span>';
  const gruende=[...new Set([...Object.keys(X('service').grund||{}),...Object.keys(X('formular').grund||{})])]
    .sort((a,b)=>((X('service').grund||{})[b]||0)+((X('formular').grund||{})[b]||0)-((X('service').grund||{})[a]||0)-((X('formular').grund||{})[a]||0));
  const zwei=(kopf,rows,sum)=>tab([[kopf],['Services',1],['Formulare',1]],rows+(sum||''));
  const fehlerZeile=(e,formular)=>{const f=formular?formById[e.id]:null, x=formular?f:svcById[e.id];
    const tip=leserText(e.befund)+(e.vorschlag&&e.vorschlag!=='behalten'?'\nVorschlag: '+lab(DVSH_VORSCHLAG,e.vorschlag):'');
    return `<li>${x?(formular?formLink(f.service_id,f.id,esc(f.title)):svcLink(e.id,esc(x.name))):esc(e.titel||'')} ${stBadge(tonOf('dvsh_korrekt',e.korrekt),esc(lab(DVSH_KORREKT,e.korrekt)),tip)}</li>`;};
  const FE=[...(X('service').fehler||[]).map(e=>fehlerZeile(e,false)),...(X('formular').fehler||[]).map(e=>fehlerZeile(e,true))];
  const E=QA.einordnung;
  const mehr=sec('mehr','Was nur die Databank führt',`${MK?`<div class="card">${tab([['In der Databank'],...['dvsh_live','nur_dvsh','nur_live','keins'].map(k=>[esc(lab(MARKE_KOMBI,k)),1])],
      [['services','Services'],['formulare','Formulare']].map(([t,n])=>`<tr><td><b>${n}</b></td>${['dvsh_live','nur_dvsh','nur_live','keins'].map(k=>`<td class="num">${nf(MK[t][k]||0)}</td>`).join('')}</tr>`).join(''))}</div>
    <p class="hint">Nicht im DVSH: ${listLink({w:'nicht-dvsh'},`${pl(nOhne('services'),'Service','Services')} ›`,'inl')} · ${listLink({w:'datei-nicht-dvsh'},`${pl(nOhne('formulare'),'Formular','Formulare')} ›`,'inl')}</p>`:''}
    ${A?`<div class="paar"><div class="card">${zwei('Warum nicht im DVSH',gruende.map(g=>`<tr><td>${esc(grundLab(g,!(X('service').grund||{})[g]))}</td><td class="num">${zahl((X('service').grund||{})[g])}</td><td class="num">${zahl((X('formular').grund||{})[g])}</td></tr>`).join(''),
      ohneU('service')+ohneU('formular')?`<tr><td>noch nicht beurteilt</td><td class="num">${zahl(ohneU('service'))}</td><td class="num">${zahl(ohneU('formular'))}</td></tr>`:'')}</div>
    <div class="card">${zwei('Steht es zu Recht hier?',['ja','teilweise','nein','unklar'].map(k=>`<tr><td>${stBadge(tonOf('dvsh_korrekt',k),esc(lab(DVSH_KORREKT,k)),'')}</td><td class="num">${zahl((X('service').korrekt||{})[k])}</td><td class="num">${zahl((X('formular').korrekt||{})[k])}</td></tr>`).join('')
      +((X('service').umgesetzt||0)+(X('formular').umgesetzt||0)?`<tr><td>${stBadge('ok','korrigiert','Der Vorschlag der Prüfung ist umgesetzt.')}</td><td class="num">${zahl(X('service').umgesetzt)}</td><td class="num">${zahl(X('formular').umgesetzt)}</td></tr>`:'')
      +(ohneU('service')+ohneU('formular')?`<tr><td><span class="muted">noch nicht beurteilt</span></td><td class="num">${zahl(ohneU('service'))}</td><td class="num">${zahl(ohneU('formular'))}</td></tr>`:''))}
      ${FE.length?gFolded(`Die ${nf(FE.length)}, die nicht oder nur teilweise richtig sind — die Databank korrigiert sie`,`<ul class="small">${FE.join('')}</ul>`):''}</div></div>`
      :'<div class="nores">Warum ein Eintrag nicht im DVSH steht, ist noch nicht geprüft.</div>'}
    ${E&&E.datum?`<h3 class="dmh" id="einordnung">Formulare ohne Verfahren des Kantons</h3><div class="regstats">${(E.kategorien||[]).map(k=>`<span class="rstat">${svcLink(k.id,esc(k.name))} <b>${nf(k.n)}</b></span>`).join('')}<span class="rstat" title="Formulare, die das DVSH anbietet, verlinkt oder nennt und die darum bei ihrem Service bleiben, obwohl die Prüfung vom ${esc(fmtDate(E.datum))} anders urteilte">bleiben wie im DVSH beim Service <b>${nf(E.dvsh_vorrang||0)}</b></span></div>`:''}`);

  // ---- (3) what changed: the last two harvests of every source, live against SHEP, what was removed here
  const QK={DVSH:'g-dvsh',SHEP:'g-shep',Portal:'g-portal'};
  const aend=q=>{const x=Q[q]; if(!x||!x.vorher) return '';
    const by=a=>x.aenderungen.filter(e=>e.art===a), name=e=>svcName(e.service_id,e.titel||e.schluessel);
    const ul=(t,L)=>L.length?`<h3 class="dmh">${t} (${nf(L.length)})</h3><ul class="small gfll">${L.map(e=>`<li>${name(e)}</li>`).join('')}</ul>`:'';
    const C=by('geaendert');
    return liste(QK[q],`${qBadge(q)} <b>${nf(x.anzahl)}</b> ${q==='DVSH'?'Einträge':'Seiten'} am ${fmtDate(x.abzug)}${x.vorher_anzahl!=null?`, vorher ${nf(x.vorher_anzahl)} am ${fmtDate(x.vorher)}`:''} — ${[['neu','neu'],['entfernt','nicht mehr enthalten'],['geaendert','geändert']].filter(([k])=>x.n[k]).map(([k,w])=>`<b>${nf(x.n[k])}</b> ${w}`).join(' · ')||'nichts geändert'}`,
      ul('Neu',by('neu'))+ul('Nicht mehr enthalten',by('entfernt'))
      +(C.length?`<h3 class="dmh">Geändert (${nf(C.length)})</h3>${tab([['Service'],['Geändert ist']],C.map(e=>`<tr><td>${name(e)}</td><td class="small">${esc(e.felder.map(f=>lab(FELD_QUELLE,f)).join(', '))}</td></tr>`).join(''))}`:''));};
  const V=(QP&&QP.vs_shep)||null;
  const vs=V?[['umbenannt','umbenannt'],['nur_live','nur live'],['nur_shep','nur auf SHEP'],['geaendert','mit anderem Inhalt']].filter(([k])=>(V[k]||[]).length):[];
  const vsBlock=vs.length?liste('g-live-shep',`${qBadge('Portal')} gegenüber ${qBadge('SHEP')} ${vs.map(([k,w])=>`<b>${nf(V[k].length)}</b> ${w}`).join(' · ')}`,
    vs.filter(([k])=>k!=='geaendert').map(([k,w])=>`<h3 class="dmh">${w.charAt(0).toUpperCase()+w.slice(1)} (${nf(V[k].length)})</h3><ul class="small gfll">${V[k].map(e=>`<li>${svcName(e.service_id,e.titel||e.slug)}${k==='umbenannt'?` <span class="muted">(${esc(e.vorher)} → ${esc(e.live)})</span>`:''}</li>`).join('')}</ul>`).join('')
    +((V.geaendert||[]).length?`<h3 class="dmh">Mit anderem Inhalt (${nf(V.geaendert.length)})</h3>${tab([['Service'],['Live anders als auf SHEP']],V.geaendert.map(e=>`<tr><td>${svcName(e.service_id,e.titel||e.slug)}</td><td class="small">${esc(e.felder.map(f=>lab(FELD_QUELLE,f)).join(', '))}</td></tr>`).join(''))}`:'')):'';
  const EF=ENTF.formulare||[], ES=ENTF.services||[];
  const ersatz=e=>[[e.neuere_ausgabe,'neuere Ausgabe'],[e.behalten_als,'bleibt als']].filter(([id])=>id&&formById[id]).map(([id,w])=>`${w}: ${formLink(formById[id].service_id,id,esc(formById[id].title))}`).join('<br>');
  const grund=e=>`<span class="badge mk" title="${esc(e.befund||'')}">${esc(lab(ENTFERNT_GRUND,e.grund))}</span>`;
  const entfernt=EF.length||ES.length?liste('entfernt',`${mkBadge('Databank')} <b>${nf(EF.length)}</b> Formulare und <b>${nf(ES.length)}</b> Services entfernt, je mit Grund`,
    tab([['Entfernt'],['Grund'],['Heute'],['am']],[...EF.map(e=>[e,'Formular',e.titel]),...ES.map(e=>[e,'Service',e.name])].map(([e,w,n])=>
      `<tr><td>${esc(n)} <span class="muted small">(${w} ${esc(e.id)})</span></td><td>${grund(e)}</td><td class="small">${ersatz(e)}</td><td class="small">${fmtDate(e.datum)}</td></tr>`).join(''))):'';
  const geaendert=sec('geaendert','Was sich geändert hat',`<div class="card klist">${aend('DVSH')}${aend('Portal')}${aend('SHEP')}${vsBlock}${entfernt}</div>`);

  // ---- (4) what is to be corrected on services.sh.ch: the finding in the badge, the right target beside it
  const K=(QP&&QP.korrekturen)||[], gezeigt=new Set(K.map(k=>k.slug+'|'+(k.live_url||''))), korrSlug=new Set(K.map(k=>k.slug));
  const korrZeile=k=>{const f=k.richtig_form_id!=null?formById[k.richtig_form_id]:null;
    return `<tr><td>${svcName(k.service_id,k.slug)}<div class="small">${liveSeite(k.seite)}</div></td>
      <td>${stBadge(tonOf('korrektur',k.art),esc(lab(KORR_ART,k.art)),(k.befund||'')+(k.beleg?'\nBeleg: '+k.beleg:''))}<div class="small muted">${esc(lab(KORR_EL,k.element))} «${esc(k.bezeichnung)}»</div></td>
      <td class="small">${k.richtig_url?`<span title="${esc(k.richtig_hinweis||'')}">${extLink(k.richtig_url,'richtiges Ziel')}</span>`:`<span class="muted" title="${esc(k.richtig_hinweis||'')}">keine Internetadresse erfasst</span>`}${f?`<br>${formLink(f.service_id,f.id,esc(f.title))}`:''}</td></tr>`;};
  // what else does not fit on a live page — without what the table above already says
  const AF=((QP&&QP.auffaelligkeiten)||[]).filter(a=>!gezeigt.has(a.slug+'|'+(a.url||''))), DF=((O&&O.defekt)||[]).filter(d=>!korrSlug.has(d.slug));
  const afBy={}; AF.forEach(a=>(afBy[a.art]=afBy[a.art]||[]).push(a));
  const weitere=[...Object.entries(afBy).map(([art,L])=>`<li><b>${esc(lab(LIVE_AUFF,art))}</b> (${nf(L.length)}): ${L.map(a=>`${svcName(a.service_id,a.slug)} <span class="small">${liveSeite(a.seite)}</span>`).join(' · ')}</li>`),
    ...(DF.length?[`<li><b>Schaltfläche führt ins Leere</b> (${nf(DF.length)}): ${DF.map(d=>`<span title="${esc(d.befund||'')}">${svcName(d.service_id,d.slug)}</span> <span class="small">${liveSeite(d.seite)}</span>`).join(' · ')}</li>`]:[])].join('');
  const korrekturen=QP?sec('korrekturen','Was auf services.sh.ch zu korrigieren ist',K.length?`<div class="card">${tab([['Service'],['Was nicht stimmt'],['Richtig wäre']],K.map(korrZeile).join(''))}</div>
    <p class="hint">Die Databank hat dort nichts geändert; korrigieren kann es die Dienststelle.${D.aeltere_ausgabe?` Ausserdem bieten die Quellen ${zu('dok-aeltere_ausgabe',`${pl(D.aeltere_ausgabe,'Datei','Dateien')} in einer älteren Ausgabe ›`,'inl')} an.`:''}</p>`
    :'<div class="nores">Keine Korrektur offen.</div>')+(weitere?`<div class="card"><ul class="small" style="margin:0">${weitere}</ul></div>`:''):'';

  // ---- (5) the full lists: every Formular by its state on the live portal, every online form, every file
  const gruppe=(id,titel,n,blocks)=>`<h3 class="dmh" id="${id}">${titel}</h3><div class="card klist sumbox"><div class="vh"><b class="sumtot">${nf(n)}</b></div>${blocks}</div>`;
  const kopf=(badge,n,e,p)=>`${badge} <b class="sumn">${nf(n)}</b> ${plw(n,e,p)}`;
  const byL={}; DATA.forms.forEach(fm=>{if(fm.live)(byL[fm.live.stand]=byL[fm.live.stand]||[]).push(fm);});
  const aufLive=fm=>(fm.live.angebot||[]).map(w=>extLink(w.seite,esc(w.wie))).join('<br>')
    ||((svcById[fm.service_id]||{}).portal||[]).map(p=>`${liveSeite(p.url)} ${(p.aktionen||[]).map(a=>'«'+esc(a.art)+'»').join(' ')}`).join('<br>');
  const listLive=QP?gruppe('live',`Die ${nf(QP.n_formulare)} Formulare nach ihrem Stand auf services.sh.ch`,QP.n_formulare,LIVE_ORDER.filter(k=>(byL[k]||[]).length).map(k=>{const L=byL[k].sort(byTitle(f=>f.title));
    return liste('live-'+k,kopf(liveBadgeOf(k),L.length,'Formular','Formulare'),tab([['Formular'],['Service'],[k==='nicht_live'?'':'Auf services.sh.ch']],
      L.map(fm=>`<tr><td>${formLink(fm.service_id,fm.id,esc(fm.title))}</td><td class="small">${svcName(fm.service_id)}</td><td class="small">${aufLive(fm)}</td></tr>`).join('')));}).join('')):'';
  const onl={}; DATA.services.forEach(sv=>((sv.online||{}).formulare||[]).forEach(o=>{if(!onl[o.id]) onl[o.id]={o,sv};}));
  const byG={}; Object.values(onl).forEach(x=>(byG[x.o.gegenstueck_art]=byG[x.o.gegenstueck_art]||[]).push(x));
  const listOnl=O?gruppe('online',`Die ${nf(O.formulare)} Online-Formulare hinter «Online erledigen»`,O.formulare,ONLINE_GEGEN_ORDER.filter(k=>(byG[k]||[]).length).map(k=>{const L=byG[k].sort(byTitle(x=>x.o.name));
      return liste('onl-'+k,kopf(gegenBadge(k),L.length,'Online-Formular','Online-Formulare'),tab([['Online-Formular'],['Service'],['Ohne Eingabe sichtbar'],['In der Databank']],
        L.map(({o,sv})=>`<tr><td>${extLink(o.start_url,esc(o.name))}</td><td class="small">${svcLink(sv.id,esc(sv.name))}</td><td class="small">${esc(lab(ONLINE_ZUGANG,o.zugang))}</td><td>${onlineGegen(o)}</td></tr>`).join('')));}).join(''))
    +`<p class="hint">${nf(O.ziele)} Seiten tragen die Schaltfläche «Online erledigen». Sie führt zu: ${Object.entries(O.ziel_art||{}).map(([k,n])=>`${esc(lab(ONLINE_ZIEL,k))} ${nf(n)}`).join(' · ')}.</p>`:'';
  // every file once, with every service that offers it; a long file name breaks after «_», «-» or «.»
  // (dateiWbr) and a Service name after «/», so the Service column stays inside the table
  const files={}; DATA.services.forEach(s=>(s.dokumente||[]).forEach(d=>{(files[d.sha256]=files[d.sha256]||{d,svcs:[]}).svcs.push(s);}));
  const byS={}; Object.values(files).forEach(f=>(byS[f.d.stand]=byS[f.d.stand]||[]).push(f));
  const listDok=gruppe('dokumente',`Die ${nf(QA.n_dokumente||0)} Dateien aus DVSH, SHEP und Live-Portal`,QA.n_dokumente||0,DOK_ORDER.filter(k=>(byS[k]||[]).length).map(k=>{const L=byS[k].sort(byTitle(f=>f.d.titel));
    return liste('dok-'+k,kopf(dokBadge({stand:k}),L.length,'Datei','Dateien'),tab([['Datei'],['Art'],['Quelle'],['Service']],
      L.map(f=>`<tr><td>${dokName(f.d)}${dokForm(f.d)}</td><td class="small">${esc(lab(DOK_ROLLE,f.d.rolle))}${f.d.art&&f.d.art!=='formular'?' · '+esc(lab(DOK_ART,f.d.art)):''}</td>
        <td class="small">${f.d.quellen.map(qBadge).join(' ')}</td><td class="small">${f.svcs.map(s=>svcLink(s.id,esc(s.name).replace(/\//g,'/<wbr>'))).join('<br>')}</td></tr>`).join('')));}).join(''));
  const listen=sec('listen','Alle Formulare und Dateien im Einzelnen',listLive+listOnl+listDok);

  const nAend=q=>{const n=(Q[q]||{}).n||{}; return (n.neu||0)+(n.entfernt||0)+(n.geaendert||0);};
  const tuer=(key,frage,n,txt)=>`<a class="door" href="#abgleich/all/${key}" data-go="abgleich" data-sub="${key}"><span class="dq">${frage}</span><span class="dz"><b>${n}</b> ${txt}</span></a>`;
  m.innerHTML=pageHead('Abgleich mit DVSH, SHEP und Live-Portal',`Was das Dienstleistungsmodell des Kantons (${term('dvsh','DVSH')}), das Portal ${term('shep','SHEP')} und das Live-Portal services.sh.ch führen — und was hier fehlt, dazukommt oder sich geändert hat.`)
    +`<div class="doors gdoors vier">${tuer('fehlt','Fehlt hier etwas?',nf(nFehlt),`${plw(nFehlt,'Eintrag, Seite oder Datei','Einträge, Seiten oder Dateien')} der drei Quellen ohne Gegenstück hier${ohnePapier?`; dazu ${pl(ohnePapier,'Online-Formular','Online-Formulare')} ohne Papierfassung`:''}`)}
      ${MK?tuer('mehr','Was führt nur die Databank?',nf(nOhne('services')),`Services und ${nf(nOhne('formulare'))} Formulare, die nicht im DVSH stehen`):''}
      ${tuer('geaendert','Was hat sich geändert?',nf(nAend('DVSH')),`Änderungen im DVSH, ${nf(nAend('Portal'))} auf services.sh.ch beim letzten Lesen`)}
      ${QP?tuer('korrekturen','Was stimmt auf services.sh.ch nicht?',nf(K.length),'Schaltflächen, Links und Dateien, die dort zu korrigieren sind'):''}</div>`
    +fehlt+mehr+geaendert+korrekturen+listen;
  const ziel=sub&&/^[a-z][\w-]*$/.test(sub)&&m.querySelector('#'+CSS.escape(sub));
  if(sub&&!ziel){state.sub='felder'; m.querySelector('.pagehead').insertAdjacentHTML('afterend',keinAbschnitt(sub));}
  // a list the reader opens puts its address into the address bar, so the open list can be passed on
  m.querySelectorAll('details.klapp>summary').forEach(s=>s.onclick=()=>{const d=s.parentElement; if(!d.open) setSub(d.id);});
  wireGo(m);
  if(ziel) dmFocus(m,sub);
}
