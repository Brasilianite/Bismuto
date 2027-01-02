/* O que todas as telas usam: ajustes do aparelho, avisos rápidos, perguntas, menus, datas, ícones e envio de foto e vídeo. */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, or = null) { try { const v = localStorage.getItem('bz.' + k); return v === null ? or : JSON.parse(v); } catch { return or; } },
  set(k, v) { try { if (v === null || v === undefined) localStorage.removeItem('bz.' + k); else localStorage.setItem('bz.' + k, JSON.stringify(v)); } catch { /* navegador sem espaço ou em modo privado */ } },
};

// ---------- ajustes deste aparelho ----------
const DEFAULTS = { look: { theme: 'bismuto', v: 2, seasons: true, snow: true, mouse: true, mouseColor: '' }, dev: { on: false, season: '' }, notify: true, sounds: {}, call: {}, chat: { links: true, enterSends: true, animations: true, bubble: '' }, feed: { tab: 'foryou', autoplay: true }, react: { auto: true, posts: null, chats: null } };
const mix = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(a[k] || {}), ...v } : v; return out; };
/** O padrão antigo era "igual ao aparelho" e ficava gravado sem ninguém escolher: passa uma vez pro Bismuto. */
function savedConfig() {
  const c = store.get('cfg', {}) || {};
  if (c.look && !c.look.v && c.look.theme === 'auto') c.look.theme = DEFAULTS.look.theme;
  return mix(DEFAULTS, c);
}
let S = { me: null, cfg: savedConfig(), look: 'bismuto', season: '' };
let currentTab = '';
/** A pessoa quer aviso disto (`posts`, `social`, `chats` ou `calls`), vindo de `p`? */
const wants = (what, p) => { const v = S.me?.prefs?.[what] || 'all'; return v === 'all' || (v === 'follow' && !!p?.following); };

