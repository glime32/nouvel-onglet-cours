/* Ctrl+W : Helium passe à l'onglet du dessous, et une vidéo endormie s'y lançait.
   On revient au dernier onglet utilisé. L'onglet du dessous, s'il s'est réveillé pour
   rien, est rendormi. Une vidéo montrée ainsi ne part que si on clique dans la page
   (garde-lecture.js demande ici si son onglet est gardé). */
(() => {
  const MRU = "ofMru";
  const GARDE = "ofGarde";
  let file = Promise.resolve();
  const enFile = (f) => (file = file.then(f).catch(() => {}));
  let dernier = null;
  let ferme = null;
  let neuf = null; // dernier onglet ouvert devant

  const lire = async (cle) => (await chrome.storage.session.get(cle))[cle] || {};
  const ecrire = (cle, v) => chrome.storage.session.set({ [cle]: v });

  async function enTete(windowId, tabId) {
    const mru = await lire(MRU);
    const avant = mru[windowId] || [];
    mru[windowId] = [tabId, ...avant.filter((id) => id !== tabId)].slice(0, 50);
    await ecrire(MRU, mru);
    return avant;
  }

  function garde() {
    if (navigator.userActivation.hasBeenActive || window.gardeLecture) return;
    window.gardeLecture = true;
    document.addEventListener(
      "play",
      (e) => {
        if (!navigator.userActivation.hasBeenActive && e.target instanceof HTMLMediaElement) e.target.pause();
      },
      true
    );
  }

  // auto : l'onglet que Helium a mis devant ; liste : les derniers utilisés, sans l'onglet fermé
  async function corriger(windowId, auto, liste) {
    const debut = Date.now();
    let cible = null;
    for (const id of liste) {
      const t = await chrome.tabs.get(id).catch(() => null);
      if (t && t.windowId === windowId) {
        cible = t;
        break;
      }
    }
    if (!cible) return enTete(windowId, auto);
    // Helium a pu choisir lui-même le bon onglet (toujours le cas avec Helium maison). Déjà chargé : rien à
    // faire. En train de se réveiller : sa vidéo est à retenir quand même.
    const bonChoix = cible.id === auto;
    if (bonChoix && cible.status === "complete") return enTete(windowId, auto);
    const a = bonChoix ? null : await chrome.tabs.get(auto).catch(() => null);
    if (!bonChoix && !cible.discarded && cible.status === "complete")
      await chrome.scripting.executeScript({ target: { tabId: cible.id }, func: garde }).catch(() => {});
    // Un onglet ouvert devant en même temps que la fermeture y reste. À regarder au dernier moment : Helium
    // montre parfois le voisin d'abord, et l'onglet neuf n'arrive que pendant les attentes ci-dessus.
    const n = neuf && neuf.windowId === windowId && neuf.at > debut - 1000 ? neuf.id : null;
    if (n === null && !bonChoix) await chrome.tabs.update(cible.id, { active: true });
    if (a && a.id !== n && a.status === "loading") await chrome.tabs.discard(a.id).catch(() => {});
    if (n !== null) return enTete(windowId, n);
    const gardes = await lire(GARDE);
    gardes[cible.id] = Date.now();
    await ecrire(GARDE, gardes);
    if (bonChoix) return enTete(windowId, auto);
    const mru = await lire(MRU);
    mru[windowId] = (mru[windowId] || []).filter((id) => id !== auto);
    await ecrire(MRU, mru);
  }

  chrome.tabs.onActivated.addListener(({ tabId, windowId }) =>
    enFile(async () => {
      if (ferme && ferme.windowId === windowId && Date.now() - ferme.at < 1000) {
        const l = ferme.liste;
        ferme = null;
        return corriger(windowId, tabId, l);
      }
      dernier = { tabId, windowId, liste: await enTete(windowId, tabId), at: Date.now() };
    })
  );

  chrome.tabs.onCreated.addListener((t) => {
    if (t.active) neuf = { id: t.id, windowId: t.windowId, at: Date.now() };
  });

  chrome.tabs.onRemoved.addListener((id, { windowId, isWindowClosing }) => {
    if (neuf?.id === id) neuf = null;
    enFile(async () => {
      const mru = await lire(MRU);
      const avant = mru[windowId] || [];
      if (isWindowClosing) delete mru[windowId];
      else mru[windowId] = avant.filter((x) => x !== id);
      await ecrire(MRU, mru);
      const gardes = await lire(GARDE);
      if (id in gardes) {
        delete gardes[id];
        await ecrire(GARDE, gardes);
      }
      if (isWindowClosing) return;
      const d = dernier;
      if (d && d.windowId === windowId && d.liste[0] === id && Date.now() - d.at < 1000) {
        dernier = null;
        return corriger(windowId, d.tabId, d.liste.filter((x) => x !== id));
      }
      if (avant[0] === id) ferme = { windowId, liste: avant.slice(1), at: Date.now() };
    });
  });

  // un onglet endormi change d'identifiant
  chrome.tabs.onReplaced.addListener((nouveau, ancien) =>
    enFile(async () => {
      const mru = await lire(MRU);
      for (const w in mru) mru[w] = mru[w].map((id) => (id === ancien ? nouveau : id));
      await ecrire(MRU, mru);
    })
  );

  chrome.runtime.onMessage.addListener((m, sender, reponse) => {
    if (sender.id !== chrome.runtime.id || m?.type !== "ofGarde" || !sender.tab) return false;
    enFile(async () => {
      const gardes = await lire(GARDE);
      const t = gardes[sender.tab.id];      if (t != null) {
        delete gardes[sender.tab.id];
        await ecrire(GARDE, gardes);
      }
      reponse(t != null && Date.now() - t < 15000);
    });
    return true;
  });
})();
