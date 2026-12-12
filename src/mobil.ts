import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { posisiDiJalur, type Lintasan } from './lintasan.ts'

export interface KontrolMobil {
  update: (delta: number, kamera: THREE.PerspectiveCamera) => void
}

// Hidung model car1.glb menghadap sumbu lokal -X.
// Tanpa koreksi tambahan, kita sesuaikan inisialisasi rotasi saja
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

  // Grup ini menjadi titik posisi dan rotasi mobil di dunia.
  const mobil = new THREE.Group()
  mobil.name = 'Mobil_Pemain'
  mobil.add(modelMobil)
  scene.add(mobil)

  const tombol = new Set<string>()

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    const tombolNama = event.key.toLowerCase()
    tombol.add(tombolNama)

    if (tombolNama.startsWith('arrow') || tombolNama === ' ') {
      event.preventDefault()
    }
  })

  window.addEventListener('keyup', (event: KeyboardEvent) => {
    tombol.delete(event.key.toLowerCase())
  })

  window.addEventListener('blur', () => {
    tombol.clear()
  })

  // Mulai di tengah jalan pada titik awal lintasan, bukan di pusat map.
  const spawn = posisiDiJalur(lintasan, 0)
  let posisiX = spawn.posisi.x
  let posisiZ = spawn.posisi.z
  let rotasiY = Math.atan2(-spawn.arah.x, -spawn.arah.z)
  let rotasiYTarget = rotasiY
  let kecepatan = 0
  let inputBelok = 0

  const kecepatanMaks = 25
  const percepatan = 10
  const perlambatan = 24
  const perlambatanRem = 40
  const kecepatanMundur = 10
  const kecepatanBelok = Math.PI * 1.5 // radian per detik
  const responsBelok = 3
  const pemulihanBelok = 5

  const kameraTarget = new THREE.Vector3()
  const posisiKamera = new THREE.Vector3()
  const arahMaju = new THREE.Vector3()

  mobil.position.set(posisiX, lintasan.tinggi, posisiZ)
  mobil.rotation.y = rotasiY + KOREKSI_ARAH_MOBIL

  return {
    update(delta: number, kamera: THREE.PerspectiveCamera): void {
      const maju = tombol.has('w') || tombol.has('arrowup')
      const mundur = tombol.has('s') || tombol.has('arrowdown')
      const kiri = tombol.has('a') || tombol.has('arrowleft')
      const kanan = tombol.has('d') || tombol.has('arrowright')
      const remTangan = tombol.has(' ')

      // W mempercepat; S mundur; melepas keduanya membuat mobil meluncur perlahan.
      if (maju) {
        kecepatan = Math.min(kecepatan + percepatan * delta, kecepatanMaks)
      } else if (mundur) {
        if (kecepatan > 0) {
          kecepatan = Math.max(kecepatan - percepatan * 1.5 * delta, 0)
        } else {
          kecepatan = Math.max(kecepatan - percepatan * delta, -kecepatanMundur)
        }
      } else if (kecepatan > 0) {
        kecepatan = Math.max(kecepatan - perlambatan * delta, 0)
      } else if (kecepatan < 0) {
        kecepatan = Math.min(kecepatan + perlambatan * delta, 0)
      }

      if (remTangan) {
        if (kecepatan > 0) {
          kecepatan = Math.max(kecepatan - perlambatanRem * delta, 0)
        } else if (kecepatan < 0) {
          kecepatan = Math.min(kecepatan + perlambatanRem * delta, 0)
        }
      }

      // Haluskan arah setir, lalu ubah rotasi secara bertahap.
      const targetBelok = kiri ? 1 : kanan ? -1 : 0
      const respons = targetBelok === 0 ? pemulihanBelok : responsBelok
      inputBelok += (targetBelok - inputBelok) * (1 - Math.exp(-respons * delta))

      if (Math.abs(kecepatan) > 0.1) {
        rotasiYTarget += inputBelok * kecepatanBelok * (Math.abs(kecepatan) / kecepatanMaks) * delta
      }

      rotasiY += (rotasiYTarget - rotasiY) * (1 - Math.exp(-10 * delta))

      // Hitung arah maju berdasarkan rotasi mobil
      // Balik arah karena model mobil menghadap belakang
      arahMaju.set(-Math.sin(rotasiY), 0, -Math.cos(rotasiY))

      // Update posisi berdasarkan kecepatan dan arah
      posisiX += arahMaju.x * kecepatan * delta
      posisiZ += arahMaju.z * kecepatan * delta

      // Set posisi dan rotasi mobil di dunia
      mobil.position.set(posisiX, lintasan.tinggi, posisiZ)
      mobil.rotation.y = rotasiY + KOREKSI_ARAH_MOBIL

      // Kamera berada di belakang mobil
      posisiKamera
        .copy(arahMaju)
        .multiplyScalar(-8)
        .add(mobil.position)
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