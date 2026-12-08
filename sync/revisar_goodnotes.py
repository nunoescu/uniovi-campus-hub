#!/usr/bin/env python3
"""
revisar_goodnotes.py - Sincronización automática de apuntes de Goodnotes
para el Grado en Física (UNIOVI).

Lee los PDFs exportados automáticamente por Goodnotes (Auto-Backup)
desde la carpeta sincronizada de Google Drive,
los clasifica en las 12 asignaturas oficiales manteniendo la estructura
de carpetas (PA, TG, Sesiones...), detecta modificaciones por fecha
y actualiza el catálogo y la web interactiva.
"""

import json
import os
import re
import shutil
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(os.environ.get("UNIOVI_BASE_DIR", str(Path.home() / "UniOvi")))
GDRIVE_ROOT = Path(os.environ.get("UNIOVI_GDRIVE_ROOT", str(Path.home() / "GoogleDrive")))
CATALOGO_FILE = BASE_DIR / "Gestion_y_Herramientas" / "sincronizacion_campus" / "catalogo_goodnotes.json"
WEB_DATA_FILE = BASE_DIR / "Gestion_y_Herramientas" / "calendario_2026_2027" / "dist" / "goodnotes-data.js"

SUBJECTS = [
    {
        "code": "01",
        "short": "AL",
        "name": "Álgebra Lineal",
        "folder": "2026-2027/Primer_cuatrimestre/01_Algebra_Lineal/Goodnotes",
        "aliases": ["algebra lineal", "algebra", "al"],
        "term": "first",
        "year": 1
    },
    {
        "code": "02",
        "short": "FE",
        "name": "Fundamentos de Electromagnetismo",
        "folder": "2026-2027/Primer_cuatrimestre/02_Fundamentos_de_Electromagnetismo/Goodnotes",
        "aliases": ["fundamentos de electromagnetismo", "fundamentos electromagnetismo", "electromagnetismo 1", "fe"],
        "term": "first",
        "year": 1
    },
    {
        "code": "03",
        "short": "FMFis",
        "name": "Fundamentos de Mecánica",
        "folder": "2026-2027/Primer_cuatrimestre/03_Fundamentos_de_Mecanica/Goodnotes",
        "aliases": ["fundamentos de mecanica", "fundamentos mecanica", "mecanica 1", "fmfis"],
        "term": "first",
        "year": 1
    },
    {
        "code": "04",
        "short": "EDAFI",
        "name": "Ecuaciones Diferenciales Aplicadas a la Física I",
        "folder": "2026-2027/Primer_cuatrimestre/04_Ecuaciones_Diferenciales_Aplicadas_a_la_Fisica_I/Goodnotes",
        "aliases": ["ecuaciones diferenciales aplicadas a la fisica i", "ecuaciones diferenciales aplicadas a la fisica 1", "ecuaciones diferenciales 1", "edafi", "edaf 1"],
        "term": "first",
        "year": 2
    },
    {
        "code": "05",
        "short": "MMI",
        "name": "Métodos Matemáticos I",
        "folder": "2026-2027/Primer_cuatrimestre/05_Metodos_Matematicos_I/Goodnotes",
        "aliases": ["metodos matematicos i", "metodos matematicos 1", "metodos matematicos", "mmi", "metodos 1"],
        "term": "first",
        "year": 2
    },
    {
        "code": "07",
        "short": "TRLF",
        "name": "Teoría de la Relatividad y Leyes Físicas",
        "folder": "2026-2027/Segundo_cuatrimestre/07_Teoria_de_la_Relatividad_y_Leyes_Fisicas/Goodnotes",
        "aliases": ["teoria de la relatividad y leyes fisicas", "relatividad y leyes fisicas", "relatividad", "trlf"],
        "term": "second",
        "year": 1
    },
    {
        "code": "08",
        "short": "FFM",
        "name": "Fundamentos de Física Moderna",
        "folder": "2026-2027/Segundo_cuatrimestre/08_Fundamentos_de_Fisica_Moderna/Goodnotes",
        "aliases": ["fundamentos de fisica moderna", "fundamentos fisica moderna", "fisica moderna", "ffm"],
        "term": "second",
        "year": 1
    },
    {
        "code": "09",
        "short": "EDAFII",
        "name": "Ecuaciones Diferenciales Aplicadas a la Física II",
        "folder": "2026-2027/Segundo_cuatrimestre/09_Ecuaciones_Diferenciales_Aplicadas_a_la_Fisica_II/Goodnotes",
        "aliases": ["ecuaciones diferenciales aplicadas a la fisica ii", "ecuaciones diferenciales aplicadas a la fisica 2", "ecuaciones diferenciales 2", "edafii", "edaf 2"],
        "term": "second",
        "year": 2
    },
    {
        "code": "10",
        "short": "QF",
        "name": "Física Cuántica",
        "folder": "2026-2027/Segundo_cuatrimestre/10_Fisica_Cuantica/Goodnotes",
        "aliases": ["fisica cuantica", "cuantica", "qf"],
        "term": "second",
        "year": 2
    },
    {
        "code": "11",
        "short": "MyO",
        "name": "Mecánica y Ondas",
        "folder": "2026-2027/Anual/11_Mecanica_y_Ondas/Goodnotes",
        "aliases": ["mecanica y ondas", "mecanicas y ondas", "mecanicas", "myo", "ondas"],
        "term": "annual",
        "year": 2
    },
    {
        "code": "12",
        "short": "EM",
        "name": "Electromagnetismo",
        "folder": "2026-2027/Anual/12_Electromagnetismo/Goodnotes",
        "aliases": ["electromagnetismo", "em", "electro"],
        "term": "annual",
        "year": 2
    },
    {
        "code": "13",
        "short": "Ter",
        "name": "Termodinámica",
        "folder": "2026-2027/Anual/13_Termodinamica/Goodnotes",
        "aliases": ["termodinamica", "termo", "ter"],
        "term": "annual",
        "year": 2
    }
]

