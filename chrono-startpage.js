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

  // ce qui retient l'affichage : images longues, et fichiers que la page attend avant de dessiner (« toute noire », 24/12)
  const images = [];
  // Chromium ne nomme pas les scripts d'extension : un battement qui saute dit que le fil était occupé, sinon la page attendait
  const occupe = [];
  let battu = performance.now();
  const coeur = setInterval(() => {
    const n = performance.now();
    if (n - battu > 100) occupe.push([battu, n]);
    battu = n;
  }, 50);
  const origine = (u) => (u.startsWith("chrome-extension:") ? "extension" : /^https:\/\/([^/]*\.)?startpage\.com\//.test(u) ? "page" : "autre");
  const garder = (e) => {
    const script = { page: 0, extension: 0, autre: 0 };
    const style = e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0;
    let force = 0;
    for (const s of e.scripts) {
      script[origine(s.sourceURL)] += s.duration;
      force += s.forcedStyleAndLayoutDuration;
    }
    images.push({ debut: e.startTime, duree: e.duration, style, style_force: force, ...script, reste: Math.max(0, e.duration - style - script.page - script.extension - script.autre) });
  };
  const loaf = new PerformanceObserver((l) => l.getEntries().forEach(garder));
  loaf.observe({ type: "long-animation-frame", buffered: true });
  const longues = () => {
    clearTimeout(fin);
    clearInterval(coeur);
    removeEventListener("pagehide", longues);
    loaf.takeRecords().forEach(garder);
    loaf.disconnect();
    const rond = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
    for (const i of images) i.occupe = occupe.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, i.debut + i.duree) - Math.max(a, i.debut)), 0);
    const p = performance.getEntriesByName("first-contentful-paint")[0];
    const avant = p?.startTime || performance.now();
    const fichiers = performance.getEntriesByType("resource").sort((a, b) => b.responseEnd - a.responseEnd);
    const bloquants = fichiers.filter((f) => f.renderBlockingStatus === "blocking");
    const polices = fichiers.filter((f) => /\.(woff2?|ttf|otf)(\?|$)/.test(f.name));
    journal.noter("startpage_images_longues", {
      rubrique, visible, nombre: images.length, total_ms: Math.round(images.reduce((t, i) => t + i.duree, 0)),
      occupe_avant_affichage_ms: Math.round(occupe.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, avant) - a), 0)),
      longues: images.sort((a, b) => b.duree - a.duree).slice(0, 8).map(rond),
      peinte_ms: Math.round(p?.paintTime || 0), a_l_ecran_ms: Math.round(p?.presentationTime || 0),
      bloquants: bloquants.length, bloquant_fin_ms: Math.round(bloquants[0]?.responseEnd || 0),
      bloquant_genre: bloquants[0]?.initiatorType || null, bloquant_origine: bloquants[0] ? origine(bloquants[0].name) : null,
      polices: polices.length, police_fin_ms: Math.round(polices[0]?.responseEnd || 0),
      balises: document.getElementsByTagName("*").length, texte_ko: Math.round((document.body?.textContent.length || 0) / 1024),
    });
    journal.vider();
  };
  const fin = setTimeout(longues, 20500);
  addEventListener("pagehide", longues);
})();
