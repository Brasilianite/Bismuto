/* Momentos: foto, vídeo ou texto que some em 24 horas. A fileira no topo do feed, quem está assistindo e quem está criando. */
const BzMoments = (() => {
  // as cinco cores são as do tema de quem publica: o momento guarda "tema-cor", e todo mundo vê do jeito que foi feito
  const WAS = { floresta: 'claro-1', lima: 'claro-2', oliva: 'claro-3', luz: 'claro-4', areia: 'claro-5' };
  const bgOf = (v) => { const [theme, n] = (WAS[v] || (/^[a-z]+-[1-5]$/.test(v) ? v : 'bismuto-1')).split('-'); return { theme, n }; };
  /** As reações embaixo do momento. A que a pessoa deu aparece sempre, mesmo fora da lista dela. */
  const rxBar = (mine) => {
    const list = BzReact.bar('posts');
    if (mine && !list.includes(mine)) list[list.length - 1] = mine;
    return list.map((k) => `<button type="button" data-k="${esc(k)}" class="${mine === k ? 'on' : ''}" aria-label="${esc(BzReact.label(k))}">${BzReact.get(k).icon}</button>`).join('') + `<button type="button" class="plus" data-plus title="Escolher outro emoji" aria-label="Escolher outro emoji">${BzReact.plus}</button>`;
  };
  const BG_NAME = ['', 'Escura', 'Principal', 'Forte', 'Clara', 'Suave'];
  const FOR = { all: 'Todos', following: 'Só quem eu sigo', friends: 'Só quem eu sigo e me segue' };
  /** O que dá pra fazer com os momentos de alguém. `done(saiu)` roda depois. */
  const choices = (p, done = () => {}) => [
    { icon: I.user, label: 'Ver perfil', run: () => { done(true); go('/@' + p.handle); } },
    { icon: p.muted ? I.sound : I.mute, label: p.muted ? 'Voltar a mostrar os momentos' : 'Silenciar os momentos', hint: p.muted ? '' : 'Vão pro fim da fila, sem destaque', run: async () => {
      try { list = await api('POST', `users/${p.handle}/mute`, { on: !p.muted }); saveChip(p.muted ? `Os momentos de ${first(p)} voltaram` : `Momentos de ${first(p)} silenciados`); draw(); done(!p.muted); } catch (e) { oops(e); done(false); }
    } },
    { icon: I.ban, label: 'Bloquear', bad: true, run: async () => done(await BzPeople.block(p)) },
  ];
  let list = [];
  async function tray() {
    try { list = await api('GET', 'stories'); } catch { return; }
    draw();
  }
  function draw() {
    const el = $('#tray');
    if (!el) return;
    const mine = list.find((x) => x.id === S.me.id);
    BzMotion.list(el, `<div class="ty me" data-k="me"><button type="button" class="${mine ? 'ring ' + (mine.state === 'new' ? '' : 'seen') : ''}" data-u="${mine ? S.me.handle : ''}" aria-label="${mine ? 'Ver meu momento' : 'Criar momento'}">${BzProfile.avatar(S.me, 'l')}</button><button type="button" class="plus" data-add aria-label="Criar momento">${I.plus}</button><span>Você</span></div>${list.filter((x) => x.id !== S.me.id).map((x) => `<div class="ty ${x.muted ? 'muted-mo' : ''}" data-k="${x.handle}"><button type="button" class="ring ${x.state === 'new' && !x.muted ? '' : 'seen'}" data-u="${x.handle}" aria-label="Momento de ${esc(x.name)}">${BzProfile.avatar(x, 'l')}</button><span>${esc(first(x))}</span></div>`).join('')}`);
    // segurar o de alguém, ou o botão direito, abre as opções
    const open = (b) => { const p = list.find((x) => x.handle === b.dataset.u); if (p && p.id !== S.me.id) menu(b, choices(p)); };
    let hold = null;
    const drop = () => { if (hold) { clearTimeout(hold.t); hold.b.classList.remove('held'); } hold = null; };
    el.onpointerdown = (e) => {
      drop();
      const b = e.target.closest('.ring[data-u]');
      if (!b || e.pointerType === 'mouse' || b.dataset.u === S.me.handle) return;
      const h = (hold = { b, x: e.clientX, y: e.clientY, on: false });
      h.t = setTimeout(() => { h.on = true; b.classList.add('held'); navigator.vibrate?.(12); }, 420);
    };
    el.onpointermove = (e) => { if (hold && !hold.on && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) drop(); };
    el.onpointercancel = drop;
    el.onpointerup = () => { const h = hold; drop(); if (h && h.on) { el.held = Date.now(); setTimeout(() => open(h.b)); } };
    el.oncontextmenu = (e) => {
      const b = e.target.closest('.ring[data-u]');
      if (!b) return;
      e.preventDefault();
      if (e.pointerType === 'mouse' || (!e.pointerType && !hold)) open(b);
    };
    el.onclick = (e) => {
      if (Date.now() - (el.held || 0) < 500) return; // soltou depois de segurar
      if (e.target.closest('[data-add]')) return create();
      const b = e.target.closest('[data-u]');
      if (b) return b.dataset.u ? watch(b.dataset.u) : create();
    };
  }

  // ---------- assistir ----------
  const TEXT_MS = 5500;
  /** `side`: 1 veio da pessoa de antes, -1 voltou da seguinte. `at`: o id do momento pra começar. */
  async function watch(handle, dlg = null, side = 0, at = 0) {
    let d;
    try { d = await api('GET', `users/${handle}/stories`); } catch (e) { return oops(e); }
    if (!d.items.length) { saveChip('Esse momento já saiu do ar', 'err'); if (dlg) dlg.close(); return void tray(); }
    const order = list.filter((x) => !x.muted).map((x) => x.handle);
    const mine = d.by.id === S.me.id;
    let i = Math.max(0, d.items.findIndex((x) => (at ? x.id === at : !x.seen)));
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
      const c = bgOf(m.bg);
      dlg.innerHTML = `<div class="mo mo-c${c.n} ${m.media ? 'pic' : ''}" data-theme="${c.theme}">
        <div class="mo-bars">${d.items.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"><b></b></i>`).join('')}</div>
        <header>${BzProfile.avatar(d.by, 's')}<a href="/@${d.by.handle}"><b>${esc(d.by.name)}</b></a><time>${ago(m.at)}</time>${m.audience === 'all' ? '' : `<span class="mo-for" title="${mine ? FOR[m.audience] || '' : 'Não é pra todo mundo'}">${I.friends}</span>`}<span class="spacer"></span>${vid ? `<button type="button" class="ib" data-m="snd" aria-label="Som">${I.sound}</button>` : ''}<button type="button" class="ib" data-m="${mine ? 'del' : 'more'}" aria-label="${mine ? 'Apagar momento' : 'Opções'}">${mine ? I.trash : I.dots}</button><button type="button" class="ib" data-m="x" aria-label="Fechar">${I.x}</button></header>
        ${m.media ? (vid ? `<video src="/media/${m.media.id}" playsinline autoplay></video>` : `<img src="/media/${m.media.id}" alt="Momento de ${esc(d.by.name)}" />`) : ''}
        ${m.text ? `<div class="mo-tx ${m.text.length > 120 ? 'long' : ''}">${esc(m.text)}</div>` : ''}
        <button type="button" class="mo-side l" data-m="prev" aria-label="Anterior"></button><button type="button" class="mo-side r" data-m="next" aria-label="Próximo"></button>
        <div class="mo-rain" aria-hidden="true"></div>
        <footer class="${mine ? 'my' : ''}">${mine ? `<button type="button" class="small" data-m="views">${I.eye}${m.views.length ? plural(m.views.length, 'pessoa viu', 'pessoas viram') : 'Ninguém viu ainda'}</button>`
    : `<div class="mo-rx">${rxBar(m.kind)}</div><form class="mo-say"><input maxlength="2000" placeholder="Responder ${esc(first(d.by))}" aria-label="Responder em particular" autocomplete="off" enterkeyhint="send" /><button class="ib" aria-label="Enviar resposta">${I.send}</button></form>`}</footer></div>`;
      const bar = $('.mo-bars .now b', dlg);
      const video = v();
      if (video) {
        video.onloadedmetadata = () => { ms = Math.min(60000, (video.duration || 10) * 1000); bar.style.animationDuration = ms + 'ms'; run(); };
        video.onerror = next;
        video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
      } else { bar.style.animationDuration = ms + 'ms'; run(); }
      turn(old, $('.mo', dlg), from, dir);
      rain($('.mo-rain', dlg), m.rx);
      const say = $('.mo-say', dlg);
      if (say) {
        const input = $('input', say);
        input.onfocus = () => pause(true);
        input.onblur = () => setTimeout(() => { if (!input.value.trim() && !say.contains(document.activeElement) && dlg.open && input.isConnected) pause(false); }, 80);
        input.onkeydown = (e) => e.stopPropagation(); // as setas andam no texto, e não nos momentos
        say.onsubmit = (e) => {
          e.preventDefault();
          const text = input.value.trim();
          if (!text) return input.focus();
          busy($('button', say), async () => {
            if (!(await BzChat.replyStory(d.by.id, m, text))) return;
            input.value = '';
            input.blur();
            saveChip('Resposta enviada na conversa');
            pause(false);
          });
        };
      }
      if (!mine && !m.seen) { m.seen = true; api('POST', `stories/${m.id}/seen`, {}).catch(() => {}); }
    }
    /** As reações que o momento já ganhou sobem de baixo, pra quem abrir. */
    function rain(box, rx) {
      const all = Object.entries(rx || {});
      if (!all.length || !box || !BzMotion.on()) return;
      const total = all.reduce((s, [, n]) => s + n, 0);
      const many = Math.min(34, 12 + total * 3);
      box.innerHTML = Array.from({ length: many }, (_, k) => {
        let at = ((k + 0.5) / many) * total;
        const kind = (all.find(([, n]) => (at -= n) <= 0) || all[0])[0];
        const r = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
        return `<i style="left:${r(2, 92)}%;--s:${r(24, 46)}px;--d:${r(2.4, 4.2)}s;--w:${r(0, 1.8)}s;--x:${r(-38, 38)}px;--r:${r(-50, 50)}deg">${BzReact.get(kind).icon}</i>`;
      }).join('');
      setTimeout(() => { if (box.isConnected) box.innerHTML = ''; }, 6500);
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
      const plus = e.target.closest('[data-plus]');
      if (plus) {
        pause(true);
        const shut = (x) => { if (x.newState !== 'closed') return; emojiPop.removeEventListener('toggle', shut); if (dlg.open) pause(false); };
        emojiPop.addEventListener('toggle', shut);
        return pickEmoji(plus, (k) => { emojiPop.hidePopover(); if (d.items[i] === m) send(plus, k); }, { own: true });
      }
      const rx = e.target.closest('[data-k]');
      if (rx) return send(rx, rx.dataset.k);
      function send(from, kind) {
        m.rx ||= {};
        if (m.kind) m.rx[m.kind] = Math.max(0, (m.rx[m.kind] || 1) - 1);
        if (m.kind !== kind) BzReact.count('posts', kind);
        m.kind = kind;
        $('.mo-rx', dlg).innerHTML = rxBar(kind);
        m.rx[m.kind] = (m.rx[m.kind] || 0) + 1;
        rain($('.mo-rain', dlg), { [m.kind]: 2 });
        BzSounds.play('like');
        BzPosts.burst(from.isConnected ? from : $('.mo-rx', dlg), m.kind);
        api('POST', `stories/${m.id}/seen`, { kind: m.kind }).catch(oops);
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
      pause(true);
      if (what === 'more') {
        const [see, hush, block] = choices({ ...d.by, muted: !!list.find((x) => x.id === d.by.id)?.muted }, (out) => (out ? dlg.close() : pause(false)));
        return menu(b, [see, hush, { icon: I.flag, label: 'Denunciar momento', run: () => BzPosts.report({ story: m.id }).addEventListener('close', () => pause(false)) }, block]);
      }
      if (what === 'views') { sheet(`${sheetTop('Quem viu')}<div class="plist">${m.views.length ? BzPeople.rows(m.views, (x) => (x.kind ? BzReact.get(x.kind).icon : ''), false) : '<p class="muted">Ninguém viu ainda.</p>'}</div>`, { onclose: () => pause(false) }); return; }
      if (what === 'del') {
        if (!(await ask({ title: 'Apagar momento?', text: 'Ele sai do ar agora.', action: 'Apagar' }))) return pause(false);
        try { await api('DELETE', 'stories/' + m.id); d.items.splice(i, 1); if (!d.items.length) return dlg.close(); show(Math.min(i, d.items.length - 1)); } catch (x) { oops(x); pause(false); }
      }
    };
    menuBox.addEventListener('toggle', (e) => { const other = () => $$('dialog[open]').some((x) => x !== dlg); if (e.newState === 'closed' && dlg.open && !other() && paused) setTimeout(() => { if (!other() && !dlg.contains(document.activeElement?.closest('.mo-say'))) pause(false); }, 60); });
    show(i, side);
  }

  // ---------- criar ----------
  function create(file) {
    const theme = BzThemes.get(S.look).id;
    const st = { bg: theme + '-1', file: null };
    const aud = store.get('moFor', 'all');
    const dlg = sheet(`${sheetTop('Novo momento')}<div class="mo-new"><div class="mo mo-c1" data-theme="${theme}" data-prev><textarea maxlength="300" placeholder="Escreva alguma coisa" aria-label="Texto do momento"></textarea></div></div>
      <div class="mo-tools"><div class="mo-bgs" role="radiogroup" aria-label="Cor de fundo">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="mo-c${n} ${n === 1 ? 'on' : ''}" data-theme="${theme}" data-bg="${theme}-${n}" title="${BG_NAME[n]}" aria-label="${BG_NAME[n]}"></button>`).join('')}</div><span class="spacer"></span><button type="button" class="small ghost" data-f>${I.photo}Foto ou vídeo</button></div>
      <div class="foot mo-foot"><label>Quem pode ver<select data-for>${Object.entries(FOR).map(([k, n]) => `<option value="${k}" ${k === aud ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button type="button" data-ok>Publicar momento</button></div><small class="muted">Some sozinho em 24 horas.</small>`, { cls: 'mo-dlg' });
    const prev = $('[data-prev]', dlg);
    const ta = $('textarea', dlg);
    const paint = () => {
      prev.className = `mo mo-c${bgOf(st.bg).n} ${st.file ? 'pic' : ''}`;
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
        await api('POST', 'stories', { text: ta.value, bg: st.bg, media, audience: $('[data-for]', dlg).value });
        store.set('moFor', $('[data-for]', dlg).value);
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
