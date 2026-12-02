# BMKG Cuaca — Dokumentasi Project

Redesign website BMKG sebagai **Single Page Application (SPA)**. Stack: **Vue 3 (`<script setup>`) + TypeScript + Vite + Tailwind CSS + lucide-vue-next + Leaflet**.

> **Status data (per 1 Des 2026)**: dashboard dan 25 widget **memakai API BMKG
> sungguhan** lewat gateway sendiri (`/api/*`, lihat `api-contract.md`). Yang masih
> mock hanya bagian yang BMKG tidak punya sumbernya — kualitas udara/ISPU, sebagian
> `comfortIndex`, daftar POI kurasi, dan layer angin peta maritim.
> Rincian per kartu: sheet `Audit Content Card` di `bmkg-api-mapping.xlsx`.
> Catatan lama di bawah ("semua data MOCK") sudah **tidak berlaku**.
>
> **Penerbangan sudah live** (1 Des 2026): METAR, SPECI, TAF, dan SIGMET resmi dari
> `web-aviation.bmkg.go.id` — sumber, aturan, dan hasil uji di `../penjelas/penerbangan.md`;
> urutan pengerjaan di `../keputusan/penerbangan.md`. Ada juga halaman `/penerbangan` (22 bandara).
> **PIREP dihapus** (1 Des 2026): BMKG tidak menerbitkan laporan pilot lewat API.
> Sektor yang tersisa: Komersial & SIGMET; satu-satunya bagian statis adalah SOP
> checklist & kontak darurat (`src/data/aviationGuidance.ts`, panduan bukan data cuaca).
>
> **Maritim** memakai basis resmi `dataweb.bmkg.go.id/maritim/fisp` (9 endpoint GET,
> tanpa CORS → wajib lewat gateway `/api/marine/*`). Basis lama
> `maritim.bmkg.go.id/public_api` sudah 302 ke `/apidoc`; yang masih hidup hanya
> `maritime-weather/nearest`. Detail: `../penjelas/maritim.md`.
>
> **Sheet audit per widget** (`Audit Card + Screenshot`) acuannya halaman `/widgets`:
> satu baris = satu widget, **25 baris**, urutan sama; sumbernya
> `api/widget-catalog.js` + `WidgetsPage.vue`, bukan komponen dashboard.

---

## 1. Cara menjalankan

```bash
npm install        # pertama kali
npm run dev        # dev server (Vite)
npm run build      # type-check (vue-tsc) + build produksi
npm run preview    # preview build
```

- **[1] `npm run dev`** → jalankan saat develop
- **[2] `npm run build`** → wajib lolos `vue-tsc -b` (type-check) sebelum push

---

## 2. Struktur direktori

Di atas `src/` ada empat direktori yang menentukan bentuk aplikasi:

```
api/     satu file = satu endpoint (weather/ geo/ marine/ regions/ venues/)
         index.js = katalog GET /api · v3/api-docs.js = OpenAPI · bmkg.ts = proxy mentah
         widget-*.js = katalog & pencarian widget · embed-*.ts = token & loader
lib/     normalize.js (bentuk respons) · http.js (gerbang, error) · endpoint.js (pembungkus)
         upstream.js (host + header BMKG) · jwt.js · openapi.js · observability.js
         cities.js (satu daftar kota) · embedSource.js · fixtures/ + normalize.check.js
         maritim: marine.js · marine-derive.js (9 endpoint dataweb.bmkg.go.id)
         penerbangan: metar.js · taf.js · sigmet.js (parser teks OPMET) ·
         aviation-derive.js (METAR → parameter/kategori/skor) · aviation-stations.js
         (22 stasiun, batas 100 km) · *.check.js (uji tanpa jaringan)
public/  embed.js · bmkg-embed.js (loader) · ai/ (manifest) · ai-docs.md
server.mjs  produksi: sajikan dist/ + api/ di PORT (default 8080)
```

