/*
 * Leva o que a página guardou de um endereço pro outro: login, chaves das conversas (IndexedDB) e ajustes (localStorage).
 * O endereço antigo pode nem existir mais, então o app responde por ele com uma página vazia, só pra abrir o que ficou lá.
 */
const { BrowserWindow, net, session } = require('electron');

const EMPTY = '<!doctype html><title>Bismuto</title>';
const DUMP = `(async () => {
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const pack = async (v) => {
    if (v instanceof Blob) return { $: 'blob', t: v.type, d: b64(new Uint8Array(await v.arrayBuffer())) };
    if (v instanceof ArrayBuffer) return { $: 'buf', d: b64(new Uint8Array(v)) };
    if (v instanceof Uint8Array) return { $: 'u8', d: b64(v) };
    if (v instanceof Date) return { $: 'date', d: v.getTime() };
    if (v instanceof Map) return { $: 'map', d: await pack([...v]) };
    if (v instanceof Set) return { $: 'set', d: await pack([...v]) };
    if (Array.isArray(v)) return Promise.all(v.map(pack));
    if (v && typeof v === 'object') return { $: 'obj', d: await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await pack(x)])) };
    return v === undefined ? { $: 'undef' } : v;
  };
  const kv = [];
  if ((await indexedDB.databases()).some((d) => d.name === 'bismuto')) {
    const db = await new Promise((ok, no) => { const r = indexedDB.open('bismuto'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    if (db.objectStoreNames.contains('kv')) {
      const all = (what) => new Promise((ok, no) => { const r = db.transaction('kv').objectStore('kv')[what](); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      const [keys, vals] = [await all('getAllKeys'), await all('getAll')];
      for (let i = 0; i < keys.length; i++) kv.push([keys[i], await pack(vals[i])]);
    }
    db.close();
  }
  return JSON.stringify({ kv, ls: Object.entries(localStorage) });
})()`;
/** Só entra o que ainda não existe do outro lado. */
const FILL = (json) => `(async (all) => {
  const raw = (d) => Uint8Array.from(atob(d), (c) => c.charCodeAt(0));
  const open = (v) => {
    if (Array.isArray(v)) return v.map(open);
    if (!v || typeof v !== 'object') return v;
    return { blob: () => new Blob([raw(v.d)], { type: v.t }), buf: () => raw(v.d).buffer, u8: () => raw(v.d), date: () => new Date(v.d), map: () => new Map(open(v.d)), set: () => new Set(open(v.d)), undef: () => undefined, obj: () => Object.fromEntries(v.d.map(([k, x]) => [k, open(x)])) }[v.$]();
  };
  for (const [k, v] of all.ls) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
  const db = await new Promise((ok, no) => { const r = indexedDB.open('bismuto', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const had = await new Promise((ok, no) => { const r = db.transaction('kv').objectStore('kv').getAllKeys(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const t = db.transaction('kv', 'readwrite');
  let n = 0;
  for (const [k, v] of all.kv) if (!had.includes(k)) { t.objectStore('kv').put(open(v), k); n++; }
  await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  db.close();
  return n;
})(${json.replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')})`;

async function inside(url, code) {
  const w = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } });
  try { await w.loadURL(url); return await w.webContents.executeJavaScript(code); } finally { w.destroy(); }
}

/** De `from` pra `to` (origens). `to` já tem que responder em /__vazia. */
async function move(from, to) {
  if (!from || from === to) return false;
  const ses = session.defaultSession;
  const scheme = new URL(from).protocol.slice(0, -1);
  let dump;
  ses.protocol.handle(scheme, (req) => (new URL(req.url).origin === from ? new Response(EMPTY, { headers: { 'Content-Type': 'text/html' } }) : net.fetch(req, { bypassCustomProtocolHandlers: true })));
  try { dump = await inside(from + '/__vazia', DUMP); } finally { ses.protocol.unhandle(scheme); }
  await inside(to + '/__vazia', FILL(dump));
  const jar = await ses.cookies.get({ url: from });
  const old = jar.find((c) => c.name === '__Host-bz') || jar.find((c) => c.name === 'bz');
  const has = (await ses.cookies.get({ url: to })).some((c) => c.name === 'bz');
  if (old && !has) await ses.cookies.set({ url: to, name: 'bz', value: old.value, path: '/', httpOnly: true, sameSite: 'lax', expirationDate: old.expirationDate || Date.now() / 1000 + 60 * 86400 });
  await ses.cookies.flushStore();
  return true;
}
module.exports = { move };
