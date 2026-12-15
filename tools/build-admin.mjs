// Generates the per-topic admin pages (admin/geography.html, admin/history.html, ...)
// from the site's own topic and section maps, so the admin always mirrors the site.
//
// Usage:
//   node tools/build-admin.mjs            -> write pages
//   node tools/build-admin.mjs --check    -> diff against what is in the repo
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

const topicDatasets = {
  geography: [['landform-map.js', 'Mountains and Ganga river stops'], ['assets/atlas-volcanoes.json', 'Volcanoes']],
  history: [['history-explorer-data.js', 'History places, routes and polities'], ['assets/history-empires.json', 'History empires']],
  politics: [],
  culture: [['local-art-data.js', 'Local art traditions'], ['assets/world-festivals.json', 'World festivals'], ['assets/india-festivals.json', 'India festivals']],
  sea: [['ocean-places.js', 'Ocean and sea places']],
  land: [['land-geology-data.js', 'Landforms and rock samples'], ['landform-map.js', 'Mountains and Ganga river stops']],
  mysteries: [],
};

const escapeHtml = text => text
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function buildPage(topic) {
  const meta = topics[topic];
  if (!meta) throw new Error(`no topic metadata for ${topic}`);
  const sections = topicSections[topic] ?? [];
  const title = escapeHtml(meta.title);

  const sectionButtons = sections.map(section =>
    `        <button data-file="${sectionPage(topic, section.slug)}">${escapeHtml(section.title)}</button>`
  ).join('\n');
  const datasets = topicDatasets[topic] ?? [];
  const dataButtons = datasets.map(([file, label]) =>
    `        <button data-file="${file}">${escapeHtml(label)}</button>`
  ).join('\n');
  const dataSection = datasets.length ? `    <section id="topic-data" aria-labelledby="topic-data-heading">
      <h2 id="topic-data-heading">${title} map data</h2>
      <p class="muted">Add, edit or remove the places shown on this topic’s maps.</p>
      <div class="admin-files">
${dataButtons}
      </div>
    </section>
` : '';
  const dataLink = datasets.length ? `\n      <a href="#topic-data">Map data</a>` : '';

  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title} admin · Earth Explorer</title>
<script src="/theme.js"></script>
<link rel="stylesheet" href="/earth.css">
<link rel="stylesheet" href="/admin/admin.css">
<body data-admin-topic="${topic}">
<main class="shell">
  <a href="/admin">← All admin pages</a>
  <h1>${title} administration</h1>
  <p class="muted">${escapeHtml(meta.summary)}</p>
  <form id="login" class="admin-panel">
    <h2>Connect GitHub</h2>
    <p>Use a fine-grained token for Earth-Explorer with Contents read and write access. The token stays in memory for this tab.</p>
    <div class="admin-row"><label>GitHub token<input type="password" id="token" required autocomplete="off"></label><button>Connect</button></div>
    <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">Create a GitHub token ↗</a>
  </form>
  <p id="status" role="status" aria-live="polite"></p>
  <section id="workspace" class="admin-panel" hidden aria-label="${title} editor">
    <nav class="admin-nav" aria-label="Admin sections">
      <a href="#topic-files">${title} pages</a>${dataLink}
      <a href="#topic-articles">Articles</a>
      <a href="#open">Open a file</a>
    </nav>
    <section id="topic-files" aria-labelledby="topic-files-heading">
      <h2 id="topic-files-heading">${title} pages</h2>
      <p class="muted">Open a page to edit its content, then publish it to GitHub main.</p>
      <div class="admin-files">
        <button id="disconnect">Disconnect</button>
        <button data-file="${topic}.html">Topic overview page</button>
${sectionButtons}
      </div>
    </section>
    ${dataSection}    <section id="topic-articles" aria-labelledby="topic-articles-heading">
      <h2 id="topic-articles-heading">${title} articles</h2>
      <p class="muted">These articles appear on the ${title} pages of the site.</p>
      <div class="admin-files">
        <button data-file="topics.js">Edit ${title} articles</button>
      </div>
    </section>
    <form id="open" class="admin-row" aria-label="Open a repository file"><label>Map data, media or site file<input id="path" list="files" required placeholder="Search repository files"></label><datalist id="files"></datalist><button>Open file</button></form>
    <section id="editor" hidden aria-label="File editor">
      <h2 id="filename"></h2>
      <p class="muted">Drafts stay on this browser. Publishing commits to GitHub main and uses the site’s configured deployment.</p>
      <div id="settings" class="admin-row" hidden></div>
      <section id="entries" hidden aria-label="Content editor"></section>
      <details class="admin-source" id="source-details">
        <summary>Source code (advanced)</summary>
        <label id="source-label">Source<textarea id="source" spellcheck="false"></textarea></label>
      </details>
      <label>Replace with a file<input type="file" id="upload"></label>
      <div class="admin-row">
        <button id="draft">Save local draft</button>
        <button id="restore">Load local draft</button>
        <button id="publish" disabled>Publish to main</button>
        <button id="remove">Delete file</button>
      </div>
    </section>
  </section>
</main>
<script type="module" src="/admin/editor.js"></script>
`;
}

let mismatches = 0;
for (const topic of Object.keys(topicSections)) {
  const file = join(ROOT, `admin/${topic}.html`);
  const generated = buildPage(topic);
  let current = null;
  try { current = readFileSync(file, 'utf8'); } catch {}
  if (current === generated) {
    console.log(`ok    admin/${topic}.html`);
    continue;
  }
  mismatches++;
  if (CHECK) {
    console.log(`DIFF  admin/${topic}.html${current ? '' : ' (missing)'}`);
  } else {
    writeFileSync(file, generated);
    console.log(`wrote admin/${topic}.html`);
  }
}
console.log(mismatches ? `\n${mismatches} page(s) differ` : '\nall topic admin pages match');
