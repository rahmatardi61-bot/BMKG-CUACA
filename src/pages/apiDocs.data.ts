// ═══════════════════════════════════════════════════════════════════════════
// KATALOG ENDPOINT — halaman /api-docs
//
// Sumber kebenaran tetap `api/index.js` (GET /api). Halaman ini menampilkannya
// dan menambahkan hal yang tidak bisa dikirim server-side: contoh curl, contoh
// respons, dan alasan di balik bentuk yang aneh (mis. `derived`).
//
// Kalau endpoint baru ditambah, cukup: daftarkan di api/index.js (untuk mesin)
// dan tambah satu entri di SINI (untuk manusia). Nomor baris di `live` sengaja
// tidak ditulis tangan — halaman menanyakan ke server.
// ═══════════════════════════════════════════════════════════════════════════

export type Field = {
  name: string;
  type: string;
  note?: string;
};

export type EndpointDoc = {
  path: string;
  group: 'weather' | 'marine' | 'aviation' | 'geo' | 'news';
  title: string;
  desc: string;
  query: string[];
  auth: boolean;
  sample: string;
  sampleRes: string;
  fields: Field[];
  /** catatan penting: nilai turunan, upstream mati, jebakan nama field */
  warn?: string;
};

export const GROUPS: Array<{ id: EndpointDoc['group']; label: string; desc: string }> = [
  { id: 'weather', label: 'weather', desc: 'Cuaca darat: kondisi, prakiraan, peringatan, siklon, amandemen' },
  { id: 'marine', label: 'marine', desc: 'Laut: wilayah perairan, pelabuhan, gelombang' },
  { id: 'aviation', label: 'aviation', desc: 'Penerbangan: METAR/SPECI, TAF, SIGMET per FIR' },
  { id: 'geo', label: 'geo', desc: 'Wilayah & stasiun pengamatan' },
  { id: 'news', label: 'news', desc: 'Berita & video BMKG' },
];

const REGION_FIELDS: Field[] = [
  { name: 'region.province', type: 'string' },
  { name: 'region.city', type: 'string', note: 'kotkab' },
  { name: 'region.district', type: 'string', note: 'kecamatan' },
  { name: 'region.village', type: 'string', note: 'desa/kelurahan' },
  { name: 'region.codes', type: 'object', note: 'adm1…adm4, dipakai API BMKG lain' },
  { name: 'region.lat / lon', type: 'number', note: 'titik yang dipakai BMKG (bukan input mentah)' },
];

const OBSERVATION_FIELDS: Field[] = [
  { name: 'observation.date', type: 'string', note: 'YYYY-MM-DD' },
  { name: 'observation.time', type: 'string', note: 'HH:MM waktu lokal' },
  { name: 'observation.temp', type: 'number', note: '°C, dibulatkan' },
  { name: 'observation.precipitation', type: 'number', note: '0–100, lihat peringatan di bawah' },
  { name: 'observation.condition', type: 'string', note: 'teks Indonesia dari BMKG' },
  { name: 'observation.humidity', type: 'number', note: '%' },
  { name: 'observation.windSpeed', type: 'number', note: 'km/jam' },
  { name: 'observation.windDirection', type: 'string', note: 'mata angin: N, NE, …' },
  { name: 'observation.visibility', type: 'number | null', note: 'km; null = BMKG tidak kirim' },
  { name: 'observation.derived.feelLike', type: 'number', note: 'TURUNAN, bukan BMKG' },
  { name: 'observation.derived.uvIndex', type: 'number', note: 'TURUNAN, bukan BMKG' },
];

