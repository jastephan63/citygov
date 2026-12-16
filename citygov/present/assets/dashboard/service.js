// ==== The page of a Service and of a Formular ==============================================
// #fields/<service> · #fields/<service>/form-<id>[~<section or filter>] · #fields/<service>/gesetze
// A Service with ONE Formular shows both on one page, so both addresses draw the same body. A Service
// with several Formulare lists them and holds what belongs to all of them (Verfahren, Recht, files);
// each Formular has its own page. A collection (services[].art 'sammlung') is no Service and says so.
// Every page reads in the same order: what it is and who runs it — the key facts — what is missing or
// deviates — the Angaben with standard and legal basis — Beilagen — handling of the data — Verfahren and
// result — law — Gestaltung — and, folded, what only some readers need. Section addresses: FP_SEC below.

// ---------- small parts ----------
const fpMark=t=>`<i class="sw t-${t}" aria-hidden="true"></i>`;
// one row «label — content» of the sections that are no table; an empty content draws no row
const fpRow=(l,c)=>c?`<div class="fprow"><dt>${l}</dt><dd>${c}</dd></div>`:'';
const fpSec=(id,title,body)=>`<section class="gstsec fpsec" id="${id}"><h2>${title}</h2>${body}</section>`;
// a list folded at `n` entries; the summary says how many more
const fpMehr=(L,n,sep,was)=>L.length<=n+3?L.join(sep):L.slice(0,n).join(sep)+gFolded(`weitere ${nf(L.length-n)} ${was}`,L.slice(n).join(sep));
// a modeller column arrives as a list, as one text (double-encoded in the harvest) or empty
const dvList=v=>Array.isArray(v)?v:(typeof v==='string'&&v.trim()?[v]:[]);
// the DVSH writes «no value» in several ways; none of them is an answer
const dvWert=v=>{const t=String(v==null?'':v).trim(); return !/[0-9a-zäöü]/i.test(t)||/^(leer|keine angaben?|<unknown>|unknown|nicht spezifiziert|[-–—])\.?$|^keine (spezifische )?\S+ genannt\.?$/i.test(t)?'':t;};
// a modeller text the export had to cut at a markup glitch (service.dvsh.dvsh_text_glitch)
const dvCut=(dv,k)=>((dv&&dv.dvsh_text_glitch)||[]).includes(k)?' <span class="muted small">(im DVSH-Text folgen hier Markup-Reste und Angaben eines anderen Feldes — nicht übernommen, Fehler im DVSH-Modell)</span>':'';
// the DVSH model is the correct version; SHEP fills only what it leaves empty
const dvPick=(s,k)=>{const a=dvList((s.dvsh||{})[k]); return a.length?a:dvList((s.shep||{})[k]);};
// the one Formular of a Service, or null: then Service and Formular share a page
const fpEines=s=>{const L=formsByService[s.id]||[]; return s.art!=='sammlung'&&L.length===1?L[0]:null;};
// the name of the file, to tell Formulare of the same title apart
const fpDatei=fm=>fm.source_file?String(fm.source_file).split('/').pop():'';

// ---------- addresses inside the page ----------
// section key in the address (…~<key>) → prefix of the id on the page. «div», «gest», «part» and «reg»
// are older addresses; «div» opens the Angaben filtered to what deviates
const FP_SEC={fehlt:'fehlt',angaben:'angaben',div:'angaben',beilagen:'beilagen',umgang:'umgang',verfahren:'verfahren',
  recht:'recht',gest:'gest',part:'part',reg:'reg',aehnlich:'aehnlich',herkunft:'herkunft',formulare:'formulare',geprueft:'geprueft'};
// a link to a place or a filter of the page itself: a real address, handled without a redraw (wireFp)
const fpLink=(fm,sec,txt,cls)=>`<a class="${cls||'inl'}" href="#fields/${encodeURIComponent(fm.service_id)}/form-${encodeURIComponent(fm.id)}~${esc(sec)}" data-fp="${esc(sec)}" data-fid="${fm.id}">${txt}</a>`;
// open, in view, focused, marked for a moment; left out when Back returns to a remembered place
function fpZeig(id){
  if(comingBack()) return;
  setTimeout(()=>{const t=document.getElementById(id); if(!t) return;
    const d=t.tagName==='DETAILS'?t:t.querySelector(':scope>details'); if(d) d.open=true;
    t.scrollIntoView({behavior:MOTION}); focusIn(t);
    const z=t.querySelector(':scope>h2')||t; z.classList.add('flash'); setTimeout(()=>z.classList.remove('flash'),1600);},0);
}
// the address follows a jump or a filter without a redraw; a Formular and the Service it shares the
// page with are the same place for Back (pageKey)
function fpAdresse(sub){setSub(sub); _lastPage=pageKey();}

