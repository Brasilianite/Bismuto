// Quem pode ver um momento, foto pequena, registro de erros, mensagem fixada, aviso com o Bismuto fechado e quem fica sozinho na chamada.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');
const { WebSocket } = require('ws');
const { boot, upload, PNG } = require('./helpers');
const { createErrors } = require('../server/errors');

const web = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const CODE = `${web('vendor/noble.js')}\n${web('js/chat-crypto.js')}\n${web('js/chat-client.js')}\nBzChatClient`;
const open = (c, socket = { send() {} }) => {
  const fetch = async (url, o) => c.call(o.method, url, o.body && (o.body instanceof Blob ? new Uint8Array(await o.body.arrayBuffer()) : JSON.parse(o.body)), o.headers);
  const box = vm.createContext({ console, TextEncoder, TextDecoder, crypto: globalThis.crypto, atob, btoa, AbortSignal, setTimeout, clearTimeout, Blob, fetch });
  return vm.runInContext(CODE, box).open({ me: c.me.id, socket, store: { load: async () => null, save() {} } });
};
const until = async (fn, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end;) { const v = await fn(); if (v) return v; await new Promise((ok) => setTimeout(ok, 15)); } throw new Error('não aconteceu a tempo'); };
const crowd = async (t, over) => {
  const b = await boot(t, over);
  const ana = await b.join('ana', b.app.firstInvite());
  const code = async () => (await ana.api('POST', 'invites', {})).code;
  return { ...b, ana, bia: await b.join('bia', await code()), caio: await b.join('caio', await code()) };
};

test('momento: todos, quem eu sigo, e quem eu sigo e me segue', async (t) => {
  const { ana, bia, caio } = await crowd(t);
  // o convite já faz os dois se seguirem: aqui fica ana seguindo bia, e caio seguindo ana
  await bia.api('POST', 'users/ana/follow', { on: false });
  await ana.api('POST', 'users/caio/follow', { on: false });
  const sees = async (c) => (await c.api('GET', 'users/ana/stories')).items.map((s) => s.audience).sort();
  for (const audience of ['all', 'following', 'friends']) await ana.api('POST', 'stories', { text: audience, bg: 'rubi-2', audience });
  assert.deepEqual(await sees(bia), ['all', 'following']);
  assert.deepEqual(await sees(caio), ['all']);
  await bia.api('POST', 'users/ana/follow', { on: true });
  assert.deepEqual(await sees(bia), ['all', 'following', 'friends']);
  assert.equal((await ana.api('GET', 'users/ana/stories')).items[0].bg, 'rubi-2');
});

test('foto pequena: o feed baixa a menor, e as duas somem juntas', async (t) => {
  const { ana, bia, dir } = await crowd(t);
  const id = await upload(ana);
  const small = Buffer.concat([PNG, Buffer.alloc(9)]);
  await assert.rejects(bia.api('PUT', `media/${id}/small`, new Uint8Array(small)), (e) => e.status === 404);
  await assert.rejects(ana.api('PUT', `media/${id}/small`, new Uint8Array(Buffer.from('<svg onload=1>......'))), (e) => e.status === 415);
  await ana.api('PUT', `media/${id}/small`, new Uint8Array(small));
  const p = await ana.api('POST', 'posts', { text: '', media: [id] });
  assert.equal(p.media[0].p, 1);
  const size = async (q) => (await (await ana.call('GET', `/media/${id}${q}`)).arrayBuffer()).byteLength;
  assert.deepEqual([await size('?p'), await size('')], [small.length, PNG.length]);
  const old = await upload(ana); // foto de antes, sem a pequena
  assert.equal((await (await ana.call('GET', `/media/${old}?p`)).arrayBuffer()).byteLength, PNG.length);
  await ana.api('DELETE', 'posts/' + p.id);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'media')).filter((f) => f.startsWith(id)), []);
});