// ---------- ícones ----------
const svg = (d, box = '0 0 24 24') => `<svg viewBox="${box}" aria-hidden="true">${d}</svg>`;
const I = {
  home: svg('<path d="M4 11l8-7 8 7v8a1.500 1.500 0 0 1-1.500 1.500h-4V14h-5v6.500h-4A1.500 1.500 0 0 1 4 19z"/>'),
  search: svg('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L20.500 20.500"/>'),
  bell: svg('<path d="M6 9a6 6 0 1 1 12 0c0 6 2.500 8 2.500 8h-17S6 15 6 9"/><path d="M10 20.500h4"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-8 8H4l1.800-3.200A8 8 0 1 1 21 12z"/>'),
  save: svg('<path d="M6 4h12v16.500l-6-4.500-6 4.500z"/>'),
  saved: svg('<path d="M6 4h12v16.500l-6-4.500-6 4.500z" fill="currentColor"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4.500 21a7.500 7.500 0 0 1 15 0"/>'),
  people: svg('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500a6.500 6.500 0 0 1 3.500 5.500"/>'),
  gear: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>'),
  shield: svg('<path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  dots: svg('<circle cx="5" cy="12" r="1.300" fill="currentColor"/><circle cx="12" cy="12" r="1.300" fill="currentColor"/><circle cx="19" cy="12" r="1.300" fill="currentColor"/>'),
  repost: svg('<path d="M4 10V8.500A2.500 2.500 0 0 1 6.500 6H18M15 3l3 3-3 3M20 14v1.500a2.500 2.500 0 0 1-2.500 2.500H6M9 21l-3-3 3-3"/>'),
  quote: svg('<path d="M4 5h16v11H11l-4.500 4V16H4z"/><path d="M8.500 9h7M8.500 12h4.500"/>'),
  send: svg('<path d="M4 12l16-8-6 16-3-6z"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2.500"/><path d="M5 15V6.500A2.500 2.500 0 0 1 7.500 4H15"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
  flag: svg('<path d="M6 21V4M6 5c4-2.500 7 2.500 12 0v9c-5 2.500-8-2.500-12 0"/>'),
  ban: svg('<circle cx="12" cy="12" r="9"/><path d="M5.700 5.700l12.600 12.600"/>'),
  photo: svg('<rect x="3" y="5" width="18" height="14.500" rx="3"/><circle cx="8.500" cy="10" r="1.700"/><path d="M4 17.500l5-4.500 3.500 3 3.500-3.500 4.500 4"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>'),
  gif: svg('<rect x="2.500" y="5" width="19" height="14" rx="3.500"/><path d="M10 10.200a2.300 2.300 0 1 0 .2 3.400V12H8.600M13 9.600v4.800M16 14.400V9.600h2.600M16 12h2.200" stroke-width="1.600"/>'),
  poll: svg('<path d="M5 20v-7M12 20V4M19 20v-11" stroke-width="3.200"/>'),
  smile: svg('<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500a4.500 4.500 0 0 0 7 0M9 9.500h.01M15 9.500h.01"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  friends: svg('<circle cx="8.500" cy="9" r="3"/><circle cx="16" cy="10" r="2.500"/><path d="M3 19a5.500 5.500 0 0 1 11 0M15.500 15a4.500 4.500 0 0 1 5.500 4"/>'),
  invite: svg('<circle cx="9.500" cy="8" r="3.500"/><path d="M3 20a6.500 6.500 0 0 1 13 0M19 7v6M16 10h6"/>'),
  play: svg('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'),
  sound: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>'),
  phone: svg('<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
  look: svg('<path d="M12 3a9 9 0 1 0 0 18c1.700 0 2-1.200 1.400-2.200-.8-1.400 0-2.800 1.600-2.800H17a4 4 0 0 0 4-4c0-5-4-9-9-9z"/><path d="M7.500 12h.01M9.500 8h.01M14.500 8h.01"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9.500" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  eye: svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M4 9.500c2 2.500 4.700 4 8 4s6-1.500 8-4M12 13.500V17M6.800 12.300L5 15.500M17.200 12.300L19 15.500"/>'),
  check: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  warn: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
  ask: svg('<path d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1-1.500 2.300M12 18h.01"/>'),
  cake: svg('<path d="M4 20h16M5 20v-8h14v8M5 15c2.300 2 4.700-1 7 .5s4.700 1.500 7-.5M12 12V8M12 5.500c1-1 .8-1.800 0-3-.8 1.200-1 2 0 3z"/>'),
  medal: svg('<circle cx="12" cy="15" r="5.500"/><path d="M8.500 10.500L5 3h5l2 4 2-4h5l-3.500 7.500"/>'),
  out: svg('<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>'),
  mobile: svg('<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>'),
  device: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  down: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  update: svg('<path d="M20 12a8 8 0 1 1-2.400-5.700M20 4v4.500h-4.500"/>'),
  comment: svg('<path d="M4 5h16v11.500h-8L7 20.500v-4H4z"/>'),
  grip: svg('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>'),
  crystal: svg('<path d="M12 2.500l5.500 5.500-1.500 9-4 4.500L8 17 6.500 8z"/><path d="M6.500 8l5 2.500 6-2.500M11.500 10.500L12 21.500"/>'),
  insta: svg('<rect x="4" y="4" width="16" height="16" rx="4.500"/><circle cx="12" cy="12" r="3.600"/><path d="M16.500 7.500h.01" stroke-width="2.600"/>'),
  github: svg('<path d="M9 19.500c-4 1.200-4-2-5.500-2.500M15 21.500v-3.400a3 3 0 0 0-.8-2.300c2.800-.3 5.800-1.400 5.800-6.200a4.800 4.800 0 0 0-1.300-3.300 4.500 4.500 0 0 0-.1-3.300s-1.100-.3-3.500 1.300a12 12 0 0 0-6.200 0C6.500 2.700 5.400 3 5.400 3a4.500 4.500 0 0 0-.1 3.300A4.800 4.800 0 0 0 4 9.600c0 4.800 3 5.900 5.800 6.200a3 3 0 0 0-.8 2.300v3.400"/>'),
  google: '<svg viewBox="0 0 24 24" stroke="none" aria-hidden="true"><path fill="#4285F4" d="M21.600 12.200c0-.7-.1-1.300-.2-1.900H12v3.700h5.400a4.600 4.600 0 0 1-2 3v2.500h3.200c1.900-1.700 3-4.300 3-7.300z"/><path fill="#34A853" d="M12 22c2.700 0 5-.9 6.600-2.500l-3.200-2.500c-.9.600-2 1-3.400 1a5.900 5.900 0 0 1-5.500-4.100H3.200v2.600A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.500 13.900a6 6 0 0 1 0-3.800V7.500H3.200a10 10 0 0 0 0 9z"/><path fill="#EA4335" d="M12 6a5.400 5.400 0 0 1 3.800 1.500l2.900-2.900A10 10 0 0 0 3.200 7.500l3.300 2.600A5.900 5.900 0 0 1 12 6z"/></svg>',
};

// ---------- reações ----------
const mug = (body, fill = '#F2D04B') => `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="#26352B" stroke-width="1.700"><circle cx="12" cy="12" r="10" fill="${fill}" stroke="none"/>${body}</svg>`;
const REACT = {
  // a pedra do Brilho usa as cores do tema, então muda junto com ele
  brilho: { name: 'Brilho', done: 'deu um brilho', icon: '<svg viewBox="0 0 24 24" stroke="none" aria-hidden="true"><path d="M12 1.500l6.500 6-1.800 10L12 22.500l-4.700-5L5.500 7.500z" style="fill: var(--lima)"/><path d="M12 1.500l-1.200 7.700L5.500 7.500z" style="fill: color-mix(in srgb, var(--lima) 55%, var(--luz))"/><path d="M12 1.500l6.500 6-7.700 1.700z" style="fill: var(--luz)"/><path d="M10.800 9.200L12 22.500l-4.700-5L5.500 7.500z" style="fill: color-mix(in srgb, var(--lima) 82%, #000)"/><path d="M10.800 9.200l7.700-1.700-1.800 10z" style="fill: var(--lima)"/><path d="M10.800 9.200l5.900 8.300L12 22.500z" style="fill: color-mix(in srgb, var(--lima) 58%, #000)"/></svg>' },
  amei: { name: 'Amei', done: 'amou', icon: '<svg viewBox="0 0 24 24" stroke="none" aria-hidden="true"><path d="M12 21C5 16 2 12.500 2 8.500A5.300 5.300 0 0 1 12 6a5.300 5.300 0 0 1 10 2.500C22 12.500 19 16 12 21z" fill="#E0524F"/><path d="M6.500 6.500C5 7 4.500 8.300 4.600 9.800" stroke="#fff" stroke-width="1.600" fill="none" stroke-linecap="round" opacity=".7"/></svg>' },
  haha: { name: 'Haha', done: 'riu', icon: mug('<path d="M6.200 9.400C6.700 7 9.300 7 9.800 9.400M14.200 9.400c.5-2.400 3.100-2.400 3.600 0" fill="none" stroke-linecap="round"/><path d="M6.300 11.800h11.400c.3 4.300-2.300 7.200-5.700 7.200s-6-2.900-5.700-7.200z" fill="#26352B" stroke="none"/><path d="M7.100 11.800h9.800c0 1.300-.5 2.100-1.500 2.100H8.600c-1 0-1.500-.8-1.500-2.100z" fill="#fff" stroke="none"/><path d="M8.600 17.300c1.700-1.900 5.100-1.900 6.800 0A5.300 5.300 0 0 1 12 19a5.300 5.300 0 0 1-3.400-1.700z" fill="#E0524F" stroke="none"/><path d="M5.700 10.300c.6 2.300-.5 4.900-2.700 4.900-1.900 0-2.500-2-1.300-3.200.9-.9 2.600-.8 4-1.700zM18.300 10.300c-.6 2.300.5 4.900 2.700 4.900 1.900 0 2.500-2 1.300-3.200-.9-.9-2.600-.8-4-1.700z" fill="#5DB5F0" stroke="none"/>') },
  uau: { name: 'Uau', done: 'ficou de boca aberta', icon: mug('<path d="M8.500 9v.01M15.500 9v.01" stroke-width="3"/><ellipse cx="12" cy="15.500" rx="2.600" ry="3.300" fill="#26352B" stroke="none"/><path d="M6.500 5.700l2.500-.9M17.500 5.700L15 4.800"/>') },
  triste: { name: 'Triste', done: 'ficou triste', icon: mug('<path d="M8.500 10v.01M15.500 10v.01" stroke-width="3"/><path d="M8.500 17a4.300 4.300 0 0 1 7 0"/><path d="M17 12.500c1.500 2 1.700 3.600 0 3.800-1.700-.2-1.500-1.800 0-3.800z" fill="#7cc4ea" stroke="none"/>') },
  bravo: { name: 'Bravo', done: 'ficou bravo', icon: mug('<path d="M6.500 8l3.500 2M17.500 8L14 10"/><path d="M9 11.500v.01M15 11.500v.01" stroke-width="2.800"/><path d="M8.500 17a4.300 4.300 0 0 1 7 0"/>', '#EE8A4B') },
};

/** As reações à mão de cada pessoa: as prontas, as que ela escolheu nos Ajustes e, se ela deixar, as que mais usa. */
const BzReact = (() => {
  const BASE = { posts: Object.keys(REACT), chats: ['👍', '❤️', '🤣', '😮', '😰', '🙏', '💔'] };
  const uses = { posts: {}, chats: store.get('reactions', {}), ...store.get('react', {}) };
  const save = () => store.set('react', uses);
  /** Nome e desenho de uma reação. Um emoji vira desenho, pra ter o tamanho das outras em todo lugar. */
  const get = (k) => REACT[k] || { name: 'Reagiu', icon: `<svg viewBox="0 0 24 24" aria-hidden="true"><text x="12" y="12.500" font-size="19" text-anchor="middle" dominant-baseline="central" style="fill: currentColor; stroke: none">${esc(k)}</text></svg>` };
  const label = (k) => (REACT[k] ? REACT[k].name : 'Reagir com ' + k);
  const base = (where) => { const mine = S.cfg.react[where]; return Array.isArray(mine) && mine.length === BASE[where].length ? mine : BASE[where]; };
  /** As que aparecem agora: quem é mais usada que uma da lista entra no lugar da menos usada. A primeira das publicações fica, porque é a do toque simples. */
  function bar(where) {
    const list = [...base(where)];
    if (S.cfg.react.auto === false) return list;
    const n = (k) => uses[where][k] || 0;
    for (const k of Object.keys(uses[where]).filter((x) => !list.includes(x) && n(x) >= 3).sort((a, b) => n(b) - n(a))) {
      let at = list.length - 1;
      for (let i = at; i >= (where === 'posts' ? 1 : 0); i--) if (n(list[i]) < n(list[at])) at = i;
      if (n(k) <= n(list[at])) break;
      list[at] = k;
    }
    return list;
  }
  function count(where, k) {
    const u = uses[where];
    u[k] = (u[k] || 0) + 1;
    // de tempos em tempos tudo cai pela metade: vale mais o que a pessoa usa agora
    if (Object.values(u).reduce((a, b) => a + b, 0) > 200) for (const x of Object.keys(u)) { u[x] = Math.floor(u[x] / 2); if (!u[x]) delete u[x]; }
    save();
  }
  /** Escolheu uma nos Ajustes: a lista passa a ser a da tela, e a contagem recomeça pra não desfazer a escolha. */
  function put(where, at, k) {
    const list = bar(where);
    const other = list.indexOf(k);
    if (other >= 0) list[other] = list[at];
    list[at] = k;
    set(where, list);
  }
  function set(where, list) {
    uses[where] = {};
    save();
    bz.saveConfig({ react: { [where]: list } });
    bz.emit('react');
  }
  return { get, label, bar, count, put, reset: () => { set('posts', null); set('chats', null); }, main: () => base('posts')[0], plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' };
})();

// ---------- texto e datas ----------
const bytes = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB');
const count = (n) => (n < 1000 ? String(n) : (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: n < 10000 ? 1 : 0 }) + ' mil');
const plural = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`;
/** "agora", "5 min", "3 h", "2 d", "12 de mai." */
function ago(at) {
  const s = (Date.now() - at) / 1000;
  if (s < 45) return 'agora';
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min';
  if (s < 86400) return Math.floor(s / 3600) + ' h';
  if (s < 7 * 86400) return Math.floor(s / 86400) + ' d';
  const d = new Date(at);
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
const fullDate = (at) => new Date(at).toLocaleString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** Falta quanto: "3 h", "2 dias" */
function left(at) {
  const m = Math.max(1, Math.round((at - Date.now()) / 60000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : plural(Math.round(m / 1440), 'dia', 'dias');
}
/** Texto de publicação pronto pra tela: links, @ e # viram link. `names` diz quais @ existem. */
function rich(text, names = {}) {
  const plain = (t) => esc(t).replace(/(^|[^\w@/.])@([a-z0-9_.]{3,20})|(^|[^\p{L}\p{N}_&/#])#([\p{L}\p{N}_]{2,40})/giu, (all, b1, h, b2, tag) => {
    if (h) { const id = h.toLowerCase().replace(/\.+$/, ''); return Object.hasOwn(names, id) ? `${b1}<a href="/@${id}" data-card="${id}">@${h}</a>` : all; }
    return /\p{L}/u.test(tag) ? `${b2}<a href="/tag/${encodeURIComponent(tag.toLowerCase())}">#${tag}</a>` : all;
  });
  return BzLinks.split(String(text ?? '')).map((p) => {
    if (!p.href) return plain(p.text);
    const t = p.text.replace(/^https?:\/\/(www\.)?/i, '');
    return `<a href="${esc(p.href)}" target="_blank" rel="noreferrer nofollow">${esc(t.length > 50 ? t.slice(0, 48) + '...' : t)}</a>`;
  }).join('');
}
/** Capa de quem não escolheu uma: facetas de cristal nas cores da marca, sempre as mesmas pra mesma pessoa. */
/** Endereço pra mandar pros outros: o do túnel, mesmo quando esta página está aberta em localhost. */
const siteUrl = () => (!bz.native && location.protocol === 'https:' && location.origin) || (S.me && S.me.site) || (bz.native && bz.native.site && bz.native.site()) || location.origin;
function facets(seed = '', w = 12, h = 4) {
  let n = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 11);
  const rnd = () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296);
  const at = Array.from({ length: h + 1 }, (_, y) => Array.from({ length: w + 1 }, (_, x) => [(x + (x && x < w ? rnd() * 0.9 - 0.45 : 0)) * 100, (y + (y && y < h ? rnd() * 0.9 - 0.45 : 0)) * 100].map(Math.round)));
  let out = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [a, b, c, d] = [at[y][x], at[y][x + 1], at[y + 1][x + 1], at[y + 1][x]];
    const light = (x / w) * 5 + rnd() * 5;
    for (const [p, k] of rnd() > 0.5 ? [[[a, b, c], 0], [[a, c, d], 1]] : [[[a, b, d], 0], [[b, c, d], 1]]) { out += `<path class="f${Math.min(9, Math.floor(light + k * rnd() * 2))}" d="M${p.join('L')}Z"/>`; }
  }
  return `<svg class="facets" viewBox="0 0 ${w * 100} ${h * 100}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${out}</svg>`;
}

