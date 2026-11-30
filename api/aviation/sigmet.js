// GET /api/aviation/sigmet            → SIGMET aktif seluruh Indonesia (db=ID)
// GET /api/aviation/sigmet?fir=WIIF   → satu FIR saja
// → { count, bulletins[], dropped, checkedAt }
//
// Sumber: web-aviation.bmkg.go.id/api/v1/sigmet
// Yang dikembalikan HANYA bulletin yang berlaku sekarang. Bulletin pembatalan
// ("CNL SIGMET") dibuang — lihat lib/sigmet.js untuk aturannya.
import { defineEndpoint } from '../../lib/endpoint.js';
import { badRequest, upstreamFail } from '../../lib/http.js';
import { activeSigmet } from '../../lib/sigmet.js';
import { aviationFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  async run({ query }) {
    const fir = (query.get('fir') ?? '').trim().toUpperCase();
    if (fir && !/^[A-Z]{4}$/.test(fir)) {
      throw badRequest('Kode FIR tidak sah', 'fir harus 4 huruf, contoh ?fir=WIIF');
    }

    // Tanpa `fir`: seluruh FIR Indonesia sekaligus (satu permintaan, hemat kuota).
    const up = fir
      ? await aviationFetch(`sigmet/${fir}`)
      : await aviationFetch('sigmet', { db: 'ID' });

    if (!up.ok) {
      throw upstreamFail('Web Aviation BMKG menolak permintaan', `HTTP ${up.status} ${String(up.body).slice(0, 120)}`);
    }

    let body;
    try {
      body = JSON.parse(up.body);
    } catch {
      throw upstreamFail('Jawaban Web Aviation bukan JSON', String(up.body).slice(0, 120));
    }

    // Bentuk: { "WAAF": [ … ], "WIIF": [ … ] }; untuk FIR tanpa data bisa `[]`.
    const records = Array.isArray(body) ? [] : Object.values(body).flat();
    const { bulletins, dropped } = activeSigmet(records);

    return {
      count: bulletins.length,
      fir: [...new Set(bulletins.map((b) => b.fir))],
      bulletins,
      dropped,
      checkedAt: new Date().toISOString(),
      source: 'web-aviation.bmkg.go.id',
    };
  },
});
