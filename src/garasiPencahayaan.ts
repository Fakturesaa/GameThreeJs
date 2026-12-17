import * as THREE from 'three'
import { LAMPU_GANTUNG } from './garasiLingkungan.ts'

/**
 * Pencahayaan showroom garasi: lampu sorot utama (bayangan), lampu isi,
 * aksen neon berwarna, dan peta lingkungan PMREM dariCubeCamera untuk
 * refleksi bodi mobil.
 */

export interface PencahayaanGarasi {
  grup: THREE.Group
  petaLingkungan: THREE.Texture
  targetLingkungan: THREE.WebGLRenderTarget
  perbarui: (waktu: number) => void
  dispose: () => void
}

export function buatPencahayaanGarasi(
  renderer: THREE.WebGLRenderer,
  adegan: THREE.Scene,
  opsi: { mobile: boolean },
): PencahayaanGarasi {
  const grup = new THREE.Group()
  grup.name = 'PencahayaanGarasi'
  const mobile = opsi.mobile

  const hemi = new THREE.HemisphereLight(0xa6c1e6, 0x352e28, mobile ? 0.56 : 0.48)
  grup.add(hemi)

  const buatSorot = (o: {
    posisi: readonly [number, number, number]
    target: readonly [number, number, number]
    warna: number
    intensitas: number
    sudut: number
    penumbra: number
    bayangan?: boolean
    ukuranPeta?: number
  }): THREE.SpotLight => {
    const lampu = new THREE.SpotLight(o.warna, o.intensitas, 20, o.sudut, o.penumbra, 2)
    lampu.position.set(o.posisi[0], o.posisi[1] - 0.08, o.posisi[2])
    lampu.target.position.set(o.target[0], o.target[1], o.target[2])
    if (o.bayangan) {
      const ukuran = o.ukuranPeta ?? (mobile ? 1024 : 2048)
      lampu.castShadow = true
      lampu.shadow.mapSize.set(ukuran, ukuran)
      lampu.shadow.camera.near = 0.6
      lampu.shadow.camera.far = 16
      lampu.shadow.bias = -0.00035
      lampu.shadow.normalBias = 0.022
      lampu.shadow.camera.updateProjectionMatrix()
    }
    grup.add(lampu)
    grup.add(lampu.target)
    return lampu
  }

  // Lampu kunci: lampu gantung depan-kiri.
  const intensitasKunci = mobile ? 94 : 104
  const kunci = buatSorot({
    posisi: LAMPU_GANTUNG[0], target: [0, 0.72, 0], warna: 0xffe9cc,
    intensitas: intensitasKunci, sudut: 0.62, penumbra: 0.55, bayangan: true,
    ukuranPeta: mobile ? 1024 : 2048,
  })
  // Lampu rim: lampu gantung belakang-kanan (kontras biru dingin).
  buatSorot({
    posisi: LAMPU_GANTUNG[1], target: [0, 0.86, 0], warna: 0x9fcbff,
    intensitas: mobile ? 62 : 78, sudut: 0.68, penumbra: 0.65, bayangan: !mobile,
    ukuranPeta: 1024,
  })
  // Lampu isi depan-kanan & belakang-kiri.
  buatSorot({
    posisi: LAMPU_GANTUNG[3], target: [0, 0.78, 0], warna: 0xffe3c0,
    intensitas: 36, sudut: 0.72, penumbra: 0.72,
  })
  buatSorot({
    posisi: LAMPU_GANTUNG[2], target: [0, 0.8, 0], warna: 0xb9d5ff,
    intensitas: 30, sudut: 0.72, penumbra: 0.72,
  })

  // Lampu sorot dinding (wall wash): menerangi mural, rolling door, dan
  // properti tanpa menambah silau pada bodi mobil di tengah ruangan.
  buatSorot({
    posisi: [-3.6, 5.72, -1.2], target: [-10, 2.5, -1.2], warna: 0xdfe9ff,
    intensitas: mobile ? 54 : 62, sudut: 0.95, penumbra: 1,
  })
  buatSorot({
    posisi: [0, 5.72, -3.2], target: [0, 2.2, -8], warna: 0xe4edff,
    intensitas: mobile ? 58 : 70, sudut: 1.0, penumbra: 1,
  })
  if (!mobile) {
    buatSorot({
      posisi: [3.6, 5.72, 1.1], target: [10, 2.6, 1.1], warna: 0xffe9d2,
      intensitas: 58, sudut: 0.95, penumbra: 1,
    })
    buatSorot({
      posisi: [0, 5.72, 3.2], target: [0, 2.6, 8], warna: 0xffe9d2,
      intensitas: 38, sudut: 1.0, penumbra: 1,
    })
  }

  // Aksen neon khusus desktop: cyan (kiri), oranye (kanan), magenta (depan).
  let aksenCyan: THREE.PointLight | null = null
  let aksenOranye: THREE.PointLight | null = null
  let aksenMagenta: THREE.PointLight | null = null
  if (!mobile) {
    aksenCyan = new THREE.PointLight(0x3fd8ff, 9, 9, 2)
    aksenCyan.position.set(-9.1, 4.25, -0.4)
    aksenOranye = new THREE.PointLight(0xff6a2a, 7, 8, 2)
    aksenOranye.position.set(9.1, 4.3, 0.9)
    aksenMagenta = new THREE.PointLight(0xff3fa4, 9, 9, 2)
    aksenMagenta.position.set(6.6, 4.9, 7.1)
    grup.add(aksenCyan, aksenOranye, aksenMagenta)
  }

  // Masukkan lampu ke scene sebelum merekam kubemap agar ikut tertangkap.
  adegan.add(grup)

  // Peta lingkungan: rekam kubemap dari tengah ruangan saat lampu menyala.
  const sceneLingkungan = adegan
  if (!sceneLingkungan.background) sceneLingkungan.background = new THREE.Color(0x06080c)
  const ukuranKubus = mobile ? 128 : 256
  const targetKubus = new THREE.WebGLCubeRenderTarget(ukuranKubus, {
    type: THREE.HalfFloatType,
    generateMipmaps: false,
  })
  const kameraKubus = new THREE.CubeCamera(0.25, 30, targetKubus)
  kameraKubus.position.set(0, 1.5, 0)
  targetKubus.texture.colorSpace = THREE.LinearSRGBColorSpace
  kameraKubus.update(renderer, sceneLingkungan)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const targetLingkungan = pmrem.fromCubemap(targetKubus.texture)
  const petaLingkungan = targetLingkungan.texture
  pmrem.dispose()
  targetKubus.dispose()

  const dispose = (): void => {
    targetLingkungan.dispose()
  }

  function perbarui(waktu: number): void {
    const kedip = Math.sin(waktu * 41.7) * Math.sin(waktu * 17.3) * Math.sin(waktu * 3.7)
    const nyala = kedip > 0.8 ? 0.3 : 1
    if (aksenMagenta) aksenMagenta.intensity = 9 * nyala
    if (aksenCyan) aksenCyan.intensity = 9 * (0.9 + Math.sin(waktu * 1.6) * 0.1)
    // Sedikit napas pada lampu kunci agar suasana tidak beku.
    kunci.intensity = intensitasKunci * (0.985 + Math.sin(waktu * 0.9) * 0.015)
  }

  return { grup, petaLingkungan, targetLingkungan, perbarui, dispose }
}
