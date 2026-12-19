import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { bahanLevel, buatCermin, buatPartikel, cahayaLevel, temaLevel } from './bioma.ts'
import { indukKerucut } from './kerucut.ts'
import { derau, detailAspal, kebasahan, kuatLampu, sorot } from './permukaan.ts'
import { buatHujan, CUACA, type Cuaca, type Waktu } from './atmosfer.ts'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const BERKAS_LINTASAN = {
  arena: '/assets/ArenaDrift.glb',
  teluk: '/assets/mandalika_circuit.glb',
}
export type Peta = keyof typeof BERKAS_LINTASAN | import('./level.ts').PetaLevel

const WARNA_KABUT = new THREE.Color(0xd4e4f4)
const WARNA_LANGIT_ATAS = new THREE.Color(0x2470cc)
const ARAH_MATAHARI = new THREE.Vector3(0.55, 0.85, 0.35).normalize()
const MATERIAL_DATAR = /grass|ground|asphalt|aspal|mark|sidewalk|tanah|rumput|^Main_Terrain$|^Gravel_Traps$|^Curbs_|^Runoff_Areas$|^Pit_(Lane|Lines)$|^Grid$|^Finish$|^Ocean$/i

export interface Dunia {
  model: THREE.Group
  aturAtmosfer: (waktu: Waktu, cuaca: Cuaca, peta: Peta, model: THREE.Group) => void
  perbarui: (target: THREE.Vector3, kamera: THREE.Camera, delta: number, resolusi: number, rotasi: number) => void
}

