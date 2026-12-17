import * as THREE from 'three'
import { Penggabung, buatBahan, type BahanGarasi, type KotakTabrakan } from './garasiAset.ts'
import { pasangProperti } from './garasiProperti.ts'

/**
 * Lingkungan garasi 3D tertutup: lantai epoxy, dinding mural, rolling door,
 * rangka atap baja, lampu industri, platform putar, neon, poster, dan properti
 * bengkel. Semua geometri statis digabung per material.
 */

export interface BatasRuang {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  minY: number
  maxY: number
}

export interface LingkunganGarasi {
  grup: THREE.Group
  bahan: BahanGarasi
  collider: KotakTabrakan[]
  batas: BatasRuang
  pusatPlatform: THREE.Vector3
  perbarui: (waktu: number) => void
  dispose: () => void
}

export const UKURAN_GARASI = {
  setengahLebar: 10,
  setengahDalam: 8,
  tinggi: 6.2,
  radiusPlatform: 3.35,
  tinggiPlatform: 0.08,
} as const

/** Posisi bola lampu gantung (x, y, z); juga acuan penempatan SpotLight. */
export const LAMPU_GANTUNG: ReadonlyArray<readonly [number, number, number]> = [
  [-4.6, 4.62, 3.8],
  [4.6, 4.62, -3.8],
  [-4.6, 4.62, -3.8],
  [4.6, 4.62, 3.8],
  [-5.8, 4.62, 0],
  [5.8, 4.62, 0],
]

const H = UKURAN_GARASI.tinggi
const W = UKURAN_GARASI.setengahLebar
const D = UKURAN_GARASI.setengahDalam

