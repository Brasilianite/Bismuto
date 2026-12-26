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
  const same = path === location.pathname + location.search;
  for (const d of $$('dialog[open]')) if (!d.matches('#swal')) d.close();
  if (!replace && !same) { history.replaceState({ y: scrollY }, ''); history.pushState({ y: 0 }, '', path); } else history.replaceState({ y: 0 }, '', path);
  BzApp.route({ again: same });
}
/** Só muda o endereço, sem redesenhar. */
function mark(path) { if (path !== location.pathname + location.search) { history.replaceState(history.state, '', path); BzApp.nav(); } }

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
    for (const a of $$('[data-nav]')) { const h = a.dataset.nav; const on = h === '/' ? p === '/' : p === h || p.startsWith(h + '/'); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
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
    const s = S.cfg.look.seasons === false ? null : BzThemes.season();
    let h;
    try { h = await api('GET', 'home'); } catch { return; }
    el.innerHTML = `<form class="searchbar" role="search">${I.search}<input type="search" name="q" placeholder="Buscar no Bismuto" aria-label="Buscar no Bismuto" autocomplete="off" /></form>
      ${s ? `<div class="card date"><img src="/images/logo-${s.art}.png" data-logo-card alt="" /><div><b>${s.hi}</b><small>${s.text}</small></div></div>` : ''}
      ${h.tags.length ? `<div class="card"><h2>Em alta</h2>${h.tags.slice(0, 5).map(BzPages.tagRow).join('')}</div>` : ''}
      ${h.people.length ? `<div class="card"><h2>Quem seguir</h2>${BzPeople.rows(h.people.map((p) => ({ ...p, bio: '', following: false })))}<a class="more" href="/explorar">Ver mais gente</a></div>` : ''}
      <div class="card inv-c"><b>Chama sua gente</b><small>Uma rede só é boa com quem você gosta dentro dela.</small><button type="button" class="small dark" data-invite>${I.invite}Convidar</button></div>${BzAuth.foot()}`;
    $('form', el).onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); go('/explorar' + (q ? '?q=' + encodeURIComponent(q) : '')); };
  }

  // ---------- telas ----------
  let was = '';
  let drawn = '';
  function route({ again = false, y = 0 } = {}) {
    if (!S.me) return;
    const p = decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/';
    const q = new URLSearchParams(location.search);
    const [a, b] = p.split('/').slice(1);
    const view = $('#page-view');
    const page = (id, tab, t) => {
      for (const s of $$('.page')) s.classList.toggle('hidden', s.id !== id);
      if (was === 'chat' && tab !== 'chat' && currentTab === 'chat') { /* a chamada continua num quadradinho */ }
      currentTab = tab;
      document.body.dataset.page = tab;
      if (id !== 'page-view') drawn = '';
      title(t);
      nav();
      if (!$('#right').childElementCount) right(); // o app abriu nas conversas, onde essa coluna não aparece
      if (window.BzCall) BzCall.place();
      was = tab;
    };
    /** Tela que se desenha dentro de #page-view. */
    const draw = (tab, t, fn) => { page('page-view', tab, t); view.onclick = view.oninput = view.onchange = view.onsubmit = null; view.innerHTML = ''; view.className = 'page v-' + tab; drawn = p; fn(view); };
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
    else if (a === 'explorar') draw('explore', 'Explorar', (el) => BzPages.explore(el, q.get('q') || ''));
    else if (a === 'avisos') draw('notifs', 'Avisos', BzPages.notifs);
    else if (a === 'salvos') draw('saved', 'Salvos', BzPages.saved);
    else if (a === 'p' && b) draw('post', 'Publicação', (el) => BzPosts.page(el, b));
    else if (a === 'tag' && b) draw('tag', '#' + b, (el) => BzPages.tag(el, b));
    else if (a[0] === '@') draw('profile', a, (el) => BzPeople.page(el, a.slice(1)));
    else if (a === 'admin' && S.me.admin) draw('admin', 'Administração', BzSettings.admin);
    else if (a === 'entrar-no-app') { const c = q.get('c'); history.replaceState({}, '', '/'); route(); if (c) BzAuth.approve(c); return; }
    else if (a === 'convite') { history.replaceState({}, '', '/'); return route(); }
    else draw('none', 'Página não encontrada', (el) => { el.innerHTML = `<div class="card empty"><span class="big">${I.search}</span><b>Não achei essa página</b><a class="btn small" href="/">Ir pro início</a></div>`; });
    if (y) { let n = 0; const back = () => { window.scrollTo(0, y); if (Math.abs(scrollY - y) > 4 && ++n < 20) setTimeout(back, 60); }; back(); } else window.scrollTo(0, 0);
  }
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', (e) => { for (const d of $$('dialog[open]')) d.close(); route({ y: e.state ? e.state.y : 0 }); });
  let st = null;
  window.addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { if (S.me) history.replaceState({ ...history.state, y: scrollY }, ''); }, 150); }, { passive: true });

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-pub]')) return void BzPosts.write();
    if (t.closest('[data-pres]')) return void BzPeople.presence(t.closest('[data-pres]'));
    if (t.closest('[data-back]')) return void (history.length > 1 && history.state && was ? history.back() : go('/'));
    const mm = t.closest('[data-memenu]');
    if (mm) return menu(mm, [{ icon: BzProfile.avatar(S.me, 'xs'), label: S.me.name, hint: 'Ver meu perfil', run: () => go('/@' + S.me.handle) }, { icon: `<span class="status ${S.me.presence}"></span>`, label: 'Status e recado', run: () => setTimeout(() => BzPeople.presence(mm), 60) }, { icon: I.save, label: 'Salvos', run: () => go('/salvos') }, { icon: I.invite, label: 'Convidar', run: BzPages.invite }, { icon: I.gear, label: 'Ajustes', run: () => go('/ajustes') }, S.me.admin && { icon: I.shield, label: 'Administração', run: () => go('/admin') }]);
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
    while (box.childElementCount > 3) box.firstElementChild.remove();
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
    if (location.pathname === '/avisos' && document.hasFocus()) return void BzPages.notifs($('#page-view'));
    const what = `${ev.by.name} ${BzPages.phrase(ev)}`;
    const path = ev.post ? '/p/' + ev.post : ev.kind === 'story-react' ? '/avisos' : '/@' + ev.by.handle;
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
    badges = { notifs: 0, chat: 0 };
    $('#boot').classList.add('hidden');
    $('#app').classList.remove('hidden');
    shell();
    setBadge('notifs', me.unseen);
    BzLive.start();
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
    await api('POST', 'logout', {}).catch(() => {});
    leave();
  }
  async function boot() {
    applyLook();
    BzLogo.bind('[data-logo]');
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('[sw]', e.message));
    try { cfg = await api('GET', 'config'); } catch (e) {
      $('#boot').innerHTML = `<div class="empty"><b>${esc(e.message)}</b><button type="button" class="small">Tentar de novo</button></div>`;
      $('#boot button').onclick = () => location.reload();
      return;
    }
    let me = null;
    try { me = await api('GET', 'me'); } catch { /* ainda não entrou */ }
    if (me) return enter(me);
    const msg = sessionStorage.getItem('bz.msg') || '';
    sessionStorage.removeItem('bz.msg');
    BzAuth.show(cfg, msg);
  }
  setInterval(() => { if (S.me && document.visibilityState === 'visible') right(); }, 5 * 60000);
  window.addEventListener('resize', () => { if (S.me && !$('#right').childElementCount) right(); });
  return { boot, enter, leave, logout, check, setMe, route, nav, title, toast, right };
})();
BzApp.boot();
