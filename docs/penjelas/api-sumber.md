# API Sumber BMKG — referensi dan komparasi

Bahan mentah dari balik gateway: endpoint BMKG apa adanya (hasil pengamatan), dan perbandingannya dengan yang sudah dipakai di sini.

## Referensi endpoint BMKG (hasil scraping + resmi)


> Referensi teknis semua endpoint. Komparasi status/pemakaian: `../penjelas/api-sumber.md`.
> Data sample: `scrapping-api-bmkg/cuaca-bmkg-go-id/baseline/`.

# Bagian 1 — API internal cuaca.bmkg.go.id (hasil scraping)

Semua endpoint yang terdeteksi dari network capture (Playwright) + probe langsung.
Sample: `baseline/api_probes/` (probe Node) & `baseline/<route>/` (capture browser).

UA wajib full browser string.

> **Akses di redesign**: family dengan auth `Referer+Origin` (`/api/df/*`) dan
> `x-public-token` (`/api/public/*`, `/api/v1/public/*`, `/api/v1/user/*`) **wajib lewat
> proxy** (Vite dev path-style; prod/Docker `/api/bmkg?path=…` → `api/bmkg.ts`) — browser
> tidak bisa mengirim header tersebut, dan `x-public-token` hanya bisa diekstrak
> server-side dari HTML upstream (tes direct: 401 tanpa token). Family `Terbuka` /
> `X-API-KEY` bisa **direct** dari browser (`ACAO: *`).
> Daftar per endpoint: kolom "Akses (dev)" di `bmkg-api-mapping.xlsx`.

### A. ISDP API — `https://cuaca.bmkg.go.id/api/v1/*` (auth: `X-API-KEY`)

| Endpoint | Method | Params | Response shape | Dipakai di |
|---|---|---|---|---|
| `/api/v1/setting/find-code?code=active` | GET | `code` (`active` bebas; nilai lain 401) | `{statusCode, message, data: {id, code, name, setting: {public_background, aviation_background, maritim_background}}}` — tema background per section | semua route |
| `/api/v1/sunset/json` | GET | `lat`, `lng` | `{results: {date, sunrise, sunset, golden_hour, day_length, moonrise, moonset, moon_phase, moon_illumination, ...}, status, tzid}` — 30+ field sun/moon | home |
| `/api/v1/tcwc/cyclone/all` | GET | — | `{status, data: {cyclone_info: [...]}}` — sirkulasi siklon TCWC Jakarta | home |
| `/api/v1/public/maritim/nearest-location` | GET | `lat`, `long` | `{statusCode, data: {code (F.09), name (Teluk Jakarta), wilpel, geometry: Polygon GeoJSON}}` — wilayah laut terdekat | home (drawer maritim) |
| `/api/v1/sus/modelrun` | GET | — | `{model_available: [...]}` — daftar run model windmap | home (radar), /aviation, /map |
| `/api/v1/api/signature/impact/public/list/<ISO8601>` | GET | path: tanggal `YYYY-MM-DDT00:00:00Z` (7 hari ke depan) | `{data: {data: [...]}}` — daftar impact-based forecast per tanggal | /ibf, /map (layer Peringatan) |
| `/api/v1/maps/general/metadata/tiles` | GET | — | metadata tile-layer peta umum | /map |
| `/api/v1/maps/warning/metadata/tiles` | GET | — | `{sources, layers, layouts, overlays}` (18KB) | /map, home |
| `/api/v1/maps/maritim/metadata/tiles` | GET | — | idem (22KB) | /map, /maritim |
| `/api/v1/maps/aviation/metadata/tiles` | GET | — | **500 via Node** (200 via browser) | /aviation, /map |
| `/api/v1/maps/tourism/metadata/tiles` | GET | — | idem | /map |
| `/api/v1/tourism/tiles/data/tourism.json` | GET | — | POI wisata (GeoJSON/JSON) | /map |
| `/api/v1/sus/tiles/data/suspoi.json` | GET | — | POI (502 flaky saat probe; 200 via browser) | /map |
| `/api/v1/maritim/route` | GET | — | rute pelayaran (404 via Node, 200 via browser — butuh context CF) | /maritim |
| `/api/v1/maritim/water-area/water_area_point.geojson` | GET | — | GeoJSON titik area laut | /maritim |
| `/api/v1/user/subscribe-type` | GET | — | tipe subscription (auth publik token) | /premium |
| `/api/v1/developer/login` | POST | body `{email, password}` | 404 kredensial kosong; untuk akun dev | /Login, /devtools |
| `/api/v1/developer/register` | POST | — | idem | /register |
| `/api/v1/developer/token-management` (+`/services`) | GET | — | 401 tanpa login dev | /devtools/tokens |

#### Tile pattern (raster, layer peta /map)
`/api/v1/spartan/pollution/{pol}/{level}/{t0}/{t1}/{z}/{x}/{y}.png`
- `{pol}`: `co` (dan polutan lain), `{t0}/{t1}`: `YYYYMMDDHHmm` (range 1 jam), tile z/x/y standar.
- Windmap: `https://bmkg-sus.geo.id/windmap/ecmwf/1000` (+ suffix z/x/y dari client).

### B. Public API — `https://cuaca.bmkg.go.id/api/public/*` & `/api/v1/public/*` (auth: `x-public-token`)

| Endpoint | Method | Params | Response shape | Dipakai di |
|---|---|---|---|---|
| `/api/public/weather/warning` | GET | `lat`, `long` | `{statusCode, data: {today: {...}, tomorrow: {...}}}` — peringatan cuaca per wilayah | home |
| `/api/public/weather/warning/cyclone` | GET | `lat`, `long` | status siklon lokal | home |
| `/api/public/weather/weekly-temperature` | GET | `lat`, `long` | `{data: {daily: [{date, temperature}], weekly: [...]}}` — grafik "Suhu Mingguan" | home |
| `/api/public/weather/video-latest` | GET | `hashtag` (`infobmkgpws`) | `[{title, videoUrl, ...}]` — video IG terbaru | home |
| `/api/public/banners` | GET | — | `{data: [banner]}` | home |
| `/api/v1/user/subscribe-type` | GET | — | subscription tiers | /premium |

