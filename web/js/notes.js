/* Lê o novidades.md: o pouco de markdown que as notas usam. Tudo é escapado antes, então dali só sai o que está aqui. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.BzNotes = make();
})(typeof self !== 'undefined' ? self : this, () => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  /** Cada "## 1.0.6, 26/12/2026" é uma versão, com o texto dela embaixo. */
  const versions = (text) => text.replace(/\r/g, '').split(/^## /m).slice(1).map((part) => {
    const [head, ...rest] = part.split('\n');
    const [name, date = ''] = head.split(',').map((x) => x.trim());
    return { name, date, body: rest.join('\n').trim() };
  });
  /** Parágrafos, listas com "- " e subtítulos com "### ". */
  function html(text) {
    let list = false;
    let out = '';
    for (const line of text.split('\n').map((l) => l.trim())) {
      const li = line.startsWith('- ');
      if (list && !li) out += '</ul>';
      if (li && !list) out += '<ul>';
      list = li;
      if (li) out += `<li>${inline(line.slice(2))}</li>`;
      else if (line.startsWith('### ')) out += `<h4>${inline(line.slice(4))}</h4>`;
      else if (line) out += `<p>${inline(line)}</p>`;
    }
    return out + (list ? '</ul>' : '');
  }
  return { versions, html };
});
