import './style.css'
import * as THREE from 'three'
import { gabungkanModelStatis, setupWorld } from './world.ts'
import { bersihkanRumputDiJalan, buatLintasan, sembunyikanPembatasTepiJalan } from './lintasan.ts'
import { setupMobil } from './mobil.ts'
import { buatTabrakan } from './tabrakan.ts'
import {
  PengaturanRenderBergantungTampilan,
  FPSMonitor,
} from './optimasi.ts'

const kanvas = document.querySelector<HTMLCanvasElement>('#game')
const statusEl = document.querySelector<HTMLParagraphElement>('#status')
const elemenKecepatan = document.querySelector<HTMLSpanElement>('#kecepatan')

if (!kanvas || !statusEl) {
  throw new Error('Elemen #game / #status tidak ada di index.html')
}
const statusTerjaga: HTMLParagraphElement = statusEl

const renderer = new THREE.WebGLRenderer({
  canvas: kanvas,
  antialias: true,
  powerPreference: 'high-performance',
})

function terapkanPixelRatio(): void {
  const faktor = Number(resolusiGrafik?.value ?? 1)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * faktor, 2))
}

const tombolGrafik = document.querySelector<HTMLButtonElement>('#tombol-grafik')
const panelGrafik = document.querySelector<HTMLDivElement>('#panel-grafik')
const kualitasGrafik = document.querySelector<HTMLSelectElement>('#kualitas-grafik')
const resolusiGrafik = document.querySelector<HTMLSelectElement>('#resolusi-grafik')
const bayanganGrafik = document.querySelector<HTMLInputElement>('#bayangan-grafik')
const fpsGrafik = document.querySelector<HTMLInputElement>('#fps-grafik')

terapkanPixelRatio()
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05

// FPS monitor untuk mengukur hasil optimasi
const fpsMonitor = new FPSMonitor({ posisikan: 'kanan-atas' })

type PengaturanGrafik = { resolusi: string; bayangan: boolean; fps: boolean }
const kunciPengaturan = 'lintasan-pengaturan-grafik'
try {
  const tersimpan = JSON.parse(localStorage.getItem(kunciPengaturan) ?? 'null') as Partial<PengaturanGrafik> | null
  if (tersimpan?.resolusi && resolusiGrafik) resolusiGrafik.value = tersimpan.resolusi
  if (bayanganGrafik) bayanganGrafik.checked = tersimpan?.bayangan ?? true
  if (fpsGrafik) fpsGrafik.checked = tersimpan?.fps ?? false
} catch { /* Gunakan pengaturan bawaan jika penyimpanan tidak tersedia. */ }
if (kualitasGrafik && (resolusiGrafik?.value !== '1' || bayanganGrafik?.checked === false)) {
  kualitasGrafik.value = 'kustom'
}

function simpanPengaturanGrafik(): void {
  const pengaturan: PengaturanGrafik = {
    resolusi: resolusiGrafik?.value ?? '1',
    bayangan: bayanganGrafik?.checked ?? true,
    fps: fpsGrafik?.checked ?? false,
  }
  try { localStorage.setItem(kunciPengaturan, JSON.stringify(pengaturan)) } catch { /* Penyimpanan opsional. */ }
}

function terapkanPengaturanGrafik(): void {
  terapkanPixelRatio()
  renderer.shadowMap.enabled = bayanganGrafik?.checked ?? true
  fpsMonitor.setAktif(fpsGrafik?.checked ?? false)
  simpanPengaturanGrafik()
}

tombolGrafik?.addEventListener('click', () => {
  if (!panelGrafik) return
  const buka = panelGrafik.hidden
  panelGrafik.hidden = !buka
  tombolGrafik?.setAttribute('aria-expanded', String(buka))
})
kualitasGrafik?.addEventListener('change', () => {
  if (!resolusiGrafik || !bayanganGrafik) return
  if (kualitasGrafik.value === 'rendah') { resolusiGrafik.value = '0.75'; bayanganGrafik.checked = false }
  if (kualitasGrafik.value === 'sedang') { resolusiGrafik.value = '1'; bayanganGrafik.checked = true }
  if (kualitasGrafik.value === 'tinggi') { resolusiGrafik.value = '2'; bayanganGrafik.checked = true }
  terapkanPengaturanGrafik()
})
resolusiGrafik?.addEventListener('change', () => { if (kualitasGrafik) kualitasGrafik.value = 'kustom'; terapkanPengaturanGrafik() })
bayanganGrafik?.addEventListener('change', () => { if (kualitasGrafik) kualitasGrafik.value = 'kustom'; terapkanPengaturanGrafik() })
fpsGrafik?.addEventListener('change', terapkanPengaturanGrafik)
terapkanPengaturanGrafik()

const scene = new THREE.Scene()

const kamera = new THREE.PerspectiveCamera(
  64,
  window.innerWidth / window.innerHeight,
  0.5,
  1500,
)

const jam = new THREE.Clock()
const manajer = new THREE.LoadingManager()
manajer.onProgress = (_url, terMuuat, total) => {
  if (total > 1) {
    statusEl.textContent = `Memuat asetâ€¦ ${Math.round((terMuuat / total) * 100)}%`
  }
}

// View-dependent rendering untuk mengatur visibilitas berdasarkan kamera
const renderTampilan = new PengaturanRenderBergantungTampilan(kamera)

async function mulai(): Promise<void> {
  const dunia = await setupWorld(scene, renderer, manajer)
  renderer.shadowMap.enabled = bayanganGrafik?.checked ?? true

  const lintasan = buatLintasan(dunia.model)
  bersihkanRumputDiJalan(dunia.model, lintasan)
  // Sembunyikan semua pembatas/pagar/dinding/guardrail yang menempel di tepi jalan.
  sembunyikanPembatasTepiJalan(dunia.model)
  const tabrakan = buatTabrakan(dunia.model)
  gabungkanModelStatis(dunia.model)

  const mobil = await setupMobil(scene, lintasan, {
    renderer,
    manajer,
    tabrakan,
  })


  const km = lintasan.panjang / 1000
  statusTerjaga.textContent =
    `Jalur ${lintasan.panjang.toFixed(0)} m (${km.toFixed(2)} km) - ` +
    `lebar ${lintasan.lebar.toFixed(1)} m`

  let frame = 0
  let kmhTerakhir = -1
  renderer.setAnimationLoop(() => {
    const delta = Math.min(jam.getDelta(), 0.05)

    mobil.update(delta, kamera)
    dunia.perbaruiMatahari(mobil.posisi)

    // Update view-dependent rendering
    renderTampilan.perbarui()

    // View-dependent rendering dihapus agar tidak bentrok dengan culling

    frame++

    fpsMonitor.tick()

    if (elemenKecepatan) {
      const kmh = Math.round(Math.abs(mobil.kecepatan) * 3.6)
      if (kmh !== kmhTerakhir) {
        kmhTerakhir = kmh
        elemenKecepatan.textContent = String(kmh)
      }
    }

    renderer.render(scene, kamera)
  })
}

window.addEventListener('resize', () => {
  kamera.aspect = window.innerWidth / window.innerHeight
  kamera.updateProjectionMatrix()
  terapkanPixelRatio()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

mulai().catch((galat: unknown) => {
  const pesan = galat instanceof Error ? galat.message : String(galat)
  statusEl.textContent = `Gagal memulai game: ${pesan}`
  console.error(galat)
})

