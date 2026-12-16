import * as THREE from 'three'

/* ==========================================================================
   Asap ban bertekstur (billboard) dan bekas ban (ribbon) bergaya FR Legends.
   Semua tekstur dibuat secara prosedural agar tidak menambah aset ke proyek.
   ========================================================================== */

function acak(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function buatTeksturAsap(seed: number, ukuran = 512): THREE.CanvasTexture {
  const kanvas = document.createElement('canvas')
  kanvas.width = kanvas.height = ukuran
  const ctx = kanvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D tidak tersedia untuk tekstur asap')

  const rnd = acak(seed)
  const tengah = ukuran * 0.5

  // Gumpalan dasar yang saling menumpuk membentuk awan asap.
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 30; i++) {
    const sudut = rnd() * Math.PI * 2
    const jarak = Math.pow(rnd(), 0.72) * ukuran * 0.27
    const x = tengah + Math.cos(sudut) * jarak
    const y = tengah + Math.sin(sudut) * jarak * 0.78
    const radius = ukuran * (0.1 + rnd() * 0.18)
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius)
    const alpha = 0.14 + rnd() * 0.17
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`)
    grad.addColorStop(0.55, `rgba(245,248,255,${alpha * 0.55})`)
    grad.addColorStop(1, 'rgba(235,242,255,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // Rembesan kecil di tepi membuat siluet asap tidak membulat sempurna.
  for (let i = 0; i < 28; i++) {
    const sudut = rnd() * Math.PI * 2
    const jarak = ukuran * (0.26 + rnd() * 0.14)
    const x = tengah + Math.cos(sudut) * jarak
    const y = tengah + Math.sin(sudut) * jarak * 0.8
    const radius = ukuran * (0.035 + rnd() * 0.075)
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius)
    const alpha = 0.11 + rnd() * 0.14
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // Sedikit bayangan kebiruan di bagian bawah agar asap terasa bervolume.
  ctx.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 8; i++) {
    const x = ukuran * (0.2 + rnd() * 0.6)
    const y = ukuran * (0.55 + rnd() * 0.3)
    const radius = ukuran * (0.16 + rnd() * 0.16)
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius)
    grad.addColorStop(0, 'rgba(150,166,186,0.16)')
    grad.addColorStop(1, 'rgba(150,166,186,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // Tepi luar dibuat benar-benar transparan agar tidak terlihat kotak.
  ctx.globalCompositeOperation = 'destination-in'
  const radial = ctx.createRadialGradient(tengah, tengah, ukuran * 0.12, tengah, tengah, ukuran * 0.5)
  radial.addColorStop(0, 'rgba(255,255,255,1)')
  radial.addColorStop(0.7, 'rgba(255,255,255,0.85)')
  radial.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, ukuran, ukuran)

  const tekstur = new THREE.CanvasTexture(kanvas)
  tekstur.colorSpace = THREE.SRGBColorSpace
  tekstur.minFilter = THREE.LinearFilter
  tekstur.magFilter = THREE.LinearFilter
  tekstur.needsUpdate = true
  return tekstur
}

function buatTeksturJejak(): THREE.CanvasTexture {
  const lebar = 64
  const tinggi = 256
  const kanvas = document.createElement('canvas')
  kanvas.width = lebar
  kanvas.height = tinggi
  const ctx = kanvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D tidak tersedia untuk tekstur jejak ban')

  const rnd = acak(7331)
  ctx.clearRect(0, 0, lebar, tinggi)

  // Masker utama dengan tepi yang tidak rata.
  const grad = ctx.createLinearGradient(0, 0, lebar, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.14, 'rgba(255,255,255,0.75)')
  grad.addColorStop(0.3, 'rgba(255,255,255,0.95)')
  grad.addColorStop(0.7, 'rgba(255,255,255,0.95)')
  grad.addColorStop(0.86, 'rgba(255,255,255,0.7)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, lebar, tinggi)

  // Alur tapak membujur + goresan halus.
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 16; i++) {
    const x = 8 + rnd() * (lebar - 16)
    const lebarGoresan = 0.6 + rnd() * 1.8
    ctx.fillStyle = `rgba(0,0,0,${0.12 + rnd() * 0.3})`
    ctx.fillRect(x, 0, lebarGoresan, tinggi)
  }
  // Sedikit retakan melintang agar tidak terlihat seperti garis polos.
  for (let i = 0; i < 24; i++) {
    const y = rnd() * tinggi
    ctx.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.12})`
    ctx.fillRect(0, y, lebar, 1 + rnd() * 2)
  }
  ctx.globalCompositeOperation = 'source-over'

  const tekstur = new THREE.CanvasTexture(kanvas)
  tekstur.colorSpace = THREE.SRGBColorSpace
  tekstur.wrapS = THREE.ClampToEdgeWrapping
  tekstur.wrapT = THREE.RepeatWrapping
  tekstur.minFilter = THREE.LinearMipmapLinearFilter
  tekstur.magFilter = THREE.LinearFilter
  tekstur.needsUpdate = true
  return tekstur
}

