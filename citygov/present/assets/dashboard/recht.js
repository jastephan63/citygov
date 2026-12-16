// ---------- the area Recht: laws and articles · rules for handling data · register · data flow ----------
// Pages: #recht (the list of laws, one page per law g-<id>, one per article a-<id>), #rules (the rules in
// plain language or verbatim), #register (what is recorded per Formular, one page per Dienststelle
// d-<slug>) and #datenfluss (who passes data to whom).

// the part of an address that names a page of its own (kern.js: pageKey); the filters of a page share it
function rechtSeite(s){
  const x=String(s||'');
  if(state.tab==='rules') return x.split('~')[0]==='wortlaut'?'wortlaut':'';
  if(state.tab==='register'||state.tab==='datenfluss') return /^[de]-/.test(x)?x:'';
  return state.tab==='recht'&&/^[ga]-\d+$/.test(x)?x:'';
}
// the filters of a page as they stand in its address («q-steuer~e-cantonal»): {kind: value} for the
// kinds the page knows, and the parts it does not know — a page says so instead of dropping them
function rTeile(sub, arten){
  const f={}, fremd=[]; if(!sub||sub===defSub(state.tab)||sub==='felder') return {f,fremd};
  String(sub).split('~').forEach(x=>{const m=/^([a-z])-(.+)$/.exec(x); let v=m?m[2]:x; try{v=decodeURIComponent(v);}catch(e){}
    if(m&&arten.includes(m[1])) f[m[1]]=v; else fremd.push(v);});
  return {f,fremd};
}
const rSub=(f,arten)=>arten.filter(k=>f[k]).map(k=>k+'-'+filterTeil(f[k])).join('~');
const rHinweis=t=>`<div class="nores">${t}</div>`, rFremd=(was,zeigt)=>rHinweis(`«${esc(was)}» gibt es hier nicht — ${zeigt}.`);
// bring a place of the page into view: open the folded blocks around it, scroll, mark it for a moment
// and let the keyboard follow — after render() has put a new page at its top, hence the timeout.
// Of two wishes in one step (the question, then the rule in it) the last one counts
let _rzuT=0;
function rZu(id, immer){
  if(!id||(!immer&&comingBack())) return;
  clearTimeout(_rzuT);
  _rzuT=setTimeout(()=>{const t=document.getElementById(id); if(!t) return;
    for(let d=t.closest('details');d;d=d.parentElement&&d.parentElement.closest('details')) d.open=true;
    t.scrollIntoView({behavior:MOTION}); focusIn(t); t.classList.add('flash'); setTimeout(()=>t.classList.remove('flash'),1600);},0);
}

// ---------- what the laws carry, looked up once ----------
// artikel[id] = {l: law, a: article} for EVERY article of the databank · text[id] = its stored wording
// (the quote a citation carries) · feld[id] = {f: Formular, d: Datenfeld} · per law: the rules, the
// disclosures and the remedies that rest on it. Counts are never taken from here: they are the
// exported ones (wirkung.gesetze) — this index only says WHICH.
let _RIX=null;
function rIndex(){
  if(_RIX) return _RIX;
  const X={artikel:{},text:{},feld:{},regeln:{},weiter:{},mittel:{},nr:{}}, zu=(o,k,v)=>{(o[k]=o[k]||[]).push(v);};
  DATA.laws.forEach(l=>(l.articles||[]).forEach(a=>{X.artikel[a.id]={l,a}; if(l.sr_number) X.nr[l.sr_number+'|'+a.article_no]=a.id;}));
  (DATA.datenhandhabung||[]).forEach((r,i)=>zu(X.regeln,r.law_id,{r,i}));
  DATA.forms.forEach(f=>{
    (f.data_fields||[]).forEach(d=>{X.feld[d.id]={f,d}; (d.legal_basis||[]).forEach(b=>{if(b.quote) X.text[b.article_id]=b.quote;});});
    (f.disclosures||[]).forEach(x=>{const id=X.nr[x.sr_number+'|'+x.article_no]; if(id) zu(X.weiter,X.artikel[id].l.id,{f,x,id});});
    const o=f.outcome||{}, rm=o.rechtsmittel, id=rm&&X.artikel[o.article_id]&&o.article_id; if(id) zu(X.mittel,X.artikel[id].l.id,{f,rm,id});});
  return _RIX=X;
}
// the article a citation «SR-Nummer, Artikel» means, as a link to its page
const artRef=(sr,no,txt,cls)=>{const id=rIndex().nr[sr+'|'+no]; return id?lawLink(null,id,txt,cls):txt;};
// articles in the order of the law: Art. 5 · 5a · 6 · 10, an annex or a transitional article last
const _ORD=new Intl.Collator('de',{numeric:true});
const artNum=no=>String(no||'').replace(/^(Art\.|§)\s*/,'');
const artCmp=(a,b)=>{const x=artNum(a.article_no||a.nr), y=artNum(b.article_no||b.nr); return (/^\d/.test(x)?0:1)-(/^\d/.test(y)?0:1)||_ORD.compare(x,y);};
// how a law is called: its short title (an abbreviation, «Baugesetz»), below it the full title — unless
// the short one is only a general word («Gesetz») or says the same
const rAllg=k=>/^(Gesetz|Verordnung|Dekret|Reglement|Bundesgesetz|Beschluss|Konkordat)$/i.test(String(k||'').trim());
const lawKurz=l=>l.short_title&&!rAllg(l.short_title)?l.short_title:l.title;
const lawLang=l=>{const k=lawKurz(l), rest=String(l.title).replace(/\s*\([^()]*\)\s*$/,''); return k===l.title||sameName(k,l.title)||sameName(k,rest)?'':l.title;};
// the title of a page: the full name and, where it has one, the abbreviation
const lawVoll=l=>l.jurisdiction_level==='eu'?lawKurz(l):!lawLang(l)||/\)$/.test(l.title)||l.title.includes(l.short_title)?l.title:`${l.title} (${l.short_title})`;
const lawNo=l=>refNo(l.jurisdiction_level,l.sr_number,l.cantonal_ref,l.celex).replace(/^SHR SHR/,'SHR');

