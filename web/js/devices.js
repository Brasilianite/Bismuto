/*
 * Microfone, saída de som e câmera: escolha do aparelho, volumes e sensibilidade.
 * Os ajustes ficam em S.cfg.call e valem pra chamada; o áudio gravado no chat usa o mesmo microfone e volume.
 *
 *   microfone -> volume -> (medidor) -> atraso curto -> porta -> quem ouve
 *
 * A porta é a sensibilidade: fecha enquanto o som não passa da marca. O atraso deixa ela abrir antes da primeira sílaba.
 */
window.BzDevices = (() => {
  const conf = () => S.cfg.call;
  const HOLD = 400; // continua aberta entre uma palavra e outra
  const pct = (rms) => Math.max(0, Math.min(100, (20 * Math.log10(rms || 1e-9) + 70) / 0.6)); // -70 dB = 0, -10 dB = 100
  const audioOpt = () => ({ deviceId: conf().micId ? { ideal: conf().micId } : undefined, echoCancellation: true, noiseSuppression: conf().noise !== false, autoGainControl: true });
  const grab = async () => {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: audioOpt() });
    } catch (e) {
      // o aparelho escolhido pode estar preso em outro programa: tenta o padrão do aparelho
      if (!conf().micId || e.name === 'NotAllowedError') throw e;
      return navigator.mediaDevices.getUserMedia({ audio: { ...audioOpt(), deviceId: undefined } });
    }
  };
  const tidy = (label) => label.replace(/^(Default|Communications|Padrão|Comunicações) - /, '').replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '');
  const halt = (s) => s.getTracks().forEach((t) => t.stop());

  /** Abre o microfone. `stream` nunca muda, nem trocando de aparelho no meio: quem está ouvindo não percebe corte. */
  async function openMic({ gate = false } = {}) {
    let raw = await grab();
    const ctx = new AudioContext();
    const out = ctx.createMediaStreamDestination();
    const vol = ctx.createGain();
    const an = Object.assign(ctx.createAnalyser(), { fftSize: 1024 });
    const delay = ctx.createDelay(1);
    const door = ctx.createGain();
    delay.delayTime.value = gate ? 0.05 : 0;
    vol.connect(an);
    vol.connect(delay).connect(door).connect(out);
    let src = null;
    let closed = false;
    let openAt = 0;
    const buf = new Float32Array(1024);
    const mic = { stream: out.stream, level: 0, heard: false, /* já captou algum som */ get name() { return tidy(raw.getTracks()[0].label); }, open: true, apply, swap, close };
    function plug() {
      src = ctx.createMediaStreamSource(raw);
      src.connect(vol);
      const mine = raw;
      raw.getTracks()[0].onended = () => { if (!closed && raw === mine) swap().catch(() => {}); }; // tiraram o fone: vai pro que sobrou
    }
    function apply() { vol.gain.value = (conf().micVol ?? 100) / 100; }
    async function swap() {
      const next = await grab();
      if (closed) return halt(next);
      src.disconnect();
      halt(raw);
      raw = next;
      plug();
    }
    const timer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      mic.level = pct(Math.sqrt(sum / buf.length));
      if (mic.level > 3) mic.heard = true;
      const min = gate ? conf().gate || 0 : 0;
      if (mic.level >= min) openAt = Date.now();
      const open = !min || Date.now() - openAt < HOLD;
      if (open !== mic.open) door.gain.setTargetAtTime(open ? 1 : 0, ctx.currentTime, open ? 0.005 : 0.04);
      mic.open = open;
    }, 30);
    function close() {
      closed = true;
      clearInterval(timer);
      halt(raw);
      halt(out.stream);
      ctx.close();
    }
    apply();
    plug();
    ctx.resume();
    return mic;
  }
  // câmera de mentira: a do celular ligado ao Windows ou a de um programa. O Windows costuma pôr ela na frente da do computador
  const VIRTUAL = /virtual|phone|ipad|celular|droidcam|iriun|epoccam|\bcamo\b|\bobs\b/i;
  const cams = async () => (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'videoinput' && d.deviceId);
  /** As do próprio aparelho, só quando também tem uma de mentira no meio. Sem ela, quem escolhe é o navegador. */
  const ownCams = (list) => (list.some((d) => VIRTUAL.test(d.label)) ? list.filter((d) => d.label && !VIRTUAL.test(d.label)) : []);
  const camera = (id) => navigator.mediaDevices.getUserMedia({ video: { ...(id ? { deviceId: { exact: id } } : {}), width: { ideal: 1280 }, height: { ideal: 720 } } });
  /** A câmera escolhida nos ajustes ou, sem escolha, a do próprio aparelho antes das de mentira. */
  async function openCam() {
    let list = await cams();
    const pick = list.find((d) => d.deviceId === conf().camId);
    if (pick) {
      try { return await camera(pick.deviceId); } catch (e) {
        if (e.name === 'NotAllowedError') throw e;
        throw new Error(`Não consegui abrir a câmera ${tidy(pick.label)}. Veja se outro programa está usando ela, ou escolha outra em Som e vídeo`);
      }
    }
    if (!list.some((d) => d.label)) { // os nomes só aparecem depois que a pessoa deixa usar a câmera
      const first = await camera();
      list = await cams();
      if (!VIRTUAL.test(first.getVideoTracks()[0].label) || !ownCams(list).length) return first;
      halt(first);
    }
    for (const d of ownCams(list)) try { return await camera(d.deviceId); } catch (e) { if (e.name === 'NotAllowedError') throw e; } // presa em outro programa: a próxima
    return camera();
  }
  /** Saída e volume de um <audio>. `person`: o volume daquela pessoa, de 0 a 1. */
  function output(audio, person = 1) {
    audio.volume = Math.max(0, Math.min(1, person * ((conf().outVol ?? 100) / 100)));
    const id = conf().outId || '';
    if (audio.setSinkId && audio.sinkId !== id) audio.setSinkId(id).catch(() => audio.setSinkId('').catch(() => {})); // sumiu: volta pro padrão
  }

  /** Gravação sem som nenhum: microfone mudo no próprio aparelho, por exemplo. */
  async function silent(blob) {
    const ctx = new AudioContext();
    try {
      const b = await ctx.decodeAudioData(await blob.arrayBuffer());
      return b.getChannelData(0).every((x) => Math.abs(x) < 0.001);
    } catch {
      return false; // na dúvida, o áudio vai
    } finally {
      ctx.close();
    }
  }

  // ---------- ajustes: moram em Ajustes e, durante a chamada, vão pra janelinha ----------
  const dlg = $('#avDlg');
  const box = $('#avBox');
  const home = box.parentElement;
  const LISTS = { audioinput: ['micId', 'Microfone padrão'], audiooutput: ['outId', 'Saída padrão'], videoinput: ['camId', 'Automática'] };
  const TEST_MAX = 60000; // o teste dos Ajustes não deixa o microfone aberto esquecido
  const live = () => (window.BzCall && BzCall.current ? BzCall.live : null);
  let own = null; // microfone aberto só pro medidor
  let turn = 0; // cada abertura do microfone: a que ficou pra trás se fecha sozinha
  let ticking = false;
  let testUntil = 0;
  let saving = null;
  let pend = {};
  async function fill() {
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    for (const [kind, [key, first]] of Object.entries(LISTS)) {
      const list = all.filter((d) => d.kind === kind && d.deviceId && !['default', 'communications'].includes(d.deviceId));
      const el = $(`[data-av=${key}]`, box);
      const auto = kind === 'videoinput' && (ownCams(list)[0] || list[0]); // qual abre sem escolher
      el.innerHTML = `<option value="">${first}${auto && auto.label ? ` (${esc(tidy(auto.label))})` : ''}</option>` + list.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(tidy(d.label) || `Aparelho ${i + 1}`)}</option>`).join('');
      el.value = conf()[key] || '';
      if (el.selectedIndex < 0) el.value = '';
    }
  }
  const NUM = { micVol: 100, outVol: 100, gate: 0 };
  function paint() {
    for (const [k, def] of Object.entries(NUM)) {
      const v = conf()[k] ?? def;
      $(`[data-av=${k}]`, box).value = v;
      $(`[data-n=${k}]`, box).textContent = k === 'gate' ? (v ? `corta abaixo de ${v}%` : 'sempre aberto') : v + '%';
    }
    $('[data-av=noise]', box).checked = conf().noise !== false;
  }
  function meter() {
    if (box.parentElement !== home && !dlg.open) goHome();
    if (own && box.parentElement === home && (!box.offsetParent || Date.now() > testUntil)) release();
    const m = own || (live() && live().mic());
    $('#avLevel', box).style.width = (m ? m.level : 0) + '%';
    $('#avMeter', box).classList.toggle('shut', !m || m.level < (conf().gate || 0));
    ticking = dlg.open || !!own || !!(m && box.offsetParent);
    if (ticking) setTimeout(meter, 60);
  }
  const watch = () => { if (!ticking) meter(); };
  function release() {
    turn++;
    if (own) own.close();
    own = null;
    $('#avMic', box).textContent = 'Testar microfone';
  }
  async function listen() {
    const mine = ++turn;
    const m = await openMic();
    if (mine !== turn) return m.close();
    own = m;
    fill(); // com o microfone liberado os nomes aparecem
    watch();
  }
  function goHome() {
    release();
    home.append(box);
    home.style.minHeight = '';
  }
  /** Mostra os ajustes na página deles. O microfone só abre se a pessoa pedir o teste. */
  function render() {
    if (dlg.open) return;
    if (box.parentElement !== home) goHome();
    paint();
    fill();
    watch();
  }
  /** Abre a janelinha. Fora de chamada, abre também o microfone pra mostrar o medidor. */
  async function open(doc = document) {
    if (dlg.open) return;
    release();
    home.style.minHeight = home.offsetHeight + 'px'; // a página de trás não pula
    doc.body.append(dlg);
    $('.foot', dlg).before(box);
    paint();
    dlg.onclose = goHome;
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
    dlg.showModal();
    watch();
    fill();
    if (live() && live().mic()) return;
    await listen().catch(() => {}); // sem microfone: o resto da tela funciona igual
  }
  $('#avMic', box).onclick = async () => {
    if (own) return release();
    testUntil = Date.now() + TEST_MAX;
    $('#avMic', box).textContent = 'Parar teste';
    try { await listen(); } catch (e) {
      release();
      saveChip(e.name === 'NotFoundError' ? 'Não achei nenhum microfone' : 'Não consegui usar o microfone: ' + e.message, 'err', 5000);
    }
  };
  async function change(e) {
    const k = e.target.dataset.av;
    if (!k) return;
    const value = k === 'noise' ? e.target.checked : k in NUM ? Number(e.target.value) : e.target.value;
    if (value === conf()[k]) return;
    conf()[k] = value;
    paint();
    clearTimeout(saving);
    pend[k] = value;
    saving = setTimeout(() => { bz.saveConfig({ call: pend }); pend = {}; }, 300);
    try {
      if (live()) await live().changed(k);
      if (own) { own.apply(); if (['micId', 'noise'].includes(k)) await own.swap(); }
    } catch (x) { saveChip('Não consegui usar esse aparelho: ' + x.message, 'err', 5000); }
  }
  // o stop evita que o formulário dos Ajustes salve por cima
  box.addEventListener('input', (e) => { e.stopPropagation(); if (e.target.type === 'range') change(e); });
  box.addEventListener('change', (e) => { e.stopPropagation(); if (e.target.type !== 'range') change(e); });
  $('#avTest', box).onclick = () => {
    const a = new Audio(tone());
    output(a);
    a.play().catch(() => {});
  };
  /** Dois toques curtos, montados aqui mesmo (WAV). */
  function tone() {
    const rate = 16000;
    const n = rate * 0.7;
    const d = new DataView(new ArrayBuffer(44 + n * 2));
    const put = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    put(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); put(36, 'data'); d.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const [f, at] = t < 0.3 ? [523, 0] : [784, 0.3];
      d.setInt16(44 + i * 2, Math.sin(2 * Math.PI * f * t) * Math.exp(-(t - at) * 9) * Math.min(1, (t - at) * 200) * 14000, true);
    }
    return URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }));
  }
  navigator.mediaDevices?.addEventListener('devicechange', () => { if (box.offsetParent) fill(); });
  return { openMic, openCam, output, silent, open, render, dlg };
})();