// ---------- what deviates, per Angabe ----------
// the key of one Angabe in an index of its Formular (also read by angaben.js)
function divKey(i){return (i.feld||'')+'|'+(i.teilfeld||'');}
// One index per Formular: «field|Teilfeld» → [{art, cat, ton, i}], from forms[].standard_divergenzen
// .angleichen (the same Angabe demanded differently elsewhere), the naming verdict of the Angabe itself
// (u.begriff) and forms[].konzepte.abweichungen (another element than the Vorschlag). cat is the
// category of the open points the entry belongs to, so a point leads to exactly its rows.
function fpIndex(fm){
  const ix={}, add=(feld,teilfeld,x)=>{const k=divKey({feld,teilfeld}); (ix[k]=ix[k]||[]).push(x);};
  ((fm.standard_divergenzen||{}).angleichen||[]).forEach(i=>add(i.feld,i.teilfeld,{art:i.art,cat:i.art==='pflicht_uneinheitlich'?'divergenz_offen':'divergenz',ton:tonOf('div',i.art),i}));
  unitsOf(fm).forEach(({d,u})=>{const b=u.begriff; if(!b||(b.klasse!=='variante'&&b.klasse!=='pruefen')) return;
    const art=b.klasse==='variante'?'variante':b.pruefart||'zuordnung';
    add(d.name,u===d?'':u.name,{art,cat:art==='zuordnung'?'zuordnung':'begriff',ton:tonOf('begriff',art),i:b});});
  const feld=Object.fromEntries((fm.data_fields||[]).map(d=>[d.id,d.name]));
  ((fm.konzepte||{}).abweichungen||[]).forEach(i=>add(feld[i.feld],i.teil,{art:'konzept',cat:'konzept',ton:'dec',i}));
  return ix;
}
// the entries of one Angabe / of a whole field, the Teilfelder included
const fpAbw=(ix,d,u)=>ix[d.name+'|'+(u&&u!==d?u.name:'')]||[];
const fpAbwFeld=(ix,d)=>[d,...(d.subfields||[])].flatMap(u=>fpAbw(ix,d,u).map(x=>Object.assign({u},x)));
// in a few words (the row) …
function fpKurz(x, mehrere){
  const i=x.i;
  if(x.art==='pflicht') return i.hier==='Pflicht'?'hier Pflicht, anderswo meist optional':'hier optional, anderswo meist Pflicht';
  if(x.art==='pflicht_uneinheitlich') return 'anderswo mal Pflicht, mal optional';
  if(x.art==='format') return 'andere Form als anderswo';
  if(x.art==='codeliste') return 'eigene Werte statt der eCH-Codes';
  if(x.art==='variante') return mehrere?'tragen nicht den einheitlichen Begriff':`einheitlicher Begriff: «${esc(i.vorschlag)}»`;
  if(x.art==='aufteilen') return mehrere?'fassen je mehrere Angaben zusammen':'fasst mehrere Angaben zusammen';
  if(x.art==='zuordnung') return 'Zuordnung zum Standard wird korrigiert';
  return '';
}
// the names of the data types in a finding («enum auf 26 Feldern») in the page's words
const fpTyp=s=>esc(String(s||'').replace(/(^|; |, )([a-z]+)(?= ·| auf |$)/g,(a,v,k)=>DFTYPE[k]?v+DFTYPE[k]:a));
// … and in full (the opened row): here against elsewhere
function fpLang(x){
  const i=x.i, m=/^(.*?) \([\d’'.]+ Angaben?\) (auf .*)$/.exec(String(i.andere||''));
  if(x.art==='pflicht'||x.art==='pflicht_uneinheitlich') return `hier ${esc(i.hier)}; ${esc(m?m[2]+': '+m[1]:i.andere)}`;
  if(x.art==='format'||x.art==='codeliste') return `${esc(lab(DIV_DE,x.art))}: hier «${fpTyp(i.hier)}», sonst ${fpTyp(i.andere)}`;
  if(x.art==='konzept'){const k=((KONZ||{}).konzepte||[]).find(c=>c.code===i.konzept);
    return `nutzt ${esc(String(i.element).replace(':',' · '))}; für dieselbe Angabe${k?` (${esc(k.label)}, ${esc(rolleLabel(i.rolle))})`:''} nutzen die meisten Formulare ${esc(String(i.vorschlag).replace(':',' · '))}`;}
  return fpKurz(x)+(i.grund?` — ${esc(i.grund)}`:'')+(i.vorbehalt?' (unter Vorbehalt: den Begriff legt der Kanton fest)':'');
}
// what is to be done, once per kind, below the opened row
const fpTun=L=>[...new Set(L.map(x=>x.art==='konzept'?'':x.i.aktion||(x.art==='variante'?'Die Dienststelle benennt das Feld im Formular um.':x.art==='aufteilen'?'Die Dienststelle teilt das Feld im Formular in einzelne Felder auf.':x.art==='zuordnung'?'Kein Fehler des Formulars: Die Databank korrigiert die Zuordnung.':'')).filter(Boolean))];

// ---------- the standard of an Angabe ----------
// state in words with the code behind it; tone = ton_map.ech of the exported state
const FP_ECH={zuordnung_falsch:'wird korrigiert',standard_ohne_elemente:'ganzer Standard',element_offen:'Element offen',standard_entwurf:'in Arbeit',standard_alt:'nicht mehr in Kraft'};
// an element name may break before a capital («socialAndOther|InsuranceIncome»)
const elBrk=s=>esc(s).replace(/([a-z])([A-Z])/g,'$1<wbr>$2');
// the canton's eSH draft of an Angabe: its code leads to the draft (title in the tooltip), the element follows
const fpEsh=x=>goLink('esh',x.code,`${esc(x.code)} <span class="ent">Entwurf</span>`,'eshb')
    .replace('<a ',`<a title="${esc('Entwurf des Kantons, kein offizieller eCH-Standard'+(x.titel?': '+x.titel:''))}" `)
  +(x.element?` <span class="fpcode">${elBrk(x.element)}</span>`:'');
function fpStd(u){
  const k=u.ech_state||'ungeprueft', t=tonOf('ech',k), e=u.ech;
  if(!e) return `<span class="fpst">${fpMark(t)}${k==='kein_standard'?'kein eCH-Standard':'noch nicht geprüft'}</span>`
    +(u.esh?' '+fpEsh(u.esh):'');
  return `<span class="fpst">${fpMark(t)}<a class="dlink lt" href="${esc(e.url)}" target="_blank" rel="noreferrer" title="${esc((e.standard_titel||'')+(e.status?' · Status: '+e.status:'')+' · '+tonLabel(t))}">${esc(e.standard)}</a></span>`
    +(e.element?` <span class="fpcode">${elBrk(e.element)}</span>`:'')+(FP_ECH[k]?` <span class="fpcode">${FP_ECH[k]}</span>`:'');
}
// a field made of Teilfelder: the standard belongs to each of them, so the row sums them up
function fpStdFeld(d){
  const S=d.subfields||[]; if(!S.length) return fpStd(d);
  const ok=S.filter(u=>tonOf('ech',u.ech_state)==='ok'), off=S.filter(u=>!ok.includes(u));
  const t=!off.length?'ok':off.some(u=>tonOf('ech',u.ech_state)==='dec')?'dec':'open';
  return `<span class="fpst">${fpMark(t)}${off.length?`${nf(ok.length)} von ${nf(S.length)} mit Standard`:S.length===1?'mit Standard':`alle ${nf(S.length)} mit Standard`}</span>`
    +(off.length?` <span class="fpcode">offen: ${esc(off.slice(0,3).map(u=>u.name).join(', '))}${off.length>3?` und ${nf(off.length-3)} weitere`:''}</span>`:'');
}

// ---------- the legal basis of a field ----------
// the state in words where no article is cited (d.basis_state, ton_map.basis)
// the short name of a state comes from labels.BASIS_TYP where it has one, so the row says what the
// list «Alle Formulare» and the method page say
const FP_BT=LAB.basis_typ||{}, FP_AUFGABE=FP_BT.aufgabe||'für die Aufgabe nötig';
const FP_BASIS={aufgabe:[FP_AUFGABE,'Keine Norm nennt diese Angabe ausdrücklich, aber ohne sie lässt sich die gesetzliche Aufgabe nicht erfüllen (KDSG Art. 4 Abs. 1 lit. b).'],
  art5_offen:[FP_AUFGABE+' — Grundlage nach KDSG Art. 5 noch offen','Die Angabe ist besonders schützenswert. Dafür genügt die Aufgabe allein nicht: Es braucht ein formelles Gesetz oder die Zustimmung der Person (KDSG Art. 5 Abs. 1). Diese Grundlage ist noch nicht benannt.'],
  ohne:[FP_BT.ohne||'ohne Grundlage','Weder eine Norm noch die Aufgabe verlangt diese Angabe. Sie darf nur freiwillig erhoben werden.'],
  offen:[FP_BT.offen||'Bedarf unklar','Keine Norm nennt diese Angabe. Die Databank hat geprüft, ob die Aufgabe sie braucht, und konnte es nicht entscheiden.'],
  zu_ermitteln:['noch zu ermitteln','Noch nicht nachgeschlagen. Das heisst nicht, dass es keine Grundlage gibt.']};
const fpBasisArt=d=>FP_BASIS[d.basis_state]?d.basis_state:'zu_ermitteln';
const artNr=b=>Number((/\d+/.exec(String(b.article_no||''))||[999])[0]);
// the citations of a field grouped by law: the law once, its articles as buttons that open the text
function fpBasis(d){
  const L=d.legal_basis||[];
  if(!L.length){const k=fpBasisArt(d);
    return `<button type="button" class="fpq" data-q="basis" aria-expanded="false">${fpMark(tonOf('basis',k))}${esc(FP_BASIS[k][0])}</button>`;}
  const by=new Map(); L.forEach((b,i)=>{const k=b.law_id; if(!by.has(k)) by.set(k,[]); by.get(k).push([b,i]);});
  return [...by.values()].map(A=>`<div class="fplaw">${A.sort((a,b)=>artNr(a[0])-artNr(b[0])).map(([b,i])=>`<button type="button" class="fpq" data-q="${i}" aria-expanded="false">${esc(artLabel(b.article_no))}</button>`).join(' ')} <span>${esc(((n)=>n.length<=14?n.replace(/ /g,'\u00a0'):n)(A[0][0].law_short||A[0][0].law_title))}</span></div>`).join('');
}
// the text of an article: full width, left-aligned, a long one folded to its first lines
const LW_LANG=900;
function fpText(b){
  const q=String(b.quote||''), nr=refNo(b.jurisdiction,b.sr_number,b.cantonal_ref,b.celex), lg=q.length>LW_LANG;
  return `<div class="lwt"><div class="lwh"><b>${esc(artLabel(b.article_no))}</b>${b.article_heading?` <span>${esc(b.article_heading)}</span>`:''}
      <span class="muted">— ${esc(b.law_title||b.law_short)}${nr?', '+esc(nr):''}</span> ${lawLink(b.law_id,b.article_id,'zum Gesetz ›','inl')}</div>
    ${q?`<blockquote class="quote lwq${lg?' zu':''}">«${esc(q)}»</blockquote>${lg?`<button type="button" class="lwm srcbtn">ganzen Artikel zeigen</button>`:''}`:'<p class="muted small">Der Wortlaut ist nicht erfasst.</p>'}
    <div class="small muted">${jur(b.jurisdiction)} ${unver(b.last_checked)} ${W_LAW[b.law_id]?standChip(b.law_id):''}</div></div>`;
}

// ---------- «Welche Angaben das Formular verlangt» ----------
const FP_REIHEN=40;   // rows shown before «alle Felder zeigen», on a Formular with more than FP_REIHEN+5 fields
// the rows a filter keeps: a category of the open points, «div» = everything that deviates
const FP_ZUSTAND={kein_standard:['kein_standard','standard_entwurf'],ech:['element_offen','ungeprueft'],echalt:['standard_alt']},
  FP_GRUND={ohne:'ohne',offen:'offen',ermitteln:'zu_ermitteln',sensibel_art5:'art5_offen'};
function fpTrifft(ix,d,key){
  if(!key) return true;
  if(key==='pflicht') return !!d.required;
  if(key==='schuetzenswert') return !!d.sensitive;
  if(FP_GRUND[key]) return !(d.legal_basis||[]).length&&fpBasisArt(d)===FP_GRUND[key];
  const U=(d.subfields||[]).length?d.subfields:[d];
  if(FP_ZUSTAND[key]) return U.some(u=>FP_ZUSTAND[key].includes(u.ech_state||'ungeprueft'));
  const A=fpAbwFeld(ix,d);
  return key==='div'?A.some(x=>x.cat!=='konzept'&&x.cat!=='zuordnung'):A.some(x=>x.cat===key);
}
// the name of a filter: a category of the open points has the name the list «Alle Formulare» gives it
// (fehltName, formulare.js); own words only for the filters that are no category. It stands after
// «N von M Feldern:» and among the chips in small letters, so a name that starts with a word other than
// a noun («Kein …», «Unklar, ob …», «Mal …») starts small; a noun keeps its capital
const fpKlein=t=>/^(Kein|Keine|Unklar|Anders|Mal|Nicht|Noch|Nur|Ohne|Ob|Weder)\b/.test(t)?t[0].toLowerCase()+t.slice(1):t;
const FP_FILTER=Object.assign({pflicht:'Pflichtfelder',div:'weicht ab',schuetzenswert:'besonders schützenswert',konzept:'anderes Element als die meisten Formulare'},
  Object.fromEntries(['divergenz','divergenz_offen','begriff','zuordnung','kein_standard','ech','echalt','ohne','offen','ermitteln','sensibel_art5'].map(k=>[k,fpKlein(fehltName(k))])));
// the deviations of a field in words: one line per kind, the Teilfelder named when they are few (a mapping the
// databank corrects stands in the column «Standard»)
function fpHinweise(ix,d){
  const G=new Map();
  fpAbwFeld(ix,d).filter(x=>x.art!=='konzept'&&x.art!=='zuordnung').forEach(x=>{const k=x.art+(x.art==='pflicht'?x.i.hier:''); if(!G.has(k)) G.set(k,[]); G.get(k).push(x);});
  const ord=x=>['act','dec','open','ok'].indexOf(x[0].ton);
  return [...G.values()].sort((a,b)=>ord(a)-ord(b)).map(L=>{const T=L.filter(x=>x.u!==d).map(x=>x.u.name), n=T.length;
    return `<div class="fphin">${fpMark(L[0].ton)}<span>${n?`<b>${n<=3?esc(T.join(', ')):pl(n,'Teilfeld','Teilfelder')}</b>: `:''}${fpKurz(L[0],n>1)}</span></div>`;}).join('');
}
function fpZeile(ix,d,i){
  const S=(d.subfields||[]).map(u=>u.name);
  return `<tr class="fpz" data-i="${i}"><td class="fpn"><button type="button" class="fpb" aria-expanded="false">${esc(d.name)}</button>
      <span class="fpcode">${S.length?pl(S.length,'Teilfeld','Teilfelder'):esc(lab(DFTYPE,d.data_type))}</span>${d.sensitive?` <span class="badge b-sens">⛨ ${esc(lab(SENS,d.sensitive))}</span>`:''}
      ${d.definition?`<div class="fpdef">${esc(d.definition)}</div>`:''}${S.length?`<div class="fpteile">${S.map(esc).join(' · ')}</div>`:''}${fpHinweise(ix,d)}</td>
    <td class="fpr">${d.required?'<b>Pflicht</b>':'<span class="muted">optional</span>'}</td>
    <td class="fps">${fpStdFeld(d)}</td><td class="fpg">${fpBasis(d)}</td></tr>`;
}
// the opened row: the Teilfelder one by one, or the single Angabe — with everything known about it
function fpEinzel(fm,ix,d){
  const S=d.subfields||[], alle=fpAbwFeld(ix,d), tun=fpTun(alle);
  const abw=L=>L.map(x=>`<div class="fphin">${fpMark(x.ton)}<span>${fpLang(x)}</span></div>`).join('');
  const typ=u=>{const e=u.ech; if(!e||!e.datatype) return '';
    const cl=(DATA.ech_codelists||{})[e.codelist_key||(e.standard+'|'+e.datatype)];
    return `<span class="edt${cl?' cl':''}">⟨${esc(e.datatype)}⟩</span>${cl?` <span class="small muted">Codeliste mit ${pl(cl.length,'Wert','Werten')}: ${esc(cl.slice(0,6).map(c=>c.value+(c.doc?' = '+c.doc:'')).join(' · '))}${cl.length>6?' …':''}</span>`:''}`;};
  // why an Angabe the register holds is not prefillable, by its party (the order of register_map.prefill_korrigieren)
  const VG=(DATA.vorbefuellung||{}).gruende||{};
  const regWarum=u=>{const pa=u.partei||{}, p=pa.status==='zugeordnet'?(fm.parteien||[]).find(x=>x.nr===pa.nr):null;
    if(!p) return 'führt diese Angabe; nicht vorbefüllbar, weil offen ist, ob sie der einreichenden Person gehört';
    if(p.rolle!=='gesuchsteller') return `führt diese Angabe; sie gehört zu «${esc(p.bezeichnung||rolleLabel(p.rolle))}», nicht zur einreichenden Person — nicht vorbefüllbar`;
    return `führt diese Angabe; nicht vorbefüllbar: ${esc(p.entitaet!=='natuerliche_person'?VG.partei_offen||'':VG.mehrdeutig||'')}`;};
  const reg=u=>u.register?`<span class="regc">↺ Einwohnerregister</span> <span class="small muted">${u.vorbefuellbar?'führt diese Angabe, vorbefüllbar':u.zeitbezug?'führt den heutigen Wert, gefragt ist ein früherer oder neuer':regWarum(u)}</span>`:'';
  const V=(d.allowed_values||[]).map(v=>esc(String(v)));
  const rows=S.length?`<div class="tscroll"><table class="ft fit fpteil"><thead><tr><th>Teilfeld</th><th>Standard</th><th>Bemerkung</th></tr></thead><tbody>${
      S.map(u=>`<tr><td><b>${esc(u.name)}</b></td><td>${fpStd(u)}<div>${typ(u)}</div></td><td>${abw(fpAbw(ix,d,u))}${reg(u)}</td></tr>`).join('')}</tbody></table></div>`:'';
  const own=S.length?(d.ech?fpRow('Standard des ganzen Feldes',`${fpStd(d)}`):''):fpRow('Datentyp beim Austausch',typ(d));
  return rows+`<dl class="fpdl">${fpRow('Was abweicht',abw(fpAbw(ix,d,d)))}${tun.length?fpRow('Was zu tun ist',tun.map(t=>`<div>${esc(t)}</div>`).join('')):''}
    ${fpRow('Werte zur Auswahl',fpMehr(V,12,' · ','Werte'))}${fpRow('Verlangte Form',d.format?esc(d.format):'')}${own}${S.length?'':fpRow('Register',reg(d))}
    ${fpRow('Rechtsgrundlage',(d.legal_basis||[]).length||!d.basis_begruendung?'':esc(d.basis_begruendung))}
    ${fpRow('Eingabefelder der Datei',(d.source_widgets||[]).length?`<span class="small">${d.source_widgets.slice(0,8).map(w=>esc(String(w))).join(' · ')}${d.source_widgets.length>8?' …':''}</span>`:'')}
    ${fpRow('Kennung',d.kennung?`<code class="kennc">${esc(d.kennung)}</code>`:'')}</dl>`;
}
function fpAngaben(fm){
  const D=fm.data_fields||[], id='angaben-'+fm.id;
  if(!D.length) return fpSec(id,'Welche Angaben das Formular verlangt',`<p>${fpMark('open')}Die Felder dieses Formulars sind noch nicht erfasst.</p>`);
  const ix=fpIndex(fm), st=fm.standard||{}, n=k=>D.filter(d=>fpTrifft(ix,d,k)).length;
  const chip=(k,l,c)=>c||!k?`<button type="button" class="tcat" data-filter="${k}" aria-pressed="false">${l} <b>${nf(c)}</b></button>`:'';
  return fpSec(id,'Welche Angaben das Formular verlangt',`<p class="fplead">${pl(D.length,'Feld','Felder')}${st.punkte?` mit zusammen ${pl(st.punkte,'Angabe','Angaben')}; ${st.mit_element===st.punkte?'alle':nf(st.mit_element)} davon ${plw(st.mit_element,'hat','haben')} ein ${term('ech-element','Element im eCH-Standard')}`:''}. Ein Klick auf den Namen zeigt die Einzelheiten, ein Klick auf den Artikel seinen Wortlaut.</p>
    <div class="fpfilter noprint" role="group" aria-label="Felder eingrenzen">${chip('','alle Felder',D.length)}${chip('pflicht','Pflichtfelder',n('pflicht'))}${chip('div','weicht ab',n('div'))}${chip('konzept',FP_FILTER.konzept,n('konzept'))}${chip('schuetzenswert','besonders schützenswert',n('schuetzenswert'))}<button type="button" class="tcat" data-extra hidden aria-pressed="true"></button></div>
    <table class="ft fpt" data-fid="${fm.id}"><thead><tr><th>Feld</th><th>Pflicht</th><th>Standard</th><th>Rechtsgrundlage</th></tr></thead><tbody>${D.map((d,i)=>fpZeile(ix,d,i)).join('')}</tbody></table>
    <button type="button" class="srcbtn fpalle noprint" hidden>alle ${nf(D.length)} Felder zeigen</button><p class="vh" role="status" aria-live="polite"></p>`);
}
// ---------- the Beilagen ----------
const OBLIG_RANG=['zwingend','bedingt','fakultativ','unbekannt'];
function fpBeilagen(fm){
  const B=(fm.beilagen||[]).slice(), id='beilagen-'+fm.id;
  if(!B.length) return fpSec(id,'Beilagen','<p class="fplead">Das Formular verlangt keine Beilage, soweit erfasst.</p>');
  const rk=b=>{const i=OBLIG_RANG.indexOf(b.obligatorium||'unbekannt'); return i<0?9:i;};
  B.sort((a,b)=>rk(a)-rk(b));
  const reg=b=>(b.register||[]).length?`<div class="small muted">im Register: ${b.register.map(r=>goLink('onceonly','r-'+r.register,esc(regName(r.register)),'dlink lt')).join(', ')}</div>`:'';
  const row=b=>`<tr><td><b>${esc(b.bezeichnung)}</b>${b.source==='dvsh'?' <span class="fpcode">nur im DVSH genannt</span>':''}</td>
    ${ob?`<td>${b.obligatorium&&b.obligatorium!=='unbekannt'?esc(lab(OBLIG_DE,b.obligatorium)):'<span class="muted">nicht erfasst</span>'}${b.bedingung?`<div class="small muted">${esc(b.bedingung)}</div>`:''}</td>`:''}
    <td>${b.halter&&b.halter!=='unbekannt'?esc(lab(HALTER_DE,b.halter)):'<span class="muted">nicht erfasst</span>'}${reg(b)}</td></tr>`;
  // where nothing is known about the obligation, one sentence says so instead of a column of «nicht erfasst»
  const ob=B.some(b=>(b.obligatorium&&b.obligatorium!=='unbekannt')||b.bedingung);
  const tab=L=>`<table class="ft fit fpbt"><thead><tr><th>Beilage</th>${ob?'<th>Verlangt</th>':''}<th>Wer sie hat</th></tr></thead><tbody>${L.map(row).join('')}</tbody></table>`;
  const N=12, nf_=B.filter(b=>b.fetchable).length;
  return fpSec(id,`Beilagen <span class="fpz0">${nf(B.length)}</span>`,`${nf_||!ob?`<p class="fplead">${[ob?'':'Ob sie zwingend sind, ist nicht erfasst.',nf_?`Bei ${pl(nf_,'Beilage','Beilagen')} liesse sich der Inhalt bei einer Behörde abrufen.`:''].filter(Boolean).join(' ')}</p>`:''}${tab(B.slice(0,B.length>N+2?N:B.length))}${
    B.length>N+2?gFolded(`weitere ${nf(B.length-N)} Beilagen`,tab(B.slice(N))):''}`);
}
// ---------- «Was fehlt oder abweicht» ----------
// one sentence per category of the open points (forms[].handlungsbedarf) and the place on the page
// that holds the detail: 'nur' = the table of the Angaben, filtered to exactly these rows
const FP_SATZ={
  divergenz:[n=>`${pl(n,'Angabe wird','Angaben werden')} hier anders verlangt als auf den übrigen Formularen.`,'nur'],
  begriff:[n=>`${pl(n,'Angabe trägt','Angaben tragen')} nicht den einheitlichen Begriff oder ${plw(n,'fasst','fassen')} mehrere Angaben zusammen.`,'nur'],
  ohne:[n=>`${pl(n,'Feld hat','Felder haben')} keine Rechtsgrundlage; ${plw(n,'es darf','sie dürfen')} nur freiwillig erhoben werden.`,'nur'],
  veraltet:[(n,i)=>`Die Datei ist vielleicht nicht mehr die geltende Ausgabe${i.detail?': '+esc(String(i.detail).replace(/^evtl\. veraltet — /,'')):'.'}`,'herkunft'],
  kein_standard:[n=>`Für ${pl(n,'Angabe','Angaben')} gibt es keinen geltenden eCH-Standard.`,'nur'],
  divergenz_offen:[n=>`Bei ${pl(n,'Angabe','Angaben')} ist nicht festgelegt, ob sie Pflicht ${plw(n,'ist','sind')}: die Formulare machen es verschieden.`,'nur'],
  offen:[n=>`Bei ${pl(n,'Feld','Feldern')} liess sich nicht entscheiden, ob die Aufgabe ${plw(n,'es','sie')} braucht.`,'nur'],
  dsfa:[(n,i)=>`Ob eine Datenschutz-Folgenabschätzung nötig ist, ist nicht entschieden${i.detail?` (${esc(i.detail)})`:''}.`,'umgang'],
  // the partner of a pair (fxPunkte) carries no text of its own: the undecided similar Formulare are named,
  // each a link (their titles can be the same), and that the point counts on them (n 0 here, as in the list)
  dup:[(n,i,fm)=>{const U=i.partner?(fm.similar||[]).filter(x=>!x.verdict):[];
    const nm=x=>{const f=formById[x.form_id]; return f?formLink(f.service_id,f.id,esc(x.titel)):esc(x.titel);};
    return U.length>1?`Sehr ähnliche Formulare bestehen: ${U.map(nm).join(' · ')} (gezählt bei diesen Formularen, nicht hier).`
      :`Ein sehr ähnliches Formular besteht: ${U.length?nm(U[0])+' (gezählt beim anderen Formular des Paars)':esc(i.detail)}.`;},'aehnlich'],
  ermitteln:[n=>`Für ${pl(n,'Feld','Felder')} ist die Rechtsgrundlage noch zu ermitteln.`,'nur'],
  sensibel_art5:[n=>`Für ${pl(n,'besonders schützenswertes Feld','besonders schützenswerte Felder')} ist die Grundlage nach KDSG Art. 5 noch nicht benannt.`,'nur'],
  zweck:[()=>'Der Zweck des Formulars ist nicht erfasst.',''],
  empf:[()=>'Ob die Daten weitergegeben werden und an wen, ist nicht erfasst.','umgang'],
  ech:[n=>`Bei ${pl(n,'Feld','Feldern')} ist der eCH-Standard noch offen.`,'nur'],
  echalt:[n=>`${pl(n,'Angabe stützt','Angaben stützen')} sich auf einen eCH-Standard, der nicht mehr in Kraft ist.`,'nur'],
  zuordnung:[n=>`Bei ${pl(n,'Angabe','Angaben')} korrigiert die Databank die Zuordnung zum eCH-Standard.`,'nur'],
  rechtsmittel:[()=>'Welches Rechtsmittel gilt, ist nicht bestimmt.','verfahren'],
  rechtsmittel_default:[()=>'Das Rechtsmittel ist die allgemeine Regel; ob ein Fachgesetz vorgeht, ist nicht geprüft.','verfahren'],
  entscheid_art:[()=>'Womit das Verfahren endet, liess sich nicht belegen.','verfahren'],
  'keine-felder':[()=>'Die Felder dieses Formulars sind noch nicht erfasst.',''],
  pruefung_faellig:[()=>'Die Databank muss nachsehen, ob ihre Kopie noch die geltende Fassung ist; das ist kein Befund über das Formular.','geprueft']};
// the hurdles (forms[].blockers) in words; «Einreichungsweg nicht erfasst» is no hurdle but an unknown and stands apart
const FP_HUERDE={'kein Online-Kanal':'laut DVSH kein Online-Formular als Weg','Unterschrift':'Unterschrift von Hand','Quelle nicht befüllbar':'PDF ohne ausfüllbare Felder','eCH-Abdeckung < 50%':'weniger als die Hälfte der Angaben mit Standard'};
const FP_WEG_OFFEN='Einreichungsweg nicht erfasst';
const FP_WER={act:'Dienststelle',dec:'Kanton',open:'Databank',ok:'geklärt'};
// the text of the file behind «handschriftlich» (forms[].signature_evidence «PDF-Text: «…»»), cleaned of
// fill-in lines (dots, underscores) and repeated words; '' where what is left is no complete phrase about
// the signature: a cut start or end, a split word, no word of signing, or too long for one line. Without
// a closing mark only a label counts: its words in small letters are articles, prepositions, conjunctions
// or the adjective of the noun that follows («der verantwortlichen Person»)
const SIG_KLEIN=new Set('der die das des dem den ein eine eines einer und oder sowie bzw. bzw mit von vom zum zur für auf aus bei an am im in zu ggf. evtl.'.split(' ')),
  SIG_ENDE=new Set([...SIG_KLEIN,'dass','durch','hiermit','deren','dessen','seiner','ihrer','seines','ihres']),
  SIG_KURZ=new Set([...SIG_KLEIN,...'um ab ob so da wo es er sie ihr wir ich man mir als ist hat ja nie neu bis per pro nur wie was uns'.split(' ')]);
function fpSigSatz(e){
  const m=/^PDF-Text:\s*«(.*)»\s*$/.exec(String(e||'')); if(!m) return '';
  const t=m[1].replace(/[.…_]{2,}/g,' ').replace(/(^|\s)[.…_](?=\s|$)/g,' ').replace(/\s+/g,' ').trim()
    .replace(/(^|\s)(\S.*?)(?:\s+\2)+(?=\s|$)/g,'$1$2').replace(/^\d+\.?\s+/,'').replace(/\s+([:,])/g,'$1');
  const W=t.split(' ').map(w=>w.replace(/[,:;]+$/,'')).filter(w=>/[a-zäöüß]/i.test(w));
  const label=W.every((w,i)=>!/^[a-zäöüß]/.test(w)||SIG_KLEIN.has(w)||(/(e|en|er|es|em)$/.test(w)&&/^[A-ZÄÖÜ]/.test(W[i+1]||'')));
  const ende=(W[W.length-1]||'').split('/').every(w=>SIG_ENDE.has(w)), offen=(t.match(/\(/g)||[]).length!==(t.match(/\)/g)||[]).length;
  // only the signature line itself: the noun «Unterschrift» as a label, never a sentence about signing
  // («bestätigen mit Ihrer Unterschrift»), a negation, an expired signature, the person who signs
  // («Name des Unterzeichnenden») or an attachment that is to be signed
  return /^[A-ZÄÖÜ(]/.test(t)&&!/-$/.test(t)&&!offen&&t.length<=120&&/(?:^|[^a-zäöüß])Unterschrift|Originalunterschrift/.test(t)
    &&!/\b(?:nicht|kein|keine|keinen|erloschene[nr]?|bestätigen|bestätigt|beantragt|wird|werden)\b|\bmit\s+(?:\S+\s+)?(?:Stempel\/)?Unterschrift/i.test(t)
    &&!W.some(w=>/^[A-Za-zÄÖÜäöü]$/.test(w)||(/^[a-zäöü]{2,3}$/.test(w)&&!SIG_KURZ.has(w)))&&!ende
    &&(/[.:?!)]$/.test(t)||label)?t:'';
}
// the evidence of the signature as found, for «Herkunft»: the text of the file verbatim, a field in words
const FP_SIG_BELEG={'Signaturfeld im Feldmodell':'ein Unterschriftsfeld unter den erfassten Feldern','digitales /Sig-Feld im PDF':'ein Feld für die digitale Unterschrift im PDF'};
function fpSigBeleg(e){
  const m=/^PDF-Text:\s*(«.*»)\s*$/.exec(String(e||''));
  return m?`im Text der Datei: <span data-wortlaut>${esc(m[1])}</span>`:esc(FP_SIG_BELEG[e]||e||'');
}
// the points to correct on services.sh.ch (services[].portal_korrekturen) stand with the red ones
const fpKorr=s=>(s.portal_korrekturen||[]).length?`<li>Auf services.sh.ch ist etwas zu korrigieren:<ul class="fpkorr">${s.portal_korrekturen.map(k=>korrekturZeile(k,false)).join('')}</ul></li>`:'';
function fpFehlt(s,fm,mitKorr){
  // the points as the list «Alle Formulare» counts them (formulare.js fxPunkte): the due check of the
  // edition and the partner of a similar pair included, so both pages show the same figures
  const P=fxPunkte(fm), korr=mitKorr?fpKorr(s):'';
  const li=i=>{const z=FP_SATZ[i.cat], txt=z?z[0](i.n,i,fm):`${esc(todoCat(i.cat)[1])}: ${esc(i.detail||nf(i.n))}`, sec=z?z[1]==='nur'?'nur-'+i.cat:z[1]:'';
    return `<li>${txt}${sec?' '+fpLink(fm,sec,'ansehen ›'):''}</li>`;};
  const grp=['act','dec','open'].map(t=>{const L=P.filter(i=>itemTon(i)===t).map(li).join('')+(t==='act'?korr:'');
    return L?`<div class="fprow"><dt title="${esc(tonTip(t))}">${fpMark(t)}${FP_WER[t]}</dt><dd><ul class="fpoff">${L}</ul></dd></div>`:'';}).join('');
  const H=(fm.blockers||[]).filter(b=>b!==FP_WEG_OFFEN), weg=(fm.blockers||[]).includes(FP_WEG_OFFEN);
  // the hurdle «Unterschrift» with the text of the file that shows it, where that is a clean phrase
  // (the evidence as found stands under «Herkunft»)
  const hu=b=>{const q=b==='Unterschrift'?fpSigSatz(fm.signature_evidence):'';
    return (FP_HUERDE[b]||blockerLabel(b))+(q?` <span class="muted small">(Beleg im PDF: «<span data-wortlaut>${esc(q)}</span>»)</span>`:'');};
  return fpSec('fehlt-'+fm.id,'Was fehlt oder abweicht',(grp?`<dl class="fpdl">${grp}</dl>`:`<p class="fplead">${fpMark('ok')}Nichts: kein offener Punkt auf diesem Formular.</p>`)
    +(H.length||weg?`<p class="fplead fphuerde"><b>Was ein Verfahren ohne Papier verhindert:</b> ${H.map(hu).join(' · ')}${H.length?'.':''}${weg?`${H.length?' ':''}Ob ein Weg online besteht, ist nicht erfasst.`:''}</p>`:''));
}
// ---------- «Umgang mit den Daten» ----------
// the recipients: each once, with the article that names them
function fpEmpf(fm){
  const E=fm.disclosures||[], by=new Map();
  E.forEach(e=>{if(!by.has(e.empfaenger)) by.set(e.empfaenger,e);});
  if(!by.size) return 'Keine Bekanntgabe erfasst.';
  // the article as a link to its text where the databank holds the law (artRef, recht.js)
  const L=[...by.values()].map(e=>`${esc(e.empfaenger)} <span class="fpcode">${artRef(e.sr_number,e.article_no,esc(`${artLabel(e.article_no)} ${e.short_title||''}`.trim()),'lart')}${e.mode==='systematisch'?', regelmässig':''}</span>`);
  return fpMehr(L,6,'<br>','Empfänger');
}
function fpRegeln(fm,cats){
  const ids=new Set((fm.data_fields||[]).flatMap(d=>(d.legal_basis||[]).map(b=>b.law_id)));
  const A=(DATA.datenhandhabung||[]).filter(r=>(r.scope==='sektoral'&&ids.has(r.law_id))||(r.scope==='besonders_schuetzenswert'&&cats.length&&(!r.sensitive_category||cats.includes(r.sensitive_category))));
  // federal rules for besonders schützenswerte Daten bind the federal bodies, not the canton's
  // (bindet, recht.js): they stand apart, for comparison
  const R=A.filter(r=>bindet(r)!=='bund'), BU=A.filter(r=>bindet(r)==='bund');
  if(!A.length) return '';
  const row=r=>`<tr><td>${esc(lab(ASPECT,r.aspect))}</td><td>${esc(r.summary)}${r.quote?`<details class="qd"><summary>Wortlaut</summary><blockquote class="quote">«${esc(r.quote)}»</blockquote></details>`:''}</td><td><span class="nowrap">${esc(artLabel(r.article_no))}</span> ${lawLink(r.law_id,null,esc(r.short_title||r.law_title),'dlink lt')}</td></tr>`;
  const tab=L=>`<table class="ft fit fprg"><thead><tr><th>Wofür</th><th>Regel</th><th>Artikel</th></tr></thead><tbody>${L.map(row).join('')}</tbody></table>`;
  const n=R.filter(r=>r.scope==='sektoral').length, g=R.length-n;
  return (R.length?gFolded([n?pl(n,'Regel','Regeln')+' aus den Gesetzen dieses Formulars':'',g?`${n?nf(g):pl(g,'Regel','Regeln')} für besonders schützenswerte Daten`:''].filter(Boolean).join(', '),tab(R)):'')
    +(BU.length?gFolded(`Zum Vergleich: ${pl(BU.length,'Regel','Regeln')} des Bundes — sie binden die Organe des Kantons nicht`,tab(BU)):'');
}
function fpUmgang(fm){
  const S=(fm.data_fields||[]).filter(d=>d.sensitive), cats=[...new Set(S.map(d=>d.sensitive))];
  const T=fm.retention||[], E=fm.retention_decisions||[], std=((DATA.texte||{}).aufbewahrung_standard||{}).text||'';
  const ds=(fm.handlungsbedarf||[]).find(i=>i.cat==='dsfa');
  return fpSec('umgang-'+fm.id,'Umgang mit den Daten',`<dl class="fpdl">
    ${fpRow('Besonders schützenswert',S.length?cats.map(c=>`<div><span class="badge b-sens">⛨ ${esc(lab(SENS,c))}</span> ${fpMehr(S.filter(d=>d.sensitive===c).map(d=>esc(d.name)),8,' · ','Felder')}</div>`).join(''):'Keine Angabe dieser Art erfasst.')}
    ${fpRow('Folgenabschätzung',fm.dsfa_status?esc(fm.dsfa_status):ds?`${fpMark(tonOf('dsfa','indiziert'))}Der Kanton entscheidet, ob eine Datenschutz-Folgenabschätzung nötig ist: ${esc(ds.detail)}.`:'')}
    ${fpRow('Aufbewahrung',T.length||E.length?T.map(t=>`<div>${retLine(t)}</div>`).join('')+E.map(d=>`<div>Entscheid des Kantons: <b>${esc(String(d.duration_value||''))} ${esc(d.duration_unit||'')}</b> ${esc(fmtTrigger(d.trigger_event))} — ${esc(d.basis||'')}</div>`).join('')
      :`Keine eigene Frist: nicht länger aufbewahren, als es der Zweck erfordert (${artRef('174.100','Art. 4','KDSG Art.&nbsp;4','lart')}).${std?gFolded('Registratur und Staatsarchiv',`<span class="small">${esc(std)}</span>`):''}`)}
    ${fpRow('Weitergabe',fpEmpf(fm))}
    ${fpRow('Besondere Regeln',fpRegeln(fm,cats))}
    ${fpRow('Für alle Formulare',`${goLink('rules','','Regeln für den Umgang mit Personendaten ›','inl')}`)}</dl>`);
}
// ---------- «Verfahren und Ergebnis» ----------
// what the Verfahren returns, with the source of that statement
function fpErgebnis(out){
  if(out.entscheid_art==='unbekannt') return `${fpMark('open')}nicht belegbar <span class="muted small">(${esc(lab(LAB.entscheid_geprueft||{},out.beleg_quelle||'dvsh'))})</span>`;
  return `<b>${esc(lab(OUTCOME_DE,out.entscheid_art))}</b>${out.ergebnis_dokument?`: «${esc(out.ergebnis_dokument)}»`:''} <span class="muted small">(${esc(lab(LAB.entscheid_beleg||{},out.beleg_quelle||'dvsh'))})</span>`;
}
// the remedy against the decision: the provision the cited law holds itself, or the VRG's general rule —
// always labelled which, and why nothing is stated where nothing is
function rechtsmittelLine(out){
  const r=out.rechtsmittel, K=k=>tonOf('rechtsmittel',k);
  const verm=out.rechtsmittel_verdikt?`<details class="qd"><summary>Prüfvermerk</summary><blockquote class="quote">${esc(out.rechtsmittel_verdikt)}</blockquote></details>`:'';
  if(!r){
    if(out.entscheid_art==='kein_entscheid') return `${fpMark(K('bestaetigt'))}keines — das Verfahren endet ohne anfechtbare Verfügung (Meldung)`;
    const k=out.rechtsmittel_status; if(!k) return '';
    if(k==='entscheidart_offen') return `${fpMark(K(k))}offen, solange nicht belegt ist, womit das Verfahren endet${verm}`;
    const lv=(out.gesetzesebenen||[]).map(x=>lab(LAB.ebene||{},x));
    return `${fpMark(K(k))}${esc(lab(RM_STATUS,k))}${lv.length?` <span class="muted small">Der Entscheid stützt sich auf ${esc(lv.join(' und '))}.</span>`:''}${verm}`;
  }
  const nr=refNo(r.jurisdiction_level,r.sr_number,r.cantonal_ref,r.celex), dflt=out.rechtsmittel_status==='default_allgemein';
  const was=r.rechtsmittel_art==='verweis'?`Rechtsmittel nach ${esc(r.instanz||'dem verwiesenen Erlass')}`
    :`<b>${esc(lab(RM_DE,r.rechtsmittel_art))}</b>${r.instanz?' an '+esc(r.instanz):''}${r.frist_tage?` innert <b>${r.frist_tage} Tagen</b>`:', Frist im Gesetz nicht beziffert'}`;
  const stand=r.scope==='allgemein'?(dflt?'allgemeine Regel; ob ein Fachgesetz vorgeht, ist nicht geprüft':'allgemeine Regel; geprüft, kein Fachgesetz geht vor'):'Regel aus dem Fachgesetz'+(r.gilt_fuer?', gilt für: '+r.gilt_fuer:'');
  const cands=(out.rechtsmittel_kandidaten||[]).filter(k=>!(r.scope==='sektoral'&&k.id===out.rechtsmittel_regel_id));
  return `${was} <div class="small">${fpMark(K(dflt?'default_allgemein':'bestaetigt'))}${esc(artLabel(r.article_no))} ${esc(r.short_title||r.law_title||'')}${nr?` (${esc(nr)})`:''} — ${esc(stand)}</div>
    <details class="qd"><summary>Wortlaut</summary><blockquote class="quote">«${esc(r.quote||'')}»${r.frist_quote?`<br>Frist${r.frist_article_no?' ('+esc(artLabel(r.frist_article_no))+')':''}: «${esc(r.frist_quote)}»`:''}${r.hinweis?`<br>${esc(r.hinweis)}`:''}</blockquote></details>${verm}${
    cands.length?`<details class="qd"><summary>${pl(cands.length,'weitere Regel','weitere Regeln')} in den Gesetzen dieses Formulars</summary>${cands.map(k=>`<p class="small"><b>${esc(lab(RM_DE,k.rechtsmittel_art))}</b>${k.instanz?' an '+esc(k.instanz):''}${k.frist_tage?', '+k.frist_tage+' Tage':''} — ${esc(artLabel(k.article_no))} ${esc(k.short_title||k.law_title||'')}${k.gilt_fuer?', gilt für: '+esc(k.gilt_fuer):''}${k.hinweis?` (${esc(k.hinweis)})`:''}</p><blockquote class="quote">«${esc(k.quote||'')}»</blockquote>`).join('')}</details>`:''}`;
}
// fm = the Formular whose result stands here; without it the rows that hold for the whole Service
function fpVerfahren(s,fm,id){
  const dv=s.dvsh||{}, V=dvPick(s,'voraussetzungen').filter(x=>typeof x==='string'),
    U=dvPick(s,'unterlagen').map(u=>typeof u==='string'?{title:u}:u), A=dvPick(s,'ablauf').map(a=>typeof a==='string'?{title:a}:a);
  const wert=k=>{const t=dvWert(dv[k]), c=dvCut(dv,k); return t||c?esc(t)+c:'';};
  const erg=fm&&fm.outcome&&fm.outcome.entscheid_art, rm=fm&&fm.outcome?rechtsmittelLine(fm.outcome):'', ko=wert('gebuehren'), da=wert('bearbeitungsdauer');
  // what nobody has recorded is said once, not row by row
  const leer=[(fm?!erg:(formsByService[s.id]||[]).length&&!formsByService[s.id].some(f=>f.outcome&&f.outcome.entscheid_art))?'Ergebnis':'',fm&&!rm?'Rechtsmittel':'',ko?'':'Kosten',da?'':'Dauer'].filter(Boolean);
  const mehrere=(formsByService[s.id]||[]).length>1;
  return fpSec(id,fm?'Verfahren und Ergebnis':'Verfahren',`${dv.kurzbeschreibung?`<p class="fplead">${esc(dv.kurzbeschreibung)}</p>`:''}<dl class="fpdl">
    ${erg?fpRow('Ergebnis',fpErgebnis(fm.outcome)):''}${fpRow('Rechtsmittel',rm)}${fpRow('Kosten',ko)}${fpRow('Dauer',da)}${fpRow('Fristen',wert('fristen'))}
    ${fpRow('Voraussetzungen',V.length?V.length===1?esc(V[0]):gFolded(pl(V.length,'Punkt','Punkte'),`<ul class="fpli">${V.map(v=>`<li>${esc(v)}</li>`).join('')}</ul>`):'')}
    ${fpRow('Ablauf',A.length?gFolded(pl(A.length,'Schritt','Schritte'),`<ol class="fpli">${A.map(a=>`<li><b>${esc(a.title||a.titel||'')}</b>${(a.description||a.text)?` <span class="muted">${esc(a.description||a.text)}</span>`:''}</li>`).join('')}</ol>`):'')}
    ${fpRow(s.dvsh?'Unterlagen laut DVSH':'Unterlagen laut SHEP',U.length?gFolded(pl(U.length,'Eintrag','Einträge'),`<ul class="fpli">${U.map(u=>`<li><b>${esc(u.title||u.titel||u.name||'')}</b>${(u.hint||u.detail)?` <span class="muted">${esc(u.hint||u.detail)}</span>`:''}</li>`).join('')}</ul>`):'')}
    ${fpRow('Beschreibung',dv.beschreibung?gFolded('Text aus dem DVSH',`<div class="dvdesc">${esc(String(dv.beschreibung).trim())}</div>`):'')}
    ${fpRow('Nicht erfasst',leer.length?`<span class="muted">${leer.join(', ')}</span>`:'')}
    ${fpRow('Quelle',s.dvsh?`DVSH, das Dienstleistungsmodell des Kantons${dv.version?', Version '+esc(String(dv.version)):''}${fm&&mehrere?'. Kosten, Dauer und Ablauf gelten für den ganzen Service':''}.`:s.shep?'SHEP-Portal; im DVSH steht der Service nicht.':'')}</dl>`);
}
// ---------- «Recht» ----------
// the level of a law the DVSH names in free text («Art. 3 GesG», a rechtsbuch link …) is read from
// evidence only — the host of its source, an SR/SHR number, a title that names its own level, a short
// title the databank knows — never guessed: «Verordnung über …» alone stays open
const LAWJUR=(()=>{const m={};(DATA.laws||[]).forEach(l=>{
  const add=s=>{s=(s||'').trim(); if(s.length>=2&&s.length<=24&&!/;/.test(s)) m[s.toLowerCase()]=l.jurisdiction_level;};
  add(l.short_title); const ab=(l.title||'').match(/\(([^)]{2,24})\)/); if(ab) add(ab[1]);});return m;})();
// every candidate short title: each abbreviation in brackets plus the last word («Art. 3 GesG» → GesG)
const abbrsOf=label=>{const out=[...String(label||'').matchAll(/\(([^)]{2,24})\)/g)].map(m=>m[1]);
  const t=String(label||'').trim().split(/\s+/).pop(); if(t) out.push(t); return out;};
