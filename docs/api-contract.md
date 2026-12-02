# Kontrak API — gateway BMKG

Dokumen ini untuk **mesin dan AI**: skema, aturan, dan riwayat perubahan.
Untuk manusia, buka halaman `/api-docs` (perlu login) — isinya sama plus contoh.

Kode: `api/**/*.js` · bentuk respons: `lib/normalize.js` · gerbang: `lib/http.js`
Katalog langsung dari server: `GET /api` (JSON, tanpa auth).

---

## Aturan yang mengikat

1. **Semua endpoint wajib `Authorization: Bearer <jwt>`** (Keycloak, realm
   `bmkg-partner`). Tanpa token → `401 UNAUTHORIZED`. Model auth **satu** untuk
   web partner, mobile, dan dashboard (opsi A).
2. **Tidak ada data contoh di lapisan ini.** Kalau BMKG gagal, jawabannya error
   `502 UPSTREAM_ERROR`. Mock hanya ada di widget/dashboard, tidak di sini.
   Alasannya: aplikasi pemanggil tidak boleh menampilkan berita/angka karangan
   tanpa tahu itu karangan.
3. **Error selalu** `{ error, code, reason }`. Pakai `code`, jangan teks `error`.

   | code | HTTP | arti |
   |---|---|---|
   | `UNAUTHORIZED` | 401 | token tidak ada / tanda tangan tidak sah |
   | `BAD_REQUEST` | 400 | `lat`/`lon` hilang atau bukan angka |
   | `UPSTREAM_ERROR` | 502 | BMKG menolak atau mati — bukan salah pemanggil |
   | `NOT_FOUND` | 404 | endpoint tidak ada |

4. **Nama field mengikuti artinya**, bukan nama BMKG (`t` → `temp`, `tp` →
   `precipitation`, `hu` → `humidity`, `ws` → `windSpeed`, `weather_desc` →
   `condition`).
5. **Tidak ada `icon`** di respons. Nama ikon adalah urusan UI; menurunkannya
   dari `condition` (lihat `descToIcon` di `src/services/bmkg/adapters.ts`).
6. **Tanpa versi di URL.** Karena itu: jangan ganti nama/arti field, hanya boleh
   menambah. Setiap perubahan dicatat di bagian *Riwayat* di bawah.
7. **Waktu lokal Indonesia** dikirim apa adanya dari BMKG (`date` + `time`
   terpisah). `visibility` bisa `null` — artinya BMKG tidak mengirim, **bukan** nol.

---

## Dua hal yang mudah disalahpahami

### `precipitation` bukan peluang hujan

```js
// lib/normalize.js
precipitation: mm <= 0 ? 0 : Math.min(100, Math.round(mm * 20))
```

Nilai 0–100 dari **curah hujan** (mm × 20, dibatasi 100). 2 mm → 40.
Nama field dipertahankan atas keputusan produk; artinya **intensitas hujan**.
Kalau pemanggil menampilkannya sebagai "peluang hujan 40%", itu salah tafsir.

### `derived` bukan data BMKG

```js
observation.derived = {
  feelLike: Math.round(temp + Math.max(0, (humidity - 50) / 10)),  // aproksimasi heat index
  uvIndex: cloud > 70 ? 2 : cloud > 40 ? 5 : 8,                    // hanya dari tutupan awan
}
```

Keduanya disimpan **di dalam objek `derived`** supaya bedanya terlihat secara
struktural, bukan hanya lewat komentar. `uvIndex` mengabaikan jam dan lintang —
jangan dipakai untuk klaim resmi.

---

## Endpoint