```
src/
├── main.ts                       # entry Vue (App.vue)
├── App.vue                       # ORCHESTRATOR: state global, tema, geolokasi, sesi login
├── style.css                     # global CSS (+ theme vars)
├── pages/
│   ├── MainDashboard.vue         # layout dashboard 3 kolom (tab Beranda)
│   ├── WidgetsPage.vue           # /widgets — dokumen + kode sematkan + preview (login)
│   ├── AviationPage.vue          # /penerbangan — 22 bandara: METAR, TAF, SIGMET (login)
│   ├── MaritimPage.vue           # /maritim — perairan, pelabuhan, pasut, peringatan (tab header)
│   ├── ApiDocsPage.vue           # /api-docs — dokumentasi gateway (login)
│   ├── ComparePage.vue           # /compare — desain lama vs baru (login)
│   ├── LoginPage.vue / LoginView.vue
│   └── UnderMaintenance.vue      # fallback untuk tab yg belum dibangun
├── components/
│   ├── Header.vue                # navbar: tab, tema, pilih kota, login
│   ├── CurrentWeather.vue        # kartu cuaca utama terpilih (+ strip detail 7 hari)
│   ├── ComfortIndexCard.vue      # Indeks Kenyamanan (kolom kanan)
│   ├── AirQualityCard.vue        # Pengukuran Kualitas Udara (kolom kanan)
│   ├── SatelliteMap.vue          # Radar cuaca satelit Himawari-9
│   ├── WaveRadarMap.vue          # Radar tinggi gelombang (maritim)
│   ├── ForecastPanel.vue         # ramalan 24jam/7hari
│   ├── WeatherActivity.vue       # sidebar aktivitas (darat/laut/udara)
│   ├── TransportWeather.vue      # status transportasi
│   ├── AlertsPanel.vue           # peringatan cuaca
│   ├── Earthquake*.vue           # gempa: aktivitas + riwayat
│   ├── MajorCitiesCarousel.vue   # carousel kota besar
│   ├── *Drawer.vue               # panel detail (maritim, penerbangan, lapor cuaca, dll)
│   ├── NewsSection.vue / Footer.vue / LandBasedActivities.vue
│   ├── forecast/                 # chart prakiraan (suhu, presipitasi, kualitas udara)
│   └── skeletons/                # placeholder saat komponen lazy-load
├── composables/
│   └── useWeatherReport.ts       # logika modal "Lapor Cuaca"
├── data/                         # ⚠️ data cadangan/mock (bukan sumber utama lagi — §4)
├── types/weather.ts              # definisi tipe data inti
└── assets/                       # gambar landmark (webp), logo, svg
```

---

## 3. Arsitektur & alur data

`App.vue` adalah **single source of truth** untuk state global, lalu melempar **props** ke `MainDashboard`.

### 3.0 Alur data (keadaan sekarang)

```
browser (Vue)
  ├─ src/services/bmkg/api.ts        klien: apiGet('/api/weather/forecast', {lat, lon})
  │    + Authorization: Bearer  (token server-side, src/services/embedToken.ts)
  │    + X-B3-TraceId           (satu per page load, src/services/trace.ts)
  ↓
server: api/<grup>/<endpoint>.js   = defineEndpoint({ coords, run })      lib/endpoint.js
  │    gerbang token → validasi lat/lon → bentuk error seragam           lib/http.js
  ↓
lib/upstream.js                    host BMKG yang benar + header yang tak bisa
  │                                dilakukan browser (Referer, X-API-KEY,
  │                                x-public-token dari HTML beranda, cache 25 mnt)
  ↓
lib/normalize.js                   bentuk respons kita (temp, precipitation, hours[])
  ↓
cuaca/www/publik/api/dataweb.bmkg.go.id (maritim)
```

Aturannya: **dashboard dan widget memakai jalur ini**, bukan BMKG langsung. Kalau kontrak
berubah, produk kita sendiri rusak lebih dulu — itu disengaja supaya kontrak tidak basi.
Rincian bentuk & jebakan: `api-contract.md`.

Dua pengecualian yang memang tidak lewat gateway (alasannya di `api-contract.md`):

| Pemanggil | Langsung ke | Alasan |
|---|---|---|
| `openData.ts` (maritim) | `/api/marine/*` (dataweb) | sudah lewat gateway; tidak ada akses langsung ke BMKG |
| `SatelliteMap`, peta | `satellite.bmkg.go.id`, `inderaja.bmkg.go.id` | gambar publik, tanpa token, tanpa CORS |

