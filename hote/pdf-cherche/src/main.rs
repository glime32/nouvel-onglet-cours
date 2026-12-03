use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::UNIX_EPOCH;

struct Matiere {
    dossier: &'static str,
    nom: &'static str,
    code: &'static str,
    alias: &'static [&'static str],
}

const MATIERES: &[Matiere] = &[
    Matiere { dossier: "algo", nom: "Algorithmique", code: "HAI101I", alias: &["algo", "algorithmique", "algorithme", "algorithmes", "hai101i", "hai101"] },
    Matiere { dossier: "pf", nom: "Programmation fonctionnelle", code: "HAI102I", alias: &["pf", "prog", "programmation", "fonctionnelle", "ocaml", "hai102i", "hai102"] },
    Matiere { dossier: "usi", nom: "Systèmes informatiques", code: "HAI103I", alias: &["usi", "systeme", "systemes", "unix", "shell", "python", "hai103i", "hai103"] },
    Matiere { dossier: "HAI104I", nom: "Automates", code: "HAI104I", alias: &["automate", "automates", "langages", "langage", "regex", "hai104i", "hai104"] },
    Matiere { dossier: "rai", nom: "Raisonnement et ensembles", code: "HAX101X", alias: &["rai", "raisonnement", "ensembles", "ensemble", "logique", "hax101x", "hax101"] },
    Matiere { dossier: "lin", nom: "Algèbre linéaire", code: "HAX102X", alias: &["lin", "algebre", "lineaire", "matrices", "matrice", "hax102x", "hax102"] },
    Matiere { dossier: "ana", nom: "Analyse", code: "HAX103X", alias: &["ana", "analyse", "hax103x", "hax103"] },
    Matiere { dossier: "geo", nom: "Géométrie", code: "HAX104X", alias: &["geo", "geometrie", "hax104x", "hax104"] },
    Matiere { dossier: "calc", nom: "Calculus", code: "HAX106X", alias: &["calc", "calcul", "calculus", "hax106x", "hax106"] },
];

const TYPES: &[(&str, &str, &[&str])] = &[
    ("cm", "Cours", &["cm", "cours", "magistral", "magistraux", "chap", "chapitre", "chapitres", "diaporama", "slides", "notes", "visio", "trace", "support", "amphi", "lecon", "lecons"]),
    ("poly", "Polys", &["poly", "polys", "polycopie"]),
    ("td", "TD", &["td", "tds", "feuille", "feuilles", "exercices", "exercice", "exos", "exo", "tdtp"]),
    ("tp", "TP", &["tp", "tps", "tdtp"]),
    ("annale", "Annales", &["annale", "annales", "exam", "examen", "examens", "partiel", "partiels", "cc", "ct", "controle", "controles", "session", "sujet", "sujets", "qcm"]),
    ("corrige", "Corrigés", &["corrige", "corriges", "correction", "corrections", "corr", "cor", "sol", "solution", "solutions"]),
    ("fiche", "Fiches", &["fiche", "fiches", "formulaire", "formulaires", "form", "rediger", "methode"]),
];

const VIDES: &[&str] = &["de", "du", "la", "le", "les", "des", "et", "en", "d", "l", "a", "au", "aux", "pour", "un", "une", "mes", "mon", "ma"];

fn sans_accent(c: char) -> &'static str {
    match c {
        'à' | 'â' | 'ä' | 'á' | 'ã' | 'å' => "a",
        'ç' => "c",
        'é' | 'è' | 'ê' | 'ë' => "e",
        'î' | 'ï' | 'í' | 'ì' => "i",
        'ô' | 'ö' | 'ó' | 'ò' | 'õ' => "o",
        'ù' | 'û' | 'ü' | 'ú' => "u",
        'ÿ' => "y",
        'œ' => "oe",
        'æ' => "ae",
        _ => "",
    }
}

