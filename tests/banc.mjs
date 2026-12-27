// Banc de test WikiUI : ouvre la maquette, joue une série d'écrans et enregistre pour chacun
// une capture (PNG) et les styles calculés de tous les éléments de la surcouche (JSON).
// Usage : node tests/banc.mjs <dossier de sortie> [chemin du script, par défaut wikicollector.user.js]
// Comparer deux passages : python3 tests/compare.py <dossier A> <dossier B>
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // NODE_PATH ou installation locale
import fs from "node:fs";
import path from "node:path";
import { installMaquette, NOW, TAGS } from "./maquette.mjs";

const OUT = process.argv[2] || "tests/out/courant";
const SCRIPT = fs.readFileSync(process.argv[3] || "wikicollector.user.js", "utf8");
const BASE = "https://www.wiki-masters.com";
const SANS_ANIM = "#wcx *,#wcx *::before,#wcx *::after{animation:none!important;transition:none!important;caret-color:transparent!important}#wcx .toast{display:none!important}";

// toucher un élément de la surcouche (même hors écran : on teste le rendu, pas le geste)
const clic = (p, sel) => p.locator(sel).first().evaluate(el => el.click());
const voir = (p, sel) => p.locator(sel).first().evaluate(el => el.scrollIntoView({ block: "start" }));
const pause = (p, ms = 350) => p.waitForTimeout(ms);
const appuiLong = (p, sel) => p.locator(sel).first().evaluate(el => new Promise(ok => { const o = { bubbles: true, pointerId: 1, isPrimary: true }; el.dispatchEvent(new PointerEvent("pointerdown", o)); setTimeout(() => { el.dispatchEvent(new PointerEvent("pointerup", o)); ok(); }, 800); }));
const choisir = (p, sel, val) => p.locator(sel).first().evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }, val);
const ouvrirProfil = async p => { await p.evaluate(() => { const b = document.createElement("button"); b.dataset.a = "openprof"; document.querySelector("#wcx .fabs").appendChild(b); b.click(); b.remove(); }); await p.waitForSelector("#wcx .prof", { timeout: 8000 }); await pause(p, 700); };
const ouvrirFiche = async (p, n = 0) => { await ouvrirCollection(p); await p.locator('#wcx [data-a="fiche"]').nth(n).evaluate(el => el.click()); await pause(p, 600); };
async function ouvrirCollection(p) { await p.locator('nav a[href="/collection"]').evaluate(async e => { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); await new Promise(r => setTimeout(r, 700)); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); e.click(); }); await p.waitForSelector("#wcx .tile", { timeout: 8000 }); await pause(p, 900); }

