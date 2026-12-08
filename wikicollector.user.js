// ==UserScript==
// @name         WikiCollector — surcouche WikiMasters
// @namespace    https://albi-reg.github.io/WikiCollector/
// @version      0.6.0
// @description  Collection personnalisable, vues enregistrables, fiche carte tactile et prix moyens mémorisés pour WikiMasters. Ne joue jamais à ta place.
// @match        https://www.wiki-masters.com/*
// @match        https://wiki-masters.com/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// @updateURL    https://raw.githubusercontent.com/Albi-Reg/WikiCollector/main/wikicollector.user.js
// @downloadURL  https://raw.githubusercontent.com/Albi-Reg/WikiCollector/main/wikicollector.user.js
// ==/UserScript==
(function () {
  "use strict";
  if (window.__wcx) return;
  window.__wcx = true;

  /* ---------- stockage local (sur cet appareil, dans ce navigateur) ---------- */
  const K = "wcx:";
  const load = (k, d) => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch (e) { console.warn("[WikiCollector] stockage plein ?", e); } };

  /* la collection (plusieurs milliers de cartes) dépasse la place de localStorage : elle va dans IndexedDB */
  let DB = {}, dbReady = false;
  const idb = () => new Promise((res, rej) => { const q = indexedDB.open("wikicollector", 1); q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  async function idbGet(k) { const d = await idb(); return new Promise(res => { const t = d.transaction("kv").objectStore("kv").get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(undefined); }); }
  async function idbSet(k, v) { const d = await idb(); return new Promise(res => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); }
  const slim = e => ({ id: e.id, user_id: e.user_id, count: e.count, starred: e.starred, is_shiny: e.is_shiny, obtained_at: e.obtained_at, snapshot_rarity: e.snapshot_rarity, tags: (e.tags || []).map(t => ({ id: t.id, name: t.name, color: t.color })), card: { id: e.card.id, atk: e.card.atk, def: e.card.def, rarity: e.card.rarity, q_score: e.card.q_score, category: e.card.category, image_url: e.card.image_url, hide_image: e.card.hide_image, pageviews: e.card.pageviews, wikipedia_url: e.card.wikipedia_url, wikipedia_title: e.card.wikipedia_title } });
  let saveT;
  let META = load("meta", { syncedAt: 0, total: null });
  let PRICES = load("prices", {});       // card id -> { RAR: {avg, n, week, at} }
  let VIEWS = load("views", [{ id: "tous", name: "Toutes", group: "none", sort: "recent", rar: [], tags: [], fav: false, priced: false, cols: 3, q: "", img: "all", fold: [], per: 100 }]);
  let UI = load("ui", { view: "tous", open: false });
  let PAGE = {}, SHOWN = 150, growOK = true;
  let QUEUE = load("pq", []), qMode = false; const saveQ = () => store("pq", QUEUE);
  let CS = load("cardstyle", {}); const saveCS = () => store("cardstyle", CS); // style propre à une carte (clé : id de la carte) // page affichée par vue (non mémorisée) ; nombre de cartes déjà dévoilées en mode infini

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
    v: 3, rad: 0.9, frame: 0.42, inner: 0.55, imgRad: 0.4, ratio: "4/3",
    big: { nsz: 1.15, stat: 1, tag: 0.5, title: 2, desc: 2, tags: true, price: true },
    mini: { nsz: 1.5, stat: 1.25, tag: 0.75, title: 2, desc: 0, tags: true, price: true, frame: 0.42 },
    typo: Object.assign({ preset: "Actuel" }, TPRE["Actuel"]),
    finDefault: "standard",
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
      poly: { paper: "#FBFAF7", alpha: 1, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "holo", shO: 0.5, blend: "overlay", anim: true, img: false, imgI: 0.5 },
      verre: { paper: "#FFFFFF", alpha: 0.08, ink: "#FFFFFF", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 1, blend: "screen", anim: true, img: true, imgI: 0.6, blur: 0.3 },
      letterpress: { paper: "#F2EDE2", alpha: 1, ink: "#1D2B4A", tex: "toile", texO: 0.5, texS: 1, shine: "none", shO: 0.8, blend: "multiply", anim: false, img: true, imgI: 0.5 },
      nuit: { paper: "#14121C", alpha: 1, ink: "#F3EBD2", tex: "none", texO: 0.4, texS: 1, shine: "paillettes", shO: 1, blend: "screen", anim: true, img: false, imgI: 0.5 }
    },
    css: ""
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  function mergeDesign(d) {
    const out = clone(DESIGN_DEFAULT); if (!d || typeof d !== "object") return out;
    for (const k of ["rad", "frame", "inner", "imgRad", "ratio", "finDefault", "css"]) if (d[k] != null) out[k] = d[k];
    if (d.big) Object.assign(out.big, d.big); if (d.mini) Object.assign(out.mini, d.mini);
    if (d.nsz != null && !d.big) out.big.nsz = d.nsz;
    if (d.typo) Object.assign(out.typo, d.typo);
    for (const r of Object.keys(out.rar)) if (d.rar && d.rar[r]) Object.assign(out.rar[r], d.rar[r]);
    for (const f of Object.keys(out.fin)) if (d.fin && d.fin[f]) Object.assign(out.fin[f], d.fin[f]);
    if (!(d.v >= 2)) { // ancien format : finitions imposées à UR/L et ancien Verre remplacés par les nouveaux réglages
      if (d.rar && d.rar.UR && d.rar.UR.fin === "poly") out.rar.UR.fin = "";
      if (d.rar && d.rar.L && d.rar.L.fin === "nuit") out.rar.L.fin = "";
      out.fin.verre = clone(DESIGN_DEFAULT.fin.verre);
    }
    out.v = 3;
    return out;
  }
  let D = mergeDesign(load("design", null));
  const saveDesign = () => store("design", D);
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
  function designCSS() {
    const T = D.typo, F = n => FONTS[n] || FONTS.Inter;
    let c = `/* WikiCollector · design des cartes */
#wcx .cd{border-radius:${D.rad}em;font-family:${F(T.body)}}
#wcx .pp{inset:${D.frame}em;border-radius:${D.inner}em}#wcx .sh{inset:${D.frame}em;border-radius:${D.inner}em}
#wcx .im{border-radius:${D.imgRad}em;aspect-ratio:${D.ratio}}
#wcx .nm{font-family:${F(T.title)};font-weight:${T.weight};letter-spacing:${T.track}em;text-transform:${T.upper ? "uppercase" : "none"}}
#wcx .sb b{font-family:${F(T.num)}}
${sizeCSS("#wcx .cd:not(.mini)", D.big)}${sizeCSS("#wcx .cd.mini", D.mini)}#wcx .cd.mini .pp,#wcx .cd.mini .sh{inset:${D.mini.frame}em}
`;
    for (const r of RAR) c += rarCSS(r, D.rar[r]);
    for (const f of Object.keys(FINS)) c += finCSS(f, D.fin[f]);
    return c + (D.css ? "/* CSS libre */\n" + D.css : "");
  }
  function sizeCSS(sel, z) {
    return `${sel} .nm{font-size:${z.nsz}em;-webkit-line-clamp:${z.title}}
${sel} .ca{display:${z.desc ? "-webkit-box" : "none"};-webkit-line-clamp:${z.desc || 1}}
${sel} .tg{display:${z.tags ? "flex" : "none"};font-size:${z.tag}em}
${sel} .sb{font-size:${z.stat}em}
${sel} .pr{display:${z.price ? "block" : "none"}}
`;
  }
  const applyDesign = () => { const st = document.getElementById("wcx-design"); if (st) st.textContent = designCSS(); };
  const saveCards = () => { if (!dbReady) return; clearTimeout(saveT); saveT = setTimeout(() => idbSet("cards", DB).catch(() => {}), 400); }, saveMeta = () => store("meta", META), savePrices = () => store("prices", PRICES), saveViews = () => store("views", VIEWS), saveUI = () => store("ui", UI);

  /* ---------- lecture passive des réponses que le site charge déjà ---------- */
  const nativeFetch = window.fetch.bind(window);
  function absorbCollection(json, replaceAll) {
    const list = (json && json.collection) || [];
    if (replaceAll) DB = {};
    for (const e of list) if (e && e.id && e.card) DB[e.id] = slim(e);
    saveCards();
    return list.length;
  }
  function pickAvg(o) {
    if (!o || typeof o !== "object") return null;
    for (const k of ["avg", "average", "avg_price", "mean", "average_price", "avgPrice", "price", "value"]) if (typeof o[k] === "number") return o[k];
    for (const [k, v] of Object.entries(o)) if (typeof v === "number" && /avg|mean|moy/i.test(k)) return v;
    return null;
  }
  function absorbPrice(cardId, json) {
    const by = json && json.by_rarity; if (!by) return;
    const rec = PRICES[cardId] || {};
    for (const [rar, d] of Object.entries(by)) {
      const weeks = (d && d.weekly) || [];
      // dernière semaine avec un prix (le site affiche la moyenne de la dernière semaine avec des ventes)
      for (let i = weeks.length - 1; i >= 0; i--) {
        const w = weeks[i], a = pickAvg(w);
        if (a != null) { rec[rar] = { avg: Math.round(a), n: w.count ?? w.sales ?? w.n ?? null, week: w.start || null, at: Date.now() }; break; }
      }
    }
    rec._checked = Date.now();
    PRICES[cardId] = rec; savePrices();
  }
  /* identifiants de session : recopiés des requêtes que le site envoie lui-même à sa base Supabase */
  const SB_DEFAULT = "https://cyrxjeppjqsxxjayfrur.supabase.co";
  let AUTH = Object.assign({ base: SB_DEFAULT, apikey: null, token: null }, load("auth", {}));
  delete AUTH.token; // le jeton n'est gardé qu'en mémoire
  function hdr(h, k) { if (!h) return null; if (typeof h.get === "function") return h.get(k); const f = Object.keys(h).find(x => x.toLowerCase() === k); return f ? h[f] : null; }
  function captureAuth(url, input, init) {
    const m = url.match(/^(https:\/\/[^/]+)\/rest\/v1\//); if (!m) return;
    const h = (init && init.headers) || (input && input.headers);
    const key = hdr(h, "apikey"), au = hdr(h, "authorization");
    if (key) AUTH.apikey = key;
    if (au && /^Bearer /i.test(au) && au.slice(7) !== key) AUTH.token = au.slice(7);
    AUTH.base = m[1]; store("auth", { base: AUTH.base, apikey: AUTH.apikey });
  }
  function cookieToken() {
    try {
      const jar = {}; document.cookie.split(/;\s*/).forEach(c => { const i = c.indexOf("="); jar[c.slice(0, i)] = decodeURIComponent(c.slice(i + 1)); });
      const name = Object.keys(jar).find(k => /^sb-.*-auth-token(\.0)?$/.test(k)); if (!name) return null;
      const base = name.replace(/\.0$/, ""); let raw = jar[base] || "";
      if (!raw) for (let i = 0; jar[base + "." + i] != null; i++) raw += jar[base + "." + i];
      if (raw.startsWith("base64-")) raw = atob(raw.slice(7).replace(/-/g, "+").replace(/_/g, "/"));
      const j = JSON.parse(raw); return j.access_token || (Array.isArray(j) ? j[0] : null);
    } catch (e) { return null; }
  }
  async function rest(method, path, body, prefer) {
    const token = AUTH.token || cookieToken();
    if (!AUTH.apikey || !token) throw new Error("Connexion pas encore détectée : recharge la page WikiMasters puis réessaie.");
    const r = await nativeFetch(AUTH.base + "/rest/v1/" + path, { method, headers: { apikey: AUTH.apikey, Authorization: "Bearer " + token, "Content-Type": "application/json", Prefer: prefer || "return=minimal" }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { AUTH.token = null; throw new Error("Session à rafraîchir : recharge la page WikiMasters."); }
    if (!r.ok) throw new Error("WikiMasters a refusé (" + r.status + ").");
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  const uid = () => { const e = Object.values(DB).find(x => x.user_id); return e ? e.user_id : null; };
  let TAGS = load("tags", []); // toutes tes étiquettes, même celles posées sur aucune carte
  async function loadTags() {
    const u = uid(); if (!u) return;
    try { const t = await rest("GET", `tags?select=*&user_id=eq.${u}&order=name.asc`, null, "return=representation"); if (Array.isArray(t)) { TAGS = t; store("tags", TAGS); } } catch (e) {}
  }
  async function setTag(ucIds, tag, on) {
    if (on) await rest("POST", "user_card_tags?on_conflict=user_card_id,tag_id", ucIds.map(id => ({ user_card_id: id, tag_id: tag.id })), "resolution=ignore-duplicates,return=minimal");
    else for (const id of ucIds) await rest("DELETE", `user_card_tags?user_card_id=eq.${id}&tag_id=eq.${tag.id}`);
    for (const id of ucIds) { const e = DB[id]; if (!e) continue; e.tags = (e.tags || []).filter(t => t.id !== tag.id); if (on) e.tags.push(tag); }
    saveCards();
  }
  async function createTag(name) {
    const u = uid(); if (!u) throw new Error("Synchronise d'abord ta collection.");
    const cols = ["#38bdf8", "#4ade80", "#f4a4c0", "#c084fc", "#ffd977", "#fb923c", "#86efac", "#9ba50e"];
    const t = await rest("POST", "tags?select=*", { user_id: u, name: name.trim().slice(0, 48), color: cols[Math.floor(Math.random() * cols.length)] }, "return=representation");
    const tag = Array.isArray(t) ? t[0] : t; if (tag) { TAGS.push(tag); store("tags", TAGS); } return tag;
  }
  const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
  async function bulkStar(ids, on) {
    for (const part of chunks(ids, 100)) await rest("PATCH", `user_cards?id=in.(${part.join(",")})`, { starred: on });
    ids.forEach(id => { if (DB[id]) DB[id].starred = on; }); saveCards();
  }
  async function bulkUntag(ids, tagId) {
    for (const part of chunks(ids, 100)) await rest("DELETE", `user_card_tags?tag_id=eq.${tagId}&user_card_id=in.(${part.join(",")})`);
    ids.forEach(id => { const e = DB[id]; if (e) e.tags = (e.tags || []).filter(t => t.id !== tagId); }); saveCards();
  }
  async function recycle(ids) {
    const r = await nativeFetch("/api/user-cards/bulk-discard", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ card_ids: ids }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "WikiMasters a refusé le recyclage (" + r.status + ").");
    const failed = new Set((j.failed || []).map(x => typeof x === "string" ? x : x && (x.id || x.card_id)));
    ids.forEach(id => { if (!failed.has(id)) delete DB[id]; }); saveCards();
    return j;
  }
  async function setStar(id, on) {
    await rest("PATCH", `user_cards?id=eq.${id}`, { starred: on });
    if (DB[id]) { DB[id].starred = on; saveCards(); }
  }

  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
    try { captureAuth(url, input, init); } catch (e) {}
    const p = nativeFetch(input, init);
    try {
      if (/\/api\/my-collection(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(j => { absorbCollection(j, false); if (UI.open) render(); }).catch(() => {});
      }
      const m = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/price-history/);
      if (m) p.then(r => r.clone().json()).then(j => { absorbPrice(m[1], j); if (UI.open) render(); }).catch(() => {});
    } catch (e) {}
    return p;
  };

  /* ---------- synchronisation : mêmes pages que le site, une à une, à ta demande ---------- */
  let syncing = null;
  /* synchro rapide : s'arrête dès que deux pages d'affilée ne contiennent rien de nouveau.
     synchro complète : relit tout, et retire les cartes vendues ou recyclées. */
  const sig = e => [e.count, e.starred, (e.tags || []).map(t => t.id).sort().join(",")].join("|");
  async function sync(full) {
    if (syncing || !dbReady) return;
    full = full || !Object.keys(DB).length;
    syncing = { page: 0, n: 0, full }; render();
    const fresh = full ? {} : null; let calm = 0, changed = 0;
    try {
      for (let page = 0; page < 300; page++) {
        syncing.page = page + 1; render();
        const r = await nativeFetch(`/api/my-collection?page=${page}&stats=0&sort=recent`, { credentials: "same-origin" });
        if (r.status === 401) throw new Error("Session expirée : reconnecte-toi à WikiMasters.");
        if (!r.ok) throw new Error("WikiMasters a répondu " + r.status + ".");
        const j = await r.json(), list = j.collection || [];
        let news = 0;
        for (const e of list) {
          if (!e || !e.id || !e.card) continue;
          const s2 = slim(e); if (!DB[e.id] || sig(DB[e.id]) !== sig(s2)) news++;
          if (full) fresh[e.id] = s2; else DB[e.id] = s2;
        }
        changed += news; syncing.n += list.length;
        if (list.length < 50) break;
        if (!full) { calm = news ? 0 : calm + 1; if (calm >= 2) break; }
        await new Promise(res => setTimeout(res, 900)); // rythme d'un humain qui fait défiler
      }
      if (full) DB = fresh;
      saveCards();
      META.syncedAt = Date.now(); if (full) META.fullAt = Date.now(); META.total = Object.keys(DB).length; saveMeta();
      toast(full ? `${META.total} cartes synchronisées` : changed ? `${changed} carte${changed > 1 ? "s" : ""} mise${changed > 1 ? "s" : ""} à jour` : "Collection à jour");
    } catch (e) { toast(e.message || "Synchronisation impossible."); }
    syncing = null; render();
  }
  async function refreshPrice(cardId, rar) {
    let ok = false;
    try {
      const r = await nativeFetch(`/api/marketplace/cards/${cardId}/price-history`, { credentials: "same-origin" });
      if (!r.ok) throw 0;
      absorbPrice(cardId, await r.json());
      const x = (PRICES[cardId] || {})[rar];
      toast(x ? `✓ Prix actualisé : ${nf(x.avg)} W` : "✓ Prix actualisé : aucune vente récente");
      ok = true;
    } catch (e) { toast("✕ Prix indisponible pour le moment."); }
    return ok;
  }

  /* ---------- données ---------- */
  const RAR = ["C", "PC", "R", "SR", "UR", "L"];
  const RN = { C: "Commune", PC: "Peu commune", R: "Rare", SR: "Super rare", UR: "Ultra rare", L: "Légendaire" };
  const SORTS = { recent: "Plus récentes", rarity: "Rareté", atk: "Attaque", def: "Défense", q: "Qualité", views: "Popularité", price: "Prix moyen", name: "Nom" };
  const GROUPS = { none: "Aucun", rarity: "Rareté", tag: "Tag", category: "Catégorie" };
  const rarOf = e => e.snapshot_rarity || e.card.rarity;
  const priceOf = e => { const p = PRICES[e.card.id]; return p && p[rarOf(e)] ? p[rarOf(e)] : null; };
  const all = () => Object.values(DB);
  const hasImg = e => !!(e.card.image_url && !e.card.hide_image);
  function allTags() {
    const m = new Map();
    for (const e of all()) for (const t of e.tags || []) { const x = m.get(t.id) || Object.assign({ n: 0 }, t); x.n++; m.set(t.id, x); }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }
  const cur = () => VIEWS.find(v => v.id === UI.view) || VIEWS[0];
  function listFor(v) {
    const q = (v.q || "").trim().toLowerCase();
    let L = all().filter(e =>
      (!v.rar.length || v.rar.includes(rarOf(e))) &&
      (!v.tags.length || (e.tags || []).some(t => v.tags.includes(t.id))) &&
      (!v.fav || e.starred) && (!v.nofav || !e.starred) && (!v.notag || !(e.tags || []).length) && (!v.priced || priceOf(e)) &&
      (!v.img || v.img === "all" || (v.img === "with") === hasImg(e)) &&
      (!q || (e.card.wikipedia_title + " " + (e.card.category || "")).toLowerCase().includes(q)));
    const by = {
      recent: (a, b) => (b.obtained_at || "").localeCompare(a.obtained_at || ""),
      rarity: (a, b) => RAR.indexOf(rarOf(b)) - RAR.indexOf(rarOf(a)) || b.card.atk - a.card.atk,
      atk: (a, b) => b.card.atk - a.card.atk, def: (a, b) => b.card.def - a.card.def,
      q: (a, b) => (b.card.q_score || 0) - (a.card.q_score || 0), views: (a, b) => (b.card.pageviews || 0) - (a.card.pageviews || 0),
      price: (a, b) => ((priceOf(b) || {}).avg ?? -1) - ((priceOf(a) || {}).avg ?? -1),
      name: (a, b) => a.card.wikipedia_title.localeCompare(b.card.wikipedia_title, "fr")
    };
    return L.sort(by[v.sort] || by.recent);
  }
  function groupsFor(v, L) {
    if (v.group === "none") return [[null, L]];
    const g = new Map(), push = (k, e) => { if (!g.has(k)) g.set(k, []); g.get(k).push(e); };
    for (const e of L) {
      if (v.group === "rarity") push(rarOf(e), e);
      else if (v.group === "tag") { const ts = e.tags || []; if (!ts.length) push("∅", e); else ts.forEach(t => push(t.name, e)); }
      else push(e.card.category || "Sans catégorie", e);
    }
    let keys = [...g.keys()];
    if (v.group === "rarity") keys.sort((a, b) => RAR.indexOf(b) - RAR.indexOf(a));
    else keys.sort((a, b) => (a === "∅") - (b === "∅") || g.get(b).length - g.get(a).length);
    return keys.map(k => [v.group === "rarity" ? RN[k] : k === "∅" ? "Sans tag" : k, g.get(k), k]);
  }

  /* ---------- rendu ---------- */
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = n => n == null ? "—" : Number(n).toLocaleString("fr-FR");
  const ago = t => { if (!t) return ""; const d = (Date.now() - t) / 864e5; return d < 1 ? "aujourd'hui" : d < 2 ? "hier" : `il y a ${Math.floor(d)} j`; };
  const THEMES = [
    ["sport", "⚽", "#3FA36B", /football|joueu|cycliste|athl|sport|club|championnat|coupe du|ballon|tennis|rugby|handball|basket|boxe|karat|judo|aïkido|olymp|équipe d/],
    ["cine", "🎬", "#C2547A", /film|série|feuilleton|réalisat|acteur|actrice|cinéma|télévis|animat(eur|rice) de|émission|documentaire|dessin animé|anime|manga/],
    ["musique", "🎵", "#9B5DE5", /groupe de|chanteu|musici|album|chanson|compositeu|rock|rap|jazz|opéra|orchestre|disque|single|rappeu|dj /],
    ["lieu", "📍", "#2E86AB", /commune|ville|village|départe|région|pays|province|île|rivière|fleuve|montagne|lac|quartier|capitale|arrondissement|canton|château|église|cathédrale|monument|gare|aéroport|rue |place |pont |parc |musée|stade/],
    ["nature", "🌿", "#5B8C2A", /espèce|genre d|plante|animal|oiseau|insecte|araign|poisson|mammif|reptile|arbre|champignon|fleur|bactérie|virus|famille d/],
    ["science", "🔬", "#3A7CA5", /mathémat|physi|chimi|astronom|molécul|composé|théorème|maladie|médic|biolog|astéroïde|galaxie|étoile|planète|comète|gène|protéine|hormone|cancer|syndrome|unité de/],
    ["arts", "🎨", "#D17A22", /peintre|sculpt|écrivain|roman|poète|poème|livre|littér|manuscrit|typograph|graphiste|architect|tableau|illustrat|dessinat|bande dessinée|imprim|gravure|photograph|œuvre/],
    ["histoire", "🏛", "#8C6A4F", /guerre|bataille|homme d'état|femme d'état|politique|parti |révolution|émeutes|empire|roi |reine|président|ministre|traité|dynastie|siècle|militaire|général|massacre|attentat|loi |police/],
    ["religion", "🕯", "#6D5BB5", /relig|dieu|divinité|philosoph|ésotér|théolog|mystique|bible|biblique|saint |sainte|prophète|culte|spiritu|mythologi|talmud|coran|bouddh|hindou/],
    ["tech", "💻", "#4A6FA5", /logiciel|site |site internet|informati|ordinateur|internet|jeu vidéo|langage de|application|réseau|processeur|smartphone|technolog|robot|algorithme|système d'exploitation/],
    ["orga", "🏢", "#7A7A7A", /entreprise|société|marque|organisation|association|syndicat|fondation|institution|agence|banque|compagnie|école|université|journal|magazine|chaîne de/],
    ["cuisine", "🍽", "#C0392B", /plat |cuisine|fromage|vin |boisson|fruit|légume|recette|pâtisserie|bière|alcool|épice|sauce|cépage/],
    ["personne", "👤", "#A08F6E", /journaliste|humoriste|homme|femme|personnalité|militant|avocat|médecin|chercheu|professeu|ingénieu|explorateu|aventuri|influenceu|youtubeu|mannequin|entrepreneu|écrivaine|né |née /]
  ];
  const themeOf = c => { const t = ((c.category || "") + " " + (c.wikipedia_title || "")).toLowerCase(); for (const th of THEMES) if (th[3].test(t)) return th; return null; };
  const prox = u => "/_next/image?url=" + encodeURIComponent(u) + "&w=384&q=75";
  const IC_ATK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5 20.5 3.5 20.5 9.5 10 20 6.5 16.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 14.5l5.5 5.5M3 21l3-3M5.5 16l2.5 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const IC_DEF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 19.5 5.5V11c0 5-3.3 8.6-7.5 10.2C7.8 19.6 4.5 16 4.5 11V5.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  function tagLine(tags, mini) {
    if (!tags.length) return "";
    const budget = mini ? 14 : 30; let used = 0, out = [];
    for (const t of tags) { const n = t.name.length + 3; if (out.length && used + n > budget) { out.push('<i class="more">…</i>'); break; } used += n; out.push(`<i style="--c:${esc(t.color)}">${esc(t.name)}</i>`); }
    return `<div class="tg">${out.join("")}</div>`;
  }
  function card(e, mini) {
    const c = e.card, r = rarOf(e), p = priceOf(e);
    const cs = CS[c.id], fin = (cs && cs.fin) || finOf(r), fr = cs && cs.frame ? `style="--frame:${frameGrad(Object.assign({}, D.rar[r], cs.frame))}"` : "";
    return `<div class="cd r-${r} f-${fin}${mini ? " mini" : ""}${cs ? " cust" : ""}" ${fr}><div class="pp">
      <div class="top"><span class="rb">${r}</span>${e.starred ? '<span class="st" title="Favori">★</span>' : ""}${e.count > 1 ? `<span class="nb">×${e.count}</span>` : ""}</div>
      ${hasImg(e) ? `<div class="im"><img loading="lazy" decoding="async" alt="" src="${esc(prox(c.image_url))}" data-raw="${esc(c.image_url)}"></div>` : (th => th ? `<div class="im th" style="--th:${th[2]}" title="${th[0]}"><span>${th[1]}</span></div>` : `<div class="im">W</div>`)(themeOf(c))}
      <div class="nm">${esc(c.wikipedia_title)}</div>
      <div class="ca">${esc(c.category || "")}</div>
      ${tagLine(e.tags || [], mini)}
      <div class="sb"><b title="Attaque"><span>${nf(c.atk)}</span><u>${IC_ATK}</u></b><b title="Défense"><u>${IC_DEF}</u><span>${nf(c.def)}</span></b></div>
      ${p ? `<div class="pr">${nf(p.avg)} W</div>` : ""}
    </div><div class="sh"></div></div>`;
  }
  const $ = s => root.querySelector(s);
  let root, sheet = null, ficheId = null, toastT, tagSheet = null, SEL = null, busy = false, actSheet = null, designOpen = false, dTab = "cadres", dRar = "SR", dFin = "standard", dSize = "big";
  function tagSheetHTML() {
    const ids = ficheId ? [ficheId] : [...(SEL || [])];
    const used = new Map(); for (const e of all()) for (const t of e.tags || []) used.set(t.id, t);
    for (const t of TAGS) used.set(t.id, Object.assign({}, used.get(t.id), t));
    const list = [...used.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
    const has = t => ids.length && ids.every(id => (DB[id].tags || []).some(x => x.id === t.id));
    const f = (tagSheet.q || "").toLowerCase();
    return `<div class="scrim" data-a="tagx"></div><div class="sheet"><div class="grab"></div>
      <h4>${ficheId ? "Étiquettes de la carte" : `Étiqueter ${ids.length} carte${ids.length > 1 ? "s" : ""}`}</h4>
      <div class="tools" style="padding:0 0 8px"><input class="q tq" placeholder="Chercher ou créer une étiquette…" value="${esc(tagSheet.q || "")}" data-c="tq"></div>
      <div class="row">${list.filter(t => !f || t.name.toLowerCase().includes(f)).map(t => `<button class="chip tagc${has(t) ? " on" : ""}" style="--c:${esc(t.color)}" data-a="tagtoggle" data-id="${t.id}" ${busy ? "disabled" : ""}>${has(t) ? "✓ " : ""}${esc(t.name)}</button>`).join("")}
      ${f && !list.some(t => t.name.toLowerCase() === f) ? `<button class="chip add" data-a="tagnew">＋ Créer « ${esc(tagSheet.q)} »</button>` : ""}</div>
      ${!ficheId ? '<p class="sm">Depuis une sélection, toucher une étiquette l\'ajoute à toutes les cartes choisies (comme l\'étiquetage groupé de WikiMasters).</p>' : ""}
      <div class="row end"><button class="btn" data-a="tagx">Terminé</button></div></div>`;
  }
  function pagerHTML(PI, total) {
    if (!PI.per) return PI.more ? `<div class="more"><button class="btn ghost" data-a="growmore">Afficher 150 cartes de plus</button><small>${Math.min(SHOWN, total)} / ${total}</small></div>` : `<div class="endl">${total} carte${total > 1 ? "s" : ""}</div>`;
    if (PI.pages < 2) return "";
    return `<nav class="pager"><button class="ic" data-a="pg" data-d="-1" ${PI.page ? "" : "disabled"} aria-label="Page précédente">‹</button><span>Page ${PI.page + 1} / ${PI.pages}</span><button class="ic" data-a="pg" data-d="1" ${PI.page < PI.pages - 1 ? "" : "disabled"} aria-label="Page suivante">›</button></nav>`;
  }
  function actSheetHTML() {
    const ids = [...SEL], sel = ids.map(id => DB[id]).filter(Boolean);
    if (actSheet.mode === "untag") {
      const m = new Map(); for (const e of sel) for (const t of e.tags || []) { const x = m.get(t.id) || Object.assign({ n: 0 }, t); x.n++; m.set(t.id, x); }
      return `<div class="scrim" data-a="actx"></div><div class="sheet"><div class="grab"></div><h4>Retirer une étiquette de ${ids.length} carte${ids.length > 1 ? "s" : ""}</h4>
        <div class="row">${[...m.values()].sort((a, b) => b.n - a.n).map(t => `<button class="chip tagc" style="--c:${esc(t.color)}" data-a="untag" data-id="${t.id}" ${busy ? "disabled" : ""}>✕ ${esc(t.name)} <small>${t.n}</small></button>`).join("") || '<span class="sm">Aucune étiquette sur ces cartes.</span>'}</div>
        <div class="row end"><button class="btn ghost" data-a="actback">Retour</button></div></div>`;
    }
    if (actSheet.mode === "recycle") {
      const ok = sel.filter(e => !e.starred), fav = sel.length - ok.length, by = {};
      ok.forEach(e => { const r = rarOf(e); by[r] = (by[r] || 0) + 1; });
      const hi = (by.L || 0) + (by.UR || 0) + (by.SR || 0);
      return `<div class="scrim" data-a="actx"></div><div class="sheet"><div class="grab"></div><h4>Recycler</h4>
        <p class="big"><b>${ok.length}</b> carte${ok.length > 1 ? "s" : ""} seront recyclées${fav ? `, ${fav} en favori exclue${fav > 1 ? "s" : ""}` : ""}.</p>
        <div class="row">${RAR.filter(r => by[r]).reverse().map(r => `<span class="chip">${RN[r]} : ${by[r]}</span>`).join("")}</div>
        ${hi ? `<p class="warn">Attention : ${hi} carte${hi > 1 ? "s" : ""} Super rare, Ultra rare ou Légendaire dans le lot.</p>` : ""}
        <p class="sm">C'est irréversible. Le recyclage passe par l'outil de recyclage groupé de WikiMasters.</p>
        <div class="row end"><button class="btn ghost" data-a="actback">Annuler</button><button class="btn danger" data-a="recycle" ${ok.length && !busy ? "" : "disabled"}>Recycler ${ok.length}</button></div></div>`;
    }
    const anyOff = sel.some(e => !e.starred), anyOn = sel.some(e => e.starred);
    return `<div class="scrim" data-a="actx"></div><div class="sheet"><div class="grab"></div><h4>${ids.length} carte${ids.length > 1 ? "s" : ""} sélectionnée${ids.length > 1 ? "s" : ""}</h4>
      <div class="alist">
        <button data-a="tagsheet"><b>#</b>Ajouter une étiquette</button>
        <button data-a="actmode" data-m="untag"><b>✕</b>Retirer une étiquette</button>
        <button data-a="bstar" data-on="1" ${anyOff ? "" : "disabled"}><b>★</b>Ajouter aux favoris</button>
        <button data-a="bstar" data-on="0" ${anyOn ? "" : "disabled"}><b>☆</b>Retirer des favoris</button>
        <button data-a="qadd"><b>₩</b>Ajouter à la file de prix</button>
        <button class="dz" data-a="actmode" data-m="recycle"><b>♲</b>Recycler…</button>
        <button data-a="selnone"><b>○</b>Tout désélectionner</button>
      </div></div>`;
  }
  let hapEl = null;
  function haptic() {
    try {
      if (navigator.vibrate) { navigator.vibrate(8); return; }
      // iPhone : Safari (iOS 18+) donne un retour haptique quand on bascule un interrupteur système ; astuce non officielle
      if (!hapEl) { hapEl = document.createElement("label"); hapEl.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0"; hapEl.innerHTML = '<input type="checkbox" switch>'; document.body.appendChild(hapEl); }
      hapEl.click();
    } catch (e) {}
  }
  function toast(m) { if (!root) return; const t = root.querySelector(".toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2200); }

  function pageInfo(v, L) {
    const per = v.per == null ? 100 : v.per;
    if (!per) return { per: 0, page: 0, pages: 1, slice: L.slice(0, SHOWN), more: L.length > SHOWN };
    const pages = Math.max(1, Math.ceil(L.length / per)), page = Math.min(PAGE[v.id] || 0, pages - 1);
    return { per, page, pages, slice: L.slice(page * per, page * per + per), more: false };
  }
  function render() {
    if (!root) return;
    root.classList.toggle("open", !!UI.open);
    if (!UI.open) return;
    if (designOpen) { root.querySelector(".app").innerHTML = designHTML(); return; }
    const v = cur(), L = listFor(v), PI = pageInfo(v, L), G = groupsFor(v, PI.slice), n = all().length;
    const scroller = root.querySelector(".body"), y = scroller ? scroller.scrollTop : 0;
    root.querySelector(".app").innerHTML = `
      <header class="hd"><button class="ic" data-a="close" aria-label="Revenir à WikiMasters">✕</button>
        <div class="tt"><b>Ma collection</b><small>${n ? `${L.length} / ${n} cartes` : "pas encore synchronisée"}${META.syncedAt ? " · synchro " + ago(META.syncedAt) : ""}</small></div>
        <button class="ic" data-a="design" aria-label="Réglages : design des cartes">⚙</button>
        <button class="ic" data-a="sync" data-long="fullsync" aria-label="Synchroniser (appui long : synchro complète)"><svg class="sy${syncing ? " spin" : ""}" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M18 2.5v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></header>
      ${syncing ? `<div class="bar">${syncing.full ? "Synchro complète" : "Synchro rapide"}… page ${syncing.page} · ${syncing.n} cartes lues</div>` : !dbReady ? `<div class="bar">Chargement de ta collection…</div>` : ""}
      <div class="tools"><input class="q" type="search" placeholder="Chercher un titre, une catégorie…" value="${esc(v.q)}" data-c="q">
        <button class="ic${SEL ? " on" : ""}" data-a="selmode" aria-label="Sélectionner plusieurs cartes">☑</button><button class="ic" data-a="sheet" aria-label="Affichage, tri et filtres">☰</button></div>
      <div class="views">${VIEWS.map(x => `<button class="chip${x.id === v.id ? " on" : ""}" data-a="view" data-id="${x.id}">${esc(x.name)}</button>`).join("")}<button class="chip add" data-a="saveview">＋ Enregistrer la vue</button>${QUEUE.length ? `<button class="chip qchip" data-a="qopen">₩ File de prix · ${QUEUE.length}</button><button class="chip" data-a="qclear" aria-label="Vider la file de prix">✕</button>` : ""}</div>
      <div class="body">${!n ? `<div class="empty"><p>Ta collection n'est pas encore chargée ici.</p><button class="btn" data-a="sync">Synchroniser maintenant</button><p class="sm">La synchro lit tes pages de collection une par une, comme si tu les faisais défiler.</p></div>` :
        G.map(([t, arr, k]) => { const f = t && (v.fold || []).includes(k); return `${t ? `<button class="gh${f ? " f" : ""}" data-a="fold" data-k="${esc(k)}"><span>▾</span>${esc(t)} <small>${arr.length}</small></button>` : ""}${f ? "" : `<div class="grid c${v.cols}">${arr.map(e => `<button class="tile${SEL && SEL.has(e.id) ? " sel" : ""}" data-a="${SEL ? "pick" : "fiche"}" data-id="${e.id}">${card(e, v.cols > 1)}</button>`).join("")}</div>`}`; }).join("")}
      ${n ? pagerHTML(PI, L.length) : ""}</div>${SEL ? `<div class="selbar"><button class="ic" data-a="selmode" aria-label="Quitter la sélection">✕</button><span class="selc"><b>${SEL.size}</b> sélectionnée${SEL.size > 1 ? "s" : ""}</span><button class="btn ghost" data-a="selall">${PI.per ? "Toute la page" : "Tout"}</button><button class="btn" data-a="selacts" ${SEL.size ? "" : "disabled"}>Actions</button></div>` : ""}${sheet ? sheetHTML(v) : ""}${ficheId ? ficheHTML() : ""}${tagSheet ? tagSheetHTML() : ""}${actSheet ? actSheetHTML() : ""}`;
    const sent = root.querySelector(".more");
    if (sent && !sheet && SHOWN < 1500 && "IntersectionObserver" in window) { const io = new IntersectionObserver(es => { if (!growOK || !es.some(x => x.isIntersecting)) return; io.disconnect(); growOK = false; SHOWN += 150; render(); }, { root: root.querySelector(".body"), rootMargin: "400px" }); io.observe(sent); }
    const sc = root.querySelector(".body"); if (sc) sc.scrollTop = y;
  }
  function renderSheet() {
    const w = root.querySelector(".sheetwrap"); if (!w) return render();
    const b = w.querySelector(".sbody"), y = b ? b.scrollTop : 0;
    w.outerHTML = sheetHTML(cur());
    const b2 = root.querySelector(".sheetwrap .sbody"); if (b2) b2.scrollTop = y;
  }
  function sheetHTML(v) {
    const tags = allTags();
    const chip = (k, val, label, on) => `<button class="chip${on ? " on" : ""}" data-a="set" data-k="${k}" data-v="${esc(val)}">${label}</button>`;
    const n = listFor(v).length;
    return `<div class="sheetwrap"><div class="scrim" data-a="sheetx"></div><div class="sheet vs"><div class="shead"><div><b>Affichage · ${esc(v.name)}</b><small>${n} carte${n > 1 ? "s" : ""} correspondent</small></div><button class="ic" data-a="sheetx" aria-label="Fermer">✕</button></div><div class="sbody">
      <h4>Regrouper</h4><div class="row">${Object.entries(GROUPS).map(([k, l]) => chip("group", k, l, v.group === k)).join("")}</div>
      <h4>Trier par</h4><div class="row">${Object.entries(SORTS).map(([k, l]) => chip("sort", k, l, v.sort === k)).join("")}</div>
      <h4>Densité</h4><div class="row">${[1, 2, 3, 4].map(c => chip("cols", c, c + " par ligne", v.cols === c)).join("")}</div>
      <h4>Cartes par page</h4><div class="row">${[25, 50, 100, 500, 0].map(c => chip("per", c, c ? String(c) : "∞ Infini", (v.per == null ? 100 : v.per) === c)).join("")}</div>
      <h4>Rareté</h4><div class="row">${RAR.map(r => chip("rar", r, RN[r], v.rar.includes(r))).join("")}</div>
      <h4>Tags</h4><div class="row tags">${tags.map(t => `<button class="chip tagc${v.tags.includes(t.id) ? " on" : ""}" style="--c:${esc(t.color)}" data-a="set" data-k="tags" data-v="${t.id}">${esc(t.name)} <small>${t.n}</small></button>`).join("") || '<span class="sm">Aucun tag pour l\'instant.</span>'}</div>
      <h4>Image</h4><div class="row">${chip("img", "all", "Toutes", !v.img || v.img === "all")}${chip("img", "with", "Avec image", v.img === "with")}${chip("img", "without", "Sans image", v.img === "without")}</div>
      <h4>Autres filtres</h4><div class="row">${chip("fav", "1", "★ Favoris", v.fav)}${chip("nofav", "1", "☆ Non favoris", v.nofav)}${chip("notag", "1", "Sans étiquette", v.notag)}${chip("priced", "1", "Avec prix connu", v.priced)}</div>
      <h4>Synchronisation</h4><div class="row"><button class="chip" data-a="fullsync">⟳ Synchro complète</button><span class="sm" style="align-self:center">${META.fullAt ? "dernière " + ago(META.fullAt) + " · " : ""}relit tout et retire les cartes vendues ou recyclées</span></div>
      </div><div class="sfoot">${v.id !== "tous" ? `<button class="btn ghost" data-a="renview">Renommer</button><button class="btn ghost" data-a="delview">Supprimer</button>` : ""}<button class="btn ghost" data-a="saveview">＋ Enregistrer la vue</button><button class="btn" data-a="sheetx">Valider</button></div></div></div>`;
  }
  function ficheTags(e) {
    const on = new Set((e.tags || []).map(t => t.id)), use = new Map();
    for (const x of all()) for (const t of x.tags || []) { const u = use.get(t.id) || Object.assign({ n: 0 }, t); u.n++; use.set(t.id, u); }
    for (const t of TAGS) if (!use.has(t.id)) use.set(t.id, Object.assign({ n: 0 }, t));
    const list = [...use.values()].sort((a, b) => (on.has(b.id) - on.has(a.id)) || b.n - a.n || a.name.localeCompare(b.name, "fr"));
    const EMO = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*/u;
    return list.map(t => { const em = t.name.match(EMO); return `<button class="ft${on.has(t.id) ? " on" : ""}${em ? " emo" : ""}" style="--c:${esc(t.color)}" data-a="ftag" data-id="${t.id}" data-name="${esc(t.name)}" title="${esc(t.name)}" aria-label="${esc(t.name)}" ${busy ? "disabled" : ""}>${em ? esc(em[0]) : `<span>${esc(t.name)}</span>`}</button>`; }).join("");
  }
  function ficheHTML() {
    const e = DB[ficheId]; if (!e) return "";
    const c = e.card, p = PRICES[c.id] || {}, r = rarOf(e);
    const L = qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : listFor(cur()), i = L.findIndex(x => x.id === ficheId);
    const cs = CS[c.id] || {}, rf = Object.assign({}, D.rar[r], cs.frame || {});
    const rows = Object.entries(p).filter(([k]) => RAR.includes(k)).sort((a, b) => RAR.indexOf(b[0]) - RAR.indexOf(a[0]));
    return `<div class="fiche${qMode ? " qm" : ""}" data-swipe="1">
      ${qMode ? `<div class="qbar"><b>₩ File de prix</b><span>${i + 1} / ${QUEUE.length}${p._checked ? " · déjà vérifiée " + ago(p._checked) : ""}</span><button class="chip" data-a="qskip">Passer</button><button class="chip" data-a="qquit">Quitter</button></div>` : ""}
      <div class="fmain"><div class="fcard">${card(e, false)}</div>
        <div class="fcol">
          <a class="ib" href="${esc(c.wikipedia_url)}" target="_blank" rel="noopener" title="Lire sur Wikipédia">W</a>
          <button class="ib${qMode ? " pulse" : ""}" data-a="price" data-id="${c.id}" title="Actualiser le prix moyen">₩</button>
          <button class="ib star${e.starred ? " on" : ""}" data-a="star" title="${e.starred ? "Retirer des favoris (déverrouille la carte)" : "Ajouter aux favoris (verrouille la carte)"}">★</button>
          <button class="ib" data-a="tagsheet" title="Chercher ou créer une étiquette">#</button>
          <div class="ftags">${ficheTags(e)}</div>
        </div></div>
      <div class="finfo">
        <div class="pz"><span>Prix moy. ${r}</span><b>${p[r] ? nf(p[r].avg) + " W" : p._checked ? "Aucune vente" : "—"}</b><small>${p[r] ? "vérifié " + ago(p[r].at) : p._checked ? "vérifié " + ago(p._checked) : "touche ₩"}</small></div>
        <div><span>Qualité</span><b>${c.q_score ?? "—"}</b></div><div><span>Vues/mois</span><b>${nf(c.pageviews)}</b></div>
        <div><span>Exempl.</span><b>${e.count || 1}</b></div><div><span>Obtenue</span><b>${e.obtained_at ? new Date(e.obtained_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—"}</b></div>
        ${rows.filter(([k]) => k !== r).map(([k, x]) => `<div><span>Prix ${k}</span><b>${nf(x.avg)}</b></div>`).join("")}
        <section class="fstyle"><h5>Style de cette carte${CS[c.id] ? ' <button class="lnk" data-a="csreset">Rétablir le style de la rareté</button>' : ""}</h5>
          <div class="strip">${[["", "Par défaut"]].concat(Object.entries(FINS)).map(([v, l]) => `<button class="chip${(cs.fin || "") === v ? " on" : ""}" data-a="csfin" data-v="${v}">${l}</button>`).join("")}</div>
          <div class="strip">${[["", "Cadre de la rareté"]].concat(Object.entries(RST)).map(([v, l]) => `<button class="chip${((cs.frame && cs.frame.style) || "") === v ? " on" : ""}" data-a="csframe" data-v="${v}">${l}</button>`).join("")}</div>
          ${cs.frame ? `<div class="cscol">${(rf.style === "uni" ? [["mid", "Couleur"]] : [["dark", "1"], ["mid", "2"], ["light", "3"]]).map(([k, l]) => `<label><input type="color" value="${rf[k]}" data-cs="${k}"><span>${l}</span></label>`).join("")}</div>` : ""}
          <div class="frow"><button class="btn danger" data-a="recycle1" ${e.starred ? "disabled" : ""}>♲ Recycler</button>${e.starred ? '<span class="sm">Carte en favori (verrouillée) : retire le favori pour la recycler.</span>' : ""}</div>
        </section>
      </div>
      <nav class="fbar"><button data-a="nav" data-d="-1" ${i <= 0 ? "disabled" : ""} aria-label="Carte précédente">‹</button>
        <button class="back" data-a="fichex">${qMode ? "Quitter la file" : "Retour"} <small>${i + 1}/${L.length}</small></button>
        <button data-a="nav" data-d="1" ${i >= L.length - 1 ? "disabled" : ""} aria-label="Carte suivante">›</button></nav></div>`;
  }

  /* ---------- panneau Design des cartes / mode développeur ---------- */
  function getD(p) { const [a, b] = p.split("."); if (a === "R") return D.rar[dRar][b]; if (a === "F") return D.fin[dFin][b]; if (a === "T") return D.typo[b]; if (a === "Z") return D[dSize][b]; if (b && D[a] && typeof D[a] === "object") return D[a][b]; return D[a]; }
  function dset(p, v, t) {
    if (t === "n") v = +v; else if (t === "b") v = v === true || v === "true";
    const [a, b] = p.split(".");
    if (a === "R") D.rar[dRar][b] = v; else if (a === "F") D.fin[dFin][b] = v; else if (a === "T") { D.typo[b] = v; D.typo.preset = ""; } else if (a === "Z") D[dSize][b] = v; else if (b && D[a] && typeof D[a] === "object") D[a][b] = v; else D[a] = v;
    saveDesign(); applyDesignSoon();
  }
  let dRaf = 0;
  const applyDesignSoon = () => { if (dRaf) return; dRaf = requestAnimationFrame(() => { dRaf = 0; applyDesign(); }); };
  const dfmt = (v, st) => (+v).toFixed(st < 0.1 ? 2 : st < 1 ? 1 : 0);
  const drng = (p, l, min, max, st, u) => `<label class="rng"><span>${l}</span><input type="range" min="${min}" max="${max}" step="${st}" value="${getD(p)}" data-dp="${p}" data-t="n"><b>${dfmt(getD(p), st)}${u || ""}</b></label>`;
  const dchip = (p, v, l, t, on) => `<button class="chip${(on != null ? on : String(getD(p)) === String(v)) ? " on" : ""}" data-a="dset" data-p="${p}" data-v="${v}" data-t="${t || ""}">${l}</button>`;
  const QUICK = ["#FFFFFF", "#FBFAF7", "#F2EDE2", "#E9C46A", "#D98C5C", "#B8BEC6", "#7CC8FF", "#8CF0B4", "#FF7EB6", "#1D2B4A", "#14121C", "#000000"];
  const dcol = (p, l) => `<div class="col"><input type="color" value="${getD(p)}" data-dp="${p}" aria-label="${l}"><span>${l}</span><input class="hex" value="${getD(p)}" data-hex="${p}" maxlength="7" autocapitalize="off" spellcheck="false" aria-label="${l} en hexadécimal"><div class="qk">${QUICK.map(c => `<button style="background:${c}" data-a="dset" data-p="${p}" data-v="${c}" aria-label="${c}"></button>`).join("")}</div></div>`;
  const dsel = (p, opts, l, t) => `<select class="dsel" data-dp="${p}" data-t="${t || ""}" aria-label="${l}">${opts.map(([v, x]) => `<option value="${esc(v)}" ${String(getD(p)) === String(v) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
  function sampleFor(r) {
    const L = all().filter(e => rarOf(e) === r); const withImg = L.find(hasImg);
    return withImg || L[0] || { id: "demo", count: 1, starred: true, tags: [{ id: "x", name: "Exemple", color: "#38bdf8" }], card: { id: "demo", atk: 8421, def: 6120, rarity: r, q_score: 64, category: "exemple de catégorie", image_url: null, wikipedia_title: "Carte d'exemple" } };
  }
  function designHTML() {
    const R2 = D.rar[dRar], F = D.fin[dFin], e = sampleFor(dRar);
    const TABS = [["cadres", "Cadres"], ["finitions", "Finitions"], ["texte", "Texte"], ["typo", "Typo"], ["forme", "Forme"], ["dev", "Développeur"]];
    const SZ = dSize === "mini" ? "vignette" : "grande carte";
    let body = "";
    if (dTab === "cadres") body = `<div class="grp"><span>Cadre · ${RN[dRar]}</span><div class="row">${Object.entries(RST).map(([v, l]) => dchip("R.style", v, l)).join("")}</div>
      <div class="cols">${R2.style === "uni" ? dcol("R.mid", "Couleur") : dcol("R.dark", R2.style === "arc" ? "Couleur 1" : "Sombre") + dcol("R.mid", R2.style === "arc" ? "Couleur 2" : "Moyen") + dcol("R.light", R2.style === "arc" ? "Couleur 3" : "Clair")}</div>
      ${R2.style === "uni" ? "" : drng("R.angle", "Angle", 0, 360, 5, "°")}</div>
      <div class="grp"><span>Brillance du cadre</span><div class="row">${dchip("R.anim", true, "Animée", "b")}${dchip("R.anim", false, "Fixe", "b")}${dchip("R.spark", true, "✦ Étincelles", "b")}${dchip("R.spark", false, "Sans étincelles", "b")}</div>${drng("R.speed", "Vitesse (s)", 1, 14, 0.5)}${drng("R.halo", "Halo", 0, 1, 0.05)}</div>
      <div class="grp"><span>Finition de cette rareté</span><p class="sm">Appliquée : <b>${FINS[finOf(dRar)]}</b> ${R2.fin ? "(propre à " + RN[dRar] + ")" : "(finition par défaut)"}</p><div class="row">${dchip("R.fin", "", "Celle par défaut")}${Object.entries(FINS).map(([v, l]) => dchip("R.fin", v, l)).join("")}</div></div>
      <div class="row"><button class="btn ghost" data-a="dresetpart">Rétablir ${RN[dRar]}</button></div>`;
    if (dTab === "finitions") body = `<div class="grp"><span>Finition par défaut (toutes raretés)</span><div class="row">${Object.entries(FINS).map(([v, l]) => dchip("finDefault", v, l)).join("")}</div></div>
      <div class="grp"><span>Modifier une finition</span><div class="row">${Object.entries(FINS).map(([v, l]) => `<button class="chip${dFin === v ? " on" : ""}" data-a="dfin" data-v="${v}">${l}</button>`).join("")}</div></div>
      <div class="grp"><span>${FINS[dFin]} · intérieur</span><div class="cols">${dcol("F.paper", "Papier")}${dcol("F.ink", "Encre")}</div>${drng("F.alpha", "Opacité du papier", 0, 1, 0.05)}</div>
      <div class="grp"><span>Texture</span><div class="row">${Object.entries(TEX).map(([v, l]) => dchip("F.tex", v, l)).join("")}</div>${F.tex === "none" ? "" : drng("F.texO", "Intensité", 0, 1, 0.05) + drng("F.texS", "Échelle", 0.4, 3, 0.1)}</div>
      <div class="grp"><span>Effet sur l'image</span><div class="row">${dchip("F.img", true, "Appliquer à l'image", "b")}${dchip("F.img", false, "Image intacte", "b")}</div>${F.img ? drng("F.imgI", "Intensité", 0, 1, 0.05) : ""}${dFin === "verre" ? drng("F.blur", "Flou du verre", 0, 1, 0.05) : ""}</div>
      <div class="grp"><span>Brillance</span><div class="row">${Object.entries(SHI).map(([v, l]) => dchip("F.shine", v, l)).join("")}</div>${F.shine === "none" ? "" : `${F.shine === "paillettes" ? "" : drng("F.shO", "Intensité", 0, 1, 0.05)}<div class="row2">${dsel("F.blend", Object.entries(BLEND), "Mélange")}${dsel("F.anim", [[true, "Animée"], [false, "Fixe"]], "Animation", "b")}</div>`}</div>
      <p class="sm">Pour voir une finition sur la carte d'aperçu, choisis-la dans « Finition de cette rareté » (onglet Cadres) ou comme finition par défaut.</p>
      <div class="row"><button class="btn ghost" data-a="dresetpart">Rétablir ${FINS[dFin]}</button></div>`;
    if (dTab === "typo") body = `<div class="grp"><span>Style typographique</span><div class="row">${Object.keys(TPRE).map(k => `<button class="chip${D.typo.preset === k ? " on" : ""}" data-a="dpre" data-v="${k}">${k}</button>`).join("")}</div></div>
      <div class="grp"><span>Polices</span><div class="tri"><label>Titre${dsel("T.title", Object.keys(FONTS).map(f => [f, f]), "Police du titre")}</label><label>Texte${dsel("T.body", Object.keys(FONTS).map(f => [f, f]), "Police du texte")}</label><label>Chiffres${dsel("T.num", Object.keys(FONTS).map(f => [f, f]), "Police des chiffres")}</label></div></div>
      <div class="grp"><span>Titre</span><div class="row">${dchip("T.upper", false, "Normal", "b")}${dchip("T.upper", true, "MAJUSCULES", "b")}</div><div class="row2">${dsel("T.weight", [[500, "Medium"], [600, "Semi-gras"], [700, "Gras"], [800, "Extra-gras"], [900, "Black"]], "Graisse", "n")}<span></span></div>${drng("T.track", "Interlettrage", -0.05, 0.2, 0.01, "em")}</div>
      <p class="sm">Polices disponibles sur iPhone et Mac. Sur un autre appareil, une police proche les remplace.</p>`;
    if (dTab === "texte") body = `<div class="grp"><span>Densité de texte · ${SZ}</span>${drng("Z.title", "Lignes du titre", 1, 3, 1)}${drng("Z.desc", "Lignes de description", 0, 3, 1)}<div class="row">${dchip("Z.tags", true, "Étiquettes affichées", "b")}${dchip("Z.tags", false, "Sans étiquettes", "b")}${dchip("Z.price", true, "Badge prix", "b")}${dchip("Z.price", false, "Sans prix", "b")}</div></div>
      <div class="grp"><span>Tailles · ${SZ}</span>${drng("Z.nsz", "Titre", 0.8, 2.2, 0.05)}${drng("Z.stat", "Stats", 0.7, 1.8, 0.05)}${drng("Z.tag", "Étiquettes", 0.4, 1.2, 0.05)}</div>
      <p class="sm">Bascule « Grande » / « Vignette » au-dessus de l'aperçu pour régler l'un ou l'autre.</p>`;
    if (dTab === "forme") body = `<div class="grp"><span>Forme</span>${drng("rad", "Arrondi de la carte", 0, 2, 0.05)}${drng("frame", "Épaisseur du cadre", 0, 1.2, 0.02)}${drng("mini.frame", "Cadre des vignettes", 0, 1.2, 0.02)}${drng("inner", "Arrondi intérieur", 0, 1.5, 0.05)}${drng("imgRad", "Arrondi des images", 0, 1.5, 0.05)}
      <div class="row2">${dsel("ratio", [["4/3", "Image 4:3"], ["3/2", "Image 3:2"], ["1/1", "Image carrée"], ["16/9", "Image 16:9"]], "Format de l'image")}<span></span></div></div>`;
    if (dTab === "dev") body = `<div class="grp"><span>CSS libre</span><textarea class="css" data-dp="css" spellcheck="false" placeholder="#wcx .cd.r-SR{--frame:linear-gradient(115deg,#8A5E12,#FFF4C8,#7A5210)}">${esc(D.css || "")}</textarea>
      <p class="sm">S'ajoute après tous les réglages. Classes : #wcx .cd (carte), .pp (intérieur), .r-C .r-PC .r-R .r-SR .r-UR .r-L (raretés, variable --frame), .f-standard .f-relief .f-negatif .f-poly .f-verre .f-letterpress .f-nuit (finitions), .nm (nom), .im (image), .sb (stats), .sh (calque de brillance), .cd.mini (vignettes).</p></div>
      <div class="grp"><span>Partager ce design</span><div class="row"><button class="btn" data-a="dexport" data-v="file">Exporter wcx-design.json</button><button class="btn ghost" data-a="dexport" data-v="copy">Copier le code</button><button class="btn ghost" data-a="dimport">Importer…</button></div>
      <p class="sm">Envoie le fichier à Claude pour en faire le design par défaut de la prochaine version.</p><input class="dfile" type="file" accept="application/json,.json" hidden></div>
      <div class="row"><button class="btn danger" data-a="dreset">Revenir au design livré</button></div>`;
    return `<div class="design"><header class="hd"><button class="ic" data-a="dclose" aria-label="Fermer">✕</button><div class="tt"><b>Design des cartes</b><small>appliqué à toute ta collection</small></div></header>
      <div class="dsz">${[["big", "Grande"], ["mini", "Vignette"]].map(([v, l]) => `<button class="chip${dSize === v ? " on" : ""}" data-a="dsize" data-v="${v}">${l}</button>`).join("")}</div>
      <div class="dprev"><div class="dcard${dSize === "mini" ? " small" : ""}">${card(e, dSize === "mini")}</div><div class="dside">${RAR.slice().reverse().map(r => `<button class="chip${dRar === r ? " on" : ""}" data-a="drar" data-v="${r}" title="${RN[r]}">${r}</button>`).join("")}</div></div>
      <div class="tabs">${TABS.map(([v, l]) => `<button data-a="dtab" data-v="${v}" aria-pressed="${dTab === v}">${l}</button>`).join("")}</div>
      <div class="dbody">${body}</div></div>`;
  }
  function exportDesign(how) {
    const txt = JSON.stringify(D, null, 2);
    if (how === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Code du design copié"), () => prompt("Copie ce code :", txt)); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = "wcx-design.json"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("wcx-design.json exporté");
  }

  /* ---------- interactions ---------- */
  function act(a, el) {
    const v = cur();
    switch (a) {
      case "open": UI.open = true; saveUI(); if (dbReady && !all().length) setTimeout(() => sync(true), 300); else if (dbReady && Date.now() - (META.syncedAt || 0) > 15 * 60e3) setTimeout(() => sync(false), 600); break;
      case "close": UI.open = false; ficheId = null; sheet = null; actSheet = null; designOpen = false; saveUI(); break;
      case "sync": sync(false); return;
      case "fullsync": sheet = null; sync(true); return;
      case "sheet": sheet = true; break;
      case "sheetx": sheet = null; growOK = true; break;
      case "view": UI.view = el.dataset.id; SHOWN = 150; saveUI(); break;
      case "saveview": {
        const name = prompt("Nom de la vue :", v.id === "tous" ? "Ma vue" : v.name); if (!name) return;
        const nv = Object.assign({}, v, { id: "v" + Date.now().toString(36), name });
        VIEWS.push(nv); UI.view = nv.id; saveViews(); saveUI(); break;
      }
      case "renview": { const name = prompt("Nouveau nom de la vue :", v.name); if (!name || !name.trim()) return; v.name = name.trim(); saveViews(); if (sheet) { renderSheet(); const c = root.querySelector('.views'); if (c) render(); } break; }
      case "delview": if (!confirm(`Supprimer la vue « ${v.name} » ?`)) return; VIEWS = VIEWS.filter(x => x !== v); UI.view = "tous"; sheet = null; saveViews(); saveUI(); break;
      case "set": {
        const k = el.dataset.k, val = el.dataset.v; PAGE[v.id] = 0; SHOWN = 150;
        if (k === "rar" || k === "tags") { const s = new Set(v[k]); s.has(val) ? s.delete(val) : s.add(val); v[k] = [...s]; }
        else if (k === "fav" || k === "priced" || k === "nofav" || k === "notag") { v[k] = !v[k]; if (k === "fav" && v.fav) v.nofav = false; if (k === "nofav" && v.nofav) v.fav = false; if (k === "notag" && v.notag) v.tags = []; }
        else if (k === "cols" || k === "per") v[k] = +val; else v[k] = val;
        saveViews();
        if (sheet) { renderSheet(); return; }
        break;
      }
      case "fiche": ficheId = el.dataset.id; if (!TAGS.length) loadTags().then(() => { if (ficheId) render(); }); break;
      case "ftag": {
        if (busy || !ficheId) return; const e = DB[ficheId]; const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(x => x.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        const on = !(e.tags || []).some(t => t.id === tag.id); busy = true;
        const sc = root.querySelector(".ftags"), y = sc ? sc.scrollTop : 0;
        setTag([ficheId], { id: tag.id, name: tag.name, color: tag.color }, on).then(() => toast(on ? `« ${tag.name} » ajoutée` : `« ${tag.name} » retirée`)).catch(err => toast(err.message)).finally(() => { busy = false; render(); const s2 = root.querySelector(".ftags"); if (s2) s2.scrollTop = y; });
        return;
      }
      case "fichex": ficheId = null; break;
      case "nav": { const L = qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : listFor(v), i = L.findIndex(x => x.id === ficheId), j = i + +el.dataset.d; if (L[j]) ficheId = L[j].id; break; }
      case "qskip": { const i = QUEUE.indexOf(ficheId); if (i > -1) { QUEUE.splice(i, 1); QUEUE.push(ficheId); saveQ(); } ficheId = QUEUE[0]; break; }
      case "qquit": qMode = false; ficheId = null; break;
      case "qopen": if (!QUEUE.length) return; qMode = true; ficheId = QUEUE.find(id => DB[id]) || null; if (!ficheId) { QUEUE = []; saveQ(); qMode = false; } break;
      case "qclear": if (!confirm("Vider la file de prix ?")) return; QUEUE = []; saveQ(); break;
      case "qadd": { const n0 = QUEUE.length; for (const id of SEL) if (!QUEUE.includes(id)) QUEUE.push(id); saveQ(); toast(`₩ ${QUEUE.length - n0} carte(s) ajoutée(s) à la file de prix`); actSheet = null; SEL = null; break; }
      case "csfin": { const id = DB[ficheId].card.id, o = CS[id] || {}; if (el.dataset.v) o.fin = el.dataset.v; else delete o.fin; if (Object.keys(o).length) CS[id] = o; else delete CS[id]; saveCS(); break; }
      case "csframe": { const e = DB[ficheId], id = e.card.id, o = CS[id] || {}; if (el.dataset.v) { const b = D.rar[rarOf(e)]; o.frame = Object.assign({ dark: b.dark, mid: b.mid, light: b.light, angle: b.angle }, o.frame || {}, { style: el.dataset.v }); } else delete o.frame; if (Object.keys(o).length) CS[id] = o; else delete CS[id]; saveCS(); break; }
      case "csreset": delete CS[DB[ficheId].card.id]; saveCS(); break;
      case "recycle1": {
        const e = DB[ficheId]; if (!e || e.starred || busy) return;
        if (!confirm(`Recycler « ${e.card.wikipedia_title} » (${RN[rarOf(e)]}, ${e.count || 1} exemplaire${(e.count || 1) > 1 ? "s" : ""}) ? C'est irréversible.`)) return;
        const L = qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : listFor(v), i = L.findIndex(x => x.id === ficheId), next = L[i + 1] || L[i - 1];
        busy = true; el.classList.add("wait");
        recycle([e.id]).then(j => { toast(`✓ Carte recyclée${j.balance != null ? " · solde " + nf(j.balance) : ""}`); QUEUE = QUEUE.filter(x => x !== e.id); saveQ(); ficheId = next && DB[next.id] ? next.id : null; if (!ficheId) qMode = false; }).catch(err => toast("✕ " + err.message)).finally(() => { busy = false; render(); });
        return;
      }
      case "price": {
        if (busy) return; busy = true; el.classList.add("wait");
        const e = DB[ficheId], inQ = qMode && QUEUE.includes(ficheId);
        refreshPrice(el.dataset.id, e ? rarOf(e) : null).then(ok => { busy = false; if (ok && inQ) { QUEUE = QUEUE.filter(x => x !== ficheId); saveQ(); if (QUEUE.length) ficheId = QUEUE[0]; else { qMode = false; toast("✓ File de prix terminée"); } } render(); });
        return;
      }
      case "fold": { const k = el.dataset.k, s2 = new Set(v.fold || []); s2.has(k) ? s2.delete(k) : s2.add(k); v.fold = [...s2]; saveViews(); break; }
      case "selmode": SEL = SEL ? null : new Set(); actSheet = null; break;
      case "selall": { const L = listFor(v), PI = pageInfo(v, L); (PI.per ? PI.slice : L).forEach(e => SEL.add(e.id)); toast(`${SEL.size} cartes sélectionnées`); break; }
      case "selnone": SEL = new Set(); actSheet = null; break;
      case "selacts": actSheet = { mode: "" }; break;
      case "actx": actSheet = null; break;
      case "actback": actSheet = { mode: "" }; break;
      case "actmode": actSheet = { mode: el.dataset.m }; break;
      case "bstar": { if (busy) return; const on = el.dataset.on === "1", ids = [...SEL].filter(id => DB[id] && DB[id].starred !== on); busy = true; render();
        bulkStar(ids, on).then(() => toast(`${ids.length} carte${ids.length > 1 ? "s" : ""} ${on ? "ajoutée(s) aux" : "retirée(s) des"} favoris`)).catch(err => toast(err.message)).finally(() => { busy = false; actSheet = null; render(); }); return; }
      case "untag": { if (busy) return; const tid = el.dataset.id, ids = [...SEL].filter(id => (DB[id].tags || []).some(t => t.id === tid)); busy = true; render();
        bulkUntag(ids, tid).then(() => toast(`Étiquette retirée de ${ids.length} carte${ids.length > 1 ? "s" : ""}`)).catch(err => toast(err.message)).finally(() => { busy = false; render(); }); return; }
      case "recycle": { if (busy) return; const ids = [...SEL].filter(id => DB[id] && !DB[id].starred); busy = true; render();
        recycle(ids).then(j => { toast(`${j.discarded_count ?? ids.length} carte(s) recyclée(s)${j.balance != null ? " · solde " + nf(j.balance) : ""}`); SEL = new Set(); actSheet = null; }).catch(err => toast(err.message)).finally(() => { busy = false; render(); }); return; }
      case "growmore": SHOWN += 150; break;
      case "pg": PAGE[v.id] = Math.max(0, (PAGE[v.id] || 0) + +el.dataset.d); render(); { const b = root.querySelector(".body"); if (b) b.scrollTop = 0; } return;
      case "design": designOpen = true; break;
      case "dclose": designOpen = false; break;
      case "dtab": dTab = el.dataset.v; break;
      case "drar": dRar = el.dataset.v; break;
      case "dfin": dFin = el.dataset.v; break;
      case "dsize": dSize = el.dataset.v; break;
      case "dset": dset(el.dataset.p, el.dataset.v, el.dataset.t); break;
      case "dpre": D.typo = Object.assign({ preset: el.dataset.v }, TPRE[el.dataset.v]); saveDesign(); applyDesign(); break;
      case "dresetpart": if (dTab === "cadres") D.rar[dRar] = clone(DESIGN_DEFAULT.rar[dRar]); else if (dTab === "finitions") D.fin[dFin] = clone(DESIGN_DEFAULT.fin[dFin]); saveDesign(); applyDesign(); break;
      case "dexport": exportDesign(el.dataset.v); return;
      case "dimport": { const inp = root.querySelector(".dfile"); if (inp) inp.click(); return; }
      case "dreset": if (!confirm("Revenir au design livré avec la surcouche ? Tes réglages de design seront effacés.")) return; D = clone(DESIGN_DEFAULT); saveDesign(); applyDesign(); break;
      case "pick": { const id = el.dataset.id; SEL.has(id) ? SEL.delete(id) : SEL.add(id); break; }
      case "tagsheet": tagSheet = { q: "" }; loadTags().then(() => { if (tagSheet) render(); }); break;
      case "tagx": tagSheet = null; actSheet = null; break;
      case "star": { const e = DB[ficheId]; if (!e || busy) return; busy = true; setStar(e.id, !e.starred).then(() => toast(e.starred ? "Ajoutée aux favoris (verrouillée)" : "Retirée des favoris")).catch(err => toast(err.message)).finally(() => { busy = false; render(); }); return; }
      case "tagtoggle": {
        if (busy) return; const ids = ficheId ? [ficheId] : [...SEL];
        const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(e => e.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        const on = ficheId ? !(DB[ficheId].tags || []).some(t => t.id === tag.id) : true;
        busy = true; render();
        setTag(ids, { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, on).then(() => toast(on ? `« ${tag.name} » ajoutée` : `« ${tag.name} » retirée`)).catch(err => toast(err.message)).finally(() => { busy = false; render(); });
        return;
      }
      case "tagnew": {
        if (busy) return; const name = (tagSheet.q || "").trim(); if (!name) return; const ids = ficheId ? [ficheId] : [...SEL];
        busy = true; render();
        createTag(name).then(t => t && setTag(ids, t, true)).then(() => { tagSheet.q = ""; toast(`« ${name} » créée`); }).catch(err => toast(err.message)).finally(() => { busy = false; render(); });
        return;
      }
    }
    render();
  }

  /* ---------- styles ---------- */
  const CSS = `
  #wcx{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:14px/1.35 Inter,system-ui,-apple-system,sans-serif;color:#F2EFE8;-webkit-text-size-adjust:100%}
  #wcx *{box-sizing:border-box}
  #wcx .fab{pointer-events:auto;position:fixed;left:10px;top:calc(8px + env(safe-area-inset-top));border:0;border-radius:99px;background:rgba(17,19,22,.92);color:#F5B544;font:700 12px Inter,system-ui,sans-serif;padding:8px 12px;box-shadow:0 4px 14px rgba(0,0,0,.45),inset 0 0 0 1px #F5B54455;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  #wcx.open .fab{display:none}
  #wcx .app{display:none;pointer-events:auto;position:absolute;inset:0;background:#111316;flex-direction:column}
  #wcx.open .app{display:flex}
  #wcx button{font:inherit;color:inherit;cursor:pointer}
  #wcx .hd{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 12px 8px}
  #wcx .tt{flex:1;min-width:0}#wcx .tt b{display:block;font:700 18px 'Space Grotesk',Inter,sans-serif}#wcx .tt small{color:#8E8A82;font-size:12px}
  #wcx .ic{width:40px;height:40px;border-radius:12px;border:0;background:#1C1F24;font-size:18px;display:grid;place-items:center;flex:none}
  #wcx .ic.on{background:#F5B544;color:#111316}#wcx .ic .sy{display:block;transform-origin:50% 50%}#wcx .ic .sy.spin{animation:wcxspin 1s linear infinite}@keyframes wcxspin{to{transform:rotate(360deg)}}
  #wcx .bar{margin:0 12px 6px;padding:7px 10px;border-radius:10px;background:#1C1F24;color:#F5B544;font-size:12px}
  #wcx .tools{display:flex;gap:8px;padding:0 12px 8px}
  #wcx .q{flex:1;min-width:0;height:40px;border-radius:12px;border:1px solid #2E333A;background:#1C1F24;color:#F2EFE8;padding:0 12px;font:15px Inter,system-ui,sans-serif}
  #wcx .views{display:flex;gap:6px;overflow-x:auto;padding:0 12px 8px;scrollbar-width:none;flex:none}#wcx .views::-webkit-scrollbar{display:none}
  #wcx .chip{flex:none;border:1px solid #2E333A;background:#1C1F24;border-radius:99px;padding:7px 12px;font-size:13px;font-weight:600;white-space:nowrap}
  #wcx .chip.on{background:#F2EFE8;color:#111316;border-color:#F2EFE8}#wcx .chip.add{color:#F5B544;border-style:dashed}
  #wcx .chip.tagc{border-color:var(--c);font-size:11px;padding:4px 9px;font-weight:600}#wcx .chip.tagc small{opacity:.6}#wcx .chip.tagc.on{background:var(--c);color:#111316}
  #wcx .body{flex:1;min-height:0;overflow-y:auto;padding:4px 12px calc(20px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}
  #wcx .gh{display:flex;align-items:center;gap:6px;width:100%;border:0;background:none;padding:12px 2px 8px;font:600 13px Inter,sans-serif;color:#B9B4AA;text-transform:uppercase;letter-spacing:.05em;text-align:left}#wcx .gh small{color:#6E6A63}#wcx .gh span{display:inline-block;transition:transform .15s}#wcx .gh.f span{transform:rotate(-90deg)}
  #wcx .tile.sel .cd{outline:3px solid #F5B544;outline-offset:2px}#wcx .tile.sel::after{content:"✓";position:absolute;top:6px;right:6px;width:24px;height:24px;border-radius:50%;background:#F5B544;color:#111316;font-weight:800;display:grid;place-items:center}#wcx .tile{position:relative}
  #wcx .selbar{position:absolute;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));display:flex;gap:8px;padding:8px;border-radius:16px;background:#1C1F24;box-shadow:0 8px 24px rgba(0,0,0,.5)}#wcx .selbar .btn{flex:1}
  #wcx .grid{display:grid;gap:10px}#wcx .grid.c1{grid-template-columns:minmax(0,1fr)}#wcx .grid.c2{grid-template-columns:repeat(2,minmax(0,1fr))}#wcx .grid.c3{grid-template-columns:repeat(3,minmax(0,1fr))}#wcx .grid.c4{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
  #wcx .grid.c1 .tile{max-width:340px;margin:0 auto;width:100%}
  #wcx .tile{border:0;background:none;padding:0;display:block;container-type:inline-size;content-visibility:auto;contain-intrinsic-size:auto 200px;text-align:left}
  #wcx .empty{text-align:center;padding:40px 20px;color:#B9B4AA}#wcx .sm{font-size:12px;color:#8E8A82}
  #wcx .btn{border:0;border-radius:12px;background:#F5B544;color:#111316;font-weight:700;padding:11px 16px}#wcx .btn.ghost{background:#22262C;color:#F2EFE8}
  /* carte */
  #wcx .cd{--s:calc(100cqw / 15);font-size:var(--s);position:relative;aspect-ratio:5/7;border-radius:.9em;padding:.42em;background:var(--frame);box-shadow:0 .5em 1.2em rgba(0,0,0,.4);overflow:hidden}
  #wcx .cd{--paper:#FBFAF7;--ink:#1B1A17;--soft:#6E6A63;--stat:rgba(27,26,23,.07);--shine:none;--blend:overlay;--so:1}
  #wcx .pp{position:absolute;inset:.42em;border-radius:.55em;background:var(--paper);color:var(--ink);display:flex;flex-direction:column;gap:.35em;padding:.6em;overflow:hidden}

  #wcx .top{display:flex;align-items:center;gap:.4em;font-size:.62em;font-weight:700}
  #wcx .rb{padding:.15em .55em;border-radius:99px;background:var(--ink);color:var(--paper);letter-spacing:.05em}#wcx .f-verre .rb,#wcx .f-nuit .rb,#wcx .f-negatif .rb{color:#111316}
  #wcx .st{color:#C9921E;font-size:1.3em;line-height:1}#wcx .nb{margin-left:auto;color:var(--soft)}
  #wcx .im{flex:none;aspect-ratio:4/3;border-radius:.4em;background:var(--stat);display:grid;place-items:center;font:700 3em Georgia,serif;color:var(--line,#CFC9BD);overflow:hidden;position:relative}#wcx .im img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  #wcx .nm{flex:none;font:700 1.15em/1.08 'Space Grotesk',Inter,sans-serif;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #wcx .ca{font-size:.62em;color:var(--soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #wcx .im.th{background:linear-gradient(145deg,color-mix(in srgb,var(--th) 22%,transparent),color-mix(in srgb,var(--th) 50%,transparent))}#wcx .im.th span{font-size:.75em;line-height:1;filter:saturate(.9)}
  #wcx .tg{display:flex;flex-wrap:nowrap;overflow:hidden;gap:.25em;font-size:.5em;margin-top:auto}#wcx .tg i.more{background:none;border:0;padding:.15em .2em;flex:none}#wcx .tg+.sb{margin-top:0}#wcx .tg i{flex:0 1 auto;min-width:0}
  #wcx .tg i,#wcx .ftags i{font-style:normal;font-weight:600;padding:.15em .6em;border-radius:99px;background:color-mix(in srgb,var(--c) 30%,transparent);border:1px solid color-mix(in srgb,var(--c) 60%,transparent);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
  #wcx .sb{margin-top:auto;display:flex;justify-content:space-between;gap:.3em}#wcx .sb b{flex:1;font:700 1em 'IBM Plex Mono',ui-monospace,monospace;background:var(--stat);border-radius:.35em;padding:.25em .4em}#wcx .sb b{display:flex;align-items:center;justify-content:space-between;gap:.2em;min-width:0}#wcx .sb b span{overflow:hidden;text-overflow:clip;white-space:nowrap}#wcx .sb u{text-decoration:none;line-height:0;opacity:.75;flex:none;display:block}#wcx .sb u svg{width:1.05em;height:1.05em;display:block}
  #wcx .pr{position:absolute;right:.5em;top:.5em;font:700 .6em Inter,sans-serif;background:#111316;color:#F5B544;padding:.2em .6em;border-radius:99px}
  #wcx .cd.mini .pp{padding:.55em;gap:.3em}#wcx .cd.mini .top{font-size:.9em}#wcx .cd.mini .pr{font-size:.9em;top:auto;bottom:2.4em}#wcx .cd.mini .sb b{padding:.2em .3em}
  #wcx .sh{position:absolute;inset:.42em;pointer-events:none;border-radius:.55em;background:var(--shine);mix-blend-mode:var(--blend);opacity:var(--so)}
  @keyframes wcxfr{from{background-position:0 0}to{background-position:100% 0}}
  @keyframes wcxholo{from{background-position:0 0}to{background-position:100% 100%}}@keyframes wcxsw{0%{background-position:100% 0}100%{background-position:-100% 0}}@keyframes wcxtw{from{opacity:.35}to{opacity:1}}
  /* pagination, sélection, actions */
  #wcx .pager{display:flex;align-items:center;justify-content:center;gap:14px;padding:16px 0 70px;color:#B9B4AA;font-weight:600}#wcx .pager .ic:disabled{opacity:.3}
  #wcx .more,#wcx .endl{text-align:center;padding:18px 0 70px;color:#6E6A63;font-size:12px}
  #wcx .selbar{align-items:center}#wcx .selbar .btn{flex:none;padding:10px 12px}#wcx .selbar .selc{flex:1;color:#B9B4AA;font-size:13px}#wcx .selbar .selc b{color:#F2EFE8;font-size:15px}
  #wcx .btn.danger{background:#E5484D;color:#fff}#wcx .btn:disabled{opacity:.4}
  #wcx .alist{display:flex;flex-direction:column;gap:4px;margin-top:4px}#wcx .alist button{display:flex;align-items:center;gap:12px;border:0;background:#1C1F24;border-radius:12px;padding:13px 14px;font-weight:600;text-align:left}#wcx .alist b{width:22px;text-align:center;color:#F5B544}#wcx .alist .dz{color:#FF8A8E}#wcx .alist .dz b{color:#FF8A8E}#wcx .alist button:disabled{opacity:.35}
  #wcx .big{font-size:16px;margin:6px 0 10px}#wcx .warn{color:#FFB224;font-weight:600;font-size:13px}
  /* design des cartes */
  #wcx .design{position:absolute;inset:0;display:flex;flex-direction:column;background:#111316}
  #wcx .dprev{flex:none;display:flex;gap:10px;justify-content:center;padding:4px 12px 10px;height:36vh;min-height:220px}
  #wcx .dcard{height:100%;aspect-ratio:5/7;container-type:inline-size}
  #wcx .dsz{flex:none;display:flex;gap:6px;justify-content:center;padding:0 12px 6px}#wcx .dcard.small{height:52%;align-self:center}
  #wcx .dside{display:flex;flex-direction:column;gap:6px;justify-content:center}#wcx .dside .chip{width:46px;padding:7px 0;text-align:center}
  #wcx .tabs{flex:none;display:flex;gap:2px;border-bottom:1px solid #262A30;overflow-x:auto;scrollbar-width:none;padding:0 8px}#wcx .tabs::-webkit-scrollbar{display:none}
  #wcx .tabs button{flex:1;border:0;background:none;color:#8E8A82;font-weight:600;font-size:13px;padding:10px 8px;border-bottom:2px solid transparent;white-space:nowrap}#wcx .tabs button[aria-pressed=true]{color:#F2EFE8;border-bottom-color:#F5B544}
  #wcx .dbody{flex:1;min-height:0;overflow-y:auto;padding:12px 14px calc(20px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:16px}
  #wcx .grp{display:flex;flex-direction:column;gap:8px}#wcx .grp>span{font-size:11px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:#8E8A82}
  #wcx .rng{display:grid;grid-template-columns:120px 1fr 48px;align-items:center;gap:8px;font-size:13px;color:#D8D4CC}#wcx .rng input{width:100%;accent-color:#F5B544}#wcx .rng b{font:600 12px Menlo,ui-monospace,monospace;text-align:right}
  #wcx .cols{display:flex;flex-direction:column;gap:12px}#wcx .col{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:13px;color:#D8D4CC;width:100%}#wcx .col input[type=color]{width:40px;height:40px;border:1px solid #2E333A;border-radius:10px;padding:2px;background:#1C1F24}#wcx .col span{min-width:56px}
  #wcx .col .hex{width:92px;height:36px;border:1px solid #2E333A;border-radius:10px;background:#1C1F24;color:#F2EFE8;font:13px Menlo,ui-monospace,monospace;padding:0 8px;text-transform:uppercase}
  #wcx .qk{display:flex;gap:4px;flex-wrap:wrap;width:100%;padding-left:48px}#wcx .qk button{width:20px;height:20px;border-radius:50%;border:1px solid #3A3F46;padding:0}
  #wcx .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#wcx .tri{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#wcx .tri label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#8E8A82}
  #wcx .dsel{width:100%;background:#1C1F24;color:#F2EFE8;border:1px solid #2E333A;border-radius:10px;padding:9px 8px;font:500 13px Inter,sans-serif}
  #wcx textarea.css{width:100%;min-height:140px;background:#0D0F12;color:#DCE6F0;border:1px solid #2E333A;border-radius:10px;padding:10px;font:12px/1.45 Menlo,ui-monospace,monospace}
  /* panneau affichage */
  #wcx .scrim{position:absolute;inset:0;background:rgba(0,0,0,.5)}
  #wcx .sheet{position:absolute;left:0;right:0;bottom:0;max-height:82%;overflow-y:auto;background:#16191D;border-radius:18px 18px 0 0;padding:8px 14px calc(16px + env(safe-area-inset-bottom))}
  #wcx .sheet.vs{display:flex;flex-direction:column;overflow:hidden;padding:0;max-height:88%}
  #wcx .shead{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px 8px;border-bottom:1px solid #262A30}#wcx .shead b{display:block;font-size:15px}#wcx .shead small{color:#8E8A82;font-size:12px}
  #wcx .sbody{flex:1;min-height:0;overflow-y:auto;padding:0 14px 12px;-webkit-overflow-scrolling:touch}
  #wcx .sfoot{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom));border-top:1px solid #262A30;background:#16191D}#wcx .sfoot .btn{padding:10px 12px}
  #wcx .more{display:flex;flex-direction:column;align-items:center;gap:6px}
  /* retour au toucher */
  #wcx button,#wcx .ib{transition:transform .08s ease,filter .08s ease,box-shadow .2s}#wcx button:active:not(:disabled),#wcx a.ib:active{transform:scale(.93);filter:brightness(1.25)}
  #wcx .tile:active .cd{transform:scale(.97)}
  #wcx .wait{pointer-events:none;position:relative;color:transparent!important}#wcx .wait::after{content:"";position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2px solid #F5B544;border-right-color:transparent;animation:wcxspin .8s linear infinite}
  #wcx .ib.pulse{box-shadow:0 0 0 0 rgba(245,181,68,.7);animation:wcxpulse 1.4s ease-out infinite;color:#F5B544}@keyframes wcxpulse{0%{box-shadow:0 0 0 0 rgba(245,181,68,.6)}100%{box-shadow:0 0 0 12px rgba(245,181,68,0)}}
  /* file de prix */
  #wcx .qbar{flex:none;display:flex;align-items:center;gap:8px;margin:0 0 8px;padding:8px 10px;border-radius:12px;background:#2A2416;color:#F5B544;font-size:12px}#wcx .qbar b{font-size:13px}#wcx .qbar span{flex:1;color:#D8C9A0}#wcx .qbar .chip{padding:5px 10px;font-size:12px}
  #wcx .chip.qchip{color:#F5B544;border-color:#F5B54477}
  /* style de la carte dans la fiche */
  #wcx .fstyle{grid-column:1/-1;display:flex;flex-direction:column;gap:8px;margin-top:6px}#wcx .fstyle h5{margin:4px 0 0;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:#8E8A82;display:flex;justify-content:space-between;align-items:center;gap:8px}
  #wcx .fstyle .strip{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:1px}#wcx .fstyle .strip::-webkit-scrollbar{display:none}#wcx .fstyle .chip{padding:6px 10px;font-size:12px}
  #wcx .lnk{border:0;background:none;color:#F5B544;font-size:11px;text-transform:none;letter-spacing:0;padding:0}
  #wcx .cscol{display:flex;gap:14px}#wcx .cscol label{display:flex;align-items:center;gap:6px;font-size:12px;color:#B9B4AA}#wcx .cscol input{width:34px;height:34px;border:1px solid #2E333A;border-radius:9px;padding:2px;background:#1C1F24}
  #wcx .frow{display:flex;align-items:center;gap:10px;margin-top:2px}#wcx .frow .btn{flex:none}
  #wcx .cd.cust .top::after{content:"✎";margin-left:.3em;opacity:.6}
  #wcx .grab{width:40px;height:4px;border-radius:9px;background:#3A3F46;margin:4px auto 6px}
  #wcx .sheet h4{margin:12px 0 6px;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:#8E8A82}
  #wcx .row{display:flex;flex-wrap:wrap;gap:6px}#wcx .row.end{justify-content:flex-end;margin-top:16px}#wcx .row.tags{max-height:160px;overflow-y:auto}
  /* fiche */
  #wcx .fiche{position:absolute;inset:0;background:#111316;display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 12px 0}
  #wcx .fmain{display:flex;gap:10px;flex:none}
  #wcx .fcard{flex:1;min-width:0;container-type:inline-size;perspective:900px;max-width:calc((100dvh - 260px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 1.4);margin:0 auto}
  #wcx .fcol{flex:none;width:48px;display:flex;flex-direction:column;gap:8px;align-items:center}
  #wcx .ib{width:44px;height:44px;border-radius:14px;border:0;background:#1C1F24;display:grid;place-items:center;font:700 18px Georgia,serif;color:#F2EFE8;text-decoration:none}
  #wcx .ib.ro{color:#4A4E55}#wcx .ib.ro.on{color:#F5B544}
  #wcx .fcol{overflow:hidden;contain:size;width:54px!important}#wcx .ftags{padding-top:2px;flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:5px;width:52px;padding-bottom:6px;-webkit-mask:linear-gradient(#000 85%,transparent);mask:linear-gradient(#000 85%,transparent)}
  #wcx .ft{flex:none;display:block;border:1px solid color-mix(in srgb,var(--c) 70%,transparent);background:transparent;color:#D8D4CC;border-radius:99px;font:600 9.5px Inter,sans-serif;letter-spacing:-.02em;padding:4px 3px 4px 6px;white-space:nowrap;overflow:hidden;width:100%;text-align:left}
  #wcx .ft span{display:block;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,#000 72%,transparent);mask-image:linear-gradient(90deg,#000 72%,transparent)}
  #wcx .ft.on{background:var(--c);color:#111316;border-color:var(--c)}
  #wcx .ft.emo{width:32px;height:32px;padding:0;margin:0 auto;border-radius:50%;display:grid;place-items:center;font-size:15px;text-align:center;border-width:1.5px}
  #wcx .fmain .fcol{align-self:stretch}
  #wcx .finfo{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:10px 0 6px;align-content:start}
  #wcx .finfo>div{background:#1C1F24;border-radius:10px;padding:6px 8px;display:flex;flex-direction:column;min-width:0}#wcx .finfo .pz{grid-row:span 2;justify-content:center}#wcx .finfo>div>span{font-size:10px;color:#8E8A82;white-space:nowrap}#wcx .finfo>div>b{font:700 13px 'IBM Plex Mono',ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#wcx .finfo .pz b{font-size:16px;color:#F5B544}#wcx .finfo>div>small{font-size:10px;color:#6E6A63}
  #wcx .ib.star{color:#4A4E55}#wcx .ib.star.on{color:#F5B544}
  #wcx .fbar{flex:none;display:flex;gap:8px;padding:8px 0 calc(10px + env(safe-area-inset-bottom))}
  #wcx .fbar button{height:48px;border:0;border-radius:14px;background:#1C1F24;font-size:22px;width:56px}#wcx .fbar .back{flex:1;font-size:15px;font-weight:700}#wcx .fbar small{color:#8E8A82;font-weight:500;margin-left:6px}#wcx .fbar button:disabled{opacity:.3}
  #wcx .toast{position:absolute;left:50%;bottom:calc(90px + env(safe-area-inset-bottom));transform:translateX(-50%) translateY(20px);opacity:0;transition:.25s;background:#F2EFE8;color:#111316;font-weight:600;padding:9px 14px;border-radius:99px;pointer-events:none;white-space:nowrap}#wcx .toast.on{opacity:1;transform:translateX(-50%)}
  `;

  /* ---------- montage ---------- */
  function mount() {
    if (document.getElementById("wcx")) return;
    const st = document.createElement("style"); st.id = "wcx-css"; st.textContent = CSS; document.head.appendChild(st);
    const sd = document.createElement("style"); sd.id = "wcx-design"; document.head.appendChild(sd); applyDesign();
    root = document.createElement("div"); root.id = "wcx";
    root.innerHTML = `<button class="fab" data-a="open">◈ Ma collection</button><div class="app"></div><div class="toast"></div>`;
    document.body.appendChild(root);
    root.addEventListener("input", ev => {
      const t = ev.target;
      if (t.dataset && t.dataset.cs && ficheId) { const e = DB[ficheId], o = CS[e.card.id]; if (!o || !o.frame) return; o.frame[t.dataset.cs] = t.value; saveCS(); const cd = root.querySelector(".fcard .cd"); if (cd) cd.style.setProperty("--frame", frameGrad(Object.assign({}, D.rar[rarOf(e)], o.frame))); return; }
    });
    root.addEventListener("input", ev => {
      const t = ev.target, p = t.dataset && t.dataset.dp; if (!p || t.tagName === "SELECT") return;
      dset(p, t.value, t.dataset.t);
      if (t.type === "color") { const h = t.parentNode.querySelector(".hex"); if (h) h.value = t.value; }
      if (t.type === "range") { const b = t.parentNode.querySelector("b"); if (b) b.textContent = dfmt(t.value, +t.step) + ((b.textContent.match(/[°a-z]+$/) || [""])[0]); }
    });
    root.addEventListener("change", ev => {
      const t = ev.target;
      if (t.tagName === "SELECT" && t.dataset.dp) { dset(t.dataset.dp, t.value, t.dataset.t); render(); return; }
      if (t.dataset && t.dataset.dp && t.type === "range") { render(); return; }
      if (t.dataset && t.dataset.cs) { render(); return; }
      if (t.dataset && t.dataset.dp && t.type === "color") { const h = t.parentNode.querySelector(".hex"); if (h) h.value = t.value; return; }
      if (t.dataset && t.dataset.hex) { let v = t.value.trim(); if (!v.startsWith("#")) v = "#" + v; if (/^#[0-9a-f]{6}$/i.test(v)) { dset(t.dataset.hex, v.toUpperCase()); render(); } else { toast("Code couleur attendu : #RRGGBB"); t.value = getD(t.dataset.hex); } return; }
      if (t.classList.contains("dfile") && t.files && t.files[0]) {
        t.files[0].text().then(txt => { const j = JSON.parse(txt); if (!j || !j.rar || !j.fin) throw 0; D = mergeDesign(j); saveDesign(); applyDesign(); toast("Design importé"); render(); }).catch(() => toast("Ce fichier n'est pas un design WikiCollector."));
      }
    });
    let lpT = null, lpFired = false;
    root.addEventListener("pointerdown", ev => { const el = ev.target.closest("[data-long]"); if (!el) return; lpFired = false; lpT = setTimeout(() => { lpFired = true; act(el.dataset.long, el); toast("Synchro complète lancée"); }, 600); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(n => root.addEventListener(n, () => clearTimeout(lpT), true));
    root.addEventListener("click", ev => { if (lpFired && ev.target.closest("[data-long]")) { ev.stopImmediatePropagation(); ev.preventDefault(); lpFired = false; } }, true);
    root.addEventListener("contextmenu", ev => { if (ev.target.closest("[data-long]")) ev.preventDefault(); });
    root.addEventListener("scroll", ev => { if (ev.target.classList && ev.target.classList.contains("body")) growOK = true; }, true);
    root.addEventListener("error", ev => { const im = ev.target; if (im.tagName !== "IMG" || !im.dataset.raw) return; if (!im.dataset.tried) { im.dataset.tried = "1"; im.src = im.dataset.raw; } else im.remove(); }, true);
    root.addEventListener("pointerdown", ev => { if (ev.target.closest("button,a,.tile")) haptic(); });
    let ftT = null, ftFired = false;
    root.addEventListener("pointerdown", ev => { const b = ev.target.closest(".ft"); if (!b) return; ftFired = false; ftT = setTimeout(() => { ftFired = true; toast(b.dataset.name); }, 500); });
    ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(n => root.addEventListener(n, () => clearTimeout(ftT), true));
    root.addEventListener("click", ev => { if (ftFired && ev.target.closest(".ft")) { ev.stopImmediatePropagation(); ev.preventDefault(); ftFired = false; } }, true);
    root.addEventListener("click", ev => { const el = ev.target.closest("[data-a]"); if (!el || !root.contains(el)) return; if (el.tagName === "A") return; ev.preventDefault(); act(el.dataset.a, el); });
    let qT;
    root.addEventListener("input", ev => { if (ev.target.dataset.c === "tq") { tagSheet.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = root.querySelector(".tq"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; } if (ev.target.dataset.c === "q") { const v = cur(); v.q = ev.target.value; clearTimeout(qT); qT = setTimeout(() => { saveViews(); const pos = ev.target.selectionStart; render(); const q = root.querySelector(".q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); } });
    // balayage gauche/droite dans la fiche
    let sx = null, sy = null;
    root.addEventListener("touchstart", ev => { if (!ev.target.closest(".fiche")) return; sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }, { passive: true });
    root.addEventListener("touchend", ev => { if (sx == null) return; const dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) act("nav", { dataset: { d: dx < 0 ? 1 : -1 } }); }, { passive: true });
    // inclinaison de la carte au doigt
    root.addEventListener("pointermove", ev => { const c = ev.target.closest(".fcard .cd"); if (!c || ev.pointerType === "mouse" && !ev.buttons) return; const b = c.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width - .5, y = (ev.clientY - b.top) / b.height - .5; c.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 20}deg)`; });
    root.addEventListener("pointerleave", ev => { const c = root.querySelector(".fcard .cd"); if (c) c.style.transform = ""; }, true);
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  // chargement de la collection mémorisée (et reprise de l'ancien stockage)
  (async () => {
    try {
      const old = load("cards", null);
      const saved = await idbGet("cards");
      const base = saved || old || {};
      for (const [id, e] of Object.entries(base)) if (!DB[id] && e && e.card) DB[id] = slim(e);
      if (old) { localStorage.removeItem(K + "cards"); idbSet("cards", DB); }
    } catch (e) { console.warn("[WikiCollector] IndexedDB indisponible", e); }
    dbReady = true; saveCards(); render();
    if (UI.open && !all().length) sync(true);
  })();
  // le site est une application d'une seule page : si son code retire notre bloc, on le remet
  setInterval(() => { if (document.body && !document.getElementById("wcx")) { root = null; mount(); } }, 2000);
})();
