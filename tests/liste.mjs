// Liste virtuelle (src/09-liste.js) : positions, sélection, groupes, rotation, puis fluidité comparée.
// Usage : CARTES=2500 node tests/liste.mjs [script] [script de référence à mesurer aussi]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";
import { installMaquette, NOW, COLLECTION } from "./maquette.mjs";
const N = COLLECTION.length, SCRIPT = process.argv[2] || "wikicollector.user.js", REF = process.argv[3];
const browser = await chromium.launch(); let ko = 0;
const ok = (t, c, x = "") => { if (!c) ko++; console.log((c ? "✓ " : "✕ ") + t, x); };
async function ouvrir(script, vue) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR" });
  await installMaquette(ctx);
  await ctx.addInitScript(v => { if (localStorage.getItem("wcx:views")) return; localStorage.setItem("wcx:ui", JSON.stringify({ view: "tous", open: false, hints: { selmode: 1, sheet: 1, sync: 1 } })); localStorage.setItem("wcx:views", JSON.stringify([Object.assign({ id: "tous", name: "Toutes", group: "none", sort: "recent", rar: [], tags: [], fav: false, priced: false, cols: 4, q: "", img: "all", per: 2500 }, v)])); }, vue || {});
  await ctx.addInitScript(fs.readFileSync(script, "utf8"));
  const p = await ctx.newPage(); p.err = []; p.on("pageerror", e => p.err.push(String(e))); await p.clock.setFixedTime(NOW);
  await p.goto("https://www.wiki-masters.com/"); await p.locator('nav a[href="/collection"]').evaluate(async e => { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); await new Promise(r => setTimeout(r, 700)); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); e.click(); });
  await p.waitForSelector("#wcx .tile, #wcx .gh", { timeout: 30000 }); await p.waitForFunction(n => /\/ /.test(document.querySelector("#wcx .tt small").textContent) && +document.querySelector("#wcx .tt small").textContent.split("/")[1].replace(/\D/g, "") === n, N, { timeout: 60000 }); await p.waitForTimeout(1200); return p;
}
const lire = p => p.evaluate(() => { // chaque vignette est-elle là où la liste complète la placerait, et l'écran est-il rempli ?
  const b = document.querySelector("#wcx .body"), B = b.getBoundingClientRect(), T = [...b.querySelectorAll(".tile")], o = { n: T.length, h: b.scrollHeight, y: Math.round(b.scrollTop) };
  o.vis = T.filter(t => { const r = t.getBoundingClientRect(); return r.bottom > B.top && r.top < B.bottom; }).map(t => t.dataset.id.slice(-4) + "@" + Math.round(t.getBoundingClientRect().top - B.top)); return o; });
const aller = (p, y) => p.evaluate(async y => { document.querySelector("#wcx .body").scrollTop = y; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40)))); }, y);
const clic = (p, s, n = 0) => p.locator("#wcx " + s).nth(n).evaluate(e => e.click());
const ordre = i => String(1000 + i).slice(-4);

