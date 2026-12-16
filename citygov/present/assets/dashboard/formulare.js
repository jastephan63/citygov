// ---------- Alle Formulare: one list, its filters, what is missing ----------
// The page #formulare: every Service with its Formulare, grouped Departement → Dienststelle, and
// five filters that live in the address (filterLesen / filterSub, rahmen.js) and combine with AND.
// Every figure is read from the export: the Angaben and the eCH share of a Formular
// (form.standard, form.exchange_pct), its open points (form.handlungsbedarf), the figures of a
// Dienststelle (dienststellen_uebersicht) and of a Thema (themenkatalog).

// ---- the categories of open points: one plain sentence each — what is open, who closes it ----
// The name of a category is DATA.labels.todo_cats[k][1] (citygov/core/labels.py): the same words in this
// list, its filter, Methode, the CSV and the dossiers. A category without a sentence shows the long text there
const FEHLT_SATZ={
  divergenz:'Eine Angabe wird hier anders verlangt als auf den übrigen Formularen (Pflicht, Form oder Werteliste); die Dienststelle gleicht sie an oder hält die abweichende Rechtsgrundlage fest.',
  begriff:'Eine Angabe heisst hier anders als der einheitliche Begriff, oder ein Feld bündelt mehrere Angaben, die der Standard trennt; die Dienststelle benennt um oder teilt auf.',
  ohne:'Weder eine Norm noch die Aufgabe verlangt das Feld; die Dienststelle streicht es oder holt die Zustimmung der Person ein.',
  veraltet:'Online steht eine neuere Fassung oder der Verdacht darauf, oder das Formular wird nicht mehr angeboten; die Dienststelle klärt, welche Fassung gilt.',
  kein_standard:'Für diese Angaben gibt es keinen eCH-Standard, oder er ist erst in Arbeit; der Kanton entscheidet, ob sein Entwurf eSH gilt oder ob er bei eCH einen Standard beantragt.',
  divergenz_offen:'Dieselbe Angabe ist auf den einen Formularen Pflicht, auf den anderen nicht, ohne erkennbare Praxis; der Kanton legt fest, was gilt.',
  offen:'Keine Norm nennt die Angabe, und das Formular allein zeigt nicht, ob die Aufgabe sie zwingend braucht; der Kanton entscheidet.',
  dsfa:'Mindestens drei oder die Hälfte der Datenfelder sind besonders schützenswert; ob es eine Datenschutz-Folgenabschätzung braucht, ist noch zu entscheiden.',
  dup:'Ein anderes Formular verlangt fast dieselben Angaben; der Kanton entscheidet, ob die beiden zusammengelegt werden.',
  ech:'Die Databank hat die Angabe noch nicht mit dem eCH-Katalog verglichen oder das genaue Element noch nicht bestimmt.',
  zuordnung:'Die Databank hat die Angabe dem falschen eCH-Element zugeordnet und korrigiert das; am Formular liegt es nicht.',
  echalt:'Der zugeordnete eCH-Standard ist aufgehoben, abgelöst oder sistiert; die Databank ersetzt ihn durch den Nachfolger.',
  ermitteln:'Die Databank hat für diese Angaben noch keine Rechtsgrundlage gesucht; das sagt nichts über die Verwaltung aus.',
  sensibel_art5:'Für eine besonders schützenswerte Angabe genügt die Aufgabe allein nicht (KDSG Art. 5 Abs. 1); die Databank hat die nötige Grundlage noch nicht benannt.',
  zweck:'Wozu die Angaben dieses Formulars bearbeitet werden, hat die Databank noch nicht festgehalten.',
  empf:'Ob und an wen die Angaben weitergegeben werden, hat die Databank noch nicht belegt.',
  rechtsmittel:'Das Verfahren endet mit einem anfechtbaren Entscheid; das Rechtsmittel dagegen hat die Databank noch nicht belegt.',
  rechtsmittel_default:'Gezeigt wird die allgemeine Regel des VRG; ob ein Fachgesetz vorgeht, hat die Databank noch nicht geprüft.',
  entscheid_art:'Was am Ende des Verfahrens steht (Bewilligung, Verfügung, Eintrag …), liess sich aus dem DVSH nicht belegen; die Databank klärt es.',
  pruefung_faellig:'Die Databank muss nachsehen, ob ihre Kopie noch die aktuelle Fassung ist; das ist kein Befund über das Formular.',
  'keine-felder':'Die Databank hat die Angaben dieses Formulars noch nicht erfasst.'};
const fehltName=k=>todoCat(k)[1];
// [name, sentence] per category, for the pages that read both
const FEHLT_WORT=Object.fromEntries(Object.entries(FEHLT_SATZ).map(([k,t])=>[k,[fehltName(k),t]]));
// the page that treats a category for the whole canton
const FEHLT_SEITE={divergenz:['katalog','Alle Angaben'],divergenz_offen:['katalog','Alle Angaben'],begriff:['begriffe','Bezeichnungen'],
  kein_standard:['esh','Ohne eCH-Standard'],dsfa:['register','Zweck, Empfänger, Fristen'],zweck:['register','Zweck, Empfänger, Fristen'],empf:['register','Zweck, Empfänger, Fristen']};
// who acts: the heading of its categories, the entry for all of them, and the same as a part of a sentence
// (the heading is the label of the tone, as in the legend)
const FX_WER={act:[tonLabel('act'),'Alles, was die Dienststelle ändern kann','kann die Dienststelle selbst angleichen'],
  dec:[tonLabel('dec'),'Alles, was der Kanton entscheidet','wartet auf einen Entscheid des Kantons','warten auf einen Entscheid des Kantons'],
  open:[tonLabel('open'),'Alles, was die Databank noch klärt','klärt die Databank noch']};
const FX_STUFE={1:'Alles zum Datenstandard',2:'Alles zur Rechtsgrundlage',3:'Alles zu Zweck, Empfängern, Rechtsmitteln und Verfahren',4:'Alles zu Bestand und Aktualität'};
const FX_TONE=['act','dec','open'];
const fxEinheit=(k,n)=>`${nf(n)} ${catWord(k,n)}`;

// ---- DVSH groupings of services that are not an office with a leadership of their own ----
// their contact is another office (checked against the DVSH harvest; the DVSH data stays as it is)
const SAMMEL=new Set(['Allgemein','Weitere Dienste','Departementssekretariat']);
const sammelTag=d=>SAMMEL.has(d.name)?` <span class="sammel" title="Im DVSH-Dienstleistungsmodell eine Sammelgruppe von Services, keine Dienststelle mit eigener Leitung; der Kontakt ist der, den das DVSH für diese Gruppe führt">Sammelgruppe im DVSH — keine eigene Leitung</span>`:'';

