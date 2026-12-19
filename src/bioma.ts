import * as THREE from 'three'
import { derau } from './permukaan.ts'
import { WAKTU, type Waktu } from './atmosfer.ts'

export const bioma = {
  level2: { waktu: 'sore', atas: 0x574e86, ufuk: 0xffac64, sinar: 0xffb373, arah: [1,.165,-.19],
    kuat: 3.7, pantulan: .54, dekat: 94, jauh: 820, tanah: 0xc07544 },
  level3: { waktu: 'siang', atas: 0x185694, ufuk: 0xc2e2ff, sinar: 0xc9e6ff, arah: [.64,.56,.7],
    kuat: 1.92, pantulan: .61, dekat: 80, jauh: 880, tanah: 0x9abadd },
  level4: { waktu: 'malam', atas: 0x03051b, ufuk: 0x382364, sinar: 0x7d99ff, arah: [.52,.85,-.31],
    kuat: 1.05, pantulan: .34, dekat: 24, jauh: 410, tanah: 0x342560 },
  level5: { waktu: 'siang', atas: 0x0474d3, ufuk: 0x9fe7f9, sinar: 0xffefd1, arah: [-.38,.94,.51],
    kuat: 2.61, pantulan: .82, dekat: 175, jauh: 930, tanah: 0x5fc7c9 },
  level6: { waktu: 'pagi', atas: 0x527bb0, ufuk: 0xffca90, sinar: 0xffc184, arah: [1,.207,.29],
    kuat: 3.37, pantulan: .63, dekat: 55, jauh: 746, tanah: 0x6c835e },
} as const

export function temaLevel(id: string) {
  return Object.hasOwn(bioma, id) ? bioma[id as keyof typeof bioma] : undefined
}

export function cahayaLevel(id: string, waktu: Waktu) {
  const tema = temaLevel(id)
  return tema?.waktu === waktu ? tema : WAKTU[waktu]
}

// Satu volume partikel mengikuti kamera. Perulangan dilakukan di GPU.
export function buatPartikel() {
  const posisi = new Float32Array(1900 * 3)
  for (let i = 0; i < posisi.length; i++) posisi[i] = Math.random() * 40
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(posisi, 3))
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, transparent: true,
    uniforms: { detik: { value: 0 }, salju: { value: false }, tanah: { value: 0 }, skala: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform bool salju;
      uniform float detik, skala, tanah;
      varying float alpha;
      void main(){
        vec3 v = salju ? vec3(.5,-2.,.5) : vec3(5.,0.,2.);
        vec3 p = mod(position + v * detik - cameraPosition + 20.,40.)-20.;
        p.x += .55*sin(position.y + detik * 1.570796);
        if (!salju) p.y = mod(position.y + sin(detik * 1.570796 + position.z),4.) + tanah - cameraPosition.y;
        vec4 mv = viewMatrix * vec4(cameraPosition + p,1.);
        float d = length(p);
        alpha = smoothstep(.7,3.,d)*(1.-smoothstep(12.,20.,d))*(salju ? .87 : .088);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(skala * (salju ? 22. : 310.) / max(1.,-mv.z), 1., salju ? 8. : 115.);
      }`,
    fragmentShader: /* glsl */ `
      uniform bool salju;
      varying float alpha;
      void main(){
        float a = 1. - smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(salju ? vec3(.89,.96,1.) : vec3(.95,.51,.21), a*alpha);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Points(geo, mat)
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return mesh
}

const waktuAir = { value: 0 }
const proyeksi = { value: new THREE.Matrix4() }
const petaCermin = { value: null as THREE.Texture | null }
const aktif = { value: false }
const lapis = 3

// Kamera kedua hanya melihat dekorasi, langit dan lampu. Permukaan pemantul,
// mobil, HUD dan efek tidak ikut dirender. Satu target dipakai lintas level.
export function buatCermin(scene: THREE.Scene, renderer: THREE.WebGLRenderer, langit: THREE.Mesh) {
  const kamera = new THREE.PerspectiveCamera()
  kamera.layers.set(lapis)
  const arah = new THREE.Vector3()
  const posisi = new THREE.Vector3()
  let target: THREE.WebGLRenderTarget | undefined
  let waktu = 0
  let terakhir = -1
  return (utama: THREE.Camera, delta: number, resolusi: number, bidang?: number) => {
    waktu += delta
    waktuAir.value = waktu
    aktif.value = bidang !== undefined && resolusi >= .85
    if (bidang === undefined || !aktif.value) {
      terakhir = -1
      return
    }
    if (waktu - terakhir < 1/32) return
    terakhir = waktu
    const w = resolusi > 1 ? 640 : 416
    if (!target) target = new THREE.WebGLRenderTarget(w, w/2, { type: THREE.HalfFloatType })
    target.setSize(w, w/2)
    utama.getWorldDirection(arah)
    kamera.position.copy(utama.position)
    kamera.position.y = 2 * bidang - utama.position.y
    arah.y *= -1
    kamera.up.set(0,1,0).applyQuaternion(utama.quaternion)
    kamera.up.y *= -1
    kamera.lookAt(arah.add(kamera.position))
    kamera.projectionMatrix.copy(utama.projectionMatrix)
    kamera.updateMatrixWorld()
    proyeksi.value.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse)
    posisi.copy(langit.position)
    langit.position.copy(kamera.position)
    const lama = renderer.getRenderTarget()
    const bayangan = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, kamera)
      petaCermin.value = target.texture
    } finally {
      renderer.setRenderTarget(lama)
      renderer.shadowMap.autoUpdate = bayangan
      langit.position.copy(posisi)
    }
  }
}

