// Page ouverte par « Continuer sur » (lien.js) : include_globs ne pose ce script que si l'adresse porte la marque.
// C'est la page qui dit quand elle est chargée : la tâche de fond, endormie, se réveillait parfois après.
(async () => {
  const url = location.href;
  const prise = await chrome.runtime.sendMessage({ type: "lienArrive", url }).catch(() => false);
  if (document.readyState !== "complete") await new Promise((ok) => addEventListener("load", ok, { once: true }));
  chrome.runtime.sendMessage({ type: "lienPret", url, prise }).catch(() => {});
})();