def norm(text: str) -> str:
    s = unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode("utf-8").lower()
    return re.sub(r"[^a-z0-9]", "", s)

def find_subject_for_path(path_parts: list) -> tuple:
    for idx, part in enumerate(path_parts):
        np = norm(part)
        for sub in SUBJECTS:
            for alias in sub["aliases"]:
                if norm(alias) == np:
                    return sub, idx
    for idx, part in enumerate(path_parts):
        np = norm(part)
        for sub in SUBJECTS:
            for alias in sub["aliases"]:
                na = norm(alias)
                if (len(na) >= 4 and na in np) or (len(np) >= 4 and np in na):
                    return sub, idx
    return None, -1

def find_backup_roots():
    candidates = [
        GDRIVE_ROOT / "GoodNotes",
        GDRIVE_ROOT / "Goodnotes",
        BASE_DIR / "Goodnotes",
        BASE_DIR / "Goodnotes_Backup",
        BASE_DIR / "Goodnotes_Sync"
    ]
    roots = []
    for p in candidates:
        if p.exists() and p.is_dir():
            if not any(r.samefile(p) for r in roots):
                roots.append(p)
    return roots

def classify_category(rel_path: str) -> str:
    s = norm(rel_path)
    if "pa" in s or "practicadeaula" in s:
        return "PA"
    if "tg" in s or "tutoria" in s:
        return "TG"
    if "sesion" in s or "clase" in s or "teoria" in s or "apunte" in s:
        return "Sesiones"
    if "pl" in s or "lab" in s or "practica" in s:
        return "PL"
    return "General"

