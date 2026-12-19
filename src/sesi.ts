import { hadiahMenang, formatUang } from './ekonomi.ts'
import { namaLevel, nomorLevel, petaLevel, selesaikanLevel } from './level.ts'
import * as THREE from 'three'
import { pasangStik } from './stik.ts'
import { NAMA_KAMERA } from './jenis.ts'
import type { KontrolMobil } from './mobil.ts'
import type { ModeSesi } from './jenis.ts'
import type { Peta } from './world.ts'
import type { Lintasan } from './lintasan.ts'
import type { Gerbang, HasilJalur } from './jalur.ts'
import { Balapan, formatWaktuBalap, type StatusBalapan } from './balapan.ts'
import { Armada } from './lawan.ts'
import { posisiGrid } from './gridStart.ts'
import { Minimap } from './minimap.ts'
import { pasangSpeedometer } from './speedometer.ts'
import { pasangGarasi } from './garasi.ts'
import { RuangDaring } from './daring.ts'

const NAMA: Record<ModeSesi, string> = {
  manual: 'Free Drive', showcase: 'Drift Showcase', time: 'Time Attack',
  drift: 'Drift Challenge', lawan: 'Balap AI', duel: 'Duel', daring: 'Multiplayer',
}
const DESKRIPSI: Partial<Record<ModeSesi, string>> = {
  manual: 'Jelajahi lintasan dan latihan drift tanpa lawan.',
  showcase: 'Demo drift sinematik di Arena. Tekan WASD untuk mengambil alih.',
  time: '3 lap di sirkuit pilihanmu. Lewati checkpoint berurutan dan kejar rekor lap beserta ghost-mu.',
  drift: '90 detik untuk mengumpulkan poin. Pertahankan sudut dan combo untuk mencapai target.',
  lawan: '5 lap melawan 3 pembalap AI tingkat Hard di Sirkuit Teluk Selatan.',
  daring: 'Balapan 2–4 pemain. Masukkan kode room yang sama; host memulai bersama. Server harus aktif.',
}
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const teks = (id: string, value: string) => { const target = el(id); if (target.textContent !== value) target.textContent = value }

