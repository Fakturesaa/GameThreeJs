import type { BahanGarasi, KotakTabrakan, Penggabung } from './garasiAset.ts'

/**
 * Properti bengkel: meja kerja + papan perkakas, rak penyimpanan, tumpukan ban,
 * drum oli, kabinet perkakas, rak ban dinding, kompresor, stand mesin, kerucut
 * lalu lintas, dan perlengkapan kecil lain. Semua tercatat collider-nya agar
 * kamera tidak menembus objek besar.
 */
export function pasangProperti(p: Penggabung, m: BahanGarasi, collider: KotakTabrakan[]): void {
  mejaKerja(p, m)
  collider.push({ x0: -10, x1: -8.3, y0: 0, y1: 1.7, z0: 1.15, z1: 4.85 })

  rakKiri(p, m)
  collider.push({ x0: -10, x1: -8.95, y0: 0, y1: 2.65, z0: -5.7, z1: -2.7 })

  tumpukanBan(p, m)
  collider.push({ x0: -7.8, x1: -4.4, y0: 0, y1: 1.2, z0: -6.85, z1: -4.85 })

  drumOli(p, m)
  collider.push({ x0: -9.35, x1: -7.65, y0: 0, y1: 1.0, z0: -7.7, z1: -6.5 })

  kabinetKanan(p, m)
  collider.push({ x0: 8.7, x1: 10, y0: 0, y1: 1.45, z0: 2.6, z1: 4.65 })

  rakBanDinding(p, m)
  collider.push({ x0: 9.0, x1: 10, y0: 0, y1: 2.75, z0: -4.4, z1: -0.8 })

  kompresor(p, m)
  collider.push({ x0: 8.75, x1: 10, y0: 0, y1: 1.3, z0: 0.6, z1: 2.1 })

  standMesin(p, m)
  collider.push({ x0: 5.05, x1: 6.75, y0: 0, y1: 1.85, z0: -7.2, z1: -5.45 })

  detailKecil(p, m)
  kerucutLaluLintas(p, m)
  collider.push({ x0: 6.85, x1: 8.65, y0: 0, y1: 0.6, z0: 5.2, z1: 6.9 })

  sudutDepan(p, m)
  collider.push({ x0: -9.8, x1: -8.3, y0: 0, y1: 1.5, z0: 6.5, z1: 8 })
  collider.push({ x0: 8.35, x1: 9.8, y0: 0, y1: 0.8, z0: 6.5, z1: 8 })
}

/* -------------------------------------------------------------------------- */

function ban(p: Penggabung, m: BahanGarasi, x: number, y: number, z: number, radius = 0.34, tube = 0.14): void {
  p.torus(m.karet, radius, tube, 10, 22, [x, y, z], [Math.PI / 2, 0, 0])
}

function tumpukanBan(p: Penggabung, m: BahanGarasi): void {
  const susun = (x: number, z: number, jumlah: number, geser = 0) => {
    for (let i = 0; i < jumlah; i++) {
      ban(p, m, x + Math.sin(i * 1.7) * 0.04 + geser * i, 0.14 + i * 0.25, z + Math.cos(i * 2.1) * 0.04)
    }
  }
  susun(-6.4, -5.65, 4)
  susun(-5.15, -6.2, 3)
  susun(-7.25, -6.55, 2)
  // Satu ban bersandar.
  p.torus(m.karet, 0.34, 0.14, 10, 22, [-4.95, 0.4, -5.15], [Math.PI / 2 - 0.22, 0.5, 0.16])
  // Velg lepas di lantai dekat tumpukan.
  p.silinder(m.bajaTerang, 0.21, 0.21, 0.05, 20, [-5.85, 0.03, -4.85])
  p.silinder(m.bajaGelap, 0.06, 0.06, 0.07, 12, [-5.85, 0.04, -4.85])
}

