#!/usr/bin/env python3
"""
revisar_wuolah.py - Sincronización y catalogación automática de Wuolah
para el Grado en Física (UNIOVI).

Recorre las 12 asignaturas oficiales, detecta todos los exámenes anteriores,
parciales resueltos y apuntes, genera el catálogo unificado y actualiza
el índice interactivo en cada carpeta Wuolah de Google Drive.
"""

import json
import os
import re
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(os.environ.get("UNIOVI_BASE_DIR", str(Path.home() / "UniOvi")))
PRIVATE_WUOLAH = Path.home() / ".local" / "share" / "uniovi_wuolah"
WUOLAH_CONFIG = PRIVATE_WUOLAH / "config.json"
CATALOGO_FILE = BASE_DIR / "Gestion_y_Herramientas" / "sincronizacion_campus" / "catalogo_wuolah.json"

COMMUNITY_ID = 45662  # Grado en Física (UNIOVI) - Facultad de Ciencias

SUBJECTS = [
    {
        "code": "01",
        "short": "AL",
        "name": "Álgebra Lineal",
        "slug": "algebra-lineal",
        "folder": "2026-2027/Primer_cuatrimestre/01_Algebra_Lineal/Wuolah",
        "term": "first",
        "year": 1
    },
    {
        "code": "02",
        "short": "FE",
        "name": "Fundamentos de Electromagnetismo",
        "slug": "fundamentos-de-electromagnetismo",
        "folder": "2026-2027/Primer_cuatrimestre/02_Fundamentos_de_Electromagnetismo/Wuolah",
        "term": "first",
        "year": 1
    },
    {
        "code": "03",
        "short": "FMFis",
        "name": "Fundamentos de Mecánica",
        "slug": "fundamentos-de-mecanica",
        "folder": "2026-2027/Primer_cuatrimestre/03_Fundamentos_de_Mecanica/Wuolah",
        "term": "first",
        "year": 1
    },
    {
        "code": "04",
        "short": "EDAFI",
        "name": "Ecuaciones Diferenciales Aplicadas a la Física I",
        "slug": "ecuaciones-diferenciales-aplicadas-a-la-fisica-i",
        "folder": "2026-2027/Primer_cuatrimestre/04_Ecuaciones_Diferenciales_Aplicadas_a_la_Fisica_I/Wuolah",
        "term": "first",
        "year": 2
    },
    {
        "code": "05",
        "short": "MMI",
        "name": "Métodos Matemáticos I",
        "slug": "metodos-matematicos-i",
        "folder": "2026-2027/Primer_cuatrimestre/05_Metodos_Matematicos_I/Wuolah",
        "term": "first",
        "year": 2
    },
    {
        "code": "07",
        "short": "TRLF",
        "name": "Teoría de la Relatividad y Leyes Físicas",
        "slug": "teoria-de-la-relatividad-y-leyes-fisicas",
        "folder": "2026-2027/Segundo_cuatrimestre/07_Teoria_de_la_Relatividad_y_Leyes_Fisicas/Wuolah",
        "term": "second",
        "year": 1
    },
    {
        "code": "08",
        "short": "FFM",
        "name": "Fundamentos de Física Moderna",
        "slug": "fundamentos-de-fisica-moderna",
        "folder": "2026-2027/Segundo_cuatrimestre/08_Fundamentos_de_Fisica_Moderna/Wuolah",
        "term": "second",
        "year": 1
    },
    {
        "code": "09",
        "short": "EDAFII",
        "name": "Ecuaciones Diferenciales Aplicadas a la Física II",
        "slug": "ecuaciones-diferenciales-aplicadas-a-la-fisica-ii",
        "folder": "2026-2027/Segundo_cuatrimestre/09_Ecuaciones_Diferenciales_Aplicadas_a_la_Fisica_II/Wuolah",
        "term": "second",
        "year": 2
    },
    {
        "code": "10",
        "short": "QF",
        "name": "Física Cuántica",
        "slug": "fisica-cuantica",
        "folder": "2026-2027/Segundo_cuatrimestre/10_Fisica_Cuantica/Wuolah",
        "term": "second",
        "year": 2
    },
    {
        "code": "11",
        "short": "MyO",
        "name": "Mecánica y Ondas",
        "slug": "mecanica-y-ondas",
        "folder": "2026-2027/Anual/11_Mecanica_y_Ondas/Wuolah",
        "term": "annual",
        "year": 2
    },
    {
        "code": "12",
        "short": "EM",
        "name": "Electromagnetismo",
        "slug": "electromagnetismo",
        "folder": "2026-2027/Anual/12_Electromagnetismo/Wuolah",
        "term": "annual",
        "year": 2
    },
    {
        "code": "13",
        "short": "Ter",
        "name": "Termodinámica",
        "slug": "termodinamica",
        "folder": "2026-2027/Anual/13_Termodinamica/Wuolah",
        "term": "annual",
        "year": 2
    }
]

