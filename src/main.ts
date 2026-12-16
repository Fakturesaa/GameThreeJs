import './style.css'
import * as THREE from 'three'
import { gabungkanModelStatis, setupWorld } from './world.ts'
import { buatLintasan } from './lintasan.ts'
import { setupMobil } from './mobil.ts'
import { buatTabrakan } from './tabrakan.ts'
import { ManajerCulling } from './culling.ts'
import {
  PengaturanRenderBergantungTampilan,
  PENGATURAN_OPTIMASI_DEFAULT,
} from './optimasi.ts'
import { PengelolaPengaturanGrafik } from './pengaturan-grafik.ts'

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
  pengaturanGrafik.terapkanResolusi()
}

const pengaturanGrafik = new PengelolaPengaturanGrafik(renderer)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05

const scene = new THREE.Scene()

const kamera = new THREE.PerspectiveCamera(
  64,
  window.innerWidth / window.innerHeight,
  0.5,
  2500,
)

const jam = new THREE.Clock()
const manajer = new THREE.LoadingManager()
manajer.onProgress = (_url, terMuuat, total) => {
  if (total > 1) {
    statusEl.textContent = `Memuat aset… ${Math.round((terMuuat / total) * 100)}%`
  }
}

// Manajer culling untuk mengoptimalkan render
const culling = new ManajerCulling(kamera, { jarakMaks: 800 })

// View-dependent rendering untuk mengatur visibilitas berdasarkan kamera
const renderTampilan = new PengaturanRenderBergantungTampilan(kamera)

async function mulai(): Promise<void> {
  const dunia = await setupWorld(scene, renderer, manajer)
  pengaturanGrafik.hubungkanDunia(scene)

  const lintasan = buatLintasan(dunia.model)
  const tabrakan = buatTabrakan(dunia.model)
  gabungkanModelStatis(dunia.model)

  const mobil = await setupMobil(scene, lintasan, {
    renderer,
    manajer,
    tabrakan,
  })

  // Aktifkan frustum culling untuk semua objek dalam scene
  culling.aktifkanUntukSemua(scene)

  statusTerjaga.textContent =
    `Arena drift ${dunia.ukuranArena} × ${dunia.ukuranArena} m - lapangan aspal persegi`

  let frame = 0
  let kmhTerakhir = -1
  renderer.setAnimationLoop(() => {
    const delta = Math.min(jam.getDelta(), 0.05)

    mobil.update(delta, kamera)
    tabrakan.perbarui(delta)
    dunia.perbaruiMatahari(mobil.posisi)

    // Update view-dependent rendering
    renderTampilan.perbarui()

    // Terapkan culling sebelum render
    culling.terapkan(scene)

    // View-dependent rendering setiap 3 frame untuk menghemat CPU
    if (frame % 3 === 0 && PENGATURAN_OPTIMASI_DEFAULT.viewDependent) {
      renderTampilan.terapkanKeSemua(scene)
    }

    frame++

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
})

mulai().catch((galat: unknown) => {
  const pesan = galat instanceof Error ? galat.message : String(galat)
  statusEl.textContent = `Gagal memulai game: ${pesan}`
  console.error(galat)
})