// ---- «Weitere»: filters on a property of the Service or of the Formular ----
// [key, text, about 'svc' (a Service; its number counts Services) or 'form', test]
const fxVoll=f=>{const S=f.standard||{}; return S.punkte>0&&S.mit_element===S.punkte;};
// the channel the DVSH names for the Service of a Formular (submission_channel), not the Formular's own form
const fxOnline=f=>f.submission_channel==='online_formular';
// the Formulare whose Angaben cite a law with a newer edition in force (wirkung.uebersicht.betroffen)
const FX_NEUERE=new Set(((((WIRK||{}).uebersicht||{}).betroffen||{}).formulare)||[]);
const FX_WEITERE=[
  ['ohne-formular','Service ohne Formular','svc',z=>!z.f],
  ['nicht-dvsh','Service nicht im DVSH','svc',z=>!(z.s.marken||{}).dvsh],
  ['nicht-live','Service nicht auf services.sh.ch','svc',z=>!(z.s.marken||{}).live],
  ['datei-nicht-dvsh','Datei nicht im DVSH','form',z=>!(z.f.marken||{}).dvsh],
  ['formular-nicht-live','Formular nicht live auf services.sh.ch','form',z=>!(z.f.marken||{}).live],
  ['eformular','eFormular aus dem DVSH (ohne eigene Datei)','form',z=>z.f.file_type==='eformular'],
  ['online-eigen','Formular selbst als Online-Formular','form',z=>z.f.file_type==='eformular'||(z.f.live||{}).stand==='online_live'],
  ['online','Service laut DVSH online einzureichen','form',z=>fxOnline(z.f)],
  ['unterschrift','Unterschrift von Hand verlangt','form',z=>z.f.signature_requirement==='handschriftlich'],
  ['besonders','Besonders schützenswerte Angaben','form',z=>(z.f.data_fields||[]).some(d=>d.sensitive)],
  ['voll-ech','Alle Angaben mit eCH-Element','form',z=>fxVoll(z.f)],
  ['fast-ech','Mindestens 80 %, aber nicht alle Angaben mit eCH-Element','form',z=>{const S=z.f.standard||{}; return S.punkte>0&&S.mit_element<S.punkte&&z.f.exchange_pct>=80;}],
  ['voll-ech-online','Alle Angaben mit eCH-Element, Service laut DVSH online einzureichen','form',z=>fxVoll(z.f)&&fxOnline(z.f)],
  ['neuere-fassung','Stützt sich auf ein Gesetz, von dem eine neuere Fassung gilt','form',z=>FX_NEUERE.has(z.f.id)]];

// ---- the rows of the list, built once when the page is first opened ----
// a row z is a Formular (z.f) or a Service without one; z.s its Service or collection (z.sam), z.k the
// values it has in each select (d, t, f, w), z.name the text the search reads, z.ang the names of the
// Angaben it asks for, z.its its open points
let _fx=null;
function fxIndex(){
  if(_fx) return _fx;
  const Z=[], texte={};
  const zeile=(s,f,sam)=>{
    const dn=(f?f.dienststelle:s.dienststelle)||'(ohne Dienststelle)', d=dstByName[dn];
    const z={s,f,sam,dn,dep:((d&&d.department)||s.department||'(ohne Departement)').trim(),its:f?fxPunkte(f):[],k:{}};
    z.titel=f?f.title:s.name;
    z.name=[f&&f.title,s.name,s.name_alt,dn].filter(Boolean).join(' ').toLowerCase();
    z.ang=f?fxAngaben(f):[];
    z.k.d=[d?d.slug:dn];
    // a collection is no Service and has no Thema
    z.k.t=sam?[]:(s.themen||[]).length?s.themen.map(t=>String(t.id)):['ohne'];
    z.k.f=[...new Set(z.its.flatMap(i=>[i.cat,'wer-'+itemTon(i),'stufe-'+itemStufe(i)]))];
    z.k.w=FX_WEITERE.filter(([,,um,test])=>(um==='svc'?!sam:!!f)&&test(z)).map(x=>x[0]);
    z.its.forEach(i=>{(texte[i.cat]=texte[i.cat]||new Set()).add(i.detail||'');});
    Z.push(z);};
  SVCS.forEach(s=>{const F=formsByService[s.id]||[]; if(F.length) F.forEach(f=>zeile(s,f,false)); else zeile(s,null,false);});
  SAMMLUNGEN.forEach(s=>(formsByService[s.id]||[]).forEach(f=>zeile(s,f,true)));
  // a category whose finding reads the same on every Formular says it once, above the list
  const gleich={}; Object.entries(texte).forEach(([k,S])=>{if(S.size===1) gleich[k]=[...S][0];});
  return _fx={Z,gleich};
}
// the names of the Angaben a Formular asks for: [its own name, what the search reads] — the search also
// reads the uniform name of the Angabe («AHV-Nummer» finds «Versicherten-Nr.»; angaben.js angIndex)
function fxAngaben(f){
  const by=angIndex().by, M=new Map();
  (f.data_fields||[]).forEach(x=>[x,...(x.subfields||[])].forEach(u=>{const n=u&&typeof u==='object'&&u.name; if(!n) return;
    if(!M.has(n)) M.set(n,new Set()); const A=u.angabe_kennung&&by[u.angabe_kennung]; if(A&&A.name&&A.name!==n) M.get(n).add(A.name);}));
  return [...M].map(([n,S])=>[n,[n,...S].join(' ').toLowerCase()]);
}
// the open points of a Formular, most important first. A pair of similar Formulare is counted on one of
// the two (export_json); the other is just as affected: it carries the point without a second count
function fxPunkte(f){
  const its=(f.handlungsbedarf||[]).slice();
  if(!its.some(i=>i.cat==='dup')&&(f.similar||[]).some(s=>!s.verdict&&s.form_id<f.id)) its.push({cat:'dup',n:0,partner:true});
  return its.sort(byPrio);
}
const fxSumme=(its,t)=>its.reduce((a,i)=>a+(itemTon(i)===t?i.n:0),0);

