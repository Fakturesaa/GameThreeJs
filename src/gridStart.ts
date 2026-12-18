import type { Lintasan } from './lintasan.ts'
import type { HasilJalur } from './jalur.ts'

/** Mengikuti marka Grid di circuit/generate.py: sela 7 m, lajur bergantian ±2,9 m. */
export function posisiGrid(lintasan: Lintasan, jalur: HasilJalur, slot: number) {
  const { posisiAwal: awal, arahAwal: arah } = lintasan
  const panjang = Math.hypot(arah.x, arah.z) || 1
  const dx = arah.x / panjang, dz = arah.z / panjang
  const offset = slot % 2 === 0 ? -2.9 : 2.9
  // Garis depan kotak ada pada +1 m. Sisakan 15 cm di depan bumper (2,3 m).
  const maju = 1 - 2.3 - 0.15 - slot * 7
  if (!lintasan.batasFisik && jalur.tertutup) {
    const jarak = jalur.panjang + maju
    let i = jalur.titik.length - 1
    while (i > 0 && jalur.titik[i].jarak > jarak) i--
    const a = jalur.titik[i], b = jalur.titik[(i + 1) % jalur.titik.length]
    const u = (jarak - a.jarak) / Math.max(0.001, Math.hypot(b.x - a.x, b.z - a.z))
    return { x: a.x + (b.x - a.x) * u - a.dz * offset, z: a.z + (b.z - a.z) * u + a.dx * offset,
      rot: Math.atan2(-a.dx, -a.dz), indeks: i + u, offset }
  }
  const x = awal.x + dx * maju - dz * offset
  const z = awal.z + dz * maju + dx * offset
  let indeks = 0, jarakTerbaik = Infinity
  for (let i = 0; i < jalur.titik.length; i++) {
    const a = jalur.titik[i], b = jalur.titik[(i + 1) % jalur.titik.length]
    const sx = b.x - a.x, sz = b.z - a.z
    const u = Math.max(0, Math.min(1, ((x - a.x) * sx + (z - a.z) * sz) / (sx * sx + sz * sz || 1)))
    const jarak = Math.hypot(x - a.x - sx * u, z - a.z - sz * u)
    if (jarak < jarakTerbaik) { jarakTerbaik = jarak; indeks = (i + u) % jalur.titik.length }
  }
  return { x, z, rot: Math.atan2(-dx, -dz), indeks, offset }
}
