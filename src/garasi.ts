import { PART, komponenMobil, HARGA_MOBIL, beliMobil, beliUpgrade, dompet, formatUang, type Komponen } from './ekonomi.ts'
import { parameter, kunciHandling, batasHandling, muatHandling, simpanHandling } from './handling.ts'
import * as THREE from 'three'
import { MODE_KAMERA, NAMA_KAMERA, type ModeKamera, type SpekGarasi } from './jenis.ts'
import { MOBIL, dataMobil, type IdMobil } from './katalogMobil.ts'
import { Garasi3D } from './garasi3d.ts'
import type { PresetKamera, StatusKamera } from './garasiKamera.ts'

const KUNCI = 'drift-arena-garasi'

export const SPEK_AWAL: SpekGarasi = {
  mobil: '180sx',
  nama: 'ARENA GT',
  cat: '#ffb42e',
  mesin: 'sport',
  transmisi: 'auto',
  ban: 'drift',
  tinggi: 0.35,
  kamera: 'kejar',
}

const CAT = ['#b50920', '#ffb42e', '#e23b3b', '#1f6feb', '#f4f4f4', '#111111', '#7d5cff', '#1fa971', '#ff7ac3']

const LABEL_MESIN: Record<SpekGarasi['mesin'], string> = { standar: 'Standar', sport: 'Sport', turbo: 'Turbo' }
const TOP_SPEED: Record<SpekGarasi['mesin'], number> = { standar: 160, sport: 180, turbo: 200 }
const LABEL_TRANSMISI: Record<SpekGarasi['transmisi'], string> = { auto: 'Otomatis', manual: 'Manual' }
const LABEL_BAN: Record<SpekGarasi['ban'], string> = { jalan: 'Jalan', semi: 'Semi-slick', drift: 'Drift' }
const LABEL_KAMERA: Record<ModeKamera, string> = NAMA_KAMERA

export function muatSpek(): SpekGarasi {
  try {
    const mentah = JSON.parse(localStorage.getItem(KUNCI) ?? 'null') as
      (Partial<Omit<SpekGarasi, 'kamera'>> & { kamera?: ModeKamera | 'bumper' }) | null
    if (!mentah) return { ...SPEK_AWAL }
    const kamera = mentah.kamera === 'bumper' ? 'interior' : mentah.kamera
    return {
      mobil: dataMobil(mentah.mobil).id,
      nama: typeof mentah.nama === 'string' ? mentah.nama.slice(0, 16) : SPEK_AWAL.nama,
      cat: /^#[0-9a-f]{6}$/i.test(mentah.cat ?? '') ? mentah.cat! : SPEK_AWAL.cat,
      mesin: ['standar', 'sport', 'turbo'].includes(mentah.mesin ?? '') ? mentah.mesin! : SPEK_AWAL.mesin,
      transmisi: mentah.transmisi === 'manual' ? 'manual' : 'auto',
      ban: ['jalan', 'semi', 'drift'].includes(mentah.ban ?? '') ? mentah.ban! : SPEK_AWAL.ban,
      kamera: kamera && MODE_KAMERA.includes(kamera) ? kamera : SPEK_AWAL.kamera,
      tinggi: Number.isFinite(mentah.tinggi) ? THREE.MathUtils.clamp(mentah.tinggi!, 0, 1) : SPEK_AWAL.tinggi,
    }
  } catch {
    return { ...SPEK_AWAL }
  }
}

export function simpanSpek(spek: SpekGarasi): void {
  try { localStorage.setItem(KUNCI, JSON.stringify(spek)) } catch { /* opsional */ }
}

const warnaVenturi = new WeakMap<THREE.MeshStandardMaterial, THREE.Color>()

