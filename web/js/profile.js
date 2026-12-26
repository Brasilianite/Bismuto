/* Pessoas: foto, cor, presença e recado. Usado no feed, nas conversas e na chamada. */
window.BzProfile = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // tons tirados do cristal, da nuvem e do fundo da logo; os dois últimos variam pra gente vizinha não ficar igual
  const COLORS = ['#a9d943', '#a1a60a', '#1f7a43', '#d9c94a', '#6f8f1f', '#26352b', '#a69c80', '#c7dd8a'];
  // Presença escolhida pela pessoa. Invisível aparece como offline pra todo mundo, menos pra ela.
  const PRESENCE = {
    online: { label: 'Online', hint: 'Bolinha verde pra quem te segue' },
    away: { label: 'Ausente', hint: 'Por aqui, mas sem pressa' },
    dnd: { label: 'Não perturbe', hint: 'Sem avisos nem toques' },
    invisible: { label: 'Invisível', hint: 'Você usa tudo e aparece offline' },
  };
  const labelOf = (k) => (k === 'offline' ? 'Offline' : PRESENCE[k].label);
  const presence = (p) => (p && Object.hasOwn(PRESENCE, p.on || '') ? p.on : 'offline');
  const presenceLabel = (p) => labelOf(presence(p)).toLowerCase();
  /** Bolinha da presença: cinza pra quem está offline. Conta que não existe mais fica sem. */
  const dot = (p) => { if (!p) return ''; const k = typeof p === 'string' ? p : presence(p); return `<span class="status ${k}" title="${labelOf(k)}"></span>`; };
  /** O recado da pessoa, se tiver um valendo. */
  const status = (p) => ({ line: (p && p.mood) || '' });
  function initials(name) {
    const p = String(name || '?').trim().split(/\s+/);
    return (([...p[0]][0] || '?') + (p.length > 1 ? [...p[p.length - 1]][0] : '')).toUpperCase();
  }
  const validColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : '');
  /** Cor de quem não escolheu: sempre a mesma pra mesma pessoa. */
  const colorOf = (p) => validColor(p && p.color) || COLORS[[...String((p && p.id) || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
  /** { id: cor } */
  const colors = (list) => Object.fromEntries(list.map((p) => [p.id, colorOf(p)]));
  /** Preto ou branco em cima da cor, o que der pra ler. */
  function ink(c) {
    const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#26352b' : '#fff';
  }
  /** Foto ou iniciais. `cls` controla o tamanho. */
  function avatar(p, cls = '', color = '') {
    const c = validColor(color) || colorOf(p);
    const photo = /^\/media\/[\w-]+$/.test((p && p.photo) || '') ? p.photo : '';
    return `<span class="av ${cls}" style="background:${c};color:${ink(c)}">${photo ? `<img src="${photo}" alt="" draggable="false" loading="lazy" />` : esc(initials(p && p.name))}</span>`;
  }
  /** Selo de quem administra o Bismuto. */
  const ADMIN = '<span class="adm" title="Administra este Bismuto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/></svg>Admin</span>';
  return { ADMIN, COLORS, PRESENCE, presence, presenceLabel, dot, status, colors, colorOf, ink, avatar };
})();
