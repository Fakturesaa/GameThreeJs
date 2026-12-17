import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MOBIL, dataMobil, type IdMobil } from './katalogMobil.ts'
import { siapkanVisual } from './visualMobil.ts'
import { catBodi } from './garasi.ts'
import type { RigRoda } from './roda.ts'
import type { SpekGarasi } from './jenis.ts'

/**
 * Presentasi mobil showroom: memuat seluruh katalog MOBIL, meningkatkan material
 * cat menjadi cat showroom (clearcoat), animasi transisi ganti mobil, dan
 * pembaruan warna/tinggi bodi secara langsung.
 */

interface MobilShowroom {
  id: IdMobil
  wadah: THREE.Group
  sasis: THREE.Group
  model: THREE.Group
  rig: RigRoda | null
  yDasarBodi: number
  cat: THREE.MeshPhysicalMaterial[]
}

interface Transisi {
  lama: MobilShowroom | null
  baru: MobilShowroom
  arah: 1 | -1
  waktu: number
  durasi: number
}

const DURASI_MASUK = 0.62
const JEDA_MASUK = 0.14
const DURASI_KELUAR = 0.4
const GESER = 4.5

export interface OpsiShowroomMobil {
  induk: THREE.Object3D
  yPlatform: number
}

export class ShowroomMobil {
  private readonly induk: THREE.Object3D
  private readonly yPlatform: number
  private readonly mobil = new Map<IdMobil, MobilShowroom>()
  private readonly bayangGeometri = new THREE.PlaneGeometry(2.75, 5.1)
  private readonly bayangMaterial: THREE.MeshBasicMaterial
  private aktif: IdMobil | null = null
  private transisi: Transisi | null = null
  private waktu = 0

  constructor(opsi: OpsiShowroomMobil) {
    this.induk = opsi.induk
    this.yPlatform = opsi.yPlatform
    this.bayangMaterial = new THREE.MeshBasicMaterial({
      map: buatTeksturBayang(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      toneMapped: false,
    })
  }

  ada(id: IdMobil): boolean {
    return this.mobil.has(id)
  }

  get sedangTransisi(): boolean {
    return this.transisi !== null
  }

  async muatSemua(onProgres?: (selesai: number, total: number) => void): Promise<void> {
    const total = MOBIL.length
    let selesai = 0
    onProgres?.(selesai, total)
    const loader = new GLTFLoader()
    await Promise.all(MOBIL.map(async (item) => {
      if (this.mobil.has(item.id)) {
        selesai++
        onProgres?.(selesai, total)
        return
      }
      try {
        const gltf = await loader.loadAsync(item.aset)
        const data = this.siapkanData(item.id, gltf.scene)
        data.wadah.visible = false
        this.induk.add(data.wadah)
        this.mobil.set(item.id, data)
      } catch (galat) {
        console.error(`Gagal memuat model garasi ${item.id}:`, galat)
      }
      selesai++
      onProgres?.(selesai, total)
    }))
  }

  private siapkanData(id: IdMobil, akar: THREE.Group): MobilShowroom {
    const item = dataMobil(id)
    const visual = siapkanVisual(akar, id)
    const cat = tingkatkanCat(visual.sasis, id, item.warna)

    // Sedikit peningkatan refleksi untuk material non-cat (kaca, velg, trim).
    visual.sasis.traverse((objek) => {
      if (!(objek instanceof THREE.Mesh)) return
      const daftar = Array.isArray(objek.material) ? objek.material : [objek.material]
      for (const mat of daftar) {
        if (mat instanceof THREE.MeshStandardMaterial && !cat.includes(mat as THREE.MeshPhysicalMaterial)) {
          mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.05)
        }
      }
    })

    const wadah = new THREE.Group()
    wadah.name = `Showroom_${id}`
    wadah.rotation.y = Math.PI // front mobil (lokal -Z) menghadap +Z dunia
    wadah.position.set(0, this.yPlatform, 0)
    wadah.add(visual.sasis)
    // Bayangan kontak lembut agar bodi terlihat menapak di platform.
    const bayang = new THREE.Mesh(this.bayangGeometri, this.bayangMaterial)
    bayang.name = `BayangKontak_${id}`
    bayang.rotation.x = -Math.PI / 2
    bayang.position.y = 0.004
    bayang.renderOrder = 1
    wadah.add(bayang)
    const data: MobilShowroom = {
      id,
      wadah,
      sasis: visual.sasis,
      model: visual.modelMobil,
      rig: visual.rig,
      yDasarBodi: visual.yDasarBodi,
      cat,
    }
    terapkanTinggi(data, 0.35)
    return data
  }

