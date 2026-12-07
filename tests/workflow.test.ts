import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUNDLE_IDENTIFIER,
  MENU_NAMES,
  buildShellScript,
  defaultMenuLanguage,
  encodeQueryValue,
  inspectInstalledWorkflows,
  installWorkflow,
  uninstallWorkflows,
  workflowPath,
} from '../src/workflow.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXED_UUIDS = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
] as const;

async function tempServices(t: { after(fn: () => Promise<void>): void }): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'finder-pdf-services-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('defaultMenuLanguage maps Chinese locales to zh and others to en', () => {
  assert.equal(defaultMenuLanguage('zh'), 'zh');
  assert.equal(defaultMenuLanguage('zh-CN'), 'zh');
  assert.equal(defaultMenuLanguage('zh_TW'), 'zh');
  assert.equal(defaultMenuLanguage('en'), 'en');
  assert.equal(defaultMenuLanguage('en-US'), 'en');
  assert.equal(defaultMenuLanguage('ja'), 'en');
});

test('installWorkflow creates valid plists matching scripts/finder-action.py', async t => {
  const servicesDir = await tempServices(t);
  const pyDir = await tempServices(t);
  const vault = "中文 Vault ' !()* & $(echo unsafe)";
  const manifest = JSON.parse(await readFile(join(ROOT, 'manifest.json'), 'utf8')) as { version: string };

  const installed = installWorkflow({
    vault,
    language: 'en',
    version: manifest.version,
    servicesDir,
    uuids: FIXED_UUIDS,
  });
  assert.equal(installed.path, workflowPath('en', servicesDir));
  assert.equal(installed.replaced, false);
  assert.deepEqual(installed.removedOtherLanguages, []);

  const pyOutput = join(pyDir, `${MENU_NAMES.en}.workflow`);
  execFileSync('python3', [
    join(ROOT, 'scripts/finder-action.py'),
    '--vault', vault,
    '--language', 'en',
    '--output', pyOutput,
  ]);

  const compareScript = `
import json, plistlib, sys
ts_dir, py_dir = sys.argv[1], sys.argv[2]
for name in ('Contents/Info.plist', 'Contents/document.wflow'):
    a = plistlib.loads(open(f'{ts_dir}/{name}', 'rb').read())
    b = plistlib.loads(open(f'{py_dir}/{name}', 'rb').read())
    if name.endswith('document.wflow'):
        for doc in (a, b):
            act = doc['actions'][0]['action']
            for k in ('InputUUID', 'OutputUUID', 'UUID'):
                act[k] = 'NORMALIZED'
    assert a == b, f'Mismatch in {name}:\\n{json.dumps(a, sort_keys=True)}\\n!=\\n{json.dumps(b, sort_keys=True)}'
`;
  execFileSync('python3', ['-c', compareScript, installed.path, pyOutput]);

  if (process.platform === 'darwin') {
    execFileSync('/usr/bin/plutil', ['-lint', '-s', join(installed.path, 'Contents/Info.plist')]);
    execFileSync('/usr/bin/plutil', ['-lint', '-s', join(installed.path, 'Contents/document.wflow')]);
    execFileSync('/bin/zsh', ['-n', '-c', buildShellScript(vault)]);
  }

  const inspection = inspectInstalledWorkflows(servicesDir);
  assert.equal(inspection.servicesDirUnsafe, false);
  assert.equal(inspection.entries.length, 1);
  assert.deepEqual(inspection.entries[0], {
    kind: 'owned',
    language: 'en',
    path: installed.path,
    version: manifest.version,
    region: 'en',
    vault,
    menuName: MENU_NAMES.en,
  });

  const script = buildShellScript(vault);
  assert.ok(script.includes(`vault=${encodeQueryValue(vault)}&source=\${encoded_file}`));
  assert.ok(script.includes(`vault=${encodeQueryValue(vault)}&sources=\${encoded_list}&cold=1`));
  assert.ok(!script.includes('$(echo unsafe)'));
});

