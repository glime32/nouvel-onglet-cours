// Ornements du thème noir et or, calculés ici : aucune image du jeu. Repris de ~/claude/theme-sombre/apercus/silver/ornements.js.
const f1 = v => Math.round(v * 10) / 10;
const pol = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
const chemin = p => 'M' + p.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L');
function volute(x, y, a, L, k0, k1, p = 2, n = 90) {
  const pts = [], ds = L / n;
  for (let i = 0; i <= n; i++) {
    pts.push([x, y, a]);
    a += (k0 + (k1 - k0) * Math.pow(i / n, p)) * ds;
    x += Math.cos(a) * ds; y += Math.sin(a) * ds;
  }
  return pts;
}
function ruban(pts, w0, wm, w1, goutte = 0) {
  const g = [], d = [], n = pts.length - 1;
  pts.forEach(([x, y, a], i) => {
    const t = i / n, w = (t < .5 ? w0 + (wm - w0) * Math.sin(t * Math.PI) : w1 + (wm - w1) * Math.sin(t * Math.PI)) / 2;
    g.push([x - Math.sin(a) * w, y + Math.cos(a) * w]); d.push([x + Math.sin(a) * w, y - Math.cos(a) * w]);
  });
  const f = pts[n];
  return `<path d="${chemin(g.concat(d.reverse()))}Z"/>` + (goutte ? `<circle cx="${f1(f[0])}" cy="${f1(f[1])}" r="${goutte}"/>` : '');
}
const losange = (x, y, a, b = a) => `<path d="M${x - a} ${y}L${x} ${y - b}L${x + a} ${y}L${x} ${y + b}Z"/>`;
function etoile(cx, cy, R, n = 8, clair = '#F0DCAE', sombre = '#9A7440', creux = .13, court = .52, a0 = -Math.PI / 2) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = a0 + i * 2 * Math.PI / n, r = i % 2 ? R * court : R, m = Math.PI / n;
    const b = pol(cx, cy, r, a), g = pol(cx, cy, R * creux, a - m), d = pol(cx, cy, R * creux, a + m);
    s += `<path fill="${clair}" d="M${f1(cx)} ${f1(cy)}L${f1(g[0])} ${f1(g[1])}L${f1(b[0])} ${f1(b[1])}Z"/><path fill="${sombre}" d="M${f1(cx)} ${f1(cy)}L${f1(d[0])} ${f1(d[1])}L${f1(b[0])} ${f1(b[1])}Z"/>`;
  }
  return s;
}
const etoile4 = (cx, cy, r, c) => `<path fill="${c}" d="M${cx} ${cy - r}Q${cx + r * .14} ${cy - r * .14} ${cx + r} ${cy}Q${cx + r * .14} ${cy + r * .14} ${cx} ${cy + r}Q${cx - r * .14} ${cy + r * .14} ${cx - r} ${cy}Q${cx - r * .14} ${cy - r * .14} ${cx} ${cy - r}Z"/>`;
function engrenage(cx, cy, R, dents, c, o) {
  const p = [], h = R * .1;
  for (let i = 0; i < dents; i++) {
    const a = i * 2 * Math.PI / dents, u = 2 * Math.PI / dents;
    p.push(pol(cx, cy, R - h, a), pol(cx, cy, R, a + u * .16), pol(cx, cy, R, a + u * .42), pol(cx, cy, R - h, a + u * .58));
  }
  let bras = '';
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + .2, b = pol(cx, cy, R * .2, a), e = pol(cx, cy, R * .7, a);
    bras += `<path d="M${b.map(f1)}L${e.map(f1)}" stroke-width="${f1(R * .07)}"/>`;
  }
  return `<g opacity="${o}" stroke="${c}" fill="none"><path fill="${c}" stroke="none" fill-rule="evenodd" d="${chemin(p)}Z M${cx - R * .7} ${cy}a${R * .7} ${R * .7} 0 1 0 ${R * 1.4} 0a${R * .7} ${R * .7} 0 1 0 ${-R * 1.4} 0Z"/>${bras}<circle cx="${cx}" cy="${cy}" r="${R * .16}" stroke-width="${f1(R * .07)}"/></g>`;
}
function graduations(cx, cy, r0, r1, n, c, w = 1, saut = 0) {
  let d = '';
  for (let i = 0; i < n; i++) {
    if (saut && i % saut === 0) continue;
    const a = i * 2 * Math.PI / n, p = pol(cx, cy, r0, a), q = pol(cx, cy, r1, a);
    d += `M${f1(p[0])} ${f1(p[1])}L${f1(q[0])} ${f1(q[1])}`;
  }
  return `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
}
function pointilles(cx, cy, r, n, c, t = 1) {
  let s = '';
  for (let i = 0; i < n; i++) { const p = pol(cx, cy, r, i * 2 * Math.PI / n); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${i % 5 ? t : t * 1.7}"/>`; }
  return `<g fill="${c}">${s}</g>`;
}
const cercle = (cx, cy, r, c, w = 1, o = 1) => `<circle cx="${cx}" cy="${cy}" r="${f1(r)}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
// L'astrolabe en pièces, pour pouvoir en tourner une sans toucher aux autres. Chaque pièce ronde : centre, dessin.
function piecesAstrolabe(cx, cy, R, C) {
  const roue = (x, y, r, dents, o) => ({ x, y, dents, s: engrenage(x, y, r, dents, C.laiton, o) });
  const roues = [roue(cx - R * .75, cy - R * .5, R * .55, 34, .28), roue(cx + R * .42, cy - R * .92, R * .3, 26, .34), roue(cx + R * .6, cy + R * .95, R * .34, 28, .22)];
  // croissant : grand disque moins un disque décalé
  const r2 = R * .93, dx = -R * .105;
  const fond = C.fond || "#050505";
  const x = cx + dx * 1.6;
  const socle = `<path fill="${C.lune || C.or}" fill-rule="evenodd" d="M${cx - R} ${cy}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0ZM${cx + dx - r2} ${cy}a${r2} ${r2} 0 1 0 ${2 * r2} 0a${r2} ${r2} 0 1 0 ${-2 * r2} 0Z"/>`
    + cercle(cx, cy, R * .985, C.clair, .8, .7) + `<circle cx="${cx + dx}" cy="${cy}" r="${r2}" fill="${fond}"/>`
    + cercle(x, cy, R * .8, C.laiton, 1) + cercle(x, cy, R * .78, C.clair, 1.6) + cercle(x, cy, R * .675, C.or, 1.4);
  // couronne d'émail
  let couronne = pointilles(x, cy, R * .845, 120, C.or, .9);
  const n = 60, a0 = R * .69, a1 = R * .765;
  for (let i = 0; i < n; i++) {
    const u = 2 * Math.PI / n, a = i * u + u * .1, b = a + u * .8;
    couronne += `<path fill="${i % 5 === 0 ? C.email2 : C.email}" d="${chemin([pol(x, cy, a0, a), pol(x, cy, a1, a), pol(x, cy, a1, b), pol(x, cy, a0, b)])}Z"/>`;
  }
  let heures = '';
  const signes = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  signes.forEach((t, i) => {
    if (i % 3 === 2) return; // la place des médaillons
    const a = -Math.PI / 2 + (i + 1) * Math.PI / 6, p = pol(x, cy, R * .575, a);
    heures += `<text x="${f1(p[0])}" y="${f1(p[1])}" transform="rotate(${f1(a * 180 / Math.PI + 90)} ${f1(p[0])} ${f1(p[1])})" text-anchor="middle" dominant-baseline="central" fill="${C.chiffres || C.or}" font-size="${f1(R * .085)}" font-weight="500">${t}</text>`;
  });
  heures += cercle(x, cy, R * .48, C.or, 1.2) + graduations(x, cy, R * .485, R * .505, 120, C.laiton, .9) + graduations(x, cy, R * .485, R * .52, 24, C.or, 1.2);
  // quatre médaillons
  [0, 1, 2, 3].forEach(i => {
    const p = pol(x, cy, R * .48, i * Math.PI / 2), r = R * .07;
    heures += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="${C.email3}" stroke="${C.clair}" stroke-width="1.6"/>` + etoile(p[0], p[1], r * .72, 8, C.clair, C.or);
  });
  // rosace de cercles, comme un astrolabe
  let rosace = '';
  for (let i = 0; i < 6; i++) { const p = pol(x, cy, R * .2, i * Math.PI / 3); rosace += cercle(f1(p[0]), f1(p[1]), R * .2, C.laiton, .9, .8); }
  rosace += cercle(x, cy, R * .4, C.or, 1) + cercle(x, cy, R * .385, C.laiton, .7);
  rosace += `<circle cx="${x}" cy="${cy}" r="${R * .13}" fill="${fond}" stroke="${C.or}" stroke-width="1.2"/>`;
  let rais = '';
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, p = pol(x, cy, R * (i % 2 ? .092 : .112), a), g = pol(x, cy, R * .06, a - .17), e = pol(x, cy, R * .06, a + .17); rais += `<path d="${chemin([g, p, e])}Z"/>`; }
  rosace += `<g fill="${C.or}">${rais}</g><circle cx="${x}" cy="${cy}" r="${R * .05}" fill="${C.soleil}"/>`;
  const repere = `<path fill="${C.soleil}" d="M${f1(x - R * .63)} ${cy}l${f1(-R * .036)} ${f1(-R * .017)}v${f1(R * .034)}Z"/>`;
  return { roues, socle, repere, couronne: { x, y: cy, s: couronne }, heures: { x, y: cy, s: heures }, rosace: { x, y: cy, s: rosace } };
}
function poussiere(L, H, n, c, graine = 7, libre = () => true) {
  let s = '', g = graine;
  const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const x = al() * L, y = al() * H, r = .5 + al() * 1.1; if (libre(x, y)) s += al() > .82 ? `<g opacity="${f1(.25 + al() * .5)}">${etoile4(f1(x), f1(y), f1(4 + al() * 5), c)}</g>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" opacity="${f1(.2 + al() * .5)}" fill="${c}"/>`; }
  return s;
}