Dev vs produksi: `npm run dev` melayani `api/` lewat plugin di `vite.config.ts`;
produksi `server.mjs` menyajikan `dist/` + `api/` di `PORT` (default 8080), dengan
`runtime: 'nodejs'` (bukan edge — edge tidak bisa resolve modul lokal).

### 3.1 State global (di `App.vue`)

| State | Tipe | Deskripsi |
|---|---|---|
| `selectedCity` | `ref<string>` | Kota aktif (default `Mencari lokasi...`/DKI Jakarta) |
| `cities` | `ref<string[]>` | Daftar tab navigasi kota |
| `activeTab` | `ref<string>` | Tab aktif; hanya `Beranda` yang dibangun penuh |
| `themeMode` | `ref<'light'\|'dark'\|'auto'>` | Siklus toggle: light → dark → auto |
| `isLoggedIn` / `userProfile` | ref | Sesi login (default bypass) |
| `isGeolocated` / `userLat` / `userLng` | ref | Hasil geolokasi pengguna |

### 3.2 Data per kota (computed di `App.vue`)

Semua map di `src/data/mockData.ts` di-keyed oleh nama kota, dengan fallback **DKI Jakarta**:

- `activeWeatherData` ← `weatherDataMap[city]`
- `activeHourlyForecasts` ← `hourlyForecastsMap[city]`
- `activeTransportStatuses` ← `transportStatusesMap[city]`
- `activeWarningAlerts` ← `warningAlertsMap[city]` (ditekan jika geolokasi asli)

### 3.3 Tema otomatis (`auto`)

Tema dipilih berdasarkan **jam lokal kota terpilih** + **status cuaca**:

1. Petir/Badai → `theme-stormy` (gelap)
2. Hujan/Gerimis → `theme-rainy` (gelap malam)
3. Berawan/Mendung → `theme-cloudy` (gelap malam)
4. Cerah → siklus harian: `theme-morning/day/evening/night`

Tema juga memutar `meta theme-color` (status bar mobile) dan disimpan di `localStorage['bmkg-theme']`.

### 3.4 Geolokasi

`detectRealtimeLocation()` menyelesaikan alamat dua tingkat:

1. **`bmkgWeather.resolveAddress(lat, lon)`** → `/api/geo/region` (data BMKG)
2. gagal → **Nominatim** OSM sebagai cadangan (satu-satunya pemakaian Nominatim
   yang tersisa; pencarian lokasi sudah pindah ke API BMKG lewat `/api/widget-search`)

Berhasil → kota dimasukkan ke `cities[0]`; ditolak/tidak ada → fallback **DKI Jakarta**
+ toast peringatan.

---

## 4. Data mock (yang tersisa)

Sejak gateway dipakai, `src/data/` **bukan** lagi sumber utama dashboard: ia jadi
lapisan cadangan (kalau `/api/*` gagal) dan sumber bagian yang BMKG tidak punya
datanya (kualitas udara/ISPU, sebagian `comfortIndex`, POI kurasi, Aviation advisor).

Semua data statis ada di `src/data/`:

| File | Isi |
|---|---|
| `mockData.ts` | 11 kota inti (`citiesList`, `weatherDataMap`, `hourlyForecastsMap`, `transportStatusesMap`, `warningAlertsMap`, `newsArticles`, `cityAnalysisMap`) + `generateMockWeatherForCity()` untuk kota custom/geolokasi |
| `cityThemes.ts` | Gradien + landmark WebP per kota → `getCityTheme()` |
| `weatherHelpers.ts` | Info tambahan: atribut cuaca, **comfort index**, normalisasi tipe cuaca, format waktu+zona |
| `cityLandmarks.ts` | Daftar landmark kota |
| `earthquakeData.ts` | Data gempa statis, `calculateDistance()`, zona seismik, riwayat per kota |
| `maritimeAdvisorData.ts` | Konten sektor maritim per kota |
| `aviationAdvisorData.ts` | Data bandara per kota `${getAirportsDataForCity()}` |
| `landBasedActivitiesData.ts` | Lokasi aktivitas darat + koordinat routes |

**`generateMockWeatherForCity(cityName)`** — membuat `WeatherData` + 24 jam + 7 hari + transport + peringatan + analisis untuk kota yang belum ada, memakai nilai acak. Ini dipakai untuk kota hasil geolokasi.

