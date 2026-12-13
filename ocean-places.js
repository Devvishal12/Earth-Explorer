const survey = ['Five Deeps bathymetric survey', 'https://doi.org/10.1002/gdj3.122'];
const reef = ['Great Barrier Reef Marine Park Authority', 'https://www2.gbrmpa.gov.au/'];
const wetlands = ['Ramsar Sites Information Service', 'https://rsis.ramsar.org/'];
const mangroves = ['UNESCO World Heritage', 'https://whc.unesco.org/en/list/452/'];
const tamil = ['Gulf of Mannar Biosphere Reserve · UNESCO', 'https://www.unesco.org/en/mab/gulf-mannar'];
const coast = ['Mangroves and coastal habitats · NOAA', 'https://oceanservice.noaa.gov/facts/mangroves.html'];

export const places = [
  {name:'Pacific Ocean', group:'Oceans', point:[5,-150], zoom:3, area:'About 165 million km²', deep:'Challenger Deep · 10,924 m', current:'Kuroshio and California currents', life:'The Great Barrier Reef supports reef-building corals, sea turtles and thousands of other marine species.', sources:[survey, reef]},
  {name:'Atlantic Ocean', group:'Oceans', point:[21,-42], zoom:3, area:'About 106 million km²', deep:'Brownson Deep · 8,378 m', current:'Gulf Stream and North Atlantic Current', life:'Habitats range from tropical Caribbean reefs to North Atlantic cold-water coral communities.', sources:[survey,['Gulf Stream · NOAA','https://oceanservice.noaa.gov/facts/gulfstreamspeed.html']]},
  {name:'Indian Ocean', group:'Oceans', india:true, point:[-22,78], zoom:3, area:'About 70 million km²', deep:'Java Trench · 7,187 m', current:'Agulhas Current and seasonal monsoon circulation', life:'Tropical coral reefs and seagrass meadows support animals such as hawksbill turtles and dugongs.', sources:[survey,tamil]},
  {name:'Southern Ocean', group:'Oceans', point:[-63,12], zoom:3, area:'About 22 million km²', deep:'Factorian Deep · 7,432 m', current:'Antarctic Circumpolar Current', life:'Antarctic krill feed penguins, seals and baleen whales.', sources:[survey,['Antarctic krill · Australian Antarctic Program','https://www.antarctica.gov.au/about-antarctica/animals/krill/']]},
  {name:'Arctic Ocean', group:'Oceans', point:[79,-1], zoom:3, area:'About 15 million km²', deep:'Molloy Hole · 5,551 m', current:'Beaufort Gyre and Transpolar Drift', life:'Sea ice provides habitat for ice algae and hunting grounds for polar bears.', sources:[survey,['Arctic Report Card · NOAA','https://arctic.noaa.gov/report-card/']]},
  {name:'Arabian Sea', group:'Seas and bays', india:true, point:[16,64], zoom:4, current:'Monsoon winds drive seasonal changes in currents and upwelling.', life:'Summer upwelling off Somalia and Oman brings nutrients to surface waters.', sources:[['Arabian Sea · Britannica','https://www.britannica.com/place/Arabian-Sea']]},
  {name:'Bay of Bengal', group:'Seas and bays', india:true, point:[15,89], zoom:4, current:'The East India Coastal Current reverses direction seasonally.', life:'Large river deltas create coastal wetlands, including the Sundarbans mangroves.', sources:[['Bay of Bengal · Britannica','https://www.britannica.com/place/Bay-of-Bengal'],mangroves]},
  {name:'Mediterranean Sea', group:'Seas and bays', point:[35,18], zoom:5, current:'Atlantic surface water flows in through the Strait of Gibraltar, while saltier water flows out at depth.', life:'Posidonia seagrass meadows provide shelter for many Mediterranean species.', sources:[['Mediterranean Sea · Britannica','https://www.britannica.com/place/Mediterranean-Sea']]},
  {name:'Caribbean Sea', group:'Seas and bays', point:[15,-75], zoom:5, current:'The Caribbean Current flows broadly westward toward the Yucatán Channel.', life:'Reefs, mangroves and seagrass beds support fish, turtles and other wildlife.', sources:[['Caribbean Sea · Britannica','https://www.britannica.com/place/Caribbean-Sea']]},
  {name:'Red Sea', group:'Seas and bays', point:[20,38], zoom:5, life:'Fringing coral reefs line much of the Red Sea coast.', sources:[['Red Sea · Britannica','https://www.britannica.com/place/Red-Sea']]},
  {name:'Mariana Trench', group:'Deep-ocean features', point:[11.369,142.588], zoom:6, deep:'Challenger Deep · 10,924 m in the Five Deeps survey', geology:'A trench in the western Pacific formed where the Pacific Plate descends beneath the Mariana part of the Philippine Sea Plate. The marker locates Challenger Deep at the trench’s southern end.', life:'Hadal amphipods and microbes live at great depths in the trench. No sunlight reaches Challenger Deep.', dive:10924, sources:[survey,['Mariana Trench Marine National Monument · NOAA Fisheries','https://www.fisheries.noaa.gov/pacific-islands/habitat-conservation/mariana-trench-marine-national-monument']]},
];