fn normalise(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prec: Option<bool> = None;
    let mut minuscule = false;
    for c0 in s.chars() {
        if c0.is_uppercase() && minuscule {
            out.push(' ');
            prec = None;
        }
        minuscule = c0.is_lowercase();
        let Some(c) = c0.to_lowercase().next() else { continue };
        let r = sans_accent(c);
        if !r.is_empty() {
            if prec == Some(true) {
                out.push(' ');
            }
            out.push_str(r);
            prec = Some(false);
        } else if c.is_ascii_alphanumeric() {
            let chiffre = c.is_ascii_digit();
            if prec.is_some_and(|p| p != chiffre) {
                out.push(' ');
            }
            out.push(c);
            prec = Some(chiffre);
        } else {
            out.push(' ');
            prec = None;
        }
    }
    out
}

fn mots(s: &str) -> Vec<String> {
    normalise(s).split_whitespace().map(str::to_string).collect()
}

fn distance(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let (n, m) = (a.len(), b.len());
    let mut d = vec![vec![0usize; m + 1]; n + 1];
    for i in 0..=n {
        d[i][0] = i;
    }
    for j in 0..=m {
        d[0][j] = j;
    }
    for i in 1..=n {
        for j in 1..=m {
            let cout = usize::from(a[i - 1] != b[j - 1]);
            d[i][j] = (d[i - 1][j] + 1).min(d[i][j - 1] + 1).min(d[i - 1][j - 1] + cout);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                d[i][j] = d[i][j].min(d[i - 2][j - 2] + 1);
            }
        }
    }
    d[n][m]
}

// 1.0 exact, 0.7 début du mot, 0.5 faute de frappe
fn ressemble(q: &str, mot: &str) -> f32 {
    if q == mot {
        return 1.0;
    }
    let lq = q.chars().count();
    if lq >= 3 && mot.starts_with(q) && !q.chars().all(|c| c.is_ascii_digit()) {
        return 0.7;
    }
    if lq >= 5 {
        let lm = mot.chars().count();
        let tol = if lq >= 8 { 2 } else { 1 };
        if lm + tol >= lq && lm <= lq + tol && distance(q, mot) <= tol {
            return 0.6;
        }
    }
    0.0
}

fn meilleur(q: &str, liste: &[String]) -> f32 {
    liste.iter().map(|m| ressemble(q, m)).fold(0.0, f32::max)
}

struct Fiche {
    rel: String,
    taille: u64,
    mtime: u64,
    pages: u32,
    titre: String,
    texte: String,
}

struct Doc<'a> {
    f: &'a Fiche,
    matiere: Option<usize>,
    types: Vec<&'static str>,
    numero: Option<u32>,
    annee: Option<String>,
    libelle: String,
    m_nom: Vec<String>,
    m_titre: Vec<String>,
    m_texte: Vec<String>,
    doublon: bool,
}

fn racine() -> PathBuf {
    if let Ok(r) = std::env::var("PDF_CHERCHE_RACINE") {
        return PathBuf::from(r);
    }
    let home = std::env::var("HOME").unwrap_or_default();
    Path::new(&home).join("Téléchargements/Moodle-S1")
}

fn fichier_index() -> PathBuf {
    if let Ok(r) = std::env::var("PDF_CHERCHE_INDEX") {
        return PathBuf::from(r);
    }
    let base = std::env::var("XDG_CACHE_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|_| Path::new(&std::env::var("HOME").unwrap_or_default()).join(".cache"));
    base.join("pdf-cherche/index.json")
}

fn parcourir(dir: &Path, base: &Path, out: &mut Vec<(String, u64, u64)>) {
    let Ok(lecture) = fs::read_dir(dir) else { return };
    for e in lecture.flatten() {
        let p = e.path();
        let Ok(md) = e.metadata() else { continue };
        if md.is_dir() {
            parcourir(&p, base, out);
        } else if p.extension().is_some_and(|x| x.eq_ignore_ascii_case("pdf")) {
            let mtime = md.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs());
            if let Ok(rel) = p.strip_prefix(base) {
                out.push((rel.to_string_lossy().into_owned(), md.len(), mtime));
            }
        }
    }
}

fn lire_index() -> Vec<Fiche> {
    let Ok(s) = fs::read_to_string(fichier_index()) else { return vec![] };
    let Ok(Value::Array(v)) = serde_json::from_str::<Value>(&s) else { return vec![] };
    v.iter()
        .filter_map(|e| {
            Some(Fiche {
                rel: e["rel"].as_str()?.to_string(),
                taille: e["taille"].as_u64()?,
                mtime: e["mtime"].as_u64()?,
                pages: e["pages"].as_u64().unwrap_or(0) as u32,
                titre: e["titre"].as_str().unwrap_or("").to_string(),
                texte: e["texte"].as_str().unwrap_or("").to_string(),
            })
        })
        .collect()
}