### C. Forecast API — `https://cuaca.bmkg.go.id/api/df/v1/*` (auth: Referer/Origin; param invalid → 403)

| Endpoint | Method | Params | Response shape | Dipakai di |
|---|---|---|---|---|
| `/api/df/v1/forecast/coord` | GET | `lat`, `lon` | `{lokasi: {adm1..adm4, provinsi, kotkab, kecamatan, desa, lon, lat, distance, timezone}, data: [{lokasi, cuaca: [[jam], [jam3], ...10 grup hari]}]}` — grup1 jam-per-jam, dst 3-jam-an hingga +9 hari. Item: `{datetime (ISO Z), t (°C), tcc (%), tp (mm), weather (int kode), weather_desc/_en, wd_deg, wd, wd_to, ws (km/h→label), hu (%), vs (m), vs_text, time_index, analysis_date, image (icon URL), utc_datetime, local_datetime}` | home, /perbandingan |
| `/api/df/v1/amandemen/coord` | GET | `lat`, `lon` | `{lokasi, amandemen: []}` — amandemen prakiraan (kosong = tidak ada) | home, /perbandingan |
| `/api/df/v1/adm/coord` | GET | `lat`, `lon` | `{adm1..adm4, provinsi, kotkab, kecamatan, desa, lon, lat, distance}` — resolve admin area dari koordinat | home, /perbandingan |

Error: koordinat `999` / kosong → `403 {status:403, message:"Forbidden"}` (bukan Cloudflare).

### D. Present Weather — `https://cuaca.bmkg.go.id/api/presentwx/*` (terbuka)

| Endpoint | Params | Response |
|---|---|---|
| `/api/presentwx/coord` | `lat`, `lon` | `{status, data: {lokasi, cuaca: {...}}}` — cuaca observasi saat ini (sumber kartu "Cuaca Saat Ini") |

### E. External / pendukung

| Service | URL | Keterangan |
|---|---|---|
| Spartan | `https://spartan.bmkg.go.id/map/modelrun` | `{model_available, gfs_indo, spartan, spartanobs, pcm_co, pcm_pm25, gsmap, FDRS_BRG, QPE24h, ...}` — katalog model, terbuka |
| WIDIS | `https://widis.bmkg.go.id/ndf/cgms/weather/forward` | satellite weather forward (butuh param; 404 tanpa) |
| Windmap SUS | `https://bmkg-sus.geo.id/windmap/ecmwf/1000` | ECMWF wind tiles |
| CircleGeo | `https://tiles.circlegeo.com/data/{indocg,administration}.json` | boundary administratif peta |
| Satellite Tile API | `https://satellite.bmkg.go.id/api22/modelrun` + `/api22/tile/{z}/{x}/{y}.png?tiletype=himawari9&modelname=himawari9&param={EH\|NC\|WV\|RP\|SW\|SM\|VA\|VS}&baserun={ISO-UTC}` | tile Himawari-9 TMS (skema `tms:true`), 18 frame @10 mnt, CORS `*` — dipakai kartu Citra Satelit (detail: `../penjelas/satelit.md`) |
| Inderaja (statis) | `https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_{EH,NC,WE,RP,RD}_{Area}.png` | PNG 1674×1118, **tanpa CORS → hanya `<img>`** — fallback kartu Citra Satelit |
| Blog WP | `https://cuaca.bmkg.go.id/blog/wp-json/wp/v2/` | konten /berita* — **dirender SSR** (tidak muncul di XHR) |
| Weather lama | `https://weather.bmkg.go.id/api/` | `defaultURL` di runtime config (belum terpakai di capture) |
| Chat | `tawk.to` | widget livechat |
| Analytics | Cloudflare zaraz/rum, Google GA | noise |

### Kode cuaca (`weather`) yang teramati di baseline

`0` Cerah (Sunny), `1` Cerah, `2` Cerah Berawan (Partly Cloudy), `3` Berawan (Mostly Cloudy) — mapping lengkap datang per-response via `weather_desc`/`weather_desc_en`/`image` (`api-apps.bmkg.go.id/storage/icon/cuaca/*.svg`), jadi tabel kode tidak perlu di-hardcode: pakai field `weather_desc` langsung.

### Icon assets

`https://api-apps.bmkg.go.id/storage/icon/cuaca/{cerah,cerah-berawan,berawan,...}-{am,pm}.svg` — suffix `am`/`pm` untuk siang/malam.


---

### Lampiran: Auth client (dari __NUXT_DATA__ & bundle)

### Runtime config (`window.__NUXT__.config`, di HTML tiap render)

```js
{
  public: {
    baseURL: "https://cuaca.bmkg.go.id/api/v1/",
    publicBaseURL: "https://cuaca.bmkg.go.id/api/",
    dfBaseURL: "https://cuaca.bmkg.go.id/api/df",
    presentwxBaseURL: "https://cuaca.bmkg.go.id/api/presentwx",
    defaultURL: "https://weather.bmkg.go.id/api/",
    postBlog: "https://cuaca.bmkg.go.id/blog/wp-json/wp/v2/",
    defaultLang: "id",
  },
  app: { buildId: "d2971517-78e2-4b58-b44e-499af6df6213" },
}
```

### SSR state (`__NUXT_DATA__`)

- `$spublicToken` → `{token: "<JWT type=public_access>", expiresAt: <epoch ms>}` — JWT **short-lived ~30 menit** (`iat`→`exp` 1800s), di-issue server saat render. Dikirim sebagai header **`x-public-token`** untuk `/api/public/*`.
- `$sapiKey` → JWT statis (payload `{id: "1c5adee1...", iat: 1701583379}` = Des 2023). Dikirim sebagai header **`X-API-KEY`** untuk `/api/v1/*`.

### Interceptor (dari bundle `RhJE6rBC.js` / `CSY6jMQr.js`)

```js
// axios instance v1 (timeout 9e6 ms)
r.interceptors.request.use(e => { e.headers["X-API-KEY"] = useState("apiKey").value; ... });
// axios instance devtools (timeout 1e4 ms)
m.interceptors.request.use(o => {
  o.headers.Authorization = "Bearer " + publicToken.value;
  o.headers["X-API-KEY"] = apiKeyStore.value; ...
});
```

