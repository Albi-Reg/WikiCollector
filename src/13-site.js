  /* ---------- habillage des pages de WikiMasters ----------
     WikiUI pose ses vignettes PAR-DESSUS les cartes du site et change l'apparence de la page ; elle ne déplace, ne touche et n'envoie rien.
     Nos vignettes ne captent aucun toucher : le doigt arrive toujours sur la vraie carte du site.
     Page ou carte non reconnue = laissée telle quelle. ✕ (UI.off) remet la page d'origine.
     Repères posés par markSite() : data-wcs sur <html> (page) et data-wcs-… sur les éléments ; les styles sont à la fin de styles.css. */
  const SITEP = { collection: "la collection", echange: "le choix des cartes", detail: "le détail de l'échange", marche: "le marché", paquet: "le paquet", globale: "toutes les cartes" };
  const siteCols = k => k === "paquet" ? 1 : k === "collection" && wvOn() && wvOn().id !== "tous" ? Math.max(1, Math.min(4, wvOn().cols || 4)) : ["collection", "marche", "globale", "echange"].includes(k) && UI.site && [1, 2, 3].includes(UI.site[k]) ? UI.site[k] : 4; // cartes de large sur téléphone, un choix par page
  let WCS = null, WCSobs = null, WCSraf = 0, WCSix = null;
  /* fenêtre « Échanger avec X » : reconnue à son champ de recherche et à son bouton « Envoyer… » */
  function sitePanel() {
    for (const p of document.querySelectorAll(".sheet-panel")) if (p.querySelector('input[placeholder^="Rechercher"]') && [...p.lastElementChild.querySelectorAll("button")].some(b => /^Envoyer/.test(b.textContent.trim()))) return p;
    return null;
  }
  function siteZone() {
    if (UI.off || !document.body) return null;
    if (/^\/pulls\/?$/.test(location.pathname)) { const m = document.querySelector("main"); return m && m.querySelector('[class*="animate-card-flip"] [class*="glow-"]') ? ["paquet", m] : null; } // révélation d'un paquet : une grande carte
    if (/^\/collection\/?$/.test(location.pathname)) { const m = document.querySelector("main"); return m ? ["collection", m] : null; }
    if (/^\/global-collection\/?$/.test(location.pathname)) { const m = document.querySelector("main"), h = m && m.querySelector("h1"); return h && h.textContent.trim() === "Collection Globale" ? ["globale", m] : null; }
    if (/^\/marketplace\/?$/.test(location.pathname)) { const m = document.querySelector("main"), h = m && m.querySelector("h1"); return h && h.textContent.trim() === "Marché" ? ["marche", m] : null; } // la page d'une enchère (/marketplace/…) reste celle du site
    if (/^\/trades(\/|$)/.test(location.pathname)) { const p = sitePanel(); if (p) return ["echange", p]; const d = [...document.querySelectorAll(".sheet-panel")].find(x => { const h = x.querySelector("h2"); return h && /^Détail de l.échange$/.test(h.textContent.trim()); }); return d ? ["detail", d] : null; }
    return null;
  }
  const sNum = t => +String(t).replace(/\D/g, "");
  const sKey = (t, r, a, d) => [t, r, a, d].join("\u0001");
  const RSH = /^(C|PC|R|SR|UR|L)(?![\p{L}\p{N}])[^\p{L}\p{N}]*$/u; // pastille de rareté ; un signe après la lettre (« L ✦ ») = carte shiny
  /* ce que montre une carte du site ; null si elle n'est pas reconnue */
  /* pastille « L », « L ✦ » ; à défaut, plus profond dans la carte ou suivie d'un mot caché (« L ✦ Shiny ») : hors du bloc de texte, pour ne pas lire le titre d'un article */
  function siteBadge(el, h) {
    const L = [...el.children].filter(x => !x.classList.contains("wcx-in")), d = L.map(x => x.textContent.trim().match(RSH)).find(Boolean); if (d) return { r: d[1], sh: d[0] !== d[1] };
    for (const x of L) if (!x.contains(h)) for (const y of [x, ...x.querySelectorAll("*")]) { const t = y.textContent.trim(), m = t.length < 24 && t.match(/^(C|PC|R|SR|UR|L)(?![\p{L}\p{N}])[^\p{L}\p{N}]*(shiny|brillante?)?$/iu); if (m && m[1] === m[1].toUpperCase()) return { r: m[1], sh: t !== m[1] || !!x.querySelector("svg") }; }
    return null;
  }
  function siteRead(el) {
    const q = s => [...el.querySelectorAll(s)].find(x => !x.closest(".wcx-in")), h = q("h3"), st = [...el.querySelectorAll("svg.lucide-swords,svg.lucide-shield")].filter(x => !x.closest(".wcx-in"));
    if (!h || st.length !== 2) return null;
    const rb = siteBadge(el, h); if (!rb) return null;
    const t = h.textContent.trim(), im = [...el.querySelectorAll("img[alt]")].find(x => x.alt === t && !x.closest(".wcx-in")), p = h.nextElementSibling;
    const fav = q('button[aria-label*="favoris"]'), lb = [...el.querySelectorAll('[class*="bg-amber"]')].find(x => !x.closest(".wcx-in") && x.textContent.trim()), lt = lb ? lb.textContent.trim() : "";
    return { t, r: rb.r, sh: rb.sh, a: sNum(st[0].parentNode.textContent), d: sNum(st[1].parentNode.textContent), cat: p && p.tagName === "P" ? p.textContent.trim() : "",
      tags: [...el.querySelectorAll('span[class*="rounded-full"]')].filter(x => !x.closest(".wcx-in") && x.style.borderColor).map(x => ({ name: x.textContent.trim(), c: x.style.borderColor })),
      am: (x => x ? { n: x.title, l: x.textContent.trim() } : null)([...el.querySelectorAll("span[title]")].find(x => !x.closest(".wcx-in") && x.querySelector(":scope>svg.lucide-users"))), // amis cités sur la carte (Collection Globale)
      own: !!q('[title="Dans ta collection"]'), im, src: im ? im.currentSrc || im.src : "", star: fav ? /^Retirer/.test(fav.getAttribute("aria-label")) : /favori/i.test(lt) ? true : null, lb: lt };
  }
  function siteIndex() {
    const by = new Map(), ti = new Map();
    for (const e of all()) { const c = e.card, k = sKey(c.wikipedia_title, rarOf(e), c.atk, c.def); (by.get(k) || by.set(k, []).get(k)).push(e); if (!ti.has(c.wikipedia_title)) ti.set(c.wikipedia_title, c); }
    return { by, ti };
  }
  const hexOf = s => { const m = String(s).match(/[\d.]+/g); return m && m.length > 2 ? "#" + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, "0")).join("") : "#888888"; };
  /* l'exemplaire du joueur (à égalité : mêmes étiquettes et même favori que sur la page), sinon une carte dessinée avec ce que montre le site */
  function siteEntry(s, other) { // other : carte d'un autre joueur (Marché), jamais l'exemplaire du joueur, ses étiquettes ni son favori
    if (!WCSix) WCSix = siteIndex();
    { const e = !other && WCS && WCS.k === "paquet" && PKP && PKP.seen && pkCard(); if (e && e.card.wikipedia_title === s.t && rarOf(e) === s.r) return s.star == null || !!e.starred === s.star ? e : Object.assign({}, e, { starred: s.star }); } // paquet : la carte reçue, telle que le site l'a envoyée
    const L = other ? null : WCSix.by.get(sKey(s.t, s.r, s.a, s.d));
    if (L) {
      const sc = e => (!!e.is_shiny === s.sh ? 4 : 0) + (s.star == null || !!e.starred === s.star ? 2 : 0) + (s.tags.every(t => /^\+\d+$/.test(t.name) || (e.tags || []).some(x => x.name === t.name)) ? 1 : 0);
      const e = L.length > 1 ? L.reduce((x, y) => sc(y) > sc(x) ? y : x) : L[0];
      return (s.star == null || !!e.starred === s.star) && !!e.is_shiny === s.sh ? e : Object.assign({}, e, { starred: s.star == null ? e.starred : s.star, is_shiny: s.sh });
    }
    const k = WCSix.ti.get(s.t) || {}; // même article déjà dans la collection : qualité, popularité et prix connus
    return { id: "", count: 1, starred: !!s.star, is_shiny: s.sh, snapshot_rarity: s.r, tags: s.tags.filter(t => !/^\+\d+$/.test(t.name)).map(t => ({ id: "", name: t.name, color: hexOf(t.c) })),
      card: Object.assign({}, k, { id: k.id || "", wikipedia_title: s.t, category: s.cat, rarity: s.r, atk: s.a, def: s.d, image_url: s.src || null, hide_image: false }) };
  }
  const OWNI = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const AMII = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/></svg>';
  function siteFlou(el, s) { // le site floute cette image (Contenu sensible) : notre vignette, posée par-dessus, la floute aussi (0.52)
    if (!s.im) return true; for (let e = s.im; e; e = e.parentElement) { if (/blur\(/.test(getComputedStyle(e).filter)) return true; if (e === el) break; }
    const r = s.im.getBoundingClientRect(); return [...el.querySelectorAll('[class*="backdrop-blur"]')].some(x => { if (x.closest(".wcx-in") || !/blur\(/.test(getComputedStyle(x).backdropFilter || getComputedStyle(x).webkitBackdropFilter || "")) return false; const q = x.getBoundingClientRect(); return q.width * q.height > r.width * r.height * .5; });
  }
  function siteDress(el, full, ctx) { // ctx : { big, other } pour la fiche ; sinon d'après la page
    const o = el._wcs || (el._wcs = {}), ours = el.querySelector(":scope>.wcx-in"), s = siteRead(el);
    if (!s) { if (ours) ours.remove(); el.removeAttribute("data-wcs-card"); o.k = null; return; }
    const fl = siteFlou(el, s) || sensOf({ wikipedia_title: s.t, category: s.cat }), vid = !ctx && WVE && WVE.get(el), vd = vid && DB[vid], vk = WCS && WCS.k === "collection" && document.documentElement.hasAttribute("data-wcs-wv") ? WVC : null; if (!ctx && WCS && WCS.k === "collection") wvStar(el, o, s);
    const big = ctx ? ctx.big : WCS && (WCS.k === "paquet" || innerWidth < 500 && siteCols(WCS.k) === 1), mk = ctx ? ctx.other : WCS && (WCS.k === "marche" || WCS.k === "globale" || !!WCS.ami), own = s.own || !!(!ctx && WCS && (WCS.ami || WCS.k === "globale") && WCSix && WCSix.ti.has(s.t)), k = JSON.stringify([vid || "", big, mk, own, s.t, s.r, s.sh, s.a, s.d, s.star, s.lb, s.own, s.am, s.tags, !!s.src, fl, big ? s.cat : ""]);
    if (ours && o.k === k && !full) return;
    let E = vd && !mk && vd.card.wikipedia_title === s.t && rarOf(vd) === s.r ? (s.star == null || !!vd.starred === s.star ? vd : Object.assign({}, vd, { starred: s.star })) : siteEntry(s, mk); if (big && s.cat.length > (E.card.category || "").length) E = Object.assign({}, E, { card: Object.assign({}, E.card, { _tx: s.cat }) }); // grande carte : le même texte que le site (extrait de l'article)
    const KD = vk && vk.dup && vk.v.dup && vd && vk.dup.members.has(vid) ? `<div class="wkp${vk.dup.keep.has(vid) ? " k" : ""}">${vk.dup.keep.has(vid) ? "Gardé" : "En trop"} · ${esc(dshort(vd.obtained_at))}</div>` : ""; let h = KD + `<div class="tile">${card(E, !big)}${mk ? "" : wishPill(E, ctx || !WCS || WCS.k !== "echange" ? "" : amiName(WCS.z))}</div>${s.lb && !/favori/i.test(s.lb) ? `<div class="wlb">${esc(s.lb)}</div>` : ""}${mk && own ? `<div class="wown">${OWNI}<span>Possédée</span></div>` : ""}${ctx && !mk && s.star === false ? '<div class="wst0"><svg viewBox="0 0 24 24" width="22" height="22" fill="rgba(0,0,0,.25)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg></div>' : ""}${s.am ? `<div class="wam">${AMII}<span>${esc(s.am.l)}</span></div>` : ""}`;
    if (s.src) h = h.replace(/(<img loading="lazy" decoding="async" alt="" src=")[^"]*"/, (m, a) => a + esc(s.src) + '"' + (s.im.crossOrigin != null ? ` crossorigin="${esc(s.im.crossOrigin)}"` : "")); // l'image que le site a déjà chargée
    if (fl && !/<div class="cd bl /.test(h)) h = h.replace('<div class="cd ', '<div class="cd bl ');
    o.k = k; if (ours && o.h === h) return; o.h = h;
    const d = ours || document.createElement("div"); d.className = "wcx-in"; d.setAttribute("aria-hidden", "true"); d.innerHTML = h;
    if (!ours) el.appendChild(d);
    el.setAttribute("data-wcs-card", "");
  }
  const siteMark = (el, v) => { if (el && el.getAttribute("data-wcs-el") !== v) el.setAttribute("data-wcs-el", v); };
  /* « Sélectionner » flottant en bas à droite. position:fixed suivrait la page (bloc du site en will-change) : le bouton est « collant » (sticky), et --wcs-fb corrige sa hauteur d'après sa vraie place,
     juste au-dessus de la barre du bas du site, ou de sa barre de sélection quand elle est là */
  function siteFloat(z, b, bar) {
    if (b.getAttribute("data-wcs-d") === "sel") return; // il est dans la barre du bas (13-barre.js)
    const mx = z.scrollHeight - z.clientHeight; if (innerWidth >= 500 || (mx > 160 && z.scrollTop > mx - 160)) return; // tout en bas, il s'arrête avec la page
    const nav = [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6), r = bar && bar.getBoundingClientRect();
    const y = Math.min(nav ? nav[1].top : innerHeight, r && r.height ? r.top : innerHeight, z.getBoundingClientRect().bottom) - 10, o = parseFloat(z.style.getPropertyValue("--wcs-fb")) || 0, d = Math.round(b.getBoundingClientRect().bottom - y);
    if (Math.abs(d) > 1) z.style.setProperty("--wcs-fb", Math.max(0, o + d) + "px");
  }
  /* Marché : haut de page, et sous chaque carte la mise et le temps restant */
  function markMarket(z) {
    for (const b of z.querySelectorAll('button[class*="rounded-full"]')) { const t = b.textContent.trim(); if (/^(C|PC|R|SR|UR|L)$/.test(t)) { b.setAttribute("data-wcs-r", t); siteMark(b.parentNode, "rars"); } }
    const s = [...document.querySelectorAll(".card-frame.fixed")].find(x => /cartes? sélectionnée/.test(x.textContent)); siteMark(s, "selbar");
    const H = z.querySelector("h1"), B = H.parentNode, T = B.parentNode, sb = T.children.length === 2 && T.querySelector(":scope>button");
    if (B.children.length === 2 && sb && sb.querySelector("svg") && /^(Sélectionner|Quitter la sélection)$/.test(sb.textContent.trim())) { siteMark(T, "titre"); siteMark(B, "titre2"); siteMark(sb, "sel"); siteFloat(z, sb, s); }
    const tb = T.nextElementSibling; if (tb && tb.children.length > 1 && [...tb.children].every(x => x.tagName === "BUTTON") && tb.firstElementChild.textContent.trim() === "Parcourir") siteMark(tb, "tabs");
    const inp = z.querySelector('input[placeholder^="Rechercher"]'), row = inp && inp.parentNode.parentNode, go = row && row.querySelector(":scope>button");
    if (go && row.children.length === 3 && row.lastElementChild.tagName === "SELECT" && go.textContent.trim() === "Rechercher" && go.querySelector("svg")) { siteMark(row, "msearch"); siteMark(go, "go"); }
    for (const a of z.querySelectorAll('a[href*="/marketplace/"]')) {
      const c = a.querySelector('[class*="glow-"]'), w = c && c.parentNode, f = w && w.parentNode, i = w && w.nextElementSibling; if (!i || !a.parentNode.parentNode) continue;
      siteMark(a, "vente"); siteMark(f, "vbloc"); siteMark(w, "case"); siteMark(a.parentNode.parentNode, "grid");
      if (w.previousElementSibling && w.previousElementSibling.tagName === "SPAN") siteMark(w.previousElementSibling, "etat");
      for (const x of i.children) { // Parcourir, Mes ventes, Mes enchères : mise et durée ; Gagnées et Historique : prix payé, ou « Non vendue »
        const l = (x.firstElementChild || x).textContent.trim(), two = x.children.length === 2, v = two && /^Mise /.test(l) ? l === "Mise de départ" ? "mise0" : "mise" : two && /^(Achetée|Vendue) pour/i.test(l) ? "mise1" : /^Non vendue/i.test(l) ? "misex" : two && l === "Durée" ? /^Terminée$/i.test(x.lastElementChild.textContent.trim()) ? "fini" : "fin" : ""; // mise0 : personne n'a encore enchéri
        if (v) { siteMark(x, v); siteMark(i, "vinfo"); }
      }
      if (i.nextElementSibling && /^Vendu par /.test(i.nextElementSibling.textContent.trim())) siteMark(i.nextElementSibling, "vendeur");
    }
  }
  /* repères de la page : seulement des attributs, sur les éléments reconnus */
  function markSite(k, z) {
    if (k === "paquet") return;
    if (k === "marche") return markMarket(z);
    if (k === "collection" || k === "globale") {
      for (const b of z.querySelectorAll('button[class*="rounded-full"]')) if (/^(C|PC|R|SR|UR|L)$/.test(b.textContent.trim())) b.setAttribute("data-wcs-r", b.textContent.trim());
      const s = [...document.querySelectorAll(".card-frame.fixed")].find(x => /cartes? sélectionnée/.test(x.textContent)); siteMark(s, "selbar");
      for (const b of z.querySelectorAll("button")) { const t = b.textContent.trim(); if (t === "← Précédent" || t === "Suivant →") { siteMark(b, t[0] === "←" ? "prev" : "next"); siteMark(b.parentNode, b.parentNode.nextElementSibling ? "pager" : "pagerb"); } } // seulement si le texte est exactement celui-là : on le remplace par une flèche
      const H1 = z.querySelector("h1"), gl = k === "globale", T1 = H1 && (gl ? H1.parentNode.parentNode : H1.parentNode), sb = T1 && T1.children.length === 2 && T1.querySelector(":scope>button"); if (sb && sb.querySelector("svg") && /^(Sélectionner|Quitter la sélection)$/.test(sb.textContent.trim())) { siteMark(T1, "titre"); if (gl) siteMark(H1.parentNode, "titre2"); siteMark(sb, "sel"); siteFloat(z, sb, s); }
      if (gl) for (const b of z.querySelectorAll("button")) if (b.textContent.trim() === "Liste de souhaits") siteMark(b, "wish");
      return;
    }
    siteMark(z, "panel");
    if (k === "detail") { const H = z.querySelector("h2"), c = [...z.children].find(x => x.contains(H)); siteMark(c, "head"); siteTop(z, c); const x = c && c.querySelector('button[aria-label="Fermer"]'); siteMark(x, "x"); croixCale(z, x); return; }
    const inp = z.querySelector('input[placeholder^="Rechercher"]'), row = inp.parentNode, H = z.querySelector("h2"); siteMark(row, "search"); siteMark([...row.children].find(x => x !== inp && x.querySelector("button")), "filters");
    siteMark(z.lastElementChild, "foot");
    for (const c of z.children) {
      if (H && c.contains(H)) siteMark(c, "head");
      else if (c.children.length === 2 && [...c.children].every(x => x.tagName === "BUTTON") && c !== z.lastElementChild) siteMark(c, "tabs");
      else if (c.querySelector("svg.lucide-arrow-left-right") && !c.querySelector("button,input")) siteMark(c, [...c.querySelectorAll("span")].every(x => /^[^:]+ : \d+ cartes?$/.test(x.textContent.trim())) ? "recap" : "recap+"); // recap+ : contient autre chose (des wikibidous), il reste affiché
      else if (c.contains(inp)) siteMark(c, "body");
    }
    const wb = [...z.querySelectorAll("span,p,label,h3,h4")].find(x => !x.closest(".wcx-in") && /^Wikibidous que /.test(x.textContent.trim())); if (wb) siteMark(wb.closest('[class*="border"]'), "wb");
    // téléphone : la fenêtre commence tout en haut, son titre passe sous la rangée ◈ WikiUI
    if (H) siteTop(z, z.querySelector('[data-wcs-el="head"]'));
    { const x = z.querySelector('[data-wcs-el="head"] button[aria-label="Fermer"]'); siteMark(x, "x"); croixCale(z, x, z.lastElementChild); }
  }
  function siteTop(z, T) {
    const f = root && root.querySelector(".fabs"); if (f && T) { const p = parseFloat(z.style.getPropertyValue("--wcs-pt")) || 0, y = Math.round(f.getBoundingClientRect().bottom - 2 - T.getBoundingClientRect().top), n = Math.max(0, Math.min(90, y)); if (Math.abs(n - p) > 1 && z.getAnimations({ subtree: false }).length === 0) z.style.setProperty("--wcs-pt", n + "px"); }
  }
  /* fiche d'une carte (0.46) : fenêtre du site avec les onglets Détails / Marché / Cadre, posée par-dessus n'importe quelle page. Couche à part : la page dessous garde son habillage.
     data-wcs-fi sur <html>, data-wcs-f sur les éléments. Cadres du site masqués (Gabriel, 26/12) : onglet Cadre retiré, notre carte partout ; ✕ les rend. */
  let WCSF = null;
  const fichePanel = () => { if (UI.off) return null; const t = document.querySelector('.sheet-panel [role="tablist"][aria-label="Vue de la carte"]'); return t && t.closest(".sheet-panel"); };
  /* Fiche d'une de MES cartes (0.47) : nos barres (ficheBars, même agencement que la fiche de WikiUI) dans FBAR, ajoutée à la fin de la fiche du site et rangée sous la carte par le CSS (order).
     Marché, Mettre aux enchères, Défausser et ★ (si on l'ajoute) : le VRAI bouton du site est posé, invisible, sur le dessin du nôtre ; c'est toujours lui que le doigt touche. Retirés de la barre, ils restent à leur place dans la page, à notre style. Sur ₩, un toucher court est gardé pour nous (prix), un appui long passe au site (onglet Marché). */
  let FBAR = null, FGAIN = "", FSTAR = null; // FGAIN : ce que rapporte la défausse, lu sur le bouton du site
  // FSTAR : l'étoile telle que le site la montre
  function ficheBarre() {
    const e = PKP && PKP.fi && pkCard(), en = !WCSF && ENCH, w = e && (en ? en.w : PKP.fi.parentNode && PKP.fi.parentNode.parentNode); if (!w || !(WCSF || en)) return ficheBarreOff();
    if (!FBAR) FBAR = hote();
    const B = ficheBars(FSTAR == null || FSTAR === !!e.starred ? e : Object.assign({}, e, { starred: FSTAR }), { pm: false, last: false }), K = en || PKP.ent ? ["acts"] : B.f.order.filter(k => k !== "tags"), h0 = K.map(k => B.f.hide.includes(k) ? B.ed ? B.off(k) : "" : B.bar(k)).join("").replace(/ data-long="sellsite"/g, "").replace(/data-a="sellsite"/g, `data-a="siteno" data-v="sell"${FSTAR ? ' data-no="1"' : ""}`).replace(/<button class="ib rcy"[^>]*>.*?<\/button>/g, `<button class="ib rcy" data-a="siteno" data-v="disc"${FSTAR ? ' data-no="1"' : ""} title="Défausser" aria-label="Défausser">${IC.recy}${FGAIN ? `<small>${esc(FGAIN)}</small>` : ""}</button>`).replace(/data-a="tagsheet"/g, 'data-a="pkall"').replace(/data-a="thsheet"/g, 'data-a="pkth"'), S = WCSF || en.P, h = B.ed ? h0 : [["mk", "mkb"], ["wish", "wsb"]].reduce((t, [k, c]) => S.querySelector(`[data-wcs-f=${k}]`) ? t : t.replace(new RegExp(`<button class="ib ${c}"[^>]*>.*?</button>`), ""), en || PKP.ent ? enchBtn(h0, e) : h0) + (FCR || S.querySelector("[data-wcs-f=sig]") ? `<div class="fcr">${S.querySelector("[data-wcs-f=sig]") ? `<span class="fsg">${IC.flag}Signaler l'image</span>` : ""}${FCR ? `<span class="fcc">Texte : Wikipédia, <a href="${esc(FCR)}" target="_blank" rel="noopener license">CC BY-SA 4.0</a></span>` : ""}</div>` : ""); // bouton que le site ne propose pas ici : absent
    FBAR.className = "wcx-in wcx-fi" + (lefty() ? " lefty" : "");
    if (FBAR._h !== h) { const s = FBAR.querySelector(".strip"), x = s ? s.scrollLeft : 0; FBAR._h = h; FBAR.innerHTML = h; const n = FBAR.querySelector(".strip"); if (n) n.scrollLeft = x; }
    if (FBAR.parentNode !== w) w.appendChild(FBAR);
    S.toggleAttribute("data-wcs-fm", true); S.toggleAttribute("data-wcs-ed", !!FED); if (WCSF && WCSF.scrollLeft) WCSF.scrollLeft = 0; ficheCale();
  }
  function ficheBarreOff() { if (FBAR) { FBAR.remove(); FBAR._h = null; } for (const p of document.querySelectorAll("[data-wcs-fm]")) { for (const k of ["fm", "mk", "vb", "ed"]) p.removeAttribute("data-wcs-" + k); } for (const x of document.querySelectorAll("[data-wcs-pose]")) { x.removeAttribute("data-wcs-pose"); x.style.removeProperty("--px"); x.style.removeProperty("--py"); x.style.removeProperty("--pw"); x.style.removeProperty("--ph"); } }
  /* pose les vrais boutons du site sur les nôtres (position mesurée, rien n'est déplacé dans la page) */
  function ficheCale() {
    const p = WCSF || ENCH && ENCH.P; if (!p || !FBAR) return; const lib = !FED && !p.hasAttribute("data-wcs-mk");
    const pose = (el, on) => { if (!el) return false; const o = on && el.offsetParent; if (!on || !o) { if (!on) el.removeAttribute("data-wcs-pose"); if (!on) return false; }
      if (!el.hasAttribute("data-wcs-pose")) el.setAttribute("data-wcs-pose", ""); const q = el.offsetParent; if (!q) return false; const a = q.getBoundingClientRect(), r = on.getBoundingClientRect(), S = { "--px": r.left - a.left - q.clientLeft + q.scrollLeft, "--py": r.top - a.top - q.clientTop + q.scrollTop, "--pw": r.width, "--ph": r.height };
      for (const k in S) { const v = Math.round(S[k]) + "px"; if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); } return true; };
    pose(p.querySelector("[data-wcs-f=mk]"), lib && (FBAR.querySelector(".facts .mkb") || !(ENCH && !WCSF) && FBAR.querySelector(".facts .pw"))); pose(p.querySelector("[data-wcs-f=wish]"), lib && FBAR.querySelector(".facts .wsb")); pose(p.querySelector("[data-wcs-f=sig]"), !FED && FBAR.querySelector(".fsg"));
    const vb = !FED && !p.hasAttribute("data-wcs-vb"); for (const [k, c] of [["sell", ".sell"], ["disc", ".rcy"]]) pose(p.querySelector(`[data-wcs-f=${k}]`), vb && FBAR.querySelector(".facts " + c));
    const s = [...p.querySelectorAll('[data-wcs-card] button[aria-label*="favoris"]')].find(x => !x.closest(".wcx-in")); pose(s && s.parentNode, !FED && FBAR.querySelector(".facts .star"));
  }
  { let t0 = 0, lt = 0, lg = false; const mk = ev => { const x = ev.target.closest && ev.target.closest("[data-wcs-f=mk][data-wcs-pose]"); return x && FBAR && !FBAR.querySelector(".facts .mkb") ? x : null; }, nous = () => FBAR && FBAR.querySelector(".facts .pw");
    document.addEventListener("pointerdown", ev => { clearTimeout(lt); lg = false; if (!mk(ev)) return; t0 = Date.now(); lt = setTimeout(() => { lg = true; haptic(); const b = nous(); if (b) b.classList.add("lp"); }, 550); }, true);
    const fin = ev => { clearTimeout(lt); if (!lg) return; lg = false; setTimeout(() => { const b = nous(); if (b) b.classList.remove("lp"); if (WCSF && WCSF.querySelector('[data-wcs-f=mk][aria-selected="false"]') && WCSF.hasAttribute("data-wcs-fc")) { WCSF.setAttribute("data-wcs-mk", ""); ficheCale(); } }, 700); }; // le téléphone a annulé l'appui long : le bouton Marché du site s'affiche
    for (const n of ["pointerup", "pointercancel"]) document.addEventListener(n, fin, true);
    document.addEventListener("contextmenu", ev => { if (mk(ev)) ev.preventDefault(); }, true);
    document.addEventListener("click", ev => { if (UI.off || !mk(ev) || (t0 && Date.now() - t0 >= 550)) return; ev.preventDefault(); ev.stopImmediatePropagation(); const b = nous(); if (b) { haptic(); act("price", b); } }, true); }
  function ficheOff() {
    if (!WCSF) return; const p = WCSF; ficheBarreOff(); WCSF = null; document.documentElement.removeAttribute("data-wcs-fi");
    for (const x of p.querySelectorAll(".wcx-in")) { delete x.parentNode._wcs; x.parentNode.removeAttribute("data-wcs-card"); x.remove(); }
    for (const x of [p, ...p.querySelectorAll("[data-wcs-f]")]) x.removeAttribute("data-wcs-f");
    p.removeAttribute("data-wcs-fc"); p.removeAttribute("data-wcs-lf"); pkFiche(null);
  }
  function ficheScan(full) {
    const p = fichePanel(); if (WCSF && WCSF !== p) ficheOff(); if (!p) return;
    WCSF = p; if (!document.getElementById("wcx-site")) siteStyle(); if (full) WCSix = null;
    const de = document.documentElement, m = (el, v) => { if (el && el.getAttribute("data-wcs-f") !== v) el.setAttribute("data-wcs-f", v); }; if (!de.hasAttribute("data-wcs-fi")) de.setAttribute("data-wcs-fi", "");
    const T = p.querySelector('[role="tablist"]'); m(p, "panel"); m(T, "tabs"); for (const b of T.children) { const k = { Cadre: "cadre", "Marché": "mk", "Détails": "det" }[b.textContent.trim()]; if (k) m(b, k); } m(p.querySelector(':scope>button[aria-label="Fermer"]'), "x");
    const h = [...p.querySelectorAll("h3")].find(x => !x.closest(".wcx-in") && x.closest('[class*="glow-"]')), el = h && h.closest('[class*="glow-"]'); p.toggleAttribute("data-wcs-fc", !!el); p.toggleAttribute("data-wcs-lf", lefty());
    if (!el) { ficheBarreOff(); return pkFiche(null); } // onglet Marché : le site retire la carte
    m(el.parentNode, "carte"); const s = siteRead(el), mine = !!s && s.star != null, e = mine && siteEntry(s), o = e && e.id && DB[e.id]; // pas de bouton favori : carte d'un autre joueur
    if (o && !!o.starred !== s.star && !all().some(x => x.id !== o.id && dkey(x) === dkey(o))) { o.starred = s.star; saveCards(); } // l'étoile vient d'être touchée sur le site
    FSTAR = mine ? s.star : null; const cr = credSite(p), au = !mine && s ? entSite(s, p, s.t + s.r + s.a + s.d) : null; FCR = cr ? cr.u : null; siteDress(el, full, { big: true, other: !mine }); ficheInfos(p, m, o || au, cr, !o); if (!o && !au) ficheBarreOff(); pkFiche(o ? o.id : au ? "ench" : null, el, au || undefined); // carte d'un autre joueur : même écran, sans ce qui ne vaut que pour les siennes
  }
  /* onglet Détails : ce que nos blocs montrent déjà est masqué (catégorie, étiquettes du site, Q-Score / exemplaires / vues, lien Wikipédia, bandeau « Carte en favori »). Tout est revérifié à chaque passage :
     le site peut réutiliser un bloc pour autre chose (boutons vendre, défausser). Un bloc qui contient un de ces boutons n'est jamais masqué */
  /* « Texte de l'article : CC BY-SA » du site : le crédit passe en petit au bas de notre carte (Gabriel, 27/12), avec le même lien vers la licence */
  function credSite(p) {
    const x = [...p.querySelectorAll("p,div,span,small")].filter(x => !x.closest(".wcx-in,[data-wcs-card]") && /^Texte de l.article\s*:/.test(x.textContent.trim()) && x.textContent.length < 160 && !x.querySelector("button,input")).pop(); if (!x) return null;
    const a = x.querySelector('a[href*="creativecommons.org"]'); return { el: x, u: a ? a.href : "https://creativecommons.org/licenses/by-sa/4.0/deed.fr" };
  }
  const wishSite = p => [...p.querySelectorAll("button")].find(x => !x.closest(".wcx-in,[data-wcs-card]") && /liste de souhaits|à ma liste|de ma liste/i.test([x.getAttribute("aria-label"), x.title, x.textContent].join(" ")));
  let FCR = null; // lien de la licence du texte affiché, repris sur la ligne de « Signaler l'image »
  const entSite = (s, p, k) => { const E = siteEntry(s, true), w = [...p.querySelectorAll('a[href*="wikipedia.org/wiki/"]')].find(x => !x.closest(".wcx-in")); return Object.assign({}, E, { id: "ench", k, card: Object.assign({ q_score: null, pageviews: null }, E.card, { wikipedia_url: E.card.wikipedia_url || w && w.href || "" }) }); };
  function ficheInfos(p, m, o, cr, au) {
    const tx = x => x.textContent.trim(), ST = /^(Q-Score|Exemplaires|Vues)\b[^:]*:/, F = [...p.querySelectorAll("p,div,span,li")].filter(x => !x.closest(".wcx-in,[data-wcs-card]")), M = new Map(), non = /Vendre|Défausser|enchère|Signaler/i;
    if (o) {
      const q = F.filter(x => /^Q-Score\s*:/.test(tx(x))).pop(); let P = q; while (P && P !== p && P.children.length < 2) P = P.parentElement; if (P && P !== p && P.children.length > 1 && [...P.children].every(x => ST.test(tx(x)))) M.set(P, "vu");
      const l = p.querySelector("svg.lucide-lock"); let v = l && l.parentElement; while (v && v !== p && !tx(v)) v = v.parentElement; if (v && v !== p && /^Carte en favori/.test(tx(v)) && !v.querySelector("button,a,input")) M.set(v, "vu");
      const a = [...p.querySelectorAll('a[href*="wikipedia.org"]')].find(x => /^Voir l.article/.test(tx(x))); if (a && fl().acts.includes("art")) M.set(a, "vu");
      const i = p.querySelector('input[placeholder^="Ajouter une étiquette"]'), T = p.querySelector("h2"); let b = i; while (b && b.parentElement && b.parentElement !== p && !(T && b.parentElement.contains(T)) && !(q && b.parentElement.contains(q)) && !(a && b.parentElement.contains(a)) && !(FBAR && b.parentElement.contains(FBAR)) && !non.test(tx(b.parentElement))) b = b.parentElement; if (b) { M.set(b, "vu"); const t = b.previousElementSibling; if (t && /^étiquettes$/i.test(tx(t))) M.set(t, "vu"); }
      const c = o.card.category && F.find(x => !x.children.length && tx(x) === o.card.category); if (c) M.set(c, "vu");
    }
    if (cr && o) M.set(cr.el, "vu"); { const g = [...p.querySelectorAll("button,a")].find(x => !x.closest(".wcx-in,[data-wcs-card]") && /^Signaler l.image$/.test(tx(x))); if (g && o) M.set(g, "sig"); } { const w = wishSite(p); if (w) M.set(w, "wish"); }
    if (o && !au) { // boutons du site : Mettre aux enchères et Défausser
      const B = [...p.querySelectorAll("button")].filter(x => !x.closest(".wcx-in,[data-wcs-card]")), v = B.find(x => /^Mettre aux enchères$/.test(tx(x))), d = B.find(x => /^Défausser\b/.test(tx(x)));
      if (v) M.set(v, "sell"); if (d) M.set(d, "disc"); FGAIN = d ? (tx(d).match(/\+\s*\d+/) || [""])[0] : "";
    }
    for (const x of p.querySelectorAll("[data-wcs-f=sell],[data-wcs-f=disc],[data-wcs-f=wish],[data-wcs-f=sig]")) if (!M.has(x)) { x.removeAttribute("data-wcs-f"); x.removeAttribute("data-wcs-pose"); }
    for (const x of [...M.keys()]) { let P = x.parentElement; while (P && P !== p && !M.has(P) && !tx({ textContent: [...P.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("") }) && [...P.children].every(c => M.has(c)) && !P.contains(p.querySelector("[data-wcs-card]"))) { M.set(P, "nul"); P = P.parentElement; } } // bloc vidé : ni trait ni marge
    for (const x of p.querySelectorAll("[data-wcs-f=vu],[data-wcs-f=nul]")) if (!M.has(x)) x.removeAttribute("data-wcs-f");
    for (const [x, k] of M) m(x, k);
  }
  function siteScan(full) { zoneScan(full); try { ficheScan(full); } catch (e) { ficheOff(); } try { enchScan(full); } catch (e) { enchOff(); } try { navScan(); } catch (e) { navOff(); } try { profScan(full); } catch (e) { profOff(); } try { topScan(); actScan(); } catch (e) { topOff(); actOff(); } }
  function zoneScan(full) {
    if (!sensLocal.vu) { sensLocal.vu = 1; sensLocal(); } // « Contenu sensible » du site, une fois par chargement
    sitePage();
    const Z = siteZone(), k = Z ? Z[0] : "", de = document.documentElement;
    if (!Z || (WCS && WCS.z !== Z[1])) siteOff(); if (!Z) return;
    if (!document.getElementById("wcx-site")) siteStyle();
    const dk = k === "globale" ? "collection" : k; if (de.getAttribute("data-wcs") !== dk) de.setAttribute("data-wcs", dk); // même mise en forme que la Collection
    WCS = { k, z: Z[1] };
    if (de.style.getPropertyValue("--wcs-n") !== String(siteCols(k))) de.style.setProperty("--wcs-n", siteCols(k));
    de.toggleAttribute("data-wcs-g", lefty());
    if (full) WCSix = null; if (!WCSix) WCSix = siteIndex();
    markSite(k, Z[1]); try { dockScan(k, Z[1]); } catch (e) { dockOff(); } WCS.ami = k === "echange" ? amiTab(Z[1]) : "";
    const S = new Set(); // cartes : dans une case de la grille (collection) ou dans un bouton (choix des cartes)
    for (const h of Z[1].querySelectorAll("h3")) { if (h.closest(".wcx-in")) continue; const el = h.closest('[class*="glow-"]'), p = el && el.parentNode; if (k === "paquet") { if (el) S.add(el); continue; } if (k === "detail") { if (p) { S.add(el); siteMark(p, "grid"); } continue; } if (!p || (k === "echange" ? p.tagName !== "BUTTON" : k === "marche" ? p.getAttribute("data-wcs-el") !== "case" : !p.classList.contains("group"))) continue; S.add(el); if (k !== "marche") { const g = p.parentNode, a = g.previousElementSibling; siteMark(g, a && /^Sélectionnées/.test(a.textContent.trim()) ? "picked" : "grid"); } if (k !== "marche") siteMark(p, "case"); }
    if (WCS.ami) { const L = []; for (const el of S) { const x = siteRead(el); if (x) L.push(x); } amiSee(WCS.ami, L); }
    try { wvScan(k, Z[1], S); } catch (e) { wvOff(); }
    for (const el of S) try { siteDress(el, full); } catch (e) { const d = el.querySelector(":scope>.wcx-in"); if (d) d.remove(); el.removeAttribute("data-wcs-card"); }
    fabX();
  }
  /* ---------- page Échanges (0.42) : mise en forme seule, indépendante des fenêtres ouvertes par-dessus ----------
     data-wcs-p sur <html> = page ; data-wcs-t = rôle d'un élément reconnu ; data-wcs-rr = rareté d'une carte citée. Rien n'est déplacé dans la page. */
  const SITEPG = [["trades", /^\/trades\/?$/, "Échanges"], ["profile", /^\/profile(\/[^/]+)?\/?$/, "Mon Profil"], ["settings", /^\/settings\/?$/, ""]];
  let WCSP = "";
  function pageMarks(k, m, h1) {
    const M = new Map(), set = (el, v) => { if (el && !M.has(el)) M.set(el, v); }, txt = x => x.textContent.trim();
    const sub = h1.nextElementSibling || h1.parentNode.nextElementSibling; set(h1, "h1"); if (sub && sub.tagName === "P") set(sub, "sub");
    const TX = /^(Reçues|Envoyées|Historique)/, tb = [...m.querySelectorAll("button")].filter(b => TX.test(txt(b))), T = tb.length === 3 && tb.every(b => b.parentNode === tb[0].parentNode) && tb[0].parentNode;
    if (T) { set(T, "tabs"); tb.forEach((b, i) => set(b, "tab" + i)); }
    if (k === "settings") return setMarks(m, h1); if (k === "profile") profMarks(m, h1, set);
    if (k === "trades") {
      for (const b of m.querySelectorAll('button[aria-label^="Voir le détail"]')) {
        const F = b.closest(".card-frame"), L = b.children[1], mg = b.nextElementSibling; if (!F || b.children.length !== 2 || L.children.length !== 3 || !L.children[1].querySelector("svg")) continue; // structure inconnue : bloc laissé tel quel
        set(F, "tr"); set(b, "trb"); set(b.children[0], "trh"); set(L, "trl"); set(L.children[0], "trc"); set(L.children[1], "trx"); set(L.children[2], "trc");
        if (mg && /^Message/.test(mg.getAttribute("aria-label") || "")) set(mg, "msg");
        for (const s of L.querySelectorAll("span[title]")) { const x = txt(s).match(/^(C|PC|R|SR|UR|L)[^\p{L}\p{N}·]* · /u); if (x) { set(s, "cd"); if (s.getAttribute("data-wcs-rr") !== x[1]) s.setAttribute("data-wcs-rr", x[1]); } }
        const A = [...F.querySelectorAll("button")].filter(x => x !== b && x !== mg), R = { Accepter: "ok", "Contre-offre": "back", Refuser: "no" };
        if (A.length && A.every(x => R[txt(x)] && x.querySelector("svg") && x.parentNode === A[0].parentNode)) { set(A[0].parentNode, "acts"); for (const x of A) set(x, R[txt(x)]); }
      }
    }
    for (const x of document.querySelectorAll("[data-wcs-t]")) if (!M.has(x)) { x.removeAttribute("data-wcs-t"); x.removeAttribute("data-wcs-rr"); }
    for (const [x, v] of M) if (x.getAttribute("data-wcs-t") !== v) x.setAttribute("data-wcs-t", v);
  }
  function sitePage() {
    const g = !UI.off && SITEPG.find(x => x[1].test(location.pathname)), m = g && document.querySelector("main"), h1 = m && [...m.querySelectorAll("h1")].find(x => g[2] ? x.textContent.trim() === g[2] : setSecs(m).length), de = document.documentElement;
    if (!h1 || g[0] !== "settings") setOff();
    if (!h1) { if (WCSP) { WCSP = ""; de.removeAttribute("data-wcs-p"); if (!WCS) de.removeAttribute("data-wcs-g"); for (const x of document.querySelectorAll("[data-wcs-t]")) { x.removeAttribute("data-wcs-t"); x.removeAttribute("data-wcs-rr"); } } return; }
    if (!document.getElementById("wcx-site")) siteStyle();
    WCSP = g[0]; if (de.getAttribute("data-wcs-p") !== WCSP) de.setAttribute("data-wcs-p", WCSP); de.toggleAttribute("data-wcs-g", lefty()); pageMarks(WCSP, m, h1);
  }
  /* surveille la page tant qu'on est sur une page habillée : l'habillage est posé avant que le site n'affiche ses nouvelles cartes */
  const sitePath = () => !UI.off && (!!WCSF || !!fichePanel() || /^\/(collection|trades|marketplace|pulls|global-collection|settings|profile)(\/|$)/.test(location.pathname));
  function siteWatch() {
    if (!sitePath()) { if (WCSobs) { WCSobs.disconnect(); WCSobs = null; } return; }
    if (!WCSobs) { WCSobs = new MutationObserver(M => { if (WCSraf || (UI.open && !(WBACK && sheet)) || M.every(m => { const x = m.target.closest ? m.target : m.target.parentNode; return x && x.closest && x.closest('#wcx,.wcx-in,[data-wcs-el="fin"]'); })) return; WCSraf = requestAnimationFrame(() => { WCSraf = 0; siteScan(); }); }); WCSobs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-label", "src"] }); }
  }
  /* doré de WikiUI à la place du vert de WikiMasters, sur toutes les pages du site (la variable --color-accent du site) ; ✕ rend le vert */
  const siteGold = () => document.documentElement.toggleAttribute("data-wcs-or", !UI.off);
  function siteOff() {
    if (!WCS) return; WCS = null; dockOff(); wvOff();
    for (const x of document.querySelectorAll(".wcx-in")) { delete x.parentNode._wcs; x.remove(); }
    for (const a of ["data-wcs-card", "data-wcs-el", "data-wcs-r"]) for (const x of document.querySelectorAll(`[${a}]`)) { x.removeAttribute(a); x.style.removeProperty("--wcs-pt"); }
    for (const m of document.querySelectorAll("main")) m.style.removeProperty("--wcs-fb");
    document.documentElement.removeAttribute("data-wcs"); if (!WCSP) document.documentElement.removeAttribute("data-wcs-g"); document.documentElement.style.removeProperty("--wcs-n"); fabX();
  }
  /* les styles des cartes, recopiés pour nos vignettes posées dans la page : même force que dans WikiUI (:is garde le poids de #wcx) */
  function siteStyle() {
    // deux feuilles : la commune, lourde (police, dessins), écrite une seule fois ; celle du design, réécrite à chaque changement
    const nos = t => t.replace(/#wcx(?![\w-])/g, ":is(#wcx-0,.wcx-in)"), feuille = id => { let x = document.getElementById(id); if (!x) { x = document.createElement("style"); x.id = id; document.head.appendChild(x); } return x; };
    const base = feuille("wcx-site"), st = feuille("wcx-site-d"); if (!base.textContent) base.textContent = nos(CSS);
    const m = D.rad / 15 * 100; // arrondi des cartes de WikiUI, en % de la carte (5/7)
    st.textContent = nos(designCSS()) + `:is(#wcx-0,.wcx-in).wcx-in{position:absolute;inset:0;z-index:41;display:block}:is(#wcx-0,.wcx-in).wcx-in.wcx-fi{position:relative;inset:auto;z-index:auto}:is(#wcx-0,.wcx-in).wcx-in.wcx-dk{position:relative;inset:auto;z-index:auto;display:flex}:is(#wcx-0,.wcx-in).wcx-in:is(.wcx-vw,.wcx-tt){position:sticky;inset:var(--wcs-hs,0px) auto auto;z-index:30;display:block}:is(#wcx-0,.wcx-in).wcx-in.wcx-gb{position:static;display:contents}:is(#wcx-0,.wcx-in).wcx-in.wcx-dc{position:relative;inset:auto;z-index:auto;display:flex}html[data-wcs-al] :is(#wcx-0,.wcx-in).wcx-in.wcx-al{inset:auto 0 calc(100% + 6px);z-index:auto;display:flex}:is(#wcx-0,.wcx-in).wcx-in.wcx-sa{position:static;display:contents}:is(#wcx-0,.wcx-in).wcx-in:is(.wcx-set,.wcx-ps,.wcx-xv){position:relative;inset:auto;z-index:auto;display:block}:is(#wcx-0,.wcx-in).wcx-in.wcx-pk{inset:0 auto auto 50%;width:0;height:0;z-index:20}html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]){--wcs-rad:${m.toFixed(3)}% / ${(m * 5 / 7).toFixed(3)}%}` + RAR.map(r => `html[data-wcs] [data-wcs-r=${r}],html[data-wcs-p] [data-wcs-rr=${r}]{--rc:${rarLine(r)};--rg:${frameGrad(LK(r).cadre)};--rt:${rarInk(r)}}`).join("");
  }
  const amiBtn = () => WCS && WCS.ami && AMIS[WCS.ami] ? `<button class="mt" data-a="amiopen" data-v="${esc(WCS.ami)}" aria-label="Créer un thème d'après les étiquettes de ${esc(WCS.ami)}">${IC.book}</button>` : "";
  const siteBtn = () => WCS && WCS.k !== "paquet" && !DOCK && innerWidth < 500 && WCS.z.querySelector("[data-wcs-card]") ? `<button class="mt" data-a="sitecols" aria-label="Cartes de large dans ${SITEP[WCS.k]} : ${siteCols(WCS.k)}, toucher pour ${siteCols(WCS.k) === 2 ? 4 : 2}">${IC.dens(siteCols(WCS.k))}</button>${amiBtn()}` : amiBtn();
  let WCSdirty = false; const siteDirty = () => { WCSdirty = true; WVC = null; }; // collection, prix, réglages ou design changés
  setInterval(() => { if (!root || !dbReady || document.hidden) return; if (edOn) edSync(); siteGold(); if (UI.open && !(WBACK && sheet)) { WCSdirty = true; return; } siteWatch(); if (!WCS && !WCSP && !WCSF && !sitePath()) return; const f = WCSdirty; WCSdirty = false; siteScan(f); }, 500);
