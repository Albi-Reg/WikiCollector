  /* ---------- thèmes d'après les étiquettes d'un ami (0.45) ----------
     Dans un échange, l'onglet de l'ami montre SES cartes avec SES étiquettes : WikiUI retient au passage ce qui est affiché (titre, catégorie, étiquettes), sans aucune requête.
     AMIS (wcx:amis, sur cet appareil seulement) = { nom : { at, c : { titre : [catégorie, [étiquettes]] }, t : { étiquette : couleur } } }
     AMI = ce qui est choisi dans Réglages > Thèmes : { n : ami, tags : [étiquettes], kw : [mots choisis] }. Le thème créé est un thème ordinaire. */
  let AMIS = load("amis", {}), AMI = null, amiT = 0;
  const AMIMAX = 3000, AMIN = 8; // cartes retenues par ami, amis retenus
  /* fenêtre d'échange : nom de l'ami si son onglet est ouvert, sinon "" */
  function amiTab(z) {
    const T = z.querySelector('[data-wcs-el="tabs"]'), b = T && T.children[1]; return b && /border-b-2/.test(b.className) ? amiName(z) : "";
  }
  const amiName = z => { const h = z.querySelector("h2"), a = h && h.querySelector('a[href*="/profile/"]'); return a ? a.textContent.trim() : ((h && h.textContent.match(/ avec (.+)$/)) || [])[1] || ""; };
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
  /* ---------- souhaits d'un ami (0.46) ----------
     Dans un échange, onglet « Mes cartes », le filtre du site « Souhaits de X » demande /api/my-collection?wishlisted_by=X : la réponse contient MES cartes que X souhaite. WikiUI la lit au passage, sans requête en plus.
     SOUH (wcx:souhaits, sur cet appareil seulement) = { ami : { at, c : { id de carte : rareté } } }. SOB : lecture en cours, page après page ; elle ne remplace la liste qu'une fois complète. */
  let SOUH = load("souhaits", {}), SOB = null;
  const SOUHPG = 50, SOUHN = 30; // cartes par page du site, amis retenus
  function absorbWish(url, json, own) { // own : lu par le bouton Relire
    const q = new URL(url, location.href).searchParams, n = q.get("wishlisted_by"), L = json && json.collection; if (!n || !Array.isArray(L)) return;
    const pg = +q.get("page") || 0, R = q.get("rarity") || "", part = !!(q.get("q") || q.get("tag_id")), key = n + "\u0001" + R, m = SOUH[n] || { at: 0, c: {} };
    const ids = {}; for (const e of L) if (e && e.card) ids[e.card.id] = rarOf(e);
    if (part) SOB = null; else if (!pg) SOB = { key, pg: 0, c: ids }; else if (SOB && SOB.key === key && (pg === SOB.pg + 1 || pg === SOB.pg)) { SOB.pg = pg; Object.assign(SOB.c, ids); } else SOB = null;
    const end = !!SOB && L.length < SOUHPG, rs = R.split(",");
    if (end) { for (const id of Object.keys(m.c)) if (!SOB.c[id] && (!R || rs.includes(m.c[id]))) delete m.c[id]; } // liste complète : les souhaits retirés disparaissent
    Object.assign(m.c, ids); m.at = Date.now(); SOUH[n] = m;
    const A = Object.keys(SOUH).sort((x, y) => SOUH[y].at - SOUH[x].at); for (const x of A.slice(SOUHN)) delete SOUH[x];
    store("souhaits", SOUH); siteDirty();
    const k = end ? Object.keys(SOB.c).length : pg * SOUHPG + L.length;
    if (!part && (end || !pg)) toast("Souhaits de " + mB(n) + (R ? " · " + R : "") + "\n" + (end ? (k ? nf(k) + " de tes cartes" : "aucune de tes cartes") : nf(k) + (own ? " cartes lues, touche Lire la suite" : " cartes lues, la suite en changeant de page")));
    if (end) SOB = null;
  }
  /* bouton Relire (0.49, Réglages > Thèmes) : le même appel que le filtre du site, une page de 50 par toucher */
  let WRT = 0, WRB = "";
  const wishNext = n => SOB && SOB.own && SOB.key === n + "\u0001" ? SOB.pg + 1 : 0;
  async function wishRead(n) {
    if (WRB || !SOUH[n]) return; const now = Date.now(); if (now < pricePauseUntil) { toast("⏸ WikiMasters demande une pause : réessaie dans " + Math.ceil((pricePauseUntil - now) / 1000) + " s."); return; } if (now - WRT < 1500) return;
    WRT = now; WRB = n; render(); const url = `/api/my-collection?sort=rarity&wishlisted_by=${encodeURIComponent(n)}&page=${wishNext(n)}&stats=0&owned_by=${encodeURIComponent(n)}`;
    try {
      const r = await nativeFetch(url, { credentials: "same-origin" }); if (r.status === 429) { const ra = +(r.headers.get("retry-after") || 0); pricePauseUntil = Date.now() + (ra > 0 && ra < 3600 ? ra : 60) * 1000; throw new Error("Trop de demandes : pause d'une minute"); }
      const j = await r.json().catch(() => null); if (!r.ok || !j || !Array.isArray(j.collection)) throw new Error("lecture impossible (" + r.status + ")");
      absorbWish(url, j, true); if (SOB) SOB.own = true;
    } catch (e) { toast("✕ Souhaits de " + mB(n) + "\n" + e.message, 4000); }
    WRB = ""; render();
  }
  const wishBy = (c, first) => c && c.id ? Object.keys(SOUH).filter(n => SOUH[n].c[c.id]).sort((a, b) => (b === first) - (a === first) || SOUH[b].at - SOUH[a].at) : [];
  const WISHI = '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M6 3.5h12V21l-6-4.5L6 21z"/></svg>';
  function wishPill(e, first) { const L = e && e.id ? wishBy(e.card, first) : []; return L.length ? `<div class="wsh" title="Souhaitée par ${esc(L.join(", "))}">${WISHI}<span>${esc(L[0])}</span>${L.length > 1 ? `<b>+${L.length - 1}</b>` : ""}</div>` : ""; }
  /* filtre « Souhaitées par » du panneau Affichage */
  function wishRow(v) {
    const L = Object.keys(SOUH).sort((a, b) => a.localeCompare(b, "fr")); if (!L.length) return "";
    return `<div class="hrow"><h4><i>${WISHI.replace(/"10"/g, '"16"')}</i>Souhaitées par</h4></div><div class="row wi">${L.map(n => { const on = (v.wi || []).includes(n); return `<button class="chip${on ? " on" : ""}" data-a="set" data-k="wi" data-v="${esc(n)}" aria-pressed="${on}" title="Liste lue le ${esc(dshort(SOUH[n].at))}">${esc(n)} <small>${all().filter(e => SOUH[n].c[e.card.id]).length}</small></button>`; }).join("")}</div>`;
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
    const S = Object.keys(SOUH).sort((x, y) => SOUH[y].at - SOUH[x].at), L = Object.keys(AMIS).sort((x, y) => AMIS[y].at - AMIS[x].at), n = AMI && AMIS[AMI.n] ? AMI.n : "";
    const head = `<h5>Souhaits de tes amis</h5><p class="sm">Dans un échange, onglet Mes cartes, touche Filtre puis Souhaits de ton ami : WikiUI retient lesquelles de tes cartes il souhaite et les marque partout. Ensuite, Relire suffit pour mettre sa liste à jour.</p>${S.length ? `<div class="wrl">${S.map(x => `<div><span><b>${esc(x)}</b><small>${nCart(Object.keys(SOUH[x].c).length)} · lu le ${esc(dshort(SOUH[x].at))}</small></span><button class="btn ghost" data-a="wishre" data-v="${esc(x)}" ${WRB ? "disabled" : ""}>${wishNext(x) ? "Lire la suite" : "Relire"}</button></div>`).join("")}</div>` : ""}<h5>D'après les étiquettes d'un ami</h5>`;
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