function catVenturi(bahan: THREE.MeshStandardMaterial, warna: string): void {
  let cat = warnaVenturi.get(bahan)
  if (!cat) {
    const warnaCat = new THREE.Color()
    cat = warnaCat
    warnaVenturi.set(bahan, warnaCat)
    bahan.onBeforeCompile = shader => {
      shader.uniforms.catVenturi = { value: warnaCat }
      shader.fragmentShader = 'uniform vec3 catVenturi;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 atlas = diffuseColor.rgb;
        float biru = atlas.b - max(atlas.r, atlas.g);
        float maskCat = smoothstep(.015, .048, biru) * smoothstep(.009, .035, atlas.b);
        float nada = clamp(atlas.b / .105, .11, 2.5);
        diffuseColor.rgb = mix(atlas, catVenturi * nada, maskCat);
      `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .35, maskCat * .92);
      `).replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, .48, maskCat * .9);
      `)
    }
    bahan.customProgramCacheKey = () => 'venturi-blue-paint-mask'
    bahan.needsUpdate = true
  }
  cat.set(warna)
}

export function catBodi(akar: THREE.Object3D, warna: string): THREE.MeshStandardMaterial[] {
  const hasil: THREE.MeshStandardMaterial[] = []
  akar.traverse((objek) => {
    const mesh = objek as THREE.Mesh
    if (!mesh.isMesh) return
    if (/tire|wheel|rim|glass|light|lamp|brake|caliper|disc|disk|bolt/i.test(mesh.name)) return
    const daftar = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const bahan of daftar) {
      if (!(bahan instanceof THREE.MeshStandardMaterial)) continue
      if (mesh.name === 'Venturi_Body' && bahan.name === 'Venturi_BakedExterior') {
        // Ban memakai atlas yang sama, jadi siapkan material cat khusus mesh bodi.
        const materialCat = warnaVenturi.has(bahan) ? bahan : bahan.clone()
        mesh.material = materialCat
        catVenturi(materialCat, warna)
        continue
      }
      // The Venturi has explicit paint slots; leave rubber, trim and lamps intact.
      if (bahan.name.startsWith('Venturi_') && bahan.name !== 'Venturi_Paint') continue
      if (/tire|glass|window|salon|light|lamp|brake|chrome/i.test(bahan.name)) continue
      if (bahan.transparent && bahan.opacity < 0.85) continue
      if (bahan.metalness > 0.82 && bahan.roughness < 0.28) continue
      hasil.push(bahan)
    }
  })
  const warnaTiga = new THREE.Color(warna)
  for (const bahan of hasil) bahan.color.copy(warnaTiga)
  return hasil
}

export interface OpsiGarasi {
  /** Renderer utama game; dipakai bersama oleh garasi 3D. */
  renderer?: THREE.WebGLRenderer
}

export interface PengendaliGarasi {
  buka: () => void
  tutup: () => void
  spek: () => SpekGarasi
  terapkanTampilan: (el: HTMLElement) => void
  /** Render garasi 3D jika sedang terbuka & siap. `true` = frame sudah digambar. */
  render: (dt: number) => boolean
}

export function pasangGarasi(
  jangkar: HTMLElement,
  onUbah: (spek: SpekGarasi) => void,
  opsi: OpsiGarasi = {},
): PengendaliGarasi {
  dompet() // Migrasikan mobil aktif sebelum pembelian pertama.
  let spek = muatSpek()
  const profil = new Map<IdMobil, SpekGarasi>()
  function muatProfil(): void {
    profil.clear()
    for (const item of MOBIL) {
      try {
        const raw = JSON.parse(localStorage.getItem(`${KUNCI}-${item.id}`) ?? 'null') as
          (Partial<Omit<SpekGarasi, 'kamera'>> & { kamera?: ModeKamera | 'bumper' }) | null
        const kamera = raw?.kamera === 'bumper' ? 'interior' : raw?.kamera
        if (raw && /^#[0-9a-f]{6}$/i.test(raw.cat ?? '') && ['standar', 'sport', 'turbo'].includes(raw.mesin ?? '')
          && ['jalan', 'semi', 'drift'].includes(raw.ban ?? '') && ['auto', 'manual'].includes(raw.transmisi ?? '')
          && kamera && MODE_KAMERA.includes(kamera)
          && Number.isFinite(raw.tinggi)) {
          profil.set(item.id, {
            nama: spek.nama,
            cat: raw.cat!, mesin: raw.mesin!, transmisi: raw.transmisi!, ban: raw.ban!,
            kamera, mobil: item.id,
            tinggi: THREE.MathUtils.clamp(raw.tinggi!, 0, 1),
          })
        }
      } catch { /* Invalid saved profiles use the catalog preset. */ }
    }
    profil.set(spek.mobil, { ...spek })
  }
  muatProfil()

  /* --------------------------------- Markup -------------------------------- */
  const panel = document.createElement('section')
  panel.id = 'panel-garasi'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-label', 'Garasi dan kustomisasi')
  panel.hidden = true
  panel.innerHTML = `
    <div class="g3d-viewport" id="garasi-viewport" aria-label="Pratinjau 3D mobil. Geser untuk memutar, cubit atau scroll untuk zoom."></div>
    <div class="g3d-hud">
      <header class="g3d-atas">
        <div class="g3d-identitas">
          <span class="g3d-eyebrow">GARASI / KOLEKSI</span>
          <span id="saldo-garasi" aria-live="polite"></span>
          <strong id="mobil-aktif" aria-live="polite"></strong>
        </div>
        <div class="g3d-kamera" role="group" aria-label="Sudut pandang kamera">
          <button type="button" data-preset="tiga-suku" aria-pressed="true">3/4 Depan</button>
          <button type="button" data-preset="depan" aria-pressed="false">Depan</button>
          <button type="button" data-preset="samping" aria-pressed="false">Samping</button>
          <button type="button" data-preset="belakang" aria-pressed="false">Belakang</button>
          <button type="button" data-preset="atas" aria-pressed="false">Atas</button>
          <button type="button" id="garasi-putar" class="g3d-putar" aria-pressed="true" aria-label="Putar otomatis" title="Putar otomatis">&#8635;</button>
        </div>
      </header>

      <aside class="g3d-info" aria-label="Informasi mobil">
        <span class="g3d-kategori" id="g3d-kategori"></span>
        <h2 id="g3d-nama"></h2>
        <p class="g3d-ringkasan" id="g3d-ringkasan"></p>
        <ul class="g3d-kelebihan" id="g3d-kelebihan"></ul>
        <dl class="g3d-spek" id="g3d-spek"></dl>
      </aside>

      <div class="g3d-bawah">
        <div class="g3d-nav" role="group" aria-label="Ganti mobil">
          <button type="button" id="mobil-sebelum" class="g3d-panah" aria-label="Mobil sebelumnya">&#8592;</button>
          <div class="g3d-titik" id="g3d-titik" aria-hidden="true"></div>
          <button type="button" id="mobil-sesudah" class="g3d-panah" aria-label="Mobil berikutnya">&#8594;</button>
        </div>
        <p class="g3d-petunjuk">Geser untuk memutar &middot; Scroll / cubit untuk zoom &middot; Dobel klik untuk reset</p>
      </div>

      <div class="g3d-aksi">
        <button type="submit" form="form-garasi" class="g3d-gunakan" id="garasi-gunakan"><span>GUNAKAN MOBIL</span></button>
        <div class="g3d-aksi-baris">
          <button type="button" class="g3d-sekunder" id="garasi-setelan" aria-expanded="false" aria-controls="form-garasi">SETELAN &amp; UPGRADE</button>
          <button type="button" class="g3d-sekunder g3d-tutup" id="garasi-tutup">KEMBALI</button>
        </div>
      </div>

      <form class="g3d-laci" id="form-garasi" aria-label="Setelan mobil" hidden>
        <div class="g3d-laci-kepala">
          <div><small>SETELAN MOBIL</small><strong id="judul-setelan">Kustomisasi</strong></div>
          <button type="button" class="g3d-laci-tutup" id="garasi-laci-tutup" aria-label="Tutup setelan">&#10005;</button>
        </div>
        <nav class="setup-nav" aria-label="Bagian setelan">
          <button type="button" data-bagian="handling" aria-pressed="true">Handling Setup</button>
          <button type="button" data-bagian="mobil" aria-pressed="false">Mobil &amp; tampilan</button>
        </nav>
        <div class="g3d-laci-isi" id="setup-mobil" hidden>
          <section class="g3d-upgrade" aria-label="Upgrade performa">
            <header><strong>Pilih komponen</strong><small id="saldo-upgrade" aria-live="polite"></small></header>
            <div class="bengkel-rak" role="group" aria-label="Komponen upgrade">
              ${komponenMobil.map(k => `<button type="button" data-part="${k}"><b>${PART[k].nama}</b><span class="bengkel-tingkat" aria-hidden="true">${'<i></i>'.repeat(PART[k].biaya.length)}</span></button>`).join('')}
            </div>
            <div class="bengkel-detail">
              <small id="bengkel-tahap"></small><strong id="bengkel-stat"></strong>
              <div id="bengkel-nilai"></div>
              <button type="button" id="bengkel-beli"></button>
              <small id="bengkel-status" role="status"></small>
            </div>
          </section>
          <label class="g3d-medan">Nama pembalap<input id="garasi-nama" maxlength="16" autocomplete="off" /></label>

          <fieldset class="g3d-warna"><legend>Warna cat</legend><div class="garasi-cat" id="garasi-cat"></div></fieldset>

          <div class="g3d-grid">
            <label class="g3d-medan">Mesin
              <select id="garasi-mesin">
                <option value="standar">Standar · 160 km/j</option>
                <option value="sport">Sport · 180 km/j</option>
                <option value="turbo">Turbo · 200 km/j</option>
              </select>
            </label>
            <label class="g3d-medan">Transmisi
              <select id="garasi-transmisi">
                <option value="auto">Otomatis</option>
                <option value="manual">Manual · Q / E</option>
              </select>
            </label>
            <label class="g3d-medan">Ban
              <select id="garasi-ban">
                <option value="jalan">Jalan · paling stabil</option>
                <option value="semi">Semi-slick · grip menengah</option>
                <option value="drift">Drift · mudah selip</option>
              </select>
            </label>
            <label class="g3d-medan">Kamera awal
              <select id="garasi-kamera">
                ${MODE_KAMERA.map(mode => `<option value="${mode}">${NAMA_KAMERA[mode]}</option>`).join('')}
              </select>
            </label>
          </div>

          <label class="g3d-medan g3d-geser">Tinggi kaki-kaki<output id="garasi-tinggi-nilai">35%</output><input id="garasi-tinggi" type="range" min="0" max="1" step="0.05" /></label>
          <p class="g3d-catatan">Simpan perubahan mobil dengan <b>Gunakan Mobil</b>.</p>
        </div>
        <div class="g3d-laci-isi" id="setup-handling">
            ${([
              ['Tenaga & pengereman', ['acceleration','gear','brake','handbrake']],
              ['Kemudi & grip', ['steering','front','rear','assist','lock']],
              ['Suspensi', ['suspension','height']],
            ] as const).map(([judul, keys]) => `<fieldset class="setup-grup"><legend>${judul}</legend><div class="handling-slider">${keys.map(key => {
              const [label, min, max, awal, unit] = parameter[key]
              return `<label class="g3d-medan g3d-geser">${label}<output for="tune-${key}">${awal}${unit}</output><input id="tune-${key}" type="range" min="${min}" max="${max}" value="${awal}" /></label>`
            }).join('')}</div></fieldset>`).join('')}
        </div>
        <footer id="setup-aksi"><div class="handling-actions"><button type="button" class="g3d-sekunder" id="handling-apply">Apply</button>
            <button type="button" class="g3d-sekunder" id="handling-reset">Reset to Default</button></div>
            <small role="status" id="handling-status"></small>
        </footer>
      </form>

      <div class="g3d-muat" id="garasi-muat" role="status">
        <div class="g3d-muat-kartu">
          <span class="g3d-muat-putar" aria-hidden="true"></span>
          <strong id="garasi-muat-judul">MENYIAPKAN GARASI 3D</strong>
          <small id="garasi-muat-teks">Memuat ruang bengkel&hellip;</small>
        </div>
      </div>
    </div>`
  document.body.appendChild(panel)

  const q = <T extends HTMLElement>(sel: string): T => panel.querySelector<T>(sel)!
  const viewport = q<HTMLDivElement>('#garasi-viewport')
  const nama = q<HTMLInputElement>('#garasi-nama')
  const mesin = q<HTMLSelectElement>('#garasi-mesin')
  const transmisi = q<HTMLSelectElement>('#garasi-transmisi')
  const ban = q<HTMLSelectElement>('#garasi-ban')
  const tinggi = q<HTMLInputElement>('#garasi-tinggi')
  const kamera = q<HTMLSelectElement>('#garasi-kamera')
  const kotakCat = q<HTMLDivElement>('#garasi-cat')
  const form = q<HTMLFormElement>('#form-garasi')
  const laci = form
  const tombolSetelan = q<HTMLButtonElement>('#garasi-setelan')
  const tombolTutupLaci = q<HTMLButtonElement>('#garasi-laci-tutup')
  const tombolPutar = q<HTMLButtonElement>('#garasi-putar')
  const muatOverlay = q<HTMLDivElement>('#garasi-muat')
  const muatJudul = q<HTMLElement>('#garasi-muat-judul')
  const muatTeks = q<HTMLElement>('#garasi-muat-teks')
  const elNama = q<HTMLElement>('#g3d-nama')
  const elKategori = q<HTMLElement>('#g3d-kategori')
  const elRingkasan = q<HTMLElement>('#g3d-ringkasan')
  const elKelebihan = q<HTMLUListElement>('#g3d-kelebihan')
  const elSpek = q<HTMLDListElement>('#g3d-spek')
  const elTitik = q<HTMLDivElement>('#g3d-titik')
  const elTinggiNilai = q<HTMLOutputElement>('#garasi-tinggi-nilai')
  const elMobilAktif = q<HTMLElement>('#mobil-aktif')
  let pilihan: Komponen = 'mesin'
  let membeli = false
  const beli = q<HTMLButtonElement>('#bengkel-beli')
  const statusBengkel = q<HTMLElement>('#bengkel-status')

  /* ------------------------------- Render info ------------------------------ */
  function perbaruiInfo(): void {
    const item = dataMobil(spek.mobil)
    const data = dompet()
    const upgrade = data.koleksi[item.id]
    const saldo = formatUang(data.uang) + '  /  ' + data.bintang + ' bintang'
    q('#saldo-garasi').textContent = saldo
    q('#saldo-upgrade').textContent = formatUang(data.uang)
    const gunakan = q<HTMLButtonElement>('#garasi-gunakan')
    gunakan.disabled = !upgrade && data.uang < HARGA_MOBIL[item.id]
    gunakan.querySelector('span')!.textContent = upgrade ? 'GUNAKAN MOBIL' : 'BELI MOBIL · ' + formatUang(HARGA_MOBIL[item.id])
    for (const k of komponenMobil) {
      const tombol = q<HTMLButtonElement>(`[data-part="${k}"]`)
      const tingkat = upgrade?.[k] ?? 0
      tombol.setAttribute('aria-pressed', String(k === pilihan))
      tombol.setAttribute('aria-label', `${PART[k].nama}, tingkat ${tingkat} dari ${PART[k].biaya.length}`)
      tombol.querySelectorAll('i').forEach((bar, i) => bar.classList.toggle('terisi', i < tingkat))
    }
    const part = PART[pilihan]
    const tingkat = upgrade?.[pilihan] ?? 0
    const harga = part.biaya[tingkat]
    const nilai = (lv: number) => pilihan === 'mesin' ? (TOP_SPEED[spek.mesin] + lv * part.bonus) + part.unit : '+' + lv * part.bonus + part.unit
    q('#bengkel-tahap').textContent = part.nama + ' · Tingkat ' + tingkat + '/' + part.biaya.length
    q('#bengkel-stat').textContent = part.stat
    q('#bengkel-nilai').textContent = harga === undefined ? nilai(tingkat) : nilai(tingkat) + ' → ' + nilai(tingkat + 1)
    beli.dataset.tingkat = String(tingkat)
    beli.disabled = membeli || !upgrade || harga === undefined || harga > data.uang
    beli.textContent = !upgrade ? 'Beli mobil ini dahulu' : harga === undefined ? 'Tingkat maksimum' : 'Pasang · ' + formatUang(harga)
    beli.title = harga > data.uang ? 'Kurang ' + formatUang(harga - data.uang) : ''
    elKategori.textContent = item.kategori
    elNama.textContent = item.nama
    q('#judul-setelan').textContent = item.nama
    elRingkasan.textContent = item.ringkasan
    elKelebihan.replaceChildren(...item.kelebihan.map((teks) => {
      const li = document.createElement('li')
      li.textContent = teks
      return li
    }))
    const baris: Array<[string, string]> = [
      ['Mesin', `${LABEL_MESIN[spek.mesin]} · ${TOP_SPEED[spek.mesin] + PART.mesin.bonus * (upgrade?.mesin ?? 0)} km/j`],
      ['Transmisi', LABEL_TRANSMISI[spek.transmisi]],
      ['Ban', LABEL_BAN[spek.ban] + ' · +' + (PART.ban.bonus * (upgrade?.ban ?? 0)) + '% grip'],
      ['Kaki-kaki', `${Math.round(spek.tinggi * 100)}%`],
      ['Kamera', LABEL_KAMERA[spek.kamera]],
    ]
    elSpek.replaceChildren(...baris.map(([label, nilai]) => {
      const wadah = document.createElement('div')
      const dt = document.createElement('dt')
      const dd = document.createElement('dd')
      dt.textContent = label
      dd.textContent = nilai
      wadah.append(dt, dd)
      return wadah
    }))
    elTinggiNilai.textContent = `${Math.round(spek.tinggi * 100)}%`
    elMobilAktif.textContent = upgrade ? 'Dimiliki · ' + item.nama : data.uang < HARGA_MOBIL[item.id]
      ? 'Kurang ' + formatUang(HARGA_MOBIL[item.id] - data.uang)
      : 'Tersedia untuk dibeli'
    elTitik.replaceChildren(...MOBIL.map((m) => {
      const titik = document.createElement('span')
      titik.classList.toggle('aktif', m.id === spek.mobil)
      return titik
    }))
  }

  function gambarCat(): void {
    kotakCat.replaceChildren()
    for (const warna of CAT) {
      const tombol = document.createElement('button')
      tombol.type = 'button'
      tombol.className = 'swatch'
      tombol.style.background = warna
      tombol.setAttribute('aria-label', 'Cat ' + warna)
      tombol.setAttribute('aria-pressed', String(warna === spek.cat))
      tombol.classList.toggle('aktif', warna === spek.cat)
      tombol.addEventListener('click', () => {
        spek = { ...spek, cat: warna }
        gambarCat()
        garasi3d?.perbaruiWarna(warna)
        if (dompet().koleksi[spek.mobil]) onUbah(spek)
      })
      kotakCat.appendChild(tombol)
    }
  }

  const statusHandling = q<HTMLElement>('#handling-status')
  function isiHandling(nilai = muatHandling(spek.mobil)) {
    for (const key of kunciHandling) {
      q<HTMLInputElement>('#tune-' + key).value = String(nilai[key])
      q<HTMLOutputElement>(`output[for="tune-${key}"]`).value = nilai[key] + parameter[key][4]
    }
    statusHandling.textContent = ''
  }
  for (const key of kunciHandling) {
    const slider = q<HTMLInputElement>('#tune-' + key)
    slider.addEventListener('input', () => {
      q<HTMLOutputElement>(`output[for="tune-${key}"]`).value = slider.value + parameter[key][4]
      statusHandling.textContent = 'Tekan Apply untuk menerapkan.'
    })
  }
  q('#handling-reset').addEventListener('click', () => {
    isiHandling(batasHandling(null))
    statusHandling.textContent = 'Nilai default siap. Tekan Apply untuk menerapkan.'
  })
  q('#handling-apply').addEventListener('click', () => {
    const nilai = batasHandling(null)
    for (const key of kunciHandling) nilai[key] = q<HTMLInputElement>('#tune-' + key).valueAsNumber
    const tersimpan = simpanHandling(spek.mobil, nilai)
    onUbah(spek)
    statusHandling.textContent = tersimpan ? 'Setup tersimpan untuk ' + dataMobil(spek.mobil).nama : 'Setup aktif untuk sesi ini.'
  })
  function isiForm(): void {
    isiHandling()
    nama.value = spek.nama
    mesin.value = spek.mesin
    transmisi.value = spek.transmisi
    ban.value = spek.ban
    tinggi.value = String(spek.tinggi)
    kamera.value = spek.kamera
    gambarCat()
    perbaruiInfo()
  }

  function bacaForm(): SpekGarasi {
    spek = {
      mobil: spek.mobil,
      nama: nama.value.trim().slice(0, 16) || 'ARENA GT',
      cat: spek.cat,
      mesin: mesin.value as SpekGarasi['mesin'],
      transmisi: transmisi.value as SpekGarasi['transmisi'],
      ban: ban.value as SpekGarasi['ban'],
      tinggi: Number(tinggi.value),
      kamera: kamera.value as ModeKamera,
    }
    return spek
  }

  /* --------------------------------- Garasi 3D ------------------------------- */
  let garasi3d: Garasi3D | null = null
  let siapMenunggu: Promise<void> | null = null
  let mobilTampil: IdMobil | null = null
  let arahTertunda: -1 | 0 | 1 = 0

  function terapkanStatusKamera(status: StatusKamera): void {
    for (const tombol of panel.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
      const aktif = tombol.dataset.preset === status.preset
      tombol.classList.toggle('aktif', aktif)
      tombol.setAttribute('aria-pressed', String(aktif))
    }
    tombolPutar.classList.toggle('aktif', status.auto)
    tombolPutar.setAttribute('aria-pressed', String(status.auto))
  }

  function siapkanTampilan3d(): void {
    if (!garasi3d?.siap) return
    const status = garasi3d.statusKamera
    if (status) terapkanStatusKamera(status)
    if (mobilTampil === spek.mobil) {
      garasi3d.perbaruiSpek(spek)
      return
    }
    if (garasi3d.tampilkanMobil(spek, arahTertunda)) {
      mobilTampil = spek.mobil
      arahTertunda = 0
    }
  }

  function tampilkan3d(arah: -1 | 0 | 1): void {
    if (!garasi3d?.siap) {
      arahTertunda = arah
      return
    }
    if (garasi3d.tampilkanMobil(spek, arah)) {
      mobilTampil = spek.mobil
      arahTertunda = 0
    }
  }

  function selesaikanMuat(): void {
    panel.classList.add('dimuat')
    muatOverlay.hidden = true
  }

  function pastikan3d(): void {
    if (!opsi.renderer) {
      panel.classList.add('tanpa-3d', 'dimuat')
      muatOverlay.hidden = true
      return
    }
    if (!garasi3d) {
      garasi3d = new Garasi3D({
        renderer: opsi.renderer,
        wadah: viewport,
        onProgres: (selesai, total) => {
          muatTeks.textContent = `Memuat kendaraan ${selesai}/${total}…`
        },
        onKamera: terapkanStatusKamera,
      })
    }
    if (garasi3d.siap) {
      selesaikanMuat()
      siapkanTampilan3d()
      return
    }
    if (siapMenunggu) return
    panel.classList.remove('gagal-muat', 'dimuat')
    muatJudul.textContent = 'MENYIAPKAN GARASI 3D'
    muatTeks.textContent = 'Memuat ruang bengkel…'
    muatOverlay.hidden = false
    siapMenunggu = garasi3d.muat().then(() => {
      siapMenunggu = null
      selesaikanMuat()
      siapkanTampilan3d()
    }).catch((galat: unknown) => {
      siapMenunggu = null
      panel.classList.add('gagal-muat')
      muatJudul.textContent = 'GAGAL MENYIAPKAN GARASI 3D'
      muatTeks.textContent = (galat instanceof Error ? galat.message : String(galat)) + ' — tutup lalu coba lagi.'
      console.error('Garasi 3D gagal dimuat:', galat)
    })
  }

  /* -------------------------------- Interaksi ------------------------------- */
  for (const tombol of panel.querySelectorAll<HTMLButtonElement>('[data-bagian]')) {
    tombol.addEventListener('click', () => {
      const handling = tombol.dataset.bagian === 'handling'
      q('#setup-handling').hidden = !handling
      q('#setup-aksi').hidden = !handling
      q('#setup-mobil').hidden = handling
      for (const item of panel.querySelectorAll('[data-bagian]')) item.setAttribute('aria-pressed', String(item === tombol))
    })
  }
  function aturLaci(buka: boolean): void {
    statusBengkel.textContent = ''
    laci.hidden = !buka
    tombolSetelan.setAttribute('aria-expanded', String(buka))
    panel.classList.toggle('laci-terbuka', buka)
  }
  tombolSetelan.addEventListener('click', () => aturLaci(Boolean(laci.hidden)))
  tombolTutupLaci.addEventListener('click', () => {
    aturLaci(false)
    tombolSetelan.focus()
  })

  for (const tombol of panel.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
    tombol.addEventListener('click', () => {
      if (!garasi3d?.siap) return
      garasi3d.aturPreset(tombol.dataset.preset as PresetKamera)
    })
  }
  tombolPutar.addEventListener('click', () => {
    if (!garasi3d?.siap) return
    garasi3d.setAutoRotate(!garasi3d.autoRotate)
  })

  function gantiMobil(arah: -1 | 1): void {
    statusBengkel.textContent = ''
    profil.set(spek.mobil, { ...bacaForm() })
    const indeks = MOBIL.findIndex((m) => m.id === spek.mobil)
    const item = MOBIL[(indeks + arah + MOBIL.length) % MOBIL.length]
    spek = {
      ...(profil.get(item.id) ?? { ...SPEK_AWAL, mobil: item.id, cat: item.warna, mesin: item.mesin, ban: item.ban }),
      nama: spek.nama,
      kamera: spek.kamera,
    }
    isiForm()
    tampilkan3d(arah)
    if (dompet().koleksi[spek.mobil]) onUbah(spek)
  }
  q<HTMLButtonElement>('#mobil-sebelum').addEventListener('click', () => gantiMobil(-1))
  q<HTMLButtonElement>('#mobil-sesudah').addEventListener('click', () => gantiMobil(1))

  for (const el of [mesin, transmisi, ban, tinggi, kamera, nama]) {
    el.addEventListener('input', () => {
      const baru = bacaForm()
      if (el !== nama) perbaruiInfo()
      garasi3d?.perbaruiSpek(baru)
      if (dompet().koleksi[baru.mobil]) onUbah(baru)
    })
  }

  for (const k of komponenMobil) {
    q(`[data-part="${k}"]`).addEventListener('click', () => {
      pilihan = k
      statusBengkel.textContent = ''
      perbaruiInfo()
    })
  }
  beli.addEventListener('click', async () => {
    if (beli.disabled) return
    const id = spek.mobil
    const k = pilihan
    const tingkat = Number(beli.dataset.tingkat)
    membeli = beli.disabled = true
    try {
      const berhasil = await beliUpgrade(id, k, tingkat)
      if (id === spek.mobil && berhasil) onUbah(spek)
      if (id === spek.mobil && k === pilihan) statusBengkel.textContent = berhasil
        ? `${PART[k].nama} tingkat ${tingkat + 1} terpasang.` : 'Pembelian gagal. Periksa saldo dan tingkat komponen.'
    } finally {
      membeli = false
      perbaruiInfo()
    }
  })

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!dompet().koleksi[spek.mobil]) {
      q<HTMLButtonElement>('#garasi-gunakan').disabled = true
      await beliMobil(spek.mobil)
      perbaruiInfo()
      return
    }
    simpanSpek(bacaForm())
    profil.set(spek.mobil, { ...spek })
    try {
      for (const [id, nilai] of profil) localStorage.setItem(`${KUNCI}-${id}`, JSON.stringify(nilai))
    } catch { /* Optional storage. */ }
    garasi3d?.perbaruiSpek(spek)
    onUbah(spek)
    tutupPanel()
  })

  function tutupPanel(): void {
    if (panel.hidden) return
    panel.hidden = true
    document.body.classList.remove('garasi-terbuka')
    aturLaci(false)
  }

  q<HTMLButtonElement>('#garasi-tutup').addEventListener('click', () => {
    spek = muatSpek()
    muatProfil()
    isiForm()
    garasi3d?.perbaruiSpek(spek)
    if (mobilTampil !== spek.mobil) {
      arahTertunda = 0
      if (garasi3d?.siap) {
        if (garasi3d.tampilkanMobil(spek, 0)) {
          mobilTampil = spek.mobil
          arahTertunda = 0
        }
      }
    }
    onUbah(spek)
    tutupPanel()
  })

  function buka(): void {
    isiForm()
    aturLaci(false)
    panel.hidden = false
    document.body.classList.add('garasi-terbuka')
    pastikan3d()
    if (garasi3d?.siap) {
      const status = garasi3d.statusKamera
      if (status) terapkanStatusKamera(status)
    }
  }

  const tombol = document.createElement('button')
  tombol.type = 'button'
  tombol.id = 'buka-garasi'
  tombol.className = 'menu-settings'
  tombol.setAttribute('aria-haspopup', 'dialog')
  tombol.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 8 10-5 10 5v13H2ZM5 21V10h14v11M5 14h14M5 17.5h14"/></svg>Garasi'
  jangkar.prepend(tombol)
  tombol.addEventListener('click', buka)
  isiForm()

  return {
    buka,
    tutup: tutupPanel,
    spek: () => dompet().koleksi[spek.mobil] ? spek : muatSpek(),
    terapkanTampilan: (el) => {
      const judul = el.querySelector('b')
      const spec = el.querySelector('.car-spec')
      if (judul) judul.textContent = dataMobil(spek.mobil).nama
      if (spec) {
        const mesinLabel = spek.mesin === 'turbo' ? 'TURBO' : spek.mesin === 'sport' ? 'SPORT' : 'STD'
        spec.innerHTML = `${mesinLabel} <b>·</b> ${spek.transmisi === 'manual' ? 'MANUAL' : 'AUTO'} <b>·</b> ${spek.ban.toUpperCase()}`
      }
    },
    render: (dt) => {
      if (panel.hidden || !garasi3d?.siap) return false
      garasi3d.render(dt)
      return true
    },
  }
}
