/* Limites du jour, réglées par « limites » dans cours.js ; sans ce réglage, rien ne tourne.
   Compte le temps d'un site quand son onglet est devant dans la fenêtre active (et qu'on n'est pas absent) ou
   quand il joue du son. Une vidéo lue dans une autre page ne compte pas. Passé la limite, limite.js couvre
   les onglets du site jusqu'à minuit. */
const limiteJour = () => new Date().toLocaleDateString("sv");
const limiteMinutes = (cle) => {
  const r = self.NOUVEL_ONGLET?.limites || {};
  const v = r.vacances;
  return (v && limiteJour() >= v.du && limiteJour() <= v.au && v[cle]) || r[cle];
};

const LIMITES = [
  { cle: "youtube", nom: "YouTube", re: /^https?:\/\/(www\.|m\.)?youtube\.com\//i, get min() { return limiteMinutes("youtube"); } },
  { cle: "pinterest", nom: "Pinterest", re: /^https?:\/\/([a-z]+\.)?(pinterest\.[a-z.]+|pin\.it)\//i, get min() { return limiteMinutes("pinterest"); } },
].filter((l) => l.min > 0);

const limiteDe = (url) => LIMITES.find((l) => l.re.test(url || ""));

async function limitesEtat() {
  const { limites: e } = await chrome.storage.local.get("limites");
  return e && e.jour === limiteJour() ? e : { jour: limiteJour(), ms: {}, devant: [], vu: Date.now() };
}

async function limitesDevant(tabs) {
  const [fenetre, absent] = await Promise.all([
    chrome.windows.getLastFocused().catch(() => null),
    chrome.idle.queryState(120),
  ]);
  const sites = new Set();
  if (absent === "locked") return [];
  for (const t of tabs) {
    const l = limiteDe(t.url);
    if (!l) continue;
    const vu = t.active && fenetre && fenetre.focused && t.windowId === fenetre.id && absent === "active";
    if (vu || t.audible) sites.add(l.cle);
  }
  return [...sites];
}

// un relevé à la fois : deux événements proches compteraient deux fois le même temps
let limitesFile = Promise.resolve();
const limitesCompter = () => (limitesFile = limitesFile.then(limitesReleve, limitesReleve));

async function limitesReleve() {
  const e = await limitesEtat();
  const now = Date.now();
  const avant = e.devant.length;
  const tabs = await chrome.tabs.query({});
  // au plus 90 s entre deux relevés : un PC en veille ne compte pas
  const pas = Math.min(90_000, Math.max(0, now - e.vu));
  for (const c of e.devant) e.ms[c] = (e.ms[c] || 0) + pas;
  e.vu = now;
  const ouvert = tabs.some((t) => limiteDe(t.url) && !t.discarded && t.status !== "unloaded");
  e.devant = ouvert ? await limitesDevant(tabs) : [];
  await limitesGuetter(ouvert);
  if (avant || e.devant.length) await chrome.storage.local.set({ limites: e });
  for (const l of LIMITES) if ((e.ms[l.cle] || 0) >= l.min * 60_000) await limitesCouvrir(l);
}

async function limitesCouvrir(l, seul) {
  const accent = await accentTheme();
  const tabs = seul ? [seul] : await chrome.tabs.query({});
  for (const t of tabs) {
    if (limiteDe(t.url) !== l) continue;
    chrome.scripting
      .executeScript({ target: { tabId: t.id }, args: [l.nom, l.min, accent], func: (nom, min, accent) => (window.limiteDuJour = { nom, min, accent }) })
      .then(() => chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["limite.js"] }))
      .catch(() => {});
  }
}

// Un site limité ouvert quelque part : relevé toutes les 30 s et à chaque changement d'un onglet.
// Aucun : ni alarme ni écoute des onglets, sinon l'extension ne dormait jamais.
async function limitesGuetter(ouvert) {
  if (!ouvert) {
    chrome.tabs.onUpdated.removeListener(limitesOnglet);
    return chrome.alarms.clear("limites");
  }
  chrome.tabs.onUpdated.addListener(limitesOnglet);
  if (!(await chrome.alarms.get("limites"))) await chrome.alarms.create("limites", { periodInMinutes: 0.5 });
}

async function limitesOnglet(id, ch, t) {
  if (!ch.url && !("audible" in ch) && ch.status !== "complete") return;
  await limitesCompter();
  const l = limiteDe(t.url);
  if (!l || ch.status !== "complete") return;
  const e = await limitesEtat();
  if ((e.ms[l.cle] || 0) >= l.min * 60_000) limitesCouvrir(l, t);
}

if (LIMITES.length) {
  chrome.alarms.onAlarm.addListener((a) => a.name === "limites" && limitesCompter());
  chrome.tabs.onActivated.addListener(() => limitesCompter());
  chrome.windows.onFocusChanged.addListener(() => limitesCompter());
  chrome.idle.onStateChanged.addListener(() => limitesCompter());
  chrome.tabs.onUpdated.addListener(limitesOnglet);
  chrome.webNavigation.onCommitted.addListener((d) => d.frameId === 0 && limitesCompter(), {
    url: [{ hostSuffix: "youtube.com" }, { hostContains: "pinterest." }, { hostEquals: "pin.it" }],
  });
  limitesCompter();
} else chrome.alarms.clear("limites");
