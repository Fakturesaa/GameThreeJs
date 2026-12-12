import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** Aset utama: hasil ekspor Blender (public/assets/RuteJalan.glb). */
export const BERKAS_LINTASAN = '/assets/RuteJalan.glb'
/** Nama cadangan, kalau asetnya diganti nama. */
const CADANGAN = ['/assets/lintasan.glb', '/assets/rute.glb']

const WARNA_LANGIT = 0xf6b98a
const WARNA_TANAH = 0x4f6b3a

/**
 * Menyiapkan dunia: langit, kabut, cahaya, tanah, lalu memuat aset lintasan.
 * Model dikembalikan supaya bisa dipakai untuk membaca jalur dan menaruh objek.
 */
export function setupWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
): Promise<THREE.Group> {
  scene.background = new THREE.Color(WARNA_LANGIT)
  scene.fog = new THREE.FogExp2(WARNA_LANGIT, 0.0012)

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  // Cahaya langit (lembut) + matahari rendah khas sore.
  const langit = new THREE.HemisphereLight(0xffe9d0, 0x3d4a2f, 0.62)
  scene.add(langit)

  const matahari = new THREE.DirectionalLight(0xfff1dd, 2.6)
  matahari.position.set(120, 160, 80)
  matahari.castShadow = true
  matahari.shadow.mapSize.set(2048, 2048)
  matahari.shadow.bias = -0.0006
  const kameraBayangan = matahari.shadow.camera
  kameraBayangan.left = -180
  kameraBayangan.right = 180
  kameraBayangan.top = 180
  kameraBayangan.bottom = -180
  kameraBayangan.near = 1
  kameraBayangan.far = 600
  scene.add(matahari)

  // Tanah luas sebagai latar, warnanya disamakan dengan rumput di aset.
  const tanah = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ color: WARNA_TANAH, roughness: 1, metalness: 0 }),
  )
  tanah.rotation.x = -Math.PI / 2
  tanah.position.y = -0.06
  tanah.receiveShadow = true
  scene.add(tanah)

  return muatLintasan(scene)
}

function muatLintasan(scene: THREE.Scene): Promise<THREE.Group> {
  const loader = new GLTFLoader()

  const coba = (daftar: string[]): Promise<THREE.Group> =>
    new Promise((resolve, reject) => {
      const url = daftar[0]
      if (!url) {
        reject(new Error(`Aset lintasan tidak ditemukan (dicoba: ${BERKAS_LINTASAN}, ${CADANGAN.join(', ')})`))
        return
      }
      loader.load(
        url,
        (gltf) => resolve(rapikanModel(gltf.scene)),
        undefined,
        () => coba(daftar.slice(1)).then(resolve, reject),
      )
    })

  return coba([BERKAS_LINTASAN, ...CADANGAN]).then((model) => {
    scene.add(model)
    return model
  })
}

/** Menaruh model tepat di tengah dan menempel di tanah. */
function rapikanModel(model: THREE.Group): THREE.Group {
  model.traverse((anak) => {
    const mesh = anak as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  })

  const kotak = new THREE.Box3().setFromObject(model)
  model.position.x -= (kotak.min.x + kotak.max.x) / 2
  model.position.z -= (kotak.min.z + kotak.max.z) / 2
  model.position.y -= kotak.min.y
  model.updateMatrixWorld(true)
  return model
}
