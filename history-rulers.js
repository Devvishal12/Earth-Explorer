// Later Mauryan succession is reconstructed from traditions that disagree on names and dates.
export const mauryaReigns = [
  ['Chandragupta Maurya',-322,-297],['Bindusara',-297,-273],['Ashoka',-268,-232],
  ['Dasharatha Maurya',-232,-224],['Samprati',-224,-215],['Shalishuka',-215,-202],
  ['Devavarman',-202,-195],['Shatadhanvan',-195,-187],['Brihadratha Maurya',-187,-185],
].map(([name,reign_start,reign_end]) => ({name,reign_start,reign_end}));

export const mauryaSuccessionSource = 'https://en.wikipedia.org/wiki/Maurya_Empire#List_of_rulers';

export const mughalReigns = [
  ['Babur',1526,1530],['Humayun (first reign)',1530,1540],['Humayun (restored)',1555,1556],
  ['Akbar',1556,1605],['Jahangir',1605,1627],['Shah Jahan',1628,1658],['Aurangzeb',1658,1707],
  ['Bahadur Shah I',1707,1712],['Jahandar Shah',1712,1713],['Farrukhsiyar',1713,1719],
  ['Rafi ud-Darajat',1719,1719],['Shah Jahan II',1719,1719],['Muhammad Shah',1719,1748],
  ['Ahmad Shah Bahadur',1748,1754],['Alamgir II',1754,1759],['Shah Jahan III (disputed)',1759,1760],
  ['Shah Alam II',1759,1806],['Akbar II',1806,1837],['Bahadur Shah II',1837,1857],
].map(([name,reign_start,reign_end]) => ({
  name,reign_start,reign_end,source:'https://en.wikipedia.org/wiki/List_of_Mughal_emperors',
}));
