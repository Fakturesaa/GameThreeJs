import * as THREE from 'three'

export interface Lintasan {
  jalur: THREE.CatmullRomCurve3
  titik: THREE.Vector3[]
  panjang: number
  lebar: number
  tinggi: number
}

const JUMLAH_BIN = 720

function skorNamaJalan(nama: string): number {
  const n = nama.toLowerCase()
  if (/badan[_-]?jalan/.test(n)) return 0
  if (/jalan_(lingkar|lintas)/.test(n) && /asphalt|aspal/.test(n)) return 1
  if (/asphalt|aspal/.test(n)) return 2
  if (/road|track/.test(n)) return 3
  return Infinity
}

export function cariMeshJalan(akar: THREE.Object3D): THREE.Mesh | null {
  let kandidatNama: THREE.Mesh | null = null
  let skorTerbaik = Infinity
  let vertexTerbaik = -1
  let cadangan: THREE.Mesh | null = null
  let vertexCadangan = -1

  akar.traverse((anak) => {
    const mesh = anak as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const jumlah = mesh.geometry.attributes.position?.count ?? 0
    if (jumlah === 0) return

    const skor = skorNamaJalan(mesh.name)
    if (skor !== Infinity && (skor < skorTerbaik || (skor === skorTerbaik && jumlah > vertexTerbaik))) {
      kandidatNama = mesh
      skorTerbaik = skor
      vertexTerbaik = jumlah
    }

    if (/pohon|tree|daun|leaf|tajuk|ground|grass|tanah|plane|rumput/i.test(mesh.name)) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const ukuran = mesh.geometry.boundingBox!.getSize(new THREE.Vector3())
    const vertikal = Math.max(ukuran.x, ukuran.y, ukuran.z)
    const terendah = Math.min(ukuran.x, ukuran.y, ukuran.z)
    if (terendah > 2 || terendah > vertikal * 0.05) return
    if (jumlah > vertexCadangan) {
      cadangan = mesh
      vertexCadangan = jumlah
    }
  })

  return kandidatNama ?? cadangan
}

export function buatLintasan(akar: THREE.Object3D, jumlahBin = JUMLAH_BIN): Lintasan {
  const jalan = cariMeshJalan(akar)
  if (!jalan) throw new Error('Mesh aspal tidak ditemukan di dalam model lintasan')

  jalan.updateWorldMatrix(true, false)
  const atribut = jalan.geometry.attributes.position as THREE.BufferAttribute
  const dunia: THREE.Vector3[] = []
  const v = new THREE.Vector3()
  for (let i = 0; i < atribut.count; i++) {
    v.fromBufferAttribute(atribut, i).applyMatrix4(jalan.matrixWorld)
    dunia.push(v.clone())
  }
  if (dunia.length === 0) throw new Error('Mesh aspal tidak punya vertex')

  const kotak = new THREE.Box3().setFromPoints(dunia)
  const pusat = kotak.getCenter(new THREE.Vector3())

  const radius = new Float64Array(jumlahBin)
  const tinggi = new Float64Array(jumlahBin).fill(-Infinity)
  const hitung = new Uint32Array(jumlahBin)
  const rMin = new Float64Array(jumlahBin).fill(Infinity)
  const rMaks = new Float64Array(jumlahBin).fill(-Infinity)

  for (const p of dunia) {
    const dx = p.x - pusat.x
    const dz = p.z - pusat.z
    const sudut = Math.atan2(dz, dx)
    const bin = Math.min(jumlahBin - 1, Math.floor(((sudut + Math.PI) / (Math.PI * 2)) * jumlahBin))
    const r = Math.hypot(dx, dz)

    radius[bin] += r
    if (p.y > tinggi[bin]) tinggi[bin] = p.y
    hitung[bin] += 1
    if (r < rMin[bin]) rMin[bin] = r
    if (r > rMaks[bin]) rMaks[bin] = r
  }

  const lebarPerBin: number[] = new Array(jumlahBin).fill(NaN)
  let jumlahBinTerisi = 0
  for (let i = 0; i < jumlahBin; i++) {
    if (hitung[i] === 0) continue
    radius[i] /= hitung[i]
    lebarPerBin[i] = rMaks[i] - rMin[i]
    jumlahBinTerisi++
  }
  if (jumlahBinTerisi < 8) {
    throw new Error('Sebaran vertex aspal tidak membentuk lingkaran tertutup')
  }

  const punyaData = Array.from({ length: jumlahBin }, (_, i) => hitung[i] > 0)
  isiKosong(radius, [...punyaData])
  isiKosong(tinggi, [...punyaData])
  isiKosong(lebarPerBin, punyaData)

  const halus = haluskan(radius, 5)
  const tinggiHalus = haluskan(tinggi, 5)
  const lebarHalus = medianSirkular(lebarPerBin, 15)

  const titik: THREE.Vector3[] = []
  for (let i = 0; i < jumlahBin; i++) {
    const sudut = -Math.PI + ((i + 0.5) / jumlahBin) * Math.PI * 2
    titik.push(
      new THREE.Vector3(
        pusat.x + Math.cos(sudut) * halus[i],
        tinggiHalus[i],
        pusat.z + Math.sin(sudut) * halus[i],
      ),
    )
  }

  const jalur = new THREE.CatmullRomCurve3(titik, true, 'centripetal', 0.5)
  jalur.arcLengthDivisions = 2000

  const lebarValid = lebarHalus.filter((w) => Number.isFinite(w) && w > 0).sort((a, b) => a - b)
  if (lebarValid.length === 0) throw new Error('Lebar jalan tidak terbaca dari model')
  const lebar = lebarValid[Math.floor(lebarValid.length / 2)]

  return {
    jalur,
    titik,
    panjang: jalur.getLength(),
    lebar: Math.max(1, lebar),
    tinggi: tinggiHalus.reduce((a, b) => a + b, 0) / jumlahBin,
  }
}