function mejaKerja(p: Penggabung, m: BahanGarasi): void {
  const x = -9.35
  // Daun meja baja + rangka.
  p.kotak(m.bajaGelap, [1.05, 0.07, 3.3], [x, 0.9, 3.0])
  p.kotak(m.bajaTerang, [1.07, 0.015, 3.32], [x - 0.02, 0.862, 3.0])
  for (const lx of [-9.82, -8.88]) {
    for (const lz of [1.42, 4.58]) p.kotak(m.baja, [0.08, 0.86, 0.08], [lx, 0.43, lz])
  }
  p.kotak(m.baja, [0.06, 0.06, 3.16], [-9.82, 0.72, 3.0])
  p.kotak(m.baja, [0.06, 0.06, 3.16], [-8.88, 0.72, 3.0])
  // Rak bawah.
  p.kotak(m.kayu, [0.88, 0.045, 3.05], [x, 0.3, 3.0])
  // Jerigen & kaleng cat di rak bawah.
  jerigen(p, m, m.merah, -9.45, 0.325, 3.95, 0.22)
  jerigen(p, m, m.biru, -9.42, 0.325, 3.62, 0.22)
  p.silinder(m.putih, 0.11, 0.11, 0.24, 16, [-9.5, 0.445, 2.55])
  p.silinder(m.bajaTerang, 0.112, 0.112, 0.015, 16, [-9.5, 0.575, 2.55])

  // Kotak peralatan merah di atas meja.
  const tx = -9.28
  const tz = 2.15
  p.kotak(m.merah, [0.52, 0.38, 0.85], [tx, 1.13, tz])
  p.kotak(m.merahGelap, [0.55, 0.05, 0.88], [tx, 1.345, tz])
  for (let i = 0; i < 4; i++) {
    const y = 1.0 + i * 0.085
    p.kotak(m.merahGelap, [0.025, 0.062, 0.75], [tx + 0.265, y, tz])
    p.kotak(m.bajaTerang, [0.03, 0.018, 0.32], [tx + 0.285, y, tz])
  }
  p.kotak(m.bajaGelap, [0.05, 0.05, 0.05], [tx, 1.4, tz - 0.26])
  p.kotak(m.bajaGelap, [0.05, 0.05, 0.05], [tx, 1.4, tz + 0.26])
  p.silinder(m.bajaGelap, 0.02, 0.02, 0.56, 10, [tx, 1.43, tz], [Math.PI / 2, 0, 0])

  // Ragum di ujung meja.
  const vx = -9.3
  const vz = 4.05
  p.kotak(m.bajaGelap, [0.24, 0.05, 0.3], [vx, 0.96, vz])
  p.kotak(m.baja, [0.17, 0.17, 0.24], [vx, 1.06, vz])
  p.kotak(m.bajaTerang, [0.22, 0.13, 0.055], [vx, 1.08, vz + 0.13])
  p.kotak(m.bajaTerang, [0.22, 0.13, 0.055], [vx, 1.08, vz + 0.26])
  p.silinder(m.bajaTerang, 0.018, 0.018, 0.36, 10, [vx, 1.08, vz + 0.42], [Math.PI / 2, 0, 0])
  p.silinder(m.bajaTerang, 0.014, 0.014, 0.28, 8, [vx, 1.08, vz + 0.58], [0, 0, Math.PI / 2])

  // Kaleng oli, kunci pas, dan baut di atas meja.
  p.silinder(m.kuning, 0.06, 0.07, 0.15, 14, [-9.15, 1.01, 3.15])
  p.kerucut(m.kuning, 0.06, 0.1, 14, [-9.15, 1.135, 3.15])
  p.silinder(m.bajaTerang, 0.012, 0.012, 0.14, 8, [-9.02, 1.17, 3.15], [0, 0, 0.7])
  p.kotak(m.bajaTerang, [0.045, 0.016, 0.36], [-9.05, 0.95, 3.45], [0, 0.45, 0])
  p.torus(m.bajaTerang, 0.05, 0.014, 8, 14, [-8.89, 0.95, 3.6], [Math.PI / 2, 0.45, 0])
  p.kotak(m.biru, [0.3, 0.03, 0.42], [-9.5, 0.95, 2.9], [0, 0.12, 0])
  for (let i = 0; i < 5; i++) {
    p.silinder(m.bajaTerang, 0.022, 0.022, 0.045, 8, [-9.6 + i * 0.05, 0.985, 2.85 + i * 0.03])
  }

  // Papan perkakas (pegboard) di dinding + perkakas menggantung.
  const px = -9.895
  for (const z of [2.3, 3.85]) {
    p.kotak(m.bajaGelap, [0.035, 1.2, 1.58], [-9.915, 2.12, z])
    p.bidang(m.pegboard, 1.5, 1.125, [px, 2.12, z], [0, Math.PI / 2, 0])
  }
  const hx = -9.84
  // Kunci pas besar & kecil.
  for (const [z, panjang, y] of [[1.82, 0.42, 2.22], [2.06, 0.34, 2.24]] as const) {
    p.kotak(m.bajaTerang, [0.022, panjang, 0.05], [hx, y, z])
    p.torus(m.bajaTerang, 0.052, 0.016, 8, 16, [hx, y + panjang / 2 + 0.02, z], [0, Math.PI / 2, 0])
    p.torus(m.bajaTerang, 0.04, 0.014, 8, 14, [hx, y - panjang / 2 - 0.01, z], [0, Math.PI / 2, 0])
  }
  // Palu.
  p.kotak(m.kayu, [0.03, 0.4, 0.05], [hx, 2.05, 2.42])
  p.kotak(m.bajaTerang, [0.075, 0.085, 0.2], [hx, 2.27, 2.42])
  // Obeng warna-warni.
  const warnaObeng = [m.merah, m.kuning, m.biru]
  warnaObeng.forEach((mat, i) => {
    const z = 2.72 + i * 0.16
    p.kotak(m.bajaTerang, [0.02, 0.24, 0.026], [hx, 2.1, z])
    p.kotak(mat, [0.04, 0.11, 0.045], [hx, 1.9, z])
  })
  // Gergaji besi & tang.
  p.kotak(m.bajaTerang, [0.02, 0.15, 0.52], [hx, 2.2, 3.52])
  p.kotak(m.merah, [0.045, 0.16, 0.17], [hx, 2.1, 3.22])
  p.kotak(m.bajaTerang, [0.02, 0.3, 0.035], [hx, 2.08, 3.88], [0.35, 0, 0])
  p.kotak(m.bajaTerang, [0.02, 0.3, 0.035], [hx, 2.08, 3.88], [-0.35, 0, 0])
  // Selang melingkar & rak kecil kaleng semprot.
  for (let i = 0; i < 3; i++) {
    p.torus(m.oranye, 0.15, 0.035, 8, 18, [hx + 0.01, 2.32, 4.28 - i * 0.05], [0, Math.PI / 2, 0])
  }
  p.kotak(m.bajaGelap, [0.18, 0.03, 0.82], [-9.8, 1.7, 3.92])
  const kaleng = [m.merah, m.kuning, m.biru, m.putih]
  kaleng.forEach((mat, i) => {
    p.silinder(mat, 0.036, 0.036, 0.18, 12, [-9.8, 1.805, 3.6 + i * 0.16])
  })
}

