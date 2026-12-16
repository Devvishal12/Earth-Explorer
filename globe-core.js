// Adapted from Devvishal12/core, fa7562e.
import * as THREE from './vendor/three.module.min.js';
export function createEarthCoreGroup() {
    const group = new THREE.Group();
    group.visible = false;
    const innerCoreMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: {
                value: 0
            }
        },
        toneMapped: false,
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
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
        float pulse = 0.92 + 0.08 * sin(uTime * 2.2);
        vec3 core = mix(vec3(1.0, 0.62, 0.16), vec3(1.0, 0.96, 0.80), pow(ndv, 1.4)) * pulse;
        gl_FragColor = vec4(core, 1.0);
      }
    `
    });
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.19, 32, 24), innerCoreMat);
    group.add(innerCore);
    const outerCoreMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
            uTime: {
                value: 0
            }
        },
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
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float wave = sin(vPos.x * 14.0 + uTime * 1.4) * cos(vPos.y * 14.0 - uTime * 1.1) * sin(vPos.z * 14.0 + uTime * 0.9);
        float rim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vView))), 0.0, 1.0), 1.6);
        vec3 col = mix(vec3(0.95, 0.28, 0.05), vec3(1.0, 0.65, 0.18), 0.5 + 0.5 * wave);
        gl_FragColor = vec4(col, 0.34 + rim * 0.38);
      }
    `
    });
    const outerCore = new THREE.Mesh(new THREE.SphereGeometry(0.42, 36, 28), outerCoreMat);
    group.add(outerCore);
    const mantleMat = new THREE.MeshBasicMaterial({
        color: '#fb923c',
        wireframe: true,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
    });
    const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 16), mantleMat);
    group.add(mantle);
    const axisMat = new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.45,
        depthWrite: false
    });
    const axisRod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 2.32, 8), axisMat);
    group.add(axisRod);
    return {
        group,
        update (timeSec) {
            innerCoreMat.uniforms.uTime.value = timeSec;
            outerCoreMat.uniforms.uTime.value = timeSec;
            mantle.rotation.y = timeSec * 0.06;
        }
    };
}