test('registro de erros: junta os iguais e não guarda conteúdo', async (t) => {
  const { app, ana, bia } = await crowd(t);
  for (let i = 0; i < 2; i++) await bia.api('POST', 'erro', { text: 'SyntaxError: Unexpected token, "oi amor da minha vida" is not valid JSON', stack: 'em https://x/js/posts.js:41:7' });
  const [e, ...rest] = (await ana.api('GET', 'admin')).errors;
  assert.equal(rest.length, 0);
  assert.deepEqual([e.n, e.kind, e.place], [2, 'tela', '/js/posts.js:41']);
  assert.ok(!JSON.stringify(e).includes('amor'));
  createErrors({ db: app.db, version: 'x' }).server(new TypeError('quebrou'), 'GET /api/me');
  assert.equal((await ana.api('GET', 'admin')).errors.length, 2);
  await assert.rejects(bia.api('DELETE', 'admin/errors'), (x) => x.status === 403);
  assert.deepEqual((await ana.api('DELETE', 'admin/errors')).errors, []);
});

test('fixar: só quem pode, até três, e apagar a mensagem desafixa', async (t) => {
  const { ana, bia, caio } = await crowd(t);
  for (const [x, y] of [[ana, 'bia'], [ana, 'caio'], [bia, 'ana'], [caio, 'ana']]) await x.api('POST', `users/${y}/follow`, { on: true });
  const [a, b, c] = await Promise.all([ana, bia, caio].map((x) => open(x)));
  for (const x of [a, b, c]) await x.start();
  await a.overview();
  const id = await a.create({ type: 'group', members: [bia.me.id, caio.me.id], meta: { name: 'Grupo' } });
  const pins = async (x) => [...(await x.overview()).convs.find((g) => g.id === id).pins].map((m) => m.text);
  await b.overview();
  const sent = [];
  for (const text of ['um', 'dois', 'três', 'quatro']) sent.push(await a.send(id, { text }));
  for (const m of sent) await b.pin(m.id, true);
  assert.deepEqual(await pins(c), ['quatro', 'três', 'dois']);
  await a.del(sent[3].id);
  assert.deepEqual(await pins(c), ['três', 'dois']);
  await a.group(id, { perms: { pin: 'admin' } });
  await assert.rejects(b.pin(sent[0].id, true));
  const f = await a.send(id, { text: 'copiada', fwd: true });
  assert.equal(f.fwd, true);
});

test('fixar e arquivar conversas: só pra quem fez, e até três no topo', async (t) => {
  const { ana, bia } = await crowd(t);
  const [a, b] = await Promise.all([open(ana), open(bia)]);
  for (const x of [a, b]) await x.start();
  await a.overview();
  const ids = [];
  for (const name of ['um', 'dois', 'três', 'quatro']) ids.push(await a.create({ type: 'group', members: [bia.me.id], meta: { name } }));
  const at = async (x, id) => { const c = (await x.overview()).convs.find((g) => g.id === id); return [!!c.top, c.shelf]; };
  const place = (c, id, how) => c.api('POST', `convs/${id}/place`, how);
  for (const id of ids.slice(0, 3)) await place(a, id, { top: true });
  await place(a, ids[0], { top: true }); // de novo não conta duas vezes
  await assert.rejects(place(a, ids[3], { top: true }), /até 3/);
  assert.deepEqual([await at(a, ids[0]), await at(b, ids[0])], [[true, false], [false, false]]);
  await place(a, ids[0], { shelf: true }); // arquivar tira do topo e abre uma vaga
  assert.deepEqual(await at(a, ids[0]), [false, true]);
  await place(a, ids[3], { top: true });
  await place(a, ids[3], { top: false });
  await place(a, ids[0], { top: true }); // fixar tira das arquivadas
  assert.deepEqual([await at(a, ids[0]), await at(a, ids[3])], [[true, false], [false, false]]);
  await assert.rejects(place(a, ids[0], {}));
});

