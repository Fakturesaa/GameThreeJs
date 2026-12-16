import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { batasiKeJalan, posisiDiJalur, type Lintasan } from './lintasan.ts'
import type { Tabrakan } from './tabrakan.ts'
import { tingkatkanKualitasTekstur } from './world.ts'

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

  const ukuranAwal = new THREE.Box3().setFromObject(modelMobil).getSize(new THREE.Vector3())
  const lebarModel = Math.min(ukuranAwal.x, ukuranAwal.z)
  const lebarMobilTarget = 2.4
  const skala = lebarMobilTarget / Math.max(lebarModel, 0.001)
  modelMobil.scale.setScalar(skala)
  modelMobil.updateMatrixWorld(true)

  const kotak = new THREE.Box3().setFromObject(modelMobil)
  const pusat = kotak.getCenter(new THREE.Vector3())
  modelMobil.position.set(-pusat.x, -kotak.min.y, -pusat.z)
  modelMobil.rotation.y = Math.PI
  modelMobil.updateMatrixWorld(true)

  // Recenter setelah rotasi untuk memastikan poros di tengah
  const kotak2 = new THREE.Box3().setFromObject(modelMobil)
  const pusat2 = kotak2.getCenter(new THREE.Vector3())
  modelMobil.position.set(-pusat2.x, modelMobil.position.y, -pusat2.z)

  const ukuranMobil = kotak2.getSize(new THREE.Vector3())
  const lebarMobil = Math.min(ukuranMobil.x, ukuranMobil.z)
  const radiusTabrakan = lebarMobil * 0.5 + 0.12
  const sumbuTabrakan = Math.max(0, Math.max(ukuranMobil.x, ukuranMobil.z) * 0.5 - radiusTabrakan)

  const lampuRem: THREE.MeshStandardMaterial[] = []
  modelMobil.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]
    const daftar = Array.isArray(mat) ? mat : [mat]
    for (const m of daftar) {
      if (/redglass|tail|brake/i.test(m.name) && !lampuRem.includes(m)) {
        m.emissive.setHex(0xff1806)
        m.emissiveIntensity = 0.09
        lampuRem.push(m)
      }
    }
  })

  if (opsi.renderer) tingkatkanKualitasTekstur(modelMobil, opsi.renderer)

  const mobil = new THREE.Group()
  mobil.name = 'Mobil_Pemain'
  const kanvasBayangan = document.createElement('canvas')
  kanvasBayangan.width = 64
  kanvasBayangan.height = 64
  const konteksBayangan = kanvasBayangan.getContext('2d')
  if (konteksBayangan) {
    const gradien = konteksBayangan.createRadialGradient(32, 32, 3, 32, 32, 32)
    gradien.addColorStop(0, 'rgba(8, 10, 12, 0.34)')
    gradien.addColorStop(0.45, 'rgba(8, 10, 12, 0.2)')
    gradien.addColorStop(1, 'rgba(8, 10, 12, 0)')
    konteksBayangan.fillStyle = gradien
    konteksBayangan.fillRect(0, 0, 64, 64)
  }
  const teksturBayangan = new THREE.CanvasTexture(kanvasBayangan)
  const bayanganKontak = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.2),
    new THREE.MeshBasicMaterial({
      map: teksturBayangan,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  bayanganKontak.name = 'Bayangan_Kontak_Mobil'
  bayanganKontak.rotation.x = -Math.PI / 2
  bayanganKontak.position.y = 0.008
  bayanganKontak.renderOrder = 1
  bayanganKontak.frustumCulled = false
  mobil.add(bayanganKontak)
  mobil.add(modelMobil)
  scene.add(mobil)

  const tombol = new Set<string>()
  const tombolKamera = document.querySelector<HTMLButtonElement>('#ganti-kamera')
  const labelModeKamera = ['Belakang', 'Kap Mesin', 'Atas'] as const
  let modeKamera = 0

  function gantiSudutKamera(): void {
    modeKamera = (modeKamera + 1) % labelModeKamera.length
    const mode = labelModeKamera[modeKamera]
    const label = tombolKamera?.querySelector<HTMLElement>('.label-kamera')
    if (label) label.textContent = mode
    tombolKamera?.setAttribute('aria-label', `Ganti sudut kamera. Saat ini: ${mode}`)
  }

  tombolKamera?.addEventListener('click', gantiSudutKamera)

  const tekan = (k: string) => tombol.has(k)
  const tekanSembarang = (...kunci: string[]) => kunci.some(k => tekan(k))

  window.addEventListener('keydown', (e) => {
    tombol.add(e.key.toLowerCase())
    if (e.key.toLowerCase() === 'c' && !e.repeat) gantiSudutKamera()
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault()
    if (e.key === 'r' && !e.repeat) aturUlang()
  })
  window.addEventListener('keyup', (e) => tombol.delete(e.key.toLowerCase()))
  window.addEventListener('blur', () => tombol.clear())
  document.addEventListener('visibilitychange', () => { if (document.hidden) tombol.clear() })

  const spawn = posisiDiJalur(lintasan, 0)
  let posX = spawn.posisi.x
  let posZ = spawn.posisi.z
  let rotasiY = Math.atan2(-spawn.arah.x, -spawn.arah.z)
  let kecepatan = 0
  let inputBelok = 0
  let intensitasRem = 0.15
  const jarakKeAspal = 0
  let tinggiMobil = spawn.posisi.y + jarakKeAspal

  const KECEPATAN_MAKS = 100
  const PERCEPATAN = 16
  const PERLAMATAN = 10
  const BELOK = 4

  const kameraTarget = new THREE.Vector3()
  const posisiKamera = new THREE.Vector3()
  const arahMaju = new THREE.Vector3()
  const posisiPengungkapan = new THREE.Vector3(posX, tinggiMobil, posZ)
  let kameraYaw = rotasiY
  let kameraSiap = false

  mobil.position.set(posX, tinggiMobil, posZ)
  mobil.rotation.y = rotasiY

  function aturUlang() {
    const titik = posisiDiJalur(lintasan, 0)
    posX = titik.posisi.x
    posZ = titik.posisi.z
    rotasiY = Math.atan2(-titik.arah.x, -titik.arah.z)
    kecepatan = 0
    inputBelok = 0
    tinggiMobil = titik.posisi.y + jarakKeAspal
    kameraYaw = rotasiY
    kameraSiap = false
    mobil.position.set(posX, tinggiMobil, posZ)
    mobil.rotation.y = rotasiY
  }

  return {
    get kecepatan() { return kecepatan },
    posisi: posisiPengungkapan,

    update(delta: number, kamera: THREE.PerspectiveCamera): void {
      const maju = tekanSembarang('w', 'arrowup')
      const mundur = tekanSembarang('s', 'arrowdown')
      const kiri = tekanSembarang('a', 'arrowleft')
      const kanan = tekanSembarang('d', 'arrowright')
      const rem = tekan(' ')

      if (rem) {
        kecepatan = kecepatan > 0 ? Math.max(kecepatan - PERLAMATAN * 5 * delta, 0) :
          kecepatan < 0 ? Math.min(kecepatan + PERLAMATAN * 5 * delta, 0) : kecepatan
      } else if (maju) {
        kecepatan = Math.min(kecepatan + PERCEPATAN * delta, KECEPATAN_MAKS)
      } else if (mundur) {
        kecepatan = Math.max(kecepatan - PERCEPATAN * delta, -KECEPATAN_MAKS / 2)
      } else {
        if (kecepatan > 0) kecepatan = Math.max(kecepatan - PERLAMATAN * delta, 0)
        else if (kecepatan < 0) kecepatan = Math.min(kecepatan + PERLAMATAN * delta, 0)
      }

      const targetBelok = kiri ? 1 : kanan ? -1 : 0
      inputBelok += (targetBelok - inputBelok) * (1 - Math.exp(-8 * delta))

      const kecepatanAbs = Math.abs(kecepatan)
      if (kecepatanAbs > 1) {
        rotasiY += inputBelok * BELOK * Math.sign(kecepatan) * delta
      }

      arahMaju.set(-Math.sin(rotasiY), 0, -Math.cos(rotasiY))
      const xLama = posX
      const zLama = posZ
      let xBaru = posX + arahMaju.x * kecepatan * delta
      let zBaru = posZ + arahMaju.z * kecepatan * delta

      if (opsi.tabrakan) {
        const hasil = opsi.tabrakan.selesaikan(
          xBaru,
          zBaru,
          radiusTabrakan,
          arahMaju.x,
          arahMaju.z,
          sumbuTabrakan,
        )
        if (hasil.menabrak) kecepatan *= 0.5
        posX = hasil.x
        posZ = hasil.z
      } else {
        posX = xBaru
        posZ = zBaru
      }

      const posisiAman = batasiKeJalan(
        lintasan,
        posX,
        posZ,
        radiusTabrakan,
        arahMaju.x,
        arahMaju.z,
        sumbuTabrakan,
      )
      if (posisiAman) {
        posX = posisiAman.x
        posZ = posisiAman.z
        tinggiMobil = posisiAman.tinggi + jarakKeAspal
      } else {
        // Tolak langkah yang keluar dari aspal agar mobil tidak jatuh ke tanah.
        posX = xLama
        posZ = zLama
        kecepatan *= Math.max(0, 1 - 10 * delta)
      }

      mobil.position.set(posX, tinggiMobil, posZ)
      mobil.rotation.y = rotasiY
      posisiPengungkapan.copy(mobil.position)

      const roll = -inputBelok * (kecepatanAbs / KECEPATAN_MAKS) * 0.15
      const pitch = THREE.MathUtils.clamp((maju ? 0.02 : mundur ? -0.02 : 0), -0.04, 0.04)
      modelMobil.rotation.z = roll
      modelMobil.rotation.x = pitch

      const sedangRem = rem || (mundur && kecepatan > -0.1)
      intensitasRem += ((sedangRem ? 2.5 : 0.15) - intensitasRem) * delta * 5
      for (const m of lampuRem) m.emissiveIntensity = intensitasRem

      if (modeKamera === 1) {
        kameraYaw = rotasiY
        kameraSiap = true
      } else if (!kameraSiap) {
        kameraYaw = rotasiY
        kameraSiap = true
      } else {
        const selisih = Math.atan2(Math.sin(rotasiY - kameraYaw), Math.cos(rotasiY - kameraYaw))
        kameraYaw += selisih * delta * 6
      }

      const arahDepanX = -Math.sin(kameraYaw)
      const arahDepanZ = -Math.cos(kameraYaw)
      if (modeKamera === 1) {
        posisiKamera.set(
          posX + arahDepanX * 1.8,
          tinggiMobil + 2.1,
          posZ + arahDepanZ * 1.8,
        )
        kameraTarget.set(
          posX + arahDepanX * 18,
          tinggiMobil + 0.1,
          posZ + arahDepanZ * 18,
        )
        kamera.up.set(0, 1, 0)
      } else if (modeKamera === 2) {
        posisiKamera.set(posX, tinggiMobil + 30, posZ)
        kameraTarget.set(posX, tinggiMobil, posZ)
        kamera.up.set(arahDepanX, 0, arahDepanZ)
      } else {
        // Kamera kejar di belakang mobil.
        posisiKamera.set(
          posX - arahDepanX * 7.5,
          tinggiMobil + 4,
          posZ - arahDepanZ * 7.5,
        )
        kameraTarget.set(
          posX + arahDepanX * 1.5,
          tinggiMobil + 0.9,
          posZ + arahDepanZ * 1.5,
        )
        kamera.up.set(0, 1, 0)
      }

      if (modeKamera === 1 || kamera.position.lengthSq() === 0) {
        kamera.position.copy(posisiKamera)
      } else {
        kamera.position.lerp(posisiKamera, delta * 8)
      }

      kamera.lookAt(kameraTarget)
    },
  }
}
