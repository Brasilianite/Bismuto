/*
 * Clicar na logo da Brasilianite faz ela se mexer, de um jeito diferente em cada data comemorativa.
 * Durante a animação, a logo sai de cena e entram duas camadas no lugar: a logo lisa (logo.png) e o enfeite da data
 * (arte-<data>.png), que assim se mexem separados. As duas saem de tools/make-season-logos.js.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.BzLogo = make();
})(typeof self !== 'undefined' ? self : this, () => {
  // onde a logo lisa fica embaixo do enfeite: x, y e tamanho, num quadro de 480
  const FRAME = 480;
  const AT = { natal: [36, 82, 396], anonovo: [42, 72, 396], carnaval: [40, 72, 400], tiradentes: [16, 10, 432], junina: [44, 92, 384], patria: [16, 10, 432], halloween: [48, 98, 378], finados: [12, 20, 436] };
  const svg = (box, body) => `<svg viewBox="${box}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  const starPath = (cx, cy, r) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2; const d = i % 2 ? r * 0.42 : r; return `${(cx + Math.cos(a) * d).toFixed(1)} ${(cy + Math.sin(a) * d).toFixed(1)}`; }).join('L') + 'Z';
  const DRAW = {
    flake: svg('0 0 24 24', `<g stroke="#eaf6ff" stroke-width="2.4" stroke-linecap="round" fill="none">${[0, 60, 120].map((r) => `<path transform="rotate(${r} 12 12)" d="M12 2V22M8.5 4L12 7L15.5 4M8.5 20L12 17L15.5 20"/>`).join('')}</g>`),
    star: (c) => svg('0 0 24 24', `<path d="${starPath(12, 12, 11)}" fill="${c}"/>`),
    bat: svg('0 0 48 28', '<path d="M24 8L20 3L20 9Q12 2 1 5Q7 10 7 18Q12 13 16 19Q20 17 24 26Q28 17 32 19Q36 13 41 18Q41 10 47 5Q36 2 28 9L28 3Z" fill="#a56be8"/><circle cx="21.6" cy="11.5" r="1.4" fill="#ffd35c"/><circle cx="26.4" cy="11.5" r="1.4" fill="#ffd35c"/>'),
    flag: (c) => svg('0 0 24 28', `<path d="M2 2H22V26L12 18L2 26Z" fill="${c}"/>`),
    corn: svg('0 0 24 34', '<path d="M12 2C18 2 19 10 18 18C17 26 15 30 12 30C9 30 7 26 6 18C5 10 6 2 12 2Z" fill="#ffd34d"/><path d="M9 7H15M8 12H16M8 17H16M9 22H15M12 3V29" stroke="#d99a12" stroke-width="1.4"/><path d="M4 14C5 24 8 31 12 33C16 31 19 24 20 14C22 24 19 33 12 33C5 33 2 24 4 14Z" fill="#5fa53a"/>'),
    sword: svg('0 0 20 80', '<path d="M10 0L14 9V56H6V9Z" fill="#e8eef5"/><path d="M10 0L14 9V56H10Z" fill="#b9c5d3"/><rect x="0" y="55" width="20" height="6" rx="3" fill="#ffd93b"/><rect x="7.5" y="60" width="5" height="14" rx="2" fill="#7a4a1d"/><circle cx="10" cy="76" r="4" fill="#ffd93b"/>'),
    petal: svg('0 0 20 24', '<path d="M10 1C18 8 19 17 10 23C1 17 2 8 10 1Z" fill="#c9b6f2"/><path d="M10 5V21" stroke="#9d86d8" stroke-width="1.2"/>'),
    bell: svg('0 0 24 26', '<path d="M12 2C6 2 5 8 5 12C5 16 3 17 2 20H22C21 17 19 16 19 12C19 8 18 2 12 2Z" fill="#ffcf4d"/><circle cx="12" cy="22" r="3" fill="#c98a12"/>'),
    triangle: svg('0 0 24 22', '<path d="M12 3L21 19H3Z" fill="none" stroke="#c1272d" stroke-width="3.4" stroke-linejoin="round"/>'),
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
  const OUT = 'cubic-bezier(.12, .75, .3, 1)';

  /** O que cada animação usa pra montar a cena. Toda distância é em tamanhos de logo: 1 = a largura dela. */
  function stage(img, theme) {
    const r = img.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'bz-fx';
    layer.setAttribute('aria-hidden', 'true');
    const host = img.closest('dialog') || document.body;
    host.append(layer);
    const z = layer.currentCSSZoom || 1;
    const u = r.width / z;
    const [cx, cy] = [(r.left + r.width / 2) / z, (r.top + r.height / 2) / z];
    const all = [];
    const go = (el, frames, dur, o = {}) => {
      // sem `easing`, a suavidade vai de quadro em quadro: assim cada `offset` cai no tempo certo
      const a = el.animate(o.easing ? frames : frames.map((f) => ({ easing: 'ease-in-out', ...f })), { duration: dur, fill: 'both', ...o });
      all.push(a.finished);
      return a;
    };
    const t = (x = 0, y = 0, rot = 0, s = 1) => `translate(${x * u}px, ${y * u}px) rotate(${rot}deg) scale(${s})`;
    /** Põe uma peça solta, com o centro em x, y contados do meio da logo. */
    const add = (inner, size, x = 0, y = 0, cls = '') => {
      const el = document.createElement('i');
      el.className = cls;
      el.innerHTML = inner;
      const w = size * u;
      el.style.cssText = `left:${cx + x * u - w / 2}px;top:${cy + y * u - w / 2}px;width:${w}px;height:${w}px;font-size:${w}px`;
      layer.append(el);
      return el;
    };
    const pic = (name) => {
      const el = new Image();
      el.src = '/images/' + name;
      return el;
    };
    const body = document.createElement('div');
    body.className = 'bz-fx-logo';
    body.style.cssText = `left:${cx - u / 2}px;top:${cy - u / 2}px;width:${u}px;height:${u}px`;
    body.style.filter = getComputedStyle(img).filter;
    const base = pic('logo.png');
    const at = AT[theme];
    if (at) Object.assign(base.style, { left: (at[0] / FRAME) * 100 + '%', top: (at[1] / FRAME) * 100 + '%', width: (at[2] / FRAME) * 100 + '%', height: (at[2] / FRAME) * 100 + '%' });
    body.append(base);
    const art = at ? pic(`arte-${theme}.png`) : null;
    if (art) body.append(art);
    layer.append(body);
    /** `n` peças saindo de x, y pra todo lado, caindo `fall` no fim. */
    const burst = (n, make, { x = 0, y = 0, size = 0.2, far = 1.4, fall = 0.8, dur = 1000, delay = 0, spin = 360, from = 0, to = 360 } = {}) => {
      for (let i = 0; i < n; i++) {
        const a = ((from + ((i + rnd(0.1, 0.9)) / n) * (to - from)) * Math.PI) / 180;
        const d = far * rnd(0.55, 1);
        const el = add(make(i), size * rnd(0.7, 1.25), x, y);
        const [dx, dy, s] = [Math.cos(a) * d, Math.sin(a) * d, rnd(-spin, spin)];
        go(el, [{ transform: t(0, 0, 0, 0.2), opacity: 0 }, { opacity: 1, offset: 0.08 }, { transform: t(dx, dy, s), opacity: 1, offset: 0.55, easing: 'ease-in' }, { transform: t(dx * 1.2, dy + fall, s * 1.6, 0.7), opacity: 0 }], dur * rnd(0.8, 1.2), { delay, easing: OUT });
      }
    };
    /** Um anel que cresce e some. */
    const ring = (color, { x = 0, y = 0, size = 1, to = 2.2, dur = 700, delay = 0 } = {}) => {
      const el = add('', size, x, y, 'fx-ring');
      el.style.color = color;
      go(el, [{ transform: 'scale(.4)', opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { transform: `scale(${to})`, opacity: 0 }], dur, { delay, easing: 'ease-out' });
    };
    const dot = (c) => `<b style="background:${c}"></b>`;
    const end = () => layer.remove();
    const ready = Promise.all([base, art].filter(Boolean).map((x) => x.decode()));
    return { layer, body, base, art, go, t, add, burst, ring, dot, all, end, ready };
  }

  const SHOW = {
    // sem data nenhuma: o cristal cresce e solta lascas
    normal({ base, go, burst, ring, dot }) {
      base.style.transformOrigin = '50% 90%';
      go(base, [{ transform: 'none' }, { transform: 'scale(1.1, .84)', offset: 0.18 }, { transform: 'scale(.94, 1.16) translateY(-6%)', offset: 0.42 }, { transform: 'scale(1.04, .95)', offset: 0.64 }, { transform: 'none', offset: 0.82 }, { transform: 'none' }], 1200);
      ring('#A9D943', { delay: 300 });
      const shard = (c) => svg('0 0 24 24', `<path d="M12 1L19 9L15 22L8 20L5 9Z" fill="${c}"/><path d="M12 1L11 11L15 22L19 9Z" fill="#fff" opacity=".28"/>`);
      burst(14, (i) => (i % 3 ? shard(['#A9D943', '#A1A60A', '#F0F2AC', '#1f7a43'][i % 4]) : dot('#F0F2AC')), { y: -0.2, size: 0.17, far: 1.25, fall: 0.5, delay: 300, dur: 950 });
    },
    // o gorro pula, dá uma cambalhota e cai de volta, levantando neve; dois sinos balançam
    natal({ base, art, go, t, add, burst }) {
      art.style.transformOrigin = '66% 26%';
      go(base, [{ transform: 'none' }, { transform: 'scale(1.12, .8)', offset: 0.12 }, { transform: 'scale(.95, 1.08)', offset: 0.24 }, { transform: 'none', offset: 0.68 }, { transform: 'scale(1.16, .78)', offset: 0.75 }, { transform: 'scale(.96, 1.06)', offset: 0.87 }, { transform: 'none' }], 1500);
      base.style.transformOrigin = '50% 100%';
      go(art, [{ transform: 'none' }, { transform: t(0, 0.12), offset: 0.12, easing: 'cubic-bezier(.2, .7, .4, 1)' }, { transform: t(0.5, -0.32, 200, 1.1), offset: 0.42, easing: 'cubic-bezier(.6, 0, .8, .4)' }, { transform: t(0, 0.1, 360), offset: 0.74 }, { transform: t(0, -0.04, 360), offset: 0.87 }, { transform: t(0, 0, 360) }], 1500);
      burst(18, () => DRAW.flake, { size: 0.24, far: 1.6, fall: 0.9, delay: 1090, dur: 1300, spin: 200 });
      for (const [x, d] of [[-0.6, 1], [0.58, -1]]) {
        const bell = add(DRAW.bell, 0.36, x, 0.42);
        bell.style.transformOrigin = '50% 0';
        go(bell, [{ transform: 'scale(0)' }, { transform: `rotate(${28 * d}deg)`, offset: 0.15 }, ...[-26, 24, -20, 16, -10].map((a, i) => ({ transform: `rotate(${a * d}deg)`, offset: 0.27 + i * 0.12 })), { transform: 'scale(0)' }], 1700);
      }
    },
    // contagem regressiva e queima de fogos
    anonovo({ base, art, go, t, add, burst, ring, dot }) {
      const D = 3200;
      go(art, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.3)', opacity: 0, offset: 0.06 }, { transform: 'scale(.3)', opacity: 0, offset: 0.82 }, { transform: 'scale(1.3) rotate(16deg)', opacity: 1, offset: 0.91 }, { transform: 'none', opacity: 1 }], D);
      // as mesmas funções em todos os quadros: se mudarem, o navegador mistura por matriz e a volta de 360 graus some
      const pose = (s, a, offset) => ({ transform: `scale(${s}) rotate(${a}deg)`, offset });
      go(base, [0, 0.19, 0.38].flatMap((o, i) => [pose(1 - i * 0.07, 0, o), pose(0.82 - i * 0.07, 0, o + 0.06)]).concat(pose(0.62, 0, 0.56), pose(1.25, 190, 0.71), pose(1.06, 360, 0.86), pose(1, 360, 1)), D);
      ['3', '2', '1'].forEach((n, i) => go(add(n, 0.8, 0, 0, 'fx-num'), [{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(.92)', opacity: 1, offset: 0.7 }, { transform: 'scale(.2)', opacity: 0 }], 600, { delay: i * 600 }));
      [[0, 0, '#ffd35c', 0], [1.7, 0.1, '#ff6f91', 260], [3.1, 0.9, '#6fc3ff', 480], [0.9, 1.9, '#7be0a0', 700], [2.5, 2.3, '#ffd35c', 900]].forEach(([x, y, c, d]) => {
        if (d) go(add(dot(c), 0.1, x, y + 1.3), [{ transform: 'none', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: t(0, -1.3), opacity: 0.4 }], 380, { delay: 1420 + d, easing: 'ease-out' });
        ring(c, { x, y, size: 0.6, delay: 1800 + d });
        burst(16, (i) => (i % 3 ? dot(c) : DRAW.star('#fff3c4')), { x, y, size: 0.13, far: 1.05, fall: 0.5, delay: 1800 + d, dur: 1100 });
      });
    },
    // a máscara samba junto com a logo, com confete e serpentina
    carnaval({ body, base, art, go, t, add, burst, dot }) {
      const C = ['#17c3a2', '#ffcf33', '#3ba4ff', '#ff5fb0', '#7b2fe0'];
      const beat = (f) => Array.from({ length: 9 }, (_, i) => ({ transform: i === 0 || i === 8 ? 'none' : f(i % 2 ? 1 : -1, i) }));
      body.style.transformOrigin = '50% 90%';
      go(body, beat((d) => `translateX(${d * 14}%) rotate(${d * 13}deg)`), 2000);
      go(base, beat((d) => `scale(${1 + d * 0.06}, ${1 - d * 0.08})`), 2000);
      go(art, beat((d, i) => t(d * -0.07, i === 4 ? -0.3 : -0.08, d * -12, i === 4 ? 1.2 : 1)), 2000);
      burst(26, (i) => `<b class="fx-paper" style="background:${C[i % 5]}"></b>`, { size: 0.15, far: 1.9, fall: 1.5, dur: 1700, delay: 150, spin: 700 });
      for (let i = 0; i < 5; i++) {
        const s = add(svg('0 0 60 20', `<path pathLength="1" d="M2 10Q8 -4 14 10T26 10T38 10T50 10T58 8" fill="none" stroke="${C[i]}" stroke-width="4" stroke-linecap="round"/>`), 1.5, 0.85 * Math.cos(i * 0.75 - 0.6), 0.85 * Math.sin(i * 0.75 - 0.6));
        s.style.rotate = i * 43 - 34 + 'deg';
        go(s.querySelector('path'), [{ strokeDasharray: '0 1', opacity: 1 }, { strokeDasharray: '1 0', opacity: 1, offset: 0.5 }, { strokeDasharray: '1 0', opacity: 0 }], 1300, { delay: 200 + i * 130, easing: 'ease-out' });
      }
      burst(8, (i) => dot(C[i % 5]), { size: 0.12, far: 1.2, delay: 1000, dur: 900 });
    },
    // a logo badala como sino de Minas, e o triângulo da bandeira se espalha a cada batida
    tiradentes({ base, art, go, add, ring, t }) {
      base.style.transformOrigin = '50% 0';
      go(base, [0, 24, -22, 18, -14, 9, -5, 0].map((a) => ({ transform: `rotate(${a}deg)` })), 2300);
      art.style.transformOrigin = '43% 95%';
      go(art, [{ transform: 'none' }, { transform: 'scale(1, 0)', offset: 0.1 }, { transform: 'scale(1, 0)', offset: 0.3 }, { transform: 'scale(1.12) skewY(-7deg)', offset: 0.48 }, { transform: 'scale(1.12) skewY(7deg)', offset: 0.62 }, { transform: 'scale(1.06) skewY(-4deg)', offset: 0.78 }, { transform: 'none' }], 2300);
      [330, 660, 990].forEach((delay, i) => {
        ring('#c1272d', { delay, to: 2.6, dur: 1000 });
        const tri = add(DRAW.triangle, 0.9, 0, -0.04);
        go(tri, [{ transform: 'scale(.5)', opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { transform: t(0, 0, 0, 2.6 + i * 0.4), opacity: 0 }], 1200, { delay: delay + 120, easing: 'ease-out' });
      });
    },
    // o chapéu pula, a logo dança quadrilha e sobem bandeirinhas
    junina({ body, base, art, go, t, add, burst }) {
      const C = ['#e8452c', '#ffd34d', '#2f7de1', '#5fa53a', '#f28c28'];
      const beat = (f, n = 8) => Array.from({ length: n + 1 }, (_, i) => ({ transform: i === 0 || i === n ? 'none' : f(i % 2 ? 1 : -1, i) }));
      body.style.transformOrigin = '50% 92%';
      go(body, beat((d) => `translate(${d * 12}%, ${d > 0 ? -5 : 0}%) rotate(${d * 9}deg)`), 2200);
      go(base, beat((d) => `scale(${1 + d * 0.05}, ${1 - d * 0.06})`), 2200);
      go(art, [{ transform: 'none' }, { transform: t(0, 0.05), offset: 0.1 }, { transform: t(0.05, -0.55, 25), offset: 0.32 }, { transform: t(0, 0.03, 0), offset: 0.52 }, { transform: t(0, -0.12, -12), offset: 0.7 }, { transform: 'none' }], 2200);
      for (let i = 0; i < 9; i++) {
        const f = add(DRAW.flag(C[i % 5]), 0.26, -1 + i * 0.32, -0.95 + Math.sin((i / 8) * Math.PI) * 0.26);
        f.style.transformOrigin = '50% 0';
        go(f, [{ transform: 'translateY(-40%) scale(0)', opacity: 0 }, { transform: 'rotate(10deg)', opacity: 1, offset: 0.2 }, { transform: 'rotate(-10deg)', offset: 0.4 }, { transform: 'rotate(9deg)', offset: 0.6 }, { transform: 'rotate(-6deg)', opacity: 1, offset: 0.82 }, { transform: 'scale(0)', opacity: 0 }], 2200, { delay: i * 40 });
      }
      burst(10, (i) => (i % 2 ? DRAW.corn : DRAW.flag(C[i % 5])), { size: 0.24, far: 1.6, fall: 1.2, delay: 1000, dur: 1300 });
    },
    // a espada sobe, corta o ar, e a bandeira tremula com fitas verdes e amarelas
    independencia({ base, art, go, t, add, burst, ring }) {
      const D = 2300;
      const sword = add(DRAW.sword, 1.5, 0, -0.1);
      sword.style.transformOrigin = '50% 90%';
      go(sword, [{ transform: t(0, 0.9, 0, 0.6), opacity: 0 }, { transform: t(0, 0.1), opacity: 1, offset: 0.2 }, { transform: t(0, 0, -25), opacity: 1, offset: 0.34, easing: 'cubic-bezier(.7, 0, .3, 1)' }, { transform: t(0.15, 0.1, 100), opacity: 1, offset: 0.48 }, { transform: t(0.15, 0.1, 112), opacity: 1, offset: 0.6 }, { transform: t(0.7, 0.1, 115), opacity: 0, offset: 0.75 }, { transform: t(0.7, 0.1, 115), opacity: 0 }], D);
      ring('#ffd93b', { delay: D * 0.42 });
      burst(20, (i) => `<b class="fx-ribbon" style="background:${i % 2 ? '#12a552' : '#ffd93b'}"></b>`, { size: 0.24, far: 1.9, fall: 0.9, delay: D * 0.42, dur: 1300, spin: 500 });
      go(base, [{ transform: 'none' }, { transform: 'scale(.9)', offset: 0.34 }, { transform: 'scale(1.12) rotate(12deg)', offset: 0.48 }, { transform: 'none', offset: 0.65 }, { transform: 'none' }], D);
      art.style.transformOrigin = '43% 95%';
      go(art, [{ transform: 'none' }, { transform: 'none', offset: 0.4 }, { transform: 'scale(1.3) rotate(-14deg) skewY(8deg)', offset: 0.52 }, { transform: 'scale(1.3) rotate(8deg) skewY(-8deg)', offset: 0.65 }, { transform: 'scale(1.2) rotate(-7deg) skewY(5deg)', offset: 0.78 }, { transform: 'scale(1.08) rotate(3deg)', offset: 0.9 }, { transform: 'none' }], D);
    },
    // as estrelas saem da bandeira, dão uma volta na logo e voltam
    republica({ base, art, go, add, ring }) {
      const D = 2600;
      const N = 14;
      for (let i = 0; i < N; i++) {
        const el = add(DRAW.star(i % 4 ? '#ffffff' : '#ffd93b'), i % 4 ? 0.17 : 0.25);
        const w = parseFloat(el.style.width);
        const turn = (a, r, s) => `rotate(${a}deg) translateY(${(-r * w) / (i % 4 ? 0.17 : 0.25)}px) rotate(${-a}deg) scale(${s})`;
        const a = (i * 360) / N;
        go(el, [{ transform: turn(a - 80, 0, 0), opacity: 0 }, { transform: turn(a, 0.82, 1), opacity: 1, offset: 0.25, easing: 'linear' }, { transform: turn(a + 250, 0.82, 1), opacity: 1, offset: 0.78, easing: 'ease-in' }, { transform: turn(a + 330, 0, 0), opacity: 0 }], D, { delay: i * 22 });
      }
      ring('#3b62c8', { delay: D * 0.85, to: 1.9 });
      go(base, [[1, 0, 0], [0.84, 0, 0.2], [0.84, 360, 0.8], [1.1, 360, 0.9], [1, 360, 1]].map(([s, a, offset]) => ({ transform: `scale(${s}) rotate(${a}deg)`, offset })), D);
      art.style.transformOrigin = '69% 75%';
      go(art, [{ transform: 'none' }, { transform: 'rotateY(90deg)', offset: 0.12 }, { transform: 'rotateY(90deg)', offset: 0.76 }, { transform: 'rotateY(0) scale(1.15)', offset: 0.9 }, { transform: 'none' }], D);
    },
    // a logo vira fantasma, o chapéu rodopia e os morcegos fogem
    halloween({ base, art, go, t, add, burst, dot }) {
      const D = 2400;
      go(base, [{ transform: 'none', opacity: 1, filter: 'none' }, { transform: t(0, -0.08, -6, 1.05), opacity: 0.25, filter: 'hue-rotate(250deg) blur(1px)', offset: 0.25 }, { transform: t(0.08, 0.04, 6, 1.1), opacity: 0.5, filter: 'hue-rotate(250deg)', offset: 0.5 }, { transform: t(-0.06, -0.05, -5, 1.05), opacity: 0.25, filter: 'hue-rotate(250deg) blur(1px)', offset: 0.75 }, { transform: 'none', opacity: 1, filter: 'none' }], D);
      art.style.transformOrigin = '52% 34%';
      go(art, [{ transform: 'none' }, { transform: t(0, -0.1, -20), offset: 0.12 }, { transform: 'translateY(-14%) rotateY(720deg) rotate(8deg)', offset: 0.7 }, { transform: 'translateY(8%) rotateY(720deg)', offset: 0.84 }, { transform: 'rotateY(720deg)' }], D);
      for (let i = 0; i < 7; i++) {
        const bat = add(DRAW.bat, rnd(0.4, 0.62), 0, 0.05);
        const [x, y] = [rnd(1.2, 4), rnd(-0.6, 2.6)];
        go(bat, [{ transform: t(0, 0, 0, 0), opacity: 0 }, { transform: t(x * 0.3, y * 0.2 - 0.3, -14, 0.8), opacity: 1, offset: 0.3 }, { transform: t(x * 0.65, y * 0.8, 12), opacity: 1, offset: 0.65 }, { transform: t(x, y - 0.5, -10, 1.1), opacity: 0 }], rnd(1500, 2000), { delay: 300 + i * 80 });
        go(bat.firstChild, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.4)' }], 110, { iterations: 20, direction: 'alternate' });
      }
      burst(12, (i) => dot(i % 2 ? '#6b3fa8' : '#3a1f5c'), { size: 0.3, far: 0.8, fall: -0.5, delay: 150, dur: 1100 });
    },
    // calmo: a vela acende uma luz, e pétalas sobem devagar
    finados({ base, art, go, t, add }) {
      const D = 3400;
      go(base, [{ opacity: 1, transform: 'none' }, { opacity: 0.4, transform: 'scale(.96)', offset: 0.3 }, { opacity: 0.4, transform: 'scale(.96)', offset: 0.65 }, { opacity: 1, transform: 'none' }], D);
      const light = add('', 2.6, 0.24, 0.08, 'fx-light');
      go(light, [0, 0.8, 0.6, 0.95, 0.65, 0.9, 0].map((o, i) => ({ opacity: o, transform: `scale(${i % 2 ? 1 : 0.88})` })), D);
      art.style.transformOrigin = '74% 95%';
      go(art, [{ transform: 'none' }, { transform: 'scale(1.12)', offset: 0.35 }, { transform: 'scale(1.12)', offset: 0.65 }, { transform: 'none' }], D);
      for (let i = 0; i < 9; i++) {
        const [x, side] = [rnd(-0.4, 1.1), i % 2 ? 1 : -1];
        go(add(DRAW.petal, rnd(0.15, 0.24), x, rnd(0.5, 0.9)), [{ transform: t(0, 0, 0, 0.6), opacity: 0 }, { transform: t(0.14 * side, -0.4, 50 * side), opacity: 0.9, offset: 0.35 }, { transform: t(-0.1 * side, -0.9, -20 * side), opacity: 0.8, offset: 0.7 }, { transform: t(0.12 * side, -1.4, 60 * side), opacity: 0 }], rnd(2100, 2800), { delay: rnd(0, 600) });
      }
    },
  };

  let turn = 0;
  /** Qual animação vale. Independência e República têm o mesmo tema: fora da época (experimentando), uma de cada vez. */
  function which(theme, date = new Date()) {
    if (theme === 'patria') {
      const now = BzThemes.season(date);
      return now && now.art === theme ? now.id : ['independencia', 'republica'][turn++ % 2];
    }
    return Object.hasOwn(SHOW, theme) && AT[theme] ? theme : 'normal';
  }
  const busy = new WeakSet();
  async function play(img, id, theme) {
    if (busy.has(img) || !BzMotion.on() || !img.offsetWidth) return false;
    busy.add(img);
    const s = stage(img, theme);
    s.layer.dataset.fx = id;
    s.body.style.visibility = 'hidden';
    try {
      await s.ready;
      s.body.style.visibility = '';
      img.style.visibility = 'hidden';
      SHOW[id](s);
      await Promise.allSettled(s.all);
    } catch { /* sem a imagem (servidor fora): a logo fica parada */ } finally {
      s.end();
      img.style.visibility = '';
      busy.delete(img);
    }
    return true;
  }
  /** Liga o clique nas logos que combinam com `sel`. `date` diz que dia é hoje. */
  function bind(sel, date = () => new Date()) {
    document.addEventListener('click', (e) => {
      const img = e.target.closest?.(sel);
      const theme = document.documentElement.dataset.season || '';
      if (img && !busy.has(img)) play(img, which(theme, date()), theme);
    });
  }
  return { AT, FRAME, SHOW, which, play, bind };
});
