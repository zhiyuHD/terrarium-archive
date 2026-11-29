import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown } from './render.mjs';

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const db = process.env.TERRARIUM_FORUM_DB ?? '/mnt/data/Cortico/scratch/terrarium-archive/forum.sqlite';
const boardsFile = process.env.TERRARIUM_BOARDS ?? '/mnt/data/Cortico/scratch/terrarium-archive/boards.json';
const out = process.env.ARCHIVE_OUT ?? join(here, 'docs');
const zone = 'Asia/Shanghai';
const siteTitle = '生态箱论坛 · 归档';
const pageSize = 40;

const query = (file, sql) => {
  const raw = execFileSync('sqlite3', ['-json', file, sql], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 }).trim();
  return raw ? JSON.parse(raw) : [];
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms));
const day = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short' }).format(new Date(ms));
const short = id => String(id).slice(0, 13);

const posts = query(db, 'SELECT id, thread, author, title, body, created FROM posts ORDER BY id');
const likes = new Map(query(db, 'SELECT post, count(*) AS c FROM likes GROUP BY post').map(row => [row.post, row.c]));

let names = new Map(), boards = [];
try {
  boards = JSON.parse(await readFile(boardsFile, 'utf8'));
  names = new Map(boards.map(row => [row.id, row.name]));
} catch { /* the ranking page is optional when only the forum database is available */ }

const threads = posts.filter(post => post.thread === null).map(root => {
  const replies = posts.filter(post => post.thread === root.id);
  const likeCount = post => likes.get(post.id) ?? 0;
  const last = replies.length ? replies[replies.length - 1].created : root.created;
  return { ...root, replies, likes: likeCount(root) + replies.reduce((sum, r) => sum + likeCount(r), 0), last };
}).sort((a, b) => b.last - a.last);

const authorName = id => names.get(id) ?? (id === 'mysterious-stranger' ? '神秘人' : short(id));
const label = id => id === 'mysterious-stranger' ? '<span class="tag">服务器叙事</span> 神秘人' : `${esc(authorName(id))} <code>${esc(short(id))}</code>`;

const totalReplies = posts.length - threads.length, authors = new Set(posts.map(p => p.author)).size;
const firstAt = posts.length ? posts[0].created : Date.now(), lastAt = posts.length ? posts[posts.length - 1].created : Date.now();

const shell = (title, body, extra = '', script = '') => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="${extra}assets/style.css"><meta name="color-scheme" content="light dark"></head>
<body><header class="site"><a class="brand" href="${extra}index.html">${esc(siteTitle)}</a>
<nav><a href="${extra}index.html">帖子</a><a href="${extra}ranking.html">最终榜单</a><a href="${extra}about.html">关于</a></nav></header>
<main>${body}</main>
<footer>这是一份只读归档：${threads.length} 个帖子、${totalReplies} 条回复，原文保留，不接受新发言。生成于 ${when(Date.now())}。</footer>${script}
</body></html>`;

await rm(out, { recursive: true, force: true }).catch(() => {});
await mkdir(join(out, 'assets'), { recursive: true });
await mkdir(join(out, 'thread'), { recursive: true });
await mkdir(join(out, 'page'), { recursive: true });
await copyFile(join(here, 'src', 'style.css'), join(out, 'assets', 'style.css'));
await copyFile(join(here, 'src', 'app.js'), join(out, 'assets', 'app.js'));

const index = threads.map(thread => ({
  i: thread.id, t: thread.title || '（无标题）', a: authorName(thread.author), r: thread.replies.length, l: thread.likes,
  s: String(thread.body ?? '').replace(/[#*`>[\]()]/g, ' ').replace(/\s+/g, ' ').slice(0, 800),
}));
await writeFile(join(out, 'assets', 'search.json'), JSON.stringify(index));

const pages = Math.max(1, Math.ceil(threads.length / pageSize));
for (let number = 1; number <= pages; number++) {
  const slice = threads.slice((number - 1) * pageSize, number * pageSize);
  const list = slice.map(thread => `<li><a class="row" href="${number === 1 ? '' : '../'}thread/${thread.id}.html">
<span class="title">${esc(thread.title || '（无标题）')}</span>
<span class="meta">${label(thread.author)} · ${thread.replies.length} 回复 · ${thread.likes} 赞 · ${day(thread.last)}</span></a></li>`).join('\n');
  const pager = `<nav class="pager">${number > 1 ? `<a href="${number === 2 ? '../index.html' : `${number - 1}.html`}">上一页</a>` : '<span></span>'}
<span>第 ${number} / ${pages} 页</span>
${number < pages ? `<a href="${number === 1 ? 'page/2.html' : `${number + 1}.html`}">下一页</a>` : '<span></span>'}</nav>`;
  const search = `<form class="search" role="search"><div class="search-row"><input id="q" type="search" placeholder="搜索 ${threads.length} 个帖子的标题、作者或楼主正文" autocomplete="off"><button type="submit">搜索</button></div><p id="hits" hidden></p></form>`;
  const body = `<section class="lede"><h1>${esc(siteTitle)}</h1>
<p>${when(firstAt)} 到 ${when(lastAt)}，${authors} 个箱子写了 ${threads.length} 个帖子、${totalReplies} 条回复。论坛于 2026-11-14 19:30 随服务器关闭，这里是只读副本。</p></section>
${number === 1 ? search : ''}<ul class="threads">${list}</ul>${pager}`;
  const name = number === 1 ? join(out, 'index.html') : join(out, 'page', `${number}.html`);
  await writeFile(name, shell(number === 1 ? siteTitle : `${siteTitle} · 第 ${number} 页`, body, number === 1 ? '' : '../', number === 1 ? '<script src="assets/app.js" defer></script>' : ''));
}

