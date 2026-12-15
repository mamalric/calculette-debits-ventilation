/* Pilotage par une IA des outils B27, convention "b27-outil 1" : partie commune à toutes les
   calculettes. Copie maîtresse dans _modele/_outils/pilotage-ia/ ; chaque calculette en porte une
   copie identique, src/pilotage_ia.js (python copier.py <dossier de la calculette>), que ses tests
   comparent à la copie maîtresse. Ne pas modifier une copie : modifier la maîtresse, puis recopier.
   Sans dépendance ni accès au DOM hors de la page : chargé par la page (script classique, global
   PILOTAGE_IA, avant src/api_ia.js) et par Node (require).
   Ce qui est propre à une calculette reste dans son src/api_ia.js : schémas, completer, résumé,
   outils, description. Ici : forme publiée d'un outil, actions de la page (lire, charger,
   restaurer, note), window.B27 et déclaration WebMCP, serveur MCP en stdio, pont entre ce serveur
   et la page ouverte dans le navigateur, client MCP de test. */
(function (racine) {
  "use strict";
  const CONVENTION = "b27-outil 1";
  const VERSION = "1";
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));
  const num = x => x != null && x !== "" && isFinite(Number(x));

  /* Forme publiée d'un outil (b27-outil.json, tools/list) : sans la fonction executer. Un outil
     déclare name, title, description, inputSchema, lieu ("partout" : page, serveur MCP, Node ;
     "page" : il agit sur la page ouverte) et lecture (lecture seule ou non). */
  const publie = o => ({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema, lieu: o.lieu,
    annotations: { readOnlyHint: o.lecture, ...(o.lecture ? {} : { destructiveHint: false }), idempotentHint: true, openWorldHint: false } });

  /* ------------------------------------------------------------------ retouches ciblées
     Applique des changements à un objet saisi (déjà copié) sans le réécrire : éléments des listes
     désignés par leur id, champs donnés remplacés (null retire le champ), ajouts et suppressions.
     regles : listes { nom: champs admis (propriétés JSON Schema) }, objets { nom: champs }, simples
     { nom: propriété }, traduire(objet, liste, element, champs) rend les champs réellement à écrire,
     verifier(objet, ajoutes) rend des erreurs. Tout ou rien : à la moindre erreur, rien à installer. */
  function appliquer(d, ch, regles) {
    const erreurs = [], modifications = [], ajoutes = {};
    const dit = v => v === undefined ? "(absent)" : typeof v === "string" ? v : JSON.stringify(v).slice(0, 80);
    const genre = v => Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
    const admis = (prop, v) => {
      const types = [].concat((prop && prop.type) || []);
      if (types.length && !types.includes(genre(v)) && !(types.includes("number") && genre(v) === "integer")) return false;
      return !(prop && prop.enum && !prop.enum.includes(v));
    };
    const ecrire = (cible, champs, props, ou) => {
      for (const [k, v] of Object.entries(champs)) {
        if (k === "id") continue;
        if (!props[k]) { erreurs.push(`${ou} : champ ${k} inconnu ; champs admis : ${Object.keys(props).join(", ")}.`); continue; }
        if (v !== null && !admis(props[k], v)) { erreurs.push(`${ou}.${k} : valeur ${dit(v)} refusée (${[].concat(props[k].enum || props[k].type).join(", ")} attendu).`); continue; }
        if (v === null ? cible[k] === undefined : JSON.stringify(cible[k]) === JSON.stringify(v)) continue;
        modifications.push(`${ou}.${k} : ${dit(cible[k])} -> ${v === null ? "(retiré)" : dit(v)}`);
        if (v === null) delete cible[k]; else cible[k] = v;
      }
    };
    const connues = [...Object.keys(regles.listes), ...Object.keys(regles.objets || {}), ...Object.keys(regles.simples || {}), "ajouter", "supprimer"];
    for (const k of Object.keys(ch)) if (!connues.includes(k)) erreurs.push(`${k} : inconnu ; attendu : ${connues.join(", ")}.`);
    for (const [liste, ids] of Object.entries(ch.supprimer || {})) {
      if (!regles.listes[liste]) { erreurs.push(`supprimer.${liste} : liste inconnue.`); continue; }
      for (const id of [].concat(ids)) {
        const i = (d[liste] || []).findIndex(x => x.id === id);
        if (i < 0) erreurs.push(`supprimer : ${liste} ${id} introuvable.`);
        else { d[liste].splice(i, 1); modifications.push(`${liste} ${id} supprimé`); }
      }
    }
    for (const liste of Object.keys(regles.listes)) for (const c of [].concat(ch[liste] || [])) {
      const x = (d[liste] || []).find(y => y.id === (c && c.id));
      if (!x) { erreurs.push(`${liste} ${c && c.id} introuvable.`); continue; }
      ecrire(x, regles.traduire ? regles.traduire(d, liste, x, c) : c, regles.listes[liste], x.id);
    }
    for (const [liste, elements] of Object.entries(ch.ajouter || {})) {
      if (!regles.listes[liste]) { erreurs.push(`ajouter.${liste} : liste inconnue.`); continue; }
      for (const c of [].concat(elements)) {
        if (!c || !c.id) { erreurs.push(`ajouter.${liste} : un id est nécessaire.`); continue; }
        if ((d[liste] || (d[liste] = [])).some(y => y.id === c.id)) { erreurs.push(`ajouter : ${liste} ${c.id} existe déjà.`); continue; }
        const x = { id: c.id };
        const avant = modifications.length;
        ecrire(x, c, regles.listes[liste], c.id);
        modifications.length = avant;
        d[liste].push(x); (ajoutes[liste] || (ajoutes[liste] = [])).push(c.id);
        modifications.push(`${liste} ${c.id} ajouté`);
      }
    }
    for (const [nom, props] of Object.entries(regles.objets || {})) if (ch[nom]) ecrire(d[nom] || (d[nom] = {}), ch[nom], props, nom);
    for (const [nom, prop] of Object.entries(regles.simples || {})) if (ch[nom] !== undefined) ecrire(d, { [nom]: ch[nom] }, { [nom]: prop }, "réseau");
    if (!erreurs.length && regles.verifier) erreurs.push(...regles.verifier(d, ajoutes));
    return { objet: d, modifications, erreurs };
  }

  /* ------------------------------------------------------------------ actions de la page
     o.page : ce que fournit la page :
       donnees() (ou reseau() / projet()) : l'objet saisi, tel que la page l'enregistre ;
       resultat() : le résultat du calcul affiché ; pret() : la note peut être produite ;
       installer(d, disposer) : remplace l'objet affiché (le dispose si demandé) et rend le nombre
       de coudes ajoutés ; affaire(champs) ; note() : la NoteB27 ; cle : clé du stockage local ;
       versionTrace : version du tracé du synoptique.
     o.completer(d) rend { [cle]: objet complété, erreurs, ajouts } ; o.resumer(objet, resultat,
     complement) rend le résumé. o.cle : "reseau" (défaut) ou "projet". o.disposer : l'objet est un
     réseau à coordonnées x, y, disposé par la page quand elles manquent (défaut : cle "reseau").
     o.messages : coudes(n) (remarque sur les coudes ajoutés), noteVide(page) (erreurs rendues quand
     la note ne peut pas être produite), aucun (rien à restaurer).
     Facultatifs : o.essentiel(objet, resume) rend la lecture courte (lire la rend alors par défaut,
     et l'objet entier avec { detail: "complet" }) ; o.modification : règles de appliquer(), ajoute
     l'action modifier. */
  function actionsPage(o) {
    const page = o.page, cle = o.cle || "reseau", nom = cle === "reseau" ? "réseau" : cle;
    const disposer = o.disposer != null ? o.disposer : cle === "reseau";
    const M = o.messages || {};
    const donnees = () => (page.donnees ? page.donnees() : page[cle]());
    const AVANT = page.cle + "_avant_ia";
    const vide = { erreurs: [], ajouts: [] };
    const courant = c => { const res = page.resultat(); return res ? o.resumer(donnees(), res, c || vide) : null; };
    const sansXY = d => Array.isArray(d.noeuds) && d.noeuds.some(n => !num(n.x) || !num(n.y));
    const valide = o.valide || (d => !!d && typeof d === "object" && (!disposer || Array.isArray(d.noeuds)));
    const garder = () => { try { localStorage.setItem(AVANT, JSON.stringify(donnees())); } catch (e) { /* stockage indisponible */ } };
    const coudes = n => (M.coudes ? M.coudes(n) : `${n} coude${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""} au tracé : tronçon${n > 1 ? "s" : ""} de longueur nulle, sans effet sur le calcul.`);
    const actions = {
      lire: (entree = {}) => o.essentiel && entree.detail !== "complet" ? o.essentiel(donnees(), courant()) : { [cle]: copie(donnees()), resume: courant() },
      charger: (entree = {}) => {
        const d = entree[cle];
        if (!d || typeof d !== "object") return { ok: false, erreurs: [`${cle} manquant.`] };
        const c = o.completer(d);
        const r = c[cle];
        if (!r || c.erreurs.length) return { ok: false, erreurs: c.erreurs, completions: c.ajouts };
        const aDisposer = disposer && sansXY(r);
        if (disposer && !aDisposer && r.trace == null && page.versionTrace != null) r.trace = page.versionTrace;
        garder();
        const k = page.installer(r, aDisposer) || 0;
        return { ok: true, ...(aDisposer ? { disposition: "automatique" } : {}), ...(k ? { coudes_ajoutes: k, remarque: coudes(k) } : {}), resume: courant(c) };
      },
      restaurer: () => {
        let r = null;
        try { r = JSON.parse(localStorage.getItem(AVANT) || "null"); } catch (e) { r = null; }
        if (!valide(r)) return { ok: false, erreurs: [M.aucun || `Aucun ${nom} à restaurer.`] };
        garder();   // l'objet remplacé devient à son tour récupérable
        page.installer(r, false);
        return { ok: true, resume: courant() };
      },
      note: (opt = {}) => {
        if (!page.pret()) return { ok: false, erreurs: M.noteVide ? M.noteVide(page) : [`Rien à mettre dans la note : chargez d'abord un ${nom} qui se calcule.`] };
        if (opt.affaire && typeof opt.affaire === "object") page.affaire(opt.affaire);
        const n = page.note(), html = n.html(), sortie = opt.sortie || "ouvrir";
        const fichier = ((n.numero ? "NDC " + n.numero + " - " : "") + n.titre + " - IND " + ((n.a && n.a.indice) || "0") + ".html").replace(/[\\/:*?"<>|]+/g, "_");
        if (sortie === "ouvrir") n.ouvrir();
        else if (sortie === "telecharger") {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = fichier;
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        return { ok: true, sortie, titre: n.titre, fichier, octets: html.length, sommaire: (n.toc || []).map(t => t[2]), ...(sortie === "html" ? { html } : {}) };
      }
    };
    if (o.modification) actions.modifier = (entree = {}) => {
      const a = appliquer(copie(donnees()), entree, o.modification);
      if (a.erreurs.length) return { ok: false, erreurs: a.erreurs };
      if (!a.modifications.length) return { ok: false, erreurs: ["Rien à changer : aucune modification demandée, ou les valeurs sont déjà en place."] };
      const r = actions.charger({ [cle]: a.objet });
      if (!r.ok) return r;
      const s = r.resume || {};
      return { ok: true, modifications: a.modifications, conforme: s.conforme, verdict: s.verdict, alertes: s.alertes, erreurs: s.erreurs };
    };
    return actions;
  }

  /* ------------------------------------------------------------------ pont avec la page ouverte
     Une page ne peut pas lancer un programme : c'est le serveur MCP, lancé par Claude Code ou Codex,
     qui écoute sur 127.0.0.1, et la page qui s'y connecte quand son utilisateur a activé "Pilotage
     IA". Échanges en POST JSON : /page/bonjour, /page/attendre (tenu jusqu'à 25 s), /page/actif et
     /page/resultat. Plusieurs sessions : la première tient le port, les autres lui passent leurs
     appels (/relais) et prennent sa place quand elle se ferme. Plusieurs onglets : le dernier
     utilisé reçoit. Gardes : écoute locale seule, adresse demandée et origine de la page contrôlées,
     aucun autre outil que ceux nommés par la calculette.

     Côté page. o : port, outil (id), noms (outils servis), lecture(nom), appeler(nom, entree),
     bouton (élément <button> vide de l'en-tête), surCommande(nom, resultat). */
  const ETATS_PONT = {
    eteint: ["Pilotage IA : éteint", "Laisser une session Claude ou Codex de ce poste lire et modifier la saisie de cette page. La session reçoit alors ce que vous avez saisi."],
    attente: ["Pilotage IA : en attente", "Aucune session Claude ou Codex ne répond sur ce poste pour l'instant ; la page se connectera dès qu'une session démarre. Cliquer pour arrêter."],
    connecte: ["Pilotage IA : connecté", "Une session IA de ce poste peut lire et modifier la saisie de cette page. Cliquer pour arrêter."],
    bloque: ["Pilotage IA : bloqué", "Le navigateur refuse à ce site l'accès aux applications de cet appareil : l'autoriser dans les réglages du site, puis recharger la page."]
  };
  // le bouton n'est qu'une icône (processeur et IA) : sa couleur dit l'état, et une pastille creuse (en attente) ou
  // pleine (bloqué) le dit aussi sans la couleur ; le nom et l'explication se lisent au survol
  const ICONE_PONT = '<svg class="ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20v2"/><path d="M12 2v2"/><path d="M16 9v6"/><path d="M17 20v2"/><path d="M17 2v2"/><path d="M2 12h2"/><path d="M2 17h2"/><path d="M2 7h2"/><path d="M20 12h2"/><path d="M20 17h2"/><path d="M20 7h2"/><path d="M7 20v2"/><path d="M7 2v2"/><path d="M8 13h4"/><path d="M8 15v-4a2 2 0 0 1 4 0v4"/><rect x="4" y="4" width="16" height="16" rx="2"/></svg>';
  const STYLE_PONT = ".btn.b27-pont,header .actions .btn.b27-pont{position:relative;width:32px;height:32px;padding:0;gap:0;justify-content:center;flex:none}" +
    ".b27-point{display:none;position:absolute;top:-4px;right:-4px;width:10px;height:10px;border-radius:50%}" +
    ".btn.b27-pont[data-etat=eteint]{color:var(--discret,#676e69)}" +
    ".btn.b27-pont[data-etat=attente]{color:var(--moyenne,#b87a15);border-color:var(--moyenne,#b87a15);background:var(--moyenne-fond,#fdf3e2)}" +
    "[data-etat=attente] .b27-point{display:block;background:var(--papier,#fff);border:2px solid var(--moyenne,#b87a15)}" +
    ".btn.b27-pont[data-etat=connecte]{color:var(--sur-primaire,#fff);background:var(--primaire,#7da32f);border-color:var(--primaire,#7da32f)}" +
    ".btn.b27-pont[data-etat=bloque]{color:var(--haute,#bc3f38);border-color:var(--haute,#bc3f38);background:var(--haute-fond,#fbeae8)}" +
    "[data-etat=bloque] .b27-point{display:block;background:var(--haute,#bc3f38);border:2px solid var(--papier,#fff)}" +
    ".btn.b27-pont:hover{filter:brightness(.96)}";
  function pontPage(o) {
    const base = `http://127.0.0.1:${o.port}`, memoire = o.outil + "_pilotage";
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const options = {};
    try { new Request(base, { targetAddressSpace: "loopback" }); options.targetAddressSpace = "loopback"; } catch (e) { /* navigateur qui ne connaît pas cette valeur */ }
    let actif = document.hidden ? 0 : Date.now(), marche = false, tour = 0, arret = null, reveil = null, etat = "eteint";

    const style = document.createElement("style");
    style.textContent = STYLE_PONT;
    document.head.appendChild(style);
    o.bouton.innerHTML = ICONE_PONT + '<span class="b27-point" aria-hidden="true"></span>';
    o.bouton.classList.add("b27-pont");
    o.bouton.hidden = false;
    const montrer = e => {
      etat = e;
      o.bouton.dataset.etat = e;
      o.bouton.title = `${ETATS_PONT[e][0]}. ${ETATS_PONT[e][1]}`;
      o.bouton.setAttribute("aria-label", ETATS_PONT[e][0]);
      o.bouton.setAttribute("aria-pressed", String(e !== "eteint"));
    };
    const poster = async (chemin, corps, signal) => {
      const r = await fetch(base + chemin, { ...options, method: "POST", cache: "no-store", signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outil: o.outil, page: id, actif, ...corps }) });
      if (!r.ok) throw new Error(`pont ${r.status}`);
      return r.json();
    };
    const pause = ms => new Promise(ok => { reveil = ok; setTimeout(ok, ms); });
    // une page locale n'a besoin d'aucune autorisation, même quand le navigateur répond "denied"
    const refuse = async () => {
      if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return false;
      for (const name of ["loopback-network", "local-network-access"]) {
        try { return (await navigator.permissions.query({ name })).state === "denied"; } catch (e) { /* nom inconnu ici */ }
      }
      return false;
    };
    async function executer(c) {
      let resultat, erreur;
      try {
        if (!o.noms.includes(c.nom)) throw new Error(`Outil ${c.nom} non servi par cette page.`);
        if (!o.lecture(c.nom) && document.querySelector("dialog[open]")) throw new Error("Une fenêtre est ouverte dans la page : la fermer avant de modifier la saisie.");
        resultat = await o.appeler(c.nom, c.entree);
      } catch (e) { erreur = (e && e.message) || String(e); }
      await poster("/page/resultat", { n: c.n, resultat, erreur });
      if (!erreur && o.surCommande) o.surCommande(c.nom, resultat);
    }
    async function boucle(monTour) {
      const courant = () => marche && monTour === tour;
      while (courant()) {
        try {
          if (etat !== "connecte") { await poster("/page/bonjour"); if (!courant()) return; montrer("connecte"); }
          arret = new AbortController();
          const r = await poster("/page/attendre", {}, arret.signal);
          if (!courant()) return;
          if (r.commande) await executer(r.commande);
        } catch (e) {
          if (!courant()) return;
          const bloque = await refuse();
          if (!courant()) return;
          montrer(bloque ? "bloque" : "attente");
          await pause(3000);
        }
      }
    }
    const retenir = v => { try { localStorage.setItem(memoire, v); } catch (e) { /* stockage indisponible */ } };
    const activer = () => { if (marche) return; marche = true; actif = Date.now(); retenir("1"); montrer("attente"); boucle(++tour); };
    const desactiver = () => { marche = false; tour++; retenir("0"); if (arret) arret.abort(); montrer("eteint"); };
    o.bouton.addEventListener("click", () => (marche ? desactiver() : activer()));
    // l'onglet qu'on reprend devient celui qui reçoit, et réessaie sans attendre
    const reprendre = () => {
      if (!marche || document.hidden) return;
      actif = Date.now();
      if (reveil) reveil();
      if (etat === "connecte") poster("/page/actif").catch(() => {});
    };
    window.addEventListener("focus", reprendre);
    document.addEventListener("visibilitychange", reprendre);
    let memo = null;
    try { memo = localStorage.getItem(memoire); } catch (e) { /* stockage indisponible */ }
    montrer("eteint");
    if (memo === "1") { marche = true; montrer("attente"); boucle(++tour); }
    return { activer, desactiver, etat: () => etat };
  }

  /* ------------------------------------------------------------------ dans la page
     Pose window.B27 (même interface sur toutes les calculettes B27) et déclare les outils en
     WebMCP quand le navigateur le propose (document.modelContext, ou navigator.modelContext des
     premières versions de Chrome et Edge). o : outil (OUTIL de la calculette), prefixe des outils
     de la page (eaux_pluviales_, eau_froide_cvc_...), outils (ceux qui tournent partout, avec
     executer), outilsPage (ceux de la page, sans executer), actions (actionsPage), cle, volet,
     aide, decrire, raccourcis (catalogue, exemple, calculer et ce que la calculette ajoute), pont
     (facultatif : port, outils (noms servis), bouton, surCommande : voir pontPage). */
  function brancherPage(o) {
    const cle = o.cle || "reseau", A = o.actions;
    const liste = [...o.outils, ...o.outilsPage.map(x => ({ ...x, executer: A[x.name.slice(o.prefixe.length)] }))];
    const parNom = Object.fromEntries(liste.map(x => [x.name, x]));
    const appeler = async (nom, entree) => {
      const x = parNom[nom];
      if (!x) throw new Error(`Outil ${nom} inconnu ici. Outils de la page : ${liste.map(y => y.name).join(", ")}.`);
      return x.executer(entree || {});
    };
    racine.B27 = {
      convention: CONVENTION, outil: o.outil, ...(o.volet ? { volet: o.volet } : {}),
      aide: o.aide, decrire: o.decrire,
      outils: () => liste.map(publie),
      appeler,
      ...(o.raccourcis || {}),
      lire: () => A.lire({ detail: "complet" }),
      charger: d => A.charger({ [cle]: d }),
      restaurer: () => A.restaurer({}),
      note: options => A.note(options || {})
    };
    const mc = (typeof document !== "undefined" && document.modelContext) || (typeof navigator !== "undefined" && navigator.modelContext);
    let declares = 0;
    if (mc && typeof mc.registerTool === "function") for (const x of liste) {
      try {
        mc.registerTool({ name: x.name, title: x.title, description: x.description, inputSchema: x.inputSchema,
          annotations: { readOnlyHint: x.lecture }, execute: async entree => appeler(x.name, entree) });
        declares++;
      } catch (e) { /* outil déjà déclaré, ou interface différente : window.B27 reste disponible */ }
    }
    racine.B27.webmcp = declares;
    if (o.pont && o.pont.bouton) racine.B27.pilotage = pontPage({ ...o.pont, outil: o.outil.id, noms: o.pont.outils,
      lecture: nom => !!(parNom[nom] && parNom[nom].lecture), appeler });
    return racine.B27;
  }

  /* ------------------------------------------------------------------ pont, côté serveur (Node)
     Voir pontPage pour le principe. o : port, origines (pages admises), outil (id), nom (de la
     calculette), ouvrir (où ouvrir la page, pour le message d'erreur), outils (noms servis),
     journal, delais (pour les tests). Rend { demander(nom, entree), ecouter(), fermer() }. */
  const DELAIS_PONT = { attente: 25000, page: 8000, execution: 30000, reprise: 3000, grace: 4000 };
  const OCTETS_PONT = 8e6;
  function pontLocal(o) {
    const http = require("http");
    const d = { ...DELAIS_PONT, ...(o.delais || {}) };
    const journal = o.journal || (() => {});
    const absente = `Aucune page de la ${o.nom} n'est connectée. L'ouvrir${o.ouvrir ? " (" + o.ouvrir + ")" : ""} et activer son bouton "Pilotage IA".`;
    const pages = new Map();    // id → { id, actif, vue, tenue : sa requête en attente }
    const appels = new Map();   // numéro → { nom, entree, page, delai, tenir, rompre }
    const file = [];            // appels pas encore remis à une page
    let numero = 0, serveur = null, essai = null, ferme = false, veille = null;

    const repondreHttp = (res, code, corps, entetes) => {
      if (res.writableEnded || res.destroyed) return;
      res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...(entetes || {}) });
      res.end(JSON.stringify(corps));
    };
    const liberer = (p, corps) => {
      const t = p.tenue;
      if (!t) return;
      p.tenue = null; p.vue = Date.now(); clearTimeout(t.delai);
      repondreHttp(t.res, 200, corps, t.entetes);
    };
    const finir = (k, resultat, erreur) => {
      const a = appels.get(k);
      if (!a) return;
      appels.delete(k); clearTimeout(a.delai);
      const i = file.indexOf(k);
      if (i >= 0) file.splice(i, 1);
      if (erreur) a.rompre(new Error(erreur)); else a.tenir(resultat);
    };
    const joignable = p => !!p.tenue || Date.now() - p.vue < d.grace;
    const cible = () => [...pages.values()].filter(joignable).sort((a, b) => b.actif - a.actif)[0];
    function distribuer() {
      const p = file.length ? cible() : null;
      if (!p || !p.tenue) return;   // servie à sa prochaine requête
      const k = file.shift(), a = appels.get(k);
      clearTimeout(a.delai);
      a.page = p.id;
      a.delai = setTimeout(() => finir(k, null, "La page n'a pas répondu à temps : vérifier qu'elle est toujours ouverte, puis la relire."), d.execution);
      liberer(p, { commande: { n: k, nom: a.nom, entree: a.entree } });
    }
    const demanderLocal = (nom, entree) => new Promise((tenir, rompre) => {
      const k = ++numero;
      appels.set(k, { nom, entree: entree || {}, tenir, rompre, delai: setTimeout(() => finir(k, null, absente), d.page) });
      file.push(k);
      distribuer();
    });

    function aiguiller(url, c, res, cors) {
      if (!c || c.outil !== o.outil) return repondreHttp(res, 409, { erreur: `Ce port sert ${o.outil}.` }, cors);
      if (url === "/relais") {
        if (!o.outils.includes(c.nom)) return repondreHttp(res, 403, { erreur: `Outil ${c.nom} non servi.` });
        return demanderLocal(c.nom, c.entree).then(r => repondreHttp(res, 200, { resultat: r }), e => repondreHttp(res, 200, { erreur: e.message }));
      }
      const id = String(c.page || "");
      if (!id) return repondreHttp(res, 400, { erreur: "Page sans identifiant." }, cors);
      let p = pages.get(id);
      if (!p) pages.set(id, p = { id, actif: 0, vue: 0, tenue: null });
      p.actif = Number(c.actif) || p.actif; p.vue = Date.now();
      if (url === "/page/bonjour" || url === "/page/actif") { repondreHttp(res, 200, { ok: true }, cors); return distribuer(); }
      if (url === "/page/resultat") {
        const a = appels.get(c.n);
        if (a && a.page === id) finir(c.n, c.resultat, c.erreur);
        return repondreHttp(res, 200, { ok: true }, cors);
      }
      if (url === "/page/attendre") {
        liberer(p, {});
        const t = p.tenue = { res, entetes: cors, delai: setTimeout(() => liberer(p, {}), d.attente) };
        // page fermée ou pilotage arrêté : elle ne doit plus rien recevoir
        res.on("close", () => { if (p.tenue === t) { p.tenue = null; clearTimeout(t.delai); pages.delete(id); } });
        return distribuer();
      }
      return repondreHttp(res, 404, { erreur: "Adresse inconnue." }, cors);
    }

    function traiter(req, res) {
      const hote = req.headers.host, origine = req.headers.origin, relais = req.url === "/relais";
      // adresse demandée contrôlée : un nom de domaine détourné vers 127.0.0.1 est refusé
      if (hote !== `127.0.0.1:${o.port}` && hote !== `localhost:${o.port}`) return repondreHttp(res, 403, { erreur: "Adresse refusée." });
      // /relais : une autre session de ce poste, jamais une page (un navigateur envoie son origine et
      // ne peut pas poser X-B27-Relais sans la demander d'abord)
      if (relais ? origine !== undefined || req.headers["x-b27-relais"] !== "1" : !o.origines.includes(origine)) return repondreHttp(res, 403, { erreur: "Origine refusée." });
      const cors = relais ? {} : { "Access-Control-Allow-Origin": origine, Vary: "Origin" };
      if (req.method === "OPTIONS" && !relais) {
        res.writeHead(204, { ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Private-Network": "true", "Access-Control-Max-Age": "600" });
        return res.end();
      }
      if (req.method !== "POST" || !/^application\/json/.test(req.headers["content-type"] || "")) return repondreHttp(res, 405, { erreur: "POST JSON attendu." }, cors);
      const morceaux = [];
      let taille = 0;
      req.on("data", m => { taille += m.length; if (taille > OCTETS_PONT) req.destroy(); else morceaux.push(m); });
      req.on("end", () => {
        let c;
        try { c = JSON.parse(Buffer.concat(morceaux).toString("utf8")); } catch (e) { return repondreHttp(res, 400, { erreur: "JSON illisible." }, cors); }
        try { aiguiller(req.url, c, res, cors); } catch (e) { journal("erreur", e.stack || e.message); repondreHttp(res, 500, { erreur: "Erreur interne." }, cors); }
      });
    }

    function ecouter() {
      if (serveur || ferme || !o.port) return Promise.resolve(!!serveur);
      if (essai) return essai;
      return (essai = new Promise(ok => {
        const s = http.createServer(traiter);
        s.once("error", e => { essai = null; if (e.code !== "EADDRINUSE") journal("pont", e.message); ok(false); });
        s.listen({ port: o.port, host: "127.0.0.1", exclusive: true }, () => { serveur = s; essai = null; journal(`pont avec la page : http://127.0.0.1:${o.port}`); ok(true); });
      }));
    }
    function relayer(nom, entree) {
      return new Promise((tenir, rompre) => {
        const corps = JSON.stringify({ outil: o.outil, nom, entree });
        const autre = () => new Error(`Le port ${o.port} est tenu par un autre programme : le pilotage de la page est impossible.`);
        const req = http.request({ host: "127.0.0.1", port: o.port, path: "/relais", method: "POST", agent: false,
          headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(corps), "X-B27-Relais": "1" } }, res => {
          const morceaux = [];
          res.on("data", m => morceaux.push(m));
          res.on("error", rompre);
          res.on("end", () => {
            let r;
            try { r = JSON.parse(Buffer.concat(morceaux).toString("utf8")); } catch (e) { return rompre(autre()); }
            // la session qui tient le port a chargé une version antérieure, sans cet outil
            if (res.statusCode === 403 && /non servi/.test(r.erreur || "")) return rompre(new Error("La session qui tient le lien avec la page a démarré avant la dernière mise à jour de la calculette : la fermer (ou fermer les anciennes sessions), puis recommencer."));
            if (res.statusCode !== 200) return rompre(autre());
            if (r.erreur) return rompre(new Error(r.erreur));
            tenir(r.resultat);
          });
        });
        req.setTimeout(d.page + d.execution + 5000, () => req.destroy(new Error("La session qui tient le lien avec la page n'a pas répondu.")));
        req.on("error", rompre);
        req.end(corps);
      });
    }
    async function demander(nom, entree) {
      if (!o.port) throw new Error("Pilotage de la page désactivé sur ce serveur (B27_PONT_PORT=0).");
      if (await ecouter()) return demanderLocal(nom, entree);
      try { return await relayer(nom, entree); }
      catch (e) {
        if (e.code === "ECONNREFUSED" && await ecouter()) return demanderLocal(nom, entree);
        if (e.code === "ECONNRESET") throw new Error("La session qui tenait le lien s'est fermée pendant l'appel : relire la page avant de recommencer.");
        throw e;
      }
    }
    if (o.port) { ecouter(); veille = setInterval(ecouter, d.reprise); }   // reprend le port libéré par une autre session
    const fermer = () => new Promise(ok => {
      ferme = true; clearInterval(veille);
      for (const p of pages.values()) liberer(p, {});
      if (!serveur) return ok();
      const s = serveur; serveur = null; s.close(() => ok()); s.closeAllConnections();
    });
    return { demander, ecouter, fermer };
  }

  /* ------------------------------------------------------------------ serveur MCP (Node)
     Transport stdio, sans dépendance. Protocole MCP 2026-07-28 (sans état : server/discover, puis
     chaque requête porte params._meta["io.modelcontextprotocol/protocolVersion"]) et, pour les
     clients actuels, l'ancienne poignée de main initialize (2025-11-25 et avant). Un message JSON
     par ligne sur stdin et stdout ; rien d'autre sur stdout ; journal sur stderr ; fin à la
     fermeture de stdin. "--description" écrit la description publiée (b27-outil.json).
     o : outil (OUTIL), outils (tous : seuls ceux de lieu "partout" sont servis ; leur executer peut
     rendre une promesse, attendue avant de répondre), instructions, description (fonction),
     etiquette du journal, pont (facultatif : port, origines, ouvrir, outils : définitions des outils
     de la page servis par le pont, voir pontLocal ; B27_PONT_PORT remplace le port, 0 l'éteint). */
  const MCP_NOUVELLE = "2026-07-28";
  const MCP_ANCIENNES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
  const CLE_VERSION = "io.modelcontextprotocol/protocolVersion";
  function serveurMCP(o) {
    if (process.argv.includes("--description")) {
      process.stdout.write(JSON.stringify(o.description(), null, 1) + "\n");
      process.exit(0);
    }
    const INFO = { name: o.outil.id, title: o.outil.nom, version: o.outil.version };
    const journal = (...m) => process.stderr.write(`[${o.etiquette || o.outil.id}] ` + m.join(" ") + "\n");
    let pont = null;
    const dePage = o.pont ? o.pont.outils.map(x => ({ ...x, executer: entree => pont.demander(x.name, entree) })) : [];
    if (o.pont) {
      const env = process.env.B27_PONT_PORT;
      pont = pontLocal({ port: env != null && env !== "" ? Number(env) : o.pont.port, origines: o.pont.origines, ouvrir: o.pont.ouvrir,
        outil: o.outil.id, nom: o.outil.nom, outils: dePage.map(x => x.name), journal });
    }
    const OUTILS = [...o.outils.filter(x => x.lieu === "partout"), ...dePage];
    const PAR_NOM = Object.fromEntries(OUTILS.map(x => [x.name, x]));
    const envoyer = m => process.stdout.write(JSON.stringify(m) + "\n");
    const erreur = (id, code, message, data) => envoyer({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });
    /* Appels d'outils asynchrones en cours. Leur réponse part quand la promesse est tenue, sans
       retenir les requêtes suivantes (le client retrouve chaque réponse par son id) ; tout le reste,
       outils synchrones compris, répond aussitôt, dans l'ordre des requêtes. La fermeture de stdin
       attend ces réponses avant de finir. */
    const enCours = new Set();
    const attendre = (m, promesse) => {
      const suivi = promesse
        .catch(e => { journal("erreur", (e && (e.stack || e.message)) || String(e)); erreur(m.id, -32603, "Erreur interne."); })
        .finally(() => enCours.delete(suivi));
      enCours.add(suivi);
    };

    function traiter(m) {
      if (!m || typeof m !== "object" || m.jsonrpc !== "2.0" || typeof m.method !== "string") {
        if (m && m.id != null) erreur(m.id, -32600, "Requête JSON-RPC invalide.");
        return;
      }
      if (m.id === undefined) return;   // notifications/initialized, notifications/cancelled... : rien à répondre
      const p = m.params || {}, meta = p._meta || {};
      const ere = meta[CLE_VERSION] ? "nouvelle" : "ancienne";
      if (ere === "nouvelle" && meta[CLE_VERSION] !== MCP_NOUVELLE && m.method !== "server/discover")
        return erreur(m.id, -32022, `Version du protocole non prise en charge : ${meta[CLE_VERSION]}.`, { supported: [MCP_NOUVELLE], requested: meta[CLE_VERSION] });
      const repondre = r => envoyer({ jsonrpc: "2.0", id: m.id, result: ere === "nouvelle" ? { resultType: "complete", ...r, _meta: { "io.modelcontextprotocol/serverInfo": INFO } } : r });
      switch (m.method) {
        case "initialize": {
          const v = MCP_ANCIENNES.includes(p.protocolVersion) ? p.protocolVersion : MCP_ANCIENNES[0];
          return envoyer({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: INFO, instructions: o.instructions } });
        }
        case "server/discover":
          return envoyer({ jsonrpc: "2.0", id: m.id, result: { resultType: "complete", supportedVersions: [MCP_NOUVELLE], capabilities: { tools: {} }, instructions: o.instructions,
            ttlMs: 3600000, cacheScope: "public", _meta: { "io.modelcontextprotocol/serverInfo": INFO } } });
        case "ping":
          return repondre({});
        case "tools/list": {
          const tools = OUTILS.map(x => { const y = publie(x); delete y.lieu; return y; });
          return repondre(ere === "nouvelle" ? { tools, ttlMs: 3600000, cacheScope: "public" } : { tools });
        }
        case "tools/call": {
          const x = PAR_NOM[p.name];
          if (!x) return erreur(m.id, -32602, `Outil inconnu : ${p.name}. Outils : ${OUTILS.map(y => y.name).join(", ")}.`);
          const rendre = r => {
            const invalide = !!(r && ((Array.isArray(r.erreurs) && r.erreurs.length > 0 && r.conforme === false && /invalide/.test(r.verdict || "")) || (x.lieu === "page" && r.ok === false)));
            return repondre({ content: [{ type: "text", text: JSON.stringify(r) }], structuredContent: r, isError: invalide });
          };
          const echouer = e => {
            journal("erreur", p.name, (e && (e.stack || e.message)) || String(e));
            return repondre({ content: [{ type: "text", text: `Échec de ${p.name} : ${(e && e.message) || String(e)}` }], isError: true });
          };
          try {
            const r = x.executer(p.arguments || {});
            // outil asynchrone (il rend une promesse) : réponse envoyée quand elle est tenue
            if (r && typeof r.then === "function") return attendre(m, (async () => { try { return rendre(await r); } catch (e) { return echouer(e); } })());
            return rendre(r);
          } catch (e) {
            return echouer(e);
          }
        }
        default:
          return erreur(m.id, -32601, `Méthode inconnue : ${m.method}.`);
      }
    }

    let tampon = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", morceau => {
      tampon += morceau;
      let i;
      while ((i = tampon.indexOf("\n")) >= 0) {
        const ligne = tampon.slice(0, i).trim(); tampon = tampon.slice(i + 1);
        if (!ligne) continue;
        let m;
        try { m = JSON.parse(ligne); } catch (e) { erreur(null, -32700, "JSON illisible."); continue; }
        try { traiter(m); } catch (e) { journal("erreur", e.stack || e.message); if (m && m.id != null) erreur(m.id, -32603, "Erreur interne."); }
      }
    });
    process.stdin.on("end", () => {
      if (!enCours.size) return process.exit(0);
      // réponses d'outils asynchrones encore attendues : les envoyer, puis finir une fois stdout vidé
      Promise.allSettled([...enCours]).then(() => process.stdout.write("", () => process.exit(0)));
    });
    journal(`prêt (${OUTILS.length} outils, MCP ${MCP_NOUVELLE} et ${MCP_ANCIENNES[0]})`);
  }

  /* Client MCP minimal pour les tests (Node) : lance le serveur, un message JSON par ligne,
     réponse retrouvée par son id. */
  function clientMCP(cheminServeur) {
    const { spawn } = require("child_process");
    const p = spawn(process.execPath, [cheminServeur], { stdio: ["pipe", "pipe", "pipe"] });
    let tampon = "", id = 0;
    const attente = {}, recus = [];
    p.stdout.setEncoding("utf8");
    p.stdout.on("data", d => {
      tampon += d; let i;
      while ((i = tampon.indexOf("\n")) >= 0) {
        const m = JSON.parse(tampon.slice(0, i)); tampon = tampon.slice(i + 1); recus.push(m);
        if (attente[m.id]) { attente[m.id](m); delete attente[m.id]; }
      }
    });
    return {
      demander: (method, params) => new Promise(ok => { const k = ++id; attente[k] = ok; p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: k, method, ...(params ? { params } : {}) }) + "\n"); }),
      notifier: method => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n"),
      fermer: () => new Promise(ok => { p.on("exit", code => ok({ code, recus })); p.stdin.end(); })
    };
  }
  const META_MCP = { [CLE_VERSION]: MCP_NOUVELLE, "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" } };

  /* Chemin de la copie maîtresse, pour que les tests d'une calculette vérifient leur copie
     (null hors du poste de Marius : clone du dépôt, autre machine). */
  function copieMaitresse() {
    try {
      const path = require("path"), fs = require("fs");
      const bases = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial, path.join(require("os").homedir(), "OneDrive")].filter(Boolean);
      for (const b of bases) { const f = path.join(b, "_code", "_modele", "_outils", "pilotage-ia", "pilotage_ia.js"); if (fs.existsSync(f)) return f; }
    } catch (e) { /* hors de Node */ }
    return null;
  }
  /* La copie d'une calculette est-elle celle de la copie maîtresse ? true, false, ou null quand la
     maîtresse n'est pas sur le poste. Fins de ligne ignorées (git les convertit sous Windows). */
  function copieAJour(cheminCopie) {
    const m = copieMaitresse();
    if (!m) return null;
    const fs = require("fs"), lf = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
    return lf(m) === lf(cheminCopie);
  }

  const API = { CONVENTION, VERSION, copie, publie, actionsPage, brancherPage, serveurMCP, pontLocal, appliquer, clientMCP, META_MCP, MCP_NOUVELLE, MCP_ANCIENNES, copieMaitresse, copieAJour };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.PILOTAGE_IA = API;
})(typeof window !== "undefined" ? window : this);
