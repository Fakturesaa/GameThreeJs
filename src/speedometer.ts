import { REDLINE, RPM_NAIK } from './mesin.ts'
import type { DataDrift } from './mobil.ts'

const maksimum = Math.ceil(REDLINE / 1000) * 1000
const sudut = (rpm: number) => -128 + 256 * rpm / maksimum

function titik(rpm: number, radius: number) {
  const a = sudut(rpm) * Math.PI / 180
  return [170 + radius * Math.sin(a), 166 - radius * Math.cos(a)]
}

function busur(awal: number, akhir: number, radius: number) {
  const panjang = sudut(akhir) - sudut(awal) > 180 ? 1 : 0
  return `M${titik(awal, radius)} A${radius} ${radius} 0 ${panjang} 1 ${titik(akhir, radius)}`
}

export function pasangSpeedometer() {
  const panel = document.querySelector<SVGSVGElement>('#panel-rpm')!
  const cari = (id: string) => panel.querySelector<SVGElement>('#' + id)!
  const jarum = cari('jarum-rpm')
  const laju = cari('speedometer-reading')
  const nol = cari('nol-laju')
  const gigi = cari('gigi-sesi')
  const transmisi = cari('transmisi-sesi')
  const angkaRpm = cari('rpm-sesi')
  const judul = cari('judul-instrumen')
  const garis = busur(0, maksimum, 145)
  // Buat skala sekali. Jarum dan panjang busur berbagi pemetaan RPM yang sama.
  let skala = `
    <path d="${garis}" stroke="#080b10" stroke-opacity=".58" stroke-width="15"/>
    <path d="${garis}" stroke="#fff" stroke-opacity=".32" stroke-width="9"/>
    <path d="${busur(0, maksimum, 153)}" stroke="#fff" stroke-opacity=".75" stroke-width="1.5"/>
    <path d="${busur(RPM_NAIK, maksimum, 145)}" stroke="#ff4429" stroke-width="10"/>
    <path id="isi-rpm" d="${garis}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" stroke-width="10"/>`
  for (let rpm = 0; rpm <= maksimum; rpm += 200) {
    const besar = rpm % 1000 === 0
    const warna = rpm >= RPM_NAIK ? '#ff5038' : '#fff'
    skala += `<path d="M${titik(rpm, 138)} L${titik(rpm, besar ? 124 : 132)}" stroke="${warna}" stroke-width="${besar ? 3.4 : 1.6}"/>`
    if (besar) {
      const [x, y] = titik(rpm, 111)
      skala += `<text x="${x}" y="${y + 7}" fill="${warna}" text-anchor="middle">${rpm / 1000}</text>`
    }
  }
  cari('skala-rpm').innerHTML = skala
  const isi = cari('isi-rpm')
  const lampu = cari('lampu-rpm')
  lampu.innerHTML = Array.from({ length: 9 }, (_, i) =>
    `<path transform="translate(${106 + 15 * i} 242)" d="M3 0H13L10 7H0Z"/>`).join('')
  let terakhir = -1
  let rpmLalu = -1
  let nyala = -1
  return (data: DataDrift) => {
    const kmh = Math.round(Math.abs(data.kecepatan))
    const rpm = Math.round(data.rpm)
    const mode = data.transmisi === 'manual' ? 'MT' : 'AT'
    if (kmh !== terakhir || gigi.textContent !== data.namaGigi || transmisi.textContent !== mode) {
      laju.textContent = String(kmh)
      nol.textContent = kmh < 10 ? '00' : kmh < 100 ? '0' : ''
      gigi.textContent = data.namaGigi
      transmisi.textContent = mode
      judul.textContent = `${kmh} km/jam, gigi ${data.namaGigi}, ${data.transmisi}`
      terakhir = kmh
    }
    if (rpm === rpmLalu) return
    rpmLalu = rpm
    const nilai = Math.max(0, Math.min(rpm, maksimum))
    jarum.setAttribute('transform', `rotate(${sudut(nilai)} 170 166)`)
    isi.setAttribute('stroke-dashoffset', String(1 - nilai / maksimum))
    angkaRpm.textContent = rpm + ' RPM'
    const jumlah = Math.max(0, Math.min(9, Math.floor((nilai - 4000) / 350)))
    if (nyala !== jumlah) {
      nyala = jumlah
      for (let i = 0; i < lampu.children.length; i++) lampu.children[i].classList.toggle('nyala', i < jumlah)
      panel.classList.toggle('redline', jumlah === 9)
    }
  }
}
