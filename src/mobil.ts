import { PART, dompet, standar } from './ekonomi.ts'
import { muatHandling } from './handling.ts'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { batasiKeJalan, cariPermukaanJalan, posisiDiJalur, type Lintasan } from './lintasan.ts'
import type { Tabrakan } from './tabrakan.ts'
import { bacaStik, type InputStik } from './stik.ts'
import { tingkatkanKualitasTekstur } from './world.ts'
import { AsapBan, JejakBan } from './efek.ts'
import { siapkanVisual } from './visualMobil.ts'
import { MOBIL, dataMobil } from './katalogMobil.ts'
import { catBodi, SPEK_AWAL } from './garasi.ts'
import { langkahGigi, SuaraMesin, type KotakGigi } from './mesin.ts'
import { MODE_KAMERA, type CuplikanMobil, type ModeKamera, type SpekGarasi } from './jenis.ts'
import { pasangKameraPemain } from './kamera.ts'
import { pasangBackfire } from './knalpot.ts'
import { bayanganKontak } from './permukaan.ts'

export interface DataDrift {
  /** Sudut slip absolut dalam derajat. */
  sudut: number
  skor: number
  kombinasi: number
  kecepatan: number
  gigi: number
  namaGigi: string
  rpm: number
  gas: boolean
  transmisi: 'auto' | 'manual'
  kamera: ModeKamera
  sedangDrift: boolean
  sinematik: boolean
  /** 0 = bening, 1 = layar hitam (dipakai untuk transisi sinematik). */
  kegelapan: number
}

export interface KontrolMobil {
  update: (delta: number, kamera: THREE.PerspectiveCamera, stik?: InputStik) => void
  kecepatan: number
  posisi: THREE.Vector3
  drift: DataDrift
  pilihLintasan: (jalur: Lintasan, tabrakan: Tabrakan, bolehDemo: boolean) => void
  mulaiGameplay: (showcase: boolean) => void
  mulaiSinematik: () => void
  akhiriSinematik: () => void
  aturUlang: () => void
  setJeda: (jeda: boolean) => void
  asapBan: Pick<AsapBan, 'tiup'>
  kembaliKeLobi: () => void
  terapkanSpek: (spek: SpekGarasi) => void
  gantiKamera: () => void
  pindah: (x: number, z: number, arah: number) => void
  aturPenanganReset: (fn: (() => boolean) | null) => void
  aturIzinSinematik: (boleh: boolean) => void
  snapshot: () => CuplikanMobil
  dorong: (x: number, z: number, kuat: number) => void
  grup: THREE.Group
  setVolume: (volume: number) => void
}

export interface OpsiMobil {
  permukaan?: { basah: boolean }
  renderer?: THREE.WebGLRenderer
  manajer?: THREE.LoadingManager
  tabrakan?: Tabrakan
  saatReset?: () => void
  utama?: boolean
  izinSinematik?: boolean
  kontrol?: {
    gas: string[]
    rem: string[]
    kiri: string[]
    kanan: string[]
    tangan: string[]
  }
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
const LAJU_BAHU = 30 / 3.6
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
  // Preload both cars once; switching never leaves the player with a partial model.
  const visuals = await Promise.all(MOBIL.map(async item => {
    const visual = siapkanVisual((await loader.loadAsync(item.aset)).scene, item.id)
    const backfire = pasangBackfire(visual.modelMobil, item.lebar)
    return { id: item.id, ...visual, backfire }
  }))
  let aktifMobil = SPEK_AWAL.mobil
  let { modelMobil, sasis, rig, tapak, radiusTabrakan, sumbuTabrakan,
    yDasarBodi, lampuRem, tinggiSasisAwal } = visuals.find(v => v.id === aktifMobil)!
  let bukaanGas = 0

