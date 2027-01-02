/** Banco do Bismuto: um arquivo SQLite, com o módulo que já vem no Node. As conversas não passam por aqui (server/chat.js). */
const { DatabaseSync } = require('node:sqlite');

// Cada item leva o banco de uma versão pra seguinte. Nunca mude um que já saiu: acrescente outro.
const STEPS = [`
  CREATE TABLE users (
    id TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, email TEXT NOT NULL DEFAULT '', handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', presence TEXT NOT NULL DEFAULT 'online',
    mood TEXT NOT NULL DEFAULT '', mood_until INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0,
    admin INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0, invited_by TEXT, prefs TEXT NOT NULL DEFAULT '{}', badges TEXT NOT NULL DEFAULT '{}');
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL, seen INTEGER NOT NULL, agent TEXT NOT NULL DEFAULT '');
  CREATE INDEX sessions_user ON sessions(user);
  CREATE TABLE invites (code TEXT PRIMARY KEY, by TEXT REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL, expires INTEGER NOT NULL, max INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE follows (a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID;
  CREATE INDEX follows_b ON follows(b);
  CREATE TABLE blocks (a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID;
  CREATE INDEX blocks_b ON blocks(b);
  CREATE TABLE posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, edited INTEGER,
    text TEXT NOT NULL DEFAULT '', parent INTEGER, root INTEGER, quote INTEGER, audience TEXT NOT NULL DEFAULT 'all',
    media TEXT, gif TEXT, poll TEXT, link TEXT, deleted INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX posts_by ON posts(by, at);
  CREATE INDEX posts_parent ON posts(parent);
  CREATE INDEX posts_root ON posts(root);
  CREATE INDEX posts_at ON posts(at);
  CREATE INDEX posts_quote ON posts(quote);
  CREATE TABLE reposts (user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (user, post)) WITHOUT ROWID;
  CREATE INDEX reposts_post ON reposts(post);
  CREATE TABLE reactions (post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (post, user)) WITHOUT ROWID;
  CREATE INDEX reactions_user ON reactions(user);
  CREATE TABLE saves (user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (user, post)) WITHOUT ROWID;
  CREATE TABLE votes (post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, opt INTEGER NOT NULL, PRIMARY KEY (post, user)) WITHOUT ROWID;
  CREATE TABLE tags (tag TEXT NOT NULL, post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (tag, post)) WITHOUT ROWID;
  CREATE INDEX tags_at ON tags(at);
  CREATE TABLE stories (id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, media TEXT, text TEXT NOT NULL DEFAULT '', bg TEXT NOT NULL DEFAULT '', audience TEXT NOT NULL DEFAULT 'all');
  CREATE INDEX stories_by ON stories(by, at);
  CREATE TABLE story_views (story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT '', PRIMARY KEY (story, user)) WITHOUT ROWID;
  CREATE TABLE notifs (id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post INTEGER REFERENCES posts(id) ON DELETE CASCADE, story INTEGER REFERENCES stories(id) ON DELETE CASCADE, extra TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX notifs_user ON notifs(user, id);
  CREATE TABLE media (id TEXT PRIMARY KEY, by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, w INTEGER NOT NULL DEFAULT 0, h INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX media_loose ON media(used, at);
  CREATE TABLE reports (id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, user TEXT REFERENCES users(id) ON DELETE CASCADE, post INTEGER REFERENCES posts(id) ON DELETE CASCADE, reason TEXT NOT NULL, at INTEGER NOT NULL);
  CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
`, `
  ALTER TABLE users ADD COLUMN backup INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE media ADD COLUMN small INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE pushes (endpoint TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, hash TEXT NOT NULL REFERENCES sessions(hash) ON DELETE CASCADE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL);
  CREATE INDEX pushes_user ON pushes(user);
  CREATE TABLE errors (id INTEGER PRIMARY KEY AUTOINCREMENT, sig TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, text TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', version TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 1, first INTEGER NOT NULL, last INTEGER NOT NULL);
  CREATE INDEX errors_last ON errors(last);
  CREATE TABLE story_mutes (a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (a, b)) WITHOUT ROWID;
  ALTER TABLE reports ADD COLUMN story TEXT;
`];

function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const have = db.prepare('PRAGMA user_version').get().user_version;
  if (have > STEPS.length) throw new Error('Este banco foi aberto por uma versão mais nova do Bismuto. Atualize antes de ligar');
  for (let i = have; i < STEPS.length; i++) db.exec(`BEGIN; ${STEPS[i]} PRAGMA user_version = ${i + 1}; COMMIT;`);

  const cache = new Map();
  const q = (sql) => cache.get(sql) || cache.set(sql, db.prepare(sql)).get(sql);
  return {
    raw: db,
    get: (sql, ...a) => q(sql).get(...a),
    all: (sql, ...a) => q(sql).all(...a),
    run: (sql, ...a) => q(sql).run(...a),
    /** Roda tudo ou nada. */
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    setting: (k, or = '') => q('SELECT v FROM settings WHERE k = ?').get(k)?.v ?? or,
    set: (k, v) => q('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').run(k, String(v)),
    close: () => db.close(),
  };
}

module.exports = { openDb };
