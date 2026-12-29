  /* ---------- panneau Design des cartes / mode développeur ---------- */
  /* chemins des réglages : Z.x taille affichée, T.x typo, F.x fond, R.x cadre (dans l'apparence de dRar, en brouillon) ; sinon réglage commun, enregistré tout de suite */
  const lkPart = (L, a) => a === "R" ? L.cadre : a === "F" ? L.fond : a === "T" ? L.typo : a === "Z" ? L[dSize] : null;
  let dFin = ""; // finition en cours de réglage ; vide = la rareté dRar
  const EL = () => mixLook(LK(dRar), dFin && FK(dFin)); // apparence complète affichée dans l'aperçu
  function getD(p) { const [a, b] = p.split("."), o = b && lkPart(EL(), a); if (o) return o[b]; if (b && D[a] && typeof D[a] === "object") return D[a][b]; return D[a]; }
  /* modifier l'apparence de la rareté affichée : toujours dans un brouillon ; revenu à l'identique, il disparaît */
  function edit(fn) {
    if (dFin) { // finition : on n'y garde que ce qui vient d'être changé, le reste continue de suivre la rareté
      const a = EL(), b = clone(a), f = finBy(dFin), F = clone(FDR[dFin] || f.look); fn(b);
      for (const z of ["big", "mini"]) for (const k of new Set([...Object.keys(a[z]), ...Object.keys(b[z])])) if (k !== "frame" && !same(a[z][k], b[z][k])) (F[z] = F[z] || {})[k] = b[z][k] === undefined ? false : b[z][k];
      for (const k of ["typo", "fond"]) if (!same(a[k], b[k])) F[k] = b[k];
      if (same(F, f.look)) delete FDR[dFin]; else { FDR[dFin] = F; DRN = true; }
      saveFDR(); applyDesignSoon(); edPatch(); return;
    }
    const L = DR[dRar] || clone(D.look[dRar]); fn(L);
    if (same(L, D.look[dRar])) delete DR[dRar]; else { DR[dRar] = L; DRN = true; }
    saveDR(); applyDesignSoon(); edPatch();
  }
  function dset(p, v, t) {
    if (t === "n") v = +v; else if (t === "b") v = v === true || v === "true";
    const [a, b] = p.split(".");
    if (b && "RFTZ".includes(a)) { edit(L => { lkPart(L, a)[b] = v; if (a === "T") L.typo.preset = ""; }); return; }
    if (b && D[a] && typeof D[a] === "object") D[a][b] = v; else D[a] = v;
    saveDesign(); applyDesignSoon();
  }
  /* un réglage de l'éditeur ne redessine que l'éditeur, sur place (0.58.2) : ni les étiquettes, ni les thèmes, ni le reste de la page */
  const EDL = new Set(["dimg", "dset", "dtab", "dpre", "dpref", "dsize", "drar", "dfin", "dbdg", "dtst", "dfav", "favk", "lksave", "lkreset"]);
  function edLeger(a) {
    if (!EDL.has(a) || !edOn) return false; const o = $R(".ced"); if (!o) return false; const t = document.createElement("div"); t.innerHTML = cardsHTML(); morph(o, t.firstElementChild); return true;
  }
  let DRN = false; // un brouillon a changé depuis l'ouverture de l'éditeur
  /* l'aperçu montre les brouillons tant que le Profil est ouvert ; ailleurs, les cartes gardent l'apparence enregistrée */
  function edSync() {
    const on = !!(UI.open && designOpen) || setOn(); if (on === edOn) { if (DRET && edOu() !== DOU) applyDesign(); return; }
    edOn = on; const n = RAR.filter(r => DR[r]).reverse().concat(D.fins.filter(f => FDR[f.id]).map(f => f.nom)); if (n.length || DRET) applyDesign();
    if (!on && DRN && n.length) toast(`Affichage des cartes : modifs pas enregistrées (${n.map(esc).join(", ")})`);
    DRN = false;
  }
  /* 💾 : appui long = l'onglet affiché, copié dans toutes les raretés (jamais toute l'apparence : les cadres resteraient les mêmes partout) */
  const TABN = { img: "Images", elem: "Éléments", txt: "Texte", cadre: "Cadre", fond: "Fond" }, FTAB = "fin"; // l'onglet Finition remplace Cadre quand on règle une finition
  const ZTAB = { img: ["img", "fit", "anc", "scrim"], txt: ["title", "desc", "nsz", "stat", "tag", "dlh"], elem: ["tags", "tstyle", "price", "rarb", "rbk", "bq", "qbk", "bv", "vbk", "sts"] };
  function copyTab(tab, from, to) {
    for (const z of ["big", "mini"]) for (const k of ZTAB[tab] || []) if (from[z][k] === undefined) delete to[z][k]; else to[z][k] = from[z][k];
    if (tab === "txt") { to.typo = clone(from.typo); to.fond.paper = from.fond.paper; to.fond.ink = from.fond.ink; }
    if (tab === "fond") to.fond = clone(from.fond); if (tab === "cadre") to.cadre = clone(from.cadre);
  }
  const drPrune = () => { for (const r of Object.keys(DR)) if (same(DR[r], D.look[r])) delete DR[r]; saveDR(); };
  function lkSave() { if (dFin) { if (!FDR[dFin]) return; finBy(dFin).look = FDR[dFin]; delete FDR[dFin]; saveDesign(); saveFDR(); applyDesign(); toast(`${dFin === SHY ? "Apparence" : "Finition"} ${mB(finBy(dFin).nom)} enregistrée`); return; } if (!DR[dRar]) return; D.look[dRar] = DR[dRar]; delete DR[dRar]; saveDesign(); saveDR(); applyDesign(); toast(`Apparence ${mB(RN[dRar])} enregistrée\n${nCart(all().filter(e => rarOf(e) === dRar).length)}`); }
  function lkSaveAll() {
    if (dFin || !TABN[dTab]) return;
    if (!confirm(`Appliquer l'onglet ${TABN[dTab]} de ${dRar} (grande carte et vignette) aux 6 raretés ?${dTab === "cadre" ? "\nToutes les raretés auront le même cadre." : ""}`)) return;
    const src = clone(LK(dRar)); for (const r of RAR) { copyTab(dTab, src, D.look[r]); if (DR[r]) copyTab(dTab, src, DR[r]); }
    drPrune(); saveDesign(); applyDesign(); toast(`${TABN[dTab]} : même réglage pour les 6 raretés`);
  }
  function lkReset() {
    if (dFin) {
      const f = finBy(dFin), o = FINS[dFin] && finDef(dFin).look;
      if (FDR[dFin]) { if (!confirm(`Annuler les modifs pas enregistrées de cette finition ?\n\n${f.nom}`)) return; delete FDR[dFin]; saveFDR(); applyDesign(); toast(`Modifs annulées : ${mB(f.nom)}`); return; }
      if (!o) { toast("Rien à annuler : cette finition est enregistrée telle quelle"); return; }
      if (same(f.look, o)) { toast(`${mB(f.nom)} a déjà son apparence d'origine`); return; }
      if (!confirm(`Remettre cette finition à son apparence d'origine ?\n\n${f.nom}${dFin === SHY ? "" : "\n\nSes liens et son nom ne changent pas."}`)) return; f.look = o; saveDesign(); applyDesign(); toast(`${mB(f.nom)} : apparence d'origine remise`); return;
    }
    if (DR[dRar]) { if (!confirm(`Annuler les modifs pas enregistrées de ${dRar} ?`)) return; delete DR[dRar]; saveDR(); applyDesign(); toast(`Modifs annulées : ${mB(RN[dRar])}`); return; }
    if (same(D.look[dRar], defLook(dRar))) { toast(`${dRar} a déjà l'apparence WikiUI d'origine`); return; }
    if (!confirm(`Remettre ${dRar} à l'apparence WikiUI d'origine ?`)) return; D.look[dRar] = defLook(dRar); saveDesign(); applyDesign(); toast(`${mB(RN[dRar])} : apparence d'origine remise`);
  }
  function lkResetAll() {
    if (dFin) return;
    if (!confirm("Remettre les 6 raretés à l'apparence WikiUI d'origine ? Tes réglages d'affichage des cartes seront effacés.")) return;
    for (const r of RAR) D.look[r] = defLook(r); D.pre = {}; DR = {}; saveDR(); saveDesign(); applyDesign(); toast("Apparence WikiUI d'origine pour les 6 raretés");
  }
  /* nouvelle finition : copie complète de ce qui est affiché (tous les onglets sauf le cadre), à renommer et à lier dans l'onglet Finition */
  function finNew() {
    const L = clone(EL()), look = { fond: L.fond, typo: L.typo };
    const def = { img: "auto", fit: "auto", anc: "center", scrim: "1", tstyle: "line", rbk: false, qbk: false, vbk: false, sts: "all" };
    for (const s of ["big", "mini"]) { const z = look[s] = {}, on = s === "mini" ? D.badges.mini : D.badges.big; for (const k of Object.values(ZTAB).flat()) { const v = L[s][k] !== undefined ? L[s][k] : k === "bq" || k === "bv" ? bmode(L[s], k, on) : def[k]; if (v !== undefined) z[k] = v; } }
    let n = 1; const nom = () => "Ma finition" + (n > 1 ? " " + n : ""); while (D.fins.some(f => f.nom === nom())) n++;
    const f = { id: "x" + Date.now().toString(36), nom: nom(), look: finLook(look), tags: [], themes: [] };
    D.fins.push(f); saveDesign(); dFin = f.id; dTab = FTAB; applyDesign(); toast(`Finition créée : ${mB(f.nom)}\ndonne-lui un nom`);
  }
  function finDel(id) {
    const f = finBy(id); if (!f || FINS[id]) return; const L = Object.keys(CS).filter(c => CS[c].fin === id);
    if (!confirm(`Supprimer cette finition ?\n\n${f.nom}${L.length ? `\n\n${nCart(L.length)} l'ont choisie : elles reprennent l'apparence par défaut.` : ""}`)) return;
    for (const c of L) { delete CS[c].fin; if (!Object.keys(CS[c]).length) delete CS[c]; } saveCS();
    D.fins = D.fins.filter(x => x !== f); delete FDR[id]; saveFDR(); saveDesign(); dFin = ""; if (dTab === FTAB) dTab = "img"; applyDesign(); toast(`Finition ${mB(f.nom)} supprimée`);
  }
  /* pastille d'une finition, à ses couleurs */
  const finSw = F => { const t = F.fond.tex === "rarete" ? "" : texLayer(F.fond); return `background:${t ? t + "," : ""}${F.fond.alpha < 0.5 ? (lum(F.fond.ink) > 0.5 ? "#4B5563" : "#DCE3EA") : F.fond.alpha < 0.9 ? "linear-gradient(120deg,#FFC9E6,#CDE6FF,#D8FFD0,#FFF0C2)" : F.fond.paper};color:${F.fond.ink}`; };
  const finIni = n => { const m = n.match(EMO); return m ? m[0] : [...n.replace(/^ma finition\s*/i, "M").replace(/[^\p{L}\p{N}]/gu, "")].slice(0, 2).join("") || "?"; };
  /* police perso : toutes les apparences qui l'utilisent suivent son réglage (ou reviennent à « Actuel » si elle est supprimée) */
  function fontLooks(to) { for (const L of [...Object.values(D.look), ...Object.values(DR), ...D.fins.map(f => f.look), ...Object.values(FDR)]) if (L.typo && L.typo.preset === "Ma police") L.typo = Object.assign({ preset: to }, TPRE[to]); saveDesign(); saveDR(); saveFDR(); applyDesign(); }
  let dRaf = 0;
  const applyDesignSoon = () => { if (dRaf) return; dRaf = requestAnimationFrame(() => { dRaf = 0; applyDesign(); }); };
  const dfmt = (v, st, p) => p === "Z.desc" && +v >= TXTMAX ? "Tout" : (+v).toFixed(st < 0.1 ? 2 : st < 1 ? 1 : 0);
  const drng = (p, l, min, max, st, u) => `<label class="rng"><span>${l}</span><input type="range" min="${min}" max="${max}" step="${st}" value="${getD(p)}" data-dp="${p}" data-t="n"><b>${dfmt(getD(p), st, p)}${u || ""}</b></label>`;
  const dchip = (p, v, l, t, on) => `<button class="chip${(on != null ? on : String(getD(p)) === String(v)) ? " on" : ""}" data-a="dset" data-p="${p}" data-v="${v}" data-t="${t || ""}">${l}</button>`;
  const QUICK = ["#FFFFFF", "#FBFAF7", "#F2EDE2", "#E9C46A", "#D98C5C", "#B8BEC6", "#7CC8FF", "#8CF0B4", "#FF7EB6", "#1D2B4A", "#14121C", "#000000"];
  const dcol = (p, l) => `<div class="col"><input type="color" value="${getD(p)}" data-dp="${p}" aria-label="${l}"><span>${l}</span><input class="hex" value="${getD(p)}" data-hex="${p}" maxlength="7" autocapitalize="off" spellcheck="false" aria-label="${l} en hexadécimal"><div class="qk">${QUICK.map(c => `<button style="background:${c}" data-a="dset" data-p="${p}" data-v="${c}" aria-label="${c}"></button>`).join("")}</div></div>`;
  const dsel = (p, opts, l, t) => `<select class="dsel" data-dp="${p}" data-t="${t || ""}" aria-label="${l}">${opts.map(([v, x]) => `<option value="${esc(v)}" ${String(getD(p)) === String(v) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
  let SFAV = true; // aperçu avec ou sans favori (non enregistré)
  let SAMPLE = "real"; // carte d'exemple de l'aperçu (Développeur > Outils)
  const SAMPLES = [["real", "Vraie carte"], ["long", "Textes longs"], ["max", "Stats et prix max"], ["noimg", "Sans image"], ["short", "Minimale"]];
  /* fiche : Format, Cadrage et Zoom en boutons icônes (liste native au toucher) */
  const SVGI = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const FMI = { auto: SVGI('<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="7.5" y="5.5" width="9" height="8" rx="1" fill="currentColor" stroke="none"/><path d="M8 16.5h8M8 18.5h5"/>'), half: SVGI('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 12h14V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z" fill="currentColor" stroke="none"/><path d="M8 15.5h8M8 18h5"/>'), full: SVGI('<rect x="5" y="3" width="14" height="18" rx="2" fill="currentColor"/><path d="M8 16.5h8M8 18.5h5" stroke="#111316"/>') };
  const FTI = { auto: SVGI('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8.5 15.5l3.5-8 3.5 8M9.8 12.8h4.4"/>'), cover: SVGI('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6" /><circle cx="16" cy="9" r="1.5" fill="currentColor"/>'), contain: SVGI('<rect x="3" y="5" width="18" height="14" rx="2" stroke-dasharray="2 2.2"/><rect x="7" y="7.5" width="10" height="9" rx="1"/><path d="M7 14l3-3 2.5 2.5L17 9"/>') };
  const ANI = { top: "↑", center: "", bottom: "↓" };
  const ZMI = SVGI('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 8v5M8 10.5h5"/>');
  function ficheImgCtl(e, cs) {
    const z = LKE(e).big, fm = ["auto", "half", "full"].includes(cs.img) ? cs.img : ["auto", "half", "full"].includes(z.img) ? z.img : "auto", fit = cs.fit || z.fit || "auto", anc = fit === "auto" ? "center" : cs.anc || z.anc || "center", zm = cs.zoom || 1;
    const sel = (c, lbl, opts, cur) => `<select class="fsel" data-c="${c}" aria-label="${lbl}">${opts.map(([k, l]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
    return `<label class="fic${cs.img ? " own" : ""}" title="Format de l'image">${FMI[fm]}${sel("cimg", "Format de l'image de cette carte", [["", "Format : réglage général"], ["auto", "Remplit"], ["half", "Demi-carte"], ["full", "Full art"]], cs.img || "")}</label>`
      + `<label class="fic${cs.fit ? " own" : ""}" title="Cadrage de l'image">${FTI[fit] || FTI.cover}${ANI[anc] ? `<b>${ANI[anc]}</b>` : ""}${sel("cfit", "Cadrage de l'image de cette carte", [["", "Cadrage : réglage général"], ["auto|center", "Auto"], ["cover|center", "Remplit"], ["cover|top", "Remplit ↑"], ["cover|bottom", "Remplit ↓"], ["contain|center", "S'adapte"], ["contain|top", "S'adapte ↑"], ["contain|bottom", "S'adapte ↓"]], cs.fit ? cs.fit + "|" + (cs.anc || "center") : "")}</label>`
      + `<label class="fic${cs.zoom ? " own" : ""}" title="Zoom de l'image">${ZMI}${zm !== 1 ? `<b>${Math.round(zm * 100)}</b>` : ""}${sel("czoom", "Zoom de l'image de cette carte", [["", "Zoom : 100 %"], ["0.7", "70 %"], ["0.8", "80 %"], ["0.9", "90 %"], ["1.1", "110 %"], ["1.2", "120 %"], ["1.3", "130 %"], ["1.4", "140 %"], ["1.5", "150 %"]], cs.zoom ? String(cs.zoom) : "")}</label>`;
  }
  function sampleFor(r) {
    const b = sampleBase(r); if (SAMPLE === "real") return b;
    const tg = [{ id: "s1", name: "Exemple", color: "#38bdf8" }, { id: "s2", name: "Très longue étiquette 🎉", color: "#f472b6" }, { id: "s3", name: "Art", color: "#a3e635" }, { id: "s4", name: "Histoire", color: "#fb923c" }, { id: "s5", name: "Sciences 🔬", color: "#c084fc" }];
    const c = Object.assign({}, b.card, { id: "sample-" + SAMPLE });
    if (SAMPLE === "long") Object.assign(c, { wikipedia_title: "Liste des monuments historiques de la commune de Saint-Rémy-de-Provence (Bouches-du-Rhône)", category: "article de liste de Wikimédia consacré à un ensemble très étendu de bâtiments, d'objets et de lieux protégés au titre des monuments historiques" });
    if (SAMPLE === "max") Object.assign(c, { atk: 10000, def: 10000, q_score: 100, pageviews: 999999 });
    if (SAMPLE === "noimg") c.image_url = null;
    if (SAMPLE === "short") Object.assign(c, { wikipedia_title: "Ré", category: "" });
    return Object.assign({}, b, { id: "sample-" + SAMPLE, card: c, starred: SAMPLE !== "short", count: SAMPLE === "max" ? 3 : 1, tags: SAMPLE === "short" ? [] : SAMPLE === "long" ? tg : tg.slice(0, 2), _price: SAMPLE === "max" ? 12918 : SAMPLE === "short" ? 0 : 509 });
  }
  /* carte tirée au hasard dans la collection, une par rareté, gardée tant que le Profil reste ouvert ; de préférence avec image et prix connu */
  let SMP = {};
  function sampleBase(r) {
    const s = SMP[r] && DB[SMP[r]]; if (s && rarOf(s) === r) return s;
    const L = all().filter(e => rarOf(e) === r), I = L.filter(hasImg), P = I.filter(priceOf), G = P.length ? P : I.length ? I : L, x = G[Math.floor(Math.random() * G.length)];
    if (x) SMP[r] = x.id;
    return x || { id: "demo", count: 1, starred: true, tags: [{ id: "x", name: "Exemple", color: "#38bdf8" }], card: { id: "demo", atk: 8421, def: 6120, rarity: r, q_score: 64, pageviews: 12000, category: "exemple de catégorie", image_url: null, wikipedia_title: "Carte d'exemple" } };
  }
  function badgeDevHTML() {
    const cs = all().map(e => e.card), out = [];
    for (const [k, l, f, u] of [["q", "Qualité", c => c.q_score, ""], ["v", "Popularité (vues/mois)", c => c.pageviews, ""]]) {
      const xs = cs.map(f).filter(x => x != null).sort((a, b) => a - b), pc = q => xs.length ? xs[Math.min(xs.length - 1, Math.floor(xs.length * q))] : null;
      const cnt = {}; xs.forEach(x => { const t = tierOf(k, x); cnt[t] = (cnt[t] || 0) + 1; });
      out.push(`<div class="grp"><span>Badges · ${l}</span>
        <div class="bdist">${RAR.map((r, i) => `<div><i class="bdg bt-${r}">${IC[k]}<b>${r}</b></i><input type="number" inputmode="numeric" ${i ? `value="${D.badges[k][i - 1]}" data-bth="${k}.${i - 1}"` : 'value="0" disabled'} aria-label="Seuil ${RN[r]}"><small>${cnt[r] || 0} carte${(cnt[r] || 0) > 1 ? "s" : ""}${xs.length ? " · " + Math.round((cnt[r] || 0) / xs.length * 100) + " %" : ""}</small></div>`).join("")}</div>
        <p class="sm">Seuil = valeur minimale du palier. Ta collection (${xs.length} cartes) : médiane ${nf(pc(.5))} · 25 % sous ${nf(pc(.25))} · 75 % sous ${nf(pc(.75))} · 90 % sous ${nf(pc(.9))} · 97 % sous ${nf(pc(.97))} · max ${nf(xs[xs.length - 1])}.</p></div>`);
    }
    return out.join("") + `<div class="row"><button class="btn ghost" data-a="bdreset">Seuils d'origine</button></div>`;
  }
  /* panneau joueurs : réglages simples, le reste du design est fixé côté développeur */
