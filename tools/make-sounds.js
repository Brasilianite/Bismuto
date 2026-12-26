/*
 * Corta as gravações da chamada e deixa todas no mesmo volume, em web/sounds. Precisa do ffmpeg.
 *   node tools/make-sounds.js <pasta>     a pasta tem os arquivos originais, com o nome que têm no Wikimedia Commons
 * Só entra gravação ou som pronto de licença livre, nada feito por código. De onde vêm e quem fez: web/sounds/creditos.txt
 * Quando o original não está na pasta, só acerta o volume do que já existe.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'web', 'sounds');
const LEVEL = -23; // em LUFS. Uma voz na chamada fica perto de -20: o som não pode passar por cima dela
const PEAK = -5;
// [arquivo, filtros]: pega só o pedaço que interessa
const CUT = {
  risada: ['72842_lonemonk_approx-800-laugh-1.wav', 'afade=t=in:d=0.03,afade=t=out:st=2.05:d=0.38'],
  plateia: ['72844_lonemonk_approx-800-laughter-and-clapter-1.wav', 'atrim=0:6,afade=t=out:st=4.6:d=1.4'],
  trombone: ['Sad_Trombone-Joe_Lamb-665429450.ogg', 'afade=t=out:st=4:d=0.2'],
  rufo: ['Drum_Roll_Intro.ogg', 'atrim=0:3.85'],
  badumtss: ['Ba_dum_bum_stings.ogg', 'atrim=0.44:2.3,asetpts=PTS-STARTPTS,afade=t=out:st=1.5:d=0.36'],
  suspense: ['Dun_dun_duuun!.ogg', 'afade=t=out:st=3.9:d=0.6'],
  boing: ['Boing_raw.ogg', 'atrim=0:2,afade=t=out:st=1.4:d=0.6'],
  buzina: ['KlaxonTourDeFrance.mp3', 'afade=t=out:st=1.9:d=0.19'],
  acertou: ['Ding_Dong_Bicycle_Bell_A.ogg', 'atrim=0.34:2.5,asetpts=PTS-STARTPTS,afade=t=out:st=1.4:d=0.76'],
  tada: ['Win_sound_effect.wav', 'afade=t=out:st=1.45:d=0.15'],
  errou: ['Buzzer.wav', 'afade=t=out:st=1.4:d=0.15'],
  grilos: ['Crickets_choir.ogg', 'atrim=5:9,asetpts=PTS-STARTPTS,afade=t=in:d=0.25,afade=t=out:st=3.2:d=0.8'],
};
function ffmpeg(...args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.error?.message || r.stderr.slice(-600));
  return r.stderr;
}
/** O volume que o ouvido percebe e o pico mais alto. */
function measure(file) {
  const t = ffmpeg('-i', file, '-af', 'apad=pad_dur=0.5,ebur128=peak=true:framelog=quiet', '-f', 'null', '-');
  return { loud: Number(/I:\s+(-?[\d.]+) LUFS/.exec(t)[1]), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(t)[1]) };
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-som-'));
try {
  for (const [name, [file, filters]] of Object.entries(CUT)) {
    const from = path.join(process.argv[2] || '', file);
    const out = path.join(OUT, name + '.mp3');
    const has = !!process.argv[2] && fs.existsSync(from);
    if (!has && !fs.existsSync(out)) { console.log(name + ': falta ' + file); continue; }
    const cut = path.join(tmp, name + '.wav');
    ffmpeg('-i', has ? from : out, ...(has ? ['-af', filters] : []), '-ac', '1', '-ar', '44100', cut);
    const m = measure(cut);
    const gain = Math.min(LEVEL - m.loud, PEAK - m.peak);
    if (!has && Math.abs(gain) < 0.7) { console.log(name + ': já está certo'); continue; } // não comprime de novo à toa
    ffmpeg('-i', cut, '-af', `volume=${gain.toFixed(2)}dB`, '-b:a', '80k', '-map_metadata', '-1', out);
    const now = measure(out);
    console.log(`${name}: ${now.loud} LUFS, pico ${now.peak} dB${has ? '' : ' (só o volume)'}`);
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
