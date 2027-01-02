/* Conquistas: nome, texto e desenho. Quem decide quando cada uma sai é o servidor (server/badges.js). */
const BzBadges = (() => {
  // cada uma é uma lapidação diferente: cor de cima, cor de baixo e o símbolo no meio
  const T = { lima: ['#d8f08a', '#A9D943', '#5d8a12'], oliva: ['#e2dc6a', '#A1A60A', '#6a6e08'], luz: ['#fffbd8', '#F0F2AC', '#b9b14a'], mata: ['#57a878', '#1f7a43', '#0f4a28'], ouro: ['#ffe9a0', '#f2c84b', '#b98a12'], rubi: ['#f6a59e', '#d8504f', '#8f2a25'] };
  const LIST = {
    fundador: ['Pedra fundamental', 'Uma das 20 primeiras pessoas daqui', 'ouro', '<path d="M12 6v10M8 16h8M9 8.500L12 6l3 2.500"/>'],
    perfil: ['Cartão de visita', 'Colocou foto e escreveu sobre si', 'luz', '<circle cx="12" cy="9" r="2.500"/><path d="M7.500 16a4.500 4.500 0 0 1 9 0"/>'],
    voz1: ['Primeira voz', 'Fez a primeira publicação', 'lima', '<path d="M8 7h8v6h-4l-3 3v-3H8z"/>'],
    voz2: ['Boa de papo', 'Chegou a 25 publicações', 'oliva', '<path d="M7 7h8v5h-4l-2 2v-2H7zM12 14.500h3l2 2V11"/>'],
    voz3: ['Voz da casa', 'Chegou a 100 publicações', 'ouro', '<path d="M7 10v3h2.500l5 3V7l-5 3zM16.500 9.500a3 3 0 0 1 0 4"/>'],
    papo1: ['Puxa conversa', 'Comentou 10 vezes', 'lima', '<path d="M8 8h8M8 11h8M8 14h5"/>'],
    papo2: ['Conversa boa', 'Comentou 100 vezes', 'mata', '<path d="M7 9a3 3 0 0 1 3-2h4a3 3 0 0 1 0 6h-2l-3 3v-3a3 3 0 0 1-2-4z"/>'],
    brilho1: ['Primeiro brilho', 'Recebeu 10 reações', 'luz', '<path d="M12 6v10M7 11h10"/>'],
    brilho2: ['Brilho forte', 'Recebeu 50 reações', 'lima', '<path d="M12 5.500l1.700 3.800 4 .4-3 2.700.9 4-3.600-2.100-3.600 2.100.9-4-3-2.700 4-.4z"/>'],
    brilho3: ['Pedra preciosa', 'Recebeu 250 reações', 'ouro', '<path d="M8.500 7h7l2.500 3.500L12 17 6 10.500zM6 10.500h12M12 17l-2.500-6.500L12 7l2.500 3.500z"/>'],
    turma1: ['Boa companhia', '5 pessoas te seguem', 'mata', '<circle cx="9.500" cy="9.500" r="2"/><circle cx="14.800" cy="10.500" r="1.600"/><path d="M6 16a3.500 3.500 0 0 1 7 0M14 14.500a3 3 0 0 1 4 1.500"/>'],
    turma2: ['Casa cheia', '25 pessoas te seguem', 'oliva', '<path d="M6.500 11.500L12 7l5.500 4.500M8 10.500V16h8v-5.500M12 16v-3"/>'],
    ponte1: ['Ponte', 'Trouxe alguém pro Bismuto', 'lima', '<path d="M6 15c0-7 12-7 12 0M9 11.500V15M15 11.500V15M5.500 15h13"/>'],
    ponte2: ['Ponte movimentada', 'Trouxe 5 pessoas', 'ouro', '<path d="M6 13c0-6 12-6 12 0M9 9.800V13M15 9.800V13M5.500 13h13M7 16h10"/>'],
    momento: ['No momento certo', 'Publicou o primeiro momento', 'rubi', '<circle cx="12" cy="11.500" r="4.500"/><path d="M12 9v2.500l1.800 1.200"/>'],
    enquete: ['Quer saber', 'Fez a primeira enquete', 'mata', '<path d="M8 16v-3.500M12 16V7.500M16 16v-6"/>'],
    semana: ['Todo dia', 'Apareceu 7 dias seguidos', 'rubi', '<path d="M7.500 8h9v8h-9zM7.500 10.500h9M10 6.500V8M14 6.500V8"/>'],
    eco: ['Alô? Tem alguém aí?', 'Ficou 5 minutos numa chamada sem mais ninguém', 'rubi', '<path d="M8.500 7.500h2l1 2.500-1.300.800a5.500 5.500 0 0 0 2.500 2.500l.8-1.300 2.500 1v2a1 1 0 0 1-1 1A8 8 0 0 1 7.500 8.500a1 1 0 0 1 1-1zM13.500 6.500a4 4 0 0 1 4 4"/>'],
    aniversario: ['Bodas de cristal', 'Um ano de Bismuto', 'ouro', '<path d="M7 16h10v-4H7zM12 12V9.500M12 7.500v.01"/>'],
  };
  const icon = (id) => {
    const [, , tone, body] = LIST[id];
    const [a, b, c] = T[tone];
    const ink = tone === 'mata' || tone === 'rubi' ? '#fff' : '#26352B';
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="none"><path d="M12 .8l8.800 5v10.400L12 22 3.200 16.200V5.800z" fill="${b}"/><path d="M12 .8l8.800 5L12 8.200 3.200 5.800z" fill="${a}"/><path d="M3.200 16.200L12 14.500l8.800 1.700L12 22z" fill="${c}"/><path d="M12 3.700l6.300 3.600v7.200L12 18.600 5.700 14.500V7.300z" fill="${b}"/></g><g stroke="${ink}" stroke-width="1.500">${body}</g></svg>`;
  };
  const known = (list) => list.filter((b) => LIST[b.id]);
  /** Fileira de desenhos, cada um com o nome. */
  const row = (list) => known(list).map((b) => `<button type="button" class="bdg" data-badge="${b.id}" title="${esc(LIST[b.id][0])}" aria-label="${esc(LIST[b.id][0])}">${icon(b.id)}</button>`).join('');
  function open(list, me) {
    const have = Object.fromEntries(known(list).map((b) => [b.id, b.at]));
    const ids = Object.keys(LIST).filter((id) => me || have[id]).sort((a, b) => !!have[b] - !!have[a]);
    sheet(`${sheetTop('Conquistas')}<div class="muted">${known(list).length} de ${Object.keys(LIST).length}</div><div class="bdgs">${ids.map((id) => `<div class="${have[id] ? '' : 'no'}">${icon(id)}<b>${LIST[id][0]}</b><small>${LIST[id][1]}</small>${have[id] ? `<small class="muted">${new Date(have[id]).toLocaleDateString('pt-BR')}</small>` : ''}</div>`).join('')}</div>`);
  }
  // ---------- ganhou uma ----------
  const line = [];
  let showing = false;
  function next() {
    const id = line.shift();
    if (!id) { showing = false; return; }
    showing = true;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'won';
    el.innerHTML = `${icon(id)}<span><small>Conquista nova</small><b>${LIST[id][0]}</b><small>${LIST[id][1]}</small></span>`;
    document.body.append(el);
    BzSounds.play('badge');
    requestAnimationFrame(() => { el.classList.add('show'); setTimeout(() => BzMotion.confetti($('svg', el)), 260); });
    const end = () => { el.classList.remove('show'); setTimeout(() => { el.remove(); next(); }, 300); };
    const t = setTimeout(end, 5200);
    el.onclick = () => { clearTimeout(t); end(); if (S.me) go('/@' + S.me.handle); };
  }
  function won(ids) {
    line.push(...ids.filter((id) => LIST[id]));
    if (!showing) next();
  }
  return { LIST, icon, row, open, won };
})();
