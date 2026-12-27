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
  /* source d'une étiquette : fusionner dans une autre, copier les cartes d'une autre, prendre les cartes d'un thème */
  let TSRC = "merge";
  const TSRCS = { merge: ["Fusionner dans une étiquette", "Fusionner", "Fusionner dans…"], dup: ["Dupliquer à partir d'une étiquette", "Dupliquer", "Étiquette à copier…"], theme: ["Créer à partir d'un thème", "Créer", "Choisir un thème…"] };
  const themeOpts = () => (UI.themes || []).map(x => `<option value="${esc(x.id)}">${esc((x.emo ? x.emo + " " : "") + x.name)} (${themeCount(x)})</option>`).join("");
  const tsrcOpts = id => `<option value="">${TSRCS[TSRC][2]}</option>` + (TSRC === "theme" ? themeOpts() : tagOrder(allTagsUse(), null).filter(x => x.id !== id).map(x => `<option value="${x.id}">${esc(x.name)} (${x.n})</option>`).join(""));
  /* pose une étiquette sur des cartes, par paquets ; les exemplaires en vente (verrouillés) sont laissés de côté */
  async function tagSpread(ids, tag) { const g = { id: tag.id, name: tag.name, color: tag.color }; for (const part of chunks(ids, 200)) await setTag(part, g, true); patchCardsAdd(ids, g); }
  function tagEditHTML(t, list) {
    return `<div class="tedit thed" style="--c:${esc(t.color)}"><div class="tedb">
      <input type="text" class="tname" value="${esc(t.name)}" maxlength="48" aria-label="Nom de l'étiquette">
      <div class="sw">${TCOLS.map(c => `<button class="${c === t.color ? "on" : ""}" style="background:${c}" data-a="tcol" data-v="${c}" aria-label="Couleur ${c}"></button>`).join("")}${cpick(t.color, "tcolp", "")}</div>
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
    for (const v of VIEWS) if ((v.tags || []).includes(a)) v.tags = [...new Set(v.tags.map(x => x === a ? b : x))]; saveViews(); finRelink("tags", a, b);
    return ids.length;
  }
  async function tagDelete(a) {
    const n = all().filter(e => (e.tags || []).some(t => t.id === a)).length;
    await rest("DELETE", `user_card_tags?tag_id=eq.${a}`); await rest("DELETE", `tags?id=eq.${a}`);
    patchLocalTag(a, ts => ts.filter(x => x.id !== a));
    TAGS = TAGS.filter(x => x.id !== a); store("tags", TAGS);
    UI.tagmine = (UI.tagmine || []).filter(x => x !== a); saveUI();
    for (const v of VIEWS) if ((v.tags || []).includes(a)) v.tags = v.tags.filter(x => x !== a); saveViews(); finRelink("tags", a);
    return n;
  }
