/* Bouton « Bloqué ? » à côté de chaque case Cloudflare (sa réponse CFB1, 23/12). Le cadre de Cloudflare qui se charge
   réveille ce code : aucune autre page ne porte quoi que ce soit. */
(() => {
  chrome.webNavigation.onCommitted.addListener(
    ({ tabId, parentFrameId }) => {
      if (parentFrameId < 0) return;
      chrome.scripting.executeScript({ target: { tabId, frameIds: [parentFrameId] }, files: ["cloudflare-bouton.js"] }).catch(() => {});
    },
    { url: [{ hostEquals: "challenges.cloudflare.com" }] }
  );
  chrome.runtime.onMessage.addListener((m, sender) => {
    if (m?.type !== "cfBloque" || !sender.tab) return false;
    journal.noter("cloudflare_bloque", { attente_s: m.attente });
    chrome.tabs.create({ url: "https://debug.challenges.cloudflare.com/", index: sender.tab.index + 1, openerTabId: sender.tab.id });
    return false;
  });
})();
