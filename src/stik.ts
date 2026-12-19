// Browser menormalkan DualShock 4 dan DualSense ke pemetaan Gamepad standar.
export function bacaStik(pad?: Gamepad, sebelumnya = 0) {
  let tombol = 0
  pad?.buttons.forEach((b, i) => { if (b.pressed) tombol |= 1 << i })
  const baru = tombol & ~sebelumnya
  const sumbu = (i: number) => {
    const nilai = pad?.axes[i] ?? 0
    return Math.sign(nilai) * Math.max(0, (Math.abs(nilai) - .14) / .86)
  }
  const pedal = (i: number) => Math.max(0, ((pad?.buttons[i]?.value ?? 0) - .04) / .96)
  return {
    tombol,
    belok: -sumbu(0),
    lihatX: sumbu(2), lihatY: sumbu(3),
    gas: pedal(7), rem: pedal(6),
    tangan: !!(tombol & 1), // Silang
    ditekan: (i: number) => !!(baru & (1 << i)),
  }
}

export type InputStik = ReturnType<typeof bacaStik>

function navigasi(panel: HTMLElement, input: InputStik) {
  const tekan = input.ditekan
  const opsi = [...panel.querySelectorAll<HTMLElement>('button,select,input[type=range],input[type=checkbox]')]
    .filter(el => !el.matches(':disabled') && el.getClientRects().length)
  if (!opsi.length) return
  const indeks = opsi.findIndex(el => el === document.activeElement)
  const aktif = opsi[Math.max(0, indeks)]
  const arah = Number(tekan(15)) - Number(tekan(14))
  if (tekan(0)) {
    if (aktif instanceof HTMLButtonElement || aktif.matches('input[type=checkbox]')) aktif.click()
    return
  }
  if (arah && aktif instanceof HTMLSelectElement) {
    const tersedia = [...aktif.options].filter(o => !o.disabled && !o.hidden)
    const tujuan = tersedia[tersedia.findIndex(o => o.selected) + arah]
    if (!tujuan) return
    aktif.value = tujuan.value
    aktif.dispatchEvent(new Event('change', { bubbles: true }))
  } else if (arah && aktif instanceof HTMLInputElement && aktif.type === 'range') {
    aktif.stepUp(arah)
    aktif.dispatchEvent(new Event('input', { bubbles: true }))
  } else {
    const langkah = Number(tekan(13)) - Number(tekan(12)) || arah
    if (langkah) opsi[(Math.max(0, indeks) + langkah + opsi.length) % opsi.length].focus()
  }
}

export function pasangStik() {
  const el = (id: string) => document.getElementById(id)!
  const lobi = el('menu-awal')
  const sesi = el('sesi') as HTMLSelectElement
  const grafik = el('panel-grafik') as HTMLDialogElement
  const setup = el('setup-balap') as HTMLDialogElement
  const panel = ['panel-garasi', 'hasil-sesi', 'lobi-room', 'menu-jeda'].map(el)
  const netral = bacaStik()
  let terakhir = 0
  let tahanKonfirmasi = false
  let indeks = -1
  let menuLama: HTMLElement | undefined
  return (): InputStik => {
    let pad: Gamepad | undefined
    try {
      pad = navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard') ?? undefined
    } catch { return netral } // Gamepad API bisa dibatasi oleh iframe.
    const berikut = pad?.index ?? -1
    if (berikut !== indeks) {
      document.body.classList.toggle('stik', !!pad)
      if (!pad && document.body.classList.contains('bermain')) el('jeda-sesi').click()
      terakhir = -1 // Tombol untuk menghubungkan stik jangan langsung memulai sesi.
      indeks = berikut
    }
    if (!pad || document.hidden || !document.hasFocus()) { terakhir = -1; return netral }
    const input = bacaStik(pad, terakhir)
    const berubah = input.tombol & ~terakhir
    terakhir = input.tombol
    const tekan = input.ditekan
    const menu = grafik.open ? grafik : setup.open ? setup : panel.find(p => !p.hidden)
    if (menu && menu !== menuLama) menu.querySelector<HTMLElement>('button:not([disabled]):not([hidden])')?.focus()
    menuLama = menu
    if (!input.tangan) tahanKonfirmasi = false
    else if (menu || !lobi.classList.contains('tutup')) tahanKonfirmasi = true
    if (tahanKonfirmasi) input.tangan = false
    if (el('tutorial-overlay').hasAttribute('open')) {
      if (tekan(1) || tekan(9)) el('tutup-bantuan').click()
    } else if ((menu === setup || (!menu && !lobi.classList.contains('tutup'))) && (tekan(4) || tekan(5))) {
      const pilihan = el(tekan(4) ? 'waktu-lintasan' : 'cuaca') as HTMLSelectElement
      pilihan.selectedIndex = (pilihan.selectedIndex + 1) % pilihan.length
      pilihan.dispatchEvent(new Event('change'))
    } else if (menu) {
      if (tekan(1) || tekan(9)) {
        if (menu === grafik) grafik.close()
        else if (menu === setup) setup.close()
        else if (menu.id === 'panel-garasi') el('garasi-tutup').click()
        else if (menu.id === 'menu-jeda') el('lanjut-sesi').click()
        else if (tekan(1)) el(menu.id === 'hasil-sesi' ? 'lobi-hasil' : 'keluar-room').click()
      } else if (berubah) navigasi(menu, input)
    } else if (!lobi.classList.contains('tutup')) {
      if (tekan(1)) el('atur-balap').click()
      else if (tekan(14) || tekan(15)) {
        const kartu = [...lobi.querySelectorAll<HTMLButtonElement>('[data-peta]:enabled')]
        const i = kartu.findIndex(k => k.getAttribute('aria-pressed') === 'true')
        const target = kartu[Math.max(0, Math.min(kartu.length - 1, i + (tekan(14) ? -1 : 1)))]
        target?.click()
        target?.scrollIntoView({block: 'nearest', inline: 'nearest'})
      } else if (tekan(12) || tekan(13)) {
        const opsi = [...sesi.options].filter(o => !o.hidden && !o.disabled)
        const i = opsi.findIndex(o => o.selected)
        sesi.value = opsi[(i + (tekan(12) ? -1 : 1) + opsi.length) % opsi.length].value
        sesi.dispatchEvent(new Event('change'))
      } else if (tekan(3)) el('buka-garasi').click()
      else if (tekan(2)) el('buka-pengaturan').click()
      else if (tekan(0) || tekan(9)) el('mulai-arena').click()
    } else if (tekan(9)) el('jeda-sesi').click()
    else return input
    return netral
  }
}
