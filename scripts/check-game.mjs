import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { buatLintasan, cariPermukaanJalan } from '../src/lintasan.ts'
import { susunJalur, buatGerbang, silangGerbang } from '../src/jalur.ts'
import { Balapan } from '../src/balapan.ts'
import { registerHooks } from 'node:module'
import { kontakMobil } from '../src/kontakMobil.ts'
import { posisiGrid } from '../src/gridStart.ts'
import { langkahGigi } from '../src/mesin.ts'
import { pasangKameraPemain } from '../src/kamera.ts'
import { bacaStik } from '../src/stik.ts'

// Physics tests do not need the browser-only Draco worker or visual model.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('/src/modelLawan.ts')) return {
      format: 'module', shortCircuit: true,
      source: "import { Group } from 'three'; export async function buatMobilLawan() { return new Group() }",
    }
    return nextLoad(url, context)
  },
})
const { Armada } = await import('../src/lawan.ts')

globalThis.self = globalThis
const storage = new Map()
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) }
globalThis.createImageBitmap = async () => ({ width: 512, height: 512 })
GLTFLoader.prototype.loadAsync = function (url) {
  const bytes = readFileSync(new URL('../public' + url, import.meta.url))
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
}
const { scene: map } = await new GLTFLoader().loadAsync('/assets/mandalika_circuit.glb')
const box = new THREE.Box3().setFromObject(map)
map.position.copy(box.getCenter(new THREE.Vector3())).negate()
map.position.y = -box.min.y
const track = buatLintasan(map)
const route = susunJalur(track, map)
assert(route.tertutup)
assert(Math.abs(route.panjang - 4000) < 2)
assert.equal(route.titik.length, 2000)
for (const p of route.titik) assert(cariPermukaanJalan(track, p.x, p.z, 0.01))
const gates = buatGerbang(route, track.lebar)
assert.equal(gates.length, 8)
const g = gates[0]
assert(silangGerbang(g, g.x - g.dx, g.z - g.dz, g.x + g.dx, g.z + g.dz))
assert(!silangGerbang(g, g.x + g.dx, g.z + g.dz, g.x - g.dx, g.z - g.dz))
const scene = new THREE.Scene()
const race = new Balapan(scene)
race.muat('teluk', route, track.lebar)
const start = route.titik[0]
const step = (dt, p = start, pause = false, opponents = []) => race.perbarui(dt, p.x, p.y, p.z, 0, 0, opponents, pause)
race.mulai('time', start.x, start.z)
assert.equal(step(1, start, true).hitung, 3)
assert.equal(step(3).waktuSesi, 0)
assert.equal(step(1, start, true).waktuSesi, 0)
// A later checkpoint cannot be used to skip the first.
const skip = gates[3]
race.teleport(skip.x - skip.dx, skip.z - skip.dz)
assert.equal(step(0.1, { x: skip.x + skip.dx, y: skip.y, z: skip.z + skip.dz }).cp, 1)
race.mulai('time', start.x, start.z, 0)
let result
for (let lap = 0; lap < 3; lap++) {
  for (let i = 1; i <= route.titik.length; i++) result = step(route.panjang / route.titik.length / 30, route.titik[i % route.titik.length])
}
assert(result.selesai)
assert.equal(result.lap, 3)
assert(result.waktuTerbaik > 130 && result.waktuTerbaik < 135)
race.mulai('lawan', start.x, start.z, 0)
for (let lap = 0; lap < 5; lap++) {
  for (let i = 1; i <= route.titik.length; i++) result = step(0.07, route.titik[i % route.titik.length])
  assert.equal(result.selesai, lap === 4)
  assert.equal(result.lapTotal, 5)
}
assert.equal(result.pesan, 'KAMU MENANG')
race.mulai('lawan', start.x, start.z, 0)
assert(!step(0.1, start, false, [{ nama: 'NORD', lap: 4, cp: 0, jarak: 0 }]).selesai)
assert.equal(step(0.1, start, false, [{ nama: 'NORD', lap: 5, cp: 0, jarak: 0 }]).pesan, 'NORD MENANG')
race.mulai('manual', start.x, start.z)
assert.equal(step(20).waktuSesi, 0)
assert.equal(scene.getObjectByName('Gerbang').visible, false)
race.mulai('drift', start.x, start.z, 0)
assert(!step(89).selesai)
assert(step(1).selesai)

let gear = { indeks: 1, rpm: 880 }
for (let i = 0; i < 20; i++) langkahGigi(gear, 0.05, 20, true, true, false, false, 55)
assert.equal(gear.indeks, 1)
langkahGigi(gear, 0.05, 20, true, true, true, false, 55)
assert.equal(gear.indeks, 2)
gear = { indeks: 1, rpm: 880 }
langkahGigi(gear, 0.05, 20, true, false, false, false, 55)
assert.equal(gear.indeks, 2)
assert.equal(langkahGigi(gear, 0.05, -3, false, false, false, false, 55).nama, 'R')

