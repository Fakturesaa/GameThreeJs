import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  teksturAtap, teksturDado, teksturDinding, teksturLantai, teksturNeon, teksturPegboard,
  teksturPintu, teksturPlatform, teksturPoster, teksturHazard, type JenisDinding,
} from './garasiTekstur.ts'

/**
 * Aset dasar garasi 3D: penggabung geometri statis (agar draw call rendah)
 * dan kumpulan material PBR + tekstur prosedural.
 */

export interface KotakTabrakan {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
}

export type Posisi3 = readonly [number, number, number]
export type Rotasi3 = readonly [number, number, number]

/** Pengumpul geometri statis yang digabung per material. */
export class Penggabung {
  private peta = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private dummy = new THREE.Object3D()

  private masukkan(geo: THREE.BufferGeometry, mat: THREE.Material, pos: Posisi3, rot?: Rotasi3, skala?: Posisi3): void {
    this.dummy.position.set(pos[0], pos[1], pos[2])
    this.dummy.rotation.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0)
    this.dummy.scale.set(skala?.[0] ?? 1, skala?.[1] ?? 1, skala?.[2] ?? 1)
    this.dummy.updateMatrix()
    geo.applyMatrix4(this.dummy.matrix)
    for (const nama of Object.keys(geo.attributes)) {
      if (nama !== 'position' && nama !== 'normal' && nama !== 'uv') geo.deleteAttribute(nama)
    }
    const daftar = this.peta.get(mat)
    if (daftar) daftar.push(geo)
    else this.peta.set(mat, [geo])
  }

  kotak(mat: THREE.Material, ukuran: Posisi3, pos: Posisi3, rot?: Rotasi3): void {
    this.masukkan(new THREE.BoxGeometry(ukuran[0], ukuran[1], ukuran[2]), mat, pos, rot)
  }

  silinder(
    mat: THREE.Material, rAtas: number, rBawah: number, tinggi: number, segmen: number,
    pos: Posisi3, rot?: Rotasi3,
  ): void {
    this.masukkan(new THREE.CylinderGeometry(rAtas, rBawah, tinggi, segmen), mat, pos, rot)
  }

  torus(
    mat: THREE.Material, radius: number, tube: number, segRad: number, segTube: number,
    pos: Posisi3, rot?: Rotasi3,
  ): void {
    this.masukkan(new THREE.TorusGeometry(radius, tube, segRad, segTube), mat, pos, rot)
  }

  kerucut(mat: THREE.Material, radius: number, tinggi: number, segmen: number, pos: Posisi3, rot?: Rotasi3): void {
    this.masukkan(new THREE.ConeGeometry(radius, tinggi, segmen), mat, pos, rot)
  }

  bola(mat: THREE.Material, radius: number, pos: Posisi3, segmen = 16): void {
    this.masukkan(new THREE.SphereGeometry(radius, segmen, Math.max(8, Math.round(segmen * 0.6))), mat, pos)
  }

  bidang(mat: THREE.Material, lebar: number, tinggi: number, pos: Posisi3, rot?: Rotasi3): void {
    this.masukkan(new THREE.PlaneGeometry(lebar, tinggi), mat, pos, rot)
  }

  /** Gabungkan semua geometri yang terkumpul menjadi satu mesh per material. */
  gabung(grup: THREE.Object3D, opsi: { bayangan?: boolean; terima?: boolean } = {}): void {
    const bayangan = opsi.bayangan ?? true
    const terima = opsi.terima ?? true
    for (const [mat, daftar] of this.peta) {
      const tergabung = daftar.length === 1 ? daftar[0] : mergeGeometries(daftar, false)
      if (daftar.length > 1) for (const g of daftar) g.dispose()
      if (!tergabung) continue
      const mesh = new THREE.Mesh(tergabung, mat)
      mesh.castShadow = bayangan && !mat.transparent
      mesh.receiveShadow = terima && !mat.transparent
      grup.add(mesh)
    }
    this.peta.clear()
  }
}

export interface BahanGarasi {
  lantai: THREE.MeshStandardMaterial
  dinding: Record<JenisDinding, THREE.MeshStandardMaterial>
  dado: THREE.MeshStandardMaterial
  atap: THREE.MeshStandardMaterial
  pintu: THREE.MeshStandardMaterial
  platformAtas: THREE.MeshStandardMaterial
  baja: THREE.MeshStandardMaterial
  bajaGelap: THREE.MeshStandardMaterial
  bajaTerang: THREE.MeshStandardMaterial
  kuning: THREE.MeshStandardMaterial
  hazard: THREE.MeshStandardMaterial
  karet: THREE.MeshStandardMaterial
  merah: THREE.MeshStandardMaterial
  merahGelap: THREE.MeshStandardMaterial
  biru: THREE.MeshStandardMaterial
  oranye: THREE.MeshStandardMaterial
  hijau: THREE.MeshStandardMaterial
  putih: THREE.MeshStandardMaterial
  kayu: THREE.MeshStandardMaterial
  tembaga: THREE.MeshStandardMaterial
  kardus: THREE.MeshStandardMaterial
  lampu: THREE.MeshStandardMaterial
  led: THREE.MeshStandardMaterial
  neon: THREE.MeshBasicMaterial[]
  poster: THREE.MeshStandardMaterial[]
  pegboard: THREE.MeshStandardMaterial
  tekstur: THREE.Texture[]
}

function std(
  opsi: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(opsi)
  return m
}

