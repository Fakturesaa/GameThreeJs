import * as THREE from 'three'

/**
 * Tekstur prosedural garasi (kanvas 2D -> CanvasTexture).
 * Semua fungsi di sini murni membuat tekstur; tidak menyentuh scene.
 */

type Konteks = CanvasRenderingContext2D

interface KanvasBaru { k: HTMLCanvasElement; c: Konteks }

function buatKanvas(lebar: number, tinggi: number): KanvasBaru {
  const k = document.createElement('canvas')
  k.width = lebar
  k.height = tinggi
  const c = k.getContext('2d')
  if (!c) throw new Error('Canvas 2D tidak tersedia untuk tekstur garasi')
  return { k, c }
}

function pengacak(benih: number): () => number {
  let a = benih >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function jadikanTekstur(
  k: HTMLCanvasElement,
  opsi: { srgb?: boolean; aniso?: number; ulang?: [number, number] } = {},
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(k)
  t.colorSpace = opsi.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = opsi.aniso ?? 8
  if (opsi.ulang) {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(opsi.ulang[0], opsi.ulang[1])
  }
  t.needsUpdate = true
  return t
}

function bintik(
  c: Konteks,
  rand: () => number,
  lebar: number,
  tinggi: number,
  jumlah: number,
  terang: string,
  gelap: string,
): void {
  for (let i = 0; i < jumlah; i++) {
    const x = rand() * lebar
    const y = rand() * tinggi
    const s = 1 + rand() * 2.4
    c.fillStyle = rand() > 0.5 ? terang : gelap
    c.fillRect(x, y, s, s)
  }
}

function noda(
  c: Konteks,
  x: number,
  y: number,
  radius: number,
  warna: string,
  alpha: number,
): void {
  const grad = c.createRadialGradient(x, y, radius * 0.1, x, y, radius)
  grad.addColorStop(0, warna.replace('ALPHA', String(alpha)))
  grad.addColorStop(0.65, warna.replace('ALPHA', String(alpha * 0.55)))
  grad.addColorStop(1, warna.replace('ALPHA', '0'))
  c.fillStyle = grad
  c.beginPath()
  c.ellipse(x, y, radius, radius * (0.7 + Math.sin(x * 0.01) * 0.2), 0, 0, Math.PI * 2)
  c.fill()
}

/* -------------------------------------------------------------------------- */
/*  Lantai epoxy beton + marka bengkel                                        */
/* -------------------------------------------------------------------------- */

export interface TeksturLantai {
  peta: THREE.CanvasTexture
  kekasaran: THREE.CanvasTexture
  tonjolan: THREE.CanvasTexture
}

export function teksturLantai(aniso: number): TeksturLantai {
  const W = 1280
  const H = 1024
  const pxM = 64
  const cx = W / 2
  const cy = H / 2
  const rand = pengacak(1337)

  const { k, c } = buatKanvas(W, H)
  c.fillStyle = '#49515a'
  c.fillRect(0, 0, W, H)

  // Ubin 2m x 2m dengan variasi warna halus.
  const tile = 2 * pxM
  for (let baris = 0; baris < H / tile; baris++) {
    for (let kolom = 0; kolom < W / tile; kolom++) {
      const terang = 44 + Math.floor(rand() * 9)
      c.fillStyle = `hsl(212 9% ${terang}%)`
      c.fillRect(kolom * tile, baris * tile, tile, tile)
    }
  }
  // Awan kotoran & kelembapan.
  for (let i = 0; i < 46; i++) {
    noda(c, rand() * W, rand() * H, 70 + rand() * 170, rand() > 0.45 ? 'rgba(12,15,20,ALPHA)' : 'rgba(190,205,220,ALPHA)', 0.04 + rand() * 0.06)
  }
  bintik(c, rand, W, H, 26000, 'rgba(255,255,255,.045)', 'rgba(0,0,0,.07)')

  // Nat ubin.
  for (let x = 0; x <= W; x += tile) {
    c.fillStyle = 'rgba(16,19,24,.85)'
    c.fillRect(x - 2, 0, 4, H)
    c.fillStyle = 'rgba(255,255,255,.06)'
    c.fillRect(x + 2, 0, 1, H)
  }
  for (let y = 0; y <= H; y += tile) {
    c.fillStyle = 'rgba(16,19,24,.85)'
    c.fillRect(0, y - 2, W, 4)
    c.fillStyle = 'rgba(255,255,255,.06)'
    c.fillRect(0, y + 2, W, 1)
  }

  // Retak rambut.
  c.strokeStyle = 'rgba(12,14,17,.5)'
  c.lineWidth = 1.3
  for (let i = 0; i < 9; i++) {
    let x = rand() * W
    let y = rand() * H
    c.beginPath()
    c.moveTo(x, y)
    for (let j = 0; j < 7; j++) {
      x += (rand() - 0.5) * 90
      y += (rand() - 0.5) * 90
      c.lineTo(x, y)
    }
    c.stroke()
  }

  // Bekas ban drift.
  c.lineCap = 'round'
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = `rgba(8,9,11,${0.12 + rand() * 0.1})`
    c.lineWidth = 10 + rand() * 12
    c.beginPath()
    const r = 330 + rand() * 170
    const a0 = rand() * Math.PI * 2
    c.arc(cx + (rand() - 0.5) * 120, cy + (rand() - 0.5) * 120, r, a0, a0 + 0.5 + rand() * 0.7)
    c.stroke()
  }

  const catKuning = '#e8ad2b'
  const catPutih = 'rgba(236,240,244,.7)'

  // Kotak bay utama.
  c.save()
  c.strokeStyle = catKuning
  c.globalAlpha = 0.86
  c.lineWidth = 7
  c.strokeRect(cx - 292, cy - 276, 584, 552)
  c.lineWidth = 3
  c.globalAlpha = 0.55
  c.strokeRect(cx - 278, cy - 262, 556, 524)
  c.restore()

  // Lingkaran platform.
  c.save()
  c.strokeStyle = catKuning
  c.globalAlpha = 0.85
  c.lineWidth = 6
  c.beginPath()
  c.arc(cx, cy, 3.52 * pxM, 0, Math.PI * 2)
  c.stroke()
  c.globalAlpha = 0.5
  c.lineWidth = 2
  c.setLineDash([16, 12])
  c.beginPath()
  c.arc(cx, cy, 3.86 * pxM, 0, Math.PI * 2)
  c.stroke()
  c.restore()

  // Jalur masuk dari rolling door (sisi atas kanvas = dinding belakang).
  c.save()
  c.strokeStyle = catPutih
  c.lineWidth = 6
  c.setLineDash([30, 22])
  c.beginPath()
  c.moveTo(cx - 74, 6)
  c.lineTo(cx - 74, cy - 3.55 * pxM)
  c.moveTo(cx + 74, 6)
  c.lineTo(cx + 74, cy - 3.55 * pxM)
  c.stroke()
  c.setLineDash([])
  // Panah masuk.
  c.fillStyle = 'rgba(236,240,244,.55)'
  c.beginPath()
  c.moveTo(cx, cy - 3.95 * pxM)
  c.lineTo(cx - 34, cy - 4.55 * pxM)
  c.lineTo(cx - 12, cy - 4.55 * pxM)
  c.lineTo(cx - 12, cy - 5.1 * pxM)
  c.lineTo(cx + 12, cy - 5.1 * pxM)
  c.lineTo(cx + 12, cy - 4.55 * pxM)
  c.lineTo(cx + 34, cy - 4.55 * pxM)
  c.closePath()
  c.fill()
  c.restore()

  // Zona bahaya di dekat pintu.
  c.save()
  c.beginPath()
  c.rect(100, 0, W - 200, 30)
  c.clip()
  for (let x = -40; x < W + 40; x += 34) {
    c.fillStyle = x % 68 === 0 ? '#e8ad2b' : '#17181b'
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + 34, 0)
    c.lineTo(x + 14, 30)
    c.lineTo(x - 20, 30)
    c.closePath()
    c.fill()
  }
  c.restore()

  // Teks lantai.
  c.save()
  c.fillStyle = 'rgba(236,240,244,.22)'
  c.font = '900 46px Impact, "Arial Black", sans-serif'
  c.textAlign = 'left'
  c.fillText('BAY 01', cx + 130, cy + 246)
  c.font = '900 30px Impact, "Arial Black", sans-serif'
  c.fillStyle = 'rgba(232,173,43,.4)'
  c.fillText('SERVICE · TURNTABLE', cx - 280, cy + 246)
  c.restore()

  // Oli & tumpahan.
  for (let i = 0; i < 14; i++) {
    noda(c, rand() * W, rand() * H, 26 + rand() * 84, 'rgba(8,7,6,ALPHA)', 0.22 + rand() * 0.24)
  }
  // Aus cat.
  bintik(c, rand, W, H, 5000, 'rgba(70,78,86,.5)', 'rgba(40,44,50,.55)')

  // Peta kekasaran & tonjolan.
  const { k: kk, c: ck } = buatKanvas(W, H)
  ck.fillStyle = '#6f6f6f'
  ck.fillRect(0, 0, W, H)
  for (let i = 0; i < 70; i++) {
    noda(ck, rand() * W, rand() * H, 50 + rand() * 160, rand() > 0.5 ? 'rgba(40,40,40,ALPHA)' : 'rgba(160,160,160,ALPHA)', 0.18)
  }
  for (let x = 0; x <= W; x += tile) { ck.fillStyle = '#c9c9c9'; ck.fillRect(x - 2, 0, 4, H) }
  for (let y = 0; y <= H; y += tile) { ck.fillStyle = '#c9c9c9'; ck.fillRect(0, y - 2, W, 4) }
  ck.strokeStyle = '#a0a0a0'; ck.lineWidth = 6; ck.strokeRect(cx - 292, cy - 276, 584, 552)
  ck.beginPath(); ck.arc(cx, cy, 3.52 * pxM, 0, Math.PI * 2); ck.stroke()
  bintik(ck, rand, W, H, 16000, 'rgba(255,255,255,.10)', 'rgba(0,0,0,.12)')

  const { k: kb, c: cb } = buatKanvas(W, H)
  cb.fillStyle = '#808080'
  cb.fillRect(0, 0, W, H)
  for (let x = 0; x <= W; x += tile) { cb.fillStyle = '#3a3a3a'; cb.fillRect(x - 2, 0, 4, H) }
  for (let y = 0; y <= H; y += tile) { cb.fillStyle = '#3a3a3a'; cb.fillRect(0, y - 2, W, 4) }
  bintik(cb, rand, W, H, 12000, 'rgba(210,210,210,.3)', 'rgba(70,70,70,.35)')

  return {
    peta: jadikanTekstur(k, { aniso }),
    kekasaran: jadikanTekstur(kk, { srgb: false, aniso }),
    tonjolan: jadikanTekstur(kb, { srgb: false, aniso }),
  }
}