fn ecrire_index(f: &[Fiche]) {
    let v: Vec<Value> = f
        .iter()
        .map(|e| json!({"rel": e.rel, "taille": e.taille, "mtime": e.mtime, "pages": e.pages, "titre": e.titre, "texte": e.texte}))
        .collect();
    let chemin = fichier_index();
    if let Some(d) = chemin.parent() {
        let _ = fs::create_dir_all(d);
    }
    let tmp = chemin.with_extension("tmp");
    if fs::write(&tmp, Value::Array(v).to_string()).is_ok() {
        let _ = fs::rename(&tmp, &chemin);
    }
}

fn sortie(cmd: &str, args: &[&str]) -> String {
    Command::new("nice")
        .arg("-n")
        .arg("10")
        .arg(cmd)
        .args(args)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).into_owned())
        .unwrap_or_default()
}

fn extraire(base: &Path, rel: &str, taille: u64, mtime: u64) -> Fiche {
    let p = base.join(rel);
    let p = p.to_string_lossy();
    let info = sortie("pdfinfo", &["-enc", "UTF-8", &p]);
    let champ = |nom: &str| {
        info.lines()
            .find_map(|l| l.strip_prefix(nom).map(|r| r.trim().to_string()))
            .unwrap_or_default()
    };
    let pages = champ("Pages:").parse().unwrap_or(0);
    let titre = champ("Title:");
    let mut texte = sortie("pdftotext", &["-f", "1", "-l", "1", "-q", "-enc", "UTF-8", &p, "-"]);
    texte = texte.split_whitespace().collect::<Vec<_>>().join(" ");
    if let Some((i, _)) = texte.char_indices().nth(1500) {
        texte.truncate(i);
    }
    Fiche { rel: rel.to_string(), taille, mtime, pages, titre, texte }
}

// relit le dossier ; seuls les PDF nouveaux ou changés passent par pdftotext
fn mise_a_jour() -> (Vec<Fiche>, usize) {
    let base = racine();
    let mut vus = vec![];
    parcourir(&base, &base, &mut vus);
    let mut anciens: HashMap<String, Fiche> = lire_index().into_iter().map(|f| (f.rel.clone(), f)).collect();
    let total_avant = anciens.len();
    let mut gardes = vec![];
    let mut a_lire = vec![];
    for (rel, taille, mtime) in vus {
        match anciens.remove(&rel) {
            Some(f) if f.taille == taille && f.mtime == mtime => gardes.push(f),
            _ => a_lire.push((rel, taille, mtime)),
        }
    }
    let nouveaux = a_lire.len();
    if !a_lire.is_empty() {
        let n = 4.min(a_lire.len());
        let morceaux: Vec<Vec<(String, u64, u64)>> = (0..n).map(|i| a_lire.iter().skip(i).step_by(n).cloned().collect()).collect();
        std::thread::scope(|s| {
            let fils: Vec<_> = morceaux
                .iter()
                .map(|m| s.spawn(|| m.iter().map(|(r, t, mt)| extraire(&base, r, *t, *mt)).collect::<Vec<_>>()))
                .collect();
            for f in fils {
                gardes.extend(f.join().unwrap_or_default());
            }
        });
    }
    if nouveaux > 0 || gardes.len() != total_avant {
        gardes.sort_by(|a, b| a.rel.cmp(&b.rel));
        ecrire_index(&gardes);
    }
    (gardes, nouveaux)
}

fn titre_utile(t: &str) -> String {
    let t = t.trim();
    let t = t.strip_prefix("Microsoft Word - ").unwrap_or(t);
    let n = normalise(t);
    if n.is_empty() || n.contains("untitled") || n.contains("sans titre") || t.ends_with(".dvi") || t.ends_with(".tex") || t.ends_with(".docx") || t.ends_with(".doc") || n.split_whitespace().count() > 14 {
        return String::new();
    }
    t.to_string()
}

