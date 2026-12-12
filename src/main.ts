import './style.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { setupWorld } from './world.ts'
import { buatGarisJalur, buatLintasan } from './lintasan.ts'
import type { Lintasan } from './lintasan.ts'

const kanvas = document.querySelector<HTMLCanvasElement>('#game')
const status = document.querySelector<HTMLParagraphElement>('#status')
if (!kanvas || !status) throw new Error('Elemen #game / #status tidak ada di index.html')

const renderer = new THREE.WebGLRenderer({ canvas: kanvas, antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.18

const scene = new THREE.Scene()
const kamera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.2, 5000)

const kontrol = new OrbitControls(kamera, renderer.domElement)
kontrol.enableDamping = true
kontrol.dampingFactor = 0.08
kontrol.maxPolarAngle = Math.PI * 0.495
kontrol.minDistance = 5

const jam = new THREE.Clock()

async function mulai(): Promise<void> {
  const model = await setupWorld(scene, renderer)

  const lintasan = buatLintasan(model)
  scene.add(buatGarisJalur(lintasan))

  // Tempat pemasangan mobil nanti:
  //   const updateMobil = setupCar(scene, lintasan)   // dari './car.ts'
  //   lalu panggil updateMobil(dt, kamera) di dalam loop di bawah.

  aturKamera(model)
  tampilkanStatus(lintasan)

  renderer.setAnimationLoop(() => {
    jam.getDelta()
    kontrol.update()
    renderer.render(scene, kamera)
  })
}

function aturKamera(model: THREE.Object3D): void {
  const kotak = new THREE.Box3().setFromObject(model)
  const ukuran = kotak.getSize(new THREE.Vector3())
  const pusat = kotak.getCenter(new THREE.Vector3())
  const luas = Math.max(ukuran.x, ukuran.z)

  kamera.position.set(pusat.x + luas * 0.58, luas * 0.36, pusat.z + luas * 0.58)
  kontrol.target.copy(pusat)
  kontrol.maxDistance = luas * 3
  kontrol.update()
}

function tampilkanStatus(lintasan: Lintasan): void {
  const km = lintasan.panjang / 1000
  status!.textContent =
    `Jalur ${lintasan.panjang.toFixed(0)} m (${km.toFixed(2)} km) - ` +
    `lebar ${lintasan.lebar.toFixed(1)} m - ${lintasan.titik.length} titik`
}

window.addEventListener('resize', () => {
  kamera.aspect = window.innerWidth / window.innerHeight
  kamera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

mulai().catch((galat: unknown) => {
  const pesan = galat instanceof Error ? galat.message : String(galat)
  status!.textContent = `Gagal memuat lintasan: ${pesan}`
  console.error(galat)
})
