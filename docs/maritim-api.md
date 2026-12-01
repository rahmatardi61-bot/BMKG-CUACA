# API Maritim BMKG — pindah ke `dataweb.bmkg.go.id/maritim/fisp`

Ditulis 1 Des 2026, setelah seluruh basis lama mati. Ini **spesifikasi hasil uji**,
bukan salinan dokumentasi BMKG — empat hal yang ditulis di
<https://maritim.bmkg.go.id/apidoc> ternyata tidak cocok dengan datanya, dan
perbedaannya dicatat di bawah.

## 1. Yang terjadi

```
GET https://maritim.bmkg.go.id/public_api/perairan_list
→ HTTP/2 302, location: https://maritim.bmkg.go.id/apidoc
```

Tidak ada header CORS sama sekali — jadi ini bukan pemblokiran CORS, server memang
tidak punya data di alamat itu lagi. Karena `fetch` mengikuti redirect, `res.ok`
tetap `true` lalu `res.json()` gagal (`Unexpected token '<'`) → gateway dulu
menjawab `502 UPSTREAM_ERROR`. Itu sebabnya devtools menampilkan 302 **dan** keluhan
CORS sekaligus.

Basis pengganti: `https://dataweb.bmkg.go.id/maritim/fisp`, 9 endpoint GET,
**tanpa autentikasi**, **tanpa CORS** (wajib lewat gateway), `cache-control: max-age=60`.

## 2. Endpoint

| Endpoint | Isi | Ukuran |
|---|---|---|
| `multi-api/port_id-en.json` | 680 pelabuhan, 37 provinsi | 54 KB |
| `multi-api/wipro_id-en.json` | 379 perairan (43 `M.*`, 336 `P.*`) | 33 KB |
| `multi-api/perairan/{code}.json` | prakiraan per jam satu perairan | 9,4 KB |
| `multi-api/pelabuhan/{code}.json` | prakiraan per jam satu pelabuhan + `tides` | 10 KB |
| `multi-api/wilpro_wport_en-id.json` | 379 polygon perairan **+** 676 Point pelabuhan | 831 KB (gzip) |
| `multi-api/wave-warning.json` | peringatan gelombang, 23 provinsi | 42 KB |
| `api/warning/banjirrob/banjirrob_combine.json` | banjir rob per kecamatan, 3 hari | 26 KB |
| `multi-api/subsection.json` | judul/subjudul produk (bilingual) | 776 B |
| `multi-api/glosarium_maritim.json` | 7 kategori gelombang + daftar parameter | 2 KB |

`/fisp`, `/fisp/`, `multi-api/`, `api/warning/banjirrob/` → 404 (tidak ada endpoint lain).

## 3. Bentuk data

```json
{ "code": "P.J.03", "name": { "id": "Teluk Jakarta", "en": "Jakarta Bay" },
  "issued": "2026-11-28 12:00 UTC",
  "valid_from": "2026-11-29 00:00 UTC", "valid_to": "2026-12-02 00:00 UTC",
  "forecast_day1": [ /* 24 titik, per JAM */ ],
  "forecast_day2-4": [ /* 17 titik, per 3 jam */ ] }
```

Satu titik:

```json
{ "time": "2026-11-29 00:00 UTC", "weather": "Hujan Petir", "temp_avg": 27, "rh_avg": 84,
  "wind_from": "Timur", "wind_speed": 2, "wind_gust": 14,
  "wave_cat": "Tenang", "wave_height": 0.1,
  "current_to": "Barat", "current_speed": 0.78 }
```

Dok pelabuhan: bentuk sama, **tanpa** kontak stasiun, **dengan** `visibility` dan
`tides` (pasut per jam).

Satuan: gelombang & pasut **meter**, angin/gust/arus **knot**, suhu **°C**,
kelembapan **%**, jarak pandang **km**.

## 4. Empat hal yang dokumentasi BMKG salah tulis

