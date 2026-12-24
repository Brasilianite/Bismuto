const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { verifyToken } = require('../server/auth');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const good = { aud: 'p', iss: 'https://securetoken.google.com/p', sub: 'u1', email: 'a@b.c', email_verified: true, iat: now, auth_time: now, exp: now + 3600 };
function make(claims, head = {}, key = privateKey) {
  const body = `${enc({ alg: 'RS256', kid: 'k1', ...head })}.${enc({ ...good, ...claims })}`;
  return `${body}.${crypto.sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}
const opts = { getCert: async (kid) => (kid === 'k1' ? publicKey : null) };

test('aceita o token certo e recusa o resto', async () => {
  assert.deepEqual((await verifyToken(make({}), 'p', opts)).uid, 'u1');
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  for (const bad of [make({ aud: 'x' }), make({ iss: 'x' }), make({ exp: now - 100 }), make({ sub: '' }), make({ iat: now + 900 }), make({}, { kid: 'k2' }), make({}, { alg: 'none' }), make({}, {}, other), `${enc({ alg: 'none' })}.${enc(good)}.`, 'a.b', '']) {
    await assert.rejects(verifyToken(bad, 'p', opts), { status: 401 });
  }
  await assert.rejects(verifyToken(make({}), '', opts), { status: 401 });
});
