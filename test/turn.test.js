const test = require('node:test');
const assert = require('node:assert');
const { boot } = require('./helpers');

test('a chave do TURN só entra se a Cloudflare aceitar, só quem administra mexe, e o segredo nunca volta', async (t) => {
  const real = global.fetch;
  t.after(() => { global.fetch = real; });
  const seen = [];
  global.fetch = (u, o) => {
    if (!String(u).startsWith('https://rtc.live.cloudflare.com/')) return real(u, o);
    seen.push([String(u), o.headers.Authorization]);
    if (o.headers.Authorization !== 'Bearer ' + 'b'.repeat(40)) return Promise.resolve(new Response('{}', { status: 401 }));
    return Promise.resolve(Response.json({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' }] }));
  };
  const { app, join } = await boot(t);
  const ana = await join('ana', app.firstInvite());
  const bia = await join('bia', (await ana.api('POST', 'invites', {})).code);
  const good = { keyId: 'a'.repeat(32), token: 'b'.repeat(40) };

  assert.equal((await ana.api('GET', 'ice')).turn, false);
  await assert.rejects(bia.api('PUT', 'admin', { turn: good }), (e) => e.status === 403);
  await assert.rejects(ana.api('PUT', 'admin', { turn: { ...good, token: 'x' } }), (e) => e.status === 400);
  await assert.rejects(ana.api('PUT', 'admin', { turn: { ...good, token: 'c'.repeat(40) } }), (e) => e.status === 400);
  assert.deepEqual((await ana.api('GET', 'admin')).turn, { on: false, fixed: false }, 'chave recusada não fica guardada');

  assert.deepEqual(await ana.api('PUT', 'admin', { turn: good }), { turn: { on: true, fixed: false } });
  assert.ok(!JSON.stringify(await ana.api('GET', 'admin')).includes(good.token));
  const ice = await bia.api('GET', 'ice');
  assert.equal(ice.turn, true);
  assert.equal(ice.iceServers[1].credential, 'c');
  assert.ok(!JSON.stringify(ice).includes(':53'), 'o navegador bloqueia a porta 53');
  assert.equal(seen.length, 2, 'a senha temporária é reaproveitada');

  await ana.api('PUT', 'admin', { turn: null });
  assert.equal((await bia.api('GET', 'ice')).turn, false);
});
