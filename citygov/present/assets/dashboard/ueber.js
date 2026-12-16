// ---------- the area «Über die Databank»: what its pages share ----------
// The sections of a long page as one row of links, each with an address of its own
// (#<tab>/all/<section>): the row says in one line what the page holds. L: [section, name, figure?]
const inhalt=(tab,L)=>`<nav class="inhalt" aria-label="Auf dieser Seite">${L.filter(Boolean).map(([k,t,n])=>
  goLink(tab,k,t+(n!=null?` <b>${n}</b>`:''),'tcat')).join('')}</nav>`;
// a section address the page does not know
const keinAbschnitt=sub=>`<div class="nores">Den Abschnitt «${esc(sub)}» gibt es auf dieser Seite nicht — gezeigt wird die ganze Seite.</div>`;
// an address outside the dashboard
const extLink=(url,txt)=>`<a class="dlink" href="${esc(url)}" target="_blank" rel="noreferrer">${txt} ↗</a>`;

// ---------- the headline figures in detail: one card per figure, each with its parts ----------
// The parts sum to the totals the export counted (DATA.kopfzahlen); drawn on «Methode und Quellen».
function kennzahlKarten(){
  const K=DATA.kopfzahlen||{};
  const card=o=>`<div class="kz"><div class="kzl">${o.label}</div><div class="kzv">${o.value}</div>${o.sub?`<div class="kzsub">${o.sub}</div>`:''}${o.body||''}${o.trend||''}${o.link?`<div class="kzfoot">${o.link}</div>`:''}</div>`;
  const zurListe=key=>fehltLink(key,'Formulare ›','inl');
  // (a) exchangeable: Angaben with a citable eCH element. The bar draws the four parts
  // the export counted (standard_ech.ech_ton, they sum to `von`); an element the databank
  // assigned wrongly (the label means another Angabe) is not settled — it sits in the grey
  // part, while the headline still counts every Angabe that carries an element
  const E=K.standard_ech, EB=(E&&E.ech_ton)||{}, EA=(E&&E.ech)||{}, ZF=EA.zuordnung_falsch||0;
  const cA=E?card({label:`Angaben mit ${term('ech-element','eCH-Element')}`, value:pctTxt(E.wert,E.von),
    sub:`${nf(E.wert)} von ${nf(E.von)} ${term('datenpunkt','Angaben')} — sie lassen sich nach einem eCH-Standard austauschen${ZF?`; bei ${nf(ZF)} davon korrigiert die Databank die Zuordnung`:''}`,
    body:tonBar([{t:'ok',n:EB.ok||0,label:echOkLabel(ZF)},
      {t:'ok2',n:EB.ok2||0,label:'nur dem Standard zugeordnet (er hat keinen Elementkatalog)'},
      {t:'dec',n:EB.dec||0,label:KS_LABEL(),link:EB.dec?zurListe('kein_standard'):''},
      {t:'open',n:EB.open||0,label:stdOpenLabel(EA),link:EB.open?zurListe(ZF?'zuordnung':EA.standard_alt?'echalt':'ech'):''}],'Angaben nach eCH-Stand'),
    trend:trendLine(e=>e.punkte_ech!=null&&e.punkte?{n:e.punkte_ech,von:e.punkte}:null),
    link:goLink('katalog','','Alle Angaben ›')}):'';
  // (b) demanded the same way everywhere
  const U=K.standard_einheitlich, UT=(U&&U.teile)||{};
  const cB=U?card({label:'Überall gleich verlangt', value:pctTxt(U.wert,U.von),
    sub:`${nf(U.wert)} von ${nf(U.von)} Angaben mit eCH-Element — gleich heisst: gleiche Pflicht, gleiches Format, gleiche Werte`,
    body:tonBar([{t:'ok',n:UT.ok||0,label:'gleich verlangt wie auf den anderen Formularen'},
      {t:'act',n:UT.act||0,label:'anders verlangt als auf den anderen Formularen',link:UT.act?zurListe('divergenz'):''},
      {t:'dec',n:UT.dec||0,label:'mal Pflicht, mal optional, ohne klare Praxis',
        link:UT.dec?zurListe('divergenz_offen'):''}],'Angaben nach Einheitlichkeit'),
    trend:trendLine(e=>e.punkte_ech!=null&&e.div_punkte!=null&&e.div_offen!=null&&e.punkte_ech>0
      ?{n:e.punkte_ech-e.div_punkte-e.div_offen,von:e.punkte_ech}:null),
    link:fehltLink('divergenz',`${nf(U.formulare_div)} von ${pl(U.formulare,'Formular','Formularen')} ${plw(U.formulare_div,'weicht','weichen')} ab ›`,'kzlink')}):'';
  // (c) named differently: how many of the Angaben with an eCH element carry a label that
  // deviates. The number is the whole category «Bezeichnung angleichen oder Feld aufteilen»;
  // the bar shows every naming verdict of the export (standard_benannt.teile, they sum to
  // `von`): rename, split, a mapping the databank corrects, and the rest, for which no
  // deviation is recorded
  const N=K.standard_benannt, NT=(N&&N.teile)||{}, nBen=N?N.begriff_felder:0;
  const cC=N?card({label:'Abweichend benannt', value:`${nf(nBen)} <span class="kzvon">von ${nf(N.von)}</span>`,
    sub:`Angaben mit eCH-Element ${plw(nBen,'trägt','tragen')} eine andere Bezeichnung als die vorgeschlagene oder ${plw(nBen,'bündelt','bündeln')} mehrere Angaben — in ${pl(N.formulare_begriff,'Formular','Formularen')}`,
    body:tonBar([{t:'act',n:NT.variante||0,label:'Bezeichnung angleichen'},
      {t:'act',n:NT.aufteilen||0,label:'Feld aufteilen (es bündelt Angaben, die der Standard trennt)'},
      {t:tonOf('begriff','zuordnung'),n:NT.zuordnung||0,label:'die Bezeichnung meint eine andere Angabe — die Databank korrigiert ihre eCH-Zuordnung',
        link:NT.zuordnung?zurListe('zuordnung'):''},
      {t:'rest',n:NT.rest||0,label:'keine abweichende Bezeichnung festgestellt'}],'Angaben mit eCH-Element nach Bezeichnung'),
    trend:trendLine(e=>e.begriff_felder!=null?{n:e.begriff_felder,von:null}:null,['Angabe','Angaben']),
    link:goLink('begriffe','','Bezeichnungen ›')}):'';
  // further gaps
  const R=K.rechtsgrundlage, RT=(R&&R.teile)||{};
  const cR=R?card({label:'Datenfelder mit Rechtsgrundlage', value:pctTxt(R.wert,R.von),
    sub:`${nf(R.wert)} von ${nf(R.von)} ${term('datenfeld','Datenfeldern')} stützen sich auf einen Artikel oder sind für die Aufgabe nötig`,
    body:tonBar([{t:'ok',n:RT.ok||0,label:'Artikel belegt oder für die Aufgabe nötig'},
      {t:'act',n:RT.act||0,label:'ohne Grundlage — weder Gesetz noch Aufgabe verlangt das Feld',link:RT.act?zurListe('ohne'):''},
      {t:'dec',n:RT.dec||0,label:esc(todoCat('offen')[1]),link:RT.dec?zurListe('offen'):''},
      {t:'open',n:RT.open||0,label:`noch zu ermitteln${R.art5_offen?` (davon ${nf(R.art5_offen)} ⛨: Grundlage nach KDSG Art. 5 zu benennen)`:''}`,link:RT.open?zurListe('ermitteln'):''}],'Datenfelder nach Rechtsgrundlage'),
    trend:trendLine(e=>e.felder_gedeckt!=null&&e.datenfelder?{n:e.felder_gedeckt,von:e.datenfelder}:null),
    link:goLink('recht','','Gesetze und Artikel ›')}):'';
  // every Formular in exactly one part (kopfzahlen.verzeichnis.teile): where purpose or
  // recipients are not yet recorded, the databank still has to look them up (grey); a missing
  // own retention period alone is no open point
  const V=K.verzeichnis, VT=(V&&V.teile)||{};
  const cV=V?card({label:'Formulare mit Zweck, Empfänger und Frist', value:`${nf(V.wert)} <span class="kzvon">von ${nf(V.von)}</span>`,
    sub:'Vollständig heisst: Zweck, belegte Empfänger und eine eigene Aufbewahrungsfrist',
    body:tonBar([{t:'ok',n:VT.ok||0,label:'Zweck, Empfänger und Frist erfasst'},
      {t:catTon('zweck'),n:VT.open||0,label:'Zweck oder Empfänger nicht erfasst',link:VT.open?zurListe('empf'):''},
      {t:'rest',n:VT.rest||0,label:'nur die eigene Frist nicht festgelegt'}],'Formulare nach Zweck, Empfänger und Frist')
      +'<div class="kznote">Ein öffentliches Register verlangt KDSG Art. 17b nur von Polizei, Staatsanwaltschaft und Justizvollzug.</div>',
    trend:trendLine(e=>e.verzeichnis_vollstaendig!=null?{n:e.verzeichnis_vollstaendig,von:null}:null,['Formular','Formulare']),
    link:goLink('register','',esc(seiteName('register'))+' ›')}):'';
  const O=K.offene_punkte;
  const nO=O?(O.act||0)+(O.dec||0)+(O.open||0):0;
  // what one point counts: the units of DATA.labels.einheit, over every category with points
  const UNITS=(()=>{const u={}; CAT_ORDER.filter(k=>CAT_N[k]).forEach(k=>{const w=catUnitOf(k); u[w[1]]=(u[w[1]]||0)+CAT_N[k];});
    const ord=['Angaben','Felder','Formularpaare','Formulare'];
    return Object.entries(u).sort((a,b)=>(ord.indexOf(a[0])+1||9)-(ord.indexOf(b[0])+1||9));})();
  const cO=O?card({label:'Offene Punkte nach «wer handelt»', value:nf(nO),
    sub:`gezählt je Angabe, je Datenfeld oder je Formular: ${UNITS.map(([w,n])=>`${nf(n)} ${esc(UNIT_WORD(w))}`).join(', ')}`,
    body:tonBar(['act','dec','open'].map(t=>({t,n:O[t]||0,label:esc(tonLabel(t)),bare:1,link:O[t]?zurListe('wer-'+t):''})),'Offene Punkte nach wer handelt'),
    link:goLink('methode','punkte','Alle Arten offener Punkte ›')}):'';
  return {standard:cA+cB+cC, weitere:cR+cV+cO};
}

