/* Pessoas: o perfil, quem segue quem, editar o próprio e bloquear. */
const BzPeople = (() => {
  const followBtn = (p) => (p.me || p.id === S.me.id ? '' : `<button type="button" class="small ${p.following ? 'ghost' : ''} fol" data-follow="${p.handle}" aria-pressed="${!!p.following}">${p.following ? 'Seguindo' : p.back || p.follower ? 'Seguir de volta' : 'Seguir'}</button>`);
  /** Lista de pessoas. `extra(p)`: um desenho do lado da foto. */
  const rows = (list, extra = () => '', btn = true) => list.map((p) => `<div class="prow">${face(p)}<a class="b" href="/@${p.handle}"><b>${esc(p.name)}</b><small>@${p.handle}${p.near ? `, seguido por ${plural(p.near, 'pessoa que você segue', 'pessoas que você segue')}` : ''}</small>${p.bio ? `<span>${esc(p.bio)}</span>` : ''}</a>${extra(p) ? `<i class="rx">${extra(p)}</i>` : ''}${btn && 'following' in p || p.back !== undefined ? followBtn(p) : ''}</div>`).join('');

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-follow]');
    if (!b) return;
    e.preventDefault();
    const on = b.getAttribute('aria-pressed') !== 'true';
    const h = b.dataset.follow;
    const set = (v) => { for (const x of $$(`[data-follow="${h}"]`)) { x.setAttribute('aria-pressed', v); x.classList.toggle('ghost', v); x.textContent = v ? 'Seguindo' : 'Seguir'; } };
    set(on);
    try {
      await api('POST', `users/${h}/follow`, { on });
      if (location.pathname === '/@' + h) { const n = $('#page-view [data-n=followers] b'); const p = $('#page-view').person; if (n && p) { BzMotion.num(n, count((p.n.followers += on ? 1 : -1))); p.following = on; } }
    } catch (x) { set(!on); oops(x); }
  });

  /** Começa ou abre a conversa com a pessoa. */
  function talk(p) {
    go('/conversas');
    let tries = 0;
    const t = setInterval(() => {
      if (BzChat.ready) { clearInterval(t); BzChat.talk(p.id); } else if (++tries > 40) clearInterval(t);
    }, 150);
  }
  async function block(p) {
    if (!(await ask({ title: `Bloquear ${first(p)}?`, text: 'Vocês deixam de se seguir, param de ver as coisas um do outro e não conseguem conversar. A pessoa não recebe aviso.', action: 'Bloquear' }))) return false;
    try { await api('POST', `users/${p.handle}/block`, { on: true }); saveChip(`@${p.handle} bloqueado`); if (location.pathname !== '/') go('/'); BzFeed.reload(); return true; } catch (e) { oops(e); return false; }
  }

  /** Dá ou tira a administração, depois de confirmar. Devolve os dados novos da administração, ou null se não mudou. */
  async function rank(p) {
    const yes = p.admin ? await ask({ title: `Tirar ${first(p)} da administração?`, text: 'A pessoa continua com a conta dela, só deixa de administrar.', action: 'Tirar' })
      : await ask({ title: `Tornar ${first(p)} admin?`, text: 'A pessoa vai poder apagar publicações, suspender contas, escolher outros admins e atualizar o Bismuto.', action: 'Tornar admin' });
    if (!yes) return null;
    try { const d = await api('PUT', 'admin/users/' + p.handle, { admin: !p.admin }); saveChip(p.admin ? `${first(p)} não administra mais` : `${first(p)} agora é admin`); return d; } catch (e) { oops(e); return null; }
  }

  /** Quem trocou de chave volta a todas as conversas de uma vez, sem cada pessoa ter que confirmar. Só pra quem administra. */
  async function unlock(p) {
    const call = async (...a) => { const r = await bz.chat(...a); if (!r.ok) throw new Error(r.error); return r.data; };
    let code;
    try { code = await call('codeOf', p.id); } catch (e) { return oops(e); }
    const ok = await swal({ icon: 'warning', title: `Destrancar ${first(p)} em tudo?`, confirm: 'Confirmei, destrancar', html: `${esc(first(p))} volta a todas as conversas em que já estava, com as mensagens antigas, e ninguém mais precisa confirmar.<p>Antes, ligue ou fale de perto e pergunte se trocou de aparelho. O código de segurança dela, que aparece em Códigos de segurança na conversa, tem que ser este:</p><p><code>${esc(code)}</code></p><p>Se não for a pessoa, quem estiver com a conta vai ler as conversas dela.</p>` });
    if (!ok.ok) return;
    try { await call('vouch', p.id, code); saveChip(`Pronto, as conversas de ${first(p)} destrancaram`); } catch (e) { oops(e); }
  }

  // ---------- perfil ----------
  async function page(el, handle, tab = '') {
    el.innerHTML = '<div class="skel" style="height:210px"></div><div class="skel" style="height:160px;margin-top:14px"></div>';
    let p;
    const wall = (h, t) => `users/${encodeURIComponent(h)}/posts?tab=${t}`;
    const early = api('GET', wall(handle, tab)).catch(() => null); // as publicações vêm junto com o perfil, sem esperar por ele
    try { p = await api('GET', 'users/' + encodeURIComponent(handle)); } catch (e) { el.innerHTML = `<div class="card empty"><span class="big">${I.user}</span><b>${esc(e.message)}</b><p>O @ pode ter mudado ou a conta foi excluída.</p><a class="btn small" href="/explorar">Procurar gente</a></div>`; return false; }
    el.person = p;
    if (p.wall) { el.innerHTML = `<div class="card empty">${BzProfile.avatar(p, 'xl')}<b>${esc(p.name)}</b><p>Você não pode ver este perfil.</p></div>`; return; }
    const bday = new Date(p.created).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    el.innerHTML = `<div class="card prof"><div class="cover">${p.cover ? `<img src="${p.cover}" alt="" />` : facets(p.id)}</div>
      <div class="prof-in"><div class="prof-top"><button type="button" class="pic ${p.story ? 'ring ' + (p.story === 'new' ? '' : 'seen') : ''}" data-pic aria-label="${p.story ? 'Ver momento' : 'Ver foto'}">${face(p, 'xl', false)}</button><span class="spacer"></span>
        ${p.me ? `<button type="button" class="small ghost" data-edit>${I.edit}Editar perfil</button>` : p.blocked ? '<button type="button" class="small ghost" data-unblock>Desbloquear</button>' : `<button type="button" class="ib" data-talk title="Conversar" aria-label="Conversar">${I.chat}</button>${followBtn(p)}`}
        ${BzPages.again}<button type="button" class="ib" data-more aria-label="Mais opções" aria-haspopup="menu">${I.dots}</button></div>
        <h1>${esc(p.name)}${BzProfile.seals(p)}</h1><div class="muted">@${p.handle}${p.follower ? '<span class="tag">Segue você</span>' : ''}</div>
        ${p.mood ? `<p class="mood">${esc(p.mood)}</p>` : p.me ? '<button type="button" class="mood add" data-mood>Deixar um recado</button>' : ''}
        ${p.bio ? `<p class="bio">${rich(p.bio)}</p>` : ''}
        <div class="facts">${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noreferrer nofollow">${I.link}${esc(p.link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''}<span>${I.crystal}No Bismuto desde ${bday}</span></div>
        <div class="nums"><span><b>${count(p.n.posts)}</b> ${p.n.posts === 1 ? 'publicação' : 'publicações'}</span><button type="button" data-n="followers"><b>${count(p.n.followers)}</b> ${p.n.followers === 1 ? 'seguidor' : 'seguidores'}</button><button type="button" data-n="following"><b>${count(p.n.following)}</b> seguindo</button></div>
        ${p.mutual.length ? `<div class="mutual">${p.mutual.map((m) => BzProfile.avatar(m, 'xs')).join('')}<span class="muted">Seguido por ${p.mutual.map((m) => esc(first(m))).join(', ')}</span></div>` : ''}
        ${p.badges.length || p.me ? `<div class="bdg-row" data-bdg>${BzBadges.row(p.badges)}${p.me ? '<button type="button" class="link">Conquistas</button>' : ''}</div>` : ''}</div>
      <div class="seg flat" role="tablist">${[['', 'Publicações'], ['replies', 'Comentários'], ['media', 'Fotos e vídeos']].map(([k, t]) => `<button type="button" role="tab" data-tab="${k}">${t}</button>`).join('')}</div></div>`;
    BzMotion.arrive(el.children);
    const who = { ...p, id: p.id };
    const tabs = {}; // cada aba só é buscada quando a pessoa abre, e depois fica pronta
    const show = (t) => {
      el.tab = t;
      BzMotion.tabs($$('.seg [data-tab]', el), (b) => b.dataset.tab === t);
      for (const k in tabs) tabs[k].classList.toggle('hidden', k !== t);
      if (tabs[t]) return void BzMotion.swap(tabs[t]);
      return make(t);
    };
    const make = (t) => {
      const box = tabs[t] = Object.assign(document.createElement('div'), { className: t === el.tab ? 'list' : 'list hidden' });
      box.dataset.list = t;
      el.append(box);
      if (p.blocked) { box.innerHTML = '<div class="card empty"><b>Você bloqueou esta pessoa</b></div>'; return; }
      return BzPages.stream(box, wall(p.handle, t), {
        early: t === tab ? early : null,
        grid: t === 'media',
        empty: p.me ? (t ? '<b>Nada por aqui ainda</b>' : `<span class="big">${I.crystal}</span><b>Sua página está esperando</b><p>Publique uma foto, um pensamento ou uma enquete.</p><button type="button" class="small" data-write>Publicar</button>`) : '<b>Nada por aqui ainda</b>',
      });
    };
    el.onclick = async (e) => {
      const t = e.target.closest('.prof [data-tab]');
      if (t) return show(t.dataset.tab);
      if (e.target.closest('[data-write]')) return BzPosts.write();
      if (!e.target.closest('.prof')) return;
      if (e.target.closest('[data-pic]')) return p.story ? BzMoments.watch(p.handle) : p.photo ? BzPosts.viewer([{ id: p.photo.replace('/media/', ''), type: 'image/' }]) : p.me && edit();
      if (e.target.closest('[data-edit]')) return edit();
      if (e.target.closest('[data-mood]')) return mood();
      if (e.target.closest('[data-talk]')) return talk(who);
      if (e.target.closest('[data-unblock]')) { try { await api('POST', `users/${p.handle}/block`, { on: false }); BzApp.refresh(); } catch (x) { oops(x); } return; }
      if (e.target.closest('[data-badge], [data-bdg]')) return BzBadges.open(p.badges, p.me);
      const n = e.target.closest('[data-n]');
      if (n) return people(p, n.dataset.n);
      const m = e.target.closest('[data-more]');
      if (m) menu(m, [
        { icon: I.link, label: 'Copiar link do perfil', run: () => shareLink(`${siteUrl()}/@${p.handle}`, p.name) },
        p.me && { icon: I.save, label: 'Salvos', run: () => go('/salvos') },
        p.me && { icon: I.gear, label: 'Ajustes', run: () => go('/ajustes') },
        S.me.admin && !p.me && { icon: I.shield, label: p.admin ? 'Tirar da administração' : 'Tornar administrador', run: async () => { if (await rank(p)) BzApp.refresh(); } },
        S.me.admin && !p.me && { icon: I.lock, label: 'Destrancar conversas', run: () => unlock(p) },
        !p.me && { icon: I.flag, label: 'Denunciar', run: () => BzPosts.report({ user: p.handle }) },
        !p.me && !p.blocked && { icon: I.ban, label: 'Bloquear', bad: true, run: () => block(p) },
      ]);
    };
    return show(tab);
  }
  async function people(p, side) {
    let list;
    try { list = await api('GET', `users/${p.handle}/${side}`); } catch (e) { return oops(e); }
    const dlg = sheet(`${sheetTop(side === 'followers' ? 'Seguidores' : 'Seguindo')}${list.length > 8 ? '<input type="search" placeholder="Procurar" aria-label="Procurar" />' : ''}<div class="plist">${rows(list) || `<p class="muted">${side === 'followers' ? 'Ninguém segue ainda.' : 'Não segue ninguém ainda.'}</p>`}</div>`);
    const q = $('input', dlg);
    if (q) q.oninput = () => { const f = BzEmojis.fold(q.value); $('.plist', dlg).innerHTML = rows(list.filter((x) => BzEmojis.fold(x.name + ' ' + x.handle).includes(f))) || '<p class="muted">Ninguém com esse nome.</p>'; };
    dlg.addEventListener('click', (e) => { if (e.target.closest('a')) dlg.close(); });
  }

  // ---------- editar ----------
  function edit() {
    const me = S.me;
    const ch = {};
    const dlg = sheet(`${sheetTop('Editar perfil')}<div class="ed-pics"><button type="button" class="cover" data-cover aria-label="Trocar capa">${me.cover ? `<img src="${me.cover}" alt="" />` : facets(me.id)}<i>${I.camera}</i></button><button type="button" class="ed-av" data-photo aria-label="Trocar foto">${BzProfile.avatar(me, 'xl')}<i>${I.camera}</i></button></div>
      <div class="inline ed-rm"><button type="button" class="link" data-nophoto>Tirar foto</button><button type="button" class="link" data-nocover>Tirar capa</button></div>
      <label>Nome<input name="name" maxlength="40" value="${esc(me.name)}" autocomplete="name" /></label>
      <label>Seu @<input name="handle" maxlength="20" value="${esc(me.handle)}" autocapitalize="off" autocomplete="off" spellcheck="false" /><span class="hint muted" data-hh></span></label>
      <label>Sobre você<textarea name="bio" rows="3" maxlength="200" placeholder="O que você curte, onde vive, o que faz">${esc(me.bio)}</textarea></label>
      <label>Link<input name="link" maxlength="200" value="${esc(me.link)}" placeholder="seusite.com" inputmode="url" /></label>
      <div class="foot"><button value="no" class="ghost">Cancelar</button><button type="button" data-ok>Salvar</button></div>`);
    const f = $('form', dlg);
    handleCheck(f.handle, $('[data-hh]', dlg), me.handle);
    const pic = async (what) => {
      const cv = await cropPhoto(what === 'photo' ? { width: 512, title: 'Ajustar foto' } : { width: 1500, ratio: 3, title: 'Ajustar capa' });
      if (!cv) return;
      let blob = await toBlob(cv, 'image/webp', 0.9);
      if (blob.type !== 'image/webp') blob = await toBlob(cv, 'image/jpeg', 0.9);
      ch[what] = { blob, w: cv.width, h: cv.height };
      const box = $(what === 'photo' ? '.ed-av .av' : '[data-cover]', dlg);
      const img = `<img src="${URL.createObjectURL(blob)}" alt="" />`;
      if (what === 'photo') box.innerHTML = img; else box.innerHTML = img + `<i>${I.camera}</i>`;
    };
    $('[data-photo]', dlg).onclick = () => pic('photo');
    $('[data-cover]', dlg).onclick = () => pic('cover');
    $('[data-nophoto]', dlg).onclick = () => { ch.photo = ''; $('.ed-av .av', dlg).outerHTML = BzProfile.avatar({ ...me, photo: '' }, 'xl'); };
    $('[data-nocover]', dlg).onclick = () => { ch.cover = ''; $('[data-cover]', dlg).innerHTML = facets(me.id) + `<i>${I.camera}</i>`; };
    $('[data-ok]', dlg).onclick = (e) => busy(e.target, async () => {
      const body = {};
      for (const k of ['name', 'handle', 'bio', 'link']) if (f[k].value.trim() !== me[k]) body[k] = f[k].value.trim();
      for (const k of ['photo', 'cover']) if (ch[k] !== undefined) body[k] = ch[k] ? await upload(ch[k]) : '';
      const was = me.handle;
      BzApp.setMe(await api('PUT', 'me', body));
      dlg.close();
      saveChip('Perfil salvo');
      if (location.pathname === '/@' + was) go('/@' + S.me.handle, { replace: true });
    });
  }
  /** Diz na hora se o @ está livre. */
  function handleCheck(input, out, mine = '') {
    let t = null;
    input.addEventListener('input', () => {
      input.value = input.value.toLowerCase().normalize('NFD').replace(/[^a-z0-9_.]/g, '');
      clearTimeout(t);
      out.textContent = '';
      out.classList.remove('err');
      const h = input.value;
      if (!h || h === mine) return;
      t = setTimeout(async () => { try { await api('GET', 'handle?h=' + encodeURIComponent(h)).then((r) => { if (input.value !== h) return; out.classList.toggle('err', !r.ok); out.textContent = r.ok ? `@${h} está livre` : r.error; }); } catch (e) { out.textContent = e.message; out.classList.add('err'); } }, 350);
    });
  }
  /** O recado: uma frase curta que aparece do lado da pessoa. Quem escreve é ela, sempre. */
  function mood() {
    const me = S.me;
    const dlg = sheet(`${sheetTop('Seu recado')}<div class="inline"><input name="mood" maxlength="80" value="${esc(me.mood || '')}" placeholder="Ouvindo o disco novo, viajando, de férias" aria-label="Recado" /><button type="button" class="ib" data-e aria-label="Emoji">${I.smile}</button></div>
      <label>Some em<select name="h"><option value="0">Só quando eu tirar</option><option value="1">1 hora</option><option value="4">4 horas</option><option value="24" selected>1 dia</option><option value="168">1 semana</option></select></label>
      <div class="foot">${me.mood ? '<button type="button" class="ghost" data-rm>Tirar recado</button>' : '<button value="no" class="ghost">Cancelar</button>'}<button type="button" data-ok>Salvar</button></div>`);
    const f = $('form', dlg);
    const save = (e, m) => busy(e.target, async () => { BzApp.setMe(await api('PUT', 'me', { mood: m, moodHours: Number(f.h.value) })); dlg.close(); saveChip(m ? 'Recado no ar' : 'Recado tirado'); if (location.pathname === '/@' + S.me.handle) go(location.pathname, { replace: true }); });
    $('[data-e]', dlg).onclick = (e) => pickEmoji(e.currentTarget, (x) => f.mood.setRangeText(x, f.mood.selectionStart, f.mood.selectionEnd, 'end'));
    $('[data-ok]', dlg).onclick = (e) => save(e, f.mood.value.trim());
    if (me.mood) $('[data-rm]', dlg).onclick = (e) => save(e, '');
    f.mood.focus();
  }
  async function presence(anchor) {
    const hue = { online: '', away: '', dnd: '', invisible: '' };
    menu(anchor, [...Object.keys(hue).map((k) => ({ icon: `<span class="status ${k}"></span>`, label: BzProfile.PRESENCE[k].label, hint: BzProfile.PRESENCE[k].hint, on: S.me.presence === k, run: async () => { try { BzApp.setMe(await api('PUT', 'me', { presence: k })); } catch (e) { oops(e); } } })), { icon: I.chat, label: S.me.mood ? 'Mudar recado' : 'Deixar um recado', run: mood }, { icon: I.out, label: 'Sair', run: () => BzApp.logout() }]);
  }

  // mudou de foto, nome ou presença: muda em todo lugar da tela
  bz.on('live', (ev) => {
    if (ev.t !== 'person') return;
    for (const n of $$(`.avwrap[data-p="${ev.p.id}"]`)) n.innerHTML = BzProfile.avatar(ev.p, n.dataset.cls) + BzProfile.dot(ev.p);
    if (ev.p.id === S.me.id && (ev.p.name !== S.me.name || ev.p.photo !== S.me.photo || ev.p.on !== S.me.presence || ev.p.admin !== S.me.admin || ev.p.backup !== S.me.backup)) BzApp.check();
  });
  return { rows, followBtn, page, talk, block, rank, unlock, edit, mood, presence, handleCheck };
})();
