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

interface Permukaan {
  segitiga: SegitigaJalan[]
  sel: Map<string, number[]>
}

export interface Lintasan extends Permukaan {
  gravel?: Permukaan
  posisiAwal: THREE.Vector3
  arahAwal: THREE.Vector3
  panjang: number
  lebar: number
  tinggi: number
  batasFisik?: boolean
  lebarBahu?: number
}

export interface PosisiDiJalan {
  x: number
  z: number
  tinggi: number
}

const UKURAN_SEL = 12
const LEBAR_JALAN_PERKIRAAN = 8

const POLA_JALAN = /asphalt|aspal/i
const POLA_BUKAN_JALAN = /decal|mark|sidewalk|kerb|grav|grass|rumput/i

function skorNamaJalan(nama: string): number {
  const n = nama.toLowerCase()
  if (POLA_JALAN.test(n) && !POLA_BUKAN_JALAN.test(n)) return 0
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

function indeksPermukaan(daftarJalan: THREE.Mesh[]) {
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

  return { segitiga, sel, segitigaAwal, luasTotal, tinggiTertimbang }
}

export function buatLintasan(akar: THREE.Object3D): Lintasan {
  akar.updateMatrixWorld(true)
  const daftarJalan = meshJalan(akar)
  if (!daftarJalan.length) throw new Error('Mesh aspal tidak ditemukan pada lintasan')
  const { segitiga, sel, segitigaAwal, luasTotal, tinggiTertimbang } = indeksPermukaan(daftarJalan)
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

  const aspal = daftarJalan.find(mesh => mesh.name === 'Main_Asphalt')
  if (aspal?.userData.width_m && aspal.userData.length_m) {
    // Grid Teluk Selatan dalam koordinat GLB, sebelum model dipusatkan.
    lintasan.lebar = aspal.userData.width_m
    lintasan.panjang = aspal.userData.length_m
    if (aspal.userData.start && aspal.userData.forward) {
      // Kerb level 2-6 selebar 65 cm, dengan pagar/penanda di luarnya.
      lintasan.lebarBahu = .65
      lintasan.posisiAwal.fromArray(aspal.userData.start).applyMatrix4(aspal.matrixWorld)
      lintasan.arahAwal.fromArray(aspal.userData.forward).applyMatrix4(aspal.matrixWorld).sub(lintasan.posisiAwal).normalize()
      return lintasan
    }
    lintasan.posisiAwal.set(74, 0, 255.71646).applyMatrix4(akar.matrixWorld)
    lintasan.arahAwal.set(1, 0, 0).transformDirection(akar.matrixWorld)
    lintasan.batasFisik = true
    const gravel = akar.getObjectByName('Gravel_Traps')
    if (gravel instanceof THREE.Mesh) lintasan.gravel = indeksPermukaan([gravel])
    return lintasan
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
  lintasan: Permukaan,
  x: number,
  z: number,
  jarakMaks: number,
): (PosisiDiJalan & { jarak: number }) | null {
  const ix = Math.floor(x / UKURAN_SEL)
  const iz = Math.floor(z / UKURAN_SEL)
  const radiusSel = Math.ceil(jarakMaks / UKURAN_SEL)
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
        if (x < t.minX - jarakMaks || x > t.maxX + jarakMaks ||
            z < t.minZ - jarakMaks || z > t.maxZ + jarakMaks) continue
        const penyebut = (t.b.z - t.c.z) * (t.a.x - t.c.x) + (t.c.x - t.b.x) * (t.a.z - t.c.z)
        if (Math.abs(penyebut) < 1e-10) continue
        const wa = ((t.b.z - t.c.z) * (x - t.c.x) + (t.c.x - t.b.x) * (z - t.c.z)) / penyebut
        const wb = ((t.c.z - t.a.z) * (x - t.c.x) + (t.a.x - t.c.x) * (z - t.c.z)) / penyebut
        const wc = 1 - wa - wb

        if (wa >= -1e-5 && wb >= -1e-5 && wc >= -1e-5) {
          uji(x, z, wa * t.a.y + wb * t.b.y + wc * t.c.y)
          continue
        }
        if (jarakMaks === 0) continue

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

/** Pertahankan gerak sejajar tepi saat roda melewati garis aspal. */
export function batasiKeJalan(
  lintasan: Lintasan,
  x: number,
  z: number,
  radius: number,
  arahX: number,
  arahZ: number,
  sumbu: number,
): (PosisiDiJalan & { diBahu?: boolean }) | null {
  if (lintasan.batasFisik) return { x, z, tinggi: lintasan.tinggi }

  const panjang = Math.hypot(arahX, arahZ)
  const fx = panjang > 1e-5 ? arahX / panjang : 0
  const fz = panjang > 1e-5 ? arahZ / panjang : -1
  const tapak = Math.max(0, radius * .72)

  const batas = lintasan.lebarBahu ?? .12
  let diBahu = false

  // Koreksi hanya komponen yang keluar aspal. Ambil pelanggaran terdalam
  // agar dua roda di sisi yang sama tidak mendorong bodi dua kali.
  for (let iterasi = 0; iterasi < 4; iterasi++) {
    let dx = 0, dz = 0, terdalam = batas
    for (const ujung of [-1, 1]) {
      for (const sisi of [-1, 0, 1]) {
        const maju = ujung * (sumbu + (sisi === 0 ? tapak : 0))
        const px = x + fx * maju - fz * sisi * tapak
        const pz = z + fz * maju + fx * sisi * tapak
        if (cariPermukaanJalan(lintasan, px, pz, 0)) continue
        // Cukup jauh untuk satu frame pada 20 fps dan dorongan dari lawan.
        const dekat = cariPermukaanJalan(lintasan, px, pz, 6)
        if (!dekat) return null
        // Abaikan selisih kecil pada sambungan segitiga aspal.
        if (lintasan.lebarBahu && dekat.jarak > .04) diBahu = true
        if (dekat.jarak <= terdalam) continue
        terdalam = dekat.jarak
        const skala = (terdalam - batas + .005) / terdalam
        dx = (dekat.x - px) * skala
        dz = (dekat.z - pz) * skala
      }
    }
    if (!dx && !dz) break
    x += dx
    z += dz
  }
  const pusat = cariPermukaanJalan(lintasan, x, z, .35)
  return pusat && { x: pusat.x, z: pusat.z, tinggi: pusat.tinggi, diBahu }
}