EXAM_KEYWORDS = [
    "examen", "exam", "control", "parcial", "solucion", "solución",
    "ordinaria", "extraordinaria", "recuperacion", "recuperación",
    "test", "evaluacion", "evaluación", "diciembre", "enero",
    "mayo", "junio", "julio", "octubre", "noviembre"
]


def classify_document(title, subtype):
    title_lower = (title or "").lower()
    if subtype == "examenes" or any(w in title_lower for w in EXAM_KEYWORDS):
        return "examenes"
    if subtype == "ejercicios" or any(w in title_lower for w in ["ejercicio", "problema", "boletin", "boletín", "relacion", "relación"]):
        return "ejercicios"
    if subtype == "apuntes" or any(w in title_lower for w in ["tema", "apuntes", "teoria", "teoría", "formulario", "resumen"]):
        return "apuntes"
    return "otros"


def fetch_subject_artifacts(slug):
    url = f"https://wuolah.com/apuntes/{slug}?communityId={COMMUNITY_ID}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
    except Exception as e:
        print(f"  [!] Error al consultar {slug}: {e}", file=sys.stderr)
        return []

    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html)
    if not m:
        return []

    try:
        data = json.loads(m.group(1))
    except Exception:
        return []

    queries = data.get("props", {}).get("pageProps", {}).get("dehydratedState", {}).get("queries", [])
    artifacts = []
    for q in queries:
        k = q.get("queryKey", [{}])[0]
        if isinstance(k, dict) and k.get("id") == "find-subject-artifacts":
            pages = q.get("state", {}).get("data", {}).get("pages", [])
            if pages:
                artifacts = pages[0].get("items", [])
                break
    return artifacts


def parse_artifacts(artifacts, subj):
    parsed = []
    slug = subj["slug"]
    for it in artifacts:
        title = it.get("title") or "Sin título"
        entity_id = it.get("entityId") or it.get("id")
        raw_subtype = it.get("entitySubtype") or it.get("category") or "otros"
        category = classify_document(title, raw_subtype)

        catalog = it.get("documentCatalog") or []
        files = []
        if catalog:
            for f in catalog:
                f_title = f.get("title") or title
                f_slug = f.get("slug") or str(f.get("id"))
                files.append({
                    "id": f.get("id"),
                    "title": f_title,
                    "slug": f_slug,
                    "url": f"https://wuolah.com/apuntes/{slug}/{f_slug}",
                    "category": classify_document(f_title, f.get("category")),
                    "thumbnailUrl": f.get("thumbnailUrl")
                })
        else:
            doc_slug = it.get("slug") or str(entity_id)
            files.append({
                "id": entity_id,
                "title": title,
                "slug": doc_slug,
                "url": f"https://wuolah.com/apuntes/{slug}/{doc_slug}",
                "category": category,
                "thumbnailUrl": it.get("thumbnailUrl")
            })

        parsed.append({
            "id": it.get("id"),
            "entityId": entity_id,
            "title": title,
            "category": category,
            "teacher": it.get("teacher"),
            "author": it.get("profile", {}).get("nickname") or "Anónimo",
            "numPages": it.get("numPages"),
            "downloads": it.get("stats", {}).get("numDownloads", 0),
            "views": it.get("stats", {}).get("numViews", 0),
            "createdAt": it.get("createdAt"),
            "files": files
        })
    return parsed


