const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createAuto } = require('../server/auto');
const { createUpdater } = require('../server/updater');
const { boot } = require('./helpers');

const fakeDb = () => { const m = new Map(); return { setting: (k, or = '') => m.get(k) ?? or, set: (k, v) => m.set(k, String(v)) }; };
const at = (h, d = 10) => new Date(2027, 0, d, h, 10);

function make(o = {}) {
  const did = [];
  const s = { time: at(4), call: false, test: 'ok', behind: 1, ...o };
  const auto = createAuto({
    db: fakeDb(), can: s.can ?? true, busy: () => s.call, now: () => s.time, test: async (repo, sha) => { did.push('testes ' + sha); return s.test; },
    updater: { status: async () => ({ git: true, repo: 'r', sha: 'abc', behind: s.behind }), apply: async (sha) => { if (s.broken) throw new Error('sem rede'); did.push('aplica ' + sha); return true; } },
    backup: async () => { if (s.noCopy) throw new Error('sem espaço'); did.push('cópia'); }, restart: () => did.push('reinicia'),
  });
  return { s, did, auto };
}

test('só atualiza sozinho se ligarem, de madrugada e com ninguém em chamada', async (t) => {
  const { s, did, auto } = make();
  t.after(auto.close);
  assert.equal(await auto.tick(), false, 'vem desligado');
  auto.set(true);
  for (const h of [0, 2, 6, 15]) { s.time = at(h); assert.equal(await auto.tick(), false, h + 'h'); }
  s.time = at(4);
  s.call = true;
  assert.equal(await auto.tick(), false);
  s.call = false;
  assert.deepEqual(did, []);
  assert.equal(await auto.tick(), true);
  assert.deepEqual(did, ['testes abc', 'cópia', 'aplica abc', 'reinicia']);
  assert.equal(auto.state.last.ok, true);
  auto.set(false);
  assert.equal(await auto.tick(), false);
});

test('versão reprovada, sem cópia ou sem rede não entra, e só tenta de novo no outro dia', async (t) => {
  for (const o of [{ test: 'falhou' }, { noCopy: true }, { broken: true }]) {
    const { s, did, auto } = make(o);
    t.after(auto.close);
    auto.set(true);
    assert.equal(await auto.tick(), false);
    assert.ok(!did.includes('reinicia'));
    assert.equal(auto.state.last.ok, false);
    const n = did.length;
    await auto.tick();
    assert.equal(did.length, n, 'mesmo dia');
    Object.assign(s, { test: 'ok', noCopy: false, broken: false, time: at(4, 11) });
    assert.equal(await auto.tick(), true);
  }
  const { s, did, auto } = make({ test: 'esperando' });
  t.after(auto.close);
  auto.set(true);
  assert.equal(await auto.tick(), false);
  s.test = 'ok';
  assert.equal(await auto.tick(), true, 'testes ainda rodando: tenta de novo logo');
  assert.equal(did.filter((x) => x === 'reinicia').length, 1);
  const off = make({ can: false });
  t.after(off.auto.close);
  off.auto.set(true);
  assert.equal(await off.auto.tick(), false, 'ninguém ligaria de novo');
});

test('o atualizador para na versão testada, mesmo se já saiu outra', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-git-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const [a, b] = [path.join(dir, 'a'), path.join(dir, 'b')];
  const git = (cwd, ...x) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...x], { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  const add = (m) => { fs.writeFileSync(path.join(a, 'f.txt'), m); git(a, 'add', '.'); git(a, 'commit', '-qm', m); return git(a, 'rev-parse', 'HEAD'); };
  fs.mkdirSync(a);
  git(a, 'init', '-q', '-b', 'main');
  add('um');
  git(dir, 'clone', '-q', a, b);
  const two = add('dois');
  const up = createUpdater({ root: b, repo: a });
  const s = await up.status(true);
  assert.deepEqual([s.behind, s.sha], [1, two]);
  add('três');
  assert.equal(await up.apply(s.sha), true);
  assert.equal(git(b, 'rev-parse', 'HEAD'), two);
});

test('só quem administra vê e mexe na chave', async (t) => {
  const { app, join } = await boot(t);
  const ana = await join('ana', app.firstInvite());
  const bia = await join('bia', (await ana.api('POST', 'invites', {})).code);
  assert.equal((await ana.api('GET', 'admin')).auto.on, false);
  await assert.rejects(bia.api('PUT', 'admin', { auto: true }), (e) => e.status === 403);
  assert.ok((await ana.api('PUT', 'admin', { auto: true })).auto);
});