### Cara ambil publicToken fresh (untuk probe/diff)

```bash
curl -s -A "<UA browser lengkap>" https://cuaca.bmkg.go.id/ \
  | python3 -c "import sys,re; h=sys.stdin.read(); s=h[h.find('publicToken'):]; print(re.search(r'eyJ[\w-]+\.[\w-]+\.[\w-]+',s).group(0))"
```

### Matriks header per family

| URL family | Header wajib | Tanpa header → |
|---|---|---|
| `/api/v1/*` | `X-API-KEY` | 401 "API KEY not provided!!" |
| `/api/public/*`, `/api/v1/public/*` | `x-public-token` (fresh!) | 401 "Public access token not provided" |
| `/api/df/v1/*` | `Referer` + `Origin` situs | 403 Forbidden |
| `/api/presentwx/*` | — | terbuka |
| `/api/v1/setting/find-code`, `/api/public/banners`, `spartan.bmkg.go.id/map/modelrun`, `maps/{warning,maritim}/metadata/tiles` | — | terbuka |
| `/api/v1/developer/*` | login dev | 401 |


---

# Bagian 3 — BMKG Open Data (RESMI — data.bmkg.go.id & maritim.bmkg.go.id/public_api)

> **Jalur resmi dari daftar partner BMKG.** Terdokumentasi, tanpa auth, limit 60 req/menit/IP
> (kecuali disebut lain), **WAJIB atribusi "BMKG" di UI**. Sample response tersimpan:
> `scrapping-api-bmkg/cuaca-bmkg-go-id/baseline/open-data/`. Ringkasan tabel: `bmkg-api-mapping.xlsx`
> sheet **Official Open Data**.
>
> ⚠️ Web original (cuaca.bmkg.go.id) **TIDAK memakai** API Open Data ini (0 request di baseline) —
> dia pakai API internal ISDP. Open Data = peluang jalur resmi tambahan untuk redesign.

### 3.1 API Maritim — maritim.bmkg.go.id/public_api (resmi, dari daftar partner)

**Index:** `https://maritim.bmkg.go.id/public_api/` — "Data Terbuka BMKG (Cuaca Maritim)"
Semua data digital hasil pemodelan BMKG (per 17 Feb 2025).

#### a) Cuaca Perairan — 232 wilayah perairan

| Endpoint | Isi |
|---|---|
| `GET /public_api/perairan_list` | Daftar file JSON per wilayah (name, file_date, kb) |
| `GET /public_api/perairan/{file}` | Data prakiraan 1 wilayah (contoh `F.09_Teluk%20Jakarta.json`) |
| `GET /public_api/static/wilayah_perairan.json` | **GeoJSON polygon** 232 wilayah + kode referensi (725 KB) |
| `GET /public_api/overview/gelombang.json` | Overview kategori gelombang per wilayah (today/tomorrow/h2/h3) |

- Format waktu: 4 slot prakiraan berurutan **12-12-24-24 jam** (`time_desc`: Hari ini, Besok, H+2, H+3)
- Field per slot: `weather`, `weather_desc` (narasi), **`warning_desc`** (peringatan dini cuaca buruk —
  contoh "Waspada Angin Kencang"), `wave_cat`/`wave_desc` (kategori + rentang m), `wind_from/to`,
  `wind_speed_min/max` (knot), `area_remark`
- **Kode wilayah (contoh `F.09` Teluk Jakarta) SAMA dengan kode respons internal
  `/api/v1/public/maritim/nearest-location`** → sambungan natural: GPS → nearest-location → code →
  fetch perairan resmi
- → Cocok untuk card: **Aktivitas Pesisir & Laut, Pelayaran, WaveRadarMap**

#### b) Cuaca Pelabuhan — 294 pelabuhan

| Endpoint | Isi |
|---|---|
| `GET /public_api/pelabuhan_list` | Daftar file JSON pelabuhan (port_id, name) |
| `GET /public_api/pelabuhan/{file}` | Data 1 pelabuhan (contoh `0088_Sintete.json`) |

- Per pelabuhan: `port_id`, `name`, koordinat, `type` (utama/…)
- Field per slot (2 rilis terakhir): semua field perairan **plus**: `current_from/to`,
  `current_speed_min/max` (arus cm/s), `visibility`, `rh_min/max`, `temp_min/max`,
  **`low_tide`/`high_tide` + jamnya** (pasut!)
- → Cocok untuk card: **Pelayaran / Pelabuhan, tinggi rendah pasut**

### 3.2 Prakiraan cuaca per desa (ADM4)

```
GET https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={kode_wilayah_tingkat_IV}
contoh: https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.71.03.1001
```

- Coverage: **3 hari, per 3 jam (8x/hari)**, pemutakhiran 2x sehari
- Params: `adm4` = kode wilayah Kemendagri No. 100.1.1-6117/2022 → **persis field `adm4`** yang
  dikembalikan `adm/coord` internal (sambungan natural: GPS → adm/coord → adm4 → official API)
- Field per item: `t` (°C), `hu` (%), `weather_desc`/`_en`, `ws` (km/jam), `wd`, `tcc` (%),
  `tp` (mm), `vs_text`, `analysis_date`, `image` — **hampir identik** respons internal
  `forecast/coord` → adapter existing dapat dipakai ulang
- Contoh kode resmi: `github.com/infoBMKG/data-cuaca`
- Implikasi: kandidat jalur DIRECT untuk 3-harian hourly; internal `df/forecast/coord` tetap
  berguna untuk 7–10 hari (official belum menyediakan)

### 3.3 Gempabumi (resmi — sudah dipakai redesign, path terverifikasi dari halaman open data)

Basis: `https://data.bmkg.go.id/DataMKG/TEWS/` (+ `.json` / `.xml`)

