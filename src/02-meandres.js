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
