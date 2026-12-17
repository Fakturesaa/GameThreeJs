import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { catBodi } from './garasi.ts'
import type { CuplikanMobil } from './jenis.ts'
import type { PesertaBalap } from './balapan.ts'
import { MOBIL, dataMobil, type IdMobil } from './katalogMobil.ts'

interface Paket extends CuplikanMobil { id: string; nama: string; cat: string; lap: number; cp: number; jarak: number }
export interface LobiDaring { host: string; players: Array<{ id: string; nama: string }>; started: boolean }
export class RuangDaring {
  private scene: THREE.Scene
  private sumber = new Map<IdMobil, THREE.Group>()
  private kanal: EventSource | null = null
  private jauh = new Map<string, { paket: Paket; grup: THREE.Group }>()
  private sibuk = false
  private jedaKirim = 0
  id = ''
  lobi: LobiDaring = { host: '', players: [], started: false }
  pesan = ''
  pemenang: { id: string; nama: string } | null = null
  onMulai: ((at: number) => void) | null = null
  constructor(scene: THREE.Scene) { this.scene = scene }

  async sambung(kode: string, nama: string, cat: string): Promise<void> {
    this.putus()
    await Promise.all(MOBIL.map(async item => {
      if (!this.sumber.has(item.id)) this.sumber.set(item.id, (await new GLTFLoader().loadAsync(item.aset)).scene)
    }))
    const res = await fetch('/online/join', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: kode.trim().toUpperCase(), nama, cat }), signal: AbortSignal.timeout(7000),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Gagal masuk room')
    this.id = data.id
    this.pesan = 'Menunggu pemain…'
    this.kanal = new EventSource('/online/events?id=' + encodeURIComponent(this.id))
    this.kanal.addEventListener('lobby', e => { this.lobi = JSON.parse((e as MessageEvent).data); this.pesan = '' })
    this.kanal.addEventListener('start', e => {
      const data = JSON.parse((e as MessageEvent).data)
      this.onMulai?.(Date.now() + data.at - data.now)
    })
    this.kanal.addEventListener('finish', e => { this.pemenang = JSON.parse((e as MessageEvent).data) })
    this.kanal.addEventListener('state', e => { this.terima(JSON.parse((e as MessageEvent).data)); this.pesan = '' })
    this.kanal.onerror = () => { this.pesan = 'Koneksi terputus. Mencoba menyambung…' }
  }
  async mulai(): Promise<void> {
    const res = await fetch('/online/start?id=' + encodeURIComponent(this.id), { method: 'POST' })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error)
  }
  private terima(paket: Paket[]): void {
    if (!this.sumber.size) return
    const ids = new Set(paket.map(p => p.id))
    for (const [id, jauh] of this.jauh) if (!ids.has(id)) { this.hapus(jauh.grup); this.jauh.delete(id) }
    for (const p of paket) {
      if (p.id === this.id) continue
      let ada = this.jauh.get(p.id)
      if (ada && dataMobil(ada.paket.mobil).id !== dataMobil(p.mobil).id) {
        this.hapus(ada.grup); this.jauh.delete(p.id); ada = undefined
      }
      if (!ada) {
        const item = dataMobil(p.mobil)
        const model = this.sumber.get(item.id)!.clone(true)
        model.traverse(obj => {
          if (obj instanceof THREE.Mesh) obj.material = Array.isArray(obj.material) ? obj.material.map(m => m.clone()) : obj.material.clone()
        })
        const ukuran = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
        model.scale.setScalar(item.lebar / Math.max(0.001, Math.min(ukuran.x, ukuran.z)))
        model.rotation.y = Math.PI
        model.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(model)
        const center = box.getCenter(new THREE.Vector3())
        model.position.set(-center.x, -box.min.y, -center.z)
        catBodi(model, p.cat)
        const grup = new THREE.Group()
        grup.add(model)
        grup.position.set(p.x, p.y, p.z)
        this.scene.add(grup)
        ada = { paket: p, grup }
        this.jauh.set(p.id, ada)
      }
      ada.paket = p
    }
  }
  perbarui(dt: number): void {
    for (const { paket: p, grup } of this.jauh.values()) {
      grup.position.lerp(new THREE.Vector3(p.x, p.y, p.z), 1 - Math.exp(-14 * dt))
      const sudut = Math.atan2(Math.sin(p.rot - grup.rotation.y), Math.cos(p.rot - grup.rotation.y))
      grup.rotation.y += sudut * (1 - Math.exp(-14 * dt))
    }
  }
  kirim(cuplikan: CuplikanMobil, lap: number, cp: number, jarak: number): void {
    if (!this.id || this.sibuk || performance.now() - this.jedaKirim < 100) return
    this.sibuk = true
    this.jedaKirim = performance.now()
    void fetch('/online/state?id=' + encodeURIComponent(this.id), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...cuplikan, lap, cp, jarak }), signal: AbortSignal.timeout(5000),
    }).then(res => { if (!res.ok) this.pesan = 'Room berakhir. Kembali ke lobi untuk masuk lagi.' })
      .catch(() => { this.pesan = 'Server tidak terhubung.' }).finally(() => { this.sibuk = false })
  }
  peserta(): PesertaBalap[] {
    return [...this.jauh.values()].map(({ paket: p }) => ({ nama: p.nama, lap: p.lap, cp: p.cp, jarak: p.jarak, warna: p.cat }))
  }
  titik(): Array<{ x: number; z: number; warna: string }> {
    return [...this.jauh.values()].map(({ paket: p }) => ({ x: p.x, z: p.z, warna: p.cat }))
  }
  private hapus(grup: THREE.Group): void {
    this.scene.remove(grup)
    grup.traverse(obj => { if (obj instanceof THREE.Mesh) for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) m.dispose() })
  }
  putus(): void {
    if (this.id) void fetch('/online/leave?id=' + encodeURIComponent(this.id), { method: 'POST', keepalive: true }).catch(() => {})
    this.kanal?.close()
    this.kanal = null
    this.id = ''
    this.pemenang = null
    this.lobi = { host: '', players: [], started: false }
    for (const jauh of this.jauh.values()) this.hapus(jauh.grup)
    this.jauh.clear()
  }
}