export const ENDPOINTS: EndpointDoc[] = [
  {
    path: '/api/weather/current',
    group: 'weather',
    title: 'Kondisi cuaca saat ini',
    desc: 'Observasi terakhir BMKG untuk titik terdekat. Dipakai kartu "Kondisi Saat Ini".',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/current?lat=-6.2&lon=106.8"',
    sampleRes: `{
  "region": { "province": "DKI Jakarta", "city": "Kota Adm. Jakarta Barat",
              "district": "Pal Merah", "village": "Slipi",
              "codes": { "adm1": "31", "adm4": "31.73.07.1002" },
              "lat": -6.194, "lon": 106.801 },
  "observation": {
    "date": "2026-11-25", "time": "14:00",
    "temp": 30, "precipitation": 0, "condition": "Berawan Tebal",
    "humidity": 72, "windSpeed": 4.5, "windDirection": "W",
    "visibility": null,
    "derived": { "feelLike": 32, "uvIndex": 2 }
  }
}`,
    fields: [...REGION_FIELDS, ...OBSERVATION_FIELDS],
    warn: 'Nilai feelLike dan uvIndex bukan berasal dari BMKG. Keduanya dihitung pada lapisan server (heat index sederhana; UV hanya dari tutupan awan) dan tidak untuk ditampilkan sebagai data resmi.',
  },
  {
    path: '/api/weather/forecast',
    group: 'weather',
    title: 'Prakiraan per jam',
    desc: 'Semua langkah waktu yang dikirim BMKG (hari ini + 9 hari), sudah diratakan dan diurutkan.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/forecast?lat=-6.2&lon=106.8"',
    sampleRes: `{
  "region": { "province": "DKI Jakarta", "city": "Kota Adm. Jakarta Barat", … },
  "hours": [
    { "date": "2026-11-25", "time": "15:00", "temp": 28,
      "precipitation": 52, "condition": "Hujan Ringan",
      "humidity": 81, "windSpeed": 4.5, "windDirection": "W",
      "visibility": null }
  ]
}`,
    fields: [
      ...REGION_FIELDS,
      { name: 'hours[]', type: 'array', note: 'urut naik menurut tanggal+jam' },
      { name: 'hours[].date / time', type: 'string' },
      { name: 'hours[].temp', type: 'number', note: '°C' },
      { name: 'hours[].precipitation', type: 'number', note: '0–100 (intensitas, bukan peluang)' },
      { name: 'hours[].condition', type: 'string' },
      { name: 'hours[].humidity', type: 'number', note: '%' },
      { name: 'hours[].windSpeed', type: 'number', note: 'km/jam' },
      { name: 'hours[].windDirection', type: 'string' },
      { name: 'hours[].visibility', type: 'number | null' },
    ],
    warn: 'Pada upstream, `cuaca` berbentuk array bersarang dengan satu array per hari. Di sini data telah diratakan menjadi `hours[]`; struktur lama tidak lagi digunakan.',
  },
  {
    path: '/api/weather/alerts',
    group: 'weather',
    title: 'Peringatan dini cuaca',
    desc: 'Peringatan per wilayah. Sering kali kosong, yang berarti tidak ada peringatan.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/alerts?lat=-6.2&lon=106.8"',
    sampleRes: `{ "alerts": [] }

// bila ada:
{ "alerts": [ { "day": "today", "severity": "Waspada",
                "description": "Hujan lebat disertai petir …" } ] }`,
    fields: [
      { name: 'alerts[].day', type: 'string', note: 'today | tomorrow' },
      { name: 'alerts[].severity', type: 'string', note: 'Awas | Siaga | Waspada' },
      { name: 'alerts[].description', type: 'string' },
    ],
    warn: 'Upstream internal ini sering kosong. Untuk feed yang hampir selalu terisi, pakai /api/weather/nowcast.',
  },
  {
    path: '/api/weather/nowcast',
    group: 'weather',
    title: 'Nowcast (RSS)',
    desc: 'Feed peringatan nasional. Sumbernya RSS, bukan JSON — parsing XML dilakukan di server.',
    query: ['province?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/nowcast?province=Jawa Barat"',
    sampleRes: `{
  "total": 23,
  "alerts": [
    { "id": "nowcast-…", "severity": "Waspada",
      "title": "Hujan Lebat disertai Petir di Gorontalo",
      "description": "…", "region": "Gorontalo", "date": "2026-11-25" }
  ]
}`,
    fields: [
      { name: 'total', type: 'number', note: 'jumlah sebelum disaring provinsi' },
      { name: 'alerts[].severity', type: 'string', note: 'dipetakan dari judul, bukan field resmi' },
      { name: 'alerts[].region', type: 'string', note: 'diambil dari judul setelah "di …"' },
    ],
    warn: 'RSS tidak menyediakan field severity maupun expires. Nilai severity di sini merupakan hasil pemetaan kata kunci dari judul dan bersifat perkiraan, bukan bulletin resmi.',
  },
  {
    path: '/api/weather/weekly-temperature',
    group: 'weather',
    title: 'Suhu mingguan',
    desc: 'Deret suhu harian & mingguan.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/weekly-temperature?lat=-6.2&lon=106.8"',
    sampleRes: `{ "daily": [ { "date": "2026-11-25T00:00:00Z", "temperature": 26.72541300455698 }, … ],
  "weekly": [] }`,
    fields: [
      { name: 'daily[]', type: 'array', note: '7 hari' },
      { name: 'weekly[]', type: 'array', note: 'terbukti selalu kosong saat kontrak disusun' },
      { name: '[].date', type: 'string', note: 'timestamp ISO apa adanya dari BMKG (belum dirapikan jadi YYYY-MM-DD)' },
      { name: '[].temperature', type: 'number', note: '°C, tidak dibulatkan — mis. 26.72541300455698' },
    ],
    warn: 'Parameter lat dan lon bersifat wajib. Tanpa keduanya upstream menjawab HTTP 500, bukan 400, sehingga lapisan ini menerjemahkannya menjadi 502.',
  },
  {
    path: '/api/weather/cyclones',
    group: 'weather',
    title: 'Siklon tropis',
    desc: 'Siklon aktif beserta bulletin. Kosong berarti tidak ada siklon aktif.',
    query: [],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/cyclones"',
    sampleRes: `{ "cyclones": [ { "id": "67b446d4…", "title": "TC BIANCA",
                  "bulletin": "https://drive.google.com/…",
                  "gale": ["Samudera Hindia selatan Jawa Timur", …] } ] }`,
    fields: [
      { name: 'cyclones[].title', type: 'string' },
      { name: 'cyclones[].bulletin', type: 'string', note: 'URL dokumen BMKG, bukan teks' },
      { name: 'cyclones[].gale', type: 'string[]', note: 'wilayah terdampak' },
    ],
  },
  {
    path: '/api/weather/amendment',
    group: 'weather',
    title: 'Amandemen prakiraan',
    desc: 'Revisi prakiraan yang dikeluarkan BMKG untuk titik ini. Kosong berarti tidak ada revisi.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/amendment?lat=-6.2&lon=106.8"',
    sampleRes: `{ "region": { "province": "DKI Jakarta", … },
  "count": 0,
  "items": [] }`,
    fields: [
      { name: 'count', type: 'number', note: 'jumlah revisi; 0 = tidak ada' },
      { name: 'items', type: 'array', note: 'teruskan apa adanya dari BMKG — bentuk item belum pernah teramati' },
    ],
    warn: 'Pada penyusunan kontrak ini, seluruh pengujian (5 titik, 25 November 2026) menghasilkan respons kosong. Antarmuka pengguna sebaiknya tidak bergantung pada terisinya items.',
  },
  {
    path: '/api/weather/forecast-official',
    group: 'weather',
    title: 'Prakiraan jalur resmi (cadangan)',
    desc: 'Sumber Open Data api.bmkg.go.id. Bentuknya sama dengan /api/weather/forecast — hanya dipakai bila prakiraan internal kosong.',
    query: ['adm4'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/forecast-official?adm4=31.73.07.1002"',
    sampleRes: `{ "region": { "adm4": "31.73.07.1002", … },
  "hours": [ { "date": "2026-11-25", "time": "14:00", "temp": 30, … }, … ] }`,
    fields: [
      { name: 'hours[]', type: 'object[]', note: 'bentuk field sama persis dengan /api/weather/forecast' },
      { name: 'region', type: 'object', note: 'terisi dari parameter adm4, bukan dari koordinat' },
    ],
    warn: 'Endpoint cadangan. Gunakan /api/weather/forecast terlebih dahulu; pemanggilan keduanya secara bersamaan tidak dianjurkan karena menambah beban dan berpotensi menghasilkan angka berbeda.',
  },
  {
    path: '/api/venues/nearby',
    group: 'geo',
    title: 'Tempat/venue sekitar',
    desc: 'Daftar tempat dari layanan BE pada radius tertentu. Cuaca per tempat tetap dari endpoint weather.',
    query: ['lat', 'lon', 'radius?', 'limit?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/venues/nearby?lat=-7.7956&lon=110.3695&radius=5000&limit=10"',
    sampleRes: `{
  "venues": [
    { "id": "01a0f69b-...", "name": "Yogyakarta",
      "address": "Yogyakarta, Kota Yogyakarta",
      "lat": -7.801367, "lng": 110.364757,
      "activities": ["YOGA", "FOTOGRAFI ALAM"],
      "images": ["https://assets.<host>/bmkg/venues/.../x.jpg"],
      "distanceKm": 0.8 }
  ],
  "count": 1
}`,
    fields: [
      { name: 'venues[]', type: 'object[]', note: 'kosong bila tidak ada tempat di radius itu' },
      { name: 'lat / lng', type: 'number', note: 'BE mengirim [lon, lat]; sudah dibalik di sini' },
      { name: 'distanceKm', type: 'number', note: 'dihitung dari titik pencarian' },
      { name: 'activities[]', type: 'string[]', note: 'nama aktivitas dari BE' },
      { name: 'images[]', type: 'string[]', note: 'URL absolut dari BE (images[].url)' },
    ],
    warn: 'Field `region` dari BE tidak dipakai karena bisa tidak cocok dengan koordinat (contoh: venue Yogyakarta tercatat Magelang). Kalau butuh wilayah, ambil dari /api/geo/region memakai lat/lng tempat itu.',
  },
  {
    path: '/api/regions/highlights',
    group: 'geo',
    title: 'Kota besar (10)',
    desc: 'Daftar tetap 10 kota besar beserta koordinat. Sumbernya layanan wilayah BE, bukan API cuaca BMKG.',
    query: [],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/regions/highlights"',
    sampleRes: `{
  "regions": [
    { "name": "Jakarta", "provinceCode": "31", "regencyCode": "31.71",
      "latitude": -6.177978, "longitude": 106.837805 }
  ]
}`,
    fields: [
      { name: 'regions[]', type: 'object[]', note: 'selalu 10 kota' },
      { name: 'name', type: 'string', note: 'nama kota tampil di kartu' },
      { name: 'provinceCode / regencyCode', type: 'string', note: 'kode BPS' },
      { name: 'latitude / longitude', type: 'number', note: 'WGS84' },
    ],
    warn: 'Bukan data cuaca: endpoint ini hanya menyediakan daftar kota dan koordinatnya. Nilai suhu/prakiraan tetap diambil dari endpoint weather.',
  },
  {
    path: '/api/weather/sun-times',
    group: 'weather',
    title: 'Terbit/terbenam & bulan',
    desc: 'Waktu matahari dan bulan, sudah dalam format 24 jam.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/weather/sun-times?lat=-6.2&lon=106.8"',
    sampleRes: `{
  "date": "2026-11-25", "timezone": "Asia/Jakarta",
  "sunrise": "05:26:06", "sunset": "17:53:20",
  "firstLight": "04:11:24", "lastLight": "19:08:06",
  "moonrise": "18:43:07", "moonset": "05:42:14",
  "moonPhase": "Full Moon", "moonIllumination": "99.31"
}`,
    fields: [
      { name: 'sunrise / sunset', type: 'string', note: 'HH:MM:SS 24 jam' },
      { name: 'firstLight / lastLight', type: 'string | null', note: 'twilight' },
      { name: 'moonPhase / moonIllumination', type: 'string | null' },
    ],
    warn: 'BMKG mengirim waktu dalam format "5:26:06 AM". Di sini seluruh waktu telah dikonversi ke format 24 jam; tidak perlu diuraikan ulang sebagai format 12 jam.',
  },
  {
    path: '/api/marine/regions',
    group: 'marine',
    title: 'Daftar & pencarian wilayah perairan',
    desc: 'Tanpa koordinat: 379 wilayah perairan. Dengan `lat`/`lon`: wilayah yang MEMUAT titik itu, atau terdekat bila titik ada di darat. `q` mencari di klien.',
    query: ['lat?', 'lon?', 'q?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine/regions?lat=-6.2&lon=106.8"',
    sampleRes: `{ "region": { "code": "P.J.03", "name": "Teluk Jakarta", "exact": false } }`,
    fields: [
      { name: 'region.code', type: 'string', note: 'kode dataweb; TIDAK sama dengan kode basis lama (dulu F.09)' },
      { name: 'region.exact', type: 'boolean', note: 'false = titik ada di darat, ini wilayah terdekat' },
      { name: 'regions[]', type: 'array', note: 'mode daftar/pencarian: code, name, nameEn, region' },
    ],
    warn: 'Basis lama `maritim.bmkg.go.id/public_api/*` hanya menjawab 302 ke /apidoc sejak 1 Des 2026. Seluruh data maritim kini dari `dataweb.bmkg.go.id/maritim/fisp` dan penomoran wilayahnya berubah.',
  },
  {
    path: '/api/marine/region',
    group: 'marine',
    title: 'Prakiraan satu wilayah perairan (per jam)',
    desc: 'Prakiraan per JAM untuk satu wilayah: cuaca, suhu, kelembapan, angin+gust, gelombang, arus.',
    query: ['code'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine/region?code=M.01"',
    sampleRes: `{ "region": { "code": "M.01", "name": "Selat Malaka bagian utara",
  "issued": "2026-11-28T12:00:00Z",
  "hourly": [ { "time": "2026-11-29T00:00:00Z", "weather": "Hujan Ringan",
                "temp": 28, "humidity": 82, "windFrom": "Timur",
                "windSpeed": 6, "windGust": 14, "waveCat": "Rendah",
                "waveHeight": 1.2, "currentTo": "Barat Daya",
                "currentSpeed": 0.95 } ] } }`,
    fields: [
      { name: 'hourly[]', type: 'array', note: '24 titik per jam (hari ini)' },
      { name: 'threeHourly[]', type: 'array', note: '17 titik per 3 jam; hari ke-4 hanya 00:00' },
      { name: 'units', type: 'object', note: 'gelombang m · angin knot · suhu °C · kelembapan %' },
    ],
    warn: 'Waktu UTC. `issued` = siklus 12:00 UTC, `validFrom` = 00:00 UTC hari berikutnya — dokumentasi BMKG menyebut "00 UTC" untuk `issued`, itu keliru.',
  },
  {
    path: '/api/marine/ports',
    group: 'marine',
    title: 'Daftar & pelabuhan terdekat',
    desc: 'Tanpa koordinat: 680 pelabuhan (676 berkoordinat). Dengan koordinat: pelabuhan terdekat + dok penuh (pasut & jarak pandang).',
    query: ['lat?', 'lon?', 'q?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine/ports?lat=-6.1&lon=106.88"',
    sampleRes: `{ "port": { "code": "XJ001", "name": "Pelabuhan Tanjung Priok" },
  "distanceKm": 3 }`,
    fields: [
      { name: 'ports[]', type: 'array', note: 'mode daftar: code, name, region, lat, lon (4 pelabuhan tanpa titik)' },
      { name: 'port.hourly[].tides', type: 'number', note: 'pasut per jam, meter' },
      { name: 'port.hourly[].visibilityKm', type: 'number', note: 'jarak pandang, KILOMETER' },
    ],
  },
  {
    path: '/api/marine/port',
    group: 'marine',
    title: 'Satu pelabuhan (pasut)',
    desc: 'Dok pelabuhan penuh. Satu-satunya sumber pasang surut: tidak ada endpoint pasut terpisah di API maritim BMKG.',
    query: ['code'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine/port?code=XB001"',
    sampleRes: `{ "port": { "code": "XB001", "name": "Pelabuhan Belawan",
  "hourly": [ { "tides": -0.12, "visibilityKm": 7, "waveHeight": 0.1 } ] } }`,
    fields: [
      { name: 'port.hourly[]', type: 'array', note: '24 titik per jam, termasuk `tides`' },
    ],
  },
  {
    path: '/api/marine/geo',
    group: 'marine',
    title: 'Batas wilayah perairan (GeoJSON)',
    desc: 'Koleksi GeoJSON berisi 379 polygon perairan DAN 676 titik pelabuhan.',
    query: [],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine/geo"',
    sampleRes: `{ "type": "FeatureCollection", "features": [
  { "type": "Feature", "geometry": { "type": "Polygon" },
    "properties": { "ID_MAR": "P.J.03", "perairan": { "id": "Teluk Jakarta" } } } ] }`,
    fields: [
      { name: 'features[].geometry.type', type: 'string', note: 'Polygon/MultiPolygon = perairan, Point = pelabuhan' },
      { name: 'features[].properties.ID_MAR', type: 'string', note: 'kode wilayah (cocokkan dengan marine/region)' },
    ],
    warn: 'SATU koleksi memuat dua jenis geometri. Basis lama (`wilayah_perairan.json`) murni 232 polygon — kode lama yang memakai `WP_1`/`WP_IMM` akan salah membaca koleksi ini.',
  },
  {
    path: '/api/marine/warnings',
    group: 'marine',
    title: 'Peringatan gelombang & banjir rob',
    desc: 'Dua produk peringatan yang tidak ada di basis lama: gelombang tinggi per provinsi (tier sedang–ekstrem) dan banjir pesisir (rob) per KECAMATAN, 3 hari.',
    query: [],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine/warnings"',
    sampleRes: `{ "wave": { "regions": [ { "region": "Jawa Tengah",
              "warnings": [ { "tier": "sedang", "areas": [ { "code": "P.M.01", "name": "Perairan Cilacap" } ] } ] } ] },
  "rob": { "days": [ { "date": "2026-12-01", "areas": [ { "districtCode": "330121",
             "district": "Cilacap Selatan", "regency": "Cilacap" } ] } ] } }`,
    fields: [
      { name: 'wave.regions[].warnings[].tier', type: 'string', note: 'sedang | tinggi | sangat_tinggi | ekstrem' },
      { name: 'rob.days[].areas[]', type: 'array', note: 'kode BPS 6 digit per kecamatan' },
    ],
  },
  {
    path: '/api/marine-weather/nearest',
    group: 'marine',
    title: 'Wilayah laut terdekat (basis lama)',
    desc: 'Kode & nama wilayah laut terdekat, plus polygon batasnya. Satu-satunya data maritim yang BELUM pindah ke dataweb.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/marine-weather/nearest?lat=-6.2&lon=106.8"',
    sampleRes: `{ "marine": { "code": "F.09", "name": "Teluk Jakarta", "wilayah": "Stamar Tanjung Priok - Jakarta",
                 "geometry": { "type": "Polygon", "coordinates": […] } } }`,
    fields: [
      { name: 'marine.code', type: 'string', note: 'kode wilayah BASIS LAMA (F.09) — untuk kode baru pakai marine/regions' },
      { name: 'marine.geometry', type: 'object | null', note: 'GeoJSON polygon' },
    ],
    warn: 'Grup `marine-weather` = sumber cuaca.bmkg.go.id, bukan dataweb. Kode wilayahnya tidak bisa dipetakan ke kode baru lewat nama (2 dari 4 kota gagal).',
  },
  {
    path: '/api/geo/region',
    group: 'geo',
    title: 'Wilayah dari koordinat',
    desc: 'Provinsi/kotkab/kecamatan/desa + kode adm1–adm4 untuk satu titik.',
    query: ['lat', 'lon'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/geo/region?lat=-6.2&lon=106.8"',
    sampleRes: `{ "region": { "province": "DKI Jakarta", "city": "Kota Adm. Jakarta Barat",
                "district": "Pal Merah", "village": "Slipi",
                "codes": { "adm1": "31", "adm2": "31.73",
                           "adm3": "31.73.07", "adm4": "31.73.07.1002" },
                "lat": -6.194, "lon": 106.801, "distanceKm": 0 } }`,
    fields: REGION_FIELDS,
  },
  {
    path: '/api/geo/district-weather',
    group: 'geo',
    title: 'Cuaca per kecamatan (DWT)',
    desc: 'Suhu/kelembapan/angin per kecamatan dari file data terbaru. Ini sumber "cuaca kecamatan" di dashboard.',
    query: ['lat?', 'lon?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/geo/district-weather?lat=-6.2&lon=106.8"',
    sampleRes: `{ "file": "apiDF_Darat_2026-11-25_14.json",
  "station": { "province": "…", "wilayah": "…", "district": "…",
               "lat": …, "lon": …,
               "observation": { "humidity": 72, "temp": 30,
                                "conditionCode": "3", "windDirection": "W",
                                "windSpeed": 4.5 },
               "distanceKm": 3 } }`,
    fields: [
      { name: 'province / wilayah / district', type: 'string' },
      { name: 'observation.conditionCode', type: 'string', note: 'kode cuaca BMKG, bukan teks' },
      { name: 'distanceKm', type: 'number', note: 'hanya mode koordinat' },
    ],
    warn: 'Berkas manifest_times.json menjawab HTTP 404. Contoh respons tidak disertakan. Nilai conditionCode tidak diterjemahkan menjadi teks karena penerjemahan merupakan tanggung jawab antarmuka.',
  },
  {
    path: '/api/news',
    group: 'news',
    title: 'Berita & video',
    desc: 'Dua sumber digabung. Salah satu gagal tidak menggagalkan semuanya.',
    query: [],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/news"',
    sampleRes: `{
  "videos": [ { "title": "Prakiraan Cuaca Esok Hari …",
                "url": "https://www.youtube.com/watch?v=…",
                "thumbnail": "https://i.ytimg.com/vi/…/hqdefault.jpg" } ],
  "posts": [],
  "warnings": [ "artikel: HTTP 502" ]
}`,
    fields: [
      { name: 'videos[]', type: 'array', note: 'kanal YouTube resmi BMKG' },
      { name: 'posts[]', type: 'array', note: 'WordPress BMKG; sering kosong' },
      { name: 'warnings[]', type: 'string[]', note: 'sebab bagian yang kosong' },
    ],
    warn: 'WordPress BMKG kerap menjawab HTTP 502. Apabila kosong, field `warnings` memuat sebabnya. Artikel contoh tidak disertakan karena kekosongan berarti tidak ada data.',
  },
  {
    path: '/api/aviation/summary',
    group: 'aviation',
    title: 'Ringkasan bandara',
    desc: 'Satu permintaan upstream untuk seluruh bandara dalam daftar layanan ini (22), bukan semua bandara Indonesia.',
    query: [],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/aviation/summary"',
    sampleRes: `{
  "count": 22, "withData": 22,
  "stations": [
    { "icao": "WIII", "name": "Soekarno-Hatta", "city": "DKI Jakarta",
      "observedAt": "2026-12-02 09:00:00", "category": "VFR",
      "visibilityM": 10000, "windKt": 10, "weather": [],
      "ceilingFt": null, "speciAt": null }
  ],
  "checkedAt": "2026-12-02T09:21:40.393Z",
  "source": "web-aviation.bmkg.go.id"
}`,
    fields: [
      { name: 'count', type: 'integer', note: 'jumlah bandara daftar layanan, bukan nasional' },
      { name: 'withData', type: 'integer', note: 'yang sudah melapor; sisanya tetap tampil kosong' },
      { name: 'stations[].category', type: 'string', note: 'VFR/MVFR/IFR/LIFR — TURUNAN, bukan field BMKG' },
      { name: 'stations[].visibilityM', type: 'integer | null' },
      { name: 'stations[].windKt', type: 'integer | null' },
      { name: 'stations[].speciAt', type: 'string | null', note: 'waktu SPECI terakhir' },
    ],
    warn: '`withData` boleh lebih kecil dari `count`. Bandara yang belum melapor tetap muncul di `stations` dengan nilai kosong — itu bukan kegagalan permintaan.',
  },
  {
    path: '/api/aviation/metar',
    group: 'aviation',
    title: 'METAR / SPECI',
    desc: 'Laporan udara terakhir satu bandara. Stasiun dipilih dari `icao`, atau dari `lat`/`lon` (bandara terdekat).',
    query: ['icao?', 'lat?', 'lon?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/aviation/metar?icao=WIHH"',
    sampleRes: `{
  "station": { "icao": "WIHH", "name": "Halim Perdanakusuma",
               "city": "DKI Jakarta", "fir": "WIIF", "distanceKm": null },
  "withinRange": true,
  "observedAt": "2026-12-02 09:00:00",
  "metar": {
    "type": "METAR",
    "wind": { "dirDeg": 350, "speedKt": 7, "gustKt": null },
    "visibilityM": 10000, "cavok": false,
    "clouds": [ { "cover": "FEW", "baseFt": 2000 } ],
    "tempC": 34, "dewpointC": 22, "qnhHpa": 1009,
    "trend": "NOSIG", "category": "VFR",
    "raw": "METAR WIHH 020900Z 35007KT 9999 FEW020 34/22 Q1009 NOSIG="
  },
  "speci": null,
  "source": "web-aviation.bmkg.go.id"
}`,
    fields: [
      { name: 'station.icao / name / city', type: 'string' },
      { name: 'withinRange', type: 'boolean', note: 'false = tidak ada bandara dalam radius layanan' },
      { name: 'metar', type: 'object | null', note: 'null = stasiun belum melapor' },
      { name: 'metar.wind', type: 'object', note: 'dirDeg, speedKt, gustKt, variable, dirFromDeg, dirToDeg' },
      { name: 'metar.visibilityM', type: 'integer', note: 'meter' },
      { name: 'metar.clouds[].cover / baseFt', type: 'string / integer', note: 'FEW/SCT/BKN/OVC' },
      { name: 'metar.category', type: 'string', note: 'VFR/MVFR/IFR/LIFR — TURUNAN' },
      { name: 'metar.raw', type: 'string', note: 'teks METAR asli' },
      { name: 'speci', type: 'object | null', note: 'bentuk sama dengan metar' },
    ],
    warn: 'Seluruh angka adalah hasil urai teks METAR (`metar.raw`) di server, termasuk `category`. METAR dan SPECI diambil dalam satu permintaan upstream. `metar: null` berarti belum ada laporan, bukan error.',
  },
  {
    path: '/api/aviation/taf',
    group: 'aviation',
    title: 'TAF',
    desc: 'Prakiraan bandara: kondisi dasar + perubahan TEMPO/BECMG/FM yang sudah diurai.',
    query: ['icao?', 'lat?', 'lon?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/aviation/taf?icao=WIHH"',
    sampleRes: `{
  "station": { "icao": "WIHH", "name": "Halim Perdanakusuma", "fir": "WIIF" },
  "issuedAt": "2026-12-02 05:00:00",
  "validFrom": "2026-12-02 06:00:00",
  "validUntil": "2026-12-03 06:00:00",
  "taf": {
    "base": { "wind": { "dirDeg": 350, "speedKt": 10 },
              "visibilityM": 8000,
              "clouds": [ { "cover": "SCT", "baseFt": 1600 } ] },
    "changes": [
      { "kind": "TEMPO", "probability": null,
        "from": "2026-12-02 06:00:00", "to": "2026-12-02 10:00:00",
        "visibilityM": 3000, "weather": [ "TSRA" ],
        "clouds": [ { "cover": "FEW", "baseFt": 1700 } ] }
    ]
  }
}`,
    fields: [
      { name: 'issuedAt / validFrom / validUntil', type: 'string', note: 'WIB, bukan UTC' },
      { name: 'taf.base', type: 'object', note: 'kondisi dasar, bentuk seperti satu perubahan' },
      { name: 'taf.changes[].kind', type: 'string', note: 'TEMPO | BECMG | FM' },
      { name: 'taf.changes[].probability', type: 'string | null', note: 'PROB30 / PROB40' },
      { name: 'taf.changes[].visibilityM / weather[] / clouds[]', type: 'mixed' },
    ],
    warn: 'Teks TAF asli memakai UTC; waktu di sini sudah WIB. `changes` hanya memuat kelompok yang tertulis di TAF — kelompok yang tidak menyebut angin berarti angin mengikuti `taf.base`, bukan berarti angin nol.',
  },
  {
    path: '/api/aviation/sigmet',
    group: 'aviation',
    title: 'SIGMET',
    desc: 'Hanya bulletin yang masih berlaku. Pembatalan (CNL) dan yang kedaluwarsa dibuang.',
    query: ['fir?'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/aviation/sigmet?fir=WIIF"',
    sampleRes: `{
  "count": 6,
  "fir": [ "WAAF" ],
  "bulletins": [
    { "fir": "WAAF", "sequence": "09", "code": "WV",
      "phenomenon": "abu vulkanik", "danger": true,
      "levels": [ "FL150" ],
      "validFrom": "2026-12-02 04:35:00",
      "validUntil": "2026-12-02 10:35:00",
      "text": "WAAF SIGMET 09 VALID 020435/021035 WAAA- …" }
  ],
  "dropped": { "cancelled": 12, "expired": 45, "duplicate": 0 },
  "checkedAt": "2026-12-02T09:21:40.393Z"
}`,
    fields: [
      { name: 'fir[]', type: 'string[]', note: 'FIR yang punya bulletin aktif' },
      { name: 'bulletins[].code', type: 'string', note: 'WV abu vulkanik, TC siklon tropis, dll' },
      { name: 'bulletins[].phenomenon', type: 'string', note: 'sudah diterjemahkan ke Indonesia' },
      { name: 'bulletins[].levels[]', type: 'string[]', note: 'lapisan vertikal, mis. FL150' },
      { name: 'dropped', type: 'object', note: 'jumlah yang dibuang + alasannya' },
      { name: 'bulletins[].text', type: 'string', note: 'teks SIGMET asli, TIDAK diterjemahkan' },
    ],
    warn: '`text` sengaja dibiarkan apa adanya (Inggris + singkatan) karena itu dokumen resmi. Terjemahan hanya ada di `phenomenon`. Kosong berarti tidak ada SIGMET aktif — bukan kegagalan.',
  },
  {
    path: '/api/widget-search',
    group: 'geo',
    title: 'Pencarian desa/kelurahan',
    desc: 'Nama tempat resmi BMKG beserta kode `adm4` dan koordinat — langkah pertama sebelum memanggil endpoint cuaca mana pun.',
    query: ['q'],
    auth: true,
    sample: 'curl -H "Authorization: Bearer $TOKEN" \\\n  "https://DOMAIN/api/widget-search?q=sleman"',
    sampleRes: `{
  "items": [
    { "name": "Sleman", "region": "Sliyeg, Indramayu, Jawa Barat",
      "lat": -6.4906309609, "lon": 108.3319020626,
      "adm4": "32.12.12.2001", "source": "bmkg" },
    { "name": "Sleman Lor", "region": "Sliyeg, Indramayu, Jawa Barat",
      "lat": -6.4644083248, "lon": 108.3282996047,
      "adm4": "32.12.12.2005", "source": "bmkg" }
  ]
}`,
    fields: [
      { name: 'items[].name', type: 'string', note: 'desa/kelurahan; untuk hasil lokal = nama kota' },
      { name: 'items[].region', type: 'string', note: 'kecamatan, kotkab, provinsi' },
      { name: 'items[].lat / lon', type: 'number', note: 'siap dipakai endpoint cuaca' },
      { name: 'items[].adm4', type: 'string | null', note: 'kode wilayah 4 tingkat; null pada hasil daftar kota' },
      { name: 'items[].source', type: 'string', note: 'bmkg = pencarian BMKG, bmkg-cities = daftar kota kita' },
      { name: 'warning', type: 'string', note: 'hanya muncul bila BMKG gagal' },
    ],
    warn: 'Hasil selalu diawali daftar kota yang didukung widget (`source: bmkg-cities`), lalu hasil BMKG, tanpa nama kembar. Kalau BMKG gagal, respons tetap **200** berisi daftar kota + `warning` — jadi jangan pakai status HTTP untuk menyimpulkan "tidak ditemukan".',
  },

];
