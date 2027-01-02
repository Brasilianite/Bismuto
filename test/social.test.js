const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { boot, upload } = require('./helpers');

const no = (p, status) => assert.rejects(p, (e) => { assert.equal(e.status, status, e.message); return true; });

test('a rede inteira', async (t) => {
  const { app, base, client, join, token } = await boot(t);
  const first = app.firstInvite();
  await no(client().api('GET', 'me'), 401);
  await no(join('semconvite'), 403);
  const ana = await join('ana', first);
  assert.ok(ana.me.admin, 'a primeira conta administra');
  await no(join('outro', first), 403);
  const { code } = await ana.api('POST', 'invites', {});
  const bia = await join('bia', code);
  const caio = await join('caio', code);
  assert.ok(!bia.me.admin);
  assert.equal(bia.me.email, 'bia@x.test');
  assert.equal((await ana.api('GET', 'users/bia')).following, true, 'quem convidou já segue');
  assert.equal((await ana.api('GET', 'users/bia')).email, undefined, 'e-mail não aparece pros outros');
  await no(join('ANA', code), 409);

  await t.test('pedido de outro site não passa', async () => {
    const r = await bia.call('POST', '/api/posts', { text: 'x' }, { Origin: 'https://ruim.example' });
    assert.equal(r.status, 403);
    await no(client().api('POST', 'session', { idToken: token('ana', { aud: 'outro' }) }), 401);
  });

  let pub;
  await t.test('publicar, reagir, comentar, republicar', async () => {
    pub = await bia.api('POST', 'posts', { text: 'Bom dia @ana #Bismuto e #ação', media: [await upload(bia)] });
    assert.equal(pub.media.length, 1);
    const n = await ana.api('GET', 'notifs');
    assert.ok(n.items.some((x) => x.kind === 'mention' && x.post === pub.id));
    const r = await ana.api('POST', `posts/${pub.id}/react`, { kind: 'brilho' });
    assert.deepEqual([r.mine, r.counts.re], ['brilho', 1]);
    const c = await ana.api('POST', 'posts', { text: 'oi!', parent: pub.id });
    const re = await caio.api('POST', 'posts', { text: 'resposta', parent: c.id });
    const open = await ana.api('GET', 'posts/' + re.id); // abrir um comentário mostra a publicação inteira, com ele no lugar certo
    assert.deepEqual([open.post.id, open.focus, open.comments[0].replies[0].id], [pub.id, re.id, re.id]);
    const th = await bia.api('GET', 'posts/' + pub.id);
    assert.equal(th.post.counts.com, 2);
    assert.equal(th.comments[0].replies[0].text, 'resposta');
    await ana.api('POST', `posts/${pub.id}/repost`, { on: true });
    await ana.api('POST', 'posts', { text: 'olha isso', quote: pub.id });
    // caio segue ana (convite) e não segue bia: vê a republicação
    const f = await caio.api('GET', 'following');
    assert.ok(f.items.some((x) => x.id === pub.id && x.via?.handle === 'ana'));
    assert.ok(f.items.some((x) => x.quote?.id === pub.id));
    assert.equal((await caio.api('GET', 'tags/acao')).items.length, 1);
    assert.ok((await caio.api('POST', 'feed', { seen: [] })).items.length >= 2);
    assert.equal((await caio.api('POST', 'feed', { seen: [pub.id] })).items.some((x) => x.id === pub.id), false);
    // do mais novo pro mais antigo, mesmo com reação nas antigas, e sem pular nem repetir de uma página pra outra
    const ids = [];
    for (let i = 0; i < 22; i++) ids.unshift((await ana.api('POST', 'posts', { text: 'n' + i })).id);
    const p1 = await caio.api('POST', 'feed', { seen: [] });
    const p2 = await caio.api('POST', 'feed', { seen: p1.items.map((x) => x.id) });
    const all = [...p1.items, ...p2.items].map((x) => x.id);
    assert.deepEqual([p1.items.length, !!p1.next, !!p2.next], [20, true, false]);
    assert.deepEqual(all.slice(0, 22), ids);
    assert.deepEqual(all, [...new Set(all)].sort((a, b) => b - a));
    assert.ok(all.includes(pub.id));
    for (const id of ids) await ana.api('DELETE', 'posts/' + id);
  });
  await t.test('só amigos', async () => {
    const p = await bia.api('POST', 'posts', { text: 'segredo', audience: 'friends' });
    assert.equal((await ana.api('GET', 'posts/' + p.id)).post.text, 'segredo');
    await no(caio.api('GET', 'posts/' + p.id), 404);
    await no(ana.api('POST', `posts/${p.id}/repost`, { on: true }), 403);
    assert.equal((await caio.api('GET', 'search?q=segredo')).items.length, 0);
    assert.equal((await caio.api('GET', 'users/bia/posts')).items.some((x) => x.id === p.id), false);
  });
  await t.test('enquete', async () => {
    const p = await ana.api('POST', 'posts', { text: 'Pizza?', poll: { opts: ['Sim', 'Claro'], hours: 24 } });
    assert.equal((await bia.api('GET', `posts/${p.id}/view`)).poll.opts[0].n, null, 'resultado só depois de votar');
    assert.equal((await bia.api('POST', `posts/${p.id}/vote`, { opt: 1 })).opts[1].n, 1);
    assert.equal((await bia.api('POST', `posts/${p.id}/vote`, { opt: 0 })).total, 1);
    // o voto chega na hora pra quem está olhando, sem entregar o resultado a quem não votou
    const polls = [];
    const watch = async (c) => {
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { Cookie: c.cookie, Origin: base } });
      const got = new Promise((ok) => ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'oi') polls.push(1); if (m.t === 'poll') ok(m); }));
      await new Promise((ok, err) => { ws.on('open', ok); ws.on('error', err); });
      return { ws, got };
    };
    const [a, c] = [await watch(bia), await watch(caio)];
    while (polls.length < 2) await new Promise((ok) => setTimeout(ok, 10));
    await ana.api('POST', `posts/${p.id}/vote`, { opt: 1 });
    const [toBia, toCaio] = await Promise.all([a.got, c.got]);
    assert.deepEqual([toBia.id, toBia.poll.total, toBia.poll.mine, toBia.poll.opts.map((o) => o.n)], [p.id, 2, 0, [1, 1]]);
    assert.deepEqual([toCaio.poll.total, toCaio.poll.mine, toCaio.poll.opts.map((o) => o.n)], [2, null, [null, null]]);
    a.ws.close(); c.ws.close();
  });
  await t.test('momentos', async () => {
    await bia.api('POST', 'stories', { text: 'agora', bg: 'lima', media: await upload(bia) });
    assert.equal((await ana.api('GET', 'stories'))[0].state, 'new');
    const s = (await ana.api('GET', 'users/bia/stories')).items[0];
    await ana.api('POST', `stories/${s.id}/seen`, { kind: 'amei' });
    assert.equal((await ana.api('GET', 'stories'))[0].state, 'seen');
    assert.equal((await bia.api('GET', 'users/bia/stories')).items[0].views[0].kind, 'amei');
    app.db.run('UPDATE stories SET at = at - 90000000');
    app.social.sweep();
    assert.equal((await ana.api('GET', 'stories')).length, 0);
  });
  await t.test('tempo real', async () => {
    const ws = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { Cookie: ana.cookie, Origin: base } });
    const got = [];
    ws.on('message', (d) => got.push(JSON.parse(d)));
    await new Promise((r) => ws.once('message', r));
    assert.equal((await bia.api('GET', 'users/ana')).on, 'online');
    const p = await bia.api('POST', 'posts', { text: 'ao vivo @ana' });
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(got.some((e) => e.t === 'post' && e.id === p.id) && got.some((e) => e.t === 'notif' && e.kind === 'mention'));
    ws.send('{"t":"ping"}');
    await new Promise((r) => setTimeout(r, 60));
    assert.ok(got.some((e) => e.t === 'pong'), 'a página confere se a conexão está viva');
    ws.close();
    const bad = new WebSocket(base.replace('http', 'ws') + '/ws', { headers: { Cookie: ana.cookie, Origin: 'https://ruim.example' } });
    await new Promise((r) => bad.once('error', r));
  });
  await t.test('publicação nova avisa quem quer', async () => {
    const posts = async (c) => (await c.api('GET', 'notifs')).items.filter((x) => x.kind === 'post').map((x) => x.post);
    assert.equal((await caio.api('GET', 'me')).prefs.posts, 'all', 'o padrão é todo mundo');
    const a = await bia.api('POST', 'posts', { text: 'todo mundo fica sabendo' });
    assert.equal((await posts(caio))[0], a.id, 'caio não segue bia e recebe');
    assert.ok(!(await posts(bia)).includes(a.id), 'quem publicou não recebe');
    const { prefs } = await caio.api('PUT', 'me', { prefs: { posts: 'follow' } });
    assert.deepEqual([prefs.posts, prefs.dm, prefs.calls], ['follow', 'all', 'all'], 'mudar um não mexe nos outros');
    const b = await bia.api('POST', 'posts', { text: 'essa caio não recebe' });
    assert.ok(!(await posts(caio)).includes(b.id));
    const c = await ana.api('POST', 'posts', { text: 'essa caio recebe, porque segue ana' });
    assert.ok((await posts(caio)).includes(c.id));
    await caio.api('PUT', 'me', { prefs: { posts: 'none' } });
    const d = await ana.api('POST', 'posts', { text: 'nem essa' });
    assert.ok(!(await posts(caio)).includes(d.id));
    await caio.api('PUT', 'me', { prefs: { posts: 'xis' } });
    assert.equal((await caio.api('GET', 'me')).prefs.posts, 'none', 'valor estranho não muda nada');
    await caio.api('PUT', 'me', { prefs: { posts: 'all' } });
    const e = await bia.api('POST', 'posts', { text: 'só pra amigos', audience: 'friends' });
    assert.ok(!(await posts(caio)).includes(e.id), 'quem não pode ver não recebe');
  });
  await t.test('arquivos', async () => {
    assert.equal((await ana.call('GET', '/media/' + pub.media[0].id)).status, 200);
    assert.equal((await client().call('GET', '/media/' + pub.media[0].id)).status, 401);
    await no(upload(bia, Buffer.from('<svg onload=alert(1)></svg>'), 'image/png'), 415);
    await no(bia.api('POST', 'posts', { text: 'x', media: [pub.media[0].id] }), 400);
    assert.equal((await ana.call('GET', '/../package.json')).headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal((await ana.call('GET', '/..%2fpackage.json')).status, 404);
  });
  await t.test('bloquear some com tudo dos dois lados', async () => {
    await caio.api('POST', 'users/bia/block', { on: true });
    await no(bia.api('GET', 'posts/' + (await caio.api('POST', 'posts', { text: 'sem bia' })).id), 404);
    assert.equal((await bia.api('GET', 'users/caio')).wall, true);
    await no(bia.api('POST', 'users/caio/follow', { on: true }), 403);
    assert.equal((await caio.api('POST', 'feed', { seen: [] })).items.some((x) => x.by.handle === 'bia'), false);
  });
  await t.test('app de computador entra pelo navegador', async () => {
    const d = client();
    const { code: c, secret } = await d.api('POST', 'device', {});
    assert.ok((await d.api('POST', 'device/take', { secret })).wait);
    await bia.api('POST', 'device/approve', { code: c.toLowerCase() });
    assert.equal((await d.api('POST', 'device/take', { secret })).me.handle, 'bia');
    assert.equal((await d.api('GET', 'me')).handle, 'bia');
    await no(client().api('POST', 'device/take', { secret }), 410);
  });
  await t.test('moderação e fim de conta', async () => {
    await no(bia.api('GET', 'admin'), 403);
    await no(bia.api('PUT', 'admin/users/bia', { admin: true }), 403);
    assert.ok((await ana.api('PUT', 'admin/users/bia', { admin: true })).people.find((p) => p.handle === 'bia').admin);
    assert.ok((await bia.api('GET', 'admin')).people.length);
    await ana.api('PUT', 'admin/users/bia', { admin: false });
    await no(bia.api('GET', 'admin'), 403);
    await bia.api('POST', 'report', { user: 'caio', reason: 'chato' }).catch(() => {});
    await ana.api('PUT', 'admin/users/caio', { banned: true });
    await no(caio.api('GET', 'me'), 403);
    assert.equal(bia.me && (await bia.api('GET', 'me/export')).conta.arroba, '@bia');
    await bia.api('DELETE', 'me', { idToken: token('bia') });
    await no(bia.api('GET', 'me'), 401);
    await no(ana.api('GET', 'users/bia'), 404);
    assert.equal((await ana.call('GET', '/media/' + pub.media[0].id)).status, 404);
  });
});
