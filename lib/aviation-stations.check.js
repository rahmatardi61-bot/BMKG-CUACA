// ═══════════════════════════════════════════════════════════════════════════
// UJI pemilihan stasiun: koordinat → bandara terdekat + batas jarak.
//
// Kenapa penting: daftar kota datang dari BE dan bisa berubah. Kalau BE
// menambah kota yang jauh dari 22 bandara kita (mis. Kupang, Ambon), sistem
// tidak boleh diam-diam menampilkan cuaca bandara ratusan kilometer jauhnya.
//
// Jalankan: node lib/aviation-stations.check.js
// ═══════════════════════════════════════════════════════════════════════════

import { MAX_DISTANCE_KM, haversineKm, resolveByCoords, stationByIcao } from './aviation-stations.js';

let checks = 0;
let failures = 0;
function eq(label, a, b) {
  checks++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    failures++;
    console.log(`✗ ${label}\n    hasil   : ${JSON.stringify(a)}\n    harusnya: ${JSON.stringify(b)}`);
  }
}

// ── 1. Koordinat kota → bandara yang kita harapkan ────────────────────────
eq('Jakarta → WIHH (Halim, bukan Soekarno-Hatta)', resolveByCoords(-6.2, 106.8166).station.icao, 'WIHH');
eq('Yogyakarta → WAHH (Adisutjipto, bukan YIA)', resolveByCoords(-7.7956, 110.3695).station.icao, 'WAHH');
eq('Semarang → WAHS', resolveByCoords(-6.9932, 110.4203).station.icao, 'WAHS');
eq('Makassar → WAAA', resolveByCoords(-5.1477, 119.4327).station.icao, 'WAAA');

// ── 2. Semua kota BE (11) harus dalam jangkauan ───────────────────────────
const KOTA_BE = [
  ['Jakarta', -6.2, 106.8166], ['Bandung', -6.9175, 107.6191], ['Yogyakarta', -7.7956, 110.3695],
  ['Semarang', -6.9932, 110.4203], ['Surabaya', -7.2575, 112.7521], ['Medan', 3.5952, 98.6722],
  ['Palembang', -2.9761, 104.7754], ['Batam', 1.1301, 104.0529], ['Pekanbaru', 0.5071, 101.4478],
  ['Denpasar', -8.6705, 115.2126], ['Makassar', -5.1477, 119.4327],
];
for (const [nama, lat, lon] of KOTA_BE) {
  const r = resolveByCoords(lat, lon);
  eq(`kota BE ${nama} dalam jangkauan (${r.distanceKm} km, ${r.station.icao})`, r.withinRange, true);
}

// ── 3. Titik yang jauh dari semua bandara → di luar jangkauan ─────────────
{
  const laut = resolveByCoords(-15, 100); // Samudra Hindia
  eq('Samudra Hindia di luar jangkauan', laut.withinRange, false);
  eq('jaraknya besar', laut.distanceKm > MAX_DISTANCE_KM, true);
  eq('tetap menyebut bandara terdekat (untuk pesan)', typeof laut.station.icao, 'string');

  const kupang = resolveByCoords(-10.1772, 123.607); // kota yang belum punya bandara di daftar
  eq('Kupang di luar jangkauan', kupang.withinRange, false);
}

// ── 4. Batas jarak dihormati apa adanya ──────────────────────────────────
{
  const { distanceKm } = resolveByCoords(-6.2, 106.8166);
  eq('jarak Jakarta ke Halim wajar', distanceKm < 20, true);
  eq('withinRange memakai batas yang diberikan (20 km → false)', resolveByCoords(-6.2, 106.8166, 5).withinRange, false);
  eq('withinRange memakai batas yang diberikan (50 km → true)', resolveByCoords(-6.2, 106.8166, 50).withinRange, true);
}

// ── 5. Kode ICAO mati tidak boleh ada di daftar ───────────────────────────
eq('WIIS (Semarang lama) tidak ada', stationByIcao('WIIS'), null);
eq('WIPT (Padang lama) tidak ada', stationByIcao('WIPT'), null);
eq('WAHS ada', stationByIcao('WAHS')?.city, 'Semarang');
eq('haversine simetris', Math.round(haversineKm(-6.2, 106.8, -7.8, 110.4)), Math.round(haversineKm(-7.8, 110.4, -6.2, 106.8)));

console.log(`\n${failures ? '✗' : '✓'} ${checks - failures}/${checks} pemeriksaan lolos`);
process.exit(failures ? 1 : 0);
