const byId = id => document.getElementById('ocean-' + id);
const depthSlider = byId('depth-slider');
const numberFormat = new Intl.NumberFormat('en');
const zones = [
  {from:0, temperature:25, name:'Sunlight zone', color:'#135779', light:'Sunlight supports photosynthesis.', life:'Phytoplankton, tuna and jellyfish.'},
  {from:200, temperature:12, name:'Twilight zone', color:'#17446b', light:'Faint sunlight remains, generally too weak for photosynthesis.', life:'Lanternfish, bristlemouths and some squid.'},
  {from:1000, temperature:4, name:'Midnight zone', color:'#243359', light:'No sunlight reaches this zone. Some animals produce their own light.', life:'Deep-sea anglerfish, gulper eels and other deep-water animals.'},
  {from:4000, temperature:2, name:'Abyssal zone', color:'#242744', light:'No sunlight reaches these waters.', life:'Sea cucumbers, brittle stars and other animals feed on or near the seafloor.'},
  {from:6000, temperature:2, name:'Hadal zone', color:'#211b35', light:'Complete darkness apart from light produced by organisms.', life:'Amphipods and microbes live in deep trenches. Some snailfish inhabit shallower parts of this zone.'},
];

function updateDepth(depth = depthSlider.valueAsNumber) {
  depthSlider.value = depth;
  const nextIndex = zones.findIndex(zone => zone.from > depth);
  const zone = zones[nextIndex === -1 ? zones.length - 1 : nextIndex - 1];
  const next = zones[nextIndex];
  const temperature = next
    ? zone.temperature + (next.temperature - zone.temperature) * (depth - zone.from) / (next.from - zone.from)
    : zone.temperature;
  const value = `${numberFormat.format(depth)} m`;
  byId('depth-value').textContent = value;
  depthSlider.setAttribute('aria-valuetext', `${value}, ${zone.name}`);
  byId('depth-zone').textContent = zone.name;
  byId('depth-light').textContent = zone.light;
  byId('depth-temperature').textContent = `About ${Math.round(temperature)} °C`;
  byId('depth-life').textContent = depth >= 9000
    ? 'Amphipods and microbes are examples of life found at these trench depths.'
    : zone.life;
  byId('depth-reading').style.setProperty('--water-color', zone.color);
}

depthSlider.addEventListener('input', () => updateDepth());
for (const button of byId('depth').querySelectorAll('[data-depth]')) {
  button.addEventListener('click', () => updateDepth(Number(button.dataset.depth)));
}
updateDepth();

const requested = new URLSearchParams(location.search).get('depth');
if (requested && Number.isFinite(Number(requested))) updateDepth(Number(requested));
