// ═══════════════════════════════════════════════════════════════════════════
// Spesifikasi OpenAPI 3.0 untuk /api/* — dihasilkan dari SATU tempat.
//
// GET /v3/api-docs  → JSON ini (publik, tanpa token: dokumentasi harus bisa
//                     dibaca sebelum punya token).
//
// Bentuknya sengaja meniru springdoc (`/v3/api-docs`) supaya tim yang biasa
// membuka Swagger langsung mengenalinya. Isinya bukan hasil generate dari kode
// (tidak memakai decorator), sehingga perubahan endpoint wajib diikuti
// pembaruan berkas ini; `GET /api` dipakai untuk memeriksa keduanya cocok.
//
// Contoh respons diambil dari respons aktual (25 November 2026). Endpoint yang
// jalur suksesnya belum teramati tidak diberi contoh, dan dinyatakan demikian
// pada deskripsinya.
// ═══════════════════════════════════════════════════════════════════════════

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });

/** respons standar yang dipakai semua endpoint */
const ERRORS = {
  400: { description: 'Parameter tidak sah', content: { 'application/json': { schema: ref('Error'), example: { error: 'Parameter tidak sah', code: 'BAD_REQUEST', reason: 'query lat & lon wajib berupa angka (contoh: ?lat=-6.2&lon=106.8)' } } } },
  401: { description: 'Token tidak ada / kedaluwarsa / bukan penerbit sah', content: { 'application/json': { schema: ref('Error'), example: { error: 'Token tidak sah', code: 'UNAUTHORIZED', reason: 'token kedaluwarsa' } } } },
  404: { description: 'Endpoint tidak ada', content: { 'application/json': { schema: ref('Error'), example: { error: 'Endpoint tidak ditemukan', code: 'NOT_FOUND', reason: '/api/weather/tidak-ada' } } } },
  500: { description: 'Kesalahan internal gateway', content: { 'application/json': { schema: ref('Error'), example: { error: 'Kesalahan internal', code: 'INTERNAL', reason: 'detail' } } } },
  502: { description: 'Sumber upstream BMKG tidak merespons dengan benar. Tidak ada data pengganti; respons berisi alasan kegagalan.', content: { 'application/json': { schema: ref('Error'), example: { error: 'BMKG menolak permintaan', code: 'UPSTREAM_ERROR', reason: 'HTTP 500' } } } },
};

const ok = (schemaName, example, description = 'Berhasil') => ({
  description,
  content: { 'application/json': { schema: ref(schemaName), example } },
});

const q = (name, description, example, required = true) => ({
  name, in: 'query', required, description, schema: { type: 'string' }, example,
});

/** /api/weather/current → getWeatherCurrent (nama stabil untuk generator klien) */
function operationId(method, path) {
  const parts = path.split('/').filter((p) => p && p !== 'api').map((p) => p.replace(/[^a-z0-9]+/gi, ' ').trim().split(' ').map((w) => w[0].toUpperCase() + w.slice(1)).join(''));
  return method + (parts.join('') || 'ApiIndex');
}

