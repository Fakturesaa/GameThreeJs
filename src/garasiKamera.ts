import * as THREE from 'three'
import type { BatasRuang } from './garasiLingkungan.ts'
import type { KotakTabrakan } from './garasiAset.ts'

/**
 * Kamera showroom third-person: orbit dengan drag, zoom roda/pinch, inertia,
 * putar otomatis, preset sudut pandang, serta collision terhadap batas ruang
 * dan kotak properti agar kamera tidak menembus dinding atau objek.
 */

export type PresetKamera = 'tiga-suku' | 'depan' | 'samping' | 'belakang' | 'atas'

interface NilaiPreset {
  theta: number
  elev: number
  radius: number
}

const PRESET: Record<PresetKamera, NilaiPreset> = {
  'tiga-suku': { theta: 0.62, elev: 0.2, radius: 7.0 },
  depan: { theta: 0, elev: 0.13, radius: 6.5 },
  samping: { theta: Math.PI / 2, elev: 0.15, radius: 6.9 },
  belakang: { theta: Math.PI, elev: 0.2, radius: 6.9 },
  atas: { theta: 0.62, elev: 0.96, radius: 5.5 },
}

const ELEV_MIN = 0.035
const ELEV_MAX = 1.15
const RADIUS_MIN = 3.1
const RADIUS_MAX = 9.2
const MARGIN_DINDING = 0.28
const MARGIN_PROP = 0.32

export interface StatusKamera {
  auto: boolean
  preset: PresetKamera | null
}

export interface OpsiKameraGarasi {
  batas: BatasRuang
  collider: KotakTabrakan[]
  target?: THREE.Vector3
  onUbah?: (status: StatusKamera) => void
}

export class KameraGarasi {
  readonly kamera: THREE.PerspectiveCamera
  autoRotate = true

  private readonly dom: HTMLElement
  private readonly batas: BatasRuang
  private readonly collider: KotakTabrakan[]
  private readonly target = new THREE.Vector3(0, 0.78, 0)
  private readonly onUbah?: (status: StatusKamera) => void
  private presetAktif: PresetKamera | null = 'tiga-suku'

  private theta = PRESET['tiga-suku'].theta
  private elev = PRESET['tiga-suku'].elev
  private radius = PRESET['tiga-suku'].radius
  private thetaTujuan = this.theta
  private elevTujuan = this.elev
  private radiusTujuan = this.radius
  private kecepatanTheta = 0
  private kecepatanElev = 0
  private skalaAspek = 1
  private aspek = 1.6

  private pointer = new Map<number, { x: number; y: number }>()
  private pointerUtama: number | null = null
  private jarakPinch = 0
  private terakhirGerak = 0
  private waktu = 0

  constructor(dom: HTMLElement, opsi: OpsiKameraGarasi) {
    this.dom = dom
    this.batas = opsi.batas
    this.collider = opsi.collider
    this.onUbah = opsi.onUbah
    if (opsi.target) this.target.copy(opsi.target)
    this.kamera = new THREE.PerspectiveCamera(40, 1.6, 0.1, 60)
    this.kamera.position.set(3.9, 2.2, 5.6)

    dom.addEventListener('pointerdown', this.onPointerDown)
    dom.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('pointerup', this.onPointerUp)
    dom.addEventListener('pointercancel', this.onPointerUp)
    dom.addEventListener('wheel', this.onWheel, { passive: false })
    dom.addEventListener('dblclick', this.onDoubleClick)
    dom.addEventListener('contextmenu', this.onContextMenu)
  }

  get status(): StatusKamera {
    return { auto: this.autoRotate, preset: this.presetAktif }
  }

  private lapor(): void {
    this.onUbah?.({ auto: this.autoRotate, preset: this.presetAktif })
  }

  setAutoRotate(aktif: boolean): void {
    this.autoRotate = aktif
    this.lapor()
  }

  aturPreset(preset: PresetKamera): void {
    const nilai = PRESET[preset]
    this.thetaTujuan = this.thetaTujuan + selisihSudut(this.thetaTujuan, nilai.theta)
    this.elevTujuan = nilai.elev
    this.radiusTujuan = nilai.radius
    this.kecepatanTheta = 0
    this.kecepatanElev = 0
    this.autoRotate = false
    this.presetAktif = preset
    this.lapor()
  }

  reset(): void {
    this.aturPreset('tiga-suku')
    this.autoRotate = true
    this.lapor()
  }