export function buatLingkunganGarasi(aniso: number): LingkunganGarasi {
  const bahan = buatBahan(aniso)
  const grup = new THREE.Group()
  grup.name = 'LingkunganGarasi'
  const p = new Penggabung()
  const collider: KotakTabrakan[] = []

  /* ----------------------------- Cangkang ruang ---------------------------- */
  // Lantai epoxy.
  p.bidang(bahan.lantai, W * 2, D * 2, [0, 0, 0], [-Math.PI / 2, 0, 0])
  // Dinding.
  p.bidang(bahan.dinding.kiri, D * 2, H, [-W, H / 2, 0], [0, Math.PI / 2, 0])
  p.bidang(bahan.dinding.kanan, D * 2, H, [W, H / 2, 0], [0, -Math.PI / 2, 0])
  p.bidang(bahan.dinding.depan, W * 2, H, [0, H / 2, D], [0, Math.PI, 0])
  const panelSampingLebar = W - 2.85
  p.bidang(bahan.dinding['belakang-kiri'], panelSampingLebar, H, [-W + panelSampingLebar / 2, H / 2, -D], [0, 0, 0])
  p.bidang(bahan.dinding['belakang-kanan'], panelSampingLebar, H, [W - panelSampingLebar / 2, H / 2, -D], [0, 0, 0])
  // Bagian atas rolling door: panel gelap + papan nama "SERVICE BAY".
  p.bidang(bahan.bajaGelap, 5.7, 2.25, [0, 5.075, -D + 0.01], [0, 0, 0])
  p.bidang(bahan.dinding['belakang-atas'], 5.7, 1.45, [0, 5.25, -D + 0.03], [0, 0, 0])

  // Dado beton di bawah mural (setinggi 0.85m).
  const tinggiDado = 0.85
  p.bidang(bahan.dado, D * 2, tinggiDado, [-W + 0.012, tinggiDado / 2, 0], [0, Math.PI / 2, 0])
  p.bidang(bahan.dado, D * 2, tinggiDado, [W - 0.012, tinggiDado / 2, 0], [0, -Math.PI / 2, 0])
  p.bidang(bahan.dado, W * 2, tinggiDado, [0, tinggiDado / 2, D - 0.012], [0, Math.PI, 0])
  p.bidang(bahan.dado, panelSampingLebar, tinggiDado, [-W + panelSampingLebar / 2, tinggiDado / 2, -D + 0.012], [0, 0, 0])
  p.bidang(bahan.dado, panelSampingLebar, tinggiDado, [W - panelSampingLebar / 2, tinggiDado / 2, -D + 0.012], [0, 0, 0])

  // Plint baja keliling.
  p.kotak(bahan.bajaGelap, [0.08, 0.14, D * 2], [-W + 0.05, 0.07, 0])
  p.kotak(bahan.bajaGelap, [0.08, 0.14, D * 2], [W - 0.05, 0.07, 0])
  p.kotak(bahan.bajaGelap, [W * 2, 0.14, 0.08], [0, 0.07, D - 0.05])
  for (const sisi of [-1, 1]) {
    p.kotak(bahan.bajaGelap, [panelSampingLebar, 0.14, 0.08], [sisi * (W - panelSampingLebar / 2), 0.07, -D + 0.05])
  }

  /* ------------------------------ Rolling door ----------------------------- */
  const pintuLebar = 5.4
  const pintuTinggi = 3.9
  p.bidang(bahan.pintu, pintuLebar, pintuTinggi, [0, pintuTinggi / 2, -D + 0.06], [0, 0, 0])
  // Rel samping + karet pengarah.
  for (const s of [-1, 1]) {
    p.kotak(bahan.kuning, [0.22, pintuTinggi + 0.2, 0.28], [s * (pintuLebar / 2 + 0.11), pintuTinggi / 2 + 0.05, -D + 0.16])
    p.kotak(bahan.karet, [0.06, pintuTinggi, 0.07], [s * (pintuLebar / 2 - 0.02), pintuTinggi / 2, -D + 0.1])
    p.kotak(bahan.bajaGelap, [0.34, 0.24, 0.36], [s * (pintuLebar / 2 + 0.11), 0.12, -D + 0.17])
  }
  // Lintel + rumah roller di atas pintu.
  p.kotak(bahan.baja, [6.1, 0.22, 0.34], [0, 3.98, -D + 0.19])
  p.kotak(bahan.baja, [6.05, 0.42, 0.46], [0, 4.32, -D + 0.32])
  p.silinder(bahan.bajaGelap, 0.2, 0.2, 5.85, 20, [0, 4.32, -D + 0.34], [0, 0, Math.PI / 2])
  // Palang pegangan bawah.
  p.kotak(bahan.bajaGelap, [1.3, 0.05, 0.08], [0, 0.5, -D + 0.12])

  /* ------------------------------- Struktur -------------------------------- */
  // Kolom baja di dinding samping dan sudut.
  const kolomZ = [-6, -2, 2, 6]
  for (const s of [-1, 1]) {
    for (const z of kolomZ) {
      kolom(p, bahan, s * (W - 0.22), z)
    }
    kolom(p, bahan, s * (W - 0.22), -D + 0.22)
    kolom(p, bahan, s * (W - 0.22), D - 0.22)
  }
  // Balok ring atas keliling.
  p.kotak(bahan.baja, [0.2, 0.32, D * 2], [-W + 0.12, 5.6, 0])
  p.kotak(bahan.baja, [0.2, 0.32, D * 2], [W - 0.12, 5.6, 0])
  p.kotak(bahan.baja, [W * 2, 0.32, 0.2], [0, 5.6, D - 0.12])
  for (const s of [-1, 1]) {
    p.kotak(bahan.baja, [panelSampingLebar, 0.3, 0.2], [s * (W - panelSampingLebar / 2), 5.6, -D + 0.12])
  }
  // Rangka atap: portal melintang + purlin memanjang.
  for (const z of [-6, -2, 2, 6]) {
    p.kotak(bahan.baja, [W * 2, 0.26, 0.16], [0, 5.95, z])
    for (const s of [-1, 1]) {
      p.kotak(bahan.baja, [1.1, 0.09, 0.1], [s * 9.15, 5.62, z], [0, 0, s * Math.PI / 4])
    }
  }
  for (let x = -9; x <= 9; x += 1.8) {
    p.kotak(bahan.bajaGelap, [0.08, 0.14, D * 2], [x, 6.12, 0])
  }
  // Penutup atap bergelombang.
  p.bidang(bahan.atap, W * 2 + 0.4, D * 2 + 0.4, [0, 6.24, 0], [Math.PI / 2, 0, 0])

  /* --------------------------- Lampu & pencahayaan ------------------------- */
  const kabelLampu = 1.28
  LAMPU_GANTUNG.forEach(([x, y, z]) => {
    p.silinder(bahan.karet, 0.016, 0.016, kabelLampu, 8, [x, y + 0.34 + kabelLampu / 2, z])
    p.silinder(bahan.bajaGelap, 0.08, 0.08, 0.04, 12, [x, H - 0.04, z])
    p.silinder(bahan.bajaGelap, 0.07, 0.36, 0.3, 24, [x, y + 0.23, z])
    p.silinder(bahan.baja, 0.38, 0.38, 0.03, 24, [x, y + 0.38, z])
    p.bola(bahan.lampu, 0.085, [x, y, z], 16)
  })

  // Strip LED di bawah rangka atap.
  for (const x of [-4.8, 4.8]) {
    for (const z of [-5, 0, 5]) {
      p.kotak(bahan.bajaGelap, [3.3, 0.09, 0.24], [x, 5.82, z])
      p.kotak(bahan.led, [3.1, 0.035, 0.15], [x, 5.758, z])
    }
  }

  /* ----------------------------- Neon & poster ----------------------------- */
  // Neon kiri "DRIFT ARENA".
  p.kotak(bahan.bajaGelap, [0.05, 1.24, 4.46], [-9.95, 4.4, -0.4])
  p.bidang(bahan.neon[0], 4.2, 1.05, [-9.915, 4.4, -0.4], [0, Math.PI / 2, 0])
  // Neon kanan "TURBO".
  p.kotak(bahan.bajaGelap, [0.05, 1.0, 3.42], [9.95, 4.45, 0.9])
  p.bidang(bahan.neon[1], 3.2, 0.8, [9.915, 4.45, 0.9], [0, -Math.PI / 2, 0])
  // Neon depan "OPEN 24H".
  p.kotak(bahan.bajaGelap, [3.0, 0.88, 0.05], [6.8, 5.05, 7.95])
  p.bidang(bahan.neon[2], 2.8, 0.7, [6.8, 5.05, 7.915], [0, Math.PI, 0])

  const posterPasang = (
    indeks: number, lebar: number, tinggi: number,
    pos: readonly [number, number, number], rot: readonly [number, number, number],
    bingkai: readonly [number, number, number], posBingkai: readonly [number, number, number],
  ) => {
    p.kotak(bahan.bajaGelap, bingkai, posBingkai)
    p.bidang(bahan.poster[indeks], lebar, tinggi, pos, rot)
  }
  posterPasang(0, 0.82, 1.08, [-9.915, 2.75, 6.5], [0, Math.PI / 2, 0], [0.04, 1.18, 0.92], [-9.945, 2.75, 6.5])
  posterPasang(5, 0.7, 0.95, [-9.915, 2.68, 5.28], [0, Math.PI / 2, 0], [0.04, 1.05, 0.8], [-9.945, 2.68, 5.28])
  posterPasang(2, 0.82, 1.08, [9.915, 2.8, 6.4], [0, -Math.PI / 2, 0], [0.04, 1.18, 0.92], [9.945, 2.8, 6.4])
  posterPasang(3, 0.78, 1.04, [9.915, 2.76, 5.2], [0, -Math.PI / 2, 0], [0.04, 1.14, 0.88], [9.945, 2.76, 5.2])
  posterPasang(4, 0.8, 1.06, [8.95, 4.55, -7.915], [0, 0, 0], [0.9, 1.16, 0.04], [8.95, 4.55, -7.945])

  /* -------------------------------- Properti ------------------------------- */
  pasangProperti(p, bahan, collider)

  // Platform putar di tengah ruangan.
  p.gabung(grup)

  const platform = buatPlatform(bahan)
  grup.add(platform)

  /* ------------------------------ Pembaruan -------------------------------- */
  const neonDasar = 1.8
  function perbarui(waktu: number): void {
    // Nyala neon "OPEN 24H" berkedip lembut sesekali, neon lain stabil.
    const kedip = Math.sin(waktu * 41.7) * Math.sin(waktu * 17.3) * Math.sin(waktu * 3.7)
    const nyala = kedip > 0.8 ? 0.28 : 1
    bahan.neon[2].color.setRGB(neonDasar * nyala, neonDasar * nyala, neonDasar * nyala)
    const denyut = 0.97 + Math.sin(waktu * 1.6) * 0.035
    bahan.neon[0].color.setRGB(neonDasar * denyut, neonDasar * denyut, neonDasar * denyut)
    bahan.neon[1].color.setRGB(neonDasar * (1.94 - denyut), neonDasar * (1.94 - denyut), neonDasar * (1.94 - denyut))
  }

  function dispose(): void {
    const materials = new Set<THREE.Material>()
    grup.traverse((objek) => {
      if (!(objek instanceof THREE.Mesh)) return
      objek.geometry.dispose()
      for (const mat of Array.isArray(objek.material) ? objek.material : [objek.material]) materials.add(mat)
    })
    for (const mat of materials) mat.dispose()
    for (const tex of bahan.tekstur) tex.dispose()
  }

  return {
    grup,
    bahan,
    collider,
    batas: { minX: -9.25, maxX: 9.25, minZ: -7.2, maxZ: 7.2, minY: 0.42, maxY: 5.72 },
    pusatPlatform: new THREE.Vector3(0, UKURAN_GARASI.tinggiPlatform, 0),
    perbarui,
    dispose,
  }
}

