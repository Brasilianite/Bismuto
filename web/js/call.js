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
    full: '<svg viewBox="0 0 24 24"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>',
    unfull: '<svg viewBox="0 0 24 24"><path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/></svg>',
    cfg: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>',
  };
  const LABEL = { mic: ['Ligar microfone', 'Desligar microfone'], cam: ['Ligar câmera', 'Desligar câmera'], screen: ['Compartilhar a tela', 'Parar de compartilhar'], deaf: ['Desligar o som da chamada', 'Voltar a ouvir'] };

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
  const el = Object.fromEntries(['clTitle', 'clInfo', 'clSize', 'clPop', 'clFull', 'clGrid', 'clBar', 'clMsg', 'clLock'].map((id) => [id, $('#' + id)]));
  const dialogs = [$('#swal'), BzDevices.dlg];
  let vols = {};
  try { vols = JSON.parse(localStorage.getItem('bz.callVol')) || {}; } catch {}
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
      pc.createDataChannel('bz'); // garante a ligação mesmo se ninguém tiver microfone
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
        if (e.track.kind === 'audio') this.audio.srcObject = s;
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
      if (d.st) { this.st = d.st; render(); }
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
        if (stream === call.screen) {
          // tela precisa de letra nítida
          const p = s.getParameters();
          if (p.encodings && p.encodings[0]) { p.encodings[0].maxBitrate = 4e6; s.setParameters(p).catch(() => {}); }
        }
      }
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
      this.audio.srcObject = null;
    }
  }
  const everyone = (fn) => { if (call) for (const p of call.peers.values()) fn(p); };
  const tell = () => { everyone((p) => p.send({ k: 'st', st: status() })); render(); };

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
        Chat.say(conv, 'Começou uma chamada'); // aparece como aviso no meio da conversa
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
    call.at = state.at;
    let [came, left] = [0, 0];
    const now = new Map(state.people.filter((p) => p.dev !== Chat.me).map((p) => [p.dev, p.sid]));
    for (const [dev, p] of call.peers) if (now.get(dev) !== p.sid) { p.close(); call.peers.delete(dev); left++; }
    for (const [dev, sid] of now) {
      if (call.peers.has(dev)) continue;
      const p = new Peer(dev, sid);
      call.peers.set(dev, p);
      came++;
      for (const s of early) if (s.from === dev && s.data.from === sid) p.receive(s.data);
      early = early.filter((s) => s.from !== dev);
    }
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
  // o servidor reiniciou ou a conexão com ele caiu: a voz continua direto, só precisa voltar pra lista
  let back = null;
  function rejoin() {
    clearTimeout(back);
    back = setTimeout(async () => {
      if (!call) return;
      try { const r = await Chat.op('callJoin', call.conv); if (call) sync(r.call); } catch (e) { hangUp(true); saveChip('Você saiu da chamada: ' + e.message, 'err', 5000); }
    }, 1000);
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
      try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { max: 30 } } }); } catch (e) {
        if (e.name === 'NotAllowedError') return; // desistiu na hora de escolher a tela
        throw e;
      }
      if (call !== c) return s.getTracks().forEach((t) => t.stop());
      s.getVideoTracks()[0].contentHint = 'detail';
      share('screen', s);
      BzSounds.play('share');
    },
    cfg: () => settings(),
    leave: () => hangUp(),
  };
  /** Ajustes no meio da chamada: tudo troca na hora, sem religar com ninguém. */
  const live = {
    mic: () => call && call.mic,
    async changed(k) {
      const c = call;
      if (!c) return;
      if (c.mic) c.mic.apply();
      if (['outId', 'outVol'].includes(k)) everyone((p) => BzDevices.output(p.audio, vols[p.dev] ?? 1));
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
    everyone((p) => (p.audio.muted = !!call.deaf));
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
      const what = { mic: 'o microfone', cam: 'a câmera', screen: 'a tela', deaf: 'o som', cfg: 'os ajustes' }[b.dataset.c];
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
  }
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
  async function openWindow(title, cls, width, height, from = window) {
    let w = null;
    const pip = !bz.native && from.documentPictureInPicture;
    if (pip && !pip.window) w = await pip.requestWindow({ width, height }).catch(() => null);
    w ||= (bz.native ? window : from).open('about:blank', '', `popup,width=${width},height=${height}`);
    if (!w) { note('Não consegui abrir a janela. Veja se o navegador bloqueou', 'err'); return null; }
    const d = w.document;
    d.title = title;
    d.documentElement.lang = 'pt-BR';
    for (const l of document.querySelectorAll('link[rel=stylesheet]')) d.head.append(Object.assign(d.createElement('link'), { rel: 'stylesheet', href: l.href }));
    d.body.className = cls;
    return w;
  }
  async function popOut() {
    if (pop || !call) return;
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
    const wide = () => (w.document.fullscreenElement ? w.document.exitFullscreen() : video.requestFullscreen()).catch(() => {});
    video.ondblclick = wide;
    video.title = 'Dois cliques: tela cheia';
    w.document.body.append(video);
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
  function tile(key, dev, stream, opt) {
    let t = tiles.get(key);
    if (!t) {
      t = document.createElement('div');
      t.innerHTML = `<div class="cl-av"></div><video autoplay playsinline muted></video><span class="cl-nm"></span>${opt.scr ? '<button type="button" class="cl-out"></button>' : ''}${opt.me || opt.scr ? '' : `<label class="cl-vol" title="Volume desta pessoa, só pra você"><input type="range" min="0" max="100" value="${(vols[dev] ?? 1) * 100}" aria-label="Volume de ${esc(Chat.nameOf(dev))}" /></label>`}`;
      t.onclick = (e) => {
        if (e.target.closest('.cl-vol')) return;
        if (e.target.closest('.cl-out')) return void (cast && cast.key === key ? castIn() : castOut(key, t.ownerDocument.defaultView));
        focus = t.classList.contains('big') ? '' : key;
        render();
      };
      t.ondblclick = (e) => { if (!e.target.closest('.cl-vol, .cl-out')) { focus = key; toggleFull(); } };
      const vol = $('.cl-vol input', t);
      if (vol) vol.oninput = () => {
        vols[dev] = vol.value / 100;
        localStorage.setItem('bz.callVol', JSON.stringify(vols));
        const p = call && call.peers.get(dev);
        if (p) BzDevices.output(p.audio, vols[dev]);
      };
      tiles.set(key, t);
      el.clGrid.append(t);
      if (opt.scr && !opt.me) focus = null; // começaram a mostrar uma tela: ela vai pro destaque
    }
    t.className = `cl-tile ${opt.scr ? 'scr' : ''} ${opt.me && !opt.scr ? 'self' : ''} ${stream ? 'vid' : ''} ${t.classList.contains('talk') ? 'talk' : ''}`;
    t.dataset.dev = dev;
    const v = $('video', t);
    if (v.srcObject !== (stream || null)) v.srcObject = stream || null;
    const out = $('.cl-out', t);
    if (out) {
      const away = !!cast && cast.key === key;
      const title = away ? 'Trazer a transmissão de volta' : 'Abrir só a transmissão numa janela';
      t.classList.toggle('away', away);
      if (out.title !== title) { out.title = title; out.innerHTML = `${away ? IC.back : IC.pop}<span>${away ? 'Trazer de volta' : 'Abrir numa janela'}</span>`; out.setAttribute('aria-label', title); }
      if (away && cast.video.srcObject !== stream) { cast.video.srcObject = stream; cast.video.play().catch(() => {}); }
    }
    if (!stream && t.dataset.av !== dev) { t.dataset.av = dev; $('.cl-av', t).innerHTML = Chat.personAv(dev); }
    $('.cl-nm', t).innerHTML = `${opt.muted ? IC.micOff : ''}${opt.deaf ? IC.deafOn : ''}${opt.scr ? 'Tela de ' : ''}${esc(opt.me ? (opt.scr ? 'você' : 'Você') : Chat.nameOf(dev))}${opt.note ? ` (${opt.note})` : ''}`;
    return key;
  }
  function render() {
    box.classList.toggle('hidden', !call);
    if (!call) {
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
    for (const [k, t] of tiles) if (!keep.has(k)) { t.remove(); tiles.delete(k); }
    if (cast && !keep.has(cast.key)) castIn(); // parou de mostrar
    if (cast && main === cast.key) main = null; // já está grande na janela dela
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
    el.clPop.classList.toggle('hidden', full || (!pop && !bz.native && !window.documentPictureInPicture));
    set(el.clPop, pop ? IC.back : IC.pop, pop ? 'Trazer de volta pro Bismuto' : 'Abrir numa janelinha por cima de tudo');
    el.clFull.classList.toggle('hidden', !!pop);
    set(el.clFull, full ? IC.unfull : IC.full, full ? 'Sair da tela cheia (Esc)' : 'Tela cheia');
    const on = { mic: micOn(), deaf: !!call.deaf, cam: !!call.cam, screen: !!call.screen };
    for (const b of el.clBar.querySelectorAll('[data-c]')) {
      const k = b.dataset.c;
      if (k === 'screen') b.classList.toggle('hidden', !navigator.mediaDevices.getDisplayMedia); // celular não mostra a tela
      set(b, k === 'mic' && !on.mic ? IC.micOff : k === 'deaf' && on.deaf ? IC.deafOn : IC[k], k === 'leave' ? 'Desligar' : k === 'cfg' ? 'Som e vídeo' : LABEL[k][on[k] ? 1 : 0]);
      b.classList.toggle('on', !!on[k] && k !== 'mic' && k !== 'deaf');
      b.classList.toggle('off', (k === 'mic' && !on.mic) || (k === 'deaf' && on.deaf));
    }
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
      const r = p.pc.getReceivers().find((x) => x.track.kind === 'audio');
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
    if (!c || Chat.isMuted(conv)) return;
    const name = Chat.nameOf(state.by);
    bz.chatNotify({ title: `${name}${c.type === 'dm' ? ' está te chamando' : ` começou uma chamada em ${c.name}`}`, body: 'Toque pra abrir a conversa', conv, ringing: true, silent: BzSounds.enabled('ring') });
    stopRing();
    const el = $('#ringIn');
    el.innerHTML = `${Chat.personAv(state.by)}<div><b>${esc(name)}</b><span>${c.type === 'dm' ? 'está te chamando' : `chamando em ${esc(c.name)}`}</span></div><button type="button" class="small danger" data-r="no">Agora não</button><button type="button" class="small" data-r="yes">Atender</button>`;
    el.classList.remove('hidden');
    const sound = BzSounds.loop('ring');
    const t = setTimeout(stopRing, 45000);
    ringing = { conv, id: state.id, stop: () => { clearTimeout(t); sound(); el.classList.add('hidden'); } };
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
  return { join, settings, live, place: () => call && render(), look, onState, onSignal, hangUp, get current() { return call; } };
})();
