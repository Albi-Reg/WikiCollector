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