  let backfire = visuals.find(v => v.id === aktifMobil)!.backfire
  const spekAwal: SpekGarasi = { ...SPEK_AWAL }
  catBodi(modelMobil, spekAwal.cat)
  const mobil = new THREE.Group()
  mobil.name = 'Mobil_Pemain'
  mobil.userData.mobil = aktifMobil
  mobil.add(sasis, bayanganKontak())
  scene.add(mobil)
  if (opsi.renderer) for (const visual of visuals) tingkatkanKualitasTekstur(visual.sasis, opsi.renderer)

  const asap = new AsapBan(scene)
  const jejak = new JejakBan(scene)

  const tombol = new Set<string>()
  const tekan = (k: string) => tombol.has(k)
  const tekanSembarang = (...kunci: string[]) => kunci.some((k) => tekan(k))

  let modeSinematik = false
  let demoTersedia = true
  let gameplayAktif = false
  let permainanDijeda = false
  let lapisan = 0
  let upgrade = standar()
  let spek: SpekGarasi = spekAwal
  let tuning = muatHandling(aktifMobil)
  const kotakGigi: KotakGigi = { indeks: 1, rpm: 880 }
  const suaraMesin = new SuaraMesin()
  let pindahNaik = false
  let pindahTurun = false
  let penanganReset: (() => boolean) | null = null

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
  let diBahu = false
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
    namaGigi: '1',
    rpm: 880,
    gas: false,
    transmisi: spek.transmisi,
    kamera: spek.kamera,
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
  let intensitasAsap = 0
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
  let waktuLobi = 0
  const gerakTerbatas = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const kameraPemain = pasangKameraPemain(
    opsi.renderer?.domElement ?? document.querySelector<HTMLCanvasElement>('#game')!,
    () => ({ model: modelMobil, lebar: dataMobil(aktifMobil).lebar }),
    () => gameplayAktif && !permainanDijeda ? spek.kamera : null,
  )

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

  function resetAsap(): void {
    intensitasAsap = akumulasiAsapKiri = akumulasiAsapKanan = 0
    asap.bersihkan()
  }

