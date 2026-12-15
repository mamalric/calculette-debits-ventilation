/* Débits de ventilation d'un bâtiment : logements (extraction, entrées d'air, soufflage double flux, foisonnement),
   locaux de travail, locaux recevant du public, sanitaires, linge et cuisines, aération par les fenêtres, totaux par
   réseau (centrale ou caisson) et pour le bâtiment. Sans accès au DOM : le même fichier sert à la page, au serveur
   MCP et aux tests.

   Textes relus le 2026-12-15 dans la bibliothèque de textes :
   - arrêté du 24 mars 1982 modifié relatif à l'aération des logements, art. 3 et 4 (tableaux des pages 3 et 4) ;
   - Code du travail, art. R. 4222-6 (version en vigueur lue sur Légifrance le 2026-11-29) ;
   - règlement sanitaire départemental type, circulaire du 9 août 1978 modifiée, art. 64.1 et 64.2 (pages 31 et 32),
     modifications de la circulaire du 20 janvier 1983 comprises.
   - fenêtres : Code du travail, art. R. 4222-4 et R. 4222-5 ; règlement sanitaire type, art. 66 (pages 32 et 33) ;
     arrêté du 24 mars 1982, art. 6 (maisons individuelles en zones H2 et H3) ;
   - NF DTU 68.3 P1-1-1 (juin 2013), § 5.1.8 : foisonnement ; P1-1-2 (juin 2013), § 5.1.2, tableaux 2 et 3 : entrées
     d'air de la VMC simple flux autoréglable ; P1-1-4 (avril 2017), § 5.1.1, 5.1.3 c et annexe C : double flux.
   Les mêmes valeurs servent à l'aide au débit de la Calculette Gaines de ventilation : tests/test_debits.js
   compare les deux. */
