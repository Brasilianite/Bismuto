/*
 * Neve do Natal. Cai por cima do app sem atrapalhar o clique, e vai se juntando no fundo da janela.
 * O monte, sim, pega o clique: cada um é uma pazada, com som (BzSounds.shovel). Segurar e arrastar vai limpando.
 */
window.BzSnow = (() => {
  const COL = 8; // largura de cada coluna do monte, em px
  const MAX = innerWidth < 760 ? 34 : 64; // altura em que o monte para de crescer: não pode engolir a tela
  const REACH = 95; // metade da largura de uma pazada
  const STEP = 66; // arrastando, uma pazada a cada tanto: menos que o miolo limpo, pra não sobrar neve no meio
  const SPEED = 0.17; // px por segundo que o monte sobe quando está vazio; vai diminuindo até MAX
  const SHOVEL = '<svg viewBox="0 0 64 64"><path d="M58 6L30 34" stroke="#8a5426" stroke-width="6" stroke-linecap="round"/><path d="M52 3L61 12" stroke="#A9D943" stroke-width="6" stroke-linecap="round"/><path d="M22 26L38 42L24 58Q8 62 3 61Q2 56 6 40Z" fill="#c8d3df" stroke="#76879a" stroke-width="2.5" stroke-linejoin="round"/><path d="M27 37L13 51" stroke="#76879a" stroke-width="2.5" stroke-linecap="round"/></svg>';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rnd = (a, b) => a + Math.random() * (b - a);
  let box = null; // a camada, enquanto está nevando
  let [canvas, g, pile, path, shade] = [];
  let [W, H, scale] = [0, 0, 1];
  let h = new Float32Array(0); // altura do monte em cada coluna
  let flakes = [];
  let chunks = []; // neve que voou da pá
  let last = 0;
  let drawn = 0;
  let frameId = 0;

  const newFlake = (y) => { const r = rnd(1.1, 3.6); return { x: rnd(0, W), y, r, vy: 18 + r * rnd(9, 14), sway: rnd(6, 20), ph: rnd(0, 6.3), a: rnd(0.4, 0.9) }; };
  const col = (x) => Math.max(0, Math.min(h.length - 1, Math.round(x / COL)));

  function size() {
    const r = box.getBoundingClientRect();
    const z = box.currentCSSZoom || 1;
    const [w, hh] = [r.width / z, r.height / z];
    if (!w || (w === W && hh === H && scale === z * devicePixelRatio)) return;
    [W, H, scale] = [w, hh, z * devicePixelRatio];
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const old = h;
    h = new Float32Array(Math.ceil(W / COL) + 1);
    for (let i = 0; i < h.length; i++) h[i] = old.length ? old[Math.min(i, old.length - 1)] : 0;
    const n = Math.round(Math.max(35, Math.min(110, (W * H) / 13000)));
    flakes = flakes.filter((f) => f.x <= W).slice(0, n);
    while (flakes.length < n) flakes.push(newFlake(rnd(-H * 0.3, H)));
    drawPile();
  }
  /** O que teria se juntado em `sec` segundos com o app escondido. */
  function settle(sec) {
    const left = Math.exp((-SPEED * sec) / MAX);
    const [a, b] = [rnd(0, 6), rnd(0, 6)];
    for (let i = 0; i < h.length; i++) h[i] += (MAX - h[i]) * (1 - left) * (0.88 + 0.08 * Math.sin(i * 0.13 + a) + 0.04 * Math.sin(i * 0.37 + b));
    drawPile();
  }
  function land(x, amount) {
    const i = col(x);
    for (const [d, part] of [[-2, 0.1], [-1, 0.2], [0, 0.4], [1, 0.2], [2, 0.1]]) if (h[i + d] !== undefined) h[i + d] += amount * part * (1 - h[i + d] / MAX);
  }
  /** Barranco muito em pé escorre pro lado. */
  function slump() {
    for (let i = 1; i < h.length; i++) {
      const d = h[i] - h[i - 1];
      if (Math.abs(d) > 7) { const m = (Math.abs(d) - 7) * 0.25 * Math.sign(d); h[i] -= m; h[i - 1] += m; }
    }
  }
  function drawPile() {
    const top = Math.max(0, ...h);
    // só o tamanho do monte: o resto da tela continua clicável
    const tall = Math.ceil(top) + 4;
    pile.style.height = tall + 'px';
    pile.style.display = top < 1 ? 'none' : '';
    pile.firstChild.setAttribute('viewBox', `0 0 ${W} ${tall}`);
    const y = (i) => tall - h[i];
    let line = `M0 ${y(0).toFixed(1)}`;
    for (let i = 0; i < h.length - 1; i++) line += `Q${i * COL} ${y(i).toFixed(1)} ${(i + 0.5) * COL} ${((y(i) + y(i + 1)) / 2).toFixed(1)}`;
    line += `L${W} ${y(h.length - 1).toFixed(1)}`;
    path.setAttribute('d', `${line}V${tall}H0Z`);
    shade.setAttribute('d', line);
  }
  function frame(now) {
    frameId = requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    if (dt < 0.03) return; // 30 quadros por segundo bastam
    last = now;
    size();
    if (!W) return;
    if (dt > 2) return settle(dt); // estava em outra aba: a neve continuou caindo
    const grow = (SPEED * W * dt) / COL;
    dt = Math.min(dt, 0.05); // trocar de aba trava a tela um instante: os flocos seguem de onde estavam, sem pular
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff';
    // o quanto cada floco soma sai da velocidade do monte, então janela grande e pequena enchem igual
    const per = grow / Math.max(0.01, flakes.reduce((s, f) => s + (f.vy * dt) / H, 0));
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.ph += dt * 1.1;
      const x = f.x + Math.sin(f.ph) * f.sway;
      if (f.y > H - h[col(x)]) { land(x, per); Object.assign(f, newFlake(rnd(-30, -5))); continue; }
      g.globalAlpha = f.a;
      g.beginPath();
      g.arc(x, f.y, f.r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    chunks = chunks.filter((c) => c.y < H + 20);
    for (const c of chunks) {
      c.vy += 900 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      g.beginPath();
      g.arc(c.x, c.y, c.r, 0, 7);
      g.fill();
    }
    if (now - drawn > 200) { drawn = now; slump(); drawPile(); }
  }

  /** Uma pazada em x (px da camada). */
  function dig(x) {
    const depth = h[col(x)];
    const side = x > W / 2 ? -1 : 1; // joga pro lado que tem mais espaço
    let took = 0;
    for (let i = 0; i < h.length; i++) {
      const d = Math.abs(i * COL - x) / REACH;
      if (d >= 1) continue;
      const keep = d < 0.72 ? 0 : (d - 0.72) / 0.28;
      took += h[i] * (1 - keep);
      h[i] *= keep;
    }
    drawPile();
    if (window.BzSounds) BzSounds.shovel();
    if (reduced.matches) return;
    for (let i = 0; i < Math.min(46, 10 + took / 12); i++) chunks.push({ x: x + rnd(-60, 60), y: H - rnd(0, depth), r: rnd(1.5, 5.5), vx: side * rnd(40, 330), vy: rnd(-480, -170) });
    const s = document.createElement('i');
    s.className = 'snow-shovel';
    s.innerHTML = SHOVEL;
    s.style.left = x + 'px';
    s.style.scale = `${-side} 1`; // a pá entra pelo lado de onde a neve sai
    box.append(s);
    const a = s.animate([{ transform: 'translate(34px, -14px) rotate(-8deg)', opacity: 0 }, { transform: 'translate(20px, 0) rotate(-12deg)', opacity: 1, offset: 0.15 }, { transform: 'translate(-26px, 4px) rotate(-16deg)', opacity: 1, offset: 0.45, easing: 'ease-out' }, { transform: 'translate(-44px, -52px) rotate(34deg)', opacity: 1, offset: 0.75 }, { transform: 'translate(-44px, -56px) rotate(38deg)', opacity: 0 }], { duration: 560, easing: 'ease-in-out' });
    a.onfinish = a.oncancel = () => s.remove();
  }
  const xOf = (e) => (e.clientX - box.getBoundingClientRect().left) / (box.currentCSSZoom || 1);

  function start() {
    box = document.createElement('div');
    box.className = 'snow';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<canvas></canvas><div class="snow-pile"><svg preserveAspectRatio="none"><defs><linearGradient id="snowFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe0f0"/></linearGradient></defs><path fill="url(#snowFill)" class="snow-heap"/><path class="snow-edge"/></svg></div>';
    document.body.append(box);
    canvas = $('canvas', box);
    g = canvas.getContext('2d');
    pile = $('.snow-pile', box);
    path = $('.snow-heap', box);
    shade = $('.snow-edge', box);
    let at = null; // onde foi a última pazada, enquanto segura o botão
    path.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      path.setPointerCapture(e.pointerId);
      dig(at = xOf(e));
    });
    path.addEventListener('mousedown', (e) => e.preventDefault()); // quem está escrevendo não perde o cursor
    path.addEventListener('pointermove', (e) => {
      if (at === null || Math.abs(xOf(e) - at) < STEP) return;
      const x = xOf(e);
      // mouse rápido pula pedaços: limpa o caminho todo
      for (const dir = Math.sign(x - at); Math.abs(x - at) >= STEP;) { at += dir * STEP; if (h[col(at)] > 1) dig(at); }
    });
    for (const ev of ['pointerup', 'pointercancel']) path.addEventListener(ev, () => { at = null; });
    size();
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(frameId);
    box.remove();
    box = null;
    [W, H] = [0, 0];
    h = new Float32Array(0);
    flakes = [];
    chunks = [];
  }
  /** Neva no Natal. Com "movimento reduzido" no aparelho, ou com a neve desligada nos Ajustes, não. */
  function sync() {
    const on = document.documentElement.dataset.season === 'natal' && !reduced.matches && S.cfg.look.snow !== false;
    if (on && !box) start();
    else if (!on && box) stop();
  }
  reduced.addEventListener('change', sync);
  return { sync, settle, dig, get heap() { return [...h]; }, get flakes() { return flakes.length; } };
})();
