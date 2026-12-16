import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { catBodi } from './garasi.ts'
import { silangGerbang, type Gerbang, type HasilJalur } from './jalur.ts'
import type { PesertaBalap } from './balapan.ts'

interface MobilLawan {
  nama: string
  warna: string
  grup: THREE.Group
  indeks: number
  laju: number
  lap: number
  cp: number
  x: number
  z: number
  jarakLap: number
}

const WARNA = [
  { nama: 'NORD', warna: '#3aa0ff' },
  { nama: 'SENJA', warna: '#ff4d6d' },
  { nama: 'ARUNA', warna: '#c084fc' },
]

async function muatModel(): Promise<THREE.Group> {
  const gltf = await new GLTFLoader().loadAsync('/assets/car1.glb')
  return gltf.scene
}

function siapkanModel(sumber: THREE.Group, warna: string): THREE.Group {
  const model = sumber.clone(true)
  model.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh) return
    const daftar = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mesh.material = daftar.map((bahan) => bahan.clone())
  })
  const kotak = new THREE.Box3().setFromObject(model)
  const ukuran = kotak.getSize(new THREE.Vector3())
  const skala = 1.9 / Math.max(Math.min(ukuran.x, ukuran.z), 0.001)
  model.scale.setScalar(skala)
  model.rotation.y = Math.PI
  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const center = bounds.getCenter(new THREE.Vector3())
  model.position.set(-center.x, -bounds.min.y, -center.z)
  catBodi(model, warna)
  const grup = new THREE.Group()
  grup.add(model)
  return grup
}

export class Armada {
  private mobil: MobilLawan[] = []
  private sumber: THREE.Group | null = null
  private hantu: THREE.Group | null = null

  async siapkan(scene: THREE.Scene, jumlah: number, jalur: HasilJalur): Promise<void> {
    this.bersihkan(scene)
    if (jumlah <= 0 || jalur.titik.length < 4) return
    this.sumber ??= await muatModel()
    for (let i = 0; i < jumlah; i++) {
      const info = WARNA[i % WARNA.length]
      const grup = siapkanModel(this.sumber, info.warna)
      const titik = jalur.titik[0]
      const offset = (i - 1) * 3
      grup.position.set(titik.x - titik.dz * offset, titik.y, titik.z + titik.dx * offset)
      grup.rotation.y = Math.atan2(-titik.dx, -titik.dz)
      scene.add(grup)
      this.mobil.push({
        nama: info.nama,
        warna: info.warna,
        grup,
        indeks: 0,
        laju: 0,
        lap: 0,
        cp: 0,
        x: grup.position.x,
        z: grup.position.z,
        jarakLap: 0,
      })
    }
  }

  async siapkanHantu(scene: THREE.Scene): Promise<void> {
    if (this.hantu) return
    this.sumber ??= await muatModel()
    this.hantu = siapkanModel(this.sumber, '#d7dde8')
    this.hantu.traverse((objek) => {
      const mesh = objek as THREE.Mesh
      if (!mesh.isMesh) return
      const daftar = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const bahan of daftar) {
        bahan.transparent = true
        bahan.opacity = 0.38
        bahan.depthWrite = false
      }
    })
    this.hantu.visible = false
    scene.add(this.hantu)
  }

  perbarui(
    dt: number,
    jalur: HasilJalur,
    gerbang: Gerbang[],
    pemain: { x: number; z: number },
    dijeda: boolean,
  ): PesertaBalap[] {
    if (dijeda || jalur.titik.length < 2) {
      return this.mobil.map((m) => ({ nama: m.nama, lap: m.lap, cp: m.cp, jarak: 0, warna: m.warna }))
    }
    const n = jalur.titik.length
    const jarakTitik = Math.max(0.1, jalur.panjang / n)
    for (const mobil of this.mobil) {
      if (mobil.lap >= 3) continue
      const i0 = Math.floor(mobil.indeks) % n
      const i1 = (i0 + Math.ceil(30 / jarakTitik)) % n
      const a = jalur.titik[i0]
      const b = jalur.titik[i1]
      const belok = 1 - (a.dx * b.dx + a.dz * b.dz)
      const target = (mobil.nama === 'NORD' ? 28 : mobil.nama === 'SENJA' ? 25 : 23) * (1 - THREE.MathUtils.clamp(belok, 0, 1) * 0.55)
      mobil.laju += (target - mobil.laju) * (1 - Math.exp(-1.4 * dt))
      const xLama = mobil.x
      const zLama = mobil.z
      mobil.indeks = (mobil.indeks + (mobil.laju * dt) / jarakTitik) % n
      const dasar = jalur.titik[Math.floor(mobil.indeks) % n]
      const depan = jalur.titik[(Math.floor(mobil.indeks) + 1) % n]
      const u = mobil.indeks % 1
      const slot = this.mobil.indexOf(mobil) - 1
      const px = -dasar.dz
      const pz = dasar.dx
      const x = THREE.MathUtils.lerp(dasar.x, depan.x, u) + px * slot * 3
      const z = THREE.MathUtils.lerp(dasar.z, depan.z, u) + pz * slot * 3
      const dx = x - pemain.x
      const dz = z - pemain.z
      if (dx * dx + dz * dz < 10) mobil.laju *= 0.96
      mobil.x = x
      mobil.z = z
      mobil.jarakLap += Math.hypot(x - xLama, z - zLama)
      mobil.grup.position.set(x, dasar.y, z)
      mobil.grup.rotation.y = Math.atan2(-dasar.dx, -dasar.dz)
      if (gerbang.length) {
        const g = gerbang[mobil.cp % gerbang.length]
        if (g && silangGerbang(g, xLama, zLama, x, z)) {
          const terakhir = mobil.cp % gerbang.length === gerbang.length - 1
          mobil.cp = (mobil.cp + 1) % gerbang.length
          if (terakhir && mobil.jarakLap > jalur.panjang * 0.45) {
            mobil.lap += 1
            mobil.jarakLap = 0
          }
        }
      }
    }
    return this.mobil.map((m) => {
      const g = gerbang[m.cp % Math.max(gerbang.length, 1)]
      return {
        nama: m.nama,
        lap: m.lap,
        cp: m.cp,
        jarak: g ? Math.hypot(g.x - m.x, g.z - m.z) : 0,
        warna: m.warna,
      }
    })
  }

  titik(): Array<{ x: number; z: number; warna: string }> {
    return this.mobil.map((m) => ({ x: m.x, z: m.z, warna: m.warna }))
  }

  taruhHantu(sampel: { x: number; y: number; z: number; rot: number } | null): void {
    if (!this.hantu) return
    this.hantu.visible = Boolean(sampel)
    if (!sampel) return
    this.hantu.position.set(sampel.x, sampel.y, sampel.z)
    this.hantu.rotation.y = sampel.rot
  }

  dorongPemain(pemain: { x: number; z: number }, dorong: (x: number, z: number, kuat: number) => void): void {
    for (const mobil of this.mobil) {
      const dx = pemain.x - mobil.x
      const dz = pemain.z - mobil.z
      const jarak = Math.hypot(dx, dz)
      if (jarak > 2.3 || jarak < 0.001) continue
      dorong(dx / jarak, dz / jarak, (2.3 - jarak) * 0.35)
    }
  }

  bersihkan(scene: THREE.Scene): void {
    for (const mobil of this.mobil) {
      scene.remove(mobil.grup)
      mobil.grup.traverse(obj => {
        if (obj instanceof THREE.Mesh) for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) m.dispose()
      })
    }
    this.mobil = []
    this.taruhHantu(null)
  }
}
