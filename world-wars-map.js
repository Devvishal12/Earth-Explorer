import {getPlaceData} from './place-data.js';

const westernTrenches = [[51.15,2.74],[50.85,2.89],[50.34,2.88],[49.46,2.99],[49.18,4.20],[49.17,5.35],[48.05,7.1],[47.51,7.26]];
const occupied = '#b84e64';
const gains = '#258e83';
const changes = '#7761ba';
const europeanView = [[29,-13],[62,54]];
const pacificView = [[-13,87],[52,205]];
const worldView = [[-28,-169],[66,175]];

// Generalized teaching overlays at selected moments, using [latitude, longitude].
const snapshots = {
  1914: {
    period:'December 1914', note:'Germany occupied most of Belgium and parts of northern France. The Western Front solidified after the Marne and the Race to the Sea.',
    fronts:[['Western Front',westernTrenches],['Eastern Front',[[54.4,22.6],[53.2,21.9],[51.7,19.4],[50.3,19.1],[49.2,20.8]]]],
    areas:[['German-occupied Belgium and northern France',occupied,[[51.39,3.33],[51.42,5.1],[50.76,6.1],[50.02,5.88],[49.16,5.38],[49.23,4.2],[49.55,2.9],[50.79,2.9],[51.14,2.74]]]],
    battles:['marne'],
  },
  1915: {
    period:'Autumn 1915', note:'The Central Powers pushed Russian forces out of much of Poland. Allied troops remained on the Gallipoli peninsula into the winter.',
    fronts:[['Western Front',westernTrenches],['Eastern Front after the Great Retreat',[[56.9,24.2],[55.4,26.1],[53.8,26.1],[52.2,25.3],[50.7,25.1],[48.6,25.7]]],['Gallipoli front',[[40.29,26.32],[40.18,26.32],[40.05,26.20]]]],
    areas:[['Central Powers’ advances in the east',occupied,[[54.6,22.8],[56.9,24.2],[55.4,26.1],[53.8,26.1],[52.2,25.3],[50.7,25.1],[49.0,24.7],[49.6,20.2],[51.7,19.2],[53.2,22.2]]]],
    battles:['gallipoli'],
  },
  1916: {
    period:'Autumn 1916', note:'The Western Front barely shifted at Verdun and the Somme. Russia regained ground in Galicia and Bukovina during the Brusilov Offensive.',
    fronts:[['Western Front',westernTrenches],['Eastern Front after the Brusilov Offensive',[[56.9,24.2],[55.4,26.1],[53.8,26.0],[51.0,24.7],[50.0,24.5],[48.0,24.7]]]],
    areas:[['Russian gains in Galicia and Bukovina',gains,[[51.05,24.7],[50.5,24.8],[48.0,24.7],[47.75,25.5],[48.55,26.1],[50.25,25.55]]]],
    battles:['verdun'],
  },
  1917: {
    period:'Late 1917', note:'Allied gains in the west included Vimy Ridge. In the Middle East, British and Commonwealth forces advanced through Gaza and took Jerusalem in December.',
    fronts:[['Western Front',westernTrenches],['Palestine front',[[31.55,34.48],[31.82,35.02],[31.88,35.24],[31.50,35.35]]]],
    areas:[['British advance into southern Palestine',gains,[[30.99,34.24],[31.55,34.48],[31.86,34.99],[31.84,35.28],[31.46,35.37],[31.02,34.91]]]],
    battles:['vimy'],
  },
  1918: {
    period:'September–November 1918', note:'The Treaty of Brest-Litovsk took Russia out of the war in March. The Allied Hundred Days Offensive forced German armies back across northern France and Belgium before the November armistice.',
    fronts:[['Western Front near the armistice',[[51.33,4.31],[50.85,4.47],[50.46,4.85],[50.03,4.92],[49.71,5.3],[49.11,5.31],[48.05,7.1],[47.51,7.26]]]],
    areas:[['Allied recovery during the Hundred Days',gains,[[51.15,2.74],[51.33,4.31],[50.85,4.47],[50.46,4.85],[50.03,4.92],[49.71,5.3],[49.11,5.31],[49.18,4.2],[49.46,2.99],[50.34,2.88],[50.85,2.89]]],['Eastern territories affected by Brest-Litovsk',changes,[[59.4,24.1],[59.3,28.3],[56.2,29.8],[52.8,29.3],[50.8,31.0],[46.1,30.0],[47.8,25.8],[53.0,23.3],[55.0,21.2]]]],
    battles:['meuse'],
  },
  1939: {
    period:'September–October 1939', note:'Germany and the Soviet Union invaded Poland from opposite sides and partitioned the country. The war between China and Japan had already begun in 1937.',
    fronts:[['Poland partition line',[[54.25,23.1],[53.26,22.36],[52.38,22.8],[51.94,23.6],[50.21,23.4],[49.35,22.62]]]],
    areas:[['German-occupied western Poland',occupied,[[54.7,18.5],[54.25,23.1],[52.38,22.8],[50.21,23.4],[49.35,22.62],[49.4,19.7],[50.8,15.5],[53.8,14.4]]],['Soviet-occupied eastern Poland',changes,[[54.25,23.1],[55.06,26.1],[52.9,28.1],[51.5,27.7],[50.3,27.4],[48.45,25.8],[49.35,22.62],[50.21,23.4],[52.38,22.8]]]],
    battles:['poland'],
  },
  1940: {
    period:'Summer–autumn 1940', note:'Germany occupied northern and western France. The French armistice demarcation line divided the occupied zone from the part governed from Vichy.',
    fronts:[['French armistice demarcation line',[[46.35,-1.08],[46.46,0.48],[46.64,1.75],[46.72,3.49],[46.75,4.95],[46.24,6.1]]]],
    areas:[['German occupation zone in France',occupied,[[48.4,-4.6],[49.45,-1.8],[51.05,2.48],[49.4,6.7],[48.42,7.55],[46.24,6.1],[46.75,4.95],[46.72,3.49],[46.64,1.75],[46.46,0.48],[46.35,-1.08],[43.4,-1.55],[44.17,-1.24],[46.12,-1.2]]]],
    battles:['britain'],
  },
  1941: {
    period:'December 1941', note:'German armies reached the approaches to Moscow before a Soviet counteroffensive. Japan attacked Pearl Harbor and began offensives across Southeast Asia and the Pacific.',
    fronts:[['Eastern Front during the Moscow campaign',[[59.7,31.1],[57.1,33.0],[55.8,36.1],[54.4,37.1],[52.1,36.3],[50.0,36.2],[47.2,38.9]]]],
    areas:[['Selected German advances into the Soviet Union',occupied,[[56.1,23.5],[59.7,31.1],[57.1,33],[55.8,36.1],[54.4,37.1],[52.1,36.3],[50.0,36.2],[47.2,38.9],[46.0,32.6],[48.3,25.0],[51.4,23.6]]]],
    battles:['pearl'],
  },
  1942: {
    period:'Mid to late 1942', note:'Axis forces reached Stalingrad and the approaches to Egypt. Japan controlled much of maritime Southeast Asia, but its fleet suffered a major defeat at Midway.',
    fronts:[['Eastern Front at the Volga',[[55.8,34.4],[53.1,36.4],[51.7,39.1],[49.0,43.1],[48.7,44.5],[45.0,44.8],[43.8,43.4]]],['North African front at El Alamein',[[30.83,28.95],[30.57,28.85],[30.13,28.67]]]],
    areas:[['Selected Axis advances toward the Don and Volga',occupied,[[52.8,36.4],[51.7,39.1],[49.0,43.1],[48.7,44.5],[45.0,44.8],[43.8,43.4],[46.0,37.6],[48.5,36.2],[50.4,36.0]]],['Japanese-held areas in Malaya and the Dutch East Indies',occupied,[[6.7,100.1],[5.5,104.5],[7.5,117.7],[0.0,130.2],[-8.8,127.4],[-9.2,115.0],[-6.1,105.0],[0.0,98.5]]]],
    battles:['midway','stalingrad'],
  },
  1943: {
    period:'September–December 1943', note:'Soviet forces took the initiative after Stalingrad and Kursk. The Allies took Sicily and established a foothold in southern mainland Italy.',
    fronts:[['Eastern Front after Soviet summer and autumn advances',[[59.4,29.7],[56.0,31.0],[54.4,31.0],[52.0,30.5],[50.45,30.1],[48.5,33.6],[46.8,33.4]]],['Italian front near the Gustav Line',[[41.22,13.53],[41.49,13.84],[41.86,14.15],[42.36,14.41]]]],
    areas:[['Allied-held southern Italy and Sicily',gains,[[41.22,13.53],[42.36,14.41],[41.6,16.3],[40.1,18.6],[38.0,16.4],[36.64,15.18],[37.66,12.42],[38.42,13.17],[40.4,14.0]]]],
    battles:['stalingrad'],
  },
  1944: {
    period:'July–September 1944', note:'The Normandy landings opened a western front. The Soviet offensive liberated most of Belarus, while Allied forces in India repelled the Japanese offensive at Imphal and Kohima earlier that year.',
    fronts:[['Western Allied advance after Normandy',[[49.9,1.0],[49.12,1.64],[48.9,2.5],[47.7,2.55]]],['Eastern Front after Operation Bagration',[[56.5,25.3],[54.58,24.0],[53.3,23.02],[52.18,21.25],[50.6,21.8]]],['Imphal–Kohima theater',[[25.67,94.11],[25.15,94.0],[24.82,94.1],[24.24,94.25]]]],
    areas:[['Allied advance across Normandy to Paris',gains,[[49.7,-1.82],[49.44,-.19],[49.9,1.0],[49.12,1.64],[48.9,2.5],[47.7,2.55],[47.8,-.55],[48.5,-1.72]]],['Soviet advance through Belarus',gains,[[55.7,27.9],[53.8,31.0],[51.8,30.5],[51.5,25.7],[52.18,21.25],[53.3,23.02],[54.58,24.0],[56.5,25.3]]]],
    battles:['omaha','imphal'],
  },
  1945: {
    period:'April–September 1945', note:'Allied armies advanced into Germany, which surrendered in May. In the Pacific, U.S. forces took Okinawa. Japan signed the instrument of surrender in Tokyo Bay on 2 September.',
    fronts:[['Final approaches to Berlin, April',[[53.2,14.4],[52.57,14.58],[52.25,14.65],[51.3,14.85]]]],
    areas:[['Selected Allied advances into Germany',gains,[[52.7,6.6],[53.6,9.95],[52.5,11.6],[51.6,12.8],[49.7,12.3],[48.0,11.8],[48.0,7.6],[50.9,6.2]]],['Selected Soviet advances into Germany',gains,[[54.0,15.2],[53.2,14.4],[52.57,14.58],[52.25,14.65],[51.3,14.85],[51.6,12.8],[52.5,11.6],[53.5,12.0]]]],
    battles:['surrender'],
  },
};

