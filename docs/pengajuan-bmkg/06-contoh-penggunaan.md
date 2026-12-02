# 06 — Contoh Penggunaan

Keluaran no. 6 dari daftar requirement pengajuan.

Seluruh contoh di bawah memakai **respons sebenarnya** dari sistem, bukan karangan. Respons
direkam pada **2 Desember 2026**; tanggal dan waktu di dalam contoh mengikuti saat perekaman
tersebut, sehingga angka suhu/kelembapan tidak akan sama bila dijalankan hari lain.

Ganti dua hal sebelum menjalankan:

| Penanda | Ganti dengan |
|---|---|
| `https://<domain-anda>` | Alamat sistem ini |
| `<TOKEN>` | Token Bearer yang diperoleh dari Keycloak (lihat dokumen 05 §4.2) |

---

## 1. Cuaca saat ini

```bash
curl -s "https://<domain-anda>/api/weather/current?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <TOKEN>"
```

Respons:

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

Cara membacanya:

| Nilai | Arti |
|---|---|
| `temp` | Suhu udara °C, diukur BMKG |
| `precipitation` | **Intensitas** 0–100 (0 = tidak ada hujan), bukan probabilitas |
| `windSpeed` | Km/jam |
| `windDirectionDeg` | Arah angin dalam derajat (0 = utara) — dipakai untuk memutar ikon panah |
| `visibility` | `null` = sumber tidak menyediakan. **Jangan ditampilkan sebagai `0 km`** |
| `derived.feelLike`, `derived.uvIndex` | Dihitung sistem ini, bukan nilai BMKG. Beri label "turunan" pada antarmuka |
| `distanceKm` | Jarak dari titik yang diminta ke titik pusat wilayah yang dilaporkan |

---

## 2. Prakiraan per jam

```bash
curl -s "https://<domain-anda>/api/weather/forecast?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <TOKEN>"
```

Respons (dipotong pada 2 butir pertama dari **61** butir):

```json
{
  "region": {
    "province": "DKI Jakarta",
    "city": "Kota Adm. Jakarta Barat",
    "district": "Pal Merah",
    "village": "Slipi",
    "codes": { "adm1": "31", "adm2": "31.73", "adm3": "31.73.07", "adm4": "31.73.07.1002" },
    "lat": -6.1939925488,
    "lon": 106.8013765926,
    "timezone": "+0700"
  },
  "hours": [
    {
      "date": "2026-12-02",
      "time": "15:00",
      "temp": 30,
      "precipitation": 18,
      "condition": "Berawan",
      "humidity": 72,
      "windSpeed": 2.5,
      "windDirection": "SE",
      "windDirectionDeg": 180,
      "visibility": null
    },
    {
      "date": "2026-12-02",
      "time": "16:00",
      "temp": 30,
      "precipitation": 2,
      "condition": "Berawan",
      "humidity": 75,
      "windSpeed": 2.5,
      "windDirection": "SE",
      "windDirectionDeg": 180,
      "visibility": null
    }
  ]
}
```

`hours` sudah **diratakan dan diurutkan** oleh gateway. Sumber BMKG mengirim data
bersarang per kelompok waktu; klien tidak perlu menguraikan ulang.

`timezone` (`+0700`) disertakan karena satu permintaan dapat mencakup wilayah dengan zona
waktu berbeda (WIB/WITA/WIT).

---

## 3. Peringatan dini

```bash
curl -s "https://<domain-anda>/api/weather/alerts?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <TOKEN>"
```

```json
{ "alerts": [] }
```

Daftar kosong adalah jawaban yang **sah** dan berarti tidak ada peringatan aktif. Ini bukan
kesalahan; antarmuka cukup menampilkan "tidak ada peringatan".

---

## 4. Waktu matahari & fase bulan

```bash
curl -s "https://<domain-anda>/api/weather/sun-times?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <TOKEN>"
```

```json
{
  "date": "2026-12-02",
  "timezone": "Asia/Jakarta",
  "sunrise": "05:27:50",
  "sunset": "17:56:22",
  "firstLight": "04:12:26",
  "lastLight": "19:11:50",
  "moonrise": "00:15:41",
  "moonset": "12:34:44",
  "moonPhase": "Last Quarter",
  "moonIllumination": "39.95"
}
```

