/* Ancienne page de pause (avant 1.8.8, les sites en pause étaient remplacés par
   elle). Les onglets qui l'affichent encore retrouvent leur site, mais seulement
   quand ils sont à l'écran : pas de rechargement en masse en arrière-plan. Pendant
   un bloc de travail, le site revient sous son voile (voile.js). */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let cible = "";
  try {
    cible = decodeURIComponent(location.hash.slice(1));
  } catch {}
  const site = (() => {
    try {
      return new URL(cible).hostname.replace(/^www\./, "");
    } catch {
      return "Ce site";
    }
  })();

  function revenir() {
    if (!/^https?:/.test(cible)) $("p-info").textContent = "Tu peux fermer cet onglet.";
    else if (document.hidden) $("p-info").textContent = `${site} revient quand tu ouvres cet onglet.`;
    else location.replace(cible);
  }

  revenir();
  document.addEventListener("visibilitychange", revenir);
  $("p-retour").addEventListener("click", () => chrome.runtime.sendMessage({ type: "rouvrir", garder: true }));
})();
