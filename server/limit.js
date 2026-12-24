/** Limite de pedidos, em memória: `n` a cada `sec` segundos por pessoa (ou por IP, antes do login). */
function createLimiter() {
  const seen = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, v] of seen) if (v.until < t) seen.delete(k); }, 60000).unref();
  return function allow(what, who, n, sec) {
    const key = what + '|' + who;
    const t = Date.now();
    let v = seen.get(key);
    if (!v || v.until < t) seen.set(key, (v = { n: 0, until: t + sec * 1000 }));
    if (++v.n > n) throw Object.assign(new Error('Calma aí, foram muitos pedidos seguidos. Tente de novo daqui a pouco'), { status: 429, code: 'slow' });
  };
}

module.exports = { createLimiter };