function jerigen(p: Penggabung, m: BahanGarasi, mat: BahanGarasi['merah'], x: number, y: number, z: number, skala = 0.25): void {
  const t = skala * 2
  p.kotak(mat, [t * 0.4, skala * 1.8, skala * 1.0], [x, y + skala * 0.9, z])
  p.kotak(m.bajaGelap, [t * 0.14, skala * 0.22, skala * 0.42], [x, y + skala * 1.9, z])
  p.kotak(m.bajaGelap, [t * 0.12, skala * 0.2, skala * 0.5], [x + t * 0.34, y + skala * 1.3, z])
  p.kotak(mat, [t * 0.06, skala * 0.12, skala * 0.56], [x + t * 0.26, y + skala * 1.4, z])
}

function rakKiri(p: Penggabung, m: BahanGarasi): void {
  const x = -9.52
  for (const lx of [-9.92, -9.12]) {
    for (const lz of [-5.56, -2.84]) p.kotak(m.baja, [0.07, 2.55, 0.07], [lx, 1.275, lz])
  }
  const rakY = [0.4, 1.1, 1.8, 2.45]
  for (const y of rakY) p.kotak(m.bajaGelap, [0.86, 0.045, 2.72], [x, y, -4.2])
  // Penyangga diagonal.
  for (const lz of [-5.56, -2.84]) p.kotak(m.baja, [0.05, 0.05, 0.8], [-9.5, 2.1, lz], [0.7, 0, 0])

  // Rak 1: jerigen, kaleng cat, kardus.
  jerigen(p, m, m.merah, -9.5, 0.425, -5.15, 0.24)
  jerigen(p, m, m.hijau, -9.5, 0.425, -4.78, 0.24)
  p.silinder(m.putih, 0.105, 0.105, 0.22, 16, [-9.5, 0.535, -4.25])
  p.silinder(m.biru, 0.105, 0.105, 0.22, 16, [-9.45, 0.535, -3.97])
  p.silinder(m.putih, 0.06, 0.06, 0.04, 12, [-9.5, 0.66, -4.25])
  p.kotak(m.kardus, [0.46, 0.3, 0.58], [-9.5, 0.575, -3.35])
  p.kotak(m.kardus, [0.36, 0.2, 0.42], [-9.48, 0.825, -3.35], [0, 0.12, 0])

  // Rak 2: cakram rem, kotak alat kecil, botol oli.
  for (let i = 0; i < 4; i++) p.silinder(m.bajaTerang, 0.16, 0.16, 0.028, 20, [-9.52, 1.14 + i * 0.036, -5.12])
  p.silinder(m.bajaGelap, 0.06, 0.06, 0.17, 12, [-9.52, 1.2, -5.12])
  p.kotak(m.biru, [0.4, 0.24, 0.52], [-9.5, 1.245, -4.35])
  p.kotak(m.bajaTerang, [0.03, 0.02, 0.26], [-9.29, 1.26, -4.35])
  const botol = [m.kuning, m.merah, m.putih, m.biru]
  botol.forEach((mat, i) => {
    p.silinder(mat, 0.055, 0.055, 0.24, 12, [-9.5, 1.245, -3.72 + i * 0.17])
    p.silinder(m.bajaGelap, 0.025, 0.025, 0.05, 8, [-9.5, 1.39, -3.72 + i * 0.17])
  })

  // Rak 3: ban, kardus, jerigen.
  ban(p, m, -9.5, 1.98, -5.0, 0.28, 0.1)
  ban(p, m, -9.5, 2.17, -5.0, 0.28, 0.1)
  p.kotak(m.kardus, [0.46, 0.34, 0.72], [-9.5, 1.995, -3.95])
  jerigen(p, m, m.biru, -9.5, 1.825, -3.0, 0.22)
  // Atas: 2 ban + kotak panjang.
  ban(p, m, -9.5, 2.62, -5.0, 0.28, 0.1)
  p.kotak(m.kayu, [0.42, 0.16, 0.85], [-9.5, 2.555, -3.75])
  p.kotak(m.kuning, [0.3, 0.14, 0.35], [-9.5, 2.545, -2.98])
}