const coasts = [
  ['Gujarat',[22.47,69.93],'Gulf of Kachchh','The gulf’s intertidal flats, reefs and mangroves sit along India’s northwestern coast.',coast],
  ['Maharashtra',[19,72.8],'Konkan coast','Mumbai’s creeks and mudflats provide feeding areas for flamingos and other shorebirds.',wetlands],
  ['Goa',[15.49,73.8],'Mandovi estuary','The Mandovi drains into the Arabian Sea through a tidal estuary with mangrove-lined stretches.',coast],
  ['Karnataka',[12.86,74.8],'Mangaluru coast','The Netravati and Gurupura rivers meet near Mangaluru before entering the Arabian Sea.',coast],
  ['Kerala',[9.58,76.37],'Vembanad–Kol wetland','Backwaters and tidal channels connect Kerala’s largest lake system to the Arabian Sea.',wetlands],
  ['Tamil Nadu',[9.15,79.04],'Gulf of Mannar','Coral reefs, islands and seagrass meadows provide habitat for dugongs.',tamil],
  ['Andhra Pradesh',[16.8,82.26],'Godavari delta','Mangrove forests around Coringa grow where the Godavari delta meets the Bay of Bengal.',coast],
  ['Odisha',[19.72,85.43],'Chilika Lake','A brackish coastal lagoon supports migratory birds and Irrawaddy dolphins.',wetlands],
  ['West Bengal',[21.87,88.67],'Sundarbans','A tidal mangrove forest stretches across the Ganges–Brahmaputra delta in India and Bangladesh.',mangroves],
  ['Lakshadweep',[10.57,72.64],'Kavaratti atoll','Reefs enclose shallow lagoons around the islands of Lakshadweep.', ['Lakshadweep administration','https://lakshadweep.gov.in/']],
  ['Andaman and Nicobar Islands',[11.58,92.64],'South Andaman','The islands shelter coral reefs, mangroves and seagrass habitats at the eastern edge of the Bay of Bengal.', ['Andaman and Nicobar administration','https://andaman.gov.in/']],
  ['Puducherry',[11.94,79.83],'Puducherry waterfront','Puducherry city faces the Bay of Bengal on the Coromandel Coast.', ['Puducherry tourism','https://tourism.py.gov.in/']],
  ['Dadra and Nagar Haveli and Daman and Diu',[20.71,70.98],'Diu coast','Diu lies off the southern coast of Gujarat’s Kathiawar peninsula, facing the Arabian Sea.', ['Diu district administration','https://diu.gov.in/']],
];

for (const [name,point,site,life,source] of coasts) {
  places.push({name,point,site,life,sources:[source],group:'Indian coastal states and territories',india:true,zoom:8});
}
