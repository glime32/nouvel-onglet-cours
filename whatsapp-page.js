/* Joué dans WhatsApp Web avant son programme : son moteur d'appels (12 fils de travail, une centaine de Mo) ne se charge plus
   d'avance, seulement quand un appel arrive ou part. C'est un mode prévu par WhatsApp, réglé par ces quatre valeurs. */
(() => {
  const VALEURS = {
    web_voip_deferred_boot_init: true,
    web_voip_deferred_boot_hidden_prewarm: false,
    web_voip_deferred_boot_init_max_delay_ms: 0,
    web_voip_deferred_boot_recent_caller_eager_days: 0,
  };
  const debut = performance.now();
  const poser = () => {
    if (window.appelsALaDemande) return;
    try {
      // jamais demandé avant que WhatsApp l'ait chargé lui-même
      if (!window.require("__debug").modulesMap.WAWebABProps.factoryFinished) return;
      const m = window.require("WAWebABProps");
      const vrai = m.getABPropConfigValue;
      m.getABPropConfigValue = (nom, ...a) => (Object.hasOwn(VALEURS, nom) ? VALEURS[nom] : vrai(nom, ...a));
      window.appelsALaDemande = Math.round(performance.now() - debut) || 1;
      document.removeEventListener("load", poser, true);
    } catch {}
  };
  // à la fin de chaque script de la page ; les minuteries, elles, sont ralenties dans un onglet caché
  document.addEventListener("load", poser, true);
  const suite = () => {
    poser();
    if (!window.appelsALaDemande && performance.now() - debut < 60000) setTimeout(suite, 20);
  };
  suite();
})();
