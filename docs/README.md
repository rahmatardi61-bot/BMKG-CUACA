# Docs Index — Redesign BMKG Cuaca

> Entry point dokumentasi. Dibagi **tiga folder menurut pertanyaan yang dijawab**, bukan
> menurut topik — supaya jelas mana yang harus ikut berubah saat kode berubah.
> Terakhir dirapikan: 2 Des 2026.

## Mau cari apa?

| Kalau pertanyaannya… | Buka |
|---|---|
| "Sistem ini sekarang bekerja bagaimana?" | **`penjelas/`** |
| "Kenapa dulu diputuskan begitu?" | **`keputusan/`** |
| "Apa yang masih harus dikerjakan?" | **`rencana/`** |
| "Bagaimana cara pakai API/widget-nya?" | **`api-contract.md`** (kontrak) + `penjelas/widget.md` |
| "Mau menyerahkan dokumen ke BMKG" | **`pengajuan-bmkg/`** |
| "Butuh data mentah / hasil scraping" | **`scrapping-api-bmkg/`**, `screenshots/`, `artifacts/` |

## Aturan tiap folder

| Folder | Sifat | Konsekuensi |
|---|---|---|
| **`penjelas/`** | **Cermin kode.** Menjelaskan keadaan sekarang | Kode berubah, dokumen tidak → itu **bug**. Perbarui saat mengubah perilaku |
| **`keputusan/`** | **Beku.** Catatan kenapa sesuatu diputuskan begitu | Ditulis sekali. Jangan diperbarui; kalau keputusan berubah, tulis dokumen baru |
| **`rencana/`** | **Sedang dikerjakan.** Berisi TODO yang belum selesai | Kalau sudah selesai: pindahkan ke `keputusan/` atau hapus. Rencana yang selesai bukan lagi rencana |

Menambah dokumen baru = pikir dua kali. Masukkan ke file yang sudah ada dulu; folder dipakai
untuk **memisahkan maksud**, bukan memecah topik jadi banyak file.

---

## `penjelas/` — keadaan sekarang

| File | Isi | Kapan dibaca |
|---|---|---|
| `project.md` | Gambaran aplikasi: stack, cara jalan, struktur `src/`, status data per komponen | Pertama kali buka repo |
| `maritim.md` | API maritim `dataweb.bmkg.go.id/maritim/fisp`: 9 endpoint, bentuk per jam, 4 klaim dokumentasi BMKG yang keliru, 379 perairan & 680 pelabuhan, peringatan gelombang + banjir rob | Kerja di widget/peta maritim |
| `penerbangan.md` | API penerbangan (`web-aviation.bmkg.go.id`): 10 endpoint METAR/SPECI/TAF/SIGMET, auth Bearer, parameter, kuota & CORS | Kerja di widget/drawer penerbangan |
| `satelit.md` | Citra Himawari (Tile API, TMS, 18 frame) + gambar statis `inderaja`; bagian DWT: pengamatan saat Cloudflare memblokir | Integrasi peta satelit / `/traffic` |
| `widget.md` | Widget embed: 26 widget, iframe + loader, `/widgets`, token, status & batasan, syarat naik produksi. **Termasuk** panduan untuk agen AI, manifest `/ai/*.json`, dan 4 repo contoh per framework | Kerja di `src/embed/`, atau memasang widget |
| `api-sumber.md` | Endpoint BMKG apa adanya (hasil scraping + resmi) **dan** komparasinya dengan yang sudah dipakai di sini | Debugging sumber data / review backlog |
| `operasional.md` | Deploy staging (image registry, `docker compose`, tanpa clone repo) + observability (trace Zipkin, log JSON ke Loki) | Menyiapkan server, debug lintas layanan |

## `keputusan/` — catatan yang sudah selesai

| File | Keputusan yang dicatat |
|---|---|
| `maritim-pindah-basis.md` | Maritim pindah dari `maritim.bmkg.go.id/public_api` ke `dataweb.bmkg.go.id` — apa yang diambil, bentuk gateway, dan yang sengaja tidak dibuat |
| `penerbangan.md` | Penerbangan live: sektor yang bisa/tidak bisa diberi data nyata, peta ICAO 11 kota + FIR, 6 tahap, keputusan produk (Jakarta=WIHH, Yogyakarta=WAHH), batas 100 km |
| `current-weather.md` | Refactor `CurrentWeather.vue` dari 8 kartu berilustrasi jadi satu kartu: sebab keramaian diukur, susunan akhir, aturan ikon/animasi |

## `rencana/` — belum selesai

| File | Rencana |
|---|---|
| `api-view.md` | Endpoint *view model* (`/api/view/now`, `/week`, `/hazards`, `/marine`) untuk menggantikan `loadCity()` 10 request. Alasan menolak "satu endpoint per widget", angka byte/request, risiko, TODO bertahap |

## Di root `docs/`

