import * as THREE from 'three'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

export const SkorShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    float acak(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      // Gabungkan antialias tepi, pemetaan warna HDR dan grading dalam satu pass.
      vec2 p = .5 / vec2(textureSize(tDiffuse, 0));
      vec3 pusat = texture2D(tDiffuse, vUv).rgb;
      vec3 a = texture2D(tDiffuse, vUv + p).rgb;
      vec3 b = texture2D(tDiffuse, vUv - p).rgb;
      vec3 c = texture2D(tDiffuse, vUv + vec2(p.x,-p.y)).rgb;
      vec3 d = texture2D(tDiffuse, vUv + vec2(-p.x,p.y)).rgb;
      vec3 rentang = max(max(a,b),max(c,d)) - min(min(a,b),min(c,d));
      float tepi = smoothstep(.08, .42, max(rentang.r,max(rentang.g,rentang.b)));
      gl_FragColor = vec4(mix(pusat, .25 * (a+b+c+d), tepi * .52), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 warna = gl_FragColor.rgb;

      // Saturasi dan kontras ringan agar cat mobil dan aspal lebih hidup.
      float luma = dot(warna, vec3(0.2126, 0.7152, 0.0722));
      warna = mix(vec3(luma), warna, 1.09);
      warna = (warna - 0.5) * 1.035 + 0.505;

      // Shadow agak dingin, highlight hangat: look game balap seluler.
      vec3 dingin = vec3(0.945, 0.975, 1.045);
      vec3 hangat = vec3(1.035, 1.0, 0.955);
      warna *= mix(dingin, hangat, smoothstep(0.28, 0.86, luma));

      // Vignette halus.
      vec2 arah = (vUv - 0.5) * vec2(1.0, 0.9);
      float v = smoothstep(0.34, 0.83, length(arah));
      warna *= 1.0 - v * 0.27;

      // Grain sangat tipis supaya tidak terlihat seperti render polos.
      warna += (acak(gl_FragCoord.xy) - 0.5) * 0.005;

      gl_FragColor = vec4(max(warna, 0.0), 1.0);
    }
  `,
}

export class BloomRingan extends UnrealBloomPass {
  override setSize(lebar: number, tinggi: number) {
    const skala = Math.min(.55, 960 / Math.max(lebar, tinggi))
    super.setSize(lebar * skala, tinggi * skala)
  }
}