  function aturUlang(): void {
    backfire.reset()
    bukaanGas = 0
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
    diBahu = false
    kecepatanTampil = 0
    lajuYaw = 0
    inputBelok = 0
    dataDrift.skor = 0
    dataDrift.kombinasi = 1
    kotakGigi.indeks = 1
    kotakGigi.rpm = 880
    kotakGigi.torsi = undefined
    kotakGigi.sisaRemMesin = 0
    kotakGigi.potongLimiter = kotakGigi.pemulihanLimiter = 0
    dataDrift.gigi = 1
    dataDrift.namaGigi = '1'
    dataDrift.rpm = 880
    dataDrift.kecepatan = 0
    dataDrift.sudut = 0
    dataDrift.gas = false
    dataDrift.sedangDrift = false
    dataDrift.sinematik = false
    mobil.position.set(posX, tinggiMobil, posZ)
    mobil.rotation.y = rotasiY
    sasis.rotation.set(0, 0, 0)
    resetAsap()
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
    resetAsap()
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

  function terapkanSpek(spekBaru: SpekGarasi): void {
    spek = { ...SPEK_AWAL, ...spekBaru, mobil: dataMobil(spekBaru.mobil).id }
    upgrade = dompet().koleksi[spek.mobil] ?? standar()
    tuning = muatHandling(spek.mobil)
    if (spek.mobil !== aktifMobil) {
      mobil.remove(sasis)
      ;({ modelMobil, sasis, rig, tapak, radiusTabrakan, sumbuTabrakan,
        yDasarBodi, lampuRem, tinggiSasisAwal, backfire } = visuals.find(v => v.id === spek.mobil)!)
      aktifMobil = spek.mobil
      mobil.userData.mobil = aktifMobil
      mobil.add(sasis)
      modelMobil.position.y = yDasarBodi
      modelMobil.rotation.x = modelMobil.rotation.z = 0
      sasis.rotation.set(0, 0, 0)
      yBodi = yDasarBodi
      gulirBodi = anggukBodi = getarBodi = kemudiRoda = 0
      bukaanGas = 0
      backfire.reset()
      rig?.perbarui(0, 0, 0, 0)
      resetAsap(); jejak.bersihkan(); jejak.putus()
    }
    catBodi(modelMobil, spek.cat)
    sasis.position.y = tinggiSasisAwal
    dataDrift.transmisi = spek.transmisi
    dataDrift.kamera = spek.kamera
    kameraSiap = false
  }

  function gantiKamera(): void {
    const berikut = (MODE_KAMERA.indexOf(spek.kamera) + 1) % MODE_KAMERA.length
    spek = { ...spek, kamera: MODE_KAMERA[berikut] }
    dataDrift.kamera = spek.kamera
    kameraSiap = false
  }

  window.addEventListener('keydown', (e) => {
    if (!gameplayAktif || permainanDijeda || (e.target instanceof HTMLElement && e.target.matches('input,select,textarea'))) return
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
      else if (!penanganReset?.()) aturUlang()
    }
    if (kunci === 'v' && !e.repeat) gantiKamera()
    if (kunci === 'e' && !e.repeat) pindahNaik = true
    if (kunci === 'q' && !e.repeat) pindahTurun = true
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
      if (!gameplayAktif || permainanDijeda) return
      if (kunci === 'r') {
        if (modeSinematik) mulaiSinematik()
        else if (!penanganReset?.()) aturUlang()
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
      resetAsap()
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

  const netral = bacaStik()
  function posisiManual(delta: number, stik: InputStik): void {
    // Hanya permukaan kerikil, bukan kerb, runoff yang dicat, atau jalur pit.
    let gravel = 0
    if (lintasan.gravel) {
      for (const ban of tapak) {
        const p = posisiKontakDunia(ban, titikKontak)
        if (cariPermukaanJalan(lintasan.gravel, p.x, p.z, 0)) gravel += .25
      }
    }
    const maju = tekanSembarang('w', 'arrowup') ? 1 : stik.gas
    const mundur = tekanSembarang('s', 'arrowdown') ? 1 : stik.rem
    const kiri = tekanSembarang('a', 'arrowleft')
    const kanan = tekanSembarang('d', 'arrowright')
    const rem = tekan(' ') || stik.tangan
    const gas = maju > 0
    const batasDasar = spek.mesin === 'turbo' ? 200 : spek.mesin === 'sport' ? 180 : 160
    const rasioUpgrade = (batasDasar + upgrade.mesin * PART.mesin.bonus) / batasDasar
    const hasilGigi = langkahGigi(kotakGigi, delta, kecepatanManual / rasioUpgrade, gas, spek.transmisi === 'manual', pindahNaik, pindahTurun,
      batasDasar / 3.6, rem && gas, tuning.gear / 100)
    pindahNaik = false
    pindahTurun = false
    dataDrift.rpm = hasilGigi.rpm
    dataDrift.gigi = hasilGigi.indeks
    dataDrift.namaGigi = hasilGigi.nama
    dataDrift.gas = gas
    bukaanGas = maju
    const inputTarget = kiri || kanan ? Number(kiri) - Number(kanan) : stik.belok

    const responsSetir = 9 * (1 + upgrade.kemudi * PART.kemudi.bonus / 100)
    inputBelok += (inputTarget - inputBelok) * (1 - Math.exp(-responsSetir * delta))
    const hambatanKerikil = gravel * (1 - upgrade.suspensi * PART.suspensi.bonus / 100)

    // Kendali longitudinal.
    const lajuAwal = Math.abs(kecepatanManual)
    if (rem) {
      kecepatanManual = Math.max(0, kecepatanManual - 9.5 * (tuning.handbrake / 100) * delta)
    } else if (gas) {
      const akselerasi = 9.2 * THREE.MathUtils.clamp(hasilGigi.torsi, 0.6, 1.45) * (tuning.acceleration / 100) * (1 + upgrade.turbo * PART.turbo.bonus / 100)
      const dorongan = akselerasi * maju * (1 - hasilGigi.remMesin)
      kecepatanManual += (kecepatanManual < hasilGigi.batas * rasioUpgrade ? dorongan : -6) * (1 - .36 * hambatanKerikil) * delta
    } else if (mundur) {
      if (kecepatanManual > 0.4) kecepatanManual = Math.max(0, kecepatanManual - 16 * (tuning.brake / 100) * (1 + upgrade.rem * PART.rem.bonus / 100) * mundur * delta)
      else kecepatanManual = Math.max(kecepatanManual - 6.5 * mundur * delta, -9)
    } else {
      kecepatanManual = Math.abs(kecepatanManual) < 0.2
        ? 0
        : kecepatanManual - Math.sign(kecepatanManual) * 1.8 * delta
    }
    // Rem tangan juga memperlambat, tetapi tidak menghentikan total.
    if (rem && !gas) kecepatanManual = Math.max(0, kecepatanManual - 3.5 * (tuning.handbrake / 100) * delta)
    if (hasilGigi.remMesin > 0 && kecepatanManual > 0) {
      const perlambatan = Math.min(8, kecepatanManual * .4)
      kecepatanManual = Math.max(0, kecepatanManual - perlambatan * hasilGigi.remMesin * delta)
    }
    kecepatanManual *= Math.exp(-.48 * hambatanKerikil * delta)

    if (diBahu) {
      // Hambatan bahu menurunkan laju secara bertahap, termasuk saat gas
      // ditahan. Jangan menambah kecepatan saat mengerem atau mundur.
      const batas = LAJU_BAHU + Math.max(0, lajuAwal - LAJU_BAHU) * Math.exp(-2.5 * delta)
      kecepatanManual = THREE.MathUtils.clamp(kecepatanManual, -batas, batas)
    }
    const kecepatanAbs = Math.abs(kecepatanManual)
    const mundurAktif = kecepatanManual < -0.35
    const arahKemudi = mundurAktif ? -1 : 1
    const skalaKecepatan = THREE.MathUtils.clamp(kecepatanAbs / 12, diBahu ? .56 : .2, 1.25)

    // Kecepatan yaw dari setir. Menjadi lebih jinak saat slip sudah ekstrem.
    let targetYaw = inputBelok * 1.85 * (tuning.steering / 40) * (tuning.front / 100) * skalaKecepatan * arahKemudi
    const slipSekarang = selisihSudut(rotasiY, arahGerak)
    if (Math.abs(slipSekarang) > 0.82 && signNonZero(targetYaw) === signNonZero(slipSekarang)) {
      targetYaw *= 1 - .68 * Math.min(1, tuning.assist / 50)
    }
    if (Math.abs(slipSekarang) > 1.18) targetYaw *= 1 - Math.min(1, tuning.assist / 50)
    if (!mundurAktif) targetYaw -= slipSekarang * (tuning.assist - 50) / 100 * Math.min(1, kecepatanAbs / 8)
    const responsYaw = (rem ? 7.5 : 5.2) * Math.sqrt(tuning.suspension / 100)
    lajuYaw += (targetYaw - lajuYaw) * (1 - Math.exp(-responsYaw * delta))
    if (kecepatanAbs > 0.4) rotasiY += lajuYaw * delta

    // Kunci grip: rem tangan + gas menahan ban belakang selip.
    let grip = 6.2
    if (rem) grip = 0.95 / (tuning.handbrake / 100)
    else if (Math.abs(slipSekarang) > 0.14) {
      grip = gas ? 2.05 : 3.2
    }
    // Higher ride height increases lateral load transfer; a locked axle slips more under power in a turn.
    const bebanBelok = Math.abs(inputBelok) * Math.min(1, kecepatanAbs / 12)
    grip *= (tuning.rear / 100) * (1 - bebanBelok * tuning.height * .025)
    grip *= 1 - bebanBelok * maju * (tuning.lock - 50) * .007
    const gripAspal = opsi.permukaan?.basah ? .83 : 1
    grip *= gripAspal * (1 - gravel) + .48 * gravel
    grip *= (spek.ban === 'jalan' ? 1.3 : spek.ban === 'semi' ? 1.1 : 0.88) * (1 + upgrade.ban * PART.ban.bonus / 100)
    if (mundurAktif) grip = 9
    if (kecepatanAbs < 1.2 || (diBahu && kecepatanAbs < 3)) grip = 12
    if (!mundurAktif) {
      arahGerak += selisihSudut(rotasiY, arahGerak) * (1 - Math.exp(-grip * delta))
      arahGerak = Math.atan2(Math.sin(arahGerak), Math.cos(arahGerak))
    } else {
      // Saat mundur, arah gerak mengikuti poros mobil.
      arahGerak = rotasiY
    }

    arahMaju.set(-Math.sin(rotasiY), 0, -Math.cos(rotasiY))
    let arahJalanX = -Math.sin(arahGerak)
    let arahJalanZ = -Math.cos(arahGerak)
    // Normal mengarah masuk lintasan. Pertahankan laju sejajar batas dan
    // jangan mengurangi laju lagi saat pemain sudah bergerak menjauh.
    function gesek(nx: number, nz: number, dt: number) {
      const tanda = Math.sign(kecepatanManual)
      const masuk = -(arahJalanX * nx + arahJalanZ * nz) * tanda
      if (masuk <= 0) return
      const sejajar = Math.sqrt(Math.max(0, 1 - masuk * masuk))
      if (sejajar < .08) {
        // Saat tegak lurus, gas + setir masih bisa membelokkan hidung mobil.
        kecepatanManual = kecepatanTampil = 0
        rotasiY += inputBelok * tanda * dt * 1.45
        arahGerak = rotasiY
        return
      }
      if (jedaGesek === 0) kecepatanManual *= sejajar
      jedaGesek = .15
      kecepatanManual *= Math.exp(-(.22 + .95 * masuk) * dt)
      const tx = arahJalanX + nx * masuk * tanda
      const tz = arahJalanZ + nz * masuk * tanda
      arahGerak = Math.atan2(-tx, -tz)
      // Sisa langkah dalam frame yang sama juga mengikuti garis singgung.
      arahJalanX = tx / sejajar
      arahJalanZ = tz / sejajar
      // Rapatkan bodi ke arah geser tanpa melawan setir yang menjauhi tepi.
      if ((arahMaju.x * nx + arahMaju.z * nz) * tanda < 0) {
        const beda = selisihSudut(arahGerak, rotasiY)
        rotasiY += THREE.MathUtils.clamp(beda, -1.3 * dt, 1.3 * dt)
      }
    }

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
      if (hasil.menabrak) {
        const dx = hasil.x - xBaru, dz = hasil.z - zBaru
        const jarak = Math.hypot(dx, dz)
        if (hasil.normal) gesek(hasil.normal.x, hasil.normal.y, delta / langkah)
        else if (jarak > 1e-6) gesek(dx / jarak, dz / jarak, delta / langkah)
      }
      xBaru = hasil.x
      zBaru = hasil.z
      if (!kecepatanManual) break
    }

    const posisiAman = batasiKeJalan(lintasan, xBaru, zBaru, radiusTabrakan,
      arahMaju.x, arahMaju.z, sumbuTabrakan)
    if (posisiAman) {
      diBahu = !!posisiAman.diBahu
      const dx = posisiAman.x - xBaru, dz = posisiAman.z - zBaru
      const jarak = Math.hypot(dx, dz)
      if (jarak > 1e-6) gesek(dx / jarak, dz / jarak, delta)
      posX = posisiAman.x
      posZ = posisiAman.z
      tinggiMobil = tinggiJalan = posisiAman.tinggi
    }
    sudutDriftAktif = mundurAktif ? 0 : selisihSudut(rotasiY, arahGerak)
    kecepatan = Math.abs(kecepatanManual) <= .02 ? 0 : kecepatanManual
    kecepatanBodi(Math.abs(kecepatan))
  }

  function kameraBalap(kamera: THREE.PerspectiveCamera, dt: number, stik: InputStik): void {
    if (kamera.zoom !== 1) { kamera.zoom = 1; kamera.updateProjectionMatrix() }
    const pilihan = modeSinematik && spek.kamera === 'kejar' ? null : spek.kamera
    if (!kameraPemain(kamera, pilihan, mobil.position, rotasiY, kemudiRoda, dt, stik,
      kecepatan, modeSinematik ? arahDemo : arahGerak)) {
      perbaruiKamera(dt, kamera)
    }
  }

  function perbaruiKamera(delta: number, kamera: THREE.PerspectiveCamera): void {
    const kecepatanAbs = Math.abs(kecepatanTampil)
    const driftFactor = THREE.MathUtils.clamp(Math.abs(sudutDriftAktif) / 0.85, 0, 1)
    const speedFactor = THREE.MathUtils.clamp(kecepatanAbs / 28, 0, 1)

    if (spek.kamera === 'kap') {
      const fmx = -Math.sin(rotasiY), fmz = -Math.cos(rotasiY)
      posisiKamera.set(posX + fmx * 1.5, tinggiJalan + 1.3, posZ + fmz * 1.5)
      kameraTarget.set(posX + fmx * 25, tinggiJalan + 1, posZ + fmz * 25)
      kameraSiap = false
    } else if (spek.kamera === 'orbit') {
      const orbit = rotasiY + waktuAnimasi * 0.15
      posisiKamera.set(posX + Math.sin(orbit) * 8, tinggiJalan + 4.8, posZ + Math.cos(orbit) * 8)
      kameraTarget.set(posX, tinggiJalan + 0.8, posZ)
    } else {
      // Hanya demo sinematik yang mengambil gambar dari sisi dalam tikungan.
      const fx = -Math.sin(arahDemo), fz = -Math.cos(arahDemo)
      const jarak = 3 - driftFactor * .45
      posisiKamera.set(
        posX - fx * jarak - fz * 1.2,
        tinggiJalan + 3 + speedFactor * .16,
        posZ - fz * jarak + fx * 1.2,
      )
      kameraTarget.set(posX + fx * 1.4, tinggiJalan + 1.2, posZ + fz * 1.4)
    }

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
    pilihLintasan(jalur, tabrakan, bolehDemo): void {
      if (gameplayAktif) return
      lintasan = jalur
      opsi.tabrakan = tabrakan
      demoTersedia = bolehDemo
      aturUlang()
    },
    mulaiGameplay(showcase): void {
      modeSinematik = false
      permainanDijeda = false
      if (showcase && demoTersedia) {
        modeSinematik = true
        kameraSiap = false
      }
      gameplayAktif = true
      try { suaraMesin.mulai() } catch { /* Web Audio opsional. */ }
    },
    mulaiSinematik,
    akhiriSinematik,
    aturUlang,
    setJeda(jeda): void {
      if (permainanDijeda !== jeda) { tombol.clear(); backfire.reset() }
      permainanDijeda = jeda
      if (jeda) {
        pindahNaik = false; pindahTurun = false; suaraMesin.diam()
        document.querySelectorAll('#kontrol-sentuh .aktif').forEach(el => el.classList.remove('aktif'))
      }
    },
    kembaliKeLobi(): void {
      gameplayAktif = false
      permainanDijeda = false
      modeSinematik = false
      dataDrift.kegelapan = 0
      waktuDemo = U_MULAI * DURASI_DEMO
      jedaGelap = lapisan = 0
      tombol.clear()
      suaraMesin.diam()
      aturUlang()
    },
    terapkanSpek,
    gantiKamera,
    pindah(x, z, arah): void {
      posX = x; posZ = z; rotasiY = arah; arahGerak = arah
      const permukaan = cariPermukaanJalan(lintasan, x, z, 10)
      tinggiMobil = tinggiJalan = permukaan?.tinggi ?? lintasan.tinggi
      diBahu = false
      kecepatanManual = kecepatanTampil = kecepatan = lajuYaw = inputBelok = jedaGesek = 0
      sudutDriftAktif = 0
      resetAsap()
      dataDrift.kombinasi = 1
      mobil.position.set(posX, tinggiMobil, posZ)
      mobil.rotation.y = rotasiY
      posisiPengungkapan.copy(mobil.position)
      kameraSiap = false
      jejak.putus()
    },
    aturPenanganReset(fn): void { penanganReset = fn },
    aturIzinSinematik(boleh): void { demoTersedia = boleh },
    snapshot(): CuplikanMobil { return { mobil: aktifMobil, x: posX, y: tinggiMobil, z: posZ, rot: rotasiY, kmh: dataDrift.kecepatan } },
    dorong(x, z, kuat): void {
      const aman = batasiKeJalan(lintasan, posX + x * kuat, posZ + z * kuat,
        radiusTabrakan, -Math.sin(rotasiY), -Math.cos(rotasiY), sumbuTabrakan)
      if (!aman) return
      diBahu = !!aman.diBahu
      posX = aman.x
      posZ = aman.z
      tinggiMobil = tinggiJalan = aman.tinggi
      posisiPengungkapan.set(posX, tinggiMobil, posZ)
      kecepatanManual *= Math.max(0.65, 1 - kuat * 0.12)
      mobil.position.set(posX, tinggiMobil, posZ)
    },
    grup: mobil,
    asapBan: asap,
    setVolume(volume): void { suaraMesin.volume = THREE.MathUtils.clamp(volume, 0, 1) },

    update(delta: number, kamera: THREE.PerspectiveCamera, stik = netral): void {
      const dt = Math.min(delta, 0.05)
      if (permainanDijeda) {
        suaraMesin.diam()
        // Hitung mundur membekukan fisika, tetapi kamera harus sudah mengikuti posisi start.
        if (gameplayAktif) kameraBalap(kamera, 0, netral)
        return
      }
      if (!gameplayAktif) {
        kameraPemain(kamera, null, mobil.position, rotasiY, 0, dt, netral)
        mobil.position.set(posX, tinggiMobil, posZ)
        mobil.rotation.y = rotasiY
        posisiPengungkapan.copy(mobil.position)
        // Lensa panjang dan gerak kamera pelan untuk pratinjau tiga perempat depan.
        if (!gerakTerbatas) waktuLobi += dt
        const potret = kamera.aspect < 1
        if (kamera.zoom !== 1.5) { kamera.zoom = 1.5; kamera.updateProjectionMatrix() }
        const sudut = rotasiY + Math.PI + .87 + Math.sin(waktuLobi * .16) * .11
        const jarak = Math.max(5.5, (potret ? 7.45 : 11.9) / kamera.aspect)
        kamera.position.set(posX + Math.sin(sudut)*jarak, tinggiJalan + 1.33, posZ + Math.cos(sudut)*jarak)
        kamera.lookAt(posX, tinggiJalan + .73, posZ)
        const setengah = jarak * Math.tan(THREE.MathUtils.degToRad(kamera.fov/2)) / kamera.zoom
        if (potret) kamera.translateY(-setengah * .21)
        else {
          kamera.translateX(-setengah * kamera.aspect * .35)
          kamera.translateY(setengah * .09)
        }
        kameraSiap = false
        return
      }
      waktuAnimasi += dt
      if (modeSinematik && (stik.belok || stik.gas || stik.rem || stik.tangan)) akhiriSinematik()
      if (stik.ditekan(2)) gantiKamera()
      if (stik.ditekan(3)) {
        if (modeSinematik) mulaiSinematik()
        else if (!penanganReset?.()) aturUlang()
      }
      if (stik.ditekan(4)) pindahTurun = true
      if (stik.ditekan(5)) pindahNaik = true

      if (modeSinematik) {
        posisiDariDemo(dt)
      } else {
        posisiManual(dt, stik)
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
      const rem = tekan(' ') || stik.tangan
      const gas = tekanSembarang('w', 'arrowup') || stik.gas > 0
      const pedalRem = tekanSembarang('s', 'arrowdown') || stik.rem > 0
      // Limiter/burnout aktif hanya saat W (gas) + Spasi (rem tangan) ditekan bersamaan.
      const limiter = !modeSinematik && rem && gas
      const ngerem = rem || (pedalRem && kecepatanManual > 0.3)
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
      yBodi += (yDasarBodi + (spek.tinggi - 0.5) * 0.18 + tuning.height / 100 - kompresi / (tuning.suspension / 100) + getarBodi - yBodi) * (1 - Math.exp(-8 * dt))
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
      kemudiRoda += (targetKemudi * (tuning.steering / 40) - kemudiRoda) * (1 - Math.exp(-11 * dt))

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

      // Kecepatan nyata (bukan kecepatan tampilan yang masih meluruh).
      const lajuNyata = Math.abs(kecepatan)
      const intensitasSlip = modeSinematik
        ? driftFactor * THREE.MathUtils.clamp(kecepatanAbs / 9, 0, 1)
        : limiter
          ? 1
          : THREE.MathUtils.clamp(
              ((rem ? 1.1 : 0) + Math.abs(slip) * 1.7) * THREE.MathUtils.clamp(kecepatanAbs / 8, 0, 1),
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
      if (modeSinematik) {
        dataDrift.gigi = gigiDariKecepatan(dataDrift.kecepatan)
        dataDrift.namaGigi = String(dataDrift.gigi)
        dataDrift.rpm = 4200 + Math.min(3200, dataDrift.kecepatan * 15)
        dataDrift.gas = true
      }
      const bebanMesin = modeSinematik ? .78 : bukaanGas
      const diKabin = spek.kamera === 'interior'
      const potongBahanBakar = limiter && (kotakGigi.potongLimiter ?? 0) > 0
      if (backfire.update(dt, dataDrift.rpm, bebanMesin, dataDrift.namaGigi === 'R' ? 0 : dataDrift.gigi, limiter, potongBahanBakar)) {
        suaraMesin.letup(diKabin, dataDrift.rpm, limiter)
      }
      suaraMesin.perbarui(dataDrift.rpm, bebanMesin, diKabin, potongBahanBakar, limiter)
      dataDrift.sinematik = modeSinematik

      // Asap mengikuti slip nyata, terlepas dari kombinasi rem, gas dan kemudi.
      if (modeSinematik) {
        intensitasAsap = intensitasSlip
      } else if (lajuNyata <= 0.5) {
        intensitasAsap = 0
      } else {
        const faktorLaju = THREE.MathUtils.clamp(lajuNyata / 32, 0, 1)
        const targetAsap = halus(0.5, 4.5, lajuNyata) * halus(0.08, 0.16, slipAbs) *
          (0.65 * driftFactor + 0.35 * faktorLaju)
        // Redam penurunan sesaat saat sudut slip melintasi nol ketika beralih A/D.
        intensitasAsap = Math.max(targetAsap, intensitasAsap * Math.exp(-8 * dt))
      }
      const lajuAsap = intensitasAsap > 0.08
        ? 44 * intensitasAsap + (modeSinematik ? 10 : 6)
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
      const sedangRem = rem || (pedalRem && kecepatanManual > -0.1)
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

      kameraBalap(kamera, dt, stik)
    },
  }
}
