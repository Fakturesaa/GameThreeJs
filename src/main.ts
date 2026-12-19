import { levelTerbuka, petaLevel, nomorLevel, tampilkanLevel } from './level.ts'
import './style.css'
import './mobile.css'
import './garasi.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-800.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './arena.css'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { BloomRingan, SkorShader } from './pascaproses.ts'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { ResolusiAdaptif } from './resolusi.ts'
import { gabungkanModelStatis, muatLintasan, setupWorld, type Peta } from './world.ts'
import { buatLintasan } from './lintasan.ts'
import { setupMobil } from './mobil.ts'
import { buatTabrakan } from './tabrakan.ts'
import { FPSMonitor } from './optimasi.ts'
import { susunJalur } from './jalur.ts'
import { pasangSesi } from './sesi.ts'
import { temaLevel } from './bioma.ts'
import type { Cuaca, Waktu } from './atmosfer.ts'

const kanvas = document.querySelector<HTMLCanvasElement>('#game')
const statusEl = document.querySelector<HTMLParagraphElement>('#status')

if (!kanvas || !statusEl) {
  throw new Error('Elemen #game / #status tidak ada di index.html')
}

const renderer = new THREE.WebGLRenderer({
  canvas: kanvas,
  antialias: false,
  powerPreference: 'high-performance',
})

const panelGrafik = document.querySelector<HTMLDialogElement>('#panel-grafik')!
const kualitasGrafik = document.querySelector<HTMLSelectElement>('#kualitas-grafik')
const resolusiGrafik = document.querySelector<HTMLSelectElement>('#resolusi-grafik')
const bayanganGrafik = document.querySelector<HTMLInputElement>('#bayangan-grafik')
const fpsGrafik = document.querySelector<HTMLInputElement>('#fps-grafik')
const adaptifGrafik = document.querySelector<HTMLInputElement>('#adaptif-grafik')!
const statusRender = document.querySelector<HTMLOutputElement>('#status-render')!
const adaptif = new ResolusiAdaptif()
const tombolMulai = document.querySelector<HTMLButtonElement>('#mulai-arena')!
tampilkanLevel()
const kartuPeta = document.querySelectorAll<HTMLButtonElement>('[data-peta]')
const sesi = document.querySelector<HTMLSelectElement>('#sesi')!
const statusPeta = document.querySelector<HTMLElement>('#status-peta')!
document.querySelector<HTMLButtonElement>('#buka-pengaturan')?.addEventListener('click', () => {
  panelGrafik.showModal()
})

let komposer: EffectComposer | null = null
let faktorResolusi = 1
let bloomPass: BloomRingan | undefined

function terapkanPixelRatio(): void {
  const batas = Number(resolusiGrafik?.value || 1)
  const piksel = matchMedia('(pointer:coarse)').matches ? 1_550_000 : 2_600_000
  const maksimum = Math.min(window.devicePixelRatio * batas, 2)
  const otomatis = adaptifGrafik.checked
  const rasio = otomatis
    ? Math.min(maksimum, Math.sqrt(piksel / (innerWidth * innerHeight))) * adaptif.skala
    : maksimum
  faktorResolusi = batas * (otomatis ? adaptif.skala : 1)
  if (rasio !== renderer.getPixelRatio()) {
    renderer.setPixelRatio(rasio)
    komposer?.setPixelRatio(rasio)
  }
  if (bloomPass) bloomPass.enabled = faktorResolusi >= .85
  statusRender.value = Math.floor(innerWidth * rasio) + ' × ' + Math.floor(innerHeight * rasio)
}

terapkanPixelRatio()
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.16

// FPS monitor untuk mengukur hasil optimasi (posisi diatur lewat CSS).
const fpsMonitor = new FPSMonitor({ posisikan: 'kanan-atas' })

