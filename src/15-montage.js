
  /* ---------- montage ---------- */
  const HOSTL = [], TOUCH = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"];
  /* bloc à nous posé dans une page du site : mêmes écouteurs que #wcx, et ses touchers ne remontent pas au site */
  function hote() {
    const h = document.createElement("div"); for (const [n, f, o] of HOSTL) h.addEventListener(n, f, o);
    for (const n of [...TOUCH, "change", "input"]) h.addEventListener(n, ev => ev.stopPropagation(), { passive: true }); return h;
  }
  function mount() {
    if (document.getElementById("wcx")) return;
    for (const x of document.querySelectorAll("#wcx-css,#wcx-design")) x.remove(); // remontage : sans ça, les anciens styles restent et l'emportent sur le design
    const st = document.createElement("style"); st.id = "wcx-css"; st.textContent = CSS; document.head.appendChild(st);
    const sd = document.createElement("style"); sd.id = "wcx-design"; document.head.appendChild(sd); applyDesign();
    root = document.createElement("div"); root.id = "wcx";
    root.innerHTML = `<div class="fabs"><button class="fab" data-a="ovtoggle" aria-label="WikiUI" aria-pressed="${!UI.off}">${LOGO} WikiUI</button><span class="fabx"></span></div><div class="app"></div><div class="rsvb" role="status" inert></div><div class="toast"></div>`;
    document.body.appendChild(root); siteGold();
    // ces boutons se touchent pendant qu'une fenêtre du site est ouverte : elle ne doit pas se croire touchée « à côté » et se fermer
    for (const n of TOUCH) root.addEventListener(n, ev => { if (ev.target.closest && ev.target.closest(".fabx,.pkp")) ev.stopPropagation(); }, { passive: true });
    fabX();
    /* on() : écoute #wcx, et aussi nos barres posées dans la fiche du site (HOSTL, repris par ficheBarre) */
    HOSTL.length = 0; const on = (n, f, o) => { root.addEventListener(n, f, o); HOSTL.push([n, f, o]); };
    on("input", ev => {
      if (ev.target.dataset && ev.target.dataset.c === "pmin") { act("set", { dataset: { k: "pmin", v: ev.target.value } }); return; }
      const t = ev.target, p = t.dataset && t.dataset.dp; if (!p || t.tagName === "SELECT") return;
      dset(p, t.value, t.dataset.t);
      if (t.type === "color") { const h = t.parentNode.querySelector(".hex"); if (h) h.value = t.value; }
      if (t.type === "range") { const b = t.parentNode.querySelector("b"); if (b) b.textContent = dfmt(t.value, +t.step, t.dataset.dp) + ((b.textContent.match(/\d([°a-z]+)$/) || ["", ""])[1]); }
    });
    on("change", ev => {
      const t = ev.target;
      if (t.tagName === "SELECT" && t.dataset.dp) { dset(t.dataset.dp, t.value, t.dataset.t); render(); return; }
      if (t.dataset && t.dataset.dp && t.type === "range") { render(); return; }
      if (t.dataset && t.dataset.bth) { const [k, i] = t.dataset.bth.split("."), x = Math.max(0, +t.value || 0), T = D.badges[k].slice(); T[+i] = x; for (let j = 1; j < T.length; j++) if (T[j] < T[j - 1]) { toast("Les seuils doivent aller croissant."); render(); return; } D.badges[k] = T; saveDesign(); render(); return; }
      if (t.dataset && t.dataset.dp && t.type === "color") { const h = t.parentNode.querySelector(".hex"); if (h) h.value = t.value; return; }
      if (t.dataset && t.dataset.hex) { let v = t.value.trim(); if (!v.startsWith("#")) v = "#" + v; if (/^#[0-9a-f]{6}$/i.test(v)) { dset(t.dataset.hex, v.toUpperCase()); render(); } else { toast("Code couleur attendu : #RRGGBB"); t.value = getD(t.dataset.hex); } return; }
      if (t.classList.contains("dfile") && t.files && t.files[0]) {
        t.files[0].text().then(txt => { const j = JSON.parse(txt); if (!j || !(j.look || (j.rar && j.fin))) throw 0; D = mergeDesign(j); DR = {}; FDR = {}; dFin = ""; saveDR(); saveFDR(); saveDesign(); applyDesign(); toast("Design importé"); render(); }).catch(() => toast("Ce fichier n'est pas un design WikiCollector."));
      }
    });
    let lpT = null, lpFired = false;
    on("pointerdown", ev => { const el = ev.target.closest("[data-long]"); if (!el) return; lpFired = false; lpT = setTimeout(() => { lpFired = true; act(el.dataset.long, el); if (el.dataset.long === "fullsync") toast("Synchro complète lancée"); }, 600); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(n => on(n, () => clearTimeout(lpT), true));
    on("click", ev => { if (lpFired && ev.target.closest("[data-long]")) { ev.stopImmediatePropagation(); ev.preventDefault(); lpFired = false; } }, true);
    on("contextmenu", ev => { if (ev.target.closest("[data-long]")) ev.preventDefault(); });
    on("error", ev => { const im = ev.target; if (im.tagName !== "IMG" || !im.dataset.raw) return; if (!im.dataset.tried) { im.dataset.tried = "1"; im.src = im.dataset.raw; } else im.remove(); }, true);

    /* étiquettes (Réglages) : appui long = sélectionner ; appui long maintenu + glisser = déplacer (ordre personnalisé) */
    let dragP = null, dT = null, dArm = false, dMoved = false, dX = 0, dY = 0, dEat = false;
    const dEnd = () => { clearTimeout(dT); dT = null; };
    on("pointerdown", ev => { const p = ev.target.closest(".tmg.fl .tpl"); if (!p) return; dragP = p; dArm = false; dMoved = false; dX = ev.clientX; dY = ev.clientY; dEnd();
      dT = setTimeout(() => { dArm = true; haptic(); dragP.classList.add("lp"); if (dragP.closest(".tmg.dd")) dragP.classList.add("drag"); }, 380); });
    on("touchmove", ev => { if (dArm && dragP && dragP.closest(".tmg.dd")) ev.preventDefault(); }, { passive: false });
    on("pointermove", ev => {
      if (!dragP) return;
      if (!dArm) { if ((ev.clientX - dX) ** 2 + (ev.clientY - dY) ** 2 > 81) { dEnd(); dragP = null; } return; }
      if (!dragP.closest(".tmg.dd")) return;
      dMoved = true; dragP.style.pointerEvents = "none"; const u = document.elementFromPoint(ev.clientX, ev.clientY); dragP.style.pointerEvents = "";
      const o = u && u.closest && u.closest(".tmg.fl .tpl"); if (o && o !== dragP) { const b = o.getBoundingClientRect(), sib = [...o.parentNode.children].filter(x => x !== dragP), before = new Map(sib.map(x => [x, x.getBoundingClientRect()])); const ref = ev.clientX < b.left + b.width / 2 ? o : o.nextSibling; if (ref !== dragP && ref !== dragP.nextSibling) { o.parentNode.insertBefore(dragP, ref); for (const x of sib) { const a = before.get(x), n = x.getBoundingClientRect(), dx = a.left - n.left, dy = a.top - n.top; if (!dx && !dy) continue; x.style.transition = "none"; x.style.transform = `translate(${dx}px,${dy}px)`; requestAnimationFrame(() => { x.style.transition = "transform .2s ease"; x.style.transform = ""; }); } } } // les voisines glissent en douceur
      const db = dragP.closest(".tmg"); if (db) { const B = db.getBoundingClientRect(); if (ev.clientY < B.top + 30) db.scrollTop -= 10; else if (ev.clientY > B.bottom - 30) db.scrollTop += 10; }
    });
    const dDrop = () => {
      dEnd(); if (!dragP) return; const p = dragP; dragP = null; p.classList.remove("drag", "lp");
      if (!dArm) return; dArm = false; dEat = true; setTimeout(() => { dEat = false; }, 450);
      if (dMoved) { UI.tagmine = [...p.parentNode.querySelectorAll(".tpl")].map(r => r.dataset.id).filter(Boolean); UI.tagord = "mine"; saveUI(); haptic(); render(); }
      else { TEDIT = p.dataset.id; render(); } // appui long sans glisser : sélection
    };
    on("pointerup", dDrop); on("pointercancel", () => { if (dArm && dragP) return; dEnd(); dragP = null; });
    on("click", ev => { if (dEat && ev.target.closest(".tmg.fl")) { ev.stopPropagation(); ev.preventDefault(); } }, true);
    on("change", ev => {
      const t = ev.target;
      if (t.dataset && t.dataset.c === "tagfirst") { UI.tagfirst = t.checked; saveUI(); return; }
      if (t.dataset && t.dataset.c === "favc") { dset("fav.c", t.value); render(); return; }
      if (t.dataset && t.dataset.c === "finnom") { const f = finBy(dFin), n = t.value.trim().slice(0, 24); if (f && n && f.nom !== n) { f.nom = n; saveDesign(); toast(`Finition renommée : ${mB(n)}`); } render(); return; }
      if (t.dataset && t.dataset.c === "finlk") { const f = finBy(dFin), k = t.dataset.k; if (f && t.value && !f[k].includes(t.value)) { f[k].push(t.value); saveDesign(); } render(); return; }
      if (t.dataset && t.dataset.c === "fcol") { act("set", { dataset: { k: t.dataset.k, v: t.value, col: "1" } }); return; }
      if (t.dataset && t.dataset.c === "tact") { TSRC = TSRCS[t.value] ? t.value : "merge"; const b = t.closest(".tedit"); b.querySelector(".tmerge").innerHTML = tsrcOpts(t.dataset.id); b.querySelector(".tgo").textContent = TSRCS[TSRC][1]; return; } // sur place : garde le nom et la couleur en cours de saisie
      if (t.dataset && t.dataset.c === "tagord") { const v = t.value; if (v === "mine" && !(UI.tagmine || []).length) UI.tagmine = allTagsUse().sort((a, b) => a.name.localeCompare(b.name, "fr")).map(x => x.id); UI.tagord = v; saveUI(); render(); return; }
      if (t.dataset && (t.dataset.c === "cimg" || t.dataset.c === "cfit" || t.dataset.c === "czoom") && ficheId && DB[ficheId]) { const id = DB[ficheId].card.id, o = CS[id] || {};
        if (t.dataset.c === "cimg") { if (t.value) o.img = t.value; else delete o.img; } else if (t.dataset.c === "czoom") { if (t.value) o.zoom = +t.value; else delete o.zoom; } else { if (t.value) { const [a, b] = t.value.split("|"); o.fit = a; o.anc = b; } else { delete o.fit; delete o.anc; } }
        if (Object.keys(o).length) CS[id] = o; else delete CS[id]; saveCS(); render(); return; }
      if (t.dataset && t.dataset.c === "ednum") { const n = parseInt(t.value, 10); if (n > 0) edBouge(t.dataset.k, t.dataset.id, "n" + n); else render(); return; }
      if (t.dataset && t.dataset.c === "tcolp") { const b = t.closest(".tedit"); b.style.setProperty("--c", t.value); TDR = { id: t.dataset.id, emo: b.querySelector(".temo").value, name: b.querySelector(".tname").value, col: t.value }; return; }
      if (t.dataset && t.dataset.c === "vbgc") { const d = draftV(); if (!d.bg) return; d.bg = { k: d.bg.k, c: [...(d.bg.c || VBG[d.bg.k][1])] }; d.bg.c[+t.dataset.i] = t.value; render(); if (sheet) renderSheet(); return; }
      if (t.dataset && t.dataset.c === "thcolp") { const th = (UI.themes || []).find(x => x.id === t.dataset.id); if (!th) return; th.color = t.value; saveUI(); render(); return; }
      if (!t.dataset || t.dataset.c !== "font" || !t.files || !t.files[0]) return; const f = t.files[0];
      if (f.size > 2.5e6) { toast("Police trop lourde (2 Mo max)."); return; }
      f.arrayBuffer().then(buf => installFont(f.name.replace(/\.[^.]+$/, ""), buf).then(() => { idbSet("font", { name: FONT, buf }).catch(() => {}); fontLooks("Ma police"); edit(L => { L.typo = Object.assign({ preset: "Ma police" }, TPRE["Ma police"]); }); toast(`Police ${mB(FONT)} installée`); render(); })).catch(() => toast("✕ Ce fichier n'est pas une police lisible."));
    });
    let hT = null, hFired = false;
    on("pointerdown", ev => { const b = ev.target.closest("[data-hint]"); if (!b || b.dataset.long) return; hFired = false; hT = setTimeout(() => { hFired = true; toast(HINTS[b.dataset.hint], 4200); }, 550); });
    ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(n => on(n, () => clearTimeout(hT), true));
    on("click", ev => { if (hFired && ev.target.closest("[data-hint]")) { ev.stopImmediatePropagation(); ev.preventDefault(); hFired = false; } }, true);
    let ftT = null, ftFired = false;
    on("pointerdown", ev => { const b = ev.target.closest('.ft[data-a=ftag],.ft[data-a=pktag],.ft[data-a=pktheme]'); if (!b) return; ftFired = false; ftT = setTimeout(() => { ftFired = true; haptic(); act("edvoir", b); }, 550); });
    ["pointerup", "pointercancel", "pointerleave", "scroll"].forEach(n => on(n, () => clearTimeout(ftT), true));
    on("click", ev => { if (ftFired && ev.target.closest(".ft")) { ev.stopImmediatePropagation(); ev.preventDefault(); ftFired = false; } }, true);
    on("click", ev => { const el = ev.target.closest("[data-a]"); if (!el || !(root.contains(el) || FBAR && FBAR.contains(el) || PKH && PKH.contains(el) || BARH && BARH.contains(el) || DCOL && DCOL.contains(el) || SITEH.some(h => h.contains(el)) || WVH.some(h => h.contains(el)))) return; if (el.tagName === "A") return; ev.preventDefault(); if (!el.classList.contains("tile")) haptic(); act(el.dataset.a, el); });
    let qT;
    on("scroll", ev => { const b = ev.target; if (b && b.classList && b.classList.contains("dbody")) { const p = b.closest(".prof"); if (p) p.classList.toggle("sc", b.scrollTop > 200); } }, true);
    on("input", ev => { const T = ev.target, C = T.classList; if (!C) return; if (C.contains("edemo") && !ev.isComposing) { T.value = unEmo(T.value, T.dataset.v); T.dataset.v = T.value; }
      const b = T.closest(".tedit"), id = b && b.querySelector(".ednum") && b.querySelector(".ednum").dataset.id; if (id && (C.contains("themo") || C.contains("thname"))) THDR = { id, emo: b.querySelector(".themo").value, name: b.querySelector(".thname").value };
      if (id && (C.contains("temo") || C.contains("tname"))) TDR = { id, emo: b.querySelector(".temo").value, name: b.querySelector(".tname").value, col: b.querySelector('.edcol input').value }; });
    on("input", ev => { if (ev.target.dataset.c === "thq") { thSheet.q = ev.target.value; return; } if (ev.target.dataset.c === "tq") { tagSheet.q = ev.target.value; const pos = ev.target.selectionStart; render(); const q = root.querySelector(".tq"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; } if (ev.target.dataset.c === "q") { vmeta("q", ev.target.value); clearTimeout(qT); qT = setTimeout(() => { saveViews(); const pos = ev.target.selectionStart; render(); const q = root.querySelector(".q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); } });
    // pendant le défilement de la collection, les cadres animés sont en pause (fluidité, ex. vue Favoris en cadre doré)
    let dfT = 0;
    on("scroll", ev => { const b = ev.target; if (!b.classList || !b.classList.contains("body")) return; vFill(); if (!b.classList.contains("defil")) b.classList.add("defil"); clearTimeout(dfT); dfT = setTimeout(() => b.classList.remove("defil"), 160); }, { capture: true, passive: true });
    addEventListener("resize", vResize);
    // balayage gauche/droite dans la fiche
    let sx = null, sy = null;
    on("touchstart", ev => { sx = null; if (!ev.target.closest(".fiche") || ev.target.closest(".fstyle,.ftags,.qbar,.fmore,.fbar,.fscr,input,select,textarea")) return; sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }, { passive: true });
    on("touchend", ev => { if (sx == null) return; const dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) act("nav", { dataset: { d: dx < 0 ? 1 : -1 } }); }, { passive: true });
    // inclinaison de la carte au doigt
    on("pointermove", ev => { const c = ev.target.closest(".fcard .cd"); if (!c || ev.pointerType === "mouse" && !ev.buttons) return; const b = c.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width - .5, y = (ev.clientY - b.top) / b.height - .5; c.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 20}deg)`; });
    on("pointerleave", ev => { const c = root.querySelector(".fcard .cd"); if (c) c.style.transform = ""; }, true);
    render();
  }
  /* bouton « Collection » de la barre WikiMasters : toucher = la page du site, comme toujours ; appui long = Ma collection de WikiUI, gardée pour comparer et dépanner (0.51.1).
     Seuls nos propres écouteurs : on n'appuie jamais à la place du joueur. */
  (() => {
    let t = null, lp = false, sx = 0, sy = 0;
    const link = x => { const a = x && x.closest && x.closest("a[href]"); if (!a || (root && root.contains(a))) return null; try { return /^\/collection\/?$/.test(new URL(a.href, location.href).pathname) ? a : null; } catch (e) { return null; } };
    document.addEventListener("pointerdown", ev => { if (UI.off) return; const a = link(ev.target); if (!a) return; lp = false; sx = ev.clientX; sy = ev.clientY; clearTimeout(t); t = setTimeout(() => { lp = true; haptic(); designOpen = false; PROFX = false; act("open"); }, 550); }, true);
    ["pointerup", "pointercancel", "pointermove"].forEach(n => document.addEventListener(n, ev => { if (n === "pointermove" && (ev.clientX - sx) ** 2 + (ev.clientY - sy) ** 2 < 100) return; clearTimeout(t); }, true));
    document.addEventListener("click", ev => { if (!lp || !link(ev.target)) return; lp = false; ev.preventDefault(); ev.stopImmediatePropagation(); }, true);
    document.addEventListener("contextmenu", ev => { if (!UI.off && link(ev.target)) ev.preventDefault(); }, true);
    const st = document.createElement("style"); st.textContent = 'a[href="/collection"],a[href$="/collection"]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'; const put = () => (document.head || document.documentElement).appendChild(st); if (document.head) put(); else document.addEventListener("DOMContentLoaded", put);
  })();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  // chargement de la collection mémorisée (et reprise de l'ancien stockage)
  (async () => {
    try {
      const old = load("cards", null);
      idbGet("font").then(x => { if (x && x.buf) return installFont(x.name, x.buf).then(() => { if ([...Object.values(D.look), ...Object.values(DR), ...D.fins.map(f => f.look), ...Object.values(FDR)].some(L => L.typo && L.typo.preset === "Ma police")) fontLooks("Ma police"); }); }).catch(() => {});
      if (DEV) idbGet("netlog").then(x => { if (Array.isArray(x)) NETLOG = x.concat(NETLOG).slice(-NET_MAX); }).catch(() => {});
      const saved = await idbGet("cards");
      const base = saved || old || {};
      for (const [id, e] of Object.entries(base)) if (!DB[id] && e && e.card) DB[id] = slim(e);
      if (old) { localStorage.removeItem(K + "cards"); idbSet("cards", DB); }
    } catch (e) { console.warn("[WikiUI] IndexedDB indisponible", e); }
    dbReady = true; const mig = saleMigrate(); saleCap(); saveCards(); render(); rsvSoon();
    if (mig && UI.open && all().length) setTimeout(() => sync(false), 1500);
    if (UI.open && !all().length) sync(true);
  })();
  setInterval(sellWatch, 700); // fenêtre « Mettre aux enchères » du site : lecture seule
  // le site est une application d'une seule page : si son code retire notre bloc, on le remet
  setInterval(() => { if (document.body && !document.getElementById("wcx")) { root = null; mount(); } }, 2000);
})();
