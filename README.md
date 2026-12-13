# Earth Explorer

A standalone static website with a NASA Earth globe, searchable articles and seven topic pages.

Run a local preview from this folder.

```sh
python serve.py --port 3001
```

Open http://localhost:3001. For a separate Vercel project, import this repository and use the **Other** framework preset. The repository root contains `index.html` and requires no build command.

The globe is adapted from the [NASA Earth with Clouds model](https://science.nasa.gov/resource/earth-with-clouds-3d-model/). The [model-viewer](https://github.com/google/model-viewer) license is bundled in `vendor/`. Articles link to their sources.

## Country globe

The country profile shows live time, the IANA time zone, and the current UTC offset for its cataloged capitals. Capital time zones are derived from the bundled GeoNames records, with explicit mappings for alternate names and several territories. The browser applies daylight-saving rules.

The clock displays India Standard Time (Asia/Kolkata, UTC+05:30) from the NIST time.gov reference through the local preview server or the Vercel rewrite. It shows device time if it cannot obtain a reference. Real time is active by default and aligns the globe to the current mean-solar longitude and estimated seasonal solar latitude. It makes one turn per 24 hours. Daylight and darkness use the Sun’s estimated position from the same clock, including the seasonal tilt and equation of time. The day–night boundary moves independently of the camera and spin mode. Drag or use the arrow keys to preview the day–night transition under manual control. Select Real time to restore the current solar position. Auto-spin previews one day–night cycle in 72 seconds while the globe is visible. Real time uses the current Sun position. Opening a country profile pauses rotation until you close it. The arrow beside globe controls collapses or expands the panel. City lights use an emissive texture derived from the 2016 [NASA Earth Observatory Black Marble map](https://earthobservatory.nasa.gov/images/90008/night-light-maps-open-up-new-applications) by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. The texture is a composite of observed lights. The synchronized solar mask determines where it is visible and fades it out at twilight.

Click or tap a country on the globe, or use the country picker for keyboard access and small territories. The catalog uses Natural Earth's 1:50m boundaries and country fact fields from [mledoze/countries](https://github.com/mledoze/countries). Country section excerpts are fetched from Wikipedia and link back to their source articles. Selecting a country zooms to it and fades in its bundled state or province outlines where available. Click a state or province on the zoomed globe to fly to its cataloged administrative seat and open its profile from the surface view. Regions without a cataloged seat open at the clicked location. Use Fly to surface or a landmark in the country profile to continue to another ground destination.

The country profile map uses Natural Earth 1:10m populated places for capitals and selected major cities. Zoom with the map controls, drag while zoomed, or choose a city from the list. City excerpts and photos are retrieved from Wikipedia with an article and photo credit when available.

## City directory

Open `places.html` to browse Country → State/Region → City. The country-specific JSON files in `assets/places/` are compact extracts of [GeoNames](https://www.geonames.org/export/) cities500, admin1CodesASCII and countryInfo data, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). City profile links use GeoNames IDs. The source includes populated places of at least 500 residents and smaller administrative seats. Wikipedia content is shown only for an article matched by name and location.

State and region profiles are linked from the city directory after a region is selected. They use Natural Earth and GeoNames identifiers to identify the corresponding Wikidata records. The map clusters the region's GeoNames places, and each place opens its city profile.

Country profile maps use rounded, country-specific Natural Earth 1:10m admin-1 polygons. Select an outlined region on the map or use the state picker to zoom and open its profile. Country and city catalog data are loaded independently of the Wikipedia summaries.

India, Pakistan and China country outlines use Natural Earth’s Admin 0 Countries India point-of-view dataset. India’s profile separately marks disputed areas administered by Pakistan or China, including Gilgit-Baltistan and Azad Jammu and Kashmir. The India view uses the claimed boundary for globe selection.
The India map also links the Natural Earth disputed-area polygons for Azad Jammu and Kashmir and Gilgit-Baltistan to dedicated profiles. The profiles distinguish India's claim from Pakistani administration and use GeoNames city records for the city links.
The India country map shows the LoC and an approximate LAC overlay. Geometry comes from Natural Earth’s Admin 0 boundary lines. The LoC uses features labeled “Line of control” between India and Pakistan. The LAC uses the mapped India–China contact segments, including disputed segments, for orientation. Hover over a line or select its legend button for context.

The 3D Globe uses Three.js and a 4096 × 2048 Blue Marble day texture. Hover highlights the picked country and eases the orbital camera toward it. Clicking flies toward its center and continues in a Leaflet satellite view to a mapped landmark or an available capital or country view. Street-map tiles, landmark coverage and imagery resolution depend on the external map and place sources.

Landmark flights open a satellite or street map with a destination pin. When a matching footprint is available, the map outlines it with data from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the ODbL.

The country profile lists curated landmark destinations for selected countries and can look up nearby landmarks around other cataloged capitals. Landmark selection flies to the chosen coordinates. India includes Rashtrapati Bhavan, the Taj Mahal, and the Red Fort (the destination is Lahori Gate). The two additional bundled footprints are from [OpenStreetMap](https://www.openstreetmap.org/copyright): [Taj Mahal](https://www.openstreetmap.org/way/375257537) and [Lahori Gate](https://www.openstreetmap.org/way/80429907).
The fullscreen globe combines the 4K Blue Marble day map with an elevation texture from the [WebGL Earth example](https://github.com/turban/webgl-earth). The starting camera fits the entire planet to the available viewport; map and landmark zoom remain available from that view.
The Clouds toggle displays a cloud overlay estimated from NOAA’s [global longwave infrared satellite mosaic](https://nowcoast.noaa.gov/). NOAA publishes hourly imagery, typically 2–3 hours after acquisition. The globe checks every 15 minutes while open, displays the acquisition time in IST, and retains the last successful image if refresh fails. The infrared overlay has limited polar coverage. Time-lapse shows available observations from the last 24 hours. It uses the NOAA mosaic for recent hours and NASA GIBS GOES-East, GOES-West and Himawari imagery for older hours. Older frames have gaps where those satellites do not provide coverage, particularly around Africa and Europe.

The globe loads a small poster and 1024×512 texture first. Detailed textures load after the first rendered frame, and the satellite map library loads on the first landmark flight. The globe reads the compressed country catalog where browser streaming decompression is available. After editing `assets/countries.json`, regenerate the matching snapshot with `gzip -n -9 -c assets/countries.json > assets/countries.json.gz`.

## Historical boundaries

The History timeline updates the boundary year when an event is selected. The year field also accepts a specific BCE or CE year. Boundaries and polity records come from [AtlasPI](https://atlaspi.it/docs), with a bundled 250 BCE extract for the Maurya example. Extents are approximate and may represent part of a polity's wider lifespan. Clicking a polygon opens its sources and any boundary reference year provided by the catalog.

Boundary time-lapse focuses on one empire. It preloads the next sampled frame and fades between available outlines. The selected empire’s history and ruler records appear one entry at a time, with coverage notes for incomplete sources. The Maurya preset includes 300 BCE and 200 BCE extents extracted from [Historical Basemaps](https://github.com/aourednik/historical-basemaps) by André Ourednik and contributors. The extracted coordinates are distributed with the [upstream GPL v3 license](assets/history-maurya-geometry-LICENSE.txt).

The ruler catalog stores an article link and a coverage note alongside each researched roster. Reign years are recorded as signed integers, with BCE negative. A missing date is stored as null. Rulers with two unknown endpoints can be browsed without assigning them a playback year. When only one endpoint is documented, playback shows the ruler at that milestone and leaves the other endpoint Unknown. Additional references used to check disputed dates are linked from the roster. The source shown beside a ruler’s dates can be overridden by a citation for the individual record. An independently dated event can identify a ruler at a timeline frame without filling in unknown reign dates. Bibliographies and candidate reigns came from linked succession articles and AtlasPI. Coverage notes identify approximate chronologies, selective rosters, and polities with no dated succession.

The atlas also includes synchronized before-and-after maps for two user-selected years, city markers and schematic trade routes, and guided chapters for the Maurya, Roman, Mongol and Mughal empires. The searchable comparison uses a bundled AtlasPI index of active records classified as empires or named as empires. It includes alternate spellings and links to source records. Profile sources document the historical context. For 300 and 200 BCE, an optional dashed outline shows the general AtlasPI extent alongside the dated Maurya reconstruction.
