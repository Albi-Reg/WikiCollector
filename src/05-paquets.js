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
      <div><small>Vérif. humaine paquets</small><b>${dt(a.humanAt)}</b></div>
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
    pkEnd(); PKP = { ids, i: 0, seen: 0, miss: 0, all: false, t0: Date.now(), ex: {}, sent: {} }; pkWatch();
    if (!TAGS.length && (UI.themes || []).some(t => t.auto && !tagById(t.auto))) loadTags().then(() => pkRender()).catch(() => {}); // étiquette auto encore posée nulle part : la liste du site la donne
    render();
  }
  /* Panneau de paquet, pendant la révélation sur WikiMasters. Il LIT « Carte N / 5 » affiché par le site (sans rien toucher)
     et montre la carte correspondante. Personnalisable sur place comme la fiche (crayon à côté de ◈ WikiUI) :
     UI.pkl = { cols : colonnes d'étiquettes « r » et/ou « l », et 4 places : lo lu (à gauche, en bas et au-dessus), ro ru (à droite) }.
     Deux boutons au plus de chaque côté, toujours empilés.
     Écrit pour la main droite ; la main gauche retourne tout à l'affichage. Ajouter un bouton = PKB, puis pkBtn(). */
  let PKP = null, pkT = null;
  function siteText() { let t = ""; for (const n of document.body ? document.body.children : []) if (n !== root && n.tagName !== "SCRIPT" && n.tagName !== "STYLE") t += " " + n.textContent; return t; }
  const PKS = ["lo", "lu", "ru", "ro"], PKB = { art: "Article Wikipédia", tags: "Étiquettes", themes: "Thèmes", auto: "Étiquette automatique", price: "Prix ₩", star: "Favori", rcy: "Recycler" }; // enchères, Marché et souhaits : le site n'a pas ces boutons pendant la révélation
  /* le même panneau sert dans la fiche d'une carte du site (0.47) : PKP.fi = élément de la carte. PKP0 : paquet mis de côté pendant ce temps */
  let PKP0 = null;
  function pkFiche(id, el, ent) {
    if (!id) { if (PKP && PKP.fi) { PKP = PKP0; PKP0 = null; PKED = null; if (!UI.open) { ficheId = null; tagSheet = thSheet = FED = null; } pkRender(); } return; }
    if (!UI.open) ficheId = id; // nos barres agissent sur cette carte, comme dans la fiche de WikiUI
    if (PKP && PKP.fi && PKP.ids[0] === id && !ent === !PKP.ent && (!ent || PKP.ent.k === ent.k)) { PKP.fi = el; ficheBarre(); pkGeom(); return; }
    if (PKP && !PKP.fi) PKP0 = PKP;
    PKP = { fi: el, ent, ids: [id], i: 0, seen: 1, ex: {}, sent: {} }; if (!TAGS.length) loadTags().then(() => pkRender()).catch(() => {}); pkRender();
  }
  const pkSend = () => autoSend() && !(PKP && PKP.fi); // dans une fiche, une étiquette auto est toujours proposée, jamais posée d'office
  let PKED = null; // édition en cours : null, sinon { sel : place choisie, add : place à remplir }
  function pkl() { // agencement vérifié (copie) ; les places d'avant la 0.42 (li, ri, up) sont converties, un 5e bouton est retiré
    const s = Object.assign({}, UI.pkl || { cols: ["r"], lo: "auto", lu: "art", ro: "price", ru: flBtn() });
    if ("li" in s || "ri" in s || "up" in s) {
      s.lu = s.lu || s.li; s.ru = s.ru || s.up; if (s.ri) { const f = ["ro", "ru", "lo", "lu"].find(k => !s[k]); if (f) s[f] = s.ri; }
    }
    const o = agPlaces(s, PKS, PKB);
    o.cols = ["l", "r"].filter(c => (s.cols || []).includes(c)); if (!o.cols.length) o.cols = ["r"];
    return o;
  }
  /* colonnes (0.55) : un seul réglage pour le paquet, la fiche du site et l'enchère, écrit pour la main droite. UI.fpc = colonnes affichées, UI.fpk = étiquettes ou thèmes, UI.fpx = fixe (seulement ce qui tient) */
  const fpFix = c => !!(UI.fpx && UI.fpx[c]);
  const fpCols = () => Array.isArray(UI.fpc) ? ["l", "r"].filter(c => UI.fpc.includes(c)) : pkl().cols;
  const pkSave = s => { UI.pkl = s; saveUI(); };
  const pkFree = s => agLibres(s, PKS, PKB); // boutons encore disponibles
  const pkCard = () => PKP && (PKP.ent || DB[PKP.ids[PKP.i]]) || null; // PKP.ent : carte d'un autre joueur (page d'une enchère), absente de DB
  const carteVue = () => DB[ficheId] || (PKP && PKP.ent && PKP.ent.id === ficheId ? PKP.ent : null);
  /* chaque colonne montre les étiquettes ou les thèmes (UI.fpk, écrit pour la main droite) ; sur la carte d'un autre joueur, un toucher réserve */
  const fpKind = c => PKP && UI.fpk && UI.fpk[c] === "themes" ? "themes" : "tags";
  function themeCol(e) {
    const on = new Set(themesOf(e.card).map(t => t.id)), L = [...(UI.themes || [])].sort((a, b) => on.has(b.id) - on.has(a.id));
    return L.map(t => { const rs = pasAMoi(e) && thRes(t, e.card), n = (t.name || "").trim(), em = (t.emo || "").trim(), ini = em ? "" : (n.match(/[\p{L}\p{N}]/u) || ["◆"])[0].toUpperCase(); return `<button class="ft emo thq${ini ? " ini" : ""}${rs ? " res" : on.has(t.id) ? " on" : ""}" style="${tcol(t.color)}" data-a="pktheme" data-id="${t.id}" title="${esc(n)}" aria-label="Thème ${esc(n)}${rs ? ", réservé" : ""}">${esc(em || ini)}${rs ? SABL : ""}</button>`; }).join("");
  }
  const autoSend = () => UI.autoapply !== false; // réglage « Appliquer » (par défaut) ou « Suggérer »
  /* étiquettes auto : posées quand la carte vue laisse la place à la suivante, une seule fois ; en cas d'erreur, un message et pas de nouvel essai */
  let pkQ = Promise.resolve();
  function pkAuto(id) {
    const e = DB[id]; if (!PKP || !e || PKP.sent[id]) return; const rv = rsvOf(e.card), R = rsvVu(e), L = [...R, ...(autoSend() && !PKP.ex[id] ? autoTags(e).filter(t => !R.some(x => x.id === t.id)) : [])]; if (!L.length) return;
    PKP.sent[id] = 1;
    // setTag0 : un refus ici ne veut pas dire « carte en vente », elle vient de sortir du paquet
    pkQ = pkQ.then(async () => { for (const t of L) await setTag0([id], { id: t.id, name: t.name, color: t.color, user_id: t.user_id, created_at: t.created_at }, true); if (rv) { RSV = RSV.filter(x => x !== rv); saveRSV(); } toast(`${mCard(e)} · ${L.map(t => { const T = themesOf(e.card).filter(x => x.auto === t.id); return T.length === 1 ? mTheme(T[0], t) : mTag(t); }).join(" ")}`, 3000); }).catch(err => toast(`Étiquette non posée sur ${mCard(e)} : ${err.message}`, 0, err)).then(() => pkRender());
  }
  const pkEnd = () => { if (PKP && PKP.seen && PKP.i === PKP.ids.length - 1) pkAuto(PKP.ids[PKP.i]); }; // dernière carte vue, paquet terminé
  function pkWatch() {
    clearInterval(pkT); if (!PKP) return;
    pkT = setInterval(() => {
      if (!PKP) { clearInterval(pkT); return; } if (PKP.fi) return; // une fiche est ouverte par-dessus
      if (!/^\/pulls/.test(location.pathname)) { pkEnd(); PKP = null; PKED = null; clearInterval(pkT); pkRender(); return; } // le panneau ne vit que sur la page Paquets
      const m = siteText().match(/Carte\s*(\d+)\s*\/\s*(\d+)/);
      if (m) { PKP.miss = 0; const i = Math.min(Math.max(+m[1] - 1, 0), PKP.ids.length - 1); if (!PKP.seen || i !== PKP.i) { if (PKP.seen && i > PKP.i) pkAuto(PKP.ids[PKP.i]); PKP.seen = 1; PKP.i = i; if (PKP.tag) ficheId = PKP.ids[i]; pkRender(); } else pkGeom(); }
      else if (PKP.seen) { if (++PKP.miss === 3) pkEnd(); } // paquet terminé : le panneau reste sur la dernière carte
      else if (Date.now() - PKP.t0 > 60000) { PKP = null; PKED = null; clearInterval(pkT); pkRender(); }
    }, 500);
  }
  /* étiquette auto de la carte en vue : { L : étiquettes, x : exclue pour cette carte, on : déjà posée } */
  function pkProp(e) { const x = PKP.ex[e.id]; return x ? { L: x, x: true } : { L: autoTags(e), x: false }; }
  function pkBtn(b, e, at) { // at : attributs communs (place)
    if (b === "star") return `<button class="pkb star${e.starred ? " on" : ""}" ${at} data-a="pkstar" aria-label="Favori" aria-pressed="${!!e.starred}">${e.starred ? IC.star : IC.staro}</button>`;
    if (b === "rcy") return `<button class="pkb rcy" ${at} data-a="pkrcy" ${e.starred ? "disabled" : ""} aria-label="Recycler">${IC.recy}</button>`;
    if (b === "art") return `<a class="pkb" ${at} href="${esc(e.card.wikipedia_url)}" target="_blank" rel="noopener" aria-label="Article Wikipédia">${IC.globe}</a>`;
    if (b === "tags") return `<button class="pkb pktg" ${at} data-a="pkall" aria-label="Choisir une étiquette">${IC.tag}</button>`;
    if (b === "themes") return `<button class="pkb pktg" ${at} data-a="pkth" aria-label="Ranger la carte dans un thème">${IC.book}</button>`;
    if (b === "price") { const p = priceOf(e); return `<button class="pkb pw" ${at} data-a="pkprice" aria-label="Prix moyen">₩${p ? `<small>${nf(p.avg)}</small>` : ""}</button>`; }
    const { L, x } = pkProp(e), t = L[0]; if (!t && !PKED) return PKP.fi ? "" : `<span class="pkb pkv pk0" ${at} aria-hidden="true"></span>`; // rien à proposer : la place reste marquée, les voisins ne bougent pas
    const ic = t ? tagFace(t.name)[0] : "", lb = !t ? "Étiquette automatique" : (x ? "Remettre " : pkSend() ? "Ne pas poser " : "Poser ") + L.map(y => y.name).join(", ");
    return `<button class="pkb pka${x ? " ex" : ""}" ${at} style="--c:${esc(t && t.color || "#888")}" data-a="${pkSend() || x ? "pkexcl" : "pkautook"}" aria-pressed="${!!t && !x}" aria-label="${esc(lb)}" title="${esc(lb)}">${!t || ic === "#" ? IC.tag : `<span>${esc(ic)}</span>`}${L.length > 1 ? `<small>+${L.length - 1}</small>` : ""}${x ? "" : `<i>✓</i>`}</button>`;
  }
  function pkHTML() {
    const e = pkCard(); if (!e) return ["", ""];
    const s = pkl(), ed = !!PKED, lf = lefty(); const fi = PKP.fi, edc = ed || !!fi && !!FED; s.cols = fpCols(); if (fi) for (const k of PKS) s[k] = null; // fiche : seulement les colonnes, tous les boutons sont dans la barre d'action
    const hasAuto = PKS.some(k => s[k] === "auto"), side = c => (c === "r") !== lf ? "r" : "l"; // côté réel à l'écran
    const pp = PKP.ent ? { L: [], x: false } : pkProp(e), prop = pp.x ? [] : pp.L, alt = !PKP.ent && (UI.automode || "case") === "case" ? autoCands(e).filter(t => !pp.L.some(y => y.id === t.id)) : [];
    const hid = hasAuto ? new Set(pp.L.map(t => t.id)) : new Set(); // l'étiquette proposée est sur son bouton, plus dans la colonne
    const okb = fi && pp.L.length ? `<button class="pkok fok" data-a="fautook" aria-label="Valider les étiquettes automatiques">Auto</button>` : "";
    const main = s.cols.includes("r") ? "r" : "l", mix = s.cols.length > 1 && fpKind("l") !== fpKind("r"); // colonne remplie en premier ; pkSplit() envoie dans l'autre ce qui n'y tient pas
    const cols = (edc ? ["r", "l"] : s.cols).map(c => {
      const on = s.cols.includes(c), sd = side(c), tg = edc ? `<button class="pst pkc" data-w="${sd}" data-a="pkcol" data-k="${c}" aria-label="${on ? "Retirer" : "Ajouter"} la colonne de ${sd === "r" ? "droite" : "gauche"}">${on ? EYEOFF : "＋"}</button>${on ? `<button class="pst pkc pkk" data-w="${sd}" data-a="pkkind" data-k="${c}" aria-label="Colonne de ${sd === "r" ? "droite" : "gauche"} : ${fpKind(c) === "themes" ? "thèmes, toucher pour les étiquettes" : "étiquettes, toucher pour les thèmes"}">${fpKind(c) === "themes" ? IC.book : IC.tag}</button>` : ""}${on ? `<button class="pst pkc pkx" data-w="${sd}" data-a="pkfix" data-k="${c}" aria-label="Colonne de ${sd === "r" ? "droite" : "gauche"} : ${fpFix(c) ? "fixe, toucher pour la faire défiler" : "défile, toucher pour la fixer"}">${fpFix(c) ? IC.pin : IC.scrol}</button>` : ""}` : "";
      if (!on) return `<div class="pkbg off" data-w="${sd}"></div>${tg}`;
      return `<div class="pkbg${edc ? " ed" : ""}" data-w="${sd}"></div><div class="pkcol${c === main || mix ? " main" : ""}" data-w="${sd}" ${fpFix(c) ? "data-fix" : ""} ${edc ? "inert" : ""}>${fpKind(c) === "themes" ? c === main || mix ? themeCol(e) : "" : c === main || mix ? okb + ficheTags(e, prop, false, alt, t => !hid.has(t.id)).replace(/data-a="ftag"/g, 'data-a="pktag"') : ""}</div>${tg}`;
    }).join("");
    const cell = k => {
      const b = s[k], at = `data-k="${k}"`; if (!ed) return b ? pkBtn(b, e, at) : "";
      if (!b) return `<button class="pkb pkv" ${at} data-a="pkadd" ${pkFree(s).length ? "" : "disabled"} aria-label="Ajouter un bouton ici">＋</button>`;
      const on = PKED.sel === k;
      return `<div class="eb pke${on ? " sel" : ""}" ${at} data-a="pksel" role="button" aria-pressed="${on}" aria-label="${PKB[b]}"><div class="ebi" inert>${pkBtn(b, e, "")}</div>${on ? pkPst(s, k) : ""}</div>`;
    };
    return [cols + PKS.map(cell).join(""), "" + (ed && PKED.add ? `<div class="pks">${addSheet("Bouton du panneau de paquet", pkFree(s).map(b => [b, PKB[b]]), "pkput", "pkaddx")}</div>` : "")
      + (PKP.tag && tagSheet ? `<div class="pks">${tagSheetHTML()}</div>` : "") + (PKP.th && thSheet ? `<div class="pks">${thSheetHTML()}</div>` : "") + (PKP.fi && FED && FED.add ? `<div class="pks">${feAddHTML().replace("Recycler", "Défausser")}</div>` : "")];
  }
  /* pastilles du bouton choisi, comme dans la fiche : déplacer, retirer */
  const pkOther = { lo: { v: "lu", h: "ro" }, lu: { v: "lo", h: "ru" }, ro: { v: "ru", h: "lo" }, ru: { v: "ro", h: "lu" } }; // v : place au-dessus ou au-dessous, h : même hauteur en face
  function pkPst(s, k) {
    const right = (k[0] === "r") !== (lefty()), up = k[1] === "u", b = (d, cl, ic, l) => `<button class="pst ${cl}" data-a="pkmv" data-d="${d}" aria-label="${l}">${ic}</button>`;
    return b("h", right ? "pl" : "pr", right ? "‹" : "›", right ? "Vers la gauche" : "Vers la droite") + b("v", up ? "pd" : "pu", up ? "↓" : "↑", up ? "Descendre" : "Monter") + `<button class="pst px" data-a="pkdel" aria-label="Retirer">✕</button>`;
  }
  /* boutons à côté de ◈ WikiUI : crayon du panneau de paquet, ou vente à noter */
  function fabX() {
    const f = root && root.querySelector(".fabx"); if (!f) return;
    const fi = PKP && PKP.fi && !UI.off && sellBtn(), h = UI.off ? "" : fi || (PKP && PKP.seen && pkCard() ? (PKP.fi ? penHTML(!!FED, "fe", "la fiche") : penHTML(!!PKED, "pk", "le panneau de paquet")) : sellBtn() || (WCSF ? "" : siteBtn()));
    if (f.dataset.h !== h) { f.dataset.h = h; f.innerHTML = h; }
  }
  /* PKN étiquettes dans la première colonne, la suite passe en haut de l'autre, qui défile. Icônes de 34 px, un peu moins si la colonne est trop basse pour PKN. Refait seulement si la hauteur ou le contenu change */
  const PKN = 10, pstY = el => el.classList.contains("pkk") ? -15 : el.classList.contains("pkx") ? 29 : -59; // pastilles d'une colonne : masquer, contenu, défilement
  const pkVoit = (c, n) => { // colonne fixe : n icônes ; une étiquette posée qui serait cachée prend la dernière place
    const L = [...c.children], ok = x => x.classList.contains("on") || x.classList.contains("res") || x.classList.contains("prop") || x.classList.contains("fok"), dehors = L.slice(n).filter(ok); let V = L.slice(0, n); for (const x of dehors) { const i = V.map(ok).lastIndexOf(false); if (i < 0) break; V.splice(i, 1); V.push(x); }
    for (const x of L) x.hidden = !V.includes(x);
  };
  function pkSplit(p) {
    const T = [...p.querySelectorAll(".pkcol")], A = p.querySelector(".pkcol.main"), B = p.querySelector(".pkcol:not(.main)"); if (!A) return;
    const pi = Math.max(30, Math.min(34, Math.floor((A.clientHeight - 24 - (PKN - 1) * 5) / PKN))), tient = Math.max(1, Math.floor((A.clientHeight - 24 + 5) / (pi + 5))), fx = c => c.hasAttribute("data-fix"); p.style.setProperty("--pki", pi + "px");
    const k = A.clientHeight + "|" + T.map(c => c.children.length + (fx(c) ? "x" : "")); if (A.dataset.h === k) return;
    if (B) {
      const L = [...A.children, ...B.children], y = B.scrollTop, fB = fx(B) && !fx(A), n = fB || fx(A) ? tient : PKN; // une seule des deux est fixe : elle prend les premières, l'autre défile avec la suite
      A.append(...(fB ? L.slice(n) : L.slice(0, n))); B.append(...(fB ? L.slice(0, n) : L.slice(n))); B.scrollTop = y;
      const g = p.querySelector(`.pkbg:not(.ed)[data-w="${B.dataset.w}"]`); if (g) g.style.visibility = B.children.length ? "" : "hidden";
    }
    for (const c of T) if (fx(c)) pkVoit(c, tient);
    A.dataset.h = A.clientHeight + "|" + T.map(c => c.children.length + (fx(c) ? "x" : ""));
  }
  let PKW = load("pkw", {}); // largeur d'écran → plus grande largeur vue du bouton « Encore N cartes »
  /* Panneau accroché à la page (0.48) : PKH, ajouté dans le bloc fixe qui entoure la carte (paquet : autour de la carte qui glisse ; fiche, sur téléphone : autour de la carte).
     Il défile avec la page et ne bouge pas quand la carte s'anime. Bloc non reconnu, paquet terminé ou fiche sur ordinateur : panneau posé dans #wcx, comme avant. Les fenêtres (.pks) restent toujours dans #wcx */
  let PKH = null;
  function pkHost() {
    if (PKP.fi) return innerWidth < 768 ? PKP.fi.parentNode : null;
    if (!/^\/pulls/.test(location.pathname)) return null;
    const f = document.querySelector('main [class*="animate-card-flip"]'), c = f && f.parentElement; return c && getComputedStyle(c).position === "relative" ? c : null;
  }
  function pkPanel() { // l'élément .pkp des colonnes et des boutons, au bon endroit
    const w = pkHost(); let q = root.querySelector(":scope>.pkp"); if (!q) { q = document.createElement("div"); q.className = "pkp first"; root.appendChild(q); setTimeout(() => q.classList.remove("first"), 400); }
    if (!w) { if (PKH) PKH.remove(); return q; }
    if (!document.getElementById("wcx-site")) siteStyle();
    if (!PKH) { PKH = hote(); PKH.innerHTML = '<div class="pkp"></div>'; }
    PKH.className = "wcx-in wcx-pk" + (lefty() ? " lefty" : ""); if (PKH.parentNode !== w) w.appendChild(PKH); return PKH.firstElementChild;
  }
  /* placement : tout se mesure sur la page du site (lecture seule). Colonnes : à droite de l'écran, du haut au bas de la carte ; à gauche, dès le dessous de ◈ WikiUI ; sans couvrir un bouton du site.
     Boutons : le premier sur la ligne de « Continuer / Encore N cartes », le second au-dessus ; si un bouton du site est là, ils montent. */
  function pkGeom() {
    const e = root && pkCard(), p = e && root.querySelector(":scope>.pkp") && pkPanel(); if (!p) return; if (!p.firstElementChild) return pkRender(); if (PKP.fi) return pkGeomF(p);
    const H = innerHeight, G = 10, B = 44, X = 6, C = PKH && PKH.isConnected ? PKH.parentNode : null, mn = C && C.closest("main"), mr = mn && mn.getBoundingClientRect(), W0 = mr ? mr.left : 0, W = mr ? mr.left + mn.clientWidth : innerWidth, O = C ? PKH.getBoundingClientRect() : { left: 0, top: 0 }; // G : écart en hauteur ; O : origine du panneau ; W0 / W : bords de la page
    if (C && mn && mn.scrollTop > 2 && PKP.geo === C) { pkSplit(p); return; } PKP.geo = C; // page défilée : le panneau défile avec elle, rien à recalculer
    const S = []; let cb = null, ct = null;
    for (const b of document.querySelectorAll("button,a,[role=button]")) { if (root.contains(b) || b.closest(".wcx-in") || C && C.contains(b)) continue; const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.height > 120 || r.bottom < 0 || r.top > H) continue; S.push(r); if (!cb && r.width > 60 && /^(Continuer|Encore \d+ cartes?)$/.test((b.textContent || "").trim())) cb = r; }
    // la carte : le bloc qui contient son titre ; à défaut, entre « Carte N / 5 » et le bouton du bas
    const t = e.card.wikipedia_title; let cd = null;
    // le premier bloc assez grand peut n'être que le texte, sous l'image : on remonte tant que la largeur reste la même et qu'on n'englobe ni le compteur ni un bouton placé plus bas
    const whole = (n, r) => { for (let m = n.parentElement; m && m !== document.body; m = m.parentElement) { const q = m.getBoundingClientRect(); if (Math.abs(q.width - r.width) > 12 || q.height > H * .8 || q.top < 30 || /Carte\s*\d+\s*\/\s*\d+/.test(m.textContent) || S.some(b => b.top >= r.bottom - 4 && b.bottom <= q.bottom + 4 && b.left >= q.left - 4 && b.right <= q.right + 4)) break; r = q; } return r; };
    if (C) { const f = C.querySelector('[class*="animate-card-flip"]'), c = f && (f.querySelector("[data-wcs-card]") || f.firstElementChild), q = C.getBoundingClientRect(); if (c && c.offsetHeight > 100) { const w = c.offsetWidth, h = c.offsetHeight, m = q.left + q.width / 2, t0 = q.top + (q.height - h) / 2; cd = { left: m - w / 2, right: m + w / 2, top: t0, bottom: t0 + h, width: w, height: h }; } } // taille de mise en page : l'animation de la carte n'y change rien
    else for (const h of document.querySelectorAll("h1,h2,h3,h4,p,div,span")) {
      if (root.contains(h) || h.children.length > 2 || h.closest(".wcx-in")) continue; const x = (h.textContent || "").trim();
      if (!ct && /^Carte\s*\d+\s*\/\s*\d+$/.test(x)) { const r = h.getBoundingClientRect(); if (r.height) ct = r; }
      if (cd || x !== t) continue;
      for (let n = h; n && n !== document.body; n = n.parentElement) { const r = n.getBoundingClientRect(); if (r.width > W * .55 && r.height > H * .3) { if (r.height < H * .8 && r.top > 30 && r.left > -9 && r.right < W + 9) cd = whole(n, r); break; } }
    }
    // le bouton du site change de largeur (« Encore 1 carte », « Encore 4 cartes », « Continuer ») et disparaît un instant entre deux cartes :
    // on réserve toujours la plus grande largeur vue sur cet écran et on garde le dernier repère, sinon nos boutons changent de place d'une carte à l'autre
    const M = PKP.mem && PKP.mem.s === W + "x" + H ? PKP.mem : PKP.mem = { s: W + "x" + H };
    if (cb) { if (cb.width > (PKW[W] || 182)) { PKW[W] = Math.ceil(cb.width); store("pkw", PKW); } S.splice(S.indexOf(cb), 1); M.cb = cb; } else cb = M.cb || null;
    if (cb) { const w = Math.max(cb.width, PKW[W] || 182), m = cb.left + cb.width / 2; S.push({ left: m - w / 2, right: m + w / 2, top: cb.top, bottom: cb.bottom }); }
    if (cd) M.cd = cd; else cd = M.cd || null;
    const cy = cb ? cb.top + cb.height / 2 : H - 90; // sans repère, au-dessus de la barre du site
    let top = cd ? cd.top : ct && ct.top < H * .4 ? ct.bottom + G : 96, bot = cd ? cd.bottom : (cb ? cb.top : cy - B / 2) - G;
    top = Math.max(50, top); bot = Math.min(bot, H - 60);
    const hit = (l, t0, r, b) => S.some(q => q.left < r + 4 && q.right > l - 4 && q.top < b + 4 && q.bottom > t0 - 4);
    const fb = root.querySelector(".fabs").getBoundingClientRect().bottom; // bas de la rangée ◈ WikiUI
    const lf = lefty(), sd = k => (k[0] === "r") !== lf ? "r" : "l", U = { l: 0, r: 0 };
    // ligne du bas puis au-dessus, de plus en plus haut si c'est pris ; U = nombre de rangées occupées au-dessus de la ligne. Une place vide garde son rang, l'autre bouton ne bouge pas
    const P = new Map();
    for (const c of ["l", "r"]) {
      let n = 0; for (const el of [...p.querySelectorAll(":scope>[data-k]:not(.pst)")].filter(x => /^[lr][ou]$/.test(x.dataset.k) && sd(x.dataset.k) === c).sort((a, b) => a.dataset.k[1] < b.dataset.k[1] ? -1 : 1)) {
        const w = el.offsetWidth, l = c === "l" ? W0 + X : W - X - w; if (el.dataset.k[1] === "u") n = Math.max(n, 1);
        while (n < 7 && hit(l, cy - (B + G) * n - B / 2, l + w, cy - (B + G) * n + B / 2)) n++;
        P.set(el, [l, cy - (B + G) * n - B / 2]); U[c] = n; n++;
      }
    }
    const YY = [];
    for (const [el, [l, y]] of P) { el.style.left = Math.round(l - O.left) + "px"; el.style.top = Math.round(y - O.top) + "px"; }
    for (const c of ["l", "r"]) {
      const L = p.querySelectorAll(`[data-w="${c}"]`); if (!L.length) continue;
      let a = top, b = U[c] ? Math.min(bot, cy - (B + G) * U[c] - B / 2 - G) : Math.min(bot, cy - B / 2 - G); const x0 = c === "l" ? W0 + 5 : W - 53, x1 = x0 + 48, mid = (a + b) / 2;
      for (const q of S) if (q.left < x1 && q.right > x0 && q.bottom > a && q.top < b) { if ((q.top + q.bottom) / 2 < mid) a = Math.max(a, q.bottom + 8); else b = Math.min(b, q.top - 8); }
      if (c === "l" && a < fb + G) a = fb + G; YY.push([c, L, a, b]);
    }
    const a = Math.max(...YY.map(y => y[2])), b = Math.min(...YY.map(y => y[3])); // même hauteur des deux côtés : celle de la carte (Gabriel, 28/12)
    for (const [c, L] of YY) {
      for (const el of L) { const k = el.classList.contains("pkc"); if (C) { el.style.right = "auto"; el.style.left = Math.round((c === "l" ? W0 + (k ? 14 : 5) : W - (k ? 14 : 5) - el.offsetWidth) - O.left) + "px"; } if (k) { el.style.top = Math.round((a + b) / 2 + pstY(el) - O.top) + "px"; continue; } el.style.top = Math.round(a - O.top) + "px"; el.style.height = Math.max(0, Math.round(b - a)) + "px"; }
    }
    pkSplit(p);
  }
  /* dans une fiche : deux colonnes identiques le long de la carte. Téléphone : aux bords de l'écran ; ordinateur : de chaque côté de la fenêtre.
     Téléphone : accroché à la fiche (PKH), il défile avec la carte. Ordinateur : il s'efface dès qu'on fait défiler, ou si une autre fenêtre du site passe devant */
  function pkGeomF(p) {
    const z = PKP.fi.closest(".sheet-panel") || ENCH && ENCH.P, r = PKP.fi.getBoundingClientRect(), W = innerWidth, C = PKH && PKH.isConnected; if (!z || !r.height) { p.classList.add("cache"); return; }
    const q = z.getBoundingClientRect(), out = W >= 768, xl = out ? Math.max(0, q.left - 60) : 0, xr = out ? Math.min(W, q.right + 60) : W;
    let sc = 0; for (let n = PKP.fi.parentElement; n && n !== document.body; n = n.parentElement) sc += n.scrollTop; // fiche défilée
    const f = !PKP.tag && !PKP.th && !PKED && document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 4, Math.max(4, r.top + r.height / 2)));
    p.classList.toggle("cache", !C && !PKP.tag && !PKP.th && (sc > 12 || !!f && !z.contains(f) && !root.contains(f)));
    const O = C ? PKH.getBoundingClientRect() : { left: 0, top: 0 }, a = C ? r.top - O.top : Math.max(r.top, 50), b = C ? a + r.height : r.bottom; // les deux colonnes sont identiques : toute la hauteur de la carte
    for (const c of ["l", "r"]) for (const el of p.querySelectorAll(`[data-w="${c}"]`)) {
      const k = el.classList.contains("pkc"); if (out) el.style[c === "l" ? "left" : "right"] = (c === "l" ? xl : W - xr) + (k ? 14 : 5) + "px"; else if (C) { el.style.right = "auto"; el.style.left = Math.round((c === "l" ? k ? 14 : 5 : W - (k ? 14 : 5) - el.offsetWidth) - O.left) + "px"; }
      if (k) el.style.top = Math.round((a + b) / 2 + pstY(el)) + "px"; else { el.style.top = Math.round(a) + "px"; el.style.height = Math.max(0, Math.round(b - a)) + "px"; }
    }
    pkSplit(p);
  }
  document.addEventListener("scroll", () => { if (PKP && PKP.fi) pkGeom(); }, { capture: true, passive: true });
  function pkRender() {
    if (!root) return;
    if (PKP && PKP.tag && !tagSheet) { PKP.tag = false; if (!PKP.fi) ficheId = null; } // fenêtre d'étiquettes refermée
    if (!PKP || !PKP.seen || UI.off) { const q = root.querySelector(":scope>.pkp"); if (q) q.remove(); if (PKH) { PKH.remove(); PKH.firstElementChild.innerHTML = ""; } PKED = null; fabX(); return; }
    const p = pkPanel(), q = root.querySelector(":scope>.pkp"), [h, w] = pkHTML(), Y = {}; for (const c of p.querySelectorAll(".pkcol")) Y[c.dataset.w] = c.scrollTop;
    for (const x of [p, q]) x.classList.toggle("fi", !!PKP.fi);
    if (p === q) p.innerHTML = h + w; else { p.innerHTML = h; if (q.innerHTML !== w) q.innerHTML = w; q.classList.remove("cache"); }
    if (PKP.fi) ficheBarre(); pkGeom(); if (!PKP.jump) for (const c of p.querySelectorAll(".pkcol")) c.scrollTop = Y[c.dataset.w] || 0; PKP.jump = false; fabX();
  }
