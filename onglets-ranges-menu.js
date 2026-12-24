// Menu de l'icône : réglage du rangement et onglets rangés. Un clic rouvre l'onglet.
(() => {
  const $ = (id) => document.getElementById(id);
  const CHOIX = { 0: "Éteint", 3: "Après 3 jours", 7: "Après 7 jours" };
  let tout = false;

  function ligne(nom, etat, clic) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chaine";
    b.innerHTML = '<span class="chaine__nom"></span><span class="chaine__etat swatch__kicker"></span>';
    b.firstChild.textContent = nom;
    b.lastChild.textContent = etat;
    b.addEventListener("click", clic);
    const li = document.createElement("li");
    li.append(b);
    return li;
  }

  const age = (quand) => {
    const j = Math.floor((Date.now() - quand) / 864e5);
    return j < 1 ? "Aujourd'hui" : j < 2 ? "Hier" : `${j} jours`;
  };

  async function afficher() {
    const { rangJours, rangListe } = await chrome.storage.local.get({ rangJours: 0, rangListe: [] });
    $("l-rang-choix").replaceChildren(...Object.entries(CHOIX).map(([j, nom]) => {
      const li = ligne(nom, +j === rangJours ? "Choisi" : "", () => chrome.runtime.sendMessage({ type: "rangRegler", jours: +j }).catch(() => {}));
      li.firstChild.setAttribute("aria-pressed", +j === rangJours);
      return li;
    }));
    $("n-rang").textContent = rangListe.length + (rangListe.length > 1 ? " onglets" : " onglet");
    $("t-rang-liste").hidden = !rangListe.length;
    const vus = tout ? rangListe : rangListe.slice(0, 6);
    $("l-rang").replaceChildren(...vus.map((f) => {
      const li = ligne(f.titre, age(f.quand), () => chrome.runtime.sendMessage({ type: "rangRouvrir", id: f.id }).catch(() => {}));
      li.firstChild.title = "Rouvrir : " + f.titre;
      return li;
    }));
    if (vus.length < rangListe.length) $("l-rang").append(ligne(`Voir les ${rangListe.length - vus.length} autres`, "", () => { tout = true; afficher(); }));
  }

  chrome.storage.onChanged.addListener((ch, zone) => zone === "local" && (ch.rangJours || ch.rangListe) && afficher());
  afficher();
})();