test('avisos com o Bismuto fechado', async (t) => {
  const got = [];
  let answer = 201;
  const svc = http.createServer((req, res) => { const all = []; req.on('data', (x) => all.push(x)); req.on('end', () => { got.push({ headers: req.headers, body: Buffer.concat(all) }); res.writeHead(answer); res.end(); }); });
  await new Promise((ok) => svc.listen(0, '127.0.0.1', ok));
  t.after(() => svc.close());
  const { app, ana, bia } = await crowd(t);
  const ecdh = crypto.createECDH('prime256v1');
  const pub = ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  const sub = { endpoint: `http://127.0.0.1:${svc.address().port}/a`, keys: { p256dh: pub.toString('base64url'), auth: auth.toString('base64url') } };
  await assert.rejects(bia.api('POST', 'push', { ...sub, endpoint: 'https://exemplo.com/a' }), (e) => e.status === 400);
  await bia.api('POST', 'push', sub);
  /** Abre como o navegador abriria (RFC 8291). */
  const unseal = (buf) => {
    const salt = buf.subarray(0, 16);
    const from = buf.subarray(21, 21 + buf[20]);
    const ikm = Buffer.from(crypto.hkdfSync('sha256', ecdh.computeSecret(from), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, from]), 32));
    const key = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16));
    const iv = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12));
    const d = crypto.createDecipheriv('aes-128-gcm', key, iv);
    const data = buf.subarray(21 + buf[20]);
    d.setAuthTag(data.subarray(-16));
    const text = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]).toString();
    return JSON.parse(text.slice(0, text.lastIndexOf('}') + 1));
  };
  await ana.api('POST', 'posts', { text: 'novidade' });
  const first = await until(() => got[0]);
  assert.match(first.headers.authorization, /^vapid t=.+, k=.+/);
  assert.equal(unseal(first.body).title, 'Ana publicou');
  await bia.api('PUT', 'me', { prefs: { posts: 'none' } }); // não quer: não sai daqui
  await ana.api('POST', 'posts', { text: 'outra' });
  await new Promise((ok) => setTimeout(ok, 150));
  assert.equal(got.length, 1);
  await bia.api('PUT', 'me', { prefs: { posts: 'all' } });
  // conversa arquivada não avisa de mensagem nova
  await ana.api('POST', 'users/bia/follow', { on: true });
  const [a, b] = await Promise.all([open(ana), open(bia)]);
  for (const x of [a, b]) await x.start();
  await a.know(bia.me.id);
  const dm = await a.create({ type: 'dm', members: [bia.me.id] });
  await a.overview();
  await a.send(dm, { text: 'oi' });
  await until(() => got.length === 2);
  assert.equal(unseal(got[1].body).tag, dm);
  await b.api('POST', `convs/${dm}/place`, { shelf: true });
  await a.send(dm, { text: 'de novo' });
  await new Promise((ok) => setTimeout(ok, 150));
  assert.equal(got.length, 2);
  answer = 410; // desligaram no aparelho: esquece dele
  await ana.api('POST', 'posts', { text: 'mais uma' });
  await until(() => !app.db.get('SELECT 1 FROM pushes'));
});

test('sozinho na chamada: sai depois do tempo e ganha a conquista', async (t) => {
  const { base, ana, bia } = await crowd(t, { aloneMs: 250 });
  await ana.api('POST', 'users/bia/follow', { on: true });
  await bia.api('POST', 'users/ana/follow', { on: true });
  const heard = [];
  const ws = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { Cookie: ana.cookie, Origin: base } });
  t.after(() => ws.close());
  ws.on('message', (d) => heard.push(JSON.parse(d)));
  await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
  const [a, b] = await Promise.all([open(ana, { send: (m) => ws.send(JSON.stringify(m)) }), open(bia)]);
  for (const x of [a, b]) await x.start();
  await a.know(bia.me.id);
  const id = await a.create({ type: 'dm', members: [bia.me.id] });
  await a.overview();
  await until(async () => { try { await a.callJoin(id); return true; } catch { return false; } });
  await until(() => heard.some((m) => m.chat && m.chat.t === 'call-alone' && m.chat.conv === id));
  assert.ok((await ana.api('GET', 'users/ana')).badges.some((x) => (x.id || x) === 'eco'));
});
