/* Prose (lien direct de l'emploi du temps) : la dernière copie de la page s'affiche
   tout de suite par-dessus. Quand la vraie page a fini de se dessiner (cours présents
   dans la grille et stables), elle prend la place de la copie, une notification le dit,
   et la copie est remplacée par la nouvelle. Une page sans cours (grille pas encore
   arrivée) n'est jamais gardée ni montrée. */
(() => {
  "use strict";
  const CLE = "proseCopie";
  const lien = location.pathname + location.search;
  const debut = Date.now();
  let calque = null;
  let finie = false;

  chrome.storage.local.get(CLE).then(({ [CLE]: copies = {} }) => {
    const c = copies[lien];
    if (!c || finie || !c.html.includes('class="event')) return;
    calque = document.createElement("div");
    calque.style.cssText = `position:fixed;inset:0;z-index:2147483647;overflow:hidden;pointer-events:none;background:${c.fond}`;
    calque.innerHTML = c.html;
    document.documentElement.append(calque);
  });

  function garder() {
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll("script, iframe, noscript, object, embed, .infoPanel").forEach((e) => e.remove());
    for (const e of clone.querySelectorAll("*")) {
      for (const a of [...e.attributes]) if (/^on/i.test(a.name)) e.removeAttribute(a.name);
    }
    const fond = getComputedStyle(document.body).backgroundColor;
    chrome.storage.local.get(CLE).then(({ [CLE]: copies = {} }) => {
      copies[lien] = { html: clone.innerHTML, fond, quand: Date.now() };
      // seulement les trois liens les plus récents
      const garde = Object.fromEntries(Object.entries(copies).sort((a, b) => b[1].quand - a[1].quand).slice(0, 3));
      chrome.storage.local.set({ [CLE]: garde });
    });
  }

  let dernier = "";
  let stable = 0;
  const tic = setInterval(() => {
    // lien périmé : ne pas laisser l'ancienne copie affichée une minute, aller chercher le nouveau
    if (/Utilisateur inconnu ou mot de passe incorrect/.test(document.body?.innerText || "")) {
      clearInterval(tic);
      finie = true;
      calque?.remove();
      chrome.runtime.sendMessage({ type: "proseMort" }).catch(() => {});
      return;
    }
    const cours = document.querySelectorAll(".grilleData .event").length;
    const etat = cours + ":" + (document.body ? document.body.innerText.length : 0);
    stable = cours > 0 && etat === dernier ? stable + 1 : 0;
    dernier = etat;
    const prete = stable >= 3;
    const attente = Date.now() - debut;
    if (!prete && attente < 60e3) return;
    finie = true;
    if (calque) {
      calque.remove();
      calque = null;
      if (prete) chrome.runtime.sendMessage({ type: "proseAJour" }).catch(() => {});
    }
    // jour lent (vu le 23/12) : l'erreur ou les cours peuvent arriver après une minute
    if (!prete && attente < 240e3) return;
    clearInterval(tic);
    if (prete) garder();
  }, 500);
})();
