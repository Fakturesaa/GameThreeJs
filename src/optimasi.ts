import * as THREE from 'three'

// ============================================================
// 1. LEVEL OF DETAIL (LOD)
// Mengurangi detail model berdasarkan jarak kamera
// ============================================================

export interface OpsiLOD {
  /** Daftar [detail, jarak] diurutkan dari yang paling detail ke paling kasar */
  level: Array<{ detail: THREE.Object3D; jarak: number }>
}

export function buatLOD(opsi: OpsiLOD): THREE.LOD {
  const lod = new THREE.LOD()

  // Urutkan dari yang terdekat (detail tinggi) ke yang terjauh (detail rendah)
  const terurut = [...opsi.level].sort((a, b) => a.jarak - b.jarak)

  for (const { detail, jarak } of terurut) {
    lod.addLevel(detail, jarak)
  }

  return lod
}

// ============================================================
// 2. VIEW-DEPENDENT RENDERING
// Menyesuaikan render berdasarkan visibilitas kamera
// ============================================================

export class PengaturanRenderBergantungTampilan {
  private kamera: THREE.PerspectiveCamera
  private frustum = new THREE.Frustum()
  private matriks = new THREE.Matrix4()
  private frame = 0

  constructor(kamera: THREE.PerspectiveCamera) {
    this.kamera = kamera
  }

  perbarui(): void {
    this.kamera.updateProjectionMatrix()
    this.kamera.updateMatrixWorld()
    this.matriks.multiplyMatrices(
      this.kamera.projectionMatrix,
      this.kamera.matrixWorldInverse
    )
    this.frustum.setFromProjectionMatrix(this.matriks)
    this.frame++
  }

  /** Cek apakah objek terlihat dari sudut kamera */
  terlihatDariKamera(objek: THREE.Object3D): boolean {
    if (!(objek instanceof THREE.Mesh)) return true

    const kotak = new THREE.Box3().setFromObject(objek)
    return this.frustum.intersectsBox(kotak)
  }

  /** Aktifkan/nonaktifkan render berdasarkan kamera */
  terapkanKeSemua(scene: THREE.Scene): void {
    scene.traverse((objek) => {
      if (!(objek instanceof THREE.Mesh)) return

      // Hanya render yang dalam frustum
      objek.visible = this.terlihatDariKamera(objek)
    })
  }

  /** Render only every N frames untuk objek yang jarak jauh */
  harusRender(frame: number, interval = 2): boolean {
    return frame % interval === 0
  }
}

// ============================================================
// 3. CHUNK LOADING
// Memuat bagian dunia secara bertahap sesuai posisi pemain
// ============================================================

export interface OpsiChunk {
  ukuranChunk: number   // ukuran setiap chunk dalam meter
  muatRadius: number    // radius muat chunk sekitar pemain
  hapusRadius: number   // radius hapus chunk yang terlalu jauh
}

export class ManajerChunk {
  private kamera: THREE.PerspectiveCamera
  private opsi: OpsiChunk
  private chunkMuatan: Map<string, THREE.Object3D> = new Map()
  private pemuat: (chunkKey: string) => Promise<THREE.Object3D>
  private pembuang: (objek: THREE.Object3D) => void

  constructor(
    kamera: THREE.PerspectiveCamera,
    pemuat: (chunkKey: string) => Promise<THREE.Object3D>,
    pembuang: (objek: THREE.Object3D) => void,
    opsi: Partial<OpsiChunk> = {}
  ) {
    this.kamera = kamera
    this.pemuat = pemuat
    this.pembuang = pembuang
    this.opsi = {
      ukuranChunk: 200,
      muatRadius: 400,
      hapusRadius: 600,
      ...opsi,
    }
  }

  /** Konversi posisi menjadi key chunk */
  private posisiKeKey(x: number, z: number): string {
    const cx = Math.floor(x / this.opsi.ukuranChunk)
    const cz = Math.floor(z / this.opsi.ukuranChunk)
    return `${cx},${cz}`
  }

  /** Perbarui chunk berdasarkan posisi kamera */
  async perbarui(scene: THREE.Scene): Promise<void> {
    const cx = Math.floor(this.kamera.position.x / this.opsi.ukuranChunk)
    const cz = Math.floor(this.kamera.position.z / this.opsi.ukuranChunk)

    const muatKunci = new Set<string>()

    // Muat chunk di radius muat
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const kunci = this.posisiKeKey(
          (cx + dx) * this.opsi.ukuranChunk,
          (cz + dz) * this.opsi.ukuranChunk
        )
        muatKunci.add(kunci)

        if (!this.chunkMuatan.has(kunci)) {
          try {
            const chunk = await this.pemuat(kunci)
            scene.add(chunk)
            this.chunkMuatan.set(kunci, chunk)
          } catch (e) {
            console.warn(`Gagal muat chunk ${kunci}:`, e)
          }
        }
      }
    }

    // Hapus chunk yang terlalu jauh
    for (const [kunci, objek] of this.chunkMuatan) {
      if (!muatKunci.has(kunci)) {
        const jarak = objek.position.distanceTo(this.kamera.position)
        if (jarak > this.opsi.hapusRadius) {
          this.pembuang(objek)
          scene.remove(objek)
          this.chunkMuatan.delete(kunci)
        }
      }
    }
  }

  dapatkanJumlahChunk(): number {
    return this.chunkMuatan.size
  }
}

