/* Posé dans la page qui contient une case Cloudflare. Le bouton flotte à côté, dans son propre calque : ni la case ni la page
   ne sont modifiées, et rien n'est jamais coché. Il s'en va dès que la vérification est passée. */
(() => {
  if (window.cfBouton || location.hostname === "debug.challenges.cloudflare.com") return;
  window.cfBouton = true;
  const debut = Date.now();
  const poses = new Map();

  const creer = () => {
    const hote = document.createElement("div");
    hote.style.cssText = "all:initial;position:absolute;z-index:2147483647;display:none";
    const o = hote.attachShadow({ mode: "closed" });
    o.innerHTML = `<style>button{all:unset;box-sizing:border-box;cursor:pointer;font:600 13px/1 system-ui,sans-serif;color:#ededed;background:#141416;border:1px solid #34343a;border-radius:999px;padding:9px 14px;white-space:nowrap}
      button:hover{background:#262626}button:focus-visible{outline:2px solid #ededed;outline-offset:2px}</style><button type="button" title="Ouvre la page de diagnostic de Cloudflare. Le résultat se note tout seul.">Bloqué ?</button>`;
    o.querySelector("button").addEventListener("click", (e) => {
      if (e.isTrusted) chrome.runtime.sendMessage({ type: "cfBloque", attente: Math.round((Date.now() - debut) / 1000) }).catch(() => {});
    });
    document.documentElement.append(hote);
    return hote;
  };

  const placer = () => {
    if (!chrome.runtime?.id) return arreter();
    const champs = [...document.querySelectorAll('input[name="cf-turnstile-response"], input[name="cf_challenge_response"]')];
    for (const [champ, hote] of poses) if (!champ.isConnected) hote.remove(), poses.delete(champ);
    for (const champ of champs) {
      const r = champ.parentElement.getBoundingClientRect();
      // vérification passée, ou case invisible : pas de bouton
      const utile = !champ.value && r.height >= 40 && r.width >= 100;
      if (!utile && !poses.has(champ)) continue;
      if (!poses.has(champ)) poses.set(champ, creer());
      const s = poses.get(champ).style;
      s.display = utile ? "block" : "none";
      if (!utile) continue;
      // la case fait 300 px ; son bloc prend souvent toute la largeur
      const droite = r.x + Math.min(r.width, 300) + 12;
      const place = droite + 100 < innerWidth;
      s.left = scrollX + (place ? droite : Math.max(8, r.x)) + "px";
      s.top = scrollY + (place ? r.y + r.height / 2 - 17 : r.bottom + 8) + "px";
    }
  };
  const minuteur = setInterval(placer, 700);
  const arreter = () => {
    clearInterval(minuteur);
    poses.forEach((h) => h.remove());
  };
  placer();
})();