def generate_subject_markdown(subj, docs):
    lines = [
        f"# Wuolah · {subj['name']} ({subj['short']})",
        "",
        f"> **Grado en Física (UNIOVI)** · Actualizado automáticamente el {datetime.now().strftime('%d/%m/%Y a las %H:%M')}.",
        f"> Carpeta local en Google Drive: `{subj['folder']}`",
        "",
        "---",
        ""
    ]

    exams = [d for d in docs if d["category"] == "examenes"]
    apuntes = [d for d in docs if d["category"] == "apuntes"]
    ejercicios = [d for d in docs if d["category"] == "ejercicios"]
    otros = [d for d in docs if d["category"] == "otros"]

    def render_table(items, title_icon):
        if not items:
            return
        lines.append(f"### {title_icon}")
        lines.append("")
        lines.append("| Documento / Prueba | Profesor / Autor | Páginas | Descargas | Enlace directo |")
        lines.append("| :--- | :--- | :---: | :---: | :---: |")
        for doc in items:
            prof = doc["teacher"] or doc["author"]
            pages = doc["numPages"] or "—"
            dl = doc["downloads"]
            if len(doc["files"]) > 1:
                # Pack
                main_url = doc["files"][0]["url"]
                lines.append(f"| **{doc['title']}** ({len(doc['files'])} archivos) | {prof} | {pages} | {dl} | [Abrir en Wuolah ↗]({main_url}) |")
                for f in doc["files"]:
                    lines.append(f"| ↳ `{f['title']}` | — | — | — | [Ver ↗]({f['url']}) |")
            else:
                f = doc["files"][0]
                lines.append(f"| **[{f['title']}]({f['url']})** | {prof} | {pages} | {dl} | [Descargar / Ver ↗]({f['url']}) |")
        lines.append("")

    render_table(exams, "📝 Exámenes, Parciales y Pruebas Anteriores")
    render_table(ejercicios, "✏️ Ejercicios y Problemas Resueltos")
    render_table(apuntes, "📚 Apuntes Completos y Formularios")
    if otros:
        render_table(otros, "📁 Otros Materiales")

    lines.append("---")
    lines.append("*Sincronización gestionada por `revisar_wuolah.py`. Para descargas automáticas desatendidas, el script se ejecuta en segundo plano con el token de usuario.*")
    lines.append("")
    return "\n".join(lines)


