// Adapted from Devvishal12/core, fa7562e.
import * as THREE from './vendor/three.module.min.js';
const RADIANS = Math.PI / 180;
export function surfacePoint(longitude, latitude, radius = 1, target = new THREE.Vector3()) {
    const lon = longitude * RADIANS;
    const lat = latitude * RADIANS;
    const cosLat = Math.cos(lat);
    return target.set(radius * cosLat * Math.sin(lon), radius * Math.sin(lat), radius * cosLat * Math.cos(lon));
}
export function buildGraticuleGroup() {
    const group = new THREE.Group();
    const radius = 1.0018;
    const majorVerts = [];
    const minorVerts = [];
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for(let lat = -60; lat <= 60; lat += 30){
        const target = lat === 0 ? majorVerts : minorVerts;
        for(let lon = -180; lon < 180; lon += 4){
            surfacePoint(lon, lat, radius, p);
            surfacePoint(lon + 4, lat, radius, q);
            target.push(p.x, p.y, p.z, q.x, q.y, q.z);
        }
    }
    for (const lat of [
        23.44,
        -23.44,
        66.56,
        -66.56
    ]){
        for(let lon = -180; lon < 180; lon += 5){
            surfacePoint(lon, lat, radius, p);
            surfacePoint(lon + 5, lat, radius, q);
            minorVerts.push(p.x, p.y, p.z, q.x, q.y, q.z);
        }
    }
    for(let lon = -180; lon < 180; lon += 30){
        const target = lon === 0 ? majorVerts : minorVerts;
        for(let lat = -84; lat < 84; lat += 4){
            surfacePoint(lon, lat, radius, p);
            surfacePoint(lon, lat + 4, radius, q);
            target.push(p.x, p.y, p.z, q.x, q.y, q.z);
        }
    }
    const minorGeo = new THREE.BufferGeometry();
    minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorVerts, 3));
    group.add(new THREE.LineSegments(minorGeo, new THREE.LineBasicMaterial({
        color: '#93c5fd',
        transparent: true,
        opacity: 0.14,
        depthWrite: false
    })));
    const majorGeo = new THREE.BufferGeometry();
    majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorVerts, 3));
    group.add(new THREE.LineSegments(majorGeo, new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.34,
        depthWrite: false
    })));
    return group;
}
export function createMoonTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#9ea4ad';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    let seed = 4199;
    const rand = ()=>(seed = seed * 48271 % 2147483647) / 2147483647;
    for(let i = 0; i < 24; i++){
        const x = rand() * canvas.width;
        const y = rand() * canvas.height;
        const r = 8 + rand() * 24;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(72, 78, 88, 0.55)');
        grad.addColorStop(1, 'rgba(72, 78, 88, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    for(let i = 0; i < 95; i++){
        const x = rand() * canvas.width;
        const y = rand() * canvas.height;
        const r = 1.2 + rand() * 5;
        ctx.fillStyle = 'rgba(65, 70, 78, 0.48)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(218, 224, 232, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}
export function createCompositeOrbiterMesh(accentColor = '#38bdf8') {
    const craft = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        metalness: 0.85,
        roughness: 0.25
    });
    const foilMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        metalness: 0.92,
        roughness: 0.22
    });
    const panelMat = new THREE.MeshStandardMaterial({
        color: '#1e3a8a',
        metalness: 0.55,
        roughness: 0.28,
        emissive: '#0c2357',
        emissiveIntensity: 0.45
    });
    const beaconMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        toneMapped: false
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.028, 12), hullMat);
    core.rotation.z = Math.PI / 2;
    craft.add(core);
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.064), hullMat);
    craft.add(truss);
    const nodeA = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10), foilMat);
    nodeA.rotation.z = Math.PI / 2;
    nodeA.position.x = 0.017;
    craft.add(nodeA);
    const nodeB = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 8), foilMat);
    nodeB.position.x = -0.016;
    craft.add(nodeB);
    const wingGeo = new THREE.BoxGeometry(0.016, 0.001, 0.036);
    const wingLeft = new THREE.Mesh(wingGeo, panelMat);
    wingLeft.position.z = 0.028;
    craft.add(wingLeft);
    const wingRight = new THREE.Mesh(wingGeo, panelMat);
    wingRight.position.z = -0.028;
    craft.add(wingRight);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 8), beaconMat);
    beacon.position.y = 0.008;
    craft.add(beacon);
    return craft;
}
export function buildOrbits() {
    const orbitersGroup = new THREE.Group();
    const moonTex = createMoonTexture();
    const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 32, 24), new THREE.MeshStandardMaterial({
        map: moonTex,
        roughness: 0.92,
        metalness: 0.02
    }));
    orbitersGroup.add(moonMesh);
    const issTrackPts = [];
    for(let i = 0; i <= 128; i++){
        const a = i / 128 * Math.PI * 2;
        issTrackPts.push(new THREE.Vector3(Math.cos(a) * 1.19, 0, Math.sin(a) * 1.19));
    }
    const issOrbitRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(issTrackPts), new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.22,
        depthWrite: false
    }));
    issOrbitRing.rotation.x = 51.6 * RADIANS;
    issOrbitRing.rotation.z = 0.28;
    orbitersGroup.add(issOrbitRing);
    const issPivot = new THREE.Group();
    issPivot.rotation.x = 51.6 * RADIANS;
    issPivot.rotation.z = 0.28;
    const issCraft = createCompositeOrbiterMesh('#38bdf8');
    issCraft.position.set(1.19, 0, 0);
    issPivot.add(issCraft);
    orbitersGroup.add(issPivot);
    const polarPivot = new THREE.Group();
    polarPivot.rotation.z = 82 * RADIANS;
    polarPivot.rotation.y = 0.9;
    const polarCraft = createCompositeOrbiterMesh('#fbbf24');
    polarCraft.scale.setScalar(0.82);
    polarCraft.position.set(1.26, 0, 0);
    polarPivot.add(polarCraft);
    orbitersGroup.add(polarPivot);
    const polarTrack = issOrbitRing.clone();
    polarTrack.scale.setScalar(1.26 / 1.19);
    polarTrack.rotation.copy(polarPivot.rotation);
    polarTrack.material = issOrbitRing.material.clone();
    polarTrack.material.color.set('#fbbf24');
    orbitersGroup.add(polarTrack);
    return {
        group: orbitersGroup,
        update (timeSec) {
            const moonAngle = timeSec * .035;
            moonMesh.position.set(Math.cos(moonAngle) * 2.05, Math.sin(moonAngle * .5) * .35, Math.sin(moonAngle) * 2.05);
            moonMesh.rotation.y = -moonAngle;
            for (const [craft, radius, angle] of [
                [
                    issCraft,
                    1.19,
                    timeSec * .24
                ],
                [
                    polarCraft,
                    1.26,
                    timeSec * .16
                ]
            ]){
                craft.position.set(radius * Math.cos(angle), 0, radius * Math.sin(angle));
                craft.rotation.y = -angle;
            }
        }
    };
}