type PengaturanGrafik = { resolusi: string; bayangan: boolean; fps: boolean; adaptif: boolean }
const kunciPengaturan = 'lintasan-pengaturan-grafik'
try {
  const tersimpan = JSON.parse(localStorage.getItem(kunciPengaturan) ?? 'null') as Partial<PengaturanGrafik> | null
  // Nilai lama yang tidak ada di daftar membuat select kosong dan ukuran kanvas nol.
  if (resolusiGrafik && tersimpan?.resolusi && [...resolusiGrafik.options].some(o => o.value === tersimpan.resolusi)) {
    resolusiGrafik.value = tersimpan.resolusi
  }
  if (bayanganGrafik) bayanganGrafik.checked = tersimpan?.bayangan ?? true
  if (fpsGrafik) fpsGrafik.checked = tersimpan?.fps ?? false
  adaptifGrafik.checked = tersimpan?.adaptif ?? true
} catch { /* Gunakan pengaturan bawaan jika penyimpanan tidak tersedia. */ }
if (kualitasGrafik) {
  kualitasGrafik.value = resolusiGrafik?.value === '0.75' && !bayanganGrafik?.checked ? 'rendah'
    : resolusiGrafik?.value === '1' && bayanganGrafik?.checked ? 'sedang'
    : resolusiGrafik?.value === '2' && bayanganGrafik?.checked ? 'tinggi' : 'kustom'
}

function simpanPengaturanGrafik(): void {
  const pengaturan: PengaturanGrafik = {
    resolusi: resolusiGrafik?.value ?? '1',
    bayangan: bayanganGrafik?.checked ?? true,
    fps: fpsGrafik?.checked ?? false,
    adaptif: adaptifGrafik.checked,
  }
  try { localStorage.setItem(kunciPengaturan, JSON.stringify(pengaturan)) } catch { /* Penyimpanan opsional. */ }
}

function terapkanPengaturanGrafik(): void {
  adaptif.reset()
  terapkanPixelRatio()
  renderer.shadowMap.enabled = bayanganGrafik?.checked ?? true
  fpsMonitor.setAktif(fpsGrafik?.checked ?? false)
  simpanPengaturanGrafik()
}

kualitasGrafik?.addEventListener('change', () => {
  if (!resolusiGrafik || !bayanganGrafik) return
  if (kualitasGrafik.value === 'rendah') { resolusiGrafik.value = '0.75'; bayanganGrafik.checked = false }
  if (kualitasGrafik.value === 'sedang') { resolusiGrafik.value = '1'; bayanganGrafik.checked = true }
  if (kualitasGrafik.value === 'tinggi') { resolusiGrafik.value = '2'; bayanganGrafik.checked = true }
  terapkanPengaturanGrafik()
})
resolusiGrafik?.addEventListener('change', () => { if (kualitasGrafik) kualitasGrafik.value = 'kustom'; terapkanPengaturanGrafik() })
bayanganGrafik?.addEventListener('change', () => { if (kualitasGrafik) kualitasGrafik.value = 'kustom'; terapkanPengaturanGrafik() })
adaptifGrafik.addEventListener('change', terapkanPengaturanGrafik)
fpsGrafik?.addEventListener('change', () => {
  fpsMonitor.setAktif(fpsGrafik.checked)
  simpanPengaturanGrafik()
})
terapkanPengaturanGrafik()

const scene = new THREE.Scene()

const kamera = new THREE.PerspectiveCamera(
  58,
  window.innerWidth / window.innerHeight,
  0.5,
  1500,
)

/* -------------------------------------------------------------------------- */
/*  Color grade + vignette khas replay drift                                   */
/* -------------------------------------------------------------------------- */

const gradePass = new ShaderPass(SkorShader)

komposer = new EffectComposer(renderer)
komposer.addPass(new RenderPass(scene, kamera))
bloomPass = new BloomRingan(new THREE.Vector2(1, 1), .19, .38, 1.08)
bloomPass.enabled = faktorResolusi >= .85
komposer.addPass(bloomPass)
komposer.addPass(gradePass)
komposer.setPixelRatio(renderer.getPixelRatio())
komposer.setSize(window.innerWidth, window.innerHeight)

