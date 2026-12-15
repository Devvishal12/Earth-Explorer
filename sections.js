export const topicSections = {
  geography:[
    {slug:'earth-history',title:'Earth history',summary:'How Earth formed, how plate tectonics works and the five mass extinctions.'},
    {slug:'world-atlas',title:'World atlas',summary:'An interactive world map with borders, rivers, mountains, plates, earthquakes and volcanoes.'},
    {slug:'weather',title:'Weather',summary:'Live conditions and a 7-day forecast for cities around the world.'},
    {slug:'rivers-and-mountains',title:'Rivers and mountains',summary:'The Ganga from the Gangotri Glacier to the Bay of Bengal, and the great mountain ranges.'},
    {slug:'world-rivers',title:'Major world rivers',summary:'The Nile, Amazon, Yangtze and Mississippi, with their routes and sources.'},
    {slug:'landscapes-and-people',title:'Landscapes and people',summary:'The Himalayas, the Indo-Gangetic Plain and the Deccan Plateau, and the people who live on them.'},
    {slug:'compare-countries',title:'Compare countries',summary:'Put two countries side by side across region, area, population and density.'},
    {slug:'country-geography',title:'Geography by country',summary:'Browse physical geography for every country and territory.'},
    {slug:'articles',title:'Geography articles',summary:'Curated reading on places, landscapes and climate.'},
  ],
  history:[
    {slug:'historical-atlas',title:'Historical atlas',summary:'Eras, regions, empires and boundaries, with map tools for comparing them.'},
    {slug:'world-wars',title:'The World Wars',summary:'Origins, timelines and aftermath of the two global wars, including the role of India.'},
    {slug:'articles',title:'History articles',summary:'Curated reading on societies across time.'},
  ],
  politics:[
    {slug:'world-politics-map',title:'World politics map',summary:'Government types, leaders, elections and political history for every country.'},
    {slug:'articles',title:'Politics articles',summary:'Curated reading on institutions and constitutions.'},
  ],
  culture:[
    {slug:'culture-atlas',title:'World culture map',summary:'Explore traditions, festivals, food and art by country and Indian state.'},
    {slug:'local-art',title:'Local art & artists',summary:'Regional art, the people who make it and the techniques behind each tradition.'},
    {slug:'food-map',title:'World food map',summary:'Choose a country, then a region, to explore local dishes and cuisine.'},
    {slug:'festival-calendar',title:'2027 festival calendar',summary:'Festival dates by country and Indian state, with monthly and daily views.'},
    {slug:'articles',title:'Culture articles',summary:'Curated reading on living traditions.'},
  ],
  sea:[
    {slug:'ocean-atlas',title:'Ocean map',summary:'Oceans, coasts, currents, marine life and live conditions from the map.'},
    {slug:'depth-explorer',title:'Depth explorer',summary:'Dive from the surface to Challenger Deep through the zones of the water column.'},
    {slug:'articles',title:'Seas & Oceans articles',summary:'Curated reading on currents, reefs and the connected ocean.'},
  ],
  land:[
    {slug:'landform-map',title:'Landform map',summary:'Interactive map of mountain ranges, plateaus, canyons, deserts and valleys.'},
    {slug:'rock-explorer',title:'Rock cycle explorer',summary:'Follow one path through the rock cycle and explore rock samples.'},
    {slug:'earth-layers',title:'Earth’s layers',summary:'The crust, mantle, outer core and inner core.'},
    {slug:'articles',title:'Land & Geology articles',summary:'Curated reading on Earth’s structure and the rock cycle.'},
  ],
  mysteries:[
    {slug:'articles',title:'Mysteries & Paranormal articles',summary:'Well-known claims and the evidence behind them.'},
  ],
};

export const sectionPage = (topic, slug) => `${topic}-${slug}.html`;
