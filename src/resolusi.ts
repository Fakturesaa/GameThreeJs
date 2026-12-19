// Naik perlahan setelah beberapa detik stabil. Abaikan pemuatan aset dan tab yang kembali aktif.
export class ResolusiAdaptif {
  skala = 1
  private waktu = 0
  private frame = 0
  private stabil = 0

  reset() {
    this.skala = 1
    this.waktu = this.frame = this.stabil = 0
  }

  ukur(dt: number) {
    if (dt <= 0 || dt > .25) return false
    this.waktu += dt
    this.frame++
    if (this.waktu < 1.6) return false
    const fps = this.frame / this.waktu
    const sebelumnya = this.skala
    this.waktu = this.frame = 0
    this.stabil = fps >= 58 ? this.stabil + 1 : 0
    if (fps < 48) this.skala = Math.max(.65, this.skala - (fps < 32 ? .15 : .1))
    else if (this.stabil >= 4) {
      this.skala = Math.min(1, this.skala + .05)
      this.stabil = 0
    }
    this.skala = Math.round(this.skala * 100) / 100
    return sebelumnya !== this.skala
  }
}
