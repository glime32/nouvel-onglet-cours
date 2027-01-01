// Tâche de fond : pose sombre.js et paiement.css si « sombrePartout » est allumé (cours.js, ou storage.local qui passe avant). Éteint, rien n'est chargé dans aucune page.
(() => {
  const IDS = ["sombre-partout", "sombre-paiement", "sombre-lisible"];
  // les domaines où l'on tape sa carte ou se connecte à sa banque, cadres compris
  const PAIEMENT = ["checkout.stripe.com", "buy.stripe.com", "invoice.stripe.com", "js.stripe.com", "hooks.stripe.com", "checkout.shopify.com",
    "shop.app", "pay.google.com", "payments.google.com", "adyen.com", "adyenpayments.com", "worldline-solutions.com", "payline.com", "payplug.com",
    "systempay.fr", "lyra.com", "monetico-services.com", "paybox.com", "e-transactions.fr", "sips-services.com", "mollie.com", "klarna.com",
    "getalma.eu", "oney.io", "sumup.com", "braintreegateway.com", "checkout.com", "wlp-acs.com", "cardinalcommerce.com", "arcot.com",
    "tipi.budget.gouv.fr", "payfip.gouv.fr"].flatMap((d) => [`*://${d}/*`, `*://*.${d}/*`]);

  async function regler() {
    const { sombrePartout } = await chrome.storage.local.get({ sombrePartout: !!self.NOUVEL_ONGLET?.sombrePartout });
    const poses = (await chrome.scripting.getRegisteredContentScripts({ ids: IDS })).map((s) => s.id);
    if (poses.length === (sombrePartout ? IDS.length : 0)) return;
    if (poses.length) await chrome.scripting.unregisterContentScripts({ ids: poses });
    if (!sombrePartout) return;
    await chrome.scripting.registerContentScripts([
      { id: IDS[0], matches: ["http://*/*", "https://*/*"], excludeMatches: PAIEMENT, js: ["sombre.js"], runAt: "document_start" },
      { id: IDS[1], matches: PAIEMENT, css: ["paiement.css"], allFrames: true, runAt: "document_start" },
      { id: IDS[2], matches: ["http://*/*", "https://*/*"], excludeMatches: PAIEMENT, js: ["lisible.js"], runAt: "document_idle" },
    ]);
  }

  let file = Promise.resolve();
  const demander = () => { file = file.then(regler).catch((e) => console.error(e)); };
  chrome.storage.onChanged.addListener((ch, zone) => zone === "local" && ch.sombrePartout && demander());
  chrome.runtime.onStartup.addListener(demander);
  chrome.runtime.onInstalled.addListener(demander);
})();
