/* Avisos, explorar, busca, assuntos, salvos e convites. */
const BzPages = (() => {
  const again = `<button type="button" class="ib again" data-refresh title="Atualizar" aria-label="Atualizar">${I.update}</button>`;
  const head = (title, sub = '', back = false) => `<header class="p-head">${back ? `<button type="button" class="ib" data-back aria-label="Voltar">${I.back}</button>` : ''}<div><h1>${title}</h1>${sub ? `<span class="muted">${sub}</span>` : ''}</div>${again}</header>`;
  const fail = (e) => `<div class="card empty"><span class="big">${I.warn}</span><b>${esc(e.message)}</b><button type="button" class="small" data-reload>Tentar de novo</button></div>`;

  /** Lista que carrega mais ao rolar. `grid`: só as fotos, em quadradinhos. `early`: a primeira leva, se já foi pedida. Devolve a promessa da primeira leva, com false se deu erro. */
  function stream(box, url, { grid = false, empty = '<b>Nada por aqui ainda</b>', early = null } = {}) {
    let next = true;
    let busy2 = false;
    const run = {};
    box.run = run;
    box.innerHTML = `<div class="${grid ? 'pgrid' : 'list'}" data-in>${'<div class="skel" style="height:200px"></div>'.repeat(grid ? 3 : 2)}</div><div class="feed-end"></div>`;
    const inn = $('[data-in]', box);
    const end = $('.feed-end', box);
    const cell = (p) => p.media.map((m, i) => { BzPosts.keep(p); return `<div data-post="${p.id}"><button type="button" data-view="${i}" aria-label="Abrir">${m.type.startsWith('video/') ? `<video data-src="/media/${m.id}#t=0.01" preload="metadata" muted></video><em>${I.play}</em>` : `<img src="${picOf(m)}" alt="" loading="lazy" />`}</button></div>`; }).join('');
    async function load(first) {
      if (busy2 || !next || box.run !== run || !box.isConnected) return;
      busy2 = true;
      let ok = true;
      try {
        const r = await (first && early) || await api('GET', url + (first ? '' : (url.includes('?') ? '&' : '?') + 'before=' + next));
        if (box.run !== run) return;
        if (first) inn.innerHTML = '';
        inn.insertAdjacentHTML('beforeend', r.items.map((p) => (grid ? cell(p) : BzPosts.card(p))).join(''));
        if (first) BzMotion.arrive(inn.children);
        next = r.next;
        if (first && !r.items.length) inn.outerHTML = `<div class="card empty">${empty}</div>`;
      } catch (e) { ok = false; next = null; if (first) inn.innerHTML = fail(e); else oops(e); } finally { busy2 = false; }
      if (next && end.getClientRects().length && end.getBoundingClientRect().top < innerHeight + 700) load(); // escondida, espera aparecer
      return ok;
    }
    const io = new IntersectionObserver((es) => { if (!box.isConnected || box.run !== run) return io.disconnect(); if (es[0].isIntersecting && !busy2 && next !== true) load(); }, { rootMargin: '1200px' });
    io.observe(end);
    return load(true);
  }

  // ---------- avisos ----------
  const SAY = {
    react: (n) => (n.cmt ? 'reagiu ao seu comentário' : 'reagiu à sua publicação'), comment: () => 'comentou na sua publicação', reply: () => 'respondeu seu comentário', post: (n) => (n.n > 1 ? `fez ${n.n} publicações` : 'publicou'), mention: () => 'marcou você', quote: () => 'citou sua publicação',
    repost: () => 'republicou você', follow: () => 'começou a seguir você', joined: () => 'entrou pelo seu convite', 'story-react': () => 'reagiu ao seu momento',
  };
  const MANY = { repost: 'republicaram você', follow: 'começaram a seguir você', 'story-react': 'reagiram ao seu momento' };
  const ICON = { post: I.edit, comment: I.comment, reply: I.comment, mention: I.user, quote: I.quote, repost: I.repost, follow: I.invite, joined: I.crystal };
  const phrase = (n) => (n.people && n.people.length > 1 && (n.kind === 'react' ? (n.cmt ? 'reagiram ao seu comentário' : 'reagiram à sua publicação') : MANY[n.kind])) || (SAY[n.kind] || (() => ''))(n);
  async function notifs(el) {
    el.innerHTML = head('Avisos') + '<div class="skel" style="height:300px"></div>';
    let r;
    try { r = await api('GET', 'notifs'); } catch (e) { el.innerHTML = head('Avisos') + fail(e); return false; }
    const row = (n) => {
      const [a, ...rest] = n.people;
      const names = `<b>${esc(a.name)}</b>${rest.length ? ` e <b>${rest.length === 1 ? esc(rest[0].name) : `mais ${rest.length}`}</b>` : ''}`;
      const href = n.post ? '/p/' + n.post : n.kind === 'story-react' ? '' : '/@' + a.handle;
      return `<div class="nrow ${n.seen ? '' : 'new'}" data-href="${href}"><span class="nf">${n.people.slice(0, 3).map((p) => BzProfile.avatar(p, n.people.length > 1 ? 's' : '')).join('')}<i class="k-${n.kind}">${/react/.test(n.kind) ? BzReact.get(n.extra || 'brilho').icon : ICON[n.kind] || I.bell}</i></span>
        <a class="b" href="${href || '/@' + S.me.handle}"><span>${names} ${phrase(n)}</span>${n.text ? `<small>${esc(n.text)}</small>` : ''}<time data-at="${n.at}">${ago(n.at)}</time></a>
        ${n.thumb ? `<img src="${picOf(n.thumb)}" alt="" loading="lazy" />` : n.kind === 'follow' && n.people.length === 1 ? BzPeople.followBtn({ ...a, following: n.back, follower: true }) : ''}</div>`;
    };
    const fresh = r.items.filter((n) => !n.seen);
    const old = r.items.filter((n) => n.seen);
    const ask2 = 'Notification' in window && Notification.permission === 'default' ? `<div class="card tipc"><span>${I.bell}</span><div class="b"><b>Quer saber na hora?</b><small class="muted">${bz.push.can ? 'Mensagens, ligações e publicações, mesmo com o Bismuto fechado.' : 'O navegador avisa quando você está em outra aba.'}</small></div><button type="button" class="small" data-allow>Ligar</button></div>` : '';
    el.innerHTML = head('Avisos') + ask2 + (r.items.length ? `${fresh.length ? `<div class="card nlist"><h2>Novos</h2>${fresh.map(row).join('')}</div>` : ''}${old.length ? `<div class="card nlist">${fresh.length ? '<h2>Antes</h2>' : ''}${old.map(row).join('')}</div>` : ''}` : `<div class="card empty"><span class="big">${I.bell}</span><b>Nada novo</b><p>Publicações, reações, comentários e gente nova te seguindo aparecem aqui.</p></div>`);
    BzMotion.arrive($$('.card', el));
    const al = $('[data-allow]', el);
    if (al) al.onclick = async () => { const on = await bz.push.ask().catch((e) => { oops(e); return false; }); al.closest('.card').remove(); if (on) saveChip('Avisos ligados'); };
    if (r.unseen) api('POST', 'notifs/seen').catch(() => {});
    setBadge('notifs', 0);
  }

  // ---------- explorar e buscar ----------
  const tagRow = (t, i) => `<a class="trow" href="/tag/${encodeURIComponent(t.tag)}"><i>${i + 1}</i><span><b>#${esc(t.tag)}</b><small>${plural(t.n, 'publicação', 'publicações')}</small></span></a>`;
  async function explore(el, q = '') {
    el.innerHTML = `<div class="p-head"><form class="searchbar" role="search">${I.search}<input type="search" name="q" placeholder="Pessoas, assuntos e publicações" aria-label="Buscar" value="${esc(q)}" autocomplete="off" /></form>${again}</div><div data-r></div>`;
    const out = $('[data-r]', el);
    const input = $('input', el);
    let run = 0;
    let had = null;
    async function draw() {
      const n = ++run;
      const v = input.value.trim();
      const blank = !out.childElementCount;
      if (el.id === 'page-view') mark(v ? '/explorar?q=' + encodeURIComponent(v) : '/explorar');
      if (!out.childElementCount) out.innerHTML = '<div class="skel" style="height:240px"></div>';
      try {
        if (v.length < 2) {
          const r = had || (had = await api('GET', 'explore'));
          if (n !== run) return;
          out.innerHTML = `${r.people.length ? `<div class="card"><h2>Gente pra conhecer</h2><div class="pcards">${r.people.map((p) => `<div class="pcard">${face(p, 'l')}<a href="/@${p.handle}"><b>${esc(p.name)}</b><small>@${p.handle}</small></a>${BzPeople.followBtn({ ...p, following: false })}</div>`).join('')}</div></div>` : ''}
            ${r.tags.length ? `<div class="card only-m"><h2>Em alta</h2>${r.tags.map(tagRow).join('')}</div>` : ''}
            ${r.items.length ? `<h2 class="sec">O que mais brilhou</h2><div class="list">${r.items.map((p) => BzPosts.card(p)).join('')}</div>` : `<div class="card empty"><span class="big">${I.search}</span><b>Ainda não tem destaque</b><p>As publicações mais queridas das últimas duas semanas aparecem aqui.</p></div>`}`;
          if (blank) BzMotion.arrive(out.children);
          return;
        }
        const r = await api('GET', 'search?q=' + encodeURIComponent(v));
        if (n !== run) return;
        out.innerHTML = r.people.length + r.tags.length + r.items.length ? `${r.people.length ? `<div class="card"><h2>Pessoas</h2>${BzPeople.rows(r.people)}</div>` : ''}${r.tags.length ? `<div class="card"><h2>Assuntos</h2><div class="chips">${r.tags.map((t) => `<a class="chip" href="/tag/${encodeURIComponent(t.tag)}">#${esc(t.tag)} <small>${t.n}</small></a>`).join('')}</div></div>` : ''}${r.items.length ? `<h2 class="sec">Publicações</h2><div class="list">${r.items.map((p) => BzPosts.card(p)).join('')}</div>` : ''}`
          : `<div class="card empty"><span class="big">${I.search}</span><b>Nada com "${esc(v)}"</b><p>Tente outra palavra ou o @ da pessoa.</p></div>`;
        if (blank) BzMotion.arrive(out.children);
      } catch (e) { if (n === run) out.innerHTML = fail(e); return false; }
    }
    let t = null;
    input.oninput = () => { clearTimeout(t); t = setTimeout(draw, 280); };
    $('form', el).onsubmit = (e) => { e.preventDefault(); clearTimeout(t); draw(); input.blur(); };
    if (matchMedia('(hover: hover)').matches) input.focus();
    return draw();
  }
  function tag(el, t) {
    el.innerHTML = head('#' + esc(t), '', true) + `<button type="button" class="small tag-w">${I.plus}Publicar com #${esc(t)}</button><div data-s></div>`;
    $('.tag-w', el).onclick = () => BzPosts.write({ start: `#${t} ` });
    return stream($('[data-s]', el), 'tags/' + encodeURIComponent(t), { empty: '<b>Ninguém falou disso ainda</b><p>Que tal começar?</p>' });
  }
  function saved(el) {
    el.innerHTML = head('Salvos', 'Só você vê') + '<div data-s></div>';
    return stream($('[data-s]', el), 'saved', { empty: `<span class="big">${I.save}</span><b>Nada salvo ainda</b><p>Toque na fitinha de uma publicação pra achar ela aqui depois.</p>` });
  }

  // ---------- convites ----------
  /** Baixar o app, pra quem está no navegador. */
  const apps = () => swal({ icon: I.down, title: 'Baixar o Bismuto', confirm: 'Fechar', cancel: '', html: `Sempre a versão mais recente.<span class="g-apps">${appLinks('btn')}</span><p>No iPhone, abra o Bismuto pelo Safari, toque em Compartilhar e em Adicionar à Tela de Início.</p>` });
  async function invite() {
    let list = [];
    try { list = await api('GET', 'invites'); } catch (e) { return oops(e); }
    const url = (c) => `${siteUrl()}/convite/${c}`;
    const alone = /^(localhost|127\.0\.0\.1)$/.test(new URL(siteUrl()).hostname);
    const draw = () => list.map((i) => `<div class="inv"><span class="b"><b>${esc(url(i.code).replace(/^https?:\/\//, ''))}</b><small>${i.max - i.uses > 1 ? `serve pra mais ${i.max - i.uses} pessoas` : 'serve pra uma pessoa'}, vence em ${left(i.expires)}</small></span><button type="button" class="ib" data-cp="${i.code}" aria-label="Copiar convite">${I.copy}</button><button type="button" class="ib" data-del="${i.code}" aria-label="Cancelar convite">${I.trash}</button></div>`).join('') || '<p class="muted">Nenhum convite aberto.</p>';
    const dlg = sheet(`${sheetTop('Convidar pro Bismuto')}${alone ? '<p class="tipc"><b>O túnel da Cloudflare está desligado, então estes links só abrem neste computador.</b></p>' : ''}<p class="muted">Quem entra pelo seu link já começa te seguindo, e você segue de volta.</p><div class="inline"><select aria-label="Pra quantas pessoas"><option value="1">Pra uma pessoa</option><option value="5">Pra até 5 pessoas</option><option value="20">Pra até 20 pessoas</option></select><button type="button" data-new>${I.link}Criar link</button></div><div data-l>${draw()}</div>`);
    dlg.addEventListener('click', async (e) => {
      const n = e.target.closest('[data-new]');
      if (n) return void busy(n, async () => { const i = await api('POST', 'invites', { max: Number($('select', dlg).value) }); list = await api('GET', 'invites'); $('[data-l]', dlg).innerHTML = draw(); await shareLink(url(i.code), 'Vem pro Bismuto'); });
      const c = e.target.closest('[data-cp]');
      if (c) return shareLink(url(c.dataset.cp), 'Vem pro Bismuto');
      const d = e.target.closest('[data-del]');
      if (d) busy(d, async () => { await api('DELETE', 'invites/' + d.dataset.del); list = list.filter((x) => x.code !== d.dataset.del); $('[data-l]', dlg).innerHTML = draw(); });
    });
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-invite]')) invite(); if (e.target.closest('[data-reload]')) BzApp.refresh(); });
  return { head, again, stream, notifs, explore, tag, saved, invite, apps, phrase, tagRow };
})();