| Endpoint | Query | Respons |
|---|---|---|
| `GET /api/weather/current` | `lat`, `lon` | `{ region, observation }` |
| `GET /api/weather/forecast` | `lat`, `lon` | `{ region, hours[] }` |
| `GET /api/weather/alerts` | `lat`, `lon` | `{ alerts[] }` |
| `GET /api/weather/nowcast` | `province?` | `{ total, alerts[] }` |
| `GET /api/weather/weekly-temperature` | `lat`, `lon` | `{ daily[], weekly[] }` |
| `GET /api/weather/cyclones` | — | `{ cyclones[] }` |
| `GET /api/weather/amendment` | `lat`, `lon` | `{ region, count, items[] }` — `items` **belum pernah teramati terisi** |
| `GET /api/weather/forecast-official` | `adm4` | `{ region, hours[] }` (jalur cadangan) |
| `GET /api/regions/highlights` | - | `{ regions[] }` |
| `GET /api/venues/nearby` | `lat`, `lon`, `radius?`, `limit?` | `{ venues[] }` |
| `GET /api/weather/sun-times` | `lat`, `lon` | `{ sunrise, sunset, moonPhase, … }` |
| `GET /api/marine/nearest` | `lat`, `lon` | `{ marine }` |
| `GET /api/marine/ports` | `lat?`, `lon?` | `{ ports[] }` atau `{ port, distanceKm }` |
| `GET /api/marine/waves` | — | `{ zones[] }` |
| `GET /api/geo/region` | `lat`, `lon` | `{ region }` |
| `GET /api/geo/district-weather` | `lat?`, `lon?`, `kind?` | `{ file, stations[] }` atau `{ file, station }` |
| `GET /api/news` | — | `{ videos[], posts[], warnings[] }` |
| `GET /api/aviation/sigmet` | `fir?` | `{ count, fir[], bulletins[], dropped, checkedAt }` — **hanya yang berlaku sekarang** |
| `GET /api/aviation/summary` | — | `{ count, withData, stations[] }` — 22 bandara daftar kita, 1 permintaan upstream |
| `GET /api/aviation/taf` | `icao` **atau** `lat`+`lon` | `{ station, issuedAt, validFrom, validUntil, taf }` — prakiraan per periode |
| `GET /api/aviation/metar` | `icao` **atau** `lat`+`lon` | `{ station, observedAt, metar }` — METAR terakhir, **sudah diurai jadi angka** (lihat §Penerbangan) |
| `GET /api/sky/sun-times` | `lat`, `lon` | **alias lama** `weather/sun-times` — dipertahankan supaya pemanggil tidak putus |
| `GET /api` | — | katalog endpoint (tanpa auth) |

### Cache

**Tidak ada endpoint yang menyimpan respons.** `regions/highlights`,
`venues/nearby`, dan `search` selalu meneruskan permintaan ke BE/BMKG, supaya
perubahan di sumbernya langsung terlihat. Alasan historisnya nyata: cache 5–30
menit pernah membuat perubahan di BE tidak muncul di network tab, dan yang
disalahkan lebih dulu adalah BE.

Yang masih disimpan hanya **kredensial, bukan data**:

| Yang di-cache | TTL | File |
|---|---|---|
| JWKS Keycloak (kunci verifikasi token) | 10 menit | `lib/jwt.js` |
| `x-public-token` BMKG (hasil ekstrak HTML beranda) | 25 menit | `lib/upstream.js` |
| Token Keycloak service | sampai `exp` | `api/embed-token.ts` |

Pencarian lokasi (`api/widget-search.js`) tidak lagi menyimpan kredensial: sumber
sekarang `cuaca.bmkg.go.id/api/df/v1/adm/search` yang hanya menuntut header
`Referer` tetap, bukan `x-api-key` hasil scrape HTML.

Tidak ada cache di disk — semuanya di memori instance, jadi restart proses
mengosongkannya. Di sisi browser juga tidak ada cache HTTP: semua respons `json()`
memakai `Cache-Control: no-store`.

Pengecualian di luar gateway: `src/services/bmkg/openData.ts` (maritim) masih
menyimpan hasil 30 menit di memori **browser** untuk data yang diambil langsung
dari `maritim.bmkg.go.id`. Itu hilang saat halaman dimuat ulang.

### `region`

```json
{
  "province": "DKI Jakarta",
  "city": "Kota Adm. Jakarta Barat",
  "district": "Pal Merah",
  "village": "Slipi",
  "codes": { "adm1": "31", "adm2": "31.73", "adm3": "31.73.07", "adm4": "31.73.07.1002" },
  "lat": -6.194, "lon": 106.801,
  "distanceKm": 0
}
```

`lat`/`lon` di sini adalah **titik yang dipakai BMKG**, bukan input mentah —
bisa berbeda beberapa ratus meter dari yang dikirim.

### `hours[]` / `observation`

