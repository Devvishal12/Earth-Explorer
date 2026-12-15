// Regenerates the topic hub pages (geography.html, history.html, ...) from
// sections.js + topics.js, preserving each hub's legacy <style> block and
// optional topic-photo figure.
//
// Usage:
//   node tools/build-pages.mjs            -> write hubs into the repo
//   node tools/build-pages.mjs --check    -> regenerate in memory and diff against the repo
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');

function loadModule(file, names) {
  const code = readFileSync(join(ROOT, file), 'utf8').replace(/export\s+(const|let|var|function|class)\s/g, '$1 ');
  return new Function(`${code}\nreturn {${names.join(',')}};`)();
}

const { topicSections, sectionPage } = loadModule('sections.js', ['topicSections', 'sectionPage']);
const { topics } = loadModule('topics.js', ['topics']);

const HEADER = `<header><div class="shell"><div class="bar"><a class="brand" href="./"><span class="brand-mark" aria-hidden="true"></span> Earth Explorer</a><div class="atlas-header-actions"><button class="theme-toggle" data-theme-toggle type="button" aria-label="Dark mode" aria-pressed="false"><span aria-hidden="true"></span></button><a class="topic-globe" href="globe.html">3D Globe</a></div></div><nav id="earth-nav" aria-label="Earth topics"></nav></div></header>`;
const FOOTER = `<footer><div class="shell">Earth Explorer · Source links are included with each entry.</div></footer>`;

function extract(file, regex) {
  const html = readFileSync(join(ROOT, file), 'utf8');
  const match = html.match(regex);
  return match ? match[0] : '';
}

// legacy per-topic style block and optional hero figure are preserved as-is
function legacyParts(file) {
  const html = readFileSync(join(ROOT, file), 'utf8');
  const style = html.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? '<style>\n\n</style>';
  const figure = html.match(/<figure class="topic-photo">[\s\S]*?<\/figure>/)?.[0] ?? '';
  return { style, figure };
}

function buildHub(topic) {
  const file = `${topic}.html`;
  const meta = topics[topic];
  if (!meta) throw new Error(`no topic metadata for ${topic}`);
  const sections = topicSections[topic] ?? [];
  const { style, figure } = legacyParts(file);
  const cssLinks = [...readFileSync(join(ROOT, file), 'utf8').matchAll(/<link rel="stylesheet" href="[^"]+">/g)].map(m => m[0]);

  const cards = sections
    .map(s => `      <a class="topic-card" href="${sectionPage(topic, s.slug)}"><h3>${s.title}</h3><p>${s.summary}</p></a>`)
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta.title} | Earth Explorer</title><script src="theme.js"></script>${cssLinks.join('')}<script type="module" src="earth.js"></script>${style}</head>
<body data-topic="${topic}">
${HEADER}
<main class="shell"><div class="page-head"><a class="back" href="./">← Earth Explorer</a><h1>${meta.title}</h1><p>${meta.summary}</p></div>
${figure}
<nav class="topic-sections" aria-label="${meta.title} sections">
${cards}
</nav>
</main>
${FOOTER}
</body>
</html>
`;
}

const escapeAttr = text => text.replace(/&/g, '&amp;');

function buildArticlePage(topic, section) {
  const file = sectionPage(topic, section.slug);
  const meta = topics[topic];
  const current = readFileSync(join(ROOT, file), 'utf8');
  const style = current.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? '<style>\n\n</style>';
  const cssLinks = [...current.matchAll(/<link rel="stylesheet" href="[^"]+">/g)].map(m => m[0]);

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${section.title} | ${meta.title} | Earth Explorer</title><script src="theme.js"></script>${cssLinks.join('')}<script type="module" src="earth.js"></script>${style}</head>
<body data-topic="${topic}" data-section="${section.slug}">
${HEADER}
<main class="shell"><div class="page-head"><a class="back" href="${topic}.html">← ${meta.title}</a><h1>${section.title}</h1><p>${section.summary}</p></div>
<nav class="section-nav" id="section-nav" aria-label="${meta.title} sections"></nav>
<section id="entries" aria-label="${escapeAttr(section.title)}"></section>
</main>
${FOOTER}

</body>
</html>
`;
}

const outputs = new Map();
for (const topic of Object.keys(topicSections)) {
  outputs.set(`${topic}.html`, buildHub(topic));
  for (const section of topicSections[topic]) {
    if (section.slug !== 'articles') continue;
    outputs.set(sectionPage(topic, section.slug), buildArticlePage(topic, section));
  }
}

let mismatches = 0;
for (const [file, generated] of outputs) {
  const current = readFileSync(join(ROOT, file), 'utf8');
  if (generated === current) {
    console.log(`ok    ${file}`);
    continue;
  }
  mismatches++;
  if (CHECK) {
    console.log(`DIFF  ${file}`);
    const g = generated.split('\n');
    const c = current.split('\n');
    for (let i = 0; i < Math.max(g.length, c.length); i++) {
      if (g[i] !== c[i]) {
        console.log(`  line ${i + 1}\n  expected: ${JSON.stringify(g[i])}\n  current : ${JSON.stringify(c[i])}`);
        break;
      }
    }
  } else {
    writeFileSync(join(ROOT, file), generated);
    console.log(`wrote ${file}`);
  }
}

console.log(mismatches ? `\n${mismatches} page(s) differ` : `\nall ${outputs.size} generated pages match`);

