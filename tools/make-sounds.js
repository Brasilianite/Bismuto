/*
 * Faz os sons da chamada em web/sounds. Precisa do ffmpeg.
 *   node tools/make-sounds.js                  os que são feitos aqui, por código
 *   node tools/make-sounds.js <pasta>          também corta as gravações: laugh.wav, clap.wav, trombone.ogg e drum.ogg
 * De onde vêm as gravações e quem fez: web/sounds/creditos.txt
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'web', 'sounds');
const SR = 44100;
const TAU = Math.PI * 2;
let seed = 7; // sempre o mesmo chiado: rodar de novo dá o mesmo arquivo
const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
const saw = (p) => 2 * (p - Math.floor(p + 0.5));
/** Soma no som uma voz que começa em `at` e dura `dur`. `fn(t, p)`: t em segundos, p de 0 a 1. */
function add(buf, at, dur, fn) {
  const from = Math.round(at * SR);
  const n = Math.round(dur * SR);
  for (let i = 0; i < n && from + i < buf.length; i++) buf[from + i] += fn(i / SR, i / n);
}
const env = (p, a = 0.02, r = 0.2) => Math.min(1, p / a) * Math.min(1, (1 - p) / r);
/** Nota com harmônicos: `brass` abre os agudos no ataque, como um metal. */
function brass(buf, at, dur, f, vol = 0.2, bend = 1) {
  let ph = 0;
  add(buf, at, dur, (t, p) => {
    ph += (f * bend ** p * (1 + 0.006 * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 3))) / SR;
    const open = Math.min(1, t / 0.05);
    let s = 0;
    for (let h = 1; h < 12; h++) s += (Math.sin(TAU * ph * h) / h) * (h < 3 ? 1 : open);
    return s * vol * env(p, 0.03, 0.18);
  });
}
const drum = (buf, at, f, dur, vol) => { let ph = 0; add(buf, at, dur, (t, p) => { ph += (f * (1 + 1.3 * Math.exp(-t * 34))) / SR; return (Math.sin(TAU * ph) * Math.exp(-t * 9) + noise() * 0.35 * Math.exp(-t * 45)) * vol * env(p, 0.002); }); };
const cymbal = (buf, at, dur, vol) => { let last = 0; add(buf, at, dur, (t, p) => { const n = noise(); const hi = n - last; last = n; let m = 0; for (const f of [3170, 4391, 5653, 7219, 8837]) m += Math.sin(TAU * f * t); return (hi * 0.6 + m * 0.07) * vol * Math.exp(-t * 4.2) * env(p, 0.002); }); };
const bell = (buf, at, f, dur, vol) => add(buf, at, dur, (t, p) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 9)) * vol * Math.exp(-t * 5) * env(p, 0.004));

