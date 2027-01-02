/* O começo de tudo: quem é a pessoa, os menus em volta e qual tela abrir em cada endereço. */
let badges = { notifs: 0, chat: 0 };
/** Número no menu e no título da aba. */
function setBadge(k, n) {
  if (badges[k] === n) return;
  badges[k] = n;
  for (const b of $$(`[data-badge-of="${k}"]`)) { b.textContent = n > 99 ? '99+' : n || ''; b.classList.toggle('hidden', !n); if (n) BzMotion.enter(b); }
  BzApp.title();
  const all = badges.notifs + badges.chat;
  if (navigator.setAppBadge) (all ? navigator.setAppBadge(all) : navigator.clearAppBadge()).catch(() => {});
  if (bz.native) bz.native.badge(all);
}
/** Troca de tela. */
function go(path, { replace = false } = {}) {
  const at = location.pathname + location.search;
  const same = path === at || path === at + location.hash;
  for (const d of $$('dialog[open]')) if (!d.matches('#swal')) d.close();
  if (!replace && !same) { history.replaceState({ y: scrollY }, ''); history.pushState({ y: 0 }, '', path); } else history.replaceState({ y: 0 }, '', path);
  BzApp.route({ again: same });
}
/** Só muda o endereço, sem redesenhar. */
function mark(path) { if (path !== location.pathname + location.search) { history.replaceState(history.state, '', path); BzApp.moved(); } }