fn libelle(nom: &str) -> String {
    let mut s = nom.trim_end_matches(".pdf").trim_end_matches(".PDF").to_string();
    for suffixe in [" (1)", " (2)", " (3)"] {
        if let Some(r) = s.strip_suffix(suffixe) {
            s = r.to_string();
        }
    }
    let s: String = s.chars().map(|c| if c == '_' || c == '-' { ' ' } else { c }).collect();
    let est_code = |w: &str| {
        let l = w.to_lowercase();
        (l.starts_with("hax") || l.starts_with("hai")) && l.len() >= 6 && l[3..6].chars().all(|c| c.is_ascii_digit())
    };
    let est_annee = |w: &str| {
        w.len() == 4 && w.parse::<u32>().is_ok_and(|n| (2000..=2099).contains(&n) || ((15..=40).contains(&(n / 100)) && n % 100 == n / 100 + 1))
    };
    let mut garde: Vec<String> = vec![];
    let mut prec = "";
    for w in s.split_whitespace() {
        let l = w.to_lowercase();
        let fin_annee = w.len() == 2 && w.parse::<u32>().is_ok() && est_annee(prec);
        prec = w;
        if est_code(w) || est_annee(w) || fin_annee || l == "annale" || l == "annales" {
            continue;
        }
        let tete: String = l.chars().take_while(|c| c.is_ascii_alphabetic()).collect();
        let reste = &w[tete.len()..];
        let mot = if ["td", "tp", "cc", "cm", "ct", "qcm"].contains(&tete.as_str()) && (reste.is_empty() || reste.chars().all(|c| c.is_ascii_digit())) {
            if reste.is_empty() { tete.to_uppercase() } else { format!("{} {}", tete.to_uppercase(), reste) }
        } else if tete == "chap" && reste.chars().all(|c| c.is_ascii_digit()) && !reste.is_empty() {
            format!("Chap. {reste}")
        } else if ["corr", "corrige", "correction", "sol"].contains(&l.as_str()) {
            "corrigé".to_string()
        } else {
            w.to_string()
        };
        garde.push(mot);
    }
    let s = if garde.is_empty() { s.split_whitespace().collect::<Vec<_>>().join(" ") } else { garde.join(" ") };
    let mut c = s.chars();
    match c.next() {
        Some(p) => p.to_uppercase().chain(c).collect(),
        None => s,
    }
}

fn types_de(m: &[String]) -> Vec<&'static str> {
    let mut t = vec![];
    for (i, w) in m.iter().enumerate() {
        let w = w.as_str();
        let suivant_chiffre = m.get(i + 1).is_some_and(|x| x.chars().all(|c| c.is_ascii_digit()));
        for (cle, _, alias) in TYPES {
            if alias.contains(&w) && !t.contains(cle) {
                if *cle == "corrige" && w == "cor" && m.len() > 6 {
                    continue;
                }
                t.push(*cle);
            }
        }
        if w == "td" && suivant_chiffre && !t.contains(&"td") {
            t.push("td");
        }
        for (debut, cle) in [("td", "td"), ("tp", "tp"), ("exam", "annale"), ("correction", "corrige"), ("corrige", "corrige")] {
            if w.len() >= debut.len() + 3 && w.starts_with(debut) && !t.contains(&cle) {
                t.push(cle);
            }
        }
    }
    if t.contains(&"td") && t.contains(&"tp") && m.iter().any(|w| w == "tdtp") {
        t.retain(|x| *x != "tp");
    }
    t
}

fn annee_de(m: &[String], paire_seule: bool) -> Option<String> {
    for (i, w) in m.iter().enumerate() {
        if w.len() == 4 && w.chars().all(|c| c.is_ascii_digit()) {
            let n: u32 = w.parse().ok()?;
            if (2000..=2099).contains(&n) {
                if let Some(s) = m.get(i + 1).and_then(|x| x.parse::<u32>().ok()) {
                    if s == (n % 100) + 1 || s == n + 1 {
                        return Some(format!("{}-{:02}", n, (n + 1) % 100));
                    }
                }
                if paire_seule {
                    continue;
                }
                return Some(n.to_string());
            }
            let (a, b) = (n / 100, n % 100);
            if (15..=40).contains(&a) && b == a + 1 {
                return Some(format!("20{a:02}-{b:02}"));
            }
        }
    }
    None
}

