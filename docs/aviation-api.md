# API Web Aviation BMKG (METAR / SPECI / TAF / SIGMET)

Sumber: `bmkg-document/Tata-Cara-Penggunaan-API-token-barrier-Web-Aviation.pdf` +
spesifikasi OpenAPI yang dipublikasikan server itu sendiri
(`https://web-aviation.bmkg.go.id/apispecs/specs.yaml`, **terbuka tanpa token**).
Diperiksa 30 Nov 2026. PDF-nya hanya panduan manual (Swagger + Excel), bukan spesifikasi —
spesifikasi sebenarnya ada di YAML di atas.

## Status di repo ini

Sudah tersambung seluruhnya (30 Nov – 1 Des 2026):

| Bagian | Status |
|---|---|
| `lib/upstream.js` `aviationFetch()` | ada (host + Bearer dari `AVIATION_TOKEN`) |
| `lib/aviation-stations.js` | ada — 22 stasiun + koordinat, `nearestStation()`, batas 100 km |
| `lib/metar.js` · `lib/taf.js` · `lib/sigmet.js` | ada — parser teks OPMET + penyaring SIGMET, semua ber-`*.check.js` |
| `api/aviation/{metar,taf,sigmet,summary}.js` | ada — 4 endpoint gateway |
| Drawer penerbangan | **live** — METAR+SPECI (parameter, kategori, skor), TAF (prakiraan), SIGMET. Selebihnya hanya panduan (SOP/kontak), bukan data |
| Halaman `/penerbangan` | ada — 22 bandara (1 permintaan upstream) |

## Dasar

| Hal | Nilai |
|---|---|
| Base URL | `https://web-aviation.bmkg.go.id/api/v1` |
| Docs (Swagger UI) | `https://web-aviation.bmkg.go.id/api/docs` |
| Spesifikasi | `https://web-aviation.bmkg.go.id/apispecs/specs.yaml` (**tanpa token**) |
| Auth | `Authorization: Bearer <token barrier>` — 1 skema saja, `BearerAuth` (`http`, `bearer`, `bearerFormat: JWT`) |
| Cara dapat token | Minta ke Direktorat Meteorologi Penerbangan / `ksdip@bmkg.go.id` |
| CORS | `access-control-allow-origin: *` (boleh browser, tapi **jangan** — alasan di bawah) |
| Format | `json` (default) atau `csv` (langsung file CSV siap Excel) |
| Kuota | Ada header `x-ratelimit-limit` / `x-ratelimit-remaining`. Terukur: **100 per ±1 menit** dengan token |

Contoh:

```bash
curl 'https://web-aviation.bmkg.go.id/api/v1/metar/WIII?from=2026-08-26%2000:00:00&to=2026-08-27%2000:00:00&format=json' \
  -H 'accept: application/json' \
  -H 'Authorization: Bearer <token>'
```

Tanpa token: `401 {"message":"Access token not found"}`.

## 10 endpoint

| Method | Path | Isi |
|---|---|---|
| GET | `/metar` | semua METAR terbaru, semua stasiun |
| GET | `/metar/{icao}` | METAR per stasiun, `{icao}` boleh banyak: `WIII,WARR,WAHI` |
| GET | `/speci` | semua SPECI (laporan khusus) |
| GET | `/speci/{icao}` | SPECI per stasiun, boleh banyak |
| GET | `/metar-speci` | gabungan METAR + SPECI |
| GET | `/metar-speci/{icao}` | gabungan per stasiun |
| GET | `/taf` | semua TAF (prakiraan terminal) |
| GET | `/taf/{icao}` | TAF per stasiun |
| GET | `/sigmet` | semua SIGMET aktif (peringatan en-route) |
| GET | `/sigmet/{ats}` | SIGMET per FIR, `{ats}` boleh banyak: `WAAF,KZAK`. **Bukan ICAO** |

## Parameter query (berlaku di semua endpoint)

| Nama | Tipe | Isi |
|---|---|---|
| `from` | string | awal rentang, `YYYY-MM-DD HH:mm:ss` atau `YYYY-MM-DDTHH:mm:ss` |
| `to` | string | akhir rentang, format sama |
| `db` | string | kode negara/wilayah, mis. `ID`, `PN`, `CH` |
| `hour` | int 0–23 | filter jam UTC |
| `minute` | int 0–59 | filter menit UTC |
| `format` | `json` \| `csv` | `csv` = unduhan CSV UTF-8 siap Excel |
| `sigmet` | `WS` \| `WC` \| `WV` | **hanya `/sigmet`**: Significant WX / Tropical Cyclone / Volcanic Ash |

Path `{icao}` dan `{ats}`: satu atau banyak, dipisah koma.

## Bentuk respons

Wrapper JSON = **objek berkunci kode stasiun/FIR**, isinya array:

```json
{
  "WIII": [
    {
      "data_code": "20260827METARWIII270030Z",
      "type_code": "SA",
      "regional_code": "ID",
      "bulletin_code": "31",
      "centre_code": "WIII",
      "filling_time": "2026-08-27 00:30:00",
      "extra_code": "",
      "icao_code": "WIII",
      "observed_time": "2026-08-27 00:30:00",
      "data_text": "METAR WIII 270030Z 13007KT 090V150 7000 FEW020 28/23 Q1014 NOSIG=",
      "insert_time": "2026-08-27 00:38:00"
    }
  ]
}
```

Beda field per jenis:

