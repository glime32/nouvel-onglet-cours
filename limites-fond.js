/* Limites du jour dans Helium (ses réponses du 16/12, JE4 : « sur le pc dans helium je veux que tu limite
   youtube a 1H30 par jour peut importe le contexte et je veux que tu limite pinterest sur pc a 10min par jour »).
   Compte le temps d'un site quand son onglet est devant dans la fenêtre active (et qu'on n'est pas absent) ou
   quand il joue du son. Les vidéos dans Moodle ou le site de révision ne comptent pas : seul l'onglet du site
   lui-même compte. Passé la limite, limite.js couvre ses onglets jusqu'à minuit. */
// 18/12 : « c les vacance passe youtube a 3h sur le lenovo » ; mêmes vacances que Rempart (Taches.vacances)
const enVacances = (d = new Date()) => d >= new Date("2026-12-18T00:00:00") && d < new Date("2027-01-04T00:00:00");

const LIMITES = [
  { cle: "youtube", nom: "YouTube", get min() { return enVacances() ? 180 : 90; }, re: /^https?:\/\/(www\.|m\.)?youtube\.com\//i },
  { cle: "pinterest", nom: "Pinterest", min: 10, re: /^https?:\/\/([a-z]+\.)?(pinterest\.[a-z.]+|pin\.it)\//i },
];
// son choix JE11a : en place le jeudi 17/12 au soir, après le CC2
const LIMITES_DEPUIS = new Date("2026-12-17T18:00:00").getTime();

const limiteJour = () => new Date().toLocaleDateString("sv");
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
  if (Date.now() < LIMITES_DEPUIS) return;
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

chrome.alarms.onAlarm.addListener((a) => a.name === "limites" && limitesCompter());
chrome.tabs.onActivated.addListener(() => limitesCompter());
chrome.windows.onFocusChanged.addListener(() => limitesCompter());
chrome.idle.onStateChanged.addListener(() => limitesCompter());
async function limitesOnglet(id, ch, t) {
  if (!ch.url && !("audible" in ch) && ch.status !== "complete") return;
  await limitesCompter();
  const l = limiteDe(t.url);
  if (!l || ch.status !== "complete" || Date.now() < LIMITES_DEPUIS) return;
  const e = await limitesEtat();
  if ((e.ms[l.cle] || 0) >= l.min * 60_000) limitesCouvrir(l, t);
}
chrome.tabs.onUpdated.addListener(limitesOnglet);
chrome.webNavigation.onCommitted.addListener((d) => d.frameId === 0 && limitesCompter(), {
  url: [{ hostSuffix: "youtube.com" }, { hostContains: "pinterest." }, { hostEquals: "pin.it" }],
});
limitesCompter();
