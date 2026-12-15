import * as THREE from 'three'

interface SegitigaJalan {
  a: THREE.Vector3
  b: THREE.Vector3
  c: THREE.Vector3
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  luas: number
}

export interface Lintasan {
  segitiga: SegitigaJalan[]
  sel: Map<string, number[]>
  posisiAwal: THREE.Vector3
  arahAwal: THREE.Vector3
  panjang: number
  lebar: number
  tinggi: number
}

export interface PosisiDiJalan {
  x: number
  z: number
  tinggi: number
}

const UKURAN_SEL = 12
const LEBAR_JALAN_PERKIRAAN = 8

function skorNamaJalan(nama: string): number {
  const n = nama.toLowerCase()
  if (/roadmd(?!grav)|road05[ac]/i.test(n) && !/decal|mark|sidewalk|kerb/i.test(n)) return 0
  if (/badan[_-]?jalan/.test(n)) return 1
  if (/jalan_(lingkar|lintas)/.test(n) && /asphalt|aspal/.test(n)) return 2
  if (/asphalt|aspal/.test(n)) return 3
  if (/road|track/.test(n) && !/decal|mark|sidewalk|kerb|grav|grass/i.test(n)) return 4
  return Infinity
}

function meshJalan(akar: THREE.Object3D): THREE.Mesh[] {
  const hasil: THREE.Mesh[] = []
  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    if (skorNamaJalan(mesh.name) !== Infinity) hasil.push(mesh)
  })
  return hasil
}

export function cariMeshJalan(akar: THREE.Object3D): THREE.Mesh | null {
  return meshJalan(akar).sort(
    (a, b) => (b.geometry.attributes.position?.count ?? 0) - (a.geometry.attributes.position?.count ?? 0),
  )[0] ?? null
}

function kunciSel(ix: number, iz: number): string {
  return `${ix},${iz}`
}

function tambahSegitiga(
  segitiga: SegitigaJalan[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
): void {
  const luas = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) * 0.5
  if (luas < 1e-5) return

  segitiga.push({
    a,
    b,
    c,
    minX: Math.min(a.x, b.x, c.x),
    maxX: Math.max(a.x, b.x, c.x),
    minZ: Math.min(a.z, b.z, c.z),
    maxZ: Math.max(a.z, b.z, c.z),
    luas,
  })
}

