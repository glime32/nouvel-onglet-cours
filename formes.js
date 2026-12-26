// Forme de l'écran des raccourcis : cartes gravées (au départ), horloge ou portes en arche.
// Le choix se fait dans le menu de l'icône (youtube.js) et vit dans localStorage, lu avant le premier affichage ; vide : la page d'avant.
// Les ornements ne sortent qu'avec un thème dont --forme vaut « astrolabe » ; les autres thèmes restent sobres.
(() => {
  const CLE = "forme-page";
  const FORMES = ["cartes", "horloge", "arches"];
  const racine = document.documentElement;
  const ecran = document.getElementById("ecran-raccourcis");
  const corps = ecran.querySelector(".top__body");
  const revision = document.getElementById("revision");
  const pdfq = document.getElementById("pdfq");
  const outils = window.NOUVEL_ONGLET_OUTILS;
  if (!outils) return;
  const assezGrand = matchMedia("(min-width: 1200px) and (min-height: 600px)");

  // Icônes de Tabler (licence MIT, tabler.io/icons). Un raccourci absent d'ici garde l'icône de son site.
  const TRAITS = {
    Mail: "M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10M3 7l9 6l9 -6",
    Keep: "M13 20l7 -7M13 20v-6a1 1 0 0 1 1 -1h6v-7a2 2 0 0 0 -2 -2h-12a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7",
    YouTube: "M2 8a4 4 0 0 1 4 -4h12a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-12a4 4 0 0 1 -4 -4v-8M10 9l5 3l-5 3l0 -6",
    Gemini: "M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6",
    Claude: "M12 12l8 -4.5M12 12v9M12 12l-8 -4.5M12 12l8 4.5M12 3v9M12 12l-8 4.5",
    Échecs: "M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8M9 3l1 3l-3.491 2.148a1 1 0 0 0 .524 1.852h2.967l-2.073 6h7.961l.112 -5c0 -3 -1.09 -5.983 -4 -7c-1.94 -.678 -2.94 -1.011 -3 -1",
    SoundCloud: "M17 11h1c1.38 0 3 1.274 3 3c0 1.657 -1.5 3 -3 3l-6 0v-10c3 0 4.5 1.5 5 4M9 8l0 9M6 17l0 -7M3 16l0 -2",
    Anime: "M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12M8 4l0 16M16 4l0 16M4 8l4 0M4 16l4 0M4 12l16 0M16 8l4 0M16 16l4 0",
    Étudier: "M22 9l-10 -4l-10 4l10 4l10 -4v6M6 10.6v5.4a6 3 0 0 0 12 0v-5.4",
    Continuer: "M7 4v16l13 -8l-13 -8",
    Arrêter: "M5 7a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2l0 -10",
    Coordination: "M5 4h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1M5 16h4a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1M15 12h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1M15 4h4a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1",
    Chercher: "M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M21 21l-6 -6"
  };

  let forme = null;
  let minuteur = 0;
  let pieces = null;

  const svg = (l, h, s, attributs = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l} ${h}" ${attributs}>${s}</svg>`;
  const image = (l, h, s) => `url("data:image/svg+xml,${encodeURIComponent(svg(l, h, s, `width="${l}" height="${h}" preserveAspectRatio="none"`))}")`;

  function calque(parent, classe) {
    const d = outils.el("div", classe);
    d.setAttribute("aria-hidden", "true");
    parent.prepend(d);
    return d;
  }

  function couleurs() {
    const style = getComputedStyle(racine);
    const v = (nom) => style.getPropertyValue(nom).trim();
    const or = v("--violet-hi");
    const silver = v("--forme") === "astrolabe";
    return {
      silver, or, clair: v("--aqua"), texte2: v("--texte2") || "#8c8c91",
      laiton: silver ? `color-mix(in srgb, ${or} 55%, #000)` : v("--trait") || "#2a2a2e",
      plein: "#080706", email: "#24427C", email2: "#6E93C4", email3: "#13233F", soleil: "#D4694A"
    };
  }

  /* ---------- Cadres et filets, donnés à formes.css comme des images ---------- */
  function filet(l, C) {
    const boucle = (s) => ruban(volute(14, 8, 0, 32, -.01 * s, -.7 * s, 1.7), .8, 2, .7, 1.3);
    return `<g fill="${C.or}" transform="translate(0 6)"><rect y="7.6" width="${l - 32}" height=".9"/><g transform="translate(${l - 48} 0)">${boucle(1)}${boucle(-1)}</g>${losange(4, 8, 4, 2.4)}${losange(l - 3, 8, 3, 3)}</g>`;
  }
  function carte(C) {
    const coins = [[12, 12], [68, 12], [12, 68], [68, 68]].map(([x, y]) => etoile(x, y, 11, 8, C.clair, C.or, .16, .5)).join("");
    return `<rect x="12.5" y="12.5" width="55" height="55" fill="${C.plein}" stroke="${C.or}"/><path d="M24 16.5H56A7.5 7.5 0 0 0 63.5 24V56A7.5 7.5 0 0 0 56 63.5H24A7.5 7.5 0 0 0 16.5 56V24A7.5 7.5 0 0 0 24 16.5Z" fill="none" stroke="${C.laiton}"/>${coins}`;
  }
  function medaillon(C) {
    return `<g transform="translate(0 8)"><circle cx="34" cy="34" r="32" fill="${C.plein}" stroke="${C.or}"/>${cercle(34, 34, 28, C.laiton)}${etoile(34, 1, 7, 8, C.clair, C.or, .16, .5)}</g>`;
  }
  function porte(C) {
    const l = 164, h = 430, m = l / 2;
    const arche = (e, c, trait, fond) => `<path d="M${e} ${h - e}V${m}A${m - e} ${m - e} 0 0 1 ${l - e} ${m}V${h - e}Z" fill="${fond}" stroke="${c}" stroke-width="${trait}"/>`;
    let rayons = "";
    for (let j = 0; j < 9; j++) {
      const a = Math.PI + j * Math.PI / 8;
      rayons += `M${pol(m, m, 34, a).map(f1)}L${pol(m, m, m - 11, a).map(f1)}`;
    }
    return `<g transform="translate(8 22)">${arche(.5, C.or, 1.2, C.plein)}${arche(7, C.laiton, 1, "none")}<path d="${rayons}M7 ${m}H${l - 7}M7 ${h - 92}H${l - 7}" stroke="${C.laiton}"/><path d="M${m - 34} ${m}A34 34 0 0 1 ${m + 34} ${m}Z" fill="${C.plein}" stroke="${C.or}"/>${etoile(m, 0, 20, 8, C.clair, C.or, .14, .5)}<g fill="${C.or}">${losange(.5, h, 5)}${losange(l - .5, h, 5)}${losange(m, h - 92, 4)}</g>${cercle(m, 212, 52, C.or, 1.1)}${cercle(m, 212, 46, C.laiton, .8)}${graduations(m, 212, 52, 58, 24, C.laiton, .9)}</g>`;
  }
  function plaque(C) {
    const l = 340, h = 74, m = h / 2;
    const bord = (o, fond, c) => `<path d="M${o + 1} ${m}L${20 + o * .6} ${o + .5}H${l - 20 - o * .6}L${l - o - 1} ${m}L${l - 20 - o * .6} ${h - o - .5}H${20 + o * .6}Z" fill="${fond}" stroke="${c}"/>`;
    return `<g transform="translate(4 0)">${bord(0, C.plein, C.or)}${bord(5, "none", C.laiton)}<g fill="${C.clair}">${losange(1, m, 4)}${losange(l - 1, m, 4)}</g></g>`;
  }

  /* ---------- Décors ---------- */
  // L'astrolabe des thèmes unis : la couleur sur les traits, un croissant sombre, chiffres gris
  function sobre(C) {
    const noir = getComputedStyle(racine).getPropertyValue("--black").trim();
    const part = (n) => `color-mix(in srgb, ${C.or} ${n}%, ${noir})`;
    return { ...C, or: part(75), clair: C.texte2, chiffres: C.texte2, lune: part(28), fond: noir, email: part(20), email2: part(75), email3: noir, soleil: C.or };
  }
  function fond(C) {
    if (!C.silver && forme !== "cartes") return "";
    let s, devant = "";
    if (forme === "cartes") {
      s = C.silver ? poussiere(1600, 1000, 60, C.or, 11) : "";
      const A = C.silver ? C : sobre(C);
      // entier en hauteur : sur un écran large, le croissant montait sous la date
      const p = piecesAstrolabe(1500, 520, 430, A);
      // deux groupes par pièce : celui du dehors pour la marche lente et le raccourci visé, celui du dedans pour l'élan
      const groupe = ({ nom, dents, x, y, s }) => {
        const centre = `style="transform-origin:${f1(x)}px ${f1(y)}px"`;
        return `<g data-piece="${nom}" data-dents="${dents}" ${centre}><g ${centre}>${s}</g></g>`;
      };
      const cercles = [480, 540, 546, 660].map((r, i) => cercle(1500, 520, r, A.laiton, i === 1 ? 1.4 : .8, .6)).join("");
      const survol = mouvement ? `<circle data-survol="" cx="${f1(p.x)}" cy="520" r="370" fill="none" pointer-events="all"/>` : "";
      devant = svg(1600, 1000, p.roues.map(groupe).join("") + p.socle + (mouvement ? p.repere : "") + cercles + p.anneaux.map(groupe).join("") + survol, 'preserveAspectRatio="xMaxYMid meet"');
    } else if (forme === "horloge") {
      s = poussiere(1600, 1000, 70, C.or, 23, (x, y) => Math.hypot(x - 800, y - 500) > 450) + engrenage(210, 800, 250, 34, C.laiton, .3) + engrenage(1420, 210, 210, 30, C.laiton, .3) + engrenage(1470, 860, 130, 24, C.laiton, .24);
    } else {
      s = poussiere(1600, 1000, 60, C.or, 31, (x, y) => y < 190 || y > 860);
    }
    return svg(1600, 1000, s, 'preserveAspectRatio="xMidYMid slice"') + devant;
  }

  /* ---------- Mouvement de l'astrolabe (cours.js, astrolabe: true) ---------- */
  // Les rouages tournent toujours, lentement ; le cadran va au raccourci visé ; la souris sur l'astrolabe lance tout, et il ralentit seul.
  // Toujours « transform » : la carte graphique le tourne seule. La propriété « rotate », elle, fait redessiner le SVG à chaque image.
  const mouvement = self.NOUVEL_ONGLET.astrolabe === true;
  const calme = matchMedia("(prefers-reduced-motion: reduce)");
  const DOUX = "cubic-bezier(.2, .75, .2, 1)";
  const TOUR = 240e3, VITE = 14;
  // L'élan suit ressort() du plugin Astrolabe (MenuNavigation.java) : 1 + (c + 1)(t - 1)³ + c(t - 1)², que cette courbe de Bézier donne exactement.
  // En jeu, c = 1,6 pour quatre crans. Ici, c = 0,33 pour quatre tours : le même recul à l'arrivée, 4 degrés.
  const TOURS = 4, DUREE = 3500, RESSORT = "cubic-bezier(.3333, 1.11, .6667, 1)";
  const tourne = (a) => `rotate(${a}deg)`;
  let batterie = null, rouages = [], allure = 1, rampe = 0, angle = 0, visee = null, tours = 0, elan = [];
  const immobile = () => calme.matches || !!batterie && !batterie.charging && batterie.level <= .2;

  function lancer() {
    rouages.forEach((a) => a.cancel());
    rouages = [];
    visee?.cancel();
    elan.forEach((a) => a.cancel());
    visee = null;
    elan = [];
    tours = 0;
    clearInterval(rampe);
    allure = 1;
    pieces.heures.style.transform = tourne(angle);
    for (const g of Object.values(pieces)) g.firstChild.style.transform = "";
    if (immobile()) return;
    for (const g of [pieces.heures, ...Object.values(pieces).map((g) => g.firstChild)]) g.style.willChange = "transform";
    // 30 pas par seconde, moins d'un demi-pixel chacun : l'écran n'est pas redessiné 120 fois pour rien
    rouages = Object.values(pieces).filter((g) => g !== pieces.heures).map((g) => {
      const dents = +g.dataset.dents, duration = TOUR * Math.abs(dents) / 60;
      return g.animate({ transform: [0, Math.sign(dents) * 360].map(tourne) }, { duration, iterations: Infinity, easing: `steps(${Math.round(duration * .03)})` });
    });
  }
  function accelerer(but) {
    clearInterval(rampe);
    rampe = setInterval(() => {
      allure = Math.abs(but - allure) < 1 ? but : allure + (but - allure) * .55;
      for (const a of rouages) a.updatePlaybackRate(allure);
      if (allure === but) clearInterval(rampe);
    }, 70);
  }
  // L'angle se déduit de l'animation : demander son style à la page la ferait recalculer en plein survol.
  const enCours = (a, but) => a ? a.depart + (but - a.depart) * (a.effect.getComputedTiming().progress ?? 1) : but;
  function viser(a) {
    const rang = [...ecran.querySelectorAll(".shortcuts .swatch")].indexOf(a);
    if (rang < 0 || !rouages.length) return;
    const depart = enCours(visee, angle);
    visee?.cancel();
    angle = depart + ((270 - 30 * (rang + 1) - depart) % 360 + 540) % 360 - 180;
    pieces.heures.style.transform = tourne(angle);
    visee = Object.assign(pieces.heures.animate({ transform: [depart, angle].map(tourne) }, { duration: 600, easing: DOUX }), { depart });
    accelerer(VITE);
    setTimeout(accelerer, 300, 1);
  }
  // Repasser la souris relance depuis l'angle du moment, comme un cran de plus en jeu. Toujours un nombre entier de tours : le cadran garde son heure.
  function elancer() {
    if (!rouages.length) return;
    const depart = enCours(elan[0], tours);
    elan.forEach((a) => a.cancel());
    tours = Math.round(depart + TOURS);
    elan = Object.values(pieces).map(({ firstChild: g, dataset }) => {
      const transform = [depart, tours].map((n) => tourne(n * 360 * 60 / dataset.dents));
      g.style.transform = transform[1];
      return Object.assign(g.animate({ transform }, { duration: DUREE, easing: RESSORT }), { depart });
    });
  }

  function cadran(C) {
    const c = 450;
    let s = "";
    if (C.silver) {
      s = cercle(c, c, 432, C.laiton, .9) + pointilles(c, c, 446, 180, C.or, .9) + cercle(c, c, 420, C.or, 1.6) + cercle(c, c, 240, C.or, 1.2);
      for (let i = 0; i < 60; i++) {
        const u = Math.PI / 30, a = i * u + u * .1, b = a + u * .8;
        s += `<path fill="${i % 5 ? C.email : C.email2}" d="${chemin([pol(c, c, 206, a), pol(c, c, 230, a), pol(c, c, 230, b), pol(c, c, 206, b)])}Z"/>`;
      }
      s += cercle(c, c, 200, C.clair, 1.4) + graduations(c, c, 186, 197, 60, C.laiton, 1) + graduations(c, c, 178, 197, 12, C.clair, 1.8);
      for (let i = 0; i < 6; i++) s += cercle(...pol(c, c, 70, i * Math.PI / 3).map(f1), 70, C.laiton, .8, .6);
    } else {
      s = cercle(c, c, 200, C.laiton) + graduations(c, c, 190, 200, 12, C.texte2, 1.2);
    }
    const aiguille = (nom, l, e, teinte) => `<g data-aiguille="${nom}">` + (C.silver
      ? `<path fill="${teinte}" d="M${c - e} ${c}L${c - e * .4} ${c - l * .55}L${c - e * 1.6} ${c - l * .66}L${c} ${c - l}L${c + e * 1.6} ${c - l * .66}L${c + e * .4} ${c - l * .55}L${c + e} ${c}Z"/>`
      : `<path stroke="${teinte}" stroke-width="${e * .7}" stroke-linecap="round" d="M${c} ${c}V${c - l}"/>`) + "</g>";
    s += aiguille("heures", 104, 5, C.clair) + aiguille("minutes", 160, 4, C.silver ? C.clair : C.or);
    s += C.silver ? etoile(c, c, 20, 8, C.clair, C.or) : `<circle cx="${c}" cy="${c}" r="4" fill="${C.or}"/>`;
    return svg(900, 900, s);
  }

  function heure() {
    clearTimeout(minuteur);
    if (forme !== "horloge" || document.hidden) return;
    const t = new Date();
    const angles = { heures: (t.getHours() % 12) * 30 + t.getMinutes() / 2, minutes: t.getMinutes() * 6 };
    corps.querySelectorAll("[data-aiguille]").forEach((g) => g.setAttribute("transform", `rotate(${angles[g.dataset.aiguille]} 450 450)`));
    minuteur = setTimeout(heure, 60050 - t % 60000);
  }

  /* ---------- Raccourcis ---------- */
  function habiller() {
    if (!forme) return;
    for (const a of ecran.querySelectorAll(".shortcuts .swatch")) {
      const trait = TRAITS[a.querySelector(".swatch__name").textContent];
      const tuile = a.querySelector(".swatch__tile");
      if (trait && !tuile.querySelector(".forme-ic")) tuile.insertAdjacentHTML("beforeend", svg(24, 24, `<path d="${trait}"/>`, 'class="forme-ic"'));
    }
    if (forme !== "horloge") return;
    // « Arrêter » va au milieu du cadran : les autres gardent leur heure pendant une séance
    const places = [...ecran.querySelectorAll(".shortcuts > li")].filter((li) => !li.querySelector(".swatch--arret"));
    places.forEach((li, i) => li.style.setProperty("--a", (i * 360) / Math.max(12, places.length) + "deg"));
  }

  function chercher() {
    document.getElementById("forme-plus")?.remove();
    if (forme !== "horloge" || pdfq.hidden) return;
    const ul = outils.el("ul", "shortcuts");
    ul.id = "forme-plus";
    ul.append(outils.swatch({ titre: "Chercher" }, "bleu", "", "swatch--big", 11, () => pdfq.querySelector("input").focus()));
    revision.after(ul);
  }

  function dessiner() {
    ecran.querySelectorAll(".forme-fond, .forme-cadran").forEach((d) => d.remove());
    if (!forme) return;
    const C = couleurs();
    const pose = (nom, valeur) => (C.silver ? racine.style.setProperty(nom, valeur()) : racine.style.removeProperty(nom));
    racine.style.setProperty("--laiton", C.laiton);
    pose("--filet", () => image(170, 28, filet(170, C)));
    pose("--filet-long", () => image(330, 28, filet(330, C)));
    pose("--carte", () => image(80, 80, carte(C)));
    pose("--medaillon", () => image(68, 76, medaillon(C)));
    pose("--porte", () => image(180, 460, porte(C)));
    pose("--plaque", () => image(348, 74, plaque(C)));
    const decor = calque(ecran, "forme-fond");
    decor.innerHTML = fond(C);
    const groupes = mouvement ? [...decor.querySelectorAll("[data-piece]")] : [];
    pieces = groupes.length ? Object.fromEntries(groupes.map((g) => [g.dataset.piece, g])) : null;
    decor.querySelector("[data-survol]")?.addEventListener("pointerenter", elancer);
    if (pieces && ouvert) lancer();
    if (forme === "horloge") calque(corps, "forme-cadran").innerHTML = cadran(C);
    heure();
  }

  // Deux images après le premier affichage : l'ouverture de l'onglet n'attend jamais le mouvement.
  let ouvert = false;
  if (mouvement) {
    const relancer = () => { if (pieces) lancer(); };
    requestAnimationFrame(() => requestAnimationFrame(async () => {
      batterie = await navigator.getBattery?.().catch(() => null);
      ouvert = true;
      relancer();
      let arret = immobile();
      const verifier = () => { if (arret !== immobile()) { arret = !arret; relancer(); } };
      for (const quoi of ["levelchange", "chargingchange"]) batterie?.addEventListener(quoi, verifier);
      calme.addEventListener("change", verifier);
    }));
    for (const quoi of ["pointerover", "focusin"])
      ecran.addEventListener(quoi, (e) => { const a = e.target.closest(".shortcuts .swatch"); if (a && !a.contains(e.relatedTarget) && pieces && ouvert) viser(a); });
  }

  function appliquer() {
    const voulue = localStorage.getItem(CLE) ?? "cartes";
    forme = assezGrand.matches && FORMES.includes(voulue) ? voulue : null;
    if (forme) racine.dataset.page = forme;
    else delete racine.dataset.page;
    chercher();
    habiller();
    dessiner();
  }

  appliquer();
  addEventListener("storage", (e) => { if (e.key === CLE) appliquer(); });
  assezGrand.addEventListener("change", appliquer);
  document.addEventListener("visibilitychange", heure);
  document.getElementById("theme").addEventListener("load", dessiner);
  new MutationObserver(habiller).observe(revision, { childList: true });
  new MutationObserver(() => { chercher(); habiller(); }).observe(pdfq, { attributeFilter: ["hidden"] });
})();
