// ---------- Was Register schon wissen (#onceonly) ----------
// What a register HOLDS of the Angaben and Beilagen the Formulare ask for (DATA.register,
// DATA.datenmodell — counted in the export), never that the canton may fetch it. One order: the
// registers · the Beilagen an authority already has · the time that could be saved · the open legal
// questions. Addresses: register · g-<group> · r-<register> · beilagen · zeit · offen.
// the name a reader knows, for a narrow column; a register not listed here keeps its full name
const REG_KURZ={einwohnerregister:'Einwohnerregister',infostar:'Infostar (Zivilstand)',uid_register:'UID-Register',handelsregister:'Handelsregister',
  bur:'BUR (Unternehmen)',gwr:'GWR (Gebäude)',grundbuch:'Grundbuch',amtliche_vermessung:'Amtliche Vermessung',gebaeudeversicherung:'Gebäudeversicherung',
  steuerregister:'Steuerregister',ivz:'IVZ (Fahrzeuge)',ahv_versichertenregister:'AHV-Register (UPI)',zemis:'ZEMIS (Migration)',vostra:'Strafregister (VOSTRA)',
  betreibungsregister:'Betreibungsregister',agis:'AGIS (Landwirtschaft)',tvd:'Tierverkehrsdatenbank',hundedatenbank:'Hundedatenbank'};