// One entry per photo tile in the archive sheet. Each photo credit links to the original.
const events = [
  ['marne','First Battle of the Marne','6–12 September 1914',[49.02,3.39],
    'French and British forces checked the German advance toward Paris. The retreat that followed helped set the stage for trench warfare on the Western Front.',
    'French infantry charge during the 1914 Battle of the Frontiers, a contemporary illustration by Georges Scott.', 'First_Battle_of_the_Marne'],
  ['gallipoli','Gallipoli campaign','February 1915–January 1916',[40.25,26.30],
    'Allied forces tried to open the Dardanelles and reach Constantinople. Ottoman defenders held the peninsula, and the Allies evacuated after months of fighting.',
    'Australian troops near a Turkish trench at Gallipoli, from the U.S. National Archives.', 'Gallipoli_campaign'],
  ['verdun','Battle of Verdun','February–December 1916',[49.20,5.42],
    'Germany attacked the French fortified sector around Verdun. France held the city and recovered key positions after months of fighting and very heavy losses.',
    'Contemporary National Geographic illustration associated with the French defence at Verdun.', 'Battle_of_Verdun'],
  ['vimy','Battle of Vimy Ridge','9–12 April 1917',[50.38,2.78],
    'All four divisions of the Canadian Corps fought in the same operation and captured the ridge during the wider Battle of Arras.',
    'Canadian troops and a tank on Vimy Ridge in 1917.', 'Battle_of_Vimy_Ridge'],
  ['meuse','Meuse–Argonne offensive','September–November 1918',[49.30,5.03],
    'American and French forces advanced in the Argonne and Meuse sector as part of the final Allied offensives on the Western Front.',
    'Contemporary photograph of riflemen on the Western Front in 1918.', 'Meuse–Argonne_offensive'],
  ['poland','Invasion of Poland','September–October 1939',[52.23,21.01],
    'Germany invaded on 1 September and the Soviet Union attacked from the east on 17 September. Warsaw surrendered late in September and the two powers partitioned Poland.',
    'German propaganda photograph reenacting the removal of a Polish border barrier in 1939.', 'Invasion_of_Poland'],
  ['britain','The Blitz','September 1940–May 1941',[51.51,-.10],
    'German bombing raids hit London and other British cities. The raids caused heavy civilian casualties and damaged homes, ports and industrial areas.',
    'Damage near St Paul’s Cathedral after the December 1940 bombing of London.', 'The_Blitz'],
  ['pearl','Attack on Pearl Harbor','7 December 1941',[21.36,-157.95],
    'Japanese aircraft attacked the U.S. Pacific Fleet in Hawaii. The United States declared war on Japan the following day.',
    'USS Arizona burning during the attack, U.S. National Archives.', 'Attack_on_Pearl_Harbor'],
  ['midway','Battle of Midway','4–7 June 1942',[28.21,-177.37],
    'The U.S. Navy defeated a Japanese fleet attempting to seize Midway. Japan lost four fleet carriers, a major setback in the Pacific War.',
    'Japanese torpedo bombers near USS Yorktown during the battle, U.S. Navy.', 'Battle_of_Midway'],
  ['stalingrad','Battle of Stalingrad','August 1942–February 1943',[48.71,44.51],
    'German and Soviet troops fought for the city on the Volga. A Soviet counteroffensive surrounded the German Sixth Army, whose remaining forces surrendered in early 1943.',
    'Soviet troops during the battle. Georgy Zelma, RIA Novosti archive, CC BY-SA 3.0, cropped.', 'Battle_of_Stalingrad'],
  ['omaha','Normandy landings','6 June 1944',[49.37,-.88],
    'Allied forces landed on five beaches in occupied France. U.S. troops faced heavy resistance at Omaha Beach. The landings established a western front in France.',
    'U.S. troops approaching Omaha Beach, photograph by Robert F. Sargent.', 'Normandy_landings'],
  ['imphal','Battle of Imphal','March–July 1944',[24.82,93.94],
    'British and Indian forces held Imphal against a Japanese offensive from Burma. The fighting around Imphal and Kohima marked a turning point in the Burma campaign.',
    'Gurkha infantry and Lee tanks on the Imphal–Kohima road.', 'Battle_of_Imphal'],
  ['surrender','Japanese surrender signing','2 September 1945',[35.36,139.77],
    'Japanese representatives signed the formal instrument of surrender aboard USS Missouri in Tokyo Bay, ending World War II.',
    'Mamoru Shigemitsu signing the instrument of surrender, U.S. Navy.', 'Japanese_Instrument_of_Surrender'],
];

