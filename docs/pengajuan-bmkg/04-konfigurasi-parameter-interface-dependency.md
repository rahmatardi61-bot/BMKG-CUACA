# 04 — Konfigurasi, Parameter, Interface, dan Dependency

Keluaran no. 4 dari daftar requirement pengajuan.

Dokumen ini menjawab empat hal: **konfigurasi** apa yang harus diisi, **parameter** apa yang
diterima tiap layanan, **interface** (bentuk data yang dijanjikan), dan **dependency** apa
yang dipakai.

---

## 1. Konfigurasi

Seluruh konfigurasi dibaca dari berkas `.env` di root project. Berkas `.env` **tidak
disertakan** dalam pengajuan karena berisi kredensial; yang disertakan adalah
`.env.example` (nama variabel + penjelasan, tanpa nilai).

Nilai pada tabel di bawah adalah **bentuk/format**, bukan nilai sebenarnya.

### 1.1 Variabel server

Dibaca oleh `server.mjs` dan fungsi-fungsi di `api/` — tidak pernah sampai ke browser.

| Variabel | Wajib | Bentuk nilai | Kegunaan |
|---|---|---|---|
| `PORT` | tidak | angka, default `8080` | Port HTTP server produksi |
| `KEYCLOAK_REALM_URL` | **ya** | `https://<host>/realms/<realm>` | Alamat realm Keycloak mitra; dipakai memverifikasi token |
| `KEYCLOAK_CLIENT_ID` | **ya** | teks | Client id dengan grant `client_credentials` |
| `KEYCLOAK_CLIENT_SECRET` | **ya** | teks (rahasia) | Rahasia client; **hanya di server** |
| `EMBED_ALLOWED_ORIGINS` | tidak | daftar origin dipisah koma | Siapa boleh meminta token widget (`/api/embed-token`). Kosong = hanya origin perkakas demo lokal |
| `BACKOFFICE_URL` | tidak | `https://<host>` | Layanan internal penyedia data kota besar & tempat sekitar |
| `AVIATION_TOKEN` | **ya** untuk layanan penerbangan | teks (rahasia) | Token Bearer dari Direktorat Meteorologi Penerbangan BMKG |
| `ZIPKIN_URL`, `ZIPKIN_USER`, `ZIPKIN_PASS` | tidak | URL + kredensial | Penelusuran (tracing). Kosong = tidak mengirim apa pun |
| `LOKI_URL`, `LOKI_USER`, `LOKI_PASS` | tidak | URL + kredensial | Pengiriman log. Kosong = tidak mengirim apa pun |
| `OBS_SERVICE`, `OBS_ENV` | tidak | teks, default `service-isdp` / `staging` | Label pada trace & log |

Catatan penting:

- Variabel yang menyentuh kredensial **tidak boleh** diberi awalan `VITE_`. Vite menyalin
  semua variabel berawalan `VITE_` ke dalam berkas JavaScript yang diunduh browser.
- Token Keycloak diambil **oleh server**, bukan oleh browser. Aplikasi klien tidak pernah
  memegang `client_secret`.

### 1.2 Variabel build-time

Dibaca saat `npm run dev` / `npm run build`, bukan saat server berjalan.

| Variabel | Wajib | Nilai | Kegunaan |
|---|---|---|---|
| `VITE_API_MARKER` | tidak | `1` atau kosong | Menampilkan panel bantu pengembang (penanda kartu ↔ API). Tidak aktif otomatis di build produksi |
| `VITE_BMKG_PROXY` | tidak | `/api/bmkg`, `direct`, atau kosong | Jalur data mentah ke BMKG. Kosong = otomatis (proxy saat dev, fungsi server saat produksi) |

---

## 2. Parameter dan daftar interface

Semua layanan berada di bawah prefiks `/api`, memakai **GET**, dan **wajib** menyertakan
header:

```
Authorization: Bearer <token>
```

Katalog endpoint dapat diminta langsung dari server: `GET /api` — satu-satunya endpoint
yang dapat dibaca **tanpa** token (isinya hanya daftar endpoint, bukan data). Ini disengaja
agar integrasi baru dapat mengetahui endpoint yang tersedia sebelum memiliki token.

### 2.1 Bentuk kesepakatan yang berlaku untuk semua endpoint

