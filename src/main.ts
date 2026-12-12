import './style.css'
import * as THREE from 'three'
import { setupWorld } from './world.ts'
import { buatGarisJalur, buatLintasan } from './lintasan.ts'
import { setupMobil } from './mobil.ts'

const kanvas = document.querySelector<HTMLCanvasElement>('#game')
const status = document.querySelector<HTMLParagraphElement>('#status')

if (!kanvas || !status) {
  throw new Error('Elemen #game / #status tidak ada di index.html')
}

const renderer = new THREE.WebGLRenderer({
  canvas: kanvas,
  antialias: true,
})

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.18

const scene = new THREE.Scene()

const kamera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.1,
  5000,
)

const jam = new THREE.Clock()

async function mulai(): Promise<void> {
  // Memuat map dan ambience.
  const modelMap = await setupWorld(scene, renderer)

  // Membaca jalur dari model jalan.
  const lintasan = buatLintasan(modelMap)

  // Garis bantu untuk melihat jalur tengah jalan.
  scene.add(buatGarisJalur(lintasan))

  // Memuat mobil dan menyiapkan kontrol serta kamera.
  const mobil = await setupMobil(scene, lintasan)

  const km = lintasan.panjang / 1000
  status!.textContent =
    `Jalur ${lintasan.panjang.toFixed(0)} m (${km.toFixed(2)} km) - ` +
    `lebar ${lintasan.lebar.toFixed(1)} m`

  renderer.setAnimationLoop(() => {
    const delta = Math.min(jam.getDelta(), 0.05)

    // Perbarui posisi mobil dan kamera setiap frame.
    mobil.update(delta, kamera)

    renderer.render(scene, kamera)
  })
}

window.addEventListener('resize', () => {
  kamera.aspect = window.innerWidth / window.innerHeight
  kamera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

mulai().catch((galat: unknown) => {
  const pesan = galat instanceof Error ? galat.message : String(galat)
  status!.textContent = `Gagal memulai game: ${pesan}`
  console.error(galat)
})