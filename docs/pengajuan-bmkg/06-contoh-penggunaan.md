# 06 — Contoh Penggunaan

Keluaran no. 6 dari daftar requirement pengajuan.

Seluruh contoh di bawah memakai **respons sebenarnya** dari sistem, bukan karangan. Nilai
tanggal/waktu mengikuti saat perekaman data uji.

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
    "date": "2026-11-25",
    "time": "14:10",
    "temp": 30,
    "precipitation": 0,
    "condition": "Cerah Berawan",
    "humidity": 72,
    "windSpeed": 4.5,
    "windDirection": "W",
    "windDirectionDeg": 280,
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

Respons (dipotong pada 2 butir pertama dari seluruh daftar):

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
      "date": "2026-11-25",
      "time": "15:00",
      "temp": 28,
      "precipitation": 52,
      "condition": "Hujan Ringan",
      "humidity": 81,
      "windSpeed": 4.5,
      "windDirection": "W",
      "windDirectionDeg": 280,
      "visibility": null
    },
    {
      "date": "2026-11-25",
      "time": "16:00",
      "temp": 27,
      "precipitation": 40,
      "condition": "Hujan Ringan",
      "humidity": 85,
      "windSpeed": 4.5,
      "windDirection": "W",
      "windDirectionDeg": 280,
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
  "date": "2026-11-25",
  "timezone": "Asia/Jakarta",
  "sunrise": "05:26:06",
  "sunset": "17:53:20",
  "firstLight": "04:11:24",
  "lastLight": "19:08:06",
  "moonrise": "18:43:07",
  "moonset": "05:42:14",
  "moonPhase": "Full Moon",
  "moonIllumination": "99.31"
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

Menghasilkan `{ region }` — wilayah perairan yang memuat titik tersebut, atau yang terdekat
bila titik berada di darat.

### 5.2 Daftar seluruh wilayah perairan

```bash
curl -s "https://<domain-anda>/api/marine/regions" -H "Authorization: Bearer <TOKEN>"
```

`{ count: 379, regions: [...] }`.

### 5.3 Prakiraan per jam satu wilayah

Menghasilkan `{ region: { code, name, issued, validFrom, validTo, hourly[24], threeHourly[17] } }` —
prakiraan per jam selama tiga hari penuh ditambah satu hari yang hanya memuat pukul 00:00.
Contoh kode wilayah: `M.01`.

```bash
curl -s "https://<domain-anda>/api/marine/region?code=M.01" \
  -H "Authorization: Bearer <TOKEN>"
```

### 5.4 Pelabuhan terdekat & pasang surut

```bash
curl -s "https://<domain-anda>/api/marine/ports?lat=-7.80&lon=110.36" \
  -H "Authorization: Bearer <TOKEN>"
```

```bash
curl -s "https://<domain-anda>/api/marine/port?code=<KODE_PELABUHAN>" \
  -H "Authorization: Bearer <TOKEN>"
```

`/api/marine/port` adalah satu-satunya sumber **pasang surut** (satuan meter) sekaligus
jarak pandang (km) per jam.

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

`{ count, withData, stations[] }` — 22 bandara rujukan beserta kategori kondisi
(VFR/MVFR/IFR/LIFR). Satu permintaan ke sumber, bukan 22.

### 6.2 Laporan cuaca satu bandara

```bash
curl -s "https://<domain-anda>/api/aviation/metar?icao=WAHH" \
  -H "Authorization: Bearer <TOKEN>"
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
      "id": "<uuid>",
      "name": "RTHP Surokarsan",
      "address": "...",
      "lat": -7.80,
      "lng": 110.36,
      "activities": ["Jalan kaki"],
      "images": [],
      "distanceKm": 0.8
    }
  ],
  "count": 1
}
```

| Nilai | Arti |
|---|---|
| `lat`, `lng` | Koordinat dalam bentuk sistem ini (bukan `[bujur, lintang]` milik sumber) |
| `activities` | Larik **teks**, bukan larik objek |
| `images` | **Boleh kosong.** Antarmuka wajib menyiapkan gambar cadangan, bukan menyembunyikan blok foto |
| `distanceKm` | Dihitung sistem ini; sumber tidak mengirimnya |

---

## 8. Berita

```bash
curl -s "https://<domain-anda>/api/news" -H "Authorization: Bearer <TOKEN>"
```

`{ videos[], posts[], warnings[] }`. `warnings` akan terisi bila sumber berita sedang tidak
dapat diakses — bagian lain tetap dikirim.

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
