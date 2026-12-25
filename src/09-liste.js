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