| Hal | Ketentuan |
|---|---|
| Metode | `GET` untuk seluruh endpoint data; `POST` hanya untuk `/api/embed-token` & `/api/embed-verify` (`OPTIONS` untuk preflight CORS) |
| Autentikasi | `Authorization: Bearer <jwt>`; tanpa itu → `401 UNAUTHORIZED` |
| Data contoh | **Tidak ada.** Bila sumber BMKG gagal, jawabannya error — bukan angka pengganti |
| Bentuk error | `{ "error": "<pesan>", "code": "<KODE>", "reason": "<sebab>" }` |
| Kode error | `UNAUTHORIZED` 401, `BAD_REQUEST` 400, `NOT_FOUND` 404, `UPSTREAM_ERROR` 502, `INTERNAL` 500 |
| Koordinat | `lat` −90…90, `lon` (atau `long`) −180…180. Parameter kosong **ditolak** `400`, tidak dianggap `0` |
| Penomoran versi | Tidak ada prefiks versi di URL. Perubahan bentuk dicatat pada riwayat kontrak |

Dua hal yang perlu dipahami saat membaca data:

1. **`precipitation` = intensitas 0–100**, bukan probabilitas hujan (%). Nilainya
   menunjukkan seberapa lebat, bukan seberapa besar kemungkinan.
2. **`observation.derived` bukan data BMKG.** `feelLike` (suhu terasa) dan `uvIndex`
   dihitung sistem ini dari suhu/kelembapan, dan dipisahkan agar tidak tertukar dengan
   nilai yang memang diukur BMKG.

### 2.2 Cuaca

| Endpoint | Parameter | Menghasilkan |
|---|---|---|
| `/api/weather/current` | `lat`, `lon` | `{ region, observation }` — kondisi saat ini |
| `/api/weather/forecast` | `lat`, `lon` | `{ region, hours[] }` — prakiraan per jam, sudah diurutkan |
| `/api/weather/forecast-official` | `adm4` | `{ region, hours[] }` — jalur cadangan dari layanan resmi BMKG |
| `/api/weather/alerts` | `lat`, `lon` | `{ alerts[] }` — daftar kosong berarti tidak ada peringatan |
| `/api/weather/nowcast` | `province` (opsional) | `{ total, alerts[] }` — peringatan dini jangka pendek |
| `/api/weather/amendment` | `lat`, `lon` | `{ region, count }` — `count` 0 berarti tidak ada perubahan prakiraan |
| `/api/weather/weekly-temperature` | `lat`, `lon` (**wajib**) | `{ daily[], weekly[] }`, tiap butir `{ date, temperature }` |
| `/api/weather/cyclones` | — | `{ cyclones[] }` — kosong berarti tidak ada siklon aktif |
| `/api/weather/sun-times` | `lat`, `lon` | `{ sunrise, sunset, moonPhase, moonIllumination, … }` |

### 2.3 Maritim

| Endpoint | Parameter | Menghasilkan |
|---|---|---|
| `/api/marine/regions` | `lat`, `lon`, `q` (semuanya opsional) | `{ count, regions[] }`, atau `{ region }` bila titik dikirim |
| `/api/marine/region` | `code` | `{ region }` — prakiraan per jam satu wilayah perairan |
| `/api/marine/ports` | `lat`, `lon`, `q` (opsional) | `{ count, ports[] }`, atau `{ port, distanceKm }` |
| `/api/marine/port` | `code` | `{ port }` — termasuk pasang surut per jam |
| `/api/marine/geo` | — | GeoJSON `FeatureCollection` — poligon perairan + titik pelabuhan |
| `/api/marine/warnings` | — | `{ wave, rob }` — peringatan gelombang & banjir rob |
| `/api/marine-weather/nearest` | `lat`, `lon` | `{ marine }` — wilayah laut terdekat |

### 2.4 Penerbangan

| Endpoint | Parameter | Menghasilkan |
|---|---|---|
| `/api/aviation/summary` | — | `{ count, withData, stations[] }` — seluruh bandara dalam satu permintaan |
| `/api/aviation/metar` | `icao`, atau `lat`+`lon` | `{ station, observedAt, metar }` — laporan cuaca terkini |
| `/api/aviation/taf` | `icao`, atau `lat`+`lon` | `{ station, issuedAt, validFrom, validUntil, taf }` |
| `/api/aviation/sigmet` | `fir` (opsional) | `{ count, fir[], bulletins[], checkedAt }` — hanya yang berlaku sekarang |

### 2.5 Wilayah, tempat, dan berita

| Endpoint | Parameter | Menghasilkan |
|---|---|---|
| `/api/geo/region` | `lat`, `lon` | `{ region }` — wilayah administratif + kode `adm1`–`adm4` |
| `/api/geo/district-weather` | `lat`, `lon` (opsional) | `{ file, stations[] }` atau `{ file, station }` |
| `/api/regions/highlights` | — | `{ regions[] }` — ringkasan kota besar |
| `/api/venues/nearby` | `lat`, `lon`, `radius`, `limit` | `{ venues[], count }` — tempat sekitar |
| `/api/news` | — | `{ videos[], posts[], warnings[] }` |

