"""Régénère src/charte_b27.js depuis la charte commune des notes de calcul B27
(skill notes-de-calcul-fluides, dossier gabarit). À relancer si la charte change :
    python tests/generer_charte.py
"""
import base64, json
from pathlib import Path
G = Path.home() / ".claude" / "skills" / "notes-de-calcul-fluides" / "gabarit"
css = (G / "charte_b27.css").read_text(encoding="utf-8")
uri = lambda n: "data:image/svg+xml;base64," + base64.b64encode((G / n).read_bytes()).decode()
js = ("/* Charte des notes de calcul B27, reprise telle quelle de la charte commune (gabarit des notes de\n"
      "   calcul fluides). Fichier généré par tests/generer_charte.py : ne pas le modifier à la main. */\n"
      "window.CHARTE_B27 = " + json.dumps({"css": css, "entete": uri("b27_entete.svg"), "garde": uri("b27_garde.svg"),
                                          "intervenant": uri("b27_intervenant.svg")}, ensure_ascii=False, indent=1) + ";\n")
Path(__file__).resolve().parents[1].joinpath("src", "charte_b27.js").write_text(js, encoding="utf-8")
print("src/charte_b27.js", len(js), "octets")
