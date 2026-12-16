// Adapted from Devvishal12/core, fa7562e.
import * as THREE from './vendor/three.module.min.js';
const RADIANS = Math.PI / 180;
const LAYER_META = [
    {
        id: 'crust',
        title: 'Crust',
        accent: '#7dd3fc'
    },
    {
        id: 'mantle',
        title: 'Mantle',
        accent: '#fb7185'
    },
    {
        id: 'outer-core',
        title: 'Outer Core',
        accent: '#fbbf24'
    },
    {
        id: 'inner-core',
        title: 'Inner Core',
        accent: '#fde047'
    }
];
const _proj = new THREE.Vector3();
const _worldAnchor = new THREE.Vector3();
function createRemappedHemisphere(radius, phiStart, phiLength, wSeg = 64, hSeg = 48) {
    const geo = new THREE.SphereGeometry(radius, wSeg, hSeg, phiStart, phiLength);
    const uv = geo.attributes.uv;
    for(let i = 0; i < uv.count; i++){
        const uLocal = uv.getX(i);
        const uGlobal = (phiStart + uLocal * phiLength) / (Math.PI * 2);
        uv.setX(i, uGlobal);
    }
    uv.needsUpdate = true;
    geo.rotateY(-Math.PI / 2);
    return geo;
}
function createCutFaceRing(innerRadius, outerRadius, cutLonRad, facingRight, thetaSegments = 72) {
    const geo = new THREE.RingGeometry(innerRadius, outerRadius, thetaSegments, 6);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const span = Math.max(0.0001, outerRadius - innerRadius);
    for(let i = 0; i < pos.count; i++){
        const x = pos.getX(i);
        const y = pos.getY(i);
        const r = Math.hypot(x, y);
        const t = THREE.MathUtils.clamp((r - innerRadius) / span, 0, 1);
        const ang = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2);
        uv.setXY(i, t, ang);
    }
    uv.needsUpdate = true;
    geo.rotateY(facingRight ? Math.PI / 2 : -Math.PI / 2);
    geo.rotateY(cutLonRad);
    return geo;
}
function createMantleSurfaceTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, size / 2);
    grad.addColorStop(0, '#5f120b');
    grad.addColorStop(0.5, '#8c1d0c');
    grad.addColorStop(1, '#581009');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    let seed = 7331;
    const rand = ()=>(seed = seed * 48271 % 2147483647) / 2147483647;
    for(let i = 0; i < 95; i++){
        const x = rand() * canvas.width;
        const y = rand() * canvas.height;
        const r = 14 + rand() * 38;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        const hot = rand() > 0.35;
        g.addColorStop(0, hot ? 'rgba(255, 138, 36, 0.62)' : 'rgba(220, 48, 18, 0.55)');
        g.addColorStop(0.55, 'rgba(130, 22, 10, 0.32)');
        g.addColorStop(1, 'rgba(70, 10, 8, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    for(let i = 0; i < 120; i++){
        const x = rand() * canvas.width;
        const y = rand() * canvas.height;
        const r = 6 + rand() * 20;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(42, 8, 6, 0.58)');
        g.addColorStop(1, 'rgba(42, 8, 6, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
}
function createRadialSectionTexture(kind) {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    if (kind === 'crust') {
        grad.addColorStop(0, '#5a1e12');
        grad.addColorStop(0.45, '#4b2a1e');
        grad.addColorStop(0.85, '#3b332d');
        grad.addColorStop(1, '#2a2a2c');
    } else if (kind === 'mantle') {
        grad.addColorStop(0, '#ff8d24');
        grad.addColorStop(0.18, '#df4312');
        grad.addColorStop(0.55, '#a8220d');
        grad.addColorStop(0.86, '#7a160a');
        grad.addColorStop(1, '#55120a');
    } else if (kind === 'outer-core') {
        grad.addColorStop(0, '#ffe066');
        grad.addColorStop(0.28, '#f59e0b');
        grad.addColorStop(0.7, '#d95b12');
        grad.addColorStop(1, '#9a2f0c');
    } else {
        grad.addColorStop(0, '#f59e0b');
        grad.addColorStop(0.28, '#c2410c');
        grad.addColorStop(0.30, '#881b0b');
        grad.addColorStop(0.75, '#b82b10');
        grad.addColorStop(0.92, '#5c140b');
        grad.addColorStop(0.95, '#3f2c24');
        grad.addColorStop(1, '#26292e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    let seed = kind === 'outer-core' ? 9123 : 4517;
    const rand = ()=>(seed = seed * 48271 % 2147483647) / 2147483647;
    const count = kind === 'crust' ? 40 : 110;
    for(let i = 0; i < count; i++){
        const x = rand() * w;
        const y = rand() * h;
        const rx = 8 + rand() * 34;
        const ry = 10 + rand() * 26;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        if (kind === 'outer-core') {
            g.addColorStop(0, 'rgba(255, 224, 102, 0.32)');
            g.addColorStop(1, 'rgba(255, 160, 40, 0)');
        } else if (kind === 'crust') {
            g.addColorStop(0, 'rgba(24, 22, 24, 0.35)');
            g.addColorStop(1, 'rgba(24, 22, 24, 0)');
        } else {
            g.addColorStop(0, rand() > 0.45 ? 'rgba(255, 130, 32, 0.34)' : 'rgba(55, 8, 5, 0.32)');
            g.addColorStop(1, 'rgba(120, 20, 10, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}
function createOuterCoreSurfaceTexture() {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c2520e');
    grad.addColorStop(0.5, '#e88318');
    grad.addColorStop(1, '#ba490b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    let seed = 6611;
    const rand = ()=>(seed = seed * 48271 % 2147483647) / 2147483647;
    for(let i = 0; i < 85; i++){
        const x = rand() * w;
        const y = rand() * h;
        const r = 12 + rand() * 32;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rand() > 0.4 ? 'rgba(255, 224, 102, 0.56)' : 'rgba(154, 42, 8, 0.48)');
        g.addColorStop(1, 'rgba(200, 90, 14, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
}
export function createEarthLayersSystem(maxAnisotropy, onSelectLayer) {
    const rootGroup = new THREE.Group();
    rootGroup.visible = false;
    const cutawayAmbient = new THREE.AmbientLight('#ffe8d6', 0);
    rootGroup.add(cutawayAmbient);
    const cutawayKeyLight = new THREE.DirectionalLight('#fff8ed', 0);
    cutawayKeyLight.position.set(2.5, 2.2, 4.2);
    rootGroup.add(cutawayKeyLight);
    const innerCorePointLight = new THREE.PointLight('#ffbb44', 0, 4.5, 1.4);
    rootGroup.add(innerCorePointLight);
    const leftCrustGroup = new THREE.Group();
    const rightCrustGroup = new THREE.Group();
    const leftMantleGroup = new THREE.Group();
    const leftOuterCoreGroup = new THREE.Group();
    const innerCoreGroup = new THREE.Group();
    rootGroup.add(leftCrustGroup, rightCrustGroup, leftMantleGroup, leftOuterCoreGroup, innerCoreGroup);
    const mantleSurfaceTex = createMantleSurfaceTexture();
    mantleSurfaceTex.anisotropy = Math.min(4, maxAnisotropy);
    const outerCoreSurfaceTex = createOuterCoreSurfaceTexture();
    outerCoreSurfaceTex.anisotropy = Math.min(4, maxAnisotropy);
    const crustCapTex = createRadialSectionTexture('crust');
    const mantleCapTex = createRadialSectionTexture('mantle');
    const outerCoreCapTex = createRadialSectionTexture('outer-core');
    const fullBackCapTex = createRadialSectionTexture('full-back');
    const crustOuterMat = new THREE.MeshStandardMaterial({
        color: '#7aa2cc',
        roughness: 0.58,
        metalness: 0.04
    });
    const crustCloudMat = new THREE.MeshLambertMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.42,
        depthWrite: false
    });
    const crustInnerMat = new THREE.MeshStandardMaterial({
        color: '#5c1e12',
        roughness: 0.85,
        side: THREE.BackSide
    });
    const crustCapMat = new THREE.MeshStandardMaterial({
        map: crustCapTex,
        roughness: 0.78,
        emissive: '#3b150c',
        emissiveIntensity: 0.2
    });
    const mantleOuterMat = new THREE.MeshStandardMaterial({
        map: mantleSurfaceTex,
        emissiveMap: mantleSurfaceTex,
        emissive: '#ff5216',
        emissiveIntensity: 0.42,
        roughness: 0.68,
        metalness: 0.05
    });
    const mantleInnerMat = new THREE.MeshStandardMaterial({
        color: '#7a190c',
        emissive: '#992208',
        emissiveIntensity: 0.35,
        roughness: 0.75,
        side: THREE.BackSide
    });
    const mantleCapMat = new THREE.MeshStandardMaterial({
        map: mantleCapTex,
        emissiveMap: mantleCapTex,
        emissive: '#d93810',
        emissiveIntensity: 0.32,
        roughness: 0.7
    });
    const outerCoreMat = new THREE.MeshStandardMaterial({
        map: outerCoreSurfaceTex,
        emissiveMap: outerCoreSurfaceTex,
        emissive: '#f57c16',
        emissiveIntensity: 0.65,
        roughness: 0.42,
        metalness: 0.25
    });
    const outerCoreInnerMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.5,
        roughness: 0.5,
        side: THREE.BackSide
    });
    const outerCoreCapMat = new THREE.MeshStandardMaterial({
        map: outerCoreCapTex,
        emissiveMap: outerCoreCapTex,
        emissive: '#f59e0b',
        emissiveIntensity: 0.55,
        roughness: 0.48
    });
    const rightBackCapMat = new THREE.MeshStandardMaterial({
        map: fullBackCapTex,
        emissiveMap: fullBackCapTex,
        emissive: '#9a240c',
        emissiveIntensity: 0.24,
        roughness: 0.72
    });
    const innerCoreMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: {
                value: 0
            },
            uHighlight: {
                value: 0
            }
        },
        toneMapped: false,
        vertexShader: `
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
        fragmentShader: `
      uniform float uTime;
      uniform float uHighlight;
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
        float cells = sin(vPos.x * 28.0 + uTime * 0.9) * cos(vPos.y * 28.0 - uTime * 0.7) * sin(vPos.z * 28.0 + uTime * 1.1);
        float flare = 0.5 + 0.5 * cells;
        float pulse = 0.95 + 0.06 * sin(uTime * 2.4);
        vec3 rimCol = vec3(1.0, 0.58, 0.08);
        vec3 coreCol = vec3(1.0, 0.96, 0.46);
        vec3 col = mix(rimCol, coreCol, pow(ndv, 0.72) * 0.8 + flare * 0.25) * (pulse + uHighlight * 0.22);
        gl_FragColor = vec4(col, 1.0);
      }
    `
    });
    const innerCoreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.195, 48, 36), innerCoreMat);
    innerCoreMesh.userData.layerId = 'inner-core';
    innerCoreGroup.add(innerCoreMesh);
    const innerCoreGlowMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.BackSide,
        uniforms: {
            uOpacity: {
                value: 0.45
            }
        },
        vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
        fragmentShader: `
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = pow(clamp(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 0.0, 1.0), 2.2);
        gl_FragColor = vec4(1.0, 0.76, 0.18, rim * uOpacity);
      }
    `
    });
    const innerCoreGlow = new THREE.Mesh(new THREE.SphereGeometry(0.245, 32, 24), innerCoreGlowMat);
    innerCoreGroup.add(innerCoreGlow);
    let currentCutLon = 0;
    let rightAxis = new THREE.Vector3(1, 0, 0);
    let targetOpen = false;
    let manualAmount = null;
    let splitProgress = 0;
    let selectedLayer = null;
    let hasCloudTex = false;
    const clickableMeshes = [
        innerCoreMesh
    ];
    function clearGroupMeshes(group) {
        while(group.children.length){
            const child = group.children[0];
            child.geometry?.dispose();
            group.remove(child);
        }
    }
    function rebuildHemispheres(cutLonDeg) {
        currentCutLon = cutLonDeg;
        const cutLonRad = cutLonDeg * RADIANS;
        rightAxis.set(Math.cos(cutLonRad), 0, -Math.sin(cutLonRad)).normalize();
        const leftPhiStart = cutLonRad;
        const rightPhiStart = Math.PI + cutLonRad;
        clearGroupMeshes(leftCrustGroup);
        clearGroupMeshes(rightCrustGroup);
        clearGroupMeshes(leftMantleGroup);
        clearGroupMeshes(leftOuterCoreGroup);
        clickableMeshes.length = 0;
        clickableMeshes.push(innerCoreMesh);
        const tag = (mesh, id)=>{
            mesh.userData.layerId = id;
            clickableMeshes.push(mesh);
            return mesh;
        };
        leftCrustGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(1.0, leftPhiStart, Math.PI, 72, 52), crustOuterMat), 'crust'));
        const leftClouds = new THREE.Mesh(createRemappedHemisphere(1.012, leftPhiStart, Math.PI, 56, 40), crustCloudMat);
        leftClouds.visible = hasCloudTex;
        leftCrustGroup.add(leftClouds);
        leftCrustGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(0.945, leftPhiStart, Math.PI, 56, 40), crustInnerMat), 'crust'));
        leftCrustGroup.add(tag(new THREE.Mesh(createCutFaceRing(0.945, 1.0, cutLonRad, true, 72), crustCapMat), 'crust'));
        rightCrustGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(1.0, rightPhiStart, Math.PI, 72, 52), crustOuterMat), 'crust'));
        const rightClouds = new THREE.Mesh(createRemappedHemisphere(1.012, rightPhiStart, Math.PI, 56, 40), crustCloudMat);
        rightClouds.visible = hasCloudTex;
        rightCrustGroup.add(rightClouds);
        rightCrustGroup.add(tag(new THREE.Mesh(createCutFaceRing(0.195, 1.0, cutLonRad, false, 72), rightBackCapMat), 'crust'));
        const rightCenterCapGeo = new THREE.CircleGeometry(0.195, 48);
        rightCenterCapGeo.rotateY(-Math.PI / 2);
        rightCenterCapGeo.rotateY(cutLonRad);
        rightCrustGroup.add(tag(new THREE.Mesh(rightCenterCapGeo, outerCoreCapMat), 'outer-core'));
        leftMantleGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(0.945, leftPhiStart, Math.PI, 64, 48), mantleOuterMat), 'mantle'));
        leftMantleGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(0.43, leftPhiStart, Math.PI, 48, 36), mantleInnerMat), 'mantle'));
        leftMantleGroup.add(tag(new THREE.Mesh(createCutFaceRing(0.43, 0.945, cutLonRad, true, 72), mantleCapMat), 'mantle'));
        leftOuterCoreGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(0.43, leftPhiStart, Math.PI, 56, 40), outerCoreMat), 'outer-core'));
        leftOuterCoreGroup.add(tag(new THREE.Mesh(createRemappedHemisphere(0.195, leftPhiStart, Math.PI, 40, 28), outerCoreInnerMat), 'outer-core'));
        leftOuterCoreGroup.add(tag(new THREE.Mesh(createCutFaceRing(0.195, 0.43, cutLonRad, true, 64), outerCoreCapMat), 'outer-core'));
    }
    rebuildHemispheres(0);
    const labelLayer = document.createElement('div');
    labelLayer.className = 'earth-cutaway-label-layer';
    labelLayer.style.display = 'none';
    const anchors = LAYER_META.map((item)=>{
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'earth-cutaway-callout';
        btn.dataset.layer = item.id;
        btn.innerHTML = `<span class="earth-cutaway-dot" style="background:${item.accent}"></span><span class="earth-cutaway-stem"></span><span class="earth-cutaway-text">${item.title}</span>`;
        btn.addEventListener('click', (e)=>{
            e.stopPropagation();
            onSelectLayer(item.id);
        });
        labelLayer.appendChild(btn);
        const localAnchor = new THREE.Vector3();
        let group = leftCrustGroup;
        if (item.id === 'crust') {
            localAnchor.set(0, -0.84, 0.48);
            group = leftCrustGroup;
        } else if (item.id === 'mantle') {
            localAnchor.set(0, -0.60, 0.34);
            group = leftMantleGroup;
        } else if (item.id === 'outer-core') {
            localAnchor.set(0, -0.28, 0.18);
            group = leftOuterCoreGroup;
        } else {
            localAnchor.set(0, -0.14, 0.12);
            group = innerCoreGroup;
        }
        return {
            id: item.id,
            title: item.title,
            el: btn,
            localAnchor,
            group
        };
    });
    function updateAnchorPoints(cutLonDeg) {
        const rad = cutLonDeg * RADIANS;
        const seamForward = new THREE.Vector3(Math.sin(rad), 0, Math.cos(rad));
        anchors[0].localAnchor.set(seamForward.x * 0.46, -0.86, seamForward.z * 0.46);
        anchors[1].localAnchor.set(seamForward.x * 0.36, -0.62, seamForward.z * 0.36);
        anchors[2].localAnchor.set(seamForward.x * 0.22, -0.29, seamForward.z * 0.22);
        anchors[3].localAnchor.set(seamForward.x * 0.12, -0.15, seamForward.z * 0.12);
    }
    function applyHighlightStyles() {
        crustOuterMat.emissive.set(selectedLayer === 'crust' ? '#0ea5e9' : '#000000');
        crustOuterMat.emissiveIntensity = selectedLayer === 'crust' ? 0.28 : 0;
        mantleOuterMat.emissiveIntensity = selectedLayer === 'mantle' ? 0.72 : 0.42;
        mantleCapMat.emissiveIntensity = selectedLayer === 'mantle' ? 0.62 : 0.32;
        outerCoreMat.emissiveIntensity = selectedLayer === 'outer-core' ? 0.98 : 0.65;
        outerCoreCapMat.emissiveIntensity = selectedLayer === 'outer-core' ? 0.85 : 0.55;
        innerCoreMat.uniforms.uHighlight.value = selectedLayer === 'inner-core' ? 1.0 : 0.0;
        for (const a of anchors){
            a.el.classList.toggle('is-selected', selectedLayer === a.id);
        }
    }
    return {
        rootGroup,
        labelLayer,
        setOpen (open, currentViewLonDeg) {
            if (open && !targetOpen && splitProgress < 0.05) {
                rebuildHemispheres(currentViewLonDeg);
                updateAnchorPoints(currentViewLonDeg);
            }
            manualAmount = null;
            targetOpen = open;
        },
        setManualProgress (amount, currentViewLonDeg) {
            if (amount !== null && splitProgress < 0.02 && !rootGroup.visible) {
                rebuildHemispheres(currentViewLonDeg);
                updateAnchorPoints(currentViewLonDeg);
            }
            manualAmount = amount === null ? null : THREE.MathUtils.clamp(amount, 0, 1);
            if (amount !== null) {
                targetOpen = amount > 0.02;
            }
        },
        setSelectedLayer (layerId) {
            selectedLayer = layerId;
            applyHighlightStyles();
        },
        setCrustTexture (dayTex, cloudTex) {
            if (dayTex) {
                dayTex.wrapS = THREE.RepeatWrapping;
                crustOuterMat.color.set('#ffffff');
                crustOuterMat.map = dayTex;
                crustOuterMat.needsUpdate = true;
            }
            if (!cloudTex) {
                hasCloudTex = false;
                for(const group of [leftCrustGroup,rightCrustGroup])if(group.children[1])group.children[1].visible=false;
            }
            if (cloudTex) {
                hasCloudTex = true;
                cloudTex.wrapS = THREE.RepeatWrapping;
                crustCloudMat.alphaMap = cloudTex;
                crustCloudMat.needsUpdate = true;
                for (const grp of [
                    leftCrustGroup,
                    rightCrustGroup
                ]){
                    if (grp.children[1]) grp.children[1].visible = true;
                }
            }
        },
        getProgress () {
            return splitProgress;
        },
        isActive () {
            return targetOpen || manualAmount !== null || splitProgress > 0.002;
        },
        update (timeSec, dtSec, camera, width, height) {
            const target = manualAmount !== null ? manualAmount : targetOpen ? 1 : 0;
            splitProgress = THREE.MathUtils.damp(splitProgress, target, 4.4, dtSec);
            if (Math.abs(splitProgress - target) < 0.0012) {
                splitProgress = target;
            }
            const active = splitProgress > 0.002;
            rootGroup.visible = active;
            if (!active) {
                labelLayer.style.display = 'none';
                return;
            }
            const t = splitProgress * splitProgress * (3 - 2 * splitProgress);
            const yawLeft = -0.44 * t;
            const yawRight = 0.18 * t;
            leftCrustGroup.position.copy(rightAxis).multiplyScalar(-0.56 * t);
            leftCrustGroup.rotation.y = yawLeft;
            leftMantleGroup.position.copy(rightAxis).multiplyScalar(-0.27 * t);
            leftMantleGroup.rotation.y = yawLeft;
            leftOuterCoreGroup.position.copy(rightAxis).multiplyScalar(0.01 * t);
            leftOuterCoreGroup.rotation.y = yawLeft;
            innerCoreGroup.position.copy(rightAxis).multiplyScalar(0.24 * t);
            innerCoreGroup.rotation.y = timeSec * 0.18;
            rightCrustGroup.position.copy(rightAxis).multiplyScalar(0.84 * t);
            rightCrustGroup.rotation.y = yawRight;
            innerCoreMat.uniforms.uTime.value = timeSec;
            innerCoreGlowMat.uniforms.uOpacity.value = 0.48 * t;
            cutawayAmbient.intensity = 0.92 * t;
            cutawayKeyLight.intensity = 1.65 * t;
            cutawayKeyLight.position.copy(camera.position).normalize().multiplyScalar(5.5);
            cutawayKeyLight.position.y += 1.6;
            innerCorePointLight.position.copy(innerCoreGroup.position);
            innerCorePointLight.intensity = 2.6 * t;
            if (t < 0.35 || !width || !height) {
                labelLayer.style.display = 'none';
                return;
            }
            labelLayer.style.display = '';
            labelLayer.style.opacity = String(THREE.MathUtils.clamp((t - 0.35) / 0.35, 0, 1));
            for (const a of anchors){
                _worldAnchor.copy(a.localAnchor).applyMatrix4(a.group.matrixWorld);
                _proj.copy(_worldAnchor).project(camera);
                if (_proj.z > 1 || Math.abs(_proj.x) > 1.05 || Math.abs(_proj.y) > 1.05) {
                    a.el.style.display = 'none';
                    continue;
                }
                const sx = (_proj.x * 0.5 + 0.5) * width;
                const sy = (-_proj.y * 0.5 + 0.5) * height;
                a.el.style.display = '';
                a.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
            }
        },
        raycastLayer (raycaster) {
            if (!rootGroup.visible) return null;
            const hits = raycaster.intersectObjects(clickableMeshes, false);
            if (!hits.length) return null;
            const id = hits[0].object.userData.layerId;
            return id || null;
        },
        dispose () {
            labelLayer.remove();
            const geos = new Set();
            const mats = new Set();
            rootGroup.traverse((obj)=>{
                const m = obj;
                if (m.geometry && !geos.has(m.geometry)) {
                    geos.add(m.geometry);
                    m.geometry.dispose();
                }
                if (m.material) {
                    const arr = Array.isArray(m.material) ? m.material : [
                        m.material
                    ];
                    for (const mat of arr){
                        if (!mats.has(mat)) {
                            mats.add(mat);
                            mat.dispose();
                        }
                    }
                }
            });
            mantleSurfaceTex.dispose();
            outerCoreSurfaceTex.dispose();
            crustCapTex.dispose();
            mantleCapTex.dispose();
            outerCoreCapTex.dispose();
            fullBackCapTex.dispose();
        }
    };
}
