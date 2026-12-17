export type ModeSesi = 'manual' | 'showcase' | 'time' | 'drift' | 'lawan' | 'duel' | 'daring'

export type ModeKamera = 'kejar' | 'kap' | 'bumper' | 'orbit'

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
