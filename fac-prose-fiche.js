/* Prose : la fiche d'un cours cliqué est plus grande et lisible, et s'ouvre à côté
   du cours (à droite, sinon à gauche, sinon dessous ou dessus) pour ne jamais le cacher. */
(() => {
  "use strict";
  const MARGE = 8;
  const style = document.createElement("style");
  style.textContent = `
.infoPanel{width:380px!important;height:auto!important;max-height:calc(100% - ${2 * MARGE}px);overflow:auto!important;box-sizing:border-box;font-size:15px!important;line-height:1.45!important;padding:6px 10px!important;z-index:9999!important;border-width:2px!important}
.infoPanel>*{width:auto!important;height:auto!important;font-size:15px!important;padding:1px 0!important;white-space:normal!important}
.infoPanel .infoHeader{font-weight:700!important;font-size:17px!important;padding-bottom:6px!important}`;
  (document.head || document.documentElement).append(style);

  let sx = -1;
  let sy = -1;
  const suivre = (e) => {
    sx = e.clientX;
    sy = e.clientY;
  };
  document.addEventListener("pointermove", suivre, true);
  document.addEventListener("pointerdown", suivre, true);

  function coursSousLaSouris() {
    for (const e of document.querySelectorAll(".grilleData .event")) {
      const r = e.getBoundingClientRect();
      if (sx >= r.left && sx <= r.right && sy >= r.top && sy <= r.bottom) return r;
    }
    return null;
  }

  const lie = new WeakMap();

  function placer(p) {
    const grille = p.offsetParent;
    const r = coursSousLaSouris() || lie.get(p);
    if (!r || !grille) return;
    lie.set(p, r);
    const g = grille.getBoundingClientRect();
    const l = p.offsetWidth;
    const h = p.offsetHeight;
    const cours = { g: r.left - g.left, d: r.right - g.left, h: r.top - g.top, b: r.bottom - g.top };
    const dansX = (x) => Math.min(Math.max(MARGE, x), g.width - l - MARGE);
    const dansY = (y) => Math.min(Math.max(MARGE, y), g.height - h - MARGE);
    const places = [
      [cours.d + MARGE, dansY(cours.h), cours.d + MARGE + l <= g.width - MARGE],
      [cours.g - MARGE - l, dansY(cours.h), cours.g - MARGE - l >= MARGE],
      [dansX(cours.g), cours.b + MARGE, cours.b + MARGE + h <= g.height - MARGE],
      [dansX(cours.g), cours.h - MARGE - h, cours.h - MARGE - h >= MARGE],
    ];
    const [x, y] = places.find((c) => c[2]) || [dansX(cours.d + MARGE), dansY(cours.h)];
    p.dataset.place = `${Math.round(x)}px ${Math.round(y)}px`;
    p.style.left = Math.round(x) + "px";
    p.style.top = Math.round(y) + "px";
  }

  new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === "childList") {
        if (c.target.classList && c.target.classList.contains("infoPanel")) placer(c.target);
        for (const n of c.addedNodes) {
          if (n.classList && n.classList.contains("infoPanel")) placer(n);
        }
      } else if (c.target.classList.contains("infoPanel") && c.target.dataset.place !== `${c.target.style.left} ${c.target.style.top}`) {
        placer(c.target);
      }
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
})();
