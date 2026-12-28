  /* ---------- Réglages de la surcouche (⚙) : sections repliables ---------- */
  const RSI = { tags: () => IC.tag, themes: () => IC.book, ui: () => IC.sliders, cards: () => IC.cardi };
  function rsec(k, title, html) { const op = setOn() ? !!(UI.rset || {})[k] : (UI.rsec || {})[k] !== false; return `<button class="sec${op ? " op" : ""}" data-a="rsec" data-v="${k}" aria-expanded="${op}"><span>${RSI[k] ? `<i class="si">${RSI[k]()}</i>` : ""}${title}</span>${IC.group}</button>${op ? `<div class="secb">${html}</div>` : ""}`; }
  // icône + libellé d'une étiquette : 1 emoji → dans le carré et retiré du texte ; plusieurs → le 1er dans le carré, nom complet en texte
  function tagFace(name) {
    const all = name.match(new RegExp(EMO.source, "gu")) || [];
    if (!all.length) return ["#", name];
    if (all.length === 1) return [all[0], name.replace(all[0], "").trim()];
    return [all[0], name];
  }
  let TEDIT = null, THEDIT = null, SHOWED = null;
  const TCOLS = ["#ef4444", "#fb923c", "#f59e0b", "#facc15", "#a3e635", "#4ade80", "#34d399", "#2dd4bf", "#38bdf8", "#3b82f6", "#6366f1", "#a78bfa", "#c084fc", "#f472b6", "#f4a4c0", "#9ca3af", "#4A4F57", "#F2EFE8", "#0B0B0D"];
  const cpick = (col, k, id) => { const own = col && !TCOLS.includes(col); return `<label class="cp${own ? " on" : ""}" style="${own ? "background:" + esc(col) : ""}" aria-label="Autre couleur">${own ? "" : "＋"}<input type="color" data-c="${k}" data-id="${id}" value="${/^#[0-9a-f]{6}$/i.test(col || "") ? col : "#888888"}"></label>`; };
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
