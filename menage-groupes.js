// PW1a (1/01) : fermer une fois les vieux groupes gris « Claude · couleur ». Les adresses ne sont pas lues.
// Les fenêtres Claude d'aujourd'hui ont des groupes en couleur : elles ne sont pas touchées.
(async () => {
  const { menagePW1 } = await chrome.storage.local.get("menagePW1");
  if (menagePW1) return;
  const vieux = (await chrome.tabGroups.query({ color: "grey" })).filter((g) => g.title?.startsWith("Claude · "));
  for (const { id } of vieux) {
    const onglets = await chrome.tabs.query({ groupId: id });
    if (onglets.length) await chrome.tabs.remove(onglets.map((t) => t.id));
  }
  // aucun trouvé : Helium relit peut-être encore sa session, on regardera au prochain réveil
  if (vieux.length) await chrome.storage.local.set({ menagePW1: vieux.length });
})().catch((e) => console.debug("menage", e));