// ---- filters ----
// the words of the search field: all of them in the name of the Formular, its Service or its
// Dienststelle — or, from three letters on, in the name of one Angabe it asks for (then those names)
function fxSuche(z,toks){
  if(!toks.length||toks.every(t=>z.name.includes(t))) return true;
  if(toks.join('').length<3) return false;
  const A=z.ang.filter(([,l])=>toks.every(t=>l.includes(t))).map(x=>x[0]);
  return A.length?A:false;
}
// the rows that pass every filter, and for each select the numbers its entries would give: what a
// choice shows while the OTHER filters stay as they are
function fxFiltern(F){
  const L=[], N={d:{},t:{},f:{},w:{}}, toks=String(F.q||'').toLowerCase().split(/\s+/).filter(Boolean);
  fxIndex().Z.forEach(z=>{
    const q=fxSuche(z,toks); if(!q) return;
    const fehl=['d','t','f','w'].filter(a=>F[a]!=null&&!z.k[a].includes(String(F[a])));
    if(fehl.length>1) return;
    if(!fehl.length) L.push(Object.assign({treffer:q===true?null:q},z));
    (fehl.length?fehl:['d','t','f','w']).forEach(a=>z.k[a].forEach(k=>{const e=N[a][k]=N[a][k]||{n:0,svc:new Set()};
      if(z.f) e.n++; e.svc.add(z.s.id);}));
  });
  return {L,N};
}
const themaVon=id=>(DATA.themenkatalog||[]).find(t=>String(t.id)===String(id))||null;
// two Themen of one name in one catalogue: their Bereich tells them apart
const fxZwilling=t=>(DATA.themenkatalog||[]).some(y=>y!==t&&y.gruppe===t.gruppe&&y.katalog===t.katalog);
// a value of the address this page knows; another one is left out and named above the list
const FX_KENNT={d:v=>!!dstBySlug[v], t:v=>v==='ohne'||!!themaVon(v), q:()=>true,
  f:v=>!!TODO_BY[v]||/^wer-(act|dec|open)$/.test(v)||(/^stufe-\d$/.test(v)&&STUFEN.some(s=>'stufe-'+s.n===v)),
  w:v=>FX_WEITERE.some(x=>x[0]===v)};
const FX_ART={d:'Dienststelle',t:'Thema',f:'Was fehlt',w:'Weitere Filter',q:'Suche'};
// a filter value in words, as the select says it
function fxWort(a,v){
  if(a==='d') return (dstBySlug[v]||{}).name||v;
  if(a==='t'){const t=themaVon(v); return t?`${t.gruppe} (${lab(KAT_DE,t.katalog)}${fxZwilling(t)?' · '+t.bereich:''})`:'Services ohne Thema';}
  if(a==='f'){const w=/^wer-(.*)$/.exec(v), s=/^stufe-(\d)$/.exec(v); return w?FX_WER[w[1]][1]:s?(FX_STUFE[s[1]]||stufeLabel(s[1])):fehltName(v);}
  if(a==='w') return (FX_WEITERE.find(x=>x[0]===v)||[])[1]||v;
  return '«'+v+'»';
}
// the further filters say themselves what they are
const fxVor=a=>a==='w'?'':FX_ART[a]+': ';
const fxSatz=F=>FILTER_ARTEN.filter(a=>F[a]).map(a=>fxVor(a)+fxWort(a,F[a])).join(' · ');
// does the filter «Was fehlt» ask for this point?
const fxGefragt=(i,f)=>i.cat===f||'wer-'+itemTon(i)===f||'stufe-'+itemStufe(i)===f;

// ---- the selects: entries that would show nothing are left out, except the chosen one ----
function fxOptionen(a,F,N){
  const zahl=(k,um)=>{const e=N[a][k]; return e?(um==='svc'?e.svc.size:e.n):0;};
  const opt=(k,txt,um)=>N[a][k]||F[a]===k?`<option value="${esc(k)}">${esc(txt)} (${zahl(k,um)||!N[a][k]?nf(zahl(k,um)):'ohne Formular'})</option>`:'';
  const grp=(l,o)=>o?`<optgroup label="${esc(l)}">${o}</optgroup>`:'';
  if(a==='d'){const D={}; DST.forEach(d=>{const k=(d.department||'(ohne Departement)').trim(); (D[k]=D[k]||[]).push(d);});
    return '<option value="">alle Dienststellen</option>'+Object.keys(D).sort(deptCmp).map(k=>grp(k,
      D[k].sort((x,y)=>x.name.localeCompare(y.name,'de')).map(d=>opt(d.slug,d.name)).join(''))).join('');}
  if(a==='t'){const B=new Map(); (DATA.themenkatalog||[]).forEach(t=>{const k=lab(KAT_DE,t.katalog)+' · '+t.bereich; if(!B.has(k)) B.set(k,[]); B.get(k).push(t);});
    return '<option value="">alle Themen</option>'+[...B].map(([k,L])=>grp(k,L.map(t=>opt(String(t.id),t.gruppe+(fxZwilling(t)?' — '+t.bereich:''))).join(''))).join('')+opt('ohne','Services ohne Thema','svc');}
  if(a==='f') return '<option value="">alle Formulare</option>'+FX_TONE.map(t=>grp(FX_WER[t][0],opt('wer-'+t,FX_WER[t][1])
      +CAT_ORDER.filter(k=>TODO_BY[k]&&catTon(k)===t).map(k=>opt(k,fehltName(k))).join(''))).join('')
    +grp('Nach Gebiet',STUFEN.map(s=>opt('stufe-'+s.n,FX_STUFE[s.n]||stufeLabel(s.n))).join(''));
  return '<option value="">keine</option>'+[['svc','Services'],['form','Formulare']].map(([um,l])=>
    grp(l,FX_WEITERE.filter(x=>x[2]===um).map(x=>opt(x[0],x[1],um)).join(''))).join('');
}