function drumOli(p: Penggabung, m: BahanGarasi): void {
  const drum = (x: number, z: number, mat: BahanGarasi['biru']) => {
    p.silinder(mat, 0.3, 0.3, 0.92, 20, [x, 0.46, z])
    for (const y of [0.22, 0.5, 0.78]) p.torus(m.bajaGelap, 0.3, 0.022, 6, 20, [x, y, z], [Math.PI / 2, 0, 0])
    p.silinder(m.bajaGelap, 0.04, 0.04, 0.03, 10, [x + 0.14, 0.93, z + 0.08])
  }
  drum(-8.9, -6.95, m.biru)
  drum(-8.15, -7.22, m.merah)
}

function kabinetKanan(p: Penggabung, m: BahanGarasi): void {
  const x = 9.35
  const z = 3.62
  p.kotak(m.merah, [0.95, 1.05, 1.8], [x, 0.725, z])
  p.kotak(m.bajaGelap, [1.0, 0.05, 1.86], [x, 1.275, z])
  // Roda castor.
  for (const dx of [-0.34, 0.34]) {
    for (const dz of [-0.72, 0.72]) {
      p.silinder(m.karet, 0.06, 0.06, 0.05, 12, [x + dx, 0.08, z + dz], [0, 0, Math.PI / 2])
      p.kotak(m.bajaGelap, [0.06, 0.08, 0.06], [x + dx, 0.15, z + dz])
    }
  }
  // Laci menghadap ke dalam ruangan (-X).
  for (let i = 0; i < 5; i++) {
    const y = 0.33 + i * 0.195
    p.kotak(m.merahGelap, [0.03, 0.165, 1.64], [x - 0.485, y, z])
    p.kotak(m.bajaTerang, [0.04, 0.026, 0.95], [x - 0.51, y + 0.035, z])
  }
  // Barang di atas kabinet.
  p.kotak(m.bajaGelap, [0.36, 0.26, 0.5], [x, 1.43, z - 0.45])
  p.kotak(m.bajaTerang, [0.38, 0.03, 0.52], [x, 1.575, z - 0.45])
  p.kotak(m.merahGelap, [0.32, 0.2, 0.42], [x, 1.4, z + 0.25], [0, 0.15, 0])
  p.silinder(m.bajaTerang, 0.05, 0.05, 0.2, 12, [x - 0.1, 1.4, z + 0.72])
  p.silinder(m.bajaTerang, 0.05, 0.05, 0.2, 12, [x + 0.08, 1.4, z + 0.68])
}

