/*
 * Conversas, lado do servidor. Só guarda e repassa: mensagens, nomes de grupo, reações, anexos e os sinais das
 * chamadas chegam cifrados do navegador e o servidor não tem como abrir. O que ele enxerga é quem fala com quem,
 * quando e o tamanho.
 *
 * Fica em <dados>/chat, separado do banco:
 *   log.jsonl   uma linha por gravação de mensagem (a última linha de cada id é a que vale)
 *   state.json  conversas, chaves públicas, chaves de conversa embrulhadas, até onde cada um leu, as mensagens agendadas
 *               (já cifradas: o servidor só sabe pra quando são) e os cofres (chaves de cada pessoa, cifradas com a senha dela)
 *   files/      anexos cifrados, pelo id
 *
 * Quem é quem vem da sessão. Além disso, a primeira chave pública que aparece pra uma pessoa fica valendo e todo pedido
 * vem assinado por ela: sessão roubada não lê nem escreve conversa. Outro aparelho da mesma pessoa é liberado por um
 * que já está dentro, pela senha das conversas (cofre) ou começando do zero.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');
const C = require('./chat-crypto');
const { appendPart } = require('./parts');

const MAX_FILE = 500 * 1024 * 1024;
const MIN_FREE = 1024 * 1024 * 1024; // nunca deixa a máquina do servidor com menos de 1 GB livre
const ORPHAN_MS = 6 * 3600000; // anexo enviado que nunca virou mensagem
const SKEW_MS = 60000; // validade de um pedido assinado
const META_MAX = 120 * 1024; // nome e foto do grupo, cifrados
const MAX_LATER = 366 * 86400000; // até quando dá pra agendar
const MAX_SCHED = 100; // agendadas por pessoa
const MAX_TTL = 365 * 86400; // mensagem temporária: prazo máximo, em segundos
const MAX_STICKERS = 60; // por grupo
const MAX_STICKER = 600 * 1024;
const CALL_GRACE_MS = 45000; // o aparelho tenta religar em intervalos de até uns 20 s (web/js/live.js)
const PERMS = ['post', 'edit', 'add', 'call', 'sticker', 'fx', 'pin']; // o que dá pra deixar só com os administradores
const MAX_PINS = 3; // fixadas por conversa: a mais velha dá lugar
const MAX_TOPS = 3; // conversas que cada pessoa fixa no topo da lista
const MAX_CALL = 8; // cada um manda vídeo direto pra todos os outros

const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });
const isId = (v) => /^[0-9a-f]{32}$/.test(String(v || ''));
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
const list = (v) => (Array.isArray(v) ? v : []);

/** Conteúdo cifrado, do jeito que o app manda. Aqui só dá pra conferir o formato e quem assinou. */
function envelope(v, signer, max = 64 * 1024) {
  const s = (x, n) => typeof x === 'string' && x.length <= n && /^[A-Za-z0-9_-]+$/.test(x);
  if (!v || v.spk !== signer || !Number.isInteger(v.e) || v.e < 1 || !s(v.iv, 16) || !s(v.ct, max) || !s(v.sig, 86)) throw fail(400, 'Conteúdo cifrado inválido');
  return { e: v.e, spk: v.spk, iv: v.iv, ct: v.ct, sig: v.sig };
}
function cleanWrap(w, box) {
  const s = (x) => typeof x === 'string' && x.length <= 200;
  if (!w || w.to !== box || ![w.eph, w.spk, w.iv, w.ct, w.sig].every(s)) throw fail(400, 'Chave embrulhada inválida');
  return { to: w.to, eph: w.eph, spk: w.spk, iv: w.iv, ct: w.ct, sig: w.sig };
}

/**
 * news(id, { kind: 'msg' | 'call', from, conv, group, n }) -> mensagem ou chamada nova pra alguém que não calou a conversa
 * lonely(id) -> a pessoa saiu da chamada por ficar `aloneMs` sozinha nela
 * user(id) -> { id, name, presence } de quem existe e não foi banido, ou null
 * people(me, ids) -> o que `me` pode ver de cada pessoa; circle(me) -> ids de quem ela segue e de quem a segue
 * blocked(a, b) -> a bloqueou b; mayWrite(me, id) -> `id` aceita que `me` comece uma conversa; boss(id) -> administra o Bismuto
 */
