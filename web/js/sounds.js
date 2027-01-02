/*
 * Sons do app. Os toques prontos são feitos na hora (sem arquivo nenhum), e cada som pode ser trocado,
 * desligado ou substituído por um arquivo da pessoa em Ajustes, Sons.
 */
window.BzSounds = (() => {
  // incoming: vem dos outros, então respeita Não perturbe e avisos desligados
  const EVENTS = {
    ring: { label: 'Ligação chegando', tone: 'telefone', loop: 2400, incoming: true },
    calling: { label: 'Chamando', hint: 'enquanto ninguém atende', tone: 'chamada', loop: 3000 },
    join: { label: 'Alguém entrou na chamada', tone: 'sobe' },
    leave: { label: 'Alguém desligou', hint: 'ou você saiu da chamada', tone: 'desce' },
    mic: { label: 'Microfone e fone', hint: 'ao ligar e desligar', tone: 'tique' },
    share: { label: 'Tela compartilhada', tone: 'brilho' },
    msg: { label: 'Mensagem recebida', tone: 'gota', incoming: true },
    sent: { label: 'Mensagem enviada', tone: 'sopro' },
    notif: { label: 'Aviso novo', hint: 'publicação, reação, comentário, gente nova te seguindo', tone: 'brilho', incoming: true },
    post: { label: 'Publicação no ar', tone: 'sobe' },
    like: { label: 'Reagir', hint: 'quando você reage a algo', tone: 'cristal' },
    badge: { label: 'Conquista nova', tone: 'conquista', incoming: true },
  };
  // cada nota: [frequência, início, duração, volume, onda, frequência final]
  const TONES = {
    telefone: ['Telefone', [[520, 0, 0.4, 1], [660, 0.25, 0.4, 1], [520, 0.7, 0.4, 1], [660, 0.95, 0.4, 1]]],
    chamada: ['Chamada', [[425, 0, 0.9, 0.6]]],
    marimba: ['Marimba', [[523, 0, 0.3, 1], [659, 0.14, 0.3, 1], [784, 0.28, 0.3, 1], [1047, 0.42, 0.45, 1]]],
    sino: ['Sino', [[880, 0, 1.1, 0.8], [1760, 0, 0.7, 0.3], [2640, 0, 0.4, 0.15]]],
    sobe: ['Subindo', [[440, 0, 0.16, 0.8], [660, 0.1, 0.24, 0.8]]],
    desce: ['Descendo', [[520, 0, 0.16, 0.8], [330, 0.11, 0.28, 0.8]]],
    brilho: ['Brilho', [[784, 0, 0.18, 0.6], [988, 0.08, 0.18, 0.6], [1319, 0.16, 0.35, 0.6]]],
    cristal: ['Cristal', [[1568, 0, 0.12, 0.35, 'triangle'], [2349, 0.05, 0.22, 0.28]]],
    gota: ['Gota', [[620, 0, 0.13, 0.9, 'sine', 1150], [930, 0.12, 0.2, 0.5]]],
    sopro: ['Sopro', [[380, 0, 0.12, 0.5, 'sine', 760]]],
    clique: ['Clique', [[1500, 0, 0.035, 0.35, 'triangle', 900]]],
    tique: ['Tique', [[880, 0, 0.06, 0.5, 'triangle'], [1100, 0.05, 0.08, 0.4, 'triangle']]],
    conquista: ['Conquista', [[523, 0, 0.14, 0.7, 'triangle'], [659, 0.1, 0.14, 0.7, 'triangle'], [784, 0.2, 0.14, 0.7, 'triangle'], [1047, 0.32, 0.65, 0.8, 'triangle'], [1319, 0.32, 0.65, 0.4], [2093, 0.5, 0.4, 0.22], [2637, 0.6, 0.5, 0.18]]],
    madeira: ['Madeira', [[300, 0, 0.07, 0.9, 'triangle', 180]]],
    retro: ['Retrô', [[440, 0, 0.08, 0.25, 'square'], [880, 0.08, 0.12, 0.25, 'square']]],
  };
  // Toques de cada época, só pra ligação e mensagem. Entram no lugar do padrão: quem escolheu um toque continua com ele.
  const SEASONAL = {
    natal: { // Jingle Bells e sininhos
      ring: [[659, 0, 0.22, 0.9], [659, 0.25, 0.22, 0.9], [659, 0.5, 0.42, 0.9], [659, 1, 0.22, 0.9], [659, 1.25, 0.22, 0.9], [659, 1.5, 0.42, 0.9], [659, 2, 0.22, 0.9], [784, 2.25, 0.22, 0.9], [523, 2.5, 0.3, 0.9], [587, 2.85, 0.14, 0.9], [659, 3, 0.7, 0.9], [2637, 0, 0.1, 0.15], [2637, 0.5, 0.1, 0.15], [2637, 1, 0.1, 0.15], [2637, 1.5, 0.1, 0.15], [2637, 2, 0.1, 0.15], [2637, 2.5, 0.1, 0.15], [2637, 3, 0.1, 0.15]],
      calling: [[1319, 0, 0.5, 0.4], [1568, 0.3, 0.6, 0.35]],
      join: [[1047, 0, 0.2, 0.6], [1319, 0.1, 0.2, 0.6], [1568, 0.2, 0.45, 0.6]],
      leave: [[1568, 0, 0.2, 0.5], [1319, 0.1, 0.2, 0.5], [1047, 0.2, 0.45, 0.5]],
      msg: [[2093, 0, 0.12, 0.5], [2093, 0.13, 0.12, 0.5], [2637, 0.26, 0.4, 0.5]],
      sent: [[1568, 0, 0.09, 0.35], [2093, 0.07, 0.2, 0.35]],
    },
    anonovo: { // Auld Lang Syne, rojão e estouro
      ring: [[392, 0, 0.3, 0.9], [523, 0.35, 0.45, 0.9], [523, 0.85, 0.15, 0.9], [523, 1.05, 0.3, 0.9], [659, 1.4, 0.3, 0.9], [587, 1.75, 0.45, 0.9], [523, 2.25, 0.15, 0.9], [587, 2.45, 0.3, 0.9], [659, 2.8, 0.7, 0.9]],
      calling: [[523, 0, 0.35, 0.5], [784, 0.3, 0.6, 0.45]],
      join: [[300, 0, 0.35, 0.5, 'sine', 1800], [2093, 0.36, 0.3, 0.4], [2637, 0.42, 0.35, 0.3]],
      leave: [[1800, 0, 0.4, 0.45, 'sine', 260]],
      msg: [[500, 0, 0.16, 0.6, 'sine', 1900], [2349, 0.17, 0.25, 0.4], [2794, 0.22, 0.3, 0.3]],
      sent: [[260, 0, 0.05, 0.9, 'triangle', 1100], [1568, 0.06, 0.12, 0.25]],
    },
    carnaval: { // surdo, tamborim e apito
      ring: [[95, 0, 0.3, 1.4, 'sine', 60], [880, 0, 0.05, 0.5, 'triangle'], [880, 0.2, 0.05, 0.5, 'triangle'], [880, 0.3, 0.05, 0.5, 'triangle'], [130, 0.5, 0.3, 1.4, 'sine', 80], [880, 0.5, 0.05, 0.5, 'triangle'], [880, 0.7, 0.05, 0.5, 'triangle'], [880, 0.9, 0.05, 0.5, 'triangle'], [95, 1, 0.3, 1.4, 'sine', 60], [880, 1.1, 0.05, 0.5, 'triangle'], [880, 1.3, 0.05, 0.5, 'triangle'], [130, 1.5, 0.3, 1.4, 'sine', 80], [2100, 1.5, 0.12, 0.35], [2100, 1.7, 0.12, 0.35], [2350, 1.9, 0.35, 0.35]],
      calling: [[95, 0, 0.3, 1.2, 'sine', 60], [880, 0.25, 0.05, 0.4, 'triangle'], [130, 0.5, 0.3, 1.2, 'sine', 80]],
      join: [[2100, 0, 0.1, 0.35], [2350, 0.13, 0.25, 0.35]],
      leave: [[2350, 0, 0.1, 0.35], [1750, 0.13, 0.3, 0.35]],
      msg: [[880, 0, 0.05, 0.7, 'triangle'], [880, 0.1, 0.05, 0.5, 'triangle'], [1175, 0.2, 0.07, 0.8, 'triangle']],
      sent: [[1175, 0, 0.05, 0.5, 'triangle'], [880, 0.07, 0.05, 0.4, 'triangle']],
    },
    tiradentes: { // sinos de Minas
      ring: [[587, 0, 1.4, 0.8], [1174, 0, 0.9, 0.3], [1762, 0, 0.5, 0.15], [440, 0.9, 1.5, 0.8], [880, 0.9, 0.9, 0.3], [587, 1.8, 1.4, 0.8], [1174, 1.8, 0.9, 0.3]],
      calling: [[440, 0, 1.3, 0.5], [880, 0, 0.8, 0.2]],
      join: [[587, 0, 0.5, 0.7], [880, 0.16, 0.7, 0.6]],
      leave: [[880, 0, 0.5, 0.6], [587, 0.16, 0.7, 0.7]],
      msg: [[1174, 0, 0.8, 0.6], [2348, 0, 0.4, 0.2]],
      sent: [[1762, 0, 0.3, 0.35]],
    },
    junina: { // sanfona e triângulo de forró
      ring: [[392, 0, 0.18, 0.7, 'triangle'], [523, 0.2, 0.18, 0.7, 'triangle'], [659, 0.4, 0.18, 0.7, 'triangle'], [784, 0.6, 0.36, 0.8, 'triangle'], [659, 1, 0.18, 0.7, 'triangle'], [698, 1.2, 0.18, 0.7, 'triangle'], [587, 1.4, 0.18, 0.7, 'triangle'], [523, 1.6, 0.5, 0.8, 'triangle'], [3136, 0, 0.05, 0.16], [3136, 0.2, 0.05, 0.1], [3136, 0.4, 0.05, 0.1], [3136, 0.6, 0.12, 0.16], [3136, 1, 0.05, 0.16], [3136, 1.2, 0.05, 0.1], [3136, 1.4, 0.05, 0.1], [3136, 1.6, 0.12, 0.16]],
      calling: [[523, 0, 0.4, 0.45, 'triangle'], [659, 0, 0.4, 0.35, 'triangle'], [3136, 0.5, 0.1, 0.12]],
      join: [[523, 0, 0.12, 0.6, 'triangle'], [659, 0.1, 0.12, 0.6, 'triangle'], [784, 0.2, 0.3, 0.6, 'triangle']],
      leave: [[784, 0, 0.12, 0.5, 'triangle'], [659, 0.1, 0.12, 0.5, 'triangle'], [523, 0.2, 0.3, 0.5, 'triangle']],
      msg: [[784, 0, 0.1, 0.6, 'triangle'], [659, 0.1, 0.1, 0.6, 'triangle'], [784, 0.2, 0.22, 0.6, 'triangle']],
      sent: [[3136, 0, 0.05, 0.22], [3136, 0.08, 0.09, 0.15]],
    },
    patria: { // fanfarra e caixa de desfile
      ring: [[392, 0, 0.14, 0.8, 'triangle'], [392, 0.16, 0.14, 0.8, 'triangle'], [523, 0.32, 0.4, 0.9, 'triangle'], [659, 0.76, 0.14, 0.8, 'triangle'], [523, 0.92, 0.14, 0.8, 'triangle'], [659, 1.08, 0.14, 0.8, 'triangle'], [784, 1.24, 0.75, 0.9, 'triangle'], [180, 0, 0.05, 0.9, 'triangle', 110], [180, 0.32, 0.05, 0.9, 'triangle', 110], [180, 0.76, 0.05, 0.9, 'triangle', 110], [180, 1.24, 0.05, 0.9, 'triangle', 110]],
      calling: [[392, 0, 0.3, 0.5, 'triangle'], [523, 0.32, 0.55, 0.5, 'triangle']],
      join: [[523, 0, 0.12, 0.7, 'triangle'], [659, 0.12, 0.12, 0.7, 'triangle'], [784, 0.24, 0.3, 0.7, 'triangle']],
      leave: [[784, 0, 0.12, 0.6, 'triangle'], [659, 0.12, 0.12, 0.6, 'triangle'], [523, 0.24, 0.3, 0.6, 'triangle']],
      msg: [[523, 0, 0.1, 0.8, 'triangle'], [784, 0.11, 0.28, 0.8, 'triangle']],
      sent: [[180, 0, 0.05, 1, 'triangle', 110], [180, 0.08, 0.05, 0.7, 'triangle', 110]],
    },
    halloween: { // caixinha de música assombrada
      ring: [[440, 0, 0.35, 0.8], [659, 0.3, 0.35, 0.8], [622, 0.6, 0.35, 0.8], [523, 0.9, 0.35, 0.8], [494, 1.2, 0.35, 0.8], [622, 1.5, 0.35, 0.8], [440, 1.8, 0.9, 0.8], [110, 0, 2.6, 0.7, 'triangle', 104]],
      calling: [[311, 0, 0.9, 0.5, 'sine', 440]],
      join: [[330, 0, 0.45, 0.6, 'sine', 700], [698, 0.4, 0.3, 0.4, 'sine', 660]],
      leave: [[700, 0, 0.6, 0.6, 'sine', 180]],
      msg: [[622, 0, 0.18, 0.7], [440, 0.15, 0.4, 0.7]],
      sent: [[700, 0, 0.18, 0.4, 'sine', 330]],
    },
    finados: { // baixo e calmo
      ring: [[330, 0, 1.2, 0.5], [415, 0.6, 1.2, 0.45], [494, 1.2, 1.6, 0.45]],
      calling: [[330, 0, 1.3, 0.35]],
      join: [[330, 0, 0.6, 0.4], [494, 0.22, 0.8, 0.35]],
      leave: [[494, 0, 0.6, 0.35], [330, 0.22, 0.8, 0.4]],
      msg: [[494, 0, 0.9, 0.45]],
      sent: [[415, 0, 0.45, 0.28]],
    },
  };
  let ctx = null;
  const own = {}; // evento -> áudio da pessoa já aberto
  const playing = {}; // evento -> parar

  const all = () => S.cfg.sounds || {};
  const volume = () => (Number.isFinite(all().volume) ? all().volume : 60);
  const seasonal = (id) => (SEASONAL[S.season] || {})[id];
  /** `tone` 'season': o toque da época, enquanto a pessoa não escolheu nenhum. */
  const opt = (id) => {
    const mine = all()[id] || {};
    return { on: true, file: '', ...mine, tone: mine.tone || (seasonal(id) ? 'season' : EVENTS[id].tone) };
  };
  const quiet = () => S.cfg.notify === false || (S.me && S.me.presence === 'dnd');
  const enabled = (id) => !!S && all().on !== false && opt(id).on && !(EVENTS[id].incoming && quiet());

  async function fileOf(id) {
    if (own[id]) return own[id];
    const bytes = await bz.soundRead(id);
    return bytes && (own[id] = await ctx.decodeAudioData(new Uint8Array(bytes).buffer));
  }
  function synth(notes, out) {
    const t0 = ctx.currentTime + 0.01;
    for (const [freq, at, dur, vol, wave, to] of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = wave || 'sine';
      o.frequency.setValueAtTime(freq, t0 + at);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(vol * 0.3, t0 + at + Math.min(0.015, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + at + dur);
      o.connect(g).connect(out);
      o.start(t0 + at);
      o.stop(t0 + at + dur + 0.02);
    }
  }
  /** Saída no volume escolhido. */
  function speaker() {
    ctx ||= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const out = ctx.createGain();
    out.gain.value = (volume() / 100) ** 1.5 * 1.6;
    out.connect(ctx.destination);
    return out;
  }
  let crunch = null; // chiado com grãos, de neve sendo raspada
  /** Pazada na neve: a pá entra raspando, e a neve cai fofa do lado. */
  function shovel() {
    if (!S || all().on === false) return false;
    const out = speaker();
    if (!crunch) {
      crunch = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = crunch.getChannelData(0);
      let grain = 1;
      for (let i = 0; i < d.length; i++) {
        if (i % 130 === 0) grain = Math.random() ** 2.2; // cada grão tem a sua força
        d[i] = (Math.random() * 2 - 1) * (0.2 + grain);
      }
    }
    const t0 = ctx.currentTime + 0.01;
    // [filtro, frequência, frequência final, início, duração, volume]
    const parts = [['bandpass', 900, 3000, 0, 0.3, 0.75], ['highpass', 4200, 5200, 0.03, 0.24, 0.14], ['lowpass', 620, 240, 0.44, 0.24, 0.8]];
    for (const [type, from, to, at, dur, vol] of parts) {
      const src = Object.assign(ctx.createBufferSource(), { buffer: crunch });
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      f.type = type;
      f.frequency.setValueAtTime(from, t0 + at);
      f.frequency.exponentialRampToValueAtTime(to, t0 + at + dur);
      g.gain.setValueAtTime(0.0008, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + at + dur);
      src.connect(f).connect(g).connect(out);
      src.start(t0 + at, Math.random() * 0.6, dur + 0.02);
      if (at > 0.1) src.onended = () => out.disconnect(); // a última parte
    }
    return true;
  }
  /** Toca e devolve como parar. `loop`: repete até parar. */
  function start(id, loop) {
    if (playing[id]) playing[id]();
    const out = speaker();
    const o = opt(id);
    let timer = null;
    let src = null;
    let dead = false;
    const stop = () => {
      dead = true;
      clearInterval(timer);
      out.disconnect();
      if (src) src.stop();
      if (playing[id] === stop) delete playing[id];
    };
    playing[id] = stop;
    const ready = () => {
      const notes = o.tone === 'season' ? seasonal(id) : (TONES[o.tone] || TONES.gota)[1];
      synth(notes, out);
      const long = Math.max(...notes.map(([, at, dur]) => at + dur)) * 1000 + 600; // melodia comprida não atropela a si mesma
      if (loop) timer = setInterval(() => synth(notes, out), Math.max(EVENTS[id].loop || 2000, long));
    };
    if (o.tone !== 'file') ready();
    else fileOf(id).then((buffer) => {
      if (dead) return;
      if (!buffer) { o.tone = EVENTS[id].tone; return ready(); } // o arquivo sumiu: volta pro padrão
      src = Object.assign(ctx.createBufferSource(), { buffer, loop: !!loop });
      src.connect(out);
      src.start();
    }).catch(() => { if (!dead) { o.tone = EVENTS[id].tone; ready(); } });
    return stop;
  }
  const play = (id) => { if (enabled(id)) start(id); };
  const loop = (id) => (enabled(id) ? start(id, true) : () => {});

  // ---------- Ajustes, Sons ----------
  const box = $('#sounds') || document.createElement('div'); // o site de criar conta não tem Ajustes
  async function save(change) {
    S.cfg.sounds = { ...all(), ...change };
    render();
    S = await bz.saveConfig({ sounds: S.cfg.sounds });
    saveChip('Salvo');
  }
  const set = (id, change) => save({ [id]: { ...(all()[id] || {}), ...change } });
  function render() {
    if (!S) return;
    const off = all().on === false;
    box.innerHTML = `<label class="inline sw-row"><input type="checkbox" class="sw" data-all ${off ? '' : 'checked'} /> <span>Sons do Bismuto<small>desligado, nada toca, nem ligação</small></span></label>
      <label class="snd-vol">Volume <input type="range" min="0" max="100" value="${volume()}" data-vol ${off ? 'disabled' : ''} /><b>${volume()}%</b></label>
      <div class="snds">${Object.entries(EVENTS).map(([id, ev]) => {
    const o = opt(id);
    const dis = off || !o.on ? 'disabled' : '';
    return `<div class="snd" data-snd="${id}"><label class="inline sw-row"><input type="checkbox" class="sw" data-on ${o.on ? 'checked' : ''} ${off ? 'disabled' : ''} /> <span>${ev.label}<small>${o.tone === 'file' ? `arquivo: ${esc(o.file)}` : ev.hint || ''}</small></span></label>
        <select data-tone aria-label="Toque de ${ev.label}" ${dis}>${seasonal(id) ? `<option value="season" ${o.tone === 'season' ? 'selected' : ''}>${BzThemes.SEASONS.find((s) => s.art === S.season).name} (da época)</option>` : ''}${Object.entries(TONES).map(([k, [n]]) => `<option value="${k}" ${o.tone === k ? 'selected' : ''}>${n}${k === ev.tone ? ' (padrão)' : ''}</option>`).join('')}<option value="file" ${o.tone === 'file' ? 'selected' : ''}>Meu arquivo</option></select>
        <button type="button" class="ch-ib" data-try title="Ouvir" aria-label="Ouvir ${ev.label}" ${dis}><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg></button></div>`;
  }).join('')}</div><input type="file" accept="audio/*" hidden data-file />`;
  }
  // este pedaço salva sozinho: não deixa o formulário inteiro salvar junto
  for (const ev of ['change', 'input']) box.addEventListener(ev, (e) => e.stopPropagation());
  box.addEventListener('input', (e) => { if (e.target.matches('[data-vol]')) e.target.nextElementSibling.textContent = e.target.value + '%'; });
  let fileFor = null;
  box.addEventListener('change', async (e) => {
    const t = e.target;
    const id = t.closest('[data-snd]')?.dataset.snd;
    if (t.matches('[data-all]')) return save({ on: t.checked });
    if (t.matches('[data-vol]')) { await save({ volume: Number(t.value) }); return void start('msg'); }
    if (t.matches('[data-on]')) return set(id, { on: t.checked });
    if (t.matches('[data-tone]')) {
      if (t.value === 'file') {
        fileFor = id;
        t.value = opt(id).tone; // só muda depois de escolher o arquivo
        return $('[data-file]', box).click();
      }
      // o padrão não fica gravado: assim o toque da época entra quando chegar a hora
      await set(id, { tone: t.value === 'season' || (t.value === EVENTS[id].tone && !seasonal(id)) ? '' : t.value });
      return void start(id);
    }
    if (t.matches('[data-file]') && t.files[0]) { useFile(fileFor, t.files[0]); t.value = ''; }
  });
  async function useFile(id, file) {
    if (file.size > 5 * 1024 * 1024) return saveChip('O som pode ter até 5 MB', 'err', 4000);
    const bytes = await file.arrayBuffer();
    ctx ||= new AudioContext();
    try { await ctx.decodeAudioData(bytes.slice(0)); } catch { return saveChip('Não consegui abrir esse áudio', 'err', 4000); }
    if (!(await bz.soundWrite(id, new Uint8Array(bytes)))) return saveChip('Não consegui guardar esse som', 'err', 4000);
    delete own[id];
    await set(id, { tone: 'file', file: file.name });
    start(id);
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-try]');
    if (!b) return;
    const id = b.closest('[data-snd]').dataset.snd;
    if (playing[id]) playing[id](); else start(id);
  });

  return { play, loop, shovel, enabled, render, useFile, EVENTS, SEASONAL, toneOf: (id) => opt(id).tone, get playing() { return Object.keys(playing); } };
})();