fn annee_par_date(m: &[String]) -> Option<String> {
    const MOIS: &[&str] = &["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
    for p in m.windows(2) {
        if let Some(i) = MOIS.iter().position(|x| *x == p[0]) {
            if let Ok(a) = p[1].parse::<u32>() {
                if (2000..=2099).contains(&a) {
                    let debut = if i >= 7 { a } else { a - 1 };
                    return Some(format!("{}-{:02}", debut, (debut + 1) % 100));
                }
            }
        }
    }
    None
}

fn numero_de(m: &[String]) -> Option<u32> {
    const AVANT: &[&str] = &["td", "tp", "cc", "chap", "chapitre", "feuille", "cours", "ct", "partie", "seance"];
    for (i, w) in m.iter().enumerate() {
        if AVANT.contains(&w.as_str()) {
            if let Some(n) = m.get(i + 1).and_then(|x| x.parse::<u32>().ok()) {
                if n < 40 {
                    return Some(n);
                }
            }
        }
    }
    None
}

fn analyser(f: &Fiche) -> Doc<'_> {
    let dossier = f.rel.split('/').next().unwrap_or("");
    let matiere = MATIERES.iter().position(|m| m.dossier == dossier);
    let nom = f.rel.rsplit('/').next().unwrap_or(&f.rel);
    let mut chemin_mots = mots(&f.rel.trim_end_matches(".pdf").replace('/', " "));
    chemin_mots.retain(|w| w != "pdf");
    let titre = titre_utile(&f.titre);
    let m_titre = mots(&titre);
    let m_texte = mots(&f.texte);
    let mut types = types_de(&chemin_mots);
    if types.is_empty() {
        types = types_de(&m_titre);
    }
    if types.is_empty() {
        let debut: Vec<String> = m_texte.iter().take(40).cloned().collect();
        types = types_de(&debut).into_iter().filter(|t| *t != "fiche").collect();
    }
    if types.contains(&"poly") {
        types.retain(|t| *t != "cm");
    }
    let un_exercice = chemin_mots.windows(2).any(|p| (p[0] == "ex" || p[0] == "exo") && p[1].parse::<u32>().is_ok());
    if f.texte.trim().is_empty() && un_exercice && types.contains(&"td") && !types.contains(&"corrige") {
        types.push("corrige");
    }
    let numero = numero_de(&chemin_mots).or_else(|| numero_de(&m_titre));
    let debut = &m_texte[..m_texte.len().min(80)];
    let annee = annee_de(&chemin_mots, false).or_else(|| annee_de(debut, true)).or_else(|| annee_par_date(debut));
    Doc {
        f,
        matiere,
        types,
        numero,
        annee,
        libelle: libelle(nom),
        m_nom: chemin_mots,
        m_titre,
        m_texte,
        doublon: false,
    }
}

fn analyser_tout(fiches: &[Fiche]) -> Vec<Doc<'_>> {
    let mut docs: Vec<Doc> = fiches.iter().map(analyser).collect();
    let mut vus: HashMap<(Option<usize>, u64, u32), usize> = HashMap::new();
    for i in 0..docs.len() {
        let cle = (docs[i].matiere, docs[i].f.taille, docs[i].f.pages);
        match vus.get(&cle) {
            Some(&j) if docs[j].f.texte == docs[i].f.texte => {
                if docs[i].f.rel.len() < docs[j].f.rel.len() {
                    docs[j].doublon = true;
                    vus.insert(cle, i);
                } else {
                    docs[i].doublon = true;
                }
            }
            _ => {
                vus.insert(cle, i);
            }
        }
    }
    let sans_corr = |d: &Doc| -> Vec<String> {
        let alias = TYPES.iter().find(|t| t.0 == "corrige").map_or(&[][..], |t| t.2);
        d.m_nom.iter().filter(|w| !alias.contains(&w.as_str())).cloned().collect()
    };
    for i in 0..docs.len() {
        if docs[i].annee.is_none() && docs[i].types.contains(&"corrige") {
            let cle = sans_corr(&docs[i]);
            let radical = |d: &Doc| -> String {
                let nom = d.f.rel.rsplit('/').next().unwrap_or("");
                nom.split(|c: char| c == '_' || c == '-' || c == ' ' || c == '.').next().unwrap_or("").to_string()
            };
            let r = radical(&docs[i]);
            let candidats: Vec<&Doc> = docs.iter().filter(|d| d.matiere == docs[i].matiere && !d.types.contains(&"corrige") && d.annee.is_some() && d.m_nom == cle).collect();
            let sujet = candidats.iter().find(|d| radical(d) == r).or(candidats.first());
            if let Some(a) = sujet.and_then(|d| d.annee.clone()) {
                docs[i].annee = Some(a);
            }
        }
    }
    docs
}

