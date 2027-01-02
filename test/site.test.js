const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { createMeeting, sitePass } = require('../server/ponto');
const { fake } = require('./fake-firebase');
const { boot } = require('./helpers');

const until = async (fn) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 30)); } throw new Error('não aconteceu'); };
const HOST = 'bismuto.pages.dev';
/** A ponte do site, montada como em tools/conta.js. */
async function site(t, card) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-site-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, '..', 'conta', 'ponte.js'), path.join(dir, 'index.mjs'));
  fs.writeFileSync(path.join(dir, 'index.mjs'), fs.readFileSync(path.join(dir, 'index.mjs'), 'utf8').replace('./cartao.js', './cartao.mjs'));
  fs.writeFileSync(path.join(dir, 'cartao.mjs'), `export default ${JSON.stringify(card)};`);
  const w = (await import(pathToFileURL(path.join(dir, 'index.mjs')))).default;
  const env = { ASSETS: { fetch: async (u) => new Response('arquivo ' + new URL(u).pathname) } };
  return (p, init = {}) => w.fetch(new Request(`https://${HOST}${p}`, { ...init, headers: { 'cf-connecting-ip': '203.0.113.7', ...init.headers } }), env);
}

test('o endereço fixo leva pro servidor, e continua quando o túnel muda', async (t) => {
  const f = await fake(t);
  process.env.FIRESTORE_EMULATOR_HOST = f.host;
  t.after(() => { delete process.env.FIRESTORE_EMULATOR_HOST; });
  const { app, base, token, client } = await boot(t);
  // o servidor de teste não abre túnel: um ponto de encontro com a mesma identidade publica o endereço dele
  const point = createMeeting({ db: app.db, firebase: { apiKey: 'k', projectId: 'demo' }, authEmulator: f.host, storeEmulator: f.host });
  t.after(() => point.close());
  // o primeiro endereço é um repassador, que depois cai: como um túnel
  const tunnel = http.createServer((q, r) => q.pipe(http.request(base + q.url, { method: q.method, headers: q.headers }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); })));
  await new Promise((ok) => tunnel.listen(0, '127.0.0.1', ok));
  point.publish(`http://127.0.0.1:${tunnel.address().port}`);
  await until(() => point.state === 'ligado');
  const me = JSON.parse(app.db.setting('ponto'));
  const card = { ...point.card(), pass: sitePass(me), host: HOST, csp: "default-src 'none'", store: 'http://' + f.host };
  const go = await site(t, card);

  const cfg = await (await go('/api/config')).json();
  assert.equal(cfg.id, point.id);
  assert.equal(cfg.at, `https://${HOST}`);
  const front = await (await go('/convite/abc', { headers: { accept: 'text/html' } })).text();
  assert.ok(front.includes(`content="https://${HOST}/images/cartao.jpg"`), 'o cartão do link leva a foto com o endereço inteiro');
  assert.equal(await (await go('/images/cartao.jpg')).text(), 'arquivo /images/cartao.jpg'); // esta sai do próprio site
  assert.equal((await fetch(base + '/images/cartao.jpg')).headers.get('content-type'), 'image/jpeg');
  const invite = app.firstInvite();
  const r = await go('/api/signup', { method: 'POST', headers: { origin: `https://${HOST}`, 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token('ana'), handle: 'ana', name: 'Ana', invite }) });
  assert.equal(r.status, 200, await r.clone().text());
  const cookie = r.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await go('/api/me', { headers: { cookie } })).json()).handle, 'ana');
  // outro site não consegue agir pela pessoa
  assert.equal((await go('/api/invites', { method: 'POST', headers: { origin: 'https://outro.pages.dev', cookie }, body: '{}' })).status, 403);
  const inv = await (await go('/api/invites', { method: 'POST', headers: { origin: `https://${HOST}`, cookie, 'content-type': 'application/json' }, body: '{}' })).json();
  assert.ok(inv.url.startsWith(`https://${HOST}/convite/`), inv.url);
  assert.equal((await (await go('/api/me', { headers: { cookie } })).json()).site, `https://${HOST}`);
  // o app aceita o endereço fixo: a prova vale pra ele
  const { prove } = require('../desktop/encontro');
  const real = global.fetch;
  global.fetch = (u, o) => (String(u).startsWith(`https://${HOST}/`) ? go(String(u).slice(`https://${HOST}`.length)) : real(u, o));
  try { assert.equal(await prove(`https://${HOST}/`, point.id), true); } finally { global.fetch = real; }

  // o link do túnel troca: mesmo endereço, mesmo login
  point.publish(base);
  await until(() => f.writes >= 2);
  tunnel.close(); tunnel.closeAllConnections();
  assert.equal((await (await go('/api/me', { headers: { cookie } })).json()).handle, 'ana');

  // sem a senha, ninguém finge ser o site
  const c = client();
  const lie = await (await c.call('GET', '/api/config', null, { 'x-bismuto-via': 'errada', 'x-bismuto-host': 'mal.example.com' })).json();
  assert.equal(lie.at, `https://${HOST}`);
  assert.equal((await (await c.call('GET', '/api/me')).json()).code, 'login');

  // só reconhece quem prova que é este Bismuto
  const other = await boot(t);
  point.publish(other.base);
  await until(async () => f.writes >= 3);
  const fresh = await site(t, card);
  assert.equal((await fresh('/api/config')).status, 503);
  const page = await fresh('/', { headers: { accept: 'text/html' } });
  assert.equal(page.status, 503);
  assert.equal(await page.text(), 'arquivo /fora');
  assert.equal(await (await fresh('/criar-conta')).text(), 'arquivo /criar-conta');
});

test('uma publicação só do site volta pro endereço de verdade', async (t) => {
  const go = await site(t, { id: 'x', pub: '', key: '', doc: 'd', project: 'p', host: 'pages.dev', store: 'http://127.0.0.1:1', csp: '' });
  const r = await go('/convite/abc?x=1');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://pages.dev/convite/abc?x=1');
});
