/* Calculette Débits de ventilation : pilotage par une IA, convention commune des calculettes B27
   ("b27-outil 1"). Outils (nom, rôle, schéma des entrées), complétion d'un projet saisi par un agent,
   calcul et résumé. Sans accès au DOM : le même fichier sert à la page (window.B27 et WebMCP), au serveur
   MCP (src/mcp_serveur.js), à la description publiée (b27-outil.json) et aux tests. */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const D = (racine && racine.DEBITS) || (enNode ? require("./debits.js") : null);
  const C = (racine && racine.PILOTAGE_IA) || (enNode ? require("./pilotage_ia.js") : null);

  const CONVENTION = C.CONVENTION;
  const OUTIL = {
    id: "calculette-debits-ventilation",
    nom: "Calculette Débits de ventilation",
    version: "1",
    url: "https://mamalric.github.io/calculette-debits-ventilation/",
    description: "Débits de ventilation réglementaires d'un bâtiment, par logement et par local, totalisés par réseau : logements (arrêté du 24 mars 1982 modifié, art. 3, 4 et 6), entrées d'air et soufflage double flux (NF DTU 68.3 P1-1-2 et P1-1-4), locaux de travail (Code du travail, art. R. 4222-6), locaux recevant du public, sanitaires, linge et cuisines (règlement sanitaire départemental type, art. 64), aération par les fenêtres (art. R. 4222-5 et art. 66 du règlement type), foisonnement (NF DTU 68.3 P1-1-1) et simultanéité par réseau ; contrôle des débits retenus et note de calcul.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note. Le règlement sanitaire repris est le règlement sanitaire départemental type."
  };
  const FORMAT = "calculette-debits-ventilation 1";
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));

  const projetVide = () => ({ format: FORMAT, projet: "", lignes: [], reseaux: {}, affaire: {} });
  function exemple() {
    return {
      format: FORMAT, projet: "Exemple : logements et bureaux", affaire: {},
      reseaux: { "CTA bureaux": { simultaneite: 0.85, justification: "salle de réunion non occupée en même temps que tous les bureaux" } },
      lignes: [
        { type: "logement", systeme: "VMC logements", niveau: "R+1 à R+2", nom: "T2", quantite: 4, pieces: 2 },
        { type: "logement", systeme: "VMC logements", niveau: "R+1 à R+2", nom: "T3", quantite: 6, pieces: 3, temporisee: true, colonne: 6 },
        { type: "logement", systeme: "Double flux R+3", niveau: "R+3", nom: "T4 avec deux WC", quantite: 2, pieces: 4, wc: 2, aeration: "df", parChambre: 25 },
        { type: "travail", systeme: "CTA bureaux", niveau: "RDC", nom: "Plateau de bureaux", categorie: "bureaux", occupants: 14, retenuAN: 360 },
        { type: "travail", systeme: "CTA bureaux", niveau: "RDC", nom: "Salle de réunion", categorie: "reunion", occupants: 10 },
        { type: "specifique", systeme: "CTA bureaux", niveau: "RDC", nom: "Sanitaires du personnel", piece_rsd: "col_groupes", equipements: 2 },
        { type: "public", systeme: "CTA bureaux", niveau: "RDC", nom: "Archives", local_rsd: "episodique", surface: 18 }
      ]
    };
  }

  /* ------------------------------------------------------------------ schéma de l'entrée */
  function schemaProjet() {
    const num = d => ({ type: ["number", "null"], description: d });
    const choix = (table, d) => ({ type: "string", enum: Object.keys(table), description: d + " : " + Object.entries(table).map(([k, x]) => k + " (" + x.nom + ")").join(" ; ") });
    return {
      type: "object",
      description: "Bâtiment à ventiler : une ligne par logement type ou par local.",
      properties: {
        projet: { type: "string", description: "Nom de l'opération." },
        lignes: { type: "array", items: { type: "object", properties: {
          type: { type: "string", enum: Object.keys(D.TYPES), description: Object.entries(D.TYPES).map(([k, v]) => k + " : " + v).join(" ; ") },
          nom: { type: "string" }, systeme: { type: "string", description: "Réseau (centrale, caisson) qui dessert la ligne : les totaux sont faits par réseau." },
          niveau: { type: "string" }, quantite: num("Nombre d'exemplaires identiques (1 par défaut)."),
          pieces: num("logement : nombre de pièces principales."), cuisine: num("logement : cuisines (1 par défaut)."),
          sdb: num("logement : salles de bains ou de douches (1 par défaut)."), sde: num("logement : autres salles d'eau (0 par défaut)."),
          wc: num("logement : WC ayant leur sortie d'air (1 par défaut)."), wcSalleEau: num("logement : WC situés dans une salle d'eau, sans sortie propre."),
          sortieCommune: { type: "boolean", description: "logement d'une pièce : salle de bains et WC contigus avec une sortie commune (art. 3)." },
          aeration: { type: "string", enum: Object.keys(D.AERATIONS), description: "logement : sf (simple flux autoréglable, par défaut : entrées d'air calculées), hygro (relève de l'avis technique), df (double flux : soufflage calculé)." },
          habitat: { type: "string", enum: ["collectif", "maison"], description: "logement : fuites de l'enveloppe (collectif par défaut)." },
          parChambre: num("logement en double flux : soufflage par pièce principale hors séjour, m³/h (30 par défaut)."),
          temporisee: { type: "boolean", description: "logement : bouche de cuisine à débit maximal temporisé de 20 à 30 minutes, colonne sans appareil à gaz (foisonnement)." },
          colonne: num("logement temporisé : nombre de bouches de cuisine sur la même colonne."),
          fenetres: { type: "boolean", description: "Aération par les seules fenêtres. logement : salles d'eau et WC d'une maison individuelle en zones H2 et H3 ; travail, public, specifique : jugée sur le volume et les ouvrants, refusée avec son motif sinon." },
          volume: num("aération par les fenêtres : volume du local, m³."), ouvrants: num("aération par les fenêtres (public, specifique) : surface des ouvrants, m²."),
          categorie: choix(D.TRAVAIL, "travail : catégorie du local"),
          local_rsd: choix(D.PUBLIC, "public : type de local"),
          piece_rsd: choix(D.SPECIFIQUE, "specifique : pièce"),
          occupants: num("travail et public : nombre d'occupants."), fumer: { type: "string", enum: ["interdit", "autorise"], description: "public : colonne du tableau (interdit par défaut)." },
          surface: num("public (présence épisodique) et salle de linge : surface en m²."), equipements: num("specifique, groupes et lavabos : nombre N d'équipements."),
          repas: num("cuisine collective : repas servis simultanément."), captage: { type: "boolean", description: "cuisine : false si les polluants ne peuvent pas être captés (débits doublés)." },
          soufflage: num("libre : débit de soufflage imposé, m³/h."), extraction: num("libre : débit d'extraction imposé, m³/h."), source: { type: "string", description: "libre : origine du débit imposé." },
          retenuAN: num("Air neuf retenu par local, m³/h, s'il diffère du texte."), retenuEX: num("Extraction retenue par local, m³/h, si elle diffère du texte.")
        }, required: ["type"] } },
        reseaux: { type: "object", description: "Simultanéité par réseau, clé = nom du réseau : appliquée à l'air neuf hors logements, à justifier.", additionalProperties: { type: "object", properties: {
          simultaneite: num("Coefficient entre 0 et 1."), justification: { type: "string" } } } },
        affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde de la note (projet, lieu, phase, numero, reference, date, indice, moa, archi, etabli, verifie...)." }
      }
    };
  }

  function completer(entree) {
    const erreurs = [], ajouts = [];
    if (entree && typeof entree === "object" && entree.projet && typeof entree.projet === "object") entree = entree.projet;
    if (!entree || typeof entree !== "object") return { projet: null, erreurs: ["projet manquant : un objet est attendu (voir debits_exemple)."], ajouts };
    const e = copie(entree), p = projetVide();
    if (typeof e.projet === "string") p.projet = e.projet;
    if (e.format) p.format = e.format;
    if (e.affaire && typeof e.affaire === "object") p.affaire = e.affaire;
    if (e.reseaux && typeof e.reseaux === "object") p.reseaux = e.reseaux;
    p.lignes = Array.isArray(e.lignes) ? e.lignes.filter(l => l && typeof l === "object") : [];
    p.lignes.forEach((l, i) => {
      const nom = l.nom || `ligne ${i + 1}`;
      if (!D.TYPES[l.type]) erreurs.push(`${nom} : type inconnu (${l.type}). Valeurs admises : ${Object.keys(D.TYPES).join(", ")}.`);
      if (l.quantite == null) l.quantite = 1;
      if (l.type === "logement" && l.cuisine == null && l.sdb == null && l.wc == null) ajouts.push(`${nom} : une cuisine, une salle de bains et un WC (valeurs par défaut).`);
      if (l.type === "public" && l.fumer == null && D.PUBLIC[l.local_rsd] && D.PUBLIC[l.local_rsd].interdit) ajouts.push(`${nom} : local avec interdiction de fumer (valeur par défaut).`);
    });
    return { projet: p, erreurs, ajouts };
  }

  function resumer(p, r, c) {
    c = c || { erreurs: [], ajouts: [] };
    if (!r || !r.calcule) return { conforme: false, verdict: "Calcul impossible : aucune ligne complète.", erreurs: [...(c.erreurs || []), ...((r && r.alertes) || []).map(a => a.texte)], completions: c.ajouts || [] };
    const hautes = r.alertes.filter(a => a.niveau === "haute");
    const f = x => Number(x).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    return {
      conforme: !(c.erreurs || []).length && !hautes.length,
      verdict: `Air neuf ${f(r.batiment.air_neuf)} m³/h, extraction ${f(r.batiment.extraction)} m³/h, ${r.systemes.length} réseau(x).` + (hautes.length ? ` ${hautes.length} point(s) à corriger.` : ""),
      textes: r.sources,
      batiment: r.batiment,
      reseaux: r.systemes,
      lignes: r.lignes.map(l => ({ nom: l.nom, reseau: l.systeme, niveau: l.niveau, quantite: l.quantite, type: l.type,
        air_neuf_m3h: l.retenu.an, extraction_m3h: l.retenu.ex, demande_par_le_texte: l.reglementaire, base: l.base, texte: l.article,
        ...(l.total_min != null ? { total_minimal_m3h: l.total_min, cuisine_reduit_m3h: l.cuisine_reduit } : {}),
        ...(l.entrees ? { entrees_air: { par_piece_m3h: l.entrees.parPiece, somme_m3h: l.entrees.somme, exigee_m3h: l.entrees.exige } } : {}),
        ...(l.soufflage ? { soufflage: { sejour_m3h: l.soufflage.sejour, autres_pieces: l.soufflage.chambres, par_piece_m3h: l.soufflage.chambre, au_debit_minimal_m3h: l.soufflage.mini } } : {}),
        ...(l.foisonnement ? { foisonnement: { k: l.foisonnement.k, bouches: l.foisonnement.N, extraction_de_dimensionnement_m3h: l.foisonnement.ex } } : {}),
        ...(l.fenetres ? { aeration_par_les_fenetres: true } : {}) })),
      alertes: r.alertes, hypotheses: r.hypotheses, erreurs: c.erreurs || [], completions: c.ajouts || []
    };
  }

  function calculer(entree) {
    const c = completer(entree);
    if (!c.projet) return { projet: null, resultat: null, resume: resumer(null, null, c) };
    const r = D.calculer(c.projet);
    return { projet: c.projet, resultat: r, resume: resumer(c.projet, r, c) };
  }

  function catalogue() {
    return {
      types: D.TYPES, textes: D.SOURCES,
      aerations: D.AERATIONS,
      entrees_air: { fuites_sous_20Pa_m3h: D.QF_20PA, modules_usuels_par_nombre_de_pieces: D.MODULES },
      fenetres: { volume_par_occupant_travail_m3: D.VOLUME_TRAVAIL, volume_par_occupant_public_m3: D.FENETRES_PUBLIC },
      logement: { debits_par_piece_art_3: D.ART3, total_minimal_art_4: D.ART4_TOTAL, cuisine_reduit_art_4: D.ART4_CUISINE, total_minimal_module_art_4: D.ART4_MODULE, note: "Les listes de l'art. 4 vont de 1 à 7 pièces principales." },
      travail: D.TRAVAIL, public: D.PUBLIC, specifique: D.SPECIFIQUE
    };
  }

  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    return [
      { name: "debits_catalogue", title: "Valeurs des textes", lieu: "partout", lecture: true,
        description: "Rend les types de ligne et les valeurs des textes (logements, locaux de travail, public, sanitaires et cuisines) avec leurs identifiants. À lire avant de saisir.",
        inputSchema: sansEntree, executer: () => catalogue() },
      { name: "debits_exemple", title: "Exemple de projet", lieu: "partout", lecture: true,
        description: "Rend un projet complet (logements sur VMC, bureaux sur centrale) au format attendu par debits_calculer.",
        inputSchema: sansEntree, executer: () => exemple() },
      { name: "debits_calculer", title: "Calculer les débits de ventilation d'un bâtiment", lieu: "partout", lecture: true,
        description: "Calcule les débits réglementaires de chaque logement et local, contrôle les débits retenus, totalise par réseau et pour le bâtiment. Rend conforme, verdict, alertes, textes, hypothèses et completions. Ne modifie rien.",
        inputSchema: { type: "object", required: ["projet"], properties: { projet: schemaProjet() } }, executer: a => calculer(a && a.projet).resume }
    ];
  }
  function outilsPage() {
    return [
      { name: "debits_lire", title: "Lire le projet de la page", lieu: "page", lecture: true,
        description: "Rend le projet affiché dans la page et le résumé de son calcul.", inputSchema: sansEntree },
      { name: "debits_charger", title: "Charger un projet dans la page", lieu: "page", lecture: false,
        description: "Remplace le projet de la page par celui donné, recalcule et rend le résumé. Le projet remplacé reste récupérable par debits_restaurer.",
        inputSchema: { type: "object", required: ["projet"], properties: { projet: schemaProjet() } } },
      { name: "debits_restaurer", title: "Restaurer le projet d'avant", lieu: "page", lecture: false,
        description: "Remet dans la page le projet qu'avait remplacé le dernier debits_charger.", inputSchema: sansEntree },
      { name: "debits_note", title: "Note de calcul des débits de ventilation", lieu: "page", lecture: true,
        description: "Produit la note de calcul à la charte B27 (page de garde, textes, synthèse par réseau, logements, locaux, hypothèses) pour le projet de la page. Option affaire : champs de la page de garde. L'indice ne change qu'à une nouvelle diffusion.",
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : nouvel onglet ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre et sommaire." } } } }
    ];
  }
  const publie = C.publie;

  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [{ url: OUTIL.url, titre: "Débits de ventilation", api: "window.B27", webmcp: true }],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul et résumé" },
        { fichier: "src/pilotage_ia.js", global: "PILOTAGE_IA", node: "require('./src/pilotage_ia.js')", role: "partie commune du pilotage par une IA des outils B27" },
        { fichier: "src/debits.js", global: "DEBITS", node: "require('./src/debits.js')", role: "débits des textes et totaux" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: ["2026-07-28", "2025-11-25"] },
      outils: [...outils().map(publie), ...outilsPage().map(publie)]
    };
  }

  function actionsPage(page) {
    return C.actionsPage({ page, completer, resumer, cle: "projet", messages: { noteVide: () => ["Rien à mettre dans la note : saisir d'abord un local."] } });
  }
  function brancherPage(page) {
    return C.brancherPage({
      outil: OUTIL, prefixe: "debits_", cle: "projet", decrire: description,
      outils: outils(), outilsPage: outilsPage(), actions: actionsPage(page),
      aide: `Calculette pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un. Description complète : B27.decrire() ou ${OUTIL.url}b27-outil.json.`,
      raccourcis: { catalogue, exemple, calculer: projet => calculer(projet).resume }
    });
  }

  const API = { CONVENTION, OUTIL, FORMAT, projetVide, exemple, schemaProjet, completer, resumer, calculer, catalogue, outils, outilsPage, publie, description, actionsPage, brancherPage };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);
