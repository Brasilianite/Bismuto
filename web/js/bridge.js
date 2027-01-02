/*
 * Liga as telas ao que fica no aparelho: ajustes, chaves das conversas (IndexedDB), sons da pessoa, avisos do sistema
 * e arquivos das conversas. No app de computador, `window.bismuto` (desktop/preload.js) completa o que falta.
 */
const bz = (() => {
  // ---------- guardado no aparelho ----------
  let db = null;
  const open = () => (db ||= new Promise((ok, no) => {
    const r = indexedDB.open('bismuto', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { db = null; no(new Error('Este navegador não deixou guardar as chaves das conversas. Saia do modo privado e tente de novo')); };
  }));
  const kv = async (mode, fn) => {
    const s = (await open()).transaction('kv', mode).objectStore('kv');
    return new Promise((ok, no) => { const r = fn(s); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  };
  const load = (k) => kv('readonly', (s) => s.get(k));
  const save = (k, v) => kv('readwrite', (s) => (v === undefined ? s.delete(k) : s.put(v, k)));

  // ---------- eventos ----------
  const on = {};
  const emit = (name, ev) => { for (const fn of on[name] || []) fn(ev); };

  // ---------- conversas ----------
  let client = null;
  let opening = null;
  const get = () => {
    if (client) return client;
    const key = 'keys:' + S.me.id;
    return (opening ||= BzChatClient.open({ me: S.me.id, socket: BzLive, emit: (ev) => emit('chat-ev', ev), store: { load: () => load(key), save: (v) => save(key, structuredClone(v)).catch((e) => console.error('[conversas]', e)) } })
      .then((c) => (client = c)).finally(() => { opening = null; }));
  };
  /** Vídeo que toca dentro da conversa. Só pelo endereço, sem o servidor saber que link foi mandado. */
  function preview(url) {
    let u;
    try { u = new URL(url); } catch { return null; }
    const host = u.hostname.replace(/^(www|m)\./, '');
    let m = null;
    if (host === 'youtu.be') m = /^\/([\w-]{11})/.exec(u.pathname);
    else if (host === 'youtube.com') m = u.pathname === '/watch' ? /^([\w-]{11})$/.exec(u.searchParams.get('v') || '') : /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(u.pathname);
    if (m) { const at = parseInt(u.searchParams.get('t') || u.searchParams.get('start') || '', 10); return { type: 'card', url: u.href, site: 'YouTube', title: 'Vídeo do YouTube', tall: u.pathname.startsWith('/shorts/'), embed: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1${at ? '&start=' + at : ''}` }; }
    if (host === 'vimeo.com' && (m = /^\/(\d+)$/.exec(u.pathname))) return { type: 'card', url: u.href, site: 'Vimeo', title: 'Vídeo do Vimeo', embed: `https://player.vimeo.com/video/${m[1]}?autoplay=1&dnt=1` };
    if (host === 'tiktok.com' && (m = /^\/@[\w.-]+\/video\/(\d+)/.exec(u.pathname))) return { type: 'card', url: u.href, site: 'TikTok', title: 'Vídeo do TikTok', tall: true, embed: `https://www.tiktok.com/player/v1/${m[1]}?autoplay=1` };
    return null;
  }
  const OPS = {
    start: (c) => c.start(),
    waiting: (c) => ({ code: c.code(), vault: !!c.sealed }),
    unlock: (c, p) => c.unlock(p),
    startOver: (c) => c.startOver(),
    setPassword: (c, p) => c.setPassword(p),
    know: (c, id) => c.know(id),
    overview: (c) => c.overview(),
    page: (c, id, q) => c.page(id, q),
    send: (c, id, body) => c.send(id, body, (name, pct) => emit('chat-ev', { t: 'progress', name, pct })),
    edit: (c, id, conv, body) => c.edit(id, conv, body),
    del: (c, id) => c.del(id),
    pin: (c, id, on) => c.pin(id, on),
    react: (c, id, conv, e) => c.react(id, conv, e),
    create: (c, x) => c.create(x),
    group: (c, id, x) => c.group(id, x),
    stickers: (c, id, x) => c.stickers(id, x),
    admit: (c, id, dev) => c.admit(id, dev),
    accept: (c, dev) => c.accept(dev),
    vouch: (c, dev, code) => c.vouch(dev, code),
    codeOf: (c, dev) => c.codeOf(dev),
    safety: (c, id) => c.safety(id),
    search: (c, q) => c.search(q),
    typing: (c, conv) => c.api('POST', `convs/${conv}/typing`),
    place: (c, conv, how) => c.api('POST', `convs/${conv}/place`, how),
    bell: (c, conv, on) => c.api('POST', `convs/${conv}/bell`, { on }),
    read: (c, conv, id) => c.api('POST', `convs/${conv}/read`, { id }),
    callJoin: (c, conv) => c.callJoin(conv),
    callLeave: (c, conv) => c.callLeave(conv),
    signal: (c, conv, to, data) => c.signal(conv, to, data),
    schedEdit: (c, id, x) => c.schedEdit(id, x),
    schedNow: (c, id) => c.api('POST', `sched/${id}/now`),
    schedDel: (c, id) => c.api('DELETE', 'sched/' + id),
    link: (c, sign, yes) => c.linkGrant(sign, yes),
    code: (c) => c.code(),
    preview: (_c, url) => preview(url),
    gifs: (_c, q, page) => api('GET', `gifs?q=${encodeURIComponent(q)}&page=${page}`),
    gifShared: (_c, slug, q) => api('POST', 'gifs/shared', { slug, q }),
    block: async (c, id, yes) => { const p = c.over.people.find((x) => x.id === id); if (!p) throw new Error('Essa conta não existe mais'); return api('POST', `users/${p.handle}/block`, { on: yes }); },
  };

  // o service worker abre os arquivos cifrados: pede a chave pra esta página
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data && e.data.t === 'key') e.ports[0].postMessage((client && client.files.get(e.data.id)) || null);
    if (e.data && e.data.t === 'go') go(e.data.path);
  });

  const native = window.bismuto || null; // só nos apps. No de celular, native.mobile
  // ---------- avisos com o Bismuto fechado, pelo navegador ----------
  const phone = /Android|iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1); // o iPad diz que é um Mac
  const apple = phone && !/Android/.test(navigator.userAgent);
  const push = {
    on: false,
    can: !native && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    /** No iPhone só funciona com o Bismuto instalado na Tela de Início. */
    install: !native && apple && !window.matchMedia('(display-mode: standalone)').matches && !navigator.standalone,
    async start() {
      if (!this.can || !S.me || S.cfg.notify === false || Notification.permission !== 'granted') return false;
      const reg = await navigator.serviceWorker.ready;
      const { key } = await api('GET', 'push');
      const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      let sub = await reg.pushManager.getSubscription();
      const old = sub && sub.options && sub.options.applicationServerKey;
      if (old && String(new Uint8Array(old)) !== String(raw)) { await sub.unsubscribe(); sub = null; } // era de outro Bismuto
      sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
      await api('POST', 'push', sub.toJSON());
      return (this.on = true);
    },
    /** Pede a permissão, que só vale vindo de um toque da pessoa, e liga. */
    async ask() {
      if ((await Notification.requestPermission()) !== 'granted') return false;
      if (this.can) await this.start();
      return true;
    },
    async stop() {
      this.on = false;
      const sub = this.can && await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (!sub) return;
      await api('DELETE', 'push', { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    },
  };
  // no celular, a página escondida pode parar a qualquer hora: o servidor passa a avisar por ela
  const eyes = () => { if (phone && !native) BzLive.send({ t: 'eyes', on: document.visibilityState === 'visible' }); };
  document.addEventListener('visibilitychange', eyes);
  (on.up ||= []).push(eyes);
  return {
    native, push,
    on: (name, fn) => { (on[name] ||= []).push(fn); },
    emit,
    async chat(op, ...args) {
      try {
        if (!S.me) throw new Error('Entre pra usar as conversas');
        return { ok: true, data: await OPS[op](await get(), ...args) };
      } catch (e) { return { ok: false, error: e.name === 'TimeoutError' ? 'O Bismuto demorou pra responder. Tente de novo' : e.message, code: e.code || '' }; }
    },
    get client() { return client; },
    stop() { if (client) client.stop(); client = null; },
    /** Apaga deste aparelho as chaves de quem saiu. */
    forget: (id) => save('keys:' + id, undefined),
    async saveConfig(change) {
      S.cfg = mix(S.cfg, change);
      store.set('cfg', S.cfg);
      return S;
    },
    soundRead: (id) => load('sound:' + id).catch(() => null),
    soundWrite: (id, data) => save('sound:' + id, data).then(() => true, () => false),
    ice: () => api('GET', 'ice').catch(() => ({ iceServers: [] })),
    /** Guarda um arquivo feito aqui na página. No celular o app pergunta onde. */
    async download(blob, name) {
      if (native && native.save) return native.save(blob, name);
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return true;
    },
    async chatSave({ id, name }) {
      try {
        const r = await fetch('/_chat/f/' + id + '?all');
        if (!r.ok || !r.headers.get('X-Bismuto')) throw 0;
        await this.download(await r.blob(), name || 'arquivo');
        return { ok: true };
      } catch { return { ok: false, error: 'Não consegui baixar o arquivo. Recarregue a página e tente de novo' }; }
    },
    /** Aviso do sistema quando a pessoa está em outra janela; aqui dentro, um cartão no canto. */
    async notify({ title, body = '', icon = '/images/icon-192.png', tag = '', path = '/', silent = false, ringing = false }) {
      if (S.cfg.notify === false || (S.me && S.me.presence === 'dnd')) return;
      if (document.visibilityState === 'visible' && document.hasFocus()) return ringing ? undefined : BzApp.toast({ title, body, path }); // a chamada já tem o cartão dela
      if (phone && push.on && document.visibilityState !== 'visible') return; // quem avisa é o servidor
      if (native && native.notify) return native.notify({ title, body, tag, path, ringing });
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const opts = { body, icon, tag, silent, data: { path }, badge: '/images/icon-192.png' };
      if (native) { new Notification(title, opts).onclick = () => { native.show(); go(path); }; return; }
      try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) return void (await reg.showNotification(title, opts)); } catch { /* sem service worker: vai pelo jeito antigo */ }
      try { new Notification(title, opts).onclick = () => { window.focus(); go(path); }; } catch { /* celular sem suporte */ }
    },
    chatNotify({ title, body, conv, silent, ringing }) { return this.notify({ title, body, ringing, tag: conv, path: '/conversas/' + conv, silent }); },
  };
})();
