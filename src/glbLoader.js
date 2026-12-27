import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const EXPECTED_PARTS = [
  'front_visor',
  'led_bar',
  'cameras',
  'outer_shell',
  'circuit_board',
  'displays',
  'lenses',
  'face_cushion',
  'headband',
  'cable',
  'controller_left',
  'controller_right',
];

/**
 * Optional loader for a user-supplied .glb model.
 * Expects mesh/group names matching EXPECTED_PARTS so the same scroll animation applies.
 */
export function loadCustomGLB(url, onProgress) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.name = 'bose_vr_root';
        const parts = {};
        const partMaterialSets = {};

        EXPECTED_PARTS.forEach((name) => {
          const found = root.getObjectByName(name);
          if (found) {
            found.userData.homePos = found.position.clone();
            found.userData.homeRot = found.rotation.clone();
            found.userData.homeScale = found.scale.clone();
            parts[name] = found;

            const matSet = new Set();
            found.traverse((child) => {
              if (child.isMesh && child.material) matSet.add(child.material);
            });
            partMaterialSets[name] = Array.from(matSet);
          }
        });

        resolve({
          root,
          hmdGroup: root,
          parts,
          mats: {},
          ledCore: root.getObjectByName('led_emitter') || null,
          ledGlow: null,
          underGlow: null,
          trackingRings: [],
          soundWaveGroups: [],
          partMaterialSets,
          dispose: () => {
            root.traverse((obj) => {
              if (obj.geometry) obj.geometry.dispose();
              if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
                else obj.material.dispose();
              }
            });
          },
        });
      },
      (xhr) => {
        if (xhr.lengthComputable && onProgress) {
          onProgress(xhr.loaded / xhr.total);
        }
      },
      reject
    );
  });
}
