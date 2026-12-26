/* Fac, côté fond : range les fichiers du bouton « Tout télécharger », et garde
   Moodle et Prose connectés (toutes les 20 min, au démarrage et au retour devant
   le PC, pour un site utilisé dans les 7 derniers jours). Sans visite depuis plus
   longtemps, Moodle est quand même lu une fois par jour, pour les échéances
   (et les nouveaux fichiers si « nouveaux » est allumé dans cours.js).
   Session vivante : on la « touche ». Session morte : on repasse par CAS sans
   rien afficher, avec tes identifiants de ~/.config/fac/identifiants si CAS les
   redemande. Un refus de CAS arrête tout essai automatique pendant 24 h. */

const MOODLE_URL = "https://moodle.umontpellier.fr";
const CAS = "https://cas.umontpellier.fr";
// tout droit chez CAS : le détour par Moodle (et son « gateway ») coûte 3 à 5 s
const MOODLE_CAS = CAS + "/cas/login?service=" + encodeURIComponent(MOODLE_URL + "/login/index.php?authCAS=CAS");
const PROSE = "https://app.umontpellier.fr/prose-etudiant/protected/planning";
const RECENT = 7 * 24 * 3600e3;
const PAUSE_REFUS = 24 * 3600e3;
const HOTE_FAC = "com.glime.fac";
const PDF_VIEWER = "oemmndcbldboiebfnladdacbdfmadadm";
const PDF_MOODLE_RESTORE = "mgbnbkokcgdknokigliflddegnnnpmbg";
const CONNECTEE = ["touchée", "connectée", "reconnue par CAS", "connectée en arrière-plan"];

chrome.runtime.onMessage.addListener((m, sender, reponse) => {
  if (m.type === "telecharger") {
    telecharger(m.fichiers || []).then(reponse);
    return true;
  }
  if (m.type === "empreinte" && m.empreinte) {
    if (sender.id === chrome.runtime.id && (sender.url || "").startsWith(CAS + "/")) chrome.storage.local.set({ casEmpreinte: String(m.empreinte) });
    return false;
  }
  if (m.type === "sesskey" && m.sesskey) {
    chrome.storage.local.set({ sesskey: m.sesskey });
  }
  if (m.type === "identifiants") {
    // seulement pour la vraie page CAS, et pour nos propres scripts
    if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !(sender.url || "").startsWith(CAS + "/")) return false;
    identifiants().then(reponse);
    return true;
  }
  if (m.type === "proseAJour") {
    if ((sender.url || "").startsWith("https://proseconsult.umontpellier.fr/"))
      chrome.notifications.create("prose", { type: "basic", iconUrl: "icone.png", title: "Prose", message: "Emploi du temps à jour", priority: 0 });
    return false;
  }
  if (m.type === "proseLien" || m.type === "proseMort" || m.type === "proseSuivre") {
    lienProse(m, sender).then(reponse, () => reponse(false));
    return true;
  }
  if (m.type === "connecterFond") {
    // la page « Connexion… » de l'extension, quand Moodle demande de se connecter
    if (sender.id !== chrome.runtime.id || !(sender.url || "").startsWith(chrome.runtime.getURL("connexion.html"))) return false;
    connecterFond().then(reponse);
    return true;
  }
  if (m.type === "rafraichir" || m.type === "reconnecter") {
    rafraichir(m.type, m.type === "reconnecter").then(() => chrome.storage.local.get("facBilan")).then(({ facBilan }) => reponse(facBilan));
    return true;
  }
  return false;
});

// PDF Viewer vient de lire un PDF de Moodle en entier et le range lui-même :
// on lui donne le dossier de la matière (d'après la page du cours d'où vient le clic)
// et on le note comme téléchargé, pour que « Tout télécharger » ne le reprenne pas.
// PDF Moodle Restore, au démarrage : connexion sans onglet avant d'ouvrir la page CAS.
chrome.runtime.onMessageExternal.addListener((m, sender, reponse) => {
  if (!m) return false;
  if (sender.id === PDF_VIEWER && m.type === "rangerPdf") {
    rangerPdf(m).then(reponse);
    return true;
  }
  if (sender.id === PDF_MOODLE_RESTORE && m.type === "connecterMoodle") {
    connecterMoodle().then(reponse);
    return true;
  }
  return false;
});