export function buatBahan(aniso: number): BahanGarasi {
  const lantaiT = teksturLantai(aniso)
  const dindingT: Record<JenisDinding, THREE.CanvasTexture> = {
    kiri: teksturDinding('kiri', aniso),
    kanan: teksturDinding('kanan', aniso),
    depan: teksturDinding('depan', aniso),
    'belakang-kiri': teksturDinding('belakang-kiri', aniso),
    'belakang-kanan': teksturDinding('belakang-kanan', aniso),
    'belakang-atas': teksturDinding('belakang-atas', aniso),
  }
  const dadoT = teksturDado(aniso)
  dadoT.repeat.set(7, 1)
  const pintuT = teksturPintu(aniso)
  const atapT = teksturAtap(aniso)
  atapT.repeat.set(4, 3)
  const platformT = teksturPlatform(aniso)
  const hazardT = teksturHazard(aniso)
  hazardT.repeat.set(3, 1)
  const pegboardT = teksturPegboard(aniso)
  const neonA = teksturNeon('DRIFT ARENA', '#3fd8ff', aniso)
  const neonB = teksturNeon('TURBO', '#ff6a2a', aniso)
  const neonC = teksturNeon('OPEN 24H', '#ff3fa4', aniso)
  const posterT = teksturPoster(aniso)

  const dinding = Object.fromEntries(
    (Object.keys(dindingT) as JenisDinding[]).map((jenis) => [
      jenis,
      std({ map: dindingT[jenis], roughness: 0.93, metalness: 0.02, envMapIntensity: 0.35 }),
    ]),
  ) as Record<JenisDinding, THREE.MeshStandardMaterial>

  const neon = [neonA, neonB, neonC].map((peta) => new THREE.MeshBasicMaterial({
    map: peta,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    color: new THREE.Color(1.8, 1.8, 1.8),
  }))

  const poster = posterT.map((peta) => std({
    map: peta,
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.4,
  }))

  const baja = std({ color: 0x252c36, roughness: 0.5, metalness: 0.82, envMapIntensity: 0.85 })
  const bahan: BahanGarasi = {
    lantai: std({
      map: lantaiT.peta,
      roughnessMap: lantaiT.kekasaran,
      bumpMap: lantaiT.tonjolan,
      bumpScale: 2.2,
      roughness: 1,
      metalness: 0.12,
      envMapIntensity: 0.75,
    }),
    dinding,
    dado: std({ map: dadoT, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.3 }),
    atap: std({ map: atapT, roughness: 0.82, metalness: 0.32, envMapIntensity: 0.35, side: THREE.DoubleSide }),
    pintu: std({
      map: pintuT.peta,
      bumpMap: pintuT.tonjolan,
      bumpScale: 1.6,
      roughness: 0.55,
      metalness: 0.62,
      envMapIntensity: 0.8,
    }),
    platformAtas: std({
      map: platformT.peta,
      roughnessMap: platformT.kekasaran,
      roughness: 1,
      metalness: 0.62,
      envMapIntensity: 1.05,
    }),
    baja,
    bajaGelap: std({ color: 0x13171d, roughness: 0.58, metalness: 0.72, envMapIntensity: 0.7 }),
    bajaTerang: std({ color: 0x9aa4b0, roughness: 0.28, metalness: 0.95, envMapIntensity: 1.15 }),
    kuning: std({ color: 0xd99a1a, roughness: 0.48, metalness: 0.35, envMapIntensity: 0.6 }),
    hazard: std({ map: hazardT, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.5 }),
    karet: std({ color: 0x101216, roughness: 0.94, metalness: 0.02, envMapIntensity: 0.25 }),
    merah: std({ color: 0xa8221b, roughness: 0.42, metalness: 0.32, envMapIntensity: 0.75 }),
    merahGelap: std({ color: 0x6e1712, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.6 }),
    biru: std({ color: 0x1c5ba3, roughness: 0.45, metalness: 0.38, envMapIntensity: 0.75 }),
    oranye: std({ color: 0xd9531c, roughness: 0.55, metalness: 0.12, envMapIntensity: 0.5 }),
    hijau: std({ color: 0x276b45, roughness: 0.5, metalness: 0.28, envMapIntensity: 0.6 }),
    putih: std({ color: 0xd2d7dd, roughness: 0.5, metalness: 0.12, envMapIntensity: 0.55 }),
    kayu: std({ color: 0x6d4a2c, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.3 }),
    tembaga: std({ color: 0xb06a3a, roughness: 0.36, metalness: 0.92, envMapIntensity: 1.0 }),
    kardus: std({ color: 0x9a7b52, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.25 }),
    lampu: std({
      color: 0xfff3da, emissive: 0xffd9a0, emissiveIntensity: 7.5, roughness: 0.4, metalness: 0.0,
    }),
    led: std({
      color: 0xf4f8ff, emissive: 0xdfeeff, emissiveIntensity: 4.2, roughness: 0.4, metalness: 0.0,
    }),
    neon,
    poster,
    pegboard: std({ map: pegboardT, roughness: 0.85, metalness: 0.18, envMapIntensity: 0.4 }),
    tekstur: [
      lantaiT.peta, lantaiT.kekasaran, lantaiT.tonjolan, ...Object.values(dindingT), dadoT,
      pintuT.peta, pintuT.tonjolan, atapT, platformT.peta, platformT.kekasaran, hazardT,
      pegboardT, neonA, neonB, neonC, ...posterT,
    ],
  }
  return bahan
}