// ---- what is missing on one Formular ----
// the single findings of a text («… · …»); a « · » inside brackets or quotation marks parts nothing
function fxTeile(txt){
  const s=String(txt||''), P=[]; let tief=0, ab=0;
  for(let i=0;i<s.length;i++){const c=s[i];
    if(c==='('||c==='«') tief++; else if(c===')'||c==='»') tief=Math.max(0,tief-1);
    else if(!tief&&s.startsWith(' · ',i)){P.push(s.slice(ab,i)); ab=i+3; i+=2;}}
  P.push(s.slice(ab));
  return (tief?s.split(' · '):P).filter(Boolean);
}
// the pieces of a finding, three in view and the rest folded; html pieces, escaped by the caller.
// One Angabe can deviate in two ways: then there are more pieces than n, and the fold gives no number
function fxStuecke(P,vor,n){
  const lang=P.length>1&&P.reduce((a,p)=>a+p.length,0)/P.length>75, kopf=P.slice(0,3), rest=P.slice(3);
  const set=L=>lang?`<ul>${L.map(p=>`<li>${p}</li>`).join('')}</ul>`:`<span>${L.join(' · ')}</span>`;
  return (vor?`<b>${vor}</b> `:'')+set(kopf)+(rest.length?` <details class="fdruck"><summary>${P.length===n?nf(rest.length)+' weitere':'weitere'}</summary>${set(rest)}</details>`:'');
}
function fxTexte(z,i){
  if(i.cat==='dup'){
    const P=(z.f.similar||[]).filter(s=>!s.verdict&&formById[s.form_id]).map(s=>({s,p:formById[s.form_id]})), alle=[z.f,...P.map(x=>x.p)];
    // partners of the same title: their Service tells them apart, and where that is the same too, their file
    const wer=p=>{const G=alle.filter(o=>o.title===p.title); if(G.length<2) return '';
      const sv=svcById[p.service_id], gleich=G.filter(o=>o.service_id===p.service_id).length>1;
      return [sv?'Service: '+svcLink(sv.id,esc(sv.name),'dlink lt'):'',gleich?fxDatei(p):''].filter(Boolean).join(', ')+', ';};
    return P.map(({s,p})=>`${formLink(p.service_id,p.id,esc(p.title),'dlink lt')} (${wer(p)}${nf(Math.round(100*s.jaccard))} % gleiche Felder)`);}
  return fxTeile(i.detail).map(esc);
}
// which file of a Formular is meant, where two have the same title (html)
const fxDatei=f=>f.source_file?'Datei «'+esc(String(f.source_file).split('/').pop())+'»':f.file_type==='eformular'?'eFormular':'Nr. '+esc(f.id);
// the number of a point in words — left out where the point is the whole Formular or its text begins with it
const fxZahl=i=>formCat(i.cat)||!i.n||String(i.detail||'').startsWith(fxEinheit(i.cat,i.n))?'':fxEinheit(i.cat,i.n);
function fxFehlt(z,f){
  const its=z.its.filter(i=>fxGefragt(i,f)); if(!its.length) return '';
  const G=fxIndex().gleich;
  if(TODO_BY[f]) return G[f]?'':its.map(i=>{const P=fxTexte(z,i), n=fxZahl(i), paar=i.cat==='dup'; return `<div class="fwas">${fxStuecke(P,!paar&&n&&n+':',paar?P.length:i.n)}</div>`;}).join('');
  // several categories: one line each, its name leads to the place on the page of the Formular
  return `<ul class="fpkte">${its.map(i=>{const P=G[i.cat]?[]:fxTexte(z,i), n=fxZahl(i), kurz=P.length===1&&P[0].length<160;
    return `<li>${/^stufe/.test(f)?SW(itemTon(i)):''}${formLink(z.f.service_id,z.f.id,esc(fehltName(i.cat)),'dlink lt',DIV_SEC(i.cat))}${
      kurz?`<span class="fwas">${[n,P[0]].filter(Boolean).join(': ')}</span>`:P.length?`<details class="fdruck"><summary>${n||nf(P.length)}</summary><div class="fwas">${P.join(' · ')}</div></details>`:''}</li>`;}).join('')}</ul>`;
}

