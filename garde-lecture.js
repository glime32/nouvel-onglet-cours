/* Vidéo YouTube montrée après un Ctrl+W (onglet-ferme.js) : elle ne part pas tant qu'on n'a
   pas cliqué ou tapé dans la page. Le temps de demander si l'onglet est gardé, toute lecture
   sans geste est retenue, puis relancée s'il ne l'est pas. */
(() => {
  let retenue = null;
  const stop = (e) => {
    if (navigator.userActivation.hasBeenActive || !(e.target instanceof HTMLMediaElement)) return;
    retenue = e.target;
    e.target.pause();
  };
  document.addEventListener("play", stop, true);
  chrome.runtime
    .sendMessage({ type: "ofGarde" })
    .then((garder) => {
      if (garder) return;
      document.removeEventListener("play", stop, true);
      if (retenue) retenue.play().catch(() => {});
    })
    .catch(() => document.removeEventListener("play", stop, true));
})();
