/*
 * Movimento da tela. Só anima o que mudou de verdade: a tela se redesenha sozinha a toda hora,
 * e sem mudança nada pode se mexer. Com "movimento reduzido" no aparelho, tudo troca na hora.
 */
const BzMotion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const on = () => !reduced.matches && document.visibilityState === 'visible';
  const EASE = 'cubic-bezier(.2, .8, .2, 1)';
  const zoomOf = (el) => el.currentCSSZoom || 1; // getBoundingClientRect vem com o zoom, o CSS não
  const shown = (el) => el.offsetWidth > 0;
  const inside = (r, box) => r.bottom > box.top && r.top < box.bottom && r.width > 0;

  // ---------- cópias que voam por cima da tela ----------
  const ghosts = new Set(); // { el, key, end }
  /** Põe `el` solto na tela, no lugar `r`. A camada repete a classe de `root` pra ele continuar com a mesma cara. */
  function lift(el, r, root, key) {
    const layer = document.createElement('div');
    layer.className = root.className + ' bz-ghosts';
    layer.setAttribute('aria-hidden', 'true');
    layer.inert = true;
    layer.append(el);
    (root.closest('dialog') || document.body).append(layer);
    const z = zoomOf(layer);
    el.removeAttribute('id');
    Object.assign(el.style, { left: r.left / z + 'px', top: r.top / z + 'px', width: r.width / z + 'px', height: r.height / z + 'px' });
    const g = { el, key, end: () => { if (ghosts.delete(g)) { layer.remove(); g.done?.(); } } };
    ghosts.add(g);
    return g;
  }
  function run(g, frames, opts) {
    const a = g.el.animate(frames, { easing: EASE, fill: 'forwards', ...opts });
    a.onfinish = a.oncancel = g.end;
  }
  const leave = (el, r, root) => run(lift(el, r, root), [{ opacity: getComputedStyle(el).opacity || 1 }, { opacity: 0, transform: 'scale(.94)' }], { duration: 180 });
  function fly(el, from, to, root, key, landed) {
    const g = lift(el.cloneNode(true), from, root, key);
    const z = zoomOf(g.el);
    el.style.opacity = 0; // transparente, não escondido: já dá pra clicar e arrastar
    g.done = () => { el.style.opacity = ''; };
    g.el.style.width = to.width / z + 'px';
    g.el.style.height = to.height / z + 'px';
    const [x, y] = [(to.left - from.left) / z, (to.top - from.top) / z];
    const a = g.el.animate([{ transform: 'none' }, { transform: `translate(${x / 2}px, ${y / 2}px) scale(1.04)`, offset: 0.5 }, { transform: `translate(${x}px, ${y}px)` }], { duration: 480, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' });
    a.onfinish = () => { g.end(); if (el.isConnected) landed?.(el); };
    a.oncancel = g.end;
  }

  /**
   * Roda `change` (que redesenha os `roots`) e anima a diferença entre antes e depois. Cada item tem `data-k`, que diz quem
   * ele é; `data-flow`, se tiver, liga um item que sumiu a outro que apareceu em outra lista.
   * `moved(el, de, para)` roda quando um item termina de mudar de lista.
   */
  function flip(roots, change, { moved } = {}) {
    if (!on() || !roots.some(shown) || roots.some((x) => x.ownerDocument !== document)) return change();
    const old = new Map();
    for (const root of roots) {
      const box = root.getBoundingClientRect();
      for (const el of root.querySelectorAll('[data-k]')) {
        const r = el.getBoundingClientRect();
        old.set(el.dataset.k, { el, root, r, seen: inside(r, box) });
      }
    }
    for (const g of [...ghosts]) { // redesenhou no meio do voo: continua de onde estava
      const o = g.key && old.get(g.key);
      if (o) { o.r = g.el.getBoundingClientRect(); o.seen = true; }
      if (g.key) g.end();
    }
    change();
    const fresh = [];
    const plan = [];
    for (const root of roots) {
      const box = root.getBoundingClientRect();
      for (const el of root.querySelectorAll('[data-k]')) {
        const now = { el, root, r: el.getBoundingClientRect() };
        now.seen = inside(now.r, box);
        const was = old.get(el.dataset.k);
        old.delete(el.dataset.k);
        if (was) plan.push([was, now]);
        else fresh.push(now);
      }
    }
    const gone = [...old.values()];
    const enter = fresh.filter((now) => {
      const i = now.el.dataset.flow ? gone.findIndex((g) => g.root !== now.root && g.el.dataset.flow === now.el.dataset.flow) : -1;
      if (i >= 0) plan.push([gone.splice(i, 1)[0], now]);
      return i < 0;
    });
    for (const [was, now] of plan) {
      const { el, root, r } = now;
      if (was.root !== root) {
        if (was.seen && now.seen) fly(el, was.r, r, root, el.dataset.k, () => moved?.(el, was.root, root));
        else moved?.(el, was.root, root);
        continue;
      }
      const z = zoomOf(el);
      const [x, y] = [(was.r.left - r.left) / z, (was.r.top - r.top) / z];
      if ((Math.abs(x) > 1 || Math.abs(y) > 1) && (was.seen || now.seen)) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 280, easing: EASE });
    }
    enter.filter((x) => x.seen).forEach(({ el }, i) => el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.98)' }, {}], { duration: 240, delay: Math.min(i, 10) * 28, easing: EASE, fill: 'backwards' }));
    for (const g of gone) if (g.seen && !g.el.isConnected) leave(g.el, g.r, g.root);
  }
  const drawn = new WeakMap();
  /** innerHTML que só mexe na tela se o conteúdo mudou. Devolve se mexeu. */
  function html(el, text) {
    if (drawn.get(el) === text && el.childNodes.length) return false;
    drawn.set(el, text);
    el.innerHTML = text;
    return true;
  }
  /** Uma lista só: troca o conteúdo animando quem entrou, saiu e mudou de lugar. */
  function list(el, text) {
    if (drawn.get(el) !== text || !el.childNodes.length) flip([el], () => html(el, text));
  }

  // ---------- linhas de formulário ----------
  const enter = (el) => { if (on() && el) el.animate([{ opacity: 0, transform: 'translateY(-8px)' }, {}], { duration: 200, easing: EASE }); };
  /** Tira a linha da página na hora (quem lê o formulário já não acha) e fecha o espaço dela aos poucos. */
  function remove(el) {
    if (!on() || !shown(el)) return el.remove();
    const root = el.parentElement;
    if (getComputedStyle(root).display === 'grid') return drop(el); // na grade os vizinhos ocupam o lugar
    const r = el.getBoundingClientRect();
    const h = r.height / zoomOf(el);
    const gap = document.createElement('div');
    gap.className = 'bz-gap';
    const m = getComputedStyle(el).marginBottom;
    el.replaceWith(gap);
    leave(el, r, root);
    const a = gap.animate([{ height: h + 'px', marginBottom: m }, { height: 0, marginBottom: `-${getComputedStyle(root).rowGap === 'normal' ? '0px' : getComputedStyle(root).rowGap}` }], { duration: 200, easing: EASE });
    a.onfinish = a.oncancel = () => gap.remove();
  }

  // ---------- chegar, sumir e crescer ----------
  /** Conteúdo que acabou de chegar: um atrás do outro, só o que está à vista. */
  function arrive(els) {
    if (!on()) return;
    const seen = [...els].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; });
    seen.forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(12px)' }, {}], { duration: 280, delay: Math.min(i, 8) * 40, easing: EASE, fill: 'backwards' }));
  }
  /** Troca de tela, de aba ou de foto. `x` e `y`: de onde vem. */
  function swap(el, { x = 0, y = 8, ms = 220 } = {}) { if (on() && el) el.animate([{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, {}], { duration: ms, easing: EASE }); }
  /** Esconde na hora, e uma cópia some no lugar. */
  function hide(el, to = {}) {
    if (el.classList.contains('hidden')) return;
    if (on() && shown(el) && el.ownerDocument === document) run(lift(el.cloneNode(true), el.getBoundingClientRect(), el.parentElement), [{}, { opacity: 0, transform: 'translateY(8px)', ...to }], { duration: 180 });
    el.classList.add('hidden');
  }
  /** Tira da página, e ele mesmo some por cima. */
  function drop(el) {
    if (!on() || !shown(el) || el.ownerDocument !== document) return el.remove();
    leave(el, el.getBoundingClientRect(), el.parentElement);
  }
  /** Some por inteiro antes de esconder: a tela de abertura. */
  function away(el) {
    if (!on() || !shown(el)) return el.classList.add('hidden');
    el.style.pointerEvents = 'none';
    const a = el.animate([{}, { opacity: 0 }], { duration: 280, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = a.oncancel = () => el.classList.add('hidden');
  }
  const growing = new WeakMap();
  /** Roda `change` e leva a altura de `el` do tamanho de antes pro novo. */
  function grow(el, change) {
    if (!on() || !shown(el)) return void change();
    const a = el.getBoundingClientRect().height;
    growing.get(el)?.cancel();
    change();
    const b = el.getBoundingClientRect().height;
    if (Math.abs(a - b) < 1) return;
    const z = zoomOf(el);
    growing.set(el, el.animate([{ height: a / z + 'px', overflow: 'hidden' }, { height: b / z + 'px', overflow: 'hidden' }], { duration: 240, easing: EASE }));
  }
  /** O que acabou de entrar abre espaço aos poucos. */
  function open(el) {
    if (!on() || !shown(el)) return;
    const h = el.getBoundingClientRect().height / zoomOf(el);
    el.animate([{ height: 0, marginTop: 0, opacity: 0, overflow: 'hidden' }, { height: h + 'px', overflow: 'hidden' }], { duration: 240, easing: EASE });
  }

  // ---------- abas ----------
  /** O fundo da aba marcada (o ::before dela) escorrega da antiga até a nova. */
  function slide(was, now) {
    if (!on() || !was || !now || was === now || !shown(was) || !shown(now)) return;
    const [a, b] = [was.getBoundingClientRect(), now.getBoundingClientRect()];
    const z = zoomOf(now);
    const px = (n) => n / z + 'px';
    const start = { left: px(a.left - b.left), right: px(b.right - a.right) };
    if (Math.abs(a.top - b.top) > 1) Object.assign(start, { top: px(a.top - b.top), bottom: px(b.bottom - a.bottom) });
    now.animate([start, {}], { duration: 280, easing: EASE, pseudoElement: '::before' });
  }
  /** Marca a aba que passar no `test`. */
  function tabs(list, test) {
    const was = list.find((x) => x.classList.contains('on'));
    for (const x of list) { const yes = test(x); x.classList.toggle('on', yes); if (x.getAttribute('role') === 'tab') x.setAttribute('aria-selected', yes); }
    slide(was, list.find((x) => x.classList.contains('on')));
  }

  // ---------- números, barras e menu ----------
  /** Um pulinho no ícone que mudou. */
  function pop(el) { if (on() && el) el.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.25)', offset: 0.45 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); }
  function num(el, value) {
    const v = String(value);
    if (el.textContent === v) return;
    const had = el.textContent !== '';
    el.textContent = v;
    if (on() && v && shown(el)) el.animate([{ transform: had ? 'none' : 'scale(.4)' }, { transform: 'scale(1.3)', offset: 0.4 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }
  /** Anima uma propriedade do valor antigo pro que já está na página. */
  function from(el, prop, was, now) {
    if (on() && el && was !== now) el.animate([{ [prop]: was }, { [prop]: now }], { duration: 700, easing: EASE });
  }
  // ---------- comemoração ----------
  function confetti(el, n = 34) {
    if (!on() || !shown(el)) return;
    const r = el.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'bz-confetti';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
    const z = zoomOf(layer);
    const colors = ['--lima', '--oliva', '--luz', '--floresta-2', '--areia', '--ok'];
    const all = Array.from({ length: n }, (_, i) => {
      const p = document.createElement('i');
      p.style.cssText = `left:${(r.left + r.width / 2) / z}px;top:${(r.top + r.height / 2) / z}px;background:var(${colors[i % colors.length]})`;
      layer.append(p);
      const a = Math.random() * Math.PI * 2;
      const d = 50 + Math.random() * 110;
      const [x, y, t] = [Math.cos(a) * d, Math.sin(a) * d * 0.8 - 40, Math.random() * 720 - 360];
      return p.animate([{ transform: 'scale(.4)' }, { transform: `translate(${x}px, ${y}px) rotate(${t}deg)`, opacity: 1, offset: 0.45, easing: 'ease-in' }, { transform: `translate(${x * 1.15}px, ${y + 130}px) rotate(${t * 2}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.1, .8, .3, 1)', fill: 'forwards' }).finished;
    });
    Promise.allSettled(all).then(() => layer.remove());
  }
  function glow(el) {
    if (on()) el.animate([{ boxShadow: '0 0 0 0 var(--lima)', borderColor: 'var(--lima)' }, { boxShadow: '0 0 22px 3px var(--lima)', borderColor: 'var(--lima)', offset: 0.3 }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1300, easing: 'ease-out' });
  }

  /** Troca o tema com a tela antiga sumindo por cima da nova. */
  async function fade(change) {
    if (!on() || !document.startViewTransition) return change();
    const t = document.startViewTransition(change);
    t.ready.catch(() => {}); // janela escondida no meio: troca sem animar
    t.finished.catch(() => {});
    await t.updateCallbackDone;
  }
  const skeleton = (n, h = 74) => `<div class="skel" style="height:${h}px"></div>`.repeat(n);
  /** Blocos cinza enquanto a primeira carga não chega. Se já tem conteúdo, fica o que está. */
  function waiting(el, n, h) { if (!el.childElementCount) el.innerHTML = skeleton(n, h); }

  return { on, flip, list, html, enter, remove, arrive, swap, hide, drop, away, grow, open, slide, tabs, pop, num, from, confetti, glow, fade, waiting };
})();
