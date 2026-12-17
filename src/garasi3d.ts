import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { buatLingkunganGarasi, UKURAN_GARASI, type LingkunganGarasi } from './garasiLingkungan.ts'
import { buatPencahayaanGarasi, type PencahayaanGarasi } from './garasiPencahayaan.ts'
import { KameraGarasi, type PresetKamera, type StatusKamera } from './garasiKamera.ts'
import { ShowroomMobil } from './garasiMobil.ts'
import type { SpekGarasi } from './jenis.ts'

/**
 * Orkestrator garasi 3D: scene, composer bloom + color grade, loop render,
 * dan jembatan ke panel UI. Memakai renderer & kanvas yang sama dengan game.
 */

const ShaderLulus = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    waktu: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float waktu;
    varying vec2 vUv;

    float acak(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec3 warna = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(warna, vec3(0.2126, 0.7152, 0.0722));
      warna = mix(vec3(luma), warna, 1.1);
      warna = (warna - 0.5) * 1.04 + 0.5;

      vec3 dingin = vec3(0.95, 0.98, 1.045);
      vec3 hangat = vec3(1.035, 1.0, 0.962);
      warna *= mix(dingin, hangat, smoothstep(0.24, 0.86, luma));

      vec2 arah = (vUv - 0.5) * vec2(1.0, 0.92);
      float v = smoothstep(0.4, 0.9, length(arah));
      warna *= 1.0 - v * 0.3;

      warna += (acak(vUv * 917.0 + waktu * 41.0) - 0.5) * 0.01;
      gl_FragColor = vec4(max(warna, 0.0), 1.0);
    }
  `,
}

export interface OpsiGarasi3D {
  renderer: THREE.WebGLRenderer
  /** Elemen tempat pointer/wheel kamera dipasang (viewport 3D). */
  wadah: HTMLElement
  onProgres?: (selesai: number, total: number) => void
  onKamera?: (status: StatusKamera) => void
}

export class Garasi3D {
  private readonly renderer: THREE.WebGLRenderer
  private readonly wadah: HTMLElement
  private readonly onProgres?: (selesai: number, total: number) => void
  private readonly onKamera?: (status: StatusKamera) => void
  private readonly scene = new THREE.Scene()
  private lingkungan: LingkunganGarasi | null = null
  private pencahayaan: PencahayaanGarasi | null = null
  private kamera: KameraGarasi | null = null
  private mobil: ShowroomMobil | null = null
  private komposer: EffectComposer | null = null
  private bloom: UnrealBloomPass | null = null
  private lulusWarna: ShaderPass | null = null
  private muatan: Promise<void> | null = null
  private _siap = false
  private galatMuat: string | null = null
  private waktu = 0
  private lebar = 0
  private tinggi = 0
  private dpr = 0
  private frameBayangan = 3
  private transisiSebelumnya = false
  private batasDpr = 1.75

  constructor(opsi: OpsiGarasi3D) {
    this.renderer = opsi.renderer
    this.wadah = opsi.wadah
    this.onProgres = opsi.onProgres
    this.onKamera = opsi.onKamera
  }

  get siap(): boolean {
    return this._siap
  }

  get galat(): string | null {
    return this.galatMuat
  }

  /** Mulai memuat aset & menyiapkan scene (idempoten). */
  muat(): Promise<void> {
    if (!this.muatan) {
      this.muatan = this.siapkan().catch((galat: unknown) => {
        this.galatMuat = galat instanceof Error ? galat.message : String(galat)
        this.muatan = null
        throw galat
      })
    }
    return this.muatan
  }

  private async siapkan(): Promise<void> {
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || window.innerWidth < 760
    // Batasi resolusi internal composer garasi agar tetap ringan di perangkat
    // ber-DPR tinggi; hasil akhir tetap di-upscale ke kanvas penuh.
    this.batasDpr = mobile ? 1.25 : 1.75

    this.scene.background = new THREE.Color(0x05070b)

    this.lingkungan = buatLingkunganGarasi(aniso)
    this.scene.add(this.lingkungan.grup)

    // Pencahayaan + peta lingkungan (kubemap direkam sebelum mobil masuk).
    this.pencahayaan = buatPencahayaanGarasi(this.renderer, this.scene, { mobile })
    this.scene.environment = this.pencahayaan.petaLingkungan
    this.scene.environmentIntensity = mobile ? 0.46 : 0.52

    const mobil = new ShowroomMobil({ induk: this.scene, yPlatform: UKURAN_GARASI.tinggiPlatform })
    await mobil.muatSemua(this.onProgres)
    this.mobil = mobil

    this.kamera = new KameraGarasi(this.wadah, {
      batas: this.lingkungan.batas,
      collider: this.lingkungan.collider,
      target: new THREE.Vector3(0, 0.74, 0),
      onUbah: this.onKamera,
    })
    this.kamera.aturAspek(Math.max(0.2, this.wadah.clientWidth / Math.max(1, this.wadah.clientHeight)))

    const komposer = new EffectComposer(this.renderer)
    komposer.addPass(new RenderPass(this.scene, this.kamera.kamera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), mobile ? 0.16 : 0.19, 0.42, 0.92)
    komposer.addPass(this.bloom)
    komposer.addPass(new OutputPass())
    this.lulusWarna = new ShaderPass(ShaderLulus)
    komposer.addPass(this.lulusWarna)
    this.komposer = komposer
    this.lebar = 0
    this.tinggi = 0
    this.dpr = 0
    this.sinkronUkuran(true)

    this._siap = true
  }

  private sinkronUkuran(paksa = false): void {
    if (!this.komposer || !this.kamera) return
    const kanvas = this.renderer.domElement
    const lebar = Math.max(1, kanvas.clientWidth)
    const tinggi = Math.max(1, kanvas.clientHeight)
    const dpr = Math.min(this.renderer.getPixelRatio(), this.batasDpr)
    if (!paksa && lebar === this.lebar && tinggi === this.tinggi && dpr === this.dpr) return
    this.lebar = lebar
    this.tinggi = tinggi
    this.dpr = dpr
    this.komposer.setPixelRatio(dpr)
    this.komposer.setSize(lebar, tinggi)
    this.kamera.aturAspek(lebar / tinggi)
  }

  /* ------------------------------ Kontrol UI ------------------------------ */

  tampilkanMobil(spek: SpekGarasi, arah: -1 | 0 | 1): boolean {
    if (!this._siap || !this.mobil) return false
    const hasil = this.mobil.tampilkan(spek.mobil, spek, arah)
    if (hasil) this.frameBayangan = Math.max(this.frameBayangan, 2)
    return hasil
  }

  perbaruiWarna(warna: string): void {
    this.mobil?.perbaruiWarna(warna)
  }

  perbaruiSpek(spek: SpekGarasi): void {
    this.mobil?.perbaruiSpek(spek)
    this.frameBayangan = Math.max(this.frameBayangan, 2)
  }

  aturPreset(preset: PresetKamera): void {
    this.kamera?.aturPreset(preset)
  }

  setAutoRotate(aktif: boolean): void {
    this.kamera?.setAutoRotate(aktif)
  }

  get autoRotate(): boolean {
    return this.kamera?.autoRotate ?? false
  }

  get statusKamera(): StatusKamera | null {
    return this.kamera?.status ?? null
  }

  resetKamera(): void {
    this.kamera?.reset()
  }

  /* -------------------------------- Render -------------------------------- */

  render(dt: number): void {
    if (!this._siap || !this.komposer || !this.kamera || !this.mobil || !this.lingkungan || !this.pencahayaan) {
      return
    }
    const kanvas = this.renderer.domElement
    // Jika kanvas belum punya ukuran (mis. masih tersembunyi), lewati dulu.
    if (kanvas.clientWidth < 2 || kanvas.clientHeight < 2) return
    this.sinkronUkuran()

    const langkah = Math.min(dt, 0.05)
    this.waktu += langkah
    this.frameBayangan = Math.max(0, this.frameBayangan - 1)

    this.lingkungan.perbarui(this.waktu)
    this.pencahayaan.perbarui(this.waktu)
    this.mobil.perbarui(langkah)
    this.kamera.perbarui(langkah)
    if (this.lulusWarna) this.lulusWarna.uniforms.waktu.value = this.waktu

    const sedangTransisi = this.mobil.sedangTransisi
    if (this.transisiSebelumnya && !sedangTransisi) {
      // Satu pembaruan bayangan lagi untuk pose akhir setelah transisi selesai.
      this.frameBayangan = Math.max(this.frameBayangan, 2)
    }
    this.transisiSebelumnya = sedangTransisi

    // Bayangan hanya diperbarui saat transisi/awal untuk menghemat GPU.
    const autoBayangan = this.renderer.shadowMap.autoUpdate
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = this.renderer.shadowMap.needsUpdate
      || this.frameBayangan > 0
      || sedangTransisi

    const eksposurLama = this.renderer.toneMappingExposure
    this.renderer.toneMappingExposure = 1.0
    this.komposer.render(langkah)
    this.renderer.toneMappingExposure = eksposurLama
    this.renderer.shadowMap.autoUpdate = autoBayangan
  }

  dispose(): void {
    this.kamera?.dispose()
    this.mobil?.dispose()
    this.lingkungan?.dispose()
    this.pencahayaan?.dispose()
    this.komposer?.dispose()
    this._siap = false
  }
}