| Endpoint | Isi | Status di redesign |
|---|---|---|
| `GET .../TEWS/autogempa.json` | Gempa terbaru (M5.0+) | ✅ EarthquakeActivity |
| `GET .../TEWS/gempaterkini.json` | Daftar gempa M5.0+ terkini (15 entri) | ✅ EarthquakeHistory |
| `GET .../TEWS/gempadirasakan.json` | Gempa dirasakan (dengan felt reports) | ✅ EarthquakeHistory |
| `GET .../TEWS/tsunamiterkini.json` | **404** — path tidak tersedia (dinyatakan ada di halaman open data, tunggu path resmi) | — |

Field gempa: `Tanggal, Jam, DateTime, Coordinates, Lintang, Bujur, Magnitude, Kedalaman, Wilayah, Potensi`
(+ shakemap jpg: `https://static.bmkg.go.id/[kode_shakemap].jpg`)

### 3.4 Peringatan Dini Cuaca (Nowcast) — RSS/CAP

```
GET https://www.bmkg.go.id/alerts/nowcast/id          (RSS feed, per provinsi)
GET https://www.bmkg.go.id/alerts/nowcast/id/{kode_detail_cap}_alert.xml  (CAP, s/d kecamatan)
```

- RSS item: `title` (mis. "Hujan Lebat disertai Petir di Sumatera Barat"), `link` (CAP), `description`
- CAP 1.2 (`urn:oasis:names:tc:emergency:cap:1.2`): `event`, `severity`, `certainty`, `expires`,
  `description` (daftar kecamatan terdampak), `areaDesc`
- ⚠️ **Produk berbeda dari** `/api/public/weather/warning` internal (nowcast 3-jam vs peringatan
  harian today/tomorrow) — internal test 4 titik Sumbar = kosong saat RSS punya item (item RSS
  pun bisa stale/expired di feed)
- → Kandidat sumber peringatan yang **selalu terisi** & resmi; butuh adapter RSS/CAP baru

### 3.5 DWT — Digital Weather for Traffic (resmi, dari daftar partner)

Basis: `https://publik.bmkg.go.id/event/source/dwt/` — jam dalam **UTC**, DIRECT, tanpa auth.

#### a) Forecast per jam (jalur kereta & darat)

| Endpoint | Isi |
|---|---|
| `GET .../dwt/apiDF_Kereta/manifest_times.json` | Daftar file jam-an (window ~42 jam ke depan) |
| `GET .../dwt/apiDF_Kereta/{YYYYMMDD}HH.json` | Forecast 1 jam: **178 stasiun kereta** (jalur Jawa) |
| `GET .../dwt/apiDF_Darat/manifest_times.json` | Daftar file jam-an (window ~48 jam) |
| `GET .../dwt/apiDF_Darat/{YYYYMMDD}HH.json` | Forecast 1 jam: **1234 kecamatan** |

Format per baris (array-of-array, sample tersimpan):

```
[prov, wilayah_parent, kecamatan, lat, lon, kode_bmkg, "YYYY-MM-DD HH:00:00",
 [hu_percent, temp_c, kode_cuaca, arah_angin, kecepatan_angin], "ndf"]
ex: ["bengkulu","Kab. Bengkulu Utara","Lais",-3.517,102.014,"5010927",
     "2026-09-08 17:00:00", ["85","26","1","E","14.4"], "ndf"]
```

- `kode_cuaca` = tabel sama dengan internal (`0` Cerah, `1` Cerah Berawan, …)
- Kereta: index 0 kosong (`""`); Darat: index 0 = nama provinsi
- → Card **Weather for Traffic** (darat & kereta) — per kecamatan/stasiun, per jam UTC

#### b) PresentWeather (cuaca saat ini)

| Endpoint | Status saat test (11 Sep 2026) |
|---|---|
| `GET .../dwt/api_getdwt.php?type=pwxDarat` | 200 tapi `[]` (kosong) |
| `GET .../dwt/api_getdwt.php?type=pwxKereta` | **timeout/koneksi diputus** — flaky, butuh retry |

Catatan: ambil `{YYYYMMDD}HH` dari manifest, jangan hardcode. Manifest hanya berisi jam
yang sudah dirilis server (rolling).

---

### 3.6 Catatan implementasi maritim & nowcast (diverifikasi 15 Sep 2026)

#### a) Bentuk respons maritim — array ada di `data`, bukan `slots`
Semua dokumen perairan/pelabuhan memakai bentuk:

```
perairan : { code: "F.09", name: "Teluk Jakarta", issued: "…", info: "…", data: [ {slot}, {slot}, … ] }
pelabuhan: { port_id: "0088", name: "Sintete", latitude: …, longitude: …, type: "utama", data: [ … ] }
```

- `data` berisi **4 slot**: Hari ini, Besok, H+2, H+3 (`time_desc` ada di perairan; di pelabuhan
  slot tidak menyertakan `time_desc`, urutan tetap sama).
- ️ Kode redesign sempat membaca `doc.slots`/`doc.slot` → selalu `null` sehingga **seluruh
  integrasi maritim live tidak pernah aktif**. Sudah diperbaiki di `openData.currentSlot()`.
- Field pelabuhan **nullable**: `low_tide`, `low_tide_time`, `high_tide`, `high_tide_time`
  `null` di sebagian pelabuhan (contoh: `0101_Sunda Kelapa.json`) → UI harus menyembunyikan blok pasut.

#### b) `wilayah_perairan` — path yang benar
| URL | Hasil |
|---|---|
| `…/public_api/static/wilayah_perairan.json` | ✅ 200, 232 feature Polygon + properti `WP_1` (kode, mis. `U.04`), `WP_IMM` (nama), `WilPel`, `simbol` |
| `…/public_api/wilayah_perairan.geojson` | ❌ 404 (sempat dipakai kode → overlay peta tidak pernah muncul) |
| `…/public_api/static/wilayah_perairan.geojson` | ❌ 404 |

Join natural: `properties.WP_1`  kunci `overview/gelombang.json`  prefix nama file di `perairan_list`.

#### c) Nowcast RSS — wajib lewat proxy (tanpa CORS)
```
GET https://www.bmkg.go.id/alerts/nowcast/id          → 200, application/xml
Header CORS: TIDAK ADA  → request dari browser langsung akan diblokir
```