export function pasangSesi(opsi: {
  scene: THREE.Scene; mobil: KontrolMobil; kamera: THREE.PerspectiveCamera
  pilihPeta: (peta: Peta) => Promise<boolean>
  renderer?: THREE.WebGLRenderer
  peta: () => Peta; lintasan: () => Lintasan; jalur: () => HasilJalur
}) {
  const { scene, mobil, kamera } = opsi
  const menu = el('menu-awal')
  const pilihan = el<HTMLSelectElement>('sesi')
  const tombolMulai = el<HTMLButtonElement>('mulai-arena')
  for (const mode of ['time', 'drift', 'lawan', 'daring'] as ModeSesi[]) {
    const item = new Option(NAMA[mode], mode)
    item.hidden = mode !== 'drift' && opsi.peta() === 'arena'
    pilihan.add(item)
  }
  const info = document.createElement('div')
  info.innerHTML = '<p id="deskripsi-sesi"></p><label id="pilihan-room" hidden>Kode room <input id="kode-room" value="ARENA" maxlength="8" pattern="[A-Za-z0-9]{3,8}" autocomplete="off" /><small>Buka alamat game yang sama di perangkat lain pada jaringan yang sama.</small></label>'
  pilihan.parentElement!.after(info)
  const lapisan = document.createElement('div')
  lapisan.id = 'fitur-sesi'
  lapisan.innerHTML = `
    <div id="hud-sesi">
      <div id="panel-balap" class="panel-race">
        <div id="posisi-balap" hidden><small>POSISI</small><b id="posisi-kamu"></b><span id="jumlah-peserta"></span></div>
        <div class="race-top"><b id="lap-sesi">LAP 1 / 3</b><span id="cp-sesi">CP 1 / 8</span></div>
        <strong id="timer-sesi">0:00.00</strong><small id="rekor-sesi">BEST —</small>
        <p id="target-sesi"></p><ol id="peringkat-sesi"></ol>
      </div>
      <figure id="panel-minimap"><canvas id="minimap" aria-label="Peta lintasan dan posisi mobil"></canvas><figcaption id="judul-minimap">LINTASAN</figcaption></figure>
      <div id="aksi-sesi">
        <span id="kamera-sesi"></span>
        <button id="kamera-berikut" aria-label="Ganti kamera" title="Ganti kamera (V)"><svg viewBox="0 0 24 24"><path d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="4"/></svg><span class="pintasan-keyboard">V</span></button>
        <button id="jeda-sesi" aria-label="Jeda" title="Jeda (Esc)"><svg viewBox="0 0 24 24"><path stroke-width="5" d="M8 4v16M16 4v16"/></svg><span class="pintasan-keyboard">ESC</span></button>
      </div>
      <div id="pesan-sesi" role="status"></div>
    </div>
    <section id="menu-jeda" class="overlay-sesi" role="dialog" aria-modal="true" aria-label="Menu jeda" hidden>
      <div class="kartu-sesi"><small>PIT STOP</small><h2>Jeda sejenak</h2><p id="teks-jeda"></p>
        <button id="lanjut-sesi" class="menu-start">LANJUTKAN</button>
        <button id="ulang-sesi" class="menu-settings">ULANGI SESI</button>
        <button id="garasi-jeda" class="menu-settings">GARASI</button>
        <button id="grafik-jeda" class="menu-settings">PENGATURAN GRAFIK</button>
        <button id="lobi-sesi" class="menu-settings">KEMBALI KE LOBI</button>
        <button id="bantuan-jeda" type="button" aria-label="Buka panduan kontrol" aria-haspopup="dialog" aria-controls="tutorial-overlay" title="Panduan kontrol (F1)"><span aria-hidden="true">?</span></button>
      </div>
    </section>
    <section id="hasil-sesi" class="overlay-sesi" role="dialog" aria-modal="true" aria-label="Hasil sesi" hidden>
      <div class="kartu-sesi"><small>SESSION COMPLETE</small><h2 id="judul-hasil"></h2><p id="detail-hasil"></p><strong id="hadiah-hasil" aria-live="polite"></strong><ol id="peringkat-hasil"></ol>
        <button id="lanjut-level" class="menu-start" hidden></button>
        <button id="ulang-hasil" class="menu-start">COBA LAGI</button><button id="lobi-hasil" class="menu-settings">KEMBALI KE LOBI</button></div>
    </section>
    <section id="lobi-room" class="overlay-sesi" role="dialog" aria-label="Room multiplayer" hidden>
      <div class="kartu-sesi"><small>MULTIPLAYER · TELUK SELATAN</small><h2 id="judul-room"></h2><p id="anggota-room"></p><p id="pesan-room"></p>
        <button id="mulai-room" class="menu-start">MULAI BALAP BERSAMA</button><button id="keluar-room" class="menu-settings">KELUAR ROOM</button></div>
    </section>`
  document.body.append(lapisan)
  const balapan = new Balapan(scene)
  balapan.sembunyikan()
  const armada = new Armada(mobil.asapBan)
  const daring = new RuangDaring(scene)
  const minimap = new Minimap(el<HTMLCanvasElement>('minimap'))
  const speedometer = pasangSpeedometer()
  const garasi = pasangGarasi(document.querySelector<HTMLElement>('.menu-actions')!, spek => {
    mobil.terapkanSpek(spek)
    garasi.terapkanTampilan(document.querySelector<HTMLElement>('.menu-car')!)
  }, { renderer: opsi.renderer })
  mobil.terapkanSpek(garasi.spek())
  const audio = document.createElement('label')
  audio.textContent = 'Volume mesin'
  const volume = document.createElement('input')
  volume.type = 'range'; volume.min = '0'; volume.max = '1'; volume.step = '0.05'; volume.value = '0.5'
  volume.setAttribute('aria-label', 'Volume mesin')
  try { volume.value = localStorage.getItem('drift-volume') ?? '0.5' } catch { /* Opsional. */ }
  mobil.setVolume(Number(volume.value))
  volume.addEventListener('input', () => {
    mobil.setVolume(Number(volume.value))
    try { localStorage.setItem('drift-volume', volume.value) } catch { /* Opsional. */ }
  })
  audio.append(volume)
  el('panel-grafik').append(audio)
  garasi.terapkanTampilan(document.querySelector<HTMLElement>('.menu-car')!)
  const perbaruiStik = pasangStik()
  let mode: ModeSesi = 'manual'
  let aktif = false, jeda = false, sibuk = false, menunggu = false
  let status: StatusBalapan | null = null
  let gerbang: Gerbang[] = []
  let jalur = opsi.jalur()
  let intervalHud = 0
  let mulaiDaringAt = 0
  let hasilDitampilkan = false
  let jamNyata = performance.now()

  const setup = el<HTMLDialogElement>('setup-balap')
  const ringkasan = el('event-aktif')
  for (const id of ['atur-balap', 'event-aktif']) {
    el(id).onclick = () => {
      setup.showModal()
      setup.querySelector('.kartu-level.aktif')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  for (const id of ['konfirmasi-balap', 'simpan-balap']) el(id).onclick = () => setup.close()
  const tampilkanStatus = () => {
    teks('status-lobi', setup.open ? '' : el('status-peta').textContent ?? '')
  }
  new MutationObserver(tampilkanStatus).observe(el('status-peta'), { childList: true })
  setup.addEventListener('close', tampilkanStatus)
  menu.addEventListener('keydown', e => {
    if (setup.open || e.altKey || e.metaKey || e.ctrlKey) return
    const baris = [...menu.querySelectorAll<HTMLButtonElement>('.pilih-aksi button:enabled')]
    const i = baris.findIndex(b => b === document.activeElement)
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      baris[(i + (e.key === 'ArrowUp' ? -1 : 1) + baris.length) % baris.length].focus()
    }
  })
  pilihan.addEventListener('change', () => {
    const dipilih = pilihan.value as ModeSesi
    const level = nomorLevel(opsi.peta())
    ringkasan.querySelector('small')!.textContent = `LV. ${String(level).padStart(2, '0')}   /   ${NAMA[dipilih]}`
    ringkasan.querySelector('b')!.textContent = namaLevel[level - 1]
    const rute = el('level').querySelector('.aktif path')?.getAttribute('d') ?? ''
    ringkasan.querySelector('path')!.setAttribute('d', rute)
    teks('deskripsi-sesi', dipilih === 'lawan' ? '5 lap melawan 3 pembalap AI. Finis pertama untuk membuka level berikutnya.' : DESKRIPSI[dipilih] ?? '')
    el('pilihan-room').hidden = dipilih !== 'daring'
    tombolMulai.querySelector('span')!.textContent = dipilih === 'daring' ? 'Masuk room' : dipilih === 'showcase' ? 'Tonton drift' : 'Mulai balap'
  })
  pilihan.dispatchEvent(new Event('change'))

  function tutupOverlay(): void {
    for (const id of ['menu-jeda', 'hasil-sesi', 'lobi-room']) el(id).hidden = true
    el<HTMLDialogElement>('tutorial-overlay').close()
    el<HTMLDialogElement>('panel-grafik').close()
  }
  function kembali(): void {
    aktif = false; jeda = false; menunggu = false; status = null
    daring.putus(); armada.bersihkan(scene); balapan.sembunyikan()
    mobil.kembaliKeLobi()
    tutupOverlay()
    document.body.classList.remove('bermain', 'sesi-jeda')
    delete document.body.dataset.mode
    menu.classList.remove('tutup'); menu.removeAttribute('inert')
    tombolMulai.disabled = false
    tombolMulai.focus()
  }
  function aturJeda(value: boolean): void {
    if (!aktif || status?.selesai || menunggu) return
    jeda = value
    el('menu-jeda').hidden = !jeda
    document.body.classList.toggle('sesi-jeda', jeda)
    teks('teks-jeda', mode === 'daring' ? 'Mobilmu berhenti. Balapan dan pemain lain tetap berjalan.' : 'Waktu, mobil, dan lawan berhenti selama jeda.')
    el('ulang-sesi').hidden = mode === 'daring'
    el('garasi-jeda').hidden = mode !== 'manual' && mode !== 'showcase'
    if (jeda) el('lanjut-sesi').focus()
  }
  function mulaiPenghitung(hitung = 3): void {
    const p = mobil.snapshot()
    balapan.mulai(mode, p.x, p.z, hitung)
    status = balapan.perbarui(0, p.x, p.y, p.z, p.rot, mobil.drift.skor, [], true)
  }
  async function mulaiSesi(petaBerikut?: Peta): Promise<void> {
    if (sibuk) return
    sibuk = true
    if (petaBerikut) kembali()
    menu.inert = true
    tombolMulai.disabled = true
    try {
      if (petaBerikut && !await opsi.pilihPeta(petaBerikut)) {
        menu.inert = false
        return
      }
      mode = pilihan.value as ModeSesi
      aktif = false
      daring.putus(); armada.bersihkan(scene)
      mobil.kembaliKeLobi()
      mobil.terapkanSpek(garasi.spek())
      mobil.aturIzinSinematik(mode === 'showcase' || (mode === 'manual' && opsi.peta() === 'arena'))
      jalur = opsi.jalur()
      gerbang = balapan.muat(opsi.peta(), jalur, opsi.lintasan().lebar)
      if (['time', 'lawan', 'daring'].includes(mode)) {
        const grid = posisiGrid(opsi.lintasan(), jalur, mode === 'lawan' ? 3 : 0)
        mobil.pindah(grid.x, grid.z, grid.rot)
      }
      if (mode === 'lawan') await armada.siapkan(scene, 3, jalur, opsi.lintasan(), nomorLevel(opsi.peta()))
      if (mode === 'time') await armada.siapkanHantu(scene)
      if (mode === 'daring') {
        await daring.sambung(el<HTMLInputElement>('kode-room').value, garasi.spek().nama, garasi.spek().cat)
        mulaiDaringAt = 0
      }
      jeda = false; menunggu = mode === 'daring'
      hasilDitampilkan = false
      jamNyata = performance.now()
      tutupOverlay()
      mobil.mulaiGameplay(mode === 'showcase')
      mulaiPenghitung()
      aktif = true
      menu.classList.add('tutup'); menu.setAttribute('inert', '')
      document.body.classList.add('bermain')
      document.body.dataset.mode = mode
      document.body.classList.remove('sesi-jeda')
      el('panel-balap').hidden = mode === 'manual' || mode === 'showcase'
      el('lobi-room').hidden = !menunggu
      teks('judul-room', 'ROOM ' + el<HTMLInputElement>('kode-room').value.toUpperCase())
      if (menunggu) el('keluar-room').focus()
    } catch (error) {
      kembali()
      teks('status-peta', mode === 'daring' ? 'Gagal masuk room. Pastikan npm run server aktif. ' + String(error) : String(error))
    } finally { sibuk = false; if (menu.inert || !petaBerikut) tombolMulai.disabled = false }
  }
  daring.onMulai = at => {
    if (!aktif || !menunggu || mulaiDaringAt === at) return
    mulaiDaringAt = at
    const index = Math.max(0, daring.lobi.players.findIndex(p => p.id === daring.id))
    const t = jalur.titik[0]
    const lane = index % 2 === 0 ? -2 : 2
    const behind = 3 - Math.floor(index / 2) * 6
    mobil.pindah(t.x + t.dx * behind - t.dz * lane, t.z + t.dz * behind + t.dx * lane, Math.atan2(-t.dx, -t.dz))
    menunggu = false
    el('lobi-room').hidden = true
    mulaiPenghitung(Math.max(0, (at - Date.now()) / 1000))
  }
  mobil.aturPenanganReset(() => {
    if (mode === 'manual' || mode === 'showcase') return false
    if (status?.selesai || menunggu || (status?.hitung ?? 0) > 0) return true
    const spawn = balapan.respawn()
    if (spawn) { mobil.pindah(spawn.x, spawn.z, spawn.arah); balapan.teleport(spawn.x, spawn.z) }
    return true
  })
  const lanjutLevel = el<HTMLButtonElement>('lanjut-level')
  lanjutLevel.addEventListener('click', () => {
    const berikut = petaLevel[nomorLevel(opsi.peta())]
    if (!lanjutLevel.hidden && berikut) void mulaiSesi(berikut)
  })
  tombolMulai.addEventListener('click', () => { void mulaiSesi() })
  for (const id of ['lobi-sesi', 'lobi-hasil', 'keluar-room']) el(id).addEventListener('click', kembali)
  for (const id of ['ulang-sesi', 'ulang-hasil']) el(id).addEventListener('click', () => { void mulaiSesi() })
  el('lanjut-sesi').addEventListener('click', () => aturJeda(false))
  el('jeda-sesi').addEventListener('click', () => aturJeda(true))
  el('kamera-berikut').addEventListener('click', () => mobil.gantiKamera())
  el('garasi-jeda').addEventListener('click', () => garasi.buka())
  el('grafik-jeda').addEventListener('click', () => el<HTMLDialogElement>('panel-grafik').showModal())
  el('mulai-room').addEventListener('click', () => { void daring.mulai().catch(e => teks('pesan-room', String(e))) })
  const bantuan = el<HTMLDialogElement>('tutorial-overlay')
  let sudahJeda = false
  function bukaBantuan() {
    if (bantuan.open || !aktif || status?.selesai || menunggu || !el('panel-garasi').hidden) return
    sudahJeda = jeda
    aturJeda(true)
    bantuan.showModal()
    el('tutup-bantuan').focus()
  }
  function tutupBantuan() {
    bantuan.close()
    aturJeda(sudahJeda)
    if (sudahJeda) el('bantuan-jeda').focus()
  }
  el('bantuan-jeda').addEventListener('click', bukaBantuan)
  el('tutup-bantuan').addEventListener('click', tutupBantuan)
  bantuan.addEventListener('cancel', e => { e.preventDefault(); tutupBantuan() })
  window.addEventListener('keydown', e => {
    if (el<HTMLDialogElement>('panel-grafik').open) return
    if (e.key === 'Escape' && !el('panel-garasi').hidden) { el('garasi-tutup').click(); return }
    if (!aktif || (e.target instanceof HTMLElement && e.target.matches('input,select,textarea'))) return
    if (e.key === 'F1' || e.key === 'F2') {
      e.preventDefault(); e.stopImmediatePropagation()
      if (!e.repeat) bantuan.open ? tutupBantuan() : bukaBantuan()
      return
    }
    if (bantuan.open) return
    if (e.key === 'Escape') { e.preventDefault(); aturJeda(!jeda) }
  }, true)
  window.addEventListener('blur', () => { if (mode !== 'daring') aturJeda(true) })
  window.addEventListener('beforeunload', () => daring.putus())
  window.setInterval(() => {
    if (!aktif || mode !== 'daring' || !document.hidden || !status) return
    const kamu = status.peserta.find(p => p.nama === 'KAMU')!
    daring.kirim(mobil.snapshot(), kamu.lap, kamu.cp, kamu.jarak)
  }, 1000)

  function peringkat(id: string, data: StatusBalapan): void {
    const daftar = el(id)
    if (id === 'peringkat-sesi') {
      const posisi = data.peserta.findIndex(p => p.nama === 'KAMU') + 1
      el('posisi-balap').hidden = !posisi || !['lawan', 'daring'].includes(mode)
      teks('posisi-kamu', String(posisi))
      teks('jumlah-peserta', '/ ' + data.peserta.length)
      if (el('posisi-balap').hidden) return
      data.peserta.forEach((p, i) => {
        let item = daftar.children[i]
        if (!item) {
          item = document.createElement('li')
          item.innerHTML = '<b></b><span></span><small></small>'
          item.children[0].textContent = String(i + 1)
          daftar.append(item)
        }
        const lap = 'LAP ' + Math.min(data.lapTotal, p.lap + 1)
        if (item.children[1].textContent !== p.nama) item.children[1].textContent = p.nama
        if (item.children[2].textContent !== lap) item.children[2].textContent = lap
        item.classList.toggle('pemain', p.nama === 'KAMU')
      })
      while (daftar.childElementCount > data.peserta.length) daftar.lastElementChild!.remove()
      return
    }
    daftar.replaceChildren(...data.peserta.map((p, i) => {
      const item = document.createElement('li')
      item.textContent = (i + 1) + '. ' + p.nama + ' · Lap ' + Math.min(data.lapTotal, p.lap + 1)
      item.classList.toggle('pemain', p.nama === 'KAMU')
      return item
    }))
  }
  let hasilTerakhir: StatusBalapan | null = null
  function hasil(data: StatusBalapan): void {
    hasilTerakhir = data
    teks('hadiah-hasil', '')
    teks('judul-hasil', data.pesan)
    let detail = 'Waktu sesi ' + formatWaktuBalap(data.waktuSesi) + ' · Best lap ' + (data.waktuTerbaik ? formatWaktuBalap(data.waktuTerbaik) : '—')
    if (mode === 'drift') {
      const key = 'drift-arena-skor:' + opsi.peta()
      let best = Math.round(data.skor)
      try { best = Math.max(best, Number(localStorage.getItem(key)) || 0); localStorage.setItem(key, String(best)) } catch { /* Opsional. */ }
      detail = 'Skor ' + Math.round(data.skor).toLocaleString() + ' / ' + data.target.toLocaleString() + ' · Rekor ' + best.toLocaleString()
    }
    const level = nomorLevel(opsi.peta())
    lanjutLevel.hidden = true
    const juara = data.peserta[0]
    const menangAI = mode === 'lawan' && juara?.nama === 'KAMU' && juara.lap >= data.lapTotal
    const menangDaring = mode === 'daring' && daring.pemenang?.id === daring.id
    const menangDrift = mode === 'drift' && data.skor >= data.target
    if (menangAI || menangDaring || menangDrift) {
      void hadiahMenang(level).then(uang => {
        if (hasilTerakhir === data) teks('hadiah-hasil', '★ +1 bintang · +' + formatUang(uang))
      })
    }
    if (menangAI && level) {
      selesaikanLevel(level)
      if (level < petaLevel.length) {
        lanjutLevel.textContent = `Lanjut ke Level ${level + 1}`
        lanjutLevel.hidden = false
      }
      detail += level < petaLevel.length ? ` - Level ${level + 1} terbuka` : ' - Semua level selesai'
    }
    teks('detail-hasil', detail)
    peringkat('peringkat-hasil', data)
    el('peringkat-hasil').hidden = !['lawan', 'daring'].includes(mode)
    el('ulang-hasil').hidden = mode === 'daring'
    el('hasil-sesi').hidden = false
    ;(lanjutLevel.hidden ? el('lobi-hasil') : lanjutLevel).focus()
  }
  return {
    update(dt: number): void {
      const stik = perbaruiStik()
      const langkahNyata = Math.max(0, (performance.now() - jamNyata) / 1000)
      jamNyata = performance.now()
      if (!aktif) { mobil.update(dt, kamera); return }
      const selesaiLama = status?.selesai ?? false
      const beku = menunggu || selesaiLama || (jeda && mode !== 'daring')
      const hitung = (status?.hitung ?? 0) > 0
      mobil.setJeda(beku || hitung || jeda)
      mobil.update(dt, kamera, stik)
      let p = mobil.snapshot()
      const peserta = mode === 'lawan' ? armada.perbarui(dt, jalur, gerbang, p, beku || hitung) : mode === 'daring' ? daring.peserta() : []
      if (mode === 'lawan' && !beku && !hitung) {
        armada.dorongPemain(p, mobil.dorong)
        p = mobil.snapshot()
      }
      if (mode === 'daring' && daring.pemenang) balapan.akhiri()
      status = balapan.perbarui(mode === 'daring' ? langkahNyata : dt, p.x, p.y, p.z, p.rot, mobil.drift.skor, peserta, beku)
      if (mode === 'time') armada.taruhHantu(hitung || status.selesai ? null : balapan.hantuSaat(status.waktuLap))
      if (mode === 'daring') {
        daring.perbarui(dt)
        const kamu = status.peserta.find(x => x.nama === 'KAMU')!
        daring.kirim(p, kamu.lap, kamu.cp, kamu.jarak)
        if (menunggu) {
          teks('anggota-room', daring.lobi.players.map(p => p.nama + (p.id === daring.lobi.host ? ' (HOST)' : '')).join(' · '))
          el<HTMLButtonElement>('mulai-room').disabled = daring.id !== daring.lobi.host || daring.lobi.players.length < 2
          teks('pesan-room', daring.pesan || (daring.id === daring.lobi.host ? 'Minimal 2 pemain. Mulai ketika semua siap.' : 'Menunggu host memulai balapan.'))
        }
      }
      if (status.selesai && !hasilDitampilkan && (mode !== 'daring' || daring.pemenang)) {
        if (mode === 'daring' && daring.pemenang) status.pesan = daring.pemenang.id === daring.id ? 'KAMU MENANG' : daring.pemenang.nama + ' MENANG'
        hasil(status)
        hasilDitampilkan = true
      }
      intervalHud += dt
      if (intervalHud >= 0.08) {
        intervalHud = 0
        const checkpoints = ['time', 'lawan', 'daring'].includes(mode) ? gerbang : []
        minimap.gambar(jalur, p, checkpoints, status.cp - 1, mode === 'lawan' ? armada.titik() : mode === 'daring' ? daring.titik() : [])
        peringkat('peringkat-sesi', status)
      }
    },
    gambarHud(): void {
      if (!aktif || !status) return
      teks('mode-teks', NAMA[mode])
      speedometer(mobil.drift)
      teks('kamera-sesi', NAMA_KAMERA[mobil.drift.kamera].toUpperCase())
      teks('judul-minimap', namaLevel[nomorLevel(opsi.peta()) - 1] ?? (opsi.peta() === 'teluk' ? 'TELUK SELATAN' : 'ARENA DRIFT'))
      teks('lap-sesi', mode === 'drift' ? 'DRIFT CHALLENGE' : 'LAP ' + status.lap + ' / ' + status.lapTotal)
      teks('cp-sesi', mode === 'drift' ? '90 DETIK' : 'CP ' + status.cp + ' / ' + status.cpTotal)
      teks('timer-sesi', formatWaktuBalap(mode === 'drift' ? status.sisa : status.waktuLap))
      teks('rekor-sesi', mode === 'drift' ? 'SKOR ' + Math.round(status.skor).toLocaleString() : 'BEST ' + (status.waktuTerbaik ? formatWaktuBalap(status.waktuTerbaik) : '—'))
      teks('target-sesi', mode === 'drift' ? 'Target ' + status.target.toLocaleString() + ' poin' : 'Lewati gerbang kuning sesuai urutan')
      el('peringkat-sesi').hidden = !['lawan', 'daring'].includes(mode)
      teks('pesan-sesi', status.hitung > 0 && !menunggu ? String(Math.ceil(status.hitung)) : mode === 'daring' && daring.pesan ? daring.pesan : '')
    },
    gambarGarasi(dt: number): boolean {
      return garasi.render(dt)
    },
  }
}