const regKurz=c=>REG_KURZ[c]||regName(c);
// a cited article on its law page: ref is the number of the law (SR or SHR), nr the article («Art. 8»);
// plain text where the databank does not hold it. txt is html the caller escaped
function artikelLink(ref,nr,txt,cls){
  const l=DATA.laws.find(x=>x.sr_number===ref||x.cantonal_ref==='SHR '+ref), a=l&&(l.articles||[]).find(x=>x.article_no===nr);
  return l?lawLink(l.id,a?a.id:null,txt,cls):txt;
}
function viewOnceonly(){
  const m=document.getElementById('main');
  if(!REG){m.innerHTML=pageHead('Was Register schon wissen','Dieser Export enthält keine Register.')
    +`<div class="nores">${goLink('home','','Zum Start ›','inl')}</div>`; wireGo(m); return;}
  _dmN=0; Object.keys(_dmRest).forEach(k=>{delete _dmRest[k];});
  const sub=(state.sub&&state.sub!=='felder')?state.sub:null;
  const known=new Set(['register','beilagen','zeit','offen',...REG_GRP.map(g=>'g-'+g.key),...Object.keys(REG_BY).map(c=>'r-'+c)]);
  const bad=sub&&!known.has(sub); if(bad) state.sub='felder';
  const GS=REG.gesamt||{}, MO=REG.modell||{}, HI=REG.hinweise||{}, VB=VORB, ZG=DM.zugriff||{}, EA=DM.einwohnerregister_andere||null;
  const ew=REG_GRP.find(g=>g.key==='einwohner'), VF=ew&&ew.vorbefuellbar, MD=DM.modell||null, nReg=Object.keys(REG_BY).length;
  const BZ=DM.beilagen||{register:GS.beilagen_register,ersetzbar:0,je_register:{}}, byReg=BZ.je_register||{};
  const sec=(id,t,b)=>dmSec('oo',id,t,b), fact=(k,v)=>v?`<div><dt>${k}</dt><dd>${v}</dd></div>`:'';

  // (1) the registers: one row each, in their groups; the row opens what the register holds
  const zahl=(n,sg,p,wo)=>n?`<b>${nf(n)}</b> ${plw(n,sg,p)}${wo?`<span class="anwo">auf ${wo}</span>`:''}`:'';
  const zeile=c=>{const k=REG_BY[c]; if(!k) return ''; const z=k.zahlen||{};
    const a=zahl(z.bestaetigt,'Angabe','Angaben',pl(z.formulare_bestaetigt||0,'Formular','Formularen')), b=zahl(z.beilagen,'Beilage','Beilagen','');
    return anZeile('or-'+c,`<b>${esc(k.name)}</b><span class="anwer">${esc(k.inhaber||'')}</span>`,
      a||b?[a,b]:['<span class="muted">keine Angabe der Formulare</span>',''],` data-r="${esc(c)}"`);};
  // the group that holds most first, «Weitere Register» last
  const GRP=REG_GRP.slice().sort((a,b)=>(a.key==='weitere')-(b.key==='weitere')||(b.punkte+b.beilagen)-(a.punkte+a.beilagen));
  const sReg=sec('register',`${pl(nReg,'Register','Register')} und was sie halten`,
    `<p class="gfrage">${nf(GS.mit_register_bestaetigt)} der ${nf(GS.punkte)} verlangten Angaben führt laut einer amtlichen Quelle schon mindestens ein Register. Eine Zeile öffnet, was das Register hält und welche Formulare danach fragen.</p>
     <div class="card anlist">${GRP.map(g=>{const R=(g.register||[]).filter(c=>REG_BY[c]);
       // a group of several registers counts an Angabe once; a group of one repeats nothing
       return `<h3 class="angrp" id="oo-g-${esc(g.key)}">${esc(g.label)}${R.length>1&&g.punkte?` <span>zusammen ${pl(g.punkte,'Angabe','Angaben')} auf ${pl(g.formulare,'Formular','Formularen')}, jede einmal gezählt</span>`:''}</h3>${R.map(zeile).join('')}`;}).join('')}</div>`);
  // an official source opens in a new tab; a file of this repository (an eCH schema under ech_xsd/) is
  // named as a copy in the databank, without a link out; anything else is not drawn as a link
  const quelle=b=>/^https:\/\//.test(b.url)?`<a class="inl" href="${esc(b.url)}" target="_blank" rel="noreferrer" title="${esc(b.zitat||'')}">${esc(b.quelle||b.url)} ↗</a>`
    :/^ech_xsd\/[\w./-]+$/.test(b.url)?`<span title="${esc(b.zitat||'')}">${esc(b.quelle||b.url)}</span>`:esc(b.quelle||'');
  const karte=c=>{const k=REG_BY[c], z=k.zahlen||{}, urls=[], std=(k.standards||[]).map(esc).join(', ');
    (k.belege||[]).forEach(b=>{if(b.url&&!urls.some(u=>u.url===b.url)) urls.push(b);});
    const fms=DATA.forms.filter(f=>f.register&&f.register.je_register&&f.register.je_register[c])
      .map(f=>{const r=f.register.je_register[c]; return {id:f.id,rang:r.bestaetigt*1000+r.beilagen,
        extra:[r.bestaetigt?pl(r.bestaetigt,'Angabe','Angaben')+(r.pflicht?` (${nf(r.pflicht)} Pflicht)`:''):'',r.beilagen?pl(r.beilagen,'Beilage','Beilagen'):''].filter(Boolean).join(', ')};});
    const nA=angIndex().alle.filter(A=>A.reg[c]).length, u=(z.partei_unklar||0)+(z.partei_art_offen||0);
    // whose Angaben the confirmed ones are: the four parts of the export sum to «bestätigt»
    const wessen=z.andere_partei||u?`${nf(z.eigene_partei||0)} über die Person oder Firma, die das Formular einreicht, ${nf(z.andere_partei||0)} über andere (Familie, Arbeitgeber …), bei ${nf(u)} ist es ungeklärt`:'';
    return `<dl class="dmfacts">${fact('Hält',esc(k.inhalt||''))}${fact('Schlüssel',esc(k.schluessel||''))}${
        fact('Angaben der Formulare',z.bestaetigt?`${nf(z.bestaetigt)} auf ${pl(z.formulare_bestaetigt,'Formular','Formularen')}, davon ${nf(z.bestaetigt_pflicht)} Pflicht. ${goLink('katalog',filterSub({f:'register',w:c}),`${pl(nA,'verschiedene Angabe','verschiedene Angaben')} ›`,'inl')}`:'')}${
        fact('Über wen',wessen)}${
        c==='einwohnerregister'&&VF?fact('Vorbefüllbar',`${pl(VF.pflicht,'Pflichtangabe','Pflichtangaben')} auf ${pl(VF.formulare,'Formular','Formularen')}: über die einreichende Person, eindeutig, und nach dem heutigen Wert gefragt. Wo ein Formular nach einem früheren oder neuen Wert fragt${VB&&VB.zeitbezug?` (${pl(VB.zeitbezug.punkte_mit_marke,'Angabe','Angaben')} auf ${pl(VB.zeitbezug.formulare_mit_zeitbezug,'Formular','Formularen')})`:''}, gilt der Eintrag des Registers nicht.`):''}${
        fact('Beilagen',z.beilagen?`${nf(z.beilagen)} auf ${pl(z.formulare_beilagen,'Formular','Formularen')}. ${goLink('onceonly','beilagen','Welche ›','inl')}`:'')}${
        fact('Zugriff',`${stBadge('dec',esc((k.zugriff||[]).length?'Artikel zitiert, nicht geprüft':'offen'),lab(DML.zugriff_status,k.zugriff_status))} ${esc(k.bemerkung||'')} ${(k.zugriff||[]).length?goLink('onceonly','offen','Die Artikel ›','inl'):''}`)}${
        fact('Ebene',esc(lab(DML.register_ebene,k.ebene))+(k.stelle_sh?`; im Kanton Schaffhausen: ${esc(k.stelle_sh)}`:''))}${
        fact('eCH-Standards',std?`${std}${z.obergrenze>z.bestaetigt?`. Mit ihnen tauscht das Register Daten aus; ${nf(z.obergrenze)} Angaben der Formulare gehören zu diesen Standards — nicht für jede ist belegt, dass das Register sie führt.`:''}`:'')}${
        fact('Quellen',urls.map(quelle).join('<br>'))}</dl>
      ${fms.length?`<p class="anab"><b>Formulare, die danach fragen</b> (${nf(fms.length)})</p>${dmFormList(fms,'reg')}`:''}`;};

  // (2) the Beilagen a register issues or holds; a row opens them with the Formulare that ask for them
  const bReg=Object.keys(byReg).sort((a,b)=>(((REG_BY[b]||{}).zahlen||{}).beilagen||0)-(((REG_BY[a]||{}).zahlen||{}).beilagen||0)||regName(a).localeCompare(regName(b),'de'));
  const nichtEr=[[GS.beilagen_original,'weil das Original verlangt ist'],[GS.beilagen_rueckgabe,'weil das Dokument abgegeben oder umgetauscht wird'],[GS.beilagen_identitaet,'weil sie die Identität belegt']].filter(x=>x[0]);
  const sBei=sec('beilagen','Beilagen, die ein Register ausstellt oder hält',
    `<p class="gfrage">${nf(GS.beilagen_register)} der ${nf(GS.beilagen)} verlangten Beilagen stellt ein Register selbst aus oder hält sie — einen Handelsregisterauszug, einen Fahrzeugausweis. ${nf(BZ.ersetzbar)} davon könnte eine Abfrage beim Register ersetzen; die übrigen nicht: ${nichtEr.map(([n,w])=>`${nf(n)}, ${w}`).join('; ')}.</p>
     <div class="card anlist sumbox"><div class="gcap"><b class="sumtot">${nf(GS.beilagen_register)}</b> Beilagen, nach Register</div>${bReg.map(c=>{
       const n=((REG_BY[c]||{}).zahlen||{}).beilagen||0, L=(byReg[c]||[]).slice().sort((a,b)=>b.n-a.n);
       return anZeile('',`<b>${esc(regKurz(c))}</b><span class="anwer">${L.slice(0,2).map(x=>`«${esc(x.bezeichnung)}»`).join(', ')}${L.length>2?` und ${nf(L.length-2)} weitere`:''}</span>`,
         [`<b class="sumn">${nf(n)}</b> ${plw(n,'Beilage','Beilagen')}`],` data-b="${esc(c)}"`);}).join('')}</div>`);
  const beilagen=c=>(byReg[c]||[]).slice().sort((a,b)=>b.n-a.n).map(x=>{const W=Object.entries(x.ersetzt_nicht||{});
    const t=`«${esc(x.bezeichnung)}»${W.length?` <span class="small muted">(nicht ersetzbar: ${W.map(([w,k])=>(x.n>1&&k<x.n?nf(k)+' davon, ':'')+esc(lab(DML.ersetzt_nicht,w))).join('; ')})</span>`:''}`;
    const ids=[...new Set(x.formulare||[])];
    return ids.length===1?`<div class="an1">${t} <span class="muted">—</span> ${anEinFormular(ids[0])}</div>`:anZeile('',t,[pl(ids.length,'Formular','Formulare')],` data-ids="${ids.join(',')}"`);}).join('');

  // (3) the time that could be saved: a model estimate, per Thema folded
  const TK=(DATA.themenkatalog||[]).filter(t=>t.register&&(t.register.minuten_modell||t.register.n_vorbefuellbar_korrigiert)).sort((a,b)=>b.register.minuten_modell-a.register.minuten_modell||a.gruppe.localeCompare(b.gruppe,'de'));
  const sZeit=sec('zeit','Zeit, die sich sparen liesse (Schätzung)',
    `<p class="gfrage">Würde jedes Formular einmal ausgefüllt, wären es höchstens <b>${nf(Math.round(GS.minuten_modell))} Minuten</b>${MD?` — für ${nf(MD.pflicht)} Pflichtangaben und ${nf(MD.beilagen)} Beilagen, die ein Register hält`:''}.${
      VB?` Was sich für die einreichende Person aus dem Einwohnerregister vorbefüllen liesse, macht davon <b>${nf(Math.round(VB.minuten_korrigiert))} Minuten</b> aus.`:''}</p>
     <p class="gvorb">Ein Rechenmodell, keine Messung: ${nf1(MO.min_angabe)} Minuten je Pflichtangabe, ${nf(MO.min_beilage)} Minuten je Beilage. Wie oft ein Formular eingereicht wird, weiss die Databank nicht. Vorausgesetzt ist, dass die Dienststelle die Angaben beziehen darf.</p>
     ${TK.length?gFolded(`Je Thema (${nf(TK.length)})`,`<p class="anhin">Je Thema alle Formulare seiner Services zusammen — keine Last einer einzelnen Person.</p>
       <div class="card tscroll"><table class="ft dmtk dmstack"><thead><tr><th>Thema</th><th class="num">Pflichtangaben im Register</th><th class="num">Beilagen</th><th class="num">Minuten höchstens</th><th class="num">davon Einwohnerregister</th></tr></thead><tbody>${TK.map(t=>{const r=t.register;
         return `<tr><td>${themaLink(t.id,esc(t.gruppe))} <span class="small muted">${esc(lab(KAT_DE,t.katalog))} · ${pl(t.n_formulare,'Formular','Formulare')}</span></td>
          <td class="num">${ML('Pflichtangaben')}${nf(r.n_pflicht_register)}</td><td class="num">${ML('Beilagen')}${nf(r.n_beilagen_register)}</td><td class="num">${ML('Minuten')}${nf1(r.minuten_modell)}</td><td class="num">${ML('Einwohnerregister')}${nf1(r.minuten_vorbefuellt)}</td></tr>`;}).join('')}</tbody></table></div>`):''}`);

  // (4) what only the canton can settle
  const mitArt=Object.values(REG_BY).filter(k=>(k.zugriff||[]).length).sort((a,b)=>a.name.localeCompare(b.name,'de'));
  const sOffen=sec('offen','Offene Rechtsfragen',
    `<h3 class="dmh">1 · Darf eine Dienststelle beziehen, was ein Register hält?</h3>
     <p class="gfrage">${stBadge('dec','Kanton entscheidet','Ob die Dienststelle beziehen darf, was das Register hält, klären die Juristinnen und Juristen des Kantons')} Das richtet sich nach dem Recht des Registers: bei kantonalen Stellen nach ${artikelLink('174.100','Art. 8','KDSG Art. 8 Abs. 1','dlink lt')} (gesetzliche Grundlage oder Bedarf für die gesetzliche Aufgabe; für besonders schützenswerte Personendaten Art. 8 Abs. 3), bei Registern des Bundes nach Bundesrecht. Für keines der ${nf(nReg)} Register ist die Frage beantwortet.</p>
     <div class="card sumbox"><div class="gcap">${Object.entries(ZG).map(([k,n])=>`<b class="sumn">${nf(n)}</b> ${k==='kandidat'?'mit zitierten Artikeln, die in Frage kommen':k==='offen'?'noch ohne zitierten Artikel':esc(lab(DML.zugriff_status,k))}`).join(' · ')} — zusammen <b class="sumtot">${nf(nReg)}</b> Register</div>
       ${mitArt.map(k=>`<p class="anab">${goLink('onceonly','r-'+k.code,esc(regKurz(k.code)),'dlink')}</p>${(k.zugriff||[]).map(z=>`<details class="qd"><summary>${esc(z.artikel)}${z.art==='schranke'?' — eine Schranke':''}</summary><blockquote class="quote">«${esc(z.zitat)}»</blockquote><div class="small muted">${z.adressat?`an wen er sich richtet: «${esc(z.adressat)}» `:''}${artikelLink(z.gesetz,(/Art\. \d+[a-z]*$/.exec(z.artikel)||[''])[0],'Zum Artikel ›','inl')}</div></details>`).join('')}`).join('')}</div>
     ${EA?`<h3 class="dmh">2 · Darf das Einwohnerregister Angaben über Angehörige liefern?</h3>
     <p class="gfrage">${stBadge('dec','Kanton entscheidet','Ob das Einwohnerregister Angaben über Familienangehörige und weitere Personen im Haushalt für ein Formular liefern darf, entscheidet der Kanton')} ${nf(EA.familie.punkte)} Angaben (${nf(EA.familie.pflicht)} Pflicht) auf ${pl(EA.familie.formulare,'Formular','Formularen')} betreffen ${EA.familie.rollen.map(r=>esc(rolleLabel(r))).join(', ')} der einreichenden Person. Keine davon gilt hier als vorbefüllbar.</p>
     ${gFolded(`Alle ${nf(EA.punkte)} Angaben des Einwohnerregisters, die eine andere Person betreffen, nach Rolle`,`<div class="card sumbox"><div class="gcap"><b class="sumtot">${nf(EA.punkte)}</b> Angaben</div><ul class="tleg dmgr dmcols">${Object.entries(EA.je_rolle||{}).map(([r,n])=>`<li><b class="sumn">${nf(n)}</b><span>${esc(rolleLabel(r))}</span></li>`).join('')}</ul></div>`)}`:''}
     ${PAR?`<h3 class="dmh">3 · Stimmen die Rollen?</h3><p class="gfrage">${stBadge('dec','Kanton bestätigt','Der Kanton bestätigt die Rollenliste')} Wen eine Angabe betrifft, beruht auf ${pl(PAR.rollen.length,'Rolle','Rollen')}, die die Databank vorschlägt. ${goLink('datenmodell','parteien','Zur Rollenliste ›','inl')}</p>`:''}`);

  m.innerHTML=(bad?`<div class="nores">Den Abschnitt «${esc(sub)}» gibt es auf dieser Seite nicht — gezeigt wird die ganze Seite.</div>`:'')
    +pageHead('Was Register schon wissen',
    'Viele verlangte Angaben und Beilagen hält eine Behörde bereits in einem Register. Hier steht, welches Register was hält — nicht, ob eine Dienststelle es dort beziehen darf: Das ist rechtlich offen.','',
    `Register, Inhalt und Schlüssel stammen aus Gesetzen, Verordnungen und Seiten der Bundesämter, die die Databank gelesen hat. Eine Angabe zählt, wenn eine zitierte Quelle sagt, dass das Register sie führt, und sie eine Person oder Firma betrifft, die dort eingetragen wird. ${esc(HI.beilagen_leser||'')}`,
    `Gezählt ist auch eine Angabe, die nach einem früheren oder künftigen Wert fragt, obwohl das Register den heutigen führt. Eine Angabe kann in mehreren Registern stehen.`)
    +`<p class="ansprung">Auf dieser Seite: ${[['register',`${nf(nReg)} Register`],['beilagen',pl(GS.beilagen_register,'Beilage','Beilagen')],['zeit','Zeit, die sich sparen liesse'],['offen','offene Rechtsfragen']].map(([k,l])=>goLink('onceonly',k,esc(l),'inl')).join(' · ')}</p>`
    +sReg+sBei+sZeit+sOffen;
  anFuellen(m,d=>d.dataset.r?karte(d.dataset.r):d.dataset.b?beilagen(d.dataset.b):anFormLinks(d.dataset.ids.split(',').map(Number)));
  dmWire(m); wireGo(m);
  if(!bad&&sub) dmFocus(m,sub.startsWith('r-')?'or-'+sub.slice(2):'oo-'+sub);
}
