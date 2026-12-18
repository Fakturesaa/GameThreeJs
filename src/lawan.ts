import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { catBodi } from './garasi.ts'
import { silangGerbang, type Gerbang, type HasilJalur } from './jalur.ts'
import { LAP_BALAP_AI, type PesertaBalap } from './balapan.ts'
import { kontakMobil, type BodiMobil } from './kontakMobil.ts'
import { posisiGrid } from './gridStart.ts'
import { buatMobilLawan } from './modelLawan.ts'
import type { AsapBan } from './efek.ts'
import { cariPermukaanJalan, type Lintasan } from './lintasan.ts'

interface MobilLawan {
  nama: string
  warna: string
  grup: THREE.Group
  roda: THREE.Object3D[]
  indeks: number
  laju: number
  sudutDrift: number
  emisiAsap: number
  lap: number
  cp: number
  x: number
  z: number
  jarakLap: number
  offset: number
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
  private faktorLaju = 1
  private sumber: THREE.Group | null = null
  private hantu: THREE.Group | null = null
  private lintasan: Lintasan | null = null

  private readonly asap: Pick<AsapBan, 'tiup'>

  constructor(asap: Pick<AsapBan, 'tiup'>) {
    this.asap = asap
  }

  private tinggiJalan(x: number, z: number, cadangan: number): number {
    return (this.lintasan ? cariPermukaanJalan(this.lintasan, x, z, 1)?.tinggi : undefined) ?? cadangan
  }

  async siapkan(scene: THREE.Scene, jumlah: number, jalur: HasilJalur, lintasan: Lintasan, level: number): Promise<void> {
    this.bersihkan(scene)
    this.faktorLaju = 0.53 + 0.067 * level
    this.lintasan = lintasan
    if (jumlah <= 0 || jalur.titik.length < 4) return
    for (let i = 0; i < jumlah; i++) {
      const info = WARNA[i % WARNA.length]
      const grup = await buatMobilLawan(info.warna)
      const roda: THREE.Object3D[] = []
      grup.traverse(obj => { if (/^wheel_(fl|fr|rl|rr)$/.test(obj.name)) roda.push(obj) })
      const grid = posisiGrid(lintasan, jalur, i)
      const { indeks, offset } = grid
      const titik = jalur.titik[Math.floor(indeks) % jalur.titik.length]
      grup.position.set(grid.x, titik.y, grid.z)
      grup.position.y = this.tinggiJalan(grup.position.x, grup.position.z, titik.y) + 0.025
      grup.rotation.y = grid.rot
      scene.add(grup)
      this.mobil.push({
        nama: info.nama,
        warna: info.warna,
        grup,
        roda,
        indeks,
        laju: 0,
        sudutDrift: 0,
        emisiAsap: 0,
        lap: 0,
        cp: 0,
        x: grup.position.x,
        z: grup.position.z,
        jarakLap: 0,
        offset,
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
      if (mobil.lap >= LAP_BALAP_AI) continue
      const i0 = Math.floor(mobil.indeks) % n
      const i1 = (i0 + Math.ceil(30 / jarakTitik)) % n
      const a = jalur.titik[i0]
      const b = jalur.titik[i1]
      const belok = 1 - (a.dx * b.dx + a.dz * b.dz)
      const target = this.faktorLaju * (mobil.nama === 'NORD' ? 45 : mobil.nama === 'SENJA' ? 43 : 41) * (1 - THREE.MathUtils.clamp(belok, 0, 1) * 0.45)
      mobil.laju += THREE.MathUtils.clamp(target - mobil.laju, -22 * dt, 10 * dt)
      // Baca arah tikungan di depan mobil. Saat keluar, ban kembali mencengkeram bertahap.
      const sudutBelok = Math.atan2(a.dz * b.dx - a.dx * b.dz, 1 - belok)
      const intensitas = THREE.MathUtils.smoothstep(Math.abs(sudutBelok), 0.06, 0.62)
        * THREE.MathUtils.smoothstep(mobil.laju, 7, 17)
      const targetDrift = Math.sign(sudutBelok) * intensitas * 0.52
      mobil.sudutDrift = THREE.MathUtils.damp(mobil.sudutDrift, targetDrift, 4, dt)
      const xLama = mobil.x
      const zLama = mobil.z
      mobil.indeks = (mobil.indeks + (mobil.laju * dt) / jarakTitik) % n
      const dasar = jalur.titik[Math.floor(mobil.indeks) % n]
      const depan = jalur.titik[(Math.floor(mobil.indeks) + 1) % n]
      const u = mobil.indeks % 1
      const px = -dasar.dz
      const pz = dasar.dx
      const offset = mobil.offset + Math.sin(mobil.sudutDrift) * 1.4
      const x = THREE.MathUtils.lerp(dasar.x, depan.x, u) + px * offset
      const z = THREE.MathUtils.lerp(dasar.z, depan.z, u) + pz * offset
      mobil.x = x
      mobil.z = z
      mobil.jarakLap += Math.hypot(x - xLama, z - zLama)
      const tinggi = this.tinggiJalan(x, z, THREE.MathUtils.lerp(dasar.y, depan.y, u))
      mobil.grup.position.set(x, tinggi + 0.025, z)
      mobil.grup.rotation.y = Math.atan2(-dasar.dx, -dasar.dz) + mobil.sudutDrift
      if (mobil.laju > 3 && Math.hypot(x - pemain.x, z - pemain.z) < 110) {
        const slip = THREE.MathUtils.smoothstep(Math.abs(mobil.sudutDrift), 0.05, 0.48)
        mobil.emisiAsap += dt * (2.5 + 10 * slip)
        if (mobil.emisiAsap >= 1) {
          mobil.emisiAsap %= 1
          const sin = Math.sin(mobil.grup.rotation.y)
          const cos = Math.cos(mobil.grup.rotation.y)
          for (const sisi of [-0.8, 0.8]) {
            this.asap.tiup(x + 1.35 * sin + sisi * cos, tinggi + 0.14,
              z + 1.35 * cos - sisi * sin, -dasar.dx, -dasar.dz, 0.24 + 0.72 * slip)
          }
        }
      }
      for (const roda of mobil.roda) roda.rotation.x -= mobil.laju * dt / 0.34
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

  dorongPemain(pemain: BodiMobil, dorong: (x: number, z: number, kuat: number) => void): void {
    const posisi = { ...pemain }
    for (let iterasi = 0; iterasi < 4; iterasi++) {
      for (const mobil of this.mobil) {
        const kontak = kontakMobil(posisi, { x: mobil.x, z: mobil.z, rot: mobil.grup.rotation.y })
        if (!kontak) continue
        const kuat = kontak.dalam + 0.01
        posisi.x += kontak.x * kuat
        posisi.z += kontak.z * kuat
        dorong(kontak.x, kontak.z, kuat)
        mobil.laju = Math.max(0, mobil.laju - Math.min(4, kuat * 2))
      }
    }
  }

  bersihkan(scene: THREE.Scene): void {
    for (const mobil of this.mobil) {
      scene.remove(mobil.grup)
      const bahan = new Set<THREE.Material>()
      mobil.grup.traverse(obj => {
        if (!(obj instanceof THREE.Mesh)) return
        // Geometri dibagi dengan model HD yang di-cache untuk sesi berikutnya.
        for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) bahan.add(m)
      })
      for (const m of bahan) m.dispose()
    }
    this.mobil = []
    this.lintasan = null
    this.taruhHantu(null)
  }
}