| Schema | Field tambahan | Catatan |
|---|---|---|
| `MetarRecord` (METAR, SPECI, METAR-SPECI) | — | punya `observed_time` |
| `TafRecord` | `issued_time`, `valid_from`, `valid_until` | tanpa `observed_time` |
| `SigmetRecord` | `ats_code`, `sequence_code`, `valid_from`, `valid_until` | `centre_code` = pusat penerbit (mis. `KKCI`), `type_code` = `WS`/`WC`/`WV` |

Error: `{ "error": "...", "message": "..." }` (401 tanpa token, 500 bila query gagal).

## Yang penting untuk kita

**`data_text` adalah string OPMET mentah**, bukan angka. Contoh:

```
METAR WIII 270030Z 13007KT 090V150 7000 FEW020 28/23 Q1014 NOSIG=
```

Artinya: angin 130° 7 kt (variasi 090–150), jarak pandang 7000 m, awan `FEW` di 2000 ft,
suhu 28 °C / titik embun 23 °C, QNH 1014 hPa, tanpa perubahan signifikan. Untuk menampilkan
angka (visibilitas, angin, awan, QNH) kita perlu **parser METAR sendiri** — tidak ada field
terstruktur dari BMKG.

**Token harus di server.** Meski CORS `*` mengizinkan panggilan dari browser, token barrier
adalah kredensial institusi: jangan pernah ke `VITE_*`. Pola sama seperti endpoint lain:
`/api/aviation/*` di gateway, token di `.env` server.

**Kuota vs aturan "tanpa cache respons".** Kuota **100 per ±1 menit** berarti satu pengunjung
yang membuka widget berulang bisa menghabiskannya kalau tiap pengunjung memicu panggilan
sendiri. Ini satu-satunya tempat di mana aturan "gateway tidak menyimpan respons" perlu
ditinjau ulang — putuskan sebelum menulis kode, jangan diubah diam-diam.

**Kode stasiun yang sudah ada di repo** (kurasi `src/data/aviationAdvisorData.ts`): `WAAA
WADD WADL WAHH WAHI WAHL WAHQ WAJJ WALL WAMM WAOO WARI WARR WATT WIBB WICC WIDD WIHH WIII
WIIS WIMM WIPP WIPT WITT` — 24 ICAO + `----` (placeholder "tidak ada bandara"). Dua di
antaranya mati: `WIIS` dan `WIPT` (lihat "Hasil uji" di atas).

## Hasil uji dengan token (30 Nov 2026)

Token yang kita pegang: **60 karakter heksadesimal, bukan JWT** (tanpa titik, tanpa `exp`).
Jadi tidak ada masa berlaku yang bisa dibaca dari dalam — kalau nanti tiba-tiba 401, berarti
dicabut/di-rotasi di sisi BMKG, bukan kedaluwarsa sendiri.

Semua ini diukur langsung, bukan dari dokumen:

| Temuan | Kenyataannya |
|---|---|
| Kuota | **100 request per ±1 menit** (counter kembali ke 99 setelah 70 detik diam). Cukup untuk gateway, tapi jangan polling per pengunjung |
| `/metar/{icao}` tanpa `from`/`to` | hanya **3 record terakhir** (~1 jam), dan **urutannya tidak kronologis** (07:00, 07:30, 06:30) → wajib diurutkan sendiri |
| Field tak terdokumentasi | ada `valid` di METAR (`0`) dan TAF (`null`), tidak ada di `specs.yaml` |
| Banyak ICAO sekali panggil | jalan, hasil tetap dibungkus per stasiun — hemat kuota |
| `db=ID&hour=7&minute=0` | **131 stasiun**, 48 KB. Satu panggilan untuk seluruh Indonesia |
| ICAO tidak dikenal | `200` dengan body **`[]`** — array, bukan objek. Bentuk wrapper berubah, normalisasi harus menangani keduanya |
| `format=csv` | `text/csv; charset=UTF-8` + BOM, kolom `No, ICAO Code, Type Code, Observed Time, Filling Time, Insert Time, Data Text` |
| Frekuensi METAR | tiap 30 menit (`:00` dan `:30` UTC) |
| SIGMET `WAAF` | 38 bulletin sehari termasuk **`CNL SIGMET`** (pembatalan) dan tanpa `observed_time` → saring yang `CNL` dan pakai `valid_from`/`valid_until` |

### Kode ICAO kurasi kita: 22 dari 24 hidup

Diuji sekali panggil ke `/metar/{24 kode}`:

- **`WIIS` (Semarang) mati.** Kode yang benar **`WAHS`** (diverifikasi: ada datanya, dan
  memang ICAO Jenderal Ahmad Yani). Ini ada di `src/data/aviationAdvisorData.ts` → salah satu
  dari 11 kota kita memakai kode mati.
- **`WIPT` mati** (Padang lama) → `WIEE` hidup. Padang tidak termasuk 11 kota kita, jadi ini
  hanya catatan.
- 22 sisanya hidup, termasuk `WAHH` (YIA) dan `WAHI` (Adisutjipto).

## Catatan PDF

PDF 6 halaman itu panduan kerja manual untuk staf: buka Swagger → Authorize dengan token →
`/metar/{icao}` → isi ICAO + tanggal → Execute → Download JSON → buka di Excel lewat
Power Query → "Ke tabel" → "Luaskan ke baris baru" → pilih `observed_time` dan `data_text` →
"Tutup & muat". Tidak ada informasi baru selain yang sudah ada di YAML, kecuali satu:
`format=csv` lebih praktis daripada alur Power Query itu, dan tidak disebut di PDF.
