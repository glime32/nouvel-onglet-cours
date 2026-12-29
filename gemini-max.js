// Gemini : meilleur modèle et réflexion au maximum, une fois par nouvelle discussion.
// Ne lit que le menu du modèle, jamais les discussions ni leur liste.
(() => {
  const NEUVE = /^(\/u\/\d+)?\/(app|gem\/[^/]+)\/?$/;
  // du meilleur de Google AI Pro au suivant ; l'aide de Google écrit « Helium » pour Hydrogen
  const MODELES = [
    { nom: "Neon", entree: /\bNeon\s*$/, bouton: /Neon/ },
    { nom: "Hydrogen", entree: /\b(Hydrogen|Helium)\s*$/, bouton: /Hydrogen|Helium/ },
  ];
  const NIVEAU = /Niveau de réflexion|Thinking level/;
  const HAUTS = [/^\s*(Très élevé|Extra[ -]?high|Maximal)/i, /^\s*(Élevé|High)/];
  const HAUT = /Très élevé|Extra[ -]?high|Maximal|Élevé|High/i;
  const EPUISE = /limite|limit reached|réinitialis|resets/i;

  const $ = (s) => document.querySelector(s);
  const menu = () => $('[data-test-id="bard-mode-menu-button"]');
  const saisie = () => $("input-area-v2 .ql-editor");
  const ouvert = () => menu()?.getAttribute("aria-expanded") === "true";
  // la dernière : un menu qui se referme laisse un instant ses vieilles entrées
  const entree = (motif) => [...document.querySelectorAll("gem-menu-item")].findLast((e) => motif.test(e.textContent));
  const coche = (e) => e.getAttribute("aria-checked") === "true";
  const grise = (e) => e.getAttribute("aria-disabled") === "true" || e.hasAttribute("disabled") || EPUISE.test(e.textContent);
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // le bouton affiche le modèle et le niveau : « Neon Élevé »
  const affiche = (motif) => motif.test(menu()?.textContent ?? "");
  const bon = () => affiche(MODELES[0].bouton) && affiche(HAUT);

  let tour = 0, main = false, occupe = false, faite = null, clics = 0;

  const attendre = async (test, ms, pas = 16) => {
    const fin = Date.now() + ms;
    for (;;) {
      const r = test();
      if (r || Date.now() > fin) return r;
      await pause(pas);
    }
  };
  const manque = (quoi) => Object.assign(new Error(quoi), { quoi });

  const cacher = () => {
    if (!$("#gemini-max-style")) {
      const s = document.createElement("style");
      s.id = "gemini-max-style";
      s.textContent = `html.gemini-max .cdk-overlay-container, html.gemini-max .mat-mdc-menu-panel,
html.gemini-max [popover]:has(gem-menu-item) { opacity: 0 !important; pointer-events: none !important; transition: none !important; }`;
      document.documentElement.append(s);
    }
    document.documentElement.classList.add("gemini-max");
  };
  const montrer = () => document.documentElement.classList.remove("gemini-max");

  const fermer = async () => {
    if (await attendre(() => !ouvert(), 300)) return;
    menu()?.click();
    if (await attendre(() => !ouvert(), 600)) return;
    $(".cdk-overlay-backdrop")?.click();
  };

  const verifier = (mien) => {
    if (mien !== tour || main) throw manque("");
  };

  const ouvrir = async (mien, motif, quoi) => {
    // page tout juste chargée : un clic peut se perdre, on recommence dès que le menu tarde
    const fin = Date.now() + 10000;
    let depuis = 0, vides = 0;
    while (Date.now() < fin && vides < 3) {
      verifier(mien);
      const e = ouvert() && entree(motif);
      if (e) return e;
      const attente = Date.now() - depuis;
      if (ouvert() ? attente > 1500 : attente > 400) {
        if (ouvert()) vides++;
        menu()?.click();
        clics++;
        depuis = Date.now();
      }
      await pause(16);
    }
    throw manque(quoi);
  };

  const modele = async (mien) => {
    if (affiche(MODELES[0].bouton)) return { nom: MODELES[0].nom, epuises: [], change: false };
    const epuises = [];
    for (const m of MODELES) {
      let e = await ouvrir(mien, m.entree, m.nom);
      if (grise(e)) { epuises.push(m.nom); continue; }
      if (coche(e)) return { nom: m.nom, epuises, change: false };
      for (let i = 0; i < 3; i++) {
        e.click();
        if (await attendre(() => !ouvert() && affiche(m.bouton), 2000)) return { nom: m.nom, epuises, change: true };
        e = await ouvrir(mien, m.entree, m.nom);
      }
      epuises.push(m.nom);
    }
    throw manque("aucun modèle disponible");
  };

  const niveau = async (mien) => {
    if (bon()) return { nom: menu().textContent.match(HAUT)[0], change: false };
    const meilleur = () => HAUTS.map(entree).find(Boolean);
    let haut = null;
    for (let i = 0; i < 6 && !haut; i++) {
      (await ouvrir(mien, NIVEAU, "Niveau de réflexion")).click();
      haut = await attendre(meilleur, 800);
    }
    if (!haut) throw manque("Élevé");
    const nom = haut.textContent.match(HAUT)?.[0];
    if (coche(haut)) return { nom, change: false };
    haut.click();
    if (!(await attendre(() => !haut.isConnected || coche(haut), 4000))) throw manque(`${nom} refusé`);
    return { nom, change: true };
  };

  const dire = (texte) => {
    const d = document.createElement("div");
    d.id = "gemini-max-mot";
    d.textContent = texte;
    d.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:112px;z-index:2147483647;padding:8px 14px;border-radius:8px;" +
      "background:#1b1b1d;color:#d8d8da;border:1px solid #38383c;font:13px system-ui,sans-serif;pointer-events:none;";
    document.body.append(d);
    setTimeout(() => d.remove(), 6000);
  };

  // il tape pendant que le menu invisible a le focus : la lettre doit aller dans sa zone de saisie
  const touche = (e) => {
    const coller = e.ctrlKey && !e.altKey && e.key.toLowerCase() === "v";
    if (!e.isTrusted || e.metaKey || ((e.ctrlKey || e.altKey) && !coller)) return;
    if (e.key.length !== 1 && e.key !== "Enter" && e.key !== "Backspace") return;
    const zone = saisie();
    if (!zone || zone.contains(e.target) || e.target.matches?.("input, textarea")) return;
    zone.focus();
    e.stopImmediatePropagation();
    if (e.key === "Enter") e.preventDefault();
  };

  const regler = async (mien, reprise = false) => {
    if (document.visibilityState !== "visible") {
      await new Promise((ok) => {
        const voir = () => {
          if (document.visibilityState !== "visible" && mien === tour) return;
          document.removeEventListener("visibilitychange", voir);
          ok();
        };
        document.addEventListener("visibilitychange", voir);
      });
    }
    if (mien !== tour) return;
    const debut = Date.now();
    const etapes = { avant_script: arrivee };
    let depuis = debut;
    const etape = (nom) => {
      etapes[nom] = Date.now() - depuis;
      depuis = Date.now();
    };
    const pret = () => {
      if (saisie()) etapes.saisie ??= Date.now() - debut;
      return saisie() && menu();
    };
    if (!(await attendre(() => mien !== tour || pret(), 30000, 50))) {
      globalThis.journal?.erreur("gemini_bouton_absent", { quoi: saisie() ? "menu du modèle" : "zone de saisie", etapes });
      return;
    }
    if (mien !== tour || main || ouvert()) return;
    await attendre(() => !occupe, 15000);
    if (mien !== tour || main) return;
    etape("page");

    if (bon()) {
      globalThis.journal?.noter("gemini_regle", { modele: MODELES[0].nom, niveau: menu().textContent.match(HAUT)[0], change: false, ms: Date.now() - debut, etapes, clics: 0, reprise });
      // au chargement, Gemini peut encore remettre son choix par défaut
      await pause(1500);
      if (mien === tour && !main && !occupe && menu() && !bon() && !reprise) regler(mien, true);
      return;
    }

    occupe = true;
    clics = 0;
    const retour = document.activeElement?.matches("input, textarea, [contenteditable=true]") ? document.activeElement : null;
    const secours = setTimeout(montrer, 25000);
    window.addEventListener("keydown", touche, true);
    cacher();
    let fait = null;
    try {
      const m = await modele(mien);
      etape("modele");
      const n = await niveau(mien);
      etape("niveau");
      fait = { modele: m.nom, niveau: n.nom, change: m.change || n.change, ms: Date.now() - debut };
      if (m.epuises.length) {
        globalThis.journal?.alerte("gemini_repli", { de: m.epuises.join(", "), a: m.nom });
        dire(`${m.epuises.join(", ")} indisponible (limite ?) : ${m.nom} choisi`);
      }
    } catch (e) {
      if (e.quoi !== "") globalThis.journal?.erreur("gemini_bouton_absent", { quoi: e.quoi ?? e.name, etapes, clics, ms: Date.now() - debut });
    } finally {
      if (!main) await fermer();
      const zone = retour?.isConnected ? retour : saisie();
      if (!main && zone && (document.activeElement === document.body || document.activeElement === menu())) zone.focus();
      if (fait) {
        etape("fermeture");
        globalThis.journal?.noter("gemini_regle", { ...fait, etapes, clics, reprise });
      }
      if (!main) await pause(200);
      montrer();
      clearTimeout(secours);
      window.removeEventListener("keydown", touche, true);
      if (!main && zone?.isConnected && (document.activeElement === document.body || document.activeElement === menu())) zone.focus();
      occupe = false;
    }
  };

  document.addEventListener("pointerdown", (e) => {
    if (e.isTrusted && menu()?.contains(e.target)) {
      main = true;
      montrer();
    }
  }, true);

  // âge de la page au premier passage du script ; ensuite 0, la page est déjà là
  let arrivee = Math.round(performance.now());
  const guetter = () => {
    const ici = NEUVE.test(location.pathname) && !$("user-query, model-response") ? location.pathname : null;
    if (ici === faite) return;
    faite = ici;
    tour++;
    if (ici === null) return;
    main = false;
    regler(tour);
    arrivee = 0;
  };

  // dans une discussion, rien ne change tant que l'adresse ne change pas : pas de minuteur
  let minuteur = 0;
  const suivre = () => {
    guetter();
    clearInterval(minuteur);
    if (!NEUVE.test(location.pathname)) return;
    minuteur = setInterval(guetter, 400);
    // l'ancienne discussion met un instant à quitter la page
    for (const ms of [50, 100, 200]) setTimeout(guetter, ms);
  };
  suivre();
  navigation.addEventListener("currententrychange", suivre);
})();