// ---------- API ----------
let wroteAt = 0; // a última vez que este aparelho mudou alguma coisa: o que foi guardado antes disso pode estar velho
async function api(method, path, body) {
  let r;
  if (method !== 'GET') wroteAt = Date.now();
  try { r = await fetch('/api/' + path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); } catch { throw Object.assign(new Error('Sem conexão com o Bismuto. Confira a internet'), { code: 'offline' }); }
  const j = await r.json().catch(() => null);
  if (r.ok && j) return j;
  const e = Object.assign(new Error((j && j.error) || (r.status === 413 ? 'Arquivo grande demais' : 'O Bismuto está fora do ar. Tente de novo daqui a pouco')), { status: r.status, code: j && j.code });
  if (S.me && (e.code === 'login' || e.code === 'banned')) BzApp.leave(e.code === 'banned' ? e.message : 'Sua sessão terminou. Entre de novo');
  throw e;
}

// ---------- aviso rápido ----------
let chipTimer = null;
/** `kind`: '' certo, 'err' erro, 'busy' andando. */
function saveChip(text, kind = '', ms = 2600) {
  const el = $('#savechip');
  // janelinha aberta fica por cima de tudo: o aviso vai pra dentro dela
  const top = $$('dialog[open]').at(-1) || document.body;
  if (el.parentNode !== top) top.append(el);
  el.className = 'savechip ' + kind;
  el.innerHTML = `${kind === 'busy' ? '<span class="spin"></span>' : kind === 'err' ? I.warn : I.check}<span>${esc(text)}</span>`;
  el.getBoundingClientRect();
  el.classList.add('show');
  clearTimeout(chipTimer);
  chipTimer = setTimeout(() => el.classList.remove('show'), ms);
}
document.addEventListener('close', (e) => { if (e.target.contains?.($('#savechip'))) document.body.append($('#savechip')); }, true);
const oops = (e) => { flaw(e); if (e.code !== 'login') saveChip(e.message, 'err', 5000); };
/** Erro do código (e não uma recusa nem falta de internet) vai pra quem administra: só o erro e a linha, nada do que a pessoa escreveu. */
const told = new Set();
function flaw(e) {
  if (!S.me || !e || !['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'InvalidStateError', 'DataError'].includes(e.name) || e.status) return;
  const text = `${e.name}: ${e.message}`;
  if (/Failed to fetch|Load failed|NetworkError|network|ResizeObserver|dynamically imported/i.test(text) || told.has(text) || told.size >= 10) return;
  told.add(text);
  fetch('/api/erro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, stack: String(e.stack || '').slice(0, 4000) }) }).catch(() => {});
}
window.addEventListener('error', (e) => flaw(e.error));
window.addEventListener('unhandledrejection', (e) => flaw(e.reason));
/** Roda `fn` com o botão travado, e mostra o erro se der. Devolve se deu certo. */
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { await fn(); return true; } catch (e) { oops(e); return false; } finally { if (btn) btn.disabled = false; }
}

// ---------- perguntas ----------
/** Pergunta com botões. Devolve { ok, checked }. */
function swal({ icon = 'question', title, html = '', confirm = 'Ok', cancel = 'Cancelar', check = '', danger = false, host = document }) {
  const dlg = $('#swal') || host.querySelector('#swal');
  host.body.append(dlg);
  dlg.innerHTML = `<form method="dialog"><span class="sw-ic">${{ question: I.ask, warning: I.warn, success: I.check }[icon] || icon}</span><h2>${esc(title)}</h2>${html ? `<div class="sw-tx">${html}</div>` : ''}${check ? `<label><input type="checkbox" /> ${esc(check)}</label>` : ''}<div class="sw-bt">${cancel ? `<button value="" class="ghost">${esc(cancel)}</button>` : ''}<button value="ok" class="${danger ? 'danger' : ''}">${esc(confirm)}</button></div></form>`;
  dlg.returnValue = '';
  dlg.showModal();
  $('button[value=ok]', dlg).focus();
  return new Promise((r) => { dlg.onclose = () => { const checked = !!$('input', dlg)?.checked; if (host !== document && dlg.ownerDocument !== document) document.body.append(dlg); r({ ok: dlg.returnValue === 'ok', checked }); }; });
}
const ask = ({ title, text, items = [], action }) => swal({ icon: 'warning', title, html: esc(text) + (items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''), confirm: action, danger: /apagar|excluir|bloquear|suspender/i.test(action) }).then((r) => r.ok);

/** Os apps, pra quem está no navegador: o do aparelho da pessoa vem primeiro. O servidor leva pro arquivo da versão mais recente. */
function appLinks(cls) {
  const all = [['windows', 'Windows', I.device], ['android', 'Android', I.mobile]];
  if (/Android/.test(navigator.userAgent)) all.reverse();
  return all.map(([k, name, icon]) => `<a class="${cls}" href="/baixar/${k}" download>${icon}${name}</a>`).join('');
}
/** Link que sai do Bismuto pergunta antes, mostrando pra onde vai de verdade: o que está escrito pode ser outra coisa. */
function leaving(e) {
  const a = e.target.closest?.('a[href]');
  if (!a || !S.me || e.defaultPrevented || e.button > 1 || !/^https?:$/.test(a.protocol)) return;
  if ([location.origin, new URL(siteUrl()).origin].includes(a.origin) || a.closest('.by')) return; // .by: a assinatura da Brasilianite, no rodapé
  e.preventDefault();
  const rest = a.href.slice(a.href.indexOf(a.host) + a.host.length).replace(/^\/$/, '');
  swal({ icon: 'warning', title: 'Tem certeza?', html: `Isso vai te levar pra fora do Bismuto.<ul><li><b>${esc(a.host)}</b>${esc(rest.slice(0, 120))}${rest.length > 120 ? '...' : ''}</li></ul>`, confirm: 'Continuar' });
  // abre no próprio toque: depois dele o navegador barra a aba nova
  $('#swal button[value=ok]').onclick = () => Object.assign(document.createElement('a'), { href: a.href, target: '_blank', rel: 'noreferrer' }).click();
}
document.addEventListener('click', leaving);
document.addEventListener('auxclick', leaving);

/** Janelinha montada na hora. O miolo sai junto quando ela fecha. */
function sheet(html, { cls = '', onclose } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = cls;
  dlg.innerHTML = `<form method="dialog" class="modal-inner">${html}</form>`;
  document.body.append(dlg);
  $('form', dlg).addEventListener('submit', (e) => { if (!e.submitter || !e.submitter.value) e.preventDefault(); });
  dlg.addEventListener('close', () => { if (onclose) onclose(dlg); setTimeout(() => dlg.remove(), 260); });
  dlg.showModal();
  return dlg;
}
const sheetTop = (title) => `<div class="dlg-top"><h2>${title}</h2><button value="no" class="ib" aria-label="Fechar" formnovalidate>${I.x}</button></div>`;
// clique fora fecha
document.addEventListener('pointerdown', (e) => {
  const d = e.target;
  if (d.tagName !== 'DIALOG' || d.classList.contains('full') || d.dataset.stay !== undefined) return;
  d.addEventListener('click', (x) => { if (x.target === d) d.close(); }, { once: true });
});
// no celular, arrastar pra baixo fecha
{
  let g = null;
  document.addEventListener('touchstart', (e) => {
    const dlg = e.target.closest?.('dialog[open]:not(.full, .swal)');
    g = null;
    if (!dlg || innerWidth > 760 || e.touches.length > 1 || e.target.closest('input[type=range], canvas, video')) return;
    for (let x = e.target; x && x !== dlg; x = x.parentElement) if (x.scrollTop > 0) return;
    g = { dlg, y: e.touches[0].clientY, x: e.touches[0].clientX, d: 0, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    const d = e.touches[0].clientY - g.y;
    if (!g.on) {
      if (Math.abs(e.touches[0].clientX - g.x) > 14 || d < -6) { g = null; return; }
      if (d < 12) return;
      g.on = true;
      g.dlg.classList.add('drag');
    }
    g.d = Math.max(0, d);
    g.dlg.style.transform = `translateY(${g.d}px)`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (!g) return;
    const { dlg, d, on } = g;
    g = null;
    if (!on) return;
    dlg.classList.remove('drag');
    if (d > 110) { dlg.style.transform = 'translateY(100%)'; dlg.dataset.stay === undefined ? dlg.close() : dlg.dispatchEvent(new Event('cancel', { cancelable: true })) && dlg.close(); setTimeout(() => { dlg.style.transform = ''; }, 260); } else dlg.style.transform = '';
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
}

// ---------- menus ----------
const menuBox = document.createElement('div');
menuBox.className = 'menu';
menuBox.popover = 'auto';
menuBox.setAttribute('role', 'menu');
/** Menu preso a `anchor`. items: [{ icon, label, hint, bad, on, run }] */
let menuAt = 0;
function menu(anchor, items) {
  if (BzEmojis.again(menuBox, anchor)) return;
  menuAt = scrollY;
  const host = anchor.closest('dialog[open]') || document.body;
  if (menuBox.parentNode !== host) host.append(menuBox);
  const list = items.filter(Boolean);
  menuBox.innerHTML = list.map((x, i) => `<button type="button" role="menuitem" class="${x.bad ? 'bad' : ''} ${x.on ? 'on' : ''}" data-i="${i}">${x.icon || ''}<span>${esc(x.label)}${x.hint ? `<small>${esc(x.hint)}</small>` : ''}</span></button>`).join('');
  menuBox.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { menuBox.hidePopover(); list[b.dataset.i].run(); } };
  BzEmojis.place(menuBox, anchor);
}
window.addEventListener('scroll', () => { if (Math.abs(scrollY - menuAt) > 30 && menuBox.matches(':popover-open')) menuBox.hidePopover(); }, { passive: true });

// ---------- senha: olho fechado escondendo, aberto mostrando ----------
function eyes(root = document) {
  for (const b of $$('[data-eye]', root)) {
    if (b.dataset.ready) continue;
    b.dataset.ready = '1';
    const input = b.parentElement.querySelector('input');
    const draw = () => { const shown = input.type === 'text'; b.innerHTML = shown ? I.eye : I.eyeOff; b.setAttribute('aria-label', shown ? 'Esconder senha' : 'Mostrar senha'); b.title = b.getAttribute('aria-label'); };
    b.onclick = () => { input.type = input.type === 'text' ? 'password' : 'text'; draw(); input.focus(); };
    draw();
  }
}

// ---------- fotos e vídeos ----------
const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Não consegui abrir essa foto')); i.src = src; });
const toBlob = (cv, type, q) => new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui preparar a foto'))), type, q));
/** Arquivo pronto pra enviar: { blob, url, w, h, kind }. Foto é refeita no aparelho, o que tira o local e os dados da câmera. */
async function prepare(file) {
  const url = URL.createObjectURL(file);
  if (file.type.startsWith('video/')) {
    if (file.size > 200 * 1048576) throw new Error('Vídeo grande demais (máximo 200 MB)');
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    await new Promise((ok) => { v.onloadedmetadata = v.onerror = ok; setTimeout(ok, 6000); });
    if (!v.videoWidth) throw new Error('Este vídeo não abre no navegador. Use MP4 ou WebM');
    return { blob: file, url, w: v.videoWidth, h: v.videoHeight, kind: 'video', dur: v.duration };
  }
  const img = await loadImage(url);
  if (file.type === 'image/gif') {
    if (file.size > 15 * 1048576) throw new Error('GIF grande demais (máximo 15 MB)');
    return { blob: file, url, w: img.naturalWidth, h: img.naturalHeight, kind: 'image' };
  }
  const k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  let blob = await toBlob(cv, 'image/webp', 0.86);
  if (!/webp|png/.test(blob.type)) blob = await toBlob(cv, 'image/jpeg', 0.88);
  URL.revokeObjectURL(url);
  // o feed mostra esta, e a grande só baixa quando alguém toca na foto
  let small = null;
  if (Math.max(cv.width, cv.height) > SMALL_PX || blob.size > 250000) {
    const s = Math.min(1, SMALL_PX / Math.max(cv.width, cv.height));
    const c2 = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(cv.width * s)), height: Math.max(1, Math.round(cv.height * s)) });
    const x = c2.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(cv, 0, 0, c2.width, c2.height);
    small = await toBlob(c2, 'image/webp', 0.78);
    if (small && !/webp/.test(small.type)) small = await toBlob(c2, 'image/jpeg', 0.8);
    if (!small || small.size > 390000 || small.size > blob.size * 0.8) small = null;
  }
  return { blob, small, url: URL.createObjectURL(blob), w: cv.width, h: cv.height, kind: 'image' };
}
const SMALL_PX = 960;
/** O endereço da foto pro feed: a pequena, quando tem. */
const picOf = (m) => `/media/${esc(m.id)}${m.p ? '?p' : ''}`;
const PART = 6 * 1048576; // a Cloudflare aceita até 100 MB por pedido: vai em pedaços
/** Envia e devolve o id. `on(0..1)` acompanha. */
async function upload({ blob, small, w = 0, h = 0 }, on = () => {}) {
  const { id } = await api('POST', 'media', { type: blob.type, size: blob.size, w, h });
  let at = 0;
  let fails = 0;
  while (at < blob.size) {
    try {
      const r = await fetch(`/api/media/${id}?at=${at}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: blob.slice(at, at + PART) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.error || 'O envio caiu no meio'), { stop: r.status < 500 && r.status !== 409 && r.status !== 429 });
      at = j.at;
      fails = 0;
      on(at / blob.size);
    } catch (e) {
      if (e.stop || ++fails > 5) throw e.stop ? e : new Error('O envio caiu no meio. Tente de novo');
      await new Promise((r) => setTimeout(r, 700 * 2 ** fails));
    }
  }
  // sem a pequena, o feed mostra a grande
  if (small) await fetch(`/api/media/${id}/small`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: small }).catch(() => {});
  return id;
}
/** Abre o seletor de arquivos. */
function chooseFiles(accept, multiple = false) {
  return new Promise((ok) => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
    i.onchange = () => ok([...i.files]);
    i.oncancel = () => ok([]);
    i.click();
  });
}
/** Escolhe e enquadra uma foto. Devolve um canvas, ou null. `ratio`: largura dividida pela altura. */
async function cropPhoto({ ratio = 1, width = 640, title = 'Ajustar foto', file } = {}) {
  file ||= (await chooseFiles('image/*'))[0];
  if (!file) return null;
  let img;
  try { img = await loadImage(URL.createObjectURL(file)); } catch (e) { oops(e); return null; }
  let turn = 0;
  const [W, H] = [width, Math.round(width / ratio)];
  const at = { s: 1, x: 0, y: 0 };
  let ok = false;
  const dlg = sheet(`${sheetTop(title)}<div class="cropbox ${ratio === 1 ? '' : 'wide'}"><canvas width="${W}" height="${H}" tabindex="0" aria-label="Foto. Arraste ou use as setas pra posicionar"></canvas><i></i></div>
    <div class="croptools">${I.photo.replace('<svg', '<svg width="18" height="18"')}<input type="range" min="1" max="5" step="0.01" value="1" aria-label="Zoom" /><button type="button" class="small ghost" data-turn>${I.update}Girar</button></div>
    <div class="foot"><button value="no" class="ghost">Cancelar</button><button type="button" data-ok>Usar foto</button></div>`);
  const cv = $('canvas', dlg);
  const g = cv.getContext('2d');
  const zoom = $('input', dlg);
  const size = () => (turn % 2 ? [img.naturalHeight, img.naturalWidth] : [img.naturalWidth, img.naturalHeight]);
  function draw() {
    const [w, h] = size();
    const k = Math.max(W / w, H / h) * at.s;
    const lim = [Math.max(0, (w * k - W) / 2), Math.max(0, (h * k - H) / 2)];
    at.x = Math.max(-lim[0], Math.min(lim[0], at.x));
    at.y = Math.max(-lim[1], Math.min(lim[1], at.y));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.translate(W / 2 + at.x, H / 2 + at.y);
    g.rotate((turn * Math.PI) / 2);
    g.scale(k, k);
    g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  }
  zoom.oninput = () => { at.s = Number(zoom.value); draw(); };
  cv.onwheel = (e) => { e.preventDefault(); at.s = Math.max(1, Math.min(5, at.s * (e.deltaY < 0 ? 1.08 : 0.926))); zoom.value = at.s; draw(); };
  cv.onkeydown = (e) => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (d) { e.preventDefault(); at.x += d[0]; at.y += d[1]; draw(); } };
  const touch = new Map();
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, e); };
  cv.onpointermove = (e) => {
    const was = touch.get(e.pointerId);
    if (!was) return;
    const k = W / cv.clientWidth;
    if (touch.size === 2) {
      const o = [...touch.values()].find((t) => t.pointerId !== e.pointerId);
      const d = (a) => Math.hypot(a.clientX - o.clientX, a.clientY - o.clientY) || 1;
      at.s = Math.max(1, Math.min(5, (at.s * d(e)) / d(was)));
      zoom.value = at.s;
    } else { at.x += (e.clientX - was.clientX) * k; at.y += (e.clientY - was.clientY) * k; }
    touch.set(e.pointerId, e);
    draw();
  };
  cv.onpointerup = cv.onpointercancel = (e) => touch.delete(e.pointerId);
  $('[data-turn]', dlg).onclick = () => { turn = (turn + 1) % 4; at.x = at.y = 0; draw(); };
  $('[data-ok]', dlg).onclick = () => { ok = true; dlg.close(); };
  draw();
  await new Promise((r) => dlg.addEventListener('close', r));
  URL.revokeObjectURL(img.src);
  if (!ok) return null;
  return cv;
}
/** Foto de grupo: vai cifrada dentro da mensagem, então precisa ser pequena. */
async function pickPhoto(cb) {
  const cv = await cropPhoto({ width: 256 });
  if (!cv) return;
  for (let [n, q] = [256, 0.85]; ; q -= 0.12) {
    if (q < 0.4) { n = Math.round(n * 0.7); q = 0.8; }
    const c = Object.assign(document.createElement('canvas'), { width: n, height: n });
    c.getContext('2d').drawImage(cv, 0, 0, n, n);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length < 58000) return cb(url);
  }
}

// ---------- GIFs do KLIPY fora das conversas ----------
const gifPick = document.createElement('div');
gifPick.className = 'gifpop';
gifPick.popover = 'auto';
gifPick.innerHTML = '<div class="ehead"><input type="search" placeholder="Buscar no KLIPY" aria-label="Buscar GIF no KLIPY" maxlength="100" /></div><div class="elist"></div><a class="gif-by" href="https://klipy.com" target="_blank" rel="noreferrer">GIFs do KLIPY</a>';
function pickGif(anchor, cb) {
  if (BzEmojis.again(gifPick, anchor)) return;
  const host = anchor.closest('dialog[open]') || document.body;
  host.append(gifPick);
  const [q, list] = [$('input', gifPick), $('.elist', gifPick)];
  const st = { items: [], page: 0, next: true, busy: false, run: 0 };
  const note = (h) => { list.innerHTML = `<div class="muted gif-note">${h}</div>`; };
  async function load(first) {
    if (first) { Object.assign(st, { items: [], page: 0, next: true, busy: false, cols: [0, 0] }); st.run++; note('Procurando'); }
    if (st.busy || !st.next) return;
    st.busy = true;
    const run = st.run;
    try {
      const r = await api('GET', `gifs?q=${encodeURIComponent(q.value.trim())}&page=${st.page + 1}`);
      if (run !== st.run) return;
      if (first) { if (!r.items.length) { st.next = false; return note('Nenhum GIF com isso. Tenta outra palavra'); } list.innerHTML = '<div class="gif-cols"><div></div><div></div></div>'; }
      st.page++;
      st.next = r.next;
      for (const g of r.items) {
        const n = st.cols[0] <= st.cols[1] ? 0 : 1;
        st.cols[n] += g.h / g.w;
        $$('.gif-cols > div', list)[n].insertAdjacentHTML('beforeend', `<button type="button" data-n="${st.items.push(g) - 1}" aria-label="GIF ${esc(g.title)}" style="aspect-ratio:${g.w}/${g.h}"><img src="${esc(g.thumb)}" alt="" loading="lazy" /></button>`);
      }
    } catch (e) { if (run === st.run) { st.next = false; if (first) note(esc(e.message)); else oops(e); } } finally { if (run === st.run) st.busy = false; }
  }
  q.value = '';
  let timer = null;
  q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => load(true), 450); };
  list.onscroll = () => { if (list.scrollHeight - list.scrollTop - list.clientHeight < 300) load(); };
  list.onclick = (e) => {
    const b = e.target.closest('[data-n]');
    if (!b) return;
    const g = st.items[b.dataset.n];
    gifPick.hidePopover();
    cb({ url: g.url, w: g.w, h: g.h, title: g.title });
    api('POST', 'gifs/shared', { slug: g.slug, q: q.value.trim() }).catch(() => {});
  };
  // fechou: larga a busca que ainda estava vindo, porque não tem mais onde pôr os GIFs
  gifPick.ontoggle = (e) => { if (e.newState !== 'closed') return; clearTimeout(timer); st.run++; st.next = false; list.innerHTML = ''; };
  const on = S.me && S.me.gifs;
  q.disabled = !on;
  if (!on) note(noGifs());
  BzEmojis.place(gifPick, anchor);
  if (on) { load(true); if (matchMedia('(hover: hover)').matches) q.focus(); }
}

/** Por que a busca de GIFs não abre: a chave fica no .env do servidor. */
const noGifs = () => (S.me && S.me.admin ? 'Falta a chave do KLIPY. Coloque em <code>BISMUTO_KLIPY</code>, no arquivo <code>.env</code> da pasta do Bismuto, e ligue ele de novo.' : 'A busca de GIFs ainda não foi ligada por quem administra.');

/** Compartilha pelo aparelho, ou copia o link. */
async function shareLink(url, title) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ url, title }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); saveChip('Link copiado'); } catch { swal({ title: 'Copie o link', html: `<input readonly value="${esc(url)}" aria-label="Link" />`, confirm: 'Pronto', cancel: '' }); }
}

// ---------- aparência ----------
/** A data que veste o Bismuto agora, ou null se não é nenhuma ou se a pessoa desligou. */
const seasonNow = () => (S.cfg.look.seasons === false && !BzThemes.force ? null : BzThemes.season());
/** A cor que a pessoa escolheu pras próprias mensagens, com o texto que dá mais contraste em cima dela. */
function applyBubble() {
  const c = /^#[0-9a-f]{6}$/i.test(S.cfg.chat.bubble || '') ? S.cfg.chat.bubble : '';
  const el = document.documentElement;
  el.toggleAttribute('data-bubble', !!c);
  if (!c) return;
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
  el.style.setProperty('--bubble', c);
  el.style.setProperty('--bubble-ink', dark ? '#10131b' : '#ffffff');
}
function applyLook() {
  const c = S.cfg.look;
  S.look = c.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'bismuto' : 'claro') : c.theme;
  BzThemes.force = S.cfg.dev.on ? S.cfg.dev.season : '';
  const now = seasonNow();
  S.season = now ? now.art : '';
  BzThemes.mouse = c.mouse !== false && matchMedia('(pointer: fine)').matches;
  BzThemes.mouseColor = c.mouseColor || '';
  BzThemes.apply(S.look, S.season);
  applyBubble();
  navigator.serviceWorker?.controller?.postMessage({ t: 'logo', src: '/images/' + BzThemes.logo(S.season) }); // a da página de sem internet
  if (window.BzSnow) BzSnow.sync();
  if (window.BzCall) BzCall.look();
  if (typeof bz !== 'undefined') bz.emit('look'); // a tela de criar conta não tem
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
setInterval(applyLook, 15 * 60000); // virou a data com a página aberta

// ---------- emoji em qualquer campo ----------
const emojiPop = document.createElement('div');
emojiPop.className = 'emojipop';
emojiPop.popover = 'auto';
emojiPop.innerHTML = '<div class="ehead"><input type="search" placeholder="Buscar emoji" aria-label="Buscar emoji" maxlength="40" /></div><div class="elist"></div>';
/** `own`: mostra antes as reações do Bismuto. */
function pickEmoji(anchor, cb, { own = false } = {}) {
  if (BzEmojis.again(emojiPop, anchor)) return;
  (anchor.closest('dialog[open]') || document.body).append(emojiPop);
  const [q, list] = [$('input', emojiPop), $('.elist', emojiPop)];
  const grid = (l) => `<div class="egrid">${l.map((e) => `<button type="button" data-e="${esc(e.emoji)}" title="${esc(e.title)}" aria-label="${esc(e.title)}">${esc(e.emoji)}</button>`).join('')}</div>`;
  const draw = () => {
    const f = q.value.trim() && BzEmojis.search(q.value);
    const ours = own && !f ? `<h4>Do Bismuto</h4><div class="egrid">${Object.entries(REACT).map(([k, r]) => `<button type="button" data-e="${k}" title="${r.name}" aria-label="${r.name}">${r.icon}</button>`).join('')}</div>` : '';
    list.innerHTML = ours + (f ? (f.length ? grid(f) : '<div class="muted gif-note">Nenhum emoji com esse nome</div>') : [...new Set(BzEmojis.LIST.map((e) => e.group))].sort((a, b) => (b === 'Rostos') - (a === 'Rostos')).map((g) => `<h4>${g}</h4>${grid(BzEmojis.LIST.filter((e) => e.group === g))}`).join(''));
    list.scrollTop = 0;
  };
  q.value = '';
  q.oninput = draw;
  q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = q.value.trim() && $('[data-e]', list); if (b) cb(b.dataset.e); } };
  list.onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) cb(b.dataset.e); };
  draw();
  BzEmojis.place(emojiPop, anchor);
  if (matchMedia('(hover: hover)').matches) q.focus();
}

/** Foto com a presença. Fica ligada na pessoa: muda sozinha quando ela muda. */
const face = (p, cls = '', link = true) => {
  const inner = `${BzProfile.avatar(p, cls)}${BzProfile.dot(p)}`;
  return link ? `<a class="avwrap" href="/@${p.handle}" data-p="${p.id}" data-cls="${cls}" aria-label="${esc(p.name)}" tabindex="-1">${inner}</a>` : `<span class="avwrap" data-p="${p.id}" data-cls="${cls}">${inner}</span>`;
};
const first = (p) => p.name.split(' ')[0];