function kolom(p: Penggabung, bahan: BahanGarasi, x: number, z: number): void {
  p.kotak(bahan.baja, [0.36, H, 0.4], [x, H / 2, z])
  p.kotak(bahan.bajaGelap, [0.56, 0.14, 0.6], [x, 0.07, z])
  p.kotak(bahan.bajaGelap, [0.5, 0.1, 0.54], [x, H - 0.05, z])
  // Flens I-beam yang menonjol sedikit.
  p.kotak(bahan.baja, [0.06, H, 0.46], [x, H / 2, z])
  p.kotak(bahan.baja, [0.42, H, 0.06], [x, H / 2, z])
}

function buatPlatform(bahan: BahanGarasi): THREE.Mesh {
  const { radiusPlatform, tinggiPlatform } = UKURAN_GARASI
  const geometri = new THREE.CylinderGeometry(radiusPlatform, radiusPlatform + 0.06, tinggiPlatform, 72, 1, false)
  const sisi = new THREE.MeshStandardMaterial({
    color: 0x1a2028, roughness: 0.42, metalness: 0.86, envMapIntensity: 0.9,
  })
  const mesh = new THREE.Mesh(geometri, [sisi, bahan.platformAtas, bahan.bajaGelap])
  mesh.name = 'PlatformPutar'
  mesh.position.y = tinggiPlatform / 2
  mesh.receiveShadow = true
  mesh.castShadow = false

  const cincinMat = new THREE.MeshStandardMaterial({
    color: 0x0a2b33, emissive: 0x2ec4f0, emissiveIntensity: 1.7, roughness: 0.4, metalness: 0.2,
  })
  const cincin = new THREE.Mesh(new THREE.TorusGeometry(radiusPlatform + 0.008, 0.02, 8, 108), cincinMat)
  cincin.rotation.x = Math.PI / 2
  cincin.position.y = tinggiPlatform / 2 + 0.012
  cincin.name = 'CincinPlatform'
  mesh.add(cincin)
  return mesh
}