// ---------- Methode und Quellen (#methode): how the databank works and where its data come from ----------
// One section per question; each has its address (#methode/all/<section>), like every fold of
// «Wie geprüft wird» (m-…) and every term of the glossary (gl-…).
const MT_SEC=[['arbeitsweise','So arbeitet die Databank'],['farben','Farben und offene Punkte'],['pruefung','Wie geprüft wird'],
  ['kennzahlen','Kennzahlen'],['verlauf','Verlauf'],['quellen','Quellen und Stand'],['glossar','Glossar']];
function viewMethode(){
  const m=document.getElementById('main');
  const sub=state.sub&&state.sub!=='felder'?state.sub:null;
  const sec=(id,body)=>`<section class="gstsec" id="${id}"><h2>${esc(MT_SEC.find(x=>x[0]===id)[1])}</h2>${body}</section>`;
  // one fold of «Wie geprüft wird»: its title as a question or a name, the rule behind it
  const regel=(id,titel,text,link)=>`<details class="regel" id="m-${id}"><summary>${titel}</summary><div>${text}${link?` ${link}`:''}</div></details>`;

  // ---- (1) how it works: five short paragraphs
  const arbeit=`<div class="card absatz">
    <p><b>Was sie festhält.</b> Für jedes der ${nf(DATA.forms.length)} Formulare: welche Angaben es verlangt, nach welchem Standard eine Angabe benannt und ausgetauscht wird, auf welches Gesetz sie sich stützt und was mit ihr geschieht — wer sie erhält, wie lange sie bleibt.</p>
    <p><b>Woraus.</b> Aus den Formularen selbst, dem Dienstleistungsmodell des Kantons, seinem Portal, den amtlichen Gesetzestexten und den eCH-Standards. Die Databank liest diese Quellen nur. ${goLink('methode','quellen','Quellen und Stand ›','inl')}</p>
    <p><b>Wie es belegt ist.</b> Ein Artikel muss im eingelesenen Gesetz stehen, ein Zitat wörtlich im Gesetzestext, eine Frist im Zitat und ein eCH-Element in der offiziellen technischen Beschreibung des Standards. Was das nicht erfüllt, nimmt die Databank nicht auf.</p>
    <p><b>Was fehlt, bleibt sichtbar.</b> «zu ermitteln», «nicht erfasst», «nicht geprüft» stehen als Lücke da und zählen nie als geklärt.</p>
    <p><b>Was sie nicht sagt.</b> Sie ändert kein Formular und nichts in den Quellen. Ob eine Aufgabe eine Angabe braucht, welche Rolle eine Person hat oder ob ein Register eine Angabe schon kennt, ist eine Einordnung der Databank; massgeblich bleiben der Gesetzestext und der Entscheid der zuständigen Stelle.</p></div>
    ${DEFINITION.service?gFolded('Was hier als Service und als Formular zählt',`<div class="card absatz"><p>${esc(DEFINITION.service)}</p><p>${esc(DEFINITION.formular)}</p><p>${goLink('abgleich','mehr','Was darum nicht im DVSH steht ›','inl')}</p></div>`):''}`;

  // ---- (2) the four tones, and every kind of open point by its tier
  const tonRows=['ok','act','dec','open'].map(t=>`<li><i class="sw t-${t}"></i><span><b>${esc(tonLabel(t))}</b>${TON[t]&&TON[t].farbe?` <span class="muted">(${esc(TON[t].farbe)})</span>`:''} — ${esc(tonTip(t))}</span></li>`).join('');
  const cats=CAT_ORDER.filter(c=>TODO_BY[c]);
  const isv=(DATA.laws||[]).find(l=>l.short_title==='ISV'), nSf=DATA.forms.reduce((n,f)=>n+(f.data_fields||[]).filter(d=>!d.schutzstufe).length,0);
  const punktZeile=c=>{const t=catTon(c), n=CAT_N[c]||0;
    return `<tr id="p-${esc(c)}"><td>${n?fehltLink(c,tonChip(t,esc(todoCat(c)[1]),null,tonLabel(t)),'plink'):tonChip(t,esc(todoCat(c)[1]),null,tonLabel(t))}</td>
      <td class="num">${n?`${nf(n)} <span class="small muted">${esc(UNIT_WORD(catWord(c,n)))}</span>`:'<span class="muted">keine</span>'}</td><td class="small">${esc(todoCat(c)[4])}</td></tr>`;};
  const punkte=`<div class="card tscroll"><table class="ft punkttab"><thead><tr><th>Offener Punkt</th><th class="num">heute offen</th><th>Was er bedeutet</th></tr></thead><tbody>${
    STUFEN.map(s=>{const L=cats.filter(c=>catStufe(c)===s.n); return L.length?`<tr class="dgrp"><td colspan="3"><b>${esc(stufeLabel(s.n))}</b> <span class="small muted">${esc(s.text)}</span></td></tr>${L.map(punktZeile).join('')}`:'';}).join('')}</tbody></table>
    ${nSf?`<p class="small muted">Nicht mitgezählt: Für ${pl(nSf,'Datenfeld','Datenfelder')} ist keine Schutzstufe nach der Informatiksicherheitsverordnung${isv&&isv.sr_number?` (SHR ${esc(isv.sr_number)})`:''} festgelegt. Das legt der Kanton für alle Dienststellen zugleich fest; die Databank setzt keine Standardwerte.</p>`:''}</div>`;
  const farben=`<p class="gfrage">Eine Farbe sagt, <b>wer als Nächstes handelt</b> — nicht, wie gut ein Formular ist.</p>
    <div class="card"><ul class="tleg tonlist">${tonRows}<li><i class="sw t-ok2"></i><span><b>hellgrün</b> — geklärt, aber nur dem Standard zugeordnet: er hat keinen Elementkatalog.</span></li></ul></div>
    <details class="gfl" id="punkte"><summary>Alle ${nf(cats.length)} Arten offener Punkte — was sie bedeuten, die wichtigsten zuerst</summary>${punkte}</details>`;

  // ---- (3) how it is checked: the citations, the legal question, then one fold per rule
  const bs={}; DATA.forms.forEach(f=>(f.data_fields||[]).forEach(d=>{bs[d.basis_state]=(bs[d.basis_state]||0)+1;}));
  const nDf=((DATA.kopfzahlen||{}).rechtsgrundlage||{}).von||0;
  // a state's name as the dossiers and the open points give it (labels.py BASIS_TYP). art5_offen is category
  // sensibel_art5, shortened to fit a badge on a phone: ⛨ stands for «besonders schützenswert»
  const BT=k=>esc(lab(LAB.basis_typ,k)), ART5_KURZ='⛨ '+todoCat('sensibel_art5')[1].replace(' für besonders schützenswerte Angaben','');
  const zeile=(badge,text,n)=>`<tr><td>${badge}</td><td class="num"><b class="sumn">${nf(n||0)}</b></td><td class="small">${text}</td></tr>`;
  const pruefTab=(cap,tot,rows)=>`<div class="card tscroll sumbox"><div class="gcap">${cap.replace('%N',`<b class="sumtot">${nf(tot)}</b>`)}</div><table class="ft prueftab"><thead class="vh"><tr><th>Stand</th><th>Anzahl</th><th>Was das heisst</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const Z=PAR&&PAR.zahlen, MT=(DM.parteien||{}).methode, KS1=KONZ&&KONZ.summen, WU=WIRK&&WIRK.uebersicht, VF=(REG_GRP.find(g=>g.key==='einwohner')||{}).vorbefuellbar;
  const pruefung=`<h3 class="dmh">Ist ein Gesetzeszitat geprüft?</h3>
    ${pruefTab('%N Zitate stützen die Angaben der Formulare:',ZIT.total,
      zeile(stBadge(tonOf('verif','verified'),'verifiziert',''),'Bundes- oder EU-Recht, gelesen im amtlichen Text bei Fedlex oder EUR-Lex',ZIT.verifiziert)
      +zeile(stBadge(tonOf('verif','quelle_pdf'),'Quelle SHR-PDF',''),'kantonales Recht, gelesen im amtlichen PDF des Schaffhauser Rechtsbuchs',ZIT.quelle_pdf)
      +zeile(stBadge(tonOf('verif','unverifiziert'),'unverifiziert',''),'noch nicht am Gesetzestext geprüft',ZIT.unverifiziert))}
    <h3 class="dmh">Worauf stützt sich ein Datenfeld?</h3>
    ${pruefTab('%N Datenfelder, jedes mit genau einer Antwort:',nDf,
      zeile(stBadge(tonOf('basis','artikel'),BT('artikel'),''),'ein Artikel verlangt oder trägt die Angabe',bs.artikel)
      +zeile(stBadge(tonOf('basis','aufgabe'),BT('aufgabe'),''),'kein Artikel nennt sie, aber ohne sie ist die Aufgabe nicht zu erfüllen (Massstab: KDSG Art. 4 Abs. 1 lit. b)',bs.aufgabe)
      +zeile(stBadge(tonOf('basis','ohne'),BT('ohne'),''),'weder ein Gesetz noch die Aufgabe verlangt sie',bs.ohne)
      +zeile(stBadge(tonOf('basis','offen'),BT('offen'),''),'kein Artikel nennt sie; ob die Aufgabe sie braucht, liess sich nicht entscheiden',bs.offen)
      +zeile(stBadge(tonOf('basis','zu_ermitteln'),'zu ermitteln',''),'noch nicht nachgeschlagen',bs.zu_ermitteln)
      +zeile(stBadge(tonOf('basis','art5_offen'),esc(ART5_KURZ),''),'besonders schützenswert: Die Aufgabe allein genügt nicht, die Grundlage nach KDSG Art. 5 Abs. 1 ist noch zu benennen',bs.art5_offen))}
    <h3 class="dmh">Die Regeln im Einzelnen</h3><div class="card regeln">
    ${regel('datenstandard','Wann verlangt ein Formular eine Angabe «anders»?',`Verglichen wird jede Angabe mit derselben Angabe auf den anderen Formularen.
      <b>Anders verlangt</b> ist sie, wenn mindestens zwei Drittel der übrigen Formulare sie umgekehrt behandeln (Pflicht statt optional; bei mindestens drei Vorkommen auf mindestens zwei anderen Formularen) oder ein anderes Format verwenden, oder wenn das Formular eigene Werte nennt, wo der Standard eine Liste festlegt — dann genügt es, beim Austausch auf die offiziellen Werte abzubilden.
      Als <b>«${esc(todoCat('divergenz_offen')[1])}»</b> gilt sie, wenn bei der Pflicht keine Seite zwei Drittel erreicht: Dann ist kein Formular die Ausnahme, und der Kanton legt fest.`)}
    ${regel('bezeichnungen','Woher kommt der Vorschlag für eine Bezeichnung?',`Aus den Formularen selbst: Es ist immer eine Bezeichnung, die für diese Angabe schon vorkommt, sonst eine aus einem anderen Formular des Kantons — nie eine erfundene. Jeder Eintrag ist ein zweites Mal unabhängig geprüft; was dabei geändert wurde, trägt den Vermerk «Zweitprüfung:».`,goLink('begriffe','','Bezeichnungen ›','inl'))}
    ${regel('esh','Was geschieht ohne eCH-Standard?',`Dann steht der Entwurf <b>eSH</b> des Kantons: überall als «Entwurf» markiert, nie an der Stelle eines eCH-Elements. Ob er gilt, entscheidet der Kanton.`,goLink('esh','','Ohne eCH-Standard ›','inl'))}
    ${regel('abgleich','Woran erkennt die Databank eine Datei wieder?',`An ihrem Fingerabdruck: Zwei Dateien mit gleichem Fingerabdruck sind dieselbe, auch unter anderem Namen. Jede andere Datei der Quellen ist aus ihrem Inhalt beurteilt und ein zweites Mal geprüft. Die Online-Formulare hinter «Online erledigen» wurden nur geöffnet; nichts wurde ausgefüllt oder abgeschickt.`,goLink('abgleich','','Abgleich mit den Quellen ›','inl'))}
    ${REG?regel('register','Was heisst «das Register weiss es schon» (↺)?',`Eine Angabe zählt nur, wenn eine zitierte Quelle sagt, dass das Register sie hält, und wenn sie einer Person oder Organisation gehört, die das Register führt. Vorbefüllen liesse sich davon nur${VF?` ein Teil (${pl(VF.pflicht,'Pflichtangabe','Pflichtangaben')})`:''}: Angaben der einreichenden Person nach ihrem heutigen Stand. Gesparte Zeit ist eine Modellschätzung. Ob eine Dienststelle ein Register abfragen darf, sagt das Recht des Registers, beim Kanton KDSG Art. 8 Abs. 1 — das ist offen.`,goLink('onceonly','','Was Register schon wissen ›','inl')):''}
    ${Z?regel('parteien','Wessen Angabe ist es?',`${nf(Z.zugeordnet)} von ${nf(Z.punkte)} Angaben sind einer Person, Organisation oder Sache im Formular zugeordnet; die übrigen stehen als «unklar» mit einem Grund.${MT?` ${pl(MT.formulare_beurteilt,'Formular ist','Formulare sind')} dafür im Wortlaut gelesen und ein zweites Mal geprüft (${nf(MT.zweitpruefung.geaendert)} dabei geändert); eine Stichprobe von ${nf(MT.stichprobe?MT.stichprobe.n:0)} Angaben prüft das Ergebnis.`:''} Die Liste der Rollen ist ein Vorschlag, den der Kanton bestätigt.`,goLink('datenmodell','parteien','Parteien und Rollen ›','inl')):''}
    ${KS1?regel('konzepte','Wann gelten zwei eCH-Elemente als dieselbe Angabe?',`${pl(KS1.n_konzepte,'geprüfte Gruppe fasst','geprüfte Gruppen fassen')} die Elemente zusammen, die dasselbe bezeichnen (Vorname, Strasse, AHV-Nummer …). Nutzen mindestens zwei Drittel von mindestens ${nf((KONZ.regel||{}).mindestens||10)} Angaben dasselbe Element, ist es der Vorschlag; sonst legt der Kanton fest.`,goLink('datenmodell','konzepte','Eine Angabe — ein Element ›','inl')):''}
    ${WU?regel('gesetzesstand','Ist die gelesene Fassung eines Gesetzes noch in Kraft?',`Die Databank merkt sich je Gesetz die Fassung, aus der sie die Artikel gelesen hat, und fragt bei der amtlichen Quelle nach (zuletzt ${pruefTage(WU)}). Gibt es eine neuere, steht das beim Gesetz; die zitierten Artikel liest sie nach, sie ändert kein Zitat von selbst.`,goLink('recht','','Gesetze und Artikel ›','inl')):''}
    ${GEST?regel('gestaltung','Woran misst sich die Gestaltung?',`An der Praxis der Formulare: an dem Wert, den mindestens zwei Drittel von ihnen teilen. Ein Gestaltungshandbuch des Kantons liegt der Databank nicht vor. Der Vergleich beschreibt Unterschiede und verlangt keine Änderung; seine Zahlen gehören nicht zu den offenen Punkten. Was in Bildern und Logos steht, ist nicht gemessen.`,goLink('gestaltung','','Gestaltung im Vergleich ›','inl')):''}
    ${DM.kennungen?regel('kennungen','Wie verweist ein anderes System auf einen Eintrag?',`Jeder Service, jedes Formular, jedes Feld, jede Angabe und jeder Artikel trägt eine dauerhafte Kennung, die nie gelöscht oder neu vergeben wird.`,goLink('datenmodell','kennungen','Dauerhafte Kennungen ›','inl')):''}</div>`;

  // ---- (4) the figures: the size of the databank in one row, then one card per headline figure
  const K=DATA.kopfzahlen||{}, KE=K.standard_ech||{}, WS=(WIRK&&WIRK.summen)||{}, H=(DATA.datenhandhabung||[]).length;
  const st=(tab,s,n,w)=>goLink(tab,s,`${esc(w)} <b>${nf(n)}</b>`,'rstat');
  const KK=kennzahlKarten();
  const kennzahlen=`<div class="regstats">${st('formulare','',DATA.forms.length,'Formulare')}${st('formulare','',SVCS.length,'Services')}
      <span class="rstat">Datenfelder <b>${nf(nDf)}</b></span>${st('katalog','',KE.von||0,'verlangte Angaben')}${st('katalog','',(DATA.attribut_katalog||[]).length,'verschiedene Angaben')}${
      WS.n_gesetze_zitiert?st('recht','',WS.n_gesetze_zitiert,'zitierte Gesetze')+st('recht','',WS.n_artikel,'zitierte Artikel'):''}${H?st('rules','wortlaut',H,'Regeln zum Umgang mit Daten'):''}</div>
    <h3 class="dmh">Datenstandard</h3><div class="kzgrid kzdrei">${KK.standard}</div>
    <h3 class="dmh">Weitere Lücken</h3><div class="kzgrid kzdrei">${KK.weitere}</div>`;

  // ---- (5) the history: two lines, the notes and the table folded
  const notes=VERLAUF.filter(e=>e.bemerkung), noteNo={}; notes.forEach((e,i)=>{noteNo[e.datum]=i+1;});
  const v=x=>x==null?'<span class="muted" title="in jenem Stand noch nicht erhoben">—</span>':nf(x);
  const pc=(a,b)=>a!=null&&b?` <span class="muted">(${nf1(100*a/b)} %)</span>`:'';
  const ln=(...xs)=>xs.map(x=>`<div class="nowrap">${x}</div>`).join('');
  const vrows=VERLAUF.slice().reverse().map(e=>`<tr><td class="nowrap"><b>${fmtDate(e.datum)}</b>${isGit(e)?'<div class="small muted">rekonstruiert</div>':''}${noteNo[e.datum]?`<div class="small">${goLink('methode','n-'+noteNo[e.datum],'Anmerkung '+noteNo[e.datum],'inl')}</div>`:''}</td>
    <td class="small">${ln(v(e.formulare)+' Formulare',v(e.datenfelder)+' Datenfelder',v(e.punkte)+' Angaben')}</td>
    <td class="small">${ln('mit eCH-Element '+v(e.punkte_ech)+pc(e.punkte_ech,e.punkte),'anders verlangt '+v(e.div_punkte),'mal Pflicht, mal optional '+v(e.div_offen),'Formulare mit Abweichung '+v(e.formulare_div),'abweichend benannt '+v(e.begriff_felder))}</td>
    <td class="small">${ln('belegt oder begründet '+v(e.felder_gedeckt)+pc(e.felder_gedeckt,e.datenfelder),'mit Zitat '+v(e.felder_zitiert),'ohne Grundlage '+v(e.felder_ohne),BT('offen')+' '+v(e.felder_offen),'zu ermitteln '+v(e.felder_zu_ermitteln),esc(ART5_KURZ)+' '+v(e.felder_art5_offen))}</td>
    <td class="small">${ln('mit Zweck '+v(e.formulare_mit_zweck),'vollständig '+v(e.verzeichnis_vollstaendig))}</td>
    <td class="small">${ln(...['act','dec','open'].map(t=>`<i class="sw t-${t}"></i>${esc(tonLabel(t))} ${v(e['offen_'+t])}`))}</td></tr>`).join('');
  const verlauf=VERLAUF.length?`<div class="vlgrid">
      <div class="kz"><div class="kzl">Angaben mit eCH-Element</div>${sparkline(e=>e.punkte_ech!=null&&e.punkte?{n:e.punkte_ech,von:e.punkte}:null,'Anteil der Angaben mit eCH-Element',noteNo)}</div>
      <div class="kz"><div class="kzl">Datenfelder mit Rechtsgrundlage</div>${sparkline(e=>e.felder_gedeckt!=null&&e.datenfelder?{n:e.felder_gedeckt,von:e.datenfelder}:null,'Anteil der Datenfelder mit belegter oder begründeter Grundlage',noteNo)}</div></div>
    ${notes.length?gFolded(`${pl(notes.length,'Anmerkung erklärt','Anmerkungen erklären')} die Sprünge (kleine Zahlen in der Linie)`,
      `<ol class="vlnotes">${notes.map(e=>`<li id="n-${noteNo[e.datum]}" value="${noteNo[e.datum]}"><b>${fmtDate(e.datum)}:</b> ${esc(e.bemerkung)}</li>`).join('')}</ol>`):''}
    ${gFolded(`Alle Werte der ${nf(VERLAUF.length)} Stände als Tabelle`,`<p class="hint">Ein Stand je Tag. «—»: damals noch nicht erhoben.${VERLAUF.some(isGit)?' «rekonstruiert»: aus früheren Fassungen der Databank nachgerechnet (hohle Punkte in der Linie).':''}</p>
      <div class="card tscroll"><table class="ft vltab"><thead><tr><th>Stand</th><th>Umfang</th><th>Datenstandard</th><th>Rechtsgrundlage (Datenfelder)</th><th>${esc(seiteName('register'))} (Formulare)</th><th>Offene Punkte</th></tr></thead><tbody>${vrows}</tbody></table></div>`)}`
    :'<div class="nores">Noch kein Verlauf erfasst.</div>';

  // ---- (6) the sources: what each gives, and when it was read last (DATA.datenstand)
  const ds=DATA.datenstand||{}, oc=ds.online_check||{}, xs=ds.xsd_sweep||{};
  const q=(name,was,stand)=>`<tr><td><b>${name}</b></td><td class="small">${was}</td><td class="small">${stand}</td></tr>`;
  const quellen=`<div class="card tscroll"><table class="ft quelltab"><thead><tr><th>Quelle</th><th>Was sie liefert</th><th>Zuletzt gelesen</th></tr></thead><tbody>
    ${q('DVSH — Dienstleistungsmodell des Kantons','Verfahren, Zuständigkeit, Rechtsgrundlagen je Service, Kontakte, Formulardateien. Massgeblich für Verfahren und Rechtsgrundlagen.',ds.dvsh_harvest?fmtDate(ds.dvsh_harvest):'—')}
    ${q(`${extLink('https://services.sh.ch','services.sh.ch')} — das Portal des Kantons`,'welche Services und Formulare dort angeboten werden, und die Online-Formulare dahinter (nur geöffnet, nie ausgefüllt)',ds.portal_harvest?fmtDate(ds.portal_harvest):'—')}
    ${q('SHEP — das Portal unter shep.meetfrida.agency','was Bürgerinnen und Bürger zu einem Service sehen; im Betrieb ist es services.sh.ch',ds.shep_harvest?fmtDate(ds.shep_harvest):'—')}
    ${q('Die Formulare','die Dateien von sh.ch, svash.ch und shpol.ch, aus dem DVSH und vom Portal',oc.date?`Ob sie online noch gleich sind: ${nf(oc.n_checked)} von ${nf(oc.n_forms)} geprüft, gesamthaft am ${fmtDate(oc.full_date||oc.date)}${oc.full_date&&oc.date!==oc.full_date?`, zuletzt am ${fmtDate(oc.date)} (${pl(oc.n_recent||0,'Formular','Formulare')})`:''}. ${fehltLink('pruefung_faellig',`${nf(oc.n_overdue)} wieder fällig, ${nf(oc.n_never)} noch nie geprüft ›`,'inl')}`:'Ob sie online noch gleich sind, ist nicht geprüft.')}
    ${q('Gesetze','Schaffhauser Rechtsbuch (SHR), Fedlex für das Bundesrecht, EUR-Lex für EU-Recht',WU?`Ob die gelesenen Fassungen in Kraft sind: geprüft ${pruefTage(WU)}`:'Stand je Gesetz')}
    ${q(`eCH-Standards — ${extLink('https://www.ech.ch','ech.ch')}`,'Elemente, Formate und Wertelisten der Angaben',xs.date?`${fmtDate(xs.date)}: ${pl(xs.n,'Standard','Standards')}${xs.n_xsd!=null?`, ${nf(xs.n_xsd)} mit eigener technischer Beschreibung`:''}`:'—')}
    </tbody></table>${(ds.uebersprungen||[]).length?`<p class="small"><b>In diesem Stand ausgelassen:</b> ${esc(ds.uebersprungen.join('; '))}</p>`:''}</div>
    <p class="hint">Diese Seite wurde am ${fmtDate(ds.build||DATA.generated_at||'')} erstellt. ${goLink('abgleich','','Was die Quellen führen und hier fehlt oder dazukommt ›','inl')}</p>`;

  // ---- (7) the glossary: the anchors glossar and gl-<id> are addresses of the search
  const glossar=`<div class="card"><dl class="gloss">${GLOSSAR.map(g=>`<div id="gl-${esc(g.id)}"><dt>${esc(g.wort)}</dt><dd>${esc(g.text)}</dd></div>`).join('')}</dl></div>`;

  const body=sec('arbeitsweise',arbeit)+sec('farben',farben)+sec('pruefung',pruefung)+sec('kennzahlen',kennzahlen)
    +sec('verlauf',verlauf)+sec('quellen',quellen)+sec('glossar',glossar);
  m.innerHTML=pageHead('Methode und Quellen','Wie die Databank arbeitet, wie sie prüft und woher ihre Daten stammen.')
    +inhalt('methode',MT_SEC)+body;
  // an address names a section, a rule (m-…), the kinds of open points (punkte, p-…), a note (n-…) or a term (gl-…)
  const ziel=sub&&/^[a-z]+(-[\w-]+)?$/.test(sub)&&m.querySelector('#'+CSS.escape(sub));
  if(sub&&!ziel){state.sub='felder'; m.querySelector('.pagehead').insertAdjacentHTML('afterend',keinAbschnitt(sub));}
  wireGo(m);
  if(ziel) dmFocus(m,sub);
}
