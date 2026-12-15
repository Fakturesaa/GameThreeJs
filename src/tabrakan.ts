import * as THREE from 'three'

/**
 * Collider hanya untuk bangunan / objek yang lebih tinggi dari jalan.
 *
 * Pembatas pinggir jalan (fence, wall, guardrail, pagar, rambu, lampu) TIDAK
 * dijadikan collider lagi, karena sering bikin mobil nyangkut/macet padahal
 * jalanannya masih bisa dilewati. Mobil sendiri sudah dijaga tetap di aspal
 * oleh `batasiKeJalan` di mobil.ts, sehingga tebing / area lebih tinggi dari
 * jalan otomatis tidak bisa dinaiki.
 *
 * Konsistensi:
 * - Badan bangunan tetap jadi collider.
 * - Struktur pinggir jalan yang rendah dibiarkan bisa dilewati mobil.
 */
const POLA_BANGUNAN =
  /^(Rumah|Ruko|Masjid|Sekolah|RS|Pos|WMadura|WMakan|Mini|SPBU|Gedung|Toko|Bangunan)[\w.]*$/i

const UKURAN_SEL = 16

interface Penghalang {
  /** Transformasi dunia -> lokal (untuk menguji posisi mobil). */
  keLokal: THREE.Matrix4
  /** Transformasi lokal -> dunia (untuk mengembalikan posisi hasil dorongan). */
  keDunia: THREE.Matrix4
  /** Pusat kotak pada ruang lokal mesh. */
  tengah: THREE.Vector3
  /** Setengah ukuran kotak pada ruang lokal mesh. */
  setengah: THREE.Vector3
}

export interface HasilTabrakan {
  x: number
  z: number
  menabrak: boolean
}

export interface Tabrakan {
  /**
   * Mendorong posisi mobil keluar dari bangunan.
   *
   * Mobil diwakili dua lingkaran (depan & belakang) agar sudut bodi tidak
   * menembus dinding. `sumbu` adalah jarak kedua lingkaran dari titik tengah.
   */
  selesaikan: (
    x: number,
    z: number,
    radius: number,
    arahX: number,
    arahZ: number,
    sumbu: number,
  ) => HasilTabrakan
}

function kunciSel(ix: number, iz: number): number {
  // Offset aman untuk koordinat negatif; peta hanya sekitar +-500 satuan.
  return (ix + 4096) * 16384 + (iz + 4096)
}

