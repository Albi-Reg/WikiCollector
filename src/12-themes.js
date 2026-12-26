  /* ---------- Réglages > Thèmes ---------- */
  const themeCount = th => { const k = (th.kw || []).map(kwRe).filter(Boolean); if (!k.length) return 0; let n = 0; for (const e of all()) { const x = cardText(e.card); if (k.some(r => r.test(x))) n++; } return n; };
  const themeCards = th => { const k = (th.kw || []).map(kwRe).filter(Boolean); return all().filter(e => { const x = normT(e.card.wikipedia_title) + " " + normT(e.card.category || ""); return k.some(r => r.test(x)); }); };
  function themesHTML() {
    const TH = UI.themes || [];
    const am = UI.automode || "case";
    return `<p class="sm">Un thème range automatiquement toutes les cartes dont le titre ou la catégorie contient un de ses mots-clés, y compris les prochaines. Il sert au regroupement <b>Thème</b> et aux filtres. Gardé sur cet appareil.</p>
      <h5>Étiquettes auto à l'ouverture d'un paquet</h5><div class="row">${[["1", "Appliquer"], ["0", "Suggérer"]].map(([k, l]) => `<button class="chip${(UI.autoapply !== false) === (k === "1") ? " on" : ""}" data-a="autoapply" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">${UI.autoapply !== false ? "L'étiquette est posée quand tu passes à la carte suivante. Touche son bouton pour ne pas la poser. Les cartes passées avec <b>Encore N cartes</b> ne reçoivent rien." : "Rien n'est posé tout seul : touche son bouton pour poser l'étiquette proposée."} Dans la fiche d'une carte, elle est toujours seulement proposée.</p>
      <h5>Carte dans plusieurs thèmes à étiquette auto</h5><div class="row">${[["case", "Au cas par cas"], ["prio", "Priorité"], ["all", "Toutes"]].map(([k, l]) => `<button class="chip${am === k ? " on" : ""}" data-a="automode" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">${am === "case" ? "Une seule étiquette pré-cochée (celle du thème le plus haut dans la liste) ; touche une autre proposition pour la choisir à sa place." : am === "prio" ? "Seule l'étiquette du thème le plus haut dans la liste est retenue." : "Les étiquettes de tous les thèmes de la carte sont retenues ensemble."}${am !== "all" ? " Ordre de priorité : ↑ ↓ dans l'éditeur d'un thème." : ""}</p>
      <div class="tmg thl">${TH.map(t => `<div class="trow${THEDIT === t.id ? " ed" : ""}" style="--c:${esc(t.color || "#888")}"><i class="em" data-a="thedit" data-id="${t.id}">${esc(t.emo || "◆")}</i><span data-a="thedit" data-id="${t.id}">${esc(t.name)}</span><small>${themeCount(t)}</small></div>${THEDIT === t.id ? themeEditHTML(t) : ""}`).join("") || '<p class="sm">Aucun thème pour l\'instant.</p>'}</div>
      <div class="tnew"><input type="text" class="nth" data-c="nth" placeholder="Nouveau thème (ex. Football)" maxlength="40"><button class="btn" data-a="thnew">Créer</button></div>${amisHTML()}`;
  }
  let THDR = null; // emoji / nom en cours de saisie (gardés si autre chose redessine le panneau)
  /* cartes qui portent l'étiquette auto d'un thème sans en faire partie (ni d'un autre thème qui pose la même) */
  const thOut = t => { if (!t.auto) return []; const same = (UI.themes || []).filter(x => x.auto === t.auto); return all().filter(e => (e.tags || []).some(g => g.id === t.auto) && !themesOf(e.card).some(x => same.includes(x))); };
  function themeEditHTML(t) {
    const d = THDR && THDR.id === t.id ? THDR : t;
    const tags = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr"));
    return `<div class="tedit thed" style="--c:${esc(t.color || "#888")}"><div class="tedb">
      <div class="row"><input type="text" class="themo" value="${esc(d.emo || "")}" maxlength="8" placeholder="Emoji" aria-label="Emoji"><input type="text" class="thname" value="${esc(d.name)}" maxlength="40" aria-label="Nom du thème"></div>
      <div class="sw">${TCOLS.map(c => `<button class="${c === t.color ? "on" : ""}" style="background:${c}" data-a="thcol" data-id="${t.id}" data-v="${c}" aria-label="Couleur ${c}"></button>`).join("")}${cpick(t.color, "thcolp", t.id)}</div>
      <h5>Mots-clés · <b class="thn">${themeCount(t)}</b> carte(s)</h5>
      <div class="row">${(t.kw || []).map((w, k) => `<button class="chip bw" data-a="thkwdel" data-id="${t.id}" data-k="${k}">${esc(w)} ✕</button>`).join("") || '<span class="sm">Ajoute des mots : footballeur, stade, Coupe du monde…</span>'}</div>
      <div class="tnew"><input type="text" class="thkw" data-c="thkw" data-id="${t.id}" placeholder="Ajouter un mot-clé" maxlength="40"><button class="btn" data-a="thkwadd" data-id="${t.id}">Ajouter</button></div>
      <p class="sm kwh">ⓘ Mots entiers, pluriel compris : <b>acteur</b> trouve <b>acteurs</b>, pas <b>tracteur</b>. Ajoute <b>*</b> à la fin pour un début de mot : <b>act*</b> trouve acteur, actrice, activiste.</p>
      ${t.auto && (UI.automode || "case") !== "all" ? (() => { const L = UI.themes || [], i = L.indexOf(t); return `<div class="row thpr"><span class="bl">Priorité n° ${i + 1} / ${L.length}</span><button class="chip" data-a="thprio" data-id="${t.id}" data-d="-1" ${i ? "" : "disabled"} aria-label="Plus prioritaire">↑</button><button class="chip" data-a="thprio" data-id="${t.id}" data-d="1" ${i < L.length - 1 ? "" : "disabled"} aria-label="Moins prioritaire">↓</button></div>`; })() : ""}
      <h5>Étiquette automatique</h5>
      <div class="row thar"><select class="fsel thauto" aria-label="Étiquette du thème"><option value="">Aucune étiquette auto</option>${tags.map(x => `<option value="${x.id}" ${t.auto === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select><button class="btn ghost" data-a="thauto" data-id="${t.id}">Appliquer auto</button>${t.auto ? `<button class="btn dz" data-a="thautox" data-id="${t.id}">Retirer</button>` : ""}</div>
      ${t.auto && tagById(t.auto) ? (() => { const n = themeCards(t).filter(e => autoOk(e, t.auto)).length; return `<p class="sm"><b>${esc(tagById(t.auto).name)}</b> ${UI.autoapply !== false ? "est posée sur les nouvelles cartes du thème à l'ouverture d'un paquet, sauf si tu l'exclus" : "est proposée sur les nouvelles cartes du thème à l'ouverture d'un paquet"}.</p>${n ? `<div class="row"><button class="btn ghost" data-a="thapply" data-id="${t.id}">Appliquer aux ${n} carte${n > 1 ? "s" : ""} déjà en collection</button></div>` : ""}${(() => { const m = thOut(t).length; return m ? `<div class="row"><button class="btn dz" data-a="thclean" data-id="${t.id}">Retirer ${esc(tagById(t.auto).name)} des ${m} carte${m > 1 ? "s" : ""} hors thème</button></div>` : ""; })()}`; })() : ""}</div>
      <div class="tedf"><button class="ic dz" data-a="thdel" data-id="${t.id}" aria-label="Supprimer le thème" title="Supprimer le thème">${IC.trash}</button><span class="sp"></span><button class="ic sv" data-a="thsave" data-id="${t.id}" aria-label="Enregistrer" title="Enregistrer">${IC.disk}</button><button class="ic" data-a="thedit" data-id="" aria-label="Fermer" title="Fermer">✕</button></div></div>`;
  }
  function tagsMgmtHTML() {
    const mode = tordMode(), first = UI.tagfirst !== false;
    const list = tagOrder(allTagsUse(), null);
    const sel = TEDIT && list.find(t => t.id === TEDIT);
    return `<div class="tfix"><div class="tord1"><span>Ordre</span><select class="fsel tosel" data-c="tagord" aria-label="Ordre des étiquettes">${TORDS.map(([k, l]) => `<option value="${k}" ${mode === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label class="ck"><input type="checkbox" data-c="tagfirst" ${first ? "checked" : ""}>Utilisés en tête</label></div>
      ${sel && mode === "mine" ? `<div class="tmv"><button class="mv" data-a="tagmv" data-id="${sel.id}" data-d="top" aria-label="Tout au début">${IC.atop}</button><button class="mv" data-a="tagmv" data-id="${sel.id}" data-d="-1" aria-label="Avant">${IC.aup}</button><button class="mv" data-a="tagmv" data-id="${sel.id}" data-d="1" aria-label="Après">${IC.adn}</button><button class="mv" data-a="tagmv" data-id="${sel.id}" data-d="bottom" aria-label="Tout à la fin">${IC.abot}</button></div>` : ""}
      ${sel ? tagEditHTML(sel, list) : ""}</div>
      <div class="tmg fl${mode === "mine" ? " dd" : ""}">${list.map(t => { const [ic, lb] = tagFace(t.name); return `<span class="tpl${TEDIT === t.id ? " ed" : ""}" data-a="tedit" data-id="${t.id}" style="--c:${esc(t.color)}">${ic === "#" ? "" : `<i>${esc(ic)}</i>`}<span>${esc(lb)}</span><small>${t.n}</small></span>`; }).join("")}</div>
      <div class="tnew"><input type="text" class="ntag" data-c="ntag" placeholder="Nouvelle étiquette" maxlength="48"><button class="btn" data-a="newtag">Créer</button></div>
      ${(UI.themes || []).length ? `<div class="tnew"><select class="nthsel" aria-label="Créer une étiquette à partir d'un thème"><option value="">À partir d'un thème…</option>${themeOpts()}</select><button class="btn ghost" data-a="th2tag">Créer</button></div>` : ""}`;
  }
  /* fond de la vue (habillage + couleurs), comme les vitrines du prototype WikiCollector */
  const VBG = { "": ["Aucun", []], uni: ["Uni", ["#1D2B4A"]], rayures: ["Rayures", ["#F5B544", "#E8743B"]], nuit: ["Nuit étoilée", ["#14121C", "#FFFFFF"]], degrade: ["Dégradé", ["#1D2B4A", "#5B2A4A"]], pois: ["Pois", ["#14121C", "#F5B544"]] };
  function vbgStyle(bg) {
    if (!bg || !VBG[bg.k]) return "";
    const c = VBG[bg.k][1].map((d, i) => (bg.c && /^#[0-9a-f]{6}$/i.test(bg.c[i] || "") ? bg.c[i] : d)), [a, b] = c;
    const img = bg.k === "rayures" ? `repeating-linear-gradient(135deg,${a} 0 22px,${b} 22px 44px)`
      : bg.k === "nuit" ? `radial-gradient(1.2px 1.2px at 18px 24px,${b},transparent),radial-gradient(1px 1px at 70px 90px,${b},transparent),radial-gradient(1.6px 1.6px at 130px 40px,${b},transparent),radial-gradient(1px 1px at 160px 150px,${b},transparent),radial-gradient(1.3px 1.3px at 40px 140px,${b},transparent),radial-gradient(1px 1px at 110px 170px,${b}aa,transparent),radial-gradient(120% 80% at 50% 0%,${b}14,transparent)`
      : bg.k === "degrade" ? `linear-gradient(165deg,${a},${b})`
      : bg.k === "pois" ? `radial-gradient(${b} 2px,transparent 2.6px)` : `linear-gradient(${a},${a})`;
    const base = bg.k === "nuit" || bg.k === "pois" ? `,linear-gradient(${a},${a})` : ""; // la 1re couleur passe en calque d'image
    const size = bg.k === "nuit" ? "190px 190px,190px 190px,190px 190px,190px 190px,190px 190px,190px 190px,100% 100%,100% 100%" : bg.k === "pois" ? "22px 22px,100% 100%" : "auto";
    return `--vb:${a};background-color:#111316;background-image:${img}${base};background-size:${size}`; // couleur de fond sombre : c'est elle que Safari reprend autour de sa barre d'adresse
  }
  /* couleur de la barre de Safari : sombre tant que WikiUI est ouverte, rendue au site à la fermeture */
  let TCM = null, TCO;
  function themeColor(on) {
    if (on) { if (!TCM) { TCM = document.querySelector('meta[name="theme-color"]'); TCO = TCM ? TCM.getAttribute("content") : null; if (!TCM) { TCM = document.createElement("meta"); TCM.name = "theme-color"; TCM.dataset.wcx = "1"; document.head.appendChild(TCM); } } TCM.setAttribute("content", "#111316"); return; }
    if (!TCM) return; if (TCM.dataset.wcx) TCM.remove(); else if (TCO != null) TCM.setAttribute("content", TCO); TCM = null;
  }
  function vbgHTML(v) {
    const bg = v.bg || { k: "" }, cur0 = VBG[bg.k] ? bg.k : "", cols = VBG[cur0][1];
    return `<h4><i>${IC.img}</i>Fond de la vue</h4><div class="row">${Object.entries(VBG).map(([k, [l]]) => `<button class="chip vbgc${cur0 === k ? " on" : ""}" data-a="vbg" data-v="${k}" style="${k ? vbgStyle({ k }) + ";color:#F2EFE8;text-shadow:0 1px 3px #000" : ""}">${l}</button>`).join("")}</div>
      ${cols.length ? `<div class="row vbgcol">${cols.map((d, i) => { const c = (bg.c && bg.c[i]) || d; return `<label class="cp on" style="background:${esc(c)}" aria-label="Couleur ${i + 1}"><input type="color" data-c="vbgc" data-i="${i}" value="${esc(c)}"></label>`; }).join("")}<button class="chip" data-a="vbgreset">Couleurs d'origine</button></div>` : ""}`;
  }
  function interfaceHTML() {
    const W = UI.blurw || [];
    return `<h4>Main</h4><div class="row">${[["right", "Droitier"], ["left", "Gaucher"]].map(([k, l]) => `<button class="chip${(UI.hand || "right") === k ? " on" : ""}" data-a="hand" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">Gaucher : colonne d'étiquettes et boutons à gauche, barres du bas inversées.</p>
      <h4>Bouton Collection de WikiMasters</h4><div class="row">${[["0", "Ma collection"], ["1", "Collection du site"]].map(([k, l]) => `<button class="chip${(!!UI.colsite) === (k === "1") ? " on" : ""}" data-a="colsite" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">Ce que le bouton de la barre du bas ouvre. L'appui long ouvre l'autre.</p>
      <h4>Images floutées</h4><div class="row">${[["1", "Activé"], ["0", "Désactivé"]].map(([k, l]) => `<button class="chip${(!!UI.blur) === (k === "1") ? " on" : ""}" data-a="blur" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">Floute l'image des cartes dont le titre ou la catégorie contient un de ces mots. Touche l'image dans la fiche pour la voir.</p>
      <div class="row">${W.map((w, k) => `<button class="chip bw" data-a="blurdel" data-k="${k}">${esc(w)} ✕</button>`).join("")}</div>
      <div class="tnew"><input type="text" class="nblur" data-c="nblur" placeholder="Ajouter un mot-clé" maxlength="40"><button class="btn" data-a="bluradd">Ajouter</button></div>
      <h4>Fiche carte</h4><p class="sm fnote">Elle se personnalise sur place : ouvre une carte, puis touche <i>${IC.edit}</i> en haut de la fiche.</p>`;
  }
  function badgeSetHTML() {
    const z = EL()[dSize], fc = D.fav.c, fs = D.fav[dSize] || "", on = dSize === "mini" ? D.badges.mini : D.badges.big, b = (k, v, l, o) => `<button class="chip${o ? " on" : ""}" data-a="dbdg" data-k="${k}" data-v="${v}">${l}</button>`;
    const row = (l, h) => `<div class="row brow"><span class="bl">${l}</span>${h}</div>`, OFF = `<span class="eo" aria-label="Masqué">${EYEOFF}</span>`;
    const DZ = { sts: "all" }, zi = (k, v, l) => `<button class="chip${(z[k] || DZ[k]) === v ? " on" : ""}" data-a="dimg" data-k="${k}" data-v="${v}">${l}</button>`;
    const ck = (k, o) => `<button class="ck${o ? " on" : ""}" data-a="dbdg" data-k="${k}" data-v="t" aria-pressed="${!!o}"><i></i>Noir</button>`;
    const qv = (k, bk) => { const m = bmode(z, k, on); return b(k, "off", OFF, m === "off") + b(k, "icon", "Icône", m === "icon") + b(k, "full", "Icône + lettre", m === "full") + ck(bk, z[bk]); };
    return row("Rareté", b("rarb", "f", OFF, z.rarb === false) + b("rarb", "t", "Lettre", z.rarb !== false) + ck("rbk", z.rbk))
      + row("Qualité", qv("bq", "qbk")) + row("Popularité", qv("bv", "vbk")) + row("Prix", b("price", "f", OFF, z.price === false) + b("price", "t", "Affiché", z.price !== false))
      + row("Étiquettes", `<button class="chip${!z.tags ? " on" : ""}" data-a="dset" data-p="Z.tags" data-v="false" data-t="b">${OFF}</button>` + [["dots", '<span class="eo dt3" aria-label="Pastilles"><i></i><i></i><i></i></span>'], ["icons", `<span class="eo" aria-label="Icônes">${IC.smile}</span>`], ["line", "1 ligne"], ["all", "Toutes"]].map(([k, l]) => `<button class="chip${z.tags && (z.tstyle || "line") === k ? " on" : ""}" data-a="dtst" data-v="${k}">${l}</button>`).join(""))
      + row("Stats", zi("sts", "off", OFF) + zi("sts", "num", "Chiffres") + zi("sts", "all", "Tout"))
      + `<p class="sm">Prix au centre ; quand il est affiché, la popularité passe à droite, à côté de l'étoile.</p>`
      + `<h4>Favoris · ${dSize === "mini" ? "vignettes" : "grande carte"}, toutes les raretés</h4>`
      + row("Repère", `<button class="chip${!fs ? " on" : ""}" data-a="favk" data-v="">${OFF}</button>` + [["star", "Étoile"], ["dia", "Losange"], ["frame", "Cadre"]].map(([v, l]) => `<button class="chip${favHas(dSize === "mini", v) ? " on" : ""}" data-a="favk" data-v="${v}" aria-pressed="${favHas(dSize === "mini", v)}">${l}</button>`).join(""))
      + (/frame/.test(fs) ? `<div class="row brow"><span class="bl">Cadre</span>${[["", "Bleu WikiUI"], [FAVGOLD, "Doré"]].map(([v, l]) => `<button class="chip${fc === v ? " on" : ""}" data-a="dset" data-p="fav.c" data-v="${v}">${l}</button>`).join("")}</div><div class="sw">${TCOLS.map(c => `<button class="${c === fc ? "on" : ""}" style="background:${c}" data-a="dset" data-p="fav.c" data-v="${c}" aria-label="Couleur ${c}"></button>`).join("")}${cpick(fc === FAVGOLD ? "" : fc || "", "favc", "")}</div>` : "")
      + `<p class="sm">Les repères se combinent.${favHas(dSize === "mini", "frame") ? " Le cadre des favoris passe avant celui de la rareté, qui ne se lit plus que par sa lettre." : ""}</p>`
      + `<p class="sm">Réglage commun à toutes les cartes, enregistré tout de suite.</p>`;
  }
  const PTABS = [["img", "Images"], ["elem", "Éléments"], ["txt", "Texte"], ["cadre", "Cadre"], ["fond", "Fond"]];
  function cadreHTML() {
    const k = LK(dRar).cadre, arc = k.style === "arc";
    return `<h4>Préréglages</h4><div class="row">${Object.entries(CADRE_PRE).map(([v, c]) => `<button class="chip cpr${same(k, c) ? " on" : ""}" data-a="dpref" data-k="cadre" data-v="${v}"><i style="background:${frameGrad(c)}"></i>${CADRE_NOM[v]}</button>`).join("")}</div>
      <h4>Couleurs</h4><div class="row">${Object.entries(RST).map(([v, l]) => dchip("R.style", v, l)).join("")}</div>
      <div class="cols">${k.style === "uni" ? dcol("R.mid", "Couleur") : dcol("R.dark", arc ? "Couleur 1" : "Sombre") + dcol("R.mid", arc ? "Couleur 2" : "Moyen") + dcol("R.light", arc ? "Couleur 3" : "Clair")}</div>${k.style === "uni" ? "" : drng("R.angle", "Angle", 0, 360, 5, "°")}
      <h4>Brillance</h4><div class="row">${dchip("R.anim", true, "Animée", "b")}${dchip("R.anim", false, "Fixe", "b")}<span class="sp"></span><button class="chip${k.spark ? " on" : ""}" data-a="dset" data-p="R.spark" data-v="${!k.spark}" data-t="b">✦ Étincelles</button></div>${k.anim ? drng("R.speed", "Vitesse (s)", 1, 14, 0.5) : ""}${drng("R.halo", "Halo", 0, 1, 0.05)}`;
  }
  function fondHTML() {
    const F = EL().fond;
    return `<h4>Préréglages</h4><div class="row">${Object.entries(FINS).map(([v, l]) => `<button class="chip fp fp-${v}${same(F, fondPre(v)) ? " on" : ""}" data-a="dpref" data-k="fond" data-v="${v}">${l}</button>`).join("")}</div>
      <h4>Papier</h4>${drng("F.alpha", "Opacité du papier", 0, 1, 0.05)}${F.glass ? drng("F.blur", "Flou du verre", 0, 1, 0.05) : ""}
      <h4>Texture</h4><div class="row">${Object.entries(TEX).map(([v, l]) => dchip("F.tex", v, l)).join("")}</div>${F.tex === "none" ? "" : drng("F.texO", "Intensité", 0, 1, 0.05) + drng("F.texS", "Échelle", 0.4, 3, 0.1)}
      <h4>Brillance</h4><div class="row">${Object.entries(SHI).map(([v, l]) => dchip("F.shine", v, l)).join("")}</div>${F.shine === "none" ? "" : `${F.shine === "paillettes" ? "" : drng("F.shO", "Intensité", 0, 1, 0.05)}<div class="row2">${dsel("F.blend", Object.entries(BLEND), "Mélange")}${dsel("F.anim", [[true, "Animée"], [false, "Fixe"]], "Animation", "b")}</div>`}
      <h4>Effet sur l'image</h4><div class="row">${dchip("F.img", false, "Image intacte", "b")}${dchip("F.img", true, "Appliquer à l'image", "b")}</div>${F.img ? drng("F.imgI", "Intensité", 0, 1, 0.05) : ""}`;
  }
  /* colonne de réglages à côté de l'aperçu : taille affichée, raretés, 💾, ↺ */
  const SZI = { big: '<rect x="5" y="2.5" width="14" height="19" rx="2.2"/><path d="M8.5 16h7M8.5 18.5h4.5"/>', mini: '<rect x="4" y="2.5" width="6.8" height="8.8" rx="1.4"/><rect x="13.2" y="2.5" width="6.8" height="8.8" rx="1.4"/><rect x="4" y="12.7" width="6.8" height="8.8" rx="1.4"/><rect x="13.2" y="12.7" width="6.8" height="8.8" rx="1.4"/>' };
  const RESI = '<path d="M4 4v5.5h5.5"/><path d="M4.6 9.5A8 8 0 1 1 4 13"/>';
  function sideHTML() {
    const m = dSize === "mini", d = dFin ? !!FDR[dFin] : !!DR[dRar], nm = dFin ? esc(finBy(dFin).nom) : RN[dRar];
    return `<div class="dside"><button class="ic" data-a="dsize" data-v="${m ? "big" : "mini"}" aria-label="${m ? "Vignette affichée : passer à la grande carte" : "Grande carte affichée : passer à la vignette"}">${SVGI(SZI[dSize])}</button>
      ${RAR.slice().reverse().map(r => `<button class="chip${!dFin && dRar === r ? " on" : ""}${DR[r] ? " mod" : ""}" data-a="drar" data-v="${r}" title="${RN[r]}"${DR[r] ? ` aria-label="${RN[r]}, modifs pas enregistrées"` : ""}>${r}</button>`).join("")}
      <button class="ic sv${d ? " on" : ""}" data-a="lksave" ${dFin ? "" : `data-long="lksaveall" `}aria-label="Enregistrer pour ${nm}${dFin ? "" : " (appui long : cet onglet pour toutes les raretés)"}">${SVGI('<path d="M4 4h12.5L20 7.5V20H4z"/><path d="M8 4v5h7V4M7.5 20v-6h9v6"/>')}</button>
      <button class="ic" data-a="lkreset" ${dFin ? "" : `data-long="lkresetall" `}aria-label="${(d ? "Annuler les modifs de " : "Apparence d'origine pour ") + nm}${dFin ? "" : " (appui long : toutes les raretés)"}">${SVGI(RESI)}</button></div>`;
  }
  /* colonne des finitions, à l'opposé des raretés ; elle défile au-delà de la hauteur de la carte */
  function finCol() {
    return `<div class="dfins"><div class="dfs">${D.fins.map(f => `<button class="fro${dFin === f.id ? " on" : ""}${FDR[f.id] ? " mod" : ""}" style="${esc(finSw(FK(f.id)))}" data-a="dfin" data-v="${f.id}" title="${esc(f.nom)}" aria-label="Finition ${esc(f.nom)}${FDR[f.id] ? ", modifs pas enregistrées" : ""}" aria-pressed="${dFin === f.id}">${esc(finIni(f.nom))}</button>`).join("")}</div><button class="fro add" data-a="finnew" title="Nouvelle finition" aria-label="Nouvelle finition, à partir de l'aperçu">＋</button></div>`;
  }
  /* onglet Finition : nom, liens automatiques, priorité */
  function finTabHTML() {
    const f = finBy(dFin), i = D.fins.indexOf(f), F = FK(dFin), n = all().filter(e => finOf(e) === dFin).length, on = Object.keys(CS).filter(c => CS[c].fin === dFin).length;
    const tg = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr")), TH = UI.themes || [];
    const link = (k, L, nom, vide, choix) => `<h4>${nom}</h4>${f[k].length ? `<div class="row">${f[k].map(id => { const x = L.find(t => t.id === id); return `<button class="chip tagc on" style="${tcol(x && x.color)}" data-a="finunl" data-k="${k}" data-id="${esc(id)}" aria-label="Retirer le lien">${x ? esc((x.emo ? x.emo + " " : "") + x.name) : "introuvable"} ✕</button>`; }).join("")}</div>` : ""}
      ${L.length ? `<select class="fsel finl" data-c="finlk" data-k="${k}" aria-label="${choix}"><option value="">${choix}</option>${L.filter(t => !f[k].includes(t.id)).map(t => `<option value="${esc(t.id)}">${esc((t.emo ? t.emo + " " : "") + t.name)}</option>`).join("")}</select>` : `<p class="sm">${vide}</p>`}`;
    const own = [["Images", "img"], ["Éléments", "elem"], ["Texte", "txt"]].filter(([, t]) => ZTAB[t].some(k => (F.big && F.big[k] !== undefined) || (F.mini && F.mini[k] !== undefined)) || t === "txt" && F.typo).map(x => x[0]);
    return `<div class="tnew finn"><input type="text" class="finnom" data-c="finnom" value="${esc(f.nom)}" maxlength="24" aria-label="Nom de la finition">${FINS[dFin] ? "" : `<button class="ic dz" data-a="findel" aria-label="Supprimer la finition" title="Supprimer la finition">${IC.trash}</button>`}</div>
      <p class="sm"><b>${nf(n)}</b> carte${n > 1 ? "s" : ""} ${n > 1 ? "portent" : "porte"} cette finition${on ? `, dont ${nf(on)} choisie${on > 1 ? "s" : ""} une par une` : ""}.</p>
      ${link("tags", tg, "Étiquettes liées", "Aucune étiquette pour l'instant.", "Lier une étiquette…")}
      ${link("themes", TH, "Thèmes liés", "Aucun thème pour l'instant : crée-les dans Réglages > Thèmes.", "Lier un thème…")}
      <div class="row thpr"><span class="bl">Priorité n° ${i + 1} / ${D.fins.length}</span><button class="chip" data-a="finmv" data-d="-1" ${i ? "" : "disabled"} aria-label="Plus prioritaire">↑</button><button class="chip" data-a="finmv" data-d="1" ${i < D.fins.length - 1 ? "" : "disabled"} aria-label="Moins prioritaire">↓</button></div>
      <p class="sm">Une carte liée prend la finition d'office. Qui l'emporte : le choix fait dans la fiche, puis une étiquette, puis un thème, puis la rareté. Si plusieurs finitions conviennent, la plus prioritaire gagne.</p>
      <p class="sm">Réglé par cette finition : Fond${own.length ? ", " + own.join(", ") : ""}. Le reste suit la rareté de la carte ; le cadre la suit toujours.</p>`;
  }
  const edNote = () => dFin ? (FDR[dFin] ? "Modifs pas enregistrées : " : "Finition ") + finBy(dFin).nom : DR[dRar] ? `Modifs de ${dRar} pas enregistrées` : `Enregistrer : ${dRar} seulement${TABN[dTab] ? ` · appui long : ${TABN[dTab]} partout` : ""}`;
  /* pendant qu'un curseur glisse, rien n'est redessiné : seuls la colonne et le mot d'état suivent */
  function edPatch() { const s = root && root.querySelector(".ced .dside"), n = root && root.querySelector(".ced .ednote span"), c = dFin && root && root.querySelector(".dfs .fro.on"); if (s) s.outerHTML = sideHTML(); if (n) n.textContent = edNote(); if (c) { c.style.cssText = finSw(FK(dFin)); c.classList.toggle("mod", !!FDR[dFin]); } }
  function cardsHTML() {
    const e0 = sampleFor(dRar), e = { ...e0, starred: SFAV }, SZ = dSize === "mini" ? "vignettes" : "grande carte", z = EL()[dSize]; if (dFin && !finBy(dFin)) dFin = "";
    const PT = dFin ? PTABS.map(t => t[0] === "cadre" ? [FTAB, "Finition"] : t) : PTABS;
    if (![...PT, ...DEV_TABS].some(t => t[0] === dTab)) dTab = "img";
    let body = "";
    if (dTab === "img") body = `<h4>Format · ${SZ}</h4><div class="row">${[["auto", "Remplit"], ["half", "Demi-carte"], ["full", "Full art"]].map(([k, l]) => `<button class="chip${(["auto", "half", "full"].includes(z.img) ? z.img : "auto") === k ? " on" : ""}" data-a="dimg" data-k="img" data-v="${k}">${l}</button>`).join("")}</div>
      <h4>Cadrage</h4><div class="row">${[["cover", "Remplit"], ["contain", "S'adapte"]].map(([k, l]) => `<button class="chip${(z.fit || "cover") === k ? " on" : ""}" data-a="dimg" data-k="fit" data-v="${k}">${l}</button>`).join("")}<span class="sp"></span>${[["top", "Haut"], ["center", "Centre"], ["bottom", "Bas"]].map(([k, l]) => `<button class="chip${(z.anc || "center") === k ? " on" : ""}" data-a="dimg" data-k="anc" data-v="${k}">${l}</button>`).join("")}</div>
      <h4>Voile du full art · ${SZ}</h4><div class="row">${[["0", "Aucun"], ["1", "Léger"], ["2", "Fort"]].map(([k, l]) => `<button class="chip${String(z.scrim || "1") === k ? " on" : ""}" data-a="dimg" data-k="scrim" data-v="${k}">${l}</button>`).join("")}</div>
      <p class="sm">Dégradé sombre sous le titre, le résumé et les étiquettes des cartes en full art, pour les lire sur une image claire.</p>
      <p class="sm">La carte se construit depuis le bas : stats, étiquettes, résumé, titre (2 lignes au plus) ; l'image remplit toute la place restante. Le full art ne s'applique que si tu le choisis, ici ou dans la fiche d'une carte.</p>`;
    if (dTab === "elem") body = `<h4>Sur la carte · ${SZ}</h4>${badgeSetHTML()}`;
    if (dTab === "txt") body = `<h4>Style typographique</h4><div class="row">${Object.keys(TPRE).map(k => `<button class="chip${EL().typo.preset === k ? " on" : ""}" data-a="dpre" data-v="${k}">${esc(k)}</button>`).join("")}</div>
      <h4>Polices</h4><div class="tri"><label>Titre${dsel("T.title", Object.keys(FONTS).map(f => [f, f]), "Police du titre")}</label><label>Texte${dsel("T.body", Object.keys(FONTS).map(f => [f, f]), "Police du texte")}</label><label>Chiffres${dsel("T.num", Object.keys(FONTS).map(f => [f, f]), "Police des chiffres")}</label></div>
      <div class="row"><label class="btn ghost">${FONT ? "Changer de police perso…" : "Ajouter une police perso…"}<input type="file" data-c="font" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" hidden></label>${FONT ? `<button class="chip${UI.fontAll ? " on" : ""}" data-a="fontall">Aussi pour le texte</button><button class="chip" data-a="fontdel">Supprimer ${esc(FONT)}</button>` : ""}</div>
      <p class="sm">Police perso : fichier .ttf, .otf, .woff ou .woff2 (2 Mo max), gardé sur cet appareil ; elle remplace la police du titre.</p>
      <h4>Couleurs</h4><div class="cols">${dcol("F.ink", "Texte")}${dcol("F.paper", "Fond de carte")}</div>
      <h4>Titre</h4><div class="row">${dchip("T.upper", false, "Normal", "b")}${dchip("T.upper", true, "MAJUSCULES", "b")}<span class="sp"></span>${dsel("T.weight", [[500, "Medium"], [600, "Semi-gras"], [700, "Gras"], [800, "Extra-gras"], [900, "Black"]], "Graisse", "n")}</div>${drng("T.track", "Interlettrage", -0.05, 0.2, 0.01, "em")}
      <h4>Lignes · ${SZ}</h4>${drng("Z.title", "Lignes du titre", 1, 3, 1)}${drng("Z.desc", "Lignes du résumé", 0, 3, 1)}
      <h4>Tailles · ${SZ}</h4>${drng("Z.nsz", "Titre", 0.8, 2.2, 0.05)}${drng("Z.stat", "Stats", 0.7, 1.8, 0.05)}${drng("Z.tag", "Étiquettes", 0.4, 1.2, 0.05)}${drng("Z.dlh", "Interlignage du résumé", 1, 1.7, 0.05)}`;
    if (dTab === "cadre") body = cadreHTML();
    if (dTab === FTAB) body = finTabHTML();
    if (dTab === "fond") body = fondHTML();
    if (!body && DEV) body = devTabBody();
    return `<div class="ced"><div class="dprev">${finCol()}<div class="dbox"><div class="dcard${dSize === "mini" ? " small" : ""}">${card(e, dSize === "mini", dFin)}</div></div>${sideHTML()}</div>
      <div class="sm ednote"><button class="chip${SFAV ? " on" : ""}" data-a="dfav" aria-pressed="${SFAV}" aria-label="Aperçu en favori">★ Favori</button><span>${edNote()}</span></div>
      <div class="tabs ctabs">${PT.map(([v, l]) => `<button data-a="dtab" data-v="${v}" aria-pressed="${dTab === v}">${l}</button>`).join("")}${DEV_TABS.map(([v, l]) => `<button class="dv" data-a="dtab" data-v="${v}" aria-pressed="${dTab === v}" title="Développeur">${l}</button>`).join("")}</div>
      <div class="ctab">${body}</div></div>`;
  }
  function playerDesignHTML() {
    return `<div class="design rg"><header class="hd"><button class="ic" data-a="dclose" aria-label="Fermer">✕</button><div class="tt"><b>Réglages</b><small>WikiUI</small></div></header>
      <div class="dbody">${rsec("tags", "Étiquettes", tagsMgmtHTML())}${rsec("themes", "Thèmes", themesHTML())}${rsec("ui", "Interface", interfaceHTML())}${rsec("cards", "Affichage des cartes", cardsHTML())}</div></div>`;
  }