for (const cols of [1, 3, 4]) {
  const p = await ouvrir(SCRIPT, { cols }), a = await lire(p); let bon = true, mx = 0;
  ok(`${cols} col. : page légère`, a.n < 330, `${a.n} vignettes sur ${N}, hauteur ${a.h}`);
  for (const f of [0.02, 0.03, 0.3, 0.31, 0.29, 0.75, 1, 0.98, 0.5, 0]) { await aller(p, f * a.h); const s = await lire(p); mx = Math.max(mx, s.n); if (s.h !== a.h || s.vis.length < Math.min(cols, 3)) { bon = false; console.log(f, s.h, s.vis.length); }
    if (f === 0.3) { const ids = s.vis.map(x => +x.slice(0, 4)); if (ids.some((x, i) => i && x !== ids[i - 1] + 1)) { bon = false; console.log(ids); } } }
  ok(`${cols} col. : hauteur constante, écran rempli, ordre respecté`, bon, `au plus ${mx} vignettes`);
  let trou = 0; for (let y = 0; y < 9000; y += 350) { await aller(p, y); const s = await lire(p), r = s.vis.map(x => +x.split("@")[1]); if (Math.min(...r) > 20) trou++; } ok(`${cols} col. : aucun trou en défilant`, !trou);
  ok(`${cols} col. : aucune erreur`, !p.err.length, p.err.join()); await p.context().close();
}
if (REF) for (const cols of [1, 3, 4]) { // mêmes positions que la liste complète
  const p = await ouvrir(SCRIPT, { cols }), q = await ouvrir(REF, { cols }); let d = 0; const n = 800 / cols * 1.4 * 366 / cols;
  for (const f of [0, 0.4, 0.9]) { await aller(q, 0); for (let y = 0; y <= n * f; y += 700) await aller(q, y); await aller(q, n * f); await q.waitForTimeout(100); const s = await lire(q); await aller(p, s.y); const t = await lire(p); const P = x => x.map(z => z.split("@")); const A = P(s.vis), B = P(t.vis); if (A.length !== B.length || A.some((x, i) => x[0] !== B[i][0] || Math.abs(x[1] - B[i][1]) > 2)) { d++; console.log("réf.", s.vis.slice(0, 5), "liste", t.vis.slice(0, 5)); } }
  ok(`${cols} col. : mêmes vignettes, mêmes places que la 0.36`, !d); await p.context().close(); await q.context().close();
}
{ // sélection, fiche, retour, rotation
  const p = await ouvrir(SCRIPT); await aller(p, 20000); const a = await lire(p);
  await clic(p, '[data-a="selmode"]'); ok("mode sélection : position gardée", (await lire(p)).y === a.y);
  const id = await p.evaluate(() => { const B = document.querySelector("#wcx .body").getBoundingClientRect(), t = [...document.querySelectorAll("#wcx .tile")].find(t => t.getBoundingClientRect().top > B.top + 50); t.click(); return t.dataset.id; });
  await aller(p, 0); await aller(p, 60000); await aller(p, a.y); ok("carte choisie encore marquée après un aller-retour", await p.evaluate(i => document.querySelector(`#wcx .tile[data-id="${i}"]`).classList.contains("sel"), id));
  ok("pas de bandeau « toute la page »", !(await p.locator("#wcx .selban").count()));
  await clic(p, '[data-a="selall"]'); ok("☑ Page : toutes les cartes, y compris hors écran", (await p.locator("#wcx .selc b").textContent()).replace(/\D/g, "") === String(N)); await aller(p, 50000);
  ok("vignettes ajoutées ensuite : marquées aussi", await p.evaluate(() => [...document.querySelectorAll("#wcx .tile")].every(t => t.classList.contains("sel")))); await clic(p, '.dock [data-a="selmode"]');
  await aller(p, a.y); await p.evaluate(() => { const B = document.querySelector("#wcx .body").getBoundingClientRect(); [...document.querySelectorAll("#wcx .tile")].find(t => t.getBoundingClientRect().top > B.top + 50).click(); }); await p.waitForTimeout(300);
  ok("fiche ouverte", await p.locator("#wcx .fiche").count()); await clic(p, '[data-a="nav"][data-d="1"]'); await clic(p, '[data-a="fichex"]'); const b = await lire(p); ok("retour de la fiche : même endroit", b.y === a.y && b.vis.join() === a.vis.join());
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300); const c = await lire(p); ok("écran tourné : écran rempli, mêmes cartes en haut", c.vis.length > 3 && Math.abs(+c.vis[0].slice(0, 4) - +a.vis[0].slice(0, 4)) <= 4, a.vis[0] + " → " + c.vis[0]);
  ok("aucune erreur", !p.err.length, p.err.join()); await p.context().close();
}
{ // groupes et doublons
  const p = await ouvrir(SCRIPT, { group: "rarity", open: ["L", "UR", "SR", "C"], per: 500 }), a = await lire(p); ok("groupes dépliés : page légère", a.n < 330, a.n + " vignettes");
  await p.locator('#wcx .gh[data-k="C"]').evaluate(e => e.scrollIntoView({ block: "start" })); await p.waitForTimeout(150); const s = await lire(p); ok("dernier groupe rempli", s.vis.length >= 12, s.vis.length);
  await p.locator('#wcx .gh[data-k="SR"]').evaluate(e => e.click()); await p.waitForTimeout(150); ok("groupe replié", (await p.locator("#wcx .gh.f").count()) === 3 && !p.err.length, p.err.join()); await p.context().close();
  const q = await ouvrir(SCRIPT, { dup: true, id: "v1", per: 2500 }); await q.evaluate(() => {}); ok("vue Doublons sans erreur", !q.err.length, q.err.join()); await q.context().close();
}
for (const f of [SCRIPT].concat(REF || [])) for (const [per, cols] of [[500, 4], [500, 3], [100, 4], [2500, 4]]) { // ms par image, processeur ralenti 4 fois
  const p = await ouvrir(f, { per, cols }); const c = await p.context().newCDPSession(p); await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const r = await p.evaluate(async () => { const b = document.querySelector("#wcx .body"), T = []; let l = performance.now(); b.scrollTop = 0; for (let i = 0; i < 120; i++) { b.scrollTop += 60; await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); T.push(n - l); l = n; } T.sort((a, b) => a - b); return [T.reduce((a, b) => a + b) / T.length, T[Math.floor(T.length * .95)]]; });
  const o = await p.evaluate(async () => { const t = performance.now(); document.querySelector('#wcx .dock [data-a="selmode"]').click(); document.querySelector("#wcx .body").offsetHeight; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t; });
  console.log(`${f.split("/").pop().padEnd(24)} ${per} cartes, ${cols} col. : ${r[0].toFixed(0)} ms par image, 95 % sous ${r[1].toFixed(0)} · redessin ${o.toFixed(0)} ms`); await p.context().close();
}
await browser.close(); console.log(ko ? ko + " ÉCHEC(S)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