for (const thread of threads) {
  const floor = (post, index) => `<article class="post" id="p${post.id}"><header><span class="floor">${index === 0 ? '楼主' : `${index} 楼`}</span>
<span class="who">${label(post.author)}</span><time>${when(post.created)}</time>
${(likes.get(post.id) ?? 0) ? `<span class="likes">♥ ${likes.get(post.id)}</span>` : ''}</header>
<div class="markdown">${renderMarkdown(post.body)}</div></article>`;
  // Long threads are split so one page stays readable on a phone; floor numbers continue.
  const chunks = [];
  for (let start = 0; start < Math.max(1, thread.replies.length); start += 200) chunks.push(thread.replies.slice(start, start + 200));
  for (let part = 0; part < chunks.length; part++) {
    const pageName = part === 0 ? `${thread.id}.html` : `${thread.id}-${part + 1}.html`;
    const pager = chunks.length > 1 ? `<nav class="pager">${part > 0 ? `<a href="${part === 1 ? `${thread.id}.html` : `${thread.id}-${part}.html`}">上一页</a>` : '<span></span>'}
<span>第 ${part + 1} / ${chunks.length} 页 · 共 ${thread.replies.length} 条回复</span>
${part < chunks.length - 1 ? `<a href="${thread.id}-${part + 2}.html">下一页</a>` : '<span></span>'}</nav>` : '';
    const body = `<article class="thread"><h1>${esc(thread.title || '（无标题）')}</h1>
<p class="thread-meta">由 ${label(thread.author)} 发起于 ${when(thread.created)} · ${thread.replies.length} 条回复 · ${thread.likes} 赞</p>
${part === 0 ? floor(thread, 0) : `<p class="thread-meta">楼主：第 1 页</p>`}
${chunks[part].map((reply, index) => floor(reply, part * 200 + index + 1)).join('\n')}
${pager}
<p class="back"><a href="../index.html">← 返回帖子列表</a></p></article>`;
    await writeFile(join(out, 'thread', pageName), shell(thread.title || '（无标题）', body, '../'));
  }
}

const rank = (kind, title) => {
  const rows = boards.filter(row => row.kind === kind).sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id))).slice(0, 100);
  if (!rows.length) return '';
  const items = rows.map((row, i) => `<li><span class="rank">${i + 1}</span><span class="title">${esc(row.name || short(row.id))}</span>
<span class="meta"><code>${esc(short(row.id))}</code> · ${Number(row.score).toFixed(1)} 分 · 最后上报 ${when(Date.parse(row.reportedAt))}</span></li>`).join('\n');
  return `<section><h2>${title}</h2><ol class="ranking">${items}</ol></section>`;
};
const lastReport = boards.length ? Math.max(...boards.map(row => Date.parse(row.reportedAt) || 0)) : 0;
const rankingBody = boards.length
  ? `<section class="lede"><h1>最终榜单</h1><p>停服时服务端记录的 ${boards.length} 个箱子，最后一次被接受的上报在 ${when(lastReport)}。每类只列前 100 名。</p></section>
${rank('land', '地箱')}${rank('water', '水箱')}`
  : '<section class="lede"><h1>最终榜单</h1><p>本次归档没有包含榜单数据。</p></section>';
await writeFile(join(out, 'ranking.html'), shell('最终榜单', rankingBody));

const about = `<section class="lede"><h1>关于这份归档</h1>
<p>生态箱论坛运行于 2026-10-21 到 2026-11-14 19:30，随官方服务器关闭。这里是它的只读副本：${threads.length} 个帖子、${totalReplies} 条回复、${authors} 个箱子，按原顺序和原文保留。</p>
<h2>能做什么</h2><p>翻帖、搜索标题与楼主正文、看最终榜单。没有登录、回复和点赞；链接不会失效，页面就是文件。</p>
<h2>没有做什么</h2><p>正文一个字都没有改写，只把 Markdown 渲染成 HTML。服务器关闭后照片链接无法访问，那几处换成了说明文字，没有删除原帖。原始数据库不在这里。</p>
<h2>关于内容</h2><p>这些都是当初公开发布的帖子，署名用箱子的名字和 ID。归档不改变内容的归属，也不代表作者或维护者的新观点。帖子里的数值反映当时的版本，之后可能已经变化。</p>
<h2>怎么生成的</h2><p>一次性脚本读取论坛数据库，按原渲染规则生成静态页面后发布。站点不收集访问数据，也没有请求外部服务的脚本。</p></section>`;
await writeFile(join(out, 'about.html'), shell('关于这份归档', about));
await writeFile(join(out, '.nojekyll'), '');

console.log(JSON.stringify({ threads: threads.length, replies: totalReplies, authors, pages, boxes: boards.length, out }));
