export const polities = [
  {
    id:37, name:'Maurya Empire', period:'c. 321–185 BCE', capital:'Pataliputra',
    government:'Monarchy with provincial administration and royal officials.',
    trade:'Overland routes connected the Gangetic plain to the northwest. Trade also reached coastal ports.',
    territory:'At its height, covered much of the Indian subcontinent. Surviving edicts help document its reach.',
    source:['Britannica · Mauryan Empire','https://www.britannica.com/topic/Mauryan-empire'],
    evidence:[
      ['Ashoka’s edicts · primary evidence','https://www.britannica.com/topic/Edicts-of-Ashoka'],
      ['Buddhist monuments at Sanchi · UNESCO','https://whc.unesco.org/en/list/524/'],
    ],
    chapters:[
      [-300,'Early expansion',[25,77],4,'Chandragupta established the dynasty and expanded into northwestern South Asia. The circa 300 BCE reconstruction shows the early empire.'],
      [-250,'Ashoka’s reign',[25,77],4,'Ashoka ruled much of the subcontinent. His edicts, carved on rocks and pillars, record royal policy and concern for welfare.'],
      [-200,'The late empire',[25,77],4,'After Ashoka died around 232 BCE, his successors lost control of parts of the empire. The circa 200 BCE outline shows one reconstruction of its later extent.'],
      [-180,'After the Mauryas',[25,77],4,'The dynasty ended around 185 BCE. The Shungas took power in the Gangetic heartland while other powers emerged elsewhere.'],
    ],
  },
  {
    id:1, name:'Roman Empire', period:'27 BCE–476 CE in the West', capital:'Rome; later imperial seats included Constantinople and Ravenna',
    government:'An emperor ruled through provincial governors and the military, alongside surviving Roman institutions.',
    trade:'Mediterranean shipping and roads carried grain, wine, oil and other goods.',
    territory:'Reached its greatest extent under Trajan, spanning the Mediterranean and territories from Britain to Mesopotamia.',
    source:['Britannica · Roman Empire','https://www.britannica.com/place/Roman-Empire'],
    evidence:[['Roman coins and other objects · British Museum','https://www.britishmuseum.org/collection/galleries/roman-empire']],
    chapters:[
      [-27,'Augustus takes power',[41,15],4,'Octavian received the title Augustus in 27 BCE, conventionally marking the start of the Roman Empire.'],
      [117,'Expansion under Trajan',[41,15],4,'Roman rule reached its widest extent near the end of Trajan’s reign. Some of his eastern conquests were soon given up.'],
      [480,'After the last western emperor',[41,15],4,'Romulus Augustulus was deposed in 476 CE. The Eastern Roman Empire continued to govern from Constantinople.'],
    ],
  },
  {
    id:9, name:'Mongol Empire', period:'Founded 1206 CE; split into khanates in the later 13th century',
    capital:'Karakorum was an early imperial capital.',
    government:'A great khan led the empire. Branches of the ruling family governed territories that developed into separate khanates.',
    trade:'Imperial roads and relay stations supported movement across Eurasia and helped long-distance merchants and envoys travel.',
    territory:'Connected vast areas of East and Central Asia with territories in the Middle East and Eastern Europe.',
    source:['Britannica · Mongol Empire','https://www.britannica.com/place/Mongol-empire'],
    evidence:[['Orkhon Valley Cultural Landscape and Karakorum · UNESCO','https://whc.unesco.org/en/list/1081/']],
    chapters:[
      [1206,'Unification',[46,104],4,'Temüjin was proclaimed Genghis Khan after uniting the Mongol tribes.'],
      [1250,'Conquests across Eurasia',[45,85],3,'Successors extended Mongol rule from East Asia through Central Asia into parts of Eastern Europe.'],
      [1300,'The successor khanates',[43,81],3,'Rival branches of the ruling family governed their own territories, including the Golden Horde, Ilkhanate, Chagatai Khanate and Yuan dynasty.'],
    ],
  },
  {
    id:12, name:'Mughal Empire', period:'1526–1857 CE',
    capital:'Agra, Fatehpur Sikri, Lahore and Delhi served as imperial seats at different times.',
    government:'Monarchy with a ranked service elite and provincial revenue administration.',
    trade:'Textiles, especially cotton cloth, were traded through ports connecting South Asia to Indian Ocean and European markets.',
    territory:'Extended over most of the Indian subcontinent at its late-17th-century height.',
    source:['Britannica · Mughal dynasty','https://www.britannica.com/topic/Mughal-dynasty'],
    evidence:[['Fatehpur Sikri · UNESCO','https://whc.unesco.org/en/list/255/']],
    chapters:[
      [1526,'The First Battle of Panipat',[29,77],5,'Babur defeated Ibrahim Lodi, establishing Mughal rule in northern India.'],
      [1700,'The height of territorial expansion',[24,78],4,'Aurangzeb’s campaigns expanded imperial rule into the Deccan, increasing the demands on the court and military.'],
      [1858,'After the uprising',[29,77],5,'Following the uprising of 1857, the British deposed Bahadur Shah II and the Crown took over East India Company rule in 1858.'],
    ],
  },
];

