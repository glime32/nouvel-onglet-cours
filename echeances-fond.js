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
    const liste = trierEcheances(travaux.data.events, agenda && agenda.error === false ? agenda.data.events : []);
    await chrome.storage.local.set({ echeances: { quand: Date.now(), liste } });
    journal.noter("echeances", { nombre: liste.length, agenda: !!agenda && agenda.error === false, ms: Date.now() - debut });
  } catch (e) {
    // l'ancienne liste reste, la page dit de quand elle date
    journal.alerte("echeances_illisibles", { cause: e, ms: Date.now() - debut });
  }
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
  return [...parTravail.values(), ...ecrits]
    .map((e) => {
      const cours = e.course || {};
      const lien = [e.action && e.action.url, e.url, e.viewurl].find((u) => String(u || "").startsWith(MOODLE_URL + "/"));
      return {
        titre: entites(String(e.activityname || e.name || "Sans titre")),
        cours: titres.get(String(cours.id)) || entites(String(cours.fullname || "Moodle")),
        fin: (e.timesort || e.timestart) * 1000,
        url: lien || MOODLE_URL + "/calendar/view.php?view=upcoming"
      };
    })
    .filter((e) => e.fin > Date.now())
    .sort((a, b) => a.fin - b.fin)
    .slice(0, 20);
}
