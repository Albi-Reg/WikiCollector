  /* ---------- design des cartes (réglages > design, mode développeur) ---------- */
  const FINS = { standard: "Standard", relief: "Relief", negatif: "Négatif", poly: "Polychrome", verre: "Verre", letterpress: "Letterpress", nuit: "Nuit étoilée" };
  const FONTS = { "Inter": "Inter,system-ui,sans-serif", "Système (San Francisco)": "-apple-system,system-ui,sans-serif", "Avenir Next": "'Avenir Next',Avenir,Inter,sans-serif", "Futura": "Futura,'Trebuchet MS',sans-serif", "Helvetica Neue": "'Helvetica Neue',Helvetica,Arial,sans-serif", "Gill Sans": "'Gill Sans','Gill Sans MT',sans-serif", "Georgia": "Georgia,serif", "Baskerville": "Baskerville,'Baskerville Old Face',Georgia,serif", "Didot": "Didot,'Bodoni 72','Bodoni MT',Georgia,serif", "Rockwell": "Rockwell,'Roboto Slab','Courier New',serif", "American Typewriter": "'American Typewriter','Courier New',monospace", "Menlo": "Menlo,ui-monospace,'SF Mono',monospace", "Courier": "'Courier New',Courier,monospace" };
  const TPRE = { "Actuel": { title: "Inter", body: "Inter", num: "Menlo", upper: false, weight: 700, track: 0 },
    "Moderne": { title: "Avenir Next", body: "Avenir Next", num: "Menlo", upper: false, weight: 800, track: -0.01 },
    "Éditorial": { title: "Didot", body: "Georgia", num: "Didot", upper: false, weight: 700, track: 0 },
    "Imprimerie": { title: "Rockwell", body: "Georgia", num: "American Typewriter", upper: false, weight: 800, track: 0 },
    "Classique": { title: "Baskerville", body: "Georgia", num: "Baskerville", upper: false, weight: 700, track: 0 },
    "Machine à écrire": { title: "American Typewriter", body: "American Typewriter", num: "Courier", upper: false, weight: 700, track: 0 },
    "Affiche": { title: "Futura", body: "Futura", num: "Futura", upper: true, weight: 800, track: 0.03 } };
  const RST = { metal: "Métal", degrade: "Dégradé", uni: "Uni", arc: "Arc-en-ciel" };
  const TEX = { none: "Aucune", grain: "Grain", lignes: "Lignes", hachures: "Hachures", points: "Points", toile: "Toile" };
  const SHI = { none: "Aucune", holo: "Holographique", reflet: "Reflet", paillettes: "Paillettes", brosse: "Métal brossé" };
  const BLEND = { overlay: "Superposition", screen: "Écran", "soft-light": "Lumière douce", "color-dodge": "Densité −", multiply: "Produit", normal: "Normal" };
  /* design livré avec le build : c'est ce bloc que Claude remplace quand Gabriel envoie un wcx-design.json */
  const DESIGN_DEFAULT = {
    v: 4, favc: "", rad: 0.9, frame: 0.42, inner: 0.55, imgRad: 0.15, ratio: "4/3",
    big: { nsz: 1.15, stat: 1, tag: 0.5, title: 2, desc: 2, tags: true, price: true, tstyle: "line", rarb: true, img: "auto", fit: "cover", anc: "center", dlh: 1.25 },
    mini: { nsz: 1.5, stat: 1.25, tag: 0.75, title: 2, desc: 0, tags: true, price: true, frame: 0.42, tstyle: "line", rarb: true, img: "auto", fit: "cover", anc: "center", dlh: 1.25 },
    typo: Object.assign({ preset: "Actuel" }, TPRE["Actuel"]),
    finDefault: "standard",
    histMin: 20,
    badges: { big: true, mini: false, q: [40, 60, 75, 90, 100], v: [2000, 5000, 15000, 50000, 200000] },
    rar: {
      C: { style: "degrade", dark: "#B9B4AA", mid: "#DCD8D0", light: "#EFECE6", angle: 160, anim: false, speed: 6, halo: 0, spark: false, fin: "" },
      PC: { style: "metal", dark: "#6E3415", mid: "#D98C5C", light: "#FFD2B0", angle: 115, anim: false, speed: 6, halo: 0, spark: false, fin: "" },
      R: { style: "metal", dark: "#6E757F", mid: "#B8BEC6", light: "#FFFFFF", angle: 115, anim: false, speed: 6, halo: 0, spark: false, fin: "" },
      SR: { style: "metal", dark: "#7A5210", mid: "#E9C46A", light: "#FFF4C8", angle: 115, anim: false, speed: 6, halo: 0, spark: false, fin: "" },
      UR: { style: "arc", dark: "#FF7EB6", mid: "#8CF0B4", light: "#7CC8FF", angle: 115, anim: true, speed: 6, halo: 0, spark: false, fin: "" },
      L: { style: "metal", dark: "#0B0B12", mid: "#2A2340", light: "#E9C46A", angle: 135, anim: true, speed: 5, halo: 0.45, spark: true, fin: "" }
    },
    fin: {
      standard: { paper: "#FBFAF7", alpha: 1, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 },
      relief: { paper: "#F2EEE6", alpha: 1, ink: "#1B1A17", tex: "hachures", texO: 0.3, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: true, imgI: 0.6 },
      negatif: { paper: "#16171A", alpha: 1, ink: "#F4F1EA", tex: "none", texO: 0.4, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 },
      poly: { paper: "#FBFAF7", alpha: 0.55, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 0.5, blend: "soft-light", anim: true, img: false, imgI: 0.5 },
      verre: { paper: "#FFFFFF", alpha: 0.08, ink: "#FFFFFF", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 1, blend: "screen", anim: true, img: true, imgI: 0.6, blur: 0.3 },
      letterpress: { paper: "#F2EDE2", alpha: 1, ink: "#1D2B4A", tex: "toile", texO: 0.5, texS: 1, shine: "none", shO: 0.8, blend: "multiply", anim: false, img: true, imgI: 0.5 },
      nuit: { paper: "#14121C", alpha: 1, ink: "#F3EBD2", tex: "none", texO: 0.4, texS: 1, shine: "paillettes", shO: 1, blend: "screen", anim: true, img: false, imgI: 0.5 }
    },
    css: ""
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  function mergeDesign(d) {
    const out = clone(DESIGN_DEFAULT); if (!d || typeof d !== "object") return out;
    for (const k of ["rad", "frame", "inner", "imgRad", "ratio", "finDefault", "css", "favc"]) if (d[k] != null) out[k] = d[k];
    if (d.big) Object.assign(out.big, d.big); if (d.mini) Object.assign(out.mini, d.mini);
    if (d.nsz != null && !d.big) out.big.nsz = d.nsz;
    if (d.typo) Object.assign(out.typo, d.typo);
    if (d.badges) Object.assign(out.badges, d.badges);
    if (typeof d.histMin === "number") out.histMin = d.histMin;
    for (const r of Object.keys(out.rar)) if (d.rar && d.rar[r]) Object.assign(out.rar[r], d.rar[r]);
    for (const f of Object.keys(out.fin)) if (d.fin && d.fin[f]) Object.assign(out.fin[f], d.fin[f]);
    if (!(d.v >= 2)) { // ancien format : finitions imposées à UR/L et ancien Verre remplacés par les nouveaux réglages
      if (d.rar && d.rar.UR && d.rar.UR.fin === "poly") out.rar.UR.fin = "";
      if (d.rar && d.rar.L && d.rar.L.fin === "nuit") out.rar.L.fin = "";
      out.fin.verre = clone(DESIGN_DEFAULT.fin.verre);
    }
    if (!(d.v >= 4)) { // 0.33 : nouveau Polychrome, seulement s'il était resté au réglage d'origine
      const p = out.fin.poly; if (p.paper === "#FBFAF7" && p.alpha === 1 && p.ink === "#1B1A17" && p.tex === "none" && p.shine === "holo" && p.shO === 0.5 && p.blend === "overlay" && p.anim === true && !p.img) out.fin.poly = clone(DESIGN_DEFAULT.fin.poly);
    }
    out.v = 4;
    return out;
  }
  let D = mergeDesign(load("design", null));
  const saveDesign = () => store("design", D);
  if (!load("dreset09", false)) { D = mergeDesign(null); saveDesign(); store("dreset09", true); } // 0.9 : retour au design de base (demande de Gabriel)
  const finOf = r => (D.rar[r] && D.rar[r].fin) || D.finDefault || "standard";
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
  function finCSS(name, f) {
    const sel = `#wcx .cd.f-${name}`, base = f.alpha < 1 ? mix(f.paper, f.alpha * 100) : f.paper, t = texLayer(f), [sh, sz, an] = shineOf(f);
    return `${sel}{--paper:${t ? t + "," : ""}${base};--ink:${f.ink};--soft:${mix(f.ink, 62)};--stat:${mix(f.ink, 9)};--line:${mix(f.ink, 22)};--shine:${sh};--blend:${f.blend};--so:${f.shine === "paillettes" ? 1 : f.shO}}
${sel} .sh{background-size:${sz};animation:${f.anim ? an : "none"}}
${name === "verre" ? `${sel}{background:none!important;box-shadow:0 .5em 1.2em rgba(0,0,0,.35)}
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
  function frameGrad(r) {
    const m = `color-mix(in srgb,${r.dark},${r.mid})`;
    if (r.style === "uni") return r.mid;
    if (r.style === "degrade") return `linear-gradient(${r.angle}deg,${r.light},${r.mid} 55%,${r.dark})`;
    if (r.style === "arc") return `linear-gradient(${r.angle}deg,${r.dark} 0%,${r.mid} 16%,${r.light} 33%,${r.dark} 50%,${r.mid} 66%,${r.light} 83%,${r.dark} 100%)`;
    return `linear-gradient(${r.angle}deg,${r.dark} 0%,${r.mid} 20%,${m} 38%,${r.light} 50%,${m} 62%,${r.mid} 80%,${r.dark} 100%)`;
  }
  function rarCSS(n, r) {
    const g = frameGrad(r);
    const an = r.anim && r.style !== "uni";
    const glow = r.halo > 0 ? `0 0 ${(1.8 * r.halo).toFixed(2)}em ${mix(r.style === "arc" ? r.mid : r.light, 80)},` : "";
    return `#wcx .cd.r-${n}{--frame:${g};background-size:${an ? (r.style === "arc" ? "400% 100%" : "300% 100%") : "100% 100%"};animation:${an ? `wcxfr ${r.speed}s ${r.style === "arc" ? "linear" : "ease-in-out"} infinite alternate` : "none"};box-shadow:${glow}0 .5em 1.2em rgba(0,0,0,.4)}
#wcx .cd.r-${n}::after{${r.spark ? `content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(.12em .12em at 12% 8%,#fff,transparent),radial-gradient(.1em .1em at 88% 20%,#fff,transparent),radial-gradient(.14em .14em at 6% 70%,#fff,transparent),radial-gradient(.1em .1em at 94% 86%,#fff,transparent),radial-gradient(.12em .12em at 50% 98.5%,#fff,transparent);animation:wcxtw 1.6s ease-in-out infinite alternate` : "content:none"}}
`;
  }
  /* cadre des favoris (réglage « Favori : Cadre ») : doré WikiUI animé par défaut ; couleur du joueur = garde l'animation, le halo et les étincelles de la rareté */
  const FAVOR = "#F5B544";
  function favFrame(r) { const c = /^#[0-9a-f]{6}$/i.test(D.favc || "") ? D.favc : "", k = c || FAVOR, o = { ...r, style: "metal", angle: 115, mid: k, dark: `color-mix(in srgb,${k} 42%,#1a0f00)`, light: `color-mix(in srgb,${k} 35%,#fff)` }; return c ? o : Object.assign(o, { anim: true, speed: 5, spark: true }); }
  const lum = h => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const rarLine = r => { const x = D.rar[r]; return lum(x.mid) < 0.3 ? x.light : x.mid; };
  const rarInk = r => { const x = D.rar[r]; return (lum(x.dark) + lum(x.mid) + lum(x.light)) / 3 > 0.45 ? "#111316" : "#FFFFFF"; };
  function designCSS() {
    const T = D.typo, F = n => FONTS[n] || FONTS.Inter;
    let c = `/* WikiUI · design des cartes */
#wcx .cd{--fr:${D.frame}em;border-radius:${D.rad}em;font-family:${F(T.body)}}
#wcx .pp{inset:${D.frame}em;border-radius:${Math.max(0.05, D.rad - D.frame)}em}#wcx .sh{inset:${D.frame}em;border-radius:${Math.max(0.05, D.rad - D.frame)}em}
#wcx .im{border-radius:${D.imgRad}em;aspect-ratio:${D.ratio}}
#wcx .nm{font-family:${F(T.title)};font-weight:${T.weight};letter-spacing:${T.track}em;text-transform:${T.upper ? "uppercase" : "none"}}
#wcx .sb b{font-family:${F(T.num)}}
${sizeCSS("#wcx .cd:not(.mini)", D.big)}${sizeCSS("#wcx .cd.mini", D.mini)}#wcx .cd.mini .pp,#wcx .cd.mini .sh{inset:${D.mini.frame}em;border-radius:${Math.max(0.05, D.rad - D.mini.frame)}em}
`;
    for (const r of RAR) c += rarCSS(r, D.rar[r]) + `#wcx .bt-${r}{--bg:${frameGrad(D.rar[r])};--fg:${rarInk(r)}}\n`;
    for (const r of RAR) c += rarCSS(r + ".fvf", favFrame(D.rar[r]));
    for (const f of Object.keys(FINS)) c += finCSS(f, D.fin[f]);
    return c + (D.css ? "/* CSS libre */\n" + D.css : "");
  }
  function sizeCSS(sel, z) {
    return `${sel} .nm{font-size:${z.nsz}em;-webkit-line-clamp:${z.title}}
${sel} .ca{display:${z.desc ? "-webkit-box" : "none"};-webkit-line-clamp:${z.desc || 1}}
${sel} .tg{display:${z.tags ? "flex" : "none"};font-size:${z.tag}em}
${sel} .sb{font-size:${z.stat}em}
${sel} .pr{display:${z.price ? "flex" : "none"}}
${sel} .ca{line-height:${z.dlh || 1.25}}
${sel} .rb{display:${z.rarb === false ? "none!important" : "inline-flex"}}
`;
  }
  const applyDesign = () => { const st = document.getElementById("wcx-design"); if (st) st.textContent = designCSS(); };
  const saveCards = () => { if (!dbReady) return; clearTimeout(saveT); saveT = setTimeout(() => idbSet("cards", DB).catch(() => {}), 400); }, saveMeta = () => store("meta", META), savePrices = () => store("prices", PRICES), saveViews = () => store("views", VIEWS), saveUI = () => store("ui", UI);

