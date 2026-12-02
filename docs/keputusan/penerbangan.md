# Keputusan: data penerbangan live

> **SELESAI (1 Des 2026).** Disimpan sebagai catatan: kenapa tiap sektor diberi/tidak diberi
> data nyata, peta ICAO, dan keputusan produk yang diambil.

Bekal faktualnya di `docs/penjelas/penerbangan.md` (endpoint, parameter, hasil uji token, kuota).
Dokumen ini isinya **analisis + urutan pekerjaan** saat dikerjakan.

## 1. Analisis: mana yang bisa live, mana yang tidak

Drawer `aviation-advisor` punya 4 jenis sektor. Sumber datanya:

| Sektor | Di data statis sekarang | Bisa live? | Sumber |
|---|---|---|---|
| `commercial` (11 kota) | visibilitas, angin, ceiling, kategori VFR/MVFR/IFR/LIFR, suhu/embun, QNH | **Ya, hampir seluruhnya** | METAR + TAF |
| `sigmet` (Jakarta, Medan) | "SIGMET WS-JKT aktif SEV TURB FL180–FL380", "AIRMET IFR" | **Sebagian** | SIGMET ada; **AIRMET tidak ada di API** |
| `cargo` (Batam) | sama seperti commercial | Ya, datanya sama | METAR (tidak ada info kargo) |
| `pirep` (Surabaya) | "Wind shear dilaporkan PIREP di short final RWY 25L" | **Tidak** | Tidak ada endpoint PIREP → **sektor dihapus** |

Artinya: **2 dari 4 sektor bisa diberi data nyata**, 1 setengah, 1 tidak bisa sama sekali.

### Masalah utama: angka operasional di data statis itu karangan

Contoh nyata dari `src/data/aviationAdvisorData.ts` (Jakarta):

```
{ label: 'Visibilitas Landas', value: '9.000 m (Sangat Baik)' }
{ label: 'Angin RWY 25L/R',   value: '270° / 14 kt (Gust 22 kt)' }
{ label: 'Ceiling',           value: 'FEW020 — 2.000 ft' }
SIGMET WS-JKT aktif: Severe Turbulence FL180-FL380 di atas Laut Jawa.
```

Tidak satu pun berasal dari sumber data. Padahal ini tampil sebagai informasi operasional
penerbangan, lengkap dengan angka, runway, dan ketinggian. **Ini alasan terkuat proyek ini**:
bukan menambah fitur, tapi mengganti angka karangan dengan METAR yang benar-benar terbit.

Kabar baiknya: parameter statis itu **labelnya persis sama** dengan yang bisa diturunkan dari
METAR (visibilitas, angin, ceiling, kategori). Jadi tidak perlu mendesain ulang UI — cukup
ganti sumber nilainya.

### Kode ICAO: 11 kota kita

| Kota | ICAO | Status |
|---|---|---|
| DKI Jakarta | WIII (Soekarno-Hatta) | hidup · juga ada WIHH (Halim) |
| Surabaya | WARR (Juanda) | hidup |
| Bandung | WICC (Husein Sastranegara) | hidup |
| Medan | WIMM (Kualanamu) | hidup |
| Makassar | WAAA (Sultan Hasanuddin) | hidup |
| Denpasar | WADD (Ngurah Rai) | hidup |
| Semarang | **WIIS → mati** | **perbaiki jadi WAHS** |
| Manado | WAMM (Sam Ratulangi) | hidup |
| Palembang | WIPP (SMB II) | hidup |
| Pekanbaru | WIBB (Sultan Syarif Kasim II) | hidup |
| Batam | WIDD (Hang Nadim) | hidup |

Tambahan yang sudah ada di data statis tapi bukan kota kita: `WAHH` (YIA), `WAHI`
(Adisutjipto), `WAHQ` (Solo), `WAHL`, `WADL`, `WAOO`, `WARI`, `WATT`, `WALL`, `WAJJ` (Jayapura).

### FIR untuk SIGMET: hanya 2 di Indonesia

`WIIF` (Jakarta) dan `WAAF` (Ujung Pandang) — terverifikasi dari `/sigmet?db=ID`.
Pemetaan kota → FIR: Jawa/Sumatera/Kalimantan → `WIIF`; Sulawesi/Maluku/Papua → `WAAF`.
**Denpasar (Bali) belum dipastikan** — perlu dicek ke BMKG, bukan ditebak.

