/* Momentos: foto, vídeo ou texto que some em 24 horas. A fileira no topo do feed, quem está assistindo e quem está criando. */
const BzMoments = (() => {
  const BG = { floresta: '#F8F7F1', lima: '#26352B', oliva: '#fff', luz: '#26352B', areia: '#26352B' };
  let list = [];
  async function tray() {
    try { list = await api('GET', 'stories'); } catch { return; }
    draw();
  }
  function draw() {
    const el = $('#tray');
    if (!el) return;
    const mine = list.find((x) => x.id === S.me.id);
    BzMotion.list(el, `<div class="ty me" data-k="me"><button type="button" class="${mine ? 'ring ' + (mine.state === 'new' ? '' : 'seen') : ''}" data-u="${mine ? S.me.handle : ''}" aria-label="${mine ? 'Ver meu momento' : 'Criar momento'}">${BzProfile.avatar(S.me, 'l')}</button><button type="button" class="plus" data-add aria-label="Criar momento">${I.plus}</button><span>Você</span></div>${list.filter((x) => x.id !== S.me.id).map((x) => `<div class="ty" data-k="${x.handle}"><button type="button" class="ring ${x.state === 'new' ? '' : 'seen'}" data-u="${x.handle}" aria-label="Momento de ${esc(x.name)}">${BzProfile.avatar(x, 'l')}</button><span>${esc(first(x))}</span></div>`).join('')}`);
    el.onclick = (e) => {
      if (e.target.closest('[data-add]')) return create();
      const b = e.target.closest('[data-u]');
      if (b) return b.dataset.u ? watch(b.dataset.u) : create();
    };
  }

  // ---------- assistir ----------
  const TEXT_MS = 5500;
  /** `side`: 1 veio da pessoa de antes, -1 voltou da seguinte. */
  async function watch(handle, dlg = null, side = 0) {
    let d;
    try { d = await api('GET', `users/${handle}/stories`); } catch (e) { return oops(e); }
    if (!d.items.length) { saveChip('Esse momento já saiu do ar', 'err'); if (dlg) dlg.close(); return void tray(); }
    const order = list.map((x) => x.handle);
    const mine = d.by.id === S.me.id;
    let i = Math.max(0, d.items.findIndex((x) => !x.seen));
    let timer = 0, t0 = 0, spent = 0, ms = TEXT_MS, paused = false;
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'full mo-view';
      document.body.append(dlg);
      dlg.addEventListener('close', () => { if (dlg.stop) dlg.stop(); BzPosts.closePal(); setTimeout(() => dlg.remove(), 260); tray(); });
      dlg.showModal();
    }
    const v = () => $('video', dlg);
    const stop = () => clearTimeout(timer);
    dlg.stop = stop;
    function run() { stop(); if (paused || !dlg.open) return; t0 = performance.now(); timer = setTimeout(next, Math.max(60, ms - spent)); }
    function pause(on) {
      if (paused === on) return;
      paused = on;
      dlg.classList.toggle('paused', on);
      if (on) { spent += performance.now() - t0; stop(); v()?.pause(); } else { v()?.play().catch(() => {}); run(); }
    }
    dlg.pause = pause;
    const next = () => (i + 1 < d.items.length ? show(i + 1) : other(1));
    function other(step) {
      stop();
      const at = order.indexOf(handle) + step;
      // o meu fica fora da sequência: quem abre o próprio quer ver quem viu
      const to = mine || !order.includes(handle) ? null : list[at] && list[at].id !== S.me.id ? order[at] : null;
      return to ? watch(to, dlg, step) : dlg.close();
    }
    function show(n, from = 0) {
      const old = $('.mo', dlg);
      const dir = Math.sign(n - i);
      i = n;
      const m = d.items[i];
      const vid = m.media && m.media.type.startsWith('video/');
      ms = TEXT_MS + Math.min(5000, m.text.length * 25);
      spent = 0;
      paused = false;
      dlg.classList.remove('paused');
      dlg.innerHTML = `<div class="mo bg-${m.bg} ${m.media ? 'pic' : ''}" style="--ink:${m.media ? '#fff' : BG[m.bg]}">
        <div class="mo-bars">${d.items.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"><b></b></i>`).join('')}</div>
        <header>${BzProfile.avatar(d.by, 's')}<a href="/@${d.by.handle}"><b>${esc(d.by.name)}</b></a><time>${ago(m.at)}</time>${m.audience === 'friends' ? I.friends : ''}<span class="spacer"></span>${vid ? `<button type="button" class="ib" data-m="snd" aria-label="Som">${I.sound}</button>` : ''}<button type="button" class="ib" data-m="${mine ? 'del' : 'more'}" aria-label="${mine ? 'Apagar momento' : 'Opções'}">${mine ? I.trash : I.dots}</button><button type="button" class="ib" data-m="x" aria-label="Fechar">${I.x}</button></header>
        ${m.media ? (vid ? `<video src="/media/${m.media.id}" playsinline autoplay></video>` : `<img src="/media/${m.media.id}" alt="Momento de ${esc(d.by.name)}" />`) : ''}
        ${m.text ? `<div class="mo-tx ${m.text.length > 120 ? 'long' : ''}">${esc(m.text)}</div>` : ''}
        <button type="button" class="mo-side l" data-m="prev" aria-label="Anterior"></button><button type="button" class="mo-side r" data-m="next" aria-label="Próximo"></button>
        <footer>${mine ? `<button type="button" class="small" data-m="views">${I.eye}${m.views.length ? plural(m.views.length, 'pessoa viu', 'pessoas viram') : 'Ninguém viu ainda'}</button>`
    : `<div class="mo-rx">${Object.entries(REACT).map(([k, r]) => `<button type="button" data-k="${k}" class="${m.kind === k ? 'on' : ''}" aria-label="${r.name}">${r.icon}</button>`).join('')}</div><button type="button" class="ib" data-m="talk" aria-label="Responder em particular" title="Responder em particular">${I.chat}</button>`}</footer></div>`;
      const bar = $('.mo-bars .now b', dlg);
      const video = v();
      if (video) {
        video.onloadedmetadata = () => { ms = Math.min(60000, (video.duration || 10) * 1000); bar.style.animationDuration = ms + 'ms'; run(); };
        video.onerror = next;
        video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
      } else { bar.style.animationDuration = ms + 'ms'; run(); }
      turn(old, $('.mo', dlg), from, dir);
      if (!mine && !m.seen) { m.seen = true; api('POST', `stories/${m.id}/seen`, {}).catch(() => {}); }
    }
    /** De uma pessoa pra outra, a tela inteira passa pro lado. Na mesma pessoa, só o conteúdo. */
    function turn(old, now, from, dir) {
      if (!old || !BzMotion.on()) return;
      if (!from) return void $$(':scope > img, :scope > video, .mo-tx', now).forEach((x) => BzMotion.swap(x, { x: dir * 36, y: 0 }));
      const opts = { duration: 320, easing: 'cubic-bezier(.3, .8, .3, 1)' };
      $('video', old)?.pause();
      old.inert = true;
      dlg.append(old); // depois da nova: quem procura na janela acha a nova primeiro
      old.animate([{}, { transform: `translateX(${-from * 100}%) scale(.9)`, opacity: 0.3 }], { ...opts, fill: 'forwards' }).onfinish = () => old.remove();
      now.animate([{ transform: `translateX(${from * 100}%) scale(.9)`, opacity: 0.3 }, {}], opts);
    }
    let down = null;
    dlg.onpointerdown = (e) => { down = { t: performance.now(), x: e.clientX, y: e.clientY }; if (e.target.closest('.mo-side')) pause(true); };
    dlg.onpointerup = (e) => {
      if (!down) return;
      const g = down;
      down = null;
      if (e.clientY - g.y > 90) return dlg.close();
      if (e.target.closest('.mo-side')) { pause(false); g.long = performance.now() - g.t > 260; }
      dlg.held = g.long;
    };
    dlg.onpointercancel = () => { down = null; pause(false); };
    dlg.onkeydown = (e) => { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') i ? show(i - 1) : other(-1); if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); pause(!paused); } };
    dlg.onclick = async (e) => {
      const m = d.items[i];
      const rx = e.target.closest('[data-k]');
      if (rx) {
        for (const b of $$('.mo-rx button', dlg)) b.classList.toggle('on', b === rx);
        m.kind = rx.dataset.k;
        BzSounds.play('like');
        BzPosts.burst(rx, m.kind);
        return void api('POST', `stories/${m.id}/seen`, { kind: m.kind }).catch(oops);
      }
      if (e.target.closest('header a')) return dlg.close();
      const b = e.target.closest('[data-m]');
      if (!b) { if (e.target === dlg) dlg.close(); return; }
      const what = b.dataset.m;
      if (what === 'x') return dlg.close();
      if ((what === 'next' || what === 'prev') && dlg.held) { dlg.held = false; return; } // estava segurando pra pausar
      if (what === 'next') return next();
      if (what === 'prev') return i ? show(i - 1) : other(-1);
      if (what === 'snd') { const x = v(); x.muted = !x.muted; b.innerHTML = x.muted ? I.mute : I.sound; return; }
      if (what === 'talk') { dlg.close(); return BzPeople.talk(d.by); }
      pause(true);
      if (what === 'more') return menu(b, [{ icon: I.user, label: 'Ver perfil', run: () => { dlg.close(); go('/@' + d.by.handle); } }, { icon: I.ban, label: 'Bloquear', bad: true, run: async () => { if (await BzPeople.block(d.by)) dlg.close(); else pause(false); } }]);
      if (what === 'views') { sheet(`${sheetTop('Quem viu')}<div class="plist">${m.views.length ? BzPeople.rows(m.views, (x) => (x.kind ? REACT[x.kind].icon : ''), false) : '<p class="muted">Ninguém viu ainda.</p>'}</div>`, { onclose: () => pause(false) }); return; }
      if (what === 'del') {
        if (!(await ask({ title: 'Apagar momento?', text: 'Ele sai do ar agora.', action: 'Apagar' }))) return pause(false);
        try { await api('DELETE', 'stories/' + m.id); d.items.splice(i, 1); if (!d.items.length) return dlg.close(); show(Math.min(i, d.items.length - 1)); } catch (x) { oops(x); pause(false); }
      }
    };
    menuBox.addEventListener('toggle', (e) => { if (e.newState === 'closed' && dlg.open && !$('dialog[open].swal') && paused) setTimeout(() => { if (!$('dialog[open].swal')) pause(false); }, 60); });
    show(i, side);
  }

  // ---------- criar ----------
  function create(file) {
    const st = { bg: 'floresta', file: null, audience: 'all' };
    const dlg = sheet(`${sheetTop('Novo momento')}<div class="mo-new"><div class="mo bg-floresta" data-prev><textarea maxlength="300" placeholder="Escreva alguma coisa" aria-label="Texto do momento"></textarea></div></div>
      <div class="mo-tools"><div class="mo-bgs" role="radiogroup" aria-label="Cor de fundo">${Object.keys(BG).map((b) => `<button type="button" class="bg-${b} ${b === st.bg ? 'on' : ''}" data-bg="${b}" aria-label="${b}"></button>`).join('')}</div><span class="spacer"></span><button type="button" class="small ghost" data-f>${I.photo}Foto ou vídeo</button></div>
      <div class="foot"><label class="inline"><input type="checkbox" class="sw" data-fr /> Só amigos</label><span class="spacer"></span><button type="button" data-ok>Publicar momento</button></div><small class="muted">Some sozinho em 24 horas.</small>`, { cls: 'mo-dlg' });
    const prev = $('[data-prev]', dlg);
    const ta = $('textarea', dlg);
    const paint = () => {
      prev.className = `mo bg-${st.bg} ${st.file ? 'pic' : ''}`;
      prev.style.setProperty('--ink', st.file ? '#fff' : BG[st.bg]);
      $('img, video', prev)?.remove();
      if (st.file) prev.insertAdjacentHTML('afterbegin', st.file.kind === 'video' ? `<video src="${st.file.url}" autoplay loop muted playsinline></video>` : `<img src="${st.file.url}" alt="" />`);
      ta.placeholder = st.file ? 'Legenda (opcional)' : 'Escreva alguma coisa';
      if (st.file) BzMotion.swap(prev.firstElementChild, { y: 0 });
      $('.mo-bgs', dlg).classList.toggle('hidden', !!st.file);
      $('[data-f]', dlg).innerHTML = st.file ? `${I.x}Tirar` : `${I.photo}Foto ou vídeo`;
    };
    const use = async (f) => { try { st.file = await prepare(f); paint(); } catch (e) { oops(e); } };
    $('.mo-bgs', dlg).onclick = (e) => { const b = e.target.closest('[data-bg]'); if (!b) return; st.bg = b.dataset.bg; for (const x of $$('.mo-bgs button', dlg)) x.classList.toggle('on', x === b); paint(); };
    $('[data-f]', dlg).onclick = async () => { if (st.file) { st.file = null; return paint(); } const [f] = await chooseFiles('image/jpeg,image/png,image/webp,video/mp4,video/webm'); if (f) use(f); };
    prev.ondragover = (e) => e.preventDefault();
    prev.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) use(e.dataTransfer.files[0]); };
    ta.onpaste = (e) => { if (e.clipboardData.files[0]) { e.preventDefault(); use(e.clipboardData.files[0]); } };
    $('[data-ok]', dlg).onclick = (e) => busy(e.target, async () => {
      if (!ta.value.trim() && !st.file) throw new Error('Escreva alguma coisa ou escolha uma foto');
      const b = e.target;
      try {
        const media = st.file ? await upload(st.file, (p) => { b.textContent = `Enviando ${Math.round(p * 100)}%`; }) : undefined;
        await api('POST', 'stories', { text: ta.value, bg: st.bg, media, audience: $('[data-fr]', dlg).checked ? 'friends' : 'all' });
      } finally { b.textContent = 'Publicar momento'; }
      dlg.close();
      BzSounds.play('post');
      saveChip('Momento no ar');
      tray();
    });
    if (file) use(file);
    ta.focus();
  }
  let later = null;
  bz.on('live', (ev) => { if (ev.t === 'story' && $('#tray') && !$('.mo-view[open]')) { clearTimeout(later); later = setTimeout(tray, 400); } });
  return { tray, watch, create, get list() { return list; } };
})();
