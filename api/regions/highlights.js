// GET /api/regions/highlights
// → { regions: [{ name, provinceCode, regencyCode, latitude, longitude }] }
//
// Sumber: BE backoffice `/api/regions/highlights` (10 kota besar). Endpoint ini
// menggantikan daftar kota statis untuk kartu "Kota-Kota Besar".
//
// Kenapa lewat server: base URL BE dan token Keycloak tidak boleh ada di browser.
// Token diambil dengan client_credentials kita sendiri (bukan token user).
// upgrade: kalau daftar kota ikut berubah per partner, cache per-token.
import { defineEndpoint } from '../../lib/endpoint.js';
import { upstreamFail } from '../../lib/http.js';
import { getServiceToken } from '../embed-token.ts';

export const config = { runtime: 'nodejs' };

const BACKOFFICE = process.env.BACKOFFICE_URL ?? 'https://backoffice-dev-bmkg.vedata.online';

// daftar kota jarang berubah: cache 30 menit
const state = { data: null, exp: 0 };

async function load() {
  if (state.data && Date.now() < state.exp) return state.data;
  const token = await getServiceToken();
  const res = await fetch(`${BACKOFFICE}/api/regions/highlights`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (!res.ok) throw upstreamFail('Layanan wilayah menolak permintaan', `HTTP ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body?.data)) throw upstreamFail('Bentuk respons wilayah tidak dikenal', 'data bukan array');
  const regions = body.data.map((r) => ({
    name: r.name,
    provinceCode: r.provinceCode,
    regencyCode: r.regencyCode,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
  Object.assign(state, { data: regions, exp: Date.now() + 30 * 60 * 1000 });
  return regions;
}

export default defineEndpoint({
  async run() {
    return { regions: await load() };
  },
});
