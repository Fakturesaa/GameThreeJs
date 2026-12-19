// Node 24+. Exercise the real GLBs, including the instancing extension, without a GPU.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { buatLintasan, cariPermukaanJalan } from '../src/lintasan.ts'
import { susunJalur, buatGerbang } from '../src/jalur.ts'
import { posisiGrid } from '../src/gridStart.ts'
import { temaLevel } from '../src/bioma.ts'

globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 512, height: 512 })
const landmarks = [
  ['Sandstone', 'Saguaro', 'Yucca'],
  ['Glacier', 'Snow_Pines'],
  ['Skyline', 'Neon_Sign_0'],
  ['Lagoon', 'Flumes', 'Cascade', 'Palms'],
  ['Fir_Forest', 'Deck'],
]
for (let level = 2; level <= 6; level++) {
  const id = 'level' + level
  const bytes = readFileSync(new URL('../public/assets/' + id + '.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  assert.equal(temaLevel(id).waktu, ['sore', 'siang', 'malam', 'siang', 'pagi'][level-2])
  for (const name of landmarks[level-2]) assert(scene.getObjectByName(name), name)
  const track = buatLintasan(scene)
  const route = susunJalur(track, scene)
  assert(route.tertutup && Math.abs(track.panjang - route.panjang) < .1)
  assert.equal(buatGerbang(route, track.lebar).length, 8)
  for (let slot = 0; slot < 4; slot++) {
    const p = posisiGrid(track, route, slot)
    assert(cariPermukaanJalan(track, p.x, p.z, 0))
  }
  for (const p of route.titik) {
    for (const side of [-1, 0, 1]) {
      const offset = side * (track.lebar/2 - 1.4)
      assert(cariPermukaanJalan(track, p.x - p.dz*offset, p.z + p.dx*offset, 0), id + ' at ' + p.jarak)
    }
  }
  // Check low scenery including poles, walls, trunks and bridge supports.
  const blockers = new Set()
  const v = new THREE.Vector3(), matrix = new THREE.Matrix4()
  scene.traverse(obj => {
    if (!obj.isMesh || !/^(Structures|Light_Strips|Main_Terrain|Sandstone|Glacier|Flumes|Cascade|Skyline|Saguaro|Palms|Snow_Pines|Fir_Forest)/.test(obj.name)) return
    const check = (x, y, z) => {
      if (y < .09 || y > 3.9) return
      if (cariPermukaanJalan(track,x,z,0)) blockers.add(obj.name + ' ' + Math.round(x) + ',' + Math.round(z))
    }
    if (obj.isInstancedMesh) {
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i,matrix)
        v.setFromMatrixPosition(matrix)
        check(v.x,1,v.z)
      }
    } else {
      const a = obj.geometry.attributes.position
      for (let i = 0; i < a.count; i++) check(a.getX(i),a.getY(i),a.getZ(i))
    }
  })
  console.log(id, Math.round(route.panjang) + ' m', scene.children.length + ' batches', [...blockers].slice(0,10))
  assert.equal(blockers.size,0)
}
