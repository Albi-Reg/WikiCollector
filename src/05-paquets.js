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
    pkEnd(); PKP = { ids, i: 0, seen: 0, miss: 0, all: false, t0: Date.now(), ex: {}, sent: {} }; pkWatch();
    if (!TAGS.length && (UI.themes || []).some(t => t.auto && !tagById(t.auto))) loadTags().then(() => pkRender()).catch(() => {}); // étiquette auto encore posée nulle part : la liste du site la donne
    render();
  }
  /* Panneau de paquet, pendant la révélation sur WikiMasters. Il LIT « Carte N / 5 » affiché par le site (sans rien toucher)
     et montre la carte correspondante. Personnalisable sur place comme la fiche (crayon à côté de ◈ WikiUI) :
     UI.pkl = { cols : colonnes d'étiquettes « r » et/ou « l », et 5 places lo li ri ro (en bas, dehors ou dedans) et up (au bout de la colonne) }.
     Écrit pour la main droite ; la main gauche retourne tout à l'affichage. Ajouter un bouton = PKB, puis pkBtn(). */
  let PKP = null, pkT = null;
  function siteText() { let t = ""; for (const n of document.body ? document.body.children : []) if (n !== root && n.tagName !== "SCRIPT" && n.tagName !== "STYLE") t += " " + n.textContent; return t; }
  const PKS = ["lo", "li", "ri", "ro", "up"], PKB = { art: "Article Wikipédia", tags: "Étiquettes", themes: "Thèmes", auto: "Étiquette automatique", price: "Prix ₩" };
  let PKED = null; // édition en cours : null, sinon { sel : place choisie, add : place à remplir }
  const pkIn = s => s[0] === "l" ? "li" : "ri";
  /* ₩ s'allonge avec le prix : il va dehors et prend les deux places de son côté ; le bouton qu'il chasse va à la première place libre */
  function pkFix(s) {
    const k = PKS.slice(0, 4).find(x => s[x] === "price"); if (!k) return s;
    const o = k[0] + "o", i = k[0] + "i", L = [s[o], s[i]].filter(x => x && x !== "price"); s[o] = "price"; s[i] = null;
    for (const x of L) { const f = PKS.find(y => !s[y] && y !== i); if (f) s[f] = x; }
    return s;
  }
  function pkl() { // agencement vérifié (copie)
    const s = UI.pkl || { cols: ["r"], lo: "art", li: "auto", ro: "price", up: flBtn() }, seen = new Set(), o = {};
    for (const k of PKS) { const v = s[k]; o[k] = PKB[v] && !seen.has(v) ? v : null; if (o[k]) seen.add(v); }
    o.cols = ["l", "r"].filter(c => (s.cols || []).includes(c)); if (!o.cols.length) o.cols = ["r"];
    return pkFix(o);
  }
  const pkSave = s => { UI.pkl = pkFix(s); saveUI(); };
  const pkBusy = (s, k) => k !== "up" && k === pkIn(k) && s[k[0] + "o"] === "price"; // place prise par ₩
  const pkFree = (s, k) => Object.keys(PKB).filter(b => !PKS.some(x => s[x] === b) && (b !== "price" || k === "up" || PKS.filter(x => s[x]).length < 4)); // boutons encore disponibles pour cette place
  const pkCard = () => PKP && DB[PKP.ids[PKP.i]] || null;
  const autoSend = () => UI.autoapply !== false; // réglage « Appliquer » (par défaut) ou « Suggérer »
  /* étiquettes auto : posées quand la carte vue laisse la place à la suivante, une seule fois ; en cas d'erreur, un message et pas de nouvel essai */
  let pkQ = Promise.resolve();
  function pkAuto(id) {
    const e = DB[id]; if (!PKP || !e || !autoSend() || PKP.sent[id] || PKP.ex[id]) return; const L = autoTags(e); if (!L.length) return;
    PKP.sent[id] = 1;
    // setTag0 : un refus ici ne veut pas dire « carte en vente », elle vient de sortir du paquet
    pkQ = pkQ.then(async () => { for (const t of L) await setTag0([id], { id: t.id, name: t.name, color: t.color, user_id: t.user_id, created_at: t.created_at }, true); toast(`✓ ${L.map(mTag).join(" ")} sur « ${e.card.wikipedia_title} »`); }).catch(err => toast(`Étiquette auto non posée sur « ${e.card.wikipedia_title} » : ${err.message}`, 0, err)).then(() => pkRender());
  }
  const pkEnd = () => { if (PKP && PKP.seen && PKP.i === PKP.ids.length - 1) pkAuto(PKP.ids[PKP.i]); }; // dernière carte vue, paquet terminé
  function pkWatch() {
    clearInterval(pkT); if (!PKP) return;
    pkT = setInterval(() => {
      if (!PKP) { clearInterval(pkT); return; }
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
    if (b === "art") return `<a class="pkb" ${at} href="${esc(e.card.wikipedia_url)}" target="_blank" rel="noopener" aria-label="Article Wikipédia">${IC.globe}</a>`;
    if (b === "tags") return `<button class="pkb pktg" ${at} data-a="pkall" aria-label="Choisir une étiquette">${IC.tag}</button>`;
    if (b === "themes") return `<button class="pkb pktg" ${at} data-a="pkth" aria-label="Ranger la carte dans un thème">${IC.book}</button>`;
    if (b === "price") { const p = priceOf(e); return `<button class="pkb pw" ${at} data-a="pkprice" aria-label="Prix moyen">₩${p ? `<small>${nf(p.avg)}</small>` : ""}</button>`; }
    const { L, x } = pkProp(e), t = L[0]; if (!t && !PKED) return `<span class="pkb pkv pk0" ${at} aria-hidden="true"></span>`; // rien à proposer : la place reste marquée, les voisins ne bougent pas
    const ic = t ? tagFace(t.name)[0] : "", lb = !t ? "Étiquette automatique" : (x ? "Remettre " : autoSend() ? "Ne pas poser " : "Poser ") + L.map(y => y.name).join(", ");
    return `<button class="pkb pka${x ? " ex" : ""}" ${at} style="--c:${esc(t && t.color || "#888")}" data-a="${autoSend() || x ? "pkexcl" : "pkautook"}" aria-pressed="${!!t && !x}" aria-label="${esc(lb)}" title="${esc(lb)}">${!t || ic === "#" ? IC.tag : `<span>${esc(ic)}</span>`}${L.length > 1 ? `<small>+${L.length - 1}</small>` : ""}${x ? "" : `<i>✓</i>`}</button>`;
  }
  function pkHTML() {
    const e = pkCard(); if (!e) return "";
    const s = pkl(), ed = !!PKED, lf = UI.hand === "left", hasAuto = PKS.some(k => s[k] === "auto"), side = c => (c === "r") !== lf ? "r" : "l"; // côté réel à l'écran
    const pp = pkProp(e), prop = pp.x ? [] : pp.L, alt = (UI.automode || "case") === "case" ? autoCands(e).filter(t => !pp.L.some(y => y.id === t.id)) : [];
    const hid = hasAuto ? new Set(pp.L.map(t => t.id)) : new Set(); // l'étiquette proposée est sur son bouton, plus dans la colonne
    const main = s.cols.includes("r") ? "r" : "l"; // colonne remplie en premier ; pkSplit() envoie dans l'autre ce qui n'y tient pas
    const cols = (ed ? ["r", "l"] : s.cols).map(c => {
      const on = s.cols.includes(c), sd = side(c), tg = ed ? `<button class="pst pkc" data-w="${sd}" data-a="pkcol" data-k="${c}" ${on && s.cols.length < 2 ? "disabled" : ""} aria-label="${on ? "Retirer" : "Ajouter"} la colonne d'étiquettes de ${sd === "r" ? "droite" : "gauche"}">${on ? EYEOFF : "＋"}</button>` : "";
      if (!on) return `<div class="pkbg off" data-w="${sd}"></div>${tg}`;
      return `<div class="pkbg${ed ? " ed" : ""}" data-w="${sd}"></div><div class="pkcol${c === main ? " main" : ""}" data-w="${sd}" ${ed ? "inert" : ""}>${c === main ? ficheTags(e, prop, false, alt, t => !hid.has(t.id)).replace(/data-a="ftag"/g, 'data-a="pktag"') : ""}</div>${tg}`;
    }).join("");
    const cell = k => {
      const b = s[k], at = `data-k="${k}"`; if (!ed) return b ? pkBtn(b, e, at) : "";
      if (pkBusy(s, k)) return "";
      if (!b) return `<button class="pkb pkv" ${at} data-a="pkadd" ${pkFree(s, k).length ? "" : "disabled"} aria-label="Ajouter un bouton ici">＋</button>`;
      const on = PKED.sel === k;
      return `<div class="eb pke${on ? " sel" : ""}" ${at} data-a="pksel" role="button" aria-pressed="${on}" aria-label="${PKB[b]}"><div class="ebi" inert>${pkBtn(b, e, "")}</div>${on ? pkPst(s, k) : ""}</div>`;
    };
    return cols + PKS.map(cell).join("")
      + (ed && PKED.add ? `<div class="pks">${addSheet("Bouton du panneau de paquet", pkFree(s, PKED.add).map(b => [b, PKB[b]]), "pkput", "pkaddx")}</div>` : "")
      + (PKP.tag && tagSheet ? `<div class="pks">${tagSheetHTML()}</div>` : "") + (PKP.th && thSheet ? `<div class="pks">${thSheetHTML()}</div>` : "");
  }
  /* pastilles du bouton choisi, comme dans la fiche : déplacer, retirer */
  const pkNext = (s, k, d) => { const L = PKS.filter(x => !pkBusy(s, x)); return L[L.indexOf(k) + d]; };
  function pkPst(s, k) {
    const lf = UI.hand === "left", m = (d, cl, ic, l) => pkNext(s, k, d) ? `<button class="pst ${cl}" data-a="pkmv" data-d="${d}" aria-label="${l}">${ic}</button>` : "", x = `<button class="pst px" data-a="pkdel" aria-label="Retirer">✕</button>`;
    if (k === "up") return m(-1, lf ? "pr" : "pl", "↓", "Descendre") + x;
    const up = pkNext(s, k, 1) === "up";
    return m(-1, lf ? "pr" : "pl", lf ? "›" : "‹", lf ? "Vers la droite" : "Vers la gauche") + (up ? m(1, "pu", "↑", "Monter au bout de la colonne") : m(1, lf ? "pl" : "pr", lf ? "‹" : "›", lf ? "Vers la gauche" : "Vers la droite")) + x;
  }
  /* boutons à côté de ◈ WikiUI : crayon du panneau de paquet, ou vente à noter */
  function fabX() {
    const f = root && root.querySelector(".fabx"); if (!f) return;
    const h = UI.off ? "" : PKP && PKP.seen && pkCard() ? penHTML(!!PKED, "pk", "le panneau de paquet") : sellBtn() || siteBtn();
    if (f.dataset.h !== h) { f.dataset.h = h; f.innerHTML = h; }
  }
  /* PKN étiquettes dans la première colonne, la suite passe en haut de l'autre, qui défile. Icônes de 34 px, un peu moins si la colonne est trop basse pour PKN. Refait seulement si la hauteur ou le contenu change */
  const PKN = 10;
  function pkSplit(p) {
    const A = p.querySelector(".pkcol.main"), B = p.querySelector(".pkcol:not(.main)"); if (!A) return;
    p.style.setProperty("--pki", Math.max(30, Math.min(34, Math.floor((A.clientHeight - 24 - (PKN - 1) * 5) / PKN))) + "px"); if (!B) return;
    const L = [...A.children, ...B.children], k = A.clientHeight + "|" + L.length; if (A.dataset.h === k) return; A.dataset.h = k;
    const y = B.scrollTop; A.append(...L.slice(0, PKN)); B.append(...L.slice(PKN)); B.scrollTop = y;
    const g = p.querySelector(`.pkbg:not(.ed)[data-w="${B.dataset.w}"]`); if (g) g.style.visibility = B.children.length ? "" : "hidden";
  }
  let PKW = load("pkw", {}); // largeur d'écran → plus grande largeur vue du bouton « Encore N cartes »
  /* placement : tout se mesure sur la page du site (lecture seule). Colonnes : à droite de l'écran, du haut au bas de la carte ; à gauche, dès le dessous de ◈ WikiUI ; sans couvrir un bouton du site.
     Boutons : sur la ligne de « Continuer / Encore N cartes » ; si la place manque ou qu'un bouton du site est là, ils montent au bout de la colonne. */
  function pkGeom() {
    const p = root && root.querySelector(".pkp"), e = pkCard(); if (!p || !e) return; const W = innerWidth, H = innerHeight, G = 10, GR = 6, B = 44, X = 6; // G : écart en hauteur, GR : entre deux boutons du bas
    const S = []; let cb = null, ct = null;
    for (const b of document.querySelectorAll("button,a,[role=button]")) { if (root.contains(b)) continue; const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.height > 120 || r.bottom < 0 || r.top > H) continue; S.push(r); if (!cb && r.width > 60 && /^(Continuer|Encore \d+ cartes?)$/.test((b.textContent || "").trim())) cb = r; }
    // la carte : le bloc qui contient son titre ; à défaut, entre « Carte N / 5 » et le bouton du bas
    const t = e.card.wikipedia_title; let cd = null;
    // le premier bloc assez grand peut n'être que le texte, sous l'image : on remonte tant que la largeur reste la même et qu'on n'englobe ni le compteur ni un bouton placé plus bas
    const whole = (n, r) => { for (let m = n.parentElement; m && m !== document.body; m = m.parentElement) { const q = m.getBoundingClientRect(); if (Math.abs(q.width - r.width) > 12 || q.height > H * .8 || q.top < 30 || /Carte\s*\d+\s*\/\s*\d+/.test(m.textContent) || S.some(b => b.top >= r.bottom - 4 && b.bottom <= q.bottom + 4 && b.left >= q.left - 4 && b.right <= q.right + 4)) break; r = q; } return r; };
    for (const h of document.querySelectorAll("h1,h2,h3,h4,p,div,span")) {
      if (root.contains(h) || h.children.length > 2) continue; const x = (h.textContent || "").trim();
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
    const lf = UI.hand === "left", sd = k => (k === "up" || k[0] === "r") !== lf ? "r" : "l", U = { l: 0, r: 0 }, R = { l: X, r: X };
    // une place au bout de la colonne : au-dessus de la ligne, de plus en plus haut si c'est pris
    const above = (c, w) => { for (;;) { const y = cy - (B + G) * ++U[c], l = c === "l" ? X : W - X - w; if (U[c] > 6 || !hit(l, y - B / 2, l + w, y + B / 2)) return [l, y - B / 2]; } };
    const Q = [...p.querySelectorAll(":scope>[data-k]:not(.pst)")].sort((a, b) => (a.dataset.k[1] === "i") - (b.dataset.k[1] === "i")); // dehors avant dedans, le bout de la colonne garde la première place au-dessus
    const upEl = Q.find(x => x.dataset.k === "up"), P = new Map(); if (upEl) P.set(upEl, above(sd("up"), upEl.offsetWidth));
    for (const el of Q) {
      if (el === upEl) continue; const c = sd(el.dataset.k), w = el.offsetWidth, at = r => c === "l" ? r : W - r - w; let l = at(R[c]);
      if (el.dataset.k[1] === "i" && R[c] === X) { const z = at(X + B + GR); if (!hit(z, cy - B / 2, z + w, cy + B / 2)) l = z; } // place de dehors laissée vide : celle de dedans ne glisse pas
      if (l < X || l + w > W - X || hit(l, cy - B / 2, l + w, cy + B / 2)) P.set(el, above(c, w)); else { P.set(el, [l, cy - B / 2]); R[c] += w + GR; }
    }
    for (const [el, [l, y]] of P) { el.style.left = Math.round(l) + "px"; el.style.top = Math.round(y) + "px"; }
    for (const c of ["l", "r"]) {
      const L = p.querySelectorAll(`[data-w="${c}"]`); if (!L.length) continue;
      let a = c === "l" ? Math.max(50, fb + G) : top, b = U[c] ? Math.min(bot, cy - (B + G) * U[c] - B / 2 - G) : Math.min(bot, cy - B / 2 - G); const x0 = c === "l" ? 5 : W - 53, x1 = x0 + 48, mid = (a + b) / 2;
      for (const q of S) if (q.left < x1 && q.right > x0 && q.bottom > a && q.top < b) { if ((q.top + q.bottom) / 2 < mid) a = Math.max(a, q.bottom + 8); else b = Math.min(b, q.top - 8); }
      for (const el of L) { if (el.classList.contains("pkc")) { el.style.top = Math.round((a + b) / 2 - 15) + "px"; continue; } el.style.top = Math.round(a) + "px"; el.style.height = Math.max(0, Math.round(b - a)) + "px"; }
    }
    pkSplit(p);
  }
  function pkRender() {
    if (!root) return; let p = root.querySelector(".pkp");
    if (PKP && PKP.tag && !tagSheet) { PKP.tag = false; ficheId = null; } // fenêtre d'étiquettes refermée
    if (!PKP || !PKP.seen || UI.off) { if (p) p.remove(); PKED = null; fabX(); return; }
    if (!p) { p = document.createElement("div"); p.className = "pkp first"; root.appendChild(p); setTimeout(() => p.classList.remove("first"), 400); } // animation seulement à l'apparition
    const Y = {}; for (const c of p.querySelectorAll(".pkcol")) Y[c.dataset.w] = c.scrollTop;
    p.innerHTML = pkHTML(); pkGeom(); if (!PKP.jump) for (const c of p.querySelectorAll(".pkcol")) c.scrollTop = Y[c.dataset.w] || 0; PKP.jump = false; fabX();
  }
