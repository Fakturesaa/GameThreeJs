import * as THREE from 'three'

export function indukKerucut(objek: THREE.Object3D) {
  for (let o: THREE.Object3D | null = objek; o; o = o.parent) {
    if (o.userData.slalomCone || o.name.startsWith('Pembatas_Dinamis_Arena_')) return o
  }
  return null
}

export function siapkanKerucut(akar: THREE.Object3D) {
  const daftar: THREE.Object3D[] = []
  akar.traverse(o => { if (indukKerucut(o) === o) daftar.push(o) })
  const pusat = new THREE.Vector3()
  const atas = new THREE.Vector3(0, 1, 0)
  const bawah = new THREE.Vector3()
  const balik = new THREE.Quaternion()
  const kerucut = daftar.map(objek => {
    const awal = objek.position.clone()
    const tegak = objek.quaternion.clone()
    const sumbu = new THREE.Vector3()
    const arah = new THREE.Vector3()
    const titik: THREE.Vector3[] = []
    const invers = objek.matrixWorld.clone().invert()
    objek.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const posisi = o.geometry.attributes.position
      const lokal = invers.clone().multiply(o.matrixWorld)
      for (let i = 0; i < posisi.count; i++) {
        titik.push(new THREE.Vector3().fromBufferAttribute(posisi, i).applyMatrix4(lokal))
      }
    })
    let laju = 0, vertikal = 0, tinggi = 0, sudut = 0, putar = 0
    let tersentuh = false
    return {
      reset() {
        objek.position.copy(awal)
        objek.quaternion.copy(tegak)
        laju = vertikal = tinggi = sudut = putar = 0
        tersentuh = false
      },
      sentuh(x: number, z: number, radius: number, ax: number, az: number, sumbuMobil: number, vx: number, vz: number) {
        objek.getWorldPosition(pusat)
        // Titik terdekat pada garis antara kedua poros mobil, termasuk saat drift.
        const t = THREE.MathUtils.clamp((pusat.x-x)*ax + (pusat.z-z)*az, -sumbuMobil, sumbuMobil)
        const dx = pusat.x-x-t*ax, dz = pusat.z-z-t*az
        const jarak = Math.hypot(dx,dz)
        if (jarak > radius + .38) {
          tersentuh = false
          return
        }
        const cepat = Math.hypot(vx,vz)
        if (tersentuh || cepat < .1 || tinggi > 1.5 || dx*vx + dz*vz < 0) return
        tersentuh = true
        arah.set(dx,0,dz).normalize().multiplyScalar(.65)
        arah.x += vx/cepat
        arah.z += vz/cepat
        arah.normalize()
        laju = Math.min(13, .8 + cepat*.65)
        vertikal = Math.min(5, cepat*.22)
        if (sudut === 0 && cepat > 2) {
          sumbu.crossVectors(atas,arah).normalize()
          putar = 4 + laju*.55
        }
      },
      perbarui(dt: number) {
        if (!laju && !vertikal && !putar) return
        objek.position.addScaledVector(arah, laju*dt)
        laju = Math.max(0, laju - (tinggi > 0 ? 2 : 12)*dt)
        vertikal -= 15*dt
        tinggi += vertikal*dt
        if (tinggi <= 0) {
          tinggi = 0
          vertikal = vertikal < -1 ? -vertikal*.28 : 0
        }
        if (putar) {
          sudut = Math.min(1.87, sudut + putar*dt)
          if (sudut >= 1.87) putar = 0
          objek.quaternion.setFromAxisAngle(sumbu,sudut).multiply(tegak)
        }
        // Pertahankan titik terendah alas atau ujung kerucut tepat di atas aspal.
        bawah.copy(atas).negate().applyQuaternion(balik.copy(objek.quaternion).invert())
        let lantai = 0
        for (const p of titik) lantai = Math.max(lantai, p.dot(bawah))
        objek.position.y = awal.y + lantai + tinggi
      },
    }
  })
  return kerucut
}