fn extrait(texte: &str) -> String {
    let mut e: String = texte.chars().take(150).collect();
    if texte.chars().count() > 150 {
        e.push('…');
    }
    e
}

fn en_json(d: &Doc, score: f32) -> Value {
    let (mcle, mnom, mcode) = d.matiere.map_or(("", "", ""), |i| (MATIERES[i].dossier, MATIERES[i].nom, MATIERES[i].code));
    let titre = titre_utile(&d.f.titre);
    json!({
        "rel": d.f.rel,
        "libelle": d.libelle,
        "titre": if normalise(&titre) == normalise(&d.libelle) { String::new() } else { titre },
        "matiere": mcle, "matiereNom": mnom, "code": mcode,
        "types": d.types, "numero": d.numero, "annee": d.annee,
        "pages": d.f.pages, "taille": d.f.taille, "date": d.f.mtime,
        "extrait": extrait(&d.f.texte),
        "score": (score * 10.0).round() / 10.0,
    })
}

enum Sens {
    Matiere(usize, f32),
    Type(&'static str, f32),
}

fn sens_du_mot(q: &str) -> Vec<Sens> {
    let mut s = vec![];
    for (i, m) in MATIERES.iter().enumerate() {
        let r = m.alias.iter().map(|a| if q.len() < 3 { if *a == q { 1.0 } else { 0.0 } } else { ressemble(q, a) }).fold(0.0, f32::max);
        if r > 0.0 {
            s.push(Sens::Matiere(i, r));
        }
    }
    for (cle, _, alias) in TYPES {
        let r = alias.iter().map(|a| if q.len() < 4 { if *a == q { 1.0 } else { 0.0 } } else { ressemble(q, a) }).fold(0.0, f32::max);
        if r > 0.0 {
            s.push(Sens::Type(cle, r));
        }
    }
    s
}

fn score_mot(q: &str, sens: &[Sens], d: &Doc) -> f32 {
    let mut best: f32 = 0.0;
    for s in sens {
        match s {
            Sens::Matiere(i, r) if d.matiere == Some(*i) => best = best.max(30.0 * r),
            Sens::Type(t, r) => {
                if d.types.contains(t) {
                    best = best.max(25.0 * r);
                } else if *t == "cm" && d.types.contains(&"poly") {
                    best = best.max(20.0 * r);
                }
            }
            _ => {}
        }
    }
    if q.chars().all(|c| c.is_ascii_digit()) {
        if let Ok(n) = q.parse::<u32>() {
            if d.numero == Some(n) {
                best = best.max(25.0);
            }
        }
        if q.len() >= 2 && d.annee.as_deref().is_some_and(|a| a.contains(q)) {
            best = best.max(15.0);
        }
    }
    best = best.max(15.0 * meilleur(q, &d.m_nom));
    best = best.max(9.0 * meilleur(q, &d.m_titre));
    best = best.max(4.0 * meilleur(q, &d.m_texte));
    best
}

fn chercher(docs: &[Doc], requete: &str, max: usize) -> Vec<Value> {
    let brut: Vec<String> = mots(requete).into_iter().filter(|w| !VIDES.contains(&w.as_str())).collect();
    let mut q: Vec<String> = vec![];
    let mut i = 0;
    while i < brut.len() {
        let code = brut.get(i..i + 2).map(|p| p.concat());
        let code3 = brut.get(i..i + 3).map(|p| p.concat());
        let connu = |c: &str| MATIERES.iter().any(|m| m.alias.contains(&c));
        if let Some(c) = code3.filter(|c| connu(c)) {
            q.push(c);
            i += 3;
        } else if let Some(c) = code.filter(|c| connu(c) && c.len() > 4) {
            q.push(c);
            i += 2;
        } else {
            q.push(brut[i].clone());
            i += 1;
        }
    }
    if q.is_empty() {
        return vec![];
    }
    let sens: Vec<Vec<Sens>> = q.iter().map(|w| sens_du_mot(w)).collect();
    let manques_permis = usize::from(q.len() >= 3);
    let mut res: Vec<(f32, &Doc)> = docs
        .iter()
        .filter(|d| !d.doublon)
        .filter_map(|d| {
            let scores: Vec<f32> = q.iter().zip(&sens).map(|(w, s)| score_mot(w, s, d)).collect();
            let manques = scores.iter().filter(|s| **s == 0.0).count();
            (manques <= manques_permis).then(|| (scores.iter().sum::<f32>() - 25.0 * manques as f32, d))
        })
        .collect();
    res.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap()
            .then(a.1.matiere.cmp(&b.1.matiere))
            .then(ordre_type(&a.1.types).cmp(&ordre_type(&b.1.types)))
            .then(a.1.numero.unwrap_or(99).cmp(&b.1.numero.unwrap_or(99)))
            .then(a.1.libelle.cmp(&b.1.libelle))
    });
    let haut = res.first().map_or(0.0, |r| r.0);
    res.into_iter()
        .filter(|(s, _)| *s >= haut * 0.6)
        .take(max)
        .map(|(s, d)| en_json(d, s))
        .collect()
}

