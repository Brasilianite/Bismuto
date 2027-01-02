/* Publicações: o cartão, as reações, os comentários e o lugar de escrever. */
const BzPosts = (() => {
  const all = new Map(); // id -> publicação ou comentário que está na tela
  const keep = (p) => { all.set(p.id, p); if (p.quote && p.quote.id && !all.has(p.quote.id)) all.set(p.quote.id, p.quote); return p; };
  const nodes = (id) => $$(`[data-post="${id}"]`);
  const sum = (c) => c.re;

  // ---------- pedaços ----------
  function mediaHtml(p) {
    if (p.gif) return `<div class="p-media one"><button type="button" class="p-m" data-view="0" style="aspect-ratio:${p.gif.w}/${p.gif.h}"><img src="${esc(p.gif.url)}" alt="${esc(p.gif.title || 'GIF')}" loading="lazy" /><em>GIF</em></button></div>`;
    if (!p.media.length) return '';
    const n = p.media.length;
    const show = p.media.slice(0, 4);
    const m0 = p.media[0];
    const ratio = Math.max(0.75, Math.min(1.91, (m0.w || 4) / (m0.h || 3)));
    return `<div class="p-media ${n === 1 ? 'one' : 'n' + Math.min(n, 4)}">${show.map((m, i) => (m.type.startsWith('video/')
      ? `<div class="p-m vid"${n === 1 ? ` style="aspect-ratio:${ratio}"` : ''}><video data-src="/media/${m.id}#t=0.01" playsinline loop muted preload="metadata" ${n === 1 ? 'data-auto' : ''}></video><button type="button" class="p-play" data-view="${i}" aria-label="Abrir vídeo">${I.play}</button>${n === 1 ? `<button type="button" class="p-snd" data-snd-t aria-label="Ligar o som">${I.mute}</button>` : ''}</div>`
      : `<button type="button" class="p-m" data-view="${i}"${n === 1 ? ` style="aspect-ratio:${ratio}"` : ''} aria-label="Abrir foto ${i + 1} de ${n}"><img src="${picOf(m)}" alt="Foto de ${esc(p.by.name)}" loading="lazy" />${i === 3 && n > 4 ? `<b>+${n - 4}</b>` : ''}</button>`)).join('')}</div>`;
  }
  function pollHtml(p) {
    const q = p.poll;
    if (!q) return '';
    const open = q.over || q.mine !== null;
    const top = open ? Math.max(...q.opts.map((o) => o.n || 0)) : 0;
    return `<div class="p-poll">${q.opts.map((o, i) => {
      const pct = open && q.total ? Math.round(((o.n || 0) / q.total) * 100) : 0;
      return open
        ? `<${q.over ? 'div' : 'button type="button"'} class="po ${q.mine === i ? 'on' : ''} ${o.n === top && top ? 'top' : ''}" ${q.over ? '' : `data-vote="${i}"`}><i style="width:${pct}%"></i><span>${esc(o.t)}${q.mine === i ? I.check : ''}</span><b>${pct}%</b></${q.over ? 'div' : 'button'}>`
        : `<button type="button" class="po" data-vote="${i}"><span>${esc(o.t)}</span></button>`;
    }).join('')}<small class="muted">${plural(q.total, 'voto', 'votos')}, ${q.over ? 'enquete encerrada' : `falta ${left(q.ends)}`}</small></div>`;
  }
  function linkHtml(p) {
    const l = p.link;
    if (!l) return '';
    const pic = l.image ? `<img src="/media/${esc(l.image)}" alt="" loading="lazy" />` : '';
    return `<div class="p-link">${l.embed ? `<button type="button" class="lp-pic ${l.tall ? 'tall' : ''}" data-embed aria-label="Assistir ${esc(l.title)}">${pic}<i>${I.play}</i></button>` : pic ? `<a class="lp-pic" href="${esc(l.url)}" target="_blank" rel="noreferrer nofollow" tabindex="-1">${pic}</a>` : ''}
      <a class="lp-t" href="${esc(l.url)}" target="_blank" rel="noreferrer nofollow"><small>${esc(l.site)}</small><b>${esc(l.title)}</b>${l.text ? `<span>${esc(l.text)}</span>` : ''}</a></div>`;
  }
  function quoteHtml(p) {
    const q = p.quote;
    if (!q) return '';
    if (q.gone) return '<div class="p-quote gone">Essa publicação não está mais disponível</div>';
    const m = q.media.find((x) => x.type.startsWith('image/'));
    return `<a class="p-quote" href="/p/${q.id}"><span class="who">${BzProfile.avatar(q.by, 'xs')}<b>${esc(q.by.name)}</b><small>@${q.by.handle}, ${ago(q.at)}</small></span>${q.text ? `<span class="p-text">${esc(q.text.slice(0, 280))}${q.text.length > 280 ? '...' : ''}</span>` : ''}${m ? `<img src="${picOf(m)}" alt="" loading="lazy" />` : q.gif ? `<img src="${esc(q.gif.url)}" alt="" loading="lazy" />` : q.poll ? '<small class="muted">Enquete</small>' : ''}</a>`;
  }
  function textHtml(p, full) {
    if (!p.text) return '';
    const long = !full && (p.text.length > 520 || p.text.split('\n').length > 9);
    const big = !long && p.text.length < 90 && !p.media.length && !p.gif && !p.link && !p.quote && !p.poll && !p.parent;
    return `<div class="p-text ${big ? 'big' : ''} ${long ? 'cut' : ''}">${rich(p.text, p.names)}</div>${long ? '<button type="button" class="link" data-more>Ver mais</button>' : ''}`;
  }
  const faces = (c) => Object.entries(c.by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => BzReact.get(k).icon).join('');
  const kcls = (k) => 'on k-' + (REACT[k] ? k : 'emoji');
  const word = () => (BzReact.main() === 'brilho' ? 'Brilho' : 'Reagir');
  const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l6 5.700-1.700 9.300L12 21.500l-4.300-4L6 8.200z"/><path d="M6 8.200l4.900 1.500L18 8.200M10.900 9.700L12 21.500"/></svg>';
  function barHtml(p) {
    const c = p.counts;
    const mine = p.mine && BzReact.get(p.mine);
    return `<div class="p-nums">${sum(c) ? `<button type="button" data-a="who">${faces(c)}<span>${count(sum(c))}</span></button>` : '<span></span>'}<span class="spacer"></span>${c.com ? `<a href="/p/${p.id}">${plural(c.com, 'comentário', 'comentários')}</a>` : ''}${c.rep ? `<span>${plural(c.rep, 'republicação', 'republicações')}</span>` : ''}</div>
      <div class="p-bar"><button type="button" data-a="react" class="${mine ? kcls(p.mine) : ''}" aria-pressed="${!!mine}" title="Segure pra escolher outra reação">${mine ? mine.icon : heart}<span>${mine ? mine.name : word()}</span></button>
      <button type="button" data-a="comment">${I.comment}<span>Comentar</span></button>
      ${p.audience === 'all' ? `<button type="button" data-a="repost" class="${p.reposted ? 'on' : ''}">${I.repost}<span>Republicar</span></button>` : ''}
      <button type="button" data-a="save" class="${p.saved ? 'on' : ''} last" aria-label="${p.saved ? 'Tirar dos salvos' : 'Salvar'}" title="${p.saved ? 'Tirar dos salvos' : 'Salvar'}">${p.saved ? I.saved : I.save}</button></div>`;
  }
  const when = (p) => `<span title="${fullDate(p.at)}"><time data-at="${p.at}">${ago(p.at)}</time></span>${p.edited ? '<span>editada</span>' : ''}${p.audience === 'friends' ? `<span class="aud" title="Só amigos">${I.friends}</span>` : ''}`;

  /** O cartão de uma publicação. `full`: página dela. */
  function card(p, { full = false } = {}) {
    keep(p);
    const via = p.via ? `<div class="p-via">${I.repost}${p.via.id === S.me.id ? 'Você republicou' : `<a href="/@${p.via.handle}">${esc(p.via.name)}</a> republicou`}</div>` : '';
    return `<article class="post card ${full ? 'full' : ''}" data-post="${p.id}">${via}
      <header>${face(p.by)}<div class="b"><a class="nm" href="/@${p.by.handle}">${esc(p.by.name)}</a><div class="sub"><span>@${p.by.handle}</span>${when(p)}</div></div><button type="button" class="ib" data-a="menu" aria-label="Opções da publicação" aria-haspopup="menu">${I.dots}</button></header>
      ${p.parent && !full ? `<a class="p-re" href="/p/${p.root}">${I.comment}Comentário em uma publicação</a>` : ''}
      <div class="p-body">${textHtml(p, full)}${mediaHtml(p)}${pollHtml(p)}${linkHtml(p)}${quoteHtml(p)}</div>
      <footer data-bar>${barHtml(p)}</footer>
      ${!full && p.top ? `<a class="p-top" href="/p/${p.id}">${BzProfile.avatar(p.top.by, 'xs')}<span><b>${esc(p.top.by.name)}</b> ${esc(p.top.text)}</span></a>` : ''}</article>`;
  }
  function comment(p, depth = 0) {
    if (p.deleted) return `<div class="cmt gone" data-post="${p.id}"><p class="muted">Comentário apagado</p>${kids(p, depth)}</div>`;
    keep(p);
    return `<div class="cmt" data-post="${p.id}"><div class="cmt-in">${face(p.by, 's')}<div class="b"><div class="bub"><a class="nm" href="/@${p.by.handle}">${esc(p.by.name)}</a>${textHtml(p, true)}</div>${mediaHtml(p)}<div class="cmt-bar" data-cbar>${cbar(p)}</div></div></div>${kids(p, depth)}</div>`;
  }
  const kids = (p, depth) => (p.replies && p.replies.length ? `<div class="kids ${depth > 1 ? 'flat' : ''}">${p.replies.map((r) => comment(r, depth + 1)).join('')}</div>` : '');
  const cbar = (p) => `<time data-at="${p.at}" title="${fullDate(p.at)}">${ago(p.at)}</time><button type="button" data-a="react" class="${p.mine ? kcls(p.mine) : ''}">${p.mine ? (REACT[p.mine] ? REACT[p.mine].name : esc(p.mine)) : word()}</button><button type="button" data-a="reply">Responder</button>${sum(p.counts) ? `<button type="button" data-a="who" class="n">${faces(p.counts)}${count(sum(p.counts))}</button>` : ''}<button type="button" data-a="menu" class="ib" aria-label="Opções do comentário">${I.dots}</button>`;

  /** Redesenha só os botões e números de uma publicação. */
  function redraw(id) {
    const p = all.get(id);
    if (!p) return;
    for (const n of nodes(id)) {
      const bar = [...n.children].find((x) => x.matches('[data-bar]'));
      if (bar) BzMotion.html(bar, barHtml(p)); // igual, não mexe: a animação do botão continua
      const c = $('[data-cbar]', n);
      if (c && c.closest('[data-post]') === n) BzMotion.html(c, cbar(p));
    }
  }
  const hop = (id, what) => { for (const n of nodes(id)) BzMotion.pop($(`[data-a=${what}] svg`, n)); };
  /** Refaz a enquete com as barras saindo de onde estavam. */
  function redrawPoll(p) {
    for (const n of nodes(p.id)) {
      const x = $('.p-poll', n);
      if (!x) continue;
      const was = $$('.po', x).map((o) => $('i', o)?.style.width || '0%');
      x.outerHTML = pollHtml(p);
      $$('.p-poll .po > i', n).forEach((bar, i) => BzMotion.from(bar, 'width', was[i], bar.style.width));
    }
  }
  /** A publicação aberta na tela. O endereço pode ser o de um comentário dela. */
  const opened = () => (location.pathname.startsWith('/p/') && $('#page-view').post) || 0;
  function gone(id) {
    all.delete(id);
    for (const n of nodes(id)) if (!n.closest('.bz-ghosts')) BzMotion.remove(n);
    if (opened() === id) go('/');
  }

  // ---------- reagir ----------
  async function react(id, kind, from) {
    const p = all.get(id);
    if (!p) return;
    const was = p.mine;
    const now = kind === was ? null : kind;
    const old = structuredClone(p.counts);
    // muda na hora; o servidor confirma depois
    if (was) { p.counts.re--; p.counts.by[was]--; if (!p.counts.by[was]) delete p.counts.by[was]; }
    if (now) { p.counts.re++; p.counts.by[now] = (p.counts.by[now] || 0) + 1; }
    p.mine = now;
    redraw(id);
    if (now) { BzReact.count('posts', now); hop(id, 'react'); BzSounds.play('like'); burst(from && from.isConnected ? from : $('[data-a=react]', nodes(id)[0] || document), now); }
    try { const r = await api('POST', `posts/${id}/react`, { kind: now }); p.mine = r.mine; p.counts = r.counts; } catch (e) { p.mine = was; p.counts = old; oops(e); }
    redraw(id);
  }
  /** O desenho da reação sobe e some. */
  function burst(el, kind) {
    if (!el || !BzMotion.on()) return;
    const r = el.getBoundingClientRect();
    const b = document.createElement('span');
    b.className = 'burst';
    b.innerHTML = BzReact.get(kind).icon;
    b.style.cssText = `left:${r.left + Math.min(r.width / 2, 40)}px;top:${r.top + r.height / 2}px`;
    document.body.append(b);
    b.animate([{ transform: 'translate(-50%, -50%)', opacity: 0 }, { transform: 'translate(-50%, -90%)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%, -260%)', opacity: 0 }], { duration: 800, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => b.remove();
  }
  // a paleta: aparece com o mouse em cima ou segurando o dedo
  const pal = document.createElement('div');
  pal.className = 'rx-pop';
  pal.popover = 'manual';
  pal.setAttribute('role', 'menu');
  document.body.append(pal);
  let palFor = null;
  let palTimer = null;
  function openPal(btn, cb) {
    (btn.closest('dialog[open]') || document.body).append(pal);
    palFor = { btn, cb };
    pal.innerHTML = BzReact.bar('posts').map((k) => `<button type="button" role="menuitem" data-k="${esc(k)}" title="${esc(BzReact.label(k))}" aria-label="${esc(BzReact.label(k))}">${BzReact.get(k).icon}</button>`).join('') + `<button type="button" role="menuitem" class="plus" data-plus title="Escolher outro emoji" aria-label="Escolher outro emoji">${BzReact.plus}</button>`;
    pal.showPopover();
    const r = btn.getBoundingClientRect();
    const w = pal.getBoundingClientRect();
    pal.style.left = Math.max(8, Math.min(r.left - 6, innerWidth - w.width - 8)) + 'px';
    pal.style.top = (r.top - w.height - 8 > 8 ? r.top - w.height - 8 : r.bottom + 8) + 'px';
  }
  const closePal = () => { clearTimeout(palTimer); palFor = null; if (pal.matches(':popover-open')) pal.hidePopover(); };
  pal.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k], [data-plus]');
    if (!b || !palFor) return;
    const { btn, cb } = palFor;
    closePal();
    if (b.dataset.k) return cb(b.dataset.k);
    pickEmoji(btn, (k) => { emojiPop.hidePopover(); cb(k); }, { own: true });
  });
  bz.on('react', () => { for (const id of all.keys()) redraw(id); }); // mudou a reação do toque simples
  const reactBtn = (e) => e.target.closest?.('[data-post] [data-a=react]');
  const idOf = (el) => Number(el.closest('[data-post]').dataset.post);
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = reactBtn(e);
    clearTimeout(palTimer);
    if (b) palTimer = setTimeout(() => { if (b.isConnected) openPal(b, (k) => react(idOf(b), k, b)); }, 420);
    else if (palFor && !e.target.closest('.rx-pop')) palTimer = setTimeout(closePal, 260);
  });
  let held = false;
  document.addEventListener('touchstart', (e) => {
    const b = reactBtn(e);
    held = false;
    if (!b) { if (!e.target.closest('.rx-pop')) closePal(); return; }
    clearTimeout(palTimer);
    palTimer = setTimeout(() => { held = true; if (navigator.vibrate) navigator.vibrate(12); openPal(b, (k) => react(idOf(b), k, b)); }, 380);
  }, { passive: true });
  for (const t of ['touchmove', 'touchcancel']) document.addEventListener(t, () => { if (!held) clearTimeout(palTimer); }, { passive: true });
  document.addEventListener('touchend', () => { if (!held) clearTimeout(palTimer); });
  document.addEventListener('contextmenu', (e) => { if (held && (reactBtn(e) || e.target.closest?.('.rx-pop'))) e.preventDefault(); });
  window.addEventListener('scroll', () => { if (palFor) closePal(); }, { passive: true });

  // ---------- cliques ----------
  document.addEventListener('click', (e) => {
    const root = e.target.closest?.('[data-post]');
    if (!root) return;
    const id = Number(root.dataset.post);
    const p = all.get(id);
    if (!p) return;
    const el = e.target;
    const a = el.closest('[data-a]');
    if (a) {
      const what = a.dataset.a;
      if (what === 'react') { if (held) { held = false; return; } closePal(); return void react(id, p.mine || BzReact.main(), a); }
      if (what === 'comment') return opened() === id ? $('.composer textarea', $('#page-view')).focus() : go(`/p/${id}?comentar`);
      if (what === 'reply') return replyTo(root, p);
      if (what === 'who') return reactors(p);
      if (what === 'save') return void save(p);
      if (what === 'repost') return p.reposted ? void repost(p, false) : menu(a, [{ icon: I.repost, label: 'Republicar', hint: 'Aparece pra quem te segue', run: () => repost(p, true) }, { icon: I.quote, label: 'Citar', hint: 'Republicar com um comentário seu', run: () => write({ quote: p }) }]);
      if (what === 'menu') return more(a, p);
    }
    const v = el.closest('[data-vote]');
    if (v) return void vote(p, Number(v.dataset.vote));
    if (el.closest('[data-more]')) { const t = $('.p-text', root); BzMotion.grow(t, () => t.classList.remove('cut')); el.closest('[data-more]').remove(); return; }
    if (el.closest('[data-embed]')) {
      el.closest('[data-embed]').outerHTML = `<iframe class="lp-pic ${p.link.tall ? 'tall' : ''}" src="${esc(p.link.embed)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" title="${esc(p.link.title)}"></iframe>`;
      return;
    }
    const snd = el.closest('[data-snd-t]');
    if (snd) { const vid = $('video', snd.parentElement); vid.muted = !vid.muted; quiet = vid.muted; snd.innerHTML = vid.muted ? I.mute : I.sound; if (!vid.muted) vid.play().catch(() => {}); return; }
    const m = el.closest('[data-view]');
    if (m) return tapMedia(p, Number(m.dataset.view), m);
    // clicar no espaço vazio do cartão abre a publicação
    if (root.matches('.post:not(.full)') && !el.closest('a, button, video, input, textarea') && !String(getSelection())) go('/p/' + id);
  });
  // dois toques na foto: brilho. Um só abre
  let tap = null;
  function tapMedia(p, i, el) {
    if (tap && tap.el === el) { clearTimeout(tap.t); tap = null; if (p.mine !== 'brilho') react(p.id, 'brilho', el); else burst(el, 'brilho'); return; }
    tap = { el, t: setTimeout(() => { tap = null; viewer(p.gif ? [{ gif: p.gif }] : p.media, i); }, matchMedia('(pointer: coarse)').matches ? 230 : 0) };
  }

  // ---------- foto e vídeo em tela cheia ----------
  function viewer(list, i = 0) {
    const dlg = document.createElement('dialog');
    dlg.className = 'full viewer';
    dlg.innerHTML = `<div class="vw-in"></div><button type="button" class="ib vw-x" aria-label="Fechar">${I.x}</button>${list.length > 1 ? `<button type="button" class="ib vw-p" aria-label="Anterior">${I.back}</button><button type="button" class="ib vw-n" aria-label="Próxima">${I.next}</button><span class="vw-c"></span>` : ''}`;
    document.body.append(dlg);
    const box = $('.vw-in', dlg);
    const show = (n) => {
      const dir = Math.sign(n - i);
      i = (n + list.length) % list.length;
      const m = list[i];
      box.innerHTML = m.gif ? `<img src="${esc(m.gif.url)}" alt="${esc(m.gif.title)}" />` : m.type.startsWith('video/') ? `<video src="/media/${m.id}" controls autoplay playsinline loop></video>` : `<img src="/media/${m.id}" alt="" />`;
      if (dir) BzMotion.swap(box.firstElementChild, { x: dir * 60, y: 0, ms: 260 });
      if ($('.vw-c', dlg)) $('.vw-c', dlg).textContent = `${i + 1} de ${list.length}`;
    };
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('.vw-p')) return show(i - 1);
      if (e.target.closest('.vw-n')) return show(i + 1);
      if (e.target.closest('.vw-x') || !e.target.closest('img, video, button')) dlg.close();
    });
    dlg.addEventListener('keydown', (e) => { if (list.length > 1 && e.key === 'ArrowLeft') show(i - 1); if (list.length > 1 && e.key === 'ArrowRight') show(i + 1); });
    let t0 = null;
    dlg.addEventListener('touchstart', (e) => { t0 = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
    dlg.addEventListener('touchend', (e) => {
      if (!t0) return;
      const [x, y] = [e.changedTouches[0].clientX - t0.clientX, e.changedTouches[0].clientY - t0.clientY];
      if (Math.abs(y) > 90 && Math.abs(y) > Math.abs(x)) dlg.close(); else if (list.length > 1 && Math.abs(x) > 60) show(i + (x < 0 ? 1 : -1));
    });
    dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 250));
    show(i);
    dlg.showModal();
  }
  // vídeo do feed toca sozinho, sem som, enquanto está na tela
  let quiet = true;
  const seen = new IntersectionObserver((es) => {
    for (const { target: v, isIntersecting } of es) {
      if (!isIntersecting || S.cfg.feed.autoplay === false || matchMedia('(prefers-reduced-motion: reduce)').matches) { v.pause(); continue; }
      v.muted = quiet;
      v.play().then(() => v.parentElement?.classList.add('on'), () => { v.muted = true; v.play().catch(() => {}); });
    }
  }, { threshold: 0.6 });
  // vídeo só começa a baixar quando está chegando na tela
  const near = new IntersectionObserver((es) => { for (const { target: v, isIntersecting } of es) if (isIntersecting) { near.unobserve(v); if (!v.src) v.src = v.dataset.src; } }, { rootMargin: '500px' });
  new MutationObserver(() => { for (const v of $$('video[data-src]:not([data-l])')) { v.dataset.l = '1'; near.observe(v); } for (const v of $$('video[data-auto]:not([data-w])')) { v.dataset.w = '1'; seen.observe(v); } }).observe(document.body, { childList: true, subtree: true });

  // ---------- as outras ações ----------
  async function save(p) {
    p.saved = !p.saved;
    redraw(p.id);
    hop(p.id, 'save');
    try { await api('POST', `posts/${p.id}/save`, { on: p.saved }); saveChip(p.saved ? 'Salvo. Só você vê' : 'Tirado dos salvos'); } catch (e) { p.saved = !p.saved; redraw(p.id); oops(e); }
  }
  async function repost(p, on) {
    try { const r = await api('POST', `posts/${p.id}/repost`, { on }); p.reposted = r.reposted; p.counts = r.counts; redraw(p.id); hop(p.id, 'repost'); saveChip(on ? 'Republicado' : 'Republicação desfeita'); } catch (e) { oops(e); }
  }
  async function vote(p, opt) {
    if (p.poll.mine === opt) return;
    try { p.poll = await api('POST', `posts/${p.id}/vote`, { opt }); redrawPoll(p); } catch (e) { oops(e); }
  }
  function more(a, p) {
    const mine = p.by.id === S.me.id;
    const url = `${siteUrl()}/p/${p.id}`;
    const post = p.root && all.get(p.root);
    const host = post && post.by && post.by.id === S.me.id;
    menu(a, [
      { icon: I.link, label: 'Copiar link', run: () => shareLink(url, 'Publicação no Bismuto') },
      mine && { icon: I.edit, label: 'Editar', run: () => edit(p) },
      (mine || S.me.admin || host) && { icon: I.trash, label: 'Apagar', bad: true, run: () => del(p) },
      !mine && { icon: I.flag, label: 'Denunciar', run: () => report({ post: p.id }) },
      !mine && { icon: I.ban, label: `Bloquear @${p.by.handle}`, bad: true, run: () => BzPeople.block(p.by) },
    ]);
  }
  async function del(p) {
    if (!(await ask({ title: p.parent ? 'Apagar comentário?' : 'Apagar publicação?', text: 'Não dá pra desfazer.', action: 'Apagar' }))) return;
    try {
      await api('DELETE', 'posts/' + p.id);
      if (p.parent && $('.kids', nodes(p.id)[0] || document.createElement('i'))) { const n = nodes(p.id)[0]; const k = $('.kids', n); n.className = 'cmt gone'; n.innerHTML = '<p class="muted">Comentário apagado</p>'; n.append(k); all.delete(p.id); } else gone(p.id);
      saveChip('Apagado');
    } catch (e) { oops(e); }
  }
  function edit(p) {
    const dlg = sheet(`${sheetTop('Editar')}<textarea rows="6" maxlength="2000" aria-label="Texto">${esc(p.text)}</textarea>${p.parent ? '' : `<label>Quem vê<select><option value="all">Todo mundo</option><option value="friends" ${p.audience === 'friends' ? 'selected' : ''}>Só amigos (quem se segue de volta)</option></select></label>`}<div class="foot"><button value="no" class="ghost">Cancelar</button><button type="button" data-ok>Salvar</button></div>`);
    $('[data-ok]', dlg).onclick = (e) => busy(e.target, async () => {
      const v = await api('PUT', 'posts/' + p.id, { text: $('textarea', dlg).value, audience: $('select', dlg)?.value });
      dlg.close();
      update(v);
      saveChip('Salvo');
    });
  }
  /** Troca o conteúdo na tela por uma versão nova. */
  function update(v) {
    const old = all.get(v.id);
    if (old) v.via = old.via;
    keep(v);
    for (const n of nodes(v.id)) {
      if (n.matches('.cmt')) { const b = $('.bub', n); b.innerHTML = `<a class="nm" href="/@${v.by.handle}">${esc(v.by.name)}</a>${textHtml(v, true)}`; } else n.outerHTML = card(v, { full: n.classList.contains('full') });
    }
  }
  function report(what) {
    const why = ['Ofensa ou assédio', 'Spam ou golpe', 'Nudez ou violência', 'Mentira que faz mal', 'Outro motivo'];
    const dlg = sheet(`${sheetTop('Denunciar')}<p class="muted">Quem administra o Bismuto vai ver. A pessoa não fica sabendo que foi você.</p><div class="opts">${why.map((w, i) => `<label class="inline"><input type="radio" name="why" value="${w}" ${i ? '' : 'checked'} /> ${w}</label>`).join('')}</div><textarea rows="2" maxlength="300" placeholder="Quer contar mais? (opcional)" aria-label="Detalhes"></textarea><div class="foot"><button value="no" class="ghost">Cancelar</button><button type="button" data-ok>Enviar denúncia</button></div>`);
    $('[data-ok]', dlg).onclick = (e) => busy(e.target, async () => {
      const t = $('textarea', dlg).value.trim();
      await api('POST', 'report', { ...what, reason: $('input:checked', dlg).value + (t ? ': ' + t : '') });
      dlg.close();
      saveChip('Denúncia enviada. Obrigado por avisar', '', 4000);
    });
    return dlg;
  }
  async function reactors(p) {
    let list;
    try { list = await api('GET', `posts/${p.id}/reactors`); } catch (e) { return oops(e); }
    const kinds = [...new Set(list.map((x) => x.kind))];
    const row = (k) => BzPeople.rows(list.filter((x) => !k || x.kind === k), (x) => BzReact.get(x.kind).icon);
    const dlg = sheet(`${sheetTop('Reações')}<div class="seg">${[['', 'Todas ' + list.length], ...kinds.map((k) => [k, `${BzReact.get(k).icon} ${list.filter((x) => x.kind === k).length}`])].map(([k, t], i) => `<button type="button" data-k="${esc(k)}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div><div class="plist">${row('')}</div>`);
    $('.seg', dlg).onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; BzMotion.tabs($$('.seg button', dlg), (x) => x === b); $('.plist', dlg).innerHTML = row(b.dataset.k); BzMotion.swap($('.plist', dlg)); };
  }

  // ---------- escrever ----------
  /**
   * Monta o lugar de escrever em `el`.
   * parent: comentário em; quote: citando; slot: guarda o rascunho com esse nome; onDone(publicação)
   */
  function composer(el, { parent = null, quote = null, slot = '', placeholder = 'O que tá brilhando aí?', onDone, focus = false, start = '' } = {}) {
    const st = { files: [], gif: null, poll: null, audience: store.get('aud', 'all'), link: '', card: null, sending: false };
    const max = 2000;
    el.innerHTML = `<form class="composer ${parent ? 'mini' : ''}" novalidate>${BzProfile.avatar(S.me, parent ? 's' : '')}<div class="b">
      <textarea rows="1" maxlength="${max}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">${esc(start || (slot && store.get('draft.' + slot, '')) || '')}</textarea>
      <div class="co-sug hidden" role="listbox"></div><div class="co-media"></div><div class="co-poll"></div><div class="co-link"></div>${quote ? quoteHtml({ quote }) : ''}
      <div class="co-bar"><button type="button" class="ib" data-t="file" title="Foto ou vídeo" aria-label="Foto ou vídeo">${I.photo}</button><button type="button" class="ib" data-t="gif" title="GIF" aria-label="GIF">${I.gif}</button>${parent ? '' : `<button type="button" class="ib" data-t="poll" title="Enquete" aria-label="Enquete">${I.poll}</button>`}<button type="button" class="ib" data-t="emoji" title="Emoji" aria-label="Emoji">${I.smile}</button>
      ${parent ? '' : '<button type="button" class="aud-b" data-t="aud"></button>'}<span class="spacer"></span><span class="co-n"></span><button class="${parent ? 'small' : ''}" data-send>${parent ? 'Comentar' : 'Publicar'}</button></div></div></form>`;
    const form = $('form', el);
    const ta = $('textarea', el);
    const sug = $('.co-sug', el);
    const btn = $('[data-send]', el);
    const empty = () => !ta.value.trim() && !st.files.length && !st.gif;
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 360) + 'px'; }
    function draw() {
      btn.disabled = st.sending || empty() || (st.poll && !ta.value.trim());
      const n = max - ta.value.length;
      $('.co-n', el).textContent = n < 200 ? n : '';
      form.classList.toggle('used', !empty() || !!st.poll);
      const a = $('.aud-b', el);
      if (a) a.innerHTML = `${st.audience === 'friends' ? I.friends : I.globe}<span>${st.audience === 'friends' ? 'Só amigos' : 'Todo mundo'}</span>`;
    }
    const drawMedia = () => BzMotion.grow(form, () => BzMotion.flip([$('.co-media', el)], putMedia));
    function putMedia() {
      $('.co-media', el).innerHTML = st.gif ? `<div class="cm-i" data-k="gif"><img src="${esc(st.gif.url)}" alt="" /><button type="button" class="ib" data-rm="gif" aria-label="Tirar GIF">${I.x}</button></div>`
        : st.files.map((f, i) => `<div class="cm-i" draggable="${st.files.length > 1}" data-i="${i}" data-k="${f.url}">${f.kind === 'video' ? `<video src="${f.url}" muted></video><em>${I.play}</em>` : `<img src="${f.url}" alt="" />`}<button type="button" class="ib" data-rm="${i}" aria-label="Tirar">${I.x}</button><i class="pg" style="width:${Math.round((f.pct || 0) * 100)}%"></i></div>`).join('');
      draw();
    }
    const drawPoll = () => { if (st.poll || $('.co-poll', el).firstChild) BzMotion.grow(form, putPoll); else draw(); };
    function putPoll() {
      $('.co-poll', el).innerHTML = st.poll ? `<div class="pollbox">${st.poll.opts.map((o, i) => `<div class="inline"><input value="${esc(o)}" maxlength="60" placeholder="Opção ${i + 1}" data-o="${i}" aria-label="Opção ${i + 1}" />${st.poll.opts.length > 2 ? `<button type="button" class="ib" data-ox="${i}" aria-label="Tirar opção">${I.x}</button>` : ''}</div>`).join('')}
        <div class="inline">${st.poll.opts.length < 6 ? `<button type="button" class="small ghost" data-add>${I.plus}Opção</button>` : ''}<select aria-label="Duração" data-h>${[[1, '1 hora'], [6, '6 horas'], [24, '1 dia'], [72, '3 dias'], [168, '1 semana']].map(([h, t]) => `<option value="${h}" ${st.poll.hours === h ? 'selected' : ''}>Fica aberta ${t}</option>`).join('')}</select><button type="button" class="ib" data-px aria-label="Tirar enquete">${I.trash}</button></div></div>` : '';
      draw();
    }
    async function add(files) {
      const cap = parent ? 1 : 8;
      for (const f of files) {
        if (!/^(image|video)\//.test(f.type)) { saveChip('Só dá pra colocar foto e vídeo', 'err', 4000); continue; }
        if (st.files.length >= cap) { saveChip(parent ? 'Um comentário leva só uma foto ou vídeo' : 'Máximo de 8 fotos ou vídeos', 'err', 4000); break; }
        try {
          const p = await prepare(f);
          st.gif = null;
          st.poll = null;
          st.files.push(p);
          // já vai enviando enquanto a pessoa escreve
          p.up = upload(p, (x) => { p.pct = x; const bar = $(`[data-i="${st.files.indexOf(p)}"] .pg`, el); if (bar) bar.style.width = Math.round(x * 100) + '%'; });
          p.up.catch(() => {});
          drawPoll(); drawMedia(); clearLink();
        } catch (e) { oops(e); }
      }
    }
    let lt = null;
    function clearLink() { st.link = ''; st.card = null; const x = $('.co-link', el); if (x.firstChild) BzMotion.grow(form, () => { x.innerHTML = ''; }); }
    function link() {
      if (parent || quote || st.files.length || st.gif || st.poll) return clearLink();
      const u = BzLinks.first(ta.value);
      if (!u) return clearLink();
      if (u === st.link || u === st.no) return;
      clearTimeout(lt);
      lt = setTimeout(async () => {
        st.link = u;
        const { card: c } = await api('GET', 'preview?u=' + encodeURIComponent(u)).catch(() => ({}));
        if (st.link !== u) return;
        BzMotion.grow(form, () => { $('.co-link', el).innerHTML = c ? `<div class="co-lk"><span><small>${esc(c.site || '')}</small><b>${esc(c.title || u)}</b></span><button type="button" class="ib" data-lx aria-label="Tirar prévia">${I.x}</button></div>` : ''; });
      }, 600);
    }
    // @ de alguém
    let sq = 0;
    async function suggest() {
      const m = /(^|[\s(])@([\w.]{1,20})$/.exec(ta.value.slice(0, ta.selectionStart));
      const run = ++sq;
      if (!m) return sug.classList.add('hidden');
      const r = await api('GET', 'search?q=' + encodeURIComponent(m[2].length < 2 ? m[2] + ' ' : m[2])).catch(() => null);
      if (run !== sq || !r) return;
      if (r.people.some((p) => p.handle === m[2].toLowerCase()) && r.people.length === 1) return sug.classList.add('hidden'); // já está escrito
      sug.innerHTML = r.people.slice(0, 5).map((p, i) => `<button type="button" role="option" class="${i ? '' : 'on'}" data-h="${p.handle}">${BzProfile.avatar(p, 'xs')}<b>${esc(p.name)}</b><small>@${p.handle}</small></button>`).join('');
      sug.classList.toggle('hidden', !r.people.length);
    }
    const pickAt = (h) => { const end = ta.selectionStart; const from = ta.value.slice(0, end).lastIndexOf('@'); ta.setRangeText(`@${h} `, from, end, 'end'); sug.classList.add('hidden'); ta.focus(); draw(); };
    sug.onpointerdown = (e) => { const b = e.target.closest('[data-h]'); if (b) { e.preventDefault(); pickAt(b.dataset.h); } };
    ta.oninput = () => { grow(); draw(); link(); suggest(); if (slot) store.set('draft.' + slot, ta.value || null); };
    ta.onkeydown = (e) => {
      if (!sug.classList.contains('hidden')) {
        const l = $$('button', sug);
        const i = l.findIndex((b) => b.classList.contains('on'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[i].classList.remove('on'); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].classList.add('on'); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return pickAt(l[i].dataset.h); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return sug.classList.add('hidden'); }
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); }
    };
    ta.onblur = () => setTimeout(() => sug.classList.add('hidden'), 150);
    ta.onpaste = (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); add(f); } };
    form.ondragover = (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); form.classList.add('drop'); } };
    form.ondragleave = (e) => { if (!form.contains(e.relatedTarget)) form.classList.remove('drop'); };
    form.ondrop = (e) => { form.classList.remove('drop'); if (e.dataTransfer.files.length) { e.preventDefault(); add([...e.dataTransfer.files]); } };
    // arrastar muda a ordem das fotos
    let drag = null;
    const mb = $('.co-media', el);
    mb.ondragstart = (e) => { drag = Number(e.target.closest('[data-i]')?.dataset.i); e.dataTransfer.effectAllowed = 'move'; };
    mb.ondragover = (e) => { if (drag !== null) e.preventDefault(); };
    mb.ondrop = (e) => { const to = e.target.closest('[data-i]'); if (drag === null || !to) return; e.preventDefault(); e.stopPropagation(); const [f] = st.files.splice(drag, 1); st.files.splice(Number(to.dataset.i), 0, f); drag = null; drawMedia(); };
    mb.ondragend = () => { drag = null; };
    form.oninput = (e) => { const o = e.target.closest('[data-o]'); if (o) st.poll.opts[o.dataset.o] = o.value; };
    form.onchange = (e) => { if (e.target.matches('[data-h]')) st.poll.hours = Number(e.target.value); };
    form.onclick = async (e) => {
      const t = e.target.closest('[data-t]');
      if (t) {
        const k = t.dataset.t;
        if (k === 'file') return add(await chooseFiles('image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm', !parent));
        if (k === 'gif') return pickGif(t, (g) => { st.gif = g; st.files = []; st.poll = null; clearLink(); drawPoll(); drawMedia(); });
        if (k === 'emoji') return pickEmoji(t, (x) => { ta.setRangeText(x, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); });
        if (k === 'poll') { st.poll = st.poll ? null : { opts: ['', ''], hours: 24 }; st.files = []; st.gif = null; clearLink(); drawMedia(); drawPoll(); if (st.poll) { if (!ta.value) ta.placeholder = 'Qual é a pergunta?'; $('[data-o]', el).focus(); } return; }
        if (k === 'aud') return menu(t, [['all', 'Todo mundo', 'Quem está no Bismuto', I.globe], ['friends', 'Só amigos', 'Quem você segue e te segue de volta', I.friends]].map(([v, label, hint, icon]) => ({ icon, label, hint, on: st.audience === v, run: () => { st.audience = v; store.set('aud', v); draw(); } })));
      }
      const rm = e.target.closest('[data-rm]');
      if (rm) { if (rm.dataset.rm === 'gif') st.gif = null; else st.files.splice(Number(rm.dataset.rm), 1); drawMedia(); return link(); }
      if (e.target.closest('[data-lx]')) { st.no = st.link; clearLink(); return; }
      if (e.target.closest('[data-add]')) { st.poll.opts.push(''); drawPoll(); const o = $$('[data-o]', el).at(-1); BzMotion.enter(o.parentElement); return o.focus(); }
      const ox = e.target.closest('[data-ox]');
      if (ox) { st.poll.opts.splice(Number(ox.dataset.ox), 1); return drawPoll(); }
      if (e.target.closest('[data-px]')) { st.poll = null; ta.placeholder = placeholder; return drawPoll(); }
      if (!e.target.closest('button, input, select, a')) ta.focus();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (st.sending || empty()) return;
      if (st.poll && st.poll.opts.filter((o) => o.trim()).length < 2) return saveChip('A enquete precisa de pelo menos 2 opções', 'err', 4000);
      st.sending = true;
      draw();
      form.classList.add('sending');
      btn.innerHTML = '<span class="spin"></span>' + (st.files.length ? 'Enviando' : 'Publicando');
      try {
        const media = [];
        for (const f of st.files) { try { media.push(await f.up); } catch { f.up = upload(f); media.push(await f.up); } }
        const p = await api('POST', 'posts', { text: ta.value, media, gif: st.gif, poll: st.poll && { opts: st.poll.opts.filter((o) => o.trim()), hours: st.poll.hours }, link: st.link || undefined, audience: st.audience, parent: parent || undefined, quote: quote ? quote.id : undefined });
        for (const f of st.files) URL.revokeObjectURL(f.url);
        Object.assign(st, { files: [], gif: null, poll: null });
        ta.value = '';
        ta.placeholder = placeholder;
        if (slot) store.set('draft.' + slot, null);
        clearLink(); drawPoll(); drawMedia(); grow();
        if (!parent) BzSounds.play('post');
        onDone && onDone(p);
      } catch (x) {
        // o servidor guarda por 24 horas: se venceu, na próxima tentativa envia de novo
        for (const f of st.files) f.up = Promise.reject(x), f.up.catch(() => {});
        oops(x);
      } finally {
        st.sending = false;
        form.classList.remove('sending');
        btn.textContent = parent ? 'Comentar' : 'Publicar';
        draw();
      }
    };
    draw();
    requestAnimationFrame(() => { grow(); if (focus) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } if (ta.value) link(); });
    return { get dirty() { return !empty(); }, focus: () => ta.focus(), add };
  }
  /** Janela de publicar, de qualquer tela. */
  function write({ quote = null, start = '' } = {}) {
    const dlg = document.createElement('dialog');
    dlg.className = 'write';
    dlg.dataset.stay = '';
    dlg.innerHTML = `<div class="modal-inner">${sheetTop(quote ? 'Citar publicação' : 'Nova publicação')}<div data-c></div></div>`;
    document.body.append(dlg);
    dlg.showModal();
    const c = composer($('[data-c]', dlg), { quote, slot: quote ? '' : 'main', start, focus: true, onDone: (p) => { dlg.close(); added(p); } });
    $('.dlg-top .ib', dlg).onclick = () => dlg.close();
    dlg.addEventListener('click', (e) => { if (e.target === dlg && !c.dirty) dlg.close(); });
    dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 260));
    return c;
  }
  /** Publiquei: entra no topo do feed, se ele estiver aberto. */
  function added(p) {
    saveChip('Publicado');
    if (!BzFeed.add(p) && location.pathname === '/@' + S.me.handle) go(location.pathname);
  }
  /** Põe um comentário na tela, dentro de `at`: a lista (.cmts) ou o comentário respondido. Se já está lá, não repete. */
  function put(at, c, depth = 0) {
    const had = $(`.cmt[data-post="${c.id}"]`, at);
    if (had) return had;
    let list = at;
    if (!at.matches('.cmts')) {
      list = $(':scope > .kids', at);
      if (!list) { list = document.createElement('div'); list.className = 'kids' + (depth > 2 ? ' flat' : ''); at.append(list); }
    }
    list.insertAdjacentHTML('beforeend', comment(c, depth));
    BzMotion.enter(list.lastElementChild);
    return list.lastElementChild;
  }
  /** Alguém comentou na publicação aberta: o que falta entra no lugar dele, sem rolar nem redesenhar o que a pessoa está lendo. */
  async function catchUp(id) {
    const t = await api('GET', 'posts/' + id).catch(() => null);
    const list = $('#page-view .thread .cmts');
    if (!t || !list || opened() !== id) return;
    const add = (at, items, depth) => {
      for (const c of items) {
        const had = $(`.cmt[data-post="${c.id}"]`, at);
        if (had) add(had, c.replies || [], depth + 1);
        else put(at, c, depth);
      }
    };
    add(list, t.comments, 0);
    const none = $('#page-view .small-e');
    if (none && t.comments.length) BzMotion.remove(none);
  }
  function replyTo(root, p) {
    const had = $(':scope > .re-box', root);
    $$('.re-box').forEach((x) => BzMotion.remove(x));
    if (had) return;
    const box = document.createElement('div');
    box.className = 're-box';
    $('.cmt-in', root).after(box);
    composer(box, { parent: p.id, placeholder: `Responder ${first(p.by)}`, focus: true, start: p.by.id === S.me.id ? '' : `@${p.by.handle} `, onDone: (c) => {
      BzMotion.remove(box);
      put(root, { ...c, replies: [] }, 1);
    } });
    BzMotion.open(box);
  }

  // ---------- a página de uma publicação ----------
  /** `old`: a mesma tela, sendo atualizada. */
  async function page(el, id, old) {
    el.innerHTML = `<header class="p-head"><button type="button" class="ib" data-back aria-label="Voltar">${I.back}</button><h1>Publicação</h1>${BzPages.again}</header><div class="thread"><div class="skel" style="height:260px"></div></div>`;
    const box = $('.thread', el);
    let t;
    try { t = await api('GET', 'posts/' + id); } catch (e) { box.innerHTML = `<div class="empty"><span class="big">${I.warn}</span><b>${esc(e.message)}</b><p>Pode ter sido apagada, ou não é pra todo mundo.</p><a class="btn small" href="/">Voltar pro início</a></div>`; return false; }
    if (!box.isConnected) return;
    el.post = t.post.id;
    box.innerHTML = `${card(t.post, { full: true })}<div class="card cm-box"><div data-new></div><div class="cmts">${t.comments.map((c) => comment(c)).join('')}</div>${t.comments.length ? '' : '<div class="empty small-e"><p>Ninguém comentou ainda. Puxa a conversa!</p></div>'}</div>`;
    BzMotion.arrive(box.children);
    composer($('[data-new]', box), { parent: t.post.id, placeholder: 'Escreva um comentário', focus: !t.focus && location.search === '?comentar', onDone: (c) => {
      if ($('.small-e', box)) BzMotion.remove($('.small-e', box));
      put($('.cmts', box), { ...c, replies: [] }).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } });
    const at = t.focus && $(`.cmt[data-post="${t.focus}"]`, box);
    if (at) {
      at.classList.add('here');
      if (!old) {
        if (location.search === '?comentar') replyTo(at, all.get(t.focus));
        $('.cmt-in', at).scrollIntoView({ block: 'center' });
        BzMotion.glow($('.bub', at));
      }
    }
  }

  // ---------- tempo real ----------
  bz.on('live', (ev) => {
    if (ev.t === 'gone-post') return gone(ev.id);
    if (ev.t === 'poll') { // alguém votou
      const p = all.get(ev.id);
      if (p && p.poll) { p.poll = ev.poll; redrawPoll(p); }
      return;
    }
    if (ev.t !== 'count') return;
    const p = all.get(ev.id);
    if (!p) return;
    const more2 = ev.counts.com > p.counts.com;
    p.counts = ev.counts;
    redraw(ev.id);
    if (ev.text !== undefined && ev.text !== p.text) { p.text = ev.text; p.edited = ev.edited; for (const n of nodes(ev.id)) { const t = $('.p-text', n); if (t && t.closest('[data-post]') === n) t.innerHTML = rich(p.text, p.names); } }
    // comentário novo na publicação aberta. Espera um pouco: o que eu mesmo mandei entra pela resposta do envio
    if (more2 && opened() === ev.id) setTimeout(() => { if (opened() === ev.id && $$('#page-view .cmts .cmt:not(.gone)').length < all.get(ev.id)?.counts.com) catchUp(ev.id); }, 700);
  });
  setInterval(() => { for (const t of $$('time[data-at]')) { const v = ago(Number(t.dataset.at)); if (t.textContent !== v) t.textContent = v; } }, 30000);

  return { card, comment, page, composer, write, viewer, report, burst, openPal, closePal, all, keep, react };
})();

