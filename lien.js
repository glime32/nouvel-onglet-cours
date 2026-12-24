/* « Continuer sur » : la page ouverte part vers un autre appareil, avec la minute de la vidéo.
   L'adresse porte la minute à la fin (#lien=892), l'extension de l'autre appareil la lit et l'enlève.
   Rien n'est gardé : ni l'adresse, ni l'heure. */
(() => {
  const HOTE = "com.glime.lien";
  const MARQUE = /[#&]lien=(\d+)(?:,([^&]*))?$/;

  // La plus grande vraie vidéo de la page, cadres compris.
  const chercher = () => {
    const [v] = [...document.querySelectorAll("video")]
      .filter((v) => v.readyState && v.duration > 60 && isFinite(v.duration))
      .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
    return v ? { t: v.currentTime, s: v.clientWidth * v.clientHeight } : null;
  };
  const partout = (tabId, func, args = []) =>
    chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func, args }).catch(() => []);

  async function minute(tabId) {
    const vues = (await partout(tabId, chercher)).filter((r) => r.result).sort((a, b) => b.result.s - a.result.s);
    return vues.length ? { t: Math.floor(vues[0].result.t), cadre: vues[0].frameId } : null;
  }

  async function adresse(tab) {
    const m = await minute(tab.id);
    let url = tab.url.replace(MARQUE, "");
    if (!m || m.t < 5) return { url, m: null };
    // une position dans le lien passerait devant la nôtre
    if (/(^|\.)youtube\.com$/.test(new URL(url).hostname)) {
      const u = new URL(url);
      u.searchParams.delete("t");
      url = u.href;
    }
    const ep = await chrome.tabs.sendMessage(tab.id, { type: "rpEpisode" }, { frameId: 0 }).catch(() => null);
    url += (url.includes("#") ? "&" : "#") + "lien=" + m.t + (ep?.episode ? "," + encodeURIComponent(ep.episode) : "");
    return { url, m };
  }

  async function envoyer(vers) {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !/^https?:/.test(tab.url || "")) return { ok: false, erreur: "cette page ne peut pas partir" };
    const { url, m } = await adresse(tab);
    const r = await chrome.runtime.sendNativeMessage(HOTE, { cmd: "ouvrir", vers, url }).catch(() => ({ ok: false, erreur: "lien pas installé" }));
    // ce qui joue là-bas s'arrête ici
    if (r.ok && m)
      chrome.scripting
        .executeScript({ target: { tabId: tab.id, frameIds: [m.cadre] }, func: () => document.querySelectorAll("video").forEach((v) => v.pause()) })
        .catch(() => {});
    return { ...r, t: m?.t };
  }

  async function voir() {
    const qui = await chrome.runtime.sendNativeMessage(HOTE, { cmd: "qui" }).catch(() => null);
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const page = !!tab && /^https?:/.test(tab.url || "");
    return { ici: qui?.ici, page, t: page ? (await minute(tab.id))?.t : undefined };
  }

  // À l'arrivée. Les vidéos que la reprise connaît (reprise-fond.js) passent par elle ; les autres, par ici.
  const caler = (t) => {
    const fin = Date.now() + 30000;
    const essai = setInterval(() => {
      const v = [...document.querySelectorAll("video")].find((v) => v.readyState && isFinite(v.duration) && v.duration > t);
      if (v) v.currentTime = t;
      if (v || Date.now() > fin) clearInterval(essai);
    }, 300);
  };
  const nettoyer = () => history.replaceState(history.state, "", location.href.replace(/[#&]lien=[^&]*$/, ""));

  // Annoncée par lien-arrive.js, posé seulement dans une page qui porte la marque : les filtres de webNavigation
  // ignorent ce qui suit le #, et sans filtre l'extension se réveillait à chaque page et à chaque cadre.
  function arrivee(d) {
    const m = d.url.match(MARQUE);
    if (!m) return;
    const [t, episode] = [+m[1], m[2] && decodeURIComponent(m[2])];
    const prise = self.repriseLien?.(d.tabId, d.url, t, episode);
    const pret = (f) => {
      if (f.tabId !== d.tabId || f.frameId !== 0) return;
      chrome.webNavigation.onCompleted.removeListener(pret);
      chrome.scripting.executeScript({ target: { tabId: d.tabId }, func: nettoyer }).catch(() => {});
      if (!prise) partout(d.tabId, caler, [t]);
    };
    chrome.webNavigation.onCompleted.addListener(pret);
  }

  chrome.runtime.onMessage.addListener((m, sender, reponse) => {
    if (sender.id === chrome.runtime.id && m?.type === "lienArrive" && sender.tab && !sender.frameId) {
      arrivee({ tabId: sender.tab.id, url: String(m.url) });
      return false;
    }
    if (sender.id !== chrome.runtime.id || (m?.type !== "lienVoir" && m?.type !== "lienEnvoyer")) return false;
    (m.type === "lienVoir" ? voir() : envoyer(String(m.vers))).then(reponse, () => reponse(null));
    return true;
  });
})();
