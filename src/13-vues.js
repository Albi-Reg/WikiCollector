  /* ---------- vues de WikiUI dans la Collection de WikiMasters (0.50) ----------
     UI.wv = { id : vue choisie, d : réglages pas encore enregistrés (ou null), g : groupe ouvert (ou null) } ; absent = Collection normale du site (pilule « Toutes »).
     Vue directe : quand la page /collection demande ses cartes (/api/my-collection et /stats), WikiUI répond avec celles de la vue, prises dans la copie synchronisée (DB), 50 par page. Le site les dessine lui-même :
     ce sont ses vraies cartes et ses vrais boutons. Seulement les cartes du joueur, seulement sur /collection, seulement avec une vue ; ✕ (UI.off) rend la page normale. Aucune requête n'est envoyée à la place.
     Choisir une vue recharge la page : le site redemande alors ses cartes tout seul. Recherche, rareté et étiquette du site s'appliquent par-dessus la vue ; le tri est celui de la vue.
     WVS = pages servies depuis le chargement ; WVE = exemplaire exact de chaque carte affichée ; WBACK = écran de WikiUI ouvert depuis cette page (panneau Affichage, file de prix, ventes), on y revient en le fermant. */
  const WVPER = 50; let WVS = [], WVE = null, WVL = [], WVP = load("wvpend", []), WVT = 0;
  const wvPage = () => !UI.off && innerWidth < 500 && /^\/collection\/?$/.test(location.pathname);
  /* la vue à montrer, ou null (Collection normale) */
  function wvView(w) { w = w || UI.wv; if (!w) return null; const s = VIEWS.find(x => x.id === w.id); return !s || (s.id === "tous" && !w.d) ? null : w.d ? Object.assign({}, w.d, { id: s.id, name: s.name, icon: s.icon, disp: s.disp }) : s; }
  const wvOn = () => wvPage() ? wvView() : null;
  /* cartes de la vue, dans l'ordre ; groupes à la suite, une carte présente dans plusieurs groupes n'y est qu'une fois (le site n'accepte pas deux fois la même) */
  function wvCalc() {
    const v = wvOn(); if (!v) return null; const key = JSON.stringify([UI.wv, v]); if (WVC && WVC.key === key) return WVC;
    const L = listFor(Object.assign({}, v, { q: "" })), D2 = LASTDUP, G = v.group && v.group !== "none" ? groupsFor(v, L) : null, g = G && UI.wv.g != null ? G.find(x => x[2] === UI.wv.g) : null, lab = new Map(), out = [];
    if (g) out.push(...g[1]); else if (G) { for (const [t, arr] of G) for (const e of arr) if (!lab.has(e.id)) { lab.set(e.id, t); out.push(e); } } else out.push(...L);
    return WVC = { key, v, L: out, n: L.length, G, g: g ? g[2] : null, lab, dup: D2 };
  }
  function wvFilter(C, q) {
    const R = (q.get("rarity") || "").split(",").filter(Boolean), T = q.get("tag_id"), s = (q.get("q") || "").trim().toLowerCase();
    const B = C.L.filter(e => (!T || (e.tags || []).some(t => t.id === T)) && (!s || (e.card.wikipedia_title + " " + (e.card.category || "")).toLowerCase().includes(s)));
    return [B, R.length ? B.filter(e => R.includes(rarOf(e))) : B];
  }
  const wvTag = t => { const x = TAGS.find(y => y.id === t.id) || t; return { id: t.id, user_id: x.user_id || uid(), name: t.name, color: t.color, created_at: x.created_at || "2026-01-01T00:00:00+00:00" }; };
  const wvEntry = e => Object.assign({ id: e.id, card: Object.assign({}, e.card, { rarity: rarOf(e), lang: (String(e.card.wikipedia_url || "").match(/\/\/(\w+)\.wikipedia/) || [0, "fr"])[1], created_at: e.obtained_at }), tags: (e.tags || []).map(wvTag), count: e.count || 1, card_id: e.card.id, starred: !!e.starred, user_id: e.user_id || uid(), is_shiny: !!e.is_shiny, obtained_at: e.obtained_at }, e.snapshot_rarity ? { snapshot_rarity: e.snapshot_rarity } : {});
  /* appelé par notre window.fetch ; null = la demande part normalement */
  function wvFetch(url, input, init) {
    const m = url.match(/^(?:https?:\/\/[^/]+)?\/api\/my-collection(\/stats)?(?:\?|$)/); if (!m || String((init && init.method) || (input && input.method) || "GET").toUpperCase() !== "GET" || !wvOn()) return null;
    const q = new URL(url, location.href).searchParams; if (q.get("owned_by") || q.get("wishlisted_by")) return null;
    const sg = (init && init.signal) || (input && typeof input === "object" && input.signal) || null;
    return (async () => {
      for (let i = 0; !dbReady && i < 100; i++) await new Promise(r => setTimeout(r, 50));
      if (sg && sg.aborted) throw new DOMException("Aborted", "AbortError");
      const C = dbReady && all().length ? wvCalc() : null; if (!C) return nativeFetch(input, init);
      const [B, L] = wvFilter(C, q); let j;
      if (m[1]) { const c = {}; for (const e of B) { const r = rarOf(e); c[r] = (c[r] || 0) + 1; } j = { total: L.length, totalUnique: new Set(L.map(e => e.card.id)).size, rarityCounts: c, tagOptions: allTags().map(t => Object.assign(wvTag(t), { cardCount: t.n })) }; }
      else {
        const pg = Math.max(0, +q.get("page") || 0), S = L.slice(pg * WVPER, pg * WVPER + WVPER);
        WVS = [{ ids: S.map(e => e.id), t: S.map(e => e.card.wikipedia_title), n: L.length, tot: C.L.length }, ...WVS].slice(0, 6); if (!WVT) { WVT = Date.now(); if (saleDue() || Date.now() - (META.syncedAt || 0) > 15 * 60e3) setTimeout(() => sync(false), 2500); }
        const st = new Set(S.map(e => e.card.id).concat(S.map(e => e.id)));
        j = { collection: S.map(wvEntry), total: null, rarityCounts: {}, tagOptions: [], pendingTradeCardIds: WVP.filter(x => st.has(x)) };
      }
      return new Response(JSON.stringify(j), { status: 200, headers: { "Content-Type": "application/json" } });
    })();
  }
  /* actions faites sur le site (étoile, étiquettes) dont on connaît la forme : la copie suit, sinon la vue montrerait l'ancien état */
  function wvMut(url, init, p) {
    const m = url.match(/\/rest\/v1\/(user_cards|user_card_tags)\?(.*)$|\/rest\/v1\/(user_card_tags)$/), M = String((init && init.method) || "GET").toUpperCase(); if (!m || !/^(PATCH|POST|DELETE)$/.test(M)) return;
    const q = new URLSearchParams(m[2] || ""), ids = k => (String(q.get(k) || "").match(/[0-9a-f-]{36}/g) || []); let b = null; try { b = JSON.parse((init && init.body) || "null"); } catch (e) {}
    p.then(r => { if (!r.ok) return; let n = 0;
      if (m[1] === "user_cards" && M === "PATCH" && b && typeof b.starred === "boolean") for (const id of ids("id")) if (DB[id]) { DB[id].starred = b.starred; n++; }
      if ((m[1] || m[3]) === "user_card_tags") {
        if (M === "POST") for (const x of [].concat(b || [])) { const e = x && DB[x.user_card_id], t = e && (TAGS.find(y => y.id === x.tag_id) || allTags().find(y => y.id === x.tag_id)); if (t && !(e.tags || []).some(y => y.id === t.id)) { e.tags = [...(e.tags || []), { id: t.id, name: t.name, color: t.color }]; n++; } }
        if (M === "DELETE") { const T = ids("tag_id"); for (const id of ids("user_card_id")) if (DB[id] && T.length) { DB[id].tags = (DB[id].tags || []).filter(y => !T.includes(y.id)); n++; } }
      }
      if (n) saveCards(); }).catch(() => {});
  }
  const wvPend = j => { if (j && Array.isArray(j.pendingTradeCardIds) && JSON.stringify(j.pendingTradeCardIds) !== JSON.stringify(WVP)) { WVP = j.pendingTradeCardIds; store("wvpend", WVP); } };
  /* changer de vue : la page se recharge, sauf si rien ne change dans les cartes */
  const wvSig = w => { const v = wvView(w); if (!v) return ""; const o = {}; for (const k of Object.keys(v).sort()) if (!VMETA.includes(k) && !["cols", "per", "bg", "fold", "id"].includes(k)) o[k] = v[k]; return JSON.stringify([v.id, o, w && w.g != null ? w.g : null]); };
  function wvGo(w, sig0) {
    const a = sig0 != null ? sig0 : wvSig(UI.wv); if (w && !wvView(w)) w = null; if (w) UI.wv = w; else delete UI.wv; saveUI(); WVC = null;
    if (a === wvSig(UI.wv)) { siteScan(true); return; }
    for (const h of WVH) h.classList.add("att"); const go = () => location.reload(); Promise.race([SAVEP ? idbSet("cards", DB) : Promise.resolve(), new Promise(r => setTimeout(r, 900))]).then(go, go); // SAVEP : copie pas encore enregistrée
  }
  /* écrans de WikiUI ouverts par-dessus la page */
  function wvOpen(f) { WBACK = { sig: wvSig(UI.wv) }; UI.view = UI.wv && VIEWS.some(x => x.id === UI.wv.id) ? UI.wv.id : "tous"; DRAFT = UI.wv && UI.wv.d ? { id: UI.view, v: clone(UI.wv.d) } : null; designOpen = false; ficheId = null; sheet = null; f(); UI.open = true; render(); }
  function wvEnd() {
    const b = WBACK, w = { id: UI.view, d: dirty() ? clone(DRAFT.v) : null, g: null }; if (UI.wv && UI.wv.id === w.id && UI.wv.g != null && (wvView(w) || {}).group === JSON.parse(b.gr || '""')) w.g = UI.wv.g;
    WBACK = null; sheet = null; saleSheet = false; actSheet = null; tagSheet = thSheet = null; qMode = false; ficheId = null; DRAFT = null; UI.open = false; saveUI(); render(); wvGo(w, b.sig);
  }
  /* éléments à nous dans la page : mêmes écouteurs que #wcx */
  function wvHost(cls) {
    let h = WVH.find(x => x._c === cls); if (h) return h; h = document.createElement("div"); h._c = cls; for (const [n, f, o] of HOSTL) h.addEventListener(n, f, o);
    for (const n of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"]) h.addEventListener(n, ev => ev.stopPropagation(), { passive: true }); WVH.push(h); return h;
  }
  const wvPut = (h, html) => { const c = "wcx-in " + h._c + (lefty() ? " lefty" : ""); if (h.className.replace(" att", "") !== c) h.className = c; if (h._h === html) return; const X = [...h.querySelectorAll(".views")].map(x => x.scrollLeft); h._h = html; h.innerHTML = html; h.querySelectorAll(".views").forEach((x, i) => { if (X[i] != null) x.scrollLeft = X[i]; else { const o = x.querySelector(".chip.on"); if (o) x.scrollLeft = Math.max(0, o.offsetLeft - 60); } }); };
  /* cartes cochées avec Sélectionner */
  const wvSel = () => WVE ? [...WVE].filter(([el]) => el.isConnected && el.parentNode.querySelector(':scope>[class*="ring-4"]')).map(([, id]) => id).filter(id => DB[id]) : [];
  function wvOff() { for (const h of WVH) h.remove(); WVE = null; const de = document.documentElement; de.removeAttribute("data-wcs-wv"); const s = document.getElementById("wcx-wvbg"); if (s) s.remove(); for (const x of document.querySelectorAll("[data-wcs-gt]")) x.removeAttribute("data-wcs-gt"); }
  /* rangée des vues sous le titre, groupes, titres de groupe dans la grille */
  function wvScan(k, z, S) {
    const P = k === "collection" && wvPage() && dbReady && DOCK && DOCK.P; if (!P) { if (WVH.some(h => h.isConnected) || WVE) wvOff(); return; }
    const C = wvCalc(), v = C && C.v, de = document.documentElement; if (de.hasAttribute("data-wcs-wv") !== !!C) de.toggleAttribute("data-wcs-wv", !!C);
    // exemplaire exact de chaque carte : la page servie qui a les mêmes titres, dans le même ordre
    const E = [...S], T = E.map(x => { const h = [...x.querySelectorAll("h3")].find(y => !y.closest(".wcx-in")); return h ? h.textContent.trim() : ""; }), pg = C && WVS.find(s => s.t.length === T.length && s.t.every((t, i) => t === T[i])); WVE = new Map();
    if (pg) E.forEach((el, i) => WVE.set(el, pg.ids[i])); else if (!C) E.forEach(el => { const s = siteRead(el), e = s && siteEntry(s); if (e && e.id) WVE.set(el, e.id); });
    let last = null; E.forEach((el, i) => { const p = el.parentNode, t = pg && C.G && C.g == null ? C.lab.get(pg.ids[i]) : null, b = t && t !== last ? t : null; if (t) last = t; if (b) { if (p.getAttribute("data-wcs-gt") !== b) p.setAttribute("data-wcs-gt", b); } else if (p.hasAttribute("data-wcs-gt")) p.removeAttribute("data-wcs-gt"); });
    const id = v ? v.id : "tous", mod = UI.wv && UI.wv.d, sel = wvSel(), stale = pg && pg.tot !== C.L.length;
    const chips = `${sel.length ? `<button class="chip qchip" data-a="wvq">₩ Ajouter à la file de prix · ${sel.length}</button>` : ""}${stale ? `<button class="chip vmod" data-a="wvre">Liste modifiée • ↺ Actualiser</button>` : ""}${QUEUE.length ? `<button class="chip qchip" data-a="wvqo">₩ File de prix · ${QUEUE.length}</button>` : ""}${salePill().replace('data-a="sales"', 'data-a="wvsale"')}${VIEWS.map(x => viewChip(x, x.id === id).replace('data-a="view"', 'data-a="wvset"').replace("</button>", (x.id === id && C ? `<small>${nf(C.n)}</small>` : "") + "</button>") + (x.id === id && mod ? `<button class="chip vmod" data-a="wvrev" aria-label="Revenir aux réglages enregistrés">modifiée • ↺ Revenir</button>` : "")).join("")}`;
    const grp = C && C.G ? `<div class="views gps" role="group" aria-label="Groupes"><button class="chip${C.g == null ? " on" : ""}" data-a="wvg">Tous les groupes</button>${C.G.slice(0, 80).map(([t, a, x]) => `<button class="chip${C.g === x ? " on" : ""}" data-a="wvg" data-k="${esc(x)}">${esc(t)}<small>${nf(a.length)}</small></button>`).join("")}</div>` : "";
    const V = wvHost("wcx-vw"); wvPut(V, `<div class="views">${chips}</div>${grp}`); if (V.parentNode !== P) P.appendChild(V);
    const B = wvHost("wcx-dv"); wvPut(B, `<button class="btn ghost" data-a="wvpan"><i>${IC.sort}</i>${v ? "Tri et filtres de la vue " + esc(v.name) : "Tri et filtres de WikiUI"}</button>`); if (B.parentNode !== DOCK.D) DOCK.D.appendChild(B);
    const bg = v ? vbgStyle(v.bg) : ""; let st = document.getElementById("wcx-wvbg"); if (!bg) { if (st) st.remove(); } else { if (!st) { st = document.createElement("style"); st.id = "wcx-wvbg"; document.head.appendChild(st); } const t = `html[data-wcs=collection][data-wcs-wv][data-wcs-wv] main{${bg}}`; if (st.textContent !== t) st.textContent = t; } de.toggleAttribute("data-wcs-wb", !!bg);
  }
  /* étoile touchée sur la carte du site : la copie suit */
  function wvStar(el, o, s) {
    const key = sKey(s.t, s.r, s.a, s.d); if (s.star != null && o.wk === key && o.ws != null && o.ws !== s.star) { const id = WVE && WVE.get(el), e = id && DB[id]; if (e && e.card.wikipedia_title === s.t && !!e.starred !== s.star) { e.starred = s.star; saveCards(); } } o.wk = key; o.ws = s.star;
  }
  function wvAct(a, el) {
    if (a === "wvset") { const id = el.dataset.id; wvGo(id === "tous" ? null : { id, d: null, g: null }); }
    if (a === "wvrev") { toast("Réglages enregistrés de la vue rétablis"); wvGo(Object.assign({}, UI.wv, { d: null })); }
    if (a === "wvg") wvGo(Object.assign({}, UI.wv, { g: el.dataset.k == null ? null : el.dataset.k }));
    if (a === "wvre") location.reload();
    if (a === "wvpan") { dockOpen(false); wvOpen(() => { sheet = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvqo") { qClean(); if (QUEUE.length) wvOpen(() => { qMode = true; ficheId = QUEUE[0]; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvsale") wvOpen(() => { saleSheet = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); });
    if (a === "wvq") { const n0 = QUEUE.length; for (const id of wvSel()) if (!QUEUE.includes(id)) QUEUE.push(id); saveQ(); toast(`₩ ${nCart(QUEUE.length - n0)} de plus dans la file de prix`); siteScan(true); }
  }
