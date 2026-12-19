/** Transmisi enam percepatan dan suara mesin. */

const RASIO = [0, 3.55, 2.43, 1.82, 1.48, 1.27, 1.01]
const AKHIR = 3.8
const REDUKSI_MUNDUR = 14.11
const REDUKSI_ACUAN_TORSI = 11.205
export const RPM_NAIK = 7350
const DURASI_REM_MESIN = .45
const WAKTU_MASUK_REM = .14
const WAKTU_LEPAS_REM = .19
const JEJARI = 0.33
export const REDLINE = 7600
const IDLE = 880
const RAD_KE_RPM = 60 / (Math.PI * 2)

export interface KotakGigi {
  indeks: number
  rpm: number
  /** Sisa waktu potong bahan bakar (detik) saat RPM limiter aktif. */
  potongLimiter?: number
  pemulihanLimiter?: number
  torsi?: number
  sisaRemMesin?: number
}

export interface HasilGigi {
  rpm: number
  torsi: number
  batas: number
  remMesin: number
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

// Integral kurva kopling: masuk perlahan, menahan, lalu melepas perlahan.
// Selisih integral memberi efek rata-rata yang sama pada frame panjang dan pendek.
function impulsRemMesin(t: number): number {
  if (t < WAKTU_MASUK_REM) {
    return .5 * (t - WAKTU_MASUK_REM / Math.PI * Math.sin(Math.PI * t / WAKTU_MASUK_REM))
  }
  const awalLepas = DURASI_REM_MESIN - WAKTU_LEPAS_REM
  if (t <= awalLepas) return t - WAKTU_MASUK_REM / 2
  const u = t - awalLepas
  return awalLepas - WAKTU_MASUK_REM / 2
    + .5 * (u + WAKTU_LEPAS_REM / Math.PI * Math.sin(Math.PI * u / WAKTU_LEPAS_REM))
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
  rasioTuning = 1,
): HasilGigi {
  const mundur = laju < -0.45 && !limiter
  if (mundur) {
    const target = Math.max(IDLE, Math.abs(laju) / JEJARI * REDUKSI_MUNDUR * RAD_KE_RPM)
    kotak.rpm = kotak.pemulihanLimiter ? target + (kotak.rpm - target) * Math.exp(-10 * dt) : target
    kotak.pemulihanLimiter = Math.max(0, (kotak.pemulihanLimiter ?? 0) - dt)
    kotak.potongLimiter = 0
    kotak.torsi = undefined
    kotak.sisaRemMesin = 0
    return { rpm: kotak.rpm, torsi: 0, batas: 9, remMesin: 0, nama: 'R', indeks: kotak.indeks }
  }

  const gigiAwal = kotak.indeks
  if (manual && naik) kotak.indeks = Math.min(6, kotak.indeks + 1)
  if (manual && turun) kotak.indeks = Math.max(1, kotak.indeks - 1)

  let rpm = Math.max(IDLE, rpmRoda(laju, (RASIO[kotak.indeks] ?? RASIO[1]) * rasioTuning))
  if (!manual && gas && !limiter && rpm >= RPM_NAIK && kotak.indeks < 6) kotak.indeks += 1
  if (!manual && rpm < 2300 && kotak.indeks > 1 && Math.abs(laju) > 3) kotak.indeks -= 1

  let sisa = kotak.sisaRemMesin ?? 0
  if (limiter || laju <= .45 || kotak.indeks > gigiAwal) sisa = 0
  else if (kotak.indeks < gigiAwal) sisa = DURASI_REM_MESIN
  kotak.sisaRemMesin = Math.max(0, sisa - dt)
  // Rata-rata efek selama frame agar pelepasan rem mesin konsisten di setiap FPS.
  const remMesin = dt > 0 && sisa > 0
    ? (impulsRemMesin(DURASI_REM_MESIN - kotak.sisaRemMesin) - impulsRemMesin(DURASI_REM_MESIN - sisa)) / dt
    : 0

  const rasio = (RASIO[kotak.indeks] ?? RASIO[1]) * rasioTuning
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
    } else if (Math.abs(laju) >= .35) {
      rpm += (kotak.rpm - rpm) * Math.exp(-15 * dt)
    }
  }

  const puncak = Math.min(batasSpek, lajuPuncak(kotak.indeks) / rasioTuning * 0.985)
  const x = Math.min(rpm / REDLINE, 1)
  let kurva = 0.4 + Math.sin(x * Math.PI) * 0.72
  if (rpm > REDLINE - 120) kurva = 0.12
  const targetTorsi = (rasio * AKHIR / REDUKSI_ACUAN_TORSI) * kurva
  const torsi = targetTorsi + ((kotak.torsi ?? targetTorsi) - targetTorsi) * Math.exp(-12 * dt)
  kotak.torsi = torsi
  kotak.rpm = rpm
  return { rpm, torsi, batas: Math.max(6, puncak), remMesin, nama: String(kotak.indeks), indeks: kotak.indeks }
}

