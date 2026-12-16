import * as THREE from 'three'

export interface Gerbang {
  pusat: THREE.Vector3
  arah: THREE.Vector3
}

// UV memanjang satu unit setiap tujuh penampang pada model Teluk Selatan.
export function bacaRute(model: THREE.Group) {
  const jalan = model.getObjectByName('Main_Asphalt')
  const finis = model.getObjectByName('Finish')
  if (!(jalan instanceof THREE.Mesh) || !finis) return
  const { position, uv } = jalan.geometry.attributes
  const baris = new Map<number, THREE.Box3>()
  const v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const id = Math.round(uv.getX(i) * 7)
    if (!baris.has(id)) baris.set(id, new THREE.Box3())
    baris.get(id)!.expandByPoint(v.fromBufferAttribute(position, i).applyMatrix4(jalan.matrixWorld))
  }
  const jalur = [...baris.keys()].sort((a,b) => a-b)
    .map(id => baris.get(id)!.getCenter(new THREE.Vector3()))
  jalur.pop() // ujung spline mengulang titik pertama
  const garis = new THREE.Box3().setFromObject(finis).getCenter(new THREE.Vector3())
  const awal = jalur.reduce((best,p,i) =>
    p.distanceToSquared(garis) < jalur[best].distanceToSquared(garis) ? i : best, 0)
  const titik = (i: number) => jalur[(awal + i + jalur.length) % jalur.length]
  const gerbang = Array.from({length: 9}, (_,j) => {
    const i = Math.round(j * jalur.length / 9)
    const pusat = titik(i).clone()
    if (j === 0) pusat.x = garis.x
    return { pusat, arah: titik(i+1).clone().sub(titik(i-1)).normalize() }
  })
  return { jalur, gerbang }
}

export type Rute = NonNullable<ReturnType<typeof bacaRute>>

export class Putaran {
  gerbang: Gerbang[]
  nomor = 1
  lewat = 0
  mulai: number | null = null
  terakhir: number | null = null
  private lalu = new THREE.Vector3()
  private waktuLalu = 0
  private siap = false

  constructor(gerbang: Gerbang[]) {
    this.gerbang = gerbang
  }

  get tujuan() {
    return this.mulai === null ? 0 : (this.lewat + 1) % this.gerbang.length
  }

  reset() {
    this.siap = false
    this.mulai = null
    this.lewat = 0
  }

  private melintas(target: number, pos: THREE.Vector3, waktu: number) {
    const {pusat, arah} = this.gerbang[target]
    const sebelum = (this.lalu.x-pusat.x)*arah.x + (this.lalu.z-pusat.z)*arah.z
    const sesudah = (pos.x-pusat.x)*arah.x + (pos.z-pusat.z)*arah.z
    if (this.siap && sebelum < 0 && sesudah >= 0) {
      // Interpolasi momen melintas agar gerbang tidak terlewat pada FPS rendah.
      const t = -sebelum / (sesudah-sebelum)
      const x = THREE.MathUtils.lerp(this.lalu.x,pos.x,t) - pusat.x
      const z = THREE.MathUtils.lerp(this.lalu.z,pos.z,t) - pusat.z
      if (Math.abs(x*arah.z - z*arah.x) <= (target === 0 ? 7 : 11)) {
        return THREE.MathUtils.lerp(this.waktuLalu,waktu,t)
      }
    }
    return null
  }

  perbarui(pos: THREE.Vector3, waktu: number) {
    const finis = this.melintas(0, pos, waktu)
    const tidakLengkap = finis !== null && this.tujuan !== 0
    if (finis !== null) {
      if (this.mulai !== null && !tidakLengkap) {
        this.terakhir = finis - this.mulai
        this.nomor++
      }
      this.mulai = finis
      this.lewat = 0
    } else if (this.tujuan !== 0 && this.melintas(this.tujuan, pos, waktu) !== null) {
      this.lewat++
    }
    this.siap = true
    this.lalu.copy(pos)
    this.waktuLalu = waktu
    return tidakLengkap
  }
}
