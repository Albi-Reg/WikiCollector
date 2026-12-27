// Maquette de WikiMasters pour tester WikiUI sans toucher au vrai site.
// Toutes les adresses de wiki-masters.com, de Supabase et des images sont servies ici, en local.
// Données fixes (aucune date « maintenant », aucun hasard) pour que deux passages donnent les mêmes images.

export const NOW = Date.parse("2026-12-21T12:00:00Z");
const RARS = ["C", "PC", "R", "SR", "UR", "L"];
const CATS = ["footballeur portugais", "commune de France", "espèce d'oiseau", "peintre italien", "page d'homonymie de Wikimédia", "film américain", "langue", "monument historique", "acteur français", "concept philosophique"];
const TITRES = ["Cristiano Ronaldo", "Chaville", "Mésange bleue", "Le Caravage", "Mercure", "Casablanca", "Basque", "Tour Eiffel", "Jean Gabin", "Ataraxie", "Liste des monuments historiques de Saint-Rémy-de-Provence", "Ré", "Imprimerie", "Gravure sur bois", "Typographie", "Johannes Gutenberg", "Letterpress", "Papier", "Encre", "Presse à bras"];
export const TAGS = [
  { id: "00000000-0000-4000-8000-0000000000a1", name: "Imprimerie 🖨", color: "#38bdf8" },
  { id: "00000000-0000-4000-8000-0000000000a2", name: "Lieux", color: "#a3e635" },
  { id: "00000000-0000-4000-8000-0000000000a3", name: "Personnes", color: "#f472b6" },
  { id: "00000000-0000-4000-8000-0000000000a4", name: "Fun Fact ?", color: "#fb923c" },
];
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const ME = "00000000-0000-4000-8000-00000000beef";

export const COLLECTION = Array.from({ length: +(process.env.CARTES || 40) }, (_, i) => {
  const rar = RARS[i % 6], noimg = i % 7 === 3;
  return {
    id: uid(1000 + i), user_id: ME, count: i % 9 === 0 ? 2 : 1, starred: i % 5 === 0, is_shiny: false,
    obtained_at: new Date(NOW - i * 86400e3 / 3).toISOString(), snapshot_rarity: rar,
    tags: TAGS.filter((t, k) => (i + k) % 4 === 0),
    card: {
      id: uid(5000 + (i % 37)), atk: 100 + i * 97 % 9900, def: 50 + i * 131 % 9900, rarity: rar, q_score: (i * 13) % 100,
      category: CATS[i % CATS.length], image_url: noimg ? null : `https://img.test/c${i % 8}.svg`, hide_image: false,
      pageviews: (i * 7919) % 250000, wikipedia_url: "https://fr.wikipedia.org/wiki/Test", wikipedia_title: TITRES[i % TITRES.length] + (i >= 20 ? " " + i : ""),
    },
  };
});