export function buatLintasan(akar: THREE.Object3D): Lintasan {
  akar.updateMatrixWorld(true)
  const daftarJalan = meshJalan(akar)
  if (daftarJalan.length === 0) {
    throw new Error('Mesh jalan tidak ditemukan di RuteJalan.glb')
  }

  const segitiga: SegitigaJalan[] = []
  const titikA = new THREE.Vector3()
  const titikB = new THREE.Vector3()
  const titikC = new THREE.Vector3()

  for (const mesh of daftarJalan) {
    const geometri = mesh.geometry
    const posisi = geometri.attributes.position as THREE.BufferAttribute | undefined
    if (!posisi) continue

    const dunia = new Array<THREE.Vector3>(posisi.count)
    for (let i = 0; i < posisi.count; i++) {
      dunia[i] = new THREE.Vector3().fromBufferAttribute(posisi, i).applyMatrix4(mesh.matrixWorld)
    }

    const indeks = geometri.index
    const jumlah = indeks?.count ?? posisi.count
    const awal = Math.max(0, geometri.drawRange.start)
    const akhir = Math.min(jumlah, awal + geometri.drawRange.count)
    for (let i = awal; i + 2 < akhir; i += 3) {
      const ia = indeks ? indeks.getX(i) : i
      const ib = indeks ? indeks.getX(i + 1) : i + 1
      const ic = indeks ? indeks.getX(i + 2) : i + 2
      titikA.copy(dunia[ia])
      titikB.copy(dunia[ib])
      titikC.copy(dunia[ic])
      tambahSegitiga(segitiga, titikA.clone(), titikB.clone(), titikC.clone())
    }
  }

  if (segitiga.length === 0) throw new Error('Mesh jalan tidak memiliki permukaan yang bisa dilalui')

  const sel = new Map<string, number[]>()
  let luasTotal = 0
  let tinggiTertimbang = 0
  let segitigaAwal = segitiga[0]
  for (let indeks = 0; indeks < segitiga.length; indeks++) {
    const t = segitiga[indeks]
    luasTotal += t.luas
    tinggiTertimbang += ((t.a.y + t.b.y + t.c.y) / 3) * t.luas
    if (t.luas > segitigaAwal.luas) segitigaAwal = t

    const ixMin = Math.floor(t.minX / UKURAN_SEL)
    const ixMaks = Math.floor(t.maxX / UKURAN_SEL)
    const izMin = Math.floor(t.minZ / UKURAN_SEL)
    const izMaks = Math.floor(t.maxZ / UKURAN_SEL)
    for (let ix = ixMin; ix <= ixMaks; ix++) {
      for (let iz = izMin; iz <= izMaks; iz++) {
        const kunci = kunciSel(ix, iz)
        const daftar = sel.get(kunci)
        if (daftar) daftar.push(indeks)
        else sel.set(kunci, [indeks])
      }
    }
  }

  const posisiAwal = segitigaAwal.a.clone().add(segitigaAwal.b).add(segitigaAwal.c).multiplyScalar(1 / 3)
  const sisi = [
    segitigaAwal.b.clone().sub(segitigaAwal.a),
    segitigaAwal.c.clone().sub(segitigaAwal.b),
    segitigaAwal.a.clone().sub(segitigaAwal.c),
  ].sort((a, b) => b.x * b.x + b.z * b.z - (a.x * a.x + a.z * a.z))
  const arahAwal = sisi[0].setY(0).normalize()
  if (arahAwal.lengthSq() < 1e-8) arahAwal.set(0, 0, -1)

  const lintasan: Lintasan = {
    segitiga,
    sel,
    posisiAwal,
    arahAwal,
    panjang: luasTotal / LEBAR_JALAN_PERKIRAAN,
    lebar: LEBAR_JALAN_PERKIRAAN,
    tinggi: tinggiTertimbang / luasTotal,
  }

  // Cari titik awal yang cukup lebar agar bodi mobil langsung berada di aspal.
  // Kumpulkan semua calon valid dari segitiga terbesar, lalu pilih yang paling
  // di tengah jalan (dekat pusat kotak besar seluruh jalan), bukan di pojok/tepi.
  const calonMulai = [...segitiga].sort((a, b) => b.luas - a.luas).slice(0, 120)

  // Pusat kotak besar seluruh jalan = referensi "tengah jalan"
  const kotakJalan = new THREE.Box3()
  for (const t of segitiga) {
    kotakJalan.expandByPoint(t.a)
    kotakJalan.expandByPoint(t.b)
    kotakJalan.expandByPoint(t.c)
  }
  const tengahJalan = kotakJalan.getCenter(new THREE.Vector3())

  const calonValid: Array<{
    x: number
    z: number
    tinggi: number
    arah: THREE.Vector3
    jarakKePusat: number
  }> = []

  for (const calon of calonMulai) {
    const x = (calon.a.x + calon.b.x + calon.c.x) / 3
    const z = (calon.a.z + calon.b.z + calon.c.z) / 3
    const arahCalon = [
      calon.b.clone().sub(calon.a),
      calon.c.clone().sub(calon.b),
      calon.a.clone().sub(calon.c),
    ].sort((a, b) => b.x * b.x + b.z * b.z - (a.x * a.x + a.z * a.z))

    for (const arah of arahCalon) {
      arah.setY(0).normalize()
      const aman = batasiKeJalan(lintasan, x, z, 1.1, arah.x, arah.z, 0.7)
      if (!aman) continue

      const jarakKePusat = aman.x - tengahJalan.x
      const jarakKePusatZ = aman.z - tengahJalan.z
      const jarak = Math.sqrt(jarakKePusat * jarakKePusat + jarakKePusatZ * jarakKePusatZ)

      calonValid.push({
        x: aman.x,
        z: aman.z,
        tinggi: aman.tinggi,
        arah: arah.clone(),
        jarakKePusat: jarak,
      })
      break
    }
  }

  if (calonValid.length > 0) {
    // Pilih calon terdekat dengan pusat jalan = paling tengah, bukan pojok
    calonValid.sort((a, b) => a.jarakKePusat - b.jarakKePusat)
    const terbaik = calonValid[0]
    lintasan.posisiAwal.set(terbaik.x, terbaik.tinggi, terbaik.z)
    lintasan.arahAwal.copy(terbaik.arah)
    return lintasan
  }

  return lintasan
}