function jurOfRef(l){
  const url=l.url||'', label=l.label||l.titel||'';
  if(/rechtsbuch\.sh\.ch/.test(url)||/\bSHR\b/.test(label)||/^kantonale?s?\b/i.test(label)) return 'cantonal';
  if(/(^|\.)admin\.ch/.test(url)||/\bSR\s?\d/.test(label)
     ||/^(bundesgesetz|bundesverfassung|bundesbeschluss|bundesratsbeschluss)\b/i.test(label)) return 'federal';
  if(/^(interkantonale?s?|konkordat)\b/i.test(label)) return 'interkantonal';
  if(/(^|[\/.])eur-lex\.europa\.eu|(^|[\/.])data\.europa\.eu|(^|[\/.])publications\.europa\.eu/.test(url)
     ||/^(verordnung|durchführungsverordnung|delegierte verordnung|richtlinie|beschluss)\s*\((eu|eg|ewg)\)/i.test(label)) return 'eu';
  for(const a of abbrsOf(label)){const j=LAWJUR[a.toLowerCase()]; if(j) return j;}
  return null;
}
// the laws the DVSH names for the Service, each once: {t title, n number, u url, j level}
function dvGesetze(dv){
  if(!dv) return [];
  const out=[], seen=new Set(), add=x=>{const k=(x.n||x.t).toLowerCase(); if(seen.has(k)) return; seen.add(k); out.push(x);};
  // a bare host («www.rechtsbuch.sh.ch») is completed; a value that is no URL («<UNKNOWN>») is no link
  const url=u=>{u=String(u||'').trim(); if(/^www\./i.test(u)) u='https://'+u; return /^https?:\/\//i.test(u)?u:'';};
  dvList(dv.recht_kantonal).forEach(l=>{const n=l.ssr||l.ssr_nummer; add({t:l.titel||n||'',n:n||'',u:n?`https://rechtsbuch.sh.ch/app/de/texts_of_law/${n}`:'',j:'cantonal'});});
  // an article («Art. 3 GesG») inherits the level of the titled entry of the same abbreviation in the list
  const refs=dvList(dv.recht_bund), local={};
  refs.forEach(l=>{const j=jurOfRef(l); if(j) abbrsOf(l.label||l.titel||'').forEach(a=>{local[a.toLowerCase()]=j;});});
  refs.slice().sort((a,b)=>(b.url?1:0)-(a.url?1:0)).forEach(l=>{const t=l.label||l.titel||''; if(!t) return;
    add({t,n:l.sr||'',u:url(l.url),j:jurOfRef(l)||abbrsOf(t).map(a=>local[a.toLowerCase()]).find(Boolean)||null});});
  return out;
}
// law → article → fields, for one Formular or all of a Service; grouped by the law itself, because two
// laws can share an abbreviation («LwG»)
function fpRechtModell(forms){
  const L=new Map();
  forms.forEach(fm=>(fm.data_fields||[]).forEach(d=>(d.legal_basis||[]).forEach(b=>{
    if(!L.has(b.law_id)) L.set(b.law_id,{b,arts:new Map(),f:new Set()});
    const g=L.get(b.law_id); g.f.add(d);
    if(!g.arts.has(b.article_id)) g.arts.set(b.article_id,{b,namen:new Set()});
    g.arts.get(b.article_id).namen.add(d.name);})));
  return [...L.values()].sort((a,b)=>b.f.size-a.f.size||String(a.b.law_title).localeCompare(String(b.b.law_title),'de'));
}
// every law the DVSH names for the Service, verbatim with its link and level — the DVSH is the
// authoritative source; an entry a databank law also covers is marked, never left out
function fpDvsh(dv,auch){
  const li=x=>`<li>${x.u?`<a class="dlink lt" href="${esc(x.u)}" target="_blank" rel="noreferrer">${esc(x.t)} ↗</a>`:esc(x.t)}${x.n&&x.n!==x.t?` <span class="fpcode">${x.j==='federal'?'SR':'SHR'} ${esc(x.n)}</span>`:''} <span class="fpcode">${x.j?esc(lab(JUR_DE,x.j)):'Ebene nicht belegt'}${auch(x)?' · auch in der Databank':''}</span></li>`;
  const N=12, L=dv.length>N+2?dv.slice(0,N):dv;
  return `<div class="fpdvg"><b>Rechtsgrundlage des Services laut DVSH</b> <span class="muted">${pl(dv.length,'Eintrag','Einträge')}</span><ul class="fpli">${L.map(li).join('')}</ul>${
    dv.length>L.length?gFolded(`weitere ${nf(dv.length-N)} Einträge`,`<ul class="fpli">${dv.slice(N).map(li).join('')}</ul>`):''}</div>`;
}
// a law title without its date and its brackets («Verkehrsversicherungsverordnung vom 20. November 1959 (VVV)»)
const lwDatum=t=>String(t||'').replace(/\s+vom\s+\d{1,2}\.\s*\S+\s+\d{4}/g,'');
const lwOhne=t=>lwDatum(t).replace(/\s*\([^)]*\)/g,'').trim();
// every name of a databank law: short title, title without brackets, each name in its brackets
const lwNamen=b=>[b.law_short,lwOhne(b.law_title),...[...String(b.law_title||'').matchAll(/\(([^)]+)\)/g)].flatMap(m=>m[1].split(/,\s*/))].filter(Boolean);
// the words that carry the subject of a title, without abbreviations, filler words and the kind of act
// («Verkehrsregelnverordnung» → verkehrsregeln); two titles of one law share at least one of them
const LW_LEER=/^(verordnung|gesetz|bundesgesetz|kantonale[snr]?|schweizerische[snr]?|eidgenössische[snr]?|kanton|kantons|schaffhausen|bundesrecht|anhang|über|und|oder|die|der|das|den|dem|des|zum|zur|von|vom|für|mit|bei|eine[snr]?|sowie|gegen)$/;
const lwStaemme=t=>lwDatum(t).replace(/(^|[\s,])(Art\.|§)\s.*$/,'').split(/[^A-Za-zÄÖÜäöüéèàß]+/)
  .filter(w=>(w.match(/[A-ZÄÖÜ]/g)||[]).length<2).map(w=>w.toLowerCase()).filter(w=>w.length>=4&&!LW_LEER.test(w))
  .map(w=>w.replace(/(verordnung|gesetzbuch|gesetz|ordnung)$/,'').replace(/s$/,'')).filter(w=>w.length>=4);
