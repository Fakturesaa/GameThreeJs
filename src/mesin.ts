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
  /** Sisa waktu potong bahan bakar (detik) saat RPM limiter aktif. */
  potongLimiter?: number
  pemulihanLimiter?: number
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
  limiter = false,
): HasilGigi {
  const mundur = laju < -0.45 && !limiter
  if (mundur) {
    const target = Math.max(IDLE, rpmRoda(laju, 3.4))
    kotak.rpm = kotak.pemulihanLimiter ? target + (kotak.rpm - target) * Math.exp(-10 * dt) : target
    kotak.pemulihanLimiter = Math.max(0, (kotak.pemulihanLimiter ?? 0) - dt)
    kotak.potongLimiter = 0
    return { rpm: kotak.rpm, torsi: 0, batas: 9, nama: 'R', indeks: kotak.indeks }
  }

  if (manual && naik) kotak.indeks = Math.min(6, kotak.indeks + 1)
  if (manual && turun) kotak.indeks = Math.max(1, kotak.indeks - 1)

  let rpm = Math.max(IDLE, rpmRoda(laju, RASIO[kotak.indeks] ?? RASIO[1]))
  if (!manual && gas && !limiter && rpm > 7050 && kotak.indeks < 6) kotak.indeks += 1
  if (!manual && rpm < 2300 && kotak.indeks > 1 && Math.abs(laju) > 3) kotak.indeks -= 1

  const rasio = RASIO[kotak.indeks] ?? RASIO[1]
  rpm = Math.max(IDLE, rpmRoda(laju, rasio))
  if (Math.abs(laju) < 0.35) {
    const target = gas ? 4600 : IDLE
    rpm = kotak.rpm + (target - kotak.rpm) * (1 - Math.exp(-6 * dt))
  }
  if (gas && rpm > REDLINE) rpm = REDLINE - 180

  if (limiter) {
    // RPM limiter: naik mulus ke redline, lalu potong bahan bakar sebentar
    // (fuel cut) sehingga RPM memantul seperti mesin drift menyentuh limiter.
    let potong = kotak.potongLimiter ?? 0
    if (potong > 0) {
      potong = Math.max(0, potong - dt)
      const target = REDLINE - 620
      rpm = kotak.rpm + (target - kotak.rpm) * (1 - Math.exp(-24 * dt))
    } else {
      rpm = Math.min(REDLINE, kotak.rpm + (REDLINE + 850 - kotak.rpm) * (1 - Math.exp(-5 * dt)))
      if (rpm >= REDLINE) potong = 0.065
    }
    kotak.potongLimiter = potong
    kotak.pemulihanLimiter = .6
  } else {
    kotak.potongLimiter = 0
    if (kotak.pemulihanLimiter) {
      const target = Math.abs(laju) < .35 ? (gas ? 4600 : IDLE) : rpm
      rpm = target + (kotak.rpm - target) * Math.exp(-10 * dt)
      kotak.pemulihanLimiter = Math.max(0, kotak.pemulihanLimiter - dt)
    }
  }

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
  private intake: BiquadFilterNode | null = null
  private resonansi: BiquadFilterNode | null = null
  private filterLetup: BiquadFilterNode | null = null
  private sampelLetup: AudioBuffer | null = null
  private kanalLetup: GainNode | null = null
  private hidup = false
  private limiterDitahan = false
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
    // Pulsa pembakaran empat silinder, dua kali per putaran poros engkol.
    const harmonik = new Float32Array(33)
    for (let i = 1; i < harmonik.length; i++) {
      harmonik[i] = Math.exp(-i / 16) * (1 + .28 * Math.cos(i * 1.7)) / Math.sqrt(i)
    }
    utama.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonik.length), harmonik))
    harmoni.type = 'triangle'
    saringan.type = 'lowpass'
    saringan.frequency.value = 420
    gain.gain.value = 0.0001
    desisGain.gain.value = 0.0001
    utama.connect(saringan)
    const poros = ctx.createGain()
    poros.gain.value = .42
    harmoni.connect(poros).connect(saringan)
    const resonansi = ctx.createBiquadFilter()
    resonansi.type = 'peaking'
    resonansi.Q.value = 1.05
    resonansi.frequency.value = 190
    saringan.connect(resonansi).connect(gain)
    this.resonansi = resonansi
    const intake = ctx.createBiquadFilter()
    intake.type = 'bandpass'
    intake.frequency.value = 820
    intake.Q.value = .7
    desis.connect(intake).connect(desisGain)
    this.intake = intake
    // Denyut intake mengunci ke frekuensi pembakaran, termasuk saat RPM turun.
    const modulasi = ctx.createGain()
    modulasi.gain.value = .50
    const katup = ctx.createGain()
    katup.gain.value = .65
    utama.connect(modulasi).connect(katup.gain)
    gain.connect(ctx.destination)
    desisGain.connect(katup).connect(ctx.destination)
    utama.start()
    harmoni.start()
    desis.start()
    this.ctx = ctx
    this.utama = utama
    this.harmoni = harmoni
    this.saringan = saringan
    this.gain = gain
    this.desis = desisGain
    const sampel = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .27), ctx.sampleRate)
    const pulsa = sampel.getChannelData(0)
    let derau = 0
    for (let i = 0; i < pulsa.length; i++) {
      const t = i / ctx.sampleRate
      derau += .36 * (Math.random() * 2 - 1 - derau)
      const ekor = Math.max(0, t - .082)
      const retak = Math.min(1, ekor * 800) * Math.exp(-ekor * 57)
      const pukulan = Math.sin(2 * Math.PI * (62*t + 1.8*(1-Math.exp(-72*t))))
      pulsa[i] = Math.min(1, t * 1800) * (
        derau * (1.32 * Math.exp(-42 * t) + .65 * retak)
        + .69 * pukulan * Math.exp(-25*t)
        + .16 * retak * Math.sin(2 * Math.PI * 105 * ekor)
      )
    }
    this.sampelLetup = sampel
    this.kanalLetup = ctx.createGain()
    this.filterLetup = ctx.createBiquadFilter()
    this.filterLetup.type = 'lowpass'
    this.filterLetup.Q.value = .65
    this.kanalLetup.connect(this.filterLetup).connect(ctx.destination)
    this.hidup = true
    void ctx.resume()
  }

  perbarui(rpm: number, beban: number, kabin: boolean, limiter = false, kombinasiDitahan = false): void {
    if (!this.ctx || !this.utama || !this.harmoni || !this.saringan || !this.gain || !this.desis) return
    const sekarang = this.ctx.currentTime
    if (this.limiterDitahan && !kombinasiDitahan) this.kanalLetup?.gain.setTargetAtTime(0, sekarang, .012)
    this.limiterDitahan = kombinasiDitahan
    const putaran = Math.min(rpm / REDLINE, 1)
    this.resonansi?.frequency.setTargetAtTime(150 + putaran * 235, sekarang, .08)
    this.resonansi?.gain.setTargetAtTime(2.5 + beban * 4, sekarang, .07)
    this.intake?.frequency.setTargetAtTime((520 + putaran * 1470 + beban * 340) * (kabin ? .7 : 1), sekarang, .07)
    const idle = (1 - Math.min(1, (rpm - IDLE) / 700)) * .014 * Math.sin(sekarang * 21)
    const frekuensi = Math.max(IDLE, rpm) / 30 * (1 + idle)
    this.utama.frequency.setTargetAtTime(frekuensi, sekarang, limiter ? 0.025 : 0.04)
    this.harmoni.frequency.setTargetAtTime(frekuensi * 0.5, sekarang, 0.05)
    const bukaanSaringan = (230 + rpm * .19 + beban * (620 + 1660 * putaran)) * (kabin ? .60 : 1)
    this.saringan.frequency.setTargetAtTime(
      bukaanSaringan * (limiter ? .55 : 1),
      sekarang,
      limiter ? .03 : .06,
    )
    const volume = (.065 + beban * .095 + putaran * .055) * (kabin ? .8 : 1)
    const targetGain = limiter
      ? volume * .28 * this.volume
      : volume * this.volume
    this.gain.gain.setTargetAtTime(targetGain, sekarang, limiter ? 0.018 : 0.04)
    this.desis.gain.setTargetAtTime(
      (.005 + beban * putaran * .075) * this.volume * (kabin ? .42 : 1) * (limiter ? .5 : 1),
      sekarang,
      limiter ? .04 : .08,
    )
  }

  letup(kabin: boolean): void {
    if (!this.ctx || !this.sampelLetup || !this.kanalLetup || this.volume === 0) return
    const sumber = this.ctx.createBufferSource()
    sumber.buffer = this.sampelLetup
    if (this.filterLetup) this.filterLetup.frequency.value = kabin ? 1400 : 5200
    sumber.playbackRate.value = .91 + Math.random() * .18
    this.kanalLetup.gain.cancelScheduledValues(this.ctx.currentTime)
    this.kanalLetup.gain.value = this.volume * (kabin ? .34 : .60)
    sumber.connect(this.kanalLetup)
    sumber.onended = () => sumber.disconnect()
    sumber.start()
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
    this.limiterDitahan = false
    if (!this.gain || !this.ctx) return
    this.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05)
    this.kanalLetup?.gain.setTargetAtTime(0, this.ctx.currentTime, .012)
    this.desis?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05)
  }
}
