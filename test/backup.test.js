const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { boot, upload } = require('./helpers');
const { createPull } = require('../desktop/copia');
const { restore } = require('../tools/restaurar');

test('a conta de backup leva uma cópia que volta inteira, e ninguém mais leva', async (t) => {
  const { app, base, dir, join } = await boot(t);
  const ana = await join('ana', app.firstInvite());
  const code = (await ana.api('POST', 'invites', { max: 5 })).code;
  const bia = await join('bia', code);
  const guarda = await join('guarda', code);
  const photo = await upload(ana);
  await ana.api('POST', 'posts', { text: 'guarda isso', media: [photo] });
  fs.mkdirSync(path.join(dir, 'chat', 'files'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'chat', 'files', 'anexoquefica0000'), 'cifrado');
  fs.writeFileSync(path.join(dir, 'chat', 'files', 'anexoquevence000'), 'cifrado');
  fs.writeFileSync(path.join(dir, 'chat', 'log.jsonl'), '{"id":"1","files":["anexoquefica0000"]}\n{"id":"2","exp":9,"files":["anexoquevence000"]}\n');

  for (const who of [ana, bia, guarda]) await assert.rejects(who.api('GET', 'backup'), (e) => e.status === 403);
  await assert.rejects(bia.api('PUT', 'admin/users/guarda', { backup: true }), (e) => e.status === 403);
  const d = await ana.api('PUT', 'admin/users/guarda', { backup: true });
  assert.equal(d.people.find((p) => p.handle === 'guarda').backup, true);
  assert.equal((await guarda.api('GET', 'me')).backup, true);
  assert.equal((await bia.api('GET', 'users/guarda')).backup, undefined); // os outros não ficam sabendo
  assert.equal((await ana.api('GET', 'users/guarda')).backup, true); // quem administra vê o selo
  assert.equal((await ana.api('GET', 'users/bia')).backup, undefined);

  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-copia-'));
  t.after(() => fs.rmSync(dest, { recursive: true, force: true }));
  const asked = [];
  let cut = true;
  const ask = (method, url, { headers = {}, body } = {}) => new Promise((ok, no) => {
    asked.push(url);
    const req = http.request(base + url, { method, headers: { Origin: base, Cookie: guarda.cookie, ...headers } }, (r) => {
      if (cut && url.startsWith('/api/backup/media/')) { cut = false; r.destroy(new Error('caiu a internet')); } // a primeira foto cai no meio
      ok(r);
    });
    req.on('error', no);
    req.end(body);
  });
  const pull = createPull({ ask, dir: () => dest });
  await pull.check();
  assert.equal(pull.state.error, '');
  assert.ok(pull.state.on && pull.state.at);
  const names = fs.readdirSync(dest).map((f) => f.replace(/-\d{4}-\d\d-\d\d/, '')).sort();
  for (const f of ['bismuto.db', 'chat-files', 'media', 'mensagens.jsonl']) assert.ok(names.includes(f), f);
  assert.deepEqual(fs.readdirSync(path.join(dest, 'chat-files')), ['anexoquefica0000']);
  assert.equal((await ana.api('GET', 'admin')).copied.by, 'guarda');

  // a segunda vez só busca o que é novo
  asked.length = 0;
  await pull.run();
  assert.equal(asked.filter((u) => u.startsWith('/api/backup/media/')).length, 0);

  // volta numa pasta que já tinha coisa, sem apagar
  const house = path.join(dest, 'casa');
  fs.mkdirSync(house);
  fs.writeFileSync(path.join(house, 'velho'), '1');
  const r = restore(dest, house);
  assert.ok(fs.existsSync(path.join(r.old, 'velho')));
  const db = new DatabaseSync(path.join(house, 'bismuto.db'), { readOnly: true });
  assert.equal(db.prepare('SELECT text FROM posts').get().text, 'guarda isso');
  db.close();
  assert.ok(fs.existsSync(path.join(house, 'media', photo)));
  assert.equal(fs.readFileSync(path.join(house, 'chat', 'log.jsonl'), 'utf8').includes('"exp"'), false);

  await ana.api('PUT', 'admin/users/guarda', { backup: false });
  await pull.check();
  assert.equal(pull.state.on, false);
  for (const p of ['backup', `backup/media/${photo}`, 'backup/retrato/0000000000000000/bismuto.db']) assert.equal((await guarda.call('GET', '/api/' + p)).status, 403);
});
