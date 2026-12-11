import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8');
const launcher = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];

function createLauncher(callMain = () => {}) {
  const listeners = {};
  const canvas = {
    focusCount: 0,
    listeners: {},
    addEventListener(event, callback) {
      this.listeners[event] = callback;
    },
    focus() {
      this.focusCount += 1;
    },
  };
  const status = { hidden: false, textContent: 'Chargement de DOOM…' };
  const document = {
    getElementById(id) {
      return { canvas, status }[id];
    },
  };
  const window = {
    addEventListener(event, callback) {
      listeners[event] = callback;
    },
  };
  const context = {
    callMain,
    console,
    document,
    window,
  };

  vm.runInNewContext(launcher, context);

  return { canvas, context, listeners, status };
}

test('starts DOOM automatically once the runtime is initialized', () => {
  assert.ok(launcher, 'inline launcher script exists');
  assert.doesNotMatch(html, /<button\b|Démarrer DOOM avec le son/);
  const calls = [];
  const { canvas, context, status } = createLauncher((args) => calls.push(args));

  context.Module.onRuntimeInitialized();
  context.Module.onRuntimeInitialized();

  assert.equal(calls.length, 1);
  assert.deepEqual(Array.from(calls[0]), [
    '-iwad', 'doom1.wad', '-window', '-nogui', '-config', 'default.cfg',
    '-servername', 'doomflare', '-nodes', '4',
  ]);
  assert.equal(canvas.focusCount, 1);
  assert.equal(status.hidden, true);
});

test('preloads the WAD and config, and hides the Running status', () => {
  assert.match(html, /#status\[hidden\]\s*\{\s*display:\s*none;/);
  const preloaded = [];
  const { context, status } = createLauncher();
  context.Module.FS = {
    createPreloadedFile(...args) {
      preloaded.push(args);
    },
  };

  context.Module.preRun();
  context.Module.onRuntimeInitialized();
  context.Module.setStatus('Running...');

  assert.deepEqual(preloaded, [
    ['', 'doom1.wad', 'doom1.wad', true, true],
    ['', 'default.cfg', 'default.cfg', true, true],
  ]);
  assert.equal(status.hidden, true);
  assert.notEqual(status.textContent, 'Running...');
});

test('shows launch and runtime errors', () => {
  const failedLaunch = createLauncher(() => {
    throw new Error('callMain failed');
  });
  failedLaunch.context.Module.onRuntimeInitialized();
  assert.equal(failedLaunch.status.hidden, false);
  assert.match(failedLaunch.status.textContent, /callMain failed/);

  const failedRuntime = createLauncher();
  failedRuntime.context.Module.onAbort('WASM failed');
  assert.equal(failedRuntime.status.hidden, false);
  assert.match(failedRuntime.status.textContent, /WASM failed/);
});