  aturAspek(aspek: number, fovTinggi = 0): void {
    this.aspek = Math.max(0.2, aspek)
    const potret = this.aspek < 0.85
    this.skalaAspek = potret ? Math.min(1.4, 0.9 / this.aspek + 0.3) : 1
    this.kamera.fov = fovTinggi > 0 ? fovTinggi : potret ? 58 : 38
    this.kamera.aspect = this.aspek
    if (potret) {
      // Lensa shift vertikal agar mobil tampil di area tengah-atas dan tidak
      // tertutup kartu info di bagian bawah layar potret.
      const tinggi = 1000
      const lebar = Math.round(tinggi * this.aspek)
      this.kamera.setViewOffset(lebar, tinggi, 0, Math.round(tinggi * 0.09), lebar, tinggi)
    } else {
      this.kamera.clearViewOffset()
    }
    this.kamera.updateProjectionMatrix()
  }

  perbarui(dt: number): void {
    this.waktu += dt
    const langkah = Math.min(dt, 0.05)

    if (this.pointerUtama === null) {
      // Inersia setelah drag dilepas.
      const redam = Math.exp(-4.2 * langkah)
      this.thetaTujuan += this.kecepatanTheta * langkah
      this.elevTujuan = THREE.MathUtils.clamp(this.elevTujuan + this.kecepatanElev * langkah, ELEV_MIN, ELEV_MAX)
      this.kecepatanTheta *= redam
      this.kecepatanElev *= redam
    }

    if (this.autoRotate && this.pointerUtama === null) {
      this.thetaTujuan += langkah * 0.17
      this.elevTujuan += (PRESET['tiga-suku'].elev - this.elevTujuan) * (1 - Math.exp(-0.6 * langkah))
    }

    const halus = 1 - Math.exp(-(this.pointerUtama !== null ? 16 : 8) * langkah)
    this.theta += selisihSudut(this.theta, this.thetaTujuan) * halus
    this.elev += (this.elevTujuan - this.elev) * halus
    this.radius += (this.radiusTujuan * this.skalaAspek - this.radius) * halus

    this.tempatkan()
  }

  private tempatkan(): void {
    const elev = THREE.MathUtils.clamp(this.elev, ELEV_MIN, ELEV_MAX)
    const cosE = Math.cos(elev)
    const arah = new THREE.Vector3(
      Math.sin(this.theta) * cosE,
      Math.sin(elev),
      Math.cos(this.theta) * cosE,
    )
    // Jarak maksimum agar kamera tetap di dalam ruangan.
    let jauh = this.radius
    const b = this.batas
    const hitungBatas = (asal: number, d: number, min: number, maks: number) => {
      if (d > 1e-6) jauh = Math.min(jauh, (maks - MARGIN_DINDING - asal) / d)
      else if (d < -1e-6) jauh = Math.min(jauh, (min + MARGIN_DINDING - asal) / d)
    }
    hitungBatas(this.target.x, arah.x, b.minX, b.maxX)
    hitungBatas(this.target.y, arah.y, b.minY, b.maxY)
    hitungBatas(this.target.z, arah.z, b.minZ, b.maxZ)
    // Collision terhadap properti besar.
    for (const kotak of this.collider) {
      const t = tembusKotak(this.target, arah, jauh, kotak, MARGIN_PROP)
      if (t < jauh) jauh = t
    }
    jauh = Math.max(1.35, jauh)
    this.kamera.position.copy(this.target).addScaledVector(arah, jauh)
    this.kamera.lookAt(this.target)
  }

