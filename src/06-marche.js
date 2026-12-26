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
      if (/auction_unsold/.test(t)) { const cid = MKT[key].cid; let u = false; for (const [id, x] of sales()) if ((id === cid || x.e.card.id === cid) && at > x.at) { saleBack(id); u = true; } if (u) { saveCards(); saveAside(); } } // carte rendue : de retour dans la collection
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

  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
    try { captureAuth(url, input, init); } catch (e) {}
    { let w = null; try { w = wvFetch(url, input, init); } catch (e) {} if (w) return w; } // vue de WikiUI dans la Collection du site
    const p = nativeFetch(input, init);
    netRecord(url, input, init, p); try { wvMut(url, init, p); } catch (e) {}
    try {
      if (/\/rpc\/(get_my_profile|sync_profile_packs)/.test(url)) p.then(r => r.clone().json()).then(absorbProfile).catch(() => {});
      if (/\/api\/profile\/[^/?]+/.test(url)) p.then(r => r.clone().json()).then(j => { const t = j && j.isOwn && j.identity && j.identity.title; if (t && ACC) { ACC.title = { t: t.title, ic: t.icon || "" }; store("acct", ACC); } }).catch(() => {}); // titre affiché sur le profil (capté quand le site ouvre ta page profil)
      if (/\/api\/marketplace\/mine(\?|$)/.test(url)) p.then(r => r.clone().json()).then(j => { if (j && j.maxConcurrentAuctions != null) { ACC = ACC || {}; ACC.auc = { n: j.sellingCount || 0, max: j.maxConcurrentAuctions, at: Date.now() }; store("acct", ACC); if (!ACC.auc.n) { let u = false; for (const [, x] of sales()) if (Date.now() - x.at > 6e4 && saleEnd(x) > Date.now()) { x.fin = Date.now() - SALEPAD - 1; u = true; } if (u) saveAside(); } saleCap(); } }).catch(() => {}); // aucune enchère en cours : les ventes notées sont terminées
      if (/\/api\/notifications(\?|$)/.test(url)) p.then(r => r.clone().json()).then(absorbNotifs).catch(() => {});
      { const ms = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/sales(?:\?.*rarity=([A-Z]+))?/); if (ms) p.then(r => r.clone().json()).then(j => { absorbSales(ms[1], ms[2], j); if (UI.open) render(); }).catch(() => {}); }
      if (/\/api\/marketplace(\?|$)/.test(url) && String((init && init.method) || (input && input.method) || "GET").toUpperCase() === "POST") { // mise aux enchères faite sur le site : exemplaire verrouillé tout de suite
        let cid = null, dur = 0, px = 0; try { const b = JSON.parse(init && init.body || "{}"); cid = b.card_id; dur = +b.duration_minutes || 0; px = +b.base_amount || 0; } catch (e) {}
        p.then(r => { if (r.ok && cid) { const ok = saleStart(cid, dur ? Date.now() + dur * 6e4 : null, px, dur); if (ACC && ACC.auc) { ACC.auc.n++; store("acct", ACC); } if (ok) toast("🔒 Rangée dans la liste " + mB("En vente") + (dur ? "\n" + saleTime(ASIDE[cid]) : "")); if (UI.open) render(); } }).catch(() => {});
      }
      if (/\/api\/packs\/open(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(absorbPack).catch(() => {});
      }
    } catch (e) {}
    try {
      if (/\/api\/user-cards\/.*discard/.test(url)) { // carte défaussée avec le bouton du site : elle quitte aussi WikiUI (sinon, à la synchro suivante)
        const ids = new Set(url.match(/[0-9a-f]{8}-[0-9a-f-]{27}/g) || []); try { const b = JSON.parse(init && init.body || "{}"); for (const v of Object.values(b).flat()) if (typeof v === "string") ids.add(v); } catch (e) {}
        p.then(r => { if (!r.ok) return; let n = 0; for (const id of ids) if (DB[id]) { n++; if ((DB[id].count || 1) > 1) DB[id].count--; else delete DB[id]; } if (n) { saveCards(); render(); } }).catch(() => {});
      }
      if (/\/api\/my-collection(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(j => { absorbCollection(j, false); absorbWish(url, j); wvPend(j); if (UI.open) render(); }).catch(() => {});
      }
      const m = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/price-history/);
      if (m) p.then(r => r.clone().json()).then(j => { absorbPrice(m[1], j); if (UI.open) render(); }).catch(() => {});
    } catch (e) {}
    return p;
  };

