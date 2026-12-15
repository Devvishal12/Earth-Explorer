import {rockSamples} from './land-geology-data.js';
import {isPlaceBlocked} from './site-blocks.js';

const visibleRocks = rockSamples.filter(rock => !isPlaceBlocked(rock.name));

const byId = id => document.getElementById(id);
const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;

const stages = [
  ['Magma', 'Molten rock beneath the surface can cool and solidify. Underground cooling can form granite. Lava at the surface can cool into basalt.'],
  ['Igneous rock', 'At the surface, water, ice and wind weather the rock and transport its fragments as sediment.'],
  ['Sediment', 'Sand, mud and other particles accumulate. Burial compacts the layers, and minerals can cement the grains together.'],
  ['Sedimentary rock', 'If buried deeply or squeezed during mountain building, the rock can change under heat and pressure while staying solid.'],
  ['Metamorphic rock', 'Minerals or textures have changed in the solid state. Under suitable conditions, some of the rock can later melt, producing magma again.'],
];
const play = byId('rock-play');
let stage = 0;
let playback;
const steps = stages.map(([name], index) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.addEventListener('click', () => showStage(index));
  item.append(button);
  byId('rock-steps').append(item);
  return button;
});

function showStage(index) {
  stage = index;
  const [name, description] = stages[stage];
  byId('rock-stage-title').textContent = name;
  byId('rock-stage-copy').textContent = description;
  steps.forEach((step, i) => step.setAttribute('aria-pressed', i === stage));
  if (animate) byId('rock-stage').animate([{opacity:.35},{opacity:1}], {duration:250});
}

function nextStage() {
  showStage((stage + 1) % stages.length);
}

function toggleCycle() {
  if (playback) {
    clearInterval(playback);
    playback = undefined;
  } else {
    playback = setInterval(nextStage, 4500);
  }
  play.textContent = playback ? 'Pause cycle' : 'Play cycle';
  play.setAttribute('aria-pressed', Boolean(playback));
}

byId('rock-next').addEventListener('click', nextStage);
play.addEventListener('click', toggleCycle);
showStage(0);

const samplePanel = byId('rock-sample');
const sampleHeading = byId('rock-sample-name');
const samplePhoto = byId('rock-sample-photo');
const sampleFigure = byId('rock-sample-figure');
const sampleMapLink = byId('rock-sample-map');
const sampleButtons = new Map();

function setSampleFact(field, [text, label, url]) {
  const link = document.createElement('a');
  link.textContent = label;
  link.href = url;
  byId('rock-sample-' + field).replaceChildren(text, ' ', link);
}

function showSample(rock) {
  for (const [entry, button] of sampleButtons) button.setAttribute('aria-pressed', entry === rock);
  sampleHeading.textContent = rock.name;
  byId('rock-sample-type').textContent = rock.type;
  const [image, source, credit] = rock.photo;
  byId('rock-sample-credit').href = source;
  byId('rock-sample-credit').textContent = credit;
  samplePhoto.alt = rock.alt;
  sampleFigure.hidden = false;
  samplePhoto.src = image;
  setSampleFact('formation', rock.formation);
  setSampleFact('india', rock.india);
  setSampleFact('world', rock.world);
  sampleMapLink.href = 'land-landform-map.html?rock=' + encodeURIComponent(rock.name);
  samplePanel.hidden = false;
  sampleHeading.focus({preventScroll:true});
  samplePanel.scrollIntoView({block:'nearest', behavior:animate ? 'smooth' : 'auto'});
}

samplePhoto.addEventListener('error', () => { sampleFigure.hidden = true; });
for (const rock of visibleRocks) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = rock.name;
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-controls', samplePanel.id);
  button.addEventListener('click', () => showSample(rock));
  sampleButtons.set(rock, button);
  item.append(button);
  byId('rock-samples').append(item);
}

const requestedRock = new URLSearchParams(location.search).get('rock');
if (requestedRock) {
  const rock = visibleRocks.find(sample => sample.name === requestedRock);
  if (rock) showSample(rock);
}