(function (racine) {
  "use strict";

  const SOURCES = {
    logement: "arrêté du 24 mars 1982 modifié, art. 3 et 4",
    travail: "Code du travail, art. R. 4222-6",
    public: "RSD type, art. 64.1",
    specifique: "RSD type, art. 64.2"
  };
  const TEXTE_ENTREES = "NF DTU 68.3 P1-1-2, § 5.1.2";
  const TEXTE_DF = "NF DTU 68.3 P1-1-4, § 5.1.1 et 5.1.3";
  const TEXTE_FOISONNEMENT = "NF DTU 68.3 P1-1-1, § 5.1.8";

  // NF DTU 68.3 P1-1-2, tableau 3 : débit de fuite de l'enveloppe sous 20 Pa (1 à 7 pièces principales), m³/h
  const QF_20PA = { collectif: [20, 30, 40, 50, 60, 70, 80], maison: [30, 45, 60, 75, 90, 105, 120] };
  // même partie, tableau 2 : somme des modules sous 20 Pa dans le séjour et dans chaque autre pièce principale (exemple le plus courant)
  const MODULES = [[90, 0], [60, 30], [60, 30], [45, 30], [45, 30], [45, 22], [45, 22]];
  const MODULE_MIN = 22;                       // § 5.1.2.3 : au moins 22 m³/h de modules par pièce principale
  const PALIERS = [22, 30, 45, 60, 75, 90, 105, 120, 135, 150];
  // NF DTU 68.3 P1-1-4 : au moins 18 m³/h soufflés par pièce principale ; fuites forfaitaires de 15 % du débit extrait
  const DF_MIN_PIECE = 18, DF_FUITE = 0.15;
  // Code du travail, art. R. 4222-5 : volume minimal par occupant pour l'aération par les seules fenêtres, m³
  const VOLUME_TRAVAIL = { bureaux: 15, atelier_leger: 15, reunion: 24, atelier: 24 };
  // RSD type, art. 66.1 : locaux où l'aération par les fenêtres est admise, volume minimal par occupant (avec / sans interdiction de fumer)
  const FENETRES_PUBLIC = { reunion: [6, 8], vente: [6, 8], restauration: [6, 8] };
  // RSD type, art. 66.3 : surface des ouvrants selon la surface du local
  const OUVRANTS = [[10, 1.25], [50, 3.6], [100, 6.2], [150, 8.7], [200, 10], [300, 15], [400, 20], [500, 23], [600, 27], [700, 30], [800, 34], [900, 38], [1000, 42]];
  const AERATIONS = { sf: "VMC simple flux autoréglable", hygro: "VMC hygroréglable", df: "VMC double flux" };

  function surfaceOuvrants(S) {
    if (S > 1000) return S / (8 * Math.log10(S));
    if (S <= 10) return OUVRANTS[0][1];
    const i = OUVRANTS.findIndex(x => x[0] >= S), [s0, o0] = OUVRANTS[i - 1], [s1, o1] = OUVRANTS[i];
    return o0 + (o1 - o0) * (S - s0) / (s1 - s0);
  }
  // NF DTU 68.3 P1-1-1, § 5.1.8 : coefficient pour N bouches temporisées (20 à 30 minutes) sur la même colonne
  const coefficientFoisonnement = N => N <= 3 ? 1 : N === 4 ? 0.8 : N === 5 ? 0.6 : 0.5;

  /* Entrées d'air d'un logement en simple flux autoréglable : somme des modules S >= QM - Qf (§ 5.1.2.2). */
  function entreesAir(pieces, habitat, QM) {
    const i = Math.min(pieces, 7) - 1, Qf = QF_20PA[habitat === "maison" ? "maison" : "collectif"][i];
    const exige = Math.max(0, QM - Qf, MODULE_MIN * pieces);
    const parPiece = Array.from({ length: pieces }, (_, k) => k ? MODULES[i][1] : MODULES[i][0]);
    const somme = () => parPiece.reduce((t, x) => t + x, 0);
    let complete = false;
    while (somme() < exige) {
      // on relève d'abord la plus petite des autres pièces, tant qu'elle reste sous le séjour, puis le séjour
      let k = 0;
      for (let j = 1; j < pieces; j++) if (parPiece[j] < parPiece[0] && (k === 0 || parPiece[j] < parPiece[k])) k = j;
      const suivant = PALIERS.find(x => x > parPiece[k]);
      if (!suivant) break;
      parPiece[k] = suivant; complete = true;
    }
    return { QM, Qf, exige, parPiece, somme: somme(), complete, texte: TEXTE_ENTREES };
  }

  /* Soufflage d'un logement en double flux : débit soufflé égal au débit extrait, les chambres à débit fixe,
     le séjour prenant le reste (NF DTU 68.3 P1-1-4, annexe C). */
  function soufflageDF(pieces, Qmax, Qmin, parChambre) {
    let c = parChambre;
    if (!c) c = pieces > 1 && Qmax - (pieces - 1) * 30 < 30 ? Math.max(DF_MIN_PIECE, Math.floor(Qmax / pieces)) : 30;
    if (pieces === 1) c = 0;
    const sejour = arrondi(Qmax - (pieces - 1) * c);
    return { total: Qmax, mini: Qmin, chambre: c, chambres: pieces - 1, sejour, texte: TEXTE_DF };
  }


  // art. 3 : débits extraits par pièce de service, selon le nombre de pièces principales (la ligne 5 vaut pour 5 et plus)
  const ART3 = {
    1: { cuisine: 75, sdb: 15, sde: 15, wc_unique: 15, wc_multiple: 15 },
    2: { cuisine: 90, sdb: 15, sde: 15, wc_unique: 15, wc_multiple: 15 },
    3: { cuisine: 105, sdb: 30, sde: 15, wc_unique: 15, wc_multiple: 15 },
    4: { cuisine: 120, sdb: 30, sde: 15, wc_unique: 30, wc_multiple: 15 },
    5: { cuisine: 135, sdb: 30, sde: 15, wc_unique: 30, wc_multiple: 15 }
  };
  const SORTIE_COMMUNE = 15;   // art. 3 : une pièce principale, salle de bains et WC contigus, une sortie dans le WC
  // art. 4, premier tableau (1 à 7 pièces) : débit total et débit réduit de cuisine avec réglage individuel
  const ART4_TOTAL = [35, 60, 75, 90, 105, 120, 135];
  const ART4_CUISINE = [20, 30, 45, 45, 45, 45, 45];
  // art. 4, second tableau : total minimal en tout état de cause (dispositif autorisé qui module automatiquement)
  const ART4_MODULE = [10, 10, 15, 20, 25, 30, 35];

  // Code du travail, art. R. 4222-6 : débit minimal d'air neuf par occupant, m³/h
  const TRAVAIL = {
    bureaux: { nom: "Bureaux, locaux sans travail physique", q: 25 },
    reunion: { nom: "Locaux de restauration, de vente, de réunion", q: 30 },
    atelier_leger: { nom: "Ateliers et locaux avec travail physique léger", q: 45 },
    atelier: { nom: "Autres ateliers et locaux", q: 60 }
  };

  // RSD type, art. 64.1 : débit minimal d'air neuf par occupant (avec / sans interdiction de fumer ; null : le texte n'imprime pas de valeur)
  const PUBLIC = {
    ens_premier: { nom: "Enseignement : maternelles, primaires, secondaires du 1er cycle", interdit: 15, autorise: null },
    ens_second: { nom: "Enseignement : secondaires du 2e cycle, universitaires", interdit: 18, autorise: 25 },
    ens_ateliers: { nom: "Enseignement : ateliers", interdit: 18, autorise: 25 },
    heb_collectif: { nom: "Hébergement : chambres de plus de 3 personnes, dortoirs, salles de repos", interdit: 18, autorise: 25 },
    heb_chambre: { nom: "Hébergement : chambre de moins de 3 personnes", parLocal: 30 },
    bureaux: { nom: "Bureaux et assimilés : accueil, bibliothèques, postes, banques", interdit: 18, autorise: 25 },
    reunion: { nom: "Réunion : salles de réunion, de spectacle, de culte, clubs, foyers", interdit: 18, autorise: 30 },
    vente: { nom: "Vente : boutiques, supermarchés", interdit: 22, autorise: 30 },
    restauration: { nom: "Restauration : cafés, bars, restaurants, cantines, salles à manger", interdit: 22, autorise: 30 },
    sport_piscine: { nom: "Sport : par sportif, dans une piscine", interdit: 22, autorise: null },
    sport_autre: { nom: "Sport : par sportif, autres locaux", interdit: 25, autorise: 30 },
    sport_spectateur: { nom: "Sport : par spectateur", interdit: 18, autorise: 30 },
    episodique: { nom: "Présence épisodique : dépôts, archives, circulations, halls", parM2: 0.36 }
  };

  // RSD type, art. 64.2 : débit minimal en m³/h ; N = nombre d'équipements du local
  const SPECIFIQUE = {
    ind_sdb: { nom: "Usage individuel : salle de bains ou de douches", base: 15 },
    ind_sdb_wc: { nom: "Usage individuel : salle de bains ou de douches avec WC", base: 15 },
    ind_wc: { nom: "Usage individuel : WC", base: 15 },
    col_wc: { nom: "Usage collectif : WC isolé", base: 30 },
    col_sdb: { nom: "Usage collectif : salle de bains ou douches isolée", base: 45 },
    col_sdb_wc: { nom: "Usage collectif : salle de bains ou douches avec WC", base: 60 },
    col_groupes: { nom: "Usage collectif : bains, douches et WC groupés", base: 30, parN: 15 },
    col_lavabos: { nom: "Usage collectif : lavabos groupés", base: 10, parN: 5 },
    linge: { nom: "Salle de lavage, séchage et repassage du linge", parM2: 5 },
    office: { nom: "Cuisine collective : office relais", parRepas: 15 },
    cuisine: { nom: "Cuisine collective", tranches: [{ max: 150, q: 25 }, { max: 500, q: 20, min: 3750 }, { max: 1500, q: 15, min: 10000 }, { max: null, q: 10, min: 22500 }] }
  };

  const TYPES = { logement: "Logement", travail: "Local de travail", public: "Local recevant du public", specifique: "Sanitaires, linge, cuisine", libre: "Débit imposé" };

  const nombre = x => { const v = Number(x); return isFinite(v) && v > 0 ? v : 0; };
  const entier = x => Math.max(0, Math.round(nombre(x)));
  const fr = (x, d = 1) => Number(x).toLocaleString("fr-FR", { maximumFractionDigits: d }).replace(/[  ]/g, " ");
  const arrondi = x => Math.round(x * 10) / 10;

  function logement(l) {
    const n = entier(l.pieces);
    if (!n) return { erreurs: ["nombre de pièces principales manquant."] };
    const t = ART3[Math.min(n, 5)], i = Math.min(n, 7) - 1;
    const d = (v, def) => (v === undefined || v === null || v === "" ? def : entier(v));
    const aeration = AERATIONS[l.aeration] ? l.aeration : "sf", habitat = l.habitat === "maison" ? "maison" : "collectif";
    let cuisines = d(l.cuisine, 1), sdb = d(l.sdb, 1), wc = d(l.wc, 1);
    const sde = d(l.sde, 0), wcSde = d(l.wcSalleEau, 0), bouches = [], erreurs = [];
    if (cuisines) bouches.push({ piece: "Cuisine", n: cuisines, q: t.cuisine });
    let commune = 0;
    if (l.sortieCommune) {
      if (n !== 1 || !sdb || !wc) erreurs.push("sortie commune : réservée à un logement d'une pièce principale avec salle de bains et WC contigus (art. 3).");
      else { bouches.push({ piece: "Salle de bains et WC, sortie commune", n: 1, q: SORTIE_COMMUNE }); sdb -= 1; wc -= 1; commune = 1; }
    }
    if (sdb) bouches.push({ piece: "Salle de bains ou de douches", n: sdb, q: t.sdb });
    if (sde) bouches.push({ piece: "Autre salle d'eau", n: sde, q: t.sde });
    const multiples = wc + wcSde + commune >= 2;   // art. 3 : multiples dès deux, même si l'un est dans une salle d'eau
    if (wc) bouches.push({ piece: multiples ? "WC multiples" : "WC unique", n: wc, q: multiples ? t.wc_multiple : t.wc_unique });
    // art. 6 : en maison individuelle (zones H2 et H3), les pièces de service autres que la cuisine peuvent avoir une ouverture extérieure obturable
    let fenetres = false;
    if (l.fenetres) {
      if (habitat !== "maison") erreurs.push("salles d'eau et WC par fenêtre : réservé aux maisons individuelles des zones H2 et H3 (arrêté du 24 mars 1982, art. 6).");
      else { fenetres = true; bouches.splice(0, bouches.length, ...bouches.filter(b => b.piece === "Cuisine")); }
    }
    const nom = b => `${b.piece.replace(/^(?!WC)./, c => c.toLowerCase())} ${b.n > 1 ? b.n + " x " : ""}${b.q}`;
    const ex = bouches.reduce((s, b) => s + b.n * b.q, 0);
    return {
      erreurs, bouches, an: 0, ex, aeration, habitat, pieces: n, cuisines, fenetres,
      cuisine_max: t.cuisine, mini: ex - cuisines * (t.cuisine - ART4_CUISINE[i]),
      total_min: fenetres ? null : ART4_TOTAL[i], cuisine_reduit: ART4_CUISINE[i], total_min_module: fenetres ? null : ART4_MODULE[i],
      base: `${n} pièce${n > 1 ? "s" : ""} principale${n > 1 ? "s" : ""} : ` + bouches.map(nom).join(", ") + (fenetres ? ", autres pièces de service par ouverture extérieure obturable" : ""),
      article: (fenetres ? SOURCES.logement.replace("art. 3 et 4", "art. 3, 4 et 6") : SOURCES.logement) + (n > 7 ? " (art. 4 : valeurs de 7 pièces, son tableau s'arrêtant là)" : "")
    };
  }

  /* Aération par les seules fenêtres : rend { admise, motifs, article } ; les motifs disent ce qui manque. */
  function fenetres(volume, occupants, seuil, motifs, article) {
    const V = nombre(volume);
    if (!V) motifs.push("volume du local à saisir.");
    else if (seuil && V / occupants < seuil - 1e-9) motifs.push(`volume de ${fr(V / occupants)} m³ par occupant, pour ${seuil} m³ au moins (${article}).`);
    return { admise: !motifs.length, motifs, article };
  }
  function ouvrants(l, motifs) {
    const S = nombre(l.surface), o = nombre(l.ouvrants);
    if (!S) { motifs.push("surface du local à saisir, pour la surface des ouvrants (RSD type, art. 66.3)."); return ""; }
    const min = surfaceOuvrants(S);
    if (o && o < min - 0.005) motifs.push(`ouvrants de ${fr(o, 2)} m² pour ${fr(min, 2)} m² au moins (RSD type, art. 66.3).`);
    return `, ouvrants d'au moins ${fr(min, 2)} m²` + (o ? ` (prévus : ${fr(o, 2)} m²)` : "");
  }

  function travail(l) {
    const c = TRAVAIL[l.categorie];
    if (!c) return { erreurs: ["catégorie de local de travail à choisir."] };
    const occ = nombre(l.occupants);
    if (!occ) return { erreurs: ["nombre d'occupants manquant."] };
    const out = { erreurs: [], an: c.q * occ, ex: 0, base: `${c.q} m³/h x ${fr(occ)} occupant${occ > 1 ? "s" : ""} (${c.nom.toLowerCase()})`, article: SOURCES.travail };
    if (l.fenetres) {
      const seuil = VOLUME_TRAVAIL[l.categorie], f = fenetres(l.volume, occ, seuil, [], "Code du travail, art. R. 4222-5");
      out.naturelle = f;
      if (f.admise) return { ...out, an: 0, base: `aération par les fenêtres : ${fr(nombre(l.volume) / occ)} m³ par occupant, pour ${seuil} m³ au moins`, article: "Code du travail, art. R. 4222-4 et R. 4222-5" };
    }
    return out;
  }

  function recevantDuPublic(l) {
    const mecanique = publicMecanique(l);
    if (!l.fenetres || mecanique.erreurs.length) return mecanique;
    const art = "RSD type, art. 66.1 et 66.3", seuils = FENETRES_PUBLIC[l.local_rsd], motifs = [], occ = nombre(l.occupants);
    if (!seuils) motifs.push("l'art. 66.1 du RSD type n'admet les fenêtres que pour les locaux de réunion, de vente et de restauration.");
    const seuil = seuils ? seuils[l.fumer === "autorise" ? 1 : 0] : 0, suite = seuils ? ouvrants(l, motifs) : "";
    const f = seuils ? fenetres(l.volume, occ, seuil, motifs, art) : { admise: false, motifs, article: art };
    if (!f.admise) return { ...mecanique, naturelle: f };
    return { erreurs: [], an: 0, ex: 0, naturelle: f, base: `aération par les fenêtres : ${fr(nombre(l.volume) / occ)} m³ par occupant, pour ${seuil} m³ au moins${suite}`, article: art };
  }

  function publicMecanique(l) {
    const c = PUBLIC[l.local_rsd];
    if (!c) return { erreurs: ["type de local à choisir."] };
    if (c.parLocal) return { erreurs: [], an: c.parLocal, ex: 0, base: `${c.parLocal} m³/h par local`, article: SOURCES.public + ", note 1" };
    if (c.parM2) {
      const s = nombre(l.surface);
      if (!s) return { erreurs: ["surface du local manquante."] };
      return { erreurs: [], an: arrondi(c.parM2 * s), ex: 0, base: `0,1 l/s par m², soit 0,36 m³/h x ${fr(s, 2)} m²`, article: SOURCES.public };
    }
    const occ = nombre(l.occupants);
    if (!occ) return { erreurs: ["nombre d'occupants manquant."] };
    const fume = l.fumer === "autorise", sansValeur = fume && c.autorise == null, q = fume && !sansValeur ? c.autorise : c.interdit;
    return { erreurs: [], an: q * occ, ex: 0, base: `${q} m³/h x ${fr(occ)} occupant${occ > 1 ? "s" : ""} (${fume ? "sans" : "avec"} interdiction de fumer)` + (sansValeur ? ", le texte n'imprimant pas d'autre valeur" : ""), article: SOURCES.public };
  }

  const AVEC_WC = ["ind_sdb_wc", "ind_wc", "col_wc", "col_sdb_wc", "col_groupes"], SEULS_WC = ["ind_wc", "col_wc"], CUISINES = ["cuisine", "office"];
  function specifique(l) {
    const mecanique = specifiqueMecanique(l);
    if (!l.fenetres || mecanique.erreurs.length) return mecanique;
    const art = "RSD type, art. 66.2 et 66.3", motifs = [], V = nombre(l.volume), occ = entier(l.occupants) || 1;
    if (CUISINES.includes(l.piece_rsd)) motifs.push("les polluants d'une cuisine sont à capter à l'émission : pas d'aération par les seules fenêtres (RSD type, art. 66.2).");
    else if (!V) motifs.push("volume du local à saisir.");
    else {
      if (AVEC_WC.includes(l.piece_rsd) && V / occ < 5 - 1e-9) motifs.push(`volume de ${fr(V / occ)} m³ par occupant potentiel, pour 5 m³ au moins avec des WC (RSD type, art. 66.2).`);
      if (!SEULS_WC.includes(l.piece_rsd) && mecanique.ex >= 3.6 * V) motifs.push(`débit de l'art. 64.2 de ${fr(mecanique.ex / 3.6 / V, 2)} l/s par m³, pour moins de 1 l/s par m³ (RSD type, art. 66.2).`);
    }
    const suite = CUISINES.includes(l.piece_rsd) ? "" : ouvrants(l, motifs);
    const f = { admise: !motifs.length, motifs, article: art };
    if (!f.admise) return { ...mecanique, naturelle: f };
    return { erreurs: [], an: 0, ex: 0, naturelle: f, base: `aération par les fenêtres : ${fr(V)} m³${suite}`, article: art };
  }

  function specifiqueMecanique(l) {
    const p = SPECIFIQUE[l.piece_rsd];
    if (!p) return { erreurs: ["pièce à choisir."] };
    const out = { erreurs: [], an: 0, article: SOURCES.specifique };
    if (p.parN) {
      const N = entier(l.equipements);
      if (!N) return { erreurs: ["nombre d'équipements du local manquant."] };
      return { ...out, ex: p.base + p.parN * N, base: `${p.base} + ${p.parN} x ${N} équipements` };
    }
    if (p.parM2) {
      const s = nombre(l.surface);
      if (!s) return { erreurs: ["surface du local manquante."] };
      const brut = p.parM2 * s;
      return { ...out, ex: Math.ceil(brut / 15 - 1e-9) * 15, base: `5 m³/h x ${fr(s, 2)} m² = ${fr(brut)} m³/h, arrondi au multiple de 15 supérieur (note 1)` };
    }
    if (p.parRepas || p.tranches) {
      const R = entier(l.repas);
      if (!R) return { erreurs: ["nombre de repas servis simultanément manquant."] };
      const t = p.tranches ? p.tranches.find(x => x.max == null || R <= x.max) : { q: p.parRepas };
      let q = Math.max(t.q * R, t.min || 0), base = `${t.q} m³/h x ${R} repas`;
      if (t.min && t.q * R < t.min) base += `, porté au minimum de ${fr(t.min, 0)} m³/h`;
      if (l.captage === false || l.captage === "non") { q *= 2; base += ", doublé faute de captage à l'émission"; }
      return { ...out, ex: q, base };
    }
    return { ...out, ex: p.base, base: `${p.base} m³/h par local` };
  }

  function libre(l) {
    const an = nombre(l.soufflage), ex = nombre(l.extraction);
    if (!an && !ex) return { erreurs: ["saisir un débit de soufflage ou d'extraction."] };
    return { erreurs: [], an, ex, base: String(l.source || "").trim() || "origine non indiquée", article: "débit imposé" };
  }

  const METHODES = { logement, travail, public: recevantDuPublic, specifique, libre };

  /* Une ligne du projet : débits réglementaires d'un exemplaire, débits retenus (saisis, sinon réglementaires),
     totaux pour la quantité. */
  function ligne(l, i) {
    const type = METHODES[l.type] ? l.type : null;
    const q = l.quantite === undefined || l.quantite === null || l.quantite === "" ? 1 : entier(l.quantite);
    const nom = String(l.nom || "").trim() || `${TYPES[type] || "Ligne"} ${i + 1}`;
    const r = type ? METHODES[type](l) : { erreurs: [`type de ligne inconnu : ${l.type}.`] };
    const alertes = (r.erreurs || []).map(t => ({ niveau: "haute", texte: `${nom} : ${t}` }));
    if (!q) alertes.push({ niveau: "haute", texte: `${nom} : quantité nulle.` });
    const reg = { an: r.an || 0, ex: r.ex || 0 };
    const saisi = v => v !== undefined && v !== null && v !== "" && isFinite(Number(v)) && Number(v) >= 0;
    const retenu = { an: saisi(l.retenuAN) ? Number(l.retenuAN) : reg.an, ex: saisi(l.retenuEX) ? Number(l.retenuEX) : reg.ex };
    const ok = !(r.erreurs || []).length;
    const alerte = (niveau, t) => alertes.push({ niveau, texte: `${nom} : ${t}` });
    let entrees = null, soufflage = null, foisonnement = null;
    if (ok && type === "logement") {
      if (r.aeration === "sf") {
        entrees = entreesAir(r.pieces, r.habitat, retenu.ex);
        if (entrees.somme < entrees.exige) alerte("haute", `entrées d'air à compléter : ${fr(entrees.somme)} m³/h de modules pour ${fr(entrees.exige)} m³/h exigés (${TEXTE_ENTREES}).`);
      }
      if (r.aeration === "df") {
        soufflage = soufflageDF(r.pieces, retenu.ex, r.mini, entier(l.parChambre));
        const s = soufflage;
        if (saisi(l.retenuAN)) s.total = retenu.an; else retenu.an = s.total;
        reg.an = arrondi(retenu.ex);
        s.sejour = s.chambres ? arrondi(s.total - s.chambres * s.chambre) : s.total;
        if (s.total > retenu.ex + 0.05) alerte("haute", `soufflage de ${fr(s.total)} m³/h supérieur à l'extraction de ${fr(retenu.ex)} m³/h : le logement serait en surpression (${TEXTE_DF}).`);
        if (s.total < (1 - DF_FUITE) * retenu.ex - 0.05) alerte("haute", `soufflage de ${fr(s.total)} m³/h pour ${fr((1 - DF_FUITE) * retenu.ex)} m³/h au moins, fuites prises à 15 % de l'extraction (${TEXTE_DF}).`);
        if ((s.chambres && s.chambre < DF_MIN_PIECE) || s.sejour < DF_MIN_PIECE - 0.05) alerte("haute", `moins de ${DF_MIN_PIECE} m³/h soufflés dans une pièce principale (${TEXTE_DF}).`);
        if (s.mini < DF_MIN_PIECE * r.pieces - 0.05) alerte("moyenne", `au débit minimal (${fr(s.mini)} m³/h extraits), les ${DF_MIN_PIECE} m³/h par pièce principale ne tiennent pas dans l'équilibre des débits : à traiter avec le fabricant (${TEXTE_DF}).`);
      }
      if (l.temporisee && r.cuisines && r.aeration !== "hygro") {
        const N = entier(l.colonne);
        if (!N) alerte("haute", "nombre de bouches de cuisine temporisées sur la colonne à saisir pour le foisonnement.");
        else {
          const k = coefficientFoisonnement(N), ecart = (r.cuisine_max - r.cuisine_reduit) * r.cuisines;
          foisonnement = { k, N, qdf_cuisine: arrondi(k * r.cuisine_max + (1 - k) * r.cuisine_reduit), ex: arrondi(retenu.ex - (1 - k) * ecart), texte: TEXTE_FOISONNEMENT };
        }
      }
    }
    if (r.naturelle && !r.naturelle.admise) for (const m of r.naturelle.motifs) alerte("haute", "aération par les fenêtres non admise, " + m);
    if (retenu.an < reg.an - 0.05 && !soufflage) alerte("haute", `air neuf retenu de ${fr(retenu.an)} m³/h pour ${fr(reg.an)} m³/h demandés (${r.article}).`);
    if (retenu.ex < reg.ex - 0.05) {
      const t = `extraction retenue de ${fr(retenu.ex)} m³/h pour ${fr(reg.ex)} m³/h demandés (${r.article})`;
      if (r.aeration === "hygro" && retenu.ex >= (r.total_min_module || 0)) alerte("moyenne", t + " : à justifier par l'avis technique du système hygroréglable.");
      else alerte("haute", t + ".");
    }
    if (type === "libre" && !String(l.source || "").trim()) alertes.push({ niveau: "moyenne", texte: `${nom} : indiquer l'origine du débit imposé (programme, étude, fabricant).` });
    return {
      type, nom, quantite: q, systeme: String(l.systeme || "").trim() || "Sans réseau", niveau: String(l.niveau || "").trim(),
      ok, base: r.base || "", article: r.article || "", bouches: r.bouches || null,
      aeration: r.aeration || null, fenetres: !!(r.fenetres || (r.naturelle && r.naturelle.admise)), entrees, soufflage, foisonnement,
      total_min: r.total_min, cuisine_reduit: r.cuisine_reduit, total_min_module: r.total_min_module,
      reglementaire: reg, retenu,
      total: { an: arrondi(retenu.an * q), ex: arrondi(retenu.ex * q), exF: arrondi((foisonnement ? foisonnement.ex : retenu.ex) * q), min: r.total_min != null ? r.total_min * q : null },
      alertes
    };
  }

  function cumul(lignes) {
    const s = k => arrondi(lignes.reduce((t, l) => t + (l.total[k] || 0), 0));
    const log = lignes.filter(l => l.type === "logement");
    const an = s("an"), ex = s("ex");
    // le solde n'a pas de sens quand des logements prennent leur air neuf par les pièces principales (simple flux, hygro)
    return { air_neuf: an, extraction: ex, extraction_foisonnee: s("exF"), solde: log.some(l => l.aeration !== "df") ? null : arrondi(an - ex), logements: log.reduce((t, l) => t + l.quantite, 0), total_min_logements: log.length ? s("min") : null };
  }

  function calculer(projet) {
    const entrees = projet && Array.isArray(projet.lignes) ? projet.lignes : [];
    const lignes = entrees.map(ligne);
    const noms = [...new Set(lignes.map(l => l.systeme))];
    const reglages = (projet && projet.reseaux) || {};
    const alertes = lignes.flatMap(l => l.alertes);
    const systemes = noms.map(nom => {
      const L = lignes.filter(l => l.systeme === nom), c = cumul(L), reglage = reglages[nom] || {};
      // simultanéité : aucun texte ne fixe de coefficient hors des logements ; il est choisi et justifié par l'ingénieur
      let k = Number(reglage.simultaneite);
      if (!(k > 0 && k < 1)) k = 1;
      const horsLogements = arrondi(L.filter(l => l.type !== "logement").reduce((t, l) => t + l.total.an, 0));
      const justification = String(reglage.justification || "").trim();
      if (k < 1 && !justification) alertes.push({ niveau: "moyenne", texte: `${nom} : justifier le coefficient de simultanéité de ${fr(k, 2)} (occupations non simultanées, débits modulés par local).` });
      return { nom, ...c, simultaneite: k, justification, air_neuf_foisonne: arrondi(c.air_neuf - (1 - k) * horsLogements) };
    });
    const bons = lignes.filter(l => l.ok), types = new Set(bons.map(l => l.type));
    const logements = bons.filter(l => l.type === "logement"), a = k => logements.some(l => l.aeration === k);
    const hypotheses = [];
    if (logements.length) hypotheses.push("Logements : débits extraits de l'article 3 que chaque pièce de service doit pouvoir atteindre, simultanément ou non ; totaux minimaux de l'article 4 avec dispositifs individuels de réglage.");
    if (a("sf")) hypotheses.push("Entrées d'air (simple flux autoréglable) : somme des modules sous 20 Pa au moins égale au débit maximal extrait diminué des fuites de l'enveloppe (tableau 3 du NF DTU 68.3 P1-1-2), au moins 22 m³/h par pièce principale ; la répartition par pièce est une proposition, à partir de son tableau 2.");
    if (a("df")) hypotheses.push("Double flux autoréglable : débit soufflé égal au débit extrait, au moins 85 % de celui-ci (fuites forfaitaires de 15 %) et 18 m³/h par pièce principale (NF DTU 68.3 P1-1-4) ; les chambres à débit fixe, le séjour prenant le reste ; le soufflage n'est pas foisonné.");
    if (a("hygro")) hypotheses.push("Ventilation hygroréglable : débits de dimensionnement, entrées d'air et foisonnement relèvent de l'avis technique du système et ne sont pas calculés ; les débits affichés sont ceux de l'arrêté de 1982.");
    if (logements.some(l => l.foisonnement)) hypotheses.push("Foisonnement des logements : bouches de cuisine temporisées de 20 à 30 minutes, coefficient selon le nombre de bouches sur la colonne, colonnes sans appareil à gaz ; le raccordement de chaque logement reste au débit maximal (NF DTU 68.3 P1-1-1, § 5.1.8).");
    if (logements.some(l => l.fenetres)) hypotheses.push("Maisons individuelles des zones climatiques H2 et H3 : salles d'eau et WC aérés par une ouverture extérieure obturable (arrêté de 1982, art. 6).");
    if (types.has("travail")) hypotheses.push("Locaux de travail : air neuf par occupant (art. R. 4222-6) ; aération par les seules fenêtres selon le volume par occupant (art. R. 4222-5 : 15 m³ pour les bureaux et le travail physique léger, 24 m³ pour les autres, dont réunion, restauration et vente, que le texte ne nomme pas).");
    if (types.has("public")) hypotheses.push("Locaux recevant du public : débits du règlement sanitaire type, qui vise les personnes sans activité salariée ; le personnel relève du Code du travail.");
    if (types.has("specifique")) hypotheses.push("Sanitaires, linge et cuisines : débits de l'article 64.2, valables pour une ventilation indépendante de la pièce ; ventilée par une pièce principale ou une circulation, retenir le plus grand des débits des articles 64.1 et 64.2.");
    if (bons.some(l => l.fenetres && (l.type === "public" || l.type === "specifique"))) hypotheses.push("Surface des ouvrants (art. 66.3 du règlement sanitaire type) : interpolée entre les valeurs du tableau, 1,25 m² jusqu'à 10 m² de local.");
    if (systemes.some(x => x.simultaneite < 1)) hypotheses.push("Coefficient de simultanéité d'un réseau : choix de l'ingénieur, appliqué à l'air neuf hors logements ; chaque local garde son débit, ce qui suppose des débits modulés.");
    const sources = [...new Set(bons.filter(l => l.type !== "libre").map(l => SOURCES[l.type]))];
    if (logements.some(l => l.entrees)) sources.push(TEXTE_ENTREES);
    if (logements.some(l => l.soufflage)) sources.push(TEXTE_DF);
    if (logements.some(l => l.foisonnement)) sources.push(TEXTE_FOISONNEMENT);
    const batiment = cumul(lignes);
    batiment.air_neuf_foisonne = arrondi(systemes.reduce((t, x) => t + x.air_neuf_foisonne, 0));
    return { calcule: bons.length > 0, lignes, systemes, batiment, alertes, hypotheses, sources };
  }

  const API = { SOURCES, TYPES, AERATIONS, ART3, ART4_TOTAL, ART4_CUISINE, ART4_MODULE, TRAVAIL, PUBLIC, SPECIFIQUE, QF_20PA, MODULES, FENETRES_PUBLIC, VOLUME_TRAVAIL,
    coefficientFoisonnement, surfaceOuvrants, entreesAir, soufflageDF, ligne, calculer };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DEBITS = API;
})(typeof window !== "undefined" ? window : this);
