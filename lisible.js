// L'assombrissement d'Helium (enable-force-dark) change les couleurs au dessin, sans regarder ce qu'il y a derrière : une ombre
// d'origine devient une lueur, et un texte foncé devient pâle sur un fond resté clair (bouton jaune, pastille, dessin SVG).
// Ici : les ombres colorées partent, et le texte posé sur un fond que le navigateur n'assombrit pas garde ses couleurs.
(() => {
  const racine = document.documentElement;
  if (document.contentType !== "text/html" || !document.body) return;
  // page qui a son propre mode sombre (ou qu'Étude habille) : Helium n'y touche pas, nous non plus
  if (/dark/.test(getComputedStyle(racine).colorScheme)) return;

  const rgba = (c) => (c.match(/^rgba?\((.*)\)$/)?.[1] || "").split(/[ ,/]+/).map(Number);
  const couches = (v) => v.split(/,(?![^()]*\))/);
  const lueur = (couche) => {
    const c = couche.match(/rgba?\([^)]*\)/)?.[0];
    if (!c) return false;
    const [r, v, b, a = 1] = rgba(c);
    const [, , flou = 0] = couche.replace(c, "").match(/-?[\d.]+px/g)?.map(parseFloat) || [];
    return flou >= 3 && a > 0.04 && Math.max(r, v, b) > 60;
  };
  const poser = (e, quoi, valeur) => e.style?.setProperty(quoi, valeur, "important");

  const ombres = (e, s) => {
    for (const quoi of ["box-shadow", "text-shadow"]) {
      const v = s.getPropertyValue(quoi);
      if (v === "none") continue;
      const toutes = couches(v);
      const gardees = toutes.filter((c) => !lueur(c));
      if (gardees.length < toutes.length) poser(e, quoi, gardees.join(",") || "none");
    }
    if (s.filter.includes("drop-shadow")) {
      const neuf = s.filter.replace(/drop-shadow\((?:[^()]|\([^()]*\))*\)/g, (d) => (lueur(d.slice(12, -1)) ? "" : d)).trim();
      if (neuf !== s.filter) poser(e, "filter", neuf || "none");
    }
  };

  const petit = (r) => r.width * r.height < innerWidth * innerHeight * 0.25;
  const couvre = (a, b) => a.left <= b.left + 2 && a.right >= b.right - 2 && a.top <= b.top + 2 && a.bottom >= b.bottom - 2;

  const texte = (e, s) => {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) return;
    const [r, v, b] = rgba(s.color);
    if (!(0.299 * r + 0.587 * v + 0.114 * b < 150)) return;
    const ici = e.getBoundingClientRect();
    if (!ici.width) return;
    for (let p = e, i = 0; p && p !== document.body && i < 5; p = p.parentElement, i++) {
      const [pr, pv, pb, pa = 1] = rgba(getComputedStyle(p).backgroundColor);
      if (pa >= 0.5) {
        const vif = Math.max(pr, pv, pb) - Math.min(pr, pv, pb) > 35 && 0.299 * pr + 0.587 * pv + 0.114 * pb > 150;
        if (vif && petit(p.getBoundingClientRect())) poser(p, "color-scheme", "only light");
        return;
      }
      for (const dessin of p.querySelectorAll(":scope > svg, :scope > img")) {
        const d = dessin.getBoundingClientRect();
        if (petit(d) && couvre(d, ici)) return poser(e, "color-scheme", "only light");
      }
    }
  };

  const file = new Set();
  let prevu = false;
  const passer = (delai) => {
    for (const e of file) {
      file.delete(e);
      if (e.isConnected && e instanceof Element) {
        const s = getComputedStyle(e);
        ombres(e, s);
        texte(e, s);
      }
      if (delai.timeRemaining() < 2) break;
    }
    prevu = false;
    if (file.size) prevoir();
  };
  const prevoir = () => {
    if (!prevu) prevu = !!requestIdleCallback(passer, { timeout: 1500 });
  };
  const ajouter = (e) => {
    file.add(e);
    for (const f of e.querySelectorAll("*:not(svg *)")) {
      if (file.size > 8000) break;
      file.add(f);
    }
    prevoir();
  };

  ajouter(document.body);
  let neufs = [];
  new MutationObserver((ms) => {
    if (!neufs.length) setTimeout(() => { neufs.splice(0).forEach(ajouter); }, 600);
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) neufs.push(n);
  }).observe(document.body, { childList: true, subtree: true });
})();
