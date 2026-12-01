// GET /api/marine/port?code=XB001
// → { port: { code, name, issued, hourly[24] + tides & visibilityKm, threeHourly[17] } }
//
// Sumber: dataweb.bmkg.go.id/maritim/fisp/multi-api/pelabuhan/{code}.json
// Satu-satunya sumber pasang surut: `tides` per jam (meter). Tidak ada
// endpoint pasut sendiri di API maritim BMKG.
import { defineEndpoint } from '../../lib/endpoint.js';
import { normalizeMarineDoc } from '../../lib/marine.js';
import { maritimFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  async run({ query }) {
    const code = String(query.get('code') ?? '').trim();
    if (!code) {
      const e = new Error('Parameter code wajib diisi');
      e.status = 400;
      e.code = 'BAD_REQUEST';
      e.reason = 'contoh: /api/marine/port?code=XB001 (daftar dari /api/marine/ports)';
      throw e;
    }
    const doc = await maritimFetch(`multi-api/pelabuhan/${encodeURIComponent(code)}.json`);
    return { port: normalizeMarineDoc(doc, 'pelabuhan') };
  },
});
