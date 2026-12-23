/* Dans la page de YouTube, parce que son lecteur n'est pas joignable depuis l'extension. Voir sous-titres.js. */
document.addEventListener("nouvel-onglet:sous-titres", () => {
  document.getElementById("movie_player")?.setOption?.("captions", "reload", true);
});
