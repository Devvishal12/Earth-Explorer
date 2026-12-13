export const landforms = [
  {
    name:'Himalayas', type:'Mountain range', india:true, point:[28.3,84.2], zoom:6,
    location:'South Asia', measure:['Highest summit', 'Mount Everest · 8,848.86 m'],
    formation:'The Indian plate collided with Eurasia, shortening and thickening the crust. Continued uplift and erosion by rivers and glaciers shape the range.',
    source:'https://www.britannica.com/place/Himalayas', photoKey:'Himalayas', alt:'Satellite view of the Himalayas and neighboring mountain ranges',
  },
  {
    name:'Western Ghats', type:'Mountain range', india:true, point:[13.2,75.4], zoom:6,
    location:'Western India', measure:['Highest summit', 'Anamudi · about 2,695 m'],
    formation:'The Ghats form a steep escarpment on the western edge of the Deccan. The landscape reflects rifting along India’s western margin and long erosion, with extensive basalt in the north and older rocks in the south.',
    source:'https://www.britannica.com/place/Western-Ghats', photoKey:'Western_Ghats', alt:'Anamudi in the Western Ghats',
  },
  {
    name:'Deccan Plateau', type:'Plateau', india:true, point:[17.3,77.5], zoom:6,
    location:'Peninsular India', measure:['Typical elevation', 'About 600 m above sea level'],
    formation:'The plateau sits on ancient continental rocks. In the northwest, enormous eruptions around 66 million years ago spread thick basalt lava flows that now form the stepped Deccan Traps.',
    source:'https://www.britannica.com/place/Deccan', photoKey:'Deccan_Plateau', alt:'Rocky landscape in the Raichur Doab on the Deccan Plateau',
  },
  {
    name:'Thar Desert', type:'Desert', india:true, point:[26.95,71.2], zoom:6,
    location:'Northwestern India and southeastern Pakistan', measure:['Dominant terrain', 'Sand dunes, sandy plains and rocky areas'],
    formation:'Low and irregular rainfall limits vegetation. Wind transports and piles sand into dunes, while occasional rain and streams reshape the ground between them.',
    source:'https://www.britannica.com/place/Thar-Desert', photoKey:'Thar_Desert', alt:'Sand dunes in the Thar Desert in Rajasthan',
  },
  {
    name:'Andes', type:'Mountain range', point:[-20,-69.1], zoom:5,
    location:'Western South America', measure:['Highest summit', 'Aconcagua · about 6,961 m'],
    formation:'Along much of South America’s western margin, the Nazca Plate descends beneath the South American Plate. Crustal shortening, uplift and volcanism have built the range over millions of years.',
    source:'https://www.britannica.com/place/Andes-Mountains', photoKey:'Andes', alt:'Panoramic view of the Andes in Chile',
  },
  {
    name:'Tibetan Plateau', type:'Plateau', point:[33.5,89], zoom:5,
    location:'Central Asia', measure:['Average elevation', 'About 4,500 m above sea level'],
    formation:'The collision of India and Eurasia thickened the continental crust and helped raise the plateau. Rivers and glaciers continue to carve its margins.',
    source:'https://www.britannica.com/place/Plateau-of-Tibet', photoKey:'Tibetan_Plateau', alt:'Satellite view of the Tibetan Plateau north of the Himalayas',
  },
  {
    name:'Sahara', type:'Desert', point:[23,12], zoom:4,
    location:'Northern Africa', measure:['Area', 'About 8.6 million km²'],
    formation:'Dry subtropical air helps maintain the desert climate. Wind, rare floods and long wet–dry climate shifts have shaped its dunes, gravel plains and rocky plateaus.',
    source:'https://www.britannica.com/place/Sahara-desert-Africa', photoKey:'Sahara', alt:'Satellite view of the Sahara in Northern Africa',
  },
  {
    name:'Grand Canyon', type:'Canyon', point:[36.1,-112.12], zoom:9,
    location:'Arizona, United States', measure:['Depth', 'Up to approximately 1.8 km'],
    formation:'The Colorado River and its tributaries cut into the uplifted Colorado Plateau. Weathering, floods and slope failures widened the canyon and exposed layers of very different ages.',
    source:'https://www.nps.gov/grca/learn/nature/geologicformations.htm', photoKey:'Grand_Canyon', alt:'The Colorado River winding through the Grand Canyon',
  },
];

export const photos = {
  Himalayas: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Himalayas_and_allied_ranges_NASA_Landsat_showing_the_eight_thousanders%2C_annotated_with_major_rivers.jpg/330px-Himalayas_and_allied_ranges_NASA_Landsat_showing_the_eight_thousanders%2C_annotated_with_major_rivers.jpg", "https://commons.wikimedia.org/wiki/File:Himalayas_and_allied_ranges_NASA_Landsat_showing_the_eight_thousanders%2C_annotated_with_major_rivers.jpg", "NASA Landsat image · Public domain"],
  Western_Ghats: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/AnaimudiPeak_DSC_4834.jpg/330px-AnaimudiPeak_DSC_4834.jpg", "https://commons.wikimedia.org/wiki/File:AnaimudiPeak_DSC_4834.jpg", "Mdmadhu · CC BY-SA 4.0"],
  Deccan_Plateau: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Raichur_Doab.jpg/250px-Raichur_Doab.jpg", "https://commons.wikimedia.org/wiki/File:Raichur_Doab.jpg", "Karl J Schmidt · CC BY-SA 4.0"],
  Thar_Desert: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Thar_desert_Rajasthan_India.jpg/330px-Thar_desert_Rajasthan_India.jpg", "https://commons.wikimedia.org/wiki/File:Thar_desert_Rajasthan_India.jpg", "sushmita balasubramani · CC BY 2.0"],
  Andes: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Panoramic_view_Andes-Chile.jpg/330px-Panoramic_view_Andes-Chile.jpg", "https://commons.wikimedia.org/wiki/File:Panoramic_view_Andes-Chile.jpg", "Diego Delso · CC BY-SA 3.0"],
  Tibetan_Plateau: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Himalaya_composite.jpg/330px-Himalaya_composite.jpg", "https://commons.wikimedia.org/wiki/File:Himalaya_composite.jpg", "NASA · Public domain"],
  Sahara: ["https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Sahara_real_color.jpg/330px-Sahara_real_color.jpg", "https://commons.wikimedia.org/wiki/File:Sahara_real_color.jpg", "Project Apollo Archive · Public domain"],
  Grand_Canyon: ["assets/land.webp", "https://commons.wikimedia.org/wiki/File:Canyon_River_Tree_%28165872763%29.jpeg", "Lennart Sikkema · CC BY 3.0"],
};
