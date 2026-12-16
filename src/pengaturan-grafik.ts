import * as THREE from 'three'

type PresetGrafik = 'rendah' | 'seimbang' | 'tinggi' | 'kustom'
type KualitasBayangan = 'mati' | 'rendah' | 'tinggi'

interface PengaturanGrafik {
  preset: PresetGrafik
  skalaResolusi: number
  bayangan: KualitasBayangan
}

const KUNCI_PENYIMPANAN = 'lintasan-pengaturan-grafik'
const PENGATURAN_AWAL: PengaturanGrafik = {
  preset: 'seimbang',
  skalaResolusi: 0.8,
  bayangan: 'rendah',
}

const PRESET: Record<Exclude<PresetGrafik, 'kustom'>, Omit<PengaturanGrafik, 'preset'>> = {
  rendah: { skalaResolusi: 0.6, bayangan: 'mati' },
  seimbang: { skalaResolusi: 0.8, bayangan: 'rendah' },
  tinggi: { skalaResolusi: 1, bayangan: 'tinggi' },
}

function bacaPengaturan(): PengaturanGrafik {
  try {
    const tersimpan = localStorage.getItem(KUNCI_PENYIMPANAN)
    if (!tersimpan) return { ...PENGATURAN_AWAL }

    const nilai: unknown = JSON.parse(tersimpan)
    if (typeof nilai !== 'object' || nilai === null) return { ...PENGATURAN_AWAL }

    const data = nilai as Partial<PengaturanGrafik>
    const skalaResolusi = typeof data.skalaResolusi === 'number'
      ? Math.min(1, Math.max(0.5, Math.round(data.skalaResolusi * 20) / 20))
      : PENGATURAN_AWAL.skalaResolusi
    const bayangan: KualitasBayangan = data.bayangan === 'mati' || data.bayangan === 'tinggi'
      ? data.bayangan
      : 'rendah'
    const preset: PresetGrafik = data.preset === 'rendah' || data.preset === 'seimbang' || data.preset === 'tinggi'
      ? data.preset
      : 'kustom'

    return { preset, skalaResolusi, bayangan }
  } catch {
    return { ...PENGATURAN_AWAL }
  }
}

export class PengelolaPengaturanGrafik {
  private pengaturan = bacaPengaturan()
  private dunia: THREE.Scene | null = null
  private tombolBuka = this.wajibkan<HTMLButtonElement>('#buka-pengaturan')
  private panel = this.wajibkan<HTMLElement>('#panel-grafik')
  private tombolTutup = this.wajibkan<HTMLButtonElement>('#tutup-pengaturan')
  private preset = this.wajibkan<HTMLSelectElement>('#preset-grafik')
  private skala = this.wajibkan<HTMLInputElement>('#skala-resolusi')
  private nilaiResolusi = this.wajibkan<HTMLOutputElement>('#nilai-resolusi')
  private bayangan = this.wajibkan<HTMLSelectElement>('#kualitas-bayangan')
  private tombolReset = this.wajibkan<HTMLButtonElement>('#reset-grafik')

  constructor(private renderer: THREE.WebGLRenderer) {
    this.tombolBuka.addEventListener('click', () => this.aturPanel(true))
    this.tombolTutup.addEventListener('click', () => this.aturPanel(false))
    this.preset.addEventListener('change', () => this.pilihPreset())
    this.skala.addEventListener('input', () => this.perbaruiManual())
    this.bayangan.addEventListener('change', () => this.perbaruiManual())
    this.tombolReset.addEventListener('click', () => {
      this.pengaturan = { ...PENGATURAN_AWAL }
      this.sinkronkanKontrol()
      this.terapkan()
    })
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !this.panel.hidden) this.aturPanel(false)
    })

    this.sinkronkanKontrol()
    this.terapkanResolusi()
  }

  hubungkanDunia(dunia: THREE.Scene): void {
    this.dunia = dunia
    this.terapkanBayangan()
  }

  terapkanResolusi(): void {
    const rasioPerangkat = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(rasioPerangkat * this.pengaturan.skalaResolusi)
    this.renderer.setSize(window.innerWidth, window.innerHeight, false)
  }

  private wajibkan<T extends Element>(selektor: string): T {
    const elemen = document.querySelector<T>(selektor)
    if (!elemen) throw new Error(`Elemen ${selektor} tidak ada di index.html`)
    return elemen
  }

  private aturPanel(buka: boolean): void {
    this.panel.hidden = !buka
    this.tombolBuka.setAttribute('aria-expanded', String(buka))
    if (buka) this.preset.focus()
    else this.tombolBuka.focus()
  }

  private pilihPreset(): void {
    const nama = this.preset.value as PresetGrafik
    if (nama === 'kustom') return
    this.pengaturan = { preset: nama, ...PRESET[nama] }
    this.sinkronkanKontrol()
    this.terapkan()
  }

  private perbaruiManual(): void {
    this.pengaturan.skalaResolusi = Number(this.skala.value) / 100
    this.pengaturan.bayangan = this.bayangan.value as KualitasBayangan
    this.pengaturan.preset = this.cariPreset() ?? 'kustom'
    this.sinkronkanKontrol()
    this.terapkan()
  }

  private cariPreset(): Exclude<PresetGrafik, 'kustom'> | null {
    for (const nama of ['rendah', 'seimbang', 'tinggi'] as const) {
      const nilai = PRESET[nama]
      if (nilai.skalaResolusi === this.pengaturan.skalaResolusi && nilai.bayangan === this.pengaturan.bayangan) {
        return nama
      }
    }
    return null
  }

  private sinkronkanKontrol(): void {
    this.preset.value = this.pengaturan.preset
    this.skala.value = String(Math.round(this.pengaturan.skalaResolusi * 100))
    this.nilaiResolusi.value = `${Math.round(this.pengaturan.skalaResolusi * 100)}%`
    this.bayangan.value = this.pengaturan.bayangan
  }

  private terapkan(): void {
    this.terapkanResolusi()
    this.terapkanBayangan()
    try {
      localStorage.setItem(KUNCI_PENYIMPANAN, JSON.stringify(this.pengaturan))
    } catch {
      // Grafik tetap bisa diubah meski penyimpanan browser tidak tersedia.
    }
  }

  private terapkanBayangan(): void {
    const kualitas = this.pengaturan.bayangan
    this.renderer.shadowMap.enabled = kualitas !== 'mati'
    this.renderer.shadowMap.type = kualitas === 'tinggi'
      ? THREE.PCFSoftShadowMap
      : THREE.PCFShadowMap
    if (!this.dunia || kualitas === 'mati') return

    const ukuran = kualitas === 'tinggi' ? 2048 : 1024
    this.dunia.traverse((objek) => {
      if (!(objek instanceof THREE.DirectionalLight) || !objek.castShadow) return
      if (objek.shadow.mapSize.x !== ukuran || objek.shadow.mapSize.y !== ukuran) {
        objek.shadow.map?.dispose()
        objek.shadow.map = null
        objek.shadow.mapSize.set(ukuran, ukuran)
      }
      objek.shadow.needsUpdate = true
    })
  }
}
