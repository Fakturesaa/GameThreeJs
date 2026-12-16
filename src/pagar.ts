import * as THREE from 'three'
import type { Tabrakan } from './tabrakan.ts'

interface Segmen {
  x: number
  z: number
  dx: number
  dz: number
  panjang2: number
}

// Rel berhenti di kedua ujung pit. Sambungkan ke bagian belakang jalur pit
// tanpa menutup jalan masuk atau jalan keluar di sisi lintasan.
function lengkapiPit(akar: THREE.Object3D): void {
  const pit = akar.getObjectByName('Pit_Lane')
  const garasi = akar.getObjectByName('Pit_Base')
  if (!pit || !garasi || akar.getObjectByName('Rel_Pit')) return
  const { min, max } = new THREE.Box3().setFromObject(pit)
  const gedung = new THREE.Box3().setFromObject(garasi)
  const bahan = new THREE.MeshStandardMaterial({ color: 0xaab1b1 })
  function rel(x: number, z: number, lebar: number, dalam: number) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(lebar, 1, dalam), bahan)
    mesh.name = 'Rel_Pit'
    mesh.position.copy(akar.worldToLocal(new THREE.Vector3(x, min.y + .5, z)))
    akar.add(mesh)
  }
  rel((min.x + gedung.min.x)/2, min.z, gedung.min.x - min.x, .3)
  rel((max.x + gedung.max.x)/2, min.z, max.x - gedung.max.x, .3)
  for (const x of [min.x, max.x]) rel(x, min.z + 1.5, .3, 3)
  akar.updateMatrixWorld(true)
}

export function buatPagarSirkuit(akar: THREE.Object3D): Tabrakan {
  lengkapiPit(akar)
  const sel = new Map<string, Segmen[]>()
  const indeks = (x: number) => Math.floor(x / 12)
  const permukaan = new THREE.Box3().setFromObject(akar.getObjectByName('Main_Asphalt')!).max.y
  const pola = /^(Guardrails_Left|Guardrails_Right|Track_Walls|Safety_Fences|Tire_Barriers|Pit_Base|Rel_Pit|Gantry)$/
  const unik = new Set<string>()
  akar.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    let induk: THREE.Object3D | null = obj
    while (induk && !pola.test(induk.name)) induk = induk.parent
    if (!induk) return
    const geo = obj.geometry
    const pos = geo.attributes.position
    const titik = Array.from({ length: pos.count }, (_, i) =>
      new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld))
    const baca = (i: number) => titik[geo.index ? geo.index.getX(i) : i]
    // Ambil jejak bidang vertikal pada tinggi bodi. Abaikan atap dan palang atas.
    for (let i = 0; i < (geo.index?.count ?? pos.count); i += 3) {
      const a = baca(i), b = baca(i+1), c = baca(i+2)
      if (Math.min(a.y,b.y,c.y) > permukaan + .45 ||
          Math.max(a.y,b.y,c.y) < permukaan + .45) continue
      const ujung = a.x === b.x && a.z === b.z ? c : b
      const dx = ujung.x - a.x, dz = ujung.z - a.z
      const panjang2 = dx*dx + dz*dz
      if (panjang2 < 1e-8) continue
      const id = dx > 0 || (dx === 0 && dz > 0)
        ? [a.x,a.z,ujung.x,ujung.z].join(':') : [ujung.x,ujung.z,a.x,a.z].join(':')
      if (unik.has(id)) continue
      unik.add(id)
      const ruas = { x: a.x, z: a.z, dx, dz, panjang2 }
      // Lebarkan indeks melebihi radius mobil agar cukup membaca satu sel.
      for (let x = indeks(Math.min(a.x,ujung.x)-2); x <= indeks(Math.max(a.x,ujung.x)+2); x++) {
        for (let z = indeks(Math.min(a.z,ujung.z)-2); z <= indeks(Math.max(a.z,ujung.z)+2); z++) {
          const k = x + ',' + z
          if (!sel.has(k)) sel.set(k, [])
          sel.get(k)!.push(ruas)
        }
      }
    }
  })

  return {
    perbarui() {},
    selesaikan(x,z,radius,arahX,arahZ,sumbu) {
      let normal: THREE.Vector2 | undefined
      for (let iterasi=0; iterasi<6; iterasi++) {
        let d2 = radius*radius, nx = 0, nz = 0
        for (const o of [-sumbu,0,sumbu]) {
          const px = x + arahX*o, pz = z + arahZ*o
          const daftar = sel.get(indeks(px) + ',' + indeks(pz))
          if (!daftar) continue
          for (const s of daftar) {
            const u = px-s.x, v = pz-s.z
            const t = THREE.MathUtils.clamp((u*s.dx+v*s.dz)/s.panjang2,0,1)
            const dx = u-t*s.dx, dz = v-t*s.dz
            const jarak2 = dx*dx + dz*dz
            if (jarak2 < d2) { d2=jarak2; nx=dx; nz=dz }
          }
        }
        const d = Math.sqrt(d2)
        if (d >= radius-1e-7 || d < 1e-9) break
        nx /= d
        nz /= d
        normal ??= new THREE.Vector2(nx,nz)
        x += nx*(radius-d)
        z += nz*(radius-d)
      }
      return { x,z,menabrak: !!normal,normal }
    },
  }
}