// ============================================================
// 4. PENGATURAN OPTIMASI GABUNGAN
// ============================================================

export interface PengaturanOptimasi {
  lod: boolean
  viewDependent: boolean
  chunkLoading: boolean
  frustumCulling: boolean
  jarakCulling: number
}

export const PENGATURAN_OPTIMASI_DEFAULT: PengaturanOptimasi = {
  lod: true,
  viewDependent: true,
  chunkLoading: false, // default mati karena perlu pemuat chunk kustom
  frustumCulling: true,
  jarakCulling: 800,
}

// ============================================================
// 8. PENGURANGAN DAUN (FOLIAGE CULLING)
// Menyembunyikan daun/pohon yang terlalu jauh dari kamera
// agar beban render lebih ringan tanpa mengurangi visual dekat
// ============================================================

export interface OpsiDaun {
  /** Regex nama mesh yang dianggap daun / pohon / rumput */
  polaNama: RegExp
  /** Jarak maksimal daun masih ditampilkan (meter) */
  jarakMaks: number
}

export const OPSI_DAUN_DEFAULT: OpsiDaun = {
  polaNama: /daun|leaf|leaves|foliage|pohon|tree|bush|semak|rumput|grass/i,
  jarakMaks: 250,
}

/**
 * Kumpulkan semua mesh daun dari model. Panggil sekali setelah model dimuat.
 */
export function kumpulkanDaun(
  model: THREE.Object3D,
  opsi: Partial<OpsiDaun> = {},
): THREE.Mesh[] {
  const { polaNama = OPSI_DAUN_DEFAULT.polaNama } = opsi
  const daun: THREE.Mesh[] = []
  model.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (mesh.isMesh && polaNama.test(mesh.name)) {
      daun.push(mesh)
    }
  })
  return daun
}

/**
 * Terapkan culling daun berdasarkan jarak ke kamera. Panggil setiap frame.
 * Daun di luar jarakMaks akan disembunyikan (visible = false).
 */
export function terapkanCullingDaun(
  daun: THREE.Mesh[],
  kamera: THREE.Camera,
  jarakMaks: number,
): void {
  const kamPos = kamera.position
  const buffer = 20 // buffer 20 m agar objek tidak berkedip di tepat batas
  for (const mesh of daun) {
    const jarak = mesh.position.distanceTo(kamPos)
    // Hysteresis: jika sudah tampil, biarkan tampil sampai melewati jarakMaks + buffer.
    // Jika sudah sembunyikan, baru tampil jika kembali dalam jarakMaks.
    const sudahTampil = mesh.visible
    if (sudahTampil) {
      mesh.visible = jarak <= jarakMaks + buffer
    } else {
      mesh.visible = jarak <= jarakMaks
    }
  }
}

// ============================================================
// 5. FPS MONITOR
// Menampilkan FPS real-time di pojok layar untuk mengukur hasil optimasi
// ============================================================

export class FPSMonitor {
  private elemen: HTMLElement
  private frame = 0
  private waktuTerakhir = performance.now()
  private aktip = true

  constructor(opsi: {
    posisikan?: 'kanan-atas' | 'kiri-atas' | 'kanan-bawah' | 'kiri-bawah'
    warnaTeks?: string
    warnaLatar?: string
  } = {}) {
    const {
      posisikan = 'kanan-atas',
      warnaTeks = '#0f0',
      warnaLatar = 'rgba(0,0,0,0.7)',
    } = opsi

    this.elemen = document.createElement('div')
    this.elemen.id = 'fps-monitor'
    Object.assign(this.elemen.style, {
      position: 'fixed',
      padding: '6px 10px',
      background: warnaLatar,
      color: warnaTeks,
      fontFamily: 'monospace',
      fontSize: '13px',
      borderRadius: '6px',
      pointerEvents: 'none',
      zIndex: '10000',
      ...(posisikan === 'kanan-atas' ? { top: '10px', right: '10px' } : {}),
      ...(posisikan === 'kiri-atas' ? { top: '10px', left: '10px' } : {}),
      ...(posisikan === 'kanan-bawah' ? { bottom: '10px', right: '10px' } : {}),
      ...(posisikan === 'kiri-bawah' ? { bottom: '10px', left: '10px' } : {}),
    })
    document.body.appendChild(this.elemen)
  }

