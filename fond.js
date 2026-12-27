/* Tâche de fond de l'extension. Elle ne tourne que réveillée par un événement :
   une alarme de séance, un message de la page, ou une navigation vers les sites
   filtrés. Le reste du temps, rien. */
importScripts("recharge-seule.js", "journal.js");
journal.ouvrir("nouvel-onglet");
importScripts("cours.js", "seance.js", "fac-fond.js", "verif-moodle.js", "echeances-fond.js", "cloche.js", "youtube-fond.js", "onglet-ferme.js", "onglets-ranges.js", "whatsapp.js", "limites-fond.js", "cloudflare-fond.js", "lien.js", "theme-sites.js", "sombre-fond.js");