const photoFiles = {
  marne:'Georges_Scott%2C_A_la_ba%C3%AFonnette_%21.jpg',
  gallipoli:'Scene_just_before_the_evacuation_at_Anzac._Australian_troops_charging_near_a_Turkish_trench._When_they_got_there_the..._-_NARA_-_533108.jpg',
  verdun:'River_Crossing_NGM-v31-p338.jpg',
  vimy:'Canadian_tank_and_soldiers_Vimy_1917.jpg',
  meuse:'Riflemen-1918-Western-Front.png',
  poland:'Danzig_Police_at_Polish_Border_%281939-09-01%29.jpg',
  britain:'St_Paul_destroyed.jpg',
  pearl:'The_USS_Arizona_%28BB-39%29_burning_after_the_Japanese_attack_on_Pearl_Harbor_-_NARA_195617_-_Edit.jpg',
  midway:'Japanese_torpedo_bombers_fly_past_USS_Yorktown_%28CV-5%29_on_4_June_1942.jpg',
  stalingrad:'RIAN_archive_44732_Soviet_soldiers_attack_house.jpg',
  omaha:'Approaching_Omaha.jpg',
  imphal:'Gurkhas_advancing_with_Lee_tanks_to_clear_the_Japanese_from_Imphal-Kohima_road.jpg',
  surrender:'Mamoru_Shigemitsu_signs_the_Instrument_of_Surrender%2C_officially_ending_the_Second_World_War.jpg',
};