1. **"Data diperbarui sekitar 00 UTC"** — keliru. Yang 00 UTC itu `valid_from`;
   `issued` = **12:00 UTC** (terbukti di 3 dok berbeda). Memakai `issued` untuk label
   "diperbarui" membuat jamnya tampak 12 jam lebih tua.
2. **"`forecast_day2-4` tiap 3 jam"** — bukan 3 hari penuh. Isinya 8 + 8 + **1**:
   hari ke-4 hanya punya `00:00`. Cakupan sebenarnya 48 jam.
3. **`visibility` satuannya km**, bukan meter. Nilainya `10` = 10 km.
4. **Kode tidak ada → 404 berbadan XML**, bukan JSON: `<Error><Code>NoSuchKey</Code>`
   (bucket statis). Persis pola yang membuat gateway 502 dulu. `maritimFetch` sekarang
   memeriksa status + `content-type` sebelum parse.

Yang tidak diceritakan halaman itu:

- **Tidak ada spec mesin** (OpenAPI/Swagger); teksnya hardcoded di bundle JS.
- **Tidak ada peringatan deprecation** untuk `public_api/*` — hanya 302 diam-diam.
- **Pasang surut tidak punya endpoint sendiri**; satu-satunya sumbernya `tides` di dok pelabuhan.
- **Skala naik**: 232 → 379 perairan, 294 → 680 pelabuhan.
- **Geojson menggabungkan dua geometri** (dulu murni polygon perairan).
- **Properti geojson berubah**: `WP_1`/`WP_IMM`/`WilPel` → `ID_MAR` + `perairan.{id,en}` + `slug`.

## 5. Satu endpoint masih di basis lama

`https://cuaca.bmkg.go.id/api/v1/public/maritim/nearest-location` — masih hidup
(butuh `x-public-token`, disuntik `bmkgFetch`). Dipasang sebagai
`/api/marine-weather/nearest` (grup `marine-weather`, bukan `marine`).

**Kode wilayahnya kode LAMA** (`F.09`, `I.07`) dan tidak bisa dijembatani ke kode baru
lewat nama — 2 dari 4 kota gagal dicocokkan:

| Kota | Kode lama | `name` | Kode baru |
|---|---|---|---|
| Jakarta | `F.09` | Teluk Jakarta | `P.J.03` ✅ |
| Medan | `A.05` | Selat Malaka bagian tengah | `M.02` ✅ |
| Surabaya | `I.07` | Perairan Gresik - Surabaya | ❌ tidak ada |
| Makassar | `L.06` | Perairan Spermonde Makassar | ❌ tidak ada |

Karena itu penentuan "perairan mana yang memuat titik ini" memakai
**titik-dalam-poligon** dari geojson (379 polygon), bukan pencocokan nama. Jakarta pusat
memang di darat → jatuh ke wilayah **terdekat** (`P.J.03`), ditandai `exact: false`.

## 6. Bentuk yang kita sajikan (gateway)

| Endpoint | Upstream | Catatan |
|---|---|---|
| `GET /api/marine/regions` | `wipro_id-en` (+ geojson) | `?lat&lon` → wilayah memuat/terdekat |
| `GET /api/marine/region?code=` | `perairan/{code}` | `hourly[24]` + `threeHourly[17]` |
| `GET /api/marine/ports` | `port_id-en` (+ geojson Point) | `?lat&lon` → terdekat + dok penuh |
| `GET /api/marine/port?code=` | `pelabuhan/{code}` | satu-satunya sumber pasut |
| `GET /api/marine/geo` | `wilpro_wport_en-id` | koleksi campuran; filter `geometry.type` |
| `GET /api/marine/warnings` | `wave-warning` + `banjirrob_combine` | dua produk baru |
| `GET /api/marine-weather/nearest` | `cuaca.bmkg.go.id` | basis lama, kode lama |

Nama field diterjemahkan (`{id,en}` → `name`, `wave_cat` → `waveCat`) dan waktu
dikonversi ke ISO UTC. Satuan **tidak** diubah, tetapi dinyatakan di `units` supaya
pemanggil tidak menebak.

