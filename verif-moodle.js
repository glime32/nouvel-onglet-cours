/* Une fois par jour, quand Moodle est connecté : chaque cours de cours.js est relu
   (ressources, dossiers, sections des cours en tuiles) et comparé à ce qui était
   déjà là. Un fichier nouveau, ou dont la taille a changé, et que l'extension n'a
   pas déjà rangé, est annoncé une fois par une notification. La première passe
   prend l'état de départ (copie locale vérifiée complète le 25/11) et le compte
   comme téléchargé, pour que « Tout télécharger » ne refasse pas de doublons. */

const VERIF_JOUR = 20 * 3600e3;
const VERIF_NOTIF = "moodle-verif";
// la révision dans l'adresse change dès qu'un dossier bouge : on l'ignore
const sansRevision = (u) => u.split("?")[0].replace(/\/content\/\d+\//, "/content/0/");

async function tailleMoodle(url) {
  const stop = new AbortController();
  try {
    const r = await fetch(url, { credentials: "include", signal: stop.signal });
    return { url: r.url.split("?")[0], taille: +r.headers.get("content-length") || 0, type: r.headers.get("content-type") || "" };
  } catch {
    return null;
  } finally {
    stop.abort();
  }
}

async function ressourceMoodle(cmid) {
  const r = await tailleMoodle(`${MOODLE_URL}/mod/resource/view.php?id=${cmid}&redirect=1`);
  if (!r) return null;
  if (r.url.includes("/pluginfile.php/")) return r;
  if (!r.type.includes("html")) return null;
  const m = ((await pageTexte(`${MOODLE_URL}/mod/resource/view.php?id=${cmid}`)) || "").match(RE_PLUGINFILE);
  return m ? tailleMoodle(entites(m[0])) : null;
}

async function fichiersMoodle(id) {
  const vue = await pageTexte(`${MOODLE_URL}/course/view.php?id=${id}`);
  if (vue === null) return null;
  const pages = [vue];
  if (/format-tiles/.test(vue)) {
    for (let s = 1; s <= 15; s++) pages.push((await pageTexte(`${MOODLE_URL}/course/view.php?id=${id}&section=${s}`)) || "");
  }
  pages.push((await pageTexte(`${MOODLE_URL}/course/resources.php?id=${id}`)) || "");
  const tout = pages.join("\n");
  const ids = (re) => [...new Set([...tout.matchAll(re)].map((m) => m[1]))];

  const fichiers = new Map();
  const ajouter = (f, sous = "") => {
    if (f && f.url.includes("/pluginfile.php/")) fichiers.set(sansRevision(f.url), { ...f, sous });
  };
  const cmids = ids(/mod\/resource\/view\.php\?id=(\d+)/g);
  for (let i = 0; i < cmids.length; i += 4) {
    for (const f of await Promise.all(cmids.slice(i, i + 4).map(ressourceMoodle))) ajouter(f);
  }
  for (const fid of ids(/mod\/folder\/view\.php\?id=(\d+)/g)) {
    const page = (await pageTexte(`${MOODLE_URL}/mod/folder/view.php?id=${fid}`)) || "";
    const nom = entites((/<h2[^>]*>([^<]+)</.exec(page) || [])[1] || "").trim();
    const liens = [...new Set([...page.matchAll(RE_PLUGINFILE)].map(([u]) => entites(u).split("?")[0]).filter((u) => u.includes("/mod_folder/content/")))];
    for (const u of liens) ajouter(await tailleMoodle(u), nom);
  }
  return fichiers;
}

let verifEnCours = false;
async function verifMoodleDuJour() {
  if (verifEnCours) return;
  verifEnCours = true;
  try {
    const { verifJour = 0, moodleConnus, telecharges = {} } = await chrome.storage.local.get(["verifJour", "moodleConnus", "telecharges"]);
    if (Date.now() - verifJour < VERIF_JOUR) return;
    const depart = !moodleConnus;
    const connus = moodleConnus || {};
    const ranges = new Set(Object.keys(telecharges).map(sansRevision));
    const manque = [];
    const ajouts = {};
    for (const g of (self.NOUVEL_ONGLET || {}).groupes || []) {
      for (const c of g.cours || []) {
        if (!c.id) continue;
        const fichiers = await fichiersMoodle(c.id);
        if (fichiers === null) return; // plus connecté : au prochain rafraîchissement
        for (const [cle, f] of fichiers) {
          const avant = connus[cle];
          const change = avant !== undefined && f.taille && avant && f.taille !== avant;
          if (avant !== undefined && !change) continue;
          connus[cle] = f.taille;
          const nom = nomPropre(decodeURIComponent(f.url.split("/").pop()));
          if (!depart && NOUVEL_ONGLET.nouveaux) (ajouts["nouveaux-" + c.id] ||= {})[cle] = nom + (change ? " (changé)" : "");
          if (depart) telecharges[f.url] = telecharges[f.url] || Date.now();
          if (depart || (!change && ranges.has(cle)) || telecharges[f.url]) continue;
          manque.push({ cours: c.titre || c.court || c.code, id: c.id, nom: (f.sous ? nomPropre(f.sous) + "/" : "") + nom, change: !!change, taille: f.taille });
        }
      }
    }
    if (depart) await chrome.storage.local.set({ telecharges: { ...(await chrome.storage.local.get("telecharges")).telecharges, ...telecharges } });
    await chrome.storage.local.set({ moodleConnus: connus, verifJour: Date.now(), verifBilan: { quand: Date.now(), depart, manque } });
    const dejaLa = await chrome.storage.local.get(Object.keys(ajouts));
    for (const cle in ajouts) await chrome.storage.local.set({ [cle]: { ...dejaLa[cle], ...ajouts[cle] } });
    if (manque.length) annoncerManque(manque);
  } finally {
    verifEnCours = false;
  }
}

// page Moodle d'un cours ouverte : ses fichiers ne sont plus nouveaux
chrome.webNavigation.onCompleted.addListener(
  (d) => {
    const id = new URL(d.url).searchParams.get("id");
    if (d.frameId === 0 && id) chrome.storage.local.remove("nouveaux-" + id);
  },
  { url: [{ hostEquals: "moodle.umontpellier.fr", pathEquals: "/course/view.php" }] }
);

function annoncerManque(manque) {
  const parCours = new Map();
  for (const f of manque) parCours.set(f.cours, [...(parCours.get(f.cours) || []), f.nom.split("/").pop() + (f.change ? " (changé)" : "")]);
  const lignes = [...parCours].map(([cours, noms]) => `${cours} : ${noms.slice(0, 3).join(", ")}${noms.length > 3 ? ` et ${noms.length - 3} autres` : ""}`);
  const n = manque.length;
  chrome.storage.local.set({ verifOuvrir: manque[0].id });
  chrome.notifications.create(VERIF_NOTIF, {
    type: "basic",
    iconUrl: "icone.png",
    title: `Moodle : ${n} fichier${n > 1 ? "s" : ""} à prendre`,
    message: lignes.join("\n").slice(0, 400),
    priority: 1
  });
}

chrome.notifications.onClicked.addListener(async (id) => {
  if (id !== VERIF_NOTIF) return;
  const { verifOuvrir } = await chrome.storage.local.get("verifOuvrir");
  if (verifOuvrir) chrome.tabs.create({ url: `${MOODLE_URL}/course/view.php?id=${verifOuvrir}` });
  chrome.notifications.clear(id);
});