export function posisiDiJalur(
  lintasan: Lintasan,
  _t: number,
  samping = 0,
): { posisi: THREE.Vector3; arah: THREE.Vector3; normal: THREE.Vector3 } {
  const arah = lintasan.arahAwal.clone()
  const normal = new THREE.Vector3(-arah.z, 0, arah.x)
  const posisi = lintasan.posisiAwal.clone().addScaledVector(normal, samping)
  return { posisi, arah, normal }
}

function titikTerdekatPadaSisi(
  x: number,
  z: number,
  a: THREE.Vector3,
  b: THREE.Vector3,
): { x: number; z: number; tinggi: number } {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const panjang2 = dx * dx + dz * dz
  const u = panjang2 > 1e-10
    ? THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / panjang2, 0, 1)
    : 0
  return { x: a.x + dx * u, z: a.z + dz * u, tinggi: a.y + (b.y - a.y) * u }
}

export function cariPermukaanJalan(
  lintasan: Lintasan,
  x: number,
  z: number,
  jarakMaks: number,
): (PosisiDiJalan & { jarak: number }) | null {
  const ix = Math.floor(x / UKURAN_SEL)
  const iz = Math.floor(z / UKURAN_SEL)
  const radiusSel = Math.ceil(jarakMaks / UKURAN_SEL) + 1
  const sudahDilihat = new Set<number>()
  const jarakMaks2 = jarakMaks * jarakMaks
  let terbaik: (PosisiDiJalan & { jarak: number }) | null = null

  const uji = (px: number, pz: number, tinggi: number): void => {
    const jarak2 = (x - px) ** 2 + (z - pz) ** 2
    if (jarak2 > jarakMaks2 || (terbaik && jarak2 > terbaik.jarak * terbaik.jarak)) return
    if (terbaik && jarak2 === terbaik.jarak * terbaik.jarak && tinggi <= terbaik.tinggi) return
    terbaik = { x: px, z: pz, tinggi, jarak: Math.sqrt(jarak2) }
  }

  for (let dx = -radiusSel; dx <= radiusSel; dx++) {
    for (let dz = -radiusSel; dz <= radiusSel; dz++) {
      const daftar = lintasan.sel.get(kunciSel(ix + dx, iz + dz))
      if (!daftar) continue

      for (const indeks of daftar) {
        if (sudahDilihat.has(indeks)) continue
        sudahDilihat.add(indeks)
        const t = lintasan.segitiga[indeks]
        const penyebut = (t.b.z - t.c.z) * (t.a.x - t.c.x) + (t.c.x - t.b.x) * (t.a.z - t.c.z)
        if (Math.abs(penyebut) < 1e-10) continue
        const wa = ((t.b.z - t.c.z) * (x - t.c.x) + (t.c.x - t.b.x) * (z - t.c.z)) / penyebut
        const wb = ((t.c.z - t.a.z) * (x - t.c.x) + (t.a.x - t.c.x) * (z - t.c.z)) / penyebut
        const wc = 1 - wa - wb

        if (wa >= -1e-5 && wb >= -1e-5 && wc >= -1e-5) {
          uji(x, z, wa * t.a.y + wb * t.b.y + wc * t.c.y)
          continue
        }

        const sisi = [
          titikTerdekatPadaSisi(x, z, t.a, t.b),
          titikTerdekatPadaSisi(x, z, t.b, t.c),
          titikTerdekatPadaSisi(x, z, t.c, t.a),
        ]
        for (const p of sisi) {
          const h = ((t.b.z - t.c.z) * (p.x - t.c.x) + (t.c.x - t.b.x) * (p.z - t.c.z)) / penyebut
          const k = ((t.c.z - t.a.z) * (p.x - t.c.x) + (t.a.x - t.c.x) * (p.z - t.c.z)) / penyebut
          uji(p.x, p.z, h * t.a.y + k * t.b.y + (1 - h - k) * t.c.y)
        }
      }
    }
  }

  return terbaik
}

