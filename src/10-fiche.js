  /* ---------- fiche d'une carte : barres et blocs personnalisables sur place ----------
     Un agencement (UI.fl) = { order : ordre des 4 barres, hide : masquées, col : en colonne à côté de la carte, n : rangées d'étiquettes,
     acts : boutons de la barre d'action, mkt : blocs du commerce }. Listes dans l'ordre de lecture : la main gauche les retourne à l'affichage.
     Ajouter un bouton ou un bloc = l'ajouter dans FLB, puis dans ficheActs ou ficheMkt. */
  const FLK = { tags: "Étiquettes", acts: "Barre d'action", style: "Personnalisation", mkt: "Commerce" };
  const FLB = {
    acts: { art: "Article Wikipédia", rcy: "Recycler", price: "Prix ₩", star: "Favori", tags: "Étiquettes", themes: "Thèmes", sell: "Mettre aux enchères", mk: "Marché", wish: "Liste de souhaits" },
    mkt: { pdate: "Date du prix", avg: "Valeur moyenne", got: "Date d'obtention", copies: "Exemplaires", min: "Prix min", q: "Qualité", id: "Identifiant", max: "Prix max", views: "Vues/mois", others: "Prix des autres raretés", buy: "Achat", sales: "Dernières ventes" }
  };
  const FL0 = { order: ["tags", "acts", "style", "mkt"], hide: [], col: ["tags"], n: 1, acts: ["art", "rcy", "price", "star", "tags"], mkt: Object.keys(FLB.mkt) };
  let FED = null; // édition en cours : null (non), sinon { sel : "barre|bloc" choisi, add : barre dont on choisit un bloc à ajouter }
  /* colonnes : 2 au plus (sinon la carte devient minuscule), les dernières choisies ; le commerce, plus large, reste seul */
  const flCols = c => c[c.length - 1] === "mkt" ? ["mkt"] : c.filter(k => k !== "mkt").slice(-2);
  function flOld() { // réglages d'avant la 0.35 (Réglages > Interface > Fiche carte), convertis sans changement à l'écran
    const f = clone(FL0);
    if (UI.fbo) f.order = UI.fbo; if (UI.fbh) f.hide = UI.fbh; if (UI.ftn === 2) f.n = 2;
    f.col = (UI.fbv || (UI.ftpos === "row" ? [] : ["tags"])).filter(k => k !== "mkt");
    if (UI.fbtn === "themes") f.acts[4] = "themes";
    return f;
  }
  function fl() { // agencement vérifié (copie) : clés inconnues ignorées, garde-fous appliqués
    const s = UI.fl || flOld(), uniq = agListe;
    const f = { order: uniq(s.order, FLK), hide: uniq(s.hide, FLK).filter(k => k !== "acts"), col: flCols(uniq(s.col, FLK)), n: s.n === 2 ? 2 : 1, acts: uniq(s.acts, FLB.acts), mkt: uniq(s.mkt, FLB.mkt) };
    for (const k of FL0.order) if (!f.order.includes(k)) f.order.push(k);
    for (const k of ["acts", "mkt"]) if (!f[k].length) f[k] = [...FL0[k]];
    if (!enSite()) f.acts = f.acts.filter(b => !FSO.includes(b)); if (!f.acts.length) f.acts = [...FL0.acts];
    if (enSite()) { const L = agListe(UI.fsa || f.acts.map(b => b === "star" ? "sell" : b), FLB.acts); if (L.length) f.acts = L;
      if (autrui()) { const ok = b => FEA.includes(b) && !(b === "tags" && PKP.ent), X = agListe(UI.fsx, FLB.acts).filter(ok); if (X.length) f.acts = X; else { const A = f.acts.map(b => ({ rcy: "wish", sell: "mk" })[b] || b); f.acts = A.filter((b, i) => A.indexOf(b) === i && ok(b) && !(b !== f.acts[i] && f.acts.includes(b))); if (!f.acts.length) f.acts = ["art", "mk", "wish"]; } } }
    return f;
  }
  /* fiche du site : sa propre barre d'action (UI.fsa), tout le reste est commun avec la fiche de WikiUI. Au départ, les enchères y prennent la place de l'étoile, qui se touche déjà sur la carte */
  const enSite = () => !!(PKP && PKP.fi && !UI.open);
  /* carte qui n'est pas à soi (enchère, carte d'un ami, 0.55) : sa propre barre d'action (UI.fsx, 0.56 : ce qui est réglé est ce qui s'affiche). Au départ, celle de ses cartes, où Recycler et Mettre aux enchères laissent leur place à Souhaits et Marché */
  const FEA = ["art", "mk", "wish", "price", "themes", "tags"], FSO = ["mk", "wish"]; // FSO : vrais boutons du site, donc absents de la fiche de WikiUI
  const autrui = () => enSite() && (!!PKP.ent || !!ENCH && !WCSF), feDispo = b => autrui() ? FEA.includes(b) && !(b === "tags" && PKP.ent) : enSite() || !FSO.includes(b);
  /* bouton gardé dans l'agencement mais sans effet sur la carte affichée : grisé pendant le réglage, absent ensuite */
  const feNa = (b, e) => !autrui() ? "" : b === "price" && !e.card.id ? "WikiMasters ne donne pas l'identifiant de cette carte" : b === "art" && !e.card.wikipedia_url ? "pas de lien vers l'article" : FSO.includes(b) && !(WCSF || document).querySelector(`[data-wcs-f~="${b}"]`) ? "le site ne propose pas ce bouton ici" : "";
  const flSave = f => { if (enSite()) { UI[autrui() ? "fsx" : "fsa"] = f.acts; const o = UI.fl || flOld(); f.acts = o.acts || [...FL0.acts]; } UI.fl = f; saveUI(); };
  const flBtn = () => fl().acts.find(k => k === "tags" || k === "themes") || "tags"; // panneau de paquet : bouton proposé au départ
  const feGroup = (f, k) => f.order.filter(x => !f.hide.includes(x) && f.col.includes(x) === f.col.includes(k)); // barres voisines : même orientation
  const feCanDel = (f, k, b) => f[k].length > 1 && !(k === "acts" && b === "tags" && f.hide.includes("tags"));

  /* boutons de la barre d'action */
  function ficheActs(e, o) {
    const c = e.card;
    return {
      art: `<a class="ib art" href="${esc(c.wikipedia_url)}" target="_blank" rel="noopener" title="Lire l'article sur Wikipédia" aria-label="Article Wikipédia">${IC.globe}</a>`,
      rcy: `<button class="ib rcy" data-a="recycle1" ${e.starred ? "disabled" : ""} title="${e.starred ? "Carte en favori (verrouillée) : retire le favori pour la recycler" : "Recycler cette carte"}" aria-label="Recycler">${IC.recy}</button>`,
      price: o.pm ? (o.last ? `<button class="ib pnext" data-a="packquit">Terminer</button>` : `<button class="ib pnext" data-a="nav" data-d="1">Carte suivante ›</button>`) : `<button class="ib pw${qMode ? " pulse" : ""}" data-a="price" data-long="sellsite" data-id="${c.id}" title="Actualiser le prix moyen" aria-label="Actualiser le prix">₩</button>`,
      star: `<button class="ib star${e.starred ? " on" : ""}" data-a="star" title="${e.starred ? "Retirer des favoris (déverrouille la carte)" : "Ajouter aux favoris (verrouille la carte)"}" aria-label="Favori" aria-pressed="${!!e.starred}">${e.starred ? IC.star : IC.staro}</button>`,
      tags: `<button class="ib tgb" data-a="tagsheet" title="Chercher ou créer une étiquette" aria-label="Étiquettes">${IC.tag}</button>`,
      themes: `<button class="ib tgb thb" data-a="thsheet" title="Ranger la carte dans un thème" aria-label="Thèmes">${IC.book}</button>`,
      sell: `<button class="ib sell" data-a="sellsite" title="Mettre aux enchères sur WikiMasters" aria-label="Mettre aux enchères">${IC.gavel}</button>`,
      mk: `<button class="ib mkb" data-a="siteno" data-v="mk" title="Ventes et prix sur WikiMasters" aria-label="Marché">${IC.chart}</button>`,
      wish: `<button class="ib wsb" data-a="siteno" data-v="wish" title="Liste de souhaits" aria-label="Liste de souhaits">${IC.bell}</button>`
    };
  }
  /* blocs du commerce : s = dans le gros bouton [petit titre, valeur] ; t = en tuile(s) [titre, valeur, classe, à la suite, classe de la valeur, titre court pour la colonne] ; no = rien à montrer pour cette carte */
  function ficheMkt(e, o) {
    const c = e.card, p = PRICES[c.id] || {}, r = rarOf(e), P = p[r], pAt = P ? P.at : p._checked, qt = tierOf("q", c.q_score), vt = tierOf("v", c.pageviews);
    const H = P && P.hist && P.avg >= HISTMIN && P.hist.some(x => x != null) ? P.hist : null, HV = H ? H.filter(x => x != null) : [];
    const og = originOf(e), SL = salesOf(c.id, r), k = dkey(e), cp = all().filter(x => dkey(x) === k), tot = cp.reduce((n, x) => n + (x.count || 1), 0), twin = cp.find(x => x.id !== e.id);
    const oth = Object.entries(p).filter(([x]) => RAR.includes(x) && x !== r).sort((a, b) => RAR.indexOf(b[0]) - RAR.indexOf(a[0]));
    const bdg = (t, ic) => t ? ` <i class="bdg bt-${t}">${ic}<b>${t}</b></i>` : "", W = x => nf(x) + " W";
    const date = pAt ? dshort(pAt) : "jamais", got = og ? esc(og.l) : "Obtenue", gdt = dshort(e.obtained_at), HX = histLu(c.id, r), xl = HX ? HX.w.map(x => x[2]).filter(x => x != null) : [], xh = HX ? HX.w.map(x => x[3]).filter(x => x != null) : [], lo = xl.length ? W(Math.min(...xl)) : H ? W(Math.min(...HV)) : "—", hi = xh.length ? W(Math.max(...xh)) : H ? W(Math.max(...HV)) : "—"; // vraies ventes extrêmes si le site les donne, sinon celles des moyennes
    const q = (c.q_score == null ? "—" : Math.round(c.q_score)) + bdg(qt, IC.q), vw = nf(c.pageviews) + bdg(vt, IC.v), uid = esc(String(e.id).slice(0, 8)), tr = H ? trendOf(H) : "";
    const buy = og && og.p != null ? W(og.p) + (P ? ` <small class="${P.avg >= og.p ? "up" : "dn"}">${P.avg >= og.p ? "+" : "−"}${nf(Math.abs(P.avg - og.p))}</small>` : "") : null;
    return { H, b: {
      pdate: { s: ["Prix", date], t: [["Date du prix", date]] },
      avg: { s: ["prix moyen " + RN[r].toLowerCase(), `<b>${P ? W(P.avg) : p._checked ? "Aucune vente" : o.pm ? "—" : "— touche ₩"}${tr}</b>`], t: [["Prix moyen", (P ? W(P.avg) : p._checked ? "Aucune vente" : "—") + tr, "avt"]] },
      got: { s: [got, gdt], t: [[got, gdt]] },
      copies: { s: ["Exemplaires", String(tot)], t: [["Exemplaires", tot + (twin ? `<button class="lnk" data-a="fiche" data-id="${twin.id}" aria-label="Voir l'autre exemplaire">voir ›</button>` : "")]] },
      min: { s: ["Min", lo], t: [["Min" + (H ? " · " + HV.length + " sem." : ""), lo, "pmx", "<em>−</em>"]] },
      q: { s: ["Qualité", q], t: [["Qualité", q]] },
      id: { s: ["Identifiant", uid], t: [["Identifiant", uid, "", "", "uid"]] },
      max: { s: ["Max", hi], t: [["Max", hi, "pmx", "<em>+</em>"]] },
      views: { s: ["Vues/mois", vw], t: [["Vues/mois", vw]] },
      others: { s: oth.length ? ["Prix " + oth[0][0], W(oth[0][1].avg)] : ["Autres raretés", "—"], t: oth.map(([x, y]) => ["Prix " + RN[x].toLowerCase(), W(y.avg), "", "", "", "Prix " + x]), no: !oth.length },
      buy: { s: ["Achat", buy || "—"], t: [["Achat", buy || "—"]], no: !buy },
      sales: { s: ["Dernière vente", SL && SL.length ? W(SL[0].p) : "—"], t: [["Dernières ventes", SL && SL.length ? null : "—", "fsl", SL && SL.length ? `<div class="fsales">${salesHTML(SL)}</div>` : "", "", "Ventes"]], no: !(SL && SL.length) }
    } };
  }
  /* pastilles d'une barre en édition : ＋, déplacer, orientation, rangées, masquer */
  function fePst(f, k) {
    const c = f.col.includes(k), g = feGroup(f, k), i = g.indexOf(k), lf = lefty(), nm = FLK[k].toLowerCase();
    const b = (a, ic, l, x) => `<button class="pst" data-a="${a}" data-k="${k}" ${x || ""} aria-label="${l} (${nm})" title="${l}">${ic}</button>`, mv = (d, ic, l) => b("febar", ic, l, `data-d="${d}" ${g[i + d] ? "" : "disabled"}`);
    return `<div class="psts">${FLB[k] ? b("feadd", "＋", "Ajouter un élément", Object.keys(FLB[k]).some(x => !f[k].includes(x) && (k !== "acts" || feDispo(x))) ? "" : "disabled") : ""}${c ? (g.length > 1 ? mv(lf ? 1 : -1, "←", "Vers la gauche") + mv(lf ? -1 : 1, "→", "Vers la droite") : "") : mv(-1, "↑", "Monter") + mv(1, "↓", "Descendre")}${b("fecol", c ? FEI.col : FEI.row, c ? "En colonne : passer sous la carte" : "Sous la carte : passer en colonne")}${k === "tags" ? b("ferows", f.n + "×", f.n > 1 ? "2 rangées : passer à 1" : "1 rangée : passer à 2") : ""}${k === "acts" ? "" : b("fehide", EYEOFF, "Masquer")}</div>`;
  }
  /* pastilles du bloc choisi : avant, après, retirer (stack : blocs empilés) */
  function feBlk(f, k, b, stack) {
    const L = f[k], i = L.indexOf(b), lf = lefty() && !stack, m = (d, cl, ic, l) => L[i + d] ? `<button class="pst ${cl}" data-a="femv" data-d="${d}" aria-label="${l}">${ic}</button>` : "";
    return m(lf ? 1 : -1, stack ? "pu" : "pl", stack ? "↑" : "‹", stack ? "Monter" : "Vers la gauche") + m(lf ? -1 : 1, stack ? "pd" : "pr", stack ? "↓" : "›", stack ? "Descendre" : "Vers la droite") + (feCanDel(f, k, b) ? `<button class="pst px${stack ? " pc" : ""}" data-a="fedel" aria-label="Retirer">✕</button>` : "");
  }
  /* communs à la fiche et au panneau de paquet : fenêtre « Ajouter » et boutons ronds crayon, terminer, agencement d'origine (w : préfixe des actions) */
  const feAddHTML = () => { const k = FED.add, f = fl(); return addSheet(FLK[k], Object.entries(FLB[k]).filter(([b]) => !f[k].includes(b) && (k !== "acts" || feDispo(b))), "feput", "feaddx"); };
  /* les barres d'une carte, dans l'agencement du joueur : fiche de WikiUI et fiche du site (13-site.js) */
  function ficheBars(e, { pm, last }) {
    const c = e.card, r = rarOf(e), cs = CS[c.id] || {}, fin = finOf(e), auto = finAuto(e), f = fl(), ed = !!FED;
    // en édition, chaque bloc devient une case à toucher ; son contenu est inactif (pas de recyclage par erreur)
    const at = (k, b, cl) => { const on = FED.sel === k + "|" + b; return `class="${cl ? cl + " " : ""}eb${on ? " sel" : ""}" data-a="fesel" data-k="${k}" data-b="${b}" role="button" aria-pressed="${on}" aria-label="${FLB[k][b]}"`; };
    const pst = (k, b, stack) => ed && FED.sel === k + "|" + b ? feBlk(f, k, b, stack) : "";
    const prop = autoTags(e), alt = (UI.automode || "case") === "case" ? autoCands(e).filter(t => !prop.includes(t)) : []; // étiquettes auto proposées, comme au panneau de paquet
    const okb = prop.length ? `<button class="pkok fok" data-a="fautook" aria-label="Valider les étiquettes automatiques">Auto</button>` : "";
    const acts = v => { const A = ficheActs(e, { pm, last }), l = qMode && !f.acts.includes("price") ? f.acts.concat("price") : f.acts; // ₩ toujours là en file de prix
      return `<div class="facts ${v ? "fv" : "fb"}">${l.map(b => ed && f.acts.includes(b) ? `<div ${at("acts", b, feNa(b, e) ? "na" : "")}><div class="ebi" inert>${A[b]}</div>${pst("acts", b, v)}</div>` : A[b]).join("")}</div>`; };
    const tags = v => v ? `<div class="fcol${f.n > 1 ? " c2" : ""}">${okb}<div class="ftags">${ficheTags(e, prop, f.n > 1, alt)}</div></div>` : `<div class="ftags trow fb" style="--tn:${f.n}">${okb}${ficheTags(e, prop, false, alt)}</div>`;
    const style = v => `<section class="fstyle${v ? " fv" : ""}">
        ${hasImg(e) ? ficheImgCtl(e, cs) : ""}
        <div class="strip">${[e.is_shiny ? [SHY, "Shiny"] : ["", "Par défaut"]].concat(finsV().map(f => [f.id, f.nom])).map(([v, l]) => { const pre = v && v !== SHY && FINS[v] && same(finBy(v).look.fond, FOND_PRE[v]), au = v && v === auto; return `<button class="chip fp${pre ? " fp-" + v : ""}${fin === v ? " on" : ""}" ${v && !pre ? `style="${esc(finSw(finBy(v).look))}"` : ""} data-a="csfin" data-v="${v}"${au ? ` title="Appliquée d'office (${v === SHY ? "carte shiny" : "étiquette ou thème"})"` : ""}>${v ? esc(l) + (au ? " <small>auto</small>" : "") : "Par défaut · " + (fondNom(r) || r)}</button>`; }).join("")}</div>
      </section>`;
    const mkt = v => {
      const M = ficheMkt(e, { pm }), top = v ? [] : f.mkt.slice(0, 3), rest = f.mkt.slice(top.length), open = ed || !!UI.info;
      const tiles = rest.map(b => { const B = M.b[b]; if (!ed && B.no) return ""; const T = ed && B.t.length !== 1 ? [[B.s[0], B.s[1]]] : B.t; // en édition : une seule tuile par bloc, même vide
        return T.map(([l0, x, cl, more, bc, sh]) => { const l = v && sh || l0; return `<div ${ed ? at("mkt", b, cl) : cl ? `class="${cl}"` : ""}>${v && b === "avg" && M.H ? sparkSVG(M.H) : ""}<span>${l}</span>${x == null ? "" : `<b${bc ? ` class="${bc}"` : ""}>${x}</b>`}${more || ""}${pst("mkt", b, v)}</div>`; }).join(""); }).join("");
      if (open && !ed && !v) return comHTML(e, M, f);
      if (v) return `<div class="fcol c2 fmk"><div class="fmore">${tiles}</div></div>`;
      const chev = !ed ? (top.includes("avg") ? "avg" : top[1] || top[0]) : "", pos = top.length > 2 ? ["fl", "fc", "fr"] : top.length > 1 ? ["fl", "fr"] : ["fc"], hh = top.includes("avg") && M.H; // la courbe accompagne la valeur moyenne
      const inn = (hh ? sparkSVG(M.H) : "") + mir(top).map((b, n) => { const [l1, x] = M.b[b].s, l = b === "avg" && pos[n] !== "fc" ? "prix moyen" : l1, cl = pos[n] + (b === "avg" ? " av" : ""), sm = `<small>${l}${chev === b ? (open ? " ▴" : " ▾") : ""}</small>`; return `<span ${ed ? at("mkt", b, cl) : `class="${cl}"`}>${b === "avg" ? x + sm : sm + x}${pst("mkt", b)}</span>`; }).join("");
      const cl = `finfo n${top.length}${open ? " open" : ""}${hh ? " hh" : ""}`;
      return (ed ? `<div class="${cl}">${inn}</div>` : `<button class="${cl}" data-a="info" aria-expanded="${open}">${inn}</button>`) + (open && tiles ? `<div class="fmore">${tiles}</div>` : "");
    };
    const B = { acts, tags, style, mkt }, inert = { tags: 1, style: 1 };
    const show = f.order.filter(k => !f.hide.includes(k)), vs = show.filter(k => f.col.includes(k));
    const bar = (k, v) => !ed ? B[k](v) : `<section class="fe ${v ? "c" : "h"}${FED.sel && FED.sel.split("|")[0] === k ? " act" : ""}" aria-label="${FLK[k]}">${fePst(f, k)}${inert[k] ? `<div class="ebi" inert>${B[k](v)}</div>` : B[k](v)}</section>`;
    const off = k => `<section class="fe h off"><button class="pst" data-a="fehide" data-k="${k}" aria-label="Afficher (${FLK[k].toLowerCase()})">${IC.v}</button><span>${FLK[k]} : masquée</span></section>`;
    return { f, ed, show, vs, bar, off };
  }
  function ficheHTML() {
    const e = DB[ficheId]; if (!e) return "";
    const c = e.card, L = ficheList(), i = L.findIndex(x => x.id === ficheId), last = i >= L.length - 1, pm = !!(PACK && PACK.ids.includes(ficheId) && !qMode), p = PRICES[c.id] || {};
    const { f, ed, show, vs, bar, off } = ficheBars(e, { pm, last });
    const pen = `<div class="fpen">${penHTML(ed, "fe", "la fiche")}</div>`;
    const main = `<div class="fmain"><div class="fcard"><div class="fcw">${card(e, false)}</div>${pen}</div>${vs.map(k => bar(k, true)).join("")}</div>` + (ed ? f.order.filter(k => !vs.includes(k)).map(k => f.hide.includes(k) ? off(k) : bar(k)) : show.filter(k => !vs.includes(k)).map(k => bar(k))).join("");
    return `<div class="fiche${qMode ? " qm" : ""}${ed ? " ed" : ""}">
      ${pm ? `<div class="qbar pk"><b>Pack${PACK.n > 1 ? " " + PACK.n : ""}</b><span>carte ${i + 1} / ${L.length}${PACK.left != null ? ` · ${PACK.left} pack${PACK.left > 1 ? "s" : ""} restant${PACK.left > 1 ? "s" : ""}` : ""}</span><button class="chip" data-a="packquit">Terminer</button></div>` : ""}
      ${qMode ? `<div class="qbar"><b>₩ File de prix</b><span>${i + 1} / ${QUEUE.length}${p._checked ? " · déjà vérifiée " + ago(p._checked) : ""}</span><button class="chip" data-a="qskip">Passer</button><button class="chip" data-a="qquit">Quitter</button></div>` : ""}
      ${(L => L.length ? `<div class="lkb">Souhaitée par ${L.map(esc).join(", ")}</div>` : "")(wishBy(e.card))}
      ${ASIDE[e.id] && ASIDE[e.id].part ? `<div class="lkb">🔒 Un de tes ${e.count} exemplaires est en vente. ${saleTime(ASIDE[e.id])}.</div>` : ""}
      ${ed ? `<div class="fscr">${main}<p class="sm fhelp">Touche un bouton ou une info pour le déplacer ou le retirer.</p></div>` : main}
      <nav class="fbar"><button data-a="nav" data-d="-1" ${i <= 0 ? "disabled" : ""} aria-label="Carte précédente">‹</button>
        <button class="back" data-a="${pm ? "packquit" : "fichex"}">${pm ? "Collection" : qMode ? "Quitter la file" : "Retour"} <small>${i + 1}/${L.length}</small></button>
        <button data-a="nav" data-d="1" ${i >= L.length - 1 ? "disabled" : ""} aria-label="Carte suivante">›</button></nav></div>`;
  }