async function connecterFond() {
  if (enCours) return { ok: false, etat: "déjà en cours" };
  enCours = true;
  const debut = Date.now();
  try {
    const c = await connexion(MOODLE_CAS, false);
    const k = c.ok && cleDe(c.corps);
    if (k) await chrome.storage.local.set({ sesskey: k });
    await chrome.storage.local.set({ facBilan: { moodle: c.etat, pour: "page Connexion", quand: Date.now() } });
    noterConnexion("page_connexion", { moodle: c.etat }, debut);
    return { ok: c.ok, url: c.url, etat: c.etat };
  } finally {
    enCours = false;
  }
}

async function connecterMoodle() {
  if (enCours) return { ok: false, etat: "déjà en cours" };
  enCours = true;
  const debut = Date.now();
  try {
    const etat = await moodle(false, true);
    await chrome.storage.local.set({ facBilan: { moodle: etat, pour: "PDF Moodle Restore", quand: Date.now() } });
    noterConnexion("pdf_moodle_restore", { moodle: etat }, debut);
    return { ok: CONNECTEE.includes(etat), etat };
  } finally {
    enCours = false;
  }
}

// La liste est relue juste avant chaque écriture, une à la fois : « Tout télécharger » et le passage du jour se croisent.
let listePdfs = Promise.resolve();
const noterPdfs = (urls) =>
  (listePdfs = listePdfs
    .then(async () => {
      const { telecharges = {} } = await chrome.storage.local.get("telecharges");
      for (const u of urls) telecharges[u] = Date.now();
      await chrome.storage.local.set({ telecharges });
    })
    .catch(() => {}));

async function rangerPdf({ url, referer }) {
  const propre = String(url || "").replace(/[?&]forcedownload=1/, "");
  if (!propre.startsWith(MOODLE_URL + "/pluginfile.php/")) return null;
  const { telecharges = {} } = await chrome.storage.local.get("telecharges");
  if (telecharges[propre]) return { deja: true };
  await noterPdfs([propre]);
  const id = (/^https:\/\/moodle\.umontpellier\.fr\/course\/view\.php\?(?:.*&)?id=(\d+)/.exec(referer || "") || [])[1];
  if (!id) return { dossier: "Moodle-S1" };
  let rangement = "cours-" + id;
  for (const g of (self.NOUVEL_ONGLET || {}).groupes || []) {
    for (const c of g.cours || []) if (String(c.id) === id) rangement = c.site || c.code || rangement;
  }
  return { dossier: "Moodle-S1/" + rangement };
}

async function telecharger(fichiers) {
  const pris = [];
  for (const f of fichiers) {
    if (!fichierMoodle(f.url)) continue;
    try {
      // uniquify : un fichier déjà là (peut-être annoté) n'est jamais écrasé
      await chrome.downloads.download({ url: f.url, filename: f.chemin, conflictAction: "uniquify", saveAs: false });
      pris.push(f.url);
    } catch {}
  }
  await noterPdfs(pris);
  return pris.length;
}

async function identifiants() {
  try {
    const r = await chrome.runtime.sendNativeMessage(HOTE_FAC, { cmd: "lire" });
    return r && r.ok ? { u: r.u, p: r.p } : null;
  } catch (e) {
    journal.erreur("hote_natif_absent", { hote: "fac", pour: "identifiants", cause: e });
    return null;
  }
}

// Étapes de la connexion en cours, pour le journal : jamais l'adresse ni le contenu
let facEtapes = [];
const etape = (quoi, debut, r, cause) =>
  facEtapes.push({ quoi, code: r ? r.status : 0, sur_cas: surFormulaireCas(r?.url), ms: Date.now() - debut, ...(cause && { cause }) });
function noterConnexion(par, bilan, debut) {
  const souci = Object.values(bilan).some((e) => !CONNECTEE.includes(e) && e !== "à jour" && !e.startsWith("onglet ouvert"));
  journal[souci ? "alerte" : "noter"]("connexion", { par, ...bilan, ms: Date.now() - debut, etapes: facEtapes.splice(0) });
}

