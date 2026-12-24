// Page ouverte par « Continuer sur » (lien.js) : include_globs ne pose ce script que si l'adresse porte la marque.
chrome.runtime.sendMessage({ type: "lienArrive", url: location.href }).catch(() => {});
