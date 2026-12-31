/*
 * Limpeza da voz, na linha de áudio do navegador: não engasga com a página ocupada nem com a janela escondida.
 *
 *   volume -> mede -> atraso curto -> porta e fundo -> limite -> quem ouve
 *
 * - Fundo: aprende sozinho a altura do chiado (ventoinha, microfone ruim) e abaixa o som enquanto ninguém fala.
 * - Porta: a sensibilidade que a pessoa escolheu. Abaixo da marca, não sai nada.
 * - Limite: volume alto não estoura.
 */
const db = (x) => 20 * Math.log10(x + 1e-9);
class Voz extends AudioWorkletProcessor {
  constructor() {
    super();
    this.set = { gate: 0, clean: true };
    this.port.onmessage = (e) => { if (e.data === 'fim') this.over = true; else Object.assign(this.set, e.data); };
    this.late = new Float32Array(Math.round(sampleRate * 0.03)); // a fala abre a porta antes da primeira sílaba sair
    this.at = 0;
    this.pow = 0; // energia dos últimos 20 ms
    this.floor = -60; // altura do chiado, em dB
    this.voice = 0; // até quando continua aberta
    this.shut = 0;
    this.gain = 1;
    this.peak = 0;
    this.told = 0;
    this.top = 0;
  }
  process([input], [output]) {
    if (this.over) return false;
    const out = output[0];
    const x = input[0]; // sem microfone (trocando de aparelho) vem vazio
    const n = out.length;
    const dt = n / sampleRate;
    let sum = 0;
    if (x) for (let i = 0; i < n; i++) sum += x[i] * x[i];
    this.pow += (sum / n - this.pow) * Math.min(1, dt / 0.02);
    const now = currentTime;
    const loud = db(Math.sqrt(this.pow));
    // o chiado é o ponto mais baixo: desce rápido até ele e sobe devagar. Nunca passa de -48 dB, pra fala baixa não virar chiado
    if (x) this.floor = Math.min(-48, loud < this.floor ? this.floor + (loud - this.floor) * dt / 0.08 : this.floor + 1.5 * dt);
    const pct = Math.max(0, Math.min(100, (loud + 70) / 0.6)); // a mesma escala do medidor dos Ajustes
    if (loud > this.floor + 9) this.voice = now + 0.35;
    if (pct >= this.set.gate) this.shut = now + 0.4;
    const open = !this.set.gate || now < this.shut;
    const want = !open ? 0 : this.set.clean && now >= this.voice ? 0.06 : 1;
    const step = 1 - Math.exp(-1 / (sampleRate * (want > this.gain ? 0.006 : 0.07)));
    const fall = Math.exp(-1 / (sampleRate * 0.12));
    for (let i = 0; i < n; i++) {
      const v = x ? x[i] : 0;
      const o = this.late[this.at];
      this.late[this.at] = v;
      this.at = (this.at + 1) % this.late.length;
      this.peak = Math.max(Math.abs(v), Math.abs(o), this.peak * fall);
      this.gain += (want - this.gain) * step;
      out[i] = o * this.gain * (this.peak > 0.89 ? 0.89 / this.peak : 1);
    }
    for (let c = 1; c < output.length; c++) output[c].set(out);
    this.top = Math.max(this.top, pct);
    if (now - this.told > 0.05) { this.told = now; this.port.postMessage({ level: this.top, open }); this.top = 0; }
    return true;
  }
}
registerProcessor('voz', Voz);