// Suit les redirections et s'arrête aux en-têtes de la dernière page, sauf si on veut son texte
async function passer(url, lireCorps = false, options = {}) {
  const stop = new AbortController();
  const minuteur = setTimeout(() => stop.abort(), 25000);
  const debut = Date.now();
  const quoi = options.method ? "envoi" : url === MOODLE_CAS ? "cas" : url === PROSE ? "prose" : "accueil";
  try {
    const r = await fetch(url, { credentials: "include", cache: "no-store", signal: stop.signal, ...options });
    const corps = lireCorps ? await r.text() : "";
    etape(quoi, debut, r);
    return { url: r.url, ok: r.ok, code: r.status, corps };
  } catch (e) {
    etape(quoi, debut, null, e);
    return null;
  } finally {
    clearTimeout(minuteur);
    stop.abort();
  }
}

const surFormulaireCas = (url) => /^https:\/\/cas\.umontpellier\.fr\/.*login/.test(url || "");
const fichierMoodle = (url) => URL.canParse(url) && new URL(url).origin === MOODLE_URL && new URL(url).pathname.includes("/pluginfile.php/");
const cleDe = (html) => (/"sesskey":"(\w+)"/.exec(html || "") || [])[1];
const entites = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// Connexion complète sans page visible : départ (Moodle ou Prose) → CAS → formulaire
// rempli avec tes identifiants → retour sur le site. Renvoie la page d'arrivée.
async function connexion(depart, forcee) {
  // sans compte, Moodle ouvre quand même une session d'invité, avec sa clé
  const invite = (html) => depart === MOODLE_CAS && !html.includes("/login/logout.php") && html.includes("/login/index.php");
  const arrivee = (r, etat) =>
    invite(r.corps) ? { ok: false, etat: "revenue de CAS sans être connectée" } : { ok: true, etat, corps: r.corps, url: r.url };
  const p = await passer(depart, true);
  if (!p) return { ok: false, etat: "injoignable" };
  if (!surFormulaireCas(p.url)) return arrivee(p, "reconnue par CAS");

  const { casRefus = 0 } = await chrome.storage.local.get("casRefus");
  if (!forcee && Date.now() - casRefus < PAUSE_REFUS) return { ok: false, etat: "CAS a refusé récemment : pas de nouvel essai" };
  const id = await identifiants();
  if (!id) return { ok: false, etat: "CAS demande le mot de passe" };

  const action = /<form[^>]*id="fm1"[^>]*action="([^"]*)"/.exec(p.corps);
  const cible = action && new URL(entites(action[1]), p.url);
  // le mot de passe ne part que chez CAS
  if (!cible || cible.origin !== CAS) return { ok: false, etat: "formulaire CAS inconnu" };
  const champs = new URLSearchParams();
  for (const [balise] of p.corps.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const nom = /name="([^"]*)"/.exec(balise);
    const val = /value="([^"]*)"/.exec(balise);
    if (nom) champs.set(nom[1], val ? entites(val[1]) : "");
  }
  // l'empreinte de l'appareil, que la page CAS calcule (ClientJS) et qu'on a vue lors
  // d'une vraie connexion : envoyée vide, CAS croit à un nouvel appareil
  const { casEmpreinte } = await chrome.storage.local.get("casEmpreinte");
  if (casEmpreinte && champs.has("deviceFingerprint") && !champs.get("deviceFingerprint")) champs.set("deviceFingerprint", casEmpreinte);
  champs.set("username", id.u);
  champs.set("password", id.p);
  const r = await passer(cible.href, true, { method: "POST", body: champs });
  if (r && !surFormulaireCas(r.url)) return arrivee(r, "connectée en arrière-plan");
  // réseau coupé ou CAS en panne : ce n'est pas un refus, pas de pause de 24 h
  if (!r || r.code >= 500) return { ok: false, etat: "injoignable" };

  await chrome.storage.local.set({ casRefus: Date.now() });
  const refus = /loginErrorsPanel|banner-danger|alert-danger/.test(r.corps);
  const etat = refus ? "mot de passe refusé par CAS" : `CAS demande autre chose (un code ?)${casEmpreinte ? "" : ", sans empreinte"}`;
  chrome.notifications.create("fac-" + Date.now(), {
    type: "basic",
    iconUrl: "icone.png",
    title: "Connexion à la fac",
    message: refus
      ? "CAS a refusé ton mot de passe. Vérifie ~/.config/fac/identifiants. Plus d'essai automatique pendant 24 h."
      : "CAS demande une étape en plus. Connecte-toi une fois à la main ; plus d'essai automatique pendant 24 h.",
    priority: 2
  });
  return { ok: false, etat };
}

