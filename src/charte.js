/* Mécaniques communes des outils B27 : icônes data-ico, thème clair par défaut avec bascule mémorisée,
   onglets, bulles d'aide (i), modales "À propos" et "Synthèse", pastilles du résumé, message bref. Global CHARTE.
   Copie maîtresse dans _modele/_outils/charte/ ; chaque outil en porte une copie identique, src/charte.js
   (python copier.py <dossier>). Ne pas modifier une copie : modifier la maîtresse, puis recopier.
   Les icônes propres à un outil s'ajoutent depuis son propre fichier, avant CHARTE.poserIcones() :
   CHARTE.ajouterIcones({ nom: '<path d="..."/>' }) (tracés Lucide, grille de 24). La clé du thème est commune
   à tous les outils B27 d'un même site (nom historique calculette_ef_theme) : le choix clair ou sombre les suit tous. */
(function (racine) {
  "use strict";
  // Tracés Lucide (licence ISC) sur une grille de 24
  const TRACES = {
    goutte: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    dossier: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    tableau: '<path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
    imprimante: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    telecharger: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    ouvrir: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
    copier: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    moins: '<path d="M5 12h14"/>',
    reseau: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
    tuyau: '<ellipse cx="6" cy="12" rx="3" ry="6"/><path d="M6 6h12a3 6 0 0 1 0 12H6"/><path d="M4.5 14.5c.9.6 2.1.6 3 0"/>',
    couches: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
    immeuble: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    jauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    curseur: '<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>',
    point: '<circle cx="12" cy="12" r="3"/>',
    lien: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    cadrer: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
    nouveau: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6"/><path d="M12 18v-6"/>',
    ampoule: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    echange: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    corbeille: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    reglages: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
    succes: '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    echec: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    attention: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    aide: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
    cpu_ia: '<path d="M12 20v2"/><path d="M12 2v2"/><path d="M16 9v6"/><path d="M17 20v2"/><path d="M17 2v2"/><path d="M2 12h2"/><path d="M2 17h2"/><path d="M2 7h2"/><path d="M20 12h2"/><path d="M20 17h2"/><path d="M20 7h2"/><path d="M7 20v2"/><path d="M7 2v2"/><path d="M8 13h4"/><path d="M8 15v-4a2 2 0 0 1 4 0v4"/><rect x="4" y="4" width="16" height="16" rx="2"/>',
    engrenage: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
    fermer: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    lune: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    livre: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    base_donnees: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
    historique: '<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>'
  };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function ico(nom, taille) {
    const t = taille || 16;
    return `<svg class="ico" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRACES[nom] || TRACES.info}</svg>`;
  }
  function ajouterIcones(traces) { Object.assign(TRACES, traces || {}); }
  function poserIcones(racineDom) {
    (racineDom || document).querySelectorAll("[data-ico]").forEach(el => {
      if (el.dataset.icoPose) return;
      el.insertAdjacentHTML("afterbegin", ico(el.dataset.ico, +el.dataset.icoTaille || 16));
      el.dataset.icoPose = "1";
    });
  }

  // ----- Thème : clair par défaut, choix mémorisé dans le navigateur
  const CLE_THEME = "calculette_ef_theme";
  function appliquerTheme(t) {
    document.documentElement.dataset.theme = t;
    const b = $("btnTheme");
    if (!b) return;
    // le soleil et la lune sont posés l'un sur l'autre : la feuille de style fait tourner l'un dehors, l'autre dedans
    if (!b.querySelector(".th-lune")) b.innerHTML = '<span class="th-soleil">' + ico("soleil", 16) + '</span><span class="th-lune">' + ico("lune", 16) + "</span>";
    b.title = t === "dark" ? "Passer en thème clair" : "Passer en thème sombre";
  }
  function initTheme() {
    let t = null;
    try { t = localStorage.getItem(CLE_THEME); } catch (e) { /* rien */ }
    appliquerTheme(t || "light");
    const b = $("btnTheme");
    if (b) b.addEventListener("click", () => {
      const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      const basculer = () => {
        try { localStorage.setItem(CLE_THEME, n); } catch (e) { /* rien */ }
        appliquerTheme(n);
      };
      // Comme dans la Bible technique : le nouveau thème s'ouvre en cercle depuis le bouton, là où le navigateur
      // sait le faire et si le poste ne demande pas moins d'animations ; sinon il se pose d'un coup.
      const calme = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || calme) { basculer(); return; }
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const rayon = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      document.startViewTransition(basculer).ready.then(() => {
        document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rayon}px at ${x}px ${y}px)`] },
          { duration: 520, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::view-transition-new(root)" });
      }).catch(() => { /* transition refusée : le thème est posé quand même */ });
    });
  }

  // ----- Onglets (flèches, Début et Fin au clavier ; onglet gardé dans l'adresse et le navigateur)
  let auChangement = null;
  function onglets() { return [...document.querySelectorAll(".onglets [role=tab]")].filter(b => !b.hidden).map(b => b.dataset.onglet); }
  function montrerOnglet(id, depuisClavier) {
    const vis = onglets();
    if (!vis.includes(id)) id = vis[0];
    document.querySelectorAll(".onglet").forEach(o => { o.hidden = o.dataset.onglet !== id; });
    document.querySelectorAll(".onglets [role=tab]").forEach(b => {
      const actif = b.dataset.onglet === id;
      b.setAttribute("aria-selected", actif); b.tabIndex = actif ? 0 : -1;
      if (actif && depuisClavier) b.focus();
    });
    try { localStorage.setItem(cleOnglet, id); } catch (e) { /* rien */ }
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
    fermerAide();
    if (auChangement) auChangement(id);
  }
  let cleOnglet = "calculette_ef_onglet";
  function initOnglets(cle, changement) {
    cleOnglet = cle; auChangement = changement || null;
    const barre = document.querySelector(".onglets");
    barre.addEventListener("click", ev => { const b = ev.target.closest("[data-onglet], [data-aller]"); if (b) montrerOnglet(b.dataset.onglet || b.dataset.aller); });
    barre.addEventListener("keydown", ev => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key) || !ev.target.closest("[role=tab]")) return;
      const vis = onglets(), k = vis.indexOf(ev.target.dataset.onglet), n = vis.length;
      const j = ev.key === "Home" ? 0 : ev.key === "End" ? n - 1 : (k + (ev.key === "ArrowRight" ? 1 : n - 1)) % n;
      ev.preventDefault(); montrerOnglet(vis[j], true);
    });
    window.addEventListener("hashchange", () => montrerOnglet(location.hash.slice(1)));
    let memo = null;
    try { memo = localStorage.getItem(cleOnglet); } catch (e) { /* rien */ }
    const h = location.hash.slice(1);
    montrerOnglet(onglets().includes(h) ? h : memo || onglets()[0]);
  }

  // ----- Bulles d'aide (bouton (i)), même mécanique que les autres outils B27
  let AIDES = {}, aideCourante = null;
  function fermerAide() {
    const pop = $("popAide");
    if (!pop) return;
    if (pop.hidePopover && pop.hasAttribute("popover")) { try { pop.hidePopover(); } catch (e) { /* rien */ } }
    pop.classList.remove("ouvert");
    if (aideCourante) aideCourante.setAttribute("aria-expanded", "false");
    aideCourante = null;
  }
  function placerAide(pop, btn) {
    const r = btn.getBoundingClientRect(), p = pop.getBoundingClientRect();
    const marge = 10, ecart = 7;
    const gauche = Math.max(marge, Math.min(r.left - 12, window.innerWidth - p.width - marge));
    const dessous = window.innerHeight - r.bottom - ecart - marge, dessus = r.top - ecart - marge;
    let haut;
    if (p.height <= dessous) haut = r.bottom + ecart;
    else if (p.height <= dessus) haut = r.top - ecart - p.height;
    else { const place = Math.max(dessous, dessus); pop.style.maxHeight = place + "px"; haut = dessous >= dessus ? r.bottom + ecart : r.top - ecart - place; }
    pop.style.left = Math.round(gauche) + "px"; pop.style.top = Math.round(haut) + "px";
  }
  function basculerAide(btn, titre, html) {
    const pop = $("popAide");
    if (aideCourante === btn) { fermerAide(); return; }
    fermerAide();
    pop.innerHTML = `<span class="aide-titre">${ico("info", 14)}${titre}</span>${html}`;
    pop.style.maxHeight = "";
    aideCourante = btn; btn.setAttribute("aria-expanded", "true");
    if (pop.showPopover && pop.hasAttribute("popover")) pop.showPopover(); else pop.classList.add("ouvert");
    placerAide(pop, btn);
  }
  function brancherAide(btn, cle) {
    let ouverteAuClic = false;
    btn.addEventListener("pointerdown", () => { ouverteAuClic = aideCourante === btn; });
    btn.addEventListener("click", ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (ouverteAuClic) { ouverteAuClic = false; fermerAide(); return; }
      const a = AIDES[cle];
      basculerAide(btn, a.titre, typeof a.texte === "function" ? a.texte() : a.texte);
    });
  }
  function poserAides(racineDom) {
    (racineDom || document).querySelectorAll("[data-aide]").forEach(el => {
      const cle = el.dataset.aide;
      if (el.dataset.aidePosee || !AIDES[cle]) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn-aide noprint";
      b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-label", "Aide : " + AIDES[cle].titre);
      b.title = "Aide : " + AIDES[cle].titre; b.innerHTML = ico("info", 11);
      el.appendChild(b); brancherAide(b, cle); el.dataset.aidePosee = "1";
    });
  }
  function initAide(aides) {
    AIDES = aides || {};
    const pop = $("popAide");
    if (!("popover" in HTMLElement.prototype)) {
      pop.removeAttribute("popover"); pop.classList.add("sans-popover");
      document.addEventListener("click", ev => { if (aideCourante && !pop.contains(ev.target)) fermerAide(); });
      document.addEventListener("keydown", ev => { if (ev.key === "Escape") fermerAide(); });
    } else pop.addEventListener("toggle", ev => { if (ev.newState === "closed") fermerAide(); });
    window.addEventListener("scroll", ev => { if (!pop.contains(ev.target)) fermerAide(); }, true);
    window.addEventListener("resize", fermerAide);
    poserAides();
  }

  // ----- Modales
  const dateFr = iso => iso.split("-").reverse().join("/");
  function initModales(o) {
    const fermer = id => () => $(id).close();
    $("btnAproposFermer").addEventListener("click", fermer("dlgApropos"));
    $("btnSyntheseFermer").addEventListener("click", fermer("dlgSynthese"));
    $("btnApropos").addEventListener("click", () => ouvrirApropos(o.apropos));
    $("btnSynthese").addEventListener("click", () => { $("txtSynthese").value = o.synthese(); $("dlgSynthese").showModal(); });
    $("btnCopier").addEventListener("click", async () => {
      const t = $("txtSynthese");
      try { await navigator.clipboard.writeText(t.value); message("Synthèse copiée."); }
      catch (e) { t.select(); document.execCommand("copy"); message("Synthèse copiée."); }
    });
  }
  function ouvrirApropos(a) {
    const act = a.versions[0];
    const groupe = (icone, titre, html) => `<section class="stats-groupe"><h3>${ico(icone, 14)}${titre}</h3>${html}</section>`;
    const liste = (rows, cls) => `<dl class="stats-liste ${cls || ""}">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
    $("aproposCorps").innerHTML = [
      groupe("info", "L'outil", liste([["Version", `${act.v} du ${dateFr(act.date)}`], ...(a.outil || [])])),
      groupe("livre", "Méthode", `<div class="methodo">${a.methode}</div>`),
      groupe("base_donnees", "Sources", liste(a.sources, "gauche")),
      groupe("historique", "Journal des versions", `<ul class="changelog">${a.versions.map((c, i) =>
        `<li class="${i === 0 ? "actuelle" : ""}"><span class="cl-ver">${c.v}</span><span class="cl-titre">${c.titre} <span class="cl-date">${dateFr(c.date)}</span></span><span class="cl-txt">${c.texte}</span></li>`).join("")}</ul>`)
    ].join("");
    $("dlgApropos").showModal();
  }

  // ----- Message bref (toast)
  let minuterie = null;
  function message(t) {
    let m = document.querySelector(".toast");
    if (!m) { m = document.createElement("div"); m.className = "toast"; m.setAttribute("role", "status"); document.body.appendChild(m); }
    m.textContent = t; m.hidden = false;
    clearTimeout(minuterie); minuterie = setTimeout(() => { m.hidden = true; }, 3200);
  }

  // ----- Pastilles du résumé, sous les onglets
  function resume(pastilles) {
    const el = $("resume");
    if (!el) return;
    el.innerHTML = pastilles.map(p => `<button type="button" class="resume-pastille ${p.etat}" data-aller="${p.onglet || "resultats"}" title="${esc(p.titre || "")}">${ico(p.ico || "info", 13)}${esc(p.texte)}</button>`).join("");
  }

  // Hauteur de l'en-tête collant, pour les panneaux qui restent à l'écran
  function mesurerEntete() { const h = document.querySelector("header"); if (h) document.documentElement.style.setProperty("--haut-entete", (getComputedStyle(h).position === "sticky" ? h.offsetHeight : 0) + "px"); }
  window.addEventListener("resize", mesurerEntete);
  document.addEventListener("DOMContentLoaded", mesurerEntete);
  mesurerEntete();

  racine.CHARTE = { ico, ajouterIcones, poserIcones, initTheme, initOnglets, montrerOnglet, initAide, poserAides, fermerAide, initModales, message, resume, esc };
})(this);
