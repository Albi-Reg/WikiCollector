  /* ---------- barre du bas des pages de WikiMasters (0.49) ----------
     Recherche, ☑ et ☰ en bas, comme dans Ma collection, sur toute page du site qui a un champ de recherche : Collection, Collection Globale, Marché (Parcourir), choix des cartes d'un échange. Téléphone seulement.
     C'est le VRAI bloc de recherche et de filtres du site : rien n'est déplacé dans la page, le CSS le range en dernier (order) et le colle en bas (sticky). ☰ (à nous, BARH) montre ou cache ses filtres.
     data-wcs-dk sur <html> = barre posée, data-wcs-bo = filtres ouverts ; data-wcs-d = rôle de chaque élément :
       page (conteneur), dock (le bloc), row (rangée intermédiaire, effacée : display contents), q (le champ), go (Rechercher), opt (filtres), wb (wikibidous offerts, toujours visibles), sel (Sélectionner), menu (liste ouverte, vers le haut).
     Bloc non reconnu = page laissée comme avant. */
  let BARH = null, DOCK = null; // DOCK : { S : zone qui défile, D : bloc, bar : barre de sélection du site, y0 }
  const dockOpen = on => { document.documentElement.toggleAttribute("data-wcs-bo", !!on); if (DOCK) { DOCK.y0 = DOCK.S.scrollTop; dockBtn(); dockCale(); } };
  function dockOff() {
    if (BARH) BARH.remove(); if (DOCK) for (const v of ["--wcs-db", "--wcs-dh"]) DOCK.S.style.removeProperty(v); DOCK = null;
    const de = document.documentElement; if (!de.hasAttribute("data-wcs-dk")) return;
    de.removeAttribute("data-wcs-dk"); de.removeAttribute("data-wcs-bo"); for (const x of document.querySelectorAll("[data-wcs-d]")) x.removeAttribute("data-wcs-d");
  }
  /* repère le bloc ; null s'il n'a pas la forme attendue */
  function dockFind(k, z) {
    if (innerWidth >= 500 || !["collection", "globale", "marche", "echange"].includes(k)) return null;
    const i = [...z.querySelectorAll('input[placeholder^="Rechercher"]')].find(x => !x.closest(".wcx-in")); if (!i) return null;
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
    if (!BARH) { BARH = document.createElement("div"); for (const [n, f, o] of HOSTL) BARH.addEventListener(n, f, o); for (const n of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"]) BARH.addEventListener(n, ev => ev.stopPropagation(), { passive: true }); }
    if (DOCK && DOCK.S !== S) { for (const v of ["--wcs-db", "--wcs-dh"]) DOCK.S.style.removeProperty(v); de.removeAttribute("data-wcs-bo"); }
    DOCK = { S, D, P, bar: k === "echange" ? null : document.querySelector('[data-wcs-el="selbar"]'), pan: k === "echange", y0: DOCK && DOCK.S === S ? DOCK.y0 : S.scrollTop };
    if (!S._wcd) { S._wcd = 1; S.addEventListener("scroll", () => { if (DOCK && DOCK.S === S && de.hasAttribute("data-wcs-bo") && Math.abs(S.scrollTop - DOCK.y0) > 60 && !DOCK.D.contains(document.activeElement)) dockOpen(false); }, { passive: true }); } // on repart voir les cartes : les filtres se referment
    dockBtn(!!F.sel); if (BARH.parentNode !== D) D.appendChild(BARH); dockCale();
  }
  /* un filtre du site est actif : ☰ doré */
  function dockActive() {
    const D = DOCK.D; return !!D.querySelector('[data-wcs-r]:not([class*="opacity-50"]),[aria-label="Retirer le filtre"]') || [...D.querySelectorAll("button")].some(b => { const t = b.textContent.trim(); return b.getAttribute("aria-label") === "Filtrer par étiquette" ? t !== "Toutes les étiquettes" : t === "Liste de souhaits" && !/opacity-[57]0/.test(b.className.replace(/hover:\S+/g, "")); });
  }
  function dockBtn(sel) {
    if (sel != null) BARH.toggleAttribute("data-sel", sel);
    const o = document.documentElement.hasAttribute("data-wcs-bo"), a = dockActive(), h = `<button class="ic${o || a ? " on" : ""}" data-a="sitedock" aria-expanded="${o}" aria-label="${o ? "Fermer les filtres" : "Tri et filtres" + (a ? ", un filtre est actif" : "")}">☰</button>`;
    BARH.className = "wcx-in wcx-dk" + (lefty() ? " lefty" : ""); if (BARH._h !== h) { BARH._h = h; BARH.innerHTML = h; }
  }
  /* hauteur : au-dessus de la barre du bas du site, de sa barre de sélection ou du clavier ; corrigée d'après la vraie place de la barre */
  function dockCale() {
    if (!DOCK || !DOCK.D.isConnected) return; const { S, D, P, bar, pan } = DOCK, pb = parseFloat(getComputedStyle(S).paddingBottom) || 0, H = Math.max(0, Math.floor(S.clientHeight - pb - (P.getBoundingClientRect().top - S.getBoundingClientRect().top + S.scrollTop))) + "px";
    if (S.style.getPropertyValue("--wcs-dh") !== H) S.style.setProperty("--wcs-dh", H); // peu de cartes : la page garde la hauteur de l'écran, la barre reste en bas
    const mx = S.scrollHeight - S.clientHeight; if ((mx > 160 && S.scrollTop > mx - 160)) return; // tout en bas, elle est à sa place dans la page
    const nav = !pan && [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6), r = bar && bar.getBoundingClientRect(), v = window.visualViewport, kb = v && innerHeight - v.height - v.offsetTop > 60 ? v.offsetTop + v.height : innerHeight;
    const y = Math.min(nav ? nav[1].top : innerHeight, r && r.height ? r.top : innerHeight, S.getBoundingClientRect().bottom, kb) - 8, o = parseFloat(S.style.getPropertyValue("--wcs-db")) || 0, d = Math.round(D.getBoundingClientRect().bottom - y);
    if (Math.abs(d) > 1) S.style.setProperty("--wcs-db", Math.max(-pb, o + d) + "px");
  }
  try { for (const n of ["resize", "scroll"]) window.visualViewport.addEventListener(n, () => dockCale()); } catch (_) {}
