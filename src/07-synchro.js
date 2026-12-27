  /* ---------- synchronisation : mêmes pages que le site, une à une, à ta demande ---------- */
  let syncing = null;
  /* pendant la synchro, seul le bandeau d'état est mis à jour : on ne recrée pas les zones qui défilent (sinon Safari iPhone les fige) */
  function syncUI() {
    if (setOn() && syncing) { const b = $R(".psync .sm"); if (b) b.textContent = `${syncing.full ? "Synchro complète" : "Synchro"}… page ${syncing.page} · ${syncing.n} cartes`; }
    if (!root || !UI.open) return;
    const b = root.querySelector(".app .sbar");
    if (b && syncing) { b.textContent = `${syncing.full ? "Synchro complète" : "Synchro rapide"}… page ${syncing.page} · ${syncing.n} cartes lues`; return; }
    if (!designOpen && !ficheId) render();
  }
  /* synchro rapide : s'arrête dès que deux pages d'affilée ne contiennent rien de nouveau.
     synchro complète : relit tout, et retire les cartes vendues ou recyclées. */
  const sig = e => [e.count, e.starred, (e.tags || []).map(t => t.id).sort().join(",")].join("|");
  /* cartes vendues, recyclées ou parties : la synchro rapide ne lit que les cartes récentes et ne voit pas les départs.
     On relit la liste des identifiants de TES cartes (colonne id seulement, 1000 par page) et settle() (06-vente.js) range celles qui n'y sont plus.
     Rien ne bouge si une page échoue ou si la liste paraît incomplète : le message de fin le dit. */
  async function sweepGone(seen) {
    const me = uid(); if (!me) throw new Error("compte pas encore reconnu.");
    const have = new Set(seen);
    for (let off = 0, first = 0, n = 1; off < 100000; n++) { // on avance du nombre reçu : le serveur peut en donner moins de 1000 par page
      if (syncing) { syncing.page = "vérif. " + n; syncUI(); }
      const r = await rest("GET", `user_cards?select=id&user_id=eq.${me}&order=id&limit=1000&offset=${off}`, null, "return=representation");
      if (!Array.isArray(r)) throw new Error("réponse illisible.");
      for (const x of r) have.add(x.id);
      first = first || r.length; off += r.length; if (!r.length || r.length < first) break;
      await new Promise(res => setTimeout(res, 300));
    }
    const ids = Object.keys(DB), gone = ids.filter(id => !have.has(id)).length;
    if (!have.size || gone > ids.length * 0.3) throw new Error("liste incomplète."); // garde-fou : réponse anormale
    return settle(have);
  }
  async function sync(full) {
    if (syncing || !dbReady) return;
    full = full || !Object.keys(DB).length;
    syncing = { page: 0, n: 0, full }; saleSheet = false; render();
    const fresh = full ? {} : null, seen = new Set(); let calm = 0, changed = 0;
    try {
      for (let page = 0; page < 300; page++) {
        syncing.page = page + 1; syncUI();
        const r = await nativeFetch(`/api/my-collection?page=${page}&stats=0&sort=recent`, { credentials: "same-origin" });
        if (r.status === 401) throw new Error("Session expirée : reconnecte-toi à WikiMasters.");
        if (!r.ok) throw new Error("WikiMasters a répondu " + r.status + ".");
        const j = await r.json(), list = j.collection || [];
        let news = 0;
        for (const e of list) {
          if (!e || !e.id || !e.card) continue;
          seen.add(e.id); if (full) { fresh[e.id] = e; continue; }
          const o = DB[e.id]; if (putCard(e) && (!o || sig(o) !== sig(DB[e.id]))) news++;
        }
        changed += news; syncing.n += list.length;
        if (list.length < 50) break;
        if (!full) { calm = news ? 0 : calm + 1; if (calm >= 2) break; }
        await new Promise(res => setTimeout(res, 900)); // rythme d'un humain qui fait défiler
      }
      let R = null, bad = "";
      if (full) { for (const e of Object.values(fresh)) putCard(e); R = settle(seen); }
      else { try { R = await sweepGone(seen); } catch (e) { bad = e.message || "erreur réseau."; } }
      saveCards(); saveAside();
      META.syncedAt = Date.now(); if (full) META.fullAt = Date.now(); META.total = Object.keys(DB).length; saveMeta();
      const nb = (n, a) => `${nf(n)} ${a.replace(/~/g, n > 1 ? "s" : "")}`, X = R ? [R.sold && nb(R.sold, "vendue~"), R.gone && nb(R.gone, "partie~"), R.back && nb(R.back, "de retour")].filter(Boolean).join(" · ") : "";
      if (bad) toast("✕ Cartes vendues pas vérifiées : " + bad + "\nRecharge la page WikiMasters puis relance la synchro.", 7000);
      else toast((full ? `${META.total} cartes synchronisées` : changed ? `${changed} carte${changed > 1 ? "s" : ""} mise${changed > 1 ? "s" : ""} à jour` : "Collection à jour") + (X ? "\n" + X : ""), X ? 4000 : 0);
    } catch (e) { toast(`✕ ${full ? "Synchro complète" : "Synchro"} interrompue page ${syncing.page} : ${e.message || "erreur réseau."}${full ? " Ta collection n'a pas été remplacée : relance-la (appui long sur ⟳)." : ""}`, 7000); }
    syncing = null; render();
  }
  let lastPriceAt = 0, pricePauseUntil = 0;
  async function refreshPrice(cardId, rar, qe) { // qe : carte de la file de prix ; la suivante est déjà à l'écran, le message dit donc de laquelle il parle
    let ok = false;
    if (Date.now() < pricePauseUntil) { toast(`⏸ WikiMasters demande de ralentir : réessaie dans ${Math.ceil((pricePauseUntil - Date.now()) / 1000)} s.`); return false; }
    const wait = 1500 - (Date.now() - lastPriceAt); if (wait > 0) await new Promise(r => setTimeout(r, wait)); // rythme humain : 1,5 s mini entre deux vérifications
    lastPriceAt = Date.now();
    try {
      const r = await nativeFetch(`/api/marketplace/cards/${cardId}/price-history`, { credentials: "same-origin" });
      if (!r.ok) {
        if (r.status === 429) { const ra = +(r.headers.get("retry-after") || 0); pricePauseUntil = Date.now() + (ra > 0 && ra < 3600 ? ra : 60) * 1000; toast(`⏸ Trop de demandes (429) : ₩ en pause ${Math.round((pricePauseUntil - Date.now()) / 1000)} s.`, 5000); return false; }
        toast(r.status === 401 || r.status === 403 ? `✕ Prix refusé (${r.status}) : connexion expirée ou vérification du site. Recharge une page WikiMasters.` : r.status >= 500 ? `✕ Serveur WikiMasters indisponible (${r.status}).` : `✕ Prix indisponible (code ${r.status}).`, 5000);
        return false;
      }
      absorbPrice(cardId, await r.json());
      const x = (PRICES[cardId] || {})[rar];
      const pm = mW(x ? x.avg : null); // sans vente récente : même pilule, « — » à la place du prix
      if (qe) { const T = themesOf(qe.card), ok1 = t => t.auto && tagById(t.auto) && ((qe.tags || []).some(x => x.id === t.auto) || autoOk(qe, t.auto)); toast(`${mCard(qe)}\n${pm} · ${T.map(t => ok1(t) ? mTheme(t, tagById(t.auto), !(qe.tags || []).some(x => x.id === t.auto)) : mTheme(t)).join(" ") || "aucun thème"}`, 3200); } else toast("Prix actualisé : " + pm);
      ok = true;
    } catch (e) { toast("✕ Prix indisponible pour le moment."); }
    return ok;
  }

