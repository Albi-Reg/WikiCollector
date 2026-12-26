// Panneau de paquet (src/05-paquets.js) : étiquettes auto, agencement ; styles remis au remontage ; filtres inclure / exclure ; ventes préparées.
// Usage : node tests/paquet.mjs [dossier de captures]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";
import { installMaquette, NOW, COLLECTION, TAGS } from "./maquette.mjs";
const OUT = process.argv[2] || "tests/out/paquet"; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); let ko = 0; const ok = (t, c, x = "") => { if (!c) ko++; console.log((c ? "✓ " : "✕ ") + t, c ? "" : x); };
const T2 = "00000000-0000-4000-8000-0000000000a2", T3 = "00000000-0000-4000-8000-0000000000a3";
const TH = [{ id: "thp", name: "Paquets", emo: "📦", color: "#38bdf8", kw: ["paquet"], auto: T2 }], TH2 = [...TH, { id: "thq", name: "Autre", emo: "🧪", color: "#a3e635", kw: ["paquet"], auto: T3 }];
async function ouvrir(url, ui = {}, ls = {}, w = 390) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris" }); await installMaquette(ctx);
  const S = { envois: [], refus: false };
  await ctx.route(/user_card_tags/, r => { S.envois.push(...(r.request().method() === "POST" ? JSON.parse(r.request().postData()).map(x => x.user_card_id.slice(-1) + ":" + x.tag_id.slice(-2)) : ["-"])); return r.fulfill(S.refus ? { status: 403, contentType: "application/json", body: "{}" } : { status: 201, body: "" }); });
  await ctx.route(/\/api\/marketplace(\?|$)/, r => r.fulfill({ status: 201, contentType: "application/json", body: "{}" }));
  await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) if (!localStorage.getItem("wcx:" + k)) localStorage.setItem("wcx:" + k, JSON.stringify(v)); }, { ui: Object.assign({ view: "tous", open: false }, ui), tags: TAGS, ...ls });
  await ctx.addInitScript(fs.readFileSync("wikicollector.user.js", "utf8"));
  const p = await ctx.newPage(); p.S = S; p.err = []; p.on("pageerror", e => p.err.push(String(e))); p.on("dialog", d => d.accept()); await p.clock.setFixedTime(NOW);
  await p.goto("https://www.wiki-masters.com" + url); await p.waitForTimeout(url === "/pulls" ? 1900 : 700); return p;
}
const clic = async (p, s, t = 250) => { await p.locator("#wcx " + s).first().evaluate(e => e.click()); await p.waitForTimeout(t); };
const carte = async (p, n) => { await p.evaluate(n => window.carte(n), n); await p.waitForTimeout(n ? 800 : 2300); };
const nb = (p, s) => p.locator("#wcx " + s).count(), fin = async (p, t) => { ok(t + " : aucune erreur", !p.err.length, p.err.join()); await p.context().close(); };
const rects = p => p.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { k: e.dataset.k || e.className, l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }, W = document.getElementById("wcx"); return { b: [...W.querySelectorAll(".pkp>.pkb,.pkp>.pke")].map(r), c: [...W.querySelectorAll(".pkp>.pkbg:not(.off)")].map(r), s: [...document.querySelectorAll("button")].filter(x => !W.contains(x)).map(r), cd: document.querySelector(".pk .cd") && r(document.querySelector(".pk .cd")), f: [...W.querySelectorAll(".fabs button")].map(r) }; });
const X = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const propre = (R, t) => { const L = [...R.b, ...R.c]; ok(t + " : aucun bouton du site couvert", !L.some(a => R.s.some(b => X(a, b))), JSON.stringify(L)); ok(t + " : rien ne se chevauche", !L.some((a, i) => L.some((b, j) => j > i && X(a, b))), JSON.stringify(L)); ok(t + " : tout est à l'écran", L.every(a => a.l >= 0 && a.r <= 390 && a.t >= 0 && a.b <= 844), JSON.stringify(L)); };
{ // étiquettes auto posées en passant
  const p = await ouvrir("/pulls", { themes: TH });
  ok("carte 1 : rien d'envoyé à la révélation, bouton ✓", !p.S.envois.length && await nb(p, ".pka") === 1 && await nb(p, ".pka.ex") === 0); ok("l'étiquette proposée a quitté la colonne", !(await nb(p, `.pkcol [data-id="${T2}"]`)));
  await p.screenshot({ path: OUT + "/1-auto.png" }); propre(await rects(p), "agencement de départ");
  { const R = await rects(p); ok("boutons ronds de 44 px", R.b.every(b => b.h === 44 && (b.k === "ro" || b.w === 44)), JSON.stringify(R.b)); ok("colonne calée sur la carte, sous la croix du site", R.c.length === 1 && Math.abs(R.c[0].t - R.cd.t) < 2 && R.c[0].b <= R.cd.b + 1, JSON.stringify([R.c, R.cd])); }
  await carte(p, 2); ok("passage à la 2 : la 1 est étiquetée, une fois", p.S.envois.join() === "0:a2" || p.S.envois.length === 1, p.S.envois.join()); const n1 = p.S.envois[0];
  await clic(p, ".pka"); ok("exclue : bouton barré", await nb(p, ".pka.ex") === 1); await p.screenshot({ path: OUT + "/2-exclue.png" });
  await carte(p, 3); ok("carte exclue : rien d'envoyé", p.S.envois.length === 1, p.S.envois.join());
  await clic(p, ".pka"); await clic(p, ".pka"); ok("exclue puis remise", await nb(p, ".pka") === 1 && !(await nb(p, ".pka.ex")));
  await carte(p, 2); ok("retour en arrière : rien d'envoyé", p.S.envois.length === 1); ok("toujours exclue", await nb(p, ".pka.ex") === 1); await carte(p, 3); await carte(p, 4); ok("remise : envoyée au passage", p.S.envois.length === 2, p.S.envois.join());
  await carte(p, 1); await carte(p, 2); ok("carte revue : pas de second envoi", p.S.envois.filter(x => x === n1).length === 1);
  await carte(p, 0); ok("paquet quitté avant la fin : dernière vue non étiquetée", p.S.envois.length === 2, p.S.envois.join()); await fin(p, "auto");
}
{ // rien à proposer : cercle vide, les voisins ne bougent pas
  const pkl = { cols: ["r"], lo: "auto", li: "art", ro: "price", up: "themes" }, pos = async p => (await rects(p)).b.filter(b => b.k === "lu").map(b => [b.l, b.t].join()).join();
  const a = await ouvrir("/pulls", { themes: TH, pkl }), x = await pos(a); await fin(a, "avec proposition"); const b = await ouvrir("/pulls", { pkl }), y = await pos(b); ok("sans proposition : cercle vide", await nb(b, ".pk0") === 1 && !(await nb(b, ".pka"))); ok("🌐 à la même place", x && x === y, x + " / " + y); propre(await rects(b), "cercle vide"); await b.screenshot({ path: OUT + "/12-vide.png" }); await fin(b, "sans proposition");
  const c = await ouvrir("/pulls", { pkl: { ...pkl, lo: null } }); ok("place de dehors vide : 🌐 ne glisse pas", (await pos(c)) === x); await fin(c, "place vide");
}
{ const p = await ouvrir("/pulls", { themes: TH }); await carte(p, 5); ok("saut à la 5 : seule la 1 est étiquetée", p.S.envois.length === 1); await carte(p, 0); ok("fin du paquet : la 5 est étiquetée", p.S.envois.length === 2, p.S.envois.join()); await fin(p, "saut"); }
{ const p = await ouvrir("/pulls", { themes: TH }); p.S.refus = true; await carte(p, 2); const t = await p.locator("#wcx .toast").innerText(); ok("refus du site : message", /non posée/.test(t), t); p.S.refus = false; await carte(p, 1); await carte(p, 2); ok("refus : pas de nouvel essai", p.S.envois.length === 1, p.S.envois.join()); await fin(p, "refus"); }
{ const p = await ouvrir("/pulls", { themes: TH, autoapply: false }); await carte(p, 2); ok("Suggérer : rien d'envoyé en passant", !p.S.envois.length); await clic(p, ".pka", 600); ok("Suggérer : le bouton pose", p.S.envois.length === 1); await fin(p, "suggérer"); }
{ const p = await ouvrir("/pulls", { themes: TH2 }); ok("au cas par cas : l'autre proposition reste dans la colonne", await nb(p, `.pkcol .alt[data-id="${T3}"]`) === 1); await clic(p, `.pkcol .alt[data-id="${T3}"]`); await carte(p, 2); ok("au cas par cas : seule la choisie est posée", p.S.envois.length === 1 && p.S.envois[0].endsWith("a3"), p.S.envois.join()); await fin(p, "cas par cas"); }
{ // personnalisation
  const p = await ouvrir("/pulls", { themes: TH }, { prices: Object.fromEntries([0, 1, 2, 3, 4].map(k => ["00000000-0000-4000-8000-" + String(7000 + k).padStart(12, "0"), Object.fromEntries(["C", "PC", "R", "SR", "UR", "L"].map(r => [r, { avg: 12918, at: NOW }]))])) });
  const pl = () => p.evaluate(() => JSON.parse(localStorage.getItem("wcx:ui")).pkl);
  propre(await rects(p), "prix long");
  await clic(p, '[data-a="pkdit"]'); ok("édition : deux boutons ronds à côté de ◈", await nb(p, ".fabx .mt") === 2); propre(await rects(p), "édition");
  await p.screenshot({ path: OUT + "/3-edition.png" });
  await clic(p, '[data-a="pksel"][data-k="ru"]'); await clic(p, '[data-a="pkdel"]'); ok("retirer", (await pl()).ru === null);
  await clic(p, '[data-a="pkadd"][data-k="ru"]'); ok("ajouter : seuls les boutons absents", await nb(p, '[data-a="pkput"]') === 2); await p.screenshot({ path: OUT + "/4-ajouter.png" }); await clic(p, '[data-a="pkput"][data-b="themes"]'); ok("ajouté et choisi", (await pl()).ru === "themes" && await nb(p, ".pke.sel .pst.px") === 1);
  await clic(p, '[data-a="pksel"][data-k="ro"]'); await p.screenshot({ path: OUT + "/4b-pastilles.png" }); { const z = await p.locator("#wcx .pke.sel .pst").evaluateAll(L => L.map(x => { const r = x.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; })); ok("pastilles à l'écran, sans se chevaucher", z.length === 3 && z.every(a => a.l >= 0 && a.r <= 390) && !z.some((a, i) => z.some((b, j) => j > i && X(a, b))), JSON.stringify(z)); }
  await clic(p, '[data-a="pkmv"][data-d="v"]'); { const s = await pl(); ok("₩ monte, le thème descend", s.ru === "price" && s.ro === "themes", JSON.stringify(s)); } await clic(p, '[data-a="pkmv"][data-d="v"]');
  await clic(p, '[data-a="pkmv"][data-d="h"]'); { const s = await pl(); ok("₩ passe à gauche, en bas ; rien n'est perdu", s.lo === "price" && [s.lu, s.ru, s.ro].filter(Boolean).sort().join() === "art,auto,themes", JSON.stringify(s)); }
  propre(await rects(p), "₩ à gauche"); await p.screenshot({ path: OUT + "/5-prix-gauche.png" });
  await clic(p, '[data-a="pkcol"][data-k="l"]'); await clic(p, '[data-a="pkdok"]'); ok("deux colonnes, sans doublon", await nb(p, ".pkcol") === 2 && await p.evaluate(() => { const L = [...document.querySelectorAll("#wcx .pkcol .ft")].map(x => x.dataset.id); return L.length > 1 && new Set(L).size === L.length; })); propre(await rects(p), "deux colonnes"); await p.screenshot({ path: OUT + "/6-deux-colonnes.png" });
  await clic(p, '[data-a="pkdit"]'); await clic(p, '[data-a="pkreset"]'); ok("agencement d'origine", !(await pl())); await clic(p, '[data-a="pkdok"]'); ok("terminé : crayon", await nb(p, ".fabx .mt") === 1); await fin(p, "édition");
}
for (const hand of ["right", "left"]) { // beaucoup d'étiquettes : hauteurs, ordre
  const N = Array.from({ length: 26 }, (_, i) => ({ id: "00000000-0000-4000-8000-0000000001" + String(i).padStart(2, "0"), name: String.fromCharCode(65 + i) + " étiquette", color: "#38bdf8" })), E = N.map((t, i) => ({ ...t, name: String.fromCharCode(65 + i) + " 🎈" }));
  const p = await ouvrir("/pulls", { hand, tagord: "alpha", pkl: { cols: ["l", "r"], lo: "art", ro: "price", up: "themes" } }, { tags: E }), R = await rects(p), C = R.c.sort((a, b) => a.l - b.l), fb = Math.max(...R.f.map(x => x.b));
  ok(hand + " : droite calée sur le haut de la carte", Math.abs(C[1].t - R.cd.t) < 2, JSON.stringify([C, R.cd])); ok(hand + " : gauche dès le dessous de ◈ WikiUI", C[0].t - fb > 5 && C[0].t - fb < 14, JSON.stringify([C, fb]));
  const o = () => p.evaluate(() => ["main", "x"].map(k => { const c = document.querySelector(k === "main" ? "#wcx .pkcol.main" : "#wcx .pkcol:not(.main)"); return { w: c.dataset.w, d: c.scrollHeight > c.clientHeight + 1, y: c.scrollTop, n: [...c.children].map(x => x.dataset.name) }; }));
  const [a, b] = await o(), all = [...a.n, ...b.n]; ok(hand + " : première colonne du bon côté, sans défiler", a.w === hand[0] && !a.d && a.n.length === 10, JSON.stringify(a)); { const z = await p.locator("#wcx .pkcol .ft").evaluateAll(L => L.map(x => x.offsetWidth + "x" + x.offsetHeight)); ok(hand + " : icônes de 34 px", z.every(x => x === "34x34"), z.join()); } ok(hand + " : la suite dans l'autre, dans l'ordre, sans perte", b.n.length && all.length === 26 && all.join() === [...all].sort().join(), all.join());
  await p.evaluate(() => { document.querySelector("#wcx .pkcol:not(.main)").scrollTop = 60; }); await p.waitForTimeout(700); await carte(p, 2); ok(hand + " : défilement gardé", (await o())[1].y === 60 || !b.d, (await o())[1].y); propre(await rects(p), hand + " colonnes"); await p.screenshot({ path: OUT + `/11-${hand}.png` }); await fin(p, hand + " colonnes");
}
for (const hand of ["right", "left"]) for (const w of [390, 360]) { const p = await ouvrir("/pulls", { hand, themes: TH, pkl: { cols: ["l", "r"], lo: "art", li: "auto", ri: "tags", ro: "themes", up: "price" } }, {}, w); const R = await rects(p); const L = [...R.b, ...R.c]; ok(`ancien agencement à 5 boutons, ${hand}, ${w} px : 4 gardés, empilés, rien de couvert`, R.b.length === 4 && R.b.every(a => R.b.filter(b => X({ ...a, t: 0, b: 999 }, b)).length === 2) && !L.some((a, i) => R.s.some(b => X(a, b)) || L.some((b, j) => j > i && X(a, b))), JSON.stringify(L)); await p.screenshot({ path: OUT + `/7-${hand}-${w}.png` }); await fin(p, hand + w); }
for (const [w, larg] of [[390, [170, 182, 110, 0, 176]], [393, [0, 170, 182, 110]], [360, [182, 170, 0, 110]]]) { // le bouton du site change de largeur ou disparaît : rien ne bouge
  const p = await ouvrir("/pulls", { themes: TH, pkl: { cols: ["r", "l"], lo: "auto", li: "art", ro: "price", up: "themes" } }, {}, w), V = [];
  for (const l of larg) { await p.evaluate(l => window.larg(l), l); await p.waitForTimeout(700); V.push(JSON.stringify((({ b, c }) => [b, c])(await rects(p)))); if (l) propre(await rects(p), w + " px, bouton de " + l); }
  ok(w + " px : positions identiques quelle que soit la largeur", new Set(V).size === 1, V.join("\n")); await p.screenshot({ path: OUT + `/13-${w}.png` }); await fin(p, "largeurs " + w);
}
{ // regroupement par prix, section Tri, message de la file de prix
  const g = COLLECTION, px = [700, 500, 499, 60, 20, 19], pr = Object.fromEntries(px.map((v, i) => [g[i].card.id, { at: NOW, [g[i].card.rarity]: { avg: v, at: NOW } }])); pr[g[6].card.id] = { at: NOW, _checked: NOW };
  const p = await ouvrir("/", {}, { prices: pr }); await p.locator('nav a[href="/collection"]').evaluate(e => e.click()); await p.waitForTimeout(1500); await clic(p, '[data-a="sheet"]', 500);
  await p.screenshot({ path: OUT + "/14-tri.png" }); await clic(p, '[data-k="group"][data-v="price"]'); await clic(p, '[data-a="sec"][data-v="tri"]'); ok("Tri repliée : choix rappelé", /Plus récentes · Prix/.test(await p.locator('#wcx [data-a="sec"][data-v="tri"]').textContent()) && !(await nb(p, ".sg"))); await p.screenshot({ path: OUT + "/15-tri-replie.png" });
  await clic(p, '[data-a="sheetx"]', 500); const T = (await p.locator("#wcx .gh").allTextContents()).map(x => x.replace(/^▾/, "").trim()); ok("tranches de prix dans l'ordre", T.slice(0, 5).map(x => x.replace(/ \d+$/, "")).join("|") === "500 W et plus|100 à 499 W|50 à 99 W|20 à 49 W|Moins de 20 W" && /jamais/.test(T.at(-1)), T.join("|")); console.log(T.join(" | "));
  await p.screenshot({ path: OUT + "/16-prix.png" }); await fin(p, "tri et prix");
}
{ // remontage : le site retire #wcx
  const p = await ouvrir("/", { open: true }, {}); await p.waitForTimeout(600); const g = () => p.evaluate(() => [document.querySelectorAll("style#wcx-css").length, document.querySelectorAll("style#wcx-design").length, getComputedStyle(document.documentElement) && getComputedStyle(document.querySelector("#wcx")).getPropertyValue("--fvg").length > 10].join());
  for (let i = 0; i < 2; i++) { await p.evaluate(() => document.getElementById("wcx").remove()); await p.waitForTimeout(2300); } ok("remontage : un seul de chaque style", (await g()) === "1,1,true", await g()); await fin(p, "remontage");
}
{ // filtres
  const p = await ouvrir("/", { themes: [{ id: "tha", name: "Lieux", emo: "📍", color: "#111111", kw: ["commune"] }] }); await p.locator('nav a[href="/collection"]').evaluate(e => e.click()); await p.waitForTimeout(1500); await clic(p, '[data-a="sheet"]', 500);
  const n = async () => +(await p.locator("#wcx .shead small").innerText()).match(/\d+/)[0], g = COLLECTION, a = TAGS[0].id, b = TAGS[1].id, a1 = g.filter(e => e.tags.some(t => t.id === a)).length, ab = g.filter(e => e.tags.some(t => t.id === a || t.id === b)).length, s0 = g.filter(e => !e.tags.length).length;
  await clic(p, '[data-k="tagx"]'); ok("Exclure sans choix : aucun effet", await n() === 40); await clic(p, '[data-k="tagx"]');
  await clic(p, `[data-k="tags"][data-v="${a}"]`); ok("Inclure une étiquette", await n() === a1); await clic(p, `[data-k="tags"][data-v="${b}"]`); ok("Inclure deux (l'une ou l'autre)", await n() === ab); await clic(p, '[data-k="notag"]'); ok("+ Sans étiquette", await n() === ab + s0, await n() + "/" + (ab + s0));
  await clic(p, '[data-k="tagx"]'); ok("Exclure : toute la sélection", await n() === 40 - ab - s0, await n()); await p.locator("#wcx .hrow").first().evaluate(e => e.scrollIntoView()); await p.screenshot({ path: OUT + "/8-exclure.png" });
  await clic(p, `[data-k="tags"][data-v="${a}"]`); await clic(p, `[data-k="tags"][data-v="${b}"]`); ok("Exclure « Sans étiquette » seul", await n() === 40 - s0); await clic(p, '[data-k="notag"]'); await clic(p, '[data-k="tagx"]');
  await clic(p, '[data-k="noth"]'); const st = await n(); await clic(p, '[data-k="thex"]'); ok("thèmes : Sans thème, puis l'inverse", st + await n() === 40 && st < 40, st); 
  { const d = await p.locator("#wcx .tiers .chip").evaluateAll(L => L.map(x => { const r = x.getBoundingClientRect(); return [r.width, r.height, r.top]; })); ok("Paliers : ronds parfaits, une ligne", d.every(x => Math.abs(x[0] - x[1]) < .6) && new Set(d.map(x => Math.round(x[2]))).size === 1, JSON.stringify(d)); }
  await clic(p, '[data-a="saveview"]').catch(() => {}); await fin(p, "filtres");
}
{ // ventes préparées
  const p = await ouvrir("/"); await p.locator('nav a[href="/collection"]').evaluate(e => e.click()); await p.waitForTimeout(1500); await clic(p, '[data-a="close"]', 500); const E = COLLECTION[7], F = COLLECTION[8], ti = E.card.wikipedia_title;
  ok("pas de fenêtre : pas de bouton", !(await nb(p, '[data-a="prepadd"]'))); await p.evaluate(([t, r]) => window.encheres(t, r, 90), [ti, E.card.rarity]); await p.waitForTimeout(900); ok("fenêtre ouverte : bouton « À lancer »", await nb(p, '[data-a="prepadd"]') === 1); await p.screenshot({ path: OUT + "/9-encheres.png" });
  { const R = await rects(p); ok("ne couvre rien dans la fenêtre", !R.f.some(a => R.s.some(b => X(a, b)))); }
  await clic(p, '[data-a="prepadd"]', 300); const P = () => p.evaluate(() => JSON.parse(localStorage.getItem("wcx:prep"))); { const x = (await P())[E.id]; ok("titre, mise et durée lus", !!x && x.px === 90 && x.dur === 360, JSON.stringify(await P())); }
  await p.locator(".enc .du button", { hasText: "30 min" }).click(); await p.locator(".enc input").fill("120"); await p.waitForTimeout(900); await clic(p, '[data-a="prepadd"]'); { const x = (await P())[E.id]; ok("modifiée : mise à jour", x.px === 120 && x.dur === 30, JSON.stringify(x)); }
  await p.evaluate(([t, r]) => window.encheres(t, r, 15), [F.card.wikipedia_title, F.card.rarity]); await p.waitForTimeout(900); await clic(p, '[data-a="prepadd"]'); await p.evaluate(() => window.encheres()); await p.waitForTimeout(900); ok("fenêtre fermée : bouton parti", !(await nb(p, '[data-a="prepadd"]')));
  await p.locator('nav a[href="/collection"]').evaluate(e => e.click()); await p.waitForTimeout(900); const pa = () => p.locator('#wcx [data-a="sales"]').textContent(); ok("pastille sans vente en cours", (await pa()) === "À lancer · 2", await pa()); ok("les cartes préparées restent dans la collection", await nb(p, `.tile[data-id="${E.id}"]`) === 1);
  await p.evaluate(id => fetch("/api/marketplace", { method: "POST", body: JSON.stringify({ card_id: id, base_amount: 120, duration_minutes: 30 }) }), E.id); await p.waitForTimeout(400); ok("lancée : passe de « À lancer » à « En vente »", (await pa()) === "🔒 En vente · 1 · À lancer · 1", await pa());
  await clic(p, '[data-a="sales"]', 500); ok("mise et durée affichées", /mise 120 W · 30 min/.test(await p.locator("#wcx .slt small").first().textContent())); await p.screenshot({ path: OUT + "/10-fenetre.png" }); await clic(p, '[data-a="prepx"]'); ok("✕ : retirée", (await pa()) === "🔒 En vente · 1"); await fin(p, "ventes préparées");
}
{ // jamais plus d'enchères que la limite
  const p = await ouvrir("/", {}, { aside: Object.fromEntries(COLLECTION.slice(10, 22).map((e, i) => [e.id, { e, at: NOW - i * 36e5, k: "sale", fin: i < 2 ? NOW + 36e5 : null }])), acct: { auc: { n: 5, max: 5, at: NOW } } }); const n = await p.evaluate(n => Object.values(JSON.parse(localStorage.getItem("wcx:aside"))).filter(x => (x.fin || x.at + 432e5) + 6e5 > n).length, NOW); ok("12 notées, limite 5 : 5 en cours", n === 5, n); await fin(p, "limite");
}
{ // éditeur d'un thème : message à l'ajout, au retrait d'un mot-clé et à l'enregistrement
  const p = await ouvrir("/", { themes: [{ id: "tha", name: "Lieux", emo: "📍", color: "#38bdf8", kw: ["commune"] }], rsec: { tags: false, themes: true, ui: false } }), N = w => COLLECTION.filter(e => new RegExp("(^|[^a-zà-ÿ])(" + w + ")s?([^a-zà-ÿ]|$)", "i").test(e.card.wikipedia_title + " " + e.card.category)).length, a = N("commune"), b = N("commune|acteur");
  await clic(p, '[data-a="openprof"]', 900); await p.locator('#wcx [data-a="thedit"][data-id="tha"]').first().evaluate(e => e.click()); await p.waitForTimeout(400); const T = () => p.locator("#wcx .toast").innerText(), add = async w => { await p.locator("#wcx .thkw").fill(w); await p.locator('#wcx [data-a="thkwadd"]').evaluate(e => e.click()); await p.waitForTimeout(300); return T(); };
  let t = await add("acteur"); ok("mot-clé ajouté : total et cartes en plus", b > a && t.includes("acteur") && t.includes(b + " cartes dans le thème · +" + (b - a)), t); await p.screenshot({ path: OUT + "/11-mot-cle.png" }); t = await add("zzzz"); ok("mot-clé sans effet : aucune en plus", /aucune en plus/.test(t), t); t = await add("Acteur"); ok("mot-clé déjà là : dit, pas ajouté deux fois", /déjà dans/.test(t) && await nb(p, '[data-a="thkwdel"]') === 3, t);
  await p.locator('#wcx [data-a="thkwdel"]').nth(1).evaluate(e => e.click()); await p.waitForTimeout(300); t = await T(); ok("mot-clé retiré : cartes en moins", t.includes("−" + (b - a)), t);
  await p.locator("#wcx .thkw").fill("acteur"); await p.locator('#wcx [data-a="thsave"]').evaluate(e => e.click()); await p.waitForTimeout(300); t = await T(); ok("💾 : thème enregistré, mot tapé gardé", /Lieux[\s\S]*enregistré/.test(t) && t.includes("+" + (b - a)) && await p.evaluate(() => JSON.parse(localStorage.getItem("wcx:ui")).themes[0].kw.includes("acteur")), t); await p.screenshot({ path: OUT + "/12-theme-enregistre.png" }); await fin(p, "éditeur de thème");
}
{ // tous les éditeurs : enregistrer, créer, renommer, supprimer = un message
  const p = await ouvrir("/", { themes: [], blurw: [], rsec: { tags: true, themes: true, ui: true, cards: true } }), T = () => p.locator("#wcx .toast").innerText(); let rep = "Ma vue test"; p.removeAllListeners("dialog"); p.on("dialog", d => d.accept(d.type() === "prompt" ? rep : undefined));
  const cl = async (s, k = 0) => { await p.evaluate(() => { document.querySelector("#wcx .toast").innerHTML = ""; }); await p.locator("#wcx " + s).nth(k).evaluate(e => e.click()); await p.waitForTimeout(400); return T(); }, dit = async (n, t, re) => ok("message : " + n, re.test(t), t);
  await p.evaluate(() => fetch("https://cyrxjeppjqsxxjayfrur.supabase.co/rest/v1/rpc/get_my_profile", { method: "POST", headers: { apikey: "anon-test", authorization: "Bearer test" } })); await clic(p, '[data-a="openprof"]', 900);
  await cl('.tpl'); if (!await p.locator('#wcx [data-a="tsave"]').count()) await cl('[data-a="tedit"]'); await dit("étiquette enregistrée", await cl('[data-a="tsave"]'), /enregistrée\n\d+ carte/);
  await p.locator("#wcx .nth").fill("Acteur"); await dit("thème créé", await cl('[data-a="thnew"]'), /Thème créé[\s\S]*\d+ carte/); await dit("thème supprimé", await cl('[data-a="thdel"]'), /supprimé/);
  await p.locator("#wcx .nblur").fill("commune"); await dit("image floutée, mot ajouté", await cl('[data-a="bluradd"]'), /commune ajouté aux images floutées\n\d+ cartes? · \+/); await p.locator("#wcx .nblur").fill("Commune"); await dit("image floutée, mot déjà là", await cl('[data-a="bluradd"]'), /déjà/); await dit("image floutée, mot retiré", await cl('[data-a="blurdel"]'), /retiré[\s\S]*−/);
  await dit("finition créée", await cl('[data-a="finnew"]'), /Finition créée/); await dit("finition supprimée", await cl('[data-a="findel"]'), /supprimée/);
  await fin(p, "messages des réglages");
  const q = await ouvrir("/", { open: true, rsec: {} }), TQ = () => q.locator("#wcx .toast").innerText(); q.removeAllListeners("dialog"); q.on("dialog", d => d.accept(d.type() === "prompt" ? rep : undefined)); const cq = async s => { await q.evaluate(() => { document.querySelector("#wcx .toast").innerHTML = ""; }); await q.locator("#wcx " + s).first().evaluate(e => e.click()); await q.waitForTimeout(400); return TQ(); };
  await q.waitForTimeout(700); await cq('[data-a="sheet"]'); await cq('[data-k="sort"][data-v="name"]'); await dit("affichage de Toutes enregistré", await cq('[data-a="vsave"]'), /Affichage de Toutes enregistré/); await dit("vue créée", await cq('[data-a="saveview"]'), /Vue Ma vue test créée\n\d+ carte/); if (!await q.locator('#wcx [data-a="vsave"]').count()) await cq('[data-a="sheet"]');
  await cq('[data-k="rar"][data-v="C"]'); await dit("vue enregistrée", await cq('[data-a="vsave"]'), /Vue Ma vue test enregistrée\n\d+ carte/); rep = "Autre nom"; await dit("vue renommée", await cq('[data-a="renview"]'), /Vue renommée : Autre nom/); await dit("vue supprimée", await cq('[data-a="delview"]'), /Autre nom supprimée/); await fin(q, "messages des vues");
}
await browser.close(); console.log(ko ? ko + " ÉCHEC(S)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
