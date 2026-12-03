# CareTag AR

Kami membuat CareTag AR untuk membantu membaca simbol perawatan pada label pakaian. Gambar setrika, misalnya, mudah dikenali. Yang perlu diperhatikan justru titik kecil di dalamnya karena jumlah titik menunjukkan batas suhu saat menyetrika.

Untuk mencobanya, kami menyiapkan enam kartu CareTag. Arahkan kamera ponsel ke salah satu kartu, lalu geser untuk membaca arti simbolnya satu per satu. Kalau yang sedang dilihat adalah label baju sendiri, buka **Panduan simbol** dan cocokkan gambarnya di sana.

## Mencoba satu kartu

1. Buka **Lihat kartu CareTag untuk dicetak** dari beranda di komputer. Untuk percobaan pertama, cari kartu **CT001 – Simulasi cuci tangan** dan biarkan kartunya terlihat di layar.
2. Buka CareTag AR di ponsel, ketuk **Mulai pindai**, lalu izinkan akses kamera. Arahkan kamera ke pola hitam putih pada kartu CT001 sampai tombol **Kunci CareTag** aktif.
3. Ketuk **Kunci CareTag**. Setelah gambarnya terkunci, ponsel boleh diturunkan. Geser ke petunjuk kelima untuk melihat contoh setrika satu titik. Dalam standar internasional yang kami pakai, batas suhu pelatnya 120°C.

Kalau ingin mencoba dengan kartu kertas, pilih kartu dan ukurannya di halaman yang sama, lalu klik **Cetak pilihan**. Gunakan skala cetak **100%** agar ukuran polanya sesuai.

## Membaca simbol tanpa kamera

Di **Panduan simbol**, coba ketik `setrika` atau `30°C` di kolom pencarian. Kita juga bisa memilih kategori, misalnya pencucian atau penyetrikaan. Panduan ini memuat 28 simbol utama dari standar internasional dan 13 simbol tambahan yang dijumpai pada label tertentu. Untuk merawat pakaian, tetap ikuti petunjuk pada labelnya.

## Menjalankan proyek di komputer

Siapkan Node.js 20 atau lebih baru dan npm. Jalankan perintah berikut dari folder proyek.

```sh
npm ci
npm run dev
```

Buka [CareTag AR di localhost](http://localhost:5177/). Webcam komputer bisa dipakai dari alamat ini. Untuk mencoba kamera ponsel seperti pada langkah di atas, buka aplikasi lewat tautan **HTTPS** di browser ponsel.

Dua perintah berikut menjalankan tes dan membuat versi yang siap diunggah.

```sh
npm test
npm run build
```

Hasil build ada di folder `dist/`. Folder ini bisa langsung diunggah ke Netlify Drop untuk uji coba. Untuk memeriksa hasil build di komputer, jalankan `npm run preview`, lalu buka [pratinjau lokal](http://localhost:4177/).

## Kode dan sumber aset

CareTag AR berjalan di browser dengan JavaScript dan Vite. Bagian pemindai memakai A-Frame dan AR.js untuk mengenali pola pada kartu. Kode kameranya ada di [src/scanner.js](src/scanner.js). Daftar simbol tiap kartu ada di [caretags.json](public/caretags.json), sedangkan arti dan gambar simbolnya ada di [katalog](public/catalog/).

Untuk gambar simbol, kami memakai karya Tyler Deitz dan Kobo Labs Research yang tersedia dengan [lisensi MIT](public/catalog/licenses/). Repositori ini juga menyertakan [lisensi A-Frame dan AR.js](public/vendor/) serta [lisensi font Plus Jakarta Sans](public/fonts/LICENSE).
