// GET /api/regions/highlights
// → { regions: [{ name, provinceCode, regencyCode, latitude, longitude }] }
//
// Sumber: BE backoffice `/api/regions/highlights` (10 kota besar). Endpoint ini
// menggantikan daftar kota statis untuk kartu "Kota-Kota Besar".
//
// Kenapa lewat server: base URL BE dan token Keycloak tidak boleh ada di browser.
// Token diambil dengan client_credentials kita sendiri (bukan token user).
// Tanpa cache: BE masih sering diubah, dan cache 30 menit membuat perubahan
// tidak terlihat di network tab (pernah mengecoh saat mengecek respons BE).
import { defineEndpoint } from '../../lib/endpoint.js';
import { upstreamFail } from '../../lib/http.js';
import { getServiceToken } from '../embed-token.ts';

export const config = { runtime: 'nodejs' };

const BACKOFFICE = process.env.BACKOFFICE_URL ?? 'https://backoffice-dev-bmkg.vedata.online';

async function load() {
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
  return regions;
}

export default defineEndpoint({
  async run() {
    return { regions: await load() };
  },
});