/** Menghapus segitiga rumput yang menutupi permukaan aspal. */
export function bersihkanRumputDiJalan(akar: THREE.Object3D, lintasan: Lintasan): void {
  akar.updateMatrixWorld(true)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const tengah = new THREE.Vector3()

  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry || !/grass|rumput/i.test(mesh.name)) return
    if (Array.isArray(mesh.material) && mesh.geometry.groups.length > 0) return

    const geometri = mesh.geometry
    const posisi = geometri.attributes.position as THREE.BufferAttribute | undefined
    if (!posisi) return
    const indeks = geometri.index
    const jumlah = indeks?.count ?? posisi.count
    const awal = Math.max(0, geometri.drawRange.start)
    const akhir = Math.min(jumlah, awal + geometri.drawRange.count)
    const indeksAman: number[] = []
    let diubah = false

    for (let i = awal; i + 2 < akhir; i += 3) {
      const ia = indeks ? indeks.getX(i) : i
      const ib = indeks ? indeks.getX(i + 1) : i + 1
      const ic = indeks ? indeks.getX(i + 2) : i + 2
      a.fromBufferAttribute(posisi, ia).applyMatrix4(mesh.matrixWorld)
      b.fromBufferAttribute(posisi, ib).applyMatrix4(mesh.matrixWorld)
      c.fromBufferAttribute(posisi, ic).applyMatrix4(mesh.matrixWorld)
      tengah.copy(a).add(b).add(c).multiplyScalar(1 / 3)

      const permukaan = cariPermukaanJalan(lintasan, tengah.x, tengah.z, 0.05)
      if (permukaan && tengah.y >= permukaan.tinggi - 0.04) {
        diubah = true
        continue
      }

      indeksAman.push(ia, ib, ic)
    }

    if (!diubah) return
    if (indeksAman.length === 0) {
      mesh.visible = false
      return
    }

    geometri.setIndex(indeksAman)
    geometri.clearGroups()
    geometri.setDrawRange(0, indeksAman.length)
    geometri.computeBoundingBox()
    geometri.computeBoundingSphere()
  })
}

const POLA_PEMBATAS_RUTE =
  /cougarct\d+_DFF_(?:drComplex\d*|wood01g|tool_store|toolwall\d*|spg_wall\d*|wall\w*|fence\w*|guard\w*)/i

/**
 * Menyembunyikan SEMUA prop pembatas/pagar/dinding/guardrail pinggir jalan
 * bawaan map (grup "cougarct*_DFF") yang menempel di tepi aspal.
 *
 * Nama asli dari RuteJalan.glb: wall316, wall866, wall866grb, wall516,
 * wall621, guardr03, guarda2_512, spg_wall1, fence55*, drComplex1, dll.
 * Dengan disembunyikan, yang terlihat hanya tebing/terrain alami — bukan
 * pembatas buatan yang menempel pas di tepi jalan.
 */
export function sembunyikanPembatasTepiJalan(akar: THREE.Object3D): number {
  let disembunyikan = 0
  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh) return
    if (!POLA_PEMBATAS_RUTE.test(mesh.name)) return
    mesh.visible = false
    disembunyikan++
  })
  return disembunyikan
}

/** Menahan seluruh tapak mobil di permukaan jalan dan mengikuti tinggi aspal. */
export function batasiKeJalan(
  lintasan: Lintasan,
  x: number,
  z: number,
  radius: number,
  arahX: number,
  arahZ: number,
  sumbu: number,
): PosisiDiJalan | null {
  const toleransiSambungan = 0.35
  const pusat = cariPermukaanJalan(lintasan, x, z, toleransiSambungan)
  if (!pusat) return null

  const maju = new THREE.Vector2(arahX, arahZ)
  if (maju.lengthSq() < 1e-8) maju.set(0, -1)
  else maju.normalize()
  const samping = new THREE.Vector2(-maju.y, maju.x)
  const offsetRoda = Math.max(0, radius * 0.72)

  for (const posisiLingkaran of [-sumbu, sumbu]) {
    const cx = pusat.x + maju.x * posisiLingkaran
    const cz = pusat.z + maju.y * posisiLingkaran
    const titikUji = [
      [cx, cz],
      [cx + maju.x * offsetRoda, cz + maju.y * offsetRoda],
      [cx - maju.x * offsetRoda, cz - maju.y * offsetRoda],
      [cx + samping.x * offsetRoda, cz + samping.y * offsetRoda],
      [cx - samping.x * offsetRoda, cz - samping.y * offsetRoda],
    ]
    for (const [px, pz] of titikUji) {
      if (!cariPermukaanJalan(lintasan, px, pz, 0.12)) return null
    }
  }

  return { x: pusat.x, z: pusat.z, tinggi: pusat.tinggi }
}
