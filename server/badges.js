/** Conquistas: o que cada uma pede. O nome, o texto e o desenho ficam na tela (web/js/badges.js), pelo id. */
const DAY = 86400000;
const n = (db, sql, ...a) => db.get(sql, ...a).n;
const POSTS = "SELECT COUNT(*) n FROM posts WHERE by = ? AND parent IS NULL AND deleted = 0";

const steps = (ids, value) => ids.map(([id, min]) => ({ id, ok: (db, u, now) => value(db, u, now) >= min }));
const BADGES = [
  { id: 'fundador', ok: (db, u) => n(db, 'SELECT COUNT(*) n FROM users WHERE created < ?', u.created) < 20 },
  { id: 'perfil', ok: (_db, u) => !!(u.photo && u.bio) },
  ...steps([['voz1', 1], ['voz2', 25], ['voz3', 100]], (db, u) => n(db, POSTS, u.id)),
  ...steps([['papo1', 10], ['papo2', 100]], (db, u) => n(db, 'SELECT COUNT(*) n FROM posts WHERE by = ? AND parent IS NOT NULL AND deleted = 0', u.id)),
  ...steps([['brilho1', 10], ['brilho2', 50], ['brilho3', 250]], (db, u) => n(db, 'SELECT COUNT(*) n FROM reactions r JOIN posts p ON p.id = r.post WHERE p.by = ?1 AND r.user != ?1', u.id)),
  ...steps([['turma1', 5], ['turma2', 25]], (db, u) => n(db, 'SELECT COUNT(*) n FROM follows WHERE b = ?', u.id)),
  ...steps([['ponte1', 1], ['ponte2', 5]], (db, u) => n(db, 'SELECT COUNT(*) n FROM users WHERE invited_by = ?', u.id)),
  { id: 'momento', ok: (db, u) => n(db, 'SELECT COUNT(*) n FROM stories WHERE by = ?', u.id) >= 1 },
  { id: 'enquete', ok: (db, u) => n(db, 'SELECT COUNT(*) n FROM posts WHERE by = ? AND poll IS NOT NULL', u.id) >= 1 },
  { id: 'semana', ok: (db, u, now) => n(db, 'SELECT COUNT(DISTINCT CAST(at / 86400000 AS INTEGER)) n FROM posts WHERE by = ? AND deleted = 0 AND at > ?', u.id, now - 7 * DAY) >= 7 },
  { id: 'aniversario', ok: (_db, u, now) => now - u.created >= 365 * DAY },
  { id: 'eco', ok: () => false }, // quem dá é a chamada: ficou sozinho nela até ser tirado (server/chat.js)
];
const earned = (db, u, now) => BADGES.filter((b) => b.ok(db, u, now)).map((b) => b.id);

module.exports = { BADGES, earned };