  /* ------------------------------ Interaksi ------------------------------- */

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return
    this.dom.setPointerCapture(e.pointerId)
    this.pointer.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointerUtama === null) {
      this.pointerUtama = e.pointerId
      this.kecepatanTheta = 0
      this.kecepatanElev = 0
      this.terakhirGerak = this.waktu
      if (this.autoRotate || this.presetAktif) {
        this.autoRotate = false
        this.presetAktif = null
        this.lapor()
      }
    }
    if (this.pointer.size === 2) {
      const [a, b] = [...this.pointer.values()]
      this.jarakPinch = Math.hypot(a.x - b.x, a.y - b.y)
    }
    this.dom.classList.add('menggeser')
  }

  private onPointerMove = (e: PointerEvent): void => {
    const data = this.pointer.get(e.pointerId)
    if (!data) return
    const dx = e.clientX - data.x
    const dy = e.clientY - data.y
    data.x = e.clientX
    data.y = e.clientY

    if (this.pointer.size >= 2) {
      const [a, b] = [...this.pointer.values()]
      const jarak = Math.hypot(a.x - b.x, a.y - b.y)
      if (this.jarakPinch > 0) {
        this.radiusTujuan = THREE.MathUtils.clamp(this.radiusTujuan * (this.jarakPinch / Math.max(1, jarak)), RADIUS_MIN, RADIUS_MAX)
      }
      this.jarakPinch = jarak
      return
    }
    if (e.pointerId !== this.pointerUtama) return

    const faktor = 1 / Math.max(320, Math.min(window.innerWidth, window.innerHeight))
    const deltaTheta = -dx * faktor * 2.9
    const deltaElev = -dy * faktor * 2.0
    this.thetaTujuan += deltaTheta
    this.elevTujuan = THREE.MathUtils.clamp(this.elevTujuan + deltaElev, ELEV_MIN, ELEV_MAX)
    const selang = Math.max(0.008, this.waktu - this.terakhirGerak)
    this.kecepatanTheta = THREE.MathUtils.clamp(deltaTheta / selang, -3.2, 3.2)
    this.kecepatanElev = THREE.MathUtils.clamp(deltaElev / selang, -1.8, 1.8)
    this.terakhirGerak = this.waktu
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointer.has(e.pointerId)) return
    this.pointer.delete(e.pointerId)
    if (this.dom.hasPointerCapture(e.pointerId)) this.dom.releasePointerCapture(e.pointerId)
    if (e.pointerId === this.pointerUtama) {
      this.pointerUtama = this.pointer.size > 0 ? [...this.pointer.keys()][0] : null
      // Jika diam sesaat sebelum dilepas, hentikan inersia.
      if (this.waktu - this.terakhirGerak > 0.08) {
        this.kecepatanTheta = 0
        this.kecepatanElev = 0
      }
    }
    this.jarakPinch = 0
    if (this.pointer.size === 0) this.dom.classList.remove('menggeser')
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    if (this.autoRotate || this.presetAktif) {
      this.autoRotate = false
      this.presetAktif = null
      this.lapor()
    }
    const satuan = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 320 : 1
    this.radiusTujuan = THREE.MathUtils.clamp(
      this.radiusTujuan * Math.exp(e.deltaY * satuan * 0.00085),
      RADIUS_MIN,
      RADIUS_MAX,
    )
  }

  private onDoubleClick = (): void => {
    this.reset()
  }

  private onContextMenu = (e: Event): void => {
    e.preventDefault()
  }

  dispose(): void {
    this.dom.removeEventListener('pointerdown', this.onPointerDown)
    this.dom.removeEventListener('pointermove', this.onPointerMove)
    this.dom.removeEventListener('pointerup', this.onPointerUp)
    this.dom.removeEventListener('pointercancel', this.onPointerUp)
    this.dom.removeEventListener('wheel', this.onWheel)
    this.dom.removeEventListener('dblclick', this.onDoubleClick)
    this.dom.removeEventListener('contextmenu', this.onContextMenu)
  }
}

function selisihSudut(dari: number, ke: number): number {
  let d = (ke - dari) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

/** Jarak tembus sinar (origin -> arah) terhadap AABB; Infinity jika tidak kena. */
function tembusKotak(
  asal: THREE.Vector3,
  arah: THREE.Vector3,
  maks: number,
  k: KotakTabrakan,
  margin: number,
): number {
  const minX = k.x0 - margin, maxX = k.x1 + margin
  const minY = k.y0 - margin, maxY = k.y1 + margin
  const minZ = k.z0 - margin, maxZ = k.z1 + margin
  let tmin = 0
  let tmax = maks

  const uji = (o: number, d: number, mn: number, mx: number): boolean => {
    if (Math.abs(d) < 1e-7) return o >= mn && o <= mx
    let t1 = (mn - o) / d
    let t2 = (mx - o) / d
    if (t1 > t2) [t1, t2] = [t2, t1]
    tmin = Math.max(tmin, t1)
    tmax = Math.min(tmax, t2)
    return tmin <= tmax
  }
  if (!uji(asal.x, arah.x, minX, maxX)) return Infinity
  if (!uji(asal.y, arah.y, minY, maxY)) return Infinity
  if (!uji(asal.z, arah.z, minZ, maxZ)) return Infinity
  return tmin <= maks ? Math.max(0, tmin - 0.02) : Infinity
}
