// ==UserScript==
// @name         WikiUI — surcouche WikiMasters
// @namespace    https://albi-reg.github.io/WikiCollector/
// @version      0.58.2
// @description  Collection personnalisable, vues enregistrables, fiche carte tactile et prix moyens mémorisés pour WikiMasters. Ne joue jamais à ta place.
// @match        https://www.wiki-masters.com/*
// @match        https://wiki-masters.com/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// @updateURL    https://raw.githubusercontent.com/Albi-Reg/WikiCollector/main/wikicollector.user.js
// @downloadURL  https://raw.githubusercontent.com/Albi-Reg/WikiCollector/main/wikicollector.user.js
// ==/UserScript==
// Fichier reconstruit par build.mjs à partir du dossier src/ : ne pas le modifier à la main (modifier src/, puis node build.mjs).
(function () {
  "use strict";
  if (window.__wcx) return;
  window.__wcx = true;


  /* ---------- SOCLE : la logique d'interface, sans rien qui parle de cartes ni de WikiMasters ----------
     À reprendre tel quel dans un autre projet, avec le début de styles.css (les variables --w-*).
     Il attend seulement : root (racine de l'interface), UI (réglages enregistrés), CSS (feuille de styles), IC.edit (icône crayon).
     Règle : rien ici ne doit nommer une carte, une rareté, une étiquette ni un prix (contrôlé par tests/socle.mjs). */

  /* --- texte et objets --- */
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const same = (a, b) => a === b || (!!a && !!b && typeof a === "object" && typeof b === "object" && [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => same(a[k], b[k])));
  const clone = o => JSON.parse(JSON.stringify(o));

  /* --- icônes au trait, grille de 24 --- */
  const ico = (d, w) => `<svg viewBox="0 0 24 24" width="${w || 16}" height="${w || 16}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const EYEOFF = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7c2 0 3.7.6 5.1 1.5M22 12s-3.5 7-10 7c-2 0-3.7-.6-5.1-1.5"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';

  /* --- miroir : tout s'écrit pour la main droite et se retourne au moment d'afficher --- */
  const lefty = () => UI.hand === "left";
  const mir = L => lefty() ? [...L].reverse() : L;

  /* --- agencements personnalisables : un catalogue { clé : nom }, une lecture qui vérifie, une écriture ---
     Une clé inconnue est ignorée, un doublon retiré : les réglages survivent aux mises à jour. */
  const agListe = (L, cat) => [...new Set(Array.isArray(L) ? L : [])].filter(k => cat[k]); // liste ordonnée
  function agPlaces(s, places, cat) { const vu = new Set(), o = {}; for (const k of places) { const v = s[k]; o[k] = cat[v] && !vu.has(v) ? v : null; if (o[k]) vu.add(v); } return o; } // une place = un élément ou rien
  const agLibres = (s, places, cat) => Object.keys(cat).filter(b => !places.some(k => s[k] === b)); // éléments pas encore placés

  /* --- édition sur place : boutons ronds (crayon, terminer, origine) et fenêtre « Ajouter » (w : préfixe des actions) --- */
  const FEI = {
    row: ico('<rect x="4" y="3.5" width="16" height="10.5" rx="2"/><path d="M4 19.5h16"/>', 16), col: ico('<rect x="3.5" y="4" width="10.5" height="16" rx="2"/><path d="M19.5 4v16"/>', 16),
    ok: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18), res: ico('<path d="M4 4v5.5h5.5"/><path d="M4.6 9.5A8 8 0 1 1 4 13"/>', 18)
  };
  const addSheet = (t, L, put, x) => `<div class="scrim" data-a="${x}"></div><div class="sheet float"><h4>Ajouter · ${t}</h4><div class="row">${L.map(([b, l]) => `<button class="chip" data-a="${put}" data-b="${b}">＋ ${l}</button>`).join("")}</div></div>`;
  const penHTML = (ed, w, nom) => ed ? `<button class="mt on" data-a="${w}dok" aria-label="Terminer la personnalisation" title="Terminer">${FEI.ok}</button><button class="mt" data-a="${w}reset" aria-label="Agencement d'origine" title="Agencement d'origine">${FEI.res}</button>` : `<button class="mt" data-a="${w}dit" aria-label="Personnaliser ${nom}" title="Personnaliser ${nom}">${IC.edit}</button>`;

  /* --- messages : mref() range un morceau de HTML et rend un repère ; tout le reste du texte est échappé par mHTML() --- */
  const MREF = []; let mrefN = 0;
  const mref = html => { const i = mrefN++ % 400; MREF[i] = html; return "\uE000" + i + "\uE001"; };
  const mHTML = m => esc(String(m == null ? "" : m)).replace(/\uE000(\d+)\uE001/g, (_, i) => MREF[i] || "");

  /* --- mise à jour sur place : seuls les éléments qui changent sont touchés, une zone qui défile n'est jamais recréée --- */
  function morph(a, b) {
    if (a.isEqualNode(b)) return;
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const A = [...a.childNodes], B = [...b.childNodes];
    B.forEach((n, i) => { const o = A[i]; if (!o) a.appendChild(n); else if (o.nodeName !== n.nodeName) a.replaceChild(n, o); else if (o.nodeType === 1) morph(o, n); else if (o.data !== n.data) o.data = n.data; });
    A.slice(B.length).forEach(o => o.remove());
    if (a.tagName === "SELECT") { const i = [...a.options].findIndex(o => o.hasAttribute("selected")); a.selectedIndex = Math.max(0, i); }
    else if (a.tagName === "INPUT" && a !== document.activeElement) a.value = a.getAttribute("value") || "";
  }
  /* toutes les zones qui défilent gardent leur position quand on redessine (repérées d'après la feuille de style) */
  let SCQ = null; const SCX = ["on", "sel", "ed", "f", "open", "drag", "moved", "wait", "pulse", "dis", "defil"];
  function scrollZones() { if (SCQ == null) { const sel = new Set(), re = /([^{}]+)\{[^}]*overflow(?:-[xy])?:\s*(?:auto|scroll)[^}]*\}/g; let m; while ((m = re.exec(CSS))) m[1].split(",").forEach(x => { x = x.trim(); if (x.startsWith("#wcx")) sel.add(x); }); SCQ = [...sel].join(","); } return SCQ ? root.querySelectorAll(SCQ) : []; }
  function pathOf(x) { const p = []; for (let n = x; n && n !== root; n = n.parentElement) p.unshift(n.tagName.toLowerCase() + [...n.classList].filter(c => !SCX.includes(c)).map(c => "." + CSS_.escape(c)).join("")); return "#wcx>" + p.join(">"); }
  const CSS_ = window.CSS || { escape: s => s.replace(/[^\w-]/g, "\\$&") };
  function snapScroll() { const out = []; for (const x of scrollZones()) if (x.scrollTop || x.scrollLeft) { const sel = pathOf(x); out.push([sel, [...document.querySelectorAll(sel)].indexOf(x), x.scrollLeft, x.scrollTop, !!x.closest(".lay")]); } return out; }
  function restoreScroll(list, skipLay) { for (const [sel, i, l, t, lay] of list) { if (lay && skipLay) continue; let x; try { x = document.querySelectorAll(sel)[i]; } catch (e) {} if (x && (x.scrollLeft !== l || x.scrollTop !== t)) { x.scrollLeft = l; x.scrollTop = t; } } }

  /* --- page de dessous bloquée pendant que l'interface est ouverte ; retour haptique --- */
  let locked = null;
  function lockPage(on) {
    const h = document.documentElement, b = document.body; if (!b || !!locked === on) return;
    if (on) { locked = [h.style.overflow, b.style.overflow]; h.style.overflow = "hidden"; b.style.overflow = "hidden"; }
    else { h.style.overflow = locked[0]; b.style.overflow = locked[1]; locked = null; }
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
  /* ---------- stockage local (sur cet appareil, dans ce navigateur) ---------- */
  const K = "wcx:";
  const load = (k, d) => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch (e) { console.warn("[WikiUI] stockage plein ?", e); } };

  /* la collection (plusieurs milliers de cartes) dépasse la place de localStorage : elle va dans IndexedDB */
  let DB = {}, dbReady = false;
  const idb = () => new Promise((res, rej) => { const q = indexedDB.open("wikicollector", 1); q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  async function idbGet(k) { const d = await idb(); return new Promise(res => { const t = d.transaction("kv").objectStore("kv").get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(undefined); }); }
  async function idbSet(k, v) { const d = await idb(); return new Promise(res => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); }
  const slim = e => ({ id: e.id, user_id: e.user_id, count: e.count, starred: e.starred, is_shiny: e.is_shiny, obtained_at: e.obtained_at, snapshot_rarity: e.snapshot_rarity, tags: (e.tags || []).map(t => ({ id: t.id, name: t.name, color: t.color })), card: { id: e.card.id, atk: e.card.atk, def: e.card.def, rarity: e.card.rarity, q_score: e.card.q_score, category: e.card.category, image_url: e.card.image_url, hide_image: e.card.hide_image, sens: sensRaw(e.card), pageviews: e.card.pageviews, wikipedia_url: e.card.wikipedia_url, wikipedia_title: e.card.wikipedia_title } });
  let saveT;
  let META = load("meta", { syncedAt: 0, total: null });
  let PRICES = load("prices", {});       // card id -> { RAR: {avg, n, week, at} }
  let WVC = null, WBACK = null, SAVEP = false; const WVH = []; // vues dans la Collection du site (13-vues.js)
  let VIEWS = load("views", [{ id: "tous", name: "Toutes", group: "none", sort: "recent", rar: [], tags: [], fav: false, priced: false, cols: 3, q: "", img: "all", fold: [], per: 100 }]);
  let UI = load("ui", { view: "tous", open: false });
  /* 0.51.1 : Ma collection (écran de WikiUI) ne s'ouvre plus que par un appui long sur le bouton Collection du site, et ne revient au rechargement que dans cet onglet, tant qu'on ne l'a pas fermée. Sans ce repère, un panneau ouvert pendant un rechargement la rouvrait à la place de la page. */
  try { if (sessionStorage.getItem("wcx:coll") !== "1") UI.open = false; } catch (e) { UI.open = false; }
  delete UI.colsite; delete UI.fea; // 0.55 : l'enchère suit la barre d'action de la fiche
  /* Interface développeur (appui long sur ⚙). Mettre à false au lancement officiel : tout ce qui en dépend disparaît. */
  const DEV = true;
  let PAGE = {}, SELALL = false;
  for (const v of VIEWS) { if (v.per === 0) v.per = 500; if (v.per === 25) v.per = 50; if (v.group === "category") v.group = "scat"; } // 0.9 : plus de mode infini ; 0.14 : plus de catégorie exacte
  let QUEUE = load("pq", []), qMode = false; const saveQ = () => store("pq", QUEUE);
  let CS = load("cardstyle", {}); const saveCS = () => store("cardstyle", CS);
  for (const k of Object.keys(CS)) { const o = CS[k]; if (o && o.frame) { delete o.frame; if (!Object.keys(o).length) delete CS[k]; } } // 0.7 : plus de cadre par carte // style propre à une carte (clé : id de la carte) // page affichée par vue (non mémorisée) ; nombre de cartes déjà dévoilées en mode infini

  /* ---------- police des titres (0.44) ----------
     Space Grotesk Bold, réduite aux lettres latines. Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk), licence SIL Open Font 1.1 (https://openfontlicense.org).
     WikiMasters ne la fournit pas : elle est dans le script, sans rien télécharger. Donnée au navigateur en mémoire (FontFace), donc hors des règles de sécurité du site. Nom à part (« WikiUI Titre ») : les typos des cartes n'en dépendent pas.
     Pour la refaire : fontTools subset, sans hinting, U+20-7E, U+A0-17F et ponctuation, au format woff. */
  try {
    const TITRE = "d09GRgABAAAAAEQIAA4AAAAAgHwAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAABHREVGAAAxUAAAAJAAAADIEcoXgUdQT1MAADHgAAAQ8wAAJyQ9ppUOR1NVQgAAQtQAAAEyAAACGv3zFoRPUy8yAAAtxAAAAFAAAABgEuAUZWNtYXAAAC4UAAACBQAAAq7ZiMheZ2FzcAAAMUgAAAAIAAAACAAAABBnbHlmAAABRAAAJj0AAEZwPZkmrmhlYWQAACqsAAAANgAAADYa4PQ3aGhlYQAALaAAAAAhAAAAJAheApFobXR4AAAq5AAAArwAAAYQDUQ//WxvY2EAACekAAADBQAAAwrlJtO1bWF4cAAAJ4QAAAAdAAAAIAGUALluYW1lAAAwHAAAARUAAAJGMro94HBvc3QAADE0AAAAEwAAACD/nwAyeJyVfA94U8eV78zIloywZf2XsWVhWbYkS7Js6+pKsi3JsiRL/iMbmxjz3wECjiEGjADXAeMkxgFCIGkIpYRQ2pCkYdOE0ixpU573bTdfQlk3TdNsNl82y8v2pWm3L5v2ud6ExyPx1ftm7tXVta2m+z6iK/l3z505c+bMOWfmnBuAgBIANIimgAQsBYBSUSqTxSRRUSKT8rXfv3bMfMfcMrVKiabmoufOQTVcBUTACQDahaaADhiBHQCKphQm2ujSajRqsViiMSD8wySiXB6adptNJgX/y7lhAxzctK+iTqt1V470nzhQRbttB8bstNsxtg++t+/uldLagFGiFBuDLumazfC8rVJqrmLcNovUYgMQuFKzaB2aBssByC0307TbQ+FuTbjxcrFGo9aSriiNWgwTE2fPTjx0cqIlHuvujsVbJk7Knjh66egTJw+KpcHuvvaX2lb3BJSygycB4kdUAHQLxmOyzGO+7OSTT54Mhbvb27vDmOHHT06efHy0N3Gi8y4AIAgDgKRoikhSYdSk/4Xh68zrsJz5CEbR1OgLoy+PsrTwDpoCSwS0ijB8jXkL6plP0NTo34wy/0MwZjMZ818etIk2Kky0SYagu3V/S2bora3h70PrAaVkeVDWfGjdpaNPPLI/J8+XwBJYm2iQDjPnIgpzMcd9V5p7SmFUUAqTwqgIT8KcyUnmKzTF/Bs0zkWhifAVBgBcR1NAxFKHJ7GOAAjKUrPIh6aAhpsjimMQy1RjUqjFcOnQA5PuGkfdKEx0j8hGdoTDNbS7FiZHR5nHdu5NyxHPRz7bNqWiIDSJTIrwpPK3f8PchM7Lf1CiKeZTqGVeYL6D5ZV+SoymQC7HvyY8CUNoam5qlLsrqkVToJDcVVEqPDqTiDT7xf3K+794UDn64SjW9Atoy1wUrZ97Hn+4djfwclHhtslTXz6qnPjy0cwTW+YuAETmK4mmQQEoma+larGFUyV21uDKyfPnJ/GnfeXK9ra77mL1k1xG+lqvtPaRCwCIcBDm9VNhdGnZxWYyKTKLKwzLwtvqG7eFzj9e09BQ8ziaojeFZc2b6RSAo+5qabWbcJcg3OlAJcedWcihRKOmKI1oPp8P1gUGRzGno4P6xm9zzF4NUI3ykyMswyMn5RbDANQv5jqBpoAWlAm5lmi0afWdz35teIvH77A6JpeVvnYBq8QFNOXsrc9v6lIqEWX73btFBuY2fJCySW0UntHy1CwKomlQm14ZaVVzmy0WJ2JHJVgpaq1OZ0BYbpDuGYtNdEWikbaorvVe79Hhjv2RiRa/v97fpOvYHWz+hqxhKKHXNzV5bA5LYa68rju0aYjaljAY/O5qi8Umy5W7VoZCm72YjyIAkJtYUEBxWv7JW0j/FoqOjs5NYYpgahZtQVNAwcpcQSm4NUHh9dD90BOTbS0tbZNPyE6MwuuMJ9TeHoLTTMPoCQCJfV7DtS4ieit645Vjp2Wnj72CpuaeQveSVWcAQLSV026WilBi/T6w4XBUueaTNcro4Q2frFOuQ1Nz30ObyCeKds2dAhBoefsHKJWI0lFeSqTCz2p/+YszjyofPfOLX545qTwJN8P1c3PM88x3oYiZAxDkcb4D2zCaY05z609PnlaefvJPf4a/YN6DDob+M4DEwqq5NURD2kgbNVBj1DjhOuYK/JD5PtxwCT4mH7nEJOUjWHfMqVnkgAyoxLOrw7Pr9lAUO5ESSxCx+kpRGhPWYZMMkbXFzvJv6N66od5jjtoap2RfPr02tCWpt/ZW1qpy9H4DHXnAZLXJKuNUZ5feVG0vt5ibLFs2/tQwWGGA+RbDQGOd1FBSUg4QiKVmUTexZCYybxaTxoStkYfTK7V44YoejrQqlGPjSnk84h8IBge2NHR1NjZ0dcmcej+aYr4srm5M9sh7ko27OlqlrR3kgvXDmZpFVshwfo0sSNKHTmIW2HivToZgTev+aHR/a3ygSXpA3FBf39lZX9+Yd6CgaUDmT/bIepJ+12pvcXWgPS6NdTTWltKrXVieTt4qm+b3oSPmjDYtGous8d5gcMAfjcmV42NKRdyQHgs3hOpimDsX9eud88bC9qSDDFiGV/280Wg0Rm16HCKKjAxa2/c0BYfb24b8zLdRq5t2Fdwro9f83R9yAnWUX9a0tyu/a29T896EnQo59Z7igB022d1uLLNiAOBZNIXXBx4ARRREYyrXaCiNSXF2fDxQN9Gnn5iAxwY3UIFBQ2yQGWX58yEfZIAe2ADw8lKg8VI0GWmji8bCMJWbzbnzBOIM3hvAwhjzu5irsEyvLGyJBu4NQjEnl1vyrt2NtcX+udeowC7DQ8ucjbv97RFptK0tKo20Y45jACAz6xkpgR4pTAquk9i4Mr853LC6dtxLNYTQFPN/iqrpjUHmA2jw+TpbvkqlgBsA8D6aRmZ4DwBADHvyQSqV+jTlAx8QdBuLyoT9pb2ol5Lg4A5389xzv/vjxcvYhx76yUwKvPkmRw/eyHj02Djn0WMAiNTwNvYYlILSUJzEFrKf+REbUxb46+iQQqkI1js7qsdtZnsNucAZz7LKKmOZzbLCz1yDgaoqL8X8a/o7zTO8zclIk0VGY8r8cCQtIzjTXFwjFFFaAz2QAYpF6ynbmnW1j0SjI+3stSHR0diQSMj8yW55d9LPfQ13xKSxDnIBxC74UDdk2LWkE3BJXDK2EwrVvD5iY0pFK2sR/JG4XHmksbOroaGr6wZ6zV9aza8nJgWtC9cSq6vsqlVwekkLlRbOH801pTwWxT3d2xiNK5RjzFfpviDkrU91qX+udX5fRPJwGM4CWUbyeDmx07mUKvcHa4NwxmfQD1M083v8hC01Cz+BDKhiraNXu8j5pu0X73mhevNYwT5ps91hszr07j730Jq7din259VVVJit5XrfenqPrLfL4LYu1+mW5eVKTcG69hXt/gpz2TJtkU6cKzUG3F2ruNV/Hh3Hq9+IPSo2ABRZ+dgpwJy6wNjY+LFj+k0BChYNnjs3yDCGQRzLpW6jcjjDRacCV0xzVhCK0ro1jjUtj+4PQCvzMVEuRt68rBaPXI69GZwR+uTLF47sVe49cgHOMEPwNCMHEFgBQH+AM9l88q7YIYcyNB1SOg7Ffh1ShuAMsw0+TT5y/M2OEHngDPHJXgvxyRId3psVX33l1B7lnlOvXD29R7nnzq3nn79154UXyNh8ZGx6AHRCOzZvkGqxaQzK9MJFNO533dhlOLSsVjhWbMYAxPYGvg9nWL9dSfx2rsaocUM5cwd+k5mBRWc+lg/iD+Bi3z4S+xZ/bewLo2Nnzowd+ta3DnXEV0RaOmWPPHrl6MmTR688+khyZeJa54qV7dcuAIgtF5xgYx+jwiQxqSgFRMr+I4//O+r/CPqJdbIBgBxoGlgwh26Px+v1ZHoyzVv5EolYrNEYNbba9eGItzHa2BB/MLq/tXVfxNvvD4Wc8P7ets1Nao0iVJvjamxqVMoTO3zeeyLSyMZGlVpdZ85JpuNO7EsrFsadJI6lvURKEg3fLaxdcaDlwa5Qc7yFOvExcwHO/FNlzdqG8Ddkvu2tSpkvEqyR1tpPjMqTLw7LzSua8qPbvFiaWAMG0BSQYg0y0kYabz00Jg3E+w+YZC7N/n7fPubiR8q3HjsNzzHR5GMQwB3M9zGPOH7yoCkuyl/AY7lYYiJbToHhgjUrvxGaiITD8Thtr176NPyIuaiUNfuCA4ETsoYdMekSVzxeL/WFy5Xw2L4fqMrd29rzd0+kZz2MpkEZjvKE9lZj4qbha0ImX/dIqOX+rv2PTjREI21KRSwSuDcUHu1qamsPBtvbZP4dLf971R7fvgFbMBZsVVe474nlt2xvTIa9eb7mZl+eN8ytFSUX/dJuj1dFpkCEZ/twvvo/mBPw9u0CabHFa4LflSfPMi26imI1EAF9ahb50TSoBBRoFvDupZ1ovtNIH2uI5++N5tt56Og+2FJO6XTO0uaRFStGmkuri4pc5S0Hu0Ox1mCwNRZq6WiLx9o7ZLXrg/m1TRUSZV6F35bvvaum5i5vvs1fkaeUVDTV5gfX18LLTluezUkuzBu0I89BkwtAwEr0LyNvmkofAcz3D9osDEPH/kcnGiPRVqWiJeofDIVHu8kEtAfb25qa2tplWNDxACfo2GAjJ384JBA49hYpKexDn+MdjQ7b33TwRczvS9X19dUvHiwpOXirvlpkqK4fMszZDEPEcqaksIx7jqZctMJtMtFYVbBhkuNHXsQP3xoyoPcNQ/XVX31cXY+fq0hJ4evocy56TT8m7FdsMmnYhrADKKquL9m7t4SwYTfJ5SY7YQZ6SkdLoQdzxPyp3Kl0ljN/MgxxfF1m29fxDdOmTFdcw1xX8kyrL6Z7ujVkgErSJlRi1pnp0tFSZprl35WSwiPoc6yhuZy8NNi3qrUUPPLCyy+/sHPnzp23rlyD2mtXhg49zMw+fAhAAFJS2Ms+paHxftFtNtGssHYNDe164eWXbw0dehjKHj40dOUa8+m1KwCmZlI+eJqN4iSQgnJoHmc+vCGa/GqMnIKkpOBnIjO+q8OnNuO3cvRffkJ26/wdCQAqBaUQkfvj43AXfI1pnTuPr/Pbz4UUhFrmw3FoJh2kUsADHwEzaBpJQA8ASM8i8C1inwkC8J2b6TuYFhSCHmhG3p+Br32+BvQghKkW0mdrHUDgSc2Cz8EV7LmwhrKOSC3+ltXrtVZ5PDLaZqPxBxDanWAGXMbRBJl9MvFp12VaYXEqrDRtrXIPPxl1ltVWWl2Ufe8w7h33ARlkBt0AAAm+wi6C7yS4hUWAGPQgwNKjP4ArgKXHd++wz8HPAZ4D0h6RbSEAXgWlkAg4X/VgiOP99/B9xvY5PwD8nA/3B5bi51SEmh0BnsNvVXk8VVavt+hByKSfmWuA7zJOgIgvK0LToBzbErwbIu5zkffknaeQoV9XORXVtU20p3Uiuq81vjvkiJgUSlkwzWURFdbmaWqtjlqPR6tu2Uq7N/j9nTWKvDydVplhHyBgS9lQGeHfCQAU8K9id/6cU8fnuoQNwTmvGNq58ZXyHExaaxTVtSE3YUwwaAdhoFaOGZCpCXc1VfY6wt09HgBBFFyHQ9CHddtLGzVRaL2eTLI4yhHiP+NxkVuAo5nryWQqBWTg78Fb8BCe2dQH4JcAguZUP7Kn3iHrjjZqmuGnF5NJsup8otfQNAiBLqHvTFtvE3u8kSXuV2spPuTgTggWHtyh/Md/uWvoxnHt+NRgX19DjUtZ4PM2ra+rWd3oo+XKAzJFTmnxk9+WffuHVy++8+91DQ11dT7fjZ03Hil65OdD26cOtW/fby5DZc7IcIs8Nhy2FvuZCwqF19v6+LMvPid/9uUkdCbC+eEEuQCE407UjKbAchz5UmT+vDQ7f9xWAjPJhekWijut+Y+NyajLFfJs9O/sq24M2jaPb9jw223bHP6mbWtC3YWywvZAoNc+WFvjql63bpB5d/C6q85Vh1etA9yGM2gK1ACgoimd12Lx6nReC01pJDqvVyeR6LyUxmSR6HQSi0Wi05hor0UisXi9FomjqzXX73X7qgoK2gsKqnxurz+3tSsbCF/9KwQCMJVisymiUWQGCK9suBE8CkAWPAJ+ngUXw8SqDHqARyc2ZdBTPNotoO3n0e17srUbE6BXeS72gZdZLlJ96Cia4vGd8B+IPVICINKQuEqFTwZJyKgx4UwFbZKoFCaR8lOkYj69cwfqmS0vuT5S7uXyGyRXtIW5kEoBV8qG8xfIDHJI2+3gR6RPktcgHOZwEnk/Cy6Gia3Z0DYBeopvYyX4J9IGl89BZpwLAGJ4YJZHSRss2rZGSCsGw+RZksMhVGJCtXFkMYq5fSUrdSKUDW0ToKd4tFuA9vPo9g3ZWohtWNwCHu8PWS5SfTjvxOM7YXSBLPNY7u5djEpgDBwG86WZx7X+Pj/GLkK/hG0Fa2PqcwDQedIni97/FkaxP3uX0EpZ6b1L/B4AUCZAIzJM+wYAMCpAE+cx+isAYD3RfRadeCFDe4pHuwntbwCAViI7Ft3+Gu6NAgD8s4B25VJORuATwi+L7jRkWsjwECMt4BzWSoIuJZJIgBcBNw4kJnhBZhzpvBOHSmArlht3Op7gTtUVEgv2516dRGPUHFtjfXByjfVBGIJ59p4muIL5T3tP07ujWdrqgQXMLIdvID0Xcvr3AT83GVwM2wYy6AEendiTnt8koZVztul7IBseATez4GKY2JFBD/DoxP4MeopHuwW0/XzL28GRrD1uBk9nxWM8/bMoKSrgWx/pJftOAEQV5HRgGQAqtZZSlIs1Ku7UIWOrfrxpeHjTOxdfeeUiPMvaKujbeB+8ed9GZuy5c6GnnyUWi5NagvSu4uTwE17GGVwM21owSrJPBFXPo56Pi2EiC3WmDRvOYPFttHMzQjJKhFrDUgd5lOgGix4g9oPklgitlpvVCyAbHgEfZsHFMDGYQQ/w6MTeDHqKR7sFtP18y9vBZNYeY/Pwqzy+D/wsK/1m8BSH9+FsGY/vhGGCkxwXoS/iVuW/EDyP93XF3Ehfz4KLYaI7g57i0e7utBdQE9oSro0fgsW4GLYFMugpnnoleAkI87SFWCPJKWomU6tR4f0pic/Ck+fTmdrHca4WTY1wqdrj8O232FQtd56H887qTN4ZR4TsBoUkoB9RTvpdJ/r1Bx/hstBffeb2DxrCJBUNEKhIzaIrJONQ+hez8dwvuGf/scmAj27ohhXdDzBP4i/ZyA61Wpibh10wZ3SU+QrLgGToyCzpiWQ2bFuMSiANngfZqDvqMuhVHn3In0Gv8+iK+gx6jkcHO7O129KRQX/Lc7EXPMJx0YfcZL+m5zRrFwBAhOlFIcgAF6gHUX6/OD/dyCc8BFksctgvQyo2mSXKpCA/W7175+ojrlqnSzos86wJBjqKlIae2tatNPMDFHJTdMFGFZ3w1W9YrlxibXvzA9hQ42r4nG4+ZLZXy1YmOrtKy50OI05Nmg1lFeHdkUBN0K6NlLiW11YV2spgfY3Hy6QCdZJSnKrEGpmy4QwiMuNVQizJaVZ/cWaRyMfAzcd/y4KLYUc8GxoXoNN8Gz3gx4DNTvwZ+URyYMQReK44fXbm0eoos9kisXhxTkDn1UnYDeSCgz+qcyQcHAhQUZ1yqdtS0+CotFt9dY5Ge9/a8P4V6UQMDO1PSDt2BSEsL6nuLAvZA+rCbSp9wNEYmx7deiS6uzOWE08k4jmxTo5TvCMw48wP9sSolR/tOBkXix+EiMd1BC9jdTi5GMUyeyUrdUcwGxoXoNd5dEUsg57j0cF12VpoYePSVB/Oo/Jc7ITFAi6mebyHi+FJroi0Us5ytykb2nIgg05zKG7jV7iN1Js4+0asnYm1mN/B1IDNI/LowQ8w7f8FAPwao1wmcsOvMS0+7FIIUFrBtQtbBGgHbjf1DgDQjVc/hz50CaO/BAAGsOQ4dMXzGP2fAMAqLDkOHfwp7s2d6gO/47OhZpwNxZHdcvzEvwEA7YI+W36C0Z+nfDBOUDZT2vFdPlMKZ7hMqSZLphTO/IRNlKZSABd9FBIpWdgosBDzgvNnY0T3LFwU+B7gckXkvIxkUPgoUPFkf+Xh8f7Kw//L2RGCI8wNZ0eI+Zd0Oz8WtNMDPmOOsTg3C1XzVvJ8PL1mWfQqjz60EqM0mV83j0ZTaY3ykBZs7EyOL0Zxf/8dZKPuaM+gV3n0oVUZ9DqPrliZQc/x6OBAtnY3HcyGtmxl0Z8iD6J49BtmbMWdqVnRZcgAC3AC/8Iqh79gvMViznjPT/ZDe3xvJLI3Ht9SqjRs8s8rT3CvDke2LlOWbnmPVCkEmN8vyBrT1dW0sGTB46imcdmC57Ygj8zN9DAZWzW7VrZyUR6ua+DR+AxGSa6VoE5uNp4Ai3Ex7CjNhsY51IbztTzavos9yZ9Fe9E0aGAlJkzjkrMb/jyQzfALDgTFGjVfUPViU1/dkmRetbWiqspkc1QZy4osVJWx2TYeHe0KbvEZ6koUxctsEXPtOpm92VhZbqsyGJYXFMpdRlO1TlG9vLTCmGhmuuDldQ9E7Ilae8CuXLpUtmRJoS1UV9dVna742Iem2Ay1sOJDMbljB6n2SNd6zE3j8WL6d9AXyIz9E16R0ArqBbnjYnxqR9F86ph8+Jqi4jGSQcY55BN1gXd6t+Is8tbedsNggNpE9pO3UTmRca1g1cxHM6tmITW7alj0Ko+yq4ZFr/Mou2pY9ByPsqtmYbvs+mDR3/Jc7AUXs3LBrjF8ehCFMzz1TjhOqEn+mlC7CN7B7U5Inpng7gVjFOKZMfq40bgFoyF5ZUJLc218EyzGxTCuz6DTPHUPPlVLV2Kkq5p0C2qzslZiZGqz0pUYpHjnhmhSUJ21qBQDkp5wXYp+QV1KOiBfVJ7id42v1M8rUXnQFRwywA18JU/KBz8mdb0VJAdQCaVkTOWwFz6OroNyvP5VCyJRj0dY+GaZX/f2jLe1vWFtSdnystyepR3h8EqVMVy8HOWLtDa5qapbW6KHvfVeul5eXGZQl1jrIy2HNa1FmiXF6vbyyqU6hRJvMEEZ7IWn0XWwFNeaqgTH/RaXhy+k/LB3YKAXf2wul83mcsHezWvWbtq0ds3mhJc9rScZbENqFr6CpgEFImxUze0/sHVhjcviema1Vofti4RMosjDklo4fGbznqE69yor3Xv3UqlmoKtvaMhcXW5psK/rUSq3FcBKWlEmFzVWKYplO9fK8h2ekMEoLexqLapSGKvF7b1rO7X5BoehuKw0T94TdlUst+d13A0jaElx+RLRklyxdLk+TyQGiFR4VJCKzRJibXhfYsRVwwoRe3qtUWuZ4uAmj++eJtgw1HWirMzubYB6en1Dvn89NRdFfXMvwon3fDXiGh/2UK7U5+gCugFUwIQlsvi8X1hvzrbv/Wt17v0bjra1Hd2gZr+U8k2Dg5vwZUcokQjFI/0anVar1eo0/ZH81qN3j959tJX72rT9nrF7tpNLrKu1v7Wrs0mmVhcVqcfxRS1r6gQ5oBba4HskR1cCnCTy4TIyaS8g1AovzWqKRMMyazJpaNaXmEwQ+e/2eu/2s9eO9es7OtavF62qNKs0ZTZNjV0hlyvs0Eb3BwL9NHu1EZqOjvX1H1UUqUrzpCJTg1/T8w11gQwfZBP71IumQAmO6lk7ztlygT030SaNgqJNp4eGhoaSw0n2a3j42tDw0LVr17gvaB4mVaegC8XQLmAEdQB4LV48VK/Fq2NjiPRORqKTWIh18bqIb2Sdo1qr3dsZUKktgc5AacRcGS0NdAaUGo0y0BkItJkjpUesIbM5ZLU0m82hLkLTFsiQlEYrzRH8iEWtajGHrDwx1pvy1AkUFNWCSmDDnOnodEWHjs2veGmKL6q2aFgmNSK1jhZDDHg8tzfvn3BYN967Y93oqu0Ty0vv3r1r07VwGIotlWbzvvsKD96j19c05v+8aO2aVYP524cKd28yGKx1+T9etn51b1K2A414ln1Hzhwpq8x/camTrQtC7WganytQnNwXKil7+uZuj8UObt9+cNxb4/Rt3Qq7ki8N7Bjct28wGK71eGp3DbyEa2pSDP9OSdonc3VVmXm865ln+v/2zFPKp878bf8zzzwzuWPAMwC7mfehjbky4BnYsYOtRTmBHGgrKMWVL7p0GQcrH1yNZlF4PF6dmIhHq1OIxZq5xvU0vb5xuPvuggM5ZQaDUXxA0d/9dzaTybbvPmnzYFwWH2yW3ndf4bZ4cRlVwPwh32UqbdlWeB+8l4oWQm1hlCL1A7fQLnSd5PcsUHdXBJVEpF70lBfkguLUf6Kb6B+BiFQkVoNGluZr3w34mnunE6g4wcgSfX2J9jV9iVKjsbTUaIRPLwAKAuipwFc9MUm8pycuifWsrCiVl1aQC6POCmNPK0/dEjnRdWCGu8mOyhDE/nYdfA2k7+oX3T0M3yJ31albovvI3QfZuwfZZ78g+6Bt4CSSoBq8D/IKYq4vz5wZOXPm5Nnk2bPJs5huEziO8pGL0Fnw4vPq8IL7Uc/kZM/DD5Pr8Z7Dh9P/ARHYBtqQBO0l2e8SYqF4nyXBlViCv6GnwuWqqHC5voAXf839hD+nTCYKfy4mkzfTvwEC28DbSAL/xFVE4Mo32qjZBi8y/fAiHEsmL5Mc8FYwgfJQA6aprKQrNbmaXJTHbIDPYc2ceOz8Y6Prlevn03npSrqSztVshTbmffjcBKYYfew8IH0CJEF6NpMvlBPum5UV8zm8eHEyOTmZnLxIOIjBS6TOF3PJvb8VOzV16sR65Xp4CaqZz954A0BgB39EIfgrvGK9Fi9r0di9kFcnYaMlYskke2Kj6urSUkuBTF6QrylYwf9ZKMvXFPxx4zq5RqdUyQukjexPdWGBlIzvIsqD38a5NbZOEJ5l3oLPXTyc/IJEFcfhDs6PANXX+JA3nR0OR4eTveorK/X6ykp4vKrNWdNaVdVa42yr2lShLzWZSvVEX63ICgGawvE3mP83zf1thmfRdRx3Ei20Ig8cRufwOsUzaoWtyLOVxMzWlA2WATXeF4F09d0uEgeVzdcpOL/anA0IUGl5TU25yelk1uDK89GEHsbGbyCzo6LCgT9zH/J16IwcHmNGuR42kAp2bdYadnzgm6ljvzEurGQnpdlkPOx48Xi8lMTa/tgOZD19Gq9V2A8+QlNIgs84YT/eD8F+2I1uIAk8zCFquBL2EJoHOMTF3OSytWwOsBP8K0i/wbIbTXHv2qQrztKbRK+XFm4QjRq2SENHIjkxvNw/OGE2GIzm4tqqyuC2SWOzbbLlQA+UnpbkK5eW0+1bZNt6lhuXFxXrl2qUflPYu1a+PB5kNsDvrXsg8twRScFS6dJcmTbRmriHy875BNm5CDSz+w/mJpf1zed4f53HhTm1znTWlLmJ5c/n1MhYOTxBcBWHv8Fmdpib87I1neA6m61J2QR5GXz2yub8i5ib8/BOnPkmc3YLAtEoP2exU4Po1sQErkNCZvCOyI37VdFsSZ+wEClu0CmXltvt5SbbIDI3KrXqqjKT3WFes5W0WkF2xwo2as8UfOIo8e0VqwexXxhcjSq6ouIcvdmszxFHu8hzM3BYNJr9ubc6Vw/g5wZWo5l4ICenqLy8KCcnEOc07xJndbjy5O/sf8Cn9D2wH1lPt7efxjRwFlwSaGfeqA3OTk9zMrgkGhU+fS55pE5ZdySJbk2Ew1ga6RWpJXsH/mDCZPJSErISxU+XBbRqlb1EXVxnlvTlmGlz4P18SYdYKiss2dpoqyqrUi3g1EuRGmrr/jOEV7xW2tsX8JOmSZ4nHOG5CeMqUytzE7yeehvPfpbZEZvqDTplgclqKzfZaYq52ahUi83Ly8xVlmh1HTvv5eB1kZo8r2FDJL7UCTfzI4NWVWCyVpnKHTQlUi94HvG2jOzMhBbJJLROcc4Q/Zn7RmZ7ZaVd+GHbmoWXRKcWt2UUtrU6bdRS6cZmFzWGx2UD02gar0bhfvH+9DO2tBEktLNgmvSbnXZWQGtLzaIxNI3fMeZiQs+8EFPCxYbajL5iL2YLhaKy48lDRyebmuvD0oePHz+W19wUr5986HDysfyPBzwD9x18ZH+RsqkzWDvgGfA2dwWVRfuOHxjhzpjQR2gKGBdb5PnGGf9LG+cbnIkev8GbaN5QZ2y96CqZu5qv9SaLHAvZbd7DiWdOmemRczF/wckIXQ1hAfOQ8nE8eP7rPPAHHH+NFb9rV1j/9ezgdwqGDPD6PKlcJNKu/K/I2yhwiBmZI9l4drGzPpKMm/Pklr/iyQWDzebQ2SFmHWBmaHi/hsel5jx78V/07dgkCv27D5vHBT6emEu2EguOwH72XQC8FrxsWIjL6CQ3px9+1u9/Y0C2Jr7m73+RiD/56AN8lkek5rM8Xbg6akHMYKF0p3Y81o7t4ALPZKF03xw8FSOeCQE3EKMT8FOwBPsmHOdSGolGpzHyv9AR5kNoFr/6KvM290N8+djlY5uVm4+lv/E4okCMzvPt0F7aQlO5mlwj/wsOv/qqGJqZD5m3uR/ieY1cPnaZtV9WeJSMgbXYEqOXkvyjf2Id82XtSBQP5/Rplu4WfIyMSED3ZnxiM/OlZ7QbD25iAmR/ry79RhycybwRB2cYOfu+HVQJski0Cu9h8Vt41+EMriSSEC0i+XptWI9fsBkyICdWEnzuz9zkMjZmLi74PokXfMxN8C7B2bxSp/xrIlZy5w4cFvUL79xh7+Az1y1wBudrdfNeNubODbmKUotJE8ZvAPnH8fuxNUhZEKHLLPnKG+g15jfuhtYwzGHOGAYrynNMNYolH4I07/A2n4XqBP/A6lSqD1wHanxuxmbPvV6KBIEUpRkpd+TmFPRIoUjnfNG8vLBc7vNKCiXaXjY7Bj6C/dy70xKTl1JMyApXmS9Bedd55uLiOJY88zZ4Be4iO0TBat7MLdi3eReCK+ihHlyEUwv9TQ9HC/Vp4lQKNDA38RtwfOalkz1lQiXgNvrt15+HftMe8Dsc/qYqmVwuK1AoUEm93V7vczg9MUVBgQJ/2LY+A7dFV/8/2/pscVs4m8PcFGRz8Eyc5mbiWfjPooL0ScTBu+C6uzaWi1rLyb2fwhlEpe/tisGJWNyJEs5UKl37jMRgLdsOvIPeQb28dqFL8M66dfiOH7rgN+GJ9B0/7IUu9o4VOeAYSmY0shc5YrG0X/0YHcd+Vfi+nuCdPfKuxbzX926Mc8mXG/xrfNyLfPgv8kIf3tWkbDibw2V5xLCd1IUUMzfnoZ3k/yuhTn0Oe2A/eUNuXkRJ4602fmmL3ZC+Gl6Xu1FkKS41hsKrfgDdO6j6qnh+qEG6bLlBUx2ukLV3uWSoprbCW7Z4F0XkYIAn0FW811Z97V57Z4ux0L5Ma5Qv0RQUqiTyFmOhrRj/qZYVKvOQwVFfrFPI8uTqpUWO+mVF7E9W0p/CU6IDf72HwVCZskpfZFBINYVy9RLF/D/Rp5S9qFgmy1Ool2ozP9PZtm64g2Q8hGnAdBJCLcbrm9IUhyKOqrKiogrUn9vX3LyqI2Rd/o7DHy2UFmvU2mXLJYFQs8fjkeWpFQnw/wBqVtYFAAAAeJxjYGRgYGxhCGFgZ0hkYGVgZEAGzAzMAB+NAU8AAAB4nB3BWWgUZwAA4JndOXZn579nZndm/tmdmW2MLw2pKaQeUVBpoqKVxAgeSVSIolVCihr7oJak3nclhQRRgydbAm23CQgetVCNJ8GYqqgkRguSeDy0iVqhFvp9gvA/W1goNAunhfNCryiLXBwvzhbrxfXiIfGseEd8E/k4UhPpiPwc6Y08jUai6WhJdE50X/S36F/SeGmptEnqku5JQ9JLWZaJXC6vltvk24qkeMoSpUlpVzqVm8qfKlLHqfPUZWqbeksdiQWxFbEtsQdxN14ar4q3xPPx2/Hn8TeapKW0Qq1YK9PKtflanbZWa9aOajmtW7uiDWkfEtMT2xPfJY4mcol84pJeoNfoZ/S8fkm/rvfrg/qIPgYiAIJiMAVUgCpQC9aADeAbsBMcBsdADnSBX8EN8AcYAq/AOyhDAjkshBNgGayAVbAWrobr4Va4G34PO2AnvAr74AAchqNIRAClUBYVoUnoc1SJatA2dAgdQWdRHl1E11E/GkQv0FscxRDbuAB/gsvwLFyNl+N1eBNuwQdwOz6Nb+FXhJNCUkKmkllkAakja8hG0kyektfkPVUooR5dSb+iW+gu2kqP0x9oN71Mb9L79Bl9Tf9hCiOMs0I2gZWxClbFatla1sSaWRs7yX5kPewuG2QjbMwQDd1IGVmjyJhozDS+MBYb9cYFo8foMwaMYWPUFMxqc535tXnEPGPmzYvmNfOuOWAOm2OWaAHLtgqsYmuyVW5VWrXWYeu81ZOMJYuSe5LdKZSqSW1P3bFde4a9yj5h/+SojuUUOJ86Fc5yZ59z3PnFueo8cf52P3JL3Dp3ldvgNrnfunvdC+6A+8Iddf/lKmd8Ea/njXwz38VbeQfv5Of4Ff7MEzzuFXmTvbleo9fitXpdXr/3Ph2kS9Nz0zvS+fRoZmqmMZPL9GVeZt75is/8Un+J3+C3+Pv9dv+Uf87/3e/1H/vDQTJIBtlgWjA/WBQ0BNuCg0F38Ch4HoyFUqiHdjguLAmXhV+GG8OOMBc+zOrZz/4DcM7XywAAAAABAAAAAgAA5kxreF8PPPUADwPoAAAAANucIpkAAAAA25yNcf+t/twE1gRuAAEABgACAAAAAAAAeJydlMGLE1ccxz+/7ytLCEGGRZZlWMKyLGGYllDSGLXIokMYpAiVHsSDtFLWJWxzEE/SSg6yiNRF9iTiQUorPXvwD5CitIcWF0+yB9veSk89FKFSHHlvZ5LUS6SHD7/fe/wmeTO/z++5m3zGK9CXzOs2bW3R0R3aSsm0QKZbdLRDZjUyfc6yLpGpSeZ8vEume3R0royXyfQpKzrFor5hTZvMu6s0tcWCLlLTcdrKaGlEro9oa0RbJ2jbA+KQD8itTtcaxZ/qhjx3Z8j9vtZDfe7rbJtcDVL7iVgDMq0SuYhEp8v1HF1dp2OPaOgTUp1nRVeIdZaWNukoDfmSNklsg9w2iOwpq/aUyG7SsWtgW8VfJrKAz1v0JHo+VnlYp+Veuo9rTnJlrCgjtfv0dZK+u0yfPQ5oyAn3gkwfs6Ql3gvffgbuEPOhN2/ie1XhezYL38+KHTLtFH9brXhpNXpWKx5ZrXhSxt+sxge+7z4PvW/S873XOrUQ707h+z8D1y8dqTyZxjtTefMWBK+8UxXerYpz5Zn2WA2+zcBt0go+vsmAtp5NPJ3JaIpB8VgDsHrxj9U5avXisdWLXasXv1i9+D14Xi9+tUbxY+n6YVsnt3tE9rB0fsKh4P8M3LP92bBtFv18/Icb5HaJ2M/MeG7egjBX03t+tipG5fkW6Np3rNgDlm2PpjaItEtH7/C+rpBoSCv0eERXw+KVztDRiEgviN0akTtC5L7ioIZc0JDzZfSsl/g815B3/dq+ZtkSksBDErtNYidJ9C2xB0hsjsiGxPYFB4PrN1ibvr+CH9P31SkWy+d6Pv4f9D2pXhK7PyaEM/1LbNeY916Ma3fpapd+td73gdzffVP335Fx/UWycE8PyMfvN0fED0Q8B9vmw3Ftg3T8u/f3/8N+5piP7sDEAf9tPOPaIfFr+Vz4mXicY2BkYGC+8e8OAwMrw/+1fw1YrjEwMqAAxhYAo+sG9QAAAHicY2BhMmPaw8DKwMDUxRTBwMDgDaEZ4xiMGDUZkMACBgZ+BgYGJhjfzRssqKCwhvnGvzsMDCx1jCoMDAyTQXKMH5j2MDAwKDAwAwAKUwxheJxVymdQzgEAx/Hv7ynZq0Kp+FvZlc4hFyqUcefsFQ1RVFZESmXvvSXJzMjesrL33vORvfcej7teuPN5833zBUyAFWCPFcqttSkFMDCwBtzxwoeuhBBPkpJNTmXSDHvD0XAxXI1MiyX39KA+vgQSSgLpJocyaYad4WA4/ztswJINlixy5aSaA8y1zZ5mN3MGwgC8AX+gFe1NtvxPdKClHFRaZQmmBU1oSogq0IYutMaftrRTZbmqCp0Iwofm+Koa3eWGHwE0VnVF0VEucpKjnGkme3mopGwVpBqKUynVUk1VVV3Vk7siVYJu8lQd2SlYhsqpPJ0JpQdh9KQXvYkkikEMJpahjGQUoxnLAGYyi9nMYS7zVJEUVrCSVaxmI9v5wS52s4cs9nKAbA5xitOc4Rw3uMkt7nCcZ7zgJa94zRtV4gN/sAiZlF9FVZBw9hHBfvpwkGgO05cj9OcY/TjKQE4Qw0niOM8wLhDPJRK4yBDOMpzLJHKFJK7KS4Ekc40RXGcMtxnHXSZynwncY7zC2KniTMIsb4XzgMnkqIEimMJDpvGYqTxiOk/UUNHM4CnP2aFizOctC3nPAt6xiI+k8kmNFMNiPpPGF5bwlaV8J51v8lUiy/jFcn6TIbFGVqyVNeuUh0zZsF552aB8bFIBNrNFhdimImxVYX7KR7HyU9JfQJ6e7wAAAHicndDBSiNREIXhL+jGhT7DxZUOY1pduHAngjIQUFHct7FNWtvuJt1RfD+fZZ5jSBkHgzsXBXWpOuf8t7DmlzWD9Q28s+w3B9vel/2Wo8FfpxqtNzOlialecmg/KrkxVUiutXLj6M/NNHqFzpPkMt6PCuNQn5jrTTVmOslOuPZanWOZzEQZG3N3hsYazzIPqtCUcrUneegXObVM959gz2SFYDcoy8g606iD4lrjQe81fBbcHxuVMlxqncK9ZK52rzCTgurjv3+MJBfa2P3qPFpx+C25DXWnjJ3kwDAqfSFbzf2kyb3IlSq5O1VMXpfXWUwXuSeuou8dS99u2RnHzVq9zjAoKsO45ETmwpnRz1T/AEN2YqkAAAB4nGNgZgCD/3MYjBiwAAAqgwHRAAABAAH//wAPeJwtzjtqQmEAROFvfkQiiAiCXKwkgoUYEB+pLS0t1GhtZ+UCLLOOrCWC68hagherc4o5MII2rii6iqZ40xU9fVGpxMBQvBuJsYn4MBNzc7G0EhcXcXeXLLJUsstJyTlnyS03RV/L2sba1NRn7VvRehbZZZ9DvnLMqV5XzzfloejU9icaku8Xf178/QebzhFkeJytmg10VdWVx3/7JSQvL+G9AAEeAS7fEBFFILXyIQJKZkJtxS7ko3RmDRhBkfrVOuNMJWXo2Kqt7ZTaarW1Fq21LUWkGWottUhTq9RSSy0gVYzxrSx8faXp7eM2xuB/1j15CQkJENfynpX3bs49d5999v6dffZ952JAjPFMJ3JZ1eVLiK9f9akbiJMPIBFet+uvueUGouGZ+8snQpQIscROzPa5to2RXbE5eR8t8RPxvI/HGxPxRDx+NB7E28KzEj9vTYmfKEt4iYr+5N3UP9Z/RP/p/bfFXw5L3ucSdyY2JTYl7kzcGf6f2Jy4P+/RvMb43rxMrvh5fuKxvJaCRYVPFb17ssSmx6Kx6YnHwhKbc0r5SNhvWEINupd4Y1gS8djGks0lj5c8HT8abwtLyUvt19vv61oS8USZ07+9VITj6KWE4xrhxhaWOaEN+m87tbSPuqMk1vff1b3G1d7ZbpP4he2l/SyxPn65u5KzVI+7Noe2ay/xpfGH43udpE3xxk5flLVrn/ios/imxPqc5cP7HiPCJIw8oB9J8ijHYyijGcMIxjEBjwrOZQznMZUJTGM6FVzIhUxmDnM4l7nMYwoLuIypVFHFdKq5khksYQlzWMFKLmYV65jHTWxkEZvYxEru4A4+zuf5PP/C3eznXzlAA9/jTVLsoIlW6mijjRcsalH2WsJK+Y3NsBn81mbaTPbZbFvA72yJLeWgLbcVHLbVtppXrcZqeM3W23qO2C12C6/brXYrDXab3cYbTCCiLGXAYDUyVFmSaqVcAQvUxGI1cqUaWaJGVqiJj6mJlWpilbKsVparlaVGWa5RljXKslZZrlWW65RlnbI8BHwbeBj4DrBFjTyiRraplScUsF0BTyqweWDz1WgL1Gi3qYkIC9VGFRChSo1sxHN1rVSpjn6YslSpnmrK2Eg592g/hYxXiglKMUkppiqgSq+6Fm8qRYIxOspU1fKOamlTLSdUazNUa5WqtSWqtatUa0tVa8tUa8tVaytUaxtUa7WqdX0fpUoZjIUKMCZQwb1EFJCvLFFlKdYhSpVlYM6eIxTgKcMoZRitDGMUMFYZJjCFycowRRnOV+A0vUAB03SU6WqmUgEXKuCDauQitTFLh5ijgLkKuEQBCylllQJWK+BqBdQo4BoFrFHAWgVcq4DrFLBOAdcry3pl+YSy3KAsNyrL7cqyQVlqleVuHeIeBWxWlq8qy73K8jVl+bqy3Kcs9yvLN5TlAWV5sBd/PqWAnyrgaQX8TAG7FPBzBTyjgF8oYLcCnlXAHmX4pTLUK8OvlOE5Zfi1MjyvDC8ow15l+I0yvKgMv1WGfcrwO2V4SRl+rwz7leEPyvCyMvxRGQ4yhMMs5k8s5lUW8xqLeZ3FNLCYtDL8WRkyyvAXZTimDH9VhmZl+Jsy+Mrwd2UIFPAPBbQo4G0FvKOANgWcUMC7CpACQ4GZAososDwFlq/A+imwAgVWqMCiarYiBRZTYMUKbIACm6HAKhXYTGVttg45tpcosKsU2FIFtkyBLVdgKxTYSmXsVgW2QYHVKmAlEaBYxxhMGUMpY4R8PPmMks9o+YyVz3g8F4cmy2eKfEfRKmA1cDVQA1wDrAHWAtcC1wHrgI2M524dYwtlPEIZT8nnp/J5Wj4/k88u+fxcPs/I5xfy2S2fZ+WzRz6/lE+9fH4ln+fk82v5PC+fF+SzVz6/kc+L8vmtfPbJ53fyeUk+v5fPfvn8QT4vy+eP8jnIHA7h8Qoeh6nhT9TwKjW8Rg1H8HidGhqoIaUMafn8WT4Z+fxFPsfk81f5NMvnb/Lx5fN3+RzHO9WrNlvHbD5ltoAyWynfVuNZDV5odb5CvtJElaZYAaVKM1BpytTCYG1niJoZqnqSaqJcdYxQazdPjFG988YEFnXzxFTVc4HSTFOG6WqhUmmuV5r1SvMJpblBaW5UmtuVZoPS1CrN3W4Opvmq0tyrNF9Tmq8rzX1Kc7/SfENpHlCaB5XmIbXwbbXwsFr4jlrYou08ou08qma+q2YeUzPfUzOPq5nvq5kfqJkfqpmtauZHamabmnhCdWxXHU+qjqfUyk/VytNq5WdqZZda+blaeUat/EKt7FYrz6r1fScgpaDPnu05V+tpUz0nVM+7SiOlDaXNlLaI0pantOUrbf2UtgKlrVBpi6rFipS2mNJWrLQNUNpmqN4qVW8zlbbZ4TqkFpuv7bZA222J6u0q1dtS1dsy1dty1dsK1TuK2udsvdWqnohbne7RPmKYGhkPTKCMe+RzCHgFOAIcB1sNVuNWtbBl2CLfrWXhmlINLNMBSlxNu5SPd7tyOmn/Qx4e+STph0cBHoV4RElShEcMjxI8+uMRxyOBRylJBuAxkCSD8BhMBUNcnlNOkoGUE2M4+YwExhBjHDCeGBOIMRGYBEwlRjXjWYTHh/C4HI8P4/ERPK7A43qSrCfJJ0hyA0luJMlNeNyMxy14fBKPT+FxKx7/jsd/4HEbHv+Jx3/h8Wk8bifJBpLUkuQzeM7SX8Dji3h8CY8v4/G/eHwFj80k+SpJ7iXJ10jydZLcR5L7SfINkjxAkgdJ8k08voXHFip4hAoexeO7eDyGx/fweByP7+PxAzx+iMdWPH6ExzYG8gQxthPjSWLsIJ8fk08d+fwfHjvxOAAcpJJDxHiFGEeI0Qi8CbzlvBbjHWK0EeMEMUuAzSBmlcRsJkmbg2cX49lcPLsEz+ZTYQuosCXE7CpitpSYLSNmy4nZCmK2mpjVELM1YGvBNhCzWmL047OOC7gD+BxwF5DPfwObgM9TwZ0uwz3ZrqKzXdTRWa6tLFQL1TrME9rKdm3lSW21mzWWPBa6DCzNRpIuR2t2vglpDnO0JjYykHuUcrla4LK2jcS4R8/ZLDW4ORNeP8QIImpgsPYwVBmSamOYnqNc+xiu/axSA6vVwNVqoEYNXKMG1qiBtWrgWjVwnRpYpwa2aA+PaA/b1MYT2sd27eNJ7WOH9vNj7adO+22+9tgC7XG6H6NaGZbpKB4jKWAcBYynnAmUM5ECJlHAfMq4lDIWMoRq5rCICj5EBZdTwYep4CNUcAUVHKCAg8ziEOW8QjlHKKeRAt6kgLco4DjllqDAVlNuNZTbGgpsLQX0YyGLqaaGZSzm35hjQ1nsbJmhWgEDGePy2BTT1OQyw3eUok0pTijlMo8ZSlmlUrZEKbtKKVuqlC1TypYrZSuUsg1KWa1SxJhPBZdSwULmUs30087ZMM9tpkotzkoZquRTLR9jI2XkUaVfU03c+dpc1p3vWMlx4tiwzmy9jY2hf1kITmZ7fKzS9lzeXuEIeEVZDrOAFu2mVUetv54JvdEll++ax4dWu4wqHaaaf2YZF9pQKjCqc30GVCuNUaUjbgwhe4Gzp2Hhk8WA0eGz+oAjZTuoZDI9DjW7T79LzdHcd4veVWvPO3JXAzX0Utuq9ClVJUrlrnV8H1P29HLD/rtqE/bUo8nEHvf4Pdr0qvMpI321XS+1dek715vePYuslj50WNkXrXqV3tp13Gqiix30FGi3Qn7C/5zuOnZGafvfFz3Le5XdxQ7ttu1m4TPq1dnqLLbuPMb2sd17Ofoms+DUio5RKntKfba3cx16Lyp18NjucWV69npWCW+fSW6XmnT377PK9XuZjTgrdjB0r/tc3CdxH+si+XGlVAfa6viu0z5Xu1vbw+eKXJuHQPdrh/Zo8xl03KUX+zYavtjHdl2l54juo9+3n1FWU+67I+Km2+c0sdz/QXdLasdpRVXoQK5NL1G5x+GdbhRn0DXboelJHvVS1x71JeedV/UwnXHhzPL1dN/iaJ/pzPV2atRRbY+msa6z6owye+iXG1m6W48P5b7rnBfD6N3cJX6/3O3+V8N44D5buq+EORu3ung4/mTr93Joi1JuBv0gZEm7VB/K1S7VKcuCLlo+rp3a1e6rU45krtV27cmdHdYxHQEd0eHws1vrEbk2ezvX091n1K+pT6M4klutu9B8ppyhe5TsnapO5jtj6FkkZkMpfVmbTsrpmMmnadehQWt41kWPZ+iyRnTEttw8chJ1OMdGoCN6satOTsdnnMzWk7JPifWzcm1PEnn4jHr2JbfpeVe3ud5t1ep1zejF+gNPt6qets9mN9cae++nZ67XB4kdPjrcPob2cXSJeSfHNfFkXqXnTyvwsr71e1a9gnaftufr79fRt/zsLDJyNOYy0eYu2fR75KhjDQvjVrtEN+K2zkzobHnsmaV3o+PsfJ5WzmlzOR0487x6b0fHCtq7jzo46LBxZ9Ro68znY13m+673T6/TaBuc/bzH8bHeq3PeDolvVAtlSp3iO1+N3fItN//VpBa1UJGry3nibJGkg4POLOYUZrs937zHtbjvh2N8X59aNuuoi/kdzwjt0d4Pc4nOsR/KrQt9nH9qlB/aSY3hDFNLzv7NoUWZl2vTvra3ym9frU4j6WjnU35HZhRob9e1yMkenWO7Ue+2zyY9dKZIpAal2yNBbo1rOSWjCqXN63HXzj4MPcIoIowBxnEuo90u9zlMYwZT+AAXMpWLmMc0FrCAWSziSma7ne1L3c72ZaxiI//EZ/kca7mLOq5nJ/u5jwOkqKOJt/klbZzgoNvHfsVKrJTDNsMqed3tY7/h9rEbbYmtIO12sJvdDvbfbI2txXf72Fm3j33c7WMHbh/7H7bBamkhwm1EiNCPPPIIf+nJZzj9wl8hKaCAfAopZAZRopRTRIwoxRQzjBJKOM+9wDCIOAmilFKKMYABTGcgAzEGMYiBlFFGCYMZTJIhDCHCUIYyjSRJPIYxjAsop5w4wxnOUEYwgjxGMYoixjCGyYxjXLhbzQQKmMhExjCJSRRRwTkUch7nUcr5nE8xU5nKYKYxjRjTmc4IZjCD8/kAH6DMvXUwiou4iHHMZCbjmcUsKpjNbM5xbyNM4GIuZiJzmcu5XMIlTGJe7v2EBUxhEVcwgMVcyUjnxZHOi0NYxXX0Yx3ryOd6bmQ4N3ELxif5NPncTi3lfIaNRJ2nE9zFXSS4m7sZxhf4EoP4Ml8hymYewHiQB8nnm3yLgTzEdyhhC4+Q5FF+RIRtbMPjCZ4kzg7qGMpOdhLlJ/yEYTzFbvJ4nucZywu8QBEHOEghh3iFAg7zGv05whEKeJ0G+vMGbzCGRhop4k3eZCwpUkylibcoJMtxSgl4m2JH4WBH4QgrsThlVmqlFLp3Kgqs0iopckSW22ybzTCbY3M4zy62ixlkc20uUbvELmGgzbN5lNh8W0DSltgSJttVtpQCW2bLKLLltpwCW2ErGOtoLnA0F9gaW8MYW2trKXJMFzqmSx3TxY7pIY7pwUS43jFd4JgudExHHNOFjuOII3iw4zXiSI04RuOO0TLHaL5j9BzHaLljtMIxWuoYHeYY7cdIRrrdotGYI7WIsYS/54a8xhyvxUxkEjFHapTJTMY4l3OJMoUpmGM36tjt79gt4gIuIM8RXOIIHuoInkglleQ5joc4jofzQT7IaEfzCEfzSEfzOMex5zge5Tge7zgew3zmM4FLudTtwF7BQMdx0nGcdBwPcu/ZFDiCI9zMzRQ6diOO2gGO2gGO2sFs5kEijs64o7PM0Znv6Cx3dJY6OkMin6Ufe/gjxgEOEOMgBxnriCx2RCYckcWOyIQjMkojbxJzLE6iiaNEeYu3iJHm7xhZskQ5znGKHZ39eYcTFPGuFZLnGB1qRVZMniN1iCUsQczxGrUBNoA8F0HbeY04Xgc7LuOOyzIXTYtspa3EHIXFdrVdTdSxWOwia8xRGHUURh2F/R2FgxyFRf8Px8pY0gB4nHWQPUvDYBSFn/smjSXFDqGCiEMqSSMiVlRKQRFbiwjWD0r8ApeioELQRTd1cPAX+AdcxL/k7O7uVMltCHVwOedyz33Pue9FAJcr3jGdrW5MOenf3eDhA9PYm63YJ9jd7/os7HU7Ps24t+PThsGA9G3KBtI6q0xeWXllU0iuL/v4ye15Qk1xXnFJsakOY4pDN1EsDJ0p4lFjmxde+eBbipmesiPrOh/kPUMZWzbkXtryhGDzxo+05BFH93MJsBAqCAcZox0hypVGrtiqjI9kVqTyZ4MJnTjL/WfVxUOYzH7g6MSnYviP+qxYGvmHi5FVudCrlAixNa+oWana08tMMcMcizRYoy2HWFQJ5Eg5lGPlSGIMVVnGEMgJhlBWMERyiuErvZI8YKhrVpX6L8kMMWEAAA==";
    const ff = new FontFace("WikiUI Titre", Uint8Array.from(atob(TITRE), c => c.charCodeAt(0)).buffer, { weight: "700" });
    document.fonts.add(ff); ff.load().catch(() => {});
  } catch (e) {} // sans elle, les titres restent en Inter
  /* ---------- design des cartes (réglages > design, mode développeur) ---------- */
  const HISTMIN = 20; // la courbe des prix est gardée à partir de ce prix moyen (W)
  const FINS = { standard: "Standard", relief: "Relief", negatif: "Négatif", poly: "Polychrome", verre: "Verre", letterpress: "Letterpress", nuit: "Nuit étoilée", shiny: "Shiny" };
  const SHY = "shiny"; // apparence des cartes shiny : une finition à part, posée d'office, réglée à côté des raretés, jamais proposée aux autres cartes
  const FONTS = { "Inter": "Inter,system-ui,sans-serif", "Système (San Francisco)": "-apple-system,system-ui,sans-serif", "Avenir Next": "'Avenir Next',Avenir,Inter,sans-serif", "Futura": "Futura,'Trebuchet MS',sans-serif", "Helvetica Neue": "'Helvetica Neue',Helvetica,Arial,sans-serif", "Gill Sans": "'Gill Sans','Gill Sans MT',sans-serif", "Georgia": "Georgia,serif", "Baskerville": "Baskerville,'Baskerville Old Face',Georgia,serif", "Didot": "Didot,'Bodoni 72','Bodoni MT',Georgia,serif", "Rockwell": "Rockwell,'Roboto Slab','Courier New',serif", "American Typewriter": "'American Typewriter','Courier New',monospace", "Menlo": "Menlo,ui-monospace,'SF Mono',monospace", "Courier": "'Courier New',Courier,monospace" };
  const TPRE = { "Actuel": { title: "Inter", body: "Inter", num: "Menlo", upper: false, weight: 700, track: 0 },
    "Moderne": { title: "Avenir Next", body: "Avenir Next", num: "Menlo", upper: false, weight: 800, track: -0.01 },
    "Éditorial": { title: "Didot", body: "Georgia", num: "Didot", upper: false, weight: 700, track: 0 },
    "Imprimerie": { title: "Rockwell", body: "Georgia", num: "American Typewriter", upper: false, weight: 800, track: 0 },
    "Classique": { title: "Baskerville", body: "Georgia", num: "Baskerville", upper: false, weight: 700, track: 0 },
    "Machine à écrire": { title: "American Typewriter", body: "American Typewriter", num: "Courier", upper: false, weight: 700, track: 0 },
    "Affiche": { title: "Futura", body: "Futura", num: "Futura", upper: true, weight: 800, track: 0.03 } };
  const RST = { meandres: "Méandres", metal: "Métal", degrade: "Dégradé", uni: "Uni", arc: "Arc-en-ciel" };
  const TEX = { none: "Aucune", grain: "Grain", lignes: "Lignes", hachures: "Hachures", points: "Points", toile: "Toile", rarete: "Méandres", courbes: "Courbes" }; // rarete : la teinte et la densité du cadre de la carte
  const SHI = { none: "Aucune", holo: "Holographique", reflet: "Reflet", paillettes: "Paillettes", brosse: "Métal brossé" };
  const BLEND = { overlay: "Superposition", screen: "Écran", "soft-light": "Lumière douce", "color-dodge": "Densité −", multiply: "Produit", normal: "Normal" };
  /* PRÉRÉGLAGES : des palettes à copier dans l'apparence d'une rareté (sans lien ensuite). FOND_PRE est aussi le point de départ des finitions du même nom (D.fins) */
  const FOND_PRE = {
    standard: { paper: "#FBFAF7", alpha: 1, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 },
    relief: { paper: "#F2EEE6", alpha: 1, ink: "#1B1A17", tex: "hachures", texO: 0.3, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: true, imgI: 0.6 },
    negatif: { paper: "#16171A", alpha: 1, ink: "#F4F1EA", tex: "none", texO: 0.4, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 },
    poly: { paper: "#FBFAF7", alpha: 0.55, ink: "#1B1A17", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 0.5, blend: "soft-light", anim: true, img: false, imgI: 0.5 },
    verre: { paper: "#FFFFFF", alpha: 0.08, ink: "#FFFFFF", tex: "none", texO: 0.4, texS: 1, shine: "reflet", shO: 1, blend: "screen", anim: true, img: true, imgI: 0.6, blur: 0.3, glass: true },
    letterpress: { paper: "#F2EDE2", alpha: 1, ink: "#1D2B4A", tex: "toile", texO: 0.5, texS: 1, shine: "none", shO: 0.8, blend: "multiply", anim: false, img: true, imgI: 0.5 },
    nuit: { paper: "#14121C", alpha: 1, ink: "#F3EBD2", tex: "none", texO: 0.4, texS: 1, shine: "paillettes", shO: 1, blend: "screen", anim: true, img: false, imgI: 0.5 },
    rarete: { paper: "#FBFAF7", alpha: 1, ink: "#1B1A17", tex: "rarete", texO: 0.5, texS: 1, shine: "none", shO: 0.8, blend: "overlay", anim: true, img: false, imgI: 0.5 }, // « Rareté » : préréglage de fond seulement, pas une finition
    shiny: { paper: "#14121C", alpha: 1, ink: "#F6F2FF", tex: "courbes", texC: "#E9C46A", texO: 0.85, texS: 1, shine: "holo", shO: 0.55, blend: "soft-light", anim: true, img: false, imgI: 0.5 }
  };
  /* cadres d'origine (0.57) : les couleurs de rareté de WikiMasters et les méandres (02-meandres.js), pour qu'un nouveau joueur s'y retrouve. den = densité des méandres, 0 à 5 */
  const CADRE_PRE = {
    C: { style: "meandres", dark: "#7CCB9F", mid: "#BDEBD2", light: "#DDF6E8", den: 0, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    PC: { style: "meandres", dark: "#7F9FD6", mid: "#AFC8EE", light: "#DCE8F7", den: 1, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    R: { style: "meandres", dark: "#9B7DD6", mid: "#BFA6EC", light: "#E2D6F6", den: 2, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    SR: { style: "meandres", dark: "#C2527F", mid: "#E787B0", light: "#F6CFE0", den: 3, angle: 135, anim: false, speed: 6, halo: 0, spark: false },
    UR: { style: "meandres", dark: "#C56A22", mid: "#F0A04E", light: "#FBD3A0", den: 4, angle: 135, anim: true, speed: 6, halo: 0, spark: false },
    L: { style: "meandres", dark: "#8F6421", mid: "#C99F35", light: "#F5EA8A", den: 5, angle: 135, anim: true, speed: 6, halo: 0, spark: false }
  };
  const CADRE_NOM = { C: "Vert", PC: "Bleu", R: "Violet", SR: "Rose", UR: "Orange", L: "Doré" };
  /* cadres d'origine jusqu'à la 0.56, gardés en préréglages */
  const CADRE_ANC = {
    C: { style: "degrade", dark: "#B9B4AA", mid: "#DCD8D0", light: "#EFECE6", angle: 160, anim: false, speed: 6, halo: 0, spark: false },
    PC: { style: "metal", dark: "#6E3415", mid: "#D98C5C", light: "#FFD2B0", angle: 115, anim: false, speed: 6, halo: 0, spark: false },
    R: { style: "metal", dark: "#6E757F", mid: "#B8BEC6", light: "#FFFFFF", angle: 115, anim: false, speed: 6, halo: 0, spark: false },
    SR: { style: "metal", dark: "#7A5210", mid: "#E9C46A", light: "#FFF4C8", angle: 115, anim: false, speed: 6, halo: 0, spark: false },
    UR: { style: "arc", dark: "#FF7EB6", mid: "#8CF0B4", light: "#7CC8FF", angle: 115, anim: true, speed: 6, halo: 0, spark: false },
    L: { style: "metal", dark: "#0B0B12", mid: "#2A2340", light: "#E9C46A", angle: 135, anim: true, speed: 5, halo: 0.45, spark: true }
  };
  const CADRE_ANCN = { C: "Blanc", PC: "Bronze", R: "Argent", SR: "Or", UR: "Arc-en-ciel", L: "Nuit" };
  const TXTMAX = 9; // grande carte : « Tout » = autant de résumé que la carte peut en montrer (0.54)
  const BIG0 = { nsz: 1.15, stat: 1, tag: 0.5, title: 2, desc: TXTMAX, tags: true, price: true, tstyle: "line", rarb: true, img: "auto", fit: "auto", anc: "center", dlh: 1.25 };
  const MINI0 = { nsz: 1.5, stat: 1.25, tag: 0.75, title: 2, desc: 0, tags: true, price: true, frame: 0.42, tstyle: "line", rarb: true, img: "auto", fit: "auto", anc: "center", dlh: 1.25 };
  /* APPARENCE d'une rareté : tout ce qui la dessine, au même endroit. Même structure pour les futurs styles graphiques (champs facultatifs ; fx = effets à venir).
     Ordre unique : réglage de LA carte (CS) > finition (D.fins) > apparence de sa rareté (D.look) > défaut WikiUI (defLook) */
  const defLook = r => clone({ big: BIG0, mini: MINI0, typo: Object.assign({ preset: "Actuel" }, TPRE["Actuel"]), fond: FOND_PRE.standard, cadre: CADRE_PRE[r], fx: {} });
  /* FINITIONS du joueur : { id, nom, look, tags, themes }. look = { big, mini, typo, fond }, tout est facultatif sauf fond : ce que la finition ne règle pas suit la rareté ;
     jamais de cadre (lié à la rareté ou au favori). big et mini : clé par clé ; typo et fond : en bloc. tags / themes : étiquettes et thèmes qui l'appliquent d'office.
     Les 7 d'origine gardent leur nom comme id ; l'ordre de la liste est la priorité. La 8e, SHY, est toujours en tête et n'a pas de lien. */
  const finDef = (id, pre) => ({ id, nom: FINS[id], look: { fond: clone((pre && pre[id]) || FOND_PRE[id]) }, tags: [], themes: [] });
  const finLook = l => { const o = { fond: Object.assign(clone(FOND_PRE.standard), l && l.fond) }; for (const z of ["big", "mini"]) if (l && l[z] && Object.keys(l[z]).length) o[z] = clone(l[z]); if (l && l.typo) o.typo = Object.assign(defLook("C").typo, l.typo); return o; };
  function finsOf(src, pre) { // liste vérifiée ; une finition d'origine absente est remise à la fin
    const out = [], ids = a => [...new Set((Array.isArray(a) ? a : []).map(String))];
    for (const f of Array.isArray(src) ? src : []) if (f && /^[a-z][a-z0-9]*$/.test(f.id || "") && !out.some(x => x.id === f.id)) out.push({ id: f.id, nom: String(f.nom || FINS[f.id] || "Finition").slice(0, 24), look: finLook(f.look), tags: ids(f.tags), themes: ids(f.themes) });
    for (const id of Object.keys(FINS)) if (!out.some(x => x.id === id)) out.push(finDef(id, pre));
    const s = out.findIndex(x => x.id === SHY); out.unshift(...out.splice(s, 1)); return out;
  }
  /* réglages communs à toutes les raretés (forme de la carte, seuils) + une apparence par rareté */
  const DESIGN_DEFAULT = {
    v: 5, rad: 0.9, frame: 0.42, inner: 0.55, imgRad: 0.15, ratio: "4/3",
    badges: { big: true, mini: false, q: [40, 60, 75, 90, 100], v: [2000, 5000, 15000, 50000, 200000] },
    fav: { big: "star", mini: "dia frame", c: "" }, // repère des favoris, le même pour toutes les raretés : star, dia, frame, à combiner (vide = aucun) ; c = couleur du cadre (vide = doré) ; le losange est le logo doré de WikiUI
    look: Object.fromEntries(Object.keys(CADRE_PRE).map(r => [r, defLook(r)])),
    fins: finsOf(),
    pre: {}, // préréglages de fond retouchés avant la 0.34, gardés pour les cartes qui les portent
    css: ""
  };
  /* avant la 0.34 (v ≤ 4) : tailles et typo communes, finitions partagées entre raretés → une apparence complète par rareté, sans changement à l'écran */
  function looksFromV4(d) {
    const big = clone(BIG0), mini = clone(MINI0), typo = defLook("C").typo, fin = clone(FOND_PRE), rar = {}, finDef = d.finDefault || "standard";
    if (d.big) Object.assign(big, d.big); else if (d.nsz != null) big.nsz = d.nsz;
    if (d.mini) Object.assign(mini, d.mini);
    const fk = (v, def) => v === "off" ? "" : v || def, fav = { big: fk(big.favs, "star"), mini: !mini.favs || mini.favs === "frame" ? "dia frame" : fk(mini.favs), c: d.favc || "" }; delete big.favs; delete mini.favs;
    if (d.typo) Object.assign(typo, d.typo);
    for (const r of Object.keys(CADRE_ANC)) rar[r] = Object.assign(clone(CADRE_ANC[r]), { fin: "" }, d.rar && d.rar[r]);
    for (const f of Object.keys(fin)) if (d.fin && d.fin[f]) Object.assign(fin[f], d.fin[f]);
    if (!(d.v >= 2)) { // finitions imposées à UR/L et ancien Verre remplacés par les nouveaux réglages
      if (rar.UR.fin === "poly") rar.UR.fin = "";
      if (rar.L.fin === "nuit") rar.L.fin = "";
      fin.verre = clone(FOND_PRE.verre);
    }
    if (!(d.v >= 4)) { // 0.33 : nouveau Polychrome, seulement s'il était resté au réglage d'origine
      const p = fin.poly; if (p.paper === "#FBFAF7" && p.alpha === 1 && p.ink === "#1B1A17" && p.tex === "none" && p.shine === "holo" && p.shO === 0.5 && p.blend === "overlay" && p.anim === true && !p.img) fin.poly = clone(FOND_PRE.poly);
    }
    const look = {}, pre = {};
    for (const r of Object.keys(rar)) { const { fin: f, ...cadre } = rar[r]; look[r] = clone({ big, mini, typo, fond: fin[f] || fin[finDef] || fin.standard, cadre, fx: {} }); }
    for (const f of Object.keys(fin)) if (!same(fin[f], FOND_PRE[f]) && Object.values(CS).some(o => o && o.fin === f)) pre[f] = fin[f];
    return { look, pre, fav };
  }
  function mergeDesign(d) {
    const out = clone(DESIGN_DEFAULT); if (!d || typeof d !== "object") return out;
    for (const k of ["rad", "frame", "inner", "imgRad", "ratio", "css"]) if (d[k] != null) out[k] = d[k];
    if (d.badges) Object.assign(out.badges, d.badges);
    const src = d.look ? d : looksFromV4(d);
    for (const r of Object.keys(out.look)) { const a = out.look[r], b = src.look[r]; if (!b) continue; for (const k of ["big", "mini", "typo", "fond", "cadre", "fx"]) if (b[k]) Object.assign(a[k], b[k]); }
    if (src.fav) Object.assign(out.fav, src.fav);
    for (const f of Object.keys(FOND_PRE)) if (src.pre && src.pre[f]) out.pre[f] = Object.assign(clone(FOND_PRE[f]), src.pre[f]);
    out.fins = finsOf(d.fins, out.pre);
    return out;
  }
  const D0 = load("design", null);
  let D = mergeDesign(D0);
  const saveDesign = () => store("design", D);
  if (!load("dreset09", false)) { D = mergeDesign(null); saveDesign(); store("dreset09", true); } // 0.9 : retour au design de base (demande de Gabriel)
  else if (D0 && !D0.look) { store("design_v4", D0); saveDesign(); } // 0.34 : l'ancien design reste en secours sur l'appareil
  if (!load("txt54", false)) { for (const r of Object.keys(D.look)) if (D.look[r].big.desc === 2) D.look[r].big.desc = TXTMAX; if (D0) saveDesign(); store("txt54", true); } // 0.54 : l'ancien réglage d'origine (2 lignes) devient « Tout », comme sur WikiMasters (Gabriel, 27/12)
  /* brouillons de l'éditeur : visibles seulement dans l'aperçu (Profil ouvert), jusqu'au 💾 */
  let DR = load("lookdraft", {}), edOn = false; const saveDR = () => store("lookdraft", DR);
  for (const r of Object.keys(DR)) { const l = mergeDesign({ look: { [r]: DR[r] } }).look[r]; if (l && !same(l, D.look[r])) DR[r] = l; else delete DR[r]; }
  const LK = r => (edOn && DR[r]) || D.look[r];
  /* brouillons des finitions, même principe : id → look */
  let FDR = load("findraft", {}); const saveFDR = () => store("findraft", FDR), finBy = id => D.fins.find(f => f.id === id), finsV = () => D.fins.filter(f => f.id !== SHY); // finsV : finitions au choix du joueur
  for (const id of Object.keys(FDR)) { const f = finBy(id), l = finLook(FDR[id]); if (f && !same(l, f.look)) FDR[id] = l; else delete FDR[id]; }
  const FK = id => (edOn && FDR[id]) || (finBy(id) || {}).look;
  /* apparence complète d'une rareté avec une finition par-dessus */
  function mixLook(L, F) { return F ? { big: { ...L.big, ...F.big }, mini: { ...L.mini, ...F.mini, frame: L.mini.frame }, typo: F.typo || L.typo, fond: F.fond || L.fond, cadre: L.cadre, fx: L.fx } : L; }
  /* finition appliquée d'office : le style shiny sur une shiny (Gabriel, 28/12) ; sinon une liée à une étiquette de la carte, sinon une liée à un de ses thèmes ; la première de la liste gagne */
  function finAuto(e) {
    if (e.is_shiny) return SHY;
    const T = e.tags || []; if (T.length) for (const f of D.fins) if (f.tags.length && T.some(t => f.tags.includes(t.id))) return f.id;
    if (D.fins.some(f => f.themes.length)) { const H = themesOf(e.card); if (H.length) for (const f of D.fins) if (f.themes.length && H.some(t => f.themes.includes(t.id))) return f.id; }
    return "";
  }
  /* CS[id].fin : finition choisie pour cette carte, « - » = aucune (refuse celle d'office), absent = automatique */
  function finOf(e) { const c = CS[e.card.id], x = c && c.fin; return x === "-" && !e.is_shiny ? "" : x && x !== "-" && finBy(x) ? x : finAuto(e); }
  const LKE = e => mixLook(LK(rarOf(e)), FK(finOf(e)));
  /* étiquette ou thème supprimé (to vide) ou fusionné dans un autre : les liens suivent */
  function finRelink(k, id, to) { let n = 0; for (const f of D.fins) if (f[k].includes(id)) { f[k] = [...new Set(f[k].map(x => x === id ? to : x).filter(Boolean))]; n++; } if (n) saveDesign(); }
  const fondPre = f => D.pre[f] || FOND_PRE[f];
  const fondNom = r => { const k = Object.keys(FOND_PRE).find(f => same(LK(r).fond, fondPre(f))); return k ? FINS[k] || "Rareté" : ""; };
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
      case "courbes": return meaCalque("S", f.texC || f.ink, (f.texO * 0.4).toFixed(2), true, s);
      case "rarete": return "var(--mdr)";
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
  /* fond : name = « r-SR » (apparence de la rareté) ou nom d'un préréglage (style propre à une carte) ; une carte ne porte jamais les deux */
  function fondCSS(name, f) {
    const sel = `#wcx .cd.f-${name}`, ton = f.tex === "rarete" ? `color-mix(in srgb,var(--mdt) ${Math.round(8 + f.texO * 36)}%,${f.paper})` : f.paper, base = f.alpha < 1 ? mix(ton, f.alpha * 100) : ton, t0 = texLayer(f), t = t0 && /^(rarete|courbes)$/.test(f.tex) ? `linear-gradient(transparent 60%,${mix(ton, 42)} 72%),${t0}` : t0, [sh, sz, an] = shineOf(f);
    return `${sel}{--paper:${t ? t + "," : ""}${base};--ink:${f.ink};--soft:${mix(f.ink, 62)};--stat:${mix(f.ink, 9)};--line:${mix(f.ink, 22)};--shine:${sh};--blend:${f.blend};--so:${f.shine === "paillettes" ? 1 : f.shO}}
${sel} .sh{background-size:${sz};animation:${f.anim ? an : "none"}}
${f.glass ? `${sel}.mini{--paper:${lum(f.ink) > 0.5 ? "linear-gradient(rgba(255,255,255,.16),rgba(255,255,255,.08)),rgba(24,27,33,.5)" : "rgba(255,255,255,.62)"}}
${sel}.mini .sh,${sel}.mini .im::after{display:none}
${sel}.mini .pp{-webkit-backdrop-filter:none;backdrop-filter:none}
${sel}{background:none!important;box-shadow:0 .5em 1.2em rgba(0,0,0,.35)}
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
  /* nacre (0.57) : la couleur choisie, éclaircie, avec deux teintes voisines et un éclat blanc */
  function nacre(hex) {
    const [r, g, b] = rgb(hex), M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) * 50, d = M - m, s = d ? d / (1 - Math.abs(M + m - 1)) * 100 : 0, h = !d ? 0 : 60 * (M === r ? (g - b) / d : M === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const C = (dh, ds, dl) => `hsl(${Math.round(h + dh)} ${Math.round(Math.min(100, s * ds))}% ${Math.round(Math.min(94, dl))}%)`;
    return `linear-gradient(125deg,${C(0, 1, l * 0.82)},${C(0, 1, l + 8)} 14%,${C(-38, 0.85, 82)} 27%,#fff 35%,${C(38, 0.75, 84)} 43%,${C(0, 1, l + 6)} 56%,${C(0, 1, l * 0.9)} 68%,${C(38, 0.8, 80)} 80%,#fff 87%,${C(-38, 0.85, 82)} 93%,${C(0, 1, l)})`;
  }
  function frameGrad(r) {
    const m = `color-mix(in srgb,${r.dark},${r.mid})`;
    if (r.style === "uni") return r.mid;
    if (r.style === "nacre") return nacre(r.mid);
    if (r.style === "meandres") return `linear-gradient(${r.angle}deg,${r.dark},${r.mid} 30%,${r.light} 52%,${r.mid} 74%,${r.dark})`;
    if (r.style === "degrade") return `linear-gradient(${r.angle}deg,${r.light},${r.mid} 55%,${r.dark})`;
    if (r.style === "arc") return `linear-gradient(${r.angle}deg,${r.dark} 0%,${r.mid} 16%,${r.light} 33%,${r.dark} 50%,${r.mid} 66%,${r.light} 83%,${r.dark} 100%)`;
    return `linear-gradient(${r.angle}deg,${r.dark} 0%,${r.mid} 20%,${m} 38%,${r.light} 50%,${m} 62%,${r.mid} 80%,${r.dark} 100%)`;
  }
  function rarCSS(n, r) {
    const md = r.style === "meandres", pli = md && densK(r) !== "C", g = (pli ? meaCalque(densK(r), r.dark, 0.5) + "," : "") + frameGrad(r);
    const an = r.anim && r.style !== "uni";
    const glow = r.halo > 0 ? `0 0 ${(1.8 * r.halo).toFixed(2)}em ${mix(r.style === "arc" ? r.mid : r.light, 80)},` : "";
    return `#wcx .cd.${n}{--frame:${g};${n === "fvf" ? "" : `--mdr:${meaCalque(densK(r), r.mid, 0.3)};--mdt:${r.mid};`}background-size:${pli ? "100% 100%," : ""}${an ? (r.style === "arc" ? "400% 100%" : "300% 100%") : "100% 100%"};animation:${an ? `${pli ? "wcxfm" : "wcxfr"} ${r.speed}s ${r.style === "arc" ? "linear" : "ease-in-out"} infinite alternate` : "none"};box-shadow:${glow}0 .5em 1.2em rgba(0,0,0,.4)}
${n === "fvf" ? "" : pli ? `#wcx .cd.mini.${n}:not(.fvf){--frame:${frameGrad(r)};background-size:auto}\n@container (min-width:100px){#wcx .cd.mini.${n}:not(.fvf){background-image:${meaImage(densK(r), r.dark, 0.5).replace(/ center.*$/, "")},${frameGrad(r)};background-size:100% 100%}}\n#wcx .cd.mini.${n}{--mdr:${meaImage(densK(r), r.mid, 0.3)}}\n` : ""}#wcx .cd.${n}::after{${r.spark ? `content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(.12em .12em at 12% 8%,#fff,transparent),radial-gradient(.1em .1em at 88% 20%,#fff,transparent),radial-gradient(.14em .14em at 6% 70%,#fff,transparent),radial-gradient(.1em .1em at 94% 86%,#fff,transparent),radial-gradient(.12em .12em at 50% 98.5%,#fff,transparent);animation:wcxtw 1.6s ease-in-out infinite alternate` : "content:none"}}
`;
  }
  /* favoris : le même cadre pour toutes les raretés ; doré par défaut, sinon la couleur du joueur, nacrée (Gabriel, 28/12 : le bleu jurait avec la charte) */
  const FAVGOLD = "#F5B544";
  const favCol = () => /^#[0-9a-f]{6}$/i.test(D.fav.c || "") ? D.fav.c : FAVGOLD;
  const favTones = k => ({ mid: k, dark: `color-mix(in srgb,${k} 42%,#06070F)`, light: `color-mix(in srgb,${k} 28%,#fff)` });
  const favFrame = () => favCol().toUpperCase() === FAVGOLD ? { style: "metal", angle: 115, anim: true, speed: 5, halo: 0.45, spark: true, ...favTones(FAVGOLD) } : { style: "nacre", dark: favCol(), mid: favCol(), light: favCol(), anim: true, speed: 5, halo: 0.35, spark: true };
  const favHas = (mini, k) => (D.fav[mini ? "mini" : "big"] || "").split(" ").includes(k);
  const lum = h => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  /* 0.56 : fond foncé réservé aux shiny (Gabriel, 28/12) ; une seule fois, le fond foncé des légendaires revient au papier (ancien fond gardé en secours) */
  if (!load("shiny56", false)) {
    const L = D.look.L, noir = f => lum(f.paper) < 0.2; if (noir(L.fond)) { store("fondL55", L.fond); L.fond = clone(FOND_PRE.standard); saveDesign(); }
    if (DR.L && noir(DR.L.fond)) { DR.L.fond = clone(FOND_PRE.standard); if (same(DR.L, L)) delete DR.L; saveDR(); } store("shiny56", true);
  }
  /* 0.57 : une seule fois, les cadres et le fond shiny restés d'origine prennent les nouveaux ; un réglage du joueur n'est pas touché */
  if (!load("rar57", false)) {
    const pareil = (a, b) => !!a && Object.keys(b).every(k => a[k] === b[k]); let ch = false;
    for (const L of [D.look, DR]) for (const r of Object.keys(CADRE_ANC)) if (L[r] && pareil(L[r].cadre, CADRE_ANC[r])) { L[r].cadre = clone(CADRE_PRE[r]); ch = true; }
    const s = finBy(SHY); if (s && s.look.fond.tex === "courbes" && !s.look.fond.texC && s.look.fond.paper === FOND_PRE.shiny.paper && s.look.fond.ink === FOND_PRE.shiny.ink) { s.look.fond = clone(FOND_PRE.shiny); ch = true; }
    for (const r of Object.keys(DR)) if (same(DR[r], D.look[r])) delete DR[r]; if (ch) { saveDesign(); saveDR(); } store("rar57", true);
  }
  /* 0.58 : une seule fois, le cadrage resté d'origine (Remplit, Centre) passe à Auto */
  if (!load("cad58", false)) {
    let ch = false; const L = [...Object.values(D.look), ...Object.values(DR), ...Object.values(FDR), ...D.fins.map(f => f.look)];
    for (const l of L) for (const k of ["big", "mini"]) { const z = l && l[k]; if (z && z.fit === "cover" && (z.anc || "center") === "center") { z.fit = "auto"; ch = true; } }
    if (ch) { saveDesign(); saveDR(); saveFDR(); } store("cad58", true);
  }
  const rarLine = r => { const x = LK(r).cadre; return lum(x.mid) < 0.3 ? x.light : x.mid; };
  const rarInk = r => { const x = LK(r).cadre; return x.style === "meandres" ||  (lum(x.dark) + lum(x.mid) + lum(x.light)) / 3 > 0.45 ? "#111316" : "#FFFFFF"; };
  function designCSS() {
    let c = `/* WikiUI · design des cartes */
#wcx .cd{--fr:${D.frame}em;border-radius:${D.rad}em}
#wcx .pp{inset:${D.frame}em;border-radius:${Math.max(0.05, D.rad - D.frame)}em}#wcx .sh{inset:${D.frame}em;border-radius:${Math.max(0.05, D.rad - D.frame)}em}
#wcx .im{border-radius:${D.imgRad}em;aspect-ratio:${D.ratio}}
`;
    // :where() : la rareté choisit la règle sans la rendre plus forte que les styles communs
    for (const r of RAR) { const L = LK(r), w = `:where(.r-${r})`, m = L.mini.frame; c += typoCSS(w, L.typo) + sizeCSS(`#wcx .cd${w}:not(.mini)`, L.big) + sizeCSS(`#wcx .cd.mini${w}`, L.mini) + `#wcx .cd.mini${w} .pp,#wcx .cd.mini${w} .sh{inset:${m}em;border-radius:${Math.max(0.05, D.rad - m)}em}\n`; }
    for (const r of RAR) { const k = LK(r).cadre; c += rarCSS("r-" + r, k) + `#wcx .bt-${r}{--bg:${frameGrad(k)};--fg:${rarInk(r)}}\n`; }
    c += rarCSS("fvf", favFrame()) + `#wcx{--fvg:${frameGrad(favFrame())}}\n`; // losange des favoris : le même métal, même sans le cadre
    for (const r of RAR) c += fondCSS("r-" + r, LK(r).fond);
    for (const { id } of D.fins) { // après les raretés, même force : la finition l'emporte
      const F = FK(id), w = `:where(.f-${id})`;
      if (F.typo) c += typoCSS(w, F.typo);
      if (F.big) c += sizePart(`#wcx .cd${w}:not(.mini)`, F.big); if (F.mini) c += sizePart(`#wcx .cd.mini${w}`, F.mini);
      c += fondCSS(id, F.fond);
    }
    return c + (D.css ? "/* CSS libre */\n" + D.css : "");
  }
  function typoCSS(w, T) {
    const F = n => FONTS[n] || FONTS.Inter;
    return `#wcx .cd${w}{font-family:${F(T.body)}}
#wcx :where(.cd${w}) .nm{font-family:${F(T.title)};font-weight:${T.weight};letter-spacing:${T.track}em;text-transform:${T.upper ? "uppercase" : "none"}}
#wcx :where(.cd${w}) .sb b{font-family:${F(T.num)}}
`;
  }
  function sizeCSS(sel, z) {
    return `${sel} .nm{font-size:${z.nsz}em;-webkit-line-clamp:${z.title}}
${sel} .ca{display:${z.desc ? "-webkit-box" : "none"};-webkit-line-clamp:${z.desc || 1};line-height:${z.dlh || 1.25}}
${sel} .tg{display:${z.tags ? "flex" : "none"};font-size:${z.tag}em}
${sel} .sb{font-size:${z.stat}em}
${sel} .pr{display:${z.price ? "flex" : "none"}}
${sel} .rb{display:${z.rarb === false ? "none!important" : "inline-flex"}}
`;
  }
  /* tailles d'une finition : seulement les clés qu'elle règle */
  function sizePart(sel, z) {
    const has = k => z[k] !== undefined, R = [];
    const nm = (has("nsz") ? `font-size:${z.nsz}em;` : "") + (has("title") ? `-webkit-line-clamp:${z.title}` : ""), ca = (has("desc") ? `display:${z.desc ? "-webkit-box" : "none"};-webkit-line-clamp:${z.desc || 1};` : "") + (has("dlh") ? `line-height:${z.dlh}` : ""), tg = (has("tags") ? `display:${z.tags ? "flex" : "none"};` : "") + (has("tag") ? `font-size:${z.tag}em` : "");
    if (nm) R.push([".nm", nm]); if (ca) R.push([".ca", ca]); if (tg) R.push([".tg", tg]);
    if (has("stat")) R.push([".sb", `font-size:${z.stat}em`]); if (has("price")) R.push([".pr", `display:${z.price ? "flex" : "none"}`]);
    if (has("rarb")) R.push([".rb", `display:${z.rarb === false ? "none" : "inline-flex"}!important`]);
    return R.map(([s, v]) => `${sel} ${s}{${v}}\n`).join("");
  }
  /* éditeur ouvert (0.58.2) : seule la feuille de l'endroit où il est affiché suit les essais (site = Paramètres, app = Profil WikiUI) ; toutes les cartes, elles, à la fermeture. DRET = l'autre feuille est en retard */
  let DRET = false, DOU = ""; const edOu = () => !edOn ? "" : setOn() ? "site" : "app";
  const applyDesign = () => { const ou = DOU = edOu(), st = document.getElementById("wcx-design"); if (st && ou !== "site") st.textContent = designCSS(); if (ou !== "app" && document.getElementById("wcx-site")) siteStyle(); DRET = !!ou; };
  const saveCards = () => { if (!dbReady) return; siteDirty(); rsvSoon(); SAVEP = true; clearTimeout(saveT); saveT = setTimeout(() => idbSet("cards", DB).then(() => { SAVEP = false; }).catch(() => {}), 400); }, saveMeta = () => store("meta", META), savePrices = () => { siteDirty(); store("prices", PRICES); }, saveViews = () => store("views", VIEWS), saveUI = () => store("ui", UI);

  /* ---------- méandres (0.57) : un seul relief inventé, calculé ici, pour toutes les raretés ----------
     Une pente continue, pliée par des ondes lisses, coupée en niveaux comme une carte topographique. Plus la rareté monte, plus la pente est plissée et les niveaux serrés
     (règle de Gabriel, 28/12) : C unie, puis PC, R, SR, UR, L en bandes pleines, et la légendaire shiny (S) en simple filet. REL = [bandes, force du pli, finesse] */
  const REL = { C: null, PC: [2.4, 0.55, 1], R: [3.4, 0.95, 1.1], SR: [4.4, 1.5, 1.25], UR: [5.2, 2.2, 1.4], L: [6, 3.1, 1.55], S: [7, 4.6, 1.6] }, MEA = new Map();
  function meandres(k, s = 1) { // tracé SVG dans un cadre 300 × 420 ; s : échelle (plus grand = plus lâche)
    const id = k + s; if (MEA.has(id)) return MEA.get(id); if (!REL[k]) { MEA.set(id, ""); return ""; }
    const [n, a, f] = REL[k], pas = 6, W = 56, H = 77, F = [], O = [[0.9, 0.5, 0.3, 1], [-0.6, 1.1, 1.9, 0.8], [1.7, -0.9, 4.2, 0.5], [0.8, 2.1, 2.6, 0.42], [-2.4, 1.3, 5.1, 0.26], [2.9, 2.2, 0.9, 0.2]];
    let mn = 1e9, mx = -1e9, d = "";
    for (let j = 0; j <= H; j++) { F.push([]); for (let i = 0; i <= W; i++) { // le tour, hors du dessin, est très bas : toutes les courbes se referment
      if (!i || !j || i === W || j === H) { F[j].push(-99); continue; } const x = (i * pas - 18) / 100, y = (j * pas - 21) / 100; let w = 0;
      for (const [p, q, t, g] of O) w += g * Math.sin((p * x + q * y) * f + t + 0.7 * Math.sin((q * x - p * y) * f * 0.6 + t));
      const v = (n * (0.22 * x + 0.12 * y) + a * w) / s; F[j].push(v); if (v < mn) mn = v; if (v > mx) mx = v; } }
    for (let z = Math.ceil(mn) + 0.02; z < mx; z++) { // un niveau = des boucles, suivies de case en case
      const V = new Map(), P = {}, nom = (p, q) => (p[0] + q[0]) + "," + (p[1] + q[1]);
      const lien = (e, g) => { const c = [e, g].map(([p, q]) => { const t = (z - F[p[1]][p[0]]) / (F[q[1]][q[0]] - F[p[1]][p[0]]), h = nom(p, q); P[h] = [(p[0] + (q[0] - p[0]) * t) * pas - 18, (p[1] + (q[1] - p[1]) * t) * pas - 21]; if (!V.has(h)) V.set(h, []); return h; }); V.get(c[0]).push(c[1]); V.get(c[1]).push(c[0]); };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], b = c.map(q => F[q[1]][q[0]] > z), E = []; for (let q = 0; q < 4; q++) if (b[q] !== b[(q + 1) % 4]) E.push([c[q], c[(q + 1) % 4]]);
        if (E.length === 2) lien(E[0], E[1]); else if (E.length === 4) { if (b[0]) { lien(E[0], E[1]); lien(E[2], E[3]); } else { lien(E[0], E[3]); lien(E[1], E[2]); } } }
      for (const h0 of V.keys()) { if (!V.get(h0).length) continue; const B = [h0]; let c = h0;
        for (;;) { const nx = V.get(c).pop(); if (nx == null) break; const o = V.get(nx); o.splice(o.indexOf(c), 1); if (nx === h0) break; B.push(nx); c = nx; }
        if (B.length < 7) continue; const Q = B.filter((_, i) => i % 2 === 0 || B.length < 14).map(q => P[q]), m = (p, q) => [Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2)]; let [X, Y] = m(Q[Q.length - 1], Q[0]); d += `M${X} ${Y}q`;
        Q.forEach((p, i) => { const [x, y] = m(p, Q[(i + 1) % Q.length]); d += (i ? " " : "") + `${Math.round(p[0]) - X} ${Math.round(p[1]) - Y} ${x - X} ${y - Y}`; X = x; Y = y; }); d += "z"; } }
    d = d.replace(/ -/g, "-"); MEA.set(id, d); return d;
  }
  /* calque CSS : bandes pleines de couleur c, ou filet (trait) */
  function meaCalque(k, c, o, trait, s) {
    const d = meandres(k, s); if (!d) return "none";
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 420' preserveAspectRatio='none'><path fill-rule='evenodd' ${trait ? `fill='none' stroke='${c}' stroke-opacity='${o}' stroke-width='1.1'` : `fill='${c}' fill-opacity='${o}'`} d='${d}'/></svg>`).replace(/%20/g, " ")}") center/100% 100%`;
  }
  /* vignettes : le même dessin en petite image, faite une seule fois ; redessiner le tracé pour chaque carte faisait saccader le défilement. À poser en background-image, pas dans une variable : une variable aussi longue est relue carte par carte. À 4 par ligne, le cadre fait 2 px : dégradé seul (règle @container dans 02-design.js) */
  function meaImage(k, c, o) {
    const id = "i" + k + c + o; if (MEA.has(id)) return MEA.get(id); const d = meandres(k); let u = d ? meaCalque(k, c, o) : "none";
    if (d) try { const v = document.createElement("canvas"), x = v.getContext("2d"); v.width = 120; v.height = 168; x.scale(0.4, 0.4); x.fillStyle = c; x.globalAlpha = o; x.fill(new Path2D(d), "evenodd"); u = `url("${v.toDataURL("image/png")}") center/100% 100%`; } catch (_) {} // pas de dessin possible : le tracé
    MEA.set(id, u); return u;
  }
  /* densité d'un cadre : 0 (unie) à 5, l'échelle des raretés */
  const DENS = ["C", "PC", "R", "SR", "UR", "L"], densK = c => DENS[Math.max(0, Math.min(5, c.den == null ? 0 : +c.den))];
  /* ---------- lecture passive des réponses que le site charge déjà ---------- */
  const nativeFetch = window.fetch.bind(window);
  function absorbCollection(json, replaceAll) {
    const list = (json && json.collection) || [];
    if (replaceAll) DB = {};
    for (const e of list) if (e && e.id && e.card) putCard(e);
    saveCards(); saveAside();
    return list.length;
  }
  function pickAvg(o) {
    if (!o || typeof o !== "object") return null;
    for (const k of ["avg", "average", "avg_price", "mean", "average_price", "avgPrice", "price", "value"]) if (typeof o[k] === "number") return o[k];
    for (const [k, v] of Object.entries(o)) if (typeof v === "number" && /avg|mean|moy/i.test(k)) return v;
    return null;
  }
  /* détail par semaine pour le graphique du commerce déplié (0.55) : lu dans la même réponse que le prix, gardé pour les 80 dernières cartes.
     HIST[carte|rareté] = { at, w : [moyenne ou null, ventes, plus bas, plus haut, début de semaine] }. Noms des champs min / max supposés : absents, le graphique montre seulement la moyenne et le volume */
  let HIST = load("pxh", {});
  const champ = (o, L, re) => { if (!o) return null; for (const k of L) if (typeof o[k] === "number") return o[k]; for (const [k, v] of Object.entries(o)) if (typeof v === "number" && re.test(k)) return v; return null; };
  function histGarde(cid, rar, weeks) {
    if (!weeks.length) return; const w = weeks.slice(-13).map(x => { const n = champ(x, ["count", "sales", "n", "volume"], /count|sales|volume/i), a = n === 0 ? null : pickAvg(x), v = a == null; return [v ? null : Math.round(a), n || 0, v ? null : champ(x, ["min", "min_price", "low", "lowest"], /(^|_)(min|low)/i), v ? null : champ(x, ["max", "max_price", "high", "highest"], /(^|_)(max|high)/i), Date.parse(x && (x.start || x.week || x.week_start || x.date) || "") || 0]; });
    if (!w.some(x => x[0] != null)) return; HIST[cid + "|" + rar] = { at: Date.now(), w }; const ks = Object.keys(HIST); if (ks.length > 80) for (const k of ks.sort((a, b) => HIST[a].at - HIST[b].at).slice(0, ks.length - 80)) delete HIST[k]; store("pxh", HIST);
  }
  const histLu = (cid, r) => HIST[cid + "|" + r] || null;
  function absorbPrice(cardId, json) {
    const by = json && json.by_rarity; if (!by) return;
    const rec = PRICES[cardId] || {};
    for (const [rar, d] of Object.entries(by)) {
      const weeks = (d && d.weekly) || []; try { histGarde(cardId, rar, weeks); } catch (_) {}
      // dernière semaine avec un prix (le site affiche la moyenne de la dernière semaine avec des ventes)
      for (let i = weeks.length - 1; i >= 0; i--) {
        const w = weeks[i], a = (w && (w.count === 0 || w.sales === 0)) ? null : pickAvg(w);
        if (a != null) { rec[rar] = { avg: Math.round(a), n: w.count ?? w.sales ?? w.n ?? null, week: w.start || null, at: Date.now() }; break; }
      }
      // historique semaine par semaine, gardé seulement pour les cartes au-dessus du seuil (HISTMIN)
      if (rec[rar] && rec[rar].avg >= HISTMIN) rec[rar].hist = weeks.slice(-26).map(w => { const a = (w && (w.count === 0 || w.sales === 0)) ? null : pickAvg(w); return a == null ? null : Math.round(a); });
      else if (rec[rar]) delete rec[rar].hist;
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
    if (!r.ok) { const er = new Error("WikiMasters a refusé (" + r.status + ")."); er.status = r.status; throw er; }
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  const uid = () => { const e = Object.values(DB).find(x => x.user_id); return e ? e.user_id : null; };
  let TAGS = load("tags", []); // toutes tes étiquettes, même celles posées sur aucune carte
  async function loadTags() {
    const u = uid(); if (!u) return;
    try { const t = await rest("GET", `tags?select=*&user_id=eq.${u}&order=name.asc`, null, "return=representation"); if (Array.isArray(t)) { TAGS = t; store("tags", TAGS); } } catch (e) {}
  }
  let TUSE = load("tuse", {}); // TUSE : dernière pose de chaque étiquette depuis WikiUI
  /* exemplaire que le serveur refuse de modifier (403) : en vente aux enchères, d'après Gabriel (13/12) → mis dans la réserve (06-vente.js) */
  function lockGuard(ids, err) {
    if (err && err.status === 403) {
      if (ids.length === 1 && !onSale(ids[0]) && saleStart(ids[0], null)) return new Error("🔒 Refusé par WikiMasters : sans doute en vente. " + (DB[ids[0]] ? "Elle est notée dans la liste En vente." : "Elle est rangée dans la liste En vente."));
      return new Error("🔒 WikiMasters a refusé : au moins un des exemplaires choisis est verrouillé (en vente aux enchères ?).");
    }
    return err;
  }
  async function setTag(ucIds, tag, on) {
    try { await setTag0(ucIds, tag, on); } catch (e) { throw lockGuard(ucIds, e); }
  }
  async function setTag0(ucIds, tag, on) {
    if (on) { TUSE[tag.id] = Date.now(); store("tuse", TUSE); }
    if (on) await rest("POST", "user_card_tags?on_conflict=user_card_id,tag_id", ucIds.map(id => ({ user_card_id: id, tag_id: tag.id })), "resolution=ignore-duplicates,return=minimal");
    else for (const id of ucIds) await rest("DELETE", `user_card_tags?user_card_id=eq.${id}&tag_id=eq.${tag.id}`);
    for (const id of ucIds) { const e = DB[id]; if (!e) continue; e.tags = (e.tags || []).filter(t => t.id !== tag.id); if (on) e.tags.push(tag); }
    saveCards();
  }
  async function createTag(name, color) {
    const u = uid(); if (!u) throw new Error("Synchronise d'abord ta collection.");
    const cols = ["#38bdf8", "#4ade80", "#f4a4c0", "#c084fc", "#ffd977", "#fb923c", "#86efac", "#9ba50e"];
    const t = await rest("POST", "tags?select=*", { user_id: u, name: name.trim().slice(0, 48), color: color || cols[Math.floor(Math.random() * cols.length)] }, "return=representation");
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
  const recOui = e => confirm(`Recycler cette carte ?\n\n${e.card.wikipedia_title}\n(${RN[rarOf(e)]}, ${e.count || 1} exemplaire${(e.count || 1) > 1 ? "s" : ""})\n\nC'est irréversible.`);
  async function recycle(ids) {
    const r = await nativeFetch("/api/user-cards/bulk-discard", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ card_ids: ids }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const er = new Error(j.error || "WikiMasters a refusé le recyclage (" + r.status + ")."); er.wm = !!j.error; throw er; }
    const failed = new Set((j.failed || []).map(x => typeof x === "string" ? x : x && (x.id || x.card_id)));
    ids.forEach(id => { if (!failed.has(id)) delete DB[id]; }); saveCards();
    return j;
  }
  async function setStar(id, on) {
    try { await rest("PATCH", `user_cards?id=eq.${id}`, { starred: on }); } catch (e) { throw lockGuard([id], e); }
    if (DB[id]) { DB[id].starred = on; saveCards(); }
  }

  /* ---------- journal réseau (développeur) : ce que le site échange avec son serveur, sans identifiants ---------- */
  let NETLOG = [], netT = 0;
  const NET_MAX = 80, NET_TXT = 200000;
  function netWanted(url, method) {
    if (!DEV || !UI.netlog) return false;
    if (/\/auth\/|login|logout|signin|signup|session|token|password/i.test(url)) return false; // jamais rien qui touche à la connexion
    if (/\/_next\/(static|image)|\.(png|jpe?g|webp|svg|css|js|woff2?)(\?|$)/i.test(url)) return false;
    return method !== "GET" || /\/api\/|\/rest\/v1\/|\/rpc\/|\/functions\/|_rsc=/.test(url);
  }
  function netRecord(url, input, init, p) {
    try {
      const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (!netWanted(url, method)) return;
      const H = new Headers((init && init.headers) || (input && input.headers) || {}), u = new URL(url, location.href);
      const rec = { t: new Date().toISOString(), method, path: u.pathname, query: u.search.replace(/(access_token|apikey|token|key)=[^&]*/gi, "$1=…"), page: location.pathname, action: H.get("next-action") || undefined };
      const body = init && init.body; if (typeof body === "string") rec.body = scrubTxt(body.slice(0, 20000));
      p.then(async r => { rec.status = r.status; rec.type = r.headers.get("content-type") || ""; const txt = (await r.clone().text()).slice(0, NET_TXT); try { rec.json = scrub(JSON.parse(txt)); } catch (e) { rec.text = scrubTxt(txt); } pushNet(rec); }).catch(e => { rec.error = String(e); pushNet(rec); });
    } catch (e) {}
  }
  const SECRET = /token|password|secret|apikey|api_key|authorization|cookie|email|phone/i;
  function scrub(o) { if (Array.isArray(o)) return o.map(scrub); if (o && typeof o === "object") { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = SECRET.test(k) ? "…" : scrub(v); return r; } return o; }
  const scrubTxt = t => String(t).replace(/("?(?:[a-z_]*token|password|secret|apikey|api_key|authorization|email|phone)"?\s*[:=]\s*)("[^"]*"|[^,&}\s]+)/gi, '$1"…"').replace(/eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, "…jwt…");
  function pushNet(rec) {
    NETLOG.push(rec); if (NETLOG.length > NET_MAX) NETLOG.splice(0, NETLOG.length - NET_MAX);
    clearTimeout(netT); netT = setTimeout(() => idbSet("netlog", NETLOG).catch(() => {}), 500);
    if ((designOpen || setOn()) && dTab === "dev") { const c = root && $R(".netc"); if (c) c.textContent = NETLOG.length; }
  }
  function exportNet() {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: "WikiUI", v: APPV, at: new Date().toISOString(), entries: NETLOG }, null, 2)], { type: "application/json" })); a.download = "wcx-journal.json"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("wcx-journal.json exporté");
  }
  function netHTML() {
    const last = NETLOG.slice(-12).reverse();
    return `<div class="grp"><span>Journal réseau</span><div class="row">${["on", "off"].map(k => `<button class="chip${(!!UI.netlog) === (k === "on") ? " on" : ""}" data-a="netlog" data-v="${k}">${k === "on" ? "● Enregistrer" : "Arrêté"}</button>`).join("")}</div>
      <p class="sm">Enregistre les requêtes que le site envoie à son serveur (adresse, contenu envoyé, réponse), sans les identifiants de connexion. Active-le, ouvre un ou deux boosters sur WikiMasters, puis exporte et envoie le fichier à Claude. <b class="netc">${NETLOG.length}</b> requête(s) gardée(s) (${NET_MAX} max).</p>
      <div class="row"><button class="btn" data-a="netexport" ${NETLOG.length ? "" : "disabled"}>Exporter wcx-journal.json</button><button class="btn ghost" data-a="netclear" ${NETLOG.length ? "" : "disabled"}>Vider</button></div>
      ${last.length ? `<div class="netl">${last.map(x => `<div><b>${esc(x.method)}</b> ${esc(x.path)}<small>${x.status || "…"}</small></div>`).join("")}</div>` : ""}</div>`;
  }

  /* ---------- ouverture de boosters : le site ouvre le pack, la surcouche affiche les cartes reçues ---------- */
  let PACK = null;
  // n'importe quel élément touché sur le site (le paquet s'ouvre en touchant son image, pas un bouton)
  /* état du compte : lu au passage dans le profil que le site charge lui-même (aucune requête en plus) */
  let ACC = load("acct", null);
  let PROFX = false; // profil ouvert depuis la pilule : le fermer ramène sur WikiMasters
  function absorbProfile(j) {
    const x = Array.isArray(j) ? j[0] : j; if (!x || typeof x !== "object" || !("cheat_strikes" in x || "wikibidous_balance" in x)) return;
    const prev = ACC || {}, now = { strikes: x.cheat_strikes ?? null, sanctionAt: x.last_sanction_at || null, sanctionType: x.last_sanction_type || null, blockedUntil: x.activity_blocked_until || null, humanAt: x.pack_human_verified_at || null, balance: x.wikibidous_balance ?? null, packs: x.packs_remaining ?? null, at: Date.now() };
    now.packsTotal = x.packs_opened ?? x.total_packs_opened ?? x.packs_opened_count ?? (ACC && ACC.packsTotal) ?? null;
    now.user = x.username || x.pseudo || x.display_name || x.name || (ACC && ACC.user) || null;
    now.avatar = x.avatar_url || prev.avatar || null; now.ax = x.avatar_pos_x ?? prev.ax ?? 50; now.ay = x.avatar_pos_y ?? prev.ay ?? 50;
    now.banner = x.banner_url || prev.banner || null; now.bx = x.banner_pos_x ?? prev.bx ?? 50; now.by = x.banner_pos_y ?? prev.by ?? 50; now.bz = x.banner_zoom ?? prev.bz ?? 1;
    now.title = prev.title || null; now.titleId = x.title_achievement_id || prev.titleId || null;
    ACC = now; store("acct", ACC);
    if (now.balance != null) { const H = load("balh", []); const l = H[H.length - 1]; if (!l || l.b !== now.balance || now.at - l.t > 3600e3) { H.push({ t: now.at, b: now.balance }); store("balh", H.slice(-1000)); } }
    if (prev.strikes != null && now.strikes != null && now.strikes > prev.strikes) toast(`⚠ Compteur anti-triche WikiMasters : ${now.strikes} (avant : ${prev.strikes}). Ralentis les actions.`, 8000);
    else if (now.blockedUntil && new Date(now.blockedUntil) > new Date() && now.blockedUntil !== prev.blockedUntil) toast(`⚠ Activité bloquée par WikiMasters jusqu'au ${new Date(now.blockedUntil).toLocaleString("fr-FR")}.`, 8000);
    if (designOpen === "profile") render();
  }
  function accHTML() {
    const a = ACC; if (!a) return `<div class="grp"><span>État du compte</span><p class="sm">Pas encore relevé : il s'affiche dès que WikiMasters recharge ton profil (ouvre une page du site).</p></div>`;
    const dt = t => t ? new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
    const blocked = a.blockedUntil && new Date(a.blockedUntil) > new Date();
    return `<div class="grp"><span>État du compte</span><div class="acc">
      <div class="${a.strikes ? "bad" : "ok"}"><small>Infractions anti-triche</small><b>${a.strikes ?? "—"}</b></div>
      <div class="${blocked ? "bad" : "ok"}"><small>Blocage</small><b>${blocked ? "jusqu'au " + dt(a.blockedUntil) : "aucun"}</b></div>
      <div class="${a.sanctionAt ? "bad" : "ok"}"><small>Dernière sanction</small><b>${a.sanctionAt ? dt(a.sanctionAt) + (a.sanctionType ? " · " + esc(a.sanctionType) : "") : "aucune"}</b></div>
      <div><small>Solde</small><b>${a.balance != null ? nf(a.balance) + " W" : "—"}</b></div>
      <div><small>Paquets disponibles</small><b>${a.packs ?? "—"}</b></div>
      <div><small>Enchères en cours</small><b>${a.auc ? a.auc.n + " / " + a.auc.max : "—"}</b></div>
      <div><small>Vérif. humaine paquets</small><b>${dt(a.humanAt)}</b></div>
    </div><p class="sm">Relevé ${ago(a.at)}, dans le profil chargé par WikiMasters.</p></div>`;
  }
  function absorbPack(j) {
    const cards = (j && j.cards) || []; if (!cards.length) return;
    const own = new Map(((j.owned_copies) || []).map(o => [o.id, o])), ids = [], now = new Date().toISOString();
    for (const c of cards) {
      const id = c.user_card_id; if (!id) continue; const o = own.get(id) || {};
      const card = { id: c.id, atk: c.atk, def: c.def, rarity: c.rarity, q_score: c.q_score == null ? null : +c.q_score, category: c.category, image_url: c.image_url, hide_image: c.hide_image, pageviews: c.pageviews, wikipedia_url: c.wikipedia_url, wikipedia_title: c.wikipedia_title };
      if (DB[id]) DB[id] = Object.assign({}, DB[id], { count: (DB[id].count || 1) + 1, card: Object.assign({}, DB[id].card, card) });
      else { DB[id] = { id, count: 1, starred: !!o.starred, is_shiny: !!o.is_shiny, obtained_at: now, snapshot_rarity: c.rarity, tags: [], card }; PACKO[id] = Date.now(); }
      ids.push(id);
    }
    saveCards(); store("packo", PACKO);
    PACK = null; // le mode Pack intégré à WikiUI est supprimé : le panneau sur la page du site le remplace
    store("packsOpened", load("packsOpened", 0) + 1);
    if (ACC && j.packs_remaining != null) { ACC.packs = j.packs_remaining; store("acct", ACC); }
    pkEnd(); PKP = { ids, i: 0, seen: 0, miss: 0, all: false, t0: Date.now(), ex: {}, sent: {} }; pkWatch();
    if (!TAGS.length && (UI.themes || []).some(t => t.auto && !tagById(t.auto))) loadTags().then(() => pkRender()).catch(() => {}); // étiquette auto encore posée nulle part : la liste du site la donne
    render();
  }
  /* Panneau de paquet, pendant la révélation sur WikiMasters. Il LIT « Carte N / 5 » affiché par le site (sans rien toucher)
     et montre la carte correspondante. Personnalisable sur place comme la fiche (crayon à côté de ◈ WikiUI) :
     UI.pkl = { cols : colonnes d'étiquettes « r » et/ou « l », et 4 places : lo lu (à gauche, en bas et au-dessus), ro ru (à droite) }.
     Deux boutons au plus de chaque côté, toujours empilés.
     Écrit pour la main droite ; la main gauche retourne tout à l'affichage. Ajouter un bouton = PKB, puis pkBtn(). */
  let PKP = null, pkT = null;
  function siteText() { let t = ""; for (const n of document.body ? document.body.children : []) if (n !== root && n.tagName !== "SCRIPT" && n.tagName !== "STYLE") t += " " + n.textContent; return t; }
  const PKS = ["lo", "lu", "ru", "ro"], PKB = { art: "Article Wikipédia", tags: "Étiquettes", themes: "Thèmes", auto: "Étiquette automatique", price: "Prix ₩", star: "Favori", rcy: "Recycler" }; // enchères, Marché et souhaits : le site n'a pas ces boutons pendant la révélation
  /* le même panneau sert dans la fiche d'une carte du site (0.47) : PKP.fi = élément de la carte. PKP0 : paquet mis de côté pendant ce temps */
  let PKP0 = null;
  function pkFiche(id, el, ent) {
    if (!id) { if (PKP && PKP.fi) { PKP = PKP0; PKP0 = null; PKED = null; if (!UI.open) { ficheId = null; tagSheet = thSheet = FED = null; } pkRender(); } return; }
    if (!UI.open) ficheId = id; // nos barres agissent sur cette carte, comme dans la fiche de WikiUI
    if (PKP && PKP.fi && PKP.ids[0] === id && !ent === !PKP.ent && (!ent || PKP.ent.k === ent.k)) { PKP.fi = el; ficheBarre(); pkGeom(); return; }
    if (PKP && !PKP.fi) PKP0 = PKP;
    PKP = { fi: el, ent, ids: [id], i: 0, seen: 1, ex: {}, sent: {} }; if (!TAGS.length) loadTags().then(() => pkRender()).catch(() => {}); pkRender();
  }
  const pkSend = () => autoSend() && !(PKP && PKP.fi); // dans une fiche, une étiquette auto est toujours proposée, jamais posée d'office
  let PKED = null; // édition en cours : null, sinon { sel : place choisie, add : place à remplir }
  function pkl() { // agencement vérifié (copie) ; les places d'avant la 0.42 (li, ri, up) sont converties, un 5e bouton est retiré
    const s = Object.assign({}, UI.pkl || { cols: ["r"], lo: "auto", lu: "art", ro: "price", ru: flBtn() });
    if ("li" in s || "ri" in s || "up" in s) {
      s.lu = s.lu || s.li; s.ru = s.ru || s.up; if (s.ri) { const f = ["ro", "ru", "lo", "lu"].find(k => !s[k]); if (f) s[f] = s.ri; }
    }
    const o = agPlaces(s, PKS, PKB);
    o.cols = ["l", "r"].filter(c => (s.cols || []).includes(c)); if (!o.cols.length) o.cols = ["r"];
    return o;
  }
  /* colonnes (0.55) : un seul réglage pour le paquet, la fiche du site et l'enchère, écrit pour la main droite. UI.fpc = colonnes affichées, UI.fpk = étiquettes ou thèmes, UI.fpx = fixe (seulement ce qui tient) */
  const fpFix = c => !!(UI.fpx && UI.fpx[c]);
  const fpCols = () => Array.isArray(UI.fpc) ? ["l", "r"].filter(c => UI.fpc.includes(c)) : pkl().cols;
  const pkSave = s => { UI.pkl = s; saveUI(); };
  const pkFree = s => agLibres(s, PKS, PKB); // boutons encore disponibles
  const pkCard = () => PKP && (PKP.ent || DB[PKP.ids[PKP.i]]) || null; // PKP.ent : carte d'un autre joueur (page d'une enchère), absente de DB
  const carteVue = () => DB[ficheId] || (PKP && PKP.ent && PKP.ent.id === ficheId ? PKP.ent : null);
  /* chaque colonne montre les étiquettes ou les thèmes (UI.fpk, écrit pour la main droite) ; sur la carte d'un autre joueur, un toucher réserve */
  const fpKind = c => PKP && UI.fpk && UI.fpk[c] === "themes" ? "themes" : "tags";
  function themeCol(e) {
    const on = new Set(themesOf(e.card).map(t => t.id)), L = [...(UI.themes || [])].sort((a, b) => on.has(b.id) - on.has(a.id));
    return L.map(t => { const rs = pasAMoi(e) && thRes(t, e.card), n = (t.name || "").trim(), em = (t.emo || "").trim(), ini = em ? "" : (n.match(/[\p{L}\p{N}]/u) || ["◆"])[0].toUpperCase(); return `<button class="ft emo thq${ini ? " ini" : ""}${rs ? " res" : on.has(t.id) ? " on" : ""}" style="${tcol(t.color)}" data-a="pktheme" data-id="${t.id}" title="${esc(n)}" aria-label="Thème ${esc(n)}${rs ? ", réservé" : ""}">${esc(em || ini)}${rs ? SABL : ""}</button>`; }).join("");
  }
  const autoSend = () => UI.autoapply !== false; // réglage « Appliquer » (par défaut) ou « Suggérer »
  /* étiquettes auto : posées quand la carte vue laisse la place à la suivante, une seule fois ; en cas d'erreur, un message et pas de nouvel essai */
  let pkQ = Promise.resolve();
  function pkAuto(id) {
    const e = DB[id]; if (!PKP || !e || PKP.sent[id]) return; const rv = rsvOf(e.card), R = rsvVu(e), L = [...R, ...(autoSend() && !PKP.ex[id] ? autoTags(e).filter(t => !R.some(x => x.id === t.id)) : [])]; if (!L.length) return;
    PKP.sent[id] = 1;
    // setTag0 : un refus ici ne veut pas dire « carte en vente », elle vient de sortir du paquet
    pkQ = pkQ.then(async () => { for (const t of L) await setTag0([id], { id: t.id, name: t.name, color: t.color, user_id: t.user_id, created_at: t.created_at }, true); if (rv) { RSV = RSV.filter(x => x !== rv); saveRSV(); } toast(`${mCard(e)} · ${L.map(t => { const T = themesOf(e.card).filter(x => x.auto === t.id); return T.length === 1 ? mTheme(T[0], t) : mTag(t); }).join(" ")}`, 3000); }).catch(err => toast(`Étiquette non posée sur ${mCard(e)} : ${err.message}`, 0, err)).then(() => pkRender());
  }
  const pkEnd = () => { if (PKP && PKP.seen && PKP.i === PKP.ids.length - 1) pkAuto(PKP.ids[PKP.i]); }; // dernière carte vue, paquet terminé
  function pkWatch() {
    clearInterval(pkT); if (!PKP) return;
    pkT = setInterval(() => {
      if (!PKP) { clearInterval(pkT); return; } if (PKP.fi) return; // une fiche est ouverte par-dessus
      if (!/^\/pulls/.test(location.pathname)) { pkEnd(); PKP = null; PKED = null; clearInterval(pkT); pkRender(); return; } // le panneau ne vit que sur la page Paquets
      const m = siteText().match(/Carte\s*(\d+)\s*\/\s*(\d+)/);
      if (m) { PKP.miss = 0; const i = Math.min(Math.max(+m[1] - 1, 0), PKP.ids.length - 1); if (!PKP.seen || i !== PKP.i) { if (PKP.seen && i > PKP.i) pkAuto(PKP.ids[PKP.i]); PKP.seen = 1; PKP.i = i; if (PKP.tag) ficheId = PKP.ids[i]; pkRender(); } else pkGeom(); }
      else if (PKP.seen) { if (++PKP.miss === 3) pkEnd(); } // paquet terminé : le panneau reste sur la dernière carte
      else if (Date.now() - PKP.t0 > 60000) { PKP = null; PKED = null; clearInterval(pkT); pkRender(); }
    }, 500);
  }
  /* étiquette auto de la carte en vue : { L : étiquettes, x : exclue pour cette carte, on : déjà posée } */
  function pkProp(e) { const x = PKP.ex[e.id]; return x ? { L: x, x: true } : { L: autoTags(e), x: false }; }
  function pkBtn(b, e, at) { // at : attributs communs (place)
    if (b === "star") return `<button class="pkb star${e.starred ? " on" : ""}" ${at} data-a="pkstar" aria-label="Favori" aria-pressed="${!!e.starred}">${e.starred ? IC.star : IC.staro}</button>`;
    if (b === "rcy") return `<button class="pkb rcy" ${at} data-a="pkrcy" ${e.starred ? "disabled" : ""} aria-label="Recycler">${IC.recy}</button>`;
    if (b === "art") return `<a class="pkb" ${at} href="${esc(e.card.wikipedia_url)}" target="_blank" rel="noopener" aria-label="Article Wikipédia">${IC.globe}</a>`;
    if (b === "tags") return `<button class="pkb pktg" ${at} data-a="pkall" aria-label="Choisir une étiquette">${IC.tag}</button>`;
    if (b === "themes") return `<button class="pkb pktg" ${at} data-a="pkth" aria-label="Ranger la carte dans un thème">${IC.book}</button>`;
    if (b === "price") { const p = priceOf(e); return `<button class="pkb pw" ${at} data-a="pkprice" aria-label="Prix moyen">₩${p ? `<small>${nf(p.avg)}</small>` : ""}</button>`; }
    const { L, x } = pkProp(e), t = L[0]; if (!t && !PKED) return PKP.fi ? "" : `<span class="pkb pkv pk0" ${at} aria-hidden="true"></span>`; // rien à proposer : la place reste marquée, les voisins ne bougent pas
    const ic = t ? tagFace(t.name)[0] : "", lb = !t ? "Étiquette automatique" : (x ? "Remettre " : pkSend() ? "Ne pas poser " : "Poser ") + L.map(y => y.name).join(", ");
    return `<button class="pkb pka${x ? " ex" : ""}" ${at} style="--c:${esc(t && t.color || "#888")}" data-a="${pkSend() || x ? "pkexcl" : "pkautook"}" aria-pressed="${!!t && !x}" aria-label="${esc(lb)}" title="${esc(lb)}">${!t || ic === "#" ? IC.tag : `<span>${esc(ic)}</span>`}${L.length > 1 ? `<small>+${L.length - 1}</small>` : ""}${x ? "" : `<i>✓</i>`}</button>`;
  }
  function pkHTML() {
    const e = pkCard(); if (!e) return ["", ""];
    const s = pkl(), ed = !!PKED, lf = lefty(); const fi = PKP.fi, edc = ed || !!fi && !!FED; s.cols = fpCols(); if (fi) for (const k of PKS) s[k] = null; // fiche : seulement les colonnes, tous les boutons sont dans la barre d'action
    const hasAuto = PKS.some(k => s[k] === "auto"), side = c => (c === "r") !== lf ? "r" : "l"; // côté réel à l'écran
    const pp = PKP.ent ? { L: [], x: false } : pkProp(e), prop = pp.x ? [] : pp.L, alt = !PKP.ent && (UI.automode || "case") === "case" ? autoCands(e).filter(t => !pp.L.some(y => y.id === t.id)) : [];
    const hid = hasAuto ? new Set(pp.L.map(t => t.id)) : new Set(); // l'étiquette proposée est sur son bouton, plus dans la colonne
    const okb = fi && pp.L.length ? `<button class="pkok fok" data-a="fautook" aria-label="Valider les étiquettes automatiques">Auto</button>` : "";
    const main = s.cols.includes("r") ? "r" : "l", mix = s.cols.length > 1 && fpKind("l") !== fpKind("r"); // colonne remplie en premier ; pkSplit() envoie dans l'autre ce qui n'y tient pas
    const cols = (edc ? ["r", "l"] : s.cols).map(c => {
      const on = s.cols.includes(c), sd = side(c), tg = edc ? `<button class="pst pkc" data-w="${sd}" data-a="pkcol" data-k="${c}" aria-label="${on ? "Retirer" : "Ajouter"} la colonne de ${sd === "r" ? "droite" : "gauche"}">${on ? EYEOFF : "＋"}</button>${on ? `<button class="pst pkc pkk" data-w="${sd}" data-a="pkkind" data-k="${c}" aria-label="Colonne de ${sd === "r" ? "droite" : "gauche"} : ${fpKind(c) === "themes" ? "thèmes, toucher pour les étiquettes" : "étiquettes, toucher pour les thèmes"}">${fpKind(c) === "themes" ? IC.book : IC.tag}</button>` : ""}${on ? `<button class="pst pkc pkx" data-w="${sd}" data-a="pkfix" data-k="${c}" aria-label="Colonne de ${sd === "r" ? "droite" : "gauche"} : ${fpFix(c) ? "fixe, toucher pour la faire défiler" : "défile, toucher pour la fixer"}">${fpFix(c) ? IC.pin : IC.scrol}</button>` : ""}` : "";
      if (!on) return `<div class="pkbg off" data-w="${sd}"></div>${tg}`;
      return `<div class="pkbg${edc ? " ed" : ""}" data-w="${sd}"></div><div class="pkcol${c === main || mix ? " main" : ""}" data-w="${sd}" ${fpFix(c) ? "data-fix" : ""} ${edc ? "inert" : ""}>${fpKind(c) === "themes" ? c === main || mix ? themeCol(e) : "" : c === main || mix ? okb + ficheTags(e, prop, false, alt, t => !hid.has(t.id)).replace(/data-a="ftag"/g, 'data-a="pktag"') : ""}</div>${tg}`;
    }).join("");
    const cell = k => {
      const b = s[k], at = `data-k="${k}"`; if (!ed) return b ? pkBtn(b, e, at) : "";
      if (!b) return `<button class="pkb pkv" ${at} data-a="pkadd" ${pkFree(s).length ? "" : "disabled"} aria-label="Ajouter un bouton ici">＋</button>`;
      const on = PKED.sel === k;
      return `<div class="eb pke${on ? " sel" : ""}" ${at} data-a="pksel" role="button" aria-pressed="${on}" aria-label="${PKB[b]}"><div class="ebi" inert>${pkBtn(b, e, "")}</div>${on ? pkPst(s, k) : ""}</div>`;
    };
    return [cols + PKS.map(cell).join(""), "" + (ed && PKED.add ? `<div class="pks">${addSheet("Bouton du panneau de paquet", pkFree(s).map(b => [b, PKB[b]]), "pkput", "pkaddx")}</div>` : "")
      + (PKP.tag && tagSheet ? `<div class="pks">${tagSheetHTML()}</div>` : "") + (PKP.th && thSheet ? `<div class="pks">${thSheetHTML()}</div>` : "") + (PKP.fi && FED && FED.add ? `<div class="pks">${feAddHTML().replace("Recycler", "Défausser")}</div>` : "")];
  }
  /* pastilles du bouton choisi, comme dans la fiche : déplacer, retirer */
  const pkOther = { lo: { v: "lu", h: "ro" }, lu: { v: "lo", h: "ru" }, ro: { v: "ru", h: "lo" }, ru: { v: "ro", h: "lu" } }; // v : place au-dessus ou au-dessous, h : même hauteur en face
  function pkPst(s, k) {
    const right = (k[0] === "r") !== (lefty()), up = k[1] === "u", b = (d, cl, ic, l) => `<button class="pst ${cl}" data-a="pkmv" data-d="${d}" aria-label="${l}">${ic}</button>`;
    return b("h", right ? "pl" : "pr", right ? "‹" : "›", right ? "Vers la gauche" : "Vers la droite") + b("v", up ? "pd" : "pu", up ? "↓" : "↑", up ? "Descendre" : "Monter") + `<button class="pst px" data-a="pkdel" aria-label="Retirer">✕</button>`;
  }
  /* boutons à côté de ◈ WikiUI : crayon du panneau de paquet, ou vente à noter */
  function fabX() {
    const f = root && root.querySelector(".fabx"); if (!f) return;
    const fi = PKP && PKP.fi && !UI.off && sellBtn(), h = UI.off ? "" : fi || (PKP && PKP.seen && pkCard() ? (PKP.fi ? penHTML(!!FED, "fe", "la fiche") : penHTML(!!PKED, "pk", "le panneau de paquet")) : sellBtn() || (WCSF ? "" : siteBtn()));
    if (f.dataset.h !== h) { f.dataset.h = h; f.innerHTML = h; }
  }
  /* PKN étiquettes dans la première colonne, la suite passe en haut de l'autre, qui défile. Icônes de 34 px, un peu moins si la colonne est trop basse pour PKN. Refait seulement si la hauteur ou le contenu change */
  const PKN = 10, pstY = el => el.classList.contains("pkk") ? -15 : el.classList.contains("pkx") ? 29 : -59; // pastilles d'une colonne : masquer, contenu, défilement
  const pkVoit = (c, n) => { // colonne fixe : n icônes ; une étiquette posée qui serait cachée prend la dernière place
    const L = [...c.children], ok = x => x.classList.contains("on") || x.classList.contains("res") || x.classList.contains("prop") || x.classList.contains("fok"), dehors = L.slice(n).filter(ok); let V = L.slice(0, n); for (const x of dehors) { const i = V.map(ok).lastIndexOf(false); if (i < 0) break; V.splice(i, 1); V.push(x); }
    for (const x of L) x.hidden = !V.includes(x);
  };
  function pkSplit(p) {
    const T = [...p.querySelectorAll(".pkcol")], A = p.querySelector(".pkcol.main"), B = p.querySelector(".pkcol:not(.main)"); if (!A) return;
    const pi = Math.max(30, Math.min(34, Math.floor((A.clientHeight - 24 - (PKN - 1) * 5) / PKN))), tient = Math.max(1, Math.floor((A.clientHeight - 24 + 5) / (pi + 5))), fx = c => c.hasAttribute("data-fix"); p.style.setProperty("--pki", pi + "px");
    const k = A.clientHeight + "|" + T.map(c => c.children.length + (fx(c) ? "x" : "")); if (A.dataset.h === k) return;
    if (B) {
      const L = [...A.children, ...B.children], y = B.scrollTop, fB = fx(B) && !fx(A), n = fB || fx(A) ? tient : PKN; // une seule des deux est fixe : elle prend les premières, l'autre défile avec la suite
      A.append(...(fB ? L.slice(n) : L.slice(0, n))); B.append(...(fB ? L.slice(0, n) : L.slice(n))); B.scrollTop = y;
      const g = p.querySelector(`.pkbg:not(.ed)[data-w="${B.dataset.w}"]`); if (g) g.style.visibility = B.children.length ? "" : "hidden";
    }
    for (const c of T) if (fx(c)) pkVoit(c, tient);
    A.dataset.h = A.clientHeight + "|" + T.map(c => c.children.length + (fx(c) ? "x" : ""));
  }
  let PKW = load("pkw", {}); // largeur d'écran → plus grande largeur vue du bouton « Encore N cartes »
  /* Panneau accroché à la page (0.48) : PKH, ajouté dans le bloc fixe qui entoure la carte (paquet : autour de la carte qui glisse ; fiche, sur téléphone : autour de la carte).
     Il défile avec la page et ne bouge pas quand la carte s'anime. Bloc non reconnu, paquet terminé ou fiche sur ordinateur : panneau posé dans #wcx, comme avant. Les fenêtres (.pks) restent toujours dans #wcx */
  let PKH = null;
  function pkHost() {
    if (PKP.fi) return innerWidth < 768 ? PKP.fi.parentNode : null;
    if (!/^\/pulls/.test(location.pathname)) return null;
    const f = document.querySelector('main [class*="animate-card-flip"]'), c = f && f.parentElement; return c && getComputedStyle(c).position === "relative" ? c : null;
  }
  function pkPanel() { // l'élément .pkp des colonnes et des boutons, au bon endroit
    const w = pkHost(); let q = root.querySelector(":scope>.pkp"); if (!q) { q = document.createElement("div"); q.className = "pkp first"; root.appendChild(q); setTimeout(() => q.classList.remove("first"), 400); }
    if (!w) { if (PKH) PKH.remove(); return q; }
    if (!document.getElementById("wcx-site")) siteStyle();
    if (!PKH) { PKH = hote(); PKH.innerHTML = '<div class="pkp"></div>'; }
    PKH.className = "wcx-in wcx-pk" + (lefty() ? " lefty" : ""); if (PKH.parentNode !== w) w.appendChild(PKH); return PKH.firstElementChild;
  }
  /* placement : tout se mesure sur la page du site (lecture seule). Colonnes : à droite de l'écran, du haut au bas de la carte ; à gauche, dès le dessous de ◈ WikiUI ; sans couvrir un bouton du site.
     Boutons : le premier sur la ligne de « Continuer / Encore N cartes », le second au-dessus ; si un bouton du site est là, ils montent. */
  function pkGeom() {
    const e = root && pkCard(), p = e && root.querySelector(":scope>.pkp") && pkPanel(); if (!p) return; if (!p.firstElementChild) return pkRender(); if (PKP.fi) return pkGeomF(p);
    const H = innerHeight, G = 10, B = 44, X = 6, C = PKH && PKH.isConnected ? PKH.parentNode : null, mn = C && C.closest("main"), mr = mn && mn.getBoundingClientRect(), W0 = mr ? mr.left : 0, W = mr ? mr.left + mn.clientWidth : innerWidth, O = C ? PKH.getBoundingClientRect() : { left: 0, top: 0 }; // G : écart en hauteur ; O : origine du panneau ; W0 / W : bords de la page
    if (C && mn && mn.scrollTop > 2 && PKP.geo === C) { pkSplit(p); return; } PKP.geo = C; // page défilée : le panneau défile avec elle, rien à recalculer
    const S = []; let cb = null, ct = null;
    for (const b of document.querySelectorAll("button,a,[role=button]")) { if (root.contains(b) || b.closest(".wcx-in") || C && C.contains(b)) continue; const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.height > 120 || r.bottom < 0 || r.top > H) continue; S.push(r); if (!cb && r.width > 60 && /^(Continuer|Encore \d+ cartes?)$/.test((b.textContent || "").trim())) cb = r; }
    // la carte : le bloc qui contient son titre ; à défaut, entre « Carte N / 5 » et le bouton du bas
    const t = e.card.wikipedia_title; let cd = null;
    // le premier bloc assez grand peut n'être que le texte, sous l'image : on remonte tant que la largeur reste la même et qu'on n'englobe ni le compteur ni un bouton placé plus bas
    const whole = (n, r) => { for (let m = n.parentElement; m && m !== document.body; m = m.parentElement) { const q = m.getBoundingClientRect(); if (Math.abs(q.width - r.width) > 12 || q.height > H * .8 || q.top < 30 || /Carte\s*\d+\s*\/\s*\d+/.test(m.textContent) || S.some(b => b.top >= r.bottom - 4 && b.bottom <= q.bottom + 4 && b.left >= q.left - 4 && b.right <= q.right + 4)) break; r = q; } return r; };
    if (C) { const f = C.querySelector('[class*="animate-card-flip"]'), c = f && (f.querySelector("[data-wcs-card]") || f.firstElementChild), q = C.getBoundingClientRect(); if (c && c.offsetHeight > 100) { const w = c.offsetWidth, h = c.offsetHeight, m = q.left + q.width / 2, t0 = q.top + (q.height - h) / 2; cd = { left: m - w / 2, right: m + w / 2, top: t0, bottom: t0 + h, width: w, height: h }; } } // taille de mise en page : l'animation de la carte n'y change rien
    else for (const h of document.querySelectorAll("h1,h2,h3,h4,p,div,span")) {
      if (root.contains(h) || h.children.length > 2 || h.closest(".wcx-in")) continue; const x = (h.textContent || "").trim();
      if (!ct && /^Carte\s*\d+\s*\/\s*\d+$/.test(x)) { const r = h.getBoundingClientRect(); if (r.height) ct = r; }
      if (cd || x !== t) continue;
      for (let n = h; n && n !== document.body; n = n.parentElement) { const r = n.getBoundingClientRect(); if (r.width > W * .55 && r.height > H * .3) { if (r.height < H * .8 && r.top > 30 && r.left > -9 && r.right < W + 9) cd = whole(n, r); break; } }
    }
    // le bouton du site change de largeur (« Encore 1 carte », « Encore 4 cartes », « Continuer ») et disparaît un instant entre deux cartes :
    // on réserve toujours la plus grande largeur vue sur cet écran et on garde le dernier repère, sinon nos boutons changent de place d'une carte à l'autre
    const M = PKP.mem && PKP.mem.s === W + "x" + H ? PKP.mem : PKP.mem = { s: W + "x" + H };
    if (cb) { if (cb.width > (PKW[W] || 182)) { PKW[W] = Math.ceil(cb.width); store("pkw", PKW); } S.splice(S.indexOf(cb), 1); M.cb = cb; } else cb = M.cb || null;
    if (cb) { const w = Math.max(cb.width, PKW[W] || 182), m = cb.left + cb.width / 2; S.push({ left: m - w / 2, right: m + w / 2, top: cb.top, bottom: cb.bottom }); }
    if (cd) M.cd = cd; else cd = M.cd || null;
    const cy = cb ? cb.top + cb.height / 2 : H - 90; // sans repère, au-dessus de la barre du site
    let top = cd ? cd.top : ct && ct.top < H * .4 ? ct.bottom + G : 96, bot = cd ? cd.bottom : (cb ? cb.top : cy - B / 2) - G;
    top = Math.max(50, top); bot = Math.min(bot, H - 60);
    const hit = (l, t0, r, b) => S.some(q => q.left < r + 4 && q.right > l - 4 && q.top < b + 4 && q.bottom > t0 - 4);
    const fb = root.querySelector(".fabs").getBoundingClientRect().bottom; // bas de la rangée ◈ WikiUI
    const lf = lefty(), sd = k => (k[0] === "r") !== lf ? "r" : "l", U = { l: 0, r: 0 };
    // ligne du bas puis au-dessus, de plus en plus haut si c'est pris ; U = nombre de rangées occupées au-dessus de la ligne. Une place vide garde son rang, l'autre bouton ne bouge pas
    const P = new Map();
    for (const c of ["l", "r"]) {
      let n = 0; for (const el of [...p.querySelectorAll(":scope>[data-k]:not(.pst)")].filter(x => /^[lr][ou]$/.test(x.dataset.k) && sd(x.dataset.k) === c).sort((a, b) => a.dataset.k[1] < b.dataset.k[1] ? -1 : 1)) {
        const w = el.offsetWidth, l = c === "l" ? W0 + X : W - X - w; if (el.dataset.k[1] === "u") n = Math.max(n, 1);
        while (n < 7 && hit(l, cy - (B + G) * n - B / 2, l + w, cy - (B + G) * n + B / 2)) n++;
        P.set(el, [l, cy - (B + G) * n - B / 2]); U[c] = n; n++;
      }
    }
    const YY = [];
    for (const [el, [l, y]] of P) { el.style.left = Math.round(l - O.left) + "px"; el.style.top = Math.round(y - O.top) + "px"; }
    for (const c of ["l", "r"]) {
      const L = p.querySelectorAll(`[data-w="${c}"]`); if (!L.length) continue;
      let a = top, b = U[c] ? Math.min(bot, cy - (B + G) * U[c] - B / 2 - G) : Math.min(bot, cy - B / 2 - G); const x0 = c === "l" ? W0 + 5 : W - 53, x1 = x0 + 48, mid = (a + b) / 2;
      for (const q of S) if (q.left < x1 && q.right > x0 && q.bottom > a && q.top < b) { if ((q.top + q.bottom) / 2 < mid) a = Math.max(a, q.bottom + 8); else b = Math.min(b, q.top - 8); }
      if (c === "l" && a < fb + G) a = fb + G; YY.push([c, L, a, b]);
    }
    const a = Math.max(...YY.map(y => y[2])), b = Math.min(...YY.map(y => y[3])); // même hauteur des deux côtés : celle de la carte (Gabriel, 28/12)
    for (const [c, L] of YY) {
      for (const el of L) { const k = el.classList.contains("pkc"); if (C) { el.style.right = "auto"; el.style.left = Math.round((c === "l" ? W0 + (k ? 14 : 5) : W - (k ? 14 : 5) - el.offsetWidth) - O.left) + "px"; } if (k) { el.style.top = Math.round((a + b) / 2 + pstY(el) - O.top) + "px"; continue; } el.style.top = Math.round(a - O.top) + "px"; el.style.height = Math.max(0, Math.round(b - a)) + "px"; }
    }
    pkSplit(p);
  }
  /* dans une fiche : deux colonnes identiques le long de la carte. Téléphone : aux bords de l'écran ; ordinateur : de chaque côté de la fenêtre.
     Téléphone : accroché à la fiche (PKH), il défile avec la carte. Ordinateur : il s'efface dès qu'on fait défiler, ou si une autre fenêtre du site passe devant */
  function pkGeomF(p) {
    const z = PKP.fi.closest(".sheet-panel") || ENCH && ENCH.P, r = PKP.fi.getBoundingClientRect(), W = innerWidth, C = PKH && PKH.isConnected; if (!z || !r.height) { p.classList.add("cache"); return; }
    const q = z.getBoundingClientRect(), out = W >= 768, xl = out ? Math.max(0, q.left - 60) : 0, xr = out ? Math.min(W, q.right + 60) : W;
    let sc = 0; for (let n = PKP.fi.parentElement; n && n !== document.body; n = n.parentElement) sc += n.scrollTop; // fiche défilée
    const f = !PKP.tag && !PKP.th && !PKED && document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 4, Math.max(4, r.top + r.height / 2)));
    p.classList.toggle("cache", !C && !PKP.tag && !PKP.th && (sc > 12 || !!f && !z.contains(f) && !root.contains(f)));
    const O = C ? PKH.getBoundingClientRect() : { left: 0, top: 0 }, a = C ? r.top - O.top : Math.max(r.top, 50), b = C ? a + r.height : r.bottom; // les deux colonnes sont identiques : toute la hauteur de la carte
    for (const c of ["l", "r"]) for (const el of p.querySelectorAll(`[data-w="${c}"]`)) {
      const k = el.classList.contains("pkc"); if (out) el.style[c === "l" ? "left" : "right"] = (c === "l" ? xl : W - xr) + (k ? 14 : 5) + "px"; else if (C) { el.style.right = "auto"; el.style.left = Math.round((c === "l" ? k ? 14 : 5 : W - (k ? 14 : 5) - el.offsetWidth) - O.left) + "px"; }
      if (k) el.style.top = Math.round((a + b) / 2 + pstY(el)) + "px"; else { el.style.top = Math.round(a) + "px"; el.style.height = Math.max(0, Math.round(b - a)) + "px"; }
    }
    pkSplit(p);
  }
  document.addEventListener("scroll", () => { if (PKP && PKP.fi) pkGeom(); }, { capture: true, passive: true });
  function pkRender() {
    if (!root) return;
    if (PKP && PKP.tag && !tagSheet) { PKP.tag = false; if (!PKP.fi) ficheId = null; } // fenêtre d'étiquettes refermée
    if (!PKP || !PKP.seen || UI.off) { const q = root.querySelector(":scope>.pkp"); if (q) q.remove(); if (PKH) { PKH.remove(); PKH.firstElementChild.innerHTML = ""; } PKED = null; fabX(); return; }
    const p = pkPanel(), q = root.querySelector(":scope>.pkp"), [h, w] = pkHTML(), Y = {}; for (const c of p.querySelectorAll(".pkcol")) Y[c.dataset.w] = c.scrollTop;
    for (const x of [p, q]) x.classList.toggle("fi", !!PKP.fi);
    if (p === q) p.innerHTML = h + w; else { p.innerHTML = h; if (q.innerHTML !== w) q.innerHTML = w; q.classList.remove("cache"); }
    if (PKP.fi) ficheBarre(); pkGeom(); if (!PKP.jump) for (const c of p.querySelectorAll(".pkcol")) c.scrollTop = Y[c.dataset.w] || 0; PKP.jump = false; fabX();
  }
  /* ---------- marché : notifications, dernières ventes, origine des cartes (0.26) ----------
     Tout est capté au passage dans les réponses que le site charge déjà : aucune requête en plus. */
  let MKT = load("mkt", {}), SALES = load("sales", {}), PACKO = load("packo", {});
  function absorbNotifs(j) {
    const list = Array.isArray(j) ? j : (j && (j.notifications || j.items || j.data || j.results)) || [];
    if (!Array.isArray(list) || !list.length) return;
    let ch = false;
    for (const n of list) {
      if (!n || typeof n !== "object") continue;
      const t = String(n.type || n.kind || n.event || ""); if (!/marketplace|trade|auction/.test(t)) continue;
      const d = Object.assign({}, n.data || {}, n.payload || {}, n.metadata || {}, n.meta || {});
      const at = Date.parse(n.created_at || n.createdAt || d.created_at || "") || 0, key = String(n.id || t + "|" + at);
      if (MKT[key]) continue;
      const msg = String(n.message || n.body || n.text || d.message || "");
      let price = d.final_price ?? d.price ?? d.amount ?? n.final_price ?? null;
      if (price == null) { const m = msg.match(/(\d[\d\s\u202f\u00a0]*)\s*wikibidou/i); if (m) price = +m[1].replace(/\D/g, ""); }
      MKT[key] = { t, cid: d.card_id || n.card_id || d.user_card_id || null, price: price == null ? null : +price, at, ti: d.card_title || d.title || null };
      ch = true;
      if (/auction_unsold/.test(t)) { const cid = MKT[key].cid; let u = false; for (const [id, x] of sales()) if ((id === cid || x.e.card.id === cid) && at > x.at) { saleBack(id); u = true; } if (u) { saveCards(); saveAside(); } } // carte rendue : de retour dans la collection
    }
    if (!ch) return;
    const ks = Object.keys(MKT).sort((a, b) => MKT[b].at - MKT[a].at); for (const k of ks.slice(400)) delete MKT[k]; // les 400 plus récentes
    store("mkt", MKT); if (UI.open) render();
  }
  function absorbSales(cardId, rar, j) {
    const list = Array.isArray(j) ? j : (j && (j.sales || j.items || j.data)) || []; if (!Array.isArray(list)) return;
    const rec = SALES[cardId] || {}, r = rar || (list[0] && list[0].rarity) || "?";
    rec[r] = list.slice(0, 5).map(x => ({ p: +(x.final_price ?? x.price ?? x.amount ?? 0), at: Date.parse(x.settled_at || x.created_at || "") || 0 }));
    rec._at = Date.now(); SALES[cardId] = rec;
    const ks = Object.keys(SALES); if (ks.length > 800) { ks.sort((a, b) => SALES[a]._at - SALES[b]._at); for (const k of ks.slice(0, ks.length - 800)) delete SALES[k]; }
    store("sales", SALES);
  }
  /* d'où vient un exemplaire : paquet (vu à l'ouverture), enchère remportée ou échange (notification à quelques minutes de l'obtention) */
  function originOf(e) {
    if (PACKO[e.id]) return { k: "pack", l: "Booster" };
    const t0 = Date.parse(e.obtained_at) || 0; if (!t0) return null;
    let best = null;
    for (const x of Object.values(MKT)) {
      if (!/auction_won|trade_(accept|complet|done)/.test(x.t) || !(x.cid === e.card.id || x.cid === e.id)) continue;
      const dt = Math.abs(x.at - t0); if (dt < 30 * 60e3 && (!best || dt < best.dt)) best = { dt, x };
    }
    if (!best) return null;
    return /auction_won/.test(best.x.t) ? { k: "auc", l: "Enchère" + (best.x.price != null ? " · " + nf(best.x.price) + " W" : ""), p: best.x.price } : { k: "trade", l: "Échange" };
  }
  const salesOf = (cid, r) => (SALES[cid] && SALES[cid][r]) || null;
  const salesHTML = S => S && S.length ? S.map(x => `<i>${nf(x.p)} W<small>${x.at ? dshort(x.at) : ""}</small></i>`).join("") : "";

  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
    try { captureAuth(url, input, init); } catch (e) {}
    { let w = null; try { w = wvFetch(url, input, init); } catch (e) {} if (w) return w; } // vue de WikiUI dans la Collection du site
    const p = nativeFetch(input, init);
    netRecord(url, input, init, p); try { wvMut(url, init, p); } catch (e) {}
    try {
      if (/\/rpc\/(get_my_profile|sync_profile_packs)/.test(url)) p.then(r => r.clone().json()).then(absorbProfile).catch(() => {});
      if (/\/api\/profile\/[^/?]+/.test(url)) p.then(r => r.clone().json()).then(j => { const t = j && j.isOwn && j.identity && j.identity.title; if (t && ACC) { ACC.title = { t: t.title, ic: t.icon || "" }; store("acct", ACC); } }).catch(() => {}); // titre affiché sur le profil (capté quand le site ouvre ta page profil)
      if (/\/api\/marketplace\/mine(\?|$)/.test(url)) p.then(r => r.clone().json()).then(j => { if (j && j.maxConcurrentAuctions != null) { ACC = ACC || {}; ACC.auc = { n: j.sellingCount || 0, max: j.maxConcurrentAuctions, at: Date.now() }; store("acct", ACC); if (!ACC.auc.n) { let u = false; for (const [, x] of sales()) if (Date.now() - x.at > 6e4 && saleEnd(x) > Date.now()) { x.fin = Date.now() - SALEPAD - 1; u = true; } if (u) saveAside(); } saleCap(); } }).catch(() => {}); // aucune enchère en cours : les ventes notées sont terminées
      if (/\/api\/notifications(\?|$)/.test(url)) p.then(r => r.clone().json()).then(absorbNotifs).catch(() => {});
      { const ms = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/sales(?:\?.*rarity=([A-Z]+))?/); if (ms) p.then(r => r.clone().json()).then(j => { absorbSales(ms[1], ms[2], j); if (UI.open) render(); }).catch(() => {}); }
      if (/\/api\/marketplace(\?|$)/.test(url) && String((init && init.method) || (input && input.method) || "GET").toUpperCase() === "POST") { // mise aux enchères faite sur le site : exemplaire verrouillé tout de suite
        let cid = null, dur = 0, px = 0; try { const b = JSON.parse(init && init.body || "{}"); cid = b.card_id; dur = +b.duration_minutes || 0; px = +b.base_amount || 0; } catch (e) {}
        p.then(r => { if (r.ok && cid) { const ok = saleStart(cid, dur ? Date.now() + dur * 6e4 : null, px, dur); if (ACC && ACC.auc) { ACC.auc.n++; store("acct", ACC); } if (ok) toast("🔒 Rangée dans la liste " + mB("En vente") + (dur ? "\n" + saleTime(ASIDE[cid]) : "")); if (UI.open) render(); } }).catch(() => {});
      }
      if (/\/api\/packs\/open(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(absorbPack).catch(() => {});
      }
    } catch (e) {}
    try {
      if (/\/api\/user-cards\/.*discard/.test(url)) { // carte défaussée avec le bouton du site : elle quitte aussi WikiUI (sinon, à la synchro suivante)
        const ids = new Set(url.match(/[0-9a-f]{8}-[0-9a-f-]{27}/g) || []); try { const b = JSON.parse(init && init.body || "{}"); for (const v of Object.values(b).flat()) if (typeof v === "string") ids.add(v); } catch (e) {}
        p.then(r => { if (!r.ok) return; let n = 0; for (const id of ids) if (DB[id]) { n++; if ((DB[id].count || 1) > 1) DB[id].count--; else delete DB[id]; } if (n) { saveCards(); render(); } }).catch(() => {});
      }
      if (/\/api\/my-collection(\?|$)/.test(url)) {
        p.then(r => r.clone().json()).then(j => { absorbCollection(j, false); absorbWish(url, j); wvPend(j); if (UI.open) render(); }).catch(() => {});
      }
      const m = url.match(/\/api\/marketplace\/cards\/([0-9a-f-]{36})\/price-history/);
      if (m) p.then(r => r.clone().json()).then(j => { absorbPrice(m[1], j); if (UI.open) render(); }).catch(() => {});
    } catch (e) {}
    return p;
  };

  /* ---------- cartes en vente ou parties (0.38) ----------
     Une carte en vente ou partie n'est plus dans DB (la collection) : elle attend dans la RÉSERVE, avec ses étiquettes.
     ASIDE[id] = { e, at, k, fin, part } : k « sale » (en vente, fin = heure de fin ou null si inconnue, px = mise de départ, dur = durée en minutes) ou « gone » (partie, gardée 30 jours au cas où elle reviendrait).
     part = un exemplaire parmi plusieurs : la carte reste aussi dans la collection.
     La liste de WikiMasters fait foi : settle() range chaque carte après une synchro. Aucune requête en plus. */
  let ASIDE = load("aside", {}), saleSheet = false;
  const SALEPAD = 10 * 60e3; // le site met un moment à conclure une enchère
  const saleEnd = x => (x.fin || x.at + 432e5) + SALEPAD; // fin inconnue : 12 h, la durée la plus longue du site
  const onSale = id => { const x = ASIDE[id]; return !!x && x.k === "sale" && !x.part && Date.now() < saleEnd(x); };
  const sales = () => Object.entries(ASIDE).filter(([, x]) => x.k === "sale").sort((a, b) => saleEnd(a[1]) - saleEnd(b[1]));
  const saleOn = x => saleEnd(x) > Date.now(); // encore en cours, d'après ce que WikiUI sait
  const saleDue = () => sales().some(([, x]) => saleEnd(x) < Date.now() && saleEnd(x) > (META.syncedAt || 0)); // une enchère s'est terminée depuis la dernière synchro
  /* jamais plus d'enchères en cours que la limite du site : au-delà, les plus anciennes sans heure de fin sont terminées (triées à la synchro) */
  function saleCap() {
    const L = sales().filter(([, x]) => saleOn(x)), n = L.length - ((ACC && ACC.auc && ACC.auc.max) || 5); if (n <= 0) return;
    const O = L.filter(([, x]) => !x.fin).sort((a, b) => a[1].at - b[1].at).slice(0, n); if (!O.length) return;
    for (const [, x] of O) x.fin = Date.now() - SALEPAD - 1;
    saveAside();
  }
  function saveAside() {
    const G = Object.keys(ASIDE).filter(id => ASIDE[id].k === "gone").sort((a, b) => ASIDE[b].at - ASIDE[a].at);
    G.forEach((id, i) => { if (i >= 400 || Date.now() - ASIDE[id].at > 30 * 864e5) delete ASIDE[id]; });
    store("aside", ASIDE);
  }
  /* carte lue sur WikiMasters : dans la collection, sauf si elle est en vente */
  function putCard(e) {
    const s = slim(e); if (onSale(s.id)) { ASIDE[s.id].e = s; return false; }
    if (ASIDE[s.id] && !ASIDE[s.id].part) delete ASIDE[s.id];
    DB[s.id] = s; return true;
  }
  function saleStart(id, fin, px, dur) {
    const e = DB[id] || (ASIDE[id] && ASIDE[id].e); if (!e) return false;
    const part = (e.count || 1) > 1; ASIDE[id] = { e, at: Date.now(), k: "sale", fin: fin || null }; if (px) ASIDE[id].px = px; if (dur) ASIDE[id].dur = dur; if (part) ASIDE[id].part = true; else delete DB[id];
    let pd = false; for (const [i, y] of Object.entries(PREP)) { const z = DB[i]; if (i === id || (z && z.card.id === e.card.id && rarOf(z) === rarOf(e))) { delete PREP[i]; pd = true; } } if (pd) savePrep(); // lancée : elle quitte « À lancer »
    saveCards(); saveAside(); saleCap(); return true;
  }
  function saleBack(id) {
    const x = ASIDE[id]; if (!x) return; delete ASIDE[id]; if (x.part || DB[id]) return;
    if (TAGS.length) x.e.tags = (x.e.tags || []).filter(t => TAGS.some(g => g.id === t.id)); // étiquettes supprimées entre-temps
    DB[id] = x.e;
  }
  /* have : identifiants que WikiMasters dit être à toi */
  function settle(have) {
    const now = Date.now(), r = { gone: 0, sold: 0, back: 0 };
    for (const id of Object.keys(DB)) if (!have.has(id)) { ASIDE[id] = { e: DB[id], at: now, k: "gone" }; delete DB[id]; r.gone++; }
    for (const [id, x] of Object.entries(ASIDE)) {
      if (x.k === "sale" && now < saleEnd(x)) continue;
      if (x.part) delete ASIDE[id];
      else if (have.has(id)) { saleBack(id); r.back++; }
      else if (x.k === "sale") { x.k = "gone"; x.at = now; r.sold++; }
    }
    let pd = false; for (const id of Object.keys(PREP)) if (!DB[id] && !onSale(id)) { delete PREP[id]; pd = true; } if (pd) savePrep();
    saveAside(); return r;
  }
  const saleTime = x => {
    const t = x.fin || 0; if (!saleOn(x)) return "Terminée";
    if (!t) return "Fin inconnue";
    const d = new Date(t), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return t < Date.now() ? "Se termine" : "Fin " + (d.toDateString() === new Date().toDateString() ? "" : `le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} `) + "à " + h;
  };
  const durTxt = m => m ? (m < 60 ? m + " min" : m / 60 + " h") : "durée non lue";
  const salePill = () => { const S = sales(), n = S.filter(([, x]) => saleOn(x)).length, z = S.length - n, m = preps().length, T = [n && `🔒 En vente · ${n}`, z && `À vérifier · ${z}`, m && `À lancer · ${m}`].filter(Boolean); return T.length ? `<button class="chip qchip" data-a="sales">${T.join(" · ")}</button>` : ""; };
  function saleSheetHTML() {
    const L = sales(), P = preps(), S = [["En vente", L.filter(([, x]) => saleOn(x))], ["Terminées, à vérifier", L.filter(([, x]) => !saleOn(x))]];
    const row = (e, l2, l3, btn) => `<div class="slr"><div class="tile">${card(e, true)}</div><div class="slt"><b>${esc(e.card.wikipedia_title)}</b><span>${l2}</span><small>${l3}</small></div>${btn}</div>`;
    const avg = e => { const p = priceOf(e); return p ? `prix moyen ${nf(p.avg)} W` : "prix moyen inconnu"; }, sep = " · ";
    return `<div class="scrim" data-a="salesx"></div><div class="sheet float sls"><div class="grab"></div>
      <div class="slb">${S.map(([t, M]) => (M.length ? `<h4>${t} · ${M.length}</h4>` : "") + M.map(([id, x]) => row(x.e, saleTime(x), [x.px ? `mise ${nf(x.px)} W` : "", x.dur ? durTxt(x.dur) : "", avg(x.e), x.part ? "un exemplaire sur " + x.e.count : ""].filter(Boolean).join(sep), `<button class="btn ghost" data-a="saleback" data-id="${id}">${x.part ? "Retirer" : "Remettre"}</button>`)).join("")).join("")}
      ${P.length ? `<h4>À lancer · ${P.length}</h4>${P.map(([id, x]) => row(DB[id], `${x.px ? nf(x.px) + " W" : "mise non lue"}${sep}${durTxt(x.dur)}`, avg(DB[id]), `<button class="ic" data-a="prepx" data-id="${id}" aria-label="Retirer de la liste" title="Retirer de la liste">${IC.x}</button>`)).join("")}` : ""}</div>
      ${L.length ? `<p class="sm">Vendue, une carte disparaît à la synchro. Invendue, elle revient dans ta collection avec ses étiquettes. <b>${L.every(([, x]) => x.part) ? "Retirer" : "Remettre"}</b> sert si WikiUI s'est trompée.</p>` : ""}${P.length ? `<p class="sm"><b>À lancer</b> est un pense-bête : les cartes restent dans ta collection, tu lances la vente sur WikiMasters.</p>` : ""}
      <div class="row end">${L.length ? `<button class="btn" data-a="sync">Vérifier maintenant</button>` : ""}<button class="ic" data-a="salesx" aria-label="Fermer">${IC.x}</button></div></div>`;
  }
  /* ---------- ventes préparées (0.39) : PREP[id] = { px : mise de départ, dur : minutes, at } ----------
     La fenêtre « Mettre aux enchères » du site est LUE (titre, rareté, mise, durée) quand elle est ouverte ; un petit bouton à côté de
     ◈ WikiUI garde ces valeurs. WikiUI ne remplit rien et ne lance rien. La structure du site n'est pas connue : tout se repère au texte. */
  let PREP = load("prep", {}), SELLW = null; // SELLW : fenêtre du site lue, null si fermée
  const savePrep = () => store("prep", PREP), preps = () => Object.entries(PREP).filter(([id]) => DB[id] && !onSale(id)).sort((a, b) => a[1].at - b[1].at);
  function sellRead() {
    let w = null; for (const b of document.querySelectorAll("button")) if (!root.contains(b) && /^Lancer l.ench/i.test(b.textContent.trim())) { w = b; break; }
    while (w && w !== document.documentElement && !(w.querySelector("input") && /Mettre aux ench/i.test(w.textContent))) w = w.parentElement;
    if (!w || w === document.documentElement) return null;
    const T = [], tw = document.createTreeWalker(w, NodeFilter.SHOW_TEXT); while (tw.nextNode()) { if (root.contains(tw.currentNode)) continue; const t = tw.currentNode.nodeValue.replace(/\s+/g, " ").trim(); if (t) T.push(t); }
    const inp = [...w.querySelectorAll("input")].find(i => !root.contains(i) && !/radio|checkbox|hidden|search/.test(i.type) && /\d/.test(i.value)), px = inp ? +inp.value.replace(/\D/g, "") : 0;
    // durée choisie : l'état annoncé par le bouton, sinon le seul dont les couleurs diffèrent des autres
    const D0 = [...w.querySelectorAll("button,label,[role=radio]")].map(b => { const m = b.textContent.trim().match(/^(\d+)\s*(min|h)$/i); return m && !root.contains(b) ? { b, m: +m[1] * (m[2].toLowerCase() === "h" ? 60 : 1) } : null; }).filter(Boolean);
    const on = b => ["aria-pressed", "aria-checked", "aria-selected"].some(a => b.getAttribute(a) === "true") || /^(on|active|checked)$/.test(b.dataset.state || "") || !!b.querySelector("input:checked");
    let c = D0.filter(x => on(x.b)); if (c.length !== 1) { const G = {}; for (const x of D0) { const s = getComputedStyle(x.b), k = [s.backgroundColor, s.backgroundImage, s.borderTopColor, s.color, s.boxShadow].join("|"); (G[k] = G[k] || []).push(x); } c = Object.values(G).filter(g => g.length === 1).map(g => g[0]); }
    const dur = c.length === 1 ? c[0].m : 0, rar = T.find(t => RAR.includes(t)), by = new Map(); for (const e of all()) { const k = e.card.wikipedia_title.replace(/\s+/g, " ").trim(); (by.get(k) || by.set(k, []).get(k)).push(e); }
    const no = /^(Mettre aux|Mise de d|Durée|Annuler|Lancer|March)/i, t = T.find(x => by.has(x) && !no.test(x)) || T.find(x => by.has(x)), E = t ? by.get(t) : [], e = E.find(x => rarOf(x) === rar) || (rar ? null : E[0]) || null;
    return { id: e ? e.id : null, px, dur };
  }
  function sellWatch() {
    const n = !root || UI.off || UI.open || document.hidden ? null : sellRead(); if (JSON.stringify(n) === JSON.stringify(SELLW)) return;
    SELLW = n; fabX();
  }
  const sellSame = () => { const x = SELLW && PREP[SELLW.id]; return !!x && x.px === SELLW.px && x.dur === SELLW.dur; };
  const sellBtn = () => SELLW ? `<button class="fab sel${sellSame() ? " ok" : ""}" data-a="prepadd" aria-label="Noter cette vente dans la liste À lancer">${sellSame() ? "Notée" : "＋ À lancer"}</button>` : "";
  /* cadenas d'avant la 0.38 : les récents vont dans la réserve, les autres sont triés à la première synchro */
  function saleMigrate() {
    const old = load("locked", null); if (!old) return false;
    let n = 0; for (const [id, at] of Object.entries(old)) { n++; if (Date.now() - at < 864e5 && saleStart(id, null)) ASIDE[id].at = at; }
    saveAside(); try { localStorage.removeItem(K + "locked"); } catch (e) {}
    if (n) { META.syncedAt = 0; saveMeta(); } return n > 0;
  }
  /* file de prix : les cartes parties en sortent d'elles-mêmes */
  function qClean() { if (!dbReady || !QUEUE.length || !all().length) return; const Q = QUEUE.filter(id => DB[id]); if (Q.length !== QUEUE.length) { QUEUE = Q; saveQ(); } }

  /* ---------- synchronisation : mêmes pages que le site, une à une, à ta demande ---------- */
  let syncing = null;
  /* pendant la synchro, seul le bandeau d'état est mis à jour : on ne recrée pas les zones qui défilent (sinon Safari iPhone les fige) */
  function syncUI() {
    if (setOn() && syncing) { const b = $R(".psync .sm"); if (b) b.textContent = `${syncing.full ? "Synchro complète" : "Synchro"}… page ${syncing.page} · ${syncing.n} cartes`; }
    if (!root || !UI.open) return;
    const b = root.querySelector(".app .sbar");
    if (b && syncing) { b.textContent = `${syncing.full ? "Synchro complète" : "Synchro rapide"}… page ${syncing.page} · ${syncing.n} cartes lues`; return; }
    if (!designOpen && !ficheId) render();
  }
  /* synchro rapide : s'arrête dès que deux pages d'affilée ne contiennent rien de nouveau.
     synchro complète : relit tout, et retire les cartes vendues ou recyclées. */
  const sig = e => [e.count, e.starred, (e.tags || []).map(t => t.id).sort().join(",")].join("|");
  /* cartes vendues, recyclées ou parties : la synchro rapide ne lit que les cartes récentes et ne voit pas les départs.
     On relit la liste des identifiants de TES cartes (colonne id seulement, 1000 par page) et settle() (06-vente.js) range celles qui n'y sont plus.
     Rien ne bouge si une page échoue ou si la liste paraît incomplète : le message de fin le dit. */
  async function sweepGone(seen) {
    const me = uid(); if (!me) throw new Error("compte pas encore reconnu.");
    const have = new Set(seen);
    for (let off = 0, first = 0, n = 1; off < 100000; n++) { // on avance du nombre reçu : le serveur peut en donner moins de 1000 par page
      if (syncing) { syncing.page = "vérif. " + n; syncUI(); }
      const r = await rest("GET", `user_cards?select=id&user_id=eq.${me}&order=id&limit=1000&offset=${off}`, null, "return=representation");
      if (!Array.isArray(r)) throw new Error("réponse illisible.");
      for (const x of r) have.add(x.id);
      first = first || r.length; off += r.length; if (!r.length || r.length < first) break;
      await new Promise(res => setTimeout(res, 300));
    }
    const ids = Object.keys(DB), gone = ids.filter(id => !have.has(id)).length;
    if (!have.size || gone > ids.length * 0.3) throw new Error("liste incomplète."); // garde-fou : réponse anormale
    return settle(have);
  }
  async function sync(full) {
    if (syncing || !dbReady) return;
    full = full || !Object.keys(DB).length;
    syncing = { page: 0, n: 0, full }; saleSheet = false; render();
    const fresh = full ? {} : null, seen = new Set(); let calm = 0, changed = 0;
    try {
      for (let page = 0; page < 300; page++) {
        syncing.page = page + 1; syncUI();
        const r = await nativeFetch(`/api/my-collection?page=${page}&stats=0&sort=recent`, { credentials: "same-origin" });
        if (r.status === 401) throw new Error("Session expirée : reconnecte-toi à WikiMasters.");
        if (!r.ok) throw new Error("WikiMasters a répondu " + r.status + ".");
        const j = await r.json(), list = j.collection || [];
        let news = 0;
        for (const e of list) {
          if (!e || !e.id || !e.card) continue;
          seen.add(e.id); if (full) { fresh[e.id] = e; continue; }
          const o = DB[e.id]; if (putCard(e) && (!o || sig(o) !== sig(DB[e.id]))) news++;
        }
        changed += news; syncing.n += list.length;
        if (list.length < 50) break;
        if (!full) { calm = news ? 0 : calm + 1; if (calm >= 2) break; }
        await new Promise(res => setTimeout(res, 900)); // rythme d'un humain qui fait défiler
      }
      let R = null, bad = "";
      if (full) { for (const e of Object.values(fresh)) putCard(e); R = settle(seen); }
      else { try { R = await sweepGone(seen); } catch (e) { bad = e.message || "erreur réseau."; } }
      saveCards(); saveAside();
      META.syncedAt = Date.now(); if (full) META.fullAt = Date.now(); META.total = Object.keys(DB).length; saveMeta();
      const nb = (n, a) => `${nf(n)} ${a.replace(/~/g, n > 1 ? "s" : "")}`, X = R ? [R.sold && nb(R.sold, "vendue~"), R.gone && nb(R.gone, "partie~"), R.back && nb(R.back, "de retour")].filter(Boolean).join(" · ") : "";
      if (bad) toast("✕ Cartes vendues pas vérifiées : " + bad + "\nRecharge la page WikiMasters puis relance la synchro.", 7000);
      else toast((full ? `${META.total} cartes synchronisées` : changed ? `${changed} carte${changed > 1 ? "s" : ""} mise${changed > 1 ? "s" : ""} à jour` : "Collection à jour") + (X ? "\n" + X : ""), X ? 4000 : 0);
    } catch (e) { toast(`✕ ${full ? "Synchro complète" : "Synchro"} interrompue page ${syncing.page} : ${e.message || "erreur réseau."}${full ? " Ta collection n'a pas été remplacée : relance-la (appui long sur ⟳)." : ""}`, 7000); }
    syncing = null; render();
  }
  let lastPriceAt = 0, pricePauseUntil = 0;
  async function refreshPrice(cardId, rar, qe) { // qe : carte de la file de prix ; la suivante est déjà à l'écran, le message dit donc de laquelle il parle
    let ok = false;
    if (Date.now() < pricePauseUntil) { toast(`⏸ WikiMasters demande de ralentir : réessaie dans ${Math.ceil((pricePauseUntil - Date.now()) / 1000)} s.`); return false; }
    const wait = 1500 - (Date.now() - lastPriceAt); if (wait > 0) await new Promise(r => setTimeout(r, wait)); // rythme humain : 1,5 s mini entre deux vérifications
    lastPriceAt = Date.now();
    try {
      const r = await nativeFetch(`/api/marketplace/cards/${cardId}/price-history`, { credentials: "same-origin" });
      if (!r.ok) {
        if (r.status === 429) { const ra = +(r.headers.get("retry-after") || 0); pricePauseUntil = Date.now() + (ra > 0 && ra < 3600 ? ra : 60) * 1000; toast(`⏸ Trop de demandes (429) : ₩ en pause ${Math.round((pricePauseUntil - Date.now()) / 1000)} s.`, 5000); return false; }
        toast(r.status === 401 || r.status === 403 ? `✕ Prix refusé (${r.status}) : connexion expirée ou vérification du site. Recharge une page WikiMasters.` : r.status >= 500 ? `✕ Serveur WikiMasters indisponible (${r.status}).` : `✕ Prix indisponible (code ${r.status}).`, 5000);
        return false;
      }
      absorbPrice(cardId, await r.json());
      const x = (PRICES[cardId] || {})[rar];
      const pm = mW(x ? x.avg : null); // sans vente récente : même pilule, « — » à la place du prix
      if (qe) { const T = themesOf(qe.card), ok1 = t => t.auto && tagById(t.auto) && ((qe.tags || []).some(x => x.id === t.auto) || autoOk(qe, t.auto)); toast(`${mCard(qe)}\n${pm} · ${T.map(t => ok1(t) ? mTheme(t, tagById(t.auto), !(qe.tags || []).some(x => x.id === t.auto)) : mTheme(t)).join(" ") || "aucun thème"}`, 3200); } else toast("Prix actualisé : " + pm);
      ok = true;
    } catch (e) { toast("✕ Prix indisponible pour le moment."); }
    return ok;
  }

  /* ---------- données ---------- */
  const RAR = ["C", "PC", "R", "SR", "UR", "L"];
  const RN = { C: "Commune", PC: "Peu commune", R: "Rare", SR: "Super rare", UR: "Ultra rare", L: "Légendaire" };
  const SORTS = { recent: "Plus récentes", rarity: "Rareté", atk: "Attaque", def: "Défense", q: "Qualité", views: "Popularité", price: "Prix moyen", pdate: "Date du prix", name: "Nom" };
  const GROUPS = { none: "Aucun", rarity: "Rareté", type: "Type", theme: "Thème", tag: "Étiquette", scat: "Catégorie", qtier: "Qualité", vtier: "Popularité", price: "Prix" };
  /* regroupement par prix moyen connu : [clé, minimum, libellé] ; puis aucune vente, puis jamais vérifié (à mettre en file de prix) */
  const PTIERS = [["500", 500, "500 W et plus"], ["100", 100, "100 à 499 W"], ["50", 50, "50 à 99 W"], ["20", 20, "20 à 49 W"], ["0", 0, "Moins de 20 W"], ["vide", null, "Aucune vente"], ["∅", null, "Prix jamais vérifié"]];
  const ptierOf = e => { const p = priceOf(e); return p ? PTIERS.find(t => t[1] !== null && p.avg >= t[1])[0] : checkedAt(e) ? "vide" : "∅"; };
  const rarOf = e => e.snapshot_rarity || e.card.rarity;
  const checkedAt = e => { const p = PRICES[e.card.id]; return p ? ((p[rarOf(e)] && p[rarOf(e)].at) || p._checked || 0) : 0; }; // 0 = jamais vérifié
  const priceOf = e => { if (e._price) return { avg: e._price, n: 1 }; const p = PRICES[e.card.id]; return p && p[rarOf(e)] ? p[rarOf(e)] : null; };
  const all = () => Object.values(DB);
  const hasImg = e => !!(e.card.image_url && !e.card.hide_image);
  function allTags() {
    const m = new Map();
    for (const e of all()) for (const t of e.tags || []) { const x = m.get(t.id) || Object.assign({ n: 0 }, t); x.n++; m.set(t.id, x); }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }
  const saved = () => VIEWS.find(v => v.id === UI.view) || VIEWS[0];
  { const t = VIEWS.find(v => v.id === "tous"); if (t) Object.assign(t, { rar: [], tags: [], fav: false, nofav: false, notag: false, tagx: false, thex: false, priced: false, noprice: false, pmin: false, dup: false, th: [], wi: [], img: "all", qt: [], vt: [], q: "" }); }
  /* brouillon : les filtres touchés s'appliquent à l'écran sans modifier la vue enregistrée */
  let DRAFT = null;
  const cur = () => DRAFT && DRAFT.id === saved().id ? DRAFT.v : saved();
  const VMETA = ["q", "open", "icon", "name", "disp"];
  const vcore = v => { const o = {}; for (const k of Object.keys(v).sort()) if (!VMETA.includes(k)) o[k] = v[k]; return JSON.stringify(o); };
  const dirty = () => !!(DRAFT && DRAFT.id === saved().id && vcore(DRAFT.v) !== vcore(saved()));
  /* « Toutes » contient toujours toute la collection : on y enregistre l'affichage, jamais les filtres */
  const FILTK = ["rar", "rarx", "tags", "fav", "nofav", "notag", "tagx", "priced", "noprice", "pmin", "dup", "th", "noth", "thex", "wi", "img", "qt", "vt", "q"];
  /* filtres en colonnes du panneau Affichage : [clé, titre, choix [valeur, texte de la case fermée, texte de la liste]] ; hors « img », la valeur est la clé du filtre dans la vue */
  const FCOLS = [["img", "Image", [["all", "Toutes", "Toutes"], ["with", "Avec", "Avec image"], ["without", "Sans", "Sans image"]]],
    ["price", "Prix", [["", "Tous", "Tous"], ["priced", "Connu", "Avec prix connu"], ["pmin", "Plus de", "Au-dessus d'une valeur…"], ["noprice", "Sans", "Sans prix connu"]]],
    ["star", "Favoris", [["", "Toutes", "Toutes"], ["fav", "Favoris", "Favoris"], ["nofav", "Non fav.", "Non favoris"]]],
    ["dups", "X", [["", "Toutes", "Toutes"], ["dup", "Doubles", "Doublons"]]]];
  const fcolVal = (v, k, o) => k === "img" ? v.img || "all" : (o.find(x => x[0] && v[x[0]]) || o[0])[0];
  const vdisp0 = v => { const o = {}; for (const k of Object.keys(v).sort()) if (!VMETA.includes(k) && !FILTK.includes(k)) o[k] = v[k]; return JSON.stringify(o); };
  const dispDirty = () => !!(DRAFT && DRAFT.id === saved().id && vdisp0(DRAFT.v) !== vdisp0(saved()));
  function draftV() { const s0 = saved(); if (!DRAFT || DRAFT.id !== s0.id) DRAFT = { id: s0.id, v: clone(s0) }; return DRAFT.v; }
  function vmeta(k, val) { saved()[k] = val; if (DRAFT && DRAFT.id === saved().id) DRAFT.v[k] = val; saveViews(); }
  /* étiquettes et thèmes : au moins un des choix (« Sans… » compris) ; tagx / thex : aucun des choix. Rien de choisi = pas de filtre */
  function listFor(v) {
    const q = (v.q || "").trim().toLowerCase(), DUP = v.dup ? dupInfo() : null;
    let L = all().filter(e =>
      (!v.rar.length || v.rar.includes(rarOf(e)) !== !!v.rarx) &&
      (!(v.tags.length || v.notag) || ((e.tags || []).some(t => v.tags.includes(t.id)) || !!v.notag && !(e.tags || []).length) !== !!v.tagx) &&
      (!v.fav || e.starred) && (!v.nofav || !e.starred) && (!v.priced || priceOf(e)) && (!v.pmin || (priceOf(e) || { avg: 0 }).avg > v.pmin) && (!v.noprice || !checkedAt(e)) && (!v.dup || DUP.members.has(e.id) || DUP.multi.has(e.id)) && (!((v.th || []).length || v.noth) || (T => T.some(t => (v.th || []).includes(t.id)) || !!v.noth && !T.length)(themesOf(e.card)) !== !!v.thex) &&
      (!(v.wi || []).length || v.wi.some(n => SOUH[n] && SOUH[n].c[e.card.id])) &&
      (!v.img || v.img === "all" || (v.img === "with") === hasImg(e)) &&
      (!(v.qt || []).length || v.qt.includes(tierOf("q", e.card.q_score))) && (!(v.vt || []).length || v.vt.includes(tierOf("v", e.card.pageviews))) &&
      (!q || (e.card.wikipedia_title + " " + (e.card.category || "")).toLowerCase().includes(q)));
    const by = {
      recent: (a, b) => (b.obtained_at || "").localeCompare(a.obtained_at || ""),
      rarity: (a, b) => RAR.indexOf(rarOf(b)) - RAR.indexOf(rarOf(a)) || b.card.atk - a.card.atk,
      atk: (a, b) => b.card.atk - a.card.atk, def: (a, b) => b.card.def - a.card.def,
      q: (a, b) => (b.card.q_score || 0) - (a.card.q_score || 0), views: (a, b) => (b.card.pageviews || 0) - (a.card.pageviews || 0),
      price: (a, b) => ((priceOf(b) || {}).avg ?? -1) - ((priceOf(a) || {}).avg ?? -1),
      pdate: (a, b) => checkedAt(a) - checkedAt(b) || a.card.wikipedia_title.localeCompare(b.card.wikipedia_title, "fr"),
      name: (a, b) => a.card.wikipedia_title.localeCompare(b.card.wikipedia_title, "fr")
    };
    L.sort(by[v.sort] || by.recent);
    LASTDUP = DUP;
    if (DUP) { const pos = new Map(); L.forEach((e, i) => { const k = dkey(e); if (!pos.has(k)) pos.set(k, i); }); L.sort((a, b) => pos.get(dkey(a)) - pos.get(dkey(b)) || DUP.keep.has(b.id) - DUP.keep.has(a.id)); } // exemplaires côte à côte, le gardé en premier
    return L;
  }
  let LASTDUP = null;
  function groupsFor(v, L) {
    if (v.group === "none") return [[null, L]];
    const g = new Map(), push = (k, e) => { if (!g.has(k)) g.set(k, []); g.get(k).push(e); };
    const once = new Set(); L = L.filter(e => once.has(e.id) ? false : once.add(e.id));
    for (const e of L) {
      if (v.group === "rarity") push(rarOf(e), e);
      else if (v.group === "qtier" || v.group === "vtier") { const k = v.group[0]; push(tierOf(k, k === "q" ? e.card.q_score : e.card.pageviews) || "∅", e); }
      else if (v.group === "tag") { const ts = e.tags || []; if (!ts.length) push("∅", e); else ts.forEach(t => push(t.name, e)); }
      else if (v.group === "price") push(ptierOf(e), e);
      else if (v.group === "type") push(typeOf(e.card)[0], e);
      else if (v.group === "scat") push(famOf(e.card), e);
      else if (v.group === "theme") { const th = themesOf(e.card); if (!th.length) push("∅", e); else th.forEach(t => push(t.id, e)); }
      else push(e.card.category || "Sans catégorie", e);
    }
    let keys = [...g.keys()];
    if (v.group === "rarity" || v.group === "qtier" || v.group === "vtier") keys.sort((a, b) => RAR.indexOf(b) - RAR.indexOf(a));
    else if (v.group === "price") keys.sort((a, b) => PTIERS.findIndex(t => t[0] === a) - PTIERS.findIndex(t => t[0] === b));
    else if (v.group === "type") keys.sort((a, b) => TYPES.findIndex(T => T[0] === a) - TYPES.findIndex(T => T[0] === b));
    else if (v.group === "theme") keys.sort((a, b) => (a === "∅") - (b === "∅") || (UI.themes || []).findIndex(t => t.id === a) - (UI.themes || []).findIndex(t => t.id === b));
    else keys.sort((a, b) => (a === "∅") - (b === "∅") || g.get(b).length - g.get(a).length);
    const lbl = k => v.group === "rarity" ? RN[k] : v.group === "price" ? PTIERS.find(t => t[0] === k)[2] : v.group === "qtier" ? (k === "∅" ? "Qualité inconnue" : "Qualité · " + RN[k]) : v.group === "vtier" ? (k === "∅" ? "Popularité inconnue" : "Popularité · " + RN[k]) : v.group === "theme" ? (k === "∅" ? "Sans thème" : (t => t ? (t.emo ? t.emo + " " : "") + t.name : k)((UI.themes || []).find(t => t.id === k))) : v.group === "scat" ? (k === "∅" ? "Sans catégorie" : k) : k === "∅" ? (v.group === "tag" ? "Sans tag" : "Sans catégorie") : k;
    return keys.map(k => [lbl(k), g.get(k), k]);
  }

  /* ---------- « Contenu sensible » du site, suivi par nos cartes (0.53) ----------
     Le réglage est celui de WikiMasters (page Paramètres) : interrupteur et mots bloqués (titre, catégorie). Nos cartes sont dessinées par-dessus les siennes, donc elles l'appliquent elles-mêmes, partout.
     SENS = { on, w : mots, at } : relu sur la page Paramètres quand elle est ouverte (sensLire), sinon dans ce que le site garde sur l'appareil. Tant qu'il est inconnu, l'ancienne liste « Images floutées » de WikiUI (UI.blur, UI.blurw) continue de servir.
     Carte signalée sensible par le site (champ de l'API, sensRaw) : marque card.sens gardée dans la copie. Aucune demande n'est envoyée. */
  let SENS = load("sens", null), SENSW = null;
  const SENSX = /sensi|nsfw|explicit|adult|mature|blur/i, sensRaw = c => c.sens || Object.keys(c).some(k => k !== "sens" && SENSX.test(k) && (c[k] === true || typeof c[k] === "number" && c[k] >= .5)) ? 1 : undefined;
  function sensSet(on, w) { const n = { on: !!on, w: [...new Set(w.map(x => String(x).trim()).filter(x => x && x.length <= 60))].slice(0, 300) }; if (SENS && SENS.on === n.on && JSON.stringify(SENS.w) === JSON.stringify(n.w)) return; SENS = Object.assign(n, { at: Date.now() }); store("sens", SENS); SENSW = null; siteDirty(); }
  const sensMots = () => SENSW || (SENSW = ((SENS ? SENS.w : UI.blur ? UI.blurw : null) || []).map(norm).filter(Boolean));
  function sensOf(c) { if (SENS && !SENS.on && !SENS.w.length) return false; if (c.sens && !(SENS && !SENS.on)) return true; const W = sensMots(); if (!W.length) return false; const t = norm(c.wikipedia_title + " " + (c.category || "")); return W.some(x => t.includes(x)); }
  /* section « Contenu sensible » ouverte : interrupteur, puis mots (pastilles avec un bouton de retrait, ou champ à virgules) */
  function sensLire(s) {
    const i = s && s.querySelector('[role=switch],input[type=checkbox]'); if (!i) return; const on = i.getAttribute("aria-checked") === "true" || i.checked === true, W = [];
    for (const b of s.querySelectorAll("button")) { if (b === i || b.closest(".wcx-in")) continue; const l = (b.getAttribute("aria-label") || b.title || "").match(/^(?:Retirer|Supprimer|Enlever|Débloquer)\s+(?:le mot\s+)?[«"“']?\s*(.+?)\s*[»"”']?$/i), p = b.parentElement; if (l && !/^(ce|le) mot$/i.test(l[1])) W.push(l[1]); else if (b.querySelector("svg") && !b.textContent.trim() && p && p.textContent.trim() && !p.querySelector("input,textarea")) W.push(p.textContent); }
    for (const x of s.querySelectorAll("textarea")) W.push(...x.value.split(/[,;\n]/)); sensSet(on, W);
  }
  /* sinon : réglages du site gardés sur l'appareil (lecture seule) */
  function sensLocal() {
    if (SENS) return; try { let on = null, w = null; const lire = (k, v, d) => { if (d > 3 || v == null) return; if (typeof v === "boolean" && /sensi/i.test(k) || typeof v === "boolean" && /blur|flou|sensi/i.test(k.replace(/^.*\./, ""))) on = v; else if (Array.isArray(v)) { if (/word|\bmots?\b|terme?s?\b/i.test(k) && /sensi|blur|flou|bloc?k|bloqu|filt/i.test(k) && v.every(x => typeof x === "string")) w = v; } else if (typeof v === "object") for (const x in v) lire(k + "." + x, v[x], d + 1); };
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^wcx:/.test(k) || !/sensi|blur|flou|block|word|pref|setting/i.test(k)) continue; let v = localStorage.getItem(k); try { v = JSON.parse(v); } catch (_) {} if (v === "1" || v === 1) v = true; if (v === "0" || v === 0) v = false; lire(k, v, 0); }
      if (on || w && w.length) sensSet(on !== false, w || []); } catch (_) {}
  }
  /* ---------- liste virtuelle de la collection ----------
     Au-delà de VMIN cartes affichées, la page ne garde que les vignettes proches de l'écran : VNEAR cartes avant et après.
     Chaque grille réserve sa hauteur totale (rangées de hauteur fixe) : la barre de défilement et les positions ne bougent jamais.
     Une vignette sortie de la page est mise de côté (V.grids[i].keep), pas détruite : son image n'est pas redemandée au site.
     render() pose des grilles vides (vGrid), puis vMount() les remplit ; vFill() suit le défilement. */
  const VMIN = 250, VNEAR = 100;
  let V = null; // { body, w, near, grids: [{ el, list, cols, gap, rowH, step, top, from, to, keep }] }
  let SHOWN = []; // cartes affichées (page en cours ou groupes dépliés), présentes ou non dans la page
  const vGrid = (i, v) => `<div class="grid c${v.cols} vg" data-g="${i}"></div>`;
  function vMount(lists, v, y) {
    const body = root.querySelector(".body"), els = body ? [...body.querySelectorAll(".vg")] : [];
    if (!els.length) { V = null; if (body) body.scrollTop = y; return; }
    V = { v, body, w: 0, k: 0.25, grids: els.map(el => ({ el, list: lists[+el.dataset.g], from: 0, to: 0, keep: new Map() })) };
    vLayout(); body.scrollTop = y; vFill();
    const me = V; setTimeout(() => { if (V === me) { V.k = 1; vFill(); } }, 80); // d'abord l'écran et ses abords (redessin immédiat), le reste juste après
  }
  /* tailles calculées comme dans styles.css : carte 5/7, 340 px au plus en 1 colonne, libellé de 20 px sous les doublons */
  function vLayout() {
    const { v, body, grids } = V, gap = v.cols > 3 ? 7 : 10; V.w = grids[0].el.clientWidth;
    let cw = (V.w - gap * (v.cols - 1)) / v.cols; if (v.cols === 1) cw = Math.min(cw, 340);
    const rowH = cw * 7 / 5 + (v.dup ? 20 : 0), step = rowH + gap; V.near = Math.ceil(VNEAR / v.cols) * step;
    for (const g of grids) { const n = Math.ceil(g.list.length / v.cols); Object.assign(g, { rows: n, step }); g.el.style.cssText = `height:${n * step - gap}px;grid-auto-rows:${rowH}px;padding-top:${Math.floor(g.from / v.cols) * step}px`; }
    const t0 = body.getBoundingClientRect().top - body.scrollTop; for (const g of grids) g.top = g.el.getBoundingClientRect().top - t0;
  }
  function vNodes(g, a, b) {
    const f = document.createDocumentFragment(), miss = []; for (let i = a; i < b; i++) if (!g.keep.has(i)) miss.push(i);
    if (miss.length) { const t = document.createElement("template"); t.innerHTML = miss.map(i => tileHTML(g.list[i], V.v)).join(""); [...t.content.children].forEach((n, k) => g.keep.set(miss[k], n)); }
    for (let i = a; i < b; i++) { const n = g.keep.get(i); n.classList.toggle("sel", !!(SEL && SEL.has(g.list[i].id))); f.appendChild(n); }
    return f;
  }
  function vFill() {
    if (!V || !V.body.isConnected) return;
    const y = V.body.scrollTop, h = V.body.clientHeight, c = V.v.cols, near = V.near * V.k; if (!h) return;
    for (const g of V.grids) {
      const row = (px, up) => Math.max(0, Math.min(g.rows, (up ? Math.ceil : Math.floor)((px - g.top) / g.step))), n = g.list.length;
      const A = row(y - near) * c, B = Math.min(n, row(y + h + near, true) * c); // fenêtre idéale
      // tant qu'il reste assez de marge des deux côtés, on ne touche à rien : la page est mise à jour par petits lots, pas à chaque image
      if (g.to > g.from && B > A) { const m = near * 0.8, a = row(y - m) * c, b = Math.min(n, row(y + h + m, true) * c); if (g.from <= a && g.to >= b && g.from >= A - 60 && g.to <= B + 60) continue; }
      if (g.from === A && g.to === B || A >= B && g.from >= g.to) continue;
      const keep = A < g.to && B > g.from; // les deux fenêtres se touchent : on n'ajoute et ne retire que les bords
      if (!keep) { g.el.textContent = ""; if (B > A) g.el.appendChild(vNodes(g, A, B)); }
      else {
        for (let i = g.from; i < Math.min(A, g.to); i++) g.el.firstChild.remove();
        for (let i = g.to; i > Math.max(B, g.from); i--) g.el.lastChild.remove();
        if (A < g.from) g.el.insertBefore(vNodes(g, A, g.from), g.el.firstChild);
        if (B > g.to) g.el.appendChild(vNodes(g, g.to, B));
      }
      g.from = A; g.to = Math.max(A, B); g.el.style.paddingTop = Math.floor(A / c) * g.step + "px";
    }
  }
  /* écran tourné ou redimensionné : nouvelles hauteurs, en gardant la même rangée en haut de l'écran */
  function vResize() {
    if (!V || !V.body.isConnected || V.grids[0].el.clientWidth === V.w) { vFill(); return; }
    const y = V.body.scrollTop, g = V.grids.filter(x => x.top <= y).pop(), r = g ? Math.min(g.rows, (y - g.top) / g.step) : 0;
    vLayout(); if (g) V.body.scrollTop = g.top + r * g.step; vFill();
  }
  /* ---------- rendu ---------- */
  const nf = n => n == null ? "—" : Number(n).toLocaleString("fr-FR");
  const ago = t => { if (!t) return ""; const d = (Date.now() - t) / 864e5; return d < 1 ? "aujourd'hui" : d < 2 ? "hier" : `il y a ${Math.floor(d)} j`; };
  /* type de carte déduit de la catégorie (illustrations, regroupement « Type ») */
  const TYPES = [
    ["Vivant", "#3E8E5B", /espece|sous-espece|genre d|famille d|animal|plante|oiseau|insecte|araign|poisson|mammif|reptile|amphibi|arbre|champignon|fleur|bacterie|virus|race d|cultivar|papillon|coleopt|serpent|lezard|requin|baleine|chien|chat |cheval|bovin|algue|mousse|fougere/, '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z"/><path d="M5 19l8-8"/>'],
    ["Lieu", "#2F6FA8", /commune|ville|village|municipalit|localit|departement|region|province|pays|etat d|ile|archipel|riviere|fleuve|lac |lac$|montagne|mont |sommet|col |volcan|voie|rue |avenue|boulevard|place |quartier|arrondissement|canton|gare|station|aeroport|port |chateau|eglise|cathedrale|basilique|abbaye|monastere|temple|mosquee|synagogue|monument|musee|stade|pont |parc |foret|desert|mer |ocean|baie|cap |peninsule|vallee|comte|district|capitale|batiment|immeuble|tour |site archeolog|plage|cascade|grotte|glacier|barrage|canal/, '<path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'],
    ["Personne", "#B0703A", /acteur|actrice|comedien|footballeu|joueu|chanteu|ecrivain|ecrivaine|peintre|homme politique|femme politique|homme d'etat|femme d'etat|journaliste|musicien|realisat|sportif|sportive|cycliste|athlete|compositeu|poete|poetesse|philosophe|scientifique|militaire|roi |reine|president|ministre|pretre|saint |sainte|personnalite|humoriste|avocat|medecin|ingenieu|architecte|sculpteu|illustrat|dessinat|photographe|entrepreneu|mannequin|youtubeu|rappeu|pilote|boxeu|nageu|skieu|tennis|handballeu|basketteu|rugbyman|entraineu|eveque|pape|empereur|imperatrice|prince|princesse|duc |duchesse|comte |comtesse|explorat|astronaute|mathematicien|physicien|chimiste|biologiste|historien|economiste|sociologue|linguiste|traduct|editeu|producteu|scenariste|animateu|danseu|styliste|criminel|resistant|militant|syndicaliste|religieu|moine|chef d'orchestre|guitariste|pianiste|batteu|violoniste|metteu|dramaturge|romancier|romanciere|essayiste|aviateu|navigateu|alpiniste|judoka|escrimeu|gymnaste|patineu|biathl|lutteu|haltero|arbitre|chef cuisinier|cuisinier|depute|senateu|maire|diplomate|general |amiral|marechal|officier|soldat|espion|aventuri|inventeu|theologien|chercheu|professeu|psychologue|psychiatre|astronome|geographe|archeologue|naturaliste|botaniste|zoologiste|anthropologue/, '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'],
    ["Objet", "#7A5BB0", /billet|piece de monnaie|monnaie|timbre|navire|bateau|sous-marin|avion|aeronef|voiture|automobile|modele d'automobile|locomotive|train|tramway|arme|fusil|pistolet|canon|char |instrument|outil|film|serie televisee|serie d'animation|album|chanson|single|roman|livre|bande dessinee|manga|jeu video|jeu de societe|tableau|sculpture|oeuvre|logiciel|ordinateur|telephone|appareil|vetement|bijou|meuble|vehicule|moto|fusee|satellite|sonde|medicament|molecule|composé|compose chimique|mineral|roche|pierre|aliment|plat |boisson|vin |fromage|biere/, '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5L12 12l8-4.5M12 12v9"/>'],
    ["Concept", "#B58A1E", /./, '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2v.2h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>']
  ];
  const typeOf = c => { const t = normT(c.category || "") + " " + normT(c.wikipedia_title || ""); return TYPES.find(T => T[2].test(normT(c.category || ""))) || TYPES.find(T => T[2].test(t)) || TYPES[4]; };
  const normT = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  /* catégorie simplifiée : sans nationalité ni précision (« footballeur portugais » → « footballeur ») */
  const DEMO = new Set("francais francaise americain americaine britannique anglais anglaise allemand allemande italien italienne espagnol espagnole portugais portugaise japonais japonaise chinois chinoise russe canadien canadienne belge suisse bresilien bresilienne argentin argentine mexicain mexicaine neerlandais neerlandaise suedois suedoise norvegien norvegienne danois danoise finlandais finlandaise polonais polonaise tcheque autrichien autrichienne hongrois hongroise grec grecque turc turque irlandais irlandaise ecossais ecossaise gallois galloise australien australienne indien indienne coreen coreenne sud-coreen sud-coreenne iranien iranienne egyptien egyptienne marocain marocaine algerien algerienne tunisien tunisienne senegalais senegalaise ivoirien ivoirienne camerounais camerounaise nigerian nigeriane sud-africain sud-africaine israelien israelienne libanais libanaise ukrainien ukrainienne roumain roumaine bulgare serbe croate slovene slovaque colombien colombienne chilien chilienne peruvien peruvienne venezuelien venezuelienne uruguayen uruguayenne paraguayen paraguayenne cubain cubaine quebecois quebecoise neo-zelandais neo-zelandaise vietnamien vietnamienne thailandais thailandaise philippin philippine indonesien indonesienne pakistanais pakistanaise bosnien bosnienne albanais albanaise islandais islandaise estonien estonienne letton lettone lituanien lituanienne georgien georgienne armenien armenienne azerbaidjanais kazakh ouzbek saoudien saoudienne syrien syrienne irakien irakienne jordanien jordanienne ghaneen ghaneenne congolais congolaise malien malienne haitien haitienne jamaicain jamaicaine bolivien bolivienne equatorien equatorienne luxembourgeois luxembourgeoise monegasque chypriote maltais maltaise montenegrin macedonien bielorusse moldave sovietique romain romaine antique medieval medievale".split(" "));
  const PLACEHEAD = /^(commune|ville|village|municipalite|localite|departement|region|province|riviere|fleuve|lac|montagne|ile|quartier|arrondissement|canton|gare|station|eglise|chateau|voie|rue|place|district|comte|page d'homonymie)\b/;
  function simpCat(cat) {
    let t = String(cat || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
    t = t.split(/,| et | ou | en | dans | à | au | aux /)[0].trim();               // « actrice, chanteuse et écrivaine » → « actrice »
    t = t.replace(/\b(né|née|mort|morte)\b.*$/, "").replace(/\b\d{3,4}\b.*$/, "").trim();
    if (!t) return "∅";
    const m = normT(t).match(PLACEHEAD); if (m) return t.split(" ").slice(0, m[1].split(" ").length).join(" ");
    const w = t.split(" "), dem = x => DEMO.has(normT(x)) || (x.includes("-") && DEMO.has(normT(x.split("-").pop())));
    while (w.length > 1 && (dem(w[w.length - 1]) || /^(de|du|des|d'|la|le|les)$/.test(w[w.length - 1]))) w.pop();
    return w.join(" ");
  }

  /* thèmes personnalisés : mots-clés cherchés dans le titre et la catégorie (sans accents ni majuscules) */
  let THK = null, THC = null; // THC : thèmes déjà calculés de chaque carte, oubliés avec THK
  /* mots-clés des thèmes : mots entiers (pluriel en s / x accepté) ; « * » final = début de mot (act* → acteur, actrice) */
  const KWRE = new Map();
  function kwRe(w) {
    const k = normT(w).trim(); if (!k || k === "*") return null; if (KWRE.has(k)) return KWRE.get(k);
    if (k[0] === "=") { const x = k.slice(1).trim(), r = x ? new RegExp("^" + x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \u0001", "u") : null; KWRE.set(k, r); return r; } // « =Titre » : cet article seulement (thème réservé)
    const star = k.endsWith("*"), b = (star ? k.slice(0, -1) : k).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const re = b ? new RegExp("(^|[^\\p{L}\\p{N}])" + b + (star ? "" : "(?:s|x)?(?=$|[^\\p{L}\\p{N}])"), "u") : null;
    KWRE.set(k, re); return re;
  }
  const kwHit = (x, w) => { const r = kwRe(w); return !!r && r.test(x); };
  const cardText = c => normT(c.wikipedia_title).trim() + " \u0001 " + normT(c.category || "");
  function themesOf(c) {
    const TH = UI.themes || []; if (!TH.length) return [];
    if (!THK) { THK = TH.map(t => [t, (t.kw || []).map(kwRe).filter(Boolean)]); THC = new WeakMap(); }
    let r = THC.get(c); if (r) return r;
    const x = cardText(c); r = THK.filter(([, k]) => k.some(r => r.test(x))).map(([t]) => t); THC.set(c, r); return r;
  }
  /* catégories en familles d'un mot, noms neutres (le domaine, jamais la personne) */
  const FAMS = [
    ["Homonymie", /homonymie/],
    ["Sport", /footballeu|joueu(r|se) de|tennis|rugby|basket|handball|volley|cycliste|cyclisme|athlet|nageu|natation|boxe|culturis|pecheu|plongeu|skieu|ski |patin|judo|karate|art martial|arts martiaux|escrim|gymnas|alpinis|sportif|sportive|entraineu|arbitre|club de (football|rugby|basket|hockey|sport)|equipe (de|nationale)|championnat|coupe d|competition sportive|tournoi|jeux olympiques|olympi|saison de|match|stade|course (cycliste|automobile|a pied)|pilote (automobile|de course|moto)|golf|hockey|baseball|surf|catch|lutte|halterophil|triathl|biathl/],
    ["Militaire", /militaire|operation|bataille|guerre|armee|soldat|general |amiral|marechal|officier|regiment|division (blindee|d'infanterie)|arme a feu|fusil|pistolet|char d|navire de guerre|cuirasse|sous-marin d/],
    ["Bande dessinée", /bande dessinee|manga|comics|webcomic/],
    ["Chimie", /chimi|element chimique|molecule|compose|mineral|acide|alliage/],
    ["Cuisine", /^plat|plat |cuisine|recette|fromage|vin |boisson|biere|patisserie|dessert|sauce|epice|aliment|fruit|legume|cepage|cocktail|spiritueux/],
    ["Cinéma", /film|serie televisee|serie d'animation|telefilm|court metrage|long metrage|documentaire|emission de television|personnage de/],
    ["Musique", /album|chanson|single|groupe de (musique|rock|rap|jazz|pop|metal)|orchestre|opera|genre musical|instrument de musique|festival de musique/],
    ["Jeux", /jeu video|jeu de societe|jeu de cartes|jeu de role/],
    ["Langues", /langue|dialecte|alphabet|ecriture|mot |expression|locution|grammaire|lettre de/],
    ["Littérature", /ecrivain|romanci|poete|poetesse|essayiste|dramaturge|roman$|roman |poeme|recueil|livre|nouvelle |conte |litterat|auteur|autrice|bibliotheque/],
    ["Art", /musicien|chanteu|acteur|actrice|comedien|peintre|sculpt|photograph|danse|artiste|illustrat|dessinat|graphiste|designer|realisat|cineaste|tableau|peinture|pigment|sculpture|oeuvre|mouvement artistique|architect|humoriste|mannequin|compositeu|rappeu|guitariste|pianiste|chef d'orchestre|theatre|cirque/],
    ["Médias", /journalist|journal|magazine|presse|radio|chaine de television|youtubeu|influenceu|animateu|presentat|podcast/],
    ["Politique", /politique|homme d'etat|femme d'etat|depute|senat|ministre|president|maire|parti |diplomat|militant|syndical|election|gouvernement|regime|devise officielle|loi |traite |constitution|referendum|manifestation/],
    ["Religion", /relig|saint |sainte |pretre|eveque|pape|moine|nonne|dieu|deesse|divinite|mytholog|culte|theolog|bible|coran|spiritu|esoter|occult|secte/],
    ["Philosophie", /philosoph/],
    ["Histoire", /historien|histoire|empire|royaume|dynastie|revolution|emeutes|siecle|epoque|civilisation|archeolog|antiquite|medieval|monarque|roi |reine |empereur|imperatrice|pharaon|noble|seigneur/],
    ["Médecine", /maladie|medic|syndrome|sante|medecin|anatomi|os |muscle|organe|psychiatr|psycholog|therapie|virus|bacterie|epidemie|pandemie/],
    ["Astronomie", /astero|galaxie|etoile|planete|comete|constellation|satellite naturel|nebuleuse|cratere|astronom|exoplanete|lune/],
    ["Animaux", /espece|sous-espece|animal|oiseau|insecte|araign|poisson|mammif|reptile|amphibi|papillon|coleopt|race d|chien|chat |cheval|serpent|requin/],
    ["Plantes", /plante|arbre|fleur|champignon|algue|cultivar|vegetal|botani/],
    ["Transports", /gare|ligne (de|ferroviaire)|station|aeroport|autoroute|route |tramway|metro|chemin de fer|train|locomotive|automobile|voiture|avion|aeronef|aeronaut|aviation|portance|bateau|navire|paquebot|vehicule|transport|moto/],
    ["Monuments", /eglise|cathedrale|basilique|chapelle|abbaye|chateau|monument|musee|tour |pont |batiment|edifice|palais|temple|mosquee|synagogue|phare|fort |statue|forteresse|gratte-ciel/],
    ["Communes", /commune|village|municipalit|localit|hameau/],
    ["Villes", /ville|capitale|metropole|quartier|arrondissement|rue |avenue|boulevard|place |voie |banlieue/],
    ["Géographie", /peninsule|ile|archipel|riviere|fleuve|lac |lac$|montagne|mont |massif|sommet|volcan|col |vallee|foret|desert|mer |ocean|baie|cap |plage|cascade|grotte|glacier|region|province|departement|pays|etat |territoire|canton|district|comte|continent|frontiere/],
    ["Organisations", /entreprise|societe|marque|organisation|association|fondation|institution|agence|banque|compagnie|universite|ecole|lycee|club|federation|ong|syndicat|groupe industriel|firme/],
    ["Technologie", /logiciel|informati|ordinateur|internet|site web|application|langage de programmation|protocole|technolog|robot|telephone|jeu de caracteres|format de fichier/],
    ["Économie", /affaires|entrepreneu|economi|monnaie|billet|piece de|bourse|commerce|finance|impot|industrie/],
    ["Sciences", /mathemat|physi|theoreme|scientifique|chercheu|ingenieu|inventeu|science|unite de mesure|phenomene|geolog|biolog|ecolog|statistique/],
    ["Société", /police|justice|crime|criminel|droit |tribunal|prison|fete|tradition|coutume|mode |vetement|sport$|loisir|jouet|association/]
  ];
  function famOf(c) {
    const t = normT(c.category || ""); if (!t) return "∅";
    for (const [n, re] of FAMS) if (re.test(t)) return n;
    if (typeOf(c)[0] === "Personne" || /^(homme|femme|personnalite|personne)\b/.test(t)) return "Personnalités";
    const w = simpCat(c.category || "").replace(/^(l'|d')/, "").split(" ").find(x => x && !/^(le|la|les|un|une|des|du|de|l'|d'|en|et|a|au|aux|sur|pour|par)$/.test(normT(x))) || ""; return w ? w.charAt(0).toUpperCase() + w.slice(1) : "∅";
  }
  const prox = u => "/_next/image?url=" + encodeURIComponent(u) + "&w=384&q=75";
  const SWORD = '<g transform="rotate(45 12 12)"><path d="M12 1.2 13.9 4V15.6H10.1V4Z"/><path d="M7.4 15.6h9.2M12 15.6v4.4"/><circle cx="12" cy="21.4" r="1.3"/></g>';
  const IC_ATK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + SWORD + '</svg>';
  const IC_DEF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 19.5 5.5V11c0 5-3.3 8.6-7.5 10.2C7.8 19.6 4.5 16 4.5 11V5.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  /* images floutées par mots-clés (titre + catégorie, sans accents ni majuscules) */
  const norm = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  /* police personnalisée (fichier choisi par le joueur, gardé sur l'appareil) */
  let FONT = null;
  function fontPreset() { if (FONT) TPRE["Ma police"] = { title: "WcxPerso", body: UI.fontAll ? "WcxPerso" : "Inter", num: "Menlo", upper: false, weight: 700, track: 0 }; }
  async function installFont(name, buf) {
    const ff = new FontFace("WcxPerso", buf); await ff.load(); for (const f of [...document.fonts]) if (f.family === "WcxPerso" || f.family === '"WcxPerso"') document.fonts.delete(f); document.fonts.add(ff);
    FONT = name; fontPreset();
  }
  /* doublons : exemplaires en trop d'une même carte (on garde le meilleur) + exemplaires ×2 et plus */
  const dkey = e => e.card.id + "|" + rarOf(e); // doublon = même carte ET même rareté
  function dupInfo() {
    const by = new Map(); for (const e of all()) { const k = dkey(e); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    const extra = new Set(), multi = new Set(), keep = new Set(), members = new Set(), rank = e => [e.starred ? 1 : 0, RAR.indexOf(rarOf(e)), e.is_shiny ? 1 : 0, -(Date.parse(e.obtained_at) || 0)];
    for (const g of by.values()) { if (g.length > 1) { g.sort((a, b) => { const A = rank(a), B = rank(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return B[i] - A[i]; return 0; }); g.slice(1).forEach(e => extra.add(e.id)); keep.add(g[0].id); g.forEach(e => members.add(e.id)); } }
    for (const e of all()) if ((e.count || 1) > 1) multi.add(e.id);
    return { extra, multi, keep, members };
  }
  /* badges de statistiques : 6 paliers calqués sur les raretés */
  const tierOf = (k, x) => { if (x == null) return null; const T = D.badges[k]; let i = 0; while (i < T.length && x >= T[i]) i++; return RAR[i]; };
  const BADGE_N = { q: "Qualité", v: "Popularité" };
  const bmode = (z, k, on) => ["off", "icon", "full"].includes(z[k]) ? z[k] : on ? "full" : "off"; // qualité / popularité : masqué, icône seule, icône + lettre
  function badgeHTML(k, x, m, bk) { const t = tierOf(k, x); if (!t) return ""; return `<span class="bdg bt-${t}${m === "icon" ? " io" : ""}${bk ? " bk" : ""}" title="${BADGE_N[k]} ${RN[t]} (${k === "q" ? x : nf(x) + " vues/mois"})">${k === "q" ? IC.q : IC.v}<b>${t}</b></span>`; }
  const IC = {
    sliders: ico('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    cardi: ico('<rect x="5" y="3" width="14" height="18" rx="2.5"/><rect x="8" y="6" width="8" height="6" rx="1"/><path d="M8 15h8M8 18h5"/>'),
    atop: ico('<path d="M6 4h12M12 20V8M7 13l5-5 5 5"/>'), aup: ico('<path d="M12 20V5M6 11l6-6 6 6"/>'), adn: ico('<path d="M12 4v15M6 13l6 6 6-6"/>'), abot: ico('<path d="M6 20h12M12 4v12M7 11l5 5 5-5"/>'),
    tree: ico('<rect x="9" y="3" width="6" height="4.5" rx="1"/><rect x="3" y="16.5" width="6" height="4.5" rx="1"/><rect x="15" y="16.5" width="6" height="4.5" rx="1"/><path d="M12 7.5V12M6 16.5V12h12v4.5"/>'),
    booster: ico('<path d="M6 3.5h12l-1 3H7z"/><path d="M7 6.5h10v14H7z"/><path d="M6 20.5h12"/><path d="M12 10l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>'),
    pin: ico('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), scrol: ico('<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>'), aback: ico('<path d="M20 12H5M11 6l-6 6 6 6"/>'), flag: ico('<path d="M5 21V4h12l-2 4 2 4H5"/>'),
    chart: ico('<path d="M4 4v16h16"/><path d="M8 14l3-4 3 3 5-6"/>'), bell: ico('<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20h4"/>'),
    gavel: ico('<path d="m14 13-8.5 8.5a2.1 2.1 0 1 1-3-3L11 10M16 16l6-6M8 8l6-6M9 7l8 8M21 11l-8-8"/>'),
    book: ico('<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H18v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H18v-3"/><path d="M8 7.5h6M8 11h6"/>'),
    img: ico('<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 8.5"/>'),
    wrench: ico('<path d="M18 3.4l-2.9 2.8.9 2.1 2 .8 2.7-2.8a5.6 5.6 0 0 1-6.8 7L8 20.2a3.1 3.1 0 0 1-4.5-4.3l7.4-5.7A5.6 5.6 0 0 1 18 3.4z"/>'), acts: ico('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4"/>', 20), tpage: ico('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 17l2.5 2.5L21 15"/>', 20),
    pages: ico('<rect x="7" y="3" width="13" height="16" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h10"/>'),
    smile: ico('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01"/>'),
    q: ico('<path d="M12 2.5l2.4 1.8 3-.2.9 2.9 2.4 1.8-1 2.8 1 2.8-2.4 1.8-.9 2.9-3-.2L12 21.5l-2.4-1.8-3 .2-.9-2.9-2.4-1.8 1-2.8-1-2.8 2.4-1.8.9-2.9 3 .2z"/><path d="M8.5 12l2.4 2.4 4.6-4.8"/>'),
    v: ico('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    none: ico('<rect x="4" y="5" width="16" height="14" rx="2"/>'),
    rarity: ico('<path d="M12 3l8 9-8 9-8-9z"/>'),
    tag: ico('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
    category: ico('<path d="M3 6.5h6l2 2h10V19H3z"/>'),
    recent: ico('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    atk: ico(SWORD),
    def: ico('<path d="M12 2.8l7.5 2.7V11c0 5-3.3 8.6-7.5 10.2C7.8 19.6 4.5 16 4.5 11V5.5z"/>'),
    price: ico('<circle cx="12" cy="12" r="8.5"/><path d="M7.5 9l1.6 6 2.9-5 2.9 5 1.6-6"/>'),
    name: ico('<path d="M4 19l4.5-13L13 19M5.8 14.5h5.4M18 5v14m-3-3l3 3 3-3"/>'),
    group: ico('<path d="M6 9l6 6 6-6"/>', 14),
    sort: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><rect x="3" y="15" width="4.5" height="6" rx="1"/><rect x="9.75" y="10" width="4.5" height="11" rx="1"/><rect x="16.5" y="4" width="4.5" height="17" rx="1"/></svg>',
    edit: ico('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M14 6l4 4"/>', 18),
    trash: ico('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>', 18),
    tagx: ico('<path d="M3 12V4h8l10 10-8 8z"/><path d="M6 7l3 3M9 7l-3 3"/>'),
    star: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg>',
    staro: ico('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>'),
    recy: ico('<path d="M10.2 3.7a8.5 8.5 0 0 0 0 16.6"/><path d="M7 21.5l3.2-1.2-1.7-2.9"/><path d="M13.8 20.3a8.5 8.5 0 0 0 0-16.6"/><path d="M17 2.5l-3.2 1.2 1.7 2.9"/>'),
    x: ico('<path d="M6 6l12 12M18 6 6 18"/>', 20), menu: ico('<path d="M4 7h16M4 12h16M4 17h16"/>', 20), sel: ico('<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>', 20), undo: ico('<path d="M4 9h10a5.5 5.5 0 0 1 0 11H9"/><path d="M8 5 4 9l4 4"/>', 14),
    unsel: ico('<circle cx="12" cy="12" r="8.5"/>'),
    qx: ico('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>'),
    globe: ico('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>', 22),
    disk: ico('<path d="M4 4h12.5L20 7.5V20H4z"/><path d="M8 4v5h7V4M7.5 20v-6h9v6"/>', 16),
    dens: n => `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor">${Array.from({ length: n }, (_, i) => { const g = 1.6, w = (20 - g * (n - 1)) / n; return `<rect x="${(2 + i * (w + g)).toFixed(2)}" y="${n > 2 ? 4 : 3}" width="${w.toFixed(2)}" height="${n > 2 ? 7 : 18}" rx="1.3"/>${n > 2 ? `<rect x="${(2 + i * (w + g)).toFixed(2)}" y="13" width="${w.toFixed(2)}" height="7" rx="1.3"/>` : ""}`; }).join("")}</svg>`
  };
  const EMO = /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*)*/u;
  function tagLine(tags, mini, st) {
    if (!tags.length) return "";
    st = st || "line";
    if (st === "dots") return `<div class="tg td">${tags.map(t => `<i class="dt" style="--c:${esc(t.color)}" title="${esc(t.name)}"></i>`).join("")}</div>`;
    if (st === "icons") return `<div class="tg ti">${tags.map(t => { const ic = tagFace(t.name)[0]; return ic === "#" ? `<i class="dt" style="--c:${esc(t.color)}" title="${esc(t.name)}"></i>` : `<i class="ei" style="--c:${esc(t.color)}" title="${esc(t.name)}">${esc(ic)}</i>`; }).join("")}</div>`;
    if (st === "all") return `<div class="tg ta2">${tags.map(t => `<i style="--c:${esc(t.color)}">${esc(t.name)}</i>`).join("")}</div>`;
    const budget = mini ? 14 : 34; let used = 0, out = [];
    for (let k = 0; k < tags.length; k++) { const t = tags[k], n = t.name.length + 3; if (out.length && used + n > budget) { out.push(`<i class="more">+${tags.length - k}</i>`); break; } used += n; out.push(`<i style="--c:${esc(t.color)}">${esc(t.name)}</i>`); }
    return `<div class="tg">${out.join("")}</div>`;
  }
  /* place disponible sur la carte (unités em de la carte, 15 × 21) : titre ≤ 2 lignes, résumé seulement s'il tient */
  const selTxt = () => `<b>${nf(SEL.size)}</b><small>sélection</small>`;
  const LOGO = "◈"; // bouton flottant ; le losange des favoris, lui, est dessiné (.fvd) : même taille et même centre sur tous les appareils
  function cardLayout(e, z, mini) {
    const W = 15 - 2 * (mini ? z.frame : D.frame) - (mini ? 1.1 : 1.2);
    const t = e.card.wikipedia_title || "", ns0 = z.nsz;
    let ns = 1; const cpl = f => W / (0.56 * ns0 * f); // caractères par ligne
    while (ns > 0.62 && Math.ceil(t.length / cpl(ns)) > 2) ns -= 0.04;
    let dl = z.desc || 0; // l'image prend la place qui reste : le résumé garde le nombre de lignes choisi
    if (!mini && dl > 3) { // grande carte : jamais au point d'écraser l'image (au moins 9 sur 21, comme sur WikiMasters)
      const nl = Math.min(z.title || 2, Math.ceil(t.length / cpl(ns))), im = z.img === "full" ? 5 : 9;
      const pris = 2 * D.frame + 1.2 + im + nl * 1.1 * ns0 * ns + (z.tags && (e.tags || []).length ? 1.7 * z.tag + .35 : 0) + (z.sts === "off" ? 0 : 1.75 * z.stat + .35) + .7;
      dl = Math.max(3, Math.min(dl, Math.floor((21 - pris) / (.62 * (z.dlh || 1.25)))));
    }
    return { ns: Math.round(ns * 100) / 100, dl };
  }
  /* ff : aperçu de l'éditeur, « » = sans finition, sinon cette finition ; les réglages propres à la carte d'exemple sont alors ignorés */
  /* cadrage Auto (0.58) : remplit le cadre, calé vers le haut ; image à fond transparent (logo, blason) = entière, sur un fond uni.
     Le fond n'est mesuré que sur les formats qui peuvent être transparents, une fois par image ; IMGT (wcx:imgt) retient les transparentes : 1 = dessin foncé ou coloré, 2 = dessin clair, posé sur un fond sombre */
  const IMGT = new Map(load("imgt", [])), IMGV = new Set(); let IMGs = 0;
  const imgCle = u => { let h = 5381; for (let i = 0; i < u.length; i++) h = (h * 33 ^ u.charCodeAt(i)) >>> 0; return h.toString(36); }, imgSrc = u => { try { const m = String(u).match(/[?&]url=([^&]+)/); return m ? decodeURIComponent(m[1]) : String(u); } catch (_) { return String(u); } };
  const imgAuto = u => { const t = IMGT.get(imgCle(imgSrc(u))); return t ? " tr" + (t === 2 ? " cl" : "") : ""; };
  function imgLue(im) {
    const c = im.closest(".cd.fit-auto"), b = im.parentNode; if (!c || !b || !b.classList.contains("im")) return; const u = imgSrc(im.dataset.raw || im.currentSrc || im.src); if (!/\.(svg|png|gif|webp)\b/i.test(u)) return;
    const k = imgCle(u); let t = IMGT.get(k) || 0;
    if (!t && !IMGV.has(k)) {
      IMGV.add(k); try { const v = document.createElement("canvas"), n = 24, x = v.getContext("2d", { willReadFrequently: true }); v.width = v.height = n; x.drawImage(im, 0, 0, n, n); const p = x.getImageData(0, 0, n, n).data; let vide = 0, l = 0, s = 0; for (let i = 0; i < p.length; i += 4) { const a = p[i + 3]; if (a < 100) vide++; else { l += p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; s++; } } if (vide > n * n * .08 && s) t = l / s > 215 ? 2 : 1; } catch (_) { t = /\.svg/i.test(u) ? 1 : 0; } // image illisible : un SVG est presque toujours sur fond transparent
      if (t) { IMGT.set(k, t); while (IMGT.size > 3000) IMGT.delete(IMGT.keys().next().value); clearTimeout(IMGs); IMGs = setTimeout(() => store("imgt", [...IMGT]), 1500); }
    }
    if (t) { b.classList.add("tr"); b.classList.toggle("cl", t === 2); }
  }
  document.addEventListener("load", ev => { if (ev.target.tagName === "IMG") imgLue(ev.target); }, true);
  function card(e, mini, ff) {
    const c = e.card, r = rarOf(e), p = priceOf(e);
    const cs = ff == null ? CS[c.id] : null, fi = ff == null ? finOf(e) : ff, fin = fi || "r-" + r, bon = mini ? D.badges.mini : D.badges.big, lk = mixLook(LK(r), fi && FK(fi));
    const bl = sensOf(c), z = mini ? lk.mini : lk.big, hi = hasImg(e);
    let fm = (cs && cs.img) || z.img || "auto"; if (!["auto", "half", "full"].includes(fm)) fm = "auto"; const zc = mini && cs && (cs.zoom || cs.fit || cs.anc) ? lk.big : z, fit = (cs && cs.fit) || zc.fit || "auto", anc = (cs && cs.anc) || zc.anc || "center"; // image réglée dans la fiche : la vignette reprend le cadrage de la grande carte
    const ic = hi ? ` i-${fm} fit-${fit} an-${anc}${fm === "full" ? " sc-" + (z.scrim || "1") : ""}` : " i-auto";
    const LY = cardLayout(e, z, mini), bq = bmode(z, "bq", bon), bv = bmode(z, "bv", bon), vr = !!p && z.price !== false, fv = k => e.starred && favHas(mini, k), sts = z.sts || "all";
    return `<div class="cd${bl ? " bl" : ""} r-${r} f-${fin}${lum(lk.fond.ink) > 0.5 ? " dk" : ""}${mini ? " mini" : ""}${cs && cs.fin && fi ? " cust" : ""}${fv("frame") ? " fvf" : ""}${fv("dia") && sts === "off" ? " dlo" : ""}${ic}"><div class="pp">
      ${hasImg(e) ? `<div class="im${cs && cs.zoom < 1 ? " zo" : ""}${fit === "auto" ? imgAuto(c.image_url) : ""}"${fit === "contain" || (cs && cs.zoom) ? ` style="${fit === "contain" || cs.zoom < 1 ? `--bg:url('${esc(prox(c.image_url))}');` : ""}${cs && cs.zoom ? `--zm:${cs.zoom};--zo:${fit === "auto" ? "8%" : anc === "top" ? "0%" : anc === "bottom" ? "100%" : "50%"}` : ""}"` : ""}><img loading="lazy" decoding="async" alt="" src="${esc(prox(c.image_url))}" data-raw="${esc(c.image_url)}"></div>` : (T => `<div class="im ta" style="--tc:${T[1]}" title="${T[0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${T[3]}</svg></div>`)(typeOf(c))}
      ${hi && fm === "full" && String(z.scrim || "1") !== "0" ? `<i class="scr s${z.scrim || "1"}"></i>` : ""}<div class="nm${LY.ns !== 1 ? " ns" : ""}"${LY.ns !== 1 ? ` style="font-size:${(z.nsz * LY.ns).toFixed(3)}em"` : ""}>${esc(c.wikipedia_title)}</div>
      ${LY.dl ? `<div class="ca" style="-webkit-line-clamp:${LY.dl}">${esc(c._tx || c.category || "")}</div>` : ""}
      ${tagLine(e.tags || [], mini, z.tstyle)}
      ${sts === "off" ? "" : `<div class="sb${sts === "num" ? " num" : ""}${fv("dia") ? " dia" : ""}"><b title="Attaque"><span${c.atk >= 10000 ? ' class="w5"' : ""}>${nf(c.atk)}</span>${sts === "num" ? "" : `<u>${IC_ATK}</u>`}</b><b title="Défense">${sts === "num" ? "" : `<u>${IC_DEF}</u>`}<span${c.def >= 10000 ? ' class="w5"' : ""}>${nf(c.def)}</span></b>${fv("dia") ? `<i class="fvd" title="Favori"><em></em></i>` : ""}</div>`}
    </div><div class="sh"></div>${fv("dia") && sts === "off" ? `<i class="fvd lo" title="Favori"><em></em></i>` : ""}
      <div class="tw"><div class="top"><span class="rb bdg bt-${r}${z.rbk ? " bk" : ""}">${r}${e.is_shiny ? '<i class="shy">✦</i>' : ""}</span>${bq !== "off" ? badgeHTML("q", c.q_score, bq, z.qbk) : ""}${bv !== "off" && !vr ? badgeHTML("v", c.pageviews, bv, z.vbk) : ""}${p ? `<span class="pr">${nf(p.avg)} W</span>` : ""}<span class="trt">${e.count > 1 ? `<span class="nb">×${e.count}</span>` : ""}${bv !== "off" && vr ? badgeHTML("v", c.pageviews, bv, z.vbk) : ""}${fv("star") ? '<span class="st" title="Favori">★</span>' : ""}</span></div></div></div>`;
  }
  const $ = s => root.querySelector(s);
  let root, sheet = null, ficheId = null, toastT, tagSheet = null, SEL = null, busy = false, actSheet = null, designOpen = false, dTab = "img", dRar = "SR", dSize = "big";
  function tagSheetHTML() {
    const ids = ficheId ? [ficheId] : [...(SEL || [])];
    const used = new Map(); for (const e of all()) for (const t of e.tags || []) used.set(t.id, t);
    for (const t of TAGS) used.set(t.id, Object.assign({}, used.get(t.id), t));
    const list = [...used.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
    const has = t => ids.length && ids.every(id => ((DB[id] || {}).tags || []).some(x => x.id === t.id)), cv = ficheId && carteVue(), rs = new Set(cv ? rsvVu(cv).map(t => t.id) : []), ed = tagSheet.ed && tagById(tagSheet.ed);
    const f = (tagSheet.q || "").toLowerCase();
    return `<div class="scrim" data-a="tagx"></div><div class="sheet tsh${ficheId ? "" : " float"}"><div class="grab"></div>
      <h4>${ficheId ? "Étiquettes de la carte" : `Étiqueter ${ids.length} carte${ids.length > 1 ? "s" : ""}`}</h4>
      <div class="row tsl">${list.filter(t => !f || t.name.toLowerCase().includes(f)).map(t => `<button class="chip tagc${rs.has(t.id) ? " res" : has(t) ? " on" : ""}${ed && ed.id === t.id ? " cur" : ""}" style="${tcol(t.color)}" data-a="tagtoggle" data-long="tagsed" data-id="${t.id}" ${busy ? "disabled" : ""}>${esc(t.name)}${rs.has(t.id) ? SABL : ""}</button>`).join("")}
      ${f && !list.some(t => t.name.toLowerCase() === f) ? `<button class="chip add" data-a="tagnew">＋ Créer ${esc(tagSheet.q)}</button>` : ""}</div>
      ${ed ? tagEditHTML(ed, tagOrder(allTagsUse(), null)) : `<p class="sm">${cv && pasAMoi(cv) ? "Toucher une étiquette la réserve : elle sera posée quand tu auras la carte." : "Toucher une étiquette la pose ou la retire."} Appui long pour la modifier.</p>`}
      ${!ficheId ? '<p class="sm">Depuis une sélection, toucher une étiquette l\'ajoute à toutes les cartes choisies (comme l\'étiquetage groupé de WikiMasters).</p>' : ""}
      <div class="tsb"><input class="q tq" placeholder="Chercher ou créer une étiquette…" value="${esc(tagSheet.q || "")}" data-c="tq"><button class="ic" data-a="tagx" aria-label="Fermer">${IC.x}</button></div></div>`;
  }
  /* fenêtre « Thèmes » de la carte : ajouter un mot-clé de la carte à un thème, sans passer par les Réglages */
  let thSheet = null;
  function thWords(c) {
    const STOP = new Set("les des une aux dans pour par sur avec sans entre sous chez est son ses leur leurs qui que dont plus tres the and of".split(" "));
    const w = [], seen = new Set(), add = x => { const k = normT(x).trim(); if (k.length >= 3 && !STOP.has(k) && !seen.has(k)) { seen.add(k); w.push(k); } };
    const cat = (c.category || "").trim(); if (cat && cat.length <= 40) add(cat);
    for (const x of ((c.wikipedia_title || "") + " " + cat).split(/[\s,;:()«»"'’\-–—./]+/)) add(x);
    return w.slice(0, 14);
  }
  /* messages : étiquettes et thèmes dessinés comme dans les Réglages. mTag / mTheme rendent un repère que toast() remplace par le dessin (le reste du message est du texte brut, échappé) */
  const mTag = t => mref(tagPill(t));
  /* a : étiquette posée par ce thème, dessinée dans son bloc ; prop : seulement proposée (pointillés) */
  const tagPill = (t, cl) => { const [ic, lb] = tagFace(t.name || ""); return `<span class="mtg${cl || ""}" style="--c:${esc(t.color || "#888")}">${ic === "#" ? "" : `<i>${esc(ic)}</i>`}${lb ? `<span>${esc(lb)}</span>` : ""}</span>`; };
  const mTheme = (t, a, prop) => mref(`<span class="mtg th${a ? " tt2" : ""}" style="--c:${esc(t.color || "#888")}"><i>${esc(t.emo || "◆")}</i><span>${esc(t.name)}</span>${a ? `<em>&gt;</em>${tagPill(a, prop ? " prop" : "")}` : ""}</span>`);
  /* nom d'une carte (ou autre nom propre) en gras, tronqué ; montant dans la pilule des prix. Jamais de guillemets ni de coche dans un texte */
  const mB = s => mref(`<b class="mn">${esc(s)}</b>`), mCard = e => mB(e.card.wikipedia_title), mW = n => mref(n == null ? '<span class="mw" role="img" aria-label="aucune vente récente">— W</span>' : `<span class="mw">${nf(n)} W</span>`);
  /* règle (Gabriel, 26/12) : dans un éditeur, enregistrer, créer, renommer ou supprimer donne toujours un message court */
  const nCart = n => nf(n) + " carte" + (n > 1 ? "s" : "");
  function thToast(t, w, add, before) { // before = nombre de cartes du thème avant la modif
    const n = themeCount(t), d = n - before, a = t.auto && tagById(t.auto);
    toast(`${mB(w)} ${add ? "ajouté à" : "retiré de"} ${mTheme(t, a)}\n${nf(n)} carte${n > 1 ? "s" : ""} ${a ? `possible${n > 1 ? "s" : ""}` : "dans le thème"} · ${d ? (d > 0 ? "+" : "−") + nf(Math.abs(d)) : add ? "aucune en plus" : "aucune en moins"}`, 3600);
  }
  function thSheetHTML() {
    const e = ficheId && carteVue(); if (!e) return "";
    const c = e.card, TH = UI.themes || [], x = cardText(c);
    const mine = new Set(themesOf(c).map(t => t.id)), sel = TH.find(t => t.id === thSheet.t), W = thWords(c);
    const hit = t => (t.kw || []).filter(w => kwHit(x, w));
    return `<div class="scrim" data-a="thx"></div><div class="sheet tsh ths"><div class="grab"></div>
      <h4>Thèmes de <b>${esc(c.wikipedia_title)}</b></h4>
      <div class="row tsl">${TH.map(t => `<button class="chip tagc thq${mine.has(t.id) ? " on" : ""}${sel && sel.id === t.id ? " cur" : ""}" style="${tcol(t.color)}" data-a="thsw" data-id="${t.id}">${esc(t.emo || "◆")} ${esc(t.name)}${mine.has(t.id) ? ` <small>· ${esc(hit(t).map(kwNom).join(", "))}</small>` : ""}</button>`).join("") || '<span class="sm">Aucun thème : crée le premier ci-dessous.</span>'}</div>
      ${sel ? themeEditHTML(sel, `<p class="sm">Mots de cette carte :</p><div class="row">${W.map(w => { const has = (sel.kw || []).some(k => normT(k) === w); return `<button class="chip bw${has ? " on" : ""}" data-a="thsword" data-id="${sel.id}" data-w="${esc(w)}" aria-pressed="${has}">${esc(w)}</button>`; }).join("")}</div>`) : `<p class="sm">Touche un thème pour le modifier et lui ajouter un mot de cette carte.</p>`}
      <div class="tsb"><input class="q thq" placeholder="Nom d'un nouveau thème…" value="${esc(thSheet.q || "")}" data-c="thq"><button class="btn ghost" data-a="thsnew">Créer</button><button class="ic" data-a="thx" aria-label="Fermer">${IC.x}</button></div></div>`;
  }
  function pagerHTML(PI, total) {
    if (PI.pages < 2) return "";
    return `<nav class="pager"><button class="ic" data-a="pg" data-d="-1" ${PI.page ? "" : "disabled"} aria-label="Page précédente">‹</button><span>Page ${PI.page + 1} / ${PI.pages}</span><button class="ic" data-a="pg" data-d="1" ${PI.page < PI.pages - 1 ? "" : "disabled"} aria-label="Page suivante">›</button></nav>`;
  }
  function actSheetHTML() {
    const ids = [...SEL], sel = ids.map(id => DB[id]).filter(Boolean);
    if (actSheet.mode === "untag") {
      const m = new Map(); for (const e of sel) for (const t of e.tags || []) { const x = m.get(t.id) || Object.assign({ n: 0 }, t); x.n++; m.set(t.id, x); }
      return `<div class="scrim" data-a="actx"></div><div class="sheet float"><div class="grab"></div><h4>Retirer une étiquette de ${ids.length} carte${ids.length > 1 ? "s" : ""}</h4>
        <div class="row">${[...m.values()].sort((a, b) => b.n - a.n).map(t => `<button class="chip tagc" style="--c:${esc(t.color)}" data-a="untag" data-id="${t.id}" ${busy ? "disabled" : ""}>✕ ${esc(t.name)} <small>${t.n}</small></button>`).join("") || '<span class="sm">Aucune étiquette sur ces cartes.</span>'}</div>
        <div class="row end"><button class="btn ghost" data-a="actback">Retour</button></div></div>`;
    }
    if (actSheet.mode === "recycle") {
      const dv = cur().dup, KP = dv ? dupInfo().keep : null, multi = dv ? sel.filter(e => !e.starred && (e.count || 1) > 1).length : 0, kept = KP ? sel.filter(e => !e.starred && KP.has(e.id)).length : 0;
      const ok = sel.filter(e => !e.starred && !(dv && (e.count || 1) > 1) && !(KP && KP.has(e.id))), fav = sel.filter(e => e.starred).length, by = {};
      ok.forEach(e => { const r = rarOf(e); by[r] = (by[r] || 0) + 1; });
      const all0 = ok.length; ok.splice(RMAX); for (const r in by) delete by[r]; ok.forEach(e => { const r = rarOf(e); by[r] = (by[r] || 0) + 1; }); // WikiMasters : 100 exemplaires au plus par envoi
      const hi = (by.L || 0) + (by.UR || 0) + (by.SR || 0);
      return `<div class="scrim" data-a="actx"></div><div class="sheet float"><div class="grab"></div><h4>Recycler</h4>
        <p class="big"><b>${ok.length}</b> carte${ok.length > 1 ? "s" : ""} seront recyclées${all0 > ok.length ? ` (sur ${all0})` : ""}${fav ? `, ${fav} en favori exclue${fav > 1 ? "s" : ""}` : ""}.</p>
        ${all0 > ok.length ? `<p class="sm">WikiMasters accepte ${RMAX} cartes par envoi : les ${all0 - ok.length} autres restent sélectionnées, touche à nouveau <b>Recycler</b> pour elles.</p>` : ""}
        <div class="row">${RAR.filter(r => by[r]).reverse().map(r => `<span class="chip">${RN[r]} : ${by[r]}</span>`).join("")}</div>
        ${kept ? `<p class="sm">${kept} exemplaire${kept > 1 ? "s" : ""} marqué${kept > 1 ? "s" : ""} <b>Gardé</b> exclu${kept > 1 ? "s" : ""} : il en reste toujours un de chaque carte.</p>` : ""}
        ${multi ? `<p class="warn">${multi} carte${multi > 1 ? "s" : ""} en plusieurs exemplaires (×2 et plus) ignorée${multi > 1 ? "s" : ""} : on ne sait pas encore si le recyclage en retire un seul ou tous. Recycle-les à la main sur WikiMasters.</p>` : ""}
        ${hi ? `<p class="warn">Attention : ${hi} carte${hi > 1 ? "s" : ""} Super rare, Ultra rare ou Légendaire dans le lot.</p>` : ""}
        <p class="sm">C'est irréversible. Le recyclage passe par l'outil de recyclage groupé de WikiMasters.</p>
        <div class="row end"><button class="btn ghost" data-a="actback">Annuler</button><button class="btn danger" data-a="recycle" aria-label="Recycler ${nCart(ok.length)}" title="Recycler ${nCart(ok.length)}" ${ok.length && !busy ? "" : "disabled"}>${IC.recy}${ok.length}${all0 > ok.length ? ` (sur ${all0})` : ""}</button></div></div>`;
    }
    const anyOff = sel.some(e => !e.starred), anyOn = sel.some(e => e.starred);
    return `<div class="scrim" data-a="actx"></div><div class="sheet float"><div class="grab"></div><h4>${WBACK ? `Toute la vue · ${nCart(ids.length)}` : `${ids.length} carte${ids.length > 1 ? "s" : ""} sélectionnée${ids.length > 1 ? "s" : ""}`}</h4>
      <div class="agrid">
        <button data-a="tagsheet"><b>${IC.tag}</b>Ajouter une étiquette</button>
        <button data-a="actmode" data-m="untag"><b>${IC.tagx}</b>Retirer une étiquette</button>
        <button data-a="bstar" data-on="1" ${anyOff ? "" : "disabled"}><b>${IC.star}</b>Ajouter aux favoris</button>
        <button data-a="bstar" data-on="0" ${anyOn ? "" : "disabled"}><b>${IC.staro}</b>Retirer des favoris</button>
        <button data-a="qadd"><b>${IC.price}</b>Ajouter à la file de prix</button>
        <button data-a="qdel" ${ids.some(id => QUEUE.includes(id)) ? "" : "disabled"}><b>${IC.qx}</b>Retirer de la file de prix</button>
        <button class="dz${WBACK ? " wide" : ""}" data-a="actmode" data-m="recycle"><b>${IC.recy}</b>Recycler…</button>
        ${WBACK ? "" : `<button class="wide" data-a="selnone"><b>${IC.unsel}</b>Tout désélectionner</button>`}
      </div><div class="row end"><button class="ic" data-a="actx" aria-label="Fermer">${IC.x}</button></div></div>`;
  }
  const HINTS = { sync: "⟳ Synchro rapide : nouvelles cartes, favoris, étiquettes. Appui long : synchro complète (retire aussi les cartes vendues ou recyclées).", selmode: "☑ Sélection : touche les cartes à choisir, puis ⋯.", sheet: "☰ Tri, regroupement, filtres et réglages de la vue.", saveview: "Crée une nouvelle vue avec les réglages actuels." };
  function hintOnce(k) { const H = UI.hints || (UI.hints = {}); if (!HINTS[k] || H[k]) return false; H[k] = 1; saveUI(); setTimeout(() => toast(HINTS[k], 4200), 60); return true; }
  const APPV = "0.58.2";
  setTimeout(() => { try { const t = sessionStorage.getItem("wcx:sell"); if (t && location.pathname.startsWith("/collection")) { sessionStorage.removeItem("wcx:sell"); const cp = sessionStorage.getItem("wcx:sellcp"); sessionStorage.removeItem("wcx:sellcp"); toast(cp ? `Titre ${mB(t)} copié : colle-le dans la recherche du site, puis ouvre sa vente.` : `Vente : ouvre ${mB(t)} dans la collection du site, puis son bouton de vente.`, 7000); } } catch (_) {} }, 2500);
  try { const vv = window.visualViewport; if (vv) { const kb = () => { const h = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); if (root) root.style.setProperty("--kb", (h > 60 ? h : 0) + "px"); }; vv.addEventListener("resize", kb); vv.addEventListener("scroll", kb); } } catch (_) {} // clavier iOS : la barre de recherche des étiquettes reste au-dessus
  /* message en haut de l'écran, un seul à la fois ; o.wm = texte renvoyé tel quel par le serveur WikiMasters (marqué « W ») */
  function toast(m, ms, o) { if (!root) return; const t = root.querySelector(".toast"); if (!t) return; t.innerHTML = mHTML(m); t.classList.toggle("wm", !!(o && o.wm)); if (o && o.wm) t.insertAdjacentHTML("afterbegin", '<b class="twm" title="Message de WikiMasters">W</b>'); const q = UI.open && root.querySelector(".qbar"); t.style.top = q ? Math.round(q.getBoundingClientRect().bottom + 8) + "px" : ""; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms || 2200); }

  const GP = {}; // page affichée dans chaque groupe déplié
  function pageInfo(v, L) {
    const per = v.per || 100;
    if (v.group !== "none") {
      // regroupé : tous les groupes de la collection, pagination seulement à l'intérieur d'un groupe déplié
      const slice = [], groups = [];
      for (const [t, arr, k] of groupsFor(v, L)) {
        const open = (v.open || []).includes(k), pages = Math.max(1, Math.ceil(arr.length / per)), page = Math.min(GP[v.id + "\u0001" + k] || 0, pages - 1), shown = open ? arr.slice(page * per, page * per + per) : [];
        slice.push(...shown); groups.push([t, arr, k, shown, page, pages]);
      }
      return { per, page: 0, pages: 1, slice, groups };
    }
    const pages = Math.max(1, Math.ceil(L.length / per)), page = Math.min(PAGE[v.id] || 0, pages - 1);
    return { per, page, pages, slice: L.slice(page * per, page * per + per), more: false };
  }
  let TAGN = null; // nom des étiquettes par id (pour les icônes de vue)
  function viewIcon(v) {
    if (v.icon) return v.icon;
    if (v.tagx || !(v.tags || []).length) return ""; // étiquettes exclues : leur emoji ne représente pas la vue
    if (!TAGN) { TAGN = new Map(); for (const t of TAGS) TAGN.set(t.id, t.name); for (const e of all()) for (const t of e.tags || []) TAGN.set(t.id, t.name); }
    for (const id of v.tags) { const m = (TAGN.get(id) || "").match(EMO); if (m) return m[0]; }
    return "";
  }
  const revBtn = (a, l, t) => `<button class="btn ghost vrev" data-a="${a}" aria-label="${t}" title="${t}">${IC.undo}${l === "Revenir" ? "" : l}</button>`; // action : rectangle neutre, à côté de la vue modifiée (point doré)
  function viewChip(x, on, mod) {
    const ic = viewIcon(x), mode = x.disp || UI.vdisp || "both", showName = !ic || mode !== "icon", showIc = ic && mode !== "name";
    return `<button class="chip vchip${on ? " on" : ""}${showIc && !showName ? " ico" : ""}${mod ? " mod" : ""}" data-a="view" data-id="${x.id}" title="${esc(x.name)}" aria-label="${esc(x.name)}${mod ? ", modifiée" : ""}">${showIc ? `<i>${esc(ic)}</i>` : ""}${showName ? esc(x.name) : ""}</button>`;
  }
  const tileHTML = (e, v) => `<button class="tile${SEL && SEL.has(e.id) ? " sel" : ""}" data-a="${SEL ? "pick" : "fiche"}" data-id="${e.id}">${card(e, v.cols > 1)}${wishPill(e, (v.wi || [])[0])}${v.dup && LASTDUP && LASTDUP.members.has(e.id) ? `<i class="kp${LASTDUP.keep.has(e.id) ? " k" : ""}">${LASTDUP.keep.has(e.id) ? "Gardé" : "En trop"} · ${esc(dshort(e.obtained_at))}</i>` : ""}</button>`;
  // en vue regroupée, la sélection « tout » ne prend que les cartes des groupes dépliés
  function openOnly(v, arr) { if (v.group === "none") return arr; const ids = new Set(), out = []; for (const [t, a, k] of groupsFor(v, arr)) if (!t || (v.open || []).includes(k)) for (const e of a) if (!ids.has(e.id)) { ids.add(e.id); out.push(e); } return out; }
  function selPatch(id) {
    const on = SEL.has(id); root.querySelectorAll(".body .tile").forEach(t => { if (t.dataset.id === id) t.classList.toggle("sel", on); });
    const c = root.querySelector(".selc"); if (c) c.innerHTML = selTxt();
    const a = root.querySelector('.dock [data-a="selacts"]'); if (a) a.disabled = !SEL.size;
    // bandeau « toute la page » : recalculé seulement quand il peut changer
    const allOn = SHOWN.length && SHOWN.every(e => SEL.has(e.id)), old = root.querySelector(".selban");
    if (!allOn && !old) return;
    const v = cur(), L = listFor(v), html = selBannerHTML(L, pageInfo(v, L)), t = document.createElement("div"); t.innerHTML = html;
    if (old) old.replaceWith(...t.childNodes); else { const b = root.querySelector(".dock"); if (b && t.firstChild) b.before(t.firstChild); }
  }
  function selBannerHTML(L, PI) {
    const v = cur(), A = openOnly(v, L), P = openOnly(v, PI.slice), gr = v.group !== "none" ? " des groupes dépliés" : "";
    if (SELALL && A.length && A.every(e => SEL.has(e.id))) return `<div class="selban">Les <b>${nf(A.length)}</b> cartes${gr} qui correspondent aux critères actuels sont sélectionnées.<button data-a="selpage">Annuler</button></div>`;
    if (P.length && P.every(e => SEL.has(e.id)) && SEL.size < A.length) return `<div class="selban">${PI.pages > 1 ? "Toute la page est sélectionnée." : "Sélection faite."}<button data-a="selfilter">Sélectionner les ${nf(A.length)} cartes${gr} des critères actuels</button></div>`;
    if (gr && !P.length && PI.slice.length) return `<div class="selban">Déplie un groupe pour pouvoir sélectionner ses cartes.</div>`;
    return "";
  }
  let lastFiche = null;
  const layHTML = () => `${ficheId ? ficheHTML() : ""}${tagSheet ? tagSheetHTML() : ""}${thSheet ? thSheetHTML() : ""}${actSheet ? actSheetHTML() : ""}${saleSheet ? saleSheetHTML() : ""}${ficheId && FED && FED.add ? feAddHTML() : ""}`;
  /* même écran, contenu mis à jour sur place : les listes défilantes internes (étiquettes, thèmes) gardent leur position */
  function designPut(old, nw) {
    const ys = [...old.querySelectorAll(".tmg")].map(x => [x.classList.contains("thl") ? "thl" : "tags", x.scrollTop]);
    [...nw.children].forEach((c, i) => { const o = old.children[i]; if (c.classList.contains("dbody") && o.classList.contains("dbody")) o.innerHTML = c.innerHTML; else o.replaceWith(c.cloneNode(true)); });
    for (const [k, y] of ys) { const x = old.querySelector(k === "thl" ? ".tmg.thl" : ".tmg:not(.thl)"); if (x) x.scrollTop = y; }
    const ed = old.querySelector(".tedit"); if (ed && SHOWED !== (TEDIT || THEDIT)) { SHOWED = TEDIT || THEDIT; const row = ed.previousElementSibling || ed; const L = ed.closest(".tmg"); if (L) { const lb = L.getBoundingClientRect(), rb = row.getBoundingClientRect(), eb = ed.getBoundingClientRect(); if (rb.top < lb.top) L.scrollTop += rb.top - lb.top - 4; else if (eb.bottom > lb.bottom) L.scrollTop += Math.min(eb.bottom - lb.bottom + 6, rb.top - lb.top - 4); } }
    if (!ed) SHOWED = null;
  }
  /* la page WikiMasters dessous ne défile plus tant que la surcouche est ouverte (elle volait les gestes) */
  function render() {
    if (!root) return;
    if (WBACK && UI.open && !sheet && !ficheId && !saleSheet && !designOpen && !actSheet && !tagSheet) return wvEnd(); // retour à la Collection du site
    qClean(); if (qMode && !QUEUE.length) qMode = false;
    if (dbReady && UI.open && ficheId && !DB[ficheId]) { ficheId = (qMode && QUEUE[0]) || null; tagSheet = thSheet = null; } // carte partie pendant que sa fiche était ouverte
    if (saleSheet && !sales().length && !preps().length) saleSheet = false;
    if (!ficheId) FED = null; // l'édition de la fiche s'arrête quand on la quitte
    edSync();
    const SNAP = UI.open ? snapScroll() : [];
    TAGN = null;
    root.classList.toggle("open", !!UI.open); root.classList.toggle("lefty", lefty()); root.classList.toggle("off", !!UI.off); { const fb = root.querySelector(".fabs>.fab"); if (fb) fb.setAttribute("aria-pressed", String(!UI.off)); }
    pkRender(); if (PKP && PKP.fi && !UI.open) { siteDirty(); try { siteDress(PKP.fi, true, { big: true, other: false }); } catch (e) {} }
    lockPage(!!UI.open); if (!UI.open) themeColor(false);
    if (!UI.open) { setRender(); return; }
    { const a = root.querySelector(".app"), st = designOpen || WBACK ? "" : vbgStyle(cur().bg); if (a) a.classList.toggle("solo", !!WBACK && !ficheId && !designOpen); if (a && a.dataset.bg !== st) { a.dataset.bg = st; a.setAttribute("style", st); a.classList.toggle("vbg", !!st); } themeColor(true); }
    if (designOpen) {
      const old = root.querySelector(".app > .design"), key = String(designOpen), t = document.createElement("div"); t.innerHTML = designHTML();
      const nw = t.firstElementChild; nw.dataset.m = key;
      // même panneau, même onglet : mise à jour sur place, la zone qui défile reste le même élément
      if (old && old.dataset.m === key && old.children.length === nw.children.length) {
        designPut(old, nw);
      }
      else { const y = old && old.dataset.m === key ? (old.querySelector(".dbody") || {}).scrollTop || 0 : 0; const a = root.querySelector(".app"); a.innerHTML = ""; a.appendChild(nw); if (y) { const b = nw.querySelector(".dbody"); if (b) b.scrollTop = y; } }
      return;
    }
    const keepId = root.querySelector(".fiche") ? lastFiche : null;
    const restore = () => { restoreScroll(SNAP, keepId !== ficheId); lastFiche = ficheId; };
    const lay = root.querySelector(".app > .lay");
    // fiche ouverte : seule la couche du dessus est redessinée, la collection derrière ne bouge pas
    if (ficheId && !sheet && lay && root.querySelector(".app .body")) { lay.innerHTML = layHTML(); restore(); return; }
    if (WBACK) { root.querySelector(".app").innerHTML = `${sheet ? sheetHTML(cur()) : ""}<div class="lay">${layHTML()}</div>`; restore(); return; } // par-dessus la Collection du site : seulement la fenêtre demandée
    const v = cur(), L = listFor(v), PI = pageInfo(v, L), G = PI.groups || [[null, PI.slice, null, PI.slice, 0, 1]], n = all().length;
    if (SEL && SEL.size) { const ok = new Set(L.map(e => e.id)); for (const id of [...SEL]) if (!ok.has(id)) SEL.delete(id); } // la sélection suit les filtres
    const scroller = root.querySelector(".body"), y = scroller ? scroller.scrollTop : 0;
    SHOWN = G.flatMap(g => g[3]); const virt = SHOWN.length > VMIN; // beaucoup de cartes : seules les vignettes proches de l'écran sont dans la page (09-liste.js)
    root.querySelector(".app").innerHTML = `
      <div class="ctop"><header class="hd"><button class="ic pfb" data-a="design" aria-label="Profil et réglages">${avatarHTML()}</button>
        <div class="tt"><b>Ma collection</b><small>${n ? `${L.length} / ${n} cartes` : "pas encore synchronisée"}${META.syncedAt ? " · synchro " + ago(META.syncedAt) : ""}</small></div>
        <button class="ic xr" data-a="close" aria-label="Revenir à WikiMasters">${IC.x}</button></header>
      ${syncing ? `<div class="bar sbar">${syncing.full ? "Synchro complète" : "Synchro rapide"}… page ${syncing.page} · ${syncing.n} cartes lues</div>` : !dbReady ? `<div class="bar">Chargement de ta collection…</div>` : ""}
      <div class="views"><button class="chip bst" data-a="gopulls" aria-label="Ouvrir des paquets sur WikiMasters" title="Paquets">${IC.booster}</button>${QUEUE.length ? `<button class="chip qchip" data-a="qopen">₩ File de prix · ${QUEUE.length}</button><button class="chip" data-a="qclear" aria-label="Vider la file de prix">✕</button>` : ""}${salePill()}${VIEWS.map(x => viewChip(x, x.id === v.id, x.id === v.id && dirty()) + (x.id === v.id && dirty() ? revBtn("vrevert", "Revenir", "Revenir aux réglages enregistrés") : "")).join("")}</div></div>
      <div class="body">${!n ? `<div class="empty"><p>Ta collection n'est pas encore chargée ici.</p><button class="btn" data-a="sync">Synchroniser maintenant</button><p class="sm">La synchro lit tes pages de collection une par une, comme si tu les faisais défiler.</p></div>` :
        !L.length ? `<div class="empty"><p>Aucune carte ne correspond.</p><p class="sm">Change la recherche ou les filtres de cette vue.</p></div>` :
        G.map(([t, arr, k, shown, gp, gps], gi) => { const f = t && !(v.open || []).includes(k); return `${t ? `<button class="gh${f ? " f" : ""}" data-a="fold" data-k="${esc(k)}"><span>▾</span>${esc(t)} <small>${arr.length}</small></button>` : ""}${f ? "" : `${virt ? vGrid(gi, v) : `<div class="grid c${v.cols}">${shown.map(e => tileHTML(e, v)).join("")}</div>`}${gps > 1 ? `<nav class="pager gp"><button class="ic" data-a="gpg" data-k="${esc(k)}" data-d="-1" ${gp ? "" : "disabled"} aria-label="Cartes précédentes du groupe">‹</button><span>${nf(gp * PI.per + 1)}–${nf(Math.min(arr.length, gp * PI.per + PI.per))} sur ${nf(arr.length)}</span><button class="ic" data-a="gpg" data-k="${esc(k)}" data-d="1" ${gp < gps - 1 ? "" : "disabled"} aria-label="Cartes suivantes du groupe">›</button></nav>` : ""}`}`; }).join("")}
      ${n && !PI.groups ? pagerHTML(PI, L.length) : ""}</div>${SEL ? selBannerHTML(L, PI) : ""}<div class="dock${SEL ? " sel" : ""}"><div class="tools">${SEL ? `<span class="selc">${selTxt()}</span><button class="btn ghost" data-a="selall" aria-label="Sélectionner toute la page" title="Toute la page">${IC.tpage}</button><button class="btn" data-a="selacts" aria-label="Actions" title="Actions" ${SEL.size ? "" : "disabled"}>${IC.acts}</button><button class="ic" data-a="selmode" aria-label="Quitter la sélection">${IC.x}</button>` : `<input class="q" type="search" placeholder="Chercher un titre, une catégorie…" value="${esc(v.q)}" data-c="q">
        <button class="ic" data-a="selmode" data-hint="selmode" aria-label="Sélectionner plusieurs cartes">${IC.sel}</button>`}<button class="ic" data-a="sheet" data-hint="sheet" aria-label="Affichage, tri et filtres">${IC.menu}</button></div></div>${sheet ? sheetHTML(v) : ""}<div class="lay">${layHTML()}</div>`;
    vMount(G.map(g => g[3]), v, y);
    restore(); vFill();
  }
  /* donne à l'élément a le contenu et les attributs de b, sans recréer ce qui ne change pas */
  function renderSheet() {
    const w = root.querySelector(".sheetwrap"); if (!w) return render();
    const SNAP = snapScroll();
    // mise à jour sur place : seuls les éléments qui changent sont touchés, les zones qui défilent ne sont jamais recréées
    const t = document.createElement("div"); t.innerHTML = sheetHTML(cur());
    for (const q of [".shead", ".sbody", ".sfoot"]) { const o = w.querySelector(q), n = t.querySelector(q); if (o && n) morph(o, n); else { w.outerHTML = t.innerHTML; break; } }
    restoreScroll(SNAP);
  }
  const VEMO = ["⭐", "❤️", "🔥", "💎", "♻️", "💰", "🏆", "📌", "🎯", "🧪", "🌿", "🎨", "🎬", "⚽", "📍", "🏛"];
  const RMAX = 100; // recyclage groupé : limite du serveur WikiMasters par envoi
  let PFL = null; // liste ouverte dans le panneau flottant de la Collection du site
  const fcolsHTML = v => `<div class="fcols">${FCOLS.map(([k, l, o]) => { const x = fcolVal(v, k, o), c = o.find(y => y[0] === x) || o[0]; return `<div><h4><i>${{ img: IC.img, price: IC.price, star: IC.star, dups: IC.pages }[k]}</i>${l}</h4><label class="fcs${c === o[0] ? "" : " on"}"><b>${x === "pmin" ? "&gt; " + nf(v.pmin) : c[1]}</b><select data-c="fcol" data-k="${k}" aria-label="${k === "dups" ? "Doublons" : l}">${o.map(y => `<option value="${y[0]}" ${y === c ? "selected" : ""}>${y[2]}</option>`).join("")}</select></label></div>`; }).join("")}</div>${v.pmin ? `<label class="pmin">Valeur de plus de<input type="number" inputmode="numeric" min="1" step="1" value="${v.pmin}" data-c="pmin" aria-label="Valeur minimale en wikibidous">W</label><p class="sm">Prix moyen connu seulement : une carte jamais vérifiée avec ₩ n'apparaît pas.</p>` : ""}`;
  const persoHTML = (v, vi) => `<h4><i>${IC.smile}</i>Icône de la vue</h4><div class="row emo">${VEMO.map(x => `<button class="chip em${v.icon === x ? " on" : ""}" data-a="vicon" data-v="${x}">${x}</button>`).join("")}<button class="chip" data-a="vicon" data-v="?">Autre…</button><button class="chip${!v.icon ? " on" : ""}" data-a="vicon" data-v="">${!v.icon && vi ? `Auto (${esc(vi)})` : "Aucune"}</button></div>
      <p class="sm">Sans icône choisie, une vue filtrée sur une étiquette à emoji reprend cet emoji.</p>
      ${vbgHTML(v)}
      <h4><i>${IC.name}</i>Cette vue dans la barre</h4><div class="row">${[["both", "Icône + nom"], ["icon", "Icône seule"], ["name", "Nom seul"]].map(([k, l]) => `<button class="chip${(v.disp || UI.vdisp || "both") === k ? " on" : ""}" data-a="vdisp" data-v="${k}">${l}</button>`).join("")}</div>${WBACK ? `<div class="row"><button class="btn ghost" data-a="renview">Renommer</button><button class="btn ghost dg" data-a="delview">Supprimer la vue</button></div>` : ""}`;
  function sheetHTML(v) {
    const tags = allTags();
    const chip = (k, val, label, on, ic, cls, sty) => `<button class="chip${ic ? " wi" : ""}${cls ? " " + cls : ""}${on ? " on" : ""}" ${sty ? `style="${sty}"` : ""} data-a="set" data-k="${k}" data-v="${esc(val)}">${ic || ""}${label}</button>`;
    const rchip = (k, r, label, on) => chip(k, r, label, on, "", "rc", `--rc:${rarLine(r)};--rg:${frameGrad(LK(r).cadre)};--rt:${rarInk(r)}`);
    const n = listFor(v).length, vi = viewIcon(v);
    const incx = k => `<button class="incx${v[k] ? " ex" : ""}" data-a="set" data-k="${k}" aria-pressed="${!!v[k]}" title="${v[k] ? "Cache les cartes de la sélection" : "Montre les cartes de la sélection"}">${v[k] ? "Exclure" : "Inclure"}</button>`; // vaut pour toute la sélection du bloc
    const GI = { none: "", rarity: IC.rarity, type: ico(TYPES[3][3]), theme: IC.book, tag: IC.tag, scat: IC.tree, category: IC.tree, qtier: IC.q, vtier: IC.v, price: IC.price };
    const SI = { recent: IC.recent, rarity: IC.rarity, atk: IC.atk, def: IC.def, q: IC.q, views: IC.v, price: IC.price, pdate: IC.recent, name: IC.name };
    const SEC = UI.sec || {}, sec = (k, title, html, now) => { const op = SEC[k] !== false; return `<button class="sec${op ? " op" : ""}" data-a="sec" data-v="${k}" aria-expanded="${op}"><span>${title}${now && !op ? `<small>${now}</small>` : ""}</span>${IC.group}</button>${op ? `<div class="secb">${html}</div>` : ""}`; };
    if (WBACK) { // Collection du site : panneau flottant au-dessus de la barre du bas ; une liste ouverte prend sa place (PFL), rien ne change avant Appliquer
      const RL = [...RAR].reverse(), sg = k => `<span class="sg">${[["0", "Inclure"], ["1", "Exclure"]].map(([x, l]) => `<button class="${(x === "1") === !!v[k] ? x === "1" ? "non" : "on" : ""}" data-a="set" data-k="${k}" data-v="${x}" aria-pressed="${(x === "1") === !!v[k]}">${l}</button>`).join("")}</span>`;
      const li = (k, l, on, non) => `<button class="chip li${non ? " non" : on ? " on" : ""}" data-a="pfl" data-v="${k}"><span>${l}</span>${IC.group}</button>`, cnt = (l, k, sans, x) => { const n = (v[k] || []).length + (v[sans] ? 1 : 0); return [l + (n ? (v[x] ? " · sauf " : " · ") + n : ""), !!n, !!(n && v[x])]; };
      const nplus = (v.qt || []).length + (v.vt || []).length + (v.wi || []).length + FCOLS.filter(([k, l, o]) => fcolVal(v, k, o) !== o[0][0]).length, cols = v.id === "tous" ? siteCols("collection") : v.cols;
      const tiers = `<div class="tiers"><div role="group" aria-label="Palier de qualité"><i title="Qualité">${IC.q}</i>${RL.map(r => rchip("qt", r, r, (v.qt || []).includes(r))).join("")}</div><div role="group" aria-label="Palier de popularité"><i title="Popularité">${IC.v}</i>${RL.map(r => rchip("vt", r, r, (v.vt || []).includes(r))).join("")}</div></div>`;
      const LS = {
        tags: () => ["Étiquettes", sg("tagx"), `<div class="row${v.tagx ? " ex" : ""}">${chip("notag", "1", "Sans étiquette", v.notag, "", "sans")}${tags.map(t => `<button class="chip tagc${v.tags.includes(t.id) ? " on" : ""}" style="${tcol(t.color)}" data-a="set" data-k="tags" data-v="${t.id}">${esc(t.name)} <small>${t.n}</small></button>`).join("")}</div>`],
        th: () => ["Thèmes", sg("thex"), `<div class="row${v.thex ? " ex" : ""}">${chip("noth", "1", "Sans thème", v.noth, "", "sans")}${(UI.themes || []).map(t => `<button class="chip tagc${(v.th || []).includes(t.id) ? " on" : ""}" style="${tcol(t.color)}" data-a="set" data-k="th" data-v="${t.id}">${t.emo ? esc(t.emo) + " " : ""}${esc(t.name)}</button>`).join("")}</div>`],
        sort: () => ["Trier par", "", `<div class="row">${Object.entries(SORTS).map(([k, l]) => chip("sort", k, l, v.sort === k, SI[k])).join("")}</div>`],
        group: () => ["Regrouper", "", `<div class="row">${Object.entries(GROUPS).map(([k, l]) => chip("group", k, l, v.group === k, GI[k])).join("")}</div>`],
        plus: () => ["Plus de filtres", "", `${tiers}${wishRow(v)}${fcolsHTML(v)}`],
        perso: () => ["Personnaliser", "", persoHTML(v, vi)]
      }, S = PFL && LS[PFL] && LS[PFL]();
      return `<div class="sheetwrap"><div class="scrim" data-a="wvx"></div><div class="sheet vs pflo"><div class="shead">${S ? `<button class="ic" data-a="pfl" data-v="" aria-label="Retour aux réglages">‹</button><b>${S[0]}</b>${S[1]}` : `<b>${v.id === "tous" ? "Tri et filtres" : (vi ? esc(vi) + " " : "") + esc(v.name)}</b>`}</div><div class="sbody">${S ? S[2] : `
        <div class="hrow"><h4>Rareté</h4>${sg("rarx")}</div><div class="row rl${v.rarx ? " ex" : ""}" role="group" aria-label="Rareté">${RL.map(r => rchip("rar", r, `<span title="${RN[r]}">${r}</span>`, v.rar.includes(r))).join("")}</div>
        <div class="row">${li("tags", ...cnt("Étiquettes", "tags", "notag", "tagx"))}${(UI.themes || []).length ? li("th", ...cnt("Thèmes", "th", "noth", "thex")) : ""}</div>
        <h4>Trier et regrouper</h4><div class="row">${li("sort", SORTS[v.sort] || SORTS.recent)}${li("group", v.group && v.group !== "none" ? "Par " + GROUPS[v.group].toLowerCase() : "Sans groupe", v.group && v.group !== "none")}</div>
        ${wvLarge() ? "" : `<h4>Cartes par ligne</h4><div class="dens">${[1, 2, 3, 4].map(c => `<button class="${cols === c ? "on" : ""}" data-a="set" data-k="cols" data-v="${c}" aria-label="${c} par ligne" aria-pressed="${cols === c}">${IC.dens(c)}</button>`).join("")}</div>`}
        ${v.id !== "tous" ? `<div class="hrow"><h4>Cartes par page</h4><span class="sg">${[50, 100].map(c => `<button class="${wvPer() === c ? "on" : ""}" data-a="wvper" data-v="${c}" aria-pressed="${wvPer() === c}">${c}</button>`).join("")}</span></div>` : ""}<div class="row">${li("plus", "Plus de filtres" + (nplus ? " · " + nplus : ""), !!nplus)}${v.id !== "tous" ? li("perso", "Personnaliser") : ""}</div>`}</div>
        <div class="sfoot">${v.id !== "tous" ? `<button class="ic vsv" data-a="vsave" ${dirty() ? "" : "disabled"} aria-label="Enregistrer sur ${esc(v.name)}" title="Enregistrer sur cette vue">${IC.disk}</button>` : ""}<button class="ic" data-a="saveview" aria-label="Nouvelle vue" title="Nouvelle vue">＋</button><button class="btn" data-a="sheetx">Appliquer · ${nCart(n)}</button><button class="ic pfx" data-a="wvx" aria-label="Fermer sans appliquer" title="Fermer sans appliquer">${IC.x}</button></div></div></div>`;
    }
    return `<div class="sheetwrap"><div class="scrim" data-a="sheetx"></div><div class="sheet vs"><div class="shead"><div><b>Affichage · ${vi ? esc(vi) + " " : ""}${esc(v.name)}</b><small>${n} carte${n > 1 ? "s" : ""} correspondent</small></div></div><div class="sbody">
      ${sec("tri", "Tri", `<div class="sg"><div><h4><i>${IC.sort}</i>Trier par</h4><div class="colb">${Object.entries(SORTS).map(([k, l]) => chip("sort", k, l, v.sort === k, SI[k])).join("")}</div></div>
        <div><h4><i>${IC.group}</i>Regrouper</h4><div class="colb">${Object.entries(GROUPS).map(([k, l]) => chip("group", k, l, v.group === k, GI[k])).join("")}</div></div></div>`, [SORTS[v.sort], v.group === "none" ? "" : GROUPS[v.group]].filter(Boolean).join(" · "))}
      ${sec("filt", "Filtres", `
      ${v.rarx ? `<div class="hrow"><h4>Rareté</h4>${incx("rarx")}</div>` : ""}<div class="row rl${v.rarx ? " ex" : ""}" role="group" aria-label="Rareté">${[...RAR].reverse().map(r => rchip("rar", r, `<span title="${RN[r]}">${r}</span>`, v.rar.includes(r))).join("")}</div>
      <div class="tiers"><div role="group" aria-label="Palier de qualité"><i title="Qualité">${IC.q}</i>${[...RAR].reverse().map(r => rchip("qt", r, r, (v.qt || []).includes(r))).join("")}</div><div role="group" aria-label="Palier de popularité"><i title="Popularité">${IC.v}</i>${[...RAR].reverse().map(r => rchip("vt", r, r, (v.vt || []).includes(r))).join("")}</div></div>
      <div class="hrow"><h4><i>${IC.tag}</i>Étiquettes</h4>${incx("tagx")}</div><div class="row tags${v.tagx ? " ex" : ""}">${chip("notag", "1", "Sans étiquette", v.notag, "", "sans")}${tags.map(t => `<button class="chip tagc${v.tags.includes(t.id) ? " on" : ""}" style="${tcol(t.color)}" data-a="set" data-k="tags" data-v="${t.id}">${esc(t.name)} <small>${t.n}</small></button>`).join("")}</div>
      ${(UI.themes || []).length ? `<div class="hrow"><h4><i>${IC.book}</i>Thèmes</h4>${incx("thex")}</div><div class="row ths${v.thex ? " ex" : ""}">${chip("noth", "1", "Sans thème", v.noth, "", "sans")}${UI.themes.map(t => `<button class="chip tagc${(v.th || []).includes(t.id) ? " on" : ""}" style="${tcol(t.color)}" data-a="set" data-k="th" data-v="${t.id}">${t.emo ? esc(t.emo) + " " : ""}${esc(t.name)}</button>`).join("")}</div>` : ""}
      ${wishRow(v)}
      ${fcolsHTML(v)}`)}
      ${sec("aff", "Affichage", `
      <h4><i>${IC.dens(3)}</i>Densité</h4><div class="dens">${[1, 2, 3, 4].map(c => `<button class="${v.cols === c ? "on" : ""}" data-a="set" data-k="cols" data-v="${c}" aria-label="${c} par ligne" title="${c} par ligne">${IC.dens(c)}</button>`).join("")}</div>
      ${`<h4><i>${IC.pages}</i>Cartes par page</h4><div class="row">${[50, 100, 500, 1000, 2500].map(c => chip("per", c, nf(c), (v.per || 100) === c)).join("")}</div>`}`)}
      ${sec("perso", "Personnalisation de la vue", `
      ${persoHTML(v, vi)}`)}
      </div><div class="sfoot">${v.id !== "tous" ? `<button class="ic" data-a="renview" aria-label="Renommer la vue" title="Renommer">${IC.edit}</button><button class="ic" data-a="delview" aria-label="Supprimer la vue" title="Supprimer">${IC.trash}</button>` : ""}${v.id !== "tous" ? `<button class="ic vsv" data-a="vsave" ${dirty() ? "" : "disabled"} aria-label="Enregistrer sur ${esc(v.name)}" title="Enregistrer sur cette vue">${IC.disk}</button>` : WBACK ? "" : `<button class="ic vsv" data-a="vsave" ${dispDirty() ? "" : "disabled"} aria-label="Enregistrer l'affichage de Toutes" title="Enregistrer l'affichage (pas les filtres)">${IC.disk}</button>`}<button class="ic" data-a="saveview" aria-label="Nouvelle vue" title="Nouvelle vue">＋</button><span class="sp"></span><button class="ic" data-a="sheetx" aria-label="Fermer" title="Fermer">${IC.x}</button>
        ${dirty() ? `<p class="sm svn">${v.id !== "tous" ? `Non enregistré : <i>${IC.disk}</i> cette vue · ＋ nouvelle vue` : WBACK ? `Réglages temporaires : ＋ nouvelle vue pour les garder` : dispDirty() ? `Non enregistré : <i>${IC.disk}</i> affichage · ＋ nouvelle vue` : `Filtres temporaires : ＋ nouvelle vue pour les garder`}</p>` : ""}</div></div></div>`;
  }
  /* ordre des étiquettes dans la colonne de la fiche (réglage joueurs) */
  const TORDS = [["alpha", "Alphabétique"], ["mine", "Personnalisé"], ["recent", "Dernière utilisation"], ["count", "Nombre d'utilisations"]];
  const tordMode = () => TORDS.some(x => x[0] === UI.tagord) ? UI.tagord : "alpha";
  function tagOrder(arr, on) {
    const mode = tordMode(), first = UI.tagfirst !== false, mine = UI.tagmine || [], pos = id => { const k = mine.indexOf(id); return k < 0 ? 1e6 : k; };
    const cmp = mode === "alpha" ? (a, b) => a.name.localeCompare(b.name, "fr") : mode === "recent" ? (a, b) => (TUSE[b.id] || 0) - (TUSE[a.id] || 0) || b.n - a.n || a.name.localeCompare(b.name, "fr") : mode === "mine" ? (a, b) => pos(a.id) - pos(b.id) || b.n - a.n || a.name.localeCompare(b.name, "fr") : (a, b) => b.n - a.n || a.name.localeCompare(b.name, "fr");
    return arr.sort((a, b) => (first && on ? on.has(b.id) - on.has(a.id) : 0) || cmp(a, b));
  }
  function allTagsUse() { const use = new Map(); for (const x of all()) for (const t of x.tags || []) { const u = use.get(t.id) || Object.assign({ n: 0 }, t); u.n++; use.set(t.id, u); } for (const t of TAGS) if (!use.has(t.id)) use.set(t.id, Object.assign({ n: 0 }, t)); return [...use.values()]; }
  /* étiquettes automatiques des thèmes : posées à l'ouverture d'un paquet en passant à la carte suivante (UI.autoapply, sinon proposées), proposées dans la fiche ; un refus est mémorisé (THX) */
  let THX = load("thx", {});
  const autoOk = (e, tagId) => !THX[e.id + "|" + tagId] && !(e.tags || []).some(x => x.id === tagId);
  /* étiquettes auto candidates, dans l'ordre de priorité des thèmes (ordre de Réglages > Thèmes) */
  function autoCands(e) { const out = []; for (const t of themesOf(e.card)) if (t.auto && tagById(t.auto) && autoOk(e, t.auto) && !out.some(x => x.id === t.auto)) out.push(tagById(t.auto)); return out; }
  /* celles qui seront posées par « ✓ Auto » : toutes, la prioritaire, ou une seule choisie au cas par cas (la prioritaire pré-cochée) */
  const ASEL = {}; // au cas par cas : proposition choisie par carte (panneau de paquet et fiche)
  function autoTags(e) {
    const c = autoCands(e), m = UI.automode || "case"; if (m === "all" || c.length < 2) return c; if (m === "prio") return [c[0]];
    const s0 = ASEL[e.id]; return [c.find(t => t.id === s0) || c[0]];
  }
  function autoRefuse(e, tagId) { if (themesOf(e.card).some(t => t.auto === tagId)) { THX[e.id + "|" + tagId] = 1; store("thx", THX); } }
  const tcol = c => { const k = c || "#888888"; return `--c:${esc(k)}${/^#[0-9a-f]{6}$/i.test(k) && lum(k) < 0.32 ? ";--ct:var(--w-texte)" : ""}`; }; // couleur d'une étiquette ou d'un thème, et texte clair si elle est foncée
  function ficheTags(e, prop, round, alt, keep) { // keep : filtre
    const on = new Set((e.tags || []).map(t => t.id)), use = new Map();
    for (const x of all()) for (const t of x.tags || []) { const u = use.get(t.id) || Object.assign({ n: 0 }, t); u.n++; use.set(t.id, u); }
    for (const t of TAGS) if (!use.has(t.id)) use.set(t.id, Object.assign({ n: 0 }, t));
    const rs = new Set(rsvVu(e).map(t => t.id)); let list = tagOrder([...use.values()], rs.size ? new Set([...on, ...rs]) : on);
    const pr = new Set((prop || []).map(t => t.id)), al = new Set((alt || []).map(t => t.id));
    if (pr.size) list.sort((a, b) => pr.has(b.id) - pr.has(a.id)); // propositions automatiques en tête
    if (keep) list = list.filter(keep);
    return list.map(t => { const em = t.name.match(EMO), ini = round && !em ? (t.name.trim().match(/[\p{L}\p{N}]/u) || ["#"])[0].toUpperCase() : ""; return `<button class="ft${on.has(t.id) ? " on" : ""}${pr.has(t.id) ? " prop" : al.has(t.id) ? " prop alt" : ""}${rs.has(t.id) ? " res" : ""}${em || ini ? " emo" : ""}${ini ? " ini" : ""}" style="${tcol(t.color)}" data-a="ftag" data-id="${t.id}" data-name="${esc(t.name)}" title="${esc(t.name)}" aria-label="${esc(t.name)}" ${busy ? "disabled" : ""}>${em ? esc(em[0]) : ini ? esc(ini) : `<span>${esc(t.name)}</span>`}${rs.has(t.id) ? SABL : ""}</button>`; }).join("");
  }
  /* historique des prix : courbe en fond du bandeau d'infos (semaines sans vente = trou) */
  function sparkSVG(H) {
    const v = H.filter(x => x != null), lo = Math.min(...v), hi = Math.max(...v), n = H.length, X = i => n < 2 ? 50 : i / (n - 1) * 100, Y = x => hi === lo ? 16 : 28 - (x - lo) / (hi - lo) * 22;
    let line = "", area = "", seg = [];
    const flush = () => { if (!seg.length) return; line += "M" + seg.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L"); if (seg.length > 1) area += `M${seg[0][0].toFixed(1)} 32L` + seg.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L") + `L${seg[seg.length - 1][0].toFixed(1)} 32Z`; else line += "l0 0"; seg = []; };
    H.forEach((x, i) => { if (x == null) flush(); else seg.push([X(i), Y(x)]); }); flush();
    return `<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path class="sa" d="${area}"/><path class="sl" d="${line}"/></svg>`;
  }
  function trendOf(H) { const v = H.filter(x => x != null); if (v.length < 2) return ""; const a = v[v.length - 2], b = v[v.length - 1]; return b > a ? '<i class="tr up">↗</i>' : b < a ? '<i class="tr dn">↘</i>' : '<i class="tr">→</i>'; }
  const dshort = t => t ? new Date(t).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
  function viewOrder() { // ordre de la vue affichée : tri, filtres, recherche ; en vue regroupée, les cartes des groupes dépliés dans l'ordre des groupes
    const v = cur(), L = listFor(v); if (v.group === "none") return L;
    const out = [], once = new Set();
    for (const [, arr, k] of groupsFor(v, L)) if ((v.open || []).includes(k)) for (const e of arr) if (!once.has(e.id)) { once.add(e.id); out.push(e); }
    return out.some(e => e.id === ficheId) ? out : L; // carte ouverte hors des groupes dépliés : liste complète
  }
  const ficheList = () => PACK && PACK.ids.includes(ficheId) ? PACK.ids.map(id => DB[id]).filter(Boolean) : qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : viewOrder();
  /* ---------- réservations (0.56) ----------
     Étiquette choisie sur une carte qu'on n'a pas encore (ami, Marché, Collection Globale) : gardée ici, pour l'article, toutes raretés confondues, et posée sur la première obtenue.
     Paquet : posée en passant à la carte suivante (pkAuto). Enchère, échange : bandeau « Poser », un toucher = une seule requête pour toutes.
     Thème réservé : rien à poser, c'est un mot-clé « =Titre » du thème, qui ne vaut que pour cet article (kwRe).
     RSV = [{ t: titre, tags: [id], at, has: { id de ma carte : exemplaires au moment du choix } }] */
  let RSV = load("rsv", []); if (!Array.isArray(RSV)) RSV = [];
  const saveRSV = () => store("rsv", RSV), rsvK = c => normT(c.wikipedia_title || "").trim();
  const rsvOf = c => RSV.length ? RSV.find(r => normT(r.t).trim() === rsvK(c)) : null;
  const rsvTags = r => r ? r.tags.map(tagById).filter(Boolean) : [];
  const pasAMoi = e => !!e && !DB[e.id]; // carte d'un autre joueur
  const rsvPk = e => !!PKP && !PKP.fi && PKP.ids.includes(e.id); // carte du paquet en cours d'ouverture
  /* étiquettes à montrer « réservées » sur cette carte */
  const rsvVu = e => { const r = rsvOf(e.card); return !r ? [] : pasAMoi(e) || rsvPk(e) || rsvNeuve(r, e) ? rsvTags(r).filter(t => !(e.tags || []).some(x => x.id === t.id)) : []; };
  const rsvNeuve = (r, e) => (e.count || 1) > ((r.has || {})[e.id] || 0);
  function rsvPose(e, tag) { // choisir ou retirer
    let r = rsvOf(e.card); const on = !(r && r.tags.includes(tag.id));
    if (!r) { const has = {}, k = rsvK(e.card); for (const x of all()) if (rsvK(x.card) === k) has[x.id] = x.count || 1; RSV.push(r = { t: e.card.wikipedia_title, tags: [], at: Date.now(), has }); }
    r.tags = on ? [...r.tags, tag.id] : r.tags.filter(x => x !== tag.id); if (!r.tags.length) RSV = RSV.filter(x => x !== r); saveRSV();
    return on;
  }
  /* cartes attendues et arrivées : [réservation, ma carte, étiquettes à poser] ; hors du paquet en cours, qui s'en charge */
  function rsvDue() {
    if (!RSV.length || !dbReady) return []; const by = new Map(RSV.map(r => [normT(r.t).trim(), r])), out = new Map();
    for (const e of all()) { const r = by.get(rsvK(e.card)); if (!r || !rsvNeuve(r, e) || rsvPk(e) || PKP0 && !PKP0.fi && PKP0.ids.includes(e.id)) continue; const o = out.get(r); if (!o || String(e.obtained_at || "") > String(o.obtained_at || "")) out.set(r, e); }
    let fini = false; const L = []; for (const [r, e] of out) { const T = rsvTags(r).filter(t => !(e.tags || []).some(x => x.id === t.id)); if (T.length) L.push([r, e, T]); else if (r.tags.every(tagById)) { RSV = RSV.filter(x => x !== r); fini = true; } } // déjà posées à la main : plus rien à attendre
    if (fini) saveRSV(); return L;
  }
  let rsvT = null, RSVX = ""; // RSVX : arrivées déjà mises de côté avec ✕ (jusqu'au prochain chargement)
  const rsvSoon = () => { if (!RSV.length && !(root && root.querySelector(".rsvb.on"))) return; clearTimeout(rsvT); rsvT = setTimeout(rsvBande, 900); };
  function rsvBande() {
    const b = root && root.querySelector(".rsvb"); if (!b) return; const L = UI.off || PKP && !PKP.fi ? [] : rsvDue(), k = L.map(x => x[1].id).join(), on = !!L.length && k !== RSVX;
    b.classList.toggle("on", on); b.inert = !on; if (!on) return;
    b.innerHTML = `<div>${L.length === 1 ? `${mHTML(mCard(L[0][1]))} est arrivée` : `<b>${nf(L.length)}</b> cartes attendues sont arrivées`}<div class="rvt">${mHTML([...new Map(L.flatMap(x => x[2]).map(t => [t.id, t])).values()].slice(0, 4).map(mTag).join(" "))}</div></div><button class="btn" data-a="rsvgo" ${busy ? "disabled" : ""}>Poser</button><button class="ic" data-a="rsvx" data-k="${k}" aria-label="Plus tard">${IC.x}</button>`;
  }
  async function rsvEnvoie(L) { // une seule requête, même pour plusieurs cartes et étiquettes
    await rest("POST", "user_card_tags?on_conflict=user_card_id,tag_id", L.flatMap(([, e, T]) => T.map(t => ({ user_card_id: e.id, tag_id: t.id }))), "resolution=ignore-duplicates,return=minimal");
    for (const [r, e, T] of L) { const d = DB[e.id]; if (d) d.tags = [...(d.tags || []).filter(x => !T.some(t => t.id === x.id)), ...T.map(t => ({ id: t.id, name: t.name, color: t.color, user_id: t.user_id, created_at: t.created_at }))]; for (const t of T) TUSE[t.id] = Date.now(); RSV = RSV.filter(x => x !== r); }
    store("tuse", TUSE); saveRSV(); TAGN = null; saveCards();
  }
  const rsvEchange = (a, b) => { let n = 0; for (const r of RSV) if (r.tags.includes(a)) { r.tags = [...new Set(r.tags.map(x => x === a ? b : x).filter(Boolean))]; n++; } if (n) { RSV = RSV.filter(r => r.tags.length); saveRSV(); } }; // étiquette fusionnée ou supprimée
  const rsvHTML = () => !RSV.length ? "" : `<h5>Réservations · <b>${nf(RSV.length)}</b></h5><p class="sm">Posées sur la première carte obtenue, quelle que soit sa rareté.</p><div class="rsl">${[...RSV].sort((a, b) => b.at - a.at).map(r => `<div class="rsi"><span>${esc(r.t)}</span>${rsvTags(r).map(t => `<button class="ft emo res" style="${tcol(t.color)}" data-a="rsvdel" data-t="${esc(r.t)}" data-id="${t.id}" aria-label="Annuler ${esc(t.name)} pour ${esc(r.t)}">${rsvIc(t)}</button>`).join("")}<button class="ic dz" data-a="rsvdel" data-t="${esc(r.t)}" aria-label="Annuler la réservation de ${esc(r.t)}">${IC.x}</button></div>`).join("")}</div>`;
  const rsvIc = t => { const f = tagFace(t.name)[0]; return esc(f === "#" ? (t.name.trim().match(/[\p{L}\p{N}]/u) || ["#"])[0].toUpperCase() : f) + SABL; };
  const SABL = '<em aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12M8 3v3.5L12 11l4-4.5V3M8 21v-3.5L12 13l4 4.5V21"/></svg></em>';
  /* thème réservé pour cet article */
  const thRes = (t, c) => (t.kw || []).find(w => w[0] === "=" && normT(w.slice(1)).trim() === rsvK(c));
  const kwNom = w => w[0] === "=" ? "Carte : " + w.slice(1) : w;
  /* ---------- commerce déplié (0.55) : prix, graphique des 3 derniers mois, 5 dernières ventes, puis les infos en tuiles ----------
     Une demande au plus par toucher : déplier lit les dernières ventes de CETTE carte (…/sales, accord de Gabriel, 28/12) ; en passant à une autre carte, bloc resté ouvert, rien ne part sans toucher « Voir ». */
  function ventesLire(cid, r, force) {
    if (!cid || busy) return; const S = SALES[cid]; if (!force && S && S[r] && Date.now() - S._at < 6e5) return;
    if (Date.now() < pricePauseUntil) { if (force) toast(`⏸ WikiMasters demande de ralentir : réessaie dans ${Math.ceil((pricePauseUntil - Date.now()) / 1000)} s.`); return; }
    const w = 1500 - (Date.now() - lastPriceAt); lastPriceAt = Date.now() + Math.max(0, w); VLIT = cid + "|" + r;
    setTimeout(() => nativeFetch(`/api/marketplace/cards/${cid}/sales?rarity=${r}`, { credentials: "same-origin" }).then(async x => { if (x.status === 429) { const a = +(x.headers.get("retry-after") || 0); pricePauseUntil = Date.now() + (a > 0 && a < 3600 ? a : 60) * 1000; } if (!x.ok) throw new Error("Dernières ventes indisponibles (code " + x.status + ")"); absorbSales(cid, r, await x.json()); }).catch(e => toast("✕ " + e.message, 4000)).finally(() => { VLIT = null; render(); if (PKP && PKP.fi) ficheBarre(); }), Math.max(0, w));
  }
  let VLIT = null; // lecture en cours
  const quand = t => { if (!t) return "—"; const d = new Date(t), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }), j = x => new Date(x).toDateString(); return (j(t) === j(Date.now()) ? "aujourd'hui" : j(t) === j(Date.now() - 864e5) ? "hier" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })) + ", " + h; };
  function grafSVG(w) {
    const n = w.length, X0 = 34, X1 = 336, Y0 = 100, Y1 = 10, st = (X1 - X0) / n, x = i => X0 + st * (i + .5), top = Math.max(1, ...w.map(a => Math.max(a[0] || 0, a[3] || 0))), p = 10 ** Math.floor(Math.log10(top)), hi = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(v => v >= top) || top, y = v => Y0 - v / hi * (Y0 - Y1), vm = Math.max(1, ...w.map(a => a[1] || 0)), f = v => v.toFixed(1);
    const vol = w.map((a, i) => a[1] ? `<rect x="${f(x(i) - st * .36)}" y="${f(Y0 - a[1] / vm * 32)}" width="${f(st * .72)}" height="${f(a[1] / vm * 32)}" rx="2"/>` : "").join(""), mm = w.map((a, i) => a[2] != null && a[3] != null && a[3] > a[2] ? `<path d="M${f(x(i))} ${f(y(a[2]))}V${f(y(a[3]))}"/>` : "").join("");
    const P = w.map((a, i) => a[0] == null ? null : [x(i), y(a[0])]); let d = "", up = false; for (const q of P) { if (!q) continue; d += (up ? "L" : "M") + f(q[0]) + " " + f(q[1]); up = true; }
    const dt = t => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }), J = w.some(a => a[4]) ? [...new Set([0, Math.floor((n - 1) / 2), n - 1])] : [];
    return `<svg class="graf" viewBox="0 0 340 120" role="img" aria-label="Prix moyen par semaine, de ${nf(Math.min(...w.map(a => a[0]).filter(a => a != null)))} à ${nf(Math.max(...w.map(a => a[0] || 0)))} W"><g class="gl">${[0, .5, 1].map(k => `<path d="M${X0} ${f(y(hi * k))}H${X1}"/>`).join("")}</g><g class="gt">${[0, .5, 1].map(k => `<text x="${X0 - 6}" y="${f(y(hi * k) + 3.5)}" text-anchor="end">${nf(Math.round(hi * k))}</text>`).join("")}${J.map((i, k) => w[i][4] ? `<text x="${f(x(i))}" y="116" text-anchor="${k ? k === J.length - 1 ? "end" : "middle" : "start"}">${dt(w[i][4])}</text>` : "").join("")}</g><g class="gv">${vol}</g><g class="gm">${mm}</g><path class="ga" d="${d}"/><g class="gp">${P.map(q => q ? `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="2.6"/>` : "").join("")}</g></svg><div class="glg"><i class="a">Moyenne</i>${mm ? '<i class="m">Min – max</i>' : ""}<i class="v">Volume</i></div>`;
  }
  function comHTML(e, M, f) {
    const c = e.card, r = rarOf(e), h = histLu(c.id, r), P = (PRICES[c.id] || {})[r], S = salesOf(c.id, r), nv = h ? h.w.reduce((a, x) => a + (x[1] || 0), 0) : 0;
    const g = h ? grafSVG(h.w) : M.H ? grafSVG(M.H.slice(-13).map(a => [a, 0, null, null, 0])).replace(/<i class="v">.*?<\/i>/, "") + `<p class="sm">Touche ₩ pour les ventes et les dates.</p>` : `<p class="sm">${P ? "Touche ₩ pour voir l'évolution du prix." : ""}</p>`;
    const v = S && S.length ? S.map(x => `<li><span>${quand(x.at)}</span><b>${nf(x.p)} W</b></li>`).join("") : "", t = f.mkt.filter(b => !["avg", "pdate", "sales"].includes(b)).map(b => M.b[b].no ? "" : M.b[b].t.map(([l, x, cl, more, bc]) => `<div${cl ? ` class="${cl}"` : ""}><span>${{ min: "Plus bas", max: "Plus haut" }[b] || l}</span>${x == null ? "" : `<b${bc ? ` class="${bc}"` : ""}>${x}</b>`}${more || ""}</div>`).join("")).join("");
    return `<section class="fcom"><button class="fct" data-a="info" aria-expanded="true" aria-label="Replier le commerce"><span><small>Prix moyen</small>${M.b.avg.s[1]}</span><span class="r"><small>${nv ? `${nf(nv)} vente${nv > 1 ? "s" : ""}, 3 mois` : ""}</small><small>${M.b.pdate.s[1]} ▴</small></span></button>${g}
      <div class="fcv"><small>Dernières ventes</small>${v ? `<ul>${v}</ul>` : S ? `<p class="sm">Aucune vente récente.</p>` : VLIT === c.id + "|" + r ? `<p class="sm">Lecture…</p>` : `<button class="chip" data-a="ventes" data-id="${c.id}" data-r="${r}">Voir les 5 dernières</button>`}</div>${t ? `<div class="fmore">${t}</div>` : ""}</section>`;
  }
  /* ---------- panneau Design des cartes / mode développeur ---------- */
  /* chemins des réglages : Z.x taille affichée, T.x typo, F.x fond, R.x cadre (dans l'apparence de dRar, en brouillon) ; sinon réglage commun, enregistré tout de suite */
  const lkPart = (L, a) => a === "R" ? L.cadre : a === "F" ? L.fond : a === "T" ? L.typo : a === "Z" ? L[dSize] : null;
  let dFin = ""; // finition en cours de réglage ; vide = la rareté dRar
  const EL = () => mixLook(LK(dRar), dFin && FK(dFin)); // apparence complète affichée dans l'aperçu
  function getD(p) { const [a, b] = p.split("."), o = b && lkPart(EL(), a); if (o) return o[b]; if (b && D[a] && typeof D[a] === "object") return D[a][b]; return D[a]; }
  /* modifier l'apparence de la rareté affichée : toujours dans un brouillon ; revenu à l'identique, il disparaît */
  function edit(fn) {
    if (dFin) { // finition : on n'y garde que ce qui vient d'être changé, le reste continue de suivre la rareté
      const a = EL(), b = clone(a), f = finBy(dFin), F = clone(FDR[dFin] || f.look); fn(b);
      for (const z of ["big", "mini"]) for (const k of new Set([...Object.keys(a[z]), ...Object.keys(b[z])])) if (k !== "frame" && !same(a[z][k], b[z][k])) (F[z] = F[z] || {})[k] = b[z][k] === undefined ? false : b[z][k];
      for (const k of ["typo", "fond"]) if (!same(a[k], b[k])) F[k] = b[k];
      if (same(F, f.look)) delete FDR[dFin]; else { FDR[dFin] = F; DRN = true; }
      saveFDR(); applyDesignSoon(); edPatch(); return;
    }
    const L = DR[dRar] || clone(D.look[dRar]); fn(L);
    if (same(L, D.look[dRar])) delete DR[dRar]; else { DR[dRar] = L; DRN = true; }
    saveDR(); applyDesignSoon(); edPatch();
  }
  function dset(p, v, t) {
    if (t === "n") v = +v; else if (t === "b") v = v === true || v === "true";
    const [a, b] = p.split(".");
    if (b && "RFTZ".includes(a)) { edit(L => { lkPart(L, a)[b] = v; if (a === "T") L.typo.preset = ""; }); return; }
    if (b && D[a] && typeof D[a] === "object") D[a][b] = v; else D[a] = v;
    saveDesign(); applyDesignSoon();
  }
  /* un réglage de l'éditeur ne redessine que l'éditeur, sur place (0.58.2) : ni les étiquettes, ni les thèmes, ni le reste de la page */
  const EDL = new Set(["dimg", "dset", "dtab", "dpre", "dpref", "dsize", "drar", "dfin", "dbdg", "dtst", "dfav", "favk", "lksave", "lkreset"]);
  function edLeger(a) {
    if (!EDL.has(a) || !edOn) return false; const o = $R(".ced"); if (!o) return false; const t = document.createElement("div"); t.innerHTML = cardsHTML(); morph(o, t.firstElementChild); return true;
  }
  let DRN = false; // un brouillon a changé depuis l'ouverture de l'éditeur
  /* l'aperçu montre les brouillons tant que le Profil est ouvert ; ailleurs, les cartes gardent l'apparence enregistrée */
  function edSync() {
    const on = !!(UI.open && designOpen) || setOn(); if (on === edOn) { if (DRET && edOu() !== DOU) applyDesign(); return; }
    edOn = on; const n = RAR.filter(r => DR[r]).reverse().concat(D.fins.filter(f => FDR[f.id]).map(f => f.nom)); if (n.length || DRET) applyDesign();
    if (!on && DRN && n.length) toast(`Affichage des cartes : modifs pas enregistrées (${n.map(esc).join(", ")})`);
    DRN = false;
  }
  /* 💾 : appui long = l'onglet affiché, copié dans toutes les raretés (jamais toute l'apparence : les cadres resteraient les mêmes partout) */
  const TABN = { img: "Images", elem: "Éléments", txt: "Texte", cadre: "Cadre", fond: "Fond" }, FTAB = "fin"; // l'onglet Finition remplace Cadre quand on règle une finition
  const ZTAB = { img: ["img", "fit", "anc", "scrim"], txt: ["title", "desc", "nsz", "stat", "tag", "dlh"], elem: ["tags", "tstyle", "price", "rarb", "rbk", "bq", "qbk", "bv", "vbk", "sts"] };
  function copyTab(tab, from, to) {
    for (const z of ["big", "mini"]) for (const k of ZTAB[tab] || []) if (from[z][k] === undefined) delete to[z][k]; else to[z][k] = from[z][k];
    if (tab === "txt") { to.typo = clone(from.typo); to.fond.paper = from.fond.paper; to.fond.ink = from.fond.ink; }
    if (tab === "fond") to.fond = clone(from.fond); if (tab === "cadre") to.cadre = clone(from.cadre);
  }
  const drPrune = () => { for (const r of Object.keys(DR)) if (same(DR[r], D.look[r])) delete DR[r]; saveDR(); };
  function lkSave() { if (dFin) { if (!FDR[dFin]) return; finBy(dFin).look = FDR[dFin]; delete FDR[dFin]; saveDesign(); saveFDR(); applyDesign(); toast(`${dFin === SHY ? "Apparence" : "Finition"} ${mB(finBy(dFin).nom)} enregistrée`); return; } if (!DR[dRar]) return; D.look[dRar] = DR[dRar]; delete DR[dRar]; saveDesign(); saveDR(); applyDesign(); toast(`Apparence ${mB(RN[dRar])} enregistrée\n${nCart(all().filter(e => rarOf(e) === dRar).length)}`); }
  function lkSaveAll() {
    if (dFin || !TABN[dTab]) return;
    if (!confirm(`Appliquer l'onglet ${TABN[dTab]} de ${dRar} (grande carte et vignette) aux 6 raretés ?${dTab === "cadre" ? "\nToutes les raretés auront le même cadre." : ""}`)) return;
    const src = clone(LK(dRar)); for (const r of RAR) { copyTab(dTab, src, D.look[r]); if (DR[r]) copyTab(dTab, src, DR[r]); }
    drPrune(); saveDesign(); applyDesign(); toast(`${TABN[dTab]} : même réglage pour les 6 raretés`);
  }
  function lkReset() {
    if (dFin) {
      const f = finBy(dFin), o = FINS[dFin] && finDef(dFin).look;
      if (FDR[dFin]) { if (!confirm(`Annuler les modifs pas enregistrées de cette finition ?\n\n${f.nom}`)) return; delete FDR[dFin]; saveFDR(); applyDesign(); toast(`Modifs annulées : ${mB(f.nom)}`); return; }
      if (!o) { toast("Rien à annuler : cette finition est enregistrée telle quelle"); return; }
      if (same(f.look, o)) { toast(`${mB(f.nom)} a déjà son apparence d'origine`); return; }
      if (!confirm(`Remettre cette finition à son apparence d'origine ?\n\n${f.nom}${dFin === SHY ? "" : "\n\nSes liens et son nom ne changent pas."}`)) return; f.look = o; saveDesign(); applyDesign(); toast(`${mB(f.nom)} : apparence d'origine remise`); return;
    }
    if (DR[dRar]) { if (!confirm(`Annuler les modifs pas enregistrées de ${dRar} ?`)) return; delete DR[dRar]; saveDR(); applyDesign(); toast(`Modifs annulées : ${mB(RN[dRar])}`); return; }
    if (same(D.look[dRar], defLook(dRar))) { toast(`${dRar} a déjà l'apparence WikiUI d'origine`); return; }
    if (!confirm(`Remettre ${dRar} à l'apparence WikiUI d'origine ?`)) return; D.look[dRar] = defLook(dRar); saveDesign(); applyDesign(); toast(`${mB(RN[dRar])} : apparence d'origine remise`);
  }
  function lkResetAll() {
    if (dFin) return;
    if (!confirm("Remettre les 6 raretés à l'apparence WikiUI d'origine ? Tes réglages d'affichage des cartes seront effacés.")) return;
    for (const r of RAR) D.look[r] = defLook(r); D.pre = {}; DR = {}; saveDR(); saveDesign(); applyDesign(); toast("Apparence WikiUI d'origine pour les 6 raretés");
  }
  /* nouvelle finition : copie complète de ce qui est affiché (tous les onglets sauf le cadre), à renommer et à lier dans l'onglet Finition */
  function finNew() {
    const L = clone(EL()), look = { fond: L.fond, typo: L.typo };
    const def = { img: "auto", fit: "auto", anc: "center", scrim: "1", tstyle: "line", rbk: false, qbk: false, vbk: false, sts: "all" };
    for (const s of ["big", "mini"]) { const z = look[s] = {}, on = s === "mini" ? D.badges.mini : D.badges.big; for (const k of Object.values(ZTAB).flat()) { const v = L[s][k] !== undefined ? L[s][k] : k === "bq" || k === "bv" ? bmode(L[s], k, on) : def[k]; if (v !== undefined) z[k] = v; } }
    let n = 1; const nom = () => "Ma finition" + (n > 1 ? " " + n : ""); while (D.fins.some(f => f.nom === nom())) n++;
    const f = { id: "x" + Date.now().toString(36), nom: nom(), look: finLook(look), tags: [], themes: [] };
    D.fins.push(f); saveDesign(); dFin = f.id; dTab = FTAB; applyDesign(); toast(`Finition créée : ${mB(f.nom)}\ndonne-lui un nom`);
  }
  function finDel(id) {
    const f = finBy(id); if (!f || FINS[id]) return; const L = Object.keys(CS).filter(c => CS[c].fin === id);
    if (!confirm(`Supprimer cette finition ?\n\n${f.nom}${L.length ? `\n\n${nCart(L.length)} l'ont choisie : elles reprennent l'apparence par défaut.` : ""}`)) return;
    for (const c of L) { delete CS[c].fin; if (!Object.keys(CS[c]).length) delete CS[c]; } saveCS();
    D.fins = D.fins.filter(x => x !== f); delete FDR[id]; saveFDR(); saveDesign(); dFin = ""; if (dTab === FTAB) dTab = "img"; applyDesign(); toast(`Finition ${mB(f.nom)} supprimée`);
  }
  /* pastille d'une finition, à ses couleurs */
  const finSw = F => { const t = F.fond.tex === "rarete" ? "" : texLayer(F.fond); return `background:${t ? t + "," : ""}${F.fond.alpha < 0.5 ? (lum(F.fond.ink) > 0.5 ? "#4B5563" : "#DCE3EA") : F.fond.alpha < 0.9 ? "linear-gradient(120deg,#FFC9E6,#CDE6FF,#D8FFD0,#FFF0C2)" : F.fond.paper};color:${F.fond.ink}`; };
  const finIni = n => { const m = n.match(EMO); return m ? m[0] : [...n.replace(/^ma finition\s*/i, "M").replace(/[^\p{L}\p{N}]/gu, "")].slice(0, 2).join("") || "?"; };
  /* police perso : toutes les apparences qui l'utilisent suivent son réglage (ou reviennent à « Actuel » si elle est supprimée) */
  function fontLooks(to) { for (const L of [...Object.values(D.look), ...Object.values(DR), ...D.fins.map(f => f.look), ...Object.values(FDR)]) if (L.typo && L.typo.preset === "Ma police") L.typo = Object.assign({ preset: to }, TPRE[to]); saveDesign(); saveDR(); saveFDR(); applyDesign(); }
  let dRaf = 0;
  const applyDesignSoon = () => { if (dRaf) return; dRaf = requestAnimationFrame(() => { dRaf = 0; applyDesign(); }); };
  const dfmt = (v, st, p) => p === "Z.desc" && +v >= TXTMAX ? "Tout" : (+v).toFixed(st < 0.1 ? 2 : st < 1 ? 1 : 0);
  const drng = (p, l, min, max, st, u) => `<label class="rng"><span>${l}</span><input type="range" min="${min}" max="${max}" step="${st}" value="${getD(p)}" data-dp="${p}" data-t="n"><b>${dfmt(getD(p), st, p)}${u || ""}</b></label>`;
  const dchip = (p, v, l, t, on) => `<button class="chip${(on != null ? on : String(getD(p)) === String(v)) ? " on" : ""}" data-a="dset" data-p="${p}" data-v="${v}" data-t="${t || ""}">${l}</button>`;
  const QUICK = ["#FFFFFF", "#FBFAF7", "#F2EDE2", "#E9C46A", "#D98C5C", "#B8BEC6", "#7CC8FF", "#8CF0B4", "#FF7EB6", "#1D2B4A", "#14121C", "#000000"];
  const dcol = (p, l) => `<div class="col"><input type="color" value="${getD(p)}" data-dp="${p}" aria-label="${l}"><span>${l}</span><input class="hex" value="${getD(p)}" data-hex="${p}" maxlength="7" autocapitalize="off" spellcheck="false" aria-label="${l} en hexadécimal"><div class="qk">${QUICK.map(c => `<button style="background:${c}" data-a="dset" data-p="${p}" data-v="${c}" aria-label="${c}"></button>`).join("")}</div></div>`;
  const dsel = (p, opts, l, t) => `<select class="dsel" data-dp="${p}" data-t="${t || ""}" aria-label="${l}">${opts.map(([v, x]) => `<option value="${esc(v)}" ${String(getD(p)) === String(v) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
  let SFAV = true; // aperçu avec ou sans favori (non enregistré)
  let SAMPLE = "real"; // carte d'exemple de l'aperçu (Développeur > Outils)
  const SAMPLES = [["real", "Vraie carte"], ["long", "Textes longs"], ["max", "Stats et prix max"], ["noimg", "Sans image"], ["short", "Minimale"]];
  /* fiche : Format, Cadrage et Zoom en boutons icônes (liste native au toucher) */
  const SVGI = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const FMI = { auto: SVGI('<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="7.5" y="5.5" width="9" height="8" rx="1" fill="currentColor" stroke="none"/><path d="M8 16.5h8M8 18.5h5"/>'), half: SVGI('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 12h14V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z" fill="currentColor" stroke="none"/><path d="M8 15.5h8M8 18h5"/>'), full: SVGI('<rect x="5" y="3" width="14" height="18" rx="2" fill="currentColor"/><path d="M8 16.5h8M8 18.5h5" stroke="#111316"/>') };
  const FTI = { auto: SVGI('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8.5 15.5l3.5-8 3.5 8M9.8 12.8h4.4"/>'), cover: SVGI('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6" /><circle cx="16" cy="9" r="1.5" fill="currentColor"/>'), contain: SVGI('<rect x="3" y="5" width="18" height="14" rx="2" stroke-dasharray="2 2.2"/><rect x="7" y="7.5" width="10" height="9" rx="1"/><path d="M7 14l3-3 2.5 2.5L17 9"/>') };
  const ANI = { top: "↑", center: "", bottom: "↓" };
  const ZMI = SVGI('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 8v5M8 10.5h5"/>');
  function ficheImgCtl(e, cs) {
    const z = LKE(e).big, fm = ["auto", "half", "full"].includes(cs.img) ? cs.img : ["auto", "half", "full"].includes(z.img) ? z.img : "auto", fit = cs.fit || z.fit || "auto", anc = fit === "auto" ? "center" : cs.anc || z.anc || "center", zm = cs.zoom || 1;
    const sel = (c, lbl, opts, cur) => `<select class="fsel" data-c="${c}" aria-label="${lbl}">${opts.map(([k, l]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
    return `<label class="fic${cs.img ? " own" : ""}" title="Format de l'image">${FMI[fm]}${sel("cimg", "Format de l'image de cette carte", [["", "Format : réglage général"], ["auto", "Remplit"], ["half", "Demi-carte"], ["full", "Full art"]], cs.img || "")}</label>`
      + `<label class="fic${cs.fit ? " own" : ""}" title="Cadrage de l'image">${FTI[fit] || FTI.cover}${ANI[anc] ? `<b>${ANI[anc]}</b>` : ""}${sel("cfit", "Cadrage de l'image de cette carte", [["", "Cadrage : réglage général"], ["auto|center", "Auto"], ["cover|center", "Remplit"], ["cover|top", "Remplit ↑"], ["cover|bottom", "Remplit ↓"], ["contain|center", "S'adapte"], ["contain|top", "S'adapte ↑"], ["contain|bottom", "S'adapte ↓"]], cs.fit ? cs.fit + "|" + (cs.anc || "center") : "")}</label>`
      + `<label class="fic${cs.zoom ? " own" : ""}" title="Zoom de l'image">${ZMI}${zm !== 1 ? `<b>${Math.round(zm * 100)}</b>` : ""}${sel("czoom", "Zoom de l'image de cette carte", [["", "Zoom : 100 %"], ["0.7", "70 %"], ["0.8", "80 %"], ["0.9", "90 %"], ["1.1", "110 %"], ["1.2", "120 %"], ["1.3", "130 %"], ["1.4", "140 %"], ["1.5", "150 %"]], cs.zoom ? String(cs.zoom) : "")}</label>`;
  }
  function sampleFor(r) {
    const b = sampleBase(r); if (SAMPLE === "real") return b;
    const tg = [{ id: "s1", name: "Exemple", color: "#38bdf8" }, { id: "s2", name: "Très longue étiquette 🎉", color: "#f472b6" }, { id: "s3", name: "Art", color: "#a3e635" }, { id: "s4", name: "Histoire", color: "#fb923c" }, { id: "s5", name: "Sciences 🔬", color: "#c084fc" }];
    const c = Object.assign({}, b.card, { id: "sample-" + SAMPLE });
    if (SAMPLE === "long") Object.assign(c, { wikipedia_title: "Liste des monuments historiques de la commune de Saint-Rémy-de-Provence (Bouches-du-Rhône)", category: "article de liste de Wikimédia consacré à un ensemble très étendu de bâtiments, d'objets et de lieux protégés au titre des monuments historiques" });
    if (SAMPLE === "max") Object.assign(c, { atk: 10000, def: 10000, q_score: 100, pageviews: 999999 });
    if (SAMPLE === "noimg") c.image_url = null;
    if (SAMPLE === "short") Object.assign(c, { wikipedia_title: "Ré", category: "" });
    return Object.assign({}, b, { id: "sample-" + SAMPLE, card: c, starred: SAMPLE !== "short", count: SAMPLE === "max" ? 3 : 1, tags: SAMPLE === "short" ? [] : SAMPLE === "long" ? tg : tg.slice(0, 2), _price: SAMPLE === "max" ? 12918 : SAMPLE === "short" ? 0 : 509 });
  }
  /* carte tirée au hasard dans la collection, une par rareté, gardée tant que le Profil reste ouvert ; de préférence avec image et prix connu */
  let SMP = {};
  function sampleBase(r) {
    const s = SMP[r] && DB[SMP[r]]; if (s && rarOf(s) === r) return s;
    const L = all().filter(e => rarOf(e) === r), I = L.filter(hasImg), P = I.filter(priceOf), G = P.length ? P : I.length ? I : L, x = G[Math.floor(Math.random() * G.length)];
    if (x) SMP[r] = x.id;
    return x || { id: "demo", count: 1, starred: true, tags: [{ id: "x", name: "Exemple", color: "#38bdf8" }], card: { id: "demo", atk: 8421, def: 6120, rarity: r, q_score: 64, pageviews: 12000, category: "exemple de catégorie", image_url: null, wikipedia_title: "Carte d'exemple" } };
  }
  function badgeDevHTML() {
    const cs = all().map(e => e.card), out = [];
    for (const [k, l, f, u] of [["q", "Qualité", c => c.q_score, ""], ["v", "Popularité (vues/mois)", c => c.pageviews, ""]]) {
      const xs = cs.map(f).filter(x => x != null).sort((a, b) => a - b), pc = q => xs.length ? xs[Math.min(xs.length - 1, Math.floor(xs.length * q))] : null;
      const cnt = {}; xs.forEach(x => { const t = tierOf(k, x); cnt[t] = (cnt[t] || 0) + 1; });
      out.push(`<div class="grp"><span>Badges · ${l}</span>
        <div class="bdist">${RAR.map((r, i) => `<div><i class="bdg bt-${r}">${IC[k]}<b>${r}</b></i><input type="number" inputmode="numeric" ${i ? `value="${D.badges[k][i - 1]}" data-bth="${k}.${i - 1}"` : 'value="0" disabled'} aria-label="Seuil ${RN[r]}"><small>${cnt[r] || 0} carte${(cnt[r] || 0) > 1 ? "s" : ""}${xs.length ? " · " + Math.round((cnt[r] || 0) / xs.length * 100) + " %" : ""}</small></div>`).join("")}</div>
        <p class="sm">Seuil = valeur minimale du palier. Ta collection (${xs.length} cartes) : médiane ${nf(pc(.5))} · 25 % sous ${nf(pc(.25))} · 75 % sous ${nf(pc(.75))} · 90 % sous ${nf(pc(.9))} · 97 % sous ${nf(pc(.97))} · max ${nf(xs[xs.length - 1])}.</p></div>`);
    }
    return out.join("") + `<div class="row"><button class="btn ghost" data-a="bdreset">Seuils d'origine</button></div>`;
  }
  /* panneau joueurs : réglages simples, le reste du design est fixé côté développeur */
  /* ---------- fiche d'une carte : barres et blocs personnalisables sur place ----------
     Un agencement (UI.fl) = { order : ordre des 4 barres, hide : masquées, col : en colonne à côté de la carte, n : rangées d'étiquettes,
     acts : boutons de la barre d'action, mkt : blocs du commerce }. Listes dans l'ordre de lecture : la main gauche les retourne à l'affichage.
     Ajouter un bouton ou un bloc = l'ajouter dans FLB, puis dans ficheActs ou ficheMkt. */
  const FLK = { tags: "Étiquettes", acts: "Barre d'action", style: "Personnalisation", mkt: "Commerce" };
  const FLB = {
    acts: { art: "Article Wikipédia", rcy: "Recycler", price: "Prix ₩", star: "Favori", tags: "Étiquettes", themes: "Thèmes", sell: "Mettre aux enchères", mk: "Marché", wish: "Liste de souhaits" },
    mkt: { pdate: "Date du prix", avg: "Valeur moyenne", got: "Date d'obtention", copies: "Exemplaires", min: "Prix min", q: "Qualité", id: "Identifiant", max: "Prix max", views: "Vues/mois", others: "Prix des autres raretés", buy: "Achat", sales: "Dernières ventes" }
  };
  const FL0 = { order: ["tags", "acts", "style", "mkt"], hide: [], col: ["tags"], n: 1, acts: ["art", "rcy", "price", "star", "tags"], mkt: Object.keys(FLB.mkt) };
  let FED = null; // édition en cours : null (non), sinon { sel : "barre|bloc" choisi, add : barre dont on choisit un bloc à ajouter }
  /* colonnes : 2 au plus (sinon la carte devient minuscule), les dernières choisies ; le commerce, plus large, reste seul */
  const flCols = c => c[c.length - 1] === "mkt" ? ["mkt"] : c.filter(k => k !== "mkt").slice(-2);
  function flOld() { // réglages d'avant la 0.35 (Réglages > Interface > Fiche carte), convertis sans changement à l'écran
    const f = clone(FL0);
    if (UI.fbo) f.order = UI.fbo; if (UI.fbh) f.hide = UI.fbh; if (UI.ftn === 2) f.n = 2;
    f.col = (UI.fbv || (UI.ftpos === "row" ? [] : ["tags"])).filter(k => k !== "mkt");
    if (UI.fbtn === "themes") f.acts[4] = "themes";
    return f;
  }
  function fl() { // agencement vérifié (copie) : clés inconnues ignorées, garde-fous appliqués
    const s = UI.fl || flOld(), uniq = agListe;
    const f = { order: uniq(s.order, FLK), hide: uniq(s.hide, FLK).filter(k => k !== "acts"), col: flCols(uniq(s.col, FLK)), n: s.n === 2 ? 2 : 1, acts: uniq(s.acts, FLB.acts), mkt: uniq(s.mkt, FLB.mkt) };
    for (const k of FL0.order) if (!f.order.includes(k)) f.order.push(k);
    for (const k of ["acts", "mkt"]) if (!f[k].length) f[k] = [...FL0[k]];
    if (!enSite()) f.acts = f.acts.filter(b => !FSO.includes(b)); if (!f.acts.length) f.acts = [...FL0.acts];
    if (enSite()) { const L = agListe(UI.fsa || f.acts.map(b => b === "star" ? "sell" : b), FLB.acts); if (L.length) f.acts = L;
      if (autrui()) { const ok = b => FEA.includes(b), X = agListe(UI.fsx, FLB.acts).filter(ok); if (X.length) f.acts = X; else { const A = f.acts.map(b => ({ rcy: "wish", sell: "mk" })[b] || b); f.acts = A.filter((b, i) => A.indexOf(b) === i && ok(b) && !(b !== f.acts[i] && f.acts.includes(b))); if (!f.acts.length) f.acts = ["art", "mk", "wish"]; } } }
    return f;
  }
  /* fiche du site : sa propre barre d'action (UI.fsa), tout le reste est commun avec la fiche de WikiUI. Au départ, les enchères y prennent la place de l'étoile, qui se touche déjà sur la carte */
  const enSite = () => !!(PKP && PKP.fi && !UI.open);
  /* carte qui n'est pas à soi (enchère, carte d'un ami, 0.55) : sa propre barre d'action (UI.fsx, 0.56 : ce qui est réglé est ce qui s'affiche). Au départ, celle de ses cartes, où Recycler et Mettre aux enchères laissent leur place à Souhaits et Marché */
  const FEA = ["art", "mk", "wish", "price", "themes", "tags"], FSO = ["mk", "wish"]; // FSO : vrais boutons du site, donc absents de la fiche de WikiUI
  const autrui = () => enSite() && (!!PKP.ent || !!ENCH && !WCSF), feDispo = b => autrui() ? FEA.includes(b) : enSite() || !FSO.includes(b);
  /* bouton gardé dans l'agencement mais sans effet sur la carte affichée : grisé pendant le réglage, absent ensuite */
  const feNa = (b, e) => !autrui() ? "" : b === "price" && !e.card.id ? "WikiMasters ne donne pas l'identifiant de cette carte" : b === "art" && !e.card.wikipedia_url ? "pas de lien vers l'article" : FSO.includes(b) && !(WCSF || document).querySelector(`[data-wcs-f~="${b}"]`) ? "le site ne propose pas ce bouton ici" : "";
  const flSave = f => { if (enSite()) { UI[autrui() ? "fsx" : "fsa"] = f.acts; const o = UI.fl || flOld(); f.acts = o.acts || [...FL0.acts]; } UI.fl = f; saveUI(); };
  const flBtn = () => fl().acts.find(k => k === "tags" || k === "themes") || "tags"; // panneau de paquet : bouton proposé au départ
  const feGroup = (f, k) => f.order.filter(x => !f.hide.includes(x) && f.col.includes(x) === f.col.includes(k)); // barres voisines : même orientation
  const feCanDel = (f, k, b) => f[k].length > 1 && !(k === "acts" && b === "tags" && f.hide.includes("tags"));

  /* boutons de la barre d'action */
  function ficheActs(e, o) {
    const c = e.card;
    return {
      art: `<a class="ib art" href="${esc(c.wikipedia_url)}" target="_blank" rel="noopener" title="Lire l'article sur Wikipédia" aria-label="Article Wikipédia">${IC.globe}</a>`,
      rcy: `<button class="ib rcy" data-a="recycle1" ${e.starred ? "disabled" : ""} title="${e.starred ? "Carte en favori (verrouillée) : retire le favori pour la recycler" : "Recycler cette carte"}" aria-label="Recycler">${IC.recy}</button>`,
      price: o.pm ? (o.last ? `<button class="ib pnext" data-a="packquit">Terminer</button>` : `<button class="ib pnext" data-a="nav" data-d="1">Carte suivante ›</button>`) : `<button class="ib pw${qMode ? " pulse" : ""}" data-a="price" data-long="sellsite" data-id="${c.id}" title="Actualiser le prix moyen" aria-label="Actualiser le prix">₩</button>`,
      star: `<button class="ib star${e.starred ? " on" : ""}" data-a="star" title="${e.starred ? "Retirer des favoris (déverrouille la carte)" : "Ajouter aux favoris (verrouille la carte)"}" aria-label="Favori" aria-pressed="${!!e.starred}">${e.starred ? IC.star : IC.staro}</button>`,
      tags: `<button class="ib tgb" data-a="tagsheet" title="Chercher ou créer une étiquette" aria-label="Étiquettes">${IC.tag}</button>`,
      themes: `<button class="ib tgb thb" data-a="thsheet" title="Ranger la carte dans un thème" aria-label="Thèmes">${IC.book}</button>`,
      sell: `<button class="ib sell" data-a="sellsite" title="Mettre aux enchères sur WikiMasters" aria-label="Mettre aux enchères">${IC.gavel}</button>`,
      mk: `<button class="ib mkb" data-a="siteno" data-v="mk" title="Ventes et prix sur WikiMasters" aria-label="Marché">${IC.chart}</button>`,
      wish: `<button class="ib wsb" data-a="siteno" data-v="wish" title="Liste de souhaits" aria-label="Liste de souhaits">${IC.bell}</button>`
    };
  }
  /* blocs du commerce : s = dans le gros bouton [petit titre, valeur] ; t = en tuile(s) [titre, valeur, classe, à la suite, classe de la valeur, titre court pour la colonne] ; no = rien à montrer pour cette carte */
  function ficheMkt(e, o) {
    const c = e.card, p = PRICES[c.id] || {}, r = rarOf(e), P = p[r], pAt = P ? P.at : p._checked, qt = tierOf("q", c.q_score), vt = tierOf("v", c.pageviews);
    const H = P && P.hist && P.avg >= HISTMIN && P.hist.some(x => x != null) ? P.hist : null, HV = H ? H.filter(x => x != null) : [];
    const og = originOf(e), SL = salesOf(c.id, r), k = dkey(e), cp = all().filter(x => dkey(x) === k), tot = cp.reduce((n, x) => n + (x.count || 1), 0), twin = cp.find(x => x.id !== e.id);
    const oth = Object.entries(p).filter(([x]) => RAR.includes(x) && x !== r).sort((a, b) => RAR.indexOf(b[0]) - RAR.indexOf(a[0]));
    const bdg = (t, ic) => t ? ` <i class="bdg bt-${t}">${ic}<b>${t}</b></i>` : "", W = x => nf(x) + " W";
    const date = pAt ? dshort(pAt) : "jamais", got = og ? esc(og.l) : "Obtenue", gdt = dshort(e.obtained_at), HX = histLu(c.id, r), xl = HX ? HX.w.map(x => x[2]).filter(x => x != null) : [], xh = HX ? HX.w.map(x => x[3]).filter(x => x != null) : [], lo = xl.length ? W(Math.min(...xl)) : H ? W(Math.min(...HV)) : "—", hi = xh.length ? W(Math.max(...xh)) : H ? W(Math.max(...HV)) : "—"; // vraies ventes extrêmes si le site les donne, sinon celles des moyennes
    const q = (c.q_score == null ? "—" : Math.round(c.q_score)) + bdg(qt, IC.q), vw = nf(c.pageviews) + bdg(vt, IC.v), uid = esc(String(e.id).slice(0, 8)), tr = H ? trendOf(H) : "";
    const buy = og && og.p != null ? W(og.p) + (P ? ` <small class="${P.avg >= og.p ? "up" : "dn"}">${P.avg >= og.p ? "+" : "−"}${nf(Math.abs(P.avg - og.p))}</small>` : "") : null;
    return { H, b: {
      pdate: { s: ["Prix", date], t: [["Date du prix", date]] },
      avg: { s: ["prix moyen " + RN[r].toLowerCase(), `<b>${P ? W(P.avg) : p._checked ? "Aucune vente" : o.pm ? "—" : "— touche ₩"}${tr}</b>`], t: [["Prix moyen", (P ? W(P.avg) : p._checked ? "Aucune vente" : "—") + tr, "avt"]] },
      got: { s: [got, gdt], t: [[got, gdt]] },
      copies: { s: ["Exemplaires", String(tot)], t: [["Exemplaires", tot + (twin ? `<button class="lnk" data-a="fiche" data-id="${twin.id}" aria-label="Voir l'autre exemplaire">voir ›</button>` : "")]] },
      min: { s: ["Min", lo], t: [["Min" + (H ? " · " + HV.length + " sem." : ""), lo, "pmx", "<em>−</em>"]] },
      q: { s: ["Qualité", q], t: [["Qualité", q]] },
      id: { s: ["Identifiant", uid], t: [["Identifiant", uid, "", "", "uid"]] },
      max: { s: ["Max", hi], t: [["Max", hi, "pmx", "<em>+</em>"]] },
      views: { s: ["Vues/mois", vw], t: [["Vues/mois", vw]] },
      others: { s: oth.length ? ["Prix " + oth[0][0], W(oth[0][1].avg)] : ["Autres raretés", "—"], t: oth.map(([x, y]) => ["Prix " + RN[x].toLowerCase(), W(y.avg), "", "", "", "Prix " + x]), no: !oth.length },
      buy: { s: ["Achat", buy || "—"], t: [["Achat", buy || "—"]], no: !buy },
      sales: { s: ["Dernière vente", SL && SL.length ? W(SL[0].p) : "—"], t: [["Dernières ventes", SL && SL.length ? null : "—", "fsl", SL && SL.length ? `<div class="fsales">${salesHTML(SL)}</div>` : "", "", "Ventes"]], no: !(SL && SL.length) }
    } };
  }
  /* pastilles d'une barre en édition : ＋, déplacer, orientation, rangées, masquer */
  function fePst(f, k) {
    const c = f.col.includes(k), g = feGroup(f, k), i = g.indexOf(k), lf = lefty(), nm = FLK[k].toLowerCase();
    const b = (a, ic, l, x) => `<button class="pst" data-a="${a}" data-k="${k}" ${x || ""} aria-label="${l} (${nm})" title="${l}">${ic}</button>`, mv = (d, ic, l) => b("febar", ic, l, `data-d="${d}" ${g[i + d] ? "" : "disabled"}`);
    return `<div class="psts">${FLB[k] ? b("feadd", "＋", "Ajouter un élément", Object.keys(FLB[k]).some(x => !f[k].includes(x) && (k !== "acts" || feDispo(x))) ? "" : "disabled") : ""}${c ? (g.length > 1 ? mv(lf ? 1 : -1, "←", "Vers la gauche") + mv(lf ? -1 : 1, "→", "Vers la droite") : "") : mv(-1, "↑", "Monter") + mv(1, "↓", "Descendre")}${b("fecol", c ? FEI.col : FEI.row, c ? "En colonne : passer sous la carte" : "Sous la carte : passer en colonne")}${k === "tags" ? b("ferows", f.n + "×", f.n > 1 ? "2 rangées : passer à 1" : "1 rangée : passer à 2") : ""}${k === "acts" ? "" : b("fehide", EYEOFF, "Masquer")}</div>`;
  }
  /* pastilles du bloc choisi : avant, après, retirer (stack : blocs empilés) */
  function feBlk(f, k, b, stack) {
    const L = f[k], i = L.indexOf(b), lf = lefty() && !stack, m = (d, cl, ic, l) => L[i + d] ? `<button class="pst ${cl}" data-a="femv" data-d="${d}" aria-label="${l}">${ic}</button>` : "";
    return m(lf ? 1 : -1, stack ? "pu" : "pl", stack ? "↑" : "‹", stack ? "Monter" : "Vers la gauche") + m(lf ? -1 : 1, stack ? "pd" : "pr", stack ? "↓" : "›", stack ? "Descendre" : "Vers la droite") + (feCanDel(f, k, b) ? `<button class="pst px${stack ? " pc" : ""}" data-a="fedel" aria-label="Retirer">✕</button>` : "");
  }
  /* communs à la fiche et au panneau de paquet : fenêtre « Ajouter » et boutons ronds crayon, terminer, agencement d'origine (w : préfixe des actions) */
  const feAddHTML = () => { const k = FED.add, f = fl(); return addSheet(FLK[k], Object.entries(FLB[k]).filter(([b]) => !f[k].includes(b) && (k !== "acts" || feDispo(b))), "feput", "feaddx"); };
  /* les barres d'une carte, dans l'agencement du joueur : fiche de WikiUI et fiche du site (13-site.js) */
  function ficheBars(e, { pm, last }) {
    const c = e.card, r = rarOf(e), cs = CS[c.id] || {}, fin = finOf(e), auto = finAuto(e), f = fl(), ed = !!FED;
    // en édition, chaque bloc devient une case à toucher ; son contenu est inactif (pas de recyclage par erreur)
    const at = (k, b, cl) => { const on = FED.sel === k + "|" + b; return `class="${cl ? cl + " " : ""}eb${on ? " sel" : ""}" data-a="fesel" data-k="${k}" data-b="${b}" role="button" aria-pressed="${on}" aria-label="${FLB[k][b]}"`; };
    const pst = (k, b, stack) => ed && FED.sel === k + "|" + b ? feBlk(f, k, b, stack) : "";
    const prop = autoTags(e), alt = (UI.automode || "case") === "case" ? autoCands(e).filter(t => !prop.includes(t)) : []; // étiquettes auto proposées, comme au panneau de paquet
    const okb = prop.length ? `<button class="pkok fok" data-a="fautook" aria-label="Valider les étiquettes automatiques">Auto</button>` : "";
    const acts = v => { const A = ficheActs(e, { pm, last }), l = qMode && !f.acts.includes("price") ? f.acts.concat("price") : f.acts; // ₩ toujours là en file de prix
      return `<div class="facts ${v ? "fv" : "fb"}">${l.map(b => ed && f.acts.includes(b) ? `<div ${at("acts", b, feNa(b, e) ? "na" : "")}><div class="ebi" inert>${A[b]}</div>${pst("acts", b, v)}</div>` : A[b]).join("")}</div>`; };
    const tags = v => v ? `<div class="fcol${f.n > 1 ? " c2" : ""}">${okb}<div class="ftags">${ficheTags(e, prop, f.n > 1, alt)}</div></div>` : `<div class="ftags trow fb" style="--tn:${f.n}">${okb}${ficheTags(e, prop, false, alt)}</div>`;
    const style = v => `<section class="fstyle${v ? " fv" : ""}">
        ${hasImg(e) ? ficheImgCtl(e, cs) : ""}
        <div class="strip">${[e.is_shiny ? [SHY, "Shiny"] : ["", "Par défaut"]].concat(finsV().map(f => [f.id, f.nom])).map(([v, l]) => { const pre = v && v !== SHY && FINS[v] && same(finBy(v).look.fond, FOND_PRE[v]), au = v && v === auto; return `<button class="chip fp${pre ? " fp-" + v : ""}${fin === v ? " on" : ""}" ${v && !pre ? `style="${esc(finSw(finBy(v).look))}"` : ""} data-a="csfin" data-v="${v}"${au ? ` title="Appliquée d'office (${v === SHY ? "carte shiny" : "étiquette ou thème"})"` : ""}>${v ? esc(l) + (au ? " <small>auto</small>" : "") : "Par défaut · " + (fondNom(r) || r)}</button>`; }).join("")}</div>
      </section>`;
    const mkt = v => {
      const M = ficheMkt(e, { pm }), top = v ? [] : f.mkt.slice(0, 3), rest = f.mkt.slice(top.length), open = ed || !!UI.info;
      const tiles = rest.map(b => { const B = M.b[b]; if (!ed && B.no) return ""; const T = ed && B.t.length !== 1 ? [[B.s[0], B.s[1]]] : B.t; // en édition : une seule tuile par bloc, même vide
        return T.map(([l0, x, cl, more, bc, sh]) => { const l = v && sh || l0; return `<div ${ed ? at("mkt", b, cl) : cl ? `class="${cl}"` : ""}>${v && b === "avg" && M.H ? sparkSVG(M.H) : ""}<span>${l}</span>${x == null ? "" : `<b${bc ? ` class="${bc}"` : ""}>${x}</b>`}${more || ""}${pst("mkt", b, v)}</div>`; }).join(""); }).join("");
      if (open && !ed && !v) return comHTML(e, M, f);
      if (v) return `<div class="fcol c2 fmk"><div class="fmore">${tiles}</div></div>`;
      const chev = !ed ? (top.includes("avg") ? "avg" : top[1] || top[0]) : "", pos = top.length > 2 ? ["fl", "fc", "fr"] : top.length > 1 ? ["fl", "fr"] : ["fc"], hh = top.includes("avg") && M.H; // la courbe accompagne la valeur moyenne
      const inn = (hh ? sparkSVG(M.H) : "") + mir(top).map((b, n) => { const [l1, x] = M.b[b].s, l = b === "avg" && pos[n] !== "fc" ? "prix moyen" : l1, cl = pos[n] + (b === "avg" ? " av" : ""), sm = `<small>${l}${chev === b ? (open ? " ▴" : " ▾") : ""}</small>`; return `<span ${ed ? at("mkt", b, cl) : `class="${cl}"`}>${b === "avg" ? x + sm : sm + x}${pst("mkt", b)}</span>`; }).join("");
      const cl = `finfo n${top.length}${open ? " open" : ""}${hh ? " hh" : ""}`;
      return (ed ? `<div class="${cl}">${inn}</div>` : `<button class="${cl}" data-a="info" aria-expanded="${open}">${inn}</button>`) + (open && tiles ? `<div class="fmore">${tiles}</div>` : "");
    };
    const B = { acts, tags, style, mkt }, inert = { tags: 1, style: 1 };
    const show = f.order.filter(k => !f.hide.includes(k)), vs = show.filter(k => f.col.includes(k));
    const bar = (k, v) => !ed ? B[k](v) : `<section class="fe ${v ? "c" : "h"}${FED.sel && FED.sel.split("|")[0] === k ? " act" : ""}" aria-label="${FLK[k]}">${fePst(f, k)}${inert[k] ? `<div class="ebi" inert>${B[k](v)}</div>` : B[k](v)}</section>`;
    const off = k => `<section class="fe h off"><button class="pst" data-a="fehide" data-k="${k}" aria-label="Afficher (${FLK[k].toLowerCase()})">${IC.v}</button><span>${FLK[k]} : masquée</span></section>`;
    return { f, ed, show, vs, bar, off };
  }
  function ficheHTML() {
    const e = DB[ficheId]; if (!e) return "";
    const c = e.card, L = ficheList(), i = L.findIndex(x => x.id === ficheId), last = i >= L.length - 1, pm = !!(PACK && PACK.ids.includes(ficheId) && !qMode), p = PRICES[c.id] || {};
    const { f, ed, show, vs, bar, off } = ficheBars(e, { pm, last });
    const pen = `<div class="fpen">${penHTML(ed, "fe", "la fiche")}</div>`;
    const main = `<div class="fmain"><div class="fcard"><div class="fcw">${card(e, false)}</div>${pen}</div>${vs.map(k => bar(k, true)).join("")}</div>` + (ed ? f.order.filter(k => !vs.includes(k)).map(k => f.hide.includes(k) ? off(k) : bar(k)) : show.filter(k => !vs.includes(k)).map(k => bar(k))).join("");
    return `<div class="fiche${qMode ? " qm" : ""}${ed ? " ed" : ""}">
      ${pm ? `<div class="qbar pk"><b>Pack${PACK.n > 1 ? " " + PACK.n : ""}</b><span>carte ${i + 1} / ${L.length}${PACK.left != null ? ` · ${PACK.left} pack${PACK.left > 1 ? "s" : ""} restant${PACK.left > 1 ? "s" : ""}` : ""}</span><button class="chip" data-a="packquit">Terminer</button></div>` : ""}
      ${qMode ? `<div class="qbar"><b>₩ File de prix</b><span>${i + 1} / ${QUEUE.length}${p._checked ? " · déjà vérifiée " + ago(p._checked) : ""}</span><button class="chip" data-a="qskip">Passer</button><button class="chip" data-a="qquit">Quitter</button></div>` : ""}
      ${(L => L.length ? `<div class="lkb">Souhaitée par ${L.map(esc).join(", ")}</div>` : "")(wishBy(e.card))}
      ${ASIDE[e.id] && ASIDE[e.id].part ? `<div class="lkb">🔒 Un de tes ${e.count} exemplaires est en vente. ${saleTime(ASIDE[e.id])}.</div>` : ""}
      ${ed ? `<div class="fscr">${main}<p class="sm fhelp">Touche un bouton ou une info pour le déplacer ou le retirer.</p></div>` : main}
      <nav class="fbar"><button data-a="nav" data-d="-1" ${i <= 0 ? "disabled" : ""} aria-label="Carte précédente">‹</button>
        <button class="back" data-a="${pm ? "packquit" : "fichex"}">${pm ? "Collection" : qMode ? "Quitter la file" : "Retour"} <small>${i + 1}/${L.length}</small></button>
        <button data-a="nav" data-d="1" ${i >= L.length - 1 ? "disabled" : ""} aria-label="Carte suivante">›</button></nav></div>`;
  }
  /* ---------- Réglages de la surcouche (⚙) : sections repliables ---------- */
  const RSI = { tags: () => IC.tag, themes: () => IC.book, ui: () => IC.sliders, cards: () => IC.cardi };
  function rsec(k, title, html) { const op = setOn() ? !!(UI.rset || {})[k] : (UI.rsec || {})[k] !== false; return `<button class="sec${op ? " op" : ""}" data-a="rsec" data-v="${k}" aria-expanded="${op}"><span>${RSI[k] ? `<i class="si">${RSI[k]()}</i>` : ""}${title}</span>${IC.group}</button>${op ? `<div class="secb">${html()}</div>` : ""}`; }
  // icône + libellé d'une étiquette : 1 emoji → dans le carré et retiré du texte ; plusieurs → le 1er dans le carré, nom complet en texte
  function tagFace(name) {
    const all = name.match(new RegExp(EMO.source, "gu")) || [];
    if (!all.length) return ["#", name];
    if (all.length === 1) return [all[0], name.replace(all[0], "").trim()];
    return [all[0], name];
  }
  let TEDIT = null, THEDIT = null, SHOWED = null;
  const TCOLS = ["#ef4444", "#fb923c", "#f59e0b", "#facc15", "#a3e635", "#4ade80", "#34d399", "#2dd4bf", "#38bdf8", "#3b82f6", "#6366f1", "#a78bfa", "#c084fc", "#f472b6", "#f4a4c0", "#9ca3af", "#4A4F57", "#F2EFE8", "#0B0B0D"];
  /* tête commune aux éditeurs d'étiquette et de thème (0.56) : numéro, icône (une seule), couleur, nom, puis flèches. k : « tg » ou « th » */
  const edTete = (k, id, i, n, emo, name, col, lab, max) => `<div class="edh"><input type="text" class="ednum" inputmode="numeric" data-c="ednum" data-k="${k}" data-id="${id}" value="${i + 1}" aria-label="Place dans la liste, sur ${n}"><input type="text" class="edemo ${k === "th" ? "themo" : "temo"}" value="${esc(emo)}" data-v="${esc(emo)}" placeholder="☺" aria-label="Icône : un seul emoji"><label class="edcol" aria-label="Couleur"><i></i><input type="color" data-c="${k === "th" ? "thcolp" : "tcolp"}" data-id="${id}" value="${/^#[0-9a-f]{6}$/i.test(col || "") ? col : "#888888"}"></label><input type="text" class="${k === "th" ? "thname" : "tname"}" value="${esc(name)}" maxlength="${max}" aria-label="${lab}"></div>
      <div class="tmv">${[["top", "atop", "Tout au début", i > 0], ["-1", "aup", "Avant", i > 0], ["1", "adn", "Après", i < n - 1], ["bottom", "abot", "Tout à la fin", i < n - 1]].map(([d, ic, l, ok]) => `<button class="mv" data-a="edmv" data-k="${k}" data-id="${id}" data-d="${d}" ${ok ? "" : "disabled"} aria-label="${l}">${IC[ic]}</button>`).join("")}</div>`;
  /* un seul emoji : le dernier tapé remplace l'autre ; du texte sans emoji est refusé */
  const unEmo = (v, old) => { const L = v.match(new RegExp(EMO.source, "gu")) || []; return L.find(x => x !== old) || L[0] || ""; };
  /* d : top, bottom, -1, 1, ou « n° » (place voulue, à partir de 1) */
  function edBouge(k, id, d) {
    const L = k === "th" ? [...(UI.themes || [])] : tagOrder(allTagsUse(), null), i = L.findIndex(x => x.id === id); if (i < 0) return;
    const j = Math.max(0, Math.min(L.length - 1, d === "top" ? 0 : d === "bottom" ? L.length - 1 : /^n/.test(d) ? +d.slice(1) - 1 : i + +d)); if (j === i) { render(); return; }
    L.splice(j, 0, L.splice(i, 1)[0]); if (k === "th") { UI.themes = L; THK = null; } else { if (tordMode() !== "mine") toast("Ordre des étiquettes : Personnalisé"); UI.tagmine = L.map(t => t.id); UI.tagord = "mine"; }
    saveUI(); render(); const b = $R(".tedit.thed"); if (b) b.scrollIntoView({ block: "nearest" });
  }
  let TDR = null; // étiquette en cours de modification : { id, emo, name, col }, gardée si autre chose redessine
  const tagParts = n => { const [f, l] = tagFace(n); return f === "#" ? ["", n] : [f, n.replace(f, "").replace(/\s+/g, " ").trim()]; };
  /* WikiMasters n'a pas d'icône d'étiquette : c'est l'emoji du nom, laissé où il était (avant ou après) */
  const tagNom = (old, emo, name) => { const [e0, l0] = tagParts(old); name = name.trim(); if (emo === e0 && name === l0) return old; return (e0 && l0 && old.trim().endsWith(e0) ? [name, emo] : [emo, name]).filter(Boolean).join(" "); };
  /* source d'une étiquette : fusionner dans une autre, copier les cartes d'une autre, prendre les cartes d'un thème */
  let TSRC = "merge";
  const TSRCS = { merge: ["Fusionner dans une étiquette", "Fusionner", "Fusionner dans…"], dup: ["Dupliquer à partir d'une étiquette", "Dupliquer", "Étiquette à copier…"], theme: ["Créer à partir d'un thème", "Créer", "Choisir un thème…"] };
  const themeOpts = () => (UI.themes || []).map(x => `<option value="${esc(x.id)}">${esc((x.emo ? x.emo + " " : "") + x.name)} (${themeCount(x)})</option>`).join("");
  const tsrcOpts = id => `<option value="">${TSRCS[TSRC][2]}</option>` + (TSRC === "theme" ? themeOpts() : tagOrder(allTagsUse(), null).filter(x => x.id !== id).map(x => `<option value="${x.id}">${esc(x.name)} (${x.n})</option>`).join(""));
  /* pose une étiquette sur des cartes, par paquets ; les exemplaires en vente (verrouillés) sont laissés de côté */
  async function tagSpread(ids, tag) { const g = { id: tag.id, name: tag.name, color: tag.color }; for (const part of chunks(ids, 200)) await setTag(part, g, true); patchCardsAdd(ids, g); }
  function tagEditHTML(t, list) {
    const p = tagParts(t.name), d = TDR && TDR.id === t.id ? TDR : { emo: p[0], name: p[1], col: t.color };
    return `<div class="tedit thed" style="--c:${esc(d.col)}"><div class="tedb">
      ${edTete("tg", t.id, list.findIndex(x => x.id === t.id), list.length, d.emo, d.name, d.col, "Nom de l'étiquette", 48)}
      <select class="tact" data-c="tact" data-id="${t.id}" aria-label="Fusionner, dupliquer ou créer">${Object.entries(TSRCS).map(([k, x]) => `<option value="${k}" ${TSRC === k ? "selected" : ""}>${x[0]}</option>`).join("")}</select>
      <div class="row"><select class="tmerge" aria-label="Étiquette ou thème">${tsrcOpts(t.id)}</select><button class="btn ghost tgo" data-a="tmerge" data-id="${t.id}">${TSRCS[TSRC][1]}</button></div></div>
      <div class="tedf"><button class="ic dz" data-a="tdel" data-id="${t.id}" aria-label="Supprimer l'étiquette" title="Supprimer l'étiquette">${IC.trash}</button><span class="sp"></span><button class="ic sv" data-a="tsave" data-id="${t.id}" aria-label="Enregistrer" title="Enregistrer">${IC.disk}</button><button class="ic" data-a="tedit" data-id="" aria-label="Fermer" title="Fermer">${IC.x}</button></div></div>`;
  }
  /* étiquettes : modifier, fusionner, supprimer (envoyé à WikiMasters) */
  function patchCardsAdd(ids, tag) { for (const id of ids) { const e = DB[id]; if (!e) continue; e.tags = e.tags || []; if (!e.tags.some(x => x.id === tag.id)) e.tags.push({ id: tag.id, name: tag.name, color: tag.color }); } TAGN = null; saveCards(); }
  function tagById(id) { return allTagsUse().find(t => t.id === id); }
  function patchLocalTag(id, fn) { for (const e of all()) if ((e.tags || []).some(t => t.id === id)) { e.tags = fn(e.tags); DB[e.id] = e; } TAGN = null; saveCards(); }
  async function tagSave(id, name, color) {
    const t = tagById(id); if (!t) return; name = name.trim().slice(0, 48); if (!name) throw new Error("Nom vide.");
    if (allTagsUse().some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) throw new Error("Une autre étiquette porte déjà ce nom.");
    await rest("PATCH", `tags?id=eq.${id}`, { name, color });
    TAGS = TAGS.map(x => x.id === id ? Object.assign({}, x, { name, color }) : x); if (!TAGS.some(x => x.id === id)) TAGS.push({ id, name, color }); store("tags", TAGS);
    patchLocalTag(id, ts => ts.map(x => x.id === id ? Object.assign({}, x, { name, color }) : x));
  }
  async function tagMerge(a, b) {
    const A = tagById(a), B = tagById(b); if (!A || !B) throw new Error("Étiquette introuvable.");
    const ids = all().filter(e => (e.tags || []).some(t => t.id === a)).map(e => e.id);
    for (const part of chunks(ids, 200)) await setTag(part, B, true);            // 1. B sur toutes les cartes de A
    await rest("DELETE", `user_card_tags?tag_id=eq.${a}`);                         // 2. A retirée des cartes
    await rest("DELETE", `tags?id=eq.${a}`);                                       // 3. A supprimée
    patchLocalTag(a, ts => { const o = ts.filter(x => x.id !== a); if (!o.some(x => x.id === b)) o.push({ id: B.id, name: B.name, color: B.color }); return o; });
    TAGS = TAGS.filter(x => x.id !== a); store("tags", TAGS);
    UI.tagmine = (UI.tagmine || []).filter(x => x !== a); saveUI();
    for (const v of VIEWS) if ((v.tags || []).includes(a)) v.tags = [...new Set(v.tags.map(x => x === a ? b : x))]; saveViews(); finRelink("tags", a, b); rsvEchange(a, b);
    return ids.length;
  }
  async function tagDelete(a) {
    const n = all().filter(e => (e.tags || []).some(t => t.id === a)).length;
    await rest("DELETE", `user_card_tags?tag_id=eq.${a}`); await rest("DELETE", `tags?id=eq.${a}`);
    patchLocalTag(a, ts => ts.filter(x => x.id !== a));
    TAGS = TAGS.filter(x => x.id !== a); store("tags", TAGS);
    UI.tagmine = (UI.tagmine || []).filter(x => x !== a); saveUI();
    for (const v of VIEWS) if ((v.tags || []).includes(a)) v.tags = v.tags.filter(x => x !== a); saveViews(); finRelink("tags", a); rsvEchange(a);
    return n;
  }
  /* ---------- Réglages > Thèmes ---------- */
  const themeCount = th => { const k = (th.kw || []).map(kwRe).filter(Boolean); if (!k.length) return 0; let n = 0; for (const e of all()) { const x = cardText(e.card); if (k.some(r => r.test(x))) n++; } return n; };
  const themeCards = th => { const k = (th.kw || []).map(kwRe).filter(Boolean); return all().filter(e => { const x = cardText(e.card); return k.some(r => r.test(x)); }); };
  function themesHTML() {
    const TH = UI.themes || [];
    const am = UI.automode || "case";
    return `<p class="sm">Un thème range automatiquement toutes les cartes dont le titre ou la catégorie contient un de ses mots-clés, y compris les prochaines. Il sert au regroupement <b>Thème</b> et aux filtres. Gardé sur cet appareil.</p>
      <h5>Étiquettes auto à l'ouverture d'un paquet</h5><div class="row">${[["1", "Appliquer"], ["0", "Suggérer"]].map(([k, l]) => `<button class="chip${(UI.autoapply !== false) === (k === "1") ? " on" : ""}" data-a="autoapply" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">${UI.autoapply !== false ? "L'étiquette est posée quand tu passes à la carte suivante. Touche son bouton pour ne pas la poser. Les cartes passées avec <b>Encore N cartes</b> ne reçoivent rien." : "Rien n'est posé tout seul : touche son bouton pour poser l'étiquette proposée."} Dans la fiche d'une carte, elle est toujours seulement proposée.</p>
      <h5>Carte dans plusieurs thèmes à étiquette auto</h5><div class="row">${[["case", "Au cas par cas"], ["prio", "Priorité"], ["all", "Toutes"]].map(([k, l]) => `<button class="chip${am === k ? " on" : ""}" data-a="automode" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">${am === "case" ? "Une seule étiquette pré-cochée (celle du thème le plus haut dans la liste) ; touche une autre proposition pour la choisir à sa place." : am === "prio" ? "Seule l'étiquette du thème le plus haut dans la liste est retenue." : "Les étiquettes de tous les thèmes de la carte sont retenues ensemble."}${am !== "all" ? " Ordre de priorité : le numéro du thème." : ""}</p>
      <div class="tmg thl">${TH.map(t => `<div class="trow${THEDIT === t.id ? " ed" : ""}" style="--c:${esc(t.color || "#888")}"><i class="em" data-a="thedit" data-id="${t.id}">${esc(t.emo || "◆")}</i><span data-a="thedit" data-id="${t.id}">${esc(t.name)}</span><small>${themeCount(t)}</small></div>${THEDIT === t.id ? themeEditHTML(t) : ""}`).join("") || '<p class="sm">Aucun thème pour l\'instant.</p>'}</div>
      <div class="tnew"><input type="text" class="nth" data-c="nth" placeholder="Nouveau thème (ex. Football)" maxlength="40"><button class="btn" data-a="thnew">Créer</button></div>${amisHTML()}`;
  }
  let THDR = null; // emoji / nom en cours de saisie (gardés si autre chose redessine le panneau)
  /* cartes qui portent l'étiquette auto d'un thème sans en faire partie (ni d'un autre thème qui pose la même) */
  const thOut = t => { if (!t.auto) return []; const same = (UI.themes || []).filter(x => x.auto === t.auto); return all().filter(e => (e.tags || []).some(g => g.id === t.auto) && !themesOf(e.card).some(x => same.includes(x))); };
  function themeEditHTML(t, mots) { // mots : ceux de la carte affichée, proposés sous la barre d'ajout
    const d = THDR && THDR.id === t.id ? THDR : t, i = (UI.themes || []).indexOf(t);
    const tags = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return `<div class="tedit thed" style="--c:${esc(t.color || "#888")}"><div class="tedb">
      ${edTete("th", t.id, i, (UI.themes || []).length, d.emo || "", d.name, t.color, "Nom du thème", 40)}
      <h5>Étiquette automatique</h5>
      <div class="row thar"><select class="fsel thauto" aria-label="Étiquette du thème"><option value="">Aucune étiquette auto</option>${tags.map(x => `<option value="${x.id}" ${t.auto === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select><button class="btn ghost" data-a="thauto" data-id="${t.id}">Appliquer auto</button>${t.auto ? `<button class="btn dz" data-a="thautox" data-id="${t.id}">Retirer</button>` : ""}</div>
      ${t.auto && tagById(t.auto) ? (() => { const n = themeCards(t).filter(e => autoOk(e, t.auto)).length; return `<p class="sm"><b>${esc(tagById(t.auto).name)}</b> ${UI.autoapply !== false ? "est posée sur les nouvelles cartes du thème à l'ouverture d'un paquet, sauf si tu l'exclus" : "est proposée sur les nouvelles cartes du thème à l'ouverture d'un paquet"}.</p>${n ? `<div class="row"><button class="btn ghost" data-a="thapply" data-id="${t.id}">Appliquer aux ${n} carte${n > 1 ? "s" : ""} déjà en collection</button></div>` : ""}${(() => { const m = thOut(t).length; return m ? `<div class="row"><button class="btn dz" data-a="thclean" data-id="${t.id}">Retirer ${esc(tagById(t.auto).name)} des ${m} carte${m > 1 ? "s" : ""} hors thème</button></div>` : ""; })()}`; })() : ""}
      <h5>Mots-clés · <b class="thn">${themeCount(t)}</b> carte${themeCount(t) > 1 ? "s" : ""}</h5>
      <div class="tnew"><input type="text" class="thkw" data-c="thkw" data-id="${t.id}" placeholder="Ajouter un mot-clé" maxlength="40"><button class="btn" data-a="thkwadd" data-id="${t.id}">Ajouter</button></div>
      <div class="row">${(t.kw || []).map((w, k) => `<button class="chip bw" data-a="thkwdel" data-id="${t.id}" data-k="${k}">${esc(kwNom(w))} ✕</button>`).join("") || '<span class="sm">Ajoute des mots : footballeur, stade, Coupe du monde…</span>'}</div>${mots || ""}
      <p class="sm kwh">ⓘ Mots entiers, pluriel compris : <b>acteur</b> trouve <b>acteurs</b>, pas <b>tracteur</b>. Ajoute <b>*</b> à la fin pour un début de mot : <b>act*</b> trouve acteur, actrice, activiste.</p></div>
      <div class="tedf"><button class="ic dz" data-a="thdel" data-id="${t.id}" aria-label="Supprimer le thème" title="Supprimer le thème">${IC.trash}</button><span class="sp"></span><button class="ic sv" data-a="thsave" data-id="${t.id}" aria-label="Enregistrer" title="Enregistrer">${IC.disk}</button><button class="ic" data-a="thedit" data-id="" aria-label="Fermer" title="Fermer">${IC.x}</button></div></div>`;
  }
  function tagsMgmtHTML() {
    const mode = tordMode(), first = UI.tagfirst !== false;
    const list = tagOrder(allTagsUse(), null);
    const sel = TEDIT && list.find(t => t.id === TEDIT);
    return `<div class="tfix"><div class="tord1"><span>Ordre</span><select class="fsel tosel" data-c="tagord" aria-label="Ordre des étiquettes">${TORDS.map(([k, l]) => `<option value="${k}" ${mode === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label class="ck"><input type="checkbox" data-c="tagfirst" ${first ? "checked" : ""}>Utilisés en tête</label></div>
      ${sel ? tagEditHTML(sel, list) : ""}</div>
      <div class="tmg fl${mode === "mine" ? " dd" : ""}">${list.map(t => { const [ic, lb] = tagFace(t.name); return `<span class="tpl${TEDIT === t.id ? " ed" : ""}" data-a="tedit" data-id="${t.id}" style="--c:${esc(t.color)}">${ic === "#" ? "" : `<i>${esc(ic)}</i>`}<span>${esc(lb)}</span><small>${t.n}</small></span>`; }).join("")}</div>
      <div class="tnew"><input type="text" class="ntag" data-c="ntag" placeholder="Nouvelle étiquette" maxlength="48"><button class="btn" data-a="newtag">Créer</button></div>
      ${(UI.themes || []).length ? `<div class="tnew"><select class="nthsel" aria-label="Créer une étiquette à partir d'un thème"><option value="">À partir d'un thème…</option>${themeOpts()}</select><button class="btn ghost" data-a="th2tag">Créer</button></div>` : ""}${rsvHTML()}`;
  }
  /* fond de la vue (habillage + couleurs), comme les vitrines du prototype WikiCollector */
  const VBG = { "": ["Aucun", []], uni: ["Uni", ["#1D2B4A"]], rayures: ["Rayures", ["#F5B544", "#E8743B"]], nuit: ["Nuit étoilée", ["#14121C", "#FFFFFF"]], degrade: ["Dégradé", ["#1D2B4A", "#5B2A4A"]], pois: ["Pois", ["#14121C", "#F5B544"]] };
  function vbgStyle(bg) {
    if (!bg || !VBG[bg.k]) return "";
    const c = VBG[bg.k][1].map((d, i) => (bg.c && /^#[0-9a-f]{6}$/i.test(bg.c[i] || "") ? bg.c[i] : d)), [a, b] = c;
    const img = bg.k === "rayures" ? `repeating-linear-gradient(135deg,${a} 0 22px,${b} 22px 44px)`
      : bg.k === "nuit" ? `radial-gradient(1.2px 1.2px at 18px 24px,${b},transparent),radial-gradient(1px 1px at 70px 90px,${b},transparent),radial-gradient(1.6px 1.6px at 130px 40px,${b},transparent),radial-gradient(1px 1px at 160px 150px,${b},transparent),radial-gradient(1.3px 1.3px at 40px 140px,${b},transparent),radial-gradient(1px 1px at 110px 170px,${b}aa,transparent),radial-gradient(120% 80% at 50% 0%,${b}14,transparent)`
      : bg.k === "degrade" ? `linear-gradient(165deg,${a},${b})`
      : bg.k === "pois" ? `radial-gradient(${b} 2px,transparent 2.6px)` : `linear-gradient(${a},${a})`;
    const base = bg.k === "nuit" || bg.k === "pois" ? `,linear-gradient(${a},${a})` : ""; // la 1re couleur passe en calque d'image
    const size = bg.k === "nuit" ? "190px 190px,190px 190px,190px 190px,190px 190px,190px 190px,190px 190px,100% 100%,100% 100%" : bg.k === "pois" ? "22px 22px,100% 100%" : "auto";
    return `--vb:${a};background-color:#111316;background-image:${img}${base};background-size:${size}`; // couleur de fond sombre : c'est elle que Safari reprend autour de sa barre d'adresse
  }
  /* couleur de la barre de Safari : sombre tant que WikiUI est ouverte, rendue au site à la fermeture */
  let TCM = null, TCO;
  function themeColor(on) {
    if (on) { if (!TCM) { TCM = document.querySelector('meta[name="theme-color"]'); TCO = TCM ? TCM.getAttribute("content") : null; if (!TCM) { TCM = document.createElement("meta"); TCM.name = "theme-color"; TCM.dataset.wcx = "1"; document.head.appendChild(TCM); } } TCM.setAttribute("content", "#111316"); return; }
    if (!TCM) return; if (TCM.dataset.wcx) TCM.remove(); else if (TCO != null) TCM.setAttribute("content", TCO); TCM = null;
  }
  function vbgHTML(v) {
    const bg = v.bg || { k: "" }, cur0 = VBG[bg.k] ? bg.k : "", cols = VBG[cur0][1];
    return `<h4><i>${IC.img}</i>Fond de la vue</h4><div class="row">${Object.entries(VBG).map(([k, [l]]) => `<button class="chip vbgc${cur0 === k ? " on" : ""}" data-a="vbg" data-v="${k}" style="${k ? vbgStyle({ k }) + ";color:#F2EFE8;text-shadow:0 1px 3px #000" : ""}">${l}</button>`).join("")}</div>
      ${cols.length ? `<div class="row vbgcol">${cols.map((d, i) => { const c = (bg.c && bg.c[i]) || d; return `<label class="cp on" style="background:${esc(c)}" aria-label="Couleur ${i + 1}"><input type="color" data-c="vbgc" data-i="${i}" value="${esc(c)}"></label>`; }).join("")}<button class="chip" data-a="vbgreset">Couleurs d'origine</button></div>` : ""}`;
  }
  function interfaceHTML() {
    return `<h4>Main</h4><div class="row">${[["right", "Droitier"], ["left", "Gaucher"]].map(([k, l]) => `<button class="chip${(UI.hand || "right") === k ? " on" : ""}" data-a="hand" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">Gaucher : colonne d'étiquettes et boutons à gauche, barres du bas inversées.</p>
      <h4>Fiche carte</h4><p class="sm fnote">Elle se personnalise sur place : ouvre une carte, puis touche <i>${IC.edit}</i> en haut de la fiche.</p>`;
  }
  function badgeSetHTML() {
    const z = EL()[dSize], fc = D.fav.c, fcu = !!fc && fc.toUpperCase() !== FAVGOLD, fs = D.fav[dSize] || "", on = dSize === "mini" ? D.badges.mini : D.badges.big, b = (k, v, l, o) => `<button class="chip${o ? " on" : ""}" data-a="dbdg" data-k="${k}" data-v="${v}">${l}</button>`;
    const row = (l, h) => `<div class="row brow"><span class="bl">${l}</span>${h}</div>`, OFF = `<span class="eo" aria-label="Masqué">${EYEOFF}</span>`;
    const DZ = { sts: "all" }, zi = (k, v, l) => `<button class="chip${(z[k] || DZ[k]) === v ? " on" : ""}" data-a="dimg" data-k="${k}" data-v="${v}">${l}</button>`;
    const ck = (k, o) => `<button class="ck${o ? " on" : ""}" data-a="dbdg" data-k="${k}" data-v="t" aria-pressed="${!!o}"><i></i>Noir</button>`;
    const qv = (k, bk) => { const m = bmode(z, k, on); return b(k, "off", OFF, m === "off") + b(k, "icon", "Icône", m === "icon") + b(k, "full", "Icône + lettre", m === "full") + ck(bk, z[bk]); };
    return row("Rareté", b("rarb", "f", OFF, z.rarb === false) + b("rarb", "t", "Lettre", z.rarb !== false) + ck("rbk", z.rbk))
      + row("Qualité", qv("bq", "qbk")) + row("Popularité", qv("bv", "vbk")) + row("Prix", b("price", "f", OFF, z.price === false) + b("price", "t", "Affiché", z.price !== false))
      + row("Étiquettes", `<button class="chip${!z.tags ? " on" : ""}" data-a="dset" data-p="Z.tags" data-v="false" data-t="b">${OFF}</button>` + [["dots", '<span class="eo dt3" aria-label="Pastilles"><i></i><i></i><i></i></span>'], ["icons", `<span class="eo" aria-label="Icônes">${IC.smile}</span>`], ["line", "1 ligne"], ["all", "Toutes"]].map(([k, l]) => `<button class="chip${z.tags && (z.tstyle || "line") === k ? " on" : ""}" data-a="dtst" data-v="${k}">${l}</button>`).join(""))
      + row("Stats", zi("sts", "off", OFF) + zi("sts", "num", "Chiffres") + zi("sts", "all", "Tout"))
      + `<p class="sm">Prix au centre ; quand il est affiché, la popularité passe à droite, à côté de l'étoile.</p>`
      + `<h4>Favoris · ${dSize === "mini" ? "vignettes" : "grande carte"}, toutes les raretés</h4>`
      + row("Repère", `<button class="chip${!fs ? " on" : ""}" data-a="favk" data-v="">${OFF}</button>` + [["star", "Étoile"], ["dia", "Losange"], ["frame", "Cadre"]].map(([v, l]) => `<button class="chip${favHas(dSize === "mini", v) ? " on" : ""}" data-a="favk" data-v="${v}" aria-pressed="${favHas(dSize === "mini", v)}">${l}</button>`).join(""))
      + (/frame/.test(fs) ? `<div class="row brow"><span class="bl">Cadre</span><button class="chip cpr${!fcu ? " on" : ""}" data-a="dset" data-p="fav.c" data-v="" aria-pressed="${!fcu}"><i style="background:${FAVGOLD}"></i>Doré</button><label class="chip cpr cpl${fcu ? " on" : ""}"><i style="background:${fcu ? nacre(fc) : "conic-gradient(#ff7a7a,#ffd36e,#8ff0a4,#7cc8ff,#c59bff,#ff7a7a)"}"></i>Ma couleur<input type="color" data-c="favc" value="${fcu ? fc : "#19B5A5"}" aria-label="Couleur du cadre des favoris"></label></div>` : "")
      + `<p class="sm">Les repères se combinent.${favHas(dSize === "mini", "frame") ? " Le cadre des favoris passe avant celui de la rareté, qui ne se lit plus que par sa lettre." : ""}</p>`
      + `<p class="sm">Réglage commun à toutes les cartes, enregistré tout de suite.</p>`;
  }
  const PTABS = [["img", "Images"], ["elem", "Éléments"], ["txt", "Texte"], ["cadre", "Cadre"], ["fond", "Fond"]];
  function cadreHTML() {
    const k = LK(dRar).cadre, arc = k.style === "arc";
    return `<h4>Préréglages</h4><div class="row">${[[CADRE_PRE, CADRE_NOM, ""], [CADRE_ANC, CADRE_ANCN, "a"]].map(([L, N, p]) => Object.entries(L).reverse().map(([v, c]) => `<button class="chip cpr${same(k, c) ? " on" : ""}" data-a="dpref" data-k="cadre" data-v="${p + v}"><i style="background:${frameGrad(c)}"></i>${N[v]}</button>`).join("")).join(`</div><h4>Anciens cadres</h4><div class="row">`)}</div>
      <h4>Style</h4><div class="row">${Object.entries(RST).map(([v, l]) => dchip("R.style", v, l)).join("")}</div>
      <div class="cols">${k.style === "uni" ? dcol("R.mid", "Couleur") : dcol("R.dark", arc ? "Couleur 1" : "Sombre") + dcol("R.mid", arc ? "Couleur 2" : "Moyen") + dcol("R.light", arc ? "Couleur 3" : "Clair")}</div>${k.style === "uni" ? "" : drng("R.angle", "Angle", 0, 360, 5, "°")}${k.style === "meandres" ? drng("R.den", "Densité des méandres", 0, 5, 1) : ""}
      <h4>Brillance</h4><div class="row">${dchip("R.anim", true, "Animée", "b")}${dchip("R.anim", false, "Fixe", "b")}<span class="sp"></span><button class="chip${k.spark ? " on" : ""}" data-a="dset" data-p="R.spark" data-v="${!k.spark}" data-t="b">✦ Étincelles</button></div>${k.anim ? drng("R.speed", "Vitesse (s)", 1, 14, 0.5) : ""}${drng("R.halo", "Halo", 0, 1, 0.05)}`;
  }
  function fondHTML() {
    const F = EL().fond;
    return `<h4>Préréglages</h4><div class="row"><button class="chip fp fp-rarete${F.tex === "rarete" ? " on" : ""}" style="--c1:${LK(dRar).cadre.light};--c2:${LK(dRar).cadre.mid}" data-a="dpref" data-k="fond" data-v="rarete">Rareté</button>${Object.entries(FINS).filter(([v]) => v !== SHY).map(([v, l]) => `<button class="chip fp fp-${v}${same(F, fondPre(v)) ? " on" : ""}" data-a="dpref" data-k="fond" data-v="${v}">${l}</button>`).join("")}</div>
      <p class="sm"><b>Rareté</b> prend la teinte et les méandres du cadre. Appui long sur 💾 : le même fond pour les 6 raretés, chacune à sa couleur.</p>
      <h4>Papier</h4>${drng("F.alpha", "Opacité du papier", 0, 1, 0.05)}${F.glass ? drng("F.blur", "Flou du verre", 0, 1, 0.05) : ""}
      <h4>Texture</h4><div class="row">${Object.entries(TEX).map(([v, l]) => dchip("F.tex", v, l)).join("")}</div>${F.tex === "none" ? "" : drng("F.texO", "Intensité", 0, 1, 0.05) + drng("F.texS", "Échelle", 0.4, 3, 0.1)}
      <h4>Brillance</h4><div class="row">${Object.entries(SHI).map(([v, l]) => dchip("F.shine", v, l)).join("")}</div>${F.shine === "none" ? "" : `${F.shine === "paillettes" ? "" : drng("F.shO", "Intensité", 0, 1, 0.05)}<div class="row2">${dsel("F.blend", Object.entries(BLEND), "Mélange")}${dsel("F.anim", [[true, "Animée"], [false, "Fixe"]], "Animation", "b")}</div>`}
      <h4>Effet sur l'image</h4><div class="row">${dchip("F.img", false, "Image intacte", "b")}${dchip("F.img", true, "Appliquer à l'image", "b")}</div>${F.img ? drng("F.imgI", "Intensité", 0, 1, 0.05) : ""}`;
  }
  /* colonne de réglages à côté de l'aperçu : taille affichée, raretés, 💾, ↺ */
  const SZI = { big: '<rect x="5" y="2.5" width="14" height="19" rx="2.2"/><path d="M8.5 16h7M8.5 18.5h4.5"/>', mini: '<rect x="4" y="2.5" width="6.8" height="8.8" rx="1.4"/><rect x="13.2" y="2.5" width="6.8" height="8.8" rx="1.4"/><rect x="4" y="12.7" width="6.8" height="8.8" rx="1.4"/><rect x="13.2" y="12.7" width="6.8" height="8.8" rx="1.4"/>' };
  const RESI = '<path d="M4 4v5.5h5.5"/><path d="M4.6 9.5A8 8 0 1 1 4 13"/>';
  function sideHTML() {
    const m = dSize === "mini", d = dFin ? !!FDR[dFin] : !!DR[dRar], nm = dFin ? esc(finBy(dFin).nom) : RN[dRar];
    return `<div class="dside"><button class="ic" data-a="dsize" data-v="${m ? "big" : "mini"}" aria-label="${m ? "Vignette affichée : passer à la grande carte" : "Grande carte affichée : passer à la vignette"}">${SVGI(SZI[dSize])}</button>
      <button class="chip${dFin === SHY ? " on" : ""}${FDR[SHY] ? " mod" : ""}" data-a="dfin" data-v="${SHY}" title="Légendaire shiny" aria-label="Légendaire shiny${FDR[SHY] ? ", modifs pas enregistrées" : ""}">L✦</button>
      ${RAR.slice().reverse().map(r => `<button class="chip${!dFin && dRar === r ? " on" : ""}${DR[r] ? " mod" : ""}" data-a="drar" data-v="${r}" title="${RN[r]}"${DR[r] ? ` aria-label="${RN[r]}, modifs pas enregistrées"` : ""}>${r}</button>`).join("")}
      <button class="ic sv${d ? " on" : ""}" data-a="lksave" ${dFin ? "" : `data-long="lksaveall" `}aria-label="Enregistrer pour ${nm}${dFin ? "" : " (appui long : cet onglet pour toutes les raretés)"}">${SVGI('<path d="M4 4h12.5L20 7.5V20H4z"/><path d="M8 4v5h7V4M7.5 20v-6h9v6"/>')}</button>
      <button class="ic" data-a="lkreset" ${dFin ? "" : `data-long="lkresetall" `}aria-label="${(d ? "Annuler les modifs de " : "Apparence d'origine pour ") + nm}${dFin ? "" : " (appui long : toutes les raretés)"}">${SVGI(RESI)}</button></div>`;
  }
  /* colonne des finitions, à l'opposé des raretés ; elle défile au-delà de la hauteur de la carte */
  function finCol() {
    return `<div class="dfins"><div class="dfs">${finsV().map(f => `<button class="fro${dFin === f.id ? " on" : ""}${FDR[f.id] ? " mod" : ""}" style="${esc(finSw(FK(f.id)))}" data-a="dfin" data-v="${f.id}" title="${esc(f.nom)}" aria-label="Finition ${esc(f.nom)}${FDR[f.id] ? ", modifs pas enregistrées" : ""}" aria-pressed="${dFin === f.id}">${esc(finIni(f.nom))}</button>`).join("")}</div><button class="fro add" data-a="finnew" title="Nouvelle finition" aria-label="Nouvelle finition, à partir de l'aperçu">＋</button></div>`;
  }
  /* onglet Finition : nom, liens automatiques, priorité */
  function finTabHTML() {
    const V = finsV(), f = finBy(dFin), i = V.indexOf(f), F = FK(dFin), n = all().filter(e => finOf(e) === dFin).length, on = Object.keys(CS).filter(c => CS[c].fin === dFin).length;
    const tg = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr")), TH = UI.themes || [];
    const link = (k, L, nom, vide, choix) => `<h4>${nom}</h4>${f[k].length ? `<div class="row">${f[k].map(id => { const x = L.find(t => t.id === id); return `<button class="chip tagc on" style="${tcol(x && x.color)}" data-a="finunl" data-k="${k}" data-id="${esc(id)}" aria-label="Retirer le lien">${x ? esc((x.emo ? x.emo + " " : "") + x.name) : "introuvable"} ✕</button>`; }).join("")}</div>` : ""}
      ${L.length ? `<select class="fsel finl" data-c="finlk" data-k="${k}" aria-label="${choix}"><option value="">${choix}</option>${L.filter(t => !f[k].includes(t.id)).map(t => `<option value="${esc(t.id)}">${esc((t.emo ? t.emo + " " : "") + t.name)}</option>`).join("")}</select>` : `<p class="sm">${vide}</p>`}`;
    const own = [["Images", "img"], ["Éléments", "elem"], ["Texte", "txt"]].filter(([, t]) => ZTAB[t].some(k => (F.big && F.big[k] !== undefined) || (F.mini && F.mini[k] !== undefined)) || t === "txt" && F.typo).map(x => x[0]);
    return `<div class="tnew finn"><input type="text" class="finnom" data-c="finnom" value="${esc(f.nom)}" maxlength="24" aria-label="Nom de la finition">${FINS[dFin] ? "" : `<button class="ic dz" data-a="findel" aria-label="Supprimer la finition" title="Supprimer la finition">${IC.trash}</button>`}</div>
      <p class="sm"><b>${nf(n)}</b> carte${n > 1 ? "s" : ""} ${n > 1 ? "portent" : "porte"} cette finition${on ? `, dont ${nf(on)} choisie${on > 1 ? "s" : ""} une par une` : ""}.</p>
      ${link("tags", tg, "Étiquettes liées", "Aucune étiquette pour l'instant.", "Lier une étiquette…")}
      ${link("themes", TH, "Thèmes liés", "Aucun thème pour l'instant : crée-les dans Réglages > Thèmes.", "Lier un thème…")}
      <div class="row thpr"><span class="bl">Priorité n° ${i + 1} / ${V.length}</span><button class="chip" data-a="finmv" data-d="-1" ${i ? "" : "disabled"} aria-label="Plus prioritaire">↑</button><button class="chip" data-a="finmv" data-d="1" ${i < V.length - 1 ? "" : "disabled"} aria-label="Moins prioritaire">↓</button></div>
      <p class="sm">Une carte liée prend la finition d'office. Qui l'emporte : le choix fait dans la fiche, puis une étiquette, puis un thème, puis la rareté. Si plusieurs finitions conviennent, la plus prioritaire gagne.</p>
      <p class="sm">Réglé par cette finition : Fond${own.length ? ", " + own.join(", ") : ""}. Le reste suit la rareté de la carte ; le cadre la suit toujours.</p>`;
  }
  const edNote = () => dFin ? (FDR[dFin] ? "Modifs pas enregistrées : " : dFin === SHY ? "Apparence " : "Finition ") + finBy(dFin).nom : DR[dRar] ? `Modifs de ${dRar} pas enregistrées` : `Enregistrer : ${dRar} seulement${TABN[dTab] ? ` · appui long : ${TABN[dTab]} partout` : ""}`;
  /* pendant qu'un curseur glisse, rien n'est redessiné : seuls la colonne et le mot d'état suivent */
  function edPatch() { const s = root && $R(".ced .dside"), n = root && $R(".ced .ednote span"), c = dFin && root && $R(".dfs .fro.on"); if (s) s.outerHTML = sideHTML(); if (n) n.textContent = edNote(); if (c) { c.style.cssText = finSw(FK(dFin)); c.classList.toggle("mod", !!FDR[dFin]); } }
  function cardsHTML() {
    const e0 = sampleFor(dRar), e = { ...e0, starred: SFAV, is_shiny: dFin === SHY }, SZ = dSize === "mini" ? "vignettes" : "grande carte", z = EL()[dSize]; if (dFin && !finBy(dFin)) dFin = "";
    const PT = dFin === SHY ? PTABS.filter(t => t[0] !== "cadre") : dFin ? PTABS.map(t => t[0] === "cadre" ? [FTAB, "Finition"] : t) : PTABS;
    if (![...PT, ...DEV_TABS].some(t => t[0] === dTab)) dTab = "img";
    let body = "";
    if (dTab === "img") body = `<h4>Format · ${SZ}</h4><div class="row">${[["auto", "Remplit"], ["half", "Demi-carte"], ["full", "Full art"]].map(([k, l]) => `<button class="chip${(["auto", "half", "full"].includes(z.img) ? z.img : "auto") === k ? " on" : ""}" data-a="dimg" data-k="img" data-v="${k}">${l}</button>`).join("")}</div>
      <h4>Cadrage</h4><div class="row">${[["auto", "Auto"], ["cover", "Remplit"], ["contain", "S'adapte"]].map(([k, l]) => `<button class="chip${(z.fit || "auto") === k ? " on" : ""}" data-a="dimg" data-k="fit" data-v="${k}">${l}</button>`).join("")}${(z.fit || "auto") === "auto" ? "" : `<span class="sp"></span>${[["top", "Haut"], ["center", "Centre"], ["bottom", "Bas"]].map(([k, l]) => `<button class="chip${(z.anc || "center") === k ? " on" : ""}" data-a="dimg" data-k="anc" data-v="${k}">${l}</button>`).join("")}`}</div>${(z.fit || "auto") === "auto" ? `<p class="sm">L'image remplit le cadre, calée vers le haut. Un logo ou un blason à fond transparent reste entier.</p>` : ""}
      <h4>Voile du full art · ${SZ}</h4><div class="row">${[["0", "Aucun"], ["1", "Léger"], ["2", "Fort"]].map(([k, l]) => `<button class="chip${String(z.scrim || "1") === k ? " on" : ""}" data-a="dimg" data-k="scrim" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">Dégradé sombre sous le titre, le résumé et les étiquettes des cartes en full art, pour les lire sur une image claire.</p>
      <p class="sm">La carte se construit depuis le bas : stats, étiquettes, résumé, titre (2 lignes au plus) ; l'image remplit toute la place restante. Le full art ne s'applique que si tu le choisis, ici ou dans la fiche d'une carte.</p>`;
    if (dTab === "elem") body = `<h4>Sur la carte · ${SZ}</h4>${badgeSetHTML()}`;
    if (dTab === "txt") body = `<h4>Style typographique</h4><div class="row">${Object.keys(TPRE).map(k => `<button class="chip${EL().typo.preset === k ? " on" : ""}" data-a="dpre" data-v="${k}">${esc(k)}</button>`).join("")}</div>
      <h4>Polices</h4><div class="tri"><label>Titre${dsel("T.title", Object.keys(FONTS).map(f => [f, f]), "Police du titre")}</label><label>Texte${dsel("T.body", Object.keys(FONTS).map(f => [f, f]), "Police du texte")}</label><label>Chiffres${dsel("T.num", Object.keys(FONTS).map(f => [f, f]), "Police des chiffres")}</label></div>
      <div class="row"><label class="btn ghost">${FONT ? "Changer de police perso…" : "Ajouter une police perso…"}<input type="file" data-c="font" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" hidden></label>${FONT ? `<button class="chip${UI.fontAll ? " on" : ""}" data-a="fontall">Aussi pour le texte</button><button class="chip" data-a="fontdel">Supprimer ${esc(FONT)}</button>` : ""}</div>
      <p class="sm">Police perso : fichier .ttf, .otf, .woff ou .woff2 (2 Mo max), gardé sur cet appareil ; elle remplace la police du titre.</p>
      <h4>Couleurs</h4><div class="cols">${dcol("F.ink", "Texte")}${dcol("F.paper", "Fond de carte")}</div>
      <h4>Titre</h4><div class="row">${dchip("T.upper", false, "Normal", "b")}${dchip("T.upper", true, "MAJUSCULES", "b")}<span class="sp"></span>${dsel("T.weight", [[500, "Medium"], [600, "Semi-gras"], [700, "Gras"], [800, "Extra-gras"], [900, "Black"]], "Graisse", "n")}</div>${drng("T.track", "Interlettrage", -0.05, 0.2, 0.01, "em")}
      <h4>Lignes · ${SZ}</h4>${drng("Z.title", "Lignes du titre", 1, 3, 1)}${drng("Z.desc", "Lignes du résumé", 0, dSize === "big" ? TXTMAX : 3, 1)}
      <h4>Tailles · ${SZ}</h4>${drng("Z.nsz", "Titre", 0.8, 2.2, 0.05)}${drng("Z.stat", "Stats", 0.7, 1.8, 0.05)}${drng("Z.tag", "Étiquettes", 0.4, 1.2, 0.05)}${drng("Z.dlh", "Interlignage du résumé", 1, 1.7, 0.05)}`;
    if (dTab === "cadre") body = cadreHTML();
    if (dTab === FTAB) body = finTabHTML();
    if (dTab === "fond") body = fondHTML();
    if (!body && DEV) body = devTabBody();
    return `<div class="ced"><div class="dprev">${finCol()}<div class="dbox"><div class="dcard${dSize === "mini" ? " small" : ""}">${card(e, dSize === "mini", dFin)}</div></div>${sideHTML()}</div>
      <div class="sm ednote"><button class="chip${SFAV ? " on" : ""}" data-a="dfav" aria-pressed="${SFAV}" aria-label="Aperçu en favori">★ Favori</button><span>${edNote()}</span></div>
      <div class="tabs ctabs">${PT.map(([v, l]) => `<button data-a="dtab" data-v="${v}" aria-pressed="${dTab === v}">${l}</button>`).join("")}${DEV_TABS.map(([v, l]) => `<button class="dv" data-a="dtab" data-v="${v}" aria-pressed="${dTab === v}" title="Développeur">${l}</button>`).join("")}</div>
      <div class="ctab">${body}</div></div>`;
  }
  function playerDesignHTML() {
    return `<div class="design rg"><header class="hd"><button class="ic" data-a="dclose" aria-label="Fermer">${IC.x}</button><div class="tt"><b>Réglages</b><small>WikiUI</small></div></header>
      <div class="dbody">${rsec("tags", "Étiquettes", tagsMgmtHTML)}${rsec("themes", "Thèmes", themesHTML)}${rsec("ui", "Interface", interfaceHTML)}${rsec("cards", "Affichage des cartes", cardsHTML)}</div></div>`;
  }
  /* ---------- thèmes d'après les étiquettes d'un ami (0.45) ----------
     Dans un échange, l'onglet de l'ami montre SES cartes avec SES étiquettes : WikiUI retient au passage ce qui est affiché (titre, catégorie, étiquettes), sans aucune requête.
     AMIS (wcx:amis, sur cet appareil seulement) = { nom : { at, c : { titre : [catégorie, [étiquettes]] }, t : { étiquette : couleur } } }
     AMI = ce qui est choisi dans Réglages > Thèmes : { n : ami, tags : [étiquettes], kw : [mots choisis] }. Le thème créé est un thème ordinaire. */
  let AMIS = load("amis", {}), AMI = null, amiT = 0;
  const AMIMAX = 3000, AMIN = 8; // cartes retenues par ami, amis retenus
  /* fenêtre d'échange : nom de l'ami si son onglet est ouvert, sinon "" */
  function amiTab(z) {
    const T = z.querySelector('[data-wcs-el="tabs"]'), b = T && T.children[1]; return b && /border-b-2/.test(b.className) ? amiName(z) : "";
  }
  const amiName = z => { const h = z.querySelector("h2"), a = h && h.querySelector('a[href*="/profile/"]'); return a ? a.textContent.trim() : ((h && h.textContent.match(/ avec (.+)$/)) || [])[1] || ""; };
  function amiSee(n, L) { // L : cartes lues par siteRead
    const m = AMIS[n] || { at: 0, c: {}, t: {} }; let ch = false, k = Object.keys(m.c).length;
    for (const s of L) {
      const t = s.tags.filter(x => !/^\+\d+$/.test(x.name)), o = m.c[s.t], N = t.map(x => x.name); if (!o && k >= AMIMAX) continue;
      for (const x of t) if (!m.t[x.name]) { m.t[x.name] = hexOf(x.c); ch = true; }
      if (!o || o[0] !== s.cat || o[1].join("\u0001") !== N.join("\u0001")) { if (!o) k++; m.c[s.t] = [s.cat, N]; ch = true; }
    }
    if (!ch) return; m.at = Date.now(); AMIS[n] = m;
    const A = Object.keys(AMIS).sort((x, y) => AMIS[y].at - AMIS[x].at); for (const x of A.slice(AMIN)) delete AMIS[x];
    clearTimeout(amiT); amiT = setTimeout(() => store("amis", AMIS), 600);
  }
  /* ---------- souhaits d'un ami (0.46) ----------
     Dans un échange, onglet « Mes cartes », le filtre du site « Souhaits de X » demande /api/my-collection?wishlisted_by=X : la réponse contient MES cartes que X souhaite. WikiUI la lit au passage, sans requête en plus.
     SOUH (wcx:souhaits, sur cet appareil seulement) = { ami : { at, c : { id de carte : rareté } } }. SOB : lecture en cours, page après page ; elle ne remplace la liste qu'une fois complète. */
  let SOUH = load("souhaits", {}), SOB = null;
  const SOUHPG = 50, SOUHN = 30; // cartes par page du site, amis retenus
  function absorbWish(url, json, own) { // own : lu par le bouton Relire
    const q = new URL(url, location.href).searchParams, n = q.get("wishlisted_by"), L = json && json.collection; if (!n || !Array.isArray(L)) return;
    const pg = +q.get("page") || 0, R = q.get("rarity") || "", part = !!(q.get("q") || q.get("tag_id")), key = n + "\u0001" + R, m = SOUH[n] || { at: 0, c: {} };
    const ids = {}; for (const e of L) if (e && e.card) ids[e.card.id] = rarOf(e);
    if (part) SOB = null; else if (!pg) SOB = { key, pg: 0, c: ids }; else if (SOB && SOB.key === key && (pg === SOB.pg + 1 || pg === SOB.pg)) { SOB.pg = pg; Object.assign(SOB.c, ids); } else SOB = null;
    const end = !!SOB && L.length < SOUHPG, rs = R.split(",");
    if (end) { for (const id of Object.keys(m.c)) if (!SOB.c[id] && (!R || rs.includes(m.c[id]))) delete m.c[id]; } // liste complète : les souhaits retirés disparaissent
    Object.assign(m.c, ids); m.at = Date.now(); SOUH[n] = m;
    const A = Object.keys(SOUH).sort((x, y) => SOUH[y].at - SOUH[x].at); for (const x of A.slice(SOUHN)) delete SOUH[x];
    store("souhaits", SOUH); siteDirty();
    const k = end ? Object.keys(SOB.c).length : pg * SOUHPG + L.length;
    if (!part && (end || !pg)) toast("Souhaits de " + mB(n) + (R ? " · " + R : "") + "\n" + (end ? (k ? nf(k) + " de tes cartes" : "aucune de tes cartes") : nf(k) + (own ? " cartes lues, touche Lire la suite" : " cartes lues, la suite en changeant de page")));
    if (end) SOB = null;
  }
  /* bouton Relire (0.49, Réglages > Thèmes) : le même appel que le filtre du site, une page de 50 par toucher */
  let WRT = 0, WRB = "";
  const wishNext = n => SOB && SOB.own && SOB.key === n + "\u0001" ? SOB.pg + 1 : 0;
  async function wishRead(n) {
    if (WRB || !SOUH[n]) return; const now = Date.now(); if (now < pricePauseUntil) { toast("⏸ WikiMasters demande une pause : réessaie dans " + Math.ceil((pricePauseUntil - now) / 1000) + " s."); return; } if (now - WRT < 1500) return;
    WRT = now; WRB = n; render(); const url = `/api/my-collection?sort=rarity&wishlisted_by=${encodeURIComponent(n)}&page=${wishNext(n)}&stats=0&owned_by=${encodeURIComponent(n)}`;
    try {
      const r = await nativeFetch(url, { credentials: "same-origin" }); if (r.status === 429) { const ra = +(r.headers.get("retry-after") || 0); pricePauseUntil = Date.now() + (ra > 0 && ra < 3600 ? ra : 60) * 1000; throw new Error("Trop de demandes : pause d'une minute"); }
      const j = await r.json().catch(() => null); if (!r.ok || !j || !Array.isArray(j.collection)) throw new Error("lecture impossible (" + r.status + ")");
      absorbWish(url, j, true); if (SOB) SOB.own = true;
    } catch (e) { toast("✕ Souhaits de " + mB(n) + "\n" + e.message, 4000); }
    WRB = ""; render();
  }
  const wishBy = (c, first) => c && c.id ? Object.keys(SOUH).filter(n => SOUH[n].c[c.id]).sort((a, b) => (b === first) - (a === first) || SOUH[b].at - SOUH[a].at) : [];
  const WISHI = '<svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M6 3.5h12V21l-6-4.5L6 21z"/></svg>';
  function wishPill(e, first) { const L = e && e.id ? wishBy(e.card, first) : []; return L.length ? `<div class="wsh" title="Souhaitée par ${esc(L.join(", "))}">${WISHI}<span>${esc(L[0])}</span>${L.length > 1 ? `<b>+${L.length - 1}</b>` : ""}</div>` : ""; }
  /* filtre « Souhaitées par » du panneau Affichage */
  function wishRow(v) {
    const L = Object.keys(SOUH).sort((a, b) => a.localeCompare(b, "fr")); if (!L.length) return "";
    return `<div class="hrow"><h4><i>${WISHI.replace(/"10"/g, '"16"')}</i>Souhaitées par</h4></div><div class="row wi">${L.map(n => { const on = (v.wi || []).includes(n); return `<button class="chip${on ? " on" : ""}" data-a="set" data-k="wi" data-v="${esc(n)}" aria-pressed="${on}" title="Liste lue le ${esc(dshort(SOUH[n].at))}">${esc(n)} <small>${all().filter(e => SOUH[n].c[e.card.id]).length}</small></button>`; }).join("")}</div>`;
  }
  /* mots trop généraux des catégories de Wikipédia */
  const AMISTOP = new Set("les des une aux dans pour par sur avec sans entre sous chez est son ses leur leurs qui que dont plus tres the and espece especes famille genre type ordre ensemble groupe serie forme race nom page homonymie wikimedia homme femme personne personnalite situe situee ancien ancienne francais francaise americain americaine britannique anglais anglaise allemand allemande italien italienne espagnol espagnole belge suisse canadien canadienne japonais japonaise russe france paris etats unis royaume uni nord sud est ouest siecle lien liee lies elle lui cette ces premier premiere principal principale".split(" "));
  /* mots utiles d'une catégorie : { mot simplifié : mot tel qu'écrit } ; singulier et pluriel comptent ensemble */
  const amiTok = s => { const o = {}; for (const w of String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u)) { const n = normT(w).trim(); if (n.length < 3 || AMISTOP.has(n) || AMISTOP.has(n.replace(/s$/, "")) || /^\d+$/.test(n)) continue; const x = n.length > 4 ? n.replace(/[sx]$/, "") : n; const v = /eux$|aux$|oux$/.test(w) || /[^suiao]s$/.test(w) ? w.slice(0, -1) : w; if (!o[x] || v.length < o[x].length) o[x] = v; } return o; };
  const amiTags = n => { const N = {}; for (const [, t] of Object.values((AMIS[n] || { c: {} }).c)) for (const x of t) N[x] = (N[x] || 0) + 1; return Object.entries(N).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")); };
  /* mots des cartes étiquetées, d'abord ceux qui reviennent et qui sont plus fréquents là que dans le reste de ses cartes ; my = mes cartes trouvées */
  function amiWords(n, tags) {
    const C = Object.values(AMIS[n].c).map(([c, t]) => [amiTok(c), t.some(x => tags.includes(x))]), A = C.filter(x => x[1]), W = {};
    const cnt = L => { const N = {}; for (const [w] of L) for (const x in w) { N[x] = (N[x] || 0) + 1; if (!W[x] || w[x].length < W[x].length) W[x] = w[x]; } return N; }, a = cnt(A), z = cnt(C), own = all().map(e => cardText(e.card));
    return Object.keys(a).map(x => ({ w: W[x], n: a[x], lift: (a[x] / A.length) / (z[x] / C.length) })).filter(x => x.lift >= 1.3 || A.length > C.length * .6).sort((x, y) => y.n * y.lift - x.n * x.lift || x.w.localeCompare(y.w)).slice(0, 40)
      .map(x => { const r = kwRe(x.w); x.my = r ? own.reduce((s, t) => s + (r.test(t) ? 1 : 0), 0) : 0; return x; }).sort((x, y) => (y.n > 1) - (x.n > 1) || y.n - x.n || y.my - x.my).slice(0, 24);
  }
  let AMIW = null; // mots de la sélection en cours (calculés une fois)
  function amiPick() { AMIW = AMI && AMI.tags.length ? amiWords(AMI.n, AMI.tags) : null; const M = all().length; if (AMI) AMI.kw = (AMIW || []).filter(x => x.n > 1 && x.my <= M * .15).slice(0, 8).map(x => x.w); }
  function amisHTML() {
    const S = Object.keys(SOUH).sort((x, y) => SOUH[y].at - SOUH[x].at), L = Object.keys(AMIS).sort((x, y) => AMIS[y].at - AMIS[x].at), n = AMI && AMIS[AMI.n] ? AMI.n : "";
    const head = `<h5>Souhaits de tes amis</h5><p class="sm">Dans un échange, onglet Mes cartes, touche Filtre puis Souhaits de ton ami : WikiUI retient lesquelles de tes cartes il souhaite et les marque partout. Ensuite, Relire suffit pour mettre sa liste à jour.</p>${S.length ? `<div class="wrl">${S.map(x => `<div><span><b>${esc(x)}</b><small>${nCart(Object.keys(SOUH[x].c).length)} · lu le ${esc(dshort(SOUH[x].at))}</small></span><button class="btn ghost" data-a="wishre" data-v="${esc(x)}" ${WRB ? "disabled" : ""}>${wishNext(x) ? "Lire la suite" : "Relire"}</button></div>`).join("")}</div>` : ""}<h5>D'après les étiquettes d'un ami</h5>`;
    if (!L.length) return head + `<p class="sm">Ouvre un échange avec un ami, puis son onglet : WikiUI retient ses étiquettes et t'aide à en faire un thème, pour trouver chez toi les cartes qui lui plairaient.</p>`;
    const T = n ? amiTags(n) : [], k = AMI ? AMI.kw : [];
    return head + `<div class="row">${L.map(x => `<button class="chip${x === n ? " on" : ""}" data-a="amisel" data-v="${esc(x)}" aria-pressed="${x === n}">${esc(x)}</button>`).join("")}</div>` + (!n ? "" : `<div class="amb">
      <p class="sm">${Object.keys(AMIS[n].c).length} cartes vues. Fais défiler ses pages dans un échange pour en ajouter.</p>
      ${T.length ? `<div class="row ths amt">${T.map(([t, c]) => { const on = AMI.tags.includes(t); return `<button class="chip tagc${on ? " on" : ""}" style="${tcol(AMIS[n].t[t] || "#888888")}" data-a="amitag" data-v="${esc(t)}" aria-pressed="${on}">${esc(t)}<small>${c}</small></button>`; }).join("")}</div>` : `<p class="sm">Aucune étiquette sur les cartes vues.</p>`}
      ${AMIW ? `<h5>Mots-clés proposés</h5>${AMIW.length ? `<div class="row amw">${AMIW.map(x => `<button class="chip${k.includes(x.w) ? " on" : ""}" data-a="amikw" data-v="${esc(x.w)}" aria-pressed="${k.includes(x.w)}">${esc(x.w)}<small>${nf(x.my)}</small></button>`).join("")}</div><p class="sm">Le nombre est celui de tes cartes trouvées par ce mot.</p>` : `<p class="sm">Pas de mot commun à ces cartes : choisis une autre étiquette, ou crée le thème et ajoute les mots toi-même.</p>`}
      <button class="btn" data-a="amimk">Créer le thème · ${nf(k.length ? themeCount({ kw: k }) : 0)} cartes</button>` : ""}
      <button class="btn ghost" data-a="amidel">Oublier cet ami</button></div>`);
  }
  function amiAct(a, v) {
    if (a === "amiopen") { AMI = { n: v, tags: [], kw: [] }; AMIW = null; UI.rsec = Object.assign({}, UI.rsec, { themes: true }); setTimeout(() => { const t = root.querySelector(".amb"); if (t) t.scrollIntoView({ block: "center" }); }, 80); return; }
    if (a === "amisel") { AMI = AMI && AMI.n === v ? null : { n: v, tags: [], kw: [] }; AMIW = null; return; }
    if (!AMI || !AMIS[AMI.n]) return;
    const flip = (L, x) => L.includes(x) ? L.filter(y => y !== x) : [...L, x];
    if (a === "amitag") { AMI.tags = flip(AMI.tags, v); amiPick(); }
    if (a === "amikw") AMI.kw = flip(AMI.kw, v);
    if (a === "amidel") { if (!confirm(`Oublier les cartes vues de cet ami ?\n\n${AMI.n}\n\nLes thèmes déjà créés sont gardés.`)) return; delete AMIS[AMI.n]; store("amis", AMIS); AMI = null; AMIW = null; }
    if (a === "amimk") {
      const one = AMI.tags.length === 1 ? AMI.tags[0] : "", e = (one.match(EMO) || ["🎁"])[0], nm = one.replace(EMO, "").trim();
      const t = { id: "th" + Date.now().toString(36), name: (nm ? nm + " · " + AMI.n : "Pour " + AMI.n).slice(0, 40), emo: e, color: one ? AMIS[AMI.n].t[one] : TCOLS[(UI.themes || []).length % TCOLS.length], kw: [...AMI.kw] };
      UI.themes = [...(UI.themes || []), t]; saveUI(); THK = null; AMI = null; AMIW = null; THEDIT = t.id; toast("Thème créé : " + mTheme(t) + "\n" + nf(themeCount(t)) + " de tes cartes");
    }
  }
  /* ---------- la Navbar : barre du bas des pages de WikiMasters (0.49, réunie en 0.57) ----------
     Une seule barre, ✕ toujours au bout côté pouce. data-wcs-ov sur <html> = panneau ouvert (☰ ou « Aller à ») : loupe et sélection s'effacent, › glisse à leur place, ☰ devient ✕. Transitions en CSS seul. Celle d'une carte : 13-fiche-nav.js, même forme.
     Recherche, ☑ et ☰ en bas, comme dans Ma collection, sur toute page du site qui a un champ de recherche : Collection, Collection Globale, Marché (Parcourir), choix des cartes d'un échange. Téléphone seulement.
     C'est le VRAI bloc de recherche et de filtres du site : rien n'est déplacé dans la page, le CSS le range en dernier (order) et le colle en bas (sticky). ☰ (à nous, BARH) montre ou cache ses filtres.
     data-wcs-dk sur <html> = barre posée, data-wcs-bo = filtres ouverts ; data-wcs-d = rôle de chaque élément :
       page (conteneur), dock (le bloc), row (rangée intermédiaire, effacée : display contents), q (le champ), go (Rechercher), opt (filtres), wb (wikibidous offerts, toujours visibles), sel (Sélectionner), menu (liste ouverte, vers le haut).
     data-wcs-fx sur <html> = barre fixe à l'écran (position fixed), donc immobile quand on tire la page ou qu'elle rebondit. Pour ça, aucun bloc autour d'elle ne doit avoir de transform (dockFix) ; sinon, et dans un échange, elle reste collée en bas (sticky).
     Bloc non reconnu = page laissée comme avant. */
  /* élément à nous posé dans une page du site, avec les mêmes écouteurs que #wcx ; ses gestes ne remontent pas au site */
  const SITEH = [];
  function siteHost(cls) {
    let h = SITEH.find(x => x._c === cls); if (h) return h; h = hote(); h._c = cls; SITEH.push(h); return h;
  }
  let BARH = null, DOCK = null; // DOCK : { S : zone qui défile, D : bloc, bar : barre de sélection du site, y0 }
  const dockSaisie = () => !!DOCK && DOCK.D.contains(document.activeElement) && !document.activeElement.closest(".wcx-dk"); // on écrit ou on choisit dans la barre (☰ seul ne compte pas)
  const dockOpen = on => { document.documentElement.toggleAttribute("data-wcs-bo", !!on); if (DOCK) { DOCK.y0 = DOCK.S.scrollTop; dockBtn(); dockCale(); dockListe(); } };
  /* barre fixe : le bloc que le site fait glisser (tirer pour actualiser : transform translateY dans son style) glisse par « top » à la place, au même rythme ; les autres transform et animations autour de la barre sont coupés */
  let PULL = null; const PULLO = new MutationObserver(() => dockPull());
  function dockPull() {
    if (!PULL) return; const t = (PULL.style.transform.match(/translate(?:Y|3d)?\(([^)]*)\)/) || [])[1] || "0", y = parseFloat(/,/.test(t) ? t.split(",")[1] : t) || 0, tr = (PULL.style.transition.match(/^(?:transform|all)\s+(.+)$/) || [])[1];
    const a = y ? y + "px" : "0px", b = tr ? "top " + tr : "none"; if (PULL.style.getPropertyValue("--wcs-pull") !== a) PULL.style.setProperty("--wcs-pull", a); if (PULL.style.getPropertyValue("--wcs-pullt") !== b) PULL.style.setProperty("--wcs-pullt", b); jokCale();
  }
  function dockUnfix() { PULLO.disconnect(); if (PULL) { PULL.style.removeProperty("--wcs-pull"); PULL.style.removeProperty("--wcs-pullt"); } PULL = null; document.documentElement.removeAttribute("data-wcs-fx"); for (const x of document.querySelectorAll("[data-wcs-nt]")) x.removeAttribute("data-wcs-nt"); }
  function dockFix(S, D) {
    const cale = c => c.transform !== "none" || /transform|filter/.test(c.willChange) || c.filter !== "none" || (c.perspective || "none") !== "none", de = document.documentElement; let pl = null; const nt = [];
    for (let e = S; e && e !== de; e = e.parentElement) if (cale(getComputedStyle(e))) return dockUnfix();
    for (let e = D.parentElement; e && e !== S; e = e.parentElement) if (/translate/.test(e.style.transform)) pl = e; else if (e.hasAttribute("data-wcs-nt") || cale(getComputedStyle(e))) nt.push(e);
    if (pl !== PULL) { dockUnfix(); PULL = pl; if (pl) { dockPull(); PULLO.observe(pl, { attributes: true, attributeFilter: ["style"] }); } }
    if (pl && pl.getAttribute("data-wcs-nt") !== "pull") pl.setAttribute("data-wcs-nt", "pull"); for (const e of nt) if (!e.hasAttribute("data-wcs-nt")) e.setAttribute("data-wcs-nt", "");
    if (!de.hasAttribute("data-wcs-fx")) de.setAttribute("data-wcs-fx", "");
  }
  /* recherche repliée en loupe (barre avec pages) : c'est le vrai champ du site, rétréci ; le toucher l'ouvre sur toute la barre (data-wcs-q), ✕ rend la barre. data-wcs-qa : une recherche est active */
  const dockQ = () => { const de = document.documentElement; return de.hasAttribute("data-wcs-pg") && de.hasAttribute("data-wcs-q"); };
  function dockQset(on) { document.documentElement.toggleAttribute("data-wcs-q", !!on); if (on) { dockOpen(false); alSet(false); } else if (DOCK && DOCK.D.contains(document.activeElement)) document.activeElement.blur(); if (DOCK) dockBtn(); }
  document.addEventListener("focusin", ev => { if (DOCK && document.documentElement.hasAttribute("data-wcs-pg") && ev.target.tagName === "INPUT" && ev.target.closest('[data-wcs-d="q"]')) dockQset(true); }, true);
  /* « Aller à » (groupes d'une vue) : premier toucher sur le numéro = notre liste ; liste ouverte, ou vue sans groupes = le bouton « Aller à la page… » du site */
  const alSet = on => { document.documentElement.toggleAttribute("data-wcs-al", !!on); dockBtn(); };
  document.addEventListener("click", ev => { const x = ev.target.closest && ev.target.closest("[data-wcs-np]"), de = document.documentElement; if (!x || !DOCK || x.tagName !== "BUTTON") return; if (de.hasAttribute("data-wcs-al") || !de.hasAttribute("data-wcs-wg")) { alSet(false); return; } ev.preventDefault(); ev.stopImmediatePropagation(); haptic(); dockOpen(false); alSet(true); }, true);
  /* largeur des cartes dans ☰ (Marché, Collection Globale, échange) ; dans la Collection, elle est dans le panneau de WikiUI */
  let DCOL = null;
  function dockCols(k) {
    if (k === "collection") { if (DCOL) DCOL.remove(); return; }
    if (!DCOL) DCOL = hote();
    const n = siteCols(k), h = `<span>Cartes par ligne</span><div class="dens">${[1, 2, 3, 4].map(c => `<button class="${n === c ? "on" : ""}" data-a="sitecols" data-v="${c}" aria-label="${c} par ligne" aria-pressed="${n === c}">${IC.dens(c)}</button>`).join("")}</div>`;
    if (DCOL.className !== "wcx-in wcx-dc") DCOL.className = "wcx-in wcx-dc"; if (DCOL._h !== h) { DCOL._h = h; DCOL.innerHTML = h; } if (DCOL.parentNode !== DOCK.D) DOCK.D.appendChild(DCOL);
  }
  /* pages : la vraie rangée ‹ Page 1 / 202 › du site, posée dans la barre (data-wcs-pp : bas = celle qu'on garde, non = masquée). Une seule page : aucune. Seulement quand la barre est fixe ; sinon elles restent où le site les met. */
  function dockPages(z) {
    const de = document.documentElement, L = z && de.hasAttribute("data-wcs-fx") ? [...z.querySelectorAll('[data-wcs-el^="pager"]')] : [], i = z && DOCK && DOCK.D.querySelector('[data-wcs-d="q"]'), v = i && (i.tagName === "INPUT" ? i : i.querySelector("input")); if (L.length && L[0].querySelector("input") && L[0].hasAttribute("data-wcs-pp")) return; // saisie d'un numéro de page par le site
    const m = L.length && L[0].textContent.replace(/\s/g, "").match(/Page(\d+)\/(\d+)/), bas = m && (+m[2] > 1 || de.hasAttribute("data-wcs-wg")) ? L[0] : null;
    for (const x of document.querySelectorAll("[data-wcs-pp]")) if (!m || !L.includes(x)) x.removeAttribute("data-wcs-pp");
    if (m) for (const x of L) { const v = x === bas ? "bas" : "non"; if (x.getAttribute("data-wcs-pp") !== v) x.setAttribute("data-wcs-pp", v); }
    const qa = !!(v && v.value.trim()); if (de.hasAttribute("data-wcs-qa") !== qa) de.toggleAttribute("data-wcs-qa", qa);
    const nb = bas && [...bas.children].find(x => /^Page/.test(x.textContent.trim())); if (nb && nb.getAttribute("data-wcs-np") !== m[1] + " / " + m[2]) nb.setAttribute("data-wcs-np", m[1] + " / " + m[2]);
    for (const x of document.querySelectorAll("[data-wcs-np]")) if (x !== nb) x.removeAttribute("data-wcs-np");
    if (de.hasAttribute("data-wcs-pg") !== !!bas) de.toggleAttribute("data-wcs-pg", !!bas);
  }
  function dockOff() {
    selOff(); if (!TOPF || !TOPF.isConnected) dockUnfix(); dockPages(null); mbOff(); if (DCOL) DCOL.remove(); for (const a of ["q", "qa", "al", "ov"]) document.documentElement.removeAttribute("data-wcs-" + a);
    if (BARH) BARH.remove(); if (DOCK) for (const v of ["--wcs-db", "--wcs-dh"]) DOCK.S.style.removeProperty(v); DOCK = null;
    const de = document.documentElement; if (!de.hasAttribute("data-wcs-dk")) return;
    de.removeAttribute("data-wcs-dk"); de.removeAttribute("data-wcs-bo"); for (const x of document.querySelectorAll("[data-wcs-d]")) x.removeAttribute("data-wcs-d"); dockListe(); de.style.removeProperty("--wcs-lb");
  }
  /* Ventes, Enchères, Gagnées, Historique (0.53) : le site n'y a pas de recherche. MB = la nôtre, de même forme que la sienne pour servir de barre du bas ; elle cache les cartes affichées dont le titre ne correspond pas, sans rien demander */
  let MB = null;
  function mbPut(z) {
    const t = z.querySelector('[data-wcs-el="titre"]'), P = t && t.parentNode, V = P && [...P.querySelectorAll('[data-wcs-el="vente"]')]; if (!P || !V.length) return null;
    if (!MB) { MB = document.createElement("div"); MB.className = "wcx-mb"; MB.innerHTML = '<div class="relative"><input type="search" placeholder="Rechercher une carte…" aria-label="Filtrer les cartes affichées par titre" autocomplete="off"></div><button type="button" disabled hidden>Rechercher</button>'; const i = MB.querySelector("input"); for (const n of ["input", "change", "keydown", "keyup", "click"]) MB.addEventListener(n, ev => { if (!ev.target.closest(".wcx-in")) ev.stopPropagation(); if (n === "input") mbFiltre(P0()); if (n === "keydown" && ev.key === "Enter") i.blur(); }); }
    if (MB.parentNode !== P) { MB.querySelector("input").value = ""; P.appendChild(MB); } const o = [...P.querySelector('[data-wcs-el="tabs"]')?.children || []].findIndex(x => /border-b-2/.test(x.className)); if (MB._o !== o) { MB._o = o; MB.querySelector("input").value = ""; } // un onglet, une recherche
    mbFiltre(P); return MB.querySelector("input");
  }
  const P0 = () => MB && MB.parentNode;
  function mbFiltre(P) { if (!P) return; const q = norm(MB.querySelector("input").value.trim()); for (const a of P.querySelectorAll('[data-wcs-el="vente"]')) { const h = [...a.querySelectorAll("h3")].find(x => !x.closest(".wcx-in")), non = !!(q && h && !norm(h.textContent).includes(q)), c = a.parentNode; if (c.hasAttribute("data-wcs-nf") !== non) c.toggleAttribute("data-wcs-nf", non); } }
  function mbOff() { if (MB && MB.isConnected) MB.remove(); for (const x of document.querySelectorAll("[data-wcs-nf]")) x.removeAttribute("data-wcs-nf"); }
  /* repère le bloc ; null s'il n'a pas la forme attendue */
  function dockFind(k, z) {
    if (innerWidth >= 500 || !["collection", "globale", "marche", "echange"].includes(k)) return null;
    const i = [...z.querySelectorAll('input[placeholder^="Rechercher"]')].find(x => !x.closest(".wcx-in,.wcx-mb")) || (k === "marche" ? mbPut(z) : null); if (!i) { mbOff(); return null; } if (!i.closest(".wcx-mb")) mbOff();
    const S = topScroll(i.parentNode, z); if (!S) return null;
    const t = k !== "echange" && z.querySelector('[data-wcs-el="titre"]'), P = k === "echange" ? [...S.children].find(x => x.contains(i)) : t && t.parentNode, D = P && P !== i && [...P.children].find(x => x.contains(i));
    if (!D || D === i || P.children.length < 2 || !D.querySelector("button,select") || D.querySelector('h1,h2,[class*="glow-"]')) return null;
    return { S, P, D, i, sel: t && t.querySelector('[data-wcs-el="sel"]') };
  }
  function dockScan(k, z) {
    const F = dockFind(k, z); if (!F) return dockOff();
    const { S, P, D, i } = F, M = new Map([[P, "page"], [D, "dock"]]), q = i.parentNode !== D && i.parentNode.classList.contains("relative") ? i.parentNode : i, R = [D], tx = x => x.textContent.trim();
    if (F.sel) M.set(F.sel, "sel"); M.set(q, "q");
    for (let e = q.parentNode; e !== D; e = e.parentNode) { M.set(e, "row"); R.push(e); }
    for (const r of R) for (const x of r.children) if (!M.has(x) && !x.classList.contains("wcx-in")) {
      if ([x, ...x.querySelectorAll("span,p,label,h3,h4")].some(y => /^Wikibidous que /.test(tx(y)))) M.set(x, "wb");
      else if (x.tagName === "BUTTON" && tx(x) === "Rechercher") M.set(x, "go");
      else if (/^(BUTTON|SELECT)$/.test(x.tagName) || x.querySelector("button,select")) M.set(x, "opt");
    }
    for (const b of D.querySelectorAll("button")) { const m = b.nextElementSibling; if (m && !m.closest(".wcx-in") && !M.has(m) && m.tagName !== "BUTTON" && m.querySelector("button,[role=option],li") && getComputedStyle(m).position === "absolute") M.set(m, "menu"); } // liste ouverte
    for (const x of document.querySelectorAll("[data-wcs-d]")) if (!M.has(x)) x.removeAttribute("data-wcs-d");
    for (const [x, v] of M) if (x.getAttribute("data-wcs-d") !== v) x.setAttribute("data-wcs-d", v);
    const de = document.documentElement; if (!de.hasAttribute("data-wcs-dk")) de.setAttribute("data-wcs-dk", "");
    if (!BARH) BARH = hote();
    if (DOCK && DOCK.S !== S) { for (const v of ["--wcs-db", "--wcs-dh"]) DOCK.S.style.removeProperty(v); de.removeAttribute("data-wcs-bo"); }
    DOCK = { S, D, P, bar: k === "echange" || document.documentElement.matches("[data-wcs-sb],[data-wcs-fx][data-wcs-sm]") ? null : document.querySelector('[data-wcs-el="selbar"]'), pan: k === "echange", y0: DOCK && DOCK.S === S ? DOCK.y0 : S.scrollTop };
    if (k === "echange" && !TOPF) dockUnfix(); else if (k !== "echange") dockFix(S, D); dockPages(z); dockCols(k);
    if (!S._wcd) { S._wcd = 1; S.addEventListener("scroll", () => { if (DOCK && DOCK.S === S && de.hasAttribute("data-wcs-bo") && Math.abs(S.scrollTop - DOCK.y0) > 60 && !dockSaisie()) dockOpen(false); if (DOCK && DOCK.S === S && Math.abs(S.scrollTop - DOCK.y0) > 60) { alSet(false); if (de.hasAttribute("data-wcs-q") && !dockSaisie()) dockQset(false); } }, { passive: true }); } // on repart voir les cartes : les filtres se referment
    dockBtn(!!F.sel); if (BARH.parentNode !== D) D.appendChild(BARH); dockCale(); dockListe(); selScan(F.sel);
  }
  /* sélection (0.51) : une seule barre. Celle du site prend la place de la nôtre : nombre, Page, Actions, ✕. Ce sont ses VRAIS boutons, mis en forme par le CSS (data-wcs-s) ; à nous, seulement le nombre et « Actions », qui montre les autres au-dessus (data-wcs-sa), par deux : étiquettes, favoris, puis page et Défausser (0.51.1 ; « Désélectionner la page » remplace « Tout sélectionner » quand toute la page est prise).
     data-wcs-sm = mode Sélectionner ; data-wcs-sb = barre reconnue. Un bouton inconnu ou autre chose dedans (liste, champ) : barre du site laissée telle quelle, posée au-dessus de la nôtre (data-wcs-su). */
  const SELX = /^((Tout )?(dé)?sélectionner|Étiqueter|Retirer|Mettre en favori|Ajouter|Défausser)/i;
  function selScan(sel) {
    const de = document.documentElement, on = !!sel && /^Quitter/.test(sel.textContent.trim()), bar = on && de.hasAttribute("data-wcs-fx") ? document.querySelector('[data-wcs-el="selbar"]') : null; if (de.hasAttribute("data-wcs-sm") !== on) de.toggleAttribute("data-wcs-sm", on);
    const B = bar ? [...bar.querySelectorAll("button")].filter(x => !x.closest(".wcx-in")) : [], N = bar && [...bar.childNodes].filter(x => !(x.classList && x.classList.contains("wcx-in"))).map(x => x.textContent).join(" ").match(/(\d[\d\s\u202f]*)cartes? sélectionnée/);
    if (!N || B.length < 2 || !B.every(b => SELX.test(b.textContent.trim() || b.getAttribute("aria-label") || "")) || bar.querySelector("input,select,textarea,[role=listbox],[role=menu],[role=dialog]")) { selOff(on); if (de.hasAttribute("data-wcs-su") !== !!bar) de.toggleAttribute("data-wcs-su", !!bar); return; }
    de.removeAttribute("data-wcs-su");
    const M = new Map([[bar, "bar"]]); for (const b of B) { const t = b.textContent.trim() || b.getAttribute("aria-label"); M.set(b, /sélectionner/i.test(t) ? "page" : /^Défausser/i.test(t) ? "dz" : /favori/i.test(t) ? "fav" : "act"); if (/^Tout sél/i.test(t) || !/sélectionner/i.test(t)) b.removeAttribute("data-wcs-on"); else if (!b.hasAttribute("data-wcs-on")) b.setAttribute("data-wcs-on", ""); for (let e = b.parentNode; e !== bar; e = e.parentNode) M.set(e, "row"); }
    for (const e of bar.querySelectorAll("*")) if (!M.has(e) && !e.closest(".wcx-in") && M.has(e.parentNode) && !B.includes(e.parentNode)) M.set(e, "txt");
    for (const x of document.querySelectorAll("[data-wcs-s]")) if (!M.has(x)) x.removeAttribute("data-wcs-s"); for (const [x, v] of M) if (x.getAttribute("data-wcs-s") !== v) x.setAttribute("data-wcs-s", v);
    if (!de.hasAttribute("data-wcs-sb")) { de.setAttribute("data-wcs-sb", ""); dockOpen(false); alSet(false); de.removeAttribute("data-wcs-q"); DOCK.bar = null; dockCale(); }
    const hid = [...document.querySelectorAll("[data-wcs-gf]")].filter(x => x.querySelector(':scope>[class*="ring-4"]')).length, h = siteHost("wcx-sa"), n = +N[1].replace(/\D/g, ""), o = de.hasAttribute("data-wcs-sa"), t = `<i class="br"></i><span class="sn"><b>${nf(n)}</b> ${hid ? `dont ${nf(hid)} repliée${hid > 1 ? "s" : ""}` : `choisie${n > 1 ? "s" : ""}`}</span><button class="btn" data-a="siteacts" aria-label="Actions" title="Actions" aria-expanded="${o}">${IC.acts}</button>${wvReste(n)}${n && WCS && WCS.k === "collection" ? `<button class="btn ghost vt fp" data-a="wvq">₩ Ajouter à la file de prix</button>` : ""}`; h.className = "wcx-in wcx-sa"; if (h._h !== t) { h._h = t; h.innerHTML = t; } if (h.parentNode !== bar) bar.appendChild(h);
    const y = DOCK.D.getBoundingClientRect().bottom, v = parseFloat(de.style.getPropertyValue("--wcs-sb")) || 0, d = Math.round(bar.getBoundingClientRect().bottom - y); if (Math.abs(d) > 1) de.style.setProperty("--wcs-sb", v + d + "px"); // même place que notre barre
  }
  function selOff(on) { const de = document.documentElement; if (!on) for (const a of ["sm", "su"]) de.removeAttribute("data-wcs-" + a); if (!de.hasAttribute("data-wcs-sb")) return; for (const a of ["sb", "sa"]) de.removeAttribute("data-wcs-" + a); siteHost("wcx-sa").remove(); for (const x of document.querySelectorAll("[data-wcs-s]")) x.removeAttribute("data-wcs-s"); }
  /* ✕ d'une fenêtre du site (0.51) : son vrai bouton Fermer, en bas, côté pouce ; --wcs-xb corrige sa hauteur d'après sa vraie place */
  function croixCale(p, x, foot) {
    if (!x || innerWidth >= 500) return; const f = foot && foot.querySelector("button"), y = f ? f.getBoundingClientRect().bottom : p.getBoundingClientRect().bottom - 14; if (p.getAnimations({ subtree: false }).length) return;
    const r = x.getBoundingClientRect(), o = parseFloat(x.style.getPropertyValue("--wcs-xb")) || 0, d = Math.round(r.bottom - y); if (Math.abs(d) > 1) x.style.setProperty("--wcs-xb", o + d + "px");
  }
  /* liste d'étiquettes ou de tri ouverte : le site l'accroche à <body>, sous son bouton, donc sous son menu ; on la cale au-dessus de la barre (repère data-wcs-ls), seulement si elle appartient à un bouton de la barre */
  function dockListe() {
    for (const u of document.querySelectorAll("body>ul[role=listbox]")) { const b = document.getElementById(u.getAttribute("aria-labelledby") || ""), on = !!(b && DOCK && DOCK.D.contains(b)); if (u.hasAttribute("data-wcs-ls") !== on) u.toggleAttribute("data-wcs-ls", on); }
    if (DOCK) { const h = Math.round(innerHeight - DOCK.D.getBoundingClientRect().top + 6) + "px", s = document.documentElement.style; if (s.getPropertyValue("--wcs-lb") !== h) s.setProperty("--wcs-lb", h); }
  }
  /* un filtre du site est actif : ☰ doré */
  function dockActive() {
    const D = DOCK.D; if (document.documentElement.hasAttribute("data-wcs-ow")) return !!(UI.wv && UI.wv.d); // Collection : nos filtres
    return !!D.querySelector('[data-wcs-r]:not([class*="opacity-50"]),[aria-label="Retirer le filtre"]') || [...D.querySelectorAll("button")].some(b => { const t = b.textContent.trim(); return b.getAttribute("aria-label") === "Filtrer par étiquette" ? t !== "Toutes les étiquettes" : t === "Liste de souhaits" && !/opacity-[57]0/.test(b.className.replace(/hover:\S+/g, "")); });
  }
  function dockBtn(sel) {
    if (!BARH || !DOCK) return; if (sel != null) BARH.toggleAttribute("data-sel", sel);
    const de = document.documentElement, q = dockQ(), al = de.hasAttribute("data-wcs-al"), o = al || de.hasAttribute("data-wcs-bo") || !!(WBACK && sheet), a = dockActive();
    if (!BARH.firstChild) BARH.innerHTML = `<button class="ic" data-a="sitedock"><i>${IC.menu}</i><i>${IC.x}</i></button>`; const b = BARH.firstChild, on = a && !o && !q;
    BARH.className = "wcx-in wcx-dk" + (lefty() ? " lefty" : ""); BARH.toggleAttribute("data-x", o || q); if (b.classList.contains("on") !== on) b.classList.toggle("on", on);
    topAttr(b, "aria-expanded", String(o)); topAttr(b, "aria-label", q ? "Fermer la recherche" : al ? "Fermer Aller à" : o ? "Fermer les filtres" : "Tri et filtres" + (a ? ", un filtre est actif" : "")); if (de.hasAttribute("data-wcs-ov") !== o) de.toggleAttribute("data-wcs-ov", o);
  }
  /* hauteur : au-dessus de la barre du bas du site, de sa barre de sélection ou du clavier ; corrigée d'après la vraie place de la barre */
  function dockCale() {
    if (!DOCK || !DOCK.D.isConnected) return; const { S, D, P, bar, pan } = DOCK, pb = parseFloat(getComputedStyle(S).paddingBottom) || 0, H = Math.max(0, Math.floor(S.clientHeight - pb - (P.getBoundingClientRect().top - S.getBoundingClientRect().top + S.scrollTop))) + "px";
    const fx = document.documentElement.hasAttribute("data-wcs-fx"), glisse = PULL && (parseFloat(PULL.style.getPropertyValue("--wcs-pull")) || PULL.getBoundingClientRect().top - S.getBoundingClientRect().top + S.scrollTop > (parseFloat(getComputedStyle(S).paddingTop) || 0) + 1);
    if (!glisse && S.style.getPropertyValue("--wcs-dh") !== H) S.style.setProperty("--wcs-dh", H); // peu de cartes : la page garde la hauteur de l'écran, la barre reste en bas
    const mx = S.scrollHeight - S.clientHeight; if (!fx && mx > 160 && S.scrollTop > mx - 160) return; // tout en bas, elle est à sa place dans la page
    const nav = !pan && [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6), r = bar && bar.getBoundingClientRect(), v = window.visualViewport, kb = v && innerHeight - v.height - v.offsetTop > 60 ? v.offsetTop + v.height : innerHeight;
    const y = Math.min(nav ? nav[1].top : innerHeight, r && r.height ? r.top : innerHeight, S.getBoundingClientRect().bottom, kb) - 8, o = parseFloat(S.style.getPropertyValue("--wcs-db")) || 0, d = Math.round(D.getBoundingClientRect().bottom - y);
    if (Math.abs(d) > 1) S.style.setProperty("--wcs-db", Math.max(-pb, o + d) + "px");
  }
  try { for (const n of ["resize", "scroll"]) window.visualViewport.addEventListener(n, () => dockCale()); } catch (_) {}
  /* ---------- page d'une enchère du site, /marketplace/{id} (0.54) ----------
     Même structure que la fiche : colonnes, notre carte, barre d'action (la même que dans la fiche), puis les vrais blocs de prix et de mise du site, et la barre de retour (13-fiche-nav.js).
     data-wcs-ec sur <html> ; data-wcs-ep = rôle d'un élément : page, back, h1, wiki, vend, info, mise, hist. data-wcs-f = mk / wish / carte / vu, comme dans la fiche.
     0.57 : un seul bloc : Vendu par, Mise de départ s'il n'y a pas de mise, Temps restant, puis les mises lues dans l'historique du site (la plus haute = prix actuel).
     « Miser » n'est jamais déplacé ni touché. Ce qui n'est pas reconnu reste tel quel (jamais vu : sa propre enchère, enchère où l'on mène, enchère terminée). */
  /* historique des mises, lu dans la page ; null si une seule ligne n'est pas comprise : la page garde alors ses deux blocs */
  function enchMises(m, evite) {
    const tx = x => x.textContent.replace(/\s+/g, " ").trim(), D = /\d{1,2}(?:er)? \S+ (?:\d{4} )?à \d{1,2}[:h]\d{2}/, h = [...m.querySelectorAll("h2,h3,h4,p,div")].filter(x => !x.closest(".wcx-in") && /^Historique des mises ?\(\d+\)$/.test(tx(x))).pop(); if (!h) return null;
    const n = +tx(h).match(/\((\d+)\)/)[1]; let B = h.parentNode; if (evite.some(x => x && B.contains(x))) return null; if (!n) return { B, L: [] };
    const dates = [...B.querySelectorAll("*")].filter(x => !x.closest(".wcx-in") && D.test(tx(x)) && ![...x.children].some(c => D.test(tx(c)))); if (dates.length !== n) return null; const L = [];
    for (const d of dates) { let r = d; while (r.parentNode !== B && !r.parentNode.contains(h) && dates.filter(x => r.parentNode.contains(x)).length === 1) r = r.parentNode;
      const T = []; for (const w = document.createTreeWalker(r, 4); w.nextNode();) { const t = w.currentNode.data.replace(/\s+/g, " ").trim(); if (t && !d.contains(w.currentNode)) T.push(t); } const p = T.filter(t => /^\d[\d\s]*( ?(wb|w|wikibidous))?$/i.test(t)).pop(), nom = T[0]; if (!p || !nom || nom === p) return null; const a = r.querySelector('a[href^="/profile/"]'); L.push({ nom, d: tx(d).match(D)[0], p: +p.replace(/\D/g, ""), u: a && a.getAttribute("href") }); }
    return { B, L: L.sort((a, b) => b.p - a.p) };
  }
  function enchBloc(m, info, vend, mise, M, pose, tp) {
    const E = siteHost("wcx-eh"), V = siteHost("wcx-ev"), non = () => { for (const x of [E, V]) if (x.isConnected) x.remove(); }, tx = x => x.textContent.replace(/\s+/g, " ").trim(), H = info && tp && info.contains(tp) && enchMises(m, [info, vend, mise]), v = vend && tx(vend).match(/^(?:Mis en vente|Vendu) par (.+)$/); if (!H || !v) return non();
    const ligne = x => { while (x !== info && tx(x).length < 15) x = x.parentNode; return x === info ? null : x; }, R = [ligne(tp)]; if (!R[0]) return non(); // rangée du temps restant, gardée telle quelle
    if (!H.L.length) { const d = [...info.querySelectorAll("p,span,div")].filter(x => tx(x) === "Mise de départ").pop(), l = d && ligne(d); if (!l || l.contains(R[0]) || R[0].contains(l)) return non(); R.unshift(l); }
    for (const x of R) { pose(x, "col"); for (let e = x.parentNode; e !== info; e = e.parentNode) pose(e, "plat"); }
    for (const e of [info, ...info.querySelectorAll("*")]) if (e === info || M.get(e) === "plat") for (const x of e.children) if (!M.has(x) && !x.classList.contains("wcx-in")) pose(x, "cache");
    pose(H.B, "hist"); M.set(vend, "cache"); const a = vend.querySelector('a[href^="/profile/"]'), lien = (n, u) => u ? `<a href="${esc(u)}">${esc(n)}</a>` : esc(n), met = (X, c, h) => { X.className = "wcx-in " + c; if (X._h !== h) { X._h = h; X.innerHTML = h; } if (X.parentNode !== info) info.appendChild(X); };
    met(V, "wcx-ev", `<span>Vendu par</span><b>${lien(v[1], a && a.getAttribute("href"))}</b>`); if (!H.L.length) { if (E.isConnected) E.remove(); return; }
    met(E, "wcx-eh", H.L.map((x, i) => `<div${i ? "" : ' class="on"'}><span class="n">${lien(x.nom, x.u)}</span><small>${esc(x.d)}</small><b>${nf(x.p)} W</b></div>`).join(""));
  }
  let ENCH = null; // { P : conteneur commun, w : colonne de la carte, el : la carte, id }
  const enchId = () => (location.pathname.match(/^\/marketplace\/([^/]+)\/?$/) || [])[1] || "";
  function enchOff() {
    const de = document.documentElement; if (!ENCH && !de.hasAttribute("data-wcs-ec")) return; de.removeAttribute("data-wcs-ec"); const el = ENCH && ENCH.el; ENCH = null; siteHost("wcx-eh").remove(); siteHost("wcx-ev").remove();
    for (const x of document.querySelectorAll('[data-wcs-ep="info"],[data-wcs-ep="mise"]')) x.style.removeProperty("--ecg");
    for (const a of ["ep", "ew"]) for (const x of document.querySelectorAll(`[data-wcs-${a}]`)) x.removeAttribute("data-wcs-" + a);
    if (!WCSF) { for (const x of document.querySelectorAll("[data-wcs-f]")) x.removeAttribute("data-wcs-f"); if (PKP && PKP.fi) pkFiche(null); ficheBarreOff(); }
    if (el && el.isConnected) { const d = el.querySelector(":scope>.wcx-in"); if (d) d.remove(); el.removeAttribute("data-wcs-card"); delete el._wcs; }
  }
  /* ventes affichées sur le Marché, dans leur ordre : elles servent à ‹ › (gardées dans cet onglet seulement) */
  function ventesVues() {
    if (!WCS || WCS.k !== "marche") return; const L = [...new Set([...WCS.z.querySelectorAll('a[data-wcs-el="vente"]')].map(a => a.getAttribute("href")))]; if (!L.length) return;
    try { const j = JSON.stringify(L); if (sessionStorage.getItem("wcx:ventes") !== j) sessionStorage.setItem("wcx:ventes", j); } catch (_) {}
  }
  function enchScan(full) {
    ventesVues(); const id = !UI.off && enchId(), m = id && document.querySelector("main"); if (!m) return enchOff(); if (fichePanel()) return;
    const hs = [...m.querySelectorAll("h3")].find(x => !x.closest(".wcx-in") && x.closest('[class*="glow-"]')), el = hs && hs.closest('[class*="glow-"]'), h1 = m.querySelector("h1"), s = el && siteRead(el); if (!s || !h1 || h1.textContent.replace(/[^\p{L}\p{N})!?.»"]+$/u, "").trim() !== s.t.replace(/[^\p{L}\p{N})!?.»"]+$/u, "").trim()) return enchOff(); // la page a changé d'adresse mais montre encore la liste : on attend
    if (!document.getElementById("wcx-site")) siteStyle(); if (full) WCSix = null;
    let P = el.parentNode; while (P !== m && !P.contains(h1)) P = P.parentNode;
    let c = el; while (c.parentNode !== P && [...c.parentNode.children].filter(x => !x.classList.contains("wcx-in")).length < 2) c = c.parentNode;
    if (ENCH && (ENCH.el !== el || ENCH.id !== id)) enchOff(); ENCH = { P, w: c.parentNode, el, id };
    const tx = x => x.textContent.replace(/\s+/g, " ").trim(), hors = x => !x.closest(".wcx-in,[data-wcs-card]"), Q = q => [...m.querySelectorAll(q)].filter(hors), M = new Map(), F = new Map(), pose = (x, v, N) => { if (x && !(N || M).has(x)) (N || M).set(x, v); };
    pose(P, "page"); pose(Q("a,button").find(x => /^←?\s*Retour au marché$/.test(tx(x))), "back"); pose(Q("a,button").find(x => /^Signaler l.image$/.test(tx(x))), "sig", F); pose(h1, "h1");
    const wk = Q('a[href*="wikipedia.org"]').find(x => /\/wiki\//.test(x.href)); if (wk && !tx(wk)) pose(wk, "wiki");
    const v = Q("p,div,span").filter(x => /^(Mis en vente|Vendu) par /.test(tx(x)) && tx(x).length < 80).pop(); pose(v, "vend");
    for (const f of Q(".card-frame")) { if (f.parentElement.closest(".card-frame") || f.contains(el)) continue; const t = tx(f); if (f.querySelector('input[aria-label="Montant de la mise"]') || /Votre solde/.test(t)) pose(f, "mise"); else if (/Temps restant/.test(t)) pose(f, "info"); }
    const mk = Q("button,a").find(x => x.querySelector("svg.lucide-chart-line") || /Vue du marché/.test((x.getAttribute("aria-label") || "") + x.title + tx(x))), ws = wishSite(m), cr = credSite(m); pose(mk, "mk", F); pose(ws, "wish", F); if (cr) pose(cr.el, "vu", F); pose(el.parentNode, "carte", F);
    const tp = Q("p,span,div").filter(x => tx(x) === "Temps restant").pop(); if (tp) siteMark(tp.parentNode, "fin"); // compte à rebours : ne relance pas l'habillage chaque seconde
    { const el = k => ([...M].find(([, v]) => v === k) || [])[0], mi = el("mise"), b = mi && [...mi.querySelectorAll("button")].find(x => /^Miser/.test(tx(x))); enchBloc(m, el("info"), el("vend"), mi, M, pose, tp); if (b && b.parentNode !== mi && b.parentNode.querySelector("input")) pose(b.parentNode, "mrow"); }
    for (const [a, N] of [["ep", M], ["f", F]]) { for (const x of m.querySelectorAll(`[data-wcs-${a}]`)) if (!N.has(x)) x.removeAttribute("data-wcs-" + a); for (const [x, k] of N) topAttr(x, "data-wcs-" + a, k); }
    for (const x of m.querySelectorAll("[data-wcs-ew]")) if (x !== ENCH.w) x.removeAttribute("data-wcs-ew"); topAttr(ENCH.w, "data-wcs-ew", ""); topAttr(document.documentElement, "data-wcs-ec", lefty() ? "g" : "");
    FCR = cr ? cr.u : "https://creativecommons.org/licenses/by-sa/4.0/deed.fr"; siteDress(el, full, { big: true, other: true });
    const o = all().find(x => x.card.wikipedia_title === s.t && rarOf(x) === s.r); // déjà à soi, même rareté : les étiquettes de la colonne sont celles de son propre exemplaire
    if (o) pkFiche(o.id, el); else pkFiche("ench", el, entSite(s, m, id));
    if (innerWidth < 500 && FBAR && FBAR.isConnected) { // vides laissés par le site sous la carte et sous la ligne du crédit : ce qui suit remonte
      const colle = (x, haut) => { const y = parseFloat(x.style.getPropertyValue("--ecg")) || 0, d = Math.round(x.getBoundingClientRect().top - y - haut.getBoundingClientRect().bottom) - 6; topVar(x, "--ecg", (d > 2 && d < 200 ? -d : 0) + "px"); }, nf = m.querySelector('[data-wcs-ep="info"]'), mi = m.querySelector('[data-wcs-ep="mise"]');
      colle(FBAR, el); if (nf && FBAR.compareDocumentPosition(nf) & 4) colle(nf, FBAR); if (nf && mi && nf.compareDocumentPosition(mi) & 4) colle(mi, nf); ficheCale(); }
  }
  /* boutons sans objet sur cette carte : retirés de la barre (l'agencement choisi reste enregistré) */
  const enchBtn = (h, e) => { const non = c => { h = h.replace(new RegExp(`<(button|a) class="ib ${c}[" ][^>]*>.*?</\\1>`), ""); }; if (!e.card.wikipedia_url) non("art"); if (!e.card.id) non("pw"); return h; };
  /* ---------- en-tête collé en haut des pages du site, et action de page flottante (0.52) ----------
     Même bloc que la Collection (13-vues.js, .wcx-vw) sur le Marché, la Collection Globale et les Échanges : notre bloc .wcx-tt porte le verre et le titre ; les vrais onglets du site sont posés sur sa dernière ligne.
     data-wcs-tt sur <html> = bloc posé ; data-wcs-tp = conteneur de la page ; data-wcs-tb = onglets ; data-wcs-lb / data-wcs-nb = libellé court et nombre, dessinés par le CSS (le texte du site reste lu à voix haute).
     Choix des cartes : le haut de la fenêtre reste celui du site, passé par-dessus la zone qui défile. Page non reconnue = laissée telle quelle. */
  /* zone qui défile vraiment ; à défaut (page courte), la plus extérieure : un bloc à overflow-x caché a l'air de défiler sans le faire */
  const topScroll = (e, z) => { let l = null; for (; e && (!z || z.contains(e)) && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) { l = e; if (e.scrollHeight - e.clientHeight > 8) break; } return l; };
  const topAttr = (el, a, v) => { if (v == null) { if (el.hasAttribute(a)) el.removeAttribute(a); } else if (el.getAttribute(a) !== String(v)) el.setAttribute(a, v); };
  const topVar = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
  /* texte montré par le site : un libellé peut exister en deux versions, téléphone et ordinateur, dont une masquée (0.53). Lu une fois, puis gardé tant que le contenu ne change pas (nos libellés masquent ensuite l'original) */
  function topTxt(b) { const t = b.textContent; if (b._tt !== t) { const l = b.getAttribute("data-wcs-lb"); b.removeAttribute("data-wcs-lb"); const f = x => [...x.childNodes].map(y => y.nodeType === 3 ? y.data : y.nodeType === 1 && !y.classList.contains("wcx-in") && getComputedStyle(y).display !== "none" ? f(y) : "").join(""); b._tv = f(b).replace(/\s+/g, " ").trim(); b._tt = t; if (l != null) b.setAttribute("data-wcs-lb", l); } return b._tv; }
  /* 0.58 : le bloc est fixé à l'écran, comme la Navbar ; « collé » (sticky) ne tenait pas sur le vrai site.
     TOPF = conteneur tenu par l'en-tête ; data-wcs-tf sur <html> ; data-wcs-tq sur le conteneur, dont le ::before garde la place. Si un parent a un transform (dockFix refuse), on reste en « collé » */
  let TOPF = null;
  function topFixe(V, P, S) {
    const de = document.documentElement; if (TOPF && TOPF !== P) topLache(); dockFix(S, V); if (!de.hasAttribute("data-wcs-fx")) return topLache();
    const sr = S.getBoundingClientRect(); TOPF = P; topAttr(P, "data-wcs-tq", ""); topAttr(de, "data-wcs-tf", "");
    topVar(de, "--wcs-f0", Math.max(0, Math.round(sr.top)) + "px"); topVar(de, "--wcs-f1", Math.max(0, Math.round(sr.left)) + "px"); topVar(de, "--wcs-f2", Math.max(0, Math.round(innerWidth - sr.left - S.clientWidth)) + "px"); topVar(de, "--wcs-fh", V.offsetHeight + "px"); jokSuit(); jokCale();
  }
  /* indicateur « tirer pour actualiser » du site (carte joker, sans doute l'emoji 🃏). Il part du haut de la zone qui défile, donc par-dessus l'en-tête : on le descend sous le bloc (CSS, propriété translate, qui s'ajoute au transform du site).
     Structure jamais vue : cherché PENDANT le geste seulement, à sa place (0.58.2) : petit, centré, derrière la hauteur de l'en-tête, hors du contenu de la page ; image, dessin ou texte court.
     data-wcs-jk = 1 page tirée, 0 juste après (caché le temps du retour), puis retiré : au repos, rien n'est changé. data-wcs-jz = ses parents, passés derrière l'en-tête */
  let JOK = null; const JOKO = new MutationObserver(() => { if (!TOPF) return; if (!PULL) for (let e = TOPF; e && e !== document.body; e = e.parentElement) if (/translate/.test(e.style.transform)) { topScan(); break; } jokCale(); });
  let JOKC = null; // blocs observés
  function jokCherche() {
    const c = topScroll(TOPF) || TOPF, R = c.getBoundingClientRect(), y0 = Math.max(0, R.top), cx = R.left + R.width / 2, fh = TOPF.querySelector(":scope>:is(.wcx-tt,.wcx-vw)"), y1 = fh ? fh.getBoundingClientRect().bottom : y0 + 130; let pile = [document.body], n = 0;
    const place = (r, h) => r.width > 4 && r.height > 4 && r.height <= h && Math.abs(r.left + r.width / 2 - cx) < 24;
    while (pile.length && n++ < 4000) {
      const x = pile.pop(); if (x === root || /^(HEADER|NAV|SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(x.tagName) || x.classList.contains("wcx-in") || x.id === "wcx" || x.matches("button,a,input,h1,h2,h3")) continue;
      if (x.parentNode === TOPF && !/absolute|fixed/.test(getComputedStyle(x).position)) continue; // contenu de la page
      if (!x.contains(TOPF)) {
        const svg = x.matches("svg,img,canvas"), r = x.getBoundingClientRect(), y = r.top + r.height / 2, t = x.textContent.trim();
        if (place(r, 90) && y > y0 - 70 && y < y1 && (svg || (!x.children.length && (t ? t.length <= 24 : /url|gradient/.test(getComputedStyle(x).backgroundImage))))) {
          let e = x; for (let p = x.parentElement; p && !p.contains(TOPF) && place(p.getBoundingClientRect(), 160) && !p.querySelector("button,a,input,h1,h2,h3"); p = p.parentElement) e = p; // l'indicateur entier, pas seulement son dessin
          return e;
        }
        if (svg) continue;
      }
      pile.push(...x.children);
    }
    return null;
  }
  let JOKt = 0;
  function jokNet() { clearTimeout(JOKt); JOKt = 0; for (const x of document.querySelectorAll("[data-wcs-jk],[data-wcs-jz]")) { x.removeAttribute("data-wcs-jk"); x.removeAttribute("data-wcs-jz"); } }
  function jokCale() {
    if (!TOPF) return; const t = !!PULL && parseFloat(PULL.style.getPropertyValue("--wcs-pull")) > 0;
    if (JOK && !JOK.isConnected) { JOK = null; jokNet(); }
    if (t) {
      clearTimeout(JOKt); JOKt = 0; if (!JOK) JOK = jokCherche(); if (!JOK) return;
      topAttr(JOK, "data-wcs-jk", "1"); for (let p = JOK.parentElement; p && !p.contains(TOPF); p = p.parentElement) topAttr(p, "data-wcs-jz", "");
    } else if (JOK && JOK.hasAttribute("data-wcs-jk") && !JOKt) { topAttr(JOK, "data-wcs-jk", "0"); JOKt = setTimeout(() => { jokNet(); JOK = null; }, 700); }
  }
  function jokSuit() { // le site peut n'ajouter l'indicateur qu'au moment du geste
    const L = []; for (let e = TOPF; e && e !== document.documentElement; e = e.parentElement) L.push(e); if (JOKC && JOKC.length === L.length && L.every((e, i) => e === JOKC[i])) return;
    JOKO.disconnect(); for (const e of L) JOKO.observe(e, { childList: true, attributes: true, attributeFilter: ["style"] }); JOKC = L;
  }
  function jokOff() { JOKO.disconnect(); JOKC = null; jokNet(); JOK = null; }
  function topLache() { const de = document.documentElement; if (!TOPF) return; jokOff(); TOPF.removeAttribute("data-wcs-tq"); TOPF = null; de.removeAttribute("data-wcs-tf"); for (const v of ["--wcs-f0", "--wcs-f1", "--wcs-f2", "--wcs-fh"]) de.style.removeProperty(v); if (!DOCK && !ACT) dockUnfix(); }
  /* place du bloc : toute la largeur de la zone qui défile, titre 8 px sous ◈ WikiUI, à la même hauteur sur toutes les pages */
  function topCale(V, P, S) {
    topFixe(V, P, S); const fb = root.querySelector(".fabs"), sr = S.getBoundingClientRect(), pr = P.getBoundingClientRect(), cp = getComputedStyle(P), y = Math.round(pr.top + (parseFloat(cp.paddingTop) || 0) - sr.top + S.scrollTop), h = fb ? Math.round(fb.getBoundingClientRect().bottom - Math.max(0, sr.top) + 8) : 44; if (PULL && parseFloat(PULL.style.getPropertyValue("--wcs-pull")) || y < 0) return;
    topVar(V, "--wcs-hl", Math.round(sr.left - pr.left - (parseFloat(cp.paddingLeft) || 0)) + "px"); topVar(V, "--wcs-hr", Math.round(pr.right - (parseFloat(cp.paddingRight) || 0) - sr.left - S.clientWidth) + "px");
    topVar(V, "--wcs-ht", y + "px"); topVar(P, "--wcs-ht", y + "px"); topVar(V, "--wcs-hp", Math.max(8, h) + "px"); topVar(V, "--wcs-hs", "-" + (parseFloat(getComputedStyle(S).paddingTop) || 0) + "px");
  }
  /* libellés courts : « Mes ventes (2/5) » → Ventes 2/5 ; Gagnées et Historique sans nombre */
  function topLabels(T, nb) {
    for (const b of T.children) { const m = topTxt(b).match(/^(?:Mes )?([\p{L}-]+)\s*\(?\s*([\d\s\u202f]+(?:\/\s*\d+)?)?\s*\)?$/u); if (!m) { topAttr(b, "data-wcs-lb", null); topAttr(b, "data-wcs-nb", null); continue; }
      const l = m[1][0].toUpperCase() + m[1].slice(1), n = nb && m[2] && !/^(Gagnées|Historique)$/.test(l) ? m[2].replace(/\s/g, "") : ""; topAttr(b, "data-wcs-lb", l); topAttr(b, "data-wcs-nb", n || null); }
  }
  let TOPM = []; // éléments repérés au dernier passage
  function topOff() { const de = document.documentElement; if (TOPF && !TOPF.querySelector(":scope>.wcx-vw")) topLache(); if (!TOPM.length && !de.hasAttribute("data-wcs-tt")) return; de.removeAttribute("data-wcs-tt"); siteHost("wcx-tt").remove(); siteHost("wcx-xv").remove(); for (const a of ["tp", "tb", "lb", "nb", "ti", "th"]) for (const x of document.querySelectorAll(`[data-wcs-${a}]`)) x.removeAttribute("data-wcs-" + a); for (const x of TOPM) for (const v of ["--wcs-tt", "--wcs-rc", "--wcs-hl", "--wcs-hr"]) x.style.removeProperty(v); TOPM = []; }
  function topScan() {
    if (UI.off || innerWidth >= 500) return topOff();
    const Z = WCS && siteZone(), k = Z ? Z[0] : ""; if (k === "echange") return topEchange(Z[1]);
    let P = null, T = null, title = "";
    if (k === "marche" || k === "globale") { const t = Z[1].querySelector('[data-wcs-el="titre"]'); P = t && t.parentNode; T = P && k === "marche" ? [...P.children].find(x => x.getAttribute("data-wcs-el") === "tabs") : null; title = k === "marche" ? "Marché" : "Collection Globale"; }
    else if (WCSP === "trades" && (!Z || k === "detail")) { const m = document.querySelector("main"), h = m && m.querySelector('[data-wcs-t="h1"]'); T = m && m.querySelector('[data-wcs-t="tabs"]'); P = T && T.parentNode; if (!h || !P || !P.contains(h) || h.parentNode === P) P = null; title = "Échanges"; if (P) for (let e = h.parentNode; e !== P; e = e.parentNode) topAttr(e, "data-wcs-th", ""); }
    else if (WCSP === "profile" && !Z) { P = document.querySelector('[data-wcs-t="prof"]'); title = "Profil"; }
    const S = P && topScroll(P); if (!S || P === S && k) return topOff();
    const de = document.documentElement, V = siteHost("wcx-tt"), h = `<div class="hd"><div class="tt"><b>${title}</b></div></div>${T ? '<div class="rsv"></div>' : ""}`; if (V.className !== "wcx-in wcx-tt") V.className = "wcx-in wcx-tt"; V.setAttribute("aria-hidden", "true"); if (V._h !== h) { V._h = h; V.innerHTML = h; }
    for (const [a, el] of [["tp", P], ["tb", T]]) for (const x of document.querySelectorAll(`[data-wcs-${a}]`)) if (x !== el) x.removeAttribute("data-wcs-" + a);
    topAttr(P, "data-wcs-tp", ""); if (T) { topAttr(T, "data-wcs-tb", ""); topLabels(T, true); } topAttr(de, "data-wcs-tt", ""); if (V.parentNode !== P) P.appendChild(V); TOPM = [P]; topCale(V, P, S); for (const v of ["--wcs-hl", "--wcs-hr"]) topVar(P, v, V.style.getPropertyValue(v));
    if (T) topVar(P, "--wcs-tt", Math.round(V.offsetHeight - T.offsetHeight - (parseFloat(getComputedStyle(S).paddingTop) || 0)) + "px");
  }
  /* Choix des cartes : titre court ; les deux vrais onglets, en sélecteur à droite du titre, avec le nombre de cartes choisies */
  function topEchange(z) {
    const q = v => z.querySelector(`[data-wcs-el="${v}"]`), H = q("head"), T = q("tabs"), B = q("body"), R = z.querySelector('[data-wcs-el^="recap"]'), t = H && H.querySelector("h2"); if (!H || !T || !B || !t || T.children.length !== 2 || B.parentNode !== z || T.parentNode !== z) return topOff();
    siteHost("wcx-tt").remove(); topAttr(t, "data-wcs-ti", /^Contre/.test(t.textContent.trim()) ? "Contre-offre" : "Échanger");
    const N = R ? [...R.querySelectorAll("span")].map(x => x.textContent.trim().match(/^[^:]+ : (\d+) cartes?/)).filter(Boolean).map(m => m[1]) : [];
    [...T.children].forEach((b, i) => { topAttr(b, "data-wcs-lb", i ? topTxt(b).replace(/^Cartes de /, "") : "Mes cartes"); topAttr(b, "data-wcs-nb", N.length === 2 ? N[i] : null); });
    const rc = R && R.offsetHeight || 0, xv = xvPut(z, T, B); TOPM = [z]; topAttr(document.documentElement, "data-wcs-tt", "e"); topVar(z, "--wcs-rc", rc + "px"); topVar(z, "--wcs-tt", H.offsetHeight + rc + xv + "px"); topAttr(H, "data-wcs-xr", xv ? "" : null);
  }
  /* action de page (data-wcs-ac) : le vrai bouton du site, fixe en bas côté pouce. Rien ne l'entoure de fixe (barre du bas, fenêtre) ; si la page ne s'y prête pas, il reste à sa place */
  let ACT = null;
  function actOff() { if (!ACT) return; ACT.removeAttribute("data-wcs-ac"); document.documentElement.removeAttribute("data-wcs-ac"); document.documentElement.style.removeProperty("--wcs-ab"); ACT = null; if (!DOCK && !TOPF) dockUnfix(); }
  function actScan() {
    const de = document.documentElement, m = !UI.off && innerWidth < 500 && WCSP === "trades" && !siteZone() && de.hasAttribute("data-wcs-tt") && document.querySelector("main"), b = m && [...m.querySelectorAll("button,a")].find(x => !x.closest(".wcx-in,.card-frame,[data-wcs-tb]") && /^\+?\s*(Échanger|Proposer un échange)$/.test(topTxt(x))), S = b && topScroll(b.parentNode); if (!S) return actOff();
    if (ACT && ACT !== b) actOff(); dockFix(S, b); if (!de.hasAttribute("data-wcs-fx")) return actOff();
    ACT = b; topAttr(b, "data-wcs-ac", ""); topAttr(de, "data-wcs-ac", ""); const nav = [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6); topVar(de, "--wcs-ab", Math.round(innerHeight - (nav ? nav[1].top : innerHeight) + 12) + "px");
  }
  /* ---------- la Navbar d'une carte : ‹ place › ✕ (0.54, refaite en 0.57) ----------
     Fiche du site (téléphone) et page d'une enchère. ✕ : le vrai bouton du site (Fermer, Retour au marché) est posé, invisible, dessous.
     ‹ › dans la fiche : le site n'a pas de « carte suivante », et il ignore les gestes simulés. Rien n'est donc simulé : la fenêtre du site est trouée sous chaque flèche (clip-path) et la vraie carte voisine de la grille est
     placée juste dessous (data-wcs-nx, position fixe). Le doigt touche donc cette carte, et le site ouvre sa fiche comme d'habitude. Avant d'ouvrir un trou, on vérifie que c'est bien cette carte que le doigt atteindra
     (elementFromPoint) ; sinon la flèche reste éteinte. Les boutons de la carte placée (favori) sont inertes. Seulement dans la Collection et la Collection Globale : ailleurs, toucher une carte peut faire autre chose que l'ouvrir.
     ‹ › sur une enchère : de simples liens vers les ventes voisines du Marché (ventesVues). */
  let NVC = null, NVY = null; // NVC : carte de la page touchée en dernier ; NVY : haut de la fiche au dernier placement
  document.addEventListener("click", ev => { const c = ev.target.closest && ev.target.closest("[data-wcs-card]"); if (c && !c.closest(".sheet-panel")) { NVC = c; setTimeout(navScan, 120); setTimeout(navScan, 450); } }, true);
  const navFixe = (el, q) => { // place el exactement sur q ; corrige l'écart si un bloc autour décale les positions fixes
    let x = q.left, y = q.top; for (let i = 0; i < 2; i++) { for (const [k, v] of [["--nx", x], ["--ny", y], ["--nw", q.width], ["--nh", q.height]]) topVar(el, k, Math.round(v * 10) / 10 + "px"); const r = el.getBoundingClientRect(), dx = q.left - r.left, dy = q.top - r.top; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return true; x += dx; y += dy; }
    const r = el.getBoundingClientRect(); return Math.abs(q.left - r.left) < 2 && Math.abs(q.top - r.top) < 2;
  };
  const navVars = el => { for (const k of ["--nx", "--ny", "--nw", "--nh"]) el.style.removeProperty(k); };
  function navLibre(el) { if (!el.hasAttribute("data-wcs-nx")) return; el.removeAttribute("data-wcs-nx"); navVars(el); const p = el.parentNode; if (p) { p.removeAttribute("data-wcs-nc"); p.style.removeProperty("--ncw"); p.style.removeProperty("--nch"); } }
  function navClair(garde) {
    for (const x of document.querySelectorAll("[data-wcs-nx]")) if (!garde || !garde.includes(x)) navLibre(x);
    for (const x of document.querySelectorAll("[data-wcs-no]")) x.removeAttribute("data-wcs-no"); for (const x of document.querySelectorAll("[data-wcs-nt0]")) { x.removeAttribute("data-wcs-nt0"); x.style.removeProperty("--nvt"); }
  }
  function navOff() {
    const de = document.documentElement; NVY = null; if (!de.hasAttribute("data-wcs-nv")) return; de.removeAttribute("data-wcs-nv"); navClair(); siteHost("wcx-nv").remove();
    for (const x of document.querySelectorAll("[data-wcs-nb]")) { x.removeAttribute("data-wcs-nb"); navVars(x); }
    for (const x of document.querySelectorAll('[data-wcs-f="x"]')) { x.style.removeProperty("--nvx"); x.style.removeProperty("--nvw"); }
  }
  function navBarre(mode, n, tot, g, d) { // g, d : lien, true (carte dessous) ou null (éteinte)
    const V = siteHost("wcx-nv"), f = (s, x, l) => typeof x === "string" ? `<a class="nvb" href="${esc(x)}" aria-label="${l}">${s}</a>` : `<span class="nvb${x ? "" : " no"}">${s}</span>`;
    const solo = !g && !d; // ni avant ni après : seulement ✕, côté pouce (Gabriel, 28/12)
    const h = `${solo ? "" : `<span class="nvg">${f("‹", g, "Vente précédente")}<span class="nvn">${tot ? `${n}<small>/ ${tot}</small>` : ""}</span>${f("›", d, "Vente suivante")}</span>`}<span class="nvr">${IC.x}</span>`;
    const cl = "wcx-in wcx-nv" + (solo ? " solo" : "") + (lefty() ? " lefty" : ""); if (V.className !== cl) V.className = cl; if (V._h !== h) { V._h = h; V.innerHTML = h; } if (V.parentNode !== document.body) document.body.appendChild(V); V.style.opacity = ""; topAttr(document.documentElement, "data-wcs-nv", mode); return V;
  }
  function navScan() {
    if (UI.off || UI.open || !root || innerWidth >= 768) return navOff();
    if (WCSF) return navFiche(); if (ENCH) return navEnch(); navOff();
  }
  function navEnch() {
    const b = document.querySelector('[data-wcs-ep="back"]'); if (!b || FED) return navOff(); if (document.querySelector(".sheet-overlay")) return navOff();
    let L = []; try { L = JSON.parse(sessionStorage.getItem("wcx:ventes") || "[]"); } catch (_) {} const i = L.findIndex(x => x.replace(/[?#].*$|\/$/g, "").endsWith("/" + ENCH.id)), ok = x => typeof x === "string" && /^\/marketplace\/[^/]+$/.test(x) ? x : null;
    const nav = [...document.querySelectorAll("nav")].map(x => x.getBoundingClientRect()).find(r => r.height && r.top > innerHeight * .6), V = navBarre("e", i + 1, i < 0 ? 0 : L.length, i > 0 ? ok(L[i - 1]) : null, i >= 0 ? ok(L[i + 1]) : null);
    topVar(V, "--nvb", Math.round(innerHeight - (nav ? nav.top : innerHeight) + 6) + "px"); topAttr(b, "data-wcs-nb", ""); const q = V.querySelector(".nvr").getBoundingClientRect(), t = navFixe(b, q) && document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (!t || !b.contains(t)) navOff(); // le vrai bouton n'est pas sous le doigt : il reste à sa place, en haut
  }
  function navFiche() {
    const p = WCSF, x = p.querySelector(':scope>[data-wcs-f="x"]'), O = [...document.querySelectorAll(".sheet-overlay")].pop(), ov = p.closest(".sheet-overlay"); if (!x || FED || !ov || O !== ov) return navOff();
    if ([p, ov].some(e => e.getAnimations({ subtree: false }).some(a => a.playState === "running"))) { setTimeout(navScan, 90); return; }
    const de = document.documentElement, sur = WCS && (WCS.k === "collection" || WCS.k === "globale") && !de.hasAttribute("data-wcs-sm") && p.hasAttribute("data-wcs-fc"); let L = [], i = -1;
    if (sur) {
      L = [...WCS.z.querySelectorAll('[data-wcs-el="case"]>[data-wcs-card]')].map(e => [e, e.parentNode.getBoundingClientRect()]).filter(([, r]) => r.width > 20 && r.height > 20).sort((a, b) => Math.abs(a[1].top - b[1].top) > 8 ? a[1].top - b[1].top : a[1].left - b[1].left).map(a => a[0]);
      const c = p.querySelector('[class*="glow-"]'), s = c && siteRead(c), k = r => r && sKey(r.t, r.r, r.a, r.d), K = k(s); i = NVC && k(siteRead(NVC)) === K ? L.indexOf(NVC) : -1; if (i < 0 && K) i = L.findIndex(e => k(siteRead(e)) === K);
    }
    topAttr(de, "data-wcs-nv", "f"); const V = navBarre("f", i + 1, i < 0 ? 0 : L.length, i > 0, i >= 0 && i < L.length - 1), x0 = V.querySelector(".nvr").getBoundingClientRect(), x1 = (topVar(x, "--nvw", Math.round(x0.width) + "px"), x.getBoundingClientRect()); topVar(x, "--nvx", Math.round((parseFloat(x.style.getPropertyValue("--nvx")) || 0) + x0.left + x0.width / 2 - x1.left - x1.width / 2) + "px"); const xr = x.getBoundingClientRect(); topVar(V, "--nvb", Math.round(innerHeight - xr.bottom - 8) + "px"); NVY = p.getBoundingClientRect().top;
    const B = V.querySelectorAll(".nvb"), voisins = [i > 0 ? L[i - 1] : null, i >= 0 ? L[i + 1] || null : null], or = ov.getBoundingClientRect(), T = [];
    navClair(voisins.filter(Boolean));
    voisins.forEach((e, j) => {
      if (!e) return; const r = B[j].getBoundingClientRect(), q = { left: r.left + 2, top: r.top + 2, width: r.width - 4, height: r.height - 4 }, P = e.parentNode;
      if (!e.hasAttribute("data-wcs-nx")) { const c = P.getBoundingClientRect(); topVar(P, "--ncw", c.width + "px"); topVar(P, "--nch", c.height + "px"); P.setAttribute("data-wcs-nc", ""); e.setAttribute("data-wcs-nx", ""); }
      if (navFixe(e, q)) T.push([e, q, j]); else { navLibre(e); B[j].classList.add("no"); }
    });
    const trou = L => { const f = L.map(([, q]) => `M${q.left - or.left} ${q.top - or.top}h${q.width}v${q.height}h${-q.width}Z`).join(""); if (!f) { ov.removeAttribute("data-wcs-nt0"); return; } topVar(ov, "--nvt", `path(evenodd,"M0 0H${or.width}V${or.height}H0Z${f}")`); ov.setAttribute("data-wcs-nt0", ""); };
    if (!T.length) { V._h = ""; return; } trou(T);
    const bon = T.filter(([e, q, j]) => {
      for (const [fx, fy] of [[.5, .5], [.12, .12], [.88, .88], [.88, .12], [.12, .88]]) { let ok = false; for (let n = 0; n < 12; n++) { const t = document.elementFromPoint(q.left + q.width * fx, q.top + q.height * fy); if (!t) break; if (e.contains(t)) { ok = !t.closest("button,a") || t.closest("button,a").contains(e); break; } if (t.contains(e) || ov.contains(t) || root.contains(t)) break; t.setAttribute("data-wcs-no", ""); } if (!ok) { navLibre(e); B[j].classList.add("no"); V._h = ""; return false; } }
      return true; });
    if (bon.length < T.length) trou(bon);
  }
  /* fiche qu'on fait glisser au doigt : la barre s'efface, elle revient quand la fiche est posée */
  document.addEventListener("touchmove", () => { if (NVY == null || !WCSF || Math.abs(WCSF.getBoundingClientRect().top - NVY) < 5) return; siteHost("wcx-nv").style.opacity = "0"; navClair(); }, { capture: true, passive: true });
  document.addEventListener("touchend", () => { if (NVY != null) setTimeout(navScan, 350); }, { capture: true, passive: true });
  /* ---------- rubriques de WikiUI dans la page Paramètres de WikiMasters (0.51) ----------
     SETH : notre bloc, en tête de la page (Étiquettes, Thèmes par mots-clés, Interface, Affichage des cartes, synchro). Une rubrique se déplie sur place (UI.rset, repliées au départ).
     Mêmes rubriques que le Profil de WikiUI, mêmes actions : $R(sélecteur) cherche dans ce bloc quand il est affiché, sinon dans #wcx.
     Sections du site : reconnues à leur aria-labelledby ; seul leur ordre change (CSS). Rien n'est déplacé dans la page. */
  let SETH = null; const SETS = { "preferences-heading": "pref", "sensitive-heading": "sens", "account-heading": "compte", "help-heading": "aide", "billing-heading": "boutique" };
  const setOn = () => !!(SETH && SETH.isConnected && !UI.open), $R = s => (setOn() && SETH.querySelector(s)) || root.querySelector(s);
  const setSecs = m => [...m.querySelectorAll("section[aria-labelledby]")].filter(x => SETS[x.getAttribute("aria-labelledby")]);
  function setMarks(m, h1) {
    try { sensLire(m.querySelector('section[aria-labelledby="sensitive-heading"]')); } catch (_) {}
    const S = setSecs(m), C = S[0].parentNode, un = S.every(x => x.parentNode === C), M = new Map([[h1, "h1"]]);
    if (un) { M.set(C, "sets"); for (const x of S) M.set(x, SETS[x.getAttribute("aria-labelledby")]); let av = true; for (const x of C.children) { if (S.includes(x)) av = false; else if (!M.has(x) && x !== SETH) M.set(x, av ? "avant" : "apres"); } }
    for (const x of document.querySelectorAll("[data-wcs-t]")) if (!M.has(x)) x.removeAttribute("data-wcs-t"); for (const [x, v] of M) if (x.getAttribute("data-wcs-t") !== v) x.setAttribute("data-wcs-t", v);
    if (!SETH) SETH = siteHost("wcx-set"); if (SETH.isConnected && SETH.parentNode === C) return;
    if (un) C.appendChild(SETH); else C.insertBefore(SETH, S[0]); if (!SETH.firstElementChild) setRender(); // retiré par le site : remis tel quel, avec la saisie en cours
  }
  function setOff() { if (!SETH || !SETH.isConnected) return; SETH.remove(); SETH.innerHTML = ""; TEDIT = THEDIT = null; edSync(); }
  function setRender() {
    if (!setOn() || !dbReady) return; edSync(); SETH.className = "wcx-in wcx-set" + (lefty() ? " lefty" : "");
    const t = document.createElement("div"); t.innerHTML = `<div class="design prof rg"><div class="dbody"><h2 class="seth">Réglages de WikiUI</h2>${rubsHTML()}${psyncHTML()}</div></div>`;
    const o = SETH.firstElementChild; if (o) designPut(o, t.firstElementChild); else SETH.appendChild(t.firstElementChild);
  }
  /* ---------- page Profil du site (0.53) ----------
     Ordre : en-tête (13-entete.js), bannière du site, quatre blocs de stats, lien vers nos réglages, vitrines du site avec nos vignettes, liens du site. Rien n'est déplacé : l'ordre est donné par le CSS (data-wcs-t = ban, vit, liens).
     PRS = notre bloc ; UI.psite = les quatre stats choisies ; PRSO = bloc touché (choix ouvert). La couleur est celle du thème de profil du joueur (--color-accent, posée par le site). */
  const PSITE = ["v", "p", "d", "f"], PSL = { v: "W estimés", p: "paquets", d: "par jour", f: "favoris", u: "uniques", x: "doublons", t: "étiquettes", c: "cartes", w: "wikibidous", rL: "légendaires", rUR: "ultra rares", rSR: "super rares", rR: "rares" };
  let PRSO = null, PRSD = null; const profSlots = () => Array.isArray(UI.psite) && UI.psite.length === 4 ? UI.psite : PSITE;
  function profMarks(m, h1, set) { // la bannière est reconnue à « Modifier la photo » ou « Personnaliser », où qu'elle soit (0.58) : la page réelle n'est pas rangée comme supposé en 0.53
    const tx = x => x.textContent.replace(/\s+/g, " ").trim(), O = [...m.querySelectorAll("button,a")].filter(x => !x.closest(".wcx-in")), ph = O.find(x => /Modifier la photo de profil/.test(x.title + (x.getAttribute("aria-label") || ""))), pe = O.find(x => /^Personnaliser$/.test(tx(x)) || /^Personnaliser/.test(x.getAttribute("aria-label") || "")), r = ph || pe; if (!r) return;
    let P = h1.parentNode; while (P !== m && !P.contains(r)) P = P.parentNode; if (!P.contains(r)) return; const de = x => { let e = x; while (e.parentNode !== P) e = e.parentNode; return e; }, B = de(r), T = de(h1); if (B === T) return;
    set(P, "prof"); set(B, "ban"); if (pe && B.contains(pe)) set(pe, "per"); if (ph) set(ph, "photo");
    const G = [...B.querySelectorAll("span,a,div")].filter(x => /×\s*\d+$/.test(tx(x)) && x.style.borderColor); if (G.length > 1 && G.every(x => x.parentNode === G[0].parentNode)) set(G[0].parentNode, "etqs");
    for (const x of P.children) if (!x.classList.contains("wcx-in") && x !== B && x !== T) {
      const L = [...x.querySelectorAll("a")], q = a => /\/collection/.test(a.getAttribute("href") || "") ? "lcol" : /\/(friends|amis)/.test(a.getAttribute("href") || "") ? "lami" : ""; if (x.querySelector("h3") || !L.some(q)) { set(x, "vit"); continue; }
      set(x, "liens"); if (L.length === 2 && L.every(q) && L.every(a => a.parentNode === x)) L.forEach(a => set(a, q(a)));
    }
  }
  function profScan(full) {
    const P = WCSP === "profile" && document.querySelector('[data-wcs-t="prof"]'); if (!P) return profOff(); if (full) PRSD = WCSix = null; if (!WCSix) WCSix = siteIndex();
    if (!PRSD) { const X = profChiffres(); PRSD = pstatDefs(X.L, X.H, X); }
    const h = siteHost("wcx-ps"), S = profSlots(), t = `<div class="pq">${S.map((k, i) => { const d = PRSD[k] || PRSD.v; return `<button data-a="psopen" data-i="${i}" class="${PRSO === i ? "on" : ""}" aria-expanded="${PRSO === i}" title="${esc(d.n)}"><b${d.big.length > 7 ? ' class="lg"' : ""}>${d.big}</b><span>${PSL[k] || esc(d.lbl)}</span></button>`; }).join("")}</div>${PRSO != null ? `<div class="pqc"><small>Afficher dans ce bloc</small><div class="row">${Object.keys(PRSD).filter(k => k !== "w" && k !== "c").map(k => `<button class="chip${S[PRSO] === k ? " on" : ""}" data-a="psset" data-v="${k}">${esc(PRSD[k].n)}</button>`).join("")}</div></div>` : ""}<a class="plien" href="/settings">${ico('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>')}<b>Réglages de WikiUI</b><i>›</i></a>`;
    if (h.className !== "wcx-in wcx-ps") h.className = "wcx-in wcx-ps"; if (h._h !== t) { h._h = t; h.innerHTML = t; } if (h.parentNode !== P) P.appendChild(h);
    for (const x of P.querySelectorAll("h3")) { const el = !x.closest(".wcx-in") && x.closest('[class*="glow-"]'); if (el && P.contains(el)) try { siteDress(el, full, { big: false, other: false, prof: true }); } catch (e) { const d = el.querySelector(":scope>.wcx-in"); if (d) d.remove(); el.removeAttribute("data-wcs-card"); } }
  }
  function profOff() { const h = SITEH.find(x => x._c === "wcx-ps"); if (!h || !h.isConnected) return; const P = h.parentNode; h.remove(); PRSO = PRSD = null; for (const x of P.querySelectorAll(".wcx-in:not(.wcx-tt)")) { delete x.parentNode._wcs; x.parentNode.removeAttribute("data-wcs-card"); x.remove(); } }
  /* ---------- mini page Profil ---------- */
  const avatarHTML = () => { const a = ACC || {}; return a.avatar ? `<img alt="" src="${esc(prox(a.avatar))}" data-raw="${esc(a.avatar)}" style="object-position:${+a.ax || 50}% ${+a.ay || 50}%">` : `<span>${esc(((a.user) || "?").slice(0, 1).toUpperCase())}</span>`; };
  const SYNCI = () => syncing ? `<i class="los"></i>` : `<svg class="sy" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M18 2.5v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  let PSTAT = null; // bloc de stats déplié (appui long)
  const PBLK_DEF = ["w", "c", "p", "d"];
  const pblkSlots = () => { const v = UI.pblk; return Array.isArray(v) && v.length === 4 ? v : PBLK_DEF.slice(); };
  /* stats proposées pour les 4 blocs du profil (choix dans les détails d'un bloc) */
  function pstatDefs(L, H, o) {
    const pct = n => o.tot ? Math.round(n / o.tot * 100) + " % de la collection" : "";
    let val = 0, nval = 0, fav = 0, tagged = 0; const by = {};
    for (const e of L) { const n = e.count || 1, p = priceOf(e); if (p && p.avg) { val += p.avg * n; nval++; } if (e.starred) fav++; if ((e.tags || []).length) tagged++; const r = rarOf(e); by[r] = (by[r] || 0) + n; }
    const nt = allTagsUse().length, extra = o.tot - o.uniq, STK = ico('<rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h9A1.5 1.5 0 0 1 20 4.5v12a1.5 1.5 0 0 1-1.5 1.5H15"/>');
    const D0 = {
      w: { n: "Wikibidous", ic: IC.price, big: o.a.balance != null ? nf(o.a.balance) : "—", lbl: "wikibidous", sub: o.mx != null ? `max ${nf(o.mx)} · moy. ${nf(o.avg)}` : "" },
      c: { n: "Cartes au total", ic: STK, big: nf(o.tot), lbl: "cartes au total", sub: `${nf(o.uniq)} uniques` },
      u: { n: "Cartes uniques", ic: STK, big: nf(o.uniq), lbl: "cartes uniques", sub: `sur ${nf(o.tot)} au total` },
      p: { n: "Paquets", ic: IC.recent, big: nf(o.packs), lbl: "paquets ouverts", sub: o.a.packsTotal != null ? "" : "comptés par la surcouche" },
      d: { n: "Cartes par jour", ic: IC.rarity, big: o.days ? (Math.round(o.tot / o.days * 10) / 10).toLocaleString("fr-FR") : "—", lbl: "cartes par jour", sub: o.days ? `sur ${nf(o.days)} jours` : "" },
      v: { n: "Valeur estimée", ic: IC.price, big: nf(Math.round(val)), lbl: "W de valeur estimée", sub: `${nf(nval)} cartes au prix connu` },
      f: { n: "Favoris", ic: IC.staro, big: nf(fav), lbl: "favoris", sub: pct(fav) },
      x: { n: "Doublons", ic: IC.pages, big: nf(extra), lbl: "exemplaires en trop", sub: `${nf(L.filter(e => (e.count || 1) > 1).length)} cartes ×2 et plus` },
      t: { n: "Étiquettes", ic: IC.tag, big: nf(nt), lbl: "étiquettes", sub: `${nf(tagged)} cartes étiquetées` }
    };
    for (const r of ["L", "UR", "SR", "R"]) D0["r" + r] = { n: "Cartes " + r, ic: IC.rarity, big: nf(by[r] || 0), lbl: `cartes ${RN[r].toLowerCase()}`, sub: pct(by[r] || 0) };
    return D0;
  }
  function pstatHTML(k, L, H, ST, SL) {
    const i = +String(k).slice(1), id = SL[i] || "w", body = pstatBody("k-" + id, L, H);
    const pick = `<div class="pchoose"><small>Afficher dans ce bloc</small><div class="row">${Object.keys(ST).map(x => `<button class="chip${x === id ? " on" : ""}" data-a="pblk" data-i="${i}" data-v="${x}">${esc(ST[x].n)}</button>`).join("")}</div></div>`;
    return `<div class="psd">${body}${pick}</div>`;
  }
  function pstatBody(k, L, H) {
    const a = ACC || {};
    if (k === "k-c") { const by = {}; for (const e of L) { const r = rarOf(e); by[r] = (by[r] || 0) + (e.count || 1); } return `<div class="pdx">${RAR.slice().reverse().map(r => `<span><b class="bt-${r}">${r}</b>${nf(by[r] || 0)}</span>`).join("")}</div>`; }
    if (k === "k-w") { const h = load("balh", []); if (!h.length) return `<div class="pdx"><span>Pas encore de relevé.</span></div>`; const mn = Math.min(...h.map(x => x.b)); return `<div class="pdx"><span>min ${nf(mn)}</span><span>max ${nf(Math.max(...h.map(x => x.b)))}</span><span>${h.length} relevés depuis le ${new Date(h[0].t).toLocaleDateString("fr-FR")}</span>${h.length > 1 ? sparkSVG(h.slice(-40).map(x => x.b)) : ""}</div>`; }
    if (k === "k-p") return `<div class="pdx"><span>${a.packs != null ? nf(a.packs) + " paquet(s) disponible(s)" : "Paquets disponibles : inconnu"}</span>${a.humanAt ? `<span>Vérification anti-robot : ${ago(Date.parse(a.humanAt) || a.humanAt)}</span>` : ""}</div>`;
    if (k === "k-d") { const d = {}; for (const e of L) { const t = (e.obtained_at || "").slice(0, 10); if (t) d[t] = (d[t] || 0) + 1; } const keys = Object.keys(d).sort().slice(-7); if (!keys.length) return `<div class="pdx"><span>—</span></div>`; const mx = Math.max(...keys.map(x => d[x])); return `<div class="pbars">${keys.map(x => `<div><b>${d[x]}</b><i style="height:${Math.max(4, Math.round(d[x] / mx * 72))}%"></i><small>${x.slice(8, 10)}/${x.slice(5, 7)}</small></div>`).join("")}</div>`; }
    if (k === "k-v") { const top = L.map(e => [e, priceOf(e)]).filter(x => x[1] && x[1].avg).sort((x, y) => y[1].avg - x[1].avg).slice(0, 5); return top.length ? `<div class="pdx">${top.map(([e, p]) => `<span>${esc(e.card.wikipedia_title)} · <b>${nf(p.avg)} W</b></span>`).join("")}</div>` : `<div class="pdx"><span>Aucun prix connu : touche ₩ dans une fiche.</span></div>`; }
    return "";
  }
  /* synchro et rubriques : communes au Profil de WikiUI et à la page Paramètres du site (13-parametres.js) */
  const psyncHTML = h => `<div class="psync"><span class="sm">${h || ""}${syncing ? `${syncing.full ? "Synchro complète" : "Synchro"}… page ${syncing.page} · ${syncing.n} cartes` : META.syncedAt ? "Collection synchronisée " + ago(META.syncedAt) : "Collection pas encore synchronisée"}</span><button class="ic psy" data-a="sync" data-long="fullsync" aria-label="Synchroniser (appui long : synchro complète)">${SYNCI()}</button></div>`;
  const rubsHTML = () => rsec("tags", "Étiquettes", tagsMgmtHTML) + rsec("themes", "Thèmes par mots-clés", themesHTML) + rsec("ui", "Interface", interfaceHTML) + rsec("cards", "Affichage des cartes", cardsHTML);
  function profChiffres() {
    const L = all(), tot = L.reduce((a, e) => a + (e.count || 1), 0), uniq = new Set(L.map(e => e.card.id)).size;
    const ts = L.map(e => Date.parse(e.obtained_at)).filter(x => x > 0), first = ts.length ? Math.min(...ts) : 0, days = first ? Math.max(1, Math.round((Date.now() - first) / 864e5)) : 0;
    const H = load("balh", []).map(x => x.b), a = ACC || {}, mx = H.length ? Math.max(...H) : null, avg = H.length ? Math.round(H.reduce((p, x) => p + x, 0) / H.length) : null;
    const packs = a.packsTotal ?? load("packsOpened", 0);
    return { L, H, tot, uniq, days, mx, avg, packs, a };
  }
  function profileHTML() {
    const { L, H, tot, uniq, days, mx, avg, packs, a } = profChiffres();
    const SL = pblkSlots(), ST = pstatDefs(L, H, { tot, uniq, days, mx, avg, packs, a });
    const blk = (i) => { const d = ST[SL[i]] || ST.w, cls = "k-" + "wcpd"[i], k = "s" + i; return `<div class="pb ${cls}${PSTAT === k ? " open" : ""}" data-long="pstat" data-k="${k}"><b>${d.big}</b><span>${d.lbl}</span>${d.sub ? `<small>${d.sub}</small>` : ""}<i>${d.ic}</i></div>`; };
    return `<div class="design prof rg"><header class="hd"><i class="hav">${avatarHTML()}</i><div class="tt"><b>Profil</b><small>WikiUI${a.at ? " · relevé " + ago(a.at) : ""}</small></div></header>
      <div class="dbody">
        <div class="pban">${a.banner ? `<img alt="" src="${esc(prox(a.banner))}" data-raw="${esc(a.banner)}" style="object-position:${+a.bx || 50}% ${+a.by || 50}%${(+a.bz || 1) > 1 ? `;transform:scale(${+a.bz});transform-origin:${+a.bx || 50}% ${+a.by || 50}%` : ""}">` : ""}</div>
        <div class="phead"><i>${a.avatar ? `<img alt="" src="${esc(prox(a.avatar))}" data-raw="${esc(a.avatar)}" style="object-position:${+a.ax || 50}% ${+a.ay || 50}%">` : esc(((a.user) || "?").slice(0, 1).toUpperCase())}</i><div><b>${esc(a.user || "Joueur")}</b>${a.title ? `<em>${esc(a.title.ic)} ${esc(a.title.t)}</em>` : ""}</div></div>
        <div class="pstats">${blk(0)}${blk(1)}${blk(2)}${blk(3)}
        </div>${PSTAT ? pstatHTML(PSTAT, L, H, ST, SL) : ""}
        ${psyncHTML(PSTAT ? "" : "Appui long sur un bloc : détails.<br>")}
        ${rubsHTML()}
      </div><button class="ic xb" data-a="dclose" aria-label="Fermer">${IC.x}</button></div>`;
  }
  function designHTML() {
    if (designOpen === "profile") return profileHTML();
    return playerDesignHTML();
  }
  /* ===== onglets développeur de l'éditeur « Affichage des cartes » (retirés quand DEV = false) ===== */
  const DEV_TABS = DEV ? [["dev", "Outils"]] : [];
  function devTabBody() {
    let body = "";
    if (dTab === "dev") body = `<div class="grp"><span>Carte d'exemple de l'aperçu</span><div class="row">${SAMPLES.map(([k, l]) => `<button class="chip${SAMPLE === k ? " on" : ""}" data-a="dsample" data-v="${k}">${l}</button>`).join("")}</div><p class="sm">Pour tester les cas extrêmes ; s'applique à toutes les raretés de l'aperçu, rien n'est enregistré.</p></div>` + accHTML() + netHTML() + badgeDevHTML() + `<div class="grp"><span>CSS libre</span><textarea class="css" data-dp="css" spellcheck="false" placeholder="#wcx .cd.r-SR{--frame:linear-gradient(115deg,#8A5E12,#FFF4C8,#7A5210)}">${esc(D.css || "")}</textarea>
      <p class="sm">S'ajoute après tous les réglages. Classes : #wcx .cd (carte), .pp (intérieur), .r-C .r-PC .r-R .r-SR .r-UR .r-L (raretés, variable --frame), .f-r-C … .f-r-L (fond de la rareté), .f-standard .f-relief .f-negatif .f-poly .f-verre .f-letterpress .f-nuit (style propre à une carte), .nm (nom), .im (image), .sb (stats), .sh (calque de brillance), .cd.mini (vignettes).</p></div>
      <div class="grp"><span>Partager ce design</span><button class="btn dcopy" data-a="dcopy">Copier l'apparence de ${dRar}</button><div class="row"><button class="btn" data-a="dexport" data-v="file">Exporter wcx-design.json</button><button class="btn ghost" data-a="dexport" data-v="copy">Copier le code</button><button class="btn ghost" data-a="dimport">Importer…</button></div>
      <p class="sm">Envoie le fichier à Claude pour en faire le design par défaut de la prochaine version.</p><input class="dfile" type="file" accept="application/json,.json" hidden></div>
      <div class="row"><button class="btn danger" data-a="dreset">Revenir au design livré</button></div>`;
    return body;
  }
  function exportDesign(how) {
    const txt = JSON.stringify(D, null, 2);
    if (how === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Code du design copié"), () => prompt("Copie ce code :", txt)); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = "wcx-design.json"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("wcx-design.json exporté");
  }

  /* ---------- habillage des pages de WikiMasters ----------
     WikiUI pose ses vignettes PAR-DESSUS les cartes du site et change l'apparence de la page ; elle ne déplace, ne touche et n'envoie rien.
     Nos vignettes ne captent aucun toucher : le doigt arrive toujours sur la vraie carte du site.
     Page ou carte non reconnue = laissée telle quelle. ✕ (UI.off) remet la page d'origine.
     Repères posés par markSite() : data-wcs sur <html> (page) et data-wcs-… sur les éléments ; les styles sont à la fin de styles.css. */
  const SITEP = { collection: "la collection", echange: "le choix des cartes", detail: "le détail de l'échange", marche: "le marché", paquet: "le paquet", globale: "toutes les cartes" };
  const siteCols = k => k === "paquet" ? 1 : k === "collection" && wvOn() && wvOn().id !== "tous" ? Math.max(1, Math.min(4, wvOn().cols || 4)) : ["collection", "marche", "globale", "echange"].includes(k) && UI.site && [1, 2, 3].includes(UI.site[k]) ? UI.site[k] : 4; // cartes de large sur téléphone, un choix par page
  let WCS = null, WCSobs = null, WCSraf = 0, WCSix = null;
  /* fenêtre « Échanger avec X » : reconnue à son champ de recherche et à son bouton « Envoyer… » */
  function sitePanel() {
    for (const p of document.querySelectorAll(".sheet-panel")) if (p.querySelector('input[placeholder^="Rechercher"]') && [...p.lastElementChild.querySelectorAll("button")].some(b => /^Envoyer/.test(b.textContent.trim()))) return p;
    return null;
  }
  function siteZone() {
    if (UI.off || !document.body) return null;
    if (/^\/pulls\/?$/.test(location.pathname)) { const m = document.querySelector("main"); return m && m.querySelector('[class*="animate-card-flip"] [class*="glow-"]') ? ["paquet", m] : null; } // révélation d'un paquet : une grande carte
    if (/^\/collection\/?$/.test(location.pathname)) { const m = document.querySelector("main"); return m ? ["collection", m] : null; }
    if (/^\/global-collection\/?$/.test(location.pathname)) { const m = document.querySelector("main"), h = m && m.querySelector("h1"); return h && h.textContent.trim() === "Collection Globale" ? ["globale", m] : null; }
    if (/^\/marketplace\/?$/.test(location.pathname)) { const m = document.querySelector("main"), h = m && m.querySelector("h1"); return h && h.textContent.trim() === "Marché" ? ["marche", m] : null; } // la page d'une enchère (/marketplace/…) reste celle du site
    if (/^\/trades(\/|$)/.test(location.pathname)) { const p = sitePanel(); if (p) return ["echange", p]; const d = [...document.querySelectorAll(".sheet-panel")].find(x => { const h = x.querySelector("h2"); return h && /^Détail de l.échange$/.test(h.textContent.trim()); }); return d ? ["detail", d] : null; }
    return null;
  }
  const sNum = t => +String(t).replace(/\D/g, "");
  const sKey = (t, r, a, d) => [t, r, a, d].join("\u0001");
  const RSH = /^(C|PC|R|SR|UR|L)(?![\p{L}\p{N}])[^\p{L}\p{N}]*$/u; // pastille de rareté ; un signe après la lettre (« L ✦ ») = carte shiny
  /* ce que montre une carte du site ; null si elle n'est pas reconnue */
  /* pastille « L », « L ✦ » ; à défaut, plus profond dans la carte ou suivie d'un mot caché (« L ✦ Shiny ») : hors du bloc de texte, pour ne pas lire le titre d'un article */
  function siteBadge(el, h) {
    const L = [...el.children].filter(x => !x.classList.contains("wcx-in")), d = L.map(x => x.textContent.trim().match(RSH)).find(Boolean); if (d) return { r: d[1], sh: d[0] !== d[1] };
    for (const x of L) if (!x.contains(h)) for (const y of [x, ...x.querySelectorAll("*")]) { const t = y.textContent.trim(), m = t.length < 24 && t.match(/^(C|PC|R|SR|UR|L)(?![\p{L}\p{N}])[^\p{L}\p{N}]*(shiny|brillante?)?$/iu); if (m && m[1] === m[1].toUpperCase()) return { r: m[1], sh: t !== m[1] || !!x.querySelector("svg") }; }
    return null;
  }
  function siteRead(el) {
    const q = s => [...el.querySelectorAll(s)].find(x => !x.closest(".wcx-in")), h = q("h3"), st = [...el.querySelectorAll("svg.lucide-swords,svg.lucide-shield")].filter(x => !x.closest(".wcx-in"));
    if (!h || st.length !== 2) return null;
    const rb = siteBadge(el, h); if (!rb) return null;
    const t = h.textContent.trim(), im = [...el.querySelectorAll("img[alt]")].find(x => x.alt === t && !x.closest(".wcx-in")), p = h.nextElementSibling;
    const fav = q('button[aria-label*="favoris"]'), lb = [...el.querySelectorAll('[class*="bg-amber"]')].find(x => !x.closest(".wcx-in") && x.textContent.trim()), lt = lb ? lb.textContent.trim() : "";
    return { t, r: rb.r, sh: rb.sh, a: sNum(st[0].parentNode.textContent), d: sNum(st[1].parentNode.textContent), cat: p && p.tagName === "P" ? p.textContent.trim() : "",
      tags: [...el.querySelectorAll('span[class*="rounded-full"]')].filter(x => !x.closest(".wcx-in") && x.style.borderColor).map(x => ({ name: x.textContent.trim(), c: x.style.borderColor })),
      am: (x => x ? { n: x.title, l: x.textContent.trim() } : null)([...el.querySelectorAll("span[title]")].find(x => !x.closest(".wcx-in") && x.querySelector(":scope>svg.lucide-users"))), // amis cités sur la carte (Collection Globale)
      own: !!q('[title="Dans ta collection"]'), im, src: im ? im.currentSrc || im.src : "", star: fav ? /^Retirer/.test(fav.getAttribute("aria-label")) : /favori/i.test(lt) ? true : null, lb: lt };
  }
  function siteIndex() {
    const by = new Map(), ti = new Map();
    for (const e of all()) { const c = e.card, k = sKey(c.wikipedia_title, rarOf(e), c.atk, c.def); (by.get(k) || by.set(k, []).get(k)).push(e); if (!ti.has(c.wikipedia_title)) ti.set(c.wikipedia_title, c); }
    return { by, ti };
  }
  const hexOf = s => { const m = String(s).match(/[\d.]+/g); return m && m.length > 2 ? "#" + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, "0")).join("") : "#888888"; };
  /* l'exemplaire du joueur (à égalité : mêmes étiquettes et même favori que sur la page), sinon une carte dessinée avec ce que montre le site */
  function siteEntry(s, other) { // other : carte d'un autre joueur (Marché), jamais l'exemplaire du joueur, ses étiquettes ni son favori
    if (!WCSix) WCSix = siteIndex();
    { const e = !other && WCS && WCS.k === "paquet" && PKP && PKP.seen && pkCard(); if (e && e.card.wikipedia_title === s.t && rarOf(e) === s.r) return s.star == null || !!e.starred === s.star ? e : Object.assign({}, e, { starred: s.star }); } // paquet : la carte reçue, telle que le site l'a envoyée
    const L = other ? null : WCSix.by.get(sKey(s.t, s.r, s.a, s.d));
    if (L) {
      const sc = e => (!!e.is_shiny === s.sh ? 4 : 0) + (s.star == null || !!e.starred === s.star ? 2 : 0) + (s.tags.every(t => /^\+\d+$/.test(t.name) || (e.tags || []).some(x => x.name === t.name)) ? 1 : 0);
      const e = L.length > 1 ? L.reduce((x, y) => sc(y) > sc(x) ? y : x) : L[0];
      return (s.star == null || !!e.starred === s.star) && !!e.is_shiny === s.sh ? e : Object.assign({}, e, { starred: s.star == null ? e.starred : s.star, is_shiny: s.sh });
    }
    const k = WCSix.ti.get(s.t) || {}; // même article déjà dans la collection : qualité, popularité et prix connus
    return { id: "", count: 1, starred: !!s.star, is_shiny: s.sh, snapshot_rarity: s.r, tags: s.tags.filter(t => !/^\+\d+$/.test(t.name)).map(t => ({ id: "", name: t.name, color: hexOf(t.c) })),
      card: Object.assign({}, k, { id: k.id || "", wikipedia_title: s.t, category: s.cat, rarity: s.r, atk: s.a, def: s.d, image_url: s.src || null, hide_image: false }) };
  }
  const OWNI = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const AMII = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/></svg>';
  function siteFlou(el, s) { // le site floute cette image (Contenu sensible) : notre vignette, posée par-dessus, la floute aussi (0.52)
    if (!s.im) return true; for (let e = s.im; e; e = e.parentElement) { if (/blur\(/.test(getComputedStyle(e).filter)) return true; if (e === el) break; }
    const r = s.im.getBoundingClientRect(); return [...el.querySelectorAll('[class*="backdrop-blur"]')].some(x => { if (x.closest(".wcx-in") || !/blur\(/.test(getComputedStyle(x).backdropFilter || getComputedStyle(x).webkitBackdropFilter || "")) return false; const q = x.getBoundingClientRect(); return q.width * q.height > r.width * r.height * .5; });
  }
  function siteDress(el, full, ctx) { // ctx : { big, other } pour la fiche ; sinon d'après la page
    const o = el._wcs || (el._wcs = {}), ours = el.querySelector(":scope>.wcx-in"), s = siteRead(el);
    if (!s) { if (ours) ours.remove(); el.removeAttribute("data-wcs-card"); o.k = null; return; }
    const fl = siteFlou(el, s) || sensOf({ wikipedia_title: s.t, category: s.cat }), vid = !ctx && WVE && WVE.get(el), vd = vid && DB[vid], vk = WCS && WCS.k === "collection" && document.documentElement.hasAttribute("data-wcs-wv") ? WVC : null; if (!ctx && WCS && WCS.k === "collection") wvStar(el, o, s);
    const big = ctx ? ctx.big : WCS && (WCS.k === "paquet" || innerWidth < 500 && siteCols(WCS.k) === 1), mk = ctx ? ctx.other : WCS && (WCS.k === "marche" || WCS.k === "globale" || !!WCS.ami), own = s.own || !!(!ctx && WCS && (WCS.ami || WCS.k === "globale") && WCSix && WCSix.ti.has(s.t)), k = JSON.stringify([vid || "", big, mk, own, s.t, s.r, s.sh, s.a, s.d, s.star, s.lb, s.own, s.am, s.tags, !!s.src, fl, big ? s.cat : ""]);
    if (ours && o.k === k && !full) return;
    let E = vd && !mk && vd.card.wikipedia_title === s.t && rarOf(vd) === s.r ? (s.star == null || !!vd.starred === s.star ? vd : Object.assign({}, vd, { starred: s.star })) : siteEntry(s, mk); if (big && s.cat.length > (E.card.category || "").length) E = Object.assign({}, E, { card: Object.assign({}, E.card, { _tx: s.cat }) }); // grande carte : le même texte que le site (extrait de l'article)
    const KD = vk && vk.dup && vk.v.dup && vd && vk.dup.members.has(vid) ? `<div class="wkp${vk.dup.keep.has(vid) ? " k" : ""}">${vk.dup.keep.has(vid) ? "Gardé" : "En trop"} · ${esc(dshort(vd.obtained_at))}</div>` : ""; let h = KD + `<div class="tile">${card(E, !big)}${mk ? "" : wishPill(E, ctx || !WCS || WCS.k !== "echange" ? "" : amiName(WCS.z))}</div>${s.lb && !/favori/i.test(s.lb) ? `<div class="wlb">${esc(s.lb)}</div>` : ""}${mk && own ? `<div class="wown">${OWNI}<span>Possédée</span></div>` : ""}${ctx && !mk && s.star === false ? '<div class="wst0"><svg viewBox="0 0 24 24" width="22" height="22" fill="rgba(0,0,0,.25)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg></div>' : ""}${s.am ? `<div class="wam">${AMII}<span>${esc(s.am.l)}</span></div>` : ""}`;
    if (s.src) h = h.replace(/(<img loading="lazy" decoding="async" alt="" src=")[^"]*"/, (m, a) => a + esc(s.src) + '"' + (s.im.crossOrigin != null ? ` crossorigin="${esc(s.im.crossOrigin)}"` : "")); // l'image que le site a déjà chargée
    if (fl && !/<div class="cd bl /.test(h)) h = h.replace('<div class="cd ', '<div class="cd bl ');
    o.k = k; if (ours && o.h === h) return; o.h = h;
    const d = ours || document.createElement("div"); d.className = "wcx-in"; d.setAttribute("aria-hidden", "true"); d.innerHTML = h;
    if (!ours) el.appendChild(d);
    el.setAttribute("data-wcs-card", "");
  }
  const siteMark = (el, v) => { if (el && el.getAttribute("data-wcs-el") !== v) el.setAttribute("data-wcs-el", v); };
  /* « Sélectionner » flottant en bas à droite. position:fixed suivrait la page (bloc du site en will-change) : le bouton est « collant » (sticky), et --wcs-fb corrige sa hauteur d'après sa vraie place,
     juste au-dessus de la barre du bas du site, ou de sa barre de sélection quand elle est là */
  function siteFloat(z, b, bar) {
    if (b.getAttribute("data-wcs-d") === "sel") return; // il est dans la barre du bas (13-barre.js)
    const mx = z.scrollHeight - z.clientHeight; if (innerWidth >= 500 || (mx > 160 && z.scrollTop > mx - 160)) return; // tout en bas, il s'arrête avec la page
    const nav = [...document.querySelectorAll("nav")].map(x => [x, x.getBoundingClientRect()]).find(([x, r]) => !root.contains(x) && r.height && r.top > innerHeight * .6), r = bar && bar.getBoundingClientRect();
    const y = Math.min(nav ? nav[1].top : innerHeight, r && r.height ? r.top : innerHeight, z.getBoundingClientRect().bottom) - 10, o = parseFloat(z.style.getPropertyValue("--wcs-fb")) || 0, d = Math.round(b.getBoundingClientRect().bottom - y);
    if (Math.abs(d) > 1) z.style.setProperty("--wcs-fb", Math.max(0, o + d) + "px");
  }
  /* Marché : haut de page, et sous chaque carte la mise et le temps restant */
  function markMarket(z) {
    for (const b of z.querySelectorAll('button[class*="rounded-full"]')) { const t = b.textContent.trim(); if (/^(C|PC|R|SR|UR|L)$/.test(t)) { b.setAttribute("data-wcs-r", t); siteMark(b.parentNode, "rars"); } }
    const s = [...document.querySelectorAll(".card-frame.fixed")].find(x => /cartes? sélectionnée/.test(x.textContent)); siteMark(s, "selbar");
    const H = z.querySelector("h1"), B = H.parentNode, T = B.parentNode, sb = T.children.length === 2 && T.querySelector(":scope>button");
    if (B.children.length === 2 && sb && sb.querySelector("svg") && /^(Sélectionner|Quitter la sélection)$/.test(sb.textContent.trim())) { siteMark(T, "titre"); siteMark(B, "titre2"); siteMark(sb, "sel"); siteFloat(z, sb, s); }
    const tb = T.nextElementSibling; if (tb && tb.children.length > 1 && [...tb.children].every(x => x.tagName === "BUTTON") && tb.firstElementChild.textContent.trim() === "Parcourir") siteMark(tb, "tabs");
    const inp = z.querySelector('input[placeholder^="Rechercher"]'), row = inp && inp.parentNode.parentNode, go = row && row.querySelector(":scope>button");
    if (go && row.children.length === 3 && row.lastElementChild.tagName === "SELECT" && go.textContent.trim() === "Rechercher" && go.querySelector("svg")) { siteMark(row, "msearch"); siteMark(go, "go"); }
    for (const a of z.querySelectorAll('a[href*="/marketplace/"]')) {
      const c = a.querySelector('[class*="glow-"]'), w = c && c.parentNode, f = w && w.parentNode, i = w && w.nextElementSibling; if (!i || !a.parentNode.parentNode) continue;
      siteMark(a, "vente"); siteMark(f, "vbloc"); siteMark(w, "case"); siteMark(a.parentNode.parentNode, "grid");
      if (w.previousElementSibling && w.previousElementSibling.tagName === "SPAN") siteMark(w.previousElementSibling, "etat");
      for (const x of i.children) { // Parcourir, Mes ventes, Mes enchères : mise et durée ; Gagnées et Historique : prix payé, ou « Non vendue »
        const l = (x.firstElementChild || x).textContent.trim(), two = x.children.length === 2, v = two && /^Mise /.test(l) ? l === "Mise de départ" ? "mise0" : "mise" : two && /^(Achetée|Vendue) pour/i.test(l) ? "mise1" : /^Non vendue/i.test(l) ? "misex" : two && l === "Durée" ? /^Terminée$/i.test(x.lastElementChild.textContent.trim()) ? "fini" : "fin" : ""; // mise0 : personne n'a encore enchéri
        if (v) { siteMark(x, v); siteMark(i, "vinfo"); }
      }
      if (i.nextElementSibling && /^Vendu par /.test(i.nextElementSibling.textContent.trim())) siteMark(i.nextElementSibling, "vendeur");
    }
  }
  /* repères de la page : seulement des attributs, sur les éléments reconnus */
  function markSite(k, z) {
    if (k === "paquet") return;
    if (k === "marche") return markMarket(z);
    if (k === "collection" || k === "globale") {
      for (const b of z.querySelectorAll('button[class*="rounded-full"]')) if (/^(C|PC|R|SR|UR|L)$/.test(b.textContent.trim())) b.setAttribute("data-wcs-r", b.textContent.trim());
      const s = [...document.querySelectorAll(".card-frame.fixed")].find(x => /cartes? sélectionnée/.test(x.textContent)); siteMark(s, "selbar");
      for (const b of z.querySelectorAll("button")) { const t = b.textContent.trim(); if (t === "← Précédent" || t === "Suivant →") { siteMark(b, t[0] === "←" ? "prev" : "next"); siteMark(b.parentNode, b.parentNode.nextElementSibling ? "pager" : "pagerb"); } } // seulement si le texte est exactement celui-là : on le remplace par une flèche
      const H1 = z.querySelector("h1"), gl = k === "globale", T1 = H1 && (gl ? H1.parentNode.parentNode : H1.parentNode), sb = T1 && T1.children.length === 2 && T1.querySelector(":scope>button"); if (sb && sb.querySelector("svg") && /^(Sélectionner|Quitter la sélection)$/.test(sb.textContent.trim())) { siteMark(T1, "titre"); if (gl) siteMark(H1.parentNode, "titre2"); siteMark(sb, "sel"); siteFloat(z, sb, s); }
      if (gl) for (const b of z.querySelectorAll("button")) if (b.textContent.trim() === "Liste de souhaits") siteMark(b, "wish");
      return;
    }
    siteMark(z, "panel");
    if (k === "detail") { const H = z.querySelector("h2"), c = [...z.children].find(x => x.contains(H)); siteMark(c, "head"); siteTop(z, c); const x = c && c.querySelector('button[aria-label="Fermer"]'); siteMark(x, "x"); croixCale(z, x); return; }
    const inp = z.querySelector('input[placeholder^="Rechercher"]'), row = inp.parentNode, H = z.querySelector("h2"); siteMark(row, "search"); siteMark([...row.children].find(x => x !== inp && x.querySelector("button")), "filters");
    siteMark(z.lastElementChild, "foot");
    for (const c of z.children) {
      if (H && c.contains(H)) siteMark(c, "head");
      else if (c.children.length === 2 && [...c.children].every(x => x.tagName === "BUTTON") && c !== z.lastElementChild) siteMark(c, "tabs");
      else if (c.querySelector("svg.lucide-arrow-left-right") && !c.querySelector("button,input")) siteMark(c, [...c.querySelectorAll("span")].every(x => /^[^:]+ : \d+ cartes?$/.test(x.textContent.trim())) ? "recap" : "recap+"); // recap+ : contient autre chose (des wikibidous), il reste affiché
      else if (c.contains(inp)) siteMark(c, "body");
    }
    const wb = [...z.querySelectorAll("span,p,label,h3,h4")].find(x => !x.closest(".wcx-in") && /^Wikibidous que /.test(x.textContent.trim())); if (wb) siteMark(wb.closest('[class*="border"]'), "wb");
    // téléphone : la fenêtre commence tout en haut, son titre passe sous la rangée ◈ WikiUI
    if (H) siteTop(z, z.querySelector('[data-wcs-el="head"]'));
    { const x = z.querySelector('[data-wcs-el="head"] button[aria-label="Fermer"]'); siteMark(x, "x"); croixCale(z, x, z.lastElementChild); }
  }
  function siteTop(z, T) {
    const f = root && root.querySelector(".fabs"); if (f && T) { const p = parseFloat(z.style.getPropertyValue("--wcs-pt")) || 0, y = Math.round(f.getBoundingClientRect().bottom - 2 - T.getBoundingClientRect().top), n = Math.max(0, Math.min(90, y)); if (Math.abs(n - p) > 1 && z.getAnimations({ subtree: false }).length === 0) z.style.setProperty("--wcs-pt", n + "px"); }
  }
  /* fiche d'une carte (0.46) : fenêtre du site avec les onglets Détails / Marché / Cadre, posée par-dessus n'importe quelle page. Couche à part : la page dessous garde son habillage.
     data-wcs-fi sur <html>, data-wcs-f sur les éléments. Cadres du site masqués (Gabriel, 26/12) : onglet Cadre retiré, notre carte partout ; ✕ les rend. */
  let WCSF = null;
  const fichePanel = () => { if (UI.off) return null; const t = document.querySelector('.sheet-panel [role="tablist"][aria-label="Vue de la carte"]'); return t && t.closest(".sheet-panel"); };
  /* Fiche d'une de MES cartes (0.47) : nos barres (ficheBars, même agencement que la fiche de WikiUI) dans FBAR, ajoutée à la fin de la fiche du site et rangée sous la carte par le CSS (order).
     Marché, Mettre aux enchères, Défausser et ★ (si on l'ajoute) : le VRAI bouton du site est posé, invisible, sur le dessin du nôtre ; c'est toujours lui que le doigt touche. Retirés de la barre, ils restent à leur place dans la page, à notre style. Sur ₩, un toucher court est gardé pour nous (prix), un appui long passe au site (onglet Marché). */
  let FBAR = null, FGAIN = "", FSTAR = null; // FGAIN : ce que rapporte la défausse, lu sur le bouton du site
  // FSTAR : l'étoile telle que le site la montre
  function ficheBarre() {
    const e = PKP && PKP.fi && pkCard(), en = !WCSF && ENCH, w = e && (en ? en.w : PKP.fi.parentNode && PKP.fi.parentNode.parentNode); if (!w || !(WCSF || en)) return ficheBarreOff();
    if (!FBAR) FBAR = hote();
    const B = ficheBars(FSTAR == null || FSTAR === !!e.starred ? e : Object.assign({}, e, { starred: FSTAR }), { pm: false, last: false }), K = en || PKP.ent ? ["acts"] : B.f.order.filter(k => k !== "tags"), h0 = K.map(k => B.f.hide.includes(k) ? B.ed ? B.off(k) : "" : B.bar(k)).join("").replace(/ data-long="sellsite"/g, "").replace(/data-a="sellsite"/g, `data-a="siteno" data-v="sell"${FSTAR ? ' data-no="1"' : ""}`).replace(/<button class="ib rcy"[^>]*>.*?<\/button>/g, `<button class="ib rcy" data-a="siteno" data-v="disc"${FSTAR ? ' data-no="1"' : ""} title="Défausser" aria-label="Défausser">${IC.recy}${FGAIN ? `<small>${esc(FGAIN)}</small>` : ""}</button>`).replace(/data-a="tagsheet"/g, 'data-a="pkall"').replace(/data-a="thsheet"/g, 'data-a="pkth"'), S = WCSF || en.P, h = B.ed ? h0 : [["mk", "mkb"], ["wish", "wsb"]].reduce((t, [k, c]) => S.querySelector(`[data-wcs-f=${k}]`) ? t : t.replace(new RegExp(`<button class="ib ${c}"[^>]*>.*?</button>`), ""), en || PKP.ent ? enchBtn(h0, e) : h0) + (FCR || S.querySelector("[data-wcs-f=sig]") ? `<div class="fcr">${S.querySelector("[data-wcs-f=sig]") ? `<span class="fsg">${IC.flag}Signaler l'image</span>` : ""}${FCR ? `<span class="fcc">Texte : Wikipédia, <a href="${esc(FCR)}" target="_blank" rel="noopener license">CC BY-SA 4.0</a></span>` : ""}</div>` : ""); // bouton que le site ne propose pas ici : absent
    FBAR.className = "wcx-in wcx-fi" + (lefty() ? " lefty" : "");
    if (FBAR._h !== h) { const s = FBAR.querySelector(".strip"), x = s ? s.scrollLeft : 0; FBAR._h = h; FBAR.innerHTML = h; const n = FBAR.querySelector(".strip"); if (n) n.scrollLeft = x; }
    if (FBAR.parentNode !== w) w.appendChild(FBAR);
    S.toggleAttribute("data-wcs-fm", true); S.toggleAttribute("data-wcs-ed", !!FED); if (WCSF && WCSF.scrollLeft) WCSF.scrollLeft = 0; ficheCale();
  }
  function ficheBarreOff() { if (FBAR) { FBAR.remove(); FBAR._h = null; } for (const p of document.querySelectorAll("[data-wcs-fm]")) { for (const k of ["fm", "mk", "vb", "ed"]) p.removeAttribute("data-wcs-" + k); } for (const x of document.querySelectorAll("[data-wcs-pose]")) { x.removeAttribute("data-wcs-pose"); x.style.removeProperty("--px"); x.style.removeProperty("--py"); x.style.removeProperty("--pw"); x.style.removeProperty("--ph"); } }
  /* pose les vrais boutons du site sur les nôtres (position mesurée, rien n'est déplacé dans la page) */
  function ficheCale() {
    const p = WCSF || ENCH && ENCH.P; if (!p || !FBAR) return; const lib = !FED && !p.hasAttribute("data-wcs-mk");
    const pose = (el, on) => { if (!el) return false; const o = on && el.offsetParent; if (!on || !o) { if (!on) el.removeAttribute("data-wcs-pose"); if (!on) return false; }
      if (!el.hasAttribute("data-wcs-pose")) el.setAttribute("data-wcs-pose", ""); const q = el.offsetParent; if (!q) return false; const a = q.getBoundingClientRect(), r = on.getBoundingClientRect(), S = { "--px": r.left - a.left - q.clientLeft + q.scrollLeft, "--py": r.top - a.top - q.clientTop + q.scrollTop, "--pw": r.width, "--ph": r.height };
      for (const k in S) { const v = Math.round(S[k]) + "px"; if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); } return true; };
    pose(p.querySelector("[data-wcs-f=mk]"), lib && (FBAR.querySelector(".facts .mkb") || !(ENCH && !WCSF) && FBAR.querySelector(".facts .pw"))); pose(p.querySelector("[data-wcs-f=wish]"), lib && FBAR.querySelector(".facts .wsb")); pose(p.querySelector("[data-wcs-f=sig]"), !FED && FBAR.querySelector(".fsg"));
    const vb = !FED && !p.hasAttribute("data-wcs-vb"); for (const [k, c] of [["sell", ".sell"], ["disc", ".rcy"]]) pose(p.querySelector(`[data-wcs-f=${k}]`), vb && FBAR.querySelector(".facts " + c));
    const s = [...p.querySelectorAll('[data-wcs-card] button[aria-label*="favoris"]')].find(x => !x.closest(".wcx-in")); pose(s && s.parentNode, !FED && FBAR.querySelector(".facts .star"));
  }
  { let t0 = 0, lt = 0, lg = false; const mk = ev => { const x = ev.target.closest && ev.target.closest("[data-wcs-f=mk][data-wcs-pose]"); return x && FBAR && !FBAR.querySelector(".facts .mkb") ? x : null; }, nous = () => FBAR && FBAR.querySelector(".facts .pw");
    document.addEventListener("pointerdown", ev => { clearTimeout(lt); lg = false; if (!mk(ev)) return; t0 = Date.now(); lt = setTimeout(() => { lg = true; haptic(); const b = nous(); if (b) b.classList.add("lp"); }, 550); }, true);
    const fin = ev => { clearTimeout(lt); if (!lg) return; lg = false; setTimeout(() => { const b = nous(); if (b) b.classList.remove("lp"); if (WCSF && WCSF.querySelector('[data-wcs-f=mk][aria-selected="false"]') && WCSF.hasAttribute("data-wcs-fc")) { WCSF.setAttribute("data-wcs-mk", ""); ficheCale(); } }, 700); }; // le téléphone a annulé l'appui long : le bouton Marché du site s'affiche
    for (const n of ["pointerup", "pointercancel"]) document.addEventListener(n, fin, true);
    document.addEventListener("contextmenu", ev => { if (mk(ev)) ev.preventDefault(); }, true);
    document.addEventListener("click", ev => { if (UI.off || !mk(ev) || (t0 && Date.now() - t0 >= 550)) return; ev.preventDefault(); ev.stopImmediatePropagation(); const b = nous(); if (b) { haptic(); act("price", b); } }, true); }
  function ficheOff() {
    if (!WCSF) return; const p = WCSF; ficheBarreOff(); WCSF = null; document.documentElement.removeAttribute("data-wcs-fi");
    for (const x of p.querySelectorAll(".wcx-in")) { delete x.parentNode._wcs; x.parentNode.removeAttribute("data-wcs-card"); x.remove(); }
    for (const x of [p, ...p.querySelectorAll("[data-wcs-f]")]) x.removeAttribute("data-wcs-f");
    p.removeAttribute("data-wcs-fc"); p.removeAttribute("data-wcs-lf"); pkFiche(null);
  }
  function ficheScan(full) {
    const p = fichePanel(); if (WCSF && WCSF !== p) ficheOff(); if (!p) return;
    WCSF = p; if (!document.getElementById("wcx-site")) siteStyle(); if (full) WCSix = null;
    const de = document.documentElement, m = (el, v) => { if (el && el.getAttribute("data-wcs-f") !== v) el.setAttribute("data-wcs-f", v); }; if (!de.hasAttribute("data-wcs-fi")) de.setAttribute("data-wcs-fi", "");
    const T = p.querySelector('[role="tablist"]'); m(p, "panel"); m(T, "tabs"); for (const b of T.children) { const k = { Cadre: "cadre", "Marché": "mk", "Détails": "det" }[b.textContent.trim()]; if (k) m(b, k); } m(p.querySelector(':scope>button[aria-label="Fermer"]'), "x");
    const h = [...p.querySelectorAll("h3")].find(x => !x.closest(".wcx-in") && x.closest('[class*="glow-"]')), el = h && h.closest('[class*="glow-"]'); p.toggleAttribute("data-wcs-fc", !!el); p.toggleAttribute("data-wcs-lf", lefty());
    if (!el) { ficheBarreOff(); return pkFiche(null); } // onglet Marché : le site retire la carte
    m(el.parentNode, "carte"); const s = siteRead(el), mine = !!s && s.star != null, e = mine && siteEntry(s), o = e && e.id && DB[e.id]; // pas de bouton favori : carte d'un autre joueur
    if (o && !!o.starred !== s.star && !all().some(x => x.id !== o.id && dkey(x) === dkey(o))) { o.starred = s.star; saveCards(); } // l'étoile vient d'être touchée sur le site
    FSTAR = mine ? s.star : null; const cr = credSite(p), au = !mine && s ? entSite(s, p, s.t + s.r + s.a + s.d) : null; FCR = cr ? cr.u : null; siteDress(el, full, { big: true, other: !mine }); ficheInfos(p, m, o || au, cr, !o); if (!o && !au) ficheBarreOff(); pkFiche(o ? o.id : au ? "ench" : null, el, au || undefined); // carte d'un autre joueur : même écran, sans ce qui ne vaut que pour les siennes
  }
  /* onglet Détails : ce que nos blocs montrent déjà est masqué (catégorie, étiquettes du site, Q-Score / exemplaires / vues, lien Wikipédia, bandeau « Carte en favori »). Tout est revérifié à chaque passage :
     le site peut réutiliser un bloc pour autre chose (boutons vendre, défausser). Un bloc qui contient un de ces boutons n'est jamais masqué */
  /* « Texte de l'article : CC BY-SA » du site : le crédit passe en petit au bas de notre carte (Gabriel, 27/12), avec le même lien vers la licence */
  function credSite(p) {
    const x = [...p.querySelectorAll("p,div,span,small")].filter(x => !x.closest(".wcx-in,[data-wcs-card]") && /^Texte de l.article\s*:/.test(x.textContent.trim()) && x.textContent.length < 160 && !x.querySelector("button,input")).pop(); if (!x) return null;
    const a = x.querySelector('a[href*="creativecommons.org"]'); return { el: x, u: a ? a.href : "https://creativecommons.org/licenses/by-sa/4.0/deed.fr" };
  }
  const wishSite = p => [...p.querySelectorAll("button")].find(x => !x.closest(".wcx-in,[data-wcs-card]") && /liste de souhaits|à ma liste|de ma liste/i.test([x.getAttribute("aria-label"), x.title, x.textContent].join(" ")));
  let FCR = null; // lien de la licence du texte affiché, repris sur la ligne de « Signaler l'image »
  const entSite = (s, p, k) => { const E = siteEntry(s, true), w = [...p.querySelectorAll('a[href*="wikipedia.org/wiki/"]')].find(x => !x.closest(".wcx-in")); return Object.assign({}, E, { id: "ench", k, card: Object.assign({ q_score: null, pageviews: null }, E.card, { wikipedia_url: E.card.wikipedia_url || w && w.href || "" }) }); };
  function ficheInfos(p, m, o, cr, au) {
    const tx = x => x.textContent.trim(), ST = /^(Q-Score|Exemplaires|Vues)\b[^:]*:/, F = [...p.querySelectorAll("p,div,span,li")].filter(x => !x.closest(".wcx-in,[data-wcs-card]")), M = new Map(), non = /Vendre|Défausser|enchère|Signaler/i;
    if (o) {
      const q = F.filter(x => /^Q-Score\s*:/.test(tx(x))).pop(); let P = q; while (P && P !== p && P.children.length < 2) P = P.parentElement; if (P && P !== p && P.children.length > 1 && [...P.children].every(x => ST.test(tx(x)))) M.set(P, "vu");
      const l = p.querySelector("svg.lucide-lock"); let v = l && l.parentElement; while (v && v !== p && !tx(v)) v = v.parentElement; if (v && v !== p && /^Carte en favori/.test(tx(v)) && !v.querySelector("button,a,input")) M.set(v, "vu");
      const a = [...p.querySelectorAll('a[href*="wikipedia.org"]')].find(x => /^Voir l.article/.test(tx(x))); if (a && fl().acts.includes("art")) M.set(a, "vu");
      const i = p.querySelector('input[placeholder^="Ajouter une étiquette"]'), T = p.querySelector("h2"); let b = i; while (b && b.parentElement && b.parentElement !== p && !(T && b.parentElement.contains(T)) && !(q && b.parentElement.contains(q)) && !(a && b.parentElement.contains(a)) && !(FBAR && b.parentElement.contains(FBAR)) && !non.test(tx(b.parentElement))) b = b.parentElement; if (b) { M.set(b, "vu"); const t = b.previousElementSibling; if (t && /^étiquettes$/i.test(tx(t))) M.set(t, "vu"); }
      const c = o.card.category && F.find(x => !x.children.length && tx(x) === o.card.category); if (c) M.set(c, "vu");
    }
    if (cr && o) M.set(cr.el, "vu"); { const g = [...p.querySelectorAll("button,a")].find(x => !x.closest(".wcx-in,[data-wcs-card]") && /^Signaler l.image$/.test(tx(x))); if (g && o) M.set(g, "sig"); } { const w = wishSite(p); if (w) M.set(w, "wish"); }
    if (o && !au) { // boutons du site : Mettre aux enchères et Défausser
      const B = [...p.querySelectorAll("button")].filter(x => !x.closest(".wcx-in,[data-wcs-card]")), v = B.find(x => /^Mettre aux enchères$/.test(tx(x))), d = B.find(x => /^Défausser\b/.test(tx(x)));
      if (v) M.set(v, "sell"); if (d) M.set(d, "disc"); FGAIN = d ? (tx(d).match(/\+\s*\d+/) || [""])[0] : "";
    }
    for (const x of p.querySelectorAll("[data-wcs-f=sell],[data-wcs-f=disc],[data-wcs-f=wish],[data-wcs-f=sig]")) if (!M.has(x)) { x.removeAttribute("data-wcs-f"); x.removeAttribute("data-wcs-pose"); }
    for (const x of [...M.keys()]) { let P = x.parentElement; while (P && P !== p && !M.has(P) && !tx({ textContent: [...P.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("") }) && [...P.children].every(c => M.has(c)) && !P.contains(p.querySelector("[data-wcs-card]"))) { M.set(P, "nul"); P = P.parentElement; } } // bloc vidé : ni trait ni marge
    for (const x of p.querySelectorAll("[data-wcs-f=vu],[data-wcs-f=nul]")) if (!M.has(x)) x.removeAttribute("data-wcs-f");
    for (const [x, k] of M) m(x, k);
  }
  function siteScan(full) { zoneScan(full); try { ficheScan(full); } catch (e) { ficheOff(); } try { enchScan(full); } catch (e) { enchOff(); } try { navScan(); } catch (e) { navOff(); } try { profScan(full); } catch (e) { profOff(); } try { topScan(); actScan(); } catch (e) { topOff(); actOff(); } }
  function zoneScan(full) {
    if (!sensLocal.vu) { sensLocal.vu = 1; sensLocal(); } // « Contenu sensible » du site, une fois par chargement
    sitePage();
    const Z = siteZone(), k = Z ? Z[0] : "", de = document.documentElement;
    if (!Z || (WCS && WCS.z !== Z[1])) siteOff(); if (!Z) return;
    if (!document.getElementById("wcx-site")) siteStyle();
    const dk = k === "globale" ? "collection" : k; if (de.getAttribute("data-wcs") !== dk) de.setAttribute("data-wcs", dk); // même mise en forme que la Collection
    WCS = { k, z: Z[1] };
    if (de.style.getPropertyValue("--wcs-n") !== String(siteCols(k))) de.style.setProperty("--wcs-n", siteCols(k));
    de.toggleAttribute("data-wcs-g", lefty());
    if (full) WCSix = null; if (!WCSix) WCSix = siteIndex();
    markSite(k, Z[1]); try { dockScan(k, Z[1]); } catch (e) { dockOff(); } WCS.ami = k === "echange" ? amiTab(Z[1]) : "";
    const S = new Set(); // cartes : dans une case de la grille (collection) ou dans un bouton (choix des cartes)
    for (const h of Z[1].querySelectorAll("h3")) { if (h.closest(".wcx-in")) continue; const el = h.closest('[class*="glow-"]'), p = el && el.parentNode; if (k === "paquet") { if (el) S.add(el); continue; } if (k === "detail") { if (p) { S.add(el); siteMark(p, "grid"); } continue; } if (!p || (k === "echange" ? p.tagName !== "BUTTON" : k === "marche" ? p.getAttribute("data-wcs-el") !== "case" : !p.classList.contains("group"))) continue; S.add(el); if (k !== "marche") { const g = p.parentNode, a = g.previousElementSibling; siteMark(g, a && /^Sélectionnées/.test(a.textContent.trim()) ? "picked" : "grid"); } if (k !== "marche") siteMark(p, "case"); }
    if (WCS.ami) { const L = []; for (const el of S) { const x = siteRead(el); if (x) L.push(x); } amiSee(WCS.ami, L); }
    try { wvScan(k, Z[1], S); } catch (e) { wvOff(); }
    for (const el of S) try { siteDress(el, full); } catch (e) { const d = el.querySelector(":scope>.wcx-in"); if (d) d.remove(); el.removeAttribute("data-wcs-card"); }
    fabX();
  }
  /* ---------- page Échanges (0.42) : mise en forme seule, indépendante des fenêtres ouvertes par-dessus ----------
     data-wcs-p sur <html> = page ; data-wcs-t = rôle d'un élément reconnu ; data-wcs-rr = rareté d'une carte citée. Rien n'est déplacé dans la page. */
  const SITEPG = [["trades", /^\/trades\/?$/, "Échanges"], ["profile", /^\/profile(\/[^/]+)?\/?$/, "Mon Profil"], ["settings", /^\/settings\/?$/, ""]];
  let WCSP = "";
  function pageMarks(k, m, h1) {
    const M = new Map(), set = (el, v) => { if (el && !M.has(el)) M.set(el, v); }, txt = x => x.textContent.trim();
    const sub = h1.nextElementSibling || h1.parentNode.nextElementSibling; set(h1, "h1"); if (sub && sub.tagName === "P") set(sub, "sub");
    const TX = /^(Reçues|Envoyées|Historique)/, tb = [...m.querySelectorAll("button")].filter(b => TX.test(txt(b))), T = tb.length === 3 && tb.every(b => b.parentNode === tb[0].parentNode) && tb[0].parentNode;
    if (T) { set(T, "tabs"); tb.forEach((b, i) => set(b, "tab" + i)); }
    if (k === "settings") return setMarks(m, h1); if (k === "profile") profMarks(m, h1, set);
    if (k === "trades") {
      for (const b of m.querySelectorAll('button[aria-label^="Voir le détail"]')) {
        const F = b.closest(".card-frame"), L = b.children[1], mg = b.nextElementSibling; if (!F || b.children.length !== 2 || L.children.length !== 3 || !L.children[1].querySelector("svg")) continue; // structure inconnue : bloc laissé tel quel
        set(F, "tr"); set(b, "trb"); set(b.children[0], "trh"); set(L, "trl"); set(L.children[0], "trc"); set(L.children[1], "trx"); set(L.children[2], "trc");
        if (mg && /^Message/.test(mg.getAttribute("aria-label") || "")) set(mg, "msg");
        for (const s of L.querySelectorAll("span[title]")) { const x = txt(s).match(/^(C|PC|R|SR|UR|L)[^\p{L}\p{N}·]* · /u); if (x) { set(s, "cd"); if (s.getAttribute("data-wcs-rr") !== x[1]) s.setAttribute("data-wcs-rr", x[1]); } }
        const A = [...F.querySelectorAll("button")].filter(x => x !== b && x !== mg), R = { Accepter: "ok", "Contre-offre": "back", Refuser: "no" };
        if (A.length && A.every(x => R[txt(x)] && x.querySelector("svg") && x.parentNode === A[0].parentNode)) { set(A[0].parentNode, "acts"); for (const x of A) set(x, R[txt(x)]); }
      }
    }
    for (const x of document.querySelectorAll("[data-wcs-t]")) if (!M.has(x)) { x.removeAttribute("data-wcs-t"); x.removeAttribute("data-wcs-rr"); }
    for (const [x, v] of M) if (x.getAttribute("data-wcs-t") !== v) x.setAttribute("data-wcs-t", v);
  }
  function sitePage() {
    const g = !UI.off && SITEPG.find(x => x[1].test(location.pathname)), m = g && document.querySelector("main"), h1 = m && [...m.querySelectorAll("h1")].find(x => g[2] ? x.textContent.trim() === g[2] : setSecs(m).length), de = document.documentElement;
    if (!h1 || g[0] !== "settings") setOff();
    if (!h1) { if (WCSP) { WCSP = ""; de.removeAttribute("data-wcs-p"); if (!WCS) de.removeAttribute("data-wcs-g"); for (const x of document.querySelectorAll("[data-wcs-t]")) { x.removeAttribute("data-wcs-t"); x.removeAttribute("data-wcs-rr"); } } return; }
    if (!document.getElementById("wcx-site")) siteStyle();
    WCSP = g[0]; if (de.getAttribute("data-wcs-p") !== WCSP) de.setAttribute("data-wcs-p", WCSP); de.toggleAttribute("data-wcs-g", lefty()); pageMarks(WCSP, m, h1);
  }
  /* surveille la page tant qu'on est sur une page habillée : l'habillage est posé avant que le site n'affiche ses nouvelles cartes */
  const sitePath = () => !UI.off && (!!WCSF || !!fichePanel() || /^\/(collection|trades|marketplace|pulls|global-collection|settings|profile)(\/|$)/.test(location.pathname));
  function siteWatch() {
    if (!sitePath()) { if (WCSobs) { WCSobs.disconnect(); WCSobs = null; } return; }
    if (!WCSobs) { WCSobs = new MutationObserver(M => { if (WCSraf || (UI.open && !(WBACK && sheet)) || M.every(m => { const x = m.target.closest ? m.target : m.target.parentNode; return x && x.closest && x.closest('#wcx,.wcx-in,[data-wcs-el="fin"]'); })) return; WCSraf = requestAnimationFrame(() => { WCSraf = 0; siteScan(); }); }); WCSobs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-label", "src"] }); }
  }
  /* doré de WikiUI à la place du vert de WikiMasters, sur toutes les pages du site (la variable --color-accent du site) ; ✕ rend le vert */
  const siteGold = () => document.documentElement.toggleAttribute("data-wcs-or", !UI.off);
  function siteOff() {
    if (!WCS) return; WCS = null; dockOff(); wvOff();
    for (const x of document.querySelectorAll(".wcx-in")) { delete x.parentNode._wcs; x.remove(); }
    for (const a of ["data-wcs-card", "data-wcs-el", "data-wcs-r"]) for (const x of document.querySelectorAll(`[${a}]`)) { x.removeAttribute(a); x.style.removeProperty("--wcs-pt"); }
    for (const m of document.querySelectorAll("main")) m.style.removeProperty("--wcs-fb");
    document.documentElement.removeAttribute("data-wcs"); if (!WCSP) document.documentElement.removeAttribute("data-wcs-g"); document.documentElement.style.removeProperty("--wcs-n"); fabX();
  }
  /* les styles des cartes, recopiés pour nos vignettes posées dans la page : même force que dans WikiUI (:is garde le poids de #wcx) */
  function siteStyle() {
    // deux feuilles : la commune, lourde (police, dessins), écrite une seule fois ; celle du design, réécrite à chaque changement
    const nos = t => t.replace(/#wcx(?![\w-])/g, ":is(#wcx-0,.wcx-in)"), feuille = id => { let x = document.getElementById(id); if (!x) { x = document.createElement("style"); x.id = id; document.head.appendChild(x); } return x; };
    const base = feuille("wcx-site"), st = feuille("wcx-site-d"); if (!base.textContent) base.textContent = nos(CSS);
    const m = D.rad / 15 * 100; // arrondi des cartes de WikiUI, en % de la carte (5/7)
    st.textContent = nos(designCSS()) + `:is(#wcx-0,.wcx-in).wcx-in{position:absolute;inset:0;z-index:41;display:block}:is(#wcx-0,.wcx-in).wcx-in.wcx-fi{position:relative;inset:auto;z-index:auto}:is(#wcx-0,.wcx-in).wcx-in.wcx-dk{position:relative;inset:auto;z-index:auto;display:flex}:is(#wcx-0,.wcx-in).wcx-in:is(.wcx-vw,.wcx-tt){position:sticky;inset:var(--wcs-hs,0px) auto auto;z-index:30;display:block}:is(#wcx-0,.wcx-in).wcx-in.wcx-gb{position:static;display:contents}:is(#wcx-0,.wcx-in).wcx-in.wcx-dc{position:relative;inset:auto;z-index:auto;display:flex}html[data-wcs-al] :is(#wcx-0,.wcx-in).wcx-in.wcx-al{inset:auto 0 calc(100% + 6px);z-index:auto;display:flex}:is(#wcx-0,.wcx-in).wcx-in.wcx-sa{position:static;display:contents}:is(#wcx-0,.wcx-in).wcx-in:is(.wcx-set,.wcx-ps,.wcx-xv){position:relative;inset:auto;z-index:auto;display:block}:is(#wcx-0,.wcx-in).wcx-in.wcx-pk{inset:0 auto auto 50%;width:0;height:0;z-index:20}html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]){--wcs-rad:${m.toFixed(3)}% / ${(m * 5 / 7).toFixed(3)}%}` + RAR.map(r => `html[data-wcs] [data-wcs-r=${r}],html[data-wcs-p] [data-wcs-rr=${r}]{--rc:${rarLine(r)};--rg:${frameGrad(LK(r).cadre)};--rt:${rarInk(r)}}`).join("");
  }
  const amiBtn = () => WCS && WCS.ami && AMIS[WCS.ami] ? `<button class="mt" data-a="amiopen" data-v="${esc(WCS.ami)}" aria-label="Créer un thème d'après les étiquettes de ${esc(WCS.ami)}">${IC.book}</button>` : "";
  const siteBtn = () => WCS && WCS.k !== "paquet" && !DOCK && innerWidth < 500 && WCS.z.querySelector("[data-wcs-card]") ? `<button class="mt" data-a="sitecols" aria-label="Cartes de large dans ${SITEP[WCS.k]} : ${siteCols(WCS.k)}, toucher pour ${siteCols(WCS.k) === 2 ? 4 : 2}">${IC.dens(siteCols(WCS.k))}</button>${amiBtn()}` : amiBtn();
  let WCSdirty = false; const siteDirty = () => { WCSdirty = true; WVC = null; }; // collection, prix, réglages ou design changés
  setInterval(() => { if (!root || !dbReady || document.hidden) return; if (edOn) edSync(); siteGold(); if (UI.open && !(WBACK && sheet)) { WCSdirty = true; return; } siteWatch(); if (!WCS && !WCSP && !WCSF && !sitePath()) return; const f = WCSdirty; WCSdirty = false; siteScan(f); }, 500);
  /* ---------- vues de WikiUI dans la Collection de WikiMasters (0.50) ----------
     UI.wv = { id : vue choisie, d : réglages pas encore enregistrés (ou null), g : groupe ouvert (ou null) } ; absent = Collection normale du site (pilule « Toutes »).
     Vue directe : quand la page /collection demande ses cartes (/api/my-collection et /stats), WikiUI répond avec celles de la vue, prises dans la copie synchronisée (DB), 50 par page. Le site les dessine lui-même :
     ce sont ses vraies cartes et ses vrais boutons. Seulement les cartes du joueur, seulement sur /collection, seulement avec une vue ; ✕ (UI.off) rend la page normale. Aucune requête n'est envoyée à la place.
     UI.wv.f = groupes repliés : cartes cachées tout de suite, et plus servies au chargement suivant (WVF = repliés au moment du chargement, pour que les pages ne bougent pas en cours de route).
     Choisir une vue recharge la page : le site redemande alors ses cartes tout seul. Recherche, rareté et étiquette du site s'appliquent par-dessus la vue ; le tri est celui de la vue.
     WVS = pages servies depuis le chargement ; WVE = exemplaire exact de chaque carte affichée ; WBACK = écran de WikiUI ouvert depuis cette page (panneau Affichage, file de prix, ventes), on y revient en le fermant. */
  let WVF = null;
  const wvPer = () => UI.wvper === 50 ? 50 : 100; let WVS = [], WVE = null, WVL = [], WVP = load("wvpend", []), WVT = 0;
  const wvLarge = () => innerWidth >= 500, wvPage = () => !UI.off && /^\/collection\/?$/.test(location.pathname);
  /* la vue à montrer, ou null (Collection normale) */
  function wvView(w) { w = w || UI.wv; if (!w) return null; const s = VIEWS.find(x => x.id === w.id); return !s || (s.id === "tous" && !w.d) ? null : w.d ? Object.assign({}, w.d, { id: s.id, name: s.name, icon: s.icon, disp: s.disp }) : s; }
  const wvOn = () => wvPage() ? wvView() : null;
  /* cartes de la vue, dans l'ordre ; groupes à la suite, une carte présente dans plusieurs groupes n'y est qu'une fois (le site n'accepte pas deux fois la même) */
  function wvCalc() {
    const v = wvOn(); if (!v) return null; if (!WVF) WVF = (UI.wv.f || []).slice(); const key = JSON.stringify([UI.wv.id, UI.wv.g, v, WVF]); if (WVC && WVC.key === key) return WVC;
    const L = listFor(Object.assign({}, v, { q: "" })), D2 = LASTDUP, G = v.group && v.group !== "none" ? groupsFor(v, L) : null, g = G && UI.wv.g != null ? G.find(x => x[2] === UI.wv.g) : null, lab = new Map(), out = [], ST = [];
    const pl = G && !g && G.some(x => !WVF.includes(x[2])) ? WVF : []; // tout replié : on sert tout, caché dans la page
    if (g) { out.push(...g[1]); ST.push([g, 0]); for (const e of g[1]) lab.set(e.id, g[2]); } else if (G) { for (const x of G) { ST.push([x, out.length]); if (!pl.includes(x[2])) for (const e of x[1]) if (!lab.has(e.id)) { lab.set(e.id, x[2]); out.push(e); } } } else out.push(...L);
    return WVC = { key, v, L: out, n: L.length, G, g: g ? g[2] : null, lab, ST, pl, dup: D2 };
  }
  function wvFilter(C, q) {
    const R = (q.get("rarity") || "").split(",").filter(Boolean), T = q.get("tag_id"), s = (q.get("q") || "").trim().toLowerCase();
    const B = C.L.filter(e => (!T || (e.tags || []).some(t => t.id === T)) && (!s || (e.card.wikipedia_title + " " + (e.card.category || "")).toLowerCase().includes(s)));
    return [B, R.length ? B.filter(e => R.includes(rarOf(e))) : B];
  }
  const wvTag = t => { const x = TAGS.find(y => y.id === t.id) || t; return { id: t.id, user_id: x.user_id || uid(), name: t.name, color: t.color, created_at: x.created_at || "2026-01-01T00:00:00+00:00" }; };
  const wvEntry = e => Object.assign({ id: e.id, card: Object.assign({}, e.card, { rarity: rarOf(e), lang: (String(e.card.wikipedia_url || "").match(/\/\/(\w+)\.wikipedia/) || [0, "fr"])[1], created_at: e.obtained_at }), tags: (e.tags || []).map(wvTag), count: e.count || 1, card_id: e.card.id, starred: !!e.starred, user_id: e.user_id || uid(), is_shiny: !!e.is_shiny, obtained_at: e.obtained_at }, e.snapshot_rarity ? { snapshot_rarity: e.snapshot_rarity } : {});
  /* Collection du site ouverte : copie mise à jour une fois par chargement, comme à l'ouverture de Ma collection */
  function wvSync() { if (WVT) return; WVT = Date.now(); if (!all().length) setTimeout(() => sync(true), 2500); else if (saleDue() || Date.now() - (META.syncedAt || 0) > 15 * 60e3) setTimeout(() => sync(false), 2500); }
  /* appelé par notre window.fetch ; null = la demande part normalement */
  function wvFetch(url, input, init) {
    const m = url.match(/^(?:https?:\/\/[^/]+)?\/api\/my-collection(\/stats)?(?:\?|$)/); if (!m || String((init && init.method) || (input && input.method) || "GET").toUpperCase() !== "GET") return null; if (!wvOn()) return xvFetch(m, url, input, init);
    const q = new URL(url, location.href).searchParams; if (q.get("owned_by") || q.get("wishlisted_by")) return null;
    const sg = (init && init.signal) || (input && typeof input === "object" && input.signal) || null;
    return (async () => {
      for (let i = 0; !dbReady && i < 100; i++) await new Promise(r => setTimeout(r, 50));
      if (sg && sg.aborted) throw new DOMException("Aborted", "AbortError");
      const C = dbReady && all().length ? wvCalc() : null; if (!C) return nativeFetch(input, init);
      const [B, L] = wvFilter(C, q); let j;
      const per = wvPer(); if (m[1]) { const c = {}; for (const e of B) { const r = rarOf(e); c[r] = (c[r] || 0) + 1; } j = { total: Math.ceil(L.length / per) * 50 - (L.length % per && L.length <= 50 ? 50 - L.length : 0), totalUnique: new Set(L.map(e => e.card.id)).size, rarityCounts: c, tagOptions: allTags().map(t => Object.assign(wvTag(t), { cardCount: t.n })) }; }
      else {
        const pg = Math.max(0, +q.get("page") || 0), S = L.slice(pg * per, pg * per + per);
        WVS = [{ at: pg * per, ids: S.map(e => e.id), t: S.map(e => e.card.wikipedia_title), n: L.length, tot: C.L.length }, ...WVS].slice(0, 6); wvSync();
        const st = new Set(S.map(e => e.card.id).concat(S.map(e => e.id)));
        j = { collection: S.map(wvEntry), total: null, rarityCounts: {}, tagOptions: [], pendingTradeCardIds: WVP.filter(x => st.has(x)) };
      }
      return new Response(JSON.stringify(j), { status: 200, headers: { "Content-Type": "application/json" } });
    })();
  }
  /* actions faites sur le site (étoile, étiquettes) dont on connaît la forme : la copie suit, sinon la vue montrerait l'ancien état */
  function wvMut(url, init, p) {
    const m = url.match(/\/rest\/v1\/(user_cards|user_card_tags)\?(.*)$|\/rest\/v1\/(user_card_tags)$/), M = String((init && init.method) || "GET").toUpperCase(); if (!m || !/^(PATCH|POST|DELETE)$/.test(M)) return;
    const q = new URLSearchParams(m[2] || ""), ids = k => (String(q.get(k) || "").match(/[0-9a-f-]{36}/g) || []); let b = null; try { b = JSON.parse((init && init.body) || "null"); } catch (e) {}
    p.then(r => { if (!r.ok) return; let n = 0;
      if (m[1] === "user_cards" && M === "PATCH" && b && typeof b.starred === "boolean") for (const id of ids("id")) if (DB[id]) { DB[id].starred = b.starred; n++; }
      if ((m[1] || m[3]) === "user_card_tags") {
        if (M === "POST") for (const x of [].concat(b || [])) { const e = x && DB[x.user_card_id], t = e && (TAGS.find(y => y.id === x.tag_id) || allTags().find(y => y.id === x.tag_id)); if (t && !(e.tags || []).some(y => y.id === t.id)) { e.tags = [...(e.tags || []), { id: t.id, name: t.name, color: t.color }]; n++; } }
        if (M === "DELETE") { const T = ids("tag_id"); for (const id of ids("user_card_id")) if (DB[id] && T.length) { DB[id].tags = (DB[id].tags || []).filter(y => !T.includes(y.id)); n++; } }
      }
      if (n) saveCards(); }).catch(() => {});
  }
  const wvPend = j => { if (j && Array.isArray(j.pendingTradeCardIds) && JSON.stringify(j.pendingTradeCardIds) !== JSON.stringify(WVP)) { WVP = j.pendingTradeCardIds; store("wvpend", WVP); } };
  /* changer de vue : la page se recharge, sauf si rien ne change dans les cartes */
  const wvSig = w => { const v = wvView(w); if (!v) return ""; const o = {}; for (const k of Object.keys(v).sort()) if (!VMETA.includes(k) && !["cols", "per", "bg", "fold", "id"].includes(k)) o[k] = v[k]; return JSON.stringify([v.id, o, w && w.g != null ? w.g : null]); };
  function wvGo(w, sig0) {
    const a = sig0 != null ? sig0 : wvSig(UI.wv); if (w && !wvView(w)) w = null; if (w) UI.wv = w; else delete UI.wv; saveUI(); WVC = null;
    if (a === wvSig(UI.wv)) { siteScan(true); return; }
    for (const h of WVH) h.classList.add("att"); const go = () => location.reload(); Promise.race([SAVEP ? idbSet("cards", DB) : Promise.resolve(), new Promise(r => setTimeout(r, 900))]).then(go, go); // SAVEP : copie pas encore enregistrée
  }
  /* écrans de WikiUI ouverts par-dessus la page */
  function wvOpen(f) { WBACK = { sig: wvSig(UI.wv), w: clone(UI.wv || null), cols: UI.site && UI.site.collection }; PFL = null; UI.view = UI.wv && VIEWS.some(x => x.id === UI.wv.id) ? UI.wv.id : "tous"; DRAFT = UI.wv && UI.wv.d ? { id: UI.view, v: clone(UI.wv.d) } : null; designOpen = false; ficheId = null; sheet = null; f(); UI.open = true; render(); }
  function wvEnd() {
    const b = WBACK, w = { id: UI.view, d: dirty() ? clone(DRAFT.v) : null, g: null }; if (UI.wv && UI.wv.id === w.id && UI.wv.g != null && (wvView(w) || {}).group === JSON.parse(b.gr || '""')) w.g = UI.wv.g; if (UI.wv && UI.wv.id === w.id && UI.wv.f && (wvView(w) || {}).group === JSON.parse(b.gr || '""')) w.f = UI.wv.f;
    WBACK = null; sheet = null; saleSheet = false; actSheet = null; tagSheet = thSheet = null; qMode = false; ficheId = null; DRAFT = null; SEL = null; SELALL = false; UI.open = false; saveUI(); render(); dockBtn(); wvGo(w, b.re ? "\u0000" : b.sig);
  }
  /* ✕ du panneau : rien n'est appliqué (ce qui a été enregistré avec 💾 ou ＋ reste) */
  function wvx() { const w = WBACK.w; if (UI.view === (w ? w.id : "tous") && dirty()) DRAFT = w && w.d ? { id: UI.view, v: clone(w.d) } : null; if ((UI.site || {}).collection !== WBACK.cols) { UI.site = Object.assign({}, UI.site, { collection: WBACK.cols }); siteScan(true); } sheet = null; render(); }
  /* éléments à nous dans la page : mêmes écouteurs que #wcx */
  function wvHost(cls) {
    let h = WVH.find(x => x._c === cls); if (h) return h; h = hote(); h._c = cls; WVH.push(h); return h;
  }
  const wvPut = (h, html) => { const c = "wcx-in " + h._c + (lefty() ? " lefty" : ""); if (h.className.replace(" att", "") !== c) h.className = c; if (h._h === html) return; const X = [...h.querySelectorAll(".views")].map(x => x.scrollLeft); h._h = html; h.innerHTML = html; h.querySelectorAll(".views").forEach((x, i) => { if (X[i] != null) x.scrollLeft = X[i]; else { const o = x.querySelector(".chip.on"); if (o) x.scrollLeft = Math.max(0, o.offsetLeft - 60); } }); };
  /* cartes cochées avec Sélectionner */
  const wvSel = () => WVE ? [...WVE].filter(([el]) => el.isConnected && el.parentNode.querySelector(':scope>[class*="ring-4"]')).map(([, id]) => id).filter(id => DB[id]) : [];
  function wvOff() { for (const h of WVH) h.remove(); WVE = null; const de = document.documentElement; for (const x of document.querySelectorAll("[data-wcs-vp],[data-wcs-vf]")) { x.removeAttribute("data-wcs-vp"); x.removeAttribute("data-wcs-vf"); } for (const a of ["wv", "en", "ow", "wg", "lg"]) de.removeAttribute("data-wcs-" + a); for (const x of document.querySelectorAll("[data-wcs-gf]")) x.removeAttribute("data-wcs-gf"); for (const x of document.querySelectorAll("[data-wcs-go]")) { x.removeAttribute("data-wcs-go"); x.style.removeProperty("order"); } const s = document.getElementById("wcx-wvbg"); if (s) s.remove(); }
  /* en-tête (titre, compte, vues) d'un seul bloc uni, collé en haut ; groupes en bandeaux dans la grille ; « Aller à » dans la barre */
  function wvScan(k, z, S) {
    const lg = wvLarge(), tl = k === "collection" && lg && z.querySelector('[data-wcs-el="titre"]'), P = k === "collection" && wvPage() && dbReady && (DOCK ? DOCK.P : tl && tl.parentNode); if (!P) { if (WVH.some(h => h.isConnected) || WVE) wvOff(); return; }
    wvSync(); const C = wvCalc(), v = C && C.v, de = document.documentElement; if (de.hasAttribute("data-wcs-wv") !== !!C) de.toggleAttribute("data-wcs-wv", !!C);
    // exemplaire exact de chaque carte : la page servie qui a les mêmes titres, dans le même ordre
    const E = [...S], T = E.map(x => { const h = [...x.querySelectorAll("h3")].find(y => !y.closest(".wcx-in")); return h ? h.textContent.trim() : ""; }), pg = C && WVS.find(s => s.t.length === T.length && s.t.every((t, i) => t === T[i])); WVE = new Map();
    if (pg) E.forEach((el, i) => WVE.set(el, pg.ids[i])); else if (!C) E.forEach(el => { const s = siteRead(el), e = s && siteEntry(s); if (e && e.id) WVE.set(el, e.id); });
    de.toggleAttribute("data-wcs-en", true); if (de.hasAttribute("data-wcs-lg") !== lg) de.toggleAttribute("data-wcs-lg", lg); if (lg) { if (!P.hasAttribute("data-wcs-vp")) P.setAttribute("data-wcs-vp", ""); lgFiltres(P); } de.toggleAttribute("data-wcs-ow", !!all().length); const GR = !!(C && C.G); if (de.hasAttribute("data-wcs-wg") !== GR) de.toggleAttribute("data-wcs-wg", GR);
    // bandeaux de groupe : posés à la fin de la grille, mis à leur place par « order » ; un groupe commencé avant cette page y est rappelé
    const gridEl = E.length && E[0].parentNode.parentNode, GB = wvHost("wcx-gb"); if (!GR || !pg || !gridEl) { GB.remove(); for (const x of document.querySelectorAll("[data-wcs-go]")) { x.removeAttribute("data-wcs-go"); x.removeAttribute("data-wcs-gf"); x.style.removeProperty("order"); } }
    else {
      const n0 = pg.at, n1 = n0 + pg.ids.length, F = C.g != null ? [] : UI.wv.f || [], fin = n1 >= pg.n, B = [];
      C.ST.forEach(([x, s], i) => { const e = i + 1 < C.ST.length ? C.ST[i + 1][1] : C.L.length; if (pg.n !== C.L.length ? pg.ids.some(id => C.lab.get(id) === x[2]) : (s >= n0 && s < n1) || (s < n0 && e > n0) || (s === n1 && fin)) B.push([x, Math.max(0, pg.n !== C.L.length ? pg.ids.findIndex(id => C.lab.get(id) === x[2]) : s - n0)]); });
      E.forEach((el, i) => { const p = el.parentNode, f = F.includes(C.lab.get(pg.ids[i])); if (p.style.order !== String(2 * i + 1)) p.style.order = 2 * i + 1; if (!p.hasAttribute("data-wcs-go")) p.setAttribute("data-wcs-go", ""); if (p.hasAttribute("data-wcs-gf") !== f) p.toggleAttribute("data-wcs-gf", f); });
      wvPut(GB, B.map(([x, o]) => { const f = F.includes(x[2]); return `<button class="bgrp${f ? " f" : ""}" style="order:${2 * o}" data-a="wvf" data-k="${esc(x[2])}" aria-expanded="${!f}">${esc(x[0])} <small>${nf(x[1].length)}</small>${IC.group}</button>`; }).join("")); if (GB.parentNode !== gridEl) gridEl.appendChild(GB);
    }
    const id = v ? v.id : "tous", mod = UI.wv && UI.wv.d, sel = de.hasAttribute("data-wcs-sb") ? [] : wvSel(), stale = pg && pg.tot !== C.L.length;
    const chips = `${sel.length ? `<button class="chip qchip" data-a="wvq">₩ Ajouter à la file de prix · ${sel.length}</button>` : ""}${stale ? revBtn("wvre", "Actualiser", "La liste a changé : actualiser la page") : ""}${QUEUE.length ? `<button class="chip qchip" data-a="wvqo">₩ File de prix · ${QUEUE.length}</button>` : ""}${salePill().replace('data-a="sales"', 'data-a="wvsale"')}${VIEWS.map(x => viewChip(x, x.id === id, x.id === id && mod).replace('data-a="view"', 'data-a="wvset"').replace("</button>", (x.id === id && C ? `<small>${nf(C.n)}</small>` : "") + "</button>") + (x.id === id && mod ? revBtn("wvrev", "Revenir", "Revenir aux réglages enregistrés") : "")).join("")}`;
    const V = wvHost("wcx-vw"), tot = all().length; wvPut(V, `<div class="hd"><div class="tt"><b>Collection</b>${tot ? "" : "<small>pas encore synchronisée</small>"}</div></div>${lg ? `<div class="vrow"><div class="views">${chips}</div><button class="btn ghost" data-a="wvpan">${IC.menu}Filtres</button></div>` : `<div class="views">${chips}</div>`}`); if (V.parentNode !== P) P.appendChild(V);
    if (lg) lgCale(V, P); else topCale(V, P, DOCK.S);
    const A = wvHost("wcx-al"); if (!GR || lg) A.remove(); else { wvPut(A, `<div class="hrow"><h4>Aller à</h4><button class="ic" data-a="wval" aria-label="Fermer">${IC.x}</button></div><div class="row"><button class="chip${C.g == null ? " on" : ""}" data-a="wvg">Tous les groupes</button>${C.G.slice(0, 200).map(([t, a, x]) => `<button class="chip${C.g === x ? " on" : ""}" data-a="wvg" data-k="${esc(x)}">${esc(t)}<small>${nf(a.length)}</small></button>`).join("")}</div><p class="sm">Pour une page précise : <b>Page…</b>, dans la barre.</p>`); if (A.parentNode !== DOCK.D) DOCK.D.appendChild(A); }
    const bg = v ? vbgStyle(v.bg) : ""; let st = document.getElementById("wcx-wvbg"); if (!bg) { if (st) st.remove(); } else { if (!st) { st = document.createElement("style"); st.id = "wcx-wvbg"; document.head.appendChild(st); } const t = `html[data-wcs=collection][data-wcs-wv][data-wcs-wv] main{${bg}}`; if (st.textContent !== t) st.textContent = t; } de.toggleAttribute("data-wcs-wb", !!bg);
  }
  /* ordinateur (0.53) : le même bloc, sur toute la largeur, sous le menu du site s'il reste en haut ; ◈ WikiUI, le titre et le vrai bouton Sélectionner partagent la première ligne */
  function lgCale(V, P) {
    let S = topScroll(P); const doc = !S; if (doc) S = document.scrollingElement; const sr = doc ? { left: 0, top: 0 } : S.getBoundingClientRect(), W = S.clientWidth, pr = P.getBoundingClientRect(), cp = getComputedStyle(P), pl = parseFloat(cp.paddingLeft) || 0, pR = parseFloat(cp.paddingRight) || 0;
    const men = [...document.querySelectorAll("header,nav")].filter(x => !x.closest(".wcx-in,#wcx") && /fixed|sticky/.test(getComputedStyle(x).position)).map(x => x.getBoundingClientRect()).filter(r => r.top <= sr.top + 1 && r.width > innerWidth * .6 && r.height < 140).reduce((a, r) => Math.max(a, r.bottom), sr.top), pt = doc ? 0 : parseFloat(getComputedStyle(S).paddingTop) || 0, y0 = Math.max(0, Math.round(men - sr.top)), f = root.querySelector(".fabs");
    topVar(V, "--wcs-hl", Math.round(sr.left - pr.left - pl) + "px"); topVar(V, "--wcs-hr", Math.round(pr.right - pR - sr.left - W) + "px"); topVar(V, "--wcs-hs", y0 - pt + "px"); topVar(V, "--wcs-hi", Math.max(16, Math.round(pr.left + pl - sr.left)) + "px");
    topVar(document.documentElement, "--wcs-fy", Math.round(Math.max(V.getBoundingClientRect().top, sr.top + y0) + 12) + "px"); topVar(V, "--wcs-hf", (f ? Math.round(f.getBoundingClientRect().width) + 14 : 0) + "px"); topVar(document.documentElement, "--wcs-fx0", Math.max(16, Math.round(pr.left + pl)) + "px"); topVar(P, "--wcs-hh", V.offsetHeight + "px"); topVar(P, "--wcs-hs", y0 - pt + "px");
  }
  /* filtres du site remplacés par les nôtres : seulement des blocs reconnus (étiquette, tri, raretés) ; la recherche et les pages restent */
  function lgFiltres(P) {
    const L = [...P.querySelectorAll('button[aria-label="Filtrer par étiquette"],button[aria-label="Trier la collection"]')].map(b => { let e = b; while (e.parentElement !== P && !e.parentElement.querySelector("input") && !e.parentElement.querySelector("[data-wcs-r]")) e = e.parentElement; return e; }), r = P.querySelector("[data-wcs-r]"); if (r) L.push(r.parentNode);
    for (const x of P.querySelectorAll("[data-wcs-vf]")) if (!L.includes(x)) x.removeAttribute("data-wcs-vf"); if (all().length) for (const x of L) if (x !== P && !x.querySelector('[class*="glow-"]') && !x.hasAttribute("data-wcs-vf")) x.setAttribute("data-wcs-vf", "");
  }
  /* toute la vue (0.53) : quand la page entière est prise, « Toute la vue » ouvre nos actions groupées pour toutes les cartes des groupes ouverts, pages suivantes comprises */
  const wvVue = () => { const C = wvCalc(); if (!C) return []; const F = C.g != null ? [] : UI.wv.f || []; return C.L.filter(e => !F.includes(C.lab.get(e.id))); };
  const wvReste = n => { const C = WCS && WCS.k === "collection" && wvCalc(), t = C ? wvVue().length : 0; return t > n && document.querySelector("[data-wcs-s=page][data-wcs-on]") ? `<button class="btn ghost vt" data-a="wvall">Toute la vue · ${nCart(t)}</button>` : ""; };
  /* vues dans un échange (0.53), onglet « Mes cartes » : UI.xv = { ami : id de vue }. Nous répondons à la demande de cartes du site avec celles de la vue ; il ne redemande rien tant qu'un de ses réglages ne change pas : on le dit au joueur, sans simuler de geste. XVA = vue choisie, pas encore affichée */
  let XVA = false; const xvVues = () => VIEWS.filter(v => v.id !== "tous"), xvId = z => { const v = (UI.xv || {})[amiName(z)]; return VIEWS.some(x => x.id === v) ? v : "tous"; };
  function xvFetch(m, url, input, init) {
    if (UI.off || innerWidth >= 500 || !/^\/trades(\/|$)/.test(location.pathname) || !UI.xv || !Object.keys(UI.xv).length) return null; { const q = new URL(url, location.href).searchParams; if (q.get("owned_by") || q.get("wishlisted_by")) return null; } // cartes de l'ami, souhaits : réponse du site
    return (async () => {
      let z = null; for (let i = 0; i < 16 && !(z = sitePanel()); i++) await new Promise(r => setTimeout(r, 50)); const id = z && xvId(z), v = id && id !== "tous" && VIEWS.find(x => x.id === id);
      for (let i = 0; !dbReady && i < 100; i++) await new Promise(r => setTimeout(r, 50)); if (!v || !dbReady || !all().length) { XVA = false; return nativeFetch(input, init); }
      const q = new URL(url, location.href).searchParams, [B, L] = wvFilter({ L: listFor(Object.assign({}, v, { q: "" })) }, q), pg = Math.max(0, +q.get("page") || 0), S = L.slice(pg * 50, pg * 50 + 50), st = new Set(S.map(e => e.card.id).concat(S.map(e => e.id))), c = {}; for (const e of B) { const r = rarOf(e); c[r] = (c[r] || 0) + 1; } XVA = false;
      const j = m[1] ? { total: L.length, totalUnique: new Set(L.map(e => e.card.id)).size, rarityCounts: c, tagOptions: allTags().map(t => Object.assign(wvTag(t), { cardCount: t.n })) } : { collection: S.map(wvEntry), total: null, rarityCounts: {}, tagOptions: [], pendingTradeCardIds: WVP.filter(x => st.has(x)) };
      return new Response(JSON.stringify(j), { status: 200, headers: { "Content-Type": "application/json" } });
    })();
  }
  function xvPut(z, T, B) { // rangée des vues sous le titre ; rend sa hauteur
    const h = siteHost("wcx-xv"); if (/border-b-2/.test(T.children[1].className) || !xvVues().length || !all().length) { h.remove(); return 0; }
    const id = xvId(z), t = `<div class="views">${VIEWS.map(x => viewChip(x, x.id === id, false).replace('data-a="view"', 'data-a="xvset"')).join("")}</div>`; if (h.className !== "wcx-in wcx-xv") h.className = "wcx-in wcx-xv"; if (h._h !== t) { const s = h.querySelector(".views"), l = s ? s.scrollLeft : 0; h._h = t; h.innerHTML = t; h.querySelector(".views").scrollLeft = l; } if (h.parentNode !== z) z.insertBefore(h, B); return h.offsetHeight;
  }
  function xvSet(id) { const z = sitePanel(), a = z && amiName(z); if (!a || id === xvId(z)) return; UI.xv = Object.assign({}, UI.xv, { [a]: id }); saveUI(); XVA = true; siteScan(); toast(`${mB((VIEWS.find(x => x.id === id) || {}).name || "Toutes")}\nTouche ${a}, puis Mes cartes : tes cartes s'affichent`, 3600); }
  const wvRe = () => { WVF = null; for (const h of WVH) h.classList.add("att"); location.reload(); };
  /* « Tout sélectionner » du site prend toutes les cartes qu'il a chargées, même cachées dans un groupe replié (0.51.1). On ne simule aucun geste : on fait en sorte qu'il ne les ait pas.
     ☑ touché alors que des cartes sont cachées : la page redemande d'abord ses cartes ; « Tout sélectionner » touché quand il en reste : retenu, avec un message. */
  const wvCache = () => document.querySelectorAll("[data-wcs-gf]").length;
  function wvGarde(ev) {
    const t = ev.target, b = t && t.closest && t.closest("button"); if (!b || b.closest(".wcx-in") || !document.documentElement.hasAttribute("data-wcs-wg") || !wvCache()) return;
    const sel = b.getAttribute("data-wcs-d") === "sel" && !/^Quitter/.test(b.textContent.trim()) && document.querySelector("[data-wcs-go]:not([data-wcs-gf])"), tout = /^Tout sélectionner/i.test(b.textContent.trim()) && b.closest('[data-wcs-el="selbar"]'); if (!sel && !tout) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); if (tout) return toast("Des groupes repliés sont encore chargés : quitte la sélection et relance-la pour ne prendre que les groupes ouverts"); try { sessionStorage.setItem("wcx:wvsel", "1"); } catch (_) {} wvRe();
  }
  document.addEventListener("click", wvGarde, true);
  try { if (sessionStorage.getItem("wcx:wvsel")) { sessionStorage.removeItem("wcx:wvsel"); setTimeout(() => toast("Groupes ouverts seulement : touche ☑ pour sélectionner"), 1200); } } catch (_) {}
  /* étoile touchée sur la carte du site : la copie suit */
  function wvStar(el, o, s) {
    const key = sKey(s.t, s.r, s.a, s.d); if (s.star != null && o.wk === key && o.ws != null && o.ws !== s.star) { const id = WVE && WVE.get(el), e = id && DB[id]; if (e && e.card.wikipedia_title === s.t && !!e.starred !== s.star) { e.starred = s.star; saveCards(); } } o.wk = key; o.ws = s.star;
  }
  function wvAct(a, el) {
    if (a === "wvset") { const id = el.dataset.id; wvGo(id === "tous" ? null : { id, d: null, g: null }); }
    if (a === "wvrev") { toast("Réglages enregistrés de la vue rétablis"); wvGo(Object.assign({}, UI.wv, { d: null })); }
    if (a === "wvg") wvGo(Object.assign({}, UI.wv, { g: el.dataset.k == null ? null : el.dataset.k }));
    if (a === "wvre") location.reload();
    if (a === "wval") alSet(false);
    if (a === "wvf") { const k = el.dataset.k, C = wvCalc(); if (!C) return; if (C.g != null) return wvGo(Object.assign({}, UI.wv, { g: null })); const F = new Set(UI.wv.f || []); F.has(k) ? F.delete(k) : F.add(k); UI.wv.f = [...F]; saveUI(); if (WVF && WVF.includes(k) && !F.has(k) && (C.pl.includes(k) || !wvSel().length)) wvRe(); else siteScan(); } // groupe replié au chargement : la page redemande ses cartes, celles des groupes ouverts seulement
    if (a === "wvpan") { if (wvLarge() && el) { const r = el.getBoundingClientRect(); topVar(document.documentElement, "--wcs-px", Math.max(12, Math.round(innerWidth - r.right)) + "px"); topVar(document.documentElement, "--wcs-py", Math.round(r.bottom + 8) + "px"); } dockOpen(false); wvOpen(() => { sheet = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); dockBtn(); }
    if (a === "wvqo") { qClean(); if (QUEUE.length) wvOpen(() => { qMode = true; ficheId = QUEUE[0]; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvsale") wvOpen(() => { saleSheet = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); });
    if (a === "wvall") { const ids = wvVue().map(e => e.id); wvOpen(() => { SEL = new Set(ids); SELALL = true; actSheet = { mode: "" }; WBACK.re = true; WBACK.gr = JSON.stringify((wvView() || {}).group || ""); }); }
    if (a === "wvq") { const n0 = QUEUE.length; for (const id of wvSel()) if (!QUEUE.includes(id)) QUEUE.push(id); saveQ(); toast(`₩ ${nCart(QUEUE.length - n0)} de plus dans la file de prix\nOuvre-la dans la rangée des vues`); siteScan(true); }
  }
  /* ---------- interactions ---------- */
  const ANIM = { sec: 1, rsec: 1, fold: 1, info: 1, pstat: ".psd", tedit: ".tedit", thedit: ".tedit" };
  function animOpen(a, el) { // fondu / déroulé de ce qui vient de s'ouvrir (seulement à l'ouverture)
    const s = ANIM[a]; if (!s || !root) return; let t = null;
    if (typeof s === "string") t = $R(s);
    else { const d = el && el.dataset || {}; let q = `[data-a="${a}"]`; if (d.v) q += `[data-v="${CSS.escape(d.v)}"]`; if (d.k) q += `[data-k="${CSS.escape(d.k)}"]`; const b = $R(q); if (b && b.getAttribute("aria-expanded") !== "false" && !b.classList.contains("f")) t = b.nextElementSibling; }
    if (t && !t.matches(".sec,.gh,.finfo")) { t.classList.remove("wan"); void t.offsetWidth; t.classList.add("wan"); }
  }
  const SWAP = ["selacts", "tagsheet", "thsheet", "actmode", "actback", "feadd", "sales"]; // actions qui ouvrent une fenêtre, parfois à la place d'une autre
  function act(a, el) {
    const old = SWAP.includes(a) && root ? root.querySelector(".lay>.sheet") : null, r = act0(a, el);
    try {
      animOpen(a, el);
      if (SWAP.includes(a)) { const lay = root.querySelector(".lay"), n = lay && lay.querySelector(":scope>.sheet"); if (n && n !== old) { n.classList.add("hey"); if (old) { old.classList.remove("hey"); old.classList.add("bye"); lay.appendChild(old); setTimeout(() => old.remove(), 200); } } }
    } catch (_) {}
    return r;
  }
  function act0(a, el) {
    let v = cur();
    switch (a) {
      case "open": UI.open = true; try { sessionStorage.setItem("wcx:coll", "1"); } catch (_) {} saveUI(); if (dbReady && !all().length) setTimeout(() => sync(true), 300); else if (dbReady && (saleDue() || Date.now() - (META.syncedAt || 0) > 15 * 60e3)) setTimeout(() => sync(false), 600); break;
      case "close": UI.open = false; try { sessionStorage.removeItem("wcx:coll"); } catch (_) {} ficheId = null; sheet = null; actSheet = null; saleSheet = false; designOpen = false; saveUI(); break;
      case "sync": hintOnce("sync"); sync(false); return;
      case "fullsync": sheet = null; sync(true); return;
      case "sales": saleSheet = true; break;
      case "salesx": saleSheet = false; break;
      case "prepx": delete PREP[el.dataset.id]; savePrep(); break;
      case "prepadd": {
        SELLW = sellRead(); if (!SELLW) { fabX(); return; }
        const x = DB[SELLW.id]; if (!x) { toast("Carte introuvable dans WikiUI : lance une synchro de ta collection, puis recommence."); return; }
        if (sellSame()) { delete PREP[x.id]; toast(`${mCard(x)} retirée de la liste À lancer`); }
        else { PREP[x.id] = { px: SELLW.px, dur: SELLW.dur, at: Date.now() }; toast(`Notée dans la liste À lancer\n${mCard(x)} · ${SELLW.px ? mW(SELLW.px) : "mise non lue"} · ${durTxt(SELLW.dur)}`); }
        savePrep(); fabX(); return;
      }
      case "saleback": saleBack(el.dataset.id); saveCards(); saveAside(); break;
      case "sheet": hintOnce("sheet"); sheet = true; break;
      case "sheetx": sheet = null; break;
      case "wvx": if (WBACK) wvx(); return;
      case "pfl": PFL = el.dataset.v || null; renderSheet(); { const b = root.querySelector(".pflo .sbody"); if (b) b.scrollTop = 0; } return;
      case "view": UI.view = el.dataset.id; SELALL = false; DRAFT = null; saveUI(); break;
      case "vrevert": DRAFT = null; toast("Réglages enregistrés de la vue rétablis"); break;
      case "vsave": { const s0 = saved(), d = DRAFT && DRAFT.v;
        if (s0.id === "tous") { if (!dispDirty()) return; for (const k of Object.keys(d)) if (!FILTK.includes(k) && !VMETA.includes(k)) s0[k] = JSON.parse(JSON.stringify(d[k])); saveViews(); if (!dirty()) DRAFT = null; toast(`Affichage de ${mB(s0.name)} enregistré${dirty() ? "\nles filtres restent temporaires" : ""}`); if (sheet) renderSheet(); break; } // filtres de « Toutes » : brouillon temporaire
        if (!dirty()) return; for (const k of Object.keys(s0)) if (!(k in d)) delete s0[k]; Object.assign(s0, clone(d)); DRAFT = null; saveViews(); toast(`Vue ${mB(s0.name)} enregistrée\n${nCart(listFor(s0).length)}`); if (sheet) { renderSheet(); } break; }
      case "saveview": {
        const name = prompt("Nom de la nouvelle vue :", v.id === "tous" ? "Ma vue" : v.name + " (2)"); if (!name || !name.trim()) return;
        const nv = Object.assign(clone(v), { id: "v" + Date.now().toString(36), name: name.trim() });
        VIEWS.push(nv); DRAFT = null; UI.view = nv.id; saveViews(); saveUI(); toast(`Vue ${mB(nv.name)} créée\n${nCart(listFor(nv).length)}`); break;
      }
      case "renview": { const name = prompt("Nouveau nom de la vue :", v.name); if (!name || !name.trim()) return; vmeta("name", name.trim()); toast(`Vue renommée : ${mB(name.trim())}`); if (sheet) { renderSheet(); const c = root.querySelector('.views'); if (c) render(); } break; }
      case "vicon": { let x = el.dataset.v; if (x === "?") { x = prompt("Emoji ou symbole pour la vue " + v.name + " :", v.icon || ""); if (x == null) return; x = x.trim().slice(0, 8); } vmeta("icon", x || ""); render(); return; }
      case "sec": { UI.sec = UI.sec || {}; UI.sec[el.dataset.v] = UI.sec[el.dataset.v] === false; saveUI(); renderSheet(); return; }
      case "vdisp": vmeta("disp", el.dataset.v); render(); return;
      case "vbg": { const d = draftV(), k = el.dataset.v; if (k) d.bg = { k, c: [...VBG[k][1]] }; else delete d.bg; render(); if (sheet) renderSheet(); return; }
      case "vbgreset": { const d = draftV(); if (d.bg && VBG[d.bg.k]) d.bg.c = [...VBG[d.bg.k][1]]; render(); if (sheet) renderSheet(); return; }
      case "delview": if (!confirm(`Supprimer cette vue ?\n\n${v.name}`)) return; { const s0 = saved(); VIEWS = VIEWS.filter(x => x !== s0); toast(`Vue ${mB(s0.name)} supprimée`); } DRAFT = null; UI.view = "tous"; sheet = null; saveViews(); saveUI(); break;
      case "set": {
        const k = el.dataset.k, val = el.dataset.v; if (WBACK && k === "cols" && v.id === "tous") { UI.site = Object.assign({}, UI.site, { collection: +val }); saveUI(); siteScan(true); renderSheet(); return; } if (WBACK && (PFL === "sort" || PFL === "group")) PFL = null; PAGE[v.id] = 0; SELALL = false; for (const g of Object.keys(GP)) if (g.startsWith(v.id + "\u0001")) delete GP[g];
        v = draftV();
        if (k === "rar" || k === "tags" || k === "qt" || k === "vt" || k === "th" || k === "wi") { const s = new Set(v[k] || []); s.has(val) ? s.delete(val) : s.add(val); v[k] = [...s]; }
        else if (el.dataset.col && k !== "img") { for (const [o] of FCOLS.find(x => x[0] === k)[2]) if (o) { if (o === val) v[o] = o === "pmin" ? v.pmin || UI.pmin || 20 : true; else if (o in saved()) v[o] = false; else delete v[o]; } }
        else if (k === "notag" || k === "noth" || k === "tagx" || k === "thex" || k === "rarx") { v[k] = /x$/.test(k) && val ? val === "1" : !v[k]; if (!v[k] && !(k in saved())) delete v[k]; }
        else if (k === "pmin") { const n = Math.round(+val); if (!(n > 0)) return; v.pmin = UI.pmin = n; saveUI(); }
        else if (k === "cols" || k === "per") v[k] = +val; else v[k] = val;
        if (sheet) { renderSheet(); return; }
        break;
      }
      case "fiche": ficheId = el.dataset.id; if (!TAGS.length) loadTags().then(() => { if (ficheId) render(); }); break;
      case "ftag": {
        if (busy || !ficheId) return; const e = DB[ficheId]; const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(x => x.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        if (!autoTags(e).some(t => t.id === tag.id) && autoCands(e).some(t => t.id === tag.id)) { ASEL[e.id] = tag.id; break; } // au cas par cas : toucher une autre proposition = la choisir
        if (autoTags(e).some(t => t.id === tag.id)) { autoRefuse(e, tag.id); toast(`${mTag(tag)} ne sera plus proposée pour cette carte`); break; } // toucher une proposition = la refuser
        const on = !(e.tags || []).some(t => t.id === tag.id); if (!on) autoRefuse(e, tag.id); busy = true;
        const sc = root.querySelector(".ftags"), y = sc ? sc.scrollTop : 0;
        setTag([ficheId], { id: tag.id, name: tag.name, color: tag.color }, on).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); const s2 = root.querySelector(".ftags"); if (s2) s2.scrollTop = y; });
        return;
      }
      case "fichex": ficheId = null; break;
      case "packquit": PACK = null; ficheId = null; break;
      case "pkth": if (!PKP) return; PKP.th = true; ficheId = PKP.ids[PKP.i]; thSheet = { q: "", t: null }; pkRender(); return;
      case "pktheme": if (!PKP) return; { const e = pkCard(), t = (UI.themes || []).find(x => x.id === el.dataset.id); if (e && t && pasAMoi(e)) { const w = thRes(t, e.card); if (w || !themesOf(e.card).includes(t)) { t.kw = w ? t.kw.filter(x => x !== w) : [...(t.kw || []), "=" + e.card.wikipedia_title]; saveUI(); THK = null; pkRender(); toast(w ? `Réservation annulée : ${mTheme(t)}` : `${mCard(e)} réservée dans ${mTheme(t)}\nrangée dès que tu l'auras`, 3200); return; } } } PKP.th = true; ficheId = PKP.ids[PKP.i]; thSheet = { q: "", t: el.dataset.id }; pkRender(); return;
      case "pkkind": { const k = el.dataset.k; UI.fpk = Object.assign({}, UI.fpk, { [k]: fpKind(k) === "themes" ? "tags" : "themes" }); saveUI(); pkRender(); return; }
      case "pkall": if (!PKP) return; PKP.tag = true; ficheId = PKP.ids[PKP.i]; tagSheet = { q: "" }; loadTags().then(() => pkRender()); pkRender(); return;
      case "pkstar": { const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || busy) return; busy = true; setStar(e.id, !e.starred).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; pkRender(); }); return; }
      case "pkrcy": {
        const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || e.starred || busy) return;
        if (!recOui(e)) return;
        busy = true; el.classList.add("wait"); recycle([e.id]).then(j => { toast(`Carte recyclée${j.balance != null ? " · solde " + mW(j.balance) : ""}`); QUEUE = QUEUE.filter(x => x !== e.id); saveQ(); }).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; pkRender(); }); return;
      }
      case "pkfix": { const k = el.dataset.k; UI.fpx = Object.assign({}, UI.fpx, { [k]: !fpFix(k) }); saveUI(); pkRender(); return; }
      case "pkprice": { const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || busy) return; busy = true; el.classList.add("wait"); refreshPrice(e.card.id, rarOf(e)).then(ok => { busy = false; if (ok) { const p = priceOf(e); toast(p ? `${mW(p.avg)} moyenne de la dernière semaine avec des ventes` : `${mW(null)} aucune vente récente`); } pkRender(); }); return; }
      case "pktag": {
        const e = pkCard(); if (!e || busy) return;
        const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(x => x.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        if (pasAMoi(e) || rsvPk(e) && rsvVu(e).some(t => t.id === tag.id)) { const on = rsvPose(e, tag); pkRender(); toast(on ? `${mTag(tag)} réservée pour ${mCard(e)}\nposée quand tu l'auras` : `Réservation annulée : ${mTag(tag)}`, 3200); return; }
        if (!autoTags(e).some(t => t.id === tag.id) && autoCands(e).some(t => t.id === tag.id)) { ASEL[e.id] = tag.id; delete PKP.ex[e.id]; pkRender(); return; } // au cas par cas : toucher une autre proposition = la choisir
        if (autoTags(e).some(t => t.id === tag.id)) { autoRefuse(e, tag.id); pkRender(); toast(`${mTag(tag)} ne sera plus proposée pour cette carte`); return; } // toucher une proposition = la refuser
        const on = !(e.tags || []).some(t => t.id === tag.id); if (!on) autoRefuse(e, tag.id); busy = true; pkRender();
        setTag([e.id], { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, on).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; pkRender(); });
        return;
      }
      case "fautook": {
        const e = ficheId && DB[ficheId]; if (!e || busy) return; const prop = autoTags(e); if (!prop.length) return; busy = true; render();
        (async () => { for (const tag of prop) await setTag([e.id], { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, true); })().then(() => toast(`Étiquette${prop.length > 1 ? "s" : ""} auto posée${prop.length > 1 ? "s" : ""} : ${prop.map(mTag).join(" ")}`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
      case "pkexcl": { // étiquette auto de la carte en vue : ne pas la poser (refus mémorisé), ou la remettre
        const e = pkCard(); if (!e) return; const x = PKP.ex[e.id];
        if (x) { for (const t of x) delete THX[e.id + "|" + t.id]; store("thx", THX); delete PKP.ex[e.id]; }
        else { const L = autoTags(e); if (!L.length) return; PKP.ex[e.id] = L; L.forEach(t => autoRefuse(e, t.id)); }
        pkRender(); return;
      }
      case "pkdit": PKED = {}; pkRender(); return;
      case "pkdok": PKED = null; pkRender(); return;
      case "pkreset": if (!confirm("Remettre le panneau de paquet dans l'agencement d'origine de WikiUI ?")) return; PKED = {}; for (const k of ["pkl", "fpc", "fpk", "fpx"]) delete UI[k]; saveUI(); pkRender(); return;
      case "pksel": PKED = { sel: PKED && PKED.sel === el.dataset.k ? null : el.dataset.k }; pkRender(); return;
      case "pkmv": { const s = pkl(), k = PKED && PKED.sel, j = k && pkOther[k][el.dataset.d]; if (!j) return; const b = s[k]; [s[k], s[j]] = [s[j], b]; pkSave(s); PKED = { sel: PKS.find(x => s[x] === b) }; pkRender(); return; }
      case "pkdel": { const s = pkl(), k = PKED && PKED.sel; if (!k) return; s[k] = null; PKED = {}; pkSave(s); pkRender(); return; }
      case "pkadd": PKED = { add: el.dataset.k }; pkRender(); return;
      case "pkaddx": PKED = {}; pkRender(); return;
      case "pkput": { const s = pkl(), k = PKED && PKED.add, b = el.dataset.b; if (!k || !pkFree(s).includes(b)) return; s[k] = b; pkSave(s); PKED = { sel: PKS.find(x => s[x] === b) }; pkRender(); return; }
      case "pkcol": { const k = el.dataset.k, L = fpCols(); UI.fpc = L.includes(k) ? L.filter(c => c !== k) : [...L, k]; saveUI(); pkRender(); return; }
      case "pkautook": {
        const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || busy) return; const prop = autoTags(e); if (!prop.length) return; busy = true; pkRender();
        (async () => { for (const tag of prop) await setTag([e.id], { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, true); })().then(() => toast(`Étiquette${prop.length > 1 ? "s" : ""} auto posée${prop.length > 1 ? "s" : ""} : ${prop.map(mTag).join(" ")}`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; pkRender(); });
        return;
      }
      case "nav": { const L = ficheList(), i = L.findIndex(x => x.id === ficheId), j = i + +el.dataset.d; if (L[j]) ficheId = L[j].id; break; }
      case "qskip": { qClean(); const i = QUEUE.indexOf(ficheId); if (i > -1) { QUEUE.splice(i, 1); QUEUE.push(ficheId); saveQ(); } ficheId = QUEUE[0] || null; break; }
      case "qquit": qMode = false; ficheId = null; break;
      case "qopen": qClean(); if (!QUEUE.length) break; qMode = true; ficheId = QUEUE[0]; break;
      case "qdel": { const n0 = QUEUE.length; QUEUE = QUEUE.filter(id => !SEL.has(id)); saveQ(); toast(`${nCart(n0 - QUEUE.length)} retirée(s) de la file de prix`); actSheet = null; SEL = null; break; }
      case "qclear": if (!confirm("Vider la file de prix ?")) return; QUEUE = []; saveQ(); break;
      case "qadd": { const n0 = QUEUE.length; for (const id of SEL) if (!QUEUE.includes(id)) QUEUE.push(id); saveQ(); toast(`₩ ${nCart(QUEUE.length - n0)} ajoutée(s) à la file de prix`); actSheet = null; SEL = null; break; }
      case "csfin": { const e = DB[ficheId], id = e.card.id, o = CS[id] || {}, v = el.dataset.v, au = finAuto(e); if (v === au) delete o.fin; else o.fin = v || "-"; if (Object.keys(o).length) CS[id] = o; else delete CS[id]; saveCS(); break; } // « Par défaut » sur une carte à finition d'office = la refuser
      case "info": { UI.info = !UI.info; saveUI(); const e = UI.info && carteVue(); if (e) ventesLire(e.card.id, rarOf(e)); break; }
      case "ventes": ventesLire(el.dataset.id, el.dataset.r, true); return;
      case "recycle1": {
        const e = DB[ficheId]; if (!e || e.starred || busy) return;
        if (!recOui(e)) return;
        const L = qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : listFor(v), i = L.findIndex(x => x.id === ficheId), next = L[i + 1] || L[i - 1];
        busy = true; el.classList.add("wait");
        recycle([e.id]).then(j => { toast(`Carte recyclée${j.balance != null ? " · solde " + mW(j.balance) : ""}`); QUEUE = QUEUE.filter(x => x !== e.id); saveQ(); ficheId = next && DB[next.id] ? next.id : null; if (!ficheId) qMode = false; }).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
      case "price": {
        if (busy) return; busy = true; el.classList.add("wait");
        const e = carteVue(), inQ = qMode && QUEUE.includes(ficheId);
        refreshPrice(el.dataset.id, e ? rarOf(e) : null, inQ ? e : null).then(ok => { busy = false; if (ok && inQ) { QUEUE = QUEUE.filter(x => x !== ficheId); saveQ(); qClean(); if (QUEUE.length) ficheId = QUEUE[0]; else { qMode = false; toast("File de prix terminée"); } } render(); });
        return;
      }
      case "fold": { const k = el.dataset.k, s2 = new Set(v.open || []); s2.has(k) ? s2.delete(k) : s2.add(k); vmeta("open", [...s2]); break; }
      case "selmode": if (!SEL) hintOnce("selmode"); SEL = SEL ? null : new Set(); SELALL = false; actSheet = null; break;
      case "selall": { const L = listFor(v), PI = pageInfo(v, L); openOnly(v, PI.slice).forEach(e => SEL.add(e.id)); break; }
      case "selfilter": openOnly(v, listFor(v)).forEach(e => SEL.add(e.id)); SELALL = true; break;
      case "selpage": { const L = listFor(v), PI = pageInfo(v, L); SEL = new Set(openOnly(v, PI.slice).map(e => e.id)); SELALL = false; break; }
      case "selnone": SEL = new Set(); actSheet = null; break;
      case "selacts": actSheet = { mode: "" }; break;
      case "actx": actSheet = null; break;
      case "actback": actSheet = { mode: "" }; break;
      case "actmode": actSheet = { mode: el.dataset.m }; break;
      case "bstar": { if (busy) return; const on = el.dataset.on === "1", ids = [...SEL].filter(id => DB[id] && DB[id].starred !== on); busy = true; render();
        bulkStar(ids, on).then(() => toast(`${ids.length} carte${ids.length > 1 ? "s" : ""} ${on ? "ajoutée(s) aux" : "retirée(s) des"} favoris`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; actSheet = null; render(); }); return; }
      case "untag": { if (busy) return; const tid = el.dataset.id, ids = [...SEL].filter(id => (DB[id].tags || []).some(t => t.id === tid)); busy = true; render();
        bulkUntag(ids, tid).then(() => toast(`Étiquette retirée de ${ids.length} carte${ids.length > 1 ? "s" : ""}`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "recycle": { if (busy) return; const KP = v.dup ? dupInfo().keep : null, ids = [...SEL].filter(id => DB[id] && !DB[id].starred && !(v.dup && (DB[id].count || 1) > 1) && !(KP && KP.has(id))).slice(0, RMAX); if (!ids.length) { toast("Rien à recycler."); return; } busy = true; render();
        recycle(ids).then(j => { ids.forEach(id => { if (!DB[id]) SEL.delete(id); }); const left = [...SEL].filter(id => DB[id] && !DB[id].starred).length; toast(`${nCart(j.discarded_count ?? ids.length)} recyclée(s)${j.balance != null ? " · solde " + nf(j.balance) : ""}${left ? `\n${left} encore sélectionnée${left > 1 ? "s" : ""}` : ""}`); if (!left) { SEL = new Set(); actSheet = null; } }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "gpg": { const k = el.dataset.k, g = v.id + "\u0001" + k; GP[g] = Math.max(0, (GP[g] || 0) + +el.dataset.d); render(); const h = [...root.querySelectorAll(".body .gh")].find(x => x.dataset.k === k); if (h) h.scrollIntoView({ block: "start" }); vFill(); return; }
      case "pg": PAGE[v.id] = Math.max(0, (PAGE[v.id] || 0) + +el.dataset.d); render(); { const b = root.querySelector(".body"); if (b) b.scrollTop = 0; vFill(); } return;
      case "design": SMP = {}; designOpen = "profile"; break;
      case "pblk": { const S2 = pblkSlots().slice(); S2[+el.dataset.i] = el.dataset.v; UI.pblk = S2; saveUI(); break; }
      case "pstat": PSTAT = PSTAT === el.dataset.k ? null : el.dataset.k; haptic(); break;
      case "dtst": edit(L => { L[dSize].tags = true; L[dSize].tstyle = el.dataset.v; }); break;
      case "dimg": edit(L => { L[dSize][el.dataset.k] = el.dataset.v; }); break;
      case "dfav": SFAV = !SFAV; break;
      case "dsample": SAMPLE = el.dataset.v; break;
      case "sellsite": { // appui long sur ₩ : vendre sur WikiMasters (la vente se fait dans la fenêtre du site)
        const e = ficheId && DB[ficheId]; if (e) { const t = e.card.wikipedia_title; try { sessionStorage.setItem("wcx:sell", t); } catch (_) {} try { navigator.clipboard.writeText(t).then(() => { try { sessionStorage.setItem("wcx:sellcp", "1"); } catch (_) {} }, () => {}); } catch (_) {} }
        if (ACC && ACC.auc && ACC.auc.n >= ACC.auc.max) toast(`Déjà ${ACC.auc.n} enchères en cours sur ${ACC.auc.max} possibles.`, 4000);
        UI.open = false; saveUI(); designOpen = false; ficheId = null; render(); setTimeout(() => location.assign("/collection"), 180); return;
      }
      case "dcopy": { // réglage de base à intégrer au script : copié pour être collé à Claude
        const txt = dFin ? `WikiUI ${APPV} · finition ${finBy(dFin).nom} :\n` + JSON.stringify({ fins: [{ id: dFin, nom: finBy(dFin).nom, look: FK(dFin) }] }) : `WikiUI ${APPV} · apparence ${dRar} :\n` + JSON.stringify({ look: { [dRar]: LK(dRar) } });
        const ok = () => toast("Copié : à coller à Claude"), ko = () => { try { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); ok(); } catch (e) { toast("Copie impossible"); } };
        try { navigator.clipboard.writeText(txt).then(ok, ko); } catch (e) { ko(); }
        return;
      }
      case "dbdg": { const k = el.dataset.k, v = el.dataset.v; edit(L => { const z = L[dSize]; if (/bk$/.test(k)) { if (z[k]) delete z[k]; else z[k] = true; } else z[k] = v === "t" ? true : v === "f" ? false : v; }); break; }
      case "profile": SMP = {}; designOpen = "profile"; break;
      case "tagord": if (el.dataset.v === "mine" && !(UI.tagmine || []).length) UI.tagmine = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr")).map(t => t.id); UI.tagord = el.dataset.v; saveUI(); break;
      case "tagfirst": UI.tagfirst = el.dataset.v === "1"; saveUI(); break;
      case "edmv": edBouge(el.dataset.k, el.dataset.id, el.dataset.d); return;
      case "rsvgo": { const L = rsvDue(); if (busy || !L.length) return; busy = true; rsvBande(); rsvEnvoie(L).then(() => toast(L.length === 1 ? `${mCard(L[0][1])} · ${L[0][2].map(mTag).join(" ")}` : `Étiquettes réservées posées sur ${nCart(L.length)}`, 3200)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); rsvBande(); }); return; }
      case "rsvx": RSVX = el.dataset.k; rsvBande(); return;
      case "rsvdel": { const r = RSV.find(x => x.t === el.dataset.t); if (!r) return; r.tags = el.dataset.id ? r.tags.filter(x => x !== el.dataset.id) : []; RSV = RSV.filter(x => x.tags.length); saveRSV(); rsvSoon(); toast(`Réservation annulée : ${mB(r.t)}`); break; }
      case "tagsed": if (!tagSheet) return; TDR = null; tagSheet.ed = tagSheet.ed === el.dataset.id ? null : el.dataset.id; break;
      case "edvoir": { // appui long sur une étiquette ou un thème d'une colonne : son éditeur
        const th = el.dataset.a === "pktheme", id = el.dataset.id; if (PKP) { PKP[th ? "th" : "tag"] = true; ficheId = PKP.ids[PKP.i]; } if (!ficheId) return; TDR = THDR = null; if (th) thSheet = { q: "", t: id }; else tagSheet = { q: "", ed: id }; if (PKP) pkRender(); else render(); return; }
      case "tedit": TDR = null; if (tagSheet) { tagSheet.ed = null; break; } TEDIT = el.dataset.id && TEDIT !== el.dataset.id ? el.dataset.id : null; break;
      case "tsave": { const b = el.closest(".tedit"), t = tagById(el.dataset.id); if (!t || busy) return; busy = true;
        tagSave(t.id, tagNom(t.name, b.querySelector(".temo").value.trim(), b.querySelector(".tname").value), TDR && TDR.id === t.id && TDR.col || t.color).then(() => { TEDIT = null; TDR = null; if (tagSheet) tagSheet.ed = null; const x = tagById(t.id) || t; toast(`${mTag(x)} enregistrée\n${nCart(all().filter(e => (e.tags || []).some(g => g.id === t.id)).length)}`, 3200); }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "tmerge": { const b = el.closest(".tedit"), to = b.querySelector(".tmerge").value, A = tagById(el.dataset.id), B = tagById(to); if (busy || !A) return;
        if (TSRC !== "merge") { // dupliquer (cartes d'une autre étiquette) ou créer à partir d'un thème : la source n'est pas modifiée
          const th = TSRC === "theme" && (UI.themes || []).find(x => x.id === to); if (TSRC === "theme" ? !th : !B) { toast(TSRC === "theme" ? "Choisis d'abord un thème." : "Choisis d'abord l'étiquette à copier."); return; }
          const ids = (th ? themeCards(th) : all().filter(e => (e.tags || []).some(g => g.id === B.id))).filter(e => !(e.tags || []).some(g => g.id === A.id)).map(e => e.id);
          if (!ids.length) { toast("Aucune carte à ajouter : elles ont déjà cette étiquette."); return; }
          if (!confirm(`Poser cette étiquette sur ${nCart(ids.length)} ?\n\n${A.name}\n\n${th ? "Cartes du thème" : "Cartes qui ont l'étiquette"} : ${th ? th.name : B.name}\n${th ? "Le thème" : "Cette étiquette"} ne change pas.`)) return; busy = true; toast("Étiquetage en cours…");
          tagSpread(ids, A).then(() => toast(`${mTag(A)} posée sur ${nf(ids.length)} carte${ids.length > 1 ? "s" : ""}\n${th ? "du thème " + mTheme(th) : "de " + mTag(B)}`, 3200)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return;
        }
        if (!B) { toast("Choisis l'étiquette de destination."); return; }
        if (!confirm(`Fusionner ces deux étiquettes ?\n\n${A.name}  →  ${B.name}\n\nLes ${nCart(A.n)} de la première reçoivent la seconde, puis la première est supprimée. Irréversible.`)) return; busy = true; toast("Fusion en cours…");
        tagMerge(A.id, B.id).then(n => { toast(`${nCart(n)} passées dans ${mTag(B)}`); TEDIT = null; if (tagSheet) tagSheet.ed = null; }).catch(err => toast("✕ " + err.message + " Rien n'a été supprimé si l'étape a échoué avant la fin.")).finally(() => { busy = false; render(); }); return; }
      case "tdel": { const A = tagById(el.dataset.id); if (!A || !confirm(`Supprimer cette étiquette ?\n\n${A.name}\n\nElle sera retirée de ses ${nCart(A.n)}. Irréversible.`)) return; busy = true;
        tagDelete(A.id).then(n => { toast(`${mTag(A)} supprimée (${nCart(n)})`); TEDIT = null; if (tagSheet) tagSheet.ed = null; }).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "thnew": { const i = $R(".nth"), name = (i && i.value || "").trim(); if (!name) return; const t = { id: "th" + Date.now().toString(36), name, emo: (name.match(EMO) || [""])[0], color: TCOLS[(UI.themes || []).length % TCOLS.length], kw: [normT(name.replace(EMO, "")).trim()].filter(Boolean) }; UI.themes = [...(UI.themes || []), t]; saveUI(); THK = null; THEDIT = t.id; toast(`Thème créé : ${mTheme(t)}\n${nCart(themeCount(t))}`, 3200); break; }
      case "thedit": THDR = null; if (thSheet) { thSheet.t = null; break; } THEDIT = el.dataset.id && THEDIT !== el.dataset.id ? el.dataset.id : null; break;
      case "thkwadd": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), i = $R(".thkw"), w = (i && i.value || "").trim(); if (!t || !w) return; if ((t.kw || []).some(k => normT(k).trim() === normT(w).trim())) { toast(`${mB(w)} est déjà dans ${mTheme(t)}`); return; } const n0 = themeCount(t); t.kw = [...(t.kw || []), w]; saveUI(); THK = null; thToast(t, w, true, n0); break; }
      case "thkwdel": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t) return; const w = (t.kw || [])[+el.dataset.k], n0 = themeCount(t); if (w == null) return; t.kw = t.kw.filter((_, k) => k !== +el.dataset.k); saveUI(); THK = null; thToast(t, w, false, n0); break; }
      case "thsave": { THDR = null; const t = (UI.themes || []).find(x => x.id === el.dataset.id), b = el.closest(".tedit"); if (!t) return; t.name = b.querySelector(".thname").value.trim() || t.name; t.emo = b.querySelector(".themo").value.trim();
        const i = b.querySelector(".thkw"), w = (i && i.value || "").trim(), n0 = themeCount(t), plus = w && !(t.kw || []).some(k => normT(k).trim() === normT(w).trim()); if (plus) t.kw = [...(t.kw || []), w]; // mot tapé sans toucher Ajouter : pas perdu
        saveUI(); THK = null; THEDIT = null; if (thSheet) thSheet.t = null; const n = themeCount(t), d = n - n0; toast(`${mTheme(t)} enregistré${plus ? `, avec ${mB(w)}` : ""}\n${nf(n)} carte${n > 1 ? "s" : ""} dans le thème${plus ? " · " + (d ? "+" + nf(d) : "aucune en plus") : ""}`, 3600); break; }
      case "thdel": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t || !confirm(`Supprimer ce thème ?\n\n${t.name}\n\nLes cartes et les étiquettes ne sont pas touchées.`)) return; UI.themes = UI.themes.filter(x => x.id !== t.id); for (const v of VIEWS) if ((v.th || []).includes(t.id)) v.th = v.th.filter(x => x !== t.id); finRelink("themes", t.id); saveViews(); saveUI(); THK = null; THEDIT = null; if (thSheet) thSheet.t = null; toast(`Thème ${mTheme(t)} supprimé`); break; }
      case "th2tag": { const s0 = $R(".nthsel"), t = (UI.themes || []).find(x => x.id === (s0 && s0.value)); if (busy) return; if (!t) { toast("Choisis d'abord un thème."); return; }
        const typed = (($R(".ntag") || {}).value || "").trim().slice(0, 48), name = typed || ((t.emo ? t.emo + " " : "") + t.name).slice(0, 48), same = x => x.trim().toLowerCase();
        const ex = allTagsUse().find(x => same(x.name) === same(name) || (!typed && same(x.name) === same(t.name)));
        const ids = themeCards(t).filter(e => !(ex && (e.tags || []).some(g => g.id === ex.id))).map(e => e.id); if (!ids.length) { toast("Aucune carte à étiqueter dans ce thème."); return; }
        if (!confirm(`${ex ? "Poser l'étiquette existante" : "Créer l'étiquette"} ${ex ? "" : "et la poser "}sur les ${nCart(ids.length)} de ce thème ?\n\nÉtiquette : ${ex ? ex.name : name}\nThème : ${t.name}`)) return; busy = true; toast("Étiquetage en cours…");
        (async () => { const tag = ex || await createTag(name, t.color); if (!tag) throw new Error("Étiquette non créée."); if (!ex) { UI.tagmine = [...(UI.tagmine || []), tag.id]; saveUI(); } await tagSpread(ids, tag); return tag; })()
          .then(tag => toast(`${mTag(tag)} posée sur ${nf(ids.length)} carte${ids.length > 1 ? "s" : ""}`, 3200)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "thauto": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t) return; const v = el.closest(".tedit").querySelector(".thauto").value; if (v) t.auto = v; else delete t.auto; saveUI(); toast(v ? `Auto : ${mTag(tagById(v) || {})} sera proposée à la révélation` : "Étiquette automatique retirée"); break; }
      case "autoapply": UI.autoapply = el.dataset.v === "1"; saveUI(); break;
      case "automode": UI.automode = el.dataset.v; saveUI(); break;
      case "thautox": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t) return; delete t.auto; saveUI(); toast(`Étiquette auto retirée du thème ${mTheme(t)}`); break; }
      case "thclean": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), tag = t && tagById(t.auto); if (!tag || busy) return; const L = thOut(t); if (!L.length) return;
        if (!confirm(`Retirer cette étiquette de ${nCart(L.length)} qui ne sont plus dans le thème ?\n\nÉtiquette : ${tag.name}\nThème : ${t.name}\n\n${L.slice(0, 6).map(e => "· " + e.card.wikipedia_title).join("\n")}${L.length > 6 ? "\n…" : ""}\n\nAttention : l'étiquette est retirée même si tu l'avais posée à la main.`)) return;
        busy = true; toast("Retrait en cours…");
        bulkUntag(L.map(e => e.id), tag.id).then(() => toast(`${mTag(tag)} retirée de ${nCart(L.length)}`)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "thapply": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), sel = t && t.auto && tagById(t.auto) ? [tagById(t.auto)] : []; if (!t) return; if (!sel.length) { toast("Choisis d'abord l'étiquette du thème."); return; }
        const ids = themeCards(t).filter(e => autoOk(e, t.auto)).map(e => e.id); if (!ids.length) { toast("Aucune carte à étiqueter."); return; }
        if (!confirm(`Poser ces étiquettes sur les ${nCart(ids.length)} du thème ?\n\n${sel.map(x => x.name).join(", ")}\nThème : ${t.name}`)) return; busy = true; toast("Étiquetage en cours…");
        (async () => { for (const tag of sel) { for (const part of chunks(ids, 200)) await setTag(part, tag, true); patchCardsAdd(ids, tag); } })().then(() => toast(`${sel.map(mTag).join(" ")} posée sur ${nCart(ids.length)}`)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "rsec": { if (setOn()) { UI.rset = Object.assign({}, UI.rset, { [el.dataset.v]: !(UI.rset || {})[el.dataset.v] }); saveUI(); break; } UI.rsec = UI.rsec || {}; UI.rsec[el.dataset.v] = UI.rsec[el.dataset.v] === false; saveUI(); break; }
      case "hand": UI.hand = el.dataset.v; saveUI(); break;
      /* fiche : personnalisation sur place (10-fiche.js) */
      case "fedit": FED = {}; break;
      case "fedok": FED = null; break;
      case "siteno": { if (el.dataset.v === "mk" || el.dataset.v === "wish") { if (WCSF) { WCSF.setAttribute("data-wcs-mk", ""); ficheCale(); } toast("Touche " + mB(el.dataset.v === "mk" ? "Marché" : "Liste de souhaits") + ", plus bas dans la page", 3600); return; } const l = el.dataset.v === "disc" ? "Défausser" : "Mettre aux enchères"; if (FSTAR) { toast(`Carte en favori, donc verrouillée\nretire l'étoile pour ${el.dataset.v === "disc" ? "la défausser" : "la vendre"}`, 3600); return; } if (WCSF) { WCSF.setAttribute("data-wcs-vb", ""); ficheCale(); } toast("Touche " + mB(l) + ", plus bas dans la fiche", 3600); return; }
      case "fereset": if (!confirm("Remettre la fiche dans l'agencement d'origine de WikiUI ?")) return; FED = {}; if (PKP && PKP.fi) { delete UI.fpc; delete UI.fpk; delete UI.fpx; delete UI.fsa; delete UI.fsx; } UI.fl = clone(FL0); saveUI(); break;
      case "febar": { const k = el.dataset.k, f = fl(), g = feGroup(f, k), j = g[g.indexOf(k) + +el.dataset.d]; if (!j) return; const a = f.order.indexOf(k), b = f.order.indexOf(j); [f.order[a], f.order[b]] = [j, k]; flSave(f); break; }
      case "fehide": { const k = el.dataset.k, f = fl(); if (k === "acts") return; if (f.hide.includes(k)) f.hide = f.hide.filter(x => x !== k); else { f.hide.push(k); if (k === "tags" && !f.acts.includes("tags")) { f.acts.push("tags"); toast("Bouton Étiquettes remis dans la barre d'action :\nc'est le seul accès quand leur barre est masquée"); } } FED = {}; flSave(f); break; }
      case "fecol": { const k = el.dataset.k, f = fl(); f.col = f.col.includes(k) ? f.col.filter(x => x !== k) : flCols(f.col.concat(k)); FED = {}; flSave(f); break; }
      case "ferows": { const f = fl(); f.n = f.n === 2 ? 1 : 2; flSave(f); break; }
      case "fesel": { const v = el.dataset.k + "|" + el.dataset.b, na = el.dataset.k === "acts" && carteVue() && feNa(el.dataset.b, carteVue()); if (na) toast(`${FLB.acts[el.dataset.b]} : absent de cette carte\n${na}`, 4200); FED = { sel: FED && FED.sel === v ? null : v }; break; }
      case "femv": { const [k, b] = (FED && FED.sel || "").split("|"), f = fl(), L = f[k]; if (!L) return; const i = L.indexOf(b), j = i + +el.dataset.d; if (i < 0 || !L[j]) return; [L[i], L[j]] = [L[j], L[i]]; flSave(f); break; }
      case "fedel": { const [k, b] = (FED && FED.sel || "").split("|"), f = fl(); if (!f[k] || !feCanDel(f, k, b)) return; f[k] = f[k].filter(x => x !== b); FED = {}; flSave(f); break; }
      case "feadd": FED = { add: el.dataset.k }; break;
      case "feaddx": FED = {}; break;
      case "feput": { const k = FED && FED.add, b = el.dataset.b, f = fl(); if (!k || !FLB[k][b] || f[k].includes(b)) return; f[k].push(b); FED = { sel: k + "|" + b }; flSave(f); break; }
      case "newtag": { const i = $R(".ntag"), name = (i && i.value || "").trim(); if (!name) return; if (allTagsUse().some(t => t.name.toLowerCase() === name.toLowerCase())) { toast("Cette étiquette existe déjà."); return; } createTag(name).then(t => { if (t) { UI.tagmine = [...(UI.tagmine || []), t.id]; saveUI(); toast(`Étiquette créée : ${mTag(t)}`); } }).catch(err => toast(err.message, 0, err)).finally(render); return; }
      case "fontall": UI.fontAll = !UI.fontAll; saveUI(); fontPreset(); fontLooks("Ma police"); break;
      case "fontdel": if (!confirm(`Supprimer cette police ?\n\n${FONT}`)) return; FONT = null; idbSet("font", null).catch(() => {}); delete TPRE["Ma police"]; fontLooks("Actuel"); break;
      case "netlog": UI.netlog = el.dataset.v === "on"; saveUI(); toast(UI.netlog ? "● Journal réseau activé" : "Journal réseau arrêté"); break;
      case "netexport": exportNet(); return;
      case "netclear": if (!confirm("Vider le journal réseau ?")) return; NETLOG = []; idbSet("netlog", NETLOG).catch(() => {}); break;
      case "dclose": designOpen = false; if (PROFX) { PROFX = false; UI.open = false; saveUI(); } break;
      case "gopulls": UI.open = false; saveUI(); designOpen = false; ficheId = null; render(); location.assign("/pulls"); return;
      case "amisel": case "amitag": case "amikw": case "amidel": case "amimk": amiAct(a, el.dataset.v); break;
      case "amiopen": amiAct(a, el.dataset.v); /* puis le Profil, ✕ revient à l'échange */
      case "openprof": SMP = {}; UI.open = true; saveUI(); designOpen = "profile"; PROFX = true; ficheId = null; sheet = null; if (dbReady && !all().length) setTimeout(() => sync(true), 300); break;
      case "wvset": case "wvrev": case "wvg": case "wvre": case "wvpan": case "wvqo": case "wvsale": case "wvq": case "wvf": case "wval": wvAct(a, el); return;
      case "wvall": wvAct(a, el); return;
      case "xvset": xvSet(el.dataset.id); return;
      case "wvper": UI.wvper = +el.dataset.v; saveUI(); WBACK && (WBACK.re = true); renderSheet(); return;
      case "psopen": PRSO = PRSO === +el.dataset.i ? null : +el.dataset.i; siteScan(); return;
      case "psset": { const S2 = profSlots().slice(); S2[PRSO] = el.dataset.v; UI.psite = S2; PRSO = null; saveUI(); siteScan(); return; }
      case "siteacts": document.documentElement.toggleAttribute("data-wcs-sa"); siteScan(); return;
      case "sitedock": if (dockQ()) { dockQset(false); return; } if (document.documentElement.hasAttribute("data-wcs-al")) { alSet(false); return; } if (WBACK && sheet) { wvx(); return; } if (document.documentElement.hasAttribute("data-wcs-ow")) { wvAct("wvpan", el); return; } dockOpen(!document.documentElement.hasAttribute("data-wcs-bo")); return;
      case "wishre": wishRead(el.dataset.v); return;
      case "sitecols": if (!WCS) return;
        UI.site = Object.assign({}, UI.site, { [WCS.k]: el.dataset.v ? +el.dataset.v : siteCols(WCS.k) === 2 ? 4 : 2 }); saveUI(); siteScan(); return;
      case "ovtoggle": UI.off = !UI.off; saveUI(); siteGold(); siteScan(true); { const H = UI.hints || (UI.hints = {}), t1 = !UI.off && !H.param; if (t1) { H.param = 1; saveUI(); } toast(UI.off ? "WikiUI éteinte : WikiMasters reprend la main" : "WikiUI allumée" + (t1 ? "\nses réglages sont dans la page Paramètres du site" : ""), t1 ? 4200 : 0); } break;
      case "dtab": dTab = el.dataset.v; break;
      case "drar": dRar = el.dataset.v; dFin = ""; if (dTab === FTAB) dTab = "cadre"; break;
      case "dfin": dFin = el.dataset.v; if (dFin === SHY) { dRar = "L"; if (dTab === "cadre" || dTab === FTAB) dTab = "fond"; } else if (dTab === "cadre") dTab = FTAB; break;
      case "finnew": finNew(); break;
      case "findel": finDel(dFin); break;
      case "finmv": { const L = D.fins, i = L.findIndex(f => f.id === dFin), j = i + +el.dataset.d; if (i < 0 || !L[j] || L[j].id === SHY) return; [L[i], L[j]] = [L[j], L[i]]; saveDesign(); applyDesign(); break; }
      case "finunl": { const f = finBy(dFin), k = el.dataset.k; if (!f || !f[k]) return; f[k] = f[k].filter(x => x !== el.dataset.id); saveDesign(); break; }
      case "dsize": dSize = el.dataset.v; break;
      case "dset": dset(el.dataset.p, el.dataset.v, el.dataset.t); break;
      case "favk": { const v = el.dataset.v, m = dSize === "mini"; D.fav[dSize] = v ? ["star", "dia", "frame"].filter(k => (k === v) !== favHas(m, k)).join(" ") : ""; saveDesign(); applyDesign(); break; }
      case "dpre": edit(L => { L.typo = Object.assign({ preset: el.dataset.v }, TPRE[el.dataset.v]); }); break;
      case "dpref": edit(L => { if (el.dataset.k === "fond") L.fond = clone(fondPre(el.dataset.v)); else { const v = el.dataset.v; L.cadre = clone(v[0] === "a" ? CADRE_ANC[v.slice(1)] : CADRE_PRE[v]); } }); break;
      case "lksave": lkSave(); break;
      case "lksaveall": lkSaveAll(); break;
      case "lkreset": lkReset(); break;
      case "lkresetall": lkResetAll(); break;
      case "dexport": exportDesign(el.dataset.v); return;
      case "bdreset": D.badges.q = DESIGN_DEFAULT.badges.q.slice(); D.badges.v = DESIGN_DEFAULT.badges.v.slice(); saveDesign(); break;
      case "dimport": { const inp = $R(".dfile"); if (inp) inp.click(); return; }
      case "dreset": if (!confirm("Revenir au design livré avec la surcouche ? Tes réglages de design seront effacés.")) return; D = clone(DESIGN_DEFAULT); DR = {}; FDR = {}; dFin = ""; saveDR(); saveFDR(); saveDesign(); applyDesign(); break;
      case "pick": { const id = el.dataset.id; SEL.has(id) ? SEL.delete(id) : SEL.add(id); selPatch(id); return; }
      case "tagsheet": actSheet = null; tagSheet = { q: "" }; loadTags().then(() => { if (tagSheet) render(); }); break;
      case "tagx": tagSheet = null; actSheet = null; break;
      case "thsheet": thSheet = { q: "", t: null }; break;
      case "thx": thSheet = null; if (PKP) PKP.th = false; break;
      case "thsw": THDR = null; thSheet.t = thSheet.t === el.dataset.id ? null : el.dataset.id; thSheet.q = ""; break;
      case "thsword": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), w = el.dataset.w; if (!t || !w) return; const n0 = themeCount(t), has = (t.kw || []).some(k => normT(k) === w); t.kw = has ? (t.kw || []).filter(k => normT(k) !== w) : [...(t.kw || []), w]; saveUI(); THK = null; thToast(t, w, !has, n0); break; }
      case "thsnew": { const name = (thSheet.q || "").trim(); if (!name) return; const t = { id: "th" + Date.now().toString(36), name, emo: (name.match(EMO) || [""])[0], color: TCOLS[(UI.themes || []).length % TCOLS.length], kw: [] }; UI.themes = [...(UI.themes || []), t]; thSheet = { q: "", t: t.id }; saveUI(); THK = null; toast(`Thème créé : ${mTheme(t)}\nchoisis ses mots-clés`, 3200); break; }
      case "star": { const e = DB[ficheId]; if (!e || busy) return; busy = true; setStar(e.id, !e.starred).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "tagtoggle": {
        if (busy) return; const ids = ficheId ? [ficheId] : [...SEL];
        const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(e => e.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        if (ficheId && pasAMoi(carteVue())) { const e = carteVue(), on = rsvPose(e, tag); render(); toast(on ? `${mTag(tag)} réservée pour ${mCard(e)}\nposée quand tu l'auras` : `Réservation annulée : ${mTag(tag)}`, 3200); return; }
        const on = ficheId ? !(DB[ficheId].tags || []).some(t => t.id === tag.id) : true;
        busy = true; render();
        setTag(ids, { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, on).then(() => { if (ids.length > 1) toast(`${mTag(tag)} posée sur ${ids.length} cartes`); }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
      case "tagnew": {
        if (busy) return; const name = (tagSheet.q || "").trim(); if (!name) return; const ids = ficheId ? [ficheId] : [...SEL];
        busy = true; render();
        const cv = ficheId && carteVue(); createTag(name).then(t => t && (cv && pasAMoi(cv) ? Promise.resolve(rsvPose(cv, t)).then(() => toast(`Étiquette créée : ${mTag(t)}\nréservée pour ${mCard(cv)}`, 3200)) : setTag(ids, t, true).then(() => toast(`Étiquette créée : ${mTag(t)}\nposée sur ${ids.length > 1 ? nCart(ids.length) : mCard(DB[ids[0]])}`, 3200)))).then(() => { if (tagSheet) tagSheet.q = ""; }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
    }
    if (edLeger(a)) return;
    render();
  }

  /* ---------- styles (src/styles.css) ---------- */
  const CSS = `
  /* 9 couleurs, pas une de plus : --w-or doré (accent) · --w-fond fond de l'interface et des panneaux ouverts · --w-panneau blocs · --w-bouton boutons · --w-trait bordures · --w-texte texte · --w-doux texte secondaire et légendes · --w-rouge alerte, suppression · --w-vert succès.
     Teintes calculées, jamais choisies à la main : --w-or-14 (fond) et --w-or-35 (bord), idem rouge et vert. Hors palette : raretés, finitions, étiquettes et thèmes du joueur, bleu des favoris, contour multicolore du bouton Étiquettes, blanc sur image et messages. --w-los losange, --w-logo ◈. --w-t : LA petite taille de texte (11 px depuis la 0.52, 10 en 0.51 ; une seule valeur à changer). Champs de saisie à part. --cible-toucher : taille minimum d'une zone de toucher (0.56), même nom que dans le design system. */
  #wcx,html[data-wcs],html[data-wcs-fi],html[data-wcs-or],html[data-wcs-p]{--w-or:#F5B544;--w-fond:#111316;--w-panneau:#1C1F24;--w-bouton:#22262C;--w-trait:#2E333A;--w-texte:#F2EFE8;--w-doux:#A8A39A;--w-rouge:#FF8A8E;--w-vert:#7BD88F;--w-or-14:color-mix(in srgb,var(--w-or) 14%,var(--w-panneau));--w-or-35:color-mix(in srgb,var(--w-or) 35%,var(--w-panneau));--w-rouge-14:color-mix(in srgb,var(--w-rouge) 14%,var(--w-panneau));--w-rouge-35:color-mix(in srgb,var(--w-rouge) 35%,var(--w-panneau));--w-vert-14:color-mix(in srgb,var(--w-vert) 14%,var(--w-panneau));--w-t:11px;--cible-toucher:44px;--w-verre-plein:color-mix(in srgb,var(--w-fond) 97%,transparent);--w-verre:color-mix(in srgb,var(--w-fond) 86%,transparent);--w-r-bloc:18px;--w-r-btn:12px;--w-r-bande:12px;--w-r-act:18px;--w-ombre:0 6px 22px rgba(0,0,0,.6);--w-ec:10px;--w-ec-pil:6px;--w-ec-bar:8px;--w-mg:12px;--w-mg-pan:14px;--w-r-pil:99px;--w-r-rond:50%;--w-f-texte:Inter,system-ui,-apple-system,sans-serif;--w-f-titre:'WikiUI Titre',Inter,sans-serif;--w-f-num:ui-monospace,monospace;--w-recy:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M10.2 3.7a8.5 8.5 0 0 0 0 16.6'/%3E%3Cpath d='M7 21.5l3.2-1.2-1.7-2.9'/%3E%3Cpath d='M13.8 20.3a8.5 8.5 0 0 0 0-16.6'/%3E%3Cpath d='M17 2.5l-3.2 1.2 1.7 2.9'/%3E%3C/svg%3E");--w-tpage:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='4' y='4' width='6' height='6' rx='1'/%3E%3Crect x='14' y='4' width='6' height='6' rx='1'/%3E%3Crect x='4' y='14' width='6' height='6' rx='1'/%3E%3Cpath d='M14 17l2.5 2.5L21 15'/%3E%3C/svg%3E");--w-livre:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 6.5C10 5 7 4.5 3 4.5v13c4 0 7 .5 9 2 2-1.5 5-2 9-2v-13c-4 0-7 .5-9 2z'/%3E%3Cpath d='M12 6.5v13'/%3E%3C/svg%3E");--w-amis:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='9' cy='8' r='3.5'/%3E%3Cpath d='M2.5 20a6.5 6.5 0 0 1 13 0'/%3E%3Cpath d='M16 4.8a3.5 3.5 0 0 1 0 6.4'/%3E%3Cpath d='M18.2 14.2a6.5 6.5 0 0 1 3.3 5.8'/%3E%3C/svg%3E");--w-croix:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M6 6l12 12M18 6 6 18'/%3E%3C/svg%3E");--w-los:polygon(50% 0,100% 50%,50% 100%,0 50%);--w-logo:polygon(evenodd,50% 0,100% 50%,50% 100%,0 50%,50% 0,50% 12%,88% 50%,50% 88%,12% 50%,50% 12%,50% 28%,72% 50%,50% 72%,28% 50%,50% 28%,50% 0)}
  #wcx{position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:14px/1.35 Inter,system-ui,-apple-system,sans-serif;color:var(--w-texte);-webkit-text-size-adjust:100%}
  #wcx *{box-sizing:border-box}
  #wcx .fab{pointer-events:auto;position:fixed;left:10px;top:calc(8px + env(safe-area-inset-top));border:0;border-radius:var(--w-r-pil);background:color-mix(in srgb,var(--w-fond) 92%,transparent);color:var(--w-or);font:700 var(--w-t) Inter,system-ui,sans-serif;padding:8px 12px;box-shadow:0 4px 14px rgba(0,0,0,.45),inset 0 0 0 1px color-mix(in srgb,var(--w-or) 33%,transparent);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  #wcx .fabs{pointer-events:none;position:fixed;left:10px;top:calc(8px + env(safe-area-inset-top));display:flex;align-items:center;gap:var(--w-ec);z-index:2147483645}
  #wcx .fabs button{pointer-events:auto}
  #wcx .fabx{display:contents}
  #wcx .fab.sel{height:30px;padding:0 12px;white-space:nowrap}
  #wcx .fab.sel.ok{color:var(--w-vert)}
  #wcx .fabs .fab{position:relative;left:auto;top:auto}
  #wcx.open .fabs{display:none}
  /* boutons « méta » (couper, personnaliser, terminer, réinitialiser) : même rond partout, zone de toucher de 44 px */
  #wcx .mt{position:relative;flex:none;width:30px;height:30px;border:0;border-radius:var(--w-r-rond);padding:0;display:grid;place-items:center;background:color-mix(in srgb,var(--w-fond) 92%,transparent);color:var(--w-texte);font:700 var(--w-t) Inter,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.45),inset 0 0 0 1px color-mix(in srgb,var(--w-or) 33%,transparent)}
  #wcx .mt::after{content:"";position:absolute;inset:-7px -5px}
  #wcx .mt svg{width:15px;height:15px}
  #wcx .mt.on{background:var(--w-or);color:var(--w-fond)}
  /* pilule ◈ WikiUI : un toucher éteint ou allume ; éteinte, doré plein */
  #wcx .fabs .fab{min-height:30px}
  #wcx .fabs>.fab::after{content:"";position:absolute;inset:-7px 0}
  #wcx.off .fabs>.fab{background:var(--w-or);color:var(--w-fond)}
  #wcx .pban{position:relative;margin:-12px -14px 0;overflow:hidden;background:linear-gradient(135deg,var(--w-or-14),var(--w-fond));height:230px}
  #wcx .pban img{width:100%;height:100%;object-fit:cover;display:block}
  #wcx .prof .phead{position:relative;margin-top:-52px;align-items:flex-start}
  #wcx .prof .phead>i{overflow:hidden;border:3px solid var(--w-fond);font-size:28px;width:100px;height:100px}
  #wcx .prof .phead>i img{width:100%;height:100%;object-fit:cover;display:block}
  #wcx .prof .phead em{display:block;font:600 var(--w-t) Inter,sans-serif;font-style:normal;color:var(--w-or)}
  #wcx .app{display:none;pointer-events:auto;position:absolute;inset:0;background:var(--w-fond);flex-direction:column}
  #wcx.open .app{display:flex}
  #wcx button{font:inherit;color:inherit;cursor:pointer}
  #wcx .hd{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 12px 8px}
  #wcx .tt{flex:1;min-width:0}
  #wcx .tt b{display:block;font:700 18px var(--w-f-titre)}
  #wcx .tt small{color:var(--w-doux);font-size:var(--w-t)}
  #wcx .ic{width:40px;height:40px;border-radius:var(--w-r-btn);border:0;background:var(--w-panneau);font-size:18px;display:grid;place-items:center;flex:none}
  #wcx .ic.on{background:var(--w-or);color:var(--w-fond)}
  #wcx .ic .sy{display:block;transform-origin:50% 50%}
  #wcx .bar{margin:0 12px 6px;padding:7px 10px;border-radius:var(--w-r-bande);background:var(--w-panneau);color:var(--w-or);font-size:var(--w-t);margin-top:6px}
  #wcx .tools{display:flex;gap:var(--w-ec-bar);padding:0 12px 8px}
  #wcx .q{flex:1;min-width:0;height:40px;border-radius:var(--w-r-btn);border:1px solid var(--w-trait);background:var(--w-panneau);color:var(--w-texte);padding:0 12px;font:15px Inter,system-ui,sans-serif}
  #wcx .views{display:flex;gap:var(--w-ec-pil);overflow-x:auto;scrollbar-width:none;padding:2px 12px 10px}
  #wcx .views::-webkit-scrollbar{display:none}
  #wcx .dock{position:absolute;left:0;right:0;bottom:0;z-index:9;padding:16px 0 calc(12px + env(safe-area-inset-bottom));pointer-events:none}
  #wcx .dock .tools{pointer-events:auto;align-items:center;margin:0 12px;padding:8px;gap:var(--w-ec-bar);border-radius:var(--w-r-bloc);background:color-mix(in srgb,var(--w-panneau) 78%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);box-shadow:var(--w-ombre)}
  #wcx .dock .tools .ic{background:var(--w-bouton)}
  #wcx .dock .q{border-color:var(--w-trait)}
  #wcx .lay{display:contents}
  #wcx .rg .dbody,#wcx .prof .dbody{gap:0}
  #wcx .rg .dbody>*,#wcx .prof .dbody>*,#wcx .secb>*{flex:none}
  #wcx .secb{display:flex;flex-direction:column;gap:var(--w-ec);padding-bottom:6px}
  #wcx .rg .dprev{height:32vh}
  #wcx .rg .dbody .sec:first-child{margin-top:4px}
  #wcx .design>.hd{position:relative;z-index:5;background:var(--w-fond)}
  #wcx .design>.dbody{position:relative;z-index:1}
  #wcx .rg .secb h4{margin:14px 0 6px;font-size:var(--w-t);letter-spacing:.08em;text-transform:uppercase;color:var(--w-doux)}
  #wcx .tord1{display:flex;align-items:center;gap:10px;flex-wrap:nowrap}
  #wcx .tord1>span{font-size:var(--w-t);color:var(--w-doux)}
  #wcx .ck{display:flex;align-items:center;gap:var(--w-ec-pil);font-size:var(--w-t);color:var(--w-texte);white-space:nowrap}
  #wcx .ck input{width:20px;height:20px;accent-color:var(--w-or);margin:0}
  #wcx .tmg{display:flex;flex-direction:column;gap:3px;margin:0;max-height:min(560px,55vh);overflow-y:auto;border-radius:var(--w-r-bloc);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #wcx .trow{flex:none;display:flex;align-items:center;gap:var(--w-ec-bar);padding:3px 4px 3px 4px;min-height:36px;border-radius:var(--w-r-btn);background:color-mix(in srgb,var(--c) 16%,var(--w-panneau));box-shadow:inset 3px 0 0 var(--c);touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #wcx .trow>i{width:28px;height:28px;border-radius:8px;background:rgba(0,0,0,.25);color:var(--c);display:grid;place-items:center;font:800 14px Inter,sans-serif;font-style:normal;flex:none}
  #wcx .trow>i.em{font-size:16px}
  #wcx .trow span{flex:1;min-width:0;min-height:28px;line-height:28px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:600}
  #wcx .trow small{color:var(--w-doux);font:600 var(--w-t) var(--w-f-num);min-width:24px;text-align:right}
  #wcx .trow .mv{flex:none;width:26px;height:28px;border:0;border-radius:7px;background:rgba(0,0,0,.22);color:var(--w-doux);font-size:14px;padding:0}
  #wcx .trow.drag{box-shadow:inset 3px 0 0 var(--c),0 6px 18px rgba(0,0,0,.5);transform:scale(1.02);position:relative;z-index:2}
  #wcx .trow.moved{animation:wcxmv .7s}
  @keyframes wcxmv{0%{filter:brightness(1.6)}100%{filter:none}}
  #wcx .tedit{display:flex;flex-direction:column;gap:var(--w-ec-bar);margin:0;padding:12px;border-radius:var(--w-r-bloc);background:var(--w-fond);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent)}
  #wcx .tedit input[type=text]{height:40px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font:15px Inter,sans-serif;padding:0 10px;flex:1;min-width:0}
  /* tête commune aux éditeurs d'étiquette et de thème : numéro, icône, couleur, nom ; flèches dessous */
  #wcx .edh{display:flex;gap:var(--w-ec)}
  #wcx .tedit .edh>:is(input[type=text],.edcol){height:var(--cible-toucher);box-sizing:border-box}
  #wcx .tedit .edh>:is(.ednum,.edemo,.edcol){flex:none;width:var(--cible-toucher);padding:0;text-align:center}
  #wcx .tedit .edh>.ednum{font:600 15px var(--w-f-num)}
  #wcx .tedit .edh>.edemo{font-size:21px}
  #wcx .tedit .edh>.edcol{position:relative;display:grid;padding:7px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);cursor:pointer}
  #wcx .edcol>i{border-radius:8px;background:var(--c)}
  #wcx .edcol>input{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;padding:0;cursor:pointer}
  #wcx .tedit .tmv{display:flex;gap:var(--w-ec)}
  #wcx .tedit .mv{flex:1;height:var(--cible-toucher);display:grid;place-items:center;border:0;padding:0;border-radius:var(--w-r-btn);background:var(--w-bouton);color:var(--w-texte)}
  #wcx .tedit .mv:disabled{opacity:.38}
  #wcx .tedit .mv svg{width:20px;height:20px}
  /* réservé : pointillés et sablier ; thèmes en carré, étiquettes en rond */
  #wcx .ft.thq.emo,#wcx .chip.tagc.thq{border-radius:9px}
  #wcx :is(.ft,.tagc).res{position:relative;overflow:visible;border:2px dashed var(--c);background:color-mix(in srgb,var(--c) 22%,var(--w-fond))!important}
  #wcx :is(.ft,.tagc).res>em{position:absolute;right:-5px;bottom:-5px;width:17px;height:17px;border-radius:var(--w-r-rond);background:var(--w-or);color:var(--w-fond);display:grid;place-items:center}
  #wcx :is(.ft,.tagc).res>em svg{width:10px;height:10px}
  #wcx .rsl{display:flex;flex-direction:column;gap:var(--w-ec);max-height:320px;overflow-y:auto}
  #wcx .rsi{display:flex;align-items:center;gap:10px;min-height:var(--cible-toucher)}
  #wcx .rsi>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--w-texte)}
  #wcx .rsi .ft.emo{flex:none;margin:0;width:34px;height:34px;color:var(--w-texte)}
  #wcx .rsvb{position:absolute;z-index:2147483646;left:12px;right:12px;top:calc(48px + env(safe-area-inset-top));max-width:480px;margin:0 auto;box-sizing:border-box;display:flex;align-items:center;gap:var(--w-ec);padding:10px 10px 10px 14px;border-radius:var(--w-r-bloc);background:var(--w-panneau);box-shadow:inset 0 0 0 1px var(--w-trait),0 6px 20px rgba(0,0,0,.45);color:var(--w-texte);font:500 13px/1.5 Inter,sans-serif;opacity:0;visibility:hidden;pointer-events:none}
  #wcx .rsvb.on{opacity:1;visibility:visible;pointer-events:auto}
  #wcx .rsvb>div{flex:1;min-width:0}
  #wcx .rsvb .mn{font-weight:700}
  #wcx .tedit select{flex:1;min-width:0;min-height:40px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font:14px Inter,sans-serif;padding:0 8px}
  #wcx h5{margin:6px 0 0;font:600 var(--w-t) Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--w-doux)}
  #wcx .btn.dz{background:var(--w-rouge-14);color:var(--w-rouge)}
  #wcx .trow.ed{box-shadow:inset 3px 0 0 var(--c),0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent)}
  #wcx .trow span[data-a],#wcx .trow i[data-a]{cursor:pointer}
  #wcx .tmg.thl{max-height:none;display:grid;grid-template-columns:1fr 1fr;gap:var(--w-ec-pil)}
  #wcx .thl .trow.ed{box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent)}
  #wcx .thl .trow small{margin-right:4px}
  #wcx .tpl{flex:0 1 auto;line-height:normal;max-width:100%;min-width:0;margin-right:auto;display:flex;align-items:center;gap:var(--w-ec-pil);height:34px;padding:0 12px;border-radius:var(--w-r-pil);border:1.5px solid var(--c);background:color-mix(in srgb,var(--c) 14%,var(--w-fond));cursor:pointer}
  #wcx .tpl>i{font-style:normal;font-size:15px}
  #wcx .tpl>span{flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:600;line-height:normal;min-height:0}
  #wcx .tpl>small{flex:none;min-width:0;margin-left:2px;color:color-mix(in srgb,var(--c) 55%,var(--w-texte))}
  #wcx .pkp>*{pointer-events:auto;position:fixed;z-index:2147483645}
  #wcx .pkp.first>*{animation:wcxin .25s ease}
  #wcx.open .pkp{display:none}
  #wcx .pkp>*{transition:opacity .15s}
  #wcx .pkp.fi .pkcol{width:58px} /* fiche : la colonne ne déborde pas sur la carte, son étoile reste touchable */
  #wcx .pkp.fi .pkcol .ft{max-width:50px}
  /* panneau accroché à la page : positions prises dans la page, pas sur l'écran */
  #wcx.wcx-pk .pkp>*,#wcx.wcx-pk .pkp .pke{position:absolute;z-index:4}
  #wcx.wcx-pk .pkp>.pkc,#wcx.wcx-pk .pkp .pke.sel{z-index:5}
  #wcx.wcx-pk .pkp *{pointer-events:auto}
  #wcx.wcx-pk .pkp .pkbg,#wcx.wcx-pk .pkp .pkbg *,#wcx.wcx-pk .pkp .ebi,#wcx.wcx-pk .pkp .ebi *,#wcx.wcx-pk .pkp .pk0,#wcx.wcx-pk .pkp [inert] *{pointer-events:none}
  html:is([data-wcs-fi],[data-wcs-ec]) [data-wcs-f=carte]{position:relative}
  #wcx .pkp.cache>*{opacity:0;visibility:hidden;pointer-events:none}
  @keyframes wcxin{from{opacity:0;transform:translateY(-8px)}}
  /* colonnes et boutons : haut, bas et côtés posés par pkGeom() d'après la page du site ; data-w = côté à l'écran */
  #wcx .pkbg{width:48px;border-radius:24px;background:color-mix(in srgb,var(--w-fond) 72%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);pointer-events:none}
  #wcx .pkbg.ed{border:1.5px dashed var(--w-doux)}
  #wcx .pkbg.off{background:none;-webkit-backdrop-filter:none;backdrop-filter:none;border:1.5px dashed var(--w-trait)}
  #wcx .pkbg[data-w=r],#wcx .pkcol[data-w=r]{right:5px}
  #wcx .pkbg[data-w=l],#wcx .pkcol[data-w=l]{left:5px}
  #wcx .pkcol{width:76px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;display:flex;flex-direction:column;align-items:flex-end;gap:5px;-webkit-mask-image:linear-gradient(transparent,#000 11px,#000 calc(100% - 11px),transparent);mask-image:linear-gradient(transparent,#000 11px,#000 calc(100% - 11px),transparent);padding:12px 0}
  #wcx .pkc[data-w=r]{right:14px}
  #wcx .pkc[data-w=l]{left:14px}
  #wcx .pkcol::-webkit-scrollbar{display:none}
  #wcx .pkcol .ft{box-sizing:border-box;width:auto;min-width:40px;max-width:70px;margin-right:4px;font-size:var(--w-t);letter-spacing:-.01em;line-height:1;padding:0 6px;height:20px;margin-block:calc((var(--pki,34px) - 20px) / 2);flex:none}
  #wcx .pkcol .ft:not(.on){background:color-mix(in srgb,var(--w-fond) 78%,transparent)}
  #wcx .pkcol .ft.emo{position:relative;overflow:visible;width:var(--pki,34px);min-width:0;height:var(--pki,34px);max-width:none;font-size:16px;padding:0;margin:0 7px 0 0}
  #wcx .pkcol .ft.emo::after{content:"";position:absolute;inset:-4px -8px}
  #wcx .pkb{flex:none;width:var(--cible-toucher);height:var(--cible-toucher);padding:0;border:0;border-radius:var(--w-r-rond);background:color-mix(in srgb,var(--w-panneau) 94%,transparent);color:var(--w-texte);display:inline-flex;align-items:center;justify-content:center;gap:var(--w-ec-pil);font:700 16px/1 Inter,sans-serif;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.45)}
  #wcx .pkb svg{width:19px;height:19px}
  #wcx .pkb.wait{opacity:.5}
  #wcx .pkb.pw{width:auto;min-width:var(--cible-toucher);padding:0 13px;border-radius:var(--w-r-pil);color:var(--w-or)}
  #wcx .pkb.pw small{font:700 var(--w-t) var(--w-f-num);color:var(--w-texte)}
  #wcx .pktg{border:1.5px solid transparent;background:linear-gradient(var(--w-panneau),var(--w-panneau)) padding-box,linear-gradient(135deg,var(--w-rouge),var(--w-or),var(--w-vert),#6FB7FF,#C49BFF) border-box}
  /* étiquette auto : son emoji et ✓ = sera posée ; barrée de rouge = exclue */
  #wcx .pka{box-shadow:inset 0 0 0 2px var(--c),0 6px 18px rgba(0,0,0,.45)}
  #wcx .pka>span{font-size:19px;line-height:1}
  #wcx .pka>i,#wcx .pka>small{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 3px;border-radius:var(--w-r-pil);display:grid;place-items:center;background:var(--w-vert);color:var(--w-fond);font:800 var(--w-t)/1 Inter,sans-serif}
  #wcx .pka>small{top:auto;bottom:-3px;background:var(--w-bouton);color:var(--w-texte)}
  #wcx .pka.ex{box-shadow:inset 0 0 0 2px var(--w-rouge),0 6px 18px rgba(0,0,0,.45)}
  #wcx .pka.ex>span,#wcx .pka.ex>svg{opacity:.45}
  #wcx .pka.ex::after{content:"";position:absolute;left:5px;right:5px;top:50%;height:2.5px;margin-top:-1px;border-radius:2px;background:var(--w-rouge);transform:rotate(-45deg)}
  #wcx .pkv{background:color-mix(in srgb,var(--w-fond) 72%,transparent);border:1.5px dashed var(--w-doux);box-shadow:none;color:var(--w-doux)}
  #wcx .pkv:disabled{opacity:.35}
  #wcx .pk0{background:none;opacity:.6;pointer-events:none}
  #wcx .pke>.ebi{display:flex}
  #wcx .pke .pkb{position:relative}
  #wcx .pkp .pke{position:fixed}
  #wcx .pke.eb.sel::after{border-radius:25px}
  #wcx .pke.sel{z-index:2147483646}
  /* pastilles du bouton choisi : toutes du côté de la carte, en éventail, pour rester à l'écran */
  #wcx .pkp .pke.eb.sel>.pst{left:auto;right:auto;top:auto;bottom:auto;margin:0}
  #wcx .pkp .pke.eb.sel>.pst.pl{top:8px;right:calc(100% + 5px)}
  #wcx .pkp .pke.eb.sel>.pst.pr{top:8px;left:calc(100% + 5px)}
  #wcx .pkp .pke.eb.sel>.pst.pl~.pst{right:calc(100% + 38px);top:8px}
  #wcx .pkp .pke.eb.sel>.pst.pr~.pst{left:calc(100% + 38px);top:8px}
  #wcx .pkp .pke.eb.sel>.pst.pl~.px{right:calc(100% + 71px)}
  #wcx .pkp .pke.eb.sel>.pst.pr~.px{left:calc(100% + 71px)}
  #wcx .pkp>.pks{inset:0;z-index:2147483647}
  #wcx .pkcol[data-w=l]{align-items:flex-start}
  #wcx .pkcol[data-w=l] .ft{margin-right:0;margin-left:4px}
  #wcx .pkcol[data-w=l] .ft.emo{margin-left:7px}
  @keyframes wcxdrop{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  #wcx .wan{animation:wcxdrop .22s ease-out;transform-origin:top}
  #wcx .lkb{margin:0 0 8px;padding:8px 12px;border-radius:var(--w-r-bande);background:var(--w-or-14);color:var(--w-or);font:600 var(--w-t)/1.4 Inter,sans-serif}
  #wcx .im.ta{background:repeating-radial-gradient(circle at 72% 38%,color-mix(in srgb,var(--tc) 22%,transparent) 0 .08em,transparent .08em .65em),var(--stat);color:color-mix(in srgb,var(--tc) 80%,var(--ink))}
  #wcx .im.ta svg{width:42%;height:42%;filter:drop-shadow(0 .05em .08em rgba(0,0,0,.08))}
  #wcx .tnew{display:flex;gap:var(--w-ec);margin-top:0}
  #wcx .tnew input,#wcx .tnew select{flex:1;min-width:0;height:var(--cible-toucher);border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font:15px Inter,sans-serif;padding:0 12px}
  #wcx .cd.bl .im img{filter:blur(18px) saturate(.6);transform:scale(1.15)}
  #wcx .cd.bl .im{position:relative;overflow:hidden}
  #wcx .cd.bl .im::before{filter:blur(24px) saturate(.6)} /* fond agrandi de la même image */
  #wcx.lefty .fmain,#wcx.lefty .facts,#wcx.lefty .dock .tools{flex-direction:row-reverse}
  #wcx .ic.pfb{font:800 15px Inter,sans-serif;color:var(--w-or)}
  #wcx .phead{display:flex;align-items:center;gap:14px;margin:6px 0 16px}
  #wcx .phead>i{width:56px;height:56px;border-radius:var(--w-r-rond);background:var(--w-bouton);display:grid;place-items:center;font:800 22px Inter,sans-serif;font-style:normal;color:var(--w-or)}
  #wcx .phead b{display:block;font:800 26px Inter,sans-serif}
  #wcx .phead small{color:var(--w-doux);font-size:var(--w-t)}
  #wcx .pstats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}
  #wcx .pb{background:var(--w-panneau)}
  #wcx .pb b{color:var(--w-or);font:700 30px var(--w-f-num);position:relative}
  #wcx .pb span{font-size:var(--w-t);color:var(--w-doux);position:relative}
  #wcx .pb small{font-size:var(--w-t);color:var(--w-doux);position:relative}
  #wcx .pb i{position:absolute;right:-10px;bottom:-14px;opacity:.13;line-height:0}
  #wcx .pb i svg{width:84px;height:84px}
  #wcx .acc{display:grid;grid-template-columns:1fr 1fr;gap:var(--w-ec-pil)}
  #wcx .acc>div{background:var(--w-panneau);border-radius:var(--w-r-bande);padding:7px 10px;display:flex;flex-direction:column;gap:2px;min-width:0}
  #wcx .acc small{font-size:var(--w-t);color:var(--w-doux)}
  #wcx .acc b{font:700 var(--w-t) var(--w-f-num);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wcx .acc .ok b{color:var(--w-vert)}
  #wcx .acc .bad{box-shadow:inset 0 0 0 1px var(--w-rouge-35)}
  #wcx .acc .bad b{color:var(--w-rouge)}
  #wcx .tord{display:flex;flex-direction:column;gap:4px;margin-top:8px}
  #wcx .tord>div{display:flex;align-items:center;gap:var(--w-ec-bar);padding:4px 4px 4px 10px;border-radius:var(--w-r-bande);background:var(--w-panneau)}
  #wcx .tord i{width:10px;height:10px;border-radius:var(--w-r-rond);background:var(--c);flex:none}
  #wcx .tord span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--w-t)}
  #wcx .tord small{color:var(--w-doux);font-size:var(--w-t)}
  #wcx .tord .ic{width:34px;height:34px;background:var(--w-bouton)}
  #wcx .netl{margin-top:8px;display:flex;flex-direction:column;gap:3px;font:var(--w-t) Menlo,ui-monospace,monospace;color:var(--w-doux)}
  #wcx .netl div{display:flex;gap:var(--w-ec-pil);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wcx .netl small{margin-left:auto;color:var(--w-doux)}
  #wcx .body,#wcx .sbody,#wcx .dbody,#wcx .ftags,#wcx .strip,#wcx .views{overscroll-behavior:contain}
  #wcx .selban{position:absolute;z-index:10;left:var(--w-mg);right:var(--w-mg);bottom:calc(78px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:var(--w-r-bloc);background:color-mix(in srgb,var(--w-or-14) 86%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--w-or) 35%,transparent);color:var(--w-texte);font-size:var(--w-t);line-height:1.35}
  #wcx .selban button{flex:none;max-width:52%;border:0;background:var(--w-or);color:var(--w-fond);border-radius:var(--w-r-btn);padding:8px 10px;font:700 var(--w-t) Inter,sans-serif;text-align:center}
  #wcx .fiche,#wcx .scrim,#wcx .sheet{z-index:10}
  #wcx .vchip i{font-style:normal;margin-right:5px}
  #wcx .vchip.ico{padding:5px 10px;font-size:16px;line-height:1.2}
  #wcx .vchip.ico i{margin:0}
  #wcx .chip.wi,#wcx .btn.wi{display:inline-flex;align-items:center;gap:var(--w-ec-pil)}
  #wcx .chip.wi svg,#wcx .chip.add svg{opacity:.85;flex:none}
  #wcx .chip.add{display:inline-flex;align-items:center;gap:5px;color:var(--w-or)}
  #wcx .sheet h4 i{display:inline-flex;vertical-align:-2px;margin-right:6px;color:var(--w-or)}
  #wcx .dens{display:flex;gap:4px}
  #wcx .dens button{border:0;background:none;color:var(--w-doux);padding:6px 8px;border-radius:var(--w-r-btn);line-height:0}
  #wcx .dens button.on{color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  #wcx .chip.rc{border-color:var(--rc);border-width:1.5px}
  #wcx .row.rl{flex-wrap:nowrap;gap:5px}
  #wcx .row.rl .chip{flex:1;min-width:0;padding-left:0;padding-right:0;justify-content:center;text-align:center}
  #wcx .tiers{display:flex;gap:10px}
  #wcx .tiers>div{flex:1;min-width:0;display:flex;align-items:center;gap:3px}
  #wcx .tiers>div>i{flex:none;display:inline-flex;color:var(--w-doux);margin-right:2px}
  #wcx .tiers .chip{position:relative;flex:1;min-width:0;height:auto;min-height:0;aspect-ratio:1;padding:0;font-size:var(--w-t);line-height:1;display:grid;place-items:center;border-radius:var(--w-r-rond)}
  #wcx .tiers .chip::after{content:"";position:absolute;inset:-10px -1.5px}
  #wcx .chip.rc.on{background:var(--rg) border-box;background-origin:border-box;color:var(--rt);border-color:transparent}
  #wcx .sg{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  #wcx .colb{display:flex;flex-direction:column;align-items:stretch;gap:var(--w-ec-pil)}
  #wcx .colb .chip{justify-content:flex-start;width:100%;overflow:hidden;text-overflow:ellipsis}
  #wcx .sec{display:flex;align-items:center;justify-content:space-between;width:100%;margin-top:16px;padding:12px 2px 8px;border:0;border-top:1px solid var(--w-trait);background:none;color:var(--w-texte);font:700 15px Inter,sans-serif;text-align:left}
  #wcx .sec>svg{width:18px;height:18px;transition:transform .2s;color:var(--w-doux);transform:rotate(-90deg)}
  #wcx .sec.op>svg{transform:none;color:var(--w-or)}
  #wcx .secb>h4:first-child{margin-top:2px}
  #wcx .agrid{display:grid;grid-template-columns:1fr 1fr;gap:var(--w-ec-pil);margin-top:4px}
  #wcx .agrid button{display:flex;flex-direction:column;align-items:flex-start;gap:var(--w-ec-bar);border:0;background:var(--w-panneau);border-radius:var(--w-r-btn);padding:12px;font-weight:600;font-size:var(--w-t);text-align:left;line-height:1.2}
  #wcx .agrid b{color:var(--w-or);line-height:0}
  #wcx .agrid b svg{width:24px;height:24px}
  #wcx .agrid .dz{color:var(--w-rouge)}
  #wcx .agrid .dz b{color:var(--w-rouge)}
  #wcx .agrid button:disabled{opacity:.35}
  #wcx .agrid .wide{grid-column:1/-1;flex-direction:row;align-items:center;gap:10px}
  #wcx .sheet.float{left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));border-radius:var(--w-r-bloc);padding-bottom:14px;background:color-mix(in srgb,var(--w-fond) 82%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);box-shadow:0 10px 30px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.06)}
  #wcx .row.emo .chip.em{font-size:17px;padding:4px 8px;line-height:1.2}
  #wcx .bdg{display:inline-flex;align-items:center;gap:.18em;padding:.12em .45em .12em .28em;border-radius:var(--w-r-pil);background:var(--bg);color:var(--fg);font:800 .9em/1 Inter,sans-serif;font-style:normal;letter-spacing:.02em;flex:none}
  #wcx .bdg svg{width:1.15em;height:1.15em;display:block}
  #wcx .bdg b{font:inherit}
  #wcx .cd.mini .bdg{padding:.12em;font-size:.8em}
  #wcx .bdg.io b{display:none}
  #wcx .bdg.io{padding:.18em}
  #wcx .bdist{display:flex;flex-direction:column;gap:var(--w-ec-pil)}
  #wcx .bdist>div{display:grid;grid-template-columns:58px 104px 1fr;align-items:center;gap:10px;font-size:var(--w-t);color:var(--w-doux)}
  #wcx .bdist .bdg{font-size:var(--w-t);justify-self:start}
  #wcx .bdist input{height:34px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font:13px Menlo,ui-monospace,monospace;padding:0 8px;width:100%}
  #wcx .bdist input:disabled{opacity:.4}
  /* vignettes : pas d'animation ni de flou (défilement fluide sur iPhone) */
  #wcx .cd.mini,#wcx .cd.mini .sh,#wcx .cd.mini::after,#wcx .cd.mini::before{animation:none}
  #wcx .chip{flex:none;border:1px solid var(--w-trait);background:var(--w-panneau);border-radius:var(--w-r-pil);padding:7px 12px;font-size:var(--w-t);font-weight:600;white-space:nowrap}
  #wcx .chip.on{color:var(--w-or);border-color:var(--w-or)}
  #wcx .chip.add{border-style:dashed}
  #wcx .chip.tagc{border-color:var(--c);font-size:var(--w-t);padding:4px 9px;font-weight:600}
  #wcx .chip.tagc small{opacity:.6}
  #wcx .chip.tagc.on{background:var(--c);color:var(--ct,var(--w-fond))}
  #wcx .body{flex:1;min-height:0;overflow-y:auto;padding:12px 12px calc(80px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}
  #wcx .gh{display:flex;align-items:center;gap:var(--w-ec-pil);width:100%;border:0;background:none;padding:12px 2px 8px;font:600 var(--w-t) Inter,sans-serif;color:var(--w-doux);text-transform:uppercase;letter-spacing:.05em;text-align:left}
  #wcx .gh small{color:var(--w-doux)}
  #wcx .gh span{display:inline-block;transition:transform .15s}
  #wcx .gh.f span{transform:rotate(-90deg)}
  #wcx .tile.sel::after{content:"✓";position:absolute;top:3px;right:3px;width:32px;height:32px;clip-path:var(--w-los);background:var(--w-or);color:var(--w-fond);font-weight:800;display:grid;place-items:center}
  #wcx .tile{border:0;background:none;padding:0;display:block;container-type:inline-size;content-visibility:auto;contain-intrinsic-size:auto 200px;text-align:left;position:relative}
  #wcx .grid{display:grid;gap:10px}
  #wcx .grid.c1{grid-template-columns:minmax(0,1fr)}
  #wcx .grid.c2{grid-template-columns:repeat(2,minmax(0,1fr))}
  #wcx .grid.c3{grid-template-columns:repeat(3,minmax(0,1fr))}
  #wcx .grid.c4{grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
  #wcx .grid.c1 .tile{max-width:340px;margin:0 auto;width:100%}
  #wcx .empty{text-align:center;padding:40px 20px;color:var(--w-doux)}
  #wcx .sm{font-size:var(--w-t);color:var(--w-doux)}
  #wcx .btn{border:0;border-radius:var(--w-r-btn);background:var(--w-or);color:var(--w-fond);font-weight:700;padding:11px 16px}
  #wcx .btn.ghost{background:var(--w-bouton);color:var(--w-texte)}
  /* carte */
  #wcx .cd{--s:calc(100cqw / 15);font-size:var(--s);position:relative;aspect-ratio:5/7;border-radius:.9em;padding:.42em;background:var(--frame);box-shadow:0 .5em 1.2em rgba(0,0,0,.4);overflow:hidden;--paper:#FBFAF7;--ink:#1B1A17;--soft:#6E6A63;--stat:rgba(27,26,23,.07);--shine:none;--blend:overlay;--so:1;--iw:calc(15em - 2 * .42em - 1.2em);--pd:.6em}
  #wcx .pp{position:absolute;inset:.42em;border-radius:.55em;background:var(--paper);color:var(--ink);display:flex;flex-direction:column;gap:.35em;padding:.6em;overflow:hidden}
  #wcx .top{display:flex;align-items:center;gap:.4em;font-size:.62em;font-weight:700}
  #wcx .rb{padding:.15em .55em;border-radius:var(--w-r-pil);background:var(--ink);color:var(--paper);letter-spacing:.05em}
  #wcx .st{color:#C9921E;font-size:1.3em;line-height:1}
  #wcx .nb{margin-left:auto;color:var(--soft)}
  #wcx .im{flex:none;aspect-ratio:4/3;border-radius:.4em;background:var(--stat);display:grid;place-items:center;font:700 3em Georgia,serif;color:var(--line,#CFC9BD);overflow:hidden;position:relative}
  #wcx .im img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  #wcx .nm{flex:none;font:700 1.15em/1.08 'Space Grotesk',Inter,sans-serif;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #wcx .ca{font-size:.62em;color:var(--soft);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #wcx .im.th{background:linear-gradient(145deg,color-mix(in srgb,var(--th) 22%,transparent),color-mix(in srgb,var(--th) 50%,transparent))}
  #wcx .im.th span{font-size:.75em;line-height:1;filter:saturate(.9)}
  #wcx .tg{display:flex;flex-wrap:nowrap;overflow:hidden;gap:.25em;font-size:.5em;margin-top:auto}
  #wcx .tg i.more{background:none;border:0;padding:.15em .2em;flex:none;font-weight:700;color:var(--soft)}
  #wcx .tg+.sb{margin-top:0}
  #wcx .tg i{flex:0 1 auto;min-width:0}
  #wcx .tg i,#wcx .ftags i{font-style:normal;font-weight:600;padding:.15em .6em;border-radius:var(--w-r-pil);background:color-mix(in srgb,var(--c) 30%,transparent);border:1px solid color-mix(in srgb,var(--c) 60%,transparent);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
  #wcx .sb{margin-top:auto;display:flex;justify-content:space-between;gap:.3em}
  #wcx .sb b{flex:1;font:700 1em var(--w-f-num);background:var(--stat);border-radius:.35em;padding:.25em .4em;display:flex;align-items:center;justify-content:space-between;gap:.2em;min-width:0}
  #wcx .sb b span{overflow:hidden;text-overflow:clip;white-space:nowrap}
  #wcx .sb u{text-decoration:none;line-height:0;opacity:.75;flex:none;display:block}
  #wcx .sb u svg{width:1.05em;height:1.05em;display:block}
  #wcx .pr{margin-left:auto;font:700 .97em/1 Inter,sans-serif;background:var(--w-fond);color:var(--w-or);padding:.34em .6em .3em;border-radius:var(--w-r-pil);align-items:center;justify-content:center;white-space:nowrap}
  #wcx .cd.i-auto .im{min-height:0}
  #wcx .cd .ca{flex:none}
  #wcx .cd .nm{flex:none}
  #wcx .cd.i-half .top{position:absolute;top:.6em;left:.6em;right:.6em;z-index:2}
  #wcx .cd.i-half .im{height:auto;flex:1 1 0;aspect-ratio:auto;min-height:0;border-radius:0;margin:calc(var(--pd) / -3) calc(var(--pd) / -3) .05em}
  #wcx .cd.i-full .im{inset:0;flex:none;border-radius:0;position:absolute;z-index:0}
  #wcx .cd.i-full .im::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.25),transparent 25%,transparent 50%,rgba(0,0,0,.72))}
  #wcx .cd.i-full .top,#wcx .cd.i-full .nm,#wcx .cd.i-full .ca,#wcx .cd.i-full .tg{position:relative;z-index:1}
  #wcx .cd.i-full .ca{color:#ffffffcc}
  #wcx .cd.i-full .sb{margin-top:0}
  #wcx .cd.mini .sb b span{font-size:.9em}
  #wcx .sb b span.w5{letter-spacing:-.04em}
  #wcx .cd.mini .sb b span.w5{font-size:.84em}
  #wcx .cd.mini .sb b{padding-left:.3em;padding-right:.3em;padding:.2em .3em}
  #wcx .cd.i-full .sb b{background:rgba(255,255,255,.88);color:#1B1A17}
  #wcx .tg.td,#wcx .tg.ti{gap:.3em;align-items:center}
  #wcx .tg i.dt{flex:none;width:.95em;height:.95em;padding:0;border-radius:var(--w-r-rond);background:var(--c);border:0}
  #wcx .tg i.ei{flex:none;padding:0;background:none;border:0;font-size:1.35em;line-height:1}
  #wcx .tg.ta2{flex-wrap:wrap}
  #wcx .cd.mini .pp{padding:.55em;gap:.3em;--pd:.55em;--g:.3em}
  #wcx .cd.mini .top{font-size:.9em}
  #wcx .svn{display:flex;align-items:center;gap:4px;white-space:nowrap;overflow:hidden}
  #wcx .svn i{display:inline-flex;width:15px;height:15px}
  #wcx .svn i svg{width:15px;height:15px}
  #wcx .dcopy{width:100%;margin:2px 0 10px;background:var(--w-bouton);color:var(--w-texte)}
  #wcx .brow .bl{flex:none;width:72px;font:600 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .brow{align-items:center;flex-wrap:nowrap;gap:5px}
  #wcx .brow .chip{padding:6px 9px;font-size:var(--w-t);white-space:nowrap;flex:none}
  #wcx .brow .eo{display:flex}
  #wcx .brow .ck{margin-left:auto;flex:none;display:flex;align-items:center;gap:5px;background:none;border:0;color:var(--w-doux);font:600 var(--w-t) Inter,sans-serif;padding:4px 0}
  #wcx .brow .ck i{width:15px;height:15px;border-radius:4px;box-shadow:inset 0 0 0 1.5px var(--w-doux)}
  #wcx .brow .ck.on i{background:var(--w-or);box-shadow:none;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M5 12l5 5 9-10%27 fill=%27none%27 stroke=%27%23111316%27 stroke-width=%273%27/%3E%3C/svg%3E");background-size:13px;background-position:center;background-repeat:no-repeat}
  #wcx .sh{position:absolute;inset:.42em;pointer-events:none;border-radius:.55em;background:var(--shine);mix-blend-mode:var(--blend);opacity:var(--so)}
  @keyframes wcxfade{from{opacity:0}}
  @keyframes wcxfm{from{background-position:0 0,0 0}to{background-position:0 0,100% 0}} /* cadre à méandres : le dessin reste, la lumière passe dessous */
  @keyframes wcxfr{from{background-position:0 0}to{background-position:100% 0}}
  @keyframes wcxholo{from{background-position:0 0}to{background-position:100% 100%}}
  @keyframes wcxsw{0%{background-position:100% 0}100%{background-position:-100% 0}}
  @keyframes wcxtw{from{opacity:.35}to{opacity:1}}
  /* pagination, sélection, actions */
  #wcx .pager{display:flex;align-items:center;justify-content:center;gap:14px;padding:16px 0 70px;color:var(--w-doux);font-weight:600}
  #wcx .pager .ic:disabled{opacity:.3}
  #wcx .dock .btn{white-space:nowrap}
  #wcx .btn.danger{background:var(--w-rouge);color:var(--w-fond)}
  #wcx .btn:disabled{opacity:.4}
  #wcx .big{font-size:16px;margin:6px 0 10px}
  #wcx .warn{color:var(--w-or);font-weight:600;font-size:var(--w-t)}
  /* design des cartes */
  #wcx .design{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--w-fond)}
  #wcx .dprev{flex:none;display:flex;gap:10px;justify-content:center;padding:4px 12px 10px;height:36vh;min-height:220px}
  #wcx .dcard{height:100%;aspect-ratio:5/7;container-type:inline-size}
  #wcx .dcard.small{height:52%;align-self:center}
  #wcx .tabs{flex:none;display:flex;gap:2px;border-bottom:1px solid var(--w-trait);overflow-x:auto;scrollbar-width:none;padding:0 8px}
  #wcx .tabs::-webkit-scrollbar{display:none}
  #wcx .tabs button{flex:1;border:0;background:none;color:var(--w-doux);font-weight:600;font-size:var(--w-t);padding:10px 8px;border-bottom:2px solid transparent;white-space:nowrap}
  #wcx .tabs button[aria-pressed=true]{color:var(--w-or);background:var(--w-bouton);border-radius:var(--w-r-btn) var(--w-r-btn) 0 0}
  #wcx .ced .ctabs{padding:0;margin-bottom:8px}
  #wcx .ced .ctabs button{padding:10px 4px}
  #wcx .ced .ctabs button.dv{color:var(--w-doux);background:color-mix(in srgb,var(--w-texte) 3%,transparent)}
  #wcx .ced .ctabs button.dv[aria-pressed=true]{color:var(--w-doux);background:color-mix(in srgb,var(--w-texte) 6%,transparent)}
  #wcx .ced .ctab{display:flex;flex-direction:column;gap:var(--w-ec-pil)}
  #wcx .dbody{flex:1;min-height:0;overflow-y:auto;padding:12px 14px calc(20px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:16px}
  #wcx .grp{display:flex;flex-direction:column;gap:var(--w-ec-bar)}
  #wcx .grp>span{font-size:var(--w-t);font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--w-doux)}
  #wcx .rng{display:grid;grid-template-columns:120px 1fr 48px;align-items:center;gap:var(--w-ec-bar);font-size:var(--w-t);color:var(--w-texte)}
  #wcx .rng input{width:100%;accent-color:var(--w-or)}
  #wcx .rng b{font:600 var(--w-t) Menlo,ui-monospace,monospace;text-align:right}
  #wcx .cols{display:flex;flex-direction:column;gap:12px}
  #wcx .col{display:flex;align-items:center;flex-wrap:wrap;gap:var(--w-ec-bar);font-size:var(--w-t);color:var(--w-texte);width:100%}
  #wcx .col input[type=color]{width:40px;height:40px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);padding:2px;background:var(--w-panneau)}
  #wcx .col span{min-width:56px}
  #wcx .col .hex{width:92px;height:36px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font:13px Menlo,ui-monospace,monospace;padding:0 8px;text-transform:uppercase}
  #wcx .qk{display:flex;gap:4px;flex-wrap:wrap;width:100%;padding-left:48px}
  #wcx .qk button{width:20px;height:20px;border-radius:var(--w-r-rond);border:1px solid var(--w-trait);padding:0}
  #wcx .row2{display:grid;grid-template-columns:1fr 1fr;gap:var(--w-ec-bar)}
  #wcx .tri{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--w-ec-bar)}
  #wcx .tri label{display:flex;flex-direction:column;gap:4px;font-size:var(--w-t);color:var(--w-doux)}
  #wcx .dsel{width:100%;background:var(--w-panneau);color:var(--w-texte);border:1px solid var(--w-trait);border-radius:var(--w-r-btn);padding:9px 8px;font:500 13px Inter,sans-serif}
  #wcx textarea.css{width:100%;min-height:140px;background:var(--w-fond);color:var(--w-texte);border:1px solid var(--w-trait);border-radius:var(--w-r-btn);padding:10px;font:12px/1.45 Menlo,ui-monospace,monospace}
  /* panneau affichage */
  #wcx .scrim{position:absolute;inset:0;background:rgba(0,0,0,.5)}
  #wcx .sheet{position:absolute;left:0;right:0;bottom:var(--kb,0px);max-height:82%;overflow-y:auto;background:var(--w-fond);border-radius:var(--w-r-bloc) var(--w-r-bloc) 0 0;padding:8px 14px calc(16px + env(safe-area-inset-bottom))}
  #wcx .sheet.vs{display:flex;flex-direction:column;overflow:hidden;padding:0;max-height:88%}
  #wcx .shead{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px 8px;border-bottom:1px solid var(--w-trait)}
  #wcx .shead b{display:block;font-size:15px}
  #wcx .shead small{color:var(--w-doux);font-size:var(--w-t)}
  #wcx .sbody{flex:1;min-height:0;overflow-y:auto;padding:0 14px 12px;-webkit-overflow-scrolling:touch}
  #wcx .sfoot{flex-wrap:wrap;flex:none;display:flex;align-items:center;justify-content:flex-end;gap:var(--w-ec-bar);padding:10px 14px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--w-trait);background:var(--w-fond)}
  #wcx .btn:has(>svg:only-child):not(.vrev){min-width:var(--cible-toucher);min-height:var(--cible-toucher);display:inline-grid;place-items:center}
  #wcx .btn.danger>svg{width:20px;height:20px;margin-right:6px;vertical-align:-4px}
  #wcx .btn.vrev{flex:none;display:flex;align-items:center;justify-content:center;min-width:36px;gap:5px;height:32px;padding:0 10px;align-self:center;font-size:var(--w-t);white-space:nowrap}
  #wcx .vchip.mod{position:relative;overflow:visible}
  #wcx .vchip.mod::after{content:"";position:absolute;right:1px;top:-1px;width:9px;height:9px;border-radius:var(--w-r-rond);background:var(--w-or);box-shadow:0 0 0 2px var(--w-fond)}
  #wcx .pager.gp{margin:4px 0 14px}
  #wcx .pager.gp span{font-size:var(--w-t)}
  #wcx .tile .kp{display:block;margin:4px 4% 0;font:700 var(--w-t)/16px Inter,sans-serif;font-style:normal;text-align:center;border-radius:var(--w-r-pil);background:var(--w-rouge-14);color:var(--w-rouge);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wcx .tile .wsh{position:absolute;left:7%;top:13%;max-width:86%;display:flex;align-items:center;gap:3px;padding:1px 6px 1px 4px;border-radius:var(--w-r-pil);background:color-mix(in srgb,var(--w-fond) 88%,transparent);box-shadow:inset 0 0 0 1px var(--w-or);color:var(--w-or);font:600 clamp(9px,6cqw,12px)/1.5 Inter,sans-serif;pointer-events:none} /* souhaitée par un ami */
  #wcx .tile .wsh>svg{flex:none;width:1em;height:1em}
  #wcx .tile .wsh>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #wcx .tile .kp.k{background:var(--w-vert-14);color:var(--w-vert)}
  #wcx .fmore .lnk{margin-top:2px;border:0;background:none;padding:0;color:var(--w-or);font:600 var(--w-t) Inter,sans-serif;display:inline;margin:0 0 0 10px;font-size:var(--w-t);vertical-align:2px}
  #wcx .sfoot .sp{flex:1}
  #wcx .sfoot .btn{padding:10px 12px}
  /* retour au toucher */
  #wcx button,#wcx .ib{transition:transform .08s ease,filter .08s ease,box-shadow .2s}
  #wcx button:active:not(:disabled),#wcx a.ib:active{transform:scale(.93);filter:brightness(1.25)}
  #wcx .tile:active .cd{transform:scale(.97)}
  #wcx .sec:active:not(:disabled),#wcx .gh:active:not(:disabled),#wcx .finfo:active:not(:disabled){transform:none;filter:none}
  #wcx .wait{pointer-events:none;position:relative;color:transparent!important}
  #wcx .wait::after,#wcx .los{width:20px;height:20px;background:var(--w-or);clip-path:var(--w-logo);animation:wcxlos 1.3s cubic-bezier(.6,0,.4,1) infinite}
  #wcx .wait::after{content:"";position:absolute;left:50%;top:50%;margin:-10px 0 0 -10px}
  #wcx .btn.wait:not(.ghost):not(.dz)::after{background:var(--w-fond)} /* bouton doré : losange foncé */
  #wcx .los{display:block;flex:none}
  @keyframes wcxlos{to{transform:rotate(180deg)}}
  #wcx .ib.pulse{box-shadow:0 0 0 0 color-mix(in srgb,var(--w-or) 70%,transparent);animation:wcxpulse 1.4s ease-out infinite;color:var(--w-or)}
  @keyframes wcxpulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--w-or) 60%,transparent)}100%{box-shadow:0 0 0 12px color-mix(in srgb,var(--w-or) 0%,transparent)}}
  /* file de prix */
  #wcx .qbar{flex:none;display:flex;align-items:center;gap:var(--w-ec-bar);margin:0 0 8px;padding:8px 10px;border-radius:var(--w-r-bande);background:var(--w-or-14);color:var(--w-or);font-size:var(--w-t)}
  #wcx .qbar b{font-size:var(--w-t)}
  #wcx .qbar span{flex:1;color:var(--w-texte)}
  #wcx .qbar .chip{padding:5px 10px;font-size:var(--w-t)}
  #wcx .chip.qchip{color:var(--w-or);border-color:color-mix(in srgb,var(--w-or) 47%,transparent)}
  /* style de la carte dans la fiche */
  #wcx .fstyle{flex:none;display:flex;align-items:center;gap:var(--w-ec-bar);padding-top:10px}
  #wcx .fsel{flex:none;max-width:96px;height:34px;padding:0 6px;border-radius:var(--w-r-pil);border:1px solid var(--w-trait);background:var(--w-panneau);color:var(--w-texte);font:600 var(--w-t) Inter,sans-serif}
  #wcx .fic{position:relative;flex:none;width:38px;height:34px;border-radius:var(--w-r-pil);border:1px solid var(--w-trait);background:var(--w-panneau);color:var(--w-texte);display:flex;align-items:center;justify-content:center;gap:1px}
  #wcx .fic .fsel{position:absolute;inset:0;width:100%;height:100%;max-width:none;opacity:0;padding:0;border:0}
  #wcx .fic b{font:800 var(--w-t) Inter,sans-serif;margin-left:-2px}
  #wcx .cd .im.zo img{z-index:1}
  #wcx .sheet.tsh{display:flex;flex-direction:column;overflow:hidden;max-height:calc(88% - var(--kb,0px))}
  #wcx .tsh .tsl{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;align-content:flex-start;padding-bottom:6px}
  #wcx .tsh .tsb{flex:none;display:flex;gap:var(--w-ec-bar);align-items:center;padding-top:10px;border-top:1px solid var(--w-bouton);margin-top:4px}
  #wcx .tsh .tsb .q{flex:1;min-width:0}
  #wcx .tsh .tsb .btn{flex:none}
  #wcx .sheet.float.tsh{bottom:calc(10px + env(safe-area-inset-bottom) + var(--kb,0px))}
  #wcx button,#wcx .ib,#wcx [data-long],#wcx .chip,#wcx .pb{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #wcx .tosel{max-width:none;height:34px;padding:0 10px}
  #wcx .ft.prop{border-style:dashed!important;background:color-mix(in srgb,var(--c) 30%,transparent)!important;animation:wcxpulse 1.6s ease-in-out infinite}
  @keyframes wcxpulse{50%{opacity:.6}}
  #wcx .pkok{flex:none;align-self:flex-end;margin:0 4px 2px 0;padding:0 10px;height:28px;border-radius:var(--w-r-pil);border:0;background:var(--w-or);color:var(--w-fond);font:800 var(--w-t) Inter,sans-serif}
  #wcx .thdz{margin-left:auto}
  #wcx .thar .fsel{flex:1;max-width:none}
  #wcx .fic.own{border-color:var(--w-or);color:var(--w-or)}
  #wcx .cd .im img{transform:scale(var(--zm,1));transform-origin:50% var(--zo,50%);inset:-.085em;width:calc(100% + .17em);height:calc(100% + .17em);max-width:none!important;max-height:none!important}
  /* --- carte dessinée depuis le bas (0.20) --- */
  #wcx .cd .pp{--pd:.6em;gap:var(--g,.35em);--bt:0em}
  #wcx .cd.mini{--iw:calc(15em - 2 * .42em - 1.1em);--pd:.55em}
  #wcx .cd>.tw{position:absolute;top:calc(var(--fr,.42em) + var(--pd) - .3em);z-index:6;height:auto;display:flex;align-items:flex-start;left:calc(var(--fr,.42em) + var(--pd) - .3em);right:calc(var(--fr,.42em) + var(--pd) - .3em);pointer-events:none}
  #wcx .cd>.tw .top{position:relative;inset:auto;z-index:auto}
  #wcx .cd .top .bdg{box-shadow:0 .1em .35em rgba(0,0,0,.35)}
  #wcx .cd .top .bdg.bk,#wcx .fmore .bdg.bk{background:color-mix(in srgb,var(--w-fond) 90%,transparent);color:var(--w-texte);box-shadow:inset 0 0 0 .08em rgba(255,255,255,.22),0 .1em .35em rgba(0,0,0,.35)}
  #wcx .cd .top .trt{margin-left:auto;display:flex;align-items:center;gap:.35em}
  #wcx .cd .top .st{font-size:1.3em;line-height:1;color:#F7C548;background:linear-gradient(180deg,#FFE08A,#F2B32E 55%,#C98B12);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 .05em .12em rgba(0,0,0,.55))}
  #wcx .cd .top{position:relative;flex:1;min-height:0}
  #wcx .cd .top .nb{margin-left:0;color:#fff;background:color-mix(in srgb,var(--w-fond) 70%,transparent);padding:.1em .45em;border-radius:var(--w-r-pil)}
  #wcx .cd .top .pr{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;background:color-mix(in srgb,var(--w-fond) 84%,transparent);color:var(--w-or);box-shadow:inset 0 0 0 .13em var(--w-or)}
  #wcx .cd .top .bdg.io{padding:.12em}
  #wcx .cd.mini .top .bdg:not(.rb){font-size:.7em}
  #wcx .cd.mini .top .st{font-size:1.6em}
  #wcx .cd .top .rb.bdg,#wcx .cd .top .pr{height:1.64em;box-sizing:border-box;display:inline-flex;align-items:center;padding-top:0;padding-bottom:0;line-height:1}
  #wcx .cd .top .rb.bdg{font:800 1em/1 Inter,sans-serif;padding-left:.55em;padding-right:.55em;letter-spacing:.05em}
  #wcx .cd .top .pr{font-size:1em}
  #wcx .cd .top .bdg:not(.rb){font-size:.76em}
  #wcx .cd .top .rb .shy{font-style:normal;font-size:1.15em;letter-spacing:0;margin-left:.15em} /* carte shiny : même signe que le site */
  #wcx .cd .top .rb.bdg:not(.bk){background:var(--bg);color:var(--fg)}
  #wcx .cd .im{flex:1 1 0;min-height:0;aspect-ratio:auto;max-height:none;margin:0}
  #wcx .cd .im.zo::before,#wcx .cd.fit-contain .im::before{content:"";position:absolute;inset:-20%;background:var(--bg) center/cover;filter:blur(14px) saturate(1.15);opacity:.9}
  #wcx .cd.fit-contain .im img{inset:0;width:100%;height:100%;object-fit:contain;z-index:1}
  #wcx .cd.an-top .im img{object-position:50% 0}
  #wcx .cd.fit-auto .im img{object-position:50% 8%}
  #wcx .cd.fit-auto:not(.i-full) .im.tr{background:#E9E6DF}
  #wcx .cd.fit-auto:not(.i-full) .im.tr.cl{background:#2A2D33}
  #wcx .cd.fit-auto:not(.i-full) .im.tr img{box-sizing:border-box;inset:0;width:100%;height:100%;padding:7%;object-fit:contain;object-position:50% 50%}
  #wcx .cd.an-bottom .im img{object-position:50% 100%}
  #wcx .cd .nm,#wcx .cd .ca,#wcx .cd .tg,#wcx .cd .sb{flex:none;margin-top:0;position:relative}
  #wcx .cd .sb{gap:var(--g,.35em)}
  #wcx .cd.i-full .nm{color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.6);margin-top:auto}
  #wcx .cd::before,#wcx .cd::after{border-radius:inherit}
  #wcx .pp,#wcx .sh{-webkit-mask-image:-webkit-radial-gradient(white,black);isolation:isolate}
  /* fiche : tuiles */
  #wcx .fmore .pmx{position:relative}
  #wcx .fmore .pmx em{position:absolute;right:12px;top:50%;transform:translateY(-50%);font:600 22px Inter,sans-serif;font-style:normal;color:var(--w-doux)}
  /* profil */
  #wcx .psync{display:flex;align-items:center;gap:10px;margin:0 2px 10px}
  #wcx .psync .psy{margin:0;align-self:center;background:var(--w-bouton);flex:none}
  #wcx .psync .sm{flex:1;margin:0}
  #wcx .prof .psync+.sec,#wcx .prof .psync+*+.sec{margin-top:0}
  #wcx .prof .hd .hav{width:0;height:40px;flex:none;border-radius:var(--w-r-rond);overflow:hidden;opacity:0;transition:width .2s,opacity .2s,margin .2s;margin-right:-10px}
  #wcx .prof.sc .hd .hav{width:40px;opacity:1;margin-right:0}
  #wcx .prof .hd .hav img{width:100%;height:100%;object-fit:cover;display:block}
  #wcx .prof .hd .hav span{display:grid;place-items:center;height:100%;background:var(--w-bouton);color:var(--w-or);font:700 16px Inter,sans-serif}
  #wcx .sec .si{display:inline-flex;margin-right:10px;color:var(--w-doux);vertical-align:-3px}
  #wcx .sec>span{display:inline-flex;align-items:center}
  /* étiquettes / thèmes */
  #wcx .tmg.fl{border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);padding:10px;display:flex;flex-direction:row;flex-wrap:wrap;align-content:flex-start;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;gap:var(--w-ec-pil)}
  #wcx .tmg.fl .tpl>span{font-size:var(--w-t)}
  #wcx .tmg.fl .tpl>i{font-size:var(--w-t)}
  #wcx .tmg.fl .tpl>small{font-size:var(--w-t)}
  #wcx .tmg.thl .tedit,#wcx .tmg.thl>p{grid-column:1/-1}
  #wcx .thl .trow{box-shadow:none;padding-right:12px;min-width:0}
  #wcx .thl .trow span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  /* gaucher : toute la symétrie */
  #wcx.lefty .hd,#wcx.lefty .shead{flex-direction:row-reverse}
  #wcx.lefty .hd .tt{text-align:left}
  #wcx.lefty :is(.psync,.tnew,.tsb,.row.end){flex-direction:row-reverse}
  #wcx.lefty .psync .sm{text-align:right}
  #wcx .hd .ic.xr{background:var(--w-rouge-14);color:var(--w-rouge)}
  #wcx .hd .pfb{border-radius:var(--w-r-rond);overflow:hidden;padding:0;display:grid;place-items:center}
  #wcx .hd .pfb img{width:100%;height:100%;object-fit:cover;display:block}
  #wcx .hd .pfb span{font:700 18px Inter,sans-serif;color:var(--w-or)}
  #wcx .prof .phead>div{padding-top:56px;flex:1;min-width:0}
  #wcx .prof .psy{flex:none;background:var(--w-bouton)}
  #wcx .pb{position:relative;overflow:hidden;border-radius:var(--w-r-bloc);padding:16px 14px;min-height:104px;display:flex;flex-direction:column;gap:2px;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:transform .15s}
  #wcx .pb.open{box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--w-or) 53%,transparent)}
  #wcx .psd{display:flex;flex-wrap:wrap;margin:0 0 10px;padding:10px 12px;border-radius:var(--w-r-bloc);background:var(--w-panneau);font:500 var(--w-t) Inter,sans-serif;color:var(--w-texte);flex-direction:column;align-items:stretch;gap:10px}
  #wcx .psd b{font-weight:700}
  #wcx .psd b[class^="bt-"]{display:inline-block;margin-right:5px;padding:1px 7px;border-radius:var(--w-r-pil);background:var(--bg);color:var(--fg);font-size:var(--w-t)}
  #wcx .psd svg{width:100%;height:40px}
  #wcx .pdx{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;position:relative}
  #wcx .pdx .spark{position:relative;inset:auto;display:block;flex:1 0 100%;height:44px}
  #wcx .pbars{display:flex;align-items:flex-end;gap:var(--w-ec-pil);height:118px}
  #wcx .pbars>div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px;min-width:0}
  #wcx .pbars i{display:block;width:100%;max-width:34px;border-radius:6px 6px 2px 2px;background:var(--w-or);opacity:.85}
  #wcx .pbars b{font:700 var(--w-t) "JetBrains Mono",monospace;color:var(--w-or)}
  #wcx .pbars small{font:600 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .pbars>div>i{flex:none}
  #wcx .pdx:empty{display:none}
  #wcx .pchoose small{display:block;margin-bottom:6px;color:var(--w-doux);font-size:var(--w-t);text-transform:uppercase;letter-spacing:.06em}
  #wcx .pchoose .row{gap:var(--w-ec-pil)}
  #wcx .pchoose .chip{padding:5px 10px;font-size:var(--w-t)}
  #wcx .sfoot .vsv:not(:disabled){color:var(--w-or)} /* changements pas encore enregistrés */
  #wcx .sfoot .vsv:disabled{opacity:.35}
  #wcx .sfoot .ic{background:var(--w-bouton);font-size:20px}
  #wcx .sfoot .svn{order:-1;margin:0;color:var(--w-or);flex:1 1 100%}
  #wcx .sfoot .svn svg{vertical-align:-3px}
  #wcx .tmg.fl .tpl{height:26px;padding:0 9px;gap:4px;transition:transform .18s ease,box-shadow .18s ease;flex:none;margin:0;max-width:100%;touch-action:manipulation;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
  #wcx .tmg.fl .tpl:active{transform:scale(.97)}
  #wcx .tmg.fl .tpl.ed{box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 45%,transparent)}
  #wcx .tmg.fl .tpl.lp{transform:scale(1.06)}
  #wcx .tmg.fl .tpl.drag{opacity:.75;transform:scale(1.1);box-shadow:0 8px 20px rgba(0,0,0,.5)}
  #wcx .tedit .row .sp{flex:1}
  #wcx .tedit .btn.dz{flex:none}
  #wcx .fstyle .strip{flex:1;min-width:0;display:flex;gap:var(--w-ec-pil);overflow-x:auto;scrollbar-width:none;padding:3px 2px;-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent)}
  #wcx .fstyle .strip::-webkit-scrollbar{display:none}
  #wcx .chip.fp{padding:7px 12px;font-size:var(--w-t);background:var(--w-panneau);color:var(--w-texte)}
  #wcx .chip.fp.on{color:var(--w-texte);border-color:var(--w-or);box-shadow:inset 0 0 0 .5px var(--w-or);background:var(--w-bouton)}
  #wcx .chip.fp.fp-standard{background:rgba(220,216,208,.12)}
  #wcx .chip.fp.fp-relief{background:repeating-linear-gradient(45deg,rgba(242,238,230,.2) 0 2px,rgba(242,238,230,.05) 2px 5px)}
  #wcx .chip.fp.fp-negatif{background:#050506;border-color:#555}
  #wcx .chip.fp.fp-poly{background:linear-gradient(100deg,rgba(255,154,213,.34),rgba(154,215,255,.34),rgba(180,255,168,.34),rgba(255,229,154,.34))}
  #wcx .chip.fp.fp-verre{background:linear-gradient(160deg,rgba(255,255,255,.24),rgba(190,225,255,.06));box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
  #wcx .chip.fp.fp-letterpress{background:repeating-linear-gradient(0deg,rgba(242,237,226,.12) 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,rgba(242,237,226,.12) 0 1px,transparent 1px 5px),rgba(242,237,226,.07);color:#EADFC6}
  #wcx .chip.fp.fp-nuit{background:radial-gradient(1.3px 1.3px at 18% 30%,#fff,transparent),radial-gradient(1px 1px at 62% 65%,#fff,transparent),radial-gradient(1.4px 1.4px at 42% 78%,#fff,transparent),radial-gradient(1px 1px at 86% 28%,#fff,transparent),#14121C;border-color:#3A3450;color:#F3EBD2}
  #wcx .chip.fp.fp-verre.on{box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
  #wcx .rcy{flex:none;width:var(--cible-toucher);height:36px;border-radius:var(--w-r-pil);border:1px solid var(--w-rouge-35);background:var(--w-rouge-14);color:var(--w-rouge);font-size:19px;line-height:1}
  #wcx .rcy:disabled{opacity:.3}
  #wcx .grab{width:40px;height:4px;border-radius:var(--w-r-pil);background:var(--w-trait);margin:4px auto 6px}
  #wcx .sheet h4{margin:12px 0 6px;font-size:var(--w-t);letter-spacing:.07em;text-transform:uppercase;color:var(--w-doux)}
  #wcx .row{display:flex;flex-wrap:wrap;gap:var(--w-ec-pil)}
  #wcx .row.end{justify-content:flex-end;margin-top:16px}
  /* fiche */
  #wcx .fiche{position:absolute;inset:0;background:var(--w-fond);display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 12px 0;overflow:hidden}
  #wcx .fmain{display:flex;flex:1;min-height:0;gap:var(--w-ec-bar)}
  #wcx .fcard{position:relative;flex:1;min-width:0;container-type:size;perspective:900px;display:flex;align-items:center}
  #wcx .fcw{--fw:min(100cqw,calc((100cqh - 40px) * 5 / 7));width:var(--fw);margin:0 auto;container-type:inline-size;position:relative;top:max(0px,calc(40px - (100cqh - var(--fw) * 1.4) / 2))}
  #wcx .fcol{flex:none;display:flex;flex-direction:column;gap:var(--w-ec-bar);align-items:center;overflow:hidden;contain:size;width:64px}
  #wcx .facts{flex:none;display:flex;gap:var(--w-ec-bar)}
  #wcx .facts .ib{flex:1;width:auto;height:var(--cible-toucher);border-radius:var(--w-r-act);font:700 20px Georgia,serif}
  #wcx .facts .ib svg{width:22px;height:22px}
  #wcx .ib.art{background:var(--w-bouton);color:var(--w-texte)}
  #wcx .ib.rcy{color:var(--w-rouge);background:var(--w-rouge-14);box-shadow:inset 0 0 0 1px var(--w-rouge-35);font:400 24px/1 system-ui,sans-serif}
  #wcx .ib.rcy:disabled{opacity:.3}
  #wcx .ib.pw{background:var(--w-bouton);color:var(--w-or)} /* action : neutre, icône dorée ; le contour doré est réservé aux choix actifs */
  #wcx .ib.star{background:var(--w-bouton);color:var(--w-texte)}
  #wcx .ib.star.on{color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  #wcx .ib.tgb{background:var(--w-panneau);color:var(--w-texte);border:1.5px solid transparent;background:linear-gradient(var(--w-panneau),var(--w-panneau)) padding-box,linear-gradient(135deg,var(--w-rouge),var(--w-or),var(--w-vert),#6FB7FF,#C49BFF) border-box}
  #wcx .ib.tgb svg{width:22px;height:22px}
  #wcx .ib.pnext{flex:2.2;background:var(--w-or);color:var(--w-fond);font:700 14px Inter,sans-serif}
  #wcx .qbar.pk{background:var(--w-vert-14);color:var(--w-vert)}
  #wcx .fcol>.ib{flex:none;width:100%}
  #wcx .finfo{position:relative;overflow:hidden;flex:none;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:var(--w-ec-bar);width:100%;margin-top:10px;padding:8px 12px;border:0;border-radius:var(--w-r-bande);background:var(--w-panneau);text-align:left}
  #wcx .spark{position:absolute;inset:6px 0 0;width:100%;height:calc(100% - 6px);pointer-events:none}
  #wcx .spark .sl{fill:none;stroke:var(--w-or);stroke-width:1.6;stroke-opacity:.55;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
  #wcx .spark .sa{fill:var(--w-or);fill-opacity:.09}
  #wcx .tr{font-style:normal;font-size:.8em;margin-left:4px}
  #wcx .tr.up{color:var(--w-vert)}
  #wcx .tr.dn{color:var(--w-rouge)}
  #wcx .ib{width:var(--cible-toucher);height:var(--cible-toucher);border-radius:var(--w-r-btn);border:0;background:var(--w-panneau);display:grid;place-items:center;font:700 18px Georgia,serif;color:var(--w-texte);text-decoration:none}
  #wcx .ftags{padding-top:2px;flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:5px;width:100%;padding-bottom:6px;-webkit-mask:linear-gradient(#000 85%,transparent);mask:linear-gradient(#000 85%,transparent)}
  #wcx .ft{flex:none;display:block;border:1px solid color-mix(in srgb,var(--c) 70%,transparent);background:transparent;color:var(--w-texte);border-radius:var(--w-r-pil);font:600 var(--w-t) Inter,sans-serif;letter-spacing:-.02em;padding:4px 3px 4px 6px;white-space:nowrap;overflow:hidden;width:100%;text-align:left}
  #wcx .ft span{display:block;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,#000 72%,transparent);mask-image:linear-gradient(90deg,#000 72%,transparent)}
  #wcx .ft.on{background:var(--c);color:var(--ct,var(--w-fond));border-color:var(--c)}
  #wcx .ft.emo{width:32px;height:32px;padding:0;margin:0 auto;border-radius:var(--w-r-rond);display:grid;place-items:center;font-size:15px;text-align:center;border-width:1.5px}
  #wcx .fmain .fcol{align-self:stretch}
  #wcx .finfo>span{position:relative;display:flex;flex-direction:column;min-width:0;font:600 var(--w-t) var(--w-f-num);color:var(--w-texte);white-space:nowrap}
  #wcx .finfo small{font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .finfo .fc{align-items:center;text-align:center}
  #wcx .finfo .av>b{font:700 17px var(--w-f-num);color:var(--w-or)}
  #wcx .finfo .fr{align-items:flex-end;text-align:right}
  #wcx .fmore{flex:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--w-ec-pil);padding-top:6px}
  #wcx .fmore>div{background:var(--w-panneau);border-radius:var(--w-r-bande);padding:6px 8px;display:flex;flex-direction:column;min-width:0}
  #wcx .fmore span{font-size:var(--w-t);color:var(--w-doux);white-space:nowrap}
  #wcx .fmore .uid{font-size:var(--w-t);color:var(--w-doux)}
  #wcx .fmore>div>b{font:700 var(--w-t) var(--w-f-num);white-space:nowrap;display:flex;align-items:center;gap:var(--w-ec-pil)}
  #wcx .fmore .bdg{font-size:var(--w-t)}
  #wcx .fbar{flex:none;display:flex;gap:var(--w-ec-bar);padding:8px 0 calc(10px + env(safe-area-inset-bottom))}
  #wcx .fbar button{height:48px;border:0;border-radius:var(--w-r-act);background:var(--w-panneau);font-size:22px;width:56px}
  #wcx .fbar .back{flex:1;font-size:15px;font-weight:700}
  #wcx .fbar small{color:var(--w-doux);font-weight:500;margin-left:6px}
  #wcx .fbar button:disabled{opacity:.3}
  /* --- 0.26 : ventes récentes (fiche) --- */
  #wcx .fsales{display:flex;gap:5px;overflow-x:auto;scrollbar-width:none}
  #wcx .fsales i{font:700 var(--w-t) var(--w-f-num);font-style:normal;background:var(--w-bouton);border-radius:8px;padding:3px 7px;white-space:nowrap;display:flex;flex-direction:column;align-items:center}
  #wcx .fsales i small{font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  @keyframes wcxfade{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  /* fiche 0.26 : barres réordonnables */
  #wcx .fmain>.fcard{align-self:stretch;min-height:0}
  #wcx .fmain>.fcol{width:64px}
  #wcx .fmain>.fcol.c2{width:84px}
  #wcx .fcol.c2 .ftags{display:grid;align-content:start;grid-template-columns:repeat(2,38px);justify-content:center;gap:6px 6px}
  #wcx .facts.fb{margin-top:10px}
  #wcx .facts .ib.tgb{flex:1}
  #wcx .ftags.trow{flex:none;display:grid;grid-auto-flow:column;grid-template-rows:repeat(var(--tn),auto);grid-auto-columns:max-content;gap:var(--w-ec-pil);overflow-x:auto;overflow-y:hidden;margin-top:10px;padding:2px 2px 4px;-webkit-mask:linear-gradient(90deg,#000 88%,transparent);mask:linear-gradient(90deg,#000 88%,transparent);scrollbar-width:none;width:100%;max-width:100%;min-width:0;box-sizing:border-box}
  #wcx .ftags.trow::-webkit-scrollbar{display:none}
  #wcx .ftags.trow .ft{width:auto;max-width:130px;font-size:var(--w-t);padding:6px 10px;margin:0}
  #wcx .ftags.trow .ft.emo{width:36px;height:36px;padding:0;font-size:17px}
  #wcx .fiche>.finfo:first-of-type{margin-top:10px}
  #wcx .fmore .fsl{grid-column:1/-1}
  #wcx .fmore .fsales{margin-top:3px}
  #wcx .fmore small.up{color:var(--w-vert);font-size:var(--w-t)}
  #wcx .fmore small.dn{color:var(--w-rouge);font-size:var(--w-t)}
  #wcx .chip.ghost{opacity:.5}
  /* voile du full art (0.26) : lisibilité sur image claire */
  #wcx .cd .scr{position:absolute;inset:0;z-index:0;pointer-events:none;border-radius:inherit}
  #wcx .cd .scr.s1{background:linear-gradient(rgba(0,0,0,.22),transparent 18%,transparent 40%,rgba(0,0,0,.4) 58%,rgba(0,0,0,.74))}
  #wcx .cd .scr.s2{background:linear-gradient(rgba(0,0,0,.28),transparent 18%,transparent 32%,rgba(0,0,0,.6) 52%,rgba(0,0,0,.88))}
  #wcx .cd.i-full:not(.sc-0) .nm{text-shadow:0 1px .25em rgba(0,0,0,.75)}
  #wcx .cd.i-full:not(.sc-0) .ca{color:#fff;text-shadow:0 1px .2em rgba(0,0,0,.8)}
  /* étiquettes sur fond sombre (full art, papier foncé : .dk) : pilule claire, texte et emoji foncés restent lisibles */
  #wcx .cd.i-full:not(.sc-0) .tg i.more{color:#fff}
  #wcx .cd.i-full:not(.sc-0) .tg i:not(.more):not(.dt):not(.ei),#wcx .cd.dk .tg i:not(.more):not(.dt):not(.ei){background:color-mix(in srgb,var(--c) 28%,#F4F1EA);color:#1B1A17;text-shadow:none}
  #wcx .cd.i-full:not(.sc-0) .tg i.ei,#wcx .cd.dk .tg i.ei{background:#F4F1EA;border-radius:var(--w-r-rond);padding:.12em}
  #wcx .cd.i-full:not(.sc-0) .tg b,#wcx .cd.i-full:not(.sc-0) .tg span{text-shadow:0 1px .2em rgba(0,0,0,.7)}
  /* pilule booster aux couleurs de « ◈ WikiUI » */
  #wcx .views .chip.bst{color:var(--w-or)}
  #wcx .views .chip.bst svg{stroke:var(--w-or)}
  /* fond de vue (0.26) */
  #wcx .app.vbg .gh{background:color-mix(in srgb,var(--w-fond) 74%,transparent);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border-radius:var(--w-r-bande);padding:8px 10px;margin:8px 0 6px;color:var(--w-texte)}
  #wcx .app.vbg .pager span,#wcx .app.vbg .empty,#wcx .app.vbg .sbar{background:color-mix(in srgb,var(--w-fond) 74%,transparent);border-radius:var(--w-r-btn);padding:4px 10px;color:var(--w-texte)}
  #wcx .vbgcol{align-items:center}
  #wcx .vbgcol .cp{width:34px;height:34px}
  #wcx .app.vbg .ctop{background:color-mix(in srgb,var(--w-fond) 84%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
  /* 0.27 : barres verticales, étiquettes en 2 colonnes serrées, fenêtre Thèmes */
  #wcx .fcol.c2 .ft.emo{width:38px;height:38px;margin:0;font-size:17px}
  #wcx .ft.ini{font:700 14px Inter,sans-serif;color:var(--w-texte);background:color-mix(in srgb,var(--c) 22%,transparent)}
  #wcx .ft.ini.on{color:var(--ct,var(--w-fond))}
  #wcx .facts.fv{flex-direction:column;width:64px;flex:none;gap:var(--w-ec-bar)}
  #wcx .facts.fv .ib{flex:1 1 0;height:auto;min-height:var(--cible-toucher);max-height:96px;width:100%}
  #wcx .fstyle.fv{flex-direction:column;width:52px;flex:none;padding-top:0;align-items:center;min-height:0;overflow:hidden}
  #wcx .fstyle.fv .strip{flex-direction:column;overflow-x:hidden;overflow-y:auto;width:100%;align-items:center;padding:2px 0 8px;-webkit-mask-image:linear-gradient(#000 88%,transparent);mask-image:linear-gradient(#000 88%,transparent)}
  #wcx .fstyle.fv .chip.fp{width:40px;height:40px;min-height:40px;padding:0;border-radius:var(--w-r-rond);font-size:0;flex:none}
  #wcx .ths .chip small{opacity:.7;font-weight:500}
  #wcx .ths .chip.cur{box-shadow:0 0 0 2px var(--w-fond),0 0 0 4px var(--w-or)}
  #wcx .ths .thw{margin-top:8px}
  #wcx .ths .thw h5{margin:0 0 6px}
  #wcx .ths .tsb .btn.ghost{flex:none}
  /* fond de vue : bandeau de synchro sous l'en-tête */
  #wcx .ths .tedit{margin-top:8px}
  /* rebond en haut : la barre du haut s'étend */
  #wcx .ft.prop.alt{animation:none;opacity:.55;background:transparent!important}
  #wcx .kwh b{color:var(--w-or)}
  /* messages (toasts) : toujours en haut, un seul à la fois ; WikiUI fermée (pages du site) : sous la barre du haut du site, en pleine largeur */
  #wcx .toast{position:absolute;width:max-content;z-index:2147483647;left:50%;top:calc(8px + env(safe-area-inset-top));max-width:calc(100% - 32px);white-space:pre-line;text-align:center;border-radius:var(--w-r-bloc);transform:translateX(-50%) translateY(-12px);opacity:0;transition:.25s;background:color-mix(in srgb,var(--w-bouton) 95%,transparent);color:#fff;font-weight:500;font-size:var(--w-t);line-height:1.5;padding:7px 12px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),0 6px 20px rgba(0,0,0,.4);pointer-events:none}
  /* verre dépoli gris foncé ; presque opaque si le flou n'existe pas */
  @supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){#wcx .toast{background:color-mix(in srgb,var(--w-bouton) 76%,transparent);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3)}}
  #wcx .toast.on{transform:translateX(-50%);opacity:1}
  #wcx:not(.open) .toast{font-size:var(--w-t);padding:6px 10px;top:calc(48px + env(safe-area-inset-top));width:max-content}
  /* 0.30 : message de WikiMasters relayé tel quel (rond « W ») */
  #wcx .toast .twm{display:inline-grid;place-items:center;width:18px;height:18px;margin-right:6px;border-radius:var(--w-r-rond);border:1.5px solid var(--w-vert);color:var(--w-vert);font:800 var(--w-t) Inter,sans-serif;vertical-align:-3px}
  /* 0.30 : éditeur de thème = corps qui défile + barre fixe 🗑 · 💾 ✕ (miroir en gaucher) */
  #wcx .tedit.thed{max-height:min(72vh,640px);padding:0;gap:0;overflow:hidden}
  #wcx .tedb{display:flex;flex-direction:column;gap:var(--w-ec);padding:12px;min-height:0;overflow-y:auto}
  #wcx .tedf{flex:none;display:flex;align-items:center;gap:var(--w-ec);padding:10px 12px;border-top:1px solid var(--w-trait)}
  #wcx .tedf .sp{flex:1}
  #wcx .tedf .ic{background:var(--w-bouton);font-size:20px}
  #wcx .tedf .ic.sv{color:var(--w-or)}
  #wcx .tedf .ic.dz{color:var(--w-rouge)}
  #wcx.lefty .tedf,#wcx.lefty .sfoot{flex-direction:row-reverse}
  /* 0.30 : panneau Affichage, étiquettes et thèmes dans des zones qui défilent, contour gris, retrait pour l'anneau des pilules choisies */
  #wcx .row.tags,#wcx .row.ths{max-height:160px;overflow-y:auto;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);padding:8px}
  /* 0.30 : « ✓ Auto » dans la fiche (étiquettes auto proposées) */
  #wcx .fcol>.fok{flex:none;align-self:stretch;margin:0;padding:0 4px}
  #wcx .ftags.trow>.fok{grid-row:1/-1;align-self:center;margin:0}
  /* 0.31 : éditeur d'étiquette, écarts (--w-ec) */
  #wcx h4,#wcx h5{font-family:Inter,sans-serif;font-weight:600}
  #wcx .tfix{display:flex;flex-direction:column;gap:var(--w-ec)}
  #wcx .tord1 .tosel{flex:1 1 0;min-width:0;max-width:none}
  #wcx .tord1 .ck,#wcx .tord1>span{flex:none}
  #wcx .tedb>*,#wcx .tedb>input[type=text]{flex:none}
  #wcx .tedb>select{width:100%}
  #wcx .tedb>.row{gap:var(--w-ec)}
  /* 0.31 : étiquettes (pilules) et thèmes (rectangles) dans les messages */
  #wcx .mtg{display:inline-flex;align-items:center;gap:4px;max-width:100%;height:22px;padding:0 8px;margin:1px 0;vertical-align:middle;border-radius:var(--w-r-pil);box-shadow:inset 0 0 0 1.5px var(--c);background:color-mix(in srgb,var(--c) 28%,var(--w-bouton));color:#fff;font-size:var(--w-t);line-height:1;white-space:nowrap}
  #wcx .mtg.th.tt2{height:28px;border-radius:9px;padding:0 4px;gap:5px}
  #wcx .mtg.tt2>em{font-style:normal;opacity:.7}
  #wcx .mtg.tt2>.mtg{height:20px;background:color-mix(in srgb,var(--c) 28%,var(--w-bouton))}
  #wcx .mtg.tt2>.mtg.prop{box-shadow:none;border:1.5px dashed var(--c)}
  #wcx .toast .mn{display:inline-block;max-width:100%;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
  #wcx .toast .mw{display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:var(--w-r-pil);box-shadow:inset 0 0 0 1.5px var(--w-or);background:color-mix(in srgb,var(--w-fond) 84%,transparent);color:var(--w-or);font-weight:700;font-size:1em;line-height:1;vertical-align:middle}
  #wcx .mtg>i{font-style:normal;flex:none}
  #wcx .mtg>span{min-width:0;overflow:hidden;text-overflow:ellipsis;line-height:1.4}
  #wcx .mtg.th{border-radius:7px;box-shadow:none;padding:0 8px 0 3px;background:color-mix(in srgb,var(--c) 46%,var(--w-bouton))}
  #wcx .mtg.th>i{display:grid;place-items:center;min-width:17px;height:17px;border-radius:5px;background:rgba(0,0,0,.2);font-size:var(--w-t)}
  /* messages plus petits (Gabriel, 26/12) : taille --w-t partout */
  #wcx .toast .mtg{height:18px;padding:0 7px;font-size:1em}
  #wcx .toast .mtg.th{padding:0 7px 0 2px}
  #wcx .toast .mtg.th>i{min-width:14px;height:14px;font-size:.95em}
  #wcx .toast .mtg.th.tt2{height:23px;padding:0 3px;gap:4px}
  #wcx .toast .mtg.tt2>.mtg{height:17px}
  /* 0.32 : bloc fixe en haut de la collection (titre, synchro, vues), ombre à la place du dégradé */
  #wcx .ctop{flex:none;position:relative;z-index:6;background:var(--w-fond);box-shadow:var(--w-ombre)}
  #wcx .tmg.thl{border-radius:0;overflow:visible}
  /* 0.32 : panneau Affichage, titre + pilule « Sans… », filtres en 4 colonnes */
  #wcx .hrow{display:flex;align-items:center;justify-content:space-between;gap:var(--w-ec);margin:8px 0 0}
  #wcx .sheet .hrow h4{margin:0}
  #wcx .fcols{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--w-ec)}
  #wcx .sheet .fcols h4{white-space:nowrap;letter-spacing:.03em}
  #wcx .fcs{position:relative;display:flex;align-items:center;justify-content:space-between;gap:4px;height:40px;padding:0 9px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font-size:var(--w-t)}
  #wcx .fcs b{font-weight:600;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wcx .fcs::after{content:"";flex:none;width:5px;height:5px;margin:-3px 1px 0 0;border:solid var(--w-doux);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
  #wcx .fcs.on{border-color:var(--w-or);color:var(--w-or)}
  #wcx .fcs select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;border:0}
  /* 0.33 : stats en chiffres seuls, favori en losange, lignes de réglages, compteur de sélection */
  #wcx .body.defil .tile .cd,#wcx .body.defil .tile .cd::after,#wcx .body.defil .tile .cd .sh{animation-play-state:paused}
  #wcx .cd .sb.num b{justify-content:center}
  #wcx .brow .dt3{display:inline-flex;align-items:center;gap:2px;height:15px}
  #wcx .dt3 i{width:6px;height:6px;border-radius:var(--w-r-rond);background:currentColor}
  #wcx .selc{flex:1;padding-left:6px;display:grid;gap:1px;line-height:1.1;white-space:nowrap}
  #wcx .selc small{font-size:var(--w-t);color:var(--w-doux)}
  #wcx .dock.sel .btn{height:40px;padding:0 13px}
  /* éditeur « Affichage des cartes » (0.34) : aperçu + une colonne de réglages calée sur le haut et le bas de la carte */
  #wcx .ced .dprev{display:flex;align-items:stretch;justify-content:center;gap:14px;height:auto;min-height:0;padding:6px 0 0}
  #wcx.lefty .ced .dprev{flex-direction:row-reverse}
  #wcx .ced .dbox{flex:0 1 250px;aspect-ratio:5/7;display:grid;place-items:center}
  #wcx .ced .dcard{width:100%;height:auto}
  #wcx .ced .dcard.small{width:58%}
  #wcx .dside{flex:none;width:var(--cible-toucher);display:flex;flex-direction:column;justify-content:space-between}
  #wcx .dside .ic{width:var(--cible-toucher);height:38px;background:var(--w-bouton);color:var(--w-texte)}
  #wcx .dside .ic.sv{color:var(--w-doux)}
  #wcx .dside .ic.sv.on{background:var(--w-or);color:var(--w-fond)}
  #wcx .dside .chip{width:var(--cible-toucher);height:28px;padding:0;text-align:center;position:relative}
  #wcx .dside .chip.mod::after{content:"";position:absolute;top:-2px;right:-2px;width:9px;height:9px;border-radius:var(--w-r-rond);background:var(--w-or);box-shadow:0 0 0 2px var(--w-fond)}
  #wcx .ced .ednote{margin:8px 0 4px;text-align:center}
  #wcx .chip.cpr{display:flex;align-items:center;gap:7px;padding-left:7px}
  #wcx .chip.cpl{position:relative;cursor:pointer}
  #wcx .chip.cpl input{position:absolute;inset:0;width:100%;height:100%;opacity:0;border:0;padding:0;cursor:pointer}
  #wcx .chip.fp.fp-rarete{background:linear-gradient(120deg,color-mix(in srgb,var(--c2) 45%,transparent),color-mix(in srgb,var(--c1) 30%,transparent))}
  #wcx .chip.cpr i{width:18px;height:18px;border-radius:var(--w-r-rond);flex:none}
  /* fiche personnalisable sur place (0.35) : crayon, barres et blocs en édition */
  #wcx .fpen{position:absolute;top:0;left:0;z-index:7;display:flex;gap:var(--w-ec)}
  #wcx.lefty .fpen{left:auto;right:0;flex-direction:row-reverse}
  #wcx .finfo.n2{grid-template-columns:1fr 1fr}
  #wcx .finfo.n1{grid-template-columns:1fr}
  #wcx .finfo .bdg{font-size:var(--w-t)}
  #wcx.lefty .fmore{direction:rtl}
  #wcx.lefty .fmore>div{direction:ltr}
  #wcx .fmk .fmore{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;padding:2px 0 14px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;-webkit-mask:linear-gradient(#000 92%,transparent);mask:linear-gradient(#000 92%,transparent)}
  #wcx .fmk .fmore>div{position:relative;flex:none}
  #wcx .fmk .fmore>div>b{font-size:var(--w-t);white-space:normal;flex-wrap:wrap;gap:2px 5px}
  #wcx .fmk .fmore .uid{font-size:var(--w-t)}
  #wcx .fmk .fmore em{display:none}
  #wcx .fmk .fmore .lnk{margin:0}
  #wcx .fmk .avt>b{color:var(--w-or)}
  #wcx .fmk .fsales{flex-direction:column}
  #wcx .fnote i{display:inline-flex;vertical-align:-4px;color:var(--w-texte)}
  #wcx .fscr{flex:1;min-height:0;margin:0 -12px;padding:5px 12px 0;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain}
  #wcx .fscr>.fmain{flex:1 0 340px}
  #wcx .fhelp{flex:none;text-align:center;margin:10px 0 4px}
  #wcx .fe{position:relative;box-sizing:border-box;flex:none}
  #wcx .fe.h{margin-top:24px;padding:22px 8px 12px;border:1.5px dashed var(--w-doux);border-radius:var(--w-r-bloc)}
  #wcx .fe.c{display:flex;align-self:stretch}
  #wcx .fe.c::before{content:"";position:absolute;inset:-4px;border:1.5px dashed var(--w-doux);border-radius:var(--w-r-bloc);pointer-events:none}
  #wcx .fe.act{z-index:3}
  #wcx .fe.h.act,#wcx .fe.c.act::before{border-color:var(--w-or)}
  #wcx .fe.h.off{margin-top:var(--w-ec);padding:7px 10px;display:flex;align-items:center;gap:var(--w-ec);color:var(--w-doux);font-size:var(--w-t)}
  #wcx .fe.h>.facts,#wcx .fe.h>.finfo,#wcx .fe.h>.ebi>*{margin-top:0;padding-top:0}
  #wcx .fe.h>.finfo{padding-top:8px;overflow:visible}
  #wcx .fe.c>.ebi{display:flex;min-height:0}
  #wcx .fe.c .fcol{align-self:stretch;width:64px}
  #wcx .fe.c .fcol.c2{width:84px}
  #wcx .ebi{pointer-events:none;min-width:0}
  #wcx .psts{position:absolute;z-index:4;display:flex;gap:var(--w-ec-pil)}
  #wcx .fe.h>.psts{top:-16px;left:10px}
  #wcx.lefty .fe.h>.psts{left:auto;right:10px}
  #wcx .fe.c>.psts{flex-direction:column;top:50%;left:-24px;transform:translateY(-50%)}
  #wcx.lefty .fe.c>.psts{left:auto;right:-24px}
  #wcx .pst{width:30px;height:30px;flex:none;border-radius:var(--w-r-rond);border:1.5px solid var(--w-doux);background:var(--w-bouton);color:var(--w-texte);display:grid;place-items:center;padding:0;font:700 14px/1 Inter,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.5)}
  #wcx .pst:disabled{color:var(--w-doux);border-color:var(--w-trait)}
  #wcx .eb{position:relative;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #wcx .eb>:not(.pst){pointer-events:none}
  #wcx .eb.sel{z-index:5}
  #wcx .eb.sel::after{content:"";position:absolute;inset:-3px;border:2px solid var(--w-or);border-radius:calc(var(--w-r-bande) + 3px);pointer-events:none}
  #wcx .facts .eb.sel::after{border-radius:calc(var(--w-r-act) + 3px)}
  #wcx .facts .eb{flex:1;min-width:0;display:flex}
  #wcx .facts .eb>.ebi{flex:1;display:flex}
  #wcx .facts.fv .eb{flex:1 1 0;min-height:var(--cible-toucher);max-height:96px}
  #wcx .eb>.pst{position:absolute;z-index:6;width:28px;height:28px;background:var(--w-or);color:var(--w-fond);border-color:var(--w-fond)}
  #wcx .eb>.pst.px{left:50%;bottom:-15px;margin-left:-14px;background:var(--w-rouge)}
  #wcx .eb>.pst.pl{left:-15px;top:50%;margin-top:-14px}
  #wcx .eb>.pst.pr{right:-15px;top:50%;margin-top:-14px}
  #wcx .eb>.pst.pu{top:-15px;left:50%;margin-left:-14px}
  #wcx .eb>.pst.pd{bottom:-15px;left:50%;margin-left:-14px}
  #wcx .eb>.pst.px.pc{left:auto;right:-4px;bottom:auto;top:50%;margin:-14px 0 0}
  #wcx.lefty .eb>.pst.px.pc{right:auto;left:-4px}
  #wcx .fmk .eb>.pst.px.pc{right:3px}
  #wcx.lefty .fmk .eb>.pst.px.pc{right:auto;left:3px}
  /* 0.36 */
  /* favori : losange dessiné (contour, vide transparent, cœur plein), du même métal que le cadre favori (--fvg, 02-design.js), à cheval sur les deux blocs de stats */
  #wcx .fvd{position:absolute;left:50%;top:50%;z-index:2;width:calc(var(--s) * 1.6);height:calc(var(--s) * 1.6);transform:translate(-50%,-50%);pointer-events:none;filter:drop-shadow(0 calc(var(--s) * .06) calc(var(--s) * .1) rgba(0,0,0,.75))}
  #wcx .fvd>em{all:unset;position:absolute;inset:0;background:var(--fvg);background-size:300% 100%;animation:wcxfr 5s ease-in-out infinite alternate;clip-path:var(--w-logo)}
  #wcx .cd.mini .fvd>em{animation:none;background-size:100% 100%}
  /* sans les stats : en bas à droite, les textes lui laissent la place */
  #wcx .fvd.lo{left:auto;top:auto;right:calc(var(--s) * 1);bottom:calc(var(--s) * .9);transform:none;z-index:6}
  #wcx .cd.dlo .ca,#wcx .cd.dlo .tg{padding-right:calc(var(--s) * 2)}
  #wcx .cd .sb.dia b:nth-child(1){padding-right:calc(var(--s) * 1.15)}
  #wcx .cd .sb.dia b:nth-child(2){padding-left:calc(var(--s) * 1.15)}
  #wcx .cd.mini .sb.dia b{gap:0}
  #wcx .cd.mini .sb.dia b span{letter-spacing:-.05em}
  #wcx .cd.mini .sb.dia u svg{width:.85em;height:.85em}
  /* vignettes : rien ne bouge, ni ombre ni halo (coupés au bord de la tuile, il n'en restait que les coins). Classe doublée : l'emporte sur le design, chargé après */
  #wcx .cd.mini.mini{animation:none;box-shadow:none}
  #wcx .cd.mini.mini::before,#wcx .cd.mini.mini::after,#wcx .cd.mini.mini .sh{animation:none}
  #wcx .tile.sel{border-radius:6% / 4.3%;box-shadow:0 0 0 2px var(--w-fond),0 0 0 5px var(--w-or)}
  #wcx .sheet .tsl{padding:5px;margin-left:-5px;margin-right:-5px}
  /* une fenêtre en remplace une autre : l'ancienne s'estompe, la nouvelle apparaît */
  @keyframes wcxbye{to{opacity:0;transform:translateY(14px)}}
  @keyframes wcxhey{from{opacity:0;transform:translateY(14px)}}
  #wcx .sheet.bye{animation:wcxbye .2s ease-in forwards;pointer-events:none}
  #wcx .sheet.hey{animation:wcxhey .24s ease-out}
  #wcx .pmin{display:flex;align-items:center;justify-content:flex-end;gap:var(--w-ec);margin-top:var(--w-ec);font-size:var(--w-t);color:var(--w-texte)}
  #wcx .pmin input{width:96px;height:40px;box-sizing:border-box;padding:0 10px;border:1px solid var(--w-or);border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-texte);font:600 16px Inter,sans-serif;text-align:right}
  #wcx .ced .ednote{display:flex;align-items:center;justify-content:center;gap:var(--w-ec)}
  #wcx .ced .ednote .chip{flex:none}
  /* liste virtuelle (09-liste.js) : hauteur totale réservée, vignettes calées en haut de leur rangée */
  #wcx .grid.vg .tile{content-visibility:visible;contain:layout paint style}
  #wcx .grid.vg{box-sizing:border-box;align-content:start;align-items:start;overflow-anchor:none}
  /* éditeur « Affichage des cartes » : colonne des finitions, à l'opposé des raretés */
  #wcx .dfins{flex:none;width:var(--cible-toucher);position:relative}
  #wcx .dfins>.fro.add{position:absolute;bottom:0;left:5px}
  #wcx .dfs{position:absolute;inset:0 0 var(--cible-toucher);display:flex;flex-direction:column;align-items:center;gap:var(--w-ec-pil);padding:4px 0 24px;overflow-y:auto;scrollbar-width:none;-webkit-mask:linear-gradient(#000 92%,transparent);mask:linear-gradient(#000 92%,transparent)}
  #wcx .dfs::-webkit-scrollbar{display:none}
  #wcx .fro{flex:none;position:relative;width:34px;height:34px;padding:0;border:1px solid rgba(255,255,255,.25);border-radius:var(--w-r-rond);display:grid;place-items:center;font:700 var(--w-t)/1 Inter,sans-serif}
  #wcx .fro.on{border-color:var(--w-or);box-shadow:inset 0 0 0 .5px var(--w-or)}
  #wcx .fro.mod::after{content:"";position:absolute;top:-2px;right:-2px;width:9px;height:9px;border-radius:var(--w-r-rond);background:var(--w-or);box-shadow:0 0 0 2px var(--w-fond)}
  #wcx .fro.add{background:var(--w-bouton);color:var(--w-texte);font-size:18px}
  #wcx .ced .finl{width:100%;max-width:none;height:40px;padding:0 12px}
  #wcx .ced .thpr{margin-top:var(--w-ec);align-items:center}
  #wcx .finn .ic{flex:none}
  #wcx .fstyle .chip.fp small{opacity:.7;font-size:var(--w-t)}
  /* titres : jambages (g, y, q) jamais rognés ; titre réduit sur 2 lignes : interligne au pixel, sinon une 3e ligne dépasse */
  #wcx .cd .nm{padding:.18em 0 .14em;margin:-.18em 0 -.14em} /* sans rogner les jambages (g, y) ni les accents des majuscules (À, É) */
  #wcx .cd .nm.ns{line-height:1.2;line-height:round(up,1.12em,1px);padding-bottom:0;margin-bottom:0}
  /* fenêtre « En vente » */
  #wcx .sheet.sls{display:flex;flex-direction:column;overflow:hidden}
  #wcx .slb{overflow-y:auto;display:flex;flex-direction:column;gap:var(--w-ec);padding:2px}
  #wcx .slr{display:flex;align-items:center;gap:12px;flex:none}
  #wcx .slr .tile{flex:none;width:64px}
  #wcx .slt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font:var(--w-t)/1.35 Inter,sans-serif;color:var(--w-texte)}
  #wcx .slt b{color:var(--w-texte);font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #wcx .slt span{color:var(--w-or)}
  #wcx .slt small{color:var(--w-doux);font-size:var(--w-t)}
  #wcx .slr .btn{flex:none}
  /* 0.39 : panneau Affichage, inclure / exclure la sélection d'un bloc ; exclue = barrée et cerclée de rouge */
  #wcx .incx{flex:none;min-width:84px;height:32px;padding:0 12px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-bouton);color:var(--w-texte);font:600 var(--w-t) Inter,sans-serif}
  #wcx .incx.ex{border-color:var(--w-rouge);color:var(--w-rouge)}
  #wcx .chip.sans{font-size:var(--w-t);padding:4px 9px;border-style:dashed;border-color:var(--w-doux)}
  #wcx .row.ex .chip.on{background:transparent;color:var(--w-texte);border-color:var(--w-rouge);border-style:solid;text-decoration:line-through;text-decoration-color:var(--w-rouge);text-decoration-thickness:1.5px}
  #wcx .slb>h4{margin:4px 0 0}
  /* 0.40 : panneau Affichage, section Tri en tête ; repliée, elle rappelle le choix en cours */
  #wcx .sbody>.sec:first-child{margin-top:0;border-top:0}
  #wcx .sec>span>small{margin-left:10px;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .sheet .rl+.tiers{margin-top:var(--w-ec)}
  /* ---------- 0.41 : habillage des pages de WikiMasters (13-site.js) : [data-wcs] sur <html>, [data-wcs-el] sur les éléments reconnus ---------- */
  /* les couleurs du site deviennent celles de WikiUI, seulement dans les zones habillées */
  html[data-wcs-or]{--color-accent:var(--w-or);--color-accent-light:color-mix(in srgb,var(--w-or) 80%,var(--w-texte));--color-accent-foreground:var(--w-fond)}
  html:is([data-wcs=collection],[data-wcs=marche]) main,html[data-wcs] [data-wcs-el=panel],html[data-wcs] [data-wcs-el=selbar]{--color-accent:var(--w-or);--color-accent-light:color-mix(in srgb,var(--w-or) 80%,var(--w-texte));--color-accent-foreground:var(--w-fond);--color-background:var(--w-fond);--color-surface:var(--w-panneau);--color-surface-light:var(--w-panneau);--color-border:var(--w-trait);--color-foreground:var(--w-texte)}
  html:is([data-wcs=collection],[data-wcs=marche]) main{background:var(--w-fond);color:var(--w-texte)}
  /* cartes : notre vignette au-dessus, celle du site invisible dessous mais toujours touchable */
  .wcx-in,.wcx-in *{pointer-events:none}
  .wcx-in>.tile{display:block;width:100%;height:100%;content-visibility:visible}
  html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]) [data-wcs-card]{isolation:isolate;border-radius:var(--wcs-rad);background:none;box-shadow:none}
  html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]) [data-wcs-card]:has(>.wcx-in)>:not(.wcx-in){opacity:0}
  html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]) [data-wcs-card]:has(>.wcx-in)>:not(.wcx-in):has(>button){opacity:1;z-index:42;top:2px;right:2px}
  html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]) [data-wcs-card] button{padding:4px;color:var(--w-or)}
  html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]) [data-wcs-card] button svg{filter:drop-shadow(0 0 1px #000) drop-shadow(0 1px 1.5px rgba(0,0,0,.75))}
  html:is([data-wcs],[data-wcs-fi],[data-wcs-ec],[data-wcs-p=profile]) [data-wcs-card]:has(>:not(.wcx-in) button) .trt{margin-right:26px} /* place du vrai bouton favori */
  .wcx-in>.wlb{position:absolute;left:8%;right:8%;top:42%;padding:3px 5px;border-radius:7px;background:var(--w-or);color:var(--w-fond);font:700 var(--w-t)/1.2 Inter,sans-serif;text-align:center;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
  html[data-wcs] [data-wcs-el=case]>:not([data-wcs-card]):not([class*=size-]){border-radius:var(--wcs-rad)}
  html[data-wcs] [data-wcs-el=case]>[class*=ring-4],html[data-wcs=echange] [data-wcs-el=case]>[data-wcs-card]~*{box-shadow:0 0 0 2px var(--w-fond),0 0 0 5px var(--w-or)}
  html[data-wcs=echange] [data-wcs-el=case]{border-width:0;border-radius:var(--wcs-rad);overflow:visible;box-shadow:none}
  @media (max-width:499px){
    html[data-wcs] [data-wcs-el=grid]{display:grid;grid-template-columns:repeat(var(--wcs-n,4),minmax(0,1fr));gap:var(--w-ec-pil)}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=grid]{margin:0 -6px}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-card],html[data-wcs=marche] [data-wcs-el=case]>[class*="glow-"]{width:100%;height:auto;aspect-ratio:5/7} /* une carte non reconnue tient quand même dans sa case */
    html[data-wcs] [data-wcs-el=picked]{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;padding:5px} /* « Sélectionnées » : toujours 4 de large */
  }
  @media (max-width:499px){
    /* 4 de large : favori et case à cocher du site réduits */
    html[data-wcs][style*="--wcs-n: 4"] .wcx-in>.wlb{top:30%;font-size:var(--w-t)}
    html[data-wcs][style*="--wcs-n: 4"] [data-wcs-card] button svg{width:15px;height:15px}
    html[data-wcs][style*="--wcs-n: 4"] [data-wcs-card]:has(>:not(.wcx-in) button) .trt{margin-right:20px}
    html[data-wcs=collection][style*="--wcs-n: 4"] [data-wcs-el=case]>[class*=size-6]{width:19px;height:19px;top:4px;right:4px}
  }
  /* commandes : pilules = options, rectangles arrondis = actions */
  html:is([data-wcs=collection],[data-wcs=marche]) main button:not([data-wcs-el]):not([data-wcs-r]):not([data-wcs-card] *):not([data-wcs-el=tabs]>*){border-radius:var(--w-r-btn)}
  html[data-wcs=collection] main button[aria-haspopup=listbox]:not([data-wcs-el]):not([data-wcs-card] *){border-radius:var(--w-r-pil);min-height:38px;padding-left:14px;padding-right:10px;box-shadow:none}
  /* changement de page : deux flèches et « Page 1 / 202 » sur une ligne basse, comme dans WikiUI (le texte du bouton reste lu à voix haute) */
  html[data-wcs] [data-wcs-el^=pager]{justify-content:space-between;padding:0;height:34px}
  html[data-wcs=collection] main [data-wcs-el=prev],html[data-wcs=collection] main [data-wcs-el=next]{position:relative;flex:none;display:grid;place-items:center;width:52px;height:34px;padding:0;border-radius:var(--w-r-btn);background:var(--w-panneau);color:var(--w-or);font-size:0}
  html[data-wcs] [data-wcs-el=prev]::before,html[data-wcs] [data-wcs-el=next]::before{content:"‹";position:absolute;inset:0;font:600 22px/30px Inter,sans-serif;text-align:center}
  html[data-wcs=collection] main [data-wcs-el=prev]:disabled,html[data-wcs=collection] main [data-wcs-el=next]:disabled{opacity:.3}
  html[data-wcs] [data-wcs-el=next]::before{content:"›"}
  html[data-wcs] [data-wcs-el=prev]::after,html[data-wcs] [data-wcs-el=next]::after{content:"";position:absolute;inset:-5px 0}
  html[data-wcs] [data-wcs-el^=pager]>button:not([data-wcs-el]){font-size:var(--w-t);color:var(--w-doux);text-decoration:none}
  @media (max-width:499px){
    html[data-wcs] :has(>[data-wcs-el=pager]):not([data-wcs-el]){margin-top:10px}
    /* titre réduit, « Sélectionner » flottant (icône seule, le texte reste lu à voix haute) */
    html:is([data-wcs=collection],[data-wcs=marche]) :has(>[data-wcs-el=titre]){padding-top:2px;min-height:calc(100dvh - 130px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))} /* page courte : le bouton flottant reste en bas */
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre]{display:contents}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre]>h1{font-size:18px;line-height:22px}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre]+*{margin-top:10px}
    html:is([data-wcs=collection],[data-wcs=marche]) main [data-wcs-el=sel]{position:sticky;top:calc(100% - var(--wcs-fb,120px));z-index:60;display:grid;place-items:center;width:48px;height:48px;margin:0 0 -48px auto;padding:0;gap:0;border:0;border-radius:var(--w-r-act);background:var(--w-or);color:var(--w-fond);font-size:0;box-shadow:var(--w-ombre)}
    html:is([data-wcs=collection],[data-wcs=marche])[data-wcs-g] main [data-wcs-el=sel]{margin:0 auto -48px 0}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=sel] svg{position:absolute;inset:0;margin:auto;width:22px;height:22px}
    html[data-wcs] [data-wcs-el=pagerb]{padding-right:58px} /* place du bouton flottant en bas de page */
    html[data-wcs][data-wcs-g] [data-wcs-el=pagerb]{padding:0 0 0 58px}
  }
  html[data-wcs] main input,html[data-wcs] [data-wcs-el=panel] input{border-radius:var(--w-r-btn)}
  /* !important : le site écrit ces couleurs dans l'attribut style */
  html[data-wcs] [data-wcs-r]{flex:1;padding:6px 0;opacity:1;text-align:center;font-weight:800;color:var(--w-texte)!important;background:var(--w-panneau)!important;box-shadow:inset 0 0 0 1.5px var(--rc)}
  html[data-wcs] [data-wcs-r]:not([class*=opacity-50]){color:var(--rt)!important;background:var(--rg)!important;box-shadow:none}
  html[data-wcs] [data-wcs-el=selbar]{border-radius:var(--w-r-bloc);background:var(--w-verre-plein);border-color:var(--w-trait);box-shadow:var(--w-ombre)}
  html[data-wcs] [data-wcs-el=selbar] button{border-radius:var(--w-r-btn)}
  /* fenêtre « Échanger avec… » */
  html[data-wcs] [data-wcs-el=panel]{background:var(--w-fond);border-color:var(--w-trait)}
  html[data-wcs] [data-wcs-el=head]{padding:calc(10px + var(--wcs-pt,0px)) 12px 10px;border:0}
  html[data-wcs] [data-wcs-el=head]>button{display:grid;place-items:center;width:36px;height:36px;padding:0;border-radius:var(--w-r-btn);background:var(--w-rouge-14);color:var(--w-rouge)}
  html[data-wcs] [data-wcs-el=recap]{display:none}
  html[data-wcs] [data-wcs-el="recap+"]{background:none;border:0;padding-top:0}
  html[data-wcs] [data-wcs-el=tabs]{gap:var(--w-ec-bar);padding:0 12px 10px;border:0}
  html[data-wcs] [data-wcs-el=tabs]>button{height:34px;padding:0 12px;border:0;border-radius:var(--w-r-pil);background:var(--w-panneau);color:var(--w-doux);font-size:var(--w-t);font-weight:600}
  html[data-wcs] [data-wcs-el=tabs]>button[class*=border-b-2]{background:var(--w-panneau);color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  html[data-wcs] [data-wcs-el=filters]{justify-content:flex-start}
  html[data-wcs] [data-wcs-el=filters]>div:first-of-type{margin-left:auto}
  html[data-wcs] [data-wcs-el=filters] button:not([role=option]){height:32px;padding:0 12px;border-radius:var(--w-r-pil);font-weight:600}
  html[data-wcs] [data-wcs-el=filters]>button{border-style:dashed;border-color:var(--w-or);color:var(--w-or)}
  html[data-wcs] [data-wcs-el=filters] button:has([aria-label="Retirer le filtre"]){background:var(--w-panneau);border-color:var(--w-or);color:var(--w-or)}
  html[data-wcs] [data-wcs-el=wb]{border-radius:var(--w-r-bloc);background:var(--w-panneau);border-color:var(--w-trait)}
  html[data-wcs] [data-wcs-el=wb] button{border-radius:var(--w-r-btn)}
  html[data-wcs] [data-wcs-el=body]>div{padding-left:12px;padding-right:12px}
  html[data-wcs] [data-wcs-el=foot]{padding:10px 12px;border:0;border-radius:0 0 var(--w-r-bloc) var(--w-r-bloc);background:var(--w-panneau)}
  html[data-wcs] [data-wcs-el=foot] button{height:var(--cible-toucher);padding:0;border-radius:var(--w-r-btn)}
  html[data-wcs] [data-wcs-el=foot] button:first-child{background:var(--w-bouton);border-color:transparent}
  /* fenêtre « Détail de l'échange » */
  @media (max-width:499px){html[data-wcs=detail] [data-wcs-card]{width:100%;height:auto;aspect-ratio:5/7}}
  /* ---------- 0.42 : page Échanges (data-wcs-p, data-wcs-t) ---------- */
  html:is([data-wcs-p],[data-wcs=marche]){--color-background:var(--w-fond);--color-surface:var(--w-panneau);--color-surface-light:var(--w-panneau);--color-border:var(--w-trait);--color-foreground:var(--w-texte)}
  html[data-wcs-p] main{background:var(--w-fond);color:var(--w-texte)}
  html[data-wcs-p] [data-wcs-t=h1]{font-size:18px;line-height:24px}
  html[data-wcs-p] [data-wcs-t=sub]{display:none}
  html[data-wcs-p] [data-wcs-t=tabs]{gap:var(--w-ec-bar);border:0}
  html[data-wcs-p] [data-wcs-t^=tab]:is(button){flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:var(--w-ec-pil);height:36px;padding:0 8px;border:0;border-radius:var(--w-r-pil);background:var(--w-panneau);color:var(--w-doux);font-size:var(--w-t);font-weight:600;white-space:nowrap}
  html[data-wcs-p] [data-wcs-t^=tab]:is(button)[class*=border-b-2]{background:var(--w-panneau);color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  /* onglets des échanges : reçues (vers le bas), envoyées (vers le haut), historique (horloge) */
  html[data-wcs-p=trades] [data-wcs-t^=tab]:is(button)::before{content:"";flex:none;width:15px;height:15px;background:currentColor;-webkit-mask:var(--ti) center/contain no-repeat;mask:var(--ti) center/contain no-repeat}
  html[data-wcs-p=trades] [data-wcs-t=tab0]{--ti:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M12 3v11m-4.5-4.5L12 14l4.5-4.5M4 15v5h16v-5%27/%3E%3C/svg%3E")}
  html[data-wcs-p=trades] [data-wcs-t=tab1]{--ti:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M12 14V3M7.5 7.5L12 3l4.5 4.5M4 15v5h16v-5%27/%3E%3C/svg%3E")}
  html[data-wcs-p=trades] [data-wcs-t=tab2]{--ti:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%279%27/%3E%3Cpath d=%27M12 7v5l3.5 2%27/%3E%3C/svg%3E")}
  /* un échange : cartes offertes à gauche, demandées à droite ; actions en icônes sur une ligne */
  html[data-wcs-p] [data-wcs-t=tr]{position:relative;padding:12px;border:0;border-radius:var(--w-r-bloc);background:var(--w-panneau)}
  html[data-wcs-p] [data-wcs-t=trb]{margin:0;padding:0}
  html[data-wcs-p] [data-wcs-t=trh]{min-height:32px;padding-right:42px;flex-wrap:nowrap}
  html[data-wcs-p][data-wcs-g] [data-wcs-t=trh]{padding:0 0 0 42px}
  html[data-wcs-p] [data-wcs-t=msg]{position:absolute;top:12px;right:12px;width:32px;height:32px;min-width:0;min-height:0;margin:0;padding:0;border:0;border-radius:var(--w-r-rond);background:var(--w-bouton)}
  html[data-wcs-p][data-wcs-g] [data-wcs-t=msg]{right:auto;left:12px}
  html[data-wcs-p] [data-wcs-t=msg] span{display:none}
  html[data-wcs-p] [data-wcs-t=trl]{display:grid;grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr);gap:var(--w-ec-pil);align-items:start}
  html[data-wcs-p] [data-wcs-t=trx]{align-self:start;color:var(--w-or)}
  html[data-wcs-p] [data-wcs-t=trx] svg{width:16px;height:16px}
  html[data-wcs-p] [data-wcs-t=trc]>p{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--w-doux)}
  html[data-wcs-p] [data-wcs-t=trc]>div{flex-direction:column;flex-wrap:nowrap;gap:5px}
  /* !important : le site écrit ces couleurs dans l'attribut style */
  html[data-wcs-p] [data-wcs-t=cd]{display:flex;align-items:center;gap:var(--w-ec-pil);min-width:0;padding:0;font-size:0;background:none!important;color:var(--w-texte)!important}
  html[data-wcs-p] [data-wcs-t=cd]::before{content:attr(data-wcs-rr);flex:none;width:26px;height:15px;border-radius:var(--w-r-pil);background:var(--rg);color:var(--rt);font:800 var(--w-t)/15px Inter,sans-serif;text-align:center}
  html[data-wcs-p] [data-wcs-t=cd]::after{content:attr(title);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 var(--w-t)/16px Inter,sans-serif}
  html[data-wcs-p] [data-wcs-t=acts]{display:flex;flex-wrap:nowrap;gap:32px;padding:0} /* 32 px : le site ne demande pas de confirmation après Accepter */
  html[data-wcs-p][data-wcs-g] [data-wcs-t=acts]{flex-direction:row-reverse}
  html[data-wcs-p] [data-wcs-t=acts]>button{flex:none;display:grid;place-items:center;width:48px;height:38px;padding:0;border-radius:var(--w-r-btn);background:var(--w-bouton);font-size:0}
  html[data-wcs-p] [data-wcs-t=acts]>button svg{width:20px;height:20px}
  html[data-wcs-p] [data-wcs-t=acts]>button>span{gap:0}
  html[data-wcs-p] [data-wcs-t=no]{order:-1;margin-right:auto;color:var(--w-rouge)}
  html[data-wcs-p][data-wcs-g] [data-wcs-t=no]{margin:0 0 0 auto}
  html[data-wcs-p] [data-wcs-t=ok]{color:var(--w-vert)}
  html[data-wcs-p] [data-wcs-t=back]{color:var(--w-or)}
  /* boutons du site en dégradé émeraude (page Paquets) : dorés eux aussi */
  html[data-wcs-or] main :is(a,button):is([class*="from-emerald-"],[class*="from-green-"]){background:var(--w-or);color:var(--w-fond)}
  /* ---------- 0.42 : le losange et le doré signent l'interface ---------- */
  #wcx .hd .tt b::before{content:"";display:inline-block;width:.72em;height:.72em;margin-right:.4em;background:var(--w-or);clip-path:var(--w-logo)}
  #wcx .sec .si{color:var(--w-or)}
  #wcx.lefty .fstyle:not(.fv){flex-direction:row-reverse}
  @media (prefers-reduced-motion:reduce){html[data-wcs-dk][data-wcs] :is([data-wcs-pp],[data-wcs-d],[data-wcs-s])[data-wcs-pp],html[data-wcs-dk][data-wcs][data-wcs] main [data-wcs-d][data-wcs-d][data-wcs-d],html[data-wcs-sb][data-wcs] [data-wcs-s=bar][data-wcs-s][data-wcs-s]{animation:none;transition:none}}
  @media (prefers-reduced-motion:reduce){#wcx#wcx#wcx *:not(.los),#wcx#wcx#wcx *::before,#wcx#wcx#wcx *::after,.wcx-in *{animation:none;transition:none}}
  /* ---------- 0.43 : page Marché ---------- */
  .wcx-in>.wown{position:absolute;right:6%;top:12%;display:flex;align-items:center;gap:3px;padding:2px 7px 2px 5px;border-radius:var(--w-r-pil);background:var(--w-vert);color:var(--w-fond);font:700 var(--w-t)/14px Inter,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.5)}
  html[data-wcs=marche] [data-wcs-el=tabs]{padding:0;scrollbar-width:none}
  html[data-wcs=marche] [data-wcs-el=tabs]>button{flex:none}
  html[data-wcs=marche] main select{border-radius:var(--w-r-btn)}
  html[data-wcs=marche] [data-wcs-el=vente]{position:relative;border-radius:var(--w-r-bloc);background:var(--w-panneau);border-color:var(--w-trait)}
  html[data-wcs=marche] [data-wcs-el=case]{overflow:visible;border-radius:var(--wcs-rad)}
  html[data-wcs=marche] [data-wcs-el=mise0]>:last-child{color:var(--w-texte)} /* mise de départ : personne n'a enchéri ; doré = enchère en cours */
  @media (max-width:499px){
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre2]{display:contents}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre2]>p{display:none}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre2]>h1{font-size:18px;line-height:22px}
    html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre2]>h1>svg{width:16px;height:16px}
    html[data-wcs=marche] [data-wcs-el=tabs]{margin-left:-16px;margin-right:-16px;padding:0 16px}
    html[data-wcs=marche] [data-wcs-el=tabs]~*{margin-top:12px}
    /* recherche et loupe sur une ligne, puis le tri, puis les raretés */
    html[data-wcs=marche] [data-wcs-el=msearch]{display:grid;grid-template-columns:minmax(0,1fr) var(--cible-toucher);gap:var(--w-ec-bar)}
    html[data-wcs=marche] [data-wcs-el=msearch]>:is(div,button){height:var(--cible-toucher)}
    html[data-wcs=marche] [data-wcs-el=msearch] input{height:100%}
    html[data-wcs=marche] [data-wcs-el=msearch]>select{grid-column:1/-1;height:40px;padding-top:0;padding-bottom:0}
    html[data-wcs=marche] main [data-wcs-el=go]{display:grid;place-items:center;padding:0;border-radius:var(--w-r-btn);font-size:0}
    html[data-wcs=marche] [data-wcs-el=go]>span{gap:0}
    html[data-wcs=marche] [data-wcs-el=go] svg{width:20px;height:20px}
    html[data-wcs=marche][data-wcs-g] [data-wcs-el=msearch]{grid-template-columns:var(--cible-toucher) minmax(0,1fr)}
    html[data-wcs=marche][data-wcs-g] [data-wcs-el=go]{order:-1}
    html[data-wcs=marche] [data-wcs-el=rars]{flex-wrap:nowrap;gap:var(--w-ec-pil)}
    /* cartes : 2 ou 4 de large */
    html[data-wcs=marche] [data-wcs-el=grid]{gap:10px 6px}
    html[data-wcs=marche] [data-wcs-el=vente]{width:auto;padding:8px}
    html[data-wcs=marche] [data-wcs-el=vbloc]{gap:var(--w-ec-pil)}
    html[data-wcs=marche] [data-wcs-el=case]{width:100%}
    html[data-wcs=marche] [data-wcs-el=etat]{position:absolute;z-index:1;left:14px;right:14px;top:34%;width:auto;background:var(--w-fond);box-shadow:0 0 0 1px currentColor}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el=vente]{padding:0;border:0;border-radius:var(--wcs-rad);background:none}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el=vbloc]{gap:4px}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el=etat]{left:4px;right:4px;top:28%;padding:2px 0;border-radius:7px;font-size:var(--w-t);letter-spacing:0}
    html[data-wcs=marche][style*="--wcs-n: 4"] .wcx-in>.wown{padding:2px}
    html[data-wcs=marche][style*="--wcs-n: 4"] .wcx-in>.wown>span{display:none}
    /* 0.44 : mise en pilule en haut de la carte, comme le prix dans Ma collection ; temps restant centré dessous (libellés masqués, toujours lus à voix haute) */
    html[data-wcs=marche] [data-wcs-card]>.wcx-in .pr{display:none} /* prix moyen : même place, il se confondrait avec la mise */
    html[data-wcs=marche] [data-wcs-el=vinfo]{justify-content:center}
    html[data-wcs=marche] :is([data-wcs-el^=mise],[data-wcs-el=fin])>:first-child{font-size:0;line-height:0}
    html[data-wcs=marche] :is([data-wcs-el^=mise],[data-wcs-el=fin]) svg{display:none}
    html[data-wcs=marche] [data-wcs-el=fin]{text-align:center;align-items:center}
    html[data-wcs=marche] [data-wcs-el=fin]>:last-child{font-size:var(--w-t);line-height:18px;white-space:nowrap}
    html[data-wcs=marche] [data-wcs-el^=mise]{position:absolute;z-index:1;left:50%;top:14px;transform:translateX(-50%);padding:0 9px;border-radius:var(--w-r-pil);background:color-mix(in srgb,var(--w-fond) 88%,transparent);box-shadow:inset 0 0 0 1.5px var(--w-or);pointer-events:none}
    html[data-wcs=marche] [data-wcs-el=mise0]{box-shadow:inset 0 0 0 1px var(--w-doux)}
    html[data-wcs=marche] [data-wcs-el^=mise]>:last-child{display:block;font-size:var(--w-t);line-height:22px;font-weight:700;white-space:nowrap}
    html[data-wcs=marche] [data-wcs-el^=mise]>:last-child::after{content:" W"}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el=fin]>:last-child{font-size:var(--w-t);line-height:15px}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el^=mise]{top:3px;padding:0 4px}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el=vente]:has(.shy) [data-wcs-el^=mise]{left:auto;right:4px;transform:none} /* shiny : à droite, pour ne pas couvrir son ✦ */
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el^=mise]>:last-child{font-size:var(--w-t);line-height:14px;letter-spacing:-.04em}
    html[data-wcs=marche][style*="--wcs-n: 4"] [data-wcs-el=vendeur]{display:none}
  }
  html[data-wcs-or] :is(h1,h2):not(#wcx *){font-family:var(--w-f-titre)!important} /* titres des pages du site ; !important : le site met sa police dans l'attribut style */
  /* ---------- 0.45 : révélation d'un paquet en grande carte WikiUI ; thèmes d'après les étiquettes d'un ami ---------- */
  html[data-wcs=paquet] [data-wcs-card]{height:auto;aspect-ratio:5/7}
  html[data-wcs=paquet] [data-wcs-card]:has(>.wcx-in)>:not(.wcx-in):has(>button){top:8px;right:8px}
  html[data-wcs=paquet] [data-wcs-card]:has(>:not(.wcx-in) button) .trt{margin-right:34px}
  html[data-wcs=paquet] main [data-wcs-card]:hover{transform:none}
  html[data-wcs=paquet] [data-wcs-card]:has(>:not(.wcx-in) button) .trt>.st{display:none} /* le vrai bouton favori est là */
  .wcx-in .blt{display:none} /* le toucher va à la carte du site : rien à toucher ici */
  #wcx .amb{display:flex;flex-direction:column;gap:var(--w-ec);margin-top:var(--w-ec)}
  #wcx .amb>*{margin:0}
  #wcx .amb .chip small{margin-left:6px;opacity:.7;font-size:var(--w-t)}
  /* ---------- 0.46 : fiche d'une carte du site (couche à part) ; Collection Globale ---------- */
  html[data-wcs-fi] [data-wcs-f=panel]{--color-accent:var(--w-or);--color-accent-foreground:var(--w-fond);--color-background:var(--w-fond);--color-surface:var(--w-panneau);--color-surface-light:var(--w-bouton);--color-border:var(--w-trait);--color-foreground:var(--w-texte);background:var(--w-fond);color:var(--w-texte)}
  html[data-wcs-fi] [data-wcs-f=panel] input,html[data-wcs-fi] [data-wcs-f=panel] textarea{border-radius:var(--w-r-btn)}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=x]{border-radius:var(--w-r-btn);background:var(--w-rouge-14);color:var(--w-rouge)}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=tabs]{gap:var(--w-ec-pil);padding:0;border:0;background:none}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=tabs]>button{height:30px;padding:0 11px;border-radius:var(--w-r-pil);background:var(--w-panneau);color:var(--w-doux);font-size:var(--w-t);font-weight:600}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=tabs]>[aria-selected=true]{background:var(--w-panneau);color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  html[data-wcs-fi] [data-wcs-f=cadre]:not([aria-selected=true]),html[data-wcs-fi] [data-wcs-f=panel] section[aria-label="Cadre de la carte"]{display:none} /* cadres du site masqués ; déjà ouvert quand on rallume WikiUI : l'onglet reste, on en sort */
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]{--fw:288px;flex:none;width:var(--fw);height:calc(var(--fw)*1.4)} /* hauteur écrite : avec aspect-ratio, Safari donne 0 à une case dont tout le contenu est en position absolue */
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:hover{transform:none}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:has(>.wcx-in)>:not(.wcx-in):has(>button){top:8px;right:8px}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card] button svg{width:22px;height:22px}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:has(>:not(.wcx-in) button) .trt{margin-right:34px}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:has(>:not(.wcx-in) button) .trt>.st{display:none}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]>.wcx-in .pr{display:inline-flex}
  /* 0.47 : fiche d'une de mes cartes, nos barres sous la carte */
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=vu]{display:none}
  html[data-wcs-fi] [data-wcs-f=panel][data-wcs-fm] h2{display:none}
  @media (min-width:768px){html[data-wcs-fi] [data-wcs-f=panel] :has(>[data-wcs-f=carte]):has(>.wcx-fi){flex-wrap:wrap}html[data-wcs-fi] [data-wcs-f=panel][data-wcs-fm] :has(>[data-wcs-f=carte])>.wcx-fi{order:3}} /* carte et textes côte à côte, nos barres dessous */
  html[data-wcs-fi] [data-wcs-f=panel] .wcx-fi{order:1;flex:none;min-width:0;width:100%}
  html[data-wcs-fi] [data-wcs-f=panel] .wcx-fi~*,html[data-wcs-fi] [data-wcs-f=panel] :has(>.wcx-fi)>:not([data-wcs-f=carte],.wcx-fi){order:2}
  .wcx-in.wcx-fi,.wcx-in.wcx-fi *{pointer-events:auto}
  .wcx-in.wcx-fi .ebi,.wcx-in.wcx-fi .ebi *,.wcx-in.wcx-fi .eb>:not(.pst){pointer-events:none}
  #wcx.wcx-fi>:first-child{margin-top:0}
  #wcx.wcx-fi>.fe:first-child{margin-top:20px}
  /* ---------- 0.49 : barre du bas (13-barre.js), le vrai bloc de recherche et de filtres du site, rangé en dernier et collé en bas ---------- */
  @media (max-width:499px){
    html[data-wcs-dk] [data-wcs-d=page][data-wcs-d][data-wcs-d]{display:flex;flex-direction:column;box-sizing:border-box;min-height:var(--wcs-dh,0px);padding-bottom:8px}
    html[data-wcs-dk][data-wcs=echange] [data-wcs-d=page][data-wcs-d][data-wcs-d]{padding-bottom:0}
    html[data-wcs-dk] [data-wcs-d=page]>*{flex:none;min-width:0}
    html[data-wcs-dk] [data-wcs-d=page]::after{content:"";order:80;flex:none;height:14px}
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=dock][data-wcs-d]{order:90;position:sticky;bottom:var(--wcs-db,80px);z-index:45;display:flex;flex-flow:row wrap;align-items:center;gap:var(--w-ec-bar);margin:auto -4px 0;padding:8px;border-radius:var(--w-r-bloc);background:none;box-shadow:none;animation:none}
    html[data-wcs-dk][data-wcs-g] [data-wcs-d=dock][data-wcs-d]{flex-direction:row-reverse}
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=row][data-wcs-d]{display:contents}
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=dock] :is([data-wcs-d=opt],[data-wcs-d=wb]),html[data-wcs-dk] [data-wcs-d=dock]>:not([data-wcs-d],.wcx-in){order:1;flex:1 1 100%;min-width:0;margin:0}
    html[data-wcs-dk=""][data-wcs]:not([data-wcs-bo]) [data-wcs-d=dock] [data-wcs-d=opt]{display:none}
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=dock] [data-wcs-d=q]{order:8;flex:1 1 0;width:auto;min-width:0;height:var(--cible-toucher);margin:0}
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=q]:not(input)>input{width:100%;height:var(--cible-toucher)}
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=dock] :is(input[data-wcs-d=q],[data-wcs-d=q]>input){padding-top:0;padding-bottom:0;background:var(--w-fond);border-color:var(--w-trait);color:var(--w-texte);font-size:16px;text-overflow:ellipsis} /* 16 px : en dessous, l'iPhone zoome la page quand on touche le champ */
    html[data-wcs-dk=""][data-wcs] [data-wcs-d=dock] [data-wcs-d=q] ::placeholder,html[data-wcs-dk=""][data-wcs] [data-wcs-d=dock] [data-wcs-d=q]::placeholder{font-size:14px;color:var(--w-doux)}
    html[data-wcs-dk=""][data-wcs] main [data-wcs-d=dock] [data-wcs-d=go]{order:9;flex:none;position:relative;width:var(--cible-toucher);height:var(--cible-toucher);margin:0;padding:0;border-radius:var(--w-r-btn);font-size:0}
    html[data-wcs-dk=""][data-wcs] main [data-wcs-d=dock] [data-wcs-d=go]:disabled{display:none} /* rien à chercher : le champ prend la place */
    html[data-wcs-dk] [data-wcs-d=go]>*{display:none}
    html[data-wcs-dk] [data-wcs-d=go]::before{content:"";position:absolute;inset:12px;background:currentColor;-webkit-mask:var(--ti) center/contain no-repeat;mask:var(--ti) center/contain no-repeat;--ti:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23000%27 stroke-width=%272.4%27 stroke-linecap=%27round%27%3E%3Ccircle cx=%2711%27 cy=%2711%27 r=%277%27/%3E%3Cpath d=%27M16.5 16.5L21 21%27/%3E%3C/svg%3E")}
    html[data-wcs-dk] [data-wcs-d=dock] [data-wcs-el=rars],html[data-wcs-dk] [data-wcs-d=dock] :has(>[data-wcs-r]){display:flex;flex-wrap:nowrap;gap:var(--w-ec-pil)}
    html[data-wcs-dk] [data-wcs-d=dock] :has(>[data-wcs-el=wish]){flex-wrap:wrap}
    html[data-wcs-dk] [data-wcs-d=dock] [data-wcs-el=wish]{flex:1 1 100%;justify-content:center;min-height:34px;border-radius:var(--w-r-pil)}
    html[data-wcs-dk] main [data-wcs-d=dock] [data-wcs-el=wish][class*=opacity-70]{background:var(--w-bouton)}
    html[data-wcs-dk] [data-wcs-d=page]>.card-frame+*+*{margin-top:12px}
    html[data-wcs-dk][data-wcs] [data-wcs-d=dock] [data-wcs-r][class*=opacity-50]{background:var(--w-bouton)!important}
    html[data-wcs-dk][data-wcs] [data-wcs-d=dock] [data-wcs-r]{min-height:34px}
    html[data-wcs-dk][data-wcs] [data-wcs-d=dock] select{width:100%;height:42px;background-color:var(--w-bouton)}
    html[data-wcs-dk][data-wcs] [data-wcs-d=dock] [data-wcs-d=menu]{top:auto;bottom:calc(100% + 6px);max-height:min(46vh,340px);overflow-y:auto} /* la liste s'ouvre vers le haut */
    html[data-wcs-dk=""][data-wcs] main [data-wcs-d=sel][data-wcs-d]{order:95;flex:none;position:sticky;top:auto;bottom:calc(var(--wcs-db,80px) + 8px);z-index:46;align-self:flex-end;width:var(--cible-toucher);height:var(--cible-toucher);margin:-52px 56px 8px 0;border-radius:var(--w-r-btn);background:var(--w-bouton);color:var(--w-texte);box-shadow:none}
    html[data-wcs-dk=""][data-wcs][data-wcs-g] main [data-wcs-d=sel][data-wcs-d]{align-self:flex-start;margin:-52px 0 8px 56px}
    html[data-wcs-dk][data-wcs] [data-wcs-el=pagerb]{padding:0}
    /* liste d'étiquettes ou de tri du site : au-dessus de la barre, en pilules (dockListe) ; !important : le site écrit sa place dans le style de la liste */
    html[data-wcs-dk] [data-wcs-ls]{position:fixed!important;top:auto!important;bottom:var(--wcs-lb,200px)!important;left:12px!important;width:calc(100vw - 24px)!important;z-index:47!important;display:flex;flex-wrap:wrap;align-content:flex-start;gap:var(--w-ec-pil);box-sizing:border-box;margin:0;padding:12px;max-height:min(46vh,340px)!important;overflow-y:auto;list-style:none;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
    html[data-wcs-dk]:not([data-wcs-bo]) [data-wcs-ls]{display:none}
    html[data-wcs-dk][data-wcs] [data-wcs-ls]>li{flex:none;max-width:100%;margin:0;padding:0}
    html[data-wcs-dk][data-wcs] [data-wcs-ls] [role=option]{width:auto;max-width:100%;min-height:34px;padding:5px 12px;border:1px solid var(--w-trait);border-radius:var(--w-r-pil);background:var(--w-bouton);color:var(--w-texte);font-size:var(--w-t);font-weight:600}
    html[data-wcs-dk][data-wcs] [data-wcs-ls] [role=option][aria-selected=true]{background:var(--w-bouton);border-color:var(--w-or);color:var(--w-or)}
    /* barre fixe à l'écran : elle ne suit ni le glissement de la page ni le rebond (dockFix) */
    html[data-wcs-fx] [data-wcs-nt]{transform:none!important;will-change:auto!important;animation:none}
    html[data-wcs-fx] [data-wcs-nt=pull]{position:relative;top:var(--wcs-pull,0px);transition:var(--wcs-pullt,none)!important}
    html[data-wcs-fx=""][data-wcs-dk=""][data-wcs] [data-wcs-d=dock][data-wcs-d]{position:fixed;left:12px;right:12px;margin:0}
    html[data-wcs-fx] [data-wcs-d=page]::after{height:84px} /* place de la barre en fin de page */
    html[data-wcs-fx=""][data-wcs-dk=""][data-wcs] main [data-wcs-d=sel][data-wcs-d]{position:fixed;right:72px;margin:0}
    html[data-wcs-fx=""][data-wcs-dk=""][data-wcs][data-wcs-g] main [data-wcs-d=sel][data-wcs-d]{right:auto;left:72px;margin:0}
    /* barre sur une ligne : ‹ 1 / 207 ›, loupe, ☑, ☰ (dockPages, dockQ) ; la rangée des pages est celle du site */
    html[data-wcs-fx][data-wcs] [data-wcs-pp=non]{display:none}
    html[data-wcs-fx=""][data-wcs-dk=""][data-wcs] [data-wcs-pp=bas]{position:fixed;left:20px;right:176px;bottom:calc(var(--wcs-db,80px) + 8px);z-index:46;height:var(--cible-toucher);gap:0;margin:0;padding:0}
    html[data-wcs-fx=""][data-wcs-dk=""][data-wcs][data-wcs-g] [data-wcs-pp=bas]{left:176px;right:20px}
    html[data-wcs-fx][data-wcs] main [data-wcs-pp=bas]>:is([data-wcs-el=prev],[data-wcs-el=next]){width:var(--cible-toucher);height:var(--cible-toucher);background:var(--w-bouton)}
    html[data-wcs-fx][data-wcs] [data-wcs-pp=bas]>:is([data-wcs-el=prev],[data-wcs-el=next])::before{line-height:40px}
    html[data-wcs-fx][data-wcs] [data-wcs-pp=bas]>[data-wcs-np]{flex:1;display:flex;align-items:center;justify-content:center;min-width:0;height:var(--cible-toucher);padding:0;background:none;color:var(--w-texte);font-size:0}
    html[data-wcs-fx][data-wcs] [data-wcs-np]::after{content:attr(data-wcs-np);font:600 14px Inter,sans-serif}
    /* la Navbar change d'état : ce qui s'efface perd sa largeur ou fond, ses voisins glissent */
    html[data-wcs-dk][data-wcs] :is([data-wcs-pp=bas],main [data-wcs-d=sel][data-wcs-d]){transition:left .24s ease,right .24s ease,opacity .16s ease,visibility .16s}
    html[data-wcs-pg][data-wcs-dk][data-wcs] [data-wcs-d=dock] [data-wcs-d=q]{transition:width .24s ease,margin .24s ease,opacity .16s ease,visibility .16s}
    html[data-wcs-dk]:is([data-wcs-pg][data-wcs-q],[data-wcs-ov]):not([data-wcs-sb])[data-wcs] main [data-wcs-d=sel][data-wcs-d],html[data-wcs-pg][data-wcs-q][data-wcs-dk][data-wcs] [data-wcs-pp=bas]{opacity:0;visibility:hidden}
    html[data-wcs-ov][data-wcs-fx=""][data-wcs-dk=""][data-wcs] [data-wcs-pp=bas]{right:72px}
    html[data-wcs-ov][data-wcs-fx=""][data-wcs-dk=""][data-wcs][data-wcs-g] [data-wcs-pp=bas]{left:72px;right:20px}
    html[data-wcs-dk]:is([data-wcs-pg][data-wcs-q],[data-wcs-ov]) #wcx.wcx-dk[data-sel]{width:var(--cible-toucher)}
    html[data-wcs-pg][data-wcs-q][data-wcs-dk=""][data-wcs] [data-wcs-d=dock] [data-wcs-d=q][data-wcs-d]{flex:none;width:calc(100% - 52px)}
    html[data-wcs-pg][data-wcs-q][data-wcs-dk=""][data-wcs] [data-wcs-d=dock]:has([data-wcs-d=go]:not(:disabled)) [data-wcs-d=q][data-wcs-d]{width:calc(100% - 104px)}
    html[data-wcs-pg][data-wcs-ov][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) [data-wcs-d=dock][data-wcs-d] [data-wcs-d=q][data-wcs-d]{width:0;min-width:0;margin-inline:-4px;overflow:hidden;opacity:0;visibility:hidden}
    html[data-wcs-pg][data-wcs-dk=""][data-wcs] [data-wcs-d=dock][data-wcs-d]{justify-content:flex-end}
    html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) [data-wcs-d=dock] [data-wcs-d=q][data-wcs-d]{flex:none;width:var(--cible-toucher)}
    html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) [data-wcs-d=dock][data-wcs-d] :is(input[data-wcs-d=q],[data-wcs-d=q]>input){padding:0;border-color:transparent;border-radius:var(--w-r-btn);background:var(--w-bouton) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23F2EFE8%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Ccircle cx=%2711%27 cy=%2711%27 r=%277%27/%3E%3Cpath d=%27M20 20l-4-4%27/%3E%3C/svg%3E") center/20px no-repeat;color:transparent;text-indent:60px;cursor:pointer}
    html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q])[data-wcs-qa] [data-wcs-d=dock][data-wcs-d] :is(input[data-wcs-d=q],[data-wcs-d=q]>input){background:var(--w-bouton) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23F5B544%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Ccircle cx=%2711%27 cy=%2711%27 r=%277%27/%3E%3Cpath d=%27M20 20l-4-4%27/%3E%3C/svg%3E") center/20px no-repeat;box-shadow:inset 0 0 0 1.5px var(--w-or)}
    html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) [data-wcs-d=dock][data-wcs-d] [data-wcs-d=q]::placeholder,html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) [data-wcs-d=dock][data-wcs-d] [data-wcs-d=q] ::placeholder{color:transparent}
    html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) [data-wcs-d=dock] [data-wcs-d=q]>:not(input),html[data-wcs-pg][data-wcs-dk=""][data-wcs]:not([data-wcs-q]) main [data-wcs-d=dock] [data-wcs-d=go][data-wcs-d]{display:none}
    html[data-wcs-ow][data-wcs-dk=""][data-wcs] [data-wcs-d=dock] [data-wcs-d=opt][data-wcs-d]{display:none} /* Collection : nos filtres, dans le panneau */
  }
  /* ---------- 0.50 : vues de WikiUI dans la Collection du site (13-vues.js) ---------- */
  @media (max-width:499px){
    /* en-tête : un seul bloc uni sur toute la largeur, collé en haut ; il remplace le titre du site (gardé pour la lecture à voix haute) */
    html[data-wcs-en][data-wcs-dk][data-wcs=collection] [data-wcs-el=titre]>h1{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
    html[data-wcs] [data-wcs-d=page]>.wcx-vw,html[data-wcs-tt] [data-wcs-tp]>.wcx-tt{order:-2;position:sticky;top:0;z-index:30;margin:calc(-1*var(--wcs-ht,72px)) var(--wcs-hr,-16px) 0 var(--wcs-hl,-16px);padding-top:var(--wcs-hp,48px);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
    html[data-wcs] [data-wcs-d=page]>.wcx-vw::before,html[data-wcs-tt] [data-wcs-tp]>.wcx-tt::before{content:"";position:absolute;left:0;right:0;bottom:100%;height:60vh;background:var(--w-fond)} /* page tirée vers le bas : le bloc continue au-dessus */
    /* fixé à l'écran (13-entete.js, topFixe) : le contenu passe dessous, la page tirée descend sans lui */
    html[data-wcs-tf] [data-wcs-tq]>#wcx.wcx-in.wcx-in:is(.wcx-tt,.wcx-vw){position:fixed;inset:var(--wcs-f0,0px) var(--wcs-f2,0px) auto var(--wcs-f1,0px);margin:0}
    html[data-wcs-tf] [data-wcs-jk][data-wcs-jk][data-wcs-jk]{z-index:29!important;translate:0 var(--wcs-fh,120px)} /* carte « joker » du site : sort de sous l'en-tête */
    html[data-wcs-tf] [data-wcs-jz][data-wcs-jz]{z-index:29!important}
    html[data-wcs-tf] [data-wcs-jk="0"]{visibility:hidden}
    html[data-wcs-tf] [data-wcs-tq][data-wcs-tq]::before{content:"";order:-2;flex:none;display:block;height:calc(var(--wcs-fh,120px) - var(--wcs-ht,72px))}
    html[data-wcs-tf][data-wcs-tt] [data-wcs-tq]>[data-wcs-tb][data-wcs-tb][data-wcs-tb][data-wcs-tb]{position:fixed;top:calc(var(--wcs-f0,0px) + var(--wcs-fh,120px) - var(--cible-toucher));left:var(--wcs-f1,0px);right:var(--wcs-f2,0px);margin:0}
    html[data-wcs-en][data-wcs] [data-wcs-el=grid]{margin-top:4px}
    html[data-wcs-wg] [data-wcs-gf]{display:none}
  }
  #wcx.wcx-gb{display:contents}
  .bgrp{grid-column:1/-1;box-sizing:border-box;width:100%;height:40px;display:flex;align-items:center;gap:8px;margin:0;padding:0 12px;border:1px solid var(--w-trait);border-radius:var(--w-r-bande);background:var(--w-panneau);color:var(--w-texte);font:600 15px var(--w-f-titre);text-align:left}
  .bgrp small{font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  .bgrp svg{width:20px;height:20px;margin-left:auto;color:var(--w-or);transition:transform .15s}
  .bgrp.f svg{transform:rotate(-90deg)}
  #wcx:is(.wcx-vw,.wcx-tt) .hd{padding:0 16px 6px}
  #wcx.wcx-vw .views{padding:2px 16px 10px;overscroll-behavior:auto}
  #wcx.wcx-vw,#wcx.wcx-vw *,#wcx.wcx-gb *,#wcx.wcx-al,#wcx.wcx-al *,#wcx.wcx-dc,#wcx.wcx-dc *{pointer-events:auto}
  #wcx.wcx-al{position:absolute;left:0;right:0;bottom:calc(100% + 6px);display:flex;flex-direction:column;box-sizing:border-box;max-height:min(52vh,380px);padding:12px;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
  html:not([data-wcs-al]) #wcx.wcx-in.wcx-al{display:none}
  #wcx.wcx-al .hrow{display:flex;align-items:center;justify-content:space-between;margin:0 0 8px}
  #wcx.wcx-al h4{margin:0;font:700 16px var(--w-f-titre);color:var(--w-texte)}
  #wcx.wcx-al .row{flex:1;min-height:0;overflow-y:auto}
  #wcx.wcx-al .chip small{margin-left:6px;font-size:var(--w-t);color:var(--w-doux)}
  #wcx.wcx-al .sm{margin:8px 0 0}
  html[data-wcs-dk] #wcx.wcx-dc{order:3;flex:1 1 100%;display:flex;align-items:center;gap:12px;margin:0;font:600 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  html[data-wcs-dk]:not([data-wcs-bo]) #wcx.wcx-in.wcx-dc{display:none}
  #wcx .pflo .dens button,#wcx.wcx-dc .dens button{flex:1;display:grid;place-items:center;min-height:40px;border-radius:var(--w-r-pil);box-shadow:inset 0 0 0 1px var(--w-trait)}
  #wcx .pflo .dens button.on,#wcx.wcx-dc .dens button.on{box-shadow:inset 0 0 0 1.5px var(--w-or)}
  #wcx .pflo .dens{gap:var(--w-ec-pil)}
  #wcx.wcx-dc span{flex:none}
  #wcx.wcx-dc .dens{flex:1;margin:0}
  /* panneau flottant : largeur de la barre, 6 px au-dessus */
  #wcx .app.solo .sheet.pflo{left:12px;right:12px;bottom:max(var(--wcs-lb,130px),calc(var(--kb,0px) + 8px));max-height:min(66vh,540px);border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
  #wcx .app.solo .pflo~*,#wcx .app.solo .sheetwrap>.scrim{background:color-mix(in srgb,var(--w-fond) 30%,transparent)}
  #wcx .pflo .shead{justify-content:flex-start;padding:12px 12px 6px;border:0}
  #wcx .pflo .shead b{font:700 16px var(--w-f-titre)}
  #wcx .pflo .shead .ic{color:var(--w-or)}
  #wcx .pflo .sg{display:inline-flex;margin-left:auto;padding:2px;border-radius:var(--w-r-pil);background:var(--w-fond);box-shadow:inset 0 0 0 1px var(--w-trait)}
  #wcx .pflo .sg button{margin:0;padding:7px 12px;border:0;border-radius:var(--w-r-pil);background:none;color:var(--w-texte);font:600 var(--w-t) Inter,sans-serif}
  #wcx .pflo .sg .on{color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  #wcx .pflo .sg .non{color:var(--w-rouge);box-shadow:inset 0 0 0 1.5px var(--w-rouge)}
  #wcx .pflo .sbody{padding:0 12px 12px}
  #wcx .pflo .sbody>.row{margin-top:8px}
  #wcx .pflo h4{font:600 var(--w-t) Inter,sans-serif;letter-spacing:0;text-transform:none}
  #wcx .pflo .chip.li{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px}
  #wcx .pflo .chip.li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #wcx .pflo .chip.li svg{flex:none;width:16px;height:16px;transform:rotate(180deg)}
  #wcx .pflo .chip.non{border-color:var(--w-rouge);color:var(--w-rouge)}
  #wcx .sheet .row.rl.ex .chip.on{border-color:var(--w-rouge);color:var(--w-rouge);text-decoration:line-through}
  #wcx .pflo .sfoot{flex-wrap:nowrap;padding:10px 12px 12px;background:none}
  #wcx .pflo .sfoot .btn{flex:1;min-width:0;height:var(--cible-toucher);padding:0 8px;white-space:nowrap}
  #wcx .pflo .sfoot .ic{width:var(--cible-toucher);height:var(--cible-toucher);flex:none}
  #wcx.wcx-vw .chip small{margin-left:6px;font-size:var(--w-t);color:var(--w-doux)}
  #wcx.wcx-vw .chip.on small{color:inherit}
  #wcx.att{opacity:.45;pointer-events:none}
  #wcx .app.solo{background:none}
  .wkp{position:absolute;z-index:2;left:0;right:0;top:30%;margin:0 auto;width:max-content;max-width:100%;padding:2px 7px;border-radius:var(--w-r-pil);background:color-mix(in srgb,var(--w-fond) 86%,transparent);color:var(--w-rouge);font:700 var(--w-t)/16px Inter,sans-serif;white-space:nowrap;overflow:hidden}
  .wkp.k{color:var(--w-vert)}
  html[data-wcs-dk] #wcx.wcx-dk{order:10;flex:none;width:var(--cible-toucher);margin:0;justify-content:flex-end}
  html[data-wcs-dk] #wcx.wcx-dk[data-sel]{width:96px}
  html[data-wcs-dk] #wcx.wcx-dk{transition:width .24s ease}
  #wcx.wcx-dk .ic{position:relative}
  #wcx.wcx-dk .ic i{position:absolute;inset:0;display:grid;place-items:center;transition:opacity .16s ease,transform .24s ease}
  #wcx.wcx-dk:not([data-x]) .ic i+i,#wcx.wcx-dk[data-x] .ic i:first-child{opacity:0;transform:rotate(90deg)}
  #wcx.wcx-dk[data-x] .ic i:first-child{transform:rotate(-90deg)}
  html[data-wcs-dk] #wcx.wcx-dk.lefty{justify-content:flex-start}
  html[data-wcs-dk] #wcx.wcx-dk .ic,html[data-wcs-dk] #wcx.wcx-dk .ic *{pointer-events:auto}
  #wcx.wcx-dk .ic{width:var(--cible-toucher);height:var(--cible-toucher);background:var(--w-bouton);color:var(--w-texte)}
  #wcx.wcx-dk .ic.on{color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
  #wcx .wrl{display:flex;flex-direction:column;gap:var(--w-ec-bar);margin:8px 0 12px}
  #wcx .wrl>div{display:flex;align-items:center;justify-content:space-between;gap:10px}
  #wcx .wrl span{display:flex;flex-direction:column;min-width:0}
  #wcx .wrl small{color:var(--w-doux);font-size:var(--w-t)}
  #wcx .wrl .btn{flex:none}
  #wcx.wcx-fi [data-a=fecol]{display:none} /* ici, tout est sous la carte */
  #wcx.wcx-fi .facts .ib,#wcx.wcx-fi .chip,#wcx.wcx-fi .finfo{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
  #wcx.wcx-fi .facts .pw.lp{background:var(--w-or);color:var(--w-fond)}
  /* onglets du site : masqués dans la fiche (₩, appui long = Marché) ; dans Marché, « ‹ Carte » pour revenir */
  html[data-wcs-fi] [data-wcs-f=panel][data-wcs-fm]:not([data-wcs-mk]) [data-wcs-f=tabs]:not(:has(>[data-wcs-f=cadre][aria-selected=true]))>:not([data-wcs-pose]){display:none}
  html[data-wcs-fi] [data-wcs-f=panel][data-wcs-fm]:not([data-wcs-mk]) [data-wcs-f=tabs]:has(>[data-wcs-pose]){height:0;border:0;padding:0}
  html[data-wcs-fi] [data-wcs-f=panel][data-wcs-fm] [data-wcs-f=tabs]:not(:has(>[data-wcs-f=cadre][aria-selected=true]))>[data-wcs-f=det]{display:none}
  html[data-wcs-fi] [data-wcs-f=panel]:not([data-wcs-fc]) [data-wcs-f=mk]{display:none}
  html[data-wcs-fi] [data-wcs-f=panel]:not([data-wcs-fc]) [data-wcs-f=det]{font-size:0}
  html[data-wcs-fi] [data-wcs-f=panel]:not([data-wcs-fc]) [data-wcs-f=det]::before{content:"‹  Carte";font-size:var(--w-t)}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-pose][data-wcs-pose][data-wcs-pose][data-wcs-pose],html[data-wcs-ec] [data-wcs-ep=page] [data-wcs-pose][data-wcs-pose][data-wcs-pose][data-wcs-pose]{position:absolute;inset:auto;left:var(--px);top:var(--py);width:var(--pw);height:var(--ph);min-width:0;max-width:var(--pw);margin:0;padding:0;z-index:50;opacity:0;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:manipulation}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-pose][data-wcs-pose]>button{width:100%;height:100%;opacity:0}
  html[data-wcs-fi] [data-wcs-f=panel][data-wcs-ed]>[data-wcs-f=x]{visibility:hidden} /* pendant la personnalisation, il couvrirait nos pastilles */
  html[data-wcs-fi] [data-wcs-f=panel]{overflow-x:hidden} /* jamais de défilement de côté */
  #wcx .facts .sell{color:var(--w-or);background:var(--w-bouton)}
  #wcx.wcx-fi .facts [data-no]{opacity:.4}
  #wcx.wcx-fi .facts .rcy{display:flex;align-items:center;justify-content:center;gap:3px}
  #wcx.wcx-fi .facts .rcy small{font:700 var(--w-t) Inter,sans-serif;color:var(--w-or)}
  /* boutons du site gardés à leur place quand ils ne sont pas dans la barre : même style que les nôtres */
  html[data-wcs-fi] [data-wcs-f=panel] :is([data-wcs-f=sell],[data-wcs-f=disc]):not([data-wcs-pose]){min-height:var(--cible-toucher);border-radius:var(--w-r-act);border:0;background:var(--w-bouton);color:var(--w-or)}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=disc]:not([data-wcs-pose]){border-color:var(--w-rouge-35);background:var(--w-rouge-14);color:var(--w-rouge)}
  /* ★ ajoutée à la barre : la vraie étoile est posée dessus, la carte en garde le dessin */
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:has(>[data-wcs-pose]){overflow:visible;z-index:3}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:has(>[data-wcs-pose])>:not(.wcx-in,[data-wcs-pose]){display:none}
  .wst0{display:none;position:absolute;right:8px;top:8px;color:var(--w-or)}
  html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]:has(>[data-wcs-pose]) .wst0{display:block}
  html[data-wcs-fi] [data-wcs-f=panel][data-wcs-fm] [data-wcs-card]:has(>[data-wcs-pose] button) .trt>.st{display:inline-flex}
  #wcx .pkcol .fok{align-self:center;margin:0;padding:0 7px;height:22px;font-size:var(--w-t)}
  /* téléphone : le vrai bouton Fermer du site, fixe en bas côté pouce ; la fiche devient une grille où il occupe toute la hauteur du contenu, sinon il ne collerait pas en bas (sticky) quand on fait défiler */
  @media (max-width:767px){
    html[data-wcs-fi] [data-wcs-f=panel]{display:grid;grid-template:repeat(7,auto) minmax(58px,1fr)/minmax(0,1fr) 0;gap:0}
    html[data-wcs-fi] [data-wcs-f=panel][data-wcs-lf]{grid-template-columns:0 minmax(0,1fr)}
    html[data-wcs-fi] [data-wcs-f=panel]>*{grid-column:1;min-width:0}
    html[data-wcs-fi] [data-wcs-f=panel][data-wcs-lf]>*{grid-column:2}
    html[data-wcs-fi] [data-wcs-f=panel]>.absolute:not([data-wcs-f=x]){grid-column:auto}
    html[data-wcs-fi] [data-wcs-f=panel]>[data-wcs-f=x]{position:sticky;inset:auto;bottom:calc(6px + env(safe-area-inset-bottom));grid-area:1/2/-1/3;align-self:end;justify-self:end;margin:0 -10px 0 0;width:52px;height:52px;z-index:60;display:flex;align-items:center;justify-content:center;border-radius:var(--w-r-act);background:var(--w-bouton);color:var(--w-texte);box-shadow:inset 0 0 0 1px var(--w-trait),var(--w-ombre)}
    html[data-wcs-fi] [data-wcs-f=panel][data-wcs-lf]>[data-wcs-f=x]{grid-column:1;justify-self:start;margin:0 0 0 -10px}
    html[data-wcs-fi] [data-wcs-f=panel]>[data-wcs-f=x]>*{display:none}
    html[data-wcs-fi] [data-wcs-f=panel]>[data-wcs-f=x]{font-size:0}
    html[data-wcs-fi] [data-wcs-f=panel]>[data-wcs-f=x]::before{content:"";width:22px;height:22px;background:currentColor;-webkit-mask:var(--w-croix) center/contain no-repeat;mask:var(--w-croix) center/contain no-repeat}
  }
  html[data-wcs=collection] main [data-wcs-el=wish]{height:28px;opacity:1}
  .wcx-in>.wam{position:absolute;left:6%;max-width:88%;bottom:21%;display:flex;align-items:center;gap:3px;padding:2px 7px 2px 5px;border-radius:var(--w-r-pil);background:color-mix(in srgb,var(--w-fond) 88%,transparent);color:var(--w-texte);font:600 var(--w-t)/14px Inter,sans-serif}
  .wcx-in>.wam>svg{flex:none}
  .wcx-in>.wam>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  @media (max-width:499px){
    html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-card]{--fw:min(288px,100vw - 116px)} /* place des colonnes de chaque côté */
    html[data-wcs-fi] [data-wcs-f=panel] [data-wcs-f=carte]{padding:0;margin-top:-30px;display:flex;justify-content:center}
    html[data-wcs-fi] [data-wcs-f=panel] :has(>[data-wcs-f=carte]){gap:10px}
    html[data-wcs-fi] [data-wcs-f=panel] :has(>h2){flex-wrap:wrap}
    html[data-wcs-fi] [data-wcs-f=panel] h2{flex:1 0 100%} /* titre sur sa ligne, onglets dessous */
    html[data-wcs=collection][style*="--wcs-n: 4"] .wcx-in>.wown{padding:2px}
    html[data-wcs=collection][style*="--wcs-n: 4"] .wcx-in>.wown>span{display:none}
    html[data-wcs][style*="--wcs-n: 4"] .wcx-in>.wam{gap:2px;padding:1px 5px 1px 3px;font-size:var(--w-t);line-height:12px}
  }
  /* ---------- 0.51 ---------- */
  #wcx .ic>svg{display:block}
  #wcx .ib.star svg{width:22px;height:22px}
  #wcx .ib.rcy svg{width:22px;height:22px}
  /* ✕ de nos écrans : en bas, côté pouce, comme dans les fenêtres du site */
  #wcx .ic.xb{position:absolute;z-index:6;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));width:52px;height:52px;border-radius:var(--w-r-act);background:var(--w-bouton);color:var(--w-texte);box-shadow:inset 0 0 0 1px var(--w-trait),var(--w-ombre)}
  #wcx.lefty .ic.xb{right:auto;left:12px}
  #wcx .prof>.dbody{padding-bottom:calc(80px + env(safe-area-inset-bottom))}
  /* ◈ devant les titres des pages du site */
  html:is([data-wcs=collection],[data-wcs=marche]) :is([data-wcs-el=titre],[data-wcs-el=titre2])>h1::before,html[data-wcs-p] [data-wcs-t=h1]::before{content:"";display:inline-block;width:.72em;height:.72em;margin-right:.4em;background:var(--w-or);clip-path:var(--w-logo)}
  html:is([data-wcs=collection],[data-wcs=marche]) [data-wcs-el=titre2]>h1>svg{display:none}
  /* rubriques dans la page Paramètres (13-parametres.js) : les nôtres d'abord, puis celles du site par ordre d'usage */
  html[data-wcs-p=settings] [data-wcs-t=sets]{display:flex;flex-direction:column}
  html[data-wcs-p=settings] [data-wcs-t=sets]>*{flex:none}
  html[data-wcs-p=settings] [data-wcs-t=sets]>.wcx-set{order:1}
  html[data-wcs-p=settings] [data-wcs-t=pref]{order:2}
  html[data-wcs-p=settings] [data-wcs-t=sens]{order:3}
  html[data-wcs-p=settings] [data-wcs-t=compte]{order:4}
  html[data-wcs-p=settings] [data-wcs-t=aide]{order:5}
  html[data-wcs-p=settings] [data-wcs-t=boutique]{order:6}
  html[data-wcs-p=settings] [data-wcs-t=apres]{order:7}
  html[data-wcs-p=settings] [data-wcs-t=sets]>:is(section,.wcx-set){margin-top:16px;margin-bottom:0}
  html[data-wcs-p=settings] [data-wcs-t=sets]>section{border-radius:var(--w-r-bloc);border-color:var(--w-trait)}
  #wcx.wcx-set,#wcx.wcx-set *{pointer-events:auto}
  #wcx.wcx-set{font:14px/1.35 Inter,system-ui,-apple-system,sans-serif;color:var(--w-texte)}
  #wcx.wcx-set .design{position:static;display:block;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-fond)}
  @media (max-width:499px){ /* la barre du site reste à portée sous le voile : ‹ › et ✕ */
    #wcx .app.solo:has(.pflo),#wcx .app.solo .sheetwrap:has(.pflo){pointer-events:none}
    #wcx .app.solo .sheetwrap:has(.pflo)>*{pointer-events:auto}
    #wcx .app.solo .sheetwrap:has(.pflo)>.scrim:first-child{--h:calc(100% - var(--wcs-lb,130px) + 6px);--b:calc(100% - var(--wcs-lb,130px) + 66px);clip-path:polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,12px var(--h),12px var(--b),calc(100% - 12px) var(--b),calc(100% - 12px) var(--h),12px var(--h),0 0)}
    #wcx .pflo .pfx{display:none}
  }
  #wcx.wcx-set .design>.dbody{overflow:visible;padding:14px}
  #wcx.wcx-set .seth{margin:0 0 6px;font:700 16px var(--w-f-titre);color:var(--w-texte)}
  #wcx.wcx-set .seth::before{content:"";display:inline-block;width:.72em;height:.72em;margin-right:.4em;background:var(--w-or);clip-path:var(--w-logo)}
  #wcx.wcx-set .psync{margin-top:12px}
  @media (max-width:499px){
    /* numéro de page touché : « Aller à » est ouvert, le même bouton mène à une page précise */
    html[data-wcs-al][data-wcs-fx][data-wcs] main [data-wcs-np]::after{content:"Page…"}
    html[data-wcs-al][data-wcs-fx][data-wcs] main [data-wcs-np]{border-radius:var(--w-r-btn);box-shadow:inset 0 0 0 1.5px var(--w-or)}
    html[data-wcs-al][data-wcs-fx][data-wcs] main [data-wcs-np]::after{color:var(--w-or)}
    /* filtres du site : un panneau à part, 6 px au-dessus de la barre (::before = le panneau, ::after = la barre) */
    html[data-wcs-dk=""][data-wcs][data-wcs-bo] [data-wcs-d=dock][data-wcs-d],html[data-wcs-sa][data-wcs-sb][data-wcs] [data-wcs-s=bar][data-wcs-s][data-wcs-s]{align-items:flex-end}
    /* verre dépoli noir (0.52) : sur les deux pseudo-éléments, jamais sur la barre, qui deviendrait le repère des éléments fixes et couperait le flou de ce qu'elle contient */
    html[data-wcs-dk][data-wcs][data-wcs-bo] [data-wcs-d=dock]::before,html[data-wcs-sa][data-wcs-sb] [data-wcs-s=bar]::before{content:"";position:absolute;z-index:-1;inset:-1px -1px 65px;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
    html[data-wcs-dk][data-wcs] [data-wcs-d=dock]::after,html[data-wcs-sb] [data-wcs-s=bar]::after{content:"";position:absolute;z-index:-1;inset:auto -1px -1px;height:60px;box-sizing:border-box;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
    html[data-wcs-dk=""][data-wcs][data-wcs-bo] [data-wcs-d=dock] [data-wcs-d=q][data-wcs-d]{margin-top:14px}
    html[data-wcs-pg][data-wcs-bo][data-wcs-dk][data-wcs] #wcx.wcx-dk{margin-top:14px}
    html[data-wcs-dk][data-wcs][data-wcs-bo] [data-wcs-d=dock]>[data-wcs-d=opt]:first-of-type{padding-top:4px}
    /* sélection : la barre du site prend la place de la nôtre */
    html[data-wcs-sm] main [data-wcs-d=sel][data-wcs-d][data-wcs-d]{background:var(--w-bouton);color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
    html[data-wcs-sb][data-wcs] :is([data-wcs-d=dock],[data-wcs-pp=bas]){visibility:hidden}
    html[data-wcs-sb][data-wcs] [data-wcs-s=bar][data-wcs-s]{position:fixed;inset:auto 12px var(--wcs-sb,76px);z-index:45;display:flex;flex-flow:row wrap;align-items:center;gap:var(--w-ec-bar);box-sizing:border-box;width:auto;max-width:none;min-height:60px;margin:0;padding:7px 59px 7px 13px;transform:none;translate:none;animation:wcxfade .16s ease;border:1px solid transparent;border-radius:var(--w-r-bloc);background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;font-size:0}
    html[data-wcs-sb][data-wcs-g][data-wcs] [data-wcs-s=bar][data-wcs-s]{flex-direction:row-reverse;padding:7px 13px 7px 59px}
    html[data-wcs-sb] [data-wcs-s=row]{display:contents}
    html[data-wcs-sb] [data-wcs-s=txt]{display:none}
    html[data-wcs-sb][data-wcs] [data-wcs-s=bar] button[data-wcs-s]{flex:none;display:flex;align-items:center;justify-content:center;gap:6px;width:auto;height:var(--cible-toucher);margin:0;padding:0 14px;border:0;border-radius:var(--w-r-btn);background:var(--w-bouton);color:var(--w-texte);font:700 14px Inter,sans-serif;opacity:1}
    html[data-wcs-sb][data-wcs] [data-wcs-s=bar] button[data-wcs-s]:disabled{opacity:.4}
    html[data-wcs-sb][data-wcs] [data-wcs-s=bar] button[data-wcs-s=page]{order:7}
    html[data-wcs-sb][data-wcs] [data-wcs-s=bar] button[data-wcs-s=page][data-wcs-on]{color:var(--w-or);box-shadow:inset 0 0 0 1.5px var(--w-or)}
    html[data-wcs-sb][data-wcs]:not([data-wcs-sa]) [data-wcs-s=bar] button[data-wcs-s=page]{font-size:0;gap:0}
    html[data-wcs-sb]:not([data-wcs-sa]) [data-wcs-s=bar] button[data-wcs-s=page]>*{display:none}
    html[data-wcs-sb]:not([data-wcs-sa]) [data-wcs-s=bar] button[data-wcs-s=page]::after{content:"";width:20px;height:20px;background:currentColor;-webkit-mask:var(--w-tpage) center/contain no-repeat;mask:var(--w-tpage) center/contain no-repeat}
    html[data-wcs-sb]:not([data-wcs-sa]) [data-wcs-s=bar] button:is([data-wcs-s=act],[data-wcs-s=fav],[data-wcs-s=dz])[data-wcs-s]{display:none}
    html[data-wcs-sb][data-wcs-sa][data-wcs] [data-wcs-s=bar] button[data-wcs-s]{order:1;flex:1 1 40%;min-width:0;padding:0 8px;line-height:1.15;white-space:normal}
    html[data-wcs-sb][data-wcs-sa][data-wcs] [data-wcs-s=bar] button[data-wcs-s=fav]{order:2}
    html[data-wcs-sb][data-wcs-sa][data-wcs] [data-wcs-s=bar] button[data-wcs-s=page]{order:3}
    html[data-wcs-sb][data-wcs-sa][data-wcs] [data-wcs-s=bar][data-wcs-s]{padding-left:13px;padding-right:13px}
    html[data-wcs-sb][data-wcs] [data-wcs-s=bar] button[data-wcs-s=dz][data-wcs-s]{order:4;background:var(--w-rouge-14);color:var(--w-rouge);box-shadow:inset 0 0 0 1px var(--w-rouge-35)}
    html[data-wcs-sb] [data-wcs-s=bar] button[data-wcs-s=dz] svg{display:none}
    html[data-wcs-sb] [data-wcs-s=bar] button[data-wcs-s=dz]::before{content:"";flex:none;width:20px;height:20px;background:currentColor;-webkit-mask:var(--w-recy) center/contain no-repeat;mask:var(--w-recy) center/contain no-repeat}
    #wcx.wcx-sa,#wcx.wcx-sa *{pointer-events:auto}
    #wcx.wcx-sa .sn{order:6;flex:1;min-width:0;align-self:center;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux);white-space:nowrap}
    #wcx.wcx-sa .sn b{font:700 16px Inter,sans-serif;color:var(--w-texte)}
    #wcx.wcx-sa .btn{order:8;flex:none;height:var(--cible-toucher);padding:0 16px}
    #wcx.wcx-sa .br{display:none}
    html[data-wcs-sa] #wcx.wcx-sa .br{display:block;order:5;flex:1 1 100%;height:6px}
    html[data-wcs-sa] #wcx.wcx-sa .btn{margin-right:46px}
    html[data-wcs-sa] #wcx.wcx-sa .sn{line-height:var(--cible-toucher)}
    html[data-wcs-sa][data-wcs-g] #wcx.wcx-sa .btn{margin:0 0 0 46px}
    /* barre du site non reconnue : telle quelle, mais posée au-dessus de la nôtre */
    html[data-wcs-su][data-wcs-fx][data-wcs] [data-wcs-el=selbar]{inset:auto 12px var(--wcs-lb,140px);width:auto;max-width:none;margin:0;transform:none;translate:none}
    /* ✕ : le vrai Quitter la sélection, tout au bout, côté pouce */
    html[data-wcs-sb][data-wcs-fx=""][data-wcs-dk=""][data-wcs] main [data-wcs-d=sel][data-wcs-d]{right:20px;background:var(--w-bouton);color:var(--w-texte);box-shadow:none}
    html[data-wcs-sb][data-wcs-fx=""][data-wcs-dk=""][data-wcs][data-wcs-g] main [data-wcs-d=sel][data-wcs-d]{right:auto;left:20px}
    html[data-wcs-sb] main [data-wcs-d=sel]>*{display:none}
    html[data-wcs-sb] main [data-wcs-d=sel]::before{content:"";position:absolute;inset:0;margin:auto;width:20px;height:20px;background:currentColor;-webkit-mask:var(--w-croix) center/contain no-repeat;mask:var(--w-croix) center/contain no-repeat}
    /* ✕ des fenêtres d'échange : le vrai Fermer, en bas côté pouce */
    html[data-wcs] [data-wcs-el=panel] [data-wcs-el=head] button[data-wcs-el=x]{position:fixed;z-index:60;inset:auto 12px var(--wcs-xb,14px) auto;display:grid;place-items:center;width:52px;height:52px;margin:0;border-radius:var(--w-r-act);background:var(--w-bouton);color:var(--w-texte);font-size:0;box-shadow:inset 0 0 0 1px var(--w-trait),var(--w-ombre)}
    html[data-wcs=echange] [data-wcs-el=panel] [data-wcs-el=head] button[data-wcs-el=x]{width:var(--cible-toucher);height:var(--cible-toucher);border-radius:var(--w-r-btn);box-shadow:none}
    html[data-wcs][data-wcs-g] [data-wcs-el=panel] [data-wcs-el=head] button[data-wcs-el=x]{right:auto;left:12px}
    html[data-wcs] [data-wcs-el=head] button[data-wcs-el=x]>*{display:none}
    html[data-wcs] [data-wcs-el=head] button[data-wcs-el=x]::before{content:"";position:absolute;inset:0;margin:auto;width:20px;height:20px;background:currentColor;-webkit-mask:var(--w-croix) center/contain no-repeat;mask:var(--w-croix) center/contain no-repeat}
    html[data-wcs=echange] [data-wcs-el=panel]:has([data-wcs-el=x]) [data-wcs-el=foot]{padding-right:64px}
    html[data-wcs=echange][data-wcs-g] [data-wcs-el=panel]:has([data-wcs-el=x]) [data-wcs-el=foot]{padding-right:12px;padding-left:64px}
    html[data-wcs=detail] [data-wcs-el=panel]:has([data-wcs-el=x]){padding-bottom:80px}
    /* Marché, Gagnées et Historique : prix payé en pilule dorée, « Invendue » en gris, « Terminée » retirée */
    html[data-wcs=marche] [data-wcs-el=fini]{display:none}
    html[data-wcs=marche] [data-wcs-el=mise1]>:last-child{color:var(--w-or)}
    html[data-wcs=marche] [data-wcs-el=misex]{box-shadow:inset 0 0 0 1px var(--w-doux)}
    html[data-wcs=marche] [data-wcs-el=misex]{font-size:0;line-height:0}
    html[data-wcs=marche] main [data-wcs-el=misex][data-wcs-el]>*{display:none}
    html[data-wcs=marche] main [data-wcs-el=misex]::after{content:"Invendue";display:block;font:700 var(--w-t)/22px Inter,sans-serif;color:var(--w-texte);white-space:nowrap}
    html[data-wcs=marche][style*="--wcs-n: 4"] main [data-wcs-el=misex]::after{line-height:14px}
  }
  /* ---------- 0.43 : grand ◈ discret dans les listes vides ---------- */
  #wcx .empty::before{content:"";display:block;width:84px;height:84px;margin:0 auto 18px;background:var(--w-or);opacity:.16;clip-path:var(--w-logo)}
  /* ---------- 0.52 : en-tête collé en haut, action de page et verre dépoli noir (13-entete.js) ---------- */
  @media (max-width:499px){
    html[data-wcs-tt] [data-wcs-tp][data-wcs-tp][data-wcs-tp]{display:flex;flex-direction:column}
    html[data-wcs-tt] [data-wcs-tp]>*{flex:none;min-width:0}
    html[data-wcs-tt] [data-wcs-th]{display:contents}
    html[data-wcs-tt] :is([data-wcs-el=titre2]>h1,[data-wcs-t=h1]){position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
    html[data-wcs-tt][data-wcs-p=trades] [data-wcs-tp]>:not(.wcx-tt,[data-wcs-tb]){margin-top:12px}
    /* onglets du site, sur la dernière ligne du bloc : mêmes pilules que les vues */
    #wcx.wcx-tt .hd{min-height:30px}
    #wcx.wcx-tt .rsv{height:var(--cible-toucher)}
    html[data-wcs-tt] [data-wcs-tb][data-wcs-tb][data-wcs-tb][data-wcs-tb]{order:-1;position:sticky;top:var(--wcs-tt,80px);z-index:31;box-sizing:border-box;display:flex;flex-wrap:nowrap;justify-content:flex-start;gap:var(--w-ec-pil);height:var(--cible-toucher);margin:calc(var(--cible-toucher)*-1) var(--wcs-hr,-16px) 0 var(--wcs-hl,-16px);padding:2px 16px 10px;border:0;overflow-x:auto;scrollbar-width:none;background:none}
    html[data-wcs-tt] [data-wcs-tb]::-webkit-scrollbar{display:none}
    html[data-wcs-tt] [data-wcs-tb][data-wcs-tb][data-wcs-tb]>button{flex:none;display:flex;align-items:center;justify-content:center;gap:5px;height:32px;padding:0 12px;border:1px solid var(--w-trait);border-radius:var(--w-r-pil);background:var(--w-panneau);color:var(--w-texte);font-size:var(--w-t);font-weight:600;white-space:nowrap}
    html[data-wcs-tt] [data-wcs-tb][data-wcs-tb][data-wcs-tb]>button[class*=border-b-2]{border-color:var(--w-or);background:var(--w-panneau);color:var(--w-or);box-shadow:inset 0 0 0 .5px var(--w-or)}
    html[data-wcs-tt][data-wcs=marche] [data-wcs-tb][data-wcs-tb][data-wcs-tb]>button{flex:1 0 auto;gap:0;padding:0 4px} /* 4 px au moins : la place libre est partagée entre les onglets */
    html[data-wcs-tt][data-wcs=marche] [data-wcs-tb][data-wcs-tb][data-wcs-tb][data-wcs-tb]{gap:5px}
    html[data-wcs-tt] [data-wcs-tb][data-wcs-tb][data-wcs-tb]>button[data-wcs-lb]{font-size:0}
    html[data-wcs-tt] [data-wcs-lb]>*{display:none}
    html[data-wcs-tt][data-wcs=marche] [data-wcs-tb]>[data-wcs-lb]::before{content:attr(data-wcs-lb);font:600 var(--w-t) Inter,sans-serif}
    html[data-wcs-tt] [data-wcs-tb]>[data-wcs-nb]::after{content:attr(data-wcs-nb);margin-left:5px;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
    html[data-wcs-tt] [data-wcs-tb]>[data-wcs-nb][class*=border-b-2]::after{color:inherit}
    html[data-wcs-tt][data-wcs-p=trades] [data-wcs-tb]>[data-wcs-lb]::after{content:attr(data-wcs-lb);margin:0;font:600 var(--w-t) Inter,sans-serif;color:inherit}
    html[data-wcs-tt][data-wcs-p=trades] [data-wcs-tb]>[data-wcs-lb][data-wcs-nb]::after{content:attr(data-wcs-lb) "\\a0  " attr(data-wcs-nb)}
    /* choix des cartes : la zone qui défile passe sous le titre ; les deux onglets sont en sélecteur, à sa droite */
    html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=head]{position:relative;z-index:50;box-sizing:border-box;align-items:center;min-height:0;padding:calc(10px + var(--wcs-pt,0px)) 16px 12px}
    html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=head]::before{content:"";position:absolute;z-index:-1;inset:0;background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
    html[data-wcs-tt=e] [data-wcs-el=head] h2{margin:0;font-size:0;line-height:24px}
    html[data-wcs-tt=e] [data-wcs-el=head] h2>*{display:none}
    html[data-wcs-tt=e] [data-wcs-el=head] h2::before{content:"";display:inline-block;width:13px;height:13px;margin-right:7px;background:var(--w-or);clip-path:var(--w-logo)}
    html[data-wcs-tt=e] [data-wcs-el=head] h2::after{content:attr(data-wcs-ti);font:700 18px/24px var(--w-f-titre);color:var(--w-texte)}
    html[data-wcs-tt=e] [data-wcs-el="recap+"]{position:relative;z-index:49;background:var(--w-fond)}
    html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=tabs]{position:relative;z-index:51;display:flex;gap:0;box-sizing:border-box;width:fit-content;height:32px;margin:calc(-43px - var(--wcs-rc,0px)) 16px calc(11px + var(--wcs-rc,0px)) auto;padding:2px;border-radius:var(--w-r-pil);background:var(--w-fond);box-shadow:inset 0 0 0 1px var(--w-trait)}
    html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=tabs]>button{flex:none;display:flex;align-items:center;gap:0;height:28px;padding:0 12px;background:none;color:var(--w-texte);font-size:0}
    html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=tabs]>button[class*=border-b-2]{background:none;color:var(--w-or)}
    html[data-wcs-tt=e] [data-wcs-el=tabs]>[data-wcs-lb]::before{content:attr(data-wcs-lb);max-width:84px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 var(--w-t)/14px Inter,sans-serif}
    html[data-wcs-tt=e] [data-wcs-el=tabs]>[data-wcs-nb]::after{content:attr(data-wcs-nb);margin-left:5px;font:500 var(--w-t)/14px Inter,sans-serif;color:var(--w-doux)}
    html[data-wcs-tt=e] [data-wcs-el=tabs]>[class*=border-b-2]::after{color:inherit}
    html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=body]{margin-top:calc(-1*var(--wcs-tt,0px));padding-top:calc(var(--wcs-tt,0px) + 8px)}
    /* action de page : le vrai bouton du site */
    html[data-wcs-ac][data-wcs-fx] main [data-wcs-ac][data-wcs-ac][data-wcs-ac]{position:fixed;right:12px;bottom:var(--wcs-ab,76px);z-index:40;display:inline-flex;align-items:center;gap:8px;width:auto;height:52px;margin:0;padding:0 18px;border:0;border-radius:var(--w-r-act);background:var(--w-or);color:var(--w-fond);font:700 15px Inter,sans-serif;box-shadow:var(--w-ombre)}
    html[data-wcs-ac][data-wcs-fx][data-wcs-g] main [data-wcs-ac][data-wcs-ac][data-wcs-ac]{right:auto;left:12px}
    html[data-wcs-ac] [data-wcs-tp]::after{content:"";flex:none;height:80px}
  }
  /* ---------- 0.53 ---------- */
  #wcx .btn.vt{position:static}
  @media (max-width:499px){
    /* sélection : « Toute la vue », sur sa propre ligne en haut du panneau */
    html[data-wcs-sb]:not([data-wcs-sa]) #wcx.wcx-sa .vt{display:none}
    html[data-wcs-sa] #wcx.wcx-sa .vt{order:0;flex:0 0 100%;width:100%;box-sizing:border-box;height:var(--cible-toucher);color:var(--w-or)}
    /* recherche des onglets du Marché sans barre du site */
    html[data-wcs] [data-wcs-nf]{display:none}
    .wcx-mb input{box-sizing:border-box;padding:0 12px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);-webkit-appearance:none;appearance:none}
    .wcx-mb>button[hidden]{display:none!important}
    html[data-wcs=marche][style*="--wcs-n: 1"] [data-wcs-el=grid]{gap:14px}
    html[data-wcs=marche][style*="--wcs-n: 1"] [data-wcs-el=vente]{width:min(100%,300px);margin:0 auto}
    html[data-wcs=marche][style*="--wcs-n: 3"] [data-wcs-el=vente]{padding:4px}
    html[data-wcs=marche][style*="--wcs-n: 3"] [data-wcs-el=vendeur]{display:none}
    html[data-wcs=marche][style*="--wcs-n: 3"] .wcx-in>.wown>span{display:none}
    html[data-wcs=marche][style*="--wcs-n: 3"] .wcx-in>.wown{padding:2px}
    /* choix des cartes : les vues, sous le titre */
    html[data-wcs-tt=e] #wcx.wcx-xv{z-index:50;flex:none;height:var(--cible-toucher);background:var(--w-verre-plein);box-shadow:var(--w-ombre);clip-path:inset(0 0 -40px)}
    html[data-wcs-tt=e] [data-wcs-el=head][data-wcs-xr]::before{box-shadow:none!important}
    #wcx.wcx-xv .views{padding:2px 16px 10px;overscroll-behavior:auto}
    #wcx.wcx-xv,#wcx.wcx-xv *{pointer-events:auto}
    /* Profil du site */
    html[data-wcs-tt][data-wcs-p=profile] [data-wcs-tp][data-wcs-tp][data-wcs-tp]>:not(.wcx-tt){margin-top:12px;margin-bottom:0}
    html[data-wcs-p=profile] [data-wcs-t=ban]{order:1}
    html[data-wcs-p=profile] #wcx.wcx-ps.wcx-in.wcx-in{display:contents}
    html[data-wcs-p=profile] #wcx.wcx-ps :is(.pq,.pqc){order:2;flex:none;margin-top:12px}
    html[data-wcs-p=profile] #wcx.wcx-ps .plien{order:4;flex:none}
    html[data-wcs-p=profile] [data-wcs-t=per][data-wcs-t]{display:grid;place-items:center;width:36px;height:36px;min-width:0;padding:0;border:0;border-radius:var(--w-r-rond);background:color-mix(in srgb,var(--w-bouton) 88%,transparent);color:var(--w-texte);font-size:0;gap:0}
    html[data-wcs-p=profile] [data-wcs-t=per] svg{width:18px;height:18px;margin:0}
    html[data-wcs-p=profile] [data-wcs-t=per]>:not(svg):not(:has(svg)){display:none}
    html[data-wcs-p=profile] [data-wcs-t=etqs][data-wcs-t]{gap:5px}
    html[data-wcs-p=profile] [data-wcs-t=etqs][data-wcs-t]>*{padding:2px 7px;font-size:var(--w-t);line-height:16px}
    html[data-wcs-p=profile] [data-wcs-t=liens]:has(>[data-wcs-t=lcol]){display:grid;grid-template-columns:1fr 1fr;gap:var(--w-ec-bar)}
    html[data-wcs-p=profile] [data-wcs-t=liens]>:is([data-wcs-t=lcol],[data-wcs-t=lami])[data-wcs-t]{display:flex;align-items:center;justify-content:center;gap:8px;min-height:var(--cible-toucher);margin:0;padding:0;border:0;background:var(--w-bouton);color:var(--w-texte);font-size:0;text-decoration:none}
    html[data-wcs-p=profile] [data-wcs-t=liens]>:is([data-wcs-t=lcol],[data-wcs-t=lami])>*{display:none}
    html[data-wcs-p=profile] [data-wcs-t=liens]>:is([data-wcs-t=lcol],[data-wcs-t=lami])::before{content:"";width:20px;height:20px;background:var(--w-or);-webkit-mask:var(--w-livre) center/contain no-repeat;mask:var(--w-livre) center/contain no-repeat}
    html[data-wcs-p=profile] [data-wcs-t=liens]>[data-wcs-t=lami]::before{-webkit-mask-image:var(--w-amis);mask-image:var(--w-amis)}
    html[data-wcs-p=profile] [data-wcs-t=liens]>[data-wcs-t=lcol]::after{content:"Collection";font:700 15px Inter,sans-serif}
    html[data-wcs-p=profile] [data-wcs-t=liens]>[data-wcs-t=lami]::after{content:"Amis";font:700 15px Inter,sans-serif}
    html[data-wcs-p=profile] [data-wcs-t=vit]{order:5}
    html[data-wcs-p=profile] [data-wcs-t=liens]{order:3}
  }
  html[data-wcs-p=profile] [data-wcs-t=ban]>:only-child{margin:0;border:0;border-radius:inherit}
  html[data-wcs-p=profile] [data-wcs-t=ban]{border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-panneau)}
  html[data-wcs-p=profile] [data-wcs-t=vit]{border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-panneau)}
  html[data-wcs-p=profile] [data-wcs-t=vit] h3:not([data-wcs-card] *){font-family:var(--w-f-titre);color:var(--color-accent,var(--w-or))}
  html[data-wcs-p=profile] [data-wcs-t=liens]>*{border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-panneau)}
  #wcx.wcx-ps,#wcx.wcx-ps *{pointer-events:auto}
  #wcx.wcx-ps .pq{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--w-ec-pil)}
  #wcx.wcx-ps .pq button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:0;min-height:60px;margin:0;padding:6px 2px;border:1px solid var(--w-trait);border-radius:var(--w-r-bande);background:var(--w-panneau);color:var(--w-texte)}
  #wcx.wcx-ps .pq button.on{border-color:var(--color-accent,var(--w-or))}
  #wcx.wcx-ps .pq b{font:700 17px/1.2 var(--w-f-num);color:var(--color-accent,var(--w-or));white-space:nowrap}
  #wcx.wcx-ps .pq b.lg{font-size:14px;letter-spacing:-.04em}
  #wcx.wcx-ps .pq span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx.wcx-ps .pqc{margin-top:var(--w-ec-pil);padding:12px;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-panneau)}
  #wcx.wcx-ps .pqc small{display:block;margin-bottom:8px;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx.wcx-ps .plien{display:flex;align-items:center;gap:10px;min-height:48px;margin-top:12px;padding:0 14px;border:1px solid var(--w-trait);border-radius:var(--w-r-bande);background:var(--w-panneau);color:var(--w-texte);text-decoration:none}
  #wcx.wcx-ps .plien svg{width:20px;height:20px;color:var(--w-or)}
  #wcx.wcx-ps .plien b{font:600 14px Inter,sans-serif}
  #wcx.wcx-ps .plien i{margin-left:auto;font:400 20px Inter,sans-serif;color:var(--w-or)}
  /* vues sur ordinateur */
  @media (min-width:500px){
    html[data-wcs-lg] [data-wcs-vp][data-wcs-vp]{display:flex;flex-direction:column}
    html[data-wcs-lg] [data-wcs-vp]>*{flex:none;min-width:0}
    html[data-wcs-lg] [data-wcs-vf]{display:none}
    html[data-wcs-lg] [data-wcs-vp]>.wcx-vw{order:-2;margin:calc(-1*var(--wcs-lt,0px)) var(--wcs-hr,0px) 16px var(--wcs-hl,0px);background:var(--w-verre-plein);box-shadow:var(--w-ombre)}
    html[data-wcs-lg] #wcx.wcx-vw .hd{box-sizing:border-box;min-height:60px;padding:12px var(--wcs-hi,24px) 6px calc(var(--wcs-hi,24px) + var(--wcs-hf,96px))}
    #wcx.wcx-vw .vrow{display:flex;align-items:center;gap:12px;padding:0 var(--wcs-hi,24px) 12px}
    #wcx.wcx-vw .vrow .views{flex:1;min-width:0;padding:2px 0}
    #wcx.wcx-vw .vrow .btn{flex:none;display:inline-flex;align-items:center;gap:8px;height:36px}
    html[data-wcs-lg] [data-wcs-el=titre][data-wcs-el]{display:contents}
    html[data-wcs-lg] [data-wcs-el=titre]>h1{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
    html[data-wcs-lg] main [data-wcs-el=titre]>[data-wcs-el=sel]{order:-1;align-self:flex-end;position:sticky;top:calc(var(--wcs-hs,0px) + 12px);z-index:31;display:inline-flex;align-items:center;gap:8px;width:auto;height:36px;margin:calc(-1*var(--wcs-hh,106px) - 4px) 0 calc(var(--wcs-hh,106px) - 32px);padding:0 14px;border:1px solid var(--w-trait);border-radius:var(--w-r-btn);background:var(--w-bouton);color:var(--w-texte);font:600 14px Inter,sans-serif;box-shadow:none}
    html[data-wcs-lg] .group:has(>[data-wcs-card])[data-wcs-gf]{display:none}
    html[data-wcs-lg] .bgrp{flex:1 1 100%}
    html[data-wcs-lg] #wcx .fabs{left:var(--wcs-fx0,16px);top:var(--wcs-fy,12px)}
    #wcx .app.solo .sheet.pflo{left:auto;right:var(--wcs-px,24px);top:var(--wcs-py,120px);bottom:auto;width:374px;max-width:calc(100vw - 24px);max-height:calc(100vh - var(--wcs-py,120px) - 16px);margin:0;transform:none}
  }
  /* ---------- 0.54 : page d'une enchère, barre de retour, texte entier ---------- */
  #wcx .eb.na>.ebi{opacity:.38} /* sans effet sur la carte affichée */
  #wcx .pkc:is(.pkk,.pkx) svg{width:16px;height:16px;display:block;margin:auto}
  #wcx .facts .mkb{color:var(--w-or)}
  #wcx .facts .ib:is(.mkb,.wsb){background:var(--w-bouton)}
  /* barre de retour */
  #wcx.wcx-nv.wcx-in{position:fixed;inset:auto 12px var(--nvb,14px);z-index:60;display:flex;gap:var(--w-ec-bar);height:60px;box-sizing:border-box;padding:8px;border:1px solid var(--w-trait);border-radius:var(--w-r-bloc);background:var(--w-verre-plein);box-shadow:var(--w-ombre);pointer-events:none;transition:opacity .16s;animation:wcxfade .16s ease}
  #wcx.wcx-nv :is(.nvb,.nvr){box-sizing:border-box;height:var(--cible-toucher);border-radius:var(--w-r-btn);background:var(--w-bouton);color:var(--w-texte);display:flex;align-items:center;justify-content:center;text-decoration:none}
  #wcx.wcx-nv .nvg{flex:1;min-width:0;display:flex;align-items:center}
  #wcx.wcx-nv .nvb{flex:none;width:var(--cible-toucher);font:400 24px/1 Inter,sans-serif}
  #wcx.wcx-nv .nvn{flex:1;text-align:center;font:600 14px Inter,sans-serif}
  #wcx.wcx-nv .nvn small{margin-left:4px;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx.wcx-nv.lefty{flex-direction:row-reverse}
  #wcx.wcx-nv a.nvb{pointer-events:auto;-webkit-tap-highlight-color:transparent}
  #wcx.wcx-nv a.nvb:active{filter:brightness(1.35)}
  #wcx.wcx-nv .nvb.no{color:color-mix(in srgb,var(--w-doux) 45%,var(--w-bouton))}
  #wcx.wcx-nv .nvr{flex:none;width:var(--cible-toucher)}
  [data-wcs-nt0]{-webkit-clip-path:var(--nvt);clip-path:var(--nvt)}
  [data-wcs-no]{pointer-events:none!important}
  [data-wcs-nc]{box-sizing:border-box;min-width:var(--ncw);min-height:var(--nch)}
  html[data-wcs-nv] [data-wcs-card][data-wcs-nx][data-wcs-nx][data-wcs-nx]{position:fixed;inset:auto;left:var(--nx);top:var(--ny);width:var(--nw);height:var(--nh);min-width:0;min-height:0;max-width:none;aspect-ratio:auto;margin:0;transform:none;animation:none;transition:none;touch-action:manipulation;z-index:90}
  [data-wcs-nx] :is(button,a){pointer-events:none!important}
  html[data-wcs-nv=e] [data-wcs-ep=back][data-wcs-nb][data-wcs-nb]{position:fixed;inset:auto;left:var(--nx);top:var(--ny);width:var(--nw);height:var(--nh);margin:0;padding:0;opacity:0;z-index:61}
  @media (max-width:767px){
    html[data-wcs-nv=f] [data-wcs-f=panel][data-wcs-f]{grid-template-rows:repeat(7,auto) minmax(88px,1fr)}
    html[data-wcs-nv=f] [data-wcs-f=panel][data-wcs-f]>[data-wcs-f=x][data-wcs-f]{width:var(--nvw,calc(100vw - 184px));height:var(--cible-toucher);margin:0;padding:0;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(var(--nvx,0px));transition:none;opacity:0}
  }
  /* page d'une enchère */
  html[data-wcs-ec] [data-wcs-ep=page]{position:relative} /* les vrais boutons posés suivent la page quand elle défile */
  html[data-wcs-ec] [data-wcs-f=vu],html[data-wcs-ec] [data-wcs-ep=wiki]{display:none}
  html[data-wcs-ec] [data-wcs-ep=h1]{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
  html[data-wcs-ec] [data-wcs-ep=vend]{color:var(--w-doux);font-size:13px;text-align:center}
  html[data-wcs-ec=g] [data-wcs-ep=mrow]{flex-direction:row-reverse} /* Miser côté pouce ; − montant + garde son sens */
  html[data-wcs-ec] [data-wcs-ep=mise] p{color:var(--w-doux)}
  html[data-wcs-ec] :is([data-wcs-ep=hist],[data-wcs-ep=cache]){display:none}
  html[data-wcs-ec] [data-wcs-ep=info]:has(>.wcx-ev){display:grid;grid-template-columns:minmax(0,1fr);grid-auto-columns:max-content;gap:0 16px;padding:10px 14px}
  html[data-wcs-ec] [data-wcs-ep=plat]{display:contents}
  html[data-wcs-ec] [data-wcs-ep=col]{grid-row:1;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:2px;margin:0;padding:0;border:0;font:600 14px/1.45 Inter,sans-serif}
  html[data-wcs-ec] [data-wcs-ep=col]>*{margin:0;padding:0;font:inherit;letter-spacing:0;text-transform:none}
  html[data-wcs-ec] [data-wcs-ep=col]>:first-child{font-weight:500;color:var(--w-doux)}
  html[data-wcs-ec] #wcx.wcx-ev.wcx-in{position:static;inset:auto;grid-area:1/1;display:flex;flex-direction:column;gap:2px;min-width:0;font:500 14px/1.45 Inter,sans-serif;color:var(--w-doux)}
  #wcx.wcx-ev b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:var(--w-or)}
  html[data-wcs-ec] #wcx.wcx-eh.wcx-in{position:static;inset:auto;grid-row:2;grid-column:1/span 2;display:block;max-height:210px;margin-top:8px;overflow-y:auto;border-top:1px solid var(--w-trait);pointer-events:auto}
  #wcx.wcx-eh>div{display:flex;align-items:center;gap:8px;min-height:32px;font:500 14px Inter,sans-serif;color:var(--w-doux)}
  #wcx.wcx-eh>div+div{border-top:1px solid var(--w-trait)}
  #wcx.wcx-eh .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #wcx:is(.wcx-eh,.wcx-ev) a{color:inherit;text-decoration:none;pointer-events:auto}
  #wcx.wcx-eh small{flex:none;font:500 var(--w-t) Inter,sans-serif}
  #wcx.wcx-eh b{flex:none;min-width:52px;text-align:right;font-weight:600}
  #wcx.wcx-eh .on{min-height:44px;color:var(--w-texte)}
  #wcx.wcx-eh .on b{font:700 22px Inter,sans-serif;color:var(--w-or)}
  html[data-wcs-ec] :is([data-wcs-ep=info],[data-wcs-ep=mise]){background:var(--w-panneau);border-color:var(--w-trait);border-radius:var(--w-r-bloc)}
  html[data-wcs-ec] [data-wcs-ep=mise] :is(input,button){min-height:var(--cible-toucher);border-radius:var(--w-r-btn)}
  html[data-wcs-ec] [data-wcs-ep=page] .wcx-fi{flex:none;min-width:0;width:100%}
  @media (max-width:499px){
    html[data-wcs-ec] [data-wcs-f=carte]{display:flex;justify-content:center;width:100%;padding:0}
    html[data-wcs-ec] [data-wcs-f=carte]>[data-wcs-card][data-wcs-card]{flex:none;width:min(288px,100vw - 116px);height:calc(min(288px,100vw - 116px)*1.4)}
    html[data-wcs-ec] [data-wcs-ew]{display:flex;flex-direction:column;align-items:center;gap:6px}
    html[data-wcs-ec] [data-wcs-ew]>*{order:2}
    html[data-wcs-ec] [data-wcs-ew]>:is([data-wcs-f=carte],:has([data-wcs-f=carte]),[data-wcs-card]){order:0}
    html[data-wcs-ec] [data-wcs-ew]>.wcx-fi{order:1}
    html[data-wcs-ec] [data-wcs-ep=page]{gap:6px}
    /* rien de plus large que l'écran : la ligne de mise du site poussait la page vers la gauche */
    html[data-wcs-ec] main{overflow-x:hidden}
    html[data-wcs-ec] [data-wcs-ep=page],html[data-wcs-ec] [data-wcs-ep=page] :is(div,section):has([data-wcs-ep=info],[data-wcs-ep=mise]){box-sizing:border-box;min-width:0;max-width:100%;grid-template-columns:minmax(0,1fr)}
    html[data-wcs-ec] [data-wcs-ep=page] :is([data-wcs-ep=info],[data-wcs-ep=mise]){box-sizing:border-box;align-self:stretch;width:auto;min-width:0;max-width:100%;margin-left:0;margin-right:0}
    html[data-wcs-ec] [data-wcs-ep=page] :is([data-wcs-ep=info],[data-wcs-ep=mise]){margin-top:var(--ecg,0px)}
    html[data-wcs-ec] [data-wcs-ep=mise] :has(input),html[data-wcs-ec] [data-wcs-ep=mise] input{min-width:0;max-width:100%}
    html[data-wcs-ec] [data-wcs-ew]>.wcx-fi{margin-top:var(--ecg,0px)}
    html[data-wcs-nv=e] [data-wcs-ep=page]::after{content:"";display:block;flex:none;height:72px}
  }
  /* ---------- 0.55 : écran « carte » commun, commerce déplié ---------- */
  #wcx .pkcol [hidden]{display:none}
  #wcx .pkcol[data-fix]{overflow:hidden;-webkit-mask:none;mask:none}
  #wcx .pkb.star{color:var(--w-or)}
  #wcx .pkb.rcy{color:var(--w-rouge);background:color-mix(in srgb,var(--w-rouge) 14%,var(--w-panneau))}
  #wcx .pkb.rcy:disabled{opacity:.4}
  #wcx.wcx-nv.solo{left:auto;padding:8px}
  #wcx.wcx-nv.solo.lefty{left:12px;right:auto}
  html:is([data-wcs-fi],[data-wcs-ec]) [data-wcs-f=nul]{border:0;margin:0;padding:0;min-height:0}
  #wcx .fcr{display:flex;align-items:center;justify-content:space-between;gap:var(--w-ec-bar);min-height:32px;margin-top:8px;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .fcr .fsg{display:flex;align-items:center;gap:5px;min-height:32px;white-space:nowrap}
  #wcx .fcr .fsg svg{width:14px;height:14px}
  #wcx .fcr .fcc{margin-left:auto;text-align:right}
  #wcx .fcr a{color:inherit;text-decoration:underline}
  #wcx .fcom{flex:none;margin-top:10px;padding:0 12px 12px;border-radius:var(--w-r-bloc);background:var(--w-panneau)}
  #wcx .fcom .fct{display:flex;justify-content:space-between;align-items:flex-end;width:100%;min-height:var(--cible-toucher);padding:10px 0 8px;border:0;background:none;color:var(--w-texte);text-align:left}
  #wcx .fcom small{display:block;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .fcom .fct b{font:700 20px var(--w-f-num);color:var(--w-or)}
  #wcx .fcom .fct .r{text-align:right}
  #wcx .fcom .sm{margin:4px 0;font-size:var(--w-t);color:var(--w-doux)}
  #wcx .graf{display:block;width:100%;height:auto}
  #wcx .graf .gl{stroke:var(--w-trait);stroke-width:1}
  #wcx .graf .gt{fill:var(--w-doux);font:500 10.5px Inter,sans-serif}
  #wcx .graf .gv{fill:var(--w-trait)}
  #wcx .graf .gm{stroke:color-mix(in srgb,var(--w-or) 45%,var(--w-panneau));stroke-width:6;stroke-linecap:round}
  #wcx .graf .ga{fill:none;stroke:var(--w-or);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
  #wcx .graf .gp{fill:var(--w-or);stroke:var(--w-panneau);stroke-width:1.5}
  #wcx .glg{display:flex;flex-wrap:wrap;gap:4px 14px;padding:4px 0 2px}
  #wcx .glg i{display:flex;align-items:center;gap:5px;font:500 var(--w-t) Inter,sans-serif;color:var(--w-doux)}
  #wcx .glg i::before{content:"";width:12px;height:4px;border-radius:2px;background:var(--w-or)}
  #wcx .glg .m::before{background:color-mix(in srgb,var(--w-or) 45%,var(--w-panneau))}
  #wcx .glg .v::before{height:9px;background:var(--w-trait)}
  #wcx .fcv{padding-top:10px}
  #wcx .fcv .chip{margin-top:6px}
  #wcx .fcv ul{list-style:none;margin:2px 0 0;padding:0}
  #wcx .fcv li{display:flex;justify-content:space-between;align-items:center;min-height:32px;border-top:1px solid var(--w-trait);font:500 13px Inter,sans-serif;color:var(--w-doux)}
  #wcx .fcv li:first-child{border-top:0}
  #wcx .fcv li b{font:700 15px var(--w-f-num);color:var(--w-or)}
  #wcx .fcom .fmore>div{background:var(--w-bouton)}
  /* le flou est écrit en toutes lettres : Safari ne lit pas toujours une variable dans -webkit-backdrop-filter */
  @supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
    #wcx.wcx-nv.wcx-in,#wcx:is(.wcx-vw,.wcx-tt,.wcx-al,.wcx-xv).wcx-in,#wcx .app.solo .sheet.pflo,html[data-wcs]:not([data-wcs-sb]) [data-wcs-el=selbar],html[data-wcs-dk] [data-wcs-ls],html[data-wcs-dk][data-wcs] [data-wcs-d=dock]::after,html[data-wcs-dk][data-wcs][data-wcs-bo] [data-wcs-d=dock]::before,html[data-wcs-sb] [data-wcs-s=bar]::after,html[data-wcs-sa][data-wcs-sb] [data-wcs-s=bar]::before,html[data-wcs-tt=e] [data-wcs-el=panel]>[data-wcs-el=head]::before{background:var(--w-verre);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3)}
  }
  /* --- END 0.26 --- */
  `;

  /* ---------- montage ---------- */
  const HOSTL = [], TOUCH = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"];
  /* bloc à nous posé dans une page du site : mêmes écouteurs que #wcx, et ses touchers ne remontent pas au site */
  function hote() {
    const h = document.createElement("div"); for (const [n, f, o] of HOSTL) h.addEventListener(n, f, o);
    for (const n of [...TOUCH, "change", "input"]) h.addEventListener(n, ev => ev.stopPropagation(), { passive: true }); return h;
  }
  function mount() {
    if (document.getElementById("wcx")) return;
    for (const x of document.querySelectorAll("#wcx-css,#wcx-design")) x.remove(); // remontage : sans ça, les anciens styles restent et l'emportent sur le design
    const st = document.createElement("style"); st.id = "wcx-css"; st.textContent = CSS; document.head.appendChild(st);
    const sd = document.createElement("style"); sd.id = "wcx-design"; document.head.appendChild(sd); applyDesign();
    root = document.createElement("div"); root.id = "wcx";
    root.innerHTML = `<div class="fabs"><button class="fab" data-a="ovtoggle" aria-label="WikiUI" aria-pressed="${!UI.off}">${LOGO} WikiUI</button><span class="fabx"></span></div><div class="app"></div><div class="rsvb" role="status" inert></div><div class="toast"></div>`;
    document.body.appendChild(root); siteGold();
    // ces boutons se touchent pendant qu'une fenêtre du site est ouverte : elle ne doit pas se croire touchée « à côté » et se fermer
    for (const n of TOUCH) root.addEventListener(n, ev => { if (ev.target.closest && ev.target.closest(".fabx,.pkp")) ev.stopPropagation(); }, { passive: true });
    fabX();
    /* on() : écoute #wcx, et aussi nos barres posées dans la fiche du site (HOSTL, repris par ficheBarre) */
    HOSTL.length = 0; const on = (n, f, o) => { root.addEventListener(n, f, o); HOSTL.push([n, f, o]); };
    on("input", ev => {
      if (ev.target.dataset && ev.target.dataset.c === "pmin") { act("set", { dataset: { k: "pmin", v: ev.target.value } }); return; }
      const t = ev.target, p = t.dataset && t.dataset.dp; if (!p || t.tagName === "SELECT") return;
      dset(p, t.value, t.dataset.t);
      if (t.type === "color") { const h = t.parentNode.querySelector(".hex"); if (h) h.value = t.value; }
      if (t.type === "range") { const b = t.parentNode.querySelector("b"); if (b) b.textContent = dfmt(t.value, +t.step, t.dataset.dp) + ((b.textContent.match(/\d([°a-z]+)$/) || ["", ""])[1]); }
    });
    on("change", ev => {
      const t = ev.target;
      if (t.tagName === "SELECT" && t.dataset.dp) { dset(t.dataset.dp, t.value, t.dataset.t); render(); return; }
      if (t.dataset && t.dataset.dp && t.type === "range") { render(); return; }
      if (t.dataset && t.dataset.bth) { const [k, i] = t.dataset.bth.split("."), x = Math.max(0, +t.value || 0), T = D.badges[k].slice(); T[+i] = x; for (let j = 1; j < T.length; j++) if (T[j] < T[j - 1]) { toast("Les seuils doivent aller croissant."); render(); return; } D.badges[k] = T; saveDesign(); render(); return; }
      if (t.dataset && t.dataset.dp && t.type === "color") { const h = t.parentNode.querySelector(".hex"); if (h) h.value = t.value; return; }
      if (t.dataset && t.dataset.hex) { let v = t.value.trim(); if (!v.startsWith("#")) v = "#" + v; if (/^#[0-9a-f]{6}$/i.test(v)) { dset(t.dataset.hex, v.toUpperCase()); render(); } else { toast("Code couleur attendu : #RRGGBB"); t.value = getD(t.dataset.hex); } return; }
      if (t.classList.contains("dfile") && t.files && t.files[0]) {
        t.files[0].text().then(txt => { const j = JSON.parse(txt); if (!j || !(j.look || (j.rar && j.fin))) throw 0; D = mergeDesign(j); DR = {}; FDR = {}; dFin = ""; saveDR(); saveFDR(); saveDesign(); applyDesign(); toast("Design importé"); render(); }).catch(() => toast("Ce fichier n'est pas un design WikiCollector."));
      }
    });
    let lpT = null, lpFired = false;
    on("pointerdown", ev => { const el = ev.target.closest("[data-long]"); if (!el) return; lpFired = false; lpT = setTimeout(() => { lpFired = true; act(el.dataset.long, el); if (el.dataset.long === "fullsync") toast("Synchro complète lancée"); }, 600); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(n => on(n, () => clearTimeout(lpT), true));
    on("click", ev => { if (lpFired && ev.target.closest("[data-long]")) { ev.stopImmediatePropagation(); ev.preventDefault(); lpFired = false; } }, true);
    on("contextmenu", ev => { if (ev.target.closest("[data-long]")) ev.preventDefault(); });
    on("error", ev => { const im = ev.target; if (im.tagName !== "IMG" || !im.dataset.raw) return; if (!im.dataset.tried) { im.dataset.tried = "1"; im.src = im.dataset.raw; } else im.remove(); }, true);

    /* étiquettes (Réglages) : appui long = sélectionner ; appui long maintenu + glisser = déplacer (ordre personnalisé) */
    let dragP = null, dT = null, dArm = false, dMoved = false, dX = 0, dY = 0, dEat = false;
    const dEnd = () => { clearTimeout(dT); dT = null; };
    on("pointerdown", ev => { const p = ev.target.closest(".tmg.fl .tpl"); if (!p) return; dragP = p; dArm = false; dMoved = false; dX = ev.clientX; dY = ev.clientY; dEnd();
      dT = setTimeout(() => { dArm = true; haptic(); dragP.classList.add("lp"); if (dragP.closest(".tmg.dd")) dragP.classList.add("drag"); }, 380); });
    on("touchmove", ev => { if (dArm && dragP && dragP.closest(".tmg.dd")) ev.preventDefault(); }, { passive: false });
    on("pointermove", ev => {
      if (!dragP) return;
      if (!dArm) { if ((ev.clientX - dX) ** 2 + (ev.clientY - dY) ** 2 > 81) { dEnd(); dragP = null; } return; }
      if (!dragP.closest(".tmg.dd")) return;
      dMoved = true; dragP.style.pointerEvents = "none"; const u = document.elementFromPoint(ev.clientX, ev.clientY); dragP.style.pointerEvents = "";
      const o = u && u.closest && u.closest(".tmg.fl .tpl"); if (o && o !== dragP) { const b = o.getBoundingClientRect(), sib = [...o.parentNode.children].filter(x => x !== dragP), before = new Map(sib.map(x => [x, x.getBoundingClientRect()])); const ref = ev.clientX < b.left + b.width / 2 ? o : o.nextSibling; if (ref !== dragP && ref !== dragP.nextSibling) { o.parentNode.insertBefore(dragP, ref); for (const x of sib) { const a = before.get(x), n = x.getBoundingClientRect(), dx = a.left - n.left, dy = a.top - n.top; if (!dx && !dy) continue; x.style.transition = "none"; x.style.transform = `translate(${dx}px,${dy}px)`; requestAnimationFrame(() => { x.style.transition = "transform .2s ease"; x.style.transform = ""; }); } } } // les voisines glissent en douceur
      const db = dragP.closest(".tmg"); if (db) { const B = db.getBoundingClientRect(); if (ev.clientY < B.top + 30) db.scrollTop -= 10; else if (ev.clientY > B.bottom - 30) db.scrollTop += 10; }
    });
    const dDrop = () => {
      dEnd(); if (!dragP) return; const p = dragP; dragP = null; p.classList.remove("drag", "lp");
      if (!dArm) return; dArm = false; dEat = true; setTimeout(() => { dEat = false; }, 450);
      if (dMoved) { UI.tagmine = [...p.parentNode.querySelectorAll(".tpl")].map(r => r.dataset.id).filter(Boolean); UI.tagord = "mine"; saveUI(); haptic(); render(); }
      else { TEDIT = p.dataset.id; render(); } // appui long sans glisser : sélection
    };
    on("pointerup", dDrop); on("pointercancel", () => { if (dArm && dragP) return; dEnd(); dragP = null; });
    on("click", ev => { if (dEat && ev.target.closest(".tmg.fl")) { ev.stopPropagation(); ev.preventDefault(); } }, true);
    on("change", ev => {
      const t = ev.target;
      if (t.dataset && t.dataset.c === "tagfirst") { UI.tagfirst = t.checked; saveUI(); return; }
      if (t.dataset && t.dataset.c === "favc") { dset("fav.c", t.value); render(); return; }
      if (t.dataset && t.dataset.c === "finnom") { const f = finBy(dFin), n = t.value.trim().slice(0, 24); if (f && n && f.nom !== n) { f.nom = n; saveDesign(); toast(`Finition renommée : ${mB(n)}`); } render(); return; }
      if (t.dataset && t.dataset.c === "finlk") { const f = finBy(dFin), k = t.dataset.k; if (f && t.value && !f[k].includes(t.value)) { f[k].push(t.value); saveDesign(); } render(); return; }
      if (t.dataset && t.dataset.c === "fcol") { act("set", { dataset: { k: t.dataset.k, v: t.value, col: "1" } }); return; }
      if (t.dataset && t.dataset.c === "tact") { TSRC = TSRCS[t.value] ? t.value : "merge"; const b = t.closest(".tedit"); b.querySelector(".tmerge").innerHTML = tsrcOpts(t.dataset.id); b.querySelector(".tgo").textContent = TSRCS[TSRC][1]; return; } // sur place : garde le nom et la couleur en cours de saisie
      if (t.dataset && t.dataset.c === "tagord") { const v = t.value; if (v === "mine" && !(UI.tagmine || []).length) UI.tagmine = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr")).map(x => x.id); UI.tagord = v; saveUI(); render(); return; }
      if (t.dataset && (t.dataset.c === "cimg" || t.dataset.c === "cfit" || t.dataset.c === "czoom") && ficheId && DB[ficheId]) { const id = DB[ficheId].card.id, o = CS[id] || {};
        if (t.dataset.c === "cimg") { if (t.value) o.img = t.value; else delete o.img; } else if (t.dataset.c === "czoom") { if (t.value) o.zoom = +t.value; else delete o.zoom; } else { if (t.value) { const [a, b] = t.value.split("|"); o.fit = a; o.anc = b; } else { delete o.fit; delete o.anc; } }
        if (Object.keys(o).length) CS[id] = o; else delete CS[id]; saveCS(); render(); return; }
      if (t.dataset && t.dataset.c === "ednum") { const n = parseInt(t.value, 10); if (n > 0) edBouge(t.dataset.k, t.dataset.id, "n" + n); else render(); return; }
      if (t.dataset && t.dataset.c === "tcolp") { const b = t.closest(".tedit"); b.style.setProperty("--c", t.value); TDR = { id: t.dataset.id, emo: b.querySelector(".temo").value, name: b.querySelector(".tname").value, col: t.value }; return; }
      if (t.dataset && t.dataset.c === "vbgc") { const d = draftV(); if (!d.bg) return; d.bg = { k: d.bg.k, c: [...(d.bg.c || VBG[d.bg.k][1])] }; d.bg.c[+t.dataset.i] = t.value; render(); if (sheet) renderSheet(); return; }
      if (t.dataset && t.dataset.c === "thcolp") { const th = (UI.themes || []).find(x => x.id === t.dataset.id); if (!th) return; th.color = t.value; saveUI(); render(); return; }
      if (!t.dataset || t.dataset.c !== "font" || !t.files || !t.files[0]) return; const f = t.files[0];
      if (f.size > 2.5e6) { toast("Police trop lourde (2 Mo max)."); return; }
      f.arrayBuffer().then(buf => installFont(f.name.replace(/\.[^.]+$/, ""), buf).then(() => { idbSet("font", { name: FONT, buf }).catch(() => {}); fontLooks("Ma police"); edit(L => { L.typo = Object.assign({ preset: "Ma police" }, TPRE["Ma police"]); }); toast(`Police ${mB(FONT)} installée`); render(); })).catch(() => toast("✕ Ce fichier n'est pas une police lisible."));
    });
    let hT = null, hFired = false;
    on("pointerdown", ev => { const b = ev.target.closest("[data-hint]"); if (!b || b.dataset.long) return; hFired = false; hT = setTimeout(() => { hFired = true; toast(HINTS[b.dataset.hint], 4200); }, 550); });
    ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(n => on(n, () => clearTimeout(hT), true));
    on("click", ev => { if (hFired && ev.target.closest("[data-hint]")) { ev.stopImmediatePropagation(); ev.preventDefault(); hFired = false; } }, true);
    let ftT = null, ftFired = false;
    on("pointerdown", ev => { const b = ev.target.closest('.ft[data-a=ftag],.ft[data-a=pktag],.ft[data-a=pktheme]'); if (!b) return; ftFired = false; ftT = setTimeout(() => { ftFired = true; haptic(); act("edvoir", b); }, 550); });
    ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(n => on(n, () => clearTimeout(ftT), true));
    on("click", ev => { if (ftFired && ev.target.closest(".ft")) { ev.stopImmediatePropagation(); ev.preventDefault(); ftFired = false; } }, true);
    on("click", ev => { const el = ev.target.closest("[data-a]"); if (!el || !(root.contains(el) || FBAR && FBAR.contains(el) || PKH && PKH.contains(el) || BARH && BARH.contains(el) || DCOL && DCOL.contains(el) || SITEH.some(h => h.contains(el)) || WVH.some(h => h.contains(el)))) return; if (el.tagName === "A") return; ev.preventDefault(); if (!el.classList.contains("tile")) haptic(); act(el.dataset.a, el); });
    let qT;
    on("scroll", ev => { const b = ev.target; if (b && b.classList && b.classList.contains("dbody")) { const p = b.closest(".prof"); if (p) p.classList.toggle("sc", b.scrollTop > 200); } }, true);
    on("input", ev => { const T = ev.target, C = T.classList; if (!C) return; if (C.contains("edemo") && !ev.isComposing) { T.value = unEmo(T.value, T.dataset.v); T.dataset.v = T.value; }
      const b = T.closest(".tedit"), id = b && b.querySelector(".ednum") && b.querySelector(".ednum").dataset.id; if (id && (C.contains("themo") || C.contains("thname"))) THDR = { id, emo: b.querySelector(".themo").value, name: b.querySelector(".thname").value };
      if (id && (C.contains("temo") || C.contains("tname"))) TDR = { id, emo: b.querySelector(".temo").value, name: b.querySelector(".tname").value, col: b.querySelector('.edcol input').value }; });
    on("input", ev => { if (ev.target.dataset.c === "thq") { thSheet.q = ev.target.value; return; } if (ev.target.dataset.c === "tq") { tagSheet.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = root.querySelector(".tq"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; } if (ev.target.dataset.c === "q") { vmeta("q", ev.target.value); clearTimeout(qT); qT = setTimeout(() => { saveViews(); const pos = ev.target.selectionStart; render(); const q = root.querySelector(".q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); } });
    // pendant le défilement de la collection, les cadres animés sont en pause (fluidité, ex. vue Favoris en cadre doré)
    let dfT = 0;
    on("scroll", ev => { const b = ev.target; if (!b.classList || !b.classList.contains("body")) return; vFill(); if (!b.classList.contains("defil")) b.classList.add("defil"); clearTimeout(dfT); dfT = setTimeout(() => b.classList.remove("defil"), 160); }, { capture: true, passive: true });
    addEventListener("resize", vResize);
    // balayage gauche/droite dans la fiche
    let sx = null, sy = null;
    on("touchstart", ev => { sx = null; if (!ev.target.closest(".fiche") || ev.target.closest(".fstyle,.ftags,.qbar,.fmore,.fbar,.fscr,input,select,textarea")) return; sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }, { passive: true });
    on("touchend", ev => { if (sx == null) return; const dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) act("nav", { dataset: { d: dx < 0 ? 1 : -1 } }); }, { passive: true });
    // inclinaison de la carte au doigt
    on("pointermove", ev => { const c = ev.target.closest(".fcard .cd"); if (!c || ev.pointerType === "mouse" && !ev.buttons) return; const b = c.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width - .5, y = (ev.clientY - b.top) / b.height - .5; c.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 20}deg)`; });
    on("pointerleave", ev => { const c = root.querySelector(".fcard .cd"); if (c) c.style.transform = ""; }, true);
    render();
  }
  /* bouton « Collection » de la barre WikiMasters : toucher = la page du site, comme toujours ; appui long = Ma collection de WikiUI, gardée pour comparer et dépanner (0.51.1).
     Seuls nos propres écouteurs : on n'appuie jamais à la place du joueur. */
  (() => {
    let t = null, lp = false, sx = 0, sy = 0;
    const link = x => { const a = x && x.closest && x.closest("a[href]"); if (!a || (root && root.contains(a))) return null; try { return /^\/collection\/?$/.test(new URL(a.href, location.href).pathname) ? a : null; } catch (e) { return null; } };
    document.addEventListener("pointerdown", ev => { if (UI.off) return; const a = link(ev.target); if (!a) return; lp = false; sx = ev.clientX; sy = ev.clientY; clearTimeout(t); t = setTimeout(() => { lp = true; haptic(); designOpen = false; PROFX = false; act("open"); }, 550); }, true);
    ["pointerup", "pointercancel", "pointermove"].forEach(n => document.addEventListener(n, ev => { if (n === "pointermove" && (ev.clientX - sx) ** 2 + (ev.clientY - sy) ** 2 < 100) return; clearTimeout(t); }, true));
    document.addEventListener("click", ev => { if (!lp || !link(ev.target)) return; lp = false; ev.preventDefault(); ev.stopImmediatePropagation(); }, true);
    document.addEventListener("contextmenu", ev => { if (!UI.off && link(ev.target)) ev.preventDefault(); }, true);
    const st = document.createElement("style"); st.textContent = 'a[href="/collection"],a[href$="/collection"]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'; const put = () => (document.head || document.documentElement).appendChild(st); if (document.head) put(); else document.addEventListener("DOMContentLoaded", put);
  })();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  // chargement de la collection mémorisée (et reprise de l'ancien stockage)
  (async () => {
    try {
      const old = load("cards", null);
      idbGet("font").then(x => { if (x && x.buf) return installFont(x.name, x.buf).then(() => { if ([...Object.values(D.look), ...Object.values(DR), ...D.fins.map(f => f.look), ...Object.values(FDR)].some(L => L.typo && L.typo.preset === "Ma police")) fontLooks("Ma police"); }); }).catch(() => {});
      if (DEV) idbGet("netlog").then(x => { if (Array.isArray(x)) NETLOG = x.concat(NETLOG).slice(-NET_MAX); }).catch(() => {});
      const saved = await idbGet("cards");
      const base = saved || old || {};
      for (const [id, e] of Object.entries(base)) if (!DB[id] && e && e.card) DB[id] = slim(e);
      if (old) { localStorage.removeItem(K + "cards"); idbSet("cards", DB); }
    } catch (e) { console.warn("[WikiUI] IndexedDB indisponible", e); }
    dbReady = true; const mig = saleMigrate(); saleCap(); saveCards(); render(); rsvSoon();
    if (mig && UI.open && all().length) setTimeout(() => sync(false), 1500);
    if (UI.open && !all().length) sync(true);
  })();
  setInterval(sellWatch, 700); // fenêtre « Mettre aux enchères » du site : lecture seule
  // le site est une application d'une seule page : si son code retire notre bloc, on le remet
  setInterval(() => { if (document.body && !document.getElementById("wcx")) { root = null; mount(); } }, 2000);
})();