Satu hari ada ~63 bulletin untuk 2 FIR, dan **banyak yang berupa pembatalan**
(`... FIR CNL SIGMET 05 300515/300915=`). Menampilkan daftar mentah = menampilkan
peringatan yang sudah dibatalkan. Perlu aturan saring, bukan `.filter(Boolean)`.

### Kuota

100 request/menit, trafik dev 1–3 orang bersamaan. **Tanpa cache (opsi 1)** — sesuai aturan
"gateway tidak menyimpan respons". Pengaman: satu aksi pengguna = satu panggilan, tanpa retry
otomatis; `429` dari BMKG → `502` ke browser.

## 2. Rencana kerja (bertahap, tiap tahap bisa berhenti)

### Tahap 0 — perbaikan kecil (bisa sekarang, tanpa API)

- `src/data/aviationAdvisorData.ts`: `WIIS` → `WAHS` (Semarang).
- Putuskan nasib klaim yang tidak ada sumbernya (lihat §3) — minimal beri label.

### Tahap 1 — gateway METAR + parser

Berkas baru:

- `api/aviation/metar.js` — `GET /api/aviation/metar?icao=WIII`
  Pakai `defineEndpoint()` yang sudah ada (preflight, gerbang token, error seragam).
  Validasi `icao`: 4 huruf A–Z. Ambil record **terbaru** (ingat: respons upstream tidak urut).
- `lib/aviation.js` — `metar()` di `lib/upstream.js` (host + Bearer dari `AVIATION_TOKEN`).
- `lib/metar.js` — parser `data_text` → `{ wind:{dir,speedKt,gustKt,variation}, visibilityM,
  weather:[], clouds:[{cover,baseFt}], tempC, dewpointC, qnhHpa, trend }` + `flightCategory()`
  (VFR/MVFR/IFR/LIFR).
- `lib/metar.check.js` — assert dengan contoh **nyata** yang sudah tertangkap (bukan karangan):
  ```
  METAR WIII 300730Z 35006KT 280V060 8000 SCT020 29/25 Q1010 NOSIG=
  METAR WAAA 300700Z 09008KT 8000 -RA FEW017CB SCT018 26/25 Q1011 RETS NOSIG RMK CB IN APCH=
  METAR WARI 300730Z 18018KT 2000 TSRA FEW015CB SCT017 33/23 Q1011 RMK CB ...=
  METAR WIDD 300700Z VRB02KT 9999 SCT014 29/25 Q1011 NOSIG=
  METAR WIIS ... (kode mati → harus jadi error yang jelas, bukan crash)
  ```

Kontrak: tambahkan ke `docs/api-contract.md` (tabel endpoint 17 → 18, aturan yang sama:
tanpa versi di URL, error `{error,code,reason}`, tanpa cache, upstream mati → `502`).

Bukti selesai: `node lib/metar.check.js` lolos; `curl` endpoint mengembalikan angka hasil
parse, bukan `data_text` mentah; tanpa token → `401`.

### Tahap 2 — drawer penerbangan jadi hidup ✅ (30 Nov 2026)

Selesai: `lib/aviation-derive.js` (+ 22 pemeriksaan di `lib/metar.check.js`),
`AviationAdvisorDrawer.vue` mengambil `GET /api/aviation/metar` saat dibuka.

- Sektor `commercial`/`cargo`: 6 kartu parameter, kategori, skor risiko, deskripsi, dan
  "Status Cuaca" semuanya dari METAR. Teks karangan (`TEMPO TS 1300-1700Z`, angka runway)
  tidak lagi tampil di sektor ini.
- Sektor `sigmet`/`pirep`: dulu berlabel "data contoh" (sejak tahap 3–4: SIGMET live, PIREP dihapus).
- Banner menampilkan stasiun, jam WIB, jam UTC, umur laporan; kuning bila > 90 menit.
- Gagal/ kosong → alasan + tombol "Coba lagi", dan dinyatakan angka di bawah = contoh.
- Jakarta kini WIHH (Halim) di data statis juga, bukan hanya di pemilihan otomatis.
- Judul header memakai stasiun live, supaya tidak ada dua nama bandara di satu layar.

