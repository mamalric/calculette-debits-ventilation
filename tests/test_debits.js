/* Moteur des débits (src/debits.js) : node tests/test_debits.js */
const assert = require("assert"), fs = require("fs"), path = require("path");
const D = require("../src/debits.js"), IA = require("../src/api_ia.js");
let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok - " + nom); };
const une = l => D.calculer({ lignes: [l] }).lignes[0];

test("logement : débits de l'art. 3 et totaux de l'art. 4", () => {
  const attendu = [[1, 105, 35, 20], [2, 120, 60, 30], [3, 150, 75, 45], [4, 180, 90, 45], [5, 195, 105, 45], [7, 195, 135, 45]];
  for (const [pieces, pointe, total, cuisine] of attendu) {
    const r = une({ type: "logement", pieces });
    assert.deepStrictEqual([r.reglementaire.ex, r.total_min, r.cuisine_reduit], [pointe, total, cuisine], pieces + " pièces");
  }
  assert.strictEqual(une({ type: "logement", pieces: 9 }).total_min, 135, "au-delà de 7 pièces, valeurs de 7");
  assert.strictEqual(une({ type: "logement", pieces: 4, wc: 2 }).reglementaire.ex, 120 + 30 + 2 * 15, "WC multiples à 15");
  assert.strictEqual(une({ type: "logement", pieces: 4, wc: 1, wcSalleEau: 1 }).reglementaire.ex, 120 + 30 + 15, "un WC dans une salle d'eau rend les WC multiples");
  assert.strictEqual(une({ type: "logement", pieces: 1, sortieCommune: true }).reglementaire.ex, 75 + 15, "sortie commune");
  assert.strictEqual(une({ type: "logement", pieces: 3, sortieCommune: true }).ok, false);
  assert.strictEqual(une({ type: "logement", pieces: 3, quantite: 6 }).total.ex, 6 * 150);
});

test("locaux de travail, public, sanitaires et cuisines", () => {
  assert.deepStrictEqual(["bureaux", "reunion", "atelier_leger", "atelier"].map(categorie => une({ type: "travail", categorie, occupants: 10 }).reglementaire.an), [250, 300, 450, 600]);
  assert.strictEqual(une({ type: "public", local_rsd: "bureaux", occupants: 10 }).reglementaire.an, 180);
  assert.strictEqual(une({ type: "public", local_rsd: "bureaux", occupants: 10, fumer: "autorise" }).reglementaire.an, 250);
  assert.strictEqual(une({ type: "public", local_rsd: "heb_chambre", quantite: 8 }).total.an, 240);
  assert.strictEqual(une({ type: "public", local_rsd: "episodique", surface: 100 }).reglementaire.an, 36);
  assert.strictEqual(une({ type: "specifique", piece_rsd: "col_groupes", equipements: 3 }).reglementaire.ex, 75);
  assert.strictEqual(une({ type: "specifique", piece_rsd: "linge", surface: 7 }).reglementaire.ex, 45, "5 x 7 = 35, arrondi à 45");
  assert.deepStrictEqual([100, 150, 151, 200, 600, 2000].map(repas => une({ type: "specifique", piece_rsd: "cuisine", repas }).reglementaire.ex), [2500, 3750, 3750, 4000, 10000, 22500]);
  assert.strictEqual(une({ type: "specifique", piece_rsd: "office", repas: 40, captage: false }).reglementaire.ex, 1200);
});

test("débit retenu, débit imposé, totaux par réseau", () => {
  const r = D.calculer({ lignes: [
    { type: "travail", systeme: "A", categorie: "bureaux", occupants: 10, retenuAN: 200 },
    { type: "libre", systeme: "B", soufflage: 100 },
    { type: "travail", systeme: "A", categorie: "reunion" }] });
  assert.match(r.alertes[0].texte, /200 m³\/h pour 250/);
  assert.ok(r.alertes.some(a => a.niveau === "moyenne" && /origine/.test(a.texte)));
  assert.ok(r.alertes.some(a => /occupants manquant/.test(a.texte)));
  assert.deepStrictEqual(r.systemes.map(s => [s.nom, s.air_neuf, s.extraction]), [["A", 200, 0], ["B", 100, 0]]);
  assert.strictEqual(r.batiment.air_neuf, 300);
});

