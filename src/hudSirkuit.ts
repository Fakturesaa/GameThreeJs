import * as THREE from 'three'
import { Putaran, type Rute } from './putaran.ts'
import './sirkuit.css'

const dua = (n: number) => String(n).padStart(2, '0')
function format(ms: number | null) {
  if (ms === null) return '--:--.---'
  const t = Math.floor(ms)
  return dua(Math.floor(t/60000)) + ':' + dua(Math.floor(t/1000)%60) + '.' + String(t%1000).padStart(3,'0')
}

function buatPeta(rute: Rute) {
  const ctx = document.querySelector<HTMLCanvasElement>('#minimap')!.getContext('2d')!
  const batas = new THREE.Box3().setFromPoints(rute.jalur)
  const tengah = batas.getCenter(new THREE.Vector3())
  const ukuran = batas.getSize(new THREE.Vector3())
  const skala = Math.min(432/ukuran.x,232/ukuran.z)
  const x = (p: THREE.Vector3) => 240 + (p.x-tengah.x)*skala
  const y = (p: THREE.Vector3) => 140 + (p.z-tengah.z)*skala
  const jalan = new Path2D()
  for (const p of rute.jalur) jalan.lineTo(x(p),y(p))
  jalan.closePath()
  const lalu = new THREE.Vector3()
  let pertama = true
  let arah = 0
  return (pos: THREE.Vector3, lap: Putaran) => {
    ctx.clearRect(0,0,480,280)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 10
    ctx.strokeStyle = '#d6dde4'
    ctx.stroke(jalan)
    rute.gerbang.forEach(({pusat}, i) => {
      const aktif = i === lap.tujuan
      ctx.beginPath()
      ctx.arc(x(pusat),y(pusat),aktif ? 13 : 8,0,2*Math.PI)
      ctx.fillStyle = aktif ? '#ffb42e' : i === 0 ? '#fff' : i <= lap.lewat ? '#90efbc' : '#586675'
      ctx.fill()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#10151b'
      ctx.stroke()
    })
    if (pertama) {
      lalu.copy(pos)
      pertama = false
    } else if (lalu.distanceToSquared(pos) > .01) {
      arah = Math.atan2(pos.z-lalu.z,pos.x-lalu.x)
      lalu.copy(pos)
    }
    ctx.save()
    ctx.translate(x(pos),y(pos))
    ctx.rotate(arah)
    ctx.beginPath()
    ctx.moveTo(21,0); ctx.lineTo(-13,13); ctx.lineTo(-8,0); ctx.lineTo(-13,-13)
    ctx.closePath()
    ctx.lineWidth = 5
    ctx.strokeStyle = '#07171d'
    ctx.stroke()
    ctx.fillStyle = '#49edff'
    ctx.fill()
    ctx.restore()
  }
}

export function buatHudSirkuit(rute: Rute, scene: THREE.Scene) {
  const el = (id: string) => document.getElementById(id)!
  const lap = new Putaran(rute.gerbang)
  const peta = buatPeta(rute)
  const total = rute.gerbang.length - 1
  const segmen = Array.from({length:total}, () =>
    el('progres-lap').appendChild(document.createElement('i')))
  const kunci = 'teluk-selatan:best:v1'
  let rekor = Infinity
  try {
    const nilai = Number(localStorage.getItem(kunci))
    if (nilai > 0 && Number.isFinite(nilai)) rekor = nilai
  } catch { /* Penyimpanan lokal opsional. */ }
  const tanda = new THREE.Group()
  const bahan = new THREE.MeshBasicMaterial({color:0xffb42e,toneMapped:false})
  const tiang = new THREE.BoxGeometry(.24,3.6,.24)
  for (const sisi of [-1,1]) {
    const patok = new THREE.Mesh(tiang,bahan)
    patok.position.set(sisi*11,1.8,0)
    tanda.add(patok)
  }
  const panah = new THREE.Mesh(new THREE.ConeGeometry(.85,1.2,4),bahan)
  panah.rotation.z = Math.PI
  panah.position.y = 5
  tanda.add(panah)
  scene.add(tanda)
  document.body.classList.add('teluk')
  el('hud-sirkuit').hidden = false
  let tujuanLama = -1
  let sampai = 0
  let gambarTerakhir = -Infinity
  return {
    tutup() {
      scene.remove(tanda)
      tiang.dispose()
      panah.geometry.dispose()
      bahan.dispose()
      el('progres-lap').replaceChildren()
      el('hud-sirkuit').hidden = true
      document.body.classList.remove('teluk')
    },
    reset() {
      lap.reset()
      tujuanLama = -1
      sampai = 0
    },
    perbarui(pos: THREE.Vector3, waktu: number) {
      const nomorLama = lap.nomor
      const tidakLengkap = lap.perbarui(pos,waktu)
      const id = lap.tujuan
      const {pusat,arah} = rute.gerbang[id]
      if (tujuanLama !== id || tidakLengkap) {
        let pesan = ''
        if (tidakLengkap) {
          pesan = 'CP TERLEWAT · LAP DIULANG'
        } else if (lap.nomor > nomorLama && lap.terakhir !== null && lap.terakhir < rekor) {
          rekor = lap.terakhir
          try { localStorage.setItem(kunci,String(rekor)) } catch { /* Rekor sesi tetap tersedia. */ }
          pesan = 'REKOR BARU · ' + format(rekor)
        } else if (tujuanLama > 0) pesan = '✓ CHECKPOINT ' + tujuanLama + '/' + total
        else if (tujuanLama === 0) pesan = 'LAP ' + dua(lap.nomor)
        el('pesan-lap').textContent = pesan
        sampai = waktu + 1800
        tanda.visible = id !== 0
        tanda.position.copy(pusat)
        tanda.rotation.y = Math.atan2(arah.x,arah.z)
        el('nomor-lap').textContent = 'LAP ' + dua(lap.nomor)
        el('jumlah-cp').textContent = 'CP ' + lap.lewat + '/' + total
        el('tujuan-lap').textContent = id ? 'CHECKPOINT ' + dua(id) : lap.mulai === null ? 'START' : 'FINIS'
        el('rekor-lap').textContent = format(Number.isFinite(rekor) ? rekor : null)
        el('akhir-lap').textContent = format(lap.terakhir)
        segmen.forEach((s,i) => s.classList.toggle('lewat', i < lap.lewat))
        tujuanLama = id
        gambarTerakhir = -Infinity
      }
      el('pesan-lap').hidden = waktu > sampai
      el('waktu-lap').textContent = format(waktu - (lap.mulai ?? waktu))
      if (waktu - gambarTerakhir >= 50) {
        gambarTerakhir = waktu
        peta(pos,lap)
        el('jarak-lap').textContent = Math.round(pos.distanceTo(pusat)) + ' m'
      }
    },
  }
}
