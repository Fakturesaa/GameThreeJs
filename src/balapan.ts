import * as THREE from 'three'
import type { ModeSesi } from './jenis.ts'
import { buatGerbang, silangGerbang, type Gerbang, type HasilJalur } from './jalur.ts'

export interface PesertaBalap {
  nama: string
  lap: number
  cp: number
  jarak: number
  warna?: string
}

export interface StatusBalapan {
  mode: ModeSesi
  lap: number
  lapTotal: number
  cp: number
  cpTotal: number
  waktuLap: number
  waktuTerbaik: number | null
  waktuSesi: number
  sisa: number
  skor: number
  target: number
  selesai: boolean
  hitung: number
  peserta: PesertaBalap[]
  pesan: string
}

interface SampelHantu {
  t: number
  x: number
  y: number
  z: number
  rot: number
}

const LAP_LOMBA = 3
export const LAP_BALAP_AI = 5
const DURASI_DRIFT = 90

function kunciRekor(peta: string, mode: ModeSesi): string {
  return `drift-arena-rekor:${peta}:${mode}`
}

function formatWaktu(detik: number): string {
  const menit = Math.floor(detik / 60)
  const sisa = detik - menit * 60
  return `${menit}:${sisa.toFixed(2).padStart(5, '0')}`
}

export function formatWaktuBalap(detik: number): string {
  return formatWaktu(Math.max(0, detik))
}

export class Balapan {
  private mode: ModeSesi = 'manual'
  private peta = 'arena'
  private jalur: HasilJalur | null = null
  private gerbang: Gerbang[] = []
  private mesh: THREE.Mesh[] = []
  private grup = new THREE.Group()
  private cp = 0
  private lap = 0
  private waktuLap = 0
  private waktuSesi = 0
  private jarakLap = 0
  private terbaik: number | null = null
  private selesai = false
  private hitung = 0
  private xLama = 0
  private zLama = 0
  private siap = false
  private sampel: SampelHantu[] = []
  private hantu: SampelHantu[] = []
  private akumulasi = 0
  readonly bahanAktif: THREE.MeshStandardMaterial
  readonly bahanBiasa: THREE.MeshStandardMaterial

  constructor(scene: THREE.Scene) {
    this.grup.name = 'Gerbang'
    scene.add(this.grup)
    this.bahanAktif = new THREE.MeshStandardMaterial({
      color: 0xffb42e, emissive: 0xffb42e, emissiveIntensity: 1.6, transparent: true, opacity: 0.85,
    })
    this.bahanBiasa = new THREE.MeshStandardMaterial({
      color: 0x9dffb0, emissive: 0x1c6b3a, emissiveIntensity: 0.4, transparent: true, opacity: 0.45,
    })
  }

  muat(peta: string, jalur: HasilJalur, lebar: number): Gerbang[] {
    this.peta = peta
    this.jalur = jalur
    this.gerbang = buatGerbang(jalur, lebar)
    this.gambarGerbang()
    return this.gerbang
  }

  mulai(mode: ModeSesi, x: number, z: number, hitung = 3): void {
    this.mode = mode
    this.cp = 0
    this.lap = 0
    this.waktuLap = 0
    this.waktuSesi = 0
    this.jarakLap = 0
    this.selesai = false
    this.hitung = mode === 'manual' || mode === 'showcase' ? 0 : hitung
    this.xLama = x
    this.zLama = z
    this.siap = true
    this.sampel = []
    this.akumulasi = 0
    this.terbaik = this.bacaTerbaik()
    this.hantu = this.bacaHantu()
    this.grup.visible = ['time', 'lawan', 'duel', 'daring'].includes(mode)
    this.warnaGerbang()
  }

  private bacaTerbaik(): number | null {
    try {
    const nilai = Number(localStorage.getItem(kunciRekor(this.peta, this.mode)))
    return Number.isFinite(nilai) && nilai > 0 ? nilai : null
    } catch { return null }
  }

  sembunyikan(): void { this.grup.visible = false }
  akhiri(): void { this.selesai = true }

  teleport(x: number, z: number): void { this.xLama = x; this.zLama = z }

  private bacaHantu(): SampelHantu[] {
    try {
      const mentah = JSON.parse(localStorage.getItem(`${kunciRekor(this.peta, this.mode)}:hantu`) ?? 'null') as SampelHantu[] | null
      return Array.isArray(mentah) ? mentah : []
    } catch {
      return []
    }
  }

