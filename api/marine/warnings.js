// GET /api/marine/warnings
// → { wave: { title, subtitle, regions[] }, rob: { title, condition, days[] } }
//
// Sumber: dataweb.bmkg.go.id/maritim/fisp/multi-api/wave-warning.json
//         api/warning/banjirrob/banjirrob_combine.json
// Dua-duanya produk peringatan yang TIDAK ada di basis lama:
//   wave  = gelombang tinggi per provinsi, tier sedang|tinggi|sangat_tinggi|ekstrem
//   rob   = banjir pesisir per KECAMATAN (kode BPS), 3 hari ke depan
import { defineEndpoint } from '../../lib/endpoint.js';
import { normalizeBanjirRob, normalizeWaveWarning } from '../../lib/marine.js';
import { maritimFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  async run() {
    const [wave, rob] = await Promise.all([
      maritimFetch('multi-api/wave-warning.json'),
      maritimFetch('api/warning/banjirrob/banjirrob_combine.json'),
    ]);
    return { wave: normalizeWaveWarning(wave), rob: normalizeBanjirRob(rob) };
  },
});
