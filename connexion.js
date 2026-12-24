/* Moodle demande de se connecter : on se connecte en fond (seulement le formulaire
   CAS, 30 Ko, au lieu de la page et de ses 2,6 Mo), puis retour sur la page voulue.
   Sinon, la page CAS habituelle. Jamais deux essais en fond à moins d'une minute,
   sauf avec le bouton « Réessayer ». */
const MOODLE = "https://moodle.umontpellier.fr/";
const CAS_DIRECT = "https://cas.umontpellier.fr/cas/login?service=" + encodeURIComponent(MOODLE + "login/index.php?authCAS=CAS");
const CLE = "fac-connexion-fond";

const etat = document.getElementById("etat");
const bouton = document.getElementById("reessayer");
let tour = 0;

function dire(texte, avecBouton) {
  etat.textContent = texte;
  bouton.hidden = !avecBouton;
}

async function essayer() {
  const moi = ++tour;
  sessionStorage.setItem(CLE, String(Date.now()));
  dire("Connexion à Moodle…", false);
  const lent = setTimeout(() => dire("Moodle ou la page de connexion de la fac met du temps à répondre. Je continue d'essayer.", true), 5000);
  // une connexion en fond est peut-être déjà partie (au réveil) : on attend son tour
  const demander = async () => {
    for (;;) {
      const r = await chrome.runtime.sendMessage({ type: "connecterFond" }).catch(() => null);
      if (moi !== tour || !r || r.etat !== "déjà en cours") return r;
      await new Promise((fin) => setTimeout(fin, 1000));
    }
  };
  const r = await Promise.race([
    demander(),
    new Promise((fin) => setTimeout(() => fin(null), 15000))
  ]);
  clearTimeout(lent);
  if (moi !== tour) return;
  if (r && r.etat === "injoignable") return dire("Moodle ou la page de connexion de la fac ne répond pas. Vérifie le Wi-Fi, puis réessaie.", true);
  const bonne = r && r.ok && r.url && r.url.startsWith(MOODLE) && !r.url.includes("/login/");
  location.replace(bonne ? r.url : CAS_DIRECT);
}

bouton.addEventListener("click", essayer);
if (Date.now() - Number(sessionStorage.getItem(CLE) || 0) < 60e3) location.replace(CAS_DIRECT);
else essayer();
