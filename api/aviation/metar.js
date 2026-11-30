// GET /api/aviation/metar?icao=WIHH   atau   ?lat=-6.2&lon=106.8
// → { station, observedAt, metar, speci }  (laporan terakhir, sudah jadi angka)
//
// Sumber: web-aviation.bmkg.go.id/api/v1/metar-speci/{icao}
// Endpoint itu mengembalikan METAR (type_code SA) DAN SPECI (SP) sekaligus,
// jadi laporan khusus tidak butuh permintaan tambahan (kuota sama: 1).
// Semua nilai berasal dari teks METAR itu sendiri (lihat lib/metar.js).
// Waktu memakai field `observed_time` milik record — teks METAR hanya memuat
// tanggal & jam UTC, tanpa bulan/tahun.
//
// Kalau `icao` tidak diberi, stasiun dipilih dari `lat`/`lon` (bandara
// terdekat). Ini yang membuat endpoint tetap jalan saat daftar kota dari BE
// berubah: kita tidak memetakan nama kota, kita memetakan koordinat.
import { defineEndpoint } from '../../lib/endpoint.js';
import { badRequest, upstreamFail } from '../../lib/http.js';
import { MAX_DISTANCE_KM, resolveByCoords, stationByIcao } from '../../lib/aviation-stations.js';
import { parseMetar, splitReports } from '../../lib/metar.js';
import { aviationFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  coordsOptional: true,
  async run({ query, lat, lon }) {
    const wanted = (query.get('icao') ?? '').trim().toUpperCase();

    // ── Pilih stasiun: kode eksplisit, atau bandara terdekat dari koordinat ──
    let station = null;
    let distanceKm = null;
    let withinRange = true;
    if (wanted) {
      if (!/^[A-Z]{4}$/.test(wanted)) {
        throw badRequest('Kode ICAO tidak sah', 'icao harus 4 huruf, contoh ?icao=WIHH');
      }
      station = stationByIcao(wanted);
      if (!station) {
        throw badRequest(
          'Stasiun belum terdaftar di layanan ini',
          `${wanted} tidak ada di daftar stasiun (lib/aviation-stations.js). Coba tanpa ?icao, pakai ?lat=&lon=`,
        );
      }
    } else if (lat != null && lon != null) {
      ({ station, distanceKm, withinRange } = resolveByCoords(lat, lon));
    } else {
      throw badRequest('Parameter tidak lengkap', 'kirim ?icao=WIHH atau ?lat=-6.2&lon=106.8');
    }

    // Terlalu jauh untuk mewakili titik ini: jangan kirim angka bandara yang
    // jauh, tapi sebutkan di mana bandara terdekatnya.
    if (!withinRange) {
      return {
        station: { ...station, distanceKm },
        withinRange: false,
        observedAt: null,
        metar: null,
        speci: null,
        note: `Tidak ada bandara dalam ${MAX_DISTANCE_KM} km. Bandara terdekat ${station.name} (${station.icao}) berjarak ${distanceKm} km.`,
        source: 'web-aviation.bmkg.go.id',
      };
    }

    // ── Ambil laporan terakhir (METAR + SPECI dalam satu permintaan) ─────────
    const up = await aviationFetch(`metar-speci/${station.icao}`);
    if (!up.ok) {
      throw upstreamFail('Web Aviation BMKG menolak permintaan', `HTTP ${up.status} ${String(up.body).slice(0, 120)}`);
    }

    let body;
    try {
      body = JSON.parse(up.body);
    } catch {
      throw upstreamFail('Jawaban Web Aviation bukan JSON', String(up.body).slice(0, 120));
    }

    // Bentuk normal: { "WIII": [ ... ] }. Untuk ICAO tak dikenal upstream
    // menjawab `[]` (array kosong) — bukan error, kita teruskan sebagai kosong.
    const records = Array.isArray(body) ? [] : (body?.[station.icao] ?? []);
    if (!records.length) {
      return {
        station: { ...station, distanceKm },
        withinRange,
        observedAt: null,
        metar: null,
        note: 'Stasiun ini belum mengirim laporan METAR. Bukan error — datanya memang tidak ada.',
        speci: null,
        source: 'web-aviation.bmkg.go.id',
      };
    }

    // SA = METAR rutin, SP = SPECI (laporan khusus saat kondisi berubah).
    const { metar: metarRec, speci: speciRec } = splitReports(records);

    return {
      station: { ...station, distanceKm },
      withinRange,
      observedAt: metarRec.observed_time ?? null,
      metar: parseMetar(metarRec.data_text),
      speci: speciRec
        ? { observedAt: speciRec.observed_time ?? null, metar: parseMetar(speciRec.data_text) }
        : null,
      source: 'web-aviation.bmkg.go.id',
    };
  },
});