const mapNode = document.getElementById('world-war-map');
const warControl = document.getElementById('war-map-war');
const yearControl = document.getElementById('war-map-year');
const theaterControl = document.getElementById('war-map-theater');
const battleControl = document.getElementById('war-map-battle');
const note = document.getElementById('war-map-note');
const detail = document.getElementById('war-map-detail');
const image = document.getElementById('war-map-photo');
const photoCredit = document.getElementById('war-map-photo-credit');
const views = {europe:europeanView,pacific:pacificView,world:worldView};
const source = document.getElementById('war-map-source');
const eventsById = new Map(events.map((record,index) => [record[0],{record,index}]));

function showEvent(id) {
  const item = eventsById.get(id);
  detail.hidden = !item;
  battleControl.value = item ? id : '';
  if (!item) return;
  const {record:[,name,date,,description,caption,article],index} = item;
  document.getElementById('war-map-event-title').textContent = name;
  document.getElementById('war-map-event-date').textContent = date;
  document.getElementById('war-map-event-text').textContent = description;
  image.style.backgroundPosition = (index % 4) * 100 / 3 + '% ' + Math.floor(index / 4) * 100 / 3 + '%';
  image.setAttribute('aria-label',caption);
  document.getElementById('war-map-caption').textContent = caption + ' ';
  photoCredit.href = 'https://commons.wikimedia.org/wiki/File:' + photoFiles[id];
  document.getElementById('war-map-event-source').href = 'https://en.wikipedia.org/wiki/' + article;
}

