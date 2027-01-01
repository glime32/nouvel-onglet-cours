// IMS1a (1/01) : 4 images à droite de chaque recherche. Quand Startpage n'en envoie pas,
// on demande la page Images de la même recherche. Refus ou page illisible : rien ne s'affiche.
(async () => {
  const main = document.querySelector(".Layout main");
  const recherche = document.querySelector("#search input.search-form-input, #search input[type=text]")?.value.trim();
  const rubrique = new URLSearchParams(location.search).get("cat") || "web";
  if (innerWidth < 1300 || !recherche || rubrique !== "web" || !main?.querySelector(".w-gl .result")) return;
  if (main.querySelectorAll('img[src*="proxy-image"]').length >= 4) return;

  const reponse = await fetch(`/sp/search?${new URLSearchParams({ query: recherche, cat: "images" })}`);
  if (!reponse.ok) return;
  const texte = await reponse.text();
  const page = new DOMParser().parseFromString(texte, "text/html");
  let images = [...page.querySelectorAll('.image-container img[src*="proxy-image"]')].map((i) => {
    const vignette = i.getAttribute("src");
    return { vignette, lien: i.closest("a")?.getAttribute("href") || vignette };
  });
  // page dessinée par son script : les adresses sont dans les données
  if (!images.length) {
    const lire = (bloc) => JSON.parse(`"${bloc}"`);
    images = [...texte.matchAll(/"thumbnailUrl":"((?:[^"\\]|\\.)*)"/g)].map((m) => ({ vignette: lire(m[1]), lien: lire(m[1]) }));
  }
  images = images.filter((i) => [i.vignette, i.lien].every((a) => /^https?:$/.test(new URL(a, location.href).protocol))).slice(0, 4);
  if (!images.length) return;

  const bande = document.createElement("div");
  bande.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0 0 14px";
  for (const { vignette, lien } of images) {
    const a = Object.assign(document.createElement("a"), { href: lien });
    const img = Object.assign(document.createElement("img"), { src: vignette, alt: "" });
    img.style.cssText = "display:block;width:100%;height:128px;object-fit:cover;border-radius:6px;background:#141418";
    img.onerror = () => a.remove();
    a.append(img);
    bande.append(a);
  }
  let cote = main.querySelector(":scope > section + section");
  if (!cote) main.append((cote = document.createElement("section")));
  cote.prepend(bande);
})().catch((e) => console.debug("images", e));
