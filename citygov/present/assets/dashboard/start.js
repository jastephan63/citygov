// ---------- Start: what the dashboard holds, and where ----------
// One sentence, one search field, one card per area. A card asks the question its area answers,
// gives ONE figure and lists its pages — all three from BEREICHE (rahmen.js), so the Start page can
// never promise a page that is not there. The figures in detail are on «Methode und Quellen».
function viewHome(){
  const m=document.getElementById('main');
  const K=DATA.kopfzahlen||{}, E=K.standard_ech||{}, WS=(WIRK&&WIRK.summen)||{};
  const nF=DATA.forms.length, nS=DATA.services.filter(s=>s.art!=='sammlung').length;
  const ZAHL={
    formulare:[nf(nF),`Formulare und ${nf(nS)} Services`],
    angaben:[pctTxt(E.wert,E.von),`der ${nf(E.von)} verlangten Angaben sind in einem Schweizer E-Government-Standard (eCH) genau definiert`],
    recht:[nf(WS.n_gesetze_zitiert||0),`Gesetze mit ${nf(WS.n_artikel||0)} Artikeln, auf die sich Formulare stützen`]};
  const karte=b=>{const z=ZAHL[b.key]||['',''];
    return `<section class="skarte"><h2><a href="#${b.seiten[0][0]}" data-go="${b.seiten[0][0]}">${esc(b.label)}</a></h2>
      <p class="sfrage">${esc(b.frage)}</p>
      <p class="szahl"><b>${z[0]}</b> ${esc(z[1])}</p>
      <ul>${b.seiten.map(([t,n,w])=>`<li><a href="#${t}" data-go="${t}">${esc(n)}</a><span>${esc(w)}</span></li>`).join('')}${
        (b.extern||[]).map(([h,n,w])=>`<li><a href="${h}" target="_blank" rel="noreferrer">${esc(n)} ↗</a><span>${esc(w)}</span></li>`).join('')}</ul></section>`;};
  const bsp=['AHV-Nummer','Handelsregister','Baugesetz','Sozialamt'].filter(q=>suchTreffer(q,1).length);
  m.innerHTML=`<div class="start"><h1 class="view" tabindex="-1">Compliance-Databank Kanton Schaffhausen</h1>
  <p class="lead">Welche Angaben verlangt der Kanton auf seinen Formularen, nach welchem Standard — und auf welcher Rechtsgrundlage?</p>
  <form class="sform" id="sform" role="search"><input id="ssuche" type="search" aria-label="Suche" placeholder="Formular, Angabe, Gesetz …" autocomplete="off"><button type="submit">Suchen</button></form>
  ${bsp.length?`<p class="sbsp">Zum Beispiel ${bsp.map(q=>`<a href="#search/all/${encodeURIComponent(q)}" data-q="${esc(q)}">${esc(q)}</a>`).join(' · ')}</p>`:''}
  <div class="skarten">${BEREICHE.filter(b=>b.frage&&!b.fuss).map(karte).join('')}</div></div>`;
  const i=document.getElementById('ssuche');
  document.getElementById('sform').onsubmit=e=>{e.preventDefault(); if(i.value.trim()) suchen(i.value.trim());};
  m.querySelectorAll('[data-q]').forEach(a=>a.onclick=e=>{if(!plainClick(e)) return; e.preventDefault(); suchen(a.dataset.q);});
  wireGo(m);
}
