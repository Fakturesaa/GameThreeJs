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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
}

terapkanPixelRatio()
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05

// FPS monitor untuk mengukur hasil optimasi
const fpsMonitor = new FPSMonitor({ posisikan: 'kanan-atas' })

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

