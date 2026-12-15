// Shared article helpers. Topics store each article as
// [title, category, description, source, image, body].
// Older entries have only the first four fields.

const allowedTags = new Set(['P', 'BR', 'HR', 'H3', 'H4', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'A', 'SPAN']);
const allowedStyles = {
  'font-family': /^[\w\s"',.-]+$/,
  'font-size': /^[\w.%\s-]+$/,
  'font-weight': /^(normal|bold|bolder|lighter|[1-9]00)$/i,
  'font-style': /^(normal|italic|oblique)$/i,
  'text-decoration': /^(none|underline|line-through|overline)(\s+(underline|line-through|overline))*$/i,
  'color': /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i,
};
const fontSizes = ['', 'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large'];

export function articleData(entry) {
  if (Array.isArray(entry)) {
    return {
      title: String(entry[0] ?? ''),
      group: String(entry[1] ?? ''),
      description: String(entry[2] ?? ''),
      source: String(entry[3] ?? ''),
      image: String(entry[4] ?? ''),
      body: String(entry[5] ?? ''),
    };
  }
  if (entry && typeof entry === 'object') {
    return {
      title: String(entry.title ?? ''),
      group: String(entry.group ?? entry.category ?? ''),
      description: String(entry.description ?? ''),
      source: String(entry.source ?? ''),
      image: String(entry.image ?? ''),
      body: String(entry.body ?? ''),
    };
  }
  return {title: String(entry ?? ''), group: '', description: '', source: '', image: '', body: ''};
}

export function articlePlainText(entry) {
  const {description, body} = articleData(entry);
  return (description + ' ' + String(body).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeText = text => text
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');
const escapeAttribute = text => escapeText(text).replace(/"/g, '&quot;');

function cleanStyle(style) {
  const rules = [];
  for (const part of String(style).split(';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const property = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).trim();
    if (allowedStyles[property]?.test(value)) rules.push(property + ': ' + value);
  }
  return rules.join('; ');
}

function cleanNode(node) {
  if (node.nodeType === 3) return escapeText(node.textContent);
  if (node.nodeType !== 1) return '';
  const tag = node.tagName.toUpperCase();
  const children = [...node.childNodes].map(cleanNode).join('');
  if (tag === 'DIV') return children.trim() ? `<p>${children}</p>` : '';
  if (tag === 'FONT') {
    const style = [];
    if (node.getAttribute('face')) style.push('font-family: ' + node.getAttribute('face'));
    if (node.getAttribute('size')) style.push('font-size: ' + (fontSizes[Number(node.getAttribute('size'))] || 'medium'));
    if (node.getAttribute('color')) style.push('color: ' + node.getAttribute('color'));
    const cleaned = cleanStyle(style.join('; '));
    return cleaned ? `<span style="${escapeAttribute(cleaned)}">${children}</span>` : children;
  }
  if (!allowedTags.has(tag)) return children;
  if (tag === 'BR' || tag === 'HR') return `<${tag.toLowerCase()}>`;
  if (tag === 'A') {
    const href = (node.getAttribute('href') || '').trim();
    const safe = /^https?:\/\//i.test(href) || /^[a-z0-9-]+\.html(?:#[\w-]+)?$/i.test(href) || /^#[\w-]+$/.test(href);
    if (!safe || !href) return children;
    return `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">${children}</a>`;
  }
  if (tag === 'SPAN') {
    const style = cleanStyle(node.getAttribute('style') || '');
    return style ? `<span style="${escapeAttribute(style)}">${children}</span>` : children;
  }
  return `<${tag.toLowerCase()}>${children}</${tag.toLowerCase()}>`;
}

export function sanitizeArticleHtml(html) {
  if (!html) return '';
  const text = String(html);
  if (typeof DOMParser === 'undefined') {
    return escapeText(text.replace(/<[^>]*>/g, ' ')).trim();
  }
  const doc = new DOMParser().parseFromString('<body><div>' + text + '</div></body>', 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';
  return [...root.childNodes].map(cleanNode).join('').trim();
}
