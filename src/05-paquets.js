  /* ---------- ouverture de boosters : le site ouvre le pack, la surcouche affiche les cartes reçues ---------- */
  let PACK = null;
  // n'importe quel élément touché sur le site (le paquet s'ouvre en touchant son image, pas un bouton)
  /* état du compte : lu au passage dans le profil que le site charge lui-même (aucune requête en plus) */
  let ACC = load("acct", null);
  let PROFX = false; // profil ouvert depuis la pilule : le fermer ramène sur WikiMasters
  function absorbProfile(j) {
    const x = Array.isArray(j) ? j[0] : j; if (!x || typeof x !== "object" || !("cheat_strikes" in x || "wikibidous_balance" in x)) return;
    const prev = ACC || {}, now = { strikes: x.cheat_strikes ?? null, sanctionAt: x.last_sanction_at || null, sanctionType: x.last_sanction_type || null, blockedUntil: x.activity_blocked_until || null, humanAt: x.pack_human_verified_at || null, balance: x.wikibidous_balance ?? null, packs: x.packs_remaining ?? null, at: Date.now() };
    now.packsTotal = x.packs_opened ?? x.total_packs_opened ?? x.packs_opened_count ?? (ACC && ACC.packsTotal) ?? null;
    now.user = x.username || x.pseudo || x.display_name || x.name || (ACC && ACC.user) || null;
    now.avatar = x.avatar_url || prev.avatar || null; now.ax = x.avatar_pos_x ?? prev.ax ?? 50; now.ay = x.avatar_pos_y ?? prev.ay ?? 50;
    now.banner = x.banner_url || prev.banner || null; now.bx = x.banner_pos_x ?? prev.bx ?? 50; now.by = x.banner_pos_y ?? prev.by ?? 50; now.bz = x.banner_zoom ?? prev.bz ?? 1;
    now.title = prev.title || null; now.titleId = x.title_achievement_id || prev.titleId || null;
    ACC = now; store("acct", ACC);
    if (now.balance != null) { const H = load("balh", []); const l = H[H.length - 1]; if (!l || l.b !== now.balance || now.at - l.t > 3600e3) { H.push({ t: now.at, b: now.balance }); store("balh", H.slice(-1000)); } }
    if (prev.strikes != null && now.strikes != null && now.strikes > prev.strikes) toast(`⚠ Compteur anti-triche WikiMasters : ${now.strikes} (avant : ${prev.strikes}). Ralentis les actions.`, 8000);
    else if (now.blockedUntil && new Date(now.blockedUntil) > new Date() && now.blockedUntil !== prev.blockedUntil) toast(`⚠ Activité bloquée par WikiMasters jusqu'au ${new Date(now.blockedUntil).toLocaleString("fr-FR")}.`, 8000);
    if (designOpen === "profile") render();
  }
  function accHTML() {
    const a = ACC; if (!a) return `<div class="grp"><span>État du compte</span><p class="sm">Pas encore relevé : il s'affiche dès que WikiMasters recharge ton profil (ouvre une page du site).</p></div>`;
    const dt = t => t ? new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
    const blocked = a.blockedUntil && new Date(a.blockedUntil) > new Date();
    return `<div class="grp"><span>État du compte</span><div class="acc">
      <div class="${a.strikes ? "bad" : "ok"}"><small>Infractions anti-triche</small><b>${a.strikes ?? "—"}</b></div>
      <div class="${blocked ? "bad" : "ok"}"><small>Blocage</small><b>${blocked ? "jusqu'au " + dt(a.blockedUntil) : "aucun"}</b></div>
      <div class="${a.sanctionAt ? "bad" : "ok"}"><small>Dernière sanction</small><b>${a.sanctionAt ? dt(a.sanctionAt) + (a.sanctionType ? " · " + esc(a.sanctionType) : "") : "aucune"}</b></div>
      <div><small>Solde</small><b>${a.balance != null ? nf(a.balance) + " W" : "—"}</b></div>
      <div><small>Paquets disponibles</small><b>${a.packs ?? "—"}</b></div>
      <div><small>Enchères en cours</small><b>${a.auc ? a.auc.n + " / " + a.auc.max : "—"}</b></div>
      <div><small>Vérif. « humaine » paquets</small><b>${dt(a.humanAt)}</b></div>
    </div><p class="sm">Relevé ${ago(a.at)}, dans le profil chargé par WikiMasters.</p></div>`;
  }
  function absorbPack(j) {
    const cards = (j && j.cards) || []; if (!cards.length) return;
    const own = new Map(((j.owned_copies) || []).map(o => [o.id, o])), ids = [], now = new Date().toISOString();
    for (const c of cards) {
      const id = c.user_card_id; if (!id) continue; const o = own.get(id) || {};
      const card = { id: c.id, atk: c.atk, def: c.def, rarity: c.rarity, q_score: c.q_score == null ? null : +c.q_score, category: c.category, image_url: c.image_url, hide_image: c.hide_image, pageviews: c.pageviews, wikipedia_url: c.wikipedia_url, wikipedia_title: c.wikipedia_title };
      if (DB[id]) DB[id] = Object.assign({}, DB[id], { count: (DB[id].count || 1) + 1, card: Object.assign({}, DB[id].card, card) });
      else { DB[id] = { id, count: 1, starred: !!o.starred, is_shiny: !!o.is_shiny, obtained_at: now, snapshot_rarity: c.rarity, tags: [], card }; PACKO[id] = Date.now(); }
      ids.push(id);
    }
    saveCards(); store("packo", PACKO);
    PACK = null; // le mode Pack intégré à WikiUI est supprimé : le panneau sur la page du site le remplace
    store("packsOpened", load("packsOpened", 0) + 1);
    if (ACC && j.packs_remaining != null) { ACC.packs = j.packs_remaining; store("acct", ACC); }
    PKP = { ids, i: 0, seen: 0, miss: 0, all: false, t0: Date.now() }; pkWatch();
    render();
  }
  /* Panneau de paquet : bandeau fixe en haut pendant la révélation sur WikiMasters.
     Il LIT « Carte N / 5 » affiché par le site (sans rien toucher) et montre la carte correspondante :
     favori, prix, article, étiquettes. Chaque bouton = une action envoyée, comme dans la fiche. */
  let PKP = null, pkT = null;
  function siteText() { let t = ""; for (const n of document.body ? document.body.children : []) if (n !== root && n.tagName !== "SCRIPT" && n.tagName !== "STYLE") t += " " + n.textContent; return t; }
  function pkWatch() {
    clearInterval(pkT); if (!PKP) return;
    pkT = setInterval(() => {
      if (!PKP) { clearInterval(pkT); return; }
      if (!/^\/pulls/.test(location.pathname)) { PKP = null; clearInterval(pkT); pkRender(); return; } // le panneau ne vit que sur la page Paquets
      const m = siteText().match(/Carte\s*(\d+)\s*\/\s*(\d+)/);
      if (m) { PKP.miss = 0; const i = Math.min(Math.max(+m[1] - 1, 0), PKP.ids.length - 1); if (!PKP.seen || i !== PKP.i) { PKP.seen = 1; PKP.i = i; if (PKP.tag) ficheId = PKP.ids[i]; pkRender(); } else pkGeom(); }
      else if (PKP.seen && ++PKP.miss >= 3) { /* paquet terminé : le panneau reste sur la dernière carte */ }
      else if (!PKP.seen && Date.now() - PKP.t0 > 60000) { PKP = null; clearInterval(pkT); pkRender(); }
    }, 500);
  }
  function pkHTML() {
    const id = PKP.ids[PKP.i], e = DB[id]; if (!e) return "";
    const c = e.card, pr = priceOf(e);
    const prop = autoTags(e), alt = (UI.automode || "case") === "case" ? autoCands(e).filter(t => !prop.includes(t)) : [];
    return `<div class="pkbg"></div><div class="pkcol">${prop.length ? `<button class="pkok" data-a="pkautook" aria-label="Valider les étiquettes automatiques">✓ Auto</button>` : ""}${ficheTags(e, prop, false, alt).replace(/data-a="ftag"/g, 'data-a="pktag"')}</div>
      <a class="pkb pkw" href="${esc(c.wikipedia_url)}" target="_blank" rel="noopener" aria-label="Article Wikipédia">${IC.globe}</a>
      <button class="pkb pw" data-a="pkprice" aria-label="Prix moyen">₩${pr ? `<small>${nf(pr.avg)}</small>` : ""}</button>
      ${fbars().btn === "themes" ? `<button class="pkb pktg" data-a="pkth" aria-label="Ranger la carte dans un thème">${IC.book}</button>` : `<button class="pkb pktg" data-a="pkall" aria-label="Choisir une étiquette">${IC.tag}</button>`}
      ${PKP.tag && tagSheet ? `<div class="pks">${tagSheetHTML()}</div>` : ""}${PKP.th && thSheet ? `<div class="pks">${thSheetHTML()}</div>` : ""}`;
  }
  /* repères lus sur la page du site (lecture seule) : flèche › de la révélation, bord du texte de la carte */
  function pkGeom() {
    const p = root && root.querySelector(".pkp"); if (!p || !PKP) return; const W = innerWidth, H = innerHeight;
    let arr = null; for (const b of document.querySelectorAll("button")) { if (root.contains(b)) continue; const r = b.getBoundingClientRect(); if (r.width < 30 || r.width > 100 || r.height < 30 || r.height > 100) continue; if (r.left > W * .55 && r.top > H * .55 && r.bottom < H - 40 && (!arr || r.top < arr.top)) arr = r; }
    const y = arr ? arr.top + arr.height / 2 : null; p.style.setProperty("--pky", y ? (H - y - 24) + "px" : "");
    let cb = null; for (const b of document.querySelectorAll("button,a")) { if (root.contains(b)) continue; const t = (b.textContent || "").trim(); if (!/^(Continuer|Encore \d+ cartes?)$/.test(t)) continue; const r = b.getBoundingClientRect(); if (r.width > 60 && r.height > 20) { cb = r; break; } }
    if (cb) { const cy = H - (cb.top + cb.height / 2); p.style.setProperty("--cbl", cb.left + "px"); p.style.setProperty("--cbr", (W - cb.right) + "px"); p.style.setProperty("--cby", cy + "px"); }
    const e = DB[PKP.ids[PKP.i]]; let lim = null;
    if (e) { const t = e.card.wikipedia_title; for (const h of document.querySelectorAll("h1,h2,h3,h4,p,div,span")) { if (root.contains(h) || h.children.length > 2 || (h.textContent || "").trim() !== t) continue; let n = h; while (n && n !== document.body) { const r = n.getBoundingClientRect(); if (r.width > W * .55 && r.height > H * .3) { lim = r.right - 12; break; } n = n.parentElement; } if (lim) break; } }
    p.style.setProperty("--pkx", lim ? Math.max(48, Math.min(170, W - 5 - lim)) + "px" : "48px");
    const pw = p.querySelector(".pw"); if (pw) p.style.setProperty("--pwr", Math.max(6, 30 - pw.offsetWidth / 2) + "px"); // ₩ centré sur l'axe de la colonne (30 px du bord), sinon calé à 6 px
  }
  function pkRender() {
    if (!root) return; let p = root.querySelector(".pkp");
    if (PKP && PKP.tag && !tagSheet) { PKP.tag = false; ficheId = null; } // fenêtre d'étiquettes refermée
    if (!PKP || !PKP.seen || UI.off) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement("div"); p.className = "pkp first"; root.appendChild(p); setTimeout(() => p.classList.remove("first"), 400); } // animation seulement à l'apparition
    const s = p.querySelector(".pkcol"), y = s ? s.scrollTop : 0; p.innerHTML = pkHTML(); const s2 = p.querySelector(".pkcol"); if (s2 && !PKP.jump) s2.scrollTop = y; PKP.jump = false; pkGeom();
  }