| File | Isi | Kapan dibaca |
|---|---|---|
| `api-contract.md` | **Kontrak API gateway** (`/api/*`): aturan mengikat, 25 endpoint, bentuk `region`/`hours`, dua jebakan (`precipitation` = intensitas; `derived` = bukan BMKG), status upstream, cara uji, riwayat perubahan. **Sengaja tetap di root** — dirujuk 6 berkas kode | Sebelum menyentuh `api/` atau `lib/normalize.js` |
| `team-notes.md` | Keputusan penyesuaian satuan (§1), endpoint tanpa slot UI (§2), temuan teknis (§3), **smoke test checklist** (§4) | Diskusi tim / QA manual |
| `bmkg-api-mapping.xlsx` | **Satu file, 22 sheet**: `API Mapping`, `Temuan API Resmi`, `Audit Content Card` (per kartu: live/mock/estimasi + sumber), `Audit Card + Screenshot` (**26 baris = 26 widget di `/widgets`**), `API Penerbangan`, `API Maritim`, `Web`/`Mobile`, `Official Open Data`, `Sample Full` (respons utuh, dipecah per 30rb char), `Ringkasan` | Presentasi/rapat tim |

## Folder lain

| Folder | Isi |
|---|---|
| `pengajuan-bmkg/` | **Dokumen untuk diserahkan ke BMKG** (keluaran no. 4–7 dari daftar requirement). Hanya markdown + gambar, tanpa nilai rahasia, tanpa TODO |
| `scrapping-api-bmkg/` | **Satu folder untuk semua hasil scraping**, satu subfolder per situs sumber: `cuaca-bmkg-go-id/` (27 MB: baseline JSON, 64 probe API, tooling Playwright `capture/probe/api_probe/diff`), `satellite-bmkg-go-id/` (4,5 MB), `signature-bmkg-go-id/`. Output tool — jangan diedit manual |
| `screenshots/` | Tangkapan widget (`widgets/`) dan kartu dashboard (`cards/`) untuk sheet audit |
| `artifacts/` | Proposal (docx/pdf), `comparison.html`, aset asli, + `scripts/` pembuatnya |

---

## Aturan main dokumentasi

- **`penjelas/` cermin kode.** Kalau mengubah perilaku di `api/`, `lib/`, atau `src/`, periksa
  apakah file penjelas terkait perlu ikut diperbarui. Ini satu-satunya folder yang wajib
  sinkron.
- **`keputusan/` jangan diperbarui.** Kalau keputusan berubah, tulis dokumen baru — jangan
  menimpa catatan lama, karena yang lama menjelaskan kenapa dulu dipilih begitu.
- **`rencana/` harus dikosongkan.** Rencana yang sudah selesai dipindah ke `keputusan/` (jadi
  catatan) atau dihapus. Folder ini yang menggemuk paling cepat kalau dibiarkan.
- **Rujukan antar dokumen pakai path relatif** dari lokasi file (`../penjelas/widget.md`).
  Nama file lama (PROJECT.md, widget-embed.md, aviation-api.md, dst.) **sudah tidak
  berlaku** — kalau menemukannya di kode atau dokumen, itu sisa yang perlu diperbaiki.
- **`pengajuan-bmkg/`** = dokumen **untuk pihak luar**. Tidak boleh ada TODO, "belum
  dikerjakan", status mock, nama host internal, atau nilai rahasia — yang belum tersedia
  ditulis sebagai *batasan yang diketahui* beserta sebabnya. Nomor filenya (`04`–`07`)
  mengikuti nomor keluaran pada daftar requirement, jangan diganti.
- **xlsx** = satu file `bmkg-api-mapping.xlsx`, di-edit **manual** (WPS/Excel). Jangan membuat
  file xlsx baru.
- **Data scraping** = output tool, jangan diedit manual; update via `node capture.mjs capture`
  / `node api_probe.mjs` di folder tooling (lihat `scrapping-api-bmkg/cuaca-bmkg-go-id/README.md`).
- **`artifacts/`** = non-kode. Script `artifacts/scripts/*` memakai path absolut ke repo root —
  jalankan dari mana saja.
- **Kolom "URL asli BMKG"** di sheet adalah upstream sesungguhnya di balik route gateway kita
  (`/api/weather/current` → `https://cuaca.bmkg.go.id/api/presentwx/coord?lat=…&lon=…`). Peta
  route-nya satu file: `docs/scrapping-api-bmkg/cuaca-bmkg-go-id/upstream-url.mjs`, dipakai skrip
  capture **dan** skrip sheet — tambah endpoint baru di `api/` berarti tambah satu baris di
  situ, bukan mengedit sheet.
- **Sheet `Audit Card + Screenshot` acuannya halaman `/widgets`**, bukan komponen dashboard:
  satu baris = satu widget, jumlah & urutan mengikuti `api/widget-catalog.js` (26 per 2 Des
  2026 — jangan ditulis ulang di skrip). Status per baris mengikuti badge `/widgets`
  (`alwaysMock`/`mixedData` di `WidgetsPage.vue`), kolom "Field dipakai UI" memakai catatan
  **Sumber data** milik `/widgets`. Skrip menolak jalan kalau `dump.json` tidak sinkron dengan
  katalog.
