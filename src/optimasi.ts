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