- Item RSS: `title`, `link` (URL CAP per provinsi), `description` (kalimat + **daftar kecamatan
  yang sangat panjang**), `author`, `category`, `guid`, `pubDate`.
- Feed bersifat **nasional** (satu feed memuat semua provinsi) → redesign memfilter per provinsi
  hasil `df/v1/adm/coord` supaya pengguna Jakarta tidak melihat peringatan Jambi.
- Severity tidak ada di RSS (hanya di CAP) → dipetakan kasar dari judul (lihat `nowcast.ts`).

- Jalur proxy yang dipakai redesign:
  - dev: Vite mem-proxy `/alerts/*` → `https://www.bmkg.go.id` (`vite.config.ts`, `NOWCAST_PROXY`).
  - prod/Docker: `api/bmkg.ts` (edge, route polos `/api-bmkg?path=alerts%2F…`) memetakan
    `alerts/*` → `https://www.bmkg.go.id/*`. Handler yang sama dipakai `server.mjs`.
- Parser: `src/services/bmkg/nowcast.ts` (murni, tanpa `import.meta.env`, bisa dites Node) +
  self-check `nowcast.check.ts`:
  `node --experimental-strip-types src/services/bmkg/nowcast.check.ts`.

#### d) Prioritas peringatan
`nowcast` (resmi, per provinsi) **menang** atas `GET /api/public/weather/warning` (internal) bila
keduanya ada. `warning` internal tetap dipakai sebagai fallback/pelengkap.

### 3.7 Open Data `prakiraan-cuaca?adm4=` — sudah dipakai sebagai fallback

```
GET https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.71.03.1001   → 200 (tanpa proxy, CORS *)
```

- **Bentuk item identik** dengan `df/v1/forecast/coord` (`data[0].cuaca` = array grup hari, item
  punya `local_datetime`) → `forecastToHourly()` dipakai ulang tanpa adapter baru.
- Dipakai di `useBmkgWeather.ts` sebagai **fallback** kalau forecast internal kosong/gagal
  (jalur resmi terdokumentasi, aman untuk jangka panjang).
- Tetap butuh `adm4` (kode wilayah 4 level), yang berasal dari endpoint internal
  `df/v1/adm/coord` — belum ada sumber `adm4` resmi independen.

### 3.8 Kualitas udara / ISPU — TIDAK ADA SUMBER (per 15 Sep 2026)

| Kandidat | Hasil |
|---|---|
| `https://ispu.bmkg.go.id` | 000 (tidak merespons) |
| `https://www.bmkg.go.id/kualitas-udara` | 301 → 404 |
| `https://api.bmkg.go.id/publik/ispu` | 404 |
| `https://ispu.menlhk.go.id` | 000 (tidak merespons) |

→ Nilai AQI/PM2,5 di redesign adalah **estimasi** (`f(suhu, hash nama kota)`), bukan data live.
Badge UI sudah diubah menjadi **"ESTIMASI"**. Jangan kembalikan ke "LIVE" sampai ada sumber resmi.

### 3.9 Dua field maritim yang belum dipakai

| Field | Status |
|---|---|
| `current_speed_min`/`_max` (arus pelabuhan) | **di-skip** — satuan ambigu (dokumen menyebut cm/s, tapi nilai 0.06–0.46 lebih mirip m/s). Tunggu konfirmasi BMKG. |
| `wind_speed_min`/`_max` perairan | dipakai (knot) untuk teks angin di kartu pelabuhan |

### 3.10 Cara membaca satu slot prakiraan (field per item)

Contoh item nyata (dari `df/v1/forecast/coord` maupun Open Data `prakiraan-cuaca` — bentuknya sama):

```json
{
  "datetime": "2026-09-16T05:00:00Z",      "t": 33,   "tcc": 33,  "tp": 0,
  "weather": 1, "weather_desc": "Cerah",   "weather_desc_en": "Sunny",
  "wd_deg": 97, "wd": "E",  "wd_to": "W",  "ws": 13.4, "hu": 36,
  "vs": 19986,  "vs_text": "> 10 km",      "time_index": "28-29",
  "analysis_date": "2026-09-15T00:00:00",
  "image": "https://api-apps.bmkg.go.id/storage/icon/cuaca/cerah-am.svg",
  "utc_datetime": "2026-09-16 05:00:00",   "local_datetime": "2026-09-16 12:00:00"
}
```

| Field | Arti | Satuan (terverifikasi) | Dipakai di redesign |
|---|---|---|---|
| `datetime` | waktu slot, ISO **UTC** (ada `Z`) | – | tidak (pakai `local_datetime`) |
| `utc_datetime` / `local_datetime` | waktu slot versi string `YYYY-MM-DD HH:mm:ss` (UTC vs lokal WIB/WITA/WIT) | – | ✅ `local_datetime` → tanggal/jam |
| `t` | suhu udara | °C | ✅ suhu |
| `hu` | kelembapan relatif | % | ✅ kelembapan |
| `ws` | kecepatan angin | **km/jam** (resmi) | ✅ angin (label UI "km/j") |
| `wd` / `wd_to` | arah angin **dari** / **menuju** (mata angin) | – | ✅ `wd` (arah datang) |
| `wd_deg` | derajat arah angin dari (0–360) | ° | ✅ rotasi ikon panah |
| `tcc` | tutupan awan total | % | ⚠️ dipakai sebagai proksi UV (bukan UV asli) |
| `tp` | curah hujan periode ini | mm | ✅ tapi `%` badge = `min(100, tp × 20)` — **aproksimasi**, bukan probabilitas hujan |
| `weather` | kode kondisi cuaca (angka) | – | ❌ (pakai `weather_desc`) |
| `weather_desc` / `_en` | kondisi cuaca teks (ID/EN) | – | ✅ status + pemilihan ikon |
| `vs` | jarak pandang (numerik) | **meter** (`19986` → "> 10 km"); tabel resmi hanya mendokumentasikan `vs_text` | ✅ `vs/1000` km |
| `vs_text` | jarak pandang versi teks | km | ❌ (pakai numerik) |
| `time_index` | label blok jam relatif ke `analysis_date` (mis. `28-29` = jam ke-28–29) | – | ❌ (pakai `local_datetime`) |
| `analysis_date` | waktu produksi run prakiraan (UTC) | – | ❌ |
| `image` | URL ikon cuaca resmi (SVG) | – | ❌ (redesign pakai ikon lucide sendiri) |

