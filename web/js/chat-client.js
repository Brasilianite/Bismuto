/*
 * Conversas, lado do navegador: guarda as chaves, assina os pedidos, cifra o que sai e abre o que chega.
 * A tela (chat.js) só recebe conteúdo já aberto e nunca vê chave nenhuma.
 *
 *   identidade   uma por pessoa, igual em todos os aparelhos dela
 *   ring         chaves de conversa já abertas ("conversa:época" -> chave)
 *   pins         chave pública que este aparelho já viu pra cada pessoa. Se mudar, avisa em vez de aceitar
 *   vault        { key, salt, iter }: o que fecha o cofre no servidor. Vem da senha das conversas, que não é guardada
 */
const BzChatClient = (() => {
const C = BzCrypto;
const hex = C.hex;
/** GIF que veio numa mensagem. Só do KLIPY: outro endereço poderia servir pra vigiar quem abre a conversa. */
function cleanGif(g) {
  const size = (n) => Math.min(4096, Math.max(1, Math.round(Number(n)) || 0));
  if (!g || !/^https:\/\/static\d*\.klipy\.com\/[^\s<>"]+$/.test(g.url) || g.url.length > 1000 || !(g.w > 0) || !(g.h > 0)) return null;
  return { url: g.url, w: size(g.w), h: size(g.h), title: String(g.title || '').slice(0, 200) };
}
const fold = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// foto de grupo vem de outra pessoa e vai direto pra tela: só imagem pequena passa
const isPhoto = (p) => typeof p === 'string' && p.length <= 60000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p);
/** Abrir uma mensagem custa uns milésimos no computador e bem mais num celular: em fila, a tela travava. Isto devolve a vez pra ela de tempos em tempos. */
function breather(ms = 10) {
  let at = Date.now();
  return async () => {
    if (Date.now() - at < ms) return;
    await new Promise((r) => setTimeout(r));
    at = Date.now();
  };
}
const err = (msg, code) => Object.assign(new Error(msg), { code });
/** Nome, foto, descrição e links do grupo. Vem de outra pessoa: só passa o que a tela sabe mostrar. */
function cleanMeta(d) {
  const s = (v, n) => String(v ?? '').trim().slice(0, n);
  const links = (Array.isArray(d.links) ? d.links : []).slice(0, 10).map((l) => ({ label: s(l && l.label, 60), url: s(l && l.url, 500) })).filter((l) => /^https?:\/\/[^\s<>"]+$/i.test(l.url));
  return { name: s(d.name, 60), photo: isPhoto(d.photo) ? d.photo : '', desc: s(d.desc, 500), links };
}
/** Stickers do grupo, na ordem. Também vêm de outra pessoa. */
function cleanStickers(d) {
  const size = (n) => Math.min(4096, Math.max(1, Math.round(Number(n)) || 1));
  return (Array.isArray(d && d.list) ? d.list : []).filter((x) => x && /^[0-9a-f]{32}$/.test(x.id) && /^[A-Za-z0-9_-]{43}$/.test(x.key) && /^image\/(png|webp|gif)$/.test(x.type) && x.size > 0)
    .slice(0, 60).map((x) => ({ id: x.id, key: x.key, name: String(x.name || '').trim().slice(0, 40), type: x.type, size: Number(x.size), w: size(x.w), h: size(x.h) }));
}

class ChatClient {
  /** store: { load() -> objeto|null, save(objeto) }, assíncronos; socket: BzLive; emit(evento) */
  static async open({ store, me, socket, emit }) {
    const keys = await store.load();
    return new ChatClient({ store, me, socket, emit, keys });
  }
  constructor({ store, me, socket, emit, keys }) {
    Object.assign(this, { store, me, socket, emit: emit || (() => {}) });
    this.keys = keys && keys.identity ? keys : { identity: C.newIdentity(), ring: {}, pins: {} };
    if (!keys || !keys.identity) store.save(this.keys);
    this.lent = new Set(); // conversa|chave de quem eu já liberei a pedido de quem administra
    this.extra = new Set(); // gente com quem a tela quer começar a conversar e que ainda não veio na lista
    this.sid = hex(16); // esta aba, pra chamada saber com qual aparelho falar
    this.offset = 0; // relógio do servidor - o meu
    this.over = null;
    this.files = new Map(); // id -> { key, size, type, name }
    this.cache = new Map(); // mensagem aberta, por id:versão
    this.opened = new Map(); // nome do grupo, stickers e reações já abertos: o mesmo envelope não é aberto de novo a cada atualização
    this.index = new Map(); // busca: conversa -> { msgs: id -> { hay, d } | null (apagada), before, full }
    this.mentions = new Map(); // conversa -> { slot, n }: menções não lidas já contadas
    this.live = false; // tempo real ligado: só assim o que está guardado aqui acompanha o servidor
    this.signals = new Set();
    this.due = new Map(); // conversa -> última mensagem que chegou aqui
    this.acked = new Map(); // conversa -> até onde o servidor já sabe que chegou
  }
  save() {
    this.store.save(this.keys);
    if (!this.keys.vault || this.stopped) return;
    clearTimeout(this.vaultTimer);
    this.vaultTimer = setTimeout(() => this.putVault().catch(() => {}), 3000);
  }

  // ---------- cofre ----------
  putVault() {
    const { vault, ...keys } = this.keys;
    return this.api('POST', 'vault', { vault: C.closeVault(C.raw(vault.key), C.raw(vault.salt), vault.iter, keys) });
  }
  /** Liga ou troca a senha das conversas. */
  async setPassword(password) {
    const salt = C.random(16);
    this.keys.vault = { key: C.b64(await C.vaultKey(password, salt)), salt: C.b64(salt), iter: C.ITER };
    this.store.save(this.keys);
    await this.putVault();
    if (this.over) this.over.vault = true;
  }
  /** Aparelho novo: abre o cofre que veio do servidor com a senha das conversas. */
  async unlock(password) {
    const v = this.sealed;
    if (!v) throw err('Não tem senha das conversas salva');
    const key = await C.vaultKey(password, C.raw(v.salt), v.iter);
    let got;
    try { got = C.openVault(key, v); } catch { throw err('A senha das conversas está errada', 'password'); }
    if (!got.identity || !C.validCard(C.card(got.identity))) throw err('O cofre veio inválido');
    this.keys = { ...got, vault: { key: C.b64(key), salt: v.salt, iter: v.iter } };
    this.store.save(this.keys);
    return this.start();
  }
  /** Perdeu os outros aparelhos e a senha: começa do zero. As mensagens antigas só voltam se alguém de cada conversa liberar. */
  async startOver() {
    this.keys = { identity: C.newIdentity(), ring: {}, pins: this.keys.pins || {} };
    this.store.save(this.keys);
    await this.api('POST', 'reset', { card: C.card(this.id) });
    return this.start();
  }
  get id() { return this.keys.identity; }
  code() { return C.fingerprint(C.card(this.id)); }

  // ---------- pedidos assinados ----------
  sign(method, url, bodyHash) {
    const time = String(Date.now() + this.offset);
    const nonce = C.b64(C.random(16));
    return { key: this.id.sign.x, time, nonce, sig: C.sign(this.id, C.requestText(method, url, time, nonce, bodyHash)) };
  }
  headers(method, url, bodyHash) {
    const s = this.sign(method, url, bodyHash);
    return { 'X-BZ-Key': s.key, 'X-BZ-Time': s.time, 'X-BZ-Nonce': s.nonce, 'X-BZ-Sig': s.sig };
  }
  async api(method, p, body, { retry = true, timeout = 20000 } = {}) {
    const url = '/api/chat/' + p;
    const data = body === undefined ? '' : JSON.stringify(body);
    let r;
    try {
      r = await fetch(url, { method, headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...this.headers(method, url, C.hash(data)) }, body: data || undefined, signal: AbortSignal.timeout(timeout) });
    } catch {
      throw err('Sem conexão com o Bismuto', 'offline');
    }
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    if (j.code === 'clock' && retry) {
      await this.syncClock();
      return this.api(method, p, body, { retry: false, timeout });
    }
    throw Object.assign(err(j.error || 'O servidor não respondeu direito. Tente de novo', j.code || ''), { grant: j.grant, vault: j.vault, status: r.status });
  }
  async syncClock() {
    const r = await fetch('/api/chat/time', { signal: AbortSignal.timeout(10000) });
    this.offset = (await r.json()).now - Date.now();
  }

  // ---------- entrada ----------
  async start() {
    const body = { card: C.card(this.id), with: [...this.extra] };
    let over;
    try {
      over = await this.api('POST', 'hello', body);
    } catch (e) {
      if (e.code === 'pending') this.sealed = e.vault;
      if (e.code !== 'granted') throw e;
      this.acceptGrant(e.grant);
      return this.start();
    }
    const out = await this.take(over);
    this.listen();
    return out;
  }
  /** Outro aparelho meu liberou este: recebe a identidade e as chaves que ele tem. */
  acceptGrant(grant) {
    const g = JSON.parse(grant);
    const secret = C.unwrap(this.id, 'link', g.wrap);
    const got = C.open(secret, 'link', g.env);
    if (!C.validCard(C.card(got.identity)) || got.identity.sign.x !== g.env.spk) throw err('A liberação veio inválida');
    this.keys = got;
    this.save();
  }
  /** Libera meu outro aparelho, que mostrou `sign`. */
  async linkGrant(sign, yes) {
    const card = this.over && this.over.link;
    if (!card || card.sign !== sign || !C.validCard(card)) throw err('Esse aparelho não está mais esperando');
    if (!yes) return this.api('POST', 'link', { sign });
    const secret = C.random(32);
    const grant = JSON.stringify({ wrap: C.wrap(this.id, card.box, 'link', secret), env: C.seal(this.id, secret, 'link', this.keys) });
    return this.api('POST', 'link', { sign, grant });
  }

  // ---------- pessoas e chaves ----------
  /** Situação da chave de alguém: 'ok' | 'changed' (mudou desde a última vez) | 'none' (nunca abriu as conversas). */
  trust(dev) {
    const card = this.over.ids[dev];
    if (!card || !C.validCard(card)) return 'none';
    const pin = this.keys.pins[dev];
    if (!pin) {
      this.keys.pins[dev] = { sign: card.sign, box: card.box, old: [] };
      this.dirty = true;
      return 'ok';
    }
    return pin.sign === card.sign && pin.box === card.box ? 'ok' : 'changed';
  }
  isFrom(dev, spk) {
    if (dev === this.over.me && spk === this.id.sign.x) return true;
    const pin = this.keys.pins[dev];
    return !!pin && (pin.sign === spk || pin.old.includes(spk));
  }
  acceptKey(dev, via = '') {
    const card = this.over.ids[dev];
    const pin = this.keys.pins[dev];
    if (!card || !C.validCard(card)) throw err('Essa pessoa ainda não abriu as conversas');
    if (pin && pin.sign === card.sign && pin.box === card.box) return;
    this.keys.pins[dev] = { sign: card.sign, box: card.box, old: pin ? [...pin.old, pin.sign] : [], ...(via ? { via } : {}) };
    this.save();
    this.cache.clear();
  }
  /** Quem administra confirmou a chave atual desta pessoa? Devolve quem foi. O servidor só repassa: a assinatura tem que ser da chave que este aparelho já conhece de quem administra. */
  vouchedBy(dev) {
    const v = (this.over.vouch || {})[dev];
    const card = this.over.ids[dev];
    if (!v || !card || v.by === dev || v.sign !== card.sign || v.box !== card.box) return '';
    const known = v.by === this.over.me ? this.id.sign.x : this.trust(v.by) === 'ok' && this.keys.pins[v.by].sign;
    return known && known === v.spk && C.verify(known, C.vouchText(dev, card), v.sig) ? v.by : '';
  }
  /** Libera sozinho quem trocou de chave e foi confirmado por quem administra. Chave que já tinha sido trocada não volta. */
  takeVouches() {
    for (const dev of Object.keys(this.over.vouch || {})) {
      if (dev === this.over.me || this.trust(dev) !== 'changed' || this.keys.pins[dev].old.includes(this.over.ids[dev].sign)) continue;
      const by = this.vouchedBy(dev);
      if (!by) continue;
      this.acceptKey(dev, by);
      this.emit({ t: 'vouched', dev, by });
    }
  }
  /** Dá pra quem foi confirmado as chaves das conversas em que ele já estava e que este aparelho consegue abrir. */
  async letIn() {
    for (const { id } of this.over.convs) {
      const c = this.over.convs.find((x) => x.id === id); // pode ter mudado enquanto eu liberava a anterior
      const last = c && c.keys.at(-1);
      if (!last || !this.keyOf(id, last.e)) continue;
      for (const dev of c.members) {
        if (dev === this.over.me || last.holders.includes(dev) || (c.fresh || []).includes(dev) || !this.over.ids[dev] || this.trust(dev) !== 'ok') continue;
        const slot = id + '|' + this.over.ids[dev].box;
        if (this.lent.has(slot) || !this.vouchedBy(dev)) continue;
        this.lent.add(slot);
        await this.api('POST', `convs/${id}/wraps`, { dev, wraps: this.wrapsFor(c, dev) }).catch(() => this.lent.delete(slot));
      }
    }
  }
  /** Quem administra confirma a chave nova de alguém: vale pra todo mundo, em todas as conversas. `code` é o que ele conferiu com a pessoa. */
  async vouch(dev, code) {
    if ((await this.codeOf(dev)) !== code) throw err('A chave dessa pessoa acabou de mudar de novo. Confira o código outra vez');
    const card = this.over.ids[dev];
    this.acceptKey(dev);
    await this.api('POST', 'vouch', { dev, sign: card.sign, box: card.box, sig: C.sign(this.id, C.vouchText(dev, card)) });
    await this.overview();
    await this.letIn();
    return this.overview();
  }
  /** Código de segurança da chave que a pessoa usa agora. */
  async codeOf(dev) {
    if (!this.over) throw err('Abra as suas conversas primeiro, e tente de novo');
    await this.know(dev);
    await this.overview();
    const card = this.over.ids[dev];
    if (!card || !C.validCard(card)) throw err('Essa pessoa ainda não abriu as conversas');
    return C.fingerprint(card);
  }
  keyOf(conv, e) {
    const k = this.keys.ring[`${conv}:${e}`];
    return k ? C.raw(k) : null;
  }
  wrapFor(conv, e, dev, key) { return C.wrap(this.id, this.over.ids[dev].box, `key|${conv}|${e}`, key); }
  /** Abre as chaves que me deram nesta conversa. */
  learn(c) {
    for (const k of c.keys) {
      const slot = `${c.id}:${k.e}`;
      if (this.keys.ring[slot] || !k.mine) continue;
      const giver = Object.keys(this.over.ids).find((d) => this.isFrom(d, k.mine.spk));
      if (!giver) continue; // embrulhada por quem eu não reconheço
      try {
        const key = C.unwrap(this.id, `key|${c.id}|${k.e}`, k.mine);
        // chave trocada: só vale se quem trocou provar que tinha a anterior
        const before = this.keyOf(c.id, k.e - 1);
        if (before && k.proof !== C.proof(before, c.id, k.e, key)) continue;
        this.keys.ring[slot] = C.b64(key);
        this.index.delete(c.id); // o que estava trancado agora abre
        this.dirty = true;
      } catch {}
    }
  }
  /** Chave pra cifrar agora: { e, key }. Cria a primeira da conversa e troca quando alguém saiu. */
  async sendKey(conv, tries = 2) {
    let c = this.conv(conv);
    try {
      const last = c.keys.at(-1);
      const members = c.members.filter((d) => this.over.ids[d]);
      if (last) {
        const key = this.keyOf(conv, last.e);
        if (key && last.holders.every((d) => c.members.includes(d))) return { e: last.e, key };
        const orphan = !last.holders.some((d) => members.includes(d));
        if (!key && !orphan && members.some((d) => d !== this.over.me && this.trust(d) === 'changed')) throw err('A chave de segurança de alguém daqui mudou. Confirme no aviso em cima da conversa', 'no-conv-key');
        if (!key && !orphan) throw err('Você ainda não tem a chave desta conversa. Peça pra alguém dela te liberar', 'no-conv-key');
        // quem já tinha acesso e continua na conversa; ninguém entra aqui sem ter sido liberado
        const keep = key ? members.filter((d) => last.holders.includes(d) && this.trust(d) === 'ok') : [];
        c = await this.newKey(c, last.e + 1, keep, key);
      } else c = await this.newKey(c, 1, [], null);
    } catch (e) {
      if (e.code !== 'key' || !tries) throw e;
      await this.overview();
      return this.sendKey(conv, tries - 1);
    }
    const e = c.keys.at(-1).e;
    return { e, key: this.keyOf(conv, e) };
  }
  async newKey(c, e, others, before) {
    const { body, slot, value } = this.makeKey(c.id, e, others, before);
    const v = await this.api('POST', `convs/${c.id}/keys`, { key: body });
    this.keys.ring[slot] = value;
    this.save();
    this.over.convs = this.over.convs.map((x) => (x.id === c.id ? v : x));
    return v;
  }
  /** Chave nova pra quem já está na conversa: quem entrar com ela não abre o que veio antes. */
  async rotate(conv, tries = 2) {
    const c = this.conv(conv);
    const last = c.keys.at(-1);
    const key = last && this.keyOf(conv, last.e);
    if (!key) throw err('Você ainda não tem a chave desta conversa. Peça pra alguém dela te liberar', 'no-conv-key');
    try {
      return await this.newKey(c, last.e + 1, c.members.filter((d) => this.over.ids[d] && last.holders.includes(d) && this.trust(d) === 'ok'), key);
    } catch (e) {
      if (e.code !== 'key' || !tries) throw e;
      await this.overview();
      return this.rotate(conv, tries - 1);
    }
  }
  makeKey(conv, e, others, before) {
    const key = C.random(32);
    const wraps = {};
    for (const d of new Set([this.over.me, ...others])) wraps[d] = this.wrapFor(conv, e, d, key);
    return { body: { e, proof: before ? C.proof(before, conv, e, key) : null, wraps }, slot: `${conv}:${e}`, value: C.b64(key), key };
  }
  /** Embrulha pra alguém as chaves que eu tenho da conversa: todas ou, com `only`, só a atual. */
  wrapsFor(c, dev, only) {
    const out = {};
    for (const k of only ? c.keys.slice(-1) : c.keys) {
      const key = this.keyOf(c.id, k.e);
      if (key) out[k.e] = this.wrapFor(c.id, k.e, dev, key);
    }
    return out;
  }
  /** A pessoa confirmou a chave nova de alguém. O que veio embrulhado com ela agora abre. */
  async accept(dev) {
    await this.overview();
    this.acceptKey(dev);
    return this.overview();
  }
  /** "Deixar entrar": aceita a chave atual da pessoa e dá acesso à conversa. */
  async admit(conv, dev) {
    const out = await this.accept(dev);
    const last = this.conv(conv).keys.at(-1);
    if (!last || !this.keyOf(conv, last.e) || last.holders.includes(dev)) return out; // só faltava aceitar
    const only = (this.conv(conv).fresh || []).includes(dev); // gente nova onde as antigas ficam escondidas
    if (only) await this.rotate(conv);
    await this.api('POST', `convs/${conv}/wraps`, { dev, wraps: this.wrapsFor(this.conv(conv), dev, only) });
    return this.overview();
  }

  // ---------- abrir o que vem do servidor ----------
  conv(id) {
    const c = this.over && this.over.convs.find((x) => x.id === id);
    if (!c) throw err('Conversa não encontrada');
    return c;
  }
  openEnv(conv, ctx, env, from) {
    const key = this.keyOf(conv, env.e);
    if (!key) return { locked: true };
    const once = /^(meta|stk|rx)\|/.test(ctx) && [ctx, env.e, env.spk, env.iv, env.sig, env.ct.length].join('|');
    try {
      let data = once ? this.opened.get(once) : undefined;
      if (data === undefined) {
        data = C.open(key, `${ctx}|${env.e}`, env);
        if (once) {
          this.opened.set(once, data);
          if (this.opened.size > 3000) this.opened.delete(this.opened.keys().next().value);
        }
      }
      return { data, warn: !this.isFrom(from, env.spk) };
    } catch {
      return { broken: true };
    }
  }
  /** Abre uma lista de mensagens sem segurar a tela. */
  async messages(list) {
    const rest = breather();
    const out = [];
    for (const m of list) { out.push(this.message(m)); await rest(); }
    return out;
  }
  message(m, quote = true) {
    const out = { sched: !!m.sched, id: m.id, conv: m.conv, from: m.from, at: m.at, edited: m.edited, deleted: m.deleted, cid: m.cid, ver: m.ver, text: '', files: [], mentions: [], reply: null, reactions: {}, locked: false, warn: false };
    if (m.deleted) return out;
    if (m.sys) { out.sys = m.sys; return out; } // aviso do grupo: quem escreve é o servidor
    const slot = `${m.id}:${m.ver}`;
    let r = this.cache.get(slot);
    if (!r) {
      r = this.openEnv(m.conv, `msg|${m.conv}|${m.cid}|${m.ver}`, m.env, m.from);
      if (r.data) this.cache.set(slot, r);
    }
    out.locked = !!r.locked;
    out.warn = !!(r.warn || r.broken);
    if (r.data) {
      const d = r.data;
      out.text = String(d.text || '');
      out.call = !!d.call;
      out.fwd = !!d.fwd;
      const s = d.story;
      if (s && Number.isSafeInteger(s.id) && typeof s.by === 'string' && Number.isFinite(s.at)) out.story = { id: s.id, by: s.by, at: s.at };
      const gif = cleanGif(d.gif);
      if (gif && gif.url === out.text) out.gif = gif;
      out.mentions = d.mentions || [];
      out.reply = d.reply || null;
      out.files = (d.files || []).map(({ key, ...f }) => {
        this.files.set(f.id, { key, size: f.size, type: f.type, name: f.name });
        return f;
      });
    }
    for (const [dev, env] of Object.entries(m.rx || {})) {
      const x = this.openEnv(m.conv, `rx|${m.conv}|${m.cid}`, env, dev);
      if (x.data && !x.warn) for (const e of x.data) (out.reactions[e] ||= []).push(dev);
    }
    // só mostra a citada que a própria pessoa citou (o servidor não consegue trocar)
    if (quote && m.quote && out.reply === m.quote.id) {
      const q = this.message(m.quote, false);
      out.quote = { id: q.id, from: q.from, text: q.text.slice(0, 200), deleted: q.deleted, locked: q.locked, file: q.files[0] || null, gif: q.gif || null };
    }
    return out;
  }
  async take(over) {
    this.over = over;
    for (const d of Object.keys(over.ids)) if (d !== over.me) this.trust(d);
    this.takeVouches();
    for (const c of over.convs) this.learn(c);
    if (this.dirty) { this.dirty = false; this.save(); }
    this.reseal();
    for (const c of over.convs) {
      this.acked.set(c.id, Math.max(c.got[over.me] || 0, c.reads[over.me] || 0));
      if (c.last) this.arrived(c.last);
    }
    this.ack();
    // cada aparelho espera um tempo diferente: o primeiro libera, e os outros já encontram feito
    if (Object.keys(over.vouch || {}).length) { clearTimeout(this.lending); this.lending = setTimeout(() => { if (!this.stopped) this.letIn().catch(() => {}); }, 300 + Math.random() * 2500); }
    return this.view();
  }
  /** A chave mudou: o administrador cifra o nome e a descrição de novo, senão quem entrou depois não abre. */
  reseal() {
    for (const c of this.over.convs) {
      const last = c.keys.at(-1);
      if (c.by !== this.over.me || !c.meta || c.meta.e >= last.e || this.resealed?.[c.id] === last.e) continue;
      const meta = this.metaOf(c);
      const key = this.keyOf(c.id, last.e);
      if (!meta || !key) continue;
      (this.resealed ||= {})[c.id] = last.e;
      this.api('PUT', 'convs/' + c.id, { meta: this.sealMeta(c.id, last.e, key, meta) }).catch(() => {});
      const own = c.stickers && this.stickersOf(c);
      if (own) this.api('PUT', 'convs/' + c.id, { stickers: this.sealStickers(c, last.e, key, own) }).catch(() => {});
    }
  }
  /** null: não consegui abrir. */
  stickersOf(c) {
    if (!c.stickers) return [];
    const r = this.openEnv(c.id, `stk|${c.id}`, c.stickers.env, c.by);
    if (!r.data) return null;
    const there = new Set(c.stickers.files.map((f) => f.id));
    return cleanStickers(r.data).filter((x) => there.has(x.id));
  }
  sealStickers(c, e, key, list) {
    return { ver: (c.stickers ? c.stickers.ver : 0) + 1, files: list.map((x) => x.id), env: { e, ...C.seal(this.id, key, `stk|${c.id}|${e}`, { list }) } };
  }
  /** Muda os stickers do grupo: add [{ blob, name, type, size, w, h }], remove [ids], names { id: nome }. */
  async stickers(conv, { add = [], remove = [], names = {} }) {
    const fresh = [];
    for (const f of add) {
      const up = await this.upload(f);
      fresh.push({ ...up, name: f.name, type: f.type, size: f.size, w: f.w, h: f.h });
    }
    for (let i = 0; ; i++) {
      await this.overview();
      const { e, key } = await this.sendKey(conv);
      const c = this.conv(conv);
      const now = this.stickersOf(c);
      if (!now) throw err('Você ainda não consegue abrir os stickers deste grupo');
      const list = [...now, ...fresh].filter((x) => !remove.includes(x.id)).map((x) => ({ ...x, name: names[x.id] ?? x.name }));
      try {
        return await this.api('PUT', 'convs/' + conv, { stickers: this.sealStickers(c, e, key, list) });
      } catch (x) {
        if (x.code !== 'stickers' || i > 2) throw x; // outra pessoa mexeu junto: refaz em cima da lista nova
      }
    }
  }
  sealMeta(conv, e, key, meta) { return { e, ...C.seal(this.id, key, `meta|${conv}|${e}`, cleanMeta(meta)) }; }
  metaOf(c) {
    const r = c.meta && this.openEnv(c.id, `meta|${c.id}`, c.meta, c.by);
    return r && r.data ? cleanMeta(r.data) : null;
  }
  /** Só conta como recebida a mensagem que este aparelho consegue abrir. */
  arrived(m) {
    const e = m.sys ? this.over.convs.find((c) => c.id === m.conv)?.keys.length : m.env?.e; // o aviso não tem chave: vale a atual, por causa das mensagens antes dele
    if (m.id > (this.due.get(m.conv) || 0) && (m.deleted || (e && this.keyOf(m.conv, e)))) this.due.set(m.conv, m.id);
  }
  /** Conta pro servidor o que chegou. Se não der agora, vai junto na próxima. */
  async ack() {
    const news = [...this.due].filter(([conv, id]) => id > (this.acked.get(conv) || 0));
    if (!news.length) return;
    const r = await this.api('POST', 'got', { convs: Object.fromEntries(news) }).catch(() => null);
    if (r && !r.hidden) for (const [conv, id] of news) this.acked.set(conv, Math.max(id, this.acked.get(conv) || 0));
  }
  /** O que a tela precisa, sem chaves. */
  async view() {
    const o = this.over;
    const rest = breather();
    for (const c of o.convs) { // abre antes, aos poucos: a lista abaixo já encontra pronto
      this.metaOf(c);
      this.stickersOf(c);
      if (c.last) this.message(c.last, false);
      await rest();
    }
    const convs = await Promise.all(o.convs.map(async (c) => {
      const last = c.keys.at(-1);
      const mine = !!last && !!this.keyOf(c.id, last.e);
      const meta = this.metaOf(c) || { name: '', photo: '', desc: '', links: [] };
      const name = c.type === 'dm' ? '' : meta.name || 'Grupo';
      const stickers = (this.stickersOf(c) || []).map(({ key, ...x }) => {
        this.files.set(x.id, { key, size: x.size, type: x.type, name: x.name });
        return { ...x, by: c.stickers.files.find((f) => f.id === x.id).by };
      });
      let mentions = 0;
      if (c.unread && c.type !== 'dm' && mine) {
        const slot = [c.reads[o.me] || 0, c.last && c.last.id, c.unread, last.e].join('|');
        const had = this.mentions.get(c.id);
        if (had && had.slot === slot) mentions = had.n;
        else {
          const p = await this.api('GET', `convs/${c.id}/messages?after=${c.reads[o.me] || 0}&limit=200`).catch(() => null);
          mentions = p ? p.items.filter((m) => m.from !== o.me && this.message(m, false).mentions.includes(o.me)).length : had ? had.n : 0;
          if (p && this.live) this.mentions.set(c.id, { slot, n: mentions });
        }
      }
      return {
        id: c.id, type: c.type, ...meta, name, stickers, by: c.by, admins: c.admins || [], perms: c.perms || {}, hideOld: c.hideOld, quiet: c.quiet, bell: c.bell, top: c.top || 0, shelf: !!c.shelf, ttl: c.ttl, at: c.at, members: c.members, reads: c.reads, got: c.got || {}, unread: c.unread, mentions, call: c.call,
        last: c.last && this.message(c.last, false),
        pins: (c.pins || []).map((m) => this.message(m, false)),
        locked: !!last && !mine,
        // quem é da conversa mas ainda não consegue ler: alguém precisa deixar entrar. E quem trocou de chave, mesmo que já
        // leia: até eu confirmar, o que essa pessoa me manda (até a chave da conversa) não é aceito aqui
        waiting: c.members.filter((d) => d !== o.me && o.ids[d] && (this.trust(d) === 'changed' || (mine && !last.holders.includes(d)))).map((dev) => ({ dev, changed: this.trust(dev) === 'changed', fresh: (c.fresh || []).includes(dev) })),
      };
    }));
    return {
      me: o.me, sid: this.sid, maxFile: o.maxFile, maxCall: o.maxCall, vault: !!o.vault, convs,
      people: this.peopleView(),
      blocked: o.people.filter((p) => p.blocked).map((p) => p.id),
      sched: o.sched.map((s) => this.later(s)),
      link: o.link && C.validCard(o.link) ? { sign: o.link.sign, code: C.fingerprint(o.link) } : null,
    };
  }
  peopleView() { return this.over.people.map((p) => ({ ...p, key: p.id === this.over.me ? 'ok' : this.trust(p.id) })); }
  async overview() { return this.take(await this.api('GET', 'overview' + (this.extra.size ? '?with=' + [...this.extra].join(',') : ''))); }
  /** Vou falar com alguém que talvez ainda não esteja na lista. */
  async know(id) {
    if (this.over.people.some((p) => p.id === id)) return this.view();
    this.extra.add(id);
    return this.overview();
  }
  /** Códigos de segurança pra comparar de viva voz. */
  safety(conv) {
    const c = this.conv(conv);
    return c.members.filter((d) => this.over.ids[d]).map((dev) => ({ dev, changed: dev !== this.over.me && this.trust(dev) === 'changed', via: this.keys.pins[dev]?.via || '', code: C.fingerprint(dev === this.over.me ? C.card(this.id) : this.over.ids[dev]) }));
  }

  // ---------- mensagens ----------
  async page(conv, q = '') {
    const p = await this.api('GET', `convs/${conv}/messages${q}`);
    return { ...p, items: await this.messages(p.items) };
  }
  /** Com `when` (data ISO), fica agendada no servidor, que envia na hora marcada mesmo com este aparelho desligado. */
  async send(conv, { text, files, reply, mentions, call, gif, cid, when, fwd, story }, onProgress) {
    const parts = [];
    for (const f of files || []) {
      if (!f.up) f.up = await this.upload(f, (p) => onProgress && !f.sticker && onProgress(f.name, p));
      parts.push({ ...f.up, name: String(f.name).slice(-160), size: f.size, type: f.type, w: f.w || 0, h: f.h || 0, dur: f.dur || 0, voice: !!f.voice, ...(f.sticker ? { sticker: true } : {}) });
    }
    cid ||= hex(16);
    for (let i = 0; ; i++) {
      const { e, key } = await this.sendKey(conv);
      const env = { e, ...C.seal(this.id, key, `msg|${conv}|${cid}|1|${e}`, { text: text || '', files: parts, reply: reply || null, mentions: mentions || [], ...(call ? { call: true } : {}), ...(gif ? { gif } : {}), ...(fwd ? { fwd: true } : {}), ...(story ? { story } : {}) }) };
      try {
        const body = { cid, env, files: parts.map((f) => f.id), reply };
        if (when) return this.later(await this.api('POST', `convs/${conv}/schedule`, { ...body, when }));
        return this.message(await this.api('POST', `convs/${conv}/messages`, body));
      } catch (x) {
        if (x.code !== 'key' || i > 2) throw x;
        await this.overview();
      }
    }
  }
  /** Uma agendada, aberta pra tela. */
  later(s) {
    this.cache.delete(`${s.id}:1`); // pode ter mudado em outro aparelho meu
    const m = this.message({ ...s, ver: 1, at: s.when }, false);
    return { id: s.id, conv: s.conv, when: s.when, text: m.text, files: m.files, locked: m.locked || m.warn };
  }
  async schedEdit(id, { text, mentions, when }) {
    const s = (this.over.sched || []).find((x) => x.id === id);
    if (!s) throw err('Essa mensagem já foi enviada ou cancelada');
    const old = this.openEnv(s.conv, `msg|${s.conv}|${s.cid}|1`, s.env, this.over.me);
    if (!old.data) throw err('Não consegui abrir a mensagem original');
    const { e, key } = await this.sendKey(s.conv);
    const env = { e, ...C.seal(this.id, key, `msg|${s.conv}|${s.cid}|1|${e}`, { ...old.data, text, mentions }) };
    return this.api('PUT', 'sched/' + id, { env, when });
  }
  async raw(id, conv) {
    const p = await this.api('GET', `convs/${conv}/messages?around=${id}&limit=1`);
    const m = p.items.find((x) => x.id === id);
    if (!m) throw err('Mensagem não encontrada');
    return m;
  }
  async edit(id, conv, { text, mentions }) {
    const m = await this.raw(id, conv);
    const old = this.openEnv(conv, `msg|${conv}|${m.cid}|${m.ver}`, m.env, m.from);
    if (!old.data) throw err('Não consegui abrir a mensagem original');
    const { e, key } = await this.sendKey(conv);
    const ver = m.ver + 1;
    const env = { e, ...C.seal(this.id, key, `msg|${conv}|${m.cid}|${ver}|${e}`, { ...old.data, text, mentions }) };
    return this.message(await this.api('PUT', 'messages/' + id, { ver, env }));
  }
  async del(id) { return this.message(await this.api('DELETE', 'messages/' + id)); }
  async pin(id, on) { await this.api('POST', `messages/${id}/pin`, { on }); return this.overview(); }
  async react(id, conv, emoji) {
    const m = await this.raw(id, conv);
    const cur = m.rx[this.over.me];
    const had = (cur && this.openEnv(conv, `rx|${conv}|${m.cid}`, cur, this.over.me).data) || [];
    const next = had.includes(emoji) ? had.filter((x) => x !== emoji) : [...had, emoji].slice(-10);
    let env = null;
    if (next.length) {
      const { e, key } = await this.sendKey(conv);
      env = { e, ...C.seal(this.id, key, `rx|${conv}|${m.cid}|${e}`, next) };
    }
    return this.message(await this.api('POST', `messages/${id}/react`, { env }));
  }
  /** Guarda uma mensagem pra busca. `live`: chegou agora, então vale mais que a baixada antes. */
  remember(m, live) {
    const x = this.index.get(m.conv);
    if (!x || (!live && x.msgs.has(m.id))) return;
    const d = this.message(m, false);
    if (d.locked) return;
    x.msgs.set(m.id, d.deleted || d.sys ? null : { hay: fold([d.text, ...d.files.map((f) => f.name)].join(' ')), d });
  }
  /** Sem o tempo real não dá pra saber o que mudou: o que foi guardado deixa de valer. */
  forget(live = false) {
    this.live = live;
    this.index.clear();
    this.mentions.clear();
  }
  /** Busca neste aparelho: o servidor não consegue ler. A primeira baixa e abre as conversas, as seguintes usam o que já está aqui. */
  async search(q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    const run = (this.searching = {}); // digitou outra coisa: larga esta
    const hits = [];
    const names = Object.fromEntries(this.over.people.map((p) => [p.id, fold(p.name)]));
    for (const c of this.over.convs) {
      if (!this.live) this.index.delete(c.id);
      let x = this.index.get(c.id);
      if (!x) this.index.set(c.id, (x = { msgs: new Map(), before: '', full: false }));
      while (!x.full) {
        const p = await this.api('GET', `convs/${c.id}/messages?limit=200${x.before}`);
        if (this.searching !== run) return [];
        // a conexão caiu ou uma chave nova chegou no meio: continua num índice novo
        if (this.index.get(c.id) !== x) { this.index.set(c.id, (x = { msgs: new Map(), before: '', full: false })); continue; }
        const rest = breather();
        for (const m of p.items) { this.remember(m); await rest(); }
        if (this.searching !== run) return [];
        if (this.index.get(c.id) !== x) continue;
        if (!p.older || !p.items.length) x.full = true;
        else x.before = '&before=' + p.items[0].id;
        await new Promise((r) => setTimeout(r)); // deixa a tela respirar
      }
      for (const e of x.msgs.values()) if (e && words.every((w) => e.hay.includes(w) || (names[e.d.from] || '').includes(w))) hits.push(e.d);
    }
    return hits.sort((a, b) => b.id - a.id).slice(0, 60);
  }

  // ---------- conversas ----------
  async create({ type, members, meta, hideOld }) {
    for (const d of members) this.extra.add(d);
    await this.overview();
    const have = type === 'dm' && this.over.convs.find((c) => c.type === 'dm' && c.members.includes(members[0]));
    if (have) return have.id;
    for (const d of members) {
      const t = this.trust(d);
      if (t === 'none') throw err('Essa pessoa ainda não abriu as conversas. Assim que ela abrir, dá pra falar com ela');
      if (t === 'changed') throw err('A chave de segurança dessa pessoa mudou. Confirme com ela e aceite a chave nova antes');
    }
    const id = hex(8);
    const k = this.makeKey(id, 1, members, null);
    this.keys.ring[k.slot] = k.value;
    this.save();
    const v = await this.api('POST', 'convs', { id, type, members, key: k.body, meta: type === 'group' ? this.sealMeta(id, 1, k.key, meta) : null, hideOld });
    await this.overview();
    return v.id;
  }
  /** Muda o grupo. `meta` é { name, photo, desc, links } inteiro, ou nada pra deixar como está. */
  async group(conv, { meta, hideOld, quiet, ttl, perms, admins, add = [], remove = [] }) {
    await this.overview();
    for (const d of add) this.extra.add(d);
    for (const dev of add) {
      const t = this.trust(dev);
      if (t !== 'ok') throw err('A chave de segurança dessa pessoa mudou ou ela ainda não abriu as conversas');
    }
    const only = add.length > 0 && (hideOld ?? !!this.conv(conv).hideOld);
    if (only) {
      // quem entra só tem a chave nova, então o nome vai cifrado com ela. Se eu não posso mudar o nome, quem criou refaz (reseal)
      const g = this.conv(conv);
      const boss = g.by === this.over.me || (g.admins || []).includes(this.over.me);
      if (boss || (g.perms || {}).edit !== 'admin') meta ||= this.metaOf(g);
      await this.rotate(conv);
    }
    const body = { hideOld, quiet, ttl, perms, admins, remove, add: [] };
    if (meta) {
      const { e, key } = await this.sendKey(conv);
      body.meta = this.sealMeta(conv, e, key, meta);
    }
    const c = this.conv(conv);
    body.add = add.map((dev) => ({ dev, wraps: this.trust(dev) === 'ok' ? this.wrapsFor(c, dev, only) : {} }));
    await this.api('PUT', 'convs/' + conv, body);
  }

  // ---------- anexos ----------
  /** f: { blob, size }. Cifra e envia em pedaços; devolve { id, key } (a chave só vai dentro da mensagem cifrada). */
  async upload(f, onProgress) {
    const key = C.random(32);
    const total = C.sealedSize(f.size);
    const { id } = await this.api('POST', 'files', { size: total });
    const put = async (at, data) => {
      const url = `/api/chat/files/${id}?at=${at}`;
      for (let tries = 0; ; tries++) {
        try {
          const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', ...this.headers('PUT', url, 'stream') }, body: data, signal: AbortSignal.timeout(180000) });
          const j = await r.json().catch(() => ({}));
          if (r.ok) return j.at;
          if (r.status < 500 && r.status !== 409) throw err(j.error || 'Não consegui enviar o arquivo', 'final');
        } catch (e) { if (e.code === 'final') throw e; }
        if (tries >= 5) throw err('O envio do arquivo caiu no meio. Tente de novo');
        await new Promise((r) => setTimeout(r, 800 * 2 ** tries));
      }
    };
    for await (const { at, data } of C.sealBlob(key, f.blob)) {
      const got = await put(at, data);
      if (got !== at + data.size) throw err('O envio do arquivo se perdeu no meio. Tente de novo');
      onProgress && onProgress(Math.floor((got / total) * 100));
    }
    return { id, key: C.b64(key) };
  }

  // ---------- chamada ----------
  async callJoin(conv) {
    // sem a chave, ou sem confiar na da outra pessoa, os sinais não abrem e a chamada ficaria "conectando" pra sempre
    await this.sendKey(conv);
    const c = this.conv(conv);
    if (c.type === 'dm' && c.members.some((d) => d !== this.over.me && this.trust(d) === 'changed')) throw err('A chave de segurança dessa pessoa mudou. Confirme no aviso em cima da conversa antes de ligar');
    return this.api('POST', `convs/${conv}/call`, { sid: this.sid });
  }
  callLeave(conv) { return this.api('POST', `convs/${conv}/call`, { sid: this.sid, leave: true }); }
  /** Sinal da chamada (inclui a impressão digital do canal de voz e vídeo): cifrado e assinado, pra ninguém entrar no meio. */
  async signal(conv, to, data) {
    const { e, key } = await this.sendKey(conv);
    const n = hex(12);
    const env = { e, ...C.seal(this.id, key, `sig|${conv}|${this.over.me}|${to}|${e}`, { n, ts: Date.now() + this.offset, data }) };
    return this.api('POST', `convs/${conv}/signal`, { to, env });
  }
  openSignal(ev) {
    const r = this.openEnv(ev.conv, `sig|${ev.conv}|${ev.from}|${this.over.me}`, ev.env, ev.from);
    if (!r.data || r.warn || this.signals.has(r.data.n) || Math.abs(Date.now() + this.offset - r.data.ts) > 60000) return null;
    this.signals.add(r.data.n);
    if (this.signals.size > 5000) this.signals = new Set([...this.signals].slice(-2000));
    return r.data.data;
  }

  // ---------- tempo real ----------
  /** Para de vez (saiu da conta). */
  stop() {
    this.stopped = true;
    clearTimeout(this.vaultTimer);
    clearTimeout(this.lending);
    this.forget();
  }
  /** Liga os eventos das conversas na conexão que a página já tem. Chamar de novo a cada vez que ela volta. */
  listen() {
    if (this.stopped || !this.over) return;
    this.socket.send({ t: 'chat', sid: this.sid, ...this.sign('WS', '/ws', this.sid) });
  }
  lost() {
    this.forget();
    this.emit({ t: 'closed' });
  }
  /** Vários avisos seguidos de que algo mudou viram uma ou duas buscas, e não uma pra cada. */
  freshen() {
    this.stale = true;
    return (this.freshening ||= (async () => {
      try { while (this.stale && !this.stopped) { this.stale = false; this.emit({ t: 'over', over: await this.overview() }); } } finally { this.freshening = null; }
    })());
  }
  async onEvent(ev) {
    if (this.stopped) return;
    if (ev.t === 'on') {
      this.forget(true);
      return this.emit({ t: 'open' });
    }
    if (ev.t === 'no') {
      if (ev.code === 'clock') { await this.syncClock(); return this.listen(); }
      return this.emit({ t: 'out' });
    }
    if (ev.t === 'chat-out') return this.emit({ t: 'out' }); // começaram do zero em outro aparelho
    if (ev.t === 'conv') return this.freshen();
    if (ev.t === 'people') {
      if (!this.over) return;
      const ids = new Set(ev.people.map((p) => p.id));
      this.over.people = [...this.over.people.filter((p) => !ids.has(p.id)), ...ev.people];
      Object.assign(this.over.ids, ev.ids);
      for (const d of Object.keys(ev.ids)) if (d !== this.over.me) this.trust(d);
      if (this.dirty) { this.dirty = false; this.save(); }
      this.ack(); // posso ter deixado de ficar invisível
      return this.emit({ t: 'people', people: this.peopleView() });
    }
    if (ev.t === 'signal') {
      const data = this.openSignal(ev);
      return data && this.emit({ t: 'signal', conv: ev.conv, from: ev.from, data });
    }
    if (ev.m) {
      // chegou com uma chave que eu ainda não abri
      if (ev.m.env && !this.keyOf(ev.m.conv, ev.m.env.e)) await this.overview();
      if (ev.t === 'upd') this.mentions.delete(ev.m.conv); // a edição pode ter posto ou tirado uma menção
      this.remember(ev.m, true);
      this.arrived(ev.m);
      this.ack();
      return this.emit({ t: ev.t, m: this.message(ev.m) });
    }
    // temporárias que venceram: some também o que estava guardado aqui
    if (ev.t === 'gone') {
      const x = this.index.get(ev.conv);
      for (const id of ev.ids) {
        if (x) x.msgs.delete(id);
        for (const k of this.cache.keys()) if (k.startsWith(id + ':')) this.cache.delete(k);
      }
      this.mentions.delete(ev.conv);
    }
    if (ev.t === 'call') {
      const c = this.over && this.over.convs.find((x) => x.id === ev.conv);
      if (c) c.call = ev.call;
    }
    this.emit(ev);
  }
}

return ChatClient;
})();
