/* Mode révision : la séance tourne ici, même quand aucun nouvel onglet n'est ouvert.
   Un clic ouvre la suite du site de révisions (#/continuer, comme son bouton
   Continuer), puis travail (sites en pause, notifications coupées) → pause →
   travail… jusqu'au dernier bloc. Réglages dans cours.js, rubrique « revision ». */

const C = self.NOUVEL_ONGLET || {};
const R = Object.assign({ travail: 25, pause: 5, blocs: 4, bloquer: [] }, C.revision);
const SUITE = R.site ? encodeURI(R.site) + "#/continuer" : null;
const HOTE = "com.glime.revision";
const REGLE = 1;
const VOILE = "voile-seance";
const MOTIFS = R.bloquer.map((d) => "*://*." + d + "/*");

async function lire() {
  return (await chrome.storage.local.get("seance")).seance || null;
}

/* ---------- ce que chaque phase change ---------- */

// On ne rend les notifications que si c'est nous qui les avons coupées :
// un « Ne pas déranger » mis à la main dans KDE n'est jamais touché.
async function notifs(coupees, fin) {
  const { calme } = await chrome.storage.local.get("calme");
  if (!coupees && !calme) return;
  const d = new Date(fin - 3000); // rendues juste avant l'alerte de fin de bloc
  const jusqua = [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].join(",");
  try {
    await chrome.runtime.sendNativeMessage(HOTE, coupees ? { cmd: "calme", jusqua } : { cmd: "bruit" });
  } catch (e) {
    // hôte absent : la séance marche quand même, notifications comprises
    journal.erreur("hote_natif_absent", { hote: "revision", pour: coupees ? "couper les notifications" : "rendre les notifications", cause: e });
  }
  await chrome.storage.local.set({ calme: coupees });
}

// Les sites en pause ne changent plus de page : voile.js les couvre sur place.
// Il est inscrit sur ces sites et suit la séance tout seul ; ici, on coupe le son
// des onglets et on met en pause les vidéos de tous leurs cadres.
async function inscrireVoile() {
  if (!MOTIFS.length) return;
  const script = { id: VOILE, matches: MOTIFS, js: ["voile.js"], runAt: "document_start" };
  const deja = await chrome.scripting.getRegisteredContentScripts({ ids: [VOILE] }).catch(() => []);
  await (deja.length ? chrome.scripting.updateContentScripts([script]) : chrome.scripting.registerContentScripts([script])).catch(() => {});
}

// Accent du thème du PC, pour les voiles : ils vivent dans les pages des sites, qui ne peuvent
// pas lire theme-glime.css. Sans thème, null : les voiles restent en blanc.
async function accentTheme() {
  const css = await fetch(chrome.runtime.getURL("theme-glime.css"), { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""), () => "");
  return css.match(/--accent:\s*(#[0-9a-f]{3,8})\s*;/i)?.[1] || null;
}

// Posé une fois par cadre : ses vidéos sont remises en pause toutes les 3 s jusqu'à la fin du bloc
function tenirEnPause() {
  if (window.enPause) return;
  window.enPause = true;
  const tour = async () => {
    try {
      const { seance: s } = await chrome.storage.local.get("seance");
      if (!s || s.phase !== "travail" || Date.now() >= s.fin) return (window.enPause = false);
    } catch {
      return (window.enPause = false);
    }
    document.querySelectorAll("video, audio").forEach((m) => m.pause());
    setTimeout(tour, 3000);
  };
  tour();
}

const tenus = new Set(); // documents où tenirEnPause est déjà posé
async function couvrir(tabId) {
  chrome.tabs.update(tabId, { muted: true }).catch(() => {});
  const cadres = (await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null)) || [];
  const neufs = cadres.map((c) => c.documentId).filter((d) => !tenus.has(d));
  if (!neufs.length) return;
  neufs.forEach((d) => tenus.add(d));
  chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: tenirEnPause }).catch(() => neufs.forEach((d) => tenus.delete(d)));
}

async function sites(enPause) {
  // ancienne règle (le site ne s'ouvrait plus du tout) : toujours retirée
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [REGLE] });
  tenus.clear();
  if (!MOTIFS.length) return;
  if (!enPause) {
    for (const t of await chrome.tabs.query({ muted: true })) {
      if (t.mutedInfo && t.mutedInfo.extensionId === chrome.runtime.id) chrome.tabs.update(t.id, { muted: false }).catch(() => {});
    }
    return;
  }
  // onglets ouverts avant cette version : le voile y est ajouté ; les onglets en
  // veille ne sont pas réveillés, le voile arrive quand ils se rechargent
  for (const t of await chrome.tabs.query({ url: MOTIFS })) {
    if (t.discarded) continue;
    chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["voile.js"] }).catch(() => {});
    couvrir(t.id);
  }
}

