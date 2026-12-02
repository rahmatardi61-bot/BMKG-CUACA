// GET /api/aviation/summary
// → { count, withData, stations[] }  (satu baris per bandara di daftar kita)
//
// Untuk apa: satu permintaan untuk "kondisi semua bandara sekarang" — dipakai
// peta/daftar penerbangan dan klien mobile, tanpa memanggil 20+ endpoint.
//
// Hemat kuota: 22 kode ICAO dikirim dalam SATU permintaan ke
// `metar-speci/{icao1,icao2,…}` (upstream mendukung daftar dipisah koma), jadi
// biayanya 1 kuota, bukan 22. Lihat docs/penjelas/penerbangan.md.
import { defineEndpoint } from '../../lib/endpoint.js';
import { upstreamFail } from '../../lib/http.js';
import { STATIONS } from '../../lib/aviation-stations.js';
import { parseMetar, splitReports } from '../../lib/metar.js';
import { aviationFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  async run() {
    const codes = STATIONS.map((s) => s.icao).join(',');
    const up = await aviationFetch(`metar-speci/${codes}`);
    if (!up.ok) {
      throw upstreamFail('Web Aviation BMKG menolak permintaan', `HTTP ${up.status} ${String(up.body).slice(0, 120)}`);
    }

    let body;
    try {
      body = JSON.parse(up.body);
    } catch {
      throw upstreamFail('Jawaban Web Aviation bukan JSON', String(up.body).slice(0, 120));
    }

    const stations = STATIONS.map((s) => {
      const records = Array.isArray(body) ? [] : (body?.[s.icao] ?? []);
      const { metar: metarRec, speci: speciRec } = splitReports(records);
      const metar = parseMetar(metarRec?.data_text ?? '');

      return {
        icao: s.icao,
        name: s.name,
        city: s.city,
        lat: s.lat,
        lon: s.lon,
        observedAt: metarRec?.observed_time ?? null,
        category: metar?.category ?? null,
        visibilityM: metar?.visibilityM ?? null,
        windKt: metar?.wind?.speedKt ?? null,
        weather: metar?.weather ?? [],
        ceilingFt: metar?.ceilingFt ?? null,
        speciAt: speciRec?.observed_time ?? null,
      };
    });

    return {
      count: stations.length,
      withData: stations.filter((s) => s.observedAt).length,
      stations,
      checkedAt: new Date().toISOString(),
      source: 'web-aviation.bmkg.go.id',
    };
  },
});
