/** Gearbox arcade dan suara mesin. Rasio pendek supaya perpindahan gigi terasa di kecepatan game. */

const RASIO = [0, 3.9, 2.7, 2.0, 1.58, 1.28, 1.05]
const AKHIR = 4.15
const JEJARI = 0.33
const REDLINE = 7600
const IDLE = 880
const RAD_KE_RPM = 60 / (Math.PI * 2)

export interface KotakGigi {
  indeks: number
  rpm: number
}

export interface HasilGigi {
  rpm: number
  torsi: number
  batas: number
  nama: string
  indeks: number
}

function rpmRoda(laju: number, rasio: number): number {
  return Math.abs(laju) / JEJARI * rasio * AKHIR * RAD_KE_RPM
}

function lajuPuncak(indeks: number): number {
  const rasio = RASIO[indeks] ?? RASIO[1]
  return (REDLINE / 60) * Math.PI * 2 * JEJARI / (rasio * AKHIR)
}

export function langkahGigi(
  kotak: KotakGigi,
  dt: number,
  laju: number,
  gas: boolean,
  manual: boolean,
  naik: boolean,
  turun: boolean,
  batasSpek: number,
): HasilGigi {
  if (laju < -0.45) {
    const rpm = Math.max(IDLE, rpmRoda(laju, 3.4))
    kotak.rpm = rpm
    return { rpm, torsi: 0, batas: 9, nama: 'R', indeks: kotak.indeks }
  }

  if (manual && naik) kotak.indeks = Math.min(6, kotak.indeks + 1)
  if (manual && turun) kotak.indeks = Math.max(1, kotak.indeks - 1)

  let rpm = Math.max(IDLE, rpmRoda(laju, RASIO[kotak.indeks] ?? RASIO[1]))
  if (!manual && gas && rpm > 7050 && kotak.indeks < 6) kotak.indeks += 1
  if (!manual && rpm < 2300 && kotak.indeks > 1 && Math.abs(laju) > 3) kotak.indeks -= 1

  const rasio = RASIO[kotak.indeks] ?? RASIO[1]
  rpm = Math.max(IDLE, rpmRoda(laju, rasio))
  if (Math.abs(laju) < 0.35) {
    const target = gas ? 4600 : IDLE
    rpm = kotak.rpm + (target - kotak.rpm) * (1 - Math.exp(-6 * dt))
  }
  if (gas && rpm > REDLINE) rpm = REDLINE - 180

  const puncak = Math.min(batasSpek, lajuPuncak(kotak.indeks) * 0.985)
  const x = Math.min(rpm / REDLINE, 1)
  let kurva = 0.4 + Math.sin(x * Math.PI) * 0.72
  if (rpm > REDLINE - 120) kurva = 0.12
  const torsi = (rasio / RASIO[2]) * kurva
  kotak.rpm = rpm
  return { rpm, torsi, batas: Math.max(6, puncak), nama: String(kotak.indeks), indeks: kotak.indeks }
}

export class SuaraMesin {
  private ctx: AudioContext | null = null
  private utama: OscillatorNode | null = null
  private harmoni: OscillatorNode | null = null
  private saringan: BiquadFilterNode | null = null
  private gain: GainNode | null = null
  private desis: GainNode | null = null
  private gigiTerakhir = 1
  private hidup = false
  volume = 0.5

  mulai(): void {
    if (this.hidup) {
      void this.ctx?.resume()
      return
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const utama = ctx.createOscillator()
    const harmoni = ctx.createOscillator()
    const saringan = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    const desisGain = ctx.createGain()
    const penyangga = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = penyangga.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const desis = ctx.createBufferSource()
    desis.buffer = penyangga
    desis.loop = true
    utama.type = 'sawtooth'
    harmoni.type = 'square'
    saringan.type = 'lowpass'
    saringan.frequency.value = 420
    gain.gain.value = 0.0001
    desisGain.gain.value = 0.0001
    utama.connect(saringan)
    harmoni.connect(saringan)
    saringan.connect(gain)
    desis.connect(desisGain)
    gain.connect(ctx.destination)
    desisGain.connect(ctx.destination)
    utama.start()
    harmoni.start()
    desis.start()
    this.ctx = ctx
    this.utama = utama
    this.harmoni = harmoni
    this.saringan = saringan
    this.gain = gain
    this.desis = desisGain
    this.hidup = true
    void ctx.resume()
  }

  perbarui(rpm: number, gas: boolean, dijeda: boolean): void {
    if (!this.ctx || !this.utama || !this.harmoni || !this.saringan || !this.gain || !this.desis) return
    const sekarang = this.ctx.currentTime
    const dasar = Math.max(28, rpm / 60)
    const frekuensi = dasar * 2
    this.utama.frequency.setTargetAtTime(frekuensi, sekarang, 0.04)
    this.harmoni.frequency.setTargetAtTime(frekuensi * 0.5, sekarang, 0.05)
    this.saringan.frequency.setTargetAtTime(dijeda ? 280 : 380 + rpm * 0.42 + (gas ? 500 : 0), sekarang, 0.05)
    const volume = dijeda ? 0.012 : 0.03 + (gas ? 0.05 : 0.012) + Math.min(rpm / 7600, 1) * 0.03
    this.gain.gain.setTargetAtTime(volume * this.volume, sekarang, 0.04)
    this.desis.gain.setTargetAtTime(dijeda ? 0 : (0.008 + rpm / 7600 * 0.02) * this.volume, sekarang, 0.08)
  }

  blipPindah(gigi: number): void {
    if (!this.hidup || gigi === this.gigiTerakhir || !this.gain || !this.ctx) {
      this.gigiTerakhir = gigi
      return
    }
    this.gigiTerakhir = gigi
    const sekarang = this.ctx.currentTime
    this.gain.gain.cancelScheduledValues(sekarang)
    this.gain.gain.setValueAtTime(0.02 * this.volume, sekarang)
    this.gain.gain.linearRampToValueAtTime(0.09 * this.volume, sekarang + 0.05)
    this.gain.gain.linearRampToValueAtTime(0.045 * this.volume, sekarang + 0.16)
  }

  nada(frekuensi: number, durasi = 0.12): void {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = frekuensi
    gain.gain.value = 0.0001
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    const t = this.ctx.currentTime
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + durasi)
    osc.start(t)
    osc.stop(t + durasi + 0.02)
  }

  diam(): void {
    if (!this.gain || !this.ctx) return
    this.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05)
    this.desis?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05)
  }
}