```json
{
  "date": "2026-11-25", "time": "15:00",
  "temp": 28, "precipitation": 52, "condition": "Hujan Ringan",
  "humidity": 81, "windSpeed": 4.5, "windDirection": "W",
  "visibility": null
}
```

`observation` = bentuk yang sama + `derived`.

Upstream mengirim `cuaca` sebagai **array bersarang** (satu array per hari).
Di sini sudah diratakan jadi `hours[]` dan diurutkan naik menurut `date`+`time`.

### `venues[]`

```json
{
  "id": "01a23141-7eda-7023-a31f-bcb86643b567",
  "name": "RTHP Surokarsan",
  "address": "Kampung Surokarsan, Wirogunan, Mergangsan, Kota Yogyakarta",
  "lat": -7.808, "lng": 110.374,
  "activities": ["BADMINTON", "PLAYGROUND", "WALKING"],
  "images": [],
  "distanceKm": 0.8
}
```

- `id` = UUID dari BE (bukan angka seperti data contoh lama, jadi jangan dipakai sebagai indeks).
- `activities` = array **string** (BE mengirim `[{name}]`).
- `images` **boleh kosong** — untuk semua venue yang ada sekarang memang kosong. UI wajib punya gambar cadangan (`src/data/placeImage.ts`); jangan sembunyikan blok foto.
- `distanceKm` = **turunan kita** dari titik pencarian, bukan kiriman BE.
- `lat`/`lng` = bentuk kita. BE mengirim `coordinates: [bujur, lintang]` (urutan GeoJSON — mudah tertukar), dan itu dibalik di `api/venues/nearby.js`, tidak pernah sampai ke pemanggil.

### Sumber upstream per endpoint

| Endpoint | Upstream |
|---|---|
| `weather/current` | `cuaca.bmkg.go.id/api/presentwx/coord` |
| `weather/forecast` | `cuaca.bmkg.go.id/api/df/v1/forecast/coord` |
| `weather/alerts` | `cuaca.bmkg.go.id/api/public/weather/warning` |
| `weather/nowcast` | `www.bmkg.go.id/alerts/nowcast/id` (RSS) |
| `weather/weekly-temperature` | `cuaca.bmkg.go.id/api/public/weather/weekly-temperature` |
| `weather/cyclones` | `cuaca.bmkg.go.id/api/v1/tcwc/cyclone/all` |
| `weather/sun-times` | `cuaca.bmkg.go.id/api/v1/sunset/json` |
| `marine/nearest` | `cuaca.bmkg.go.id/api/v1/public/maritim/nearest-location` |
| `marine/regions` · `marine/region` | `dataweb.bmkg.go.id/maritim/fisp/multi-api/wipro_id-en.json` + `perairan/{code}.json` |
| `marine/ports` · `marine/port` | `.../port_id-en.json` + `pelabuhan/{code}.json` |
| `marine/geo` | `.../wilpro_wport_en-id.json` |
| `marine/warnings` | `.../wave-warning.json` + `api/warning/banjirrob/banjirrob_combine.json` |
| `marine-weather/nearest` | `cuaca.bmkg.go.id/api/v1/public/maritim/nearest-location` (basis lama, kode lama) |
| `geo/region` | `cuaca.bmkg.go.id/api/df/v1/adm/coord` |
| `aviation/metar` | `web-aviation.bmkg.go.id/api/v1/metar-speci/{icao}` (host & token terpisah; METAR + SPECI sekaligus) |
| `aviation/summary` | `web-aviation.bmkg.go.id/api/v1/metar-speci/{22 ICAO dipisah koma}` (1 permintaan) |
| `aviation/taf` | `web-aviation.bmkg.go.id/api/v1/taf/{icao}` |
| `aviation/sigmet` | `web-aviation.bmkg.go.id/api/v1/sigmet` (`?db=ID`, atau `sigmet/{fir}`) |
| `geo/district-weather` | `publik.bmkg.go.id/event/source/dwt/apiDF_Darat\|Kereta/…` |
| `weather/amendment` | `cuaca.bmkg.go.id/api/df/v1/amandemen/coord` |
| `weather/forecast-official` | `api.bmkg.go.id/publik/prakiraan-cuaca?adm4=` |
| `news` | `…/blog/wp-json/wp/v2/posts` + `…/api/public/weather/video-latest` |

