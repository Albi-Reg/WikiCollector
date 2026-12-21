  /* ---------- marché : notifications, dernières ventes, origine des cartes (0.26) ----------
     Tout est capté au passage dans les réponses que le site charge déjà : aucune requête en plus. */
  let MKT = load("mkt", {}), SALES = load("sales", {}), PACKO = load("packo", {});
  function absorbNotifs(j) {
    const list = Array.isArray(j) ? j : (j && (j.notifications || j.items || j.data || j.results)) || [];
    if (!Array.isArray(list) || !list.length) return;
    let ch = false;
    for (const n of list) {
      if (!n || typeof n !== "object") continue;
      const t = String(n.type || n.kind || n.event || ""); if (!/marketplace|trade|auction/.test(t)) continue;
      const d = Object.assign({}, n.data || {}, n.payload || {}, n.metadata || {}, n.meta || {});
      const at = Date.parse(n.created_at || n.createdAt || d.created_at || "") || 0, key = String(n.id || t + "|" + at);
      if (MKT[key]) continue;
      const msg = String(n.message || n.body || n.text || d.message || "");
      let price = d.final_price ?? d.price ?? d.amount ?? n.final_price ?? null;
      if (price == null) { const m = msg.match(/(\d[\d\s\u202f\u00a0]*)\s*wikibidou/i); if (m) price = +m[1].replace(/\D/g, ""); }
      MKT[key] = { t, cid: d.card_id || n.card_id || d.user_card_id || null, price: price == null ? null : +price, at, ti: d.card_title || d.title || null };
      ch = true;
      if (/auction_unsold/.test(t)) { const cid = MKT[key].cid; let u = false; for (const id of Object.keys(LOCKED)) { const e = DB[id]; if (id === cid || e && e.card.id === cid) { delete LOCKED[id]; u = true; } } if (u) store("locked", LOCKED); } // carte rendue : plus en vente
    }
    if (!ch) return;
    const ks = Object.keys(MKT).sort((a, b) => MKT[b].at - MKT[a].at); for (const k of ks.slice(400)) delete MKT[k]; // les 400 plus récentes
    store("mkt", MKT); if (UI.open) render();
  }
  function absorbSales(cardId, rar, j) {
    const list = Array.isArray(j) ? j : (j && (j.sales || j.items || j.data)) || []; if (!Array.isArray(list)) return;
    const rec = SALES[cardId] || {}, r = rar || (list[0] && list[0].rarity) || "?";
    rec[r] = list.slice(0, 5).map(x => ({ p: +(x.final_price ?? x.price ?? x.amount ?? 0), at: Date.parse(x.settled_at || x.created_at || "") || 0 }));
    rec._at = Date.now(); SALES[cardId] = rec;
    const ks = Object.keys(SALES); if (ks.length > 800) { ks.sort((a, b) => SALES[a]._at - SALES[b]._at); for (const k of ks.slice(0, ks.length - 800)) delete SALES[k]; }
    store("sales", SALES);
  }
  /* d'où vient un exemplaire : paquet (vu à l'ouverture), enchère remportée ou échange (notification à quelques minutes de l'obtention) */
  function originOf(e) {
    if (PACKO[e.id]) return { k: "pack", l: "Booster" };
    const t0 = Date.parse(e.obtained_at) || 0; if (!t0) return null;
    let best = null;
    for (const x of Object.values(MKT)) {
      if (!/auction_won|trade_(accept|complet|done)/.test(x.t) || !(x.cid === e.card.id || x.cid === e.id)) continue;
      const dt = Math.abs(x.at - t0); if (dt < 30 * 60e3 && (!best || dt < best.dt)) best = { dt, x };
    }
    if (!best) return null;
    return /auction_won/.test(best.x.t) ? { k: "auc", l: "Enchère" + (best.x.price != null ? " · " + nf(best.x.price) + " W" : ""), p: best.x.price } : { k: "trade", l: "Échange" };
  }
  const salesOf = (cid, r) => (SALES[cid] && SALES[cid][r]) || null;
  const salesHTML = S => S && S.length ? S.map(x => `<i>${nf(x.p)} W<small>${x.at ? dshort(x.at) : ""}</small></i>`).join("") : "";

  /* barre en lecture seule posée sur la fenêtre de vente du site : le site lit le prix, ses ventes et tes enchères en ouvrant sa fenêtre */
  let SBX = null, sbxT = 0;
  const SBX_ON = false; // barre de vente en pause (20/12/2026) : redite avec la fenêtre de vente de WikiMasters
  function sbxOpen(cid, rar) { if (!SBX_ON || UI.off || UI.open || !all().some(e => e.card.id === cid)) return; /* seulement pour tes propres cartes */ SBX = { cid, rar: rar || (SBX && SBX.cid === cid ? SBX.rar : null), t: Date.now(), dlg: false }; sbxRender(); clearInterval(sbxT); sbxT = setInterval(sbxWatch, 800); }
  function sbxClose() { SBX = null; clearInterval(sbxT); sbxRender(); }
  function sbxWatch() {
    if (!SBX) return clearInterval(sbxT);
    const dlg = !!document.querySelector('[role="dialog"],[aria-modal="true"],dialog[open]');
    if (dlg) SBX.dlg = true; else if (SBX.dlg || Date.now() - SBX.t > 120e3) sbxClose(); // fenêtre refermée (ou 2 min sans fenêtre repérée)
  }
  function sbxHTML() {
    const cps = all().filter(e => e.card.id === SBX.cid), r = SBX.rar || (cps[0] && rarOf(cps[0])), c = cps[0] && cps[0].card;
    const p = (PRICES[SBX.cid] || {})[r], H = p && p.hist && p.hist.some(x => x != null) ? p.hist : null, HV = H ? H.filter(x => x != null) : [];
    const same = cps.filter(e => rarOf(e) === r), D2 = dupInfo(), S = salesOf(SBX.cid, r);
    const ex = same.length ? same.map(e => `${D2.keep.has(e.id) ? "Gardé" : D2.extra.has(e.id) ? "En trop" : "Seul"}${e.starred ? " ★" : ""}${isLocked(e.id) ? " 🔒" : ""}`).join(" · ") : "—";
    const fav = same.length && same.every(e => e.starred);
    return `<div class="sbh"><b>${c ? esc(c.wikipedia_title) : "Carte"}</b>${r ? `<em class="rl r-${r}">${r}</em>` : ""}<button class="sbxx" data-a="sbxclose" aria-label="Masquer">✕</button></div>
      <div class="sbg"><div class="sbp">${H ? sparkSVG(H) : ""}<span><small>Prix moyen</small><b>${p ? nf(p.avg) + " W" : "—"}</b></span>${H ? `<span><small>Min · Max</small><b>${nf(Math.min(...HV))} · ${nf(Math.max(...HV))}</b></span>` : ""}</div>
      ${S && S.length ? `<div class="sbs"><small>Dernières ventes</small><div>${salesHTML(S)}</div></div>` : ""}
      <div class="sbm"><span><small>Exemplaires</small><b>${ex}</b></span>${ACC && ACC.auc ? `<span><small>Enchères</small><b>${ACC.auc.n} / ${ACC.auc.max}</b></span>` : ""}</div></div>
      ${fav ? `<div class="sbw">★ En favori = verrouillée : retire le favori avant de vendre.</div>` : ""}`;
  }
  function sbxRender() {
    if (!root) return; let b = root.querySelector(".sbx");
    if (!SBX || UI.off || UI.open) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.className = "sbx"; root.appendChild(b); }
    b.innerHTML = sbxHTML();
  }

  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
    try { captureAuth(url, input, init); } catch (e) {}
    const p = nativeFetch(input, init);
    netRecord(url, input, init, p);
    try {
      if (/\/rpc\/(get_my_profile|sync_profile_packs)/.test(url)) p.then(r => r.clone().json()).then(absorbProfile).catch(() => {});
      if (/\/api\/profile\/[^/?]+/.test(url)) p.then(r => r.clone().json()).then(j => { const t = j && j.isOwn && j.identity && j.identity.title; if (t && ACC) { ACC.title = { t: t.title, ic: t.icon || "" }; store("acct", ACC); } }).catch(() => {}); // titre affiché sur le profil (capté quand le site ouvre ta page profil)
      if (/\/api\/marketplace\/mine(\?|$)/.test(url)) p.then(r => r.clone().json()).then(j => { if (j && j.maxConcurrentAuctions != null) { ACC = ACC || {}; ACC.auc = { n: j.sellingCount || 0, max: j.maxConcurrentAuctions, at: Date.now() }; store("acct", ACC); if (SBX) sbxRender(); } }).catch(() => {});
      if (/\/api\/notifications(\?|$)/.test(url)) p.then(r => r.clone().json()).then(absorbNotifs).catch(() => {});
      { const ms = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/sales(?:\?.*rarity=([A-Z]+))?/); if (ms) p.then(r => r.clone().json()).then(j => { absorbSales(ms[1], ms[2], j); sbxOpen(ms[1], ms[2]); if (UI.open) render(); }).catch(() => {}); }
      if (/\/api\/marketplace(\?|$)/.test(url) && String((init && init.method) || (input && input.method) || "GET").toUpperCase() === "POST") { // mise aux enchères faite sur le site : exemplaire verrouillé tout de suite
        let cid = null; try { cid = JSON.parse(init && init.body || "{}").card_id; } catch (e) {}
        p.then(r => { if (r.ok && cid) { LOCKED[cid] = Date.now(); store("locked", LOCKED); if (ACC && ACC.auc) { ACC.auc.n++; store("acct", ACC); } toast("🔒 Mise en vente notée dans WikiUI"); if (SBX) sbxClose(); if (UI.open) render(); } }).catch(() => {});
      }
      if (/\/api\/packs\/open(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(absorbPack).catch(() => {});
      }
    } catch (e) {}
    try {
      if (/\/api\/my-collection(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(j => { absorbCollection(j, false); if (UI.open) render(); }).catch(() => {});
      }
      const m = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/price-history/);
      if (m) p.then(r => r.clone().json()).then(j => { absorbPrice(m[1], j); if (UI.open) render(); else sbxOpen(m[1]); }).catch(() => {});
    } catch (e) {}
    return p;
  };

