// GET /api/marine-weather/nearest?lat=&lon=
// → { marine: { code, name, wilayah, geometry } }  (wilayah laut terdekat)
//
// Sumber: cuaca.bmkg.go.id/api/v1/public/maritim/nearest-location
//
// Kenapa ada di grup `marine-weather` dan bukan `marine`: ini satu-satunya
// sumber maritim yang MASIH di basis lama (bukan dataweb). Basis resmi yang
// baru (`dataweb.bmkg.go.id/maritim/fisp`) tidak punya padanannya, jadi
// endpoint ini dipertahankan sampai BMKG menyediakannya.
// Hanya `code` lama (F.09) — untuk kode wilayah baru pakai /api/marine/regions?lat&lon.
import { defineEndpoint } from '../../lib/endpoint.js';
import { upstreamFail } from '../../lib/http.js';
import { normalizeMarineNearest } from '../../lib/normalize.js';
import { bmkgFetch } from '../../lib/upstream.js';

export const config = { runtime: 'nodejs' };

export default defineEndpoint({
  coords: true,
  async run({ lat, lon }) {
    // basis lama butuh x-public-token (disuntik bmkgFetch), bukan fetch polos
    const up = await bmkgFetch('api/v1/public/maritim/nearest-location', { lat, long: lon });
    if (!up.ok) throw upstreamFail('BMKG menolak permintaan', `HTTP ${up.status}`);
    return normalizeMarineNearest(JSON.parse(up.body));
  },
});
