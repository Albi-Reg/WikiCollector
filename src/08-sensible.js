  /* ---------- « Contenu sensible » du site, suivi par nos cartes (0.53) ----------
     Le réglage est celui de WikiMasters (page Paramètres) : interrupteur et mots bloqués (titre, catégorie). Nos cartes sont dessinées par-dessus les siennes, donc elles l'appliquent elles-mêmes, partout.
     SENS = { on, w : mots, at } : relu sur la page Paramètres quand elle est ouverte (sensLire), sinon dans ce que le site garde sur l'appareil. Tant qu'il est inconnu, l'ancienne liste « Images floutées » de WikiUI (UI.blur, UI.blurw) continue de servir.
     Carte signalée sensible par le site (champ de l'API, sensRaw) : marque card.sens gardée dans la copie. Aucune demande n'est envoyée. */
  let SENS = load("sens", null), SENSW = null;
  const SENSX = /sensi|nsfw|explicit|adult|mature|blur/i, sensRaw = c => c.sens || Object.keys(c).some(k => k !== "sens" && SENSX.test(k) && (c[k] === true || typeof c[k] === "number" && c[k] >= .5)) ? 1 : undefined;
  function sensSet(on, w) { const n = { on: !!on, w: [...new Set(w.map(x => String(x).trim()).filter(x => x && x.length <= 60))].slice(0, 300) }; if (SENS && SENS.on === n.on && JSON.stringify(SENS.w) === JSON.stringify(n.w)) return; SENS = Object.assign(n, { at: Date.now() }); store("sens", SENS); SENSW = null; siteDirty(); }
  const sensMots = () => SENSW || (SENSW = ((SENS ? SENS.w : UI.blur ? UI.blurw : null) || []).map(norm).filter(Boolean));
  function sensOf(c) { if (SENS && !SENS.on && !SENS.w.length) return false; if (c.sens && !(SENS && !SENS.on)) return true; const W = sensMots(); if (!W.length) return false; const t = norm(c.wikipedia_title + " " + (c.category || "")); return W.some(x => t.includes(x)); }
  /* section « Contenu sensible » ouverte : interrupteur, puis mots (pastilles avec un bouton de retrait, ou champ à virgules) */
  function sensLire(s) {
    const i = s && s.querySelector('[role=switch],input[type=checkbox]'); if (!i) return; const on = i.getAttribute("aria-checked") === "true" || i.checked === true, W = [];
    for (const b of s.querySelectorAll("button")) { if (b === i || b.closest(".wcx-in")) continue; const l = (b.getAttribute("aria-label") || b.title || "").match(/^(?:Retirer|Supprimer|Enlever|Débloquer)\s+(?:le mot\s+)?[«"“']?\s*(.+?)\s*[»"”']?$/i), p = b.parentElement; if (l && !/^(ce|le) mot$/i.test(l[1])) W.push(l[1]); else if (b.querySelector("svg") && !b.textContent.trim() && p && p.textContent.trim() && !p.querySelector("input,textarea")) W.push(p.textContent); }
    for (const x of s.querySelectorAll("textarea")) W.push(...x.value.split(/[,;\n]/)); sensSet(on, W);
  }
  /* sinon : réglages du site gardés sur l'appareil (lecture seule) */
  function sensLocal() {
    if (SENS) return; try { let on = null, w = null; const lire = (k, v, d) => { if (d > 3 || v == null) return; if (typeof v === "boolean" && /sensi/i.test(k) || typeof v === "boolean" && /blur|flou|sensi/i.test(k.replace(/^.*\./, ""))) on = v; else if (Array.isArray(v)) { if (/word|\bmots?\b|terme?s?\b/i.test(k) && /sensi|blur|flou|bloc?k|bloqu|filt/i.test(k) && v.every(x => typeof x === "string")) w = v; } else if (typeof v === "object") for (const x in v) lire(k + "." + x, v[x], d + 1); };
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^wcx:/.test(k) || !/sensi|blur|flou|block|word|pref|setting/i.test(k)) continue; let v = localStorage.getItem(k); try { v = JSON.parse(v); } catch (_) {} if (v === "1" || v === 1) v = true; if (v === "0" || v === 0) v = false; lire(k, v, 0); }
      if (on || w && w.length) sensSet(on !== false, w || []); } catch (_) {}
  }
