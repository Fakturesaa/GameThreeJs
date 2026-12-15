import * as THREE from 'three'

export interface PengaturanCulling {
  jarakMaks: number
  aktifkanFrustum: boolean
}

const pengaturanDefault: PengaturanCulling = {
  jarakMaks: 1500,
  aktifkanFrustum: true,
}

export class ManajerCulling {
  private kamera: THREE.PerspectiveCamera
  private frustum = new THREE.Frustum()
  private matriksProyeksi = new THREE.Matrix4()
  private pusatObjek = new THREE.Vector3()
  private opsi: PengaturanCulling
  private frameCounter = 0

  constructor(
    kamera: THREE.PerspectiveCamera,
    opsi: Partial<PengaturanCulling> = {},
  ) {
    this.kamera = kamera
    this.opsi = { ...pengaturanDefault, ...opsi }
  }

  perbarui(): void {
    // Pastikan matriks kamera ter-update
    this.kamera.updateProjectionMatrix()
    this.kamera.updateMatrixWorld()

    this.matriksProyeksi.multiplyMatrices(
      this.kamera.projectionMatrix,
      this.kamera.matrixWorldInverse,
    )
    this.frustum.setFromProjectionMatrix(this.matriksProyeksi)
    this.frameCounter++
  }

  // Aktifkan frustum culling untuk semua objek dalam scene
  aktifkanUntukSemua(scene: THREE.Scene): void {
    scene.traverse((objek) => {
      if (objek instanceof THREE.Mesh) {
        objek.frustumCulled = this.opsi.aktifkanFrustum
      }
    })
  }

  // Terapkan distance-based culling (objek terlalu jauh tidak di-render)
  terapkanJarak(scene: THREE.Scene): void {
    scene.traverse((objek) => {
      if (!(objek instanceof THREE.Mesh)) return

      // Jangan cull mobil pemain (cek seluruh parent chain)
      if (adaIndukNama(objek, 'Mobil_Pemain')) {
        objek.visible = true
        return
      }

      const mesh = objek as THREE.Mesh
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      mesh.updateWorldMatrix(true, false)
      this.pusatObjek.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld)
      const jarak = this.pusatObjek.distanceTo(this.kamera.position)
      objek.visible = jarak <= this.opsi.jarakMaks
    })
  }

  // Terapkan frustum culling manual
  terapkanFrustum(scene: THREE.Scene): void {
    if (!this.opsi.aktifkanFrustum) return

    scene.traverse((objek) => {
      if (!(objek instanceof THREE.Mesh)) return

      // Jangan cull mobil pemain (cek seluruh parent chain)
      if (adaIndukNama(objek, 'Mobil_Pemain')) {
        objek.visible = true
        return
      }

      // Jika sudah disembunyikan oleh jarak culling, jangan override
      if (!objek.visible) return

      const kotak = new THREE.Box3().setFromObject(objek)
      objek.visible = this.frustum.intersectsBox(kotak)
    })
  }

  // Gabungan semua culling (panggil setiap frame)
  terapkan(scene: THREE.Scene): void {
    // Update frustum dari kamera terlebih dahulu
    this.perbarui()

    this.terapkanJarak(scene)

    // Frustum culling hanya setiap 2 frame untuk menghemat CPU
    if (this.frameCounter % 2 === 0) {
      this.terapkanFrustum(scene)
    }
  }

  aturJarakMaks(jarak: number): void {
    this.opsi.jarakMaks = jarak
  }
}

// Cek apakah objek atau induknya memiliki nama tertentu
function adaIndukNama(objek: THREE.Object3D, namaTarget: string): boolean {
  let induk: THREE.Object3D | null = objek
  while (induk) {
    if (induk.name === namaTarget) return true
    induk = induk.parent
  }
  return false
}