/* -------------------------------------------------------------------------- */
/*  Dinding: beton bercat + mural graffiti                                    */
/* -------------------------------------------------------------------------- */

function latarBeton(c: Konteks, w: number, h: number, dasar: string, rand: () => number): void {
  c.fillStyle = dasar
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 70; i++) {
    noda(
      c, rand() * w, rand() * h, 60 + rand() * 190,
      rand() > 0.5 ? 'rgba(8,12,18,ALPHA)' : 'rgba(210,224,238,ALPHA)',
      0.035 + rand() * 0.05,
    )
  }
  // Panel cor beton tiap 2m.
  const panel = 256
  for (let x = 0; x <= w; x += panel) {
    c.fillStyle = 'rgba(8,11,15,.55)'
    c.fillRect(x - 1.5, 0, 3, h)
    c.fillStyle = 'rgba(255,255,255,.05)'
    c.fillRect(x + 1.5, 0, 1.5, h)
    for (let y = 46; y < h; y += 150) {
      c.fillStyle = 'rgba(10,13,18,.45)'
      c.beginPath()
      c.arc(x + 16, y, 3.2, 0, Math.PI * 2)
      c.arc(x - 16, y, 3.2, 0, Math.PI * 2)
      c.fill()
    }
  }
  // Tetesan air & kotoran dari atas.
  for (let i = 0; i < 28; i++) {
    const x = rand() * w
    const panjang = 60 + rand() * 220
    const grad = c.createLinearGradient(0, 0, 0, panjang)
    grad.addColorStop(0, 'rgba(8,10,14,.32)')
    grad.addColorStop(1, 'rgba(8,10,14,0)')
    c.fillStyle = grad
    c.fillRect(x, 0, 4 + rand() * 12, panjang)
  }
  // Grime bawah.
  const bawah = c.createLinearGradient(0, h - 120, 0, h)
  bawah.addColorStop(0, 'rgba(6,8,11,0)')
  bawah.addColorStop(1, 'rgba(6,8,11,.42)')
  c.fillStyle = bawah
  c.fillRect(0, h - 120, w, 120)
  bintik(c, rand, w, h, 14000, 'rgba(255,255,255,.035)', 'rgba(0,0,0,.055)')
}