const BzApp = (() => {
  let cfg = null;
  let titleOf = '';
  const ITEMS = () => [
    ['/', 'Início', I.home], ['/explorar', 'Explorar', I.search], ['/avisos', 'Avisos', I.bell, 'notifs'], ['/conversas', 'Conversas', I.chat, 'chat'], ['/salvos', 'Salvos', I.save], ['/@' + S.me.handle, 'Perfil', I.user], ['/ajustes', 'Ajustes', I.gear],
    ...(S.me.admin ? [['/admin', 'Administração', I.shield]] : []),
  ];
  const bubble = (k) => `<em class="${badges[k] ? '' : 'hidden'}" data-badge-of="${k}">${badges[k] || ''}</em>`;
  const link = ([href, label, icon, b]) => `<a href="${href}" data-nav="${href}" title="${label}" aria-label="${label}"><i>${icon}${b ? bubble(b) : ''}</i><span>${label}</span></a>`;
  function shell() {
    const items = ITEMS();
    const me = S.me;
    $('#side').innerHTML = `<div class="brand"><img src="/images/logo.png" data-logo alt="Bismuto" width="52" height="52" title="Toque em mim" /><a href="/">Bismuto</a></div><div class="links">${items.map(link).join('')}</div>
      <button type="button" class="pub" data-pub title="Publicar">${I.plus}<span>Publicar</span></button><div class="meb"><a href="/@${me.handle}" title="Seu perfil" aria-label="Seu perfil">${face(me, 's', false)}<span class="b"><b>${esc(me.name)}</b><small>${esc(me.mood || BzProfile.PRESENCE[me.presence]?.label || '')}</small></span></a><button type="button" class="ib" data-pres aria-haspopup="menu" title="Seu status" aria-label="Seu status">${I.dots}</button></div>`;
    $('#top').innerHTML = `<img src="/images/logo.png" data-logo alt="" width="38" height="38" /><a class="nm" href="/">Bismuto</a><span class="spacer"></span>${link(['/explorar', 'Explorar', I.search])}${link(['/avisos', 'Avisos', I.bell, 'notifs'])}<button type="button" class="avb" data-memenu aria-label="Seu menu" aria-haspopup="menu">${face(me, 's', false)}</button>`;
    $('#tabs').innerHTML = `${link(items[0])}${link(['/explorar', 'Explorar', I.search])}<button type="button" class="pub" data-pub aria-label="Publicar">${I.plus}</button>${link(items[3])}${link(items[5])}`;
    applyLook();
    nav();
  }
  function nav() {
    const p = location.pathname;
    const [side, tab] = [$('#side .links .on'), $('#tabs .on')];
    for (const a of $$('[data-nav]')) { const h = a.dataset.nav; const on = h === '/' ? p === '/' : p === h || p.startsWith(h + '/'); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
    BzMotion.slide(side, $('#side .links .on'));
    const now = $('#tabs .on');
    if (tab && now && tab !== now) BzMotion.pop($('svg', now));
  }
  function title(t) {
    if (t !== undefined) titleOf = t;
    const n = badges.notifs + badges.chat;
    document.title = `${n ? `(${n}) ` : ''}${titleOf ? titleOf + ' | ' : ''}Bismuto`;
  }

  // ---------- coluna da direita ----------
  async function right() {
    const el = $('#right');
    if (!el.offsetParent) return;
    const blank = !el.childElementCount;
    const s = seasonNow();
    let h;
    try { h = await api('GET', 'home'); } catch { return; }
    el.innerHTML = `<form class="searchbar" role="search">${I.search}<input type="search" name="q" placeholder="Buscar no Bismuto" aria-label="Buscar no Bismuto" autocomplete="off" /></form>
      ${s ? `<div class="card date"><img src="/images/logo-${s.art}.png" data-logo-card alt="" /><div><b>${s.hi}</b><small>${s.text}</small></div></div>` : ''}
      ${h.tags.length ? `<div class="card"><h2>Em alta</h2>${h.tags.slice(0, 5).map(BzPages.tagRow).join('')}</div>` : ''}
      ${h.people.length ? `<div class="card"><h2>Quem seguir</h2>${BzPeople.rows(h.people.map((p) => ({ ...p, bio: '', following: false })))}<a class="more" href="/explorar">Ver mais gente</a></div>` : ''}
      <div class="card inv-c"><b>Chama sua gente</b><small>Uma rede só é boa com quem você gosta dentro dela.</small><button type="button" class="small dark" data-invite>${I.invite}Convidar</button></div>${BzAuth.foot()}`;
    if (blank) BzMotion.arrive(el.children);
    $('form', el).onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); go('/explorar' + (q ? '?q=' + encodeURIComponent(q) : '')); };
  }

  // ---------- telas ----------
  // As últimas telas ficam prontas, só escondidas: voltar pra uma é na hora, e o que mudou nela chega por trás.
  const KEEP = 8;
  // quanto tempo a tela guardada vale sem perguntar de novo ao servidor. O botão de atualizar busca na hora em qualquer uma
  const FRESH = { profile: 60000, tag: 60000, explore: 60000 };
  const kept = []; // a usada por último fica no fim
  let view = $('#page-view');
  const here = () => location.pathname + location.search;
  function blank(tab) {
    const el = document.createElement('section');
    el.className = 'page hidden v-' + tab;
    view.after(el);
    return el;
  }
  /** Põe a tela no lugar da que estava. A de antes continua guardada, ou some se deu erro nela. */
  function front(el) {
    if (el === view) return;
    const old = view;
    old.classList.add('hidden');
    old.removeAttribute('id');
    el.id = 'page-view';
    view = el;
    if (!kept.includes(old)) old.remove();
  }
  function keep(el) {
    if (kept.includes(el)) kept.splice(kept.indexOf(el), 1);
    kept.push(el);
    for (const x of kept.splice(0, Math.max(0, kept.length - KEEP))) if (x !== view) x.remove();
  }
  /** Mexendo na tela: não é hora de trocar o conteúdo sozinho. */
  const inUse = (el) => scrollY > 60 || !!$('dialog[open], [popover]:popover-open') || (el.contains(document.activeElement) && document.activeElement.matches('input, textarea')) || $$('textarea', el).some((t) => t.value);
  const shape = (el) => el.innerHTML.replace(/<time[^>]*>[^<]*/g, '').replace(/<video[^>]*>/g, (v) => v.match(/data-src="[^"]*"/)?.[0] || v);
  /** Busca a tela de novo sem apagar a que está aberta: a nova é montada escondida e entra pronta. `quiet`: ninguém pediu. */
  async function refresh({ quiet = false } = {}) {
    if (currentTab === 'feed') {
      const feed = $('#page-feed');
      if (quiet || feed.going) return;
      feed.going = true;
      const land = spin(feed);
      try { await BzFeed.reload(); } finally { feed.going = false; land(feed); }
      return;
    }
    const old = view;
    if (old.classList.contains('hidden')) return;
    if (old.going) { old.more = !quiet || old.more; return; } // chegou outra coisa no meio: busca de novo ao acabar
    if (!kept.includes(old)) return quiet ? undefined : route();
    old.going = true;
    const el = blank(currentTab);
    Object.assign(el, { key: old.key, draw: old.draw, at: Date.now() });
    let ok = false;
    const land = quiet ? () => {} : spin(old);
    try { ok = await old.draw(el, old); } catch (e) { console.error('[tela]', e); }
    old.going = false;
    if (old.more) { old.more = false; setTimeout(() => refresh()); }
    const at = kept.indexOf(old);
    if (ok === false && !quiet && old === view) saveChip('Não consegui atualizar agora', 'err');
    if (ok === false || at < 0 || (quiet && ((old === view && inUse(old)) || shape(el) === shape(old)))) { land(old); if (ok !== false) old.at = Date.now(); return el.remove(); }
    // as fotos e os vídeos que continuam iguais são os mesmos de antes: não piscam
    const same = (n) => n.dataset.src || n.outerHTML;
    const had = $$('img, video', old).map((n) => [same(n), n]);
    for (const n of $$('img, video', el)) { const i = had.findIndex(([h]) => h === same(n)); if (i >= 0) n.replaceWith(had.splice(i, 1)[0][1]); }
    kept[at] = el;
    if (old === view) { old.removeAttribute('id'); el.id = 'page-view'; view = el; el.className = old.className; }
    old.remove();
    land(el);
  }
  /** O botão de atualizar gira, sem clique, enquanto busca. Devolve quem para ele: a volta termina freando, sem pular, mesmo se a tela (e o botão) já for outra. */
  function spin(el) {
    const LAP = 700;
    const lock = (root, yes) => { for (const b of $$('[data-refresh]', root)) { b.classList.toggle('going', yes); b.setAttribute('aria-busy', yes); } };
    const arrows = (root) => $$('[data-refresh] svg', root);
    lock(el, true);
    const going = BzMotion.on() ? arrows(el).map((a) => a.animate({ rotate: ['0deg', '360deg'] }, { duration: LAP, iterations: Infinity })) : [];
    return (now) => {
      if (!going.length) return lock(now, false);
      lock(now, true);
      const from = ((going[0].currentTime || 0) % LAP) / LAP * 360;
      for (const a of going) a.cancel();
      const to = from > 200 ? 720 : 360;
      // a curva começa na velocidade do giro
      const ends = arrows(now).map((a) => a.animate({ rotate: [`${from}deg`, `${to}deg`] }, { duration: ((to - from) / 360) * LAP * 2, easing: 'cubic-bezier(.3, .6, .4, 1)' }).finished.catch(() => {}));
      Promise.all(ends).then(() => lock(now, false));
    };
  }
  /** O endereço da tela aberta mudou sem trocar de tela. */
  function moved() { if (!view.classList.contains('hidden')) view.key = here(); nav(); }
  let was = '';
  let shown = ''; // a tela que está na frente: só a troca anima, não o redesenho
  function route({ again = false, y = 0 } = {}) {
    if (!S.me) return;
    const p = decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/';
    const q = new URLSearchParams(location.search);
    const [a, b] = p.split('/').slice(1);
    const page = (id, tab, t) => {
      for (const s of $$('.page')) s.classList.toggle('hidden', s.id !== id);
      currentTab = tab;
      document.body.dataset.page = tab;
      title(t);
      nav();
      if (!$('#right').childElementCount) right(); // o app abriu nas conversas, onde essa coluna não aparece
      if (window.BzCall) BzCall.place();
      const key = id === 'page-view' ? view.key : id;
      if (key !== shown) BzMotion.swap($('#' + id));
      shown = key;
      was = tab;
    };
    /** Tela que se desenha dentro de #page-view. `fn(el, antes)` devolve false quando não deu pra carregar. */
    const draw = (tab, t, fn) => {
      const key = here();
      const old = kept.find((x) => x.key === key);
      const el = old || Object.assign(blank(tab), { key, draw: fn, at: Date.now() });
      front(el);
      keep(el);
      page('page-view', tab, t);
      if (!old) Promise.resolve(fn(el)).then((ok) => { if (ok === false && kept.includes(el)) kept.splice(kept.indexOf(el), 1); });
      else if (again) refresh();
      else if (!y && Date.now() - el.at > (el.at > wroteAt && FRESH[tab] || 3000)) refresh({ quiet: true });
    };
    BzPosts.closePal();
    if (p === '/') {
      page('page-feed', 'feed', '');
      if (again) { window.scrollTo({ top: 0, behavior: 'smooth' }); BzFeed.reload(); return; }
      BzFeed.show();
      if (q.has('publicar')) { mark('/'); BzPosts.write(); }
    } else if (a === 'conversas') {
      page('page-chat', 'chat', 'Conversas');
      BzChat.show(b || null);
    } else if (a === 'ajustes') { page('page-config', 'config', 'Ajustes'); BzSettings.show(b); }
    else if (a === 'explorar') draw('explore', 'Explorar', (el, old) => BzPages.explore(el, old ? $('input', old).value : q.get('q') || ''));
    else if (a === 'avisos') draw('notifs', 'Avisos', (el) => BzPages.notifs(el));
    else if (a === 'salvos') draw('saved', 'Salvos', (el) => BzPages.saved(el));
    else if (a === 'p' && b) { draw('post', 'Publicação', (el, old) => BzPosts.page(el, b, old)); if (q.has('comentar')) $('.composer textarea', view)?.focus(); }
    else if (a === 'tag' && b) draw('tag', '#' + b, (el) => BzPages.tag(el, b));
    else if (a[0] === '@') draw('profile', a, (el, old) => BzPeople.page(el, a.slice(1), old ? old.tab : ''));
    else if (a === 'admin' && S.me.admin) draw('admin', 'Administração', (el) => BzSettings.admin(el));
    else if (a === 'entrar-no-app') { const c = q.get('c'); history.replaceState({}, '', '/'); route(); if (c) BzAuth.approve(c); return; }
    else if (a === 'convite') { history.replaceState({}, '', '/'); return route(); }
    else draw('none', 'Página não encontrada', (el) => { el.innerHTML = `<div class="card empty"><span class="big">${I.search}</span><b>Não achei essa página</b><a class="btn small" href="/">Ir pro início</a></div>`; return false; });
    if (y) { let n = 0; const back = () => { window.scrollTo(0, y); if (Math.abs(scrollY - y) > 4 && ++n < 20) setTimeout(back, 60); }; back(); } else window.scrollTo(0, 0);
    if (a === 'ajustes') BzSettings.jump(location.hash.slice(1));
  }
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', (e) => { for (const d of $$('dialog[open]')) d.close(); route({ y: e.state ? e.state.y : 0 }); });
  let st = null;
  window.addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { if (S.me) history.replaceState({ ...history.state, y: scrollY }, ''); }, 150); }, { passive: true });

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-pub]')) return void BzPosts.write();
    if (t.closest('[data-refresh]')) return t.closest('.going') ? undefined : void refresh();
    if (t.closest('[data-pres]')) return void BzPeople.presence(t.closest('[data-pres]'));
    if (t.closest('[data-back]')) return void (history.length > 1 && history.state && was ? history.back() : go('/'));
    const mm = t.closest('[data-memenu]');
    if (mm) return menu(mm, [{ icon: BzProfile.avatar(S.me, 'xs'), label: S.me.name, hint: 'Ver meu perfil', run: () => go('/@' + S.me.handle) }, { icon: `<span class="status ${S.me.presence}"></span>`, label: 'Status e recado', run: () => setTimeout(() => BzPeople.presence(mm), 60) }, { icon: I.save, label: 'Salvos', run: () => go('/salvos') }, { icon: I.invite, label: 'Convidar', run: BzPages.invite }, { icon: I.gear, label: 'Ajustes', run: () => go('/ajustes') }, !bz.native && { icon: I.down, label: 'Baixar o app', run: () => BzPages.apps() }, S.me.admin && { icon: I.shield, label: 'Administração', run: () => go('/admin') }]);
    const a = t.closest('a[href^="/"]');
    if (!a || a.target || a.hasAttribute('download') || e.ctrlKey || e.metaKey || e.shiftKey || e.button || a.getAttribute('href').startsWith('//')) return;
    e.preventDefault();
    if (S.me) go(a.getAttribute('href'));
  });
  document.addEventListener('keydown', (e) => {
    if (!S.me || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable], dialog') || $('dialog[open]')) return;
    if (e.key === 'n' && currentTab !== 'chat') { e.preventDefault(); BzPosts.write(); }
    if (e.key === '/') { e.preventDefault(); const i = $('#right input'); if (i && i.offsetParent) i.focus(); else go('/explorar'); }
  });

  // ---------- cartão de aviso no canto ----------
  function toast({ title: t, body = '', path = '', html = '' }) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast';
    b.innerHTML = html || `<span class="b"><b>${esc(t)}</b>${body ? `<small>${esc(body)}</small>` : ''}</span>`;
    const box = $('#toasts');
    box.append(b);
    // de uma lista pronta, e não "enquanto tiver mais de 3": quem sai deixa o espaço dele fechando, e a conta nunca baixaria
    for (const old of $$('.toast:not(.bye)', box).slice(0, -3)) BzMotion.remove(old);
    BzMotion.enter(b);
    const end = () => { b.classList.add('bye'); setTimeout(() => b.remove(), 240); };
    const tm = setTimeout(end, 5000);
    b.onclick = () => { clearTimeout(tm); end(); if (path) go(path); };
  }
  bz.on('live', (ev) => {
    if (ev.t === 'unseen') return setBadge('notifs', ev.n);
    if (ev.t === 'badge') return BzBadges.won(ev.ids);
    if (ev.t === 'report') return S.me.admin && toast({ title: 'Chegou uma denúncia', path: '/admin' });
    if (ev.t === 'person-gone') return BzFeed.reload();
    if (ev.t === 'site') { S.me.site = ev.url; return; }
    if (ev.t !== 'notif') return;
    setBadge('notifs', location.pathname === '/avisos' && document.hasFocus() ? 0 : ev.unseen);
    if (location.pathname === '/avisos' && document.hasFocus()) return void refresh();
    const what = `${ev.by.name} ${BzPages.phrase(ev)}`;
    const path = ev.post ? '/p/' + ev.post : ev.kind === 'story-react' ? '/avisos' : '/@' + ev.by.handle;
    if (ev.kind !== 'post' && !wants('social', ev.by)) return; // fica só na lista de avisos
    BzSounds.play('notif');
    if (S.cfg.notify !== false && S.me.presence !== 'dnd' && document.visibilityState === 'visible' && document.hasFocus()) toast({ path, html: `${BzProfile.avatar(ev.by, 's')}<span class="b"><b>${esc(what)}</b>${ev.text ? `<small>${esc(ev.text)}</small>` : ''}</span>` });
    else bz.notify({ title: what, body: ev.text || '', icon: ev.by.photo || undefined, tag: 'n' + (ev.post || ev.by.id), path, silent: BzSounds.enabled('notif') });
  });
  let off = null;
  bz.on('down', () => { clearTimeout(off); off = setTimeout(() => S.me && document.body.classList.add('off'), 4000); });
  bz.on('up', (again) => { clearTimeout(off); document.body.classList.remove('off'); if (again) check(); });

  // ---------- entrar e sair ----------
  function setMe(me) {
    S.me = me;
    store.set('last', { id: me.id });
    shell();
    if (location.pathname.startsWith('/ajustes')) BzSettings.show(location.pathname.split('/')[2]);
  }
  /** Confere quem sou. Se a sessão acabou, a própria api() leva pra entrada. */
  async function check() { try { const me = await api('GET', 'me'); S.me = me; shell(); setBadge('notifs', me.unseen); } catch { /* sem conexão: tenta de novo quando voltar */ } }
  async function enter(me) {
    S.me = me;
    if (bz.native && bz.native.entered) bz.native.entered();
    badges = { notifs: 0, chat: 0 };
    BzMotion.away($('#boot'));
    $('#app').classList.remove('hidden');
    shell();
    setBadge('notifs', me.unseen);
    BzLive.start();
    bz.push.start().catch((e) => console.warn('[avisos]', e.message));
    route();
    BzChat.connect();
  }
  function leave(msg = '') {
    if (!S.me) return;
    if (window.BzCall && BzCall.current) BzCall.hangUp();
    BzLive.stop();
    bz.stop();
    bz.emit('chat-ev', { t: 'closed' });
    // recarrega: nada da conta anterior fica na memória
    sessionStorage.setItem('bz.msg', msg);
    S.me = null;
    location.replace('/');
  }
  async function logout() {
    if (!(await swal({ title: 'Sair do Bismuto?', html: 'Neste aparelho você entra de novo quando quiser.', confirm: 'Sair' })).ok) return;
    await bz.push.stop().catch(() => {});
    await api('POST', 'logout', {}).catch(() => {});
    leave();
  }
  async function boot() {
    applyLook();
    BzLogo.bind('[data-logo]');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('[sw]', e.message));
    const who = api('GET', 'me').catch(() => null); // as duas perguntas juntas: uma espera só
    try { cfg = await api('GET', 'config'); } catch (e) {
      $('#boot').innerHTML = `<div class="empty"><b>${esc(e.message)}</b><button type="button" class="small">Tentar de novo</button></div>`;
      $('#boot button').onclick = () => location.reload();
      return;
    }
    const me = await who;
    if (me) return enter(me);
    const msg = sessionStorage.getItem('bz.msg') || '';
    sessionStorage.removeItem('bz.msg');
    BzAuth.show(cfg, msg);
  }
  setInterval(() => { if (S.me && document.visibilityState === 'visible') right(); }, 5 * 60000);
  window.addEventListener('resize', () => { if (S.me && !$('#right').childElementCount) right(); });
  return { boot, enter, leave, logout, check, setMe, route, refresh, moved, nav, title, toast, right };
})();
BzApp.boot();