Keputusan turunan: skor risiko = basis kategori (VFR 10 / MVFR 35 / IFR 65 / LIFR 85)
+ angin ≥15 kt +5, ≥25 kt +10, petir +10, visibilitas <3.000 m +5, dibatasi 100.
Status kartu: visibilitas 8.000/5.000/1.600 m; ceiling 3.000/1.000/500 ft;
angin 12/20/25 kt. Semua ambang ditulis di `lib/aviation-derive.js`, bukan di template.

### Tahap 2 (catatan awal)

- `AviationAdvisorDrawer.vue`: saat dibuka, ambil METAR untuk ICAO kota terpilih.
  Ganti nilai `parameters` + `category` + `riskScore` dari hasil parse.
- Tampilkan **jam observasi** (`observed_time` WIB) dan penanda bila data lebih tua dari
  ~1 jam. Jangan sembunyikan kebasian.
- Kalau gagal: tetap tampilkan isi statis, **dengan label jelas** "data live tidak tersedia".
- `sopSteps` + `emergencyContacts` tetap statis — itu panduan, bukan data cuaca.
- `riskScore`/`riskLevel`: turunan kita dari kategori + angin + visibilitas. Tandai sebagai
  turunan (aturan kontrak yang sudah ada: `derived` bukan BMKG).

Bukti selesai: buka drawer Jakarta → angka cocok dengan METAR terakhir; buka Semarang →
memakai WAHS; matikan jaringan → muncul versi statis berlabel.

### Tahap 3 — sektor SIGMET ✅ (30 Nov 2026)

Selesai: `lib/sigmet.js` (+ `lib/sigmet.check.js`, 17 pemeriksaan),
`api/aviation/sigmet.js`, dan sektor SIGMET di drawer.

Hasil nyata saat dikerjakan: **9 SIGMET berlaku** untuk Indonesia — 3 abu vulkanik
(Semeru, Ibu, Dukono) dan 6 thunderstorm; **17 bulletin pembatalan** dan **40 kedaluwarsa**
dibuang. Tanpa penyaring ini, 57 dari 66 bulletin akan tampil sebagai "peringatan aktif".

Sektor SIGMET kini: banner jumlah aktif per FIR + waktu pemeriksaan + jumlah yang dibuang;
kartu per FIR; daftar bulletin berisi fenomena, level, masa berlaku, dan teks resminya.
Label "data contoh" tidak dipakai lagi: PIREP dihapus (1 Des 2026).

**Belum:** sektor SIGMET hanya ada di data statis untuk 2 kota (Jakarta, Medan). SIGMET itu
per-FIR, jadi kota lain seharusnya juga bisa melihatnya — perlu sektor SIGMET untuk semua
kota (data nasional), dikerjakan bersama TAF.

### Tahap 3 (catatan awal)

- `api/aviation/sigmet.js` — `?fir=WIIF` (atau `?city=` → FIR).
- `lib/sigmet.js` — saring: hanya `valid_from <= sekarang <= valid_until`, buang yang
  mengandung `CNL SIGMET`, dan buang sequence yang dibatalkan record lain.
  `WS` = cuaca signifikan, `WV` = abu vulkanik, `WC` = siklon tropis.
- Sektor `sigmet` di drawer memakai data ini; `AIRMET` dihapus atau diberi label
  "tidak tersedia dari API".

Bukti selesai: jumlah peringatan aktif cocok dengan hitungan manual dari respons mentah;
tidak ada entri `CNL` yang lolos.

### Tahap 4 — TAF jadi saran ✅ (30 Nov 2026)

Selesai: `lib/taf.js` (+ `lib/taf.check.js`, 32 pemeriksaan), `api/aviation/taf.js`,
dan baris prakiraan di drawer.

Contoh nyata (WIHH, 30 Nov): TAF berlaku sampai 01/12 13:00 WIB, 2 periode perubahan:

```
Prakiraan TEMPO 30/11 15:00–18:00 WIB: thunderstorm + hujan (TSRA), jarak pandang 3.000 m, awan FEW 1.600 ft, angin 140° 13 kt.
Prakiraan BECMG 30/11 20:00–22:00 WIB: kabut asap (HZ), jarak pandang 4.000 m, angin 210° 10 kt.
```

Kalimat prakiraan karangan (`TEMPO TS 1300-1700Z`) tidak dipakai lagi. `lib/metar.js`
dipecah: `scanGroup()` sekarang dipakai METAR & TAF (72 uji METAR tetap lolos).

### Tahap 4 (catatan awal)

