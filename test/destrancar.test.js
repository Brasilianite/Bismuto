// Quem administra confirma a chave nova de alguém, e a pessoa volta a tudo sem cada um ter que liberar.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { boot } = require('./helpers');
const { createDownloads } = require('../server/baixar');

const web = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const code = `${web('vendor/noble.js')}\n${web('js/chat-crypto.js')}\n${web('js/chat-client.js')}\n({ Client: BzChatClient, C: BzCrypto })`;
function open(c, emit) {
  const box = vm.createContext({ console, TextEncoder, TextDecoder, crypto, atob, btoa, AbortSignal, setTimeout, clearTimeout, Blob, fetch: (url, o) => c.call(o.method, url, o.body && JSON.parse(o.body), o.headers) });
  const { Client, C } = vm.runInContext(code, box);
  return Client.open({ me: c.me.id, socket: { send() {} }, emit, store: { load: async () => null, save() {} } }).then((x) => Object.assign(x, { crypto: C }));
}

test('o admin destranca quem trocou de chave, em todas as conversas', async (t) => {
  const { app, join } = await boot(t);
  const ana = await join('ana', app.firstInvite()); // a primeira conta administra
  const link = async () => (await ana.api('POST', 'invites', {})).code;
  const bia = await join('bia', await link());
  const caio = await join('caio', await link());
  const told = [];
  const a = await open(ana);
  const c = await open(caio, (ev) => told.push(ev));
  const old = await open(bia);
  for (const x of [a, c, old]) await x.start();
  t.after(() => { for (const x of [a, c, old]) x.stop(); });
  for (const x of [a, old]) await x.know(caio.me.id);
  for (const x of [a, c]) await x.know(bia.me.id);
  await c.know(ana.me.id);
  const group = await a.create({ type: 'group', members: [bia.me.id, caio.me.id], meta: { name: 'Turma' } });
  const dm = await c.create({ type: 'dm', members: [bia.me.id] }); // a Ana não está nesta
  await a.send(group, { text: 'no grupo' });
  await c.send(dm, { text: 'só nós dois' });

  const b = await open(bia);
  await assert.rejects(b.start(), { code: 'pending' });
  await b.startOver();
  t.after(() => b.stop());
  const conv = (v, id) => v.convs.find((x) => x.id === id);
  assert.ok(conv(await b.overview(), group).locked);
  assert.ok(conv(await c.overview(), dm).waiting[0].changed);

  // ninguém confirma por conta própria, nem com a assinatura de outra pessoa
  const card = a.over.ids[bia.me.id] && (await a.overview(), a.over.ids[bia.me.id]);
  const sig = c.crypto.sign(c.id, c.crypto.vouchText(bia.me.id, card));
  await assert.rejects(c.api('POST', 'vouch', { dev: bia.me.id, sign: card.sign, box: card.box, sig }), { status: 403 });
  await assert.rejects(a.api('POST', 'vouch', { dev: bia.me.id, sign: card.sign, box: card.box, sig }), { status: 400 });
  // e um servidor mentindo não convence o aparelho
  const lie = { ...(await c.api('GET', 'overview')), vouch: { [bia.me.id]: { by: ana.me.id, spk: a.id.sign.x, sign: card.sign, box: card.box, sig } } };
  await c.take(lie);
  assert.equal(c.trust(bia.me.id), 'changed');

  assert.equal(await a.codeOf(bia.me.id), b.code());
  await assert.rejects(a.vouch(bia.me.id, 'outro código'), /acabou de mudar/);
  await a.vouch(bia.me.id, b.code());
  const g = conv(await b.overview(), group);
  assert.ok(!g.locked);
  assert.equal(g.last.text, 'no grupo');
  // o Caio não toca em nada: o aparelho dele aceita a chave e devolve a conversa dos dois
  assert.equal(conv(await c.overview(), dm).waiting.filter((w) => w.changed).length, 0);
  await c.letIn();
  const d = conv(await b.overview(), dm);
  assert.ok(!d.locked);
  assert.equal(d.last.text, 'só nós dois');
  assert.equal(conv(await c.overview(), dm).waiting.length, 0);
  assert.deepEqual(told.filter((e) => e.t === 'vouched').map((e) => [e.dev, e.by]), [[bia.me.id, ana.me.id]]);
  assert.equal(c.safety(dm).find((p) => p.dev === bia.me.id).via, ana.me.id);
  await b.send(dm, { text: 'voltei' });
  assert.equal(conv(await c.overview(), dm).last.text, 'voltei');

  // trocou de novo: a confirmação antiga não vale
  const b2 = await open(bia);
  await assert.rejects(b2.start(), { code: 'pending' });
  await b2.startOver();
  t.after(() => b2.stop());
  assert.ok(conv(await c.overview(), dm).waiting[0].changed);
});

test('baixar leva pro arquivo mais novo de cada aparelho', async () => {
  const repo = 'https://github.com/Brasilianite/Bismuto';
  const file = (v, name) => ({ name, browser_download_url: `${repo}/releases/download/v${v}/${name}` });
  let asked = 0;
  // o APK da 2.0.0 ainda está sendo montado
  const list = [{ draft: true, assets: [file('3.0.0', 'Bismuto-3.0.0.apk')] }, { assets: [file('2.0.0', 'Bismuto-Setup-2.0.0.exe.blockmap'), file('2.0.0', 'Bismuto-Setup-2.0.0.exe')] }, { assets: [file('1.0.0', 'Bismuto-1.0.0.apk'), file('1.0.0', 'Bismuto-Setup-1.0.0.exe')] }];
  const d = createDownloads({ get: async () => { asked++; return { ok: true, json: async () => list }; } });
  assert.equal(await d.link('windows'), `${repo}/releases/download/v2.0.0/Bismuto-Setup-2.0.0.exe`);
  assert.equal(await d.link('android'), `${repo}/releases/download/v1.0.0/Bismuto-1.0.0.apk`);
  assert.equal(asked, 1);
  assert.ok(!d.has('iphone') && !d.has('constructor'));
  assert.equal(await createDownloads({ get: async () => { throw new Error('sem rede'); } }).link('windows'), `${repo}/releases/latest`);
});