Header yang tidak bisa dilakukan browser disuntik di `lib/upstream.js` — satu
tempat, dipakai juga oleh proxy mentah `/api/bmkg`. Aturannya per jenis path,
bukan per endpoint:

| Path upstream | Host | Header yang disuntik |
|---|---|---|
| `alerts/…` (RSS) | `www.bmkg.go.id` | `User-Agent`, `Accept: application/xml` |
| `event/…` (DWT) | `publik.bmkg.go.id` | `User-Agent`, `Accept: application/json` |
| `api/v1/…` | `cuaca.bmkg.go.id` | `Referer`, `Origin`, `User-Agent` + **`X-API-KEY`** (kunci publik yang tertanam di JS BMKG) |
| `api/public/…`, `v1/public/…`, `v1/user/…` | `cuaca.bmkg.go.id` | sama + **`x-public-token`** hasil ekstrak HTML beranda, cache 25 menit |
| selain itu (`df/`, `presentwx/`) | `cuaca.bmkg.go.id` | `Referer`, `Origin`, `User-Agent` |

Kalau BMKG merotasi kunci itu, jawabannya jadi `502` yang jelas — bukan angka
karangan. Satu tempat untuk memperbaikinya: `lib/upstream.js`.

---

## Spesifikasi OpenAPI

Selain dokumen ini dan halaman `/api-docs`, tersedia spesifikasi mesin:

| URL | Isi | Auth |
|---|---|---|
| `GET /v3/api-docs` | OpenAPI 3.0.3 (JSON) | tidak — dokumentasi harus bisa dibaca sebelum punya token |
| `GET /api` | katalog ringkas | tidak |

URL `/v3/api-docs` sengaja meniru springdoc supaya tim yang biasa membuka
Swagger langsung mengenalinya. Bisa ditempel ke Swagger UI, Postman, atau
dipakai `openapi-generator` untuk membuat klien Android.

Spesifikasinya ditulis di `lib/openapi.js` — **bukan** hasil generate dari kode,
karena endpoint kita tidak memakai decorator. Konsekuensinya: kalau endpoint
berubah, file itu yang harus diperbarui. Yang menjaga agar tidak basi:

```bash
# 1. sah menurut aturan OpenAPI (validator resmi)
curl -s localhost:5173/v3/api-docs > /tmp/openapi.json
npx @redocly/cli lint /tmp/openapi.json

# 2. daftar path cocok dengan katalog GET /api (tidak ada yang tertinggal)

# 3. contoh respons benar-benar cocok dengan respons sungguhan
```

Pemeriksaan ketiga penting: dokumentasi yang menyebut field yang tidak pernah
dikirim server adalah kebohongan yang lebih halus daripada salah ketik biasa.
Empat endpoint sengaja **tanpa contoh** (`marine/ports`, `marine/waves`,
`geo/district-weather`, `/api`) karena jalur suksesnya belum pernah teramati —
lebih baik kosong daripada dikarang.

---

## Siapa yang memakai kontrak ini

**Dashboard dan 25 widget embed memakai endpoint di atas** — bukan jalur mentah
BMKG lagi. Konsekuensinya disengaja: kalau kontrak berubah, produk kita sendiri
ikut rusak lebih dulu, jadi kontrak tidak bisa basi diam-diam.

Yang masih memanggil di luar gateway, beserta alasannya:

| Pemanggil | Masih memanggil | Alasan |
|---|---|---|
| `openData.ts` (maritim) | — (lewat `/api/marine/*`) | sudah dipindah 1 Des 2026; tidak ada akses langsung |
| `satellite.bmkg.go.id`, `inderaja.bmkg.go.id` | langsung dari widget | tile gambar publik, tanpa token, tanpa CORS — bukan data yang perlu dinormalkan |

Semua ke `cuaca.bmkg.go.id`, `www.bmkg.go.id`, `publik.bmkg.go.id`, dan
`api.bmkg.go.id` sudah lewat gateway.

---

## Status upstream (diuji 25 Nov 2026)