**Yang TIDAK ada di response:** `tmin`/`tmax` (min–max suhu harian) dan **probabilitas hujan**.
Karena itu: kartu strip 8 hari & tab Suhu hanya memakai **satu suhu per hari** (slot pertama),
dan badge `%` hujan adalah `tp × 20` — aproksimasi, bukan peluang hujan resmi.

**Struktur:** item-item ini dikelompokkan **per hari** → `data[0].cuaca` = array grup hari
(10 grup di API internal `df/v1/forecast/coord`, 3 grup di Open Data `prakiraan-cuaca`),
tiap grup berisi slot per 3 jam (8 slot/hari). Ambil `cuaca[i][0]` = slot pertama hari ke-i.


## Komparasi: original vs redesign vs API resmi


> Satu-satunya dokumen komparasi API. Riwayat arsitektur & plan implementasi:
> lihat git history (commit `242c9ee`) — dipangkas agar dokumen tetap ramping.

> Komparasi API antara **baseline scraping** (`scrapping-api-bmkg/cuaca-bmkg-go-id/`, dianggap
> source original) dan **project redesign** (`src/`). Fokus: endpoint mana yang **belum
> diimplementasikan** di redesign, mana yang diimplementasikan dengan **sumber berbeda**.
>
> Versi tabel: `bmkg-api-mapping.xlsx` (sheet API Mapping) (regenerate: edit manual di file xlsx).
> Baseline di-capture: 8 Sep 2026.
> **Update 9 Sep**: integrasi fase 1–5 selesai → status kini: 8 TERIMPLEMENTASI,
> 2 SEBAGIAN, 10 BELUM, 8 BEDA-SUMBER, 4 REDESIGN-ONLY (lihat `team-notes.md`).

### Ringkasan

| Status | Jumlah | Arti |
|---|---|---|
| 🔴 **BELUM** | **19** | Endpoint original belum diimplementasikan — data masih mock / fitur tidak ada |
| 🟡 **BEDA-SUMBER** | **9** | Fitur ada di redesign, tapi datanya dari sumber berbeda (mock/OSM/OSRM/inderaja/Carto) |
| 🔵 **REDESIGN-ONLY** | **4** | Sumber yang hanya dipakai redesign (tidak ada di original) |

**Catatan penting:** angka di tabel atas adalah **hasil audit awal (10 Sep 2026)** dan
sudah tidak menggambarkan kondisi sekarang. Per **15 Sep 2026** sebagian besar kartu utama
sudah memakai data live — rincian per kartu ada di sheet **Audit Content Card**
(`bmkg-api-mapping.xlsx`) dan `team-notes.md` §6.

| Yang sudah LIVE | Sumber |
|---|---|
| Dashboard cuaca (sekarang, per jam, 10 hari), warning/nowcast, sunset, gempa, berita | internal `df`/`public`/`presentwx` + RSS nowcast resmi |
| Peta maritim — **379 wilayah perairan resmi** + popup detail | `dataweb.bmkg.go.id/maritim/fisp` (lewat gateway sejak 1 Des 2026) |
| Kartu pelabuhan terdekat + pasut | `public_api/pelabuhan_list` + `pelabuhan/{file}.json` |
| Transportasi (DWT jalan/kereta, maritim perairan), advisor maritim, forecast per titik rute | campuran internal + public_api |
| Aktivitas darat (POI: nilai cuaca live per titik) | `df/forecast/coord` per lat-lng POI |
| **Fallback resmi** bila forecast internal kosong/gagal | `api.bmkg.go.id/publik/prakiraan-cuaca?adm4=` |

Yang **masih mock/estimasi** beserta alasannya: kualitas udara/ISPU (tidak ada sumber —
`ispu.bmkg.go.id` & `ispu.menlhk.go.id` tidak merespons, `api.bmkg.go.id/publik/ispu` 404),
`comfortIndex.tempText`, daftar POI AroundActivity & LocationSearch (memang konten kurasi),
layer angin/cuaca + mode pelabuhan di peta maritim (tidak ada endpoint bulk — 232/294 request),
sisa `maritimeAdvisorData`, `MajorCitiesCarousel`, dan `mockData.ts` (kini murni fallback
saat API gagal).

**Aviation advisor sudah TIDAK lagi termasuk mock** (1 Des 2026). METAR, SPECI, TAF, dan
SIGMET diambil dari `web-aviation.bmkg.go.id` (token barrier). Yang tetap statis di dalam
drawer hanya: SOP checklist & kontak darurat (panduan, bukan data cuaca). Sektor PIREP
dihapus (1 Des 2026) karena BMKG tidak menerbitkan laporan pilot lewat API. Rincian: `../penjelas/penerbangan.md`.

### Prioritas implementasi yang disarankan

1. **`/api/df/v1/forecast/coord`** — sumber 80% konten dashboard (cuaca saat ini, 10 hari,
   per jam, tema day/night). Auth paling ringan (cukup Referer/Origin).
2. **`/api/presentwx/coord`** — kartu cuaca saat ini (terbuka, tanpa auth).
3. **`/api/public/weather/warning`** — panel peringatan (butuh `x-public-token` fresh).
4. **`/api/public/weather/weekly-temperature`** — grafik suhu mingguan.
5. **`/api/df/v1/adm/coord`** — replace Nominatim untuk resolve admin area (sudah ada
   geolocation handler di `App.vue`, tinggal ganti sumber + fallback Nominatim).

Catatan auth singkat (detail: `scrapping-api-bmkg/cuaca-bmkg-go-id/api_client_auth.md`):

| Family | Header wajib |
|---|---|
| `/api/df/*` | `Referer: https://cuaca.bmkg.go.id/` + `Origin` |
| `/api/presentwx/*` | — |
| `/api/v1/*` | `X-API-KEY` (JWT statis, ada di baseline `__NUXT_DATA__`) |
| `/api/public/*` | `x-public-token` (JWT 30 menit, ambil fresh dari HTML homepage) |


