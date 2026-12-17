export interface BodiMobil { x: number; z: number; rot: number }

/** Kotak berorientasi, panjang 4,6 m dan lebar 2 m, termasuk jarak aman bodi. */
export function kontakMobil(a: BodiMobil, b: BodiMobil): { x: number; z: number; dalam: number } | null {
  const depan = (rot: number) => ({ x: -Math.sin(rot), z: -Math.cos(rot) })
  const af = depan(a.rot), bf = depan(b.rot)
  const ar = { x: -af.z, z: af.x }, br = { x: -bf.z, z: bf.x }
  const dot = (u: typeof af, v: typeof af) => u.x * v.x + u.z * v.z
  const delta = { x: a.x - b.x, z: a.z - b.z }
  let hasil = { x: 0, z: 0, dalam: Infinity }
  for (const sumbu of [af, ar, bf, br]) {
    const radius = 2.3 * (Math.abs(dot(af, sumbu)) + Math.abs(dot(bf, sumbu)))
      + Math.abs(dot(ar, sumbu)) + Math.abs(dot(br, sumbu))
    const jarak = dot(delta, sumbu)
    const dalam = radius - Math.abs(jarak)
    if (dalam <= 0) return null
    if (dalam < hasil.dalam) {
      const tanda = jarak < 0 ? -1 : 1
      hasil = { x: sumbu.x * tanda, z: sumbu.z * tanda, dalam }
    }
  }
  return hasil
}
