/** Login e Firestore de mentira, com o mesmo REST e as mesmas regras de firestore.rules. */
const http = require('http');
exports.fake = async (t) => {
  const users = new Map(); const docs = new Map(); const st = { users, docs, gets: 0, writes: 0, off: false };
  const srv = http.createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c;
    const send = (s, o) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (st.off) return send(404, { error: { message: 'The database (default) does not exist' } });
    const u = new URL(q.url, 'http://x'); const j = b ? JSON.parse(b) : {};
    if (u.pathname.endsWith(':signUp')) { if (users.has(j.email)) return send(400, { error: { message: 'EMAIL_EXISTS' } }); users.set(j.email, { p: j.password, id: 'uid' + users.size }); return send(200, { localId: users.get(j.email).id, idToken: 'tok-' + users.get(j.email).id, expiresIn: '3600' }); }
    if (u.pathname.endsWith(':signInWithPassword')) { const x = users.get(j.email); return x && x.p === j.password ? send(200, { localId: x.id, idToken: 'tok-' + x.id, expiresIn: '3600' }) : send(400, { error: { message: 'INVALID' } }); }
    const m = /^\/v1\/projects\/demo\/databases\/\(default\)\/documents\/pontos\/([\w-]+)$/.exec(u.pathname);
    if (!m) return send(404, { error: { message: 'rota' } });
    if (q.method === 'GET') { st.gets++; return docs.has(m[1]) ? send(200, { fields: docs.get(m[1]) }) : send(404, { error: { message: 'NOT_FOUND' } }); }
    if (q.method === 'PATCH') { const v = j.fields?.v?.stringValue; if (q.headers.authorization !== 'Bearer tok-' + m[1] || Object.keys(j.fields).join() !== 'v' || typeof v !== 'string' || v.length >= 2000) return send(403, { error: { message: 'PERMISSION_DENIED' } }); st.writes++; docs.set(m[1], j.fields); return send(200, {}); }
    send(405, {});
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  return Object.assign(st, { host: '127.0.0.1:' + srv.address().port });
};