- **Regenerate sheet xlsx** (urutannya penting — tiap skrip menulis ulang sheet-nya sendiri):
  1. jalankan server yang menyajikan `/api/*` (dev `npm run dev` di :5173, atau
     `npm run build && PORT=8080 node server.mjs`) — `/api/embed-token` hanya ada di server,
     bukan di bundle browser
  2. `node docs/scrapping-api-bmkg/cuaca-bmkg-go-id/capture_widget_screenshots.js` →
     `docs/screenshots/widgets/*.png` (26 widget) + `dump.json`. Bentuk gambar: widget
     yang isinya muat dipotong **4:3** (420×560 @2x = 840×1120); yang isinya lebih
     tinggi (drawer/ringkasan banyak baris) dibiarkan **memanjang** supaya tidak ada
     yang terpotong. Bentuknya dicatat di `dump.json` (`shape`), bukan diterka sheet.
  3. `python3 docs/artifacts/scripts/build_card_audit_sheet.py` → sheet `Audit Card +
     Screenshot` + `Sample Full`
  4. `python3 docs/artifacts/scripts/build_maritim_sheet.py` → sheet `API Maritim`
  5. (opsional, untuk sheet `Audit Content Card` per komponen dashboard)
     `node docs/scrapping-api-bmkg/cuaca-bmkg-go-id/capture_card_screenshots.js` →
     `docs/screenshots/cards/`
- Semua ini **modal pencocokan data** — bukan API docs resmi. Kekurangan data resmi diisi dari
  scraping; begitu BMKG merilis docs resmi, dokumen internal mengalah.

## Konteks kerja

| Modal | Peran |
|---|---|
| **Project redesign** (`src/`, repo ini) | Target implementasi |
| **Original** `https://cuaca.bmkg.go.id/` | Acuan fitur & UI bawaan |
| **Hasil scraping** (`scrapping-api-bmkg/`) | Baseline data/API original, satu subfolder per situs |
| **BMKG Open Data** `https://data.bmkg.go.id/prakiraan-cuaca/` | API **resmi** terdokumentasi (jalur terbaik ke depan) |

## Alur kerja cepat

1. **Cek data berubah?** → `cd docs/scrapping-api-bmkg/cuaca-bmkg-go-id && node diff.mjs` (SAME/DIFF per endpoint)
2. **Tahu API baru dari scraping?** → tambah baris di `bmkg-api-mapping.xlsx` (sheet API
   Mapping) + `penjelas/api-sumber.md`
3. **Implementasi endpoint** → update kolom Status di xlsx + `penjelas/api-sumber.md`
4. **Keputusan desain/satuan** → catat di `team-notes.md` §1–2

## Peta status singkat

> Diperbarui **2 Des 2026**.

- ✅ **Live lewat gateway sendiri** (`/api/*`, 25 endpoint): `weather/*` (9), `marine/*` (6, dari
  `dataweb.bmkg.go.id`), `marine-weather/nearest`, `aviation/*` (4), `geo/region`,
  `regions/highlights`, `venues/nearby`, `news`. Dashboard **dan** 26 widget memakai endpoint
  ini — bukan jalur mentah BMKG lagi, supaya kontrak tidak bisa basi diam-diam.
- 🟢 **Dari layanan BE** (bukan BMKG): `regions/highlights` (10 kota besar) dan
  `venues/nearby` (tempat sekitar) — keduanya lewat gateway, token `client_credentials` diambil
  server. Data tempat baru ada untuk area Yogyakarta; kota lain menjawab daftar kosong dan UI
  menampilkannya apa adanya.
- 🟡 **Jalur cadangan resmi**: `weather/forecast-official`
  (`api.bmkg.go.id/publik/prakiraan-cuaca?adm4=`) dipakai bila `df/forecast/coord` kosong/gagal.
- 🔴 **Masih turunan/estimasi**: kualitas udara/ISPU (BMKG tidak punya sumbernya; badge UI
  sudah "ESTIMASI"), `comfortIndex.tempText`, layer angin & mode pelabuhan peta maritim, dan
  `mockData.ts` (fallback).
- ⏸️ **Tidak dipasang**: `WaveRadarMap` (duplikat peta maritim), `WeatherRadarMap` (diblok
  komentar di dashboard), widget `radar` & `air-quality` (dihapus dari katalog).
- ⚠️ **Upstream tidak stabil**: `geo/district-weather` (manifest DWT pernah 404),
  `news.posts` (WP sering 502 → bagian lain tetap dikirim).
- 🗺️ **Peta BMKG dalam halaman**: `/maritim` tampil (INA-WIS). `/traffic`
  (`signature.bmkg.go.id/dwt`) dan `/penerbangan` (`inasiam.bmkg.go.id`) memasang iframe tetapi
  halamannya menolak tampil (403 Cloudflare + `X-Frame-Options`) — menunggu izin akses dari
  BMKG. Tidak perlu perubahan kode setelah izin diberikan.
- 📦 **Unit deploy** = Docker (`Dockerfile`, `docker-compose.yml`) — lihat
  `penjelas/operasional.md`. Vercel sudah tidak dipakai.
