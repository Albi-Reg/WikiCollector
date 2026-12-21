// Reconstruit wikicollector.user.js (le fichier que l'app Userscripts télécharge) à partir de src/.
// Usage : node build.mjs          → écrit wikicollector.user.js
//         node build.mjs --check  → vérifie seulement que le fichier du dépôt est à jour (code de sortie 1 sinon)
// Les morceaux sont recollés tels quels, dans l'ordre de leur nom, dans la même fonction englobante
// (ouverte dans 00-entete.js, fermée dans 15-montage.js) : aucune transformation du code.
// Les styles (src/styles.css) sont placés dans la constante CSS, juste avant le montage.
import fs from "node:fs";
import path from "node:path";

const dir = path.dirname(new URL(import.meta.url).pathname);
const src = path.join(dir, "src"), out = path.join(dir, "wikicollector.user.js");
const js = fs.readdirSync(src).filter(f => /^\d\d-.+\.js$/.test(f)).sort();
const css = fs.readFileSync(path.join(src, "styles.css"), "utf8");
if (css.includes("`") || css.includes("${")) throw new Error("styles.css ne doit contenir ni ` ni ${ (le CSS est placé dans une chaîne JS)");

let txt = "";
for (const f of js) {
  if (f.startsWith("15-")) txt += "  /* ---------- styles (src/styles.css) ---------- */\n  const CSS = `\n" + css + "  `;\n";
  txt += fs.readFileSync(path.join(src, f), "utf8");
}

if (process.argv.includes("--check")) {
  const cur = fs.readFileSync(out, "utf8");
  if (cur !== txt) { console.error("wikicollector.user.js n'est pas à jour : lance node build.mjs"); process.exit(1); }
  console.log("wikicollector.user.js est à jour");
} else {
  fs.writeFileSync(out, txt);
  console.log(`wikicollector.user.js reconstruit : ${js.length} morceaux + styles.css, ${txt.split("\n").length - 1} lignes`);
}
