import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const platformUrl = new URL('../src/platform.js', import.meta.url).href;
const patchUrl = new URL('../src/figma-patch.js', import.meta.url).href;

function inspectFixture(localAppData) {
  const script = `Object.defineProperty(process, 'platform', { value: 'win32' });
    const platform = await import(${JSON.stringify(platformUrl)});
    const patch = await import(${JSON.stringify(patchUrl)});
    console.log(JSON.stringify({ asar: platform.getAsarPath(), binary: platform.getFigmaBinaryPath(), command: platform.getFigmaCommand(9333), patched: patch.isPatched() }));`;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, LOCALAPPDATA: localAppData }, encoding: 'utf8', windowsHide: true
  }));
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'figma-windows-paths-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function app(root, version, { archive = true, binary = true } = {}) {
  const directory = join(root, 'Figma', 'app-' + version);
  mkdirSync(join(directory, 'resources'), { recursive: true });
  if (archive) writeFileSync(join(directory, 'resources', 'app.asar'), 'removeSwitch("remote-debugging-port")');
  if (binary) writeFileSync(join(directory, 'Figma.exe'), 'fixture');
  return directory;
}

test('Windows resolves the newest valid version numerically and detects its blocking switch', t => {
  const root = fixture(t);
  app(root, '126.9.16');
  const latest = app(root, '126.10.13');
  app(root, '126.11.0', { archive: false, binary: false });
  const result = inspectFixture(root);
  assert.equal(result.asar, join(latest, 'resources', 'app.asar'));
  assert.equal(result.binary, join(latest, 'Figma.exe'));
  assert.equal(result.command, '"' + join(latest, 'Figma.exe') + '" --remote-debugging-port=9333');
  assert.equal(result.patched, false);
});

test('Windows retains the launcher and legacy archive fallback', t => {
  const root = fixture(t);
  const directory = join(root, 'Figma');
  mkdirSync(join(directory, 'resources'), { recursive: true });
  writeFileSync(join(directory, 'Figma.exe'), 'fixture launcher');
  writeFileSync(join(directory, 'resources', 'app.asar'), 'removeSwitch("remote-debugXing-port")');
  const result = inspectFixture(root);
  assert.equal(result.binary, join(directory, 'Figma.exe'));
  assert.equal(result.asar, join(directory, 'resources', 'app.asar'));
  assert.equal(result.patched, true);
});
