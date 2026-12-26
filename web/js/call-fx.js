/* Mesa da chamada: os emojis e os sons que dá pra mandar pra todo mundo. Os arquivos saem de tools/make-sounds.js. */
window.BzFx = (() => {
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const EMOJIS = ['👏', '🤣', '❤️', '🔥', '👍', '😮', '😢', '🎉', '💀', '👀'];
  const SOUNDS = {
    risada: ['Risada', svg('<circle cx="12" cy="12" r="9"/><path d="M7.500 13h9a4.500 4.500 0 0 1-9 0zM8 9.500l1.500-1L11 9.500M13 9.500l1.500-1 1.500 1"/>')],
    trombone: ['Trompete triste', svg('<path d="M3 10v4M3 12h11M14 9c3 0 5-1 7-4v14c-2-3-4-4-7-4zM6.500 12v4.500h5V12M7.500 9.500V12M10.500 9.500V12"/>')],
    plateia: ['Risada e palmas', svg('<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2.500 19a5.500 5.500 0 0 1 11 0M13 15a5.500 5.500 0 0 1 8.500 4"/>')],
    badumtss: ['Ba dum tss', svg('<ellipse cx="9" cy="13" rx="6" ry="2.500"/><path d="M3 13v5c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500v-5M14 6.500l7-2M17.500 5.500V20M4 5l5 5"/>')],
    rufo: ['Rufo', svg('<ellipse cx="12" cy="11" rx="8" ry="3"/><path d="M4 11v6c0 1.700 3.600 3 8 3s8-1.300 8-3v-6M5 3l5 6M19 3l-5 6"/>')],
    tada: ['Tcharam', svg('<path d="M4 20l5-12 7 7zM14 7c0-2 1-3 3-3M17 10c2-1 3 0 4 1M12 3v1.500M20 6.500h.01"/>')],
    suspense: ['Suspense', svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.500"/>')],
    buzina: ['Buzina', svg('<path d="M4 10v4h3l8 4V6l-8 4zM18 9.500a4 4 0 0 1 0 5M20.500 7a8 8 0 0 1 0 10"/>')],
    grilos: ['Grilos', svg('<path d="M20 14.500A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10.500zM17 4v3M15.500 5.500h3"/>')],
    acertou: ['Acertou', svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5.500-6.500"/>')],
    errou: ['Errou', svg('<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>')],
    boing: ['Boing', svg('<path d="M7 4h10M7 20h10M7 4l10 4-10 4 10 4-10 4"/>')],
  };
  const playing = new Map(); // som -> áudio
  const volume = () => S.cfg.call.fxVol ?? 60; // de 0 a 100. Começa baixo: eles tocam por cima de quem está falando
  let saving = null;
  function setVolume(v) {
    S.cfg.call.fxVol = v;
    for (const [a, person] of playing.values()) level(a, person);
    clearTimeout(saving);
    saving = setTimeout(() => bz.saveConfig({ call: { fxVol: v } }), 300);
  }
  const level = (a, person) => BzDevices.output(a, person * (volume() / 100) ** 1.5); // o ouvido não sente o volume em linha reta
  /** `person`: o volume que escolhi pra quem tocou. */
  function play(id, person = 1) {
    if (!SOUNDS[id] || S.cfg.call.fx === false || (S.cfg.sounds || {}).on === false) return;
    if (playing.has(id)) playing.get(id)[0].pause(); // o mesmo som recomeça em vez de empilhar
    else if (playing.size >= 4) return;
    const a = new Audio(`/sounds/${id}.mp3`);
    const end = () => { if (playing.get(id)?.[0] === a) playing.delete(id); };
    a.onended = a.onerror = end;
    playing.set(id, [a, person]);
    level(a, person);
    a.play().catch(end);
  }
  function stop() { for (const [a] of playing.values()) a.pause(); playing.clear(); }
  return { EMOJIS, SOUNDS, play, stop, volume, setVolume };
})();