`moonIllumination` adalah **teks** (bukan angka) dan tidak selalu berakhiran `%`.
`firstLight`/`lastLight` = awal & akhir cahaya (bukan terbit/terbenam matahari).

---

## 5. Maritim

### 5.1 Mencari wilayah perairan dari satu titik

```bash
curl -s "https://<domain-anda>/api/marine/regions?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <TOKEN>"
```

```json
{ "region": { "code": "P.J.03", "name": "Teluk Jakarta", "exact": false } }
```

`exact: false` berarti titik yang dikirim berada di darat, sehingga yang dilaporkan adalah
wilayah terdekat — bukan wilayah yang memuat titik itu.

### 5.2 Daftar seluruh wilayah perairan

```bash
curl -s "https://<domain-anda>/api/marine/regions" -H "Authorization: Bearer <TOKEN>"
```

`{ count: 379, regions: [...] }`.

### 5.3 Prakiraan per jam satu wilayah

Menghasilkan `{ region: { code, name, issued, validFrom, validTo, hourly[24], threeHourly[17] } }` —
prakiraan per jam selama tiga hari penuh ditambah satu hari yang hanya memuat pukul 00:00.
Contoh kode wilayah: `P.J.03` (Teluk Jakarta). Kode wilayah berbentuk seperti `M.01`, `P.J.03`.

```bash
curl -s "https://<domain-anda>/api/marine/region?code=P.J.03" \
  -H "Authorization: Bearer <TOKEN>"
```

Respons (potongan `region` + butir pertama `hourly`):

```json
{
  "region": {
    "code": "P.J.03",
    "name": "Teluk Jakarta",
    "issued": "2026-12-01T12:00:00Z",
    "validFrom": "2026-12-02T00:00:00Z",
    "validTo": "2026-12-05T00:00:00Z",
    "hourly": [
      {
        "time": "2026-12-02T00:00:00Z",
        "weather": "Hujan Ringan",
        "temp": 27,
        "humidity": 85,
        "windFrom": "Tenggara",
        "windSpeed": 2,
        "windGust": 9,
        "waveCat": "Tenang",
        "waveHeight": 0.3,
        "currentTo": "Barat",
        "currentSpeed": 0.86
      }
    ]
  }
}
```

`hourly` berisi 24 butir; `threeHourly` berisi 17. Arah (`windFrom`, `currentTo`) dikirim
sebagai **nama arah**, bukan derajat.

### 5.4 Pelabuhan terdekat & pasang surut

```bash
curl -s "https://<domain-anda>/api/marine/ports?lat=-7.80&lon=110.36" \
  -H "Authorization: Bearer <TOKEN>"
```

```bash
curl -s "https://<domain-anda>/api/marine/port?code=<KODE_PELABUHAN>" \
  -H "Authorization: Bearer <TOKEN>"
```

`/api/marine/ports?lat=&lon=` mengembalikan **satu pelabuhan terdekat** (`{ port }`), bukan
larik. Tanpa `lat`/`lon` barulah berbentuk `{ count, ports[] }`.

`/api/marine/port?code=` adalah satu-satunya sumber **pasang surut** sekaligus jarak pandang
per jam. Pasut (`tides`, satuan meter) dan jarak pandang (`visibilityKm`) berada **di dalam
butir `hourly`**, bukan larik terpisah:

```json
{
  "port": {
    "code": "XN003",
    "name": "Pelabuhan PP Adikarto",
    "units": {
      "waveHeight": "m", "tides": "m", "windSpeed": "knot", "windGust": "knot",
      "currentSpeed": "knot", "temp": "C", "humidity": "%", "visibility": "km"
    },
    "hourly": [
      {
        "time": "2026-12-02T00:00:00Z",
        "weather": "Cerah Berawan",
        "temp": 26,
        "humidity": 91,
        "windFrom": "Barat Laut",
        "windSpeed": 2,
        "waveCat": "Rendah",
        "waveHeight": 1.2,
        "currentTo": "Barat Laut",
        "currentSpeed": 0.61,
        "tides": -0.68,
        "visibilityKm": 8
      }
    ]
  }
}
```

