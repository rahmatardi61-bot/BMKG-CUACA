# 05 — Dokumentasi Teknis dan Panduan Instalasi/Integrasi

Keluaran no. 5 dari daftar requirement pengajuan.

Isi: gambaran susunan sistem, cara memasang dari nol, cara menjalankan di server, dan cara
mengintegrasikan layanan ini ke aplikasi lain (widget maupun API).

---

## 1. Gambaran sistem

Sistem terdiri dari dua bagian yang dijalankan dari satu proses: **antarmuka** (Vue) dan
**gateway API** (Node). Gateway berperan sebagai perantara tunggal ke seluruh layanan BMKG.

```
┌──────────────────────────┐
│  Peramban (pengguna)     │
│  Vue 3 + Tailwind        │
└────────────┬─────────────┘
             │  fetch  Authorization: Bearer <token>
             ▼
┌──────────────────────────────────────────────┐
│  Gateway /api/*   (Node, satu proses)        │
│  · verifikasi token (JWKS Keycloak)          │
│  · menyusun bentuk respons (normalisasi)     │
│  · penyeragaman error { error, code, reason} │
└────────────┬─────────────────────────────────┘
             │  server-side, tanpa CORS
             ▼
┌──────────────────────────────────────────────┐
│  Layanan BMKG                                │
│  cuaca · maritim (dataweb) · penerbangan ·   │
│  satelit · berita                            │
│  + layanan internal (kota besar, tempat)     │
└──────────────────────────────────────────────┘
```

### 1.3 Tampilan yang dihasilkan

Dasbor utama — pita peringatan di atas, kartu kondisi utama dengan prakiraan 8 hari,
kartu indeks kenyamanan, dan bagian "Kondisi Terkini":

![Dasbor utama](gambar/dashboard.jpg)

Alasan gateway berada di tengah, bukan memanggil BMKG langsung dari peramban:

| Alasan | Keterangan |
|---|---|
| Sebagian layanan BMKG menutup CORS | Tanpa perantara, peramban menolak responsnya |
| Sebagian memerlukan header/token khusus | Kredensial tidak boleh berada di peramban |
| Bentuk data BMKG tidak seragam | Dinormalisasi sekali di gateway, bukan diulang di tiap klien (web, mobile, widget) |
| Satu tempat untuk menyeragamkan error | Klien hanya perlu menangani satu bentuk error |

### 1.1 Susunan direktori

```
api/        Satu berkas = satu endpoint. Berisi juga katalog, OpenAPI, proxy, dan widget.
lib/        Logika bersama: normalisasi, gerbang token, pembungkus endpoint, parser
            penerbangan, daftar kota, observabilitas, berkas uji.
src/        Antarmuka Vue: halaman, komponen, komposabel, layanan, tipe.
public/     Berkas statis + loader widget (embed.js, bmkg-embed.js) + manifes AI.
embed.html  Titik masuk terpisah untuk halaman widget.
server.mjs  Server produksi: menyajikan hasil build + menjalankan seluruh endpoint.
```

Peran tiap direktori dapat dibaca lebih rinci di `../penjelas/project.md` (dokumen internal).

### 1.2 Modul bersama (`lib/`)

| Berkas | Tanggung jawab |
|---|---|
| `normalize.js` | Mengubah respons mentah BMKG menjadi bentuk yang dijanjikan pada dokumen 04 |
| `http.js` | Pemeriksaan koordinat, bentuk error, preflight CORS |
| `endpoint.js` | Pembungkus endpoint: verifikasi token, tangkap error, bentuk jawaban |
| `upstream.js` | Alamat & header tiap layanan BMKG |
| `jwt.js` | Verifikasi tanda tangan token lewat JWKS |
| `marine.js`, `marine-derive.js` | 9 endpoint maritim `dataweb.bmkg.go.id` |
| `metar.js`, `taf.js`, `sigmet.js` | Pengurai teks laporan penerbangan (OPMET) |
| `aviation-derive.js`, `aviation-stations.js` | Turunan parameter penerbangan + 22 stasiun rujukan |
| `cities.js` | Satu daftar kota untuk seluruh aplikasi |
| `observability.js` | Trace (Zipkin) & log (Loki), opsional |
| `openapi.js` | Penyusun spesifikasi OpenAPI |

---

## 2. Prasyarat

| Kebutuhan | Keterangan |
|---|---|
| Node.js | Versi 22 (LTS) atau lebih baru. Diuji pada 22.22.3 |
| npm | Ikut Node.js |
| Akses jaringan keluar | Ke layanan BMKG dan Keycloak |
| Ruang | Tidak memerlukan basis data. Seluruh data diambil saat diminta |
| Port | `8080` untuk produksi, `5173` untuk pengembangan |