def scan_and_sync():
    now = datetime.now()
    print("=" * 70)
    print("  SINCRONIZACIÓN AUTOMÁTICA DE GOODNOTES · GRADO EN FÍSICA UNIOVI")
    print(f"  Fecha: {now.strftime('%d/%m/%Y %H:%M:%S')}")
    print("=" * 70)

    backup_roots = find_backup_roots()
    source_pdfs = []
    if backup_roots:
        print(f"[i] Carpetas de Auto-Backup detectadas en Google Drive: {[str(r.name) for r in backup_roots]}")
        for root in backup_roots:
            for p in root.rglob("*.pdf"):
                source_pdfs.append((root, p))
    else:
        print("[i] Esperando primera exportación de Goodnotes Auto-Backup en Google Drive.")
        print(f"    (Ubicaciones monitorizadas: 'Mi unidad/Goodnotes' o 'UniOvi/Goodnotes')")

    results_by_sub = {s["code"]: {
        "subject": s,
        "files": [],
        "stats": {"total": 0, "pa": 0, "tg": 0, "sesiones": 0, "otros": 0, "new": 0, "updated": 0}
    } for s in SUBJECTS}

    imported_count = 0
    updated_count = 0

    # 1. Procesar PDFs procedentes del Auto-Backup de Goodnotes
    for root, pdf_path in source_pdfs:
        rel_from_root = pdf_path.relative_to(root)
        parts = rel_from_root.parts
        matched_sub, sub_idx = find_subject_for_path(parts[:-1])

        if matched_sub:
            code = matched_sub["code"]
            filename = parts[-1]
            sub_parts = list(parts[sub_idx + 1:-1])
            cat = classify_category("/".join(sub_parts + [filename]))

            dest_folder = BASE_DIR / matched_sub["folder"] / Path(*sub_parts) if sub_parts else BASE_DIR / matched_sub["folder"]
            dest_folder.mkdir(parents=True, exist_ok=True)
            dest_file = dest_folder / filename

            status = "al_dia"
            src_mtime = pdf_path.stat().st_mtime
            src_size = pdf_path.stat().st_size

            if not dest_file.exists():
                shutil.copy2(pdf_path, dest_file)
                status = "nuevo"
                imported_count += 1
                print(f"[+] Nuevo apunte: {matched_sub['short']} → {Path(*sub_parts)}/{filename}")
            elif dest_file.stat().st_mtime < (src_mtime - 1) or dest_file.stat().st_size != src_size:
                shutil.copy2(pdf_path, dest_file)
                status = "modificado"
                updated_count += 1
                print(f"[~] Apunte actualizado: {matched_sub['short']} → {Path(*sub_parts)}/{filename}")

            subpath_str = str(Path(*sub_parts)) if sub_parts else "."
            rel_dest = str(dest_file.relative_to(BASE_DIR))
            entry = {
                "filename": filename,
                "category": cat,
                "subpath": subpath_str,
                "path": rel_dest,
                "sizeBytes": src_size,
                "modifiedAt": datetime.fromtimestamp(src_mtime).isoformat(),
                "status": status
            }
            results_by_sub[code]["files"].append(entry)

    # 2. Escanear también los archivos que ya existen en cada carpeta Goodnotes de Drive
    for sub in SUBJECTS:
        code = sub["code"]
        target_dir = BASE_DIR / sub["folder"]
        target_dir.mkdir(parents=True, exist_ok=True)

        existing_keys = {f["filename"] + "::" + f["subpath"] for f in results_by_sub[code]["files"]}
        for pdf in target_dir.rglob("*.pdf"):
            rel_inside = pdf.relative_to(target_dir)
            sub_parts = list(rel_inside.parts[:-1])
            subpath_str = str(Path(*sub_parts)) if sub_parts else "."
            key = pdf.name + "::" + subpath_str
            if key not in existing_keys:
                existing_keys.add(key)
                rel_path = str(pdf.relative_to(BASE_DIR))
                cat = classify_category("/".join(sub_parts + [pdf.name]))
                mtime = pdf.stat().st_mtime
                results_by_sub[code]["files"].append({
                    "filename": pdf.name,
                    "category": cat,
                    "subpath": subpath_str,
                    "path": rel_path,
                    "sizeBytes": pdf.stat().st_size,
                    "modifiedAt": datetime.fromtimestamp(mtime).isoformat(),
                    "status": "al_dia"
                })

        # Calcular estadísticas por asignatura
        files = results_by_sub[code]["files"]
        stats = results_by_sub[code]["stats"]
        stats["total"] = len(files)
        stats["pa"] = sum(1 for f in files if f["category"] == "PA")
        stats["tg"] = sum(1 for f in files if f["category"] == "TG")
        stats["sesiones"] = sum(1 for f in files if f["category"] == "Sesiones")
        stats["otros"] = stats["total"] - (stats["pa"] + stats["tg"] + stats["sesiones"])
        stats["new"] = sum(1 for f in files if f["status"] == "nuevo")
        stats["updated"] = sum(1 for f in files if f["status"] == "modificado")

        # Generar INDICE_GOODNOTES.md en cada asignatura
        generate_markdown_index(sub, files, stats)

    total_all_files = sum(s["stats"]["total"] for s in results_by_sub.values())

    # Generar catálogo JSON
    catalog_data = {
        "updatedAt": now.isoformat(),
        "totalFiles": total_all_files,
        "newFiles": imported_count,
        "updatedFiles": updated_count,
        "backupRoots": [str(r) for r in backup_roots],
        "subjects": {
            code: {
                "name": data["subject"]["name"],
                "short": data["subject"]["short"],
                "term": data["subject"]["term"],
                "year": data["subject"]["year"],
                "folder": data["subject"]["folder"],
                "stats": data["stats"],
                "files": sorted(data["files"], key=lambda x: x["modifiedAt"], reverse=True)
            }
            for code, data in results_by_sub.items()
        }
    }

    CATALOGO_FILE.parent.mkdir(parents=True, exist_ok=True)
    CATALOGO_FILE.write_text(json.dumps(catalog_data, indent=2, ensure_ascii=False), encoding="utf-8")

    # Exportar dist/goodnotes-data.js para Vercel
    js_content = f"window.CampusGoodnotes = {json.dumps(catalog_data, indent=2, ensure_ascii=False)};\n"
    WEB_DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    WEB_DATA_FILE.write_text(js_content, encoding="utf-8")

    print("\n" + "=" * 70)
    print(f"  RESUMEN GOODNOTES: {total_all_files} notas catalogadas en 12 asignaturas.")
    print(f"  Nuevos apuntes: {imported_count} | Actualizados: {updated_count}")
    print(f"  Catálogo guardado en: {CATALOGO_FILE.name}")
    print(f"  Exportado archivo web: {WEB_DATA_FILE.name}")
    print("=" * 70)
    return catalog_data

