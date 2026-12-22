  /* ---------- rendu ---------- */
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = n => n == null ? "—" : Number(n).toLocaleString("fr-FR");
  const ago = t => { if (!t) return ""; const d = (Date.now() - t) / 864e5; return d < 1 ? "aujourd'hui" : d < 2 ? "hier" : `il y a ${Math.floor(d)} j`; };
  const THEMES = [
    ["sport", "⚽", "#3FA36B", /football|joueu|cycliste|athl|sport|club|championnat|coupe du|ballon|tennis|rugby|handball|basket|boxe|karat|judo|aïkido|olymp|équipe d/],
    ["cine", "🎬", "#C2547A", /film|série|feuilleton|réalisat|acteur|actrice|cinéma|télévis|animat(eur|rice) de|émission|documentaire|dessin animé|anime|manga/],
    ["musique", "🎵", "#9B5DE5", /groupe de|chanteu|musici|album|chanson|compositeu|rock|rap|jazz|opéra|orchestre|disque|single|rappeu|dj /],
    ["lieu", "📍", "#2E86AB", /commune|ville|village|départe|région|pays|province|île|rivière|fleuve|montagne|lac|quartier|capitale|arrondissement|canton|château|église|cathédrale|monument|gare|aéroport|rue |place |pont |parc |musée|stade/],
    ["nature", "🌿", "#5B8C2A", /espèce|genre d|plante|animal|oiseau|insecte|araign|poisson|mammif|reptile|arbre|champignon|fleur|bactérie|virus|famille d/],
    ["science", "🔬", "#3A7CA5", /mathémat|physi|chimi|astronom|molécul|composé|théorème|maladie|médic|biolog|astéroïde|galaxie|étoile|planète|comète|gène|protéine|hormone|cancer|syndrome|unité de/],
    ["arts", "🎨", "#D17A22", /peintre|sculpt|écrivain|roman|poète|poème|livre|littér|manuscrit|typograph|graphiste|architect|tableau|illustrat|dessinat|bande dessinée|imprim|gravure|photograph|œuvre/],
    ["histoire", "🏛", "#8C6A4F", /guerre|bataille|homme d'état|femme d'état|politique|parti |révolution|émeutes|empire|roi |reine|président|ministre|traité|dynastie|siècle|militaire|général|massacre|attentat|loi |police/],
    ["religion", "🕯", "#6D5BB5", /relig|dieu|divinité|philosoph|ésotér|théolog|mystique|bible|biblique|saint |sainte|prophète|culte|spiritu|mythologi|talmud|coran|bouddh|hindou/],
    ["tech", "💻", "#4A6FA5", /logiciel|site |site internet|informati|ordinateur|internet|jeu vidéo|langage de|application|réseau|processeur|smartphone|technolog|robot|algorithme|système d'exploitation/],
    ["orga", "🏢", "#7A7A7A", /entreprise|société|marque|organisation|association|syndicat|fondation|institution|agence|banque|compagnie|école|université|journal|magazine|chaîne de/],
    ["cuisine", "🍽", "#C0392B", /plat |cuisine|fromage|vin |boisson|fruit|légume|recette|pâtisserie|bière|alcool|épice|sauce|cépage/],
    ["personne", "👤", "#A08F6E", /journaliste|humoriste|homme|femme|personnalité|militant|avocat|médecin|chercheu|professeu|ingénieu|explorateu|aventuri|influenceu|youtubeu|mannequin|entrepreneu|écrivaine|né |née /]
  ];
  /* type de carte déduit de la catégorie (illustrations, regroupement « Type ») */
  const TYPES = [
    ["Vivant", "#3E8E5B", /espece|sous-espece|genre d|famille d|animal|plante|oiseau|insecte|araign|poisson|mammif|reptile|amphibi|arbre|champignon|fleur|bacterie|virus|race d|cultivar|papillon|coleopt|serpent|lezard|requin|baleine|chien|chat |cheval|bovin|algue|mousse|fougere/, '<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z"/><path d="M5 19l8-8"/>'],
    ["Lieu", "#2F6FA8", /commune|ville|village|municipalit|localit|departement|region|province|pays|etat d|ile|archipel|riviere|fleuve|lac |lac$|montagne|mont |sommet|col |volcan|voie|rue |avenue|boulevard|place |quartier|arrondissement|canton|gare|station|aeroport|port |chateau|eglise|cathedrale|basilique|abbaye|monastere|temple|mosquee|synagogue|monument|musee|stade|pont |parc |foret|desert|mer |ocean|baie|cap |peninsule|vallee|comte|district|capitale|batiment|immeuble|tour |site archeolog|plage|cascade|grotte|glacier|barrage|canal/, '<path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'],
    ["Personne", "#B0703A", /acteur|actrice|comedien|footballeu|joueu|chanteu|ecrivain|ecrivaine|peintre|homme politique|femme politique|homme d'etat|femme d'etat|journaliste|musicien|realisat|sportif|sportive|cycliste|athlete|compositeu|poete|poetesse|philosophe|scientifique|militaire|roi |reine|president|ministre|pretre|saint |sainte|personnalite|humoriste|avocat|medecin|ingenieu|architecte|sculpteu|illustrat|dessinat|photographe|entrepreneu|mannequin|youtubeu|rappeu|pilote|boxeu|nageu|skieu|tennis|handballeu|basketteu|rugbyman|entraineu|eveque|pape|empereur|imperatrice|prince|princesse|duc |duchesse|comte |comtesse|explorat|astronaute|mathematicien|physicien|chimiste|biologiste|historien|economiste|sociologue|linguiste|traduct|editeu|producteu|scenariste|animateu|danseu|styliste|criminel|resistant|militant|syndicaliste|religieu|moine|chef d'orchestre|guitariste|pianiste|batteu|violoniste|metteu|dramaturge|romancier|romanciere|essayiste|aviateu|navigateu|alpiniste|judoka|escrimeu|gymnaste|patineu|biathl|lutteu|haltero|arbitre|chef cuisinier|cuisinier|depute|senateu|maire|diplomate|general |amiral|marechal|officier|soldat|espion|aventuri|inventeu|theologien|chercheu|professeu|psychologue|psychiatre|astronome|geographe|archeologue|naturaliste|botaniste|zoologiste|anthropologue/, '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'],
    ["Objet", "#7A5BB0", /billet|piece de monnaie|monnaie|timbre|navire|bateau|sous-marin|avion|aeronef|voiture|automobile|modele d'automobile|locomotive|train|tramway|arme|fusil|pistolet|canon|char |instrument|outil|film|serie televisee|serie d'animation|album|chanson|single|roman|livre|bande dessinee|manga|jeu video|jeu de societe|tableau|sculpture|oeuvre|logiciel|ordinateur|telephone|appareil|vetement|bijou|meuble|vehicule|moto|fusee|satellite|sonde|medicament|molecule|composé|compose chimique|mineral|roche|pierre|aliment|plat |boisson|vin |fromage|biere/, '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5L12 12l8-4.5M12 12v9"/>'],
    ["Concept", "#B58A1E", /./, '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2v.2h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>']
  ];
  const typeOf = c => { const t = normT(c.category || "") + " " + normT(c.wikipedia_title || ""); return TYPES.find(T => T[2].test(normT(c.category || ""))) || TYPES.find(T => T[2].test(t)) || TYPES[4]; };
  const normT = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  /* catégorie simplifiée : sans nationalité ni précision (« footballeur portugais » → « footballeur ») */
  const DEMO = new Set("francais francaise americain americaine britannique anglais anglaise allemand allemande italien italienne espagnol espagnole portugais portugaise japonais japonaise chinois chinoise russe canadien canadienne belge suisse bresilien bresilienne argentin argentine mexicain mexicaine neerlandais neerlandaise suedois suedoise norvegien norvegienne danois danoise finlandais finlandaise polonais polonaise tcheque autrichien autrichienne hongrois hongroise grec grecque turc turque irlandais irlandaise ecossais ecossaise gallois galloise australien australienne indien indienne coreen coreenne sud-coreen sud-coreenne iranien iranienne egyptien egyptienne marocain marocaine algerien algerienne tunisien tunisienne senegalais senegalaise ivoirien ivoirienne camerounais camerounaise nigerian nigeriane sud-africain sud-africaine israelien israelienne libanais libanaise ukrainien ukrainienne roumain roumaine bulgare serbe croate slovene slovaque colombien colombienne chilien chilienne peruvien peruvienne venezuelien venezuelienne uruguayen uruguayenne paraguayen paraguayenne cubain cubaine quebecois quebecoise neo-zelandais neo-zelandaise vietnamien vietnamienne thailandais thailandaise philippin philippine indonesien indonesienne pakistanais pakistanaise bosnien bosnienne albanais albanaise islandais islandaise estonien estonienne letton lettone lituanien lituanienne georgien georgienne armenien armenienne azerbaidjanais kazakh ouzbek saoudien saoudienne syrien syrienne irakien irakienne jordanien jordanienne ghaneen ghaneenne congolais congolaise malien malienne haitien haitienne jamaicain jamaicaine bolivien bolivienne equatorien equatorienne luxembourgeois luxembourgeoise monegasque chypriote maltais maltaise montenegrin macedonien bielorusse moldave sovietique romain romaine antique medieval medievale".split(" "));
  const PLACEHEAD = /^(commune|ville|village|municipalite|localite|departement|region|province|riviere|fleuve|lac|montagne|ile|quartier|arrondissement|canton|gare|station|eglise|chateau|voie|rue|place|district|comte|page d'homonymie)\b/;
  function simpCat(cat) {
    let t = String(cat || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
    t = t.split(/,| et | ou | en | dans | à | au | aux /)[0].trim();               // « actrice, chanteuse et écrivaine » → « actrice »
    t = t.replace(/\b(né|née|mort|morte)\b.*$/, "").replace(/\b\d{3,4}\b.*$/, "").trim();
    if (!t) return "∅";
    const m = normT(t).match(PLACEHEAD); if (m) return t.split(" ").slice(0, m[1].split(" ").length).join(" ");
    const w = t.split(" "), dem = x => DEMO.has(normT(x)) || (x.includes("-") && DEMO.has(normT(x.split("-").pop())));
    while (w.length > 1 && (dem(w[w.length - 1]) || /^(de|du|des|d'|la|le|les)$/.test(w[w.length - 1]))) w.pop();
    return w.join(" ");
  }

  /* thèmes personnalisés : mots-clés cherchés dans le titre et la catégorie (sans accents ni majuscules) */
  let THK = null;
  /* mots-clés des thèmes : mots entiers (pluriel en s / x accepté) ; « * » final = début de mot (act* → acteur, actrice) */
  const KWRE = new Map();
  function kwRe(w) {
    const k = normT(w).trim(); if (!k || k === "*") return null; if (KWRE.has(k)) return KWRE.get(k);
    const star = k.endsWith("*"), b = (star ? k.slice(0, -1) : k).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const re = b ? new RegExp("(^|[^\\p{L}\\p{N}])" + b + (star ? "" : "(?:s|x)?(?=$|[^\\p{L}\\p{N}])"), "u") : null;
    KWRE.set(k, re); return re;
  }
  const kwHit = (x, w) => { const r = kwRe(w); return !!r && r.test(x); };
  const cardText = c => normT(c.wikipedia_title) + " " + normT(c.category || "");
  function themesOf(c) {
    const TH = UI.themes || []; if (!TH.length) return [];
    if (!THK) THK = TH.map(t => [t, (t.kw || []).map(kwRe).filter(Boolean)]);
    const x = cardText(c);
    return THK.filter(([, k]) => k.some(r => r.test(x))).map(([t]) => t);
  }
  /* catégories en familles d'un mot, noms neutres (le domaine, jamais la personne) */
  const FAMS = [
    ["Homonymie", /homonymie/],
    ["Sport", /footballeu|joueu(r|se) de|tennis|rugby|basket|handball|volley|cycliste|cyclisme|athlet|nageu|natation|boxe|culturis|pecheu|plongeu|skieu|ski |patin|judo|karate|art martial|arts martiaux|escrim|gymnas|alpinis|sportif|sportive|entraineu|arbitre|club de (football|rugby|basket|hockey|sport)|equipe (de|nationale)|championnat|coupe d|competition sportive|tournoi|jeux olympiques|olympi|saison de|match|stade|course (cycliste|automobile|a pied)|pilote (automobile|de course|moto)|golf|hockey|baseball|surf|catch|lutte|halterophil|triathl|biathl/],
    ["Militaire", /militaire|operation|bataille|guerre|armee|soldat|general |amiral|marechal|officier|regiment|division (blindee|d'infanterie)|arme a feu|fusil|pistolet|char d|navire de guerre|cuirasse|sous-marin d/],
    ["Bande dessinée", /bande dessinee|manga|comics|webcomic/],
    ["Chimie", /chimi|element chimique|molecule|compose|mineral|acide|alliage/],
    ["Cuisine", /^plat|plat |cuisine|recette|fromage|vin |boisson|biere|patisserie|dessert|sauce|epice|aliment|fruit|legume|cepage|cocktail|spiritueux/],
    ["Cinéma", /film|serie televisee|serie d'animation|telefilm|court metrage|long metrage|documentaire|emission de television|personnage de/],
    ["Musique", /album|chanson|single|groupe de (musique|rock|rap|jazz|pop|metal)|orchestre|opera|genre musical|instrument de musique|festival de musique/],
    ["Jeux", /jeu video|jeu de societe|jeu de cartes|jeu de role/],
    ["Langues", /langue|dialecte|alphabet|ecriture|mot |expression|locution|grammaire|lettre de/],
    ["Littérature", /ecrivain|romanci|poete|poetesse|essayiste|dramaturge|roman$|roman |poeme|recueil|livre|nouvelle |conte |litterat|auteur|autrice|bibliotheque/],
    ["Art", /musicien|chanteu|acteur|actrice|comedien|peintre|sculpt|photograph|danse|artiste|illustrat|dessinat|graphiste|designer|realisat|cineaste|tableau|peinture|pigment|sculpture|oeuvre|mouvement artistique|architect|humoriste|mannequin|compositeu|rappeu|guitariste|pianiste|chef d'orchestre|theatre|cirque/],
    ["Médias", /journalist|journal|magazine|presse|radio|chaine de television|youtubeu|influenceu|animateu|presentat|podcast/],
    ["Politique", /politique|homme d'etat|femme d'etat|depute|senat|ministre|president|maire|parti |diplomat|militant|syndical|election|gouvernement|regime|devise officielle|loi |traite |constitution|referendum|manifestation/],
    ["Religion", /relig|saint |sainte |pretre|eveque|pape|moine|nonne|dieu|deesse|divinite|mytholog|culte|theolog|bible|coran|spiritu|esoter|occult|secte/],
    ["Philosophie", /philosoph/],
    ["Histoire", /historien|histoire|empire|royaume|dynastie|revolution|emeutes|siecle|epoque|civilisation|archeolog|antiquite|medieval|monarque|roi |reine |empereur|imperatrice|pharaon|noble|seigneur/],
    ["Médecine", /maladie|medic|syndrome|sante|medecin|anatomi|os |muscle|organe|psychiatr|psycholog|therapie|virus|bacterie|epidemie|pandemie/],
    ["Astronomie", /astero|galaxie|etoile|planete|comete|constellation|satellite naturel|nebuleuse|cratere|astronom|exoplanete|lune/],
    ["Animaux", /espece|sous-espece|animal|oiseau|insecte|araign|poisson|mammif|reptile|amphibi|papillon|coleopt|race d|chien|chat |cheval|serpent|requin/],
    ["Plantes", /plante|arbre|fleur|champignon|algue|cultivar|vegetal|botani/],
    ["Transports", /gare|ligne (de|ferroviaire)|station|aeroport|autoroute|route |tramway|metro|chemin de fer|train|locomotive|automobile|voiture|avion|aeronef|aeronaut|aviation|portance|bateau|navire|paquebot|vehicule|transport|moto/],
    ["Monuments", /eglise|cathedrale|basilique|chapelle|abbaye|chateau|monument|musee|tour |pont |batiment|edifice|palais|temple|mosquee|synagogue|phare|fort |statue|forteresse|gratte-ciel/],
    ["Communes", /commune|village|municipalit|localit|hameau/],
    ["Villes", /ville|capitale|metropole|quartier|arrondissement|rue |avenue|boulevard|place |voie |banlieue/],
    ["Géographie", /peninsule|ile|archipel|riviere|fleuve|lac |lac$|montagne|mont |massif|sommet|volcan|col |vallee|foret|desert|mer |ocean|baie|cap |plage|cascade|grotte|glacier|region|province|departement|pays|etat |territoire|canton|district|comte|continent|frontiere/],
    ["Organisations", /entreprise|societe|marque|organisation|association|fondation|institution|agence|banque|compagnie|universite|ecole|lycee|club|federation|ong|syndicat|groupe industriel|firme/],
    ["Technologie", /logiciel|informati|ordinateur|internet|site web|application|langage de programmation|protocole|technolog|robot|telephone|jeu de caracteres|format de fichier/],
    ["Économie", /affaires|entrepreneu|economi|monnaie|billet|piece de|bourse|commerce|finance|impot|industrie/],
    ["Sciences", /mathemat|physi|theoreme|scientifique|chercheu|ingenieu|inventeu|science|unite de mesure|phenomene|geolog|biolog|ecolog|statistique/],
    ["Société", /police|justice|crime|criminel|droit |tribunal|prison|fete|tradition|coutume|mode |vetement|sport$|loisir|jouet|association/]
  ];
  function famOf(c) {
    const t = normT(c.category || ""); if (!t) return "∅";
    for (const [n, re] of FAMS) if (re.test(t)) return n;
    if (typeOf(c)[0] === "Personne" || /^(homme|femme|personnalite|personne)\b/.test(t)) return "Personnalités";
    const w = simpCat(c.category || "").replace(/^(l'|d')/, "").split(" ").find(x => x && !/^(le|la|les|un|une|des|du|de|l'|d'|en|et|a|au|aux|sur|pour|par)$/.test(normT(x))) || ""; return w ? w.charAt(0).toUpperCase() + w.slice(1) : "∅";
  }
  const themeOf = c => { const t = ((c.category || "") + " " + (c.wikipedia_title || "")).toLowerCase(); for (const th of THEMES) if (th[3].test(t)) return th; return null; };
  const prox = u => "/_next/image?url=" + encodeURIComponent(u) + "&w=384&q=75";
  const SWORD = '<g transform="rotate(45 12 12)"><path d="M12 1.2 13.9 4V15.6H10.1V4Z"/><path d="M7.4 15.6h9.2M12 15.6v4.4"/><circle cx="12" cy="21.4" r="1.3"/></g>';
  const IC_ATK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + SWORD + '</svg>';
  const IC_DEF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 19.5 5.5V11c0 5-3.3 8.6-7.5 10.2C7.8 19.6 4.5 16 4.5 11V5.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  /* images floutées par mots-clés (titre + catégorie, sans accents ni majuscules) */
  let BLURW = null; const REVEAL = new Set();
  const norm = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function blurOf(c) { if (!UI.blur) return false; if (!BLURW) BLURW = (UI.blurw || []).map(norm).filter(Boolean); if (!BLURW.length) return false; const t = norm(c.wikipedia_title + " " + (c.category || "")); return BLURW.some(w => t.includes(w)); }
  /* police personnalisée (fichier choisi par le joueur, gardé sur l'appareil) */
  let FONT = null;
  function fontPreset() { if (FONT) TPRE["Ma police"] = { title: "WcxPerso", body: UI.fontAll ? "WcxPerso" : "Inter", num: "Menlo", upper: false, weight: 700, track: 0 }; }
  async function installFont(name, buf) {
    const ff = new FontFace("WcxPerso", buf); await ff.load(); for (const f of [...document.fonts]) if (f.family === "WcxPerso" || f.family === '"WcxPerso"') document.fonts.delete(f); document.fonts.add(ff);
    FONT = name; fontPreset();
  }
  /* doublons : exemplaires en trop d'une même carte (on garde le meilleur) + exemplaires ×2 et plus */
  const dkey = e => e.card.id + "|" + rarOf(e); // doublon = même carte ET même rareté
  function dupInfo() {
    const by = new Map(); for (const e of all()) { if (isLocked(e.id)) continue; const k = dkey(e); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    const extra = new Set(), multi = new Set(), keep = new Set(), members = new Set(), rank = e => [e.starred ? 1 : 0, RAR.indexOf(rarOf(e)), e.is_shiny ? 1 : 0, -(Date.parse(e.obtained_at) || 0)];
    for (const g of by.values()) { if (g.length > 1) { g.sort((a, b) => { const A = rank(a), B = rank(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return B[i] - A[i]; return 0; }); g.slice(1).forEach(e => extra.add(e.id)); keep.add(g[0].id); g.forEach(e => members.add(e.id)); } }
    for (const e of all()) if ((e.count || 1) > 1) multi.add(e.id);
    return { extra, multi, keep, members };
  }
  /* badges de statistiques : 6 paliers calqués sur les raretés */
  const tierOf = (k, x) => { if (x == null) return null; const T = D.badges[k]; let i = 0; while (i < T.length && x >= T[i]) i++; return RAR[i]; };
  const BADGE_N = { q: "Qualité", v: "Popularité" };
  const bmode = (z, k, on) => ["off", "icon", "full"].includes(z[k]) ? z[k] : on ? "full" : "off"; // qualité / popularité : masqué, icône seule, icône + lettre
  function badgeHTML(k, x, m, bk) { const t = tierOf(k, x); if (!t) return ""; return `<span class="bdg bt-${t}${m === "icon" ? " io" : ""}${bk ? " bk" : ""}" title="${BADGE_N[k]} ${RN[t]} (${k === "q" ? x : nf(x) + " vues/mois"})">${k === "q" ? IC.q : IC.v}<b>${t}</b></span>`; }
  const ico = (d, w) => `<svg viewBox="0 0 24 24" width="${w || 16}" height="${w || 16}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IC = {
    sliders: ico('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    cardi: ico('<rect x="5" y="3" width="14" height="18" rx="2.5"/><rect x="8" y="6" width="8" height="6" rx="1"/><path d="M8 15h8M8 18h5"/>'),
    atop: ico('<path d="M6 4h12M12 20V8M7 13l5-5 5 5"/>'), aup: ico('<path d="M12 20V5M6 11l6-6 6 6"/>'), adn: ico('<path d="M12 4v15M6 13l6 6 6-6"/>'), abot: ico('<path d="M6 20h12M12 4v12M7 11l5 5 5-5"/>'),
    tree: ico('<rect x="9" y="3" width="6" height="4.5" rx="1"/><rect x="3" y="16.5" width="6" height="4.5" rx="1"/><rect x="15" y="16.5" width="6" height="4.5" rx="1"/><path d="M12 7.5V12M6 16.5V12h12v4.5"/>'),
    booster: ico('<path d="M6 3.5h12l-1 3H7z"/><path d="M7 6.5h10v14H7z"/><path d="M6 20.5h12"/><path d="M12 10l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>'),
    book: ico('<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H18v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H18v-3"/><path d="M8 7.5h6M8 11h6"/>'),
    img: ico('<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 8.5"/>'),
    wrench: ico('<path d="M14.7 6.3a4 4 0 0 0 5 5L21 12.6a6 6 0 0 1-7.6 1.6L6 21.6 2.4 18 9.8 10.6A6 6 0 0 1 11.4 3l1.3 1.3a4 4 0 0 0 2 2z"/>'),
    pages: ico('<rect x="7" y="3" width="13" height="16" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h10"/>'),
    smile: ico('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8"/><path d="M9 9.5h.01M15 9.5h.01"/>'),
    q: ico('<path d="M12 2.5l2.4 1.8 3-.2.9 2.9 2.4 1.8-1 2.8 1 2.8-2.4 1.8-.9 2.9-3-.2L12 21.5l-2.4-1.8-3 .2-.9-2.9-2.4-1.8 1-2.8-1-2.8 2.4-1.8.9-2.9 3 .2z"/><path d="M8.5 12l2.4 2.4 4.6-4.8"/>'),
    v: ico('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    none: ico('<rect x="4" y="5" width="16" height="14" rx="2"/>'),
    rarity: ico('<path d="M12 3l8 9-8 9-8-9z"/>'),
    tag: ico('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
    category: ico('<path d="M3 6.5h6l2 2h10V19H3z"/>'),
    recent: ico('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    atk: ico(SWORD),
    def: ico('<path d="M12 2.8l7.5 2.7V11c0 5-3.3 8.6-7.5 10.2C7.8 19.6 4.5 16 4.5 11V5.5z"/>'),
    price: ico('<circle cx="12" cy="12" r="8.5"/><path d="M7.5 9l1.6 6 2.9-5 2.9 5 1.6-6"/>'),
    name: ico('<path d="M4 19l4.5-13L13 19M5.8 14.5h5.4M18 5v14m-3-3l3 3 3-3"/>'),
    group: ico('<path d="M6 9l6 6 6-6"/>', 14),
    sort: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><rect x="3" y="15" width="4.5" height="6" rx="1"/><rect x="9.75" y="10" width="4.5" height="11" rx="1"/><rect x="16.5" y="4" width="4.5" height="17" rx="1"/></svg>',
    edit: ico('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M14 6l4 4"/>', 18),
    trash: ico('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>', 18),
    tagx: ico('<path d="M3 12V4h8l10 10-8 8z"/><path d="M6 7l3 3M9 7l-3 3"/>'),
    star: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/></svg>',
    staro: ico('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>'),
    recy: ico('<path d="M7.5 9.5L10 5.2a2.3 2.3 0 0 1 4 0l1.2 2"/><path d="M16.8 5.6l-1.6 1.6-2.2-.6"/><path d="M18.3 12.5l2.1 3.7a2.3 2.3 0 0 1-2 3.4h-2.6"/><path d="M17.3 21.2l-1.5-1.6.6-2.2"/><path d="M9 19.6H5.6a2.3 2.3 0 0 1-2-3.4l1.4-2.4"/><path d="M3.5 13.4l2.2-.3 1.1 2"/>'),
    unsel: ico('<circle cx="12" cy="12" r="8.5"/>'),
    qx: ico('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>'),
    globe: ico('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>', 22),
    disk: ico('<path d="M4 4h12.5L20 7.5V20H4z"/><path d="M8 4v5h7V4M7.5 20v-6h9v6"/>', 16),
    dens: n => `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor">${Array.from({ length: n }, (_, i) => { const g = 1.6, w = (20 - g * (n - 1)) / n; return `<rect x="${(2 + i * (w + g)).toFixed(2)}" y="${n > 2 ? 4 : 3}" width="${w.toFixed(2)}" height="${n > 2 ? 7 : 18}" rx="1.3"/>${n > 2 ? `<rect x="${(2 + i * (w + g)).toFixed(2)}" y="13" width="${w.toFixed(2)}" height="7" rx="1.3"/>` : ""}`; }).join("")}</svg>`
  };
  const EMO = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*/u;
  function tagLine(tags, mini) {
    if (!tags.length) return "";
    const st = (mini ? D.mini : D.big).tstyle || "line";
    if (st === "dots") return `<div class="tg td">${tags.map(t => `<i class="dt" style="--c:${esc(t.color)}" title="${esc(t.name)}"></i>`).join("")}</div>`;
    if (st === "icons") return `<div class="tg ti">${tags.map(t => { const ic = tagFace(t.name)[0]; return ic === "#" ? `<i class="dt" style="--c:${esc(t.color)}" title="${esc(t.name)}"></i>` : `<i class="ei" style="--c:${esc(t.color)}" title="${esc(t.name)}">${esc(ic)}</i>`; }).join("")}</div>`;
    if (st === "all") return `<div class="tg ta2">${tags.map(t => `<i style="--c:${esc(t.color)}">${esc(t.name)}</i>`).join("")}</div>`;
    const budget = mini ? 14 : 34; let used = 0, out = [];
    for (let k = 0; k < tags.length; k++) { const t = tags[k], n = t.name.length + 3; if (out.length && used + n > budget) { out.push(`<i class="more">+${tags.length - k}</i>`); break; } used += n; out.push(`<i style="--c:${esc(t.color)}">${esc(t.name)}</i>`); }
    return `<div class="tg">${out.join("")}</div>`;
  }
  /* place disponible sur la carte (unités em de la carte, 15 × 21) : titre ≤ 2 lignes, résumé seulement s'il tient */
  const selTxt = () => `<b>${nf(SEL.size)}</b><small>sélection</small>`;
  function cardLayout(e, z, mini, fm) {
    const W = 15 - 2 * (mini ? D.mini.frame : D.frame) - (mini ? 1.1 : 1.2), Hh = 21 - 2 * (mini ? D.mini.frame : D.frame) - (mini ? 1.1 : 1.2), gap = mini ? .3 : .35;
    const t = e.card.wikipedia_title || "", ns0 = z.nsz;
    let ns = 1; const cpl = f => W / (0.56 * ns0 * f); // caractères par ligne
    while (ns > 0.62 && Math.ceil(t.length / cpl(ns)) > 2) ns -= 0.04;
    const lines = Math.min(2, Math.ceil(t.length / cpl(ns)) || 1), titleH = lines * 1.1 * ns0 * ns;
    const statH = z.stat * 1.85, topH = z.topf === "float" || fm === "half" || fm === "full" ? 0 : (mini ? .9 : .62) * 1.7;
    const tagsH = z.tags && (e.tags || []).length ? z.tag * (z.tstyle === "all" ? 3.4 : 1.7) : 0;
    const R = { "auto": 2 / 3, "32": 2 / 3, "43": 3 / 4, "11": 1, "23": 1.5, "ta": D.ratio === "1/1" ? 1 : D.ratio === "3/2" ? 2 / 3 : D.ratio === "16/9" ? 9 / 16 : 3 / 4 }, k = fm === "full" ? 0 : W * (R[fm.replace("/", "")] ?? .75);
    const dl = z.desc || 0; // l'image prend la place qui reste : le résumé garde le nombre de lignes choisi
    return { ns: Math.round(ns * 100) / 100, dl };
  }
  function card(e, mini) {
    const c = e.card, r = rarOf(e), p = priceOf(e);
    const cs = CS[c.id], fin = (cs && cs.fin) || finOf(r), bon = mini ? D.badges.mini : D.badges.big;
    const bl = blurOf(c) && !REVEAL.has(c.id), z = mini ? D.mini : D.big, hi = hasImg(e);
    let fm = (cs && cs.img) || z.img || "auto"; if (!["auto", "half", "full"].includes(fm)) fm = "auto"; const fit = (cs && cs.fit) || z.fit || "cover", anc = (cs && cs.anc) || z.anc || "center";
    const ic = hi ? ` i-${fm} fit-${fit} an-${anc}${fm === "full" ? " sc-" + (z.scrim || "1") : ""}` : " i-auto";
    const LY = cardLayout(e, z, mini, hi ? fm : "ta"), bq = bmode(z, "bq", bon), bv = bmode(z, "bv", bon), vr = !!p && z.price !== false, fv = e.starred ? z.favs || "star" : "", sts = z.sts || "all";
    return `<div class="cd r-${r} f-${fin}${mini ? " mini" : ""}${cs && cs.fin ? " cust" : ""}${bl ? " bl" : ""}${fv === "frame" ? " fvf" : ""}${ic}"><div class="pp">
      ${hasImg(e) ? `<div class="im${cs && cs.zoom < 1 ? " zo" : ""}"${bl && !mini ? ` data-a="reveal" data-id="${c.id}"` : ""}${fit === "contain" || (cs && cs.zoom) ? ` style="${fit === "contain" || cs.zoom < 1 ? `--bg:url('${esc(prox(c.image_url))}');` : ""}${cs && cs.zoom ? `--zm:${cs.zoom};--zo:${anc === "top" ? "0%" : anc === "bottom" ? "100%" : "50%"}` : ""}"` : ""}>${bl && !mini ? '<em class="blt">Image masquée · touche pour voir</em>' : ""}<img loading="lazy" decoding="async" alt="" src="${esc(prox(c.image_url))}" data-raw="${esc(c.image_url)}"></div>` : (T => `<div class="im ta" style="--tc:${T[1]}" title="${T[0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${T[3]}</svg></div>`)(typeOf(c))}
      ${hi && fm === "full" && String(z.scrim || "1") !== "0" ? `<i class="scr s${z.scrim || "1"}"></i>` : ""}<div class="nm"${LY.ns !== 1 ? ` style="font-size:${(z.nsz * LY.ns).toFixed(3)}em"` : ""}>${esc(c.wikipedia_title)}</div>
      ${LY.dl ? `<div class="ca" style="-webkit-line-clamp:${LY.dl}">${esc(c.category || "")}</div>` : ""}
      ${tagLine(e.tags || [], mini)}
      ${sts === "off" ? "" : `<div class="sb${sts === "num" ? " num" : ""}${fv === "dia" ? " dia" : ""}"><b title="Attaque"><span${c.atk >= 10000 ? ' class="w5"' : ""}>${nf(c.atk)}</span>${sts === "num" ? "" : `<u>${IC_ATK}</u>`}</b><b title="Défense">${sts === "num" ? "" : `<u>${IC_DEF}</u>`}<span${c.def >= 10000 ? ' class="w5"' : ""}>${nf(c.def)}</span></b>${fv === "dia" ? '<i class="fvd" title="Favori"></i>' : ""}</div>`}
    </div><div class="sh"></div>${fv === "dia" && sts === "off" ? '<i class="fvd lo" title="Favori"></i>' : ""}
      <div class="tw"><div class="top"><span class="rb bdg bt-${r}${z.rbk ? " bk" : ""}">${r}</span>${bq !== "off" ? badgeHTML("q", c.q_score, bq, z.qbk) : ""}${bv !== "off" && !vr ? badgeHTML("v", c.pageviews, bv, z.vbk) : ""}${p ? `<span class="pr">${nf(p.avg)} W</span>` : ""}<span class="trt">${e.count > 1 ? `<span class="nb">×${e.count}</span>` : ""}${bv !== "off" && vr ? badgeHTML("v", c.pageviews, bv, z.vbk) : ""}${fv === "star" ? '<span class="st" title="Favori">★</span>' : ""}</span></div></div></div>`;
  }
  const $ = s => root.querySelector(s);
  let root, sheet = null, ficheId = null, toastT, tagSheet = null, SEL = null, busy = false, actSheet = null, designOpen = false, dTab = "img", dRar = "SR", dFin = "standard", dSize = "big";
  function tagSheetHTML() {
    const ids = ficheId ? [ficheId] : [...(SEL || [])];
    const used = new Map(); for (const e of all()) for (const t of e.tags || []) used.set(t.id, t);
    for (const t of TAGS) used.set(t.id, Object.assign({}, used.get(t.id), t));
    const list = [...used.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
    const has = t => ids.length && ids.every(id => (DB[id].tags || []).some(x => x.id === t.id));
    const f = (tagSheet.q || "").toLowerCase();
    return `<div class="scrim" data-a="tagx"></div><div class="sheet tsh${ficheId ? "" : " float"}"><div class="grab"></div>
      <h4>${ficheId ? "Étiquettes de la carte" : `Étiqueter ${ids.length} carte${ids.length > 1 ? "s" : ""}`}</h4>
      <div class="row tsl">${list.filter(t => !f || t.name.toLowerCase().includes(f)).map(t => `<button class="chip tagc${has(t) ? " on" : ""}" style="--c:${esc(t.color)}" data-a="tagtoggle" data-id="${t.id}" ${busy ? "disabled" : ""}>${has(t) ? "✓ " : ""}${esc(t.name)}</button>`).join("")}
      ${f && !list.some(t => t.name.toLowerCase() === f) ? `<button class="chip add" data-a="tagnew">＋ Créer « ${esc(tagSheet.q)} »</button>` : ""}</div>
      ${!ficheId ? '<p class="sm">Depuis une sélection, toucher une étiquette l\'ajoute à toutes les cartes choisies (comme l\'étiquetage groupé de WikiMasters).</p>' : ""}
      <div class="tsb"><input class="q tq" placeholder="Chercher ou créer une étiquette…" value="${esc(tagSheet.q || "")}" data-c="tq"><button class="btn" data-a="tagx">Terminé</button></div></div>`;
  }
  /* fenêtre « Thèmes » de la carte : ajouter un mot-clé de la carte à un thème, sans passer par les Réglages */
  let thSheet = null;
  function thWords(c) {
    const STOP = new Set("les des une aux dans pour par sur avec sans entre sous chez est son ses leur leurs qui que dont plus tres the and of".split(" "));
    const w = [], seen = new Set(), add = x => { const k = normT(x).trim(); if (k.length >= 3 && !STOP.has(k) && !seen.has(k)) { seen.add(k); w.push(k); } };
    const cat = (c.category || "").trim(); if (cat) add(cat);
    for (const x of ((c.wikipedia_title || "") + " " + cat).split(/[\s,;:()«»"'’\-–—./]+/)) add(x);
    return w.slice(0, 14);
  }
  /* messages : étiquettes et thèmes dessinés comme dans les Réglages. mTag / mTheme rendent un repère que toast() remplace par le dessin (le reste du message est du texte brut, échappé) */
  const MREF = []; let mrefN = 0;
  const mref = html => { const i = mrefN++ % 400; MREF[i] = html; return "\uE000" + i + "\uE001"; };
  const mTag = t => { const [ic, lb] = tagFace(t.name || ""); return mref(`<span class="mtg" style="--c:${esc(t.color || "#888")}">${ic === "#" ? "" : `<i>${esc(ic)}</i>`}${lb ? `<span>${esc(lb)}</span>` : ""}</span>`); };
  const mTheme = t => mref(`<span class="mtg th" style="--c:${esc(t.color || "#888")}"><i>${esc(t.emo || "◆")}</i><span>${esc(t.name)}</span></span>`);
  const mHTML = m => esc(String(m == null ? "" : m)).replace(/\uE000(\d+)\uE001/g, (_, i) => MREF[i] || "");
  function thToast(t, w, add) {
    const n = themeCount(t), a = t.auto && tagById(t.auto);
    toast(`${add ? "✓" : "−"} « ${w} » ${add ? "ajouté à" : "retiré de"} ${mTheme(t)}\n${nf(n)} carte${n > 1 ? "s" : ""} ${a ? `possible${n > 1 ? "s" : ""} pour ${mTag(a)}` : "dans le thème"}`, 3200);
  }
  function thSheetHTML() {
    const e = ficheId && DB[ficheId]; if (!e) return "";
    const c = e.card, TH = UI.themes || [], x = normT(c.wikipedia_title) + " " + normT(c.category || "");
    const mine = new Set(themesOf(c).map(t => t.id)), sel = TH.find(t => t.id === thSheet.t), W = thWords(c);
    const hit = t => (t.kw || []).filter(w => kwHit(x, w));
    return `<div class="scrim" data-a="thx"></div><div class="sheet tsh ths"><div class="grab"></div>
      <h4>Thèmes de « ${esc(c.wikipedia_title)} »</h4>
      <div class="row tsl">${TH.map(t => `<button class="chip tagc${mine.has(t.id) ? " on" : ""}${sel && sel.id === t.id ? " cur" : ""}" style="--c:${esc(t.color || "#888")}" data-a="thsw" data-long="thsed" data-id="${t.id}">${esc(t.emo || "◆")} ${esc(t.name)}${mine.has(t.id) ? ` <small>· ${esc(hit(t).join(", "))}</small>` : ""}</button>`).join("") || '<span class="sm">Aucun thème : crée le premier ci-dessous.</span>'}</div>
      ${thSheet.ed && TH.some(t => t.id === thSheet.ed) ? themeEditHTML(TH.find(t => t.id === thSheet.ed)) : sel ? `<div class="thw"><h5>Ajouter à ${esc(sel.emo || "")} ${esc(sel.name)} · <b>${themeCount(sel)}</b> carte(s)</h5>
        <div class="row">${W.map(w => { const has = (sel.kw || []).some(k => normT(k) === w); return `<button class="chip bw${has ? " on" : ""}" data-a="thsword" data-id="${sel.id}" data-w="${esc(w)}" aria-pressed="${has}">${has ? "✓ " : ""}${esc(w)}</button>`; }).join("")}</div>
        <p class="sm">Toucher un mot l'ajoute aux mots-clés du thème (ou le retire). Mots entiers ; « * » à la fin d'un mot tapé = début de mot (« act* »).</p></div>` : `<p class="sm">Touche un thème pour lui ajouter un mot de cette carte ; appui long pour le personnaliser.</p>`}
      <div class="tsb"><input class="q thq" placeholder="${sel ? `Autre mot-clé pour « ${esc(sel.name)} »…` : "Nom d'un nouveau thème…"}" value="${esc(thSheet.q || "")}" data-c="thq"><button class="btn ghost" data-a="${sel ? "thsadd" : "thsnew"}" data-id="${sel ? sel.id : ""}">${sel ? "Ajouter" : "Créer"}</button><button class="btn" data-a="thx">Terminé</button></div></div>`;
  }
  function pagerHTML(PI, total) {
    if (PI.pages < 2) return "";
    return `<nav class="pager"><button class="ic" data-a="pg" data-d="-1" ${PI.page ? "" : "disabled"} aria-label="Page précédente">‹</button><span>Page ${PI.page + 1} / ${PI.pages}</span><button class="ic" data-a="pg" data-d="1" ${PI.page < PI.pages - 1 ? "" : "disabled"} aria-label="Page suivante">›</button></nav>`;
  }
  function actSheetHTML() {
    const ids = [...SEL], sel = ids.map(id => DB[id]).filter(Boolean);
    if (actSheet.mode === "untag") {
      const m = new Map(); for (const e of sel) for (const t of e.tags || []) { const x = m.get(t.id) || Object.assign({ n: 0 }, t); x.n++; m.set(t.id, x); }
      return `<div class="scrim" data-a="actx"></div><div class="sheet float"><div class="grab"></div><h4>Retirer une étiquette de ${ids.length} carte${ids.length > 1 ? "s" : ""}</h4>
        <div class="row">${[...m.values()].sort((a, b) => b.n - a.n).map(t => `<button class="chip tagc" style="--c:${esc(t.color)}" data-a="untag" data-id="${t.id}" ${busy ? "disabled" : ""}>✕ ${esc(t.name)} <small>${t.n}</small></button>`).join("") || '<span class="sm">Aucune étiquette sur ces cartes.</span>'}</div>
        <div class="row end"><button class="btn ghost" data-a="actback">Retour</button></div></div>`;
    }
    if (actSheet.mode === "recycle") {
      const dv = cur().dup, KP = dv ? dupInfo().keep : null, multi = dv ? sel.filter(e => !e.starred && (e.count || 1) > 1).length : 0, kept = KP ? sel.filter(e => !e.starred && KP.has(e.id)).length : 0;
      const lk = sel.filter(e => !e.starred && isLocked(e.id)).length;
      const ok = sel.filter(e => !e.starred && !isLocked(e.id) && !(dv && (e.count || 1) > 1) && !(KP && KP.has(e.id))), fav = sel.filter(e => e.starred).length, by = {};
      ok.forEach(e => { const r = rarOf(e); by[r] = (by[r] || 0) + 1; });
      const all0 = ok.length; ok.splice(RMAX); for (const r in by) delete by[r]; ok.forEach(e => { const r = rarOf(e); by[r] = (by[r] || 0) + 1; }); // WikiMasters : 100 exemplaires au plus par envoi
      const hi = (by.L || 0) + (by.UR || 0) + (by.SR || 0);
      return `<div class="scrim" data-a="actx"></div><div class="sheet float"><div class="grab"></div><h4>Recycler</h4>
        <p class="big"><b>${ok.length}</b> carte${ok.length > 1 ? "s" : ""} seront recyclées${all0 > ok.length ? ` (sur ${all0})` : ""}${fav ? `, ${fav} en favori exclue${fav > 1 ? "s" : ""}` : ""}.</p>
        ${all0 > ok.length ? `<p class="sm">WikiMasters accepte ${RMAX} cartes par envoi : les ${all0 - ok.length} autres restent sélectionnées, touche à nouveau « Recycler » pour elles.</p>` : ""}
        <div class="row">${RAR.filter(r => by[r]).reverse().map(r => `<span class="chip">${RN[r]} : ${by[r]}</span>`).join("")}</div>
        ${lk ? `<p class="sm">🔒 ${lk} exemplaire${lk > 1 ? "s" : ""} verrouillé${lk > 1 ? "s" : ""} (en vente ?) exclu${lk > 1 ? "s" : ""}.</p>` : ""}
        ${kept ? `<p class="sm">${kept} exemplaire${kept > 1 ? "s" : ""} « Gardé » exclu${kept > 1 ? "s" : ""} : il en reste toujours un de chaque carte.</p>` : ""}
        ${multi ? `<p class="warn">${multi} carte${multi > 1 ? "s" : ""} en plusieurs exemplaires (×2 et plus) ignorée${multi > 1 ? "s" : ""} : on ne sait pas encore si le recyclage en retire un seul ou tous. Recycle-les à la main sur WikiMasters.</p>` : ""}
        ${hi ? `<p class="warn">Attention : ${hi} carte${hi > 1 ? "s" : ""} Super rare, Ultra rare ou Légendaire dans le lot.</p>` : ""}
        <p class="sm">C'est irréversible. Le recyclage passe par l'outil de recyclage groupé de WikiMasters.</p>
        <div class="row end"><button class="btn ghost" data-a="actback">Annuler</button><button class="btn danger" data-a="recycle" ${ok.length && !busy ? "" : "disabled"}>Recycler ${ok.length}${all0 > ok.length ? ` (sur ${all0})` : ""}</button></div></div>`;
    }
    const anyOff = sel.some(e => !e.starred), anyOn = sel.some(e => e.starred);
    return `<div class="scrim" data-a="actx"></div><div class="sheet float"><div class="grab"></div><h4>${ids.length} carte${ids.length > 1 ? "s" : ""} sélectionnée${ids.length > 1 ? "s" : ""}</h4>
      <div class="agrid">
        <button data-a="tagsheet"><b>${IC.tag}</b>Ajouter une étiquette</button>
        <button data-a="actmode" data-m="untag"><b>${IC.tagx}</b>Retirer une étiquette</button>
        <button data-a="bstar" data-on="1" ${anyOff ? "" : "disabled"}><b>${IC.star}</b>Ajouter aux favoris</button>
        <button data-a="bstar" data-on="0" ${anyOn ? "" : "disabled"}><b>${IC.staro}</b>Retirer des favoris</button>
        <button data-a="qadd"><b>${IC.price}</b>Ajouter à la file de prix</button>
        <button data-a="qdel" ${ids.some(id => QUEUE.includes(id)) ? "" : "disabled"}><b>${IC.qx}</b>Retirer de la file de prix</button>
        <button class="dz" data-a="actmode" data-m="recycle"><b>${IC.recy}</b>Recycler…</button>
        <button class="wide" data-a="selnone"><b>${IC.unsel}</b>Tout désélectionner</button>
      </div></div>`;
  }
  let hapEl = null;
  function haptic() {
    try {
      if (navigator.vibrate) { navigator.vibrate(8); return; }
      // iPhone : Safari (iOS 18+) donne un retour haptique quand on bascule un interrupteur système ; astuce non officielle
      if (!hapEl) { hapEl = document.createElement("label"); hapEl.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0"; hapEl.innerHTML = '<input type="checkbox" switch>'; document.body.appendChild(hapEl); }
      hapEl.click();
    } catch (e) {}
  }
  const HINTS = { sync: "⟳ Synchro rapide : nouvelles cartes, favoris, étiquettes. Appui long : synchro complète (retire aussi les cartes vendues ou recyclées).", selmode: "☑ Sélection : touche les cartes à choisir, puis « Actions ».", sheet: "☰ Tri, regroupement, filtres et réglages de la vue.", saveview: "Crée une nouvelle vue avec les réglages actuels." };
  function hintOnce(k) { const H = UI.hints || (UI.hints = {}); if (!HINTS[k] || H[k]) return false; H[k] = 1; saveUI(); setTimeout(() => toast(HINTS[k], 4200), 60); return true; }
  const APPV = "0.33.0";
  setTimeout(() => { try { const t = sessionStorage.getItem("wcx:sell"); if (t && location.pathname.startsWith("/collection")) { sessionStorage.removeItem("wcx:sell"); const cp = sessionStorage.getItem("wcx:sellcp"); sessionStorage.removeItem("wcx:sellcp"); toast(cp ? `Titre « ${t} » copié : colle-le dans la recherche du site, puis ouvre sa vente.` : `Vente : ouvre « ${t} » dans la collection du site, puis son bouton de vente.`, 7000); } } catch (_) {} }, 2500);
  try { const vv = window.visualViewport; if (vv) { const kb = () => { const h = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); if (root) root.style.setProperty("--kb", (h > 60 ? h : 0) + "px"); }; vv.addEventListener("resize", kb); vv.addEventListener("scroll", kb); } } catch (_) {} // clavier iOS : la barre de recherche des étiquettes reste au-dessus
  /* message en haut de l'écran, un seul à la fois ; o.wm = texte renvoyé tel quel par le serveur WikiMasters (marqué « W ») */
  function toast(m, ms, o) { if (!root) return; const t = root.querySelector(".toast"); if (!t) return; t.innerHTML = mHTML(m); t.classList.toggle("wm", !!(o && o.wm)); if (o && o.wm) t.insertAdjacentHTML("afterbegin", '<b class="twm" title="Message de WikiMasters">W</b>'); const q = UI.open && root.querySelector(".qbar"); t.style.top = q ? Math.round(q.getBoundingClientRect().bottom + 8) + "px" : ""; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms || 2200); }

  const GP = {}; // page affichée dans chaque groupe déplié
  function pageInfo(v, L) {
    const per = v.per || 100;
    if (v.group !== "none") {
      // regroupé : tous les groupes de la collection, pagination seulement à l'intérieur d'un groupe déplié
      const slice = [], groups = [];
      for (const [t, arr, k] of groupsFor(v, L)) {
        const open = (v.open || []).includes(k), pages = Math.max(1, Math.ceil(arr.length / per)), page = Math.min(GP[v.id + "\u0001" + k] || 0, pages - 1), shown = open ? arr.slice(page * per, page * per + per) : [];
        slice.push(...shown); groups.push([t, arr, k, shown, page, pages]);
      }
      return { per, page: 0, pages: 1, slice, groups };
    }
    const pages = Math.max(1, Math.ceil(L.length / per)), page = Math.min(PAGE[v.id] || 0, pages - 1);
    return { per, page, pages, slice: L.slice(page * per, page * per + per), more: false };
  }
  let TAGN = null; // nom des étiquettes par id (pour les icônes de vue)
  function viewIcon(v) {
    if (v.icon) return v.icon;
    if (!(v.tags || []).length) return "";
    if (!TAGN) { TAGN = new Map(); for (const t of TAGS) TAGN.set(t.id, t.name); for (const e of all()) for (const t of e.tags || []) TAGN.set(t.id, t.name); }
    for (const id of v.tags) { const m = (TAGN.get(id) || "").match(EMO); if (m) return m[0]; }
    return "";
  }
  function viewChip(x, on) {
    const ic = viewIcon(x), mode = x.disp || UI.vdisp || "both", showName = !ic || mode !== "icon", showIc = ic && mode !== "name";
    return `<button class="chip vchip${on ? " on" : ""}${showIc && !showName ? " ico" : ""}" data-a="view" data-id="${x.id}" title="${esc(x.name)}" aria-label="${esc(x.name)}">${showIc ? `<i>${esc(ic)}</i>` : ""}${showName ? esc(x.name) : ""}</button>`;
  }
  const tileHTML = (e, v) => `<button class="tile${SEL && SEL.has(e.id) ? " sel" : ""}" data-a="${SEL ? "pick" : "fiche"}" data-id="${e.id}">${card(e, v.cols > 1)}${isLocked(e.id) ? `<i class="kp lk">🔒 En vente ?</i>` : ""}${v.dup && LASTDUP && LASTDUP.members.has(e.id) ? `<i class="kp${LASTDUP.keep.has(e.id) ? " k" : ""}">${LASTDUP.keep.has(e.id) ? "Gardé" : "En trop"} · ${esc(dshort(e.obtained_at))}</i>` : ""}</button>`;
  // en vue regroupée, la sélection « tout » ne prend que les cartes des groupes dépliés
  function openOnly(v, arr) { if (v.group === "none") return arr; const ids = new Set(), out = []; for (const [t, a, k] of groupsFor(v, arr)) if (!t || (v.open || []).includes(k)) for (const e of a) if (!ids.has(e.id)) { ids.add(e.id); out.push(e); } return out; }
  function selPatch(id) {
    const on = SEL.has(id); root.querySelectorAll(".body .tile").forEach(t => { if (t.dataset.id === id) t.classList.toggle("sel", on); });
    const c = root.querySelector(".selc"); if (c) c.innerHTML = selTxt();
    const a = root.querySelector('.dock [data-a="selacts"]'); if (a) a.disabled = !SEL.size;
    // bandeau « toute la page » : recalculé seulement quand il peut changer
    const tiles = root.querySelectorAll(".body .tile"), allOn = tiles.length && [...tiles].every(t => t.classList.contains("sel")), old = root.querySelector(".selban");
    if (!allOn && !old) return;
    const v = cur(), L = listFor(v), html = selBannerHTML(L, pageInfo(v, L)), t = document.createElement("div"); t.innerHTML = html;
    if (old) old.replaceWith(...t.childNodes); else { const b = root.querySelector(".dock"); if (b && t.firstChild) b.before(t.firstChild); }
  }
  function selBannerHTML(L, PI) {
    const v = cur(), A = openOnly(v, L), P = openOnly(v, PI.slice), gr = v.group !== "none" ? " des groupes dépliés" : "";
    if (SELALL && A.length && A.every(e => SEL.has(e.id))) return `<div class="selban">Les <b>${nf(A.length)}</b> cartes${gr} qui correspondent aux critères actuels sont sélectionnées.<button data-a="selpage">Annuler</button></div>`;
    if (P.length && P.every(e => SEL.has(e.id)) && SEL.size < A.length) return `<div class="selban">${PI.pages > 1 ? "Toute la page est sélectionnée." : "Sélection faite."}<button data-a="selfilter">Sélectionner les ${nf(A.length)} cartes${gr} des critères actuels</button></div>`;
    if (gr && !P.length && PI.slice.length) return `<div class="selban">Déplie un groupe pour pouvoir sélectionner ses cartes.</div>`;
    return "";
  }
  let lastFiche = null;
  const layHTML = () => `${ficheId ? ficheHTML() : ""}${tagSheet ? tagSheetHTML() : ""}${thSheet ? thSheetHTML() : ""}${actSheet ? actSheetHTML() : ""}`;
  /* la page WikiMasters dessous ne défile plus tant que la surcouche est ouverte (elle volait les gestes) */
  let locked = null;
  function lockPage(on) {
    const h = document.documentElement, b = document.body; if (!b || !!locked === on) return;
    if (on) { locked = [h.style.overflow, b.style.overflow]; h.style.overflow = "hidden"; b.style.overflow = "hidden"; }
    else { h.style.overflow = locked[0]; b.style.overflow = locked[1]; locked = null; }
  }
  /* toutes les zones qui défilent gardent leur position quand on redessine (repérées d'après la feuille de style) */
  let SCQ = null; const SCX = ["on", "sel", "ed", "f", "open", "drag", "moved", "wait", "pulse", "spin", "dis", "defil"];
  function scrollZones() { if (SCQ == null) { const sel = new Set(), re = /([^{}]+)\{[^}]*overflow(?:-[xy])?:\s*(?:auto|scroll)[^}]*\}/g; let m; while ((m = re.exec(CSS))) m[1].split(",").forEach(x => { x = x.trim(); if (x.startsWith("#wcx")) sel.add(x); }); SCQ = [...sel].join(","); } return SCQ ? root.querySelectorAll(SCQ) : []; }
  function pathOf(x) { const p = []; for (let n = x; n && n !== root; n = n.parentElement) p.unshift(n.tagName.toLowerCase() + [...n.classList].filter(c => !SCX.includes(c)).map(c => "." + CSS_.escape(c)).join("")); return "#wcx>" + p.join(">"); }
  const CSS_ = window.CSS || { escape: s => s.replace(/[^\w-]/g, "\\$&") };
  function snapScroll() { const out = []; for (const x of scrollZones()) if (x.scrollTop || x.scrollLeft) { const sel = pathOf(x); out.push([sel, [...document.querySelectorAll(sel)].indexOf(x), x.scrollLeft, x.scrollTop, !!x.closest(".lay")]); } return out; }
  function restoreScroll(list, skipLay) { for (const [sel, i, l, t, lay] of list) { if (lay && skipLay) continue; let x; try { x = document.querySelectorAll(sel)[i]; } catch (e) {} if (x && (x.scrollLeft !== l || x.scrollTop !== t)) { x.scrollLeft = l; x.scrollTop = t; } } }
  function render() {
    if (!root) return;
    const SNAP = UI.open ? snapScroll() : [];
    TAGN = null;
    root.classList.toggle("open", !!UI.open); root.classList.toggle("lefty", UI.hand === "left"); root.classList.toggle("off", !!UI.off); { const ob = root.querySelector(".ofb"); if (ob) ob.innerHTML = UI.off ? IC.tag : ""; }
    pkRender();
    lockPage(!!UI.open); if (!UI.open) themeColor(false);
    if (!UI.open) return;
    { const a = root.querySelector(".app"), st = designOpen ? "" : vbgStyle(cur().bg); if (a && a.dataset.bg !== st) { a.dataset.bg = st; a.setAttribute("style", st); a.classList.toggle("vbg", !!st); } themeColor(true); }
    if (designOpen) {
      const old = root.querySelector(".app > .design"), key = String(designOpen), t = document.createElement("div"); t.innerHTML = designHTML();
      const nw = t.firstElementChild; nw.dataset.m = key;
      // même panneau, même onglet : mise à jour sur place, la zone qui défile reste le même élément
      if (old && old.dataset.m === key && old.children.length === nw.children.length) {
        // listes défilantes internes (étiquettes, thèmes) : on garde leur position
        const ys = [...old.querySelectorAll(".tmg")].map(x => [x.classList.contains("thl") ? "thl" : "tags", x.scrollTop]);
        [...nw.children].forEach((c, i) => { const o = old.children[i]; if (c.classList.contains("dbody") && o.classList.contains("dbody")) o.innerHTML = c.innerHTML; else o.replaceWith(c.cloneNode(true)); });
        for (const [k, y] of ys) { const x = old.querySelector(k === "thl" ? ".tmg.thl" : ".tmg:not(.thl)"); if (x) x.scrollTop = y; }
        const ed = old.querySelector(".tedit"); if (ed && SHOWED !== (TEDIT || THEDIT)) { SHOWED = TEDIT || THEDIT; const row = ed.previousElementSibling || ed; const L = ed.closest(".tmg"); if (L) { const lb = L.getBoundingClientRect(), rb = row.getBoundingClientRect(), eb = ed.getBoundingClientRect(); if (rb.top < lb.top) L.scrollTop += rb.top - lb.top - 4; else if (eb.bottom > lb.bottom) L.scrollTop += Math.min(eb.bottom - lb.bottom + 6, rb.top - lb.top - 4); } }
        if (!ed) SHOWED = null;
      }
      else { const y = old && old.dataset.m === key ? (old.querySelector(".dbody") || {}).scrollTop || 0 : 0; const a = root.querySelector(".app"); a.innerHTML = ""; a.appendChild(nw); if (y) { const b = nw.querySelector(".dbody"); if (b) b.scrollTop = y; } }
      return;
    }
    const keepId = root.querySelector(".fiche") ? lastFiche : null;
    const restore = () => { restoreScroll(SNAP, keepId !== ficheId); lastFiche = ficheId; };
    const lay = root.querySelector(".app > .lay");
    // fiche ouverte : seule la couche du dessus est redessinée, la collection derrière ne bouge pas
    if (ficheId && !sheet && lay && root.querySelector(".app .body")) { lay.innerHTML = layHTML(); restore(); return; }
    const v = cur(), L = listFor(v), PI = pageInfo(v, L), G = PI.groups || [[null, PI.slice, null, PI.slice, 0, 1]], n = all().length;
    if (SEL && SEL.size) { const ok = new Set(L.map(e => e.id)); for (const id of [...SEL]) if (!ok.has(id)) SEL.delete(id); } // la sélection suit les filtres
    const scroller = root.querySelector(".body"), y = scroller ? scroller.scrollTop : 0;
    root.querySelector(".app").innerHTML = `
      <div class="ctop"><header class="hd"><button class="ic pfb" data-a="design" aria-label="Profil et réglages">${avatarHTML()}</button>
        <div class="tt"><b>Ma collection</b><small>${n ? `${L.length} / ${n} cartes` : "pas encore synchronisée"}${META.syncedAt ? " · synchro " + ago(META.syncedAt) : ""}</small></div>
        <button class="ic xr" data-a="close" aria-label="Revenir à WikiMasters">✕</button></header>
      ${syncing ? `<div class="bar sbar">${syncing.full ? "Synchro complète" : "Synchro rapide"}… page ${syncing.page} · ${syncing.n} cartes lues</div>` : !dbReady ? `<div class="bar">Chargement de ta collection…</div>` : ""}
      <div class="views"><button class="chip bst" data-a="gopulls" aria-label="Ouvrir des paquets sur WikiMasters" title="Paquets">${IC.booster}</button>${QUEUE.length ? `<button class="chip qchip" data-a="qopen">₩ File de prix · ${QUEUE.length}</button><button class="chip" data-a="qclear" aria-label="Vider la file de prix">✕</button>` : ""}${VIEWS.map(x => viewChip(x, x.id === v.id) + (x.id === v.id && dirty() ? `<button class="chip vmod" data-a="vrevert" aria-label="Revenir aux réglages enregistrés">modifiée • ↺ Revenir</button>` : "")).join("")}</div></div>
      <div class="body">${!n ? `<div class="empty"><p>Ta collection n'est pas encore chargée ici.</p><button class="btn" data-a="sync">Synchroniser maintenant</button><p class="sm">La synchro lit tes pages de collection une par une, comme si tu les faisais défiler.</p></div>` :
        G.map(([t, arr, k, shown, gp, gps]) => { const f = t && !(v.open || []).includes(k); return `${t ? `<button class="gh${f ? " f" : ""}" data-a="fold" data-k="${esc(k)}"><span>▾</span>${esc(t)} <small>${arr.length}</small></button>` : ""}${f ? "" : `<div class="grid c${v.cols}">${shown.map(e => tileHTML(e, v)).join("")}</div>${gps > 1 ? `<nav class="pager gp"><button class="ic" data-a="gpg" data-k="${esc(k)}" data-d="-1" ${gp ? "" : "disabled"} aria-label="Cartes précédentes du groupe">‹</button><span>${nf(gp * PI.per + 1)}–${nf(Math.min(arr.length, gp * PI.per + PI.per))} sur ${nf(arr.length)}</span><button class="ic" data-a="gpg" data-k="${esc(k)}" data-d="1" ${gp < gps - 1 ? "" : "disabled"} aria-label="Cartes suivantes du groupe">›</button></nav>` : ""}`}`; }).join("")}
      ${n && !PI.groups ? pagerHTML(PI, L.length) : ""}</div>${SEL ? selBannerHTML(L, PI) : ""}<div class="dock${SEL ? " sel" : ""}"><div class="tools">${SEL ? `<span class="selc">${selTxt()}</span><button class="btn ghost" data-a="selall">☑ Page</button><button class="btn" data-a="selacts" ${SEL.size ? "" : "disabled"}>Actions</button><button class="ic" data-a="selmode" aria-label="Quitter la sélection">✕</button>` : `<input class="q" type="search" placeholder="Chercher un titre, une catégorie…" value="${esc(v.q)}" data-c="q">
        <button class="ic" data-a="selmode" data-hint="selmode" aria-label="Sélectionner plusieurs cartes">☑</button>`}<button class="ic" data-a="sheet" data-hint="sheet" aria-label="Affichage, tri et filtres">☰</button></div></div>${sheet ? sheetHTML(v) : ""}<div class="lay">${layHTML()}</div>`;
    const sc = root.querySelector(".body"); if (sc) sc.scrollTop = y;
    restore();
  }
  function renderSheet() {
    const w = root.querySelector(".sheetwrap"); if (!w) return render();
    const SNAP = snapScroll(); setTimeout(() => restoreScroll(SNAP), 0);
    // mise à jour sur place : la zone qui défile reste le même élément (Safari iPhone ne la fige pas)
    const t = document.createElement("div"); t.innerHTML = sheetHTML(cur());
    for (const q of [".shead", ".sbody", ".sfoot"]) { const o = w.querySelector(q), n = t.querySelector(q); if (o && n) o.innerHTML = n.innerHTML; else return void (w.outerHTML = t.innerHTML); }
  }
  const VEMO = ["⭐", "❤️", "🔥", "💎", "♻️", "💰", "🏆", "📌", "🎯", "🧪", "🌿", "🎨", "🎬", "⚽", "📍", "🏛"];
  const RMAX = 100; // recyclage groupé : limite du serveur WikiMasters par envoi
  function sheetHTML(v) {
    const tags = allTags();
    const chip = (k, val, label, on, ic, cls, sty) => `<button class="chip${ic ? " wi" : ""}${cls ? " " + cls : ""}${on ? " on" : ""}" ${sty ? `style="${sty}"` : ""} data-a="set" data-k="${k}" data-v="${esc(val)}">${ic || ""}${label}</button>`;
    const rchip = (k, r, label, on) => chip(k, r, label, on, "", "rc", `--rc:${rarLine(r)};--rg:${frameGrad(D.rar[r])};--rt:${rarInk(r)}`);
    const n = listFor(v).length, vi = viewIcon(v);
    const GI = { none: "", rarity: IC.rarity, type: ico(TYPES[3][3]), theme: IC.book, tag: IC.tag, scat: IC.tree, category: IC.tree, qtier: IC.q, vtier: IC.v };
    const SI = { recent: IC.recent, rarity: IC.rarity, atk: IC.atk, def: IC.def, q: IC.q, views: IC.v, price: IC.price, pdate: IC.recent, name: IC.name };
    const SEC = UI.sec || {}, sec = (k, title, html) => { const op = SEC[k] !== false; return `<button class="sec${op ? " op" : ""}" data-a="sec" data-v="${k}" aria-expanded="${op}"><span>${title}</span>${IC.group}</button>${op ? `<div class="secb">${html}</div>` : ""}`; };
    return `<div class="sheetwrap"><div class="scrim" data-a="sheetx"></div><div class="sheet vs"><div class="shead"><div><b>Affichage · ${vi ? esc(vi) + " " : ""}${esc(v.name)}</b><small>${n} carte${n > 1 ? "s" : ""} correspondent</small></div></div><div class="sbody">
      <div class="sg"><div><h4><i>${IC.sort}</i>Trier par</h4><div class="colb">${Object.entries(SORTS).map(([k, l]) => chip("sort", k, l, v.sort === k, SI[k])).join("")}</div></div>
        <div><h4><i>${IC.group}</i>Regrouper</h4><div class="colb">${Object.entries(GROUPS).map(([k, l]) => chip("group", k, l, v.group === k, GI[k])).join("")}</div></div></div>
      ${sec("filt", "Filtres", `
      <h4><i>${IC.rarity}</i>Rareté</h4><div class="row rl">${RAR.map(r => rchip("rar", r, `<span title="${RN[r]}">${r}</span>`, v.rar.includes(r))).join("")}</div>
      <h4>Paliers</h4><div class="tiers"><div><i title="Qualité">${IC.q}</i>${RAR.map(r => rchip("qt", r, r, (v.qt || []).includes(r))).join("")}</div><div><i title="Popularité">${IC.v}</i>${RAR.map(r => rchip("vt", r, r, (v.vt || []).includes(r))).join("")}</div></div>
      <div class="hrow"><h4><i>${IC.tag}</i>Étiquettes</h4>${chip("notag", "1", "Sans étiquette", v.notag)}</div><div class="row tags">${tags.map(t => `<button class="chip tagc${v.tags.includes(t.id) ? " on" : ""}" style="--c:${esc(t.color)}" data-a="set" data-k="tags" data-v="${t.id}">${esc(t.name)} <small>${t.n}</small></button>`).join("") || '<span class="sm">Aucun tag pour l\'instant.</span>'}</div>
      ${(UI.themes || []).length ? `<div class="hrow"><h4><i>${IC.book}</i>Thèmes</h4>${chip("noth", "1", "Sans thème", v.noth)}</div><div class="row ths">${UI.themes.map(t => `<button class="chip tagc${(v.th || []).includes(t.id) ? " on" : ""}" style="--c:${esc(t.color || "#888")}" data-a="set" data-k="th" data-v="${t.id}">${t.emo ? esc(t.emo) + " " : ""}${esc(t.name)}</button>`).join("")}</div>` : ""}
      <div class="fcols">${FCOLS.map(([k, l, o]) => { const x = fcolVal(v, k, o), c = o.find(y => y[0] === x) || o[0]; return `<div><h4><i>${{ img: IC.img, price: IC.price, star: IC.star, dups: IC.pages }[k]}</i>${l}</h4><label class="fcs${c === o[0] ? "" : " on"}"><b>${c[1]}</b><select data-c="fcol" data-k="${k}" aria-label="${k === "dups" ? "Doublons" : l}">${o.map(y => `<option value="${y[0]}" ${y === c ? "selected" : ""}>${y[2]}</option>`).join("")}</select></label></div>`; }).join("")}</div>`)}
      ${sec("aff", "Affichage", `
      <h4><i>${IC.dens(3)}</i>Densité</h4><div class="dens">${[1, 2, 3, 4].map(c => `<button class="${v.cols === c ? "on" : ""}" data-a="set" data-k="cols" data-v="${c}" aria-label="${c} par ligne" title="${c} par ligne">${IC.dens(c)}</button>`).join("")}</div>
      <h4><i>${IC.pages}</i>Cartes par page</h4><div class="row">${[50, 100, 500, 1000, 2500].map(c => chip("per", c, nf(c), (v.per || 100) === c)).join("")}</div>`)}
      ${sec("perso", "Personnalisation de la vue", `
      <h4><i>${IC.smile}</i>Icône de la vue</h4><div class="row emo">${VEMO.map(x => `<button class="chip em${v.icon === x ? " on" : ""}" data-a="vicon" data-v="${x}">${x}</button>`).join("")}<button class="chip" data-a="vicon" data-v="?">Autre…</button><button class="chip${!v.icon ? " on" : ""}" data-a="vicon" data-v="">${!v.icon && vi ? `Auto (${esc(vi)})` : "Aucune"}</button></div>
      <p class="sm">Sans icône choisie, une vue filtrée sur une étiquette à emoji reprend cet emoji.</p>
      ${vbgHTML(v)}
      <h4><i>${IC.name}</i>Cette vue dans la barre</h4><div class="row">${[["both", "Icône + nom"], ["icon", "Icône seule"], ["name", "Nom seul"]].map(([k, l]) => `<button class="chip${(v.disp || UI.vdisp || "both") === k ? " on" : ""}" data-a="vdisp" data-v="${k}">${l}</button>`).join("")}</div>`)}
      </div><div class="sfoot">${v.id !== "tous" ? `<button class="ic" data-a="renview" aria-label="Renommer la vue" title="Renommer">${IC.edit}</button><button class="ic" data-a="delview" aria-label="Supprimer la vue" title="Supprimer">${IC.trash}</button>` : ""}${v.id !== "tous" ? `<button class="ic vsv" data-a="vsave" ${dirty() ? "" : "disabled"} aria-label="Enregistrer sur « ${esc(v.name)} »" title="Enregistrer sur cette vue">${IC.disk}</button>` : `<button class="ic vsv" data-a="vsave" ${dispDirty() ? "" : "disabled"} aria-label="Enregistrer l'affichage de « Toutes »" title="Enregistrer l'affichage (pas les filtres)">${IC.disk}</button>`}<button class="ic" data-a="saveview" aria-label="Nouvelle vue" title="Nouvelle vue">＋</button><span class="sp"></span><button class="ic" data-a="sheetx" aria-label="Fermer" title="Fermer">✕</button>
        ${dirty() ? `<p class="sm svn">${v.id !== "tous" ? `Non enregistré : <i>${IC.disk}</i> cette vue · ＋ nouvelle vue` : dispDirty() ? `Non enregistré : <i>${IC.disk}</i> affichage · ＋ nouvelle vue` : `Filtres temporaires : ＋ nouvelle vue pour les garder`}</p>` : ""}</div></div></div>`;
  }
  /* ordre des étiquettes dans la colonne de la fiche (réglage joueurs) */
  const TORDS = [["alpha", "Alphabétique"], ["mine", "Personnalisé"], ["recent", "Dernière utilisation"], ["count", "Nombre d'utilisations"]];
  const tordMode = () => TORDS.some(x => x[0] === UI.tagord) ? UI.tagord : "alpha";
  function tagOrder(arr, on) {
    const mode = tordMode(), first = UI.tagfirst !== false, mine = UI.tagmine || [], pos = id => { const k = mine.indexOf(id); return k < 0 ? 1e6 : k; };
    const cmp = mode === "alpha" ? (a, b) => a.name.localeCompare(b.name, "fr") : mode === "recent" ? (a, b) => (TUSE[b.id] || 0) - (TUSE[a.id] || 0) || b.n - a.n || a.name.localeCompare(b.name, "fr") : mode === "mine" ? (a, b) => pos(a.id) - pos(b.id) || b.n - a.n || a.name.localeCompare(b.name, "fr") : (a, b) => b.n - a.n || a.name.localeCompare(b.name, "fr");
    return arr.sort((a, b) => (first && on ? on.has(b.id) - on.has(a.id) : 0) || cmp(a, b));
  }
  function allTagsUse() { const use = new Map(); for (const x of all()) for (const t of x.tags || []) { const u = use.get(t.id) || Object.assign({ n: 0 }, t); u.n++; use.set(t.id, u); } for (const t of TAGS) if (!use.has(t.id)) use.set(t.id, Object.assign({ n: 0 }, t)); return [...use.values()]; }
  function tagOrderHTML() {
    const mode = UI.tagord || "use";
    const list = mode === "mine" ? tagOrder(allTagsUse(), null) : [];
    return `<div class="grp"><span>Étiquettes de la fiche</span><div class="row">${[["use", "Les plus utilisées"], ["alpha", "Alphabétique"], ["mine", "Mon ordre"]].map(([k, l]) => `<button class="chip${mode === k ? " on" : ""}" data-a="tagord" data-v="${k}">${l}</button>`).join("")}</div>
      <div class="row"><button class="chip${UI.tagfirst !== false ? " on" : ""}" data-a="tagfirst" data-v="1">Étiquettes utilisées en tête</button><button class="chip${UI.tagfirst === false ? " on" : ""}" data-a="tagfirst" data-v="0">Ordre strict</button></div>
      ${mode === "mine" ? `<div class="tord">${list.map((t, i) => `<div><i style="--c:${esc(t.color)}"></i><span>${esc(t.name)}</span><small>${t.n}</small><button class="ic" data-a="tagmv" data-id="${t.id}" data-d="-1" ${i ? "" : "disabled"} aria-label="Monter">↑</button><button class="ic" data-a="tagmv" data-id="${t.id}" data-d="1" ${i < list.length - 1 ? "" : "disabled"} aria-label="Descendre">↓</button></div>`).join("")}</div>` : ""}</div>`;
  }
  /* étiquettes automatiques des thèmes : proposées à la révélation, jamais envoyées sans validation ; un refus est mémorisé (THX) */
  let THX = load("thx", {});
  const autoOk = (e, tagId) => !THX[e.id + "|" + tagId] && !(e.tags || []).some(x => x.id === tagId);
  /* étiquettes auto candidates, dans l'ordre de priorité des thèmes (ordre de Réglages > Thèmes) */
  function autoCands(e) { const out = []; for (const t of themesOf(e.card)) if (t.auto && tagById(t.auto) && autoOk(e, t.auto) && !out.some(x => x.id === t.auto)) out.push(tagById(t.auto)); return out; }
  /* celles qui seront posées par « ✓ Auto » : toutes, la prioritaire, ou une seule choisie au cas par cas (la prioritaire pré-cochée) */
  const ASEL = {}; // au cas par cas : proposition choisie par carte (panneau de paquet et fiche)
  function autoTags(e) {
    const c = autoCands(e), m = UI.automode || "case"; if (m === "all" || c.length < 2) return c; if (m === "prio") return [c[0]];
    const s0 = ASEL[e.id]; return [c.find(t => t.id === s0) || c[0]];
  }
  function autoRefuse(e, tagId) { if (themesOf(e.card).some(t => t.auto === tagId)) { THX[e.id + "|" + tagId] = 1; store("thx", THX); } }
  function ficheTags(e, prop, round, alt) {
    const on = new Set((e.tags || []).map(t => t.id)), use = new Map();
    for (const x of all()) for (const t of x.tags || []) { const u = use.get(t.id) || Object.assign({ n: 0 }, t); u.n++; use.set(t.id, u); }
    for (const t of TAGS) if (!use.has(t.id)) use.set(t.id, Object.assign({ n: 0 }, t));
    const list = tagOrder([...use.values()], on);
    const pr = new Set((prop || []).map(t => t.id)), al = new Set((alt || []).map(t => t.id));
    if (pr.size) list.sort((a, b) => pr.has(b.id) - pr.has(a.id)); // propositions automatiques en tête
    return list.map(t => { const em = t.name.match(EMO), ini = round && !em ? (t.name.trim().match(/[\p{L}\p{N}]/u) || ["#"])[0].toUpperCase() : ""; return `<button class="ft${on.has(t.id) ? " on" : ""}${pr.has(t.id) ? " prop" : al.has(t.id) ? " prop alt" : ""}${em || ini ? " emo" : ""}${ini ? " ini" : ""}" style="--c:${esc(t.color)}" data-a="ftag" data-id="${t.id}" data-name="${esc(t.name)}" title="${esc(t.name)}" aria-label="${esc(t.name)}" ${busy ? "disabled" : ""}>${em ? esc(em[0]) : ini ? esc(ini) : `<span>${esc(t.name)}</span>`}</button>`; }).join("");
  }
  /* historique des prix : courbe en fond du bandeau d'infos (semaines sans vente = trou) */
  function sparkSVG(H) {
    const v = H.filter(x => x != null), lo = Math.min(...v), hi = Math.max(...v), n = H.length, X = i => n < 2 ? 50 : i / (n - 1) * 100, Y = x => hi === lo ? 16 : 28 - (x - lo) / (hi - lo) * 22;
    let line = "", area = "", seg = [];
    const flush = () => { if (!seg.length) return; line += "M" + seg.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L"); if (seg.length > 1) area += `M${seg[0][0].toFixed(1)} 32L` + seg.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L") + `L${seg[seg.length - 1][0].toFixed(1)} 32Z`; else line += "l0 0"; seg = []; };
    H.forEach((x, i) => { if (x == null) flush(); else seg.push([X(i), Y(x)]); }); flush();
    return `<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path class="sa" d="${area}"/><path class="sl" d="${line}"/></svg>`;
  }
  function trendOf(H) { const v = H.filter(x => x != null); if (v.length < 2) return ""; const a = v[v.length - 2], b = v[v.length - 1]; return b > a ? '<i class="tr up">↗</i>' : b < a ? '<i class="tr dn">↘</i>' : '<i class="tr">→</i>'; }
  const dshort = t => t ? new Date(t).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
  function viewOrder() { // ordre de la vue affichée : tri, filtres, recherche ; en vue regroupée, les cartes des groupes dépliés dans l'ordre des groupes
    const v = cur(), L = listFor(v); if (v.group === "none") return L;
    const out = [], once = new Set();
    for (const [, arr, k] of groupsFor(v, L)) if ((v.open || []).includes(k)) for (const e of arr) if (!once.has(e.id)) { once.add(e.id); out.push(e); }
    return out.some(e => e.id === ficheId) ? out : L; // carte ouverte hors des groupes dépliés : liste complète
  }
  const ficheList = () => PACK && PACK.ids.includes(ficheId) ? PACK.ids.map(id => DB[id]).filter(Boolean) : qMode ? QUEUE.map(id => DB[id]).filter(Boolean) : viewOrder();
  function ficheHTML() {
    const e = DB[ficheId]; if (!e) return "";
    const c = e.card, p = PRICES[c.id] || {}, r = rarOf(e);
    const L = ficheList(), i = L.findIndex(x => x.id === ficheId), last = i >= L.length - 1;
    const cs = CS[c.id] || {}, open = !!UI.info, pm = !!(PACK && PACK.ids.includes(ficheId) && !qMode);
    const rows = Object.entries(p).filter(([k]) => RAR.includes(k) && k !== r).sort((a, b) => RAR.indexOf(b[0]) - RAR.indexOf(a[0]));
    const pAt = p[r] ? p[r].at : p._checked, qt = tierOf("q", c.q_score), vt = tierOf("v", c.pageviews);
    const H = p[r] && p[r].hist && p[r].avg >= (D.histMin ?? 20) && p[r].hist.some(x => x != null) ? p[r].hist : null, HV = H ? H.filter(x => x != null) : [];
    const og = originOf(e), SL = salesOf(c.id, r);
    return `<div class="fiche${qMode ? " qm" : ""}">
      ${pm ? `<div class="qbar pk"><b>Pack${PACK.n > 1 ? " " + PACK.n : ""}</b><span>carte ${i + 1} / ${L.length}${PACK.left != null ? ` · ${PACK.left} pack${PACK.left > 1 ? "s" : ""} restant${PACK.left > 1 ? "s" : ""}` : ""}</span><button class="chip" data-a="packquit">Terminer</button></div>` : ""}
      ${qMode ? `<div class="qbar"><b>₩ File de prix</b><span>${i + 1} / ${QUEUE.length}${p._checked ? " · déjà vérifiée " + ago(p._checked) : ""}</span><button class="chip" data-a="qskip">Passer</button><button class="chip" data-a="qquit">Quitter</button></div>` : ""}
      ${isLocked(e.id) ? `<div class="lkb">🔒 Verrouillée par WikiMasters, sans doute en vente aux enchères : étiquettes, favori et recyclage refusés pour l'instant.</div>` : ""}
      ${(() => {
        const FB = fbars(), thb = FB.btn === "themes";
        const AU = (() => { const prop = autoTags(e), alt = (UI.automode || "case") === "case" ? autoCands(e).filter(t => !prop.includes(t)) : []; return { prop, alt, ok: prop.length ? `<button class="pkok fok" data-a="fautook" aria-label="Valider les étiquettes automatiques">✓ Auto</button>` : "" }; })(); // étiquettes auto proposées, comme au panneau de paquet
        const B = {
          acts: `<div class="facts fb"><a class="ib art" href="${esc(c.wikipedia_url)}" target="_blank" rel="noopener" title="Lire l'article sur Wikipédia" aria-label="Article Wikipédia">${IC.globe}</a>
            <button class="ib rcy" data-a="recycle1" ${e.starred ? "disabled" : ""} title="${e.starred ? "Carte en favori (verrouillée) : retire le favori pour la recycler" : "Recycler cette carte"}" aria-label="Recycler">♲</button>
            ${pm ? (last ? `<button class="ib pnext" data-a="packquit">Terminer</button>` : `<button class="ib pnext" data-a="nav" data-d="1">Carte suivante ›</button>`) : `<button class="ib pw${qMode ? " pulse" : ""}" data-a="price" data-long="sellsite" data-id="${c.id}" title="Actualiser le prix moyen" aria-label="Actualiser le prix">₩</button>`}
            <button class="ib star${e.starred ? " on" : ""}" data-a="star" title="${e.starred ? "Retirer des favoris (déverrouille la carte)" : "Ajouter aux favoris (verrouille la carte)"}" aria-label="Favori">★</button>${thb ? `<button class="ib tgb thb" data-a="thsheet" title="Ranger la carte dans un thème" aria-label="Thèmes">${IC.book}</button>` : `<button class="ib tgb" data-a="tagsheet" title="Chercher ou créer une étiquette" aria-label="Étiquettes">${IC.tag}</button>`}</div>`,
          tags: `<div class="ftags trow fb" style="--tn:${FB.tn}">${AU.ok}${ficheTags(e, AU.prop, false, AU.alt)}</div>`,
          style: `<section class="fstyle">
        ${hasImg(e) ? ficheImgCtl(e, cs) : ""}
        <div class="strip">${[["", "Par défaut"]].concat(Object.entries(FINS)).map(([v, l]) => `<button class="chip fp${v ? " fp-" + v : ""}${(cs.fin || "") === v ? " on" : ""}" data-a="csfin" data-v="${v}">${v ? l : "Par défaut · " + FINS[finOf(r)]}</button>`).join("")}</div>
      </section>`,
          mkt: `<button class="finfo${open ? " open" : ""}${H ? " hh" : ""}" data-a="info" aria-expanded="${open}">${H ? sparkSVG(H) : ""}
        <span class="fl"><small>Prix</small>${pAt ? dshort(pAt) : "jamais"}</span>
        <span class="fc"><b>${p[r] ? nf(p[r].avg) + " W" : p._checked ? "Aucune vente" : pm ? "—" : "— touche ₩"}${H ? trendOf(H) : ""}</b><small>prix moyen ${RN[r].toLowerCase()} ${open ? "▴" : "▾"}</small></span>
        <span class="fr"><small>${og ? esc(og.l) : "Obtenue"}</small>${dshort(e.obtained_at)}</span>
      </button>
      ${open ? `<div class="fmore">
        ${(() => { const k = dkey(e), cp = all().filter(x => dkey(x) === k), tot = cp.reduce((n, x) => n + (x.count || 1), 0), o = cp.filter(x => x.id !== e.id); return `<div><span>Exemplaires</span><b>${tot}${o.length ? `<button class="lnk" data-a="fiche" data-id="${o[0].id}" aria-label="Voir l'autre exemplaire">voir ›</button>` : ""}</b></div>`; })()}
        <div class="pmx"><span>Min${H ? " · " + HV.length + " sem." : ""}</span><b>${H ? nf(Math.min(...HV)) + " W" : "—"}</b><em>−</em></div>
        <div><span>Qualité</span><b>${c.q_score == null ? "—" : Math.round(c.q_score)}${qt ? ` <i class="bdg bt-${qt}">${IC.q}<b>${qt}</b></i>` : ""}</b></div>
        <div><span>Identifiant</span><b class="uid">${esc(String(e.id).slice(0, 8))}</b></div>
        <div class="pmx"><span>Max</span><b>${H ? nf(Math.max(...HV)) + " W" : "—"}</b><em>+</em></div>
        <div><span>Vues/mois</span><b>${nf(c.pageviews)}${vt ? ` <i class="bdg bt-${vt}">${IC.v}<b>${vt}</b></i>` : ""}</b></div>
        ${rows.map(([k, x]) => `<div><span>Prix ${RN[k].toLowerCase()}</span><b>${nf(x.avg)} W</b></div>`).join("")}
        ${og && og.p != null ? `<div><span>Achat</span><b>${nf(og.p)} W${p[r] ? ` <small class="${p[r].avg >= og.p ? "up" : "dn"}">${p[r].avg >= og.p ? "+" : "−"}${nf(Math.abs(p[r].avg - og.p))}</small>` : ""}</b></div>` : ""}
        ${SL && SL.length ? `<div class="fsl"><span>Dernières ventes</span><div class="fsales">${salesHTML(SL)}</div></div>` : ""}
      </div>` : ""}`
        };
        const V = { // versions en colonne, à côté de la carte
          tags: () => `<div class="fcol${FB.tn > 1 ? " c2" : ""}">${AU.ok}<div class="ftags">${ficheTags(e, AU.prop, FB.tn > 1, AU.alt)}</div></div>`,
          acts: () => B.acts.replace('class="facts fb"', 'class="facts fv"'),
          style: () => B.style.replace('class="fstyle"', 'class="fstyle fv"')
        };
        const show = FB.order.filter(k => !FB.hide.has(k)), vs = show.filter(k => FB.vert.has(k) && V[k]);
        return `<div class="fmain"><div class="fcard"><div class="fcw">${card(e, false)}</div></div>${vs.map(k => V[k]()).join("")}</div>` + show.filter(k => !vs.includes(k)).map(k => B[k]).join("");
      })()}
      <nav class="fbar"><button data-a="nav" data-d="-1" ${i <= 0 ? "disabled" : ""} aria-label="Carte précédente">‹</button>
        <button class="back" data-a="${pm ? "packquit" : "fichex"}">${pm ? "Collection" : qMode ? "Quitter la file" : "Retour"} <small>${i + 1}/${L.length}</small></button>
        <button data-a="nav" data-d="1" ${i >= L.length - 1 ? "disabled" : ""} aria-label="Carte suivante">›</button></nav></div>`;
  }