Perhatikan `units.windSpeed` = **knot** untuk pelabuhan, sedangkan endpoint cuaca memakai
**km/jam**. Selalu baca `units` alih-alih mengasumsikan satuan.

### 5.5 Peringatan gelombang & banjir rob

```bash
curl -s "https://<domain-anda>/api/marine/warnings" -H "Authorization: Bearer <TOKEN>"
```

`{ wave, rob }` — peringatan gelombang tinggi per provinsi dan banjir rob per kecamatan.

---

## 6. Penerbangan

### 6.1 Seluruh bandara dalam satu permintaan

```bash
curl -s "https://<domain-anda>/api/aviation/summary" -H "Authorization: Bearer <TOKEN>"
```

```json
{
  "count": 22,
  "withData": 22,
  "stations": [
    {
      "icao": "WIII",
      "name": "Soekarno-Hatta",
      "city": "DKI Jakarta",
      "lat": -6.1256,
      "lon": 106.6559,
      "observedAt": "2026-12-02 07:00:00",
      "category": "VFR",
      "visibilityM": 10000,
      "windKt": 10,
      "weather": [],
      "ceilingFt": null,
      "speciAt": null
    }
  ]
}
```

`withData` = jumlah bandara yang sudah mengirim laporan. Nilainya bisa lebih kecil dari
`count` bila ada stasiun yang belum melapor.

### 6.2 Laporan cuaca satu bandara

```bash
curl -s "https://<domain-anda>/api/aviation/metar?icao=WAHH" \
  -H "Authorization: Bearer <TOKEN>"
```

Respons:

```json
{
  "station": { "icao": "WAHH", "name": "Adisutjipto", "city": "Yogyakarta", "lat": -7.788, "lon": 110.4318, "fir": "WIIF", "distanceKm": null },
  "withinRange": true,
  "observedAt": "2026-12-02 07:00:00",
  "metar": {
    "type": "METAR",
    "station": "WAHH",
    "dayHourMin": "020700",
    "wind": { "dirDeg": 220, "speedKt": 9, "gustKt": null, "variable": false },
    "visibilityM": 8000,
    "visibilityOrMore": false,
    "cavok": false,
    "weather": [],
    "clouds": [{ "cover": "SCT", "baseFt": 1600 }],
    "tempC": 33,
    "dewpointC": 24,
    "qnhHpa": 1009,
    "trend": "NOSIG",
    "ceilingFt": null,
    "category": "MVFR",
    "raw": "METAR WAHH 020700Z 22009KT 8000 SCT016 33/24 Q1009 NOSIG="
  },
  "speci": null,
  "source": "web-aviation.bmkg.go.id"
}
```

Bentuk jawaban: `{ station, observedAt, metar }`.

- `metar` berisi laporan yang **sudah diuraikan** (angin, jarak pandang, tutupan awan, suhu,
  tekanan), bukan hanya teks mentah.
- `metar: null` berarti stasiun tersebut belum mengirim laporan — bukan kesalahan.
- `category` (VFR/MVFR/IFR/LIFR) adalah **turunan sistem ini** dari nilai jarak pandang &
  ketinggian awan.

Bisa juga memakai titik koordinat, bukan kode bandara:

```bash
curl -s "https://<domain-anda>/api/aviation/metar?lat=-7.79&lon=110.06" \
  -H "Authorization: Bearer <TOKEN>"
```

### 6.3 Prakiraan (TAF) & peringatan (SIGMET)

```bash
curl -s "https://<domain-anda>/api/aviation/taf?icao=WAHH" -H "Authorization: Bearer <TOKEN>"
curl -s "https://<domain-anda>/api/aviation/sigmet" -H "Authorization: Bearer <TOKEN>"
```

`taf.changes` memuat perubahan `TEMPO`/`BECMG`/`FM` dan `PROB30`/`PROB40` yang sudah
diuraikan. `/api/aviation/sigmet` hanya mengembalikan buletin yang **berlaku sekarang**;
buletin yang dibatalkan (`CNL`) dan yang kedaluwarsa dibuang.

