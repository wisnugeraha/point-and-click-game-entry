// Takes the game's screenshots through the system Chromium's DevTools protocol: serves this
// directory, loads each ?shot= scene from shots.json, waits for the game's own __shotReady
// flag, and saves a JPEG under screenshots/. The shots stage the real world and paint it
// with the real renderer, so every screenshot is a render of the game's own code.
// Run from the entry root:  node tools/shots.mjs
//
// Uses only the Node 24 standard library (global fetch + WebSocket) and the system Chromium
// at /opt/meta-chromium/chrome, driven over CDP — the binary's one-shot --screenshot flag
// does not produce a file in this environment, so CDP is the working route.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
const CHROME = '/opt/meta-chromium/chrome';
const DOMAINS = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const CDP_PORT = 9222;

const sha = execFileSync('sha256sum', [DOMAINS], { encoding: 'utf8' }).split(' ')[0];

mkdirSync(join(here, 'screenshots'), { recursive: true });
// This Chromium has no network in this environment, so the shots load the game from
// file:// with --allow-file-access-from-files (the game itself makes no network request).
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-proxy-server',
  '--allow-file-access-from-files',
  '--user-data-dir=/tmp/chrome-shots-profile',
  `--hatch-webgl-allowed-domains-file=${DOMAINS}`,
  `--hatch-webgl-allowed-domains-sha256=${sha}`,
  `--remote-debugging-port=${CDP_PORT}`,
  'about:blank',
], { stdio: 'ignore' });

// Wait for the DevTools endpoint to answer.
let version = null;
for (let i = 0; i < 30 && !version; i += 1) {
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
    if (res.ok) version = await res.json();
  } catch { /* not up yet */ }
  if (!version) await new Promise((r) => setTimeout(r, 500));
}
if (!version) throw new Error('Chromium DevTools endpoint never came up');

async function cdpCall(ws, id, method, params = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`CDP timeout on ${method}`)), 30000);
    const onMessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id === id) {
        clearTimeout(timer);
        ws.removeEventListener('message', onMessage);
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', onMessage);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function shoot(url, outPng) {
  const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  let id = 0;
  try {
    await cdpCall(ws, ++id, 'Page.enable');
    await cdpCall(ws, ++id, 'Runtime.enable');
    await cdpCall(ws, ++id, 'Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
    });
    await cdpCall(ws, ++id, 'Page.navigate', { url });
    // Wait for the game's own ready flag (it paints the staged scene twice first).
    let ready = false;
    for (let i = 0; i < 40 && !ready; i += 1) {
      const res = await cdpCall(ws, ++id, 'Runtime.evaluate', { expression: 'window.__shotReady === true' });
      ready = res.result && res.result.value === true;
      if (!ready) await new Promise((r) => setTimeout(r, 250));
    }
    if (!ready) throw new Error(`shot never became ready: ${url}`);
    const shot = await cdpCall(ws, ++id, 'Page.captureScreenshot', { format: 'png' });
    writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
  } finally {
    ws.close();
    await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`).catch(() => {});
  }
}

try {
  for (const shot of shots) {
    const png = join(here, 'screenshots', `.${shot.name}.png`);
    const url = `file://${join(here, 'game', 'index.html')}${shot.query}`;
    await shoot(url, png);
    // Convert to JPEG (quality 82) and drop the PNG: screenshots must stay under 256 KiB.
    execFileSync('python3', ['-c',
      'import sys; from PIL import Image; '
      + `Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], "JPEG", quality=82)`,
      png, join(here, 'screenshots', shot.name),
    ], { stdio: 'pipe' });
    unlinkSync(png);
    console.log(`shot ${shot.name} <- ${shot.query}`);
  }
} finally {
  chrome.kill();
}
let bad = false;
for (const shot of shots) {
  const path = join(here, 'screenshots', shot.name);
  if (!existsSync(path)) {
    console.error(`missing ${shot.name}`);
    bad = true;
  }
}
if (bad) process.exitCode = 1;
else console.log('done.');
