import * as THREE from 'three'

/**
 * Model mobil menaruh keempat roda dalam mesh berdasarkan material. Modul ini
 * memotong mesh roda menjadi empat unit terpisah agar roda depan dapat
 * melakukan counter-steer dan roda belakang dapat berputar menghasilkan asap.
 * Tampilan roda (ban, velg, cakram, baut) tetap memakai material aslinya.
 */

export interface RigRoda {
  /** Putar roda. `kemudi` dalam radian, kecepatan dalam meter/detik. */
  perbarui: (
    delta: number,
    kemudi: number,
    kecepatanDepan: number,
    kecepatanBelakang: number,
  ) => void
  /** Posisi kontak roda dalam koordinat mobil (sasis). */
  posisiKontak: {
    kiriDepan: THREE.Vector3
    kananDepan: THREE.Vector3
    kiriBelakang: THREE.Vector3
    kananBelakang: THREE.Vector3
  }
  /** Pusat roda (untuk efek dan kamera). */
  pusatRoda: {
    kiriBelakang: THREE.Vector3
    kananBelakang: THREE.Vector3
  }
  radiusRoda: number
  bersihkan(): void
}

interface KelompokRoda {
  nama: 'kiriDepan' | 'kananDepan' | 'kiriBelakang' | 'kananBelakang'
  depan: boolean
  pivot: THREE.Vector3
  kemudi: THREE.Group
  putar: THREE.Group
  sudutPutar: number
  material: THREE.Material[]
  geometriPutar: THREE.BufferGeometry[]
  geometriDiam: THREE.BufferGeometry[]
}

const POLA_RODA = /tire|tires|obod|velg|rim|disk|disc|brake|caliper|bolt/i
const POLA_BAN = /tire/i

function kunciKuadran(x: number, z: number): string {
  return `${x < 0 ? 'kiri' : 'kanan'}${z < 0 ? 'Depan' : 'Belakang'}`
}

function namaKelompok(kunci: string): KelompokRoda['nama'] {
  return kunci as KelompokRoda['nama']
}

