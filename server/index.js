/*
 * Servidor do Bismuto: entrega a página, a API e o tempo real. Feito pra ficar atrás de um túnel da Cloudflare, por isso
 * escuta só na própria máquina (127.0.0.1) e nunca precisa de porta aberta no roteador.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { loadConfig, ROOT } = require('./config');
const { openDb } = require('./db');
const { verifyToken, createSessions, createDevices } = require('./auth');
const { createMedia } = require('./media');
const { createErrors } = require('./errors');
const { createSocial } = require('./social');
const { createChat } = require('./chat');
const { createLive } = require('./live');
const { createIce } = require('./ice');
const { createMeeting } = require('./ponto');
const { createCopies } = require('./copies');
const { createAuto } = require('./auto');
const { createUpdater } = require('./updater');
const { createDownloads } = require('./baixar');
const { createLimiter } = require('./limit');
const links = require('./link-preview');
const gifs = require('./gifs');
const { createBundle } = require('./pacote');
const { createMirror } = require('./espelho');
const { createPush } = require('./push');

const VERSION = require('../package.json').version;
const RESTART = 75; // quem ligou o servidor (iniciar.js) liga de novo quando ele sai com este código
const WEB = path.join(ROOT, 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });

function json(res, status, data) {
  const buf = Buffer.from(JSON.stringify(data));
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(buf);
}

function createServer(cfg = loadConfig(), { onRestart = () => process.exit(RESTART) } = {}) {
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const db = openDb(path.join(cfg.dataDir, 'bismuto.db'));
  const sessions = createSessions(db);
  const devices = createDevices();
  const media = createMedia({ dir: path.join(cfg.dataDir, 'media'), db });
  const allow = createLimiter();
  const ice = createIce({ fixed: cfg.turn, db });
  const meeting = createMeeting({ db, firebase: cfg.firebase, authEmulator: cfg.emulator });
  const updater = createUpdater({ root: ROOT, app: !!process.env.BISMUTO_HOME });
  const downloads = createDownloads();
  const live = createLive({
    onChange(user, on) {
      if (!on) db.run('UPDATE users SET seen = ? WHERE id = ?', Date.now(), user);
      social.touchPerson(user);
    },
  });
  let publicUrl = ''; // endereço do túnel de teste, que só se sabe depois de ligar
  const social = createSocial({ site: () => publicSite(), db, media, live, preview: links.preview, fetchImage: links.fetchImage, cleanGif: gifs.clean, hasGifs: gifs.isKey(cfg.klipy), news: (id, note) => push.send(id, note) });
  const push = createPush({ db, live, user: social.userRow, site: () => publicSite(), local: !!cfg.emulator });
  const chat = createChat({
    dir: path.join(cfg.dataDir, 'chat'), json,
    user: (id) => { const u = social.userRow(id); return u && !u.banned ? u : null; },
    people: social.people, circle: social.circle, blocked: social.blocked, mayWrite: social.mayWrite, boss: (id) => !!social.userRow(id)?.admin,
    lonely: (id) => social.award(id, 'eco'), aloneMs: cfg.aloneMs,
    /** Mensagem ou chamada pra quem pode estar com o Bismuto fechado. */
    news(id, { kind, from, conv, group, n }) {
      if (!social.wants(id, kind === 'call' ? 'calls' : 'chats', from)) return;
      const body = kind === 'call' ? 'Toque pra abrir a conversa' : `${n > 1 ? `${n} mensagens novas` : 'Mandou uma mensagem'}${group ? ' num grupo' : ''}`;
      push.send(id, { title: `${social.userRow(from)?.name || 'Alguém'}${kind === 'call' ? (group ? ' começou uma chamada' : ' está te chamando') : ''}`, body, tag: conv, path: '/conversas/' + conv, chat: true, ringing: kind === 'call' });
    },
  });
  social.onPerson = (id) => chat.peopleChanged(id);
  live.onMessage = (conn, m) => {
    if (m.t !== 'chat') return;
    try {
      chat.attach(conn.chat, conn.user, m);
      conn.chat.send({ t: 'on' });
    } catch (e) { conn.chat.send({ t: 'no', code: e.code || '', error: e.message }); }
  };
  live.onClose = (conn) => chat.detach(conn.chat);
  const mirror = createMirror({ dataDir: cfg.dataDir, db, config: cfg.file, version: VERSION });
  const copies = createCopies({ dataDir: cfg.dataDir, db });
  if (cfg.backupDir) {
    copies.setDir(cfg.backupDir);
    setInterval(() => copies.run(), 6 * 3600000).unref();
  }

  // ---------- de onde vem o pedido ----------
  const local = (req) => /^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress || '');
  /** O túnel roda na mesma máquina: só dele dá pra acreditar em quem ele diz que é o visitante. */
  const passHash = crypto.createHash('sha256').update(meeting.pass).digest();
  /** O endereço fixo (.pages.dev) por onde o pedido passou, ou ''. Só vale com a senha que o site leva (conta/ponte.js). */
  const siteOf = (req) => {
    const p = req.headers['x-bismuto-via'];
    if (!p || !local(req) || !crypto.timingSafeEqual(crypto.createHash('sha256').update(String(p)).digest(), passHash)) return '';
    const h = String(req.headers['x-bismuto-host'] || '');
    return /^[a-z0-9.-]{4,100}$/.test(h) ? h : '';
  };
  let fixed = (() => { try { return JSON.parse(db.setting('site')); } catch { return null; } })() || { url: '', at: 0 };
  /** Os convites passam a levar o endereço fixo. Se o site parar de ser usado, volta o do túnel. */
  function sawSite(host) {
    if (fixed.url === 'https://' + host && Date.now() - fixed.at < 3600000) return;
    fixed = { url: 'https://' + host, at: Date.now() };
    db.set('site', JSON.stringify(fixed));
  }
  const fixedNow = () => cfg.url || (Date.now() - fixed.at < 14 * 86400000 && fixed.url) || '';
  const publicSite = () => fixedNow() || publicUrl;
  const ipOf = (req) => (siteOf(req) && String(req.headers['x-bismuto-ip'] || '').slice(0, 64)) || (local(req) && String(req.headers['cf-connecting-ip'] || '').slice(0, 64)) || req.socket.remoteAddress || '';
  /** O pedido saiu desta máquina, sem passar pelo túnel nem por outro proxy. */
  const onHost = (req) => local(req) && !['cf-connecting-ip', 'x-forwarded-for', 'x-forwarded-proto', 'forwarded'].some((h) => req.headers[h]) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '');
  const hostInfo = () => ({ host: true, url: cfg.url || publicUrl, port: server.address()?.port || cfg.port, node: process.version, up: process.uptime(), mem: process.memoryUsage().rss, online: (() => { let n = 0; live.each(() => { n++; }); return n; })(), data: cfg.dataDir, backup: copies.state, turn: ice.state.on, meeting: meeting.state, gifs: gifs.isKey(cfg.klipy), restart: !!process.send });
  const secure = (req) => cfg.url.startsWith('https:') || (local(req) && String(req.headers['x-forwarded-proto'] || '').startsWith('https'));
  const directOf = (req) => `${secure(req) ? 'https' : 'http'}://${req.headers.host}`;
  const originOf = (req) => cfg.url || (siteOf(req) ? 'https://' + siteOf(req) : directOf(req));
  function sameOrigin(req) {
    const o = req.headers.origin;
    if (!o) return false;
    if (o === originOf(req) || (siteOf(req) && o === directOf(req))) return true; // o site troca o endereço dele pelo daqui
    // mesmo com o endereço público configurado, dá pra abrir pela própria máquina
    return local(req) && !req.headers['cf-connecting-ip'] && o === 'http://' + req.headers.host;
  }
  const cookieName = (req) => (secure(req) ? '__Host-bz' : 'bz');
  function sessionOf(req) {
    const jar = String(req.headers.cookie || '').split(';').map((c) => c.trim());
    const name = cookieName(req) + '=';
    const s = sessions.find((jar.find((c) => c.startsWith(name)) || '').slice(name.length));
    if (!s) return null;
    const u = social.userRow(s.user);
    return u && { u, id: u.id, hash: s.hash };
  }
  const cookie = (req, res, token) => res.setHeader('Set-Cookie', `${cookieName(req)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? sessions.maxAge : 0}${secure(req) ? '; Secure' : ''}`);
  async function bodyOf(req, limit = 256 * 1024) {
    let n = 0;
    const parts = [];
    for await (const c of req) {
      if ((n += c.length) > limit) throw fail(413, 'Pedido grande demais');
      parts.push(c);
    }
    if (!n) return {};
    let b;
    try { b = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw fail(400, 'JSON inválido'); }
    return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
  }

  // ---------- página ----------
  const fbHost = /^[\w.-]+$/.test(cfg.firebase.authDomain) ? 'https://' + cfg.firebase.authDomain : '';
  const emu = cfg.emulator ? `http://${cfg.emulator}` : '';
  const CSP = [
    "default-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "manifest-src 'self'", "worker-src 'self'", "font-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' https://apis.google.com`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.klipy.com https://*.googleusercontent.com", "media-src 'self' blob:",
    `connect-src 'self' ws: wss: https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://apis.google.com https://api.klipy.com ${emu}`,
    `frame-src 'self' ${fbHost} ${emu} https://www.youtube-nocookie.com https://player.vimeo.com https://www.tiktok.com`,
  ].join('; ').replace(/ +/g, ' ');
  const PAGE_HEADERS = {
    'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()',
  };
  const bundle = createBundle(WEB);
  const errors = createErrors({ db, version: VERSION, where: bundle.where });
  const etags = new Map();
  function file(req, res, rel) {
    const full = path.join(WEB, rel);
    if (!full.startsWith(WEB + path.sep)) return false;
    let st;
    try { st = fs.statSync(full); } catch { return false; }
    if (!st.isFile()) return false;
    const key = full + st.mtimeMs + st.size;
    if (!etags.has(key)) etags.set(key, '"' + crypto.createHash('sha1').update(fs.readFileSync(full)).digest('base64url') + '"');
    const tag = etags.get(key);
    const ext = path.extname(full);
    const headers = { ...PAGE_HEADERS, ETag: tag, 'Cache-Control': /\.(woff2|png|jpg|ico|mp3|wasm)$/.test(ext) ? 'public, max-age=86400' : 'no-cache', 'Content-Type': TYPES[ext] || 'application/octet-stream' };
    if (secure(req)) headers['Strict-Transport-Security'] = 'max-age=31536000';
    if (req.headers['if-none-match'] && req.headers['if-none-match'].replace(/^W\//, '') === tag) { res.writeHead(304, headers); res.end(); return true; }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    if (req.method === 'HEAD') res.end();
    else fs.createReadStream(full).pipe(res);
    return true;
  }

  /** A página. Quem monta o cartão de um link (WhatsApp, Discord...) só aceita a foto com o endereço inteiro. */
  function home(req, res) {
    const base = originOf(req);
    let { html } = bundle;
    if (/^https?:\/\/[\w.:[\]-]+$/.test(base)) html = html.replace('property="og:image" content="/', () => `property="og:image" content="${base}/`);
    const tag = '"' + crypto.createHash('sha1').update(html).digest('base64url') + '"';
    const headers = { ...PAGE_HEADERS, ETag: tag, 'Cache-Control': 'no-cache', 'Content-Type': TYPES['.html'] };
    if (secure(req)) headers['Strict-Transport-Security'] = 'max-age=31536000';
    if (req.headers['if-none-match'] && req.headers['if-none-match'].replace(/^W\//, '') === tag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'Content-Length': Buffer.byteLength(html) });
    res.end(req.method === 'HEAD' ? undefined : html);
  }

  // ---------- API ----------
  /** Quem entra sem sessão. Devolve true se a rota era daqui. */
  async function outside(req, res, m, p, url) {
    const ip = ipOf(req);
    const site = siteOf(req);
    if (site) sawSite(site);
    if (m === 'GET' && p === 'config') {
      json(res, 200, { firebase: cfg.firebase, emulator: cfg.emulator, ready: !!(cfg.firebase.apiKey && cfg.firebase.projectId), open: social.isOpen(), empty: !db.get('SELECT 1 FROM users'), signup: cfg.signupUrl || '', version: VERSION, id: meeting.id, at: fixedNow() || originOf(req) });
      return true;
    }
    // o app confere se é mesmo o Bismuto de antes, sem precisar entrar
    if (m === 'GET' && p === 'prova') {
      allow('proof', ip, 240, 600);
      const c = url.searchParams.get('c') || '';
      if (!/^[\w-]{20,64}$/.test(c)) throw fail(400, 'Pedido inválido');
      json(res, 200, meeting.prove(siteOf(req) || String(req.headers.host || ''), c));
      return true;
    }
    if (m === 'GET' && p.startsWith('invite/')) {
      allow('invite', ip, 60, 600);
      const i = social.invite(p.slice(7));
      const by = i?.by && social.userRow(i.by);
      json(res, 200, i ? { ok: true, by: by ? { name: by.name, handle: by.handle } : null } : { ok: false });
      return true;
    }
    if (m === 'GET' && p === 'handle') {
      allow('handle', ip, 120, 600);
      try { social.checkHandle(url.searchParams.get('h'), sessionOf(req)?.id); json(res, 200, { ok: true }); } catch (e) { json(res, 200, { ok: false, error: e.message }); }
      return true;
    }
    if (m === 'POST' && (p === 'session' || p === 'signup')) {
      allow('login', ip, 40, 600);
      const b = await bodyOf(req);
      const who = await verifyToken(b.idToken, cfg.firebase.projectId, { emulator: !!cfg.emulator });
      let u = db.get('SELECT * FROM users WHERE uid = ?', who.uid);
      if (p === 'signup') {
        u = social.signup(who, b);
        if (/^https:\/\/[\w-]+\.googleusercontent\.com\//.test(who.photo)) {
          const got = await links.fetchImage(who.photo.replace(/=s\d+-c$/, '=s400-c')).catch(() => null);
          if (got) social.updateMe(u.id, { photo: media.put(u.id, got.type, got.buf) });
        }
      } else if (!u) { json(res, 200, { signup: true, name: who.name, verified: who.verified, open: social.isOpen() }); return true; }
      if (u.banned) throw fail(403, 'Esta conta foi suspensa por quem administra o Bismuto', 'banned');
      if (who.email && who.email !== u.email) db.run('UPDATE users SET email = ? WHERE id = ?', who.email, u.id);
      cookie(req, res, sessions.create(u.id, req.headers['user-agent']));
      json(res, 200, { me: social.self(social.userRow(u.id)) });
      return true;
    }
    // app de computador: pede um código e espera alguém confirmar no navegador
    if (m === 'POST' && p === 'device') {
      allow('device', ip, 20, 600);
      json(res, 200, devices.start());
      return true;
    }
    if (m === 'POST' && p === 'device/take') {
      allow('device-take', ip, 400, 600);
      const id = devices.take((await bodyOf(req)).secret);
      const u = id && social.userRow(id);
      if (!u || u.banned) { json(res, 200, { wait: true }); return true; }
      cookie(req, res, sessions.create(u.id, `Bismuto/ ${req.headers['user-agent'] || ''}`));
      json(res, 200, { me: social.self(u) });
      return true;
    }
    return false;
  }

  /** A última cópia que a conta de backup levou. */
  const copied = () => { try { const c = JSON.parse(db.setting('copied')); return { at: c.at, files: c.files, by: db.get('SELECT handle FROM users WHERE id = ?', c.by)?.handle || '' }; } catch { return null; } };
  const num = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
  async function api(req, res, url) {
    const m = req.method;
    const parts = url.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { throw fail(400, 'Endereço inválido'); } });
    const [, a, b, c] = parts;
    if (!['GET', 'HEAD'].includes(m) && !sameOrigin(req)) throw fail(403, 'Pedido de outro site', 'origin');
    if (await outside(req, res, m, parts.slice(1).join('/'), url)) return;
    const s = sessionOf(req);
    if (!s) throw fail(401, 'Entre pra continuar', 'login');
    if (s.u.banned) throw fail(403, 'Esta conta foi suspensa por quem administra o Bismuto', 'banned');
    const me = s.id;
    if (a !== 'backup' || !s.u.backup) allow('all', me, 1200, 60); // a cópia pede um arquivo atrás do outro
    if (a === 'chat') return chat.handle(req, res, url, parts, me);
    const ok = (data = { ok: true }) => json(res, 200, data);
    const is = (method, ...path) => m === method && path.length === parts.length - 1 && path.every((x, i) => x === '*' || x === parts[i + 1]);
    const boss = () => { if (!s.u.admin) throw fail(403, 'Só quem administra pode fazer isso'); };

    // envio de arquivo: o corpo não é JSON
    if (is('PUT', 'media', '*', 'small')) return ok(await media.receiveSmall(req, me, b));
    if (is('PUT', 'media', '*')) return ok(await media.receive(req, me, b, Number(url.searchParams.get('at'))));
    const body = ['POST', 'PUT', 'DELETE'].includes(m) ? await bodyOf(req) : {};
    const before = num(url.searchParams.get('before'));

    if (is('GET', 'me')) return ok(social.self(s.u));
    if (is('GET', 'ponto')) return ok({ ...meeting.card(), by: db.get('SELECT name FROM users WHERE admin = 1 AND banned = 0 ORDER BY created LIMIT 1')?.name || '' });
    if (is('PUT', 'me')) return ok(social.updateMe(me, body));
    if (is('GET', 'me', 'export')) return ok(social.exportMe(me));
    if (is('GET', 'home')) return ok({ stories: social.storyTray(me), tags: social.trending(me), people: social.suggest(me) });
    if (is('POST', 'logout')) { sessions.drop(s.hash); live.drop(me, [s.hash]); cookie(req, res, ''); return ok(); }
    if (is('GET', 'sessions')) return ok(sessions.list(me, s.hash));
    if (is('DELETE', 'sessions')) { live.drop(me, sessions.end(me, body.id ? String(body.id) : '', s.hash)); return ok(sessions.list(me, s.hash)); }
    if (is('POST', 'device', 'approve')) { allow('approve', me, 10, 600); devices.approve(body.code, me); return ok(); }
    // apagar a conta pede um login de agora mesmo
    if (is('DELETE', 'me')) {
      const who = await verifyToken(body.idToken, cfg.firebase.projectId, { emulator: !!cfg.emulator });
      if (who.uid !== s.u.uid) throw fail(403, 'Esse login é de outra conta');
      if (Date.now() - who.at > 10 * 60000) throw fail(403, 'Entre de novo pra confirmar que é você', 'recent');
      const near = social.circle(me);
      live.drop(me);
      chat.forget(me);
      social.deleteUser(me);
      for (const id of near) live.send(id, { t: 'person-gone', id: me });
      cookie(req, res, '');
      return ok();
    }

    // POST em vez de GET: a lista do que já está na tela pode ser grande
    if (is('POST', 'feed')) return ok(social.forYou(me, (Array.isArray(body.seen) ? body.seen : []).map(Number).filter(Number.isSafeInteger).slice(-600)));
    if (is('GET', 'following')) return ok(social.following(me, before));
    if (is('GET', 'explore')) return ok(social.explore(me));
    if (is('GET', 'search')) { allow('search', me, 90, 60); return ok(social.search(url.searchParams.get('q'), me)); }
    if (is('GET', 'tags', '*')) return ok(social.tag(b, me, before));
    if (is('GET', 'saved')) return ok(social.saved(me, before));
    if (is('GET', 'notifs')) return ok(social.notifs(me));
    if (is('POST', 'notifs', 'seen')) { social.seen(me); return ok(); }

    if (is('POST', 'posts')) { allow('post', me, 40, 600); return ok(await social.publish(me, body)); }
    if (a === 'posts' && b) {
      if (is('GET', 'posts', '*')) return ok(social.thread(b, me));
      if (is('PUT', 'posts', '*')) return ok(await social.editPost(me, b, body));
      if (is('DELETE', 'posts', '*')) { social.deletePost(me, b); return ok(); }
      if (is('GET', 'posts', '*', 'view')) return ok(social.view(social.postFor(b, me), me));
      if (is('POST', 'posts', '*', 'react')) { allow('react', me, 200, 60); return ok(social.react(me, b, body.kind)); }
      if (is('GET', 'posts', '*', 'reactors')) return ok(social.reactors(b, me));
      if (is('POST', 'posts', '*', 'repost')) return ok(social.repost(me, b, body.on));
      if (is('POST', 'posts', '*', 'save')) { social.save(me, b, body.on); return ok(); }
      if (is('POST', 'posts', '*', 'vote')) return ok(social.vote(me, b, body.opt));
    }
    if (a === 'users' && b) {
      const u = social.person(b, me);
      if (is('GET', 'users', '*')) return ok(social.profile(u, me));
      if (is('GET', 'users', '*', 'posts')) return ok(social.wall(u, me, url.searchParams.get('tab'), before));
      if (is('GET', 'users', '*', 'followers') || is('GET', 'users', '*', 'following')) return ok(social.followList(u, me, c));
      if (is('POST', 'users', '*', 'follow')) { allow('follow', me, 120, 600); social.follow(me, u, body.on); chat.peopleChanged(u.id); return ok(social.profile(u, me)); }
      if (is('POST', 'users', '*', 'block')) { social.block(me, u, body.on); chat.blockChanged(me, u.id); chat.peopleChanged(u.id); return ok(social.profile(u, me)); }
      if (is('POST', 'users', '*', 'mute')) { social.muteStories(me, u, !!body.on); return ok(social.storyTray(me)); }
      if (is('GET', 'users', '*', 'stories')) return ok({ by: social.mini(u, me), items: social.storyList(u, me) });
    }
    if (is('GET', 'blocks')) return ok(social.blockList(me));
    if (is('POST', 'erro')) { allow('erro', me, 20, 3600); errors.screen(body, req.headers['user-agent']); return ok(); }
    if (is('POST', 'report')) { allow('report', me, 20, 3600); social.report(me, body); return ok(); }

    if (is('GET', 'push')) return ok({ key: push.key });
    if (is('POST', 'push')) { allow('push', me, 60, 3600); push.add(me, s.hash, body); return ok(); }
    if (is('DELETE', 'push')) { push.remove(me, body.endpoint); return ok(); }

    if (is('GET', 'stories')) return ok(social.storyTray(me));
    if (is('POST', 'stories')) { allow('story', me, 30, 3600); social.addStory(me, body); return ok(social.storyTray(me)); }
    if (is('POST', 'stories', '*', 'seen')) { social.storySeen(b, me, body.kind); return ok(); }
    if (is('GET', 'stories', '*')) return ok(social.story(b, me));
    if (is('DELETE', 'stories', '*')) { social.deleteStory(me, b); return ok(); }

    if (is('POST', 'media')) { allow('media', me, 200, 3600); return ok(await media.reserve(me, body)); }
    if (is('GET', 'preview')) { allow('preview', me, 60, 600); return ok({ card: await links.preview(String(url.searchParams.get('u') || '')) }); }
    if (is('GET', 'gifs')) { allow('gifs', me, 90, 600); return ok(await gifs.search(cfg.klipy, url.searchParams.get('q') || '', url.searchParams.get('page'))); }
    if (is('POST', 'gifs', 'shared')) { gifs.shared(cfg.klipy, String(body.slug || ''), body.q); return ok(); }
    if (is('GET', 'ice')) return ok(await ice.list());

    if (is('GET', 'invites')) return ok(social.invites(me));
    if (is('POST', 'invites')) { const code = social.newInvite(me, body.max); return ok({ code, url: `${originOf(req)}/convite/${code}` }); }
    if (is('DELETE', 'invites', '*')) { social.dropInvite(me, b); return ok(); }

    if (a === 'backup') {
      if (!s.u.backup) throw fail(403, 'Só a conta de backup pode copiar os dados');
      if (is('GET', 'backup')) { allow('backup', me, 20, 3600); return ok(await mirror.list()); }
      if (is('POST', 'backup')) { db.set('copied', JSON.stringify({ at: Date.now(), by: me, files: num(body.files) || 0 })); return ok(); }
      if (m === 'GET') return await mirror.send(req, res, b, c, parts[4]);
    }
    if (a === 'admin') {
      boss();
      if (is('GET', 'admin')) return ok({ ...social.admin(me), turn: ice.state, auto: auto.state, backup: copies.state, copied: copied(), errors: errors.list(), version: VERSION });
      if (is('PUT', 'admin')) {
        if (body.turn !== undefined) { await ice.save(body.turn); return ok({ turn: ice.state }); }
        if (body.auto !== undefined) { auto.set(!!body.auto); return ok({ auto: auto.state }); }
        if (body.open !== undefined) db.set('open', body.open ? '1' : '0');
        if (body.invites !== undefined) db.set('invites', body.invites === 'admin' ? 'admin' : 'all');
        return ok(social.admin(me));
      }
      if (is('PUT', 'admin', 'users', '*')) {
        const id = social.rank(me, c, body);
        if (body.banned) live.drop(id);
        return ok(social.admin(me));
      }
      if (is('DELETE', 'admin', 'errors')) { errors.clear(); return ok({ errors: [] }); }
      if (is('DELETE', 'admin', 'reports', '*')) { social.closeReport(c); return ok(social.admin(me)); }
      if (is('GET', 'admin', 'host')) return ok(onHost(req) ? hostInfo() : { host: false });
      if (is('POST', 'admin', 'host')) {
        if (!onHost(req)) throw fail(403, 'Só no computador que hospeda o Bismuto');
        if (body.do === 'backup') { await copies.run(); return ok(hostInfo()); }
        if (body.do === 'restart' && process.send) { ok({ restart: true }); setTimeout(() => close().then(onRestart), 300); return; } // quem ligou este servidor liga de novo
        throw fail(400, 'Não sei fazer isso');
      }
      if (is('GET', 'admin', 'update')) return ok(await updater.status(url.searchParams.has('force')));
      if (is('POST', 'admin', 'update')) {
        const changed = await updater.apply();
        ok({ restart: changed });
        if (changed) setTimeout(() => close().then(onRestart), 500);
        return;
      }
    }
    throw fail(404, 'Rota não encontrada');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (!['GET', 'HEAD'].includes(req.method)) throw fail(405, 'Método não aceito');
      if (url.pathname.startsWith('/media/')) {
        const s = sessionOf(req);
        if (!s || s.u.banned) throw fail(401, 'Entre pra continuar', 'login');
        return await media.send(req, res, url.pathname.slice(7), url.searchParams.has('p'));
      }
      const app = url.pathname.startsWith('/baixar/') && url.pathname.slice(8);
      if (app && downloads.has(app)) { res.writeHead(302, { Location: await downloads.link(app), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); return res.end(); }
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (rel === 'index.html') return home(req, res);
      if (rel.startsWith('pacote/') && bundle.send(req, res, url.pathname, PAGE_HEADERS)) return;
      if (rel && !rel.includes('\0') && file(req, res, rel)) return;
      if (/\.\w{2,5}$/.test(rel) && !rel.startsWith('@')) throw fail(404, 'Arquivo não encontrado');
      home(req, res);
    } catch (e) {
      if (!e.status) {
        console.error('[servidor]', req.method, req.url.split('?')[0], e);
        errors.server(e, `${req.method} ${req.url.split('?')[0].split('/').slice(0, 4).join('/')}`);
      }
      if (res.headersSent) return res.destroy();
      if (!req.complete) res.setHeader('Connection', 'close');
      json(res, e.status || 500, { error: e.status ? e.message : 'Alguma coisa deu errado no servidor', code: e.code && e.status ? e.code : undefined });
    }
  });
  server.requestTimeout = 10 * 60000; // pedaço de arquivo em internet lenta
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const s = req.url.split('?')[0] === '/ws' && sameOrigin(req) && sessionOf(req);
    if (!s || s.u.banned) return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    live[/[?&]vigia=1/.test(req.url) ? 'watch' : 'accept'](req, socket, head, { user: s.id, hash: s.hash });
  });

  /** Ninguém entrou ainda: o primeiro convite sai no terminal, e quem usar vira quem administra. */
  function firstInvite() {
    if (db.get('SELECT 1 FROM users')) return null;
    let code = db.setting('first');
    if (!social.invite(code)) { code = social.newInvite(null, 1); db.set('first', code); }
    return code;
  }
  let closing = null;
  const auto = createAuto({ db, updater, can: !!process.send && !process.env.BISMUTO_HOME, busy: () => chat.calling, backup: async () => { await copies.run(); if (copies.state.error) throw new Error('Não consegui fazer a cópia dos dados antes: ' + copies.state.error); }, restart: () => setTimeout(() => close().then(onRestart), 500) });
  function close() {
    return (closing ||= (async () => {
      auto.close();
      meeting.close();
      push.close();
      live.close();
      chat.close();
      await new Promise((r) => { server.close(r); server.closeAllConnections(); });
      db.close();
    })());
  }
  function setPublicUrl(url) {
    if (!/^https:\/\/[\w.-]+$/.test(url) || url === publicUrl) return;
    publicUrl = url;
    meeting.publish(cfg.url || publicUrl);
    live.each((u) => live.send(u, { t: 'site', url: publicSite() }));
  }
  if (cfg.url) meeting.publish(cfg.url);
  return {
    cfg, server, db, social, chat, live, meeting, close, firstInvite, setPublicUrl,
    listen: () => new Promise((ok, no) => { server.once('error', no); server.listen(cfg.port, cfg.host, () => ok(server.address().port)); }),
  };
}