  private gambarGerbang(): void {
    for (const m of this.mesh) {
      m.geometry.dispose()
      this.grup.remove(m)
    }
    this.mesh = []
    for (const g of this.gerbang) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1.6), this.bahanBiasa)
      mesh.position.set(g.x, g.y + 0.08, g.z)
      mesh.rotation.y = Math.atan2(g.dx, g.dz)
      mesh.scale.x = g.setengah * 2
      this.grup.add(mesh)
      this.mesh.push(mesh)
    }
  }

  private warnaGerbang(): void {
    this.mesh.forEach((mesh, i) => {
      mesh.material = i === this.cp ? this.bahanAktif : this.bahanBiasa
    })
  }

  respawn(): { x: number; z: number; arah: number } | null {
    if (!this.gerbang.length || !this.jalur) return null
    const g = this.gerbang[(this.cp + this.gerbang.length - 1) % this.gerbang.length]
    return { x: g.x + g.dx * 2, z: g.z + g.dz * 2, arah: Math.atan2(-g.dx, -g.dz) }
  }

  hantuSaat(waktu: number): SampelHantu | null {
    if (this.hantu.length < 2 || this.mode !== 'time') return null
    const t = waktu % (this.hantu[this.hantu.length - 1].t || 1)
    let i = 1
    while (i < this.hantu.length && this.hantu[i].t < t) i++
    const b = this.hantu[Math.min(i, this.hantu.length - 1)]
    const a = this.hantu[Math.max(0, i - 1)]
    const u = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t)
    return {
      t,
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
      z: a.z + (b.z - a.z) * u,
      rot: a.rot + Math.atan2(Math.sin(b.rot - a.rot), Math.cos(b.rot - a.rot)) * u,
    }
  }

  perbarui(
    dt: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    skor: number,
    lawan: PesertaBalap[],
    dijeda: boolean,
  ): StatusBalapan {
    const lapTotal = this.mode === 'lawan' ? LAP_BALAP_AI : LAP_LOMBA
    let langkah = dt
    if (!dijeda && this.hitung > 0) {
      langkah = Math.max(0, dt - this.hitung)
      this.hitung = Math.max(0, this.hitung - dt)
    }
    const jalan = this.hitung <= 0 && !dijeda && !this.selesai && this.mode !== 'showcase' && this.mode !== 'manual'
    if (jalan) {
      this.waktuSesi += langkah
      this.waktuLap += langkah
      this.jarakLap += Math.hypot(x - this.xLama, z - this.zLama)
      if (this.siap && this.gerbang.length && (this.mode === 'time' || this.mode === 'lawan' || this.mode === 'duel' || this.mode === 'daring' || this.mode === 'manual')) {
        const g = this.gerbang[this.cp]
        if (g && silangGerbang(g, this.xLama, this.zLama, x, z)) {
          const terakhir = this.cp === this.gerbang.length - 1
          const cukupJauh = this.jarakLap > (this.jalur?.panjang ?? 80) * 0.45
          this.cp = (this.cp + 1) % this.gerbang.length
          if (terakhir && (cukupJauh || !this.jalur?.tertutup)) {
            this.lap += 1
            this.simpanLap()
            this.waktuLap = 0
            this.jarakLap = 0
            if (this.lap >= lapTotal) {
              this.selesai = true
            }
          }
          this.warnaGerbang()
        }
      }
      if (this.mode === 'drift' && this.waktuSesi >= DURASI_DRIFT) this.selesai = true
      if (this.mode === 'time') this.rekam(this.waktuLap, x, y, z, rot)
    }
    this.xLama = x
    this.zLama = z
    this.siap = true

    if (this.mode === 'lawan' && lawan.some(p => p.lap >= lapTotal)) this.selesai = true
    const pemain: PesertaBalap = {
      nama: 'KAMU',
      lap: this.lap,
      cp: this.cp,
      jarak: this.jarakKeCp(x, z),
      warna: '#ffb42e',
    }
    const peserta = [pemain, ...lawan].sort((a, b) => b.lap - a.lap || b.cp - a.cp || a.jarak - b.jarak)
    const target = this.peta === 'teluk' ? 8000 : 15000
    let pesan = ''
    if (this.hitung > 0) pesan = String(Math.ceil(this.hitung))
    else if (this.selesai && this.mode === 'drift') {
      pesan = skor >= target ? 'TARGET DRIFT TERCAPAI' : 'WAKTU DRIFT HABIS'
    } else if (this.selesai && this.mode === 'time') pesan = 'TIME ATTACK SELESAI'
    else if (this.selesai) pesan = peserta[0]?.nama === 'KAMU' ? 'KAMU MENANG' : `${peserta[0]?.nama ?? 'LAWAN'} MENANG`

    return {
      mode: this.mode,
      lap: Math.min(lapTotal, this.lap + (this.mode === 'drift' ? 0 : 1)),
      lapTotal: this.mode === 'drift' || this.mode === 'manual' ? 0 : lapTotal,
      cp: this.cp + 1,
      cpTotal: this.gerbang.length,
      waktuLap: this.waktuLap,
      waktuTerbaik: this.terbaik,
      waktuSesi: this.waktuSesi,
      sisa: Math.max(0, DURASI_DRIFT - this.waktuSesi),
      skor,
      target,
      selesai: this.selesai,
      hitung: this.hitung,
      peserta,
      pesan,
    }
  }

  private jarakKeCp(x: number, z: number): number {
    const g = this.gerbang[this.cp]
    if (!g) return 0
    return Math.hypot(g.x - x, g.z - z)
  }

  private rekam(t: number, x: number, y: number, z: number, rot: number): void {
    this.akumulasi += 1
    if (this.sampel.length && this.akumulasi < 6) return
    this.akumulasi = 0
    this.sampel.push({ t, x, y, z, rot })
    if (this.sampel.length > 1500) this.sampel.shift()
  }

  private simpanLap(): void {
    if (this.mode !== 'time' && this.mode !== 'lawan') return
    if (this.waktuLap < 3) return
    if (this.terbaik === null || this.waktuLap < this.terbaik) {
      this.terbaik = this.waktuLap
      try {
        localStorage.setItem(kunciRekor(this.peta, this.mode), String(this.waktuLap))
        if (this.mode === 'time') {
          localStorage.setItem(`${kunciRekor(this.peta, this.mode)}:hantu`, JSON.stringify(this.sampel.slice(-1200)))
          this.hantu = this.sampel.slice()
        }
      } catch { /* penyimpanan opsional */ }
    }
    this.sampel = []
  }
}
