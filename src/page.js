/* Calculette Débits de ventilation : la page. Une fiche par logement ou local, calcul à chaque saisie
   (moteur src/debits.js), totaux par réseau, synthèse, note de calcul B27, enregistrement, pilotage par une IA. */
(function () {
  "use strict";
  const { ico, esc, message } = CHARTE;
  const D = DEBITS, IA = B27_IA;
  const $ = id => document.getElementById(id);
  const CLE = "calculette_debits_projet";
  const VERSION = { v: "1", date: "2026-12-15" };
  const nf = (x, d = 1) => x == null || !isFinite(x) ? "" : Number(x).toLocaleString("fr-FR", { maximumFractionDigits: d });
  const q = x => nf(x) + " m³/h";

  let P = null, R = null;

  /* ------------------------------------------------------------------ projet */
  function normaliser(p) {
    const c = IA.completer(p || IA.projetVide());
    const v = c.projet || IA.projetVide();
    if (v.projet && !v.affaire.projet) v.affaire.projet = v.projet;
    v.projet = v.affaire.projet || "";
    NOTE_B27.affaireParDefaut(v.affaire);
    return v;
  }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(P)); } catch (e) { /* stockage indisponible */ } }
  function lireSauvegarde() { try { return JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { return null; } }

  /* ------------------------------------------------------------------ champs d'une fiche */
  const options = (table, v, sansChoix) => (sansChoix ? "" : `<option value="">Choisir</option>`) + Object.entries(table).map(([k, x]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(x.nom)}</option>`).join("");
  const NB = (k, nom, extra) => ({ k, nom, type: "number", ...(extra || {}) });
  const CHECK = (k, nom) => ({ k, nom, type: "check", large: true });
  const CHOIX = (k, nom, table, defaut) => ({ k, nom, type: "select", table, defaut, sansChoix: true });
  const AERATIONS = Object.fromEntries(Object.entries(D.AERATIONS).map(([k, nom]) => [k, { nom }]));
  // aération par les seules fenêtres : la case, puis ce que le texte demande pour la juger
  function fenetres(l, extra) {
    return [CHECK("fenetres", "Aération par les seules fenêtres"), ...(l.fenetres ? [NB("volume", "Volume du local en m³", { step: 1 }), ...extra] : [])];
  }
  function champs(l) {
    if (l.type === "logement") return [
      NB("pieces", "Pièces principales", { min: 1 }), NB("cuisine", "Cuisines", { ph: 1 }), NB("sdb", "Salles de bains ou de douches", { ph: 1 }),
      NB("sde", "Autres salles d'eau", { ph: 0 }), NB("wc", "WC avec leur sortie d'air", { ph: 1 }), NB("wcSalleEau", "WC dans une salle d'eau", { ph: 0 }),
      ...(Number(l.pieces) === 1 ? [CHECK("sortieCommune", "Sortie commune salle de bains et WC")] : []),
      CHOIX("aeration", "Aération", AERATIONS, "sf"),
      CHOIX("habitat", "Habitat", { collectif: { nom: "Immeuble collectif" }, maison: { nom: "Maison individuelle" } }, "collectif"),
      ...(l.aeration === "df" ? [NB("parChambre", "Soufflage par chambre en m³/h", { ph: 30 })] : []),
      ...(l.aeration !== "hygro" ? [CHECK("temporisee", "Cuisine temporisée 20 à 30 min, colonne sans gaz (foisonnement)")] : []),
      ...(l.temporisee && l.aeration !== "hygro" ? [NB("colonne", "Bouches de cuisine sur la colonne", { min: 1 })] : []),
      ...(l.habitat === "maison" ? [CHECK("fenetres", "Salles d'eau et WC par fenêtre (zones H2 et H3)")] : [])];
    if (l.type === "travail") return [{ k: "categorie", nom: "Catégorie du local", type: "select", table: D.TRAVAIL, large: true }, NB("occupants", "Occupants"), ...fenetres(l, [])];
    if (l.type === "public") {
      const c = D.PUBLIC[l.local_rsd] || {};
      return [{ k: "local_rsd", nom: "Type de local", type: "select", table: D.PUBLIC, large: true },
        ...(c.parM2 ? [NB("surface", "Surface en m²", { step: 0.1 })] : c.parLocal || !l.local_rsd ? [] : [NB("occupants", "Occupants"),
          CHOIX("fumer", "Tabac", { interdit: { nom: "Interdiction de fumer" }, autorise: { nom: "Sans interdiction de fumer" } }, "interdit")]),
        ...(l.local_rsd ? fenetres(l, [...(c.parM2 ? [] : [NB("surface", "Surface en m²", { step: 0.1 })]), NB("ouvrants", "Ouvrants en m²", { step: 0.1 })]) : [])];
    }
    if (l.type === "specifique") {
      const p = D.SPECIFIQUE[l.piece_rsd] || {};
      return [{ k: "piece_rsd", nom: "Pièce", type: "select", table: D.SPECIFIQUE, large: true },
        ...(p.parN ? [NB("equipements", "Équipements du local (N)")] : []), ...(p.parM2 ? [NB("surface", "Surface en m²", { step: 0.1 })] : []),
        ...(p.parRepas || p.tranches ? [NB("repas", "Repas servis simultanément"), CHOIX("captage", "Captage à l'émission", { oui: { nom: "Possible" }, non: { nom: "Impossible (débits doublés)" } }, "oui")] : []),
        ...(l.piece_rsd && !p.parRepas && !p.tranches ? fenetres(l, [NB("occupants", "Occupants potentiels", { ph: 1 }), ...(p.parM2 ? [] : [NB("surface", "Surface en m²", { step: 0.1 })]), NB("ouvrants", "Ouvrants en m²", { step: 0.1 })]) : [])];
    }
    return [NB("soufflage", "Soufflage en m³/h"), NB("extraction", "Extraction en m³/h"), { k: "source", nom: "Origine (programme, étude, fabricant)", type: "text", large: true }];
  }
  /* Ce qu'un logement ajoute à sa base : entrées d'air ou soufflage, foisonnement. */
  const liste = a => a.length > 1 ? a.slice(0, -1).join(", ") + " et " + a[a.length - 1] : String(a[0]);
  function complements(r) {
    const L = [], e = r.entrees, s = r.soufflage, f = r.foisonnement;
    if (e) L.push(`Entrées d'air : séjour ${nf(e.parPiece[0])}${e.parPiece.length > 1 ? ", " + (e.parPiece.length > 2 ? "autres pièces " : "autre pièce ") + liste(e.parPiece.slice(1).map(x => nf(x))) : ""} m³/h, soit ${q(e.somme)} de modules pour ${q(e.exige)} exigés (${nf(e.QM)} extraits, ${nf(e.Qf)} de fuites).`);
    if (s) L.push(`Soufflage : ${s.chambres ? `séjour ${nf(s.sejour)}, ${s.chambres} x ${nf(s.chambre)} m³/h dans les autres pièces` : q(s.sejour) + " dans la pièce principale"} ; au débit minimal, ${q(s.mini)} au total.`);
    if (f) L.push(`Foisonnement : ${q(f.ex)} par logement pour le dimensionnement de la colonne (cuisine ${nf(f.qdf_cuisine)}, k = ${nf(f.k, 2)} pour ${f.N} bouches).`);
    return L;
  }
  function champ(l, i, c) {
    const id = `f${i}_${c.k}`, v = l[c.k], cl = "fld" + (c.large ? " large" : "");
    if (c.type === "check") return `<label class="case ${cl}"><input type="checkbox" id="${id}" data-k="${c.k}"${v ? " checked" : ""}> ${esc(c.nom)}</label>`;
    if (c.type === "select") {
      const val = v === false ? "non" : v === true ? "oui" : v === undefined ? c.defaut : v;
      return `<div class="${cl}"><label for="${id}">${esc(c.nom)}</label><select id="${id}" data-k="${c.k}">${options(c.table, val, c.sansChoix)}</select></div>`;
    }
    return `<div class="${cl}"><label for="${id}">${esc(c.nom)}</label><input id="${id}" data-k="${c.k}" type="${c.type}"${c.type === "number" ? ` min="${c.min || 0}" step="${c.step || 1}"` : ""}${c.ph != null ? ` placeholder="${c.ph}"` : ""} value="${v == null ? "" : esc(v)}"></div>`;
  }
  function fiche(l, i) {
    return `<article class="panel fiche" data-i="${i}">
      <div class="tete">
        <span class="badge neutre">${esc(D.TYPES[l.type] || l.type)}</span>
        <input type="text" class="nom" data-k="nom" value="${esc(l.nom || "")}" placeholder="Nom du ${l.type === "logement" ? "type de logement" : "local"}" aria-label="Nom">
        <label class="quantite">Quantité <input type="number" data-k="quantite" min="0" step="1" value="${l.quantite == null ? 1 : l.quantite}"></label>
        <button type="button" class="bouton-icone petit" data-act="dupliquer" title="Dupliquer" aria-label="Dupliquer">${ico("copier", 14)}</button>
        <button type="button" class="bouton-icone petit" data-act="supprimer" title="Supprimer" aria-label="Supprimer">${ico("corbeille", 14)}</button>
      </div>
      <div class="corps">
        <div class="saisie">
          <div class="champs">
            <div class="fld"><label for="f${i}_systeme">Réseau (centrale, caisson)</label><input id="f${i}_systeme" data-k="systeme" list="listeSystemes" value="${esc(l.systeme || "")}" placeholder="CTA 1, VMC toiture"></div>
            <div class="fld"><label for="f${i}_niveau">Niveau</label><input id="f${i}_niveau" data-k="niveau" value="${esc(l.niveau || "")}" placeholder="RDC, R+1"></div>
            ${champs(l).map(c => champ(l, i, c)).join("")}
          </div>
        </div>
        <div class="resultat">
          <div class="debits">
            <div class="fld"><label for="f${i}_an">Air neuf retenu</label><div class="ligne"><input id="f${i}_an" type="number" min="0" step="5" data-k="retenuAN"><span class="unite">m³/h</span></div></div>
            <div class="fld"><label for="f${i}_ex">Extraction retenue</label><div class="ligne"><input id="f${i}_ex" type="number" min="0" step="5" data-k="retenuEX"><span class="unite">m³/h</span></div></div>
          </div>
          <p class="base"></p>
          <ul class="alertes"></ul>
        </div>
      </div>
    </article>`;
  }
  function construire() {
    $("lignes").innerHTML = P.lignes.length ? P.lignes.map(fiche).join("")
      : `<div class="vide">Ajoutez un logement ou un local avec les boutons ci-dessus, ou chargez l'exemple.</div>`;
    CHARTE.poserIcones($("lignes"));
    P.lignes.forEach((l, i) => remplirRetenus(i));
  }
  function refaire(i) {
    const a = $("lignes").querySelector(`[data-i="${i}"]`), actif = document.activeElement && document.activeElement.id;
    const t = document.createElement("template"); t.innerHTML = fiche(P.lignes[i], i).trim();
    a.replaceWith(t.content.firstChild);
    remplirRetenus(i);
    if (actif && $(actif)) $(actif).focus();
  }
  function remplirRetenus(i) {
    const l = P.lignes[i];
    for (const [id, k] of [["an", "retenuAN"], ["ex", "retenuEX"]]) { const e = $(`f${i}_${id}`); if (e) e.value = l[k] == null ? "" : l[k]; }
  }

  /* ------------------------------------------------------------------ calcul et affichage */
  function maj() {
    R = D.calculer(P);
    sauver();
    afficher();
  }
  function texteAlertes(liste) { return liste.map(a => `<li class="${a.niveau}">${esc(a.texte)}</li>`).join(""); }
  /* Foisonnement par réseau : les champs ne sont redessinés que si la liste des réseaux change, pour garder la saisie. */
  function afficherFoisonnement() {
    const zone = $("tabFoisonnement"), noms = R.calcule ? R.systemes.map(s => s.nom) : [], cle = JSON.stringify(noms);
    if (zone.dataset.cle !== cle) {
      zone.dataset.cle = cle;
      zone.innerHTML = !noms.length ? `<p class="hint">Les réseaux apparaissent dès qu'un local est saisi.</p>`
        : `<table class="res foisonnement"><thead><tr><th class="g">Réseau</th><th>Simultanéité hors logements</th><th class="g">Justification</th><th>Air neuf de dimensionnement (m³/h)</th><th>Extraction de dimensionnement (m³/h)</th></tr></thead><tbody>`
          + noms.map((n, i) => `<tr data-reseau="${esc(n)}"><td class="g">${esc(n)}</td><td><input type="number" min="0.1" max="1" step="0.05" data-r="simultaneite" placeholder="1" aria-label="Coefficient de simultanéité, ${esc(n)}"></td><td class="g"><input type="text" data-r="justification" aria-label="Justification, ${esc(n)}" placeholder="Occupations non simultanées, débits modulés"></td><td class="an"></td><td class="ex"></td></tr>`).join("") + "</tbody></table>";
      zone.querySelectorAll("tr[data-reseau]").forEach(tr => {
        const r = (P.reseaux || {})[tr.dataset.reseau] || {};
        tr.querySelector('[data-r="simultaneite"]').value = r.simultaneite == null ? "" : r.simultaneite;
        tr.querySelector('[data-r="justification"]').value = r.justification || "";
      });
    }
    zone.querySelectorAll("tr[data-reseau]").forEach(tr => {
      const s = R.systemes.find(x => x.nom === tr.dataset.reseau);
      tr.querySelector(".an").textContent = nf(s.air_neuf_foisonne);
      tr.querySelector(".ex").textContent = nf(s.extraction_foisonnee);
    });
  }
  function afficher() {
    R.lignes.forEach((r, i) => {
      const f = $("lignes").querySelector(`[data-i="${i}"]`);
      if (!f) return;
      f.classList.toggle("ko", r.alertes.some(a => a.niveau === "haute"));
      $(`f${i}_an`).placeholder = r.ok && r.reglementaire.an ? nf(r.reglementaire.an) : "";
      $(`f${i}_ex`).placeholder = r.ok && r.reglementaire.ex ? nf(r.reglementaire.ex) : "";
      let h = "";
      if (r.ok) {
        h = `<b>${[r.total.an ? "air neuf " + q(r.total.an) : "", r.total.ex ? "extraction " + q(r.total.ex) : ""].filter(Boolean).join(", ") || "aucun débit"}</b>${r.quantite > 1 ? ` pour ${r.quantite}` : ""}<br>${esc(r.base)}<br><span class="art">${esc(r.article)}</span>`;
        for (const t of complements(r)) h += `<br>${esc(t)}`;
        if (r.total_min != null) h += `<br>Total minimal avec réglage individuel : ${q(r.total_min)} par logement, dont cuisine en débit réduit ${q(r.cuisine_reduit)} (art. 4).`;
      }
      f.querySelector(".base").innerHTML = h;
      f.querySelector(".resultat .alertes").innerHTML = texteAlertes(r.alertes);
    });
    $("listeSystemes").innerHTML = [...new Set(P.lignes.map(l => l.systeme).filter(Boolean))].map(s => `<option value="${esc(s)}">`).join("");

    const hautes = R.alertes.filter(a => a.niveau === "haute");
    if (!R.calcule) {
      $("verdict").innerHTML = `<div class="verdict attente">${ico("info", 22)}<div><div class="v-titre">Saisir un local</div><div class="v-sous">Les totaux apparaissent dès qu'un logement ou un local est complet.</div></div></div>`;
      $("chiffres").innerHTML = ""; $("tabSystemes").innerHTML = ""; $("alertes").innerHTML = texteAlertes(R.alertes); $("hypotheses").innerHTML = "";
    } else {
      const B = R.batiment, etat = hautes.length ? "ko" : "ok";
      $("verdict").innerHTML = `<div class="verdict ${etat}">${ico(hautes.length ? "attention" : "succes", 26)}<div><div class="v-titre">Air neuf ${q(B.air_neuf)}, extraction ${q(B.extraction)}</div>`
        + `<div class="v-sous">${hautes.length ? hautes.length + " point(s) à corriger avant d'arrêter les débits." : "Débits complets, au moins égaux aux valeurs des textes."}</div></div></div>`;
      const ch = [[nf(B.air_neuf), "m³/h", "Air neuf à introduire mécaniquement"], [nf(B.extraction), "m³/h", "Air à extraire"], [String(R.systemes.length), "", "Réseaux"]];
      if (B.extraction_foisonnee < B.extraction || B.air_neuf_foisonne < B.air_neuf) ch.splice(2, 0, [`${nf(B.air_neuf_foisonne)} / ${nf(B.extraction_foisonnee)}`, "m³/h", "Air neuf et extraction de dimensionnement, après foisonnement"]);
      if (B.logements) ch.push([String(B.logements), "", "Logements"], [nf(B.total_min_logements), "m³/h", "Somme des totaux minimaux des logements (art. 4)"]);
      $("chiffres").innerHTML = ch.map(([v, u, l]) => `<div class="chiffre"><div class="val">${esc(v)}${u ? `<small>${esc(u)}</small>` : ""}</div><div class="lib">${esc(l)}</div></div>`).join("");
      $("tabSystemes").innerHTML = `<table class="res"><thead><tr><th class="g">Réseau</th><th>Air neuf (m³/h)</th><th>Extraction (m³/h)</th><th>Air neuf moins extraction (hors logements)</th><th>Logements, total minimal art. 4</th></tr></thead><tbody>`
        + R.systemes.map(s => `<tr><td class="g">${esc(s.nom)}</td><td>${nf(s.air_neuf)}</td><td>${nf(s.extraction)}</td><td>${nf(s.solde)}</td><td>${s.logements ? `${s.logements} : ${nf(s.total_min_logements)}` : ""}</td></tr>`).join("")
        + `<tr class="tot"><td class="g">Bâtiment</td><td>${nf(B.air_neuf)}</td><td>${nf(B.extraction)}</td><td>${nf(B.solde)}</td><td>${B.logements ? `${B.logements} : ${nf(B.total_min_logements)}` : ""}</td></tr></tbody></table>`;
      $("alertes").innerHTML = texteAlertes(R.alertes);
      $("hypotheses").innerHTML = R.hypotheses.map(h => `<li>${esc(h)}</li>`).join("");
    }
    afficherFoisonnement();
    majResume();
  }
  function majResume() {
    if (!R || !R.calcule) { CHARTE.resume([{ etat: "attente", texte: "Local à saisir", ico: "info", onglet: "locaux" }]); return; }
    const n = R.alertes.filter(a => a.niveau === "haute").length;
    CHARTE.resume([
      { etat: "attente", texte: `Air neuf ${q(R.batiment.air_neuf)}`, ico: "vent", onglet: "recap" },
      { etat: "attente", texte: `Extraction ${q(R.batiment.extraction)}`, ico: "vent", onglet: "recap" },
      { etat: n ? "ko" : "ok", texte: n ? `${n} à corriger` : "Aucune alerte", ico: n ? "attention" : "succes", onglet: "recap" }]);
  }

  /* ------------------------------------------------------------------ synthèse */
  function synthese() {
    if (!R || !R.calcule) return "Calcul incomplet : ajouter au moins un logement ou un local.";
    const L = [`Débits de ventilation${P.affaire.projet ? " - " + P.affaire.projet : ""}`, ...R.sources.map(s => s[0].toUpperCase() + s.slice(1)), ""];
    for (const s of R.systemes) {
      L.push(`${s.nom} : air neuf ${q(s.air_neuf)}, extraction ${q(s.extraction)}${s.logements ? ` (${s.logements} logements, somme des totaux minimaux ${q(s.total_min_logements)})` : ""}`);
      for (const l of R.lignes.filter(x => x.systeme === s.nom && x.ok)) L.push(`  - ${l.niveau ? l.niveau + ", " : ""}${l.nom}${l.quantite > 1 ? " x " + l.quantite : ""} : ${[l.total.an ? "air neuf " + q(l.total.an) : "", l.total.ex ? "extraction " + q(l.total.ex) : ""].filter(Boolean).join(", ")}`);
    }
    L.push("", `Bâtiment : air neuf ${q(R.batiment.air_neuf)}, extraction ${q(R.batiment.extraction)}`);
    for (const s of R.systemes.filter(x => x.extraction_foisonnee < x.extraction || x.air_neuf_foisonne < x.air_neuf))
      L.push(`${s.nom}, après foisonnement : air neuf ${q(s.air_neuf_foisonne)}, extraction ${q(s.extraction_foisonnee)}${s.simultaneite < 1 ? ` (simultanéité ${nf(s.simultaneite, 2)}${s.justification ? " : " + s.justification : ""})` : ""}`);
    for (const l of R.lignes.filter(x => x.ok && x.type === "logement")) {
      const c = complements(l);
      if (c.length) L.push("", l.nom + " :", ...c.map(t => "  - " + t));
    }
    const pts = R.alertes.filter(a => a.niveau !== "info");
    if (pts.length) L.push("", "Points à corriger :", ...pts.map(a => "  - " + a.texte));
    return L.join("\n");
  }

  /* ------------------------------------------------------------------ note de calcul */
  const TEXTES = {
    logement: "**Arrêté du 24 mars 1982** modifié relatif à l'aération des logements : débits extraits par pièce de service (art. 3) et débits totaux minimaux (art. 4).",
    travail: "**Code du travail, art. R. 4222-6** : débit minimal d'air neuf par occupant des locaux à pollution non spécifique ventilés mécaniquement.",
    public: "**Règlement sanitaire départemental type** (circulaire du 9 août 1978 modifiée), art. 64.1 : débit minimal d'air neuf des locaux à pollution non spécifique.",
    specifique: "**Règlement sanitaire départemental type**, art. 64.2 : débit minimal des toilettes, des salles de linge et des cuisines collectives."
  };
  function construireNote() {
    const a = NOTE_B27.affaireParDefaut(P.affaire);
    const n = new NoteB27(a, "Débits de ventilation", "débits de ventilation");
    const B = R.batiment, ok = R.lignes.filter(l => l.ok);

    n.titre1("Objet et textes de référence");
    n.para(`La présente note établit les débits de ventilation réglementaires${a.projet ? " de l'opération " + a.projet : ""} : air neuf à introduire et air à extraire, par logement et par local, puis par réseau.`);
    const textes = Object.keys(TEXTES).filter(t => ok.some(l => l.type === t)).map(t => TEXTES[t]);
    if (ok.some(l => l.entrees)) textes.push("**NF DTU 68.3 P1-1-2** (juin 2013), § 5.1.2 : entrées d'air de la ventilation simple flux autoréglable.");
    if (ok.some(l => l.soufflage)) textes.push("**NF DTU 68.3 P1-1-4** (avril 2017), § 5.1 et annexe C : soufflage de la ventilation double flux autoréglable.");
    if (ok.some(l => l.foisonnement)) textes.push("**NF DTU 68.3 P1-1-1** (juin 2013), § 5.1.8 : foisonnement des débits.");
    if (ok.some(l => l.fenetres && l.type === "travail")) textes.push("**Code du travail, art. R. 4222-4 et R. 4222-5** : aération par les seuls ouvrants.");
    if (ok.some(l => l.fenetres && (l.type === "public" || l.type === "specifique"))) textes.push("**Règlement sanitaire départemental type**, art. 66 : aération par les ouvrants extérieurs.");
    n.puces(textes);

    n.titre1("Synthèse");
    n.chiffresCles([[nf(B.air_neuf), "m³/h", "Air neuf à introduire mécaniquement"], [nf(B.extraction), "m³/h", "Air à extraire"], [String(R.systemes.length), "", "Réseaux"], [B.logements ? String(B.logements) : String(ok.length), "", B.logements ? "Logements" : "Locaux"]]);
    n.tableau(["Réseau", "Air neuf (m³/h)", "Extraction (m³/h)", "Air neuf moins extraction, hors logements (m³/h)"],
      [...R.systemes.map(s => [s.nom, nf(s.air_neuf), nf(s.extraction), nf(s.solde)]), ["**Bâtiment**", `**${nf(B.air_neuf)}**`, `**${nf(B.extraction)}**`, B.solde == null ? "" : `**${nf(B.solde)}**`]],
      { droite: [1, 2, 3], total: true, largeurs: [40, 18, 18, 24] });

    const logements = ok.filter(l => l.type === "logement");
    if (logements.length) {
      n.titre1("Logements");
      n.tableau(["Réseau", "Logement", "Nombre", "Débits extraits par pièce de service (m³/h)", "Par logement (m³/h)", "Total (m³/h)"],
        logements.map(l => [l.systeme, (l.niveau ? l.niveau + ", " : "") + l.nom, String(l.quantite), l.base, nf(l.retenu.ex), nf(l.total.ex)]),
        { droite: [2, 4, 5], largeurs: [13, 17, 9, 39, 11, 11], legende: "Arrêté du 24 mars 1982, art. 3 : débits que chaque pièce de service doit pouvoir atteindre, simultanément ou non." });
      const avecEntrees = logements.filter(l => l.entrees);
      if (avecEntrees.length) {
        n.titre2("Entrées d'air");
        n.tableau(["Logement", "Séjour (m³/h)", "Autres pièces principales (m³/h)", "Somme des modules (m³/h)", "Débit maximal extrait (m³/h)", "Fuites de l'enveloppe (m³/h)", "Somme exigée (m³/h)"],
          avecEntrees.map(l => { const e = l.entrees; return [l.nom, nf(e.parPiece[0]), e.parPiece.slice(1).map(x => nf(x)).join(" + "), nf(e.somme), nf(e.QM), nf(e.Qf), nf(e.exige)]; }),
          { droite: [1, 2, 3, 4, 5, 6], largeurs: [22, 11, 17, 13, 13, 12, 12], legende: "Modules sous 20 Pa (NF DTU 68.3 P1-1-2) ; au moins une entrée d'air par pièce principale." });
      }
      const avecSoufflage = logements.filter(l => l.soufflage);
      if (avecSoufflage.length) {
        n.titre2("Soufflage de la double flux");
        n.tableau(["Logement", "Séjour (m³/h)", "Chaque autre pièce principale (m³/h)", "Soufflé par logement (m³/h)", "Extrait par logement (m³/h)", "Au débit minimal (m³/h)"],
          avecSoufflage.map(l => { const s = l.soufflage; return [l.nom, nf(s.sejour), s.chambres ? `${s.chambres} x ${nf(s.chambre)}` : "", nf(s.total), nf(l.retenu.ex), nf(s.mini)]; }),
          { droite: [1, 2, 3, 4, 5], largeurs: [26, 12, 20, 14, 14, 14], legende: "Débit soufflé égal au débit extrait (NF DTU 68.3 P1-1-4)." });
      }
      n.titre2("Débits réduits");
      n.para("Avec des dispositifs individuels de réglage, les débits peuvent être réduits, sans descendre sous les valeurs suivantes (art. 4).");
      n.tableau(["Logement", "Total minimal (m³/h)", "Dont cuisine en débit réduit (m³/h)", "Total minimal avec modulation automatique autorisée (m³/h)"],
        logements.filter(l => l.total_min != null).map(l => [l.nom, nf(l.total_min), nf(l.cuisine_reduit), nf(l.total_min_module)]), { droite: [1, 2, 3], largeurs: [34, 20, 22, 24] });
    }
    const locaux = ok.filter(l => l.type !== "logement");
    if (locaux.length) {
      n.titre1("Locaux");
      for (const s of R.systemes) {
        const L = locaux.filter(l => l.systeme === s.nom);
        if (!L.length) continue;
        n.titre2(s.nom);
        n.tableau(["Local", "Base de calcul (par local)", "Texte", "Nombre", "Air neuf (m³/h)", "Extraction (m³/h)"],
          L.map(l => [(l.niveau ? l.niveau + ", " : "") + l.nom, l.base, l.article.replace("arrêté", "Arrêté"), String(l.quantite), l.total.an ? nf(l.total.an) : "", l.total.ex ? nf(l.total.ex) : ""]),
          { droite: [3, 4, 5], largeurs: [18, 34, 17, 9, 11, 11] });
      }
      const retenus = locaux.filter(l => l.retenu.an !== l.reglementaire.an || l.retenu.ex !== l.reglementaire.ex);
      if (retenus.length) n.puces(retenus.map(l => `${l.nom} : débit retenu de ${nf(l.retenu.an || l.retenu.ex)} m³/h par local, pour ${nf(l.reglementaire.an || l.reglementaire.ex)} m³/h demandés par le texte.`));
    }

    const foisonnes = R.systemes.filter(s => s.extraction_foisonnee < s.extraction || s.air_neuf_foisonne < s.air_neuf);
    if (foisonnes.length) {
      n.titre1("Foisonnement");
      n.tableau(["Réseau", "Air neuf (m³/h)", "Air neuf de dimensionnement (m³/h)", "Extraction (m³/h)", "Extraction de dimensionnement (m³/h)"],
        foisonnes.map(s => [s.nom, nf(s.air_neuf), nf(s.air_neuf_foisonne), nf(s.extraction), nf(s.extraction_foisonnee)]), { droite: [1, 2, 3, 4], largeurs: [28, 18, 18, 18, 18] });
      const points = [];
      for (const l of ok.filter(x => x.foisonnement)) points.push(`${l.nom} : bouche de cuisine temporisée, ${l.foisonnement.N} bouches sur la colonne, k = ${nf(l.foisonnement.k, 2)}, soit ${nf(l.foisonnement.qdf_cuisine)} m³/h par cuisine pour le dimensionnement (NF DTU 68.3 P1-1-1, § 5.1.8).`);
      for (const s of foisonnes.filter(x => x.simultaneite < 1)) points.push(`${s.nom} : coefficient de simultanéité de ${nf(s.simultaneite, 2)} sur l'air neuf hors logements${s.justification ? " (" + s.justification + ")" : ""}.`);
      n.puces(points);
    }

    n.titre1("Hypothèses");
    n.puces(R.hypotheses.map(NOTE_B27.remis));

    n.titre1("Conclusion");
    n.para(`Les réseaux de ventilation sont dimensionnés pour **${nf(B.air_neuf_foisonne)} m³/h d'air neuf** et **${nf(B.extraction_foisonnee)} m³/h d'extraction**${foisonnes.length ? ", foisonnement compris" : ""}, répartis selon les tableaux ci-dessus.`);
    return n;
  }

  /* ------------------------------------------------------------------ fichiers, saisie */
  const nomFichier = ext => ("Débits de ventilation" + (P.affaire.projet ? " - " + P.affaire.projet : "") + ext).replace(/[\\/:*?"<>|]+/g, "_");
  function installer(p) { P = normaliser(p); construire(); $("nomProjet").value = P.affaire.projet || ""; remplirAffaire(); maj(); }
  function projetDuFichier(texte) {
    let d;
    try { d = JSON.parse(texte); } catch (e) { throw new Error("ce n'est pas un fichier JSON lisible."); }
    const nomFormat = IA.FORMAT.replace(/ \d+$/, ""), version = Number(IA.FORMAT.split(" ").pop());
    if (!d || typeof d !== "object" || Array.isArray(d)) throw new Error("ce n'est pas un projet de la calculette.");
    if (d.format != null) {
      const m = String(d.format).match(/^(.+) (\d+)$/);
      if (!m || m[1] !== nomFormat) throw new Error(`ce fichier vient d'un autre outil (format "${d.format}").`);
      if (Number(m[2]) > version) throw new Error("il vient d'une version plus récente de la calculette.");
    } else if (!Array.isArray(d.lignes)) throw new Error("ce n'est pas un projet de la calculette.");
    return d;
  }
  function remplirAffaire() {
    NOTE_B27.formulaireAffaire($("formAffaire"), P.affaire, k => { if (k === "projet") { P.projet = P.affaire.projet; $("nomProjet").value = P.projet; } sauver(); });
  }
  function brancher() {
    $("tabFoisonnement").addEventListener("input", ev => {
      const el = ev.target, tr = el.closest("tr[data-reseau]"), k = el.dataset.r;
      if (!tr || !k) return;
      P.reseaux = P.reseaux || {};
      const r = P.reseaux[tr.dataset.reseau] = P.reseaux[tr.dataset.reseau] || {};
      const v = el.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value;
      if (v === null || v === "") delete r[k]; else r[k] = v;
      maj();
    });
    $("lignes").addEventListener("input", ev => {
      const el = ev.target, k = el.dataset.k, f = el.closest(".fiche");
      if (!k || !f) return;
      const i = Number(f.dataset.i), l = P.lignes[i];
      const v = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value;
      if (v === null || v === "") delete l[k]; else l[k] = k === "captage" ? v !== "non" : v;
      // ces choix changent les champs demandés : la fiche est redessinée
      if (["local_rsd", "piece_rsd", "aeration", "habitat", "temporisee", "fenetres"].includes(k) || (k === "pieces" && l.type === "logement" && (Number(v) === 1) !== !!$(`f${i}_sortieCommune`))) refaire(i);
      maj();
    });
    $("lignes").addEventListener("click", ev => {
      const b = ev.target.closest("button[data-act]"); if (!b) return;
      const i = Number(b.closest(".fiche").dataset.i);
      if (b.dataset.act === "dupliquer") P.lignes.splice(i + 1, 0, JSON.parse(JSON.stringify(P.lignes[i])));
      else P.lignes.splice(i, 1);
      construire(); maj();
    });
    document.querySelectorAll("[data-ajout]").forEach(b => b.addEventListener("click", () => {
      const t = b.dataset.ajout, der = P.lignes[P.lignes.length - 1] || {};
      // la nouvelle ligne reprend le réseau et le niveau de la précédente
      P.lignes.push({ type: t, nom: "", quantite: 1, ...(der.systeme ? { systeme: der.systeme } : {}), ...(der.niveau ? { niveau: der.niveau } : {}) });
      construire(); maj();
      const n = $("lignes").querySelector(`[data-i="${P.lignes.length - 1}"] .nom`);
      if (n) { n.scrollIntoView({ block: "center" }); n.focus(); }
    }));
    $("nomProjet").addEventListener("input", () => { P.affaire.projet = $("nomProjet").value; P.projet = P.affaire.projet; const f = $("aff_projet"); if (f) f.value = P.projet; sauver(); });
    $("bExemple").addEventListener("click", () => { installer(IA.exemple()); message("Exemple chargé : logements sur VMC et bureaux sur centrale."); });
    $("bNouveau").addEventListener("click", () => { if (!P.lignes.length || confirm("Repartir d'un projet vide ? Le projet en cours sera remplacé (pensez à l'enregistrer).")) installer(IA.projetVide()); });
    $("bEnregistrer").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.assign({ format: IA.FORMAT }, P), null, 1)], { type: "application/json" }));
      a.download = nomFichier(".json"); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      message("Projet enregistré.");
    });
    $("bOuvrir").addEventListener("click", () => $("fichier").click());
    $("fichier").addEventListener("change", async () => {
      const f = $("fichier").files[0]; if (!f) return;
      try { installer(projetDuFichier(await f.text())); message("Projet ouvert."); }
      catch (e) { message(`${f.name} non ouvert : ${e.message} Le projet en cours est gardé.`); }
      $("fichier").value = "";
    });
    const note = () => { if (!R || !R.calcule) { message("Rien à mettre dans la note : saisir d'abord un local."); return; } construireNote().ouvrir(); };
    $("bNote").addEventListener("click", note); $("bNote2").addEventListener("click", note);
  }

  /* ------------------------------------------------------------------ à propos */
  const APROPOS = {
    versions: [{ v: VERSION.v, date: VERSION.date, titre: "Première version", texte: "Débits par logement et par local ; entrées d'air de la simple flux et soufflage de la double flux ; foisonnement des cuisines temporisées et simultanéité par réseau ; aération par les fenêtres ; débit imposé avec son origine, débit retenu contrôlé, totaux par réseau, note de calcul B27, pilotage par une IA." }],
    outil: [["Textes", "arrêté du 24 mars 1982, Code du travail, règlement sanitaire départemental type, NF DTU 68.3"], ["Tests", "tableaux des textes, et concordance avec l'aide au débit de la Calculette Gaines de ventilation"]],
    methode: `<p><b>Logements</b> : débits extraits par pièce de service selon le nombre de pièces principales (arrêté de 1982, art. 3), et totaux minimaux avec réglage individuel (art. 4). WC multiples dès qu'il y en a deux, même si l'un est dans une salle d'eau.</p>
<p><b>Entrées d'air</b> (simple flux autoréglable) : somme des modules sous 20 Pa au moins égale au débit maximal extrait diminué des fuites de l'enveloppe, au moins 22 m³/h par pièce principale. <b>Double flux</b> : débit soufflé égal au débit extrait, au moins 85 % de celui-ci et 18 m³/h par pièce principale ; les chambres à débit fixe, le séjour prenant le reste. <b>Hygroréglable</b> : voir l'avis technique du système, rien n'est calculé à sa place.</p>
<p><b>Locaux de travail</b> : débit d'air neuf par occupant (art. R. 4222-6). <b>Locaux recevant du public</b> : art. 64.1 du règlement sanitaire type. <b>Sanitaires, linge, cuisines</b> : art. 64.2, avec les débits minimaux des cuisines et le doublement sans captage.</p>
<p><b>Fenêtres</b> : locaux de travail selon le volume par occupant (art. R. 4222-5) ; réunion, vente et restauration ouvertes au public, WC et certains locaux à pollution spécifique selon l'art. 66 du règlement type, avec la surface des ouvrants ; salles d'eau et WC d'une maison individuelle en zones H2 et H3 (arrêté de 1982, art. 6).</p>
<p><b>Foisonnement</b> : cuisines des logements à bouche temporisée de 20 à 30 minutes, coefficient selon le nombre de bouches sur la colonne (1 jusqu'à 3, 0,8 à 4, 0,6 à 5, 0,5 à partir de 6) ; ailleurs, aucun texte ne fixe de coefficient : la simultanéité d'un réseau se choisit et se justifie dans le récapitulatif.</p>
<p><b>Débit retenu</b> : à défaut de saisie, le débit du texte ; une valeur plus faible est signalée. <b>Limites</b> : pas de dimensionnement des conduits ni des fuites de réseau, pas de locaux à pollution spécifique hors sanitaires, linge et cuisines.</p>`,
    sources: [["Arrêté du 24 mars 1982 modifié", "art. 1 à 6 (relu le 2026-12-15)"], ["Code du travail", "art. R. 4222-4 à R. 4222-6 (version en vigueur au 2026-11-29)"], ["Règlement sanitaire départemental type", "circulaire du 9 août 1978 modifiée, art. 62 à 66 (relus le 2026-12-15)"], ["NF DTU 68.3", "P1-1-1 (juin 2013), § 5.1.8 ; P1-1-2 (juin 2013), § 5.1.2 ; P1-1-4 (avril 2017), § 5.1 et annexe C"]]
  };

  /* ------------------------------------------------------------------ démarrage */
  function demarrer() {
    CHARTE.poserIcones();
    CHARTE.initTheme();
    brancher();
    installer(lireSauvegarde());
    CHARTE.initOnglets("calculette_debits_onglet");
    CHARTE.initModales({ apropos: APROPOS, synthese });
    IA.brancherPage({ cle: CLE, projet: () => P, resultat: () => R, installer, pret: () => !!(R && R.calcule),
      affaire: c => { Object.assign(P.affaire, c); if (c.projet != null) P.projet = P.affaire.projet; $("nomProjet").value = P.projet || ""; remplirAffaire(); sauver(); }, note: construireNote });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();
})();
