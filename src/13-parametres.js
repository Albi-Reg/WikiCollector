  /* ---------- rubriques de WikiUI dans la page Paramètres de WikiMasters (0.51) ----------
     SETH : notre bloc, en tête de la page (Étiquettes, Thèmes par mots-clés, Interface, Affichage des cartes, synchro). Une rubrique se déplie sur place (UI.rset, repliées au départ).
     Mêmes rubriques que le Profil de WikiUI, mêmes actions : $R(sélecteur) cherche dans ce bloc quand il est affiché, sinon dans #wcx.
     Sections du site : reconnues à leur aria-labelledby ; seul leur ordre change (CSS). Rien n'est déplacé dans la page. */
  let SETH = null; const SETS = { "preferences-heading": "pref", "sensitive-heading": "sens", "account-heading": "compte", "help-heading": "aide", "billing-heading": "boutique" };
  const setOn = () => !!(SETH && SETH.isConnected && !UI.open), $R = s => (setOn() && SETH.querySelector(s)) || root.querySelector(s);
  const setSecs = m => [...m.querySelectorAll("section[aria-labelledby]")].filter(x => SETS[x.getAttribute("aria-labelledby")]);
  function setMarks(m, h1) {
    try { sensLire(m.querySelector('section[aria-labelledby="sensitive-heading"]')); } catch (_) {}
    const S = setSecs(m), C = S[0].parentNode, un = S.every(x => x.parentNode === C), M = new Map([[h1, "h1"]]);
    if (un) { M.set(C, "sets"); for (const x of S) M.set(x, SETS[x.getAttribute("aria-labelledby")]); let av = true; for (const x of C.children) { if (S.includes(x)) av = false; else if (!M.has(x) && x !== SETH) M.set(x, av ? "avant" : "apres"); } }
    for (const x of document.querySelectorAll("[data-wcs-t]")) if (!M.has(x)) x.removeAttribute("data-wcs-t"); for (const [x, v] of M) if (x.getAttribute("data-wcs-t") !== v) x.setAttribute("data-wcs-t", v);
    if (!SETH) SETH = siteHost("wcx-set"); if (SETH.isConnected && SETH.parentNode === C) return;
    if (un) C.appendChild(SETH); else C.insertBefore(SETH, S[0]); if (!SETH.firstElementChild) setRender(); // retiré par le site : remis tel quel, avec la saisie en cours
  }
  function setOff() { if (!SETH || !SETH.isConnected) return; SETH.remove(); SETH.innerHTML = ""; TEDIT = THEDIT = null; edSync(); }
  function setRender() {
    if (!setOn() || !dbReady) return; edSync(); SETH.className = "wcx-in wcx-set" + (lefty() ? " lefty" : "");
    const t = document.createElement("div"); t.innerHTML = `<div class="design prof rg"><div class="dbody"><h2 class="seth">Réglages de WikiUI</h2>${rubsHTML()}${psyncHTML()}</div></div>`;
    const o = SETH.firstElementChild; if (o) designPut(o, t.firstElementChild); else SETH.appendChild(t.firstElementChild);
  }
