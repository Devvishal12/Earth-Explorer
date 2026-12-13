const species = [
  {
    id:'hawksbill-turtle', name:'Hawksbill turtle', scientific:'Eretmochelys imbricata',
    habitat:'reef', site:'Gulf of Mannar, India · coral reefs', point:[9.03,79.05],
    description:'Adults often forage for sponges on tropical coral reefs. They also use rocky areas and other shallow coastal habitats.',
    conservation:'Endangered under the U.S. Endangered Species Act (ESA).',
    photo:'dam-migration/hawksbill_sea_turtle.jpg', credit:'U.S. Fish and Wildlife Service',
  },
  {
    id:'green-turtle', name:'Green turtle', scientific:'Chelonia mydas',
    habitat:'reef', site:'Great Barrier Reef, Australia · reef and seagrass habitat', point:[-18.25,147.3],
    description:'Juveniles and adults use shallow coastal feeding grounds, including seagrass beds and reefs. Adults feed mainly on seagrass and algae.',
    conservation:'Endangered or Threatened under the U.S. ESA, depending on the population.',
    photo:'dam-migration/green_sea_turtle.jpg', credit:'NOAA Pacific Islands Fisheries Science Center',
  },
  {
    id:'smalltooth-sawfish', name:'Smalltooth sawfish', scientific:'Pristis pectinata',
    habitat:'mangrove', site:'Southwest Florida, United States · mangrove nursery habitat', point:[25.72,-81.33],
    description:'Young sawfish use shallow estuaries and the sheltered edges of red mangrove forests. Larger individuals can move into deeper coastal waters.',
    conservation:'Endangered under the U.S. ESA.',
    photo:'dam-migration/750x500-smalltooth-sawfish-noaa.jpg', credit:'NOAA Fisheries',
  },
  {
    id:'giant-manta-ray', name:'Giant manta ray', scientific:'Mobula birostris',
    habitat:'open-ocean', site:'Northern Gulf of Mexico · offshore waters near Flower Garden Banks', point:[27.9,-93.7],
    description:'A plankton feeder found in tropical, subtropical and temperate seas. It travels through offshore waters and also visits coastal feeding sites and reefs.',
    conservation:'Threatened under the U.S. ESA.',
    photo:'dam-migration/manta_ray_flower_garden_banks.jpg', credit:'NOAA / George Schmahl',
  },
  {
    id:'blue-whale', name:'Blue whale', scientific:'Balaenoptera musculus',
    habitat:'open-ocean', site:'Monterey Bay, United States · offshore feeding waters', point:[36.8,-122.6],
    description:'Blue whales live in oceans around the world. Many populations migrate between areas where krill are abundant and warmer breeding waters.',
    conservation:'Endangered under the U.S. ESA.',
    photo:'2021-02/750x500-blue-whale.jpg', credit:'NOAA Fisheries',
  },
];

export function addMarineLife(L, map, animate) {
  const byId = id => document.getElementById('marine-' + id);
  const habitat = byId('habitat');
  const picker = byId('species');
  const status = byId('status');
  const profile = byId('profile');
  const photo = byId('photo');
  const figure = byId('figure');
  const mapLayer = map && L.layerGroup().addTo(map);
  const pins = new Map();
  const noaa = 'https://www.fisheries.noaa.gov';
  let active;

  function showSpecies(entry) {
    pins.get(active)?.getElement()?.classList.remove('is-selected');
    active = entry?.id;
    profile.hidden = !entry;
    if (!entry) return;
    pins.get(entry.id)?.getElement()?.classList.add('is-selected');
    picker.value = entry.id;
    byId('name').textContent = entry.name;
    byId('scientific').textContent = entry.scientific;
    byId('place').textContent = entry.site;
    byId('description').textContent = entry.description;
    byId('conservation').textContent = entry.conservation;
    const source = `${noaa}/species/${entry.id}`;
    byId('source').href = source;
    byId('credit').href = source;
    byId('credit').textContent = `Photo · ${entry.credit}`;
    photo.alt = entry.name;
    figure.hidden = false;
    photo.src = `${noaa}/s3/${entry.photo}`;
    byId('name').focus({preventScroll:true});
    profile.scrollIntoView({block:'nearest', behavior:animate ? 'smooth' : 'auto'});
  }

  function updateHabitat() {
    const choice = habitat.value;
    const visible = species.filter(entry => choice === 'all' || entry.habitat === choice);
    showSpecies(null);
    mapLayer?.clearLayers();
    pins.clear();
    picker.replaceChildren(new Option('Choose a species', ''), ...visible.map(entry => new Option(entry.name, entry.id)));
    picker.disabled = !visible.length;

    if (mapLayer) {
      for (const entry of visible) {
        const pin = L.marker(entry.point, {
          title:`${entry.name} · ${entry.site}`,
          alt:`${entry.name} · ${entry.site}`,
          zIndexOffset:500,
          icon:L.divIcon({
            className:'marine-pin',
            iconSize:[30,30],
            html:`<span class="ocean-habitat-marker ${entry.habitat}" aria-hidden="true"></span>`,
          }),
        }).bindTooltip(entry.name).on('click', () => showSpecies(entry)).addTo(mapLayer);
        pins.set(entry.id, pin);
      }
      if (visible.length) {
        map.fitBounds(visible.map(entry => entry.point), {padding:[28,28], maxZoom:6, animate});
      }
    }
    status.textContent = visible.length
      ? `${visible.length} featured ${visible.length === 1 ? 'species profile' : 'species profiles'}. ${map ? 'Select a marker or choose a species.' : 'Choose a species from the list.'}`
      : 'Choose a habitat to see example sites. Markers show featured locations within a species’ range.';
  }

  photo.addEventListener('error', () => { figure.hidden = true; });
  picker.addEventListener('change', () => showSpecies(species.find(entry => entry.id === picker.value)));
  habitat.addEventListener('change', updateHabitat);
  updateHabitat();
}
