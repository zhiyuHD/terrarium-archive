// Static search: the index ships beside the pages, so no request leaves the origin.
const input = document.getElementById('q');
const hits = document.getElementById('hits');
if (input && hits) {
  let index = [];
  // Every keystroke awaits the same request; resolving early would search an empty index.
  let pending = null;
  const load = () => {
    pending ??= fetch('assets/search.json')
      .then(response => response.ok ? response.json() : [])
      .then(rows => { index = rows; })
      .catch(() => { index = []; });
    return pending;
  };
  const search = async () => {
    const term = input.value.trim().toLowerCase();
    if (!term) { hits.hidden = true; hits.replaceChildren(); return; }
    await load();
    const found = index.filter(row => row.t.toLowerCase().includes(term) || row.a.toLowerCase().includes(term) || row.s.toLowerCase().includes(term)).slice(0, 50);
    hits.hidden = false;
    hits.replaceChildren();
    const summary = document.createElement('p');
    summary.textContent = found.length ? `找到 ${found.length} 个帖子${found.length === 50 ? '（显示前 50 个）' : ''}` : '没有匹配的帖子，试试更短的关键词。';
    hits.append(summary);
    const list = document.createElement('ul');
    list.className = 'threads';
    for (const row of found) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'row';
      link.href = `thread/${row.i}.html`;
      const title = document.createElement('span');
      title.className = 'title';
      title.textContent = row.t;
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = `${row.a} · ${row.r} 回复 · ${row.l} 赞`;
      link.append(title, meta);
      item.append(link);
      list.append(item);
    }
    hits.append(list);
  };
  // Preload so typing filters immediately, and keep a submit button for keyboards and IME confirm.
  const form = input.closest('form');
  form?.addEventListener('submit', event => { event.preventDefault(); void search(); });
  input.addEventListener('input', search);
  input.addEventListener('change', search);
  input.addEventListener('keyup', event => { if (event.key === 'Enter') void search(); });
  void load();
}