fn ordre_type(t: &[&str]) -> usize {
    let principal = if t.contains(&"corrige") && t.len() > 1 { t.iter().find(|x| **x != "corrige").copied() } else { t.first().copied() };
    principal.and_then(|p| TYPES.iter().position(|(c, _, _)| *c == p)).unwrap_or(TYPES.len())
}

fn groupe_de(d: &Doc) -> &'static str {
    if d.types.contains(&"corrige") {
        return "corrige";
    }
    d.types.first().copied().unwrap_or("autre")
}

fn par_matiere(docs: &[Doc], m: &str) -> Value {
    let Some(i) = MATIERES.iter().position(|x| x.dossier.eq_ignore_ascii_case(m) || x.code.eq_ignore_ascii_case(m)) else {
        return json!({"ok": false, "erreur": "matière inconnue"});
    };
    let an = |d: &Doc| d.annee.as_deref().and_then(|a| a.get(..4)).and_then(|a| a.parse::<u32>().ok());
    let docs_m: Vec<&Doc> = docs.iter().filter(|d| !d.doublon && d.matiere == Some(i)).collect();
    let recent = |g: &str| docs_m.iter().filter(|d| groupe_de(d) == g).filter_map(|d| an(d)).max();
    let essentiel_de = |d: &Doc| {
        let g = groupe_de(d);
        ["poly", "cm", "td", "tp"].contains(&g) && an(d).is_none_or(|a| Some(a) >= recent(g))
    };
    let ranger = |liste: &mut Vec<&Doc>| {
        liste.sort_by(|a, b| a.numero.unwrap_or(99).cmp(&b.numero.unwrap_or(99)).then(b.annee.cmp(&a.annee)).then(a.libelle.cmp(&b.libelle)));
    };
    let mut essentiel: Vec<Value> = vec![];
    let mut reste: Vec<Value> = vec![];
    for (cle, nom) in [("poly", "Poly"), ("cm", "Cours"), ("td", "TD"), ("tp", "TP")] {
        let mut l: Vec<&Doc> = docs_m.iter().copied().filter(|d| groupe_de(d) == cle && essentiel_de(d)).collect();
        ranger(&mut l);
        if !l.is_empty() {
            essentiel.push(json!({"type": cle, "nom": nom, "pdfs": l.iter().map(|d| en_json(d, 0.0)).collect::<Vec<_>>()}));
        }
    }
    let anciens: Vec<&Doc> = docs_m.iter().copied().filter(|d| ["poly", "cm", "td", "tp"].contains(&groupe_de(d)) && !essentiel_de(d)).collect();
    for (cle, nom) in [("annale", "Annales"), ("corrige", "Corrigés"), ("ancien", "Années passées"), ("fiche", "Fiches"), ("autre", "Autres")] {
        let mut l: Vec<&Doc> = if cle == "ancien" { anciens.clone() } else { docs_m.iter().copied().filter(|d| groupe_de(d) == cle).collect() };
        ranger(&mut l);
        if cle == "annale" || cle == "corrige" {
            l.sort_by(|a, b| b.annee.cmp(&a.annee).then(a.numero.unwrap_or(99).cmp(&b.numero.unwrap_or(99))));
        }
        if !l.is_empty() {
            reste.push(json!({"type": cle, "nom": nom, "pdfs": l.iter().map(|d| en_json(d, 0.0)).collect::<Vec<_>>()}));
        }
    }
    json!({"ok": true, "matiere": MATIERES[i].dossier, "nom": MATIERES[i].nom, "code": MATIERES[i].code, "essentiel": essentiel, "reste": reste})
}