export function buildOpenApi(origin) {
  const spec = {
    openapi: '3.0.3',
    info: {
      title: 'Service ISDP — API gateway',
      version: '1.0.0',
      description: [
        'Gateway cuaca BMKG dengan **bentuk respons tersendiri**. Lapisan ini memanggil',
        '`cuaca.bmkg.go.id`, `publik.bmkg.go.id`, `api.bmkg.go.id`, `dataweb.bmkg.go.id` (maritim), dan `web-aviation.bmkg.go.id`;',
        'nama dan bentuk field mentahnya sudah diterjemahkan di sini.',
        '',
        '**Satu gerbang autentikasi.** Seluruh endpoint memerlukan `Authorization: Bearer <jwt>` dari Keycloak.',
        'Token diperoleh di sisi server aplikasi, bukan di browser pengunjung karena `client_secret` bersifat rahasia.',
        '',
        '**Tanpa versi pada URL.** Nama dan makna field tidak diubah; apabila diperlukan perubahan,',
        'perubahan dilakukan dengan menambah field baru dan dicatat pada bagian Riwayat di docs/api-contract.md.',
        '',
        '**Lapisan API tidak menyajikan data contoh.** Apabila BMKG gagal, respons yang',
        'dikembalikan adalah `502` beserta `reason` apa adanya. Data contoh hanya digunakan',
        'pada widget dan dashboard, tidak pada API.',
        '',
        'Dua ketentuan yang perlu diperhatikan sebelum menulis kode:',
        '`precipitation` adalah **intensitas 0–100**, bukan peluang hujan; dan',
        '`observation.derived` (`feelLike`, `uvIndex`) bukan angka BMKG, melainkan hasil perhitungan lapisan ini.',
      ].join('\n'),
      contact: { name: 'Tim Service ISDP' },
      license: { name: 'Data BMKG', url: 'https://www.bmkg.go.id/' },
    },
    servers: [
      { url: origin, description: 'Host tempat Anda membuka dokumen ini' },
      { url: 'https://cuaca.rumahaplikasi.com', description: 'Staging' },
    ],
    tags: [
      { name: 'weather', description: 'Cuaca darat: kondisi, prakiraan, peringatan, siklon' },
      { name: 'marine', description: 'Laut: perairan terdekat, pelabuhan, gelombang' },
      { name: 'aviation', description: 'Penerbangan: METAR/SPECI, TAF, dan SIGMET per FIR' },
      { name: 'geo', description: 'Wilayah administratif & stasiun pengamatan' },
      { name: 'news', description: 'Berita & video BMKG' },
      { name: 'meta', description: 'Katalog endpoint' },
    ],
    security: [{ bearerAuth: [] }],

    paths: {
      // ── weather ────────────────────────────────────────────────────────────
      '/api/weather/current': {
        get: {
          tags: ['weather'], summary: 'Kondisi cuaca saat ini',
          description: 'Observasi terakhir BMKG untuk titik terdekat.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('Current', {
              region: { province: 'DKI Jakarta', city: 'Kota Adm. Jakarta Barat', district: 'Pal Merah', village: 'Slipi', codes: { adm1: '31', adm2: '31.73', adm3: '31.73.07', adm4: '31.73.07.1002' }, lat: -6.194, lon: 106.801, distanceKm: 0 },
              observation: { date: '2026-11-25', time: '14:40', temp: 28, precipitation: 0, condition: 'Berawan Tebal', humidity: 81, windSpeed: 4.5, windDirection: 'W', windDirectionDeg: 280, visibility: null, derived: { feelLike: 31, uvIndex: 5 } },
            }),
            ...ERRORS,
          },
        },
      },
      '/api/weather/forecast': {
        get: {
          tags: ['weather'], summary: 'Prakiraan per jam',
          description: '10 hari ke depan, diratakan jadi satu larik `hours` dan diurutkan menurut tanggal+waktu. `hours` kosong berarti BMKG tidak punya prakiraan untuk titik itu.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('Forecast', {
              region: { province: 'DKI Jakarta', city: 'Kota Adm. Jakarta Barat', district: 'Pal Merah', village: 'Slipi', codes: { adm1: '31', adm2: '31.73', adm3: '31.73.07', adm4: '31.73.07.1002' }, lat: -6.194, lon: 106.801, timezone: 'Asia/Jakarta' },
              hours: [
                { date: '2026-11-25', time: '15:00', temp: 30, precipitation: 0, condition: 'Berawan', humidity: 74, windSpeed: 3.7, windDirection: 'NW', windDirectionDeg: 310, visibility: null },
                { date: '2026-11-25', time: '16:00', temp: 29, precipitation: 20, condition: 'Hujan Ringan', humidity: 78, windSpeed: 2.2, windDirection: 'W', windDirectionDeg: 280, visibility: null },
              ],
            }, 'Berhasil (contoh dipotong: aslinya 61 jam)'),
            ...ERRORS,
          },
        },
      },
      '/api/weather/alerts': {
        get: {
          tags: ['weather'], summary: 'Peringatan dini (internal BMKG)',
          description: 'Sering kali kosong, yang berarti tidak ada peringatan, bukan kegagalan permintaan. Untuk peringatan yang umumnya tersedia, gunakan `/api/weather/nowcast`.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: { 200: ok('Alerts', { alerts: [] }, 'Berhasil (tidak ada peringatan)'), ...ERRORS },
        },
      },
      '/api/weather/nowcast': {
        get: {
          tags: ['weather'], summary: 'Nowcast peringatan dini (RSS)',
          description: 'Bersumber dari RSS nowcast BMKG. Field `severity` tidak tersedia pada RSS sehingga dipetakan dari judul dan bersifat perkiraan tingkat. Tanpa parameter `province`, hasil mencakup seluruh Indonesia.',
          parameters: [q('province', 'Nama provinsi, dicocokkan sebagai teks', 'DKI Jakarta', false)],
          responses: {
            200: ok('Nowcast', {
              total: 1,
              alerts: [{ id: 'nowcast-c4f2a1', severity: 'Waspada', title: 'Hujan Lebat disertai Petir di Jakarta', description: 'Hujan lebat disertai petir', region: 'Jakarta', date: '2026-11-25' }],
            }),
            ...ERRORS,
          },
        },
      },
      '/api/weather/weekly-temperature': {
        get: {
          tags: ['weather'], summary: 'Suhu harian & mingguan',
          description: 'Deret suhu 7 hari. `lat` & `lon` **wajib** — tanpa keduanya upstream menjawab HTTP 500, bukan 400.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('WeeklyTemp', { daily: [{ date: '2026-11-25T00:00:00Z', temperature: 26.72541300455698 }, { date: '2026-11-26T00:00:00Z', temperature: 25.602416992187177 }], weekly: [] }, 'Berhasil (contoh dipotong: aslinya 7 hari; weekly kosong)'),
            ...ERRORS,
          },
        },
      },
      '/api/weather/cyclones': {
        get: {
          tags: ['weather'], summary: 'Siklon tropis aktif',
          description: 'Kosong berarti tidak ada siklon aktif. Field `bulletin` berisi URL dokumen BMKG, bukan teks.',
          responses: {
            200: ok('Cyclones', { cyclones: [{ id: '67b446d42719de8e91f91cd3', title: 'TC BIANCA', bulletin: 'https://drive.google.com/file/d/…/view', gale: ['Samudera Hindia selatan Jawa Timur', 'Perairan selatan Banten'] }] }),
            ...ERRORS,
          },
        },
      },
      '/api/weather/amendment': {
        get: {
          tags: ['weather'], summary: 'Amandemen prakiraan',
          description: 'Revisi prakiraan yang dikeluarkan BMKG. Pada penyusunan kontrak ini, seluruh pengujian (5 titik) menghasilkan `items` kosong. Antarmuka pengguna sebaiknya tidak bergantung pada terisinya `items`; struktur item belum teramati.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('Amendment', { region: { province: 'DKI Jakarta', city: 'Kota Adm. Jakarta Barat', district: 'Pal Merah', village: 'Slipi', codes: { adm1: '31', adm2: '31.73', adm3: '31.73.07', adm4: '31.73.07.1002' }, lat: -6.194, lon: 106.801, distanceKm: 0 }, count: 0, items: [] }),
            ...ERRORS,
          },
        },
      },
      '/api/weather/forecast-official': {
        get: {
          tags: ['weather'], summary: 'Prakiraan jalur resmi (cadangan)',
          description: 'Bersumber dari api.bmkg.go.id. Struktur field identik dengan `/api/weather/forecast`. Endpoint ini merupakan jalur cadangan dan sebaiknya dipanggil hanya apabila prakiraan internal tidak tersedia; pemanggilan keduanya secara bersamaan tidak dianjurkan.',
          parameters: [q('adm4', 'Kode wilayah 4 tingkat; ambil dari `/api/geo/region`', '31.73.07.1002')],
          responses: {
            200: ok('Forecast', {
              region: { province: 'DKI Jakarta', city: 'Kota Adm. Jakarta Barat', district: '', village: '', codes: { adm1: '31', adm2: '31.73', adm3: '31.73.07', adm4: '31.73.07.1002' }, lat: -6.194, lon: 106.801, timezone: 'Asia/Jakarta' },
              hours: [{ date: '2026-11-25', time: '15:00', temp: 28, precipitation: 52, condition: 'Hujan Ringan', humidity: 81, windSpeed: 4.5, windDirection: 'W', windDirectionDeg: 280, visibility: null }],
            }, 'Berhasil (contoh dipotong: aslinya 19 jam)'),
            ...ERRORS,
          },
        },
      },

      // ── weather (lanjutan) ────────────────────────────────────────────────
      '/api/weather/sun-times': {
        get: {
          tags: ['weather'], summary: 'Terbit/terbenam & fase bulan',
          description: 'Seluruh waktu menggunakan format 24 jam (HH:MM:SS), berbeda dari upstream yang memakai AM/PM.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('SunTimes', { date: '2026-11-25', timezone: 'Asia/Jakarta', sunrise: '05:26:06', sunset: '17:53:20', firstLight: '04:11:24', lastLight: '19:08:06', moonrise: '18:43:07', moonset: '05:42:14', moonPhase: 'Full Moon', moonIllumination: '99.31' }),
            ...ERRORS,
          },
        },
      },

      // ── marine (dataweb.bmkg.go.id/maritim/fisp) ──────────────────────────
      '/api/marine/regions': {
        get: {
          tags: ['marine'], summary: 'Daftar & pencarian wilayah perairan',
          description: 'Tanpa parameter: 379 wilayah. Dengan `lat`/`lon`: wilayah yang memuat titik itu, atau terdekat bila titik ada di darat. Kode wilayah BERUBAH dari basis lama (dulu `F.09`, sekarang `P.J.03`).',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2', false), q('lon', 'Garis bujur WGS84', '106.8', false), q('q', 'Pencarian nama/kode (di klien)', 'teluk', false)],
          responses: {
            200: ok('MarineRegions', { region: { code: 'P.J.03', name: 'Teluk Jakarta', exact: false } }),
            ...ERRORS,
          },
        },
      },
      '/api/marine/region': {
        get: {
          tags: ['marine'], summary: 'Prakiraan satu wilayah perairan (per jam)',
          description: '`hourly` = 24 titik per jam hari ini; `threeHourly` = 17 titik per 3 jam (hari ke-4 hanya 00:00). Waktu UTC. `issued` = siklus 12:00 UTC, `validFrom` = 00:00 UTC hari berikutnya.',
          parameters: [q('code', 'Kode wilayah dari marine/regions', 'M.01')],
          responses: {
            200: ok('MarineRegion', { region: { code: 'M.01', name: 'Selat Malaka bagian utara', issued: '2026-11-28T12:00:00Z', hourly: [{ time: '2026-11-29T00:00:00Z', weather: 'Hujan Ringan', temp: 28, humidity: 82, windFrom: 'Timur', windSpeed: 6, windGust: 14, waveCat: 'Rendah', waveHeight: 1.2, currentTo: 'Barat Daya', currentSpeed: 0.95 }] } }),
            ...ERRORS,
          },
        },
      },
      '/api/marine/ports': {
        get: {
          tags: ['marine'], summary: 'Daftar & pelabuhan terdekat',
          description: 'Tanpa `lat`/`lon`: 680 pelabuhan (676 berkoordinat). Dengan `lat`/`lon`: pelabuhan terdekat + dok penuh, termasuk `tides` (pasut, meter) dan `visibilityKm` (KILOMETER).',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.1', false), q('lon', 'Garis bujur WGS84', '106.88', false), q('q', 'Pencarian nama/kode (di klien)', 'belawan', false)],
          responses: {
            200: ok('Ports', { port: { code: 'XJ001', name: 'Pelabuhan Tanjung Priok' }, distanceKm: 3 }),
            ...ERRORS,
          },
        },
      },
      '/api/marine/port': {
        get: {
          tags: ['marine'], summary: 'Satu pelabuhan (pasut)',
          description: 'Satu-satunya sumber pasang surut: tidak ada endpoint pasut terpisah di API maritim BMKG. `tides` tersedia per jam.',
          parameters: [q('code', 'Kode pelabuhan dari marine/ports', 'XB001')],
          responses: {
            200: ok('PortDoc', { port: { code: 'XB001', name: 'Pelabuhan Belawan', hourly: [{ tides: -0.12, visibilityKm: 7, waveHeight: 0.1 }] } }),
            ...ERRORS,
          },
        },
      },
      '/api/marine/geo': {
        get: {
          tags: ['marine'], summary: 'Batas wilayah perairan (GeoJSON)',
          description: 'SATU koleksi berisi 379 polygon perairan DAN 676 titik pelabuhan — filter per `geometry.type`. Basis lama murni polygon dan memakai properti `WP_1`/`WP_IMM`; properti sekarang `ID_MAR` + `perairan.id`.',
          responses: { 200: ok('MarineGeo', { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { ID_MAR: 'P.J.03', perairan: { id: 'Teluk Jakarta' } } }] }), ...ERRORS },
        },
      },
      '/api/marine/warnings': {
        get: {
          tags: ['marine'], summary: 'Peringatan gelombang & banjir rob',
          description: 'Dua produk yang tidak ada di basis lama: gelombang tinggi per provinsi (tier `sedang`–`ekstrem`) dan banjir pesisir (rob) per KECAMATAN (kode BPS 6 digit), 3 hari.',
          responses: {
            200: ok('MarineWarnings', { wave: { regions: [{ region: 'Jawa Tengah', warnings: [{ tier: 'sedang', areas: [{ code: 'P.M.01', name: 'Perairan Cilacap' }] }] }] }, rob: { days: [{ date: '2026-12-01', areas: [{ districtCode: '330121', district: 'Cilacap Selatan', regency: 'Cilacap' }] }] } }),
            ...ERRORS,
          },
        },
      },
      '/api/marine-weather/nearest': {
        get: {
          tags: ['marine'], summary: 'Wilayah laut terdekat (basis lama)',
          description: 'Satu-satunya data maritim yang belum pindah ke dataweb (`cuaca.bmkg.go.id`). Kode wilayahnya kode LAMA (`F.09`) dan tidak bisa dipetakan ke kode baru lewat nama — untuk kode baru gunakan `/api/marine/regions?lat&lon`.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('MarineNearest', { marine: { code: 'F.09', name: 'Teluk Jakarta', wilayah: 'Stamar Tanjung Priok - Jakarta', geometry: { type: 'Polygon', coordinates: [[[106.684, -6.015], [106.684, -5.91], [107.034, -5.91]]] } } }, 'Berhasil (geometry dipotong)'),
            ...ERRORS,
          },
        },
      },

      // ── aviation (web-aviation.bmkg.go.id) ────────────────────────────────
      '/api/aviation/summary': {
        get: {
          tags: ['aviation'], summary: 'Ringkasan 22 bandara daftar kami',
          description: 'Satu permintaan upstream (multi-ICAO) untuk seluruh bandara dalam daftar layanan ini, bukan untuk semua bandara Indonesia. `withData` boleh lebih kecil dari `count` — bandara yang belum melapor tetap muncul dengan nilai kosong.',
          responses: {
            200: ok('AviationSummary', {
              count: 22,
              withData: 22,
              stations: [{
                icao: 'WIII', name: 'Soekarno-Hatta', city: 'DKI Jakarta', lat: -6.1256, lon: 106.6559,
                observedAt: '2026-12-02 09:00:00', category: 'VFR', visibilityM: 10000, windKt: 10,
                weather: [], ceilingFt: null, speciAt: null,
              }],
              checkedAt: '2026-12-02T09:21:40.393Z',
              source: 'web-aviation.bmkg.go.id',
            }, 'Berhasil (contoh dipotong: aslinya 22 bandara)'),
            ...ERRORS,
          },
        },
      },
      '/api/aviation/metar': {
        get: {
          tags: ['aviation'], summary: 'METAR/SPECI terakhir satu bandara',
          description: 'Stasiun dipilih dari `icao` **atau** dari `lat`/`lon` (bandara terdekat). METAR dan SPECI diambil dalam satu permintaan upstream. Seluruh angka adalah hasil urai teks METAR (`metar.raw`), bukan field terpisah dari BMKG; `metar.category` (VFR/MVFR/IFR/LIFR) juga turunan kami. `metar: null` berarti stasiun belum melapor, bukan error.',
          parameters: [
            q('icao', 'Kode ICAO 4 huruf; pilih ini ATAU lat+lon', 'WIHH', false),
            q('lat', 'Garis lintang WGS84 (bandara terdekat)', '-6.2', false),
            q('lon', 'Garis bujur WGS84 (bandara terdekat)', '106.8', false),
          ],
          responses: {
            200: ok('Metar', {
              station: { icao: 'WIHH', name: 'Halim Perdanakusuma', city: 'DKI Jakarta', lat: -6.2697, lon: 106.8886, fir: 'WIIF', distanceKm: null },
              withinRange: true,
              observedAt: '2026-12-02 09:00:00',
              metar: {
                type: 'METAR', station: 'WIHH', corrected: false, dayHourMin: '020900',
                wind: { dirDeg: 350, speedKt: 7, gustKt: null, variable: false, dirFromDeg: null, dirToDeg: null },
                visibilityM: 10000, visibilityOrMore: true, cavok: false,
                weather: [], recentWeather: [],
                clouds: [{ cover: 'FEW', baseFt: 2000 }],
                tempC: 34, dewpointC: 22, qnhHpa: 1009, trend: 'NOSIG', ceilingFt: null, category: 'VFR',
                raw: 'METAR WIHH 020900Z 35007KT 9999 FEW020 34/22 Q1009 NOSIG=',
              },
              speci: null,
              source: 'web-aviation.bmkg.go.id',
            }),
            400: { description: 'Parameter tidak sah atau stasiun tidak terdaftar', content: { 'application/json': { schema: ref('Error'), example: { error: 'Kode ICAO tidak sah', code: 'BAD_REQUEST', reason: 'icao harus 4 huruf, contoh ?icao=WIHH' } } } },
            ...ERRORS,
          },
        },
      },
      '/api/aviation/taf': {
        get: {
          tags: ['aviation'], summary: 'TAF satu bandara',
          description: '`taf.base` adalah kondisi dasar; `taf.changes` berisi TEMPO/BECMG/FM beserta PROB30/PROB40 dan sudah diurai. Waktu dalam WIB (bukan UTC seperti teks TAF aslinya).',
          parameters: [
            q('icao', 'Kode ICAO 4 huruf; pilih ini ATAU lat+lon', 'WIHH', false),
            q('lat', 'Garis lintang WGS84 (bandara terdekat)', '-6.2', false),
            q('lon', 'Garis bujur WGS84 (bandara terdekat)', '106.8', false),
          ],
          responses: {
            200: ok('Taf', {
              station: { icao: 'WIHH', name: 'Halim Perdanakusuma', city: 'DKI Jakarta', lat: -6.2697, lon: 106.8886, fir: 'WIIF', distanceKm: null },
              withinRange: true,
              issuedAt: '2026-12-02 05:00:00', validFrom: '2026-12-02 06:00:00', validUntil: '2026-12-03 06:00:00',
              taf: {
                station: 'WIHH', issuedDayHourMin: '020500',
                base: { wind: { dirDeg: 350, speedKt: 10, gustKt: null }, visibilityM: 8000, visibilityOrMore: false, cavok: false, weather: [], clouds: [{ cover: 'SCT', baseFt: 1600 }], ceilingFt: null },
                changes: [{ kind: 'TEMPO', probability: null, from: '2026-12-02 06:00:00', to: '2026-12-02 10:00:00', wind: null, visibilityM: 3000, visibilityOrMore: false, weather: ['TSRA'], clouds: [{ cover: 'FEW', baseFt: 1700 }], ceilingFt: null }],
              },
              source: 'web-aviation.bmkg.go.id',
            }, 'Berhasil (contoh dipotong: changes aslinya lebih dari satu)'),
            ...ERRORS,
          },
        },
      },
      '/api/aviation/sigmet': {
        get: {
          tags: ['aviation'], summary: 'SIGMET yang berlaku sekarang',
          description: 'Hanya bulletin yang masih berlaku: pembatalan (CNL) dan yang sudah kedaluwarsa dibuang, jumlahnya dilaporkan di `dropped`. Tanpa `fir`, hasil mencakup semua FIR yang dipantau. `text` adalah teks SIGMET asli, tidak diterjemahkan.',
          parameters: [q('fir', 'Kode FIR, mis. WIIF', 'WIIF', false)],
          responses: {
            200: ok('Sigmet', {
              count: 6,
              fir: ['WAAF'],
              bulletins: [{
                fir: 'WAAF', sequence: '09', code: 'WV', phenomenon: 'abu vulkanik', danger: true,
                levels: ['FL150'], validFrom: '2026-12-02 04:35:00', validUntil: '2026-12-02 10:35:00',
                text: 'WAAF SIGMET 09 VALID 020435/021035 WAAA- WAAF UJUNG PANDANG FIR VA ERUPTION MT SEMERU …',
              }],
              dropped: { cancelled: 12, expired: 45, duplicate: 0 },
              checkedAt: '2026-12-02T09:21:40.393Z',
              source: 'web-aviation.bmkg.go.id',
            }, 'Berhasil (contoh dipotong: aslinya 6 bulletin)'),
            ...ERRORS,
          },
        },
      },

      // ── geo ────────────────────────────────────────────────────────────────
      '/api/regions/highlights': {
        get: {
          tags: ['geo'], summary: 'Kota besar (10) dari layanan wilayah',
          description: 'Daftar tetap 10 kota besar beserta koordinat. Dipakai kartu "Kota-Kota Besar". Sumbernya layanan wilayah BE, bukan API cuaca BMKG.',
          responses: {
            200: ok('RegionHighlights', { regions: [{ name: 'Jakarta', provinceCode: '31', regencyCode: '31.71', latitude: -6.177978, longitude: 106.837805 }] }),
            ...ERRORS,
          },
        },
      },
      '/api/venues/nearby': {
        get: {
          tags: ['geo'], summary: 'Tempat/venue di sekitar koordinat',
          description: 'Daftar tempat dari layanan BE. Koordinat BE dikirim [lon, lat] dan sudah dibalik di sini. Jarak dihitung dari titik pencarian. Foto memakai URL absolut dari BE (images[].url), bukan disusun di sisi kita.',
          parameters: [q('lat', 'Garis lintang', '-7.7956'), q('lon', 'Garis bujur', '110.3695'), q('radius', 'Radius meter (500-50000)', '5000'), q('limit', 'Jumlah maksimum (1-30)', '10')],
          responses: {
            200: ok('VenuesNearby', { venues: [{ id: '01a0f69b-...', name: 'Yogyakarta', address: 'Yogyakarta, Kota Yogyakarta', lat: -7.801367, lng: 110.364757, activities: ['YOGA', 'FOTOGRAFI ALAM'], images: ['https://assets.<host>/bmkg/venues/.../x.jpg'], distanceKm: 0.8 }], count: 1 }),
            ...ERRORS,
          },
        },
      },
      '/api/geo/region': {
        get: {
          tags: ['geo'], summary: 'Wilayah administratif dari koordinat',
          description: 'Dipakai untuk alamat ("Slipi, Kec. Pal Merah, …") dan untuk mengambil `codes.adm4` yang dibutuhkan endpoint lain.',
          parameters: [q('lat', 'Garis lintang WGS84', '-6.2'), q('lon', 'Garis bujur WGS84', '106.8')],
          responses: {
            200: ok('RegionEnvelope', { region: { province: 'DKI Jakarta', city: 'Kota Adm. Jakarta Barat', district: 'Pal Merah', village: 'Slipi', codes: { adm1: '31', adm2: '31.73', adm3: '31.73.07', adm4: '31.73.07.1002' }, lat: -6.194, lon: 106.801, distanceKm: 0 } }),
            ...ERRORS,
          },
        },
      },
      '/api/geo/district-weather': {
        get: {
          tags: ['geo'], summary: 'Stasiun pengamatan kecamatan / kereta',
          description: 'Tanpa `lat`/`lon`: semua stasiun terbaru. Dengan `lat`/`lon`: stasiun terdekat saja. **Contoh tidak disertakan**: manifest DWT menjawab HTTP 404 saat dokumen ini disusun.',
          parameters: [
            q('lat', 'Garis lintang WGS84', '-6.2', false),
            q('lon', 'Garis bujur WGS84', '106.8', false),
            { name: 'kind', in: 'query', required: false, description: 'Jenis stasiun', schema: { type: 'string', enum: ['darat', 'kereta'], default: 'darat' }, example: 'darat' },
          ],
          responses: { 200: ok('DistrictWeather', undefined, 'Berhasil'), ...ERRORS },
        },
      },

      // ── news ───────────────────────────────────────────────────────────────
      '/api/news': {
        get: {
          tags: ['news'], summary: 'Video & artikel BMKG',
          description: 'Satu permintaan untuk dua sumber data. `warnings` mencatat kegagalan sebagian: apabila artikel gagal diambil, `posts` kosong dan `warnings` memuat sebabnya, sementara status respons tetap 200 karena sebagian data tersedia.',
          responses: {
            200: ok('News', {
              videos: [{ title: 'Prakiraan Cuaca Esok Hari - Edisi khusus wilayah Maluku Utara', url: 'https://www.youtube.com/watch?v=MjRMG2UATuU', thumbnail: 'https://i.ytimg.com/vi/MjRMG2UATuU/hqdefault.jpg' }],
              posts: [{ id: 23117, date: '2026-11-25', category: 'Berita', title: 'Peringatan Dini Cuaca', summary: 'Wilayah yang berpotensi hujan lebat…', imageUrl: 'https://cuaca.bmkg.go.id/blog/wp-content/uploads/…jpg', link: 'https://cuaca.bmkg.go.id/blog/…' }],
              warnings: [],
            }),
            ...ERRORS,
          },
        },
      },

      // ── geo (lanjutan) ─────────────────────────────────────────────────────
      '/api/widget-search': {
        get: {
          tags: ['geo'], summary: 'Pencarian desa/kelurahan',
          description: 'Pencarian nama tempat resmi BMKG, lengkap dengan kode `adm4` dan koordinat — inilah yang dibutuhkan sebelum memanggil endpoint cuaca mana pun. Hasil selalu diawali daftar kota yang didukung widget (`source: bmkg-cities`), lalu hasil BMKG (`source: bmkg`). Nama yang sudah ada di daftar kota tidak diulang. Jika BMKG gagal, respons tetap 200 berisi daftar kota + field `warning` — pencarian tidak boleh mati total.',
          parameters: [q('q', 'Kata kunci, minimal 2 karakter (desa, kecamatan, atau kota)', 'sleman')],
          responses: {
            200: ok('WidgetSearch', {
              items: [
                { name: 'Sleman', region: 'Sliyeg, Indramayu, Jawa Barat', lat: -6.4906309609, lon: 108.3319020626, adm4: '32.12.12.2001', source: 'bmkg' },
                { name: 'Sleman Lor', region: 'Sliyeg, Indramayu, Jawa Barat', lat: -6.4644083248, lon: 108.2996047, adm4: '32.12.12.2005', source: 'bmkg' },
              ],
              warning: 'pencarian BMKG gagal: …',
            }, 'Berhasil (contoh dipotong: aslinya 9 hasil; `warning` hanya muncul saat BMKG gagal)'),
            ...ERRORS,
          },
        },
      },

      '/api': {
        get: {
          tags: ['meta'], summary: 'Katalog endpoint (tanpa auth)',
          description: 'Daftar endpoint yang dapat dibaca mesin. Berguna untuk memeriksa kesesuaian dokumen dengan kondisi server.',
          security: [],
          responses: {
            200: {
              description: 'Berhasil',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' }, note: { type: 'string' },
                      errors: { type: 'object', additionalProperties: { type: 'integer' } },
                      endpoints: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, query: { type: 'array', items: { type: 'string' } }, returns: { type: 'string' }, live: { type: 'boolean', description: 'false = upstream sedang mati saat katalog dibuat' }, note: { type: 'string' } } } },
                    },
                  },
                },
              },
            },
            ...ERRORS,
          },
        },
      },
    },

    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token Keycloak. Perolehannya dilakukan di sisi server aplikasi, bukan di browser.' },
      },
      schemas: {
        Error: {
          type: 'object',
          description: 'Bentuk error tunggal untuk semua endpoint.',
          properties: {
            error: { type: 'string', description: 'Pesan kesalahan yang dapat dibaca langsung' },
            code: { type: 'string', enum: ['UNAUTHORIZED', 'BAD_REQUEST', 'UPSTREAM_ERROR', 'NOT_FOUND', 'INTERNAL'] },
            reason: { type: 'string', description: 'Sebab teknis apa adanya (mis. "HTTP 503" dari BMKG)' },
          },
          required: ['error', 'code'],
        },
        RegionEnvelope: {
          type: 'object',
          properties: { region: ref('Region') },
          required: ['region'],
        },
        Region: {
          type: 'object',
          description: 'Wilayah administratif hasil pencocokan koordinat oleh BMKG. `lat`/`lon` di sini adalah titik yang dipakai BMKG, bukan persis koordinat yang Anda kirim.',
          properties: {
            province: { type: 'string', example: 'DKI Jakarta' },
            city: { type: 'string', description: 'kotkab', example: 'Kota Adm. Jakarta Barat' },
            district: { type: 'string', description: 'kecamatan', example: 'Pal Merah' },
            village: { type: 'string', description: 'desa/kelurahan', example: 'Slipi' },
            codes: { type: 'object', properties: { adm1: { type: 'string' }, adm2: { type: 'string' }, adm3: { type: 'string' }, adm4: { type: 'string', description: 'dipakai API BMKG lain' } } },
            lat: { type: 'number' }, lon: { type: 'number' },
            timezone: { type: 'string', nullable: true },
            distanceKm: { type: 'number', description: 'jarak titik permintaan ke titik BMKG' },
          },
        },
        Hour: {
          type: 'object',
          properties: {
            date: { type: 'string', description: 'YYYY-MM-DD, waktu lokal', example: '2026-11-25' },
            time: { type: 'string', description: 'HH:MM waktu lokal (WIB/WITA/WIT sesuai wilayah)', example: '15:00' },
            temp: { type: 'integer', description: 'suhu °C, dibulatkan' },
            precipitation: { type: 'integer', minimum: 0, maximum: 100, description: '**Intensitas** 0–100, bukan peluang hujan. Diturunkan dari curah hujan mm (5 mm ≈ 100).' },
            condition: { type: 'string', description: 'teks Indonesia dari BMKG' },
            humidity: { type: 'number', description: '%' },
            windSpeed: { type: 'number', description: 'km/jam' },
            windDirection: { type: 'string', description: 'arah mata angin, mis. "W"' },
            windDirectionDeg: { type: 'integer' },
            visibility: { type: 'number', nullable: true, description: 'km. **null berarti tidak ada data**, bukan jarak pandang nol.' },
          },
        },
        Forecast: {
          type: 'object',
          properties: { region: ref('Region'), hours: { type: 'array', items: ref('Hour'), description: 'diratakan dari cuaca[][] dan diurutkan' } },
          required: ['region', 'hours'],
        },
        Current: {
          type: 'object',
          properties: {
            region: ref('Region'),
            observation: {
              allOf: [
                ref('Hour'),
                {
                  type: 'object',
                  properties: {
                    derived: {
                      type: 'object',
                      description: 'Nilai perhitungan lapisan ini, bukan data BMKG. Tidak untuk ditampilkan sebagai angka resmi.',
                      properties: {
                        feelLike: { type: 'integer', description: 'suhu terasa °C — aproksimasi heat index kasar' },
                        uvIndex: { type: 'integer', description: 'estimasi dari tutupan awan saja; tidak memperhitungkan jam maupun lintang' },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
        Alerts: { type: 'object', properties: { alerts: { type: 'array', items: { type: 'object', properties: { day: { type: 'string', enum: ['today', 'tomorrow'] }, severity: { type: 'string', enum: ['Awas', 'Siaga', 'Waspada'] }, description: { type: 'string' } } } } } },
        Nowcast: {
          type: 'object',
          properties: {
            total: { type: 'integer', description: 'jumlah setelah disaring provinsi' },
            alerts: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, severity: { type: 'string', enum: ['Awas', 'Siaga', 'Waspada'], description: 'hasil pemetaan dari judul, bukan field resmi' }, title: { type: 'string' }, description: { type: 'string' }, region: { type: 'string' }, date: { type: 'string' } } } },
          },
        },
        WeeklyTemp: {
          type: 'object',
          properties: {
            daily: { type: 'array', items: { type: 'object', properties: { date: { type: 'string', description: 'timestamp ISO apa adanya dari BMKG', example: '2026-11-25T00:00:00Z' }, temperature: { type: 'number', description: '°C, tidak dibulatkan' } } } },
            weekly: { type: 'array', description: 'terbukti selalu kosong saat kontrak ini disusun', items: { type: 'object', properties: { date: { type: 'string' }, temperature: { type: 'number' } } } },
          },
        },
        Cyclones: { type: 'object', properties: { cyclones: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', nullable: true }, title: { type: 'string', nullable: true }, bulletin: { type: 'string', nullable: true, description: 'URL dokumen BMKG, bukan teks' }, gale: { type: 'array', items: { type: 'string' }, description: 'wilayah terdampak' } } } } } },
        Amendment: {
          type: 'object',
          properties: {
            region: ref('Region'),
            count: { type: 'integer', description: 'jumlah revisi; 0 = tidak ada perubahan, bukan error' },
            items: { type: 'array', items: { type: 'object' }, description: 'Diteruskan apa adanya dari BMKG. Struktur item belum teramati dalam keadaan terisi.' },
          },
        },
        SunTimes: {
          type: 'object',
          properties: {
            date: { type: 'string' }, timezone: { type: 'string' },
            sunrise: { type: 'string', description: 'HH:MM:SS 24 jam' }, sunset: { type: 'string' },
            firstLight: { type: 'string', nullable: true }, lastLight: { type: 'string', nullable: true },
            moonrise: { type: 'string', nullable: true }, moonset: { type: 'string', nullable: true },
            moonPhase: { type: 'string', nullable: true }, moonIllumination: { type: 'string', nullable: true, description: 'persen, dikirim sebagai teks seperti dari BMKG' },
          },
        },
        GeoJsonGeometry: { type: 'object', description: 'Polygon GeoJSON apa adanya', properties: { type: { type: 'string' }, coordinates: { type: 'array', items: {} } } },
        MarineRegions: { type: 'object', properties: { region: { type: 'object', nullable: true, properties: { code: { type: 'string', example: 'P.J.03' }, name: { type: 'string', example: 'Teluk Jakarta' }, exact: { type: 'boolean' } } }, count: { type: 'integer', example: 379 }, regions: { type: 'array', items: { type: 'object' } } } },
        MarineRegion: { type: 'object', properties: { region: { type: 'object', properties: { code: { type: 'string', example: 'M.01' }, name: { type: 'string' }, issued: { type: 'string' }, hourly: { type: 'array', items: { type: 'object' } }, threeHourly: { type: 'array', items: { type: 'object' } } } } } },
        PortDoc: { type: 'object', properties: { port: { type: 'object' } } },
        MarineGeo: { type: 'object', properties: { type: { type: 'string', example: 'FeatureCollection' }, features: { type: 'array', items: { type: 'object' } } } },
        MarineWarnings: { type: 'object', properties: { wave: { type: 'object' }, rob: { type: 'object' } } },
        MarineNearest: { type: 'object', properties: { marine: { type: 'object', properties: { code: { type: 'string', example: 'F.09' }, name: { type: 'string', example: 'Teluk Jakarta' }, wilayah: { type: 'string' }, geometry: { $ref: '#/components/schemas/GeoJsonGeometry' } } } } },
        DistrictWeather: {
          type: 'object',
          properties: {
            file: { type: 'string', description: 'nama berkas snapshot BMKG' },
            stations: { type: 'array', description: 'mode semua stasiun', items: ref('Station') },
            station: { $ref: '#/components/schemas/Station' },
            distanceKm: { type: 'number' },
          },
        },
        Station: {
          type: 'object',
          properties: {
            province: { type: 'string' }, wilayah: { type: 'string' }, district: { type: 'string' },
            lat: { type: 'number' }, lon: { type: 'number' },
            observation: { type: 'object', properties: { humidity: { type: 'number' }, temp: { type: 'number' }, conditionCode: { type: 'string' }, windDirection: { type: 'string' }, windSpeed: { type: 'number' } } },
          },
        },
        AviationSummary: {
          type: 'object',
          properties: {
            count: { type: 'integer', description: 'jumlah bandara dalam daftar layanan ini (bukan seluruh Indonesia)' },
            withData: { type: 'integer', description: 'bandara yang sudah melapor' },
            stations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  icao: { type: 'string' }, name: { type: 'string' }, city: { type: 'string' },
                  lat: { type: 'number' }, lon: { type: 'number' },
                  observedAt: { type: 'string', nullable: true },
                  category: { type: 'string', nullable: true, description: 'VFR/MVFR/IFR/LIFR — turunan kami dari visibilitas & ceiling' },
                  visibilityM: { type: 'integer', nullable: true },
                  windKt: { type: 'integer', nullable: true },
                  weather: { type: 'array', items: { type: 'string' } },
                  ceilingFt: { type: 'integer', nullable: true },
                  speciAt: { type: 'string', nullable: true, description: 'waktu SPECI terakhir, bila ada' },
                },
              },
            },
            checkedAt: { type: 'string' },
            source: { type: 'string' },
          },
        },
        Metar: {
          type: 'object',
          properties: {
            station: { type: 'object', properties: { icao: { type: 'string' }, name: { type: 'string' }, city: { type: 'string' }, lat: { type: 'number' }, lon: { type: 'number' }, fir: { type: 'string' }, distanceKm: { type: 'number', nullable: true } } },
            withinRange: { type: 'boolean', description: 'false = tidak ada bandara dalam radius layanan; metar null' },
            observedAt: { type: 'string', nullable: true },
            metar: {
              type: 'object', nullable: true,
              description: 'null = stasiun belum melapor (bukan kegagalan permintaan)',
              properties: {
                type: { type: 'string', description: 'METAR atau SPECI' },
                wind: { type: 'object', properties: { dirDeg: { type: 'integer' }, speedKt: { type: 'integer' }, gustKt: { type: 'integer', nullable: true }, variable: { type: 'boolean' }, dirFromDeg: { type: 'integer', nullable: true }, dirToDeg: { type: 'integer', nullable: true } } },
                visibilityM: { type: 'integer' }, visibilityOrMore: { type: 'boolean' }, cavok: { type: 'boolean' },
                weather: { type: 'array', items: { type: 'string' } }, recentWeather: { type: 'array', items: { type: 'string' } },
                clouds: { type: 'array', items: { type: 'object', properties: { cover: { type: 'string' }, baseFt: { type: 'integer', nullable: true } } } },
                tempC: { type: 'integer' }, dewpointC: { type: 'integer' }, qnhHpa: { type: 'integer' },
                trend: { type: 'string', nullable: true }, ceilingFt: { type: 'integer', nullable: true },
                category: { type: 'string', description: 'turunan kami, bukan field BMKG' },
                raw: { type: 'string', description: 'teks METAR asli' },
              },
            },
            speci: { type: 'object', nullable: true, description: 'bentuk sama dengan metar, bila ada laporan khusus' },
            source: { type: 'string' },
          },
        },
        Taf: {
          type: 'object',
          properties: {
            station: { type: 'object', properties: { icao: { type: 'string' }, name: { type: 'string' }, city: { type: 'string' }, lat: { type: 'number' }, lon: { type: 'number' }, fir: { type: 'string' }, distanceKm: { type: 'number', nullable: true } } },
            issuedAt: { type: 'string' }, validFrom: { type: 'string' }, validUntil: { type: 'string' },
            taf: {
              type: 'object', nullable: true,
              properties: {
                station: { type: 'string' },
                base: { type: 'object', description: 'kondisi dasar (bentuk seperti satu potongan changes)' },
                changes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      kind: { type: 'string', enum: ['TEMPO', 'BECMG', 'FM'] },
                      probability: { type: 'string', nullable: true, description: 'PROB30 / PROB40' },
                      from: { type: 'string' }, to: { type: 'string' },
                      wind: { type: 'object', nullable: true },
                      visibilityM: { type: 'integer', nullable: true }, visibilityOrMore: { type: 'boolean' },
                      weather: { type: 'array', items: { type: 'string' } },
                      clouds: { type: 'array', items: { type: 'object' } },
                      ceilingFt: { type: 'integer', nullable: true },
                    },
                  },
                },
              },
            },
            source: { type: 'string' },
          },
        },
        Sigmet: {
          type: 'object',
          properties: {
            count: { type: 'integer' },
            fir: { type: 'array', items: { type: 'string' } },
            bulletins: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  fir: { type: 'string' }, sequence: { type: 'string' },
                  code: { type: 'string', description: 'WV = abu vulkanik, TC = siklon tropis, dll' },
                  phenomenon: { type: 'string' }, danger: { type: 'boolean' },
                  levels: { type: 'array', items: { type: 'string' } },
                  validFrom: { type: 'string' }, validUntil: { type: 'string' },
                  text: { type: 'string', description: 'teks SIGMET asli, tidak diterjemahkan' },
                },
              },
            },
            dropped: { type: 'object', properties: { cancelled: { type: 'integer' }, expired: { type: 'integer' }, duplicate: { type: 'integer' } } },
            checkedAt: { type: 'string' },
            source: { type: 'string' },
          },
        },
        Ports: {
          type: 'object',
          description: 'Dengan `lat`/`lon`: satu pelabuhan terdekat (`port` + `distanceKm`). Tanpa koordinat: daftar `ports[]` + `count`.',
          properties: {
            count: { type: 'integer' },
            ports: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  code: { type: 'string', example: 'XJ001' },
                  name: { type: 'string', example: 'Pelabuhan Tanjung Priok' },
                  lat: { type: 'number' }, lon: { type: 'number' },
                  wilayah: { type: 'string', description: 'nama wilayah perairan' },
                },
              },
            },
            port: { type: 'object', description: 'bentuk sama dengan item `ports[]`' },
            distanceKm: { type: 'number', description: 'jarak dari titik pencarian' },
          },
        },
        RegionHighlights: {
          type: 'object',
          properties: {
            regions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', example: 'Jakarta' },
                  provinceCode: { type: 'string', example: '31' },
                  regencyCode: { type: 'string', example: '31.71' },
                  latitude: { type: 'number' }, longitude: { type: 'number' },
                },
              },
            },
          },
        },
        VenuesNearby: {
          type: 'object',
          properties: {
            count: { type: 'integer' },
            venues: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  address: { type: 'string' },
                  lat: { type: 'number', description: 'sudah dibalik dari [lon, lat] milik BE' },
                  lng: { type: 'number' },
                  activities: { type: 'array', items: { type: 'string' }, description: 'nama kategori aktivitas dari BE' },
                  images: { type: 'array', items: { type: 'string' }, description: 'URL absolut; boleh kosong — UI wajib punya gambar cadangan' },
                  distanceKm: { type: 'number', description: 'dihitung gateway, bukan field BE' },
                },
              },
            },
          },
        },
        WidgetSearch: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', description: 'nama desa/kelurahan; untuk hasil lokal = nama kota' },
                  region: { type: 'string', description: 'kecamatan, kotkab, provinsi' },
                  lat: { type: 'number' }, lon: { type: 'number' },
                  adm4: { type: 'string', nullable: true, description: 'kode wilayah 4 tingkat; null untuk hasil daftar kota lokal' },
                  source: { type: 'string', enum: ['bmkg', 'bmkg-cities'], description: 'bmkg = hasil pencarian BMKG; bmkg-cities = daftar kota kita (fallback)' },
                },
              },
            },
            warning: { type: 'string', description: 'hanya ada bila pencarian BMKG gagal; hasil lokal tetap dikirim' },
          },
        },
        News: {
          type: 'object',
          properties: {
            videos: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' }, thumbnail: { type: 'string', nullable: true } } } },
            posts: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer', nullable: true }, date: { type: 'string' }, category: { type: 'string' }, title: { type: 'string' }, summary: { type: 'string', description: 'HTML dibuang, dipotong 200 karakter' }, imageUrl: { type: 'string', nullable: true }, link: { type: 'string', nullable: true } } } },
            warnings: { type: 'array', items: { type: 'string' }, description: 'kegagalan sebagian, mis. "artikel: HTTP 502". Kosong = semua sumber berhasil.' },
          },
        },
      },
    },
  };

  // operationId diisi otomatis, tidak ditulis manual per endpoint.
  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(ops)) op.operationId = operationId(method, path);
  }
  return spec;
}
