/*
 * A parte social: pessoas, publicações, comentários, reações, momentos, avisos, busca, convites e moderação.
 * Tudo que sai daqui passa por `canSee` ou pelo filtro VIS: bloqueio vale pros dois lados e publicação "só amigos"
 * aparece só pra quem se segue dos dois lados.
 */
const crypto = require('crypto');
const { BADGES, earned } = require('./badges');

const HOUR = 3600000;
const DAY = 24 * HOUR;
const REACTIONS = ['brilho', 'amei', 'haha', 'uau', 'triste', 'bravo'];
/** Uma das prontas, ou um emoji só. */
const isReaction = (k) => REACTIONS.includes(k) || (typeof k === 'string' && k.length < 40 && /^\p{RGI_Emoji}$/v.test(k));
const MAX_TEXT = 2000;
const STORY_BG = /^[a-z]{3,20}-[1-5]$/; // tema de quem publicou e qual das cinco cores dele (web/js/moments.js)
const STORY_FOR = ['all', 'following', 'friends']; // todos, quem eu sigo, quem eu sigo e me segue
const RESERVED = new Set('admin api bismuto brasilianite ajuda suporte explorar avisos conversas salvos momentos ajustes sistema moderacao media ws todos all'.split(' '));
const PRESENCE = ['online', 'away', 'dnd', 'invisible'];