function buatLangit() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      derau: { value: derau },
      warnaAtas: { value: WARNA_LANGIT_ATAS.clone() },
      warnaHorizon: { value: WARNA_KABUT.clone() },
      sinar: { value: new THREE.Color(0xffe8c8) },
      cerah: { value: 1 },
      malam: { value: false },
      bukit: { value: true },
      warnaBawah: { value: new THREE.Color(0x8a7a5f) },
      arahMatahari: { value: ARAH_MATAHARI.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vArah;
      void main() {
        vArah = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 warnaAtas;
      uniform vec3 warnaHorizon;
      uniform vec3 warnaBawah;
      uniform vec3 arahMatahari;
      uniform vec3 sinar;
      uniform float cerah;
      uniform bool malam, bukit;
      uniform sampler2D derau;
      varying vec3 vArah;
      void main() {
        vec3 arah = normalize(vArah);
        vec3 warna = arah.y >= 0.0
          ? mix(warnaHorizon, warnaAtas, pow(arah.y, 0.32))
          : mix(warnaHorizon, warnaBawah, pow(-arah.y, 0.6));

        // Lapisan awan diproyeksikan ke bidang di atas kamera.
        float s = max(dot(arah, normalize(arahMatahari)), 0.0);
        vec2 uv = arah.xz / max(.06, arah.y + .09);
        float lapis = texture2D(derau, uv * vec2(.092,.16)).g * .72
                    + texture2D(derau, uv * .37).g * .28;
        float awan = smoothstep(.36 + .14 * cerah, .68, lapis)
                   * smoothstep(.015, .16, arah.y);
        vec3 terang = mix(warnaHorizon, sinar, .34) * (.62 + .68 * cerah);
        vec3 gelap = warnaAtas * .48 + warnaHorizon * .20;
        vec3 kapas = mix(terang, gelap, smoothstep(.49, .79, lapis));
        warna = mix(warna, kapas, awan * (malam ? .23 : .75));
        float cakram = smoothstep(.99965, .99985, s);
        warna += cerah * sinar * (cakram * 2.8 + pow(s, 160.) * (malam ? .12 : .9) + pow(s, 10.) * .16) * (1. - .66 * awan);
        // Dua punggung bukit di kejauhan, mengikuti arah pandang tanpa geometri tambahan.
        vec2 az = normalize(arah.xz + vec2(.00001));
        float jauh = texture2D(derau, az * .77).g * .18 - .015;
        float dekat = texture2D(derau, az * 1.71 + .31).g * .092 - .012;
        float kabut = bukit ? (malam ? .9 : .49 + .26 * cerah) : 0.;
        warna = mix(warna, warnaAtas * .34 + warnaHorizon * .24,
          (1. - smoothstep(jauh - .003, jauh, arah.y)) * kabut);
        warna = mix(warna, warnaAtas * .14 + warnaHorizon * .08,
          (1. - smoothstep(dekat - .002, dekat, arah.y)) * kabut);
        if (malam && arah.y > .05) {
          vec3 sel = floor(arah * 380.);
          float bintang = fract(sin(dot(sel, vec3(12.9898, 78.233, 45.164))) * 43758.55);
          warna += vec3(smoothstep(.998, 1., bintang) * .6 * cerah * smoothstep(.05, .3, arah.y));
        }

        gl_FragColor = vec4(warna, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const langit = new THREE.Mesh(new THREE.SphereGeometry(1100, 40, 24), material)
  langit.name = 'Langit'
  langit.frustumCulled = false
  langit.renderOrder = 1
  return langit
}

export async function setupWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  manajer?: THREE.LoadingManager,
): Promise<Dunia> {
  const latar = scene.background = WARNA_KABUT.clone()
  const kabut = scene.fog = new THREE.Fog(WARNA_KABUT, 300, 1700)

  renderer.shadowMap.type = THREE.PCFShadowMap

  const langit = buatLangit()
  scene.add(langit)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const adeganLingkungan = new THREE.Scene()
  adeganLingkungan.add(new THREE.Mesh(langit.geometry, langit.material))
  let pantulan: THREE.WebGLCubeRenderTarget | undefined
  let kondisi = ''

  const cahayaLangit = new THREE.HemisphereLight(0xc3ddff, 0x505f38, 0.82)
  scene.add(cahayaLangit)

  const cahayaIsi = new THREE.DirectionalLight(0xa9c8ff, 0.38)
  cahayaIsi.position.set(-0.6, 0.35, 0.72).multiplyScalar(120)
  scene.add(cahayaIsi)

  const matahari = new THREE.DirectionalLight(0xffe8c8, 2.75)
  matahari.castShadow = true
  matahari.shadow.mapSize.set(2048, 2048)
  matahari.shadow.bias = -0.00005
  matahari.shadow.normalBias = 0.015
  const kameraBayangan = matahari.shadow.camera
  kameraBayangan.left = -55
  kameraBayangan.right = 55
  kameraBayangan.top = 55
  kameraBayangan.bottom = -55
  kameraBayangan.near = 10
  // Mobil berada 180 m dari lampu. Sisakan ruang di belakangnya untuk penerima bayangan.
  kameraBayangan.far = 270
  matahari.shadow.camera.updateProjectionMatrix()
  scene.add(matahari)
  scene.add(matahari.target)

  // Gerakkan proyeksi dalam kelipatan satu texel agar bayangan tidak bergetar.
  const kanan = new THREE.Vector3().crossVectors(kameraBayangan.up, ARAH_MATAHARI).normalize()
  const atas = new THREE.Vector3().crossVectors(ARAH_MATAHARI, kanan)
  const texel = (kameraBayangan.right - kameraBayangan.left) / matahari.shadow.mapSize.x
  const arah = ARAH_MATAHARI.clone()
  const partikel = buatPartikel()
  const cermin = buatCermin(scene, renderer, langit)
  scene.add(partikel)
  for (const objek of [langit, cahayaLangit, cahayaIsi, matahari]) objek.layers.enable(3)
  let bidang: number | undefined
  let hujan: ReturnType<typeof buatHujan> | undefined
  function aturAtmosfer(waktu: Waktu, cuaca: Cuaca, peta: Peta, model: THREE.Group) {
    if (kondisi === peta + waktu + cuaca) return
    kondisi = peta + waktu + cuaca
    const tema = temaLevel(peta)
    const es = peta === 'level3'
    tanah.visible = !tema
    bidang = es || peta === 'level4' ? model.position.y + .02 :
      peta === 'level5' ? model.position.y - .85 : undefined
    partikel.visible = cuaca !== 'hujan' && (es || peta === 'level2')
    partikel.material.uniforms.salju.value = es
    partikel.material.uniforms.tanah.value = model.position.y
    kebasahan.value = cuaca === 'hujan' || peta === 'level4' ? 1 : es ? .89 : 0
    const jam = cahayaLevel(peta, waktu)
    const { awan, dekat, jauh } = CUACA[cuaca]
    const malam = waktu === 'malam'
    kuatLampu.value = malam ? 1 : cuaca === 'hujan' ? .24 : 0
    const u = langit.material.uniforms
    const kelabu = new THREE.Color(malam ? 0x243049 : cuaca === 'hujan' ? 0x73859a : 0x9daab9)
    u.warnaAtas.value.setHex(jam.atas).lerp(kelabu, awan).multiplyScalar(1 - .46 * awan)
    u.warnaHorizon.value.setHex(jam.ufuk).lerp(kelabu, awan)
    u.warnaBawah.value.copy(u.warnaHorizon.value).multiplyScalar(.35)
    u.sinar.value.setHex(jam.sinar)
    u.cerah.value = (1 - awan) ** 2
    u.malam.value = malam
    u.bukit.value = !tema || peta === 'level5'
    arah.fromArray(jam.arah).normalize()
    kanan.crossVectors(kameraBayangan.up, arah).normalize()
    atas.crossVectors(arah, kanan)
    u.arahMatahari.value.copy(arah)
    latar.copy(u.warnaHorizon.value)
    kabut.color.copy(latar)
    kabut.near = Math.min(dekat, tema?.dekat ?? dekat)
    kabut.far = Math.min(jauh, tema?.jauh ?? jauh)
    matahari.color.copy(u.sinar.value).lerp(new THREE.Color(0xc6dcff), awan)
    matahari.intensity = jam.kuat * (1 - .78 * awan)
    // Buat pantulan hanya ketika kondisi langit berubah, bukan setiap frame.
    pantulan?.dispose()
    pantulan = pmrem.fromScene(adeganLingkungan, 0, .1, 2000)
    scene.environment = pantulan.texture
    scene.environmentIntensity = jam.pantulan * (1 - .24 * awan)
    cahayaLangit.color.copy(u.warnaHorizon.value).lerp(new THREE.Color(0xc3ddff), .68)
    cahayaLangit.groundColor.setHex(tema?.tanah ?? 0x505f38)
    cahayaLangit.intensity = malam ? .87 : .82 + .32 * awan
    const neon = peta === 'level4' && malam
    cahayaIsi.color.setHex(neon ? 0x52bcff : 0xa9c8ff)
    cahayaIsi.intensity = neon ? 1.25 : malam ? .66 : .38
    if (cuaca === 'hujan' && !hujan) {
      hujan = buatHujan()
      scene.add(hujan)
    }
    if (hujan) hujan.visible = cuaca === 'hujan'
  }
  const perbarui: Dunia['perbarui'] = (target, kamera, delta, resolusi, rotasi) => {
    if (kuatLampu.value) sorot.value.set(target.x, target.z, -Math.sin(rotasi), -Math.cos(rotasi))
    langit.position.copy(kamera.position)
    if (hujan?.visible) {
      hujan.geometry.setDrawRange(0, resolusi < 1 ? 1200 : resolusi > 1 ? 3600 : 2400)
      const detik = hujan.material.uniforms.detik
      detik.value = (detik.value + delta) % 16
    }
    matahari.target.position.copy(target)
    for (const sumbu of [kanan, atas]) {
      const jarak = target.dot(sumbu)
      matahari.target.position.addScaledVector(sumbu, Math.round(jarak / texel) * texel - jarak)
    }
    matahari.position.copy(matahari.target.position).addScaledVector(arah, 180)
    matahari.target.updateMatrixWorld()
    if (partikel.visible) {
      const u = partikel.material.uniforms
      u.detik.value = (u.detik.value + delta) % 80
      u.skala.value = resolusi
      partikel.geometry.setDrawRange(0, Math.round((u.salju.value ? 1650 : 280) * Math.min(1,resolusi)))
    }
    cermin(kamera, delta, resolusi, bidang)
  }

  const model = await muatLintasan('arena', manajer)
  scene.add(model)

  // Letakkan plane tanah di bawah titik TERENDAH model (dunia), bukan di
  // model.position.y (yang berisi offset pergeseran dan bisa melayang di
  // ketinggian tengah sehingga menembus keluar sebagai "danau hijau").
  const kotakDunia = new THREE.Box3().setFromObject(model)
  const tanahMaterial = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  tanahMaterial.color.setRGB(0.15, 0.36, 0.13, THREE.LinearSRGBColorSpace)
  const tanah = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), tanahMaterial)
  tanah.rotation.x = -Math.PI / 2
  tanah.position.y = kotakDunia.min.y - 0.5
  tanah.receiveShadow = true
  scene.add(tanah)

  return { model, aturAtmosfer, perbarui }
}

