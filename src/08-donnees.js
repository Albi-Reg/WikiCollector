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

