// Page qui se dit sombre, ou qui interdit l'assombrissement, mais dont le fond est clair : Helium la laisse blanche.
// On lui retire cette annonce et l'assombrissement d'Helium (enable-force-dark) s'en charge. Les autres pages : une lecture, puis rien.
(() => {
  const racine = document.documentElement;
  if (document.contentType !== "text/html" || !racine) return;

  const clair = (couleur) => {
    const [r, v, b, a = 1] = (couleur.match(/^rgba?\((.*)\)$/)?.[1] || "").split(/[ ,/]+/).map(Number);
    return a < 0.9 || Number.isNaN(b ?? NaN) ? null : (0.2126 * r + 0.7152 * v + 0.0722 * b) / 255 > 0.8;
  };

  // null : photo, vidéo ou dessin, on ne sait pas
  const fondEn = (x, y) => {
    for (let e = document.elementFromPoint(innerWidth * x, innerHeight * y); e; e = e.parentElement) {
      if (/^(img|video|canvas|picture|iframe|embed|object|svg)$/i.test(e.localName)) return null;
      const s = getComputedStyle(e);
      if (s.backgroundImage !== "none") return null;
      const c = clair(s.backgroundColor);
      if (c !== null) return c;
    }
    // le fond de <body> couvre toute la fenêtre quand <html> n'en a pas
    return document.body ? clair(getComputedStyle(document.body).backgroundColor) === true : false;
  };

  const regarder = () => {
    if (getComputedStyle(racine).filter !== "none") return; // déjà inversée par Étude (Desmos, GeoGebra)
    const dit = getComputedStyle(racine).colorScheme;
    const meta = document.querySelector("meta[name=color-scheme i]");
    const annonce = dit === "normal" ? meta?.content || "" : dit;
    if (!/dark|only/i.test(annonce)) return;
    const points = [[0.5, 0.15], [0.04, 0.5], [0.5, 0.5], [0.96, 0.5], [0.5, 0.9]].map(([x, y]) => fondEn(x, y));
    if (points.filter((c) => c === true).length < 3) return;
    racine.style.setProperty("color-scheme", "light", "important");
    // la toile derrière la page suit la balise <meta> lue au départ, pas <html> : on la peint nous-mêmes
    if (meta && [racine, document.body].some((e) => clair(getComputedStyle(e).backgroundColor))) {
      racine.style.setProperty("background", "#000", "important");
      document.body.style.setProperty("background-color", "transparent", "important");
    }
  };

  if (document.readyState === "loading") addEventListener("DOMContentLoaded", regarder, { once: true });
  else regarder();
  addEventListener("load", regarder, { once: true });
})();