const lwArt=t=>/verordnung/i.test(lwOhne(t))?'V':/gesetz/i.test(lwOhne(t))?'G':'';
// a title compared without the words that only name its level («Schweizerisches …», «Kantonales …»,
// «… des Kantons Schaffhausen») and without a footnote mark at its end («…(PAVO)1»); those words are
// evidence of the level where the DVSH gives none
const LW_EBENE=/^(?:Kantonale[rs]?|Schweizerische[rs]?)\s+|\s+(?:des Kantons|im Kanton|Kanton) Schaffhausen\b/g;
const lwNorm=t=>String(t||'').trim().replace(/([A-Za-zÄÖÜäöüß)])\d{1,2}$/,'$1').replace(LW_EBENE,' ').trim();
const lwEbene=t=>/^Kantonale[rs]?\s|\s(?:des Kantons|im Kanton|Kanton) Schaffhausen\b/.test(String(t||'').trim())?'cantonal'
  :/^Schweizerische[rs]?\s/.test(String(t||'').trim())?'federal':null;
// the number of a databank law at its level: SR for the Bund, SHR (cantonal_ref) or SR for the canton
const lwNummern=b=>(b.jurisdiction==='cantonal'?[String(b.cantonal_ref||'').replace(/^SHR\s*/,''),b.sr_number]:[b.sr_number]).filter(Boolean);
let _fpArt={};   // the articles of the section «Recht» as drawn: id → citation, for the buttons that open the text
function fpRecht(s,forms,id){
  const M=fpRechtModell(forms), nA=M.reduce((a,g)=>a+g.arts.size,0), dv=dvGesetze(s.dvsh);
  M.forEach(g=>g.arts.forEach((a,k)=>{_fpArt[k]=a.b;}));
  const ohneLeer=x=>String(x).toLowerCase().replace(/\s+/g,''), kenn=b=>[b.sr_number,b.law_short,b.law_title].filter(Boolean).map(ohneLeer);
  // a DVSH entry names a databank law: the same number at the same level, the same title, or its
  // short title. The last word counts as a short title only where it is one: the whole label, after
  // «Art.»/«§», or a word with two capitals («Gebühren… zum Wasserwirtschaftsgesetz» names another law)
  const kurz=t=>{const W=String(t||'').trim().split(/\s+/), w=W[W.length-1]||'', B=[...String(t||'').matchAll(/\(([^)]{2,24})\)/g)].map(m=>m[1]);
    return W.length===1||/^(Art\.|§)/.test(W[0])||(w.match(/[A-ZÄÖÜ]/g)||[]).length>=2?[...B,w]:B;};
  // beyond the full title and the number: a name of the law (title without date and brackets, short
  // title, a name in its brackets), or the same subject words, kind of act and numbers — both only at
  // the same level where both levels are known. A short title alone counts only where the entry's own
  // title does not name another law («Verordnung über das Strassenverkehrswesen (VVV)» is not the VVV)
  // Titles are compared without their level words (lwNorm); a databank name loses its level word only
  // where both levels agree. A citation «Art. 103 JG» is read by its abbreviation
  const treffer=(x,b)=>{const xj=x.j||lwEbene(x.t), gleich=!!xj&&xj===b.jurisdiction, nx=lwNorm(x.t);
    const bN=n=>lwEbene(n)&&!gleich?n:lwNorm(n), N=lwNamen(b).map(bN);
    if(x.n&&gleich&&lwNummern(b).map(ohneLeer).includes(ohneLeer(x.n))) return true;
    if(sameName(x.t,b.law_title)) return true;
    if(xj&&b.jurisdiction&&xj!==b.jurisdiction) return false;
    if(sameName(nx,bN(b.law_title))||N.some(n=>sameName(lwOhne(nx),n))) return true;
    const A=lwStaemme(nx), B=lwStaemme(b.law_title), zif=t=>(lwOhne(t).replace(/\b(SR|SHR)[\s-]*[\d.]+/g,'').match(/\d+/g)||[]).join(' ');
    if(xj&&b.jurisdiction&&A.length&&lwArt(nx)&&lwArt(nx)===lwArt(b.law_title)&&zif(nx)===zif(b.law_title)
       &&new Set(A).size===new Set(B).size&&A.every(a=>B.includes(a))) return true;
    const K=[...kenn(b),...N.map(ohneLeer)], art=/^(?:Art\.|§)\s*\d+\w*\s+([A-ZÄÖÜ][\wÄÖÜäöü-]+)/.exec(nx);
    if(!(art&&K.includes(ohneLeer(art[1])))&&!kurz(nx).some(a=>a.length>2&&K.includes(ohneLeer(a)))) return false;
    return !A.length||B.some(z=>A.some(a=>a.includes(z)||z.includes(a)));};
  const offen=nA<=14;
  const law=(g,i)=>{const b=g.b, nr=refNo(b.jurisdiction,b.sr_number,b.cantonal_ref,b.celex), D=dv.filter(x=>treffer(x,b)).length;
    return `<details class="fpges"${offen||!i?' open':''}><summary><b>${esc(b.law_short||b.law_title)}</b>${b.law_short&&!sameName(b.law_short,b.law_title)?` ${esc(b.law_title)}`:''} <span class="muted">${pl(g.arts.size,'Artikel','Artikel')}, ${pl(g.f.size,'Feld','Felder')}</span></summary>
      <div class="fpgk small">${jur(b.jurisdiction)} ${esc(nr)}${D?' · auch im DVSH genannt':''} ${W_LAW[b.law_id]?standChip(b.law_id):''} ${lawLink(b.law_id,null,'zum Gesetz ›','inl')}</div>
      <table class="ft fit fpart"><thead><tr><th>Artikel</th><th>Felder, die sich darauf stützen</th></tr></thead><tbody>${[...g.arts].sort((x,y)=>artNr(x[1].b)-artNr(y[1].b)).map(([k,a])=>`<tr><td><button type="button" class="fpq" data-art="${k}" aria-expanded="false">${esc(artLabel(a.b.article_no))}</button> ${esc(a.b.article_heading||'')}</td><td>${fpMehr([...a.namen].map(esc),10,' · ','Felder')}</td></tr>`).join('')}</tbody></table></details>`;};
  // the fields without an article, by the exported answer to the question
  const Z={}; forms.forEach(fm=>(fm.data_fields||[]).forEach(d=>{if(!(d.legal_basis||[]).length){const k=fpBasisArt(d); Z[k]=(Z[k]||0)+1;}}));
  const ohne=Object.entries(Z).map(([k,n])=>{const t=tonOf('basis',k); return `${t==='ok'?'':'&nbsp;'+fpMark(t)}${pl(n,'Feld','Felder')}, ${esc(FP_BASIS[k][0])}`;}).join('; ');
  return fpSec(id,'Recht',`${forms.length?`<p class="fplead">${M.length?`${pl(M.length,'Gesetz','Gesetze')} mit ${pl(nA,'Artikel','Artikeln')} ${plw(M.length,'trägt','tragen')} die Felder ${forms.length>1?'dieser Formulare':'dieses Formulars'}.`:'Kein Artikel nennt ein Feld dieses Formulars ausdrücklich.'}${ohne?` Ohne Artikel: ${ohne}.`:''}</p>`:''}
    ${M.map(law).join('')}
    ${dv.length?fpDvsh(dv,x=>M.some(g=>treffer(x,g.b))):''}
    ${!M.length&&!dv.length&&!forms.length?'<p class="fplead muted">Kein Gesetz erfasst.</p>':''}`);
}
// ---------- folded at the end: for the readers who need it ----------
const fpFalt=(id,title,sum,body)=>`<details class="fpfalt" id="${id}"><summary><b>${title}</b> <span class="gsumm">${sum}</span></summary><div class="fpin">${body}</div></details>`;
// units (from unitsOf) by field, so that the name of the field stands once: «Betrieb: Name, Adresse · Baubeginn»
const fpJeFeld=L=>{const G=new Map(), nm=x=>esc(x.u.name); L.forEach(x=>{if(!G.has(x.d)) G.set(x.d,[]); G.get(x.d).push(x);});
  return fpMehr([...G].map(([d,A])=>A[0].u===d?nm(A[0]):`${esc(d.name)}: ${A.map(nm).join(', ')}`),9,' · ','Felder');};