export async function muatLintasan(
  peta: Peta,
  manajer?: THREE.LoadingManager,
): Promise<THREE.Group> {
  const loader = new GLTFLoader(manajer)
  const gltf = await loader.loadAsync(peta === 'arena' || peta === 'teluk' ? BERKAS_LINTASAN[peta] : `/assets/${peta}.glb`)
  return rapikanModel(gltf.scene, peta)
}

function rapikanModel(model: THREE.Group, peta: Peta): THREE.Group {
  const aspal = model.getObjectByName('Main_Asphalt')
  const gravel = model.getObjectByName('Gravel_Traps')
  if (aspal && gravel) {
    // Samakan bidang kerikil dengan lintasan datar agar tidak ada celah di bawah ban.
    gravel.position.y += new THREE.Box3().setFromObject(aspal).max.y -
      new THREE.Box3().setFromObject(gravel).max.y
  }
  model.traverse((anak) => {
    const mesh = anak as THREE.Mesh
    if (mesh.isMesh) {
      if (mesh.material instanceof THREE.MeshStandardMaterial &&
          /Main_Asphalt|Asphalt_Arena|Arena Asphalt|bitumen/i.test(mesh.name + ' ' + mesh.material.name)) {
        detailAspal(mesh.material)
      }
      mesh.castShadow = !MATERIAL_DATAR.test(mesh.name) && !MATERIAL_DATAR.test(mesh.parent?.name ?? '')
      mesh.receiveShadow = true
      mesh.frustumCulled = true
      if (temaLevel(peta)) bahanLevel(mesh, peta)
    }
  })

  const kotak = new THREE.Box3().setFromObject(model)
  model.position.x -= (kotak.min.x + kotak.max.x) / 2
  model.position.z -= (kotak.min.z + kotak.max.z) / 2
  model.position.y -= kotak.min.y
  model.updateMatrixWorld(true)
  return model
}

