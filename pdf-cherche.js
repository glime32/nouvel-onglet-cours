/* Recherche dans les PDF de cours (Téléchargements/Moodle-S1), par l'hôte natif pdf-cherche :
   une barre sous les raccourcis, et un menu par matière (clic sur une matière ; double-clic = Moodle). */
(() => {
  "use strict";

  const C = window.NOUVEL_ONGLET;
  const HOTE = "com.glime.pdf";
  const MOODLE = "https://moodle.umontpellier.fr/course/view.php?id=";
  const $ = (id) => document.getElementById(id);
  if (!C || !$("pdfq")) return;

  const hoteOk = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendNativeMessage;
  const REDUIT = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COURT = { cm: "CM", poly: "POLY", td: "TD", tp: "TP", annale: "CC", corrige: "CORR", fiche: "FICHE" };
  const NOM = { cm: "cours", poly: "poly", td: "TD", tp: "TP", annale: "annale", fiche: "fiche" };
  const LOUPE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';

  const couleur = {};
  (C.groupes || []).forEach((g) => g.cours.forEach((c) => { couleur[c.site || c.code] = g.couleur === "violet" ? "violet" : "bleu"; }));

  function el(tag, cls, texte) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (texte != null) e.textContent = texte;
    return e;
  }
  function fleche() {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "pdfr__fleche");
    s.setAttribute("aria-hidden", "true");
    const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
    u.setAttribute("href", "#i-arrow");
    s.append(u);
    return s;
  }

  function hote(msg) {
    if (!hoteOk) return Promise.resolve({ ok: false, erreur: "hors extension" });
    return chrome.runtime.sendNativeMessage(HOTE, msg).catch((e) => ({ ok: false, erreur: String(e && e.message || e) }));
  }
  const ouvrir = (rel) => hote({ cmd: "ouvre", rel });
  const sansHote = "Recherche indisponible : l'hôte pdf-cherche n'est pas installé (hote/installer-pdf-cherche.sh).";

  function meta(r, avecMatiere) {
    const m = el("span", "pdfr__meta");
    const t = r.types.filter((x) => x !== "corrige");
    const bouts = [];
    if (r.numero != null && NOM[t[0]]) bouts.push(NOM[t[0]] + " " + r.numero);
    if (r.types.includes("corrige")) bouts.push("corrigé");
    if (r.annee) bouts.push(r.annee);
    if (r.pages) bouts.push(r.pages + (r.pages > 1 ? " pages" : " page"));
    if (avecMatiere) m.append(el("b", null, r.matiereNom), bouts.length ? " · " : "");
    m.append(bouts.join(" · "));
    return m;
  }

  function ligne(r) {
    const b = el("button", "pdfr group--" + (couleur[r.matiere] || "violet"));
    b.type = "button";
    const t = r.types.filter((x) => x !== "corrige");
    b.append(el("span", "pdfr__badge", COURT[t[0] || r.types[0]] || "PDF"));
    const txt = el("span", "pdfr__txt");
    txt.append(el("span", "pdfr__nom", r.libelle), meta(r, true));
    b.append(txt, fleche());
    b.addEventListener("click", () => ouvrir(r.rel));
    return b;
  }

  /* ---------- La barre, sous les raccourcis : une ligne fine tant qu'elle est vide ---------- */
  const zone = $("pdfq");
  zone.innerHTML = `<label class="pdfq__champ">${LOUPE}<input id="pdfq-in" type="search" placeholder="Chercher un PDF de cours" autocomplete="off" spellcheck="false" aria-label="Chercher un PDF de cours"><span class="pdfq__puce" id="pdfq-nb" hidden></span><kbd>/</kbd></label><div class="pdfq__liste" id="pdfq-liste" hidden></div>`;
  zone.hidden = false;
  const champ = $("pdfq-in");
  const liste = $("pdfq-liste");
  let tour = 0;
  let attente = 0;
  let choix = 0;

  const ouverte = () => zone.classList.toggle("is-ouverte", document.activeElement === champ || champ.value !== "");
  function choisir(i) {
    const lignes = [...liste.querySelectorAll(".pdfr")];
    if (!lignes.length) return;
    choix = (i + lignes.length) % lignes.length;
    lignes.forEach((l, k) => l.classList.toggle("is-sel", k === choix));
    lignes[choix].scrollIntoView({ block: "nearest" });
  }

  async function chercher() {
    const q = champ.value.trim();
    const n = ++tour;
    const nb = $("pdfq-nb");
    if (!q) { liste.hidden = true; liste.replaceChildren(); nb.hidden = true; return; }
    const r = await hote({ cmd: "cherche", q, max: 30 });
    if (n !== tour) return;
    liste.replaceChildren();
    nb.hidden = !r.ok;
    nb.textContent = r.ok ? r.resultats.length + " PDF" : "";
    if (!r.ok) {
      liste.append(el("p", "pdfq__vide", hoteOk ? sansHote : "La recherche ne marche que dans l'extension."));
    } else if (!r.resultats.length) {
      liste.append(el("p", "pdfq__vide", "Rien trouvé pour « " + q + " »."));
    } else {
      liste.append(...r.resultats.map(ligne));
    }
    liste.hidden = false;
    liste.style.maxHeight = Math.max(180, innerHeight - liste.getBoundingClientRect().top - 16) + "px";
    if (r.ok && r.resultats.length) choisir(0);
  }

  champ.addEventListener("input", () => {
    ouverte();
    clearTimeout(attente);
    attente = setTimeout(chercher, 120);
  });
  champ.addEventListener("focus", () => { ouverte(); if (champ.value) liste.hidden = false; });
  champ.addEventListener("blur", () => setTimeout(() => { if (!zone.contains(document.activeElement)) { liste.hidden = true; ouverte(); } }, 150));
  champ.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "ArrowDown") { e.preventDefault(); choisir(choix + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); choisir(choix - 1); }
    else if (e.key === "Enter") {
      const l = liste.querySelectorAll(".pdfr")[choix];
      if (l) l.click();
    } else if (e.key === "Escape") {
      if (champ.value) { champ.value = ""; chercher(); ouverte(); } else champ.blur();
    }
  });
  liste.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });

  /* ---------- Le menu d'une matière : elle monte au milieu en s'élargissant, le reste s'efface ---------- */
  let menu = null;

  function normal(s) {
    return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function ligneMenu(x) {
    const b = el("button", "mm__pdf");
    b.type = "button";
    b.append(el("b", null, x.libelle), el("small", null, [x.annee, x.pages ? x.pages + " p." : ""].filter(Boolean).join(" · ")));
    b.addEventListener("click", () => ouvrir(x.rel));
    return b;
  }

  function remplir(corps, d, nom) {
    corps.replaceChildren();
    const ess = el("div", "mm__ess");
    d.essentiel.forEach((g) => {
      const bloc = el("div");
      const k = el("p", "mm__kick", g.nom);
      k.append(el("span", null, String(g.pdfs.length)));
      bloc.append(k, ...g.pdfs.map(ligneMenu));
      ess.append(bloc);
    });
    if (!d.essentiel.length) ess.append(el("p", "pdfq__vide", "Pas de cours ni de TD de l'année pour " + nom + "."));
    corps.append(ess);
    const n = d.reste.reduce((s, g) => s + g.pdfs.length, 0);
    if (!n) return;
    const plier = el("button", "mm__plier");
    plier.type = "button";
    plier.setAttribute("aria-expanded", "false");
    plier.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-down"/></svg>';
    plier.append("Tout le reste · " + n + " PDF (" + d.reste.map((g) => g.nom.toLowerCase()).join(", ") + ")");
    const reste = el("div", "mm__reste");
    reste.hidden = true;
    d.reste.forEach((g) => {
      const p = el("p");
      p.append(el("em", null, g.nom));
      g.pdfs.forEach((x, i) => {
        if (i) p.append(el("i", null, "·"));
        const b = el("button", "mm__petit", x.libelle + (x.annee && !x.libelle.includes(x.annee.slice(0, 4)) ? " " + x.annee : ""));
        b.type = "button";
        b.addEventListener("click", () => ouvrir(x.rel));
        p.append(b);
      });
      reste.append(p);
    });
    plier.addEventListener("click", () => {
      reste.hidden = !reste.hidden;
      plier.setAttribute("aria-expanded", String(!reste.hidden));
      plier.classList.toggle("is-ouvert", !reste.hidden);
    });
    corps.append(plier, reste);
  }

  async function ouvrirMenu(a, c) {
    if (menu) return;
    const m = c.site || c.code;
    const coul = couleur[m] || "violet";
    const slot = a.closest(".slot");
    const r = slot.getBoundingClientRect();
    const cours = $("cours");
    const fond = [cours.querySelector(".cours__body"), cours.querySelector(".cue--up")].filter(Boolean);

    const voile = el("div", "pdfm");
    const tuile = el("ul", "pdfm__tuile group--" + coul);
    const copie = slot.cloneNode(true);
    copie.querySelector("a").removeAttribute("href");
    tuile.append(copie);
    tuile.style.width = Math.min(innerWidth - 32, r.width * 1.7) + "px";

    const panneau = el("div", "mm group--" + coul);
    const barre = el("div", "mm__barre");
    const filtre = el("label", "mm__champ");
    filtre.innerHTML = LOUPE;
    const entree = el("input");
    entree.type = "search";
    entree.placeholder = "Chercher dans " + c.titre + "…";
    entree.autocomplete = "off";
    entree.spellcheck = false;
    filtre.append(entree);
    const lien = el("a", "mm__lien", "Page Moodle ");
    lien.href = c.url || MOODLE + c.id;
    lien.append(fleche());
    const retour = el("button", "mm__lien mm__lien--gris", "Retour · Échap");
    retour.type = "button";
    barre.append(filtre, lien, retour);
    const corps = el("div", "mm__corps");
    corps.append(el("p", "pdfq__vide", "…"));
    panneau.append(barre, corps);
    voile.append(tuile, panneau);
    document.body.append(voile);
    slot.style.visibility = "hidden";
    menu = { voile, tuile, panneau, slot, fond, r };

    const f = tuile.getBoundingClientRect();
    if (!REDUIT) {
      tuile.animate([
        { transform: `translate(${r.left - f.left}px, ${r.top - f.top}px) scale(${r.width / f.width}, ${r.height / f.height})` },
        { transform: "none" }
      ], { duration: 480, easing: "cubic-bezier(.2,.9,.25,1)" });
      fond.forEach((x) => x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" }));
      panneau.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: 260, easing: "cubic-bezier(.2,.9,.25,1)", fill: "backwards" });
    } else {
      fond.forEach((x) => { x.style.opacity = "0"; });
    }
    setTimeout(() => entree.focus({ preventScroll: true }), REDUIT ? 0 : 480);

    voile.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });
    voile.addEventListener("click", (e) => { if (e.target === voile) fermerMenu(); });
    retour.addEventListener("click", fermerMenu);
    entree.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") { if (entree.value) { entree.value = ""; entree.dispatchEvent(new Event("input")); } else fermerMenu(); }
      if (e.key === "Enter") { const b = corps.querySelector(".mm__pdf, .pdfr"); if (b) b.click(); }
    });

    const d = await hote({ cmd: "matiere", m });
    if (menu?.voile !== voile) return;
    if (!d.ok) { corps.replaceChildren(el("p", "pdfq__vide", hoteOk ? sansHote : "Le menu ne marche que dans l'extension.")); return; }
    remplir(corps, d, c.titre);

    let n = 0;
    let minuteur = 0;
    entree.addEventListener("input", () => {
      clearTimeout(minuteur);
      const q = entree.value.trim();
      if (!q) { n++; remplir(corps, d, c.titre); return; }
      minuteur = setTimeout(async () => {
        const k = ++n;
        const res = await hote({ cmd: "cherche", q, max: 300 });
        if (k !== n || menu?.voile !== voile) return;
        const trouves = (res.resultats || []).filter((x) => x.matiere === m);
        corps.replaceChildren(...(trouves.length ? trouves.map(ligne) : [el("p", "pdfq__vide", "Rien trouvé pour « " + q + " » en " + c.titre + ".")]));
      }, 120);
    });
  }

  function fermerMenu() {
    if (!menu) return;
    const { voile, tuile, panneau, slot, fond, r } = menu;
    menu = null;
    const fin = () => {
      voile.remove();
      slot.style.visibility = "";
      fond.forEach((x) => { x.getAnimations().forEach((an) => an.cancel()); x.style.opacity = ""; });
    };
    if (REDUIT) return fin();
    const f = tuile.getBoundingClientRect();
    panneau.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
    fond.forEach((x) => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 120, easing: "ease-in", fill: "forwards" }));
    tuile.animate([
      { transform: "none" },
      { transform: `translate(${r.left - f.left}px, ${r.top - f.top}px) scale(${r.width / f.width}, ${r.height / f.height})` }
    ], { duration: 420, easing: "cubic-bezier(.45,.05,.2,1)", fill: "forwards" }).finished.then(fin, fin);
  }

  /* ---------- Les matières : un clic = le menu, un double-clic = la page Moodle ---------- */
  const tous = (C.groupes || []).flatMap((g) => g.cours);
  document.querySelectorAll("#groupes a.piece").forEach((a, i) => {
    const c = tous[i];
    if (!c) return;
    let minuteur = 0;
    a.addEventListener("click", (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      clearTimeout(minuteur);
      if (e.detail > 1) return;
      minuteur = setTimeout(() => ouvrirMenu(a, c), 260);
    });
    a.addEventListener("dblclick", () => {
      clearTimeout(minuteur);
      location.href = a.href;
    });
  });

  /* ---------- Clavier : / pour chercher, Échap pour fermer le menu ---------- */
  addEventListener("keydown", (e) => {
    if (menu && e.key === "Escape") { e.stopImmediatePropagation(); fermerMenu(); return; }
    if (menu) {
      if (!e.target.closest || !e.target.closest(".pdfm")) e.stopImmediatePropagation();
      return;
    }
    if (e.key !== "/" || e.ctrlKey || e.altKey || e.metaKey) return;
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if ($("ecran-raccourcis").hidden) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    champ.focus();
  }, true);
  addEventListener("wheel", (e) => { if (menu) e.stopImmediatePropagation(); }, { capture: true, passive: true });
})();