async function moodle(forcee, seulementCas = false) {
  const { sesskey } = await chrome.storage.local.get("sesskey");
  let debut = Date.now();
  if (sesskey) {
    try {
      const r = await fetch(`${MOODLE_URL}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=core_session_touch`, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(25000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([{ index: 0, methodname: "core_session_touch", args: {} }])
      });
      etape("entretien", debut, r);
      const j = await r.json();
      if (Array.isArray(j) && j[0] && j[0].error === false) return "touchée";
    } catch (e) {
      etape("entretien", debut, null, e);
    }
  }
  // une redirection = plus connecté
  debut = Date.now();
  const essai = await fetch(`${MOODLE_URL}/my/`, { credentials: "include", cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(25000) }).catch(() => null);
  etape("accueil", debut, essai);
  if (essai && essai.type !== "opaqueredirect" && essai.ok) {
    const p = await passer(`${MOODLE_URL}/my/`, true);
    const k = p && cleDe(p.corps);
    if (k) await chrome.storage.local.set({ sesskey: k });
    return "connectée";
  }
  // Onglet Moodle ou CAS ouvert : pas de connexion en douce (deux sessions se
  // croiseraient). La page ouverte se reconnecte toute seule au prochain clic.
  // (au démarrage, les onglets Moodle restaurés n'ont plus de session : seul un onglet CAS compte)
  const ouverts = await chrome.tabs.query({ url: seulementCas ? [CAS + "/*"] : [MOODLE_URL + "/*", CAS + "/*"] });
  if (ouverts.length && !forcee) return "onglet ouvert : reconnexion au prochain clic";
  const c = await connexion(MOODLE_CAS, forcee);
  const k = c.ok && cleDe(c.corps);
  if (k) await chrome.storage.local.set({ sesskey: k });
  return c.etat;
}

/* Le lien direct de Prose change (décembre 2026 : l'ancien ne marche plus). fac-prose.js donne celui du moment, le
   raccourci de Nouvel onglet s'en sert, et un lien mort renvoie une fois chercher le nouveau. */
const PROSE_DIRECT = /^https:\/\/proseconsult\.umontpellier\.fr\/direct\/\?data=[0-9a-f]+,\d+$/;
async function lienProse(m, sender) {
  const { proseLien } = await chrome.storage.local.get("proseLien");
  const { proseSuivre = 0, proseEssai = 0 } = await chrome.storage.session.get(["proseSuivre", "proseEssai"]);
  if (m.type === "proseSuivre") {
    await chrome.storage.session.set({ proseSuivre: Date.now() });
    return true;
  }
  if (m.type === "proseMort") {
    if (!(sender.url || "").startsWith("https://proseconsult.umontpellier.fr/direct/")) return false;
    const encore = Date.now() - proseEssai > 5 * 60e3;
    journal.alerte("prose_lien_mort", { encore });
    await chrome.storage.local.remove("proseLien");
    if (!encore) return false;
    await chrome.storage.session.set({ proseSuivre: Date.now(), proseEssai: Date.now() });
    await chrome.tabs.update(sender.tab.id, { url: PROSE });
    return true;
  }
  if (!(sender.url || "").startsWith("https://app.umontpellier.fr/prose-etudiant/") || !PROSE_DIRECT.test(m.lien)) return false;
  const suivre = Date.now() - proseSuivre < 180e3;
  journal.noter("prose_lien_appris", { nouveau: m.lien !== proseLien, suivre, ms: suivre ? Date.now() - proseSuivre : 0 });
  await chrome.storage.local.set({ proseLien: m.lien });
  await chrome.storage.session.remove("proseSuivre");
  return suivre;
}

async function prose(forcee) {
  const p = await passer(PROSE);
  if (!p) return "injoignable";
  if (!surFormulaireCas(p.url)) return "à jour";
  return (await connexion(PROSE, forcee)).etat;
}

// Helium refuse la redirection vers la page « Connexion… » quand la visite ne part pas de Moodle
// (une autre extension, un lien d'un autre site) : l'extension l'ouvre alors elle-même.
chrome.webNavigation.onErrorOccurred.addListener((d) => {
  const page = chrome.runtime.getURL("connexion.html");
  if (d.frameId !== 0 || d.url !== page || d.error !== "net::ERR_BLOCKED_BY_CLIENT") return;
  journal.noter("page_connexion_rouverte");
  chrome.tabs.update(d.tabId, { url: page }).catch(() => {});
});