module.exports = { createServer, RESTART };

if (require.main === module) {
  let app;
  try { app = createServer(); } catch (e) { console.error(e.message); process.exit(1); }
  app.listen().then((port) => {
    const here = `http://localhost:${port}`;
    console.log(`Bismuto ${VERSION} no ar em ${app.cfg.url || here}`);
    if (app.cfg.emulator) console.log('ATENÇÃO: login de teste ligado (FIREBASE_AUTH_EMULATOR_HOST). Nunca use assim na internet.');
    if (!app.cfg.firebase.projectId) console.log('Falta configurar o Firebase: copie bismuto.config.example.json pra bismuto.config.json e siga o README.');
    const code = app.firstInvite();
    if (code) console.log(`\nNinguém entrou ainda. A primeira conta administra o Bismuto. Crie a sua por aqui:\n  ${app.cfg.url || here}/convite/${code}\n`);
  }, (e) => {
    console.error(e.code === 'EADDRINUSE' ? `A porta ${app.cfg.port} já está em uso. O Bismuto já está aberto?` : e.message);
    process.exit(1);
  });
  const bye = () => app.close().then(() => process.exit(0));
  process.on('message', (m) => { if (m && m.publicUrl) app.setPublicUrl(String(m.publicUrl)); if (m && m.stop) bye(); });
  process.on('disconnect', bye); // quem ligou este servidor caiu
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, bye);
}