  tick(): void {
    if (!this.aktip) return
    this.frame++
    const sekarang = performance.now()
    if (sekarang - this.waktuTerakhir >= 1000) {
      this.elemen.textContent = `FPS: ${this.frame}`
      this.frame = 0
      this.waktuTerakhir = sekarang
    }
  }

  setAktif(aktif: boolean): void {
    this.aktip = aktif
    this.elemen.style.display = aktif ? '' : 'none'
  }

  hapus(): void {
    this.elemen.remove()
  }
}

// ============================================================
// 6. INSTANCED MESH
// Menggabungkan banyak objek serupa (pohon, pagar, lampu jalan)
// menjadi satu draw call untuk mengurangi beban CPU/GPU
// ============================================================

export interface OpsiInstanced {
  geometri: THREE.BufferGeometry
  material: THREE.Material
  jumlah: number
  matriks: Float32Array
}

export function buatInstancedMesh(opsi: OpsiInstanced): THREE.InstancedMesh {
  const instanced = new THREE.InstancedMesh(
    opsi.geometri,
    opsi.material,
    opsi.jumlah,
  )
  instanced.instanceMatrix.set(opsi.matriks)
  instanced.instanceMatrix.needsUpdate = true
  instanced.frustumCulled = true
  instanced.castShadow = true
  instanced.receiveShadow = true
  return instanced
}

// ============================================================
// 7. LEVEL OF DETAIL (LOD) PADA MODEL YANG SUDAH DIMUAT
// Menerapkan LOD otomatis ke mesh dalam model GLB berdasarkan jumlah vertex
// ============================================================

export interface OpsiLODModel {
  /** Mesh yang akan dikonversi ke LOD */
  mesh: THREE.Mesh
  /** Jarak perpindahan ke level detail lebih rendah */
  jarakJauh: number
  /** Faktor simplifikasi geometri (0.5 = setengah vertex) */
  faktorDetail?: number
}

/**
 * Membuat objek LOD dari satu mesh.
 * Level dekat = geometri asli, level jauh = geometri yang dikurangi vertex-nya.
 * Catatan: Three.js tidak memiliki geometry decimation bawaan, jadi level jauh
 * menggunakan geometri asli dengan draw range dipendek. Untuk hasil terbaik,
 * gunakan model GLB yang sudah memiliki versi LOD terpisah.
 */
export function buatLODDariMesh(opsi: OpsiLODModel): THREE.LOD {
  const { mesh, jarakJauh, faktorDetail = 0.5 } = opsi
  const lod = new THREE.LOD()

  // Level dekat: geometri asli
  const dekat = mesh.clone()
  dekat.name = `${mesh.name || 'mesh'}_dekat`
  lod.addLevel(dekat, 0)

  // Level jauh: geometri yang dipersingkat (vertex dikurangi)
  const jauh = mesh.clone()
  jauh.name = `${mesh.name || 'mesh'}_jauh`
  const geoJauh = jauh.geometry
  const jumlahAsli = geoJauh.attributes.position.count
  const jumlahJauh = Math.max(3, Math.floor(jumlahAsli * faktorDetail))
  if (jumlahJauh < jumlahAsli && geoJauh.attributes.position) {
    geoJauh.setDrawRange(0, jumlahJauh)
  }
  geoJauh.computeBoundingBox()
  geoJauh.computeBoundingSphere()
  lod.addLevel(jauh, jarakJauh)

  lod.position.copy(mesh.position)
  lod.rotation.copy(mesh.rotation)
  lod.scale.copy(mesh.scale)
  lod.matrixAutoUpdate = mesh.matrixAutoUpdate

  return lod
}

/**
 * Terapkan LOD ke semua mesh dalam model yang melebihi batas vertex.
 * Mesh yang dikonversi akan diganti dengan THREE.LOD di dalam parent-nya.
 */
export function terapkanLODKeModel(
  model: THREE.Object3D,
  opsi: Partial<OpsiLODModel> & {
    /** Ambang vertex minimum agar mesh dikonversi ke LOD */
    minVertex?: number
    /** Jarak perpindahan default ke level jauh */
    jarakJauh?: number
  } = {},
): number {
  const { minVertex = 500, jarakJauh = 200 } = opsi
  let diterapkan = 0

  model.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh || !mesh.parent) return
    const geometri = mesh.geometry
    const posisi = geometri.attributes.position
    if (!posisi || posisi.count < minVertex) return

    const lod = buatLODDariMesh({
      mesh,
      jarakJauh: opsi.jarakJauh ?? jarakJauh,
      faktorDetail: opsi.faktorDetail,
    })

    const induk = mesh.parent
    const indeks = induk.children.indexOf(mesh)
    if (indeks >= 0) {
      induk.children.splice(indeks, 1, lod)
      lod.parent = induk
      mesh.parent = null
      mesh.geometry.dispose()
      diterapkan++
    }
  })

  return diterapkan
}