// ---- the list ----
// a title is never cut at its end (the long ones differ only there): a very long one loses its middle,
// cut between two words
const fxTitel=t=>{t=String(t||''); return t.length>190?`${esc(t.slice(0,106).replace(/\s+\S*$/,''))} … ${esc(t.slice(-76).replace(/^\S*\s+/,''))}`:esc(t);};
// the share of Angaben with an eCH element in whole percent, as the export rounds it (form.exchange_pct,
// Python round: a half goes to the even number) — never 100 % while one is missing. One formatter for the
// column: a Formular's row reads the export's figure, a group row rounds its sums the same way
const fxProz=(p,mit,von)=>p==null?'—':p>=100&&mit<von?'> 99 %':nf(p)+' %';
const fxRund=x=>{const r=Math.round(x); return Math.abs(x%1)===0.5&&r%2?r-1:r;};
const fxPct=f=>{const S=f.standard||{}; return fxProz(f.exchange_pct,S.mit_element,S.punkte);};
const fxPctSum=S=>S.punkte?fxProz(fxRund(100*(S.mit_element||0)/S.punkte),S.mit_element||0,S.punkte):'—';
// the one-decimal share of a group row as its title: the figure the head of the Dienststelle's page shows
const fxPctTitel=S=>S.punkte?` title="${esc(pctTxt(S.mit_element||0,S.punkte))}"`:'';
function fxZeile(z,F,opt){
  const f=z.f, o=opt||{};
  if(!f){
    // the channel as the DVSH names it, never a guessed one
    const ep=z.s.dvsh?z.s.dvsh.endpoint_typ:null;
    const kanal=!z.s.dvsh?'nicht im DVSH':ep?(o.nur?'':'Kanal laut DVSH: ')+lab(ENDPOINT_DE,ep):'kein Kanal im DVSH hinterlegt';
    return `<tr class="fohne"><td class="fn">${svcLink(z.s.id,fxTitel(z.s.name),'fl')}${F.t==='ohne'?fxGrund(z.s):''}</td><td class="fk" colspan="5">${o.nur?'':'ohne Formular · '}${esc(kanal)}</td></tr>`;}
  const S=f.standard||{}, single=TODO_BY[F.f]?F.f:'';
  const neben=[o.sam?dstLink(z.dn,'fs'):'',
    !z.sam&&!o.kind&&!sameName(f.title,z.s.name)?'Service: '+svcLink(z.s.id,esc(z.s.name),'fs'):'',
    // two Formulare of one Service with the same title: which file is meant
    o.datei?fxDatei(f):''].filter(Boolean).join(' · ');
  const n=t=>{const x=fxSumme(z.its,t); return `<td class="num${x?'':' z'}" data-l="${FX_SPALTE[t]}">${nf(x)}</td>`;};
  return `<tr${o.kind?' class="fkind"':''}><td class="fn"><a class="fl" href="#fields/${encodeURIComponent(f.service_id)}/form-${encodeURIComponent(f.id)}${single&&DIV_SEC(single)?'~'+DIV_SEC(single):''}" data-nav="1"${f.title.length>190?` title="${esc(f.title)}"`:''}>${fxTitel(f.title)}</a>${
      neben?`<div class="fneben">${neben}</div>`:''}${
      z.treffer?`<div class="fwas">verlangt ${z.treffer.slice(0,4).map(x=>'«'+esc(x)+'»').join(', ')}${z.treffer.length>4?` und ${nf(z.treffer.length-4)} weitere`:''}</div>`:''}${
      F.t==='ohne'&&!o.kind?fxGrund(z.s):''}${F.f?fxFehlt(z,F.f):''}</td>
    <td class="num" data-l="Angaben">${nf(S.punkte||0)}</td><td class="num" data-l="mit eCH-Element">${fxPct(f)}</td>${FX_TONE.map(n).join('')}</tr>`;
}
const FX_SPALTE={act:'Dienststelle',dec:'Kanton',open:'Databank'};
const fxGrund=s=>s.themen_grund?`<div class="fwas">${esc(s.themen_grund)}</div>`:'';
// the rows of one Dienststelle, A–Z; the Formulare of a Service with several stand together under it
function fxZeilen(L,F,nur){
  const S=new Map(); L.forEach(z=>{if(!S.has(z.s.id)) S.set(z.s.id,[]); S.get(z.s.id).push(z);});
  return [...S.values()].map(G=>({G,t:G.length>1?G[0].s.name:G[0].titel})).sort((a,b)=>a.t.localeCompare(b.t,'de',{numeric:true}))
    .map(({G})=>{
      const nT={}; (formsByService[G[0].s.id]||[]).forEach(f=>{nT[f.title]=(nT[f.title]||0)+1;});
      if(G.length===1) return fxZeile(G[0],F,{nur,datei:G[0].f&&nT[G[0].f.title]>1});
      const s=G[0].s, alle=(formsByService[s.id]||[]).length;
      return `<tr class="fgrp"><td colspan="6">${svcLink(s.id,esc(s.name),'dlink')} <span class="fs">${G.length<alle?`${nf(G.length)} von ${nf(alle)} Formularen`:pl(G.length,'Formular','Formulare')}</span>${F.t==='ohne'?fxGrund(s):''}</td></tr>`
        +G.sort((a,b)=>a.titel.localeCompare(b.titel,'de',{numeric:true})).map(z=>fxZeile(z,F,{kind:true,datei:nT[z.f.title]>1})).join('');}).join('');
}
function fxListe(L,F){
  if(!L.length) return '';
  // only Services without a Formular: the list then names their channel, not figures of a Formular
  const svc=L.filter(z=>!z.sam), sam=L.filter(z=>z.sam), nForm=A=>A.filter(z=>z.f).length, nur=!nForm(L);
  const zahl=A=>{const n=nForm(A), o=A.length-n; return [n&&pl(n,'Formular','Formulare'),o&&pl(o,'Service','Services')+(nur?'':' ohne Formular')].filter(Boolean).join(' · ');};
  const D={}; svc.forEach(z=>{const d=D[z.dep]=D[z.dep]||{}; (d[z.dn]=d[z.dn]||[]).push(z);});
  // the whole list: the group rows carry the figures of a Dienststelle (dienststellen_uebersicht, all its
  // Formulare) and of a Departement (the sum of ALL its Dienststellen there, also those whose Formulare all
  // close the list; the export has no figure of its own). Where these figures cover Formulare listed at the
  // end, the row says so
  const mitZ=!nur&&!F.f&&!F.t&&!F.w&&!F.q;
  const dstZ=d=>({S:d.standard||{},O:d.offen||{},n:(d.formulare||[]).length});
  const depDst=dep=>DST.filter(d=>(d.department||'(ohne Departement)').trim()===dep);
  const alleZ=(Z,hier)=>{if(!Z||Z.n<=hier) return ''; const m=Z.n-hier;
    return ' · '+(hier?`Zahlen aller ${nf(Z.n)} Formulare, ${nf(m)} davon am Schluss der Liste`:m===1?'Zahlen des Formulars am Schluss der Liste':`Zahlen der ${nf(m)} Formulare am Schluss der Liste`);};
  const summe=L=>L.reduce((a,x)=>({S:{punkte:(a.S.punkte||0)+(x.S.punkte||0),mit_element:(a.S.mit_element||0)+(x.S.mit_element||0)},
    O:Object.fromEntries(FX_TONE.map(t=>[t,(a.O[t]||0)+(x.O[t]||0)])),n:a.n+x.n}),{S:{},O:{},n:0});
  const gkopf=(cls,inhalt,Z)=>`<tr class="${cls}${Z?' fmitz':''}"><th scope="rowgroup"${Z?'':' colspan="6"'}>${inhalt}</th>${Z?`<td class="num" data-l="Angaben">${nf(Z.S.punkte||0)}</td><td class="num" data-l="mit eCH-Element"${fxPctTitel(Z.S)}>${fxPctSum(Z.S)}</td>${
    FX_TONE.map(t=>`<td class="num${Z.O[t]?'':' z'}" data-l="${FX_SPALTE[t]}">${nf(Z.O[t]||0)}</td>`).join('')}`:''}</tr>`;
  let h='';
  Object.keys(D).sort(deptCmp).forEach(dep=>{
    const R=Object.values(D[dep]).flat(), ZD=mitZ&&Object.keys(D[dep]).every(dn=>dstByName[dn])?summe(depDst(dep).map(dstZ)):null;
    if(!F.d) h+=`<tbody>${gkopf('fdep',`${esc(dep)} <span>${zahl(R)}${alleZ(ZD,nForm(R))}</span>`,ZD)}</tbody>`;
    Object.keys(D[dep]).sort((a,b)=>a.localeCompare(b,'de')).forEach(dn=>{const G=D[dep][dn], d=dstByName[dn], extra=sam.filter(z=>z.dn===dn).length, ZS=mitZ&&d?dstZ(d):null;
      h+=`<tbody>${F.d?'':gkopf('fdst',`${d?listLink(Object.assign({},F,{d:d.slug}),esc(dn),'dlink'):esc(dn)}${d?sammelTag(d):''} <span>${zahl(G)}${
        ZS?alleZ(ZS,nForm(G)):extra?` · ${nf(extra)} ohne Service am Schluss der Liste`:''}</span>`,ZS)}${fxZeilen(G,F,nur)}</tbody>`;});});
  // the collections close the list: their documents belong to no Service of the canton
  if(sam.length){
    h+=`<tbody><tr class="fdep"><th scope="rowgroup" colspan="6">Keinem Service zugeordnet <span>${pl(sam.length,'Formular','Formulare')}</span></th></tr></tbody>`
      +SAMMLUNGEN.map(S=>{const G=sam.filter(z=>z.s.id===S.id).sort((a,b)=>a.titel.localeCompare(b.titel,'de',{numeric:true})); if(!G.length) return '';
        return `<tbody><tr class="fdst"><th scope="rowgroup" colspan="6">${svcLink(S.id,esc(S.name),'dlink')} <span>${pl(G.length,'Formular','Formulare')}</span></th></tr>${G.map(z=>fxZeile(z,F,{sam:!F.d})).join('')}</tbody>`;}).join('');}
  return `<table class="fliste"><caption class="vh">Formulare und Services in der gewählten Auswahl</caption>
    ${nur?'<thead><tr><th scope="col">Service</th><th scope="col" colspan="5" class="num foff">Kanal laut DVSH</th></tr></thead>':`<thead><tr><th rowspan="2" scope="col">Formular</th><th rowspan="2" scope="col" class="num">Angaben</th><th rowspan="2" scope="col" class="num">mit eCH-<br>Element</th><th colspan="3" scope="colgroup" class="foff">Offene Punkte — wer handelt</th></tr>
    <tr>${FX_TONE.map(t=>`<th scope="col" class="num">${SW(t)}${FX_SPALTE[t]}</th>`).join('')}</tr></thead>`}${h}</table>`;
}

