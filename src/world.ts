import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function setupWorld(scene: THREE.Scene): void {
  // Langit & Kabut Senja
  const skyColor = 0xffb38a;
  scene.background = new THREE.Color(skyColor);
  scene.fog = new THREE.FogExp2(skyColor, 0.008);

  // Pencahayaan
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff0dd, 1.8);
  sunLight.position.set(50, 80, 40);
  sunLight.castShadow = true;
  scene.add(sunLight);

  // Memuat Aset Lintasan dari Blender
  const loader = new GLTFLoader();
  loader.load('/assets/lintasan.glb', (gltf) => {
    const mapModel = gltf.scene;
    mapModel.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.receiveShadow = true;
        child.castShadow = true;
      }
    });
    scene.add(mapModel);
  });
}