/* Prose « session invalide » : on recharge le planning, qui repasse par CAS
   (connexion automatique) et revient tout seul. */
if (/\/prose-etudiant\/invalidSession/.test(location.pathname)) {
  const CLE = "fac-auto-prose";
  if (Date.now() - Number(sessionStorage.getItem(CLE) || 0) > 30e3) {
    sessionStorage.setItem(CLE, String(Date.now()));
    location.replace("/prose-etudiant/protected/planning");
  }
}

/* Le bouton « Visualiser le planning » porte le lien direct du moment. L'université l'a changé en décembre 2026 et
   l'ancien répond « Utilisateur inconnu » : on retient celui-ci pour le raccourci de Nouvel onglet, et on y va tout
   de suite si c'est le raccourci qui a envoyé ici (fac-fond.js répond « suivre »). */
if (/\/prose-etudiant\/protected\//.test(location.pathname)) {
  const debut = Date.now();
  const VIDE = "fac-prose-vide";
  let vide = 0;
  const tic = setInterval(async () => {
    const lien = document.querySelector('a[href^="https://proseconsult.umontpellier.fr/direct/?data="]');
    if (lien) {
      clearInterval(tic);
      sessionStorage.removeItem(VIDE);
      const suivre = await chrome.runtime.sendMessage({ type: "proseLien", lien: lien.href }).catch(() => false);
      if (suivre) location.assign(lien.href);
      return;
    }
    // il arrive que le bouton reste sans lien (vu le 23/12) : recharger une fois suffit
    if (!vide && document.querySelector('a[target="_blank"][href=""]')) vide = Date.now();
    if (vide && Date.now() - vide > 10e3 && !sessionStorage.getItem(VIDE)) {
      clearInterval(tic);
      sessionStorage.setItem(VIDE, "1");
      location.reload();
    } else if (Date.now() - debut > 180e3) clearInterval(tic);
  }, 300);
}
