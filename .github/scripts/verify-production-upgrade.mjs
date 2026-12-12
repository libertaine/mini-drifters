// Production upgrade smoke. The hosted verifier supplies its audited launcher and disposable HOME.
// Use Chromium's local diagnostic pipe only. No TCP listener, injected preload or sandbox changes.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [exe, phase, root] = process.argv.slice(2);
assert.ok(process.env.RUNNER_ENVIRONMENT === 'github-hosted' && process.getuid() !== 0);
assert.equal(process.env.HOME, join(root, 'Runtime Home'));
assert.ok(['old', 'new'].includes(phase));
const cli = (...args) => execFileSync(exe, args, { encoding: 'utf8', timeout: 30000 });
const version = phase === 'old' ? '0.12.0' : '0.13.0';
assert.ok(cli('--version').startsWith('Mini Drifters v' + version + ' ('));
// Seven synthetic save keys exported by the published v0.12.0 app payload.
// Includes a scripted three-lap Original run, reference ghost and active Sport Tour.
const fixture = new URL('./production-v012.json', import.meta.url);

async function launch(test) {
  const app = spawn(exe, ['--windowed', '--size=1280x800', '--remote-debugging-pipe'],
    { stdio: ['ignore', 'inherit', 'inherit', 'pipe', 'pipe'] });
  const exited = once(app, 'exit');
  const pending = new Map();
  let seq = 0, data = '';
  app.stdio[4].setEncoding('utf8').on('data', chunk => {
    data += chunk;
    while (data.includes('\0')) {
      const end = data.indexOf('\0');
      const reply = JSON.parse(data.slice(0, end));
      data = data.slice(end + 1);
      pending.get(reply.id)?.(reply);
      pending.delete(reply.id);
    }
  });
  function send(method, params = {}, sessionId) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, msg => msg.error ? reject(Error(msg.error.message)) : resolve(msg.result));
      app.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }
  try {
    let page;
    for (let i = 0; i < 150 && !page; i++) {
      await delay(100);
      const result = await send('Target.getTargets');
      page = result.targetInfos.find(t => t.type === 'page' && t.url === 'app://mini-drifters/index.html');
    }
    assert.ok(page, 'production gameplay target');
    const { sessionId } = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    for (let i = 0; i < 100 && !(await evaluate('!!window.__miniDrifters')); i++) await delay(100);
    assert.deepEqual(await evaluate(`[location.origin, document.querySelector('.release-version').textContent,
      typeof window.require, typeof window.process, !!window.__miniDrifters]`),
    ['app://mini-drifters', 'v' + version, 'undefined', 'undefined', true]);
    await test(evaluate);
    if (phase === 'old') app.kill('SIGTERM');
    else await evaluate(`setTimeout(() => document.querySelector('#ctrl-confirm-accept').click(), 100); true`);
    assert.deepEqual(await exited, [0, null]);
  } finally {
    if (app.exitCode === null && !app.signalCode) app.kill();
  }
}

const check = `(async () => {
  const hook = window.__miniDrifters;
  const { medalFor } = await import('/src/medals.js');
  const { challengeById } = await import('/src/gymkhana.js');
  const { isTourUnlockedForVehicle } = await import('/src/session-config.js');
  const result = JSON.parse(localStorage['mini-drifters-gymkhana-v1']).challenges['precision-180'].revised['precision-180-1'];
  document.querySelector('#tour-open').click();
  const active = hook.tour().state?.status === 'active';
  document.querySelector('#tour-back').click();
  const p = hook.presentation();
  const a = document.createElement('a');
  a.href = 'https://example.invalid/'; document.body.append(a); a.click(); a.remove();
  await new Promise(resolve => setTimeout(resolve, 150));
  return [hook.selectedVehicle(),hook.selectedHandling(),hook.audio().station,active,
    medalFor(challengeById('precision-180'),'revised',result.best),
    ['muscle','roadster','street','sport'].every(id => isTourUnlockedForVehicle(id)),
    p.profile,p.camera,p.controllerStyle,localStorage.getItem('mini-drifters-presentation-v1'),
    location.href, Object.keys(window.miniDriftersStandalone)];
})()`;

const cancel = `(async () => {
  const pad = { index:0,id:'Test Pad',connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0})) };
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  const wait = async () => { for (let i=0;i<8;i++) await new Promise(requestAnimationFrame); };
  const press = async i => {
    pad.buttons[i]={pressed:true,value:1};await wait();
    pad.buttons[i]={pressed:false,value:0};await wait();
  };
  await wait();
  document.querySelector('#title-exit-game').click();
  await wait();
  const first = document.activeElement.id;
  await press(1);
  const back = document.activeElement.id;
  document.querySelector('#title-exit-game').click();
  return [first,back,document.activeElement.id];
})()`;

function exportKeys(name) {
  const file = join(root, name + '.json');
  cli('--export-saves=' + file);
  const bundle = JSON.parse(readFileSync(file));
  assert.equal(bundle.gameVersion, version);
  assert.equal(bundle.origin, 'app://mini-drifters');
  for (const [key, value] of Object.entries(bundle.keys)) {
    console.log(name, key, createHash('sha256').update(value).digest('hex'));
  }
  return bundle.keys;
}

if (phase === 'old') {
  cli('--import-saves=' + fileURLToPath(fixture));
  await launch(async evaluate => {
    assert.equal(await evaluate("window.__miniDrifters.selectedVehicle()"), 'sport');
  });
  const keys = exportKeys('before');
  assert.deepEqual(keys, JSON.parse(readFileSync(fixture)).keys);
  for (const suffix of ['vehicle','handling','audio','records-v3','ghosts-v1','tour-sport-v1','gymkhana-v1']) {
    assert.ok(keys['mini-drifters-' + suffix], suffix);
  }
  assert.ok(keys['mini-drifters-ghosts-v1'].length > 100);
} else {
  const before = JSON.parse(readFileSync(join(root, 'before.json'))).keys;
  assert.deepEqual(exportKeys('after'), before);
  for (let i = 0; i < 2; i++) {
    await launch(async evaluate => {
      const state = await evaluate(check);
      console.log('Upgraded state', i, state);
      assert.deepEqual(state, ['sport','revised','synth-fm',true,'silver',true,'auto','dynamic',
        'native-console',null,'app://mini-drifters/index.html',['requestExit']]);
      assert.deepEqual(await evaluate(cancel), ['ctrl-confirm-cancel','title-exit-game','ctrl-confirm-cancel']);
    });
  }
  assert.deepEqual(exportKeys('relaunch'), before);
  const profile = '--user-data-dir=' + join(root, 'portable');
  cli(profile, '--import-saves=' + join(root, 'before.json'));
  cli(profile, '--export-saves=' + join(root, 'imported.json'));
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'imported.json'))).keys, before);
}
console.log('PRODUCTION_RUNTIME_PASS', version);
