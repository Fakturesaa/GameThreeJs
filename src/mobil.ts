import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { posisiDiJalur, type Lintasan } from './lintasan.ts'
import { tingkatkanKualitasTekstur } from './world.ts'
import type { Tabrakan } from './tabrakan.ts'

export interface KontrolMobil {
  update: (delta: number, kamera: THREE.PerspectiveCamera) => void
  kecepatan: number
  posisi: THREE.Vector3
}

export interface OpsiMobil {
  renderer?: THREE.WebGLRenderer
  manajer?: THREE.LoadingManager
  tabrakan?: Tabrakan
}

export async function setupMobil(
  scene: THREE.Scene,
  lintasan: Lintasan,
  opsi: OpsiMobil = {},
): Promise<KontrolMobil> {
  const loader = new GLTFLoader(opsi.manajer)
  const gltf = await loader.loadAsync('/assets/car1.glb')
  const modelMobil = gltf.scene

  const kotakAwal = new THREE.Box3().setFromObject(modelMobil)
  const ukuranAwal = kotakAwal.getSize(new THREE.Vector3())

  const lebarModel = Math.min(ukuranAwal.x, ukuranAwal.z)
  const lebarMobilTarget = THREE.MathUtils.clamp(lintasan.lebar * 0.34, 1.5, 2.4)
  const skala = lebarMobilTarget / Math.max(lebarModel, 0.001)

  modelMobil.scale.setScalar(skala)
  modelMobil.updateMatrixWorld(true)

  const kotak = new THREE.Box3().setFromObject(modelMobil)
  const pusat = kotak.getCenter(new THREE.Vector3())

  modelMobil.position.set(-pusat.x, -kotak.min.y, -pusat.z)
  modelMobil.rotation.y = Math.PI // Putar 180 derajat untuk memperbaiki arah

  const ukuranMobil = kotak.getSize(new THREE.Vector3())
  const lebarMobil = Math.min(ukuranMobil.x, ukuranMobil.z)
  const panjangMobil = Math.max(ukuranMobil.x, ukuranMobil.z)
  const radiusTabrakan = lebarMobil * 0.5 + 0.12
  const sumbuTabrakan = Math.max(panjangMobil * 0.5 - radiusTabrakan, 0)

  const lampuRem: THREE.MeshStandardMaterial[] = []
  modelMobil.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]
    const daftar = Array.isArray(material) ? material : [material]
    for (const mat of daftar) {
      if (/redglass|tail|brake/i.test(mat.name) && !lampuRem.includes(mat)) {
        mat.emissive.setHex(0xff1806)
        mat.emissiveIntensity = 0.09
        lampuRem.push(mat)
      }
    }
  })

  if (opsi.renderer) tingkatkanKualitasTekstur(modelMobil, opsi.renderer)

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
    if (tombolNama === 'r' && !event.repeat) {
      aturUlangKeLintasan()
    }
  })

  window.addEventListener('keyup', (event: KeyboardEvent) => {
    tombol.delete(event.key.toLowerCase())
  })

  window.addEventListener('blur', () => {
    tombol.clear()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) tombol.clear()
  })

  document.querySelectorAll<HTMLButtonElement>('[data-kunci]').forEach((elemen) => {
    const kunci = elemen.dataset.kunci
    if (!kunci) return
    elemen.addEventListener('click', (e) => e.preventDefault())
    elemen.addEventListener('contextmenu', (e) => e.preventDefault())
    elemen.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      elemen.setPointerCapture?.(e.pointerId)
      tombol.add(kunci)
      elemen.classList.add('aktif')
    })
    const lepas = () => {
      tombol.delete(kunci)
      elemen.classList.remove('aktif')
    }
    elemen.addEventListener('pointerup', lepas)
    elemen.addEventListener('pointercancel', lepas)
    elemen.addEventListener('lostpointercapture', lepas)
  })

  const spawn = posisiDiJalur(lintasan, 0)
  let posisiX = spawn.posisi.x
  let posisiZ = spawn.posisi.z
  let rotasiY = Math.atan2(-spawn.arah.x, -spawn.arah.z)
  let rotasiYTarget = rotasiY
  let kecepatan = 0
  let kecepatanSebelumnya = 0
  let inputBelok = 0
  let akselerasiHalus = 0
  let rollHalus = 0
  let pitchHalus = 0
  let intensitasRem = 0.15

  const kecepatanMaks = 40
  const percepatan = 8
  const kecepatanMundur = 10
  const perlambatan = 5
  const perlambatanRem = 20
  const perlambatanRemTangan = 20
  const responsBelok = 8
  const pemulihanBelok = 12

  const kameraTarget = new THREE.Vector3()
  const posisiKamera = new THREE.Vector3()
  const arahMaju = new THREE.Vector3()
  const posisiPengungkapan = new THREE.Vector3(posisiX, lintasan.tinggi, posisiZ)
  let kameraYaw = rotasiY
  let kameraSiap = false

  mobil.position.set(posisiX, lintasan.tinggi, posisiZ)
  mobil.rotation.y = rotasiY

  function aturUlangKeLintasan(): void {
    let terdekat = 0
    let jarakMin = Infinity
    for (let i = 0; i < lintasan.titik.length; i++) {
      const p = lintasan.titik[i]
      const dx = p.x - posisiX
      const dz = p.z - posisiZ
      const jarak = dx * dx + dz * dz
      if (jarak < jarakMin) {
        jarakMin = jarak
        terdekat = i
      }
    }
    const titik = posisiDiJalur(lintasan, terdekat / lintasan.titik.length)
    posisiX = titik.posisi.x
    posisiZ = titik.posisi.z
    rotasiY = rotasiYTarget = Math.atan2(-titik.arah.x, -titik.arah.z)
    kecepatan = 0
    kecepatanSebelumnya = 0
    inputBelok = 0
    kameraYaw = rotasiY
    kameraSiap = false
    mobil.position.set(posisiX, lintasan.tinggi, posisiZ)
    mobil.rotation.y = rotasiY
  }

  return {
    get kecepatan() {
      return kecepatan
    },
    posisi: posisiPengungkapan,

    update(delta: number, kamera: THREE.PerspectiveCamera): void {
      const maju = tombol.has('w') || tombol.has('arrowup')
      const mundur = tombol.has('s') || tombol.has('arrowdown')
      const kiri = tombol.has('a') || tombol.has('arrowleft')
      const kanan = tombol.has('d') || tombol.has('arrowright')
      const remTangan = tombol.has(' ')

      if (remTangan) {
        if (kecepatan > 0) kecepatan = Math.max(kecepatan - perlambatanRemTangan * delta, 0)
        else if (kecepatan < 0) kecepatan = Math.min(kecepatan + perlambatanRemTangan * delta, 0)
      } else if (maju) {
        kecepatan = Math.min(kecepatan + percepatan * delta, kecepatanMaks)
      } else if (mundur) {
        if (kecepatan > 0.5) {
          kecepatan = Math.max(kecepatan - perlambatanRem * delta, 0)
        } else {
          kecepatan = Math.max(kecepatan - percepatan * delta, -kecepatanMundur)
        }
      } else {
        // Perlambatan natural
        if (kecepatan > 0) {
          kecepatan = Math.max(kecepatan - perlambatan * delta, 0)
        } else if (kecepatan < 0) {
          kecepatan = Math.min(kecepatan + perlambatan * delta, 0)
        }
      }

      const targetBelok = kiri ? 1 : kanan ? -1 : 0
      const respons = targetBelok === 0 ? pemulihanBelok : responsBelok
      inputBelok += (targetBelok - inputBelok) * (1 - Math.exp(-respons * delta))

      const kecepatanAbs = Math.abs(kecepatan)
      
      // Mobil harus bergerak dulu baru bisa belok - tidak bisa belok saat diam
      if (kecepatanAbs > 2) {
        // Steering konstan - tidak bergantung kecepatan
        const kecepatanBelok = 2.5 // rad/s - konstan di semua kecepatan
        rotasiYTarget += inputBelok * kecepatanBelok * Math.sign(kecepatan) * delta
      } else if (kecepatanAbs > 0.1) {
        // Di kecepatan sangat rendah (0.1 - 2 m/s), belok sangat lambat/terbatas
        const kecepatanBelokLambat = 0.8 * (kecepatanAbs / 2) // scale dengan kecepatan
        rotasiYTarget += inputBelok * kecepatanBelokLambat * Math.sign(kecepatan) * delta
      }

      rotasiY += (rotasiYTarget - rotasiY) * (1 - Math.exp(-10 * delta))

      arahMaju.set(-Math.sin(rotasiY), 0, -Math.cos(rotasiY))
      const xBaru = posisiX + arahMaju.x * kecepatan * delta
      const zBaru = posisiZ + arahMaju.z * kecepatan * delta

      if (opsi.tabrakan) {
        const hasil = opsi.tabrakan.selesaikan(
          xBaru,
          zBaru,
          radiusTabrakan,
          arahMaju.x,
          arahMaju.z,
          sumbuTabrakan,
        )
        if (hasil.menabrak) {
          // Kurangi kecepatan sesuai besar gerak yang tertahan dinding,
          // sehingga mobil tetap bisa menyusur dinding tanpa menembusnya.
          const mx = xBaru - posisiX
          const mz = zBaru - posisiZ
          const ax = hasil.x - posisiX
          const az = hasil.z - posisiZ
          const panjang2 = mx * mx + mz * mz
          kecepatan =
            panjang2 > 1e-8
              ? kecepatan * THREE.MathUtils.clamp((ax * mx + az * mz) / panjang2, 0, 1)
              : 0
        }
        posisiX = hasil.x
        posisiZ = hasil.z
      } else {
        posisiX = xBaru
        posisiZ = zBaru
      }

      if (Math.hypot(posisiX, posisiZ) > 600) {
        aturUlangKeLintasan()
      }

      mobil.position.set(posisiX, lintasan.tinggi, posisiZ)
      mobil.rotation.y = rotasiY
      posisiPengungkapan.copy(mobil.position)

      const akselerasi = delta > 0 ? (kecepatan - kecepatanSebelumnya) / delta : 0
      kecepatanSebelumnya = kecepatan
      akselerasiHalus += (akselerasi - akselerasiHalus) * (1 - Math.exp(-6 * delta))
      const rasioAbs = kecepatanAbs / kecepatanMaks
      const rollTarget = -inputBelok * rasioAbs * 0.05
      const pitchTarget = THREE.MathUtils.clamp(akselerasiHalus * 0.0035, -0.035, 0.045)
      rollHalus += (rollTarget - rollHalus) * (1 - Math.exp(-8 * delta))
      pitchHalus += (pitchTarget - pitchHalus) * (1 - Math.exp(-8 * delta))
      modelMobil.rotation.z = rollHalus
      modelMobil.rotation.x = pitchHalus

      const sedangRem = remTangan || (mundur && kecepatan > -0.1)
      intensitasRem += ((sedangRem ? 2.6 : 0.15) - intensitasRem) * (1 - Math.exp(-10 * delta))
      for (const mat of lampuRem) mat.emissiveIntensity = intensitasRem

      const snapKamera = !kameraSiap
      if (!kameraSiap) {
        kameraYaw = rotasiY
        kameraSiap = true
      } else {
        const selisih = Math.atan2(Math.sin(rotasiY - kameraYaw), Math.cos(rotasiY - kameraYaw))
        kameraYaw += selisih * (1 - Math.exp(-4.5 * delta))
      }

      const jarakKamera = 8 + rasioAbs * 3.5
      const tinggiKamera = 3.6 + rasioAbs * 0.9
      posisiKamera.set(
        mobil.position.x + Math.sin(kameraYaw) * jarakKamera,
        mobil.position.y + tinggiKamera,
        mobil.position.z + Math.cos(kameraYaw) * jarakKamera,
      )
      posisiKamera.y = Math.max(posisiKamera.y, lintasan.tinggi + 1.1)

      if (snapKamera || kamera.position.lengthSq() === 0) {
        kamera.position.copy(posisiKamera)
      } else {
        kamera.position.lerp(posisiKamera, 1 - Math.exp(-8 * delta))
      }

      kameraTarget.set(
        mobil.position.x - Math.sin(kameraYaw) * 2.5,
        mobil.position.y + 1.1,
        mobil.position.z - Math.cos(kameraYaw) * 2.5,
      )
      kamera.lookAt(kameraTarget)

      const fovTarget = 64 + rasioAbs * 8
      if (Math.abs(kamera.fov - fovTarget) > 0.05) {
        kamera.fov += (fovTarget - kamera.fov) * (1 - Math.exp(-3 * delta))
        kamera.updateProjectionMatrix()
      }
    },
  }
}