export const places = [
  ['Pataliputra',[25.60,85.14],'Near present-day Patna. It was the Mauryan imperial capital and sat within the river networks of the Gangetic plain.',
    ['Britannica · Patna','https://www.britannica.com/place/Patna']],
  ['Taxila',[33.75,72.79],'A major ancient center of learning and exchange at a crossroads linking South Asia and Central Asia.',
    ['UNESCO · Taxila','https://whc.unesco.org/en/list/139/']],
  ['Rome',[41.89,12.49],'The political center from which the Roman state expanded around the Mediterranean.',
    ['UNESCO · Historic Centre of Rome','https://whc.unesco.org/en/list/91/']],
  ['Samarkand',[39.65,66.96],'A Silk Roads crossroads where trade and patronage helped shape the city’s architecture and culture.',
    ['UNESCO · Samarkand','https://whc.unesco.org/en/list/603/']],
  ['Chang’an',[34.26,108.94],'An imperial capital near modern Xi’an and an eastern hub of the Silk Roads.',
    ['UNESCO · Chang’an–Tianshan Corridor','https://whc.unesco.org/en/list/1442/']],
  ['Calicut (Kozhikode)',[11.25,75.78],'A Malabar Coast port that became an important center of the Indian Ocean spice trade.',
    ['Britannica · Kozhikode','https://www.britannica.com/place/Kozhikode']],
  ['Malacca',[2.20,102.25],'A port on the Strait of Malacca that linked commerce between the Indian Ocean and the South China Sea.',
    ['UNESCO · Melaka and George Town','https://whc.unesco.org/en/list/1223/']],
  ['Karakorum',[47.20,102.84],'The Mongol imperial capital developed under Ögedei in Mongolia’s Orkhon Valley.',
    ['UNESCO · Orkhon Valley','https://whc.unesco.org/en/list/1081/']],
];

export const routes = [
  ['Silk Roads · overland corridors',[[34.26,108.94],[36.06,103.83],[40.14,94.66],[39.47,75.99],[41.31,69.24],[39.65,66.96],[37.66,62.17],[35.69,51.39],[36.20,37.16]],
    'A network of routes carried silk, horses, paper and other goods between East, Central and West Asia. Traders, pilgrims and travelers also shared knowledge and religious traditions.',
    ['UNESCO · About the Silk Roads','https://en.unesco.org/silkroad/about-silk-roads']],
  ['Indian Ocean · maritime trade',[[12.80,45.03],[14.0,53.0],[13.5,65.0],[11.25,75.78],[6.93,79.85],[5.8,82.0],[7.0,94.0],[5.5,98.25],[2.20,102.25],[1.27,103.80],[6.0,108.5],[22.30,114.17]],
    'Seasonal monsoon winds shaped voyages between Arabian, South Asian and Southeast Asian ports. Common cargoes included spices, textiles and ceramics.',
    ['UNESCO · Maritime Silk Roads','https://en.unesco.org/silkroad/content/maritime-silk-roads']],
];
