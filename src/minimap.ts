import type { CuplikanMobil } from './jenis.ts'
import type { Gerbang, HasilJalur } from './jalur.ts'

interface TitikPeta {
  x: number
  z: number
}

export class Minimap {
  private ctx: CanvasRenderingContext2D
  private kanvas: HTMLCanvasElement

  constructor(kanvas: HTMLCanvasElement) {
    this.kanvas = kanvas
    const ctx = kanvas.getContext('2d')
    if (!ctx) throw new Error('Minimap butuh canvas 2d')
    this.ctx = ctx
    kanvas.width = 220
    kanvas.height = 220
  }

  gambar(
    jalur: HasilJalur | null,
    pemain: CuplikanMobil,
    gerbang: Gerbang[],
    gerbangAktif: number,
    lawan: Array<{ x: number; z: number; warna: string }>,
  ): void {
    const { ctx, kanvas } = this
    const w = kanvas.width
    const h = kanvas.height
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(8, 10, 14, 0.72)'
    ctx.beginPath()
    ctx.roundRect(0, 0, w, h, 16)
    ctx.fill()

    const sampel: TitikPeta[] = jalur?.titik ?? [{ x: pemain.x, z: pemain.z }]
    let minX = pemain.x
    let maxX = pemain.x
    let minZ = pemain.z
    let maxZ = pemain.z
    for (const t of sampel) {
      minX = Math.min(minX, t.x)
      maxX = Math.max(maxX, t.x)
      minZ = Math.min(minZ, t.z)
      maxZ = Math.max(maxZ, t.z)
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 40)
    const cx = (minX + maxX) / 2
    const cz = (minZ + maxZ) / 2
    const skala = (w - 28) / span
    const ke = (x: number, z: number): [number, number] => [
      w / 2 + (x - cx) * skala,
      h / 2 + (z - cz) * skala,
    ]

    if (jalur && jalur.titik.length > 1) {
      ctx.beginPath()
      jalur.titik.forEach((t, i) => {
        const [px, py] = ke(t.x, t.z)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      })
      if (jalur.tertutup) ctx.closePath()
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 4
      ctx.stroke()
    }

    gerbang.forEach((g, i) => {
      const [px, py] = ke(g.x, g.z)
      ctx.fillStyle = i === gerbangAktif ? '#ffb42e' : 'rgba(157,255,176,0.85)'
      ctx.beginPath()
      ctx.arc(px, py, i === gerbangAktif ? 4.5 : 3, 0, Math.PI * 2)
      ctx.fill()
    })

    for (const musuh of lawan) {
      const [px, py] = ke(musuh.x, musuh.z)
      ctx.fillStyle = musuh.warna
      ctx.fillRect(px - 3, py - 3, 6, 6)
    }

    const [mx, my] = ke(pemain.x, pemain.z)
    ctx.save()
    ctx.translate(mx, my)
    ctx.rotate(-pemain.rot)
    ctx.fillStyle = '#ffb42e'
    ctx.beginPath()
    ctx.moveTo(0, -8)
    ctx.lineTo(5, 6)
    ctx.lineTo(-5, 6)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
}
