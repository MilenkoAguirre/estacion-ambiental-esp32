"""Conecta el puerto serie RFC2217 de Wokwi con el endpoint PHP local."""

import json
import re
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

DIRECTORIO = Path(__file__).resolve().parent
sys.path.insert(0, str(DIRECTORIO / ".deps"))
import serial

API = "http://127.0.0.1:8088/api.php?modo=vscode"
HTTP = build_opener(ProxyHandler({}))
CLAVE = next(
    linea.split("=", 1)[1]
    for linea in (DIRECTORIO / ".env").read_text().splitlines()
    if linea.startswith("DEVICE_KEY=")
)


def consultar():
    with HTTP.open(API + "&siguiente=1", timeout=8) as respuesta:
        return tuple(map(int, respuesta.read().decode().split()))


def guardar(datos):
    peticion = Request(
        API,
        data=datos.encode("ascii"),
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "X-Device-Key": CLAVE,
        },
    )
    with HTTP.open(peticion, timeout=8) as respuesta:
        return respuesta.read().decode()


def conectar():
    siguiente, espera = consultar()
    if siguiente > 1008:
        return True
    with serial.serial_for_url("rfc2217://127.0.0.1:4000", baudrate=115200, timeout=1) as puerto:
        def enviar(linea):
            puerto.write((linea + "\n").encode("ascii"))

        enviar("local vscode")
        proxima = time.monotonic() + espera
        autorizado = None
        autorizado_desde = 0.0
        while True:
            linea = puerto.readline().decode("ascii", errors="ignore").strip()
            if "Introducir en una linea" in linea:
                enviar("local vscode")
            elif "ESTACION_SIGUIENTE" in linea:
                siguiente, espera = consultar()
                if siguiente > 1008:
                    return True
                proxima = time.monotonic() + espera
                autorizado = None
                enviar(f"OK {siguiente} {espera}")
            elif turno := re.search(r"ESTACION_TURNO (\d+)", linea):
                numero = int(turno[1])
                if autorizado != numero or time.monotonic() - autorizado_desde > 6:
                    time.sleep(max(0, proxima - time.monotonic()))
                    enviar(f"MEDIR {numero}")
                    autorizado = numero
                    autorizado_desde = time.monotonic()
                    proxima = autorizado_desde + 2.5
            elif datos := re.search(
                r"ESTACION_DATOS (numero=\d+&temperatura=-?[\d.]+&humedad=[\d.]+&presion=[\d.]+)",
                linea,
            ):
                confirmacion = guardar(datos[1])
                numero = json.loads(confirmacion)["confirmada"]
                enviar("OK " + confirmacion)
                print(datetime.now().isoformat(), datos[1], confirmacion, flush=True)
                if numero == 1008:
                    return True


while True:
    try:
        if conectar():
            print("Serie VS Code completa (1008 lecturas).", flush=True)
            break
    except (OSError, serial.SerialException, ValueError) as error:
        print(datetime.now().isoformat(), type(error).__name__, flush=True)
        time.sleep(3)
