  /* ---------- cartes en vente ou parties (0.38) ----------
     Une carte en vente ou partie n'est plus dans DB (la collection) : elle attend dans la RÉSERVE, avec ses étiquettes.
     ASIDE[id] = { e, at, k, fin, part } : k « sale » (en vente, fin = heure de fin ou null si inconnue) ou « gone » (partie, gardée 30 jours au cas où elle reviendrait).
     part = un exemplaire parmi plusieurs : la carte reste aussi dans la collection.
     La liste de WikiMasters fait foi : settle() range chaque carte après une synchro. Aucune requête en plus. */
  let ASIDE = load("aside", {}), saleSheet = false;
  const SALEPAD = 10 * 60e3; // le site met un moment à conclure une enchère
  const saleEnd = x => (x.fin || x.at + 864e5) + SALEPAD; // fin inconnue : 24 h au plus
  const onSale = id => { const x = ASIDE[id]; return !!x && x.k === "sale" && !x.part && Date.now() < saleEnd(x); };
  const sales = () => Object.entries(ASIDE).filter(([, x]) => x.k === "sale").sort((a, b) => saleEnd(a[1]) - saleEnd(b[1]));
  const saleDue = () => sales().some(([, x]) => saleEnd(x) < Date.now() && saleEnd(x) > (META.syncedAt || 0)); // une enchère s'est terminée depuis la dernière synchro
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
  function saleStart(id, fin) {
    const e = DB[id] || (ASIDE[id] && ASIDE[id].e); if (!e) return false;
    const part = (e.count || 1) > 1; ASIDE[id] = { e, at: Date.now(), k: "sale", fin: fin || null }; if (part) ASIDE[id].part = true; else delete DB[id];
    saveCards(); saveAside(); return true;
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
    saveAside(); return r;
  }
  const saleTime = x => {
    const t = x.fin || 0; if (saleEnd(x) < Date.now()) return "Terminée, à vérifier";
    if (!t) return "Fin inconnue";
    const d = new Date(t), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return t < Date.now() ? "Se termine" : "Fin " + (d.toDateString() === new Date().toDateString() ? "" : `le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} `) + "à " + h;
  };
  function saleSheetHTML() {
    const L = sales();
    return `<div class="scrim" data-a="salesx"></div><div class="sheet float sls"><div class="grab"></div><h4>En vente · ${L.length}</h4>
      <div class="slb">${L.map(([id, x]) => { const p = priceOf(x.e); return `<div class="slr"><div class="tile">${card(x.e, true)}</div><div class="slt"><b>${esc(x.e.card.wikipedia_title)}</b><span>${saleTime(x)}</span><small>${p ? `prix moyen ${nf(p.avg)} W` : "prix moyen inconnu"}${x.part ? " · un exemplaire sur " + x.e.count : ""}</small></div><button class="btn ghost" data-a="saleback" data-id="${id}">${x.part ? "Retirer" : "Remettre"}</button></div>`; }).join("")}</div>
      <p class="sm">Vendue, une carte disparaît à la synchro. Invendue, elle revient dans ta collection avec ses étiquettes. « ${L.every(([, x]) => x.part) ? "Retirer" : "Remettre"} » sert si WikiUI s'est trompée.</p>
      <div class="row end"><button class="btn ghost" data-a="salesx">Fermer</button><button class="btn" data-a="sync">Vérifier maintenant</button></div></div>`;
  }
  /* cadenas d'avant la 0.38 : les récents vont dans la réserve, les autres sont triés à la première synchro */
  function saleMigrate() {
    const old = load("locked", null); if (!old) return false;
    let n = 0; for (const [id, at] of Object.entries(old)) { n++; if (Date.now() - at < 864e5 && saleStart(id, null)) ASIDE[id].at = at; }
    saveAside(); try { localStorage.removeItem(K + "locked"); } catch (e) {}
    if (n) { META.syncedAt = 0; saveMeta(); } return n > 0;
  }
  /* file de prix : les cartes parties en sortent d'elles-mêmes */
  function qClean() { if (!dbReady || !QUEUE.length || !all().length) return; const Q = QUEUE.filter(id => DB[id]); if (Q.length !== QUEUE.length) { QUEUE = Q; saveQ(); } }