---

## 3. Instalasi

### 3.1 Memasang

```bash
cd bmkg_cuaca
npm install
```

### 3.2 Mengisi konfigurasi

```bash
cp .env.example .env
```

Lalu isi `.env`. Variabel yang **wajib** agar sistem berjalan penuh:

| Variabel | Bila kosong |
|---|---|
| `KEYCLOAK_REALM_URL`, `KEYCLOAK_CLIENT_ID`, `KEYCLOAK_CLIENT_SECRET` | Seluruh endpoint menolak dengan `401` |
| `AVIATION_TOKEN` | Hanya layanan penerbangan yang gagal (`502`) |
| `BACKOFFICE_URL` | Kota besar & tempat sekitar menjawab kosong |

Sisanya (`ZIPKIN_*`, `LOKI_*`, `PORT`, `EMBED_ALLOWED_ORIGINS`) opsional. Rincian tiap
variabel ada di dokumen 04 §1.

### 3.3 Menjalankan mode pengembangan

```bash
npm run dev
```

Buka `http://localhost:5173`. Halaman yang tersedia:

| Alamat | Isi | Akses |
|---|---|---|
| `/` | Dashboard cuaca | Perlu masuk |
| `/traffic` | Peta resmi BMKG — Weather for Traffic | Perlu masuk |
| `/penerbangan` | Peta resmi BMKG — Penerbangan | Perlu masuk |
| `/maritim` | Peta resmi BMKG — Maritim | Perlu masuk |
| `/widgets` | Dokumentasi & pratinjau 26 widget | Perlu masuk |
| `/api-docs` | Dokumentasi API | Perlu masuk |
| `/embed.html?widget=<id>` | Halaman widget tunggal | **Terbuka** (harus, untuk iframe) |

Halaman `/embed.html` sengaja tidak memerlukan login: bila diwajibkan, iframe yang dipasang
di situs mitra akan menampilkan halaman login alih-alih kartu cuaca.

### 3.4 Membangun dan menjalankan produksi

```bash
npm run build          # pemeriksaan tipe (vue-tsc) + bundel
PORT=8080 node server.mjs
```

`npm run build` akan **berhenti dengan error** bila ada kesalahan tipe. Ini disengaja:
hasil build tidak boleh berisi kode yang belum lolos pemeriksaan tipe.

Server produksi menyajikan dua hal dari satu port: berkas hasil build (`dist/`) dan seluruh
endpoint `/api/*`. Seluruh alamat halaman di §3.3 tetap berlaku; alamat yang tidak dikenal
diarahkan ke aplikasi (sehingga menyegarkan halaman `/maritim` tetap membuka halaman yang
sama).

### 3.5 Memeriksa pemasangan berhasil

```bash
curl -s http://localhost:8080/api | head -c 200
```

Jawaban yang diharapkan: katalog JSON berisi daftar endpoint. Bila muncul
`{"error":"...","code":"UNAUTHORIZED",...}`, konfigurasi Keycloak belum benar.

---

## 4. Integrasi

Ada dua cara memakai sistem ini dari aplikasi lain.

### 4.1 Integrasi widget (iframe + loader)

Widget adalah kartu siap pakai yang ditempel di halaman mitra. Tersedia **26 widget**
(daftar: `GET /api/widget-catalog`, pratinjau: `/widgets`).

```html
<!-- 1. Satu wadah per widget -->
<div data-bmkg-widget="current" data-city="DKI Jakarta" data-theme="dark"></div>

<!-- 2. Satu loader untuk semua widget di halaman -->
<script src="https://<domain-anda>/bmkg-embed.js"></script>
<script>
  BmkgWidget.init({
    token: '<token-dari-backend-anda>',   // wajib
    origin: 'https://<domain-anda>'       // opsional; default: asal script dimuat
  });
</script>
```

Sifat integrasi ini:

| Hal | Keterangan |
|---|---|
| Pemisah widget | Parameter `?widget=<id>` pada satu halaman yang sama |
| Jumlah script | Satu loader dipakai bersama seluruh widget di halaman |
| Token | Dibuat **backend mitra** (grant `client_credentials`), tidak pernah di peramban |
| Penyesuaian tinggi | Otomatis melalui `postMessage`, tidak perlu diatur manual |
| Isolasi gaya | iframe, sehingga CSS mitra dan CSS widget tidak saling merusak |

Pilihan kota dibatasi daftar tertutup (10 kota) agar widget tidak pernah menampilkan angka
dari kota yang tidak dikenal.

Tiga contoh widget yang dipasang dengan cara di atas (tema gelap dan terang):

