/* Ajustes da pessoa e a administração do Bismuto. */
const BzSettings = (() => {
  const TABS = [['conta', 'Conta', I.user], ['aparencia', 'Aparência', I.look], ['avisos', 'Avisos e sons', I.bell], ['conversas', 'Conversas', I.chat], ['privacidade', 'Privacidade', I.lock]];
  const sw = (key, label, hint, on) => `<label class="inline sw-row"><span>${label}<small>${hint}</small></span><input type="checkbox" class="sw" data-c="${key}" ${on ? 'checked' : ''} /></label>`;
  const row = (icon, label, hint, btn) => `<div class="srow">${icon}<span class="b"><b>${label}</b><small>${hint}</small></span>${btn}</div>`;
  let tab = 'conta';
  function show(t) {
    tab = TABS.some(([k]) => k === t) ? t : 'conta';
    $('#cfgTabs').innerHTML = TABS.map(([k, n, i]) => `<a href="/ajustes/${k}" role="tab" class="${k === tab ? 'on' : ''}" aria-selected="${k === tab}">${i}${n}</a>`).join('');
    $('#cfgTabs .on').scrollIntoView({ block: 'nearest', inline: 'center' });
    $('#cfgSound').classList.toggle('hidden', tab !== 'avisos');
    const el = $('#cfgBody');
    const c = S.cfg;
    if (tab === 'conta') {
      el.innerHTML = `<div class="card">${row(BzProfile.avatar(S.me), esc(S.me.name), '@' + S.me.handle, `<button type="button" class="small ghost" data-x="edit">${I.edit}Editar</button>`)}
        ${row(I.chat, 'Recado', S.me.mood ? esc(S.me.mood) : 'Uma frase do lado do seu nome', `<button type="button" class="small ghost" data-x="mood">${S.me.mood ? 'Mudar' : 'Escrever'}</button>`)}
        ${row(I.lock, 'Senha', `Mando um link pra ${esc(S.me.email)}`, '<button type="button" class="small ghost" data-x="pass">Trocar</button>')}</div>
        <div class="card"><h2>Onde você está conectado</h2><div id="sess"><div class="skel" style="height:90px"></div></div></div>
        <div class="card">${row(I.invite, 'Convidar', 'Traga quem você gosta', '<button type="button" class="small ghost" data-invite>Convidar</button>')}
        ${bz.native ? row(I.device, 'App de computador', `Versão ${esc(bz.native.version)}. Atualiza pelo GitHub, só quando você quiser`, '<button type="button" class="small ghost" data-x="appup">Procurar atualização</button>') : row(I.device, 'App pro Windows', 'Fica na bandeja e avisa mesmo com o navegador fechado', '<a class="btn small ghost" href="https://github.com/Brasilianite/Bismuto/releases/latest" target="_blank" rel="noreferrer">Baixar</a>')}
        ${row(I.out, 'Sair', 'Só deste aparelho. As conversas ficam guardadas aqui', '<button type="button" class="small ghost" data-x="out">Sair</button>')}</div>
        <div class="card">${row(I.down, 'Baixar meus dados', 'Perfil, publicações, quem você segue. As conversas são cifradas e não entram', '<button type="button" class="small ghost" data-x="export">Baixar</button>')}
        ${row(I.trash, 'Excluir conta', 'Apaga tudo e não tem volta', '<button type="button" class="small danger" data-x="erase">Excluir</button>')}</div>${BzAuth.foot()}`;
      sessions();
    }
    if (tab === 'aparencia') {
      const now = BzThemes.season();
      el.innerHTML = `<div class="card"><h2>Tema</h2><div class="themes">${[['auto', 'Igual ao aparelho'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([k, n]) => `<button type="button" class="th th-${k} ${c.look.theme === k ? 'on' : ''}" data-theme-set="${k}" aria-pressed="${c.look.theme === k}"><i><b></b><b></b><b></b></i>${n}</button>`).join('')}</div></div>
        <div class="card"><h2>Datas comemorativas</h2>${sw('look.seasons', 'Vestir a logo nas datas', now ? `Agora é ${now.name}, até ${BzThemes.rangeText(now).split(' a ').pop()}` : 'Natal, Carnaval, Festa Junina e outras', c.look.seasons !== false)}${sw('look.snow', 'Neve no Natal', 'Ela se junta no fundo da tela. Toque pra tirar com a pá', c.look.snow !== false)}
        <div class="seas">${BzThemes.SEASONS.filter((s, i, a) => a.findIndex((x) => x.art === s.art) === i).map((s) => `<button type="button" data-try="${s.art}" class="${S.season === s.art ? 'on' : ''}" title="Ver a logo de ${s.name}"><img src="/images/logo-${s.art}.png" alt="" loading="lazy" /><small>${s.name}</small></button>`).join('')}</div><small class="muted">Toque numa data pra experimentar. Volta ao normal sozinha quando você recarregar.</small></div>
        <div class="card"><h2>Detalhes</h2>${sw('look.mouse', 'Mouse da Brasilianite', 'Troca a setinha pela da marca, no computador', c.look.mouse !== false)}${sw('feed.autoplay', 'Vídeos tocam sozinhos', 'Sem som, enquanto estão na tela', c.feed.autoplay !== false)}</div>`;
    }
    if (tab === 'avisos') {
      const p = 'Notification' in window ? Notification.permission : 'none';
      el.innerHTML = `<div class="card">${sw('notify', 'Me avisar', 'Reações, comentários, gente nova e mensagens, com o Bismuto aberto', c.notify !== false)}
        ${p === 'default' ? row(I.bell, 'Avisos do navegador', 'Pra saber mesmo em outra aba', '<button type="button" class="small" data-x="allow">Ligar</button>') : p === 'denied' ? row(I.bell, 'Avisos do navegador', 'Estão bloqueados. Libere no cadeado do lado do endereço', '') : ''}</div>`;
      BzSounds.render();
      BzDevices.render?.();
    }
    if (tab === 'conversas') {
      el.innerHTML = `<div class="card">${row(I.lock, 'Senha das conversas', BzChat.vault ? 'Ligada. Com ela você abre suas conversas em outro aparelho' : 'Sem ela, se perder este aparelho você perde o histórico', `<button type="button" class="small ${BzChat.vault ? 'ghost' : ''}" data-x="vault" ${BzChat.ready ? '' : 'disabled'}>${BzChat.vault ? 'Trocar' : 'Criar'}</button>`)}
        <p class="muted">Suas conversas são cifradas de ponta a ponta. Nem quem hospeda o Bismuto consegue ler, e por isso ninguém consegue recuperar essa senha pra você.</p></div>
        <div class="card">${sw('chat.enterSends', 'Enter envia', 'Desligado, Enter pula linha e Ctrl com Enter envia', c.chat.enterSends !== false)}${sw('chat.links', 'Vídeos dentro da conversa', 'YouTube, Vimeo e TikTok tocam sem sair daqui', c.chat.links !== false)}${sw('chat.animations', 'Animar as mensagens', 'Elas chegam e saem em movimento', c.chat.animations !== false)}${sw('call.joinMuted', 'Entrar nas chamadas sem som', 'Seu microfone começa desligado', !!c.call.joinMuted)}</div>`;
    }
    if (tab === 'privacidade') {
      el.innerHTML = `<div class="card"><h2>Quem pode começar uma conversa</h2><div class="opts"><label class="inline"><input type="radio" name="dm" value="all" ${S.me.prefs.dm === 'all' ? 'checked' : ''} /> Todo mundo do Bismuto</label><label class="inline"><input type="radio" name="dm" value="follow" ${S.me.prefs.dm === 'follow' ? 'checked' : ''} /> Só quem eu sigo</label></div></div>
        <div class="card"><h2>Bloqueados</h2><div id="blks"><div class="skel" style="height:60px"></div></div></div>
        <div class="card"><h2>Bom saber</h2><ul class="know"><li>O Bismuto é fechado: só vê as publicações quem tem conta.</li><li>As fotos são refeitas no seu aparelho antes de subir, então o local e os dados da câmera não vão junto.</li><li>Dá pra deixar cada publicação ou momento só pra amigos, que são as pessoas que você segue e te seguem de volta.</li></ul></div>`;
      blocks();
    }
  }
  async function sessions(list) {
    try { list ||= await api('GET', 'sessions'); } catch (e) { return oops(e); }
    const box = $('#sess');
    if (!box) return;
    const name = (a) => { const os = /Windows/.test(a) ? 'Windows' : /Android/.test(a) ? 'Android' : /iPhone|iPad/.test(a) ? 'iPhone ou iPad' : /Mac OS/.test(a) ? 'Mac' : /Linux/.test(a) ? 'Linux' : 'Aparelho'; const b = /^Bismuto\//.test(a) || /Electron/.test(a) ? 'App do Bismuto' : /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /Firefox/.test(a) ? 'Firefox' : /Chrome/.test(a) ? 'Chrome' : /Safari/.test(a) ? 'Safari' : 'Navegador'; return `${b} no ${os}`; };
    box.innerHTML = list.map((s) => row(I.device, name(s.agent || ''), s.here ? 'Este aparelho' : `Usado ${ago(s.seen) === 'agora' ? 'agora' : 'há ' + ago(s.seen)}`, s.here ? '' : `<button type="button" class="small ghost" data-end="${esc(s.id)}">Encerrar</button>`)).join('') + (list.length > 1 ? '<button type="button" class="link" data-end="">Encerrar todos os outros</button>' : '');
  }
  async function blocks() {
    let l;
    try { l = await api('GET', 'blocks'); } catch (e) { return oops(e); }
    if ($('#blks')) $('#blks').innerHTML = l.length ? l.map((p) => row(BzProfile.avatar(p, 's'), esc(p.name), '@' + p.handle, `<button type="button" class="small ghost" data-un="${p.handle}">Desbloquear</button>`)).join('') : '<p class="muted">Você não bloqueou ninguém.</p>';
  }
  const page = $('#page-config');
  page.addEventListener('change', async (e) => {
    const k = e.target.dataset.c;
    if (k) {
      const [a, b] = k.split('.');
      await bz.saveConfig(b ? { [a]: { [b]: e.target.checked } } : { [a]: e.target.checked });
      if (a === 'look') { if (S.cfg.look.try) delete S.cfg.look.try; applyLook(); show(tab); }
    }
    if (e.target.name === 'dm') { try { BzApp.setMe(await api('PUT', 'me', { prefs: { dm: e.target.value } })); saveChip('Salvo'); } catch (x) { oops(x); } }
  });
  page.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-theme-set]');
    if (t) { await BzMotion.fade(() => { bz.saveConfig({ look: { theme: t.dataset.themeSet } }); applyLook(); show(tab); }); return; }
    const s = e.target.closest('.seas [data-try]');
    if (s) { S.cfg.look.try = S.season === s.dataset.try && S.cfg.look.try ? '' : s.dataset.try; applyLook(); show(tab); if (S.season) BzLogo.play($('.side [data-logo]')?.offsetParent ? $('.side [data-logo]') : s.querySelector('img'), BzLogo.which(S.season, new Date()), S.season); return; }
    const end = e.target.closest('[data-end]');
    if (end) return void busy(end, async () => { sessions(await api('DELETE', 'sessions', { id: end.dataset.end })); saveChip('Encerrado'); });
    const un = e.target.closest('[data-un]');
    if (un) return void busy(un, async () => { await api('POST', `users/${un.dataset.un}/block`, { on: false }); blocks(); });
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const k = x.dataset.x;
    if (k === 'edit') BzPeople.edit();
    if (k === 'mood') BzPeople.mood();
    if (k === 'vault') BzChat.passwordDialog();
    if (k === 'allow') { await Notification.requestPermission(); show(tab); }
    if (k === 'appup') bz.native.update();
    if (k === 'pass') busy(x, async () => { await BzAuth.reset(); saveChip('Link enviado. Olhe seu e-mail', '', 4000); });
    if (k === 'out') BzApp.logout();
    if (k === 'export') busy(x, async () => { const d = await api('GET', 'me/export'); const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })), download: `bismuto-${S.me.handle}.json` }); a.click(); });
    if (k === 'erase') {
      if (!(await ask({ title: 'Excluir sua conta?', text: 'Suas publicações, momentos, comentários e conversas somem agora, pra todo mundo. Não tem como voltar atrás.', action: 'Excluir minha conta' }))) return;
      const idToken = await BzAuth.again().catch((x2) => { oops(x2); return null; });
      if (!idToken) return;
      const id = S.me.id;
      busy(x, async () => { await api('DELETE', 'me', { idToken }); await BzAuth.erase(); await bz.forget(id); BzApp.leave('Conta excluída'); });
    }
  });

  // ---------- administração ----------
  async function admin(el) {
    el.innerHTML = BzPages.head('Administração') + '<div class="skel" style="height:300px"></div>';
    let d;
    try { d = await api('GET', 'admin'); } catch (e) { el.innerHTML = BzPages.head('Administração') + `<div class="card empty"><b>${esc(e.message)}</b></div>`; return; }
    const draw = () => {
      el.innerHTML = `${BzPages.head('Administração')}<div class="card stats"><span><b>${count(d.n.people)}</b>pessoas</span><span><b>${count(d.n.week)}</b>ativas na semana</span><span><b>${count(d.n.posts)}</b>publicações</span></div>
        ${d.reports.length ? `<div class="card"><h2>Denúncias</h2>${d.reports.map((r) => `<div class="rep"><p><b>${esc(r.by ? r.by.name : 'Alguém')}</b> denunciou ${r.post ? 'uma publicação de ' : ''}<a href="/@${r.user.handle}">@${r.user.handle}</a> <time class="muted">${ago(r.at)}</time></p><p>${esc(r.reason)}</p>${r.post ? `<a class="p-quote" href="/p/${r.post.id}"><span class="p-text">${esc(r.post.text || 'Publicação sem texto')}</span></a>` : ''}<div class="inline"><button type="button" class="small ghost" data-rep="${r.id}">Resolvida</button>${r.post ? `<button type="button" class="small ghost" data-rmp="${r.post.id}">${I.trash}Apagar publicação</button>` : ''}</div></div>`).join('')}</div>` : ''}
        <div class="card"><h2>Entrada</h2><label class="inline sw-row"><span>Cadastro aberto<small>Qualquer pessoa com e-mail confirmado cria conta. Desligado, só com convite</small></span><input type="checkbox" class="sw" data-adm="open" ${d.open ? 'checked' : ''} /></label><label class="inline sw-row"><span>Todo mundo pode convidar<small>Desligado, só quem administra cria convites</small></span><input type="checkbox" class="sw" data-adm="invites" ${d.invites === 'all' ? 'checked' : ''} /></label><button type="button" class="small ghost" data-invite>${I.invite}Criar convite</button></div>
        <div class="card"><h2>Atualização</h2><div id="upd"><div class="skel" style="height:54px"></div></div></div>
        <div class="card"><h2>GIFs</h2><p class="muted">A busca usa o KLIPY. Crie uma chave de graça em <a href="https://partner.klipy.com" target="_blank" rel="noreferrer">partner.klipy.com</a> e cole aqui.</p><form class="inline" data-klipy><input name="k" placeholder="${d.gifs ? 'Ligada. Cole outra pra trocar' : 'Chave do KLIPY'}" aria-label="Chave do KLIPY" autocomplete="off" /><button class="small">${d.gifs ? 'Trocar' : 'Ligar'}</button>${d.gifs ? '<button type="button" class="small ghost" data-koff>Desligar</button>' : ''}</form></div>
        <div class="card"><h2>Servidor</h2>${row(I.phone, 'Chamadas', d.turn ? 'Com TURN: funcionam em qualquer rede' : 'Sem TURN: em algumas redes de celular ou empresa a chamada não conecta. O README mostra como ligar', '')}${row(I.copy, 'Cópia de segurança', d.backup && d.backup.dir ? (d.backup.error ? esc(d.backup.error) : `Última ${d.backup.at ? 'há ' + ago(Date.parse(d.backup.at) || d.backup.at) : 'ainda não feita'}`) : 'Desligada. Coloque "backupDir" no bismuto.config.json', '')}</div>
        <div class="card"><h2>Pessoas</h2>${d.people.length > 8 ? '<input type="search" placeholder="Procurar" aria-label="Procurar pessoa" data-q />' : ''}<div class="plist" data-pl></div></div>`;
      people('');
      update();
    };
    const people = (q) => { const f = BzEmojis.fold(q); $('[data-pl]', el).innerHTML = d.people.filter((p) => BzEmojis.fold(p.name + ' ' + p.handle).includes(f)).map((p) => `<div class="prow">${face(p, 's')}<a class="b" href="/@${p.handle}"><b>${esc(p.name)}</b><small>@${p.handle}${p.admin ? ', administra' : ''}${p.banned ? ', suspensa' : ''}, visto há ${ago(p.seen)}</small></a>${p.me ? '' : `<button type="button" class="ib" data-pm="${p.handle}" aria-label="Opções de ${esc(p.name)}">${I.dots}</button>`}</div>`).join(''); };
    async function update(force) {
      const box = $('#upd', el);
      let u;
      try { u = await api('GET', 'admin/update' + (force ? '?force' : '')); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
      if (!box.isConnected) return;
      const repo = `<a href="https://github.com/Brasilianite/Bismuto" target="_blank" rel="noreferrer">GitHub</a>`;
      box.innerHTML = !u.git ? `<p class="muted">Este servidor não foi baixado com o git, então atualize baixando a versão nova no ${repo}.</p>`
        : u.behind ? `<p>Tem ${plural(u.behind, 'novidade', 'novidades')} no ${repo}. Atualize quando quiser, nada muda sozinho.</p><ul class="know">${u.news.slice(0, 8).map((n) => `<li>${esc(n)}</li>`).join('')}</ul><button type="button" class="small" data-up>${I.update}Atualizar agora</button>`
          : `<div class="inline"><span>Tudo em dia (${esc(u.version || d.version)}), direto do ${repo}.</span><span class="spacer"></span><button type="button" class="small ghost" data-chk>Conferir</button></div>`;
    }
    el.onchange = async (e) => { const k = e.target.dataset.adm; if (!k) return; try { d = { ...d, ...(await api('PUT', 'admin', { [k]: k === 'invites' ? (e.target.checked ? 'all' : 'admin') : e.target.checked })) }; saveChip('Salvo'); } catch (x) { oops(x); draw(); } };
    el.oninput = (e) => { if (e.target.matches('[data-q]')) people(e.target.value); };
    el.onsubmit = (e) => { e.preventDefault(); const f = e.target; if (f.dataset.klipy === undefined) return; busy($('button', f), async () => { if (!f.k.value.trim()) throw new Error('Cole a chave do KLIPY'); d = { ...d, ...(await api('PUT', 'admin', { klipy: f.k.value.trim() })) }; S.me.gifs = true; saveChip('GIFs ligados'); draw(); }); };
    el.onclick = async (e) => {
      const at = (s) => e.target.closest(s);
      let b;
      if ((b = at('[data-chk]'))) return void busy(b, () => update(true));
      if ((b = at('[data-up]'))) {
        return void busy(b, async () => {
          b.innerHTML = '<span class="spin"></span>Atualizando';
          const r = await api('POST', 'admin/update', {});
          if (!r.restart) { saveChip('Já estava em dia'); return update(true); }
          saveChip('Baixado. O Bismuto está reiniciando', 'busy', 60000);
          for (let i = 0; i < 60; i++) { await new Promise((r2) => setTimeout(r2, 2000)); try { const c = await (await fetch('/api/config')).json(); if (c.version) return location.reload(); } catch { /* ainda voltando */ } }
          throw new Error('O Bismuto demorou pra voltar. Olhe a janela do servidor');
        });
      }
      if (at('[data-koff]')) { try { d = { ...d, ...(await api('PUT', 'admin', { klipy: '' })) }; S.me.gifs = false; draw(); } catch (x) { oops(x); } return; }
      if ((b = at('[data-rep]'))) return void busy(b, async () => { d = { ...d, ...(await api('DELETE', 'admin/reports/' + b.dataset.rep)) }; draw(); });
      if ((b = at('[data-rmp]'))) { if (await ask({ title: 'Apagar publicação?', text: 'Ela some pra todo mundo.', action: 'Apagar' })) busy(b, async () => { await api('DELETE', 'posts/' + b.dataset.rmp); d = await api('GET', 'admin'); draw(); }); return; }
      if ((b = at('[data-pm]'))) {
        const p = d.people.find((x) => x.handle === b.dataset.pm);
        const set = async (ch) => { try { d = { ...d, ...(await api('PUT', 'admin/users/' + p.handle, ch)) }; draw(); saveChip('Salvo'); } catch (x) { oops(x); } };
        return menu(b, [
          { icon: I.shield, label: p.admin ? 'Tirar da administração' : 'Tornar administrador', run: async () => { if (p.admin || (await ask({ title: `Dar administração pra ${first(p)}?`, text: 'A pessoa vai poder apagar publicações, suspender contas e atualizar o Bismuto.', action: 'Dar acesso' }))) set({ admin: !p.admin }); } },
          { icon: I.ban, label: p.banned ? 'Tirar suspensão' : 'Suspender conta', bad: !p.banned, run: async () => { if (p.banned || (await ask({ title: `Suspender ${first(p)}?`, text: 'A pessoa sai na hora e o que ela publicou some até você tirar a suspensão.', action: 'Suspender' }))) set({ banned: !p.banned }); } },
        ]);
      }
    };
    draw();
  }
  let chatState = '';
  bz.on('chat-state', (s) => { if (s === chatState) return; chatState = s; if (tab === 'conversas' && document.body.dataset.page === 'config') show(tab); });
  return { show, admin, TABS };
})();