// ---------- the official text ----------
// the address the currency check recorded for an edition: Fedlex in its German reading view, the
// Schaffhauser Rechtsbuch as the PDF of that edition
const fassungUrl=u=>{const m=/fedlex\.data\.admin\.ch\/(eli\/cc\/.+)$/.exec(u||''); return m?`https://www.fedlex.admin.ch/${m[1]}/de`:(/^https:\/\//.test(u||'')?u:'');};
function amtlich(l){
  const p=(W_LAW[l.id]||{}).pruefung||{}, neu=fassungUrl(p.fassung_aktuell), alt=fassungUrl(p.fassung_gelesen), j=l.jurisdiction_level;
  const a=(u,t)=>`<a class="srcbtn" href="${esc(u)}" target="_blank" rel="noreferrer">${esc(t)} ↗</a>`;
  const stelle=j==='cantonal'?'Schaffhauser Rechtsbuch':'Fedlex';
  if(neu&&alt&&neu!==alt) return a(neu,`${stelle}: Fassung in Kraft`)+' '+a(alt,`gelesene Fassung vom ${fmtDate(p.stand_gelesen)}`);
  if(neu||alt) return a(neu||alt,`Amtlicher Text: ${stelle}`);
  if(j==='cantonal'&&l.sr_number) return a(`https://rechtsbuch.sh.ch/app/de/texts_of_law/${encodeURIComponent(l.sr_number)}`,'Amtlicher Text: Schaffhauser Rechtsbuch');
  if(j==='eu'&&l.celex) return a(`https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:${encodeURIComponent(l.celex)}`,'Amtlicher Text: EUR-Lex');
  return '';
}
// which edition the databank read and whether it is still in force — in one or two plain sentences
function fassungSatz(l){
  const g=W_LAW[l.id], p=(g||{}).pruefung||null, s=((p||{}).stand_gelesen)||(((g||{}).stand)||{}).stand;
  if(!g) return 'Welche Fassung in Kraft ist, hat die Databank für dieses Gesetz nicht geprüft.';
  const t=[s?`Gelesen in der Fassung vom ${fmtDate(s)}`:'Die Fassung, aus der die Artikel gelesen sind, ist nicht festgehalten'], e=p&&p.ergebnis;
  if(e==='aktuell') t[0]+=` — sie ist in Kraft (geprüft am ${fmtDate(p.geprueft_am)}).`;
  else if(e==='neuer_stand') t[0]+=`; seit ${fmtDate(p.stand_aktuell)} gilt eine neuere. Das heisst nicht, dass sich die zitierten Artikel geändert haben — die Databank liest sie noch nach.`;
  else t[0]+=l.jurisdiction_level==='eu'?'. Ob sie noch in Kraft ist, prüft die Databank bei Erlassen der EU nicht.':'. Ob sie noch in Kraft ist, ist nicht geprüft.';
  ((p||{}).kuenftig||[]).forEach(k=>{if(k.stand) t.push(`Ab ${fmtDate(k.stand)} gilt eine weitere Fassung.`);});
  return t.join(' ');
}

// ---------- Gesetze und Artikel: the list of laws ----------
// the edition in three groups a reader can act on; the Kennzeichen on each row (standChip) says it exactly
const FASSUNG=[['aktuell','aktuell','Die gelesene Fassung ist bei der amtlichen Quelle in Kraft'],
  ['neuer','neuere Fassung','Bei der amtlichen Quelle gilt inzwischen eine neuere Fassung; die Databank liest die zitierten Artikel nach'],
  ['unbekannt','nicht geprüft','Ob die gelesene Fassung noch in Kraft ist, ist nicht geprüft — darunter die Erlasse der EU']];
const fassungVon=l=>{const e=(((W_LAW[l.id]||{}).pruefung)||{}).ergebnis; return e==='aktuell'?'aktuell':e==='neuer_stand'?'neuer':'unbekannt';};
const EBENEN=['federal','cantonal','interkantonal','communal','eu'];
function viewRecht(){
  const s=String(state.sub||''), m=document.getElementById('main'), id=+s.slice(2);
  if(/^g-\d+$/.test(s)&&lawById[id]) return viewGesetz(m,lawById[id]);
  if(/^a-\d+$/.test(s)&&rIndex().artikel[id]) return viewArtikel(m,rIndex().artikel[id]);
  viewGesetze(m,/^[ga]-\d+$/.test(s)?`${s[0]==='g'?'Dieses Gesetz':'Diesen Artikel'} (Adresse «${s}») gibt es in der Databank nicht — hier stehen alle Gesetze.`:'');
}
function viewGesetze(m, unbekannt){
  if(unbekannt) state.sub='felder';
  const ART=['q','e','s'], {f,fremd}=rTeile(state.sub,ART), WS=(WIRK||{}).summen||{};
  if(f.e&&!EBENEN.includes(f.e)){fremd.push(f.e); delete f.e;}
  if(f.s&&!FASSUNG.some(x=>x[0]===f.s)){fremd.push(f.s); delete f.s;}
  const zahl=l=>W_LAW[l.id]||{}, lc=x=>String(x||'').toLowerCase();
  // the key also holds the common name a cantonal law goes by (GESETZ_AUCH, suche.js), as the search does
  const alle=DATA.laws.map(l=>({l,g:zahl(l),e:l.jurisdiction_level,s:fassungVon(l),
    key:lc([l.title,l.short_title,lawNo(l),l.sr_number,GESETZ_AUCH[l.jurisdiction_level+'|'+l.sr_number]||''].join(' '))}))
    .sort((a,b)=>(b.g.n_formulare||0)-(a.g.n_formulare||0)||(b.g.n_datenpunkte||0)-(a.g.n_datenpunkte||0)||_ORD.compare(lawKurz(a.l),lawKurz(b.l)));
  const zit=alle.filter(x=>x.g.n_formulare), rest=alle.filter(x=>!x.g.n_formulare);
  const zeile=({l,g})=>`<tr><td>${lawLink(l.id,null,esc(lawKurz(l)))}${lawLang(l)?`<div class="small muted">${esc(lawLang(l))}</div>`:''}</td>
    <td class="nowrap">${ML('Nummer')}${esc(lawNo(l)||'—')}</td><td>${ML('Ebene')}${jur(l.jurisdiction_level)}</td>
    <td class="num">${ML('Formulare')}${nf(g.n_formulare)}</td><td class="num">${ML('Angaben')}${nf(g.n_datenpunkte)}</td><td class="nowrap">${ML('Fassung')}${standChip(l.id)}</td></tr>`;
  const zeileOhne=({l})=>{const n=(rIndex().regeln[l.id]||[]).length;
    return `<li>${lawLink(l.id,null,esc(lawKurz(l)),'dlink lt')} <span class="small muted">${esc([lawNo(l),n?pl(n,'Regel','Regeln')+' zum Umgang mit Daten':''].filter(Boolean).join(' · '))}</span></li>`;};
  const chip=(k,v,txt,tip)=>`<button type="button" class="tcat" data-k="${k}" data-v="${v}" aria-pressed="false"${tip?` title="${esc(tip)}"`:''}>${esc(txt)} <b></b></button>`;
  const ebenen=EBENEN.filter(e=>zit.some(x=>x.e===e));
  m.innerHTML=(unbekannt?rHinweis(esc(unbekannt)):fremd.map(x=>rFremd(x,'dieser Teil der Adresse ist weggelassen')).join(''))
    +pageHead('Gesetze und Artikel',`${nf(WS.n_gesetze_zitiert)} Gesetze und Verordnungen, auf die sich Angaben der Formulare stützen — die meistgebrauchten zuerst.`)
    +`<div class="rfilter"><input type="search" id="rgq" placeholder="Gesetz, Abkürzung oder Nummer" aria-label="Liste der Gesetze filtern" autocomplete="off" value="${esc(f.q||'')}">
      <div class="rfz" role="group" aria-label="Ebene">${chip('e','','alle Ebenen')}${ebenen.map(e=>chip('e',e,lab(JUR_DE,e))).join('')}</div>
      <div class="rfz" role="group" aria-label="Gelesene Fassung"><span class="rfl">Fassung</span>${chip('s','','alle')}${FASSUNG.map(([k,t,w])=>chip('s',k,t,w)).join('')}</div></div>
    <p class="rzahl" id="rgn" aria-live="polite"></p>
    <div class="card tscroll" id="rgt"></div><div id="rgo"></div>`;
  const inp=m.querySelector('#rgq');
  // the list alone is redrawn; the search field and the chips stay, so the keyboard focus does too
  const zeichne=()=>{
    const T=lc(f.q).split(/\s+/).filter(Boolean), text=x=>T.every(t=>x.key.includes(t));
    const passt=(x,ohne)=>text(x)&&(ohne==='e'||!f.e||x.e===f.e)&&(ohne==='s'||!f.s||x.s===f.s);
    const L=zit.filter(x=>passt(x)), O=rest.filter(x=>text(x)&&(!f.e||x.e===f.e)&&!f.s), gefiltert=f.q||f.e||f.s;
    m.querySelector('#rgn').innerHTML=(gefiltert?`<b>${nf(L.length)}</b> von ${nf(zit.length)} zitierten Gesetzen`:'')
      +(f.s==='neuer'&&!f.q&&!f.e?` · ${listLink({w:'neuere-fassung'},'Formulare dazu ›','inl')}`:'')
      +(O.length?`${gefiltert?' · dazu ':''}<button type="button" class="gmorebtn" id="rgz">${gefiltert?'':'Am Ende: '}${pl(O.length,'weiteres Gesetz','weitere Gesetze')} ohne Formular ›</button>`:'');
    m.querySelector('#rgt').innerHTML=L.length?`<table class="ft dmstack rgt"><thead><tr><th>Gesetz</th><th>Nummer</th><th>Ebene</th><th class="num">Formulare</th><th class="num">Angaben</th><th>Gelesene Fassung</th></tr></thead><tbody>${L.map(zeile).join('')}</tbody></table>`
      :`<div class="nores">Kein zitiertes Gesetz passt zu dieser Auswahl. <button type="button" class="gmorebtn" id="rgw">Auswahl aufheben</button></div>`;
    m.querySelector('#rgo').innerHTML=O.length?`<details class="card rohne" id="rg-ohne"${L.length?'':' open'}><summary>${pl(O.length,'weiteres Gesetz','weitere Gesetze')}, auf ${plw(O.length,'das','die')} sich kein Formular stützt</summary>
      <ul class="rspalten">${O.map(zeileOhne).join('')}</ul></details>`:'';
    m.querySelectorAll('.rfilter .tcat').forEach(b=>{const k=b.dataset.k, v=b.dataset.v, an=(f[k]||'')===v;
      b.classList.toggle('on',an); b.setAttribute('aria-pressed',String(an));
      b.querySelector('b').textContent=nf(zit.filter(x=>passt(x,k)&&(!v||x[k]===v)).length);});
    const z=m.querySelector('#rgz'); if(z) z.onclick=()=>rZu('rg-ohne',true);
    const w=m.querySelector('#rgw'); if(w) w.onclick=()=>{f.q=f.e=f.s=''; inp.value=''; zeichne(); setSub(''); inp.focus();};
    wireGo(m);
  };
  m.querySelectorAll('.rfilter .tcat').forEach(b=>b.onclick=()=>{f[b.dataset.k]=b.dataset.v; zeichne(); setSub(rSub(f,ART));});
  inp.oninput=()=>{f.q=inp.value.trim(); zeichne(); setSub(rSub(f,ART));};
  zeichne();
}

// ---------- one law ----------
// the Formulare behind a law or a remedy, by Dienststelle — all of them
function rFormulare(ids){
  const D={}; ids.map(i=>formById[i]).filter(Boolean).forEach(f=>{(D[dstOf(f)]=D[dstOf(f)]||[]).push(f);});
  // two Formulare of one Dienststelle with the same title say which they are
  const li=(f,L)=>{const s=svcById[f.service_id], dup=L.filter(x=>x.title===f.title).length>1;
    const z=[s&&s.art!=='sammlung'&&!sameName(s.name,f.title)?s.name:'',dup?'Nr. '+f.id:''].filter(Boolean);
    return `<li>${formLink(f.service_id,f.id,esc(f.title),'dlink lt')}${z.length?` <span class="small muted">${esc(z.join(' · '))}</span>`:''}</li>`;};
  return Object.entries(D).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'de')).map(([n,L])=>
    `<h3 class="rdsth">${dstLink(n)} <span class="muted">${nf(L.length)}</span></h3><ul class="rspalten">${L.sort((a,b)=>a.title.localeCompare(b.title,'de')||a.id-b.id).map(f=>li(f,L)).join('')}</ul>`).join('');
}
// the disclosures a law allows or orders: one line per recipient, article and manner
const rGruppen=(L,schluessel)=>{const E={}; L.forEach(y=>{const k=schluessel(y).join('|'), e=E[k]=E[k]||Object.assign({forms:[]},y); if(!e.forms.includes(y.f.id)) e.forms.push(y.f.id);});
  return Object.values(E).sort((a,b)=>b.forms.length-a.forms.length);};
