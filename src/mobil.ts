import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { batasiKeJalan, cariPermukaanJalan, posisiDiJalur, type Lintasan } from './lintasan.ts'
import type { Tabrakan } from './tabrakan.ts'
import { tingkatkanKualitasTekstur } from './world.ts'
import { AsapBan, JejakBan } from './efek.ts'
import { siapkanRoda, type RigRoda } from './roda.ts'

export interface DataDrift {
  /** Sudut slip absolut dalam derajat. */
  sudut: number
  skor: number
  kombinasi: number
  kecepatan: number
  gigi: number
  sedangDrift: boolean
  sinematik: boolean
  /** 0 = bening, 1 = layar hitam (dipakai untuk transisi sinematik). */
  kegelapan: number
}

export interface KontrolMobil {
  update: (delta: number, kamera: THREE.PerspectiveCamera) => void
  kecepatan: number
  posisi: THREE.Vector3
  drift: DataDrift
  pilihLintasan: (jalur: Lintasan, tabrakan: Tabrakan, bolehDemo: boolean) => void
  mulaiGameplay: (showcase: boolean) => void
  jeda: (aktif: boolean) => void
  kembaliKeLobi: () => void
  mulaiSinematik: () => void
  akhiriSinematik: () => void
  aturUlang: () => void
}

export interface OpsiMobil {
  saatReset?: () => void
  renderer?: THREE.WebGLRenderer
  manajer?: THREE.LoadingManager
  tabrakan?: Tabrakan
}

/* -------------------------------------------------------------------------- */
/*  Kurva drift sinematik di tikungan barat laut arena (tikungan peta asli)    */
/* -------------------------------------------------------------------------- */

const TITIK_DEMO = [
  new THREE.Vector3(-138, 0, -16),
  new THREE.Vector3(-139, 0, -44),
  new THREE.Vector3(-137, 0, -74),
  new THREE.Vector3(-132, 0, -99),
  new THREE.Vector3(-120, 0, -114),
  new THREE.Vector3(-102, 0, -123),
  new THREE.Vector3(-79, 0, -128),
  new THREE.Vector3(-52, 0, -130),
  new THREE.Vector3(-22, 0, -130),
]

const KURVA_DEMO = new THREE.CatmullRomCurve3(TITIK_DEMO, false, 'catmullrom', 0.35)
KURVA_DEMO.arcLengthDivisions = 900
const PANJANG_DEMO = KURVA_DEMO.getLength()
const DURASI_DEMO = 11.8
const KECEPATAN_DEMO = PANJANG_DEMO / DURASI_DEMO
const U_MULAI = 0.18
const U_AKHIR = 0.885
const U_DRIFT_MULAI = 0.255
const U_DRIFT_PENUH = 0.335
const U_DRIFT_SELESAI = 0.685
const U_LURUS = 0.79

function halus(tepi0: number, tepi1: number, nilai: number): number {
  const t = THREE.MathUtils.clamp((nilai - tepi0) / Math.max(1e-5, tepi1 - tepi0), 0, 1)
  return t * t * (3 - 2 * t)
}

function selisihSudut(a: number, b: number): number {
  const d = a - b
  return Math.atan2(Math.sin(d), Math.cos(d))
}

function signNonZero(nilai: number): number {
  return nilai >= 0 ? 1 : -1
}

/** Sudut drift (radian) sepanjang kurva demo. Negatif = drift ke kanan. */
function sudutDriftDemo(u: number): number {
  const masuk = halus(U_DRIFT_MULAI, U_DRIFT_PENUH, u)
  const keluar = 1 - halus(U_DRIFT_SELESAI, U_LURUS, u)
  const getar = Math.sin(u * 38.0) * 0.025 + Math.sin(u * 17.0 + 1.7) * 0.018
  // Flick kecil ke arah dalam sebelum rear end dilempar keluar.
  const flick = halus(0.205, 0.245, u) * (1 - halus(0.245, 0.275, u)) * 0.075
  return masuk * keluar * (-0.835 - getar) + flick
}

function gigiDariKecepatan(kmh: number): number {
  if (kmh < 1) return 1
  if (kmh < 28) return 2
  if (kmh < 52) return 3
  if (kmh < 88) return 4
  return 5
}