def generate_markdown_index(subject: dict, files: list, stats: dict):
    md_file = BASE_DIR / subject["folder"] / "INDICE_GOODNOTES.md"
    lines = [
        f"# 📓 Apuntes de Goodnotes · {subject['code']} · {subject['name']}",
        f"",
        f"> **Grado en Física (UNIOVI)** · Carpeta oficial sincronizada con Goodnotes (iPad & Mac)",
        f"> Última sincronización: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}",
        f"",
        f"### 📊 Resumen de notas",
        f"- **Total cuadernos / notas:** {stats['total']}",
        f"- **Prácticas de Aula (PA):** {stats['pa']}",
        f"- **Tutorías Grupales (TG):** {stats['tg']}",
        f"- **Sesiones y Teoría:** {stats['sesiones']}",
        f"",
        f"---",
        f""
    ]

    if not files:
        lines.append("*(Sin notas exportadas por el momento. Al exportar o activar el Auto-Backup en Goodnotes, se organizarán aquí automáticamente)*\n")
    else:
        # Agrupar por categoría
        cats = {}
        for f in sorted(files, key=lambda x: (x["category"], x["filename"])):
            cats.setdefault(f["category"], []).append(f)

        for cat, cfiles in cats.items():
            lines.append(f"### 📂 {cat} ({len(cfiles)})")
            lines.append("")
            for f in cfiles:
                subpath = f["subpath"]
                size_kb = round(f["sizeBytes"] / 1024, 1)
                lines.append(f"- 📄 **`{f['filename']}`** (`{subpath}`) · {size_kb} KB · *Modificado: {f['modifiedAt'][:10]}*")
            lines.append("")

    md_file.write_text("\n".join(lines), encoding="utf-8")

if __name__ == "__main__":
    scan_and_sync()
