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
  /** Ninguém escolhe: é sempre a mesma pra mesma pessoa. Aparece no nome em grupos. */
  const colorOf = (p) => COLORS[[...String((p && p.id) || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
  /** { id: cor } */
  const colors = (list) => Object.fromEntries(list.map((p) => [p.id, colorOf(p)]));
  const NOBODY = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="17" r="7.800"/><path d="M6.500 44c0-9.500 7-15.500 15.500-15.500S37.500 34.500 37.500 44z"/></svg>';
  /** A foto ou, sem ela, a silhueta nas cores do tema de quem está vendo. `cls` controla o tamanho. */
  function avatar(p, cls = '') {
    const photo = /^\/media\/[\w-]+$/.test((p && p.photo) || '') ? p.photo : '';
    return `<span class="av ${cls}">${photo ? `<img src="${photo}" alt="" draggable="false" loading="lazy" />` : NOBODY}</span>`;
  }
  /** Selo de quem administra o Bismuto. */
  const ADMIN = '<span class="adm" title="Administra este Bismuto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/></svg>Admin</span>';
  const BACKUP = '<span class="adm bkp" title="Guarda a cópia de segurança deste Bismuto"><svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5.500" rx="7.500" ry="2.800"/><path d="M4.500 5.500v13c0 1.500 3.400 2.800 7.500 2.800s7.500-1.300 7.500-2.800v-13M4.500 12c0 1.500 3.400 2.800 7.500 2.800s7.500-1.300 7.500-2.800"/></svg>Backuper</span>';
  /** Os selos do lado do nome. O de Backuper só chega pra própria conta e pra quem administra. */
  const seals = (p) => (p.admin ? ' ' + ADMIN : '') + (p.backup ? ' ' + BACKUP : '');
  return { seals, PRESENCE, presence, presenceLabel, dot, status, colors, avatar };
})();