  /** Tampilkan mobil; `arah` -1 = sebelumnya, 1 = berikutnya, 0 = tampil awal. */
  tampilkan(id: IdMobil, spek: SpekGarasi, arah: -1 | 0 | 1): boolean {
    const baru = this.mobil.get(id)
    if (!baru) return false
    if (this.transisi) this.selesaikanTransisi()

    terapkanCat(baru, spek.cat)
    terapkanTinggi(baru, spek.tinggi)

    const lama = this.aktif && this.aktif !== id ? this.mobil.get(this.aktif) ?? null : null
    if (!lama && this.aktif === id) {
      // Mobil yang sama ditampilkan ulang (garasi dibuka kembali).
      pose(baru, 0, 1, 0, this.yPlatform)
      baru.wadah.visible = true
      this.aktif = id
      return true
    }
    if (lama) {
      pose(lama, 0, 1, 0, this.yPlatform)
      lama.wadah.visible = true
    }
    pose(baru, 0, 1, 0, this.yPlatform)
    baru.wadah.visible = true
    const arahTransisi: 1 | -1 = arah === 0 ? 1 : arah
    const adaLama = Boolean(lama)
    this.transisi = {
      lama,
      baru,
      arah: arahTransisi,
      waktu: 0,
      durasi: adaLama ? JEDA_MASUK + DURASI_MASUK : DURASI_MASUK,
    }
    if (adaLama) {
      // Mobil baru menunggu di sisi masuk selama mobil lama keluar.
      pose(baru, arahTransisi * GESER, 0.92, arahTransisi * 0.3, this.yPlatform)
    } else {
      pose(baru, 0, 0.94, -arahTransisi * 0.26, this.yPlatform)
    }
    this.aktif = id
    return true
  }

  perbaruiWarna(warna: string): void {
    if (!this.aktif) return
    const data = this.mobil.get(this.aktif)
    if (data) terapkanCat(data, warna)
  }

  perbaruiSpek(spek: SpekGarasi): void {
    if (!this.aktif) return
    const data = this.mobil.get(this.aktif)
    if (!data) return
    terapkanCat(data, spek.cat)
    terapkanTinggi(data, spek.tinggi)
  }

  perbarui(dt: number): void {
    this.waktu += Math.min(dt, 0.05)
    const t = this.transisi
    if (t) {
      t.waktu += Math.min(dt, 0.05)
      const s = t.arah
      const lama = t.lama
      if (lama) {
        const u = THREE.MathUtils.clamp(t.waktu / DURASI_KELUAR, 0, 1)
        const e = u * u
        pose(lama, -s * GESER * e, 1 - 0.1 * e, -s * 0.4 * e, this.yPlatform)
        if (u >= 1) lama.wadah.visible = false
      }
      const waktuMasuk = lama ? t.waktu - JEDA_MASUK : t.waktu
      if (waktuMasuk >= 0) {
        const u = THREE.MathUtils.clamp(waktuMasuk / DURASI_MASUK, 0, 1)
        const e = 1 - Math.pow(1 - u, 3)
        const mulai = lama ? s * GESER : 0
        const dx = mulai * (1 - e)
        const rot = lama ? s * 0.3 * (1 - e) : -s * 0.26 * (1 - e)
        const skala = 0.94 + 0.06 * e
        pose(t.baru, dx, skala, rot, this.yPlatform)
      }
      if (t.waktu >= t.durasi) this.selesaikanTransisi()
    }

    // Roda depan sedikit bermanuver saat diam agar tidak kaku.
    for (const data of this.mobil.values()) {
      if (!data.wadah.visible || !data.rig) continue
      const kemudi = 0.11 + Math.sin(this.waktu * 0.7 + (data.id === 'venturi' ? 1.3 : 0)) * 0.025
      data.rig.perbarui(0, kemudi, 0, 0)
    }
  }

  private selesaikanTransisi(): void {
    const t = this.transisi
    if (!t) return
    if (t.lama) t.lama.wadah.visible = false
    pose(t.baru, 0, 1, 0, this.yPlatform)
    t.baru.wadah.visible = true
    this.transisi = null
  }

  dispose(): void {
    for (const data of this.mobil.values()) {
      data.rig?.bersihkan()
      data.wadah.removeFromParent()
      data.wadah.traverse((objek) => {
        if (objek instanceof THREE.Mesh) objek.geometry.dispose()
      })
      for (const mat of data.cat) {
        mat.map?.dispose()
        mat.dispose()
      }
    }
    this.mobil.clear()
    this.bayangGeometri.dispose()
    this.bayangMaterial.map?.dispose()
    this.bayangMaterial.dispose()
    this.induk.removeFromParent()
  }
}

/* -------------------------------------------------------------------------- */

function buatTeksturBayang(): THREE.CanvasTexture {
  const ukuran = 256
  const kanvas = document.createElement('canvas')
  kanvas.width = kanvas.height = ukuran
  const ctx = kanvas.getContext('2d')!
  const gradasi = ctx.createRadialGradient(ukuran / 2, ukuran / 2, ukuran * 0.08, ukuran / 2, ukuran / 2, ukuran / 2)
  gradasi.addColorStop(0, 'rgba(0,0,0,0.82)')
  gradasi.addColorStop(0.42, 'rgba(0,0,0,0.6)')
  gradasi.addColorStop(0.72, 'rgba(0,0,0,0.24)')
  gradasi.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradasi
  ctx.fillRect(0, 0, ukuran, ukuran)
  const tek = new THREE.CanvasTexture(kanvas)
  tek.colorSpace = THREE.SRGBColorSpace
  tek.needsUpdate = true
  return tek
}

