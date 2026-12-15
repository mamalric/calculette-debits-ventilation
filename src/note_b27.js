/* Note de calcul à la charte B27, produite dans le navigateur. Reprise en JavaScript du
   générateur commun des notes de calcul fluides (page de garde, suivi des révisions, sommaire,
   titres noirs à filet vert, tableaux, encadrés, en-têtes et pieds de page @page).
   La note s'ouvre dans un nouvel onglet ; on l'enregistre en PDF par l'impression du navigateur.
   Les numéros de page du sommaire sont calculés par la note elle-même (voir paginer). */
(function (racine) {
  "use strict";
  const C = racine.CHARTE_B27;
  const BET = ["B27-AI", ["2, rue René Char", "21000 DIJON"]];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const txt = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const cssChaine = s => '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\A ") + '"';

  const COMPLEMENT = `
.revpage{page-break-after:always;}
.page.feuille{page-break-after:always;} .page.feuille .revpage,.page.feuille .toc{page-break-after:auto;}
@media screen{.page.feuille{min-height:297mm}}
table{table-layout:fixed;} thead{display:table-header-group;}
th.n{text-align:right;} td.n{text-align:right;white-space:nowrap;}
tr.g td{font-weight:700;}
th.c,td.c{text-align:center;} td.creux{background:#E9ECE6 !important;}
tr.tot td{font-weight:700;background:#E3EFD0 !important;border-top:1.5px solid var(--blue);}
.cles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0;break-inside:avoid;}
.cle{border:1px solid var(--line);border-top:3px solid var(--blue);border-radius:4px;padding:8px 10px;}
.cle .v{font-size:18px;font-weight:700;color:var(--navy);line-height:1.2;} .cle .u{font-size:11px;color:var(--grey);}
.cle .l{font-size:10.5px;color:#555;margin-top:2px;}
.mesure{position:absolute;left:-20000px;top:0;width:180mm;font-size:11px;visibility:hidden}
.mesure h2{margin-top:18px}
figure.syn svg{width:100%;height:auto;border:1px solid var(--line);border-radius:6px;background:#fff;}
@media screen{body{background:#e9ece6}.cover,.page{background:#fff;box-shadow:0 2px 12px rgba(0,0,0,.12);margin:16px auto}
 .aide-impr{max-width:210mm;margin:12px auto 0;font:13px 'Segoe UI',Arial,sans-serif;color:#333;background:#FBF7EC;border-left:4px solid #C55A11;padding:8px 12px}}
@media print{.aide-impr{display:none}}`;

  class NoteB27 {
    /* affaire : { phase, moa, moaAdresse (texte, 2 lignes), projet, lieu, archi, archiAdresse,
       reference, etabli, verifie, date (JJ/MM/AAAA), indice, numero } */
    constructor(affaire, titre, titreCourt) {
      this.a = affaire; this.titre = titre; this.court = titreCourt || titre.toLowerCase();
      this.numero = (affaire.numero || "").trim();
      this.doctype = this.numero ? `NOTE DE CALCUL NDC ${this.numero}` : "NOTE DE CALCUL";
      this.corps = []; this.toc = []; this.n1 = 0; this.n2 = 0; this.cur = "";
    }
    titre1(t, saut) {
      this.n1++; this.n2 = 0; this.cur = String(this.n1);
      const an = "s" + this.cur;
      this.toc.push([1, an, `${this.cur}. ${t}`]);
      this.corps.push(`<h2 id="${an}"${saut ? ' class="pb"' : ""}><span class="num">${this.cur}</span>${txt(t)}</h2>`);
    }
    titre2(t) {
      this.n2++;
      const an = `s${this.cur}_${this.n2}`;
      this.toc.push([2, an, `${this.cur}.${this.n2}. ${t}`]);
      this.corps.push(`<h3 id="${an}">${this.cur}.${this.n2}. ${txt(t)}</h3>`);
    }
    para(t) { this.corps.push(`<p>${txt(t)}</p>`); }
    puces(l) { if (l.length) this.corps.push("<ul>" + l.map(x => `<li>${txt(x)}</li>`).join("") + "</ul>"); }
    note(t) { this.corps.push(`<p class="note">${txt(t)}</p>`); }
    encadre(t, titre, genre = "info") { this.corps.push(`<div class="${genre}"><p>${titre ? `<strong>${txt(titre)} :</strong> ` : ""}${txt(t)}</p></div>`); }
    chiffresCles(items) {
      this.corps.push('<div class="cles">' + items.map(([v, u, l]) => `<div class="cle"><div class="v">${txt(v)} <span class="u">${txt(u)}</span></div><div class="l">${txt(l)}</div></div>`).join("") + "</div>");
    }
    tableau(entetes, lignes, opts = {}) {
      const droite = new Set(opts.droite || []), centre = new Set(opts.centre || []);
      const cl = (j, v) => { const c = [droite.has(j) ? "n" : "", centre.has(j) ? "c" : "", opts.creux && centre.has(j) && (v == null || v === "") ? "creux" : ""].filter(Boolean).join(" "); return c ? ` class="${c}"` : ""; };
      const larg = opts.largeurs || largeursAuto(entetes, lignes);
      const col = larg.map(w => `<col style="width:${w.toFixed(1)}%">`).join("");
      const th = entetes.map((h, j) => `<th${droite.has(j) ? ' class="n"' : centre.has(j) ? ' class="c"' : ""}>${txt(h)}</th>`).join("");
      const tb = lignes.map((l, i) => {
        const cls = opts.total && i === lignes.length - 1 ? "tot" : "";
        return `<tr${cls ? ` class="${cls}"` : ""}>` + l.map((v, j) => `<td${cl(j, v)}>${txt(v)}</td>`).join("") + "</tr>";
      }).join("");
      this.corps.push(`<table><colgroup>${col}</colgroup><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table>`);
      if (opts.legende) this.note(opts.legende);
    }
    figureSvg(svg, legende) {
      this.corps.push(`<figure class="syn">${svg}${legende ? `<figcaption>${txt(legende)}</figcaption>` : ""}</figure>`);
    }

    entete() {
      const a = this.a;
      const n = this.numero ? `NDC ${this.numero} - ` : "";
      const plein = x => x && String(x).trim();
      const site = [a.projet, a.lieu].filter(plein).join(", ");
      const droite = [a.moa, site].filter(plein).join("\n") + `\n\n${n}${this.court.toUpperCase()} - INDICE ${a.indice || "0"}`;
      const gauche = `B27-AI - ${n}${this.court} ${a.phase || ""} - Indice ${a.indice || "0"}`;
      const page = `@page{size:A4;margin:32mm 15mm 18mm;
 @top-left{content:url("${C.entete}");vertical-align:middle;}
 @top-right{content:${cssChaine(droite)};white-space:pre-line;text-align:right;vertical-align:middle;font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:8pt;color:#3a3a3a;line-height:1.4;}
 @bottom-right{content:"Page " counter(page) " sur " counter(pages);font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:8.5pt;color:#4F6B1C;font-weight:bold;}
 @bottom-left{content:${cssChaine(gauche)};font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:8pt;color:#9a9a9a;}}
@page cover{margin:0;@top-left{content:none}@top-right{content:none}@bottom-right{content:none}@bottom-left{content:none}}`;
      return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc((this.numero ? "NDC " + this.numero + " " : "") + this.titre)}</title><style>${C.css}${COMPLEMENT}</style><style>${page}</style></head><body>`;
    }
    garde() {
      const a = this.a;
      const lignes = s => String(s || "").split(/\n/).filter(Boolean).map(esc).join("<br>");
      const bloc = (lab, lg, nom, adr) => `<div class="ci"><div class="lab">${lab}</div><div class="lg">${lg}</div><div class="addr"><b>${esc(nom)}</b><br>${adr}</div></div>`;
      const nom = s => `<span class="nom">${esc(s)}</span>`;
      return `<div class="cover"><div class="cov-top"><img src="${C.garde}" alt="B27-AI"><div class="cov-dossier">DOSSIER ${esc(a.phase)}</div></div><div class="cov-rgrey"></div>
<div class="cov-doctype">${esc(this.doctype)}</div><div class="cov-sub">${esc(this.titre)}</div><div class="cov-rgreen"></div>
<div class="cov-ville">${esc(String(a.lieu || "").replace(/\s*\(.*\)/, "").toUpperCase())}</div><div class="cov-constr">${esc(a.projet)}</div>
<div class="cov-int">${bloc("Maître d'ouvrage", nom(a.moa || ""), a.moa || "", lignes(a.moaAdresse))}${bloc("Architecte", nom(a.archi || ""), a.archi || "", lignes(a.archiAdresse))}${bloc("Bureau d'études techniques", `<img src="${C.intervenant}" alt="B27-AI">`, BET[0], BET[1].map(esc).join("<br>"))}</div>
<div class="cov-foot"><div class="cf"><span class="k">Référence affaire :</span><span class="v">${esc(a.reference) || "&nbsp;"}</span><span class="k">Établi par :</span><span class="v">${esc(a.etabli) || "&nbsp;"}</span><span class="k">Vérifié par :</span><span class="v">${esc(a.verifie) || "&nbsp;"}</span></div>
<div class="cf"><span class="k">Date :</span><span class="v">${esc(a.date)}</span><span class="k">Indice :</span><span class="v">${esc(a.indice || "0")}</span></div></div></div>`;
    }
    revisionsSommaire() {
      const a = this.a;
      const rev = `<div class="revpage"><div class="rev-title">SUIVI DES RÉVISIONS</div><table class="rev-table" style="table-layout:auto"><thead><tr><th style="width:18%">DATE</th><th>LIBELLÉ</th><th style="width:12%">INDICE</th></tr></thead><tbody>
<tr><td class="d">${esc(a.date)}</td><td class="lib">Première diffusion (phase ${esc(a.phase)})</td><td>${esc(a.indice || "0")}</td></tr><tr><td class="d">&nbsp;</td><td class="lib">&nbsp;</td><td>&nbsp;</td></tr></tbody></table></div>`;
      const rows = this.toc.map(([n, an, t]) => `<a class="toc-row lvl${n}" href="#${an}"><span class="t">${esc(t)}</span><span class="ld"></span><span class="pg" data-pour="${an}"></span></a>`).join("");
      // trois feuilles : révisions, sommaire, puis le corps (à l'écran comme à l'impression)
      return `<div class="page feuille">${rev}</div><div class="page feuille"><div class="toc"><div class="somm-title">SOMMAIRE</div>${rows}</div></div>`;
    }
    html() {
      return this.entete() + `<div class="aide-impr">Pour le PDF : Ctrl + P, destination "Enregistrer au format PDF", marges par défaut, en-têtes et pieds de page du navigateur désactivés, graphiques d'arrière-plan activés.</div>`
        + this.garde() + this.revisionsSommaire() + '<div class="page corps">' + this.corps.join("\n") + "</div>"
        + `<script>(${paginer.toString()})();<\/script></body></html>`;
    }
    ouvrir() {
      const w = window.open("", "_blank");
      if (!w) {
        // fenêtre bloquée : la note est enregistrée en fichier HTML, à ouvrir puis imprimer
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([this.html()], { type: "text/html" }));
        a.download = (this.numero ? "NDC " + this.numero + " - " : "") + this.titre + " - IND " + (this.a.indice || "0") + ".html";
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        return;
      }
      w.document.open(); w.document.write(this.html()); w.document.close();
    }
  }

  /* Numéros de page du sommaire. Le navigateur ne sait pas renvoyer la page d'un titre
     (target-counter n'existe pas dans Chrome ni Edge) : la note refait la mise en page imprimée
     dans un bloc caché large de 180 mm (A4 moins les marges), découpe en pages de 247 mm de haut
     en respectant les sauts imposés et les blocs insécables (titres, figures, encadrés, lignes de
     tableau, en-tête de tableau répété), et inscrit la page de chaque titre. Page 1 : garde,
     page 2 : révisions, page 3 : sommaire. Cette fonction est recopiée dans la note. */
  function paginer() {
    const page = document.querySelector(".page.corps"), toc = document.querySelector(".toc");
    if (!page || !toc) return;
    const mm = 96 / 25.4, HP = 247 * mm;
    const m = document.createElement("div");
    m.className = "mesure";
    for (const el of page.children) if (el.tagName !== "SCRIPT") m.appendChild(el.cloneNode(true));
    document.body.appendChild(m);
    const base = m.getBoundingClientRect().top;
    const haut = e => e.getBoundingClientRect().top - base, bas = e => e.getBoundingClientRect().bottom - base;
    let p = 0, decal = 0;                       // page courante (0 = première page du corps), décalage dû aux sauts
    const fin = () => (p + 1) * HP;
    // bloc insécable qui déborde : il part en haut de la page suivante, et tout ce qui suit avec lui
    const nouvellePage = y0 => { decal += fin() - y0; p++; };
    // un bloc qui commence après la fin de la page courante y est arrivé par le flux normal
    const suivre = y0 => { while (y0 >= fin()) p++; };
    const pages = {};
    const enfants = [...m.children];
    enfants.forEach((e, i) => {
      suivre(haut(e) + decal);
      if (e.classList.contains("pb") && haut(e) + decal > p * HP + 1) nouvellePage(haut(e) + decal);
      if (e.tagName === "TABLE") {
        const th = e.tHead ? e.tHead.getBoundingClientRect().height : 0;
        if (bas(e.tHead || e) + decal > fin()) nouvellePage(haut(e) + decal);
        for (const tr of e.tBodies[0] ? e.tBodies[0].rows : []) {
          const y0 = haut(tr) + decal, y1 = bas(tr) + decal;
          suivre(y0);
          if (y1 > fin()) nouvellePage(y0 - th);   // la ligne passe à la page suivante, sous l'en-tête répété
        }
        return;
      }
      if (/^(P|UL)$/.test(e.tagName) && !e.classList.contains("note")) {
        // texte courant : il se coupe et coule sur la page suivante sans décaler la suite
        const y1 = bas(e) + decal;
        while (y1 > fin()) p++;
        return;
      }
      const y0 = haut(e) + decal, y1 = bas(e) + decal;
      if (/^H[23]$/.test(e.tagName)) {
        // un titre reste avec le début de ce qui le suit (deux lignes environ)
        // (tout le bloc suivant s'il est insécable, l'en-tête et la première ligne d'un tableau)
        const suite = enfants[i + 1];
        let garde = 0;
        if (suite) {
          const h = bas(suite) - haut(suite);
          if (suite.tagName === "TABLE") garde = suite.tBodies[0] && suite.tBodies[0].rows[0] ? bas(suite.tBodies[0].rows[0]) - haut(suite) : h;
          else if (/^(FIGURE|DIV)$/.test(suite.tagName) || suite.classList.contains("note")) garde = h < HP ? h : 40;
          else if (/^H[23]$/.test(suite.tagName)) garde = h + 40;
          else if (suite.tagName === "UL" && suite.firstElementChild) garde = Math.min(bas(suite.firstElementChild) - haut(suite), 33);
          else garde = Math.min(h, 33);
        }
        if (y1 + garde > fin()) nouvellePage(y0);
        if (e.id) pages[e.id] = p + 4;
        return;
      }
      if (y1 > fin()) nouvellePage(y0);
    });
    m.remove();
    document.querySelectorAll(".toc .pg[data-pour]").forEach(s => { s.textContent = pages[s.dataset.pour] || ""; });
  }

  function largeursAuto(entetes, lignes) {
    const L = entetes.map((h, j) => {
      const contenu = Math.max(0, ...lignes.map(r => String(r[j] == null ? "" : r[j]).replace(/\*\*/g, "").length));
      const mot = Math.max(1, ...String(h).split(/\s+/).map(m => m.length)) * 1.15 + 2;
      return Math.max(Math.min(contenu + 2, 45), mot, 7);
    });
    const s = L.reduce((a, b) => a + b, 0);
    return L.map(l => 100 * l / s);
  }

  /* Copie du synoptique pour la note : couleurs fixes (la note est toujours en clair). */
  const STYLE_SYN = `<style>
.bande{fill:#f6f8f6}.bande.b2{fill:#eef3ea}.plancher{stroke:#cfd8c8;stroke-width:1}.niveau-nom{font-size:11px;fill:#777;font-weight:600}
.troncon .trace{fill:none;stroke:#20718f;stroke-width:2.4}.troncon.moyenne .trace{stroke:#b07312}.troncon.haute .trace{stroke:#bc3f38;stroke-dasharray:6 3}
.troncon .prise,.noeud .prise{fill:none;stroke:none}.etiquette{font-size:10px;fill:#444;paint-order:stroke;stroke:#fff;stroke-width:3.5px}.etiquette .fort{font-weight:700;fill:#111}
.noeud .forme{fill:#fff;stroke:#20718f;stroke-width:2}.noeud.type-noeud .forme,.noeud.type-source .forme{fill:#20718f}
.lettre{font-size:13px;font-weight:800;fill:#fff}.nom{font-size:11px;font-weight:700;fill:#111}.nom.petit{font-size:10px;fill:#444}
.resume,.info{font-size:9.5px;fill:#444}.noeud.haute .forme{stroke:#bc3f38}.noeud.moyenne .forme{stroke:#b07312}.lien-provisoire{display:none}
.poignees{display:none}.picto{fill:none;stroke:#20718f;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.cadre-bat{fill:none;stroke:#4F6B1C;stroke-width:1.2;stroke-dasharray:6 4}.nom-bat{font-size:12px;font-weight:700;fill:#4F6B1C}
text{font-family:Calibri,'Segoe UI',Arial,sans-serif}</style>`;
  function copieSynoptique(svgEl) {
    const c = svgEl.cloneNode(true);
    // Un synoptique dans un onglet caché ne se mesure pas (getBBox nul) : le montrer hors de l'écran le temps de la mesure
    const cache = svgEl.closest("[hidden]"), styleAvant = cache ? cache.getAttribute("style") : null;
    if (cache) { cache.hidden = false; cache.style.position = "absolute"; cache.style.left = "-99999px"; cache.style.visibility = "hidden"; }
    // cadrage serré sur le dessin, sans la marge de l'écran
    try {
      const b = svgEl.querySelector(".troncons").getBBox(), g0 = svgEl.querySelector(".noeuds").getBBox(), z = svgEl.querySelector(".batiments");
      // les cadres des bâtiments comptent dans l'emprise
      const zb = z ? z.getBBox() : null;
      const g = zb && zb.width ? { x: Math.min(g0.x, zb.x), y: Math.min(g0.y, zb.y), width: Math.max(g0.x + g0.width, zb.x + zb.width) - Math.min(g0.x, zb.x), height: Math.max(g0.y + g0.height, zb.y + zb.height) - Math.min(g0.y, zb.y) } : g0;
      const H = (racine.Synoptique && racine.Synoptique.HAUTEUR_NIVEAU) || 150;
      const x0 = Math.min(b.x, g.x) - 90, y0 = Math.floor((Math.min(b.y, g.y) - 10) / H) * H;
      const x1 = Math.max(b.x + b.width, g.x + g.width) + 30, y1 = Math.max(b.y + b.height, g.y + g.height) + 30;
      if (isFinite(x0) && x1 > x0 && y1 > y0) {
        c.setAttribute("viewBox", `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
        // bandes de niveau et leurs noms recalés sur le nouveau cadre
        c.querySelectorAll(".bande").forEach(r => { r.setAttribute("x", x0); r.setAttribute("width", x1 - x0); });
        c.querySelectorAll(".plancher").forEach(l => { l.setAttribute("x1", x0); l.setAttribute("x2", x1); });
        c.querySelectorAll(".niveau-nom").forEach(t => t.setAttribute("x", x0 + 6));
      }
    } catch (e) { /* on garde la vue de l'écran */ }
    finally { if (cache) { cache.hidden = true; if (styleAvant == null) cache.removeAttribute("style"); else cache.setAttribute("style", styleAvant); } }
    c.removeAttribute("id"); c.removeAttribute("tabindex"); c.removeAttribute("data-mode");
    c.querySelectorAll(".choisi,.depart,.critique").forEach(e => e.classList.remove("choisi", "depart", "critique"));
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    c.insertAdjacentHTML("afterbegin", STYLE_SYN);
    return c.outerHTML;
  }

  /* Champs de l'affaire, communs aux deux calculettes. */
  const CHAMPS_AFFAIRE = [
    ["projet", "Opération"], ["lieu", "Lieu"], ["phase", "Phase"], ["numero", "Numéro de NDC"], ["reference", "Référence affaire"],
    ["moa", "Maître d'ouvrage"], ["moaAdresse", "Adresse du maître d'ouvrage", true], ["archi", "Architecte"], ["archiAdresse", "Adresse de l'architecte", true],
    ["etabli", "Établi par"], ["verifie", "Vérifié par"], ["date", "Date"], ["indice", "Indice"]
  ];
  function aujourdhui() { const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; }

  /* Formulaire de l'affaire dans la page, à la charte des outils B27 (champs .fld en grille de deux) :
     remplit affaire et appelle change() à chaque saisie. cles : champs à montrer (tous par défaut). */
  const LIBELLES_PAGE = { projet: "Affaire", lieu: "Commune", etabli: "Rédacteur", indice: "Indice de la note" };
  function formulaireAffaire(conteneur, affaire, change, cles) {
    const champs = cles ? cles.map(k => CHAMPS_AFFAIRE.find(c => c[0] === k)) : CHAMPS_AFFAIRE;
    conteneur.classList.add("grid2");
    conteneur.innerHTML = champs.map(([k, lib, multi]) => {
      const l = LIBELLES_PAGE[k] || lib, id = "aff_" + k;
      const pleine = multi || k === "projet" ? " pleine" : "";
      const champ = multi ? `<textarea id="${id}" data-a="${k}" rows="2">${esc(affaire[k] || "")}</textarea>`
        : `<input type="text" id="${id}" data-a="${k}" value="${esc(affaire[k] || "")}"${k === "indice" ? ' maxlength="4" style="max-width:90px"' : ""}>`;
      return `<div class="fld${pleine}"><label for="${id}">${l}</label>${champ}</div>`;
    }).join("");
    conteneur.querySelectorAll("[data-a]").forEach(el => el.addEventListener("input", () => { affaire[el.dataset.a] = el.value; change(el.dataset.a); }));
  }
  function affaireParDefaut(a) {
    a = a || {};
    if (!a.date) a.date = aujourdhui();
    if (!a.indice) a.indice = "0";
    if (!a.phase) a.phase = "PRO";
    return a;
  }
  /* Dans un document remis, ne rien laisser d'interne : les hypothèses parlent du calcul. */
  const remis = t => String(t).replace(/l'outil/g, "le calcul").replace(/L'outil/g, "Le calcul");

  racine.NoteB27 = NoteB27;
  racine.NOTE_B27 = { copieSynoptique, CHAMPS_AFFAIRE, aujourdhui, esc, formulaireAffaire, affaireParDefaut, remis };
})(this);
