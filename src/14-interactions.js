  /* ---------- interactions ---------- */
  const ANIM = { sec: 1, rsec: 1, fold: 1, info: 1, pstat: ".psd", tedit: ".tedit", thedit: ".tedit" };
  function animOpen(a, el) { // fondu / déroulé de ce qui vient de s'ouvrir (seulement à l'ouverture)
    const s = ANIM[a]; if (!s || !root) return; let t = null;
    if (typeof s === "string") t = $R(s);
    else { const d = el && el.dataset || {}; let q = `[data-a="${a}"]`; if (d.v) q += `[data-v="${CSS.escape(d.v)}"]`; if (d.k) q += `[data-k="${CSS.escape(d.k)}"]`; const b = $R(q); if (b && b.getAttribute("aria-expanded") !== "false" && !b.classList.contains("f")) t = b.nextElementSibling; }
    if (t && !t.matches(".sec,.gh,.finfo")) { t.classList.remove("wan"); void t.offsetWidth; t.classList.add("wan"); }
  }
  const SWAP = ["selacts", "tagsheet", "thsheet", "actmode", "actback", "feadd", "sales"]; // actions qui ouvrent une fenêtre, parfois à la place d'une autre
  function act(a, el) {
    const old = SWAP.includes(a) && root ? root.querySelector(".lay>.sheet") : null, r = act0(a, el);
    try {
      animOpen(a, el);
      if (SWAP.includes(a)) { const lay = root.querySelector(".lay"), n = lay && lay.querySelector(":scope>.sheet"); if (n && n !== old) { n.classList.add("hey"); if (old) { old.classList.remove("hey"); old.classList.add("bye"); lay.appendChild(old); setTimeout(() => old.remove(), 200); } } }
    } catch (_) {}
    return r;
  }
  function act0(a, el) {
    let v = cur();
    switch (a) {
      case "open": UI.open = true; try { sessionStorage.setItem("wcx:coll", "1"); } catch (_) {} saveUI(); if (dbReady && !all().length) setTimeout(() => sync(true), 300); else if (dbReady && (saleDue() || Date.now() - (META.syncedAt || 0) > 15 * 60e3)) setTimeout(() => sync(false), 600); break;
      case "close": UI.open = false; try { sessionStorage.removeItem("wcx:coll"); } catch (_) {} ficheId = null; sheet = null; actSheet = null; saleSheet = false; designOpen = false; saveUI(); break;
      case "sync": hintOnce("sync"); sync(false); return;
      case "fullsync": sheet = null; sync(true); return;
      case "sales": saleSheet = true; break;
      case "salesx": saleSheet = false; break;
      case "prepx": delete PREP[el.dataset.id]; savePrep(); break;
      case "prepadd": {
        SELLW = sellRead(); if (!SELLW) { fabX(); return; }
        const x = DB[SELLW.id]; if (!x) { toast("Carte introuvable dans WikiUI : lance une synchro de ta collection, puis recommence."); return; }
        if (sellSame()) { delete PREP[x.id]; toast(`${mCard(x)} retirée de la liste À lancer`); }
        else { PREP[x.id] = { px: SELLW.px, dur: SELLW.dur, at: Date.now() }; toast(`Notée dans la liste À lancer\n${mCard(x)} · ${SELLW.px ? mW(SELLW.px) : "mise non lue"} · ${durTxt(SELLW.dur)}`); }
        savePrep(); fabX(); return;
      }
      case "saleback": saleBack(el.dataset.id); saveCards(); saveAside(); break;
      case "sheet": hintOnce("sheet"); sheet = true; break;
      case "sheetx": sheet = null; break;
      case "wvx": if (WBACK) wvx(); return;
      case "pfl": PFL = el.dataset.v || null; renderSheet(); { const b = root.querySelector(".pflo .sbody"); if (b) b.scrollTop = 0; } return;
      case "view": UI.view = el.dataset.id; SELALL = false; DRAFT = null; saveUI(); break;
      case "vrevert": DRAFT = null; toast("Réglages enregistrés de la vue rétablis"); break;
      case "vsave": { const s0 = saved(), d = DRAFT && DRAFT.v;
        if (s0.id === "tous") { if (!dispDirty()) return; for (const k of Object.keys(d)) if (!FILTK.includes(k) && !VMETA.includes(k)) s0[k] = JSON.parse(JSON.stringify(d[k])); saveViews(); if (!dirty()) DRAFT = null; toast(`Affichage de ${mB(s0.name)} enregistré${dirty() ? "\nles filtres restent temporaires" : ""}`); if (sheet) renderSheet(); break; } // filtres de « Toutes » : brouillon temporaire
        if (!dirty()) return; for (const k of Object.keys(s0)) if (!(k in d)) delete s0[k]; Object.assign(s0, clone(d)); DRAFT = null; saveViews(); toast(`Vue ${mB(s0.name)} enregistrée\n${nCart(listFor(s0).length)}`); if (sheet) { renderSheet(); } break; }
      case "saveview": {
        const name = prompt("Nom de la nouvelle vue :", v.id === "tous" ? "Ma vue" : v.name + " (2)"); if (!name || !name.trim()) return;
        const nv = Object.assign(clone(v), { id: "v" + Date.now().toString(36), name: name.trim() });
        VIEWS.push(nv); DRAFT = null; UI.view = nv.id; saveViews(); saveUI(); toast(`Vue ${mB(nv.name)} créée\n${nCart(listFor(nv).length)}`); break;
      }
      case "renview": { const name = prompt("Nouveau nom de la vue :", v.name); if (!name || !name.trim()) return; vmeta("name", name.trim()); toast(`Vue renommée : ${mB(name.trim())}`); if (sheet) { renderSheet(); const c = root.querySelector('.views'); if (c) render(); } break; }
      case "vicon": { let x = el.dataset.v; if (x === "?") { x = prompt("Emoji ou symbole pour la vue " + v.name + " :", v.icon || ""); if (x == null) return; x = x.trim().slice(0, 8); } vmeta("icon", x || ""); render(); return; }
      case "sec": { UI.sec = UI.sec || {}; UI.sec[el.dataset.v] = UI.sec[el.dataset.v] === false; saveUI(); renderSheet(); return; }
      case "vdisp": vmeta("disp", el.dataset.v); render(); return;
      case "vbg": { const d = draftV(), k = el.dataset.v; if (k) d.bg = { k, c: [...VBG[k][1]] }; else delete d.bg; render(); if (sheet) renderSheet(); return; }
      case "vbgreset": { const d = draftV(); if (d.bg && VBG[d.bg.k]) d.bg.c = [...VBG[d.bg.k][1]]; render(); if (sheet) renderSheet(); return; }
      case "delview": if (!confirm(`Supprimer cette vue ?\n\n${v.name}`)) return; { const s0 = saved(); VIEWS = VIEWS.filter(x => x !== s0); toast(`Vue ${mB(s0.name)} supprimée`); } DRAFT = null; UI.view = "tous"; sheet = null; saveViews(); saveUI(); break;
      case "set": {
        const k = el.dataset.k, val = el.dataset.v; if (WBACK && k === "cols" && v.id === "tous") { UI.site = Object.assign({}, UI.site, { collection: +val }); saveUI(); siteScan(true); renderSheet(); return; } if (WBACK && (PFL === "sort" || PFL === "group")) PFL = null; PAGE[v.id] = 0; SELALL = false; for (const g of Object.keys(GP)) if (g.startsWith(v.id + "\u0001")) delete GP[g];
        v = draftV();
        if (k === "rar" || k === "tags" || k === "qt" || k === "vt" || k === "th" || k === "wi") { const s = new Set(v[k] || []); s.has(val) ? s.delete(val) : s.add(val); v[k] = [...s]; }
        else if (el.dataset.col && k !== "img") { for (const [o] of FCOLS.find(x => x[0] === k)[2]) if (o) { if (o === val) v[o] = o === "pmin" ? v.pmin || UI.pmin || 20 : true; else if (o in saved()) v[o] = false; else delete v[o]; } }
        else if (k === "notag" || k === "noth" || k === "tagx" || k === "thex" || k === "rarx") { v[k] = /x$/.test(k) && val ? val === "1" : !v[k]; if (!v[k] && !(k in saved())) delete v[k]; }
        else if (k === "pmin") { const n = Math.round(+val); if (!(n > 0)) return; v.pmin = UI.pmin = n; saveUI(); }
        else if (k === "cols" || k === "per") v[k] = +val; else v[k] = val;
        if (sheet) { renderSheet(); return; }
        break;
      }
      case "fiche": ficheId = el.dataset.id; if (!TAGS.length) loadTags().then(() => { if (ficheId) render(); }); break;
      case "ftag": {
        if (busy || !ficheId) return; const e = DB[ficheId]; const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(x => x.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        if (!autoTags(e).some(t => t.id === tag.id) && autoCands(e).some(t => t.id === tag.id)) { ASEL[e.id] = tag.id; break; } // au cas par cas : toucher une autre proposition = la choisir
        if (autoTags(e).some(t => t.id === tag.id)) { autoRefuse(e, tag.id); toast(`${mTag(tag)} ne sera plus proposée pour cette carte`); break; } // toucher une proposition = la refuser
        const on = !(e.tags || []).some(t => t.id === tag.id); if (!on) autoRefuse(e, tag.id); busy = true;
        const sc = root.querySelector(".ftags"), y = sc ? sc.scrollTop : 0;
        setTag([ficheId], { id: tag.id, name: tag.name, color: tag.color }, on).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); const s2 = root.querySelector(".ftags"); if (s2) s2.scrollTop = y; });
        return;
      }
      case "fichex": ficheId = null; break;
      case "packquit": PACK = null; ficheId = null; break;
      case "pkth": if (!PKP) return; PKP.th = true; ficheId = PKP.ids[PKP.i]; thSheet = { q: "", t: null }; pkRender(); return;
      case "pktheme": if (!PKP) return; { const e = pkCard(), t = (UI.themes || []).find(x => x.id === el.dataset.id); if (e && t && pasAMoi(e)) { const w = thRes(t, e.card); if (w || !themesOf(e.card).includes(t)) { t.kw = w ? t.kw.filter(x => x !== w) : [...(t.kw || []), "=" + e.card.wikipedia_title]; saveUI(); THK = null; pkRender(); toast(w ? `Réservation annulée : ${mTheme(t)}` : `${mCard(e)} réservée dans ${mTheme(t)}\nrangée dès que tu l'auras`, 3200); return; } } } PKP.th = true; ficheId = PKP.ids[PKP.i]; thSheet = { q: "", t: el.dataset.id }; pkRender(); return;
      case "pkkind": { const k = el.dataset.k; UI.fpk = Object.assign({}, UI.fpk, { [k]: fpKind(k) === "themes" ? "tags" : "themes" }); saveUI(); pkRender(); return; }
      case "pkall": if (!PKP) return; PKP.tag = true; ficheId = PKP.ids[PKP.i]; tagSheet = { q: "" }; loadTags().then(() => pkRender()); pkRender(); return;
      case "pkstar": { const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || busy) return; busy = true; setStar(e.id, !e.starred).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; pkRender(); }); return; }
      case "pkrcy": {
        const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || e.starred || busy) return;
        if (!recOui(e)) return;
        busy = true; el.classList.add("wait"); recycle([e.id]).then(j => { toast(`Carte recyclée${j.balance != null ? " · solde " + mW(j.balance) : ""}`); QUEUE = QUEUE.filter(x => x !== e.id); saveQ(); }).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; pkRender(); }); return;
      }
      case "pkfix": { const k = el.dataset.k; UI.fpx = Object.assign({}, UI.fpx, { [k]: !fpFix(k) }); saveUI(); pkRender(); return; }
      case "pkprice": { const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || busy) return; busy = true; el.classList.add("wait"); refreshPrice(e.card.id, rarOf(e)).then(ok => { busy = false; if (ok) { const p = priceOf(e); toast(p ? `${mW(p.avg)} moyenne de la dernière semaine avec des ventes` : `${mW(null)} aucune vente récente`); } pkRender(); }); return; }
      case "pktag": {
        const e = pkCard(); if (!e || busy) return;
        const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(x => x.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        if (pasAMoi(e) || rsvPk(e) && rsvVu(e).some(t => t.id === tag.id)) { const on = rsvPose(e, tag); pkRender(); toast(on ? `${mTag(tag)} réservée pour ${mCard(e)}\nposée quand tu l'auras` : `Réservation annulée : ${mTag(tag)}`, 3200); return; }
        if (!autoTags(e).some(t => t.id === tag.id) && autoCands(e).some(t => t.id === tag.id)) { ASEL[e.id] = tag.id; delete PKP.ex[e.id]; pkRender(); return; } // au cas par cas : toucher une autre proposition = la choisir
        if (autoTags(e).some(t => t.id === tag.id)) { autoRefuse(e, tag.id); pkRender(); toast(`${mTag(tag)} ne sera plus proposée pour cette carte`); return; } // toucher une proposition = la refuser
        const on = !(e.tags || []).some(t => t.id === tag.id); if (!on) autoRefuse(e, tag.id); busy = true; pkRender();
        setTag([e.id], { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, on).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; pkRender(); });
        return;
      }
      case "fautook": {
        const e = ficheId && DB[ficheId]; if (!e || busy) return; const prop = autoTags(e); if (!prop.length) return; busy = true; render();
        (async () => { for (const tag of prop) await setTag([e.id], { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, true); })().then(() => toast(`Étiquette${prop.length > 1 ? "s" : ""} auto posée${prop.length > 1 ? "s" : ""} : ${prop.map(mTag).join(" ")}`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
      case "pkexcl": { // étiquette auto de la carte en vue : ne pas la poser (refus mémorisé), ou la remettre
        const e = pkCard(); if (!e) return; const x = PKP.ex[e.id];
        if (x) { for (const t of x) delete THX[e.id + "|" + t.id]; store("thx", THX); delete PKP.ex[e.id]; }
        else { const L = autoTags(e); if (!L.length) return; PKP.ex[e.id] = L; L.forEach(t => autoRefuse(e, t.id)); }
        pkRender(); return;
      }
      case "pkdit": PKED = {}; pkRender(); return;
      case "pkdok": PKED = null; pkRender(); return;
      case "pkreset": if (!confirm("Remettre le panneau de paquet dans l'agencement d'origine de WikiUI ?")) return; PKED = {}; for (const k of ["pkl", "fpc", "fpk", "fpx"]) delete UI[k]; saveUI(); pkRender(); return;
      case "pksel": PKED = { sel: PKED && PKED.sel === el.dataset.k ? null : el.dataset.k }; pkRender(); return;
      case "pkmv": { const s = pkl(), k = PKED && PKED.sel, j = k && pkOther[k][el.dataset.d]; if (!j) return; const b = s[k]; [s[k], s[j]] = [s[j], b]; pkSave(s); PKED = { sel: PKS.find(x => s[x] === b) }; pkRender(); return; }
      case "pkdel": { const s = pkl(), k = PKED && PKED.sel; if (!k) return; s[k] = null; PKED = {}; pkSave(s); pkRender(); return; }
      case "pkadd": PKED = { add: el.dataset.k }; pkRender(); return;
      case "pkaddx": PKED = {}; pkRender(); return;
      case "pkput": { const s = pkl(), k = PKED && PKED.add, b = el.dataset.b; if (!k || !pkFree(s).includes(b)) return; s[k] = b; pkSave(s); PKED = { sel: PKS.find(x => s[x] === b) }; pkRender(); return; }
      case "pkcol": { const k = el.dataset.k, L = fpCols(); UI.fpc = L.includes(k) ? L.filter(c => c !== k) : [...L, k]; saveUI(); pkRender(); return; }
      case "pkautook": {
        const e = PKP && DB[PKP.ids[PKP.i]]; if (!e || busy) return; const prop = autoTags(e); if (!prop.length) return; busy = true; pkRender();
        (async () => { for (const tag of prop) await setTag([e.id], { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, true); })().then(() => toast(`Étiquette${prop.length > 1 ? "s" : ""} auto posée${prop.length > 1 ? "s" : ""} : ${prop.map(mTag).join(" ")}`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; pkRender(); });
        return;
      }
      case "nav": { const L = ficheList(), i = L.findIndex(x => x.id === ficheId), j = i + +el.dataset.d; if (L[j]) ficheId = L[j].id; break; }
      case "qskip": { qClean(); const i = QUEUE.indexOf(ficheId); if (i > -1) { QUEUE.splice(i, 1); QUEUE.push(ficheId); saveQ(); } ficheId = QUEUE[0] || null; break; }
      case "qquit": qMode = false; ficheId = null; break;
      case "qopen": qClean(); if (!QUEUE.length) break; qMode = true; ficheId = QUEUE[0]; break;
      case "qdel": { const n0 = QUEUE.length; QUEUE = QUEUE.filter(id => !SEL.has(id)); saveQ(); toast(`${nCart(n0 - QUEUE.length)} retirée(s) de la file de prix`); actSheet = null; SEL = null; break; }
      case "qclear": if (!confirm("Vider la file de prix ?")) return; QUEUE = []; saveQ(); break;
      case "qadd": { const n0 = QUEUE.length; for (const id of SEL) if (!QUEUE.includes(id)) QUEUE.push(id); saveQ(); toast(`₩ ${nCart(QUEUE.length - n0)} ajoutée(s) à la file de prix`); actSheet = null; SEL = null; break; }
      case "csfin": { const e = DB[ficheId], id = e.card.id, o = CS[id] || {}, v = el.dataset.v, au = finAuto(e); if (v === au) delete o.fin; else o.fin = v || "-"; if (Object.keys(o).length) CS[id] = o; else delete CS[id]; saveCS(); break; } // « Par défaut » sur une carte à finition d'office = la refuser
      case "info": { UI.info = !UI.info; saveUI(); const e = UI.info && carteVue(); if (e) ventesLire(e.card.id, rarOf(e)); break; }
      case "ventes": ventesLire(el.dataset.id, el.dataset.r, true); return;
      case "recycle1": {
        const e = DB[ficheId]; if (!e || e.starred || busy) return;
        if (!recOui(e)) return;
        const L = qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : listFor(v), i = L.findIndex(x => x.id === ficheId), next = L[i + 1] || L[i - 1];
        busy = true; el.classList.add("wait");
        recycle([e.id]).then(j => { toast(`Carte recyclée${j.balance != null ? " · solde " + mW(j.balance) : ""}`); QUEUE = QUEUE.filter(x => x !== e.id); saveQ(); ficheId = next && DB[next.id] ? next.id : null; if (!ficheId) qMode = false; }).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
      case "price": {
        if (busy) return; busy = true; el.classList.add("wait");
        const e = carteVue(), inQ = qMode && QUEUE.includes(ficheId);
        refreshPrice(el.dataset.id, e ? rarOf(e) : null, inQ ? e : null).then(ok => { busy = false; if (ok && inQ) { QUEUE = QUEUE.filter(x => x !== ficheId); saveQ(); qClean(); if (QUEUE.length) ficheId = QUEUE[0]; else { qMode = false; toast("File de prix terminée"); } } render(); });
        return;
      }
      case "fold": { const k = el.dataset.k, s2 = new Set(v.open || []); s2.has(k) ? s2.delete(k) : s2.add(k); vmeta("open", [...s2]); break; }
      case "selmode": if (!SEL) hintOnce("selmode"); SEL = SEL ? null : new Set(); SELALL = false; actSheet = null; break;
      case "selall": { const L = listFor(v), PI = pageInfo(v, L); openOnly(v, PI.slice).forEach(e => SEL.add(e.id)); break; }
      case "selfilter": openOnly(v, listFor(v)).forEach(e => SEL.add(e.id)); SELALL = true; break;
      case "selpage": { const L = listFor(v), PI = pageInfo(v, L); SEL = new Set(openOnly(v, PI.slice).map(e => e.id)); SELALL = false; break; }
      case "selnone": SEL = new Set(); actSheet = null; break;
      case "selacts": actSheet = { mode: "" }; break;
      case "actx": actSheet = null; break;
      case "actback": actSheet = { mode: "" }; break;
      case "actmode": actSheet = { mode: el.dataset.m }; break;
      case "bstar": { if (busy) return; const on = el.dataset.on === "1", ids = [...SEL].filter(id => DB[id] && DB[id].starred !== on); busy = true; render();
        bulkStar(ids, on).then(() => toast(`${ids.length} carte${ids.length > 1 ? "s" : ""} ${on ? "ajoutée(s) aux" : "retirée(s) des"} favoris`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; actSheet = null; render(); }); return; }
      case "untag": { if (busy) return; const tid = el.dataset.id, ids = [...SEL].filter(id => (DB[id].tags || []).some(t => t.id === tid)); busy = true; render();
        bulkUntag(ids, tid).then(() => toast(`Étiquette retirée de ${ids.length} carte${ids.length > 1 ? "s" : ""}`)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "recycle": { if (busy) return; const KP = v.dup ? dupInfo().keep : null, ids = [...SEL].filter(id => DB[id] && !DB[id].starred && !(v.dup && (DB[id].count || 1) > 1) && !(KP && KP.has(id))).slice(0, RMAX); if (!ids.length) { toast("Rien à recycler."); return; } busy = true; render();
        recycle(ids).then(j => { ids.forEach(id => { if (!DB[id]) SEL.delete(id); }); const left = [...SEL].filter(id => DB[id] && !DB[id].starred).length; toast(`${nCart(j.discarded_count ?? ids.length)} recyclée(s)${j.balance != null ? " · solde " + nf(j.balance) : ""}${left ? `\n${left} encore sélectionnée${left > 1 ? "s" : ""}` : ""}`); if (!left) { SEL = new Set(); actSheet = null; } }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "gpg": { const k = el.dataset.k, g = v.id + "\u0001" + k; GP[g] = Math.max(0, (GP[g] || 0) + +el.dataset.d); render(); const h = [...root.querySelectorAll(".body .gh")].find(x => x.dataset.k === k); if (h) h.scrollIntoView({ block: "start" }); vFill(); return; }
      case "pg": PAGE[v.id] = Math.max(0, (PAGE[v.id] || 0) + +el.dataset.d); render(); { const b = root.querySelector(".body"); if (b) b.scrollTop = 0; vFill(); } return;
      case "design": SMP = {}; designOpen = "profile"; break;
      case "pblk": { const S2 = pblkSlots().slice(); S2[+el.dataset.i] = el.dataset.v; UI.pblk = S2; saveUI(); break; }
      case "pstat": PSTAT = PSTAT === el.dataset.k ? null : el.dataset.k; haptic(); break;
      case "dtst": edit(L => { L[dSize].tags = true; L[dSize].tstyle = el.dataset.v; }); break;
      case "dimg": edit(L => { L[dSize][el.dataset.k] = el.dataset.v; }); break;
      case "dfav": SFAV = !SFAV; break;
      case "dsample": SAMPLE = el.dataset.v; break;
      case "sellsite": { // appui long sur ₩ : vendre sur WikiMasters (la vente se fait dans la fenêtre du site)
        const e = ficheId && DB[ficheId]; if (e) { const t = e.card.wikipedia_title; try { sessionStorage.setItem("wcx:sell", t); } catch (_) {} try { navigator.clipboard.writeText(t).then(() => { try { sessionStorage.setItem("wcx:sellcp", "1"); } catch (_) {} }, () => {}); } catch (_) {} }
        if (ACC && ACC.auc && ACC.auc.n >= ACC.auc.max) toast(`Déjà ${ACC.auc.n} enchères en cours sur ${ACC.auc.max} possibles.`, 4000);
        UI.open = false; saveUI(); designOpen = false; ficheId = null; render(); setTimeout(() => location.assign("/collection"), 180); return;
      }
      case "dcopy": { // réglage de base à intégrer au script : copié pour être collé à Claude
        const txt = dFin ? `WikiUI ${APPV} · finition ${finBy(dFin).nom} :\n` + JSON.stringify({ fins: [{ id: dFin, nom: finBy(dFin).nom, look: FK(dFin) }] }) : `WikiUI ${APPV} · apparence ${dRar} :\n` + JSON.stringify({ look: { [dRar]: LK(dRar) } });
        const ok = () => toast("Copié : à coller à Claude"), ko = () => { try { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); ok(); } catch (e) { toast("Copie impossible"); } };
        try { navigator.clipboard.writeText(txt).then(ok, ko); } catch (e) { ko(); }
        return;
      }
      case "dbdg": { const k = el.dataset.k, v = el.dataset.v; edit(L => { const z = L[dSize]; if (/bk$/.test(k)) { if (z[k]) delete z[k]; else z[k] = true; } else z[k] = v === "t" ? true : v === "f" ? false : v; }); break; }
      case "profile": SMP = {}; designOpen = "profile"; break;
      case "tagord": if (el.dataset.v === "mine" && !(UI.tagmine || []).length) UI.tagmine = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr")).map(t => t.id); UI.tagord = el.dataset.v; saveUI(); break;
      case "tagfirst": UI.tagfirst = el.dataset.v === "1"; saveUI(); break;
      case "edmv": edBouge(el.dataset.k, el.dataset.id, el.dataset.d); return;
      case "rsvgo": { const L = rsvDue(); if (busy || !L.length) return; busy = true; rsvBande(); rsvEnvoie(L).then(() => toast(L.length === 1 ? `${mCard(L[0][1])} · ${L[0][2].map(mTag).join(" ")}` : `Étiquettes réservées posées sur ${nCart(L.length)}`, 3200)).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); rsvBande(); }); return; }
      case "rsvx": RSVX = el.dataset.k; rsvBande(); return;
      case "rsvdel": { const r = RSV.find(x => x.t === el.dataset.t); if (!r) return; r.tags = el.dataset.id ? r.tags.filter(x => x !== el.dataset.id) : []; RSV = RSV.filter(x => x.tags.length); saveRSV(); rsvSoon(); toast(`Réservation annulée : ${mB(r.t)}`); break; }
      case "tagsed": if (!tagSheet) return; TDR = null; tagSheet.ed = tagSheet.ed === el.dataset.id ? null : el.dataset.id; break;
      case "edvoir": { // appui long sur une étiquette ou un thème d'une colonne : son éditeur
        const th = el.dataset.a === "pktheme", id = el.dataset.id; if (PKP) { PKP[th ? "th" : "tag"] = true; ficheId = PKP.ids[PKP.i]; } if (!ficheId) return; TDR = THDR = null; if (th) thSheet = { q: "", t: id }; else tagSheet = { q: "", ed: id }; if (PKP) pkRender(); else render(); return; }
      case "tedit": TDR = null; if (tagSheet) { tagSheet.ed = null; break; } TEDIT = el.dataset.id && TEDIT !== el.dataset.id ? el.dataset.id : null; break;
      case "tsave": { const b = el.closest(".tedit"), t = tagById(el.dataset.id); if (!t || busy) return; busy = true;
        tagSave(t.id, tagNom(t.name, b.querySelector(".temo").value.trim(), b.querySelector(".tname").value), TDR && TDR.id === t.id && TDR.col || t.color).then(() => { TEDIT = null; TDR = null; if (tagSheet) tagSheet.ed = null; const x = tagById(t.id) || t; toast(`${mTag(x)} enregistrée\n${nCart(all().filter(e => (e.tags || []).some(g => g.id === t.id)).length)}`, 3200); }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "tmerge": { const b = el.closest(".tedit"), to = b.querySelector(".tmerge").value, A = tagById(el.dataset.id), B = tagById(to); if (busy || !A) return;
        if (TSRC !== "merge") { // dupliquer (cartes d'une autre étiquette) ou créer à partir d'un thème : la source n'est pas modifiée
          const th = TSRC === "theme" && (UI.themes || []).find(x => x.id === to); if (TSRC === "theme" ? !th : !B) { toast(TSRC === "theme" ? "Choisis d'abord un thème." : "Choisis d'abord l'étiquette à copier."); return; }
          const ids = (th ? themeCards(th) : all().filter(e => (e.tags || []).some(g => g.id === B.id))).filter(e => !(e.tags || []).some(g => g.id === A.id)).map(e => e.id);
          if (!ids.length) { toast("Aucune carte à ajouter : elles ont déjà cette étiquette."); return; }
          if (!confirm(`Poser cette étiquette sur ${nCart(ids.length)} ?\n\n${A.name}\n\n${th ? "Cartes du thème" : "Cartes qui ont l'étiquette"} : ${th ? th.name : B.name}\n${th ? "Le thème" : "Cette étiquette"} ne change pas.`)) return; busy = true; toast("Étiquetage en cours…");
          tagSpread(ids, A).then(() => toast(`${mTag(A)} posée sur ${nf(ids.length)} carte${ids.length > 1 ? "s" : ""}\n${th ? "du thème " + mTheme(th) : "de " + mTag(B)}`, 3200)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return;
        }
        if (!B) { toast("Choisis l'étiquette de destination."); return; }
        if (!confirm(`Fusionner ces deux étiquettes ?\n\n${A.name}  →  ${B.name}\n\nLes ${nCart(A.n)} de la première reçoivent la seconde, puis la première est supprimée. Irréversible.`)) return; busy = true; toast("Fusion en cours…");
        tagMerge(A.id, B.id).then(n => { toast(`${nCart(n)} passées dans ${mTag(B)}`); TEDIT = null; if (tagSheet) tagSheet.ed = null; }).catch(err => toast("✕ " + err.message + " Rien n'a été supprimé si l'étape a échoué avant la fin.")).finally(() => { busy = false; render(); }); return; }
      case "tdel": { const A = tagById(el.dataset.id); if (!A || !confirm(`Supprimer cette étiquette ?\n\n${A.name}\n\nElle sera retirée de ses ${nCart(A.n)}. Irréversible.`)) return; busy = true;
        tagDelete(A.id).then(n => { toast(`${mTag(A)} supprimée (${nCart(n)})`); TEDIT = null; if (tagSheet) tagSheet.ed = null; }).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "thnew": { const i = $R(".nth"), name = (i && i.value || "").trim(); if (!name) return; const t = { id: "th" + Date.now().toString(36), name, emo: (name.match(EMO) || [""])[0], color: TCOLS[(UI.themes || []).length % TCOLS.length], kw: [normT(name.replace(EMO, "")).trim()].filter(Boolean) }; UI.themes = [...(UI.themes || []), t]; saveUI(); THK = null; THEDIT = t.id; toast(`Thème créé : ${mTheme(t)}\n${nCart(themeCount(t))}`, 3200); break; }
      case "thedit": THDR = null; if (thSheet) { thSheet.t = null; break; } THEDIT = el.dataset.id && THEDIT !== el.dataset.id ? el.dataset.id : null; break;
      case "thkwadd": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), i = $R(".thkw"), w = (i && i.value || "").trim(); if (!t || !w) return; if ((t.kw || []).some(k => normT(k).trim() === normT(w).trim())) { toast(`${mB(w)} est déjà dans ${mTheme(t)}`); return; } const n0 = themeCount(t); t.kw = [...(t.kw || []), w]; saveUI(); THK = null; thToast(t, w, true, n0); break; }
      case "thkwdel": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t) return; const w = (t.kw || [])[+el.dataset.k], n0 = themeCount(t); if (w == null) return; t.kw = t.kw.filter((_, k) => k !== +el.dataset.k); saveUI(); THK = null; thToast(t, w, false, n0); break; }
      case "thsave": { THDR = null; const t = (UI.themes || []).find(x => x.id === el.dataset.id), b = el.closest(".tedit"); if (!t) return; t.name = b.querySelector(".thname").value.trim() || t.name; t.emo = b.querySelector(".themo").value.trim();
        const i = b.querySelector(".thkw"), w = (i && i.value || "").trim(), n0 = themeCount(t), plus = w && !(t.kw || []).some(k => normT(k).trim() === normT(w).trim()); if (plus) t.kw = [...(t.kw || []), w]; // mot tapé sans toucher Ajouter : pas perdu
        saveUI(); THK = null; THEDIT = null; if (thSheet) thSheet.t = null; const n = themeCount(t), d = n - n0; toast(`${mTheme(t)} enregistré${plus ? `, avec ${mB(w)}` : ""}\n${nf(n)} carte${n > 1 ? "s" : ""} dans le thème${plus ? " · " + (d ? "+" + nf(d) : "aucune en plus") : ""}`, 3600); break; }
      case "thdel": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t || !confirm(`Supprimer ce thème ?\n\n${t.name}\n\nLes cartes et les étiquettes ne sont pas touchées.`)) return; UI.themes = UI.themes.filter(x => x.id !== t.id); for (const v of VIEWS) if ((v.th || []).includes(t.id)) v.th = v.th.filter(x => x !== t.id); finRelink("themes", t.id); saveViews(); saveUI(); THK = null; THEDIT = null; if (thSheet) thSheet.t = null; toast(`Thème ${mTheme(t)} supprimé`); break; }
      case "th2tag": { const s0 = $R(".nthsel"), t = (UI.themes || []).find(x => x.id === (s0 && s0.value)); if (busy) return; if (!t) { toast("Choisis d'abord un thème."); return; }
        const typed = (($R(".ntag") || {}).value || "").trim().slice(0, 48), name = typed || ((t.emo ? t.emo + " " : "") + t.name).slice(0, 48), same = x => x.trim().toLowerCase();
        const ex = allTagsUse().find(x => same(x.name) === same(name) || (!typed && same(x.name) === same(t.name)));
        const ids = themeCards(t).filter(e => !(ex && (e.tags || []).some(g => g.id === ex.id))).map(e => e.id); if (!ids.length) { toast("Aucune carte à étiqueter dans ce thème."); return; }
        if (!confirm(`${ex ? "Poser l'étiquette existante" : "Créer l'étiquette"} ${ex ? "" : "et la poser "}sur les ${nCart(ids.length)} de ce thème ?\n\nÉtiquette : ${ex ? ex.name : name}\nThème : ${t.name}`)) return; busy = true; toast("Étiquetage en cours…");
        (async () => { const tag = ex || await createTag(name, t.color); if (!tag) throw new Error("Étiquette non créée."); if (!ex) { UI.tagmine = [...(UI.tagmine || []), tag.id]; saveUI(); } await tagSpread(ids, tag); return tag; })()
          .then(tag => toast(`${mTag(tag)} posée sur ${nf(ids.length)} carte${ids.length > 1 ? "s" : ""}`, 3200)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "thauto": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t) return; const v = el.closest(".tedit").querySelector(".thauto").value; if (v) t.auto = v; else delete t.auto; saveUI(); toast(v ? `Auto : ${mTag(tagById(v) || {})} sera proposée à la révélation` : "Étiquette automatique retirée"); break; }
      case "autoapply": UI.autoapply = el.dataset.v === "1"; saveUI(); break;
      case "automode": UI.automode = el.dataset.v; saveUI(); break;
      case "thautox": { const t = (UI.themes || []).find(x => x.id === el.dataset.id); if (!t) return; delete t.auto; saveUI(); toast(`Étiquette auto retirée du thème ${mTheme(t)}`); break; }
      case "thclean": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), tag = t && tagById(t.auto); if (!tag || busy) return; const L = thOut(t); if (!L.length) return;
        if (!confirm(`Retirer cette étiquette de ${nCart(L.length)} qui ne sont plus dans le thème ?\n\nÉtiquette : ${tag.name}\nThème : ${t.name}\n\n${L.slice(0, 6).map(e => "· " + e.card.wikipedia_title).join("\n")}${L.length > 6 ? "\n…" : ""}\n\nAttention : l'étiquette est retirée même si tu l'avais posée à la main.`)) return;
        busy = true; toast("Retrait en cours…");
        bulkUntag(L.map(e => e.id), tag.id).then(() => toast(`${mTag(tag)} retirée de ${nCart(L.length)}`)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "thapply": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), sel = t && t.auto && tagById(t.auto) ? [tagById(t.auto)] : []; if (!t) return; if (!sel.length) { toast("Choisis d'abord l'étiquette du thème."); return; }
        const ids = themeCards(t).filter(e => autoOk(e, t.auto)).map(e => e.id); if (!ids.length) { toast("Aucune carte à étiqueter."); return; }
        if (!confirm(`Poser ces étiquettes sur les ${nCart(ids.length)} du thème ?\n\n${sel.map(x => x.name).join(", ")}\nThème : ${t.name}`)) return; busy = true; toast("Étiquetage en cours…");
        (async () => { for (const tag of sel) { for (const part of chunks(ids, 200)) await setTag(part, tag, true); patchCardsAdd(ids, tag); } })().then(() => toast(`${sel.map(mTag).join(" ")} posée sur ${nCart(ids.length)}`)).catch(err => toast("✕ " + err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "rsec": { if (setOn()) { UI.rset = Object.assign({}, UI.rset, { [el.dataset.v]: !(UI.rset || {})[el.dataset.v] }); saveUI(); break; } UI.rsec = UI.rsec || {}; UI.rsec[el.dataset.v] = UI.rsec[el.dataset.v] === false; saveUI(); break; }
      case "hand": UI.hand = el.dataset.v; saveUI(); break;
      /* fiche : personnalisation sur place (10-fiche.js) */
      case "fedit": FED = {}; break;
      case "fedok": FED = null; break;
      case "siteno": { if (el.dataset.v === "mk" || el.dataset.v === "wish") { if (WCSF) { WCSF.setAttribute("data-wcs-mk", ""); ficheCale(); } toast("Touche " + mB(el.dataset.v === "mk" ? "Marché" : "Liste de souhaits") + ", plus bas dans la page", 3600); return; } const l = el.dataset.v === "disc" ? "Défausser" : "Mettre aux enchères"; if (FSTAR) { toast(`Carte en favori, donc verrouillée\nretire l'étoile pour ${el.dataset.v === "disc" ? "la défausser" : "la vendre"}`, 3600); return; } if (WCSF) { WCSF.setAttribute("data-wcs-vb", ""); ficheCale(); } toast("Touche " + mB(l) + ", plus bas dans la fiche", 3600); return; }
      case "fereset": if (!confirm("Remettre la fiche dans l'agencement d'origine de WikiUI ?")) return; FED = {}; if (PKP && PKP.fi) { delete UI.fpc; delete UI.fpk; delete UI.fpx; delete UI.fsa; delete UI.fsx; } UI.fl = clone(FL0); saveUI(); break;
      case "febar": { const k = el.dataset.k, f = fl(), g = feGroup(f, k), j = g[g.indexOf(k) + +el.dataset.d]; if (!j) return; const a = f.order.indexOf(k), b = f.order.indexOf(j); [f.order[a], f.order[b]] = [j, k]; flSave(f); break; }
      case "fehide": { const k = el.dataset.k, f = fl(); if (k === "acts") return; if (f.hide.includes(k)) f.hide = f.hide.filter(x => x !== k); else { f.hide.push(k); if (k === "tags" && !f.acts.includes("tags")) { f.acts.push("tags"); toast("Bouton Étiquettes remis dans la barre d'action :\nc'est le seul accès quand leur barre est masquée"); } } FED = {}; flSave(f); break; }
      case "fecol": { const k = el.dataset.k, f = fl(); f.col = f.col.includes(k) ? f.col.filter(x => x !== k) : flCols(f.col.concat(k)); FED = {}; flSave(f); break; }
      case "ferows": { const f = fl(); f.n = f.n === 2 ? 1 : 2; flSave(f); break; }
      case "fesel": { const v = el.dataset.k + "|" + el.dataset.b, na = el.dataset.k === "acts" && carteVue() && feNa(el.dataset.b, carteVue()); if (na) toast(`${FLB.acts[el.dataset.b]} : absent de cette carte\n${na}`, 4200); FED = { sel: FED && FED.sel === v ? null : v }; break; }
      case "femv": { const [k, b] = (FED && FED.sel || "").split("|"), f = fl(), L = f[k]; if (!L) return; const i = L.indexOf(b), j = i + +el.dataset.d; if (i < 0 || !L[j]) return; [L[i], L[j]] = [L[j], L[i]]; flSave(f); break; }
      case "fedel": { const [k, b] = (FED && FED.sel || "").split("|"), f = fl(); if (!f[k] || !feCanDel(f, k, b)) return; f[k] = f[k].filter(x => x !== b); FED = {}; flSave(f); break; }
      case "feadd": FED = { add: el.dataset.k }; break;
      case "feaddx": FED = {}; break;
      case "feput": { const k = FED && FED.add, b = el.dataset.b, f = fl(); if (!k || !FLB[k][b] || f[k].includes(b)) return; f[k].push(b); FED = { sel: k + "|" + b }; flSave(f); break; }
      case "newtag": { const i = $R(".ntag"), name = (i && i.value || "").trim(); if (!name) return; if (allTagsUse().some(t => t.name.toLowerCase() === name.toLowerCase())) { toast("Cette étiquette existe déjà."); return; } createTag(name).then(t => { if (t) { UI.tagmine = [...(UI.tagmine || []), t.id]; saveUI(); toast(`Étiquette créée : ${mTag(t)}`); } }).catch(err => toast(err.message, 0, err)).finally(render); return; }
      case "fontall": UI.fontAll = !UI.fontAll; saveUI(); fontPreset(); fontLooks("Ma police"); break;
      case "fontdel": if (!confirm(`Supprimer cette police ?\n\n${FONT}`)) return; FONT = null; idbSet("font", null).catch(() => {}); delete TPRE["Ma police"]; fontLooks("Actuel"); break;
      case "netlog": UI.netlog = el.dataset.v === "on"; saveUI(); toast(UI.netlog ? "● Journal réseau activé" : "Journal réseau arrêté"); break;
      case "netexport": exportNet(); return;
      case "netclear": if (!confirm("Vider le journal réseau ?")) return; NETLOG = []; idbSet("netlog", NETLOG).catch(() => {}); break;
      case "dclose": designOpen = false; if (PROFX) { PROFX = false; UI.open = false; saveUI(); } break;
      case "gopulls": UI.open = false; saveUI(); designOpen = false; ficheId = null; render(); location.assign("/pulls"); return;
      case "amisel": case "amitag": case "amikw": case "amidel": case "amimk": amiAct(a, el.dataset.v); break;
      case "amiopen": amiAct(a, el.dataset.v); /* puis le Profil, ✕ revient à l'échange */
      case "openprof": SMP = {}; UI.open = true; saveUI(); designOpen = "profile"; PROFX = true; ficheId = null; sheet = null; if (dbReady && !all().length) setTimeout(() => sync(true), 300); break;
      case "wvset": case "wvrev": case "wvg": case "wvre": case "wvpan": case "wvqo": case "wvsale": case "wvq": case "wvf": case "wval": wvAct(a, el); return;
      case "wvall": wvAct(a, el); return;
      case "xvset": xvSet(el.dataset.id); return;
      case "wvper": UI.wvper = +el.dataset.v; saveUI(); WBACK && (WBACK.re = true); renderSheet(); return;
      case "psopen": PRSO = PRSO === +el.dataset.i ? null : +el.dataset.i; siteScan(); return;
      case "psset": { const S2 = profSlots().slice(); S2[PRSO] = el.dataset.v; UI.psite = S2; PRSO = null; saveUI(); siteScan(); return; }
      case "siteacts": document.documentElement.toggleAttribute("data-wcs-sa"); siteScan(); return;
      case "sitedock": if (dockQ()) { dockQset(false); return; } if (document.documentElement.hasAttribute("data-wcs-al")) { alSet(false); return; } if (WBACK && sheet) { wvx(); return; } if (document.documentElement.hasAttribute("data-wcs-ow")) { wvAct("wvpan", el); return; } dockOpen(!document.documentElement.hasAttribute("data-wcs-bo")); return;
      case "wishre": wishRead(el.dataset.v); return;
      case "sitecols": if (!WCS) return;
        UI.site = Object.assign({}, UI.site, { [WCS.k]: el.dataset.v ? +el.dataset.v : siteCols(WCS.k) === 2 ? 4 : 2 }); saveUI(); siteScan(); return;
      case "ovtoggle": UI.off = !UI.off; saveUI(); siteGold(); siteScan(true); { const H = UI.hints || (UI.hints = {}), t1 = !UI.off && !H.param; if (t1) { H.param = 1; saveUI(); } toast(UI.off ? "WikiUI éteinte : WikiMasters reprend la main" : "WikiUI allumée" + (t1 ? "\nses réglages sont dans la page Paramètres du site" : ""), t1 ? 4200 : 0); } break;
      case "dtab": dTab = el.dataset.v; break;
      case "drar": dRar = el.dataset.v; dFin = ""; if (dTab === FTAB) dTab = "cadre"; break;
      case "dfin": dFin = el.dataset.v; if (dFin === SHY) { dRar = "L"; if (dTab === "cadre" || dTab === FTAB) dTab = "fond"; } else if (dTab === "cadre") dTab = FTAB; break;
      case "finnew": finNew(); break;
      case "findel": finDel(dFin); break;
      case "finmv": { const L = D.fins, i = L.findIndex(f => f.id === dFin), j = i + +el.dataset.d; if (i < 0 || !L[j] || L[j].id === SHY) return; [L[i], L[j]] = [L[j], L[i]]; saveDesign(); applyDesign(); break; }
      case "finunl": { const f = finBy(dFin), k = el.dataset.k; if (!f || !f[k]) return; f[k] = f[k].filter(x => x !== el.dataset.id); saveDesign(); break; }
      case "dsize": dSize = el.dataset.v; break;
      case "dset": dset(el.dataset.p, el.dataset.v, el.dataset.t); break;
      case "favk": { const v = el.dataset.v, m = dSize === "mini"; D.fav[dSize] = v ? ["star", "dia", "frame"].filter(k => (k === v) !== favHas(m, k)).join(" ") : ""; saveDesign(); applyDesign(); break; }
      case "dpre": edit(L => { L.typo = Object.assign({ preset: el.dataset.v }, TPRE[el.dataset.v]); }); break;
      case "dpref": edit(L => { if (el.dataset.k === "fond") L.fond = clone(fondPre(el.dataset.v)); else { const v = el.dataset.v; L.cadre = clone(v[0] === "a" ? CADRE_ANC[v.slice(1)] : CADRE_PRE[v]); } }); break;
      case "lksave": lkSave(); break;
      case "lksaveall": lkSaveAll(); break;
      case "lkreset": lkReset(); break;
      case "lkresetall": lkResetAll(); break;
      case "dexport": exportDesign(el.dataset.v); return;
      case "bdreset": D.badges.q = DESIGN_DEFAULT.badges.q.slice(); D.badges.v = DESIGN_DEFAULT.badges.v.slice(); saveDesign(); break;
      case "dimport": { const inp = $R(".dfile"); if (inp) inp.click(); return; }
      case "dreset": if (!confirm("Revenir au design livré avec la surcouche ? Tes réglages de design seront effacés.")) return; D = clone(DESIGN_DEFAULT); DR = {}; FDR = {}; dFin = ""; saveDR(); saveFDR(); saveDesign(); applyDesign(); break;
      case "pick": { const id = el.dataset.id; SEL.has(id) ? SEL.delete(id) : SEL.add(id); selPatch(id); return; }
      case "tagsheet": actSheet = null; tagSheet = { q: "" }; loadTags().then(() => { if (tagSheet) render(); }); break;
      case "tagx": tagSheet = null; actSheet = null; break;
      case "thsheet": thSheet = { q: "", t: null }; break;
      case "thx": thSheet = null; if (PKP) PKP.th = false; break;
      case "thsw": THDR = null; thSheet.t = thSheet.t === el.dataset.id ? null : el.dataset.id; thSheet.q = ""; break;
      case "thsword": { const t = (UI.themes || []).find(x => x.id === el.dataset.id), w = el.dataset.w; if (!t || !w) return; const n0 = themeCount(t), has = (t.kw || []).some(k => normT(k) === w); t.kw = has ? (t.kw || []).filter(k => normT(k) !== w) : [...(t.kw || []), w]; saveUI(); THK = null; thToast(t, w, !has, n0); break; }
      case "thsnew": { const name = (thSheet.q || "").trim(); if (!name) return; const t = { id: "th" + Date.now().toString(36), name, emo: (name.match(EMO) || [""])[0], color: TCOLS[(UI.themes || []).length % TCOLS.length], kw: [] }; UI.themes = [...(UI.themes || []), t]; thSheet = { q: "", t: t.id }; saveUI(); THK = null; toast(`Thème créé : ${mTheme(t)}\nchoisis ses mots-clés`, 3200); break; }
      case "star": { const e = DB[ficheId]; if (!e || busy) return; busy = true; setStar(e.id, !e.starred).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); }); return; }
      case "tagtoggle": {
        if (busy) return; const ids = ficheId ? [ficheId] : [...SEL];
        const tag = TAGS.find(t => t.id === el.dataset.id) || all().flatMap(e => e.tags || []).find(t => t.id === el.dataset.id); if (!tag) return;
        if (ficheId && pasAMoi(carteVue())) { const e = carteVue(), on = rsvPose(e, tag); render(); toast(on ? `${mTag(tag)} réservée pour ${mCard(e)}\nposée quand tu l'auras` : `Réservation annulée : ${mTag(tag)}`, 3200); return; }
        const on = ficheId ? !(DB[ficheId].tags || []).some(t => t.id === tag.id) : true;
        busy = true; render();
        setTag(ids, { id: tag.id, name: tag.name, color: tag.color, user_id: tag.user_id, created_at: tag.created_at }, on).then(() => { if (ids.length > 1) toast(`${mTag(tag)} posée sur ${ids.length} cartes`); }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
      case "tagnew": {
        if (busy) return; const name = (tagSheet.q || "").trim(); if (!name) return; const ids = ficheId ? [ficheId] : [...SEL];
        busy = true; render();
        const cv = ficheId && carteVue(); createTag(name).then(t => t && (cv && pasAMoi(cv) ? Promise.resolve(rsvPose(cv, t)).then(() => toast(`Étiquette créée : ${mTag(t)}\nréservée pour ${mCard(cv)}`, 3200)) : setTag(ids, t, true).then(() => toast(`Étiquette créée : ${mTag(t)}\nposée sur ${ids.length > 1 ? nCart(ids.length) : mCard(DB[ids[0]])}`, 3200)))).then(() => { if (tagSheet) tagSheet.q = ""; }).catch(err => toast(err.message, 0, err)).finally(() => { busy = false; render(); });
        return;
      }
    }
    if (edLeger(a)) return;
    render();
  }