function bintang(c: Konteks, x: number, y: number, r: number, isi: string, rot = 0): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.44
    const a = (i * Math.PI) / 5 - Math.PI / 2
    c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
  }
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = '#0c0e13'
  c.lineWidth = r * 0.16
  c.stroke()
  c.fillStyle = isi
  c.fill()
  c.restore()
}

function splatter(c: Konteks, rand: () => number, x: number, y: number, radius: number, warna: string): void {
  c.save()
  c.fillStyle = warna
  c.globalAlpha = 0.85
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2
    const d = Math.pow(rand(), 0.7) * radius
    const s = (1 - d / radius) * (4 + rand() * 14)
    c.beginPath()
    c.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, s, s * (0.5 + rand() * 0.5), a, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

function tag(c: Konteks, teks: string, x: number, y: number, ukuran: number, warna: string, rot: number, coret = true): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.font = `700 italic ${ukuran}px "Segoe Script", "Comic Sans MS", "Brush Script MT", cursive`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = 'rgba(8,9,12,.75)'
  c.lineWidth = ukuran * 0.16
  c.strokeText(teks, 0, 0)
  c.fillStyle = warna
  c.fillText(teks, 0, 0)
  if (coret) {
    c.strokeStyle = warna
    c.lineWidth = ukuran * 0.09
    c.beginPath()
    c.moveTo(-ukuran * 1.2, ukuran * 0.55)
    c.quadraticCurveTo(0, ukuran * 0.2, ukuran * 1.25, ukuran * 0.42)
    c.stroke()
  }
  c.restore()
}