/* O feed: Para você (de todo mundo) e Seguindo (só de quem eu sigo), do mais novo pro mais antigo. */
const BzFeed = (() => {
  const el = $('#page-feed');
  const st = { tab: '', seen: [], next: null, busy: false, fresh: 0, run: 0 };
  function build() {
    el.innerHTML = `<div class="tray" id="tray"></div><div class="card co-card" id="feedNew"></div>
      <div class="seg wide" role="tablist"><button type="button" role="tab" data-tab="foryou">Para você</button><button type="button" role="tab" data-tab="following">Seguindo</button>${BzPages.again}</div>
      <button type="button" class="fresh small hidden" id="fresh"></button><div class="list" id="feedList"></div><div class="feed-end" id="feedEnd"></div>`;
    BzPosts.composer($('#feedNew'), { slot: 'main', onDone: (p) => { saveChip('Publicado'); add(p); } });
    $('.seg', el).onclick = (e) => { const b = e.target.closest('.seg [data-tab]'); if (b) tab(b.dataset.tab); };
    $('#fresh').onclick = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); load(true); };
    more.observe($('#feedEnd'));
  }
  const more = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) load(); }, { rootMargin: '900px' });
  function tab(t) {
    st.tab = t;
    bz.saveConfig({ feed: { tab: t } });
    BzMotion.tabs($$('.seg [data-tab]', el), (b) => b.dataset.tab === t);
    load(true);
  }
  async function load(first) {
    if (first) { Object.assign(st, { seen: [], next: true, busy: false, fresh: 0 }); st.run++; BzMotion.hide($('#fresh'), { transform: 'translateY(-10px)' }); if (!$('#feedList').childElementCount) $('#feedList').innerHTML = '<div class="skel" style="height:220px"></div>'.repeat(3); }
    if (st.busy || !st.next || !S.me) return;
    st.busy = true;
    const run = st.run;
    const list = $('#feedList');
    if (!first) $('#feedEnd').innerHTML = '<span class="spin"></span>';
    try {
      const r = st.tab === 'following' ? await api('GET', 'following' + (st.next === true ? '' : '?before=' + st.next)) : await api('POST', 'feed', { seen: st.seen });
      if (run !== st.run) return;
      if (first) list.innerHTML = '';
      const items = r.items.filter((p) => !st.seen.includes(p.id));
      st.seen.push(...items.map((p) => p.id));
      list.insertAdjacentHTML('beforeend', items.map((p) => BzPosts.card(p)).join(''));
      st.next = r.next;
      if (!list.childElementCount) list.innerHTML = empty();
      if (first) BzMotion.arrive(list.children);
      $('#feedEnd').innerHTML = st.next || !items.length && !st.seen.length ? '' : `<span class="muted">${st.seen.length > 4 ? 'Você viu tudo por aqui' : ''}</span>`;
    } catch (e) {
      if (run !== st.run) return;
      st.next = null;
      const html = `<div class="empty"><span class="big">${I.warn}</span><b>${esc(e.message)}</b><button type="button" class="small" data-again>Tentar de novo</button></div>`;
      if (first) list.innerHTML = html; else $('#feedEnd').innerHTML = html;
      $('[data-again]', el).onclick = () => load(true);
    } finally { if (run === st.run) { st.busy = false; if (st.next && $('#feedEnd').getBoundingClientRect().top < innerHeight + 900 && !el.classList.contains('hidden')) load(); } }
  }
  const empty = () => (st.tab === 'following'
    ? `<div class="card empty"><span class="big">${I.people}</span><b>Siga gente pra encher este espaço</b><p>Aqui aparece, em ordem, tudo de quem você segue.</p><a class="btn small" href="/explorar">Achar pessoas</a></div>`
    : `<div class="card empty"><span class="big">${I.crystal}</span><b>Ainda está quieto por aqui</b><p>Publique a primeira coisa ou chame alguém. Quem entra pelo seu convite já começa te seguindo.</p><button type="button" class="small" data-invite>${I.invite}Convidar alguém</button></div>`);
  /** Coloca no topo o que eu acabei de publicar. */
  function add(p) {
    const list = $('#feedList');
    if (!list || el.classList.contains('hidden')) { st.stale = true; return false; }
    if (st.seen.includes(p.id)) return true;
    if ($('.empty', list)) BzMotion.remove($('.empty', list));
    st.seen.push(p.id);
    list.insertAdjacentHTML('afterbegin', BzPosts.card(p));
    BzMotion.enter(list.firstElementChild);
    return true;
  }
  bz.on('live', (ev) => {
    if (ev.t !== 'post' || !$('#fresh') || st.seen.includes(ev.id) || (st.tab === 'following' && !ev.following)) return;
    if ($('#feedList .empty')) return void load(true); // estava vazio: já mostra
    st.fresh++;
    $('#fresh').innerHTML = `${BzProfile.avatar(ev.by, 'xs')}${st.fresh === 1 ? 'Publicação nova' : `${st.fresh} publicações novas`}`;
    $('#fresh').classList.remove('hidden');
  });
  return {
    add,
    show() {
      if (!$('#feedList')) { build(); tab(S.cfg.feed.tab === 'following' ? 'following' : 'foryou'); } else if (st.stale) { st.stale = false; load(true); }
      BzMoments.tray();
    },
    reload: () => load(true),
    reset() { el.innerHTML = ''; st.tab = ''; },
  };
})();
