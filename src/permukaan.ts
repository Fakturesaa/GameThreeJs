import * as THREE from 'three'

// Kanal R berisi butiran halus, G berisi derau bertingkat yang berulang tanpa sambungan.
function buatDerau() {
  const n = 256
  const piksel = new Uint8Array(n * n * 4)
  let seed = 83
  for (let i = 0; i < piksel.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    piksel[i] = seed >>> 24
    piksel[i + 3] = 255
  }
  const sampel = (x: number, y: number, mask: number) => piksel[4 * ((y & mask) * n + (x & mask))]
  const halus = (t: number) => t * t * (3 - 2 * t)
  const campur = THREE.MathUtils.lerp
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let nilai = 0
    for (let skala = 32, bobot = .48; skala >= 1; skala /= 2, bobot *= .53) {
      const mask = n / skala - 1
      const i = Math.floor(x / skala), j = Math.floor(y / skala)
      const u = halus(x / skala - i), v = halus(y / skala - j)
      nilai += bobot * campur(
        campur(sampel(i, j, mask), sampel(i + 1, j, mask), u),
        campur(sampel(i, j + 1, mask), sampel(i + 1, j + 1, mask), u), v)
    }
    piksel[4 * (y * n + x) + 1] = Math.min(255, nilai)
  }
  const tekstur = new THREE.DataTexture(piksel, n, n)
  tekstur.wrapS = tekstur.wrapT = THREE.RepeatWrapping
  tekstur.magFilter = THREE.LinearFilter
  tekstur.minFilter = THREE.LinearMipmapLinearFilter
  tekstur.generateMipmaps = true
  tekstur.needsUpdate = true
  return tekstur
}

export const derau = buatDerau()
export const kebasahan = { value: 0 }
export const sorot = { value: new THREE.Vector4() }
export const kuatLampu = { value: 0 }

// Pakai koordinat dunia supaya lintasan tanpa UV juga mendapat detail berskala meter.
export function detailAspal(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.derauJalan = { value: derau }
    shader.uniforms.basah = kebasahan
    shader.uniforms.sorot = sorot
    shader.uniforms.kuatLampu = kuatLampu
    shader.vertexShader = 'varying vec2 jalan;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n jalan = (modelMatrix * vec4(position, 1.)).xz;')
    shader.fragmentShader = `varying vec2 jalan;
      uniform sampler2D derauJalan;
      uniform float basah;
      uniform vec4 sorot;
      uniform float kuatLampu;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 dekat = texture2D(derauJalan, jalan * .26).rg - .5;
      vec2 jauh = texture2D(derauJalan, jalan * .023).rg - .5;
      float genangan = basah * smoothstep(-.24, .13, jauh.g + dekat.g * .42);
      diffuseColor.rgb *= (1. + dekat.r * .52 + dekat.g * .21 + jauh.r * .19 + jauh.g * .36)
                        * (1. - genangan * .36);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(clamp(roughnessFactor * .88 + dekat.g * .14, .60, .95),
                            .18 + .09 * dekat.g, genangan);
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      if (kuatLampu > 0.) {
        vec2 selisih = jalan - sorot.xy;
        float maju = dot(selisih, sorot.zw);
        float samping = abs(dot(selisih, vec2(sorot.w, -sorot.z)));
        float lebar = .46 + max(maju, 0.) * .21;
        float pusat = abs(samping - .67 - .045 * maju) / lebar;
        float berkas = (1. - smoothstep(.14, 1.26, pusat)) * smoothstep(2., 5., maju)
                      * (1. - smoothstep(6., 37., maju));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.32, 1.38, 1.48) * berkas * kuatLampu;
      }
    `)
  }
  mat.customProgramCacheKey = () => 'aspal-v1'
}

// Bayangan kontak juga terlihat saat bayangan dinamis dimatikan.
const bidang = new THREE.PlaneGeometry(3.15, 5.85).rotateX(-Math.PI / 2)
export function bayanganKontak() {
  const mesh = new THREE.Mesh(bidang, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `varying vec2 posisi;
      void main() {
        posisi = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec2 posisi;
      void main() {
        vec2 p = posisi * posisi;
        float tepi = dot(p, p);
        float a = 1. - smoothstep(.07, .92, tepi);
        gl_FragColor = vec4(.001, .0015, .002, .78 * a);
      }`,
  }))
  mesh.name = 'KontakBan'
  mesh.position.y = .018
  mesh.renderOrder = 1
  return mesh
}
