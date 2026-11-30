// GET /api/aviation/taf?icao=WIHH   atau   ?lat=-6.2&lon=106.8
// → { station, issuedAt, validFrom, validUntil, taf }
//
// Sumber: web-aviation.bmkg.go.id/api/v1/taf/{icao}
// Isi: prakiraan terminal (TAF) yang berlaku saat ini, sudah diurai per
// kelompok perubahan (TEMPO/BECMG/FM + PROB30/40) oleh lib/taf.js.
import { defineEndpoint } from '../../lib/endpoint.js';
import { badRequest, upstreamFail } from '../../lib/http.js';
import { MAX_DISTANCE_KM, resolveByCoords, stationByIcao } from '../../lib/aviation-stations.js';
import { parseTaf } from '../../lib/taf.js';
import { aviationFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  coordsOptional: true,
  async run({ query, lat, lon }) {
    const wanted = (query.get('icao') ?? '').trim().toUpperCase();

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

    if (!withinRange) {
      return {
        station: { ...station, distanceKm },
        withinRange: false,
        issuedAt: null,
        validFrom: null,
        validUntil: null,
        taf: null,
        note: `Tidak ada bandara dalam ${MAX_DISTANCE_KM} km. Bandara terdekat ${station.name} (${station.icao}) berjarak ${distanceKm} km.`,
        source: 'web-aviation.bmkg.go.id',
      };
    }

    const up = await aviationFetch(`taf/${station.icao}`);
    if (!up.ok) {
      throw upstreamFail('Web Aviation BMKG menolak permintaan', `HTTP ${up.status} ${String(up.body).slice(0, 120)}`);
    }

    let body;
    try {
      body = JSON.parse(up.body);
    } catch {
      throw upstreamFail('Jawaban Web Aviation bukan JSON', String(up.body).slice(0, 120));
    }

    const records = Array.isArray(body) ? [] : (body?.[station.icao] ?? []);
    if (!records.length) {
      return {
        station: { ...station, distanceKm },
        withinRange,
        issuedAt: null,
        validFrom: null,
        validUntil: null,
        taf: null,
        note: 'Stasiun ini belum mengirim TAF. Bukan error — datanya memang tidak ada.',
        source: 'web-aviation.bmkg.go.id',
      };
    }

    // Ambil TAF terbaru (urutan upstream tidak dijamin).
    const latest = records.reduce((a, b) =>
      String(b.valid_from ?? b.filling_time) > String(a.valid_from ?? a.filling_time) ? b : a);

    const taf = parseTaf(latest.data_text, latest.valid_from ?? null);

    return {
      station: { ...station, distanceKm },
      withinRange,
      issuedAt: latest.issued_time ?? latest.filling_time ?? null,
      validFrom: latest.valid_from ?? null,
      validUntil: latest.valid_until ?? null,
      taf,
      source: 'web-aviation.bmkg.go.id',
    };
  },
});
