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

