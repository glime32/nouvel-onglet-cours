/* Le voile des limites du jour : la page reste chargée, couverte, et toute vidéo est remise en pause.
   limites-fond.js le pose par limitePoser(textes) et le lève par limiteLever() ; il part seul à l'heure « fin ». */
(() => {
  if (window.limitePoser) return;
  let hote = null;
  let ombre = null;
  let tic = 0;
  let fin = 0;
  let ecrit = "";

  const pause = () => {
    for (const m of document.querySelectorAll("video, audio")) if (!m.paused) m.pause();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  const lever = () => {
    if (!tic) return;
    clearInterval(tic);
    tic = 0;
    document.removeEventListener("play", pause, true);
    hote.remove();
  };
  const tenir = () => {
    if (fin && Date.now() >= fin) return lever();
    if (!hote.isConnected) document.documentElement.append(hote);
    pause();
  };

  window.limiteLever = lever;
  window.limitePoser = (t) => {
    if (!hote) {
      hote = document.createElement("div");
      hote.id = "limite-du-jour";
      hote.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:block";
      ombre = hote.attachShadow({ mode: "closed" });
    }
    if (t.accent) hote.style.setProperty("--voile-accent", t.accent);
    fin = t.fin || 0;
    const textes = `<p class="k">${t.haut}</p><h1>${t.titre}</h1><p>${t.bas}</p>`;
    if (textes !== ecrit) {
      ecrit = textes;
      ombre.innerHTML = `<style>
    :host{all:initial}
    .v{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.97);backdrop-filter:blur(14px);
      color:#fff;font:16px/1.45 system-ui,sans-serif;text-align:center;cursor:default}
    .k{margin:0 0 10px;font-size:.82rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--voile-accent,#ededed)}
    h1{margin:0 0 12px;font:400 clamp(2.4rem,6vw,4rem)/1.1 Georgia,serif;color:#fff}
    p{margin:0;font-size:1.06rem;font-weight:520}
  </style>
  <div class="v"><div>${textes}</div></div>`;
    }
    if (!tic) {
      document.addEventListener("play", pause, true);
      tic = setInterval(tenir, 2000) || 1;
    }
    tenir();
  };
})();
