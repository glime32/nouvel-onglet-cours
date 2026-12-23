/* Posé par limites-fond.js quand le temps du jour d'un site est passé : la page reste chargée
   mais un voile la couvre jusqu'à minuit, et toute vidéo est remise en pause. */
(() => {
  const { nom, min, accent } = window.limiteDuJour || { nom: location.hostname, min: 0 };
  const colorer = (h) => accent && h.style.setProperty("--voile-accent", accent);
  // déjà posé : il est rappelé toutes les 30 s, de quoi suivre un changement de thème
  const pose = document.getElementById("limite-du-jour");
  if (pose) return void colorer(pose);
  const duree = min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min} min`;
  const minuit = new Date();
  minuit.setHours(24, 0, 0, 0);

  const hote = document.createElement("div");
  hote.id = "limite-du-jour";
  hote.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:block";
  colorer(hote);
  const ombre = hote.attachShadow({ mode: "closed" });
  ombre.innerHTML = `<style>
    :host{all:initial}
    .v{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.97);backdrop-filter:blur(14px);
      color:#fff;font:16px/1.45 system-ui,sans-serif;text-align:center;cursor:default}
    .k{margin:0 0 10px;font-size:.82rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--voile-accent,#ededed)}
    h1{margin:0 0 12px;font:400 clamp(2.4rem,6vw,4rem)/1.1 Georgia,serif;color:#fff}
    p{margin:0;font-size:1.06rem;font-weight:520}
  </style>
  <div class="v"><div>
    <p class="k">${nom} · ${duree} par jour</p><h1>C'est fini pour aujourd'hui</h1>
    <p>${nom} revient demain, à minuit.</p>
  </div></div>`;

  const pause = () => {
    for (const m of document.querySelectorAll("video, audio")) if (!m.paused) m.pause();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  const poser = () => {
    if (Date.now() >= minuit.getTime()) return lever();
    if (!hote.isConnected) document.documentElement.append(hote);
    pause();
  };
  const lever = () => {
    clearInterval(tic);
    document.removeEventListener("play", pause, true);
    hote.remove();
  };
  document.addEventListener("play", pause, true);
  const tic = setInterval(poser, 2000);
  poser();
})();