def download_wuolah_file(file_id, dest_path, token):
    """Descarga un documento usando la API privada de Wuolah si se dispone de token."""
    url = "https://api.wuolah.com/v2/download"
    payload = json.dumps({
        "fileId": file_id,
        "adblockDetected": False,
        "noAdsWithCoins": False,
        "ads": []
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
        }
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            download_url = data.get("url") or data.get("downloadUrl")
            if download_url:
                pdf_req = urllib.request.Request(download_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(pdf_req, timeout=30) as pdf_resp:
                    content = pdf_resp.read()
                    dest_path.parent.mkdir(parents=True, exist_ok=True)
                    with open(dest_path, "wb") as out:
                        out.write(content)
                    return True, len(content)
    except Exception as e:
        return False, str(e)
    return False, "No download URL returned"


def load_user_token():
    if WUOLAH_CONFIG.exists():
        try:
            with open(WUOLAH_CONFIG, "r", encoding="utf-8") as f:
                cfg = json.load(f)
                return cfg.get("token") or cfg.get("accessToken")
        except Exception:
            pass
    return None


def main():
    print("=" * 70)
    print("  SINCRONIZACIÓN AUTOMÁTICA DE WUOLAH · GRADO EN FÍSICA UNIOVI")
    print(f"  Fecha: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}")
    print("=" * 70)

    token = load_user_token()
    if token:
        print("  [✓] Sesión autenticada detectada (token privado configurado).")
    else:
        print("  [i] Modo catálogo activo (sin token de descarga directa por el momento).")

    all_catalog = {
        "updatedAt": datetime.now().isoformat(),
        "communityId": COMMUNITY_ID,
        "subjects": {}
    }

    total_exams = 0
    total_docs = 0

    for s in SUBJECTS:
        print(f"\n[+] Escaneando {s['code']} · {s['name']}...")
        artifacts = fetch_subject_artifacts(s["slug"])
        docs = parse_artifacts(artifacts, s)
        exams = [d for d in docs if d["category"] == "examenes"]

        total_docs += len(docs)
        total_exams += len(exams)

        print(f"    Total documentos: {len(docs)} | Exámenes/Controles detectados: {len(exams)}")
        for e in exams[:3]:
            prof_info = f" ({e['teacher']})" if e['teacher'] else ""
            print(f"      • {e['title']}{prof_info} - {e['downloads']} descargas")

        all_catalog["subjects"][s["code"]] = {
            "name": s["name"],
            "short": s["short"],
            "slug": s["slug"],
            "folder": s["folder"],
            "term": s["term"],
            "year": s["year"],
            "stats": {
                "total": len(docs),
                "exams": len(exams),
                "exercises": sum(1 for d in docs if d["category"] == "ejercicios"),
                "notes": sum(1 for d in docs if d["category"] == "apuntes")
            },
            "documents": docs
        }

        # Generar INDICE_WUOLAH.md en la carpeta local de la asignatura
        dest_folder = BASE_DIR / s["folder"]
        dest_folder.mkdir(parents=True, exist_ok=True)
        readme_path = dest_folder / "INDICE_WUOLAH.md"
        md_content = generate_subject_markdown(s, docs)
        with open(readme_path, "w", encoding="utf-8") as f:
            f.write(md_content)

        # Descarga automática de exámenes si se solicita y hay token
        if token and ("--descargar" in sys.argv or "--descargar-examenes" in sys.argv):
            exam_folder = dest_folder / "Examenes"
            exam_folder.mkdir(parents=True, exist_ok=True)
            for e in exams:
                for f in e["files"]:
                    safe_name = re.sub(r'[\\/*?:"<>|]', "_", f["title"])
                    if not safe_name.lower().endswith((".pdf", ".jpeg", ".jpg", ".png")):
                        safe_name += ".pdf"
                    target_file = exam_folder / safe_name
                    if not target_file.exists():
                        print(f"      ⬇️ Descargando examen: {safe_name}...")
                        ok, res = download_wuolah_file(f["id"], target_file, token)
                        if ok:
                            print(f"         [✓] Guardado en {target_file.name} ({res} bytes)")
                        else:
                            print(f"         [!] No se pudo descargar: {res}")

    # Guardar catálogo global
    CATALOGO_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(CATALOGO_FILE, "w", encoding="utf-8") as f:
        json.dump(all_catalog, f, indent=2, ensure_ascii=False)

    # Exportar archivo JS para la web app
    dist_wuolah_js = BASE_DIR / "Gestion_y_Herramientas" / "calendario_2026_2027" / "dist" / "wuolah-data.js"
    if dist_wuolah_js.parent.exists():
        with open(dist_wuolah_js, "w", encoding="utf-8") as f:
            f.write("window.CampusWuolah = " + json.dumps(all_catalog, indent=2, ensure_ascii=False) + ";\n")
        print(f"  Exportado datos web: {dist_wuolah_js.name}")

    print("\n" + "=" * 70)
    print(f"  RESUMEN: {total_docs} documentos procesados en 12 asignaturas.")
    print(f"  Exámenes y parciales identificados: {total_exams}.")
    print(f"  Catálogo guardado en: {CATALOGO_FILE.name}")
    print(f"  Índices markdown creados en las 12 carpetas Wuolah de Drive.")
    print("=" * 70)


if __name__ == "__main__":
    main()
