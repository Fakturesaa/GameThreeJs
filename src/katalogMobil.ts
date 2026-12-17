export type IdMobil = '180sx' | 'venturi'

export const MOBIL = [
  {
    id: '180sx' as const, nama: 'Nissan 180SX', aset: '/assets/car1.glb', lebar: 1.9,
    warna: '#ffb42e', kategori: 'DRIFT / JEPANG',
    ringkasan: 'Pilihan awal untuk belajar mengendalikan drift.',
    kelebihan: ['Setelan awal mudah diajak drift', 'Bodi lebih ramping', 'Cocok untuk arena dan latihan'],
    mesin: 'sport' as const, ban: 'drift' as const,
  },
  {
    id: 'venturi' as const, nama: 'Venturi 400 GT', aset: '/assets/venturi-400-gt.glb', lebar: 1.97,
    warna: '#b50920', kategori: 'GRAND TOURING / PRANCIS',
    ringkasan: 'Pilihan untuk kecepatan dan grip di sirkuit.',
    kelebihan: ['Preset turbo: batas 200 km/j dalam game', 'Ban semi-slick untuk grip', 'Sayap bawaan dan bodi rendah'],
    mesin: 'turbo' as const, ban: 'semi' as const,
  },
]

export function dataMobil(id: unknown) { return MOBIL.find(m => m.id === id) ?? MOBIL[0] }
