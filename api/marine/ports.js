// GET /api/marine/ports            → { count, ports[] }   daftar 680 pelabuhan
// GET /api/marine/ports?lat=&lon=  → { port, distanceKm }  pelabuhan terdekat (dok penuh)
//
// Sumber: dataweb.bmkg.go.id/maritim/fisp/multi-api/port_id-en.json
//         (+ multi-api/pelabuhan/{code}.json untuk dok)
// Detail pelabuhan memuat `tides` (pasut, meter) dan `visibility` (km) per jam.
import { defineEndpoint } from '../../lib/endpoint.js';
import { getPelabuhanList, normalizeMarineDoc } from '../../lib/marine.js';
import { maritimFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export default defineEndpoint({
  coordsOptional: true,
  async run({ lat, lon, query }) {
    const all = await getPelabuhanList();

    if (lat !== undefined) {
      let best = null;
      let bestD = Infinity;
      for (const p of all) {
        const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (!best) {
        const e = new Error('Tidak ada pelabuhan di daftar BMKG');
        e.status = 502;
        e.code = 'UPSTREAM_ERROR';
        throw e;
      }
      const doc = await maritimFetch(`multi-api/pelabuhan/${encodeURIComponent(best.code)}.json`);
      return { port: normalizeMarineDoc(doc, 'pelabuhan'), distanceKm: Math.round(Math.sqrt(bestD) * 111) };
    }

    const q = norm(query.get('q'));
    const ports = q ? all.filter((p) => norm(`${p.name} ${p.nameEn} ${p.code} ${p.region}`).includes(q)) : all;
    return { count: ports.length, ports };
  },
});
