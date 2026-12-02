# 07 — Hasil Pengujian dan Perbaikan

Keluaran no. 7 dari daftar requirement pengajuan.

Dokumen ini memuat tiga hal: **apa yang diuji beserta hasilnya**, **apa yang ditemukan lalu
diperbaiki** (dengan sebab dan bukti), dan **apa yang belum diuji** — disebutkan terbuka
agar tidak menjadi temuan pada saat pemeriksaan.

Seluruh angka di §1 dapat diperiksa ulang sendiri; perintahnya ada di §5.

---

## 1. Hasil pengujian otomatis

Pengujian dijalankan tanpa jaringan — memakai rekaman respons mentah BMKG yang tersimpan di
`lib/fixtures/raw/`. Dengan begitu hasilnya dapat diulang kapan saja, termasuk ketika
layanan BMKG sedang tidak dapat diakses.

Hasil di bawah dijalankan pada **2 Desember 2026**, bersamaan dengan perekaman ulang contoh
respons di dokumen 06 (layanan BMKG dalam keadaan hidup saat itu).

| Berkas uji | Cakupan | Hasil |
|---|---|---|
| `lib/normalize.check.js` | Kesetaraan bentuk respons: hasil gateway vs keluaran adaptor lama, atas data mentah yang sama | **93 / 93 lolos** |
| `lib/metar.check.js` | Pengurai laporan cuaca penerbangan (METAR/SPECI) | **89 / 89 lolos** |
| `lib/taf.check.js` | Pengurai prakiraan penerbangan (TAF), termasuk `TEMPO`/`BECMG`/`FM`/`PROB30`/`PROB40` | **32 / 32 lolos** |
| `lib/sigmet.check.js` | Penyaring buletin SIGMET: pembatalan `CNL` dan yang kedaluwarsa dibuang | **17 / 17 lolos** |
| `lib/aviation-stations.check.js` | Tabel 22 bandara rujukan + batas radius 100 km | **26 / 26 lolos** |
| **Jumlah** | | **257 pemeriksaan, seluruhnya lolos** |

Pemeriksaan tipe dan build:

| Langkah | Perintah | Hasil |
|---|---|---|
| Tipe TypeScript + Vue | `npm run build` (bagian `vue-tsc`) | Lolos tanpa kesalahan |
| Bundel produksi | `npm run build` (Vite) | Lolos, 74 berkas hasil, selesai ± 2,4 detik |
| Ukuran bundel utama | — | `vendor` 252 kB (82,9 kB gzip), `main` 146 kB (45,5 kB gzip) |

Build sengaja **gagal** bila ada kesalahan tipe. Ini penjagaan, bukan ketidaknyamanan: kode
yang belum lolos pemeriksaan tipe tidak boleh ikut terkirim.

---

## 2. Cakupan pengujian per bidang

| Bidang | Ada uji otomatis | Bukti lain |
|---|---|---|
| Normalisasi cuaca (current, forecast, alerts, sun-times, nowcast, amandemen, suhu mingguan, siklon) | Ya — 93 pemeriksaan | Perbandingan langsung dengan respons mentah BMKG |
| Maritim (9 endpoint `dataweb`) | Tidak (uji manual) | Tangkapan layar peta & kartu maritim |
| Penerbangan (METAR/SPECI, TAF, SIGMET, 22 bandara) | Ya — 164 pemeriksaan | Tangkapan layar halaman penerbangan & widget |
| Widget embed (26 widget) | Uji tampilan otomatis | 26 berkas tangkapan layar, satu per widget |
| Gerbang token (4 pintu) | Uji manual | Daftar di §3.6 |
| Kesetaraan angka sebelum/sesudah refactor | Ya — bagian dari 93 pemeriksaan | Patokan hasil adaptor lama disimpan sebagai `lib/fixtures/expected.json` |
| Beban/kinerja | **Belum** | — |
| Keamanan menyeluruh (penetrasi) | **Belum** | — |

Kejujuran yang perlu dicatat: uji otomatis menutup **bentuk data**, bukan seluruh perilaku
layanan. Ketersediaan layanan BMKG tidak berada dalam kendali sistem ini, sehingga tidak
dapat dijanjikan lewat uji.

---

## 3. Temuan dan perbaikan

Seluruh butir di bawah adalah cacat yang **ditemukan saat pengujian/peninjauan** dan sudah
diperbaiki. Ditulis lengkap dengan sebabnya, karena banyak di antaranya bukan salah tulis
kode melainkan salah asumsi terhadap data BMKG.

### 3.1 Nilai kosong tampil sebagai nol