// ---- the blocks above the list: what the reader chose ----
// one Dienststelle: contact, figures, and folded what it can align on its Formulare
function fxKopfDienststelle(slug,F){
  const d=dstBySlug[slug], S=d.standard||{}, O=d.offen||{}, MZ=massnahmenOf(d), nF=(d.formulare||[]).length, K=(DATA.kopfzahlen||{}).standard_ech||{};
  const wer=t=>{const n=O[t]||0, w=FX_WER[t]; return `<li>${SW(t)}${n?listLink({d:slug,f:'wer-'+t},pl(n,'Punkt','Punkte')):'0 Punkte'} ${n===1?w[2]:w[3]||w[2]}</li>`;};
  const mz=x=>`<li><b>${esc(x.aktion)}</b> — ${formCat(x.cat)?pl(x.formulare,'Formular','Formulare'):fxEinheit(x.cat,x.n)+' in '+pl(x.formulare,'Formular','Formularen')}
      <div class="small muted">${x.formulare>1?'am meisten: ':''}${x.gross.map(g=>formLink(g.f.service_id,g.f.id,fxTitel(g.f.title),'dlink lt',DIV_SEC(x.cat))+(x.formulare>1&&!formCat(x.cat)?` (${nf(g.n)})`:'')).join(' · ')}${
        x.formulare>1?`<span class="noprint"> · ${listLink({d:slug,f:x.cat},'alle zeigen ›','inl')}</span>`:''}</div></li>`;
  // the pages that show this Dienststelle from another side, under the names the navigation gives them —
  // each only where that page has it: Formulare (Verzeichnis), a recorded disclosure (Datenfluss)
  const eigene=DATA.forms.filter(x=>dstOf(x)===d.name);
  const mehr=[['register','d-'+slug,eigene.length],['datenfluss','d-'+slug,eigene.some(x=>(x.disclosures||[]).length)],['gestaltung','dienststellen',true]]
    .filter(([t,,da])=>da&&BEREICH_VON[t]).map(([t,sub])=>goLink(t,sub,esc(fxSeite(t))+' ›','inl'));
  return `<section class="card fkopf"><h2>${esc(d.name)}${sammelTag(d)} <span class="fs">${esc(d.department||'(ohne Departement)')}</span></h2>
    <p>${kontaktHtml(d.kontakt)}</p>
    <p>${pl((d.services||[]).length,'Service','Services')} · ${pl(nF,'Formular','Formulare')}${S.punkte?` · ${pctTxt(S.mit_element,S.punkte)} der ${pl(S.punkte,'Angabe','Angaben')} haben ein eCH-Element${K.von?` (ganzer Kanton ${pctTxt(K.wert,K.von)})`:''}`:''}</p>
    ${nF?`<ul class="fwer">${FX_TONE.map(wer).join('')}</ul>`:''}
    ${mehr.length?`<p class="noprint">Mehr zu dieser Dienststelle: ${mehr.join(' · ')}</p>`:''}
    ${MZ.length?`<details class="${F.f?'noprint':'fdruck'}"><summary>Was die Dienststelle an ihren Formularen angleichen kann (${nf(MZ.length)})</summary><ol class="massn">${MZ.map(mz).join('')}</ol></details>`
      :nF?'<p>An ihren Formularen muss die Dienststelle selbst nichts angleichen.</p>':''}</section>`;
}
// the name of a page as the navigation gives it (BEREICHE, rahmen.js)
const fxSeite=t=>{for(const b of BEREICHE) for(const x of b.seiten) if(x[0]===t) return x[1]; return t;};
// one Thema: what it is, and folded the Angaben several of its Services ask for
function fxKopfThema(id){
  if(id==='ohne') return `<section class="card fkopf"><h2>Services ohne Thema</h2><p>Diese Services stehen unter keiner Themengruppe von eCH-0049; der Grund steht bei jedem.</p></section>`;
  const t=themaVon(id), W=t.wiederholt||[], nM=(t.services_modelliert||[]).length;
  const row=w=>`<tr><td><b>${esc(w.label||'')}</b> <span class="mono muted">${codeBrk(w.element)}</span></td><td>${
    `<details class="fdruck"><summary>${nf(w.services.length)} Services</summary>${w.services.map(sid=>svcById[sid]).filter(Boolean).map(s=>svcLink(s.id,esc(s.name),'dlink lt')).join(' · ')}</details>`}</td></tr>`;
  return `<section class="card fkopf"><h2>${esc(t.gruppe)} <span class="fs">${esc(t.bereich)} · ${esc(lab(KAT_DE,t.katalog))}</span></h2>
    <p>Eine Themengruppe des Standards eCH-0049, nach dem Behörden ihre Angebote ordnen${t.n_services?`: ${pl(t.n_services,'Service','Services')} des Kantons bei ${pl(t.n_dienststellen||0,'Dienststelle','Dienststellen')}`:'. In der Databank steht kein Service dazu'}.</p>
    ${t.n_formulare?`<p>${nf(t.n_angaben)} Angaben in ${pl(t.n_formulare,'erfasstem Formular','erfassten Formularen')}, davon ${nf(t.n_einwohnerregister)} im Einwohnerregister geführt und ${nf(t.n_ohne_standard)} ohne eCH-Element · ${pl(t.n_beilagen,'verlangte Beilage','verlangte Beilagen')} · Unterschrift von Hand: ${nf(t.n_unterschrift)} von ${pl(t.n_formulare,'Formular','Formularen')} · Service laut DVSH online einzureichen: ${nf(t.n_online)} von ${pl(t.n_formulare,'Formular','Formularen')}</p>`:''}
    ${W.length?`<details class="fdruck"><summary>Angaben, die mehrere Services dieses Themas verlangen (${nf(t.n_wiederholt)})</summary>
      <p>Das zeigt, was sich im Angebot überschneidet — nicht, was eine einzelne Person doppelt angeben muss: Viele dieser Services sind Alternativen. ${t.n_ueberschneidungen?`${nf(t.n_ueberschneidungen)}-mal verlangt ein Service eine Angabe, die schon ein anderer Service dieses Themas verlangt. `:''}Verglichen sind die ${pl(nM,'Service','Services')} mit erfassten Formularen.</p>
      <div class="tscroll"><table class="ft"><thead><tr><th>Angabe</th><th>Verlangt von</th></tr></thead><tbody>${W.map(row).join('')}</tbody></table></div>
      ${t.n_wiederholt>W.length?`<p>Gezeigt sind die ${nf(W.length)} häufigsten.</p>`:''}</details>`:''}</section>`;
}
// what is missing: a single category with its sentence, or the categories of a group
function fxKopfFehlt(F,L){
  const f=F.f, P=L.flatMap(z=>z.its.filter(i=>fxGefragt(i,f))), nF=L.length;
  if(TODO_BY[f]){
    const t=catTon(f), n=P.reduce((a,i)=>a+i.n,0), g=fxIndex().gleich[f], s=FEHLT_SEITE[f], lang=todoCat(f)[4], tu=AKTION[f];
    // where a point is the whole Formular, the line above the list already gives the number
    const zeile=[!nF?'Zurzeit kein offener Punkt dieser Art in dieser Auswahl.':formCat(f)?'':`<b>${fxEinheit(f,n)} ${f==='dup'?'aus':'in'} ${pl(nF,'Formular','Formularen')}</b>`,
      nF&&g?`Überall derselbe Befund: ${esc(g)}`:'', s?`Für alle Formulare zusammen: ${goLink(s[0],'',esc(s[1])+' ›','inl')}`:''].filter(Boolean);
    return `<section class="card fkopf"><h2>${esc(fehltName(f))} ${stBadge(t,esc(tonLabel(t)),tonTip(t))}</h2>
      <p>${esc(FEHLT_SATZ[f]||lang)}</p>
      ${zeile.length?`<p>${zeile.join(' · ')}</p>`:''}
      ${FEHLT_SATZ[f]&&lang?`<details class="noprint"><summary>Genauer</summary><p>${esc(lang)}${tu?` <b>Zu tun:</b> ${esc(tu)}.`:''}</p></details>`:''}</section>`;}
  const w=/^wer-(.*)$/.exec(f), st=/^stufe-(\d)$/.exec(f), K={};
  P.forEach(i=>{const e=K[i.cat]=K[i.cat]||{n:0,f:0}; e.n+=i.n; e.f++;});
  const n=P.reduce((a,i)=>a+i.n,0);
  return `<section class="card fkopf"><h2>${esc(fxWort('f',f))}${w?' '+stBadge(w[1],esc(tonLabel(w[1])),tonTip(w[1])):''}</h2>
    <p>${w?`${pl(n,'Punkt','Punkte')} in ${pl(nF,'Formular','Formularen')}${w[1]==='open'?' — Arbeit an der Databank, kein Befund über die Verwaltung':''}. Einzeln ansehen:`
      :esc((STUFEN.find(s=>s.n===Number(st[1]))||{}).text||'')}</p>
    <ul class="fkat">${CAT_ORDER.filter(k=>K[k]).map(k=>`<li>${w?'':SW(catTon(k))}${listLink(Object.assign({},F,{f:k}),esc(fehltName(k)),'dlink lt')} <span class="muted">${pl(K[k].f,'Formular','Formulare')}</span></li>`).join('')}</ul>
    ${fxAusser(F,w&&w[1])}</section>`;
}
// what the same colour asks beyond the Formulare, on other pages: [page, section, words, is there data]
const FX_AUSSER={
  dec:['Ausserdem entscheidet der Kanton, an keinem einzelnen Formular',[['rules','speichern','Schutzstufe der Datenfelder',
    ()=>DATA.forms.some(f=>(f.data_fields||[]).some(d=>!d.schutzstufe))],
    ['onceonly','offen','Zugriff auf Register und Angaben über Angehörige',()=>!!DATA.register],['datenmodell','parteien','Liste der Rollen',()=>!!DATA.parteien],
    ['datenmodell','konzepte','ein Element je Angabe',()=>!!DATA.konzepte],['gestaltung','kanton','Gestaltungsmerkmale ohne klare Praxis',()=>!!(GEST&&(GEST.entscheide||[]).length)]]],
  act:['Ausserdem bei den Dienststellen, an keinem einzelnen Formular',[['abgleich','korrekturen','Was auf services.sh.ch zu korrigieren ist',
    ()=>!!((((DATA.quellenabgleich||{}).portal)||{}).korrekturen||[]).length]]]};
