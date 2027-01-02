/**
 * Acha os links de um texto, nas conversas e nas publicações. Vale com https://, com www. e só o endereço (bismuto.pages.dev).
 * Sem o https, só vira link o que termina num final conhecido: "falei.Depois" e "nota.pdf" continuam texto.
 */
const BzLinks = (() => {
  const ENDS = 'co\\.uk|com|net|org|br|dev|app|io|gg|tv|xyz|site|online|store|shop|blog|info|tech|cloud|edu|gov|page|games|live';
  // curtos demais, parecem palavra colada no ponto: só com a barra (youtu.be/abc, wa.me/55...)
  const SHORT = 'ai|me|to|be|co|ly|gl|us|pt|eu|uk|sh|cc|fm|im|la|is|so|link';
  const REST = '[^\\s<>"]*';
  const LINK = `https?:\\/\\/[\\p{L}\\p{N}\\[]${REST}|www\\.[\\p{L}\\p{N}]${REST}`
    + `|(?:[\\p{L}\\p{N}][\\p{L}\\p{N}-]{0,62}\\.){1,6}(?:(?:${ENDS})(?!-?[\\p{L}\\p{N}@_]|\\.[\\p{L}\\p{N}])(?::\\d{2,5})?(?:[/?#]${REST})?|(?:${SHORT})\\/[^\\s<>"]+)`;
  const CODE = '```[\\s\\S]+?```|`[^`\\n]+`';
  // o que vem colado antes diz que não é um endereço: e-mail, @arroba, #tag, pedaço de outra palavra
  const GLUED = /(?:[\p{L}\p{N}_@#/-]|(?:^|[^.])\.)$/u;

  /** O link sem a pontuação que veio colada no fim. */
  function trim(t, before) {
    const under = before.endsWith('_') || !/[^/]\/[^/]/.test(t); // fulano_ pode ser o fim de um perfil
    let n = t.length;
    for (; n > 1; n--) {
      const c = t[n - 1];
      if ('.,;:!?\'*~'.includes(c) || (c === '_' && under)) continue;
      if (c === ')' && !t.slice(0, n).includes('(')) continue;
      if (c === ']' && !t.slice(0, n).includes('[')) continue;
      break;
    }
    return t.slice(0, n);
  }
  /** O texto em pedaços: { text }, { text, href } ou, com `code`, { text, code: true }. */
  function split(text, code = false) {
    const out = [];
    const re = new RegExp(code ? `${CODE}|${LINK}` : LINK, 'giu');
    let from = 0;
    for (let m; (m = re.exec(text));) {
      const isCode = m[0][0] === '`';
      const before = text.slice(Math.max(0, m.index - 2), m.index);
      const full = /^https?:\/\//i.test(m[0]);
      if (!isCode && !full && GLUED.test(before)) continue;
      const t = isCode ? m[0] : trim(m[0], before);
      if (m.index > from) out.push({ text: text.slice(from, m.index) });
      out.push(isCode ? { text: t, code: true } : { text: t, href: full ? t : 'https://' + t });
      from = re.lastIndex = m.index + t.length;
    }
    if (from < text.length) out.push({ text: text.slice(from) });
    return out;
  }
  /** O endereço do primeiro link, ou ''. */
  const first = (text, code) => (split(text, code).find((p) => p.href) || {}).href || '';
  return { split, first };
})();
if (typeof module !== 'undefined') module.exports = BzLinks;
