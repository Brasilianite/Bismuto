/*
 * Supressão forte: uma rede neural (RNNoise) que separa a voz do resto. Roda na linha de áudio do navegador, no aparelho de quem fala.
 * Ela trabalha em blocos de 10 ms a 48 kHz, e o navegador entrega de 128 em 128 amostras: as duas filas fazem a troca.
 */
const FRAME = 480;
const RING = FRAME * 2;
const FULL = 32768; // a rede espera amostras de 16 bits
// Ouvindo gente ao fundo por um tempo, a rede às vezes gruda nela e abafa também quem fala perto. Aí a memória dela é zerada
const LOUD = 8; // dB acima do fundo pra contar como alguém falando perto
const LOST = 12; // dB que a rede tirou desse som
const STUCK = 15; // blocos assim, em 20, pra zerar
const WAIT = 100; // blocos até poder zerar de novo. Dobra a cada vez que não adiantou: era barulho mesmo
const SLOW = 0.7; // parte do tempo real gasta na conta: daí pra cima o som começa a picotar
const CHECK = 300; // blocos por medida, 3 segundos
const loudness = (a) => { let sum = 0; for (let i = 0; i < FRAME; i++) sum += a[i] * a[i]; return 10 * Math.log10(sum / FRAME + 1); };

class BzNoise extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.on = true;
    this.port.onmessage = () => { this.on = false; };
    const no = () => 0;
    const { exports: x } = new WebAssembly.Instance(new WebAssembly.Module(processorOptions.wasm), {
      env: { __assert_fail: () => { throw new Error('rnnoise'); }, emscripten_resize_heap: no }, wasi_snapshot_preview1: { fd_write: no },
    });
    x.emscripten_stack_init();
    x.__wasm_call_ctors();
    this.x = x;
    this.state = x.rnnoise_create(0);
    this.a = x.malloc(FRAME * 4);
    this.b = x.malloc(FRAME * 4);
    if (!this.state || !this.a || !this.b || x.rnnoise_get_frame_size() !== FRAME) throw new Error('rnnoise');
    this.input = new Float32Array(x.memory.buffer, this.a, FRAME);
    this.output = new Float32Array(x.memory.buffer, this.b, FRAME);
    this.ring = new Float32Array(RING);
    this.fill = 0; // quanto do bloco atual já chegou
    this.put = FRAME; // sai com um bloco de atraso, então nunca falta som
    this.take = 0;
    this.floor = 90; // altura do fundo
    this.bad = 0; // os últimos 20 blocos, um bit pra cada: 1 é voz alta que sumiu
    this.rest = 0;
    this.wait = WAIT;
    this.spent = 0;
    this.count = 0;
    this.port.postMessage('ready');
  }
  frame() {
    const t = Date.now();
    this.x.rnnoise_process_frame(this.state, this.b, this.a);
    this.unstick();
    for (let i = 0; i < FRAME; i++) {
      this.ring[this.put] = this.output[i] / FULL;
      this.put = (this.put + 1) % RING;
    }
    // o relógio daqui só conta milissegundos inteiros, mas na soma de muitos blocos a média fica certa
    this.spent += Date.now() - t;
    if (++this.count < CHECK) return;
    if (this.spent > CHECK * 10 * SLOW) this.port.postMessage('slow');
    this.spent = this.count = 0;
  }
  unstick() {
    const heard = loudness(this.input);
    this.floor = heard < this.floor ? this.floor + (heard - this.floor) * 0.12 : this.floor + 0.03;
    const near = heard > this.floor + LOUD;
    const lost = near && loudness(this.output) < heard - LOST;
    if (near && !lost) this.wait = WAIT; // a voz está passando
    this.bad = ((this.bad << 1) | lost) & 0xfffff;
    if (this.rest-- > 0) return;
    let n = 0;
    for (let b = this.bad; b; b &= b - 1) n++;
    if (n < STUCK) return;
    this.x.rnnoise_destroy(this.state);
    this.state = this.x.rnnoise_create(0);
    this.bad = 0;
    this.rest = this.wait;
    this.wait = Math.min(this.wait * 2, 6000);
  }
  process([input], [output]) {
    const from = input[0];
    const to = output[0];
    for (let i = 0; i < to.length; i++) {
      this.input[this.fill++] = from ? from[i] * FULL : 0;
      if (this.fill === FRAME) { this.fill = 0; this.frame(); }
      to[i] = this.ring[this.take];
      this.take = (this.take + 1) % RING;
    }
    return this.on;
  }
}
registerProcessor('bz-noise', BzNoise);
