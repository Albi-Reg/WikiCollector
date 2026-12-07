// ==UserScript==
// @name         WikiCollector — surcouche WikiMasters
// @namespace    https://albi-reg.github.io/WikiCollector/
// @version      0.2.0
// @description  Collection personnalisable, vues enregistrables, fiche carte tactile et prix moyens mémorisés pour WikiMasters. Ne joue jamais à ta place.
// @match        https://www.wiki-masters.com/*
// @match        https://wiki-masters.com/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// ==/UserScript==
(function () {
  "use strict";
  if (window.__wcx) return;
  window.__wcx = true;

  /* ---------- stockage local (sur cet appareil, dans ce navigateur) ---------- */
  const K = "wcx:";
  const load = (k, d) => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch (e) { console.warn("[WikiCollector] stockage plein ?", e); } };

  let DB = load("cards", {});            // user_card id -> entrée de collection (telle que WikiMasters la renvoie)
  let META = load("meta", { syncedAt: 0, total: null });
  let PRICES = load("prices", {});       // card id -> { RAR: {avg, n, week, at} }
  let VIEWS = load("views", [{ id: "tous", name: "Toutes", group: "none", sort: "recent", rar: [], tags: [], fav: false, priced: false, cols: 3, q: "", img: "all", fold: [] }]);
  let UI = load("ui", { view: "tous", open: false });
  const saveCards = () => store("cards", DB), saveMeta = () => store("meta", META), savePrices = () => store("prices", PRICES), saveViews = () => store("views", VIEWS), saveUI = () => store("ui", UI);

  /* ---------- lecture passive des réponses que le site charge déjà ---------- */
  const nativeFetch = window.fetch.bind(window);
  function absorbCollection(json, replaceAll) {
    const list = (json && json.collection) || [];
    if (replaceAll) DB = {};
    for (const e of list) if (e && e.id && e.card) DB[e.id] = Object.assign({}, e, { _seen: Date.now() });
    saveCards();
    return list.length;
  }
  function pickAvg(o) {
    if (!o || typeof o !== "object") return null;
    for (const k of ["avg", "average", "avg_price", "mean", "average_price", "avgPrice", "price", "value"]) if (typeof o[k] === "number") return o[k];
    for (const [k, v] of Object.entries(o)) if (typeof v === "number" && /avg|mean|moy/i.test(k)) return v;
    return null;
  }
  function absorbPrice(cardId, json) {
    const by = json && json.by_rarity; if (!by) return;
    const rec = PRICES[cardId] || {};
    for (const [rar, d] of Object.entries(by)) {
      const weeks = (d && d.weekly) || [];
      // dernière semaine avec un prix (le site affiche la moyenne de la dernière semaine avec des ventes)
      for (let i = weeks.length - 1; i >= 0; i--) {
        const w = weeks[i], a = pickAvg(w);
        if (a != null) { rec[rar] = { avg: Math.round(a), n: w.count ?? w.sales ?? w.n ?? null, week: w.start || null, at: Date.now(), raw: w }; break; }
      }
    }
    PRICES[cardId] = rec; savePrices();
  }
  /* identifiants de session : recopiés des requêtes que le site envoie lui-même à sa base Supabase */
  const SB_DEFAULT = "https://cyrxjeppjqsxxjayfrur.supabase.co";
  let AUTH = Object.assign({ base: SB_DEFAULT, apikey: null, token: null }, load("auth", {}));
  delete AUTH.token; // le jeton n'est gardé qu'en mémoire
  function hdr(h, k) { if (!h) return null; if (typeof h.get === "function") return h.get(k); const f = Object.keys(h).find(x => x.toLowerCase() === k); return f ? h[f] : null; }
  function captureAuth(url, input, init) {
    const m = url.match(/^(https:\/\/[^/]+)\/rest\/v1\//); if (!m) return;
    const h = (init && init.headers) || (input && input.headers);
    const key = hdr(h, "apikey"), au = hdr(h, "authorization");
    if (key) AUTH.apikey = key;
    if (au && /^Bearer /i.test(au) && au.slice(7) !== key) AUTH.token = au.slice(7);
    AUTH.base = m[1]; store("auth", { base: AUTH.base, apikey: AUTH.apikey });
  }
  function cookieToken() {
    try {
      const jar = {}; document.cookie.split(/;\s*/).forEach(c => { const i = c.indexOf("="); jar[c.slice(0, i)] = decodeURIComponent(c.slice(i + 1)); });
      const name = Object.keys(jar).find(k => /^sb-.*-auth-token(\.0)?$/.test(k)); if (!name) return null;
      const base = name.replace(/\.0$/, ""); let raw = jar[base] || "";
      if (!raw) for (let i = 0; jar[base + "." + i] != null; i++) raw += jar[base + "." + i];
      if (raw.startsWith("base64-")) raw = atob(raw.slice(7).replace(/-/g, "+").replace(/_/g, "/"));
      const j = JSON.parse(raw); return j.access_token || (Array.isArray(j) ? j[0] : null);
    } catch (e) { return null; }
  }
  async function rest(method, path, body, prefer) {
    const token = AUTH.token || cookieToken();
    if (!AUTH.apikey || !token) throw new Error("Connexion pas encore détectée : recharge la page WikiMasters puis réessaie.");
    const r = await nativeFetch(AUTH.base + "/rest/v1/" + path, { method, headers: { apikey: AUTH.apikey, Authorization: "Bearer " + token, "Content-Type": "application/json", Prefer: prefer || "return=minimal" }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { AUTH.token = null; throw new Error("Session à rafraîchir : recharge la page WikiMasters."); }
    if (!r.ok) throw new Error("WikiMasters a refusé (" + r.status + ").");
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  const uid = () => { const e = Object.values(DB).find(x => x.user_id); return e ? e.user_id : null; };
  let TAGS = load("tags", []); // toutes tes étiquettes, même celles posées sur aucune carte
  async function loadTags() {
    const u = uid(); if (!u) return;
    try { const t = await rest("GET", `tags?select=*&user_id=eq.${u}&order=name.asc`, null, "return=representation"); if (Array.isArray(t)) { TAGS = t; store("tags", TAGS); } } catch (e) {}
  }
  async function setTag(ucIds, tag, on) {
    if (on) await rest("POST", "user_card_tags?on_conflict=user_card_id,tag_id", ucIds.map(id => ({ user_card_id: id, tag_id: tag.id })), "resolution=ignore-duplicates,return=minimal");
    else for (const id of ucIds) await rest("DELETE", `user_card_tags?user_card_id=eq.${id}&tag_id=eq.${tag.id}`);
    for (const id of ucIds) { const e = DB[id]; if (!e) continue; e.tags = (e.tags || []).filter(t => t.id !== tag.id); if (on) e.tags.push(tag); }
    saveCards();
  }
  async function createTag(name) {
    const u = uid(); if (!u) throw new Error("Synchronise d'abord ta collection.");
    const cols = ["#38bdf8", "#4ade80", "#f4a4c0", "#c084fc", "#ffd977", "#fb923c", "#86efac", "#9ba50e"];
    const t = await rest("POST", "tags?select=*", { user_id: u, name: name.trim().slice(0, 48), color: cols[Math.floor(Math.random() * cols.length)] }, "return=representation");
    const tag = Array.isArray(t) ? t[0] : t; if (tag) { TAGS.push(tag); store("tags", TAGS); } return tag;
  }
  async function setStar(id, on) {
    await rest("PATCH", `user_cards?id=eq.${id}`, { starred: on });
    if (DB[id]) { DB[id].starred = on; saveCards(); }
  }

  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
    try { captureAuth(url, input, init); } catch (e) {}
    const p = nativeFetch(input, init);
    try {
      if (/\/api\/my-collection(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(j => { absorbCollection(j, false); if (UI.open) render(); }).catch(() => {});
      }
      const m = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/price-history/);
      if (m) p.then(r => r.clone().json()).then(j => { absorbPrice(m[1], j); if (UI.open) render(); }).catch(() => {});
    } catch (e) {}
    return p;
  };

  /* ---------- synchronisation : mêmes pages que le site, une à une, à ta demande ---------- */
  let syncing = null;
  async function sync() {
    if (syncing) return;
    syncing = { page: 0, n: 0 }; render();
    const fresh = {};
    try {
      for (let page = 0; page < 200; page++) {
        syncing.page = page + 1; render();
        const r = await nativeFetch(`/api/my-collection?page=${page}&stats=0&sort=recent`, { credentials: "same-origin" });
        if (r.status === 401) throw new Error("Session expirée : reconnecte-toi à WikiMasters.");
        if (!r.ok) throw new Error("WikiMasters a répondu " + r.status + ".");
        const j = await r.json(), list = j.collection || [];
        for (const e of list) if (e && e.id) fresh[e.id] = Object.assign({}, e, { _seen: Date.now() });
        syncing.n = Object.keys(fresh).length;
        if (list.length < 50) break;
        await new Promise(res => setTimeout(res, 900)); // rythme d'un humain qui fait défiler
      }
      DB = fresh; saveCards();
      META.syncedAt = Date.now(); META.total = Object.keys(DB).length; saveMeta();
      toast(`${META.total} cartes synchronisées`);
    } catch (e) { toast(e.message || "Synchronisation impossible."); }
    syncing = null; render();
  }
  async function refreshPrice(cardId) {
    try {
      const r = await nativeFetch(`/api/marketplace/cards/${cardId}/price-history`, { credentials: "same-origin" });
      if (!r.ok) throw 0;
      absorbPrice(cardId, await r.json());
      toast("Prix actualisé");
    } catch (e) { toast("Prix indisponible pour le moment."); }
    render();
  }

  /* ---------- données ---------- */
  const RAR = ["C", "PC", "R", "SR", "UR", "L"];
  const RN = { C: "Commune", PC: "Peu commune", R: "Rare", SR: "Super rare", UR: "Ultra rare", L: "Légendaire" };
  const SORTS = { recent: "Plus récentes", rarity: "Rareté", atk: "Attaque", def: "Défense", q: "Qualité", views: "Popularité", price: "Prix moyen", name: "Nom" };
  const GROUPS = { none: "Aucun", rarity: "Rareté", tag: "Tag", category: "Catégorie" };
  const rarOf = e => e.snapshot_rarity || e.card.rarity;
  const priceOf = e => { const p = PRICES[e.card.id]; return p && p[rarOf(e)] ? p[rarOf(e)] : null; };
  const all = () => Object.values(DB);
  const hasImg = e => !!(e.card.image_url && !e.card.hide_image);
  function allTags() {
    const m = new Map();
    for (const e of all()) for (const t of e.tags || []) { const x = m.get(t.id) || Object.assign({ n: 0 }, t); x.n++; m.set(t.id, x); }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }
  const cur = () => VIEWS.find(v => v.id === UI.view) || VIEWS[0];
  function listFor(v) {
    const q = (v.q || "").trim().toLowerCase();
    let L = all().filter(e =>
      (!v.rar.length || v.rar.includes(rarOf(e))) &&
      (!v.tags.length || (e.tags || []).some(t => v.tags.includes(t.id))) &&
      (!v.fav || e.starred) && (!v.priced || priceOf(e)) &&
      (!v.img || v.img === "all" || (v.img === "with") === hasImg(e)) &&
      (!q || (e.card.wikipedia_title + " " + (e.card.category || "")).toLowerCase().includes(q)));
    const by = {
      recent: (a, b) => (b.obtained_at || "").localeCompare(a.obtained_at || ""),
      rarity: (a, b) => RAR.indexOf(rarOf(b)) - RAR.indexOf(rarOf(a)) || b.card.atk - a.card.atk,
      atk: (a, b) => b.card.atk - a.card.atk, def: (a, b) => b.card.def - a.card.def,
      q: (a, b) => (b.card.q_score || 0) - (a.card.q_score || 0), views: (a, b) => (b.card.pageviews || 0) - (a.card.pageviews || 0),
      price: (a, b) => ((priceOf(b) || {}).avg ?? -1) - ((priceOf(a) || {}).avg ?? -1),
      name: (a, b) => a.card.wikipedia_title.localeCompare(b.card.wikipedia_title, "fr")
    };
    return L.sort(by[v.sort] || by.recent);
  }
  function groupsFor(v, L) {
    if (v.group === "none") return [[null, L]];
    const g = new Map(), push = (k, e) => { if (!g.has(k)) g.set(k, []); g.get(k).push(e); };
    for (const e of L) {
      if (v.group === "rarity") push(rarOf(e), e);
      else if (v.group === "tag") { const ts = e.tags || []; if (!ts.length) push("∅", e); else ts.forEach(t => push(t.name, e)); }
      else push(e.card.category || "Sans catégorie", e);
    }
    let keys = [...g.keys()];
    if (v.group === "rarity") keys.sort((a, b) => RAR.indexOf(b) - RAR.indexOf(a));
    else keys.sort((a, b) => (a === "∅") - (b === "∅") || g.get(b).length - g.get(a).length);
    return keys.map(k => [v.group === "rarity" ? RN[k] : k === "∅" ? "Sans tag" : k, g.get(k), k]);
  }

  /* ---------- rendu ---------- */
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = n => n == null ? "—" : Number(n).toLocaleString("fr-FR");
  const ago = t => { if (!t) return ""; const d = (Date.now() - t) / 864e5; return d < 1 ? "aujourd'hui" : d < 2 ? "hier" : `il y a ${Math.floor(d)} j`; };
  const prox = u => "/_next/image?url=" + encodeURIComponent(u) + "&w=384&q=75";
  function card(e, mini) {
    const c = e.card, r = rarOf(e), p = priceOf(e);
    return `<div class="cd r-${r}${mini ? " mini" : ""}"><div class="pp">
      <div class="top"><span class="rb">${r}</span>${e.starred ? '<span class="st" title="Favori">★</span>' : ""}${e.count > 1 ? `<span class="nb">×${e.count}</span>` : ""}</div>
      <div class="im">${hasImg(e) ? `<img loading="lazy" decoding="async" alt="" src="${esc(prox(c.image_url))}" data-raw="${esc(c.image_url)}">` : "W"}</div>
      <div class="nm">${esc(c.wikipedia_title)}</div>
      ${mini ? "" : `<div class="ca">${esc(c.category || "")}</div>`}
      ${(e.tags || []).length ? `<div class="tg">${e.tags.slice(0, mini ? 2 : 6).map(t => `<i style="--c:${esc(t.color)}">${esc(t.name)}</i>`).join("")}</div>` : ""}
      <div class="sb"><b title="Attaque"><u>⚔</u>${nf(c.atk)}</b><b title="Défense">${nf(c.def)}<u>⛉</u></b></div>
      ${p ? `<div class="pr">${nf(p.avg)} W</div>` : ""}
    </div><div class="sh"></div></div>`;
  }
  const $ = s => root.querySelector(s);
  let root, sheet = null, ficheId = null, toastT, tagSheet = null, SEL = null, busy = false;
  function tagSheetHTML() {
    const ids = ficheId ? [ficheId] : [...(SEL || [])];
    const used = new Map(); for (const e of all()) for (const t of e.tags || []) used.set(t.id, t);
    for (const t of TAGS) used.set(t.id, Object.assign({}, used.get(t.id), t));
    const list = [...used.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
    const has = t => ids.length && ids.every(id => (DB[id].tags || []).some(x => x.id === t.id));
    const f = (tagSheet.q || "").toLowerCase();
    return `<div class="scrim" data-a="tagx"></div><div class="sheet"><div class="grab"></div>
      <h4>${ficheId ? "Étiquettes de la carte" : `Étiqueter ${ids.length} carte${ids.length > 1 ? "s" : ""}`}</h4>
      <div class="tools" style="padding:0 0 8px"><input class="q tq" placeholder="Chercher ou créer une étiquette…" value="${esc(tagSheet.q || "")}" data-c="tq"></div>
      <div class="row">${list.filter(t => !f || t.name.toLowerCase().includes(f)).map(t => `<button class="chip tagc${has(t) ? " on" : ""}" style="--c:${esc(t.color)}" data-a="tagtoggle" data-id="${t.id}" ${busy ? "disabled" : ""}>${has(t) ? "✓ " : ""}${esc(t.name)}</button>`).join("")}
      ${f && !list.some(t => t.name.toLowerCase() === f) ? `<button class="chip add" data-a="tagnew">＋ Créer « ${esc(tagSheet.q)} »</button>` : ""}</div>
      ${!ficheId ? '<p class="sm">Depuis une sélection, toucher une étiquette l\'ajoute à toutes les cartes choisies (comme l\'étiquetage groupé de WikiMasters).</p>' : ""}
      <div class="row end"><button class="btn" data-a="tagx">Terminé</button></div></div>`;
  }
  function toast(m) { if (!root) return; const t = root.querySelector(".toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2200); }

  function render() {
    if (!root) return;
    root.classList.toggle("open", !!UI.open);
    if (!UI.open) return;
    const v = cur(), L = listFor(v), G = groupsFor(v, L), n = all().length;
    const scroller = root.querySelector(".body"), y = scroller ? scroller.scrollTop : 0;
    root.querySelector(".app").innerHTML = `
      <header class="hd"><button class="ic" data-a="close" aria-label="Revenir à WikiMasters">✕</button>
        <div class="tt"><b>Ma collection</b><small>${n ? `${L.length} / ${n} cartes` : "pas encore synchronisée"}${META.syncedAt ? " · synchro " + ago(META.syncedAt) : ""}</small></div>
        <button class="ic${syncing ? " spin" : ""}" data-a="sync" aria-label="Synchroniser">${syncing ? "↻" : "⟳"}</button></header>
      ${syncing ? `<div class="bar">Synchronisation… page ${syncing.page} · ${syncing.n} cartes</div>` : ""}
      <div class="tools"><input class="q" type="search" placeholder="Chercher un titre, une catégorie…" value="${esc(v.q)}" data-c="q">
        <button class="ic${SEL ? " on" : ""}" data-a="selmode" aria-label="Sélectionner plusieurs cartes">☑</button><button class="ic" data-a="sheet" aria-label="Affichage, tri et filtres">☰</button></div>
      <div class="views">${VIEWS.map(x => `<button class="chip${x.id === v.id ? " on" : ""}" data-a="view" data-id="${x.id}">${esc(x.name)}</button>`).join("")}<button class="chip add" data-a="saveview">＋ Enregistrer la vue</button></div>
      <div class="body">${!n ? `<div class="empty"><p>Ta collection n'est pas encore chargée ici.</p><button class="btn" data-a="sync">Synchroniser maintenant</button><p class="sm">La synchro lit tes pages de collection une par une, comme si tu les faisais défiler.</p></div>` :
        G.map(([t, arr, k]) => { const f = t && (v.fold || []).includes(k); return `${t ? `<button class="gh${f ? " f" : ""}" data-a="fold" data-k="${esc(k)}"><span>▾</span>${esc(t)} <small>${arr.length}</small></button>` : ""}${f ? "" : `<div class="grid c${v.cols}">${arr.map(e => `<button class="tile${SEL && SEL.has(e.id) ? " sel" : ""}" data-a="${SEL ? "pick" : "fiche"}" data-id="${e.id}">${card(e, v.cols > 1)}</button>`).join("")}</div>`}`; }).join("")}
      </div>${SEL ? `<div class="selbar"><button class="btn ghost" data-a="selmode">Annuler</button><button class="btn" data-a="tagsheet" ${SEL.size ? "" : "disabled"}>Étiqueter ${SEL.size || ""}</button></div>` : ""}${sheet ? sheetHTML(v) : ""}${ficheId ? ficheHTML() : ""}${tagSheet ? tagSheetHTML() : ""}`;
    const sc = root.querySelector(".body"); if (sc) sc.scrollTop = y;
  }
  function sheetHTML(v) {
    const tags = allTags();
    const chip = (k, val, label, on) => `<button class="chip${on ? " on" : ""}" data-a="set" data-k="${k}" data-v="${esc(val)}">${label}</button>`;
    return `<div class="scrim" data-a="sheetx"></div><div class="sheet"><div class="grab"></div>
      <h4>Regrouper</h4><div class="row">${Object.entries(GROUPS).map(([k, l]) => chip("group", k, l, v.group === k)).join("")}</div>
      <h4>Trier par</h4><div class="row">${Object.entries(SORTS).map(([k, l]) => chip("sort", k, l, v.sort === k)).join("")}</div>
      <h4>Densité</h4><div class="row">${[1, 2, 3, 4].map(c => chip("cols", c, c + " par ligne", v.cols === c)).join("")}</div>
      <h4>Rareté</h4><div class="row">${RAR.map(r => chip("rar", r, RN[r], v.rar.includes(r))).join("")}</div>
      <h4>Tags</h4><div class="row tags">${tags.map(t => `<button class="chip tagc${v.tags.includes(t.id) ? " on" : ""}" style="--c:${esc(t.color)}" data-a="set" data-k="tags" data-v="${t.id}">${esc(t.name)} <small>${t.n}</small></button>`).join("") || '<span class="sm">Aucun tag pour l\'instant.</span>'}</div>
      <h4>Image</h4><div class="row">${chip("img", "all", "Toutes", !v.img || v.img === "all")}${chip("img", "with", "Avec image", v.img === "with")}${chip("img", "without", "Sans image", v.img === "without")}</div>
      <h4>Autres filtres</h4><div class="row">${chip("fav", "1", "★ Favoris", v.fav)}${chip("priced", "1", "Avec prix connu", v.priced)}</div>
      <div class="row end">${v.id !== "tous" ? `<button class="btn ghost" data-a="delview">Supprimer « ${esc(v.name)} »</button>` : ""}<button class="btn" data-a="sheetx">OK</button></div></div>`;
  }
  function ficheHTML() {
    const e = DB[ficheId]; if (!e) return "";
    const c = e.card, p = PRICES[c.id] || {}, r = rarOf(e);
    const L = listFor(cur()), i = L.findIndex(x => x.id === ficheId);
    const rows = Object.entries(p).sort((a, b) => RAR.indexOf(b[0]) - RAR.indexOf(a[0]));
    return `<div class="fiche" data-swipe="1">
      <div class="fmain"><div class="fcard">${card(e, false)}</div>
        <div class="fcol">
          <a class="ib" href="${esc(c.wikipedia_url)}" target="_blank" rel="noopener" title="Lire sur Wikipédia">W</a>
          <button class="ib" data-a="price" data-id="${c.id}" title="Actualiser le prix moyen">₩</button>
          <button class="ib star${e.starred ? " on" : ""}" data-a="star" title="${e.starred ? "Retirer des favoris (déverrouille la carte)" : "Ajouter aux favoris (verrouille la carte)"}">★</button>
          <button class="ib" data-a="tagsheet" title="Étiquettes">#</button>
          <div class="ftags">${(e.tags || []).map(t => `<i style="--c:${esc(t.color)}" title="${esc(t.name)}">${esc(t.name)}</i>`).join("")}</div>
        </div></div>
      <div class="finfo">
        <div class="pz"><span>Prix moy. ${r}</span><b>${p[r] ? nf(p[r].avg) + " W" : "—"}</b><small>${p[r] ? ago(p[r].at) : "touche ₩"}</small></div>
        <div><span>Qualité</span><b>${c.q_score ?? "—"}</b></div><div><span>Vues/mois</span><b>${nf(c.pageviews)}</b></div>
        <div><span>Exempl.</span><b>${e.count || 1}</b></div><div><span>Obtenue</span><b>${e.obtained_at ? new Date(e.obtained_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—"}</b></div>
        ${rows.filter(([k]) => k !== r).map(([k, x]) => `<div><span>Prix ${k}</span><b>${nf(x.avg)}</b></div>`).join("")}
      </div>
      <nav class="fbar"><button data-a="nav" data-d="-1" ${i <= 0 ? "disabled" : ""} aria-label="Carte précédente">‹</button>
        <button class="back" data-a="fichex">Retour <small>${i + 1}/${L.length}</small></button>
        <button data-a="nav" data-d="1" ${i >= L.length - 1 ? "disabled" : ""} aria-label="Carte suivante">›</button></nav></div>`;
  }

  /* ---------- interactions ---------- */
  function act(a, el) {
    const v = cur();
    switch (a) {
      case "open": UI.open = true; saveUI(); if (!all().length) setTimeout(sync, 300); break;
      case "close": UI.open = false; ficheId = null; sheet = null; saveUI(); break;
      case "sync": sync(); return;
      case "sheet": sheet = true; break;
      case "sheetx": sheet = null; break;
      case "view": UI.view = el.dataset.id; saveUI(); break;
      case "saveview": {
        const name = prompt("Nom de la vue :", v.id === "tous" ? "Ma vue" : v.name); if (!name) return;
        const nv = Object.assign({}, v, { id: "v" + Date.now().toString(36), name });
        VIEWS.push(nv); UI.view = nv.id; saveViews(); saveUI(); break;
      }
      case "delview": if (!confirm(`Supprimer la vue « ${v.name} » ?`)) return; VIEWS = VIEWS.filter(x => x !== v); UI.view = "tous"; sheet = null; saveViews(); saveUI(); break;
      case "set": {
        const k = el.dataset.k, val = el.dataset.v;
        if (k === "rar" || k === "tags") { const s = new Set(v[k]); s.has(val) ? s.delete(val) : s.add(val); v[k] = [...s]; }
        else if (k === "fav" || k === "priced") v[k] = !v[k];
        else if (k === "cols") v.cols = +val; else v[k] = val;
        saveViews(); break;
      }
      case "fiche": ficheId = el.dataset.id; break;
      case "fichex": ficheId = null; break;
      case "nav": { const L = listFor(v), i = L.findIndex(x => x.id === ficheId), j = i + +el.dataset.d; if (L[j]) ficheId = L[j].id; break; }
      case "price": refreshPrice(el.dataset.id); return;
      case "fold": { const k = el.dataset.k, s2 = new Set(v.fold || []); s2.has(k) ? s2.delete(k) : s2.add(k); v.fold = [...s2]; saveViews(); break; }
      case "selmode": SEL = SEL ? null : new Set(); break;
      case "pick": { const id = el.dataset.id; SEL.has(id) ? SEL.delete(id) : SEL.add(id); break; }
      case "tagsheet": tagSheet = { q: "" }; loadTags().then(() => { if (tagSheet) render(); }); break;
      case "tagx": tagSheet = null; if (!ficheId && SEL) { SEL = null; } break;
      case "star": { const e = DB[ficheId]; if (!e || busy) return; busy = true; setStar(e.id, !e.starred).then(() => toast(e.starred ? "Ajoutée aux favoris (verrouillée)" : "Retirée des favoris")).catch(err => toast(err.message)).finally(() => { busy = false; render(); }); return; }
      case "tagtoggle": {
        if (busy) return; const ids = ficheId ? [ficheId] : [...SEL];
        const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(e => e.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        const on = ficheId ? !(DB[ficheId].tags || []).some(t => t.id === tag.id) : true;
        busy = true; render();
        setTag(ids, { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, on).then(() => toast(on ? `« ${tag.name} » ajoutée` : `« ${tag.name} » retirée`)).catch(err => toast(err.message)).finally(() => { busy = false; render(); });
        return;
      }
      case "tagnew": {
        if (busy) return; const name = (tagSheet.q || "").trim(); if (!name) return; const ids = ficheId ? [ficheId] : [...SEL];
        busy = true; render();
        createTag(name).then(t => t && setTag(ids, t, true)).then(() => { tagSheet.q = ""; toast(`« ${name} » créée`); }).catch(err => toast(err.message)).finally(() => { busy = false; render(); });
        return;
      }
    }
    render();
  }

  /* ---------- styles ---------- */
  const CSS = `
  #wcx{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:14px/1.35 Inter,system-ui,-apple-system,sans-serif;color:#F2EFE8;-webkit-text-size-adjust:100%}
  #wcx *{box-sizing:border-box}
  #wcx .fab{pointer-events:auto;position:fixed;right:14px;bottom:calc(84px + env(safe-area-inset-bottom));border:0;border-radius:99px;background:#111316;color:#F5B544;font:700 13px Inter,system-ui,sans-serif;padding:10px 14px;box-shadow:0 6px 20px rgba(0,0,0,.45),inset 0 0 0 1px #F5B54455}
  #wcx.open .fab{display:none}
  #wcx .app{display:none;pointer-events:auto;position:absolute;inset:0;background:#111316;flex-direction:column}
  #wcx.open .app{display:flex}
  #wcx button{font:inherit;color:inherit;cursor:pointer}
  #wcx .hd{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 12px 8px}
  #wcx .tt{flex:1;min-width:0}#wcx .tt b{display:block;font:700 18px 'Space Grotesk',Inter,sans-serif}#wcx .tt small{color:#8E8A82;font-size:12px}
  #wcx .ic{width:40px;height:40px;border-radius:12px;border:0;background:#1C1F24;font-size:18px;display:grid;place-items:center;flex:none}
  #wcx .ic.on{background:#F5B544;color:#111316}#wcx .ic.spin{animation:wcxspin 1s linear infinite}@keyframes wcxspin{to{transform:rotate(360deg)}}
  #wcx .bar{margin:0 12px 6px;padding:7px 10px;border-radius:10px;background:#1C1F24;color:#F5B544;font-size:12px}
  #wcx .tools{display:flex;gap:8px;padding:0 12px 8px}
  #wcx .q{flex:1;min-width:0;height:40px;border-radius:12px;border:1px solid #2E333A;background:#1C1F24;color:#F2EFE8;padding:0 12px;font:15px Inter,system-ui,sans-serif}
  #wcx .views{display:flex;gap:6px;overflow-x:auto;padding:0 12px 8px;scrollbar-width:none;flex:none}#wcx .views::-webkit-scrollbar{display:none}
  #wcx .chip{flex:none;border:1px solid #2E333A;background:#1C1F24;border-radius:99px;padding:7px 12px;font-size:13px;font-weight:600;white-space:nowrap}
  #wcx .chip.on{background:#F2EFE8;color:#111316;border-color:#F2EFE8}#wcx .chip.add{color:#F5B544;border-style:dashed}
  #wcx .chip.tagc{border-color:var(--c)}#wcx .chip.tagc.on{background:var(--c);color:#111316}
  #wcx .body{flex:1;min-height:0;overflow-y:auto;padding:4px 12px calc(20px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}
  #wcx .gh{display:flex;align-items:center;gap:6px;width:100%;border:0;background:none;padding:12px 2px 8px;font:600 13px Inter,sans-serif;color:#B9B4AA;text-transform:uppercase;letter-spacing:.05em;text-align:left}#wcx .gh small{color:#6E6A63}#wcx .gh span{display:inline-block;transition:transform .15s}#wcx .gh.f span{transform:rotate(-90deg)}
  #wcx .tile.sel .cd{outline:3px solid #F5B544;outline-offset:2px}#wcx .tile.sel::after{content:"✓";position:absolute;top:6px;right:6px;width:24px;height:24px;border-radius:50%;background:#F5B544;color:#111316;font-weight:800;display:grid;place-items:center}#wcx .tile{position:relative}
  #wcx .selbar{position:absolute;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));display:flex;gap:8px;padding:8px;border-radius:16px;background:#1C1F24;box-shadow:0 8px 24px rgba(0,0,0,.5)}#wcx .selbar .btn{flex:1}
  #wcx .grid{display:grid;gap:10px}#wcx .grid.c1{grid-template-columns:minmax(0,1fr)}#wcx .grid.c2{grid-template-columns:repeat(2,minmax(0,1fr))}#wcx .grid.c3{grid-template-columns:repeat(3,minmax(0,1fr))}#wcx .grid.c4{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
  #wcx .grid.c1 .tile{max-width:340px;margin:0 auto;width:100%}
  #wcx .tile{border:0;background:none;padding:0;display:block;container-type:inline-size;content-visibility:auto;contain-intrinsic-size:auto 200px;text-align:left}
  #wcx .empty{text-align:center;padding:40px 20px;color:#B9B4AA}#wcx .sm{font-size:12px;color:#8E8A82}
  #wcx .btn{border:0;border-radius:12px;background:#F5B544;color:#111316;font-weight:700;padding:11px 16px}#wcx .btn.ghost{background:#22262C;color:#F2EFE8}
  /* carte */
  #wcx .cd{--s:calc(100cqw / 15);font-size:var(--s);position:relative;aspect-ratio:5/7;border-radius:.9em;padding:.42em;background:var(--frame);box-shadow:0 .5em 1.2em rgba(0,0,0,.4);overflow:hidden}
  #wcx .pp{position:absolute;inset:.42em;border-radius:.55em;background:#FBFAF7;color:#1B1A17;display:flex;flex-direction:column;gap:.35em;padding:.6em;overflow:hidden}
  #wcx .top{display:flex;align-items:center;gap:.4em;font-size:.62em;font-weight:700}
  #wcx .rb{padding:.15em .55em;border-radius:99px;background:#1B1A17;color:#FBFAF7;letter-spacing:.05em}
  #wcx .st{color:#C9921E;font-size:1.3em;line-height:1}#wcx .nb{margin-left:auto;color:#6E6A63}
  #wcx .im{flex:none;aspect-ratio:4/3;border-radius:.4em;background:#E7E3DA;display:grid;place-items:center;font:700 3em Georgia,serif;color:#CFC9BD;overflow:hidden;position:relative}#wcx .im img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  #wcx .nm{flex:none;font:700 1.15em/1.08 'Space Grotesk',Inter,sans-serif;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #wcx .ca{font-size:.62em;color:#6E6A63;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #wcx .tg{display:flex;flex-wrap:wrap;gap:.25em;font-size:.55em}#wcx .tg i,#wcx .ftags i{font-style:normal;font-weight:600;padding:.15em .6em;border-radius:99px;background:color-mix(in srgb,var(--c) 30%,transparent);border:1px solid color-mix(in srgb,var(--c) 60%,transparent);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
  #wcx .sb{margin-top:auto;display:flex;justify-content:space-between;gap:.3em}#wcx .sb b{flex:1;font:700 1em 'IBM Plex Mono',ui-monospace,monospace;background:rgba(27,26,23,.07);border-radius:.35em;padding:.25em .4em}#wcx .sb b:last-child{text-align:right}#wcx .sb u{text-decoration:none;font-size:.7em;opacity:.55;margin:0 .25em}#wcx .cd.mini .sb u{display:none}
  #wcx .pr{position:absolute;right:.5em;top:.5em;font:700 .6em Inter,sans-serif;background:#111316;color:#F5B544;padding:.2em .6em;border-radius:99px}
  #wcx .cd.mini .pp{padding:.55em;gap:.3em}#wcx .cd.mini .nm{font-size:1.5em}#wcx .cd.mini .top{font-size:.9em}#wcx .cd.mini .tg{font-size:.85em}#wcx .cd.mini .sb{font-size:1.3em}#wcx .cd.mini .pr{font-size:.9em;top:auto;bottom:2.4em}
  #wcx .sh{position:absolute;inset:0;pointer-events:none;border-radius:inherit}
  #wcx .r-C{--frame:linear-gradient(160deg,#EFECE6,#DCD8D0 55%,#B9B4AA)}
  #wcx .r-PC{--frame:linear-gradient(115deg,#6E3415,#D98C5C 25%,#FFD2B0 50%,#D98C5C 75%,#6E3415)}
  #wcx .r-R{--frame:linear-gradient(115deg,#6E757F,#B8BEC6 25%,#FFFFFF 50%,#B8BEC6 75%,#6E757F)}
  #wcx .r-SR{--frame:linear-gradient(115deg,#7A5210,#E9C46A 25%,#FFF4C8 50%,#E9C46A 75%,#7A5210)}
  #wcx .r-UR{--frame:linear-gradient(115deg,#FF7EB6,#FFD36E,#8CF0B4,#7CC8FF,#C59BFF,#FF7EB6);background-size:300% 100%;animation:wcxfr 6s linear infinite alternate}
  #wcx .r-L{--frame:linear-gradient(135deg,#0B0B12,#2A2340 40%,#E9C46A 50%,#2A2340 60%,#0B0B12);background-size:300% 100%;animation:wcxfr 5s ease-in-out infinite alternate;box-shadow:0 0 1.4em rgba(233,196,106,.45),0 .5em 1.2em rgba(0,0,0,.4)}
  #wcx .r-L .pp{background:#14121C;color:#F3EBD2}#wcx .r-L .ca,#wcx .r-L .nb{color:#B9AE8C}#wcx .r-L .sb b{background:rgba(233,196,106,.12)}#wcx .r-L .rb{background:#E9C46A;color:#14121C}#wcx .r-L .im{background-color:#221E2E;color:#4A4260}
  #wcx .r-UR .sh{background:linear-gradient(125deg,rgba(255,120,200,.22),rgba(120,210,255,.22),rgba(170,255,150,.22),rgba(255,230,140,.22));mix-blend-mode:overlay}
  @keyframes wcxfr{from{background-position:0 0}to{background-position:100% 0}}
  /* panneau affichage */
  #wcx .scrim{position:absolute;inset:0;background:rgba(0,0,0,.5)}
  #wcx .sheet{position:absolute;left:0;right:0;bottom:0;max-height:82%;overflow-y:auto;background:#16191D;border-radius:18px 18px 0 0;padding:8px 14px calc(16px + env(safe-area-inset-bottom))}
  #wcx .grab{width:40px;height:4px;border-radius:9px;background:#3A3F46;margin:4px auto 6px}
  #wcx .sheet h4{margin:12px 0 6px;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:#8E8A82}
  #wcx .row{display:flex;flex-wrap:wrap;gap:6px}#wcx .row.end{justify-content:flex-end;margin-top:16px}#wcx .row.tags{max-height:160px;overflow-y:auto}
  /* fiche */
  #wcx .fiche{position:absolute;inset:0;background:#111316;display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 12px 0}
  #wcx .fmain{display:flex;gap:10px;flex:none}
  #wcx .fcard{flex:1;min-width:0;container-type:inline-size;perspective:900px;max-width:calc((100dvh - 260px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 1.4);margin:0 auto}
  #wcx .fcol{flex:none;width:48px;display:flex;flex-direction:column;gap:8px;align-items:center}
  #wcx .ib{width:44px;height:44px;border-radius:14px;border:0;background:#1C1F24;display:grid;place-items:center;font:700 18px Georgia,serif;color:#F2EFE8;text-decoration:none}
  #wcx .ib.ro{color:#4A4E55}#wcx .ib.ro.on{color:#F5B544}
  #wcx .ftags{flex:1;min-height:0;max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;font-size:10px;width:48px}#wcx .ftags i{color:#F2EFE8;text-align:center}
  #wcx .finfo{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:10px 0 6px;align-content:start}
  #wcx .finfo div{background:#1C1F24;border-radius:10px;padding:6px 8px;display:flex;flex-direction:column;min-width:0}#wcx .finfo .pz{grid-row:span 2;justify-content:center}#wcx .finfo span{font-size:10px;color:#8E8A82;white-space:nowrap}#wcx .finfo b{font:700 13px 'IBM Plex Mono',ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#wcx .finfo .pz b{font-size:16px;color:#F5B544}#wcx .finfo small{font-size:10px;color:#6E6A63}
  #wcx .ib.star{color:#4A4E55}#wcx .ib.star.on{color:#F5B544}
  #wcx .fbar{flex:none;display:flex;gap:8px;padding:8px 0 calc(10px + env(safe-area-inset-bottom))}
  #wcx .fbar button{height:48px;border:0;border-radius:14px;background:#1C1F24;font-size:22px;width:56px}#wcx .fbar .back{flex:1;font-size:15px;font-weight:700}#wcx .fbar small{color:#8E8A82;font-weight:500;margin-left:6px}#wcx .fbar button:disabled{opacity:.3}
  #wcx .toast{position:absolute;left:50%;bottom:calc(90px + env(safe-area-inset-bottom));transform:translateX(-50%) translateY(20px);opacity:0;transition:.25s;background:#F2EFE8;color:#111316;font-weight:600;padding:9px 14px;border-radius:99px;pointer-events:none;white-space:nowrap}#wcx .toast.on{opacity:1;transform:translateX(-50%)}
  `;

  /* ---------- montage ---------- */
  function mount() {
    if (document.getElementById("wcx")) return;
    const st = document.createElement("style"); st.id = "wcx-css"; st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement("div"); root.id = "wcx";
    root.innerHTML = `<button class="fab" data-a="open">◈ Ma collection</button><div class="app"></div><div class="toast"></div>`;
    document.body.appendChild(root);
    root.addEventListener("error", ev => { const im = ev.target; if (im.tagName !== "IMG" || !im.dataset.raw) return; if (!im.dataset.tried) { im.dataset.tried = "1"; im.src = im.dataset.raw; } else im.remove(); }, true);
    root.addEventListener("click", ev => { const el = ev.target.closest("[data-a]"); if (!el || !root.contains(el)) return; if (el.tagName === "A") return; ev.preventDefault(); act(el.dataset.a, el); });
    let qT;
    root.addEventListener("input", ev => { if (ev.target.dataset.c === "tq") { tagSheet.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = root.querySelector(".tq"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; } if (ev.target.dataset.c === "q") { const v = cur(); v.q = ev.target.value; clearTimeout(qT); qT = setTimeout(() => { saveViews(); const pos = ev.target.selectionStart; render(); const q = root.querySelector(".q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); } });
    // balayage gauche/droite dans la fiche
    let sx = null, sy = null;
    root.addEventListener("touchstart", ev => { if (!ev.target.closest(".fiche")) return; sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }, { passive: true });
    root.addEventListener("touchend", ev => { if (sx == null) return; const dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) act("nav", { dataset: { d: dx < 0 ? 1 : -1 } }); }, { passive: true });
    // inclinaison de la carte au doigt
    root.addEventListener("pointermove", ev => { const c = ev.target.closest(".fcard .cd"); if (!c || ev.pointerType === "mouse" && !ev.buttons) return; const b = c.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width - .5, y = (ev.clientY - b.top) / b.height - .5; c.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 20}deg)`; });
    root.addEventListener("pointerleave", ev => { const c = root.querySelector(".fcard .cd"); if (c) c.style.transform = ""; }, true);
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  // le site est une application d'une seule page : si son code retire notre bloc, on le remet
  setInterval(() => { if (document.body && !document.getElementById("wcx")) { root = null; mount(); } }, 2000);
})();
