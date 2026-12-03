# CareTag AR v0.3 — Panduan Simbol

Tanggal 3 Desember 2026. Fork dari CareTag AR v0.2 (baseline ada di folder caretag-ar-base-v0.2). Sebanyak 112 file asli baseline mempunyai SHA-256 identik dengan sumber v0.2; tidak ada perubahan pada baseline. Folder baseline tidak memuat node_modules atau build sementara untuk menghindari beban yang tidak diperlukan.

## Fitur

- Menu Panduan simbol pada beranda, tanpa meminta akses kamera.
- 28 simbol ISO 3758:2023 dan 13 varian pelengkap ASTM dipisah; isi simbol diambil dari katalog JSON dan SVG terverifikasi, bukan hasil tebakan.
- Lima kategori, pencarian judul/arti/kategori, jumlah hasil, empty state dan retry jika pemuatan data gagal.
- Setiap simbol menampilkan judul, makna, serta catatan/suhu/larangan jika memang tersedia dalam katalog.
- UI teal/mint responsif, keyboard-accessible, target sentuh minimal 44px.
- Marker CT001–CT006, tracking, lock, carousel scanner, kartu, dan privasi kamera tetap sama.

## Pengujian

| Pemeriksaan | Hasil |
|---|---|
| SHA-256 baseline | 112 file cocok |
| Unit test | 22/22 (14 baseline + 6 panduan + 2 template kartu) |
| Browse panduan (dev + production) | Lulus: 41 SVG asli, judul/arti sesuai katalog, standar terpisah, filter, pencarian, keyboard, reset, 320/375/480 px |
| Guide failure/retry (503) | Lulus |
| Akses kamera dari panduan | Tidak ada permintaan |
| Scanner integration (sumber sintetis) | Lulus, CT001–CT006 |
| Scanner regression browser | 9/9 lulus |
| Production build + header + kartu | Lulus |

Kamera fisik belum diuji ulang dalam fork. Uji browser menjalankan algoritme tracker nyata dengan sumber kamera virtual/sintetis. Halaman panduan tidak bergantung pada ketersediaan kamera atau profil marker.

Pembaruan bahasa: pilihan Simbol utama dan Simbol tambahan menggantikan judul standar teknis. Di dalam kartu, ISO dan ASTM diperjelas menjadi standar internasional dan standar Amerika Utara tanpa mengubah makna atau batas suhu. Pengujian browser mencakup semua 41 kartu.

Pembaruan kartu cetak: header responsif, judul CareTag AR, total yang dinamis. Pengguna memilih satu/beberapa/semua kartu; default tidak ada pilihan. Ukuran default ringkas 50×70 mm dengan marker 35 mm dan opsi uji 70×100 mm dengan marker 50 mm. Ukuran kertas tidak dipatok A4 dan hanya kartu terpilih dicetak. Sebelum mencetak banyak kartu ringkas, uji scannability menggunakan kamera fisik. SHA-256 seluruh marker serta caretags.json tetap identik.

Uji cetak browser: 320/375/589/900 px, pilihan tunggal/beberapa/semua/hapus, tombol cetak tetap terlihat saat scroll, dimensi kedua preset, dan hosting preview lulus. Chromium menghasilkan proof PDF satu halaman A5 berisi hanya CT001 dan CT003, dan satu halaman dengan kertas 100×150 mm hanya berisi CT001. Render akhir putih bersih, garis potong dan marker lengkap. Printer serta kamera fisik pada ukuran ringkas belum diuji.

Bukti visual pada folder ini: beranda dengan tombol panduan, panduan mobile, dan tampilan standar ASTM. Build lokal v0.3 belum dipublikasikan eksternal.