function createChat({ dir, user, people, circle, blocked, mayWrite, boss = () => false, json, lonely = () => {}, aloneMs = 5 * 60000, news = () => {} }) {
  const filesDir = path.join(dir, 'files');
  const logFile = path.join(dir, 'log.jsonl');
  const stateFile = path.join(dir, 'state.json');
  fs.mkdirSync(filesDir, { recursive: true });

  // ---------- armazenamento ----------
  let st = { ids: {}, vaults: {}, vouch: {}, convs: {}, reads: {}, got: {}, sched: {}, seq: 0 }; // reads e got: até qual mensagem cada um viu e recebeu
  try {
    st = { ...st, ...JSON.parse(fs.readFileSync(stateFile, 'utf8')) };
  } catch (e) {
    if (fs.existsSync(stateFile)) {
      console.error('[chat] state.json corrompido, fazendo backup:', e.message);
      fs.copyFileSync(stateFile, `${stateFile}.bak-${Date.now()}`);
    }
  }

  const byId = new Map();
  const byConv = new Map(); // conversa -> mensagens em ordem
  const files = new Map(); // id -> { by, at, conv? }
  let seq = st.seq; // as que já venceram não estão mais no log, e o número delas não pode voltar
  let lines = 0;
  const listOf = (conv) => byConv.get(conv) || byConv.set(conv, []).get(conv);

  function compact() {
    const tmp = logFile + '.tmp';
    fs.writeFileSync(tmp, [...byId.values()].map((m) => JSON.stringify(m) + '\n').join(''));
    fs.renameSync(tmp, logFile);
    lines = byId.size;
  }
  if (fs.existsSync(logFile)) {
    const text = fs.readFileSync(logFile, 'utf8');
    for (const line of text.split('\n')) {
      if (!line) continue;
      lines++;
      try {
        const m = JSON.parse(line);
        byId.set(m.id, m);
      } catch {} // linha cortada por queda de energia
    }
    for (const m of [...byId.values()].sort((a, b) => a.id - b.id)) {
      listOf(m.conv).push(m);
      seq = Math.max(seq, m.id);
      for (const f of m.files) files.set(f, { by: m.from, conv: m.conv, msg: m.id });
    }
    if (lines > byId.size * 2 || (text && !text.endsWith('\n'))) compact();
  }
  function saveMsg(m) {
    fs.appendFileSync(logFile, JSON.stringify(m) + '\n');
    lines++;
  }
  let timer = null;
  const vaultText = new WeakMap(); // o cofre é grande e quase nunca muda: o texto dele não é refeito a cada gravação
  const textOf = (v) => vaultText.get(v) || vaultText.set(v, JSON.stringify(v)).get(v);
  const stateText = () => `${JSON.stringify({ ...st, vaults: undefined }).slice(0, -1)},"vaults":{${Object.entries(st.vaults).map(([k, v]) => `${JSON.stringify(k)}:${textOf(v)}`).join(',')}}}`;
  let saves = 0; // conta as gravações: a demorada que ficou pra trás não pisa numa mais nova
  let writing = false;
  let again = false; // mudou enquanto gravava
  function saveState() {
    clearTimeout(timer);
    timer = null;
    again = false;
    saves++;
    fs.writeFileSync(stateFile + '.tmp', stateText());
    fs.renameSync(stateFile + '.tmp', stateFile);
  }
  /** Leitura muda toda hora: junta as gravações e escreve sem parar o servidor. */
  async function saveSoon() {
    timer = null;
    writing = true;
    const mine = ++saves;
    try {
      await fs.promises.writeFile(stateFile + '.soon', stateText());
      if (mine === saves) fs.renameSync(stateFile + '.soon', stateFile);
    } catch (e) {
      console.error('[chat] não consegui gravar o estado:', e.message);
      again ||= mine === saves;
    }
    writing = false;
    if (again) { again = false; saveLater(); }
  }
  const saveLater = () => { if (writing) again = true; else timer ||= setTimeout(saveSoon, 1000); };
  saveState();
  for (const s of Object.values(st.sched)) for (const f of s.files) files.set(f, { by: s.from, at: Date.now(), sched: s.id });
  for (const c of Object.values(st.convs)) for (const f of c.stickers?.files || []) files.set(f.id, { by: f.by, conv: c.id, sticker: true });
  for (const f of fs.readdirSync(filesDir)) if (!files.has(f)) fs.rmSync(path.join(filesDir, f), { force: true });

  // ---------- quem está pedindo ----------
  const nonces = new Map(); // pedidos já vistos: um pedido copiado da rede não vale de novo
  const pending = new Map(); // dev -> { card, at, grant? }
  function prove(key, text, nonce, sig) {
    if (!/^[A-Za-z0-9_-]{16,32}$/.test(nonce) || !C.verify(key, text, sig)) throw fail(401, 'Assinatura inválida', 'sig');
    const now = Date.now();
    if (nonces.size > 5000) for (const [n, t] of nonces) if (now - t > SKEW_MS * 2) nonces.delete(n);
    if (nonces.has(key + nonce)) throw fail(401, 'Pedido repetido', 'sig');
    nonces.set(key + nonce, now);
  }
  function readRaw(req, limit) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > limit) {
          reject(fail(413, 'Pedido grande demais'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }
  /** Confere a assinatura e devolve { me, key, body }. `streamed`: o corpo é um anexo e é lido depois. */
  async function identify(req, me, streamed, limit = 4 * 1024 * 1024) {
    const h = (n) => String(req.headers['x-bz-' + n] || '');
    const [key, time, nonce] = [h('key'), h('time'), h('nonce')];
    if (!C.isKey(key)) throw fail(401, 'Abra as conversas de novo', 'no-key');
    if (Math.abs(Date.now() - Number(time)) > SKEW_MS || !/^\d+$/.test(time)) throw fail(401, 'Relógio diferente do servidor', 'clock');
    const buf = streamed ? null : await readRaw(req, limit);
    prove(key, C.requestText(req.method, req.url, time, nonce, streamed ? 'stream' : C.hash(buf)), nonce, h('sig'));
    let body = {};
    if (buf && buf.length) { try { body = JSON.parse(buf.toString('utf8')) || {}; } catch { throw fail(400, 'JSON inválido'); } }
    return { me, key, body };
  }
  function check({ me, key }) {
    if (own(st.ids, me)?.sign !== key) throw fail(403, 'Entre nas conversas de novo', 'hello');
  }
  function hello({ me, key, body }) {
    const card = body.card;
    if (!C.validCard(card) || card.sign !== key) throw fail(400, 'Chave inválida');
    if (!own(st.ids, me)) {
      st.ids[me] = { sign: card.sign, box: card.box, sig: card.sig };
      saveState();
      peopleChanged(me);
    } else if (st.ids[me].sign !== key) {
      const p = pending.get(me);
      if (p && p.card.sign === key) {
        if (p.grant) { pending.delete(me); throw Object.assign(fail(403, 'Liberado', 'granted'), { grant: p.grant }); }
      } else {
        pending.set(me, { card: { sign: card.sign, box: card.box, sig: card.sig }, at: new Date().toISOString() });
        toDev(me, { t: 'conv' });
      }
      throw Object.assign(fail(403, 'Você já usa as conversas em outro aparelho', 'pending'), { vault: own(st.vaults, me) || null });
    }
  }
  /** Começa do zero com a chave nova. As mensagens antigas dependem de alguém de cada conversa liberar de novo. */
  function reset(me, card) {
    st.ids[me] = { sign: card.sign, box: card.box, sig: card.sig };
    delete st.vaults[me];
    delete st.vouch[me];
    pending.delete(me);
    saveState();
    for (const [conn, c] of clients) if (c.dev === me) { clients.delete(conn); conn.send({ t: 'chat-out' }); }
    for (const c of Object.values(st.convs)) if (isMember(c, me)) emit(c, { t: 'conv' });
    peopleChanged(me);
  }

  // ---------- conversas ----------
  // Além de members, um grupo pode ter: hideOld (quem entrar não vê o que veio antes), since { pessoa: { id, e } }
  // (a partir de qual mensagem e de qual chave ela vê), quiet (os avisos começam desligados) e ttl (em quantos segundos
  // as mensagens novas somem), admins (além de quem criou, que é `by`), perms { o quê: 'admin' } (o que não está lá é de
  // todos) e stickers { ver, env, files: [{ id, by }] }: a lista vai cifrada, e as imagens são anexos cifrados.
  const isBoss = (c, me) => c.by === me || list(c.admins).includes(me);
  const can = (c, me, what) => c.type === 'dm' || isBoss(c, me) || (c.perms || {})[what] !== 'admin';
  const need = (c, me, what, msg) => { if (!can(c, me, what)) throw fail(403, `Só os administradores ${msg}`, 'perm'); };
  const keepSticker = (c, f) => files.set(f.id, { by: f.by, conv: c.id, sticker: true });
  function dropFile(id) {
    files.delete(id);
    fs.rmSync(path.join(filesDir, id), { force: true });
  }
  /** Lista nova de stickers: { ver, env, files: [ids] }. `ver` não deixa duas pessoas mexendo juntas apagarem a mudança uma da outra. */
  function setStickers(c, me, key, v) {
    const old = c.stickers || { ver: 0, files: [] };
    if (v.ver !== old.ver + 1) throw fail(409, 'Os stickers acabaram de mudar', 'stickers');
    const env = envelope(v.env, key, META_MAX);
    const ids = [...new Set(list(v.files))];
    if (ids.length > MAX_STICKERS) throw fail(400, `Cada grupo pode ter até ${MAX_STICKERS} stickers`);
    const gone = old.files.filter((f) => !ids.includes(f.id));
    if (gone.some((f) => f.by !== me) && !isBoss(c, me)) throw fail(403, 'Só os administradores tiram o sticker de outra pessoa');
    const next = ids.map((id) => {
      const had = old.files.find((f) => f.id === id);
      if (had) return had;
      const f = isId(id) && files.get(id);
      if (!f || f.by !== me || f.conv || f.sched || (f.size && f.got !== f.size)) throw fail(400, 'A imagem não está mais no servidor, envie de novo');
      if (fs.statSync(path.join(filesDir, id)).size > MAX_STICKER) throw fail(413, 'O sticker pode ter até 500 KB');
      return { id, by: me };
    });
    c.stickers = { ver: v.ver, env, files: next };
    for (const f of next) keepSticker(c, f);
    for (const f of gone) dropFile(f.id);
  }
  /** Quem saiu deixa de administrar. Se era quem criou, passa pra outro administrador ou pro mais antigo. */
  function handOver(c) {
    if (!c.members.includes(c.by)) c.by = list(c.admins).find((d) => c.members.includes(d)) || c.members[0] || null;
    if (c.admins) c.admins = c.admins.filter((d) => d !== c.by && c.members.includes(d));
    for (const mine of [c.bells, c.tops, c.shelves]) for (const d of Object.keys(mine || {})) if (!c.members.includes(d)) delete mine[d];
  }
  const isMember = (c, id) => c.members.includes(id);
  const since = (c, dev) => own(c.since || {}, dev) || { id: 0, e: 0 };
  /** Entrou agora: com hideOld, só vê daqui pra frente. */
  function joined(c, dev) {
    if (c.hideOld) (c.since ||= {})[dev] = { id: lastId(c.id), e: c.keys.length };
    else if (c.since) delete c.since[dev];
    (st.reads[c.id] ||= {})[dev] = lastId(c.id);
  }
  /** Nunca teve chave nenhuma daqui: é gente nova, e não aparelho novo de quem já estava. */
  const isFresh = (c, dev) => !own(c.since || {}, dev) && !c.keys.some((k) => own(k.wraps, dev));
  function giveWraps(c, dev, wraps, giver) {
    for (const k of c.keys) {
      const w = wraps && own(wraps, k.e);
      if (w && k.e >= since(c, dev).e && validWrap(k, giver) && !validWrap(k, dev)) k.wraps[dev] = cleanWrap(w, st.ids[dev].box);
    }
  }
  /** Conversa direta com alguém bloqueado, de um lado ou do outro, fica parada. Grupo não muda. */
  function open(c, me) {
    if (c.type !== 'dm') return;
    const other = c.members.find((d) => d !== me);
    if (blocked(me, other)) throw fail(403, 'Você bloqueou essa pessoa. Desbloqueie pra falar com ela', 'blocked');
    if (blocked(other, me)) throw fail(403, 'Essa pessoa não está recebendo mensagens nem ligações suas', 'blocked');
  }
  const lastId = (conv) => listOf(conv).at(-1)?.id || 0;
  const validWrap = (k, dev) => !!own(k.wraps, dev) && own(st.ids, dev)?.box === k.wraps[dev].to;
  function convFor(id, me) {
    const c = own(st.convs, id);
    if (!c || !isMember(c, me)) throw fail(404, 'Conversa não encontrada');
    return c;
  }
  function view(c, me) {
    const all = listOf(c.id);
    const reads = st.reads[c.id] || {};
    const from = since(c, me).id;
    const members = c.members;
    return {
      id: c.id, type: c.type, by: c.by, at: c.at, meta: c.meta, members, reads, got: st.got[c.id] || {}, unread: unreadOf(c, me), bell: own(c.bells || {}, me) ?? null, top: own(c.tops || {}, me) || 0, shelf: !!own(c.shelves || {}, me), pins: pinsOf(c, me), last: lastId(c.id) > from ? all.at(-1) : null, call: callView(c.id),
      hideOld: !!c.hideOld, quiet: !!c.quiet, ttl: c.ttl || 0, admins: c.admins || [], perms: c.perms || {}, stickers: c.stickers || null, fresh: c.hideOld ? members.filter((d) => isFresh(c, d)) : [],
      // de cada chave só vai o embrulho da própria pessoa, e quem mais tem um válido
      keys: c.keys.map((k) => ({ e: k.e, by: k.by, proof: k.proof, mine: validWrap(k, me) ? k.wraps[me] : null, holders: Object.keys(k.wraps).filter((d) => validWrap(k, d)) })),
    };
  }
  /** Chaves novas que quem administra confirmou, assinadas por ele: { pessoa: { by, spk, sign, box, sig } }. Cada aparelho confere a assinatura. */
  function vouched(who) {
    const good = who.filter((d) => { const v = own(st.vouch, d); const c = v && own(st.ids, d); return c && c.sign === v.sign && c.box === v.box && boss(v.by) && own(st.ids, v.by)?.sign === v.spk; });
    return Object.fromEntries(good.map((d) => [d, st.vouch[d]]));
  }
  /** `extra`: gente que a tela acabou de abrir pra conversar e que ainda não está em lugar nenhum daqui. */
  function overview(me, extra = []) {
    const p = pending.get(me);
    const convs = Object.values(st.convs).filter((c) => isMember(c, me));
    const who = [...new Set([me, ...circle(me), ...convs.flatMap((c) => c.members), ...extra.slice(0, 20)])];
    const vouch = vouched(who);
    const cards = [...new Set([...who, ...Object.values(vouch).map((v) => v.by)])]; // a chave de quem confirmou vai junto, pra conferir a assinatura
    return {
      me, maxFile: MAX_FILE, maxCall: MAX_CALL, people: people(me, who), vouch,
      ids: Object.fromEntries(cards.filter((d) => own(st.ids, d)).map((d) => [d, st.ids[d]])),
      vault: !!own(st.vaults, me),
      link: p && !p.grant ? p.card : null, // outro aparelho meu querendo entrar
      convs: convs.map((c) => view(c, me)),
      sched: mySched(me),
    };
  }
  /** Chave nova da conversa: { e, proof, wraps: { pessoa: embrulho } }. */
  function addKey(c, me, k) {
    const last = c.keys.at(-1);
    if (!k || k.e !== c.keys.length + 1) throw fail(409, 'A chave da conversa acabou de mudar', 'key');
    // quem não tem a chave atual só pode criar outra se ninguém mais tiver (todo mundo formatou o PC)
    if (last && !validWrap(last, me) && c.members.some((d) => validWrap(last, d))) throw fail(403, 'Você ainda não tem a chave desta conversa', 'no-conv-key');
    const wraps = {};
    for (const [dev, w] of Object.entries(k.wraps || {})) if (isMember(c, dev) && own(st.ids, dev)) wraps[dev] = cleanWrap(w, st.ids[dev].box);
    if (!own(wraps, me)) throw fail(400, 'Chave da conversa inválida');
    c.keys.push({ e: k.e, by: me, at: new Date().toISOString(), proof: k.proof ? String(k.proof).slice(0, 64) : null, wraps });
  }

  // ---------- tempo real ----------
  const clients = new Map(); // conexão -> { dev, sid }
  function toDev(dev, ev) {
    for (const [conn, c] of clients) if (c.dev === dev) conn.send(ev);
  }
  function emit(c, ev, extra = []) {
    for (const dev of new Set([...c.members, ...extra])) toDev(dev, ev);
  }

  /** As fixadas que a pessoa pode ver, da mais nova pra mais velha. */
  const pinsOf = (c, dev) => list(c.pins).filter((id) => byId.has(id) && !byId.get(id).deleted && sees(c, dev, id)).map((id) => byId.get(id));
  function dropPin(c, id) {
    if (!list(c.pins).includes(id)) return false;
    c.pins = c.pins.filter((x) => x !== id);
    return true;
  }
  /** Quem quer aviso desta conversa: o que a pessoa escolheu no sino ou, sem escolha, o jeito do grupo. */
  const bell = (c, dev) => own(c.bells || {}, dev) ?? !c.quiet;
  function unreadOf(c, dev) {
    const all = listOf(c.id);
    const read = Math.max(own(st.reads[c.id] || {}, dev) || 0, since(c, dev).id);
    let n = 0;
    for (let i = all.length - 1; i >= 0 && all[i].id > read; i--) if (all[i].from !== dev && !all[i].deleted && !all[i].sys) n++;
    return n;
  }
  function spread(c, from, kind) {
    for (const dev of c.members) if (dev !== from && bell(c, dev) && (kind === 'call' || !own(c.shelves || {}, dev))) news(dev, { kind, from, conv: c.id, group: c.type !== 'dm', n: kind === 'msg' ? unreadOf(c, dev) : 0 });
  }

  // ---------- chamadas ----------
  // O servidor só diz quem está na chamada e repassa os sinais cifrados. Voz e vídeo vão direto entre os aparelhos.
  const calls = new Map(); // conversa -> { id, by, at, people: Map(dev -> sid) }
  function callView(conv) {
    const k = calls.get(conv);
    return k ? { id: k.id, n: k.n, by: k.by, at: k.at, people: [...k.people].map(([dev, sid]) => ({ dev, sid })) } : null;
  }
  function joinCall(c, me, sid) {
    if (!calls.has(c.id)) need(c, me, 'call', 'começam chamadas neste grupo');
    if (!isId(sid) || ![...clients.values()].some((x) => x.dev === me && x.sid === sid)) throw fail(409, 'Reconectando, tente de novo');
    for (const [conv, k] of calls) if (conv !== c.id && k.people.has(me)) leaveCall(conv, me);
    let k = calls.get(c.id);
    const fresh = !k;
    if (!k) calls.set(c.id, (k = { id: crypto.randomBytes(8).toString('hex'), by: me, at: new Date().toISOString(), n: 0, people: new Map() })); // n: conta as mudanças, pra lista velha que chega atrasada não valer
    if (!k.people.has(me) && k.people.size >= MAX_CALL) throw fail(409, `A chamada está cheia (máximo ${MAX_CALL} pessoas)`);
    k.people.set(me, sid);
    k.n++;
    watchAlone(c.id);
    emit(c, { t: 'call', conv: c.id, call: callView(c.id) });
    if (fresh) spread(c, me, 'call');
    return callView(c.id);
  }
  const alone = new Map(); // conversa -> { dev, t }: quem está sozinho na chamada, e o relógio pra tirar
  function watchAlone(conv) {
    const k = calls.get(conv);
    const dev = k && k.people.size === 1 ? [...k.people.keys()][0] : null;
    const was = alone.get(conv);
    if (was && was.dev === dev) return;
    if (was) { clearTimeout(was.t); alone.delete(conv); }
    if (!dev) return;
    const t = setTimeout(() => {
      alone.delete(conv);
      toDev(dev, { t: 'call-alone', conv }); // vai antes da lista: sem isso o app acha que a conexão caiu e volta
      leaveCall(conv, dev);
      lonely(dev);
    }, aloneMs);
    alone.set(conv, { dev, t });
  }
  function leaveCall(conv, me, sid) {
    const k = calls.get(conv);
    if (!k || !k.people.has(me) || (sid && k.people.get(me) !== sid)) return;
    k.people.delete(me);
    k.n++;
    if (!k.people.size) calls.delete(conv);
    watchAlone(conv);
    emit(st.convs[conv], { t: 'call', conv, call: callView(conv) });
  }

  // ---------- mensagens ----------
  function send(c, me, key, body) {
    const cid = String(body.cid || '');
    if (!isId(cid)) throw fail(400, 'Mensagem inválida');
    const dup = listOf(c.id).slice(-200).find((m) => m.cid === cid);
    if (dup) return withQuote(dup, me); // reenvio de uma que já tinha chegado
    const m = post(c, me, content(c, me, key, body));
    (st.reads[c.id] ||= {})[me] = m.id;
    saveLater();
    return withQuote(m, me);
  }
  /** Confere o que veio pra ser enviado, agora ou depois. */
  function content(c, me, key, body) {
    const env = envelope(body.env, key);
    if (env.e !== c.keys.length) throw fail(409, 'A chave da conversa acabou de mudar', 'key');
    const atts = [...new Set(list(body.files))].slice(0, 20);
    for (const id of atts) {
      const f = isId(id) && files.get(id);
      if (!f || f.by !== me || f.conv || f.sched || (f.size && f.got !== f.size)) throw fail(400, 'O anexo não está mais no servidor, envie de novo');
    }
    return { cid: String(body.cid), env, files: atts, reply: Number(body.reply) || null };
  }
  function post(c, me, { cid, env, files: atts, reply: to }, extra = {}) {
    const reply = byId.get(to);
    const m = { id: ++seq, conv: c.id, from: me, at: new Date().toISOString(), cid, ver: 1, env, files: atts, reply: reply && reply.conv === c.id ? reply.id : null, rx: {}, edited: null, deleted: false, ...extra };
    if (c.ttl) m.exp = new Date(Date.now() + c.ttl * 1000).toISOString();
    saveMsg(m);
    byId.set(m.id, m);
    listOf(c.id).push(m);
    for (const id of atts) Object.assign(files.get(id), { conv: c.id, msg: m.id, sched: null });
    emitMsg(c, 'msg', m);
    if (!m.sys) spread(c, me, 'msg');
    if (m.exp) {
      st.seq = seq;
      saveLater();
      expire();
    }
    return m;
  }
  /** Aviso do grupo, que o próprio servidor escreve. k: in (entrou), out (saiu), kick (tiraram), boss (virou administrador), unboss (deixou de ser), pin (fixou uma mensagem). Não conta como mensagem nova. */
  function note(c, by, k, who) {
    who = who.filter((d) => user(d));
    if (!who.length || !c.members.length) return;
    const names = Object.fromEntries([by, ...who].map((d) => [d, user(d)?.name || ''])); // quem saiu pode não aparecer mais pra quem ficou
    post(c, by, { cid: crypto.randomBytes(16).toString('hex'), env: null, files: [], reply: null }, { sys: { k, who, names } });
  }
  let expTimer = null;
  /** Some com as temporárias que venceram, com os anexos, e espera a próxima. O que venceu com o servidor desligado some assim que ele volta. */
  function expire() {
    clearTimeout(expTimer);
    const gone = new Map();
    let next = Infinity;
    for (const m of byId.values()) {
      if (!m.exp) continue;
      const t = Date.parse(m.exp);
      if (t > Date.now()) { next = Math.min(next, t); continue; }
      gone.set(m.conv, [...(gone.get(m.conv) || []), m.id]);
      byId.delete(m.id);
      for (const f of m.files) {
        files.delete(f);
        fs.rmSync(path.join(filesDir, f), { force: true });
      }
    }
    if (gone.size) {
      st.seq = seq;
      saveState();
      for (const [conv, ids] of gone) {
        byConv.set(conv, listOf(conv).filter((m) => byId.has(m.id)));
        if (own(st.convs, conv)) emit(st.convs[conv], { t: 'gone', conv, ids });
      }
      compact(); // tira o conteúdo do arquivo também
    }
    expTimer = next < Infinity ? setTimeout(expire, Math.min(20000, Math.max(5, next - Date.now()))) : null;
  }

  // ---------- agendadas ----------
  const mySched = (me) => Object.values(st.sched).filter((s) => s.from === me).sort((a, b) => a.when.localeCompare(b.when));
  function whenOf(v) {
    const t = Date.parse(v);
    if (!Number.isFinite(t) || t <= Date.now()) throw fail(400, 'Escolha um horário que ainda não passou');
    if (t > Date.now() + MAX_LATER) throw fail(400, 'Dá pra agendar até um ano pra frente');
    return new Date(t).toISOString();
  }
  function schedule(c, me, key, body) {
    if (!isId(body.cid)) throw fail(400, 'Mensagem inválida');
    const dup = Object.values(st.sched).find((s) => s.from === me && s.cid === body.cid);
    if (dup) return dup; // reenvio de uma que já tinha chegado
    if (mySched(me).length >= MAX_SCHED) throw fail(400, `Máximo de ${MAX_SCHED} mensagens agendadas`);
    const when = whenOf(body.when);
    const s = { id: crypto.randomBytes(16).toString('hex'), conv: c.id, from: me, when, ...content(c, me, key, body) };
    st.sched[s.id] = s;
    for (const f of s.files) files.get(f).sched = s.id;
    schedChanged(me);
    return s;
  }
  function schedChanged(me) {
    saveState();
    toDev(me, { t: 'conv' });
    runDue();
  }
  /** Tira da agenda sem enviar, com os anexos. */
  function unschedule(s) {
    delete st.sched[s.id];
    for (const f of s.files) {
      files.delete(f);
      fs.rmSync(path.join(filesDir, f), { force: true });
    }
  }
  /** Envia agora uma agendada. Quem saiu da conversa nesse meio-tempo não manda mais nada nela. */
  function dispatch(s) {
    const c = own(st.convs, s.conv);
    if (!c || !isMember(c, s.from) || !user(s.from) || !can(c, s.from, 'post')) return unschedule(s);
    if (c.type === 'dm' && c.members.some((a) => c.members.some((b) => blocked(a, b)))) return unschedule(s); // bloqueou depois de agendar
    // não conta como "li a conversa": a pessoa pode nem estar por perto
    if (!listOf(c.id).slice(-200).some((m) => m.cid === s.cid)) post(c, s.from, s, { sched: true });
    delete st.sched[s.id];
  }
  let dueTimer = null;
  /** Manda o que já passou da hora e espera a próxima. O que venceu com o servidor desligado sai assim que ele volta. */
  function runDue() {
    clearTimeout(dueTimer);
    dueTimer = null;
    const now = Date.now();
    const all = Object.values(st.sched).sort((a, b) => a.when.localeCompare(b.when));
    const due = all.filter((s) => Date.parse(s.when) <= now);
    let failed = false;
    for (const s of due) {
      try { dispatch(s); } catch (e) { failed = true; console.error('[chat] agendada', s.id, e.message); }
    }
    if (due.length) {
      saveState();
      for (const dev of new Set(due.map((s) => s.from))) toDev(dev, { t: 'conv' });
    }
    // no máximo 20 s: se o relógio da máquina for acertado ou ela voltar da suspensão, a hora certa continua valendo
    const next = Object.values(st.sched).reduce((t, s) => Math.min(t, Date.parse(s.when)), Infinity);
    if (next < Infinity) dueTimer = setTimeout(runDue, Math.min(20000, Math.max(next - Date.now(), failed ? 5000 : 5)));
  }
  const sees = (c, dev, id) => id > since(c, dev).id;
  /** A citada vai junto: ela pode não estar carregada na tela. Quem não vê as antigas também não vê a citada. */
  const withQuote = (m, dev) => ({ ...m, quote: (m.reply && sees(st.convs[m.conv], dev, m.reply) && byId.get(m.reply)) || null });
  function emitMsg(c, t, m) {
    for (const dev of c.members) if (sees(c, dev, m.id)) toDev(dev, { t, m: withQuote(m, dev) });
  }
  function touch(c, m, me) {
    saveMsg(m);
    emitMsg(c, 'upd', m);
    return withQuote(m, me);
  }
  function page(c, q, me) {
    const first = since(c, me).id;
    const all = first ? listOf(c.id).filter((m) => m.id > first) : listOf(c.id);
    const limit = Math.min(500, Math.max(1, Number(q.get('limit')) || 50));
    const idx = (id) => { const i = all.findIndex((m) => m.id >= id); return i < 0 ? all.length : i; };
    let from = Math.max(0, all.length - limit);
    let to = all.length;
    if (q.get('before')) { to = idx(Number(q.get('before'))); from = Math.max(0, to - limit); }
    else if (q.get('after')) { from = idx(Number(q.get('after')) + 1); to = Math.min(all.length, from + limit); }
    else if (q.get('around')) { from = Math.max(0, idx(Number(q.get('around'))) - Math.floor(limit / 2)); to = Math.min(all.length, from + limit); }
    return { items: all.slice(from, to).map((m) => withQuote(m, me)), older: from > 0, newer: to < all.length };
  }

  // ---------- anexos ----------
  /** Anexo novo: reserva o lugar. Os bytes vêm em pedaços, porque a Cloudflare não passa pedido maior que 100 MB. */
  async function reserve(me, size) {
    if (!Number.isInteger(size) || size <= 0) throw fail(400, 'O arquivo está vazio');
    if (size > C.sealedSize(MAX_FILE)) throw fail(413, 'Arquivo grande demais (máximo 500 MB)');
    for (const [id, f] of files) {
      if (f.conv || f.sched || Date.now() - f.at < ORPHAN_MS) continue;
      files.delete(id);
      fs.rmSync(path.join(filesDir, id), { force: true });
    }
    const disk = await fs.promises.statfs(filesDir);
    if (disk.bavail * disk.bsize - size < MIN_FREE) throw fail(507, 'Pouco espaço em disco no servidor');
    const id = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(path.join(filesDir, id), '');
    files.set(id, { by: me, at: Date.now(), size });
    return { id };
  }
  /** PUT /files/:id?at=N: o pedaço que começa em N. Devolve até onde o servidor já tem. */
  async function receive(req, me, id, at) {
    const f = isId(id) && files.get(id);
    if (!f || f.by !== me || !f.size || f.conv || f.sched) throw fail(404, 'Este envio não existe mais');
    f.at = Date.now();
    return { at: await appendPart(req, f, path.join(filesDir, id), at) };
  }
  function sendFile(req, res, me, id) {
    const f = isId(id) && files.get(id);
    if (!f || !(f.conv ? isMember(st.convs[f.conv], me) && (f.sticker || sees(st.convs[f.conv], me, f.msg)) : f.by === me)) throw fail(404, 'Arquivo não encontrado');
    const file = path.join(filesDir, id);
    if (!fs.existsSync(file)) throw fail(404, 'Este arquivo não está mais no servidor');
    const size = fs.statSync(file).size;
    const r = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
    const start = r ? Number(r[1]) : 0;
    const end = r ? Math.min(size - 1, Number(r[2])) : size - 1;
    if (start > end) throw fail(416, 'Pedaço inválido');
    res.writeHead(r ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Length': end - start + 1 });
    return pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {}); // fechou no meio
  }

  // ---------- rotas (/api/chat/...) ----------
  async function route(req, res, url, parts, me) {
    const [, , what, id, sub] = parts;
    const is = (method, w, s) => req.method === method && what === w && sub === s;
    if (is('GET', 'time')) return json(res, 200, { now: Date.now() });
    // o anexo está cifrado e quem baixa é o service worker, que não tem as chaves: basta a sessão
    if (is('GET', 'files') && id) return sendFile(req, res, me, id);
    const who = await identify(req, me, is('PUT', 'files'));
    const { key, body } = who;
    if (is('POST', 'hello')) {
      hello(who);
      return json(res, 200, overview(me, list(body.with)));
    }
    // POST /reset { card }  : perdeu os outros aparelhos e a senha das conversas
    if (is('POST', 'reset')) {
      if (!C.validCard(body.card) || body.card.sign !== key) throw fail(400, 'Chave inválida');
      reset(me, body.card);
      return json(res, 200, { ok: true });
    }
    check(who);

    if (is('GET', 'overview')) return json(res, 200, overview(me, String(url.searchParams.get('with') || '').split(',').filter(Boolean)));
    if (is('POST', 'files') && !id) return json(res, 200, await reserve(me, body.size));
    if (is('PUT', 'files')) return json(res, 200, await receive(req, me, id, Number(url.searchParams.get('at'))));

    // POST /vault { vault }  : as chaves da pessoa, cifradas com a senha das conversas. Vazio apaga
    if (is('POST', 'vault')) {
      const v = body.vault;
      const s = (x, n) => typeof x === 'string' && x.length <= n && /^[A-Za-z0-9_-]+$/.test(x);
      if (v && !(s(v.salt, 64) && s(v.iv, 32) && s(v.ct, 3 * 1024 * 1024) && Number.isInteger(v.iter))) throw fail(400, 'Cofre inválido');
      if (v) st.vaults[me] = { salt: v.salt, iter: v.iter, iv: v.iv, ct: v.ct };
      else delete st.vaults[me];
      saveLater();
      return json(res, 200, { ok: true });
    }

    // POST /got { convs: { conversa: id } }  : até onde as mensagens já chegaram no aparelho da pessoa
    if (is('POST', 'got')) {
      // invisível: confirmar o recebimento entregaria que a pessoa está ali. O app avisa de novo quando ela voltar
      if (user(me)?.presence === 'invisible') return json(res, 200, { hidden: true });
      for (const [conv, n] of Object.entries(body.convs || {})) {
        const c = own(st.convs, conv);
        if (!c || !isMember(c, me)) continue;
        const upTo = Math.min(lastId(c.id), Number(n) || 0);
        const got = (st.got[c.id] ||= {});
        if (upTo <= Math.max(own(got, me) || 0, own(st.reads[c.id] || {}, me) || 0)) continue;
        got[me] = upTo;
        saveLater();
        emit(c, { t: 'got', conv: c.id, dev: me, id: upTo });
      }
      return json(res, 200, { ok: true });
    }

    // POST /link { sign, grant }  : libera meu outro aparelho, com a identidade embrulhada pra ele
    if (is('POST', 'link')) {
      const p = pending.get(me);
      if (!p || p.card.sign !== body.sign) throw fail(409, 'Esse aparelho não está mais esperando');
      if (body.grant) p.grant = String(body.grant).slice(0, 2 * 1024 * 1024);
      else pending.delete(me);
      toDev(me, { t: 'conv' });
      return json(res, 200, { ok: true });
    }

    // POST /vouch { dev, sign, box, sig }  : quem administra confirma a chave nova de alguém, e os aparelhos de todos liberam sozinhos
    if (is('POST', 'vouch')) {
      if (!boss(me)) throw fail(403, 'Só quem administra pode fazer isso');
      const dev = String(body.dev || '');
      const card = user(dev) && own(st.ids, dev);
      if (!card) throw fail(404, 'Essa pessoa ainda não abriu as conversas');
      if (dev === me) throw fail(400, 'Peça pra outra pessoa que administra confirmar a sua chave');
      if (card.sign !== body.sign || card.box !== body.box) throw fail(409, 'A chave dessa pessoa acabou de mudar de novo. Confirme com ela outra vez');
      if (!C.verify(key, C.vouchText(dev, card), String(body.sig || ''))) throw fail(400, 'Confirmação inválida');
      st.vouch[dev] = { by: me, spk: key, sign: card.sign, box: card.box, sig: String(body.sig) };
      saveState();
      for (const d of new Set([...clients.values()].map((c) => c.dev))) toDev(d, { t: 'conv' });
      return json(res, 200, { ok: true });
    }

    // POST /convs { id, type, members, key, meta? }
    if (is('POST', 'convs') && !id) {
      const others = [...new Set(list(body.members))].filter((m) => m !== me && user(m) && own(st.ids, m));
      if (!others.length) throw fail(400, 'Escolha pelo menos uma pessoa que já abriu as conversas');
      const dm = body.type === 'dm';
      if (dm && others.length !== 1) throw fail(400, 'Conversa direta é entre duas pessoas');
      const old = dm && Object.values(st.convs).find((c) => c.type === 'dm' && c.members.includes(me) && c.members.includes(others[0]));
      if (old) return json(res, 200, view(old, me));
      if (others.some((d) => !mayWrite(me, d))) throw fail(403, dm ? 'Essa pessoa só recebe mensagens de quem ela segue' : 'Alguém da lista só recebe convites de quem segue', 'closed');
      if (!/^[0-9a-f]{16}$/.test(body.id || '') || own(st.convs, body.id)) throw fail(400, 'Conversa inválida');
      const c = { id: body.id, type: dm ? 'dm' : 'group', members: [me, ...others], by: me, at: new Date().toISOString(), meta: dm ? null : envelope(body.meta, key, META_MAX), hideOld: !dm && !!body.hideOld, keys: [] };
      addKey(c, me, body.key);
      st.convs[c.id] = c;
      saveState();
      emit(c, { t: 'conv' });
      return json(res, 200, view(c, me));
    }

    if (what === 'convs' && id) {
      const c = convFor(id, me);
      if (req.method === 'POST' && ['messages', 'schedule', 'typing', 'signal'].includes(sub)) open(c, me);
      if (req.method === 'POST' && ['messages', 'schedule'].includes(sub)) need(c, me, 'post', 'escrevem neste grupo');
      if (is('GET', 'convs', 'messages')) return json(res, 200, page(c, url.searchParams, me));
      if (is('POST', 'convs', 'messages')) return json(res, 200, send(c, me, key, body));
      if (is('POST', 'convs', 'schedule')) return json(res, 200, schedule(c, me, key, body));
      if (is('POST', 'convs', 'typing')) {
        emit(c, { t: 'typing', conv: c.id, dev: me });
        return json(res, 200, { ok: true });
      }
      // POST /convs/:id/bell { on }  : avisar ou não desta conversa. Vale em todos os aparelhos da pessoa
      if (is('POST', 'convs', 'bell')) {
        (c.bells ||= {})[me] = !!body.on;
        saveLater();
        toDev(me, { t: 'conv' });
        return json(res, 200, { ok: true });
      }
      // POST /convs/:id/place { top } ou { shelf }  : fixar no topo da lista ou arquivar, só pra própria pessoa
      if (is('POST', 'convs', 'place')) {
        const put = (key, v) => { if (v) (c[key] ||= {})[me] = v; else if (c[key]) delete c[key][me]; };
        if (typeof body.top === 'boolean') {
          const full = Object.values(st.convs).filter((x) => x !== c && isMember(x, me) && own(x.tops || {}, me)).length >= MAX_TOPS;
          if (body.top && full) throw fail(400, `Dá pra fixar até ${MAX_TOPS} conversas. Desafixe uma pra pôr outra`);
          put('tops', body.top && (own(c.tops || {}, me) || Date.now()));
          if (body.top) put('shelves', false);
        } else if (typeof body.shelf === 'boolean') {
          put('shelves', body.shelf);
          if (body.shelf) put('tops', false);
        } else throw fail(400, 'Pedido inválido');
        saveLater();
        toDev(me, { t: 'conv' });
        return json(res, 200, { ok: true });
      }
      if (is('POST', 'convs', 'read')) {
        const upTo = Math.min(lastId(c.id), Number(body.id) || 0);
        const reads = (st.reads[c.id] ||= {});
        if (upTo > (own(reads, me) || 0)) {
          reads[me] = upTo;
          saveLater();
          emit(c, { t: 'read', conv: c.id, dev: me, id: upTo });
        }
        return json(res, 200, { ok: true });
      }
      // POST /convs/:id/keys { key }  : chave nova   |   /wraps { dev, wraps: { e: embrulho } }  : dá as chaves pra alguém
      if (is('POST', 'convs', 'keys')) {
        addKey(c, me, body.key);
        saveState();
        emit(c, { t: 'conv' });
        return json(res, 200, view(c, me));
      }
      if (is('POST', 'convs', 'wraps')) {
        const dev = String(body.dev || '');
        if (!isMember(c, dev) || !own(st.ids, dev)) throw fail(404, 'Pessoa não encontrada');
        if (c.hideOld && isFresh(c, dev)) joined(c, dev);
        giveWraps(c, dev, body.wraps, me);
        saveState();
        emit(c, { t: 'conv' });
        return json(res, 200, { ok: true });
      }
      if (is('POST', 'convs', 'call')) {
        if (!body.leave) open(c, me);
        if (body.leave) leaveCall(c.id, me, body.sid);
        return json(res, 200, { call: body.leave ? callView(c.id) : joinCall(c, me, body.sid) });
      }
      // sinal da chamada, cifrado: vai só pra pessoa certa
      if (is('POST', 'convs', 'signal')) {
        if (!isMember(c, body.to)) throw fail(404, 'Pessoa não encontrada');
        toDev(body.to, { t: 'signal', conv: c.id, from: me, env: envelope(body.env, key, 256 * 1024) });
        return json(res, 200, { ok: true });
      }
      // PUT { meta?, stickers?, hideOld?, quiet?, ttl?, perms?, admins?, add?: [{ dev, wraps }], remove? } : nome, gente e
      // stickers seguem `perms`; tirar os outros e mudar as regras é dos administradores; escolher quem administra, de quem criou
      if (is('PUT', 'convs')) {
        const boss = isBoss(c, me);
        if (c.type === 'dm') throw fail(400, 'Só dá pra mudar grupos');
        const before = [...c.members];
        const bosses = before.filter((d) => isBoss(c, d));
        const remove = list(body.remove);
        // tudo é conferido antes de mudar qualquer coisa
        if (remove.some((m) => m !== me) && !boss) throw fail(403, 'Só os administradores podem tirar pessoas');
        if (c.by !== me && remove.some((m) => m !== me && isBoss(c, m))) throw fail(403, 'Só quem criou o grupo tira um administrador');
        if (body.perms !== undefined && !boss) throw fail(403, 'Só os administradores mudam as permissões');
        if (body.admins !== undefined && c.by !== me) throw fail(403, 'Só quem criou o grupo escolhe os administradores');
        if (body.meta) need(c, me, 'edit', 'mudam o nome, a foto e a descrição');
        if (list(body.add).length) need(c, me, 'add', 'chamam gente pra este grupo');
        if (body.stickers) need(c, me, 'sticker', 'mexem nos stickers');
        if (body.hideOld !== undefined && !!body.hideOld !== !!c.hideOld) {
          if (!boss) throw fail(403, 'Só os administradores decidem se quem entra vê as mensagens antigas');
          c.hideOld = !!body.hideOld;
        }
        if (body.quiet !== undefined || body.ttl !== undefined) {
          if (!boss) throw fail(403, 'Só os administradores mudam os avisos e as mensagens temporárias do grupo');
          if (body.ttl !== undefined) {
            if (!Number.isInteger(body.ttl) || body.ttl < 0 || body.ttl > MAX_TTL) throw fail(400, 'Prazo inválido');
            c.ttl = body.ttl;
          }
          if (body.quiet !== undefined) c.quiet = !!body.quiet;
        }
        if (body.meta) c.meta = envelope(body.meta, key, META_MAX);
        if (body.stickers) setStickers(c, me, key, body.stickers);
        if (body.perms) c.perms = Object.fromEntries(PERMS.filter((p) => ({ ...c.perms, ...body.perms })[p] === 'admin').map((p) => [p, 'admin']));
        if (body.admins) c.admins = [...new Set(list(body.admins))].filter((d) => d !== c.by && isMember(c, d));
        for (const { dev, wraps } of list(body.add)) {
          if (!user(dev) || isMember(c, dev) || !own(st.ids, dev) || !mayWrite(me, dev)) continue;
          c.members.push(dev);
          joined(c, dev);
          giveWraps(c, dev, wraps, me);
        }
        c.members = c.members.filter((m) => !remove.includes(m));
        for (const m of remove) leaveCall(c.id, m);
        handOver(c);
        saveState();
        emit(c, { t: 'conv' }, before);
        const left = before.filter((d) => !isMember(c, d));
        note(c, me, 'in', c.members.filter((d) => !before.includes(d)));
        note(c, me, 'out', left.filter((d) => d === me));
        note(c, me, 'kick', left.filter((d) => d !== me));
        note(c, me, 'boss', c.members.filter((d) => isBoss(c, d) && !bosses.includes(d))); // vale também pra quem herdou o grupo
        note(c, me, 'unboss', bosses.filter((d) => isMember(c, d) && !isBoss(c, d)));
        return json(res, 200, { ok: true });
      }
    }

    // PUT /sched/:id { env?, when? } muda   |   POST /sched/:id/now envia já   |   DELETE cancela
    if (what === 'sched' && id) {
      const s = own(st.sched, id);
      if (!s || s.from !== me) throw fail(404, 'Essa mensagem já foi enviada ou cancelada');
      if (is('PUT', 'sched')) {
        const when = body.when ? whenOf(body.when) : s.when;
        if (body.env) {
          const env = envelope(body.env, key);
          if (env.e !== convFor(s.conv, me).keys.length) throw fail(409, 'A chave da conversa acabou de mudar', 'key');
          s.env = env;
        }
        s.when = when;
      } else if (is('POST', 'sched', 'now')) dispatch(s);
      else if (is('DELETE', 'sched')) unschedule(s);
      else throw fail(404, 'Rota não encontrada');
      schedChanged(me);
      return json(res, 200, { ok: true });
    }

    if (what === 'messages' && id) {
      const m = byId.get(Number(id));
      if (!m) throw fail(404, 'Mensagem não encontrada');
      const c = convFor(m.conv, me);
      if (!sees(c, me, m.id)) throw fail(404, 'Mensagem não encontrada');
      if (m.deleted) throw fail(410, 'Esta mensagem foi apagada');
      if (m.sys) throw fail(400, 'Os avisos do grupo não mudam');
      if (req.method !== 'DELETE') open(c, me);
      // POST /messages/:id/pin { on }  : fixa no topo da conversa, pra todo mundo
      if (is('POST', 'messages', 'pin')) {
        need(c, me, 'pin', 'fixam mensagens');
        const had = dropPin(c, m.id);
        if (body.on) c.pins = [m.id, ...list(c.pins)].filter((x) => byId.has(x)).slice(0, MAX_PINS);
        saveState();
        emit(c, { t: 'conv' });
        if (body.on && !had) note(c, me, 'pin', [me]);
        return json(res, 200, { ok: true });
      }
      if (is('POST', 'messages', 'react')) {
        if (body.env) m.rx[me] = envelope(body.env, key, 2000);
        else delete m.rx[me];
        return json(res, 200, touch(c, m, me));
      }
      if (m.from !== me) throw fail(403, 'Só dá pra mudar as suas mensagens');
      if (is('PUT', 'messages')) {
        if (body.ver !== m.ver + 1) throw fail(409, 'Esta mensagem já mudou, tente de novo');
        Object.assign(m, { env: envelope(body.env, key), ver: body.ver, edited: new Date().toISOString() });
        return json(res, 200, touch(c, m, me));
      }
      if (is('DELETE', 'messages')) {
        for (const f of m.files) {
          files.delete(f);
          fs.rmSync(path.join(filesDir, f), { force: true });
        }
        Object.assign(m, { env: null, files: [], rx: {}, reply: null, deleted: true });
        const out = touch(c, m, me);
        if (dropPin(c, m.id)) { saveState(); emit(c, { t: 'conv' }); }
        compact(); // tira o conteúdo antigo do arquivo também
        return json(res, 200, out);
      }
    }
    throw fail(404, 'Rota não encontrada');
  }

  async function handle(req, res, url, parts, me) {
    try {
      await route(req, res, url, parts, me);
    } catch (e) {
      if (!res.headersSent) json(res, e.status || 500, { error: e.message, code: e.code, grant: e.grant, vault: e.vault });
      if (!e.status) console.error('[chat]', req.method, url.pathname, e.message);
    }
  }

  /** Alguém mudou de status, nome ou foto: quem tem a pessoa por perto fica sabendo na hora. */
  function peopleChanged(id) {
    const near = new Set([id, ...circle(id), ...Object.values(st.convs).filter((c) => isMember(c, id)).flatMap((c) => c.members)]);
    for (const [conn, c] of clients) if (near.has(c.dev)) conn.send({ t: 'people', people: people(c.dev, [id]), ids: own(st.ids, id) ? { [id]: st.ids[id] } : {} });
  }

  runDue();
  expire();

  return {
    handle,
    peopleChanged,
    /** Liga os eventos nesta conexão. O pedido vem assinado, como os outros. */
    attach(conn, me, m) {
      const [key, time, nonce, sid] = [m.key, m.time, m.nonce, m.sid].map(String);
      if (!isId(sid) || own(st.ids, me)?.sign !== key) throw fail(403, 'Entre nas conversas de novo', 'hello');
      if (!/^\d+$/.test(time) || Math.abs(Date.now() - Number(time)) > SKEW_MS) throw fail(401, 'Relógio diferente do servidor', 'clock');
      prove(key, C.requestText('WS', '/ws', time, nonce, sid), nonce, String(m.sig));
      clients.set(conn, { dev: me, sid });
    },
    detach(conn) {
      const c = clients.get(conn);
      if (!c || !clients.delete(conn)) return;
      // caiu e não voltou: sai da chamada. A voz vai direto entre os aparelhos e continua sem o servidor, então dá tempo de religar
      setTimeout(() => {
        if ([...clients.values()].some((x) => x.dev === c.dev && x.sid === c.sid)) return;
        for (const conv of [...calls.keys()]) leaveCall(conv, c.dev, c.sid);
      }, CALL_GRACE_MS).unref();
    },
    /** Bloqueou: a chamada direta entre as duas pessoas cai e as telas delas se atualizam. */
    blockChanged(me, other) {
      for (const c of Object.values(st.convs)) if (c.type === 'dm' && c.members.includes(me) && c.members.includes(other) && (blocked(me, other) || blocked(other, me))) for (const d of c.members) leaveCall(c.id, d);
      toDev(me, { t: 'conv' }); // só quem bloqueou fica sabendo
    },
    /** A conta foi apagada: some das conversas, com o que ela mandou. */
    forget(id) {
      for (const s of mySched(id)) unschedule(s);
      for (const c of Object.values(st.convs)) {
        if (!isMember(c, id)) continue;
        leaveCall(c.id, id);
        const before = [...c.members];
        const gone = c.type === 'dm' ? listOf(c.id) : listOf(c.id).filter((m) => m.from === id || m.sys?.who.includes(id));
        for (const m of gone) {
          byId.delete(m.id);
          for (const f of m.files) { files.delete(f); fs.rmSync(path.join(filesDir, f), { force: true }); }
        }
        c.members = c.type === 'dm' ? [] : c.members.filter((d) => d !== id);
        handOver(c);
        byConv.set(c.id, listOf(c.id).filter((m) => byId.has(m.id)));
        if (!c.members.length) {
          for (const f of c.stickers?.files || []) dropFile(f.id);
          for (const o of [st.convs, st.reads, st.got]) delete o[c.id];
        }
        for (const d of before) if (d !== id) toDev(d, { t: 'conv' });
      }
      delete st.ids[id];
      delete st.vaults[id];
      delete st.vouch[id];
      pending.delete(id);
      st.seq = seq;
      compact();
      saveState();
    },
    get calling() { return calls.size > 0; },
    close() {
      clearTimeout(dueTimer);
      clearTimeout(expTimer);
      for (const w of alone.values()) clearTimeout(w.t);
      if (timer || writing) saveState();
    },
  };
}

module.exports = { createChat };
