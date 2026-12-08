import json
from pathlib import Path
import tempfile
import unittest
import zipfile
from importar_lotes import run, normal


class ImportTests(unittest.TestCase):
    def test_dotted_date_in_title(self):
        self.assertEqual(normal('1. Números Complejos (10.09.2026)'), normal('1. Números Complejos (10.09.2026).pdf'))

    def test_excluded_chemistry_course(self):
        data = json.loads(self.manifest.read_text())
        data['courseId'] = 4043
        self.manifest.write_text(json.dumps(data))
        self.assertTrue(run(self.root, [self.source], True)[0].startswith('SIN IDENTIFICAR'))
        self.assertTrue(self.source.exists())
        self.assertEqual(list((self.base / '04_Evaluacion').iterdir()), [])

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.base = self.root / '2026-2027/Primer_cuatrimestre/03_Mecanica'
        (self.base / '00_Informacion').mkdir(parents=True)
        (self.base / '04_Evaluacion').mkdir()
        self.manifest = self.base / '00_Informacion/inventario_campus.json'
        self.manifest.write_text(json.dumps({'subject': '03', 'downloadedCount': 0, 'resources': [
            {'title': 'Examen enero 2016.pdf', 'sourceUrl': 'https://example.test/1',
             'targetFolder': '04_Evaluacion', 'status': 'pendiente_descarga_verificada', 'localFile': None}]}))
        self.source = self.root / 'Examen enero 2016.pdf'
        self.content = b'%PDF-1.5\nfixture\n%%EOF'
        self.source.write_bytes(self.content)

    def test_preview_move_and_duplicate(self):
        self.assertTrue(run(self.root, [self.source])[0].startswith('PREVISTO'))
        self.assertTrue(self.source.exists())
        run(self.root, [self.source], True)
        self.assertFalse(self.source.exists())
        self.assertEqual(json.loads(self.manifest.read_text())['downloadedCount'], 1)
        self.source.write_bytes(self.content)
        self.assertTrue(run(self.root, [self.source], True)[0].startswith('YA EXISTE'))
        self.assertTrue(self.source.exists())
        self.assertEqual(len(list((self.base / '04_Evaluacion').iterdir())), 1)

    def test_source_already_at_destination_is_preserved(self):
        target = self.base / '04_Evaluacion' / self.source.name
        target.write_bytes(self.content)
        run(self.root, [target], True)
        self.assertEqual(target.read_bytes(), self.content)
        self.assertEqual(json.loads(self.manifest.read_text())['downloadedCount'], 1)

    def test_different_version_preserves_original(self):
        run(self.root, [self.source], True)
        self.source.write_bytes(self.content + b'\nnew version')
        run(self.root, [self.source], True)
        self.assertEqual(len(list((self.base / '04_Evaluacion').iterdir())), 2)
        self.assertEqual((self.base / '04_Evaluacion/Examen enero 2016.pdf').read_bytes(), self.content)

    def test_zip_retained_and_paths_validated_before_import(self):
        archive = self.root / 'lote.zip'
        with zipfile.ZipFile(archive, 'w') as out:
            out.writestr('examenes/Examen enero 2016.pdf', self.content)
        run(self.root, [archive], True)
        self.assertTrue(archive.exists())
        with zipfile.ZipFile(archive, 'w') as out:
            out.writestr('../Examen enero 2016.pdf', self.content)
        self.assertTrue(run(self.root, [archive], True)[0].startswith('ZIP NO COMPLETADO'))

    def test_unknown_invalid_and_symlink_not_imported(self):
        self.source.write_text('<html>login</html>')
        self.assertTrue(run(self.root, [self.source], True)[0].startswith('FORMATO NO VÁLIDO'))
        unknown = self.root / 'desconocido.pdf'
        unknown.write_bytes(self.content)
        self.assertTrue(run(self.root, [unknown], True)[0].startswith('SIN IDENTIFICAR'))
        link = self.root / 'enlace.pdf'
        link.symlink_to(unknown)
        self.assertEqual(run(self.root, [link], True), [])
        self.assertEqual(list((self.base / '04_Evaluacion').iterdir()), [])


if __name__ == '__main__':
    unittest.main()
