  /* ---------- vues de WikiUI dans la Collection de WikiMasters (0.50) ----------
     UI.wv = { id : vue choisie, d : réglages pas encore enregistrés (ou null), g : groupe ouvert (ou null) } ; absent = Collection normale du site (pilule « Toutes »).
     Vue directe : quand la page /collection demande ses cartes (/api/my-collection et /stats), WikiUI répond avec celles de la vue, prises dans la copie synchronisée (DB), 50 par page. Le site les dessine lui-même :
     ce sont ses vraies cartes et ses vrais boutons. Seulement les cartes du joueur, seulement sur /collection, seulement avec une vue ; ✕ (UI.off) rend la page normale. Aucune requête n'est envoyée à la place.
     UI.wv.f = groupes repliés : cartes cachées tout de suite, et plus servies au chargement suivant (WVF = repliés au moment du chargement, pour que les pages ne bougent pas en cours de route).
     Choisir une vue recharge la page : le site redemande alors ses cartes tout seul. Recherche, rareté et étiquette du site s'appliquent par-dessus la vue ; le tri est celui de la vue.
     WVS = pages servies depuis le chargement ; WVE = exemplaire exact de chaque carte affichée ; WBACK = écran de WikiUI ouvert depuis cette page (panneau Affichage, file de prix, ventes), on y revient en le fermant. */
  let WVF = null;
  const wvPer = () => UI.wvper === 50 ? 50 : 100; let WVS = [], WVE = null, WVL = [], WVP = load("wvpend", []), WVT = 0;
  const wvLarge = () => innerWidth >= 500, wvPage = () => !UI.off && /^\/collection\/?$/.test(location.pathname);
  /* la vue à montrer, ou null (Collection normale) */
  function wvView(w) { w = w || UI.wv; if (!w) return null; const s = VIEWS.find(x => x.id === w.id); return !s || (s.id === "tous" && !w.d) ? null : w.d ? Object.assign({}, w.d, { id: s.id, name: s.name, icon: s.icon, disp: s.disp }) : s; }
  const wvOn = () => wvPage() ? wvView() : null;
  /* cartes de la vue, dans l'ordre ; groupes à la suite, une carte présente dans plusieurs groupes n'y est qu'une fois (le site n'accepte pas deux fois la même) */
  function wvCalc() {
    const v = wvOn(); if (!v) return null; if (!WVF) WVF = (UI.wv.f || []).slice(); const key = JSON.stringify([UI.wv.id, UI.wv.g, v, WVF]); if (WVC && WVC.key === key) return WVC;
    const L = listFor(Object.assign({}, v, { q: "" })), D2 = LASTDUP, G = v.group && v.group !== "none" ? groupsFor(v, L) : null, g = G && UI.wv.g != null ? G.find(x => x[2] === UI.wv.g) : null, lab = new Map(), out = [], ST = [];
    const pl = G && !g && G.some(x => !WVF.includes(x[2])) ? WVF : []; // tout replié : on sert tout, caché dans la page
    if (g) { out.push(...g[1]); ST.push([g, 0]); for (const e of g[1]) lab.set(e.id, g[2]); } else if (G) { for (const x of G) { ST.push([x, out.length]); if (!pl.includes(x[2])) for (const e of x[1]) if (!lab.has(e.id)) { lab.set(e.id, x[2]); out.push(e); } } } else out.push(...L);
    return WVC = { key, v, L: out, n: L.length, G, g: g ? g[2] : null, lab, ST, pl, dup: D2 };
  }
  function wvFilter(C, q) {
    const R = (q.get("rarity") || "").split(",").filter(Boolean), T = q.get("tag_id"), s = (q.get("q") || "").trim().toLowerCase();
    const B = C.L.filter(e => (!T || (e.tags || []).some(t => t.id === T)) && (!s || (e.card.wikipedia_title + " " + (e.card.category || "")).toLowerCase().includes(s)));
    return [B, R.length ? B.filter(e => R.includes(rarOf(e))) : B];
  }
  const wvTag = t => { const x = TAGS.find(y => y.id === t.id) || t; return { id: t.id, user_id: x.user_id || uid(), name: t.name, color: t.color, created_at: x.created_at || "2026-01-01T00:00:00+00:00" }; };
  const wvEntry = e => Object.assign({ id: e.id, card: Object.assign({}, e.card, { rarity: rarOf(e), lang: (String(e.card.wikipedia_url || "").match(/\/\/(\w+)\.wikipedia/) || [0, "fr"])[1], created_at: e.obtained_at }), tags: (e.tags || []).map(wvTag), count: e.count || 1, card_id: e.card.id, starred: !!e.starred, user_id: e.user_id || uid(), is_shiny: !!e.is_shiny, obtained_at: e.obtained_at }, e.snapshot_rarity ? { snapshot_rarity: e.snapshot_rarity } : {});
  /* Collection du site ouverte : copie mise à jour une fois par chargement, comme à l'ouverture de Ma collection */
  function wvSync() { if (WVT) return; WVT = Date.now(); if (!all().length) setTimeout(() => sync(true), 2500); else if (saleDue() || Date.now() - (META.syncedAt || 0) > 15 * 60e3) setTimeout(() => sync(false), 2500); }
  /* appelé par notre window.fetch ; null = la demande part normalement */
  function wvFetch(url, input, init) {
    const m = url.match(/^(?:https?:\/\/[^/]+)?\/api\/my-collection(\/stats)?(?:\?|$)/); if (!m || String((init && init.method) || (input && input.method) || "GET").toUpperCase() !== "GET") return null; if (!wvOn()) return xvFetch(m, url, input, init);
    const q = new URL(url, location.href).searchParams; if (q.get("owned_by") || q.get("wishlisted_by")) return null;
    const sg = (init && init.signal) || (input && typeof input === "object" && input.signal) || null;
    return (async () => {
      for (let i = 0; !dbReady && i < 100; i++) await new Promise(r => setTimeout(r, 50));
      if (sg && sg.aborted) throw new DOMException("Aborted", "AbortError");
      const C = dbReady && all().length ? wvCalc() : null; if (!C) return nativeFetch(input, init);
      const [B, L] = wvFilter(C, q); let j;
      const per = wvPer(); if (m[1]) { const c = {}; for (const e of B) { const r = rarOf(e); c[r] = (c[r] || 0) + 1; } j = { total: Math.ceil(L.length / per) * 50 - (L.length % per && L.length <= 50 ? 50 - L.length : 0), totalUnique: new Set(L.map(e => e.card.id)).size, rarityCounts: c, tagOptions: allTags().map(t => Object.assign(wvTag(t), { cardCount: t.n })) }; }
      else {
        const pg = Math.max(0, +q.get("page") || 0), S = L.slice(pg * per, pg * per + per);
        WVS = [{ at: pg * per, ids: S.map(e => e.id), t: S.map(e => e.card.wikipedia_title), n: L.length, tot: C.L.length }, ...WVS].slice(0, 6); wvSync();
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
  function wvOpen(f) { WBACK = { sig: wvSig(UI.wv), w: clone(UI.wv || null), cols: UI.site && UI.site.collection }; PFL = null; UI.view = UI.wv && VIEWS.some(x => x.id === UI.wv.id) ? UI.wv.id : "tous"; DRAFT = UI.wv && UI.wv.d ? { id: UI.view, v: clone(UI.wv.d) } : null; designOpen = false; ficheId = null; sheet = null; f(); UI.open = true; render(); }
  function wvEnd() {
    const b = WBACK, w = { id: UI.view, d: dirty() ? clone(DRAFT.v) : null, g: null }; if (UI.wv && UI.wv.id === w.id && UI.wv.g != null && (wvView(w) || {}).group === JSON.parse(b.gr || '""')) w.g = UI.wv.g; if (UI.wv && UI.wv.id === w.id && UI.wv.f && (wvView(w) || {}).group === JSON.parse(b.gr || '""')) w.f = UI.wv.f;
    WBACK = null; sheet = null; saleSheet = false; actSheet = null; tagSheet = thSheet = null; qMode = false; ficheId = null; DRAFT = null; SEL = null; SELALL = false; UI.open = false; saveUI(); render(); wvGo(w, b.re ? "\u0000" : b.sig);
  }
  /* ✕ du panneau : rien n'est appliqué (ce qui a été enregistré avec 💾 ou ＋ reste) */
  function wvx() { const w = WBACK.w; if (UI.view === (w ? w.id : "tous") && dirty()) DRAFT = w && w.d ? { id: UI.view, v: clone(w.d) } : null; if ((UI.site || {}).collection !== WBACK.cols) { UI.site = Object.assign({}, UI.site, { collection: WBACK.cols }); siteScan(true); } sheet = null; render(); }
  /* éléments à nous dans la page : mêmes écouteurs que #wcx */
  function wvHost(cls) {
    let h = WVH.find(x => x._c === cls); if (h) return h; h = document.createElement("div"); h._c = cls; for (const [n, f, o] of HOSTL) h.addEventListener(n, f, o);
    for (const n of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"]) h.addEventListener(n, ev => ev.stopPropagation(), { passive: true }); WVH.push(h); return h;
  }
  const wvPut = (h, html) => { const c = "wcx-in " + h._c + (lefty() ? " lefty" : ""); if (h.className.replace(" att", "") !== c) h.className = c; if (h._h === html) return; const X = [...h.querySelectorAll(".views")].map(x => x.scrollLeft); h._h = html; h.innerHTML = html; h.querySelectorAll(".views").forEach((x, i) => { if (X[i] != null) x.scrollLeft = X[i]; else { const o = x.querySelector(".chip.on"); if (o) x.scrollLeft = Math.max(0, o.offsetLeft - 60); } }); };
  /* cartes cochées avec Sélectionner */
  const wvSel = () => WVE ? [...WVE].filter(([el]) => el.isConnected && el.parentNode.querySelector(':scope>[class*="ring-4"]')).map(([, id]) => id).filter(id => DB[id]) : [];
  function wvOff() { for (const h of WVH) h.remove(); WVE = null; const de = document.documentElement; for (const x of document.querySelectorAll("[data-wcs-vp],[data-wcs-vf]")) { x.removeAttribute("data-wcs-vp"); x.removeAttribute("data-wcs-vf"); } for (const a of ["wv", "en", "ow", "wg", "lg"]) de.removeAttribute("data-wcs-" + a); for (const x of document.querySelectorAll("[data-wcs-gf]")) x.removeAttribute("data-wcs-gf"); for (const x of document.querySelectorAll("[data-wcs-go]")) { x.removeAttribute("data-wcs-go"); x.style.removeProperty("order"); } const s = document.getElementById("wcx-wvbg"); if (s) s.remove(); }
  /* en-tête (titre, compte, vues) d'un seul bloc uni, collé en haut ; groupes en bandeaux dans la grille ; « Aller à » dans la barre */
  function wvScan(k, z, S) {
    const lg = wvLarge(), tl = k === "collection" && lg && z.querySelector('[data-wcs-el="titre"]'), P = k === "collection" && wvPage() && dbReady && (DOCK ? DOCK.P : tl && tl.parentNode); if (!P) { if (WVH.some(h => h.isConnected) || WVE) wvOff(); return; }
    wvSync(); const C = wvCalc(), v = C && C.v, de = document.documentElement; if (de.hasAttribute("data-wcs-wv") !== !!C) de.toggleAttribute("data-wcs-wv", !!C);
    // exemplaire exact de chaque carte : la page servie qui a les mêmes titres, dans le même ordre
    const E = [...S], T = E.map(x => { const h = [...x.querySelectorAll("h3")].find(y => !y.closest(".wcx-in")); return h ? h.textContent.trim() : ""; }), pg = C && WVS.find(s => s.t.length === T.length && s.t.every((t, i) => t === T[i])); WVE = new Map();
    if (pg) E.forEach((el, i) => WVE.set(el, pg.ids[i])); else if (!C) E.forEach(el => { const s = siteRead(el), e = s && siteEntry(s); if (e && e.id) WVE.set(el, e.id); });
    de.toggleAttribute("data-wcs-en", true); if (de.hasAttribute("data-wcs-lg") !== lg) de.toggleAttribute("data-wcs-lg", lg); if (lg) { if (!P.hasAttribute("data-wcs-vp")) P.setAttribute("data-wcs-vp", ""); lgFiltres(P); } de.toggleAttribute("data-wcs-ow", !!all().length); const GR = !!(C && C.G); if (de.hasAttribute("data-wcs-wg") !== GR) de.toggleAttribute("data-wcs-wg", GR);
    // bandeaux de groupe : posés à la fin de la grille, mis à leur place par « order » ; un groupe commencé avant cette page y est rappelé
    const gridEl = E.length && E[0].parentNode.parentNode, GB = wvHost("wcx-gb"); if (!GR || !pg || !gridEl) { GB.remove(); for (const x of document.querySelectorAll("[data-wcs-go]")) { x.removeAttribute("data-wcs-go"); x.removeAttribute("data-wcs-gf"); x.style.removeProperty("order"); } }
    else {
      const n0 = pg.at, n1 = n0 + pg.ids.length, F = C.g != null ? [] : UI.wv.f || [], fin = n1 >= pg.n, B = [];
      C.ST.forEach(([x, s], i) => { const e = i + 1 < C.ST.length ? C.ST[i + 1][1] : C.L.length; if (pg.n !== C.L.length ? pg.ids.some(id => C.lab.get(id) === x[2]) : (s >= n0 && s < n1) || (s < n0 && e > n0) || (s === n1 && fin)) B.push([x, Math.max(0, pg.n !== C.L.length ? pg.ids.findIndex(id => C.lab.get(id) === x[2]) : s - n0)]); });
      E.forEach((el, i) => { const p = el.parentNode, f = F.includes(C.lab.get(pg.ids[i])); if (p.style.order !== String(2 * i + 1)) p.style.order = 2 * i + 1; if (!p.hasAttribute("data-wcs-go")) p.setAttribute("data-wcs-go", ""); if (p.hasAttribute("data-wcs-gf") !== f) p.toggleAttribute("data-wcs-gf", f); });
      wvPut(GB, B.map(([x, o]) => { const f = F.includes(x[2]); return `<button class="bgrp${f ? " f" : ""}" style="order:${2 * o}" data-a="wvf" data-k="${esc(x[2])}" aria-expanded="${!f}">${esc(x[0])} <small>${nf(x[1].length)}</small>${IC.group}</button>`; }).join("")); if (GB.parentNode !== gridEl) gridEl.appendChild(GB);
    }
    const id = v ? v.id : "tous", mod = UI.wv && UI.wv.d, sel = wvSel(), stale = pg && pg.tot !== C.L.length;
    const chips = `${sel.length ? `<button class="chip qchip" data-a="wvq">₩ Ajouter à la file de prix · ${sel.length}</button>` : ""}${stale ? revBtn("wvre", "Actualiser", "La liste a changé : actualiser la page") : ""}${QUEUE.length ? `<button class="chip qchip" data-a="wvqo">₩ File de prix · ${QUEUE.length}</button>` : ""}${salePill().replace('data-a="sales"', 'data-a="wvsale"')}${VIEWS.map(x => viewChip(x, x.id === id, x.id === id && mod).replace('data-a="view"', 'data-a="wvset"').replace("</button>", (x.id === id && C ? `<small>${nf(C.n)}</small>` : "") + "</button>") + (x.id === id && mod ? revBtn("wvrev", "Revenir", "Revenir aux réglages enregistrés") : "")).join("")}`;
    const V = wvHost("wcx-vw"), tot = all().length; wvPut(V, `<div class="hd"><div class="tt"><b>Collection</b>${tot ? "" : "<small>pas encore synchronisée</small>"}</div></div>${lg ? `<div class="vrow"><div class="views">${chips}</div><button class="btn ghost" data-a="wvpan">${IC.menu}Filtres</button></div>` : `<div class="views">${chips}</div>`}`); if (V.parentNode !== P) P.appendChild(V);
    if (lg) lgCale(V, P); else topCale(V, P, DOCK.S);
    const A = wvHost("wcx-al"); if (!GR || lg) A.remove(); else { wvPut(A, `<div class="hrow"><h4>Aller à</h4><button class="ic" data-a="wval" aria-label="Fermer">${IC.x}</button></div><div class="row"><button class="chip${C.g == null ? " on" : ""}" data-a="wvg">Tous les groupes</button>${C.G.slice(0, 200).map(([t, a, x]) => `<button class="chip${C.g === x ? " on" : ""}" data-a="wvg" data-k="${esc(x)}">${esc(t)}<small>${nf(a.length)}</small></button>`).join("")}</div><p class="sm">Pour une page précise : <b>Page…</b>, dans la barre.</p>`); if (A.parentNode !== DOCK.D) DOCK.D.appendChild(A); }
    const bg = v ? vbgStyle(v.bg) : ""; let st = document.getElementById("wcx-wvbg"); if (!bg) { if (st) st.remove(); } else { if (!st) { st = document.createElement("style"); st.id = "wcx-wvbg"; document.head.appendChild(st); } const t = `html[data-wcs=collection][data-wcs-wv][data-wcs-wv] main{${bg}}`; if (st.textContent !== t) st.textContent = t; } de.toggleAttribute("data-wcs-wb", !!bg);
  }
  /* ordinateur (0.53) : le même bloc, sur toute la largeur, sous le menu du site s'il reste en haut ; ◈ WikiUI, le titre et le vrai bouton Sélectionner partagent la première ligne */
  function lgCale(V, P) {
    let S = topScroll(P); const doc = !S; if (doc) S = document.scrollingElement; const sr = doc ? { left: 0, top: 0 } : S.getBoundingClientRect(), W = S.clientWidth, pr = P.getBoundingClientRect(), cp = getComputedStyle(P), pl = parseFloat(cp.paddingLeft) || 0, pR = parseFloat(cp.paddingRight) || 0;
    const men = [...document.querySelectorAll("header,nav")].filter(x => !x.closest(".wcx-in,#wcx") && /fixed|sticky/.test(getComputedStyle(x).position)).map(x => x.getBoundingClientRect()).filter(r => r.top <= sr.top + 1 && r.width > innerWidth * .6 && r.height < 140).reduce((a, r) => Math.max(a, r.bottom), sr.top), pt = doc ? 0 : parseFloat(getComputedStyle(S).paddingTop) || 0, y0 = Math.max(0, Math.round(men - sr.top)), f = root.querySelector(".fabs");
    topVar(V, "--wcs-hl", Math.round(sr.left - pr.left - pl) + "px"); topVar(V, "--wcs-hr", Math.round(pr.right - pR - sr.left - W) + "px"); topVar(V, "--wcs-hs", y0 - pt + "px"); topVar(V, "--wcs-hi", Math.max(16, Math.round(pr.left + pl - sr.left)) + "px");
    topVar(document.documentElement, "--wcs-fy", Math.round(Math.max(V.getBoundingClientRect().top, sr.top + y0) + 12) + "px"); topVar(V, "--wcs-hf", (f ? Math.round(f.getBoundingClientRect().width) + 14 : 0) + "px"); topVar(document.documentElement, "--wcs-fx0", Math.max(16, Math.round(pr.left + pl)) + "px"); topVar(P, "--wcs-hh", V.offsetHeight + "px"); topVar(P, "--wcs-hs", y0 - pt + "px");
  }
  /* filtres du site remplacés par les nôtres : seulement des blocs reconnus (étiquette, tri, raretés) ; la recherche et les pages restent */
  function lgFiltres(P) {
    const L = [...P.querySelectorAll('button[aria-label="Filtrer par étiquette"],button[aria-label="Trier la collection"]')].map(b => { let e = b; while (e.parentElement !== P && !e.parentElement.querySelector("input") && !e.parentElement.querySelector("[data-wcs-r]")) e = e.parentElement; return e; }), r = P.querySelector("[data-wcs-r]"); if (r) L.push(r.parentNode);
    for (const x of P.querySelectorAll("[data-wcs-vf]")) if (!L.includes(x)) x.removeAttribute("data-wcs-vf"); if (all().length) for (const x of L) if (x !== P && !x.querySelector('[class*="glow-"]') && !x.hasAttribute("data-wcs-vf")) x.setAttribute("data-wcs-vf", "");
  }
  /* toute la vue (0.53) : quand la page entière est prise, « Toute la vue » ouvre nos actions groupées pour toutes les cartes des groupes ouverts, pages suivantes comprises */
  const wvVue = () => { const C = wvCalc(); if (!C) return []; const F = C.g != null ? [] : UI.wv.f || []; return C.L.filter(e => !F.includes(C.lab.get(e.id))); };
  const wvReste = n => { const C = WCS && WCS.k === "collection" && wvCalc(), t = C ? wvVue().length : 0; return t > n && document.querySelector("[data-wcs-s=page][data-wcs-on]") ? `<button class="btn ghost vt" data-a="wvall">Toute la vue · ${nCart(t)}</button>` : ""; };
  /* vues dans un échange (0.53), onglet « Mes cartes » : UI.xv = { ami : id de vue }. Nous répondons à la demande de cartes du site avec celles de la vue ; il ne redemande rien tant qu'un de ses réglages ne change pas : on le dit au joueur, sans simuler de geste. XVA = vue choisie, pas encore affichée */
  let XVA = false; const xvVues = () => VIEWS.filter(v => v.id !== "tous"), xvId = z => { const v = (UI.xv || {})[amiName(z)]; return VIEWS.some(x => x.id === v) ? v : "tous"; };
  function xvFetch(m, url, input, init) {
    if (UI.off || innerWidth >= 500 || !/^\/trades(\/|$)/.test(location.pathname) || !UI.xv || !Object.keys(UI.xv).length) return null; { const q = new URL(url, location.href).searchParams; if (q.get("owned_by") || q.get("wishlisted_by")) return null; } // cartes de l'ami, souhaits : réponse du site
    return (async () => {
      let z = null; for (let i = 0; i < 16 && !(z = sitePanel()); i++) await new Promise(r => setTimeout(r, 50)); const id = z && xvId(z), v = id && id !== "tous" && VIEWS.find(x => x.id === id);
      for (let i = 0; !dbReady && i < 100; i++) await new Promise(r => setTimeout(r, 50)); if (!v || !dbReady || !all().length) { XVA = false; return nativeFetch(input, init); }
      const q = new URL(url, location.href).searchParams, [B, L] = wvFilter({ L: listFor(Object.assign({}, v, { q: "" })) }, q), pg = Math.max(0, +q.get("page") || 0), S = L.slice(pg * 50, pg * 50 + 50), st = new Set(S.map(e => e.card.id).concat(S.map(e => e.id))), c = {}; for (const e of B) { const r = rarOf(e); c[r] = (c[r] || 0) + 1; } XVA = false;
      const j = m[1] ? { total: L.length, totalUnique: new Set(L.map(e => e.card.id)).size, rarityCounts: c, tagOptions: allTags().map(t => Object.assign(wvTag(t), { cardCount: t.n })) } : { collection: S.map(wvEntry), total: null, rarityCounts: {}, tagOptions: [], pendingTradeCardIds: WVP.filter(x => st.has(x)) };
      return new Response(JSON.stringify(j), { status: 200, headers: { "Content-Type": "application/json" } });
    })();
  }
  function xvPut(z, T, B) { // rangée des vues sous le titre ; rend sa hauteur
    const h = siteHost("wcx-xv"); if (/border-b-2/.test(T.children[1].className) || !xvVues().length || !all().length) { h.remove(); return 0; }
    const id = xvId(z), t = `<div class="views">${VIEWS.map(x => viewChip(x, x.id === id, false).replace('data-a="view"', 'data-a="xvset"')).join("")}</div>`; if (h.className !== "wcx-in wcx-xv") h.className = "wcx-in wcx-xv"; if (h._h !== t) { const s = h.querySelector(".views"), l = s ? s.scrollLeft : 0; h._h = t; h.innerHTML = t; h.querySelector(".views").scrollLeft = l; } if (h.parentNode !== z) z.insertBefore(h, B); return h.offsetHeight;
  }
  function xvSet(id) { const z = sitePanel(), a = z && amiName(z); if (!a || id === xvId(z)) return; UI.xv = Object.assign({}, UI.xv, { [a]: id }); saveUI(); XVA = true; siteScan(); toast(`${mB((VIEWS.find(x => x.id === id) || {}).name || "Toutes")}\nTouche ${a}, puis Mes cartes : tes cartes s'affichent`, 3600); }
  const wvRe = () => { WVF = null; for (const h of WVH) h.classList.add("att"); location.reload(); };
  /* « Tout sélectionner » du site prend toutes les cartes qu'il a chargées, même cachées dans un groupe replié (0.51.1). On ne simule aucun geste : on fait en sorte qu'il ne les ait pas.
     ☑ touché alors que des cartes sont cachées : la page redemande d'abord ses cartes ; « Tout sélectionner » touché quand il en reste : retenu, avec un message. */
  const wvCache = () => document.querySelectorAll("[data-wcs-gf]").length;
  function wvGarde(ev) {
    const t = ev.target, b = t && t.closest && t.closest("button"); if (!b || b.closest(".wcx-in") || !document.documentElement.hasAttribute("data-wcs-wg") || !wvCache()) return;
    const sel = b.getAttribute("data-wcs-d") === "sel" && !/^Quitter/.test(b.textContent.trim()) && document.querySelector("[data-wcs-go]:not([data-wcs-gf])"), tout = /^Tout sélectionner/i.test(b.textContent.trim()) && b.closest('[data-wcs-el="selbar"]'); if (!sel && !tout) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); if (tout) return toast("Des groupes repliés sont encore chargés : quitte la sélection et relance-la pour ne prendre que les groupes ouverts"); try { sessionStorage.setItem("wcx:wvsel", "1"); } catch (_) {} wvRe();
  }
  document.addEventListener("click", wvGarde, true);
  try { if (sessionStorage.getItem("wcx:wvsel")) { sessionStorage.removeItem("wcx:wvsel"); setTimeout(() => toast("Groupes ouverts seulement : touche ☑ pour sélectionner"), 1200); } } catch (_) {}
  /* étoile touchée sur la carte du site : la copie suit */
  function wvStar(el, o, s) {
    const key = sKey(s.t, s.r, s.a, s.d); if (s.star != null && o.wk === key && o.ws != null && o.ws !== s.star) { const id = WVE && WVE.get(el), e = id && DB[id]; if (e && e.card.wikipedia_title === s.t && !!e.starred !== s.star) { e.starred = s.star; saveCards(); } } o.wk = key; o.ws = s.star;
  }
  function wvAct(a, el) {
    if (a === "wvset") { const id = el.dataset.id; wvGo(id === "tous" ? null : { id, d: null, g: null }); }
    if (a === "wvrev") { toast("Réglages enregistrés de la vue rétablis"); wvGo(Object.assign({}, UI.wv, { d: null })); }
    if (a === "wvg") wvGo(Object.assign({}, UI.wv, { g: el.dataset.k == null ? null : el.dataset.k }));
    if (a === "wvre") location.reload();
    if (a === "wval") alSet(false);
    if (a === "wvf") { const k = el.dataset.k, C = wvCalc(); if (!C) return; if (C.g != null) return wvGo(Object.assign({}, UI.wv, { g: null })); const F = new Set(UI.wv.f || []); F.has(k) ? F.delete(k) : F.add(k); UI.wv.f = [...F]; saveUI(); if (WVF && WVF.includes(k) && !F.has(k) && (C.pl.includes(k) || !wvSel().length)) wvRe(); else siteScan(); } // groupe replié au chargement : la page redemande ses cartes, celles des groupes ouverts seulement
    if (a === "wvpan") { if (wvLarge() && el) { const r = el.getBoundingClientRect(); topVar(document.documentElement, "--wcs-px", Math.max(12, Math.round(innerWidth - r.right)) + "px"); topVar(document.documentElement, "--wcs-py", Math.round(r.bottom + 8) + "px"); } dockOpen(false); wvOpen(() => { sheet = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvqo") { qClean(); if (QUEUE.length) wvOpen(() => { qMode = true; ficheId = QUEUE[0]; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvsale") wvOpen(() => { saleSheet = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); });
    if (a === "wvall") { const ids = wvVue().map(e => e.id); wvOpen(() => { SEL = new Set(ids); SELALL = true; actSheet = { mode: "" }; WBACK.re = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvq") { const n0 = QUEUE.length; for (const id of wvSel()) if (!QUEUE.includes(id)) QUEUE.push(id); saveQ(); toast(`₩ ${nCart(QUEUE.length - n0)} de plus dans la file de prix`); siteScan(true); }
  }
