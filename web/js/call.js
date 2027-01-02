/*
 * Chamada de voz, câmera e tela. Cada aparelho liga direto em cada um dos outros (WebRTC, cifrado com DTLS-SRTP).
 * A combinação da ligação passa pelas conversas já cifrada e assinada, então nem o servidor consegue entrar no meio.
 * O STUN da Cloudflare ajuda cada um a descobrir o próprio endereço; o TURN, se estiver configurado, leva o que não consegue
 * passar direto (e continua sem conseguir abrir).
 */
window.BzCall = (() => {
  const Chat = BzChat;
  const IC = {
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    micOff: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 3l16 18"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="12" height="12" rx="2.5"/><path d="M15 10.5l6-3.5v10l-6-3.5"/></svg>',
    screen: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 13V8M9.5 10L12 7.5l2.5 2.5"/></svg>',
    leave: '<svg viewBox="0 0 24 24"><path d="M3 14c5-5 13-5 18 0l-2.5 3-4-1.5V13a10 10 0 0 0-5 0v2.5L5.5 17z"/></svg>',
    deaf: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
    deafOn: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M4 3l16 18"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-8 8H4l1.8-3.2A8 8 0 1 1 21 12z"/></svg>',
    back: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 9l-5 5M10 10v4h4"/></svg>',
    pop: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
    fx: '<svg viewBox="0 0 24 24"><circle cx="10.500" cy="13" r="8"/><path d="M7 15a4 4 0 0 0 7 0M8 11h.01M13 11h.01M19 2.500v5M16.500 5h5"/></svg>',
    full: '<svg viewBox="0 0 24 24"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>',
    unfull: '<svg viewBox="0 0 24 24"><path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/></svg>',
    cfg: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>',
  };
  const LABEL = { mic: ['Ligar microfone', 'Desligar microfone'], cam: ['Ligar câmera', 'Desligar câmera'], screen: ['Compartilhar a tela', 'Parar de compartilhar'], deaf: ['Desligar o som da chamada', 'Voltar a ouvir'], fx: ['Reações e sons', 'Fechar reações e sons'] };

  let call = null; // { conv, t0, peers: Map(dev -> Peer), mic, cam, screen, muted }
  let joining = false;
  let early = []; // sinais de quem ainda não apareceu na minha lista: chegam antes da resposta de "entrei"
  let tall = false; // chamada ocupando a conversa inteira
  let focus = null; // janela em destaque: null = automático, '' = todas iguais
  let pop = null; // janela separada
  let ice = { iceServers: [] };
  let calling = null; // toque de "chamando"
  const tiles = new Map(); // "pessoa:cam|scr" -> elemento
  const seen = new Set(); // chamadas que já tocaram ou foram recusadas
  let ringing = null; // { conv, id, stop }

  const box = $('#call');
  // guardados aqui: na janela separada eles saem deste documento e o $ não acha mais
  const el = Object.fromEntries(['clTitle', 'clInfo', 'clSize', 'clPop', 'clFull', 'clGrid', 'clBar', 'clMsg', 'clLock', 'clTray'].map((id) => [id, $('#' + id)]));
  const dialogs = [$('#swal'), BzDevices.dlg];
  let vols = {};
  try { vols = JSON.parse(localStorage.getItem('bz.callVol')) || {}; } catch {}
  const castVol = (dev) => dev + ':scr';
  const fxVol = (dev) => dev + ':fx'; // os sons da mesa que ela toca
  const volOf = (key) => vols[key] ?? 1;
  /** Os volumes que a pessoa mudou, pros Ajustes. A chave é a pessoa, ou a tela dela. */
  const volumes = {
    list: () => Object.entries(vols).filter(([, v]) => v !== 1).map(([key, vol]) => { const [dev, kind = ''] = key.split(':'); return { key, vol, kind, name: Chat.nameOf(dev) }; }),
    set(key, vol) {
      vols[key] = vol;
      localStorage.setItem('bz.callVol', JSON.stringify(vols));
      const [dev, kind] = key.split(':');
      const p = call && call.peers.get(dev);
      if (p && kind !== 'fx') BzDevices.output(kind ? p.cast : p.audio, vol);
      // quadradinho, janela da transmissão e Ajustes mostram o mesmo valor
      for (const t of [box, cast && cast.w.document.body]) for (const x of t ? t.querySelectorAll('input[data-vol]') : []) if (x.dataset.vol === key && Number(x.value) !== Math.round(vol * 100)) x.value = vol * 100;
      mixText();
    },
    clear() { for (const k of Object.keys(vols)) volumes.set(k, 1); },
  };
  const micOn = () => !!call.mic && !call.muted && !call.deaf;
  let msgTimer = null;
  /** Aviso rápido: dentro da chamada quando ela está em outra janela ou em tela cheia. */
  function note(text, kind = '', ms = 4000) {
    if (!call || !(pop || isFull())) return saveChip(text, kind, ms);
    el.clMsg.textContent = text;
    el.clMsg.className = 'cl-msg ' + kind;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.clMsg.classList.add('hidden'), ms);
  }
  const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const status = () => ({ mic: micOn(), deaf: !!call.deaf, cam: call.cam ? call.cam.id : null, scr: call.screen ? call.screen.id : null });

  // ---------- ligação com cada pessoa ----------
  class Peer {
    constructor(dev, sid) {
      Object.assign(this, { dev, sid, st: { mic: true, cam: null, scr: null }, streams: new Map(), senders: new Map(), queue: Promise.resolve(), work: Promise.resolve() });
      this.polite = Chat.sid < sid; // se os dois oferecerem ao mesmo tempo, este cede
      const pc = (this.pc = new RTCPeerConnection({ iceServers: ice.iceServers, bundlePolicy: 'max-bundle' }));
      this.audio = new Audio();
      this.audio.autoplay = true;
      BzDevices.output(this.audio, vols[dev] ?? 1);
      this.audio.muted = !!call.deaf;
      this.cast = new Audio(); // o som da tela que a pessoa mostra, com volume só dele
      this.cast.autoplay = true;
      BzDevices.output(this.cast, vols[castVol(dev)] ?? 1);
      this.cast.muted = !!call.deaf;
      this.dc = pc.createDataChannel('bz'); // leva as reações e garante a ligação mesmo se ninguém tiver microfone
      pc.ondatachannel = (e) => { e.channel.onmessage = (m) => heard(this, m.data); };
      // Só um lado abre a conversa. Se os dois oferecem juntos, quem cede desfaz a oferta no meio da procura de caminhos,
      // e o Chromium às vezes não procura mais: os dois ficavam em "conectando" pra sempre.
      this.wait = this.polite;
      pc.onnegotiationneeded = () => this.wait || this.offer();
      this.guard = setInterval(() => {
        if (pc.connectionState !== 'new') return clearInterval(this.guard);
        if (pc.signalingState === 'have-remote-offer') return;
        this.wait = false;
        pc.restartIce();
        this.offer();
      }, this.polite ? 8000 : 5000);
      pc.onicecandidate = (e) => e.candidate && this.send({ k: 'ice', ice: e.candidate.toJSON() });
      pc.ontrack = (e) => {
        const s = e.streams[0];
        if (!s) return;
        if (e.track.kind === 'audio') (s.id === this.st.scr ? this.cast : this.audio).srcObject = s;
        else this.streams.set(s.id, s);
        render();
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') this.stuck = false;
        if (pc.connectionState === 'failed') {
          if (!this.stuck) note(`Não consegui ligar direto com ${Chat.nameOf(dev)}. A internet de um de vocês está bloqueando. Tente em outra rede${ice.turn ? '' : ' ou peça pra quem administra ligar o TURN'}`, 'err', 9000);
          this.stuck = true; // continua tentando, mas a pessoa já sabe por quê
          pc.restartIce();
        }
        render();
      };
      for (const s of [call.mic && call.mic.stream, call.cam, call.screen]) if (s) this.add(s);
    }
    /** Sinais saem na ordem: a chave e a assinatura são por mensagem, e a rede não garante ordem entre pedidos. */
    send(data) {
      const conv = call && call.conv;
      this.queue = this.queue.then(() => !this.closed && Chat.op('signal', conv, this.dev, { ...data, from: Chat.sid, to: this.sid })).catch((e) => console.warn('[chamada] sinal não enviado:', e.message));
    }
    async offer() {
      try {
        this.making = true;
        await this.pc.setLocalDescription();
        this.send({ k: 'desc', desc: this.pc.localDescription.toJSON(), st: status() });
      } catch (e) { if (!this.closed) console.warn('[chamada]', e.message); } finally { this.making = false; }
    }
    /** Um sinal por vez. */
    receive(data) { this.work = this.work.then(() => this.handle(data)).catch((e) => { if (!this.closed) console.warn('[chamada]', e.message); }); }
    async handle(d) {
      const pc = this.pc;
      if (this.closed) return;
      if (d.st) { this.st = d.st; if (!d.st.scr) this.cast.srcObject = null; render(); }
      if (d.k === 'desc') {
        const clash = d.desc.type === 'offer' && (this.making || pc.signalingState !== 'stable');
        this.ignore = !this.polite && clash;
        if (this.ignore) return;
        this.wait = false;
        await pc.setRemoteDescription(d.desc);
        if (d.desc.type === 'offer') {
          await pc.setLocalDescription();
          this.send({ k: 'desc', desc: pc.localDescription.toJSON(), st: status() });
        }
      } else if (d.k === 'ice') {
        try { await pc.addIceCandidate(d.ice); } catch (e) { if (!this.ignore) throw e; }
      }
    }
    add(stream) {
      for (const t of stream.getTracks()) {
        const s = this.pc.addTrack(t, stream);
        this.senders.set(t, s);
        this.limit(t, s);
      }
    }
    /** O vídeo sai uma vez pra cada pessoa: o limite é do total, senão cada um que entra pesa mais e derruba a internet de quem mostra. */
    limit(t, s) {
      const scr = !!call.screen && call.screen.getTracks().includes(t);
      if (t.kind === 'audio' && !scr) return; // a voz fica livre
      const n = Math.max(1, call.peers.size + (call.peers.has(this.dev) ? 0 : 1));
      const max = t.kind === 'audio' ? 128e3 : scr ? Math.max(6e5, Math.min(4e6, 6e6 / n)) : Math.max(2e5, Math.min(1.5e6, 3e6 / n)); // a tela precisa de letra nítida
      const p = s.getParameters();
      if (!p.encodings || !p.encodings[0] || p.encodings[0].maxBitrate === Math.round(max)) return;
      p.encodings[0].maxBitrate = Math.round(max);
      s.setParameters(p).catch(() => {});
    }
    drop(stream) {
      for (const t of stream.getTracks()) {
        const s = this.senders.get(t);
        if (s) this.pc.removeTrack(s);
        this.senders.delete(t);
      }
    }
    close() {
      this.closed = true;
      clearInterval(this.guard);
      this.pc.close();
      this.audio.srcObject = this.cast.srcObject = null;
    }
  }
  const everyone = (fn) => { if (call) for (const p of call.peers.values()) fn(p); };
  const share4all = () => everyone((p) => p.senders.forEach((s, t) => p.limit(t, s))); // entrou ou saiu gente: divide de novo
  const tell = () => { everyone((p) => p.send({ k: 'st', st: status() })); render(); };

  // ---------- reações e sons ----------
  // Vão direto de um aparelho pro outro, no canal cifrado da própria chamada. Quem recebe só aceita o que conhece.
  let tray = false; // mesa aberta
  let drawn = '';
  let lastFx = 0;
  const mayPlay = (dev) => { const c = Chat.conv(call.conv); return !!c && Chat.can(c, 'fx', dev); };
  const stickerOf = (id) => (Chat.conv(call.conv)?.stickers || []).find((x) => x.id === id);
  /** Mostra em cima de quem mandou: k 'e' emoji, 's' som, 't' sticker do grupo. */
  function show(dev, k, v) {
    const t = tiles.get(`${dev}:cam`);
    const at = t && t.offsetWidth ? t : el.clGrid;
    if (at.querySelectorAll('.cl-fly').length > 24) return;
    const f = document.createElement('span');
    f.className = 'cl-fly ' + k;
    f.style.setProperty('--x', `${Math.round(12 + Math.random() * 62)}%`);
    f.style.setProperty('--r', `${Math.round(Math.random() * 36 - 18)}deg`);
    if (k === 'e') f.textContent = v;
    else if (k === 't') f.append(Object.assign(document.createElement('img'), { src: Chat.fileUrl(v), alt: stickerOf(v).name || 'Sticker' }));
    else f.innerHTML = `${BzFx.SOUNDS[v][1]}<span>${at === t ? '' : esc(dev === Chat.me ? 'Você: ' : Chat.nameOf(dev) + ': ')}${BzFx.SOUNDS[v][0]}</span>`;
    at.append(f);
    setTimeout(() => f.remove(), 2800);
    if (k === 's' && !call.deaf) BzFx.play(v, dev === Chat.me ? 1 : volOf(fxVol(dev)));
  }
  const known = (dev, k, v) => (k === 'e' ? BzFx.EMOJIS.includes(v) : k === 's' ? Object.hasOwn(BzFx.SOUNDS, v) && mayPlay(dev) : k === 't' && !!stickerOf(v));
  function heard(p, raw) {
    if (!call || p.closed || typeof raw !== 'string' || raw.length > 200) return;
    let d;
    try { d = JSON.parse(raw); } catch { return; }
    if (!d || typeof d.v !== 'string' || !known(p.dev, d.k, d.v)) return;
    const now = Date.now();
    const slot = d.k === 's' ? 'fxAt' : 'rxAt';
    if (now - (p[slot] || 0) < (d.k === 's' ? 500 : 60)) return; // ninguém enche a chamada
    p[slot] = now;
    show(p.dev, d.k, d.v);
  }
  function react(k, v) {
    if (!call || !known(Chat.me, k, v)) return;
    const wait = k === 's' ? 800 : 90;
    if (Date.now() - lastFx < wait) return;
    lastFx = Date.now();
    show(Chat.me, k, v);
    everyone((p) => { if (p.dc.readyState === 'open') p.dc.send(JSON.stringify({ k, v })); });
  }
  function drawTray() {
    el.clTray.classList.toggle('hidden', !tray);
    if (!tray) return;
    const own = Chat.conv(call.conv).stickers || [];
    const html = `<div class="ct-e">${BzFx.EMOJIS.map((e) => `<button type="button" data-k="e" data-v="${e}" aria-label="Reagir com ${e}">${e}</button>`).join('')}</div>
      ${fxRow()}
      ${own.length ? `<div class="ct-t">${own.map((x) => `<button type="button" data-k="t" data-v="${esc(x.id)}" title="${esc(x.name || 'Sticker')}" aria-label="Mandar o sticker ${esc(x.name)}"><img src="${esc(Chat.fileUrl(x.id))}" alt="" /></button>`).join('')}</div>` : ''}
      ${mayPlay(Chat.me) ? `<div class="ct-s">${Object.entries(BzFx.SOUNDS).map(([id, [name, icon]]) => `<button type="button" data-k="s" data-v="${id}">${icon}<span>${name}</span></button>`).join('')}</div>` : '<p>Só os administradores tocam sons nas chamadas deste grupo</p>'}`;
    if (html !== drawn && !$('[data-fxvol]:is(:active, :focus)', el.clTray)) el.clTray.innerHTML = drawn = html;
  }
  /** O volume geral dos sons da mesa, só pra mim. */
  const fxRow = () => `<label class="cl-row"><span>${I.sound}Volume dos sons</span><input type="range" min="0" max="100" value="${BzFx.volume()}" data-fxvol /><b>${BzFx.volume()}%</b></label>`;
  box.addEventListener('input', (e) => {
    if (!e.target.matches('[data-fxvol]')) return;
    BzFx.setVolume(Number(e.target.value));
    for (const x of box.querySelectorAll('[data-fxvol]')) { x.value = e.target.value; x.nextElementSibling.textContent = e.target.value + '%'; }
  });
  box.addEventListener('change', (e) => { if (e.target.matches('[data-fxvol]') && !(call && call.deaf)) BzFx.play('acertou'); }); // pra ouvir como ficou
  el.clTray.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) react(b.dataset.k, b.dataset.v); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tray) { tray = false; render(); $('[data-c=fx]', el.clBar).focus(); } });

  // ---------- entrar e sair ----------
  /** Entra na chamada da conversa. Com `cam`, já com a câmera ligada. */
  async function join(conv, { cam } = {}) {
    if (call && call.conv === conv) return pop ? pop.focus() : back2chat();
    if (joining) return;
    joining = true;
    stopRing();
    try {
      if (call) hangUp();
      let mic = null;
      try {
        mic = await BzDevices.openMic({ gate: true });
      } catch (e) {
        saveChip(e.name === 'NotFoundError' ? 'Nenhum microfone encontrado: você entra só ouvindo' : 'Sem acesso ao microfone: você entra só ouvindo', 'err', 5000);
      }
      call = { conv, t0: Date.now(), peers: new Map(), mic, cam: null, screen: null, muted: !!S.cfg.call.joinMuted, deaf: false };
      if (bz.native && bz.native.calling) bz.native.calling(true); // o celular mantém o microfone com a tela apagada
      if (mic) mic.stream.getTracks().forEach((t) => (t.enabled = !call.muted));
      tall = false;
      focus = null;
      let r;
      ice = await bz.ice();
      if (!call) return;
      try { r = await Chat.op('callJoin', conv); } catch (e) { hangUp(true); throw e; }
      if (!call) return;
      sync(r.call, true);
      BzSounds.play('join');
      if (r.call.by === Chat.me && r.call.people.length === 1) {
        if (Chat.can(Chat.conv(conv), 'post')) Chat.say(conv, 'Começou uma chamada'); // aparece como aviso no meio da conversa
        const stop = BzSounds.loop('calling');
        const t = setTimeout(() => quietCalling(), 45000);
        calling = () => { clearTimeout(t); stop(); };
      }
      if (cam && call && !call.cam) await act.cam().catch((e) => note(e.name === 'NotFoundError' ? 'Nenhuma câmera encontrada: você entrou só com a voz' : 'Sem acesso à câmera: você entrou só com a voz', 'err', 5000));
    } catch (e) {
      saveChip(e.message, 'err', 5000);
    } finally {
      joining = false;
    }
  }
  function quietCalling() {
    if (calling) calling();
    calling = null;
  }
  function hangUp(silent) {
    const c = call;
    if (!c) return;
    call = null;
    if (bz.native && bz.native.calling) bz.native.calling(false);
    tray = false;
    mixClose();
    BzFx.stop();
    early = [];
    quietCalling();
    BzSounds.play('leave');
    for (const p of c.peers.values()) p.close();
    if (c.mic) c.mic.close();
    for (const s of [c.cam, c.screen]) if (s) s.getTracks().forEach((t) => t.stop());
    if (BzDevices.dlg.open) BzDevices.dlg.close();
    if (!silent) Chat.op('callLeave', c.conv).catch(() => {});
    render();
  }
  /** Deixa as ligações iguais à lista do servidor. */
  function sync(state, first) {
    // o servidor perdeu a chamada (reiniciou, ou o túnel caiu pra todo mundo) e ela recomeçou: quem ainda está ligado direto comigo
    // tem um tempo pra voltar pra lista. Na mesma chamada, sair da lista é sair mesmo
    if (call.id && call.id !== state.id) for (const p of call.peers.values()) p.until = Date.now() + 60000;
    else if (call.id && state.n < call.n) return; // resposta atrasada: já chegou uma lista mais nova
    call.id = state.id;
    call.n = state.n;
    call.at = state.at;
    call.state = state;
    let [came, left] = [0, 0];
    const now = new Map(state.people.filter((p) => p.dev !== Chat.me).map((p) => [p.dev, p.sid]));
    for (const [dev, p] of call.peers) {
      if (now.get(dev) === p.sid) { p.until = 0; continue; }
      if (!now.has(dev) && p.until > Date.now() && p.pc.connectionState === 'connected') {
        clearTimeout(call.again);
        const c = call;
        call.again = setTimeout(() => call === c && sync(c.state), 3000);
        continue;
      }
      p.close(); call.peers.delete(dev); left++;
    }
    for (const [dev, sid] of now) {
      if (call.peers.has(dev)) continue;
      const p = new Peer(dev, sid);
      call.peers.set(dev, p);
      came++;
      for (const s of early) if (s.from === dev && s.data.from === sid) p.receive(s.data);
      early = early.filter((s) => s.from !== dev);
    }
    if (came || left) share4all();
    if (came) quietCalling();
    if (!first && (came || left)) BzSounds.play(came ? 'join' : 'leave');
    render();
  }
  /** O servidor avisou quem está na chamada de uma conversa. `live`: aconteceu agora (e não veio no carregamento). */
  function onState(conv, state, live) {
    if (ringing && ringing.conv === conv && (!state || state.id !== ringing.id || state.people.some((p) => p.dev === Chat.me))) stopRing();
    if (call && call.conv === conv && !joining) {
      const me = state && state.people.find((p) => p.dev === Chat.me);
      if (me && me.sid === Chat.sid) return sync(state);
      if (me) { hangUp(true); return saveChip('A chamada continuou no seu outro aparelho', '', 4000); }
      return rejoin();
    }
    if (state && !call && !joining) maybeRing(conv, state, live);
  }
  /** O servidor encerrou: fiquei tempo demais sem ninguém na chamada. */
  function alone(conv) {
    if (!call || call.conv !== conv) return;
    hangUp(true);
    saveChip('Encerrei a chamada: passaram 5 minutos sem mais ninguém nela', '', 7000);
  }
  // o servidor reiniciou ou a conexão com ele caiu: a voz continua direto, só precisa voltar pra lista
  let back = null;
  function rejoin(tries = 0) {
    clearTimeout(back);
    back = setTimeout(async () => {
      const c = call;
      if (!c) return;
      try { const r = await Chat.op('callJoin', c.conv); if (call === c) sync(r.call); } catch (e) {
        if (call !== c) return;
        // sem conexão ou ainda religando: tenta mais. Recusa de verdade (bloqueio, saiu do grupo, chamada cheia) encerra
        const soon = e.code === 'offline' || e.status >= 500 || (e.status === 409 && /Reconectando/.test(e.message));
        if (soon && tries < 15) return rejoin(tries + 1);
        hangUp(true);
        saveChip('Você saiu da chamada: ' + e.message, 'err', 5000);
      }
    }, tries ? 3000 : 1000);
  }
  function onSignal({ from, conv, data }) {
    if (data.to !== Chat.sid) return; // é pro meu outro aparelho
    if (data.k === 'no') { if (call && call.conv === conv) quietCalling(); return call && call.conv === conv && note(`${Chat.nameOf(from)} não pode atender agora`, 'err'); }
    if (!call || call.conv !== conv) return;
    const p = call.peers.get(from);
    if (!p || p.sid !== data.from) { early = [...early, { from, data }].slice(-300); return; }
    p.receive(data);
  }

  // ---------- microfone, câmera e tela ----------
  const act = {
    async mic() {
      if (!call.mic) {
        const c = call;
        const s = await BzDevices.openMic({ gate: true });
        if (call !== c) return s.close();
        c.mic = s;
        c.muted = c.deaf = false;
        everyone((p) => p.add(s.stream));
      } else {
        // ligar o microfone sem ouvir ninguém não faz sentido: volta o som junto
        if (call.deaf) call.deaf = call.muted = false;
        else call.muted = !call.muted;
      }
      applyAudio();
    },
    async deaf() {
      call.deaf = !call.deaf;
      applyAudio();
      if (call.deaf) BzFx.stop();
    },
    async cam() {
      if (call.cam) return stop('cam');
      const c = call;
      const s = await BzDevices.openCam();
      if (call !== c) return s.getTracks().forEach((t) => t.stop());
      share('cam', s);
    },
    async screen() {
      if (call.screen) return stop('screen');
      const c = call;
      let s;
      // o som do computador vai junto, menos o do próprio Bismuto: senão quem está na chamada se ouviria de volta
      const own = !!navigator.mediaDevices.getSupportedConstraints().restrictOwnAudio;
      const { shareSound, ownSound } = S.cfg.call; // Ajustes, Chamadas
      const hear = shareSound !== false && (own || ownSound || !bz.native);
      const audio = { restrictOwnAudio: !ownSound, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { max: 30 } }, audio: hear ? audio : false, systemAudio: hear && (own || ownSound) ? 'include' : 'exclude' }); } catch (e) {
        if (['NotAllowedError', 'AbortError'].includes(e.name)) return; // desistiu na hora de escolher a tela. No app, cancelar chega como AbortError
        throw e;
      }
      if (call !== c) return s.getTracks().forEach((t) => t.stop());
      s.getVideoTracks()[0].contentHint = 'detail';
      for (const t of s.getAudioTracks()) t.contentHint = 'music';
      share('screen', s);
      BzSounds.play('share');
    },
    cfg: () => settings(),
    fx() { tray = !tray; render(); },
    leave: () => hangUp(),
  };
  /** Ajustes no meio da chamada: tudo troca na hora, sem religar com ninguém. */
  const live = {
    mic: () => call && call.mic,
    async changed(k) {
      const c = call;
      if (!c) return;
      if (c.mic) c.mic.apply();
      if (['outId', 'outVol'].includes(k)) everyone((p) => { BzDevices.output(p.audio, vols[p.dev] ?? 1); BzDevices.output(p.cast, vols[castVol(p.dev)] ?? 1); });
      if (['micId', 'noise'].includes(k) && c.mic) await c.mic.swap();
      if (k === 'camId' && c.cam) {
        stop('cam'); // algumas câmeras não abrem duas vezes: solta a antiga antes
        const s = await BzDevices.openCam();
        if (call !== c || c.cam) return s.getTracks().forEach((t) => t.stop());
        share('cam', s);
      }
    },
  };
  const settings = () => BzDevices.open(host());
  function applyAudio() {
    if (call.mic) call.mic.stream.getTracks().forEach((t) => (t.enabled = micOn()));
    everyone((p) => (p.audio.muted = p.cast.muted = !!call.deaf));
    BzSounds.play('mic');
    tell();
  }
  function share(kind, stream) {
    call[kind] = stream;
    stream.getVideoTracks()[0].onended = () => call && call[kind] === stream && stop(kind); // tiraram a câmera ou fecharam a janela mostrada
    everyone((p) => p.add(stream));
    tell();
  }
  function stop(kind) {
    const s = call[kind];
    call[kind] = null;
    everyone((p) => p.drop(s));
    s.getTracks().forEach((t) => t.stop());
    tell();
  }
  el.clBar.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]');
    if (!b || !call) return;
    b.disabled = true;
    try {
      await act[b.dataset.c]();
    } catch (x) {
      const what = { mic: 'o microfone', cam: 'a câmera', screen: 'a tela', deaf: 'o som', cfg: 'os ajustes', fx: 'as reações' }[b.dataset.c];
      note(x.name === 'NotFoundError' ? `Não achei ${what}` : x.name === 'NotReadableError' ? `Outro programa está usando ${what}` : `Não consegui usar ${what}: ${x.message}`, 'err', 5000);
    } finally { b.disabled = false; }
  });

  // ---------- onde a chamada aparece ----------
  // Na conversa dela, em cima das mensagens. Em outra aba vira um quadradinho. Ou numa janela separada do app.
  const host = () => (pop ? pop.document : document);
  const isFull = () => box.ownerDocument.fullscreenElement === box; // só a chamada: vídeo de post em tela cheia não é com ela
  const playAll = () => box.querySelectorAll('video').forEach((v) => v.srcObject && v.play().catch(() => {}));
  function place() {
    if (!call || isFull()) return;
    const docked = !pop && currentTab === 'chat' && Chat.current === call.conv;
    const to = pop ? pop.document.body : docked ? $('.ch-main') : document.body;
    if (box.parentNode !== to) {
      to.insertBefore(box, docked ? $('#chWarn') : null);
      playAll(); // trocar de lugar pausa os vídeos
    }
    box.classList.toggle('popped', !!pop);
    box.classList.toggle('docked', docked);
    box.classList.toggle('tall', docked && tall);
    box.classList.toggle('small', !pop && !docked);
    settle();
  }
  // ---------- arrastar o quadradinho ----------
  const EDGES = ['left', 'right', 'top', 'bottom'];
  /** Põe o quadradinho onde a pessoa deixou, sem sair da tela. Guarda a distância da borda mais perto: se a janela muda de tamanho, ele vai junto. */
  function settle() {
    for (const k of EDGES) box.style[k] = '';
    const s = S.cfg.call.spot;
    if (!s || !box.classList.contains('small') || !box.offsetWidth) return;
    const z = box.currentCSSZoom || 1; // as medidas da janela vêm sem o zoom, o CSS conta com ele
    const bar = parseFloat(getComputedStyle(document.body).paddingTop) || 0; // no app, a faixa de cima
    const fit = (n, size, all, from = 0) => Math.max(from + 8, Math.min(n, all / z - size - 8)) + 'px';
    const top = s.v === 'top';
    Object.assign(box.style, { left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' });
    box.style[s.h === 'left' ? 'left' : 'right'] = fit(s.x, box.offsetWidth, document.documentElement.clientWidth);
    box.style[top ? 'top' : 'bottom'] = top ? fit(s.y, box.offsetHeight, innerHeight, bar) : Math.max(8, Math.min(s.y, innerHeight / z - box.offsetHeight - bar - 8)) + 'px';
  }
  function moveTo(left, top) { // em pixels do CSS
    const z = box.currentCSSZoom || 1;
    const right = document.documentElement.clientWidth / z - left - box.offsetWidth;
    const bottom = innerHeight / z - top - box.offsetHeight;
    S.cfg.call.spot = { h: left < right ? 'left' : 'right', x: Math.round(Math.min(left, right)), v: top < bottom ? 'top' : 'bottom', y: Math.round(Math.min(top, bottom)) };
    settle();
  }
  let drag = null; // { id, x, y, left, top, on }
  box.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary || !box.classList.contains('small') || isFull() || e.target.closest('button, input, .cl-tray, .cl-mix')) return;
    const r = box.getBoundingClientRect();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: r.left, top: r.top, on: false };
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (!drag.on) {
      if (Math.hypot(dx, dy) < 6) return; // ainda é um clique
      drag.on = true;
      box.setPointerCapture(e.pointerId);
      box.classList.add('moving');
    }
    const z = box.currentCSSZoom || 1;
    moveTo((drag.left + dx) / z, (drag.top + dy) / z);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(ev, (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { on } = drag;
    drag = null;
    box.classList.remove('moving');
    if (on) bz.saveConfig({ call: { spot: S.cfg.call.spot } });
  });
  box.addEventListener('dragstart', (e) => e.preventDefault()); // senão o navegador arrasta a foto
  window.addEventListener('resize', () => call && settle());
  function back2chat() {
    const conv = call.conv;
    if (currentTab !== 'chat' || Chat.current !== conv) go('/conversas/' + conv);
    place();
  }
  /** Tema igual ao da página. */
  function look() {
    for (const w of [pop, cast && cast.w]) if (w) BzThemes.apply(S.look, S.season, w.document.documentElement);
  }
  /**
   * Janelinha que fica por cima das outras, já com o visual daqui. No app quem põe ela por cima é o main.js; no navegador é
   * o picture-in-picture de documento, que só deixa uma por vez: a segunda abre como janela comum. `from`: onde clicaram.
   */
  const opening = new Set();
  async function openWindow(title, cls, ...rest) {
    if (opening.has(cls)) return null; // já está abrindo
    opening.add(cls);
    try { return await newWindow(title, cls, ...rest); } finally { opening.delete(cls); }
  }
  async function newWindow(title, cls, width, height, from = window) {
    let w = null;
    const pip = !bz.native && from.documentPictureInPicture;
    if (pip && !pip.window) w = await pip.requestWindow({ width, height }).catch(() => null);
    w ||= (bz.native ? window : from).open('about:blank', bz.native ? cls : '', `popup,width=${width},height=${height}`);
    if (!w) { note('Não consegui abrir a janela. Veja se o navegador bloqueou', 'err'); return null; }
    const d = w.document;
    d.title = title;
    d.documentElement.lang = 'pt-BR';
    d.documentElement.style.overflow = 'hidden'; // tudo cabe na janela: sem barras de rolagem
    BzThemes.apply(S.look, S.season, d.documentElement);
    const styled = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => new Promise((ok) => {
      const n = Object.assign(d.createElement('link'), { rel: 'stylesheet', href: l.href });
      n.onload = n.onerror = ok;
      d.head.append(n);
    }));
    d.body.className = cls + (bz.native && bz.native.popBar ? ' com-faixa' : ''); // os botões do Windows ficam dentro da página
    // a chamada só entra na janela já vestida: sem o estilo, ela aparecia desmontada por um instante
    await Promise.race([Promise.all(styled), new Promise((ok) => setTimeout(ok, 2000))]);
    return w.closed ? null : w;
  }
  async function popOut() {
    if (pop || !call) return;
    mixClose();
    if (isFull()) await box.ownerDocument.exitFullscreen();
    const w = await openWindow(`Chamada (${Chat.titleOf(Chat.conv(call.conv))})`, 'bzcall', 460, 420);
    if (!w) return;
    if (!call || pop) return w.close();
    pop = w;
    w.addEventListener('pagehide', () => { if (pop === w) popIn(); });
    look();
    render();
  }
  // ---------- só a transmissão ----------
  let cast = null; // { w, key, video }: a tela de alguém numa janela só dela. A chamada continua onde estava
  async function castOut(key, from) {
    if (cast) castIn();
    const t = tiles.get(key);
    const w = await openWindow($('.cl-nm', t).textContent.trim(), 'bzcast', 960, 560, from);
    if (!w) return;
    if (!call || cast || !tiles.has(key)) return w.close();
    const video = Object.assign(w.document.createElement('video'), { autoplay: true, muted: true, playsInline: true });
    const wide = () => (w.document.fullscreenElement ? w.document.exitFullscreen() : w.document.documentElement.requestFullscreen()).catch(() => {});
    video.ondblclick = wide;
    video.title = 'Dois cliques: tela cheia';
    w.document.body.append(video);
    if (bz.native && bz.native.popBar) w.document.body.append(Object.assign(w.document.createElement('div'), { className: 'cast-bar', textContent: w.document.title }));
    const dev = t.dataset.dev;
    if (dev !== Chat.me) w.document.body.append(volume(w.document, dev, true));
    cast = { w, key, video };
    w.addEventListener('pagehide', () => { if (cast && cast.w === w) castIn(); });
    look();
    render();
  }
  function castIn() {
    const c = cast;
    if (!c) return;
    cast = null;
    c.video.srcObject = null;
    c.w.close();
    render();
  }
  function popIn() {
    const w = pop;
    if (!w) return;
    mixClose();
    pop = null;
    for (const d of dialogs) if (d.ownerDocument !== document) { if (d.open) d.close(); document.body.append(d); }
    if (call) place(); else document.body.append(box);
    w.close();
    render();
  }
  async function toggleFull() {
    const d = box.ownerDocument;
    try { await (d.fullscreenElement ? d.exitFullscreen() : box.requestFullscreen()); } catch (e) { note('Não consegui abrir em tela cheia', 'err'); }
  }
  let idle = null;
  function wake() {
    box.classList.remove('idle');
    clearTimeout(idle);
    if (isFull()) idle = setTimeout(() => box.classList.add('idle'), 3000);
  }
  function onFull() { wake(); render(); }
  box.addEventListener('mousemove', wake);
  document.addEventListener('fullscreenchange', onFull);
  el.clSize.onclick = () => { if (box.classList.contains('small')) return back2chat(); tall = !tall; render(); };
  el.clPop.onclick = () => (pop ? popIn() : popOut());
  el.clFull.onclick = toggleFull;

  // ---------- tela da chamada ----------
  /** Barrinha de volume: a da voz ou a da transmissão de alguém. As duas valem só pra mim. */
  function volume(doc, dev, scr) {
    const k = scr ? castVol(dev) : dev;
    const l = doc.createElement('label');
    const name = scr ? `Volume da transmissão de ${Chat.nameOf(dev)}` : `Volume de ${Chat.nameOf(dev)}`;
    l.className = 'cl-vol';
    l.title = scr ? 'Volume da transmissão, só pra você' : 'Volume desta pessoa, só pra você';
    l.innerHTML = `${scr ? I.sound : ''}<input type="range" min="0" max="100" aria-label="${esc(name)}" />`;
    const r = $('input', l);
    r.dataset.vol = k;
    r.value = (vols[k] ?? 1) * 100;
    r.oninput = () => {
      volumes.set(k, r.value / 100);
    };
    return l;
  }
  // ---------- volumes de uma pessoa ----------
  let mix = null; // { dev, node }
  let held = false;
  /** No celular não tem botão direito: segurar o dedo abre também. */
  function hold(t, dev) {
    let timer = null;
    const stop = () => clearTimeout(timer);
    t.addEventListener('pointerdown', (e) => {
      held = false;
      if (e.pointerType !== 'touch' || e.target.closest('input, button')) return;
      timer = setTimeout(() => { held = true; mixOpen(dev, e.clientX, e.clientY); }, 480);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) t.addEventListener(ev, stop);
    t.addEventListener('pointermove', (e) => { if (Math.hypot(e.movementX, e.movementY) > 6) stop(); });
  }
  const mixRows = (dev) => (dev === Chat.me ? [] : [[dev, IC.mic, 'Voz'], ...(tiles.get(`${dev}:scr`)?.classList.contains('snd-on') ? [[castVol(dev), IC.screen, 'Transmissão']] : []), [fxVol(dev), IC.fx, 'Sons que toca']]);
  function mixText() {
    if (!mix) return;
    for (const x of mix.node.querySelectorAll('[data-vol]')) x.nextElementSibling.textContent = `${x.value}%`;
    const b = $('[data-mute]', mix.node);
    if (!b) return;
    const off = !volOf(mix.dev);
    b.innerHTML = `${off ? I.sound : I.mute}<span>${off ? 'Voltar a ouvir' : 'Silenciar pra mim'}</span>`;
    b.setAttribute('aria-pressed', off);
  }
  const before = new Map(); // o volume de antes de silenciar
  function mixOpen(dev, x, y) {
    if (!call) return;
    mixClose();
    const node = box.ownerDocument.createElement('div');
    node.className = 'cl-mix';
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', dev === Chat.me ? 'Volume dos sons da chamada' : `Volumes de ${Chat.nameOf(dev)}`);
    node.innerHTML = `<div class="cm-h">${Chat.personAv(dev)}<div><b>${esc(dev === Chat.me ? 'Você' : Chat.nameOf(dev))}</b><small>Só você ouve a diferença</small></div></div>
      ${mixRows(dev).map(([key, icon, name]) => `<label class="cl-row"><span>${icon}${name}</span><input type="range" min="0" max="100" value="${Math.round(volOf(key) * 100)}" data-vol="${esc(key)}" /><b></b></label>`).join('')}
      ${dev === Chat.me ? fxRow() : '<button type="button" class="ghost small" data-mute></button>'}`;
    node.addEventListener('input', (e) => { if (e.target.dataset.vol) volumes.set(e.target.dataset.vol, e.target.value / 100); });
    node.addEventListener('contextmenu', (e) => e.preventDefault());
    const mute = $('[data-mute]', node);
    if (mute) mute.onclick = () => {
      if (volOf(dev)) { before.set(dev, volOf(dev)); volumes.set(dev, 0); } else volumes.set(dev, before.get(dev) || 1);
    };
    mix = { dev, node };
    box.append(node);
    mixText();
    // abre no mouse, sem sair da chamada
    const r = box.getBoundingClientRect();
    mix.at = [x - r.left, y - r.top];
    mixPlace();
    $('input', node).focus({ preventScroll: true });
  }
  function mixPlace() {
    if (!mix) return;
    const { node, at } = mix;
    node.style.left = `${Math.max(8, Math.min(at[0], box.clientWidth - node.offsetWidth - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(at[1], box.clientHeight - node.offsetHeight - 8))}px`;
  }
  new ResizeObserver(mixPlace).observe(box); // a janelinha pode encolher com ele aberto
  function mixClose() { if (mix) mix.node.remove(); mix = null; }
  box.addEventListener('pointerdown', (e) => { if (mix && !mix.node.contains(e.target)) mixClose(); });
  document.addEventListener('pointerdown', (e) => { if (mix && !mix.node.contains(e.target)) mixClose(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mix) { e.stopPropagation(); mixClose(); } }, true);

  function tile(key, dev, stream, opt) {
    let t = tiles.get(key);
    if (!t) {
      t = document.createElement('div');
      t.innerHTML = `<div class="cl-av"></div><video autoplay playsinline muted></video><span class="cl-nm"></span>${opt.scr && !(bz.native && bz.native.mobile) ? '<button type="button" class="cl-out"></button>' : ''}`;
      if (!opt.me) t.append(volume(document, dev, opt.scr));
      hold(t, dev);
      t.onclick = (e) => {
        if (e.target.closest('.cl-vol')) return;
        if (held) { held = false; return; } // foi o dedo segurando, não um toque
        if (e.target.closest('.cl-out')) return void (cast && cast.key === key ? castIn() : castOut(key, t.ownerDocument.defaultView));
        focus = t.classList.contains('big') ? '' : key;
        BzMotion.flip([el.clGrid], render);
      };
      t.ondblclick = (e) => { if (!e.target.closest('.cl-vol, .cl-out')) { focus = key; toggleFull(); } };
      t.oncontextmenu = (e) => { e.preventDefault(); if (!e.target.closest('.cl-vol')) mixOpen(dev, e.clientX, e.clientY); };
      t.dataset.k = key;
      tiles.set(key, t);
      el.clGrid.append(t);
      if (opt.scr && !opt.me) focus = null; // começaram a mostrar uma tela: ela vai pro destaque
    }
    t.className = `cl-tile ${opt.scr ? 'scr' : ''} ${opt.me && !opt.scr ? 'self' : ''} ${stream ? 'vid' : ''} ${opt.scr && stream && stream.getAudioTracks().length ? 'snd-on' : ''} ${t.classList.contains('talk') ? 'talk' : ''}`;
    t.dataset.dev = dev;
    const v = $('video', t);
    if (v.srcObject !== (stream || null)) v.srcObject = stream || null;
    const out = $('.cl-out', t);
    if (out) {
      const away = !!cast && cast.key === key;
      const title = away ? 'Trazer a transmissão de volta' : 'Abrir só a transmissão numa janela';
      t.classList.toggle('away', away);
      if (out.title !== title) { out.title = title; out.innerHTML = `${away ? IC.back : IC.pop}<span>${away ? 'Trazer de volta' : 'Abrir numa janela'}</span>`; out.setAttribute('aria-label', title); }
      if (away) cast.w.document.body.classList.toggle('snd-on', t.classList.contains('snd-on'));
      if (away && cast.video.srcObject !== stream) { cast.video.srcObject = stream; cast.video.play().catch(() => {}); }
    }
    if (!stream && t.dataset.av !== dev) { t.dataset.av = dev; $('.cl-av', t).innerHTML = Chat.personAv(dev); }
    $('.cl-nm', t).innerHTML = `${opt.muted ? IC.micOff : ''}${opt.deaf ? IC.deafOn : ''}${opt.scr ? 'Tela de ' : ''}${esc(opt.me ? (opt.scr ? 'você' : 'Você') : Chat.nameOf(dev))}${opt.note ? ` (${opt.note})` : ''}`;
    return key;
  }
  function render() {
    if (call) box.classList.remove('hidden'); else BzMotion.hide(box, { transform: 'scale(.96)' });
    if (!call) {
      el.clTray.classList.add('hidden');
      for (const t of tiles.values()) t.remove();
      tiles.clear();
      if (isFull()) box.ownerDocument.exitFullscreen().catch(() => {});
      castIn();
      if (pop) popIn();
      else if (box.parentNode !== document.body) document.body.append(box);
      return;
    }
    const c = Chat.conv(call.conv);
    if (!c) return hangUp(true); // saí do grupo
    place();
    const keep = new Set();
    if (call.screen) keep.add(tile(`${Chat.me}:scr`, Chat.me, call.screen, { me: true, scr: true }));
    keep.add(tile(`${Chat.me}:cam`, Chat.me, call.cam, { me: true, muted: !micOn(), deaf: call.deaf }));
    let main = null;
    for (const p of call.peers.values()) {
      const st = p.pc.connectionState;
      const scr = p.st.scr && p.streams.get(p.st.scr);
      if (scr) { keep.add(tile(`${p.dev}:scr`, p.dev, scr, { scr: true })); main = `${p.dev}:scr`; }
      keep.add(tile(`${p.dev}:cam`, p.dev, (p.st.cam && p.streams.get(p.st.cam)) || null, { muted: !p.st.mic, deaf: p.st.deaf, note: st === 'connected' ? '' : p.stuck ? 'a rede não deixou conectar' : st === 'failed' || st === 'disconnected' ? 'reconectando' : 'conectando' }));
    }
    for (const [k, t] of tiles) if (!keep.has(k)) { BzMotion.drop(t); tiles.delete(k); }
    if (cast && !keep.has(cast.key)) castIn(); // parou de mostrar
    if (cast && main === cast.key) main = null; // já está grande na janela dela
    if (mix && mix.dev !== Chat.me && !call.peers.has(mix.dev)) mixClose();
    if (focus && !keep.has(focus)) focus = null;
    main = focus ?? main;
    if (tiles.size < 2) main = '';
    for (const [k, t] of tiles) t.classList.toggle('big', k === main);
    const n = tiles.size;
    el.clGrid.classList.toggle('stage', !!main);
    el.clGrid.style.setProperty('--cols', n <= 1 ? 1 : n <= 4 ? 2 : 3);
    const small = box.classList.contains('small');
    const full = isFull();
    const set = (b, icon, title) => { b.innerHTML = icon; b.title = title; b.setAttribute('aria-label', title); };
    el.clTitle.textContent = Chat.titleOf(c);
    el.clSize.classList.toggle('hidden', !!pop || full);
    set(el.clSize, small ? IC.chat : IC.chat, small ? 'Voltar pra conversa' : tall ? 'Mostrar a conversa' : 'Esconder a conversa');
    el.clPop.classList.toggle('hidden', full || (!pop && !(bz.native && !bz.native.mobile) && !window.documentPictureInPicture));
    set(el.clPop, pop ? IC.back : IC.pop, pop ? 'Trazer de volta pro Bismuto' : 'Abrir numa janelinha por cima de tudo');
    el.clFull.classList.toggle('hidden', !!pop);
    set(el.clFull, full ? IC.unfull : IC.full, full ? 'Sair da tela cheia (Esc)' : 'Tela cheia');
    const on = { mic: micOn(), deaf: !!call.deaf, cam: !!call.cam, screen: !!call.screen, fx: tray };
    for (const b of el.clBar.querySelectorAll('[data-c]')) {
      const k = b.dataset.c;
      if (k === 'screen') b.classList.toggle('hidden', !navigator.mediaDevices.getDisplayMedia); // celular não mostra a tela
      set(b, k === 'mic' && !on.mic ? IC.micOff : k === 'deaf' && on.deaf ? IC.deafOn : IC[k], k === 'leave' ? 'Desligar' : k === 'cfg' ? 'Som e vídeo' : LABEL[k][on[k] ? 1 : 0]);
      b.classList.toggle('on', !!on[k] && k !== 'mic' && k !== 'deaf');
      if (k === 'fx') b.setAttribute('aria-expanded', tray);
      b.classList.toggle('off', (k === 'mic' && !on.mic) || (k === 'deaf' && on.deaf));
    }
    drawTray();
    info();
  }
  function info() {
    if (!call) return;
    el.clInfo.textContent = call.peers.size ? fmt(Date.now() - call.t0) : 'esperando alguém entrar';
  }
  setInterval(() => {
    info();
    if (pop && pop.closed) popIn(); // fecharam a janela sem avisar
    if (cast && cast.w.closed) castIn();
  }, 1000);
  // quem está falando
  setInterval(() => {
    const talk = (dev, on) => { const t = tiles.get(`${dev}:cam`); if (t) t.classList.toggle('talk', on); };
    talk(Chat.me, !!call && micOn() && call.mic.open && call.mic.level > 55);
    everyone((p) => {
      const voice = p.audio.srcObject;
      const r = voice && p.pc.getReceivers().find((x) => voice.getAudioTracks().includes(x.track));
      const lv = r && r.getSynchronizationSources()[0];
      talk(p.dev, !!lv && lv.audioLevel > 0.02);
    });
  }, 250);

  // ---------- chamada chegando ----------
  function maybeRing(conv, state, live) {
    if (seen.has(state.id) || state.by === Chat.me || state.people.some((p) => p.dev === Chat.me)) return;
    if (!live && Date.now() - Date.parse(state.at) > 45000) return;
    seen.add(state.id);
    const c = Chat.conv(conv);
    if (!c || Chat.isMuted(conv) || !wants('calls', Chat.person(state.by))) return;
    const name = Chat.nameOf(state.by);
    bz.chatNotify({ title: `${name}${c.type === 'dm' ? ' está te chamando' : ` começou uma chamada em ${c.name}`}`, body: 'Toque pra abrir a conversa', conv, ringing: true, silent: BzSounds.enabled('ring') });
    stopRing();
    const el = $('#ringIn');
    el.innerHTML = `${Chat.personAv(state.by)}<div><b>${esc(name)}</b><span>${c.type === 'dm' ? 'está te chamando' : `chamando em ${esc(c.name)}`}</span></div><button type="button" class="small danger" data-r="no">Agora não</button><button type="button" class="small" data-r="yes">Atender</button>`;
    el.classList.remove('hidden');
    const sound = BzSounds.loop('ring');
    const t = setTimeout(stopRing, 45000);
    ringing = { conv, id: state.id, stop: () => { clearTimeout(t); sound(); BzMotion.hide(el, { transform: 'translateY(-14px)' }); } };
    el.onclick = (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      stopRing();
      if (b.dataset.r === 'yes') { go('/conversas/' + conv); return join(conv); }
      const who = state.people.find((p) => p.dev === state.by);
      if (c.type === 'dm' && who) Chat.op('signal', conv, who.dev, { k: 'no', from: Chat.sid, to: who.sid }).catch(() => {});
    };
  }
  function stopRing() {
    if (ringing) ringing.stop();
    ringing = null;
  }
  return { join, settings, live, volumes, place: () => call && render(), look, onState, onSignal, alone, hangUp, get current() { return call; } };
})();