test("l'exemple est complet et sans point à corriger", () => {
  const r = IA.calculer(IA.exemple()).resume;
  assert.strictEqual(r.conforme, true, JSON.stringify(r.alertes));
  assert.strictEqual(r.batiment.logements, 12);
  assert.strictEqual(r.batiment.air_neuf, 360 + 300 + 6.5 + 2 * 180);
  assert.strictEqual(r.batiment.air_neuf_foisonne, 566.5 + 2 * 180);
  assert.strictEqual(r.batiment.extraction_foisonnee, r.batiment.extraction - 6 * 30);
});

test("mêmes valeurs que l'aide au débit de la Calculette Gaines de ventilation", () => {
  const f = path.join(__dirname, "..", "..", "2026-11-29_Calculette Gaines de ventilation", "src", "donnees.js");
  if (!fs.existsSync(f)) return console.log("     (Calculette Gaines absente : non comparé)");
  const G = require(f), DD = G.DEBITS_DONNEES || (G.DONNEES && G.DONNEES.DEBITS_DONNEES), aide = G.DEBITS;
  assert.ok(DD && aide, "données de la Calculette Gaines introuvables");
  assert.deepStrictEqual(DD.travail.liste.map(x => [x.id, x.debit]), Object.entries(D.TRAVAIL).map(([k, x]) => [k, x.q]));
  assert.deepStrictEqual(DD.logement.total_minimal || DD.logement.art4.total_minimal, D.ART4_TOTAL);
  for (const x of DD.rsd.non_specifique) assert.deepStrictEqual([x.interdit, x.autorise, x.parLocal, x.parM2], [D.PUBLIC[x.id].interdit, D.PUBLIC[x.id].autorise, D.PUBLIC[x.id].parLocal, D.PUBLIC[x.id].parM2], x.id);
  for (const x of DD.rsd.specifique) for (const repas of x.parRepas || x.tranches ? [60, 150, 400, 900, 3000] : [0]) {
    const o = { mode: "rsd_64_2", piece_rsd: x.id, equipements: 3, surface: 11, repas };
    assert.strictEqual(une({ type: "specifique", piece_rsd: x.id, equipements: 3, surface: 11, repas }).reglementaire.ex, aide.calculer(o).q, x.id + " " + repas);
  }
});

test("entrées d'air : tableaux 2 et 3 du NF DTU 68.3 P1-1-2", () => {
  for (const [pieces, somme] of [[1, 90], [2, 90], [3, 120], [4, 135], [5, 165], [6, 155], [7, 177]]) {
    const r = une({ type: "logement", pieces });
    assert.strictEqual(r.entrees.somme, somme, pieces + " pièces");
    assert.ok(!r.entrees.complete && r.entrees.somme >= r.entrees.exige, pieces + " pièces : tableau suffisant");
  }
  const gros = une({ type: "logement", pieces: 3, sdb: 2, wc: 2 });   // QM 195, Qf 40 : 155 exigés pour 120 au tableau
  assert.ok(gros.entrees.complete && gros.entrees.somme >= 155 && gros.entrees.parPiece[0] >= gros.entrees.parPiece[2]);
  assert.strictEqual(une({ type: "logement", pieces: 3, habitat: "maison" }).entrees.Qf, 60);
  assert.strictEqual(une({ type: "logement", pieces: 3, aeration: "hygro" }).entrees, null);
});

