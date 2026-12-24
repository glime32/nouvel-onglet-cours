/* Où passe le temps d'une recherche Startpage (« sa prend 500ans », 24/12) : durées seulement, dans le journal commun.
   Jamais la recherche, un mot de la page ni l'adresse. */
(() => {
  if (window !== top || !/^\/(sp|do)\/[a-z]*search/.test(location.pathname)) return;
  const visible = document.visibilityState === "visible";
  const ms = () => Math.round(performance.now());
  let contenu = null, dit = false;
  const rubrique = /[?&]cat=(web|images|video|news)\b/.exec(location.search)?.[1] || null;

  const dire = (page, fin) => {
    if (dit) return;
    dit = true;
    guet.disconnect();
    clearTimeout(limite);
    const n = performance.getEntriesByType("navigation")[0];
    const p = performance.getEntriesByName("first-contentful-paint")[0];
    journal.noter("startpage", {
      page, rubrique, visible, serveur_ms: Math.round(n?.responseStart || 0), recu_ms: Math.round(n?.responseEnd || 0),
      affichage_ms: p ? Math.round(p.startTime) : null, contenu_ms: contenu, fin_ms: fin,
    });
    journal.vider();
  };
  const voir = () => {
    if (document.querySelector("#anubis_challenge")) return;
    if (contenu === null && document.querySelector("header, main, form")) contenu = ms();
    if (document.querySelector(".result")) dire("resultats", ms());
  };
  const guet = new MutationObserver(voir);
  guet.observe(document, { childList: true, subtree: true });
  const limite = setTimeout(() => dire(document.querySelector("#anubis_challenge") ? "verification_longue" : "sans_resultat", ms()), 20000);

  // les vignettes : quand elles arrivent, et le temps que met chacune sur le réseau (« quand tu cherche dans image »)
  const vues = [];
  document.addEventListener("load", ({ target: i }) => {
    if (i.localName !== "img" || i.naturalWidth < 60) return;
    vues.push({ a: ms(), reseau: performance.getEntriesByName(i.currentSrc)[0]?.duration || 0, relais: /(^|\.)startpage\.com$/.test(new URL(i.currentSrc, location.href).hostname) });
  }, true);
  const vignettes = () => {
    clearTimeout(bilan);
    if (vues.length < 12) return;
    const r = vues.map((v) => v.reseau).filter(Boolean).sort((a, b) => a - b);
    journal.noter("startpage_vignettes", {
      rubrique, visible, nombre: vues.length, relais: vues.filter((v) => v.relais).length, premiere_ms: vues[0].a, douzieme_ms: vues[11].a, derniere_ms: vues.at(-1).a,
      reseau_milieu_ms: Math.round(r[r.length >> 1] || 0), reseau_pire_ms: Math.round(r.at(-1) || 0), attendues: [...document.images].filter((i) => !i.complete).length,
    });
    journal.vider();
    vues.length = 0;
  };
  const bilan = setTimeout(vignettes, 12000);
  addEventListener("pagehide", vignettes);
  addEventListener("pagehide", () => dire(document.querySelector("#anubis_challenge") ? "verification" : "quittee", ms()));
})();
