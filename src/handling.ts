import type { IdMobil } from './katalogMobil.ts'

export const parameter = {
  acceleration: ['Acceleration', 65, 135, 100, '%'],
  brake: ['Brake Force', 65, 135, 100, '%'],
  handbrake: ['Handbrake', 65, 135, 100, '%'],
  suspension: ['Suspension', 70, 140, 100, '%'],
  height: ['Ride Height', -4, 4, 0, ' cm'],
  steering: ['Steering Angle', 25, 55, 40, '°'],
  front: ['Front Grip', 70, 130, 100, '%'],
  rear: ['Rear Grip', 70, 130, 100, '%'],
  assist: ['Drift Assist', 0, 100, 50, '%'],
  gear: ['Gear Ratio', 80, 120, 100, '%'],
  lock: ['Differential Lock', 0, 100, 50, '%'],
} as const
export type KunciHandling = keyof typeof parameter
export const kunciHandling = Object.keys(parameter) as KunciHandling[]
type Setup = Record<KunciHandling, number>
const sesi = new Map<IdMobil, Setup>()

export function batasHandling(raw: Partial<Setup> | null): Setup {
  const setup = {} as Setup
  for (const key of kunciHandling) {
    const [, min, max, awal] = parameter[key]
    const nilai = raw?.[key]
    setup[key] = typeof nilai === 'number' && Number.isFinite(nilai)
      ? Math.max(min, Math.min(max, Math.round(nilai))) : awal
  }
  return setup
}

export function muatHandling(id: IdMobil): Setup {
  const aktif = sesi.get(id)
  if (aktif) return aktif
  try { return batasHandling(JSON.parse(localStorage.getItem('handling-' + id) ?? 'null')) }
  catch { return batasHandling(null) }
}

export function simpanHandling(id: IdMobil, nilai: Setup): boolean {
  const setup = batasHandling(nilai)
  sesi.set(id, setup)
  try { localStorage.setItem('handling-' + id, JSON.stringify(setup)); return true }
  catch { return false }
}
