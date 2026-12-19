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
  const bahanCat = new Set<THREE.MeshStandardMaterial>()
  modelMobil.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    o.castShadow = o.receiveShadow = true
    if (/^ZadFara_/i.test(o.name) && o.material instanceof THREE.MeshStandardMaterial) {
      // Lampu belakang berbagi atlas dengan bodi. Pisahkan material dan sisakan bagian tengah gelap.
      const lampu = o.material.clone()
      lampu.name = 'Taillight_180SX'
      lampu.onBeforeCompile = shader => {
        shader.vertexShader = 'varying float sisiLampu;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n sisiLampu = position.x;')
        shader.fragmentShader = 'varying float sisiLampu;\n' + shader.fragmentShader.replace(
          '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep(.29,.33,abs(sisiLampu));')
      }
      o.material = lampu
    }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      // Batasi pantulan setajam cermin pada atlas cat 180SX, terutama saat matahari rendah.
      if (m instanceof THREE.MeshStandardMaterial && /^CAR\./i.test(m.name) && !bahanCat.has(m)) {
        bahanCat.add(m)
        m.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor = max(.29, roughnessFactor);')
        }
        m.customProgramCacheKey = () => 'cat-180sx'
      }
      // Calipers and rotors must not glow when braking.
      if (m instanceof THREE.MeshStandardMaterial && /redglass|tail|brakelight/i.test(m.name) && !lampuRem.includes(m)) {
        m.emissive.setHex(0xff1806); m.emissiveIntensity = .12; lampuRem.push(m)
      }
    }
  })
  if (id === 'venturi' && !modelMobil.getObjectByName('Kabin_Pengemudi')) {
    // Aset eksterior tidak memiliki dasbor atau setir di dalam kaca.
    const kabin = new THREE.Group()
    kabin.name = 'Kabin_Pengemudi'
    kabin.position.set(-.34, 1.055, .27)
    const trim = new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: .94 })
    const dasbor = new THREE.Mesh(new THREE.BoxGeometry(1.43, .105, .38), trim)
    dasbor.position.set(.34, -.225, -.60)
    kabin.add(dasbor)
    const setir = new THREE.Group()
    setir.name = 'Setir_Pengemudi'
    setir.position.set(0, -.172, -.345)
    setir.rotation.x = -.25
    setir.add(new THREE.Mesh(new THREE.TorusGeometry(.158, .017, 10, 32), trim))
    const tengah = new THREE.Mesh(new THREE.BoxGeometry(.105, .078, .04), trim)
    setir.add(tengah)
    for (const sudut of [Math.PI / 2, -Math.PI / 6, -5 * Math.PI / 6]) {
      const palang = new THREE.Mesh(new THREE.BoxGeometry(.030, .126, .026), trim)
      palang.position.set(-Math.sin(sudut) * .084, Math.cos(sudut) * .084, 0)
      palang.rotation.z = sudut
      setir.add(palang)
    }
    kabin.add(setir)
    modelMobil.attach(kabin)
    kabin.visible = false
  }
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
