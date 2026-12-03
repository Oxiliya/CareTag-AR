# CareTag AR · fork Panduan Simbol v0.3

Fork terpisah dari baseline CareTag AR v0.2; baseline tetap tersedia di folder sebelah (caretag-ar-base-v0.2). Pemindai marker dan enam profil CT001–CT006 tidak diubah. Fitur baru **Panduan Simbol** memungkinkan pengguna membaca arti simbol tanpa kamera.

## Jalankan secara lokal

Prasyarat Node.js 20+ (disarankan 22 atau 24) dan npm. Buka terminal di folder ini.

```sh
npm ci
npm run dev
```

Buka http://localhost:5177/ di Chrome pada komputer yang menjalankan server. Menu Panduan Simbol menuju http://localhost:5177/guide.html; bisa dibuka tanpa izin kamera. Untuk menguji webcam fisik, pilih Mulai pindai dan izinkan kamera. Cetak kartu dari http://localhost:5177/cards.html: centang satu atau beberapa profil, pilih ukuran CareTag, lalu Cetak. Gunakan skala 100%, tanpa fit-to-page, dan nonaktifkan header/footer printer. Ukuran kertas bebas sesuai printer.

Kamera API hanya tersedia dalam secure context, misalnya HTTPS atau localhost. Membuka HTTP alamat IP komputer dari smartphone **bukan** localhost perangkat tersebut; gunakan deployment HTTPS atau server lokal HTTPS yang dipercaya oleh ponsel. Untuk produksi:

```sh
npm run build
npm run preview
```

Output statis di `dist/`. Netlify telah dikonfigurasikan dengan `netlify.toml` dan `public/_headers` (dibawa ke output), termasuk izin kamera hanya dari origin aplikasi, mikrofon diblokir, restriksi koneksi eksternal, dan noindex untuk preview.

Production preview: http://localhost:4177/. Versi v0.3 belum dipublikasikan eksternal; preview v0.2 lama tidak ditimpa.

## Menu Panduan Simbol

- Akses langsung dari beranda sebagai pilihan sekunder; Mulai pindai tetap aksi utama pemindai.
- Katalog 41 SVG asli dengan informasi Indonesia dari data yang telah divalidasi. Cakupan ISO utama 28 simbol dan pelengkap ASTM 13 simbol ditampilkan terpisah, bukan digabung.
- Pencarian judul/arti, filter 5 kategori (pencucian, pemutihan, pengeringan, penyetrikaan, perawatan profesional), jumlah hasil, keadaan kosong dan penanganan kegagalan data.
- Tidak membuka kamera, tidak memuat profil marker, tidak mengirim data pengguna.

## Uji scanner di Android

Untuk menguji scanner melalui HP, deploy build statis fork ini melalui HTTPS apabila disetujui. Marker dari baseline tetap cocok.

1. Buka halaman kartu atau PDF cetak dan gunakan dari layar kedua/kertas; CT001 dan CT002 adalah pilot terbaik. Cetak pada skala 100% dan pertahankan margin putih.
2. Tekan Mulai pindai, lalu izinkan kamera hanya untuk situs ini.
3. Arahkan ke CT001, tahan sampai tombol Kunci CareTag aktif.
4. Setelah terkunci, pindahkan ponsel dan pastikan frame, overlay, dan ID tetap. Geser sampai 6/6.
5. Tekan Pindai ulang, arahkan ke CT002 dan periksa 1/5. Uji keluar masuk kembali serta penolakan izin.
6. Catat tipe perangkat, versi Chrome, pencahayaan, jarak, dan hasil. Uji fisik ini tetap diperlukan sebelum demo.

## Isi prototipe

- CT001 pilot (6 simbol); CT002 (5); CT003–CT006 (5, 6, 5, 5). 41 SVG asli tersedia dalam katalog; 28 ISO 3758:2023 inti dan 13 pelengkap ASTM terpisah. Tidak menggunakan model, audio, AI atau backend.
- A-Frame 1.6.0 (THREE yang sudah disertakan), AR.js 3.4.7 (modul ar-threex untuk tracking), Canvas API (snapshot), DOM/CSS (floating 2D dan carousel), Vite 6.4.6. Kamera dikelola langsung melalui getUserMedia agar stream dapat benar-benar dihentikan. Pusat marker AR.js dipetakan dari frame pelacakan ke posisi layar; gambar 2D merupakan SVG katalog, bukan objek 3D.
- Kamera tidak aktif di beranda; video/stream dilepas setelah lock, kembali, atau ketika aplikasi masuk latar belakang. Frame diam di canvas memori (tidak diunggah atau disimpan); saat pindai ulang atau kembali, canvas dikosongkan.
- Stability gate 300 ms + ambang keyakinan marker .75. Lock meminta frame baru, memeriksa target yang sama, dan menyimpan frame yang identik dengan frame deteksi. Tracker menyesuaikan portrait/landscape tanpa meregangkan marker, serta menangani stream terputus, frame macet, dan pembatalan akses.
- Kartu dan pattern dihasilkan dari satu matriks yang sama; AR.js menggunakan patternRatio 0.5. Halaman kartu menyediakan Ukuran kecil 50 × 70 mm dengan marker 35 mm (default, perlu uji kamera fisik) dan Ukuran standar 70 × 100 mm dengan marker 50 mm. Pilih hanya kartu yang dibutuhkan; ukuran fisik tidak tergantung format kertas printer. Integritas SVG dan rotasi pattern diperiksa sebelum kamera dibuka. Marker CT001–CT006 tidak berubah dari v0.1; PDF sebelumnya tetap cocok untuk ukuran standar. CT007–CT012 tetap backlog dalam spesifikasi.

