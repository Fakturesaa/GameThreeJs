// ============================================================
// MONITOR FPS
// Menampilkan FPS real-time di pojok layar untuk mengukur performa.
//
// Catatan: modul optimasi lain (LOD, chunk loading, instanced mesh,
// foliage culling, view-dependent rendering) sudah dihapus karena tidak
// pernah dipakai setelah migrasi ke ArenaDrift.glb. Frustum culling
// ditangani otomatis oleh Three.js lewat flag `frustumCulled` pada mesh.
// ============================================================

export class FPSMonitor {
  private elemen: HTMLElement
  private frame = 0
  private waktuTerakhir = performance.now()
  private aktif = true

  constructor(opsi: {
    posisikan?: 'kanan-atas' | 'kiri-atas' | 'kanan-bawah' | 'kiri-bawah'
    warnaTeks?: string
    warnaLatar?: string
  } = {}) {
    const {
      posisikan = 'kanan-atas',
      warnaTeks = '#0f0',
      warnaLatar = 'rgba(0,0,0,0.7)',
    } = opsi

    this.elemen = document.createElement('div')
    this.elemen.id = 'fps-monitor'
    Object.assign(this.elemen.style, {
      position: 'fixed',
      padding: '6px 10px',
      background: warnaLatar,
      color: warnaTeks,
      fontFamily: 'monospace',
      fontSize: '13px',
      borderRadius: '6px',
      pointerEvents: 'none',
      zIndex: '10000',
      ...(posisikan === 'kanan-atas' ? { top: '10px', right: '10px' } : {}),
      ...(posisikan === 'kiri-atas' ? { top: '10px', left: '10px' } : {}),
      ...(posisikan === 'kanan-bawah' ? { bottom: '10px', right: '10px' } : {}),
      ...(posisikan === 'kiri-bawah' ? { bottom: '10px', left: '10px' } : {}),
    })
    document.body.appendChild(this.elemen)
  }

  tick(): void {
    if (!this.aktif) return
    this.frame++
    const sekarang = performance.now()
    if (sekarang - this.waktuTerakhir >= 1000) {
      this.elemen.textContent = Math.round(this.frame * 1000 / (sekarang - this.waktuTerakhir)) + ' FPS'
      this.frame = 0
      this.waktuTerakhir = sekarang
    }
  }

  setAktif(aktif: boolean): void {
    this.waktuTerakhir = performance.now()
    this.frame = 0
    this.aktif = aktif
    this.elemen.style.display = aktif ? '' : 'none'
  }

  hapus(): void {
    this.elemen.remove()
  }
}
