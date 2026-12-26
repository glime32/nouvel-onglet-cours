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
// Une roue de l'astrolabe : dents fines, jante mince, bras courbes. Les engrènements se font sur le rayon r.
function rouage(cx, cy, r, dents, sens, trait, fond) {
  const m = 2 * r / dents, pas = 2 * Math.PI / dents, d = [];
  for (let i = 0; i < dents; i++) {
    const a = .05 + i * pas;
    d.push(pol(cx, cy, r - m * 1.1, a - pas * .33), pol(cx, cy, r, a - pas * .24), pol(cx, cy, r + m * .85, a - pas * .1), pol(cx, cy, r + m * .85, a + pas * .1), pol(cx, cy, r, a + pas * .24), pol(cx, cy, r - m * 1.1, a + pas * .33));
  }
  const ri = r * .8, rm = r * .24, u = Math.PI / 3, t = .42 * sens;
  let trous = '';
  for (let i = 0; i < 6; i++) {
    const a = .05 + i * u;
    const p1 = pol(cx, cy, ri, a + .088), p2 = pol(cx, cy, ri, a + u - .088), p3 = pol(cx, cy, rm, a + u - .34 - t), p4 = pol(cx, cy, rm, a + .34 - t);
    const q1 = pol(cx, cy, r * .5, a + u - .154 - t * .25), q2 = pol(cx, cy, r * .5, a + .154 - t * .25);
    trous += `M${p1.map(f1)}A${f1(ri)} ${f1(ri)} 0 0 1 ${p2.map(f1)}Q${q1.map(f1)} ${p3.map(f1)}A${f1(rm)} ${f1(rm)} 0 0 0 ${p4.map(f1)}Q${q2.map(f1)} ${p1.map(f1)}Z`;
  }
  return `<path d="${chemin(d)}Z${trous}" fill="${fond}" fill-rule="evenodd" stroke="${trait}" stroke-linejoin="round"/>`;
}
// L'astrolabe en pièces : le socle et sa carte du ciel ne bougent pas, les roues passent derrière, les anneaux devant.
// Une pièce : nom, dents (négatif : tourne à l'envers), centre, dessin.
function piecesAstrolabe(cx, cy, R, C) {
  const x = cx - R * .168, fond = C.fond || '#050505', rt = R * .47, grave = `color-mix(in srgb, ${C.clair} 42%, ${fond})`;
  const fer = `color-mix(in srgb, ${C.laiton} 34%, ${fond})`;
  const roue = (px, py, r, dents, sens) => ({ nom: 'roue' + dents, dents: -dents, x: px, y: py, s: rouage(px, py, r, dents, sens, C.laiton, fer) });
  const roues = [roue(cx - R * .75, cy - R * .5, R * .53, 56, 1), roue(cx + R * .42, cy - R * .92, R * .29, 32, -1), roue(cx + R * .6, cy + R * .95, R * .33, 36, 1)];
  // tympan : cercles de hauteur et arcs d'azimut du ciel de Montpellier (43,6° nord)
  const phi = 43.6 * Math.PI / 180, eq = rt * Math.tan((90 - 23.44) * Math.PI / 360), proj = (z) => eq * Math.tan(z / 2);
  let t = '';
  for (let h = 0; h <= 80; h += 10) {
    const z = Math.PI / 2 - h * Math.PI / 180, c = Math.PI / 2 - phi, bas = proj(c - z), haut = proj(c + z);
    t += cercle(x, f1(cy + (bas + haut) / 2), (haut - bas) / 2, h ? grave : C.clair, h ? .8 : 1.1, h ? .9 : .8);
  }
  const zen = proj(Math.PI / 2 - phi), nad = -eq / Math.tan((Math.PI / 2 - phi) / 2), mil = (zen + nad) / 2, demi = (zen - nad) / 2;
  for (let az = 15; az < 180; az += 15) {
    const k = demi / Math.tan(az * Math.PI / 180);
    t += cercle(f1(x + k), f1(cy + mil), Math.hypot(demi, k), grave, .7, .6);
  }
  t = `<clipPath id="tympan"><circle cx="${x}" cy="${cy}" r="${f1(rt)}"/></clipPath><g clip-path="url(#tympan)">${t}</g>` + cercle(x, cy, eq, grave, .9) + cercle(x, cy, rt, C.or, 1.3);
  const r2 = R * .93, xc = cx - R * .105;
  const socle = `<path fill="${C.lune || C.or}" fill-rule="evenodd" d="M${cx - R} ${cy}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0ZM${xc - r2} ${cy}a${r2} ${r2} 0 1 0 ${2 * r2} 0a${r2} ${r2} 0 1 0 ${-2 * r2} 0Z"/>`
    + cercle(cx, cy, R * .985, C.clair, .8, .7) + `<circle cx="${xc}" cy="${cy}" r="${r2}" fill="${fond}"/>`
    + cercle(x, cy, R * .8, C.clair, 1.5) + cercle(x, cy, R * .675, C.or, 1.2) + t;
  // limbe : degrés, cinq en cinq, quinze en quinze
  const couronne = cercle(x, cy, R * .845, C.laiton, .9) + graduations(x, cy, R * .815, R * .835, 180, C.laiton, .9)
    + graduations(x, cy, R * .69, R * .72, 360, C.laiton, .9, 5) + graduations(x, cy, R * .69, R * .738, 72, C.clair, 1) + graduations(x, cy, R * .69, R * .765, 24, C.or, 2)
    + pointilles(x, cy, R * .782, 72, C.or, .9);
  const heures = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].map((t, i) => {
    const a = -Math.PI / 2 + (i + 1) * Math.PI / 6, p = pol(x, cy, R * .575, a).map(f1);
    return `<text x="${p[0]}" y="${p[1]}" transform="rotate(${f1(a * 180 / Math.PI + 90)} ${p})" text-anchor="middle" dominant-baseline="central" fill="${C.chiffres || C.or}" font-size="${f1(R * .08)}" font-weight="500">${t}</text>`;
  }).join('')
    + graduations(x, cy, R * .485, R * .505, 144, C.laiton, .9) + graduations(x, cy, R * .485, R * .52, 24, C.or, 1.2);
  // araignée : anneau de l'écliptique décentré, traverse, pointes en flamme
  const cap = rt * .985, tan1 = eq * Math.tan((90 - 23.44) * Math.PI / 360), ce = -(cap - tan1) / 2, re = (cap + tan1) / 2, ep = R * .03;
  const ey = cy + ce;
  const anneau = (px, py, r, e) => `M${f1(px - r)} ${f1(py)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0ZM${f1(px - r + e)} ${f1(py)}a${f1(r - e)} ${f1(r - e)} 0 1 1 ${f1(2 * (r - e))} 0a${f1(r - e)} ${f1(r - e)} 0 1 1 ${f1(-2 * (r - e))} 0Z`;
  const plein = `color-mix(in srgb, ${C.or} 30%, ${fond})`;
  let s = `<path d="${anneau(x, ey, re, ep)}" fill="${plein}" stroke="${C.or}" stroke-width="1.1" fill-rule="evenodd"/>` + graduations(x, ey, re - ep, re - ep * .5, 72, C.or, .8) + graduations(x, ey, re - ep, re, 12, C.clair, 1.4);
  // couronne basse du tropique, reliée à l'écliptique
  const arc = (r, a, b, s2) => { const p = pol(x, cy, r, a), q = pol(x, cy, r, b); return `${p.map(f1)}A${f1(r)} ${f1(r)} 0 0 ${s2} ${q.map(f1)}`; };
  const g = .5, e2 = R * .022;
  s += `<path d="M${arc(cap, g, Math.PI - g, 1)}L${arc(cap - e2, Math.PI - g, g, 0)}Z" fill="${plein}" stroke="${C.or}" stroke-width="1"/>`;
  s += `<path d="M${x - R * .012} ${f1(ey + re - ep)}V${f1(cy + cap - e2)}M${x + R * .012} ${f1(ey + re - ep)}V${f1(cy + cap - e2)}" stroke="${C.or}"/>`;
  s += `<path d="M${f1(x - re + ep * .9)} ${cy - R * .011}H${f1(x + re - ep * .9)}V${cy + R * .011}H${f1(x - re + ep * .9)}Z" fill="${plein}" stroke="${C.or}" stroke-width=".9"/>`;
  // une pointe part de (px,py) dans la direction a et se courbe : base large, bout fin, étoile au bout
  const pointe = (px, py, a, l, c) => {
    const w = R * .0065, n = [-Math.sin(a), Math.cos(a)], b = [px + Math.cos(a) * l + n[0] * c, py + Math.sin(a) * l + n[1] * c], m = [px + Math.cos(a) * l * .62 - n[0] * c * .35, py + Math.sin(a) * l * .62 - n[1] * c * .35];
    return `<path fill="${C.or}" d="M${f1(px + n[0] * w)} ${f1(py + n[1] * w)}Q${f1(m[0] + n[0] * w)} ${f1(m[1] + n[1] * w)} ${b.map(f1)}Q${f1(m[0] - n[0] * w)} ${f1(m[1] - n[1] * w)} ${f1(px - n[0] * w)} ${f1(py - n[1] * w)}Z"/>` + etoile4(f1(b[0]), f1(b[1]), R * .02, C.clair);
  };
  for (const [a, l, c] of [[-2.8, .13, .03], [-2.15, .09, -.03], [-1.2, .12, .035], [-.35, .1, -.03], [.5, .07, .03], [2.6, .1, -.03]]) s += pointe(...pol(x, ey, re - ep, a), a + Math.PI, R * l, R * c);
  for (const [a, l, c] of [[.2, .07, -.025], [2.95, .08, .03], [.85, .1, .035], [2.25, .075, -.03]]) s += pointe(...pol(x, ey, re, a), a, R * l, R * c);
  for (const [a, l, c] of [[1.2, .1, .03], [2.05, .13, -.035]]) s += pointe(...pol(x, cy, cap - e2, a), a + Math.PI, R * l, R * c);
  for (const [k, sg, c] of [[-.16, -1, .03], [.2, -1, -.025], [.12, 1, .03]]) s += pointe(x + R * k, cy + sg * R * .011, sg * Math.PI / 2, R * .08, R * c);
  s += `<circle cx="${x}" cy="${cy}" r="${R * .05}" fill="${fond}" stroke="${C.or}" stroke-width="1.2"/>` + etoile(x, cy, R * .044, 8, C.clair, C.or) + `<circle cx="${x}" cy="${cy}" r="${R * .012}" fill="${C.soleil}"/>`;
  const repere = `<path fill="${C.soleil}" d="M${f1(x - R * .632)} ${cy}l${f1(-R * .036)} ${f1(-R * .017)}v${f1(R * .034)}Z"/>`;
  const anneaux = [['couronne', 60, couronne], ['heures', -60, heures], ['araignee', -60, s]].map(([nom, dents, s]) => ({ nom, dents, x, y: cy, s }));
  return { x, roues, socle, repere, anneaux };
}
function poussiere(L, H, n, c, graine = 7, libre = () => true) {
  let s = '', g = graine;
  const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const x = al() * L, y = al() * H, r = .5 + al() * 1.1; if (libre(x, y)) s += al() > .82 ? `<g opacity="${f1(.25 + al() * .5)}">${etoile4(f1(x), f1(y), f1(4 + al() * 5), c)}</g>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" opacity="${f1(.2 + al() * .5)}" fill="${c}"/>`; }
  return s;
}
