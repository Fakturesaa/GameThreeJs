import * as THREE from 'three'
import { MODE_KAMERA, NAMA_KAMERA, type ModeKamera, type SpekGarasi } from './jenis.ts'

const KUNCI = 'drift-arena-garasi'

export const SPEK_AWAL: SpekGarasi = {
  nama: 'ARENA GT',
  cat: '#ffb42e',
  mesin: 'sport',
  transmisi: 'auto',
  ban: 'drift',
  sayap: 0.65,
  tinggi: 0.35,
  kamera: 'kejar',
}

const CAT = ['#ffb42e', '#e23b3b', '#1f6feb', '#f4f4f4', '#111111', '#7d5cff', '#1fa971', '#ff7ac3']

export function muatSpek(): SpekGarasi {
  try {
    const mentah = JSON.parse(localStorage.getItem(KUNCI) ?? 'null') as
      (Partial<Omit<SpekGarasi, 'kamera'>> & { kamera?: ModeKamera | 'bumper' }) | null
    if (!mentah) return { ...SPEK_AWAL }
    const kamera = mentah.kamera === 'bumper' ? 'interior' : mentah.kamera
    return {
      nama: typeof mentah.nama === 'string' ? mentah.nama.slice(0, 16) : SPEK_AWAL.nama,
      cat: /^#[0-9a-f]{6}$/i.test(mentah.cat ?? '') ? mentah.cat! : SPEK_AWAL.cat,
      mesin: ['standar', 'sport', 'turbo'].includes(mentah.mesin ?? '') ? mentah.mesin! : SPEK_AWAL.mesin,
      transmisi: mentah.transmisi === 'manual' ? 'manual' : 'auto',
      ban: ['jalan', 'semi', 'drift'].includes(mentah.ban ?? '') ? mentah.ban! : SPEK_AWAL.ban,
      kamera: kamera && MODE_KAMERA.includes(kamera) ? kamera : SPEK_AWAL.kamera,
      sayap: Number.isFinite(mentah.sayap) ? THREE.MathUtils.clamp(mentah.sayap!, 0, 1) : SPEK_AWAL.sayap,
      tinggi: Number.isFinite(mentah.tinggi) ? THREE.MathUtils.clamp(mentah.tinggi!, 0, 1) : SPEK_AWAL.tinggi,
    }
  } catch {
    return { ...SPEK_AWAL }
  }
}