function rakBanDinding(p: Penggabung, m: BahanGarasi): void {
  const x = 9.5
  for (const z of [-4.25, -0.95]) p.kotak(m.baja, [0.1, 2.7, 0.1], [x, 1.35, z])
  p.kotak(m.baja, [0.1, 0.1, 3.4], [x, 2.7, -2.6])
  p.kotak(m.baja, [0.1, 0.1, 3.4], [x, 0.12, -2.6])
  for (const z of [-4.25, -0.95]) {
    p.kotak(m.baja, [0.07, 0.07, 0.6], [x - 0.2, 2.5, z], [0, 0, -0.7])
  }
  const baris = [0.72, 1.42, 2.12]
  baris.forEach((y, i) => {
    p.silinder(m.bajaTerang, 0.036, 0.036, 3.3, 12, [9.44, y, -2.6], [Math.PI / 2, 0, 0])
    const geser = i % 2 === 0 ? 0 : 0.35
    for (const z of [-3.3 + geser, -1.85 + geser]) {
      p.torus(m.karet, 0.32, 0.13, 10, 22, [9.52, y, z], [0, Math.PI / 2, 0])
      p.silinder(m.bajaTerang, 0.19, 0.19, 0.045, 18, [9.5, y, z], [0, 0, Math.PI / 2])
    }
  })
}

function kompresor(p: Penggabung, m: BahanGarasi): void {
  const x = 9.3
  const z = 1.35
  p.silinder(m.biru, 0.3, 0.3, 1.05, 22, [x, 0.44, z], [Math.PI / 2, 0, 0])
  p.bola(m.biru, 0.3, [x, 0.44, z - 0.525], 22)
  p.bola(m.biru, 0.3, [x, 0.44, z + 0.525], 22)
  p.kotak(m.bajaGelap, [0.36, 0.4, 0.44], [x, 0.9, z - 0.32])
  p.kotak(m.bajaGelap, [0.26, 0.08, 0.46], [x, 1.13, z - 0.32])
  p.silinder(m.bajaTerang, 0.13, 0.13, 0.16, 16, [x, 0.9, z + 0.02], [0, 0, Math.PI / 2])
  // Roda & kaki.
  for (const dx of [-0.38, 0.38]) {
    p.silinder(m.karet, 0.2, 0.2, 0.075, 18, [x + dx, 0.2, z + 0.5], [0, 0, Math.PI / 2])
    p.silinder(m.bajaTerang, 0.07, 0.07, 0.085, 12, [x + dx, 0.2, z + 0.5], [0, 0, Math.PI / 2])
  }
  p.kotak(m.bajaGelap, [0.5, 0.06, 0.12], [x, 0.07, z - 0.45])
  // Manometer & selang.
  p.silinder(m.bajaTerang, 0.075, 0.075, 0.035, 18, [x - 0.26, 1.25, z - 0.18], [0, 0, Math.PI / 2])
  p.silinder(m.putih, 0.062, 0.062, 0.04, 18, [x - 0.265, 1.25, z - 0.18], [0, 0, Math.PI / 2])
  for (let i = 0; i < 3; i++) {
    p.torus(m.karet, 0.16, 0.032, 8, 18, [x - 0.1 - i * 0.035, 1.0, z + 0.42], [0, Math.PI / 2, 0])
  }
}

