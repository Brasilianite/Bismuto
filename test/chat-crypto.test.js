// O navegador e o servidor usam implementações diferentes da mesma criptografia: aqui cada um abre o que o outro fechou.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const S = require('../server/chat-crypto');

const web = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const W = vm.runInThisContext(`${web('vendor/noble.js')}\n${web('js/chat-crypto.js')}\nBzCrypto`);

test('assinatura e cartão valem dos dois lados', () => {
  const [a, b] = [W.newIdentity(), S.newIdentity()];
  assert.ok(S.verify(a.sign.x, 'oi', W.sign(a, 'oi')));
  assert.ok(W.verify(b.sign.x, 'oi', S.sign(b, 'oi')));
  assert.ok(!S.verify(a.sign.x, 'oi!', W.sign(a, 'oi')));
  assert.ok(S.validCard(W.card(a)) && W.validCard(S.card(b)));
  assert.equal(S.fingerprint(S.card(b)), W.fingerprint(S.card(b)));
  assert.equal(S.hash('ação'), W.hash('ação'));
});
test('mensagem e chave embrulhada abrem dos dois lados', () => {
  const [a, b] = [W.newIdentity(), S.newIdentity()];
  const key = W.random(32);
  assert.deepEqual(new Uint8Array(S.unwrap(b, 'k', W.wrap(a, b.box.x, 'k', key))), key);
  assert.deepEqual(new Uint8Array(W.unwrap(a, 'k', S.wrap(b, a.box.x, 'k', key))), key);
  assert.deepEqual(S.open(key, 'c', W.seal(a, key, 'c', { t: 'olá 💎' })), { t: 'olá 💎' });
  assert.deepEqual(W.open(key, 'c', S.seal(b, key, 'c', { t: 'olá' })), { t: 'olá' });
  assert.throws(() => W.open(key, 'outro', S.seal(b, key, 'c', { t: 1 })));
  assert.equal(W.proof(key, 'x', 2, key), S.proof(key, 'x', 2, key));
});
test('anexo cifrado no navegador abre inteiro e pela metade', async () => {
  const key = W.random(32);
  const data = new Uint8Array(65536 * 70 + 123).map((_, i) => i * 7);
  const parts = [];
  let at = 0;
  for await (const p of W.sealBlob(key, new Blob([data]))) {
    assert.equal(p.at, at);
    at += p.data.size;
    parts.push(Buffer.from(await p.data.arrayBuffer()));
  }
  assert.equal(at, W.sealedSize(data.length));
  assert.equal(at, S.sealedSize(data.length));
  const all = Buffer.concat(parts);
  const read = async (s, e) => { const r = S.fileRange(data.length, s, e); const out = []; for await (const c of S.openFile(Buffer.from(key), [all.subarray(r.from, r.to + 1)], data.length, s, e)) out.push(c); return Buffer.concat(out); };
  assert.ok(Buffer.from(data).equals(await read(0, data.length - 1)));
  assert.ok(Buffer.from(data).subarray(70000, 200001).equals(await read(70000, 200000)));
});
test('cofre só abre com a senha certa', async () => {
  const salt = W.random(16);
  const v = W.closeVault(await W.vaultKey('uma senha boa', salt, 1000), salt, 1000, { a: 1 });
  assert.deepEqual(W.openVault(await W.vaultKey('uma senha boa', salt, 1000), v), { a: 1 });
  const bad = await W.vaultKey('outra', salt, 1000);
  assert.throws(() => W.openVault(bad, v));
});