const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });
const fold = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const text = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, n);
const parse = (s, or = null) => { try { return s ? JSON.parse(s) : or; } catch { return or; } };
const tagsOf = (t) => [...new Set([...t.matchAll(/(?:^|[^\p{L}\p{N}_&/#])#([\p{L}\p{N}_]{2,40})/gu)].map((m) => fold(m[1])).filter((x) => /\p{L}/u.test(x)))].slice(0, 10);
const handlesOf = (t) => [...new Set([...t.matchAll(/(?:^|[^\w@/.])@([a-z0-9_.]{3,20})/gi)].map((m) => m[1].toLowerCase().replace(/\.+$/, '')))].slice(0, 20);

/** O que a pessoa `?1` pode ver, pra uma publicação `p` cujo autor é `u`. */
const VIS = `p.deleted = 0 AND u.banned = 0
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.a = ?1 AND b.b = p.by) OR (b.a = p.by AND b.b = ?1))
  AND (p.by = ?1 OR p.audience = 'all' OR (EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = p.by) AND EXISTS (SELECT 1 FROM follows f WHERE f.a = p.by AND f.b = ?1)))`;
const POSTS = 'posts p JOIN users u ON u.id = p.by';

/** live: { online(id), send(id, evento), each(fn) }, preview(url) e gifs opcionais nos testes */
function createSocial({ site = () => '', db, media, live, preview = async () => null, fetchImage = async () => null, cleanGif = () => null, now = Date.now, hasGifs = false, news = () => {} }) {
  db.raw.function('fold', { deterministic: true }, fold);

  // ---------- pessoas ----------
  const userRow = (id) => (id ? db.get('SELECT * FROM users WHERE id = ?', id) : null);
  const byHandle = (h) => db.get('SELECT * FROM users WHERE handle = ?', String(h || '').replace(/^@/, ''));
  const follows = (a, b) => !!db.get('SELECT 1 FROM follows WHERE a = ? AND b = ?', a, b);
  const blocked = (a, b) => !!db.get('SELECT 1 FROM blocks WHERE a = ? AND b = ?', a, b);
  const apart = (a, b) => a !== b && (blocked(a, b) || blocked(b, a));
  const friends = (a, b) => follows(a, b) && follows(b, a);
  const src = (id) => (id ? '/media/' + id : '');
  const moodOf = (u) => (u.mood && (!u.mood_until || u.mood_until > now()) ? u.mood : '');
  function presenceOf(u, me) {
    if (u.id === me) return u.presence;
    if (!live.online(u.id) || u.presence === 'invisible' || apart(u.id, me)) return 'offline';
    return u.presence;
  }
  const mini = (u, me) => ({ id: u.id, handle: u.handle, name: u.name, photo: src(u.photo), on: presenceOf(u, me) });
  /** O que as conversas mostram de cada pessoa. */
  function people(me, ids) {
    return ids.map(userRow).filter(Boolean).map((u) => {
      const p = mini(u, me);
      return { ...p, following: follows(me, u.id), online: p.on !== 'offline', mood: p.on === 'offline' && u.id !== me ? '' : moodOf(u), blocked: blocked(me, u.id), banned: !!u.banned };
    });
  }
  const count = (sql, ...a) => db.get(sql, ...a).n;
  /** As escolhas da conta. `posts`, `social`, `chats` e `calls`: de quem a pessoa quer aviso. Só `posts` é conferido aqui; os outros, na tela. */
  const PREFS = { dm: ['all', 'follow'], posts: ['all', 'follow', 'none'], social: ['all', 'follow', 'none'], chats: ['all', 'follow', 'none'], calls: ['all', 'follow', 'none'] };
  const prefsOf = (u, change = {}) => { const was = parse(u.prefs, {}); return Object.fromEntries(Object.entries(PREFS).map(([k, ok]) => [k, [change?.[k], was[k]].find((v) => ok.includes(v)) || 'all'])); };
  /** A pessoa quer aviso de `what` vindo de `from`? */
  const wants = (id, what, from) => { const v = prefsOf(userRow(id))[what]; return v === 'all' || (v === 'follow' && follows(id, from)); };
  function profile(u, me) {
    const mine = u.id === me;
    const wall = !mine && blocked(u.id, me); // quem me bloqueou: só o básico, sem dizer o motivo
    if (wall) return { ...mini(u, me), wall: true };
    return {
      ...mini(u, me), bio: u.bio, link: u.link, cover: src(u.cover), created: u.created, mood: mine || presenceOf(u, me) !== 'offline' ? moodOf(u) : '',
      moodUntil: mine ? u.mood_until : 0, admin: !!u.admin, badges: badgeList(u), me: mine,
      ...(u.backup && (mine || userRow(me)?.admin) ? { backup: true } : {}), // essa conta baixa tudo: só ela e quem administra ficam sabendo
      following: !mine && follows(me, u.id), follower: !mine && follows(u.id, me), blocked: !mine && blocked(me, u.id),
      n: {
        posts: count(`SELECT COUNT(*) n FROM ${POSTS} WHERE ${VIS} AND p.by = ?2 AND p.parent IS NULL`, me, u.id),
        followers: count('SELECT COUNT(*) n FROM follows f JOIN users u ON u.id = f.a WHERE f.b = ? AND u.banned = 0', u.id),
        following: count('SELECT COUNT(*) n FROM follows f JOIN users u ON u.id = f.b WHERE f.a = ? AND u.banned = 0', u.id),
      },
      story: storyState(u.id, me),
      mutual: mine ? [] : db.all('SELECT u.* FROM follows x JOIN follows y ON y.a = x.b AND y.b = ?2 JOIN users u ON u.id = x.b WHERE x.a = ?1 AND u.banned = 0 LIMIT 3', me, u.id).map((x) => mini(x, me)),
    };
  }
  const badgeList = (u) => { const have = parse(u.badges, {}); return BADGES.filter((b) => have[b.id]).map((b) => ({ id: b.id, at: have[b.id] })); };
  function self(u) {
    return { ...profile(u, u.id), email: u.email, prefs: prefsOf(u), unseen: unseen(u.id), presence: u.presence, gifs: hasGifs, site: site(), backup: !!u.backup };
  }
  function person(handle, me) {
    const u = byHandle(handle);
    if (!u || u.banned) throw fail(404, 'Não achei essa pessoa');
    return u;
  }
  function checkHandle(h, me) {
    h = String(h || '').trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_][a-z0-9_.]{1,18}[a-z0-9_]$/.test(h) || h.includes('..')) throw fail(400, 'O @ precisa ter de 3 a 20 letras sem acento, números, ponto ou _', 'handle');
    if (RESERVED.has(h)) throw fail(409, 'Esse @ não pode ser usado', 'handle');
    const u = byHandle(h);
    if (u && u.id !== me) throw fail(409, 'Já tem alguém com esse @', 'handle');
    return h;
  }
  /** Alguém mudou: quem está por perto vê na hora. */
  let onPerson = () => {};
  function touchPerson(id) {
    onPerson(id);
    const u = userRow(id);
    if (!u) return;
    live.each((dev) => { if (dev === id || follows(dev, id) || follows(id, dev)) live.send(dev, { t: 'person', p: { ...mini(u, dev), ...(dev === id ? { admin: !!u.admin, backup: !!u.backup } : {}), mood: presenceOf(u, dev) === 'offline' && dev !== id ? '' : moodOf(u) } }); });
  }

  // ---------- entrada ----------
  function invite(code) {
    const i = db.get('SELECT i.*, u.banned FROM invites i LEFT JOIN users u ON u.id = i.by WHERE i.code = ?', String(code || ''));
    return i && !i.banned && i.expires > now() && i.uses < i.max ? i : null;
  }
  const isOpen = () => db.setting('open') === '1';
  function signup(who, body) {
    if (db.get('SELECT 1 FROM users WHERE uid = ?', who.uid)) throw fail(409, 'Essa conta já existe. Entre de novo');
    const inv = invite(body.invite);
    if (!inv && !isOpen()) throw fail(403, body.invite ? 'Esse convite venceu ou já foi usado. Peça outro' : 'O Bismuto está só com convite. Peça um link pra quem já está dentro', 'invite');
    // convite é prova de que alguém conhece a pessoa; com o cadastro aberto, só com e-mail confirmado
    if (!inv && !who.verified) throw fail(403, 'Confirme seu e-mail pra criar a conta', 'verify');
    const handle = checkHandle(body.handle);
    const name = line(body.name, 40);
    if (!name) throw fail(400, 'Escreva seu nome');
    const id = crypto.randomBytes(8).toString('hex');
    db.tx(() => {
      const first = !count('SELECT COUNT(*) n FROM users');
      db.run('INSERT INTO users (id, uid, email, handle, name, created, seen, admin, invited_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, who.uid, who.email, handle, name, now(), now(), first ? 1 : 0, inv?.by || null);
      if (inv) db.run('UPDATE invites SET uses = uses + 1 WHERE code = ?', inv.code);
      // quem convidou e quem chegou já começam se seguindo: ninguém abre o app e encontra a tela vazia
      if (inv?.by) for (const [a, b] of [[id, inv.by], [inv.by, id]]) db.run('INSERT OR IGNORE INTO follows (a, b, at) VALUES (?, ?, ?)', a, b, now());
    });
    if (inv?.by) { notify(inv.by, 'joined', id); award(inv.by); }
    award(id);
    return userRow(id);
  }

  // ---------- publicações ----------
  const postRow = (id) => (Number.isSafeInteger(Number(id)) ? db.get('SELECT * FROM posts WHERE id = ?', Number(id)) : null);
  function canSee(me, p) {
    if (!p || p.deleted) return false;
    const u = userRow(p.by);
    if (!u || u.banned || apart(me, p.by)) return false;
    if (p.root) return canSee(me, postRow(p.root)); // comentário segue a publicação
    return p.by === me || p.audience === 'all' || friends(me, p.by);
  }
  function postFor(id, me) {
    const p = postRow(id);
    if (!canSee(me, p)) throw fail(404, 'Essa publicação não existe mais ou não está disponível pra você');
    return p;
  }
  // O que `thread` mostra pra ?2: comentário de conta suspensa ou com bloqueio some, com as respostas dele. O número tem que bater com a tela
  const SHOWN = '(c.deleted = 1 OR (u.banned = 0 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.a = ?2 AND b.b = c.by) OR (b.a = c.by AND b.b = ?2))))';
  const COMMENTS = `WITH RECURSIVE ok(id, del) AS (
    SELECT c.id, c.deleted FROM posts c JOIN users u ON u.id = c.by WHERE c.parent = ?1 AND ${SHOWN}
    UNION ALL SELECT c.id, c.deleted FROM ok JOIN posts c ON c.parent = ok.id JOIN users u ON u.id = c.by WHERE ${SHOWN}
  ) SELECT COUNT(*) n FROM ok WHERE del = 0`;
  /** Os números de uma publicação, do jeito que `me` vê. */
  function counts(id, me) {
    const by = {};
    let re = 0;
    for (const r of db.all('SELECT kind, COUNT(*) n FROM reactions WHERE post = ? GROUP BY kind', id)) { by[r.kind] = r.n; re += r.n; }
    return {
      re, by,
      com: count(COMMENTS, id, me),
      rep: count('SELECT COUNT(*) n FROM reposts WHERE post = ?', id) + count('SELECT COUNT(*) n FROM posts WHERE quote = ? AND deleted = 0', id),
    };
  }
  function pollView(p, me) {
    const poll = parse(p.poll);
    if (!poll) return null;
    const mine = db.get('SELECT opt FROM votes WHERE post = ? AND user = ?', p.id, me)?.opt ?? null;
    const over = poll.ends <= now();
    const show = mine !== null || over || p.by === me;
    const n = poll.opts.map(() => 0);
    let total = 0;
    for (const v of db.all('SELECT opt, COUNT(*) n FROM votes WHERE post = ? GROUP BY opt', p.id)) { n[v.opt] = v.n; total += v.n; }
    return { opts: poll.opts.map((t, i) => ({ t, n: show ? n[i] : null })), total, mine, ends: poll.ends, over };
  }
  function view(p, me, { quote = true, via = null } = {}) {
    const u = userRow(p.by);
    const out = { id: p.id, by: mini(u, me), at: p.at, edited: p.edited, parent: p.parent, root: p.root, deleted: !!p.deleted };
    if (p.deleted) return { ...out, by: null, text: '', media: [] };
    Object.assign(out, {
      text: p.text, audience: p.audience, media: parse(p.media, []), gif: parse(p.gif), link: parse(p.link), poll: pollView(p, me), counts: counts(p.id, me),
      mine: db.get('SELECT kind FROM reactions WHERE post = ? AND user = ?', p.id, me)?.kind || null,
      saved: !!db.get('SELECT 1 FROM saves WHERE post = ? AND user = ?', p.id, me),
      reposted: !!db.get('SELECT 1 FROM reposts WHERE post = ? AND user = ?', p.id, me),
      names: Object.fromEntries(handlesOf(p.text).map((h) => byHandle(h)).filter((x) => x && !x.banned).map((x) => [x.handle.toLowerCase(), x.name])),
    });
    if (quote && p.quote) {
      const q = postRow(p.quote);
      out.quote = canSee(me, q) ? view(q, me, { quote: false }) : { gone: true };
    }
    if (via) { const v = userRow(via); out.via = mini(v, me); }
    if (!p.parent) out.top = topComment(p, me);
    return out;
  }
  /** O comentário mais querido aparece junto da publicação. */
  function topComment(p, me) {
    const c = db.get(`SELECT p.*, (SELECT COUNT(*) FROM reactions r WHERE r.post = p.id) n FROM ${POSTS} WHERE p.parent = ?2 AND p.deleted = 0 AND u.banned = 0 AND p.text != ''
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.a = ?1 AND b.b = p.by) OR (b.a = p.by AND b.b = ?1)) ORDER BY n DESC, p.id DESC LIMIT 1`, me, p.id);
    return c && c.n >= 1 ? { id: c.id, by: mini(userRow(c.by), me), text: c.text.slice(0, 200) } : null;
  }
  /** Confere uma enquete nova. */
  function cleanPoll(v) {
    if (!v) return null;
    const opts = (Array.isArray(v.opts) ? v.opts : []).map((o) => line(o, 60)).filter(Boolean);
    if (opts.length < 2 || opts.length > 6) throw fail(400, 'A enquete precisa de 2 a 6 opções');
    if (new Set(opts.map(fold)).size !== opts.length) throw fail(400, 'Tem opção repetida na enquete');
    const hours = Number(v.hours);
    if (![1, 6, 24, 72, 168].includes(hours)) throw fail(400, 'Prazo da enquete inválido');
    return { opts, ends: now() + hours * HOUR };
  }
  async function linkFor(by, url) {
    if (!url) return null;
    const c = await preview(String(url)).catch(() => null);
    if (!c) return null;
    if (c.type === 'x') return { url: String(url), site: 'X', title: 'Publicação no X', text: '', image: '', embed: '' };
    let image = '';
    if (c.image) {
      // a foto vem pro nosso servidor: assim quem lê o feed não entrega o próprio IP pro site
      const got = await fetchImage(c.image).catch(() => null);
      if (got) { image = media.put(by, got.type, got.buf); db.run('UPDATE media SET used = 1 WHERE id = ?', image); }
    }
    return { url: c.url, site: c.site, title: c.title, text: c.text, image, embed: c.embed || '', tall: !!c.tall };
  }
  function mentionsOf(t, me, p) {
    return handlesOf(t).map(byHandle).filter((u) => u && u.id !== me && canSee(u.id, p)).map((u) => u.id);
  }
  async function publish(me, body) {
    const t = text(body.text, MAX_TEXT);
    const parent = body.parent ? postFor(body.parent, me) : null;
    const quote = body.quote ? postFor(body.quote, me) : null;
    if (quote && quote.audience !== 'all') throw fail(403, 'Quem publicou deixou isso só pra amigos');
    const root = parent ? postRow(parent.root || parent.id) : null;
    const poll = parent ? null : cleanPoll(body.poll);
    const gif = cleanGif(body.gif);
    const ids = Array.isArray(body.media) ? body.media : [];
    if (ids.length > (parent ? 1 : 8)) throw fail(400, parent ? 'Um comentário leva só uma foto ou vídeo' : 'Máximo de 8 fotos ou vídeos');
    if (!t && !ids.length && !gif && !poll) throw fail(400, 'Escreva alguma coisa ou coloque uma foto');
    if (poll && !t) throw fail(400, 'Escreva a pergunta da enquete');
    const link = !ids.length && !gif && !poll ? await linkFor(me, body.link) : null;
    const audience = root ? root.audience : body.audience === 'friends' ? 'friends' : 'all';
    const id = db.tx(() => {
      const files = media.use(me, ids);
      const { lastInsertRowid } = db.run('INSERT INTO posts (by, at, text, parent, root, quote, audience, media, gif, poll, link) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        me, now(), t, parent?.id ?? null, root?.id ?? null, quote?.id ?? null, audience, files.length ? JSON.stringify(files) : null, gif ? JSON.stringify(gif) : null, poll ? JSON.stringify(poll) : null, link ? JSON.stringify(link) : null);
      const n = Number(lastInsertRowid);
      if (!parent) for (const tag of tagsOf(t)) db.run('INSERT OR IGNORE INTO tags (tag, post, at) VALUES (?, ?, ?)', tag, n, now());
      return n;
    });
    const p = postRow(id);
    const told = new Set([me]);
    const tell = (user, kind) => { if (!told.has(user)) { told.add(user); notify(user, kind, me, { post: id }); } };
    if (parent) tell(parent.by, parent.parent ? 'reply' : 'comment');
    if (quote) tell(quote.by, 'quote');
    for (const u of mentionsOf(t, me, p)) tell(u, 'mention');
    if (!parent) db.tx(() => {
      for (const u of db.all('SELECT id, prefs FROM users WHERE banned = 0')) {
        const { posts } = prefsOf(u);
        if (posts !== 'none' && (posts === 'all' || follows(u.id, me)) && canSee(u.id, p)) tell(u.id, 'post');
      }
    });
    if (parent) bump(root.id);
    else live.each((dev) => { if (dev !== me && canSee(dev, p)) live.send(dev, { t: 'post', id, by: mini(userRow(me), dev), following: follows(dev, me) }); });
    if (quote) bump(quote.id);
    award(me);
    return view(p, me);
  }
  async function editPost(me, id, body) {
    const p = postFor(id, me);
    if (p.by !== me) throw fail(403, 'Só dá pra mudar o que é seu');
    const t = text(body.text, MAX_TEXT);
    if (!t && !p.media && !p.gif) throw fail(400, 'Escreva alguma coisa');
    if (p.poll && t !== p.text && count('SELECT COUNT(*) n FROM votes WHERE post = ?', p.id)) throw fail(409, 'Já tem voto nessa enquete, então a pergunta não muda mais');
    const audience = p.root ? p.audience : body.audience === 'friends' ? 'friends' : body.audience === 'all' ? 'all' : p.audience;
    const before = mentionsOf(p.text, me, p);
    db.tx(() => {
      db.run('UPDATE posts SET text = ?, audience = ?, edited = ? WHERE id = ?', t, audience, t !== p.text ? now() : p.edited, p.id);
      if (audience !== p.audience) db.run('UPDATE posts SET audience = ? WHERE root = ?', audience, p.id);
      if (audience === 'friends') db.run('DELETE FROM reposts WHERE post = ?', p.id);
      if (!p.parent) {
        db.run('DELETE FROM tags WHERE post = ?', p.id);
        for (const tag of tagsOf(t)) db.run('INSERT OR IGNORE INTO tags (tag, post, at) VALUES (?, ?, ?)', tag, p.id, p.at);
      }
    });
    const fresh = postRow(p.id);
    if (audience === 'friends' && p.audience !== 'friends') for (const n of db.all("SELECT id, user FROM notifs WHERE post = ? AND kind = 'post'", p.id)) if (!canSee(n.user, fresh)) db.run('DELETE FROM notifs WHERE id = ?', n.id);
    for (const u of mentionsOf(t, me, fresh)) if (!before.includes(u)) notify(u, 'mention', me, { post: p.id });
    bump(p.id);
    return view(fresh, me);
  }
  const filesOf = (p) => [...(parse(p.media, [])).map((m) => m.id), parse(p.link)?.image].filter(Boolean);
  function erase(p) {
    const all = p.root ? [p] : [p, ...db.all('SELECT * FROM posts WHERE root = ?', p.id)];
    const files = all.flatMap(filesOf);
    db.tx(() => {
      if (p.parent && db.get('SELECT 1 FROM posts WHERE parent = ? AND deleted = 0', p.id)) {
        // tem resposta embaixo: fica só o lugar
        db.run('UPDATE posts SET deleted = 1, text = \'\', media = NULL, gif = NULL, poll = NULL, link = NULL WHERE id = ?', p.id);
        db.run('DELETE FROM reactions WHERE post = ?', p.id);
        db.run('DELETE FROM notifs WHERE post = ?', p.id);
      } else for (const x of all) db.run('DELETE FROM posts WHERE id = ?', x.id);
    });
    media.remove(files);
    if (p.root) bump(p.root);
    else live.each((dev) => live.send(dev, { t: 'gone-post', id: p.id }));
  }
  function deletePost(me, id) {
    const p = postRow(id);
    const boss = userRow(me).admin;
    if (!p || p.deleted || (!boss && !canSee(me, p))) throw fail(404, 'Essa publicação não existe mais');
    // o dono da publicação também limpa os comentários dela
    if (p.by !== me && !boss && !(p.root && postRow(p.root)?.by === me)) throw fail(403, 'Só dá pra apagar o que é seu');
    erase(p);
  }
  /** Os números mudaram: quem está com a publicação na tela vê mudar. */
  function bump(id) {
    const p = postRow(id);
    if (!p) return;
    const ev = { t: 'count', id: p.id, text: p.edited ? p.text : undefined, edited: p.edited };
    live.each((dev) => { if (canSee(dev, p)) live.send(dev, { ...ev, counts: counts(p.id, dev) }); });
  }
  function react(me, id, kind) {
    const p = postFor(id, me);
    if (kind && !isReaction(kind)) throw fail(400, 'Reação inválida');
    const had = db.get('SELECT kind FROM reactions WHERE post = ? AND user = ?', p.id, me);
    if (kind) db.run('INSERT INTO reactions (post, user, kind, at) VALUES (?, ?, ?, ?) ON CONFLICT (post, user) DO UPDATE SET kind = excluded.kind', p.id, me, kind, now());
    else db.run('DELETE FROM reactions WHERE post = ? AND user = ?', p.id, me);
    if (kind && !had) { notify(p.by, 'react', me, { post: p.id, extra: kind }); award(p.by); }
    if (!kind) db.run("DELETE FROM notifs WHERE user = ? AND kind = 'react' AND actor = ? AND post = ?", p.by, me, p.id);
    bump(p.id);
    return { mine: kind || null, counts: counts(p.id, me) };
  }
  function repost(me, id, on) {
    const p = postFor(id, me);
    if (p.root) throw fail(400, 'Só dá pra republicar publicações');
    if (p.audience !== 'all') throw fail(403, 'Quem publicou deixou isso só pra amigos');
    if (on) {
      if (db.run('INSERT OR IGNORE INTO reposts (user, post, at) VALUES (?, ?, ?)', me, p.id, now()).changes) notify(p.by, 'repost', me, { post: p.id });
    } else {
      db.run('DELETE FROM reposts WHERE user = ? AND post = ?', me, p.id);
      db.run("DELETE FROM notifs WHERE user = ? AND kind = 'repost' AND actor = ? AND post = ?", p.by, me, p.id);
    }
    bump(p.id);
    return { reposted: !!on, counts: counts(p.id, me) };
  }
  function vote(me, id, opt) {
    const p = postFor(id, me);
    const poll = parse(p.poll);
    if (!poll) throw fail(400, 'Isso não é uma enquete');
    if (poll.ends <= now()) throw fail(410, 'A enquete já acabou');
    if (!Number.isInteger(opt) || !poll.opts[opt]) throw fail(400, 'Opção inválida');
    db.run('INSERT INTO votes (post, user, opt) VALUES (?, ?, ?) ON CONFLICT (post, user) DO UPDATE SET opt = excluded.opt', p.id, me, opt);
    // quem está com a enquete na tela vê o voto entrar. Cada um recebe a sua visão: o resultado só vai pra quem já votou
    live.each((dev) => { if (canSee(dev, p)) live.send(dev, { t: 'poll', id: p.id, poll: pollView(p, dev) }); });
    return pollView(p, me);
  }

  // ---------- listas ----------
  const PAGE = 20;
  const WALL = 8; // no perfil vem menos de cada vez: a maioria só olha as primeiras
  const pageOf = (rows, me, next, size = PAGE) => ({ items: rows.slice(0, size).map((r) => view(postRow(r.id), me, { via: r.via || null })), next: rows.length > size ? next(rows[size - 1]) : null });
  /** Quem eu sigo e eu, do mais novo pro mais antigo, com o que republicaram. */
  function following(me, before) {
    const rows = db.all(`SELECT id, MAX(at) at, via FROM (
        SELECT p.id, p.at, NULL via FROM ${POSTS} WHERE ${VIS} AND p.parent IS NULL AND (p.by = ?1 OR EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = p.by))
        UNION ALL
        SELECT p.id, r.at, r.user via FROM reposts r JOIN posts p ON p.id = r.post JOIN users u ON u.id = p.by JOIN users w ON w.id = r.user
          WHERE ${VIS} AND w.banned = 0 AND r.user != ?1 AND p.by != ?1 AND EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = r.user)
            AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = p.by)
      ) GROUP BY id HAVING MAX(at) < ?2 ORDER BY MAX(at) DESC LIMIT ?3`, me, before || now() + DAY, PAGE + 1);
    return pageOf(rows, me, (r) => r.at);
  }
  /** "Para você": tudo que dá pra ver, do mais novo pro mais antigo. Continua depois da mais antiga que já apareceu. */
  function forYou(me, seen) {
    const before = seen.reduce((a, b) => (b < a ? b : a), Number.MAX_SAFE_INTEGER);
    const rows = db.all(`SELECT p.id FROM ${POSTS} WHERE ${VIS} AND p.parent IS NULL AND p.id < ?2 ORDER BY p.id DESC LIMIT ?3`, me, before, PAGE + 1);
    return pageOf(rows, me, () => true);
  }
  const listing = (where, order, me, a, before) => {
    const rows = db.all(`SELECT p.id, p.at FROM ${POSTS} ${where.join || ''} WHERE ${VIS} AND ${where.on} AND p.id < ?3 ORDER BY ${order} LIMIT ${PAGE + 1}`, me, a, before || Number.MAX_SAFE_INTEGER);
    return pageOf(rows, me, (r) => r.id);
  };
  function wall(u, me, tab, before) {
    if (apart(u.id, me)) return { items: [], next: null };
    if (tab === 'replies') {
      const rows = db.all('SELECT id FROM posts WHERE by = ? AND parent IS NOT NULL AND deleted = 0 AND id < ? ORDER BY id DESC LIMIT 60', u.id, before || Number.MAX_SAFE_INTEGER).filter((r) => canSee(me, postRow(r.id))).slice(0, WALL + 1);
      return pageOf(rows, me, (r) => r.id, WALL);
    }
    if (tab === 'media') return listing({ on: 'p.by = ?2 AND p.parent IS NULL AND p.media IS NOT NULL' }, 'p.id DESC', me, u.id, before);
    const rows = db.all(`SELECT id, MAX(at) at, via FROM (
        SELECT p.id, p.at, NULL via FROM ${POSTS} WHERE ${VIS} AND p.parent IS NULL AND p.by = ?2
        UNION ALL
        SELECT p.id, r.at, r.user via FROM reposts r JOIN posts p ON p.id = r.post JOIN users u ON u.id = p.by WHERE ${VIS} AND r.user = ?2 AND p.by != ?2
      ) GROUP BY id HAVING MAX(at) < ?3 ORDER BY MAX(at) DESC LIMIT ${WALL + 1}`, me, u.id, before || now() + DAY);
    return pageOf(rows, me, (r) => r.at, WALL);
  }
  /** Uma publicação aberta, com os comentários em fio. Pedindo um comentário, vem a publicação dele, e `focus` diz qual é. */
  function thread(id, me) {
    const asked = postFor(id, me);
    const p = asked.root ? postFor(asked.root, me) : asked;
    const all = db.all('SELECT * FROM posts WHERE root = ? ORDER BY id', p.id);
    const kids = new Map();
    for (const c of all) kids.set(c.parent, [...(kids.get(c.parent) || []), c]);
    const build = (pid) => (kids.get(pid) || []).map((c) => {
      const replies = build(c.id);
      if (c.deleted) return replies.length ? { id: c.id, deleted: true, parent: c.parent, media: [], text: '', replies } : null;
      const u = userRow(c.by);
      if (u.banned || apart(me, c.by)) return null;
      return { ...view(c, me), replies };
    }).filter(Boolean).sort((a, b) => (b.counts?.re || 0) - (a.counts?.re || 0) || a.id - b.id);
    return { post: view(p, me), focus: asked.root ? asked.id : null, above: [], comments: build(p.id) }; // above: pra tela que ficou aberta na versão antiga
  }
  function trending(me) {
    return db.all(`SELECT t.tag, COUNT(*) n, COUNT(DISTINCT p.by) who, MAX(t.at) at FROM tags t JOIN posts p ON p.id = t.post JOIN users u ON u.id = p.by WHERE ${VIS} AND t.at > ?2 GROUP BY t.tag ORDER BY who DESC, n DESC, at DESC LIMIT 8`, me, now() - 7 * DAY).map((t) => ({ tag: t.tag, n: t.n }));
  }
  function suggest(me, n = 5) {
    return db.all(`SELECT u.*, (SELECT COUNT(*) FROM follows x JOIN follows y ON y.a = x.b WHERE x.a = ?1 AND y.b = u.id) near,
        (SELECT COUNT(*) FROM follows f WHERE f.b = u.id) pop, EXISTS (SELECT 1 FROM follows f WHERE f.a = u.id AND f.b = ?1) back
      FROM users u WHERE u.id != ?1 AND u.banned = 0 AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = u.id)
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.a = ?1 AND b.b = u.id) OR (b.a = u.id AND b.b = ?1))
      ORDER BY back DESC, near DESC, pop DESC, u.created DESC LIMIT ?2`, me, n).map((u) => ({ ...mini(u, me), bio: u.bio.slice(0, 80), near: u.near, back: !!u.back }));
  }
  function explore(me) {
    const top = db.all(`SELECT p.id, (SELECT COUNT(*) FROM reactions r WHERE r.post = p.id) + 2 * (SELECT COUNT(*) FROM posts c WHERE c.root = p.id AND c.deleted = 0) + 3 * (SELECT COUNT(*) FROM reposts r WHERE r.post = p.id) n
      FROM ${POSTS} WHERE ${VIS} AND p.parent IS NULL AND p.at > ?2 ORDER BY n DESC, p.id DESC LIMIT 15`, me, now() - 14 * DAY);
    return { tags: trending(me), people: suggest(me, 12), items: top.map((r) => view(postRow(r.id), me)) };
  }
  function search(q, me) {
    const f = fold(line(q, 80)).replace(/^[@#]/, '');
    if (f.length < 2) return { people: [], tags: [], items: [] };
    const like = '%' + f.replace(/[\\%_]/g, '\\$&') + '%';
    return {
      people: db.all(`SELECT * FROM users u WHERE u.banned = 0 AND (fold(u.name) LIKE ?2 ESCAPE '\\' OR u.handle LIKE ?2 ESCAPE '\\')
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.a = u.id AND b.b = ?1) ORDER BY EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = u.id) DESC, u.name LIMIT 20`, me, like).map((u) => ({ ...mini(u, me), bio: u.bio.slice(0, 80), following: follows(me, u.id), me: u.id === me })),
      tags: db.all(`SELECT t.tag, COUNT(*) n FROM tags t JOIN posts p ON p.id = t.post JOIN users u ON u.id = p.by WHERE ${VIS} AND t.tag LIKE ?2 ESCAPE '\\' GROUP BY t.tag ORDER BY n DESC LIMIT 8`, me, like),
      items: db.all(`SELECT p.id FROM ${POSTS} WHERE ${VIS} AND p.parent IS NULL AND fold(p.text) LIKE ?2 ESCAPE '\\' ORDER BY p.id DESC LIMIT 30`, me, like).map((r) => view(postRow(r.id), me)),
    };
  }

  // ---------- seguir e bloquear ----------
  function follow(me, u, on) {
    if (u.id === me) throw fail(400, 'Essa pessoa é você');
    if (on) {
      if (apart(me, u.id)) throw fail(403, blocked(me, u.id) ? 'Desbloqueie antes de seguir' : 'Não dá pra seguir essa pessoa');
      if (db.run('INSERT OR IGNORE INTO follows (a, b, at) VALUES (?, ?, ?)', me, u.id, now()).changes) { notify(u.id, 'follow', me); award(u.id); }
    } else {
      db.run('DELETE FROM follows WHERE a = ? AND b = ?', me, u.id);
      db.run("DELETE FROM notifs WHERE user = ? AND kind = 'follow' AND actor = ?", u.id, me);
    }
    onPerson(me);
    onPerson(u.id);
  }
  function block(me, u, on) {
    if (u.id === me) throw fail(400, 'Essa pessoa é você');
    db.tx(() => {
      if (!on) return void db.run('DELETE FROM blocks WHERE a = ? AND b = ?', me, u.id);
      db.run('INSERT OR IGNORE INTO blocks (a, b, at) VALUES (?, ?, ?)', me, u.id, now());
      db.run('DELETE FROM follows WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)', me, u.id);
      db.run('DELETE FROM notifs WHERE (user = ?1 AND actor = ?2) OR (user = ?2 AND actor = ?1)', me, u.id);
    });
  }
  function followList(u, me, side) {
    if (apart(u.id, me)) return [];
    return db.all(`SELECT u.* FROM follows f JOIN users u ON u.id = f.${side === 'followers' ? 'a' : 'b'} WHERE f.${side === 'followers' ? 'b' : 'a'} = ? AND u.banned = 0 ORDER BY f.at DESC LIMIT 500`, u.id)
      .filter((x) => !blocked(x.id, me)).map((x) => ({ ...mini(x, me), bio: x.bio.slice(0, 80), following: follows(me, x.id), me: x.id === me }));
  }

  // ---------- avisos ----------
  const unseen = (me) => count('SELECT COUNT(*) n FROM notifs WHERE user = ? AND seen = 0', me);
  function notify(user, kind, actor, { post = null, story = null, extra = '' } = {}) {
    if (!user || user === actor || (actor && apart(user, actor))) return;
    db.run('INSERT INTO notifs (user, kind, actor, post, story, extra, at) VALUES (?, ?, ?, ?, ?, ?, ?)', user, kind, actor, post, story, extra, now());
    const p = post && postRow(post);
    live.send(user, { t: 'notif', kind, by: { ...mini(userRow(actor), user), following: follows(user, actor) }, post, extra, text: p ? p.text.slice(0, 120) : '', cmt: !!p?.parent, unseen: unseen(user) });
    if (SAYS[kind] && (kind === 'post' || wants(user, 'social', actor))) news(user, { title: `${userRow(actor).name} ${SAYS[kind]}`, body: p ? p.text.slice(0, 120) : '', tag: 'n' + (post || actor), path: post ? '/p/' + post : story ? '/avisos' : '/@' + userRow(actor).handle });
  }
  // o aviso de quem está com o Bismuto fechado (server/push.js). As frases são as de web/js/pages.js
  const SAYS = { react: 'reagiu à sua publicação', comment: 'comentou na sua publicação', reply: 'respondeu seu comentário', mention: 'marcou você', quote: 'citou sua publicação', repost: 'republicou você', follow: 'começou a seguir você', joined: 'entrou pelo seu convite', post: 'publicou', 'story-react': 'reagiu ao seu momento' };
  /** Juntos por assunto: "Ana e mais 3 reagiram" é um aviso só, e "Bia fez 4 publicações" também. */
  function notifs(me) {
    const rows = db.all('SELECT * FROM notifs WHERE user = ? ORDER BY id DESC LIMIT 400', me);
    const groups = new Map();
    for (const n of rows) {
      const u = userRow(n.actor);
      if (!u || u.banned) continue;
      const together = ['react', 'repost', 'follow', 'story-react'].includes(n.kind);
      const key = n.kind === 'post' ? `post|${n.actor}|${n.seen}` : together ? `${n.kind}|${n.post || ''}|${n.story || ''}|${n.seen}` : 'n' + n.id;
      let g = groups.get(key);
      if (!g) {
        const p = n.post && postRow(n.post);
        g = { id: n.id, kind: n.kind, at: n.at, seen: !!n.seen, post: n.post, story: n.story, extra: n.extra, people: [], n: 0, text: p ? p.text.slice(0, 160) : '', cmt: !!p?.parent, thumb: (p && parse(p.media, []).find((m) => m.type.startsWith('image/'))) || '', back: false };
        if (n.kind === 'follow') g.back = follows(me, n.actor);
        groups.set(key, g);
      }
      g.n++;
      if (!g.people.some((x) => x.id === u.id)) g.people.push(mini(u, me));
    }
    return { items: [...groups.values()].slice(0, 80), unseen: unseen(me) };
  }
  function seen(me) {
    db.run('UPDATE notifs SET seen = 1 WHERE user = ? AND seen = 0', me);
    live.send(me, { t: 'unseen', n: 0 });
  }

  // ---------- momentos ----------
  const alive = () => now() - DAY;
  const STORY_VIS = `s.at > ?2 AND u.banned = 0 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.a = ?1 AND b.b = s.by) OR (b.a = s.by AND b.b = ?1))
    AND (s.by = ?1 OR s.audience = 'all' OR (s.audience = 'following' AND EXISTS (SELECT 1 FROM follows f WHERE f.a = s.by AND f.b = ?1)) OR (s.audience = 'friends' AND EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = s.by) AND EXISTS (SELECT 1 FROM follows f WHERE f.a = s.by AND f.b = ?1)))`;
  const storiesOf = (by, me) => db.all(`SELECT s.* FROM stories s JOIN users u ON u.id = s.by WHERE ${STORY_VIS} AND s.by = ?3 ORDER BY s.id`, me, alive(), by);
  /** null: nada no ar; 'new': tem momento que eu não vi; 'seen': já vi todos */
  function storyState(by, me) {
    const all = storiesOf(by, me);
    if (!all.length) return null;
    return by !== me && all.some((s) => !db.get('SELECT 1 FROM story_views WHERE story = ? AND user = ?', s.id, me)) ? 'new' : 'seen';
  }
  const muted = (a, b) => !!db.get('SELECT 1 FROM story_mutes WHERE a = ? AND b = ?', a, b);
  function muteStories(me, u, on) {
    if (u.id === me) throw fail(400, 'Esse é o seu');
    if (on) db.run('INSERT OR IGNORE INTO story_mutes (a, b) VALUES (?, ?)', me, u.id); else db.run('DELETE FROM story_mutes WHERE a = ? AND b = ?', me, u.id);
  }
  function storyTray(me) {
    const who = db.all(`SELECT s.by, MAX(s.id) last FROM stories s JOIN users u ON u.id = s.by WHERE ${STORY_VIS} AND (s.by = ?1 OR EXISTS (SELECT 1 FROM follows f WHERE f.a = ?1 AND f.b = s.by)) GROUP BY s.by ORDER BY last DESC`, me, alive());
    const all = who.map((w) => ({ ...mini(userRow(w.by), me), state: storyState(w.by, me), last: w.last, muted: muted(me, w.by) }));
    // silenciado fica no fim, apagado, pra dar pra voltar atrás
    const order = (x) => (x.id === me ? 0 : x.muted ? 3 : x.state === 'new' ? 1 : 2);
    return all.sort((a, b) => order(a) - order(b) || b.last - a.last);
  }
  const storyView = (s, me) => ({
      id: s.id, at: s.at, text: s.text, bg: s.bg, media: parse(s.media), audience: s.audience, kind: db.get('SELECT kind FROM story_views WHERE story = ? AND user = ?', s.id, me)?.kind || '',
      seen: !!db.get('SELECT 1 FROM story_views WHERE story = ? AND user = ?', s.id, me),
      // as reações chovem pra todo mundo que abre, sem dizer de quem são
      rx: Object.fromEntries(db.all("SELECT v.kind, COUNT(*) n FROM story_views v JOIN users u ON u.id = v.user WHERE v.story = ? AND v.kind <> '' AND u.banned = 0 GROUP BY v.kind", s.id).map((x) => [x.kind, x.n])),
      views: s.by === me ? db.all('SELECT v.kind, v.at, u.* FROM story_views v JOIN users u ON u.id = v.user WHERE v.story = ? AND u.banned = 0 ORDER BY v.at DESC', s.id).map((v) => ({ ...mini(v, me), kind: v.kind })) : undefined,
  });
  const storyList = (u, me) => storiesOf(u.id, me).map((s) => storyView(s, me));
  function storyFor(id, me) {
    const s = db.get(`SELECT s.* FROM stories s JOIN users u ON u.id = s.by WHERE ${STORY_VIS} AND s.id = ?3`, me, alive(), Number(id) || 0);
    if (!s) throw fail(404, 'Esse momento já saiu do ar');
    return s;
  }
  function addStory(me, body) {
    const t = text(body.text, 300);
    const bg = STORY_BG.test(body.bg) ? body.bg : 'bismuto-1';
    if (!t && !body.media) throw fail(400, 'Escreva alguma coisa ou escolha uma foto');
    if (storiesOf(me, me).length >= 30) throw fail(429, 'Máximo de 30 momentos por dia');
    db.tx(() => {
      const m = body.media ? media.use(me, [body.media])[0] : null;
      db.run('INSERT INTO stories (by, at, media, text, bg, audience) VALUES (?, ?, ?, ?, ?, ?)', me, now(), m ? JSON.stringify(m) : null, t, bg, STORY_FOR.includes(body.audience) ? body.audience : 'all');
    });
    live.each((dev) => { if (dev === me || (follows(dev, me) && !muted(dev, me) && storyState(me, dev))) live.send(dev, { t: 'story', by: me }); });
    award(me);
  }
  function removeStories(rows) {
    media.remove(rows.map((s) => parse(s.media)?.id).filter(Boolean));
    for (const s of rows) db.run('DELETE FROM stories WHERE id = ?', s.id);
  }
  function storySeen(id, me, kind) {
    const s = storyFor(id, me);
    if (s.by === me) return;
    if (kind && !isReaction(kind)) throw fail(400, 'Reação inválida');
    const had = db.get('SELECT kind FROM story_views WHERE story = ? AND user = ?', s.id, me);
    db.run("INSERT INTO story_views (story, user, at, kind) VALUES (?, ?, ?, ?) ON CONFLICT (story, user) DO UPDATE SET kind = CASE WHEN excluded.kind = '' THEN kind ELSE excluded.kind END", s.id, me, now(), kind || '');
    if (kind && !had?.kind) notify(s.by, 'story-react', me, { story: s.id, extra: kind });
  }

  // ---------- conquistas ----------
  /** Confere o que a pessoa já conquistou e avisa do que é novo. `also`: as que não dá pra conferir depois. */
  function award(id, ...also) {
    const u = userRow(id);
    if (!u) return;
    const have = parse(u.badges, {});
    const fresh = [...earned(db, u, now()), ...also].filter((b) => !have[b]);
    if (!fresh.length) return;
    for (const b of fresh) have[b] = now();
    db.run('UPDATE users SET badges = ? WHERE id = ?', JSON.stringify(have), id);
    live.send(id, { t: 'badge', ids: fresh });
  }

  // ---------- conta ----------
  function updateMe(me, b) {
    const u = userRow(me);
    const set = {};
    if (b.name !== undefined) { set.name = line(b.name, 40); if (!set.name) throw fail(400, 'Escreva seu nome'); }
    if (b.handle !== undefined) set.handle = checkHandle(b.handle, me);
    if (b.bio !== undefined) set.bio = text(b.bio, 200);
    if (b.link !== undefined) {
      let l = line(b.link, 200);
      if (l && !/^https?:\/\//i.test(l)) l = 'https://' + l;
      if (l) { try { const x = new URL(l); if (!/^https?:$/.test(x.protocol) || !x.hostname.includes('.')) throw 0; l = x.href; } catch { throw fail(400, 'Esse link não parece um endereço válido'); } }
      set.link = l;
    }
    if (b.presence !== undefined) { if (!PRESENCE.includes(b.presence)) throw fail(400, 'Status inválido'); set.presence = b.presence; }
    if (b.mood !== undefined) { set.mood = line(b.mood, 80); set.mood_until = b.moodHours > 0 ? now() + Math.min(168, Number(b.moodHours)) * HOUR : 0; }
    if (b.prefs !== undefined) set.prefs = JSON.stringify(prefsOf(userRow(me), b.prefs));
    const old = [];
    db.tx(() => {
      for (const k of ['photo', 'cover']) if (b[k] !== undefined) { set[k] = b[k] ? media.use(me, [b[k]], 'image')[0].id : ''; if (u[k]) old.push(u[k]); }
      const keys = Object.keys(set);
      if (keys.length) db.run(`UPDATE users SET ${keys.map((k) => k + ' = ?').join(', ')} WHERE id = ?`, ...keys.map((k) => set[k]), me);
    });
    media.remove(old);
    award(me);
    touchPerson(me);
    return self(userRow(me));
  }
  /** Tudo que o Bismuto guarda da pessoa e consegue ler. As conversas são cifradas e só saem pelo próprio aparelho. */
  function exportMe(me) {
    const u = userRow(me);
    const names = (sql) => db.all(sql, me).map((x) => '@' + x.handle);
    return {
      conta: { nome: u.name, arroba: '@' + u.handle, email: u.email, bio: u.bio, link: u.link, criada: new Date(u.created).toISOString() },
      publicacoes: db.all('SELECT * FROM posts WHERE by = ? AND deleted = 0 ORDER BY id', me).map((p) => ({ id: p.id, em: new Date(p.at).toISOString(), texto: p.text, resposta_a: p.parent, publico: p.audience, midia: parse(p.media, []).map((m) => src(m.id)), enquete: parse(p.poll) })),
      seguindo: names('SELECT u.handle FROM follows f JOIN users u ON u.id = f.b WHERE f.a = ?'),
      seguidores: names('SELECT u.handle FROM follows f JOIN users u ON u.id = f.a WHERE f.b = ?'),
      bloqueados: names('SELECT u.handle FROM blocks f JOIN users u ON u.id = f.b WHERE f.a = ?'),
      salvos: db.all('SELECT post FROM saves WHERE user = ?', me).map((x) => x.post),
    };
  }
  function deleteUser(id) {
    const mine = db.all('SELECT id FROM posts WHERE by = ? AND parent IS NULL', id);
    const files = [...db.all('SELECT id FROM media WHERE by = ?', id).map((m) => m.id), ...mine.flatMap((p) => db.all('SELECT * FROM posts WHERE root = ?', p.id).flatMap(filesOf))];
    const posts = mine.map((p) => p.id);
    db.tx(() => {
      for (const p of posts) db.run('DELETE FROM posts WHERE root = ?', p);
      // comentário com resposta embaixo guarda o lugar, sem dono nem texto: passa pro dono da publicação como apagado
      for (const c of db.all('SELECT c.id, r.by FROM posts c JOIN posts r ON r.id = c.root WHERE c.by = ? AND EXISTS (SELECT 1 FROM posts k WHERE k.parent = c.id)', id)) {
        db.run("UPDATE posts SET by = ?, deleted = 1, text = '', media = NULL, gif = NULL, link = NULL WHERE id = ?", c.by, c.id);
        db.run('DELETE FROM reactions WHERE post = ?', c.id);
      }
      db.run('DELETE FROM users WHERE id = ?', id);
      if (!db.get('SELECT 1 FROM users WHERE admin = 1')) db.run('UPDATE users SET admin = 1 WHERE id = (SELECT id FROM users WHERE banned = 0 ORDER BY created LIMIT 1)');
    });
    media.remove(files);
    for (const p of posts) live.each((dev) => live.send(dev, { t: 'gone-post', id: p }));
  }

  // ---------- de tempo em tempo ----------
  function sweep() {
    removeStories(db.all('SELECT id, media FROM stories WHERE at <= ?', alive()));
    db.run('DELETE FROM notifs WHERE at < ?', now() - 90 * DAY);
    db.run('DELETE FROM invites WHERE expires < ?', now() - DAY);
  }
  sweep();
  setInterval(sweep, 10 * 60000).unref();

  return {
    REACTIONS, sweep, userRow, byHandle, mini, people, profile, self, person, checkHandle, touchPerson, invite, isOpen, signup, award,
    view, postFor, publish, editPost, deletePost, react, repost, vote, thread, following, forYou, wall, explore, search, trending, suggest,
    tag: (tag, me, before) => listing({ join: 'JOIN tags t ON t.post = p.id', on: 't.tag = ?2' }, 'p.id DESC', me, fold(tag), before),
    saved: (me, before) => listing({ join: 'JOIN saves s ON s.post = p.id AND s.user = ?2', on: '1 = 1' }, 'p.id DESC', me, me, before),
    reactors: (id, me) => { const p = postFor(id, me); return db.all('SELECT r.kind, u.* FROM reactions r JOIN users u ON u.id = r.user WHERE r.post = ? AND u.banned = 0 ORDER BY r.at DESC LIMIT 300', p.id).filter((u) => !apart(u.id, me)).map((u) => ({ ...mini(u, me), kind: u.kind, following: follows(me, u.id), me: u.id === me })); },
    save(me, id, on) { const p = postFor(id, me); if (on) db.run('INSERT OR IGNORE INTO saves (user, post, at) VALUES (?, ?, ?)', me, p.id, now()); else db.run('DELETE FROM saves WHERE user = ? AND post = ?', me, p.id); },
    wants, follow, block, blocked, follows, apart, followList, blockList: (me) => db.all('SELECT u.* FROM blocks b JOIN users u ON u.id = b.b WHERE b.a = ? ORDER BY b.at DESC', me).map((u) => mini(u, me)),
    circle: (me) => db.all('SELECT b id FROM follows WHERE a = ?1 UNION SELECT a id FROM follows WHERE b = ?1', me).map((x) => x.id),
    /** `id` deixa que `me` comece uma conversa? */
    mayWrite(me, id) {
      const u = userRow(id);
      return !!u && !u.banned && !apart(me, id) && (parse(u.prefs, {}).dm !== 'follow' || follows(id, me));
    },
    notifs, seen, unseen, storyTray, storyList, addStory, storySeen, muteStories,
    /** Um momento só, pra resposta que fala dele. Fora do ar, dá 404. */
    story: (id, me) => { const s = storyFor(id, me); return { ...storyView(s, me), by: mini(userRow(s.by), me) }; },
    deleteStory(me, id) { const s = db.get('SELECT * FROM stories WHERE id = ?', Number(id) || 0); if (!s || (s.by !== me && !userRow(me).admin)) throw fail(404, 'Esse momento já saiu do ar'); removeStories([s]); live.each((dev) => live.send(dev, { t: 'story', by: s.by, gone: s.id })); },
    updateMe, exportMe, deleteUser,
    set onPerson(fn) { onPerson = fn; },
    // ---------- convites ----------
    newInvite(me, max = 5) {
      const u = userRow(me);
      if (u && !u.admin && db.setting('invites', 'all') === 'admin') throw fail(403, 'Por enquanto só quem administra convida');
      if (u && !u.admin && count('SELECT COUNT(*) n FROM invites WHERE by = ? AND expires > ?', me, now()) >= 10) throw fail(429, 'Você já tem 10 convites valendo. Apague um pra criar outro');
      const code = crypto.randomBytes(12).toString('base64url');
      db.run('INSERT INTO invites (code, by, created, expires, max) VALUES (?, ?, ?, ?, ?)', code, me || null, now(), now() + 7 * DAY, Math.min(50, Math.max(1, Number(max) || 5)));
      return code;
    },
    invites: (me) => db.all('SELECT code, created, expires, max, uses FROM invites WHERE by = ? AND expires > ? AND uses < max ORDER BY created DESC', me, now()),
    dropInvite: (me, code) => db.run('DELETE FROM invites WHERE by = ? AND code = ?', me, String(code)),
    // ---------- moderação ----------
    report(me, { post, user, story, reason }) {
      const p = post ? postFor(post, me) : null;
      const s = story ? storyFor(story, me) : null;
      const u = p || s ? userRow((p || s).by) : byHandle(user);
      if (!u || u.id === me) throw fail(400, 'Denúncia inválida');
      if (db.get('SELECT 1 FROM reports WHERE by = ? AND user = ? AND post IS ? AND story IS ?', me, u.id, p?.id ?? null, s ? String(s.id) : null)) return;
      db.run('INSERT INTO reports (by, user, post, story, reason, at) VALUES (?, ?, ?, ?, ?, ?)', me, u.id, p?.id ?? null, s ? String(s.id) : null, line(reason, 300) || 'Sem motivo escrito', now());
      for (const a of db.all('SELECT id FROM users WHERE admin = 1')) live.send(a.id, { t: 'report' });
    },
    admin(me) {
      // o momento denunciado aparece pra quem administra enquanto estiver no ar
      const told = (id) => { const s = db.get('SELECT * FROM stories WHERE id = ? AND at > ?', Number(id), alive()); return s ? { id: s.id, text: s.text, media: parse(s.media) } : { gone: true }; };
      return {
        open: isOpen(), invites: db.setting('invites', 'all'),
        n: { people: count('SELECT COUNT(*) n FROM users'), posts: count('SELECT COUNT(*) n FROM posts WHERE deleted = 0 AND parent IS NULL'), week: count('SELECT COUNT(*) n FROM users WHERE seen > ?', now() - 7 * DAY) },
        people: db.all('SELECT * FROM users ORDER BY created DESC LIMIT 500').map((u) => ({ ...mini(u, me), admin: !!u.admin, backup: !!u.backup, banned: !!u.banned, created: u.created, seen: u.seen, me: u.id === me })),
        reports: db.all('SELECT * FROM reports ORDER BY id DESC LIMIT 100').map((r) => { const p = r.post && postRow(r.post); return { id: r.id, reason: r.reason, at: r.at, by: mini(userRow(r.by), me), user: mini(userRow(r.user), me), post: p ? { id: p.id, text: p.text.slice(0, 300) } : null, story: r.story ? told(r.story) : null }; }),
      };
    },
    closeReport: (id) => db.run('DELETE FROM reports WHERE id = ?', Number(id) || 0),
    /** Muda admin, banned ou backup de alguém. */
    rank(me, handle, { admin, banned, backup }) {
      const u = byHandle(handle);
      if (!u) throw fail(404, 'Não achei essa pessoa');
      if (u.id === me && (admin !== undefined || banned !== undefined)) throw fail(400, 'Peça pra outra pessoa que administra mudar isso em você');
      if (admin !== undefined) db.run('UPDATE users SET admin = ? WHERE id = ?', admin ? 1 : 0, u.id);
      if (banned !== undefined) db.run('UPDATE users SET banned = ?1, admin = CASE WHEN ?1 THEN 0 ELSE admin END, backup = CASE WHEN ?1 THEN 0 ELSE backup END WHERE id = ?2', banned ? 1 : 0, u.id);
      if (backup !== undefined) db.run('UPDATE users SET backup = ? WHERE id = ? AND banned = 0', backup ? 1 : 0, u.id);
      touchPerson(u.id);
      return u.id;
    },
  };
}

module.exports = { createSocial, tagsOf, handlesOf, fold, REACTIONS };