---

## 5. Fitur & komponen utama

- **Dashboard 3 kolom** (`MainDashboard`): sidebar daftar kota/carousel, konten utama (cuaca saat ini, ramalan, chart), sidebar sticky (aktivitas, transport, peringatan, gempa, berita).
- **Lazy-load + skeleton**: komponen berat dimuat via `defineAsyncComponent` dengan `loadingComponent` skeleton → performa awal cepat.
- **Peta Leaflet** (`SatelliteMap.vue`): peta satelit + penanda.
- **Gempa**: aktivitas terkini + riwayat, jarak dihitung vs kota/koordinat user.
- **Drawer informatif**: Maritim (sektor), Penerbangan (bandara), Aktivitas sekitar, Lapor Cuaca (form + riwayat).
- **Login**: sesi di `localStorage['bmkg-session']`, expire 1 jam, tetapi **di-skip** (tidak muncul) kecuali dibuka manual.

---

## 6. Konfigurasi penting

- **`.env`** — disalin dari **`.env.example`** (15 kunci, nilai kosong). Tanpa itu
  endpoint `/api/*` menjawab `401` dan tidak ada petunjuk kenapa. Grupnya: `PORT`;
  Keycloak (`KEYCLOAK_*`, grant `client_credentials` — token diambil **server**);
  `EMBED_ALLOWED_ORIGINS`; layanan BE (`BACKOFFICE_*`); observability (`ZIPKIN_*`,
  `LOKI_*`, `OBS_*`, kosong = tidak mengirim apa pun); build-time (`VITE_*`).
- **`VITE_BMKG_PROXY`** — memaksa jalur data mentah, kosong = otomatis (dev proxy Vite,
  prod fungsi `/api/bmkg`). Bisa juga per-sesi tanpa restart: `?direct=1` / `?proxy=1`.
- **`tailwind.config.js`**: dark mode via class `dark`; palet khusus `brand.navy`/`brand.cyan`/`brand.sky`; font `Plus Jakarta Sans`.
- **`vite.config.ts`**: manual chunking — `node_modules` → `vendor`, data mock → `mock-data` (memanfaatkan caching).
- **`types/weather.ts`**: antarmuka `WeatherData`, `HourlyForecast`, `TransportStatus`, `WarningAlert`, `NewsArticle`, `CityAnalysis`.

---

## 7. Konvensi tim

- **Branch**: `master` **dibekukan** — jangan push/merge, dijaga `.githooks/pre-push`.
  Kerja di branch fitur (`api-box-marker` saat dokumen ini ditulis). **Jangan push tanpa
  diminta.**
- **`.agents/rules/`** milik pemilik repo — **diabaikan**, bukan konfigurasi kita.
- Gunakan TypeScript strict (`vue-tsc`) — pastikan `npm run build` lolos.
```

---

## 8. Alat dev

| Alat | Cara pakai |
|---|---|
| Panel API BOX MARKER | tambahkan `?apimarker=1` di URL. Hanya mode dev (no-op di build produksi); tidak dipasang di `/widgets`, `/api-docs`, `/compare`, `/embed`. |
| Bandingkan jalur data | `?direct=1` (mentah ke BMKG, lihat mana yang kena CORS) vs `?proxy=1`, dua tab berdampingan. |
| Katalog endpoint | `GET /api` — dibaca dari daftar di `api/index.js`, jadi tidak bisa basi. |
| Uji normalizer | `node lib/normalize.check.js` — hasil `lib/normalize.js` harus identik dengan `src/services/bmkg/adapters.ts` pada `lib/fixtures/`. Penjaga saat sumber data dipindah. |
| Uji OpenAPI | `curl -s localhost:5173/v3/api-docs > /tmp/o.json && npx @redocly/cli lint /tmp/o.json` |
| Regenerate dokumen AI | `node docs/artifacts/scripts/build_ai_docs.mjs` → `public/ai/*.json`, `public/ai-docs.md`, `docs/penjelas/widget.md` |
| Token untuk coba endpoint | `curl -s localhost:5173/api/embed-token` (POC; produksi: mint di backend partner) |
