  /* ---------- en-tête collé en haut des pages du site, et action de page flottante (0.52) ----------
     Même bloc que la Collection (13-vues.js, .wcx-vw) sur le Marché, la Collection Globale et les Échanges : notre bloc .wcx-tt porte le verre et le titre ; les vrais onglets du site sont posés sur sa dernière ligne.
     data-wcs-tt sur <html> = bloc posé ; data-wcs-tp = conteneur de la page ; data-wcs-tb = onglets ; data-wcs-lb / data-wcs-nb = libellé court et nombre, dessinés par le CSS (le texte du site reste lu à voix haute).
     Choix des cartes : le haut de la fenêtre reste celui du site, passé par-dessus la zone qui défile. Page non reconnue = laissée telle quelle. */
  /* zone qui défile vraiment ; à défaut (page courte), la plus extérieure : un bloc à overflow-x caché a l'air de défiler sans le faire */
  const topScroll = (e, z) => { let l = null; for (; e && (!z || z.contains(e)) && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) { l = e; if (e.scrollHeight - e.clientHeight > 8) break; } return l; };
  const topAttr = (el, a, v) => { if (v == null) { if (el.hasAttribute(a)) el.removeAttribute(a); } else if (el.getAttribute(a) !== String(v)) el.setAttribute(a, v); };
  const topVar = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
  /* texte montré par le site : un libellé peut exister en deux versions, téléphone et ordinateur, dont une masquée (0.53). Lu une fois, puis gardé tant que le contenu ne change pas (nos libellés masquent ensuite l'original) */
  function topTxt(b) { const t = b.textContent; if (b._tt !== t) { const l = b.getAttribute("data-wcs-lb"); b.removeAttribute("data-wcs-lb"); const f = x => [...x.childNodes].map(y => y.nodeType === 3 ? y.data : y.nodeType === 1 && !y.classList.contains("wcx-in") && getComputedStyle(y).display !== "none" ? f(y) : "").join(""); b._tv = f(b).replace(/\s+/g, " ").trim(); b._tt = t; if (l != null) b.setAttribute("data-wcs-lb", l); } return b._tv; }
  /* 0.58 : le bloc est fixé à l'écran, comme la Navbar ; « collé » (sticky) ne tenait pas sur le vrai site.
     TOPF = conteneur tenu par l'en-tête ; data-wcs-tf sur <html> ; data-wcs-tq sur le conteneur, dont le ::before garde la place. Si un parent a un transform (dockFix refuse), on reste en « collé » */
  let TOPF = null;
  function topFixe(V, P, S) {
    const de = document.documentElement; if (TOPF && TOPF !== P) topLache(); dockFix(S, V); if (!de.hasAttribute("data-wcs-fx")) return topLache();
    const sr = S.getBoundingClientRect(); TOPF = P; topAttr(P, "data-wcs-tq", ""); topAttr(de, "data-wcs-tf", "");
    topVar(de, "--wcs-f0", Math.max(0, Math.round(sr.top)) + "px"); topVar(de, "--wcs-f1", Math.max(0, Math.round(sr.left)) + "px"); topVar(de, "--wcs-f2", Math.max(0, Math.round(innerWidth - sr.left - S.clientWidth)) + "px"); topVar(de, "--wcs-fh", V.offsetHeight + "px"); jokSuit(); jokCale();
  }
  /* 0.58.1 : indicateur « tirer pour actualiser » du site (carte joker). Il part du haut de la zone qui défile, donc par-dessus l'en-tête : on le descend sous le bloc (CSS, propriété translate, qui s'ajoute au transform du site).
     Structure jamais vue : reconnu à sa place (voisin d'un parent de la page, centré, en haut, une image, ni bouton ni titre). data-wcs-jk = 1 page tirée, 0 au repos (caché). Pas reconnu = laissé tel quel */
  let JOK = null; const JOKO = new MutationObserver(() => { if (!TOPF) return; if (!PULL) for (let e = TOPF; e && e !== document.body; e = e.parentElement) if (/translate/.test(e.style.transform)) { topScan(); break; } jokCale(); });
  let JOKC = null; // blocs observés
  function jokCherche() {
    const c = topScroll(TOPF) || TOPF, R = c.getBoundingClientRect(), y0 = Math.max(0, R.top);
    for (let e = TOPF; e && e !== document.documentElement; e = e.parentElement) for (const x of e.children) {
      if (x.contains(TOPF) || x === root || /^(HEADER|NAV|SCRIPT|STYLE)$/.test(x.tagName) || x.classList.contains("wcx-in") || x.closest("#wcx")) continue;
      if (!x.matches("img,svg") && !x.querySelector("img,svg") || x.querySelector("button,a,input,h1,h2,h3,.wcx-in") || x.textContent.trim().length > 24) continue;
      const g = getComputedStyle(x), r = x.getBoundingClientRect(); if (!/absolute|fixed/.test(g.position) && !x.style.transform && !x.style.height && !x.style.opacity) continue;
      if (r.width && r.height <= 160 && Math.abs(r.left + r.width / 2 - R.left - R.width / 2) < 40 && r.top > y0 - 130 && r.top < y0 + 130) return x;
    }
    return null;
  }
  function jokCale() {
    if (!TOPF) return; const t = !!PULL && parseFloat(PULL.style.getPropertyValue("--wcs-pull")) > 0;
    if (JOK && !JOK.isConnected) JOK = null; if (!JOK) JOK = jokCherche(); if (JOK) topAttr(JOK, "data-wcs-jk", t ? "1" : "0");
  }
  function jokSuit() { // le site peut n'ajouter l'indicateur qu'au moment du geste
    const L = []; for (let e = TOPF; e && e !== document.documentElement; e = e.parentElement) L.push(e); if (JOKC && JOKC.length === L.length && L.every((e, i) => e === JOKC[i])) return;
    JOKO.disconnect(); for (const e of L) JOKO.observe(e, { childList: true, attributes: true, attributeFilter: ["style"] }); JOKC = L;
  }
  function jokOff() { JOKO.disconnect(); JOKC = null; if (JOK) JOK.removeAttribute("data-wcs-jk"); JOK = null; }
  function topLache() { const de = document.documentElement; if (!TOPF) return; jokOff(); TOPF.removeAttribute("data-wcs-tq"); TOPF = null; de.removeAttribute("data-wcs-tf"); for (const v of ["--wcs-f0", "--wcs-f1", "--wcs-f2", "--wcs-fh"]) de.style.removeProperty(v); if (!DOCK && !ACT) dockUnfix(); }
  /* place du bloc : toute la largeur de la zone qui défile, titre 8 px sous ◈ WikiUI, à la même hauteur sur toutes les pages */
  function topCale(V, P, S) {
    topFixe(V, P, S); const fb = root.querySelector(".fabs"), sr = S.getBoundingClientRect(), pr = P.getBoundingClientRect(), cp = getComputedStyle(P), y = Math.round(pr.top + (parseFloat(cp.paddingTop) || 0) - sr.top + S.scrollTop), h = fb ? Math.round(fb.getBoundingClientRect().bottom - Math.max(0, sr.top) + 8) : 44; if (PULL && parseFloat(PULL.style.getPropertyValue("--wcs-pull")) || y < 0) return;
    topVar(V, "--wcs-hl", Math.round(sr.left - pr.left - (parseFloat(cp.paddingLeft) || 0)) + "px"); topVar(V, "--wcs-hr", Math.round(pr.right - (parseFloat(cp.paddingRight) || 0) - sr.left - S.clientWidth) + "px");
    topVar(V, "--wcs-ht", y + "px"); topVar(P, "--wcs-ht", y + "px"); topVar(V, "--wcs-hp", Math.max(8, h) + "px"); topVar(V, "--wcs-hs", "-" + (parseFloat(getComputedStyle(S).paddingTop) || 0) + "px");
  }
  /* libellés courts : « Mes ventes (2/5) » → Ventes 2/5 ; Gagnées et Historique sans nombre */
  function topLabels(T, nb) {
    for (const b of T.children) { const m = topTxt(b).match(/^(?:Mes )?([\p{L}-]+)\s*\(?\s*([\d\s\u202f]+(?:\/\s*\d+)?)?\s*\)?$/u); if (!m) { topAttr(b, "data-wcs-lb", null); topAttr(b, "data-wcs-nb", null); continue; }
      const l = m[1][0].toUpperCase() + m[1].slice(1), n = nb && m[2] && !/^(Gagnées|Historique)$/.test(l) ? m[2].replace(/\s/g, "") : ""; topAttr(b, "data-wcs-lb", l); topAttr(b, "data-wcs-nb", n || null); }
  }
  let TOPM = []; // éléments repérés au dernier passage
  function topOff() { const de = document.documentElement; if (TOPF && !TOPF.querySelector(":scope>.wcx-vw")) topLache(); if (!TOPM.length && !de.hasAttribute("data-wcs-tt")) return; de.removeAttribute("data-wcs-tt"); siteHost("wcx-tt").remove(); siteHost("wcx-xv").remove(); for (const a of ["tp", "tb", "lb", "nb", "ti", "th"]) for (const x of document.querySelectorAll(`[data-wcs-${a}]`)) x.removeAttribute("data-wcs-" + a); for (const x of TOPM) for (const v of ["--wcs-tt", "--wcs-rc", "--wcs-hl", "--wcs-hr"]) x.style.removeProperty(v); TOPM = []; }
  function topScan() {
    if (UI.off || innerWidth >= 500) return topOff();
    const Z = WCS && siteZone(), k = Z ? Z[0] : ""; if (k === "echange") return topEchange(Z[1]);
    let P = null, T = null, title = "";
    if (k === "marche" || k === "globale") { const t = Z[1].querySelector('[data-wcs-el="titre"]'); P = t && t.parentNode; T = P && k === "marche" ? [...P.children].find(x => x.getAttribute("data-wcs-el") === "tabs") : null; title = k === "marche" ? "Marché" : "Collection Globale"; }
    else if (WCSP === "trades" && (!Z || k === "detail")) { const m = document.querySelector("main"), h = m && m.querySelector('[data-wcs-t="h1"]'); T = m && m.querySelector('[data-wcs-t="tabs"]'); P = T && T.parentNode; if (!h || !P || !P.contains(h) || h.parentNode === P) P = null; title = "Échanges"; if (P) for (let e = h.parentNode; e !== P; e = e.parentNode) topAttr(e, "data-wcs-th", ""); }
    else if (WCSP === "profile" && !Z) { P = document.querySelector('[data-wcs-t="prof"]'); title = "Profil"; }
    const S = P && topScroll(P); if (!S || P === S && k) return topOff();
    const de = document.documentElement, V = siteHost("wcx-tt"), h = `<div class="hd"><div class="tt"><b>${title}</b></div></div>${T ? '<div class="rsv"></div>' : ""}`; if (V.className !== "wcx-in wcx-tt") V.className = "wcx-in wcx-tt"; V.setAttribute("aria-hidden", "true"); if (V._h !== h) { V._h = h; V.innerHTML = h; }
    for (const [a, el] of [["tp", P], ["tb", T]]) for (const x of document.querySelectorAll(`[data-wcs-${a}]`)) if (x !== el) x.removeAttribute("data-wcs-" + a);
    topAttr(P, "data-wcs-tp", ""); if (T) { topAttr(T, "data-wcs-tb", ""); topLabels(T, true); } topAttr(de, "data-wcs-tt", ""); if (V.parentNode !== P) P.appendChild(V); TOPM = [P]; topCale(V, P, S); for (const v of ["--wcs-hl", "--wcs-hr"]) topVar(P, v, V.style.getPropertyValue(v));
    if (T) topVar(P, "--wcs-tt", Math.round(V.offsetHeight - T.offsetHeight - (parseFloat(getComputedStyle(S).paddingTop) || 0)) + "px");
  }
  /* Choix des cartes : titre court ; les deux vrais onglets, en sélecteur à droite du titre, avec le nombre de cartes choisies */
  function topEchange(z) {
    const q = v => z.querySelector(`[data-wcs-el="${v}"]`), H = q("head"), T = q("tabs"), B = q("body"), R = z.querySelector('[data-wcs-el^="recap"]'), t = H && H.querySelector("h2"); if (!H || !T || !B || !t || T.children.length !== 2 || B.parentNode !== z || T.parentNode !== z) return topOff();
    siteHost("wcx-tt").remove(); topAttr(t, "data-wcs-ti", /^Contre/.test(t.textContent.trim()) ? "Contre-offre" : "Échanger");
    const N = R ? [...R.querySelectorAll("span")].map(x => x.textContent.trim().match(/^[^:]+ : (\d+) cartes?/)).filter(Boolean).map(m => m[1]) : [];
    [...T.children].forEach((b, i) => { topAttr(b, "data-wcs-lb", i ? topTxt(b).replace(/^Cartes de /, "") : "Mes cartes"); topAttr(b, "data-wcs-nb", N.length === 2 ? N[i] : null); });
    const rc = R && R.offsetHeight || 0, xv = xvPut(z, T, B); TOPM = [z]; topAttr(document.documentElement, "data-wcs-tt", "e"); topVar(z, "--wcs-rc", rc + "px"); topVar(z, "--wcs-tt", H.offsetHeight + rc + xv + "px"); topAttr(H, "data-wcs-xr", xv ? "" : null);
  }
  /* action de page (data-wcs-ac) : le vrai bouton du site, fixe en bas côté pouce. Rien ne l'entoure de fixe (barre du bas, fenêtre) ; si la page ne s'y prête pas, il reste à sa place */
  let ACT = null;
  function actOff() { if (!ACT) return; ACT.removeAttribute("data-wcs-ac"); document.documentElement.removeAttribute("data-wcs-ac"); document.documentElement.style.removeProperty("--wcs-ab"); ACT = null; if (!DOCK && !TOPF) dockUnfix(); }
  function actScan() {
    const de = document.documentElement, m = !UI.off && innerWidth < 500 && WCSP === "trades" && !siteZone() && de.hasAttribute("data-wcs-tt") && document.querySelector("main"), b = m && [...m.querySelectorAll("button,a")].find(x => !x.closest(".wcx-in,.card-frame,[data-wcs-tb]") && /^\+?\s*(Échanger|Proposer un échange)$/.test(topTxt(x))), S = b && topScroll(b.parentNode); if (!S) return actOff();
    if (ACT && ACT !== b) actOff(); dockFix(S, b); if (!de.hasAttribute("data-wcs-fx")) return actOff();
    ACT = b; topAttr(b, "data-wcs-ac", ""); topAttr(de, "data-wcs-ac", ""); const nav = [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6); topVar(de, "--wcs-ab", Math.round(innerHeight - (nav ? nav[1].top : innerHeight) + 12) + "px");
  }
