"""Genera una copia pública de solo lectura para GitHub Pages."""
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import ProxyHandler, build_opener

servidor = Path(__file__).resolve().parent
raiz = servidor.parent
repositorio = raiz / "publicacion" if (raiz / "publicacion").is_dir() else raiz
destino = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else repositorio / "docs"
publico = servidor / "public"
http = build_opener(ProxyHandler({}))

# Reunir primero las cuatro series completas de la misma fuente que usa el dashboard.
datos = {}
for modo in ("semana", "simulada", "vscode", "demo"):
    with http.open(f"http://127.0.0.1:8088/api.php?modo={modo}", timeout=10) as respuesta:
        serie = json.load(respuesta)
    assert serie["meta"] == (288 if modo == "demo" else 1008)
    assert [r["numero"] for r in serie["muestras"]] == sorted({r["numero"] for r in serie["muestras"]})
    assert all(1 <= r["numero"] <= serie["meta"] for r in serie["muestras"])
    datos[modo] = serie

fecha = int(datetime.now(timezone.utc).timestamp())
destino.mkdir(parents=True, exist_ok=True)
(destino / "datos").mkdir(exist_ok=True)
html = (publico / "index.html").read_text(encoding="utf-8-sig")
html = html.replace("<head>", '<head>\n  <meta name="data-source" content="snapshot">', 1)
html = html.replace("Fuente de mediciones: MySQL", "Fuente de mediciones: exportación desde MySQL")
(destino / "index.html").write_text(html, encoding="utf-8")
for nombre in ("dashboard.css", "dashboard.js"):
    shutil.copyfile(publico / nombre, destino / nombre)
shutil.copytree(publico / "vendor", destino / "vendor", dirs_exist_ok=True)
(destino / ".nojekyll").touch()
for modo, serie in datos.items():
    serie["exportada_utc"] = fecha
    (destino / "datos" / f"{modo}.json").write_text(
        json.dumps(serie, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"{modo}: {len(serie['muestras'])}/{serie['meta']}")