- `api/aviation/taf.js` + `lib/taf.js`: ambil periode `TEMPO`/`BECMG` → `advisories`
  (mis. "TEMPO 3010/3014: 3000 m TSRA FEW018CB" → "Potensi thunderstorm 17:00–21:00 WIB").
- Ini yang menggantikan kalimat karangan "TEMPO TS 1300-1700Z" di data statis.

### Tahap 5 — kartu `activity-aviation` ✅ (30 Nov 2026)

Selesai, termasuk SPECI:

- Kartu ringkas `activity-aviation` (dashboard & widget) mengambil METAR bandara
  terdekat. Isinya: `METAR WAHS · 16:30 WIB` + chip kategori (VFR/MVFR/IFR/LIFR) +
  visibilitas · angin · ceiling. Kalimatnya juga dari METAR, bukan narasi cuaca kota —
  dua sumber bisa bertentangan (kota "hujan", landasan 8 km).
- Chip visibilitas kota disembunyikan bila METAR ada, supaya tidak ada dua angka berbeda.
- **SPECI** dipakai: upstream `/metar-speci/{icao}` mengembalikan METAR (SA) **dan** SPECI
  (SP) sekaligus, jadi tidak menambah permintaan. Drawer menampilkan SPECI sebagai baris
  bahaya bila umurnya ≤ 120 menit. SPECI memang jarang (6 di seluruh Indonesia hari itu),
  jadi ini benar-benar penanda "kondisi berubah".
- Angin `00000KT` dibaca "Tenang (0 kt)", bukan "0° · 0 kt".

### Tahap 5b — `GET /api/aviation/summary` ✅ (30 Nov 2026)

22 bandara daftar kita dalam **satu** permintaan upstream (multi-ICAO), jadi 1 kuota
untuk seluruh Indonesia — bukan 22. Isi per baris: `category`, `visibilityM`, `windKt`,
`weather`, `ceilingFt`, `speciAt`. Ini bekal untuk peta/daftar penerbangan (tahap 6) dan
untuk klien mobile. Belum ada UI yang memakainya.

Temuan dari data nyata: stasiun **WAHI** mengirim `METAR COR WAHI …` (koreksi). Parser
sebelumnya mengira `COR` adalah kode stasiun → gagal baca. Sekarang `COR`/`AMD` dilewati,
ditandai `corrected: true`, dan bila laporan asli + koreksi punya waktu sama, koreksi menang.

### Tahap 5 (catatan awal)

- Visibilitas di kartu diambil dari METAR (bukan `weather/current` yang biasa), tambah
  kategori VFR/MVFR. Kecil, tapi membuat kartu ringkas itu jujur.

### Tahap 6 — halaman "Penerbangan" ✅ (30 Nov 2026, versi pertama)

`src/pages/AviationPage.vue`, rute `/penerbangan` (juga tab Penerbangan di menu header;
`App.vue` memilih tab dari path).

Isi: ringkasan kategori (VFR/MVFR/IFR/LIFR + "tanpa laporan"), daftar 22 bandara
(kategori, visibilitas, angin, cuaca, waktu diamati), blok SIGMET aktif, dan detail
per baris saat diklik (kartu parameter, METAR mentah, baris prakiraan TAF, SPECI).

Biaya: **1** permintaan `summary` + **1** `sigmet` saat halaman dibuka; detail per baris
2 permintaan (`metar` + `taf`) hanya saat barisnya diklik.

Temuan dari data nyata: stasiun otomatis (mis. **WAHL** Cilacap) mengirim
`METAR WAHL 301000Z AUTO VRB02KT //// ////// 26/25 Q1011=` — visibilitas & awan tidak
dilaporkan (`////`). Parser dulu menganggapnya **VFR** (terlihat aman padahal datanya
tidak ada). Sekarang kategori `null` → tampil "—" dan chip "TANPA LAPORAN".

Pengaman jarak: titik yang lebih dari **100 km** dari bandara terdekat tidak lagi memakai
cuaca bandara itu. Endpoint mengembalikan `withinRange: false`, `metar: null`, dan `note`
yang menyebut bandara terdekat + jaraknya; kartu ringkas jatuh ke cuaca kota dengan
keterangan. 11 kota BE diuji semua dalam jangkauan (5–24 km).

