import * as THREE from 'three'

export class PengaturanRenderBergantungTampilan {
  private kamera: THREE.PerspectiveCamera
  private frustum = new THREE.Frustum()
  private matriks = new THREE.Matrix4()

  constructor(kamera: THREE.PerspectiveCamera) {
    this.kamera = kamera
  }

  perbarui(): void {
    this.kamera.updateProjectionMatrix()
    this.kamera.updateMatrixWorld()
    this.matriks.multiplyMatrices(
      this.kamera.projectionMatrix,
      this.kamera.matrixWorldInverse,
    )
    this.frustum.setFromProjectionMatrix(this.matriks)
  }

  terlihatDariKamera(objek: THREE.Object3D): boolean {
    if (!(objek instanceof THREE.Mesh)) return true
    return this.frustum.intersectsBox(new THREE.Box3().setFromObject(objek))
  }

  terapkanKeSemua(scene: THREE.Scene): void {
    scene.traverse((objek) => {
      if (objek instanceof THREE.Mesh) {
        objek.visible = this.terlihatDariKamera(objek)
      }
    })
  }
}

export const PENGATURAN_OPTIMASI_DEFAULT = {
  viewDependent: true,
}
