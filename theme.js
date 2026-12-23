// Couleurs et forme du thème du PC : la commande « couleur » écrit theme-glime.css, la page le relit
// quand elle reprend la main, puis trente secondes, le temps que le changement finisse.
(() => {
  const lien = document.getElementById("theme");
  let vu = null, minuteur = 0;
  const forme = () => { document.documentElement.dataset.forme = getComputedStyle(document.documentElement).getPropertyValue("--forme").trim(); };
  async function relire() {
    const texte = await fetch("theme-glime.css", { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""), () => "");
    if (vu !== null && texte !== vu) lien.href = "theme-glime.css?" + Date.now();
    vu = texte;
  }
  function suivre() {
    clearInterval(minuteur);
    if (document.hidden) return;
    let n = 0;
    relire();
    minuteur = setInterval(() => { if (++n > 15) clearInterval(minuteur); else relire(); }, 2000);
  }
  lien.addEventListener("load", forme);
  forme();
  document.addEventListener("visibilitychange", suivre);
  addEventListener("focus", suivre);
  suivre();
})();
