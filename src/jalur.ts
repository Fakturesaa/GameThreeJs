import type { Lintasan } from './lintasan.ts'
import * as THREE from 'three'
import { cariPermukaanJalan } from './lintasan.ts'

export interface TitikJalur {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  jarak: number
}

export interface HasilJalur {
  titik: TitikJalur[]
  tertutup: boolean
  panjang: number
}

export interface Gerbang {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  setengah: number
}

function kotakJalan(lintasan: Lintasan): { minX: number; maxX: number; minZ: number; maxZ: number } {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const t of lintasan.segitiga) {
    minX = Math.min(minX, t.minX)
    maxX = Math.max(maxX, t.maxX)
    minZ = Math.min(minZ, t.minZ)
    maxZ = Math.max(maxZ, t.maxZ)
  }
  return { minX, maxX, minZ, maxZ }
}

function arenaTerbuka(lintasan: Lintasan): boolean {
  const p = lintasan.posisiAwal
  const d = lintasan.arahAwal
  const panjang = Math.hypot(d.x, d.z) || 1
  const px = -d.z / panjang
  const pz = d.x / panjang
  let kiri = 0
  let kanan = 0
  for (let s = 1; s <= 18; s++) {
    if (cariPermukaanJalan(lintasan, p.x + px * s, p.z + pz * s, 0)) kiri = s
    else break
  }
  for (let s = 1; s <= 18; s++) {
    if (cariPermukaanJalan(lintasan, p.x - px * s, p.z - pz * s, 0)) kanan = s
    else break
  }
  return kiri >= 16 && kanan >= 16
}

function jejakPersegi(lintasan: Lintasan): HasilJalur {
  const kotak = kotakJalan(lintasan)
  const lebar = kotak.maxX - kotak.minX
  const dalam = kotak.maxZ - kotak.minZ
  const x0 = kotak.minX + lebar * 0.22
  const x1 = kotak.maxX - lebar * 0.22
  const z0 = kotak.minZ + dalam * 0.22
  const z1 = kotak.maxZ - dalam * 0.22
  const sisi: Array<[number, number, number, number]> = [
    [x0, z0, x1, z0],
    [x1, z0, x1, z1],
    [x1, z1, x0, z1],
    [x0, z1, x0, z0],
  ]
  const titik: TitikJalur[] = []
  let jarak = 0
  for (const [ax, az, bx, bz] of sisi) {
    const panjang = Math.hypot(bx - ax, bz - az)
    const n = Math.max(1, Math.round(panjang / 14))
    for (let i = 0; i < n; i++) {
      const t = i / n
      const x = ax + (bx - ax) * t
      const z = az + (bz - az) * t
      const permukaan = cariPermukaanJalan(lintasan, x, z, 8) ?? {
        x, z, tinggi: lintasan.tinggi, jarak: 0,
      }
      const dx = (bx - ax) / (panjang || 1)
      const dz = (bz - az) / (panjang || 1)
      jarak += panjang / n
      titik.push({ x: permukaan.x, y: permukaan.tinggi, z: permukaan.z, dx, dz, jarak })
    }
  }
  return { titik, tertutup: titik.length > 8, panjang: jarak }
}

