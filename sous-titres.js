/* Sous-titres allumés mais rien à l'écran : YouTube répond parfois par un texte vide. C'est de son côté : la même
   panne est signalée dans Brave et Firefox depuis novembre 2026 (brave-browser n° 61992).
   On le lui redemande par la commande « reload » de son lecteur, trois fois au plus. */
(() => {
  const autre = window.sousTitres;
  if (window !== top || (typeof autre === "function" && autre())) return;
  window.sousTitres = () => !!chrome.runtime?.id;

  const ATTENTES = [1500, 5000, 15000];
  let video = null;
  let essais = 0;
  let minuteur = 0;

  const enCours = () => location.pathname + (new URLSearchParams(location.search).get("v") || "");
  const allumes = () => document.querySelector(".ytp-subtitles-button")?.getAttribute("aria-pressed") === "true";

  function reponse(r) {
    if (video !== enCours()) {
      video = enCours();
      essais = 0;
    }
    clearTimeout(minuteur);
    const d = { essais, statut: r.responseStatus, octets: r.decodedBodySize, ms: Math.round(r.duration), preuve: new URL(r.name).searchParams.has("pot") };
    if (r.responseStatus !== 200) return journal.alerte("sous_titres_refuses", d);
    if (r.decodedBodySize > 0) {
      journal.noter("sous_titres_recus", d);
      essais = 0;
      return;
    }
    journal.alerte("sous_titres_vides", d);
    if (essais >= ATTENTES.length) return journal.alerte("sous_titres_abandon", { essais });
    minuteur = setTimeout(() => {
      if (!chrome.runtime?.id) return;
      if (video !== enCours() || !allumes()) return journal.noter("sous_titres_pas_relances", { cause: allumes() ? "autre vidéo" : "coupés" });
      essais++;
      journal.noter("sous_titres_relances", { essais });
      document.dispatchEvent(new Event("nouvel-onglet:sous-titres"));
    }, ATTENTES[essais]);
  }

  new PerformanceObserver((l) => {
    for (const r of l.getEntries()) if (r.name.includes("/api/timedtext")) reponse(r);
  }).observe({ type: "resource", buffered: true });
})();
