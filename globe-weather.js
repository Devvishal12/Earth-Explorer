// Adapted from Devvishal12/core, fa7562e.
import * as THREE from './vendor/three.module.min.js';
const GLOBAL_LATS = [
    -72,
    -54,
    -36,
    -18,
    0,
    18,
    36,
    54,
    72
];
const GLOBAL_LONS = [
    -170,
    -150,
    -130,
    -110,
    -90,
    -70,
    -50,
    -30,
    -10,
    10,
    30,
    50,
    70,
    90,
    110,
    130,
    150,
    170
];

let cachedGlobalWind = null;
function windToVector(speedKmh, directionFromDeg, precipitationMm, cloudCoverPct) {
    const rad = directionFromDeg * Math.PI / 180;
    return {
        uEast: -speedKmh * Math.sin(rad),
        vNorth: -speedKmh * Math.cos(rad),
        speedKmh,
        precipitationMm,
        cloudCoverPct
    };
}
export async function fetchGlobalWindGrid(force = false,signal) {
    if (!force && cachedGlobalWind && Date.now() - cachedGlobalWind.updatedAt < 600_000) {
        return cachedGlobalWind;
    }
    const qLats = [];
    const qLons = [];
    for (const la of GLOBAL_LATS){
        for (const lo of GLOBAL_LONS){
            qLats.push(la);
            qLons.push(lo);
        }
    }
    const rows = [];
    for(let i=0;i<qLats.length;i+=54){
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${qLats.slice(i,i+54)}&longitude=${qLons.slice(i,i+54)}&current=wind_speed_10m,wind_direction_10m,precipitation,cloud_cover&timeformat=unixtime`;
        const res = await fetch(url,{signal});
        if(!res.ok)throw Error('Wind grid unavailable');
        rows.push(...await res.json());
    }
    if(rows.length!==qLats.length||rows.some(({current:c})=>!c||![c.time,c.wind_speed_10m,c.wind_direction_10m,c.precipitation,c.cloud_cover].every(Number.isFinite)))throw Error('Incomplete wind grid');
    const cells = rows.map((row)=>windToVector(row.current?.wind_speed_10m ?? 0, row.current?.wind_direction_10m ?? 0, row.current?.precipitation ?? 0, row.current?.cloud_cover ?? 0));
    cachedGlobalWind = {
        lats: GLOBAL_LATS,
        lons: GLOBAL_LONS,
        cells,
        observedAt: rows[0].current.time*1000, updatedAt: Date.now()
    };
    return cachedGlobalWind;
}
export function sampleWindAt(grid, lon, lat, out = {
    uEast: 0,
    vNorth: 0,
    speedKmh: 0,
    precipitationMm: 0,
    cloudCoverPct: 0
}) {
    const { lats, lons, cells } = grid;
    const nLat = lats.length;
    const nLon = lons.length;
    if (!nLat || !nLon || !cells.length) return out;
    const clampedLat = Math.max(lats[0], Math.min(lats[nLat - 1], lat));
    let latIdx = 0;
    while(latIdx < nLat - 2 && lats[latIdx + 1] < clampedLat){
        latIdx++;
    }
    const latSpan = lats[latIdx + 1] - lats[latIdx] || 1;
    const ty = Math.max(0, Math.min(1, (clampedLat - lats[latIdx]) / latSpan));
    let normLon = lon;
    while(normLon > 180)normLon -= 360;
    while(normLon < -180)normLon += 360;
    let lonIdx0 = 0;
    let lonIdx1 = 0;
    let tx = 0;
    const isGlobalGrid = nLon === GLOBAL_LONS.length && lons[0] === -170 && lons[nLon - 1] === 170;
    if (isGlobalGrid) {
        const f = ((normLon + 170) / 20 + nLon) % nLon;
        lonIdx0 = Math.floor(f) % nLon;
        lonIdx1 = (lonIdx0 + 1) % nLon;
        tx = f - Math.floor(f);
    } else {
        const clampedLon = Math.max(lons[0], Math.min(lons[nLon - 1], normLon));
        while(lonIdx0 < nLon - 2 && lons[lonIdx0 + 1] < clampedLon){
            lonIdx0++;
        }
        lonIdx1 = Math.min(nLon - 1, lonIdx0 + 1);
        const span = lons[lonIdx1] - lons[lonIdx0] || 1;
        tx = Math.max(0, Math.min(1, (clampedLon - lons[lonIdx0]) / span));
    }
    const c00 = cells[latIdx * nLon + lonIdx0];
    const c10 = cells[latIdx * nLon + lonIdx1];
    const c01 = cells[Math.min(nLat - 1, latIdx + 1) * nLon + lonIdx0];
    const c11 = cells[Math.min(nLat - 1, latIdx + 1) * nLon + lonIdx1];
    const bilerp = (a, b, c, d)=>(a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    const u = bilerp(c00.uEast, c10.uEast, c01.uEast, c11.uEast);
    const v = bilerp(c00.vNorth, c10.vNorth, c01.vNorth, c11.vNorth);
    out.uEast = u;
    out.vNorth = v;
    out.speedKmh = Math.hypot(u, v);
    out.precipitationMm = bilerp(c00.precipitationMm, c10.precipitationMm, c01.precipitationMm, c11.precipitationMm);
    out.cloudCoverPct = bilerp(c00.cloudCoverPct, c10.cloudCoverPct, c01.cloudCoverPct, c11.cloudCoverPct);
    return out;
}
const RADIANS = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const STREAM_COUNT = 1100;
const TRAIL_STEPS = 4;
const SEGMENTS_PER_STREAM = TRAIL_STEPS - 1;
const TOTAL_VERTICES = STREAM_COUNT * SEGMENTS_PER_STREAM * 2;
const WIND_RADIUS = 1.0195;
const _sample = {
    uEast: 0,
    vNorth: 0,
    speedKmh: 0,
    precipitationMm: 0,
    cloudCoverPct: 0
};
const _ptA = new THREE.Vector3();
const _ptB = new THREE.Vector3();
function lonLatToSphere(lonDeg, latDeg, radius, out) {
    const lon = lonDeg * RADIANS;
    const lat = latDeg * RADIANS;
    const cosLat = Math.cos(lat);
    out.set(radius * cosLat * Math.sin(lon), radius * Math.sin(lat), radius * cosLat * Math.cos(lon));
}
function writeSpeedColor(speedKmh, brightness, colors, idx) {
    let r = 0.22;
    let g = 0.74;
    let b = 0.97;
    if (speedKmh > 55) {
        r = 0.98;
        g = 0.44;
        b = 0.52;
    } else if (speedKmh > 35) {
        r = 0.98;
        g = 0.80;
        b = 0.14;
    } else if (speedKmh > 18) {
        r = 0.18;
        g = 0.83;
        b = 0.75;
    }
    colors[idx] = r * brightness;
    colors[idx + 1] = g * brightness;
    colors[idx + 2] = b * brightness;
}
export function createWeatherRadar3DSystem(maxAnisotropy) {
    const group = new THREE.Group();
    group.visible = false;
    const radarGeo = new THREE.SphereGeometry(1.0155, 72, 54);
    radarGeo.rotateY(-Math.PI / 2);
    const radarMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false
    });
    const radarMesh = new THREE.Mesh(radarGeo, radarMat);
    radarMesh.renderOrder = 3;
    radarMesh.visible = false;
    group.add(radarMesh);
    let currentRadarTex = null;
    const positions = new Float32Array(TOTAL_VERTICES * 3);
    const colors = new Float32Array(TOTAL_VERTICES * 3);
    const windGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    windGeo.setAttribute('position', posAttr);
    windGeo.setAttribute('color', colAttr);
    const windMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
    });
    const windLines = new THREE.LineSegments(windGeo, windMat);
    windLines.renderOrder = 4;
    windLines.frustumCulled = false;
    windLines.visible = false;
    group.add(windLines);
    const pAge = new Float32Array(STREAM_COUNT);
    const pMaxAge = new Float32Array(STREAM_COUNT);
    const pTrailLon = new Float32Array(STREAM_COUNT * TRAIL_STEPS);
    const pTrailLat = new Float32Array(STREAM_COUNT * TRAIL_STEPS);
    let seed = 5109;
    const rand = ()=>(seed = seed * 48271 % 2147483647) / 2147483647;
    function respawnParticle(i, randomAge = false) {
        const lon = rand() * 360 - 180;
        const lat = Math.asin((rand() * 2 - 1) * 0.94) * RAD_TO_DEG;
        const base = i * TRAIL_STEPS;
        for(let s = 0; s < TRAIL_STEPS; s++){
            pTrailLon[base + s] = lon;
            pTrailLat[base + s] = lat;
        }
        pMaxAge[i] = 2.4 + rand() * 3.0;
        pAge[i] = randomAge ? rand() * pMaxAge[i] : 0;
    }
    for(let i = 0; i < STREAM_COUNT; i++){
        respawnParticle(i, true);
    }
    let windGrid = null;
    let enabled = false;
    return {
        group,
        setVisible (visible) {
            enabled = visible;
            group.visible = visible;
        },
        setRadarCanvas (canvas) {
            if (currentRadarTex) {
                currentRadarTex.dispose();
                currentRadarTex = null;
            }
            if (!canvas) {
                radarMat.map = null;
                radarMesh.visible = false;
                return;
            }
            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.anisotropy = Math.min(4, maxAnisotropy);
            tex.needsUpdate = true;
            currentRadarTex = tex;
            radarMat.map = tex;
            radarMat.needsUpdate = true;
            radarMesh.visible = true;
        },
        setWindGrid (grid) {
            windGrid = grid;
            windLines.visible = Boolean(grid);
        },
        update (dtSec) {
            if (!enabled || !windGrid) return;
            const stepDt = Math.min(0.05, Math.max(0.005, dtSec));
            const advectScale = 0.088 * stepDt;
            for(let i = 0; i < STREAM_COUNT; i++){
                pAge[i] += stepDt;
                const base = i * TRAIL_STEPS;
                let headLon = pTrailLon[base];
                let headLat = pTrailLat[base];
                if (pAge[i] >= pMaxAge[i] || Math.abs(headLat) > 81) {
                    respawnParticle(i, false);
                    headLon = pTrailLon[base];
                    headLat = pTrailLat[base];
                }
                sampleWindAt(windGrid, headLon, headLat, _sample);
                for(let s = TRAIL_STEPS - 1; s > 0; s--){
                    pTrailLon[base + s] = pTrailLon[base + s - 1];
                    pTrailLat[base + s] = pTrailLat[base + s - 1];
                }
                const cosLat = Math.max(0.24, Math.cos(headLat * RADIANS));
                let nextLon = headLon + _sample.uEast * advectScale / cosLat;
                if (nextLon > 180) nextLon -= 360;
                if (nextLon < -180) nextLon += 360;
                const nextLat = THREE.MathUtils.clamp(headLat + _sample.vNorth * advectScale, -82, 82);
                pTrailLon[base] = nextLon;
                pTrailLat[base] = nextLat;
                const lifeT = pAge[i] / pMaxAge[i];
                const env = Math.sin(Math.min(1, lifeT) * Math.PI);
                for(let s = 0; s < SEGMENTS_PER_STREAM; s++){
                    const lon0 = pTrailLon[base + s];
                    const lat0 = pTrailLat[base + s];
                    const lon1 = pTrailLon[base + s + 1];
                    const lat1 = pTrailLat[base + s + 1];
                    const vBase = (i * SEGMENTS_PER_STREAM + s) * 6;
                    if (Math.abs(lon0 - lon1) > 120) {
                        positions[vBase] = 0;
                        positions[vBase + 1] = 0;
                        positions[vBase + 2] = 0;
                        positions[vBase + 3] = 0;
                        positions[vBase + 4] = 0;
                        positions[vBase + 5] = 0;
                        continue;
                    }
                    lonLatToSphere(lon0, lat0, WIND_RADIUS, _ptA);
                    lonLatToSphere(lon1, lat1, WIND_RADIUS, _ptB);
                    positions[vBase] = _ptA.x;
                    positions[vBase + 1] = _ptA.y;
                    positions[vBase + 2] = _ptA.z;
                    positions[vBase + 3] = _ptB.x;
                    positions[vBase + 4] = _ptB.y;
                    positions[vBase + 5] = _ptB.z;
                    const headBright = env * (1 - s / SEGMENTS_PER_STREAM);
                    const tailBright = env * (1 - (s + 1) / SEGMENTS_PER_STREAM);
                    writeSpeedColor(_sample.speedKmh, headBright, colors, vBase);
                    writeSpeedColor(_sample.speedKmh, tailBright, colors, vBase + 3);
                }
            }
            posAttr.needsUpdate = true;
            colAttr.needsUpdate = true;
        },
        dispose () {
            if (currentRadarTex) {
                currentRadarTex.dispose();
                currentRadarTex = null;
            }
            radarGeo.dispose();
            radarMat.dispose();
            windGeo.dispose();
            windMat.dispose();
        }
    };
}
