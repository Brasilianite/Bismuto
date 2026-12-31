/*
 * Aparência: os temas, cada um com o nome de uma pedra ou de uma liga (as cores ficam em css/base.css), e as datas comemorativas,
 * que vestem a logo, trocam os toques e dão um detalhe de cor. A logo de cada data é images/logo-<data>.png, feita por
 * tools/make-season-logos.js.
 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.BzThemes = make();
})(typeof self !== 'undefined' ? self : this, () => {
  // cur: as duas pontas do degradê do mouse, com cores do próprio tema em css/base.css.
  const LIST = [
    { id: 'claro', name: 'Brasilianita', kind: 'Pedra', bg: '#f8f7f1', cur: ['#A9D943', '#A1A60A'], light: true },
    { id: 'bismuto', name: 'Bismuto', kind: 'Metal', bg: '#151925', cur: ['#F99BD1', '#36BABA'] },
    { id: 'escuro', name: 'Jade', kind: 'Pedra', bg: '#18221c', cur: ['#C1E76E', '#1F7A43'] },
    { id: 'quartzo', name: 'Quartzo rosa', kind: 'Pedra', bg: '#fef3f5', cur: ['#FC9EB4', '#C06C80'], light: true },
    { id: 'agua', name: 'Água-marinha', kind: 'Pedra', bg: '#eef9fb', cur: ['#65D8E4', '#2DA0AC'], light: true },
    { id: 'opala', name: 'Opala', kind: 'Pedra', bg: '#f7f5fe', cur: ['#C8AEF8', '#0D6B6F'], light: true },
    { id: 'latao', name: 'Latão', kind: 'Liga', bg: '#fbf6eb', cur: ['#E8BF42', '#AE8A0E'], light: true },
    { id: 'aco', name: 'Aço', kind: 'Liga', bg: '#f3f7fb', cur: ['#9EBFDC', '#6C8AA4'], light: true },
    { id: 'obsidiana', name: 'Obsidiana', kind: 'Pedra', bg: '#101012', cur: ['#D2D3DC', '#62636A'] },
    { id: 'ametista', name: 'Ametista', kind: 'Pedra', bg: '#22192d', cur: ['#D3A2FD', '#784B9B'] },
    { id: 'safira', name: 'Safira', kind: 'Pedra', bg: '#131e32', cur: ['#7DBDFE', '#2666A2'] },
    { id: 'rubi', name: 'Rubi', kind: 'Pedra', bg: '#2c1719', cur: ['#FA8B95', '#9F3E4B'] },
    { id: 'bronze', name: 'Bronze', kind: 'Liga', bg: '#271b13', cur: ['#ECA667', '#905100'] },
  ];
  // de e até: [mês, dia], os dois contam. O carnaval muda todo ano: sai da Páscoa. `art` é a roupa da logo.
  const SEASONS = [
    { id: 'natal', art: 'natal', name: 'Natal', hi: 'Feliz Natal!', text: 'A neve se junta no fundo da tela. Toque nela pra tirar com a pá.', from: [12, 18], to: [12, 25] },
    { id: 'anonovo', art: 'anonovo', name: 'Ano Novo', hi: 'Feliz Ano Novo!', text: 'Toque na logo pra soltar os fogos.', from: [12, 26], to: [1, 1] },
    { id: 'carnaval', art: 'carnaval', name: 'Carnaval', hi: 'É Carnaval!', text: 'Toque na logo e veja se ela samba.' },
    { id: 'tiradentes', art: 'tiradentes', name: 'Tiradentes', hi: 'Dia de Tiradentes', text: 'A brasilianita nasceu em Minas, e a logo saiu com a bandeira de casa.', from: [4, 21], to: [4, 21] },
    { id: 'junina', art: 'junina', name: 'Festa Junina', hi: 'Olha a quadrilha!', text: 'Toque na logo pra puxar a dança.', from: [6, 12], to: [6, 30] },
    { id: 'independencia', art: 'patria', name: 'Independência', hi: 'Independência do Brasil', text: 'Toque na logo pra ver a bandeira tremular.', from: [9, 1], to: [9, 7] },
    { id: 'halloween', art: 'halloween', name: 'Halloween', hi: 'Doces ou travessuras?', text: 'Toque na logo, se tiver coragem.', from: [10, 23], to: [10, 31] },
    { id: 'finados', art: 'finados', name: 'Finados', hi: 'Dia de Finados', text: 'Um momento pra lembrar de quem faz falta.', from: [11, 1], to: [11, 2] },
    { id: 'republica', art: 'patria', name: 'Proclamação da República', hi: 'Proclamação da República', text: 'Toque na logo pra ver as estrelas da bandeira.', from: [11, 15], to: [11, 15] },
  ];
  /** Domingo de Páscoa (algoritmo de Meeus). */
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  }
  /** Primeiro e último dia ([mês, dia]) no ano. Carnaval: do sábado até a sexta, com a terça no meio. */
  function range(s, year) {
    if (s.from) return [s.from, s.to];
    const e = easter(year);
    return [-50, -44].map((n) => new Date(e.getFullYear(), e.getMonth(), e.getDate() + n)).map((d) => [d.getMonth() + 1, d.getDate()]);
  }
  /** A data de agora, ou null. `force`: uma escolhida nos ajustes de desenvolvedor. */
  function season(date = new Date(), force = api.force) {
    if (force) return SEASONS.find((s) => s.id === force) || null;
    const now = (date.getMonth() + 1) * 100 + date.getDate();
    return SEASONS.find((s) => {
      const [from, to] = range(s, date.getFullYear()).map(([m, d]) => m * 100 + d);
      return from <= to ? now >= from && now <= to : now >= from || now <= to; // o Ano Novo vira o ano
    }) || null;
  }
  const dayText = ([m, d]) => `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  function rangeText(s, date = new Date()) {
    const [a, b] = range(s, date.getFullYear()).map(dayText);
    return a === b ? a : `${a} a ${b}`;
  }
  const get = (id) => LIST.find((t) => t.id === id) || LIST.find((t) => t.id === 'bismuto');
  const logo = (art) => (art ? `logo-${art}.png` : 'logo.png');

  // Mouse da marca: contorno escuro por fora e claro por dentro, pra aparecer em qualquer fundo.
  const layers = (shape, [top, low], extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" stroke-linejoin="round" stroke-linecap="round"><defs><linearGradient id="g" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient></defs><g fill="#26352B" stroke="#26352B" stroke-width="4.6" opacity=".7">${shape}</g><g fill="#F8F7F1" stroke="#F8F7F1" stroke-width="2.6">${shape}</g><g fill="url(#g)">${shape}</g>${extra}</svg>`;
  const ARROW = '<path d="M5 4V23.5L10.4 18.7L14 26.6L17.8 24.9L14.3 17.2L21.4 16.6Z"/>';
  const HAND = '<path d="M10 5.2a2.3 2.3 0 0 1 4.6 0V12.4a2.1 2.1 0 0 1 4 .5a2.1 2.1 0 0 1 3.9 1a2 2 0 0 1 3.5 1.4V20.5C26 25.5 23 28.5 18.500 28.500H16.500C13.500 28.500 11.800 27.200 10.300 25L5.700 18.300A2.200 2.200 0 0 1 9.200 15.700L10 16.700Z"/>';
  const BEAM = '<path d="M11 5.5H14.6L16 6.900L17.400 5.500H21V8.100H17.300V23.900H21V26.500H17.400L16 25.100L14.600 26.500H11V23.900H14.700V8.100H11Z"/>';
  const cursor = (svg, x, y, or) => `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${or}`;
  const BRAND = get('bismuto').cur; // sem tema ainda; igual aos desenhos de desktop/tela
  /** As duas pontas do degradê de uma cor: um pouco mais clara em cima, mais escura embaixo. */
  const mix = (hex, to, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
  const shades = (hex) => (/^#[0-9a-f]{6}$/i.test(hex || '') ? [mix(hex, 255, 0.14), mix(hex, 0, 0.2)] : null);
  const draw = (c) => ({ arrow: cursor(layers(ARROW, c), 4, 3, 'default'), hand: cursor(layers(HAND, c, '<path d="M14.600 13V17.500M18.600 14V17.500M22.500 15.200V18" stroke="#26352B" stroke-width="1.100" opacity=".6"/>'), 12, 3, 'pointer'), text: cursor(layers(BEAM, c), 16, 16, 'text') });
  const cursors = draw(BRAND);
  let mine = { key: BRAND.join(' '), set: cursors };
  /** A cor escolhida pela pessoa ou, sem ela, a do tema. */
  function mouse(el, theme) {
    const pair = shades(api.mouseColor) || theme.cur;
    const key = pair.join(' ');
    if (mine.key !== key) mine = { key, set: draw(pair) };
    const cursors = mine.set;
    if (api.mouse) el.dataset.cur = key; else delete el.dataset.cur; // o app pinta a faixa dele igual
    const set = { '--cur-arrow': api.mouse && cursors.arrow, '--cur-hand': api.mouse && cursors.hand, '--cur-text': api.mouse && cursors.text };
    for (const [k, v] of Object.entries(set)) if (v) el.style.setProperty(k, v); else el.style.removeProperty(k);
  }
  /** `el` é o <html> da página: a chamada pode estar em outra janela. */
  function apply(look, art = '', el = document.documentElement) {
    const t = get(look);
    el.dataset.theme = t.id;
    el.dataset.season = art;
    el.toggleAttribute('data-light', !!t.light);
    el.toggleAttribute('data-dark', !t.light);
    mouse(el, t);
    for (const x of el.querySelectorAll('[data-logo]')) {
      const url = '/images/' + logo(art);
      if (x.getAttribute('src') !== url) x.setAttribute('src', url);
    }
    const bar = el.querySelector('meta[name=theme-color]');
    if (bar) bar.content = t.bg;
  }
  const api = { mouse: true, mouseColor: '', force: '', cursors, LIST, SEASONS, season, rangeText, get, logo, apply }; // mouse: false volta pro do sistema
  return api;
});
