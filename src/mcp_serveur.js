#!/usr/bin/env node
/* Calculette Débits de ventilation : serveur MCP local (transport stdio), sans dépendance. Il expose les
   outils de src/api_ia.js qui tournent partout (catalogue, exemple, calcul) ; la note de calcul se produit
   dans la page (outil debits_note en WebMCP ou window.B27.note()).
   Usage :
     node src/mcp_serveur.js                 serveur MCP
     node src/mcp_serveur.js --description   écrit la description publiée (b27-outil.json) */
"use strict";
const IA = require("./api_ia.js");
require("./pilotage_ia.js").serveurMCP({
  outil: IA.OUTIL,
  outils: IA.outils(),
  description: IA.description,
  etiquette: "debits-ventilation",
  instructions: `${IA.OUTIL.description} Commencer par debits_catalogue et debits_exemple pour le format, puis debits_calculer. Rapporter les alertes et les completions.`
});
