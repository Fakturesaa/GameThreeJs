import './style.css'
import * as THREE from 'three'
import { gabungkanModelStatis, setupWorld, type Dunia } from './world.ts'
import { bersihkanRumputDiJalan, buatLintasan } from './lintasan.ts'
import { setupMobil } from './mobil.ts'
import { buatTabrakan } from './tabrakan.ts'
import { ManajerCulling } from './culling.ts'
import {
  PengaturanRenderBergantungTampilan,
  PENGATURAN_OPTIMASI_DEFAULT,
} from './optimasi.ts'

const kanvas = document.querySelector<HTMLCanvasElement>('#game')
const statusEl = document.querySelector<HTMLParagraphElement>('#status')
const elemenKecepatan = document.querySelector<HTMLSpanElement>('#kecepatan')
const tombolGrafis = document.querySelector<HTMLButtonElement>('#tombol-grafis')
const panelGrafis = document.querySelector<HTMLElement>('#panel-grafis')
const tombolTutupGrafis = document.querySelector<HTMLButtonElement>('#tutup-grafis')
const pilihanKualitas = document.querySelector<HTMLSelectElement>('#kualitas-grafis')
const pilihanBayangan = document.querySelector<HTMLInputElement>('#bayangan-grafis')
const pilihanJarak = document.querySelector<HTMLInputElement>('#jarak-grafis')
const nilaiJarak = document.querySelector<HTMLOutputElement>('#nilai-jarak-grafis')

if (!kanvas || !statusEl) {
  throw new Error('Elemen #game / #status tidak ada di index.html')
}
const statusTerjaga: HTMLParagraphElement = statusEl

let skalaResolusi = 1

const renderer = new THREE.WebGLRenderer({
  canvas: kanvas,
  antialias: true,
  powerPreference: 'high-performance',
})

function terapkanPixelRatio(): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * skalaResolusi, 2))
}

terapkanPixelRatio()
renderer.setSize(window.innerWidth, window.innerHeight)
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

  const lintasan = buatLintasan(dunia.model)
  bersihkanRumputDiJalan(dunia.model, lintasan)
  const tabrakan = buatTabrakan(dunia.model)
  gabungkanModelStatis(dunia.model)

  const mobil = await setupMobil(scene, lintasan, {
    renderer,
    manajer,
    tabrakan,
  })

  // Aktifkan frustum culling untuk semua objek dalam scene
  culling.aktifkanUntukSemua(scene)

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

    // View-dependent rendering setiap 3 frame untuk menghemat CPU
    if (frame % 3 === 0 && PENGATURAN_OPTIMASI_DEFAULT.viewDependent) {
      renderTampilan.terapkanKeSemua(scene)
    }

    // Terapkan culling setelah perubahan visibilitas agar jarak render tetap berlaku.
    culling.terapkan(scene)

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
  renderer.setSize(window.innerWidth, window.innerHeight)
})

mulai().catch((galat: unknown) => {
  const pesan = galat instanceof Error ? galat.message : String(galat)
  statusEl.textContent = `Gagal memulai game: ${pesan}`
  console.error(galat)
})
