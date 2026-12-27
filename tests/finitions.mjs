// Finitions personnalisables : priorité, réglages, brouillons, liens, suppression, rechargement. Usage : node tests/finitions.mjs [dossier de captures]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";
import { installMaquette, NOW, TAGS } from "./maquette.mjs";
const OUT = process.argv[2] || "tests/out/finitions"; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); let ko = 0; const ok = (t, c, x = "") => { if (!c) ko++; console.log((c ? "✓ " : "✕ ") + t, x); };
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR" }); await installMaquette(ctx);
await ctx.addInitScript(() => { if (!localStorage.getItem("wcx:ui")) localStorage.setItem("wcx:ui", JSON.stringify({ view: "tous", open: false, rsec: { tags: false, themes: false, ui: false }, themes: [{ id: "tha", name: "Communes", emo: "📍", color: "#a3e635", kw: ["commune"] }] })); });
await ctx.addInitScript(fs.readFileSync("wikicollector.user.js", "utf8"));
const p = await ctx.newPage(), err = []; p.on("pageerror", e => err.push(String(e))); p.on("dialog", d => d.accept()); await p.clock.setFixedTime(NOW);
const w = (n = 250) => p.waitForTimeout(n), clic = async (s, n = 0) => { await p.locator("#wcx " + s).nth(n).evaluate(e => e.click()); await w(); }, shot = n => p.screenshot({ path: `${OUT}/${n}.png` });
const champ = async (s, v, ev = "change") => { await p.locator("#wcx " + s).first().evaluate((e, [v, ev]) => { e.value = v; e.dispatchEvent(new Event(ev, { bubbles: true })); }, [v, ev]); await w(); };
const design = () => p.evaluate(() => JSON.parse(localStorage.getItem("wcx:design"))), fin = async id => (await design()).fins.find(f => f.id === id);
const profil = async () => { await p.evaluate(() => { const b = document.createElement("button"); b.dataset.a = "openprof"; document.querySelector("#wcx .fabs").appendChild(b); b.click(); b.remove(); }); await p.waitForSelector("#wcx .ced"); await w(600); await p.locator("#wcx .ced").evaluate(e => e.scrollIntoView({ block: "start" })); await w(); };
const coll = async () => { await p.locator('nav a[href="/collection"]').evaluate(async e => { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); await new Promise(r => setTimeout(r, 700)); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); e.click(); }); await p.waitForSelector("#wcx .tile"); await w(500); };
const cls = titre => p.evaluate(t => { const x = [...document.querySelectorAll("#wcx .tile")].find(x => x.querySelector(".nm").textContent === t); return [...x.querySelector(".cd").classList].filter(c => c.startsWith("f-")).join(); }, titre);
const tuiles = () => p.evaluate(() => [...document.querySelectorAll("#wcx .tile .cd")].map(c => [...c.classList].find(x => x.startsWith("f-"))));
await p.goto("https://www.wiki-masters.com/"); await w(500); await coll();
ok("départ : aucune finition posée", (await tuiles()).every(x => x.startsWith("f-r-")));
await profil(); ok("7 finitions + ＋", (await p.locator("#wcx .fro").count()) === 8); await shot("1-editeur");
await clic('[data-a="dfin"][data-v="nuit"]'); ok("aperçu en Nuit étoilée", await p.locator("#wcx .dcard .cd.f-nuit").count()); ok("une seule sélection", !(await p.locator("#wcx .dside .chip.on").count()));
await clic('[data-a="dtab"][data-v="txt"]'); await shot("2-texte");
await champ('[data-dp="Z.nsz"]', "2", "input"); await champ('[data-dp="F.ink"]', "#ff0000", "input"); await w();
ok("brouillon : pas encore enregistré", !(await fin("nuit")).look.big && (await p.locator("#wcx .dfs .fro.on.mod").count())); ok("aperçu suit", (await p.locator("#wcx .dcard .nm").evaluate(e => getComputedStyle(e).color)) === "rgb(255, 0, 0)");
await clic('[data-a="lksave"]'); { const f = await fin("nuit"); ok("enregistré : seulement ce qui a changé", f.look.big.nsz === 2 && Object.keys(f.look.big).length === 1 && f.look.fond.ink === "#ff0000" && !f.look.mini, JSON.stringify(f.look.big)); }
await clic('[data-a="dtab"][data-v="elem"]'); await clic('[data-a="dbdg"][data-k="rbk"]'); await clic('[data-a="dbdg"][data-k="rbk"]'); await clic('[data-a="lkreset"]'); ok("↺ annule le brouillon", (await fin("nuit")).look.big.nsz === 2 && !(await p.locator("#wcx .fro.mod").count()));
await clic('[data-a="dtab"][data-v="fin"]'); await champ('[data-c="finlk"][data-k="themes"]', "tha"); await shot("3-liens");
await clic('[data-a="dfin"][data-v="poly"]'); await champ('[data-c="finlk"][data-k="tags"]', TAGS[0].id); await champ('[data-c="finlk"][data-k="themes"]', "tha"); await clic('[data-a="dclose"]'); await coll();
ok("thème : Chaville → la plus prioritaire (Polychrome avant Nuit)", (await cls("Chaville")) === "f-poly", await cls("Chaville")); ok("étiquette → Polychrome", (await cls("Cristiano Ronaldo")) === "f-poly"); await shot("4-collection");
const ouvre = async t => { await p.evaluate(t => [...document.querySelectorAll("#wcx .tile")].find(x => x.querySelector(".nm").textContent === t).click(), t); await w(400); };
await ouvre("Chaville"); ok("fiche : finition d'office allumée", (await p.locator("#wcx .strip .on").textContent()).includes("auto")); await shot("5-fiche");
await clic('[data-a="csfin"][data-v=""]'); ok("« Par défaut » refuse la finition d'office", await p.locator("#wcx .fcard .cd.f-r-PC").count()); await clic('[data-a="fichex"]'); ok("refus gardé en collection", (await cls("Chaville")) === "f-r-PC");
await ouvre("Chaville"); await clic('[data-a="csfin"][data-v="nuit"]'); ok("choix de la fiche avant l'automatique", await p.locator("#wcx .fcard .cd.f-nuit").count()); ok("taille et couleur de la finition appliquées", await p.locator("#wcx .fcard .nm").evaluate(e => getComputedStyle(e).color === "rgb(255, 0, 0)")); await clic('[data-a="csfin"][data-v="poly"]'); await clic('[data-a="fichex"]'); ok("retour à l'automatique : rien d'enregistré", await p.evaluate(() => localStorage.getItem("wcx:cardstyle") === "{}"));
await clic('[data-a="close"]'); await profil(); await clic('[data-a="drar"][data-v="L"]'); await clic('[data-a="finnew"]'); const id = (await design()).fins.at(-1).id; ok("nouvelle finition, onglet Finition", /^x/.test(id) && await p.locator("#wcx .finnom").count());
{ const f = await fin(id); ok("copie complète, sans cadre", f.look.typo && f.look.big.nsz && f.look.mini.stat && f.look.big.sts === "all" && !f.look.cadre && f.look.mini.frame === undefined); }
await champ('[data-c="finnom"]', "Atelier"); ok("renommée", (await fin(id)).nom === "Atelier"); await shot("6-nouvelle");
await clic('[data-a="findel"]'); ok("supprimée", !(await fin(id))); ok("retour aux raretés", await p.locator("#wcx .dside .chip.on").count());
await clic('[data-a="dtab"][data-v="fond"]'); await shot("7-fond"); await clic('[data-a="dfin"][data-v="nuit"]'); await clic('[data-a="lkreset"]'); { const f = await fin("nuit"); ok("↺ remet l'origine, garde le lien", !f.look.big && f.themes[0] === "tha"); }
await clic('[data-a="dclose"]'); await p.reload(); await w(800); await coll(); ok("après rechargement : liens gardés", (await cls("Chaville")) === "f-poly");
await clic('[data-a="selmode"]'); await clic(".tile", 1); await shot("8-selection");
ok("aucune erreur", !err.length, err.join(" | ")); await browser.close(); console.log(ko ? ko + " ÉCHEC(S)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
