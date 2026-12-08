import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import catalogo
from catalogo import ALLOWED
from servidor import Handler, PORT, TOKEN, resolve_document


class CatalogTests(unittest.TestCase):
    def test_scan_import_preserves_versions_and_excludes_chemistry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            base = root / '2026-2027/Primer_cuatrimestre/01_Algebra_Lineal'
            (base / '00_Informacion').mkdir(parents=True)
            (base / '01_Teoria').mkdir()
            (root / 'calendario_2026_2027/dist').mkdir(parents=True)
            stage = root / 'sincronizacion_campus/lotes'
            stage.mkdir(parents=True)
            original = b'%PDF-1.5\nold\n%%EOF'
            new = b'%PDF-1.5\nnew\n%%EOF'
            (base / '01_Teoria/Tema.pdf').write_bytes(original)
            manifest = base / '00_Informacion/inventario_campus.json'
            manifest.write_text(json.dumps({
                'subject': '01',
                'courseId': 2950,
                'resources': [{
                    'title': 'Tema',
                    'sourceUrl': 'https://www.campusvirtual.uniovi.es/mod/resource/view.php?id=1',
                    'localFile': '01_Teoria/Tema.pdf',
                    'targetFolder': '01_Teoria'
                }]
            }))
            sha = hashlib.sha256(new).hexdigest()
            (stage / (sha + '.pdf')).write_bytes(new)
            item = {
                'title': 'Tema',
                'sourceUrl': 'https://www.campusvirtual.uniovi.es/mod/resource/view.php?id=1',
                'courseId': 2950,
                'status': 'modificado',
                'sha256': sha,
                'extension': '.pdf'
            }
            (root / 'sincronizacion_campus/ultima_revision.json').write_text(
                json.dumps({'items': [item, dict(item, courseId=4043)]})
            )
            with patch.object(catalogo, 'ROOT', root):
                self.assertEqual(catalogo.import_scan(), 1)
                self.assertEqual(catalogo.import_scan(), 0)
            self.assertEqual((base / '01_Teoria/Tema.pdf').read_bytes(), original)
            row = json.loads(manifest.read_text())['resources'][0]
            self.assertEqual((base / row['localFile']).read_bytes(), new)
            self.assertEqual(row['previousLocalFiles'], ['01_Teoria/Tema.pdf'])

    def test_excluded_course_not_in_allowed(self):
        self.assertNotIn(4043, ALLOWED)
        self.assertGreater(len(ALLOWED), 0)

    def test_private_and_traversal_not_served(self):
        for path in [
            '../config.toml',
            '/etc/passwd',
            'sincronizacion_campus/catalogo.json',
            'sincronizacion_campus/ultima_revision.json',
            'Gestion_y_Herramientas/sincronizacion_campus/catalogo.json'
        ]:
            self.assertIsNone(resolve_document(path))

    def test_host_and_cross_site_guards(self):
        handler = object.__new__(Handler)
        for headers, expected in [
            ({'Host': f'127.0.0.1:{PORT}'}, True),
            ({'Host': 'evil.test'}, False),
            ({'Host': f'localhost:{PORT}', 'Sec-Fetch-Site': 'cross-site'}, False)
        ]:
            handler.headers = headers
            self.assertEqual(handler.trusted(), expected)

    def test_post_requires_session_and_origin(self):
        handler = object.__new__(Handler)
        handler.path = '/api/scan'
        statuses = []
        handler.send = lambda status, data: statuses.append(status)
        for headers in [
            {'Host': f'127.0.0.1:{PORT}'},
            {'Host': f'127.0.0.1:{PORT}', 'X-Campus-Token': TOKEN, 'Origin': 'https://evil.test'}
        ]:
            handler.headers = headers
            handler.do_POST()
        self.assertEqual(statuses, [403, 403])


if __name__ == '__main__':
    unittest.main()
