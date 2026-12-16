import * as THREE from 'three'
import { buatPagarSirkuit } from './pagar.ts'

// GLTFLoader membuang titik pada nama node: "Pembatas_Arena.001" -> "Pembatas_Arena001".
// Karena itu pemisah yang diterima harus "_", ".", atau digit langsung.
const POLA_PENGHALANG = /^Pembatas_Arena(?:[_.\d]|$)/i

const UKURAN_SEL = 16

function namaPenghalang(objek: THREE.Object3D): boolean {
  for (let induk: THREE.Object3D | null = objek; induk; induk = induk.parent) {
    if (POLA_PENGHALANG.test(induk.name)) return true
  }
  return false
}

interface Penghalang {
  /** Pusat kotak batas dalam koordinat dunia. */
  tengah: THREE.Vector3
  /** Setengah ukuran kotak batas dalam koordinat dunia. */
  setengah: THREE.Vector3
  objekJungkir?: THREE.Object3D
  aktif: boolean
}

interface AnimasiJungkir {
  objek: THREE.Object3D
  posisiAwal: THREE.Vector3
  posisiAkhir: THREE.Vector3
  rotasiAwal: THREE.Euler
  rotasiAkhir: THREE.Euler
  waktu: number
  durasi: number
}

export interface HasilTabrakan {
  x: number
  z: number
  menabrak: boolean
  normal?: THREE.Vector2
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
  perbarui: (delta: number) => void
}

function kunciSel(ix: number, iz: number): number {
  // Offset aman untuk koordinat negatif; peta hanya sekitar +-500 satuan.
  return (ix + 4096) * 16384 + (iz + 4096)
}

export function buatTabrakan(akar: THREE.Object3D): Tabrakan {
  akar.updateMatrixWorld(true)
  if (akar.getObjectByName('Guardrails_Left')) return buatPagarSirkuit(akar)

  const penghalang: Penghalang[] = []
  const animasiJungkir: AnimasiJungkir[] = []
  const sel = new Map<number, number[]>()
  const kotakDunia = new THREE.Box3()

  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    // Di GLB, nama "Pembatas_Arena" ada pada node induk; mesh geometri
    // anaknya hanya bernama Cube.887, Cube.889, dan seterusnya.
    if (!namaPenghalang(mesh)) return

    mesh.geometry.computeBoundingBox()
    const kotakLokal = mesh.geometry.boundingBox
    if (!kotakLokal) return

    const keDunia = mesh.matrixWorld.clone()
    kotakDunia.copy(kotakLokal).applyMatrix4(keDunia)
    const ukuranDunia = kotakDunia.getSize(new THREE.Vector3())
    // Penghalang tipis tetap perlu collider. Abaikan hanya mesh kecil pada
    // kedua sumbu horizontal, seperti detail dekoratif.
    if (ukuranDunia.x < 0.4 && ukuranDunia.z < 0.4) return
    let objekJungkir: THREE.Object3D | undefined
    for (let induk: THREE.Object3D | null = mesh; induk; induk = induk.parent) {
      if (/^Pembatas_Arena_Kerucut(?:[_.\d]|$)/i.test(induk.name)) {
        objekJungkir = induk
        break
      }
    }
    const data: Penghalang = {
      tengah: kotakDunia.getCenter(new THREE.Vector3()),
      setengah: ukuranDunia.multiplyScalar(0.5),
      objekJungkir,
      aktif: true,
    }
    const indeks = penghalang.push(data) - 1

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
          if (!p.aktif) continue
          const lx = px - p.tengah.x
          const lz = pz - p.tengah.z
          const batasX = p.setengah.x + radius
          const batasZ = p.setengah.z + radius
          if (Math.abs(lx) >= batasX || Math.abs(lz) >= batasZ) continue

          const sisaX = batasX - Math.abs(lx)
          const sisaZ = batasZ - Math.abs(lz)
          if (sisaX < sisaZ) {
            hasil.x += p.tengah.x + Math.sign(lx || 1) * batasX - px
          } else {
            hasil.z += p.tengah.z + Math.sign(lz || 1) * batasZ - pz
          }
          if (p.objekJungkir) {
            p.aktif = false
            const arahX = p.tengah.x - px
            const arahZ = p.tengah.z - pz
            const panjang = Math.hypot(arahX, arahZ) || 1
            const dx = arahX / panjang
            const dz = arahZ / panjang
            const objek = p.objekJungkir
            animasiJungkir.push({
              objek,
              posisiAwal: objek.position.clone(),
              posisiAkhir: objek.position.clone().add(new THREE.Vector3(dx * 0.5, -0.12, dz * 0.5)),
              rotasiAwal: objek.rotation.clone(),
              rotasiAkhir: new THREE.Euler(
                objek.rotation.x + dz * 1.25,
                objek.rotation.y,
                objek.rotation.z - dx * 1.25,
                objek.rotation.order,
              ),
              waktu: 0,
              durasi: 0.32,
            })
          }
          menabrak = true
        }
      }
    }

    return menabrak
  }

  return {
    perbarui(delta: number): void {
      for (let i = animasiJungkir.length - 1; i >= 0; i--) {
        const animasi = animasiJungkir[i]
        animasi.waktu = Math.min(animasi.waktu + delta, animasi.durasi)
        const t = animasi.waktu / animasi.durasi
        const halus = t * t * (3 - 2 * t)
        animasi.objek.position.lerpVectors(animasi.posisiAwal, animasi.posisiAkhir, halus)
        animasi.objek.rotation.set(
          THREE.MathUtils.lerp(animasi.rotasiAwal.x, animasi.rotasiAkhir.x, halus),
          THREE.MathUtils.lerp(animasi.rotasiAwal.y, animasi.rotasiAkhir.y, halus),
          THREE.MathUtils.lerp(animasi.rotasiAwal.z, animasi.rotasiAkhir.z, halus),
          animasi.rotasiAwal.order,
        )
        if (t >= 1) animasiJungkir.splice(i, 1)
      }
    },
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