| Upstream | Status | Akibat |
|---|---|---|
| `presentwx`, `forecast`, `adm`, `warning`, `weekly-temperature`, `sunset`, `cyclone`, `video-latest` | 200 | normal |
| `alerts/nowcast/id` (RSS) | 200 | normal |
| `maritim.bmkg.go.id/public_api/*` | **302 → /apidoc** | sudah tidak dipakai; diganti `dataweb.bmkg.go.id/maritim/fisp` (lihat `penjelas/maritim.md`) |
| `publik.bmkg.go.id/event/source/dwt/…/manifest_times.json` | **404** | `geo/district-weather` → 502 |
| `blog/wp-json/wp/v2/posts` | **502** | `news.posts` kosong + `warnings` |

Endpoint yang upstream-nya mati **tetap didokumentasikan** karena bentuk
responsnya sudah ditetapkan. Yang belum pernah diuji end-to-end hanya isinya,
bukan kontraknya.

---

## Cara menguji

```bash
# 1. token (POC saja — produksi: backend partner)
TOKEN=$(curl -s http://localhost:5173/api/embed-token | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

# 2. satu endpoint
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:5173/api/weather/forecast?lat=-6.2&lon=106.8"

# 3. kesetaraan perilaku: normalize + adapters vs patokan sebelum refactor
node lib/normalize.check.js

# 4. parser METAR + turunan drawer (72 pemeriksaan dari teks METAR nyata)
node lib/metar.check.js
# 5. penyaring SIGMET (17 pemeriksaan, termasuk bulletin pembatalan)
node lib/sigmet.check.js
# 6. parser TAF (32 pemeriksaan: TEMPO, BECMG, FM, PROB30, lintas bulan)
node lib/taf.check.js
# 7. pemilihan stasiun + batas jarak (26 pemeriksaan)
node lib/aviation-stations.check.js
```

`lib/fixtures/raw/*.json` = respons mentah BMKG yang direkam sekali.
`lib/fixtures/expected.json` = hasil `adapters.ts` **sebelum** dashboard
dipindah ke `/api/*`. Uji membandingkan keduanya, jadi memindahkan sumber data
tidak boleh mengubah satu angka pun yang dilihat pengguna.

`lib/normalize.check.js` membandingkan `lib/normalize.js` dengan
`src/services/bmkg/adapters.ts` yang dipakai dashboard & 25 widget: `temp`,
`precipitation`, `condition`, `humidity`, `windSpeed`, `date`, `time`,
`feelLike`, `uvIndex` harus identik. Ini penjaga utama saat `adapters.ts`
diubah memakai `normalize*`.

---

## Penerbangan (aviation)

Sumber: `web-aviation.bmkg.go.id` — host **terpisah** dari `cuaca.bmkg.go.id`,
auth sendiri (`Authorization: Bearer $AVIATION_TOKEN`, token barrier dari
Direktorat Meteorologi Penerbangan). Rincian sumber & hasil uji:
`docs/penjelas/penerbangan.md`.

### `GET /api/aviation/metar`

```json
{
  "station": { "icao": "WIHH", "name": "Halim Perdanakusuma", "city": "DKI Jakarta",
               "lat": -6.2697, "lon": 106.8886, "distanceKm": 11 },
  "observedAt": "2026-11-30 08:30:00",
  "metar": {
    "type": "METAR", "station": "WIHH", "dayHourMin": "300830",
    "wind": { "dirDeg": 10, "speedKt": 5, "gustKt": null, "variable": false,
              "dirFromDeg": null, "dirToDeg": null },
    "visibilityM": 7000, "visibilityOrMore": false, "cavok": false,
    "weather": [], "recentWeather": [],
    "clouds": [{ "cover": "SCT", "baseFt": 1700 }],
    "ceilingFt": null, "tempC": 32, "dewpointC": 25, "qnhHpa": 1009,
    "trend": "NOSIG", "category": "MVFR",
    "raw": "METAR WIHH 300830Z 01005KT 7000 SCT017 32/25 Q1009 NOSIG="
  },
  "speci": {
    "observedAt": "2026-11-30 09:15:00",
    "metar": { "type": "SPECI", "raw": "SPECI WADS 300915Z 22005G17KT 5000 RA …", … }
  },
  "source": "web-aviation.bmkg.go.id"
}
```

