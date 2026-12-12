import * as THREE from './vendor/three.module.min.js';

const eiffel = {
  path:'./assets/eiffel-tower.stl',
  source:'https://commons.wikimedia.org/wiki/File:Eiffel.stl',
  credit:'Eiffel Tower model by ingoenius · CC0',
};

export async function loadLandmarkModel(name,signal) {
  if (name !== 'Eiffel Tower') return undefined;
  const request = AbortSignal.any([signal,AbortSignal.timeout(10000)]);
  const [response,{STLLoader}] = await Promise.all([
    fetch(eiffel.path,{signal:request}),
    import('./vendor/STLLoader.js'),
  ]);
  if (!response.ok) throw new Error('Landmark model unavailable');
  const bytes = await response.arrayBuffer();
  if (request.aborted) return undefined;
  return {...eiffel,geometry:new STLLoader().parse(bytes)};
}

export async function loadFacade(footprint,signal) {
  if (footprint.type !== 'way' || footprint.id !== 44187405 || signal.aborted) return undefined;
  const texture = await new THREE.TextureLoader().loadAsync('./assets/rashtrapati-facade.webp');
  if (signal.aborted) {
    texture.dispose();
    return undefined;
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  return {
    texture,
    edge:[8,7],
    source:'https://commons.wikimedia.org/wiki/File:Forecourt,_Rashtrapati_Bhavan_-_1.jpg',
    credit:'Cropped facade photo by Ronakshah1990 · CC BY-SA 4.0',
  };
}