function standMesin(p: Penggabung, m: BahanGarasi): void {
  const x = 5.9
  const z = -6.35
  // Rangka & roda.
  p.kotak(m.baja, [0.14, 0.1, 1.6], [x, 0.09, z])
  p.kotak(m.baja, [1.15, 0.09, 0.12], [x, 0.08, z - 0.25])
  p.kotak(m.baja, [1.15, 0.09, 0.12], [x, 0.08, z + 0.5])
  for (const dx of [-0.5, 0.5]) {
    p.silinder(m.karet, 0.07, 0.07, 0.06, 12, [x + dx, 0.07, z - 0.25], [0, 0, Math.PI / 2])
    p.silinder(m.karet, 0.07, 0.07, 0.06, 12, [x + dx, 0.07, z + 0.5], [0, 0, Math.PI / 2])
  }
  // Tiang & kepala putar.
  p.kotak(m.baja, [0.13, 1.2, 0.14], [x, 0.72, z - 0.45])
  p.kotak(m.bajaTerang, [0.3, 0.3, 0.16], [x, 1.28, z - 0.45])
  p.kotak(m.bajaGelap, [0.09, 0.09, 0.42], [x, 1.28, z - 0.2])
  // Blok mesin.
  p.kotak(m.baja, [0.62, 0.5, 0.62], [x, 1.12, z + 0.15])
  p.kotak(m.bajaTerang, [0.66, 0.13, 0.66], [x, 1.43, z + 0.15])
  p.kotak(m.merah, [0.44, 0.11, 0.62], [x, 1.545, z + 0.15])
  p.kotak(m.bajaGelap, [0.46, 0.16, 0.5], [x, 0.8, z + 0.15])
  for (let i = 0; i < 4; i++) {
    p.silinder(m.bajaTerang, 0.045, 0.045, 0.08, 10, [x, 1.63, z - 0.07 + i * 0.15])
  }
  // Pulley & tutup timing.
  p.silinder(m.bajaTerang, 0.13, 0.13, 0.08, 18, [x, 1.33, z + 0.5], [Math.PI / 2, 0, 0])
  p.silinder(m.bajaTerang, 0.085, 0.085, 0.08, 16, [x - 0.01, 1.06, z + 0.5], [Math.PI / 2, 0, 0])
  p.kotak(m.bajaGelap, [0.6, 0.16, 0.06], [x, 1.1, z + 0.48])
  // Pipa knalpot melengkung.
  for (let i = 0; i < 3; i++) {
    p.silinder(m.bajaTerang, 0.035, 0.035, 0.3, 10, [x - 0.36, 1.34 - i * 0.03, z - 0.03 + i * 0.13], [0.5, 0, 0.25])
  }
}

