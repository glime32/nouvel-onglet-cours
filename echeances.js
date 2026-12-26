/* Carte « Prochaines échéances » : la liste vient de echeances-fond.js. Couleur d'accent à 3 jours ou moins. */
(() => {
  const bloc = document.getElementById("echeances");
  const { swatch, el } = window.NOUVEL_ONGLET_OUTILS || {};
  if (!bloc || !swatch || !window.chrome?.storage) return;
  const VISIBLES = 4;
  const minuit = (t) => new Date(t).setHours(0, 0, 0, 0);
  const jours = (t) => Math.round((minuit(t) - minuit(Date.now())) / 864e5);
  const date = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  const complet = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

  function montrer(e) {
    bloc.hidden = !e;
    if (!e) return;
    const liste = e.liste.filter((x) => x.fin > Date.now());
    const age = -jours(e.quand);
    const notes = [];
    if (liste.length > VISIBLES) notes.push(`${VISIBLES} sur ${liste.length}`);
    if (age > 1) notes.push(`lu il y a ${age} jours`);
    document.getElementById("t-echeances").textContent = ["Prochaines échéances", ...notes].join(" · ");
    const cartes = liste.slice(0, VISIBLES).map((x, i) => {
      const j = jours(x.fin);
      const quand = j === 0 ? "aujourd'hui" : j === 1 ? "demain" : date.format(x.fin);
      const li = swatch({ url: x.url, titre: x.titre, kicker: [quand, x.cours, ...(x.groupe === "doute" ? ["groupe à vérifier"] : [])].join(" · ") }, j <= 3 ? "violet" : "bleu", el("span", "fav__letter", j + " j"), "swatch--small", i);
      li.firstChild.title = `${x.titre}\n${x.cours}\n${complet.format(x.fin)}`;
      return li;
    });
    document.getElementById("liste-echeances").replaceChildren(...(cartes.length ? cartes : [el("li", "echeances__vide", "Rien de prévu sur Moodle")]));
  }

  const lire = () => chrome.storage.local.get("echeances").then(({ echeances }) => montrer(echeances));
  lire();
  chrome.storage.onChanged.addListener((ch, zone) => { if (zone === "local" && ch.echeances) lire(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lire(); });
})();
