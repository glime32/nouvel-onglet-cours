/* Couleurs du thème du PC pour les styles Stylus (variables --pc-*). La commande « couleur » écrit
   theme-sites.css ; il est relu quand Helium reprend la main ou change d'onglet, sans minuteur permanent. */
(() => {
  const ID = "theme-sites", FICHIER = "theme-sites.css";

  async function relire() {
    const css = await fetch(FICHIER, { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""), () => "");
    const poses = await chrome.scripting.getRegisteredContentScripts({ ids: [ID] });
    const vu = (await chrome.storage.local.get(ID))[ID] || "";
    if (css === vu && poses.length === (css ? 1 : 0)) return;

    if (poses.length) await chrome.scripting.unregisterContentScripts({ ids: [ID] });
    if (css) {
      await chrome.scripting.registerContentScripts([{
        id: ID, matches: ["http://*/*", "https://*/*", "file:///*"], css: [FICHIER],
        allFrames: true, matchOriginAsFallback: true, runAt: "document_start",
      }]);
      for (const { id } of await chrome.tabs.query({ discarded: false })) {
        const target = { tabId: id, allFrames: true };
        if (vu) chrome.scripting.removeCSS({ target, css: vu }).catch(() => {});
        chrome.scripting.insertCSS({ target, css }).catch(() => {});
      }
    }
    await chrome.storage.local.set({ [ID]: css });
  }

  let file = Promise.resolve();
  const demander = () => { file = file.then(relire).catch((e) => console.error(e)); };

  chrome.windows.onFocusChanged.addListener((fenetre) => {
    if (fenetre === chrome.windows.WINDOW_ID_NONE) return;
    demander();
    // la commande « couleur » finit parfois après le retour dans Helium
    for (const s of [3, 8, 20]) setTimeout(demander, s * 1000);
  });
  chrome.tabs.onActivated.addListener(demander);
  chrome.runtime.onStartup.addListener(demander);
  chrome.runtime.onInstalled.addListener(demander);
})();