function buatSampelLetup(ctx: AudioContext, nadaDasar: number, jedaSusulan: number): AudioBuffer {
  const sampel = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .26), ctx.sampleRate)
  const data = sampel.getChannelData(0)
  const pelunak = 1 - Math.exp(-2 * Math.PI * 1550 / ctx.sampleRate)
  const redamanPipa = 1 - Math.exp(-2 * Math.PI * 420 / ctx.sampleRate)
  let derau = 0
  let derauRendah = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate
    const acak = Math.random() * 2 - 1
    derau += pelunak * (acak - derau)
    derauRendah += redamanPipa * (derau - derauRendah)
    const serang = 1 - Math.exp(-t * 520)
    const fase = 2 * Math.PI * (nadaDasar * t + .72 * (1 - Math.exp(-52 * t)))
    const dentum = .74 * Math.sin(fase) * Math.exp(-22 * t)
      + .19 * Math.sin(2 * fase) * Math.exp(-38 * t)
    const retak = (derau - derauRendah) * .85 * Math.exp(-95 * t)
      + derauRendah * .65 * Math.exp(-35 * t)
    const u = Math.max(0, t - jedaSusulan)
    const susulan = jedaSusulan > 0
      ? (1 - Math.exp(-600 * u)) * Math.exp(-52 * u) * (.22 * Math.sin(2 * Math.PI * nadaDasar * 1.35 * u) + .36 * derau)
      : 0
    data[i] = .9 * Math.tanh(serang * (dentum + retak) + susulan) * Math.min(1, (data.length - 1 - i) / (ctx.sampleRate * .008))
  }
  return sampel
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
  private sampelLetup: AudioBuffer[] = []
  private indeksLetup = 0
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
    // Satu siklus empat langkah: delapan pulsa dengan jarak tidak seragam per bank.
    // Bank yang lebih jauh terdengar lebih pelan pada keluaran knalpot gabungan.
    const pulsaBank = [1, .58, 1, .58, .58, 1, .58, 1]
    const real = new Float32Array(65)
    const imag = new Float32Array(65)
    for (let k = 1; k < real.length; k++) {
      const redaman = Math.exp(-k / 28) / Math.sqrt(k)
      for (const [i, amplitudo] of pulsaBank.entries()) {
        const fase = 2 * Math.PI * k * i / pulsaBank.length
        real[k] += amplitudo * redaman * Math.cos(fase)
        imag[k] += amplitudo * redaman * Math.sin(fase)
      }
    }
    utama.setPeriodicWave(ctx.createPeriodicWave(real, imag))
    harmoni.type = 'sine'
    utama.frequency.value = IDLE / 120
    harmoni.frequency.value = IDLE / 15
    saringan.type = 'lowpass'
    saringan.frequency.value = 420
    gain.gain.value = 0.0001
    desisGain.gain.value = 0.0001
    utama.connect(saringan)
    const poros = ctx.createGain()
    poros.gain.value = .26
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
    this.sampelLetup = [buatSampelLetup(ctx, 76, 0), buatSampelLetup(ctx, 69, .071), buatSampelLetup(ctx, 84, .043)]
    this.kanalLetup = ctx.createGain()
    this.kanalLetup.gain.value = 0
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
    const frekuensiSiklus = Math.max(IDLE, rpm) / 120 * (1 + idle)
    const transisi = limiter ? .026 : .065
    this.utama.frequency.setTargetAtTime(frekuensiSiklus, sekarang, transisi)
    this.harmoni.frequency.setTargetAtTime(frekuensiSiklus * 8, sekarang, transisi)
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
      (.004 + beban * putaran * .045) * this.volume * (kabin ? .42 : 1) * (limiter ? .5 : 1),
      sekarang,
      limiter ? .04 : .08,
    )
  }

  letup(kabin: boolean, rpm: number, limiter: boolean): void {
    if (!this.ctx || !this.sampelLetup.length || !this.kanalLetup || this.volume === 0) return
    const sumber = this.ctx.createBufferSource()
    this.indeksLetup = (this.indeksLetup + 1 + Math.floor(Math.random() * (this.sampelLetup.length - 1))) % this.sampelLetup.length
    sumber.buffer = this.sampelLetup[this.indeksLetup]
    const t = this.ctx.currentTime
    const putaran = Math.max(0, Math.min(1, (rpm - IDLE) / (REDLINE - IDLE)))
    this.filterLetup?.frequency.setTargetAtTime((2150 + 1600 * putaran) * (kabin ? .4 : 1), t, .018)
    sumber.playbackRate.value = .88 + .19 * putaran + (Math.random() - .5) * .035
    const level = (.48 + .16 * putaran) * (limiter ? .84 : 1) * (kabin ? .62 : 1)
    this.kanalLetup.gain.setTargetAtTime(this.volume * level, t, .008)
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
