// O cliente das conversas de verdade, falando com um servidor de verdade: o que acontece quando alguém troca de chave.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { boot } = require('./helpers');

const web = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('quem criou chaves novas abre conversa com quem conhecia a antiga', async (t) => {
  const { app, join } = await boot(t);
  const ana = await join('ana', app.firstInvite());
  const { code } = await ana.api('POST', 'invites', {});
  const bia = await join('bia', code);
  const open = (c) => {
    const box = vm.createContext({ console, TextEncoder, TextDecoder, crypto, atob, btoa, AbortSignal, setTimeout, clearTimeout, Blob, fetch: (url, o) => c.call(o.method, url, o.body && JSON.parse(o.body), o.headers) });
    const Client = vm.runInContext(`${web('vendor/noble.js')}\n${web('js/chat-crypto.js')}\n${web('js/chat-client.js')}\nBzChatClient`, box);
    return Client.open({ me: c.me.id, socket: { send() {} }, store: { load: async () => null, save() {} } });
  };
  const old = await open(ana);
  await old.start();
  const b = await open(bia);
  await b.know(ana.me.id).catch(() => {});
  await b.start(); // a Bia guarda a primeira chave da Ana

  const a = await open(ana);
  await assert.rejects(a.start(), { code: 'pending' });
  await a.startOver();
  await a.know(bia.me.id);
  const id = await a.create({ type: 'dm', members: [bia.me.id] });
  await a.send(id, { text: 'oi' });

  const conv = (v) => v.convs.find((c) => c.id === id);
  const shut = conv(await b.overview());
  assert.ok(shut.locked);
  assert.deepEqual(shut.waiting.map((w) => [w.dev, w.changed]), [[ana.me.id, true]]); // é ela quem tem que confirmar
  await assert.rejects(b.callJoin(id), /chave de segurança/); // senão a chamada ficaria "conectando" pra sempre

  const seen = conv(await b.admit(id, ana.me.id));
  assert.ok(!seen.locked);
  assert.equal(seen.waiting.length, 0);
  assert.equal(seen.last.text, 'oi');
  await b.send(id, { text: 'voltei' });
  assert.equal(conv(await a.overview()).last.text, 'voltei');
});
