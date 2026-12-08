#!/usr/bin/env python3
"""
conectar_token_wuolah.py - Configurar el token privado de Wuolah para descargas
automáticas sin publicidad ni interacción manual.

Guarda el token de forma segura en ~/.local/share/uniovi_wuolah/config.json con
permisos restringidos (0600) fuera de Google Drive.
"""

import json
import os
import re
import sys
from pathlib import Path
import urllib.request

PRIVATE_DIR = Path.home() / ".local" / "share" / "uniovi_wuolah"
CONFIG_FILE = PRIVATE_DIR / "config.json"


def test_token(token):
    url = "https://api.wuolah.com/v2/me/communities"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
        }
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            if resp.status == 200:
                return True, "Token verificado con éxito."
    except urllib.error.HTTPError as e:
        return False, f"HTTP {e.code}: Token inválido o expirado."
    except Exception as e:
        return False, str(e)
    return False, "Error desconocido."


def main():
    os.umask(0o077)
    PRIVATE_DIR.mkdir(parents=True, mode=0o700, exist_ok=True)

    print("=" * 65)
    print("  CONEXIÓN PRIVADA DE WUOLAH (DESCARGAS AUTOMÁTICAS)")
    print("=" * 65)
    print("Para descargar los exámenes automáticamente en segundo plano sin anuncios,")
    print("necesitamos tu token de sesión de Wuolah (accessToken).")
    print("\n¿Dónde encontrarlo?")
    print("1. Abre Firefox en https://wuolah.com (inicia sesión si no lo estás).")
    print("2. Pulsa F12 (o Cmd+Alt+I) -> pestaña 'Consola' (o 'Almacenamiento' -> LocalStorage).")
    print("3. Escribe: localStorage.getItem('accessToken') y copia el texto.")
    print("=" * 65)

    if len(sys.argv) > 1:
        token = sys.argv[1].strip().strip('"').strip("'")
    else:
        try:
            token = input("\nPega tu token de Wuolah aquí: ").strip().strip('"').strip("'")
        except (KeyboardInterrupt, EOFError):
            print("\nOperación cancelada.")
            sys.exit(1)

    if not token or len(token) < 20:
        print("[!] Token no válido o demasiado corto.")
        sys.exit(1)

    print("\nVerificando token con la API de Wuolah...")
    ok, msg = test_token(token)
    if not ok:
        print(f"[!] {msg}")
        print("Guárdalo de todos modos si estás seguro de que es correcto (s/N): ", end="")
        try:
            choice = input().strip().lower()
        except Exception:
            choice = "n"
        if choice != "s":
            sys.exit(1)
    else:
        print(f"[✓] {msg}")

    config_data = {
        "accessToken": token,
        "token": token,
        "connectedAt": str(os.path.getmtime(PRIVATE_DIR) if PRIVATE_DIR.exists() else "")
    }

    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(config_data, f, indent=2)
    CONFIG_FILE.chmod(0o600)

    print(f"\n[✓] Configuración guardada en {CONFIG_FILE} con permisos 0600.")
    print("¡Listo! Ahora `revisar_wuolah.py` podrá descargar los exámenes directamente.")


if __name__ == "__main__":
    main()
