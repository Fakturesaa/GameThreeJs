import { levelTerbuka, petaLevel, nomorLevel, tampilkanLevel } from './level.ts'
﻿import './style.css'
import './mobile.css'
import './garasi.css'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { gabungkanModelStatis, muatLintasan, setupWorld, type Peta } from './world.ts'
import { buatLintasan } from './lintasan.ts'
import { setupMobil } from './mobil.ts'
import { buatTabrakan } from './tabrakan.ts'
import { FPSMonitor } from './optimasi.ts'
import { susunJalur } from './jalur.ts'
import { pasangSesi } from './sesi.ts'
import type { Cuaca, Waktu } from './atmosfer.ts'

const kanvas = document.querySelector<HTMLCanvasElement>('#game')
const statusEl = document.querySelector<HTMLParagraphElement>('#status')

if (!kanvas || !statusEl) {
  throw new Error('Elemen #game / #status tidak ada di index.html')
}

const renderer = new THREE.WebGLRenderer({
  canvas: kanvas,
  antialias: true,
  powerPreference: 'high-performance',
})

const panelGrafik = document.querySelector<HTMLDialogElement>('#panel-grafik')!
const kualitasGrafik = document.querySelector<HTMLSelectElement>('#kualitas-grafik')
const resolusiGrafik = document.querySelector<HTMLSelectElement>('#resolusi-grafik')
const bayanganGrafik = document.querySelector<HTMLInputElement>('#bayangan-grafik')
const fpsGrafik = document.querySelector<HTMLInputElement>('#fps-grafik')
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

function terapkanPixelRatio(): void {
  faktorResolusi = Number(resolusiGrafik?.value ?? 1)
  const rasio = Math.min(window.devicePixelRatio * faktorResolusi, 2)
  renderer.setPixelRatio(rasio)
  komposer?.setPixelRatio(rasio)
}

terapkanPixelRatio()
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.16

// FPS monitor untuk mengukur hasil optimasi (posisi diatur lewat CSS).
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
  58,
  window.innerWidth / window.innerHeight,
  0.5,
  1500,
)

/* -------------------------------------------------------------------------- */
/*  Color grade + vignette khas replay drift                                   */
/* -------------------------------------------------------------------------- */

const SkorShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    waktu: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float waktu;
    varying vec2 vUv;

    float acak(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec3 warna = texture2D(tDiffuse, vUv).rgb;

      // Saturasi dan kontras ringan agar cat mobil dan aspal lebih hidup.
      float luma = dot(warna, vec3(0.2126, 0.7152, 0.0722));
      warna = mix(vec3(luma), warna, 1.17);
      warna = (warna - 0.5) * 1.05 + 0.5;

      // Shadow agak dingin, highlight hangat: look game balap seluler.
      vec3 dingin = vec3(0.945, 0.975, 1.045);
      vec3 hangat = vec3(1.035, 1.0, 0.955);
      warna *= mix(dingin, hangat, smoothstep(0.28, 0.86, luma));

      // Vignette halus.
      vec2 arah = (vUv - 0.5) * vec2(1.0, 0.9);
      float v = smoothstep(0.34, 0.83, length(arah));
      warna *= 1.0 - v * 0.27;

      // Grain sangat tipis supaya tidak terlihat seperti render polos.
      warna += (acak(vUv * 917.0 + waktu * 41.0) - 0.5) * 0.012;

      gl_FragColor = vec4(max(warna, 0.0), 1.0);
    }
  `,
}

const gradePass = new ShaderPass(SkorShader)

komposer = new EffectComposer(renderer)
komposer.addPass(new RenderPass(scene, kamera))
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.32,
  0.5,
  0.9,
)
komposer.addPass(bloomPass)
komposer.addPass(new OutputPass())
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
  kecepatan: document.querySelector<HTMLSpanElement>('#kecepatan'),
  gigi: document.querySelector<HTMLSpanElement>('#gigi'),
  barKecepatan: document.querySelector<HTMLElement>('#bar-kecepatan'),
  modeTeks: document.querySelector<HTMLSpanElement>('#mode-teks'),
  skorPanel: document.querySelector<HTMLDivElement>('#skor-panel'),
  transisi: document.querySelector<HTMLDivElement>('#transisi'),
  pemuatan: document.querySelector<HTMLDivElement>('#pemuatan'),
  // Speedometer elements
  speedometerNeedle: document.querySelector<HTMLElement>('#speedometer-needle'),
  speedometerReading: document.querySelector<HTMLElement>('#speedometer-reading'),
}

function updateSpeedometer(kmh: number): void {
  // Skala bergerak dari kiri bawah, melewati atas, lalu berakhir di kanan bawah.
  const maxSpeed = 240
  const clampedSpeed = Math.min(kmh, maxSpeed)
  const normalizedSpeed = clampedSpeed / maxSpeed
  const angle = 150 + (normalizedSpeed * 240)
  
  if (hud.speedometerNeedle) {
    // Smooth animation with easing
    const currentTransform = hud.speedometerNeedle.style.transform
    const currentAngle = currentTransform ? 
      parseInt(currentTransform.match(/rotate\(([-\d.]+)deg\)/)?.[1] || "150") : 150
    
    // Small easing for smoother movement
    const smoothedAngle = currentAngle + (angle - currentAngle) * 0.3
    hud.speedometerNeedle.style.transform = `rotate(${smoothedAngle}deg)`
  }
  
  if (hud.speedometerReading) {
    // Color change based on speed
    let color = "var(--teks)"
    if (kmh > 120) color = "var(--aksen-panas)"
    else if (kmh > 60) color = "var(--aksen)"
    
    hud.speedometerReading.innerHTML = `<span style="color: ${color}">${Math.round(kmh)}</span><small>km/h</small>`
  }
}

function formatSkor(nilai: number): string {
  return Math.round(nilai).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function perbaruiHud(
  data: Awaited<ReturnType<typeof setupMobil>>['drift'],
): void {
  const kmh = Math.round(data.kecepatan)
  const sudut = Math.round(data.sudut)

  // Update speedometer
  updateSpeedometer(kmh)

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
  if (hud.kecepatan) hud.kecepatan.textContent = String(kmh)
  if (hud.gigi) hud.gigi.textContent = String(data.gigi)
  if (hud.barKecepatan) {
    hud.barKecepatan.style.width = `${THREE.MathUtils.clamp((kmh / 180) * 100, 0, 100)}%`
  }
  if (hud.modeTeks) {
    hud.modeTeks.textContent = data.sinematik ? 'Cinematic Drift' : 'Manual Drive'
  }
  if (hud.transisi) hud.transisi.style.opacity = data.kegelapan.toFixed(3)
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
  function kondisiLintasan() {
    dunia.aturAtmosfer(waktuLintasan.value as Waktu, cuaca.value as Cuaca)
    // Di multiplayer cuaca bersifat lokal. Pertahankan grip yang sama untuk semua pemain.
    permukaan.basah = cuaca.value === 'hujan' && sesi.value !== 'daring'
  }
  for (const opsi of [waktuLintasan, cuaca, sesi]) opsi.addEventListener('change', kondisiLintasan)
  kondisiLintasan()
  renderer.shadowMap.enabled = bayanganGrafik?.checked ?? true

  const arena = siapkanPeta(dunia.model)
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
  let aktif = arena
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

  let kmhTerakhir = -1
  let sudutTerakhir = -1
  let skorTerakhir = -1
  let waktu = 0

  renderer.setAnimationLoop(() => {
    const delta = Math.min(jam.getDelta(), 0.05)
    waktu += delta

    pengendali.update(delta)
    aktif.tabrakan.perbarui(delta)
    dunia.perbarui(mobil.posisi, kamera, delta, faktorResolusi)

    const data = mobil.drift
    // Elemen teks hanya disentuh jika nilainya berubah agar layout stabil.
    const kmh = Math.round(data.kecepatan)
    const sudut = Math.round(data.sudut)
    const skor = Math.round(data.skor)
    if (kmh !== kmhTerakhir || sudut !== sudutTerakhir || skor !== skorTerakhir) {
      kmhTerakhir = kmh
      sudutTerakhir = sudut
      skorTerakhir = skor
      perbaruiHud(data)
    } else {
      // Nilai kombinsi dan status tetap diperbarui walau angka utama sama.
      if (hud.kombinasi) hud.kombinasi.textContent = `x${data.kombinasi.toFixed(1)}`
      if (hud.modeTeks) {
        hud.modeTeks.textContent = data.sinematik ? 'Cinematic Drift' : 'Manual Drive'
      }
      if (hud.transisi) hud.transisi.style.opacity = data.kegelapan.toFixed(3)
    }

    fpsMonitor.tick()
    pengendali.gambarHud()

    gradePass.uniforms.waktu.value = waktu
    // Saat garasi terbuka, garasi 3D menggambar ke kanvas yang sama dan
    // komposer game dilewati agar tidak menimpa hasil render garasi.
    if (!pengendali.gambarGarasi(delta)) komposer?.render(delta)
  })
}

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
