import MarkdownIt from 'markdown-it';

/** Mirrors the rules the live forum used, so archived bodies keep their original shape. */
const markdown = new MarkdownIt({ html: false, breaks: true, linkify: false, maxNesting: 20 });
const base = 'https://archive.invalid/';

markdown.validateLink = href => {
  try { return ['http:', 'https:', 'mailto:'].includes(new URL(href, base).protocol); }
  catch { return false; }
};

const deadHosts = new Set(['cortico-box.zhiyuhub.top', 'box-hk.d0nk.top']);

const link = markdown.renderer.rules.link_open || ((tokens, index, options, env, self) => self.renderToken(tokens, index, options));
markdown.renderer.rules.link_open = (tokens, index, options, env, self) => {
  const token = tokens[index], href = token.attrGet('href');
  if (href) { token.attrSet('target', '_blank'); token.attrSet('rel', 'noopener noreferrer'); }
  return link(tokens, index, options, env, self);
};

const image = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, index, options, env, self) => {
  const token = tokens[index], src = token.attrGet('src');
  let url;
  try { url = new URL(src, base); } catch { return markdown.utils.escapeHtml(token.content); }
  if (!['http:', 'https:'].includes(url.protocol) || deadHosts.has(url.host)) return '<span class="dead-photo">（照片原链接随服务器关闭，已不可访问）</span>';
  token.attrSet('loading', 'lazy'); token.attrSet('referrerpolicy', 'no-referrer');
  return image(tokens, index, options, env, self);
};

/** Dead photo links also appear as bare URLs in a few posts; mark them instead of linking nowhere. */
export function renderMarkdown(body) {
  return markdown.render(body ?? '').replace(
    /(?:https?:\/\/(?:cortico-box\.zhiyuhub\.top|box-hk\.d0nk\.top)\/api\/photos\/[^\s)<）"']+)/g,
    '<span class="dead-photo">（照片原链接随服务器关闭，已不可访问）</span>',
  );
}
