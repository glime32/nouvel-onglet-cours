/* Un onglet WhatsApp toujours chargé et connecté, sur les PC cités dans cours.js (whatsapp: ["yoga"]).
   Seuls l'état de connexion et le droit de notifier sont lus dans la page, jamais un nom ni un message.
   Aucun réveil de plus : suit l'alarme de recharge-seule.js (5 min), et une alarme d'une minute quand ça cloche. */
// le nom de ce PC dans cours.js : "yoga", "fixe", ou rien s'il ne répond pas
async function quelPC() {
  let { whatsappIci: ici } = await chrome.storage.session.get("whatsappIci");
  if (!ici) {
    ici = (await chrome.runtime.sendNativeMessage("com.glime.lien", { cmd: "qui" }).catch(() => null))?.ici;
    if (ici) await chrome.storage.session.set({ whatsappIci: ici });
  }
  return ici;
}

(() => {
  const URL_WA = "https://web.whatsapp.com/";
  const SUITE = "whatsapp-suite";
  const NOTIF = "whatsapp-geste";
  const GESTES = {
    compte: ["WhatsApp Web est déconnecté", "Clique ici, puis scanne le code avec ton téléphone : WhatsApp, Appareils connectés."],
    droit: ["WhatsApp n'a pas le droit de te prévenir", "Clique ici, puis autorise les notifications à gauche de l'adresse."],
    refus: ["WhatsApp Web est bloqué", "Clique ici : la page demande quelque chose."],
  };
  const DEMANDE = { UNPAIRED: "compte", UNPAIRED_IDLE: "compte", PAIRING: "compte", PROXYBLOCK: "refus", TOS_BLOCK: "refus", SMB_TOS_BLOCK: "refus" };
  let file = Promise.resolve();
  const enFile = (f) => (file = file.then(f).catch((e) => journal.erreur("whatsapp", { e })));
  const revoir = (minutes) => chrome.alarms.create(SUITE, { delayInMinutes: minutes });

  async function concerne() {
    const pcs = self.NOUVEL_ONGLET?.whatsapp || [];
    return pcs.length > 0 && pcs.includes(await quelPC());
  }

  // joué dans la page
  function lire() {
    let s = null;
    try {
      s = window.require("WAWebSocketModel").Socket;
    } catch {}
    let etat = s?.state || "";
    // si WhatsApp renomme ses modules : la liste affichée ou le code à scanner disent l'essentiel
    if (!etat) etat = document.querySelector("#pane-side") ? "AFFICHE" : document.querySelector("[data-ref]") ? "UNPAIRED" : "";
    // la même action que le bouton « Utiliser ici »
    if (etat === "CONFLICT") s.takeover();
    return { etat, droit: Notification.permission === "granted" };
  }

  // joué dans la page : le moteur d'appels est-il chargé, et pourquoi
  function moteur() {
    const lire = (f) => {
      try {
        return f();
      } catch {
        return null;
      }
    };
    return {
      cache: document.hidden,
      pose: window.appelsALaDemande || 0,
      charge: lire(() => window.require("WAWebVoipInitEventEmitter").VoipInitEventEmitter.getIsVoipInited()),
      raison: lire(() => window.require("WAWebVoipBootInitDecision").getVoipBootInitDecisionReason()),
      tas: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6),
    };
  }

  async function dans(tabId, func) {
    const r = await Promise.race([
      chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func }).catch(() => null),
      new Promise((ok) => setTimeout(ok, 5000)),
    ]);
    return r?.[0]?.result;
  }

  // whatsapp-page.js n'agit que sur une page qui se charge : une ancienne est rechargée une fois, cachée depuis 5 min et sans son
  async function alleger(t) {
    if (!(await chrome.scripting.getRegisteredContentScripts({ ids: ["whatsapp-page"] })).length)
      await chrome.scripting.registerContentScripts([{ id: "whatsapp-page", matches: [URL_WA + "*"], js: ["whatsapp-page.js"], runAt: "document_start", world: "MAIN" }]);
    const { whatsappCache: v } = await chrome.storage.session.get("whatsappCache");
    const garderNote = (n) => chrome.storage.session.set({ whatsappCache: { ...v, ...n } });
    if (t.active) return v?.depuis && garderNote({ depuis: 0 });
    if (!v?.depuis || v.id !== t.id) return garderNote({ id: t.id, depuis: Date.now() });
    if (Date.now() - v.depuis < 4.5 * 60000 || t.audible) return;
    const r = await dans(t.id, moteur);
    if (!r?.cache) return;
    const vu = `${r.pose > 0} ${r.charge} ${r.raison}`;
    if (vu !== v.vu) journal.noter("whatsapp_moteur", r);
    await garderNote({ vu, fait: v.fait || !r.pose });
    if (!r.pose && !v.fait) await chrome.tabs.reload(t.id);
  }

  async function garder() {
    if (!(await concerne())) return;
    const fenetres = (await chrome.windows.getAll()).filter((f) => f.type === "normal" && !f.incognito);
    if (!fenetres.length) return;
    const onglets = (await chrome.tabs.query({ url: URL_WA + "*" })).filter((t) => !t.incognito).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    let t = onglets[0];
    if (!t) {
      t = await chrome.tabs.create({ url: URL_WA, active: false, windowId: (fenetres.find((f) => f.focused) || fenetres[0]).id });
      journal.noter("whatsapp_ouvert");
    }
    await chrome.storage.session.set({ whatsappId: t.id });
    if (t.autoDiscardable) await chrome.tabs.update(t.id, { autoDiscardable: false });
    // WhatsApp n'en laisse marcher qu'un : les autres dorment, il les retrouve en cliquant dessus
    for (const x of onglets.slice(1)) {
      if (x.active || x.discarded || x.status === "unloaded") continue;
      await chrome.tabs.update(x.id, { autoDiscardable: true });
      await chrome.tabs.discard(x.id).catch(() => {});
    }
    if (t.discarded || t.status === "unloaded") {
      await chrome.tabs.reload(t.id);
      journal.noter("whatsapp_charge");
      return revoir(1);
    }

    const { whatsapp: avant = {} } = await chrome.storage.local.get("whatsapp");
    const { etat, droit } = t.status === "complete" ? (await dans(t.id, lire)) || { etat: "MUET", droit: true } : { etat: "CHARGE", droit: true };
    const bon = etat === "CONNECTED" || etat === "AFFICHE";
    // sans réseau, rien à réparer : WhatsApp se reconnecte seul
    if (!bon && !navigator.onLine) return;
    const rates = bon ? 0 : (avant.rates || 0) + 1;
    const geste = bon ? (droit ? "" : "droit") : rates > 1 ? DEMANDE[etat] || "" : avant.geste || "";
    let dit = geste && avant.geste === geste ? avant.dit : false;
    if (geste && !dit && !fenetres.some((f) => f.focused && f.state === "fullscreen")) {
      const [title, message] = GESTES[geste];
      await chrome.notifications.create(NOTIF, { type: "basic", iconUrl: "icone.png", title, message, priority: 1, requireInteraction: true });
      dit = true;
    }
    if (!geste && avant.geste) await chrome.notifications.clear(NOTIF);
    if (avant.etat !== etat || avant.rates !== rates || avant.geste !== geste || avant.dit !== dit) {
      await chrome.storage.local.set({ whatsapp: { etat, rates, geste, dit } });
      if (avant.etat !== etat || avant.geste !== geste) journal.noter("whatsapp", { etat, rates, geste });
    }
    if (bon) return alleger(t);
    if (rates === 1) return revoir(1);
    // rechargé au 2e, 4e, 8e échec… : jamais en boucle, ni sous ses yeux
    const devant = t.active && fenetres.some((f) => f.focused && f.id === t.windowId);
    // une page qui charge encore sur un Wi-Fi lent n'est pas en panne : elle a dix minutes
    if (!bon && !geste && !devant && rates >= (etat === "CHARGE" ? 4 : 2) && !(rates & (rates - 1))) {
      await chrome.tabs.reload(t.id);
      journal.noter("whatsapp_recharge", { etat, rates });
      return revoir(1);
    }
  }

  chrome.alarms.onAlarm.addListener((a) => (a.name === SUITE || a.name === "recharge-seule") && enFile(garder));
  chrome.runtime.onStartup.addListener(() => revoir(0.5));
  chrome.runtime.onInstalled.addListener(() => revoir(0.5));
  chrome.windows.onCreated.addListener(() => revoir(0.5), { windowTypes: ["normal"] });
  chrome.tabs.onRemoved.addListener(async (id) => {
    const { whatsappId } = await chrome.storage.session.get("whatsappId");
    if (id === whatsappId) revoir(0.5);
  });
  chrome.notifications.onClicked.addListener(async (id) => {
    if (id !== NOTIF) return;
    chrome.notifications.clear(id);
    const { whatsappId } = await chrome.storage.session.get("whatsappId");
    const t = await chrome.tabs.update(whatsappId, { active: true }).catch(() => null);
    if (t) chrome.windows.update(t.windowId, { focused: true });
  });
  globalThis.garderWhatsapp = () => enFile(garder);
})();
