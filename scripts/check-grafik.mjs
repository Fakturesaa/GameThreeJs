import assert from 'node:assert/strict'
import { ResolusiAdaptif } from '../src/resolusi.ts'
import { Minimap } from '../src/minimap.ts'

const adaptif = new ResolusiAdaptif()
function simulasi(fps, detik) {
  for (let i = 0; i < fps * detik; i++) adaptif.ukur(1 / fps)
  return adaptif.skala
}
assert.equal(simulasi(60, 8), 1)
assert.equal(simulasi(30, 2), .85)
assert.equal(simulasi(30, 6), .65)
assert.equal(simulasi(52, 8), .65)
assert.equal(simulasi(60, 7), .7)
assert.equal(simulasi(60, 55), 1)
assert.equal(adaptif.ukur(3), false)
simulasi(25, 2)
adaptif.reset()
assert.equal(adaptif.skala, 1)

// Perpindahan mobil tidak boleh membangun ulang jalur statis pada minimap.
let garis = 0
const latar = {
  beginPath() {}, moveTo() {}, clearRect() {}, stroke() {},
  lineTo() { garis++ },
}
const layar = {
  ...latar, drawImage() {}, lineTo() {}, fill() {}, save() {}, closePath() {}, rotate() {}, restore() {},
  translate(x, y) { assert(x >= 0 && x <= 220 && y >= 0 && y <= 220) },
}
globalThis.document = { createElement: () => ({ getContext: () => latar }) }
const peta = new Minimap({ getContext: () => layar })
const jalur = { titik: [{ x: 0, z: 0 }, { x: 50, z: 50 }, { x: 120, z: 90 }] }
const gambar = (rute, x) => peta.gambar(rute, { x, z: 50, rot: 0 }, [], 0, [])
gambar(jalur, 5)
gambar(jalur, -90)
assert.equal(garis, 2)
gambar({ ...jalur }, 10)
assert.equal(garis, 4)
console.log('PASS: resolusi adaptif, pemulihan, batas minimum, dan cache rute minimap.')