const weitergabeVon=L=>rGruppen(L,({x,id})=>[x.empfaenger,id,x.mode]);
// how far a recorded disclosure goes: derived from articles; neither that the Formular rests on the law
// nor that the Dienststelle itself is the sender is checked everywhere (some disclosures cite a law no
// Angabe of the Formular rests on). Head of #datenfluss, lead line of «Weitergabe» on law and article
// pages, tooltip «mit Empfänger» on #register
const WEITER_VORBEHALT='Aus Gesetzesartikeln abgeleitet; ob sich das Formular auf das Gesetz stützt und ob die Dienststelle selbst der Absender ist, ist nicht bei jeder Verbindung geprüft.';
const weiterSatz=n=>`Bei ${pl(n,'Formular','Formularen')} als Grundlage einer Weitergabe erfasst. ${WEITER_VORBEHALT}`;
const mittelVon=L=>rGruppen(L,({rm,id})=>[rm.rechtsmittel_art,rm.frist_tage,rm.instanz,id,rm.gilt_fuer]);
function rWeitergabe(E, ohneArt){
  return `<div class="card tscroll"><table class="ft dmstack"><thead><tr><th>Empfänger</th><th>Art</th>${ohneArt?'':'<th>Artikel</th>'}<th class="num">Formulare</th></tr></thead><tbody>${
    E.map(e=>`<tr>
      <td>${rEmpfLink(e.x.empfaenger)}</td><td>${ML('Art')}${modusWort(e.x.mode)}</td>${ohneArt?'':`<td class="nowrap">${ML('Artikel')}${lawLink(null,e.id,esc(artLabel(e.x.article_no)),'dlink lt')}</td>`}
      <td class="num">${ML('Formulare')}${nf(e.forms.length)}</td></tr>`).join('')}</tbody></table></div>`;
}
const modusWort=k=>k?`<span title="${esc(k==='systematisch'?'regelmässige Meldung von Gesetzes wegen':'auf Ersuchen im Einzelfall (Amtshilfe)')}">${esc(lab(MODE_DE,k))}</span>`:'nicht festgehalten';
const rEmpfLink=(n,cls)=>goLink('datenfluss','e-'+filterTeil(n),esc(n),cls||'dlink lt');
// the remedies against the decision on a Formular: one block per remedy, Frist, instance and article
function rMittel(E, ohneArt){
  return E.map(({rm,id,forms})=>`<div class="rmittel"><p>${rm.rechtsmittel_art==='verweis'?`<b>Rechtsmittel</b> nach ${esc(rm.instanz||'dem verwiesenen Erlass')}`:`<b>${esc(lab(RM_DE,rm.rechtsmittel_art))}</b>${rm.instanz?' an: '+esc(rm.instanz):''}`} · ${rm.frist_tage?'innert '+pl(rm.frist_tage,'Tag','Tagen'):'Frist im Artikel nicht genannt'}${ohneArt?'':' · '+lawLink(null,id,esc(artLabel(rm.article_no)),'dlink lt')}</p>
    ${rm.gilt_fuer?`<p class="small muted">gilt für: ${esc(rm.gilt_fuer)}</p>`:''}
    ${gFolded(pl(forms.length,'Formular','Formulare'),rFormulare(forms),forms.length<4)}</div>`).join('');
}
// a section of a law or article page: [key, heading, count, body]; the strip above jumps to them
function rAbschnitte(S){
  const da=S.filter(x=>x[2]);   // a count of true: a part without a number (the wording)
  return (da.length>1?`<div class="rsprung" role="group" aria-label="Auf dieser Seite">${da.map(([k,t,n])=>`<button type="button" class="tcat" data-zu="rs-${k}">${esc(t)}${n===true?'':` <b>${nf(n)}</b>`}</button>`).join('')}</div>`:'')
    +da.map(([k,t,n,b,satz])=>`<section class="gstsec" id="rs-${k}"><h2>${esc(t)}${n===true?'':` <span class="muted">${nf(n)}</span>`}</h2>${satz?`<p class="rsatz">${satz}</p>`:''}${b}</section>`).join('');
}
const rSprungWire=m=>m.querySelectorAll('.rsprung [data-zu]').forEach(b=>b.onclick=()=>rZu(b.dataset.zu,true));
// the line of facts under the title: level, number, official text
const rFakten=l=>`<div class="rfakt">${jur(l.jurisdiction_level)}${lawNo(l)?`<span>${esc(lawNo(l))}</span>`:''}${amtlich(l)}</div>`;
function viewGesetz(m, l){
  const g=W_LAW[l.id]||{}, w=g.weitere||{}, X=rIndex(), zit=(g.artikel||[]).filter(a=>a.n_formulare).sort(artCmp), da=new Set(zit.map(a=>a.id));
  const uebrig=(l.articles||[]).filter(a=>!da.has(a.id)).sort(artCmp), R=(X.regeln[l.id]||[]).slice().sort((x,y)=>artCmp(x.r,y.r)), B=weitergabeVon(X.weiter[l.id]||[]), M=mittelVon(X.mittel[l.id]||[]);
  const artikel=`<div class="card tscroll"><table class="ft dmstack"><thead><tr><th>Artikel</th><th>Titel</th><th class="num">Formulare</th><th class="num">Angaben</th></tr></thead><tbody>${
    zit.map(a=>`<tr><td class="nowrap">${lawLink(null,a.id,esc(artLabel(a.nr)))}</td><td class="dmw">${esc(a.titel||'—')}</td><td class="num">${ML('Formulare')}${nf(a.n_formulare)}</td><td class="num">${ML('Angaben')}${nf(a.n_datenpunkte)}</td></tr>`).join('')}</tbody></table></div>`;
  const rest=uebrig.length?`<details class="card rohne"${zit.length||R.length?'':' open'}><summary>${zit.length?pl(uebrig.length,'weiterer Artikel','weitere Artikel'):pl(uebrig.length,'Artikel','Artikel')} des Gesetzes, auf ${plw(uebrig.length,'den','die')} sich kein Formular stützt</summary>
    <ul class="rspalten">${uebrig.map(a=>`<li>${lawLink(null,a.id,esc(artLabel(a.article_no)),'dlink lt')} <span class="small muted">${esc(a.heading||'')}</span></li>`).join('')}</ul></details>`:'';
  const satz=g.n_formulare?`<b>${pl(g.n_datenpunkte,'Angabe','Angaben')}</b> in <b>${pl(g.n_formulare,'Formular','Formularen')}</b> ${plw(g.n_datenpunkte,'stützt','stützen')} sich auf ${pl(zit.length,'Artikel','Artikel')} dieses Gesetzes.`
    :`Kein Formular stützt eine Angabe auf dieses Gesetz.${R.length?' Es regelt aber den Umgang mit Daten.':''}${M.length?` Nach ihm ${plw((w.rechtsmittel_formulare||[]).length,'wird der Entscheid','werden Entscheide')} zu ${pl((w.rechtsmittel_formulare||[]).length,'Formular','Formularen')} angefochten.`:''}`;
  m.innerHTML=krume([goLink('recht','','Gesetze und Artikel','inl'),esc(clipTxt(lawKurz(l),LAW_CLIP))])
    +pageHead(esc(lawVoll(l)),satz)+rFakten(l)
    +(l.jurisdiction_level==='eu'?`<p class="rsatz">${esc(l.title)}</p>`:'')
    +`<p class="rsatz">${g.id?standChip(l.id)+' ':''}${esc(fassungSatz(l))}</p>`
    +rAbschnitte([
      ['artikel','Artikel',zit.length,artikel+rest,''],
      ['formulare','Formulare',g.n_formulare||0,`<div class="card">${rFormulare(g.formulare||[])}</div>`,''],
      ['regeln','Regeln zum Umgang mit Daten',R.length,`<div class="card">${R.map(x=>regelZeile(x,lab(ASPECT,x.r.aspect))).join('')}</div>`,bindetWen(l)],
      ['weitergabe','Weitergabe an andere Stellen',B.length,rWeitergabe(B),weiterSatz((w.bekanntgabe_formulare||[]).length)],
      ['rechtsmittel','Rechtsmittel',M.length,`<div class="card">${rMittel(M)}</div>`,`Nach diesem Gesetz wird der Entscheid zu ${pl((w.rechtsmittel_formulare||[]).length,'Formular','Formularen')} angefochten.`]])
    +(zit.length?'':rest);
  rSprungWire(m); wireGo(m);
}
// a long text cut for a path or a title, without a mark of its own: at the last word boundary before n
// (a single long word is cut where it must be; a word that ends right at the cut stays whole)
const clipTxt=(s,n)=>{const t=String(s||''); if(t.length<=n) return t;
  const c=t.slice(0,n-1), w=/\s/.test(t.charAt(n-1))?c:c.replace(/\s+\S*$/,''); return (w&&/\s/.test(c)?w:c).replace(/[\s,;:(–-]+$/,'')+'…';};
// the limit of a law name in the path and in an article's title, so both show the same
const LAW_CLIP=70;

// ---------- one article ----------
// ---- the wording of an article, set out in its Absätze ----
// The databank holds an article as ONE line of text («… 1 Der Kanton … 2 Dem Fonds …»). absaetze()
// finds where an Absatz (1, 2, 2bis), a Buchstabe (a., b)) or a Ziffer (1., 2.) begins — only a mark
// that continues the count and stands after a closed clause — and returns the pieces
// [text, level 0–3]. Joined together they are the stored text, character by character: nothing is
// corrected, left out or added, only the line breaks of the page.
const MONAT=/^(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b/;
const SATZANFANG=/^(?:Der|Die|Das|Den|Dem|Des|Ein|Eine|Einer|Er|Sie|Es|In|Im|Für|Bei|Wer|Wird|Werden|Ist|Sind|Hat|Haben|Kann|Können|Mit|Nach|Auf|Zu|Zur|Zum|Vor|Über|Von|Vom|Sofern|Soweit|Als|An|Am|Wenn|Nicht|Alle|Jede|Jeder|Ausgenommen|Vorbehalten|Keine|Dieser|Diese|Unter)\b/;
const VERWEIS=/(?:^|[\s(])(?:Abs|Art|Ziff|Nr|[Ll]it|Bst|Absatz|Absätze|Artikeln?|Ziffern?|Buchstaben?|Anhang|Kapitel|§+|Stufen?|Klassen?)\.?(?:\s+(?:\d+[a-z]*|[a-z])[.)]*(?:,|\s+(?:und|oder|bis|sowie|bzw\.)))*$/;
function absaetze(q){
  const s=String(q||''), cuts=[], re=/(^|\s)(?:(\d{1,2})(bis|ter|quater|quinquies|sexies|septies|[a-z])?|([a-z])(bis|ter)?[.)]|(\d{1,2})\.)(?=\s)/g;
  let abs=0, bst='', zif=0, ende=0, m;
  while((m=re.exec(s))){
    const i=m.index+m[1].length, vor=s.slice(0,i).replace(/[\s*]+$/,''), nach=s.slice(re.lastIndex).replace(/^[\s*]+/,'');
    // a figure right behind another mark («a) 2 Personen») belongs to the text
    if(cuts.length&&!s.slice(ende,i).replace(/[\s*]+/g,'')) continue;
    // «Art. 3», «Abs. 2», «Bst. a und b» name a place, they do not begin one
    if(VERWEIS.test(vor)) continue;
    const zu=/[.:;!?)»…\]]$/.test(vor);
    let st=0;
    if(m[2]){
      const n=Number(m[2]);
      if(m[3]?n!==abs:n!==abs+1) continue;
      if(!/^[A-ZÄÖÜ«"(…]/.test(nach)||MONAT.test(nach)) continue;
      if(abs&&!zu&&!(bst&&SATZANFANG.test(nach))) continue;
      abs=n; bst=''; zif=0; st=1;
    } else if(m[4]){
      if(m[5]?m[4]!==bst:m[4]!==(bst?String.fromCharCode(bst.charCodeAt(0)+1):'a')) continue;
      bst=m[4]; zif=0; st=2;
    } else {
      const n=Number(m[6]);
      if(n!==zif+1||MONAT.test(nach)||(n===1&&!/:$/.test(vor))||(n>1&&!/(?:[,;.:]|\bund|\boder)$/.test(vor))) continue;
      zif=n; st=3;
    }
    cuts.push([i,st]); ende=re.lastIndex;
  }
  const out=[]; let p=0, st=0;
  cuts.forEach(([i,k])=>{if(i>p) out.push([s.slice(p,i),st]); p=i; st=k;});
  out.push([s.slice(p),st]);
  return out;
}
// the pieces as paragraphs, indented by their level; the text of the page is the stored text
const wortlautHtml=q=>`<blockquote class="rwort">${absaetze(q).map(([t,st])=>`<span class="rw${st}">${esc(t)}</span>`).join('')}</blockquote>`;
function viewArtikel(m, {l,a}){
  const W=(W_ART[a.id]||{}).a||{}, w=W.weitere||{}, X=rIndex(), text=X.text[a.id], an=x=>x.id===a.id;
  const R=(X.regeln[l.id]||[]).filter(({r})=>r.article_no===a.article_no), B=weitergabeVon((X.weiter[l.id]||[]).filter(an)), M=mittelVon((X.mittel[l.id]||[]).filter(an));
  // the Angaben that rest on the article, by Dienststelle and Formular
  const F={}; (W.felder||[]).map(i=>X.feld[i]).filter(Boolean).forEach(({f,d})=>{(F[f.id]=F[f.id]||{f,D:[]}).D.push(d);});
  const D={}; Object.values(F).forEach(x=>{(D[dstOf(x.f)]=D[dstOf(x.f)]||[]).push(x);});
  const angabe=d=>{const T=(d.subfields||[]).filter(s=>s&&typeof s==='object'&&s.name).map(s=>s.name); return `<li>${esc(d.name)}${T.length?` <span class="small muted">(${esc(T.join(', '))})</span>`:''}</li>`;};
  const tabelle=`<div class="card tscroll"><table class="ft dmstack rang"><thead><tr><th>Formular</th><th>Angaben, die sich auf den Artikel stützen</th></tr></thead><tbody>${
    Object.entries(D).sort((x,y)=>y[1].length-x[1].length||x[0].localeCompare(y[0],'de')).map(([n,L])=>`<tr class="dgrp"><td colspan="2">${dstLink(n)}</td></tr>`
      +L.sort((x,y)=>x.f.title.localeCompare(y.f.title,'de')).map(({f,D})=>`<tr><td>${formLink(f.service_id,f.id,esc(f.title),'dlink lt')}</td><td class="dmw"><ul class="rang">${D.map(angabe).join('')}</ul></td></tr>`).join('')).join('')}</tbody></table></div>`;
  const nr=artLabel(a.article_no), p=(W_LAW[l.id]||{}).pruefung||{}, st=p.stand_gelesen||(((W_LAW[l.id]||{}).stand)||{}).stand;
  const wort=text?wortlautHtml(text)
    :`<p class="rsatz">${R.length?'Die Databank hält von diesem Artikel nur die Stellen fest, aus denen sie Regeln zum Umgang mit Daten zieht (unten).':'Den Wortlaut dieses Artikels hält die Databank nicht fest.'} ${amtlich(l)?'Er steht im amtlichen Text.':''}</p>`;
  m.innerHTML=krume([goLink('recht','','Gesetze und Artikel','inl'),lawLink(l.id,null,esc(clipTxt(lawKurz(l),LAW_CLIP)),'inl'),esc(nr)])
    +pageHead(`${esc(nr)} ${esc(isAbk(l.short_title)||l.jurisdiction_level==='eu'?l.short_title:clipTxt(lawKurz(l),LAW_CLIP))}${a.heading?' — '+esc(a.heading):''}`,
      W.n_formulare?`<b>${pl(W.n_datenpunkte,'Angabe','Angaben')}</b> in <b>${pl(W.n_formulare,'Formular','Formularen')}</b> ${plw(W.n_datenpunkte,'stützt','stützen')} sich auf diesen Artikel.`:'Kein Formular stützt eine Angabe auf diesen Artikel.')
    +`<div class="rfakt">${jur(l.jurisdiction_level)}<span>${esc([l.title!==lawKurz(l)&&l.jurisdiction_level!=='eu'?l.title:lawKurz(l),lawNo(l)].filter(Boolean).join(' · '))}</span></div>`
    +rAbschnitte([
      ['wortlaut','Wortlaut',true,`${wort}<div class="rfakt">${st?`<span>Fassung vom ${esc(fmtDate(st))}</span>`:''}${standChip(l.id)}${amtlich(l)}</div>`,''],
      ['angaben','Formulare und ihre Angaben',W.n_formulare||0,tabelle,''],
      ['regeln','Regeln zum Umgang mit Daten',R.length,`<div class="card">${R.map(x=>regelZeile(x,lab(ASPECT,x.r.aspect),a.id)).join('')}</div>`,bindetWen(l,R)],
      ['weitergabe','Weitergabe an andere Stellen',B.length,rWeitergabe(B,true),weiterSatz((w.bekanntgabe_formulare||[]).length)],
      ['rechtsmittel','Rechtsmittel',M.length,`<div class="card">${rMittel(M,true)}</div>`,`Nach diesem Artikel wird der Entscheid zu ${pl((w.rechtsmittel_formulare||[]).length,'Formular','Formularen')} angefochten.`]]);
  rSprungWire(m); wireGo(m);
}

const unvZitat=r=>r.quote_verified?'':' '+stBadge(tonOf('verif','unverifiziert'),'Zitat unverifiziert','Das Zitat ist noch nicht am Gesetzestext geprüft');
const sensMarke=r=>r.sensitive_category?` <span class="badge b-sens">⛨ ${esc(lab(SENS,r.sensitive_category))}</span>`:'';
function guideChip(ref){
  // resolve (sr, article, aspect[, scope]) against the verified rule corpus;
  // build_dashboard.py already refused to build if a ref does not resolve
  const [sr,art,asp,scope]=ref, H=DATA.datenhandhabung||[];
  const i=H.findIndex(x=>x.sr_number===sr&&x.article_no===art&&x.aspect===asp&&(!scope||x.scope===scope)), r=H[i];
  if(!r) return '';
  const tip=(r.summary||'')+(r.quote?'\n«'+r.quote+'»':'');
  return `<span class="gchip" data-regel="${i}" data-law="${r.law_id}" data-scope="${esc(r.scope)}" title="${esc(tip)}" data-tipgo="Zur Regel im Wortlaut ›">${esc(r.short_title||r.law_title)} ${esc(artLabel(r.article_no))}</span>`;
}
// the chips of a page lead to their rule in the Wortlaut view; a page that does not call this keeps
// chips that only explain themselves
function regelChips(m){
  m.querySelectorAll('.gchip').forEach(c=>c.onclick=()=>{const i=+c.dataset.regel, r=(DATA.datenhandhabung||[])[i]; if(!r) return;
    state.tab='rules'; state.service='all'; state.sub='wortlaut~'+frageVon(r); render(); rZu('regel-'+i,true);});
}
// the ONE sentence for the default retention regime (no sectoral Frist), computed
// in export_json from the verified cantonal rules and rendered identically here,
// in the dossiers and in the LLM export — with a chip per cited provision
function aufbewahrungStd(){
  const t=(DATA.texte||{}).aufbewahrung_standard;
  if(!t||!t.text) return '<span class="muted">Die Standardregel zur Aufbewahrung fehlt in diesem Datenstand.</span>';
  return esc(t.text)+' '+(t.refs||[]).map(guideChip).join('');
}

// ---------- Umgang mit Daten: nine questions, answered in plain language or by the rules verbatim ----------
// WHICH question a rule answers: by its aspect; a rule on besonders schützenswerte data only answers the
// question about them. An aspect that is missing here is listed under «Weitere Regeln», never dropped —
// the counts of the questions add up to all rules (.sumbox, page check).
const ASPEKT_FRAGE={erhebung:'erheben',speicherung:'speichern',sicherheit:'speichern',bearbeitung:'verwenden',
  bekanntgabe:'weitergeben',aufbewahrung:'fristen',archivierung:'archivieren',loeschung:'archivieren',betroffenenrechte:'rechte'};
// a question without rules of its own: it is answered by the rules of these
const FRAGE_AUS={pruefvermerk:['speichern','fristen','archivieren']};
const frageVon=r=>{const k=r.scope==='besonders_schuetzenswert'?'sensibel':ASPEKT_FRAGE[r.aspect]; return GUIDE.some(g=>g.id===k)?k:'weitere';};
// WHOM a rule binds: the general rules of the canton its own bodies, a Fachgesetz whoever applies it, the
// general data protection law of the Bund not the bodies of the canton (KDSG Art. 3 Abs. 1); KDSG Art. 17b
// only Polizei, Staatsanwaltschaft and Justizvollzugsbehörde
const bindet=r=>r.scope==='sektoral'?'fach':r.jurisdiction_level==='federal'?'bund':r.sr_number==='174.100'&&r.article_no==='Art. 17b'?'straf':'kanton';
const KDSG_17B=()=>artRef('174.100','Art. 17b','KDSG Art.&nbsp;17b','rin');
// the sentence above the rules of a law or an article (R: the rules shown there, by default all of the law)
const bindetWen=(l,R0)=>{const R=(R0||rIndex().regeln[l.id]||[]).map(x=>bindet(x.r)), k=a=>artRef('174.100',a,esc(artLabel(a)),'rin');
  if(!R.length) return '';
  // on the page of Art. 17b itself (R0: the rules of one article) the reference stays plain text, not a link to the page
  if(R.every(b=>b==='straf')) return `Bindet nur Polizei, Staatsanwaltschaft und Justizvollzugsbehörde (${R0?'KDSG Art.&nbsp;17b':KDSG_17B()}).`;
  // the KDSG: public bodies of the canton and of the Gemeinden (Art. 2 Abs. 1 lit. c, Art. 3 Abs. 1)
  if(l.sr_number==='174.100') return `Gilt für die öffentlichen Organe des Kantons und der Gemeinden (${k('Art. 2')} Abs. 1 lit. c, ${k('Art. 3')} Abs. 1)${R.includes('straf')?'; Art. 17b nur für Polizei, Staatsanwaltschaft und Justizvollzug':''}.`;
  // DSG and DSV bind private persons too
  if(R.includes('bund')) return /^(DSG|DSV)$/.test(l.short_title)?'DSG und DSV binden Bundesorgane und Private, nicht die Organe des Kantons; für diese gilt das KDSG. Die Regeln stehen hier zum Vergleich.'
    :'Dieses Gesetz bindet die Organe des Bundes. Für die Organe des Kantons gilt das KDSG; die Regeln stehen hier zum Vergleich.';
  return R.includes('kanton')?'Diese Regeln gelten für alle Organe des Kantons.':'';};
// one rule: the article at the left, what it says and the verbatim quote at the right
// (below the article the topic of the rule, where the page does not say it; hier: the article id of the
// page, whose own label stays plain text instead of a link to the same page)
const regelZeile=({r,i},thema,hier)=>{const t=esc(artLabel(r.article_no)), art=hier!=null&&rIndex().nr[r.sr_number+'|'+r.article_no]===hier?t:artRef(r.sr_number,r.article_no,t,'dlink');
  return `<div class="rregel${thema?' mt':''}" id="regel-${i}"><div class="rra">${art}${thema?`<span class="small muted">${esc(thema)}</span>`:''}</div>
  <div><p>${esc(r.summary)}${sensMarke(r)}${unvZitat(r)}</p>${r.quote?`<blockquote class="quote">«${esc(r.quote)}»</blockquote>`:''}</div></div>`;};
// the protection level of the Informatiksicherheitsverordnung (ISV, SHR 174.102): not yet set for any
// field — and what that means
function schutzstufeSatz(){
  let n=0, ohne=0, sens=0; DATA.forms.forEach(f=>(f.data_fields||[]).forEach(d=>{n++; if(!d.schutzstufe){ohne++; if(d.sensitive) sens++;}}));
  if(!ohne) return '';
  const art=a=>artRef('174.102',a,esc(artLabel(a)),'rin'), isv=DATA.laws.find(l=>l.sr_number==='174.102');
  const name=isv?lawLink(isv.id,null,'Informatiksicherheitsverordnung','rin'):'Informatiksicherheitsverordnung';
  return `<div class="rhin">${stBadge('dec','Schutzstufe nicht festgelegt','Der Kanton legt fest, wie stark die Daten zu schützen sind')}
    <p>${ohne===n?`Für keines der ${nf(n)} Datenfelder der Formulare`:`Für ${nf(ohne)} der ${nf(n)} Datenfelder der Formulare`} ist die Schutzstufe nach der ${name} (ISV, SHR 174.102) festgelegt (${art('Art. 5')}, ${art('Art. 6')}). Solange sie fehlt, ist offen, wie stark diese Daten zu schützen sind.${sens?` Ein Anfang wären die ${nf(sens)} besonders schützenswerten Datenfelder: Für sie nennt ISV Art. 6 die Vertraulichkeitsstufe G.`:''}</p></div>`;
}
function viewRules(){
  const m=document.getElementById('main'), H=(DATA.datenhandhabung||[]).map((r,i)=>({r,i,q:frageVon(r),b:bindet(r)}));
  const teile=(state.sub===defSub('rules')||state.sub==='felder'?'':String(state.sub)).split('~').filter(Boolean), wort=teile[0]==='wortlaut';
  const ziel=teile[wort?1:0]||'', weitere=H.some(x=>x.q==='weitere');
  const FR=GUIDE.concat(weitere?[{id:'weitere',frage:'Weitere Regeln',kurz:'',punkte:[]}]:[]), bekannt=!ziel||FR.some(g=>g.id===ziel);
  if(!bekannt) state.sub=wort?'wortlaut':'felder';
  const von=q=>H.filter(x=>x.q===q), adr=(w,q)=>w?'wortlaut'+(q?'~'+q:''):(q||'');
  const schalter=`<div class="seg" role="group" aria-label="Darstellung"><button type="button" data-w="" class="${wort?'':'active'}" aria-pressed="${!wort}">Einfache Sprache</button><button type="button" data-w="1" class="${wort?'active':''}" aria-pressed="${wort}">Wortlaut</button></div>`;
  const inhalt=`<nav class="rinhalt${wort?' sumbox':''}" aria-label="Fragen"><ul>${FR.map(g=>`<li>${goLink('rules',adr(wort,g.id),esc(g.frage),'')}${wort?`<b class="sumn">${nf(von(g.id).length)}</b>`:''}</li>`).join('')}${
    wort?`<li class="rsum"><span>alle Regeln</span><b class="sumtot">${nf(H.length)}</b></li>`:''}</ul></nav>`;
  const body=wort?FR.map(g=>frageWortlaut(g,von(g.id),von)).join(''):GUIDE.map(g=>frageEinfach(g,von(g.id).length)).join('');
  m.innerHTML=(bekannt?'':rFremd(ziel,'hier stehen alle Fragen'))+pageHead('Umgang mit Daten',wort
      ?`Die ${nf(H.length)} Regeln im Wortlaut des Gesetzes, geordnet nach den gleichen neun Fragen. Den Kanton binden seine eigenen Gesetze und die Fachgesetze — die allgemeinen Datenschutzregeln des Bundes stehen nur zum Vergleich.`
      :'Was beim Erheben, Speichern, Weitergeben und Löschen von Personendaten gilt — neun Fragen, kurz beantwortet.',
      '', wort?'Jede Regel trägt ein wörtliches Zitat, das am amtlichen Gesetzestext geprüft ist.':'Die Databank hat die Antworten verfasst; jede nennt die Regeln, auf denen sie beruht. Massgeblich bleibt der Gesetzestext.')
    +schalter+`<div class="rspalt">${inhalt}<div>${body}</div></div>`;
  m.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{const w=!!b.dataset.w; if(w===wort) return;
    state.sub=adr(w,bekannt?ziel:'')||'felder'; render(); const n=document.querySelector(`.seg button[data-w="${w?1:''}"]`); if(n) n.focus({preventScroll:true});});
  regelChips(m); wireGo(m);
  if(ziel&&bekannt) rZu('q-'+ziel);
}
// one question in plain language: the answer visible, the points with their articles folded
function frageEinfach(g,n){
  const P=g.punkte||[];
  return `<section class="card gsec" id="q-${esc(g.id)}"><h2 class="gq">${esc(g.frage)}</h2><p class="rkurz">${esc(g.kurz)}</p>${g.id==='speichern'?schutzstufeSatz():''}
    <details class="gfl"><summary>Im Einzelnen: ${pl(P.length,'Punkt','Punkte')} mit ihren Artikeln${g.praxis?', dazu eine Einordnung':''}</summary>
      ${P.map(p=>`<div class="gpt"><div>${esc(p.text)}</div><div class="gchips">${(p.refs||[]).map(guideChip).join('')}</div></div>`).join('')}
      ${g.praxis?`<div class="gprax"><span class="gplabel">Einordnung der Databank — kein Gesetzeszitat</span>${esc(g.praxis)}</div>`:''}</details>
    ${n?`<p class="gmlink">${goLink('rules','wortlaut~'+g.id,`${pl(n,'Regel','Regeln')} im Wortlaut ›`,'inl')}</p>`:''}</section>`;
}
// one question with the rules themselves, by whom they bind: the canton's own law open (KDSG Art. 17b
// apart), the Fachgesetze and the law of the Bund folded — each with its number
function frageWortlaut(g,R,von){
  const K=R.filter(x=>x.b==='kanton'), S=R.filter(x=>x.b==='straf'), F=R.filter(x=>x.b==='fach'), B=R.filter(x=>x.b==='bund');
  const privat=[...new Set(B.map(x=>x.r.short_title).filter(t=>/^(DSG|DSV)$/.test(t)))];
  const jeGesetz=L=>{const G={}; L.forEach(x=>{(G[x.r.law_id]=G[x.r.law_id]||[]).push(x);}); return Object.entries(G);};
  // the first rule of a law and scope carries the address older links use (law-<law id>-<scope>)
  const zeile=x=>{const k=`law-${x.r.law_id}-${x.r.scope}`, erst=(DATA.datenhandhabung||[]).findIndex(r=>r.law_id===x.r.law_id&&r.scope===x.r.scope)===x.i;
    return (erst?`<span id="${esc(k)}"></span>`:'')+regelZeile(x);};
  const gruppe=([id,L],fach)=>{const l=lawById[id], n=(W_LAW[id]||{}).n_formulare||0;
    return `<h4 class="rgesetz">${l?lawLink(id,null,esc(lawKurz(l))):esc(L[0].r.short_title)}${l&&lawNo(l)?` <span class="small muted">${esc(lawNo(l))}</span>`:''}${
      fach?` <span class="small muted">· ${n?`gilt für ${lawLink(id,null,pl(n,'Formular','Formulare')+' ›','rin')}`:'kein Formular stützt sich darauf'}</span>`:''}</h4>${L.map(x=>zeile(x)).join('')}`;};
  const aus=FRAGE_AUS[g.id], leer=aus?`<p class="rsatz">Für diese Frage gibt es keine eigene Regel. Die Antwort folgt aus ${aus.map(q=>goLink('rules','wortlaut~'+q,esc(((GUIDE.find(x=>x.id===q)||{}).frage||q).split(' — ')[0]),'rin')).join(' · ')}.</p>`:'<p class="rsatz">Keine Regel zu dieser Frage.</p>';
  const nl=L=>new Set(L.map(x=>x.r.law_id)).size;
  // the KDSG binds the bodies of the Gemeinden too (Art. 2 Abs. 1 lit. c, as its law page says); KDSV, ISV and ArchivV not checked
  const gem=K.some(x=>x.r.sr_number==='174.100')?' (das KDSG auch die der Gemeinden)':'';
  return `<section class="card rfrage" id="q-${esc(g.id)}"><h2 class="gq">${esc(g.frage)} <span class="muted">${nf(R.length)}</span></h2>${g.id==='speichern'?schutzstufeSatz():''}${R.length?'':leer}
    ${K.length?`<h3 class="rbindet">Bindet die Organe des Kantons${gem} <span class="muted">${nf(K.length)}</span></h3>${jeGesetz(K).map(x=>gruppe(x)).join('')}`:''}
    ${S.length?`<h3 class="rbindet">Bindet nur Polizei, Staatsanwaltschaft und Justizvollzug <span class="muted">${nf(S.length)}</span></h3>${jeGesetz(S).map(x=>gruppe(x)).join('')}`:''}
    ${F.length?`<details class="rmehr"><summary>Fachgesetze: ${pl(F.length,'Regel','Regeln')} aus ${pl(nl(F),'Gesetz','Gesetzen')} — nur für Formulare, die sich auf das Gesetz stützen</summary>${jeGesetz(F).map(x=>gruppe(x,true)).join('')}</details>`:''}
    ${B.length?`<details class="rmehr"><summary>Zum Vergleich, Bund: ${pl(B.length,'Regel','Regeln')} — für Bundesorgane${privat.length?` (${privat.join(' und ')} auch für Private)`:''}, nicht für die Organe des Kantons</summary>${jeGesetz(B).map(x=>gruppe(x)).join('')}</details>`:''}</section>`;
}