export function siapkanRoda(
  modelMobil: THREE.Object3D,
  sasis: THREE.Object3D,
): RigRoda | null {
  sasis.updateMatrixWorld(true)
  modelMobil.updateMatrixWorld(true)
  const keSasis = new THREE.Matrix4().copy(sasis.matrixWorld).invert()

  interface Sumber {
    mesh: THREE.Mesh
    geometri: THREE.BufferGeometry
    matriks: THREE.Matrix4
    ban: boolean
    material: THREE.Material[]
  }

  const sumber: Sumber[] = []
  modelMobil.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    if (!POLA_RODA.test(mesh.name) || /steering/i.test(mesh.name)) return
    const material = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const geometri = mesh.geometry.clone()
    const matriks = new THREE.Matrix4().copy(keSasis).multiply(mesh.matrixWorld)
    geometri.applyMatrix4(matriks)
    sumber.push({
      mesh,
      geometri,
      matriks,
      ban: POLA_BAN.test(mesh.name),
      material,
    })
  })

  if (sumber.length === 0) return null

  // Hitung pusat roda dari bounding box mesh ban untuk setiap kuadran.
  const kotak = new Map<string, THREE.Box3>()
  for (const data of sumber) {
    if (!data.ban) continue
    const posisi = data.geometri.attributes.position as THREE.BufferAttribute | undefined
    if (!posisi) continue
    const v = new THREE.Vector3()
    for (let i = 0; i < posisi.count; i++) {
      v.fromBufferAttribute(posisi, i)
      const kunci = kunciKuadran(v.x, v.z)
      const b = kotak.get(kunci) ?? new THREE.Box3()
      b.expandByPoint(v)
      kotak.set(kunci, b)
    }
  }

  // Jika mesh ban tidak ditemukan, pakai seluruh geometri roda sebagai cadangan.
  if (kotak.size === 0) {
    for (const data of sumber) {
      const posisi = data.geometri.attributes.position as THREE.BufferAttribute | undefined
      if (!posisi) continue
      const v = new THREE.Vector3()
      for (let i = 0; i < posisi.count; i++) {
        v.fromBufferAttribute(posisi, i)
        const kunci = kunciKuadran(v.x, v.z)
        const b = kotak.get(kunci) ?? new THREE.Box3()
        b.expandByPoint(v)
        kotak.set(kunci, b)
      }
    }
  }

  if (kotak.size !== 4) {
    for (const data of sumber) data.geometri.dispose()
    return null
  }

  const kelompok = new Map<string, KelompokRoda>()
  let radiusRoda = 0.35
  let tinggiKontak = 0

  for (const [kunci, b] of kotak) {
    const pusat = b.getCenter(new THREE.Vector3())
    const ukuran = b.getSize(new THREE.Vector3())
    radiusRoda = Math.max(radiusRoda, ukuran.y * 0.5)
    tinggiKontak = Math.max(tinggiKontak, b.min.y)
    const kemudi = new THREE.Group()
    kemudi.name = `Roda_${kunci}_Kemudi`
    kemudi.position.copy(pusat)
    const putar = new THREE.Group()
    putar.name = `Roda_${kunci}_Putar`
    kemudi.add(putar)
    sasis.add(kemudi)
    kelompok.set(kunci, {
      nama: namaKelompok(kunci),
      depan: kunci.endsWith('Depan'),
      pivot: pusat.clone(),
      kemudi,
      putar,
      sudutPutar: 0,
      material: [],
      geometriPutar: [],
      geometriDiam: [],
    })
  }

  const v = new THREE.Vector3()
  const offsetPivot = new THREE.Vector3()
  for (const data of sumber) {
    const posisi = data.geometri.attributes.position as THREE.BufferAttribute | undefined
    if (!posisi) continue
    const indeks = data.geometri.index
    const jumlah = indeks ? indeks.count : posisi.count

    interface Penampung {
      posisi: number[]
      normal: number[]
      uv: number[]
      tangent: number[]
    }
    const penampung = new Map<string, Penampung>()
    for (const kunci of kelompok.keys()) {
      penampung.set(kunci, { posisi: [], normal: [], uv: [], tangent: [] })
    }

    const ambilIndeks = (i: number): number => (indeks ? indeks.getX(i) : i)
    const normalAttr = data.geometri.attributes.normal as THREE.BufferAttribute | undefined
    const uvAttr = data.geometri.attributes.uv as THREE.BufferAttribute | undefined
    const tangentAttr = data.geometri.attributes.tangent as THREE.BufferAttribute | undefined

    for (let i = 0; i + 2 < jumlah; i += 3) {
      const ia = ambilIndeks(i)
      const ib = ambilIndeks(i + 1)
      const ic = ambilIndeks(i + 2)
      // Tentukan kuadran memakai pusat segitiga agar tidak ada roda terbelah.
      const x = (posisi.getX(ia) + posisi.getX(ib) + posisi.getX(ic)) / 3
      const z = (posisi.getZ(ia) + posisi.getZ(ib) + posisi.getZ(ic)) / 3
      const kunci = kunciKuadran(x, z)
      const wadah = penampung.get(kunci)
      const grup = kelompok.get(kunci)
      if (!wadah || !grup) continue
      offsetPivot.copy(grup.pivot)

      for (const idx of [ia, ib, ic]) {
        wadah.posisi.push(posisi.getX(idx) - offsetPivot.x)
        wadah.posisi.push(posisi.getY(idx) - offsetPivot.y)
        wadah.posisi.push(posisi.getZ(idx) - offsetPivot.z)
        if (normalAttr) {
          wadah.normal.push(normalAttr.getX(idx), normalAttr.getY(idx), normalAttr.getZ(idx))
        }
        if (uvAttr) wadah.uv.push(uvAttr.getX(idx), uvAttr.getY(idx))
        if (tangentAttr) {
          wadah.tangent.push(
            tangentAttr.getX(idx),
            tangentAttr.getY(idx),
            tangentAttr.getZ(idx),
            tangentAttr.getW(idx),
          )
        }
      }
    }

    for (const [kunci, wadah] of penampung) {
      const grup = kelompok.get(kunci)
      if (!grup || wadah.posisi.length === 0) continue
      const geometri = new THREE.BufferGeometry()
      geometri.setAttribute('position', new THREE.Float32BufferAttribute(wadah.posisi, 3))
      if (wadah.normal.length) {
        geometri.setAttribute('normal', new THREE.Float32BufferAttribute(wadah.normal, 3))
      } else {
        geometri.computeVertexNormals()
      }
      if (wadah.uv.length) {
        geometri.setAttribute('uv', new THREE.Float32BufferAttribute(wadah.uv, 2))
      }
      if (wadah.tangent.length) {
        geometri.setAttribute('tangent', new THREE.Float32BufferAttribute(wadah.tangent, 4))
      }
      // Cakram rem dan kaliper ikut berbelok bersama roda depan, tetapi tidak
      // ikut berputar. Ban, velg, baut, dan cakram berputar.
      const berputar = data.ban || /obod|velg|rim|disk|disc|bolt/i.test(data.mesh.name)
      for (const material of data.material) {
        if (!grup.material.includes(material)) grup.material.push(material)
        const mesh = new THREE.Mesh(geometri, material)
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        if (berputar) grup.putar.add(mesh)
        else grup.kemudi.add(mesh)
      }
      if (berputar) grup.geometriPutar.push(geometri)
      else grup.geometriDiam.push(geometri)
    }

    data.geometri.dispose()
  }

  // Hapus mesh roda asli dari bodi agar tidak tampil ganda.
  const meshAsli = new Set(sumber.map((data) => data.mesh))
  for (const mesh of meshAsli) mesh.parent?.remove(mesh)

  const posisiKontak = {
    kiriDepan: new THREE.Vector3(-0.86, tinggiKontak, -1.56),
    kananDepan: new THREE.Vector3(0.86, tinggiKontak, -1.56),
    kiriBelakang: new THREE.Vector3(-0.86, tinggiKontak, 1.57),
    kananBelakang: new THREE.Vector3(0.86, tinggiKontak, 1.57),
  }
  const pusatRoda = {
    kiriBelakang: new THREE.Vector3(-0.86, kelompok.get('kiriBelakang')?.pivot.y ?? 0.7, 1.57),
    kananBelakang: new THREE.Vector3(0.86, kelompok.get('kananBelakang')?.pivot.y ?? 0.7, 1.57),
  }

  // Ambil posisi kontak nyata dari bounding box ban.
  for (const kunci of kelompok.keys()) {
    const b = kotak.get(kunci)
    if (!b) continue
    const titik = posisiKontak[namaKelompok(kunci)]
    titik.set(b.getCenter(v).x, b.min.y, b.getCenter(new THREE.Vector3()).z)
    if (kunci === 'kiriBelakang' || kunci === 'kananBelakang') pusatRoda[kunci].copy(b.getCenter(v))
  }

  const rodaDepan = [...kelompok.values()].filter((g) => g.depan)
  const rodaBelakang = [...kelompok.values()].filter((g) => !g.depan)
  let sudutDepan = 0
  let sudutBelakang = 0

  return {
    radiusRoda,
    posisiKontak,
    pusatRoda,
    perbarui(delta, kemudi, kecepatanDepan, kecepatanBelakang) {
      // Roda belakang dapat dipaksa berputar lebih cepat saat ban selip.
      sudutDepan -= (kecepatanDepan / Math.max(radiusRoda, 0.1)) * delta
      sudutBelakang -= (kecepatanBelakang / Math.max(radiusRoda, 0.1)) * delta
      for (const grup of rodaDepan) {
        grup.kemudi.rotation.y = kemudi
        grup.putar.rotation.x = sudutDepan
      }
      for (const grup of rodaBelakang) {
        grup.kemudi.rotation.y = 0
        grup.putar.rotation.x = sudutBelakang
      }
    },
    bersihkan() {
      for (const grup of kelompok.values()) {
        for (const geometri of [...grup.geometriPutar, ...grup.geometriDiam]) {
          geometri.dispose()
        }
      }
      for (const grup of kelompok.values()) {
        grup.kemudi.removeFromParent()
      }
    },
  }
}

