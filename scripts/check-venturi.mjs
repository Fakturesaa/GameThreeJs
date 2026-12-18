import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { siapkanVisual } from '../src/visualMobil.ts'
import { catBodi } from '../src/garasi.ts'
import { pasangKameraPemain } from '../src/kamera.ts'
import { bacaStik } from '../src/stik.ts'

globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
globalThis.document = { body: { classList: { toggle() {} } } }
const bytes = readFileSync('public/assets/venturi-400-gt.glb')
const { scene: model } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
assert(Math.abs(size.z - 4.5) < .01)
const { sasis, rig } = siapkanVisual(model, 'venturi')
const body = model.getObjectByName('Venturi_Body')
const glass = model.getObjectByName('Venturi_Glass')
const original = body.material
const colors = new Map()
sasis.traverse(o => { if (o.isMesh && o !== body) colors.set(o, o.material.color.getHex()) })
catBodi(model, '#1f6feb')
assert.notEqual(body.material, original, 'Body paint uses its own material')
assert(body.material.map && body.material.map === original.map, 'Preserve the exterior atlas')
for (const [mesh, color] of colors) assert.equal(mesh.material.color.getHex(), color)

const canvas = Object.assign(new EventTarget(), { style: {} })
const camera = new THREE.PerspectiveCamera()
const update = pasangKameraPemain(canvas, () => ({ model, lebar: 1.9 }), () => 'interior')
function view(mode) {
  update(camera, mode, sasis.position, 0, 0, 1 / 60, bacaStik())
  sasis.updateMatrixWorld(true)
}
view('interior')
const lining = model.getObjectByName('Lapisan_Kabin')
assert.equal(glass.visible, false)
assert.equal(lining.material.transparent, false)
assert.equal(lining.material.opacity, 1)
function hit(x, y, z) {
  const ray = new THREE.Raycaster(camera.position, new THREE.Vector3(x, y, z).normalize())
  return ray.intersectObject(lining, false)[0]
}
assert(hit(0, 1, 0) && hit(-1, -.85, 0) && hit(1, -.35, 0), 'Roof and both doors block the view')
assert(!hit(0, 0, -1) && !hit(-1, 0, 0) && !hit(1, 0, 0), 'Windshield and side windows stay clear')
view('kejar')
assert(glass.visible)
sasis.traverseVisible(o => assert.notEqual(o, lining, 'Interior lining hidden outside'))
view('interior')
assert.equal(model.getObjectByName('Lapisan_Kabin'), lining)
assert(lining.parent.visible && !glass.visible)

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
rig.bersihkan()
console.log(`PASS: Venturi GLB ${(bytes.length / 1024 / 1024).toFixed(2)} MB, dimensions, paint isolation, cabin, windows, camera switching, ground contact, steering and wheel spin.`)
