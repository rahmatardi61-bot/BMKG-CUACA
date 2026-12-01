// GET /api/marine/geo
// → GeoJSON FeatureCollection: 379 polygon perairan + 676 Point pelabuhan
//
// Sumber: dataweb.bmkg.go.id/maritim/fisp/multi-api/wilpro_wport_en-id.json
// Diambil apa adanya (831 KB, gzip) supaya peta bisa menggambar batas wilayah.
// WAJIB difilter per `geometry.type` di klien: ini SATU koleksi berisi dua
// jenis geometri (dulu `wilayah_perairan.json` murni polygon).
import { defineEndpoint } from '../../lib/endpoint.js';
import { getGeo } from '../../lib/marine.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  async run() {
    return getGeo();
  },
});
