// Grupos: quem pode o quê, e os stickers cifrados.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { boot, PNG } = require('./helpers');

const web = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const CODE = `${web('vendor/noble.js')}\n${web('js/chat-crypto.js')}\n${web('js/chat-client.js')}\nBzChatClient`;
const open = (c) => {
  const fetch = async (url, o) => c.call(o.method, url, o.body && (o.body instanceof Blob ? new Uint8Array(await o.body.arrayBuffer()) : JSON.parse(o.body)), o.headers);
  const box = vm.createContext({ console, TextEncoder, TextDecoder, crypto, atob, btoa, AbortSignal, setTimeout, clearTimeout, Blob, fetch });
  return vm.runInContext(CODE, box).open({ me: c.me.id, socket: { send() {} }, store: { load: async () => null, save() {} } });
};
const sticker = (name) => ({ blob: new Blob([PNG], { type: 'image/png' }), name, type: 'image/png', size: PNG.length, w: 1, h: 1 });

test('grupos', async (t) => {
  const { app, dir, join } = await boot(t);
  const ana = await join('ana', app.firstInvite());
  const code = async () => (await ana.api('POST', 'invites', {})).code;
  const [bia, caio, davi] = [await join('bia', await code()), await join('caio', await code()), await join('davi', await code())];
  const all = [ana, bia, caio, davi];
  for (const x of all) for (const y of all) if (x !== y) await x.api('POST', `users/${y.me.handle}/follow`, { on: true });
  const [a, b, c, d] = await Promise.all(all.map(open));
  for (const x of [a, b, c, d]) await x.start();
  for (const x of [a, b, c]) await x.overview();
  const id = await a.create({ type: 'group', members: [bia.me.id, caio.me.id], meta: { name: 'Churrasco' } });
  const conv = async (x) => (await x.overview()).convs.find((g) => g.id === id);
  const no = (p) => assert.rejects(p, /administradores|Só quem criou/);
  await b.overview();
  await c.overview();

  await t.test('sem mexer em nada, todo mundo pode tudo', async () => {
    assert.deepEqual({ ...(await conv(b)).perms }, {});
    await b.send(id, { text: 'oi' });
    await b.group(id, { meta: { name: 'Churras' } });
    assert.equal((await conv(a)).name, 'Churras');
  });
  await t.test('stickers: todos veem, e duas pessoas mexendo juntas não se atropelam', async () => {
    await Promise.all([a.stickers(id, { add: [sticker('gato')] }), b.stickers(id, { add: [sticker('cachorro')] })]);
    const list = (await conv(c)).stickers;
    assert.deepEqual([...list].map((x) => x.name).sort(), ['cachorro', 'gato']);
    assert.ok(!('key' in list[0]));
    assert.ok(!fs.readFileSync(path.join(dir, 'chat', 'state.json'), 'utf8').includes('gato')); // o servidor não lê
    assert.equal((await caio.call('GET', '/api/chat/files/' + list[0].id)).status, 200);
    assert.equal((await davi.call('GET', '/api/chat/files/' + list[0].id)).status, 404); // é de fora do grupo
    const gato = list.find((x) => x.name === 'gato');
    await no(b.stickers(id, { remove: [gato.id] })); // não é dela
    await b.stickers(id, { names: { [gato.id]: 'gatinho' } });
    await a.stickers(id, { remove: [gato.id] });
    assert.equal((await conv(c)).stickers.length, 1);
    assert.ok(!fs.existsSync(path.join(dir, 'chat', 'files', gato.id)));
  });
  await t.test('só administradores', async () => {
    await no(b.group(id, { perms: { post: 'admin' } }));
    await no(b.group(id, { admins: [bia.me.id] }));
    await a.group(id, { perms: { post: 'admin', edit: 'admin', add: 'admin', call: 'admin', sticker: 'admin', nada: 'admin' } });
    assert.deepEqual(Object.keys((await conv(b)).perms), ['post', 'edit', 'add', 'call', 'sticker']);
    await no(b.send(id, { text: 'posso?' }));
    await no(b.send(id, { text: 'e depois?', when: new Date(Date.now() + 3600000).toISOString() }));
    await no(b.group(id, { meta: { name: 'Meu' } }));
    await no(b.group(id, { add: [davi.me.id] }));
    await no(b.stickers(id, { add: [sticker('x')] }));
    await no(b.api('POST', `convs/${id}/call`, { sid: b.sid }));
    await a.send(id, { text: 'aviso' });
    await a.group(id, { perms: { edit: 'all' } });
    assert.ok(!('edit' in (await conv(b)).perms) && (await conv(b)).perms.post === 'admin');
  });
  await t.test('administradora manda, mas não tira quem criou nem outro administrador', async () => {
    await a.group(id, { admins: [bia.me.id, davi.me.id] }); // o Davi não está no grupo
    assert.deepEqual([...(await conv(b)).admins], [bia.me.id]);
    await b.send(id, { text: 'agora sim' });
    await b.group(id, { add: [davi.me.id] });
    assert.equal((await conv(d)).stickers.length, 1); // quem entra vê os stickers
    const notes = (await a.page(id)).items.filter((m) => m.sys).map((m) => [m.from, m.sys.k, [...m.sys.who]].flat());
    assert.deepEqual(notes.slice(-2), [[ana.me.id, 'boss', bia.me.id], [bia.me.id, 'in', davi.me.id]]);
    assert.equal((await conv(d)).last.sys.names[davi.me.id], davi.me.name); // quem entrou também vê o aviso
    await a.stickers(id, { add: [sticker('da Ana')] });
    await b.stickers(id, { remove: [(await conv(b)).stickers.find((x) => x.name === 'da Ana').id] }); // administradora tira o dos outros
    assert.equal((await conv(d)).stickers.length, 1);
    await a.group(id, { admins: [bia.me.id, caio.me.id] });
    await no(b.group(id, { remove: [ana.me.id] }));
    await no(b.group(id, { remove: [caio.me.id] }));
    await b.group(id, { remove: [davi.me.id] });
    await a.group(id, { remove: [ana.me.id] }); // quem criou saiu: passa pra administradora
    const g = await conv(b);
    assert.equal(g.by, bia.me.id);
    assert.deepEqual([...g.admins], [caio.me.id]);
  });
});
