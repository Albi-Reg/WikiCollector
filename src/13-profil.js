  /* ---------- mini page Profil ---------- */
  const avatarHTML = () => { const a = ACC || {}; return a.avatar ? `<img alt="" src="${esc(prox(a.avatar))}" data-raw="${esc(a.avatar)}" style="object-position:${+a.ax || 50}% ${+a.ay || 50}%">` : `<span>${esc(((a.user) || "?").slice(0, 1).toUpperCase())}</span>`; };
  const SYNCI = () => `<svg class="sy${syncing ? " spin" : ""}" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M18 2.5v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  let PSTAT = null; // bloc de stats déplié (appui long)
  const PBLK_DEF = ["w", "c", "p", "d"];
  const pblkSlots = () => { const v = UI.pblk; return Array.isArray(v) && v.length === 4 ? v : PBLK_DEF.slice(); };
  /* stats proposées pour les 4 blocs du profil (choix dans les détails d'un bloc) */
  function pstatDefs(L, H, o) {
    const pct = n => o.tot ? Math.round(n / o.tot * 100) + " % de la collection" : "";
    let val = 0, nval = 0, fav = 0, tagged = 0; const by = {};
    for (const e of L) { const n = e.count || 1, p = priceOf(e); if (p && p.avg) { val += p.avg * n; nval++; } if (e.starred) fav++; if ((e.tags || []).length) tagged++; const r = rarOf(e); by[r] = (by[r] || 0) + n; }
    const nt = allTagsUse().length, extra = o.tot - o.uniq, STK = ico('<rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h9A1.5 1.5 0 0 1 20 4.5v12a1.5 1.5 0 0 1-1.5 1.5H15"/>');
    const D0 = {
      w: { n: "Wikibidous", ic: IC.price, big: o.a.balance != null ? nf(o.a.balance) : "—", lbl: "wikibidous", sub: o.mx != null ? `max ${nf(o.mx)} · moy. ${nf(o.avg)}` : "" },
      c: { n: "Cartes au total", ic: STK, big: nf(o.tot), lbl: "cartes au total", sub: `${nf(o.uniq)} uniques` },
      u: { n: "Cartes uniques", ic: STK, big: nf(o.uniq), lbl: "cartes uniques", sub: `sur ${nf(o.tot)} au total` },
      p: { n: "Boosters", ic: IC.recent, big: nf(o.packs), lbl: "boosters ouverts", sub: o.a.packsTotal != null ? "" : "comptés par la surcouche" },
      d: { n: "Cartes par jour", ic: IC.rarity, big: o.days ? (Math.round(o.tot / o.days * 10) / 10).toLocaleString("fr-FR") : "—", lbl: "cartes par jour", sub: o.days ? `sur ${nf(o.days)} jours` : "" },
      v: { n: "Valeur estimée", ic: IC.price, big: nf(Math.round(val)), lbl: "W de valeur estimée", sub: `${nf(nval)} cartes au prix connu` },
      f: { n: "Favoris", ic: IC.staro, big: nf(fav), lbl: "favoris", sub: pct(fav) },
      x: { n: "Doublons", ic: IC.pages, big: nf(extra), lbl: "exemplaires en trop", sub: `${nf(L.filter(e => (e.count || 1) > 1).length)} cartes ×2 et plus` },
      t: { n: "Étiquettes", ic: IC.tag, big: nf(nt), lbl: "étiquettes", sub: `${nf(tagged)} cartes étiquetées` }
    };
    for (const r of ["L", "UR", "SR", "R"]) D0["r" + r] = { n: "Cartes " + r, ic: IC.rarity, big: nf(by[r] || 0), lbl: `cartes ${RN[r].toLowerCase()}`, sub: pct(by[r] || 0) };
    return D0;
  }
  function pstatHTML(k, L, H, ST, SL) {
    const i = +String(k).slice(1), id = SL[i] || "w", body = pstatBody("k-" + id, L, H);
    const pick = `<div class="pchoose"><small>Afficher dans ce bloc</small><div class="row">${Object.keys(ST).map(x => `<button class="chip${x === id ? " on" : ""}" data-a="pblk" data-i="${i}" data-v="${x}">${esc(ST[x].n)}</button>`).join("")}</div></div>`;
    return `<div class="psd">${body}${pick}</div>`;
  }
  function pstatBody(k, L, H) {
    const a = ACC || {};
    if (k === "k-c") { const by = {}; for (const e of L) { const r = rarOf(e); by[r] = (by[r] || 0) + (e.count || 1); } return `<div class="pdx">${RAR.slice().reverse().map(r => `<span><b class="bt-${r}">${r}</b>${nf(by[r] || 0)}</span>`).join("")}</div>`; }
    if (k === "k-w") { const h = load("balh", []); if (!h.length) return `<div class="pdx"><span>Pas encore de relevé.</span></div>`; const mn = Math.min(...h.map(x => x.b)); return `<div class="pdx"><span>min ${nf(mn)}</span><span>max ${nf(Math.max(...h.map(x => x.b)))}</span><span>${h.length} relevés depuis le ${new Date(h[0].t).toLocaleDateString("fr-FR")}</span>${h.length > 1 ? sparkSVG(h.slice(-40).map(x => x.b)) : ""}</div>`; }
    if (k === "k-p") return `<div class="pdx"><span>${a.packs != null ? nf(a.packs) + " paquet(s) disponible(s)" : "Paquets disponibles : inconnu"}</span>${a.humanAt ? `<span>Vérification anti-robot : ${ago(Date.parse(a.humanAt) || a.humanAt)}</span>` : ""}</div>`;
    if (k === "k-d") { const d = {}; for (const e of L) { const t = (e.obtained_at || "").slice(0, 10); if (t) d[t] = (d[t] || 0) + 1; } const keys = Object.keys(d).sort().slice(-7); if (!keys.length) return `<div class="pdx"><span>—</span></div>`; const mx = Math.max(...keys.map(x => d[x])); return `<div class="pbars">${keys.map(x => `<div><b>${d[x]}</b><i style="height:${Math.max(4, Math.round(d[x] / mx * 72))}%"></i><small>${x.slice(8, 10)}/${x.slice(5, 7)}</small></div>`).join("")}</div>`; }
    if (k === "k-v") { const top = L.map(e => [e, priceOf(e)]).filter(x => x[1] && x[1].avg).sort((x, y) => y[1].avg - x[1].avg).slice(0, 5); return top.length ? `<div class="pdx">${top.map(([e, p]) => `<span>${esc(e.card.wikipedia_title)} · <b>${nf(p.avg)} W</b></span>`).join("")}</div>` : `<div class="pdx"><span>Aucun prix connu : touche ₩ dans une fiche.</span></div>`; }
    return "";
  }
  function profileHTML() {
    const L = all(), tot = L.reduce((a, e) => a + (e.count || 1), 0), uniq = new Set(L.map(e => e.card.id)).size;
    const ts = L.map(e => Date.parse(e.obtained_at)).filter(x => x > 0), first = ts.length ? Math.min(...ts) : 0, days = first ? Math.max(1, Math.round((Date.now() - first) / 864e5)) : 0;
    const H = load("balh", []).map(x => x.b), a = ACC || {}, mx = H.length ? Math.max(...H) : null, avg = H.length ? Math.round(H.reduce((p, x) => p + x, 0) / H.length) : null;
    const packs = a.packsTotal ?? load("packsOpened", 0);
    const SL = pblkSlots(), ST = pstatDefs(L, H, { tot, uniq, days, mx, avg, packs, a });
    const blk = (i) => { const d = ST[SL[i]] || ST.w, cls = "k-" + "wcpd"[i], k = "s" + i; return `<div class="pb ${cls}${PSTAT === k ? " open" : ""}" data-long="pstat" data-k="${k}"><b>${d.big}</b><span>${d.lbl}</span>${d.sub ? `<small>${d.sub}</small>` : ""}<i>${d.ic}</i></div>`; };
    return `<div class="design prof rg"><header class="hd"><i class="hav">${avatarHTML()}</i><div class="tt"><b>Profil</b><small>WikiUI${a.at ? " · relevé " + ago(a.at) : ""}</small></div><button class="ic xr" data-a="dclose" aria-label="Fermer">✕</button></header>
      <div class="dbody">
        <div class="pban">${a.banner ? `<img alt="" src="${esc(prox(a.banner))}" data-raw="${esc(a.banner)}" style="object-position:${+a.bx || 50}% ${+a.by || 50}%${(+a.bz || 1) > 1 ? `;transform:scale(${+a.bz});transform-origin:${+a.bx || 50}% ${+a.by || 50}%` : ""}">` : ""}</div>
        <div class="phead"><i>${a.avatar ? `<img alt="" src="${esc(prox(a.avatar))}" data-raw="${esc(a.avatar)}" style="object-position:${+a.ax || 50}% ${+a.ay || 50}%">` : esc(((a.user) || "?").slice(0, 1).toUpperCase())}</i><div><b>${esc(a.user || "Joueur")}</b>${a.title ? `<em>${esc(a.title.ic)} ${esc(a.title.t)}</em>` : ""}</div></div>
        <div class="pstats">${blk(0)}${blk(1)}${blk(2)}${blk(3)}
        </div>${PSTAT ? pstatHTML(PSTAT, L, H, ST, SL) : ""}
        <div class="psync"><span class="sm">${PSTAT ? "" : "Appui long sur un bloc : détails.<br>"}${syncing ? `${syncing.full ? "Synchro complète" : "Synchro"}… page ${syncing.page} · ${syncing.n} cartes` : META.syncedAt ? "Collection synchronisée " + ago(META.syncedAt) : "Collection pas encore synchronisée"}</span><button class="ic psy" data-a="sync" data-long="fullsync" aria-label="Synchroniser (appui long : synchro complète)">${SYNCI()}</button></div>
        ${rsec("tags", "Étiquettes", tagsMgmtHTML())}${rsec("themes", "Thèmes", themesHTML())}${rsec("ui", "Interface", interfaceHTML())}${rsec("cards", "Affichage des cartes", cardsHTML())}
      </div></div>`;
  }
  function designHTML() {
    if (designOpen === "profile") return profileHTML();
    return playerDesignHTML();
  }
  /* ===== onglets développeur de l'éditeur « Affichage des cartes » (retirés quand DEV = false) ===== */
  const DEV_TABS = DEV ? [["cadres", "Cadres"], ["finitions", "Finitions"], ["dev", "Outils"]] : [];
  function devTabBody() {
    const R2 = D.rar[dRar], F = D.fin[dFin];
    let body = "";
    if (dTab === "cadres") body = `<button class="btn dcopy" data-a="dcopy" data-k="rar">Enregistrer pour ce cadre (${dRar})</button><div class="grp"><span>Cadre · ${RN[dRar]}</span><div class="row">${Object.entries(RST).map(([v, l]) => dchip("R.style", v, l)).join("")}</div>
      <div class="cols">${R2.style === "uni" ? dcol("R.mid", "Couleur") : dcol("R.dark", R2.style === "arc" ? "Couleur 1" : "Sombre") + dcol("R.mid", R2.style === "arc" ? "Couleur 2" : "Moyen") + dcol("R.light", R2.style === "arc" ? "Couleur 3" : "Clair")}</div>
      ${R2.style === "uni" ? "" : drng("R.angle", "Angle", 0, 360, 5, "°")}</div>
      <div class="grp"><span>Brillance du cadre</span><div class="row">${dchip("R.anim", true, "Animée", "b")}${dchip("R.anim", false, "Fixe", "b")}${dchip("R.spark", true, "✦ Étincelles", "b")}${dchip("R.spark", false, "Sans étincelles", "b")}</div>${drng("R.speed", "Vitesse (s)", 1, 14, 0.5)}${drng("R.halo", "Halo", 0, 1, 0.05)}</div>
      <div class="grp"><span>Finition de cette rareté</span><p class="sm">Appliquée : <b>${FINS[finOf(dRar)]}</b> ${R2.fin ? "(propre à " + RN[dRar] + ")" : "(finition par défaut)"}</p><div class="row">${dchip("R.fin", "", "Celle par défaut")}${Object.entries(FINS).map(([v, l]) => dchip("R.fin", v, l)).join("")}</div></div>
      <div class="row"><button class="btn ghost" data-a="dresetpart">Rétablir ${RN[dRar]}</button></div>`;
    if (dTab === "finitions") body = `<div class="grp"><span>Finition par défaut (toutes raretés)</span><div class="row">${Object.entries(FINS).map(([v, l]) => dchip("finDefault", v, l)).join("")}</div></div>
      <div class="grp"><span>Modifier une finition</span><div class="row">${Object.entries(FINS).map(([v, l]) => `<button class="chip${dFin === v ? " on" : ""}" data-a="dfin" data-v="${v}">${l}</button>`).join("")}</div></div>
      <button class="btn dcopy" data-a="dcopy" data-k="fin">Enregistrer pour cette finition (${FINS[dFin]})</button>
      <div class="grp"><span>${FINS[dFin]} · intérieur</span><div class="cols">${dcol("F.paper", "Papier")}${dcol("F.ink", "Encre")}</div>${drng("F.alpha", "Opacité du papier", 0, 1, 0.05)}</div>
      <div class="grp"><span>Texture</span><div class="row">${Object.entries(TEX).map(([v, l]) => dchip("F.tex", v, l)).join("")}</div>${F.tex === "none" ? "" : drng("F.texO", "Intensité", 0, 1, 0.05) + drng("F.texS", "Échelle", 0.4, 3, 0.1)}</div>
      <div class="grp"><span>Effet sur l'image</span><div class="row">${dchip("F.img", true, "Appliquer à l'image", "b")}${dchip("F.img", false, "Image intacte", "b")}</div>${F.img ? drng("F.imgI", "Intensité", 0, 1, 0.05) : ""}${dFin === "verre" ? drng("F.blur", "Flou du verre", 0, 1, 0.05) : ""}</div>
      <div class="grp"><span>Brillance</span><div class="row">${Object.entries(SHI).map(([v, l]) => dchip("F.shine", v, l)).join("")}</div>${F.shine === "none" ? "" : `${F.shine === "paillettes" ? "" : drng("F.shO", "Intensité", 0, 1, 0.05)}<div class="row2">${dsel("F.blend", Object.entries(BLEND), "Mélange")}${dsel("F.anim", [[true, "Animée"], [false, "Fixe"]], "Animation", "b")}</div>`}</div>
      <p class="sm">Pour voir une finition sur la carte d'aperçu, choisis-la dans « Finition de cette rareté » (onglet Cadres) ou comme finition par défaut.</p>
      <div class="row"><button class="btn ghost" data-a="dresetpart">Rétablir ${FINS[dFin]}</button></div>`;
    if (dTab === "dev") body = `<div class="grp"><span>Carte d'exemple de l'aperçu</span><div class="row">${SAMPLES.map(([k, l]) => `<button class="chip${SAMPLE === k ? " on" : ""}" data-a="dsample" data-v="${k}">${l}</button>`).join("")}</div><p class="sm">Pour tester les cas extrêmes ; s'applique à toutes les raretés de l'aperçu, rien n'est enregistré.</p></div>` + accHTML() + netHTML() + badgeDevHTML() + `<div class="grp"><span>Historique des prix</span>${drng("histMin", "Seuil (W)", 0, 500, 5)}<p class="sm">Au toucher de ₩, l'historique semaine par semaine est gardé pour les cartes dont le prix moyen atteint ce seuil (courbe dans le bandeau d'infos de la fiche).</p></div>` + `<div class="grp"><span>CSS libre</span><textarea class="css" data-dp="css" spellcheck="false" placeholder="#wcx .cd.r-SR{--frame:linear-gradient(115deg,#8A5E12,#FFF4C8,#7A5210)}">${esc(D.css || "")}</textarea>
      <p class="sm">S'ajoute après tous les réglages. Classes : #wcx .cd (carte), .pp (intérieur), .r-C .r-PC .r-R .r-SR .r-UR .r-L (raretés, variable --frame), .f-standard .f-relief .f-negatif .f-poly .f-verre .f-letterpress .f-nuit (finitions), .nm (nom), .im (image), .sb (stats), .sh (calque de brillance), .cd.mini (vignettes).</p></div>
      <div class="grp"><span>Partager ce design</span><div class="row"><button class="btn" data-a="dexport" data-v="file">Exporter wcx-design.json</button><button class="btn ghost" data-a="dexport" data-v="copy">Copier le code</button><button class="btn ghost" data-a="dimport">Importer…</button></div>
      <p class="sm">Envoie le fichier à Claude pour en faire le design par défaut de la prochaine version.</p><input class="dfile" type="file" accept="application/json,.json" hidden></div>
      <div class="row"><button class="btn danger" data-a="dreset">Revenir au design livré</button></div>`;
    return body;
  }
  function exportDesign(how) {
    const txt = JSON.stringify(D, null, 2);
    if (how === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Code du design copié"), () => prompt("Copie ce code :", txt)); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = "wcx-design.json"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("wcx-design.json exporté");
  }

