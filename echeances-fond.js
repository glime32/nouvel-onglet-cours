/* Prochaines échéances de Moodle, pour la carte de Nouvel onglet : relues à chaque passage de
   fac-fond.js (20 min au plus souvent), avec la session déjà ouverte. Lecture seule. Les travaux
   déjà rendus ne sont pas dans la réponse de Moodle. */

async function echeancesMoodle() {
  const { sesskey } = await chrome.storage.local.get("sesskey");
  if (!sesskey) return;
  const debut = Date.now();
  try {
    const r = await fetch(`${MOODLE_URL}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=echeances`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([
        { index: 0, methodname: "core_calendar_get_action_events_by_timesort", args: { timesortfrom: Math.floor(debut / 1000), limitnum: 50 } },
        { index: 1, methodname: "core_calendar_get_calendar_upcoming_view", args: { courseid: 1, categoryid: 0 } }
      ])
    });
    const [travaux, agenda] = await r.json();
    if (!travaux || travaux.error !== false) throw new Error("refus de Moodle : " + ((travaux && travaux.exception && travaux.exception.errorcode) || r.status));
    const triees = trierEcheances(travaux.data.events, agenda && agenda.error === false ? agenda.data.events : []);
    const liste = triees.filter((e) => e.groupe !== "autre").slice(0, 20);
    const ecartees = triees.filter((e) => e.groupe === "autre").map((e) => `${e.cours} : ${e.titre}`);
    await chrome.storage.local.set({ echeances: { quand: Date.now(), liste } });
    journal.noter("echeances", { nombre: liste.length, douteuses: liste.filter((e) => e.groupe === "doute").length, ecartees, agenda: !!agenda && agenda.error === false, ms: Date.now() - debut });
  } catch (e) {
    // l'ancienne liste reste, la page dit de quand elle date
    journal.alerte("echeances_illisibles", { cause: e, ms: Date.now() - debut });
  }
}

// « groupe » de cours.js ; un groupe à lettre cité seul est alors celui des autres. Sans réglage, tout est gardé.
const GROUPE_SIEN = (self.NOUVEL_ONGLET || {}).groupe;
// lettre en majuscule seulement : « groupe d'étude » n'est pas le groupe D
const GROUPE_AUTRE = /\b(?:[Gg]roupes?|GROUPES?|[Gg][Rr][Pp]?s?)\b[\s.:]*[A-H](?![\w'’])|\b(?:[Mm]aths?|MATHS?)[\s-][A-H](?![\w'’])|\b(?:CUPGE|PEIP|EEA)\b/;
const GROUPE_FLOU = /\b(?:groupes?|grp?s?)\b[\s.:]*(?:TD|TP)?[\s.:]*\d|tiers[\s-]*temps/i;

function groupeEcheance(e, connu) {
  if (!GROUPE_SIEN) return "sien";
  const texte = (t) => entites(t.replace(/<[^>]*>|&nbsp;/g, " "));
  const titre = texte([e.name, e.activityname, e.groupname].filter(Boolean).join(" "));
  const detail = texte(String(e.description || ""));
  if (GROUPE_SIEN.test(titre)) return "sien";
  if (GROUPE_AUTRE.test(titre)) return "autre";
  const cite = GROUPE_AUTRE.test(detail);
  if (GROUPE_SIEN.test(detail)) return cite ? "doute" : "sien";
  if (cite) return "autre";
  return GROUPE_FLOU.test(titre + " " + detail) || !connu ? "doute" : "sien";
}

function trierEcheances(travaux, agenda) {
  // un quiz donne « s'ouvre » et « se termine » : une seule carte, la date la plus tardive
  const parTravail = new Map();
  for (const e of travaux) {
    const cle = e.modulename && e.instance ? e.modulename + e.instance : "e" + e.id;
    if (!parTravail.has(cle) || parTravail.get(cle).timesort < e.timesort) parTravail.set(cle, e);
  }
  // de l'agenda, seulement ce que les profs écrivent à la main (contrôles) : les travaux sont déjà au-dessus
  const ecrits = agenda.filter((e) => !e.modulename && ["course", "group"].includes(e.eventtype));
  const titres = new Map();
  for (const g of (self.NOUVEL_ONGLET || {}).groupes || []) for (const c of g.cours || []) titres.set(String(c.id), c.titre);
  const siens = new Set([...titres.keys(), ...((self.NOUVEL_ONGLET || {}).infos || []).filter((i) => GROUPE_SIEN?.test(i.titre)).map((i) => String(i.id))]);
  const triees = [...parTravail.values(), ...ecrits]
    .map((e) => {
      const cours = e.course || {};
      const lien = [e.action && e.action.url, e.url, e.viewurl].find((u) => String(u || "").startsWith(MOODLE_URL + "/"));
      return {
        groupe: groupeEcheance(e, siens.has(String(cours.id))),
        titre: entites(String(e.activityname || e.name || "Sans titre")),
        cours: titres.get(String(cours.id)) || entites(String(cours.fullname || "Moodle")),
        fin: (e.timesort || e.timestart) * 1000,
        url: lien || MOODLE_URL + "/calendar/view.php?view=upcoming"
      };
    })
    .filter((e) => e.fin > Date.now())
    .sort((a, b) => a.fin - b.fin);
  // même titre, même cours, deux dates : sans doute une par groupe
  const cle = (e) => e.cours + "|" + e.titre.toLowerCase().trim();
  for (const e of triees) {
    if (e.groupe === "sien" && triees.some((x) => x !== e && x.groupe !== "autre" && cle(x) === cle(e) && x.fin !== e.fin)) e.groupe = "doute";
  }
  return triees;
}