| Hal | Keterangan |
|---|---|
| **Gejala** | Kartu menampilkan "Jarak pandang 0 km — udara cerah bersih". Dua pernyataan itu saling bertentangan |
| **Sebab** | Sumber mengirim `visibility: null` (tidak tersedia), lalu adaptor menulis `o.visibility ?? 0`. Nol dianggap "tidak ada data" |
| **Perbaikan** | Nilai kosong ditampilkan sebagai `—` (pudar), bukan `0`. Perbaikan dilakukan di komponen terkait agar widget lain tidak ikut berubah perilakunya |
| **Bukti** | Tangkapan layar sebelum/sesudah pada `docs/artifacts/screenshots/current-weather/` |

### 3.2 Blok foto tempat hilang seluruhnya

| Hal | Keterangan |
|---|---|
| **Gejala** | Detail lokasi pada kartu "Aktivitas Sekitar" tampil tanpa satu pun gambar |
| **Sebab** | Sumber tidak mengirim `images[]` untuk wilayah tersebut (larik kosong), sedangkan tampilan memakai `v-if="imageUrl"` sehingga seluruh blok foto tidak dirender — bukan jatuh ke gambar cadangan |
| **Perbaikan** | Satu sumber gambar cadangan dipakai bersama oleh kartu dan panel detail. Blok foto **selalu** dirender |
| **Bukti** | 9 gambar cadangan tampil di daftar + 1 di panel detail; diperiksa `naturalWidth` = 300 |

### 3.3 Koordinat tempat bisa jatuh ke titik nol

| Hal | Keterangan |
|---|---|
| **Gejala** | Berpotensi seluruh penanda peta menumpuk di koordinat 0,0 |
| **Sebab** | Sumber mengirim `coordinates: [bujur, lintang]` (urutan GeoJSON), sedangkan bentuk yang dijanjikan adalah `lat`/`lng`. Menerima satu bentuk saja berarti bentuk lainnya dibuang **diam-diam** |
| **Perbaikan** | Endpoint menerima **kedua** bentuk. `lat`/`lng` menang bila keduanya ada. Urutan `[bujur, lintang]` tidak boleh tertukar |
| **Bukti** | 4 kasus diuji: bentuk baru ✓, bentuk lama ✓, keduanya ada ✓, kosong ✓ |
| **Dampak** | Nol konsumen di aplikasi yang masih membaca bentuk lama |

### 3.4 Contoh respons di panel pengembang rusak saat dipotong

| Hal | Keterangan |
|---|---|
| **Gejala** | Contoh JSON terpotong di tengah sehingga tidak bisa dibaca maupun disalin |
| **Sebab** | Teks dipotong 1.000 karakter **sebelum** diuraikan, sehingga struktur JSON-nya rusak |
| **Perbaikan** | Teks diuraikan dulu, diindentasi, **baru** dipotong. Tombol salin tetap memberikan respons mentah (bisa dipakai ulang di `curl`/`jq`) |

### 3.5 Kolom tabel audit melampaui batas tinggi Excel

| Hal | Keterangan |
|---|---|
| **Gejala** | 6 baris pada berkas audit tidak dapat ditampilkan penuh; Excel memotongnya |
| **Sebab** | Batas tinggi baris Excel adalah **409 pt**; isi kolom melebihi batas itu |
| **Perbaikan** | Anggaran panjang kolom ditetapkan (2.200 karakter), isi contoh dibatasi. Hasil: tinggi maksimum **394 pt** |
| **Bukti** | 25 gambar, 11 kolom, `max_column` = 11, seluruh kolom URL terisi |

### 3.6 Permintaan tanpa token tidak ditolak seragam

| Hal | Keterangan |
|---|---|
| **Gejala** | Sebagian pintu masih dapat dimintai data tanpa token sah |
| **Sebab** | Verifikasi dilakukan di beberapa pintu secara terpisah, bukan satu gerbang |
| **Perbaikan** | Empat pintu dijaga: pembuatan token, pengiriman loader, verifikasi token, dan proxy data. Verifikasi tanda tangan memakai JWKS Keycloak (masa simpan 10 menit) |
| **Bukti** | Uji manual: tanpa token → `401`; token kedaluwarsa → `401`; token sah → data |

### 3.7 Tab menu tidak tercermin pada alamat halaman

| Hal | Keterangan |
|---|---|
| **Gejala** | Berpindah menu tidak mengubah alamat; menyegarkan halaman selalu kembali ke dasbor. Halaman tidak dapat disimpan sebagai penanda maupun dibagikan |
| **Sebab** | Keadaan menu hanya disimpan di memori, tidak ditulis ke riwayat peramban |
| **Perbaikan** | Setiap menu punya alamat sendiri; tombol maju/mundur peramban ikut bekerja; alamat lama dirapikan otomatis |
| **Bukti** | Diuji: pindah menu → alamat berubah; menyegarkan di `/penerbangan` tetap di halaman itu; tombol mundur kembali ke `/` |

### 3.8 Parameter koordinat kosong dianggap titik nol