### 2.6 Widget

| Endpoint | Kegunaan |
|---|---|
| `/api/widget-catalog` | Daftar 26 widget yang dapat dipasang |
| `/api/widget-search` | Pencarian widget |
| `/api/embed-token` | **POST** — penerbitan token halaman embed (dibatasi `EMBED_ALLOWED_ORIGINS`) |
| `/api/embed-js` | Pengiriman loader (butuh Bearer) |
| `/api/embed-verify` | **POST** — pemeriksaan keabsahan token |
| `/api/v3/api-docs` | Spesifikasi OpenAPI seluruh endpoint |

### 2.7 Contoh bentuk respons

**`GET /api/weather/current?lat=-6.194&lon=106.801`**

```json
{
  "region": {
    "province": "DKI Jakarta",
    "city": "Kota Adm. Jakarta Barat",
    "district": "Pal Merah",
    "village": "Slipi",
    "codes": { "adm1": "31", "adm2": "31.73", "adm3": "31.73.07", "adm4": "31.73.07.1002" },
    "lat": -6.193992548834864,
    "lon": 106.80137659256415,
    "distanceKm": 0
  },
  "observation": {
    "date": "2026-12-02",
    "time": "14:00",
    "temp": 30,
    "precipitation": 0,
    "condition": "Cerah Berawan",
    "humidity": 73,
    "windSpeed": 2.5,
    "windDirection": "SE",
    "windDirectionDeg": 180,
    "visibility": null,
    "derived": { "feelLike": 32, "uvIndex": 2 }
  }
}
```

`visibility: null` berarti sumber tidak menyediakan angka tersebut. Nilai `null` **tidak**
boleh ditampilkan sebagai `0` — keduanya berbeda arti.

**Bentuk error (contoh parameter kurang):**

```json
{
  "error": "lat & lon wajib berupa angka",
  "code": "BAD_REQUEST",
  "reason": "query lat & lon wajib berupa angka (contoh: ?lat=-6.2&lon=106.8)"
}
```

---

## 3. Dependency

### 3.1 Runtime (ikut terpasang di aplikasi)

| Pustaka | Versi | Dipakai untuk |
|---|---|---|
| `vue` | ^3.5.34 | Kerangka antarmuka (Composition API, `<script setup>`) |
| `leaflet` | ^1.9.4 | Peta interaktif (maritim, satelit, tempat sekitar) |
| `leaflet-velocity` | ^2.1.4 | Lapisan angin pada peta |
| `lucide-vue-next` | ^1.0.0 | Ikon antarmuka |

### 3.2 Pengembangan (tidak ikut ke hasil build)

| Pustaka | Versi | Dipakai untuk |
|---|---|---|
| `vite` | ^8.0.12 | Dev server & bundler |
| `typescript` | ~6.0.2 | Bahasa & pemeriksaan tipe |
| `vue-tsc` | ^3.2.8 | Pemeriksaan tipe berkas `.vue` |
| `tailwindcss` | ^3.4.19 | Utilitas gaya |
| `postcss`, `autoprefixer` | ^8.5.15 / ^10.5.0 | Pengolahan CSS |
| `@vitejs/plugin-vue` | ^6.0.6 | Dukungan `.vue` pada Vite |
| `@vue/tsconfig` | ^0.9.1 | Konfigurasi TypeScript dasar |
| `@types/leaflet`, `@types/node` | ^1.9.21 / ^24.12.3 | Definisi tipe |
| `puppeteer-core` | ^25.10.0 | Pengambilan tangkapan layar otomatis untuk audit widget |

### 3.3 Ketergantungan di luar paket (layanan)

| Layanan | Sifat | Keterangan |
|---|---|---|
| Keycloak (realm mitra) | **wajib** | Penerbit & verifikasi token. Dipanggil server, bukan browser |
| Layanan BMKG (cuaca, maritim, penerbangan, satelit) | **wajib** | Sumber data utama. Diakses server-side |
| Layanan internal backoffice | opsional | Kota besar & tempat sekitar. Bila tidak diisi, dua fitur itu menjawab kosong |
| Zipkin | opsional | Penelusuran |
| Loki | opsional | Penyimpanan log |

### 3.4 Perangkat lunak dasar

| Perangkat | Versi yang diuji |
|---|---|
| Node.js | 22.22.3 (LTS 22 ke atas) |
| Python 3 | hanya untuk skrip pembuat berkas audit (`.py`), bukan bagian aplikasi |

Node.js dipakai karena endpoint membutuhkan modul lokal dan tidak memerlukan `eval`
terbatas. Tidak ada basis data — seluruh data berasal dari layanan BMKG saat diminta.