fn ouvrir(rel: &str) -> Value {
    let base = racine();
    let (Ok(b), Ok(p)) = (base.canonicalize(), base.join(rel).canonicalize()) else {
        return json!({"ok": false, "erreur": "fichier introuvable"});
    };
    if !p.starts_with(&b) || !p.extension().is_some_and(|x| x.eq_ignore_ascii_case("pdf")) {
        return json!({"ok": false, "erreur": "refusé"});
    }
    let r = Command::new("setsid")
        .arg("-f")
        .arg("xdg-open")
        .arg(&p)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    json!({"ok": r.is_ok_and(|s| s.success())})
}

fn repondre(msg: &Value) -> Value {
    let cmd = msg["cmd"].as_str().unwrap_or("");
    if cmd == "ouvre" {
        return ouvrir(msg["rel"].as_str().unwrap_or(""));
    }
    let (fiches, nouveaux) = mise_a_jour();
    let docs = analyser_tout(&fiches);
    match cmd {
        "cherche" => {
            let max = msg["max"].as_u64().unwrap_or(40) as usize;
            let r = chercher(&docs, msg["q"].as_str().unwrap_or(""), max);
            json!({"ok": true, "resultats": r, "nouveaux": nouveaux})
        }
        "matiere" => par_matiere(&docs, msg["m"].as_str().unwrap_or("")),
        "matieres" => {
            let liste: Vec<Value> = MATIERES
                .iter()
                .enumerate()
                .map(|(i, m)| json!({"matiere": m.dossier, "nom": m.nom, "code": m.code, "n": docs.iter().filter(|d| !d.doublon && d.matiere == Some(i)).count()}))
                .collect();
            json!({"ok": true, "matieres": liste})
        }
        "maj" => json!({"ok": true, "pdfs": fiches.len(), "nouveaux": nouveaux}),
        _ => json!({"ok": false, "erreur": "commande inconnue"}),
    }
}

fn hote_natif() {
    let mut entree = io::stdin().lock();
    let mut sortie = io::stdout().lock();
    loop {
        let mut l = [0u8; 4];
        if entree.read_exact(&mut l).is_err() {
            return;
        }
        let n = u32::from_le_bytes(l) as usize;
        if n > 1 << 20 {
            return;
        }
        let mut buf = vec![0u8; n];
        if entree.read_exact(&mut buf).is_err() {
            return;
        }
        let msg: Value = serde_json::from_slice(&buf).unwrap_or(Value::Object(Map::new()));
        let rep = repondre(&msg).to_string();
        let _ = sortie.write_all(&(rep.len() as u32).to_le_bytes());
        let _ = sortie.write_all(rep.as_bytes());
        let _ = sortie.flush();
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|a| a.starts_with("chrome-extension://")) {
        return hote_natif();
    }
    let msg = match args.first().map(String::as_str) {
        Some("cherche") => json!({"cmd": "cherche", "q": args[1..].join(" ")}),
        Some("matiere") => json!({"cmd": "matiere", "m": args.get(1).cloned().unwrap_or_default()}),
        Some("matieres") => json!({"cmd": "matieres"}),
        Some("maj") => json!({"cmd": "maj"}),
        _ => {
            eprintln!("usage : pdf-cherche maj | cherche MOTS… | matiere geo | matieres");
            std::process::exit(2);
        }
    };
    let r = repondre(&msg);
    println!("{}", serde_json::to_string_pretty(&r).unwrap_or_default());
}
