/* Sous-titres de YouTube qui ne s'affichent pas : note seulement ce que YouTube répond (journal commun).
   Une réponse vide avec la preuve « pot » est une panne de son côté, signalée aussi dans Brave et Firefox depuis
   novembre 2026 (brave-browser n° 61992). Mesuré le 23/12 : après deux réponses vides, son lecteur ne redemande plus
   rien, ni par sa commande « reload », ni par le bouton CC, ni en changeant de langue. Seul F5 relance. */
(() => {
  const autre = window.sousTitres;
  if (window !== top || (typeof autre === "function" && autre())) return;
  window.sousTitres = () => !!chrome.runtime?.id;

  new PerformanceObserver((l) => {
    for (const r of l.getEntries()) {
      if (!r.name.includes("/api/timedtext")) continue;
      const vide = r.responseStatus !== 200 || !r.decodedBodySize;
      journal[vide ? "alerte" : "noter"](vide ? "sous_titres_vides" : "sous_titres_recus", {
        statut: r.responseStatus,
        octets: r.decodedBodySize,
        ms: Math.round(r.duration),
        preuve: new URL(r.name).searchParams.has("pot"),
      });
    }
  }).observe({ type: "resource", buffered: true });
})();
