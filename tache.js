/* Une tâche du jour, en grand en haut de l'écran des raccourcis. Interrupteur : tache, dans cours.js.
   Elle reste jusqu'à ce qu'elle soit cochée ; cochée, elle reste barrée jusqu'au soir. */
(() => {
  const bloc = document.getElementById("tache");
  const outils = window.NOUVEL_ONGLET_OUTILS;
  if (!window.NOUVEL_ONGLET?.tache || !bloc || !outils) return;
  const { el } = outils;
  const CLE = "tache-jour";
  const aujourdhui = () => new Date().toLocaleDateString("sv");
  let edition = false;

  function lire() {
    try {
      const t = JSON.parse(localStorage.getItem(CLE));
      return t?.texte && (!t.fait || t.fait === aujourdhui()) ? t : null;
    } catch {
      return null;
    }
  }

  function noter(t) {
    if (t) localStorage.setItem(CLE, JSON.stringify(t));
    else localStorage.removeItem(CLE);
    montrer();
  }

  function saisie(t) {
    const champ = el("input", "tache__champ");
    champ.type = "text";
    champ.maxLength = 90;
    champ.autocomplete = "off";
    champ.placeholder = "Ta tâche du jour";
    champ.setAttribute("aria-label", "Ta tâche du jour");
    champ.value = t?.texte || "";
    let fini = false;
    // Retirer le champ déclenche encore « blur » : une seule fin
    const finir = (garder) => {
      if (fini) return;
      fini = true;
      edition = false;
      const texte = champ.value.trim();
      if (!garder) montrer();
      else noter(texte ? { texte, fait: texte === t?.texte ? t.fait : null } : null);
    };
    champ.addEventListener("focus", () => (edition = true));
    champ.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") finir(true);
      else if (e.key === "Escape") finir(false);
    });
    // Sans rien de changé, on ne redessine pas : un champ vide resterait sinon impossible à quitter
    champ.addEventListener("blur", () => {
      if (champ.value.trim() !== (t?.texte || "")) finir(true);
      else if (t) finir(false);
      else edition = false;
    });
    return champ;
  }

  function montrer() {
    if (edition) return;
    bloc.hidden = false;
    const t = lire();
    bloc.classList.toggle("is-faite", !!t?.fait);
    if (!t) return bloc.replaceChildren(saisie(null));

    const coche = el("button", "tache__coche");
    coche.type = "button";
    coche.setAttribute("role", "checkbox");
    coche.setAttribute("aria-checked", !!t.fait);
    coche.setAttribute("aria-label", "Tâche faite");
    coche.addEventListener("click", () => {
      noter({ texte: t.texte, fait: t.fait ? null : aujourdhui() });
      bloc.querySelector(".tache__coche").focus();
    });
    const texte = el("button", "tache__texte", t.texte);
    texte.type = "button";
    texte.title = "Changer la tâche (vide : l'enlever)";
    texte.addEventListener("click", () => {
      const champ = saisie(t);
      bloc.replaceChildren(champ);
      champ.focus();
    });
    bloc.replaceChildren(coche, texte);
  }

  // Espace et les flèches font défiler la page dans app.js : pas depuis la tâche
  bloc.addEventListener("keydown", (e) => e.stopPropagation());
  montrer();
  addEventListener("storage", (e) => { if (e.key === CLE) montrer(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) montrer(); });
})();
