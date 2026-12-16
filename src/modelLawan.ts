import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import decoderJs from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'
import decoderWasm from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'

let sumber: Promise<THREE.Group> | undefined

async function muatModel(): Promise<THREE.Group> {
  const draco = new DRACOLoader().setDecoderPath({ js: decoderJs, wasm: decoderWasm }).setWorkerLimit(2)
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync('/assets/ai-ferrari-458.glb')
    return gltf.scene
  } finally {
    draco.dispose()
  }
}

/** Ferrari 458 terperinci; geometri dibagi, material tiap lawan terpisah. */
export async function buatMobilLawan(warna: string): Promise<THREE.Group> {
  sumber ??= muatModel().catch(error => { sumber = undefined; throw error })
  const model = (await sumber).clone(true)
  const bahan = new Map<THREE.Material, THREE.Material>()
  model.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    const salin = (asal: THREE.Material) => {
      if (!bahan.has(asal)) bahan.set(asal, asal.clone())
      return bahan.get(asal)!
    }
    obj.material = Array.isArray(obj.material) ? obj.material.map(salin) : salin(obj.material)
    obj.castShadow = true
    obj.receiveShadow = true
  })
  function ganti(nama: string, material: THREE.Material): void {
    const mesh = model.getObjectByName(nama)
    if (mesh instanceof THREE.Mesh) mesh.material = material
  }
  ganti('body', new THREE.MeshPhysicalMaterial({
    color: warna, metalness: 0.65, roughness: 0.27, clearcoat: 1, clearcoatRoughness: 0.08,
  }))
  const pelek = new THREE.MeshStandardMaterial({ color: '#c3cbd4', metalness: 0.9, roughness: 0.23 })
  for (const nama of ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'trim']) ganti(nama, pelek)
  ganti('glass', new THREE.MeshPhysicalMaterial({
    color: '#688294', metalness: 0.15, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false,
  }))
  ganti('lights', new THREE.MeshStandardMaterial({ color: '#f0f6ff', emissive: '#c9e4ff', emissiveIntensity: 0.65 }))
  ganti('lights_red', new THREE.MeshStandardMaterial({ color: '#b20b20', emissive: '#ff1020', emissiveIntensity: 0.5 }))
  // Buang salinan material yang telah diganti; geometri sumber tetap di-cache.
  const dipakai = new Set<THREE.Material>()
  model.traverse(obj => {
    if (obj instanceof THREE.Mesh) for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) dipakai.add(mat)
  })
  for (const mat of bahan.values()) if (!dipakai.has(mat)) mat.dispose()
  model.updateMatrixWorld(true)
  const kotak = new THREE.Box3().setFromObject(model)
  const ukuran = kotak.getSize(new THREE.Vector3())
  model.scale.setScalar(4.5 / ukuran.z)
  model.updateMatrixWorld(true)
  kotak.setFromObject(model)
  const pusat = kotak.getCenter(new THREE.Vector3())
  model.position.set(-pusat.x, -kotak.min.y, -pusat.z)
  const grup = new THREE.Group()
  grup.name = 'AI_Ferrari_458'
  grup.add(model)
  return grup
}