### Status implementasi (10 Sep 2026)

| Fase | Isi | Status |
|---|---|---|
| 0 | Proxy dev (path identik upstream) + Vercel function + service client | ✅ |
| 1 | `forecast/coord` + `presentwx/coord` → dashboard live | ✅ |
| 2 | `warning` + `sunset/json` (+ `weekly-temperature` fetch-ready*) | ✅ |
| 3 | `adm/coord` (BMKG primary, Nominatim fallback) + `amandemen` toast + `video-latest` + `cyclone` | ✅ |
| 4 | `nearest-location` fetch-ready*; layer peta live** | ✅ |
| 5 | Berita WP REST + video → `NewsSection` | ✅ |

`*` data ter-fetch, slot UI menyusul. `**` layer peta masih CartoCDN.
Smoke test A–D lulus (10 Sep); E (deploy Vercel) ditunda.

#### Fase 6 — Tier A & B (15 Sep 2026)

| # | Item | Status |
|---|---|---|
| A1 | Bug `currentSlot()` (`doc.data`, bukan `doc.slots`) — sebelumnya mematikan **seluruh** integrasi maritim live | ✅ |
| A2 | Peta maritim live: 232 polygon wilayah perairan resmi + warna/label overview + popup detail | ✅ |
| A3 | Section Berita dirender (`NewsSection` — datanya sudah lama ter-fetch tapi tidak dipakai) | ✅ |
| A4 | "Aktivitas Pelayaran" pakai gelombang resmi (bukan estimasi angin) | ✅ |
| A5 | AroundActivityPanel: nilai cuaca live per titik POI | ✅ |
| B6 | Peringatan dini **nowcast RSS resmi**, difilter per provinsi (proxy `/alerts` baru) | ✅ |
| B7 | Kartu **Pelabuhan & Pasut** (pasut dikonversi ke WIB/WITA/WIT) | ✅ |
| B8 | Fallback jalur resmi `prakiraan-cuaca?adm4=` | ✅ |
| B9 | `WaveRadarMap` bug properti diperbaiki, **sengaja tidak dipasang** (duplikat peta maritim) | ⏸️ |

Verifikasi: `npm run build` lolos + smoke test browser (0 page error; 7 request live 200,
termasuk 232 wilayah perairan dan pelabuhan Sunda Kelapa). Detail: `team-notes.md` §6.

### ⚠️ Endpoint yang WAJIB lewat proxy (kondisi dev saat ini)

Untuk tim dev: request dari **browser langsung** ke endpoint di bawah ini **pasti ditolak**
server BMKG (403), karena server memeriksa `Referer`/`Origin` — dua header yang **tidak bisa
diatur dari JavaScript** (forbidden/otomatis oleh browser). Makanya di dev, request ini
dilewatkan proxy Vite (`vite.config.ts`) yang meng-inject header-nya di sisi server.
Di network tab devtools, request tetap tampil dengan **path identik upstream** (`/api/df/...`,
`/api/public/...`) — hanya host-nya localhost.

| Prefix | Endpoint di project | Header di-inject proxy | Alasan |
|---|---|---|---|
| `/api/df` | `forecast/coord`, `adm/coord`, `amandemen/coord` | `Referer` + `Origin` | server cek Referer harus cuaca.bmkg.go.id |
| `/api/public` | `weather/warning`, `weather/weekly-temperature`, `weather/video-latest`, `weather/warning/cyclone`, `banners` | `x-public-token` (auto-refresh 30 m) | server cek Origin harus cuaca.bmkg.go.id |
| `/api/v1/public` | `maritim/nearest-location` | `x-public-token` + `X-API-KEY` | idem |
| `/api/v1/user` | `subscribe-type` (belum dipakai) | `x-public-token` + `X-API-KEY` | idem |
| `/blog` | WP REST berita | `Referer` | konsistensi + tanpa CORS terjamin |
| `/alerts` | RSS nowcast peringatan dini (`www.bmkg.go.id/alerts/nowcast/id`) | — (proxy murni) | **upstream tidak mengirim header CORS** → browser diblokir tanpa proxy |

**DIRECT (tanpa proxy — browser bisa panggil langsung, URL penuh tampil di devtools):**
`/api/presentwx/coord`, `/api/v1/sunset/json`, `/api/v1/tcwc/cyclone/all`, dan seluruh
endpoint `/api/v1/*` lainnya yang auth-nya hanya `X-API-KEY` (maps metadata, sus/modelrun,
tourism.json, maritim/route, water-area, impact list), plus service eksternal (spartan,
bmkg-sus, circlegeo), `api.bmkg.go.id/publik/*` (Open Data, CORS `*`), seluruh
`dataweb.bmkg.go.id/maritim/fisp` (tanpa CORS), dan redesign-only (Nominatim/Overpass/OSRM/TEWS).

Kolom **"Akses (dev)"** di `bmkg-api-mapping.xlsx` (sheet API Mapping) dan kolom **"Akses di Dev"** di
`catatan-dev-team.xlsx` (sheet Web) sudah menandai ini per baris.

### Tabel mapping lengkap

#### C. DF Forecast (Referer/Origin)

| Endpoint | Dipakai di Original | Komponen Redesign | Status | Sumber Pengganti |
|---|---|---|---|---|
| `GET /api/df/v1/forecast/coord?lat=&lon=` | Dashboard (cuaca saat ini, 10 hari, per jam), /perbandingan | `CurrentWeather.vue`, `ForecastPanel.vue`, `ForecastTemperatureChart.vue`, `ForecastPrecipitationChart.vue`, `ForecastAirQualityChart.vue` | 🔴 BELUM | `mockData.ts` |
| `GET /api/df/v1/adm/coord?lat=&lon=` | Resolve lokasi admin dari koordinat | `App.vue` (geolocation) | 🟡 BEDA-SUMBER | Nominatim reverse |
| `GET /api/df/v1/amandemen/coord?lat=&lon=` | Amandemen prakiraan | — | 🔴 BELUM | — |

#### D. Present Weather (terbuka)

