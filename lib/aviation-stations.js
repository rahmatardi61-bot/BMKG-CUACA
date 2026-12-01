// ═══════════════════════════════════════════════════════════════════════════
// Daftar stasiun penerbangan Indonesia (ICAO) yang kita kenal, beserta
// koordinatnya. Dipakai untuk menjawab "bandara mana yang paling dekat dengan
// titik ini?" — bukan untuk memetakan nama kota.
//
// Kenapa pakai koordinat, bukan nama kota: daftar kota datang dari BE dan
// jumlahnya bisa berubah (bertambah/berkurang) tanpa kita deploy ulang. Nama
// kota tidak bisa diandalkan sebagai kunci; koordinat bisa.
//
// Kode ICAO di sini sudah diuji ke `GET /api/v1/metar/{icao}` (30 Nov 2026).
// Yang mati sudah dibuang: WIIS (Semarang lama → WAHS), WIPT (Padang lama → WIEE).
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `fir` = Flight Information Region tempat bandara itu berada. Indonesia hanya
 * punya dua: WIIF (Jakarta — Sumatera, Jawa, Kalimantan) dan WAAF (Ujung Pandang
 * — Sulawesi, Bali & Nusa Tenggara, Maluku, Papua). Dipakai untuk memilih SIGMET.
 * Catatan: batas FIR TIDAK bisa ditebak dari bujur saja — Bali (115° BT) masuk
 * WAAF sementara Banjarmasin (114° BT) masuk WIIF.
 * @type {{ icao: string, name: string, city: string, lat: number, lon: number, fir: 'WIIF'|'WAAF' }[]}
 */
export const STATIONS = [
  // Jawa & Bali
  { icao: 'WIII', name: 'Soekarno-Hatta', city: 'DKI Jakarta', lat: -6.1256, lon: 106.6559 , fir: 'WIIF' },
  { icao: 'WIHH', name: 'Halim Perdanakusuma', city: 'DKI Jakarta', lat: -6.2697, lon: 106.8886 , fir: 'WIIF' },
  { icao: 'WARR', name: 'Juanda', city: 'Surabaya', lat: -7.3797, lon: 112.787 , fir: 'WIIF' },
  { icao: 'WICC', name: 'Husein Sastranegara', city: 'Bandung', lat: -6.9006, lon: 107.5762 , fir: 'WIIF' },
  { icao: 'WAHI', name: 'Yogyakarta International (YIA)', city: 'Yogyakarta', lat: -7.9042, lon: 110.0592 , fir: 'WIIF' },
  { icao: 'WAHH', name: 'Adisutjipto', city: 'Yogyakarta', lat: -7.788, lon: 110.4318 , fir: 'WIIF' },
  { icao: 'WAHQ', name: 'Adi Soemarmo', city: 'Solo', lat: -7.5158, lon: 110.7562 , fir: 'WIIF' },
  { icao: 'WAHS', name: 'Jenderal Ahmad Yani', city: 'Semarang', lat: -6.9727, lon: 110.375 , fir: 'WIIF' },
  { icao: 'WAHL', name: 'Tunggul Wulung', city: 'Cilacap', lat: -7.6385, lon: 109.0347 , fir: 'WIIF' },
  { icao: 'WARI', name: 'Abdul Rachman Saleh', city: 'Malang', lat: -7.9268, lon: 112.7132 , fir: 'WIIF' },
  { icao: 'WADD', name: 'I Gusti Ngurah Rai', city: 'Denpasar', lat: -8.7481, lon: 115.1671 , fir: 'WAAF' },

  // Sumatera
  { icao: 'WIMM', name: 'Kualanamu', city: 'Medan', lat: 3.6425, lon: 98.8853 , fir: 'WIIF' },
  { icao: 'WIDD', name: 'Hang Nadim', city: 'Batam', lat: 1.1212, lon: 104.1189 , fir: 'WIIF' },
  { icao: 'WIPP', name: 'Sultan Mahmud Badaruddin II', city: 'Palembang', lat: -2.8983, lon: 104.6999 , fir: 'WIIF' },
  { icao: 'WIBB', name: 'Sultan Syarif Kasim II', city: 'Pekanbaru', lat: 0.4608, lon: 101.4449 , fir: 'WIIF' },
  { icao: 'WIEE', name: 'Minangkabau', city: 'Padang', lat: -0.7869, lon: 100.2809 , fir: 'WIIF' },
  { icao: 'WITT', name: 'Sultan Iskandar Muda', city: 'Banda Aceh', lat: 5.5173, lon: 95.4206 , fir: 'WIIF' },

  // Kalimantan, Sulawesi & Papua
  { icao: 'WAAA', name: 'Sultan Hasanuddin', city: 'Makassar', lat: -5.0617, lon: 119.554 , fir: 'WAAF' },
  { icao: 'WAMM', name: 'Sam Ratulangi', city: 'Manado', lat: 1.5492, lon: 124.926 , fir: 'WAAF' },
  { icao: 'WALL', name: 'Sultan Aji Muhammad Sulaiman Sepinggan', city: 'Balikpapan', lat: -1.2683, lon: 116.8967 , fir: 'WIIF' },
  { icao: 'WAOO', name: 'Syamsudin Noor', city: 'Banjarmasin', lat: -3.4414, lon: 114.7617 , fir: 'WIIF' },
  { icao: 'WAJJ', name: 'Sentani', city: 'Jayapura', lat: -2.5786, lon: 140.5167 , fir: 'WAAF' },
];

/** Jarak dua titik (km). Rumus haversine, cukup untuk memilih stasiun terdekat. */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Batas jarak yang masih masuk akal untuk mewakili sebuah kota. Di luar itu
 * bandara terdekat sudah terlalu jauh — menampilkan cuacanya untuk kota itu
 * berarti memberi informasi yang salah tempat.
 */
export const MAX_DISTANCE_KM = 100;

/** @returns {typeof STATIONS[number] | null} */
export function stationByIcao(icao) {
  const code = String(icao ?? '').toUpperCase();
  return STATIONS.find((s) => s.icao === code) ?? null;
}

/**
 * Stasiun terdekat dari sebuah titik. `distanceKm` dibulatkan.
 * @returns {{ station: typeof STATIONS[number], distanceKm: number }}
 */
export function nearestStation(lat, lon) {
  let best = STATIONS[0];
  let bestKm = haversineKm(lat, lon, best.lat, best.lon);
  for (const s of STATIONS.slice(1)) {
    const km = haversineKm(lat, lon, s.lat, s.lon);
    if (km < bestKm) { best = s; bestKm = km; }
  }
  return { station: best, distanceKm: Math.round(bestKm) };
}

/**
 * Bandara terdekat + apakah masih dalam jangkauan layanan.
 * Selalu kembalikan stasiun terdekat (untuk disebut di pesan), tapi pemanggil
 * WAJIB menghormati `withinRange` sebelum menampilkan angka cuacanya.
 * @returns {{ station: typeof STATIONS[number], distanceKm: number, withinRange: boolean }}
 */
export function resolveByCoords(lat, lon, maxKm = MAX_DISTANCE_KM) {
  const { station, distanceKm } = nearestStation(lat, lon);
  return { station, distanceKm, withinRange: distanceKm <= maxKm };
}
