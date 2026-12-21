  /* ---------- synchronisation : mêmes pages que le site, une à une, à ta demande ---------- */
  let syncing = null;
  /* pendant la synchro, seul le bandeau d'état est mis à jour : on ne recrée pas les zones qui défilent (sinon Safari iPhone les fige) */
  function syncUI() {
    if (!root || !UI.open) return;
    const b = root.querySelector(".app .sbar");
    if (b && syncing) { b.textContent = `${syncing.full ? "Synchro complète" : "Synchro rapide"}… page ${syncing.page} · ${syncing.n} cartes lues`; return; }
    if (!designOpen && !ficheId) render();
  }
  /* synchro rapide : s'arrête dès que deux pages d'affilée ne contiennent rien de nouveau.
     synchro complète : relit tout, et retire les cartes vendues ou recyclées. */
  const sig = e => [e.count, e.starred, (e.tags || []).map(t => t.id).sort().join(",")].join("|");
  /* cartes achetées aux enchères : WikiMasters leur donne un nouvel identifiant ; l'ancienne entrée restait en double.
     Après une synchro rapide, les « jumelles » non relues (même carte, même rareté qu'une carte relue) sont vérifiées
     en une seule requête et retirées si elles ne t'appartiennent plus. */
  async function staleTwins(seen) {
    const key = e => e.card.id + "|" + rarOf(e), seenKeys = new Set([...seen].map(id => DB[id]).filter(Boolean).map(key));
    const sus = all().filter(e => !seen.has(e.id) && seenKeys.has(key(e))).map(e => e.id);
    if (!sus.length) return 0;
    try {
      const me = uid(), keep = new Set();
      for (const part of chunks(sus, 80)) { const r = await rest("GET", `user_cards?select=id,user_id&id=in.(${part.join(",")})`, null, "return=representation"); for (const x of r || []) if (!me || x.user_id === me) keep.add(x.id); }
      let n = 0; for (const id of sus) if (!keep.has(id)) { delete DB[id]; n++; }
      return n;
    } catch (e) { return 0; }
  }
  /* cartes vendues, recyclées ou parties : la synchro rapide ne lit que les cartes récentes et ne voit pas les départs.
     On relit la liste des identifiants de TES cartes (colonne id seulement, 1000 par page) et on retire celles qui n'y sont plus.
     Rien n'est retiré si une page échoue ou si la liste paraît incomplète. */
  const onSale = id => LOCKED[id] && Date.now() - LOCKED[id] < 7 * 864e5; // mis en vente il y a moins de 7 jours : gardé avec 🔒
  async function sweepGone(seen) {
    const me = uid(); if (!me) return 0;
    const have = new Set(seen);
    for (let off = 0; off < 100000; off += 1000) {
      if (syncing) { syncing.page = "vérif. " + (off / 1000 + 1); syncUI(); }
      const r = await rest("GET", `user_cards?select=id&user_id=eq.${me}&order=id&limit=1000&offset=${off}`, null, "return=representation");
      if (!Array.isArray(r)) return 0;
      for (const x of r) have.add(x.id);
      if (r.length < 1000) break;
      await new Promise(res => setTimeout(res, 300));
    }
    const ids = Object.keys(DB), gone = ids.filter(id => !have.has(id) && !onSale(id));
    if (!have.size || gone.length > ids.length * 0.3) return 0; // garde-fou : réponse anormale, on ne touche à rien
    for (const id of gone) delete DB[id];
    return gone.length;
  }
  async function sync(full) {
    if (syncing || !dbReady) return;
    full = full || !Object.keys(DB).length;
    syncing = { page: 0, n: 0, full }; render();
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
          const s2 = slim(e); if (!DB[e.id] || sig(DB[e.id]) !== sig(s2)) news++;
          seen.add(e.id); if (full) fresh[e.id] = s2; else DB[e.id] = s2;
        }
        changed += news; syncing.n += list.length;
        if (list.length < 50) break;
        if (!full) { calm = news ? 0 : calm + 1; if (calm >= 2) break; }
        await new Promise(res => setTimeout(res, 900)); // rythme d'un humain qui fait défiler
      }
      if (full) { for (const id of Object.keys(DB)) if (!fresh[id] && onSale(id)) fresh[id] = DB[id]; DB = fresh; }
      else { let gone = 0; try { gone = await sweepGone(seen); } catch (e) { gone = await staleTwins(seen); } if (gone) { changed += gone; } }
      saveCards();
      META.syncedAt = Date.now(); if (full) META.fullAt = Date.now(); META.total = Object.keys(DB).length; saveMeta();
      toast(full ? `${META.total} cartes synchronisées` : changed ? `${changed} carte${changed > 1 ? "s" : ""} mise${changed > 1 ? "s" : ""} à jour` : "Collection à jour");
    } catch (e) { toast(`✕ ${full ? "Synchro complète" : "Synchro"} interrompue page ${syncing.page} : ${e.message || "erreur réseau."}${full ? " Ta collection n'a pas été remplacée : relance-la (appui long sur ⟳)." : ""}`, 7000); }
    syncing = null; render();
  }
  let lastPriceAt = 0, pricePauseUntil = 0;
  async function refreshPrice(cardId, rar, line2) { // line2 : 2e ligne du message (file de prix : thèmes de la carte)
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
      toast((x ? `✓ Prix actualisé : ${nf(x.avg)} W` : "✓ Prix actualisé : aucune vente récente") + (line2 ? "\n" + line2 : ""), line2 ? 3200 : 0);
      ok = true;
    } catch (e) { toast("✕ Prix indisponible pour le moment."); }
    return ok;
  }

