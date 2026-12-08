// Keep dans un onglet : les notes Menthe (idées pour Claude) sont cachées sur l'accueil (#home),
// un bouton les montre ou les recache. Tout passe par une feuille CSS fixe : les cartes Menthe
// (classe de couleur nllRtd-h1U9Be-hxXJme) disparaissent, les autres sont rangées en colonnes CSS
// au lieu de la grille de Keep, qui ne referme pas les trous. Keep ne charge la suite qu'en
// défilant jusqu'au bas de SA grille : la grille courte défile dans un panneau fixe, et la page
// derrière reste au bas d'un espace de la hauteur de la sienne. Ses cartes s'animent à chaque
// déplacement (0,2 s) : animations coupées le temps de basculer, sinon elles se rangent une à une.
// Jamais dans la fenêtre Keep rapide (appli), jamais dans une recherche (#search/color%3DGREEN,
// que lit keep-claude). Un script de Claude écrit data-menthe-voir sur <html> pour tout voir.
(() => {
  if (matchMedia("(display-mode: standalone)").matches) return;
  const BOITE = ".notes-container :not(.h1U9Be-xhiy4):has(> .IZ65Hb-n0tgWb)";
  const CARTE = `${BOITE} > .IZ65Hb-n0tgWb`;
  const MENTHE = `${CARTE}:has(> .nllRtd-h1U9Be-hxXJme)`;
  const html = document.documentElement;
  let montrer = false, prevu = false;

  const style = document.createElement("style");
  style.textContent = `
html.menthe-cachee { overflow: hidden !important; }
html.menthe-cachee body::after { content: ""; display: block; height: var(--mp-espace, 0px); }
html.menthe-cachee .notes-container { position: fixed !important; top: 64px !important; left: 0 !important;
  right: 0 !important; bottom: 0 !important; overflow-y: auto !important; }
html.menthe-cachee ${BOITE} { height: auto !important; columns: 240px; column-gap: 16px; }
html.menthe-cachee ${BOITE} > :not(.IZ65Hb-n0tgWb), html.menthe-cachee ${MENTHE} { display: none !important; }
html.menthe-cachee ${CARTE} { position: relative !important; transform: none !important; width: 240px;
  margin: 0 0 16px !important; break-inside: avoid; }
html.menthe-cachee ${CARTE}, html.menthe-bascule ${CARTE} { transition: none !important; }
#menthe-bouton { position: fixed; right: 24px; bottom: 24px; z-index: 9999; padding: 10px 18px;
  border-radius: 999px; border: 1px solid #8a2fc0; background: #61008A; color: #fff;
  font: 500 14px/1.2 "Google Sans", Roboto, sans-serif; cursor: pointer; box-shadow: 0 2px 10px #0008; }
#menthe-bouton:hover { background: #7a10a8; }
#menthe-bouton[hidden] { display: none; }`;
  const bouton = document.createElement("button");
  bouton.id = "menthe-bouton";
  bouton.hidden = true;
  bouton.addEventListener("click", () => {
    montrer = !montrer;
    basculer();
  });

  const accueil = () => ["", "#", "#home"].includes(location.hash);
  const actif = () => accueil() && !montrer && !html.hasAttribute("data-menthe-voir");

  function basculer() {
    if (!style.isConnected) document.head.append(style);
    if (!bouton.isConnected && document.body) document.body.append(bouton);
    const a = actif();
    if (html.classList.contains("menthe-cachee") !== a) {
      html.classList.add("menthe-bascule");
      html.classList.toggle("menthe-cachee", a);
      if (!a) document.scrollingElement.scrollTop = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove("menthe-bascule")));
    }
    bouton.hidden = !accueil() || html.hasAttribute("data-menthe-voir");
    suivre();
  }

  // après chaque lot de notes chargé par Keep : le compte du bouton, et la page remise en bas
  function suivre() {
    prevu = false;
    const libelle = actif() ? `Afficher les notes Menthe (${document.querySelectorAll(MENTHE).length})` : "Cacher les notes Menthe";
    if (bouton.textContent !== libelle) bouton.textContent = libelle;
    if (!actif()) return;
    const espace = Math.round((parseFloat(document.querySelector(BOITE)?.style.height) || 0) + 2 * innerHeight) + "px";
    if (html.style.getPropertyValue("--mp-espace") !== espace) html.style.setProperty("--mp-espace", espace);
    requestAnimationFrame(() => {
      const sc = document.scrollingElement;
      if (sc.scrollTop < sc.scrollHeight - sc.clientHeight - 2) sc.scrollTop = sc.scrollHeight;
    });
  }

  new MutationObserver(() => {
    if (prevu) return;
    prevu = true;
    setTimeout(suivre, 250);
  }).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(basculer).observe(html, { attributes: true, attributeFilter: ["data-menthe-voir"] });
  addEventListener("hashchange", basculer);
  basculer();
})();
