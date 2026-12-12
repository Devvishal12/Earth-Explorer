import {query} from './city-data.js';

const wiki = 'https://en.wikipedia.org';
const $ = selector => document.querySelector(selector);

export function pageUrl(title) {
  return wiki + '/wiki/' + encodeURIComponent(title.replaceAll(' ', '_'));
}

export function link(label, href) {
  const anchor = document.createElement('a');
  anchor.textContent = label;
  anchor.href = href;
  return anchor;
}

export function imageFigure(src, filename, label) {
  const url = new URL(src, wiki);
  if (url.protocol !== 'https:' || !['thumb.wikimedia.org','upload.wikimedia.org'].includes(url.hostname)) return null;
  const figure = document.createElement('figure');
  const img = new Image();
  img.alt = label;
  img.loading = 'lazy';
  img.src = url.href;
  const caption = document.createElement('figcaption');
  caption.append(link('Photo credit', 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(filename.replaceAll(' ','_'))));
  figure.append(img, caption);
  return figure;
}

export function parseDocument(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

export function sectionPhoto(doc, title) {
  for (const img of doc.querySelectorAll('figure img, .thumb img')) {
    const filename = img.closest('a')?.getAttribute('href')?.match(/(?:^|\/)File:([^#?]+)/)?.[1];
    if (!filename || !/\.(?:jpe?g|webp)$/i.test(filename) || /(?:map|flag|logo|diagram)/i.test(filename)) continue;
    const url = img.getAttribute('srcset')?.trim().split(/\s+/)[0] || img.getAttribute('src');
    const figure = imageFigure(url, decodeURIComponent(filename), title);
    if (figure) return figure;
  }
  return null;
}

export async function parseArticle(title, properties, section, signal = AbortSignal.timeout(13000)) {
  const data = await query(wiki, {
    action:'parse', page:title, prop:properties, ...(section ? {section} : {}),
  }, signal);
  return data.parse;
}

export async function showSection(article, items, slug, pattern) {
  const section = $('#' + slug);
  const copy = section.querySelector('p');
  const entry = items.find(item => pattern.test(item.line));
  try {
    if (entry) {
      const doc = parseDocument((await parseArticle(article.title, 'text', entry.index)).text);
      for (const paragraph of doc.querySelectorAll('p')) {
        if (paragraph.closest('table, figure, aside')) continue;
        paragraph.querySelectorAll('.reference,.mw-editsection').forEach(node => node.remove());
        const value = paragraph.textContent.replace(/\s+/g,' ').trim();
        if (value.length < 75) continue;
        const sentences = [...new Intl.Segmenter('en',{granularity:'sentence'}).segment(value)];
        copy.textContent = sentences.slice(0,3).map(item=>item.segment).join('').trim();
        const photo = sectionPhoto(doc, article.title + ' · ' + entry.line);
        if (photo) section.insertBefore(photo, copy);
        section.append(link('Read the full section', pageUrl(article.title) + '#' + encodeURIComponent(entry.anchor)));
        return;
      }
    }
  } catch { /* The city article remains available below. */ }
  copy.textContent = 'A summary is unavailable for this section.';
  section.append(link('Open the city article',pageUrl(article.title)));
}

export function appendPlaceFigures(doc, grid) {
  for (const image of [...doc.querySelectorAll('figure, .thumb')].slice(0,8)) {
    const label = image.querySelector('figcaption, .thumbcaption')?.textContent.trim();
    if (!label || label.length < 4) continue;
    const container = doc.createElement('div');
    container.append(image.cloneNode(true));
    const figure = sectionPhoto(container,label);
    if (!figure) continue;
    const caption = figure.querySelector('figcaption');
    caption.prepend(label, ' · ');
    grid.append(figure);
    if (grid.childElementCount >= 3) break;
  }
}

