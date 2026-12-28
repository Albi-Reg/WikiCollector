  /* ---------- la Navbar : barre du bas des pages de WikiMasters (0.49, réunie en 0.57) ----------
     Une seule barre, ✕ toujours au bout côté pouce. data-wcs-ov sur <html> = panneau ouvert (☰ ou « Aller à ») : loupe et sélection s'effacent, › glisse à leur place, ☰ devient ✕. Transitions en CSS seul. Celle d'une carte : 13-fiche-nav.js, même forme.
     Recherche, ☑ et ☰ en bas, comme dans Ma collection, sur toute page du site qui a un champ de recherche : Collection, Collection Globale, Marché (Parcourir), choix des cartes d'un échange. Téléphone seulement.
     C'est le VRAI bloc de recherche et de filtres du site : rien n'est déplacé dans la page, le CSS le range en dernier (order) et le colle en bas (sticky). ☰ (à nous, BARH) montre ou cache ses filtres.
     data-wcs-dk sur <html> = barre posée, data-wcs-bo = filtres ouverts ; data-wcs-d = rôle de chaque élément :
       page (conteneur), dock (le bloc), row (rangée intermédiaire, effacée : display contents), q (le champ), go (Rechercher), opt (filtres), wb (wikibidous offerts, toujours visibles), sel (Sélectionner), menu (liste ouverte, vers le haut).
     data-wcs-fx sur <html> = barre fixe à l'écran (position fixed), donc immobile quand on tire la page ou qu'elle rebondit. Pour ça, aucun bloc autour d'elle ne doit avoir de transform (dockFix) ; sinon, et dans un échange, elle reste collée en bas (sticky).
     Bloc non reconnu = page laissée comme avant. */
  /* élément à nous posé dans une page du site, avec les mêmes écouteurs que #wcx ; ses gestes ne remontent pas au site */
  const SITEH = [];
  function siteHost(cls) {
    let h = SITEH.find(x => x._c === cls); if (h) return h; h = hote(); h._c = cls; SITEH.push(h); return h;
  }
  let BARH = null, DOCK = null; // DOCK : { S : zone qui défile, D : bloc, bar : barre de sélection du site, y0 }
  const dockSaisie = () => !!DOCK && DOCK.D.contains(document.activeElement) && !document.activeElement.closest(".wcx-dk"); // on écrit ou on choisit dans la barre (☰ seul ne compte pas)
  const dockOpen = on => { document.documentElement.toggleAttribute("data-wcs-bo", !!on); if (DOCK) { DOCK.y0 = DOCK.S.scrollTop; dockBtn(); dockCale(); dockListe(); } };
  /* barre fixe : le bloc que le site fait glisser (tirer pour actualiser : transform translateY dans son style) glisse par « top » à la place, au même rythme ; les autres transform et animations autour de la barre sont coupés */
  let PULL = null; const PULLO = new MutationObserver(() => dockPull());
  function dockPull() {
    if (!PULL) return; const t = (PULL.style.transform.match(/translate(?:Y|3d)?\(([^)]*)\)/) || [])[1] || "0", y = parseFloat(/,/.test(t) ? t.split(",")[1] : t) || 0, tr = (PULL.style.transition.match(/^(?:transform|all)\s+(.+)$/) || [])[1];
    const a = y ? y + "px" : "0px", b = tr ? "top " + tr : "none"; if (PULL.style.getPropertyValue("--wcs-pull") !== a) PULL.style.setProperty("--wcs-pull", a); if (PULL.style.getPropertyValue("--wcs-pullt") !== b) PULL.style.setProperty("--wcs-pullt", b);
  }
  function dockUnfix() { PULLO.disconnect(); if (PULL) { PULL.style.removeProperty("--wcs-pull"); PULL.style.removeProperty("--wcs-pullt"); } PULL = null; document.documentElement.removeAttribute("data-wcs-fx"); for (const x of document.querySelectorAll("[data-wcs-nt]")) x.removeAttribute("data-wcs-nt"); }
  function dockFix(S, D) {
    const cale = c => c.transform !== "none" || /transform|filter/.test(c.willChange) || c.filter !== "none" || (c.perspective || "none") !== "none", de = document.documentElement; let pl = null; const nt = [];
    for (let e = S; e && e !== de; e = e.parentElement) if (cale(getComputedStyle(e))) return dockUnfix();
    for (let e = D.parentElement; e && e !== S; e = e.parentElement) if (/translate/.test(e.style.transform)) pl = e; else if (e.hasAttribute("data-wcs-nt") || cale(getComputedStyle(e))) nt.push(e);
    if (pl !== PULL) { dockUnfix(); PULL = pl; if (pl) { dockPull(); PULLO.observe(pl, { attributes: true, attributeFilter: ["style"] }); } }
    if (pl && pl.getAttribute("data-wcs-nt") !== "pull") pl.setAttribute("data-wcs-nt", "pull"); for (const e of nt) if (!e.hasAttribute("data-wcs-nt")) e.setAttribute("data-wcs-nt", "");
    if (!de.hasAttribute("data-wcs-fx")) de.setAttribute("data-wcs-fx", "");
  }
  /* recherche repliée en loupe (barre avec pages) : c'est le vrai champ du site, rétréci ; le toucher l'ouvre sur toute la barre (data-wcs-q), ✕ rend la barre. data-wcs-qa : une recherche est active */
  const dockQ = () => { const de = document.documentElement; return de.hasAttribute("data-wcs-pg") && de.hasAttribute("data-wcs-q"); };
  function dockQset(on) { document.documentElement.toggleAttribute("data-wcs-q", !!on); if (on) { dockOpen(false); alSet(false); } else if (DOCK && DOCK.D.contains(document.activeElement)) document.activeElement.blur(); if (DOCK) dockBtn(); }
  document.addEventListener("focusin", ev => { if (DOCK && document.documentElement.hasAttribute("data-wcs-pg") && ev.target.tagName === "INPUT" && ev.target.closest('[data-wcs-d="q"]')) dockQset(true); }, true);
  /* « Aller à » (groupes d'une vue) : premier toucher sur le numéro = notre liste ; liste ouverte, ou vue sans groupes = le bouton « Aller à la page… » du site */
  const alSet = on => { document.documentElement.toggleAttribute("data-wcs-al", !!on); dockBtn(); };
  document.addEventListener("click", ev => { const x = ev.target.closest && ev.target.closest("[data-wcs-np]"), de = document.documentElement; if (!x || !DOCK || x.tagName !== "BUTTON") return; if (de.hasAttribute("data-wcs-al") || !de.hasAttribute("data-wcs-wg")) { alSet(false); return; } ev.preventDefault(); ev.stopImmediatePropagation(); haptic(); dockOpen(false); alSet(true); }, true);
  /* largeur des cartes dans ☰ (Marché, Collection Globale, échange) ; dans la Collection, elle est dans le panneau de WikiUI */
  let DCOL = null;
  function dockCols(k) {
    if (k === "collection") { if (DCOL) DCOL.remove(); return; }
    if (!DCOL) DCOL = hote();
    const n = siteCols(k), h = `<span>Cartes par ligne</span><div class="dens">${[1, 2, 3, 4].map(c => `<button class="${n === c ? "on" : ""}" data-a="sitecols" data-v="${c}" aria-label="${c} par ligne" aria-pressed="${n === c}">${IC.dens(c)}</button>`).join("")}</div>`;
    if (DCOL.className !== "wcx-in wcx-dc") DCOL.className = "wcx-in wcx-dc"; if (DCOL._h !== h) { DCOL._h = h; DCOL.innerHTML = h; } if (DCOL.parentNode !== DOCK.D) DOCK.D.appendChild(DCOL);
  }
  /* pages : la vraie rangée ‹ Page 1 / 202 › du site, posée dans la barre (data-wcs-pp : bas = celle qu'on garde, non = masquée). Une seule page : aucune. Seulement quand la barre est fixe ; sinon elles restent où le site les met. */
  function dockPages(z) {
    const de = document.documentElement, L = z && de.hasAttribute("data-wcs-fx") ? [...z.querySelectorAll('[data-wcs-el^="pager"]')] : [], i = z && DOCK && DOCK.D.querySelector('[data-wcs-d="q"]'), v = i && (i.tagName === "INPUT" ? i : i.querySelector("input")); if (L.length && L[0].querySelector("input") && L[0].hasAttribute("data-wcs-pp")) return; // saisie d'un numéro de page par le site
    const m = L.length && L[0].textContent.replace(/\s/g, "").match(/Page(\d+)\/(\d+)/), bas = m && (+m[2] > 1 || de.hasAttribute("data-wcs-wg")) ? L[0] : null;
    for (const x of document.querySelectorAll("[data-wcs-pp]")) if (!m || !L.includes(x)) x.removeAttribute("data-wcs-pp");
    if (m) for (const x of L) { const v = x === bas ? "bas" : "non"; if (x.getAttribute("data-wcs-pp") !== v) x.setAttribute("data-wcs-pp", v); }
    const qa = !!(v && v.value.trim()); if (de.hasAttribute("data-wcs-qa") !== qa) de.toggleAttribute("data-wcs-qa", qa);
    const nb = bas && [...bas.children].find(x => /^Page/.test(x.textContent.trim())); if (nb && nb.getAttribute("data-wcs-np") !== m[1] + " / " + m[2]) nb.setAttribute("data-wcs-np", m[1] + " / " + m[2]);
    for (const x of document.querySelectorAll("[data-wcs-np]")) if (x !== nb) x.removeAttribute("data-wcs-np");
    if (de.hasAttribute("data-wcs-pg") !== !!bas) de.toggleAttribute("data-wcs-pg", !!bas);
  }
  function dockOff() {
    selOff(); dockUnfix(); dockPages(null); mbOff(); if (DCOL) DCOL.remove(); for (const a of ["q", "qa", "al", "ov"]) document.documentElement.removeAttribute("data-wcs-" + a);
    if (BARH) BARH.remove(); if (DOCK) for (const v of ["--wcs-db", "--wcs-dh"]) DOCK.S.style.removeProperty(v); DOCK = null;
    const de = document.documentElement; if (!de.hasAttribute("data-wcs-dk")) return;
    de.removeAttribute("data-wcs-dk"); de.removeAttribute("data-wcs-bo"); for (const x of document.querySelectorAll("[data-wcs-d]")) x.removeAttribute("data-wcs-d"); dockListe(); de.style.removeProperty("--wcs-lb");
  }
  /* Ventes, Enchères, Gagnées, Historique (0.53) : le site n'y a pas de recherche. MB = la nôtre, de même forme que la sienne pour servir de barre du bas ; elle cache les cartes affichées dont le titre ne correspond pas, sans rien demander */
  let MB = null;
  function mbPut(z) {
    const t = z.querySelector('[data-wcs-el="titre"]'), P = t && t.parentNode, V = P && [...P.querySelectorAll('[data-wcs-el="vente"]')]; if (!P || !V.length) return null;
    if (!MB) { MB = document.createElement("div"); MB.className = "wcx-mb"; MB.innerHTML = '<div class="relative"><input type="search" placeholder="Rechercher une carte…" aria-label="Filtrer les cartes affichées par titre" autocomplete="off"></div><button type="button" disabled hidden>Rechercher</button>'; const i = MB.querySelector("input"); for (const n of ["input", "change", "keydown", "keyup", "click"]) MB.addEventListener(n, ev => { if (!ev.target.closest(".wcx-in")) ev.stopPropagation(); if (n === "input") mbFiltre(P0()); if (n === "keydown" && ev.key === "Enter") i.blur(); }); }
    if (MB.parentNode !== P) { MB.querySelector("input").value = ""; P.appendChild(MB); } const o = [...P.querySelector('[data-wcs-el="tabs"]')?.children || []].findIndex(x => /border-b-2/.test(x.className)); if (MB._o !== o) { MB._o = o; MB.querySelector("input").value = ""; } // un onglet, une recherche
    mbFiltre(P); return MB.querySelector("input");
  }
  const P0 = () => MB && MB.parentNode;
  function mbFiltre(P) { if (!P) return; const q = norm(MB.querySelector("input").value.trim()); for (const a of P.querySelectorAll('[data-wcs-el="vente"]')) { const h = [...a.querySelectorAll("h3")].find(x => !x.closest(".wcx-in")), non = !!(q && h && !norm(h.textContent).includes(q)), c = a.parentNode; if (c.hasAttribute("data-wcs-nf") !== non) c.toggleAttribute("data-wcs-nf", non); } }
  function mbOff() { if (MB && MB.isConnected) MB.remove(); for (const x of document.querySelectorAll("[data-wcs-nf]")) x.removeAttribute("data-wcs-nf"); }
  /* repère le bloc ; null s'il n'a pas la forme attendue */
  function dockFind(k, z) {
    if (innerWidth >= 500 || !["collection", "globale", "marche", "echange"].includes(k)) return null;
    const i = [...z.querySelectorAll('input[placeholder^="Rechercher"]')].find(x => !x.closest(".wcx-in,.wcx-mb")) || (k === "marche" ? mbPut(z) : null); if (!i) { mbOff(); return null; } if (!i.closest(".wcx-mb")) mbOff();
    let S = i.parentNode; while (S && S !== document.body && !/auto|scroll/.test(getComputedStyle(S).overflowY)) S = S.parentNode; if (!S || S === document.body || !z.contains(S)) return null;
    const t = k !== "echange" && z.querySelector('[data-wcs-el="titre"]'), P = k === "echange" ? [...S.children].find(x => x.contains(i)) : t && t.parentNode, D = P && P !== i && [...P.children].find(x => x.contains(i));
    if (!D || D === i || P.children.length < 2 || !D.querySelector("button,select") || D.querySelector('h1,h2,[class*="glow-"]')) return null;
    return { S, P, D, i, sel: t && t.querySelector('[data-wcs-el="sel"]') };
  }
  function dockScan(k, z) {
    const F = dockFind(k, z); if (!F) return dockOff();
    const { S, P, D, i } = F, M = new Map([[P, "page"], [D, "dock"]]), q = i.parentNode !== D && i.parentNode.classList.contains("relative") ? i.parentNode : i, R = [D], tx = x => x.textContent.trim();
    if (F.sel) M.set(F.sel, "sel"); M.set(q, "q");
    for (let e = q.parentNode; e !== D; e = e.parentNode) { M.set(e, "row"); R.push(e); }
    for (const r of R) for (const x of r.children) if (!M.has(x) && !x.classList.contains("wcx-in")) {
      if ([x, ...x.querySelectorAll("span,p,label,h3,h4")].some(y => /^Wikibidous que /.test(tx(y)))) M.set(x, "wb");
      else if (x.tagName === "BUTTON" && tx(x) === "Rechercher") M.set(x, "go");
      else if (/^(BUTTON|SELECT)$/.test(x.tagName) || x.querySelector("button,select")) M.set(x, "opt");
    }
    for (const b of D.querySelectorAll("button")) { const m = b.nextElementSibling; if (m && !m.closest(".wcx-in") && !M.has(m) && m.tagName !== "BUTTON" && m.querySelector("button,[role=option],li") && getComputedStyle(m).position === "absolute") M.set(m, "menu"); } // liste ouverte
    for (const x of document.querySelectorAll("[data-wcs-d]")) if (!M.has(x)) x.removeAttribute("data-wcs-d");
    for (const [x, v] of M) if (x.getAttribute("data-wcs-d") !== v) x.setAttribute("data-wcs-d", v);
    const de = document.documentElement; if (!de.hasAttribute("data-wcs-dk")) de.setAttribute("data-wcs-dk", "");
    if (!BARH) BARH = hote();
    if (DOCK && DOCK.S !== S) { for (const v of ["--wcs-db", "--wcs-dh"]) DOCK.S.style.removeProperty(v); de.removeAttribute("data-wcs-bo"); }
    DOCK = { S, D, P, bar: k === "echange" || document.documentElement.matches("[data-wcs-sb],[data-wcs-fx][data-wcs-sm]") ? null : document.querySelector('[data-wcs-el="selbar"]'), pan: k === "echange", y0: DOCK && DOCK.S === S ? DOCK.y0 : S.scrollTop };
    if (k === "echange") dockUnfix(); else dockFix(S, D); dockPages(z); dockCols(k);
    if (!S._wcd) { S._wcd = 1; S.addEventListener("scroll", () => { if (DOCK && DOCK.S === S && de.hasAttribute("data-wcs-bo") && Math.abs(S.scrollTop - DOCK.y0) > 60 && !dockSaisie()) dockOpen(false); if (DOCK && DOCK.S === S && Math.abs(S.scrollTop - DOCK.y0) > 60) { alSet(false); if (de.hasAttribute("data-wcs-q") && !dockSaisie()) dockQset(false); } }, { passive: true }); } // on repart voir les cartes : les filtres se referment
    dockBtn(!!F.sel); if (BARH.parentNode !== D) D.appendChild(BARH); dockCale(); dockListe(); selScan(F.sel);
  }
  /* sélection (0.51) : une seule barre. Celle du site prend la place de la nôtre : nombre, Page, Actions, ✕. Ce sont ses VRAIS boutons, mis en forme par le CSS (data-wcs-s) ; à nous, seulement le nombre et « Actions », qui montre les autres au-dessus (data-wcs-sa), par deux : étiquettes, favoris, puis page et Défausser (0.51.1 ; « Désélectionner la page » remplace « Tout sélectionner » quand toute la page est prise).
     data-wcs-sm = mode Sélectionner ; data-wcs-sb = barre reconnue. Un bouton inconnu ou autre chose dedans (liste, champ) : barre du site laissée telle quelle, posée au-dessus de la nôtre (data-wcs-su). */
  const SELX = /^((Tout )?(dé)?sélectionner|Étiqueter|Retirer|Mettre en favori|Ajouter|Défausser)/i;
  function selScan(sel) {
    const de = document.documentElement, on = !!sel && /^Quitter/.test(sel.textContent.trim()), bar = on && de.hasAttribute("data-wcs-fx") ? document.querySelector('[data-wcs-el="selbar"]') : null; if (de.hasAttribute("data-wcs-sm") !== on) de.toggleAttribute("data-wcs-sm", on);
    const B = bar ? [...bar.querySelectorAll("button")].filter(x => !x.closest(".wcx-in")) : [], N = bar && [...bar.childNodes].filter(x => !(x.classList && x.classList.contains("wcx-in"))).map(x => x.textContent).join(" ").match(/(\d[\d\s\u202f]*)cartes? sélectionnée/);
    if (!N || B.length < 2 || !B.every(b => SELX.test(b.textContent.trim() || b.getAttribute("aria-label") || "")) || bar.querySelector("input,select,textarea,[role=listbox],[role=menu],[role=dialog]")) { selOff(on); if (de.hasAttribute("data-wcs-su") !== !!bar) de.toggleAttribute("data-wcs-su", !!bar); return; }
    de.removeAttribute("data-wcs-su");
    const M = new Map([[bar, "bar"]]); for (const b of B) { const t = b.textContent.trim() || b.getAttribute("aria-label"); M.set(b, /sélectionner/i.test(t) ? "page" : /^Défausser/i.test(t) ? "dz" : /favori/i.test(t) ? "fav" : "act"); if (/^Tout sél/i.test(t) || !/sélectionner/i.test(t)) b.removeAttribute("data-wcs-on"); else if (!b.hasAttribute("data-wcs-on")) b.setAttribute("data-wcs-on", ""); for (let e = b.parentNode; e !== bar; e = e.parentNode) M.set(e, "row"); }
    for (const e of bar.querySelectorAll("*")) if (!M.has(e) && !e.closest(".wcx-in") && M.has(e.parentNode) && !B.includes(e.parentNode)) M.set(e, "txt");
    for (const x of document.querySelectorAll("[data-wcs-s]")) if (!M.has(x)) x.removeAttribute("data-wcs-s"); for (const [x, v] of M) if (x.getAttribute("data-wcs-s") !== v) x.setAttribute("data-wcs-s", v);
    if (!de.hasAttribute("data-wcs-sb")) { de.setAttribute("data-wcs-sb", ""); dockOpen(false); alSet(false); de.removeAttribute("data-wcs-q"); DOCK.bar = null; dockCale(); }
    const hid = [...document.querySelectorAll("[data-wcs-gf]")].filter(x => x.querySelector(':scope>[class*="ring-4"]')).length, h = siteHost("wcx-sa"), n = +N[1].replace(/\D/g, ""), o = de.hasAttribute("data-wcs-sa"), t = `<i class="br"></i><span class="sn"><b>${nf(n)}</b> ${hid ? `dont ${nf(hid)} repliée${hid > 1 ? "s" : ""}` : `choisie${n > 1 ? "s" : ""}`}</span><button class="btn" data-a="siteacts" aria-expanded="${o}">Actions</button>${wvReste(n)}${n && WCS && WCS.k === "collection" ? `<button class="btn ghost vt fp" data-a="wvq">₩ Ajouter à la file de prix</button>` : ""}`; h.className = "wcx-in wcx-sa"; if (h._h !== t) { h._h = t; h.innerHTML = t; } if (h.parentNode !== bar) bar.appendChild(h);
    const y = DOCK.D.getBoundingClientRect().bottom, v = parseFloat(de.style.getPropertyValue("--wcs-sb")) || 0, d = Math.round(bar.getBoundingClientRect().bottom - y); if (Math.abs(d) > 1) de.style.setProperty("--wcs-sb", v + d + "px"); // même place que notre barre
  }
  function selOff(on) { const de = document.documentElement; if (!on) for (const a of ["sm", "su"]) de.removeAttribute("data-wcs-" + a); if (!de.hasAttribute("data-wcs-sb")) return; for (const a of ["sb", "sa"]) de.removeAttribute("data-wcs-" + a); siteHost("wcx-sa").remove(); for (const x of document.querySelectorAll("[data-wcs-s]")) x.removeAttribute("data-wcs-s"); }
  /* ✕ d'une fenêtre du site (0.51) : son vrai bouton Fermer, en bas, côté pouce ; --wcs-xb corrige sa hauteur d'après sa vraie place */
  function croixCale(p, x, foot) {
    if (!x || innerWidth >= 500) return; const f = foot && foot.querySelector("button"), y = f ? f.getBoundingClientRect().bottom : p.getBoundingClientRect().bottom - 14; if (p.getAnimations({ subtree: false }).length) return;
    const r = x.getBoundingClientRect(), o = parseFloat(x.style.getPropertyValue("--wcs-xb")) || 0, d = Math.round(r.bottom - y); if (Math.abs(d) > 1) x.style.setProperty("--wcs-xb", o + d + "px");
  }
  /* liste d'étiquettes ou de tri ouverte : le site l'accroche à <body>, sous son bouton, donc sous son menu ; on la cale au-dessus de la barre (repère data-wcs-ls), seulement si elle appartient à un bouton de la barre */
  function dockListe() {
    for (const u of document.querySelectorAll("body>ul[role=listbox]")) { const b = document.getElementById(u.getAttribute("aria-labelledby") || ""), on = !!(b && DOCK && DOCK.D.contains(b)); if (u.hasAttribute("data-wcs-ls") !== on) u.toggleAttribute("data-wcs-ls", on); }
    if (DOCK) { const h = Math.round(innerHeight - DOCK.D.getBoundingClientRect().top + 6) + "px", s = document.documentElement.style; if (s.getPropertyValue("--wcs-lb") !== h) s.setProperty("--wcs-lb", h); }
  }
  /* un filtre du site est actif : ☰ doré */
  function dockActive() {
    const D = DOCK.D; if (document.documentElement.hasAttribute("data-wcs-ow")) return !!(UI.wv && UI.wv.d); // Collection : nos filtres
    return !!D.querySelector('[data-wcs-r]:not([class*="opacity-50"]),[aria-label="Retirer le filtre"]') || [...D.querySelectorAll("button")].some(b => { const t = b.textContent.trim(); return b.getAttribute("aria-label") === "Filtrer par étiquette" ? t !== "Toutes les étiquettes" : t === "Liste de souhaits" && !/opacity-[57]0/.test(b.className.replace(/hover:\S+/g, "")); });
  }
  function dockBtn(sel) {
    if (!BARH || !DOCK) return; if (sel != null) BARH.toggleAttribute("data-sel", sel);
    const de = document.documentElement, q = dockQ(), al = de.hasAttribute("data-wcs-al"), o = al || de.hasAttribute("data-wcs-bo") || !!(WBACK && sheet), a = dockActive();
    if (!BARH.firstChild) BARH.innerHTML = `<button class="ic" data-a="sitedock"><i>${IC.menu}</i><i>${IC.x}</i></button>`; const b = BARH.firstChild, on = a && !o && !q;
    BARH.className = "wcx-in wcx-dk" + (lefty() ? " lefty" : ""); BARH.toggleAttribute("data-x", o || q); if (b.classList.contains("on") !== on) b.classList.toggle("on", on);
    topAttr(b, "aria-expanded", String(o)); topAttr(b, "aria-label", q ? "Fermer la recherche" : al ? "Fermer Aller à" : o ? "Fermer les filtres" : "Tri et filtres" + (a ? ", un filtre est actif" : "")); if (de.hasAttribute("data-wcs-ov") !== o) de.toggleAttribute("data-wcs-ov", o);
  }
  /* hauteur : au-dessus de la barre du bas du site, de sa barre de sélection ou du clavier ; corrigée d'après la vraie place de la barre */
  function dockCale() {
    if (!DOCK || !DOCK.D.isConnected) return; const { S, D, P, bar, pan } = DOCK, pb = parseFloat(getComputedStyle(S).paddingBottom) || 0, H = Math.max(0, Math.floor(S.clientHeight - pb - (P.getBoundingClientRect().top - S.getBoundingClientRect().top + S.scrollTop))) + "px";
    const fx = document.documentElement.hasAttribute("data-wcs-fx"), glisse = PULL && (parseFloat(PULL.style.getPropertyValue("--wcs-pull")) || PULL.getBoundingClientRect().top - S.getBoundingClientRect().top + S.scrollTop > (parseFloat(getComputedStyle(S).paddingTop) || 0) + 1);
    if (!glisse && S.style.getPropertyValue("--wcs-dh") !== H) S.style.setProperty("--wcs-dh", H); // peu de cartes : la page garde la hauteur de l'écran, la barre reste en bas
    const mx = S.scrollHeight - S.clientHeight; if (!fx && mx > 160 && S.scrollTop > mx - 160) return; // tout en bas, elle est à sa place dans la page
    const nav = !pan && [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6), r = bar && bar.getBoundingClientRect(), v = window.visualViewport, kb = v && innerHeight - v.height - v.offsetTop > 60 ? v.offsetTop + v.height : innerHeight;
    const y = Math.min(nav ? nav[1].top : innerHeight, r && r.height ? r.top : innerHeight, S.getBoundingClientRect().bottom, kb) - 8, o = parseFloat(S.style.getPropertyValue("--wcs-db")) || 0, d = Math.round(D.getBoundingClientRect().bottom - y);
    if (Math.abs(d) > 1) S.style.setProperty("--wcs-db", Math.max(-pb, o + d) + "px");
  }
  try { for (const n of ["resize", "scroll"]) window.visualViewport.addEventListener(n, () => dockCale()); } catch (_) {}