**Semua nilai di `metar` berasal dari teks `raw` itu sendiri** (dibaca
`lib/metar.js`). Tidak ada angka tambahan, tidak ada default karangan. `raw`
selalu ikut dikirim supaya pemanggil bisa memeriksa sendiri.

Yang perlu diketahui saat memakai:

| Hal | Aturan |
|---|---|
| `observedAt` | dari field `observed_time` upstream (UTC), **bukan** dari teks. Teks METAR hanya memuat tanggal+jam (`300830Z`), tanpa bulan/tahun |
| `visibilityOrMore` | `true` bila teks memuat `9999` (≥10 km) atau `CAVOK`. `visibilityM` saat itu `10000` = batas bawah, bukan angka pasti |
| `ceilingFt` | dasar awan **terendah** dari `BKN`/`OVC`/`VV`. `FEW`/`SCT` bukan ceiling → `null` |
| `weather[]` / `recentWeather[]` | kode OPMET apa adanya (`-RA`, `TSRA`, `FU`), `recentWeather` dari `RETS`-style. Tidak diterjemahkan |
| `trend` | `NOSIG`/`BECMG`/`TEMPO`. **Sisa teks setelah trend diabaikan** — itu prakiraan, bukan kondisi sekarang |
| `category` | **turunan kita**, bukan kiriman BMKG. **`null`** bila stasiun tidak melaporkan visibilitas maupun awan (`////` pada laporan otomatis) — jangan dianggap VFR. Ambang ICAO/FAA: VFR vis >8 km & ceiling >3.000 ft; MVFR 4,8–8 km atau 1.000–3.000 ft; IFR 1,6–4,8 km atau 500–1.000 ft; LIFR di bawah itu. `docs/penjelas/penerbangan.md` mencatat bahwa ambang BMKG belum kita punya |
| `metar: null` | stasiun tidak mengirim laporan. **Bukan error** — tidak ada `error`/`code`, ada `note` |
| `corrected` | `true` bila teks diawali `METAR COR` / `SPECI COR` (koreksi). Bila laporan asli & koreksi punya waktu sama, yang **koreksi** dipakai |
| `speci` | Laporan khusus (`type_code: SP`) yang terbit saat kondisi berubah cepat. `null` = tidak ada. Diambil dari endpoint yang sama (`metar-speci`), jadi **tidak menambah permintaan**. Di UI hanya ditampilkan bila umurnya ≤ 120 menit |
| Stasiun | dipilih dari `icao`, atau bandara terdekat dari `lat`+`lon` (`lib/aviation-stations.js`). Koordinat, bukan nama kota — daftar kota BE bisa berubah |
| `withinRange` | `false` bila bandara terdekat **lebih dari 100 km**: `metar`/`taf` dikosongkan dan `note` menyebut bandara terdekat + jaraknya. Angka bandara jauh tidak pernah dikirim untuk mewakili titik itu |
| Biaya kuota | 1 permintaan ke BMKG per panggilan. Kuota 100/menit. **Tanpa cache**, tanpa retry otomatis |
| `icao` tidak dikenal layanan | `400 BAD_REQUEST` (bukan 404) — stasiunnya memang di luar daftar kita |

### `GET /api/aviation/taf`

```json
{
  "station": { "icao": "WIHH", "name": "Halim Perdanakusuma", … },
  "issuedAt": "2026-11-30 05:00:00",
  "validFrom": "2026-11-30 06:00:00",
  "validUntil": "2026-12-01 12:00:00",
  "taf": {
    "station": "WIII",
    "base": { "wind": {…}, "visibilityM": 7000, "weather": [], "clouds": [{ "cover": "SCT", "baseFt": 2000 }] },
    "changes": [
      { "kind": "TEMPO", "probability": null,
        "from": "2026-11-30 10:00:00", "to": "2026-11-30 14:00:00",
        "visibilityM": 3000, "weather": ["TSRA"],
        "clouds": [{ "cover": "FEW", "baseFt": 1800 }, { "cover": "BKN", "baseFt": 1900 }],
        "ceilingFt": 1900 },
      { "kind": "BECMG", "probability": null, "wind": { "dirDeg": 180, "speedKt": 4 }, … }
    ],
    "raw": "TAF WIII 300500Z 3006/0112 …"
  },
  "source": "web-aviation.bmkg.go.id"
}
```