// «Parteien»: each party with its role, how the Formular names it, the quote and its Angaben; the
// «unklar» points with their reason
function parteiPanel(fm){
  if(!PAR||!(fm.data_fields||[]).length) return '';
  const P=fm.parteien||[], Z=fm.partei_zahlen||{}, by={}, unk=[], off=[];
  unitsOf(fm).forEach(x=>{const pa=x.u.partei||{}; if(pa.status==='zugeordnet') (by[pa.nr]=by[pa.nr]||[]).push(x); else if(pa.status==='unklar') unk.push(x); else off.push(x);});
  const why=x=>{const pa=x.u.partei||{}; return pa.code==='urteil'?String(pa.grund||''):lab(PAR.gruende,pa.code);};
  return fpFalt('part-'+fm.id,'Parteien',[pl(P.length,'Partei','Parteien'),Z.unklar?`${pl(Z.unklar,'Angabe','Angaben')} unklar`:'',Z.offen?`${nf(Z.offen)} noch offen`:''].filter(Boolean).join(', '),
    `<p>Wem die Angaben dieses Formulars gehören.</p>${P.length?`<dl class="fpdl">${P.map(p=>fpRow(`${esc(rolleLabel(p.rolle))}<span class="fpcode">${esc(entLabel(p.entitaet))}${p.mehrere?', mehrere':''}</span>`,
      `<div>im Formular «${esc(p.bezeichnung)}»${p.beleg&&!sameName(p.beleg,p.bezeichnung)?` <span class="muted small">Beleg: <span data-wortlaut>«${esc(p.beleg)}»</span></span>`:''}</div><div class="small">${p.n_punkte?fpJeFeld(by[p.nr]||[]):'<span class="muted">keine Angabe zugeordnet</span>'}</div>`)).join('')}</dl>`:'<p class="muted">Das Formular nennt keine Partei, die sich belegen liesse.</p>'}
    ${unk.length?gFolded(`${pl(unk.length,'unklare Angabe','unklare Angaben')} mit dem Grund`,`<ul class="fpli">${unk.map(x=>`<li>${esc(x.name)} — <span class="muted" data-wortlaut>${esc(why(x))}</span></li>`).join('')}</ul>`):''}${off.length?`<p class="small">Noch nicht abgeleitet: ${fpJeFeld(off)}</p>`:''}
    <p class="small muted">Die Rollen sind ein Vorschlag der Databank; der Kanton bestätigt sie. ${goLink('datenmodell','parteien','Parteien und Rollen ›','inl')}</p>`);
}
// «Was Register schon wissen»: per register the Angaben and Beilagen it holds, and the model estimate
function registerPanel(fm){
  if(!REG) return '';
  const JE=(fm.register||{}).je_register||{}, codes=Object.keys(JE), b=fm.burden||{}, bei=(fm.beilagen||[]).filter(x=>(x.register||[]).length);
  const sum=codes.length||bei.length?[codes.length?`${pl(codes.length,'Register','Register')} mit Angaben dieses Formulars`:'',bei.length?`${pl(bei.length,'Beilage','Beilagen')} aus einem Register`:''].filter(Boolean).join(', '):'kein Register führt eine Angabe dieses Formulars';
  const U=unitsOf(fm), BR=new Set(bei.flatMap(x=>x.register.map(r=>r.register)));
  const alle=[...new Set([...codes,...BR])].sort((a,c)=>((JE[c]||{}).bestaetigt||0)-((JE[a]||{}).bestaetigt||0)||a.localeCompare(c));
  const rows=alle.map(c=>{const z=JE[c]||{}, L=U.filter(x=>((x.u.register_bezug||{}).bestaetigt||[]).includes(c)), BL=bei.filter(x=>x.register.some(r=>r.register===c));
    const vor=x=>c==='einwohnerregister'&&x.u.vorbefuellbar, V=L.filter(vor), N=L.filter(x=>!vor(x));
    return fpRow(goLink('onceonly','r-'+c,esc(regName(c)),'dlink lt')+(z.bestaetigt?`<span class="fpcode">${pl(z.bestaetigt,'Angabe','Angaben')}, ${nf(z.pflicht)} Pflicht</span>`:''),
      `${V.length?`<div>${fpJeFeld(V)} <span class="regc">↺ vorbefüllbar</span></div>`:''}${N.length?`<div>${fpJeFeld(N)}</div>`:''}${BL.map(x=>`<div>Beilage «${esc(x.bezeichnung)}»${x.register_ersetzt_nicht?` <span class="muted small">(${esc(lab(DML.ersetzt_nicht,x.register_ersetzt_nicht))})</span>`:''}</div>`).join('')}`);}).join('');
  const vb=b.prefillable?`<p>${pl(b.prefillable,'Pflichtangabe liesse','Pflichtangaben liessen')} sich aus dem Einwohnerregister vorbefüllen (rund ${nf1(b.minutes_saved||0)} Minuten).</p>`:'';
  return fpFalt('reg-'+fm.id,'Was Register schon wissen',sum,`${vb}${rows?`<dl class="fpdl">${rows}</dl>`:'<p class="muted">Laut den Quellen der Databank führt kein Register eine dieser Angaben.</p>'}
    <p class="small muted">Ein Register führt die Angabe; ob die Dienststelle sie beziehen darf, ist offen. ${goLink('onceonly','','Was Register schon wissen ›','inl')}</p>`);
}
function similarPanel(fm){
  const S=fm.similar||[]; if(!S.length) return '';
  return fpFalt('aehnlich-'+fm.id,'Ähnliche Formulare',pl(S.length,'Formular','Formulare'),`<p>Formulare, die mindestens die Hälfte derselben Felder verlangen.</p><ul class="fpli">${S.map(x=>{const f=formById[x.form_id], t=tonOf('dup',x.verdict?'entschieden':'offen');
    return `<li>${f?formLink(f.service_id,f.id,esc(f.title)):esc(x.titel)} <span class="muted">${nf(Math.round(100*x.jaccard))} % gleiche Felder</span> — ${fpMark(t)}${x.verdict?esc(x.verdict):'ob sie zusammengelegt werden, ist nicht entschieden'}</li>`;}).join('')}</ul>`);
}
// «Gestaltung» of one Formular (form.gestaltung): one line; folded, one row per Merkmal — finding,
// value, the practice where the value differs, the remarks of the measurement. What cannot be measured
// is said once, with its reason
function gestPanel(fm){
  const g=fm.gestaltung, id='gest-'+fm.id; if(!g||!GEST) return '';
  if(g.entfaellt) return fpSec(id,'Gestaltung',`<p class="fplead">${esc(GL.eformular||'')}</p>`);
  const n=g.n||{}, L=g.merkmale||[], OFFEN=['nicht_messbar','nicht_gemessen'], mess=L.filter(x=>!OFFEN.includes(x.u));
  // n.act = the Abweichungen (against the practice) and the Lücken (a checked Merkmal is missing), said apart
  const nAb=L.filter(x=>x.u==='weicht_ab').length, nLu=L.filter(x=>x.u==='luecke').length;
  const sum=[n.act?`${fpMark('act')}${[nAb?pl(nAb,'Abweichung','Abweichungen')+' von der Praxis':'',nLu?pl(nLu,'Lücke','Lücken'):''].filter(Boolean).join(', ')}`:mess.length?'keine Abweichung von der Praxis, keine Lücke':'',
    n.dec?`${pl(n.dec,'Merkmal','Merkmale')} ohne Vorgabe`:'',n.open?`${fpMark('open')}${pl(n.open,'Merkmal','Merkmale')} ${g.messart?'nicht messbar':'noch nicht gemessen'}`:''].filter(Boolean).join(' · ');
  // the remarks of the measurement, verbatim (data-wortlaut: the page check reads no program word in them)
  const dl=d=>(d||[]).length?`<ul class="gfd" data-wortlaut>${d.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
  const tipDec='Kein Wert erreicht zwei Drittel der gemessenen Formulare, und der Databank liegt keine Vorgabe vor. Der Kanton legt einmal je Merkmal fest.';
  const rows=GGRP.map(gr=>{const R=mess.filter(x=>(GM[x.k]||{}).gruppe===gr.key); if(!R.length) return '';
    return `<div class="gfgrp">${esc(gr.label)}</div>`+R.map(x=>`<div class="gfr"><div>${goLink('gestaltung','m-'+x.k,esc(gMerkmal(x.k)),'dlink lt')}</div>
      <div>${gChip(x.u,null,{form:1,m:GM[x.k],tip:x.u==='uneinheitlich'?tipDec:''})} <span class="gfw">${gx(x.w||'')}</span>${x.u==='weicht_ab'&&x.p?` <span class="muted">· Praxis: ${gx(x.p)}</span>`:''}${dl(x.d)}</div></div>`).join('');}).join('');
  const offen=OFFEN.map(u=>{const R=L.filter(x=>x.u===u); if(!R.length) return '';
    return `<div class="gfgrp">${esc(gUrteil(u).label)}</div><div class="gfr gfr1"><div>${gChip(u,null,{form:1})} ${R.map(x=>esc(gMerkmal(x.k))).join(', ')}${dl([...new Set(R.flatMap(x=>x.d||[]))])}</div></div>`;}).join('');
  return `<section class="gstsec fpsec gpanel" id="${id}"><h2>Gestaltung</h2><p class="fplead">${sum}. ${goLink('gestaltung','','Alle Formulare im Vergleich ›','inl')}</p>
    <details class="gfl"><summary>${pl(L.length,'Merkmal','Merkmale')} im Einzelnen</summary>${rows}${offen}<div class="gfoot">${g.messart==='nicht_messbar'?'Die Datei ist nicht messbar (altes Dateiformat). ':g.messart?`Gemessen an der veröffentlichten Datei: ${esc(lab(GL.messart,g.messart))}. `:''}Der Vergleich beschreibt, was sich unterscheidet, und verlangt keine Änderung.</div></details></section>`;
}
// «Herkunft, Dateien und Kennungen»: where the record comes from and how it was checked — of the
// Service and, on its page, of the Formular
function fpHerkunft(s,fm,id){
  const m=s.marken||{}, dv=s.dvsh, sp=s.shep, sg=s.art==='sammlung', nd=(s.dokumente||[]).length;
  const stand=dv?`${dv.status?esc(lab(DVSH_STATUS,dv.status)):'modelliert'}${dv.version?', Version '+esc(String(dv.version)):''}${dv.vollzugsbehoerde?`, Vollzug: ${esc(dv.vollzugsbehoerde)}`:''}${s.dvsh_n>1?`, eine von ${nf(s.dvsh_n)} Modellierungen dieses Services`:''}`
    :m.dvsh_weg?esc(dvshWegText(m)):'';
  const grund=x=>x.dvsh_abgleich?`${x.dvsh_abgleich.befund?gFolded('Begründung der Prüfung',`<p class="small" data-wortlaut>${esc(leserText(x.dvsh_abgleich.befund))}</p>`):''}`:'';
  const svc=sg?'':fpRow('Service',`${markenBadges(s)} ${stand?`<span class="small">${stand}</span>`:''}${dvshGrund(s)}${grund(s)}`)
    +fpRow('SHEP-Portal',sp?`<a class="dlink lt" href="https://shep.meetfrida.agency/de/services/${esc(sp.slug)}" target="_blank" rel="noreferrer">Seite des Services ↗</a>${sp.updated?` <span class="muted small">Stand ${esc(sp.updated)}</span>`:''}`:dv?'noch nicht veröffentlicht':'')
    +fpRow('services.sh.ch',portalLine(s))+fpRow('Zuletzt geändert',aenderungLine(s));
  const f=fm?fpRow('Formular',`${markenBadges(fm,true)} ${liveBadge(fm)} ${einordnungBadge(fm)}${dvshGrund(fm,true)}${grund(fm)}${fm.dvsh_match&&/konsolidiert|zuordnung/.test(fm.dvsh_match)?`<div class="small muted">${esc(fm.dvsh_match)}</div>`:''}`)
    +fpRow('Datei',fm.source_file?`<a class="dlink lt" href="${esc(fm.source_file)}">${esc(fpDatei(fm))}</a>`:'Online-Formular, keine Datei')
    +fpRow('Beleg der Unterschrift',fm.signature_evidence?`${FP_SIG[fm.signature_requirement]?esc(FP_SIG[fm.signature_requirement])+' — ':''}${fpSigBeleg(fm.signature_evidence)}`:''):'';
  const ken=[fm&&fm.kennung?kennTag(fm.kennung,'Formular'):'',!sg&&s.kennung?kennTag(s.kennung,'Service'):''].filter(Boolean).join('<br>');
  return fpFalt(id,'Herkunft, Dateien und Kennungen',[sg?'':dv?'im DVSH':'nicht im DVSH',nd?pl(nd,'Datei','Dateien')+' der Portale':''].filter(Boolean).join(', '),
    `<dl class="fpdl">${svc}${f}${fpRow('Kennungen',ken)}</dl>${onlineSection(s)}${quellDokSection(s)}`);
}
// when the published edition was last looked up, where, what came out, and since when the next look is due
const FP_PRUEFQUELLE={Web:'im Web','sh.ch':'auf sh.ch',DVSH:'über das DVSH'};
function fpGeprueft(fm){
  const c=fm.check, heute=new Date().toISOString().slice(0,10), f=fm.next_check_due;
  const due=f&&f<heute?`; die nächste Prüfung ist seit dem ${esc(fmtDate(f))} fällig`:f?`; nächste Prüfung am ${esc(fmtDate(f))}`:'';
  if(!c||!c.d){
    // an online form has no file; a file the live portal offers unchanged was seen there (same fingerprint)
    if(!fm.source_file) return `Ein Online-Formular, keine Datei. Ob die Databank es noch so erfasst hat, wie es heute online steht, wurde noch nie geprüft${due}.`;
    if((fm.live||{}).stand==='datei_live'&&QP&&QP.abzug) return `Ob die Datei noch die geltende Ausgabe ist, hat die Databank eigens noch nie geprüft${due}. Am ${esc(fmtDate(QP.abzug))} bot services.sh.ch genau diese Datei an (gleicher Fingerabdruck).`;
    return `Ob die Datei noch die geltende Ausgabe ist, wurde noch nie geprüft${due}.`;}
  const t=c.status==='aktuell'&&due.includes('fällig')?tonOf('check','faellig'):tonOf('check',c.status);
  // where the edition was looked up (check.quelle: «Web», «sh.ch», «DVSH» or two of them)
  const wo=String(c.quelle||'').split('+').map(q=>FP_PRUEFQUELLE[q]||esc(q)).filter(Boolean).join(' und ');
  return `${fpMark(t)}Am ${esc(fmtDate(c.d))} online geprüft${wo?` (${wo})`:''}: ${esc(lab(CHECK_DE,c.status))}${due}.${c.note&&c.status!=='aktuell'?` <span class="muted small">${esc(c.note)}</span>`:''}`;
}

// ---------- the head of the page ----------
const _kurz=(t,n)=>{t=String(t||''); return t.length>n?esc(t.slice(0,n-1).trimEnd())+'…':esc(t);};
// a target that is a file, not a page or an online form
const fpIstDatei=u=>/\/CMS\/get\/file\/|\.(pdf|docx?|xlsx?)(\?|$)/i.test(u||'');
// one address of an online form written two ways («start.do?&generalid=…», «start.do?generalid=…»)
const fpUrlKey=u=>String(u||'').replace('?&','?');
// the online forms services.sh.ch offers as this Formular (forms[].live.angebot): those reached from its
// own Service (its live page or its «Online erledigen») and those only on the pages of other Services
function fpOnline(s,fm){
  const A=(((fm&&fm.live)||{}).angebot||[]).filter(x=>x.wie==='Online-Formular'&&istUrl(x.datei||''));
  const seiten=new Set((s.portal||[]).map(p=>p.slug)), hier=new Set(((s.online||{}).formulare||[]).map(o=>fpUrlKey(o.start_url)));
  const eigen=A.filter(x=>seiten.has(x.slug)||hier.has(fpUrlKey(x.datei)));
  return {eigen,fremd:A.filter(x=>!eigen.includes(x))};
}
// the Service whose live page carries a slug
const fpSlugSvc=slug=>DATA.services.find(x=>(x.portal||[]).some(p=>p.slug===slug));
// several online forms: one fold that names each, with the Service whose page offers it where that is another
function fpOnlineWahl(L,fremd){
  return `<details class="fpwahl"><summary class="srcbtn">${nf(L.length)} Online-Formulare${fremd?' anderer Services':''}</summary><ul class="fpli">${L.map(x=>{const v=fremd?fpSlugSvc(x.slug):null;
    return `<li><a class="dlink lt" href="${esc(x.datei)}" target="_blank" rel="noreferrer">${esc(x.label||'Online-Formular')} ↗</a>${v?` <span class="muted">· ${svcLink(v.id,esc(v.name),'dlink lt')}</span>`:''}</li>`;}).join('')}</ul></details>`;
}
// where the Service or the Formular can be reached: what the live portal offers first, then the target
// the DVSH model holds; then the file and the dossier. A button says where it leads: the Formular's own
// online form, the online form of its Service, a page, or a file
function fpKnoepfe(s,fm){
  const B=[], a=(h,t,tip)=>B.push(`<a class="srcbtn" href="${esc(h)}" target="_blank" rel="noreferrer"${tip?` title="${esc(tip)}"`:''}>${t}</a>`);
  const P=s.portal||[], abs=u=>/^\//.test(u||'')&&QP?QP.basis+u:u, EP=(s.dvsh||{}).submission_endpoint||{}, O=s.online||{};
  const on=P.flatMap(p=>p.aktionen||[]).find(x=>x.art==='Online erledigen'&&istUrl(abs(x.url)||''));
  // the Formular as an online form: one of its own Service is «Online ausfüllen»; one only on the page of
  // another Service says so; several are listed by name, never only the first
  const OF=fpOnline(s,fm), L=OF.eigen.length?OF.eigen:OF.fremd, fremd=!OF.eigen.length;
  if(L.length>1) B.push(fpOnlineWahl(L,fremd));
  else if(L.length){const v=fremd?fpSlugSvc(L[0].slug):null;
    a(L[0].datei,fremd?'Online ausfüllen (über einen anderen Service) ↗':'Online ausfüllen ↗',(L[0].label||'')+(v?' — auf der Seite des Service «'+v.name+'»':''));}
  else if(on){
    // «Online erledigen» of services.sh.ch, by what the databank found behind it (services[].online.ziele)
    const u=abs(on.url), k=fpUrlKey(u), z=(O.ziele||[]).find(x=>fpUrlKey(x.url)===k), OF=O.formulare||[];
    const of=OF.find(x=>fpUrlKey(x.start_url)===k)||(OF.length===1?OF[0]:null), zu=OF.filter(x=>x.gegenstueck_form_id!=null);
    const falsch=(s.portal_korrekturen||[]).some(x=>x.art==='falsches_ziel'&&fpUrlKey(x.live_url)===k);
    // the Formular is that online form: the databank matched an online form of the Service to it — or,
    // where it matched none, the Formular is an online form itself
    const mein=fm&&(zu.length?zu.some(x=>x.gegenstueck_form_id===fm.id):(fm.live||{}).stand==='online_live'||fm.file_type==='eformular');
    // a target the portal is to correct gets no button (it stands under «Was fehlt»)
    if(falsch);
    else if(z&&(z.art==='info'||z.art==='portal')) a(u,'Seite zum Service ↗');
    else if(z&&['eformular','anmeldung','fremdformular'].includes(z.art)) a(u,mein?'Online ausfüllen ↗':'Online-Formular des Service ↗',of?of.name:'');
    else a(u,'Online erledigen ↗');
  }
  else if(EP.typ==='eformular'&&istUrl(EP.url||'')) a(EP.url,fpIstDatei(EP.url)?'Datei laut DVSH ↗':'Online-Formular laut DVSH ↗');
  else if(EP.typ==='externer_link'&&istUrl(EP.url||'')) a(EP.url,'Seite laut DVSH ↗');
  if(P[0]&&P[0].url) a(P[0].url,'Auf services.sh.ch ↗');
  if(fm&&fm.source_file) a(fm.source_file,`Formular öffnen (${esc(String(fm.file_type||'Datei').toUpperCase().replace('WORD','Word').replace('EXCEL','Excel'))})`);
  if(s.art!=='sammlung'&&s.dossier_slug) a(`dossiers/${s.dossier_slug}.html`,'Dossier drucken');
  return B.length?`<div class="fpknopf noprint">${B.join('')}</div>`:'';
}
// two Themen of one name: the Bereich tells them apart, or the catalogue when the Bereich is the same too
const fpThemaZusatz=(s,x)=>{const G=s.themen.filter(y=>y!==x&&y.gruppe===x.gruppe); if(!G.length) return '';
  return ` <span class="muted">(${esc(G.some(y=>y.bereich===x.bereich)?lab(KAT_DE,x.katalog):x.bereich)})</span>`;};
function fpKopf(s,fm,titel,satz,zeilen){
  const dn=(fm&&s.art==='sammlung'?fm.dienststelle:s.dienststelle)||(fm&&fm.dienststelle)||'';
  const pfad=[goLink('formulare','','Alle Formulare','dlink lt'),dn?dstLink(dn,'dlink lt'):'',fm&&!fpEines(s)?svcLink(s.id,_kurz(s.name,60),'dlink lt'):'',fm&&!fpEines(s)&&sameName(fm.title,s.name)?'Formular':_kurz(titel,60)];
  return `${krume(pfad)}<h1 class="view fptitel" tabindex="-1">${esc(titel)}</h1><div class="fpkopf"><p class="phkurz">${satz}</p>
    ${zeilen.filter(Boolean).map(z=>`<p>${z}</p>`).join('')}
    ${dn?`<p>${kontaktHtml(kontaktOf(dn),{wer:dstLink(dn,'dlink lt')})}</p>`:''}
    ${(s.themen||[]).length?`<p><span class="klbl">Thema:</span> ${s.themen.map(x=>themaLink(x.id,esc(x.gruppe),'dlink lt')+fpThemaZusatz(s,x)).join(', ')}</p>`:''}${fpKnoepfe(s,fm)}</div>`;
}
// the key facts as a calm row: value first, its meaning in words below
const fpFakten=F=>`<div class="card fpfakt">${F.filter(Boolean).map(([w,l,z])=>`<div><b>${w}</b><span>${l}</span>${z?`<small>${z}</small>`:''}</div>`).join('')}</div>`;
const FP_SIG={handschriftlich:'von Hand',keine:'keine nötig',sig_widget:'digital möglich'};
// the kinds of file a Formular can have, as said in «als … -Formular»
const FP_DATEITYP={pdf:'PDF',word:'Word',excel:'Excel'}, FP_DATEIREIHE=['Word','Excel','PDF'];
// an online target the portal is to correct: short in the tile, the reason in its caption
const FP_FALSCH=['online (falsches Ziel)','laut DVSH; das hinterlegte Online-Formular gehört zu einem anderen Formular'];
const fpKanalFakt=(s,fm)=>{const k=fpKanal(s,fm); return [k,'Einreichung',k===FP_FALSCH[0]?FP_FALSCH[1]:''];};
// the channel: the Formular's own online form first, then what the DVSH names — its channel, or its
// endpoint where the channel says nothing (the same fields export_json reads for the blocker)
function fpKanal(s,fm){
  const c=fm&&fm.submission_channel, dv=s.dvsh||{}, e=dv.endpoint_typ, EP=dv.submission_endpoint||{}, L=(fm&&fm.live)||{};
  // a Word or Excel file is no PDF form, whatever the DVSH type says; on the page of a Service the kinds of
  // its Formulare, the most frequent first («als Word- oder PDF-Formular»)
  const F=fm?[fm]:formsByService[s.id]||[], N={};
  F.forEach(f=>{const k=FP_DATEITYP[f.file_type]; if(k) N[k]=(N[k]||0)+1;});
  const T=Object.keys(N).sort((a,b)=>N[b]-N[a]||FP_DATEIREIHE.indexOf(a)-FP_DATEIREIHE.indexOf(b));
  const datei=()=>!T.length?'als PDF-Formular':'als '+T.map((k,i)=>i<T.length-1?k+'-':k+'-Formular').join(', ').replace(/, (?=[^,]*$)/,' oder ');
  const dvOnline=c==='online_formular'||((!c||c==='unbekannt')&&e==='eformular');
  // what the databank found behind «Online erledigen» (services[].online.ziele): only pages, no form
  const Z=(s.online||{}).ziele||[], nurSeite=Z.length&&Z.every(z=>z.art==='info'||z.art==='portal');
  // the online form behind it is to be corrected on services.sh.ch: it belongs to another Formular
  const falsch=(s.portal_korrekturen||[]).some(k=>k.art==='falsches_ziel'&&[EP.url,...Z.map(z=>z.url)].some(u=>u&&fpUrlKey(u)===fpUrlKey(k.live_url)));
  const OF=fpOnline(s,fm);
  if(OF.eigen.length) return OF.eigen.length>1?`online, über ${nf(OF.eigen.length)} Online-Formulare`:'online';
  if(OF.fremd.length) return OF.fremd.length>1?'online, über Formulare anderer Services':'online, über die Seite eines anderen Service';
  if(dvOnline&&EP.typ==='eformular'&&fpIstDatei(EP.url)) return 'laut DVSH online; hinterlegt ist eine Datei';
  if(dvOnline&&nurSeite) return 'laut DVSH online; hinterlegt ist eine Seite ohne Formular';
  if(fm&&fm.file_type==='eformular') return 'online';
  if(dvOnline&&falsch) return FP_FALSCH[0];
  if(dvOnline&&L.stand==='service_live') return 'online, über das Formular des Service';
  if(c&&c!=='unbekannt') return ({online_formular:'online',pdf:datei(),schalter:'am Schalter'})[c]||esc(lab(CHAN_DE,c));
  return e?({eformular:'online',formular_pdf:datei(),email:'per E-Mail',telefon:'per Telefon',externer_link:'über eine andere Website',vor_ort:'vor Ort'})[e]||esc(lab(ENDPOINT_DE,e)):'nicht erfasst';
}
// the time model of the minutes (register.modell), said where the figure stands; the link leads to its section
const FP_ZEIT=(()=>{const M=(DATA.register||{}).modell||{};
  return M.min_angabe!=null?`Schätzung: ${nf1(M.min_angabe)} Min. je Pflichtangabe, ${nf1(M.min_beilage)} Min. je Beilage`:'';})();
const fpSchaetzung=()=>goLink('onceonly','zeit','Schätzung ›','inl').replace('<a ',FP_ZEIT?`<a title="${esc(FP_ZEIT)}" `:'<a ');
// the minutes in words: under a minute is no «rund 0», and without anything counted there is no figure
function fpMinuten(b){
  if(b.minutes==null) return ['—','zum Ausfüllen',''];
  const was=b.attachments?'zum Ausfüllen und Beschaffen der Beilagen':'zum Ausfüllen';
  if(Math.round(b.minutes)>0) return [`rund ${nf(Math.round(b.minutes))} Min.`,was,fpSchaetzung()];
  return b.inputs||b.attachments?['unter 1 Min.',was,fpSchaetzung()]:['—','zum Ausfüllen','keine Pflichtangabe gezählt'];
}
function fpFaktenForm(s,fm){
  const b=fm.burden||{}, pt=(fm.standard||{}).punkte, B=fm.beilagen||[], zw=B.filter(x=>x.obligatorium==='zwingend').length, L=fm.live||{}, live=(fm.marken||{}).live;
  return fpFakten([[nf(b.inputs),plw(b.inputs,'Pflichtangabe','Pflichtangaben'),pt?`von ${pl(pt,'Angabe','Angaben')}`:''],
    [nf(B.length),plw(B.length,'Beilage','Beilagen'),zw?`davon ${nf(zw)} zwingend`:''],
    fpMinuten(b),
    fpKanalFakt(s,fm),
    [FP_SIG[fm.signature_requirement]||'nicht erfasst','Unterschrift',''],
    [live?'ja':'nein','auf services.sh.ch',L.stand?esc(lab(LIVE_STAND,L.stand)).replace(/^live( auf services\.sh\.ch)?(, | als )?/,'').replace(/^nicht auf services\.sh\.ch$/,''):'']]);
}
// «Auf dieser Seite»: the sections as links, with the figure that tells whether a look is worth it
const fpInhalt=T=>`<nav class="fpnav noprint" aria-label="Auf dieser Seite"><span>Auf dieser Seite</span>${T.filter(Boolean).join('')}</nav>`;

// ---------- the pages ----------
// everything below the head, for one Formular
function fpFormular(s,fm){
  // the lines of «Was fehlt»: on the one page of a Service also what is to be corrected on services.sh.ch
  // the jump to «Was fehlt» counts its points as the list does (the sum of i.n, never the number of kinds),
  // plus what is to be corrected on services.sh.ch
  const eines=!!fpEines(s), n=fxPunkte(fm).reduce((a,i)=>a+i.n,0)+(eines?(s.portal_korrekturen||[]).length:0), nb=(fm.beilagen||[]).length;
  const rz=new Set((fm.data_fields||[]).flatMap(d=>(d.legal_basis||[]).map(b=>b.article_id))).size;
  return fpFaktenForm(s,fm)+fpInhalt([fpLink(fm,'fehlt',`Was fehlt${n?` (${nf(n)})`:''}`),fpLink(fm,'angaben',`Angaben (${pl((fm.data_fields||[]).length,'Feld','Felder')})`),fpLink(fm,'beilagen',`Beilagen (${nf(nb)})`),
      fpLink(fm,'umgang','Umgang mit den Daten'),fpLink(fm,'verfahren','Verfahren'),fpLink(fm,'recht',`Recht (${pl(rz,'Artikel','Artikel')})`),fpLink(fm,'gest','Gestaltung'),fpLink(fm,'herkunft','Herkunft')])
    +fpFehlt(s,fm,eines)+fpAngaben(fm)+fpBeilagen(fm)+fpUmgang(fm)+fpVerfahren(s,fm,'verfahren-'+fm.id)+fpRecht(s,[fm],'recht-'+fm.id)+gestPanel(fm)
    +`<section class="gstsec fpsec"><h2>Mehr zu diesem Formular</h2>${parteiPanel(fm)}${registerPanel(fm)}${similarPanel(fm)}${fpHerkunft(s,fm,'herkunft-'+fm.id)}</section><p class="fpfuss" id="geprueft-${fm.id}">${fpGeprueft(fm)}</p>`;
}
// the list of Formulare of a Service or a category: what tells them apart, and where the work is
function fpListe(s,forms){
  const sg=s.art==='sammlung', T={}; forms.forEach(f=>{const k=f.title.trim().toLowerCase(); T[k]=(T[k]||0)+1;});
  // the open points as the list «Alle Formulare» counts them (formulare.js fxPunkte, fxSumme)
  const pkt=f=>{const its=fxPunkte(f); return tonNums(Object.fromEntries(FX_TONE.map(t=>[t,fxSumme(its,t)])));};
  const erg=f=>f.outcome&&f.outcome.entscheid_art&&f.outcome.entscheid_art!=='unbekannt'?lab(OUTCOME_DE,f.outcome.entscheid_art):'', mitErg=forms.some(erg);
  return `<div class="tscroll"><table class="ft fpl dmstack"><thead><tr><th>Formular</th>${sg?'<th>Dienststelle</th><th>Warum es hier steht</th>':mitErg?'<th>Ergebnis</th>':''}<th class="num">Pflicht&shy;angaben</th><th class="num">Beilagen</th><th class="num"${FP_ZEIT?` title="${esc(FP_ZEIT)}"`:''}>Minuten (Schätzung)</th><th>Offene Punkte</th></tr></thead><tbody>${forms.map(f=>`<tr>
      <td>${formLink(s.id,f.id,esc(f.title))}${T[f.title.trim().toLowerCase()]>1?`<div class="fpcode">${esc(fpDatei(f)||f.kennung||'')}</div>`:''}</td>${sg?`<td>${f.dienststelle?dstLink(f.dienststelle,'dlink lt'):''}</td><td class="dmw">${einordnungZeile(f)}</td>`:mitErg?`<td class="dmw">${esc(erg(f))||'<span class="muted nowrap">nicht erfasst</span>'}</td>`:''}
      <td class="num">${ML('Pflicht')}${nf((f.burden||{}).inputs)}</td><td class="num">${ML('Beilagen')}${nf((f.beilagen||[]).length)}</td><td class="num">${ML('Minuten')}${nf(Math.round((f.burden||{}).minutes||0))}</td><td class="dmw">${ML('Offene Punkte')}${pkt(f)}</td></tr>`).join('')}</tbody></table></div>`;
}
// a Service with several Formulare, with none, or a category
function fpService(s,forms){
  const id=k=>k+'-s'+s.id, sg=s.art==='sammlung';
  if(sg) return fpSec(id('formulare'),pl(forms.length,'Formular','Formulare'),fpListe(s,forms))+`<section class="gstsec fpsec"><h2>Mehr</h2>${fpHerkunft(s,null,id('herkunft'))}</section>`;
  const korr=fpKorr(s);
  return fpFakten([[nf(forms.length)||'0',plw(forms.length,'Formular','Formulare'),forms.length?'':'in der Databank'],fpKanalFakt(s,null),[(s.marken||{}).dvsh?'ja':'nein','im DVSH',''],[(s.marken||{}).live?'ja':'nein','auf services.sh.ch','']])
    +(korr?fpSec(id('fehlt'),'Was fehlt oder abweicht',`<dl class="fpdl"><div class="fprow"><dt>${fpMark('act')}${FP_WER.act}</dt><dd><ul class="fpoff">${korr}</ul></dd></div></dl>`):'')
    +(forms.length?fpSec(id('formulare'),`Die ${nf(forms.length)} Formulare dieses Services`,fpListe(s,forms)):'')
    +fpVerfahren(s,null,id('verfahren'))+fpRecht(s,forms,id('recht'))+`<section class="gstsec fpsec"><h2>Mehr zu diesem Service</h2>${fpHerkunft(s,null,id('herkunft'))}</section>`;
}
// an address that names nothing any more says so and offers the way on
function fpNichts(title,satz,mehr){const m=document.getElementById('main');
  m.innerHTML=krume([goLink('formulare','','Alle Formulare','dlink lt'),title])+pageHead(title,satz)+`<div class="nores">${mehr}</div>`; wireGo(m);}
function viewFields(){
  const m=document.getElementById('main'), s=svcById[state.service], sub=String(state.sub||'felder');
  const [fidS,sec]=sub.startsWith('form-')?sub.slice(5).split('~'):[null,null], fid=fidS==null?null:+fidS;
  if(!s){
    // the Formular still exists under another Service (a reviewed change moved it): go there
    const fx=fid!=null?formById[fid]:null; if(fx&&svcById[fx.service_id]){state.service=String(fx.service_id); return render();}
    const eF=fid!=null?entfF[fid]:null, eS=entfS[state.service], weg=goLink('formulare','','Alle Formulare ›','inl');
    if(eF||eS) return fpNichts(eF?'Formular entfernt':'Service entfernt','Der Link zeigt auf einen Eintrag, der nicht mehr in der Databank ist.',`${entfSatz(eF||eS,eF?'formular':'service')} ${goLink('abgleich','','Alles Entfernte ›','inl')} · ${weg}`);
    return fpNichts('Unbekannter Service','Diesen Service gibt es in der Databank nicht (Nummer '+esc(String(state.service))+') — der Link ist veraltet oder vertippt.',weg);
  }
  const forms=formsByService[s.id]||[], eines=fpEines(s);
  let fm=null, hinweis='', wo=null;
  if(fid!=null){
    fm=forms.find(f=>f.id===fid)||null;
    if(!fm){const fx=formById[fid]; if(fx&&svcById[fx.service_id]){state.service=String(fx.service_id); return render();}
      hinweis=entfF[fid]?`${entfSatz(entfF[fid],'formular')} Gezeigt wird der Service.`:`Das Formular «${esc(fidS)}» gibt es in der Databank nicht. Gezeigt wird der Service.`; state.sub='felder';}
    else if(sec){const nur=sec.startsWith('nur-')?sec.slice(4):'', feld=/^feld-(\d+)$/.exec(sec);
      if(FP_SEC[sec]||(nur&&FP_FILTER[nur])||(feld&&(fm.data_fields||[])[+feld[1]])) wo=sec; else state.sub='form-'+fid;}
  } else if(sub==='gesetze') wo='recht';
  else if(sub!=='felder'){hinweis=`Den Abschnitt «${esc(sub)}» gibt es auf dieser Seite nicht.`; state.sub='felder';}
  const f=fm||eines, sg=s.art==='sammlung'; _fpArt={};
  let h;
  if(f){
    const gleich=sameName(f.title,s.name);
    h=fpKopf(s,f,fm?f.title:s.name,f.purpose?esc(f.purpose):'<span class="muted">Zweck nicht erfasst.</span>',
      [eines?(gleich?'':fm?`Service: «${esc(s.name)}»`:`Formular: «${esc(f.title)}»`):`${sg?'Kein Service, sondern in der Sammlung':'Gehört zum Service'} ${svcLink(s.id,esc(s.name),'dlink lt')}${sg?'':` (er hat ${nf(forms.length)} Formulare)`}`,sg?einordnungZeile(f):''])+fpFormular(s,f);
  } else {
    const dv=s.dvsh||{};
    h=fpKopf(s,null,s.name,sg?`Eine Sammlung, kein Service. ${esc(s.description||'')}`:forms.length?`Ein Service mit ${nf(forms.length)} Formularen.`
      :`Ein Service ohne Formular${dv.endpoint_typ?((k=>k.startsWith('laut DVSH ')?`: laut DVSH läuft er ${k.slice(10)}`:`: er läuft ${k}`)((k=>k===FP_FALSCH[0]?'laut DVSH '+k:k)(fpKanal(s,null)))):s.dvsh?'; im DVSH ist kein Weg hinterlegt':''}.`,[])+fpService(s,forms);
  }
  m.innerHTML=(hinweis?`<div class="nores">${hinweis}</div>`:'')+h;
  wireFp(m,s,f); wireGo(m); dmWire(m);
  if(wo&&wo.startsWith('feld-')) return fpFeld(m,f,+wo.slice(5));
  if(wo){const k=f?f.id:'s'+s.id, nur=wo.startsWith('nur-')?wo.slice(4):wo==='div'?'div':'';
    if(nur&&f) fpFiltern(m,f,nur);
    fpZeig((nur?'angaben':FP_SEC[wo])+'-'+k);}
}
// one field of the Formular (…~feld-<i>, a hit of the search): its row shown and opened, in view, marked
function fpFeld(m,fm,i){
  const S=m.querySelector('#angaben-'+fm.id), r=S&&S.querySelector(`tr.fpz[data-i="${i}"]`); if(!r) return;
  if(r.hidden){S.dataset.alle='1'; fpFiltern(m,fm,'');}
  const b=r.querySelector('.fpb'); if(b&&b.getAttribute('aria-expanded')!=='true') b.onclick();
  if(comingBack()) return;
  setTimeout(()=>{const z=r.querySelector('td')||r; r.scrollIntoView({behavior:MOTION,block:'center'}); if(b) b.focus({preventScroll:true});
    z.classList.add('flash'); setTimeout(()=>z.classList.remove('flash'),1600);},0);
}

// ---------- behaviour ----------
// the filter of the Angaben: shows the rows, marks its chip, says the result to a screen reader
function fpFiltern(m,fm,key){
  const S=m.querySelector('#angaben-'+fm.id); if(!S) return;
  const t=S.querySelector('.fpt'), ix=fpIndex(fm), D=fm.data_fields||[], alle=S.querySelector('.fpalle'), auf=S.dataset.alle==='1';
  let n=0; t.querySelectorAll('tr.fpauf').forEach(r=>r.remove()); t.querySelectorAll('[aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'));
  t.querySelectorAll('tr.fpz').forEach(r=>{const ja=fpTrifft(ix,D[+r.dataset.i],key); if(ja) n++; r.hidden=!ja||(!key&&!auf&&D.length>FP_REIHEN+5&&n>FP_REIHEN);});
  alle.hidden=!!key||auf||D.length<=FP_REIHEN+5;
  let da=false; S.querySelectorAll('.tcat[data-filter]').forEach(b=>{const on=b.dataset.filter===(key||''); if(on) da=true; b.setAttribute('aria-pressed',String(on)); b.classList.toggle('on',on);});
  const x=S.querySelector('[data-extra]'); x.hidden=da; x.classList.toggle('on',!da); if(!da) x.innerHTML=`${esc(FP_FILTER[key]||key)} <b>${nf(n)}</b>`;
  S.querySelector('[role="status"]').textContent=key?`${nf(n)} von ${nf(D.length)} Feldern: ${FP_FILTER[key]||key}`:'';
}
// a button that opens a full-width row below the row it stands in: the text of an article or the
// details of a field; drawn on the first click, a second click closes it
function fpKlappe(btn,art,html){
  const tr=btn.closest('tr'), off=btn.getAttribute('aria-expanded')==='true', next=k=>{let r=tr.nextElementSibling; while(r&&r.classList.contains('fpauf')){if(r.dataset.k===k) return r; r=r.nextElementSibling;} return null;};
  const da=next(art);
  if(off){if(da) da.remove(); btn.setAttribute('aria-expanded','false'); return;}
  const r=document.createElement('tr'); r.className='fpauf'; r.dataset.k=art;
  r.innerHTML=`<td colspan="${tr.children.length}">${html()}</td>`;
  // the details of the field stand first, below them its articles in the order they were opened
  let vor=tr.nextElementSibling; if(art!=='feld') while(vor&&vor.classList.contains('fpauf')) vor=vor.nextElementSibling;
  tr.parentNode.insertBefore(r,vor); btn.setAttribute('aria-expanded','true');
  r.querySelectorAll('.lwm').forEach(b=>b.onclick=()=>{const q=b.previousElementSibling, zu=q.classList.toggle('zu'); b.textContent=zu?'ganzen Artikel zeigen':'weniger zeigen';
    if(zu) q.scrollIntoView({block:'nearest',behavior:MOTION});});
  wireGo(r);
}
function wireFp(m,s,f){
  m.querySelectorAll('a[data-fp]').forEach(a=>a.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button) return;
    e.preventDefault(); const w=a.dataset.fp, nur=w.startsWith('nur-')?w.slice(4):w==='div'?'div':'';
    fpAdresse('form-'+f.id+'~'+w); if(nur) fpFiltern(m,f,nur); fpZeig((nur?'angaben':FP_SEC[w])+'-'+f.id);});
  m.querySelectorAll('.fpq[data-art]').forEach(b=>b.onclick=()=>fpKlappe(b,'a'+b.dataset.art,()=>fpText(_fpArt[b.dataset.art])));
  if(!f) return;
  const D=f.data_fields||[], ix=fpIndex(f), feld=b=>D[+b.closest('tr').dataset.i];
  m.querySelectorAll('.fpb').forEach(b=>b.onclick=()=>fpKlappe(b,'feld',()=>fpEinzel(f,ix,feld(b))));
  m.querySelectorAll('.fpq[data-q]').forEach(b=>b.onclick=()=>{const d=feld(b), q=b.dataset.q;
    fpKlappe(b,'q'+q,()=>q==='basis'?`<div class="lwt"><p><b>${esc(FP_BASIS[fpBasisArt(d)][0])}</b> — ${esc(FP_BASIS[fpBasisArt(d)][1])}</p>${d.basis_begruendung?`<p>${esc(d.basis_begruendung)}</p>`:''}</div>`:fpText(d.legal_basis[+q]));});
  m.querySelectorAll('.fpfilter .tcat').forEach(b=>b.onclick=()=>{const k=b.dataset.filter||'';
    if(b.hasAttribute('data-extra')) return fpWahl(m,f,''); fpWahl(m,f,k);});
  m.querySelectorAll('.fpalle').forEach(b=>b.onclick=()=>{b.closest('section').dataset.alle='1'; fpFiltern(m,f,'');});
  if(D.length) fpFiltern(m,f,'');
}
function fpWahl(m,f,k){
  fpAdresse('form-'+f.id+(k?'~'+(k==='div'?'div':'nur-'+k):'')); fpFiltern(m,f,k);
  if(!k){const b=m.querySelector('.fpfilter .tcat[data-filter=""]'); if(b&&document.activeElement===document.body) b.focus({preventScroll:true});}
}
// on paper a Formular shows all its fields: rows hidden only by the limit of «alle Felder zeigen» are
// shown for the print and hidden again afterwards; rows a chosen filter leaves out stay hidden
const _fpDruck=[];
window.addEventListener('beforeprint',()=>{if(state.tab!=='fields') return;
  document.querySelectorAll('#main section[id^="angaben-"]').forEach(S=>{if(!S.querySelector('.fpfilter .tcat.on[data-filter=""]')) return;
    S.querySelectorAll('table.fpt tr.fpz[hidden]').forEach(r=>{r.hidden=false; _fpDruck.push(r);});});});
window.addEventListener('afterprint',()=>{_fpDruck.splice(0).forEach(r=>{r.hidden=true;});});
