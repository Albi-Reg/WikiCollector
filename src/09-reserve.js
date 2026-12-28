  /* ---------- réservations (0.56) ----------
     Étiquette choisie sur une carte qu'on n'a pas encore (ami, Marché, Collection Globale) : gardée ici, pour l'article, toutes raretés confondues, et posée sur la première obtenue.
     Paquet : posée en passant à la carte suivante (pkAuto). Enchère, échange : bandeau « Poser », un toucher = une seule requête pour toutes.
     Thème réservé : rien à poser, c'est un mot-clé « =Titre » du thème, qui ne vaut que pour cet article (kwRe).
     RSV = [{ t: titre, tags: [id], at, has: { id de ma carte : exemplaires au moment du choix } }] */
  let RSV = load("rsv", []); if (!Array.isArray(RSV)) RSV = [];
  const saveRSV = () => store("rsv", RSV), rsvK = c => normT(c.wikipedia_title || "").trim();
  const rsvOf = c => RSV.length ? RSV.find(r => normT(r.t).trim() === rsvK(c)) : null;
  const rsvTags = r => r ? r.tags.map(tagById).filter(Boolean) : [];
  const pasAMoi = e => !!e && !DB[e.id]; // carte d'un autre joueur
  const rsvPk = e => !!PKP && !PKP.fi && PKP.ids.includes(e.id); // carte du paquet en cours d'ouverture
  /* étiquettes à montrer « réservées » sur cette carte */
  const rsvVu = e => { const r = rsvOf(e.card); return !r ? [] : pasAMoi(e) || rsvPk(e) || rsvNeuve(r, e) ? rsvTags(r).filter(t => !(e.tags || []).some(x => x.id === t.id)) : []; };
  const rsvNeuve = (r, e) => (e.count || 1) > ((r.has || {})[e.id] || 0);
  function rsvPose(e, tag) { // choisir ou retirer
    let r = rsvOf(e.card); const on = !(r && r.tags.includes(tag.id));
    if (!r) { const has = {}, k = rsvK(e.card); for (const x of all()) if (rsvK(x.card) === k) has[x.id] = x.count || 1; RSV.push(r = { t: e.card.wikipedia_title, tags: [], at: Date.now(), has }); }
    r.tags = on ? [...r.tags, tag.id] : r.tags.filter(x => x !== tag.id); if (!r.tags.length) RSV = RSV.filter(x => x !== r); saveRSV();
    return on;
  }
  /* cartes attendues et arrivées : [réservation, ma carte, étiquettes à poser] ; hors du paquet en cours, qui s'en charge */
  function rsvDue() {
    if (!RSV.length || !dbReady) return []; const by = new Map(RSV.map(r => [normT(r.t).trim(), r])), out = new Map();
    for (const e of all()) { const r = by.get(rsvK(e.card)); if (!r || !rsvNeuve(r, e) || rsvPk(e) || PKP0 && !PKP0.fi && PKP0.ids.includes(e.id)) continue; const o = out.get(r); if (!o || String(e.obtained_at || "") > String(o.obtained_at || "")) out.set(r, e); }
    let fini = false; const L = []; for (const [r, e] of out) { const T = rsvTags(r).filter(t => !(e.tags || []).some(x => x.id === t.id)); if (T.length) L.push([r, e, T]); else if (r.tags.every(tagById)) { RSV = RSV.filter(x => x !== r); fini = true; } } // déjà posées à la main : plus rien à attendre
    if (fini) saveRSV(); return L;
  }
  let rsvT = null, RSVX = ""; // RSVX : arrivées déjà mises de côté avec ✕ (jusqu'au prochain chargement)
  const rsvSoon = () => { if (!RSV.length && !(root && root.querySelector(".rsvb.on"))) return; clearTimeout(rsvT); rsvT = setTimeout(rsvBande, 900); };
  function rsvBande() {
    const b = root && root.querySelector(".rsvb"); if (!b) return; const L = UI.off || PKP && !PKP.fi ? [] : rsvDue(), k = L.map(x => x[1].id).join(), on = !!L.length && k !== RSVX;
    b.classList.toggle("on", on); b.inert = !on; if (!on) return;
    b.innerHTML = `<div>${L.length === 1 ? `${mHTML(mCard(L[0][1]))} est arrivée` : `<b>${nf(L.length)}</b> cartes attendues sont arrivées`}<div class="rvt">${mHTML([...new Map(L.flatMap(x => x[2]).map(t => [t.id, t])).values()].slice(0, 4).map(mTag).join(" "))}</div></div><button class="btn" data-a="rsvgo" ${busy ? "disabled" : ""}>Poser</button><button class="ic" data-a="rsvx" data-k="${k}" aria-label="Plus tard">${IC.x}</button>`;
  }
  async function rsvEnvoie(L) { // une seule requête, même pour plusieurs cartes et étiquettes
    await rest("POST", "user_card_tags?on_conflict=user_card_id,tag_id", L.flatMap(([, e, T]) => T.map(t => ({ user_card_id: e.id, tag_id: t.id }))), "resolution=ignore-duplicates,return=minimal");
    for (const [r, e, T] of L) { const d = DB[e.id]; if (d) d.tags = [...(d.tags || []).filter(x => !T.some(t => t.id === x.id)), ...T.map(t => ({ id: t.id, name: t.name, color: t.color, user_id: t.user_id, created_at: t.created_at }))]; for (const t of T) TUSE[t.id] = Date.now(); RSV = RSV.filter(x => x !== r); }
    store("tuse", TUSE); saveRSV(); TAGN = null; saveCards();
  }
  const rsvEchange = (a, b) => { let n = 0; for (const r of RSV) if (r.tags.includes(a)) { r.tags = [...new Set(r.tags.map(x => x === a ? b : x).filter(Boolean))]; n++; } if (n) { RSV = RSV.filter(r => r.tags.length); saveRSV(); } }; // étiquette fusionnée ou supprimée
  const rsvHTML = () => !RSV.length ? "" : `<h5>Réservations · <b>${nf(RSV.length)}</b></h5><p class="sm">Posées sur la première carte obtenue, quelle que soit sa rareté.</p><div class="rsl">${[...RSV].sort((a, b) => b.at - a.at).map(r => `<div class="rsi"><span>${esc(r.t)}</span>${rsvTags(r).map(t => `<button class="ft emo res" style="${tcol(t.color)}" data-a="rsvdel" data-t="${esc(r.t)}" data-id="${t.id}" aria-label="Annuler ${esc(t.name)} pour ${esc(r.t)}">${rsvIc(t)}</button>`).join("")}<button class="ic dz" data-a="rsvdel" data-t="${esc(r.t)}" aria-label="Annuler la réservation de ${esc(r.t)}">${IC.x}</button></div>`).join("")}</div>`;
  const rsvIc = t => { const f = tagFace(t.name)[0]; return esc(f === "#" ? (t.name.trim().match(/[\p{L}\p{N}]/u) || ["#"])[0].toUpperCase() : f) + SABL; };
  const SABL = '<em aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12M8 3v3.5L12 11l4-4.5V3M8 21v-3.5L12 13l4 4.5V21"/></svg></em>';
  /* thème réservé pour cet article */
  const thRes = (t, c) => (t.kw || []).find(w => w[0] === "=" && normT(w.slice(1)).trim() === rsvK(c));
  const kwNom = w => w[0] === "=" ? "Carte : " + w.slice(1) : w;
