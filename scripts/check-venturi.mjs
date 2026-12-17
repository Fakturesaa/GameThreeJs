import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { siapkanRoda } from '../src/roda.ts'
import { catBodi } from '../src/garasi.ts'

const bytes = readFileSync('public/assets/venturi-400-gt.glb')
const { scene: model } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
assert(size.z > 4.5 && size.z < 4.7)
model.scale.setScalar(1.97 / size.x)
model.rotation.y = Math.PI
model.updateMatrixWorld(true)
const box = new THREE.Box3().setFromObject(model)
const center = box.getCenter(new THREE.Vector3())
model.position.set(-center.x, -box.min.y, -center.z)
const sasis = new THREE.Group(); sasis.add(model)
const colors = new Map()
model.traverse(o => { if (o.isMesh) colors.set(o.material.name, o.material.color.getHex()) })
const painted = catBodi(model, '#1f6feb')
assert.equal(painted.length, 1, 'Only body paint is recolored')
model.traverse(o => {
  if (o.isMesh && o.material.name !== 'Venturi_Paint') assert.equal(o.material.color.getHex(), colors.get(o.material.name))
})
const rig = siapkanRoda(model, sasis)
assert(rig, 'Four usable wheels required')
for (const [name, p] of Object.entries(rig.posisiKontak)) {
  assert(Math.abs(p.y) < .005, `${name} touches ground`)
  assert(Math.abs(p.x) > .7 && Math.abs(p.x) < 1.1)
  assert(name.endsWith('Depan') ? p.z < -1 : p.z > 1)
}
rig.perbarui(.1, .3, 10, 15)
assert.equal(sasis.getObjectByName('Roda_kiriDepan_Kemudi').rotation.y, .3)
assert.equal(sasis.getObjectByName('Roda_kiriBelakang_Kemudi').rotation.y, 0)
assert(sasis.getObjectByName('Roda_kiriDepan_Putar').rotation.x < 0)
assert(sasis.getObjectByName('Roda_kiriBelakang_Putar').rotation.x < sasis.getObjectByName('Roda_kiriDepan_Putar').rotation.x)
assert(model.getObjectByName('Venturi_Tail'), 'Brake lamp remains attached to body')
rig.bersihkan()
console.log(`PASS: Venturi GLB ${(bytes.length / 1024 / 1024).toFixed(2)} MB, dimensions, paint isolation, ground contact, steering, wheel spin and rear lamps.`)
