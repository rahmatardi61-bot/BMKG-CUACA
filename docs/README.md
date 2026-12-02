# Docs Index — Redesign BMKG Cuaca

> Entry point tunggal dokumentasi project. Format: **markdown + 1 file xlsx (multi-sheet)**.
> Terakhir dirapikan: 25 Nov 2026.

## Konteks (4 modal kerja)

| Modal | Peran |
|---|---|
| **Project redesign** (`src/`, repo ini) | Target implementasi |
| **Original** `https://cuaca.bmkg.go.id/` | Acuan fitur & UI bawaan |
| **Hasil scraping** (`scrapping_cuaca-bmkg-go-id/`) | Baseline data/API original |
| **BMKG Open Data** `https://data.bmkg.go.id/prakiraan-cuaca/` | API **resmi** terdokumentasi (jalur terbaik ke depan) |

Acuan utama tetap: **fitur web original + fitur redesign**, lalu dipetakan ke API mana yang
dipakai / belum dipakai / tersedia versi resminya.

## Struktur

| File | Isi | Kapan dibaca |
|---|---|---|
| `PROJECT.md` | Gambaran aplikasi: stack, cara jalan, struktur `src/`, status data per komponen | Pertama kali buka repo |
| `maritim-api.md` | API maritim BMKG setelah pindah ke `dataweb.bmkg.go.id/maritim/fisp`: 9 endpoint, bentuk per jam, 4 klaim dokumentasi BMKG yang keliru, daftar 379 perairan & 680 pelabuhan, peringatan gelombang + banjir rob | Kerja di widget/peta/halaman maritim |
| `maritim-plan.md` | Catatan implementasi maritim: apa yang diambil dari dataweb, keputusan bentuk gateway, halaman `/maritim`, dan yang sengaja tidak dibuat | Sebelum mengubah perilaku maritim |
| `api-contract.md` | **Kontrak API gateway** (`/api/*`): aturan yang mengikat (auth wajib, tanpa data contoh, error `{error,code,reason}`, tanpa versi di URL), dua jebakan (`precipitation` = intensitas; `derived` = bukan BMKG), tabel 25 endpoint + bentuk `region`/`hours`, sumber upstream, status upstream mati, cara uji (`node lib/normalize.check.js` + 4 check parser), riwayat perubahan | Sebelum menyentuh `api/` atau `lib/normalize.js` |
| `current-weather-plan.md` | **Rencana, belum dikerjakan**: refactor UI `CurrentWeather.vue` (widget `current-detail`) dari 8 kartu berilustrasi jadi **satu kartu**. Sebab keramaian diukur (12 SVG adegan, 14 keyframes, 28 kelas animasi, 6 hue, tinggi ±900 px di 420 px), usulan susunan 4 baris, aturan ikon/animasi, 3 temuan data (`visibility null` tampil 0, UV cuma 2 tingkat, label Terbit ganda), TODO 5 tahap | Sebelum menyentuh `CurrentWeather.vue` |
| `api-view-plan.md` | **Rencana, belum dikerjakan**: endpoint *view model* (`/api/view/now`, `/week`, `/hazards`, `/marine`) untuk menggantikan `loadCity()` 10 request. Alasan tidak memakai "satu endpoint per widget", angka nyata byte/request, risiko, TODO bertahap, 3 pertanyaan terbuka | Sebelum menyentuh `src/composables/useBmkgWeather.ts` atau `adapters.ts` |
| `widget-embed.md` | Widget embed: 25 widget, iframe + loader, `/widgets`, token (POC), status & batasan, syarat naik produksi | Kerja di `src/embed/` atau katalog widget |
| `ai-consume.md` | Dokumen untuk **agen AI**: cara memasang widget, urutan layout, manifest `/ai/widgets.json` | Membangun dashboard dari widget kita |
| `staging-deploy.md` | Deploy staging: image dari registry, `docker compose`, Loki, tanpa clone repo | Menyiapkan/memperbarui server |
| `observability.md` | Trace Zipkin + log JSON ke Loki (`lib/observability.js`), env yang dibutuhkan, apa yang dikirim | Debug lintas layanan |
| `deploy-vercel-embed.md` | Checklist deploy embed ke Vercel: env Keycloak, `api/` vs `lib/`, `curl` verifikasi, tabel gejala gagal | Deploy alternatif (Vercel) |
| `api-comparison.md` | Komparasi API original vs redesign vs resmi + status implementasi + daftar wajib-proxy | Mulai kerja / review backlog |
| `api-reference.md` | Referensi teknis endpoint BMKG (internal scraped + resmi open data) + model auth/proxy | Debugging sumber data |
| `aviation-plan.md` | Catatan implementasi penerbangan live: sektor yang bisa/tidak bisa diberi data nyata, peta ICAO 11 kota + FIR, 6 tahap (semua ✅), keputusan produk (Jakarta=WIHH, Yogyakarta=WAHH), turunan skor risiko, batas 100 km | Sebelum mengubah perilaku penerbangan |
| `aviation-api.md` | API penerbangan BMKG (`web-aviation.bmkg.go.id`): 10 endpoint METAR/SPECI/TAF/SIGMET, auth Bearer token barrier, parameter, bentuk respons (`data_text` = OPMET mentah), kuota & CORS | Kerja di widget/drawer penerbangan |
| `satellite-himawari.md` | Citra Himawari: Tile API `satellite.bmkg.go.id` (CORS `*`, TMS, 18 frame) + gambar statis `inderaja` (tanpa CORS → `<img>`) + endpoint mati/stale | Integrasi peta satelit |
| `signature-dwt.md` | Signature DWT: Cloudflare memblokir scraping; backend ArcGIS terbuka; nowcasting & forecast terbukti kosong → toast "Data terkini tidak tersedia" | Kerja di `geo/district-weather` |
| `embed-examples.md` | Empat repo contoh **berdiri sendiri** (vanilla/Vue/React/Angular) di `../bmkg-embed-examples` | Membuktikan embed tidak terikat framework |
| `team-notes.md` | Keputusan penyesuaian satuan (§1), endpoint tanpa slot UI (§2), temuan teknis (§3), **smoke test checklist** (§4) | Diskusi tim / QA manual |
| `pages-original.md` | Peta route & section→API web original | Meniru perilaku UI original |
| `bmkg-api-mapping.xlsx` | **SATU file xlsx, 21 sheet**: `API Mapping`, `Temuan API Resmi`, `Audit Content Card` (**per kartu: live/mock/estimasi + sumber**), `Audit Card + Screenshot` (**25 baris = 25 widget di `/widgets`**, satu baris per widget, urutan sama), `API Penerbangan` (6 endpoint Web Aviation, 13 temuan uji, 22 stasiun, ambang turunan), `API Maritim` (**baru**: 9 endpoint dataweb, 23 temuan uji, 7 nilai turunan, pemetaan gateway), `Web`/`Mobile`, `Official Open Data`, `Sample Full` (respons utuh, dipecah per 30rb char = batas sel Excel), `Ringkasan` | Presentasi/rapat tim |
| `scrapping_cuaca-bmkg-go-id/` | Data: baseline JSON, screenshot, teks UI, report + tooling Playwright (`capture/probe/api_probe/diff.mjs`) | Butuh data mentah / re-scrape |
| `pengajuan-bmkg/` | **Dokumen untuk diserahkan ke BMKG** (keluaran no. 4–7 dari daftar requirement): konfigurasi/parameter/interface/dependency, dokumentasi teknis + instalasi/integrasi, contoh penggunaan, hasil pengujian & perbaikan. Hanya markdown + gambar, tanpa nilai rahasia, tanpa catatan TODO | Menyusun/memperbarui berkas pengajuan |
| `artifacts/` | Proposal (docx/pdf), `comparison.html`, screenshot, aset asli, + `scripts/` pembuatnya (`build_ai_docs.mjs` di sini) | Presentasi/rapat, regenerate artefak |