test('installWorkflow updates in place and cleans up the other owned language entry', async t => {
  const servicesDir = await tempServices(t);
  const first = installWorkflow({ vault: 'vault-a', language: 'en', version: '0.2.2', servicesDir });
  assert.equal(first.replaced, false);

  const updated = installWorkflow({ vault: 'vault-b', language: 'en', version: '0.3.0', servicesDir });
  assert.equal(updated.replaced, true);
  assert.deepEqual(updated.removedOtherLanguages, []);

  const switched = installWorkflow({ vault: 'vault-b', language: 'zh', version: '0.3.0', servicesDir });
  assert.equal(switched.replaced, false);
  assert.deepEqual(switched.removedOtherLanguages, [workflowPath('en', servicesDir)]);
  assert.deepEqual(await readdir(servicesDir), [`${MENU_NAMES.zh}.workflow`]);

  const removed = uninstallWorkflows(servicesDir);
  assert.deepEqual(removed, [workflowPath('zh', servicesDir)]);
  assert.deepEqual(await readdir(servicesDir), []);
});

test('refuses to overwrite or remove unrelated workflows, files, and symlinks', async t => {
  const servicesDir = await tempServices(t);
  const foreignBundle = workflowPath('en', servicesDir);
  await mkdir(join(foreignBundle, 'Contents'), { recursive: true });
  await writeFile(
    join(foreignBundle, 'Contents/Info.plist'),
    '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.example.other</string></dict></plist>',
  );

  const inspection = inspectInstalledWorkflows(servicesDir);
  assert.deepEqual(inspection.entries, [{ kind: 'foreign', language: 'en', path: foreignBundle }]);

  assert.throws(() => installWorkflow({ vault: 'v1', language: 'en', version: '0.3.0', servicesDir }));

  // Installing the Chinese workflow must leave the foreign English bundle untouched.
  const zhResult = installWorkflow({ vault: 'v1', language: 'zh', version: '0.3.0', servicesDir });
  assert.deepEqual(zhResult.removedOtherLanguages, []);

  const removed = uninstallWorkflows(servicesDir);
  assert.deepEqual(removed, [workflowPath('zh', servicesDir)]);
  assert.ok(fs.existsSync(join(foreignBundle, 'Contents/Info.plist')));

  // A symlink at the Services directory itself must be rejected.
  const parent = await tempServices(t);
  const linkedServices = join(parent, 'Services');
  await symlink(servicesDir, linkedServices);
  assert.equal(inspectInstalledWorkflows(linkedServices).servicesDirUnsafe, true);
  assert.throws(() => installWorkflow({ vault: 'v1', language: 'en', version: '0.3.0', servicesDir: linkedServices }));
  assert.throws(() => uninstallWorkflows(linkedServices));

  // A symlink at the workflow path must be treated as foreign.
  const targetDir = await tempServices(t);
  const linkedBundle = workflowPath('zh', servicesDir);
  await symlink(targetDir, linkedBundle);
  assert.throws(() => installWorkflow({ vault: 'v1', language: 'zh', version: '0.3.0', servicesDir }));
  assert.equal(BUNDLE_IDENTIFIER, 'community.finder-pdf.quick-action');
});

test('restores previous owned workflow if replacement rename fails', async t => {
  const servicesDir = await tempServices(t);
  const target = workflowPath('en', servicesDir);
  installWorkflow({ vault: 'vault-old', language: 'en', version: '0.2.2', servicesDir });

  const originalRename = fs.renameSync;
  let calls = 0;
  t.mock.method(fs, 'renameSync', (from: fs.PathLike, to: fs.PathLike) => {
    calls++;
    if (calls === 2) throw Object.assign(new Error('Disk error'), { code: 'EIO' });
    return originalRename(from, to);
  });

  assert.throws(() => installWorkflow({ vault: 'vault-new', language: 'en', version: '0.3.0', servicesDir }));
  t.mock.restoreAll();

  const inspection = inspectInstalledWorkflows(servicesDir);
  assert.equal(inspection.entries.length, 1);
  assert.equal(inspection.entries[0].kind, 'owned');
  assert.equal(inspection.entries[0].version, '0.2.2');
  assert.equal(inspection.entries[0].vault, 'vault-old');
  assert.deepEqual(await readdir(servicesDir), [`${MENU_NAMES.en}.workflow`]);
  assert.equal(inspection.entries[0].path, target);
});

test('rejects empty or newline-containing vault identifiers', async t => {
  const servicesDir = await tempServices(t);
  for (const invalid of ['', '   ', 'vault\nline', 'vault\0null']) {
    assert.throws(() => installWorkflow({ vault: invalid, language: 'en', version: '0.3.0', servicesDir }));
  }
});