/* ---------------------------------- Asap --------------------------------- */

interface GumpalanAsap {
  sprite: THREE.Sprite
  material: THREE.SpriteMaterial
  aktif: boolean
  umur: number
  durasi: number
  skalaAwal: number
  skalaAkhir: number
  kecepatan: THREE.Vector3
  putaran: number
  putaranKecepatan: number
  kekuatan: number
}

export class AsapBan {
  readonly grup = new THREE.Group()
  private tekstur: THREE.Texture[]
  private gumpalan: GumpalanAsap[] = []
  private berikutnya = 0

  constructor(scene: THREE.Scene, jumlah = 130) {
    this.grup.name = 'Asap_Ban'
    this.tekstur = [buatTeksturAsap(11), buatTeksturAsap(29), buatTeksturAsap(47)]
    scene.add(this.grup)

    for (let i = 0; i < jumlah; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.tekstur[i % this.tekstur.length],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        color: 0xf1f4f9,
        fog: true,
        rotation: 0,
      })
      const sprite = new THREE.Sprite(material)
      sprite.visible = false
      sprite.renderOrder = 3
      sprite.frustumCulled = false
      this.grup.add(sprite)
      this.gumpalan.push({
        sprite,
        material,
        aktif: false,
        umur: 0,
        durasi: 1,
        skalaAwal: 1,
        skalaAkhir: 2,
        kecepatan: new THREE.Vector3(),
        putaran: 0,
        putaranKecepatan: 0,
        kekuatan: 1,
      })
    }
  }

  tiup(
    x: number,
    y: number,
    z: number,
    arahX: number,
    arahZ: number,
    kekuatan = 1,
  ): void {
    let data: GumpalanAsap | undefined
    for (let i = 0; i < this.gumpalan.length; i++) {
      const kandidat = this.gumpalan[(this.berikutnya + i) % this.gumpalan.length]
      if (!kandidat.aktif) {
        data = kandidat
        this.berikutnya = (this.berikutnya + i + 1) % this.gumpalan.length
        break
      }
    }
    if (!data) {
      // Daur ulang gumpalan yang usianya paling dekat berakhir.
      let terburuk = 0
      let sisaTerburuk = Infinity
      for (let i = 0; i < this.gumpalan.length; i++) {
        const kandidat = this.gumpalan[i]
        const sisa = kandidat.durasi - kandidat.umur
        if (sisa < sisaTerburuk) {
          sisaTerburuk = sisa
          terburuk = i
        }
      }
      data = this.gumpalan[terburuk]
    }

    data.aktif = true
    data.umur = 0
    data.durasi = 1.7 + Math.random() * 1.35
    data.skalaAwal = 0.42 + Math.random() * 0.4
    data.skalaAkhir = 2.1 + Math.random() * 1.7
    data.kekuatan = kekuatan
    data.material.map = this.tekstur[Math.floor(Math.random() * this.tekstur.length)]
    data.material.opacity = 0
    data.material.rotation = Math.random() * Math.PI * 2
    data.material.needsUpdate = true
    data.putaran = data.material.rotation
    data.putaranKecepatan = (Math.random() - 0.5) * 1.4
    data.sprite.visible = true
    data.sprite.position.set(
      x + (Math.random() - 0.5) * 0.45,
      y + Math.random() * 0.16,
      z + (Math.random() - 0.5) * 0.45,
    )
    data.sprite.scale.setScalar(data.skalaAwal)
    data.kecepatan.set(
      arahX * (0.15 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.9,
      0.35 + Math.random() * 1.15,
      arahZ * (0.15 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.9,
    )
  }

  perbarui(delta: number, kamera?: THREE.Vector3): void {
    for (const data of this.gumpalan) {
      if (!data.aktif) continue
      data.umur += delta
      const t = data.umur / data.durasi
      if (t >= 1) {
        data.aktif = false
        data.sprite.visible = false
        continue
      }

      const muncul = Math.min(1, t / 0.16)
      const memudar = Math.pow(1 - t, 1.45)
      const ukuran = THREE.MathUtils.lerp(
        data.skalaAwal,
        data.skalaAkhir,
        1 - Math.pow(1 - t, 2.1),
      )
      data.sprite.scale.setScalar(ukuran)
      // Jangan biarkan gumpalan besar menembus kamera: selain membuat layar
      // putih, bidang sprite yang terpotong near-plane terlihat sebagai kotak.
      let fadeKamera = 1
      if (kamera) {
        const jarakKamera = Math.sqrt(data.sprite.position.distanceToSquared(kamera))
        fadeKamera = THREE.MathUtils.smoothstep(jarakKamera, 2.2, 6.2)
      }
      data.material.opacity = data.kekuatan * muncul * memudar * 0.56 * fadeKamera

      data.sprite.position.addScaledVector(data.kecepatan, delta)
      data.kecepatan.multiplyScalar(Math.max(0, 1 - 0.55 * delta))
      data.kecepatan.y += (0.36 - data.kecepatan.y * 0.24) * delta
      data.putaran += data.putaranKecepatan * delta
      data.material.rotation = data.putaran
    }
  }

  bersihkan(): void {
    for (const data of this.gumpalan) {
      data.aktif = false
      data.sprite.visible = false
      data.material.opacity = 0
    }
  }
}

/* -------------------------------- Bekas ban ------------------------------ */

interface TitikJejak {
  kiri: THREE.Vector3
  kanan: THREE.Vector3
  valid: boolean
}

interface SumberJejak {
  terakhir: TitikJejak
}

const VERTEX_JEJAK = `
  attribute float aUmur;
  attribute float aIntensitas;
  varying vec2 vUv;
  varying float vAlpha;
  uniform float uWaktu;
  uniform float uUmurMaks;
  void main() {
    vUv = uv;
    float umur = uWaktu - aUmur;
    float sisa = clamp(1.0 - umur / uUmurMaks, 0.0, 1.0);
    vAlpha = sisa * aIntensitas;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const FRAGMENT_JEJAK = `
  precision highp float;
  uniform sampler2D tPola;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    float a = texture2D(tPola, vUv).a * vAlpha;
    if (a < 0.008) discard;
    gl_FragColor = vec4(0.022, 0.021, 0.019, a);
  }
