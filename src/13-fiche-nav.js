  /* ---------- barre de retour ‹ Retour › (0.54) ----------
     Fiche du site (téléphone) et page d'une enchère. À la place du ✕ : le vrai bouton du site (Fermer, Retour au marché) est posé, invisible, sous « Retour ».
     ‹ › dans la fiche : le site n'a pas de « carte suivante », et il ignore les gestes simulés. Rien n'est donc simulé : la fenêtre du site est trouée sous chaque flèche (clip-path) et la vraie carte voisine de la grille est
     placée juste dessous (data-wcs-nx, position fixe). Le doigt touche donc cette carte, et le site ouvre sa fiche comme d'habitude. Avant d'ouvrir un trou, on vérifie que c'est bien cette carte que le doigt atteindra
     (elementFromPoint) ; sinon la flèche reste éteinte. Les boutons de la carte placée (favori) sont inertes. Seulement dans la Collection et la Collection Globale : ailleurs, toucher une carte peut faire autre chose que l'ouvrir.
     ‹ › sur une enchère : de simples liens vers les ventes voisines du Marché (ventesVues). */
  let NVC = null, NVY = null; // NVC : carte de la page touchée en dernier ; NVY : haut de la fiche au dernier placement
  document.addEventListener("click", ev => { const c = ev.target.closest && ev.target.closest("[data-wcs-card]"); if (c && !c.closest(".sheet-panel")) { NVC = c; setTimeout(navScan, 120); setTimeout(navScan, 450); } }, true);
  const navFixe = (el, q) => { // place el exactement sur q ; corrige l'écart si un bloc autour décale les positions fixes
    let x = q.left, y = q.top; for (let i = 0; i < 2; i++) { for (const [k, v] of [["--nx", x], ["--ny", y], ["--nw", q.width], ["--nh", q.height]]) topVar(el, k, Math.round(v * 10) / 10 + "px"); const r = el.getBoundingClientRect(), dx = q.left - r.left, dy = q.top - r.top; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return true; x += dx; y += dy; }
    const r = el.getBoundingClientRect(); return Math.abs(q.left - r.left) < 2 && Math.abs(q.top - r.top) < 2;
  };
  const navVars = el => { for (const k of ["--nx", "--ny", "--nw", "--nh"]) el.style.removeProperty(k); };
  function navLibre(el) { if (!el.hasAttribute("data-wcs-nx")) return; el.removeAttribute("data-wcs-nx"); navVars(el); const p = el.parentNode; if (p) { p.removeAttribute("data-wcs-nc"); p.style.removeProperty("--ncw"); p.style.removeProperty("--nch"); } }
  function navClair(garde) {
    for (const x of document.querySelectorAll("[data-wcs-nx]")) if (!garde || !garde.includes(x)) navLibre(x);
    for (const x of document.querySelectorAll("[data-wcs-no]")) x.removeAttribute("data-wcs-no"); for (const x of document.querySelectorAll("[data-wcs-nt0]")) { x.removeAttribute("data-wcs-nt0"); x.style.removeProperty("--nvt"); }
  }
  function navOff() {
    const de = document.documentElement; NVY = null; if (!de.hasAttribute("data-wcs-nv")) return; de.removeAttribute("data-wcs-nv"); navClair(); siteHost("wcx-nv").remove();
    for (const x of document.querySelectorAll("[data-wcs-nb]")) { x.removeAttribute("data-wcs-nb"); navVars(x); }
    for (const x of document.querySelectorAll('[data-wcs-f="x"]')) { x.style.removeProperty("--nvx"); x.style.removeProperty("--nvw"); }
  }
  function navBarre(mode, n, tot, g, d) { // g, d : lien, true (carte dessous) ou null (éteinte)
    const V = siteHost("wcx-nv"), f = (s, x, l) => typeof x === "string" ? `<a class="nvb" href="${esc(x)}" aria-label="${l}">${s}</a>` : `<span class="nvb${x ? "" : " no"}">${s}</span>`;
    const solo = !g && !d; // ni avant ni après : seulement le retour, côté pouce (Gabriel, 28/12)
    const h = solo ? `<span class="nvr">${IC.aback}</span>` : `${f("‹", g, "Vente précédente")}<span class="nvr">Retour${mode === "f" ? IC.adn : ""}${tot ? `<small>${n}/${tot}</small>` : ""}</span>${f("›", d, "Vente suivante")}`;
    const cl = "wcx-in wcx-nv" + (solo ? " solo" : "") + (lefty() ? " lefty" : ""); if (V.className !== cl) V.className = cl; if (V._h !== h) { V._h = h; V.innerHTML = h; } if (V.parentNode !== document.body) document.body.appendChild(V); V.style.opacity = ""; topAttr(document.documentElement, "data-wcs-nv", mode); return V;
  }
  function navScan() {
    if (UI.off || UI.open || !root || innerWidth >= 768) return navOff();
    if (WCSF) return navFiche(); if (ENCH) return navEnch(); navOff();
  }
  function navEnch() {
    const b = document.querySelector('[data-wcs-ep="back"]'); if (!b || FED) return navOff(); if (document.querySelector(".sheet-overlay")) return navOff();
    let L = []; try { L = JSON.parse(sessionStorage.getItem("wcx:ventes") || "[]"); } catch (_) {} const i = L.findIndex(x => x.replace(/[?#].*$|\/$/g, "").endsWith("/" + ENCH.id)), ok = x => typeof x === "string" && /^\/marketplace\/[^/]+$/.test(x) ? x : null;
    const nav = [...document.querySelectorAll("nav")].map(x => x.getBoundingClientRect()).find(r => r.height && r.top > innerHeight * .6), V = navBarre("e", i + 1, i < 0 ? 0 : L.length, i > 0 ? ok(L[i - 1]) : null, i >= 0 ? ok(L[i + 1]) : null);
    topVar(V, "--nvb", Math.round(innerHeight - (nav ? nav.top : innerHeight) + 6) + "px"); topAttr(b, "data-wcs-nb", ""); const q = V.querySelector(".nvr").getBoundingClientRect(), t = navFixe(b, q) && document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (!t || !b.contains(t)) navOff(); // le vrai bouton n'est pas sous le doigt : il reste à sa place, en haut
  }
  function navFiche() {
    const p = WCSF, x = p.querySelector(':scope>[data-wcs-f="x"]'), O = [...document.querySelectorAll(".sheet-overlay")].pop(), ov = p.closest(".sheet-overlay"); if (!x || FED || !ov || O !== ov) return navOff();
    if ([p, ov].some(e => e.getAnimations({ subtree: false }).some(a => a.playState === "running"))) { setTimeout(navScan, 90); return; }
    const de = document.documentElement, sur = WCS && (WCS.k === "collection" || WCS.k === "globale") && !de.hasAttribute("data-wcs-sm") && p.hasAttribute("data-wcs-fc"); let L = [], i = -1;
    if (sur) {
      L = [...WCS.z.querySelectorAll('[data-wcs-el="case"]>[data-wcs-card]')].map(e => [e, e.parentNode.getBoundingClientRect()]).filter(([, r]) => r.width > 20 && r.height > 20).sort((a, b) => Math.abs(a[1].top - b[1].top) > 8 ? a[1].top - b[1].top : a[1].left - b[1].left).map(a => a[0]);
      const c = p.querySelector('[class*="glow-"]'), s = c && siteRead(c), k = r => r && sKey(r.t, r.r, r.a, r.d), K = k(s); i = NVC && k(siteRead(NVC)) === K ? L.indexOf(NVC) : -1; if (i < 0 && K) i = L.findIndex(e => k(siteRead(e)) === K);
    }
    topAttr(de, "data-wcs-nv", "f"); const V = navBarre("f", i + 1, i < 0 ? 0 : L.length, i > 0, i >= 0 && i < L.length - 1), x0 = V.querySelector(".nvr").getBoundingClientRect(), x1 = (topVar(x, "--nvw", Math.round(x0.width) + "px"), x.getBoundingClientRect()); topVar(x, "--nvx", Math.round((parseFloat(x.style.getPropertyValue("--nvx")) || 0) + x0.left + x0.width / 2 - x1.left - x1.width / 2) + "px"); const xr = x.getBoundingClientRect(); topVar(V, "--nvb", Math.round(innerHeight - xr.bottom - 8) + "px"); NVY = p.getBoundingClientRect().top;
    const B = V.querySelectorAll(".nvb"), voisins = [i > 0 ? L[i - 1] : null, i >= 0 ? L[i + 1] || null : null], or = ov.getBoundingClientRect(), T = [];
    navClair(voisins.filter(Boolean));
    voisins.forEach((e, j) => {
      if (!e) return; const r = B[j].getBoundingClientRect(), q = { left: r.left + 2, top: r.top + 2, width: r.width - 4, height: r.height - 4 }, P = e.parentNode;
      if (!e.hasAttribute("data-wcs-nx")) { const c = P.getBoundingClientRect(); topVar(P, "--ncw", c.width + "px"); topVar(P, "--nch", c.height + "px"); P.setAttribute("data-wcs-nc", ""); e.setAttribute("data-wcs-nx", ""); }
      if (navFixe(e, q)) T.push([e, q, j]); else { navLibre(e); B[j].classList.add("no"); }
    });
    const trou = L => { const f = L.map(([, q]) => `M${q.left - or.left} ${q.top - or.top}h${q.width}v${q.height}h${-q.width}Z`).join(""); if (!f) { ov.removeAttribute("data-wcs-nt0"); return; } topVar(ov, "--nvt", `path(evenodd,"M0 0H${or.width}V${or.height}H0Z${f}")`); ov.setAttribute("data-wcs-nt0", ""); };
    if (!T.length) { V._h = ""; return; } trou(T);
    const bon = T.filter(([e, q, j]) => {
      for (const [fx, fy] of [[.5, .5], [.12, .12], [.88, .88], [.88, .12], [.12, .88]]) { let ok = false; for (let n = 0; n < 12; n++) { const t = document.elementFromPoint(q.left + q.width * fx, q.top + q.height * fy); if (!t) break; if (e.contains(t)) { ok = !t.closest("button,a") || t.closest("button,a").contains(e); break; } if (t.contains(e) || ov.contains(t) || root.contains(t)) break; t.setAttribute("data-wcs-no", ""); } if (!ok) { navLibre(e); B[j].classList.add("no"); V._h = ""; return false; } }
      return true; });
    if (bon.length < T.length) trou(bon);
  }
  /* fiche qu'on fait glisser au doigt : la barre s'efface, elle revient quand la fiche est posée */
  document.addEventListener("touchmove", () => { if (NVY == null || !WCSF || Math.abs(WCSF.getBoundingClientRect().top - NVY) < 5) return; siteHost("wcx-nv").style.opacity = "0"; navClair(); }, { capture: true, passive: true });
  document.addEventListener("touchend", () => { if (NVY != null) setTimeout(navScan, 350); }, { capture: true, passive: true });
