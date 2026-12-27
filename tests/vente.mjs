// Cartes en vente, vendues, invendues, et file de prix (src/06-vente.js). Usage : node tests/vente.mjs [dossier de captures]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";
import { installMaquette, NOW, COLLECTION, ME } from "./maquette.mjs";
const OUT = process.argv[2] || "tests/out/vente"; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); let ko = 0; const ok = (t, c, x = "") => { if (!c) ko++; console.log((c ? "✓ " : "✕ ") + t, x); };
const J = (r, b, s = 200) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
async function ouvrir(ls = {}, cap = 1000) {
  const S = { ids: new Set(COLLECTION.map(e => e.id)), hid: new Set(), casse: false, refus: new Set(), n: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris" }); await installMaquette(ctx);
  await ctx.route(/\/api\/my-collection/, r => J(r, { collection: new URL(r.request().url()).searchParams.get("page") === "0" ? COLLECTION.filter(e => S.ids.has(e.id) && !S.hid.has(e.id)) : [] }));
  await ctx.route(/user_cards\?select=id&/, r => { S.n++; if (S.casse) return J(r, {}, 500); const o = +/offset=(\d+)/.exec(r.request().url())[1]; return J(r, [...S.ids].slice(o, o + cap).map(id => ({ id }))); });
  await ctx.route(/user_cards\?id=eq/, r => { const id = /id=eq\.([\w-]+)/.exec(r.request().url())[1]; return S.refus.has(id) ? J(r, {}, 403) : r.fulfill({ status: 204, body: "" }); });
  await ctx.route(/price-history/, r => J(r, { by_rarity: Object.fromEntries(["C", "PC", "R", "SR", "UR", "L"].map(k => [k, { weekly: [{ avg: 9, count: 2 }] }])) }));
  await ctx.route(/\/api\/marketplace(\?|$)/, r => J(r, { auction_id: "x" }, 201));
  await ctx.addInitScript(o => { for (const [k, v] of Object.entries(o)) if (!localStorage.getItem("wcx:" + k)) localStorage.setItem("wcx:" + k, JSON.stringify(v)); }, ls);
  await ctx.addInitScript(fs.readFileSync("wikicollector.user.js", "utf8"));
  const p = await ctx.newPage(); p.S = S; p.err = []; p.on("pageerror", e => p.err.push(String(e))); p.on("dialog", d => d.accept()); await p.clock.setFixedTime(NOW);
  await p.goto("https://www.wiki-masters.com/"); await p.waitForTimeout(500); await coll(p); await p.waitForTimeout(1200); return p;
}
const coll = async p => { await p.locator('nav a[href="/collection"]').evaluate(async e => { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); await new Promise(r => setTimeout(r, 700)); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); e.click(); }); await p.waitForSelector("#wcx .tile"); await p.waitForTimeout(400); };
const clic = async (p, s, t = 300) => { await p.locator("#wcx " + s).first().evaluate(e => e.click()); await p.waitForTimeout(t); };
const synchro = async (p, full) => { await p.evaluate(f => { const b = document.createElement("button"); b.dataset.a = f ? "fullsync" : "sync"; document.querySelector("#wcx .toast").after(b); b.click(); b.remove(); }, full); await p.waitForTimeout(1600); return p.locator("#wcx .toast").innerText(); };
const la = (p, id) => p.locator(`#wcx .body .tile[data-id="${id}"]`).count(), total = async p => +(await p.locator("#wcx .tt small").textContent()).split("/")[1].replace(/\D.*$/, "").trim() || +(/\/ (\d+)/.exec(await p.locator("#wcx .tt small").textContent())[1]);
const pastille = async p => (await p.locator('#wcx [data-a="sales"]').count()) ? (await p.locator('#wcx [data-a="sales"]').textContent()).trim() : "";
const vendre = async (p, id, min) => { await p.evaluate(([id, m]) => fetch("/api/marketplace", { method: "POST", body: JSON.stringify({ card_id: id, base_amount: 5, duration_minutes: m }) }), [id, min]); await p.waitForTimeout(300); };
const heure = (p, min) => p.clock.setFixedTime(NOW + min * 6e4);
const [A, B, C] = [1, 2, 3].map(i => COLLECTION[i].id), DBL = COLLECTION[0].id;
{
  const p = await ouvrir(); ok("départ : pas de pastille", !(await pastille(p)) && (await total(p)) === 40);
  await vendre(p, A, 180); await vendre(p, B, 720); p.S.hid.add(A); p.S.hid.add(B);
  ok("mise en vente : hors de la collection, pastille", !(await la(p, A)) && (await total(p)) === 38 && (await pastille(p)).includes("2"), await pastille(p));
  await clic(p, '[data-a="sales"]', 500); ok("fenêtre : heure de fin", (await p.locator("#wcx .slt span").allTextContents()).join() === "Fin à 16:00,Fin le 22 déc. à 01:00", (await p.locator("#wcx .slt span").allTextContents()).join()); await p.screenshot({ path: OUT + "/1-fenetre.png" }); await clic(p, '[data-a="salesx"]');
  await synchro(p); ok("synchro pendant l'enchère : toujours à part (même si user_cards la liste)", !(await la(p, A)) && (await pastille(p)).includes("2"));
  await synchro(p, true); ok("synchro complète pendant l'enchère : idem", !(await la(p, A)) && (await pastille(p)).includes("2"));
  p.S.ids.delete(A); await heure(p, 200); let t = await synchro(p); ok("vendue : disparaît à la synchro rapide", !(await la(p, A)) && (await pastille(p)).endsWith("1") && t.includes("1 vendue"), t.replace("\n", " / "));
  p.S.hid.delete(B); await heure(p, 760); t = await synchro(p); ok("invendue : revient avec ses étiquettes", (await la(p, B)) && !(await pastille(p)), t.replace("\n", " / "));
  p.S.ids.delete(C); t = await synchro(p); ok("vente faite ailleurs : partie à la synchro rapide", !(await la(p, C)) && t.includes("1 partie"), t.replace("\n", " / "));
  p.S.ids.add(C); p.S.hid.add(C); t = await synchro(p); ok("revenue plus tard : de retour", (await la(p, C)) && t.includes("1 de retour")); p.S.hid.delete(C);
  await vendre(p, DBL, 180); ok("un exemplaire sur deux : la carte reste, pastille", (await la(p, DBL)) && (await pastille(p)).endsWith("1")); await clic(p, `.tile[data-id="${DBL}"]`); ok("fiche : l'indique", (await p.locator("#wcx .lkb").textContent()).includes("exemplaires est en vente")); await clic(p, '[data-a="fichex"]');
  await clic(p, '[data-a="sales"]'); await clic(p, '[data-a="saleback"]'); ok("Retirer : plus de pastille, fenêtre fermée", !(await pastille(p)) && !(await p.locator("#wcx .sls").count()));
  p.S.refus.add(B); await clic(p, `.tile[data-id="${B}"]`); await clic(p, '[data-a="star"]', 500); ok("refus 403 : rangée à part, fiche fermée proprement", !(await p.locator("#wcx .fiche").count()) && !(await la(p, B)) && (await pastille(p)).endsWith("1")); await clic(p, '[data-a="sales"]'); await clic(p, '[data-a="saleback"]'); ok("Remettre", await la(p, B));
  p.S.casse = true; p.S.ids.delete(A); t = await synchro(p); ok("vérification impossible : message clair", t.includes("pas vérifiées"), t.replace("\n", " / ")); ok("rien n'est retiré", await la(p, B)); await p.screenshot({ path: OUT + "/2-message.png" });
  ok("aucune erreur", !p.err.length, p.err.join()); await p.context().close();
}
{ const p = await ouvrir({}, 15); p.S.ids.delete(A); await synchro(p); ok("serveur à 15 par page : départ vu quand même", !(await la(p, A)) && (await total(p)) === 39); await p.context().close(); }
{ // anciens cadenas : un vieux (vendu), un récent
  const p = await ouvrir({ locked: { [A]: NOW - 3 * 864e5, [B]: NOW - 36e5 } }); p.S.ids.delete(A); await synchro(p); // 1re visite : la collection n'était pas encore chargée
  ok("anciens cadenas effacés, carte vendue partie", !(await la(p, A)) && await p.evaluate(() => !localStorage.getItem("wcx:locked"))); await p.context().close();
}
{ // même chose avec une collection déjà gardée sur l'appareil, puis file de prix
  const p = await ouvrir({ pq: [A, B, C, COLLECTION[4].id] }); await p.evaluate(([a, b, n]) => localStorage.setItem("wcx:locked", JSON.stringify({ [a]: n - 3 * 864e5, [b]: n - 36e5 })), [A, B, NOW]); p.S.ids.delete(A); p.S.hid.add(B); await p.reload(); await p.waitForTimeout(3500);
  ok("mise à jour depuis la 0.37 : tri fait tout seul", !(await la(p, A)) && !(await la(p, B)) && (await pastille(p)).endsWith("1"), await pastille(p));
  ok("file de prix : parties retirées, compteur juste", (await p.locator("#wcx .qchip").first().textContent()).endsWith("2")); await clic(p, '[data-a="qopen"]'); const a = await p.locator("#wcx .fiche .nm").first().textContent(); await clic(p, '.fiche [data-a="price"]', 2200); ok("₩ : carte suivante", await p.locator("#wcx .fiche .qbar").count() && (await p.locator("#wcx .fiche .nm").first().textContent()) !== a);
  await clic(p, '.fiche [data-a="price"]', 2200); await clic(p, '[data-a="fichex"]'); ok("file terminée", !(await p.locator("#wcx .qchip", { hasText: "File" }).count())); ok("aucune erreur", !p.err.length, p.err.join()); await p.context().close();
}
await browser.close(); console.log(ko ? ko + " ÉCHEC(S)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