`

export class JejakBan {
  readonly mesh: THREE.Mesh
  private geometri: THREE.BufferGeometry
  private posisi: Float32Array
  private uv: Float32Array
  private umur: Float32Array
  private intensitas: Float32Array
  private sumber = new Map<string, SumberJejak>()
  private maksSegmen: number
  private indeksSegmen = 0
  private waktu = 0
  private material: THREE.ShaderMaterial

  constructor(scene: THREE.Scene, maksSegmen = 1400) {
    this.maksSegmen = maksSegmen
    const jumlahVertex = maksSegmen * 4
    this.posisi = new Float32Array(jumlahVertex * 3)
    this.uv = new Float32Array(jumlahVertex * 2)
    this.umur = new Float32Array(jumlahVertex)
    this.intensitas = new Float32Array(jumlahVertex)
    for (let i = 0; i < jumlahVertex; i++) {
      this.umur[i] = -1000
      this.intensitas[i] = 0
      this.uv[i * 2] = i % 2
      this.uv[i * 2 + 1] = Math.floor((i % 4) / 2)
    }

    const indeks = new Uint32Array(maksSegmen * 6)
    for (let i = 0; i < maksSegmen; i++) {
      const v = i * 4
      const o = i * 6
      indeks[o] = v
      indeks[o + 1] = v + 2
      indeks[o + 2] = v + 1
      indeks[o + 3] = v + 2
      indeks[o + 4] = v + 3
      indeks[o + 5] = v + 1
    }

    this.geometri = new THREE.BufferGeometry()
    this.geometri.setAttribute('position', new THREE.BufferAttribute(this.posisi, 3).setUsage(THREE.DynamicDrawUsage))
    this.geometri.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2))
    this.geometri.setAttribute('aUmur', new THREE.BufferAttribute(this.umur, 1).setUsage(THREE.DynamicDrawUsage))
    this.geometri.setAttribute('aIntensitas', new THREE.BufferAttribute(this.intensitas, 1).setUsage(THREE.DynamicDrawUsage))
    this.geometri.setIndex(new THREE.BufferAttribute(indeks, 1))

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_JEJAK,
      fragmentShader: FRAGMENT_JEJAK,
      uniforms: {
        tPola: { value: buatTeksturJejak() },
        uWaktu: { value: 0 },
        uUmurMaks: { value: 34 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })

    this.mesh = new THREE.Mesh(this.geometri, this.material)
    this.mesh.name = 'Bekas_Ban'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    scene.add(this.mesh)
  }

  /**
   * Tambahkan satu potongan bekas ban. Gunakan kunci berbeda untuk roda kiri
   * dan kanan agar kedua jejak tidak saling menyambung.
   */
  tambah(
    kunci: string,
    x: number,
    y: number,
    z: number,
    arahX: number,
    arahZ: number,
    lebar: number,
    intensitasBan: number,
  ): void {
    let sumber = this.sumber.get(kunci)
    if (!sumber) {
      sumber = { terakhir: { kiri: new THREE.Vector3(), kanan: new THREE.Vector3(), valid: false } }
      this.sumber.set(kunci, sumber)
    }

    const panjang = Math.hypot(arahX, arahZ)
    if (panjang < 1e-5) return
    const nx = arahX / panjang
    const nz = arahZ / panjang
    const setengah = Math.max(0.07, lebar * 0.5)
    const sx = -nz * setengah
    const sz = nx * setengah

    const kiri = new THREE.Vector3(x + sx, y, z + sz)
    const kanan = new THREE.Vector3(x - sx, y, z - sz)

    if (sumber.terakhir.valid) {
      const jarak = Math.hypot(kiri.x - sumber.terakhir.kiri.x, kiri.z - sumber.terakhir.kiri.z)
      if (jarak < 0.11) return
      if (jarak > 4.5) {
        sumber.terakhir.valid = false
      } else {
        this.tulisSegmen(sumber.terakhir.kiri, sumber.terakhir.kanan, kiri, kanan, intensitasBan)
      }
    }

    sumber.terakhir.kiri.copy(kiri)
    sumber.terakhir.kanan.copy(kanan)
    sumber.terakhir.valid = true
  }

  putus(kunci?: string): void {
    if (kunci === undefined) {
      for (const sumber of this.sumber.values()) sumber.terakhir.valid = false
      return
    }
    const sumber = this.sumber.get(kunci)
    if (sumber) sumber.terakhir.valid = false
  }

  private tulisSegmen(
    kiriAwal: THREE.Vector3,
    kananAwal: THREE.Vector3,
    kiriAkhir: THREE.Vector3,
    kananAkhir: THREE.Vector3,
    kekuatan: number,
  ): void {
    const s = this.indeksSegmen
    this.indeksSegmen = (this.indeksSegmen + 1) % this.maksSegmen
    const v = s * 4
    const p = this.posisi
    const t = this.umur
    const k = this.intensitas
    const sekarang = this.waktu

    const tulis = (offset: number, titik: THREE.Vector3): void => {
      const o = (v + offset) * 3
      p[o] = titik.x
      p[o + 1] = titik.y
      p[o + 2] = titik.z
      t[v + offset] = sekarang
      k[v + offset] = kekuatan
    }
    // Urutan vertex: kiri-awal, kiri-akhir, kanan-awal, kanan-akhir.
    tulis(0, kiriAwal)
    tulis(1, kiriAkhir)
    tulis(2, kananAwal)
    tulis(3, kananAkhir)

    // Atur ulang UV agar tekstur mengikuti panjang potongan.
    const u = this.uv
    const uvMulai = v * 2
    u[uvMulai] = 0
    u[uvMulai + 1] = 0
    u[uvMulai + 2] = 0
    u[uvMulai + 3] = 1
    u[uvMulai + 4] = 1
    u[uvMulai + 5] = 0
    u[uvMulai + 6] = 1
    u[uvMulai + 7] = 1

    const atribut = this.geometri.attributes
    ;(atribut.position as THREE.BufferAttribute).needsUpdate = true
    ;(atribut.aUmur as THREE.BufferAttribute).needsUpdate = true
    ;(atribut.aIntensitas as THREE.BufferAttribute).needsUpdate = true
    ;(atribut.uv as THREE.BufferAttribute).needsUpdate = true
  }

  perbarui(delta: number): void {
    this.waktu += delta
    this.material.uniforms.uWaktu.value = this.waktu
  }

  bersihkan(): void {
    for (const sumber of this.sumber.values()) sumber.terakhir.valid = false
    for (let i = 0; i < this.umur.length; i++) {
      this.umur[i] = -1000
      this.intensitas[i] = 0
    }
    const atribut = this.geometri.attributes
    ;(atribut.aUmur as THREE.BufferAttribute).needsUpdate = true
    ;(atribut.aIntensitas as THREE.BufferAttribute).needsUpdate = true
  }
}