export function posisiDiJalur(
  lintasan: Lintasan,
  t: number,
  samping = 0,
): { posisi: THREE.Vector3; arah: THREE.Vector3; normal: THREE.Vector3 } {
  const u = ((t % 1) + 1) % 1
  const posisi = lintasan.jalur.getPointAt(u)
  const arah = lintasan.jalur.getTangentAt(u).normalize()
  const normal = new THREE.Vector3(-arah.z, 0, arah.x).normalize()
  if (samping !== 0) posisi.addScaledVector(normal, samping)
  return { posisi, arah, normal }
}

function isiKosong(nilai: ArrayLike<number> & { [index: number]: number }, punyaDataAwal: boolean[]): void {
  const n = punyaDataAwal.length
  const punyaData = [...punyaDataAwal]
  const awal = punyaData.indexOf(true)
  if (awal < 0) throw new Error('Tidak ada bin yang terisi untuk diinterpolasi')

  let i = awal
  for (;;) {
    let j = i
    do {
      j = (j + 1) % n
    } while (!punyaData[j])
    const jarak = (j - i + n) % n
    if (jarak > 1) {
      const nilaiI = nilai[i]
      const nilaiJ = nilai[j]
      for (let k = 1; k < jarak; k++) {
        const idx = (i + k) % n
        nilai[idx] = nilaiI + (nilaiJ - nilaiI) * (k / jarak)
        punyaData[idx] = true
      }
    }
    if (j === awal) break
    i = j
  }
}

function haluskan(nilai: Float64Array, jendela: number): Float64Array {
  const n = nilai.length
  const hasil = new Float64Array(n)
  const setengah = Math.floor(jendela / 2)
  for (let i = 0; i < n; i++) {
    let total = 0
    for (let j = -setengah; j <= setengah; j++) total += nilai[(i + j + n) % n]
    hasil[i] = total / jendela
  }
  return hasil
}

function medianSirkular(nilai: number[], jendela: number): number[] {
  const n = nilai.length
  const setengah = Math.floor(jendela / 2)
  const hasil = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const sampel: number[] = []
    for (let j = -setengah; j <= setengah; j++) {
      const w = nilai[(i + j + n) % n]
      if (Number.isFinite(w)) sampel.push(w)
    }
    sampel.sort((a, b) => a - b)
    hasil[i] = sampel.length ? sampel[Math.floor(sampel.length / 2)] : NaN
  }
  return hasil
}
