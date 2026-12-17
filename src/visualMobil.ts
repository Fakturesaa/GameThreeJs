import * as THREE from 'three'
import { siapkanRoda } from './roda.ts'
import { dataMobil, type IdMobil } from './katalogMobil.ts'

/** Normalize before creating the wheel pivots so collision, shadows and tires agree. */
export function siapkanVisual(modelMobil: THREE.Group, id: IdMobil) {
  const ukuran = new THREE.Box3().setFromObject(modelMobil).getSize(new THREE.Vector3())
  modelMobil.scale.setScalar(dataMobil(id).lebar / Math.max(.001, Math.min(ukuran.x, ukuran.z)))
  modelMobil.rotation.y = Math.PI
  modelMobil.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(modelMobil)
  const center = box.getCenter(new THREE.Vector3())
  modelMobil.position.set(-center.x, -box.min.y, -center.z)
  modelMobil.updateMatrixWorld(true)
  const ukuranMobil = new THREE.Box3().setFromObject(modelMobil).getSize(new THREE.Vector3())
  const radiusTabrakan = ukuranMobil.x * .5 + .12
  const sumbuTabrakan = Math.max(0, ukuranMobil.z * .5 - radiusTabrakan)
  const yDasarBodi = modelMobil.position.y
  const lampuRem: THREE.MeshStandardMaterial[] = []
  modelMobil.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    o.castShadow = o.receiveShadow = true
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      // Calipers and rotors must not glow when braking.
      if (m instanceof THREE.MeshStandardMaterial && /redglass|tail|brakelight/i.test(m.name) && !lampuRem.includes(m)) {
        m.emissive.setHex(0xff1806); m.emissiveIntensity = .12; lampuRem.push(m)
      }
    }
  })
  const sasis = new THREE.Group()
  sasis.name = `Sasis_${id}`
  sasis.add(modelMobil)
  const rig = siapkanRoda(modelMobil, sasis)
  const tapak = rig ? Object.values(rig.posisiKontak) : [
    new THREE.Vector3(-.86, 0, -1.56), new THREE.Vector3(.86, 0, -1.56),
    new THREE.Vector3(-.86, 0, 1.57), new THREE.Vector3(.86, 0, 1.57),
  ]
  const tinggiSasisAwal = -Math.min(...tapak.map(t => t.y))
  sasis.position.y = tinggiSasisAwal
  return { modelMobil, sasis, rig, tapak, radiusTabrakan, sumbuTabrakan, yDasarBodi, lampuRem, tinggiSasisAwal }
}