## Aturan main dokumentasi

- **Markdown** = narasi & referensi (17 file konten + index ini). Baru menambah dokumen = pikir dua kali; masukkan ke file yang ada dulu.
- **`pengajuan-bmkg/`** = dokumen **untuk pihak luar**. Bedanya dengan file lain di folder ini: tidak boleh ada TODO, "belum dikerjakan", status mock, nama host internal, atau nilai rahasia — yang belum tersedia ditulis sebagai *batasan yang diketahui* beserta sebabnya. Nomor filenya (`04`–`07`) mengikuti nomor keluaran pada daftar requirement, jadi jangan diganti. Saat isi `docs/` berubah, periksa apakah dokumen di folder ini perlu ikut disesuaikan.
- **xlsx** = satu file `bmkg-api-mapping.xlsx`, di-edit **manual** (WPS/Excel) — kolom status & akses per endpoint; jangan membuat file xlsx baru.
- **Data scraping** = output tool, jangan diedit manual; update via `node capture.mjs capture` / `node api_probe.mjs` di folder tooling (lihat `scrapping_cuaca-bmkg-go-id/README.md`).
- **`artifacts/`** = non-kode (proposal/screenshot/aset desain). Script `artifacts/scripts/*` memakai path absolut ke repo root — jalankan dari mana saja.
- **Kolom "URL asli BMKG"** di sheet adalah upstream sesungguhnya di balik route gateway kita (`/api/weather/current` → `https://cuaca.bmkg.go.id/api/presentwx/coord?lat=…&lon=…`). Peta route-nya satu file: `docs/scrapping_cuaca-bmkg-go-id/upstream-url.mjs`, dipakai skrip capture **dan** skrip sheet — tambah endpoint baru di `api/` berarti tambah satu baris di situ, bukan mengedit sheet.
- **Sheet `Audit Card + Screenshot` acuannya halaman `/widgets`**, bukan komponen dashboard: satu baris = satu widget, jumlah & urutan mengikuti `api/widget-catalog.js` (26 per 2 Des 2026 — jangan ditulis ulang di skrip). Daftar widget dibaca dari `api/widget-catalog.js` — sumber yang sama dengan `/widgets` dan `/api/widget-catalog` — jadi menambah/menghapus widget cukup di situ. Status per baris mengikuti badge `/widgets` (`alwaysMock`/`mixedData` di `WidgetsPage.vue`), kolom "Field dipakai UI" memakai catatan **Sumber data** milik `/widgets`. Skrip menolak jalan kalau `dump.json` tidak sinkron dengan katalog.
- **Regenerate sheet xlsx** (urutannya penting — tiap skrip menulis ulang sheet-nya sendiri):
  1. jalankan server yang menyajikan `/api/*` (dev `npm run dev` di :5173, atau `npm run build && PORT=8080 node server.mjs`) — `/api/embed-token` hanya ada di server, bukan di bundle browser
  2. `node docs/scrapping_cuaca-bmkg-go-id/capture_widget_screenshots.js` → `docs/screenshots/widgets/*.png` (25 widget) + `dump.json`
  3. `python3 docs/artifacts/scripts/build_card_audit_sheet.py` → sheet `Audit Card + Screenshot` + `Sample Full`
  4. `python3 docs/artifacts/scripts/build_maritim_sheet.py` → sheet `API Maritim`
  5. (opsional, untuk sheet `Audit Content Card` per komponen dashboard) `node docs/scrapping_cuaca-bmkg-go-id/capture_card_screenshots.js` → `docs/screenshots/cards/`