// only on the list of the whole canton: a Dienststelle or a Thema chosen narrows the list to it
function fxAusser(F,t){
  const A=FX_AUSSER[t]; if(!A||F.d||F.t) return '';
  const L=A[1].filter(([tab,,,da])=>BEREICH_VON[tab]&&da()).map(([tab,sub,txt])=>goLink(tab,sub,esc(txt)+' ›','inl'));
  return L.length?`<p>${A[0]}: ${L.join(' · ')}</p>`:'';
}

// ---- the page ----
// «N Formulare in M Services»; N is the number the selects show. The Formulare of the collections and
// the Services without a Formular are named apart: neither counts as a Service with a Formular
function fxAnzahl(L){
  const f=L.filter(z=>z.f), mit=f.filter(z=>!z.sam), sam=f.length-mit.length, ohne=L.length-f.length, M=pl(new Set(mit.map(z=>z.s.id)).size,'Service','Services');
  const K=!L.length?['Kein Formular und kein Service passt zu dieser Auswahl']:!f.length?[pl(ohne,'Service','Services')+' ohne Formular']
    :[pl(f.length,'Formular','Formulare')+(!sam?' in '+M:mit.length?'':' ohne Service'),sam&&mit.length&&`${nf(mit.length)} in ${M}`,sam&&mit.length&&`${nf(sam)} ohne Service`,ohne&&pl(ohne,'Service','Services')+' ohne Formular'];
  return K.filter(Boolean).map((x,i)=>i?` · ${x}`:`<b>${x}</b>`).join('');
}
let _fxZuletzt=null;   // the filters the page was last drawn with
function viewFormulare(){
  const m=document.getElementById('main'), roh=filterLesen(state.sub), F={}, falsch=[];
  Object.entries(roh).forEach(([a,v])=>{if(FX_KENNT[a](v)) F[a]=v; else falsch.push([a,v]);});
  // a part of the address that says nothing here is dropped, and the address follows
  if(falsch.length||(state.sub!=='felder'&&!Object.keys(roh).length)){if(!falsch.length) falsch.push(['',state.sub]); state.sub=filterSub(F);}
  const feld=a=>`<label class="ff"><span>${FX_ART[a]}</span><select id="ff-${a}"></select></label>`;
  m.innerHTML=pageHead('Alle Formulare<span class="vh" id="ff-titel"></span>',
      'Jedes Formular des Kantons mit seinem Service, nach Dienststelle geordnet — und was daran noch offen ist.','','',
      'Die Zahlen rechts: wie viele Angaben ein Formular verlangt, wie viele davon ein Element eines eCH-Standards haben, und seine offenen Punkte nach dem, der sie schliessen kann. Ein Punkt ist je nach Art eine Angabe, ein Feld oder das ganze Formular. In der Zeile einer Dienststelle stehen die Zahlen aller ihrer Formulare, in der Zeile eines Departements die Summe aller seiner Dienststellen; stehen Formulare davon am Schluss der Liste, sagt es die Zeile. Die Zahl in einem Auswahlfeld sagt, wie viele Formulare übrig bleiben.')
    +falsch.map(([a,v])=>`<p class="fhin">${a==='d'?`Eine Dienststelle «${esc(v)}» gibt es in der Databank nicht`:a==='t'?`Ein Thema «${esc(v)}» gibt es in der Databank nicht`:`Den Filter «${esc(a?a+'-'+v:v)}» kennt diese Seite nicht`}. Gezeigt wird die ${Object.keys(F).length?'Liste ohne diesen Filter':'ganze Liste'}.</p>`).join('')
    +`<div class="printonly" id="ff-druck"></div>
    <form class="ffilter noprint" role="search" aria-label="Formulare filtern">
      <label class="ff ffq"><span>Formular, Service oder verlangte Angabe</span><input id="ff-q" type="search" autocomplete="off" placeholder="z. B. Baubewilligung oder AHV-Nummer"></label>${['d','t','f','w'].map(feld).join('')}</form>
    <div class="fchips noprint" id="ff-chips"></div>
    <div id="ff-kopf"></div>
    <div class="fzeile"><p class="fzahl" id="ff-zahl" role="status"></p><span class="fakt noprint"><button type="button" class="srcbtn" id="ff-csv" title="Alle offenen Punkte der gezeigten Formulare als Tabelle (CSV, Semikolon, UTF-8)">Als CSV</button><button type="button" class="srcbtn" id="ff-print" title="Die gezeigte Auswahl drucken oder als PDF sichern">Drucken</button></span></div>
    <div id="ff-liste"></div>`;
  const $=id=>document.getElementById('ff-'+id);
  let jetzt=[];
  // draws everything the filters decide; the fields themselves stay (focus, cursor)
  const zeichne=()=>{
    const {L,N}=fxFiltern(F); jetzt=L;
    ['d','t','f','w'].forEach(a=>{const s=$(a), h=fxOptionen(a,F,N); if(s._h!==h){s._h=h; s.innerHTML=h;} s.value=F[a]||''; s.classList.toggle('on',!!F[a]);});
    const aktiv=FILTER_ARTEN.filter(a=>F[a]);
    $('chips').innerHTML=aktiv.map(a=>`<button type="button" class="tcat" data-weg="${a}" aria-label="Filter entfernen: ${esc(fxVor(a)+fxWort(a,F[a]))}">${fxVor(a)}<b>${esc(fxWort(a,F[a]))}</b> <span aria-hidden="true">×</span></button>`).join('')
      +(aktiv.length?'<button type="button" class="fweg" data-weg="">Alle Filter löschen</button>':'');
    $('chips').querySelectorAll('[data-weg]').forEach(b=>b.onclick=()=>{const a=b.dataset.weg; (a?[a]:FILTER_ARTEN).forEach(x=>{delete F[x];}); if(!F.q) $('q').value=''; neu(); $(a||'q').focus({preventScroll:true});});
    $('kopf').innerHTML=(F.d?fxKopfDienststelle(F.d,F):'')+(F.t?fxKopfThema(F.t):'')+(F.f?fxKopfFehlt(F,L.filter(z=>z.f)):'');
    $('zahl').innerHTML=fxAnzahl(L);
    $('csv').disabled=!L.some(z=>z.its.some(i=>!i.partner));
    $('liste').innerHTML=fxListe(L,F);
    $('titel').textContent=aktiv.length?' · '+aktiv.map(a=>fxWort(a,F[a])).join(' · '):'';
    $('druck').innerHTML=`<p><b>Auswahl:</b> ${esc(fxSatz(F)||'alle Formulare')}<br><b>Stand der Databank:</b> ${esc(fmtDate(String((DATA.datenstand||{}).build||DATA.generated_at||'').slice(0,10)))} · <b>gedruckt am</b> ${new Date().toLocaleDateString('de-CH',{day:'2-digit',month:'2-digit',year:'numeric'})}</p>`;
    wireGo($('kopf')); wireGo($('liste'));
    _fxZuletzt=filterSub(F);
  };
  const neu=()=>{zeichne(); setSub(filterSub(F)); document.title=document.title.replace(/^[^—]*/,m.querySelector('.view').textContent+' ');};
  const q=$('q'); q.value=F.q||'';
  // a pause in typing redraws the list, not every key
  let warte=null; q.oninput=()=>{clearTimeout(warte); warte=setTimeout(()=>{if(!q.isConnected) return; const v=q.value.trim(); if(v===(F.q||'')) return; if(v) F.q=v; else delete F.q; neu();},180);};
  m.querySelector('.ffilter').onsubmit=e=>e.preventDefault();
  ['d','t','f','w'].forEach(a=>{$(a).onchange=()=>{const v=$(a).value; if(v) F[a]=v; else delete F[a]; neu();};});
  $('print').onclick=()=>window.print();
  $('csv').onclick=()=>fxCsv(jetzt);
  // a link on this page to another selection opens it at its top; Back returns to the place (kern.js)
  const weiter=_fxZuletzt!==null&&_lastPage===pageKey()&&_fxZuletzt!==filterSub(F)&&!comingBack();
  zeichne(); wireGo(m);
  if(weiter) window.scrollTo(0,0);
}
// on paper every folded block of this page is open: what is missing, what can be aligned
const _fxAuf=[];
window.addEventListener('beforeprint',()=>{document.querySelectorAll('#main details.fdruck:not([open])').forEach(d=>{d.open=true; _fxAuf.push(d);});});
window.addEventListener('afterprint',()=>{_fxAuf.splice(0).forEach(d=>{d.open=false;});});
// every open point of the Formulare shown, Dienststelle by Dienststelle in priority order
function fxCsv(L){
  const rows=L.filter(z=>z.f).flatMap(z=>z.its.filter(i=>!i.partner).map(i=>({dn:z.dn,f:z.f,i})));
  rows.sort((a,b)=>a.dn.localeCompare(b.dn,'de')||byPrio(a.i,b.i)||String(a.f.title).localeCompare(String(b.f.title),'de'));
  const csv=[['Dienststelle','Departement','Kontakt','Service','Formular','Priorität','Punkt','Wer handelt','Anzahl','Detail']];
  rows.forEach(({dn,f,i})=>{const du=dstByName[dn], svc=svcById[f.service_id];
    csv.push([dn,(du&&du.department)||(svc||{}).department||'',kontaktOf(dn).join(' / '),svc?svc.name:'',f.title,
      stufeLabel(itemStufe(i)),fehltName(i.cat),tonLabel(itemTon(i)),String(i.n),i.detail||'']);});
  const feld=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const txt='﻿'+csv.map(r=>r.map(feld).join(';')).join('\r\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv;charset=utf-8'}));
  a.download='offene-punkte-formulare.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
