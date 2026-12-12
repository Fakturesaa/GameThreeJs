import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { posisiDiJalur } from './lintasan.ts'
import type { Lintasan } from './lintasan.ts'

export interface KontrolMobil {
  update: (delta: number, kamera: THREE.PerspectiveCamera) => void
}

// Jika bagian depan mobil menghadap ke arah yang salah,
// ubah nilainya menjadi Math.PI.
const KOREKSI_ARAH_MOBIL = 0

export async function setupMobil(
  scene: THREE.Scene,
  lintasan: Lintasan,
): Promise<KontrolMobil> {
  const loader = new GLTFLoader()
  const gltf = await loader.loadAsync('/assets/car1.glb')
  const modelMobil = gltf.scene

  // Ukur model untuk mengecilkan mobil agar sesuai dengan lebar jalan.
  const kotakAwal = new THREE.Box3().setFromObject(modelMobil)
  const ukuranAwal = kotakAwal.getSize(new THREE.Vector3())

  const lebarModel = Math.min(ukuranAwal.x, ukuranAwal.z)
  const lebarMobilTarget = lintasan.lebar * 0.45
  const skala = lebarMobilTarget / Math.max(lebarModel, 0.001)

  modelMobil.scale.setScalar(skala)
  modelMobil.updateMatrixWorld(true)

  // Pusatkan model dan letakkan bagian bawahnya di titik asal.
  const kotak = new THREE.Box3().setFromObject(modelMobil)
  const pusat = kotak.getCenter(new THREE.Vector3())

  modelMobil.position.set(
    -pusat.x,
    -kotak.min.y,
    -pusat.z,
  )

  modelMobil.traverse((objek) => {
    const mesh = objek as THREE.Mesh

    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
  })

  // Grup ini menjadi titik posisi dan rotasi mobil di jalur.
  const mobil = new THREE.Group()
  mobil.name = 'Mobil_Pemain'
  mobil.add(modelMobil)
  scene.add(mobil)

  const tombol = new Set<string>()

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    const tombolNama = event.key.toLowerCase()
    tombol.add(tombolNama)

    if (tombolNama.startsWith('arrow')) {
      event.preventDefault()
    }
  })

  window.addEventListener('keyup', (event: KeyboardEvent) => {
    tombol.delete(event.key.toLowerCase())
  })

  window.addEventListener('blur', () => {
    tombol.clear()
  })

  let t = 0.02
  let kecepatan = 0
  let geserSamping = 0

  const kecepatanMaks = 35
  const percepatan = 18
  const perlambatan = 24
  const kecepatanMundur = 10
  const kecepatanGeser = lintasan.lebar * 0.45
  const batasSamping = lintasan.lebar * 0.32

  const arah = new THREE.Vector3()
  const kameraTarget = new THREE.Vector3()
  const posisiKamera = new THREE.Vector3()

  return {
    update(delta: number, kamera: THREE.PerspectiveCamera): void {
      const maju = tombol.has('w') || tombol.has('arrowup')
      const mundur = tombol.has('s') || tombol.has('arrowdown')
      const kiri = tombol.has('a') || tombol.has('arrowleft')
      const kanan = tombol.has('d') || tombol.has('arrowright')

      if (maju) {
        kecepatan = Math.min(kecepatan + percepatan * delta, kecepatanMaks)
      } else if (mundur) {
        kecepatan = Math.max(kecepatan - percepatan * delta, -kecepatanMundur)
      } else if (kecepatan > 0) {
        kecepatan = Math.max(kecepatan - perlambatan * delta, 0)
      } else if (kecepatan < 0) {
        kecepatan = Math.min(kecepatan + perlambatan * delta, 0)
      }

      if (kiri) geserSamping -= kecepatanGeser * delta
      if (kanan) geserSamping += kecepatanGeser * delta

      geserSamping = THREE.MathUtils.clamp(
        geserSamping,
        -batasSamping,
        batasSamping,
      )

      // Kecepatan diubah menjadi perpindahan sepanjang jalur.
      t += (kecepatan * delta) / lintasan.panjang

      const hasil = posisiDiJalur(lintasan, t, geserSamping)
      mobil.position.copy(hasil.posisi)
      arah.copy(hasil.arah)

      // Three.js menganggap arah depan standar objek adalah sumbu -Z.
      mobil.rotation.y =
        Math.atan2(-arah.x, -arah.z) + KOREKSI_ARAH_MOBIL

      // Kamera berada di belakang dan sedikit di atas mobil.
      posisiKamera
        .copy(mobil.position)
        .addScaledVector(arah, -8)
      posisiKamera.y += 4

      kamera.position.lerp(
        posisiKamera,
        1 - Math.exp(-5 * delta),
      )

      kameraTarget.copy(mobil.position)
      kameraTarget.y += 1.2
      kamera.lookAt(kameraTarget)
    },
  }
}