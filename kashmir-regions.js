// Map routes use India's territorial-claim view. City IDs use GeoNames' catalog keys.
export const kashmirRegions = {
  pok: {
    name: 'Azad Jammu and Kashmir (PoK)',
    geoRegion: '06',
    entity: 'Q200130',
    seat: 'Muzaffarabad',
    cities: [[1169607,'Muzaffarabad'],[1169027,'Mirpur'],[1173055,'Kotli'],[1161983,'Rawalakot']],
    administration: 'Pakistan administers the territory. Azad Jammu and Kashmir has its own president, prime minister and Legislative Assembly under its 1974 Interim Constitution. Muzaffarabad is the administrative capital.',
    history: 'The territory formed part of the princely state of Jammu and Kashmir before the partition of British India in 1947. After the 1947–48 war, a ceasefire line divided Kashmir. The 1972 Simla Agreement formalized the Line of Control, which separates most of this territory from Indian-administered Jammu and Kashmir.',
    administrationSource: ['Britannica · Azad Kashmir','https://www.britannica.com/place/Azad-Kashmir'],
  },
  'gilgit-baltistan': {
    name: 'Gilgit-Baltistan',
    geoRegion: '07',
    entity: 'Q200697',
    seat: 'Gilgit',
    cities: [[1178338,'Gilgit'],[1164709,'Skardu'],[1181138,'Chilas'],[1183614,'Karimabad']],
    administration: 'Pakistan administers Gilgit-Baltistan separately from Azad Jammu and Kashmir. The territory has a governor, chief minister and elected assembly. Gilgit is the administrative capital.',
    history: 'Gilgit and Baltistan became part of the princely state of Jammu and Kashmir in the nineteenth century. The region came under Pakistani administration after the events of 1947–48. It was formerly called the Northern Areas. Governance reforms in 2009 renamed it Gilgit-Baltistan and expanded its elected institutions.',
    administrationSource: ['Government of Gilgit-Baltistan','https://gilgitbaltistan.gov.pk/'],
  },
  'aksai-chin': {
    name: 'Aksai Chin',
    entity: 'Q230830',
    administrator: 'China',
    administration: 'China exercises de facto control over Aksai Chin. A highway built across the high-altitude plateau connects Xinjiang and Tibet. Aksai Chin lies in the western sector of the disputed India–China boundary, where the Line of Actual Control is distinct from the boundary claimed by India.',
    claim: 'India claims Aksai Chin as part of the Union Territory of Ladakh. On Earth Explorer’s India territorial-claim map, the plateau appears inside India’s claimed boundary.',
    history: 'Aksai Chin became a major point of dispute after China built a road through it in the 1950s to connect Xinjiang and Tibet. India objected to the road and China’s presence in the area. The dispute was one of the factors behind the 1962 Sino-Indian War. China retained control of the area after the war.',
    administrationSource: ['Britannica · Aksai Chin','https://www.britannica.com/place/Aksai-Chin'],
    historySource: ['Britannica · Aksai Chin history','https://www.britannica.com/place/Aksai-Chin'],
  },
};

export function kashmirRegion(country,region) {
  if (country === 'IN') return Object.hasOwn(kashmirRegions,region) ? kashmirRegions[region] : undefined;
  if (country === 'PK') return Object.values(kashmirRegions).find(item => item.geoRegion === region);
}
