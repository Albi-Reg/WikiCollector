  /* ---------- page d'une enchère du site, /marketplace/{id} (0.54) ----------
     Même structure que la fiche : colonnes, notre carte, barre d'action (la même que dans la fiche), puis les vrais blocs de prix et de mise du site, et la barre de retour (13-fiche-nav.js).
     data-wcs-ec sur <html> ; data-wcs-ep = rôle d'un élément : page, back, h1, wiki, vend, info, mise, hist. data-wcs-f = mk / wish / carte / vu, comme dans la fiche.
     0.57 : un seul bloc : Vendu par, Mise de départ s'il n'y a pas de mise, Temps restant, puis les mises lues dans l'historique du site (la plus haute = prix actuel).
     « Miser » n'est jamais déplacé ni touché. Ce qui n'est pas reconnu reste tel quel (jamais vu : sa propre enchère, enchère où l'on mène, enchère terminée). */
  /* historique des mises, lu dans la page ; null si une seule ligne n'est pas comprise : la page garde alors ses deux blocs */
  function enchMises(m, evite) {
    const tx = x => x.textContent.replace(/\s+/g, " ").trim(), D = /\d{1,2}(?:er)? \S+ (?:\d{4} )?à \d{1,2}[:h]\d{2}/, h = [...m.querySelectorAll("h2,h3,h4,p,div")].filter(x => !x.closest(".wcx-in") && /^Historique des mises ?\(\d+\)$/.test(tx(x))).pop(); if (!h) return null;
    const n = +tx(h).match(/\((\d+)\)/)[1]; let B = h.parentNode; if (evite.some(x => x && B.contains(x))) return null; if (!n) return { B, L: [] };
    const dates = [...B.querySelectorAll("*")].filter(x => !x.closest(".wcx-in") && D.test(tx(x)) && ![...x.children].some(c => D.test(tx(c)))); if (dates.length !== n) return null; const L = [];
    for (const d of dates) { let r = d; while (r.parentNode !== B && !r.parentNode.contains(h) && dates.filter(x => r.parentNode.contains(x)).length === 1) r = r.parentNode;
      const T = []; for (const w = document.createTreeWalker(r, 4); w.nextNode();) { const t = w.currentNode.data.replace(/\s+/g, " ").trim(); if (t && !d.contains(w.currentNode)) T.push(t); } const p = T.filter(t => /^\d[\d\s]*( ?(wb|w|wikibidous))?$/i.test(t)).pop(), nom = T[0]; if (!p || !nom || nom === p) return null; const a = r.querySelector('a[href^="/profile/"]'); L.push({ nom, d: tx(d).match(D)[0], p: +p.replace(/\D/g, ""), u: a && a.getAttribute("href") }); }
    return { B, L: L.sort((a, b) => b.p - a.p) };
  }
  function enchBloc(m, info, vend, mise, M, pose, tp) {
    const E = siteHost("wcx-eh"), V = siteHost("wcx-ev"), non = () => { for (const x of [E, V]) if (x.isConnected) x.remove(); }, tx = x => x.textContent.replace(/\s+/g, " ").trim(), H = info && tp && info.contains(tp) && enchMises(m, [info, vend, mise]), v = vend && tx(vend).match(/^(?:Mis en vente|Vendu) par (.+)$/); if (!H || !v) return non();
    const ligne = x => { while (x !== info && tx(x).length < 15) x = x.parentNode; return x === info ? null : x; }, R = [ligne(tp)]; if (!R[0]) return non(); // rangée du temps restant, gardée telle quelle
    if (!H.L.length) { const d = [...info.querySelectorAll("p,span,div")].filter(x => tx(x) === "Mise de départ").pop(), l = d && ligne(d); if (!l || l.contains(R[0]) || R[0].contains(l)) return non(); R.unshift(l); }
    for (const x of R) { pose(x, "col"); for (let e = x.parentNode; e !== info; e = e.parentNode) pose(e, "plat"); }
    for (const e of [info, ...info.querySelectorAll("*")]) if (e === info || M.get(e) === "plat") for (const x of e.children) if (!M.has(x) && !x.classList.contains("wcx-in")) pose(x, "cache");
    pose(H.B, "hist"); M.set(vend, "cache"); const a = vend.querySelector('a[href^="/profile/"]'), lien = (n, u) => u ? `<a href="${esc(u)}">${esc(n)}</a>` : esc(n), met = (X, c, h) => { X.className = "wcx-in " + c; if (X._h !== h) { X._h = h; X.innerHTML = h; } if (X.parentNode !== info) info.appendChild(X); };
    met(V, "wcx-ev", `<span>Vendu par</span><b>${lien(v[1], a && a.getAttribute("href"))}</b>`); if (!H.L.length) { if (E.isConnected) E.remove(); return; }
    met(E, "wcx-eh", H.L.map((x, i) => `<div${i ? "" : ' class="on"'}><span class="n">${lien(x.nom, x.u)}</span><small>${esc(x.d)}</small><b>${nf(x.p)} W</b></div>`).join(""));
  }
  let ENCH = null; // { P : conteneur commun, w : colonne de la carte, el : la carte, id }
  const enchId = () => (location.pathname.match(/^\/marketplace\/([^/]+)\/?$/) || [])[1] || "";
  function enchOff() {
    const de = document.documentElement; if (!ENCH && !de.hasAttribute("data-wcs-ec")) return; de.removeAttribute("data-wcs-ec"); const el = ENCH && ENCH.el; ENCH = null; siteHost("wcx-eh").remove(); siteHost("wcx-ev").remove();
    for (const x of document.querySelectorAll('[data-wcs-ep="info"],[data-wcs-ep="mise"]')) x.style.removeProperty("--ecg");
    for (const a of ["ep", "ew"]) for (const x of document.querySelectorAll(`[data-wcs-${a}]`)) x.removeAttribute("data-wcs-" + a);
    if (!WCSF) { for (const x of document.querySelectorAll("[data-wcs-f]")) x.removeAttribute("data-wcs-f"); if (PKP && PKP.fi) pkFiche(null); ficheBarreOff(); }
    if (el && el.isConnected) { const d = el.querySelector(":scope>.wcx-in"); if (d) d.remove(); el.removeAttribute("data-wcs-card"); delete el._wcs; }
  }
  /* ventes affichées sur le Marché, dans leur ordre : elles servent à ‹ › (gardées dans cet onglet seulement) */
  function ventesVues() {
    if (!WCS || WCS.k !== "marche") return; const L = [...new Set([...WCS.z.querySelectorAll('a[data-wcs-el="vente"]')].map(a => a.getAttribute("href")))]; if (!L.length) return;
    try { const j = JSON.stringify(L); if (sessionStorage.getItem("wcx:ventes") !== j) sessionStorage.setItem("wcx:ventes", j); } catch (_) {}
  }
  function enchScan(full) {
    ventesVues(); const id = !UI.off && enchId(), m = id && document.querySelector("main"); if (!m) return enchOff(); if (fichePanel()) return;
    const hs = [...m.querySelectorAll("h3")].find(x => !x.closest(".wcx-in") && x.closest('[class*="glow-"]')), el = hs && hs.closest('[class*="glow-"]'), h1 = m.querySelector("h1"), s = el && siteRead(el); if (!s || !h1 || h1.textContent.replace(/[^\p{L}\p{N})!?.»"]+$/u, "").trim() !== s.t.replace(/[^\p{L}\p{N})!?.»"]+$/u, "").trim()) return enchOff(); // la page a changé d'adresse mais montre encore la liste : on attend
    if (!document.getElementById("wcx-site")) siteStyle(); if (full) WCSix = null;
    let P = el.parentNode; while (P !== m && !P.contains(h1)) P = P.parentNode;
    let c = el; while (c.parentNode !== P && [...c.parentNode.children].filter(x => !x.classList.contains("wcx-in")).length < 2) c = c.parentNode;
    if (ENCH && (ENCH.el !== el || ENCH.id !== id)) enchOff(); ENCH = { P, w: c.parentNode, el, id };
    const tx = x => x.textContent.replace(/\s+/g, " ").trim(), hors = x => !x.closest(".wcx-in,[data-wcs-card]"), Q = q => [...m.querySelectorAll(q)].filter(hors), M = new Map(), F = new Map(), pose = (x, v, N) => { if (x && !(N || M).has(x)) (N || M).set(x, v); };
    pose(P, "page"); pose(Q("a,button").find(x => /^←?\s*Retour au marché$/.test(tx(x))), "back"); pose(Q("a,button").find(x => /^Signaler l.image$/.test(tx(x))), "sig", F); pose(h1, "h1");
    const wk = Q('a[href*="wikipedia.org"]').find(x => /\/wiki\//.test(x.href)); if (wk && !tx(wk)) pose(wk, "wiki");
    const v = Q("p,div,span").filter(x => /^(Mis en vente|Vendu) par /.test(tx(x)) && tx(x).length < 80).pop(); pose(v, "vend");
    for (const f of Q(".card-frame")) { if (f.parentElement.closest(".card-frame") || f.contains(el)) continue; const t = tx(f); if (f.querySelector('input[aria-label="Montant de la mise"]') || /Votre solde/.test(t)) pose(f, "mise"); else if (/Temps restant/.test(t)) pose(f, "info"); }
    const mk = Q("button,a").find(x => x.querySelector("svg.lucide-chart-line") || /Vue du marché/.test((x.getAttribute("aria-label") || "") + x.title + tx(x))), ws = wishSite(m), cr = credSite(m); pose(mk, "mk", F); pose(ws, "wish", F); if (cr) pose(cr.el, "vu", F); pose(el.parentNode, "carte", F);
    const tp = Q("p,span,div").filter(x => tx(x) === "Temps restant").pop(); if (tp) siteMark(tp.parentNode, "fin"); // compte à rebours : ne relance pas l'habillage chaque seconde
    { const el = k => ([...M].find(([, v]) => v === k) || [])[0], mi = el("mise"), b = mi && [...mi.querySelectorAll("button")].find(x => /^Miser/.test(tx(x))); enchBloc(m, el("info"), el("vend"), mi, M, pose, tp); if (b && b.parentNode !== mi && b.parentNode.querySelector("input")) pose(b.parentNode, "mrow"); }
    for (const [a, N] of [["ep", M], ["f", F]]) { for (const x of m.querySelectorAll(`[data-wcs-${a}]`)) if (!N.has(x)) x.removeAttribute("data-wcs-" + a); for (const [x, k] of N) topAttr(x, "data-wcs-" + a, k); }
    for (const x of m.querySelectorAll("[data-wcs-ew]")) if (x !== ENCH.w) x.removeAttribute("data-wcs-ew"); topAttr(ENCH.w, "data-wcs-ew", ""); topAttr(document.documentElement, "data-wcs-ec", lefty() ? "g" : "");
    FCR = cr ? cr.u : "https://creativecommons.org/licenses/by-sa/4.0/deed.fr"; siteDress(el, full, { big: true, other: true });
    const o = all().find(x => x.card.wikipedia_title === s.t && rarOf(x) === s.r); // déjà à soi, même rareté : les étiquettes de la colonne sont celles de son propre exemplaire
    if (o) pkFiche(o.id, el); else pkFiche("ench", el, entSite(s, m, id));
    if (innerWidth < 500 && FBAR && FBAR.isConnected) { // vides laissés par le site sous la carte et sous la ligne du crédit : ce qui suit remonte
      const colle = (x, haut) => { const y = parseFloat(x.style.getPropertyValue("--ecg")) || 0, d = Math.round(x.getBoundingClientRect().top - y - haut.getBoundingClientRect().bottom) - 6; topVar(x, "--ecg", (d > 2 && d < 200 ? -d : 0) + "px"); }, nf = m.querySelector('[data-wcs-ep="info"]'), mi = m.querySelector('[data-wcs-ep="mise"]');
      colle(FBAR, el); if (nf && FBAR.compareDocumentPosition(nf) & 4) colle(nf, FBAR); if (nf && mi && nf.compareDocumentPosition(mi) & 4) colle(mi, nf); ficheCale(); }
  }
  /* boutons sans objet sur cette carte : retirés de la barre (l'agencement choisi reste enregistré) */
  const enchBtn = (h, e) => { const non = c => { h = h.replace(new RegExp(`<(button|a) class="ib ${c}[" ][^>]*>.*?</\\1>`), ""); }; if (!e.card.wikipedia_url) non("art"); if (!e.card.id) non("pw"); return h; };