| Widget | Tampilan |
|---|---|
| `current` — kondisi saat ini + prakiraan 7 hari | ![Widget current](gambar/widget-current.jpg) |
| `current-detail` — rincian delapan nilai | ![Widget current-detail](gambar/widget-current-detail.png) |
| `forecast` — prakiraan per jam + grafik suhu | ![Widget forecast](gambar/widget-forecast.png) |

Setiap widget dirender di dalam iframe selebar 420 px, sehingga tampilannya tidak
terpengaruh gaya halaman mitra. Tinggi iframe menyesuaikan isi secara otomatis.

### 4.2 Integrasi API (aplikasi sendiri)

Untuk aplikasi yang ingin menampilkan datanya sendiri (mis. aplikasi Android atau dasbor
internal), gunakan endpoint `/api/*` secara langsung.

**Langkah 1 — ambil token di server aplikasi Anda:**

```
POST <KEYCLOAK_REALM_URL>/protocol/openid-connect/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials
&client_id=<KEYCLOAK_CLIENT_ID>
&client_secret=<KEYCLOAK_CLIENT_SECRET>
```

**Langkah 2 — panggil endpoint dengan token tersebut:**

```bash
curl -s "https://<domain-anda>/api/weather/current?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <access_token>"
```

Aturan yang perlu diikuti saat integrasi:

| Aturan | Sebab |
|---|---|
| Token diambil di server, bukan di aplikasi klien | `client_secret` tidak boleh tersebar |
| Jangan menyimpan hasil respons sebagai data resmi jangka panjang | Data cuaca BMKG berubah; selalu ambil saat dibutuhkan |
| Tangani `UPSTREAM_ERROR` (502) sebagai "data tidak tersedia" | Sistem tidak mengarang angka pengganti |
| Bedakan `null` dari `0` | `visibility: null` berarti sumber tidak menyediakan nilai, bukan nol kilometer |
| `observation.derived` diberi label turunan | `feelLike` & `uvIndex` dihitung sistem ini, bukan diukur BMKG |

### 4.3 Integrasi halaman peta BMKG

Halaman `/traffic`, `/penerbangan`, dan `/maritim` menampilkan peta resmi BMKG di dalam
iframe. Ketiganya sudah terpasang dan akan tampil begitu alamat sistem ini diizinkan oleh
layanan BMKG yang bersangkutan.

Keadaan per saat dokumen ini disusun:

| Halaman | Alamat sumber | Keadaan |
|---|---|---|
| `/maritim` | `maritim.bmkg.go.id/inawis` | Tampil |
| `/traffic` | `signature.bmkg.go.id/dwt` | Menunggu izin akses |
| `/penerbangan` | `inasiam.bmkg.go.id` | Menunggu izin akses |

Selama masih menunggu, halaman tetap dapat dibuka dan menyediakan tombol menuju alamat
aslinya. Tidak ada perubahan kode yang diperlukan setelah izin diberikan.

---

## 5. Batasan yang diketahui

Disampaikan terbuka agar tidak menjadi temuan pada saat pemeriksaan.

| Batasan | Sebab | Akibat pada pengguna |
|---|---|---|
| Dua halaman peta BMKG belum tampil di dalam halaman | Layanan tersebut membatasi akses dan menolak ditampilkan di dalam halaman lain | Tombol menuju alamat asli disediakan |
| Data tempat sekitar baru tersedia untuk satu wilayah | Sumber internal baru memuat data tersebut untuk wilayah itu | Wilayah lain menampilkan daftar kosong, bukan data karangan |
| Sebagian nilai berasal dari sumber yang tidak menerbitkan API | Contoh: prakiraan kecamatan | Ditandai pada antarmuka, tidak disamarkan sebagai data resmi |
| Tidak ada SLA dari layanan BMKG | Layanan publik BMKG tidak menjanjikan ketersediaan | Kegagalan diteruskan apa adanya sebagai `502` dengan alasan |

---

## 6. Pemeliharaan

| Kegiatan | Perintah |
|---|---|
| Pemeriksaan tipe | `npm run build` (bagian `vue-tsc`) |
| Uji normalisasi & pengurai | `node lib/normalize.check.js` dan `node lib/*.check.js` |
| Melihat daftar endpoint yang aktif | `curl -s http://localhost:8080/api` |
| Spesifikasi OpenAPI | `http://localhost:8080/api/v3/api-docs` |
| Daftar widget | `http://localhost:8080/api/widget-catalog` |

Menambah endpoint baru: buat satu berkas di `api/`, endpoint otomatis terdaftar (server
memindai direktori `api/`), lalu tambahkan satu baris pada katalog `api/index.js`.