export function buatTabrakan(akar: THREE.Object3D): Tabrakan {
  akar.updateMatrixWorld(true)

  const penghalang: Penghalang[] = []
  const sel = new Map<number, number[]>()
  const kotakDunia = new THREE.Box3()
  const skala = new THREE.Vector3()
  const posisi = new THREE.Vector3()
  const rotasi = new THREE.Quaternion()

  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    if (!POLA_BANGUNAN.test(mesh.name)) return

    mesh.geometry.computeBoundingBox()
    const kotakLokal = mesh.geometry.boundingBox
    if (!kotakLokal) return

    mesh.matrixWorld.decompose(posisi, rotasi, skala)

    const tengah = kotakLokal.getCenter(new THREE.Vector3())
    const ukuran = kotakLokal.getSize(new THREE.Vector3())
    // Terapkan skala dunia ke ukuran collider agar objek dengan skala non-seragam
    // tetap menjadi pembatas yang akurat (tidak diabaikan sepihak).
    ukuran.x *= Math.abs(skala.x)
    ukuran.y *= Math.abs(skala.y)
    ukuran.z *= Math.abs(skala.z)
    tengah.x *= skala.x
    tengah.y *= skala.y
    tengah.z *= skala.z

    if (ukuran.x < 0.4 || ukuran.z < 0.4) return

    const keDunia = mesh.matrixWorld.clone()
    const data: Penghalang = {
      keLokal: keDunia.clone().invert(),
      keDunia,
      tengah,
      setengah: ukuran.multiplyScalar(0.5),
    }
    const indeks = penghalang.push(data) - 1

    kotakDunia.copy(kotakLokal).applyMatrix4(keDunia)
    const ixMin = Math.floor(kotakDunia.min.x / UKURAN_SEL)
    const ixMaks = Math.floor(kotakDunia.max.x / UKURAN_SEL)
    const izMin = Math.floor(kotakDunia.min.z / UKURAN_SEL)
    const izMaks = Math.floor(kotakDunia.max.z / UKURAN_SEL)
    for (let ix = ixMin; ix <= ixMaks; ix++) {
      for (let iz = izMin; iz <= izMaks; iz++) {
        const kunci = kunciSel(ix, iz)
        const daftar = sel.get(kunci)
        if (daftar) daftar.push(indeks)
        else sel.set(kunci, [indeks])
      }
    }
  })

  const titikLokal = new THREE.Vector3()
  const titikDunia = new THREE.Vector3()
  const dorongan = new THREE.Vector3()
  const kunjungan = new Int32Array(penghalang.length)
  let cap = 0

  function dorongLingkaran(px: number, pz: number, radius: number, hasil: THREE.Vector3): boolean {
    const ix = Math.floor(px / UKURAN_SEL)
    const iz = Math.floor(pz / UKURAN_SEL)
    let menabrak = false
    hasil.set(0, 0, 0)
    cap++

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const daftar = sel.get(kunciSel(ix + dx, iz + dz))
        if (!daftar) continue

        for (const indeks of daftar) {
          // Satu bangunan bisa tersimpan di beberapa sel; jangan dihitung dua kali.
          if (kunjungan[indeks] === cap) continue
          kunjungan[indeks] = cap

          const p = penghalang[indeks]
          titikLokal.set(px, 0, pz).applyMatrix4(p.keLokal)

          const lx = titikLokal.x - p.tengah.x
          const lz = titikLokal.z - p.tengah.z
          const batasX = p.setengah.x + radius
          const batasZ = p.setengah.z + radius
          if (Math.abs(lx) >= batasX || Math.abs(lz) >= batasZ) continue

          const sisaX = batasX - Math.abs(lx)
          const sisaZ = batasZ - Math.abs(lz)
          if (sisaX < sisaZ) {
            titikLokal.x = p.tengah.x + Math.sign(lx || 1) * batasX
          } else {
            titikLokal.z = p.tengah.z + Math.sign(lz || 1) * batasZ
          }

          titikDunia.copy(titikLokal).applyMatrix4(p.keDunia)
          hasil.x += titikDunia.x - px
          hasil.z += titikDunia.z - pz
          menabrak = true
        }
      }
    }

    return menabrak
  }

  return {
    selesaikan(x, z, radius, arahX, arahZ, sumbu): HasilTabrakan {
      let px = x
      let pz = z
      let menabrak = false

      const offset = sumbu > 0.01 ? [-sumbu, sumbu] : [0]

      // Beberapa iterasi agar dorongan dari satu dinding tidak membuat mobil
      // masuk ke dinding lain (misalnya pada sudut rumah).
      for (let iterasi = 0; iterasi < 6; iterasi++) {
        let terbaik2 = 0
        let terbaikX = 0
        let terbaikZ = 0

        for (const o of offset) {
          if (dorongLingkaran(px + arahX * o, pz + arahZ * o, radius, dorongan)) {
            const panjang2 = dorongan.x * dorongan.x + dorongan.z * dorongan.z
            if (panjang2 > terbaik2) {
              terbaik2 = panjang2
              terbaikX = dorongan.x
              terbaikZ = dorongan.z
            }
          }
        }

        if (terbaik2 < 1e-10) break
        px += terbaikX
        pz += terbaikZ
        menabrak = true
      }

      return { x: px, z: pz, menabrak }
    },
  }
}
