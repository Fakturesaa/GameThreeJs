import rute from './ruteLevel.json'
export const petaLevel = ['arena', 'level2', 'level3', 'level4', 'level5', 'level6', 'teluk'] as const
export type PetaLevel = typeof petaLevel[number]
export const namaLevel = ['Arena Drift', 'Tanjung Bahari', 'Bukit Kincir', 'Danau Kuil', 'Ngarai Merah', 'Hutan Alpine', 'Mandalika']
export function nomorLevel(peta: string) {
  return petaLevel.findIndex(id => id === peta) + 1
}

const kunci = 'drift-level-selesai-v1'
let selesai = 0
function bacaProgres() {
  try {
    const nilai = Number(localStorage.getItem(kunci))
    if (Number.isInteger(nilai) && nilai >= 0 && nilai <= namaLevel.length) selesai = Math.max(selesai, nilai)
  } catch { /* Tetap simpan progres selama permainan berjalan. */ }
  return selesai
}
export function selesaikanLevel(level: number) {
  if (level !== bacaProgres() + 1 || level > namaLevel.length) return
  selesai = level
  try { localStorage.setItem(kunci, String(level)) } catch { /* Memori sesi tetap tersedia. */ }
  tampilkanLevel()
}
export function levelTerbuka(level: number) {
  return level >= 1 && level <= Math.min(namaLevel.length, bacaProgres() + 1)
}
export function tampilkanLevel() {
  const menu = document.querySelector<HTMLElement>('#level')!
  bacaProgres()
  petaLevel.forEach((peta, i) => {
    let kartu = menu.querySelector<HTMLButtonElement>(`[data-peta="${peta}"]`)
    if (!kartu) {
      kartu = document.createElement('button')
      kartu.dataset.peta = peta
      kartu.className = 'kartu-level'
      kartu.innerHTML = `<small>LEVEL ${String(i + 1).padStart(2, '0')}</small><svg viewBox="0 0 120 76" aria-hidden="true"><path d="${rute[i]}"/></svg><b>${namaLevel[i]}</b><span></span>`
      menu.append(kartu)
    }
    kartu.disabled = !levelTerbuka(i + 1)
    kartu.querySelector('span')!.textContent = kartu.disabled ? 'Terkunci' : i < selesai ? 'Selesai' : 'Terbuka'
  })
}