| Hal | Aturan |
|---|---|
| `stations[]` | satu baris per bandara: `icao, name, city, lat, lon, observedAt, category, visibilityM, windKt, weather[], ceilingFt, speciAt` |
| Biaya kuota | **1 permintaan** untuk 22 stasiun (multi-ICAO upstream), bukan 22 |
| Bandara tanpa laporan | `observedAt: null`, `category: null` — tetap muncul di daftar |
| `changes[]` | Kelompok perubahan **dari teks TAF**: `TEMPO`, `BECMG`, `FM`, `INTER`, plus `probability` (`PROB30`/`PROB40`) |
| `from`/`to` | Tanggal+jam pada teks TAF hanya `DDHH`; tahun & bulan diambil dari `valid_from` upstream. Kalau tanggalnya mundur (TAF melintasi bulan), otomatis maju sebulan |
| `ceilingFt` per kelompok | sama seperti METAR: hanya dari `BKN`/`OVC`/`VV` |
| `taf: null` | stasiun belum mengirim TAF. **Bukan error** |
| Pengganti teks lama | Di UI, "prakiraan" hanya berasal dari sini. Kalimat prakiraan karangan (`TEMPO TS 1300-1700Z`) sudah tidak dipakai |

### `GET /api/aviation/sigmet`

```json
{
  "count": 9,
  "fir": ["WAAF", "WIIF"],
  "bulletins": [
    { "fir": "WAAF", "sequence": "03", "code": "WV", "phenomenon": "abu vulkanik",
      "danger": true, "levels": ["FL150"],
      "validFrom": "2026-11-30 04:20:00", "validUntil": "2026-11-30 10:20:00",
      "text": "WAAF SIGMET 03 VALID 300420/301020 WAAA- WAAF UJUNG PANDANG FIR VA ERUPTION …" }
  ],
  "dropped": { "cancelled": 17, "expired": 40, "duplicate": 0 },
  "checkedAt": "2026-11-30T09:15:33.000Z"
}
```

| Hal | Aturan |
|---|---|
| Isi | **Hanya bulletin yang berlaku sekarang** (`valid_from ≤ sekarang ≤ valid_until`) |
| Pembatalan | Bulletin berisi `CNL SIGMET 05` dibuang, **dan** bulletin nomor 05 yang dibatalkan ikut dibuang. Tanpa ini, pengguna melihat peringatan yang sudah dicabut |
| `dropped` | Jumlah yang dibuang, supaya bisa diperiksa: `cancelled`, `expired`, `duplicate` |
| Satu nomor | Bila satu nomor punya beberapa versi, dipakai `filling_time` terbaru |
| `phenomenon` | Turunan kita dari teks: abu vulkanik, siklon tropis, thunderstorm, turbulensi kuat, icing kuat, gelombang gunung, badai debu |
| `levels` | Semua `FL###` yang disebut teks, apa adanya |
| `danger` | Turunan: abu vulkanik / siklon tropis / thunderstorm = `true` |
| FIR | Indonesia hanya punya 2: `WIIF` (Jakarta) & `WAAF` (Ujung Pandang). Tanpa `?fir` = keduanya sekaligus (1 permintaan) |
| Biaya kuota | 1 permintaan ke BMKG per panggilan. Tanpa cache |

**Pemakai:** `AviationAdvisorDrawer.vue`. Sektor `commercial` & `cargo` memakai angka
METAR (parameter, kategori, skor risiko, deskripsi, dan daftar "Status Cuaca" — semuanya
turunan dari satu laporan), ditambah baris **prakiraan** dari TAF. Bila TAF gagal, METAR
tetap tampil (prakiraan opsional). Sektor `sigmet` sekarang live; sektor `pirep` **dihapus** karena tidak ada sumbernya.
Yang statis hanya SOP checklist & kontak darurat (panduan, `src/data/aviationGuidance.ts`). Bila METAR tidak tersedia,
drawer menampilkan alasan + tombol coba lagi, dan menyatakan angka di bawahnya contoh.

## Riwayat perubahan

