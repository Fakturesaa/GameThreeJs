import * as THREE from 'three'

/** Hasil pembacaan jalur dari mesh aspal. */
export interface Lintasan {
  /** Garis tengah jalan, tertutup (loop). */
  jalur: THREE.CatmullRomCurve3
  /** Titik-titik garis tengah (dipakai untuk menggambar garis bantu). */
  titik: THREE.Vector3[]
  /** Panjang keliling jalur, meter. */
  panjang: number
  /** Perkiraan lebar aspal, meter. */
  lebar: number
  /** Tinggi permukaan aspal, meter. */
  tinggi: number
}

const JUMLAH_BIN = 720

/**
 * Mencari mesh aspal di dalam model.
 * Prioritas: nama "Badan_Jalan"; kalau tidak ada, mesh dengan vertex terbanyak.
 */
export function cariMeshJalan(akar: THREE.Object3D): THREE.Mesh | null {
  let sesuaiNama: THREE.Mesh | null = null
  let terbesar: THREE.Mesh | null = null
  let vertexTerbesar = 0

  akar.traverse((anak) => {
    const mesh = anak as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return

    const jumlah = mesh.geometry.attributes.position?.count ?? 0
    if (jumlah > vertexTerbesar) {
      vertexTerbesar = jumlah
      terbesar = mesh
    }
    if (!sesuaiNama && /badan[_-]?jalan|road|aspal|track/i.test(mesh.name)) {
      sesuaiNama = mesh
    }
  })

  return sesuaiNama ?? terbesar
}

/**
 * Membaca jalur kendaraan dari geometri aspal.
 *
 * Caranya: setiap vertex jalan dipetakan ke sektor sudut mengelilingi pusat
 * lintasan, lalu radius rata-rata per sektor dipakai sebagai garis tengah.
 * Cocok untuk lintasan tertutup yang mengelilingi satu titik pusat.
 */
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
  const tinggi = new Float64Array(jumlahBin)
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
    tinggi[bin] += p.y
    hitung[bin] += 1
    if (r < rMin[bin]) rMin[bin] = r
    if (r > rMaks[bin]) rMaks[bin] = r
  }

  const lebarPerBin: number[] = []
  for (let i = 0; i < jumlahBin; i++) {
    if (hitung[i] === 0) continue
    radius[i] /= hitung[i]
    tinggi[i] /= hitung[i]
    lebarPerBin.push(rMaks[i] - rMin[i])
  }
  if (lebarPerBin.length < 8) throw new Error('Sebaran vertex aspal tidak membentuk lingkaran tertutup')

  // Isi sektor kosong dengan rata-rata dua tetangga terdekat (melingkar).
  isiKosong(radius, hitung)
  isiKosong(tinggi, hitung)

  // Haluskan supaya lebar aspal tidak menimbulkan gerigi pada garis tengah.
  const halus = haluskan(radius, 5)
  const tinggiHalus = haluskan(tinggi, 5)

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

  lebarPerBin.sort((a, b) => a - b)
  const lebar = lebarPerBin[Math.floor(lebarPerBin.length * 0.6)]

  return {
    jalur,
    titik,
    panjang: jalur.getLength(),
    lebar: Math.max(1, lebar),
    tinggi: tinggiHalus.reduce((a, b) => a + b, 0) / jumlahBin,
  }
}

/**
 * Posisi & arah pada jalur. `t` 0..1 (boleh lebih, otomatis dibungkus).
 * `samping` menggeser ke kiri/kanan jalur dalam meter (untuk lajur mobil).
 */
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

/** Garis bantu tipis mengikuti jalur — enak untuk memastikan jalur benar. */
export function buatGarisJalur(lintasan: Lintasan, warna = 0xffd166): THREE.Line {
  const geometri = new THREE.BufferGeometry().setFromPoints(lintasan.titik)
  const material = new THREE.LineBasicMaterial({ color: warna, transparent: true, opacity: 0.8 })
  const garis = new THREE.LineLoop(geometri, material)
  garis.position.y += 0.06
  garis.name = 'Garis_Jalur'
  return garis
}

function isiKosong(nilai: Float64Array, hitung: Uint32Array): void {
  const n = nilai.length
  for (let i = 0; i < n; i++) {
    if (hitung[i] !== 0) continue
    let kiri = i
    let kanan = i
    for (let j = 1; j <= n; j++) {
      kiri = (i - j + n) % n
      if (hitung[kiri] !== 0) break
    }
    for (let j = 1; j <= n; j++) {
      kanan = (i + j) % n
      if (hitung[kanan] !== 0) break
    }
    nilai[i] = (nilai[kiri] + nilai[kanan]) / 2
    hitung[i] = 1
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