// ---------- Verzeichnis: purpose, recipients and retention per Formular ----------
// the page's name as the navigation calls it (rahmen.js BEREICHE), so title, path and menu say the same
const vzName=()=>{const s=((bereichVon('register')||{}).seiten||[]).find(x=>x[0]==='register'); return s?s[1]:'Verzeichnis';};
// trigger events are real phrases from DATA.labels.trigger («nach Abschluss der
// Behandlung»), never de-underscored slugs; «unbestimmt» is said in brackets
function fmtTrigger(t){ if(!t) return ''; const s=lab(TRIGGER_DE,t); return t==='unbestimmt'?'('+s+')':s; }
// a retention rule in words, without its source
function fristWort(t){
  const dur=t.duration_value?`${t.min_or_max?lab(MINMAX_DE,t.min_or_max)+' ':''}${t.duration_value} ${t.duration_unit==='monate'?'Monate':'Jahre'}`:'ohne Zahl';
  const disp=t.disposition?'→ '+lab(DISP_DE,t.disposition):'';
  return `<b>${esc(dur)}</b> ${esc(fmtTrigger(t.trigger_event))} ${disp}`;
}
const retLine=t=>`${fristWort(t)} <span class="muted small">(${esc(artLabel(t.article_no))} ${esc(t.short_title||'')})</span>`;
// DSFA indication is judged ONCE in export_json (form.dsfa_indiziert); one rule for the
// Verzeichnis, the service page and the Formular-Ansicht
function dsfaIndOf(fm){return !!fm.dsfa_indiziert;}
function formStats(fm){
  const dfs=fm.data_fields||[];
  const sens=dfs.filter(d=>d.sensitive).length;
  // the fields of the form by their exported answer to the legal question (d.basis_state):
  // the register must not read "no basis" for a field that IS covered — a task-necessary
  // field (KDSG Art. 4 Abs. 1 lit. b) has a basis, just not an article naming it; only
  // «ohne» is surplus and only «zu_ermitteln» is unresearched; a ⛨ field judged
  // task-necessary without its basis under KDSG Art. 5 (art5_offen) is OPEN, not covered
  const by=k=>dfs.filter(d=>d.basis_state===k).length;
  const lb=by('artikel'), auf=by('aufgabe'), a5=by('art5_offen'), ohne=by('ohne'), offen=by('offen'), todo=by('zu_ermitteln');
  const dsfaInd=dsfaIndOf(fm);
  return {n:dfs.length,sens,lb,auf,a5,ohne,offen,todo,dsfaInd,
    hasZweck:!!fm.purpose,hasEmpf:(fm.disclosures||[]).length>0,
    hasFrist:(fm.retention||[]).length>0||(fm.retention_decisions||[]).length>0};
}
function viewRegister(){
  const m=document.getElementById('main'), {f,fremd}=rTeile(state.sub,['d']), D={};
  DATA.forms.forEach(x=>{const n=dstOf(x); (D[n]=D[n]||[]).push({f:x,s:formStats(x)});});
  const dst=f.d&&dstBySlug[f.d], L=dst&&D[dst.name];
  if(L) return registerStelle(m,dst,L);
  if(f.d) fremd.push(dst?dst.name:f.d);
  if(fremd.length) state.sub='felder';
  // one line per Dienststelle: how many of its Formulare have the part recorded
  const SP=[['zweck','mit Zweck',x=>x.s.hasZweck,'Wozu die Daten erhoben werden, ist festgehalten'],['empf','mit Empfänger',x=>x.s.hasEmpf,'Mindestens ein Empfänger ist erfasst. '+WEITER_VORBEHALT],
    ['frist','mit eigener Frist',x=>x.s.hasFrist,'Das Fachrecht setzt eine eigene Aufbewahrungsfrist; sonst gilt die Regelfrist'],['dsfa','Folgen&shy;abschätzung offen',x=>x.s.dsfaInd&&!x.f.dsfa_status,'Formulare mit vielen besonders schützenswerten Angaben: Ob eine Datenschutz-Folgenabschätzung nötig ist, ist noch nicht entschieden'],
    ['sens','⛨ Datenfelder',null,'Besonders schützenswerte Datenfelder in den Formularen der Dienststelle']];
  const wert=(L,k)=>k[2]?L.filter(k[2]).length:L.reduce((a,x)=>a+x.s.sens,0), alle=Object.values(D).flat(), V=(DATA.kopfzahlen||{}).verzeichnis||{};
  const zelle=(L,k,cls)=>{const n=wert(L,k); return `<td class="num${n?'':' muted'}">${ML(k[1].replace('&shy;',''))}<span class="${cls}" data-s="${k[0]}">${nf(n)}</span></td>`;};
  const reihe=([n,L])=>{const d=dstByName[n]; return `<tr><td>${d?goLink('register','d-'+d.slug,esc(n),'dlink'):esc(n)}</td><td class="num">${ML('Formulare')}<span class="sumn" data-s="n">${nf(L.length)}</span></td>${SP.map(k=>zelle(L,k,'sumn')).join('')}</tr>`;};
  const nDsfa=wert(alle,SP[3]);
  m.innerHTML=fremd.map(x=>rFremd(x,'hier stehen alle Dienststellen mit Formularen')).join('')
    +pageHead(esc(vzName()),'Wozu die Daten der Formulare dienen, wer sie erhält und wie lange sie aufbewahrt werden — eine Dienststelle wählen.')
    +`<p class="rsatz">Die Zahlen sagen, bei wie vielen Formularen der Teil schon erfasst ist. ${satz17b()}</p><div class="card tscroll"><table class="ft dmstack sumbox rreg"><thead><tr><th>Dienststelle</th><th class="num">Formulare</th>${SP.map(k=>`<th class="num" title="${esc(k[3])}">${k[1]}</th>`).join('')}</tr></thead><tbody>
      <tr class="dgrp"><td>Ganzer Kanton</td><td class="num">${ML('Formulare')}<span class="sumtot" data-s="n">${nf(alle.length)}</span></td>${SP.map(k=>zelle(alle,k,'sumtot')).join('')}</tr>
      ${Object.entries(D).sort((a,b)=>a[0].localeCompare(b[0],'de')).map(reihe).join('')}</tbody></table></div>
    <ul class="rnotiz"><li>Zweck, Empfänger und eigene Frist sind erst für <b>${nf(V.wert)} von ${nf(V.von)}</b> Formularen alle drei festgehalten. Was fehlt: ${fehltLink('zweck','Zweck','rin')} · ${fehltLink('empf','Empfänger','rin')}.</li>
      ${nDsfa?`<li>Bei ${fehltLink('dsfa',pl(nDsfa,'Formular','Formularen'),'rin')} ist offen, ob eine Datenschutz-Folgenabschätzung nötig ist (${artRef('174.100','Art. 14b','KDSG Art.&nbsp;14b','rin')}): Mindestens drei oder die Hälfte ihrer Datenfelder sind besonders schützenswert.</li>`:''}</ul>`;
  wireGo(m);
}
const satz17b=()=>`Ein öffentliches Register verlangt ${KDSG_17B()} nur von Polizei, Staatsanwaltschaft und Justizvollzug; für alle anderen ist dies eine Übersicht, keine Pflicht.`;
// the Dienststellen KDSG Art. 17b binds (besides any named «Justizvollzug»), and for which of their tasks
// where it is only one of them: the Amt für Justiz und Gemeinden is the Vollzugsbehörde for Freiheitsstrafen
// and Massnahmen (JVV § 2 Abs. 1)
const PFLICHT17B=new Map([['Polizei',null],['Staatsanwaltschaft',null],['Amt für Justiz und Gemeinden',['SHR 341.101','§ 2','JVV § 2 Abs. 1','für den Straf- und Massnahmenvollzug']]]);
const pflicht17b=n=>{const p=PFLICHT17B.get(n); if(!p) return '';
  const l=DATA.laws.find(x=>lawNo(x)===p[0]), a=l&&(l.articles||[]).find(x=>x.article_no===p[1]);
  return ` ${p[3]} (${a?lawLink(null,a.id,esc(p[2]),'rin'):esc(p[2])})`;};