async function appliquer(s) {
  const travail = s && s.phase === "travail";
  await sites(travail);
  await notifs(travail, s ? s.fin : 0);
  if (s) chrome.alarms.create("seance", { when: s.fin });
  else chrome.alarms.clear("seance");
}

function alerte(titre, message) {
  chrome.notifications.create("seance-" + Date.now(), {
    type: "basic",
    iconUrl: "icone.png",
    title: titre,
    message,
    priority: 2
  });
}

/* ---------- la séance ---------- */

async function ouvrirOnglets(s, depuis) {
  if (!SUITE) return;
  if (s.groupe != null) {
    const restants = await chrome.tabs.query({ groupId: s.groupe }).catch(() => []);
    if (restants.length) {
      await chrome.tabs.update(restants[0].id, { active: true });
      await chrome.windows.update(restants[0].windowId, { focused: true });
      if (depuis) chrome.tabs.remove(depuis).catch(() => {});
      return;
    }
  }
  let id;
  if (depuis) {
    await chrome.tabs.update(depuis, { url: SUITE, active: true });
    id = depuis;
  } else {
    id = (await chrome.tabs.create({ url: SUITE })).id;
  }
  // un groupe « Révision » : « Mode révision » y ramène pendant la séance
  try {
    const groupe = await chrome.tabs.group({ tabIds: [id] });
    await chrome.tabGroups.update(groupe, { title: "Révision", color: "grey" });
    s.groupe = groupe;
    await chrome.storage.local.set({ seance: s });
  } catch {}
}

async function commencer(depuis) {
  const now = Date.now();
  const s = { titre: "Révision", couleur: "violet", phase: "travail", bloc: 1, blocs: R.blocs, debut: now, fin: now + R.travail * 60e3, groupe: null };
  await chrome.storage.local.set({ seance: s });
  journal.noter("revision", { apres: "travail", bloc: 1, blocs: s.blocs, minutes: R.travail, cause: "bouton" });
  await appliquer(s);
  await ouvrirOnglets(s, depuis);
}

async function arreter(cause) {
  journal.noter("revision", { apres: "arretee", cause });
  await chrome.storage.local.remove("seance");
  await appliquer(null);
}

// Passe à la phase suivante ; rattrape aussi le temps passé Helium fermé
async function avancer() {
  let s = await lire();
  if (!s) return appliquer(null);
  const avant = s.phase + s.bloc;
  let finie = 0;
  while (s && Date.now() >= s.fin) {
    if (s.phase === "travail" && s.bloc >= s.blocs) (finie = s.fin), (s = null);
    else if (s.phase === "travail") s = { ...s, phase: "pause", fin: s.fin + R.pause * 60e3 };
    else s = { ...s, phase: "travail", bloc: s.bloc + 1, fin: s.fin + R.travail * 60e3 };
  }
  if (!s) {
    await arreter("dernier_bloc_fini");
    // Helium fermé pendant des heures : pas d'alerte périmée au réveil
    if (Date.now() - finie < 10 * 60e3) alerte("Séance finie", "Bravo ! Fais une vraie pause, les sites sont de retour.");
    return;
  }
  await chrome.storage.local.set({ seance: s });
  await appliquer(s);
  if (s.phase + s.bloc === avant) return;
  journal.noter("revision", { avant, apres: s.phase, bloc: s.bloc, blocs: s.blocs, cause: "alarme" });
  if (s.phase === "pause") alerte(`Pause : ${R.pause} min`, `Bloc ${s.bloc} sur ${s.blocs} fini. Lève-toi, bois un verre d'eau.`);
  else alerte(`Bloc ${s.bloc} sur ${s.blocs}`, `${R.travail} min de révision. Les sites sont de nouveau en pause.`);
}

/* ---------- événements ---------- */

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "seance") avancer();
});
chrome.runtime.onStartup.addListener(() => inscrireVoile().then(avancer));
chrome.runtime.onInstalled.addListener(() => inscrireVoile().then(avancer));

chrome.runtime.onMessage.addListener((m, sender, reponse) => {
  if (m.type === "voile") {
    if (sender.tab) couvrir(sender.tab.id);
    if (m.debut) journal.noter("site_couvert", { cause: "bloc_de_travail" });
    accentTheme().then(reponse);
    return true;
  }
  // « garder » : demandé depuis la page de pause, qui doit rester pour rendre son site
  const depuis = !m.garder && sender.tab ? sender.tab.id : null;
  const fait = () => reponse(true);
  if (m.type === "commencer") commencer(depuis).then(fait);
  else if (m.type === "arreter") arreter("bouton").then(fait);
  else if (m.type === "rouvrir") lire().then((s) => (s ? ouvrirOnglets(s, depuis) : null)).then(fait);
  else return false;
  return true;
});

