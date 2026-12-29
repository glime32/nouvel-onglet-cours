/* Limites du jour, réglées par « limites » dans cours.js ; sans ce réglage, rien ne tourne.
   Compte le temps d'un site quand son onglet est devant dans la fenêtre active (et qu'on n'est pas absent) ou
   quand il joue du son. Une vidéo lue dans une autre page ne compte pas. Passé la limite, limite.js couvre
   les onglets du site jusqu'à minuit.
   Un fichier chargé avant peut ajouter des sites (limitesEnPlus) : visible = l'onglet caché ne compte jamais,
   levee() = la limite ne vaut plus aujourd'hui, texte() = ce qui change sur le voile. */
const limiteJour = () => new Date().toLocaleDateString("sv");
const limiteMinutes = (cle) => {
  const r = self.NOUVEL_ONGLET?.limites || {};
  const v = r.vacances;
  return (v && limiteJour() >= v.du && limiteJour() <= v.au && v[cle]) || r[cle];
};

const LIMITES = [
  { cle: "youtube", nom: "YouTube", re: /^https?:\/\/(www\.|m\.)?youtube\.com\//i },
  { cle: "pinterest", nom: "Pinterest", re: /^https?:\/\/([a-z]+\.)?(pinterest\.[a-z.]+|pin\.it)\//i },
  ...(self.limitesEnPlus || []),
].filter((l) => limiteMinutes(l.cle) > 0);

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
    const devant = t.active && fenetre && fenetre.focused && t.windowId === fenetre.id;
    if ((devant && absent === "active") || (t.audible && (t.active || !l.visible))) sites.add(l.cle);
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
  for (const l of LIMITES) await limitesAppliquer(l, e);
}

async function limitesAppliquer(l, e, seul) {
  if ((e.ms[l.cle] || 0) < limiteMinutes(l.cle) * 60_000) return;
  await ((await l.levee?.(e.devant.includes(l.cle))) ? limitesDecouvrir(l) : limitesCouvrir(l, seul));
}

async function limitesCouvrir(l, seul) {
  const min = limiteMinutes(l.cle);
  const duree = min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min} min`;
  const textes = {
    haut: `${l.nom} · ${duree} par jour`,
    titre: "C'est fini pour aujourd'hui",
    bas: `${l.nom} revient demain, à minuit.`,
    fin: new Date().setHours(24, 0, 0, 0),
    accent: await accentTheme(),
    ...(await l.texte?.()),
  };
  const tabs = seul ? [seul] : await chrome.tabs.query({});
  for (const t of tabs) {
    if (limiteDe(t.url) !== l) continue;
    chrome.scripting
      .executeScript({ target: { tabId: t.id }, files: ["limite.js"] })
      .then(() => chrome.scripting.executeScript({ target: { tabId: t.id }, args: [textes], func: (t) => window.limitePoser(t) }))
      .catch(() => {});
  }
}

async function limitesDecouvrir(l) {
  for (const t of await chrome.tabs.query({}))
    if (limiteDe(t.url) === l) chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => window.limiteLever?.() }).catch(() => {});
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
  limitesAppliquer(l, await limitesEtat(), t);
}

if (LIMITES.length) {
  chrome.alarms.onAlarm.addListener((a) => a.name === "limites" && limitesCompter());
  chrome.tabs.onActivated.addListener(() => limitesCompter());
  chrome.windows.onFocusChanged.addListener(() => limitesCompter());
  chrome.idle.onStateChanged.addListener(() => limitesCompter());
  chrome.tabs.onUpdated.addListener(limitesOnglet);
  chrome.webNavigation.onCommitted.addListener((d) => d.frameId === 0 && limitesCompter(), {
    url: [{ hostSuffix: "youtube.com" }, { hostContains: "pinterest." }, { hostEquals: "pin.it" }, ...LIMITES.flatMap((l) => l.hote || [])],
  });
  limitesCompter();
} else chrome.alarms.clear("limites");