| Hal | Keterangan |
|---|---|
| **Gejala** | Permintaan tanpa `lat`/`lon` dijawab data wilayah lain, bukan ditolak |
| **Sebab** | Nilai kosong dikonversi menjadi `0`, dan `0,0` adalah titik di laut lepas yang tampak seperti koordinat sah |
| **Perbaikan** | Parameter kosong ditolak `400` dengan alasan yang jelas; batas nilai diperiksa (−90…90, −180…180) |

### 3.9 Label tingkat ultraviolet hanya dua tingkat

| Hal | Keterangan |
|---|---|
| **Gejala** | Indeks UV 9 dan UV 3 sama-sama berlabel "Sedang" — informasi yang salah bagi pengguna |
| **Sebab** | Hanya dua cabang: `>= 8` → "Sangat Tinggi", selain itu "Sedang" |
| **Perbaikan** | Lima tingkat sesuai skala resmi: Rendah, Sedang, Tinggi, Sangat Tinggi, Ekstrem |

### 3.10 Cacat tampilan setelah peninjauan visual

Ditemukan dari pemeriksaan tangkapan layar, bukan dari kode.

**Sebelum** — delapan kartu, masing-masing dengan ilustrasi sendiri (lebar 420 px):

<img src="gambar/sebelum-refactor.jpg" alt="Sebelum: delapan kartu" width="300">

**Sesudah** — satu kartu, delapan nilai tetap lengkap (lebar 420 px):

<img src="gambar/widget-current-detail.png" alt="Sesudah: satu kartu" width="300">

Yang kelihatan pada tangkapan "sebelum": teks "Suhu udara saat ini" menabrak bukit hijau, dan
"0 km" berdampingan dengan keterangan "udara cerah bersih". Keduanya hilang setelah refactor,
sementara kedelapan nilai tetap ada.

| Temuan | Perbaikan |
|---|---|
| Delapan kartu cuaca masing-masing dengan ilustrasi sendiri — delapan titik fokus bersaing di lebar 420 px, teks bertumpuk ilustrasi | Digabung menjadi satu kartu, delapan nilai tetap lengkap |
| 28 kelas animasi berjalan bersamaan tanpa kendali | Dihapus; sisa dua transisi biasa yang hanya aktif saat nilai berubah |
| Dua belas gambar ilustrasi adegan memakan ruang tanpa menambah informasi | Dihapus; memakai ikon yang sama di seluruh kartu |
| Enam warna aksen berbeda membuat satu kartu terasa seperti delapan produk | Warna hanya dipakai untuk status, bukan hiasan |
| Baris petunjuk di panel pengembang melebar sehingga tombol terlempar ke baris berikutnya | Tata letak baris dibuat satu garis dengan batas lebar |

---

## 4. Ringkasan perbaikan

| Kategori | Jumlah temuan | Seluruhnya diperbaiki |
|---|---|---|
| Kesalahan pembacaan data BMKG (null, urutan koordinat, bentuk larik) | 4 | Ya |
| Kesalahan gerbang/keamanan | 2 | Ya |
| Kesalahan parameter/navigasi | 2 | Ya |
| Kesalahan tampilan/label | 3 | Ya |
| **Jumlah** | **11** | **Ya** |

---

## 5. Cara memeriksa ulang

```bash
# 1. Seluruh uji tanpa jaringan (harapan: 93, 89, 32, 17, 26 — semua lolos)
node lib/normalize.check.js
node lib/metar.check.js
node lib/taf.check.js
node lib/sigmet.check.js
node lib/aviation-stations.check.js

# 2. Pemeriksaan tipe + bundel produksi (harapan: "built in ...")
npm run build

# 3. Katalog endpoint aktif
PORT=8080 node server.mjs &
curl -s http://localhost:8080/api | head -c 300

# 4. Gerbang token: tanpa header harus 401
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:8080/api/weather/current?lat=-6.2&lon=106.8"

# 5. Parameter kosong harus 400
curl -s "http://localhost:8080/api/weather/current" -H "Authorization: Bearer <TOKEN>"
```

---

## 6. Belum diuji

Disampaikan terbuka:

| Bidang | Alasan |
|---|---|
| Uji beban / jumlah permintaan serentak | Belum ada target kapasitas yang ditetapkan |
| Uji penetrasi keamanan | Belum dilakukan pihak ketiga |
| Uji peramban lama (Internet Explorer dsb.) | Sasaran hanya peramban modern |
| Ketersediaan jangka panjang | Bergantung pada layanan BMKG yang tidak memberi jaminan tingkat layanan |
| Maritim otomatis | Uji masih manual (tangkapan layar), belum ada berkas uji seperti penerbangan |
| Perangkat bergerak sungguhan | Tangkapan layar memakai penyaji peramban, bukan perangkat fisik |
