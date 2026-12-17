import * as THREE from 'three'

export function pasangBackfire(model: THREE.Group, lebar: number) {
  const peredam = model.getObjectByName('Banka001_Black004_0')
  const api = new THREE.Group()
  model.updateWorldMatrix(true, true)
  // Venturi menggabungkan detail knalpot ke bodi. Pakai tepi bawah bempar belakang.
  const kotak = new THREE.Box3().setFromObject(peredam ?? model)
  kotak.getCenter(api.position)
  if (!peredam) {
    api.position.x -= lebar * .27
    api.position.y = kotak.min.y + lebar * .15
  }
  api.position.z = kotak.max.z
  model.worldToLocal(api.position)
  // Model GLB menghadap +Z sebelum diputar ke arah depan game (-Z).
  api.rotation.x = -Math.PI / 2
  const ukuran = lebar / model.scale.x
  const bentuk = new THREE.LatheGeometry([
    new THREE.Vector2(.014, 0), new THREE.Vector2(.036, .035),
    new THREE.Vector2(.057, .11), new THREE.Vector2(.048, .21),
    new THREE.Vector2(.034, .29), new THREE.Vector2(.018, .37),
    new THREE.Vector2(0, .46),
  ], 16)
  const bahan = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { fase: { value: 0 } },
    vertexShader: `uniform float fase;
      varying float jarak;
      varying float riak;
      void main() {
        jarak = position.y / .46;
        riak = sin(uv.x * 37.699 + jarak * 13. - fase * 17.);
        vec3 p = position;
        p.xz *= 1. + .21 * riak * jarak;
        p.z += jarak * jarak * (.032 + .022 * sin(fase * 22.));
        p.y += .048 * riak * smoothstep(.2,.8,jarak) * (1. - jarak);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `uniform float fase;
      varying float jarak;
      varying float riak;
      void main() {
        float panas = clamp(jarak + .08 * riak, 0., 1.);
        vec3 warna = mix(vec3(.24,.48,1.),vec3(1.,.96,.69),smoothstep(.02,.24,panas));
        warna = mix(warna,vec3(1.,.22,.009),smoothstep(.27,.78,panas));
        gl_FragColor = vec4(warna,(1.-smoothstep(.56,1.,panas))*(1.-smoothstep(.78,1.,fase)));
        #include <colorspace_fragment>
      }`,
  })
  api.add(new THREE.Mesh(bentuk, bahan))
  api.visible = false
  model.add(api)
  let sisa = 0, jeda = 0, bebanLalu = 0, rpmLalu = 0, gigiLalu = 0
  let jedaLimiter = 0, limiterLalu = false
  let durasi = .24, kuat = 1
  return {
    reset() {
      api.visible = false
      sisa = jeda = bebanLalu = rpmLalu = gigiLalu = jedaLimiter = 0
      limiterLalu = false
    },
    update(dt: number, rpm: number, beban: number, gigi: number, limiter = false, potongBahanBakar = false) {
      jeda = Math.max(0, jeda - dt)
      sisa = Math.max(0, sisa - dt)
      const naik = gigiLalu > 0 && gigi > gigiLalu && rpmLalu > 4200
      const lepas = !limiterLalu && bebanLalu > .2 && beban <= .2 && rpmLalu > 3600
      let meletup = false
      if (limiter) {
        // RPM limiter: api backfire muncul berkala selama W + Spasi ditahan.
        jedaLimiter = Math.max(0, jedaLimiter - dt)
        if (potongBahanBakar && jeda === 0 && jedaLimiter === 0) {
          meletup = true
          kuat = THREE.MathUtils.clamp(rpm / 6400, .9, 1.35)
          durasi = .16 + .05 * kuat
          sisa = durasi
          jeda = .10
          jedaLimiter = .30 + Math.random() * .16
        }
      } else {
        jedaLimiter = 0
        if (limiterLalu) sisa = 0
        if (!limiterLalu && jeda === 0 && (naik || lepas)) {
          meletup = true
          kuat = THREE.MathUtils.clamp(rpmLalu / 6500, .72, 1.12)
          durasi = .22 + .06 * kuat
          sisa = durasi
          jeda = .42
        }
      }
      limiterLalu = limiter
      bebanLalu = beban
      rpmLalu = rpm
      gigiLalu = gigi
      api.visible = sisa > 0
      if (api.visible) {
        const fase = 1 - sisa / durasi
        bahan.uniforms.fase.value = fase
        const panjang = .55 + .60 * Math.exp(-((fase - .17) ** 2) / .024)
          + .38 * Math.exp(-((fase - .53) ** 2) / .012) - .34 * fase
        api.scale.setScalar(ukuran * kuat)
        api.scale.y *= panjang
      }
      return meletup
    },
  }
}
