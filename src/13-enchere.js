  /* ---------- page d'une enchère du site, /marketplace/{id} (0.54) ----------
     Même structure que la fiche : colonnes, notre carte, barre d'action (UI.fea), puis les vrais blocs de prix et de mise du site, et la barre de retour (13-fiche-nav.js).
     data-wcs-ec sur <html> ; data-wcs-ep = rôle d'un élément : page, back, sig, h1, wiki, vend, info, mise, hist. data-wcs-f = mk / wish / carte / vu, comme dans la fiche.
     « Miser » n'est jamais déplacé ni touché. Ce qui n'est pas reconnu reste tel quel (jamais vu : sa propre enchère, enchère où l'on mène, enchère terminée). */
  let ENCH = null; // { P : conteneur commun, w : colonne de la carte, el : la carte, id }
  const enchId = () => (location.pathname.match(/^\/marketplace\/([^/]+)\/?$/) || [])[1] || "";
  function enchOff() {
    const de = document.documentElement; if (!ENCH && !de.hasAttribute("data-wcs-ec")) return; de.removeAttribute("data-wcs-ec"); const el = ENCH && ENCH.el; ENCH = null;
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
    const hs = [...m.querySelectorAll("h3")].find(x => !x.closest(".wcx-in") && x.closest('[class*="glow-"]')), el = hs && hs.closest('[class*="glow-"]'), h1 = m.querySelector("h1"), s = el && siteRead(el); if (!s || !h1 || h1.textContent.trim() !== s.t) return enchOff(); // la page a changé d'adresse mais montre encore la liste : on attend
    if (!document.getElementById("wcx-site")) siteStyle(); if (full) WCSix = null;
    let P = el.parentNode; while (P !== m && !P.contains(h1)) P = P.parentNode;
    let c = el; while (c.parentNode !== P && [...c.parentNode.children].filter(x => !x.classList.contains("wcx-in")).length < 2) c = c.parentNode;
    if (ENCH && (ENCH.el !== el || ENCH.id !== id)) enchOff(); ENCH = { P, w: c.parentNode, el, id };
    const tx = x => x.textContent.replace(/\s+/g, " ").trim(), hors = x => !x.closest(".wcx-in,[data-wcs-card]"), Q = q => [...m.querySelectorAll(q)].filter(hors), M = new Map(), F = new Map(), pose = (x, v, N) => { if (x && !(N || M).has(x)) (N || M).set(x, v); };
    pose(P, "page"); pose(Q("a,button").find(x => /^←?\s*Retour au marché$/.test(tx(x))), "back"); pose(Q("a,button").find(x => /^Signaler l.image$/.test(tx(x))), "sig"); pose(h1, "h1");
    const wk = Q('a[href*="wikipedia.org"]').find(x => /\/wiki\//.test(x.href)); if (wk && !tx(wk)) pose(wk, "wiki");
    const v = Q("p,div,span").filter(x => /^(Mis en vente|Vendu) par /.test(tx(x)) && tx(x).length < 80).pop(); pose(v, "vend");
    for (const f of Q(".card-frame")) { if (f.parentElement.closest(".card-frame") || f.contains(el)) continue; const t = tx(f); if (f.querySelector('input[aria-label="Montant de la mise"]') || /Votre solde/.test(t)) pose(f, "mise"); else if (/Temps restant/.test(t)) pose(f, "info"); }
    const mk = Q("button,a").find(x => x.querySelector("svg.lucide-chart-line") || /Vue du marché/.test((x.getAttribute("aria-label") || "") + x.title + tx(x))), ws = wishSite(m), cr = credSite(m); pose(mk, "mk", F); pose(ws, "wish", F); if (cr) pose(cr.el, "vu", F); pose(el.parentNode, "carte", F);
    const tp = Q("p,span,div").filter(x => tx(x) === "Temps restant").pop(); if (tp) siteMark(tp.parentNode, "fin"); // compte à rebours : ne relance pas l'habillage chaque seconde
    for (const [a, N] of [["ep", M], ["f", F]]) { for (const x of m.querySelectorAll(`[data-wcs-${a}]`)) if (!N.has(x)) x.removeAttribute("data-wcs-" + a); for (const [x, k] of N) topAttr(x, "data-wcs-" + a, k); }
    for (const x of m.querySelectorAll("[data-wcs-ew]")) if (x !== ENCH.w) x.removeAttribute("data-wcs-ew"); topAttr(ENCH.w, "data-wcs-ew", ""); topAttr(document.documentElement, "data-wcs-ec", "");
    siteDress(el, full, { big: true, other: true, cr: cr ? cr.u : "https://creativecommons.org/licenses/by-sa/4.0/deed.fr" });
    const o = all().find(x => x.card.wikipedia_title === s.t && rarOf(x) === s.r), E = o ? null : siteEntry(s, true); // déjà à soi, même rareté : les étiquettes de la colonne sont celles de son propre exemplaire
    if (o) pkFiche(o.id, el); else pkFiche("ench", el, Object.assign({}, E, { id: "ench", k: id, card: Object.assign({ q_score: null, pageviews: null }, E.card, { wikipedia_url: E.card.wikipedia_url || wk && wk.href || "" }) }));
  }
  /* boutons sans objet sur cette carte : retirés de la barre (l'agencement choisi reste enregistré) */
  const enchBtn = (h, e) => { const non = c => { h = h.replace(new RegExp(`<(button|a) class="ib ${c}[" ][^>]*>.*?</\\1>`), ""); }; if (!e.card.wikipedia_url) non("art"); if (!e.card.id) non("pw"); if (PKP.ent) non("tgb\" data-a=\"pkall"); return h; };
