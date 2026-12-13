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

// Year-level successions. Parallel dynasties and short-lived claimants are not
// consistently included in the reference lists.
const successions = {
  169:['List_of_kings_of_Akkad',[
    ['Sargon of Akkad',-2334,-2279],['Rimush',-2279,-2270],['Manishtushu',-2270,-2255],
    ['Naram-Sin',-2254,-2218],['Shar-Kali-Sharri',-2217,-2193],['Dudu',-2189,-2169],['Shu-Turul',-2168,-2154],
  ],true,'Approximate conventional chronology. The final succession is fragmentary.'],
  1039:['First_Babylonian_dynasty',[
    ['Sumu-abum',-1894,-1881],['Sumu-la-El',-1880,-1845],['Sabium',-1844,-1831],
    ['Apil-Sin',-1830,-1813],['Sin-Muballit',-1812,-1793],['Hammurabi',-1792,-1750],
    ['Samsu-iluna',-1749,-1712],['Abi-Eshuh',-1711,-1684],['Ammi-Ditana',-1683,-1647],
    ['Ammi-Saduqa',-1646,-1626],['Samsu-Ditana',-1625,-1595],
  ],true,'These dates follow the Middle Chronology; alternative chronologies differ.'],
  434:['List_of_Bulgarian_monarchs#Second_Bulgarian_Empire_(1185–1396)',[
    ['Peter IV',1185,1197],['Ivan Asen I',1189,1196],['Kaloyan',1197,1207],['Boril',1207,1218],
    ['Ivan Asen II',1218,1241],['Kaliman Asen I',1241,1246],['Michael II Asen',1246,1256],
    ['Kaliman Asen II',1256,1256],['Mitso Asen',1256,1257],['Constantine Tikh',1257,1277],
    ['Ivaylo',1278,1280],['Ivan Asen III',1279,1280],['George Terter I',1280,1292],['Smilets',1292,1298],
    ['Ivan IV',1298,1299],['Chaka',1299,1300],['Theodore Svetoslav',1300,1321],['George Terter II',1321,1322],
    ['Michael III Shishman',1323,1330],['Ivan Stephen',1330,1331],['Ivan Alexander',1331,1371],
    ['Ivan Shishman (Tarnovo)',1371,1395],['Ivan Sratsimir (Vidin)',1371,1396],
  ],true,'The later timeline includes parallel rule at Tarnovo and Vidin.'],
  435:['Serbian_Empire',[
    ['Stefan Dušan',1346,1355],['Stefan Uroš V',1355,1371],
  ],false,'This succession follows the main imperial line; rival claimants are not included.'],
  437:['Latin_Empire#Latin_emperors',[
    ['Baldwin I',1204,1205],['Henry of Flanders',1205,1216],['Peter of Courtenay',1216,1217],
    ['Yolanda of Flanders (regent)',1217,1219],['Conon of Béthune (regent)',1219,1219],
    ['Robert of Courtenay',1221,1228],['Baldwin II',1228,1261],['John of Brienne (co-emperor)',1231,1237],
  ],true],
  210:['First_Mexican_Empire',[
    ['Agustín de Iturbide (regent)',1821,1822],['Agustín I',1822,1823],
  ]],
  729:['Wassoulou_Empire', [['Samori Ture',1878,1898]]],

  1:['List_of_Roman_emperors',[
    ['Augustus',-27,14],['Tiberius',14,37],['Caligula',37,41],['Claudius',41,54],['Nero',54,68],
    ['Galba',68,69],['Otho',69,69],['Vitellius',69,69],['Vespasian',69,79],['Titus',79,81],
    ['Domitian',81,96],['Nerva',96,98],['Trajan',98,117],['Hadrian',117,138],['Antoninus Pius',138,161],
    ['Marcus Aurelius and Lucius Verus',161,169],['Marcus Aurelius',169,180],['Commodus',180,192],
    ['Pertinax',193,193],['Didius Julianus',193,193],['Septimius Severus',193,211],
    ['Caracalla and Geta',211,211],['Caracalla',211,217],['Macrinus',217,218],['Elagabalus',218,222],
    ['Severus Alexander',222,235],['Maximinus Thrax',235,238],['Gordian I and Gordian II',238,238],
    ['Pupienus and Balbinus',238,238],['Gordian III',238,244],['Philip the Arab',244,249],
    ['Decius',249,251],['Trebonianus Gallus',251,253],['Aemilian',253,253],['Valerian and Gallienus',253,260],
    ['Gallienus',260,268],['Claudius II',268,270],['Quintillus',270,270],['Aurelian',270,275],
    ['Tacitus',275,276],['Florian',276,276],['Probus',276,282],['Carus',282,283],
    ['Carinus and Numerian',283,284],['Diocletian',284,305],['Constantius I and Galerius',305,306],
    ['Constantine I',306,337],['Constantine II, Constans and Constantius II',337,340],
    ['Constans and Constantius II',340,350],['Constantius II',350,361],['Julian',361,363],
    ['Jovian',363,364],['Valentinian I (West) and Valens (East)',364,375],
    ['Gratian and Valentinian II (West)',375,383],['Valentinian II (West)',383,392],
    ['Theodosius I',392,395],['Honorius (West)',395,423],['Joannes (West)',423,425],
    ['Valentinian III (West)',425,455],['Petronius Maximus (West)',455,455],['Avitus (West)',455,456],
    ['Majorian (West)',457,461],['Libius Severus (West)',461,465],['Anthemius (West)',467,472],
    ['Olybrius (West)',472,472],['Glycerius (West)',473,474],['Julius Nepos (West)',474,475],
    ['Romulus Augustulus (West)',475,476],
  ],false,'Selected imperial succession, following the Western line after 395 CE. Co-rulers and rival claimants are represented selectively.'],
  107:['List_of_emperors_of_the_Yuan_dynasty',[
    ['Kublai Khan',1271,1294],['Temür Khan',1294,1307],['Külüg Khan',1307,1311],
    ['Ayurbarwada Buyantu Khan',1311,1320],['Gegeen Khan',1320,1323],['Yesün Temür',1323,1328],
    ['Ragibagh Khan',1328,1328],['Tugh Temür (first reign)',1328,1329],['Kusala',1329,1329],
    ['Tugh Temür (restored)',1329,1332],['Rinchinbal Khan',1332,1332],['Toghon Temür',1333,1368],
  ]],
  110:['Chola_dynasty#List_of_Chola_rulers',[
    ['Vijayalaya Chola',848,871],['Aditya I',871,907],['Parantaka I',907,955],
    ['Gandaraditya',955,957],['Arinjaya Chola',956,957],['Parantaka II',957,970],['Uttama Chola',970,985],
    ['Rajaraja I',985,1014],['Rajendra I',1014,1044],['Rajadhiraja I',1044,1054],
    ['Rajendra II',1054,1063],['Virarajendra',1063,1070],['Adhirajendra',1070,1070],
    ['Kulottunga I',1070,1122],['Vikrama Chola',1118,1135],['Kulottunga II',1133,1150],
    ['Rajaraja II',1146,1173],['Rajadhiraja II',1163,1178],['Kulottunga III',1178,1218],
    ['Rajaraja III',1216,1256],['Rajendra III',1246,1279],
  ],true,'Approximate years. The chronology includes overlapping reigns and co-regencies.'],
  109:['Gupta_Empire#List_of_rulers',[
    ['Chandragupta I',320,335],['Samudragupta',335,375],['Chandragupta II',375,415],
    ['Kumaragupta I',415,455],['Skandagupta',455,467],['Purugupta',467,473],
    ['Kumaragupta II',473,476],['Budhagupta',476,495],['Narasimhagupta',495,530],
    ['Kumaragupta III',530,540],['Vishnugupta',540,550],
  ],true,'Approximate succession. Later Gupta reigns and chronology are disputed.'],
  89:['Carolingian_Empire',[
    ['Charlemagne',800,814],['Louis the Pious',814,840],['Lothair I',840,855],
    ['Louis II',855,875],['Charles the Bald',875,877],['Charles the Fat',881,888],
  ],false,'This list follows the imperial title; the Carolingian kingdoms were divided among other rulers as well.'],

  2:['List_of_sultans_of_the_Ottoman_Empire',[
    ['Osman I',1299,1324],['Orhan',1324,1362],['Murad I',1362,1389],['Bayezid I',1389,1402],
    ['Mehmed I',1413,1421],['Murad II (first reign)',1421,1444],['Mehmed II (first reign)',1444,1446],
    ['Murad II (restored)',1446,1451],['Mehmed II (restored)',1451,1481],['Bayezid II',1481,1512],
    ['Selim I',1512,1520],['Suleiman I',1520,1566],['Selim II',1566,1574],['Murad III',1574,1595],
    ['Mehmed III',1595,1603],['Ahmed I',1603,1617],['Mustafa I (first reign)',1617,1618],
    ['Osman II',1618,1622],['Mustafa I (restored)',1622,1623],['Murad IV',1623,1640],
    ['Ibrahim',1640,1648],['Mehmed IV',1648,1687],['Suleiman II',1687,1691],['Ahmed II',1691,1695],
    ['Mustafa II',1695,1703],['Ahmed III',1703,1730],['Mahmud I',1730,1754],['Osman III',1754,1757],
    ['Mustafa III',1757,1774],['Abdul Hamid I',1774,1789],['Selim III',1789,1807],
    ['Mustafa IV',1807,1808],['Mahmud II',1808,1839],['Abdulmejid I',1839,1861],
    ['Abdulaziz',1861,1876],['Murad V',1876,1876],['Abdul Hamid II',1876,1909],
    ['Mehmed V',1909,1918],['Mehmed VI',1918,1922],
  ]],
  4:['Sapa_Inca',[
    ['Pachacuti',1438,1471],['Topa Inca Yupanqui',1471,1493],['Huayna Capac',1493,1527],
    ['Huáscar',1527,1532],['Atahualpa',1532,1533],
  ],true],
  9:['List_of_Mongol_rulers',[
    ['Genghis Khan',1206,1227],['Tolui (regent)',1227,1229],['Ögedei Khan',1229,1241],
    ['Töregene Khatun (regent)',1241,1246],['Güyük Khan',1246,1248],['Oghul Qaimish (regent)',1248,1251],
    ['Möngke Khan',1251,1259],['Kublai Khan',1260,1294],['Temür Khan',1294,1307],['Külüg Khan',1307,1311],
    ['Ayurbarwada Buyantu Khan',1311,1320],['Gegeen Khan',1320,1323],['Yesün Temür',1323,1328],
    ['Ragibagh Khan',1328,1328],['Tugh Temür (first reign)',1328,1329],['Khutughtu Khan Kusala',1329,1329],
    ['Tugh Temür (restored)',1329,1332],['Rinchinbal Khan',1332,1332],['Toghon Temür',1333,1368],
  ],false,'Great Khans and regents. After the empire fragmented, this list follows the Yuan line rather than all successor khanates.'],
  13:['List_of_monarchs_of_Iran#Safavid_Empire_(1501–1736)',[
    ['Ismail I',1501,1524],['Tahmasp I',1524,1576],['Ismail II',1576,1577],['Mohammad Khodabanda',1578,1587],
    ['Abbas I',1588,1629],['Safi',1629,1642],['Abbas II',1642,1666],['Suleiman I',1666,1694],
    ['Sultan Husayn',1694,1722],['Tahmasp II',1722,1732],['Abbas III',1732,1736],
  ]],
  14:['Tokugawa_shogunate#List_of_Tokugawa_shōguns',[
    ['Tokugawa Ieyasu',1603,1605],['Tokugawa Hidetada',1605,1623],['Tokugawa Iemitsu',1623,1651],
    ['Tokugawa Ietsuna',1651,1680],['Tokugawa Tsunayoshi',1680,1709],['Tokugawa Ienobu',1709,1712],
    ['Tokugawa Ietsugu',1713,1716],['Tokugawa Yoshimune',1716,1745],['Tokugawa Ieshige',1745,1760],
    ['Tokugawa Ieharu',1760,1786],['Tokugawa Ienari',1787,1837],['Tokugawa Ieyoshi',1837,1853],
    ['Tokugawa Iesada',1853,1858],['Tokugawa Iemochi',1858,1866],['Tokugawa Yoshinobu',1866,1867],
  ]],
  15:['List_of_emperors_of_the_Qing_dynasty',[
    ['Hong Taiji',1636,1643],['Shunzhi Emperor',1643,1661],['Kangxi Emperor',1661,1722],
    ['Yongzheng Emperor',1722,1735],['Qianlong Emperor',1735,1796],['Jiaqing Emperor',1796,1820],
    ['Daoguang Emperor',1820,1850],['Xianfeng Emperor',1850,1861],['Tongzhi Emperor',1861,1875],
    ['Guangxu Emperor',1875,1908],['Xuantong Emperor (Puyi)',1908,1912],
  ]],
  16:['List_of_Russian_monarchs#Russian_Empire_(1721–1917)',[
    ['Peter I',1721,1725],['Catherine I',1725,1727],['Peter II',1727,1730],['Anna',1730,1740],
    ['Ivan VI',1740,1741],['Elizabeth',1741,1762],['Peter III',1762,1762],['Catherine II',1762,1796],
    ['Paul I',1796,1801],['Alexander I',1801,1825],['Nicholas I',1825,1855],['Alexander II',1855,1881],
    ['Alexander III',1881,1894],['Nicholas II',1894,1917],
  ]],
  17:['List_of_tlatoque_of_Tenochtitlan',[
    ['Itzcoatl',1428,1440],['Moctezuma I',1440,1469],['Axayacatl',1469,1481],['Tizoc',1481,1486],
    ['Ahuitzotl',1486,1502],['Moctezuma II',1502,1520],['Cuitláhuac',1520,1520],['Cuauhtémoc',1520,1521],
  ],true,'This succession follows Tenochtitlan, the dominant city of the Triple Alliance. Some dates are approximate.'],
  27:['Achaemenid_dynasty#List_of_rulers',[
    ['Cyrus II',-550,-530],['Cambyses II',-530,-522],['Bardiya',-522,-522],['Darius I',-522,-486],
    ['Xerxes I',-486,-465],['Artaxerxes I',-465,-424],['Xerxes II',-424,-424],['Sogdianus',-424,-423],
    ['Darius II',-423,-404],['Artaxerxes II',-404,-358],['Artaxerxes III',-358,-338],
    ['Arses',-338,-336],['Darius III',-336,-330],
  ],true],
  32:['List_of_emperors_of_Japan',[
    ['Meiji',1868,1912],['Taishō',1912,1926],['Shōwa (Hirohito)',1926,1947],
  ],false,'These dates cover the atlas’s Empire of Japan period. Hirohito continued as emperor after 1947.'],
  98:['German_Emperor',[
    ['Wilhelm I',1871,1888],['Frederick III',1888,1888],['Wilhelm II',1888,1918],
  ]],
  99:['Austria-Hungary#Emperors_of_Austria_and_Kings_of_Hungary',[
    ['Franz Joseph I',1867,1916],['Charles I of Austria (Charles IV of Hungary)',1916,1918],
  ]],
  103:['List_of_Chinese_monarchs#Qin_dynasty_(221–207_BC)',[
    ['Qin Shi Huang',-221,-210],['Qin Er Shi',-210,-207],['Ziying (King of Qin)',-207,-207],
  ],true],
  108:['List_of_emperors_of_the_Ming_dynasty',[
    ['Hongwu Emperor',1368,1398],['Jianwen Emperor',1398,1402],['Yongle Emperor',1402,1424],
    ['Hongxi Emperor',1424,1425],['Xuande Emperor',1425,1435],['Zhengtong Emperor (first reign)',1435,1449],
    ['Jingtai Emperor',1449,1457],['Tianshun Emperor (restored)',1457,1464],['Chenghua Emperor',1464,1487],
    ['Hongzhi Emperor',1487,1505],['Zhengde Emperor',1505,1521],['Jiajing Emperor',1521,1567],
    ['Longqing Emperor',1567,1572],['Wanli Emperor',1572,1620],['Taichang Emperor',1620,1620],
    ['Tianqi Emperor',1620,1627],['Chongzhen Emperor',1627,1644],
  ]],
  173:['Umayyad_Caliphate#List_of_caliphs',[
    ['Muawiya I',661,680],['Yazid I',680,683],['Muawiya II',683,684],['Marwan I',684,685],
    ['Abd al-Malik',685,705],['Al-Walid I',705,715],['Sulayman',715,717],['Umar II',717,720],
    ['Yazid II',720,724],['Hisham',724,743],['Al-Walid II',743,744],['Yazid III',744,744],
    ['Ibrahim',744,744],['Marwan II',744,750],
  ]],
  400:['Sikh_Empire#List_of_rulers',[
    ['Ranjit Singh',1799,1839],['Kharak Singh',1839,1840],['Nau Nihal Singh',1840,1840],
    ['Chand Kaur (regent)',1840,1841],['Sher Singh',1841,1843],['Duleep Singh',1843,1849],
  ],true,'The atlas starts the Sikh Empire at the capture of Lahore in 1799. Ranjit Singh was crowned in 1801.'],
  490:['Neo-Babylonian_Empire#Neo-Babylonian_dynasty',[
    ['Nabopolassar',-626,-605],['Nebuchadnezzar II',-605,-562],['Amel-Marduk',-562,-560],
    ['Neriglissar',-560,-556],['Labashi-Marduk',-556,-556],['Nabonidus',-556,-539],
  ],true],
  523:['List_of_monarchs_of_Brazil',[
    ['Pedro I',1822,1831],['Pedro II',1831,1889],
  ],false,'Pedro II succeeded as a child in 1831. Regents governed until he was declared of age in 1840.'],
  522:['Second_Mexican_Empire', [['Maximilian I',1864,1867]]],
  534:['First_Empire_of_Haiti', [['Jacques I (Jean-Jacques Dessalines)',1804,1806]]],
  1037:['First_French_Empire', [['Napoleon I (first reign)',1804,1814],['Napoleon I (Hundred Days)',1815,1815]]],
};

export function curatedRulers(id) {
  if (id === 37) return {
    reigns:mauryaReigns.map(ruler => ({...ruler,approximate:true,source:mauryaSuccessionSource})),
    coverage:'Traditional succession. Sources differ on later rulers and reign dates.',
  };
  if (id === 12) return {
    reigns:mughalReigns,coverage:'Mughal succession with reigns shown by year; some claims overlap.',
  };
  if (!successions[id]) return;
  const [article,rows,approximate,coverage] = successions[id];
  return {
    reigns:rows.map(([name,reign_start,reign_end]) => ({
      name,reign_start,reign_end,approximate,source:'https://en.wikipedia.org/wiki/' + article,
    })),
    coverage:coverage || 'Succession shown by year. Short reigns can share a year.',
  };
}
