/* Sites en pause (cours.js, revision.bloquer) pendant un bloc de travail : la page
   reste chargée, à la même place, mais un voile la couvre, les vidéos sont en pause
   et l'onglet est muet. Relancer une vidéo la remet en pause. À la pause ou à la
   fin de la séance le voile s'en va ; la vidéo ne repart pas toute seule. */
(() => {
  "use strict";
  if (window.voileSeance && window.voileSeance()) return;
  const vivant = () => {
    try {
      return !!chrome.runtime.id;
    } catch {
      return false;
    }
  };
  window.voileSeance = vivant;
  document.getElementById("voile-seance")?.remove();

  const site = location.hostname.replace(/^www\./, "");
  let seance = null;
  let hote = null;
  let tic = 0;
  let tours = 0;

  const enTravail = () => seance && seance.phase === "travail" && Date.now() < seance.fin;
  const mmss = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };

  function arreterMedias() {
    for (const m of document.querySelectorAll("video, audio")) if (!m.paused) m.pause();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  function bloquerLecture(e) {
    if (!vivant()) return finir();
    if (hote && e.target instanceof HTMLMediaElement) e.target.pause();
  }

  function construire() {
    hote = document.createElement("div");
    hote.id = "voile-seance";
    hote.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:block";
    const ombre = hote.attachShadow({ mode: "closed" });
    ombre.innerHTML = `<style>
      :host{all:initial}
      .v{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.96);backdrop-filter:blur(14px);
        color:#fff;font:16px/1.45 system-ui,sans-serif;text-align:center;cursor:default}
      .c{display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px}
      .k{margin:0;font-size:.82rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--voile-accent,#ededed)}
      h1{margin:0;font:400 clamp(2.4rem,6vw,4rem)/1.1 Georgia,serif;color:#fff}
      .i{margin:0;font-size:1.06rem;font-weight:520}
      button{margin-top:14px;padding:12px 20px;border:2px solid var(--voile-accent,#ededed);border-radius:14px;background:#0f0f11;color:#fff;
        font:600 1rem system-ui,sans-serif;cursor:pointer;box-shadow:5px 5px 0 var(--voile-accent,#ededed)}
      button:hover{background:#2a2a2e}
    </style>
    <div class="v"><div class="c">
      <p class="k"></p><h1>Pas maintenant</h1><p class="i"></p>
      <button type="button">Retour à mes révisions</button>
    </div></div>`;
    ombre.querySelector("button").addEventListener("click", () => {
      if (vivant()) chrome.runtime.sendMessage({ type: "rouvrir", garder: true }).catch(() => {});
    });
    hote.ombre = ombre;
  }

  function texte() {
    const o = hote.ombre;
    const fin = seance.bloc >= seance.blocs ? "à la fin de la séance" : "à la pause";
    o.querySelector(".k").textContent = `Bloc ${seance.bloc} sur ${seance.blocs} · ${seance.titre}`;
    o.querySelector(".i").textContent = `${site} revient dans ${mmss(seance.fin - Date.now())}, ${fin}.`;
  }

  // la réponse porte l'accent du thème : demandé toutes les 3 s, le voile suit un changement
  function prevenir(debut) {
    chrome.runtime.sendMessage({ type: "voile", debut }).then((accent) => {
      if (accent && hote) hote.style.setProperty("--voile-accent", accent);
    }).catch(() => {});
  }

  function couvrir() {
    if (!hote) construire();
    if (!hote.isConnected) document.documentElement.append(hote);
    texte();
    arreterMedias();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (!tic) {
      prevenir(true);
      tic = setInterval(battre, 1000);
    }
  }

  function decouvrir() {
    clearInterval(tic);
    tic = 0;
    if (hote) hote.remove();
    hote = null;
  }

  function finir() {
    decouvrir();
    document.removeEventListener("play", bloquerLecture, true);
    document.removeEventListener("playing", bloquerLecture, true);
  }

  // chaque seconde : compte à rebours, et toutes les 3 s la séance recoupe le son
  // et couvre les cadres arrivés depuis (lecteurs vidéo venus d'un autre site)
  function battre() {
    if (!vivant()) return finir();
    if (!enTravail()) return decouvrir();
    if (!hote.isConnected) document.documentElement.append(hote);
    texte();
    arreterMedias();
    if (++tours % 3 === 0 && !document.hidden) prevenir(false);
  }

  const suivre = () => (enTravail() ? couvrir() : decouvrir());

  document.addEventListener("play", bloquerLecture, true);
  document.addEventListener("playing", bloquerLecture, true);
  chrome.storage.local.get("seance").then(({ seance: s }) => {
    seance = s || null;
    suivre();
  });
  chrome.storage.onChanged.addListener((ch, zone) => {
    if (zone !== "local" || !ch.seance || !vivant()) return;
    seance = ch.seance.newValue || null;
    suivre();
  });
})();
