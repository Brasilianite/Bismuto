/* Tela das conversas. Usa $, esc, S, bytes, saveChip, ask, swal, pickPhoto e currentTab de ui.js, e as chaves ficam em chat-client.js. */
const BzChat = (() => {
  const QUICK = ['👍', '❤️', '🤣', '😮', '😰', '🙏', '💔']; // vão dando lugar às que a pessoa mais usa
  const RUN_MS = 5 * 60000; // mensagens seguidas da mesma pessoa ficam juntas
  const IC = {
    smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M9 4h6l-.700 6 3.200 3.500h-11L9.700 10z"/><path d="M12 13.500V20"/></svg>',
    fwd: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0-6 6v4"/></svg>',
    reply: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v4"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    end: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="4"/></svg>',
    box: '<svg viewBox="0 0 24 24"><rect x="3.500" y="4" width="17" height="4.500" rx="1.500"/><path d="M5 8.500V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.500M10 12.500h4"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4"/></svg>',
    bellOff: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4M3 3l18 18"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500h.01"/></svg>',
    check: '<svg class="tk" viewBox="0 0 18 12"><path d="M2 6.6l3.6 3.6L13 2"/></svg>',
    checks: '<svg class="tk" viewBox="0 0 18 12"><path d="M1.2 6.6l3.6 3.6L12.2 2"/><path class="t2" d="M8.4 9.4l.9.8L16.8 2"/></svg>',
    photo: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M10.200 3h3.600l.5 2.500 1.900 1.100 2.400-.9 1.800 3.100-1.900 1.700v2.200l1.900 1.700-1.800 3.100-2.400-.9-1.900 1.100-.5 2.500h-3.600l-.5-2.500-1.900-1.100-2.400.9-1.800-3.100 1.900-1.700v-2.200L3.600 8.800l1.800-3.100 2.400.9 1.900-1.100z"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="12" height="12" rx="2.500"/><path d="M15 10.500l6-3.500v10l-6-3.500"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-8 8H4l1.800-3.200A8 8 0 1 1 21 12z"/></svg>',
    ban: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.700 5.700l12.600 12.600"/></svg>',
    out: '<svg viewBox="0 0 24 24"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-3-6z"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    gif: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10H7.500a1.500 1.500 0 0 0-1.500 1.500v1A1.500 1.500 0 0 0 7.500 14H10v-2H8.800M12.500 10v4M15 14v-4h3M15 12h2.400"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700l1-1"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
    hand: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M19 8v6M16 11h6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/></svg>',
    sticker: '<svg viewBox="0 0 24 24"><path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6z"/><path d="M13 20v-4a3 3 0 0 1 3-3h4M9 9.500h.01M14 9.500h.01M8.500 13a3.500 3.500 0 0 0 3 1.500"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.500 21a7.500 7.500 0 0 1 15 0"/></svg>',
  };

  let data = null; // { me, maxFile, people, convs }
  let people = {};
  let colors = {};
  let cur = null; // conversa aberta
  let msgs = [];
  let older = false;
  let newer = false; // aberto no meio do histórico (veio da busca)
  let newFrom = 0; // última lida ao abrir: a linha "novas mensagens" fica depois dela
  let live = false; // recebendo em tempo real
  let connecting = false;
  let loading = false;
  let ready = ''; // a conversa que já carregou: antes disso não dá pra dizer que ela está vazia
  let failed = ''; // por que a conversa aberta não carregou
  let found = null; // resultado da busca
  const drafts = {};
  const typing = {}; // conversa -> { dev: até quando }
  const draft = (id = cur) => (drafts[id] ||= { text: '', files: [], reply: null, edit: null });
  let shelf = false; // a lista está mostrando as arquivadas
  let muted = [];
  try { muted = JSON.parse(localStorage.getItem('bz.chatMute')) || []; } catch {}
  let loud = []; // grupos que já começam sem aviso e que a pessoa ligou
  try { loud = JSON.parse(localStorage.getItem('bz.chatLoud')) || []; } catch {}

  // ---------- ligação com as chaves (bridge.js e chat-client.js) ----------
  const fileUrl = (id) => '/_chat/f/' + id; // quem abre é o service worker
  async function op(name, ...args) {
    const r = await bz.chat(name, ...args);
    if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
    return r.data;
  }
  const oops = (e) => { flaw(e); saveChip(e.message, 'err', 5000); };

  function off(html) {
    $('#chOff').classList.toggle('hidden', !html);
    if ($('#chOff').dataset.html !== html) { $('#chOff').dataset.html = html; $('#chOff').innerHTML = html ? `<div class="empty">${html}</div>` : ''; }
  }
  async function connect() {
    if (connecting || !S.me) return;
    connecting = true;
    try {
      apply(await op('start'));
      off('');
    } catch (e) {
      if (e.code === 'pending') {
        const { code, vault } = await op('waiting').catch(() => ({}));
        data = null;
        off(`<span class="big">${IC.lock}</span><b>Suas conversas estão em outro aparelho</b>
          <p>Elas são cifradas, então nem o servidor consegue abrir. Escolha um jeito de trazer pra cá:</p>
          ${vault ? `<form class="ch-way" id="chUnlock"><label>Senha das conversas <span class="pw"><input type="password" name="p" autocomplete="off" required /><button type="button" class="eye" data-eye aria-label="Mostrar senha"></button></span></label><button>Abrir</button></form>` : ''}
          <div class="ch-way"><span>Abra Conversas no outro aparelho, confira se aparece este código e toque em <b>É meu, liberar</b>:</span><div class="ch-code">${esc(code)}</div></div>
          <button type="button" class="link" id="chZero">Não tenho mais o outro aparelho${vault ? ' nem a senha' : ''}</button>`);
        eyes($('#chOff'));
      } else if (!data) off(`<span class="big">${IC.warn}</span>${esc(e.message)}`);
    } finally {
      connecting = false;
    }
  }
  $('#chOff').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('button:not([type])', e.target);
    b.disabled = true;
    try { apply(await op('unlock', e.target.p.value)); off(''); show(); } catch (x) { oops(x); } finally { b.disabled = false; }
  });
  $('#chOff').addEventListener('click', async (e) => {
    if (e.target.id !== 'chZero') return;
    if (!(await ask({ title: 'Começar do zero?', text: 'O outro aparelho sai das conversas e quem fala com você vai ver que sua chave mudou. As mensagens antigas só voltam se alguém de cada conversa liberar você de novo.', action: 'Começar do zero' }))) return;
    try { apply(await op('startOver')); off(''); show(); } catch (x) { oops(x); }
  });
  setInterval(() => { if (!live && BzLive.up) connect(); }, 5000);
  setInterval(() => { if (live && currentTab === 'chat') refresh().catch(() => {}); }, 30000);

  function apply(d) {
    queueMicrotask(() => bz.emit('chat-state', `${!!data}${!!(data && data.vault)}`)); // os Ajustes mostram a senha das conversas
    const opened = !data;
    data = d;
    people = Object.fromEntries(d.people.map((p) => [p.id, p]));
    colors = BzProfile.colors(d.people);
    if (cur && !conv()) { cur = null; msgs = []; paint(); }
    moveBells();
    renderList();
    renderHead();
    renderLater();
    badge();
    drawPending();
    if (opened && $('#chQ').value) runSearch(); // o que foi digitado enquanto não dava pra buscar
    if (window.BzCall) for (const c of d.convs) BzCall.onState(c.id, c.call);
    ticks();
    // ganhei a chave de uma conversa que estava trancada, ou a conversa aberta tem mensagem que ainda não chegou aqui
    const last = cur && conv().last;
    if (cur && !loading && ((!conv().locked && msgs.some((m) => m.locked)) || (last && last.id > (msgs.at(-1)?.id || 0)))) resync(true).catch(() => {});
  }
  const refresh = async () => apply(await op('overview'));
  async function resync(only) {
    if (!only) await refresh();
    if (!cur || newer) return;
    const id = cur;
    const p = await op('page', id);
    if (id !== cur) return;
    const first = ready !== id;
    ready = id;
    if (!first && JSON.stringify(p.items) === JSON.stringify(msgs.slice(-p.items.length))) return;
    const end = p.items.at(-1)?.id || 0;
    const ids = new Set(p.items.map((m) => m.id));
    const from = p.items[0]?.id || 0;
    // continua de onde estava: as novas entram com a mesma animação de quando chegam na hora
    if (msgs.length && p.items.length && from <= msgs.at(-1).id && !msgs.some((m) => m.locked || (m.id >= from && m.id <= end && !ids.has(m.id)))) {
      for (const m of p.items) { const was = msgs.find((x) => x.id === m.id); if (!was || JSON.stringify(was) !== JSON.stringify(m)) upsert(m); }
    } else {
      const stick = atEnd();
      const empty = !msgs.length;
      msgs = [...p.items, ...msgs.filter((m) => m.id > end)]; // chegou alguma enquanto buscava: ela fica
      older = p.older;
      paint();
      if (stick) toEnd();
      if (empty) for (const m of msgs) anim(nodeOf(m.id), 'enter');
    }
    ticks();
    markRead();
  }
  let ticking = 0;
  /** Num grupo, cada mensagem traz um aviso de recebida e um de vista por pessoa: desenha uma vez só por quadro. */
  const ticksSoon = () => { ticking ||= requestAnimationFrame(() => { ticking = 0; if (data) ticks(); }); };
  /** Os risquinhos das minhas mensagens: enviada, recebida, visualizada. */
  function ticks() {
    drawFacts();
    for (const m of msgs) {
      const node = m.from === data.me && !m.deleted && nodeOf(m.id);
      const el = node && $('[data-s=meta]', node);
      const html = el && slot.meta(m);
      if (el && marked.get(el) !== html) { marked.set(el, html); el.innerHTML = html; }
    }
  }
  const marked = new WeakMap(); // o que já está desenhado em cada uma

  // ---------- quem e o quê ----------
  const conv = (id = cur) => data && data.convs.find((c) => c.id === id);
  const other = (c) => c.members.find((m) => m !== data.me) || data.me;
  const nameOf = (id) => (people[id] ? people[id].name : 'Conta apagada');
  const titleOf = (c) => (c.type === 'dm' ? nameOf(other(c)) : c.name);
  const personAv = (id, cls = '') => BzProfile.avatar(people[id] || { name: '?' }, cls);
  const pics = new Map(); // a foto do grupo vem como texto enorme: vira um endereço curto, e a lista não redesenha ela a cada mensagem
  function picUrl(photo) {
    if (!photo.startsWith('data:')) return photo;
    if (!pics.has(photo)) {
      const [head, body] = photo.split(',');
      try { pics.set(photo, URL.createObjectURL(new Blob([Uint8Array.from(atob(body), (x) => x.charCodeAt(0))], { type: head.slice(5).split(';')[0] }))); } catch { return photo; }
    }
    return pics.get(photo);
  }
  const groupAv = (photo) => `<span class="av grp">${photo ? `<img src="${esc(picUrl(photo))}" alt="" />` : IC.people}</span>`;
  const convAv = (c) => (c.type === 'dm'
    ? `<span class="avwrap">${personAv(other(c))}${BzProfile.dot(people[other(c)])}</span>`
    : groupAv(c.photo));
  const kind = (f) => (f.voice ? 'audio' : String(f.type).split('/')[0]);
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const hour = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function dayName(iso) {
    const d = new Date(iso);
    const n = new Date();
    const diff = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    return diff === 0 ? 'Hoje' : diff === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR', diff < 7 ? { weekday: 'long' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  const fileLabel = (f) => (f.sticker ? 'Sticker' : kind(f) === 'audio' ? 'Áudio' : kind(f) === 'image' ? 'Foto' : kind(f) === 'video' ? 'Vídeo' : f.name);
  const fileIcon = (f) => (f.sticker ? IC.sticker : { audio: IC.mic, image: IC.photo, video: IC.cam }[kind(f)] || IC.file);
  /** Aviso do sistema. O texto é montado aqui, não vem da mensagem. */
  const isNote = (m) => !!(m.call || m.sys) && !m.deleted && !m.locked;
  function noteText(m) {
    const name = (id) => (id === data.me ? 'Você' : people[id] ? people[id].name : (m.sys && m.sys.names[id]) || 'Conta apagada');
    if (!m.sys) return `${name(m.from)} começou uma chamada`;
    const who = [...m.sys.who].sort((a, b) => (b === data.me) - (a === data.me)).map(name);
    const names = who.length > 1 ? `${who.slice(0, -1).join(', ')} e ${who.at(-1)}` : who[0];
    const many = who.length > 1;
    return {
      in: `${names} ${many ? 'entraram' : 'entrou'} no grupo`,
      out: `${names} saiu do grupo`,
      kick: `${name(m.from)} tirou ${names} do grupo`,
      boss: `${names} agora ${many ? 'são admins' : 'é admin'} do grupo`,
      pin: `${name(m.from)} fixou uma mensagem`,
      unboss: `${names} ${many ? 'deixaram' : 'deixou'} de ser admin do grupo`,
    }[m.sys.k] || 'O grupo mudou';
  }
  const noteIcon = (m) => (!m.sys ? IC.phone : { in: IC.user, boss: IC.star, unboss: IC.star, pin: IC.pin }[m.sys.k] || IC.out);
  const preview = (m) => (m.deleted ? 'Mensagem apagada' : isNote(m) ? noteText(m) : m.gif ? 'GIF' : m.locked ? 'Mensagem trancada' : m.text || (m.files[0] ? fileLabel(m.files[0]) + (m.files.length > 1 ? ` +${m.files.length - 1}` : '') : ''));
  /** O mesmo, com o ícone do que é. */
  const previewHtml = (m) => {
    const icon = m.deleted ? '' : isNote(m) ? noteIcon(m) : m.gif ? IC.gif : m.locked ? IC.lock : !m.text && m.files[0] ? fileIcon(m.files[0]) : '';
    return `${icon ? `<i class="ic">${icon}</i>` : ''}${esc(preview(m))}`;
  };

  // ---------- lista de conversas ----------
  function renderList() {
    if (!data) return;
    const words = BzEmojis.fold($('#chQ').value).split(/\s+/).filter(Boolean);
    const match = (s) => words.every((w) => BzEmojis.fold(s).includes(w));
    // conversa direta ainda vazia continua na parte de pessoas
    const all = data.convs.filter((c) => c.type !== 'dm' || c.last || c.id === cur || c.top || c.shelf);
    const away = all.filter((c) => c.shelf);
    if (!away.length) shelf = false;
    // as fixadas ficam no topo, na ordem em que foram fixadas; o resto, pela mensagem mais recente. A busca acha também as arquivadas
    const convs = all.filter((c) => (words.length ? match(titleOf(c)) : c.shelf === shelf))
      .sort((a, b) => !a.top - !b.top || a.top - b.top || String(b.last?.at || b.at).localeCompare(String(a.last?.at || a.at)));
    const talking = new Set(data.convs.filter((c) => c.type === 'dm' && (c.last || c.id === cur || c.top || c.shelf)).map(other));
    const rest = data.people.filter((p) => p.id !== data.me && !p.banned && !p.blocked && !talking.has(p.id) && match(p.name)).sort((a, b) => (b.online || 0) - (a.online || 0) || a.name.localeCompare(b.name));
    const row = (c) => {
      const m = c.last;
      const by = !m || m.deleted || isNote(m) ? '' : m.from === data.me ? 'Você: ' : c.type === 'dm' ? '' : nameOf(m.from).split(' ')[0] + ': ';
      const time = m ? (dayName(m.at) === 'Hoje' ? hour(m.at) : dayName(m.at) === 'Ontem' ? 'Ontem' : new Date(m.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })) : '';
      return `<button type="button" class="ch-row ${c.id === cur ? 'active' : ''} ${c.unread ? 'unread' : ''}" data-k="c${esc(c.id)}" data-conv="${esc(c.id)}" title="${esc(titleOf(c))}">${convAv(c)}
        <span class="b"><b>${esc(titleOf(c))}</b><span>${m ? esc(by) + previewHtml(m) : 'Nenhuma mensagem ainda'}</span></span>
        <span class="e"><small>${time}</small><span class="st">${c.top ? `<i title="Fixada">${IC.pin}</i>` : ''}${c.shelf && words.length ? `<i title="Arquivada">${IC.box}</i>` : ''}${isMuted(c) ? `<i title="Silenciada">${IC.bellOff}</i>` : ''}${c.unread ? `<em class="${isQuiet(c) && !c.mentions ? 'quiet' : ''}">${c.mentions ? '@' : ''}${c.unread}</em>` : ''}</span></span></button>`;
    };
    const person = (p) => {
      const s = BzProfile.status(p);
      return `<button type="button" class="ch-row" data-k="p${esc(p.id)}" data-dm="${esc(p.id)}" title="${esc(p.name)}"><span class="avwrap">${personAv(p.id)}${BzProfile.dot(p)}</span><span class="b"><b>${esc(p.name)}</b>${s.line ? `<span>${esc(s.line)}</span>` : ''}</span></button>`;
    };
    const hit = (m) => `<button type="button" class="ch-row" data-hit="${m.id}" data-in="${esc(m.conv)}">${personAv(m.from)}<span class="b"><b>${esc(nameOf(m.from))}</b><span>${esc(snippet(m, words))}</span></span><span class="e"><small>${new Date(m.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</small></span></button>`;
    // quem recebeu mensagem sobe até o topo. Enquanto a pessoa busca, troca direto
    const put = words.length || S.cfg.chat.animations === false ? BzMotion.html : BzMotion.list;
    const news = away.filter((c) => c.unread).length;
    const shelfRow = words.length || !away.length ? '' : shelf
      ? `<button type="button" class="ch-row ch-shelf" data-k="shelf" data-shelf title="Voltar pras conversas"><span class="ic">${IC.back}</span><span class="b"><b>Arquivadas</b></span></button>`
      : `<button type="button" class="ch-row ch-shelf" data-k="shelf" data-shelf title="Ver as arquivadas"><span class="ic">${IC.box}</span><span class="b"><b>Arquivadas</b></span><span class="e"><span class="st">${news ? `<em class="${away.some((c) => c.mentions) ? '' : 'quiet'}" title="${plural(news, 'conversa', 'conversas')} com mensagem nova">${news}</em>` : `<small>${away.length}</small>`}</span></span></button>`;
    put($('#chList'), shelfRow + (convs.map(row).join('') || (words.length || away.length ? '' : `<div class="ch-start"><span class="big">${IC.chat}</span><b>Suas conversas aparecem aqui</b><p>Chame alguém pelo perfil ou monte um grupo. Tudo é cifrado de ponta a ponta.</p><button type="button" data-newg>${IC.hand}Criar grupo</button></div>`))
      + (rest.length && !shelf ? `<h4>Pessoas</h4>${rest.map(person).join('')}` : '')
      + (found && words.length ? `<h4>Mensagens</h4>${found.map(hit).join('') || '<div class="muted">Nenhuma mensagem com isso</div>'}` : ''));
  }
  function snippet(m, words) {
    const text = m.text || m.files.map((f) => f.name).join(', ');
    const i = BzEmojis.fold(text).indexOf(words[0]);
    return (i > 30 ? '…' : '') + text.slice(Math.max(0, i - 30), Math.max(0, i - 30) + 120);
  }
  let searchTimer = null;
  function runSearch() {
    found = null;
    renderList();
    clearTimeout(searchTimer);
    const q = $('#chQ').value.trim();
    if (q.length < 2) return;
    searchTimer = setTimeout(async () => {
      if (!data) return; // as conversas ainda não abriram neste aparelho: apply() busca quando abrirem
      try {
        const items = await op('search', q);
        if ($('#chQ').value.trim() !== q) return;
        found = items;
        renderList();
      } catch (e) { oops(e); }
    }, 400);
  }
  $('#chQ').addEventListener('input', runSearch);
  $('#chList').addEventListener('click', async (e) => {
    if (Date.now() - heldAt < 500) return; // soltou depois de segurar
    if (e.target.closest('[data-shelf]')) { shelf = !shelf; renderList(); $('#chList').scrollTop = 0; return; }
    if (e.target.closest('[data-newg]')) return groupDialog(null);
    const b = e.target.closest('.ch-row');
    if (!b) return;
    if (b.dataset.conv) return open(b.dataset.conv);
    if (b.dataset.hit) return open(b.dataset.in, Number(b.dataset.hit));
    startDm(b.dataset.dm);
  });
  // segurar a conversa, ou clicar com o botão direito: fixar, arquivar e silenciar
  let heldAt = 0;
  {
    const el = $('#chList');
    let hold = null;
    const drop = () => { if (!hold) return; clearTimeout(hold.t); hold.b.classList.remove('held'); hold = null; };
    const rowAt = (e) => e.target.closest('.ch-row[data-conv]');
    const show = (id) => { const c = conv(id); const b = $(`.ch-row[data-conv="${id}"]`, el); if (c && b) menu(b, placeItems(c)); };
    el.addEventListener('pointerdown', (e) => {
      drop();
      const b = rowAt(e);
      if (!b || e.pointerType === 'mouse') return;
      const h = (hold = { b, id: b.dataset.conv, x: e.clientX, y: e.clientY, on: false });
      h.t = setTimeout(() => { h.on = true; b.classList.add('held'); navigator.vibrate?.(12); }, 420);
    });
    el.addEventListener('pointermove', (e) => { if (hold && !hold.on && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) drop(); });
    el.addEventListener('pointercancel', drop);
    el.addEventListener('scroll', drop, { passive: true });
    el.addEventListener('pointerup', () => { const h = hold; drop(); if (h && h.on) { heldAt = Date.now(); setTimeout(() => show(h.id)); } });
    el.addEventListener('contextmenu', (e) => {
      const b = rowAt(e);
      if (!b) return;
      e.preventDefault();
      if (e.pointerType === 'mouse' || (!e.pointerType && !hold)) show(b.dataset.conv);
    });
  }
  const placeItems = (c) => [
    { icon: IC.pin, label: c.top ? 'Desafixar do topo' : 'Fixar no topo', run: () => place(c.id, { top: !c.top }) },
    { icon: IC.box, label: c.shelf ? 'Tirar das arquivadas' : 'Arquivar', hint: c.shelf ? '' : 'Sai da lista e não avisa de mensagem nova', run: () => place(c.id, { shelf: !c.shelf }) },
    { icon: isMuted(c) ? IC.bell : IC.bellOff, label: isMuted(c) ? 'Voltar a avisar' : 'Silenciar os avisos', run: () => toggleMute(c.id) },
  ];
  /** Fixa no topo ou arquiva. Fica na conta, então vale em todos os aparelhos. */
  async function place(id, how) {
    const c = conv(id);
    if (!c) return;
    const was = { top: c.top, shelf: c.shelf };
    if (how.top && data.convs.filter((x) => x.top && x.id !== id).length >= 3) return saveChip('Dá pra fixar até 3 conversas. Desafixe uma pra pôr outra', 'err', 4000);
    Object.assign(c, how.top !== undefined ? { top: how.top ? Date.now() : 0, shelf: how.top ? false : c.shelf } : { shelf: how.shelf, top: how.shelf ? 0 : c.top });
    const draw = () => { renderList(); badge(); if (info) renderInfo(); };
    draw();
    try {
      await op('place', id, how);
      saveChip(how.top !== undefined ? (how.top ? 'Fixada no topo' : 'Desafixada') : how.shelf ? 'Arquivada' : 'De volta nas conversas');
    } catch (e) { Object.assign(conv(id) || {}, was); draw(); oops(e); }
  }
  /** Conversa nova com alguém. Se a chave da pessoa mudou, confirma antes: sem conversa ainda, o aviso não teria onde aparecer. */
  async function newDm(dev) {
    if (!dmWith(dev) && people[dev] && people[dev].key === 'changed') {
      if (!(await ask({ title: 'A chave de segurança mudou', text: `Costuma ser aparelho novo, mas pode ser alguém se passando por ${nameOf(dev)}. Confirme com essa pessoa antes de continuar.`, action: 'Confirmei, continuar' }))) return null;
      apply(await op('accept', dev));
    }
    return op('create', { type: 'dm', members: [dev] });
  }
  async function startDm(dev) {
    try {
      await op('know', dev).then(apply);
      const id = await newDm(dev);
      if (!id) return;
      await refresh();
      open(id);
    } catch (e) { oops(e); }
  }

  // o sino fica no servidor, pra valer também com o Bismuto fechado. Antes ele ficava em cada aparelho: `muted` e `loud` são o que sobrou disso
  const isMuted = (c) => (typeof c.bell === 'boolean' ? !c.bell : muted.includes(c.id) || (!!c.quiet && !loud.includes(c.id)));
  /** Mensagem nova aqui não chama a atenção. Chamada em conversa arquivada toca, e menção avisa. */
  const isQuiet = (c) => isMuted(c) || c.shelf;
  function moveBells() {
    if (!muted.length && !loud.length) return;
    for (const c of data.convs) if (typeof c.bell !== 'boolean' && (muted.includes(c.id) || loud.includes(c.id))) bz.chat('bell', c.id, !isMuted(c));
    muted = [];
    loud = [];
    for (const k of ['bz.chatLoud', 'bz.chatMute']) localStorage.removeItem(k);
  }
  function badge() {
    const n = data ? data.convs.reduce((t, c) => t + (isQuiet(c) ? c.mentions : c.unread), 0) : 0;
    setBadge('chat', n);
  }

  // ---------- topo da conversa ----------
  const inCall = (c) => !!(window.BzCall && BzCall.current && BzCall.current.conv === c.id);
  function renderHead() {
    const c = conv();
    $('.ch-main').classList.toggle('none', !c);
    page.classList.toggle('in', !!c);
    renderPin();
    renderWarn();
    renderInfo();
    $('#chFoot').classList.toggle('shut', !!c && !can(c, 'post'));
    if (!c) { $('#chHead').innerHTML = ''; return; }
    let sub;
    if (c.type === 'dm') {
      const p = people[other(c)];
      const s = p && BzProfile.status(p);
      const on = p && BzProfile.presenceLabel(p);
      sub = p ? (s.line ? `${s.line} (${on})` : on) : 'Essa conta não existe mais';
    } else sub = `${plural(c.members.length, 'pessoa', 'pessoas')}: ${c.members.map((m) => (m === data.me ? 'você' : nameOf(m).split(' ')[0])).join(', ')}`;
    if (c.ttl) sub = `Mensagens somem em ${ttlName(c.ttl)}. ${sub}`;
    // o botão do grupo vem primeiro: assim os outros ficam no mesmo lugar em qualquer conversa
    $('#chHead').innerHTML = `<button type="button" class="ch-ib ch-back" data-h="back" title="Voltar pras conversas" aria-label="Voltar pras conversas">${IC.back}</button><button type="button" class="ch-who" data-h="info" title="${c.type === 'dm' ? 'Ver perfil e opções' : 'Ver o grupo e opções'}">${convAv(c)}<span class="b"><b>${esc(titleOf(c))}</b><span title="${esc(sub)}">${esc(sub)}</span></span></button>
      ${c.type !== 'dm' ? `<button type="button" class="ch-ib" data-h="group" title="Configurações do grupo" aria-label="Configurações do grupo">${IC.gear}</button>` : ''}
      ${c.call ? `<button type="button" class="small${inCall(c) ? ' ghost' : ''}" data-h="call">${inCall(c) ? 'Na chamada' : 'Entrar na chamada'} (${c.call.people.length})</button>` : !can(c, 'call') ? '' : `<button type="button" class="ch-ib" data-h="call" title="Chamada de voz, câmera e tela"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg></button>`}
      <button type="button" class="ch-ib" data-h="safe" title="Códigos de segurança"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></button>
      <button type="button" class="ch-ib" data-h="mute" title="${isMuted(c) ? 'Voltar a avisar' : 'Silenciar os avisos desta conversa'}">${isMuted(c) ? IC.bellOff : IC.bell}</button>`;
  }
  // ---------- fixadas ----------
  let pinAt = 0; // com mais de uma, cada toque leva pra próxima
  const pinned = (id) => (conv().pins || []).some((m) => m.id === id);
  function renderPin() {
    const el = $('#chPin');
    const c = conv();
    const all = (c && c.pins) || [];
    if (!all.length) { pinAt = 0; if (!el.classList.contains('hidden')) BzMotion.hide(el); return; }
    pinAt %= all.length;
    const m = all[pinAt];
    el.classList.remove('hidden');
    BzMotion.html(el, `<button type="button" class="pin-b" data-pin="${m.id}" title="Ir pra mensagem"><i>${IC.pin}</i><span><b>${all.length > 1 ? `Fixada ${pinAt + 1} de ${all.length}` : 'Mensagem fixada'}</b><small>${previewHtml(m)}</small></span></button>${can(c, 'pin') ? `<button type="button" class="ch-ib" data-unpin="${m.id}" title="Desafixar" aria-label="Desafixar">${IC.x}</button>` : ''}`);
  }
  $('#chPin').addEventListener('click', (e) => {
    const off = e.target.closest('[data-unpin]');
    if (off) return pin(Number(off.dataset.unpin), false);
    const b = e.target.closest('[data-pin]');
    if (!b) return;
    const id = Number(b.dataset.pin);
    if (nodeOf(id)) flash(id); else open(cur, id);
    pinAt++;
    renderPin();
  });
  async function pin(id, on) {
    try { pinAt = 0; apply(await op('pin', id, on)); saveChip(on ? 'Fixada pra todo mundo' : 'Desafixada'); } catch (e) { oops(e); }
  }
  /** Manda uma cópia pra outras conversas. Cada uma tem a própria chave, então os arquivos são abertos aqui e cifrados de novo. */
  function forward(m) {
    const to = new Set();
    const list = data.convs.filter((c) => !c.locked && can(c, 'post') && !(c.type === 'dm' && data.blocked.includes(c.members.find((d) => d !== data.me)))).sort((a, b) => Date.parse(b.last ? b.last.at : b.at) - Date.parse(a.last ? a.last.at : a.at));
    const dlg = openDlg(`<h2>Encaminhar</h2><p class="muted mw-q">${previewHtml(m)}</p>${list.length > 7 ? '<input type="search" id="fwQ" placeholder="Procurar conversa" aria-label="Procurar conversa" />' : ''}<div class="ch-pick" id="fwL"></div><div class="foot"><button value="no" class="ghost" formnovalidate>Cancelar</button><button type="button" id="fwOk" disabled>Encaminhar</button></div>`);
    const draw = () => {
      const q = BzEmojis.fold($('#fwQ') ? $('#fwQ').value : '');
      const hit = list.filter((c) => BzEmojis.fold(titleOf(c)).includes(q));
      $('#fwL').innerHTML = hit.map((c) => `<label class="inline"><input type="checkbox" value="${c.id}" ${to.has(c.id) ? 'checked' : ''} />${convAv(c)}<span>${esc(titleOf(c))}</span></label>`).join('') || '<p class="muted">Nenhuma conversa com esse nome</p>';
    };
    draw();
    if ($('#fwQ')) $('#fwQ').oninput = draw;
    $('#fwL').onchange = (e) => {
      if (e.target.checked && to.size >= 5) { e.target.checked = false; return saveChip('Até 5 conversas de cada vez', 'err'); }
      if (e.target.checked) to.add(e.target.value); else to.delete(e.target.value);
      $('#fwOk').disabled = !to.size;
      $('#fwOk').textContent = to.size > 1 ? `Encaminhar pra ${to.size}` : 'Encaminhar';
    };
    $('#fwOk').onclick = () => runDlg(async () => {
      const files = await Promise.all(m.files.map(async (f) => {
        const r = await fetch(fileUrl(f.id) + '?all');
        if (!r.ok || !r.headers.get('X-Bismuto')) throw new Error('Não consegui abrir o arquivo pra encaminhar. Recarregue a página e tente de novo');
        return { blob: await r.blob(), name: f.name, type: f.type, size: f.size, w: f.w, h: f.h, dur: f.dur, voice: f.voice, sticker: f.sticker };
      }));
      for (const id of [...to]) {
        const sent = await op('send', id, { text: m.text, gif: m.gif, files: files.map((f) => ({ ...f })), fwd: true });
        to.delete(id); // se a próxima falhar, tentar de novo não repete esta
        if (id === cur) { upsert(sent); toEnd(); }
      }
      saveChip('Encaminhada');
    });
    dlg.showModal();
  }
  $('#chHead').addEventListener('click', (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    if (b.dataset.h === 'back') return go('/conversas');
    if (b.dataset.h === 'group' || b.dataset.h === 'info') return toggleInfo();
    if (b.dataset.h === 'call') return BzCall.join(cur);
    if (b.dataset.h === 'safe') return safetyDialog(cur);
    toggleMute(cur);
  });
  function toggleMute(id) {
    const c = conv(id);
    const on = isMuted(c); // estava sem aviso: volta a avisar
    c.bell = on;
    renderHead(); renderList(); badge();
    bz.chat('bell', id, on).then((r) => { if (r.ok) return; const now = conv(id); if (now) now.bell = !on; renderHead(); renderList(); badge(); saveChip(r.error, 'err'); });
  }

  // ---------- painel da direita: o grupo ou a pessoa ----------
  let info = null; // null: fechado | { dev }: uma pessoa | {}: a conversa aberta
  const infoBox = $('#chInfo');
  const isBlocked = (dev) => !!data && (data.blocked || []).includes(dev);
  const dmWith = (dev) => data.convs.find((c) => c.type === 'dm' && c.members.includes(dev));
  const toggleInfo = () => { info = info && !info.dev ? null : {}; renderInfo(); };
  const showPerson = (dev) => { info = conv().type === 'dm' && other(conv()) === dev ? {} : { dev }; renderInfo(); };
  let infoOf = ''; // de quem é o painel desenhado agora
  function renderInfo() {
    const c = conv();
    if (!c) info = null;
    const was = !infoBox.classList.contains('hidden');
    if (info) infoBox.classList.remove('hidden'); else BzMotion.hide(infoBox, matchMedia('(max-width: 760px)').matches ? { opacity: 1, transform: 'translateX(100%)' } : { transform: 'translateX(24px)' });
    page.classList.toggle('with-info', !!info);
    if (was !== !!info) fitSide();
    if (!info) return;
    const dev = info.dev || (c.type === 'dm' ? other(c) : '');
    // mudou alguma coisa no mesmo painel: continua na altura em que a pessoa estava, e com o foco no mesmo controle
    const now = c.id + ' ' + dev;
    const top = was && infoOf === now ? $('.ch-ibody', infoBox)?.scrollTop || 0 : 0;
    const at = infoBox.contains(document.activeElement) ? document.activeElement.dataset : null;
    infoOf = now;
    const drew = BzMotion.html(infoBox, dev ? personInfo(dev, c) : groupInfo(c));
    $('.ch-ibody', infoBox).scrollTop = top;
    if (drew && at) [...infoBox.querySelectorAll('[data-i], [data-g]')].find((x) => x.dataset.i === at.i && x.dataset.g === at.g && x.dataset.k === at.k && x.dataset.id === at.id)?.focus({ preventScroll: true });
  }
  const infoAct = (id, icon, label, off = '') => `<button type="button" data-i="${id}" ${off ? `disabled title="${esc(off)}"` : ''}>${icon}<span>${label}</span></button>`;
  const infoRow = (id, icon, label, cls = '') => `<button type="button" class="ch-ir ${cls}" data-i="${id}">${icon}<span>${label}</span></button>`;
  const infoTop = (title, back) => `<header>${back ? '<button type="button" class="ch-ib" data-i="back" title="Voltar pro grupo" aria-label="Voltar pro grupo"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' : ''}<b>${title}</b><button type="button" class="ch-ib" data-i="close" title="Fechar" aria-label="Fechar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>`;
  const TTL = [[0, 'Nunca'], [3600, '1 hora'], [86400, '24 horas'], [7 * 86400, '7 dias'], [30 * 86400, '30 dias'], [90 * 86400, '90 dias']];
  const ttlName = (s) => (TTL.find(([v]) => v === s) || [0, plural(Math.max(1, Math.round(s / 3600)), 'hora', 'horas')])[1];
  // o que dá pra deixar só com os administradores. O servidor confere, menos os sons, que vão direto entre os aparelhos
  const PERMS = {
    post: ['Escrever mensagens', 'desligado, vira um grupo de avisos'], edit: ['Mudar nome, foto e descrição'], add: ['Chamar gente'], sticker: ['Adicionar stickers'], call: ['Começar chamadas'], fx: ['Tocar sons na chamada'], pin: ['Fixar mensagens'],
  };
  const canAddTo = (c) => can(c, 'sticker') && c.stickers.length < MAX_STICKERS;
  const stickerImg = (x) => `<img src="${esc(fileUrl(x.id))}" alt="${esc(x.name || 'Sticker')}" loading="lazy" />`;
  /** O administrador tira qualquer sticker, e cada um tira o que pôs. */
  const canDrop = (c, x) => can(c, 'sticker') && (x.by === data.me || isBoss(c));
  const stickerBox = (c) => (c.stickers.length || can(c, 'sticker') ? `<h4>Stickers do grupo${c.stickers.length ? ` (${c.stickers.length})` : ''}</h4>
      <div class="stks">${c.stickers.map((x) => `<div class="stk-w"><button type="button" data-i="sticker" data-id="${esc(x.id)}" title="${esc(x.name || 'Sticker')}">${stickerImg(x)}</button>${canDrop(c, x) ? `<button type="button" class="stk-x" data-i="dropsticker" data-id="${esc(x.id)}" title="Tirar do grupo" aria-label="Tirar o sticker ${esc(x.name)} do grupo">${IC.x}</button>` : ''}</div>`).join('')}${canAddTo(c) ? `<button type="button" class="add" data-i="addsticker" title="Adicionar stickers" aria-label="Adicionar stickers">${IC.plus}</button>` : ''}</div>
      ${c.stickers.length ? '' : '<div class="muted">Ponha as imagens e os GIFs do grupo. Eles aparecem no botão de GIF e na chamada.</div>'}` : '');
  /** O que o administrador decide pra todo mundo. Quem não é vê como está. */
  function groupRules(c) {
    const shut = Object.keys(PERMS).filter((k) => c.perms[k] === 'admin');
    if (!isBoss(c)) return `${shut.length ? `<div class="muted">Só os administradores podem: ${shut.map((k) => PERMS[k][0].toLowerCase()).join(', ')}.</div>` : ''}${c.quiet ? '<div class="muted">Este grupo começa com os avisos desligados. Ligue os seus em Opções.</div>' : ''}${c.ttl ? `<div class="muted">As mensagens somem depois de ${ttlName(c.ttl)}.</div>` : ''}`;
    return `<h4>O que todo mundo pode fazer</h4>
      ${Object.entries(PERMS).map(([k, [name, hint]]) => `<label class="inline sw-row"><input type="checkbox" class="sw" data-g="perm" data-k="${k}" ${c.perms[k] === 'admin' ? '' : 'checked'} /> <span>${name}${hint ? `<small>${hint}</small>` : ''}</span></label>`).join('')}
      <div class="muted">Desligado, só os administradores podem.</div>
      <h4>Pra todo mundo do grupo</h4>
      <label class="inline sw-row"><input type="checkbox" class="sw" data-g="quiet" ${c.quiet ? 'checked' : ''} /> <span>Começar com os avisos desligados<small>quem quiser liga os seus, e menção avisa sempre</small></span></label>
      <label>Mensagens temporárias <select data-g="ttl">${(TTL.some(([v]) => v === c.ttl) ? TTL : [...TTL, [c.ttl, ttlName(c.ttl)]]).map(([v, n]) => `<option value="${v}" ${v === c.ttl ? 'selected' : ''}>${v ? 'Somem depois de ' + n : 'Não somem'}</option>`).join('')}</select><small class="muted">Vale pras enviadas daqui pra frente. Elas e os anexos se apagam pra todo mundo e no servidor.</small></label>`;
  }
  const placeRows = (c) => infoRow('top', IC.pin, c.top ? 'Desafixar do topo' : 'Fixar no topo') + infoRow('shelf', IC.box, c.shelf ? 'Tirar das arquivadas' : 'Arquivar');
  const muteRow = (c) => placeRows(c) + infoRow('mute', isMuted(c) ? IC.bellOff : IC.bell, isMuted(c) ? 'Voltar a avisar' : 'Silenciar os avisos');
  function personInfo(dev, c) {
    const p = people[dev];
    const mine = dev === data.me;
    const s = p && BzProfile.status(p);
    const dm = dmWith(dev);
    const blocked = isBlocked(dev);
    const off = blocked ? 'Desbloqueie pra ligar' : !p ? 'Essa conta não existe mais' : p.key === 'none' ? 'Essa pessoa ainda não abriu as conversas' : '';
    const common = data.convs.filter((x) => x.type === 'group' && x.members.includes(dev));
    return `${infoTop(mine ? 'Você' : 'Perfil', c.type !== 'dm')}<div class="ch-ibody">
      <div class="ch-ihero"><span class="avwrap">${personAv(dev, 'xl')}${p ? BzProfile.dot(p) : ''}</span><h2>${esc(nameOf(dev))}</h2><span class="muted">${p ? '@' + esc(p.handle) + ', ' + BzProfile.presenceLabel(p) : 'Essa conta não existe mais'}</span>${s && s.line ? `<div>${esc(s.line)}</div>` : ''}</div>
      ${mine ? '' : `<div class="ch-iacts">${infoAct('dm', IC.chat, 'Mensagem', p && p.key !== 'none' || dm ? '' : off)}${infoAct('voice', IC.phone, 'Ligar', off)}${infoAct('video', IC.cam, 'Vídeo', off)}</div>`}
      ${blocked ? '<div class="ch-iblk">Você bloqueou essa pessoa. Ela não vê seu perfil nem suas publicações e não consegue te mandar mensagem nem ligar. Nos grupos, tudo continua igual.</div>' : ''}
      ${common.length && !mine ? `<h4>Grupos em comum</h4>${common.map((g) => `<button type="button" class="ch-ir" data-i="open" data-id="${esc(g.id)}">${convAv(g)}<span>${esc(titleOf(g))}</span></button>`).join('')}` : ''}
      ${c.type === 'group' && !mine && c.members.includes(dev) && dev !== c.by && isBoss(c) && (c.by === data.me || !c.admins.includes(dev)) ? `<h4>Neste grupo</h4>${c.by === data.me ? infoRow('admin', IC.star, c.admins.includes(dev) ? 'Tirar de administrador' : 'Tornar administrador') : ''}${infoRow('kick', IC.out, 'Tirar do grupo', 'bad')}` : ''}
      ${p ? infoRow('profile', IC.user, 'Ver o perfil') : ''}${mine ? '' : `<h4>Opções</h4>${dm ? muteRow(dm) + infoRow('safe', IC.lock, 'Códigos de segurança') : ''}${p ? infoRow('block', IC.ban, blocked ? 'Desbloquear' : 'Bloquear', blocked ? '' : 'bad') : ''}`}
    </div>`;
  }
  function groupInfo(c) {
    const who = [...c.members].sort((a, b) => (b === c.by) - (a === c.by) || isBoss(c, b) - isBoss(c, a) || nameOf(a).localeCompare(nameOf(b)));
    const edit = canEdit(c);
    const pic = groupAv(c.photo);
    const mute = c.call || can(c, 'call') ? '' : 'Só os administradores começam chamadas';
    return `${infoTop('Grupo')}<div class="ch-ibody">
      <div class="ch-ihero">${edit ? `<button type="button" class="ch-ipic" data-i="photo" title="Mudar a foto do grupo" aria-label="Mudar a foto do grupo">${pic}<i>${IC.photo}</i></button>` : pic}<h2>${esc(titleOf(c))}</h2><span class="muted">${plural(c.members.length, 'pessoa', 'pessoas')}</span>${c.desc ? `<div class="tx">${format(c.desc, c)}</div>` : ''}</div>
      <div class="ch-iacts">${infoAct('voice', IC.phone, 'Ligar', mute)}${infoAct('video', IC.cam, 'Vídeo', mute)}${edit || can(c, 'add') ? infoAct('edit', IC.edit, 'Editar') : ''}</div>
      ${c.links.length ? `<div class="ch-lk">${c.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noreferrer" title="${esc(l.url)}">${IC.link}${esc(l.label || l.url)}</a>`).join('')}</div>` : ''}
      ${stickerBox(c)}
      <h4>Opções</h4>${edit ? infoRow('photo', IC.photo, 'Mudar a foto') + (c.photo ? infoRow('nophoto', IC.trash, 'Tirar a foto') : '') : ''}${muteRow(c)}${infoRow('safe', IC.lock, 'Códigos de segurança')}${infoRow('leave', IC.out, 'Sair do grupo', 'bad')}
      ${groupRules(c)}
      <h4>Pessoas</h4>${who.map((d) => `<button type="button" class="ch-ir" data-i="person" data-id="${esc(d)}"><span class="avwrap">${personAv(d)}${people[d] ? BzProfile.dot(people[d]) : ''}</span><span>${esc(nameOf(d))}${d === data.me ? ' (você)' : ''}</span>${d === c.by ? '<small class="muted">criou o grupo</small>' : isBoss(c, d) ? '<small class="muted">administrador</small>' : ''}</button>`).join('')}
      ${c.hideOld ? '<div class="muted">Quem entra não vê as mensagens antigas.</div>' : ''}
    </div>`;
  }
  async function groupPhoto(id, photo) {
    const c = conv(id);
    try {
      await op('group', id, { meta: { name: c.name, desc: c.desc, links: c.links, photo } });
      await refresh();
      saveChip(photo ? 'Foto do grupo mudada' : 'Foto do grupo tirada');
    } catch (e) { oops(e); }
  }
  infoBox.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-i]');
    const c = conv();
    if (!b || !c) return;
    const dev = (info && info.dev) || (c.type === 'dm' ? other(c) : '');
    const what = b.dataset.i;
    if (what === 'close') { info = null; return renderInfo(); }
    if (what === 'back') { info = {}; return renderInfo(); }
    if (what === 'person') return showPerson(b.dataset.id);
    if (what === 'open') { info = {}; return open(b.dataset.id); }
    if (what === 'profile') return go('/@' + people[dev].handle);
    if (what === 'edit') return groupDialog(c);
    if (what === 'photo') return pickPhoto((p) => groupPhoto(c.id, p));
    if (what === 'nophoto') return groupPhoto(c.id, '');
    if (what === 'addsticker') return addStickers(c.id);
    if (what === 'sticker') return stickerDialog(c, b.dataset.id);
    if (what === 'dropsticker') return dropSticker(c, b.dataset.id);
    if (what === 'admin' || what === 'kick') {
      const kick = what === 'kick';
      const was = c.admins.includes(dev);
      if (!(await ask({ title: kick ? 'Tirar do grupo?' : was ? 'Tirar de administrador?' : 'Tornar administrador?', text: kick ? 'A pessoa deixa de receber as mensagens daqui pra frente.' : was ? 'A pessoa continua no grupo, sem poder mudar as regras.' : 'A pessoa vai poder mudar as regras, tirar gente e escrever sempre. Só você tira um administrador.', items: [nameOf(dev)], action: kick ? 'Tirar' : was ? 'Tirar' : 'Tornar' }))) return;
      try {
        await op('group', c.id, kick ? { remove: [dev] } : { admins: was ? c.admins.filter((d) => d !== dev) : [...c.admins, dev] });
        if (kick) info = {};
        await refresh();
      } catch (x) { oops(x); }
      return;
    }
    if (what === 'leave') {
      if (await ask({ title: 'Sair do grupo?', text: 'Pra voltar, alguém de dentro precisa te chamar de novo.', items: [titleOf(c)], action: 'Sair' })) try { await op('group', c.id, { remove: [data.me] }); await refresh(); } catch (x) { oops(x); }
      return;
    }
    if (what === 'block') {
      const on = !isBlocked(dev);
      if (on && !(await ask({ title: 'Bloquear essa pessoa?', text: 'Vocês deixam de se seguir, ela não vê mais nada seu e não consegue te mandar mensagem nem ligar. Nos grupos, tudo continua igual. Dá pra desbloquear quando quiser.', items: [nameOf(dev)], action: 'Bloquear' }))) return;
      try { await op('block', dev, on); await refresh(); saveChip(on ? 'Pessoa bloqueada' : 'Pessoa desbloqueada'); } catch (x) { oops(x); }
      return;
    }
    // o resto é numa conversa: a do grupo ou a direta com a pessoa
    let id = c.id;
    if (dev) {
      const dm = dmWith(dev);
      if (what === 'mute') return dm && toggleMute(dm.id);
      if (what === 'top' || what === 'shelf') return dm && place(dm.id, { [what]: !dm[what] });
      if (what === 'safe') return dm && safetyDialog(dm.id);
      try { id = dm ? dm.id : await newDm(dev); if (!id) return; if (!dm) await refresh(); } catch (x) { return oops(x); }
      if (info) info = {};
      if (id !== cur) await open(id);
      if (what === 'dm') return ta.focus();
    }
    if (what === 'mute') return toggleMute(id);
    if (what === 'top' || what === 'shelf') return place(id, { [what]: !c[what] });
    if (what === 'safe') return safetyDialog(id);
    if (what === 'voice' || what === 'video') BzCall.join(id, { cam: what === 'video' });
  });
  infoBox.addEventListener('change', async (e) => {
    const k = e.target.dataset.g;
    if (!k) return;
    try {
      await op('group', cur, k === 'perm' ? { perms: { [e.target.dataset.k]: e.target.checked ? 'all' : 'admin' } } : k === 'quiet' ? { quiet: e.target.checked } : { ttl: Number(e.target.value) });
      saveChip('Grupo atualizado');
    } catch (x) { oops(x); }
    await refresh().catch(() => {});
  });
  infoBox.addEventListener('keydown', (e) => { if (e.key === 'Escape') { info = null; renderInfo(); $('#chHead .ch-who')?.focus(); } });

  // ---------- quem ainda não consegue ler ----------
  function renderWarn() {
    const c = conv();
    const list = c ? c.waiting : [];
    $('#chWarn').classList.toggle('hidden', !c || (!list.length && !c.locked));
    if (!c) return;
    $('#chWarn').innerHTML = c.locked && !list.length ? `<div>${IC.lock}<span>Você ainda não tem a chave desta conversa. Alguém dela precisa abrir as conversas e te deixar entrar.</span></div>`
      : list.map((w) => `<div class="${w.changed ? 'bad' : ''}">${w.changed ? IC.warn : IC.hand}<span>${w.changed
        ? `A chave de segurança de <b>${esc(nameOf(w.dev))}</b> mudou. Costuma ser aparelho novo, mas pode ser alguém se passando por essa pessoa. Confirme com ela antes.${c.locked ? ' A conversa só abre depois disso.' : ''}`
        : `<b>${esc(nameOf(w.dev))}</b> quer entrar nesta conversa ${w.fresh ? 'e só vai ver as mensagens daqui pra frente' : 'e vai poder ler as mensagens antigas'}.`}</span><button type="button" class="small ${w.changed ? 'danger' : ''}" data-admit="${esc(w.dev)}">${w.changed ? 'Confirmei, liberar' : 'Deixar entrar'}</button>${S.me.admin ? `<button type="button" class="small ghost" data-vouch="${esc(w.dev)}" title="Liberar em todas as conversas, pra todo mundo">Liberar em tudo</button>` : ''}</div>`).join('');
  }
  $('#chWarn').addEventListener('click', async (e) => {
    const all = e.target.closest('[data-vouch]');
    if (all) return void BzPeople.unlock(people[all.dataset.vouch]);
    const b = e.target.closest('[data-admit]');
    if (!b) return;
    b.disabled = true;
    try { apply(await op('admit', cur, b.dataset.admit)); saveChip('Pronto, liberado'); } catch (x) { b.disabled = false; oops(x); }
  });
  async function safetyDialog(id) {
    let list;
    try { list = await op('safety', id); } catch (e) { return oops(e); }
    $('#chDlgBody').innerHTML = `<h2>Códigos de segurança</h2>
      <div class="muted">As mensagens, os arquivos e as chamadas são cifrados no seu aparelho e só abrem no de quem está na conversa. Pra ter certeza de que ninguém está no meio, compare os códigos com a pessoa, de viva voz: têm que ser iguais nas duas telas.</div>
      <div class="ch-codes">${list.map((p) => `<div>${personAv(p.dev)}<span><b>${esc(nameOf(p.dev))}${p.dev === data.me ? ' (você)' : ''}</b><code>${esc(p.code)}</code>${p.changed ? '<small class="err">Mudou desde a última vez</small>' : p.via ? `<small class="muted">Chave nova, confirmada por ${esc(nameOf(p.via))}</small>` : ''}</span></div>`).join('')}</div>
      <div class="foot"><button value="no">Fechar</button></div>`;
    $('#chDlg').onclick = (e) => { if (e.target === $('#chDlg')) $('#chDlg').close(); };
    $('#chDlg').showModal();
  }

  // ---------- mensagens ----------
  const box = $('#chMsgs');
  const atEnd = () => box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const toEnd = () => { box.scrollTop = box.scrollHeight; };

  /** Texto com link clicável, *negrito*, _itálico_, ~riscado~, `código` e @menção. */
  function format(text, c) {
    const names = ['todos', ...(c ? c.members.map(nameOf) : [])].filter(Boolean).sort((a, b) => b.length - a.length).map((n) => esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const ment = new RegExp(`(^|[\\s(])@(${names.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    const style = (s) => {
      let h = esc(s).replace(ment, '$1<span class="ment">@$2</span>');
      for (const [ch, tag] of [['\\*', 'b'], ['_', 'i'], ['~', 's']]) h = h.replace(new RegExp(`(^|[\\s(>])${ch}(?=\\S)([^\\n]*?\\S)${ch}(?=$|[\\s).,!?:;<])`, 'g'), `$1<${tag}>$2</${tag}>`);
      return h;
    };
    return BzLinks.split(text, true).map(({ text: t, href, code }) => {
      if (href) return `<a href="${esc(href)}" target="_blank" rel="noreferrer">${esc(t)}</a>`;
      if (!code) return style(t);
      return t.startsWith('```') ? `<pre>${esc(t.slice(3, -3).replace(/^\n|\n$/g, ''))}</pre>` : `<code>${esc(t.slice(1, -1))}</code>`;
    }).join('');
  }
  const jumbo = (t) => /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\d#*]\ufe0f?\u20e3|\u200d|\ufe0f|\s)+$/u.test(t) && [...new Intl.Segmenter().segment(t.replace(/\s/g, ''))].length <= 6;

  const fileRow = (f) => `<button type="button" class="cf" data-save="${esc(f.id)}" data-name="${esc(f.name)}" title="Baixar ${esc(f.name)}"><i>${IC.file}</i><span><b>${esc(f.name)}</b><small>${bytes(f.size)}</small></span>${IC.down}</button>`;
  function media(f, many) {
    const k = kind(f);
    const src = esc(fileUrl(f.id));
    if (f.sticker && k === 'image') {
      const z = 170 / Math.max(f.w || 1, f.h || 1);
      return `<button type="button" class="ci" data-img="${esc(f.id)}" data-name="${esc(f.name)}" title="${esc(f.name.replace(/\.\w+$/, ''))}" style="width:${Math.round((f.w || 1) * z)}px;aspect-ratio:${f.w || 1}/${f.h || 1}"><img src="${src}" alt="Sticker ${esc(f.name.replace(/\.\w+$/, ''))}" data-f="${esc(f.id)}" loading="lazy" /></button>`;
    }
    if (k === 'image' && !/svg/.test(f.type)) {
      const fit = f.w && f.h && !many ? ` style="width:${Math.round(f.w * Math.min(1, 340 / f.w, 320 / f.h))}px;aspect-ratio:${f.w}/${f.h}"` : '';
      return `<button type="button" class="ci" data-img="${esc(f.id)}" data-name="${esc(f.name)}"${fit}><img src="${src}" alt="${esc(f.name)}" data-f="${esc(f.id)}" loading="lazy" /></button>`;
    }
    if (k === 'video') return `<video src="${src}" data-f="${esc(f.id)}" controls preload="metadata"></video>`;
    if (k === 'audio') return `<div class="ca" data-a="${esc(f.id)}" data-dur="${Number(f.dur) || 0}">${audioInner(f)}</div>`;
    return fileRow(f);
  }
  const audioInner = (f) => `<button type="button" class="pp" aria-label="Tocar">${IC.play}</button>
    <div class="t">${f.voice ? '' : `<b>${esc(f.name)}</b>`}<input type="range" min="0" max="1000" value="0" aria-label="Posição do áudio" /><small>${f.dur ? clock(f.dur) : ''}</small></div>
    <button type="button" class="sp" title="Velocidade">${player.playbackRate}x</button>${f.voice ? '' : `<button type="button" class="ch-ib" data-save="${esc(f.id)}" data-name="${esc(f.name)}" title="Baixar">${IC.down}</button>`}`;

  const isSticker = (m) => !m.text && m.files.length === 1 && !!m.files[0].sticker;
  const isGif = (m) => !!m.gif && S.cfg.chat.links !== false;
  // escrito igual ao que o navegador devolve: reagir não redesenha, então o GIF não recomeça
  function gifHtml(g) {
    const k = Math.min(1, 320 / g.w, 280 / g.h);
    return `<img class="gif" src="${esc(g.url)}" alt="${esc(g.title || 'GIF')}" title="${esc(g.title || 'GIF')}" style="width:${Math.round(g.w * k)}px;aspect-ratio:${g.w}/${g.h}">`;
  }
  // ---------- prévia do link ----------
  const cards = new Map(); // link -> prévia, null (não tem) ou undefined (buscando)
  /** O primeiro link da mensagem. */
  function linkOf(m) {
    if (S.cfg.chat.links === false || m.deleted || m.locked || isNote(m) || m.gif || !m.text) return '';
    return BzLinks.first(m.text, true);
  }
  const frame = (src, cls, allow) => `<iframe class="${cls}" src="${esc(src)}" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" allow="${allow}fullscreen; encrypted-media; picture-in-picture" loading="lazy" title="Prévia do link"></iframe>`;
  function cardHtml(d) {
    const plays = d.embed || d.video;
    const img = d.image ? `<img src="${esc(d.image)}" alt="" referrerpolicy="no-referrer" />` : '';
    const top = plays ? `<button type="button" class="lp-pic${d.tall ? ' tall' : ''}" data-play aria-label="Assistir ${esc(d.title)}">${img}<i>${IC.play}</i></button>` : img ? `<a class="lp-pic" href="${esc(d.url)}" target="_blank" rel="noreferrer" tabindex="-1">${img}</a>` : '';
    return `<div class="lp">${top}<a class="lp-t" href="${esc(d.url)}" target="_blank" rel="noreferrer"><small>${esc(d.site)}</small><b>${esc(d.title)}</b>${d.text ? `<span>${esc(d.text)}</span>` : ''}</a></div>`;
  }
  const linkInner = (url) => (cards.get(url) ? cardHtml(cards.get(url)) : '');
  /** Põe a prévia em todo lugar da conversa que tem o link. Não mexe no que já está desenhado, pra não parar um vídeo. */
  function fillLink(url) {
    const end = stuck && !newer;
    for (const el of box.querySelectorAll('[data-s=link]')) if (el.dataset.url === url && !el.firstChild) el.innerHTML = linkInner(url);
    if (end) toEnd();
  }
  function loadLinks() {
    for (const el of box.querySelectorAll('[data-s=link]')) {
      const url = el.dataset.url;
      if (!url || cards.has(url)) continue;
      cards.set(url, undefined);
      op('preview', url).catch(() => null).then((d) => {
        if (d) { cards.set(url, d); fillLink(url); } else { cards.set(url, null); setTimeout(() => cards.delete(url), 5 * 60000); }
      });
    }
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-play]');
    const d = b && cards.get(b.closest('[data-s=link]').dataset.url);
    if (!d) return;
    const cls = 'lp-pic' + (d.tall ? ' tall' : '');
    b.outerHTML = d.embed ? frame(d.embed, cls, 'autoplay; ') : `<video class="${cls}" src="${esc(d.video)}" data-lv controls autoplay></video>`;
  });
  box.addEventListener('error', (e) => {
    if (e.target.matches('.gif')) { const t = document.createElement('span'); t.className = 'tx lk'; t.textContent = 'Este GIF não abriu'; e.target.replaceWith(t); return; }
    if (e.target.matches('.lp-pic img')) { const a = e.target.closest('a'); (a || e.target).remove(); }
    if (e.target.matches('[data-lv]')) { e.target.remove(); saveChip('Esse vídeo não abre aqui. Clique no link pra ver no site', 'err', 4000); }
  }, true);
  /** Até onde cada pessoa da conversa chegou numa mensagem minha. */
  function whoSaw(m) {
    const c = conv(m.conv);
    const rest = c.members.filter((x) => x !== data.me);
    const upTo = (o, x) => (o[x] || 0) >= m.id;
    const seen = rest.filter((x) => upTo(c.reads, x));
    const got = rest.filter((x) => !seen.includes(x) && upTo(c.got, x)); // chegou, mas ainda não viu
    return { rest, seen, got, miss: rest.filter((x) => !seen.includes(x) && !got.includes(x)) };
  }
  // ---------- dados da mensagem ----------
  let facts = null; // a mensagem aberta nos dados: a lista muda ao vivo
  function drawFacts() {
    const at = $('#msgWho');
    const m = facts && msgs.find((x) => x.id === facts);
    if (!at || !m || !conv(m.conv)) return;
    const { rest, seen, got, miss } = whoSaw(m);
    const part = (cls, icon, name, l, none) => `<section><h3><span class="tick ${cls}">${icon}</span>${name}<small>${l.length} de ${rest.length}</small></h3>${l.map((x) => `<div class="mw-p">${personAv(x, 's')}<span>${esc(nameOf(x))}</span></div>`).join('') || `<p class="muted">${none}</p>`}</section>`;
    BzMotion.html(at, part('all', IC.checks, 'Visualizada', seen, 'Ninguém viu ainda')
      + part('got', IC.checks, 'Recebida, ainda não vista', got, 'Ninguém nessa situação')
      + part('sent', IC.check, 'Falta receber', miss, 'Já chegou pra todo mundo'));
  }
  function showFacts(m) {
    facts = m.id;
    openDlg(`<h2>Dados da mensagem</h2><p class="muted mw-q">${esc(preview(m).slice(0, 140))}<small>Enviada em ${new Date(m.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></p><div id="msgWho"></div><div class="foot"><button value="no">Fechar</button></div>`).showModal();
    drawFacts();
  }
  $('#chDlg').addEventListener('close', () => { facts = null; });
  const slot = {
    text: (m) => (isNote(m) ? `<i class="ic">${noteIcon(m)}</i>${esc(noteText(m))}` : isGif(m) && !m.warn && !m.deleted ? gifHtml(m.gif) : m.deleted ? '<div class="tx">Mensagem apagada</div>' : m.locked ? `<div class="tx lk"><i class="ic">${IC.lock}</i>Você ainda não tem a chave desta mensagem</div>` : (m.warn ? `<div class="tx err"><i class="ic">${IC.warn}</i>Não deu pra confirmar quem mandou esta mensagem</div>` : '') + (m.text ? `<div class="tx ${jumbo(m.text) ? 'jumbo' : ''}">${format(m.text, conv(m.conv))}</div>` : '')),
    meta: (m) => {
      if (isNote(m)) return `<time title="${new Date(m.at).toLocaleString('pt-BR')}">${hour(m.at)}</time>`;
      let tick = '';
      if (m.from === data.me && !m.deleted) {
        const c = conv(m.conv);
        const { rest, seen, got, miss } = whoSaw(m);
        const names = (l) => l.map(nameOf).join(', ');
        const [cls, icon] = seen.length ? [seen.length === rest.length ? 'all' : 'some', IC.checks] : got.length ? [miss.length ? 'got part' : 'got', IC.checks] : ['sent', IC.check];
        const tip = c.type === 'dm' ? { sent: 'Enviada, ainda não chegou no aparelho da pessoa', got: 'Recebida, ainda não visualizada', all: 'Visualizada' }[cls]
          : [seen.length && `Visualizada por ${names(seen)}`, got.length && `Recebida por ${names(got)}`, miss.length && `Ainda não chegou pra ${names(miss)}`].filter(Boolean).join('\n');
        tick = `<span class="tick ${cls}" role="img" title="${esc(tip)}" aria-label="${esc(tip)}">${icon}</span>`;
      }
      return `${m.edited && !m.deleted ? '<i>editada</i>' : ''}<time title="${new Date(m.at).toLocaleString('pt-BR')}">${hour(m.at)}</time>${tick}`;
    },
    reacts: (m) => Object.entries(m.reactions).map(([e, l]) => `<button type="button" data-react="${esc(e)}" class="${l.includes(data.me) ? 'on' : ''}" title="${esc(l.map(nameOf).join(', '))}">${esc(e)} ${l.length}</button>`).join(''),
    tools: (m) => (m.deleted || m.locked ? '' : `<button type="button" class="cm-menu" data-t="menu" title="Responder, reagir, editar…" aria-label="Opções da mensagem" aria-haspopup="menu">${IC.dots}</button>`),
  };
  const dayOf = (m) => new Date(m.at).toDateString();
  const joins = (p, m) => p && !isNote(p) && p.from === m.from && dayOf(p) === dayOf(m) && Date.parse(m.at) - Date.parse(p.at) < RUN_MS && !(p.id <= newFrom && m.id > newFrom);
  function msgHtml(m, prev) {
    if (isNote(m)) return `<article class="cm sysmsg" data-id="${m.id}"><div class="bb"><span data-s="text">${slot.text(m)}</span><span class="mt" data-s="meta">${slot.meta(m)}</span></div><div class="rs" data-s="reacts">${slot.reacts(m)}</div></article>`;
    const mine = m.from === data.me;
    const link = linkOf(m);
    const cont = joins(prev, m);
    const solo = conv(m.conv).type === 'dm';
    const visual = m.files.filter((f) => kind(f) === 'image');
    const rest = m.files.filter((f) => kind(f) !== 'image');
    const q = m.quote;
    return `<article class="cm ${mine ? 'mine' : ''} ${cont ? 'cont' : ''} ${m.deleted ? 'gone' : ''} ${isSticker(m) ? 'stk' : ''}" data-id="${m.id}">
      ${mine || solo ? '' : cont ? '<span class="avgap"></span>' : `<button type="button" class="ch-who" data-who="${esc(m.from)}" title="Ver perfil e opções" aria-label="Perfil de ${esc(nameOf(m.from))}">${personAv(m.from)}</button>`}
      <div class="bw"><div class="bb">
        ${mine || solo || cont ? '' : `<b class="nm" style="color:color-mix(in srgb, ${esc(colors[m.from] || 'var(--text)')} 72%, var(--text))">${esc(nameOf(m.from))}</b>`}
        ${m.fwd ? `<span class="fwd">${IC.fwd}Encaminhada</span>` : ''}
        ${q ? `<button type="button" class="qt" data-go="${q.id}"><b>${esc(q.from === data.me ? 'Você' : nameOf(q.from))}</b><span>${previewHtml({ ...q, files: q.file ? [q.file] : [] })}</span>${q.gif && isGif(q) ? `<img src="${esc(q.gif.url)}" alt="" />` : ''}</button>` : ''}
        ${m.story ? `<button type="button" class="qt sto" data-story="${m.story.id}">${storyIn(m.story)}</button>` : ''}
        ${visual.length ? `<div class="cis ${visual.length > 1 ? 'many' : ''}">${visual.map((f) => media(f, visual.length > 1)).join('')}</div>` : ''}${rest.map((f) => media(f)).join('')}
        <div class="tl"><div data-s="text">${slot.text(m)}</div><div data-s="link" data-url="${esc(link)}">${linkInner(link)}</div><div class="mt" data-s="meta">${slot.meta(m)}</div></div>
        ${slot.tools(m)}
      </div><div class="rs" data-s="reacts">${slot.reacts(m)}</div></div>
    </article>`;
  }
  function between(p, m) {
    return (!p || dayOf(p) !== dayOf(m) ? `<div class="sepd"><span>${esc(dayName(m.at))}</span></div>` : '')
      + (newFrom && m.id > newFrom && (!p || p.id <= newFrom) && m.from !== data.me ? '<div class="sepd new"><span>Novas mensagens</span></div>' : '');
  }
  let painted = ''; // os ajustes que mudam o desenho das mensagens
  const looks = () => `${S.cfg.chat.links}|${!!BzThemes.get(S.look).light}`;
  function paint() {
    painted = S ? looks() : '';
    const c = conv();
    box.innerHTML = !c ? `<div class="ch-none"><span class="big">${IC.chat}</span>Escolha uma conversa ou uma pessoa</div>`
      : msgs.length ? msgs.map((m, i) => between(msgs[i - 1], m) + msgHtml(m, msgs[i - 1])).join('')
        : ready === cur ? `<div class="ch-none"><span class="big">${IC.chat}</span>Nenhuma mensagem ainda. Manda um oi!</div>`
          : failed ? `<div class="ch-none"><span class="big">${IC.warn}</span>${esc(failed)}<button type="button" class="small" data-again>Tentar de novo</button></div>`
            : '<div class="ch-none"><span class="spin later" role="status" aria-label="Carregando a conversa"></span></div>';
    syncPlayer();
    loadLinks();
    loadStories();
    renderDown();
  }
  // ---------- resposta a um momento: a mensagem fica, e o momento some com o tempo ----------
  const stories = new Map(); // id -> o momento, ou null se saiu do ar
  const over = (s) => Date.now() - s.at > 86400000;
  const storyOf = (s) => (over(s) ? null : stories.get(s.id));
  function storyIn(s) {
    const x = storyOf(s);
    if (x === null) return `<b>${IC.clock}Momento indisponível</b><span>Já saiu do ar</span>`;
    const pic = x && x.media && x.media.type.startsWith('image/');
    return `<b>${s.by === data.me ? 'Seu momento' : 'Momento de ' + esc(nameOf(s.by))}</b><span>${x ? esc(x.text || (pic ? 'Foto' : 'Vídeo')) : '...'}</span>${pic ? `<img src="${picOf(x.media)}" alt="" />` : ''}`;
  }
  const redrawStory = (id) => { for (const el of $$(`[data-story="${id}"]`, box)) { const m = msgs.find((x) => x.story && x.story.id === id); if (m) el.innerHTML = storyIn(m.story); } };
  async function loadStories() {
    for (const s of new Map(msgs.filter((m) => m.story && !over(m.story) && !stories.has(m.story.id)).map((m) => [m.story.id, m.story])).values()) {
      stories.set(s.id, undefined); // já pedi
      try { stories.set(s.id, await api('GET', 'stories/' + s.id)); } catch (e) { if (e.status === 404) stories.set(s.id, null); else stories.delete(s.id); }
      redrawStory(s.id);
    }
  }
  bz.on('live', (ev) => { if (ev.t === 'story' && ev.gone && stories.has(ev.gone)) { stories.set(ev.gone, null); redrawStory(ev.gone); } });
  /** Responde um momento como mensagem. Devolve true se foi. */
  async function replyStory(who, s, text) {
    if (!data) throw new Error('Abra as suas conversas uma vez neste aparelho pra poder responder');
    apply(await op('know', who));
    const id = (dmWith(who) || {}).id || (await newDm(who));
    if (!id) return false;
    await refresh();
    const sent = await op('send', id, { text, story: { id: s.id, by: who, at: s.at } });
    if (id === cur) upsert(sent);
    return true;
  }
  /** Animação de uma vez só. Dá pra desligar nos ajustes. */
  function anim(el, cls) {
    if (!el || S.cfg.chat.animations === false) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }
  const nodeOf = (id) => $(`.cm[data-id="${id}"]`, box);
  /** Mensagem nova ou mudada. Só mexe no pedaço que mudou, pra não parar um vídeo tocando. */
  function upsert(m) {
    if (m.conv !== cur) return;
    const i = msgs.findIndex((x) => x.id === m.id);
    if (i >= 0) {
      const el = nodeOf(m.id);
      const old = msgs[i];
      const end = atEnd();
      msgs[i] = m;
      if (m.deleted !== old.deleted) {
        el.outerHTML = msgHtml(m, msgs[i - 1]);
        if (end) toEnd();
        return anim(nodeOf(m.id), 'gone-in');
      }
      for (const s of ['text', 'meta', 'reacts']) {
        const html = slot[s](m);
        const box2 = $(`[data-s=${s}]`, el);
        if (box2.innerHTML !== html) box2.innerHTML = html;
      }
      const lk = $('[data-s=link]', el);
      if (lk && lk.dataset.url !== linkOf(m)) {
        lk.dataset.url = linkOf(m);
        lk.innerHTML = linkInner(lk.dataset.url);
        loadLinks();
        loadStories();
      }
      if (end) toEnd(); // a primeira reação abre uma linha embaixo do balão
      if (m.ver !== old.ver) anim($('.bb', el), 'edited');
      for (const b of el.querySelectorAll('[data-react]')) if (m.reactions[b.dataset.react].length > (old.reactions[b.dataset.react] || []).length) anim(b, 'boing');
      return;
    }
    if (newer) return;
    const last = msgs.at(-1);
    const stick = atEnd() || (m.from === data.me && !m.sched);
    if (last && last.id > m.id) {
      msgs.push(m);
      msgs.sort((a, b) => a.id - b.id);
      paint();
    } else {
      if (!last) box.innerHTML = '';
      msgs.push(m);
      box.insertAdjacentHTML('beforeend', between(last, m) + msgHtml(m, last));
      loadLinks();
      loadStories();
      anim(nodeOf(m.id), 'enter');
      if (m.quote && nodeOf(m.quote.id)) anim($('.bb', nodeOf(m.quote.id)), 'nudge'); // a respondida dá um toque
    }
    if (stick) { trim(); toEnd(); }
    renderDown();
  }
  /** Conversa aberta há muito tempo: as antigas saem da tela, e voltam ao rolar pra cima. */
  function trim() {
    if (msgs.length < 300) return;
    let i = msgs.length - 120;
    while (i < msgs.length - 60 && joins(msgs[i - 1], msgs[i])) i++; // corta entre uma pessoa e outra, pra não sumir o nome
    const first = nodeOf(msgs[i].id);
    if (!first) return;
    while (box.firstChild && box.firstChild !== first) box.firstChild.remove();
    msgs = msgs.slice(i);
    older = true;
  }
  function renderDown() {
    const c = conv();
    const show = c && msgs.length && (newer || !atEnd());
    if (show) $('#chDown').classList.remove('hidden'); else BzMotion.hide($('#chDown'));
    if (show) BzMotion.html($('#chDown'), `${IC.end}${c.unread ? plural(c.unread, 'nova', 'novas') : 'Ir pro fim'}`);
  }

  async function open(id, at) {
    if (cur && cur !== id) draft().text = $('#chText').value;
    const c = conv(id);
    if (!c) return;
    if (cur !== id) { cur = id; msgs = []; older = newer = false; ready = ''; loadDraft(); }
    if (currentTab !== 'chat') return go('/conversas/' + id);
    mark('/conversas/' + id);
    if (window.BzCall) BzCall.place();
    loading = true;
    failed = '';
    if (ready !== id) paint(); // some com a conversa anterior enquanto esta carrega
    renderList(); renderHead(); renderTyping(); renderLater();
    try {
      const p = await op('page', id, at ? '?around=' + at : '');
      if (cur !== id) return;
      ({ older, newer } = p);
      msgs = p.items;
      ready = id;
      newFrom = c.unread ? c.reads[data.me] || 0 : 0;
      if (c.unread && !newFrom) newFrom = 0.5; // nunca abriu: tudo é novo
      paint();
      if (S.cfg.chat.animations !== false) BzMotion.swap(box, { y: 0, ms: 180 });
      const line = $('.sepd.new', box);
      if (at) flash(at);
      else if (line) line.scrollIntoView({ block: 'start' });
      else toEnd();
      renderDown();
      markRead();
      if (matchMedia('(hover: hover)').matches) ta.focus(); // no celular o teclado cobriria a conversa
    } catch (e) {
      if (cur === id && ready !== id) { failed = e.message; paint(); } else oops(e);
    } finally { if (cur === id) loading = false; }
  }
  function flash(id) {
    const el = nodeOf(id);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  async function more(dir) {
    if (loading || !msgs.length) return;
    loading = true;
    const id = cur;
    try {
      const p = await op('page', id, `?${dir}=${dir === 'before' ? msgs[0].id : msgs.at(-1).id}`);
      if (cur !== id) return;
      const h = box.scrollHeight;
      const top = box.scrollTop;
      if (dir === 'before') { msgs = [...p.items, ...msgs]; older = p.older; }
      else { msgs = [...msgs, ...p.items]; newer = p.newer; }
      paint();
      box.scrollTop = dir === 'before' ? top + box.scrollHeight - h : top;
    } catch (e) { oops(e); } finally { loading = false; }
  }
  box.addEventListener('scroll', () => {
    if (!cur) return;
    if (older && box.scrollTop < 120) more('before');
    else if (newer && atEnd()) more('after');
    renderDown();
    markRead();
  }, { passive: true });
  // foto e vídeo só ganham tamanho depois de carregar
  let stuck = true;
  box.addEventListener('scroll', () => { stuck = atEnd(); }, { passive: true });
  // o campo cresceu, apareceu anexo ou resposta: a conversa encolhe, mas quem estava no fim continua vendo o fim
  new ResizeObserver(() => { if (stuck && !newer) toEnd(); lookDown(); }).observe(box);
  /** Dá pra chegar no fim sem rolar: a chamada fechou, uma mensagem sumiu, uma foto carregou. O botão confere em toda mudança. */
  let looking = 0;
  function lookDown() {
    looking ||= requestAnimationFrame(() => {
      looking = 0;
      if (!cur || !box.clientHeight) return;
      if (newer && atEnd()) more('after');
      renderDown();
    });
  }
  new MutationObserver(lookDown).observe(box, { childList: true, subtree: true });
  for (const ev of ['load', 'loadedmetadata']) box.addEventListener(ev, () => { if (stuck && !newer) toEnd(); lookDown(); }, true);
  // formato que o app não sabe abrir (ex.: vídeo HEVC de iPhone): vira arquivo pra baixar
  box.addEventListener('error', (e) => {
    const f = e.target.dataset && e.target.dataset.f && msgs.flatMap((m) => m.files).find((x) => x.id === e.target.dataset.f);
    if (f) (e.target.closest('.ci') || e.target).outerHTML = fileRow(f);
  }, true);
  $('#chDown').onclick = () => (newer ? open(cur) : toEnd());

  function markRead() {
    const c = conv();
    if (!c || !c.unread || newer || currentTab !== 'chat' || !document.hasFocus() || !atEnd() || !msgs.length) return;
    c.unread = c.mentions = 0;
    c.reads[data.me] = msgs.at(-1).id;
    op('read', c.id, msgs.at(-1).id).catch(() => {});
    renderList(); badge(); renderDown();
  }
  window.addEventListener('focus', markRead);

  // ---------- tempo real ----------
  function onEvent(ev) {
    if (ev.t === 'closed') { live = false; return; }
    if (ev.t === 'out') { live = false; data = null; msgs = []; cur = null; paint(); renderHead(); return void connect(); }
    if (!data) { if (ev.t === 'open') live = true; return; }
    if (ev.t === 'open') { live = true; return void resync().catch(() => {}); } // pega o que chegou enquanto estava sem conexão
    if (ev.t === 'over') return apply(ev.over);
    if (ev.t === 'vouched') return ev.by === data.me ? undefined : BzApp.toast({ title: 'Chave nova confirmada', body: `${nameOf(ev.by)} confirmou a chave nova de ${nameOf(ev.dev)}. As conversas com essa pessoa voltaram.` });
    if (ev.t === 'people') {
      data.people = ev.people;
      people = Object.fromEntries(ev.people.map((p) => [p.id, p]));
      colors = BzProfile.colors(ev.people);
      renderList(); renderHead();
      return;
    }
    if (ev.t === 'progress') return saveChip(`Cifrando e enviando ${ev.name}… ${ev.pct}%`, 'busy', 60000);
    if (ev.t === 'signal') return BzCall.onSignal(ev);
    const c = conv(ev.conv || (ev.m && ev.m.conv));
    if (!c) return void refresh().catch(() => {});
    if (ev.t === 'call-alone') return BzCall.alone(c.id);
    if (ev.t === 'call') {
      c.call = ev.call;
      if (c.id === cur) renderHead();
      return BzCall.onState(c.id, ev.call, true);
    }
    if (ev.t === 'gone') {
      if (c.id === cur && msgs.some((m) => ev.ids.includes(m.id) || (m.quote && ev.ids.includes(m.quote.id)))) {
        const [end, top] = [atEnd(), box.scrollTop];
        msgs = msgs.filter((m) => !ev.ids.includes(m.id)).map((m) => (m.quote && ev.ids.includes(m.quote.id) ? { ...m, quote: null } : m));
        const d = draft();
        if (d.reply && ev.ids.includes(d.reply.id)) { d.reply = null; renderCtx(); }
        paint();
        if (end) toEnd(); else box.scrollTop = top;
      }
      return void refresh().catch(() => {});
    }
    if (ev.t === 'typing') {
      if (ev.dev === data.me) return;
      (typing[c.id] ||= {})[ev.dev] = Date.now() + 5000;
      return renderTyping();
    }
    if (ev.t === 'read' || ev.t === 'got') {
      const upTo = ev.t === 'read' ? c.reads : c.got;
      upTo[ev.dev] = Math.max(upTo[ev.dev] || 0, ev.id);
      if (ev.t === 'read' && ev.dev === data.me && c.unread) return void refresh().catch(() => {});
      if (c.id === cur) ticksSoon();
      return;
    }
    const m = ev.m;
    if (ev.t === 'upd') {
      const at = (c.pins || []).findIndex((x) => x.id === m.id);
      if (at >= 0) { if (m.deleted) c.pins.splice(at, 1); else c.pins[at] = m; renderPin(); }
      if (c.last && c.last.id === m.id) c.last = m;
      upsert(m);
      if (m.deleted && c.unread) return void refresh().catch(() => {});
      return renderList();
    }
    if (c.last && c.last.id >= m.id) return upsert(m); // já veio na resposta do envio
    c.last = m;
    if (m.sys) { upsert(m); return renderList(); } // entrou, saiu, administrador: aparece, mas não avisa nem conta como nova
    if (!m.sched) c.reads[m.from] = m.id; // agendada sai sozinha: não quer dizer que a pessoa leu a conversa
    if (typing[c.id]) { delete typing[c.id][m.from]; renderTyping(); }
    const forMe = m.mentions.includes(data.me);
    if (m.from === data.me) {
      if (!m.sched) c.unread = c.mentions = 0;
    } else {
      c.unread++;
      if (forMe) c.mentions++;
    }
    upsert(m);
    markRead();
    renderList(); badge(); renderDown();
    if (m.from !== data.me && c.unread && (forMe || !isQuiet(c)) && wants('chats', people[m.from]) && !(currentTab === 'chat' && cur === c.id && document.hasFocus())) {
      if (!m.call) BzSounds.play('msg');
      bz.chatNotify({ title: `${nameOf(m.from)}${c.type === 'dm' ? '' : ' em ' + c.name}`, body: preview(m), conv: c.id, silent: BzSounds.enabled('msg') });
    }
  }
  bz.on('chat-ev', onEvent);
  function renderTyping() {
    const now = Date.now();
    const list = Object.entries(typing[cur] || {}).filter(([, t]) => t > now).map(([d]) => nameOf(d).split(' ')[0]);
    const dots = S.cfg.chat.animations === false ? '…' : '<i class="dots" aria-hidden="true"><b></b><b></b><b></b></i>';
    BzMotion.html($('#chTyping'), list.length ? `${esc(list.join(', '))} ${list.length > 1 ? 'estão' : 'está'} digitando${dots}` : '');
  }
  setInterval(renderTyping, 2000);

  // ---------- cliques nas mensagens ----------
  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-again]')) return open(cur);
    const save = e.target.closest('[data-save]');
    if (save) return download(save.dataset.save, save.dataset.name);
    const img = e.target.closest('[data-img]');
    if (img) return viewImage(img.dataset.img, img.dataset.name);
    const face = e.target.closest('[data-who]');
    if (face) return showPerson(face.dataset.who);
    const sto = e.target.closest('[data-story]');
    if (sto) { const x = stories.get(Number(sto.dataset.story)); return x ? BzMoments.watch(x.by.handle, null, 0, x.id) : undefined; }
    const go = e.target.closest('[data-go]');
    if (go) return nodeOf(go.dataset.go) ? flash(go.dataset.go) : open(cur, Number(go.dataset.go));
    const art = e.target.closest('.cm');
    const m = art && msgs.find((x) => x.id === Number(art.dataset.id));
    if (!m) return;
    const r = e.target.closest('[data-react]');
    if (r) return react(m.id, r.dataset.react);
    const t = e.target.closest('[data-t=menu]');
    if (t) { const r2 = t.getBoundingClientRect(); const mine = m.from === data.me; msgMenu(m, mine ? r2.right : r2.left, r2.bottom + 4, mine); }
  });
  box.addEventListener('contextmenu', (e) => {
    const art = e.target.closest('.cm');
    const m = art && msgs.find((x) => x.id === Number(art.dataset.id));
    if (!m || m.deleted || m.locked || isNote(m)) return;
    e.preventDefault();
    if (finger) return; // no dedo, quem abre é o segurar, logo abaixo
    msgMenu(m, e.clientX, e.clientY);
  });
  // No dedo: segurar a mensagem abre as opções, e arrastar pro lado contrário de onde ela começa responde.
  const HOLD_MS = 380;
  const PULL = 52; // quanto arrastar pra valer
  let finger = null;
  function letGo() {
    if (!finger) return;
    const { art, icon, timer } = finger;
    clearTimeout(timer);
    art.classList.remove('pulling', 'held');
    art.style.transform = '';
    if (icon) setTimeout(() => icon.remove(), 200);
    finger = null;
  }
  box.addEventListener('touchstart', (e) => {
    letGo();
    const art = e.target.closest('.cm');
    const m = art && msgs.find((x) => x.id === Number(art.dataset.id));
    if (e.touches.length > 1 || !m || m.deleted || m.locked || isNote(m) || e.target.closest('input, video')) return;
    const t = e.touches[0];
    const way = m.from === data.me ? -1 : 1;
    finger = { m, art, way, x: t.clientX, y: t.clientY, d: 0, mode: '', icon: null };
    finger.timer = setTimeout(() => {
      finger.mode = 'held';
      art.classList.add('held');
      if (navigator.vibrate) navigator.vibrate(12);
      const r = $('.bb', art).getBoundingClientRect();
      msgMenu(m, way < 0 ? r.right : r.left, r.bottom + 6, way < 0, true);
    }, HOLD_MS);
  }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!finger) return;
    const t = e.touches[0];
    const dx = (t.clientX - finger.x) * finger.way;
    if (!finger.mode) {
      const dy = Math.abs(t.clientY - finger.y);
      if (Math.max(Math.abs(dx), dy) < 10) return;
      if (dy > Math.abs(dx) || dx < 0) return letGo(); // está rolando a conversa
      clearTimeout(finger.timer);
      finger.mode = 'pull';
      finger.art.classList.add('pulling');
      finger.art.insertAdjacentHTML('beforeend', `<i class="cm-pull" aria-hidden="true">${IC.reply}</i>`);
      finger.icon = finger.art.lastElementChild;
    }
    if (e.cancelable) e.preventDefault();
    if (finger.mode !== 'pull') return;
    const was = finger.d >= PULL;
    finger.d = Math.max(0, dx - 10);
    const on = finger.d >= PULL;
    if (on && !was && navigator.vibrate) navigator.vibrate(10);
    finger.icon.classList.toggle('on', on);
    finger.art.style.transform = `translateX(${finger.way * Math.min(finger.d, PULL + (finger.d - PULL) * .2)}px)`;
  }, { passive: false });
  box.addEventListener('touchend', (e) => {
    if (!finger) return;
    const { m, mode, d } = finger;
    if (mode && e.cancelable) e.preventDefault(); // soltar não conta como toque no que está embaixo
    letGo();
    if (mode === 'pull' && d >= PULL) reply(m);
  });
  box.addEventListener('touchcancel', letGo);
  box.addEventListener('dblclick', (e) => {
    const art = e.target.closest('.cm');
    const m = art && !e.target.closest('button, a, video, input') && !e.target.closest('.bw') && msgs.find((x) => x.id === Number(art.dataset.id));
    if (m && !m.deleted && !m.locked && !isNote(m)) reply(m); // dois cliques ao lado da mensagem respondem
  });
  function reply(m) {
    const d = draft();
    if (d.edit) cancelCtx();
    d.reply = m;
    renderCtx();
    ta.focus();
  }
  async function act(what, m) {
    if (what === 'copy') { await navigator.clipboard.writeText(m.text); return saveChip('Copiado'); }
    if (what === 'reply') return reply(m);
    if (what === 'facts') return showFacts(m);
    if (what === 'fwd') return forward(m);
    if (what === 'pin') return pin(m.id, !pinned(m.id));
    if (what === 'edit') return startEdit(m);
    if (what === 'save') { for (const f of m.files) await download(f.id, f.name); return; }
    if (what === 'del' && await ask({ title: 'Apagar mensagem?', text: 'Ela some pra todo mundo da conversa e não dá pra desfazer.', items: [preview(m).slice(0, 120)], action: 'Apagar' })) {
      try { upsert(await op('del', m.id)); } catch (err) { oops(err); }
    }
  }
  async function react(id, emoji) {
    const m = msgs.find((x) => x.id === id);
    if (!m || !(m.reactions[emoji] || []).includes(data.me)) countUse(emoji);
    try { upsert(await op('react', id, cur, emoji)); } catch (e) { oops(e); }
  }
  async function download(id, name) {
    const r = await bz.chatSave({ id, name });
    if (r.ok) saveChip('Arquivo salvo');
    else if (!r.canceled) saveChip(r.error, 'err', 5000);
  }
  // ---------- foto grande, com zoom ----------
  const view = { s: 1, x: 0, y: 0 };
  const stage = $('#chStage');
  const pic = $('#chViewImg');
  const zoomOf = () => stage.currentCSSZoom || 1; // o tamanho do texto do app também amplia as medidas
  function drawView() {
    const limit = (img, area) => Math.max(0, (img * view.s - area) / 2); // não deixa a foto sair da tela
    const [mx, my] = [limit(pic.offsetWidth, stage.clientWidth), limit(pic.offsetHeight, stage.clientHeight)];
    view.x = Math.min(mx, Math.max(-mx, view.x));
    view.y = Math.min(my, Math.max(-my, view.y));
    pic.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.s})`;
    stage.classList.toggle('zoomed', view.s > 1);
    $('#chZoomN').textContent = Math.round(view.s * 100) + '%';
  }
  /** Aproxima no ponto do mouse; sem ponto, no meio. */
  function zoomView(to, cx, cy) {
    to = Math.min(8, Math.max(1, to));
    const r = stage.getBoundingClientRect();
    const z = zoomOf();
    const px = cx === undefined ? 0 : (cx - r.left - r.width / 2) / z;
    const py = cy === undefined ? 0 : (cy - r.top - r.height / 2) / z;
    view.x = px - ((px - view.x) * to) / view.s;
    view.y = py - ((py - view.y) * to) / view.s;
    view.s = to;
    drawView();
  }
  function viewImage(id, name) {
    pic.src = fileUrl(id);
    $('#chViewName').textContent = name;
    $('#chViewSave').onclick = () => download(id, name);
    Object.assign(view, { s: 1, x: 0, y: 0 });
    $('#chView').showModal();
    drawView();
  }
  $('#chViewX').onclick = () => $('#chView').close();
  $('#chZoomIn').onclick = () => zoomView(view.s * 1.4);
  $('#chZoomOut').onclick = () => zoomView(view.s / 1.4);
  $('#chZoomN').onclick = () => zoomView(1);
  // sem o stop, Ctrl + rodinha mudaria também o tamanho do texto do app
  $('#chView').addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); zoomView(view.s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); }, { passive: false });
  $('#chView').addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) { view.x += step[0]; view.y += step[1]; drawView(); }
    else if (e.key === '+' || e.key === '=') zoomView(view.s * 1.4);
    else if (e.key === '-') zoomView(view.s / 1.4);
    else if (e.key === '0') zoomView(1);
    else return;
    e.preventDefault();
  });
  let grab = null; // { x, y, moved }
  stage.addEventListener('pointerdown', (e) => { if (e.button) return; grab = { x: e.clientX, y: e.clientY, moved: false }; try { stage.setPointerCapture(e.pointerId); } catch {} });
  stage.addEventListener('pointermove', (e) => {
    if (!grab) return;
    const [dx, dy] = [e.clientX - grab.x, e.clientY - grab.y];
    if (!grab.moved && Math.hypot(dx, dy) < 4) return;
    view.x += dx / zoomOf();
    view.y += dy / zoomOf();
    grab = { x: e.clientX, y: e.clientY, moved: true };
    drawView();
  });
  stage.addEventListener('pointerup', (e) => {
    const g = grab;
    grab = null;
    if (!g || g.moved) return;
    // clique na foto aproxima ou volta; fora dela fecha
    const r = pic.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return $('#chView').close();
    zoomView(view.s > 1 ? 1 : 2.5, e.clientX, e.clientY);
  });
  stage.addEventListener('pointercancel', () => { grab = null; });

  // ---------- menu da mensagem: reações rápidas e ações ----------
  const pop = $('#chReact');
  const anchor = document.createElement('button'); // o painel de emojis abre em volta dele
  anchor.className = 'ch-anchor';
  anchor.tabIndex = -1;
  document.body.append(anchor);
  let menuFor = null;
  let uses = {};
  try { uses = JSON.parse(localStorage.getItem('bz.reactions')) || {}; } catch {}
  function countUse(emoji) {
    uses[emoji] = (uses[emoji] || 0) + 1;
    localStorage.setItem('bz.reactions', JSON.stringify(uses));
  }
  /** As mais usadas primeiro; o que faltar vem das prontas. */
  const quick = () => [...new Set([...Object.keys(uses).sort((a, b) => uses[b] - uses[a]), ...QUICK])].slice(0, QUICK.length);
  BzEmojis.attach(anchor, (e) => e && menuFor && react(menuFor.id, e));
  function msgMenu(m, x, y, right, held) {
    menuFor = m;
    pop.popover = held ? 'manual' : 'auto'; // segurando: no automático, tirar o dedo já fecharia
    const mine = (e) => (m.reactions[e] || []).includes(data.me);
    const item = (t, icon, label, cls = '') => `<button type="button" role="menuitem" class="mi ${cls}" data-t="${t}">${icon}${label}</button>`;
    pop.innerHTML = `<div class="qr">${quick().map((e) => `<button type="button" data-q="${esc(e)}" class="${mine(e) ? 'on' : ''}" title="Reagir com ${esc(e)}">${esc(e)}</button>`).join('')}<button type="button" data-q="" title="Escolher outro emoji" aria-label="Escolher outro emoji"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div>
      ${item('reply', IC.reply, 'Responder')}${m.warn ? '' : item('fwd', IC.fwd, 'Encaminhar')}${can(conv(m.conv), 'pin') ? item('pin', IC.pin, pinned(m.id) ? 'Desafixar' : 'Fixar no topo') : ''}${m.text ? item('copy', IC.copy, 'Copiar texto') : ''}${m.files.length ? item('save', IC.down, m.files.length > 1 ? 'Baixar arquivos' : 'Baixar arquivo') : ''}${m.from === data.me && conv(m.conv).type !== 'dm' ? item('facts', IC.info, 'Dados da mensagem') : ''}${m.from === data.me ? (m.gif || isSticker(m) ? '' : item('edit', IC.edit, 'Editar')) + item('del', IC.trash, 'Apagar pra todos', 'bad') : ''}`;
    pop.showPopover();
    const zoom = pop.currentCSSZoom || 1;
    const p = { width: pop.offsetWidth * zoom, height: pop.offsetHeight * zoom }; // o tamanho final: na entrada ele ainda está crescendo
    const left = Math.max(8, Math.min(right ? x - p.width : x, document.documentElement.clientWidth - p.width - 8)) / zoom;
    const top = Math.max(8, Math.min(y, innerHeight - p.height - 8)) / zoom;
    for (const el of [pop, anchor]) { el.style.left = left + 'px'; el.style.top = top + 'px'; }
  }
  const popOff = () => { if (pop.popover === 'manual' && pop.matches(':popover-open')) pop.hidePopover(); };
  document.addEventListener('pointerdown', (e) => { if (!pop.contains(e.target)) popOff(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') popOff(); });
  window.addEventListener('popstate', popOff);
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    pop.hidePopover();
    if (b.dataset.t) return act(b.dataset.t, menuFor);
    if (b.dataset.q) react(menuFor.id, b.dataset.q);
    else anchor.click();
  });


  // ---------- áudio: um tocador só, assim nada para quando a tela redesenha ----------
  const player = new Audio();
  let playing = null; // id do arquivo
  const total = (el) => (Number.isFinite(player.duration) && player.duration) || Number(el.dataset.dur) || 0;
  function syncPlayer() {
    document.querySelectorAll('.ca').forEach((el) => {
      const on = el.dataset.a === playing;
      $('.pp', el).innerHTML = on && !player.paused ? IC.pause : IC.play;
      $('.pp', el).setAttribute('aria-label', on && !player.paused ? 'Pausar' : 'Tocar');
      $('.sp', el).textContent = player.playbackRate + 'x';
      const t = on ? total(el) : Number(el.dataset.dur);
      $('input', el).value = on && t ? (player.currentTime / t) * 1000 : 0;
      $('small', el).textContent = on ? `${clock(player.currentTime)}${t ? ' / ' + clock(t) : ''}` : t ? clock(t) : '';
    });
  }
  function playFile(id, from) {
    if (playing !== id) {
      const rate = player.playbackRate;
      playing = id;
      player.src = fileUrl(id);
      player.playbackRate = player.defaultPlaybackRate = rate;
    }
    if (from !== undefined) player.currentTime = from;
    return player.play().catch((e) => { if (e.name !== 'AbortError') saveChip('Não consegui tocar esse áudio', 'err', 4000); });
  }
  for (const ev of ['play', 'pause', 'timeupdate', 'ratechange', 'durationchange']) player.addEventListener(ev, syncPlayer);
  player.addEventListener('ended', () => {
    const id = playing;
    playing = null;
    syncPlayer();
    // emenda no próximo áudio da mesma pessoa, como num áudio dividido em dois
    const i = msgs.findIndex((m) => m.files.some((f) => f.id === id));
    const n = i >= 0 && msgs[i + 1];
    if (n && n.from === msgs[i].from && n.files[0] && n.files[0].voice) playFile(n.files[0].id);
  });
  box.addEventListener('click', (e) => {
    const el = e.target.closest('.ca');
    if (!el) return;
    if (e.target.closest('.sp')) { player.playbackRate = player.defaultPlaybackRate = { 1: 1.5, 1.5: 2, 2: 1 }[player.playbackRate] || 1; syncPlayer(); }
    if (e.target.closest('.pp')) { if (playing === el.dataset.a && !player.paused) player.pause(); else playFile(el.dataset.a); }
  });
  box.addEventListener('change', (e) => {
    const el = e.target.matches('.ca input') && e.target.closest('.ca');
    if (el && (playing === el.dataset.a ? total(el) : Number(el.dataset.dur))) playFile(el.dataset.a, (e.target.value / 1000) * (playing === el.dataset.a ? total(el) : Number(el.dataset.dur)));
  });

  // ---------- escrever ----------
  const ta = $('#chText');
  function loadDraft() {
    ta.value = draft().text; // a altura acompanha o texto pelo CSS (field-sizing)
    renderCtx(); renderAtts(); $('#chSug').classList.add('hidden');
  }
  function renderCtx() {
    const d = draft();
    const m = d.edit || d.reply;
    if (m) $('#chCtx').classList.remove('hidden'); else BzMotion.hide($('#chCtx'));
    if (m) $('#chCtx').innerHTML = `<div><b>${d.edit ? 'Editando' : 'Respondendo ' + esc(m.from === data.me ? 'você' : nameOf(m.from))}</b><span>${previewHtml(m)}</span></div><button type="button" class="ch-ib" title="Cancelar (Esc)" aria-label="Cancelar">${IC.x}</button>`;
  }
  function cancelCtx() {
    const d = draft();
    if (d.edit) { ta.value = d.text = d.kept || ''; }
    d.edit = d.reply = null;
    renderCtx();
  }
  $('#chCtx').addEventListener('click', (e) => { if (e.target.closest('button')) cancelCtx(); });
  function startEdit(m) {
    const d = draft();
    if (!d.edit) d.kept = ta.value;
    Object.assign(d, { edit: m, reply: null });
    ta.value = m.text;
    renderCtx();
    ta.focus();
  }

  let attN = 0;
  const renderAtts = () => BzMotion.flip([$('#chAtts')], putAtts);
  function putAtts() {
    const list = draft().files;
    $('#chAtts').classList.toggle('hidden', !list.length);
    $('#chAtts').innerHTML = list.map((a, i) => `<div class="at" data-k="${a.k ||= ++attN}">${kind(a) === 'image' ? `<img src="${a.url}" alt="" />` : `<i>${fileIcon(a)}</i>`}<span><b title="${esc(a.file.name)}">${esc(a.file.name)}</b><small>${bytes(a.file.size)}</small></span><button type="button" data-rm="${i}" title="Tirar" aria-label="Tirar">${IC.x}</button></div>`).join('');
  }
  $('#chAtts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    const [a] = draft().files.splice(Number(b.dataset.rm), 1);
    if (a.url) URL.revokeObjectURL(a.url);
    renderAtts();
  });
  /** Tamanho da imagem e duração do áudio, pra tela não pular quando carregar. */
  async function measure(a) {
    try {
      if (kind(a) === 'image') {
        const b = await createImageBitmap(a.file);
        a.w = b.width; a.h = b.height;
        b.close();
      } else if (kind(a) === 'audio' && !a.dur) {
        const u = URL.createObjectURL(a.file);
        const el = new Audio(u);
        await new Promise((r) => { el.onloadedmetadata = el.onerror = r; setTimeout(r, 3000); });
        if (Number.isFinite(el.duration)) a.dur = el.duration;
        URL.revokeObjectURL(u);
      }
    } catch {} // formato desconhecido: vai sem a medida
  }
  function attach(files) {
    if (!cur || !can(conv(), 'post')) return;
    const d = draft();
    if (d.edit) return saveChip('Termine a edição antes de anexar', 'err', 3000);
    for (const file of files) {
      if (d.files.length >= 20) { saveChip('Máximo de 20 anexos por mensagem', 'err', 4000); break; }
      if (file.size > data.maxFile) { saveChip(`${file.name} passa do limite de ${bytes(data.maxFile)}`, 'err', 5000); continue; }
      if (!file.size) { saveChip(`${file.name} está vazio (pasta não dá pra anexar)`, 'err', 5000); continue; }
      const a = { file, type: file.type || '' };
      if (kind(a) === 'image') a.url = URL.createObjectURL(file);
      a.ready = measure(a);
      d.files.push(a);
    }
    renderAtts();
    ta.focus();
  }
  $('#chClip').onclick = () => $('#chFile').click();
  $('#chFile').onchange = (e) => { attach([...e.target.files]); e.target.value = ''; };
  ta.addEventListener('paste', (e) => {
    const files = [...e.clipboardData.files];
    if (!files.length || e.clipboardData.getData('text/plain')) return; // Excel e Word mandam texto e imagem: vale o texto
    e.preventDefault();
    attach(files);
  });
  // soltar arquivo fora do lugar faria a janela abrir o arquivo no lugar do app
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  // imagem arrastada de dentro do próprio app também chega como arquivo: essa não vira anexo
  let inside = false;
  window.addEventListener('dragstart', () => { inside = true; }, true);
  window.addEventListener('dragend', () => { inside = false; }, true);
  let leaving = null;
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (currentTab !== 'chat' || !cur || inside) { e.dataTransfer.dropEffect = 'none'; return; }
    $('#chDrop').classList.add('on');
    clearTimeout(leaving);
    leaving = setTimeout(() => $('#chDrop').classList.remove('on'), 200);
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    $('#chDrop').classList.remove('on');
    if (inside) { inside = false; return; }
    if (currentTab === 'chat') attach([...e.dataTransfer.files]);
  });

  const mentionsIn = (text, c) => c.members.filter((id) => id !== data.me && (/(^|[\s(])@todos(?![\p{L}\p{N}])/u.test(text) || text.includes('@' + nameOf(id))));
  let queue = Promise.resolve(); // uma de cada vez, na ordem em que a pessoa mandou
  async function deliver(id, d) {
    try {
      const files = [];
      for (const a of d.files) {
        await a.ready;
        files.push({ blob: a.file, name: a.file.name, size: a.file.size, type: a.type, w: a.w, h: a.h, dur: a.dur, voice: a.voice, sticker: a.sticker });
      }
      const m = await op('send', id, { text: d.text, files, reply: d.reply && d.reply.id, mentions: mentionsIn(d.text, conv(id)), call: d.call, gif: d.gif, when: d.when });
      if (d.when) {
        for (const a of d.files) if (a.url) URL.revokeObjectURL(a.url);
        saveChip(`Agendada pra ${whenText(d.when)}`, '', 3500);
        return void refresh().catch(() => {});
      }
      if (files.some((f) => !f.sticker)) saveChip('Enviado'); // sticker vai sem aviso, como texto
      for (const a of d.files) if (a.url) URL.revokeObjectURL(a.url);
      onEvent({ t: 'msg', m });
    } catch (e) {
      if (d.gif || d.sticker) return saveChip(`O ${d.gif ? 'GIF' : 'sticker'} não foi: ${e.message}`, 'err', 6000);
      // volta tudo pro campo, sem perder o que já estiver sendo escrito
      const n = draft(id);
      if (id === cur && !n.edit) n.text = ta.value;
      const slotText = n.edit ? 'kept' : 'text';
      n[slotText] = [d.text, n[slotText]].filter(Boolean).join('\n');
      n.files = [...d.files, ...n.files];
      n.reply ||= n.edit ? null : d.reply;
      if (id === cur) { if (!n.edit) ta.value = n.text; renderCtx(); renderAtts(); }
      saveChip(`${d.when ? 'Não agendou' : 'Não enviou'}: ${e.message}`, 'err', 6000);
    }
  }
  /** Com `when`, agenda em vez de enviar. */
  async function submit(when) {
    const d = draft();
    const text = ta.value.trim();
    if (!cur) return;
    if (d.edit) {
      if (!text && !d.edit.files.length) return saveChip('Pra apagar a mensagem, use a lixeira', 'err', 3000);
      try {
        const m = await op('edit', d.edit.id, d.edit.conv, { text, mentions: mentionsIn(text, conv(d.edit.conv)) });
        onEvent({ t: 'upd', m });
        cancelCtx();
      } catch (e) { oops(e); }
      return;
    }
    if (!text && !d.files.length) return;
    const id = cur;
    const out = { text, files: d.files, reply: d.reply, when };
    drafts[id] = null;
    loadDraft();
    queue = queue.then(() => deliver(id, out));
    if (when) return;
    BzSounds.play('sent');
    anim($('#chSend'), 'fly');
  }
  $('#chForm').addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  let lastTyping = 0;
  ta.addEventListener('input', () => {
    suggest();
    if (!ta.value.trim() || draft().edit || Date.now() - lastTyping < 3000) return;
    lastTyping = Date.now();
    op('typing', cur).catch(() => {});
  });
  ta.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const sug = !$('#chSug').classList.contains('hidden');
    if (sug && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
      e.preventDefault();
      const all = [...$('#chSug').children];
      const i = all.findIndex((b) => b.classList.contains('on'));
      if (e.key === 'Escape') return $('#chSug').classList.add('hidden');
      if (e.key === 'Enter' || e.key === 'Tab') return pickMention(all[i].dataset.m);
      all[i].classList.remove('on');
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].classList.add('on');
      return;
    }
    if (e.key === 'Enter' && (e.ctrlKey || (!e.shiftKey && S.cfg.chat.enterSends !== false && matchMedia('(hover: hover)').matches))) { e.preventDefault(); return submit(); }
    if (e.key === 'Escape') return cancelCtx();
    if (e.key === 'ArrowUp' && !ta.value) {
      const m = [...msgs].reverse().find((x) => x.from === data.me && !x.deleted && !isNote(x) && !x.gif && x.text);
      if (m) { e.preventDefault(); startEdit(m); }
    }
  });
  function insert(text, from = ta.selectionStart) {
    ta.setRangeText(text, from, ta.selectionEnd, 'end');
    ta.focus();
  }
  // fica aberto pra pôr quantos quiser; ao fechar, volta pro texto (se a pessoa não clicou em outro campo)
  BzEmojis.attach($('#chEmoji'), (e) => ta.setRangeText(e, ta.selectionStart, ta.selectionEnd, 'end'), {
    keep: true,
    onClose: () => { if (!document.activeElement || document.activeElement === document.body || document.activeElement === $('#chEmoji')) ta.focus(); },
  });

  // ---------- GIFs e stickers ----------
  const gif = { tab: localStorage.getItem('bz.gifTab') === 'stk' ? 'stk' : 'gif', pop: $('#gifPop'), list: $('#gifList'), q: $('#gifQ'), items: [], page: 0, next: false, run: null, timer: null, cols: [0, 0] };
  const gifNote = (html) => { gif.list.innerHTML = `<div class="muted gif-note">${html}</div>`; };
  async function loadGifs(first) {
    if (first) { Object.assign(gif, { items: [], page: 0, next: true, run: null, cols: [0, 0] }); gifNote('Procurando…'); }
    if (gif.run || !gif.next || !gif.pop.matches(':popover-open')) return; // esvaziar a lista ao fechar também conta como rolagem
    const run = (gif.run = {}); // digitou outra coisa: larga esta
    const q = gif.q.value.trim();
    try {
      const r = await op('gifs', q, gif.page + 1);
      if (gif.run !== run) return;
      if (first) {
        if (!r.items.length) { gif.next = false; return gifNote('Nenhum GIF com isso. Tenta outra palavra'); }
        gif.list.innerHTML = '<div class="gif-cols"><div></div><div></div></div>';
        gif.list.scrollTop = 0;
      }
      gif.page++;
      gif.next = r.next;
      const cols = gif.list.querySelectorAll('.gif-cols > div');
      for (const g of r.items) {
        const n = gif.cols[0] <= gif.cols[1] ? 0 : 1; // na ordem que vieram, sempre na coluna mais curta
        gif.cols[n] += g.h / g.w;
        cols[n].insertAdjacentHTML('beforeend', `<button type="button" data-gif="${gif.items.push({ ...g, q }) - 1}" title="${esc(g.title || 'GIF')}" aria-label="Enviar GIF ${esc(g.title)}" style="aspect-ratio:${g.w}/${g.h}"><img src="${esc(g.thumb)}" alt="" loading="lazy"></button>`);
      }
    } catch (e) {
      if (gif.run !== run) return;
      gif.next = false;
      if (first) gifNote(esc(e.message)); else oops(e);
    } finally { if (gif.run === run) gif.run = null; }
  }
  function openGifs() {
    if (!data) return;
    BzEmojis.place(gif.pop, $('#chGif'));
    showTab(gif.tab);
  }
  function showTab(tab) {
    clearTimeout(gif.timer);
    gif.tab = tab;
    localStorage.setItem('bz.gifTab', tab);
    gif.q.value = '';
    gif.run = null;
    gif.next = false;
    for (const b of $('#gifTabs').children) { b.classList.toggle('on', b.dataset.gt === tab); b.setAttribute('aria-pressed', b.dataset.gt === tab); }
    const own = tab === 'stk';
    const on = own || S.me.gifs;
    gif.q.placeholder = own ? 'Buscar sticker' : 'Buscar no KLIPY';
    gif.q.disabled = !on;
    $('#gifBy').classList.toggle('off', own);
    if (own) drawStickers();
    else if (on) loadGifs(true);
    else gifNote(noGifs());
    if (on && matchMedia('(hover: hover)').matches) gif.q.focus();
  }
  $('#gifTabs').onclick = (e) => { const b = e.target.closest('[data-gt]'); if (b) showTab(b.dataset.gt); };
  /** Os do grupo aberto vêm primeiro. Os dos outros grupos também valem aqui. */
  function drawStickers() {
    const words = BzEmojis.fold(gif.q.value).split(/\s+/).filter(Boolean);
    const here = conv();
    const groups = data.convs.filter((c) => c.type === 'group').sort((a, b) => (b === here) - (a === here) || titleOf(a).localeCompare(titleOf(b)));
    const html = groups.map((c) => {
      const l = c.stickers.filter((x) => words.every((w) => BzEmojis.fold(x.name).includes(w)));
      const add = c === here && !words.length && canAddTo(c);
      return l.length || add ? `<h4>${esc(titleOf(c))}</h4><div class="stks">${l.map((x) => `<button type="button" data-stk="${esc(x.id)}" data-in="${esc(c.id)}" title="${esc(x.name || 'Sticker')}" aria-label="Enviar o sticker ${esc(x.name)}">${stickerImg(x)}</button>`).join('')}${add ? `<button type="button" class="add" data-stkadd title="Adicionar stickers" aria-label="Adicionar stickers">${IC.plus}</button>` : ''}</div>` : '';
    }).join('');
    if (html) gif.list.innerHTML = html;
    else gifNote(words.length ? 'Nenhum sticker com esse nome' : 'Os stickers dos seus grupos aparecem aqui. Crie um grupo e ponha os seus.');
  }
  const MAX_STICKERS = 60;
  /** Imagem parada fica leve e sem os dados da câmera. A que se mexe vai como está. */
  async function prepareSticker(file) {
    const name = file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 40);
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const [w, h] = [img.naturalWidth || 384, img.naturalHeight || 384];
      const moves = file.type === 'image/gif' || (file.type === 'image/webp' && new TextDecoder('latin1').decode(await file.slice(0, 64).arrayBuffer()).includes('ANIM'));
      if (moves) {
        if (file.size > 500 * 1024) throw new Error(`${file.name} é grande demais: sticker animado pode ter até 500 KB`);
        return { blob: file, name, type: file.type, size: file.size, w, h };
      }
      for (let side = 384; ; side = Math.round(side * 0.75)) {
        const k = Math.min(1, side / Math.max(w, h));
        const cv = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const blob = await toBlob(cv, 'image/webp', 0.9); // o iPhone devolve PNG, que também serve
        if (blob.size <= 500 * 1024) return { blob, name, type: blob.type, size: blob.size, w: cv.width, h: cv.height };
      }
    } finally { URL.revokeObjectURL(url); }
  }
  async function addStickers(id) {
    const files = await chooseFiles('image/*', true);
    const room = MAX_STICKERS - conv(id).stickers.length;
    if (!files.length) return;
    if (files.length > room) saveChip(`Só cabem mais ${plural(room, 'sticker', 'stickers')} neste grupo`, 'err', 4000);
    const add = [];
    for (const f of files.slice(0, room)) try { add.push(await prepareSticker(f)); } catch (e) { oops(e); }
    if (!add.length) return;
    saveChip('Cifrando e enviando os stickers…', 'busy', 60000);
    try {
      await op('stickers', id, { add });
      await refresh();
      saveChip(add.length > 1 ? 'Stickers no grupo' : 'Sticker no grupo');
    } catch (e) { oops(e); }
  }
  function stickerDialog(c, id) {
    const x = c.stickers.find((s) => s.id === id);
    if (!x) return;
    const edit = can(c, 'sticker');
    const mine = canDrop(c, x);
    openDlg(`<h2>Sticker</h2><div class="stk-big">${stickerImg(x)}</div>
      <label>Nome <input id="stkName" maxlength="40" value="${esc(x.name)}" placeholder="Pra achar na busca" ${edit ? '' : 'disabled'} /></label>
      <div class="muted">Adicionado por ${esc(x.by === data.me ? 'você' : nameOf(x.by))}</div>
      <div class="foot">${mine ? `<button type="button" class="ghost bad" id="stkDel">${IC.trash}Tirar</button>` : ''}<button value="no" class="ghost" formnovalidate>Fechar</button>${edit ? '<button type="button" id="stkOk">Salvar</button>' : ''}</div>`).showModal();
    if (edit) $('#stkOk').onclick = () => runDlg(async () => { await op('stickers', c.id, { names: { [id]: $('#stkName').value.trim() } }); });
    if (edit) $('#stkName').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#stkOk').click(); } };
    if (mine) $('#stkDel').onclick = () => runDlg(async () => { await op('stickers', c.id, { remove: [id] }); });
  }
  async function dropSticker(c, id) {
    const x = c.stickers.find((s) => s.id === id);
    if (!x || !(await ask({ title: 'Tirar o sticker?', text: 'Ele sai do grupo pra todo mundo. Quem já mandou numa conversa continua com ele lá.', items: [x.name || 'Sticker'], action: 'Tirar' }))) return;
    try { await op('stickers', c.id, { remove: [id] }); await refresh(); saveChip('Sticker tirado'); } catch (e) { oops(e); }
  }
  const stickerFiles = new Map(); // já abertos: mandar de novo não baixa outra vez
  async function sendSticker(from, id) {
    const d = draft();
    if (d.edit) return saveChip('Termine a edição antes de mandar um sticker', 'err', 3000);
    const x = conv(from).stickers.find((s) => s.id === id);
    const [to, reply2] = [cur, d.reply];
    if (!x) return;
    d.reply = null;
    renderCtx();
    gif.pop.hidePopover();
    ta.focus();
    try {
      if (!stickerFiles.has(id)) {
        const r = await fetch(fileUrl(id) + '?all');
        if (!r.ok || !r.headers.get('X-Bismuto')) throw new Error('Não consegui abrir o sticker. Recarregue a página e tente de novo');
        stickerFiles.set(id, new File([await r.blob()], `${x.name || 'sticker'}.${x.type.split('/')[1]}`, { type: x.type }));
      }
      const file = stickerFiles.get(id);
      queue = queue.then(() => deliver(to, { text: '', reply: reply2, sticker: true, files: [{ file, type: file.type, w: x.w, h: x.h, sticker: true }] }));
    } catch (e) { oops(e); }
  }
  let gifWas = false; // o clique fora fecha antes do click: sem isso, o botão reabriria na hora
  $('#chGif').addEventListener('pointerdown', () => { gifWas = gif.pop.matches(':popover-open'); });
  $('#chGif').addEventListener('click', () => { if (!gifWas && cur) openGifs(); gifWas = false; });
  window.addEventListener('resize', () => { if (gif.pop.matches(':popover-open')) gif.pop.hidePopover(); });
  gif.pop.addEventListener('toggle', (e) => { if (e.newState === 'closed') { clearTimeout(gif.timer); gif.run = null; gif.next = false; gif.list.innerHTML = ''; } }); // fechado não fica animando
  gif.q.addEventListener('input', () => { clearTimeout(gif.timer); if (gif.tab === 'stk') return drawStickers(); gif.timer = setTimeout(() => loadGifs(true), 450); });
  gif.list.addEventListener('scroll', () => { if (gif.list.scrollHeight - gif.list.scrollTop - gif.list.clientHeight < 300) loadGifs(); }, { passive: true });
  gif.list.addEventListener('click', (e) => {
    if (e.target.closest('[data-stkadd]')) { gif.pop.hidePopover(); return addStickers(cur); }
    const s = e.target.closest('[data-stk]');
    if (s) return sendSticker(s.dataset.in, s.dataset.stk);
    const b = e.target.closest('[data-gif]');
    if (!b) return;
    const d = draft();
    if (d.edit) return saveChip('Termine a edição antes de mandar um GIF', 'err', 3000);
    const { url, w, h, title, slug, q } = gif.items[b.dataset.gif];
    const [id, reply2] = [cur, d.reply];
    d.reply = null; // o que estiver escrito no campo continua lá
    renderCtx();
    gif.pop.hidePopover();
    ta.focus();
    queue = queue.then(() => deliver(id, { text: url, files: [], reply: reply2, gif: { url, w, h, title } }));
    op('gifShared', slug, q).catch(() => {});
  });

  // @menção
  let sugFrom = 0;
  function suggest() {
    const m = /(^|[\s(])@([^\s@]*)$/.exec(ta.value.slice(0, ta.selectionStart));
    const c = conv();
    const list = m && c && c.type !== 'dm'
      ? [...c.members.filter((id) => id !== data.me).map(nameOf), 'todos'].filter((n) => BzEmojis.fold(n).split(' ').some((w) => w.startsWith(BzEmojis.fold(m[2])))).slice(0, 7) : [];
    if (m) sugFrom = ta.selectionStart - m[2].length - 1;
    $('#chSug').classList.toggle('hidden', !list.length);
    $('#chSug').innerHTML = list.map((n, i) => `<button type="button" role="option" class="${i ? '' : 'on'}" data-m="${esc(n)}">@${esc(n)}</button>`).join('');
  }
  function pickMention(name) {
    insert(`@${name} `, sugFrom);
    $('#chSug').classList.add('hidden');
  }
  $('#chSug').addEventListener('mousedown', (e) => {
    const b = e.target.closest('[data-m]');
    if (b) { e.preventDefault(); pickMention(b.dataset.m); }
  });

  // ---------- gravar áudio ----------
  let rec = null;
  const recType = ['audio/webm;codecs=opus', 'audio/mp4'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || ''; // o iPhone só grava em mp4
  async function record() {
    if (rec || !cur) return;
    rec = { conv: cur, parts: [] };
    let mic;
    try {
      mic = await BzDevices.openMic();
    } catch (e) {
      rec = null;
      return saveChip(e.name === 'NotFoundError' ? 'Não achei nenhum microfone' : 'Não consegui usar o microfone. Confira se o navegador tem permissão', 'err', 7000);
    }
    const parts = rec.parts;
    let mr;
    try {
      mr = new MediaRecorder(mic.stream, { mimeType: recType, audioBitsPerSecond: 48000 });
      mr.ondataavailable = (e) => parts.push(e.data);
      mr.start();
    } catch (e) { // sem isto o microfone ficaria preso e o botão não responderia mais
      mic.close();
      rec = null;
      return saveChip('Não consegui gravar: ' + e.message, 'err', 5000);
    }
    Object.assign(rec, { mr, mic, t0: Date.now() });
    const to = 'pra ' + titleOf(conv(rec.conv));
    const tick = () => {
      const secs = (Date.now() - rec.t0) / 1000;
      $('#chRecT').textContent = clock(secs);
      $('#chRecLv i').style.width = mic.level + '%';
      const mute = secs > 2.5 && !mic.heard;
      $('#chRecTo').textContent = mute ? `Nenhum som chegando de ${mic.name}` : to;
      $('#chRecTo').classList.toggle('err', mute);
    };
    tick();
    rec.timer = setInterval(tick, 100);
    $('#chRec').classList.remove('hidden');
    $('#chForm').classList.add('hidden');
  }
  function stopRec(send) {
    const r = rec;
    if (!r || !r.mr) return;
    clearInterval(r.timer);
    r.mr.onstop = async () => {
      const { heard, name } = r.mic;
      r.mic.close();
      rec = null;
      $('#chRec').classList.add('hidden');
      $('#chForm').classList.remove('hidden');
      const dur = (Date.now() - r.t0) / 1000;
      if (!send) return;
      if (dur < 0.7) return saveChip('Áudio curto demais', 'err', 2500);
      const file = new File(r.parts, `audio-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${recType.includes('mp4') ? 'm4a' : 'webm'}`, { type: recType.split(';')[0] });
      // o medidor pode perder som com a janela minimizada, então confere na gravação
      if (!heard && (await BzDevices.silent(file))) {
        const a = await swal({ icon: 'warning', title: 'O áudio saiu sem som', html: `<b>${esc(name)}</b> não captou nada, então não enviei. Veja se o microfone não está mudo no botão do próprio aparelho ou escolha outro.`, confirm: 'Trocar microfone', cancel: 'Fechar' });
        if (a.ok) BzDevices.open();
        return;
      }
      const d = draft(r.conv);
      const reply = d.edit ? null : d.reply;
      if (reply) { d.reply = null; if (r.conv === cur) renderCtx(); }
      queue = queue.then(() => deliver(r.conv, { text: '', reply, files: [{ file, type: file.type, voice: true, dur }] }));
    };
    r.mr.stop();
  }
  $('#chMic').onclick = record;
  $('#chRecNo').onclick = () => stopRec(false);
  $('#chRecOk').onclick = () => stopRec(true);

  /** 'call' em chamada ou gravando, 'write' escrevendo, '' livre. */
  const busy = () => ((window.BzCall && BzCall.current) || rec ? 'call' : ta.value.trim() || Object.values(drafts).some((d) => d && (d.text || d.files.length)) || draft().files.length || document.querySelector('dialog[open]') ? 'write' : '');
  /** A página vai fechar ou recarregar: o texto que estava sendo escrito volta depois. */
  function keepDraft() {
    const text = draft().edit ? draft().kept : ta.value;
    if (cur && text) localStorage.setItem('bz.draft', JSON.stringify({ conv: cur, text }));
  }
  window.addEventListener('pagehide', keepDraft);
  try {
    const d = JSON.parse(localStorage.getItem('bz.draft'));
    localStorage.removeItem('bz.draft');
    if (d) draft(d.conv).text = String(d.text);
  } catch {}

  // ---------- agendar ----------
  // Quem guarda e envia é o servidor: sai na hora marcada mesmo com este aparelho desligado.
  const laterHere = () => ((data && data.sched) || []).filter((s) => s.conv === cur);
  function renderLater() {
    const n = laterHere().length;
    $('#chLaterN').textContent = n || '';
    $('#chLater').title = n ? `Agendar mensagem (${n} nesta conversa)` : 'Agendar mensagem';
    if ($('#chDlg').open && $('#laList')) drawLater();
  }
  const pad = (n) => String(n).padStart(2, '0');
  const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  function whenText(iso) {
    const d = new Date(iso);
    const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
    const day = days === 0 ? 'hoje' : days === 1 ? 'amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
    return `${day} às ${hour(iso)}`;
  }
  function laterPicks() {
    const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
    const now = Date.now();
    const saturday = (6 - new Date().getDay() + 7) % 7;
    return [
      ['Daqui a 1 hora', new Date(Math.ceil((now + 3600000) / 60000) * 60000)],
      ...(at(0, 20) - now > 600000 ? [['Hoje às 20:00', at(0, 20)]] : []),
      ['Amanhã às 09:00', at(1, 9)],
      ...(saturday > 1 ? [['Sábado às 10:00', at(saturday, 10)]] : []),
    ];
  }
  let laterEdit = null; // agendada sendo mudada
  function drawLater() {
    const all = laterHere();
    $('#laList').innerHTML = all.length ? `<h3>Agendadas nesta conversa</h3>${all.map((s) => `<div class="la ${laterEdit && laterEdit.id === s.id ? 'on' : ''}" data-id="${esc(s.id)}">
        <span><b>${esc(whenText(s.when))}</b><small>${previewHtml(s)}</small></span>
        <button type="button" class="ch-ib" data-la="now" title="Enviar agora" aria-label="Enviar agora"><svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-3-6z"/></svg></button>
        <button type="button" class="ch-ib" data-la="edit" title="Mudar texto ou horário" aria-label="Mudar texto ou horário">${IC.edit}</button>
        <button type="button" class="ch-ib" data-la="del" title="Apagar" aria-label="Apagar">${IC.trash}</button></div>`).join('')}` : '';
  }
  function laterDialog() {
    if (!cur || !data) return;
    const dlg = $('#chDlg');
    const d = draft();
    if (d.edit) return saveChip('Termine a edição antes de agendar', 'err', 3000);
    const s = laterEdit;
    const text = s ? s.text : ta.value.trim();
    const ready = !!s || !!text || d.files.length > 0;
    if (!ready && !laterHere().length) { ta.focus(); return saveChip('Escreva a mensagem primeiro e depois escolha o horário', '', 4000); }
    const first = s ? new Date(s.when) : laterPicks()[0][1];
    $('#chDlgBody').innerHTML = `<h2>${s ? 'Mudar agendada' : 'Agendar mensagem'}</h2>
      ${ready ? `${s ? `<label>Mensagem <textarea id="laText" rows="3" maxlength="8000">${esc(s.text)}</textarea></label>` : `<div class="la-tx">${esc(preview({ text, files: d.files.map((a) => ({ ...a, name: a.file.name })) }))}</div>`}
        <div class="la-picks">${laterPicks().map(([t, at]) => `<button type="button" class="chip" data-at="${local(at)}">${t}</button>`).join('')}</div>
        <label>Dia e hora <input type="datetime-local" id="laWhen" value="${local(first)}" min="${local(new Date())}" required /></label>
        <div class="muted">Quem envia é o servidor, mesmo com o seu aparelho desligado. Se ele estiver desligado na hora, envia assim que voltar.</div>`
    : '<div class="muted">Pra agendar outra, escreva no campo da conversa e clique no relógio.</div>'}
      <div id="laList" class="la-list"></div>
      <div class="foot"><button value="no" class="ghost" formnovalidate>${s ? 'Voltar' : 'Fechar'}</button>${ready ? `<button type="button" id="laOk">${s ? 'Salvar' : 'Agendar'}</button>` : ''}</div>`;
    drawLater();
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    if (ready) {
      for (const b of $('#chDlgBody').querySelectorAll('[data-at]')) b.onclick = () => { $('#laWhen').value = b.dataset.at; };
      $('#laWhen').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#laOk').click(); } };
      $('#laOk').onclick = async () => {
        const at = new Date($('#laWhen').value);
        if (!(at > Date.now())) { $('#laWhen').focus(); return saveChip('Escolha um horário que ainda não passou', 'err', 3500); }
        if (!s) { dlg.close(); return submit(at.toISOString()); }
        const t = $('#laText').value.trim();
        if (!t && !s.files.length) return saveChip('A mensagem ficou vazia. Pra desistir, apague a agendada', 'err', 3500);
        try {
          await op('schedEdit', s.id, { text: t, mentions: mentionsIn(t, conv(s.conv)), when: at.toISOString() });
          laterEdit = null;
          await refresh();
          dlg.close();
          saveChip(`Agendada pra ${whenText(at)}`, '', 3500);
        } catch (e) { oops(e); }
      };
    }
    if (!dlg.open) dlg.showModal();
  }
  $('#chLater').onclick = () => { laterEdit = null; laterDialog(); };
  $('#chDlgBody').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-la]');
    if (!b) return;
    const s = laterHere().find((x) => x.id === b.closest('.la').dataset.id);
    if (!s) return;
    if (b.dataset.la === 'edit') {
      if (s.locked) return saveChip('Não consegui abrir essa mensagem', 'err', 3000);
      laterEdit = s;
      return laterDialog();
    }
    if (b.dataset.la === 'del' && !(await ask({ title: 'Apagar a agendada?', text: 'Ela sai da agenda e não vai pra ninguém.', items: [preview(s).slice(0, 120)], action: 'Apagar' }))) return;
    b.disabled = true;
    try {
      await op(b.dataset.la === 'now' ? 'schedNow' : 'schedDel', s.id);
      await refresh();
      const was = laterEdit && laterEdit.id === s.id;
      laterEdit = was ? null : laterEdit;
      if (was || !laterHere().length) $('#chDlg').close();
    } catch (x) { b.disabled = false; oops(x); }
  });

  // ---------- grupos ----------
  const isBoss = (c, who = data.me) => c.by === who || c.admins.includes(who);
  const can = (c, what, who) => c.type === 'dm' || isBoss(c, who) || c.perms[what] !== 'admin';
  const canEdit = (c) => c.type === 'group' && can(c, 'edit');
  function openDlg(html) {
    const dlg = $('#chDlg');
    $('#chDlgBody').innerHTML = html;
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    return dlg;
  }
  async function runDlg(fn) {
    try { const r = await fn(); $('#chDlg').close(); await refresh(); if (typeof r === 'string') { if (matchMedia('(min-width: 761px)').matches) info = {}; open(r); } } catch (e) { oops(e); }
  }
  /** Cria um grupo ou, com `c`, muda o que ele tem e quem está nele. */
  function groupDialog(c) {
    const boss = !c || isBoss(c);
    const edit = !c || canEdit(c);
    const invite = !c || can(c, 'add');
    const list = data.people.filter((p) => p.id !== data.me && !p.banned && !p.blocked).sort((a, b) => a.name.localeCompare(b.name));
    const old = { name: c ? c.name : '', photo: (c && c.photo) || '', desc: (c && c.desc) || '', links: (c && c.links) || [] };
    let photo = old.photo;
    const linkRow = (l = {}) => `<div class="ch-lkr"><input data-l="label" maxlength="60" placeholder="Nome do link" aria-label="Nome do link" value="${esc(l.label || '')}" /><input data-l="url" maxlength="500" placeholder="https://" aria-label="Endereço do link" value="${esc(l.url || '')}" /><button type="button" class="ch-ib" data-l="del" title="Tirar o link" aria-label="Tirar o link">${IC.x}</button></div>`;
    const dlg = openDlg(`<h2>${c ? 'Editar grupo' : 'Novo grupo'}</h2>
      <fieldset class="bare" ${edit ? '' : 'disabled'}>
      <div class="ch-gph"><button type="button" id="chGPic" title="Escolher a foto do grupo" aria-label="Escolher a foto do grupo"></button><div><button type="button" class="small ghost" id="chGPut">Escolher foto</button><button type="button" class="small ghost" id="chGDel">Tirar foto</button></div></div>
      <label>Nome <input id="chGName" maxlength="60" value="${esc(old.name)}" placeholder="Ex.: Churrasco de sábado" /></label>
      <label>Descrição <textarea id="chGDesc" maxlength="500" rows="2" placeholder="Pra que serve o grupo">${esc(old.desc)}</textarea></label>
      <div class="ch-lks"><span>Links</span><div id="chGLinks">${old.links.map(linkRow).join('')}</div><button type="button" class="small ghost" id="chGLink">Adicionar link</button></div></fieldset>
      <div class="ch-pick">${list.map((p) => {
    const inn = !!c && c.members.includes(p.id);
    const cant = inn ? !boss || (c.by !== data.me && isBoss(c, p.id)) : p.key !== 'ok' || !invite;
    return `<label class="inline"><input type="checkbox" value="${esc(p.id)}" ${inn ? 'checked' : ''} ${cant ? 'disabled' : ''} />${personAv(p.id)}<span>${esc(p.name)}${p.key === 'none' ? ' <small class="muted">ainda não abriu as conversas</small>' : p.key === 'changed' ? ' <small class="err">a chave mudou, confirme na conversa com ela</small>' : ''}</span></label>`;
  }).join('') || '<div class="muted">Siga alguém primeiro pra poder montar um grupo</div>'}</div>
      <label class="inline sw-row"><input type="checkbox" class="sw" id="chGHide" ${c && c.hideOld ? 'checked' : ''} ${boss ? '' : 'disabled'} /> <span>Esconder as mensagens antigas<small>quem entrar daqui pra frente só vê o que vier depois${boss ? '' : `. Só os administradores mudam isso e tiram pessoas`}</small></span></label>
      <div class="foot"><button value="no" class="ghost" formnovalidate>Cancelar</button><button type="button" id="chGOk">${c ? 'Salvar' : 'Criar'}</button></div>`);
    const drawPhoto = () => {
      $('#chGPic').innerHTML = `${groupAv(photo)}<i>${IC.photo}</i>`;
      $('#chGDel').classList.toggle('hidden', !photo);
    };
    drawPhoto();
    $('#chGPic').onclick = $('#chGPut').onclick = () => pickPhoto((p) => { photo = p; drawPhoto(); });
    $('#chGDel').onclick = () => { photo = ''; drawPhoto(); };
    const links = $('#chGLinks');
    const full = () => $('#chGLink').classList.toggle('hidden', links.children.length >= 10);
    full();
    $('#chGLink').onclick = () => { links.insertAdjacentHTML('beforeend', linkRow()); full(); $('input', links.lastElementChild).focus(); };
    links.onkeydown = (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); ok(); } };
    links.onclick = (e) => { if (e.target.closest('[data-l=del]')) { e.target.closest('.ch-lkr').remove(); full(); } };
    const ok = () => {
      const meta = { name: $('#chGName').value.trim(), photo, desc: $('#chGDesc').value.trim(), links: [] };
      if (!meta.name) { $('#chGName').focus(); return saveChip('Dê um nome pro grupo', 'err', 3000); }
      for (const row of links.children) {
        const [label, url] = [...row.querySelectorAll('input')].map((i) => i.value.trim());
        if (!label && !url) continue;
        const full = /^https?:\/\//i.test(url) ? url : 'https://' + url;
        if (!URL.canParse(full) || !new URL(full).hostname.includes('.') && new URL(full).hostname !== 'localhost') { row.querySelector('[data-l=url]').focus(); return saveChip('Confira o endereço do link', 'err', 3000); }
        meta.links.push({ label, url: new URL(full).href });
      }
      const picked = [...document.querySelectorAll('.ch-pick input:checked')].map((i) => i.value);
      const hideOld = $('#chGHide') ? $('#chGHide').checked : undefined;
      if (!c && !picked.length) return saveChip('Escolha pelo menos uma pessoa', 'err', 3000);
      if (!c) return runDlg(() => op('create', { type: 'group', meta, hideOld, members: picked }));
      return runDlg(() => op('group', c.id, {
        ...(JSON.stringify(meta) === JSON.stringify(old) ? {} : { meta }),
        ...(boss && hideOld !== c.hideOld ? { hideOld } : {}),
        add: picked.filter((p) => !c.members.includes(p)),
        remove: c.members.filter((m) => !picked.includes(m) && list.some((p) => p.id === m)), // quem não aparece na lista (bloqueado) fica
      }));
    };
    $('#chGOk').onclick = ok;
    $('#chGName').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
    if (!dlg.open) dlg.showModal();
  }
  $('#chNew').onclick = () => data && groupDialog(null);

  // ---------- divisória entre a lista e a conversa ----------
  // A lista encolhe até sobrar só os ícones. A conversa guarda espaço pra dar pra ver de que lado veio cada mensagem.
  const SIDE = { icons: 76, snap: 175, min: 210, normal: 288, main: 396 };
  const split = $('#chSplit');
  const page = $('#page-chat');
  let side = Number(localStorage.getItem('bz.chatSide')) || SIDE.normal;
  const INFO = 310; // painel da direita: ao lado da conversa se couber, senão por cima dela
  const docked = () => page.classList.contains('with-info') && page.clientWidth >= SIDE.icons + SIDE.main + INFO;
  const sideMax = () => page.clientWidth - SIDE.main - (docked() ? INFO : 0);
  // sem espaço pra lista e pra conversa juntas (janela pequena ou letra grande), a lista fica só com os ícones
  const fitSide = () => { if (!page.clientWidth) return; const phone = matchMedia('(max-width: 760px)').matches; page.classList.toggle('info-in', !phone && docked()); page.classList.toggle('icons', !phone && (side === SIDE.icons || sideMax() < SIDE.min)); };
  new ResizeObserver(fitSide).observe(page);
  function setSide(w, save = true) {
    side = Math.round(w < SIDE.snap ? SIDE.icons : Math.max(SIDE.min, Math.min(w, Math.max(SIDE.min, page.clientWidth ? sideMax() : w))));
    page.style.setProperty('--side-w', side + 'px');
    fitSide();
    split.setAttribute('aria-valuenow', side);
    if (save) localStorage.setItem('bz.chatSide', side);
  }
  setSide(side, false);
  split.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    try { split.setPointerCapture(e.pointerId); } catch {}
    page.classList.add('sizing');
    const left = page.getBoundingClientRect().left;
    const move = (x) => setSide((x.clientX - left) / (page.currentCSSZoom || 1), false);
    const end = () => {
      page.classList.remove('sizing');
      split.removeEventListener('pointermove', move);
      setSide(side);
    };
    split.addEventListener('pointermove', move);
    split.addEventListener('lostpointercapture', end, { once: true });
  });
  split.addEventListener('dblclick', () => setSide(SIDE.normal));
  split.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    setSide(side === SIDE.icons ? (d > 0 ? SIDE.min : side) : side === SIDE.min && d < 0 ? SIDE.icons : side + d * 24);
  });
  $('#chWide').onclick = () => { setSide(SIDE.normal); $('#chQ').focus(); };

  // ---------- outro aparelho querendo entrar, e a senha das conversas ----------
  function drawPending() {
    const l = data && data.link;
    const tip = data && !data.vault && !l && !localStorage.getItem('bz.vaultLater');
    $('#chPend').classList.toggle('hidden', !l && !tip);
    BzMotion.html($('#chPend'), l ? `<div><span>Outro aparelho quer entrar nas <b>suas</b> conversas. Só libere se for seu e se o código na tela dele for este:</span><code>${esc(l.code)}</code><span class="bt"><button type="button" class="small" data-link="${esc(l.sign)}">É meu, liberar</button><button type="button" class="small ghost" data-nolink="${esc(l.sign)}">Não é meu</button></span></div>`
      : tip ? `<div class="tip">${IC.lock}<span><b>Crie a senha das conversas.</b> Com ela, suas mensagens voltam se você trocar ou perder o aparelho.</span><span class="bt"><button type="button" class="small" data-vault>Criar senha</button><button type="button" class="small ghost" data-later>Agora não</button></span></div>` : '');
  }
  $('#chPend').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('vault' in b.dataset) return passwordDialog();
    if ('later' in b.dataset) { localStorage.setItem('bz.vaultLater', '1'); return drawPending(); }
    try {
      await op('link', b.dataset.link || b.dataset.nolink, !!b.dataset.link);
      if (b.dataset.link) saveChip('Liberado. O outro aparelho entra em alguns segundos', '', 4000);
      await refresh();
    } catch (x) { oops(x); }
  });
  function passwordDialog() {
    if (!data) return go('/conversas');
    const dlg = openDlg(`<h2>${data.vault ? 'Trocar a senha das conversas' : 'Senha das conversas'}</h2>
      <div class="muted">Ela abre suas mensagens em um aparelho novo. É diferente da senha da conta, e ninguém consegue recuperar pra você: anote em um lugar seguro.</div>
      <label>Senha nova <span class="pw"><input type="password" id="chPw" minlength="8" autocomplete="new-password" /><button type="button" class="eye" data-eye aria-label="Mostrar senha"></button></span></label>
      <label>Repita a senha <span class="pw"><input type="password" id="chPw2" autocomplete="new-password" /><button type="button" class="eye" data-eye aria-label="Mostrar senha"></button></span></label>
      <div class="foot"><button value="no" class="ghost" formnovalidate>Cancelar</button><button type="button" id="chPwOk">Salvar</button></div>`);
    eyes(dlg);
    $('#chPwOk').onclick = async (e) => {
      const p = $('#chPw').value;
      if (p.length < 8) { $('#chPw').focus(); return saveChip('Use pelo menos 8 letras ou números', 'err', 3500); }
      if (p !== $('#chPw2').value) { $('#chPw2').focus(); return saveChip('As duas senhas estão diferentes', 'err', 3500); }
      e.target.disabled = true;
      try { await op('setPassword', p); await refresh(); dlg.close(); saveChip('Senha das conversas salva', '', 3500); } catch (x) { oops(x); } finally { e.target.disabled = false; }
    };
    dlg.showModal();
  }

  let want = ''; // conversa pedida pelo endereço antes de as chaves chegarem
  /** A tela das conversas apareceu. `id`: a conversa do endereço. */
  function show(id) {
    if (id !== undefined) want = id;
    if (!data) { if ($('#chOff').classList.contains('hidden')) off('Conectando...'); return connect(); }
    drawPending();
    if (want && conv(want) && (want !== cur || (ready !== want && !loading))) return open(want);
    if (!want && cur && matchMedia('(max-width: 760px)').matches) return leave();
    if (cur) { if (painted !== looks()) paint(); markRead(); renderHead(); }
  }
  /** Volta pra lista (no celular a conversa ocupa a tela toda). */
  function leave() {
    if (cur) draft().text = ta.value;
    cur = null; msgs = [];
    paint(); renderHead(); renderList(); renderTyping();
    if (window.BzCall) BzCall.place();
  }
  // conectou com a tela já aberta
  setInterval(() => { if (data && want && !cur && currentTab === 'chat') show(); }, 500);
  paint();
  renderHead();
  return {
    show, open, format, op, busy, connect, talk: startDm, replyStory, passwordDialog, get ready() { return !!data; },
    get vault() { return !!data && data.vault; },
    resetReactions() { uses = {}; localStorage.removeItem('bz.reactions'); },
    get current() { return cur; },
    conv, nameOf, titleOf, personAv, can, fileUrl,
    get me() { return data && data.me; },
    get sid() { return data && data.sid; },
    person: (id) => people[id],
    isMuted: (id) => !!conv(id) && isMuted(conv(id)),
    /** Registro na conversa, sem mexer no que a pessoa está escrevendo. */
    say: (id, text) => { queue = queue.then(() => deliver(id, { text, files: [], reply: null, call: true })); },
  };
})();