Contoh respons SIGMET (satu butir dari yang sedang berlaku):

```json
{
  "count": 7,
  "fir": ["WAAF"],
  "bulletins": [
    {
      "fir": "WAAF",
      "sequence": "09",
      "code": "WV",
      "phenomenon": "abu vulkanik",
      "danger": true,
      "levels": ["FL150"],
      "validFrom": "2026-12-02 04:35:00",
      "validUntil": "2026-12-02 10:35:00",
      "text": "WAAF SIGMET 09 VALID 020435/021035 WAAA- WAAF UJUNG PANDANG FIR VA ERUPTION MT SE…"
    }
  ]
}
```

---

## 7. Wilayah & pencarian

```bash
# Wilayah administratif dari titik
curl -s "https://<domain-anda>/api/geo/region?lat=-6.194&lon=106.801" \
  -H "Authorization: Bearer <TOKEN>"

# Tempat/aktivitas sekitar (radius & jumlah dibatasi)
curl -s "https://<domain-anda>/api/venues/nearby?lat=-7.80&lon=110.36&radius=5000&limit=10" \
  -H "Authorization: Bearer <TOKEN>"
```

`radius` dibatasi 500–50.000 meter, `limit` 1–30.

Bentuk `venues[]`:

```json
{
  "venues": [
    {
      "id": "01a23141-7eda-7497-aead-1482b8a839c4",
      "name": "Alun-Alun Utara Yogyakarta",
      "address": "Jl. Alun-Alun Utara, Prawirodirjan, Gondomanan, Kota Yogyakarta",
      "lat": -7.80395,
      "lng": 110.36446,
      "activities": ["SIGHTSEEING", "WALKING"],
      "images": [],
      "distanceKm": 0.7
    },
    {
      "id": "01a23141-7eda-74c9-b32e-2dc16972b155",
      "name": "Taman Perwira Lembah Code",
      "address": "Tepi Sungai Code, Prawirodirjan, Gondomanan, Kota Yogyakarta",
      "lat": -7.801,
      "lng": 110.371,
      "activities": ["JOGGING", "CYCLING", "PHOTOGRAPHY", "WALKING"],
      "images": [],
      "distanceKm": 1.2
    }
  ],
  "count": 2
}
```

| Nilai | Arti |
|---|---|
| `lat`, `lng` | Koordinat dalam bentuk sistem ini (bukan `[bujur, lintang]` milik sumber) |
| `activities` | Larik **teks** berisi kode aktivitas (mis. `WALKING`, `JOGGING`), bukan larik objek |
| `images` | **Boleh kosong.** Antarmuka wajib menyiapkan gambar cadangan, bukan menyembunyikan blok foto |
| `distanceKm` | Dihitung sistem ini; sumber tidak mengirimnya |

---

## 8. Berita

```bash
curl -s "https://<domain-anda>/api/news" -H "Authorization: Bearer <TOKEN>"
```

`{ videos[], posts[], warnings[] }`.

Contoh saat sumber artikel sedang tidak dapat diakses:

```json
{ "videos": [ …6 butir… ], "posts": [], "warnings": ["artikel: HTTP 502"] }
```

`warnings` terisi bila sebagian sumber gagal, sementara bagian lain **tetap dikirim**. Klien
sebaiknya menampilkan bagian yang ada dan menyebutkan bahwa artikel sedang tidak tersedia —
bukan menyembunyikan seluruh kartu berita.

---

## 9. Penanganan kesalahan

Contoh parameter tidak lengkap:

```bash
curl -s "https://<domain-anda>/api/weather/current" -H "Authorization: Bearer <TOKEN>"
```

```json
{
  "error": "lat & lon wajib berupa angka",
  "code": "BAD_REQUEST",
  "reason": "query lat & lon wajib berupa angka (contoh: ?lat=-6.2&lon=106.8)"
}
```

Contoh token tidak ada:

```bash
curl -s "https://<domain-anda>/api/weather/current?lat=-6.2&lon=106.8"
```

```json
{ "error": "...", "code": "UNAUTHORIZED", "reason": "..." }
```

Contoh sumber BMKG gagal:

```json
{ "error": "BMKG menolak permintaan", "code": "UPSTREAM_ERROR", "reason": "HTTP 503" }
```

Sistem **tidak** mengirim angka pengganti saat sumber gagal. Klien harus menampilkan
keadaan "data tidak tersedia".

---

## 10. Contoh pemasangan widget

### 10.1 Satu widget

```html
<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Cuaca</title></head>
<body>
  <div data-bmkg-widget="current" data-city="DKI Jakarta" data-theme="dark"></div>

  <script src="https://<domain-anda>/bmkg-embed.js"></script>
  <script>
    BmkgWidget.init({
      token: '<TOKEN_DARI_BACKEND_ANDA>',
      origin: 'https://<domain-anda>'
    });
  </script>
</body>
</html>
```

### 10.2 Beberapa widget di satu halaman

```html
<div data-bmkg-widget="current"        data-city="DKI Jakarta" data-theme="dark"></div>
<div data-bmkg-widget="forecast"       data-city="DKI Jakarta" data-theme="dark"></div>
<div data-bmkg-widget="earthquake"></div>
<div data-bmkg-widget="satellite"      data-theme="dark"></div>

<script src="https://<domain-anda>/bmkg-embed.js"></script>
<script>
  BmkgWidget.init({ token: '<TOKEN>' });
</script>
```

Satu loader dipakai bersama. Tinggi setiap iframe disesuaikan otomatis.

### 10.3 iframe langsung (tanpa loader)

```html
<iframe
  src="https://<domain-anda>/embed.html?widget=current&city=DKI%20Jakarta&theme=dark"
  style="width:100%;height:420px;border:0"
  title="Cuaca BMKG"
  loading="lazy"></iframe>
```

Cara ini paling sederhana, tetapi **wajib menyertakan token** lewat mekanisme `postMessage`
seperti yang dilakukan loader. Tanpa token, widget akan menampilkan pesan bahwa akses belum
diizinkan.

### 10.4 Daftar widget tersedia

```bash
curl -s "https://<domain-anda>/api/widget-catalog" -H "Authorization: Bearer <TOKEN>"
```

Pratinjau seluruh widget (dengan tombol pembuat token untuk pengujian): `/widgets`.

---

## 11. Contoh pemakaian dari server (JavaScript)

Pola yang disarankan: **token diambil dan disimpan di server**, lalu dipakai ulang sampai
kedaluwarsa.

```js
// server-side (Node 18+)
let cache = { token: null, exp: 0 };

async function ambilToken() {
  if (cache.token && Date.now() < cache.exp - 60_000) return cache.token;

  const res = await fetch(`${process.env.KEYCLOAK_REALM_URL}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.KEYCLOAK_CLIENT_ID,
      client_secret: process.env.KEYCLOAK_CLIENT_SECRET,
    }),
  });
  if (!res.ok) throw new Error(`Keycloak: HTTP ${res.status}`);

  const { access_token, expires_in } = await res.json();
  cache = { token: access_token, exp: Date.now() + expires_in * 1000 };
  return cache.token;
}

async function cuacaSaatIni(lat, lon) {
  const url = `https://<domain-anda>/api/weather/current?lat=${lat}&lon=${lon}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${await ambilToken()}` } });
  const body = await res.json();

  if (!res.ok) {
    // { error, code, reason } — jangan diisi angka default
    throw new Error(`${body.code}: ${body.reason ?? body.error}`);
  }
  return body;
}
```

---

## 12. Catatan lintas contoh

| Hal | Ketentuan |
|---|---|
| Koordinat | `lat` −90…90, `lon` −180…180. Kosong ditolak (`400`), tidak dianggap `0` |
| Parameter `long` | Beberapa endpoint menerima `long` sebagai pengganti `lon` |
| Tidak ada cache di gateway | Setiap permintaan diteruskan ke sumber. Klien yang perlu menghemat boleh menyimpan hasilnya sendiri secara singkat |
| Tanpa versi di URL | Perubahan bentuk dicatat pada riwayat kontrak, bukan dengan prefiks `/v1` |
| Satuan | Suhu °C, angin km/jam, jarak pandang km, gelombang & pasut meter, tekanan hPa |