## Struktur

| Lokasi | Isi |
|---|---|
| `src/main.js`, `style.css` | UI, state rendering, swipe dan lifecycle |
| `src/scanner.js` | kamera, tracking, proyeksi marker, capture dan cleanup |
| `src/session.js` | state machine, stabilitas target, carousel dinamis |
| `src/data.js` | validasi data, standar, referensi aset |
| `guide.html`, `src/guide.js`, `src/guide.css`, `src/guide-data.js` | halaman panduan, filter/pencarian, pembacaan katalog independen |
| `public/catalog/` | JSON 41 simbol, SVG dan lisensi MIT |
| `public/caretags.json`, `markers/`, `cards.html` | profil aktif, marker SVG, .patt, kartu cetak |
| `specs/` | Feature Plan, Design System dan Test Plan sumber |
| `scripts/generate.mjs` | generator deterministik kartu dan asset marker |
| `tests/` | unit tests dan browser tests |

Tambah profil melalui Feature Plan, tetapkan prioritas selain expansion saat ingin mengaktifkan, lalu jalankan `npm run generate`; tidak perlu mengedit alur inti. Generator membuat pattern asli yang konsisten untuk setiap ID, dalam urutan ID numerik. Tambahkan ID baru setelah ID lama agar pattern kartu yang sudah dicetak tetap stabil. Jalankan `npm test` untuk memverifikasi data, pola, dan kecocokan gambar marker.

## Pengujian

```sh
npm test
npm run build
```

Browser smoke dan integrasi memakai Playwright (opsional, tersedia pada mesin pengembangan; set PW_MODULE ke lokasi modul dan CHROME_PATH ke executable Chrome bila diperlukan). Server Vite harus berjalan; set CARETAG_URL bila URL berbeda. Untuk preview Drop yang masih dilindungi, set CARETAG_PREVIEW_PASSWORD ke kata sandi preview (jangan commit).

```sh
node scripts/fake-camera.mjs ct001 ../work/ct001.y4m
node scripts/fake-camera.mjs ct002 ../work/ct002.y4m
node tests/browser-smoke.mjs ct001
node tests/browser-smoke.mjs ct002
node tests/browser-integration.mjs
node tests/browser-regressions.mjs
node tests/hosting-check.mjs
node tests/browser-guide.mjs
node tests/browser-cards.mjs
```

Uji hosting memeriksa header produksi, jadi gunakan `npm run preview` pada port 4177 atau set CARETAG_URL. Panduan memiliki tes data dan tes browser sendiri. Baseline v0.2 lulus 14 unit test; fork ini menambahkan 6 tes data panduan dan 2 tes template kartu. Istilah teknis pada kartu panduan ditampilkan sebagai istilah yang mudah dipahami tanpa mengubah katalog asli. Halaman cetak berjudul CareTag AR, menggunakan gaya visual Panduan Simbol, dan daftar/jumlah kartu diturunkan dari profil aktif, bukan rentang ID tetap; pilihan 1/beberapa/semua kartu dan dimensi cetak kecil/standar diuji.

**Kamera sintetis bukan uji kamera fisik.** AR.js menjalankan algoritme deteksinya secara nyata pada frame sintetis; kualitas marker tercetak, optik, glare, sudut, pencahayaan, resolusi dan kompatibilitas Android memerlukan uji fisik. Jangan mengubah status Test Plan menjadi Lulus fisik hanya berdasarkan pengujian ini.

## Lisensi dan aset

- A-Frame 1.6.0: paket npm aframe; AR.js 3.4.7: paket npm @ar-js-org/ar.js; file distribusi asli vendored lokal. Parameter kalibrasi dari data/data/camera_para.dat milik AR.js tag 3.4.7. Lisensi di public/vendor.
- Plus Jakarta Sans Variable (Fontsource 5.3.0), lisensi OFL di public/fonts.
- Katalog SVG mempertahankan lisensi MIT kedua repositori dan metadata katalog. Perhatikan aturan penggunaan tanda grafis GINETEX sebelum publikasi; proyek ini adalah simulasi edukasi, bukan standar atau sertifikasi resmi.
