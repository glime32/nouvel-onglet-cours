/* Onglets pas regardés depuis plusieurs jours : fermés, gardés dans la liste du menu de l'icône.
   Éteint tant que rangJours vaut 0. Les adresses restent dans storage.local, jamais dans le journal. */
(() => {
  const ALARME = "ranger-onglets";
  const JOUR = 864e5;
  const MESSAGERIES = ["web.whatsapp.com", "messages.google.com", "instagram.com", "snapchat.com", "discord.com", "messenger.com", "web.telegram.org"];
  const GROUPES = /messag|\b(claude|codex)\b/i;
  let file = Promise.resolve();
  const enFile = (f) => (file = file.then(f).catch((e) => journal.erreur("rangement", { e })));

  const lire = () => chrome.storage.local.get({ rangJours: 0, rangVus: {}, rangListe: [] });
  const messagerie = (url) => {
    const h = new URL(url).hostname;
    return MESSAGERIES.some((m) => h === m || h.endsWith("." + m));
  };

  // dans la page : un texte tapé, ou une vidéo qui avance même sans son
  function occupe() {
    if (document.designMode === "on") return true;
    const chercher = (racine) => {
      for (const e of racine.querySelectorAll("*")) {
        if (e instanceof HTMLMediaElement && !e.paused && !e.ended) return true;
        if (e instanceof HTMLTextAreaElement && e.value !== e.defaultValue) return true;
        if (e instanceof HTMLInputElement) {
          if (/^(checkbox|radio)$/.test(e.type) ? e.checked !== e.defaultChecked
            : !/^(hidden|button|submit|reset|image)$/.test(e.type) && e.value && e.value !== e.defaultValue) return true;
        }
        if (e instanceof HTMLSelectElement && [...e.options].some((o) => o.defaultSelected) && [...e.options].some((o) => o.selected !== o.defaultSelected)) return true;
        if (e instanceof HTMLElement) {
          if (e.isContentEditable && e.textContent.trim()) return true;
          const ombre = chrome.dom.openOrClosedShadowRoot(e);
          if (ombre && chercher(ombre)) return true;
        }
      }
      return false;
    };
    return chercher(document);
  }

  // après une relance d'Helium, un onglet pas encore rouvert est « unloaded » sans être « discarded »
  const endormi = (t) => t.discarded || t.status === "unloaded";

  // "libre", "occupe", ou "inconnu" (endormi, gelé, page interdite) : inconnu ne prouve rien
  async function regarder(t) {
    if (t.discarded || t.frozen || t.status !== "complete") return "inconnu";
    const r = await Promise.race([
      chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, func: occupe }).catch(() => null),
      new Promise((ok) => setTimeout(ok, 2000)),
    ]);
    if (!r?.length) return "inconnu";
    return r.every((x) => x.result === false) ? "libre" : "occupe";
  }

  async function ranger(t, groupe) {
    const fiche = { id: crypto.randomUUID(), url: t.url, titre: t.title || t.url, quand: Date.now(), groupe };
    const { rangListe } = await lire();
    // écrit avant de fermer : une panne laisse un doublon, jamais une perte
    await chrome.storage.local.set({ rangListe: [fiche, ...rangListe] });
    let id = t.id;
    try {
      // endormi d'abord : la page ne peut plus ouvrir « Quitter le site ? » devant lui
      if (!endormi(t)) id = (await chrome.tabs.discard(id)).id;
      const a = await chrome.tabs.get(id);
      if (a.active || a.pinned || !endormi(a) || a.url !== t.url) throw new Error("l'onglet a changé");
      await chrome.tabs.remove(id);
      return true;
    } catch (e) {
      // la fiche ne part que si l'onglet est bien resté là
      const reste = await chrome.tabs.get(id).catch(() => null);
      if (reste?.url === t.url) await chrome.storage.local.set({ rangListe });
      journal.erreur("rangement_annule", { e, reste: !!reste, adresse_perdue: !!reste && reste.url !== t.url });
      return false;
    }
  }

  async function passer() {
    const { rangJours, rangVus } = await lire();
    if (!rangJours) return;
    const onglets = (await chrome.tabs.query({ windowType: "normal" })).filter((t) => !t.incognito && /^https?:/.test(t.url || ""));
    const groupes = new Map((await chrome.tabGroups.query({})).map((g) => [g.id, g.title || ""]));
    const parAdresse = Map.groupBy(onglets, (t) => t.url);
    const vus = {};
    const maintenant = Date.now();
    const compte = { onglets: onglets.length, ranges: 0, occupes: 0, inconnus: 0 };
    for (const [url, liste] of parAdresse) {
      if (liste.some((t) => t.active)) continue;
      const etats = await Promise.all(liste.map(regarder));
      // 0 : un texte est en cours ; une date : libre depuis. Un onglet endormi garde sa dernière note.
      if (etats.includes("occupe")) vus[url] = 0;
      else if (etats.every((e) => e === "libre")) vus[url] = rangVus[url] || maintenant;
      else if (url in rangVus) vus[url] = rangVus[url];
      compte.occupes += vus[url] === 0;
      compte.inconnus += !(url in vus);
      if (!vus[url] || maintenant - vus[url] < rangJours * JOUR) continue;
      for (const t of liste) {
        const groupe = groupes.get(t.groupId) || "";
        if (t.pinned || t.audible || t.autoDiscardable === false || GROUPES.test(groupe) || messagerie(url)) continue;
        if (t.lastAccessed && maintenant - t.lastAccessed < rangJours * JOUR) continue;
        compte.ranges += await ranger(t, groupe);
      }
    }
    await chrome.storage.local.set({ rangVus: vus });
    journal.noter("rangement", { jours: rangJours, ...compte });
  }

  // Helium oublie l'alarme quand il se ferme : refaite au réveil, avec l'onglet affiché de chaque fenêtre
  async function demarrer() {
    const jamaisRegle = (await chrome.storage.local.get("rangJours")).rangJours === undefined;
    if (jamaisRegle) await chrome.storage.local.set({ rangJours: self.NOUVEL_ONGLET?.rangJours || 0 });
    if (!(await lire()).rangJours) return chrome.tabs.onUpdated.removeListener(ouvertDerriere);
    chrome.tabs.onUpdated.addListener(ouvertDerriere);
    if (!(await chrome.alarms.get(ALARME))) await chrome.alarms.create(ALARME, { delayInMinutes: 1, periodInMinutes: 60 });
    const { rangDevant = {} } = await chrome.storage.session.get("rangDevant");
    for (const t of await chrome.tabs.query({ active: true })) rangDevant[t.windowId] ??= t.id;
    await chrome.storage.session.set({ rangDevant });
  }

  async function regler(jours) {
    await chrome.storage.local.set({ rangJours: jours });
    if (!jours) {
      await chrome.alarms.clear(ALARME);
      chrome.tabs.onUpdated.removeListener(ouvertDerriere);
      await chrome.storage.local.remove("rangVus");
      await chrome.storage.session.remove("rangDevant");
    } else await demarrer();
    journal.noter("rangement_regle", { jours });
  }

  async function rouvrir(id) {
    const { rangListe } = await lire();
    const f = rangListe.find((x) => x.id === id);
    if (!f) return false;
    const t = await chrome.tabs.create({ url: f.url });
    await chrome.storage.local.set({ rangListe: rangListe.filter((x) => x.id !== id) });
    if (f.groupe) {
      const [g] = (await chrome.tabGroups.query({ windowId: t.windowId })).filter((x) => x.title === f.groupe);
      if (g) await chrome.tabs.group({ groupId: g.id, tabIds: [t.id] }).catch(() => {});
    }
    return true;
  }

  chrome.alarms.onAlarm.addListener((a) => a.name === ALARME && enFile(passer));

  // Helium gèle vite un onglet caché, et une page gelée ne répond plus : on regarde au moment où on la quitte
  async function noter(id) {
    const t = await chrome.tabs.get(id).catch(() => null);
    if (!t || t.active || t.incognito || !/^https?:/.test(t.url || "")) return;
    const etat = await regarder(t);
    if (etat === "inconnu") return;
    const { rangVus } = await lire();
    // deux onglets à la même adresse : le texte en cours de l'un protège les deux
    const jumeaux = (await chrome.tabs.query({})).filter((x) => x.url === t.url).length > 1;
    rangVus[t.url] = etat === "occupe" || (jumeaux && rangVus[t.url] === 0) ? 0 : Date.now();
    await chrome.storage.local.set({ rangVus });
  }

  // onglet montré : son compte repart de zéro, et celui qu'on vient de quitter est noté
  chrome.tabs.onActivated.addListener(({ tabId, windowId }) =>
    enFile(async () => {
      const { rangJours, rangVus } = await lire();
      if (!rangJours) return;
      const { rangDevant = {} } = await chrome.storage.session.get("rangDevant");
      const quitte = rangDevant[windowId];
      rangDevant[windowId] = tabId;
      await chrome.storage.session.set({ rangDevant });
      const t = await chrome.tabs.get(tabId).catch(() => null);
      const seul = t && (await chrome.tabs.query({})).filter((x) => x.url === t.url).length === 1;
      if (t && (rangVus[t.url] || (seul && t.url in rangVus))) {
        delete rangVus[t.url];
        await chrome.storage.local.set({ rangVus });
      }
      if (quitte && quitte !== tabId) await noter(quitte);
    })
  );

  // ouvert derrière et jamais montré : noté dès que la page est là. Écoute retirée tant que le rangement est éteint :
  // elle réveillait l'extension à chaque page.
  function ouvertDerriere(id, info, t) {
    if (info.status !== "complete" || t.active || !/^https?:/.test(t.url || "")) return;
    enFile(async () => (await lire()).rangJours && noter(id));
  }
  chrome.tabs.onUpdated.addListener(ouvertDerriere);

  chrome.runtime.onMessage.addListener((m, sender, reponse) => {
    if (sender.id !== chrome.runtime.id || !["rangRegler", "rangRouvrir"].includes(m?.type)) return false;
    enFile(() => (m.type === "rangRegler" ? regler([3, 7].includes(m.jours) ? m.jours : 0) : rouvrir(m.id))).then((r) => reponse(r !== false));
    return true;
  });

  enFile(demarrer);
  globalThis.rangerOnglets = () => enFile(passer);
})();