function mountMap() {
  const L = window.L;
  if (!L) {
    note.textContent = 'The interactive map could not load.';
    return;
  }
  const map = L.map(mapNode,{minZoom:0,maxZoom:8,zoomSnap:.25,scrollWheelZoom:false});
  map.attributionControl.setPrefix(false);
  const overlays = L.layerGroup().addTo(map);
  const markers = new Map();
  const selectedYear = () => snapshots[yearControl.value];

  function frame() {
    map.fitBounds(views[theaterControl.value],{padding:[14,14],animate:false});
  }

  function selectBattle(id, center = false) {
    showEvent(id);
    if (center && markers.has(id)) {
      const marker = markers.get(id);
      const point = marker.getLatLng();
      const wrapped = point.wrap();
      const longitude = theaterControl.value === 'pacific' && wrapped.lng < 0 ? wrapped.lng + 360 : wrapped.lng;
      map.setView([point.lat,longitude],Math.max(4,map.getZoom()),{animate:false});
    }
  }

  function drawYear() {
    const current = selectedYear();
    overlays.clearLayers();
    markers.clear();
    selectBattle('');
    note.textContent = current.period + ' · ' + current.note;
    source.href = 'https://www.britannica.com/event/World-War-' + (warControl.value === '1' ? 'I' : 'II');
    for (const [name,color,points] of current.areas) {
      L.polygon(points,{color,weight:1.5,fillOpacity:.52}).bindTooltip(name,{sticky:true}).addTo(overlays);
    }
    for (const [name,points] of current.fronts) {
      L.polyline(points,{color:'#ffc45f',weight:3,dashArray:'6 5'}).bindTooltip(name,{sticky:true}).addTo(overlays);
    }
    battleControl.replaceChildren(new Option('Choose a battle or event',''));
    for (const id of current.battles) {
      const [,name,,point] = eventsById.get(id).record;
      battleControl.add(new Option(name,id));
      const positions = point[1] < -140 ? [point,[point[0],point[1]+360]] : [point];
      positions.forEach((position,index) => {
        const marker = L.marker(position,{title:name,alt:name,keyboard:index === 0,
          icon:L.divIcon({className:'war-map-pin',iconSize:[18,18],iconAnchor:[9,9]})});
        marker.bindTooltip(name,{direction:'top',offset:[0,-8]});
        marker.on('click',() => {
          selectBattle(id);
          detail.scrollIntoView({block:'nearest'});
        });
        marker.addTo(overlays);
        if (!index) markers.set(id,marker);
      });
    }
  }

  function changeWar() {
    const first = warControl.value === '1' ? 1914 : 1939;
    const count = first === 1914 ? 5 : 7;
    yearControl.replaceChildren(...Array.from({length:count},(_,index) => new Option(String(first+index))));
    theaterControl.value = 'europe';
    frame();
    drawYear();
  }

  warControl.addEventListener('change',changeWar);
  yearControl.addEventListener('change',drawYear);
  theaterControl.addEventListener('change',frame);
  battleControl.addEventListener('change',() => selectBattle(battleControl.value,true));
  document.getElementById('war-map-close').addEventListener('click',() => {
    selectBattle('');
    battleControl.focus();
  });
  changeWar();

  getPlaceData('countries.json').then(countries => {
    map.createPane('war-geography').style.zIndex = 300;
    const land = countries.map(({polygons}) => ({
      type:'MultiPolygon',coordinates:polygons.map(([,polygon]) => polygon),
    }));
    const geography = L.geoJSON(land,{pane:'war-geography',interactive:false,
      style:{color:'#50647b',weight:1,fillColor:'#263f56',fillOpacity:1}});
    const pacificEdge = land.flatMap(({coordinates}) => coordinates.filter(([ring]) =>
      ring.some(([longitude]) => longitude < -145)));
    L.geoJSON({type:'MultiPolygon',coordinates:pacificEdge},{pane:'war-geography',interactive:false,
      coordsToLatLng:coords => L.latLng(coords[1],coords[0]+360),
      style:{color:'#50647b',weight:1,fillColor:'#263f56',fillOpacity:1}}).addTo(map);
    geography.addTo(map);
    map.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a> · modern geographic reference');
  }).catch(() => {
    note.append(' The geographic background could not load.');
  });
}

const observer = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  mountMap();
},{rootMargin:'200px'});
observer.observe(mapNode);