// chaque écran : réglages enregistrés au départ (localStorage wcx:…), page de départ, puis gestes dans la surcouche
const SCENES = {
  "collection": { go: ouvrirCollection },
  "collection-gaucher": { ui: { hand: "left" }, go: ouvrirCollection },
  "panneau": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="sheet"]'); await pause(p); } },
  "panneau-filtres": { ui: { themes: [{ id: "tha", name: "Imprimerie", emo: "🖨", color: "#38bdf8", kw: ["imprimerie", "gravure"] }, { id: "thb", name: "Lieux", emo: "📍", color: "#a3e635", kw: ["commune"] }] }, go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="sheet"]'); await pause(p); await p.locator('[data-c="fcol"][data-k="price"]').selectOption("noprice"); await pause(p); await voir(p, ".hrow"); await pause(p); } },
  "elements-favori": { go: async p => { await ouvrirProfil(p); if (!(await p.locator(".ced").count())) await clic(p, '[data-a="rsec"][data-v="cards"]'); await pause(p); await clic(p, '[data-a="dtab"][data-v="elem"]'); await clic(p, '[data-a="favk"][data-v="frame"]'); await clic(p, '[data-k="sts"][data-v="num"]'); await pause(p); await voir(p, ".ced"); await pause(p, 500); } },
  "editeur-cadre": { go: async p => { await ouvrirProfil(p); if (!(await p.locator(".ced").count())) await clic(p, '[data-a="rsec"][data-v="cards"]'); await pause(p); await clic(p, '[data-a="dtab"][data-v="cadre"]'); await clic(p, '[data-a="dpref"][data-v="L"]'); await pause(p); await voir(p, ".ced"); await pause(p, 500); } },
  "editeur-fond-gaucher": { ui: { hand: "left" }, go: async p => { await ouvrirProfil(p); if (!(await p.locator(".ced").count())) await clic(p, '[data-a="rsec"][data-v="cards"]'); await pause(p); await clic(p, '[data-a="dtab"][data-v="fond"]'); await clic(p, '[data-a="dpref"][data-v="verre"]'); await pause(p); await voir(p, ".ced"); await pause(p, 500); } },
  "selection": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="selmode"]'); await p.locator("#wcx .tile").nth(1).click(); await p.locator("#wcx .tile").nth(2).click(); await pause(p); } },
  "fiche": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="fiche"]'); await pause(p, 600); } },
  "fiche-infos": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="fiche"]'); await pause(p); await clic(p, '[data-a="info"]'); await pause(p); } },
  "fiche-etiquettes": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="fiche"]'); await pause(p); await clic(p, '[data-a="tagsheet"]'); await pause(p, 600); } },
  "fiche-themes": { ui: { fbtn: "themes" }, go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="fiche"]'); await pause(p); await clic(p, '[data-a="thsheet"]'); await pause(p); } },
  "profil": { go: async p => { await p.evaluate(() => { const b = document.createElement("button"); b.dataset.a = "openprof"; document.querySelector("#wcx .fabs").appendChild(b); b.click(); b.remove(); }); await p.waitForSelector("#wcx .prof", { timeout: 8000 }); await pause(p, 900); } },
  "profil-bas": { go: async p => { await p.evaluate(() => { const b = document.createElement("button"); b.dataset.a = "openprof"; document.querySelector("#wcx .fabs").appendChild(b); b.click(); b.remove(); }); await p.waitForSelector("#wcx .prof", { timeout: 8000 }); await pause(p, 900); await voir(p, '[data-a="rsec"][data-v="themes"]'); await pause(p); } },
  "affichage-cartes": { go: async p => { await p.evaluate(() => { const b = document.createElement("button"); b.dataset.a = "openprof"; document.querySelector("#wcx .fabs").appendChild(b); b.click(); b.remove(); }); await p.waitForSelector("#wcx .prof", { timeout: 8000 }); await pause(p, 600); await voir(p, '[data-a="rsec"][data-v="cards"]'); await pause(p, 600); } },
  "interface": { go: async p => { await p.evaluate(() => { const b = document.createElement("button"); b.dataset.a = "openprof"; document.querySelector("#wcx .fabs").appendChild(b); b.click(); b.remove(); }); await p.waitForSelector("#wcx .prof", { timeout: 8000 }); await pause(p, 600); await voir(p, '[data-a="rsec"][data-v="ui"]'); await pause(p, 600); } },
  "fond-raye": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="sheet"]'); await pause(p); await clic(p, '[data-a="vbg"][data-v="rayures"]'); await pause(p); await clic(p, '[data-a="sheetx"]'); await pause(p, 600); } },
  "paquet": { start: "/pulls", go: async p => { await pause(p, 1800); } },
  "paquet-auto": { start: "/pulls", ui: { themes: [{ id: "thp", name: "Paquets", emo: "📦", color: "#38bdf8", kw: ["paquet"], auto: "00000000-0000-4000-8000-0000000000a2" }, { id: "thq", name: "Autre", emo: "🧪", color: "#a3e635", kw: ["paquet"], auto: "00000000-0000-4000-8000-0000000000a3" }] }, go: async p => { await pause(p, 2500); } },
  "paquet-edition": { start: "/pulls", go: async p => { await pause(p, 1800); await clic(p, '[data-a="pkdit"]'); await clic(p, '[data-a="pksel"][data-k="lu"]'); await pause(p); } },
  "paquet-deux-colonnes": { start: "/pulls", ui: { hand: "left", pkl: { cols: ["l", "r"], lo: "price", ri: "tags", ro: "themes", up: "art" } }, go: async p => { await pause(p, 1800); } },
  "panneau-exclure": { ui: { themes: [{ id: "tha", name: "Imprimerie", emo: "🖨", color: "#38bdf8", kw: ["imprimerie", "gravure"] }] }, go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="sheet"]'); await pause(p); for (const n of [0, 1, 2]) await p.locator("#wcx .row.tags .chip").nth(n).evaluate(e => e.click()); await clic(p, '[data-k="tagx"]'); await clic(p, '[data-k="th"]'); await pause(p); await voir(p, ".hrow"); await pause(p); } },
  "fiche-etiquettes-dessous": { ui: { fbv: [] }, go: async p => { await ouvrirFiche(p, 0); } },
  "paquet-gaucher": { start: "/pulls", ui: { hand: "left" }, go: async p => { await pause(p, 1800); } },
  "collection-groupee": { go: async p => { await ouvrirCollection(p); await clic(p, '[data-a="sheet"]'); await pause(p); await clic(p, '[data-k="group"][data-v="rarity"]'); await pause(p); await clic(p, '[data-a="sheetx"]'); await pause(p); await clic(p, '[data-a="fold"]'); await pause(p, 600); } },
  "fiche-fullart": { go: async p => { await ouvrirFiche(p, 1); await choisir(p, 'select[data-c="cimg"]', "full"); await pause(p, 500); } },
  "fiche-demi-adapte": { go: async p => { await ouvrirFiche(p, 2); await choisir(p, 'select[data-c="cimg"]', "half"); await pause(p); await choisir(p, 'select[data-c="cfit"]', "contain|top"); await pause(p); await choisir(p, 'select[data-c="czoom"]', "0.8"); await pause(p, 500); } },
  "fiche-sans-image": { go: async p => { await ouvrirFiche(p, 3); } },
  "fiche-edition": { go: async p => { await ouvrirFiche(p, 0); await clic(p, '[data-a="fedit"]'); await clic(p, '.facts [data-b="price"]'); await pause(p); } },
  "fiche-edition-commerce": { ui: { hand: "left" }, go: async p => { await ouvrirFiche(p, 0); await clic(p, '[data-a="fedit"]'); await clic(p, '[data-a="fecol"][data-k="mkt"]'); await clic(p, '.fmk [data-b="copies"]'); await pause(p); } },
  "fiche-commerce-colonne": { ui: { fl: { order: ["mkt", "acts", "tags", "style"], hide: ["style"], col: ["mkt"], n: 1, acts: ["star", "price", "themes", "tags"], mkt: ["avg", "got", "copies", "q", "views"] } }, go: async p => { await ouvrirFiche(p, 0); } },
  "fiche-colonnes": { ui: { fbv: ["tags", "acts"], ftn: 2, hand: "left" }, go: async p => { await ouvrirFiche(p, 4); } },
  "profil-details": { go: async p => { await ouvrirProfil(p); await appuiLong(p, '[data-long="pstat"]'); await pause(p, 500); } },
  "reglages-etiquette": { go: async p => { await ouvrirProfil(p); await clic(p, '[data-a="tedit"][data-id]'); await pause(p, 500); } },
  "reglages-etiquette-editeur": { ui: { tagord: "mine", themes: [{ id: "tha", name: "Imprimerie", emo: "🖨", color: "#38bdf8", kw: ["imprimerie", "gravure", "papier"] }] }, go: async p => { await ouvrirProfil(p); await clic(p, '[data-a="tedit"][data-id]'); await voir(p, '[data-a="rsec"][data-v="tags"]'); await pause(p, 500); } },
  "reglages-theme": { ui: { themes: [{ id: "tha", name: "Imprimerie", emo: "🖨", color: "#38bdf8", kw: ["imprimerie", "gravure", "papier"] }, { id: "thb", name: "Lieux", emo: "📍", color: "#a3e635", kw: ["commune"] }] }, go: async p => { await ouvrirProfil(p); await voir(p, '[data-a="rsec"][data-v="themes"]'); await clic(p, '[data-a="thedit"][data-id="tha"]'); await pause(p, 500); } },
};

