  /* ---------- design des cartes (réglages > design, mode développeur) ---------- */
  const HISTMIN = 20; // la courbe des prix est gardée à partir de ce prix moyen (W)
  const FINS = { standard: "Standard", relief: "Relief", negatif: "Négatif", poly: "Polychrome", verre: "Verre", letterpress: "Letterpress", nuit: "Nuit étoilée", shiny: "Shiny" };
  const SHY = "shiny"; // apparence des cartes shiny : une finition à part, posée d'office, réglée à côté des raretés, jamais proposée aux autres cartes
  const FONTS = { "Inter": "Inter,system-ui,sans-serif", "Système (San Francisco)": "-apple-system,system-ui,sans-serif", "Avenir Next": "'Avenir Next',Avenir,Inter,sans-serif", "Futura": "Futura,'Trebuchet MS',sans-serif", "Helvetica Neue": "'Helvetica Neue',Helvetica,Arial,sans-serif", "Gill Sans": "'Gill Sans','Gill Sans MT',sans-serif", "Georgia": "Georgia,serif", "Baskerville": "Baskerville,'Baskerville Old Face',Georgia,serif", "Didot": "Didot,'Bodoni 72','Bodoni MT',Georgia,serif", "Rockwell": "Rockwell,'Roboto Slab','Courier New',serif", "American Typewriter": "'American Typewriter','Courier New',monospace", "Menlo": "Menlo,ui-monospace,'SF Mono',monospace", "Courier": "'Courier New',Courier,monospace" };
  const TPRE = { "Actuel": { title: "Inter", body: "Inter", num: "Menlo", upper: false, weight: 700, track: 0 },
    "Moderne": { title: "Avenir Next", body: "Avenir Next", num: "Menlo", upper: false, weight: 800, track: -0.01 },
    "Éditorial": { title: "Didot", body: "Georgia", num: "Didot", upper: false, weight: 700, track: 0 },
    "Imprimerie": { title: "Rockwell", body: "Georgia", num: "American Typewriter", upper: false, weight: 800, track: 0 },
    "Classique": { title: "Baskerville", body: "Georgia", num: "Baskerville", upper: false, weight: 700, track: 0 },
    "Machine à écrire": { title: "American Typewriter", body: "American Typewriter", num: "Courier", upper: false, weight: 700, track: 0 },
    "Affiche": { title: "Futura", body: "Futura", num: "Futura", upper: true, weight: 800, track: 0.03 } };
  const RST = { meandres: "Méandres", metal: "Métal", degrade: "Dégradé", uni: "Uni", arc: "Arc-en-ciel" };
  const TEX = { none: "Aucune", grain: "Grain", lignes: "Lignes", hachures: "Hachures", points: "Points", toile: "Toile", rarete: "Méandres", courbes: "Courbes" }; // rarete : la teinte et la densité du cadre de la carte
  const SHI = { none: "Aucune", holo: "Holographique", reflet: "Reflet", paillettes: "Paillettes", brosse: "Métal brossé" };
  const BLEND = { overlay: "Superposition", screen: "Écran", "soft-light": "Lumière douce", "color-dodge": "Densité −", multiply: "Produit", normal: "Normal" };
  /* PRÉRÉGLAGES : des palettes à copier dans l'apparence d'une rareté (sans lien ensuite). FOND_PRE est aussi le point de départ des finitions du même nom (D.fins) */
  const FOND_PRE = {
    standard: { paper: "#FBFAF7", alpha: 1, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 },
    relief: { paper: "#F2EEE6", alpha: 1, ink: "#1B1A17", tex: "hachures", texO: 0.3, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: true, imgI: 0.6 },
    negatif: { paper: "#16171A", alpha: 1, ink: "#F4F1EA", tex: "none", texO: 0.4, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 },
    poly: { paper: "#FBFAF7", alpha: 0.55, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 0.5, blend: "soft-light", anim: true, img: false, imgI: 0.5 },
    verre: { paper: "#FFFFFF", alpha: 0.08, ink: "#FFFFFF", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 1, blend: "screen", anim: true, img: true, imgI: 0.6, blur: 0.3, glass: true },
    letterpress: { paper: "#F2EDE2", alpha: 1, ink: "#1D2B4A", tex: "toile", texO: 0.5, texS: 1, shine: "none", shO: 0.8, blend: "multiply", anim: false, img: true, imgI: 0.5 },
    nuit: { paper: "#14121C", alpha: 1, ink: "#F3EBD2", tex: "none", texO: 0.4, texS: 1, shine: "paillettes", shO: 1, blend: "screen", anim: true, img: false, imgI: 0.5 },
    rarete: { paper: "#FBFAF7", alpha: 1, ink: "#1B1A17", tex: "rarete", texO: 0.5, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 }, // « Rareté » : préréglage de fond seulement, pas une finition
    shiny: { paper: "#14121C", alpha: 1, ink: "#F6F2FF", tex: "courbes", texC: "#E9C46A", texO: 0.85, texS: 1, shine: "holo", shO: 0.55, blend: "soft-light", anim: true, img: false, imgI: 0.5 }
  };
  /* cadres d'origine (0.57) : les couleurs de rareté de WikiMasters et les méandres (02-meandres.js), pour qu'un nouveau joueur s'y retrouve. den = densité des méandres, 0 à 5 */
  const CADRE_PRE = {
    C: { style: "meandres", dark: "#7CCB9F", mid: "#BDEBD2", light: "#DDF6E8", den: 0, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    PC: { style: "meandres", dark: "#7F9FD6", mid: "#AFC8EE", light: "#DCE8F7", den: 1, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    R: { style: "meandres", dark: "#9B7DD6", mid: "#BFA6EC", light: "#E2D6F6", den: 2, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    SR: { style: "meandres", dark: "#C2527F", mid: "#E787B0", light: "#F6CFE0", den: 3, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    UR: { style: "meandres", dark: "#C56A22", mid: "#F0A04E", light: "#FBD3A0", den: 4, angle: 135, anim: true, speed: 6, halo: 0, spark: false },
    L: { style: "meandres", dark: "#8F6421", mid: "#C99F35", light: "#F5EA8A", den: 5, angle: 135, anim: true, speed: 6, halo: 0, spark: false }
  };
  const CADRE_NOM = { C: "Vert", PC: "Bleu", R: "Violet", SR: "Rose", UR: "Orange", L: "Doré" };
  /* cadres d'origine jusqu'à la 0.56, gardés en préréglages */
  const CADRE_ANC = {
    C: { style: "degrade", dark: "#B9B4AA", mid: "#DCD8D0", light: "#EFECE6", angle: 160, anim: false, speed: 6, halo: 0, spark: false },
    PC: { style: "metal", dark: "#6E3415", mid: "#D98C5C", light: "#FFD2B0", angle: 115, anim: false, speed: 6, halo: 0, spark: false },
    R: { style: "metal", dark: "#6E757F", mid: "#B8BEC6", light: "#FFFFFF", angle: 115, anim: false, speed: 6, halo: 0, spark: false },
    SR: { style: "metal", dark: "#7A5210", mid: "#E9C46A", light: "#FFF4C8", angle: 115, anim: false, speed: 6, halo: 0, spark: false },
    UR: { style: "arc", dark: "#FF7EB6", mid: "#8CF0B4", light: "#7CC8FF", angle: 115, anim: true, speed: 6, halo: 0, spark: false },
    L: { style: "metal", dark: "#0B0B12", mid: "#2A2340", light: "#E9C46A", angle: 135, anim: true, speed: 5, halo: 0.45, spark: true }
  };
  const CADRE_ANCN = { C: "Blanc", PC: "Bronze", R: "Argent", SR: "Or", UR: "Arc-en-ciel", L: "Nuit" };
  const TXTMAX = 9; // grande carte : « Tout » = autant de résumé que la carte peut en montrer (0.54)
  const BIG0 = { nsz: 1.15, stat: 1, tag: 0.5, title: 2, desc: TXTMAX, tags: true, price: true, tstyle: "line", rarb: true, img: "auto", fit: "auto", anc: "center", dlh: 1.25 };
  const MINI0 = { nsz: 1.5, stat: 1.25, tag: 0.75, title: 2, desc: 0, tags: true, price: true, frame: 0.42, tstyle: "line", rarb: true, img: "auto", fit: "auto", anc: "center", dlh: 1.25 };
  /* APPARENCE d'une rareté : tout ce qui la dessine, au même endroit. Même structure pour les futurs styles graphiques (champs facultatifs ; fx = effets à venir).
     Ordre unique : réglage de LA carte (CS) > finition (D.fins) > apparence de sa rareté (D.look) > défaut WikiUI (defLook) */
  const defLook = r => clone({ big: BIG0, mini: MINI0, typo: Object.assign({ preset: "Actuel" }, TPRE["Actuel"]), fond: FOND_PRE.standard, cadre: CADRE_PRE[r], fx: {} });
  /* FINITIONS du joueur : { id, nom, look, tags, themes }. look = { big, mini, typo, fond }, tout est facultatif sauf fond : ce que la finition ne règle pas suit la rareté ;
     jamais de cadre (lié à la rareté ou au favori). big et mini : clé par clé ; typo et fond : en bloc. tags / themes : étiquettes et thèmes qui l'appliquent d'office.
     Les 7 d'origine gardent leur nom comme id ; l'ordre de la liste est la priorité. La 8e, SHY, est toujours en tête et n'a pas de lien. */
  const finDef = (id, pre) => ({ id, nom: FINS[id], look: { fond: clone((pre && pre[id]) || FOND_PRE[id]) }, tags: [], themes: [] });
  const finLook = l => { const o = { fond: Object.assign(clone(FOND_PRE.standard), l && l.fond) }; for (const z of ["big", "mini"]) if (l && l[z] && Object.keys(l[z]).length) o[z] = clone(l[z]); if (l && l.typo) o.typo = Object.assign(defLook("C").typo, l.typo); return o; };
  function finsOf(src, pre) { // liste vérifiée ; une finition d'origine absente est remise à la fin
    const out = [], ids = a => [...new Set((Array.isArray(a) ? a : []).map(String))];
    for (const f of Array.isArray(src) ? src : []) if (f && /^[a-z][a-z0-9]*$/.test(f.id || "") && !out.some(x => x.id === f.id)) out.push({ id: f.id, nom: String(f.nom || FINS[f.id] || "Finition").slice(0, 24), look: finLook(f.look), tags: ids(f.tags), themes: ids(f.themes) });
    for (const id of Object.keys(FINS)) if (!out.some(x => x.id === id)) out.push(finDef(id, pre));
    const s = out.findIndex(x => x.id === SHY); out.unshift(...out.splice(s, 1)); return out;
  }
  /* réglages communs à toutes les raretés (forme de la carte, seuils) + une apparence par rareté */
  const DESIGN_DEFAULT = {
    v: 5, rad: 0.9, frame: 0.42, inner: 0.55, imgRad: 0.15, ratio: "4/3",
    badges: { big: true, mini: false, q: [40, 60, 75, 90, 100], v: [2000, 5000, 15000, 50000, 200000] },
    fav: { big: "star", mini: "dia frame", c: "" }, // repère des favoris, le même pour toutes les raretés : star, dia, frame, à combiner (vide = aucun) ; c = couleur du cadre (vide = doré) ; le losange est le logo doré de WikiUI
    look: Object.fromEntries(Object.keys(CADRE_PRE).map(r => [r, defLook(r)])),
    fins: finsOf(),
    pre: {}, // préréglages de fond retouchés avant la 0.34, gardés pour les cartes qui les portent
    css: ""
  };
  /* avant la 0.34 (v ≤ 4) : tailles et typo communes, finitions partagées entre raretés → une apparence complète par rareté, sans changement à l'écran */
  function looksFromV4(d) {
    const big = clone(BIG0), mini = clone(MINI0), typo = defLook("C").typo, fin = clone(FOND_PRE), rar = {}, finDef = d.finDefault || "standard";
    if (d.big) Object.assign(big, d.big); else if (d.nsz != null) big.nsz = d.nsz;
    if (d.mini) Object.assign(mini, d.mini);
    const fk = (v, def) => v === "off" ? "" : v || def, fav = { big: fk(big.favs, "star"), mini: !mini.favs || mini.favs === "frame" ? "dia frame" : fk(mini.favs), c: d.favc || "" }; delete big.favs; delete mini.favs;
    if (d.typo) Object.assign(typo, d.typo);
    for (const r of Object.keys(CADRE_ANC)) rar[r] = Object.assign(clone(CADRE_ANC[r]), { fin: "" }, d.rar && d.rar[r]);
    for (const f of Object.keys(fin)) if (d.fin && d.fin[f]) Object.assign(fin[f], d.fin[f]);
    if (!(d.v >= 2)) { // finitions imposées à UR/L et ancien Verre remplacés par les nouveaux réglages
      if (rar.UR.fin === "poly") rar.UR.fin = "";
      if (rar.L.fin === "nuit") rar.L.fin = "";
      fin.verre = clone(FOND_PRE.verre);
    }
    if (!(d.v >= 4)) { // 0.33 : nouveau Polychrome, seulement s'il était resté au réglage d'origine
      const p = fin.poly; if (p.paper === "#FBFAF7" && p.alpha === 1 && p.ink === "#1B1A17" && p.tex === "none" && p.shine === "holo" && p.shO === 0.5 && p.blend === "overlay" && p.anim === true && !p.img) fin.poly = clone(FOND_PRE.poly);
    }
    const look = {}, pre = {};
    for (const r of Object.keys(rar)) { const { fin: f, ...cadre } = rar[r]; look[r] = clone({ big, mini, typo, fond: fin[f] || fin[finDef] || fin.standard, cadre, fx: {} }); }
    for (const f of Object.keys(fin)) if (!same(fin[f], FOND_PRE[f]) && Object.values(CS).some(o => o && o.fin === f)) pre[f] = fin[f];
    return { look, pre, fav };
  }
  function mergeDesign(d) {
    const out = clone(DESIGN_DEFAULT); if (!d || typeof d !== "object") return out;
    for (const k of ["rad", "frame", "inner", "imgRad", "ratio", "css"]) if (d[k] != null) out[k] = d[k];
    if (d.badges) Object.assign(out.badges, d.badges);
    const src = d.look ? d : looksFromV4(d);
    for (const r of Object.keys(out.look)) { const a = out.look[r], b = src.look[r]; if (!b) continue; for (const k of ["big", "mini", "typo", "fond", "cadre", "fx"]) if (b[k]) Object.assign(a[k], b[k]); }
    if (src.fav) Object.assign(out.fav, src.fav);
    for (const f of Object.keys(FOND_PRE)) if (src.pre && src.pre[f]) out.pre[f] = Object.assign(clone(FOND_PRE[f]), src.pre[f]);
    out.fins = finsOf(d.fins, out.pre);
    return out;
  }
  const D0 = load("design", null);
  let D = mergeDesign(D0);
  const saveDesign = () => store("design", D);
  if (!load("dreset09", false)) { D = mergeDesign(null); saveDesign(); store("dreset09", true); } // 0.9 : retour au design de base (demande de Gabriel)
  else if (D0 && !D0.look) { store("design_v4", D0); saveDesign(); } // 0.34 : l'ancien design reste en secours sur l'appareil
  if (!load("txt54", false)) { for (const r of Object.keys(D.look)) if (D.look[r].big.desc === 2) D.look[r].big.desc = TXTMAX; if (D0) saveDesign(); store("txt54", true); } // 0.54 : l'ancien réglage d'origine (2 lignes) devient « Tout », comme sur WikiMasters (Gabriel, 27/12)
  /* brouillons de l'éditeur : visibles seulement dans l'aperçu (Profil ouvert), jusqu'au 💾 */
  let DR = load("lookdraft", {}), edOn = false; const saveDR = () => store("lookdraft", DR);
  for (const r of Object.keys(DR)) { const l = mergeDesign({ look: { [r]: DR[r] } }).look[r]; if (l && !same(l, D.look[r])) DR[r] = l; else delete DR[r]; }
  const LK = r => (edOn && DR[r]) || D.look[r];
  /* brouillons des finitions, même principe : id → look */
  let FDR = load("findraft", {}); const saveFDR = () => store("findraft", FDR), finBy = id => D.fins.find(f => f.id === id), finsV = () => D.fins.filter(f => f.id !== SHY); // finsV : finitions au choix du joueur
  for (const id of Object.keys(FDR)) { const f = finBy(id), l = finLook(FDR[id]); if (f && !same(l, f.look)) FDR[id] = l; else delete FDR[id]; }
  const FK = id => (edOn && FDR[id]) || (finBy(id) || {}).look;
  /* apparence complète d'une rareté avec une finition par-dessus */
  function mixLook(L, F) { return F ? { big: { ...L.big, ...F.big }, mini: { ...L.mini, ...F.mini, frame: L.mini.frame }, typo: F.typo || L.typo, fond: F.fond || L.fond, cadre: L.cadre, fx: L.fx } : L; }
  /* finition appliquée d'office : le style shiny sur une shiny (Gabriel, 28/12) ; sinon une liée à une étiquette de la carte, sinon une liée à un de ses thèmes ; la première de la liste gagne */
  function finAuto(e) {
    if (e.is_shiny) return SHY;
    const T = e.tags || []; if (T.length) for (const f of D.fins) if (f.tags.length && T.some(t => f.tags.includes(t.id))) return f.id;
    if (D.fins.some(f => f.themes.length)) { const H = themesOf(e.card); if (H.length) for (const f of D.fins) if (f.themes.length && H.some(t => f.themes.includes(t.id))) return f.id; }
    return "";
  }
  /* CS[id].fin : finition choisie pour cette carte, « - » = aucune (refuse celle d'office), absent = automatique */
  function finOf(e) { const c = CS[e.card.id], x = c && c.fin; return x === "-" && !e.is_shiny ? "" : x && x !== "-" && finBy(x) ? x : finAuto(e); }
  const LKE = e => mixLook(LK(rarOf(e)), FK(finOf(e)));
  /* étiquette ou thème supprimé (to vide) ou fusionné dans un autre : les liens suivent */
  function finRelink(k, id, to) { let n = 0; for (const f of D.fins) if (f[k].includes(id)) { f[k] = [...new Set(f[k].map(x => x === id ? to : x).filter(Boolean))]; n++; } if (n) saveDesign(); }
  const fondPre = f => D.pre[f] || FOND_PRE[f];
  const fondNom = r => { const k = Object.keys(FOND_PRE).find(f => same(LK(r).fond, fondPre(f))); return k ? FINS[k] || "Rareté" : ""; };
  const mix = (c, p) => `color-mix(in srgb,${c} ${Math.round(p)}%,transparent)`;
  const rgb = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) / 255 || 0);
  function texLayer(f) {
    const s = f.texS, C = mix(f.ink, f.texO * 45);
    switch (f.tex) {
      case "lignes": return `repeating-linear-gradient(45deg,${C} 0 .05em,transparent .05em ${(0.3 * s).toFixed(2)}em)`;
      case "hachures": return `repeating-linear-gradient(45deg,${C} 0 .05em,transparent .05em ${(0.32 * s).toFixed(2)}em),repeating-linear-gradient(-45deg,${C} 0 .05em,transparent .05em ${(0.32 * s).toFixed(2)}em)`;
      case "points": return `radial-gradient(circle,${C} ${(0.05 * s).toFixed(3)}em,transparent ${(0.065 * s).toFixed(3)}em) 0 0/${(0.32 * s).toFixed(2)}em ${(0.32 * s).toFixed(2)}em`;
      case "toile": return `repeating-linear-gradient(0deg,${C} 0 1px,transparent 1px ${(0.16 * s).toFixed(2)}em),repeating-linear-gradient(90deg,${C} 0 1px,transparent 1px ${(0.22 * s).toFixed(2)}em)`;
      case "grain": { const [r, g, b] = rgb(f.ink); const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${r.toFixed(3)} 0 0 0 0 ${g.toFixed(3)} 0 0 0 0 ${b.toFixed(3)} 0 0 0 ${(f.texO * 1.4).toFixed(2)} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`; return `url("data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E")}") 0 0/${(6 * s).toFixed(1)}em`; }
      case "courbes": return meaCalque("S", f.texC || f.ink, (f.texO * 0.4).toFixed(2), true, s);
      case "rarete": return "var(--mdr)";
      default: return "";
    }
  }
  function shineOf(f) {
    switch (f.shine) {
      case "holo": return ["linear-gradient(125deg,rgba(255,120,200,.5),rgba(120,210,255,.5),rgba(170,255,150,.5),rgba(255,230,140,.5),rgba(200,160,255,.5),rgba(255,120,200,.5))", "220% 220%", "wcxholo 5s ease-in-out infinite alternate"];
      case "reflet": return ["linear-gradient(115deg,transparent 18%,rgba(255,255,255,.45) 26%,transparent 32%,transparent 60%,rgba(255,255,255,.22) 66%,transparent 71%)", "250% 100%", "wcxsw 7s ease-in-out infinite"];
      case "paillettes": return [[[18, 22, 1.3], [70, 14, 1], [42, 46, 1.4], [86, 38, 1], [12, 62, 1.2], [58, 70, 1], [90, 82, 1.3], [30, 88, 1.1], [64, 30, .9]].map(([x, y, r]) => `radial-gradient(${r * 1.3}px ${r * 1.3}px at ${x}% ${y}%,#fff,transparent)`).join(","), "auto", "wcxtw 3s ease-in-out infinite alternate"];
      case "brosse": return ["linear-gradient(115deg,transparent 30%,rgba(255,255,255,.4) 45%,transparent 60%),repeating-linear-gradient(90deg,rgba(255,255,255,.16) 0 1px,transparent 1px 3px)", "250% 100%,auto", "wcxsw 6s ease-in-out infinite"];
      default: return ["none", "auto", "none"];
    }
  }
  /* fond : name = « r-SR » (apparence de la rareté) ou nom d'un préréglage (style propre à une carte) ; une carte ne porte jamais les deux */
  function fondCSS(name, f) {
    const sel = `#wcx .cd.f-${name}`, ton = f.tex === "rarete" ? `color-mix(in srgb,var(--mdt) ${Math.round(8 + f.texO * 36)}%,${f.paper})` : f.paper, base = f.alpha < 1 ? mix(ton, f.alpha * 100) : ton, t0 = texLayer(f), t = t0 && /^(rarete|courbes)$/.test(f.tex) ? `linear-gradient(transparent 60%,${mix(ton, 42)} 72%),${t0}` : t0, [sh, sz, an] = shineOf(f);
    return `${sel}{--paper:${t ? t + "," : ""}${base};--ink:${f.ink};--soft:${mix(f.ink, 62)};--stat:${mix(f.ink, 9)};--line:${mix(f.ink, 22)};--shine:${sh};--blend:${f.blend};--so:${f.shine === "paillettes" ? 1 : f.shO}}
${sel} .sh{background-size:${sz};animation:${f.anim ? an : "none"}}
${f.glass ? `${sel}.mini{--paper:${lum(f.ink) > 0.5 ? "linear-gradient(rgba(255,255,255,.16),rgba(255,255,255,.08)),rgba(24,27,33,.5)" : "rgba(255,255,255,.62)"}}
${sel}.mini .sh,${sel}.mini .im::after{display:none}
${sel}.mini .pp{-webkit-backdrop-filter:none;backdrop-filter:none}
${sel}{background:none!important;box-shadow:0 .5em 1.2em rgba(0,0,0,.35)}
${sel}::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:${D.frame}em;background:var(--frame);background-size:inherit;animation:inherit;pointer-events:none;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
${sel} .pp{-webkit-backdrop-filter:blur(${f.blur ?? 0.3}em) saturate(1.2);backdrop-filter:blur(${f.blur ?? 0.3}em) saturate(1.2);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 .08em .2em rgba(255,255,255,.12)}
${sel} .pp *{text-shadow:0 .05em .2em rgba(0,0,0,.35)}
` : ""}${f.img ? imgFx(sel, f) : `${sel} .im::after{content:none}`}
`;
  }
  function imgFx(sel, f) {
    const k = +f.imgI || 0, t = f.tex !== "none" ? texLayer(f) : "";
    const gloss = f.shine === "reflet" || f.alpha < 1 ? `linear-gradient(155deg,rgba(255,255,255,${(0.45 * k).toFixed(2)}),rgba(255,255,255,0) 42%)` : "";
    const layers = [gloss, t].filter(Boolean).join(",") || "none";
    return `${sel} .im::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:${layers};mix-blend-mode:${gloss && !t ? "screen" : "multiply"};opacity:${Math.min(1, 0.4 + k * 0.6).toFixed(2)};box-shadow:inset 0 ${(0.07 * k).toFixed(3)}em ${(0.14 * k).toFixed(3)}em rgba(255,255,255,${(0.6 * k).toFixed(2)}),inset 0 -${(0.09 * k).toFixed(3)}em ${(0.18 * k).toFixed(3)}em rgba(0,0,0,${(0.45 * k).toFixed(2)})}
${f.alpha < 1 ? `${sel} .im img{filter:saturate(${(1 + 0.15 * k).toFixed(2)}) contrast(${(1 + 0.05 * k).toFixed(2)})}` : ""}`;
  }
  /* nacre (0.57) : la couleur choisie, éclaircie, avec deux teintes voisines et un éclat blanc */
  function nacre(hex) {
    const [r, g, b] = rgb(hex), M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) * 50, d = M - m, s = d ? d / (1 - Math.abs(M + m - 1)) * 100 : 0, h = !d ? 0 : 60 * (M === r ? (g - b) / d : M === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const C = (dh, ds, dl) => `hsl(${Math.round(h + dh)} ${Math.round(Math.min(100, s * ds))}% ${Math.round(Math.min(94, dl))}%)`;
    return `linear-gradient(125deg,${C(0, 1, l * 0.82)},${C(0, 1, l + 8)} 14%,${C(-38, 0.85, 82)} 27%,#fff 35%,${C(38, 0.75, 84)} 43%,${C(0, 1, l + 6)} 56%,${C(0, 1, l * 0.9)} 68%,${C(38, 0.8, 80)} 80%,#fff 87%,${C(-38, 0.85, 82)} 93%,${C(0, 1, l)})`;
  }
  function frameGrad(r) {
    const m = `color-mix(in srgb,${r.dark},${r.mid})`;
    if (r.style === "uni") return r.mid;
    if (r.style === "nacre") return nacre(r.mid);
    if (r.style === "meandres") return `linear-gradient(${r.angle}deg,${r.dark},${r.mid} 30%,${r.light} 52%,${r.mid} 74%,${r.dark})`;
    if (r.style === "degrade") return `linear-gradient(${r.angle}deg,${r.light},${r.mid} 55%,${r.dark})`;
    if (r.style === "arc") return `linear-gradient(${r.angle}deg,${r.dark} 0%,${r.mid} 16%,${r.light} 33%,${r.dark} 50%,${r.mid} 66%,${r.light} 83%,${r.dark} 100%)`;
    return `linear-gradient(${r.angle}deg,${r.dark} 0%,${r.mid} 20%,${m} 38%,${r.light} 50%,${m} 62%,${r.mid} 80%,${r.dark} 100%)`;
  }
  function rarCSS(n, r) {
    const md = r.style === "meandres", pli = md && densK(r) !== "C", g = (pli ? meaCalque(densK(r), r.dark, 0.5) + "," : "") + frameGrad(r);
    const an = r.anim && r.style !== "uni";
    const glow = r.halo > 0 ? `0 0 ${(1.8 * r.halo).toFixed(2)}em ${mix(r.style === "arc" ? r.mid : r.light, 80)},` : "";
    return `#wcx .cd.${n}{--frame:${g};${n === "fvf" ? "" : `--mdr:${meaCalque(densK(r), r.mid, 0.3)};--mdt:${r.mid};`}background-size:${pli ? "100% 100%," : ""}${an ? (r.style === "arc" ? "400% 100%" : "300% 100%") : "100% 100%"};animation:${an ? `${pli ? "wcxfm" : "wcxfr"} ${r.speed}s ${r.style === "arc" ? "linear" : "ease-in-out"} infinite alternate` : "none"};box-shadow:${glow}0 .5em 1.2em rgba(0,0,0,.4)}
${n === "fvf" ? "" : pli ? `#wcx .cd.mini.${n}:not(.fvf){--frame:${frameGrad(r)};background-size:auto}\n@container (min-width:100px){#wcx .cd.mini.${n}:not(.fvf){background-image:${meaImage(densK(r), r.dark, 0.5).replace(/ center.*$/, "")},${frameGrad(r)};background-size:100% 100%}}\n#wcx .cd.mini.${n}{--mdr:${meaImage(densK(r), r.mid, 0.3)}}\n` : ""}#wcx .cd.${n}::after{${r.spark ? `content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(.12em .12em at 12% 8%,#fff,transparent),radial-gradient(.1em .1em at 88% 20%,#fff,transparent),radial-gradient(.14em .14em at 6% 70%,#fff,transparent),radial-gradient(.1em .1em at 94% 86%,#fff,transparent),radial-gradient(.12em .12em at 50% 98.5%,#fff,transparent);animation:wcxtw 1.6s ease-in-out infinite alternate` : "content:none"}}
`;
  }
  /* favoris : le même cadre pour toutes les raretés ; doré par défaut, sinon la couleur du joueur, nacrée (Gabriel, 28/12 : le bleu jurait avec la charte) */
  const FAVGOLD = "#F5B544";
  const favCol = () => /^#[0-9a-f]{6}$/i.test(D.fav.c || "") ? D.fav.c : FAVGOLD;
  const favTones = k => ({ mid: k, dark: `color-mix(in srgb,${k} 42%,#06070F)`, light: `color-mix(in srgb,${k} 28%,#fff)` });
  const favFrame = () => favCol().toUpperCase() === FAVGOLD ? { style: "metal", angle: 115, anim: true, speed: 5, halo: 0.45, spark: true, ...favTones(FAVGOLD) } : { style: "nacre", dark: favCol(), mid: favCol(), light: favCol(), anim: true, speed: 5, halo: 0.35, spark: true };
  const favHas = (mini, k) => (D.fav[mini ? "mini" : "big"] || "").split(" ").includes(k);
  const lum = h => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  /* 0.56 : fond foncé réservé aux shiny (Gabriel, 28/12) ; une seule fois, le fond foncé des légendaires revient au papier (ancien fond gardé en secours) */
  if (!load("shiny56", false)) {
    const L = D.look.L, noir = f => lum(f.paper) < 0.2; if (noir(L.fond)) { store("fondL55", L.fond); L.fond = clone(FOND_PRE.standard); saveDesign(); }
    if (DR.L && noir(DR.L.fond)) { DR.L.fond = clone(FOND_PRE.standard); if (same(DR.L, L)) delete DR.L; saveDR(); } store("shiny56", true);
  }
  /* 0.57 : une seule fois, les cadres et le fond shiny restés d'origine prennent les nouveaux ; un réglage du joueur n'est pas touché */
  if (!load("rar57", false)) {
    const pareil = (a, b) => !!a && Object.keys(b).every(k => a[k] === b[k]); let ch = false;
    for (const L of [D.look, DR]) for (const r of Object.keys(CADRE_ANC)) if (L[r] && pareil(L[r].cadre, CADRE_ANC[r])) { L[r].cadre = clone(CADRE_PRE[r]); ch = true; }
    const s = finBy(SHY); if (s && s.look.fond.tex === "courbes" && !s.look.fond.texC && s.look.fond.paper === FOND_PRE.shiny.paper && s.look.fond.ink === FOND_PRE.shiny.ink) { s.look.fond = clone(FOND_PRE.shiny); ch = true; }
    for (const r of Object.keys(DR)) if (same(DR[r], D.look[r])) delete DR[r]; if (ch) { saveDesign(); saveDR(); } store("rar57", true);
  }
  /* 0.58 : une seule fois, le cadrage resté d'origine (Remplit, Centre) passe à Auto */
  if (!load("cad58", false)) {
    let ch = false; const L = [...Object.values(D.look), ...Object.values(DR), ...Object.values(FDR), ...D.fins.map(f => f.look)];
    for (const l of L) for (const k of ["big", "mini"]) { const z = l && l[k]; if (z && z.fit === "cover" && (z.anc || "center") === "center") { z.fit = "auto"; ch = true; } }
    if (ch) { saveDesign(); saveDR(); saveFDR(); } store("cad58", true);
  }
  const rarLine = r => { const x = LK(r).cadre; return lum(x.mid) < 0.3 ? x.light : x.mid; };
  const rarInk = r => { const x = LK(r).cadre; return x.style === "meandres" ||  (lum(x.dark) + lum(x.mid) + lum(x.light)) / 3 > 0.45 ? "#111316" : "#FFFFFF"; };
  function designCSS() {
    let c = `/* WikiUI · design des cartes */
#wcx .cd{--fr:${D.frame}em;border-radius:${D.rad}em}
#wcx .pp{inset:${D.frame}em;border-radius:${Math.max(0.05, D.rad - D.frame)}em}#wcx .sh{inset:${D.frame}em;border-radius:${Math.max(0.05, D.rad - D.frame)}em}
#wcx .im{border-radius:${D.imgRad}em;aspect-ratio:${D.ratio}}
`;
    // :where() : la rareté choisit la règle sans la rendre plus forte que les styles communs
    for (const r of RAR) { const L = LK(r), w = `:where(.r-${r})`, m = L.mini.frame; c += typoCSS(w, L.typo) + sizeCSS(`#wcx .cd${w}:not(.mini)`, L.big) + sizeCSS(`#wcx .cd.mini${w}`, L.mini) + `#wcx .cd.mini${w} .pp,#wcx .cd.mini${w} .sh{inset:${m}em;border-radius:${Math.max(0.05, D.rad - m)}em}\n`; }
    for (const r of RAR) { const k = LK(r).cadre; c += rarCSS("r-" + r, k) + `#wcx .bt-${r}{--bg:${frameGrad(k)};--fg:${rarInk(r)}}\n`; }
    c += rarCSS("fvf", favFrame()) + `#wcx{--fvg:${frameGrad(favFrame())}}\n`; // losange des favoris : le même métal, même sans le cadre
    for (const r of RAR) c += fondCSS("r-" + r, LK(r).fond);
    for (const { id } of D.fins) { // après les raretés, même force : la finition l'emporte
      const F = FK(id), w = `:where(.f-${id})`;
      if (F.typo) c += typoCSS(w, F.typo);
      if (F.big) c += sizePart(`#wcx .cd${w}:not(.mini)`, F.big); if (F.mini) c += sizePart(`#wcx .cd.mini${w}`, F.mini);
      c += fondCSS(id, F.fond);
    }
    return c + (D.css ? "/* CSS libre */\n" + D.css : "");
  }
  function typoCSS(w, T) {
    const F = n => FONTS[n] || FONTS.Inter;
    return `#wcx .cd${w}{font-family:${F(T.body)}}
#wcx :where(.cd${w}) .nm{font-family:${F(T.title)};font-weight:${T.weight};letter-spacing:${T.track}em;text-transform:${T.upper ? "uppercase" : "none"}}
#wcx :where(.cd${w}) .sb b{font-family:${F(T.num)}}
`;
  }
  function sizeCSS(sel, z) {
    return `${sel} .nm{font-size:${z.nsz}em;-webkit-line-clamp:${z.title}}
${sel} .ca{display:${z.desc ? "-webkit-box" : "none"};-webkit-line-clamp:${z.desc || 1};line-height:${z.dlh || 1.25}}
${sel} .tg{display:${z.tags ? "flex" : "none"};font-size:${z.tag}em}
${sel} .sb{font-size:${z.stat}em}
${sel} .pr{display:${z.price ? "flex" : "none"}}
${sel} .rb{display:${z.rarb === false ? "none!important" : "inline-flex"}}
`;
  }
  /* tailles d'une finition : seulement les clés qu'elle règle */
  function sizePart(sel, z) {
    const has = k => z[k] !== undefined, R = [];
    const nm = (has("nsz") ? `font-size:${z.nsz}em;` : "") + (has("title") ? `-webkit-line-clamp:${z.title}` : ""), ca = (has("desc") ? `display:${z.desc ? "-webkit-box" : "none"};-webkit-line-clamp:${z.desc || 1};` : "") + (has("dlh") ? `line-height:${z.dlh}` : ""), tg = (has("tags") ? `display:${z.tags ? "flex" : "none"};` : "") + (has("tag") ? `font-size:${z.tag}em` : "");
    if (nm) R.push([".nm", nm]); if (ca) R.push([".ca", ca]); if (tg) R.push([".tg", tg]);
    if (has("stat")) R.push([".sb", `font-size:${z.stat}em`]); if (has("price")) R.push([".pr", `display:${z.price ? "flex" : "none"}`]);
    if (has("rarb")) R.push([".rb", `display:${z.rarb === false ? "none" : "inline-flex"}!important`]);
    return R.map(([s, v]) => `${sel} ${s}{${v}}\n`).join("");
  }
  /* éditeur ouvert (0.58.2) : seule la feuille de l'endroit où il est affiché suit les essais (site = Paramètres, app = Profil WikiUI) ; toutes les cartes, elles, à la fermeture. DRET = l'autre feuille est en retard */
  let DRET = false, DOU = ""; const edOu = () => !edOn ? "" : setOn() ? "site" : "app";
  const applyDesign = () => { const ou = DOU = edOu(), st = document.getElementById("wcx-design"); if (st && ou !== "site") st.textContent = designCSS(); if (ou !== "app" && document.getElementById("wcx-site")) siteStyle(); DRET = !!ou; };
  const saveCards = () => { if (!dbReady) return; siteDirty(); rsvSoon(); SAVEP = true; clearTimeout(saveT); saveT = setTimeout(() => idbSet("cards", DB).then(() => { SAVEP = false; }).catch(() => {}), 400); }, saveMeta = () => store("meta", META), savePrices = () => { siteDirty(); store("prices", PRICES); }, saveViews = () => store("views", VIEWS), saveUI = () => store("ui", UI);