function pantulan(mat: THREE.MeshStandardMaterial, air: boolean, es: boolean) {
  const sebelumnya = mat.onBeforeCompile
  mat.customProgramCacheKey = () => air ? 'laguna' : es ? 'es' : 'neon'
  mat.onBeforeCompile = function(shader,renderer) {
    sebelumnya.call(this,shader,renderer)
    Object.assign(shader.uniforms, { waktuAir, proyeksi, petaCermin, aktif, noiseAir: { value: derau } })
    shader.vertexShader = 'uniform mat4 proyeksi; varying vec4 uvCermin; varying vec2 posisiAir;\n' +
      shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 dunia = modelMatrix * vec4(transformed,1.);
        uvCermin = proyeksi * dunia;
        posisiAir = dunia.xz;`)
    shader.fragmentShader = `
      uniform sampler2D petaCermin, noiseAir;
      uniform bool aktif;
      uniform float waktuAir;
      varying vec4 uvCermin;
      varying vec2 posisiAir;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 arus = vec2(.042,-.027) * ${air ? 'waktuAir' : '0.'};
      vec2 riak = texture2D(noiseAir,posisiAir * .106 + arus).rg - .5;
      riak += texture2D(noiseAir,posisiAir.yx * .18 - arus).gr - .5;
      ${air ? 'outgoingLight += vec3(.006,.116,.155) * (1. + riak.y * .78);' : ''}
      ${!air && !es ? `
        // Each ten road sections have a matching pair of overhead lights.
        float lamp = mod(vMapUv.x * 7. + 5.,10.) - 5.;
        float tepi = abs(vMapUv.y - .5);
        vec3 neon = mix(vec3(.92,.02,.25),vec3(.01,.52,1.),step(.5,vMapUv.y));
        outgoingLight += neon * .31 * pow(tepi * 2., 5.);
        outgoingLight += vec3(.085,.116,.18) * exp(-.24*lamp*lamp - 14.*pow(abs(tepi-.39),2.));
      ` : ''}
      if (aktif && uvCermin.w > 0.) {
        vec2 uv = uvCermin.xy / uvCermin.w * .5 + .5;
        uv += riak * ${air ? 'vec2(.025,.064)' : 'vec2(.005,.024)'};
        vec3 objek = texture2D(petaCermin,clamp(uv,.002,.998)).rgb;
        float sudut = 1. - max(dot(normal,normalize(vViewPosition)),0.);
        float f = (.14 + .56 * pow(sudut, 3.)) * ${air ? '.65' : es ? '.68' : '(.32 + genangan * .89)'};
        outgoingLight = mix(outgoingLight, objek, min(.76,f));
      }
      #include <opaque_fragment>`)
  }
}

export function bahanLevel(mesh: THREE.Mesh, peta: string) {
  const mat = mesh.material
  if (!(mat instanceof THREE.MeshStandardMaterial)) return
  if (mat.map) mat.map.anisotropy = 4
  if (/^(Structures|Light_Strips|Flumes|Palms|Snow_Pines|Glacier|Skyline|Neon_Sign|Cascade)/.test(mesh.name)) {
    mesh.layers.enable(lapis)
  }
  if (mat.alphaTest > 0 && mesh instanceof THREE.InstancedMesh) {
    // Both sides of a branch use the same upward-facing canopy normals.
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal *= faceDirection;')
    }
  }
  if (mesh.name === 'Sandstone') {
    mat.onBeforeCompile = shader => {
      shader.uniforms.strata = { value: derau }
      shader.vertexShader = 'varying vec3 rock;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n rock = position;')
      shader.fragmentShader = 'varying vec3 rock; uniform sampler2D strata;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec2 lapis = vec2(rock.x*.021+rock.z*.018, rock.y*.107);
          float bidang = texture2D(strata,lapis * vec2(1.,.16)).g;
          lapis.y += bidang*.38;
          vec2 pasir = texture2D(strata,lapis).rg;
          diffuseColor.rgb *= .53 + .46*pasir.g + .18*pasir.r + .31*bidang;`)
    }
  }
  if (mesh.name === 'Light_Strips') {
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
        `totalEmissiveRadiance += diffuseColor.rgb * ${peta === 'level4' ? '5.0' : '1.1'};`)
    }
    mat.customProgramCacheKey = () => 'reflektor-' + peta
    mesh.castShadow = false
  }
  if (mesh.name === 'Cascade') {
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { waktuAir, noiseAir: { value: derau } })
      shader.vertexShader = 'varying vec3 aliran;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n aliran = position;')
      shader.fragmentShader = 'varying vec3 aliran; uniform float waktuAir; uniform sampler2D noiseAir;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          float busa = texture2D(noiseAir,vec2(aliran.x*.63, aliran.y*.084 + waktuAir*.42)).g;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.96,1.,1.),smoothstep(.31,.68,busa));`)
    }
  }
  if (mesh.name === 'Lagoon' || (mesh.name === 'Main_Asphalt' && (peta === 'level3' || peta === 'level4'))) {
    mesh.castShadow = false
    pantulan(mat,mesh.name === 'Lagoon',peta === 'level3')
  }
}