function pose(data: MobilShowroom, dx: number, skala: number, rotY: number, yPlatform: number): void {
  data.wadah.position.set(dx, yPlatform, 0)
  data.wadah.rotation.y = Math.PI + rotY
  data.wadah.scale.setScalar(skala)
}

function terapkanCat(data: MobilShowroom, warna: string): void {
  if (data.id === 'venturi') catBodi(data.model, warna)
  const c = new THREE.Color(warna)
  for (const mat of data.cat) mat.color.copy(c)
}

function terapkanTinggi(data: MobilShowroom, tinggi: number): void {
  data.model.position.y = data.yDasarBodi + (tinggi - 0.5) * 0.18
}

function apakahCatAsli(id: IdMobil, nama: string): boolean {
  if (id === 'venturi') return nama === 'Venturi_Paint'
  return nama === 'CAR.004'
}

/**
 * Ubah material cat asli menjadi MeshPhysicalMaterial dengan clearcoat.
 * Untuk 180SX, peta warna asli (pink/black) diubah menjadi topeng grayscale
 * agar area cat mengikuti warna pilihan tanpa menghilangkan detail gelap.
 */
function tingkatkanCat(sasis: THREE.Object3D, id: IdMobil, warna: string): THREE.MeshPhysicalMaterial[] {
  const pengganti = new Map<THREE.Material, THREE.MeshPhysicalMaterial>()
  const hasil: THREE.MeshPhysicalMaterial[] = []

  sasis.traverse((objek) => {
    if (!(objek instanceof THREE.Mesh)) return
    const asli = Array.isArray(objek.material) ? objek.material : [objek.material]
    let berubah = false
    const baru = asli.map((mat) => {
      if (!(mat instanceof THREE.MeshStandardMaterial) || !apakahCatAsli(id, mat.name)) return mat
      let ganti = pengganti.get(mat)
      if (!ganti) {
        const topeng = mat.map ? buatTopengCat(mat.map) : null
        ganti = new THREE.MeshPhysicalMaterial({
          name: `${mat.name}_showroom`,
          color: new THREE.Color(warna),
          map: topeng,
          normalMap: mat.normalMap,
          normalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
          roughnessMap: mat.roughnessMap,
          metalnessMap: mat.metalnessMap,
          aoMap: mat.aoMap,
          aoMapIntensity: mat.aoMapIntensity,
          roughness: topeng ? 0.38 : 0.32,
          metalness: 0.38,
          clearcoat: 1,
          clearcoatRoughness: 0.13,
          ior: 1.5,
          envMapIntensity: 1.05,
          side: mat.side,
        })
        pengganti.set(mat, ganti)
        hasil.push(ganti)
      }
      berubah = true
      return ganti
    })
    if (berubah) objek.material = Array.isArray(objek.material) ? baru : baru[0]
  })

  for (const mat of pengganti.keys()) mat.dispose()
  return hasil
}

/** Ubah peta warna asli (panel pink di atas detail gelap) menjadi topeng abu-abu. */
function buatTopengCat(sumber: THREE.Texture): THREE.CanvasTexture | null {
  const gambar = sumber.image as (CanvasImageSource & { width?: number; height?: number }) | undefined
  const lebar = gambar?.width ?? 0
  const tinggi = gambar?.height ?? 0
  if (!gambar || !lebar || !tinggi) return null
  try {
    const kanvas = document.createElement('canvas')
    kanvas.width = lebar
    kanvas.height = tinggi
    const ctx = kanvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(gambar, 0, 0, lebar, tinggi)
    const citra = ctx.getImageData(0, 0, lebar, tinggi)
    const d = citra.data
    for (let i = 0; i < d.length; i += 4) {
      // Panel cat asli berwarna pink terang (R tinggi); detail gelap tetap gelap.
      const v = d[i] * 0.8 + d[i + 1] * 0.2
      const k = v > 150 ? 255 : v < 35 ? 0 : Math.round(((v - 35) * 255) / 115)
      d[i] = d[i + 1] = d[i + 2] = k
      d[i + 3] = 255
    }
    ctx.putImageData(citra, 0, 0)
    const tex = new THREE.CanvasTexture(kanvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.flipY = sumber.flipY
    tex.wrapS = sumber.wrapS
    tex.wrapT = sumber.wrapT
    tex.repeat.copy(sumber.repeat)
    tex.offset.copy(sumber.offset)
    tex.anisotropy = 8
    tex.needsUpdate = true
    return tex
  } catch (galat) {
    console.warn('Gagal membuat topeng cat 180SX:', galat)
    return null
  }
}