function detailKecil(p: Penggabung, m: BahanGarasi): void {
  // APAR di dinding belakang kanan rolling door.
  const ax = 3.35
  const az = -7.72
  p.silinder(m.merah, 0.085, 0.085, 0.52, 16, [ax, 0.86, az])
  p.bola(m.merah, 0.085, [ax, 1.12, az], 16)
  p.silinder(m.bajaGelap, 0.03, 0.03, 0.09, 10, [ax, 1.2, az])
  p.kotak(m.bajaGelap, [0.1, 0.05, 0.06], [ax + 0.02, 1.26, az])
  p.silinder(m.karet, 0.015, 0.015, 0.42, 8, [ax - 0.1, 1.0, az + 0.03], [0.25, 0, -0.22])
  p.kotak(m.baja, [0.22, 0.06, 0.06], [ax, 0.72, az - 0.07])

  // Panel listrik di dinding belakang kiri + pipa conduit.
  const bx = -5.6
  p.kotak(m.bajaGelap, [0.55, 0.72, 0.11], [bx, 2.7, -7.92])
  p.kotak(m.baja, [0.46, 0.62, 0.03], [bx, 2.7, -7.855])
  p.kotak(m.hijau, [0.035, 0.035, 0.02], [bx - 0.14, 2.9, -7.835])
  p.kotak(m.lampu, [0.035, 0.035, 0.02], [bx - 0.06, 2.9, -7.835])
  p.kotak(m.merah, [0.035, 0.035, 0.02], [bx + 0.02, 2.9, -7.835])
  p.silinder(m.baja, 0.03, 0.03, 1.5, 10, [bx, 3.82, -7.9])
  p.silinder(m.baja, 0.03, 0.03, 2.7, 10, [bx + 1.35, 3.4, -7.9], [0, 0, Math.PI / 2])
  p.kotak(m.bajaGelap, [0.12, 0.2, 0.1], [bx + 2.6, 3.4, -7.9])

  // Pipa tembaga & pipa pemadam sepanjang dinding.
  p.silinder(m.tembaga, 0.05, 0.05, 15.6, 12, [-9.82, 5.0, 0], [Math.PI / 2, 0, 0])
  p.silinder(m.tembaga, 0.05, 0.05, 15.6, 12, [9.82, 5.0, 0], [Math.PI / 2, 0, 0])
  for (const z of [-5.5, -1.5, 2.5, 6.2]) {
    p.kotak(m.bajaGelap, [0.1, 0.16, 0.12], [-9.9, 5.0, z])
    p.kotak(m.bajaGelap, [0.1, 0.16, 0.12], [9.9, 5.0, z])
  }
  // Pipa pemadam merah di dinding belakang + riser.
  p.silinder(m.merah, 0.055, 0.055, 19.4, 12, [0, 5.05, -7.84], [0, 0, Math.PI / 2])
  p.silinder(m.merah, 0.055, 0.055, 5.05, 12, [-9.6, 2.525, -7.84])
  for (const x of [-7, -3.4, 3.4, 7]) p.kotak(m.bajaGelap, [0.12, 0.18, 0.12], [x, 5.05, -7.9])
  // Pipa vertikal sudut depan.
  for (const x of [-9.84, 9.84]) {
    p.silinder(m.bajaGelap, 0.07, 0.07, 6.2, 12, [x, 3.1, 7.0])
  }

  // Selang angin digulung di dinding kanan.
  const hx = 9.84
  for (let i = 0; i < 4; i++) {
    p.torus(i % 2 === 0 ? m.kuning : m.oranye, 0.21, 0.03, 8, 20, [hx - 0.02 - i * 0.035, 2.1, -0.15], [0, Math.PI / 2, 0])
  }
  p.silinder(m.bajaGelap, 0.06, 0.06, 0.22, 12, [hx - 0.05, 2.1, -0.15], [0, 0, Math.PI / 2])
  p.kotak(m.baja, [0.07, 0.3, 0.16], [hx + 0.02, 2.1, -0.15])

  // Rak kecil kaleng semprot di dinding kanan dekat belakang.
  p.kotak(m.bajaGelap, [0.22, 0.035, 1.2], [9.86, 1.92, -6.45])
  const warna = [m.merah, m.kuning, m.biru, m.putih, m.hijau]
  warna.forEach((mat, i) => {
    p.silinder(mat, 0.04, 0.04, 0.19, 12, [9.86, 2.035, -6.92 + i * 0.23])
  })
}

function kerucutLaluLintas(p: Penggabung, m: BahanGarasi): void {
  const posisi: Array<[number, number, number]> = [[7.65, 5.65, 0], [8.3, 6.15, 0.4], [7.15, 6.45, 0.9]]
  for (const [x, z, rot] of posisi) {
    p.kotak(m.oranye, [0.42, 0.035, 0.42], [x, 0.018, z], [0, rot, 0])
    p.kerucut(m.oranye, 0.17, 0.54, 18, [x, 0.3, z])
    p.torus(m.putih, 0.115, 0.036, 8, 18, [x, 0.33, z], [Math.PI / 2, 0, 0])
  }
  // Satu kerucut rebah.
  p.kotak(m.oranye, [0.42, 0.035, 0.42], [6.65, 0.018, 6.2], [0, 0.5, 0])
  p.kerucut(m.oranye, 0.17, 0.54, 18, [6.75, 0.17, 6.06], [Math.PI / 2 - 0.15, 0, 0.6])
}

function sudutDepan(p: Penggabung, m: BahanGarasi): void {
  // Tumpukan kardus di sudut depan-kiri.
  p.kotak(m.kardus, [0.72, 0.52, 0.62], [-9.35, 0.26, 7.45], [0, 0.12, 0])
  p.kotak(m.kardus, [0.6, 0.4, 0.5], [-9.38, 0.72, 7.42], [0, -0.18, 0])
  p.kotak(m.kardus, [0.42, 0.3, 0.42], [-8.72, 0.15, 7.5], [0, 0.4, 0])
  p.kotak(m.kayu, [0.95, 0.1, 0.7], [-9.3, 1.0, 7.44], [0, 0.08, 0])

  // Dua ban cadangan di sudut depan-kanan.
  ban(p, m, 9.15, 0.14, 7.25)
  ban(p, m, 9.13, 0.39, 7.27)
  p.silinder(m.bajaTerang, 0.2, 0.2, 0.04, 18, [9.15, 0.6, 7.25])
}
