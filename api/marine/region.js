// GET /api/marine/region?code=M.01
// → { region: { code, name, issued, validFrom, validTo, hourly[24], threeHourly[17] } }
//
// Sumber: dataweb.bmkg.go.id/maritim/fisp/multi-api/perairan/{code}.json
// Slot per JAM (24 titik hari ini) + per 3 jam (17 titik, hari ke-4 hanya 00:00).
// `tides`/`visibility` hanya ada di dok pelabuhan → pakai /api/marine/port.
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
      e.reason = 'contoh: /api/marine/region?code=M.01 (daftar dari /api/marine/regions)';
      throw e;
    }
    const doc = await maritimFetch(`multi-api/perairan/${encodeURIComponent(code)}.json`);
    return { region: normalizeMarineDoc(doc, 'perairan') };
  },
});
