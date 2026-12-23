// « Continuer sur », en haut du menu de l'icône. Absent si le lien entre les appareils n'est pas installé.
(async () => {
  const NOMS = { yoga: "Yoga", fixe: "PC fixe", a54: "A54" };
  const SUR = { yoga: "sur le Yoga", fixe: "sur le PC fixe", a54: "sur l'A54" };
  const mn = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const v = await chrome.runtime.sendMessage({ type: "lienVoir" }).catch(() => null);
  if (!v?.ici || !v.page) return;
  const etat = document.getElementById("lien-etat");
  if (v.t > 5) etat.textContent = `À ${mn(v.t)}`;
  document.getElementById("lien-boutons").append(
    ...Object.keys(NOMS)
      .filter((q) => q !== v.ici)
      .map((q) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "lien__bouton";
        b.textContent = NOMS[q];
        b.addEventListener("click", async () => {
          etat.textContent = "Envoi…";
          const r = await chrome.runtime.sendMessage({ type: "lienEnvoyer", vers: q }).catch(() => null);
          etat.textContent = r?.ok ? `Ouvert ${SUR[q]}${r.t ? ", à " + mn(r.t) : ""}` : r?.erreur || "Raté, réessaie";
        });
        return b;
      }),
  );
  document.getElementById("lien").hidden = false;
})();
