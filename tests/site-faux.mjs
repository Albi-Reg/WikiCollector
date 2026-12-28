// Fausse page du site, commune aux essais (0.55) : ouverture, carte, en-tête HTML. Structure relevée sur le vrai site, contenu inventé.
// Un changement vu sur le vrai site se corrige ICI. Restent à part : site.mjs et vues.mjs (cartes plus détaillées, faux serveur).
import { createRequire } from "node:module"; import fs from "node:fs"; import { installMaquette } from "./maquette.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"), us = fs.readFileSync(new URL("../wikicollector.user.js", import.meta.url), "utf8"), WM = "https://www.wiki-masters.com";
export const SV = '<svg width="16" height="16"></svg>';
export const tete = css => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#0b0d0c;color:#eee;font:14px system-ui}button{font:inherit;color:inherit;background:none;border:0;padding:0}h1,h2,h3,p{margin:0}h3,p{font-size:12px}${css}</style></head><body>`;
const stat = (n, v) => `<div><svg class="lucide-${n}" width="9" height="9"></svg><span>${v}</span></div>`;
/* o : img (attributs de l'image, « sans » = pas d'image), fav (bouton favori), txt (texte à la place de la catégorie), own (« Possédée »), big */
export const carte = (e, o = {}) => `<div class="glow-${e.snapshot_rarity.toLowerCase()} sc${o.big ? " big" : ""}">${o.img === "sans" ? "" : `<img ${o.img || ""} alt="${e.card.wikipedia_title}" src="${e.card.image_url || "https://img.test/c5.svg"}">`}<div class="rr">${e.snapshot_rarity}</div>${o.fav ? `<div class="fv"><button aria-label="${e.starred ? "Retirer des favoris (déverrouille la carte)" : "Ajouter aux favoris (verrouille la carte)"}">${SV}</button></div>` : ""}<div class="tx"><h3>${e.card.wikipedia_title}</h3><p>${o.txt || e.card.category}</p>${o.own ? '<span title="Dans ta collection">Possédée</span>' : ""}${stat("swords", e.card.atk)}${stat("shield", e.card.def)}</div></div>`;
export async function banc(OUT) {
  if (OUT) fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(); let bad = 0;
  const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "ok  " : "NON ") + n + (x != null && x !== "" && !c ? " : " + x : "")); };
  /* o : ui, w, h, url (si path est un motif), prep (routes en plus), relance (recharge une fois la collection lue) */
  const ouvre = async (path, html, o = {}) => {
    const w = o.w || 390, c = await b.newContext({ viewport: { width: w, height: o.h || 844 }, deviceScaleFactor: 2, isMobile: w < 500, hasTouch: true, locale: "fr-FR" }); await installMaquette(c); if (o.prep) await o.prep(c);
    await c.route(WM + path, r => r.fulfill({ contentType: "text/html", body: typeof html === "function" ? html(r.request().url()) : html }));
    await c.addInitScript(o => { for (const k in o) if (!localStorage.getItem("wcx:" + k)) localStorage.setItem("wcx:" + k, JSON.stringify(o[k])); }, { ui: { view: "tous", open: false, ...o.ui }, ...(o.synchro === false ? {} : { meta: { syncedAt: Date.now() } }) }); await c.addInitScript(us);
    const p = await c.newPage(); p.c = c; p.err = []; p.on("pageerror", e => p.err.push(e.message)); p.on("dialog", d => d.dismiss()); await p.goto(WM + (o.url || path)); await p.evaluate(() => fetch("/api/my-collection?page=0")); await p.waitForTimeout(1500); if (o.relance) { await p.reload(); await p.waitForTimeout(1500); } return p;
  };
  return { ok, ouvre, shot: (p, x, f) => OUT ? p.screenshot({ path: `${OUT}/${x}.png`, fullPage: !!f }) : 0, bilan: async () => { console.log(bad ? bad + " POINT(S) À REVOIR" : "TOUT EST BON"); await b.close(); process.exit(bad ? 1 : 0); } };
}
