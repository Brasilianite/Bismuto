const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { boot } = require('./helpers');

const WEB = path.join(__dirname, '..', 'web');
const wasm = fs.readFileSync(path.join(WEB, 'vendor', 'rnnoise.wasm'));
/** O processador da supressão forte, fora do navegador. */
function net() {
  let Class;
  const said = [];
  class Base { port = { postMessage: (m) => said.push(m) }; }
  vm.runInNewContext(fs.readFileSync(path.join(WEB, 'js', 'noise-worklet.js'), 'utf8'), { WebAssembly, Float32Array, Date, Error, AudioWorkletProcessor: Base, registerProcessor: (_n, c) => { Class = c; } });
  const p = new Class({ processorOptions: { wasm } });
  const run = (x) => { const o = new Float32Array(x.length); for (let i = 0; i + 128 <= x.length; i += 128) p.process([[x.subarray(i, i + 128)]], [[o.subarray(i, i + 128)]]); return o; };
  return { p, run, said };
}
const db = (x) => 10 * Math.log10(x.reduce((a, v) => a + v * v, 0) / x.length + 1e-12);

test('a supressão forte tira um chiado alto, mesmo quando ele começa de repente', () => {
  const { p, run, said } = net();
  assert.deepEqual(said, ['ready']);
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const x = new Float32Array(48000 * 6).map((_, i) => (i < 48000 ? 0 : (rnd() * 2 - 1) * 0.3));
  const y = run(x);
  assert.ok(y.every(Number.isFinite));
  assert.ok(db(y.subarray(48000 * 3)) < db(x.subarray(48000 * 3)) - 20, `${db(x.subarray(48000 * 3))} -> ${db(y.subarray(48000 * 3))}`);
  assert.equal(p.process([[]], [[new Float32Array(128)]]), true, 'sem microfone, continua de pé');
  p.port.onmessage();
  assert.equal(p.process([[]], [[new Float32Array(128)]]), false, 'fechou: o navegador pode soltar');
});

test('o servidor entrega a rede e deixa ela rodar', async (t) => {
  const { base } = await boot(t);
  const r = await fetch(base + '/vendor/rnnoise.wasm');
  assert.equal(r.headers.get('content-type'), 'application/wasm');
  assert.equal((await r.arrayBuffer()).byteLength, wasm.length);
  assert.match((await fetch(base + '/')).headers.get('content-security-policy'), /script-src [^;]*'wasm-unsafe-eval'/);
});