/* -------------------------------------------------------------------------- */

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
  const lebarMobilTarget = THREE.MathUtils.clamp(lintasan.lebar * 0.34, 1.5, 2.4)
  const skala = lebarMobilTarget / Math.max(lebarModel, 0.001)
  modelMobil.scale.setScalar(skala)
  modelMobil.updateMatrixWorld(true)

  const kotak = new THREE.Box3().setFromObject(modelMobil)
  const pusat = kotak.getCenter(new THREE.Vector3())
  modelMobil.position.set(-pusat.x, -kotak.min.y, -pusat.z)
  modelMobil.rotation.y = Math.PI
  modelMobil.updateMatrixWorld(true)

  const kotak2 = new THREE.Box3().setFromObject(modelMobil)
  const pusat2 = kotak2.getCenter(new THREE.Vector3())
  modelMobil.position.x -= pusat2.x
  modelMobil.position.z -= pusat2.z
  modelMobil.updateMatrixWorld(true)

  const ukuranMobil = new THREE.Box3().setFromObject(modelMobil).getSize(new THREE.Vector3())
  const lebarMobil = Math.min(ukuranMobil.x, ukuranMobil.z)
  const radiusTabrakan = lebarMobil * 0.5 + 0.12
  const sumbuTabrakan = Math.max(0, Math.max(ukuranMobil.x, ukuranMobil.z) * 0.5 - radiusTabrakan)
  const yDasarBodi = modelMobil.position.y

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
        m.emissiveIntensity = 0.12
        lampuRem.push(m)
      }
    }
  })

  const sasis = new THREE.Group()
  sasis.name = 'Sasis_Mobil'
  sasis.add(modelMobil)

  const mobil = new THREE.Group()
  mobil.name = 'Mobil_Pemain'
  mobil.add(sasis)
  scene.add(mobil)

  // Pisahkan roda menjadi empat unit agar bisa counter-steer dan berputar.
  sasis.updateMatrixWorld(true)
  const rig: RigRoda | null = siapkanRoda(modelMobil, sasis)
  const tapak = rig ? Object.values(rig.posisiKontak) : [
    new THREE.Vector3(-.86, 0, -1.56), new THREE.Vector3(.86, 0, -1.56),
    new THREE.Vector3(-.86, 0, 1.57), new THREE.Vector3(.86, 0, 1.57),
  ]
  sasis.position.y = -Math.min(...tapak.map(t => t.y))
  if (opsi.renderer) tingkatkanKualitasTekstur(mobil, opsi.renderer)

  const asap = new AsapBan(scene)
  const jejak = new JejakBan(scene)

  const tombol = new Set<string>()
  const tekan = (k: string) => tombol.has(k)
  const tekanSembarang = (...kunci: string[]) => kunci.some((k) => tekan(k))

  let modeSinematik = false
  let demoTersedia = true
  let gameplayAktif = false
  let lapisan = 0

  const spawn = posisiDiJalur(lintasan)
  let posX = spawn.posisi.x
  let posZ = spawn.posisi.z
  let rotasiY = Math.atan2(-spawn.arah.x, -spawn.arah.z)
  let tinggiMobil = spawn.posisi.y
  let tinggiJalan = spawn.posisi.y
  let kecepatan = 0

  // Fisika manual.
  let kecepatanManual = 0
  let jedaGesek = 0
  let kecepatanTampil = 0
  let arahGerak = rotasiY
  let inputBelok = 0
  let lajuYaw = 0

  // Animasi demo.
  let waktuDemo = U_MULAI * DURASI_DEMO
  let jedaGelap = 0
  let arahDemo = rotasiY
  let sudutDriftAktif = 0

  // Telemetri drift.
  const dataDrift: DataDrift = {
    sudut: 0,
    skor: 0,
    kombinasi: 1,
    kecepatan: 0,
    gigi: 1,
    sedangDrift: false,
    sinematik: false,
    kegelapan: 0,
  }

  // Lampu rem.
  let intensitasRem = 0.15

  // Suspensi/bodi.
  let gulirBodi = 0
  let anggukBodi = 0
  let getarBodi = 0
  let yBodi = yDasarBodi
  let kemudiRoda = 0
  let sudutRodaDepan = 0
  let sudutRodaBelakang = 0
  let akumulasiAsapKiri = 0
  let akumulasiAsapKanan = 0
  let waktuAnimasi = 0

  // Kamera.
  const kameraTarget = new THREE.Vector3()
  const targetKameraHalus = new THREE.Vector3()
  const posisiKamera = new THREE.Vector3()
  const posisiKameraHalus = new THREE.Vector3()
  let kameraSiap = false
  let fovKamera = 58

  const arahMaju = new THREE.Vector3()
  const posisiPengungkapan = new THREE.Vector3(posX, tinggiMobil, posZ)
  const titikKontak = new THREE.Vector3()

  mobil.position.set(posX, tinggiMobil, posZ)
  mobil.rotation.y = rotasiY

  function posisiKontakDunia(
    lokal: THREE.Vector3,
    keluaran: THREE.Vector3,
  ): THREE.Vector3 {
    const cos = Math.cos(rotasiY)
    const sin = Math.sin(rotasiY)
    keluaran.set(
      posX + lokal.x * cos + lokal.z * sin,
      tinggiJalan,
      posZ - lokal.x * sin + lokal.z * cos,
    )
    return keluaran
  }

  function aturUlang(): void {
    opsi.tabrakan?.reset?.()
    opsi.saatReset?.()
    const titik = posisiDiJalur(lintasan)
    posX = titik.posisi.x
    posZ = titik.posisi.z
    rotasiY = Math.atan2(-titik.arah.x, -titik.arah.z)
    arahGerak = rotasiY
    kameraSiap = false
    sudutDriftAktif = 0
    tinggiMobil = titik.posisi.y
    tinggiJalan = titik.posisi.y
    kecepatan = 0
    kecepatanManual = 0
    jedaGesek = 0
    kecepatanTampil = 0
    lajuYaw = 0
    inputBelok = 0
    dataDrift.skor = 0
    dataDrift.kombinasi = 1
    mobil.position.set(posX, tinggiMobil, posZ)
    mobil.rotation.y = rotasiY
    sasis.rotation.set(0, 0, 0)
    asap.bersihkan()
    jejak.bersihkan()
    jejak.putus()
  }

  function mulaiSinematik(): void {
    if (!demoTersedia) return
    modeSinematik = true
    waktuDemo = U_MULAI * DURASI_DEMO
    lapisan = 1
    kecepatanManual = 0
    kecepatan = 0
    dataDrift.skor = 0
    dataDrift.kombinasi = 1
    asap.bersihkan()
    jejak.putus()
    kameraSiap = false
  }

  function akhiriSinematik(): void {
    if (!modeSinematik) return
    modeSinematik = false
    // Ambil alih kecepatan dan arah gerak dari animasi drift saat ini.
    kecepatanManual = kecepatanTampil
    arahGerak = arahDemo
    lajuYaw = 0
    inputBelok = 0
    kameraSiap = false
  }

  window.addEventListener('keydown', (e) => {
    if (!gameplayAktif) return
    const kunci = e.key.toLowerCase()
    tombol.add(kunci)
    if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault()
    const mengemudi =
      kunci === 'w' || kunci === 'a' || kunci === 's' || kunci === 'd' ||
      kunci === 'arrowup' || kunci === 'arrowdown' || kunci === 'arrowleft' ||
      kunci === 'arrowright' || kunci === ' '
    if (mengemudi && modeSinematik) akhiriSinematik()
    if (kunci === 'c' && !e.repeat) {
      if (modeSinematik) akhiriSinematik()
      else mulaiSinematik()
    }
    if (kunci === 'r' && !e.repeat) {
      if (modeSinematik) mulaiSinematik()
      else aturUlang()
    }
    // F1 untuk toggle tutorial controls
    if (e.key === 'F1' || e.key === 'F2') {
      e.preventDefault()
      const tutorialOverlay = document.querySelector<HTMLElement>('#tutorial-overlay')
      if (tutorialOverlay) {
        tutorialOverlay.style.display = tutorialOverlay.style.display === 'none' ? 'block' : 'none'
      }
    }
  })
  window.addEventListener('keyup', (e) => tombol.delete(e.key.toLowerCase()))
  window.addEventListener('blur', () => tombol.clear())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) tombol.clear()
  })

  // Tombol sentuh (jika ada) memakai data-kunci yang sama dengan keyboard.
  document.querySelectorAll<HTMLButtonElement>('#kontrol-sentuh [data-kunci]').forEach((el) => {
    const kunci = (el.dataset.kunci ?? '').toLowerCase()
    if (!kunci) return
    const tekanTombol = (e: PointerEvent): void => {
      e.preventDefault()
      if (!gameplayAktif) return
      if (kunci === 'r') {
        if (modeSinematik) mulaiSinematik()
        else aturUlang()
        return
      }
      tombol.add(kunci)
      el.classList.add('aktif')
      if (modeSinematik) akhiriSinematik()
    }
    const lepasTombol = (e: PointerEvent): void => {
      e.preventDefault()
      tombol.delete(kunci)
      el.classList.remove('aktif')
    }
    el.addEventListener('pointerdown', tekanTombol)
    el.addEventListener('pointerup', lepasTombol)
    el.addEventListener('pointercancel', lepasTombol)
    el.addEventListener('pointerleave', lepasTombol)
  })

  function kecepatanBodi(nilai: number): void {
    // Kecepatan tampilan dihaluskan agar HUD dan roda tidak bergetar.
    kecepatanTampil += (nilai - kecepatanTampil) * 0.22
  }

  function posisiDariDemo(delta: number): void {
    waktuDemo += delta
    const u = THREE.MathUtils.clamp(waktuDemo / DURASI_DEMO, 0, 1)
    if (u >= U_AKHIR) {
      waktuDemo = (U_MULAI + 0.01) * DURASI_DEMO
      lapisan = 1
      jedaGelap = 0.5
      kameraSiap = false
      asap.bersihkan()
      jejak.putus()
    }
    const uBaru = THREE.MathUtils.clamp(waktuDemo / DURASI_DEMO, 0, 1)
    const titik = KURVA_DEMO.getPointAt(uBaru)
    const arah = KURVA_DEMO.getTangentAt(uBaru).setY(0).normalize()
    arahDemo = Math.atan2(-arah.x, -arah.z)

    const sudut = sudutDriftDemo(uBaru)
    sudutDriftAktif = sudut
    posX = titik.x
    posZ = titik.z
    rotasiY = arahDemo + sudut
    kecepatan = KECEPATAN_DEMO
    kecepatanManual = kecepatan
    kecepatanBodi(kecepatan)

    const permukaan = cariPermukaanJalan(lintasan, posX, posZ, 2.2)
    tinggiJalan = permukaan ? permukaan.tinggi : lintasan.tinggi
    tinggiMobil = tinggiJalan
  }

  function posisiManual(delta: number): void {
    // Hanya permukaan kerikil, bukan kerb, runoff yang dicat, atau jalur pit.
    let gravel = 0
    if (lintasan.gravel) {
      for (const ban of tapak) {
        const p = posisiKontakDunia(ban, titikKontak)
        if (cariPermukaanJalan(lintasan.gravel, p.x, p.z, 0)) gravel += .25
      }
    }
    const maju = tekanSembarang('w', 'arrowup')
    const mundur = tekanSembarang('s', 'arrowdown')
    const kiri = tekanSembarang('a', 'arrowleft')
    const kanan = tekanSembarang('d', 'arrowright')
    const rem = tekan(' ')
    const gas = maju
    const inputTarget = kiri && !kanan ? 1 : kanan && !kiri ? -1 : 0

    inputBelok += (inputTarget - inputBelok) * (1 - Math.exp(-9 * delta))

    // Kendali longitudinal.
    if (rem) {
      kecepatanManual = Math.max(0, kecepatanManual - 9.5 * delta)
    } else if (gas) {
      kecepatanManual = Math.min(kecepatanManual + 10.5 * (1 - .36 * gravel) * delta, 46)
    } else if (mundur) {
      if (kecepatanManual > 0.4) kecepatanManual = Math.max(0, kecepatanManual - 16 * delta)
      else kecepatanManual = Math.max(kecepatanManual - 6.5 * delta, -9)
    } else {
      kecepatanManual = Math.abs(kecepatanManual) < 0.2
        ? 0
        : kecepatanManual - Math.sign(kecepatanManual) * 1.8 * delta
    }
    // Rem tangan juga memperlambat, tetapi tidak menghentikan total.
    if (rem && !gas) kecepatanManual = Math.max(0, kecepatanManual - 3.5 * delta)
    kecepatanManual *= Math.exp(-.48 * gravel * delta)

    const kecepatanAbs = Math.abs(kecepatanManual)
    const mundurAktif = kecepatanManual < -0.35
    const arahKemudi = mundurAktif ? -1 : 1
    const skalaKecepatan = THREE.MathUtils.clamp(kecepatanAbs / 12, 0.2, 1.25)

    // Kecepatan yaw dari setir. Menjadi lebih jinak saat slip sudah ekstrem.
    let targetYaw = inputBelok * 1.85 * skalaKecepatan * arahKemudi
    const slipSekarang = selisihSudut(rotasiY, arahGerak)
    if (Math.abs(slipSekarang) > 0.82 && signNonZero(targetYaw) === signNonZero(slipSekarang)) {
      targetYaw *= 0.32
    }
    if (Math.abs(slipSekarang) > 1.18) targetYaw = 0
    const responsYaw = rem ? 7.5 : 5.2
    lajuYaw += (targetYaw - lajuYaw) * (1 - Math.exp(-responsYaw * delta))
    if (kecepatanAbs > 0.4) rotasiY += lajuYaw * delta

    // Kunci grip: rem tangan + gas menahan ban belakang selip.
    let grip = 6.2
    if (rem) grip = 0.95
    else if (Math.abs(slipSekarang) > 0.14) {
      grip = gas ? 2.05 : 3.2
    }
    grip *= 1 - .52 * gravel
    if (mundurAktif) grip = 9
    if (kecepatanAbs < 1.2) grip = 12
    if (!mundurAktif) {
      arahGerak += selisihSudut(rotasiY, arahGerak) * (1 - Math.exp(-grip * delta))
      arahGerak = Math.atan2(Math.sin(arahGerak), Math.cos(arahGerak))
    } else {
      // Saat mundur, arah gerak mengikuti poros mobil.
      arahGerak = rotasiY
    }

    sudutDriftAktif = mundurAktif ? 0 : selisihSudut(rotasiY, arahGerak)

    arahMaju.set(-Math.sin(rotasiY), 0, -Math.cos(rotasiY))
    const arahJalanX = -Math.sin(arahGerak)
    const arahJalanZ = -Math.cos(arahGerak)
    const xLama = posX
    const zLama = posZ
    let xBaru = posX
    let zBaru = posZ
    // Langkah pendek mencegah mobil melewati rel tipis saat FPS rendah.
    const langkah = Math.max(1, Math.ceil(kecepatanAbs * delta / (radiusTabrakan * .5)))
    jedaGesek = Math.max(0, jedaGesek - delta)
    for (let i = 0; i < langkah; i++) {
      xBaru += arahJalanX * kecepatanManual * delta / langkah
      zBaru += arahJalanZ * kecepatanManual * delta / langkah
      if (!opsi.tabrakan) continue
      const hasil = opsi.tabrakan.selesaikan(
        xBaru, zBaru, radiusTabrakan, arahMaju.x, arahMaju.z, sumbuTabrakan,
        arahJalanX * kecepatanManual, arahJalanZ * kecepatanManual,
      )
      xBaru = hasil.x
      zBaru = hasil.z
      if (!hasil.menabrak) continue
      const n = hasil.normal
      const benturan = n ? -(arahJalanX * n.x + arahJalanZ * n.y) * Math.sign(kecepatanManual) : 1
      if (benturan >= Math.SQRT1_2) {
        kecepatanManual = 0
        kecepatanTampil = 0
        lajuYaw = 0
        arahGerak = rotasiY
        break
      }
      if (benturan < 0) continue
      // Penalti awal sekali per kontak, lalu gesekan bergantung waktu.
      if (jedaGesek === 0) kecepatanManual *= .9 * Math.sqrt(1 - benturan*benturan)
      jedaGesek = .15
      kecepatanManual *= Math.exp(-1.2 * delta / langkah)
    }

    const posisiAman = batasiKeJalan(
      lintasan,
      xBaru,
      zBaru,
      radiusTabrakan,
      arahMaju.x,
      arahMaju.z,
      sumbuTabrakan,
    )
    if (posisiAman) {
      posX = posisiAman.x
      posZ = posisiAman.z
      tinggiJalan = posisiAman.tinggi
      tinggiMobil = posisiAman.tinggi
    } else {
      posX = xLama
      posZ = zLama
      kecepatanManual = 0
      lajuYaw = 0
    }
    kecepatan = Math.abs(kecepatanManual) <= .02 ? 0 : kecepatanManual
    kecepatanBodi(Math.abs(kecepatan))
  }

  function perbaruiKamera(delta: number, kamera: THREE.PerspectiveCamera): void {
    const kecepatanAbs = Math.abs(kecepatanTampil)
    const driftFactor = THREE.MathUtils.clamp(Math.abs(sudutDriftAktif) / 0.85, 0, 1)
    const speedFactor = THREE.MathUtils.clamp(kecepatanAbs / 28, 0, 1)
    const sedangJalan = kecepatanAbs > 1.2

    let arahPandang: number
    if (modeSinematik) arahPandang = arahDemo
    else if (sedangJalan) arahPandang = arahGerak
    else arahPandang = rotasiY
    const fx = -Math.sin(arahPandang)
    const fz = -Math.cos(arahPandang)
    const rx = Math.cos(arahPandang)
    const rz = -Math.sin(arahPandang)

    // Kamera berada di sisi dalam tikungan: sudut mobil terlihat jelas,
    // asap tidak menutupi lensa, dan tikungan peta tetap masuk bingkai.
    const sisiSlip = -signNonZero(sudutDriftAktif) * THREE.MathUtils.smoothstep(
      Math.abs(sudutDriftAktif), 0.08, 0.34,
    )
    const sisiSetir = -signNonZero(inputBelok) * THREE.MathUtils.smoothstep(
      Math.abs(inputBelok), 0.08, 0.5,
    ) * 0.35
    const sisiDalam = modeSinematik
      ? 1
      : THREE.MathUtils.clamp(sisiSlip + sisiSetir, -1, 1)
    const jarak = modeSinematik ? 3.0 - driftFactor * 0.45 : 3.2 - driftFactor * 0.35
    const tinggi = modeSinematik ? 3.0 + speedFactor * 0.16 : 3.5 + speedFactor * 0.22
    const geserDalam = (modeSinematik ? 1.2 : 1.0) * sisiDalam

    posisiKamera.set(
      posX - fx * jarak + rx * geserDalam,
      tinggiJalan + tinggi,
      posZ - fz * jarak + rz * geserDalam,
    )
    posisiKamera.y = Math.max(posisiKamera.y, tinggiJalan + 1.8)

    kameraTarget.set(
      posX + fx * 1.4,
      tinggiJalan + 1.2,
      posZ + fz * 1.4,
    )

    if (!kameraSiap) {
      posisiKameraHalus.copy(posisiKamera)
      targetKameraHalus.copy(kameraTarget)
      kameraSiap = true
    } else {
      const ikuti = 1 - Math.exp(-3.4 * delta)
      posisiKameraHalus.lerp(posisiKamera, ikuti)
      targetKameraHalus.lerp(kameraTarget, 1 - Math.exp(-5.5 * delta))
    }

    const guncang = (driftFactor * 0.004 + speedFactor * 0.002) * Math.min(1, kecepatanAbs / 6)
    const gx = Math.sin(waktuAnimasi * 7.0) * guncang
    const gy = Math.sin(waktuAnimasi * 9.0 + 1.3) * guncang * 0.5
    const gz = Math.sin(waktuAnimasi * 6.0 + 2.1) * guncang * 0.35

    kamera.position.set(
      posisiKameraHalus.x + gx,
      posisiKameraHalus.y + gy,
      posisiKameraHalus.z + gz,
    )
    kamera.lookAt(targetKameraHalus)
    const goyanganRoll = Math.sin(waktuAnimasi * 6.0 + 0.7) * driftFactor * 0.001
    kamera.rotateZ(goyanganRoll)

    const targetFov = 55 + driftFactor * 5.5 + speedFactor * 2.5
    fovKamera += (targetFov - fovKamera) * (1 - Math.exp(-6 * delta))
    if (Math.abs(kamera.fov - fovKamera) > 0.02) {
      kamera.fov = fovKamera
      kamera.updateProjectionMatrix()
    }
  }

  return {
    get kecepatan() {
      return kecepatan
    },
    posisi: posisiPengungkapan,
    drift: dataDrift,
    jeda(aktif) {
      gameplayAktif = !aktif
      tombol.clear()
      document.querySelectorAll('#kontrol-sentuh .aktif').forEach(el => el.classList.remove('aktif'))
    },
    kembaliKeLobi() {
      gameplayAktif = false
      modeSinematik = false
      waktuDemo = U_MULAI * DURASI_DEMO
      jedaGelap = lapisan = 0
      aturUlang()
      Object.assign(dataDrift, {
        kecepatan: 0, gigi: 1, sudut: 0, sedangDrift: false, sinematik: false, kegelapan: 0,
      })
    },
    pilihLintasan(jalur, tabrakan, bolehDemo): void {
      if (gameplayAktif) return
      lintasan = jalur
      opsi.tabrakan = tabrakan
      demoTersedia = bolehDemo
      aturUlang()
    },
    mulaiGameplay(showcase): void {
      if (showcase && demoTersedia) {
        modeSinematik = true
        kameraSiap = false
      }
      gameplayAktif = true
    },
    mulaiSinematik,
    akhiriSinematik,
    aturUlang,

    update(delta: number, kamera: THREE.PerspectiveCamera): void {
      const dt = Math.min(delta, 0.05)
      if (!gameplayAktif) {
        mobil.position.set(posX, tinggiMobil, posZ)
        mobil.rotation.y = rotasiY
        posisiPengungkapan.copy(mobil.position)
        perbaruiKamera(0, kamera)
        return
      }
      waktuAnimasi += dt

      if (modeSinematik) {
        posisiDariDemo(dt)
      } else {
        posisiManual(dt)
      }

      // Arah maju mobil (dipakai efek dan kamera).
      arahMaju.set(-Math.sin(rotasiY), 0, -Math.cos(rotasiY))

      mobil.position.set(posX, tinggiMobil, posZ)
      mobil.rotation.y = rotasiY
      posisiPengungkapan.copy(mobil.position)

      // Sikap bodi: roll keluar tikungan, squat saat gas, dan bob halus.
      const slip = sudutDriftAktif
      const kecepatanAbs = Math.abs(kecepatanTampil)
      const driftFactor = THREE.MathUtils.clamp(Math.abs(slip) / 0.84, 0, 1)
      const rem = tekan(' ')
      const gas = tekanSembarang('w', 'arrowup')
      const ngerem = rem || (tekanSembarang('s', 'arrowdown') && kecepatanManual > 0.3)
      const targetGulir = THREE.MathUtils.clamp(slip * 0.108, -0.098, 0.098)
      const targetAngguk = THREE.MathUtils.clamp(
        (ngerem ? 0.022 : 0) - (gas ? 0.016 : 0) - (modeSinematik ? 0.006 : 0),
        -0.026,
        0.03,
      )
      gulirBodi += (targetGulir - gulirBodi) * (1 - Math.exp(-6.5 * dt))
      anggukBodi += (targetAngguk - anggukBodi) * (1 - Math.exp(-5.2 * dt))
      getarBodi = Math.sin(waktuAnimasi * 19.0) * 0.0035 * (0.25 + driftFactor) +
        Math.sin(waktuAnimasi * 33.0 + 1.2) * 0.0018 * driftFactor
      const kompresi = driftFactor * 0.012 + (gas ? 0.012 : 0) + (ngerem ? 0.03 : 0)
      yBodi += (yDasarBodi - kompresi + getarBodi - yBodi) * (1 - Math.exp(-8 * dt))
      modelMobil.rotation.z = gulirBodi
      modelMobil.rotation.x = anggukBodi
      modelMobil.position.y = yBodi
      // Hanya bodi yang miring. Pivot roda tetap sejajar permukaan.

      // Counter-steer visual: saat drift, roda depan berlawanan arah drift.
      const slipAbs = Math.abs(slip)
      const campuranCounter = THREE.MathUtils.clamp(slipAbs / 0.45, 0, 1)
      const targetKemudi = modeSinematik
        ? THREE.MathUtils.clamp(-slip * 0.82, -0.62, 0.62)
        : THREE.MathUtils.clamp(
            -slip * 0.94 * campuranCounter + inputBelok * 0.5 * (1 - campuranCounter),
            -0.72,
            0.72,
          )
      kemudiRoda += (targetKemudi - kemudiRoda) * (1 - Math.exp(-11 * dt))

      const spinTambahan = driftFactor * (modeSinematik ? 46 : 38) *
        THREE.MathUtils.clamp(kecepatanAbs / 16, 0, 1.4)
      sudutRodaDepan = kecepatanTampil
      sudutRodaBelakang = kecepatanTampil + signNonZero(kecepatanTampil || 1) * spinTambahan
      if (rig) {
        rig.perbarui(dt, kemudiRoda, sudutRodaDepan, sudutRodaBelakang)
      }

      // Posisi kontak roda belakang untuk asap dan bekas ban.
      const kontakKiri = rig ? rig.posisiKontak.kiriBelakang : new THREE.Vector3(-0.84, 0, 1.55)
      const kontakKanan = rig ? rig.posisiKontak.kananBelakang : new THREE.Vector3(0.84, 0, 1.55)
      const arahJalanX = -Math.sin(arahGerak)
      const arahJalanZ = -Math.cos(arahGerak)

      const intensitasSlip = modeSinematik
        ? driftFactor * THREE.MathUtils.clamp(kecepatanAbs / 9, 0, 1)
        : THREE.MathUtils.clamp(
            (rem ? 1.1 : 0) + Math.abs(slip) * 1.7 * THREE.MathUtils.clamp(kecepatanAbs / 8, 0, 1),
            0,
            1,
          )

      dataDrift.sedangDrift =
        kecepatanAbs > 4.5 && slipAbs > 0.16 && !modeSinematik
          ? true
          : modeSinematik && slipAbs > 0.2 && kecepatanAbs > 4
      dataDrift.sudut = THREE.MathUtils.radToDeg(slipAbs)
      if (dataDrift.sedangDrift) {
        dataDrift.kombinasi = Math.min(9.9, dataDrift.kombinasi + dt * (0.55 + driftFactor * 0.8))
        dataDrift.skor += kecepatanAbs * dataDrift.sudut * dt * 0.34 * dataDrift.kombinasi
      } else {
        dataDrift.kombinasi = Math.max(1, dataDrift.kombinasi - dt * 0.8)
      }
      dataDrift.kecepatan = kecepatanAbs * 3.6
      dataDrift.gigi = gigiDariKecepatan(dataDrift.kecepatan)
      dataDrift.sinematik = modeSinematik

      // Asap tebal dari kedua roda belakang.
      const lajuAsap = intensitasSlip > 0.08
        ? 44 * intensitasSlip + (modeSinematik ? 10 : 6)
        : 0
      akumulasiAsapKiri += lajuAsap * dt
      akumulasiAsapKanan += lajuAsap * dt * (0.92 + Math.sin(waktuAnimasi * 7.1) * 0.08)
      const arahAsapX = -arahJalanX
      const arahAsapZ = -arahJalanZ
      while (akumulasiAsapKiri >= 1) {
        akumulasiAsapKiri -= 1
        posisiKontakDunia(kontakKiri, titikKontak)
        asap.tiup(
          titikKontak.x,
          tinggiJalan + 0.52,
          titikKontak.z,
          arahAsapX,
          arahAsapZ,
          0.9 + Math.random() * 0.25,
        )
      }
      while (akumulasiAsapKanan >= 1) {
        akumulasiAsapKanan -= 1
        posisiKontakDunia(kontakKanan, titikKontak)
        asap.tiup(
          titikKontak.x,
          tinggiJalan + 0.52,
          titikKontak.z,
          arahAsapX,
          arahAsapZ,
          0.9 + Math.random() * 0.25,
        )
      }

      // Bekas ban.
      if (intensitasSlip > 0.06 && kecepatanAbs > 2.2) {
        const intensJejak = THREE.MathUtils.clamp(intensitasSlip * 1.2, 0, 1)
        posisiKontakDunia(kontakKiri, titikKontak)
        jejak.tambah(
          'kiriBelakang',
          titikKontak.x,
          tinggiJalan + 0.025,
          titikKontak.z,
          arahJalanX,
          arahJalanZ,
          0.26,
          intensJejak,
        )
        posisiKontakDunia(kontakKanan, titikKontak)
        jejak.tambah(
          'kananBelakang',
          titikKontak.x,
          tinggiJalan + 0.025,
          titikKontak.z,
          arahJalanX,
          arahJalanZ,
          0.26,
          intensJejak,
        )
      } else {
        jejak.putus('kiriBelakang')
        jejak.putus('kananBelakang')
      }

      asap.perbarui(dt, kamera.position)
      jejak.perbarui(dt)

      // Lampu rem.
      const sedangRem = tekan(' ') || (tekanSembarang('s', 'arrowdown') && kecepatanManual > -0.1)
      intensitasRem += ((sedangRem ? 3.2 : 0.15) - intensitasRem) * dt * 6
      for (const m of lampuRem) m.emissiveIntensity = intensitasRem

      // Transisi sinematik.
      jedaGelap = Math.max(0, jedaGelap - dt)
      let targetLapisan = 0
      if (modeSinematik) {
        const u = THREE.MathUtils.clamp(waktuDemo / DURASI_DEMO, 0, 1)
        if (jedaGelap > 0) {
          targetLapisan = 1
        } else if (u > U_AKHIR - 0.07) {
          targetLapisan = THREE.MathUtils.clamp((u - (U_AKHIR - 0.07)) / 0.055, 0, 1)
        }
      }
      lapisan += (targetLapisan - lapisan) * (1 - Math.exp(-5.5 * dt))
      dataDrift.kegelapan = lapisan

      perbaruiKamera(dt, kamera)
    },
  }
}
