import {countryCatalog, populationCatalog, display, density} from './geography-data.js';

const byId = id => document.getElementById('geo-' + id);

async function initializeComparison() {
  const [countries, populations] = await Promise.all([
    countryCatalog,
    populationCatalog,
  ]);
  const table = document.createElement('table');

  function row(parent, values) {
    const line = parent.insertRow();
    for (const [index, value] of values.entries()) {
      const header = parent === table.tHead || index === 0;
      const cell = document.createElement(header ? 'th' : 'td');
      if (header) cell.scope = parent === table.tHead ? 'col' : 'row';
      cell.textContent = value;
      line.append(cell);
    }
  }

  function compare() {
    const [first, second] = ['first', 'second'].map(id => countries.find(country => country.id === byId(id).value));
    if (!first || !second) return;
    table.replaceChildren();
    row(table.createTHead(), ['Measure', first.name, second.name]);
    const body = table.createTBody();
    row(body, ['Region', first.region, second.region]);
    row(body, ['Area (km²)', display(first.area), display(second.area)]);
    const populationLabel = country => {
      const record = populations[country.id];
      return record ? display(record[0]) + ' (' + record[1] + ')' : 'Unavailable';
    };
    row(body, ['Population', populationLabel(first), populationLabel(second)]);
    row(body, ['People per km²', display(density(first, populations)), display(density(second, populations))]);
    byId('comparison').replaceChildren(table);
  }

  for (const [id, value] of [['first', 'IND'], ['second', 'JPN']]) {
    byId(id).append(...countries.map(country => new Option(country.name, country.id)));
    byId(id).value = value;
    byId(id).addEventListener('change', compare);
  }
  compare();
}

initializeComparison().catch(() => {
  byId('comparison').textContent = 'Country comparison is unavailable right now. Reload the page to try again.';
});