let enCours = false;
async function rafraichir(par, forcee = false) {
  if (enCours) return;
  enCours = true;
  const debut = Date.now();
  try {
    const { vuMoodle = 0, vuProse = 0, echeances, echeancesEssai = 0 } = await chrome.storage.local.get(["vuMoodle", "vuProse", "echeances", "echeancesEssai"]);
    const bilan = {};
    const suivi = forcee || Date.now() - vuMoodle < RECENT;
    const duJour = !suivi && Date.now() - (echeances ? echeances.quand : 0) > 20 * 3600e3 && Date.now() - echeancesEssai > 3 * 3600e3;
    if (duJour) await chrome.storage.local.set({ echeancesEssai: Date.now() });
    if (suivi || duJour) bilan.moodle = await moodle(forcee);
    // réseau absent : cet essai ne compte pas, sinon Moodle attendrait 3 h
    if (duJour && bilan.moodle === "injoignable") await chrome.storage.local.set({ echeancesEssai });
    if (forcee || Date.now() - vuProse < RECENT) bilan.prose = await prose(forcee);
    await chrome.storage.local.set({ facBilan: { ...bilan, quand: Date.now() } });
    if (Object.keys(bilan).length) noterConnexion(par, bilan, debut);
    else journal.noter("connexion_sautee", { par, cause: "pas utilisés depuis 7 jours" });
    if (CONNECTEE.includes(bilan.moodle)) {
      const lues = echeancesMoodle();
      if (suivi) lues.then(pdfsDuJour).catch(() => {}).then(verifMoodleDuJour);
      else if ((self.NOUVEL_ONGLET || {}).nouveaux) lues.then(verifMoodleDuJour);
    }
    // au réveil, le Wi-Fi n'est souvent pas encore là : un seul nouvel essai 30 s plus tard
    if (par !== "reessai" && Object.values(bilan).includes("injoignable")) chrome.alarms.create("fac-reessai", { delayInMinutes: 0.5 });
  } finally {
    enCours = false;
  }
}

function armer() {
  chrome.alarms.create("fac", { periodInMinutes: 20 });
  chrome.idle.setDetectionInterval(15 * 60);
}

chrome.runtime.onStartup.addListener(() => {
  armer();
  // 30 s après le démarrage : les onglets restaurés et « PDF Moodle Restore » passent d'abord
  chrome.alarms.create("fac-depart", { delayInMinutes: 0.5 });
});
chrome.runtime.onInstalled.addListener(armer);
chrome.alarms.onAlarm.addListener((a) => {
  const par = { fac: "toutes_les_20_min", "fac-depart": "demarrage", "fac-reessai": "reessai" }[a.name];
  if (par) rafraichir(par);
});
// retour devant le PC (réveil, déverrouillage, après 15 min d'inactivité)
chrome.idle.onStateChanged.addListener((etat) => {
  if (etat === "active") rafraichir("retour_devant_le_pc");
});

chrome.webNavigation.onCompleted.addListener(
  (d) => {
    if (d.frameId !== 0) return;
    const cle = d.url.startsWith(MOODLE_URL) ? "vuMoodle" : "vuProse";
    chrome.storage.local.set({ [cle]: Date.now() });
  },
  { url: [{ hostEquals: "moodle.umontpellier.fr" }, { hostEquals: "app.umontpellier.fr", pathPrefix: "/prose-etudiant" }] }
);

/* Une fois par jour, hors partage de connexion : les PDF neufs ou modifiés des cours
   de cours.js vont dans Moodle-S1/<matière>, pour s'ouvrir sans attendre Moodle.
   PDF Viewer dit s'il a déjà le fichier (même sous un autre nom) et range les autres. */
