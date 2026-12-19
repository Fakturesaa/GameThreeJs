import type { CuplikanMobil } from './jenis.ts'
import type { Gerbang, HasilJalur } from './jalur.ts'

interface TitikPeta {
  x: number
  z: number
}

export class Minimap {
  private ctx: CanvasRenderingContext2D
  private kanvas: HTMLCanvasElement
  private jalurLama: HasilJalur | null = null
  private latar = document.createElement('canvas')
  private proyeksi = (x: number, z: number): [number, number] => [x, z]

  constructor(kanvas: HTMLCanvasElement) {
    this.kanvas = kanvas
    const ctx = kanvas.getContext('2d')
    if (!ctx) throw new Error('Minimap butuh canvas 2d')
    this.ctx = ctx
    kanvas.width = 220
    kanvas.height = 220
    this.latar.width = kanvas.width
    this.latar.height = kanvas.height
  }

  private siapkanRute(jalur: HasilJalur) {
    const { width: w, height: h } = this.latar
    const ctx = this.latar.getContext('2d')!
    ctx.clearRect(0, 0, w, h)
    const sampel: TitikPeta[] = jalur.titik
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const t of sampel) {
      minX = Math.min(minX, t.x)
      maxX = Math.max(maxX, t.x)
      minZ = Math.min(minZ, t.z)
      maxZ = Math.max(maxZ, t.z)
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 40)
    const cx = (minX + maxX) / 2
    const cz = (minZ + maxZ) / 2
    const skala = (w - 36) / span
    this.proyeksi = (x, z) => [
      Math.max(12, Math.min(w - 12, w / 2 + (x - cx) * skala)),
      Math.max(12, Math.min(h - 12, h / 2 + (z - cz) * skala)),
    ]

    if (jalur && jalur.titik.length > 1) {
      ctx.beginPath()
      jalur.titik.forEach((t, i) => {
        const [px, py] = this.proyeksi(t.x, t.z)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
      if (jalur.tertutup) ctx.closePath()
      ctx.lineJoin = 'round'
      ctx.strokeStyle = 'rgba(8,10,12,0.8)'
      ctx.lineWidth = 9
      ctx.stroke()
      ctx.strokeStyle = '#f4f5ef'
      ctx.lineWidth = 4.5
      ctx.stroke()
    }

    this.jalurLama = jalur
  }

  gambar(
    jalur: HasilJalur | null,
    pemain: CuplikanMobil,
    gerbang: Gerbang[],
    gerbangAktif: number,
    lawan: Array<{ x: number; z: number; warna: string }>,
  ): void {
    const { ctx, kanvas } = this
    ctx.clearRect(0, 0, kanvas.width, kanvas.height)
    // Geometri lintasan tetap. Gambar ulang hanya penanda yang bergerak.
    if (jalur?.titik.length) {
      if (jalur !== this.jalurLama) this.siapkanRute(jalur)
      ctx.drawImage(this.latar, 0, 0)
    }
    const ke = jalur?.titik.length ? this.proyeksi : (): [number, number] => [kanvas.width / 2, kanvas.height / 2]
    ctx.strokeStyle = '#0a0e15'
    ctx.lineWidth = 2
    gerbang.forEach((g, i) => {
      const [px, py] = ke(g.x, g.z)
      ctx.fillStyle = i === gerbangAktif ? '#e3fc35' : '#858985'
      ctx.beginPath()
      ctx.arc(px, py, i === gerbangAktif ? 6 : 3, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fill()
    })

    for (const musuh of lawan) {
      const [px, py] = ke(musuh.x, musuh.z)
      ctx.fillStyle = musuh.warna
      ctx.beginPath()
      ctx.arc(px, py, 5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fill()
    }

    const [mx, my] = ke(pemain.x, pemain.z)
    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(-pemain.rot)
    ctx.fillStyle = '#e3fc35'
    ctx.beginPath()
    ctx.moveTo(0, -11)
    ctx.lineTo(7, 8)
    ctx.lineTo(0, 5)
    ctx.lineTo(-7, 8)
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
}