export function gabungkanModelStatis(model: THREE.Group): void {
  model.updateMatrixWorld(true)
  const akarTerbalik = model.matrixWorld.clone().invert()

  const daftarMesh: THREE.Mesh[] = []
  model.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    // Lewati mesh yang sudah disembunyikan (mis. pembatas tepi jalan) agar
    // tidak ikut tergabung dan muncul kembali.
    if (!mesh.isMesh || mesh instanceof THREE.InstancedMesh || !mesh.visible || !mesh.castShadow) return
    // Kerucut arena perlu tetap menjadi objek terpisah agar dapat dianimasikan
    // saat tertabrak, jangan satukan ke mesh statis.
    if (indukKerucut(mesh)) return
    daftarMesh.push(mesh)
  })
  if (daftarMesh.length <= 1) return

  const perMaterial = new Map<THREE.Material, THREE.Mesh[]>()
  for (const mesh of daftarMesh) {
    const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]
    if (Array.isArray(material)) continue
    if (
      material.map || material.normalMap || material.roughnessMap ||
      material.metalnessMap || material.emissiveMap || material.vertexColors
    ) continue
    const daftar = perMaterial.get(material) ?? []
    daftar.push(mesh)
    perMaterial.set(material, daftar)
  }

  const relatif = new THREE.Matrix4()
  for (const [material, daftar] of perMaterial) {
    if (daftar.length < 2) continue
    const geometri: THREE.BufferGeometry[] = []
    for (const mesh of daftar) {
      const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      for (const a of Object.keys(geo.attributes)) {
        if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
      }
      relatif.copy(akarTerbalik).multiply(mesh.matrixWorld)
      geo.applyMatrix4(relatif)
      geometri.push(geo)
    }
    const tergabung = mergeGeometries(geometri, false)
    for (const geo of geometri) geo.dispose()
    if (!tergabung) continue

    for (const mesh of daftar) {
      mesh.parent?.remove(mesh)
      mesh.geometry.dispose()
    }

    const meshBaru = new THREE.Mesh(tergabung, material)
    meshBaru.name = `Statis_${material.name || 'Material'}`
    meshBaru.castShadow = !MATERIAL_DATAR.test(material.name)
    meshBaru.receiveShadow = true
    meshBaru.frustumCulled = true
    meshBaru.matrixAutoUpdate = false
    meshBaru.updateMatrix()
    model.add(meshBaru)
  }
}

export function tingkatkanKualitasTekstur(akar: THREE.Object3D, renderer: THREE.WebGLRenderer): void {
  const maks = Math.min(16, renderer.capabilities.getMaxAnisotropy())
  const sudah: MaterialSet = new Set()
  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.Material | THREE.Material[]
    const daftar = Array.isArray(material) ? material : [material]
    for (const mat of daftar) {
      if (sudah.has(mat.uuid)) continue
      sudah.add(mat.uuid)
      const std = mat as THREE.MeshStandardMaterial
      for (const peta of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
        if (peta) {
          peta.anisotropy = maks
          peta.needsUpdate = true
        }
      }
    }
  })
}

type MaterialSet = Set<string>