const MADE = {
  badumtss: [1.9, (b) => { drum(b, 0, 190, 0.3, 0.9); drum(b, 0.2, 125, 0.35, 1); cymbal(b, 0.46, 1.4, 0.75); drum(b, 0.46, 60, 0.4, 0.8); }],
  buzina: [2.1, (b) => { for (const [at, dur] of [[0, 0.16], [0.21, 0.16], [0.42, 0.16], [0.65, 1.35]]) for (const [f, d] of [[466, 1], [470, 1], [554, 0.8], [698, 0.6]]) add(b, at, dur, (t, p) => Math.tanh(saw(f * t * (1 - 0.03 * Math.exp(-t * 30))) * 2.2) * 0.17 * d * env(p, 0.02, 0.12)); }],
  grilos: [3.4, (b) => { for (const at of [0.05, 0.9, 1.75, 2.6]) for (let k = 0; k < 4; k++) add(b, at + k * 0.075, 0.055, (t, p) => Math.sin(TAU * 4350 * t) * (0.6 + 0.4 * Math.sin(TAU * 95 * t)) * 0.35 * env(p, 0.3, 0.4)); for (const at of [0.5, 1.35, 2.2]) for (let k = 0; k < 3; k++) add(b, at + k * 0.08, 0.055, (t, p) => Math.sin(TAU * 3920 * t) * 0.13 * env(p, 0.3, 0.4)); }],
  errou: [1.05, (b) => { for (const [at, dur] of [[0, 0.24], [0.32, 0.68]]) add(b, at, dur, (t, p) => (Math.sign(Math.sin(TAU * 116 * t)) + saw(123 * t)) * 0.24 * env(p, 0.02, 0.08)); }],
  acertou: [1.3, (b) => { bell(b, 0, 988, 0.5, 0.5); bell(b, 0.13, 1319, 1.1, 0.6); }],
  tada: [2, (b) => { for (const f of [262, 330, 392, 523]) { brass(b, 0, 0.18, f, 0.14); brass(b, 0.24, 1.6, f, 0.16); } cymbal(b, 0.24, 1.6, 0.4); drum(b, 0.24, 80, 0.5, 0.5); }],
  suspense: [3.6, (b) => { for (const [at, dur, l] of [[0, 0.5, [147, 175, 220]], [0.62, 0.5, [139, 165, 208]], [1.24, 2.3, [104, 123, 147, 208]]]) { for (const f of l) { brass(b, at, dur, f, 0.17); brass(b, at, dur, f / 2, 0.1); } drum(b, at, 55, 0.7, 0.9); } }],
  disco: [0.95, (b) => { let ph = 0; let lp = 0; add(b, 0, 0.85, (t, p) => { const v = Math.sin(TAU * (p < 0.3 ? p * 2.2 : 0.66 + (p - 0.3) * 1.1)); ph += (180 + 1500 * Math.abs(v)) / SR; lp += (noise() - lp) * (0.12 + 0.6 * Math.abs(v)); return (lp * 1.1 + saw(ph) * 0.3) * Math.abs(v) * env(p, 0.01, 0.12); }); }],
  boing: [1.2, (b) => { let ph = 0; add(b, 0, 1.15, (t, p) => { ph += (150 + 170 * p + 75 * Math.sin(TAU * 13 * t) * (1 - p)) / SR; return (Math.sin(TAU * ph) + 0.5 * Math.sin(TAU * ph * 2) + 0.25 * Math.sin(TAU * ph * 3)) * 0.5 * Math.exp(-t * 2.6) * env(p, 0.005); }); }],
};
// [arquivo, filtros]: pega só o pedaço que interessa
const CUT = {
  risada: ['laugh.wav', 'afade=t=in:d=0.03,afade=t=out:st=2.05:d=0.38'],
  plateia: ['clap.wav', 'atrim=0:6,afade=t=out:st=4.6:d=1.4'],
  trombone: ['trombone.ogg', 'afade=t=out:st=4:d=0.2'],
  rufo: ['drum.ogg', 'atrim=0:3.85'],
};
function mp3(input, name, filters = '') {
  // todos no mesmo volume, pra nenhum assustar
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', input, '-af', [filters, 'loudnorm=I=-17:TP=-2:LRA=11'].filter(Boolean).join(','), '-ac', '1', '-ar', '44100', '-b:a', '80k', '-map_metadata', '-1', path.join(OUT, name + '.mp3')]);
}
function wav(buf) {
  const peak = buf.reduce((m, x) => Math.max(m, Math.abs(x)), 0.001);
  const out = Buffer.alloc(44 + buf.length * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + buf.length * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(buf.length * 2, 40);
  buf.forEach((x, i) => out.writeInt16LE(Math.round((x / peak) * 29000), 44 + i * 2));
  return out;
}

fs.mkdirSync(OUT, { recursive: true });
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bz-som-')), 'som.wav');
for (const [name, [secs, make]] of Object.entries(MADE)) {
  const buf = new Float64Array(Math.round(secs * SR));
  make(buf);
  fs.writeFileSync(tmp, wav(buf));
  mp3(tmp, name);
}
fs.rmSync(path.dirname(tmp), { recursive: true });
if (process.argv[2]) for (const [name, [file, filters]] of Object.entries(CUT)) mp3(path.join(process.argv[2], file), name, filters);