| Endpoint | Dipakai di Original | Komponen Redesign | Status | Sumber Pengganti |
|---|---|---|---|---|
| `GET /api/presentwx/coord?lat=&lon=` | Kartu "Cuaca Saat Ini" | `CurrentWeather.vue` | 🔴 BELUM | `mockData.ts` |

#### B. Public API (x-public-token)

| Endpoint | Dipakai di Original | Komponen Redesign | Status | Sumber Pengganti |
|---|---|---|---|---|
| `GET /api/public/weather/warning?lat=&long=` | Peringatan wilayah (today/tomorrow) | `AlertsPanel.vue` | 🔴 BELUM | `mockData.ts` (warningAlertsMap) |
| `GET /api/public/weather/warning/cyclone` | Status siklon lokal | — | 🔴 BELUM | — |
| `GET /api/public/weather/weekly-temperature` | Grafik "Suhu Mingguan" | `ForecastTemperatureChart.vue` | 🔴 BELUM | `mockData.ts` |
| `GET /api/public/weather/video-latest?hashtag=` | Video IG terbaru | `NewsSection.vue` | 🔴 BELUM | `mockData.ts` (newsArticles) |
| `GET /api/public/banners` | Banner promo | — | 🔴 BELUM | — |

#### A. ISDP v1 (X-API-KEY)

| Endpoint | Dipakai di Original | Komponen Redesign | Status | Sumber Pengganti |
|---|---|---|---|---|
| `GET /api/v1/setting/find-code?code=active` | Tema background per section | `cityThemes.ts` | 🟡 BEDA-SUMBER | Tema statis lokal |
| `GET /api/v1/sunset/json?lat=&lng=` | Info matahari & bulan (30+ field) | `CurrentWeather.vue` (day/night) | 🔴 BELUM | Data statis |
| `GET /api/v1/tcwc/cyclone/all` | Sirkulasi siklon TCWC | — | 🔴 BELUM | — |
| `GET /api/v1/public/maritim/nearest-location` | Wilayah laut terdekat | `WaveRadarMap.vue`, `MaritimeAdvisorDrawer.vue` | 🔴 BELUM | — |
| `GET /api/v1/maritim/route` | Rute pelayaran | `TransportWeather.vue` | 🟡 BEDA-SUMBER | OSRM |
| `GET /api/v1/maritim/water-area/water_area_point.geojson` | Titik area laut | — | 🔴 BELUM | — |
| `GET /api/v1/sus/modelrun` | Katalog run model radar/windmap | — (windmap belum dibuat) | 🟡 BEDA-SUMBER | — (katalog radar/windmap, bukan satelit) |
| `GET /api/v1/api/signature/impact/public/list/<tanggal>` | IBF 7 hari (/ibf, /map) | — | 🔴 BELUM | — |
| `GET /api/v1/maps/*/metadata/tiles` (5 varian) | Metadata layer peta | `SatelliteMap.vue`, `WaveRadarMap.vue` | 🟡 BEDA-SUMBER | CartoCDN basemap |
| `GET /api/v1/tourism/tiles/data/tourism.json` | POI wisata | `LandBasedActivities.vue` | 🟡 BEDA-SUMBER | Overpass (OSM) |
| `GET /api/v1/sus/tiles/data/suspoi.json` | POI umum /map | `LandBasedActivities.vue` | 🟡 BEDA-SUMBER | Overpass (OSM) |
| `GET /api/v1/spartan/pollution/{pol}/{lvl}/{t0}/{t1}/{z}/{x}/{y}.png` | Tile polusi | `ForecastAirQualityChart.vue` | 🔴 BELUM | `mockData.ts` |
| `GET /api/v1/user/subscribe-type` | Tipe subscription (/premium) | — | 🔴 BELUM | — |
| `POST /api/v1/developer/{login,register,...}` | Console developer | — | 🔴 BELUM | — (opsional, tak relevan untuk publik) |

#### E. Eksternal yang dipakai Original

| Endpoint | Dipakai di Original | Komponen Redesign | Status | Sumber Pengganti |
|---|---|---|---|---|
| `spartan.bmkg.go.id/map/modelrun` | Katalog 14+ model (GFS, SPARTAN, QPE, FDRS, dll) | — | 🔴 BELUM | — |
| `widis.bmkg.go.id/ndf/cgms/weather/forward` | Data satelit CGMS | `SatelliteMap.vue` | 🟢 SETARA | Satellite Tile API `satellite.bmkg.go.id/api22` — peta interaktif 8 param + 18 frame (detail: `../penjelas/satelit.md`) |
| `bmkg-sus.geo.id/windmap/ecmwf/1000` | Tile angin ECMWF | — | 🔴 BELUM | — |
| `tiles.circlegeo.com/data/{indocg,administration}.json` | Boundary administratif | `SatelliteMap.vue` | 🟡 BEDA-SUMBER | CartoCDN |
| `cuaca.bmkg.go.id/blog/wp-json/wp/v2/` | Konten /berita* (SSR) | `NewsSection.vue` | 🔴 BELUM | `mockData.ts` |

#### R. Redesign-Only (tidak dipakai original)

| Sumber | Komponen Redesign | Catatan |
|---|---|---|
| `data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json` | `EarthquakeActivity.vue`, `EarthquakeHistory.vue` | Legacy BMKG endpoint — fitur gempa tidak ada di original |
| `nominatim.openstreetmap.org` (search/reverse) | `App.vue`, `LandBasedActivities.vue` | Pengganti adm/coord + pencarian lokasi |
| `overpass-api.de/api/interpreter` | `LandBasedActivities.vue` | POI aktivitas darat |
| `router.project-osrm.org/route/v1/driving` | `TransportWeather.vue` | Routing transport darat |

### Cara memakai dokumen ini

- Untuk mulai integrasi: ambil dari **prioritas** di atas; sample response & shape ada di
  `scrapping-api-bmkg/cuaca-bmkg-go-id/baseline/api_probes/` (per kota) dan `baseline/<route>/`.
- Untuk audit: buka `bmkg-api-mapping.xlsx` (sheet API Mapping) (filter kolom Status/Family).
- Update mapping: edit manual di `bmkg-api-mapping.xlsx` (xlsx satu file, main di sheet).