| Tanggal | Perubahan |
|---|---|
| 25 Nov 2026 | 13 endpoint pertama. `visibility` → `null` (dulu `0` saat upstream kosong). `feelLike`/`uvIndex` dipindah ke `derived`. |
| 25 Nov 2026 | `weather/amendment` + `weather/forecast-official`; `geo/district-weather` menerima `kind=kereta`. Dashboard & widget pindah memakai endpoint ini. |
| 25 Nov 2026 | `regions/highlights` + `venues/nearby` (dari layanan BE, bukan BMKG) — sumber kartu Kota-Kota Besar dan tempat sekitar. `weather/sun-times` pindah dari `/api/sky/sun-times`; URL lama tetap hidup sebagai alias. |

| 30 Nov 2026 | `withinRange`: batas 100 km antara titik dan bandara. Sebelumnya kota yang jauh dari 22 bandara kita (mis. Kupang) akan memakai cuaca bandara 700 km jauhnya tanpa peringatan. `lib/aviation-stations.check.js` (26 pemeriksaan) menjaga 11 kota BE tetap dalam jangkauan. |
| 30 Nov 2026 | Halaman `/penerbangan` (22 bandara). `metar.category` bisa `null`: laporan otomatis yang mengirim `////` dulu terbaca "VFR" padahal datanya tidak ada. |
| 30 Nov 2026 | `aviation/summary`: 22 bandara dalam satu permintaan upstream. `metar.corrected` ditambahkan (`METAR COR …` dulu membuat parser gagal membaca stasiun — ditemukan dari stasiun WAHI). |
| 30 Nov 2026 | `aviation/metar`: `speci` ditambahkan (METAR + SPECI dalam satu permintaan; upstream pindah ke `metar-speci/{icao}`, kuota tetap 1). Kartu ringkas penerbangan kini memakai angka landasan, bukan visibilitas kota. |
| 30 Nov 2026 | `aviation/taf`: prakiraan per periode (TEMPO/BECMG/FM + PROB30/40). Label "Prakiraan" di UI kini hanya untuk data ini. `lib/metar.js` dipecah: `scanGroup()` dipakai bersama METAR & TAF (perilaku METAR tidak berubah, 72 uji tetap lolos). |
| 30 Nov 2026 | `aviation/sigmet`: hanya bulletin yang berlaku; pembatalan `CNL SIGMET` dan bulletin yang dibatalkan disaring di server. `phenomenon`, `levels`, `danger` = turunan kita. |
| 30 Nov 2026 | `aviation/metar` (pertama): data penerbangan BMKG. Host terpisah `web-aviation.bmkg.go.id`, token sendiri (`AVIATION_TOKEN`, server saja). `metar` = hasil urai `data_text`, bukan kiriman BMKG; `observedAt` = field `observed_time` upstream. |
| 30 Nov 2026 | `coordsOf()` sekarang **menolak** `lat`/`lon` yang tidak dikirim. Sebelumnya `Number(null)` = `0`, jadi permintaan tanpa koordinat lolos sebagai titik `0,0`. |
| 2 Des 2026 | `widget-search` pindah sumber: `cuaca.bmkg.go.id/api/df/v1/adm/search?keyword=…` (butuh `Referer`, tanpa kredensial) menggantikan `www.bmkg.go.id/api/cuaca/search` + `x-api-key` hasil scrape halaman. Bentuk keluaran **tidak berubah** (`items[].name/region/lat/lon/adm4/source`), jadi pemanggil tidak terpengaruh — tapi tanpa ini pencarian mati: www.bmkg.go.id kini dijawab challenge Cloudflare, jadi yang tersisa hanya 10 kota di `lib/cities.js`. |
| 2 Des 2026 | `venues/nearby` menerima **dua bentuk** koordinat dari BE: `lat`/`lng` langsung (bentuk baru) dan `coordinates: [bujur, lintang]` (bentuk lama, GeoJSON). `lat`/`lng` menang bila keduanya ada. Bentuk keluaran kita tidak berubah (`lat`, `lng`), jadi pemanggil tidak terpengaruh — tapi tanpa ini perubahan BE membuat semua pin tempat jatuh ke `(0,0)`. `pickCoords()` diekspor supaya bisa diperiksa terpisah. |

Kalau arti sebuah field berubah, **wajib** menambah baris di sini — tidak ada
nomor versi di URL yang bisa menyelamatkan pemanggil lama.
