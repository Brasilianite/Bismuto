const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const setup = require('../desktop/instalar');
const { isOwn, isHouse } = require('../desktop/servidor');
const { loadConfig } = require('../server/config');

const CODE = `import { initializeApp } from "firebase/app";
// apiKey: explicação
const firebaseConfig = {
  apiKey: "AIzaSyTESTE-teste_0123456789",
  authDomain: "meu-bismuto.firebaseapp.com",
  projectId: "meu-bismuto",
  storageBucket: "meu-bismuto.firebasestorage.app",
  messagingSenderId: "123",
  appId: "1:123:web:abc"
};`;
const FIRE = { apiKey: 'AIzaSyTESTE-teste_0123456789', authDomain: 'meu-bismuto.firebaseapp.com', projectId: 'meu-bismuto', appId: '1:123:web:abc' };
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-guia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const real = globalThis.fetch;
/** O Firebase de mentira responde isto. */
function answer(t, status, message, details) {
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async () => new Response(JSON.stringify(status === 200 ? {} : { error: { message, details } }), { status });
}

test('acha os dados do Firebase no código colado', () => {
  assert.deepEqual(setup.parse(CODE), FIRE);
  assert.deepEqual(setup.parse(JSON.stringify(FIRE)), FIRE);
  assert.throws(() => setup.parse('oi'), /Não achei/);
  assert.throws(() => setup.parse(CODE.replace(/.*appId.*/, '')), /Faltou appId/);
  assert.throws(() => setup.parse(CODE.replace('"meu-bismuto",', '"../outro",')), /Faltou projectId/);
});
test('as conferências do Firebase dizem o que falta', async (t) => {
  const says = async (fn, re, ...r) => { answer(t, ...r); await (re ? assert.rejects(fn(FIRE), re) : fn(FIRE)); };
  await says(setup.checkKey, null, 200);
  await says(setup.checkKey, null, 400, 'CONFIGURATION_NOT_FOUND');
  await says(setup.checkKey, /apiKey/, 400, 'API key not valid. Please pass a valid API key.');
  await says(setup.checkLogin, null, 400, 'INVALID_LOGIN_CREDENTIALS');
  await says(setup.checkLogin, /Vamos começar/, 400, 'CONFIGURATION_NOT_FOUND');
  await says(setup.checkLogin, /E-mail\/senha/, 400, 'OPERATION_NOT_ALLOWED');
  await says(setup.checkStore, null, 404, 'Document "projects/x" not found.');
  await says(setup.checkStore, /banco\. Crie/, 404, 'The database (default) does not exist');
  await says(setup.checkStore, /banco\. Crie/, 403, 'Cloud Firestore API has not been used', [{ reason: 'SERVICE_DISABLED' }]);
  await says(setup.checkStore, /regras/, 403, 'Missing or insufficient permissions.');
});
test('a pasta nova nunca é uma que já tem coisa, e o servidor lê a configuração dela', async (t) => {
  const home = temp(t);
  const first = path.join(home, 'Bismuto');
  assert.equal(setup.newDir(home), first);
  fs.mkdirSync(first);
  assert.equal(setup.newDir(home), first);
  fs.writeFileSync(path.join(first, 'foto.txt'), 'minha');
  const dir = setup.newDir(home);
  assert.equal(dir, path.join(home, 'Bismuto 2'));

  await setup.write(dir, FIRE);
  assert.ok(isOwn(dir) && isHouse(dir));
  assert.ok(!isOwn(first) && !isOwn(path.join(__dirname, '..')));
  assert.equal(setup.findOwn(home), ''); // ainda sem dados
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data', 'bismuto.db'), '');
  assert.equal(setup.findOwn(home), dir);

  const c = loadConfig({ BISMUTO_HOME: dir });
  assert.deepEqual(c.firebase, FIRE);
  assert.equal(c.dataDir, path.join(dir, 'data'));
  assert.equal(c.backupDir, path.join(dir, 'backup'));
  assert.equal(c.tunnel.quick, true);
});
test('gravar de novo troca só o Firebase', async (t) => {
  const dir = temp(t);
  const file = path.join(dir, 'bismuto.config.json');
  fs.writeFileSync(file, JSON.stringify({ port: 9001, url: 'https://x.test', tunnel: { token: 'abc' }, firebase: { apiKey: 'velha' } }));
  await setup.write(dir, FIRE);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { port: 9001, url: 'https://x.test', tunnel: { token: 'abc' }, firebase: FIRE });
});
test('o programa do túnel só é usado se for igual ao original', async (t) => {
  const dir = temp(t);
  const body = crypto.randomBytes(200000);
  const server = http.createServer((_q, s) => { s.writeHead(200, { 'Content-Length': body.length }); s.end(body); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const from = { version: '2.0.0', url: `http://127.0.0.1:${server.address().port}/`, sha256: crypto.createHash('sha256').update(body).digest('hex') };
  const find = async () => '';

  await assert.rejects(setup.getTunnel({ dir, find, from: { ...from, sha256: '0'.repeat(64) } }), /diferente do original/);
  assert.deepEqual(fs.readdirSync(dir), []);

  const seen = [];
  fs.writeFileSync(path.join(dir, 'cloudflared-1.0.0.exe'), 'velho');
  const exe = await setup.getTunnel({ dir, find, from, onProgress: (n) => seen.push(n) });
  assert.deepEqual(fs.readFileSync(exe), body);
  assert.deepEqual(fs.readdirSync(dir), ['cloudflared-2.0.0.exe']);
  assert.equal(seen.at(-1), 1);

  server.close(); server.closeAllConnections();
  assert.equal(await setup.getTunnel({ dir, find, from }), exe); // já tem: não baixa
  assert.equal(await setup.getTunnel({ dir, find, from: { ...from, version: '3.0.0' } }), exe); // sem internet, a de antes serve
  assert.equal(await setup.getTunnel({ dir, find: async () => 'C:/meu/cloudflared.exe', from }), 'C:/meu/cloudflared.exe');
});