const PALS = [["#F5B544", "#C2410C"], ["#38bdf8", "#1e3a8a"], ["#a3e635", "#166534"], ["#f472b6", "#831843"], ["#fafafa", "#d4d4d4"], ["#111", "#444"], ["#c084fc", "#3b0764"], ["#fb923c", "#7c2d12"]];
const svg = n => { const [a, b] = PALS[n % 8]; return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${n % 2 ? 300 : 520}"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="200" cy="150" r="70" fill="#fff" opacity=".5"/></svg>`; };

// Feuille de base proche de celle du site (Tailwind « preflight ») : c'est contre elle que servent une partie des !important de WikiUI.
const PREFLIGHT = "*,::before,::after{box-sizing:border-box;border:0 solid #e5e7eb}html{line-height:1.5;-webkit-text-size-adjust:100%;font-family:ui-sans-serif,system-ui,sans-serif}body{margin:0;line-height:inherit}h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}a{color:inherit;text-decoration:inherit}b,strong{font-weight:bolder}button,input,optgroup,select,textarea{font-family:inherit;font-size:100%;font-weight:inherit;line-height:inherit;color:inherit;margin:0;padding:0}button,select{text-transform:none}button,[type=button],[type=reset],[type=submit]{-webkit-appearance:button;background-color:transparent;background-image:none}blockquote,dl,dd,h1,h2,h3,h4,h5,h6,hr,figure,p,pre{margin:0}ol,ul{list-style:none;margin:0;padding:0}input::placeholder,textarea::placeholder{opacity:1;color:#9ca3af}button,[role=button]{cursor:pointer}img,svg,video,canvas,audio,iframe,embed,object{display:block;vertical-align:middle}img,video{max-width:100%;height:auto}[hidden]{display:none}";
const PAGE = (path) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0b0d10"><title>WikiMasters (maquette)</title>
<style>${PREFLIGHT}</style><style>body{margin:0;background:#0b0d10;color:#ddd;font:15px system-ui}body>nav{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:space-around;padding:12px;background:#15181c}body>nav a{color:#ccc;text-decoration:none}
.pk{padding:70px 20px;text-align:center}.pk .cd{width:270px;height:420px;margin:20px auto;border-radius:14px;background:#222;position:relative}.pk .ig{height:150px;position:relative}.pk .st{position:absolute;right:8px;top:8px;padding:4px}.pk .tx{height:270px;background:#2b3440;border-radius:0 0 14px 14px}.pk .nv{display:flex;justify-content:center;gap:20px;margin:-8px 0 12px}.pk .nv button{width:44px;height:44px;padding:0;background:#2a2f36;border-radius:50%}
.pk button{padding:10px 18px;border-radius:10px;border:0}.pk .px{position:absolute;right:12px;top:14px;width:40px;height:40px;padding:0;background:#333;border-radius:50%}.pk p button{background:#2a2f36}
.enc{position:fixed;left:16px;right:16px;top:120px;padding:16px;border-radius:16px;background:#1b1f25}.enc button{padding:8px 10px;margin:3px;border-radius:8px;background:#2a2f36}.enc button.v{background:#14532d;color:#86efac}.enc input{width:90px;background:#111}</style></head>
<body><main>${path.startsWith("/pulls") ? `<div class="pk"><button class="px" aria-label="Fermer">✕</button><p class="ct">Carte 1 / 5</p><div class="cd"><div class="ig"><button class="st">☆</button></div><div class="tx"><h3>Paquet 1</h3></div></div><div class="nv"><button>‹</button><i>• • •</i><button>›</button></div><p><button class="nx">Encore 4 cartes</button></p></div>` : `<h1 style="padding:20px">Accueil</h1>`}</main>
<nav><a href="/">Accueil</a><a href="/pulls">Paquets</a><a href="/collection">Collection</a><a href="/profile">Profil</a></nav>
<script>
fetch("https://cyrxjeppjqsxxjayfrur.supabase.co/rest/v1/rpc/get_my_profile",{method:"POST",headers:{apikey:"anon-test",authorization:"Bearer test"}});
${path.startsWith("/pulls") ? `fetch("/api/packs/open",{method:"POST"});
/* révélation : window.carte(n) joue le rôle du site ; 0 = paquet terminé */
window.carte=n=>{const k=document.querySelector(".pk");k.querySelector(".ct").textContent=n?"Carte "+n+" / 5":"Paquet terminé";if(n){k.querySelector("h3").textContent="Paquet "+n;k.querySelector(".nx").textContent=n<5?"Encore "+(5-n)+" cartes":"Continuer"}};` : ""}
window.larg=w=>{document.querySelector(".pk .nx").style.cssText=w===0?"display:none":w?"width:"+w+"px;padding-left:0;padding-right:0;white-space:nowrap":""}; /* largeur du bouton du site, 0 = absent */
/* fenêtre « Mettre aux enchères » du site */
window.encheres=(t,r,px)=>{let d=document.querySelector(".enc");if(d)d.remove();if(!t)return;d=document.createElement("div");d.className="enc";d.innerHTML='<h2>Mettre aux enchères</h2><p>Un exemplaire sera mis en réserve.</p><p>Enchères actives : 5/5</p><div><b></b> <span>'+r+'</span><p>Marché · Peu commun 40 W</p></div><label>Mise de départ</label><button>−</button><input type="number" value="'+px+'"><button>＋</button><p>Durée</p><div class="du">'+["10 min","30 min","1 h","3 h","6 h","12 h"].map(x=>"<button"+(x==="6 h"?' class="v"':"")+">"+x+"</button>").join("")+'</div><button>Annuler</button><button disabled>Lancer l\\'enchère</button><p>Limite atteinte (5 enchères)</p>';d.querySelector("b").textContent=t;for(const b of d.querySelectorAll(".du button"))b.onclick=()=>{for(const x of d.querySelectorAll(".du button"))x.className=x===b?"v":""};document.body.appendChild(d)};
</script></body></html>`;

const PROFILE = [{ username: "Gab", cheat_strikes: 0, wikibidous_balance: 1234, packs_opened: 321, avatar_url: "https://img.test/c3.svg", banner_url: "https://img.test/c1.svg", banner_pos_x: 50, banner_pos_y: 40, banner_zoom: 1, user_id: ME, id: ME }];
const PACK = {
  cards: COLLECTION.slice(0, 5).map((e, k) => Object.assign({}, e.card, { id: uid(7000 + k), user_card_id: uid(9000 + k), wikipedia_title: "Paquet " + (k + 1) })),
  owned_copies: [],
};
const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

export async function installMaquette(ctx) {
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("wcx:essai")) { sessionStorage.setItem("wcx:essai", "1"); sessionStorage.setItem("wcx:coll", "1"); } } catch (_) {} }); // les essais ouvrent Ma collection d'office (0.51.1)
  await ctx.route(/^https:\/\/img\.test\//, r => r.fulfill({ contentType: "image/svg+xml", body: svg(+(/c(\d+)/.exec(r.request().url()) || [0, 0])[1]) }));
  await ctx.route(/supabase\.co\//, r => {
    const u = r.request().url();
    if (/get_my_profile|sync_profile_packs/.test(u)) return json(r, PROFILE);
    if (/\/tags\?/.test(u)) return json(r, TAGS);
    if (/user_cards\?select=id&/.test(u)) return json(r, /offset=0/.test(u) ? COLLECTION.map(e => ({ id: e.id })) : []);
    return json(r, []);
  });
  await ctx.route(/^https:\/\/www\.wiki-masters\.com\//, r => {
    const u = new URL(r.request().url());
    if (u.pathname === "/api/my-collection") return json(r, { collection: +u.searchParams.get("page") ? [] : COLLECTION });
    if (u.pathname === "/api/packs/open") return json(r, PACK);
    if (u.pathname === "/api/user-cards/bulk-discard") { const ids = JSON.parse(r.request().postData() || "{}").card_ids || []; return ids.length > 100 || process.env.RECYCLE_ERR ? json(r, { error: "Maximum 100 cartes par requête" }, 400) : json(r, { discarded_count: ids.length, balance: 1234 }); }
    if (u.pathname.startsWith("/api/")) return json(r, {});
    return r.fulfill({ contentType: "text/html", body: PAGE(u.pathname) });
  });
}
