import json
import plistlib
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent


class FinderActionTests(unittest.TestCase):
    def generate(self, vault, output, language=None):
        command = [sys.executable, str(ROOT / 'scripts/finder-action.py'),
                   '--vault', vault, '--output', str(output)]
        if language is not None:
            command.extend(['--language', language])
        return subprocess.run(command, capture_output=True, text=True)

    def test_finder_service_and_version(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'Finder PDF.workflow'
            result = self.generate('Example Vault', output)
            self.assertEqual(result.returncode, 0, result.stderr)
            info = plistlib.loads((output / 'Contents/Info.plist').read_bytes())
            workflow = plistlib.loads((output / 'Contents/document.wflow').read_bytes())
            manifest = json.loads((ROOT / 'manifest.json').read_text())
            self.assertEqual(info['CFBundleShortVersionString'], manifest['version'])
            service = info['NSServices'][0]
            self.assertEqual(service['NSMenuItem']['default'], 'Export PDF with Obsidian')
            self.assertEqual(info['CFBundleDevelopmentRegion'], 'en')
            self.assertEqual(service['NSRequiredContext']['NSApplicationIdentifier'], 'com.apple.finder')
            self.assertEqual(service['NSSendFileTypes'], ['net.daringfireball.markdown'])
            self.assertEqual(workflow['workflowMetaData']['serviceApplicationBundleID'], 'com.apple.finder')
            self.assertEqual(len(workflow['actions']), 1)

    def test_changing_menu_language_preserves_the_export_request(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'Finder PDF.workflow'
            result = self.generate('Example Vault', output)
            self.assertEqual(result.returncode, 0, result.stderr)
            original = plistlib.loads((output / 'Contents/document.wflow').read_bytes())
            original_script = original['actions'][0]['action']['ActionParameters']['COMMAND_STRING']
            for language, label in [('zh', '用 Obsidian 导出 PDF'), ('en', 'Export PDF with Obsidian')]:
                result = self.generate('Example Vault', output, language)
                self.assertEqual(result.returncode, 0, result.stderr)
                info = plistlib.loads((output / 'Contents/Info.plist').read_bytes())
                workflow = plistlib.loads((output / 'Contents/document.wflow').read_bytes())
                self.assertEqual(info['NSServices'][0]['NSMenuItem']['default'], label)
                self.assertEqual(info['CFBundleDevelopmentRegion'], language)
                self.assertEqual(workflow['actions'][0]['action']['ActionParameters']['COMMAND_STRING'],
                                 original_script)
            self.assertEqual([path.name for path in Path(directory).iterdir()], ['Finder PDF.workflow'])

    def test_unsupported_language_does_not_create_files(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'Finder PDF.workflow'
            result = self.generate('Example Vault', output, 'fr')
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(output.exists())

    def test_vault_name_is_encoded_as_data(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'Finder PDF.workflow'
            vault = "中文 Vault ' & $(echo unsafe)"
            result = self.generate(vault, output)
            self.assertEqual(result.returncode, 0, result.stderr)
            workflow = plistlib.loads((output / 'Contents/document.wflow').read_bytes())
            params = workflow['actions'][0]['action']['ActionParameters']
            script = params['COMMAND_STRING']
            encoded_vault = quote(vault, safe='')
            self.assertIn(f'vault={encoded_vault}&source=${{encoded_file}}', script)
            self.assertIn(f'vault={encoded_vault}&source=${{encoded_file}}&cold=1', script)
            self.assertIn(f'vault={encoded_vault}&sources=${{encoded_list}}&cold=1', script)
            self.assertNotIn('$(echo unsafe)', script)
            self.assertIn('/usr/bin/pgrep -x Obsidian', script)
            self.assertIn('/usr/bin/open -g -j -a Obsidian', script)
            self.assertIn('/usr/bin/open -g -a Obsidian', script)
            self.assertEqual(params['source'], script)
            self.assertEqual(params['inputMethod'], 1)
            if sys.platform == 'darwin':
                syntax = subprocess.run(['/bin/zsh', '-n', '-c', script], capture_output=True, text=True)
                self.assertEqual(syntax.returncode, 0, syntax.stderr)

    def test_invalid_bundle_extension_does_not_create_files(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'incorrect.app'
            result = self.generate('Example Vault', output)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(output.exists())