export function susunJalur(lintasan: Lintasan, model?: THREE.Group): HasilJalur {
  const aspal = model?.getObjectByName('Main_Asphalt')
  if (aspal instanceof THREE.Mesh) {
    const { position, uv } = aspal.geometry.attributes
    const baris = new Map<number, Map<number, THREE.Vector3>>()
    for (let i = 0; i < position.count; i++) {
      const idx = Math.round(uv.getX(i) * 7)
      if (!baris.has(idx)) baris.set(idx, new Map())
      baris.get(idx)!.set(uv.getY(i), new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(aspal.matrixWorld))
    }
    const pusat = [...baris.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => {
      const tepi = [...row.values()]
      return tepi[0].clone().lerp(tepi[tepi.length - 1], 0.5)
    })
    if (pusat.length > 8) {
      if (pusat[0].distanceTo(pusat[pusat.length - 1]) < 0.1) pusat.pop()
      const mulai = pusat.reduce((best, p, i) => p.distanceToSquared(lintasan.posisiAwal) < pusat[best].distanceToSquared(lintasan.posisiAwal) ? i : best, 0)
      const urut = [...pusat.slice(mulai), ...pusat.slice(0, mulai)]
      let panjang = 0
      const titik = urut.map((p, i) => {
        const b = urut[(i + 1) % urut.length]
        const d = b.clone().sub(p).normalize()
        const jarak = panjang
        panjang += p.distanceTo(b)
        return { x: p.x, y: p.y, z: p.z, dx: d.x, dz: d.z, jarak }
      })
      return { titik, tertutup: true, panjang }
    }
  }
  if (arenaTerbuka(lintasan)) return jejakPersegi(lintasan)

  let x = lintasan.posisiAwal.x
  let z = lintasan.posisiAwal.z
  let dx = lintasan.arahAwal.x
  let dz = lintasan.arahAwal.z
  const n0 = Math.hypot(dx, dz) || 1
  dx /= n0
  dz /= n0
  const titik: TitikJalur[] = []
  let jarak = 0
  const langkah = 10
  const batas = Math.min(900, Math.ceil((lintasan.panjang || 700) / langkah) + 40)
  let tertutup = false

  for (let i = 0; i < batas; i++) {
    const px = -dz
    const pz = dx
    let kiri = 0
    let kanan = 0
    for (let s = 1; s <= 12; s++) {
      if (cariPermukaanJalan(lintasan, x + px * s, z + pz * s, 0)) kiri = s
      else break
    }
    for (let s = 1; s <= 12; s++) {
      if (cariPermukaanJalan(lintasan, x - px * s, z - pz * s, 0)) kanan = s
      else break
    }
    x += px * (kiri - kanan) * 0.5
    z += pz * (kiri - kanan) * 0.5
    const permukaan = cariPermukaanJalan(lintasan, x, z, 2.4)
    if (!permukaan) break
    x = permukaan.x
    z = permukaan.z

    if (titik.length > 24) {
      const sx = x - titik[0].x
      const sz = z - titik[0].z
      if (sx * sx + sz * sz < 18 * 18 && jarak > 140) {
        tertutup = true
        break
      }
    }

    let ketemu = false
    let lx = x
    let lz = z
    for (const sudut of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8]) {
      const c = Math.cos(sudut)
      const s = Math.sin(sudut)
      const ax = dx * c - dz * s
      const az = dx * s + dz * c
      const q = cariPermukaanJalan(lintasan, x + ax * 16, z + az * 16, 3)
      if (q && q.jarak < 3.2) {
        lx = q.x
        lz = q.z
        ketemu = true
        break
      }
    }
    if (!ketemu) break
    let ndx = lx - x
    let ndz = lz - z
    const nl = Math.hypot(ndx, ndz) || 1
    ndx /= nl
    ndz /= nl
    dx = dx * 0.4 + ndx * 0.6
    dz = dz * 0.4 + ndz * 0.6
    const dl = Math.hypot(dx, dz) || 1
    dx /= dl
    dz /= dl
    jarak += langkah
    titik.push({ x, y: permukaan.tinggi, z, dx, dz, jarak })
    x += dx * langkah
    z += dz * langkah
  }

  if (titik.length < 8) return jejakPersegi(lintasan)
  return { titik, tertutup, panjang: jarak }
}

export function buatGerbang(jalur: HasilJalur, lebarJalan: number): Gerbang[] {
  const n = jalur.titik.length
  if (n < 4) return []
  const jumlah = jalur.tertutup ? 8 : Math.min(6, Math.floor(n / 3))
  const setengah = Math.min(Math.max(lebarJalan * 0.42, 4.5), 9)
  const gerbang: Gerbang[] = []
  for (let i = 0; i < jumlah; i++) {
    const idx = Math.floor(((i + 1) / jumlah) * n) % n
    const t = jalur.titik[idx]
    gerbang.push({ x: t.x, y: t.y, z: t.z, dx: t.dx, dz: t.dz, setengah })
  }
  return gerbang
}

export function silangGerbang(
  g: Gerbang,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): boolean {
  const px = -g.dz
  const pz = g.dx
  const ax = g.x + px * g.setengah
  const az = g.z + pz * g.setengah
  const bx = g.x - px * g.setengah
  const bz = g.z - pz * g.setengah
  const den = (x1 - x0) * (bz - az) - (z1 - z0) * (bx - ax)
  if (Math.abs(den) < 1e-8) return false
  const t = ((ax - x0) * (bz - az) - (az - z0) * (bx - ax)) / den
  const u = ((ax - x0) * (z1 - z0) - (az - z0) * (x1 - x0)) / den
  if (t < 0 || t > 1 || u < 0 || u > 1) return false
  const maju = (x1 - x0) * g.dx + (z1 - z0) * g.dz
  return maju > 0.05
}
