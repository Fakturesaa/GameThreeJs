import type { IdMobil } from './katalogMobil.ts'

export const PART = {
  mesin: { nama: 'Mesin', stat: 'Kecepatan puncak', bonus: 10, unit: ' km/j', biaya: [400, 800, 1200] },
  turbo: { nama: 'Turbo', stat: 'Akselerasi', bonus: 9, unit: '%', biaya: [500, 900, 1400] },
  ban: { nama: 'Ban', stat: 'Grip ban', bonus: 8, unit: '%', biaya: [400, 800, 1200] },
  rem: { nama: 'Rem cakram', stat: 'Daya pengereman', bonus: 12, unit: '%', biaya: [300, 600, 1000] },
  kemudi: { nama: 'Rak kemudi', stat: 'Respons setir', bonus: 15, unit: '%', biaya: [350, 700, 1050] },
  suspensi: { nama: 'Suspensi reli', stat: 'Pengurangan hambatan kerikil', bonus: 15, unit: '%', biaya: [350, 650, 1100] },
} as const
export type Komponen = keyof typeof PART
export const komponenMobil = Object.keys(PART) as Komponen[]
type Upgrade = Record<Komponen, number>
interface Dompet {
  uang: number
  bintang: number
  koleksi: Record<IdMobil, Upgrade | null>
}
const KUNCI = 'drift-dompet-v1'
export const HARGA_MOBIL: Record<IdMobil, number> = { '180sx': 0, venturi: 2500 }
export const formatUang = (nilai: number) => nilai.toLocaleString('id-ID') + ' kredit'
export const standar = (): Upgrade => ({ mesin: 0, turbo: 0, ban: 0, rem: 0, kemudi: 0, suspensi: 0 })
let cadangan: Dompet | undefined
let memoriSaja = false
function bulat(value: unknown, maksimum = Number.MAX_SAFE_INTEGER) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? Math.min(value, maksimum) : 0
}
function bacaUpgrade(nilai: Partial<Upgrade>): Upgrade {
  const hasil = standar()
  for (const k of komponenMobil) hasil[k] = bulat(nilai[k], PART[k].biaya.length)
  return hasil
}
export function dompet(): Dompet {
  if (memoriSaja && cadangan) return structuredClone(cadangan)
  try {
    const data = JSON.parse(localStorage.getItem(KUNCI) ?? 'null')
    if (data?.koleksi) return {
      uang: bulat(data.uang), bintang: bulat(data.bintang),
      koleksi: { '180sx': bacaUpgrade(data.koleksi['180sx'] ?? {}),
        venturi: data.koleksi.venturi ? bacaUpgrade(data.koleksi.venturi) : null },
    }
    if (!cadangan) {
      const aktif = JSON.parse(localStorage.getItem('drift-arena-garasi') ?? 'null')
      cadangan = { uang: 0, bintang: 0, koleksi: { '180sx': standar(), venturi: aktif?.mobil === 'venturi' ? standar() : null } }
      localStorage.setItem(KUNCI, JSON.stringify(cadangan))
    }
  } catch { /* Penyimpanan browser opsional. */ }
  return structuredClone(cadangan ?? { uang: 0, bintang: 0, koleksi: { '180sx': standar(), venturi: null } })
}

async function transaksi(ubah: (data: Dompet) => boolean) {
  function jalankan() {
    const data = dompet()
    if (!ubah(data)) return false
    cadangan = data
    try { localStorage.setItem(KUNCI, JSON.stringify(data)) } catch { memoriSaja = true }
    return true
  }
  return navigator.locks ? navigator.locks.request(KUNCI, jalankan) : jalankan()
}

export async function hadiahMenang(level: number) {
  const uang = 400 + level * 100
  await transaksi(data => { data.uang += uang; data.bintang++; return true })
  return uang
}

export function beliMobil(id: IdMobil) {
  return transaksi(data => {
    if (data.koleksi[id] || data.uang < HARGA_MOBIL[id]) return false
    data.uang -= HARGA_MOBIL[id]
    data.koleksi[id] = standar()
    return true
  })
}

export function beliUpgrade(id: IdMobil, komponen: Komponen, tingkat: number) {
  return transaksi(data => {
    const upgrade = data.koleksi[id]
    const harga = PART[komponen].biaya[tingkat]
    if (!upgrade || upgrade[komponen] !== tingkat || harga === undefined || data.uang < harga) return false
    data.uang -= harga
    upgrade[komponen]++
    return true
  })
}
