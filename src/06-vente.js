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

