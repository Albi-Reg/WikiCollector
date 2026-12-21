  /* ---------- journal réseau (développeur) : ce que le site échange avec son serveur, sans identifiants ---------- */
  let NETLOG = [], netT = 0;
  const NET_MAX = 80, NET_TXT = 200000;
  function netWanted(url, method) {
    if (!DEV || !UI.netlog) return false;
    if (/\/auth\/|login|logout|signin|signup|session|token|password/i.test(url)) return false; // jamais rien qui touche à la connexion
    if (/\/_next\/(static|image)|\.(png|jpe?g|webp|svg|css|js|woff2?)(\?|$)/i.test(url)) return false;
    return method !== "GET" || /\/api\/|\/rest\/v1\/|\/rpc\/|\/functions\/|_rsc=/.test(url);
  }
  function netRecord(url, input, init, p) {
    try {
      const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (!netWanted(url, method)) return;
      const H = new Headers((init && init.headers) || (input && input.headers) || {}), u = new URL(url, location.href);
      const rec = { t: new Date().toISOString(), method, path: u.pathname, query: u.search.replace(/(access_token|apikey|token|key)=[^&]*/gi, "$1=…"), page: location.pathname, action: H.get("next-action") || undefined };
      const body = init && init.body; if (typeof body === "string") rec.body = scrubTxt(body.slice(0, 20000));
      p.then(async r => { rec.status = r.status; rec.type = r.headers.get("content-type") || ""; const txt = (await r.clone().text()).slice(0, NET_TXT); try { rec.json = scrub(JSON.parse(txt)); } catch (e) { rec.text = scrubTxt(txt); } pushNet(rec); }).catch(e => { rec.error = String(e); pushNet(rec); });
    } catch (e) {}
  }
  const SECRET = /token|password|secret|apikey|api_key|authorization|cookie|email|phone/i;
  function scrub(o) { if (Array.isArray(o)) return o.map(scrub); if (o && typeof o === "object") { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = SECRET.test(k) ? "…" : scrub(v); return r; } return o; }
  const scrubTxt = t => String(t).replace(/("?(?:[a-z_]*token|password|secret|apikey|api_key|authorization|email|phone)"?\s*[:=]\s*)("[^"]*"|[^,&}\s]+)/gi, '$1"…"').replace(/eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, "…jwt…");
  function pushNet(rec) {
    NETLOG.push(rec); if (NETLOG.length > NET_MAX) NETLOG.splice(0, NETLOG.length - NET_MAX);
    clearTimeout(netT); netT = setTimeout(() => idbSet("netlog", NETLOG).catch(() => {}), 500);
    if (designOpen && dTab === "dev") { const c = root && root.querySelector(".netc"); if (c) c.textContent = NETLOG.length; }
  }
  function exportNet() {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: "WikiUI", v: APPV, at: new Date().toISOString(), entries: NETLOG }, null, 2)], { type: "application/json" })); a.download = "wcx-journal.json"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("wcx-journal.json exporté");
  }
  function netHTML() {
    const last = NETLOG.slice(-12).reverse();
    return `<div class="grp"><span>Journal réseau</span><div class="row">${["on", "off"].map(k => `<button class="chip${(!!UI.netlog) === (k === "on") ? " on" : ""}" data-a="netlog" data-v="${k}">${k === "on" ? "● Enregistrer" : "Arrêté"}</button>`).join("")}</div>
      <p class="sm">Enregistre les requêtes que le site envoie à son serveur (adresse, contenu envoyé, réponse), sans les identifiants de connexion. Active-le, ouvre un ou deux boosters sur WikiMasters, puis exporte et envoie le fichier à Claude. <b class="netc">${NETLOG.length}</b> requête(s) gardée(s) (${NET_MAX} max).</p>
      <div class="row"><button class="btn" data-a="netexport" ${NETLOG.length ? "" : "disabled"}>Exporter wcx-journal.json</button><button class="btn ghost" data-a="netclear" ${NETLOG.length ? "" : "disabled"}>Vider</button></div>
      ${last.length ? `<div class="netl">${last.map(x => `<div><b>${esc(x.method)}</b> ${esc(x.path)}<small>${x.status || "…"}</small></div>`).join("")}</div>` : ""}</div>`;
  }

