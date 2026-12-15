import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Aset utama desa dan jalan yang dipakai game. */
export const BERKAS_LINTASAN = '/assets/RuteJalan.glb'

const WARNA_KABUT = new THREE.Color(0xcfe0ef)
const WARNA_LANGIT_ATAS = new THREE.Color(0x2f6fbd)
const WARNA_MATAHARI = new THREE.Color(0xfff2d0)
const ARAH_MATAHARI = new THREE.Vector3(0.55, 0.85, 0.35).normalize()
const MATERIAL_DATAR = /grass|ground|asphalt|aspal|mark|sidewalk|tanah|rumput/i

export interface Dunia {
  model: THREE.Group
  perbaruiMatahari: (target: THREE.Vector3) => void
}

function buatLangit(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      warnaAtas: { value: WARNA_LANGIT_ATAS },
      warnaHorizon: { value: WARNA_KABUT },
      warnaBawah: { value: new THREE.Color(0x8a7a5f) },
      warnaMatahari: { value: WARNA_MATAHARI },
      arahMatahari: { value: ARAH_MATAHARI },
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
      uniform vec3 warnaMatahari;
      uniform vec3 arahMatahari;
      varying vec3 vArah;
      void main() {
        vec3 arah = normalize(vArah);
        vec3 warna = arah.y >= 0.0
          ? mix(warnaHorizon, warnaAtas, pow(arah.y, 0.32))
          : mix(warnaHorizon, warnaBawah, pow(-arah.y, 0.6));
        float d = max(dot(arah, normalize(arahMatahari)), 0.0);
        warna += warnaMatahari * (pow(d, 900.0) * 2.4 + pow(d, 10.0) * 0.14);
        gl_FragColor = vec4(warna, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const langit = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), material)
  langit.name = 'Langit'
  langit.frustumCulled = false
  langit.renderOrder = -1
  return langit
}

export async function setupWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  manajer?: THREE.LoadingManager,
): Promise<Dunia> {
  scene.background = WARNA_KABUT.clone()
  scene.fog = new THREE.Fog(WARNA_KABUT, 160, 1200)

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const langit = buatLangit()
  scene.add(langit)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const adeganLingkungan = new THREE.Scene()
  adeganLingkungan.add(buatLangit())
  scene.environment = pmrem.fromScene(adeganLingkungan, 0.04, 0.1, 2000).texture
  scene.environmentIntensity = 0.55
  pmrem.dispose()

  const cahayaLangit = new THREE.HemisphereLight(0xcfe2ff, 0x49542f, 0.4)
  scene.add(cahayaLangit)

  const matahari = new THREE.DirectionalLight(0xfff1d9, 2.6)
  matahari.castShadow = true
  matahari.shadow.mapSize.set(2048, 2048)
  matahari.shadow.bias = -0.00015
  matahari.shadow.normalBias = 0.05
  const kameraBayangan = matahari.shadow.camera
  kameraBayangan.left = -55
  kameraBayangan.right = 55
  kameraBayangan.top = 55
  kameraBayangan.bottom = -55
  kameraBayangan.near = 10
  kameraBayangan.far = 180
  matahari.shadow.camera.updateProjectionMatrix()
  scene.add(matahari)
  scene.add(matahari.target)

  const perbaruiMatahari = (target: THREE.Vector3): void => {
    matahari.position.copy(target).addScaledVector(ARAH_MATAHARI, 180)
    matahari.target.position.copy(target)
    matahari.target.updateMatrixWorld()
  }

  const model = await muatLintasan(scene, manajer)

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

  return { model, perbaruiMatahari }
}

async function muatLintasan(
  scene: THREE.Scene,
  manajer?: THREE.LoadingManager,
): Promise<THREE.Group> {
  const loader = new GLTFLoader(manajer)
  const daftar = [BERKAS_LINTASAN]
  for (const url of daftar) {
    try {
      const gltf = await loader.loadAsync(url)
      const model = rapikanModel(gltf.scene)
      scene.add(model)
      return model
    } catch {
      continue
    }
  }
  throw new Error(`Aset lintasan tidak ditemukan (dicoba: ${daftar.join(', ')})`)
}

function rapikanModel(model: THREE.Group): THREE.Group {
  model.traverse((anak) => {
    const mesh = anak as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = true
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
    if (mesh.isMesh && mesh.visible) daftarMesh.push(mesh)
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
