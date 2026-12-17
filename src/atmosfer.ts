import * as THREE from 'three'

export const WAKTU = {
  pagi:  { atas: 0x609ed8, ufuk: 0xffd6ac, sinar: 0xffd4ae, arah: [ .85,.42,-.3], kuat: 2.1,  pantulan: .75 },
  siang: { atas: 0x2470cc, ufuk: 0xd4e4f4, sinar: 0xffe8c8, arah: [ .55,.85,.35], kuat: 2.75, pantulan: .95 },
  sore:  { atas: 0x585388, ufuk: 0xff9456, sinar: 0xffab69, arah: [-.85,.32,.35], kuat: 2.2,  pantulan: .58 },
  malam: { atas: 0x060d25, ufuk: 0x35476c, sinar: 0xabc9ff, arah: [-.52,.75,-.4], kuat: .92,  pantulan: .24 },
}
export const CUACA = {
  cerah:   { awan: 0,   dekat: 300, jauh: 1700 },
  mendung: { awan: .68, dekat: 140, jauh: 850 },
  hujan:   { awan: .92, dekat: 55,  jauh: 440 },
}
export type Waktu = keyof typeof WAKTU
export type Cuaca = keyof typeof CUACA

// Satu draw call. Posisi dasar tetap di GPU, hanya waktu yang berubah tiap frame.
export function buatHujan() {
  const posisi = new Float32Array(1800 * 6)
  for (let i = 0; i < posisi.length; i += 6) {
    for (let j = 0; j < 3; j++) posisi[i+j] = posisi[i+j+3] = Math.random() * 24
  }
  const geometri = new THREE.BufferGeometry()
  geometri.setAttribute('position', new THREE.BufferAttribute(posisi, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { detik: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float detik;
      varying float alpha;
      void main() {
        vec3 jatuh = vec3(1.5, -18., 0.);
        vec3 p = mod(position + jatuh * detik - cameraPosition + 12., 24.) - 12.;
        float ujung = float(gl_VertexID % 2);
        float jarak = length(p);
        alpha = (.06 + .26 * ujung) * smoothstep(1.2, 2., jarak) * (1. - smoothstep(5., 12., jarak));
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + p + jatuh * ujung * .023, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float alpha;
      void main() {
        gl_FragColor = vec4(.56, .72, .9, alpha);
        #include <colorspace_fragment>
      }`,
  })
  const hujan = new THREE.LineSegments(geometri, material)
  hujan.name = 'Hujan'
  hujan.frustumCulled = false
  hujan.renderOrder = 5
  return hujan
}