// the register of one Dienststelle: one row per Formular, nothing cut
function registerStelle(m,dst,L){
  const ohneE=L.filter(x=>!x.s.hasEmpf).length, ohneZ=L.filter(x=>!x.s.hasZweck).length, regel=L.filter(x=>!x.s.hasFrist).length;
  // the besonders schützenswerte fields of its Formulare, by category, and how many lack a named basis
  const C={}; let nS=0, nb=0, a5=0; L.forEach(({f})=>(f.data_fields||[]).forEach(d=>{if(!d.sensitive) return; nS++; C[d.sensitive]=(C[d.sensitive]||0)+1;
    if(d.basis_state==='ohne') nb++; if(d.basis_state==='art5_offen') a5++;}));
  const empf=f=>{const E={}; (f.disclosures||[]).forEach(x=>{const e=E[x.empfaenger+'|'+x.mode]=E[x.empfaenger+'|'+x.mode]||{x,A:[]}; e.A.push(artRef(x.sr_number,x.article_no,esc(`${artLabel(x.article_no)} ${x.short_title||''}`.trim()),'lart'));});
    return Object.values(E).map(({x,A})=>`<li>${rEmpfLink(x.empfaenger)} <span class="small muted">${esc(x.mode?lab(MODE_DE,x.mode):'Art nicht festgehalten')} · ${A.join(', ')}</span></li>`).join('');};
  const frist=f=>(f.retention||[]).map(t=>`<li>${fristWort(t)} <span class="small muted">${artRef(t.sr_number,t.article_no,esc(`${artLabel(t.article_no)} ${t.short_title||''}`.trim()),'lart')}</span></li>`).join('');
  const zeile=({f,s})=>{const sv=svcById[f.service_id], sn=sv&&sv.art!=='sammlung'&&!sameName(sv.name,f.title)?sv.name:'';
    return `<tr><td>${formLink(f.service_id,f.id,esc(f.title))}${sn?`<div class="small muted">${svcLink(sv.id,esc(sn),'lart')}</div>`:''}${
        s.dsfaInd?`<div class="rmark">${f.dsfa_status?stBadge(tonOf('dsfa','entschieden'),'Folgenabschätzung: '+esc(f.dsfa_status)):stBadge(tonOf('dsfa','indiziert'),'Folgenabschätzung offen',`${nf(s.sens)} von ${nf(s.n)} Datenfeldern sind besonders schützenswert; ob eine Datenschutz-Folgenabschätzung nötig ist, ist noch nicht entschieden (KDSG Art. 14b)`)}</div>`:''}</td>
      <td class="dmw">${ML('Zweck')}${f.purpose?esc(f.purpose):'<span class="muted">nicht erfasst</span>'}</td>
      <td class="dmw">${ML('Empfänger')}${s.hasEmpf?`<ul class="rliste">${empf(f)}</ul>`:'<span class="muted">nicht erfasst</span>'}</td>
      <td class="dmw">${ML('Aufbewahrung')}${(f.retention||[]).length?`<ul class="rliste">${frist(f)}</ul>`:'<span class="muted">Regelfrist</span>'}</td></tr>`;};
  const worte=[ohneE?`<b>Empfänger nicht erfasst</b> (${pl(ohneE,'Formular','Formulare')}): Die Databank hat noch keine Weitergabe mit Artikel belegt — das heisst nicht, dass es keine gibt.`:'',
    ohneZ?`<b>Zweck nicht erfasst</b> (${pl(ohneZ,'Formular','Formulare')}): Die Databank trägt ihn noch nach.`:'',
    regel?`<b>Regelfrist</b> (${pl(regel,'Formular','Formulare')}): ${aufbewahrungStd()}`:''].filter(Boolean);
  const namen=[ohneE||ohneZ?'«nicht erfasst»':'',regel?'«Regelfrist»':''].filter(Boolean);
  // what «Regelfrist» means stands open above the table (also in print); the full rule stays in the fold
  const regelSatz=regel?`<p class="rsatz"><b>Regelfrist</b> heisst: Personendaten nicht länger aufbewahren, als es der Zweck erfordert (${artRef('174.100','Art. 4','KDSG Art.&nbsp;4','rin')}); werden die Akten nicht mehr gebraucht, sind sie dem Staatsarchiv anzubieten (${artRef('172.301','§ 7','ArchivV §&nbsp;7','rin')}).</p>`:'';
  const sens=nS?`<p class="rsatz">⛨ ${pl(nS,'Datenfeld ist','Datenfelder sind')} <b>besonders schützenswert</b>: ${Object.entries(C).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${esc(lab(SENS,k))}&nbsp;${nf(n)}`).join(' · ')}.${nb?' '+stBadge(tonOf('basis','ohne'),'ohne Grundlage '+nf(nb),'Weder ein Artikel noch die Aufgabe verlangt diese Datenfelder'):''}${a5?' '+stBadge(tonOf('basis','art5_offen'),'Grundlage offen '+nf(a5),'Für die Aufgabe nötig; welche Grundlage nach KDSG Art. 5 Abs. 1 gilt, ist noch nicht benannt'):''}</p>`:'';
  const pflicht=PFLICHT17B.has(dst.name)||/Justizvollzug/.test(dst.name)?`<p class="rsatz">${KDSG_17B()} verlangt von dieser Stelle${pflicht17b(dst.name)} ein öffentliches Register ihrer Datenbearbeitungen. Diese Seite ersetzt es nicht.</p>`:'';
  m.innerHTML=krume([goLink('register','',esc(vzName()),'inl'),esc(dst.name)])
    +pageHead(esc(vzName()+': '+dst.name),`${pl(L.length,'Formular','Formulare')} mit Zweck, Empfängern und Aufbewahrung. ${listLink({d:dst.slug},'Was den Formularen fehlt ›','rin')}`)
    +pflicht+sens+regelSatz+(worte.length?`<details class="gfl rworte"><summary>Was ${namen.join(' und ')} in der Tabelle ${plw(namen.length,'heisst','heissen')}</summary><ul class="rnotiz">${worte.map(x=>`<li>${x}</li>`).join('')}</ul></details>`:'')
    +`<div class="card tscroll"><table class="ft dmstack rregd"><thead><tr><th>Formular</th><th>Zweck</th><th>Empfänger</th><th>Aufbewahrung</th></tr></thead><tbody>${
      L.slice().sort((a,b)=>a.f.title.localeCompare(b.f.title,'de')||a.f.id-b.f.id).map(zeile).join('')}</tbody></table></div>`;
  regelChips(m); wireGo(m);
}

// ---------- Datenfluss: who passes data to whom, from the article-backed disclosures ----------
// a recipient the law names only by a short form («das Bundesamt», «die Zentralstelle») carries the
// abbreviation of that law in the diagram and the selection line, so the reader sees which law's office is
// meant (the list names the article beside it, so it keeps the bare name); the address e-<recipient> stays as recorded
let _EMPFG=null;
const empfName=r=>{if(!/^(Bundesamt|Zentralstelle)$/.test(r)) return r;
  if(!_EMPFG){_EMPFG={}; DATA.forms.forEach(f=>(f.disclosures||[]).forEach(d=>{(_EMPFG[d.empfaenger]=_EMPFG[d.empfaenger]||new Set()).add(d.short_title||d.sr_number);}));}
  const G=[...(_EMPFG[r]||[])].filter(Boolean); return G.length?`${r} (${G.join(', ')})`:r;};
function viewDatenfluss(){
  const m=document.getElementById('main'), {f,fremd}=rTeile(state.sub,['d','e']), E={}, S={}, R={}, mit=new Set();
  // one connection = Dienststelle, recipient and manner, with the Formulare and articles behind it
  DATA.forms.forEach(fm=>(fm.disclosures||[]).forEach(d=>{const s=dstOf(fm), r=d.empfaenger, e=E[s+'|'+r+'|'+d.mode]=E[s+'|'+r+'|'+d.mode]||{s,r,mode:d.mode,forms:new Set(),arts:{}};
    e.forms.add(fm); mit.add(fm.id); e.arts[d.sr_number+'|'+d.article_no]=d;}));
  const V=Object.values(E); V.forEach(e=>{(S[e.s]=S[e.s]||new Set()); e.forms.forEach(x=>S[e.s].add(x.id)); (R[e.r]=R[e.r]||new Set()); e.forms.forEach(x=>R[e.r].add(x.id));});
  const ds=f.d&&dstBySlug[f.d], selS=ds&&S[ds.name]?ds.name:'', selR=f.e&&R[f.e]?f.e:'';
  if(f.d&&!selS) fremd.push(ds?ds.name:f.d); if(f.e&&!selR) fremd.push(f.e);
  const adr=(s,r)=>[s&&dstByName[s]?'d-'+dstByName[s].slug:'',r?'e-'+filterTeil(r):''].filter(Boolean).join('~');
  if(fremd.length) state.sub=adr(selS,selR)||'felder';
  const gewaehlt=e=>(!selS||e.s===selS)&&(!selR||e.r===selR), A=V.filter(gewaehlt), wahl=selS||selR, offen=(KAT.empf||{}).formulare||0;
  let h=fremd.map(x=>rFremd(x,'gezeigt werden alle Verbindungen')).join('')+pageHead('Datenfluss','Wer wem Daten aus den Formularen weitergibt. '+WEITER_VORBEHALT)
    +`<p class="rsatz">Erfasst für ${nf(mit.size)} von ${nf(DATA.forms.length)} Formularen. Für die übrigen ${fehltLink('empf',nf(offen),'rin')} ist noch nicht festgehalten, ob Daten weitergegeben werden.</p>`;
  if(!V.length){m.innerHTML=h+'<div class="nores">Keine belegte Weitergabe in diesem Datenstand.</div>'; wireGo(m); return;}
  h+=wahl?`<div class="rwahl"><span>Auswahl: <b>${esc([selS,selR&&empfName(selR)].filter(Boolean).join(' → '))}</b> — ${pl(A.length,'Verbindung','Verbindungen')}</span>${goLink('datenfluss','','alle Verbindungen zeigen','srcbtn')}</div>`:'';
  h+=`<div class="card rfluss"><div class="flowleg"><span><i class="fl sys"></i> systematisch: regelmässige Meldung</span><span><i class="fl anf"></i> auf Anfrage: im Einzelfall</span><span class="muted">je dicker die Linie, desto mehr Formulare</span></div>${flussBild(A,S,R,adr,selS,selR)}</div>`;
  // the same as a list, by Dienststelle — on a phone the list alone
  const G={}; A.forEach(e=>{(G[e.s]=G[e.s]||[]).push(e);});
  const art=e=>Object.values(e.arts).sort(artCmp).map(d=>artRef(d.sr_number,d.article_no,esc(`${artLabel(d.article_no)} ${d.short_title||''}`.trim()),'lart')).join(', ');
  const forms=e=>{const L=[...e.forms].sort((a,b)=>a.title.localeCompare(b.title,'de')||a.id-b.id), ul=`<ul class="rliste">${L.map(x=>`<li>${formLink(x.service_id,x.id,esc(x.title),'dlink lt')}</li>`).join('')}</ul>`;
    return L.length===1?ul:gFolded(pl(L.length,'Formular','Formulare'),ul);};
  h+=`<section class="gstsec" id="rs-liste"><h2>${wahl?'Die Auswahl als Liste':'Alle Verbindungen als Liste'} <span class="muted">${nf(A.length)}</span></h2>
    <div class="card tscroll"><table class="ft dmstack rflt"><thead><tr><th>Empfänger</th><th>Art</th><th>Artikel</th><th>Formulare</th></tr></thead><tbody>${
    Object.entries(G).sort((a,b)=>S[b[0]].size-S[a[0]].size||a[0].localeCompare(b[0],'de')).map(([s,L])=>`<tr class="dgrp"><td colspan="4">${dstByName[s]?goLink('datenfluss',adr(s,''),esc(s),'dlink'):esc(s)} <span class="muted">gibt weiter an</span></td></tr>`
      +L.sort((a,b)=>b.forms.size-a.forms.size||a.r.localeCompare(b.r,'de')).map(e=>`<tr><td>${goLink('datenfluss',adr('',e.r),esc(e.r),'dlink lt')}</td><td class="nowrap">${ML('Art')}${modusWort(e.mode)}</td><td class="dmw">${ML('Artikel')}${art(e)||stBadge(catTon('empf'),'ohne Artikel','Für diese Weitergabe ist noch kein Artikel festgehalten')}</td><td class="dmw">${forms(e)}</td></tr>`).join('')).join('')}</tbody></table></div></section>`;
  m.innerHTML=h; wireGo(m);
  m.querySelectorAll('.flowsvg .fe').forEach(p=>p.onclick=()=>{const e=A[+p.dataset.i]; state.sub=adr(e.s,e.r); render();});
}
// the diagram of the connections V: Dienststellen left, recipients right. Each recipient stands near the
// Dienststellen it gets data from (mean of the positions, refined a few times), so that the lines cross as
// little as possible; a long name takes two lines, nothing is cut. Names and lines select (the address
// d-<slug>~e-<recipient>); the diagram then draws the selected connections only
function flussBild(V,S,R,adr,selS,selR){
  const von=k=>[...new Set(V.map(e=>e[k]))].sort((a,b)=>a.localeCompare(b,'de'));
  let L=von('s').sort((a,b)=>S[b].size-S[a].size), P=von('r');
  const mitte=(X,Y,s,r)=>{const pos=Object.fromEntries(Y.map((y,i)=>[y,i/Math.max(1,Y.length-1)]));
    const w=x=>{let z=0,n=0; V.forEach(e=>{if(e[s]!==x) return; const g=1+Math.log2(e.forms.size); z+=g*pos[e[r]]; n+=g;}); return z/n;};
    const W=Object.fromEntries(X.map(x=>[x,w(x)])); return X.slice().sort((a,b)=>W[a]-W[b]||a.localeCompare(b,'de'));};
  for(let i=0;i<6;i++){P=mitte(P,L,'r','s'); L=mitte(L,P,'s','r');} P=mitte(P,L,'r','s');
  const W=1180, xL=268, xR=W-372, top=34, zwei=t=>{if(t.length<=52) return [t]; const i=t.lastIndexOf(' ',52); return [t.slice(0,i),t.slice(i+1)];};
  const hoch=r=>zwei(r).length>1?36:23, hP=P.reduce((a,r)=>a+hoch(r),0), hL=L.length*23, h=Math.max(hP,hL), luft=(h-hP)/P.length;
  const yR={}, yS=Object.fromEntries(L.map((s,i)=>[s,top+(i+.5)*h/L.length])); let y=top; P.forEach(r=>{const k=hoch(r)+luft; yR[r]=y+k/2; y+=k;});
  const name=(t,x,yy,anker,sub,tip)=>{const Z=zwei(t); return `<a href="#datenfluss${sub?'/all/'+esc(sub):''}" data-go="datenfluss"${sub?` data-sub="${esc(sub)}"`:''}><text class="fn" x="${x}" text-anchor="${anker}">${
    Z.map((z,i)=>`<tspan x="${x}" y="${(yy+4+(i-(Z.length-1)/2)*15).toFixed(1)}">${esc(z)}${i<Z.length-1?' ':''}</tspan>`).join('')}<title>${esc(tip)}</title></text></a>`;};
  const linien=V.map((e,i)=>{const x1=xL+8,x2=xR-8,mx=(x1+x2)/2,a=yS[e.s].toFixed(1),b=yR[e.r].toFixed(1);
    return `<path class="fe ${esc(e.mode||'unbekannt')}" data-i="${i}" d="M${x1},${a} C${mx},${a} ${mx},${b} ${x2},${b}" stroke-width="${(1+Math.log2(e.forms.size)).toFixed(1)}" fill="none"><title>${esc(`${e.s} → ${empfName(e.r)}: ${e.mode?lab(MODE_DE,e.mode):'Art nicht festgehalten'}, ${pl(e.forms.size,'Formular','Formulare')}`)}</title></path>`;}).join('');
  return `<svg class="flowsvg" data-noact viewBox="0 0 ${W} ${Math.ceil(top+h+8)}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Datenfluss: links die Dienststellen, rechts die Empfänger; dieselben Verbindungen stehen darunter als Liste">
    <text x="${xL}" y="16" text-anchor="end" class="flowhd">Dienststelle</text><text x="${xR}" y="16" class="flowhd">gibt weiter an</text>${linien}
    ${L.map(s=>name(s,xL,yS[s],'end',adr(s,selR),`${s}: Weitergabe aus ${pl(S[s].size,'Formular','Formularen')}`)).join('')}
    ${P.map(r=>name(empfName(r),xR,yR[r],'start',adr(selS,r),`${empfName(r)}: erhält Daten aus ${pl(R[r].size,'Formular','Formularen')}`)).join('')}</svg>`;
}