export function simpanSpek(spek: SpekGarasi): void {
  try { localStorage.setItem(KUNCI, JSON.stringify(spek)) } catch { /* opsional */ }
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

export function pasangGarasi(
  jangkar: HTMLElement,
  onUbah: (spek: SpekGarasi) => void,
): { buka: () => void; spek: () => SpekGarasi; terapkanTampilan: (el: HTMLElement) => void } {
  let spek = muatSpek()
  const panel = document.createElement('section')
  panel.id = 'panel-garasi'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-label', 'Garasi dan kustomisasi')
  panel.hidden = true
  panel.innerHTML = `
    <form class="kartu-garasi" id="form-garasi">
      <header><p>GARASI</p><h2>Bangun mobilmu</h2></header>
      <label>Nama pembalap<input id="garasi-nama" maxlength="16" /></label>
      <div class="garasi-cat" id="garasi-cat"></div>
      <label>Mesin
        <select id="garasi-mesin">
          <option value="standar">Standar · 160 km/j</option>
          <option value="sport">Sport · 180 km/j</option>
          <option value="turbo">Turbo · 200 km/j</option>
        </select>
      </label>
      <label>Transmisi
        <select id="garasi-transmisi">
          <option value="auto">Otomatis</option>
          <option value="manual">Manual · Q turun / E naik</option>
        </select>
      </label>
      <label>Ban
        <select id="garasi-ban">
          <option value="jalan">Jalan · grip tinggi</option>
          <option value="semi">Semi-slick</option>
          <option value="drift">Drift · mudah selip</option>
        </select>
      </label>
      <label>Sayap belakang<input id="garasi-sayap" type="range" min="0" max="1" step="0.05" /></label>
      <label>Tinggi kaki-kaki<input id="garasi-tinggi" type="range" min="0" max="1" step="0.05" /></label>
      <label>Kamera awal
        <select id="garasi-kamera">
          ${MODE_KAMERA.map(mode => `<option value="${mode}">${NAMA_KAMERA[mode]}</option>`).join('')}
        </select>
      </label>
      <div class="garasi-aksi">
        <button type="submit" class="menu-start"><span>SIMPAN</span></button>
        <button type="button" id="garasi-tutup" class="menu-settings">TUTUP</button>
      </div>
    </form>`
  document.body.appendChild(panel)

  const nama = panel.querySelector<HTMLInputElement>('#garasi-nama')!
  const mesin = panel.querySelector<HTMLSelectElement>('#garasi-mesin')!
  const transmisi = panel.querySelector<HTMLSelectElement>('#garasi-transmisi')!
  const ban = panel.querySelector<HTMLSelectElement>('#garasi-ban')!
  const sayap = panel.querySelector<HTMLInputElement>('#garasi-sayap')!
  const tinggi = panel.querySelector<HTMLInputElement>('#garasi-tinggi')!
  const kamera = panel.querySelector<HTMLSelectElement>('#garasi-kamera')!
  const kotakCat = panel.querySelector<HTMLDivElement>('#garasi-cat')!

  function gambarCat(): void {
    kotakCat.replaceChildren()
    for (const warna of CAT) {
      const tombol = document.createElement('button')
      tombol.type = 'button'
      tombol.className = 'swatch'
      tombol.style.background = warna
      tombol.setAttribute('aria-label', 'Cat ' + warna)
      tombol.classList.toggle('aktif', warna === spek.cat)
      tombol.addEventListener('click', () => {
        spek = { ...spek, cat: warna }
        gambarCat()
        onUbah(spek)
      })
      kotakCat.appendChild(tombol)
    }
  }

  function isiForm(): void {
    nama.value = spek.nama
    mesin.value = spek.mesin
    transmisi.value = spek.transmisi
    ban.value = spek.ban
    sayap.value = String(spek.sayap)
    tinggi.value = String(spek.tinggi)
    kamera.value = spek.kamera
    gambarCat()
  }

  function bacaForm(): SpekGarasi {
    spek = {
      nama: nama.value.trim().slice(0, 16) || 'ARENA GT',
      cat: spek.cat,
      mesin: mesin.value as SpekGarasi['mesin'],
      transmisi: transmisi.value as SpekGarasi['transmisi'],
      ban: ban.value as SpekGarasi['ban'],
      sayap: Number(sayap.value),
      tinggi: Number(tinggi.value),
      kamera: kamera.value as ModeKamera,
    }
    return spek
  }

  panel.querySelector('#form-garasi')?.addEventListener('submit', (e) => {
    e.preventDefault()
    simpanSpek(bacaForm())
    onUbah(spek)
    panel.hidden = true
  })
  panel.querySelector('#garasi-tutup')?.addEventListener('click', () => {
    spek = muatSpek()
    onUbah(spek)
    panel.hidden = true
  })
  for (const el of [mesin, transmisi, ban, sayap, tinggi, kamera, nama]) {
    el.addEventListener('input', () => onUbah(bacaForm()))
  }

  const tombol = document.createElement('button')
  tombol.type = 'button'
  tombol.id = 'buka-garasi'
  tombol.className = 'menu-settings'
  tombol.textContent = 'Garasi'
  jangkar.prepend(tombol)
  tombol.addEventListener('click', () => {
    isiForm()
    panel.hidden = false
  })
  isiForm()

  return {
    buka: () => { isiForm(); panel.hidden = false },
    spek: () => spek,
    terapkanTampilan: (el) => {
      const judul = el.querySelector('b')
      const spec = el.querySelector('.car-spec')
      if (judul) judul.textContent = spek.nama
      if (spec) {
        const mesinLabel = spek.mesin === 'turbo' ? 'TURBO' : spek.mesin === 'sport' ? 'SPORT' : 'STD'
        spec.innerHTML = `${mesinLabel} <b>·</b> ${spek.transmisi === 'manual' ? 'MANUAL' : 'AUTO'} <b>·</b> ${spek.ban.toUpperCase()}`
      }
    },
  }
}