test("double flux : soufflage équilibré, exemples de l'annexe C du P1-1-4", () => {
  const r = une({ type: "logement", pieces: 3, aeration: "df" });
  assert.deepStrictEqual([r.retenu.an, r.soufflage.sejour, r.soufflage.chambre, r.soufflage.chambres, r.soufflage.mini], [150, 90, 30, 2, 90]);
  assert.strictEqual(r.alertes.length, 0);
  const t4 = une({ type: "logement", pieces: 4, aeration: "df", parChambre: 25 });
  assert.deepStrictEqual([t4.retenu.an, t4.soufflage.sejour, t4.soufflage.mini], [180, 105, 105]);
  assert.match(une({ type: "logement", pieces: 3, aeration: "df", retenuAN: 200 }).alertes[0].texte, /surpression/);
  assert.match(une({ type: "logement", pieces: 3, aeration: "df", retenuAN: 100 }).alertes[0].texte, /127,5 m³\/h au moins/);
  const res = D.calculer({ lignes: [{ type: "logement", pieces: 3, aeration: "df", systeme: "A", quantite: 2 }] }).systemes[0];
  assert.deepStrictEqual([res.air_neuf, res.extraction, res.solde], [300, 300, 0]);
});

test("foisonnement : bouches de cuisine temporisées et simultanéité d'un réseau", () => {
  assert.deepStrictEqual([1, 3, 4, 5, 6, 12].map(D.coefficientFoisonnement), [1, 1, 0.8, 0.6, 0.5, 0.5]);
  const r = une({ type: "logement", pieces: 3, temporisee: true, colonne: 6, quantite: 6 });
  assert.deepStrictEqual([r.foisonnement.qdf_cuisine, r.foisonnement.ex, r.total.ex, r.total.exF], [75, 120, 900, 720]);
  const c = D.calculer({ reseaux: { A: { simultaneite: 0.8 } }, lignes: [{ type: "travail", systeme: "A", categorie: "bureaux", occupants: 40 }] });
  assert.deepStrictEqual([c.systemes[0].air_neuf, c.systemes[0].air_neuf_foisonne, c.batiment.air_neuf_foisonne], [1000, 800, 800]);
  assert.ok(c.alertes.some(a => /justifier/.test(a.texte)));
});

test("aération par les fenêtres", () => {
  const bureau = v => une({ type: "travail", categorie: "bureaux", occupants: 4, fenetres: true, volume: v });
  assert.deepStrictEqual([bureau(60).reglementaire.an, bureau(60).alertes.length, bureau(59).reglementaire.an], [0, 0, 100]);
  assert.match(bureau(59).alertes[0].texte, /14,8 m³ par occupant/);
  assert.strictEqual(une({ type: "travail", categorie: "reunion", occupants: 4, fenetres: true, volume: 90 }).reglementaire.an, 120);
  const vente = o => une({ type: "public", local_rsd: "vente", occupants: 10, fenetres: true, volume: 100, surface: 50, ouvrants: o });
  assert.deepStrictEqual([vente(3.6).reglementaire.an, vente(3).reglementaire.an], [0, 220]);
  assert.match(une({ type: "public", local_rsd: "bureaux", occupants: 3, fenetres: true, volume: 200, surface: 60 }).alertes[0].texte, /art. 66.1/);
  assert.strictEqual(une({ type: "specifique", piece_rsd: "col_wc", fenetres: true, volume: 6, surface: 3 }).reglementaire.ex, 0);
  assert.strictEqual(une({ type: "specifique", piece_rsd: "col_wc", fenetres: true, volume: 4, surface: 3 }).reglementaire.ex, 30);
  assert.strictEqual(une({ type: "specifique", piece_rsd: "cuisine", repas: 100, fenetres: true, volume: 400, surface: 80 }).reglementaire.ex, 2500);
  assert.deepStrictEqual([10, 75, 1000].map(S => Math.round(D.surfaceOuvrants(S) * 100) / 100), [1.25, 4.9, 42]);
  const maison = une({ type: "logement", pieces: 4, habitat: "maison", fenetres: true });
  assert.deepStrictEqual([maison.reglementaire.ex, maison.total_min], [120, null]);
  assert.strictEqual(une({ type: "logement", pieces: 4, fenetres: true }).ok, false);
});

console.log(n + " tests passés");