const JOUR_PDF = 20 * 3600e3;
const echapperRe = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const RE_PLUGINFILE = new RegExp(echapperRe(MOODLE_URL) + "/pluginfile\\.php/[^\"'<>\\s]+", "g");
const nomPropre = (t) =>
  t.replace(/[\/\\:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 120) || "fichier";

async function reseauLimite() {
  try {
    const r = await chrome.runtime.sendNativeMessage(HOTE_FAC, { cmd: "reseau" });
    return !(r && r.ok && r.limitee === false);
  } catch (e) {
    journal.erreur("hote_natif_absent", { hote: "fac", pour: "reseau", cause: e });
    return true;
  }
}

async function pageTexte(url) {
  try {
    const r = await fetch(url, { credentials: "include", cache: "no-store" });
    return r.ok && !r.url.includes("/login/") && !surFormulaireCas(r.url) ? r.text() : null;
  } catch {
    return null;
  }
}

async function pluginfileDe(cmid) {
  const stop = new AbortController();
  try {
    const r = await fetch(`${MOODLE_URL}/mod/resource/view.php?id=${cmid}&redirect=1`, { credentials: "include", signal: stop.signal });
    if (fichierMoodle(r.url)) return r.url;
    if (!(r.headers.get("content-type") || "").includes("html")) return null;
    const m = (await r.text()).match(RE_PLUGINFILE);
    return m ? m[0] : null;
  } catch {
    return null;
  } finally {
    stop.abort();
  }
}

// url du PDF → sous-dossier (dossiers Moodle), comme le bouton « Tout télécharger »
async function pdfsDuCours(id) {
  const liens = new Map();
  const ajouter = (url, sous = "") => {
    const propre = entites(url).replace(/[?&]forcedownload=1/, "");
    try {
      if (/\.pdf$/i.test(new URL(propre).pathname) && !liens.has(propre)) liens.set(propre, sous);
    } catch {}
  };
  const ressources = await pageTexte(`${MOODLE_URL}/course/resources.php?id=${id}`);
  if (ressources === null) return null;
  const cmids = [...new Set([...ressources.matchAll(/mod\/resource\/view\.php\?id=(\d+)/g)].map((m) => m[1]))];
  for (let i = 0; i < cmids.length; i += 4) {
    for (const u of await Promise.all(cmids.slice(i, i + 4).map(pluginfileDe))) if (u) ajouter(u);
  }
  const dossiers = (await pageTexte(`${MOODLE_URL}/mod/folder/index.php?id=${id}`)) || "";
  for (const [, fid, nom] of dossiers.matchAll(/mod\/folder\/view\.php\?id=(\d+)"[^>]*>([^<]*)</g)) {
    const page = (await pageTexte(`${MOODLE_URL}/mod/folder/view.php?id=${fid}`)) || "";
    for (const [u] of page.matchAll(RE_PLUGINFILE)) if (u.includes("/mod_folder/content/")) ajouter(u, entites(nom).trim());
  }
  for (const [u] of ((await pageTexte(`${MOODLE_URL}/course/view.php?id=${id}`)) || "").matchAll(RE_PLUGINFILE)) ajouter(u);
  return liens;
}

let pdfsEnCours = false;
async function pdfsDuJour() {
  if (pdfsEnCours) return;
  pdfsEnCours = true;
  try {
    const { pdfsJour = 0 } = await chrome.storage.local.get("pdfsJour");
    if (Date.now() - pdfsJour < JOUR_PDF || (await reseauLimite())) return;
    const bilan = { connus: 0, ranges: 0, quand: Date.now() };
    for (const g of (self.NOUVEL_ONGLET || {}).groupes || []) {
      for (const c of g.cours || []) {
        if (!c.id) continue;
        const liens = await pdfsDuCours(c.id);
        if (liens === null) return; // plus connecté : au prochain rafraîchissement
        const { telecharges = {} } = await chrome.storage.local.get("telecharges");
        const dossier = "Moodle-S1/" + (c.site || c.code || "cours-" + c.id);
        for (const [url, sous] of liens) {
          if (telecharges[url]) continue;
          const nom = nomPropre(decodeURIComponent(new URL(url).pathname.split("/").pop()));
          const chemin = dossier + "/" + (sous ? nomPropre(sous) + "/" : "") + nom;
          const r = await chrome.runtime.sendMessage(PDF_VIEWER, { type: "connaitrePdf", url, chemin }).catch(() => null);
          // sans réponse sûre de PDF Viewer, on ne range rien (pas de doublons à l'aveugle)
          if (!r || r.erreur) return;
          await noterPdfs([url]);
          bilan[r.connu ? "connus" : "ranges"]++;
        }
      }
    }
    await chrome.storage.local.set({ pdfsJour: Date.now(), pdfsBilan: bilan });
  } finally {
    pdfsEnCours = false;
  }
}

