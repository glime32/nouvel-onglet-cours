/* Page de diagnostic de Cloudflare, ouverte quand une case « Vérifiez que vous êtes humain » échoue : son résultat va dans le
   journal, il n'a rien à capturer. Lecture seule, la case reste à lui. Jamais l'adresse IP, l'identifiant de session ni le site
   qui bloquait. */
(async () => {
  const debut = Date.now();
  let dernier = "";
  // une ligne à chaque changement : une case lente se voit au temps entre « loading » et la suite
  while (Date.now() - debut < 90000) {
    await new Promise((r) => setTimeout(r, 1500));
    const t = document.body?.innerText || "";
    const entre = (de, a) => {
      const i = t.indexOf(de);
      if (i < 0) return "";
      const f = t.indexOf(a, i);
      return t
        .slice(i + de.length, f < 0 ? i + 600 : f)
        .replace(/\b\d{1,3}(\.\d{1,3}){3}\b|\b[\da-f]{0,4}(:[\da-f]{0,4}){3,7}\b|\b[\da-f]{16,}\b/gi, "(caché)")
        .replace(/\s+/g, " ")
        .trim();
    };
    const vu = {
      statut: /Turnstile Status:\s*(\S+)/.exec(t)?.[1] || "",
      verdict: entre("SECURITY CHECK", "Retest").slice(0, 300),
      details: entre("Diagnostic results", "©").slice(0, 480),
    };
    if (!vu.statut && !vu.verdict) continue;
    if (JSON.stringify(vu) === dernier) continue;
    dernier = JSON.stringify(vu);
    journal.noter("cloudflare_diagnostic", { ...vu, ms: Date.now() - debut });
  }
})();