interface OpsiGraffiti {
  ukuran: number
  palet: [string, string, string]
  outline?: string
  drip?: boolean
}
/** Satu huruf/kata gaya bubble graffiti dengan outline tebal, gradasi, dan tetesan cat. */
function graffiti(c: Konteks, teks: string, cx: number, cy: number, rand: () => number, opsi: OpsiGraffiti): void {
  const { ukuran, palet, drip = true } = opsi
  const outline = opsi.outline ?? '#0b0c11'
  c.save()
  c.font = `900 ${ukuran}px Impact, "Arial Black", "Franklin Gothic Heavy", sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const lebarHuruf = [...teks].map((ch) => c.measureText(ch).width * 0.86)
  const total = lebarHuruf.reduce((a, b) => a + b, 0)
  let x = cx - total / 2
  ;[...teks].forEach((ch, i) => {
    const w = lebarHuruf[i]
    const px = x + w / 2
    const rot = (rand() - 0.5) * 0.11
    const skalaY = 0.94 + rand() * 0.14
    c.save()
    c.translate(px, cy + (rand() - 0.5) * ukuran * 0.05)
    c.rotate(rot)
    c.transform(1, 0, -0.16, 1, 0, 0)
    c.scale(1, skalaY)

    // Bayangan.
    c.fillStyle = 'rgba(0,0,0,.45)'
    c.fillText(ch, ukuran * 0.075, ukuran * 0.085)
    // Outline gelap.
    c.strokeStyle = outline
    c.lineWidth = ukuran * 0.27
    c.strokeText(ch, 0, 0)
    // Outline warna kedua.
    c.strokeStyle = palet[2]
    c.lineWidth = ukuran * 0.13
    c.strokeText(ch, 0, 0)
    // Isi gradasi.
    const grad = c.createLinearGradient(0, -ukuran * 0.55, 0, ukuran * 0.5)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.14, palet[0])
    grad.addColorStop(0.58, palet[1])
    grad.addColorStop(1, palet[2])
    c.fillStyle = grad
    c.fillText(ch, 0, 0)
    // Kilau atas.
    c.strokeStyle = 'rgba(255,255,255,.5)'
    c.lineWidth = ukuran * 0.025
    c.strokeText(ch, -ukuran * 0.012, -ukuran * 0.02)
    c.restore()

    // Tetesan cat.
    if (drip && rand() < 0.38) {
      const dx = px + (rand() - 0.5) * w * 0.6
      const panjang = ukuran * (0.16 + rand() * 0.34)
      const lebar = ukuran * (0.055 + rand() * 0.035)
      const y0 = cy + ukuran * 0.34
      const g2 = c.createLinearGradient(0, y0, 0, y0 + panjang)
      g2.addColorStop(0, palet[1])
      g2.addColorStop(1, palet[2])
      c.fillStyle = g2
      c.strokeStyle = outline
      c.lineWidth = Math.max(2, ukuran * 0.018)
      c.beginPath()
      c.roundRect(dx - lebar / 2, y0, lebar, panjang, lebar / 2)
      c.fill()
      c.stroke()
      c.beginPath()
      c.arc(dx, y0 + panjang, lebar * 0.72, 0, Math.PI * 2)
      c.fill()
      c.stroke()
    }
    x += w
  })
  c.restore()
}

function sapuanBawah(c: Konteks, cx: number, cy: number, lebar: number, palet: [string, string, string], rand: () => number): void {
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const grad = c.createLinearGradient(cx - lebar / 2, 0, cx + lebar / 2, 0)
  grad.addColorStop(0, palet[0])
  grad.addColorStop(0.5, palet[1])
  grad.addColorStop(1, palet[2])
  const gambar = (tebal: number, gaya: string | CanvasGradient, geser: number) => {
    c.strokeStyle = gaya
    c.lineWidth = tebal
    c.beginPath()
    c.moveTo(cx - lebar / 2, cy + geser + rand() * 8)
    c.bezierCurveTo(cx - lebar * 0.22, cy - 26 + geser, cx + lebar * 0.18, cy + 22 + geser, cx + lebar / 2, cy - 6 + geser)
    c.stroke()
  }
  gambar(30, '#0b0c11', 4)
  gambar(18, grad, 0)
  // Panah ujung.
  c.fillStyle = grad
  c.beginPath()
  c.moveTo(cx + lebar / 2 + 42, cy - 8)
  c.lineTo(cx + lebar / 2 - 4, cy - 34)
  c.lineTo(cx + lebar / 2 + 2, cy + 22)
  c.closePath()
  c.fill()
  c.restore()
}

export type JenisDinding = 'kiri' | 'kanan' | 'depan' | 'belakang-kiri' | 'belakang-kanan' | 'belakang-atas'

export function teksturDinding(jenis: JenisDinding, aniso: number): THREE.CanvasTexture {
  const ukuran: Record<JenisDinding, [number, number, string]> = {
    kiri: [2048, 640, '#2c3743'],
    kanan: [2048, 640, '#303a45'],
    depan: [2048, 640, '#29333e'],
    'belakang-kiri': [1024, 640, '#2d3641'],
    'belakang-kanan': [1024, 640, '#2f3944'],
    'belakang-atas': [1024, 256, '#1d252e'],
  }
  const [w, h, dasar] = ukuran[jenis]
  const { k, c } = buatKanvas(w, h)
  const rand = pengacak(jenis.length * 977 + jenis.charCodeAt(0) * 31)
  latarBeton(c, w, h, dasar, rand)

  if (jenis === 'kiri') {
    splatter(c, rand, 620, 300, 300, 'rgba(41,196,255,.35)')
    splatter(c, rand, 1420, 350, 250, 'rgba(255,72,160,.28)')
    // Garis diagonal pembuka.
    c.save()
    c.globalAlpha = 0.35
    c.fillStyle = '#24c8ff'
    for (let i = 0; i < 5; i++) {
      c.save()
      c.translate(1180 + i * 46, 90)
      c.rotate(-0.35)
      c.fillRect(0, 0, 18, 170)
      c.restore()
    }
    c.restore()
    graffiti(c, 'DRIFT', 640, 280, rand, { ukuran: 250, palet: ['#fff27a', '#ffb42e', '#ff3f3f'], outline: '#101219' })
    sapuanBawah(c, 640, 398, 760, ['#ffe36b', '#ff9d1f', '#ff3f3f'], rand)
    graffiti(c, 'KING', 1550, 300, rand, { ukuran: 170, palet: ['#8df6ff', '#26c6ff', '#3a6bff'], outline: '#0d1420' })
    bintang(c, 1395, 130, 46, '#ffe36b', 0.25)
    bintang(c, 1710, 168, 30, '#ff5fa2', -0.2)
    tag(c, 'garasi 3d', 230, 520, 62, '#f4f4f4', -0.08)
    tag(c, 'NITRO', 1130, 545, 54, '#ff7ac3', 0.06)
    tag(c, '// 180SX', 1700, 560, 58, '#7df9ff', -0.05)
    tag(c, 'drift arena crew', 870, 120, 40, '#ffd166', 0.04, false)
  } else if (jenis === 'kanan') {
    splatter(c, rand, 1480, 280, 280, 'rgba(255,150,40,.28)')
    splatter(c, rand, 430, 360, 240, 'rgba(150,92,255,.3)')
    graffiti(c, 'BOOST', 470, 320, rand, { ukuran: 178, palet: ['#ffb1f4', '#e45bff', '#6a4dff'], outline: '#120d1f' })
    sapuanBawah(c, 470, 430, 520, ['#ffb1f4', '#e45bff', '#6a4dff'], rand)
    graffiti(c, 'TURBO', 1360, 285, rand, { ukuran: 260, palet: ['#fff27a', '#ffb42e', '#ff4a1f'], outline: '#17110a' })
    bintang(c, 1040, 150, 40, '#5fe4ff', -0.3)
    bintang(c, 1730, 430, 34, '#fff27a', 0.4)
    tag(c, 'drift arena', 1170, 530, 58, '#f5f5f5', -0.05)
    tag(c, 'RACING', 260, 540, 56, '#7df9ff', 0.05)
    tag(c, 'stay sideways', 676, 122, 38, '#ffd166', -0.03, false)
  } else if (jenis === 'depan') {
    splatter(c, rand, 1024, 290, 480, 'rgba(255,170,30,.22)')
    splatter(c, rand, 300, 150, 200, 'rgba(46,196,255,.28)')
    splatter(c, rand, 1760, 420, 200, 'rgba(255,70,130,.24)')
    graffiti(c, 'DRIFT ARENA', 1024, 262, rand, { ukuran: 232, palet: ['#ffffff', '#ffb42e', '#ff4a1f'], outline: '#2ec4ff' })
    sapuanBawah(c, 1024, 396, 1180, ['#ffffff', '#ffb42e', '#ff4a1f'], rand)
    // Strip bendera finish.
    c.save()
    c.translate(1024, h - 58)
    for (let i = -22; i < 22; i++) {
      for (let j = 0; j < 2; j++) {
        c.fillStyle = (i + j) % 2 === 0 ? 'rgba(240,242,246,.78)' : 'rgba(14,16,20,.85)'
        c.fillRect(i * 36 - 14, j * 34 - 38, 36, 34)
      }
    }
    c.restore()
    tag(c, 'EST. 2026', 320, 105, 46, '#f5f5f5', 0.05)
    tag(c, 'GARAGE 3D', 1690, 112, 46, '#ffd166', -0.04)
  } else if (jenis === 'belakang-kiri') {
    splatter(c, rand, 320, 300, 240, 'rgba(46,196,255,.28)')
    graffiti(c, 'PIT', 330, 270, rand, { ukuran: 230, palet: ['#b5fbff', '#2ec4ff', '#3b66ff'], outline: '#0c1220' })
    sapuanBawah(c, 330, 400, 430, ['#b5fbff', '#2ec4ff', '#3b66ff'], rand)
    tag(c, 'bay 01', 780, 520, 54, '#ffd166', 0.04)
    tag(c, 'gas pol', 760, 138, 44, '#ff7ac3', -0.05, false)
    bintang(c, 760, 320, 42, '#ffe36b', 0.3)
  } else if (jenis === 'belakang-kanan') {
    splatter(c, rand, 700, 290, 240, 'rgba(255,79,184,.26)')
    graffiti(c, 'RACE', 430, 265, rand, { ukuran: 205, palet: ['#ffb1f4', '#ff4fb8', '#9d2bff'], outline: '#150c1f' })
    graffiti(c, '24H', 800, 470, rand, { ukuran: 118, palet: ['#fff27a', '#ffb42e', '#ff4a1f'], outline: '#17110a', drip: false })
    tag(c, 'full send', 250, 512, 58, '#7df9ff', -0.06)
    tag(c, 'NO LIFT', 580, 126, 44, '#f5f5f5', 0.04, false)
  } else {
    // Header di atas rolling door.
    c.fillStyle = '#1b232c'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 22; i++) {
      noda(c, rand() * w, rand() * h, 40 + rand() * 80, rand() > 0.5 ? 'rgba(0,0,0,ALPHA)' : 'rgba(200,220,240,ALPHA)', 0.06)
    }
    // Pita hazard atas-bawah.
    for (const y of [0, h - 26]) {
      c.save()
      c.beginPath(); c.rect(0, y, w, 26); c.clip()
      for (let x = -40; x < w + 40; x += 44) {
        c.fillStyle = (x / 44) % 2 === 0 ? '#e8ad2b' : '#141518'
        c.beginPath()
        c.moveTo(x, y); c.lineTo(x + 44, y); c.lineTo(x + 22, y + 26); c.lineTo(x - 22, y + 26)
        c.closePath(); c.fill()
      }
      c.restore()
    }
    c.save()
    c.font = '900 92px Impact, "Arial Black", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.strokeStyle = '#0c0e12'
    c.lineWidth = 14
    c.strokeText('SERVICE BAY · 01', w / 2, h / 2 + 4)
    c.fillStyle = '#eef1f5'
    c.fillText('SERVICE BAY · 01', w / 2, h / 2 + 4)
    c.font = '700 24px "Arial Black", sans-serif'
    c.fillStyle = '#ffb42e'
    c.fillText('DRIFT ARENA WORKSHOP', w / 2, h / 2 + 68)
    c.restore()
  }

  // Aus & debu menyeluruh agar mural menyatu dengan dinding.
  bintik(c, rand, w, h, 7000, 'rgba(200,210,220,.045)', 'rgba(8,10,14,.07)')
  return jadikanTekstur(k, { aniso })
}

/* -------------------------------------------------------------------------- */
/*  Dinding bawah (dado), pintu rolling, atap, hazard, platform               */
/* -------------------------------------------------------------------------- */

export function teksturDado(aniso: number): THREE.CanvasTexture {
  const W = 512
  const H = 256
  const { k, c } = buatKanvas(W, H)
  const rand = pengacak(909)
  c.fillStyle = '#333c46'
  c.fillRect(0, 0, W, H)
  // Blok beton 2 baris.
  const baris = 2
  const bh = H / baris
  for (let b = 0; b < baris; b++) {
    for (let x = -128 + (b % 2) * 128; x < W + 128; x += 256) {
      c.fillStyle = `hsl(210 10% ${22 + Math.floor(rand() * 6)}%)`
      c.fillRect(x + 3, b * bh + 3, 250, bh - 6)
    }
  }
  for (let i = 0; i < 24; i++) noda(c, rand() * W, rand() * H, 30 + rand() * 60, 'rgba(0,0,0,ALPHA)', 0.12)
  bintik(c, rand, W, H, 5000, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.08)')
  c.fillStyle = 'rgba(10,12,16,.75)'
  c.fillRect(0, 0, W, 6)
  c.fillRect(0, bh - 3, W, 6)
  return jadikanTekstur(k, { aniso, ulang: [1, 1] })
}

export interface TeksturPintu {
  peta: THREE.CanvasTexture
  tonjolan: THREE.CanvasTexture
}

export function teksturPintu(aniso: number): TeksturPintu {
  const W = 512
  const H = 768
  const rand = pengacak(4242)
  const { k, c } = buatKanvas(W, H)
  const { k: kb, c: cb } = buatKanvas(W, H)
  const slat = 26
  const sh = H / slat
  for (let i = 0; i < slat; i++) {
    const y = i * sh
    const g = c.createLinearGradient(0, y, 0, y + sh)
    g.addColorStop(0, '#8b95a1')
    g.addColorStop(0.16, '#6a7480')
    g.addColorStop(0.55, '#4c5560')
    g.addColorStop(0.86, '#2b3139')
    g.addColorStop(1, '#14181d')
    c.fillStyle = g
    c.fillRect(0, y, W, sh)
    const gb = cb.createLinearGradient(0, y, 0, y + sh)
    gb.addColorStop(0, '#d8d8d8')
    gb.addColorStop(0.7, '#8a8a8a')
    gb.addColorStop(1, '#2c2c2c')
    cb.fillStyle = gb
    cb.fillRect(0, y, W, sh)
  }
  // Goresan vertikal & kotoran.
  for (let i = 0; i < 220; i++) {
    c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'
    c.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 20 + rand() * 80)
  }
  for (let i = 0; i < 14; i++) noda(c, rand() * W, H * (0.4 + rand() * 0.6), 30 + rand() * 70, 'rgba(20,14,8,ALPHA)', 0.2)
  // Stiker peringatan.
  c.save()
  c.translate(W / 2, H * 0.68)
  c.fillStyle = '#e8ad2b'
  c.fillRect(-92, -34, 184, 68)
  c.fillStyle = '#17181b'
  c.fillRect(-84, -26, 168, 52)
  c.fillStyle = '#e8ad2b'
  c.font = '900 30px Impact, "Arial Black", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('AWAS', 0, -8)
  c.font = '700 15px Arial, sans-serif'
  c.fillText('PINTU OTOMATIS', 0, 13)
  c.restore()
  // Palang pegangan bawah.
  c.fillStyle = '#161a1f'
  c.fillRect(W / 2 - 70, H * 0.88, 140, 12)
  c.fillStyle = 'rgba(255,255,255,.2)'
  c.fillRect(W / 2 - 70, H * 0.88, 140, 2)
  return {
    peta: jadikanTekstur(k, { aniso }),
    tonjolan: jadikanTekstur(kb, { srgb: false, aniso }),
  }
}

export function teksturAtap(aniso: number): THREE.CanvasTexture {
  const W = 512
  const H = 512
  const { k, c } = buatKanvas(W, H)
  const rand = pengacak(77)
  c.fillStyle = '#20262e'
  c.fillRect(0, 0, W, H)
  const strip = 32
  for (let x = 0; x < W; x += strip) {
    const g = c.createLinearGradient(x, 0, x + strip, 0)
    g.addColorStop(0, '#161b21')
    g.addColorStop(0.35, '#2c343e')
    g.addColorStop(0.6, '#252c35')
    g.addColorStop(1, '#12161b')
    c.fillStyle = g
    c.fillRect(x, 0, strip, H)
  }
  for (let i = 0; i < 26; i++) noda(c, rand() * W, rand() * H, 30 + rand() * 90, 'rgba(0,0,0,ALPHA)', 0.15)
  bintik(c, rand, W, H, 4000, 'rgba(255,255,255,.03)', 'rgba(0,0,0,.07)')
  return jadikanTekstur(k, { aniso, ulang: [1, 1] })
}

export function teksturHazard(aniso: number): THREE.CanvasTexture {
  const W = 256
  const H = 64
  const { k, c } = buatKanvas(W, H)
  const rand = pengacak(51)
  c.fillStyle = '#e9ae22'
  c.fillRect(0, 0, W, H)
  c.fillStyle = '#15171a'
  for (let x = -H; x < W + H; x += 64) {
    c.beginPath()
    c.moveTo(x, H)
    c.lineTo(x + 32, H)
    c.lineTo(x + 32 + H, 0)
    c.lineTo(x + H, 0)
    c.closePath()
    c.fill()
  }
  for (let i = 0; i < 22; i++) noda(c, rand() * W, rand() * H, 10 + rand() * 26, 'rgba(20,18,14,ALPHA)', 0.2)
  return jadikanTekstur(k, { aniso, ulang: [1, 1] })
}

export interface TeksturPlatform {
  peta: THREE.CanvasTexture
  kekasaran: THREE.CanvasTexture
}

export function teksturPlatform(aniso: number): TeksturPlatform {
  const S = 1024
  const { k, c } = buatKanvas(S, S)
  const { k: kk, c: ck } = buatKanvas(S, S)
  const rand = pengacak(31337)
  const R = S / 2
  c.fillStyle = '#262c34'
  c.fillRect(0, 0, S, S)
  ck.fillStyle = '#606060'
  ck.fillRect(0, 0, S, S)

  // Tekstur brushing melingkar.
  for (let i = 0; i < 900; i++) {
    const r = 20 + rand() * (R - 20)
    const a0 = rand() * Math.PI * 2
    const a1 = a0 + 0.2 + rand() * 0.9
    c.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.09)'
    c.lineWidth = 0.7 + rand() * 1.8
    c.beginPath()
    c.arc(R, R, r, a0, a1)
    c.stroke()
    ck.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)'
    ck.lineWidth = 1.2
    ck.beginPath()
    ck.arc(R, R, r, a0, a1)
    ck.stroke()
  }

  // Cincin logam.
  const cincin = (r: number, tebal: number, warna: string, warnaK = '#8a8a8a') => {
    c.strokeStyle = warna; c.lineWidth = tebal
    c.beginPath(); c.arc(R, R, r, 0, Math.PI * 2); c.stroke()
    ck.strokeStyle = warnaK; ck.lineWidth = tebal
    ck.beginPath(); ck.arc(R, R, r, 0, Math.PI * 2); ck.stroke()
  }
  cincin(R * 0.88, 10, '#0f1216')
  cincin(R * 0.86, 3, '#e8ad2b')
  cincin(R * 0.70, 4, 'rgba(12,15,19,.8)')
  cincin(R * 0.5, 3, 'rgba(12,15,19,.65)')
  cincin(R * 0.92, 5, 'rgba(63,216,255,.55)', '#404040')

  // Skala dial melingkar.
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2
    const mayor = i % 6 === 0
    const r0 = R * (mayor ? 0.735 : 0.75)
    const r1 = R * 0.815
    c.strokeStyle = mayor ? 'rgba(240,244,248,.8)' : 'rgba(240,244,248,.35)'
    c.lineWidth = mayor ? 5 : 2.5
    c.beginPath()
    c.moveTo(R + Math.cos(a) * r0, R + Math.sin(a) * r0)
    c.lineTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1)
    c.stroke()
  }

  // Logo tengah.
  c.save()
  c.translate(R, R)
  c.globalAlpha = 0.9
  c.strokeStyle = '#ffb42e'
  c.lineWidth = 8
  c.beginPath()
  c.moveTo(0, -130); c.lineTo(112, -66); c.lineTo(112, 66); c.lineTo(0, 130); c.lineTo(-112, 66); c.lineTo(-112, -66)
  c.closePath(); c.stroke()
  c.fillStyle = 'rgba(255,180,46,.14)'; c.fill()
  c.font = 'italic 900 118px "Arial Black", Impact, sans-serif'
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = 'rgba(240,244,248,.28)'
  c.fillText('DA', 0, 6)
  c.font = '700 24px "Arial Black", sans-serif'
  c.fillStyle = 'rgba(255,180,46,.65)'
  c.fillText('SHOWROOM', 0, 178)
  c.restore()

  // Aus.
  for (let i = 0; i < 26; i++) noda(c, rand() * S, rand() * S, 12 + rand() * 34, 'rgba(0,0,0,ALPHA)', 0.22)
  bintik(c, rand, S, S, 6000, 'rgba(255,255,255,.04)', 'rgba(0,0,0,.06)')

  return {
    peta: jadikanTekstur(k, { aniso }),
    kekasaran: jadikanTekstur(kk, { srgb: false, aniso }),
  }
}

export function teksturPegboard(aniso: number): THREE.CanvasTexture {
  const W = 512
  const H = 384
  const { k, c } = buatKanvas(W, H)
  c.fillStyle = '#4a4038'
  c.fillRect(0, 0, W, H)
  const rand = pengacak(88)
  for (let i = 0; i < 30; i++) noda(c, rand() * W, rand() * H, 30 + rand() * 70, 'rgba(0,0,0,ALPHA)', 0.12)
  c.fillStyle = 'rgba(12,10,8,.75)'
  for (let y = 16; y < H - 8; y += 22) {
    for (let x = 16; x < W - 8; x += 22) {
      c.beginPath()
      c.arc(x + ((y / 22) % 2) * 0, y, 2.6, 0, Math.PI * 2)
      c.fill()
    }
  }
  c.strokeStyle = 'rgba(15,12,9,.8)'
  c.lineWidth = 14
  c.strokeRect(7, 7, W - 14, H - 14)
  bintik(c, rand, W, H, 3000, 'rgba(255,255,255,.04)', 'rgba(0,0,0,.07)')
  return jadikanTekstur(k, { aniso })
}

/* -------------------------------------------------------------------------- */
/*  Neon & poster                                                             */
/* -------------------------------------------------------------------------- */

export function teksturNeon(teks: string, warna: string, aniso: number): THREE.CanvasTexture {
  const W = 1024
  const H = 256
  const { k, c } = buatKanvas(W, H)
  c.clearRect(0, 0, W, H)
  c.font = `900 ${teks.length > 9 ? 142 : 172}px Impact, "Arial Black", sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'

  const gambar = (blur: number, tebal: number, gaya: string, alpha: number) => {
    c.save()
    c.globalAlpha = alpha
    c.shadowColor = warna
    c.shadowBlur = blur
    c.strokeStyle = gaya
    c.lineWidth = tebal
    c.strokeText(teks, W / 2, H / 2 - 8)
    c.restore()
  }
  gambar(54, 16, warna, 0.55)
  gambar(30, 10, warna, 0.85)
  gambar(14, 6, warna, 1)
  gambar(4, 2.4, '#ffffff', 0.95)

  // Garis bawah neon.
  c.save()
  c.shadowColor = warna
  c.shadowBlur = 26
  c.strokeStyle = warna
  c.lineWidth = 7
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(W * 0.24, H - 44)
  c.quadraticCurveTo(W * 0.5, H - 26, W * 0.76, H - 44)
  c.stroke()
  c.strokeStyle = 'rgba(255,255,255,.9)'
  c.lineWidth = 2
  c.stroke()
  c.restore()

  const t = jadikanTekstur(k, { aniso })
  return t
}

