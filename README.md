# CareTag AR

CareTag AR adalah aplikasi web yang kami buat untuk membantu membaca simbol perawatan pada label pakaian. Simbol yang bentuknya mirip bisa punya arti berbeda. Pada gambar setrika, misalnya, jumlah titik menunjukkan batas suhu yang dianjurkan.

Untuk belajar lewat contoh, pindai salah satu kartu CareTag dengan kamera ponsel atau pilih fotonya dari galeri. Untuk mencari arti simbol pada baju sendiri, buka **Panduan simbol** dan cocokkan gambar di label dengan gambar di katalog. Setiap simbol disertai penjelasan dalam bahasa Indonesia.

## Fitur

- **Pindai kartu CareTag.** Kamera mengenali pola hitam putih pada enam kartu yang kami siapkan, dari CT001 sampai CT006. Setelah kartu terdeteksi, ketuk **Kunci CareTag**. Gambar akan tetap di layar, jadi ponsel bisa diturunkan sambil menggeser petunjuk satu per satu.
- **Pilih dari galeri.** Kalau kartunya sudah tersimpan di ponsel, ketuk **Mulai pindai**, lalu **Pilih dari galeri**. Pilih foto atau tangkapan layar yang menampilkan seluruh pola hitam putih pada satu kartu. Pilihan ini juga tersedia saat kamera dijeda atau izinnya ditolak. Foto diproses langsung di perangkat. Setelah membaca petunjuk, ketuk **Pindai ulang** untuk kembali ke pemindai.
- **Panduan simbol.** Ada 41 simbol untuk pencucian, pemutihan, pengeringan, penyetrikaan, dan perawatan profesional. Cari dengan kata seperti `setrika` atau `30°C`, atau pilih kategori untuk melihat simbol yang sejenis. Panduan ini bisa dibuka tanpa kamera.
- **Kartu siap cetak.** Dari beranda, buka **Lihat kartu CareTag untuk dicetak**, pilih kartu dan ukurannya, lalu tekan **Cetak pilihan**. Gunakan skala cetak 100% agar ukurannya sesuai. Untuk mencoba pemindai tanpa mencetak, tampilkan kartu di layar komputer dan pindai dari ponsel.

## Instalasi

Siapkan Git, Node.js 20 atau lebih baru, dan npm. Gunakan akun GitHub yang memiliki akses ke repositori ini, lalu jalankan perintah berikut di terminal.

```sh
git clone https://github.com/Oxiliya/CareTag-AR.git
cd CareTag-AR
npm ci
```

Kalau folder proyek sudah ada di komputer, cukup buka terminal di folder yang berisi `package.json` dan jalankan `npm ci`.

## Menjalankan aplikasi

Dari folder proyek, jalankan server pengembangan.

```sh
npm run dev
```

Buka [CareTag AR di komputer](http://localhost:5177/). Untuk percobaan pertama, pilih **Panduan simbol** dan cari “cuci tangan”. Jika ingin mencoba pemindai dengan webcam, klik **Mulai pindai**, izinkan akses kamera, lalu arahkan kartu CT001 ke webcam.

### Mencoba di ponsel

Kamera ponsel memerlukan koneksi HTTPS. Buat versi yang siap diunggah ke Netlify Drop dengan perintah berikut.

```sh
npm run build
```

Unggah folder `dist/` ke Netlify Drop, lalu buka tautan HTTPS yang diberikan lewat browser ponsel. Kalau ingin memeriksa hasil build di komputer terlebih dahulu, jalankan `npm run preview` dan buka [pratinjau lokal](http://localhost:4177/).

## Pengujian

Jalankan `npm test` untuk memeriksa data simbol, pola kartu, dan alur pemindaian. Untuk memeriksa hasilnya dengan kamera, pindai CT001 dan geser ke petunjuk kelima. Pada kartu itu akan muncul **Setrika suhu rendah** dengan batas suhu pelat 120°C.

## Teknologi dan aset

Kami memakai JavaScript dan Vite untuk aplikasi web, serta A-Frame dan AR.js untuk mengenali pola kartu. Gambar simbol perawatan berasal dari karya Tyler Deitz dan Kobo Labs Research. Kredit dan ketentuan penggunaannya tersedia di [lisensi ikon](public/catalog/licenses/), [lisensi pustaka AR](public/vendor/), dan [lisensi font Plus Jakarta Sans](public/fonts/LICENSE).
