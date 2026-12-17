export type ModeSesi = 'manual' | 'showcase' | 'time' | 'drift' | 'lawan' | 'duel' | 'daring'

export const NAMA_KAMERA = {
  kejar: 'Kejar', bebas: '360°', kap: 'Kap mesin', orbit: 'Orbit otomatis', interior: 'Pengemudi',
}
export type ModeKamera = keyof typeof NAMA_KAMERA
export const MODE_KAMERA = Object.keys(NAMA_KAMERA) as ModeKamera[]

export interface SpekGarasi {
  mobil: import('./katalogMobil.ts').IdMobil
  nama: string
  cat: string
  mesin: 'standar' | 'sport' | 'turbo'
  transmisi: 'auto' | 'manual'
  ban: 'jalan' | 'semi' | 'drift'
  sayap: number
  tinggi: number
  kamera: ModeKamera
}

export interface CuplikanMobil {
  mobil?: import('./katalogMobil.ts').IdMobil
  x: number
  y: number
  z: number
  rot: number
  kmh: number
}
