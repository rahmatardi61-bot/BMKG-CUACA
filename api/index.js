// GET /api
// → katalog endpoint (mesin, bukan halaman). Dokumen .md dan halaman /api-docs
// boleh basi; JSON ini tidak — isinya dibaca dari daftar di bawah, satu tempat.
//
// Kenapa ada: tim mobile / AI yang membaca repo ini bisa menanyakan "endpoint
// apa saja yang ada" langsung ke server, bukan menebak dari dokumentasi.
import { preflight } from '../lib/http.js';

export const config = { runtime: 'nodejs' };

const ENDPOINTS = [
  { path: '/api/weather/current', query: ['lat', 'lon'], returns: '{ region, observation }', live: true, note: 'observation.derived = feelLike & uvIndex, BUKAN dari BMKG' },
  { path: '/api/weather/forecast', query: ['lat', 'lon'], returns: '{ region, hours[] }', live: true, note: 'hours diratakan dari cuaca[][] dan diurutkan' },
  { path: '/api/weather/alerts', query: ['lat', 'lon'], returns: '{ alerts[] }', live: true, note: 'sering kosong = memang tak ada peringatan' },
  { path: '/api/weather/nowcast', query: ['province?'], returns: '{ total, alerts[] }', live: true, note: 'dari RSS; severity dipetakan dari judul' },
  { path: '/api/weather/weekly-temperature', query: ['lat', 'lon'], returns: '{ daily[], weekly[] }', live: true, note: 'lat & lon WAJIB — tanpa itu upstream menjawab HTTP 500' },
  { path: '/api/weather/cyclones', query: [], returns: '{ cyclones[] }', live: true, note: 'kosong = tidak ada siklon aktif' },
  { path: '/api/weather/amendment', query: ['lat', 'lon'], returns: '{ region, count }', live: true, note: 'count 0 = tidak ada perubahan prakiraan' },
  { path: '/api/weather/forecast-official', query: ['adm4'], returns: '{ region, hours[] }', live: true, note: 'jalur cadangan dari api.bmkg.go.id' },
  { path: '/api/weather/sun-times', query: ['lat', 'lon'], returns: '{ sunrise, sunset, moonPhase, … }', live: true, note: 'waktu 24 jam; alias lama: /api/sky/sun-times' },
  { path: '/api/marine/regions', query: ['lat?', 'lon?', 'q?'], returns: '{ count, regions[] } atau { region }', live: true, note: 'DATAWEB: 379 wilayah perairan (kode baru M.01/P.J.03). Dengan lat/lon: wilayah yang memuat titik itu, atau terdekat bila titik di darat' },
  { path: '/api/marine/region', query: ['code'], returns: '{ region }', live: true, note: 'DATAWEB: prakiraan per JAM — hourly[24] + threeHourly[17] (hari ke-4 hanya 00:00)' },
  { path: '/api/marine/ports', query: ['lat?', 'lon?', 'q?'], returns: '{ count, ports[] } atau { port, distanceKm }', live: true, note: 'DATAWEB: 680 pelabuhan (676 berkoordinat)' },
  { path: '/api/marine/port', query: ['code'], returns: '{ port }', live: true, note: 'DATAWEB: satu-satunya sumber pasut — tides[] per jam (meter) + visibility (km)' },
  { path: '/api/marine/geo', query: [], returns: 'GeoJSON FeatureCollection', live: true, note: 'DATAWEB: 379 polygon perairan + 676 Point pelabuhan dalam SATU koleksi — filter per geometry.type' },
  { path: '/api/marine/warnings', query: [], returns: '{ wave, rob }', live: true, note: 'DATAWEB: peringatan gelombang per provinsi + banjir rob per kecamatan (produk baru, tidak ada di basis lama)' },
  { path: '/api/marine-weather/nearest', query: ['lat', 'lon'], returns: '{ marine }', live: true, note: 'BASIS LAMA (cuaca.bmkg.go.id): wilayah laut terdekat, kode lama F.09. Satu-satunya maritim yang belum pindah ke dataweb' },
  { path: '/api/geo/region', query: ['lat', 'lon'], returns: '{ region }', live: true },
  { path: '/api/geo/district-weather', query: ['lat?', 'lon?'], returns: '{ file, stations[] } atau { file, station }', live: false, note: 'manifest DWT sedang 404' },
  { path: '/api/regions/highlights', query: [], returns: '{ regions[] }', live: true, note: '10 kota besar dari BE backoffice; sumber kartu Kota-Kota Besar' },
  { path: '/api/venues/nearby', query: ['lat', 'lon', 'radius?', 'limit?'], returns: '{ venues[] }', live: true, note: 'tempat dari layanan BE; images[].url sudah absolut dari BE' },
  { path: '/api/news', query: [], returns: '{ videos[], posts[], warnings[] }', live: true, note: 'WP sering 502 → bagian posts kosong + warnings' },
  { path: '/api/aviation/summary', query: [], returns: '{ count, withData, stations[] }', live: true, note: '22 bandara daftar kita dalam SATU permintaan upstream (multi-ICAO), termasuk speciAt' },
  { path: '/api/aviation/taf', query: ['icao?', 'lat?', 'lon?'], returns: '{ station, issuedAt, validFrom, validUntil, taf }', live: true, note: 'taf.changes = TEMPO/BECMG/FM + PROB30/40, sudah diurai (lib/taf.js)' },
  { path: '/api/aviation/sigmet', query: ['fir?'], returns: '{ count, fir[], bulletins[], dropped, checkedAt }', live: true, note: 'hanya bulletin yang berlaku sekarang; pembatalan CNL & kedaluwarsa dibuang (lib/sigmet.js)' },
  { path: '/api/widget-search', query: ['q'], returns: '{ items[] }', live: true, note: 'pencarian desa/kelurahan resmi BMKG (cuaca.bmkg.go.id/api/df/v1/adm/search) + daftar kota kita sebagai fallback; tiap item bawa adm4 & koordinat' },
  { path: '/api/aviation/metar', query: ['icao?', 'lat?', 'lon?'], returns: '{ station, observedAt, metar }', live: true, note: 'host & token terpisah (web-aviation); metar = hasil urai data_text, category = turunan kita, metar:null = stasiun belum melapor' },
];

export default {
  fetch(req) {
    if (req.method === 'OPTIONS') return preflight();
    const body = {
      name: 'Service ISDP — API gateway',
      note: 'Semua endpoint wajib Authorization: Bearer <jwt>. Tidak ada data contoh: bila BMKG gagal, jawabannya error.',
      errors: { UNAUTHORIZED: 401, BAD_REQUEST: 400, UPSTREAM_ERROR: 502, NOT_FOUND: 404 },
      endpoints: ENDPOINTS,
    };
    return new Response(JSON.stringify(body), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  },
};
