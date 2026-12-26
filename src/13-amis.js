  /* ---------- thèmes d'après les étiquettes d'un ami (0.45) ----------
     Dans un échange, l'onglet de l'ami montre SES cartes avec SES étiquettes : WikiUI retient au passage ce qui est affiché (titre, catégorie, étiquettes), sans aucune requête.
     AMIS (wcx:amis, sur cet appareil seulement) = { nom : { at, c : { titre : [catégorie, [étiquettes]] }, t : { étiquette : couleur } } }
     AMI = ce qui est choisi dans Réglages > Thèmes : { n : ami, tags : [étiquettes], kw : [mots choisis] }. Le thème créé est un thème ordinaire. */
  let AMIS = load("amis", {}), AMI = null, amiT = 0;
  const AMIMAX = 3000, AMIN = 8; // cartes retenues par ami, amis retenus
  /* fenêtre d'échange : nom de l'ami si son onglet est ouvert, sinon "" */
  function amiTab(z) {
    const T = z.querySelector('[data-wcs-el="tabs"]'), b = T && T.children[1], h = z.querySelector("h2"), a = h && h.querySelector('a[href*="/profile/"]'); if (!b || !/border-b-2/.test(b.className)) return "";
    return a ? a.textContent.trim() : ((h && h.textContent.match(/ avec (.+)$/)) || [])[1] || "";
  }
  function amiSee(n, L) { // L : cartes lues par siteRead
    const m = AMIS[n] || { at: 0, c: {}, t: {} }; let ch = false, k = Object.keys(m.c).length;
    for (const s of L) {
      const t = s.tags.filter(x => !/^\+\d+$/.test(x.name)), o = m.c[s.t], N = t.map(x => x.name); if (!o && k >= AMIMAX) continue;
      for (const x of t) if (!m.t[x.name]) { m.t[x.name] = hexOf(x.c); ch = true; }
      if (!o || o[0] !== s.cat || o[1].join("\u0001") !== N.join("\u0001")) { if (!o) k++; m.c[s.t] = [s.cat, N]; ch = true; }
    }
    if (!ch) return; m.at = Date.now(); AMIS[n] = m;
    const A = Object.keys(AMIS).sort((x, y) => AMIS[y].at - AMIS[x].at); for (const x of A.slice(AMIN)) delete AMIS[x];
    clearTimeout(amiT); amiT = setTimeout(() => store("amis", AMIS), 600);
  }
  /* mots trop généraux des catégories de Wikipédia */
  const AMISTOP = new Set("les des une aux dans pour par sur avec sans entre sous chez est son ses leur leurs qui que dont plus tres the and espece especes famille genre type ordre ensemble groupe serie forme race nom page homonymie wikimedia homme femme personne personnalite situe situee ancien ancienne francais francaise americain americaine britannique anglais anglaise allemand allemande italien italienne espagnol espagnole belge suisse canadien canadienne japonais japonaise russe france paris etats unis royaume uni nord sud est ouest siecle lien liee lies elle lui cette ces premier premiere principal principale".split(" "));
  /* mots utiles d'une catégorie : { mot simplifié : mot tel qu'écrit } ; singulier et pluriel comptent ensemble */
  const amiTok = s => { const o = {}; for (const w of String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u)) { const n = normT(w).trim(); if (n.length < 3 || AMISTOP.has(n) || AMISTOP.has(n.replace(/s$/, "")) || /^\d+$/.test(n)) continue; const x = n.length > 4 ? n.replace(/[sx]$/, "") : n; const v = /eux$|aux$|oux$/.test(w) || /[^suiao]s$/.test(w) ? w.slice(0, -1) : w; if (!o[x] || v.length < o[x].length) o[x] = v; } return o; };
  const amiTags = n => { const N = {}; for (const [, t] of Object.values((AMIS[n] || { c: {} }).c)) for (const x of t) N[x] = (N[x] || 0) + 1; return Object.entries(N).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")); };
  /* mots des cartes étiquetées, d'abord ceux qui reviennent et qui sont plus fréquents là que dans le reste de ses cartes ; my = mes cartes trouvées */
  function amiWords(n, tags) {
    const C = Object.values(AMIS[n].c).map(([c, t]) => [amiTok(c), t.some(x => tags.includes(x))]), A = C.filter(x => x[1]), W = {};
    const cnt = L => { const N = {}; for (const [w] of L) for (const x in w) { N[x] = (N[x] || 0) + 1; if (!W[x] || w[x].length < W[x].length) W[x] = w[x]; } return N; }, a = cnt(A), z = cnt(C), own = all().map(e => cardText(e.card));
    return Object.keys(a).map(x => ({ w: W[x], n: a[x], lift: (a[x] / A.length) / (z[x] / C.length) })).filter(x => x.lift >= 1.3 || A.length > C.length * .6).sort((x, y) => y.n * y.lift - x.n * x.lift || x.w.localeCompare(y.w)).slice(0, 40)
      .map(x => { const r = kwRe(x.w); x.my = r ? own.reduce((s, t) => s + (r.test(t) ? 1 : 0), 0) : 0; return x; }).sort((x, y) => (y.n > 1) - (x.n > 1) || y.n - x.n || y.my - x.my).slice(0, 24);
  }
  let AMIW = null; // mots de la sélection en cours (calculés une fois)
  function amiPick() { AMIW = AMI && AMI.tags.length ? amiWords(AMI.n, AMI.tags) : null; const M = all().length; if (AMI) AMI.kw = (AMIW || []).filter(x => x.n > 1 && x.my <= M * .15).slice(0, 8).map(x => x.w); }
  function amisHTML() {
    const L = Object.keys(AMIS).sort((x, y) => AMIS[y].at - AMIS[x].at), n = AMI && AMIS[AMI.n] ? AMI.n : "";
    const head = `<h5>D'après les étiquettes d'un ami</h5>`;
    if (!L.length) return head + `<p class="sm">Ouvre un échange avec un ami, puis son onglet : WikiUI retient ses étiquettes et t'aide à en faire un thème, pour trouver chez toi les cartes qui lui plairaient.</p>`;
    const T = n ? amiTags(n) : [], k = AMI ? AMI.kw : [];
    return head + `<div class="row">${L.map(x => `<button class="chip${x === n ? " on" : ""}" data-a="amisel" data-v="${esc(x)}" aria-pressed="${x === n}">${esc(x)}</button>`).join("")}</div>` + (!n ? "" : `<div class="amb">
      <p class="sm">${Object.keys(AMIS[n].c).length} cartes vues. Fais défiler ses pages dans un échange pour en ajouter.</p>
      ${T.length ? `<div class="row ths amt">${T.map(([t, c]) => { const on = AMI.tags.includes(t); return `<button class="chip tagc${on ? " on" : ""}" style="${tcol(AMIS[n].t[t] || "#888888")}" data-a="amitag" data-v="${esc(t)}" aria-pressed="${on}">${esc(t)}<small>${c}</small></button>`; }).join("")}</div>` : `<p class="sm">Aucune étiquette sur les cartes vues.</p>`}
      ${AMIW ? `<h5>Mots-clés proposés</h5>${AMIW.length ? `<div class="row amw">${AMIW.map(x => `<button class="chip${k.includes(x.w) ? " on" : ""}" data-a="amikw" data-v="${esc(x.w)}" aria-pressed="${k.includes(x.w)}">${esc(x.w)}<small>${nf(x.my)}</small></button>`).join("")}</div><p class="sm">Le nombre est celui de tes cartes trouvées par ce mot.</p>` : `<p class="sm">Pas de mot commun à ces cartes : choisis une autre étiquette, ou crée le thème et ajoute les mots toi-même.</p>`}
      <button class="btn" data-a="amimk">Créer le thème · ${nf(k.length ? themeCount({ kw: k }) : 0)} cartes</button>` : ""}
      <button class="btn ghost" data-a="amidel">Oublier cet ami</button></div>`);
  }
  function amiAct(a, v) {
    if (a === "amiopen") { AMI = { n: v, tags: [], kw: [] }; AMIW = null; UI.rsec = Object.assign({}, UI.rsec, { themes: true }); setTimeout(() => { const t = root.querySelector(".amb"); if (t) t.scrollIntoView({ block: "center" }); }, 80); return; }
    if (a === "amisel") { AMI = AMI && AMI.n === v ? null : { n: v, tags: [], kw: [] }; AMIW = null; return; }
    if (!AMI || !AMIS[AMI.n]) return;
    const flip = (L, x) => L.includes(x) ? L.filter(y => y !== x) : [...L, x];
    if (a === "amitag") { AMI.tags = flip(AMI.tags, v); amiPick(); }
    if (a === "amikw") AMI.kw = flip(AMI.kw, v);
    if (a === "amidel") { if (!confirm(`Oublier les cartes vues de cet ami ?\n\n${AMI.n}\n\nLes thèmes déjà créés sont gardés.`)) return; delete AMIS[AMI.n]; store("amis", AMIS); AMI = null; AMIW = null; }
    if (a === "amimk") {
      const one = AMI.tags.length === 1 ? AMI.tags[0] : "", e = (one.match(EMO) || ["🎁"])[0], nm = one.replace(EMO, "").trim();
      const t = { id: "th" + Date.now().toString(36), name: (nm ? nm + " · " + AMI.n : "Pour " + AMI.n).slice(0, 40), emo: e, color: one ? AMIS[AMI.n].t[one] : TCOLS[(UI.themes || []).length % TCOLS.length], kw: [...AMI.kw] };
      UI.themes = [...(UI.themes || []), t]; saveUI(); THK = null; AMI = null; AMIW = null; THEDIT = t.id; toast("Thème créé : " + mTheme(t) + "\n" + nf(themeCount(t)) + " de tes cartes");
    }
  }