Penanda dev (API BOX MARKER) diperbarui: `aviation-advisor` kini **campuran** (METAR/TAF/
SIGMET live), kartu `weather-activity` mencantumkan METAR/TAF,
dan halaman `/penerbangan` punya penanda sendiri. Empat definisi API baru:
`aviation-summary`, `aviation-metar`, `aviation-taf`, `aviation-sigmet`.

**Belum:** pintu masuk navigasi masih di balik klik logo (tidak ada ikon menu di header).

### Tahap 6 (catatan awal)

**Belum.** Tunggu tahap 1–5 stabil. Tab ini sekarang `UnderMaintenance`, dan membangunnya
sebelum datanya benar hanya memindahkan masalah.

## 3. Keputusan yang sudah diambil (30 Nov 2026)

| Pertanyaan | Keputusan |
|---|---|
| Data mock | **Dihapus sebisa mungkin.** Yang tampil harus berasal dari respons API. Nilai turunan (kategori, riskScore) tetap boleh ada tapi wajib ditandai turunan |
| Ambang VFR/MVFR/IFR/LIFR | Pakai ambang ICAO/FAA (vis >8 km & ceiling >3.000 ft untuk VFR) karena rujukan BMKG belum ada. **Dicatat sebagai pilihan kita** di `docs/api-contract.md` §Penerbangan, gampang diganti kalau BMKG memberi ambangnya |
| Sektor `pirep` | **Dihapus** (1 Des 2026) — BMKG tidak menerbitkan laporan pilot lewat API |
| Nama "SIGMET & AIRMET" | AIRMET tidak ada di API. Tetap akan ditandai saat tahap 3 |
| Jakarta pakai bandara mana | **WIHH Halim Perdanakusuma**, sampai ada perintah lain. Kebetulan konsisten dengan pemilihan "bandara terdekat dari koordinat": titik pusat Jakarta lebih dekat ke Halim (11 km) daripada Soekarno-Hatta (19 km) |
| 11 kota dari BE bisa berubah | **Jangan petakan nama kota → ICAO.** Simpan daftar stasiun + koordinat; pilih bandara terdekat dari `lat`/`lon`. Nama kota boleh berubah, koordinat tetap |

## 3b. Dokumentasi yang ikut diperbarui (1 Des 2026)

| Berkas | Perubahan |
|---|---|
| `../penjelas/penerbangan.md` | Spesifikasi + hasil uji + status per bagian |
| `../keputusan/penerbangan.md` | Dokumen ini: analisis, 6 tahap, keputusan produk, turunan & ambang |
| `api-contract.md` | §Penerbangan: 4 endpoint, bentuk respons, aturan per field, riwayat |
| `../penjelas/project.md` | Status data, peta berkas (`lib/`, `AviationPage.vue`), halaman `/penerbangan` |
| `../penjelas/api-sumber.md` | Aviation advisor keluar dari daftar mock |
| `../penjelas/widget.md` | `activity-aviation` & `aviation-advisor` → live, baris sumber "Penerbangan (token server)" |
| `README.md` (root) | Halaman `/penerbangan`, katalog 21 endpoint |
| `ai-docs.md` + `public/ai/*.json` | Dibangun ulang: `aviation-advisor` mock → mixed, sumber "BMKG Web Aviation" |
| `bmkg-api-mapping.xlsx` | Sheet baru **`API Penerbangan`** (60 baris); `Temuan API Resmi` No 17 diisi (dulu "menyusul"); `Audit Content Card` 2 baris → LIVE; `API Mapping` +4 endpoint; `Sample Full` +4 sample; `Official Open Data` +1 layanan |

## 4. Risiko

- **Data basi lebih berbahaya daripada kosong.** METAR terbit tiap 30 menit; kalau drawer
  menampilkan angka tanpa jam observasi, orang mengira itu kondisi sekarang.
- **Parser METAR salah baca = salah operasional.** Karena itu `lib/metar.check.js` wajib,
  dan contohnya harus dari data nyata (sudah kukumpulkan 5 jenis berbeda).
- **Upstream mati**: `web-aviation` bisa 500/503. Perlakukan seperti endpoint lain:
  `502 UPSTREAM_ERROR` + `reason`, jangan tampilkan angka lama diam-diam.
- **Kuota**: tanpa cache sudah diputuskan; pengamannya bukan cache, tapi disiplin
  satu-aksi-satu-panggilan dan tanpa retry.