// DESIGN=fichier.json : design enregistré sur l'appareil au départ (ex. ancien format, pour vérifier la conversion) ; STYLES='{"id de carte":{"fin":"poly"}}'
const DESIGN = process.env.DESIGN ? fs.readFileSync(process.env.DESIGN, "utf8") : "", STYLES = process.env.STYLES || "";
const browser = await chromium.launch();
fs.mkdirSync(OUT, { recursive: true });
const only = process.env.SCENE;
for (const [nom, sc] of Object.entries(SCENES)) {
  if (only && only !== nom) continue;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris" });
  await installMaquette(ctx);
  const ui = Object.assign({ view: "tous", open: false }, sc.ui || {});
  await ctx.addInitScript(u => { if (!sessionStorage.getItem("__init")) { localStorage.setItem("wcx:ui", JSON.stringify(u.ui)); if (u.tags) localStorage.setItem("wcx:tags", JSON.stringify(u.tags)); sessionStorage.setItem("__init", "1"); } }, { ui, tags: nom.startsWith("paquet") ? TAGS : null });
  if (DESIGN || STYLES) await ctx.addInitScript(([d, c]) => { if (!localStorage.getItem("wcx:dreset09")) { localStorage.setItem("wcx:dreset09", "true"); if (d) localStorage.setItem("wcx:design", d); if (c) localStorage.setItem("wcx:cardstyle", c); } }, [DESIGN, STYLES]);
  await ctx.addInitScript(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }); // carte d'exemple tirée au hasard : toujours la même au banc
  await ctx.addInitScript(SCRIPT);
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  const err = []; p.on("pageerror", e => err.push(String(e)));
  await p.goto(BASE + (sc.start || "/"));
  await p.addStyleTag({ content: SANS_ANIM });
  try { await sc.go(p); } catch (e) { err.push("scène : " + e.message.split("\n")[0]); }
  await p.addStyleTag({ content: SANS_ANIM }).catch(() => {});
  await pause(p, 250);
  await p.screenshot({ path: path.join(OUT, nom + ".png") });
  const styles = await p.evaluate(() => {
    const out = {}, r = document.getElementById("wcx"); if (!r) return out;
    const walk = (el, key) => {
      for (const ps of ["", "::before", "::after"]) {
        const cs = getComputedStyle(el, ps || null); if (ps && cs.content === "none") continue;
        const o = {}; for (let i = 0; i < cs.length; i++) { const k = cs[i]; o[k] = cs.getPropertyValue(k); }
        if (!ps && el.getAttribute("style")) o["@style"] = el.getAttribute("style"); // style en ligne (pour css_outil.py)
        out[key + ps] = o;
      }
      const n = {}; for (const c of el.children) { if (c.classList.contains("toast")) continue; const t = c.tagName.toLowerCase() + (c.className && typeof c.className === "string" ? "." + c.className.trim().split(/\s+/).sort().join(".") : ""); n[t] = (n[t] || 0) + 1; walk(c, key + ">" + t + "[" + n[t] + "]"); }
    };
    walk(r, "#wcx"); out.__dom = { n: r.querySelectorAll("*").length }; return out;
  });
  fs.writeFileSync(path.join(OUT, nom + ".json"), JSON.stringify(styles));
  // éléments réellement visés par chaque sélecteur (styles.css + CSS généré), pour css_outil.py
  fs.writeFileSync(path.join(OUT, nom + ".match.json"), JSON.stringify(await p.evaluate(() => {
    const r = document.getElementById("wcx"), all = r ? [r, ...r.querySelectorAll("*")] : [], id = new Map(all.map((e, i) => [e, i])), out = {};
    const parts = t => { const o = []; let c = "", d = 0; for (const ch of t) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && !d) { o.push(c.trim()); c = ""; } else c += ch; } if (c.trim()) o.push(c.trim()); return o; };
    for (const sid of ["wcx-css", "wcx-design"]) {
      const sh = document.getElementById(sid); if (!sh || !sh.sheet) continue;
      for (const rule of sh.sheet.cssRules) {
        if (!rule.selectorText) continue;
        for (const ps of parts(rule.selectorText)) {
          const pe = /::?(before|after)/.test(ps) ? (/before/.test(ps) ? ":b" : ":a") : "";
          let m = []; try { m = [...document.querySelectorAll(ps.replace(/::?(before|after|placeholder|-webkit-[\w-]+)/g, ""))].filter(e => id.has(e)).map(e => id.get(e) + pe); } catch (e) { m = null; }
          out[ps.replace(/["']/g, "").replace(/\s+/g, " ").replace(/\s*([>+~])\s*/g, "$1").trim()] = m;
        }
      }
    }
    return out;
  })));
  // SONDE=1 : pour chaque !important de styles.css, est-ce qu'un élément de cet écran change si on le retire ?
  if (process.env.SONDE) fs.writeFileSync(path.join(OUT, nom + ".sonde.json"), JSON.stringify(await p.evaluate(() => {
    const sh = document.getElementById("wcx-css").sheet, r = document.getElementById("wcx"), els = r ? [r, ...r.querySelectorAll("*")] : [], out = [];
    for (const rule of sh.cssRules) {
      if (!rule.style) continue;
      const imp = [...rule.style].filter(k => rule.style.getPropertyPriority(k) === "important"); if (!imp.length) continue;
      const pe = /::before/.test(rule.selectorText) ? "::before" : /::after/.test(rule.selectorText) ? "::after" : null;
      for (const k of imp) {
        const v = rule.style.getPropertyValue(k), snap = () => els.map(e => getComputedStyle(e, pe).getPropertyValue(k));
        const a = snap(); rule.style.setProperty(k, v, ""); const b = snap(); rule.style.setProperty(k, v, "important");
        const ch = els.filter((e, i) => a[i] !== b[i]).map((e, i) => (e.className && typeof e.className === "string" ? e.tagName.toLowerCase() + "." + e.className.trim().split(/\s+/).join(".") : e.tagName.toLowerCase()));
        const vus = (() => { try { return document.querySelectorAll(rule.selectorText.replace(/::?(before|after|placeholder|-webkit-[\w-]+)/g, "")).length; } catch (e) { return -1; } })();
        out.push({ sel: rule.selectorText, k, vus, change: ch.length, ex: ch.slice(0, 2), av: a.find((x, i) => x !== b[i]), ap: b.find((x, i) => x !== a[i]) });
      }
    }
    return out;
  })));
  fs.writeFileSync(path.join(OUT, nom + ".design.css"), await p.evaluate(() => { const s = document.getElementById("wcx-design"); return s ? s.textContent : ""; }));
  console.log(nom.padEnd(20), styles.__dom && styles.__dom.n, "éléments", err.length ? "· erreurs : " + err.join(" | ") : "");
  await ctx.close();
}
await browser.close();
