import {query} from './city-data.js';

export const wikidata = 'https://www.wikidata.org';
const summaries = new Map();

export function statePopulation(claims) {
  return (claims.P1082 || []).filter(claim => claim.rank !== 'deprecated').map(claim => {
    const amount = Number(claim.mainsnak?.datavalue?.value?.amount);
    const time = claim.qualifiers?.P585?.[0]?.datavalue?.value?.time;
    return {amount,year:Number(time?.match(/^\+(\d+)-/)?.[1]) || 0,preferred:claim.rank==='preferred'};
  }).filter(entry => Number.isFinite(entry.amount) && entry.amount > 0)
    .sort((a,b) => b.preferred-a.preferred || b.year-a.year)[0];
}

export async function stateCapitals(claims) {
  const current = (claims.P36 || []).filter(claim => claim.rank !== 'deprecated' && !claim.qualifiers?.P582);
  const preferred = current.filter(claim => claim.rank === 'preferred');
  const ids = [...new Set((preferred.length ? preferred : current).map(claim => claim.mainsnak?.datavalue?.value?.id).filter(Boolean))];
  if (!ids.length) return [];
  const result = await query(wikidata,{action:'wbgetentities',ids:ids.join('|'),props:'labels',languages:'en',languagefallback:'1'},AbortSignal.timeout(10000));
  return ids.map(id => result.entities?.[id]?.labels?.en?.value).filter(Boolean);
}

export function stateSummary(entity) {
  if (!entity) return Promise.resolve({});
  if (!summaries.has(entity)) {
    const summary = query(wikidata,{action:'wbgetentities',ids:entity,props:'claims'},AbortSignal.timeout(10000))
      .then(async data => {
        const claims = data.entities?.[entity]?.claims || {};
        const population = statePopulation(claims);
        const capitals = await stateCapitals(claims).catch(() => []);
        return {population,capitals};
      })
      .catch(() => {
        summaries.delete(entity);
        return {};
      });
    summaries.set(entity,summary);
  }
  return summaries.get(entity);
}
