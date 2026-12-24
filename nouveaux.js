/* Pastille « 2 nouveaux fichiers » sur la carte d'un cours. Interrupteur : nouveaux, dans cours.js.
   verif-moodle.js note les fichiers, un clic sur la carte ou la page Moodle du cours les efface. */
(() => {
  const C = window.NOUVEL_ONGLET;
  if (!C?.nouveaux || !window.chrome?.storage) return;
  const cours = (C.groupes || []).flatMap((g) => g.cours);
  const cartes = new Map();
  document.querySelectorAll("#groupes a.piece").forEach((a, i) => {
    if (!cours[i]?.id) return;
    const cle = "nouveaux-" + cours[i].id;
    cartes.set(cle, a);
    a.addEventListener("click", () => chrome.storage.local.remove(cle));
  });

  function montrer(a, fichiers) {
    a.querySelector(".piece__nouveaux")?.remove();
    a.removeAttribute("title");
    const noms = Object.values(fichiers || {});
    if (!noms.length) return;
    const p = document.createElement("span");
    p.className = "piece__nouveaux";
    p.textContent = noms.length === 1 ? "1 nouveau fichier" : noms.length + " nouveaux fichiers";
    a.querySelector(".piece__paper").append(p);
    a.title = noms.slice(0, 10).join("\n") + (noms.length > 10 ? `\net ${noms.length - 10} autres` : "");
  }

  chrome.storage.local.get([...cartes.keys()]).then((r) => cartes.forEach((a, cle) => montrer(a, r[cle])));
  chrome.storage.onChanged.addListener((ch, zone) => {
    if (zone !== "local") return;
    for (const cle in ch) if (cartes.has(cle)) montrer(cartes.get(cle), ch[cle].newValue);
  });
})();