const jam = new THREE.Clock()
const manajer = new THREE.LoadingManager()
manajer.onProgress = (_url, terMuuat, total) => {
  if (total > 1) {
    statusEl.textContent = `Memuat aset… ${Math.round((terMuuat / total) * 100)}%`
  }
}

/* -------------------------------------------------------------------------- */
/*  Referensi HUD & Speedometer                                              */
/* -------------------------------------------------------------------------- */

const hud = {
  skorAngka: document.querySelector<HTMLDivElement>('#skor-angka'),
  kombinasi: document.querySelector<HTMLSpanElement>('#kombinasi'),
  statusDrift: document.querySelector<HTMLSpanElement>('#status-drift'),
  sudutAngka: document.querySelector<HTMLSpanElement>('#sudut-angka'),
  barSudut: document.querySelector<HTMLElement>('#bar-sudut'),
  statusSudut: document.querySelector<HTMLDivElement>('#status-sudut'),
  skorPanel: document.querySelector<HTMLDivElement>('#skor-panel'),
  transisi: document.querySelector<HTMLDivElement>('#transisi'),
  pemuatan: document.querySelector<HTMLDivElement>('#pemuatan'),
}

function formatSkor(nilai: number): string {
  return Math.round(nilai).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function perbaruiHud(
  data: Awaited<ReturnType<typeof setupMobil>>['drift'],
): void {
  const sudut = Math.round(data.sudut)

  if (hud.skorAngka) hud.skorAngka.textContent = formatSkor(data.skor)
  if (hud.kombinasi) hud.kombinasi.textContent = `x${data.kombinasi.toFixed(1)}`
  hud.skorPanel?.classList.toggle('kombo', data.kombinasi > 1.8)

  if (hud.sudutAngka) hud.sudutAngka.textContent = String(sudut)
  if (hud.barSudut) {
    hud.barSudut.style.width = `${THREE.MathUtils.clamp((data.sudut / 60) * 100, 0, 100)}%`
  }
  if (hud.statusSudut) {
    hud.statusSudut.textContent =
      data.sudut > 45 ? 'Extreme angle'
        : data.sudut > 30 ? 'High angle'
          : data.sudut > 12 ? 'Sliding'
            : 'Grip'
  }

  if (hud.statusDrift) {
    hud.statusDrift.textContent = data.sedangDrift
      ? (data.sinematik ? 'Cinematic' : 'Drifting')
      : (data.sinematik ? 'Auto run' : 'Standby')
  }
}

function siapkanPeta(model: THREE.Group) {
  const lintasan = buatLintasan(model)
  const tabrakan = buatTabrakan(model)
  const jalur = susunJalur(lintasan, model)
  gabungkanModelStatis(model)
  return { model, lintasan, tabrakan, jalur }
}

async function mulai(): Promise<void> {
  const dunia = await setupWorld(scene, renderer, manajer)
  const waktuLintasan = document.querySelector<HTMLSelectElement>('#waktu-lintasan')!
  const cuaca = document.querySelector<HTMLSelectElement>('#cuaca')!
  const permukaan = { basah: false }
  const segarkanLabel: (() => void)[] = []
  const ikonCuaca = {
    cerah: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
    mendung: 'M6 19a4 4 0 0 1 0-8 6 6 0 0 1 11.8-1A4.5 4.5 0 0 1 18 19Z',
    hujan: 'M5 15a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 0 1 1 8M9 14l-3 6m8-6-4 8m8-5-2 4',
  }
  for (const [id, opsi] of [['ganti-waktu', waktuLintasan], ['ganti-cuaca', cuaca]] as const) {
    const tombol = document.getElementById(id)!
    tombol.onclick = () => {
      opsi.selectedIndex = (opsi.selectedIndex + 1) % opsi.length
      opsi.dispatchEvent(new Event('change'))
    }
    const label = () => {
      const nilai = opsi.selectedOptions[0].text
      tombol.querySelector('span')!.textContent = nilai
      tombol.setAttribute('aria-label', tombol.title + ', saat ini ' + nilai)
      if (opsi === cuaca) tombol.querySelector('path')!.setAttribute('d', ikonCuaca[cuaca.value as Cuaca])
    }
    segarkanLabel.push(label)
    opsi.addEventListener('change', label)
    label()
  }
  const arena = siapkanPeta(dunia.model)
  let aktif = arena
  let petaAktif: Peta = 'arena'
  const kondisiPeta = new Map<Peta, [Waktu, Cuaca]>()
  function kondisiLintasan() {
    const waktu = waktuLintasan.value as Waktu, langit = cuaca.value as Cuaca
    kondisiPeta.set(petaAktif, [waktu, langit])
    dunia.aturAtmosfer(waktu, langit, petaAktif, aktif.model)
    // Di multiplayer cuaca bersifat lokal. Pertahankan grip yang sama untuk semua pemain.
    permukaan.basah = cuaca.value === 'hujan' && sesi.value !== 'daring'
  }
  for (const opsi of [waktuLintasan, cuaca, sesi]) opsi.addEventListener('change', kondisiLintasan)
  kondisiLintasan()
  renderer.shadowMap.enabled = bayanganGrafik?.checked ?? true

  const jalurArena = arena.jalur.titik
  const marka = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, .025, .22),
    new THREE.MeshStandardMaterial({ color: 0xf4d98a }), jalurArena.length)
  const penanda = new THREE.Object3D()
  for (let i = 0; i < jalurArena.length; i += 2) {
    const t = jalurArena[i]
    for (const [j, offset] of [-7, 7].entries()) {
      penanda.position.set(t.x - t.dz * offset, t.y + .035, t.z + t.dx * offset)
      penanda.rotation.y = Math.atan2(-t.dz, t.dx)
      penanda.updateMatrix()
      marka.setMatrixAt(i + j, penanda.matrix)
    }
  }
  // Jalur sudah dalam koordinat dunia, termasuk pemusatan model.
  marka.matrixAutoUpdate = false
  marka.matrix.copy(arena.model.matrixWorld).invert()
  arena.model.add(marka)
  const cache = new Map<Peta, Promise<typeof arena>>()
  const mobil = await setupMobil(scene, arena.lintasan, {
    permukaan,
    renderer,
    manajer,
    tabrakan: arena.tabrakan,
  })
  let pilihan: Peta = 'arena'
  async function pilihPeta(peta: Peta) {
    const level = nomorLevel(peta)
    if (level && !levelTerbuka(level)) return false
    pilihan = peta
    tombolMulai.disabled = true
    for (const item of Array.from(sesi.options)) {
      item.disabled = (item.value === 'showcase' && peta !== 'arena') || (item.value === 'daring' && peta !== 'teluk')
      item.hidden = item.disabled
    }
    sesi.value = 'lawan'
    kartuPeta.forEach(kartu => {
      const dipilih = kartu.dataset.peta === peta
      kartu.classList.toggle('aktif', dipilih)
      kartu.setAttribute('aria-pressed', String(dipilih))
    })
    statusPeta.textContent = ''
    let berikut = arena
    if (peta !== 'arena') {
      statusPeta.textContent = 'Memuat sirkuit…'
      try {
        if (!cache.has(peta)) cache.set(peta, muatLintasan(peta).then(siapkanPeta))
        berikut = await cache.get(peta)!
      } catch (error) {
        cache.delete(peta)
        if (pilihan === peta) statusPeta.textContent = 'Gagal memuat sirkuit. Klik kartunya untuk mencoba lagi.'
        console.error(error)
        return false
      }
    }
    // Abaikan hasil muat lama jika pemain sudah memilih lintasan lain.
    if (pilihan !== peta) return false
    if (aktif !== berikut) {
      scene.remove(aktif.model)
      scene.add(berikut.model)
      aktif = berikut
      petaAktif = peta
      const [waktu, langit] = kondisiPeta.get(peta) ?? [temaLevel(peta)?.waktu ?? 'sore', 'cerah']
      waktuLintasan.value = waktu
      cuaca.value = langit
      segarkanLabel.forEach(label => label())
      mobil.pilihLintasan(aktif.lintasan, aktif.tabrakan, peta === 'arena')
    }
    statusPeta.textContent = ''
    tombolMulai.disabled = false
    sesi.dispatchEvent(new Event('change'))
    return true
  }
  kartuPeta.forEach(kartu => kartu.addEventListener('click', () => {
    const peta = petaLevel.find(id => id === kartu.dataset.peta)
    if (peta) void pilihPeta(peta)
  }))
  const menuLevel = document.querySelector<HTMLElement>('#level')!
  for (const [id, arah] of [['level-prev', -1], ['level-next', 1]] as const) {
    document.getElementById(id)!.onclick = () => menuLevel.scrollBy({ left: arah * menuLevel.clientWidth * .82, behavior: 'smooth' })
  }
  const pengendali = pasangSesi({
    scene, mobil, kamera, renderer, peta: () => pilihan, lintasan: () => aktif.lintasan,
    jalur: () => aktif.jalur, pilihPeta,
  })

  await pilihPeta('arena')

  // Tampilkan HUD dan singkirkan layar pemuatan setelah aset siap.
  hud.pemuatan?.classList.add('selesai')
  document.body.classList.add('siap')
  tombolMulai.focus({ preventScroll: true })

  let komboTerakhir = -1
  let driftTerakhir = false
  let demoTerakhir = false
  let sudutTerakhir = -1
  let skorTerakhir = -1

  renderer.setAnimationLoop(() => {
    const durasi = jam.getDelta()
    const delta = Math.min(durasi, 0.05)
    if (adaptifGrafik.checked && !document.hidden && !panelGrafik.open && adaptif.ukur(durasi)) terapkanPixelRatio()

    pengendali.update(delta)
    aktif.tabrakan.perbarui(delta)

    const data = mobil.drift
    // Elemen teks hanya disentuh jika nilainya berubah agar layout stabil.
    const kombo = Math.round(data.kombinasi * 10)
    const sudut = Math.round(data.sudut)
    const skor = Math.round(data.skor)
    if (kombo !== komboTerakhir || sudut !== sudutTerakhir || skor !== skorTerakhir ||
        data.sedangDrift !== driftTerakhir || data.sinematik !== demoTerakhir) {
      komboTerakhir = kombo
      driftTerakhir = data.sedangDrift
      demoTerakhir = data.sinematik
      sudutTerakhir = sudut
      skorTerakhir = skor
      perbaruiHud(data)
    }
    if (hud.transisi) hud.transisi.style.opacity = data.kegelapan.toFixed(3)

    fpsMonitor.tick()
    pengendali.gambarHud()

    // Saat garasi terbuka, garasi 3D menggambar ke kanvas yang sama dan
    // komposer game dilewati agar tidak menimpa hasil render garasi.
    if (!pengendali.gambarGarasi(delta)) {
      dunia.perbarui(mobil.posisi, kamera, delta, faktorResolusi, mobil.grup.rotation.y)
      komposer?.render(delta)
    }
  })
}

// Toggle HUD dengan tombol T
let hudTersembunyi = false
window.addEventListener('keydown', (e) => {
  if (e.key === 't' || e.key === 'T') {
    hudTersembunyi = !hudTersembunyi
    const visibility = hudTersembunyi ? 'hidden' : 'visible'
    // Semua elemen HUD yang tampil saat bermain
    for (const id of ['lapisan-hud', 'hud-sesi', 'hud-sirkuit', 'vignette', 'kontrol-sentuh']) {
      const el = document.getElementById(id)
      if (el) el.style.visibility = visibility
    }
  }
})

window.addEventListener('resize', () => {
  kamera.aspect = window.innerWidth / window.innerHeight
  kamera.updateProjectionMatrix()
  terapkanPixelRatio()
  renderer.setSize(window.innerWidth, window.innerHeight)
  komposer?.setSize(window.innerWidth, window.innerHeight)
})

mulai().catch((galat: unknown) => {
  const pesan = galat instanceof Error ? galat.message : String(galat)
  statusEl.textContent = `Gagal memulai game: ${pesan}`
  console.error(galat)
})
