const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const http = require('http');
const { createMeeting } = require('../server/ponto');
const { createBridge } = require('../desktop/ponte');
const app = require('../desktop/encontro');
const { fake } = require('./fake-firebase');
const { boot } = require('./helpers');

const memory = () => { const m = new Map(); return { setting: (k) => m.get(k) || '', set: (k, v) => m.set(k, v) }; };
const until = async (fn) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 30)); } throw new Error('não aconteceu'); };
const firebase = { apiKey: 'k', projectId: 'demo' };

test('o servidor deixa o endereço cifrado e o app acha, também depois de religar', async (t) => {
  const f = await fake(t);
  process.env.FIRESTORE_EMULATOR_HOST = f.host;
  t.after(() => { delete process.env.FIRESTORE_EMULATOR_HOST; });
  const db = memory();
  const one = createMeeting({ db, firebase, authEmulator: f.host, storeEmulator: f.host });
  one.publish('https://um.trycloudflare.com');
  await until(() => one.state === 'ligado');
  const me = app.card(one.card(), one.id);
  assert.ok(me.doc);
  const first = await app.meet(me);
  assert.equal(first.url, 'https://um.trycloudflare.com/');
  assert.ok(!JSON.stringify([...f.docs]).includes('trycloudflare'));
  one.close();
  const two = createMeeting({ db, firebase, authEmulator: f.host, storeEmulator: f.host });
  assert.equal(two.id, one.id);
  two.publish('https://dois.trycloudflare.com');
  await until(() => two.state === 'ligado');
  assert.equal(f.docs.size, 1);
  assert.equal(f.users.size, 1);
  const second = await app.meet(me);
  assert.equal(second.url, 'https://dois.trycloudflare.com/');
  assert.ok(second.at >= first.at);
  two.close();

  // outro servidor não se passa por este, e sem a chave não dá pra ler
  const other = createMeeting({ db: memory(), firebase, authEmulator: f.host, storeEmulator: f.host });
  other.publish('https://falso.trycloudflare.com');
  await until(() => other.state === 'ligado');
  f.docs.set(me.doc, f.docs.get(other.card().doc));
  assert.equal(await app.meet(me), null);
  assert.equal(app.card({ ...other.card(), id: me.id }, me.id), null);
  other.close();
});

test('sem o banco no Firebase, o servidor continua tentando', async (t) => {
  const f = await fake(t);
  f.off = true;
  const err = t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  const m = createMeeting({ db: memory(), firebase, authEmulator: f.host, storeEmulator: f.host, wait: 40 });
  m.publish('https://um.trycloudflare.com');
  await until(() => m.state === 'erro');
  f.off = false;
  await until(() => m.state === 'ligado');
  assert.equal(err.mock.callCount(), 1);
  m.close();
});

test('a prova só vale pro endereço de quem pediu', async (t) => {
  const s = await boot(t);
  const { id } = await (await fetch(s.base + '/api/config')).json();
  assert.ok(await app.prove(s.base + '/', id));
  assert.ok(!(await app.prove(s.base + '/', 'a'.repeat(32))));
  // um site no meio, que repassa a pergunta pro Bismuto de verdade
  const relay = http.createServer(async (q, r) => { const x = await fetch(s.base + q.url); r.end(await x.text()); });
  await new Promise((ok) => relay.listen(0, '127.0.0.1', ok));
  t.after(() => { relay.close(); relay.closeAllConnections(); });
  assert.ok(!(await app.prove(`http://127.0.0.1:${relay.address().port}/`, id)));
  // o cartão é só de quem tem conta
  assert.equal((await fetch(s.base + '/api/ponto')).status, 401);
  const ana = await s.join('ana', s.app.firstInvite());
  const c = await ana.api('GET', 'ponto');
  assert.equal(app.card(c, id).by, 'Ana');
});

test('pela ponte a sessão continua a mesma quando o endereço muda', async (t) => {
  const s = await boot(t);
  const ana = await s.join('ana', s.app.firstInvite());
  const seen = [];
  let https = true;
  // faz o papel do túnel: repassa e diz que veio por https
  const tunnel = () => new Promise((ok) => {
    const x = http.createServer((q, r) => { seen.push(q.headers); const u = http.request(s.base + q.url, { method: q.method, headers: { ...q.headers, ...(https ? { 'x-forwarded-proto': 'https', origin: q.headers.origin && q.headers.origin.replace('http:', 'https:') } : {}) } }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }); q.pipe(u); });
    x.listen(0, '127.0.0.1', () => { t.after(() => { x.close(); x.closeAllConnections(); }); ok(`http://127.0.0.1:${x.address().port}/`); });
  });
  let downs = 0;
  const b = createBridge({ down: () => { downs++; } });
  const port = await b.start(0);
  t.after(() => b.close());
  const id = 'b'.repeat(32);
  const call = (method, p, cookie, body, host = `${id}.localhost:${port}`) => new Promise((ok, no) => {
    const q = http.request({ host: '127.0.0.1', port, method, path: p, headers: { host, origin: `http://${id}.localhost:${port}`, cookie, 'content-type': 'application/json' } }, async (r) => { let x = ''; for await (const c of r) x += c; ok({ status: r.statusCode, headers: r.headers, body: x }); });
    q.on('error', no);
    q.end(body && JSON.stringify(body));
  });
  b.set(id, await tunnel());
  const login = await call('POST', '/api/session', 'outra=1', { idToken: s.token('ana') });
  assert.equal(login.status, 200);
  const [cookie] = login.headers['set-cookie'];
  assert.match(cookie, /^bz=/);
  assert.doesNotMatch(cookie, /Secure/i);
  assert.equal(login.headers['strict-transport-security'], undefined);
  assert.equal(seen[0].cookie, undefined);
  const jar = cookie.split(';')[0];
  b.set(id, await tunnel());
  assert.equal((await call('GET', '/api/me', jar)).status, 200);
  https = false; // agora direto, sem túnel: o servidor usa outro nome de cookie
  b.set(id, s.base + '/');
  assert.equal(JSON.parse((await call('GET', '/api/me', jar)).body).handle, 'ana');
  assert.equal(ana.me.handle, 'ana');
  assert.equal((await call('GET', '/api/me', jar, null, `localhost:${port}`)).status, 404);
  assert.equal(downs, 0);
  b.set(id, 'http://127.0.0.1:1/');
  assert.equal((await call('GET', '/', jar)).status, 503);
  assert.equal(downs, 1);
});
