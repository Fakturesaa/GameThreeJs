import * as THREE from 'three'
import type { ModeKamera } from './jenis.ts'
import type { InputStik } from './stik.ts'

const { clamp, damp } = THREE.MathUtils

type SumberModel = () => { model: THREE.Group; lebar: number }

export function pasangKameraPemain(
  kanvas: HTMLCanvasElement,
  ambilModel: SumberModel,
  modeAktif: () => ModeKamera | null,
) {
  let modelTerdikat: THREE.Group | null = null
  let lebarTerdikat = -1
  let setir: THREE.Object3D | null = null
  let kabinVenturi: THREE.Object3D | null = null
  const rotasiSetirAwal = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -.25)
  const gerakSetir = new THREE.Quaternion()
  const sumbuSetirKabin = new THREE.Vector3(0, 0, 1)
  const sumbuSetir = new THREE.Vector3(0, 1, .43).normalize()
  // Sasis sudah turun mengikuti titik kontak ban. Ukur dari poros setir
  // di ruang dunia agar tinggi kursi tetap relatif terhadap kabin.
  const mata = new THREE.Vector3()
  let kaca: THREE.Mesh[] = []
  let mode: ModeKamera | null = null

  function ikat(m: THREE.Group, l: number) {
    for (const mesh of kaca) mesh.visible = true
    if (kabinVenturi) kabinVenturi.visible = false
    modelTerdikat = m
    lebarTerdikat = l
    kabinVenturi = m.getObjectByName('Kabin_Pengemudi') ?? null
    setir = m.getObjectByName(kabinVenturi ? 'Setir_Pengemudi' : '9_low001_salon004_0') ?? null
    if (kabinVenturi) {
      // Bodi GLB hanya punya sisi luar. Lapisi sisi dalam tanpa menutup kaca
      // atau mengubah material cat yang dipakai kamera luar.
      const bodi = m.getObjectByName('Venturi_Body')
      if (bodi instanceof THREE.Mesh && !kabinVenturi.getObjectByName('Lapisan_Kabin')) {
        const lapisan = new THREE.Mesh(bodi.geometry, new THREE.MeshStandardMaterial({
          name: 'Venturi_InteriorTrim', color: 0x30343b, roughness: .92, side: THREE.BackSide,
        }))
        lapisan.name = 'Lapisan_Kabin'
        bodi.add(lapisan)
        kabinVenturi.attach(lapisan)
      }
      kabinVenturi.getWorldPosition(mata)
      m.worldToLocal(mata)
      kabinVenturi.visible = mode === 'interior'
    } else if (setir) {
      setir.getWorldPosition(mata)
      m.worldToLocal(mata)
      mata.add(new THREE.Vector3(0, .155, -.246).multiplyScalar(l / m.scale.x))
    } else {
      mata.set(.192, .654, .124).multiplyScalar(l)
      m.parent?.localToWorld(mata)
      m.worldToLocal(mata)
    }
    kaca = []
    m.traverse(obj => {
      if (obj instanceof THREE.Mesh && /^(LobSteklo|DverSteklo|BokSteko|ZadSteklo|Venturi_Glass)/i.test(obj.name)) kaca.push(obj)
    })
    for (const mesh of kaca) mesh.visible = mode !== 'interior'
  }
  let arah = 0, elevasi = 0, jarak = 1
  let yaw = 0, pitch = 0, zoom = 1
  let jari: number | null = null
  let x = 0, y = 0, gerak = 0, ketuk = -Infinity
  const fokus = new THREE.Vector3()
  let lajuLalu = 0, arahLalu = 0
  let bebanSamping = 0, bebanDepan = 0

  function pusatkan() {
    // Pulang lewat sudut terpendek meski sudah mengitari mobil beberapa kali.
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    arah = elevasi = 0
    jarak = 1
  }
  function geser(dx: number, dy: number) {
    arah += dx
    if (mode === 'interior') arah = clamp(arah, -2.1, 2.1)
    elevasi = clamp(elevasi + dy, mode === 'interior' ? -.45 : -.21, mode === 'interior' ? .32 : 1.05)
  }
  function bisaGeser() {
    return (mode === 'bebas' || mode === 'interior') && modeAktif() === mode
  }
  kanvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || jari !== null || !bisaGeser()) return
    jari = e.pointerId
    kanvas.setPointerCapture(jari)
    x = e.clientX; y = e.clientY; gerak = 0
  })
  kanvas.addEventListener('pointermove', e => {
    if (jari !== e.pointerId || !bisaGeser()) return
    const dx = e.clientX - x, dy = e.clientY - y
    gerak += Math.abs(dx) + Math.abs(dy)
    geser(dx * 5 / kanvas.clientWidth, dy * (mode === 'interior' ? -1 : 1) * 2 / kanvas.clientHeight)
    x = e.clientX; y = e.clientY
  })
  kanvas.addEventListener('pointerup', e => {
    if (jari !== e.pointerId) return
    if (gerak < 6 && e.timeStamp - ketuk < 320) pusatkan()
    ketuk = gerak < 6 ? e.timeStamp : -Infinity
    jari = null
  })
  kanvas.addEventListener('lostpointercapture', e => { if (jari === e.pointerId) jari = null })
  kanvas.addEventListener('wheel', e => {
    if (mode !== 'bebas' || !bisaGeser()) return
    e.preventDefault()
    jarak = clamp(jarak + Math.sign(e.deltaY) * .1, .72, 1.7)
  }, { passive: false })

  return function perbarui(
    kamera: THREE.PerspectiveCamera, pilihan: ModeKamera | null,
    posisi: THREE.Vector3, rotasi: number, kemudi: number, dt: number, stik: InputStik,
    laju = 0, arahGerak = rotasi,
  ) {
    const sumber = ambilModel()
    if (sumber.model !== modelTerdikat || sumber.lebar !== lebarTerdikat) ikat(sumber.model, sumber.lebar)
    if (setir) {
      if (kabinVenturi) {
        setir.quaternion.copy(rotasiSetirAwal).multiply(gerakSetir.setFromAxisAngle(sumbuSetirKabin, kemudi * 5.4))
      } else setir.quaternion.setFromAxisAngle(sumbuSetir, kemudi * 5.4)
    }
    if (mode !== pilihan) {
      const kabin = pilihan === 'interior'
      document.body.classList.toggle('kamera-kabin', kabin)
      for (const mesh of kaca) mesh.visible = !kabin
      if (kabinVenturi) kabinVenturi.visible = kabin
      kamera.near = kabin ? .035 : .5
      kamera.fov = kabin ? 66 : 58
      kamera.updateProjectionMatrix()
      mode = pilihan
      pusatkan()
      yaw = pitch = 0; zoom = 1
      lajuLalu = laju; arahLalu = arahGerak
      bebanSamping = bebanDepan = 0
      jari = null; ketuk = -Infinity
      kanvas.style.cursor = bisaGeser() ? 'grab' : ''
    }
    if (mode === 'bebas' || mode === 'interior') {
      geser(stik.lihatX * dt * 2.8, stik.lihatY * dt * (mode === 'interior' ? -1.6 : 1.6))
      if (stik.ditekan(11)) pusatkan()
      yaw = damp(yaw, arah, 16, dt)
      pitch = damp(pitch, elevasi, 16, dt)
    } else if (mode !== 'kejar') return false
    if (mode === 'interior') {
      // Perubahan kecepatan di sumbu mobil, termasuk saat arah gerak berbeda dari arah bodi.
      const selang = Math.max(dt, .001)
      const sudut = arahGerak - rotasi
      const lama = arahLalu - rotasi
      const lateral = (laju * Math.sin(sudut) - lajuLalu * Math.sin(lama)) / selang
      const rem = (lajuLalu * Math.cos(lama) - laju * Math.cos(sudut)) / selang
      bebanSamping = damp(bebanSamping, clamp(lateral / 12, -1, 1), 6, dt)
      bebanDepan = damp(bebanDepan, clamp(rem / 14, -1, 1), 8, dt)
      lajuLalu = laju; arahLalu = arahGerak

      // Gerak kepala terbatas beberapa sentimeter. Horizon tidak mengikuti seluruh roll bodi.
      sumber.model.localToWorld(kamera.position.copy(mata))
      const sisi = .034 * bebanSamping, maju = .042 * bebanDepan
      kamera.position.x += Math.cos(rotasi) * sisi - Math.sin(rotasi) * maju
      kamera.position.z -= Math.sin(rotasi) * sisi + Math.cos(rotasi) * maju
      const lihatBelokan = .064 * bebanSamping * Math.max(0, 1 - Math.abs(yaw))
      kamera.rotation.set(pitch - .12 - .016 * bebanDepan, rotasi - yaw + lihatBelokan,
        -.012 * bebanSamping, 'YXZ')
    } else {
      zoom = damp(zoom, jarak, 10, dt)
      // Kejar mengikuti bodi persis seperti 360° di posisi tengah, hanya lebih jauh.
      const radius = sumber.lebar * Math.max(3.25, 3.15 / kamera.aspect) * (mode === 'kejar' ? 1.6 : zoom)
      const sudut = rotasi - yaw
      const datar = radius * Math.cos(.29 + pitch)
      fokus.copy(posisi)
      fokus.y += sumber.lebar * .38
      kamera.position.set(Math.sin(sudut) * datar, radius * Math.sin(.29 + pitch), Math.cos(sudut) * datar).add(fokus)
      kamera.lookAt(fokus)
    }
    return true
  }
}
