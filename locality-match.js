// OpenStreetMap way 60981432 is a road, not a verified locality centroid.
export function localityMatch(text){
  const q=text.toLowerCase().replace(/[,\s]+/g,' ').trim();
  if(!/^(?:ma[rn]ipur(?: main (?:rd|road))? muzaffarpur|muzaffarpur ma[rn]ipur)(?: bihar)?(?: india)?$/.test(q))return null;
  return {name:'Maripur Main Rd',region:'Muzaffarpur, Bihar, India',center:[85.3602006,26.1221758],alternative:q.includes('manipur')};
}
