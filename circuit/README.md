# Level 2–6

[Pratinjau kelima sirkuit dari Three.js](level-2-6-preview.jpg)

| Level | Sirkuit | Kondisi awal | Panjang |
| --- | --- | --- | --- |
| 2 | Ngarai Senja | Gurun saat matahari terbenam | 1.252 m |
| 3 | Puncak Es | Siang dengan salju | 1.230 m |
| 4 | Kota Neon | Malam dengan aspal basah | 1.495 m |
| 5 | Laguna Raya | Taman air pada siang hari | 1.629 m |
| 6 | Celah Fajar | Pegunungan berkabut saat fajar | 1.675 m |

Jalankan `python -B circuit/generate_levels.py` dari root proyek untuk memperbarui `public/assets/level2.glb` hingga `level6.glb` dan gambar rute di `src/ruteLevel.json`. Generator menggunakan Python 3.12 dan Pillow. Tekstur, geometri, dan data instancing tersimpan dalam setiap GLB. Berkas dapat dimuat langsung tanpa menjalankan Python saat bermain.

Jalankan `node scripts/check-levels.mjs` dengan Node 24 atau lebih baru untuk memeriksa rute, posisi grid, gerbang, dan posisi objek di dekat jalan. Game membaca UV memanjang pada `Main_Asphalt` untuk menyusun rute AI. Pertahankan satu unit UV tiap tujuh penampang saat mengubah generator.

`src/bioma.ts` mengatur cahaya awal, material khusus, dan pantulan. Pantulan bidang aktif mulai skala render 0,85 dan menggunakan satu target bersama. Pada skala lebih rendah, material tetap memantulkan peta lingkungan. Aspal basah di Kota Neon dan es di Puncak Es bersifat visual. Pemain dapat mengatur hujan untuk mengaktifkan perubahan grip bawaan.

# Teluk Selatan

Sirkuit orisinal bergaya pesisir Lombok. Blender 2.93.0, satu unit per meter. Garis tengah 3.999,914 m, lebar 14 m. Seluruh Main_Asphalt berada di Z = 0 (Blender) atau Y = 0 (Three.js), tanpa kemiringan melintang. Pit_Lane terpisah dan juga datar. Marka hanya visual.

## Berkas dan ekspor

- mandalika_circuit.blend berisi mesh, kurva panduan tersembunyi di 09_DESIGN, material, matahari, kamera dan koleksi tabrakan. Perubahan kurva tidak otomatis membentuk ulang mesh. Edit segments di generate.py untuk regenerasi.
- public/assets/mandalika_circuit.glb berisi 136.406 segitiga visual. Empat tekstur warna 512 × 512 piksel untuk aspal, rumput, kerikil dan air disematkan. Material lainnya memakai warna dan roughness Principled.
- public/assets/track_collision.glb berisi 11.552 segitiga. Gunakan transformasi yang sama dengan model visual.
- Ekspor glTF 2.0 biner, selected objects, +Y up, extras, tanpa kamera dan lampu. Pilih koleksi 01–06 untuk visual atau 08 saja untuk collision. Kedua GLB menggunakan titik asal yang sama.
- Dari root proyek, jalankan Blender dengan argumen -b --factory-startup -P circuit/generate.py untuk membangun ulang. Cadangkan hasil edit terlebih dahulu karena skrip menulis ulang file. preview.py membuat overview, grid, paddock dan coast dengan Cycles.

## Three.js

```ts
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
const loader = new GLTFLoader()
const {scene: map} = await loader.loadAsync('/assets/mandalika_circuit.glb')
scene.add(map)
const {scene: physics} = await loader.loadAsync('/assets/track_collision.glb')
```

Gunakan penerangan dari game. Jangan tampilkan physics. Gunakan COLLISION_TRACK untuk aspal, COLLISION_WALLS untuk dinding pit, COLLISION_BARRIERS untuk pagar tepi dan COLLISION_TERRAIN untuk dasar tanah. Jangan gunakan marka atau bukit sebagai permukaan balap. Sambungkan mesh tersebut ke sistem fisika saat integrasi. Pembaca jalan saat ini mengenali Main_Asphalt saja. Pit bersifat visual untuk pengendali bawaan.

Di lobi, pilih Sirkuit Teluk Selatan lalu Mulai Balap untuk masuk Free Drive. Drift Showcase hanya tersedia di Arena Drift. Start dan reset memakai koordinat GLB (74, 0, 255.71646), arah +X, dengan transformasi pemusatan model. Pembaca jalan memakai width_m dan length_m dari Main_Asphalt. Mobil dibatasi ke permukaan aspal utama. Berkas track_collision.glb terpisah belum dipakai oleh game.

## Detail dan pemeriksaan

Vegetasi memakai kepadatan geometri berbeda menurut lokasi. Koleksi 07_LOD memuat tiga contoh palem pada titik asal untuk penggunaan ulang. LOD0 dekat, LOD1 sedang, LOD2 jauh. Tidak ada pergantian otomatis di GLB.

inspect_map.py mengimpor kedua GLB ke scene bersih dan memeriksa elevasi, batas mesh, luas, normal serta dimensi gambar. node circuit/check.mjs (Node 24) membaca GLB dengan GLTFLoader dan memeriksa tiga jalur sepanjang 2.001 penampang menggunakan cariPermukaanJalan. Di Node, pembaca PNG hanya membaca ukuran. Piksel ditangani Blender. Pratinjau berasal dari Blender. Belum diuji berkendara atau dirender di browser.
