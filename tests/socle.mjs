// Le socle (src/01-socle.js) doit rester indépendant du jeu : aucun mot du domaine, aucun appel au réseau, et il s'exécute seul.
import fs from "node:fs";
const src = fs.readFileSync(new URL("../src/01-socle.js", import.meta.url), "utf8"), code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "ok  " : "NON ") + n + (c ? "" : " : " + x)); };
const mots = code.match(/\b(card|carte|rarOf|RAR|PRICES|DB|TAGS?|theme|wiki\w*|fetch|rest|supabase)\b/gi); ok("aucun mot du jeu", !mots, mots);
const UI = { hand: "right" }, S = new Function("UI", "root", "CSS", "IC", "window", src + "; return { esc, clone, same, mir, lefty, agListe, agPlaces, agLibres, mref, mHTML, addSheet, penHTML };")(UI, null, "", { edit: "<i></i>" }, {});
const cat = { a: "A", b: "B", c: "C" };
ok("liste : inconnus et doublons retirés", S.agListe(["b", "x", "b", "a"], cat).join() === "b,a"); ok("liste absente : vide", S.agListe(undefined, cat).length === 0);
const P = S.agPlaces({ g: "a", d: "a", h: "zz" }, ["g", "d", "h"], cat); ok("places : un élément une seule fois", P.g === "a" && P.d === null && P.h === null); ok("éléments libres", S.agLibres(P, ["g", "d", "h"], cat).join() === "b,c");
ok("droitier : ordre gardé", S.mir([1, 2, 3]).join() === "1,2,3"); UI.hand = "left"; const L = [1, 2, 3]; ok("gaucher : ordre inversé, liste d'origine intacte", S.mir(L).join() === "3,2,1" && L.join() === "1,2,3");
ok("message : texte échappé, dessin gardé", S.mHTML("<b> " + S.mref("<i>x</i>")) === "&lt;b&gt; <i>x</i>");
console.log(bad ? bad + " POINT(S) À REVOIR" : "TOUT EST BON"); process.exit(bad ? 1 : 0);