function siluetMobil(c: Konteks, x: number, y: number, w: number, warna: string): void {
  c.save()
  c.fillStyle = warna
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + w * 0.06, y - w * 0.1)
  c.lineTo(x + w * 0.2, y - w * 0.13)
  c.lineTo(x + w * 0.34, y - w * 0.27)
  c.lineTo(x + w * 0.62, y - w * 0.29)
  c.lineTo(x + w * 0.78, y - w * 0.15)
  c.lineTo(x + w * 0.94, y - w * 0.12)
  c.lineTo(x + w, y - w * 0.05)
  c.lineTo(x + w, y)
  c.closePath()
  c.fill()
  c.fillStyle = warna
  for (const px of [0.22, 0.78]) {
    c.beginPath()
    c.arc(x + w * px, y, w * 0.075, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = 'rgba(14,16,22,.55)'
  for (const px of [0.22, 0.78]) {
    c.beginPath()
    c.arc(x + w * px, y, w * 0.036, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

export function teksturPoster(aniso: number): THREE.CanvasTexture[] {
  const W = 384
  const H = 512
  const hasil: THREE.CanvasTexture[] = []

  const selesai = (c: Konteks, rand: () => number, k: HTMLCanvasElement) => {
    // Kertas kusam.
    for (let i = 0; i < 16; i++) noda(c, rand() * W, rand() * H, 30 + rand() * 80, 'rgba(0,0,0,ALPHA)', 0.1)
    bintik(c, rand, W, H, 2200, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.06)')
    const tepi = c.createLinearGradient(0, 0, W, H)
    tepi.addColorStop(0, 'rgba(0,0,0,.24)')
    tepi.addColorStop(0.2, 'rgba(0,0,0,0)')
    tepi.addColorStop(0.8, 'rgba(0,0,0,0)')
    tepi.addColorStop(1, 'rgba(0,0,0,.28)')
    c.fillStyle = tepi
    c.fillRect(0, 0, W, H)
    hasil.push(jadikanTekstur(k, { aniso }))
  }

  // 1. DRIFT ARENA
  {
    const { k, c } = buatKanvas(W, H)
    const rand = pengacak(11)
    const g = c.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#0b1626'); g.addColorStop(1, '#1b2c44')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
    c.save(); c.translate(W * 0.5, H * 0.42); c.rotate(-0.32)
    for (let i = -4; i < 5; i++) {
      c.fillStyle = i % 2 === 0 ? '#ffb42e' : '#15171c'
      c.fillRect(-W, i * 40, W * 2, 40)
    }
    c.restore()
    c.fillStyle = 'rgba(8,12,20,.82)'; c.fillRect(26, 70, W - 52, 160)
    c.fillStyle = '#fff5e0'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 66px "Arial Black", Impact, sans-serif'
    c.fillText('DRIFT', W / 2, 128)
    c.fillStyle = '#ffb42e'
    c.fillText('ARENA', W / 2, 190)
    siluetMobil(c, 42, 420, 300, '#f3f4f6')
    c.fillStyle = '#ffb42e'; c.font = '900 26px "Arial Black", sans-serif'
    c.fillText('CHAMPIONSHIP · 2026', W / 2, 468)
    selesai(c, rand, k)
  }
  // 2. TURBO
  {
    const { k, c } = buatKanvas(W, H)
    const rand = pengacak(22)
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#ff8a1e'); g.addColorStop(0.55, '#e0361a'); g.addColorStop(1, '#3a0c0a')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
    c.fillStyle = 'rgba(255,255,255,.14)'
    for (let i = 0; i < 26; i++) {
      c.beginPath(); c.arc((i % 5) * 96 + 20, Math.floor(i / 5) * 70 + 30, 10 + i, 0, Math.PI * 2); c.fill()
    }
    c.save(); c.translate(W / 2, 200); c.rotate(-0.07)
    c.fillStyle = '#1a0d0a'; c.fillRect(-190, -90, 380, 176)
    c.fillStyle = '#fff7e6'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 108px "Arial Black", Impact, sans-serif'
    c.fillText('TURBO', 0, -4)
    c.restore()
    siluetMobil(c, 50, 408, 290, '#1a0d0a')
    c.fillStyle = '#fff7e6'; c.textAlign = 'center'
    c.font = '900 30px "Arial Black", sans-serif'
    c.fillText('BOOST THE NIGHT', W / 2, 462)
    selesai(c, rand, k)
  }
  // 3. NIGHT RUN
  {
    const { k, c } = buatKanvas(W, H)
    const rand = pengacak(33)
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#100726'); g.addColorStop(0.6, '#3b1160'); g.addColorStop(1, '#0a1a36')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
    // Matahari synthwave.
    const sg = c.createLinearGradient(0, 90, 0, 260)
    sg.addColorStop(0, '#ffe66d'); sg.addColorStop(1, '#ff3d8b')
    c.fillStyle = sg; c.beginPath(); c.arc(W / 2, 190, 112, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#3b1160'
    for (let i = 0; i < 6; i++) c.fillRect(W / 2 - 112, 176 + i * 16, 224, 4 + i * 2)
    // Grid perspektif.
    c.strokeStyle = 'rgba(63,216,255,.6)'; c.lineWidth = 2
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(W / 2, 300); c.lineTo(i * 52 - 14, H); c.stroke() }
    for (let i = 0; i < 7; i++) { const y = 306 + i * i * 5.2; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke() }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 68px "Arial Black", Impact, sans-serif'
    c.fillText('NIGHT', W / 2, 58)
    c.fillStyle = '#3fd8ff'
    c.fillText('RUN', W / 2, 122)
    siluetMobil(c, 58, 392, 268, '#0a0f1a')
    c.fillStyle = '#ffe66d'; c.font = '900 25px "Arial Black", sans-serif'
    c.fillText('TELUK SELATAN · 4 KM', W / 2, 458)
    selesai(c, rand, k)
  }
  // 4. GRAND PRIX
  {
    const { k, c } = buatKanvas(W, H)
    const rand = pengacak(44)
    c.fillStyle = '#efe6d2'; c.fillRect(0, 0, W, H)
    for (let i = 0; i < 26; i++) for (let j = 0; j < 3; j++) {
      c.fillStyle = (i + j) % 2 === 0 ? '#15171c' : '#f8f4ea'
      c.fillRect(i * 16, j * 16 + 12, 16, 16)
    }
    c.fillStyle = '#c92a2a'; c.beginPath(); c.arc(W / 2, 250, 128, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#f8f4ea'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 76px "Arial Black", Impact, sans-serif'
    c.fillText('GRAND', W / 2, 222)
    c.fillText('PRIX', W / 2, 292)
    c.fillStyle = '#15171c'; c.font = '900 28px "Arial Black", sans-serif'
    c.fillText('DRIFT ARENA CIRCUIT', W / 2, 428)
    c.fillText('SEASON 04', W / 2, 466)
    selesai(c, rand, k)
  }
  // 5. GARAGE 24H
  {
    const { k, c } = buatKanvas(W, H)
    const rand = pengacak(55)
    c.fillStyle = '#15171b'; c.fillRect(0, 0, W, H)
    for (const y of [0, H - 64]) {
      c.save(); c.beginPath(); c.rect(0, y, W, 64); c.clip()
      for (let x = -80; x < W + 80; x += 64) {
        c.fillStyle = ((x / 64) | 0) % 2 === 0 ? '#f2b21c' : '#15171b'
        c.beginPath(); c.moveTo(x, H); c.lineTo(x + 32, H); c.lineTo(x + 96, 0); c.lineTo(x + 64, 0); c.closePath(); c.fill()
      }
      c.restore()
    }
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillStyle = '#f2b21c'; c.font = '900 40px "Arial Black", sans-serif'
    c.fillText('OPEN', W / 2, 124)
    c.fillStyle = '#f7f4ee'; c.font = 'italic 900 170px "Arial Black", Impact, sans-serif'
    c.fillText('24H', W / 2, 242)
    c.strokeStyle = '#f2b21c'; c.lineWidth = 5; c.strokeRect(52, 316, W - 104, 82)
    c.fillStyle = '#f7f4ee'; c.font = '900 34px "Arial Black", sans-serif'
    c.fillText('TURBO GARAGE', W / 2, 358)
    selesai(c, rand, k)
  }
  // 6. JDM LEGENDS
  {
    const { k, c } = buatKanvas(W, H)
    const rand = pengacak(66)
    c.fillStyle = '#f3eee4'; c.fillRect(0, 0, W, H)
    c.save(); c.beginPath(); c.arc(W / 2, 215, 150, 0, Math.PI * 2); c.clip()
    c.fillStyle = '#d62828'; c.fillRect(W / 2 - 150, 65, 300, 300)
    c.fillStyle = '#f3eee4'
    for (let i = 0; i < 12; i++) {
      c.save(); c.translate(W / 2, 215); c.rotate((i / 12) * Math.PI * 2)
      c.beginPath(); c.moveTo(0, 0); c.lineTo(190, -26); c.lineTo(190, 26); c.closePath(); c.fill()
      c.restore()
    }
    c.restore()
    c.fillStyle = '#16181d'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = 'italic 900 62px "Arial Black", Impact, sans-serif'
    c.fillText('JDM', W / 2, 206)
    c.fillStyle = '#16181d'; c.font = '900 36px "Arial Black", sans-serif'
    c.fillText('LEGENDS', W / 2, 398)
    c.fillStyle = '#d62828'; c.font = '900 24px "Arial Black", sans-serif'
    c.fillText('180SX · VENTURI 400 GT', W / 2, 444)
    selesai(c, rand, k)
  }
  return hasil
}
