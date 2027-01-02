const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

/** Servidor numa pasta temporária, com login de teste, e um jeito curto de falar com ele. */
async function boot(t, over = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-'));
  const app = createServer({ port: 0, host: '127.0.0.1', url: '', dataDir: dir, firebase: { apiKey: 'k', authDomain: '', projectId: 'demo', appId: '' }, emulator: 'localhost:9099', turn: {}, backupDir: '', ...over });
  const port = await app.listen();
  const base = `http://127.0.0.1:${port}`;
  t.after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const token = (uid, extra) => {
    const now = Math.floor(Date.now() / 1000);
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return `${enc({ alg: 'none' })}.${enc({ aud: 'demo', iss: 'https://securetoken.google.com/demo', sub: uid, email: uid + '@x.test', iat: now, auth_time: now, exp: now + 3600, ...extra })}.`;
  };
  function client() {
    let cookie = '';
    const call = async (method, p, body, headers = {}) => {
      const r = await fetch(base + p, { method, headers: { Origin: base, Cookie: cookie, ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
      const set = r.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return r;
    };
    const api = async (method, p, body, headers) => {
      const r = await call(method, '/api/' + p, body, headers);
      const j = await r.json();
      if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status, code: j.code });
      return j;
    };
    return { call, api, get cookie() { return cookie; } };
  }
  /** Cria uma pessoa, pelo convite `invite`. */
  async function join(handle, invite) {
    const c = client();
    c.me = (await c.api('POST', 'signup', { idToken: token(handle), handle, name: handle[0].toUpperCase() + handle.slice(1), invite })).me;
    return c;
  }
  return { app, base, dir, token, client, join };
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function upload(c, buf = PNG, type = 'image/png') {
  const { id } = await c.api('POST', 'media', { type, size: buf.length, w: 1, h: 1 });
  const r = await c.api('PUT', `media/${id}?at=0`, new Uint8Array(buf));
  return r.id;
}
module.exports = { boot, upload, PNG };