- Semua ini **modal pencocokan data** — bukan API docs resmi. Kekurangan data resmi diisi dari scraping; begitu BMKG merilis docs resmi, dokumen internal mengalah.

## Alur kerja cepat

1. **Cek data berubah?** → `cd scrapping_cuaca-bmkg-go-id && node diff.mjs` (SAME/DIFF per endpoint)
2. **Tahu API baru dari scraping?** → tambah baris di `bmkg-api-mapping.xlsx` (sheet API Mapping) + `api-reference.md`
3. **Implementasi endpoint** → update kolom Status di xlsx + `api-comparison.md`
4. **Keputusan desain/satuan** → catat di `team-notes.md` §1–2

## Peta status singkat (detail: `api-comparison.md`, per-kartu: sheet `Audit Content Card`)

> Diperbarui **1 Des 2026** (setelah maritim pindah ke `dataweb` dan penerbangan live).

- ✅ **Live sekarang, lewat gateway sendiri** (`/api/*`, 25 endpoint): `weather/*` (9),
  `marine/*` (6, dari `dataweb.bmkg.go.id`), `marine-weather/nearest`, `aviation/*` (4:
  METAR/SPECI, TAF, SIGMET, ringkasan 22 bandara), `geo/region`, `regions/highlights`,
  `venues/nearby`, `news`. Dashboard **dan** 25 widget memakai endpoint ini — bukan jalur
  mentah BMKG lagi, supaya kontrak tidak bisa basi diam-diam.
- 🟢 **Dari layanan BE** (bukan BMKG): `regions/highlights` (10 kota besar, backoffice) dan
  `venues/nearby` (tempat sekitar) — keduanya lewat gateway, token `client_credentials`
  diambil server. Data tempatnya **baru ada untuk area Yogyakarta**; kota lain menjawab
  daftar kosong dan UI menampilkannya apa adanya.
- 🟡 **Jalur cadangan resmi**: `weather/forecast-official` (`api.bmkg.go.id/publik/prakiraan-cuaca?adm4=`)
  dipakai bila `df/forecast/coord` kosong/gagal — bentuk item identik, adapter sama.
- 🔴 **Masih mock/estimasi, dan sebabnya**: kualitas udara/ISPU (BMKG tidak punya sumbernya;
  badge UI sudah "ESTIMASI" — widget `air-quality` sudah **dihapus** dari katalog, kartunya
  tidak dirender di dashboard), `comfortIndex.tempText`, layer angin & mode pelabuhan peta
  maritim (tanpa endpoint bulk) dan `mockData.ts` (fallback).
  penerbangan sudah tidak ada: PIREP dihapus, SOP/kontak = panduan.
- ⏸️ **Tidak dipasang**: `WaveRadarMap` (duplikat peta maritim), `WeatherRadarMap`
  (blok komentari di dashboard), widget `radar` & `air-quality` (dihapus dari katalog
  `dae95a2`; penggantinya `earthquake-params` + `nearby-places` sehingga tetap 25).
- ✅ **Maritim sudah pindah basis** (1 Des): `maritim.bmkg.go.id/public_api/*` → 302 ke `/apidoc`; penggantinya `dataweb.bmkg.go.id/maritim/fisp` (379 perairan, 680 pelabuhan, per jam). Lihat `maritim-api.md`.
- ⚠️ **Upstream sedang mati** (diuji 25 Nov): `publik.bmkg.go.id/.../manifest_times.json` 404
  (`geo/district-weather`), `blog/wp-json/wp/v2/posts` 502 (`news.posts` kosong + `warnings`).
- 📦 **Unit deploy** = `bmkg-service-isdp` (image registry, `docker compose`), bukan Vercel.
  Salinan `api/`, `lib/`, widget, dan `docs/` ke repo itu **manual** — repo itu bisa
  tertinggal dari repo ini. Alamat & kredensial hanya di `.env` server, tidak di dokumen.