let asapTipis = 0, asapDrift = 0
const ai = new Armada({ tiup(_x, _y, _z, _dx, _dz, kekuatan) {
  if (kekuatan < 0.3) asapTipis++
  if (kekuatan > 0.6) asapDrift++
} })
const objekSebelumAI = new Set(scene.children)
await ai.siapkan(scene, 3, route, track, 7)
const bot = scene.children.filter(obj => !objekSebelumAI.has(obj))
const drift = bot.map(() => ({ kiri: 0, kanan: 0, lurusLagi: false }))
assert.equal(ai.titik().length, 3)
const grid = [...ai.titik(), posisiGrid(track, route, 3)]
for (const [slot, p] of grid.entries()) {
  const dx = p.x - track.posisiAwal.x, dz = p.z - track.posisiAwal.z
  assert(Math.abs(dx * track.arahAwal.x + dz * track.arahAwal.z - (-1.45 - slot * 7)) < 0.01)
  assert(Math.abs(-dx * track.arahAwal.z + dz * track.arahAwal.x - (slot % 2 === 0 ? -2.9 : 2.9)) < 0.01)
}
const beforeLaunch = ai.titik()
ai.perbarui(1 / 60, route, gates, start, false)
for (const [i, p] of ai.titik().entries()) assert(Math.hypot(p.x - beforeLaunch[i].x, p.z - beforeLaunch[i].z) < 0.1, 'No snap away from grid on launch')
for (let i = 0; i < grid.length; i++) for (let j = i + 1; j < grid.length; j++) {
  assert(Math.hypot(grid[i].x - grid[j].x, grid[i].z - grid[j].z) > 6)
}
// Front, side, rotated and exactly coincident bodies must separate completely.
for (const body of [{ x: 0, z: 4, rot: 0 }, { x: 1.5, z: 0, rot: 0 }, { x: 0, z: 0, rot: 1.2 }]) {
  const obstacle = { x: 0, z: 0, rot: 0 }
  const hit = kontakMobil(body, obstacle)
  assert(hit)
  assert.equal(kontakMobil({ ...body, x: body.x + hit.x * (hit.dalam + 0.01), z: body.z + hit.z * (hit.dalam + 0.01) }, obstacle), null)
}
const touching = { ...ai.titik()[0], rot: 0 }
let pushed = 0
ai.dorongPemain(touching, (x, z, force) => { touching.x += x * force; touching.z += z * force; pushed++ })
assert(pushed > 0)
ai.dorongPemain(touching, () => assert.fail('Body remains overlapping after resolution'))
const frozen = ai.titik()
ai.perbarui(2, route, gates, start, true)
assert.deepEqual(ai.titik(), frozen)
let racers
let raceSeconds = 0
for (let i = 0; i < 16000; i++) {
  raceSeconds += 0.05
  const sebelum = ai.titik()
  racers = ai.perbarui(0.05, route, gates, sebelum[0], false)
  for (const [j, obj] of bot.entries()) {
    const dx = obj.position.x - sebelum[j].x, dz = obj.position.z - sebelum[j].z
    if (Math.hypot(dx, dz) < 0.5) continue
    const beda = obj.rotation.y - Math.atan2(-dx, -dz)
    const slip = Math.atan2(Math.sin(beda), Math.cos(beda))
    if (slip > 0.2) drift[j].kiri++
    if (slip < -0.2) drift[j].kanan++
    if (drift[j].kiri && drift[j].kanan && Math.abs(slip) < 0.04) drift[j].lurusLagi = true
  }
  if (i % 100 === 0) for (const p of ai.titik()) assert(cariPermukaanJalan(track, p.x, p.z, 0.1))
  if (racers.every(p => p.lap === 5)) break
}
assert(racers.every(p => p.lap === 5), JSON.stringify(racers))
assert(drift.length === 3 && drift.every(d => d.kiri > 10 && d.kanan > 10 && d.lurusLagi), 'Semua bot drift dua arah dan kembali lurus')
assert(raceSeconds < 600, 'Hard AI should average over 120 km/h across five laps')
assert(asapTipis > 0 && asapDrift > 0, 'Bot menghasilkan asap tipis saat melaju dan asap tebal saat drift')
ai.bersihkan(scene)
assert.equal(ai.titik().length, 0)

// Kejar dan 360° harus langsung mengikuti bodi saat arah laju masih menyamping.
globalThis.document = { body: { classList: { toggle() {} } } }
const model = new THREE.Group()
function kameraLuar(mode) {
  const kanvas = Object.assign(new EventTarget(), { style: {} })
  const update = pasangKameraPemain(kanvas, () => ({ model, lebar: 1.9 }), () => mode)
  const kamera = new THREE.PerspectiveCamera(58, 16 / 9)
  return (posisi, rotasi, arahGerak) => {
    assert(update(kamera, mode, posisi, rotasi, 0, 1 / 60, bacaStik(), 22, arahGerak))
    return kamera
  }
}
const dekat = kameraLuar('bebas'), jauh = kameraLuar('kejar')
for (const [rotasi, arahGerak] of [[0, 0], [.8, .1], [-.5, .2], [-.3, -.3]]) {
  const posisi = new THREE.Vector3(12, 1, -20)
  const a = dekat(posisi, rotasi, arahGerak), b = jauh(posisi, rotasi, arahGerak)
  assert(b.position.distanceTo(posisi) > a.position.distanceTo(posisi))
  assert.equal(a.fov, b.fov)
  assert(a.quaternion.angleTo(b.quaternion) < 1e-6)
  const arah = b.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
  assert(arah.distanceTo(new THREE.Vector3(-Math.sin(rotasi), 0, -Math.cos(rotasi))) < 1e-6)
}
console.log('PASS: Kejar dan 360° mengikuti arah bodi yang sama saat drift dan koreksi setir.')
console.log('PASS: route 4 km, checkpoints, Time Attack 3 laps, AI race 5 laps, win/loss, safe grid, body collisions, Hard pace, pause, Free Drive, Drift Challenge, gearbox and cleanup.')