## 7. Cache

**Dok prakiraan tidak di-cache di gateway.** Yang di-cache hanya daftar & geometri
(statis, TTL 6 jam di memori proses): `wipro_id-en`, `port_id-en`, geojson.
Alasan historisnya nyata — cache respons 5–30 menit pernah membuat perubahan BE tidak
terlihat lalu BE disalahkan (lihat `docs/api-contract.md`).

Di browser, `openData.ts` menyimpan dok per kode 10 menit (bukan 30) supaya
berpindah tab tidak menembak ulang, tetapi perubahan upstream cepat terlihat.

## 8. Yang belum bisa

- **Kategori gelombang semua wilayah dalam satu request** — tidak ada padanan
  `overview/gelombang.json`. Peta hanya mewarnai wilayah yang **berperingatan**
  (dari `wave-warning`, 1 request); sisanya abu netral, bukan dianggap tenang.
- **Angin/cuaca per wilayah untuk layer peta** — API maritim hanya memberi angin
  per titik prakiraan; layer angin peta masih snapshot lokal (`sectors.json`).
- **Pencarian server-side** — tidak ada; filter kode dilakukan di klien setelah
  mengunduh daftar.
- **Data kargo/pelayaran komersial** — tidak ada di API maritim.

## 9. Hasil uji (1 Des 2026)

```
9/9 endpoint → 200 tanpa header autentikasi
25 request berurutan → 25/25 200 dalam 5 detik (~0,11 s/dok)
geojson 831 KB → 0,4–0,8 s, content-encoding: gzip
12 pelabuhan acak → semua 200; 16 perairan acak → semua 200
kode tidak ada (ZZ.99, ZZ999, m.11 huruf kecil) → 404 XML
```

## 10. Peta field → dua drawer advisor

Dua kartu aktivitas membuka drawer yang sama (`MaritimeAdvisorDrawer.vue`) tetapi
**sektor berbeda** dan **sumber dok berbeda**. Drawer tidak punya tab pemilih
sektor — satu drawer = satu konteks, supaya terasa berdiri sendiri:

| | Pesisir & Laut | Aktivitas Pelayaran |
|---|---|---|
| Sektor | `fishery` | `shipping` |
| Sumber dok | **perairan** (kode wilayah titik ini) | **pelabuhan terdekat** |
| Parameter 1 | Gelombang Pesisir ← `wave_height` + `wave_cat` | Tinggi Gelombang ← `wave_height` + `wave_cat` |
| Parameter 2 | Cuaca ← `weather` | Angin ← `wind_speed`/`wind_from`/`wind_gust` |
| Parameter 3 | Suhu Udara ← `temp_avg` | Arus Permukaan ← `current_speed`/`current_to` |
| Parameter 4 | Kelembapan ← `rh_avg` | Jarak Pandang ← `visibility` (km) |
| Parameter 5 | Arus Permukaan ← `current_speed`/`current_to` | Rentang Pasut ← `min`/`max` `tides` hari ini |

Catatan:

- **Jarak pandang & pasut hanya ada di dok pelabuhan**, bukan dok perairan. Karena
  itu tab Pelayaran memakai dok pelabuhan; kalau tidak ada pelabuhan terdekat,
  nilainya `—` (bukan angka karangan).
- **Tingkat risiko + skor** = turunan kita dari `wave_cat` (Tenang/Rendah → Rendah,
  Sedang → Sedang, Tinggi → Tinggi, Sangat tinggi → Bahaya), bukan penilaian BMKG.
- Sektor **Migas / Wisata / Umum** (hanya bisa dibuka lewat parameter `sector` di embed) masih memakai `src/data/maritimeAdvisorData.ts`
  (statis) — tidak punya padanan field di API. SOP checklist & kontak darurat juga
  statis: itu prosedur, bukan data cuaca.
- `wave_cat` dicocokkan dengan kunci **terpanjang** dulu, karena `"Sangat Tinggi"`
  juga mengandung `"tinggi"`.
