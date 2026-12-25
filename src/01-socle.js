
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
  let SCQ = null; const SCX = ["on", "sel", "ed", "f", "open", "drag", "moved", "wait", "pulse", "spin", "dis", "defil"];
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
