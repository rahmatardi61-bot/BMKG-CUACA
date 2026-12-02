// GET /api/marine/regions            → { count, regions[] }   daftar 379 wilayah perairan
// GET /api/marine/regions?lat=&lon=   → { region, exact }      wilayah untuk satu titik
//
// Sumber: dataweb.bmkg.go.id/maritim/fisp/multi-api/wipro_id-en.json (+ geojson
// untuk mode koordinat). Kode wilayah TIDAK sama dengan basis lama
// (F.09 → P.J.03); lihat docs/penjelas/maritim.md.
import { defineEndpoint } from '../../lib/endpoint.js';
import { getPerairanList, perairanAt } from '../../lib/marine.js';

export const config = { runtime: 'nodejs' };

/** normalisasi pencarian di klien: huruf kecil, tanpa tanda baca */
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export default defineEndpoint({
  coordsOptional: true,
  async run({ lat, lon, query }) {
    if (lat !== undefined) return { region: await perairanAt(lat, lon) };

    const q = norm(query.get('q'));
    const all = await getPerairanList();
    const regions = q
      ? all.filter((r) => norm(`${r.name} ${r.nameEn} ${r.code} ${r.region}`).includes(q))
      : all;
    return { count: regions.length, regions };
  },
});
