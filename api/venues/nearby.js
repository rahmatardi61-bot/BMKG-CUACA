// GET /api/venues/nearby?lat=&lon=&radius=&limit=
// → { venues: [{ id, name, address, lat, lng, activities[], images[], distanceKm }] }
//
// Sumber: BE backoffice `/api/venues/nearby`. Widget "Aktivitas Sekitar" memakai
// endpoint ini untuk daftar tempat; cuaca per tempat tetap dari /api/weather/*.
//
// Yang dinormalkan di sini (jangan dibebankan ke UI):
//   - koordinat: BE baru mengirim `lat`/`lng` langsung; BE lama mengirim
//     `coordinates` [lon, lat] yang harus dibalik. Keduanya diterima, `lat`/`lng`
//     menang kalau ada — jadi perubahan BE tidak membuat semua pin jatuh ke (0,0)
//   - jarak tidak dikirim -> dihitung dari titik pencarian
//   - images[].url sudah URL absolut dari BE (mis. https://assets.<host>/bmkg/…),
//     jadi tidak perlu menyusun base sendiri di sini.
// upgrade: kalau BE menambah endpoint detail venue, endpoint ini cukup diarahkan.
import { defineEndpoint } from '../../lib/endpoint.js';
import { upstreamFail } from '../../lib/http.js';
import { getServiceToken } from '../embed-token.ts';

export const config = { runtime: 'nodejs' };

/** Koordinat venue dari dua bentuk respons BE. Diekspor supaya bisa diperiksa. */
export function pickCoords(v) {
  // urutan array `coordinates` = [bujur, lintang] (GeoJSON), jadi jangan tertukar
  const [cLon, cLat] = Array.isArray(v?.coordinates) ? v.coordinates : [];
  return {
    lat: typeof v?.lat === 'number' ? v.lat : cLat,
    lng: typeof v?.lng === 'number' ? v.lng : cLon,
  };
}

const BACKOFFICE = process.env.BACKOFFICE_URL ?? 'https://backoffice-dev-bmkg.vedata.online';

// Tanpa cache: BE masih sering diubah. Dulu ada Map per koordinat dengan TTL 5
// menit, tapi entri kedaluwarsa tidak pernah dihapus → tumbuh terus selama proses
// hidup. Sekarang tiap permintaan ke BE; biaya satu round-trip, tanpa tebak-tebakan.

const toRad = (d) => (d * Math.PI) / 180;
function distanceKm(aLat, aLon, bLat, bLon) {
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)) * 10) / 10;
}

export default defineEndpoint({
  coordsOptional: true,
  async run({ lat, lon, query }) {
    const radius = Math.min(50000, Math.max(500, Number(query.get('radius')) || 5000));
    const limit = Math.min(30, Math.max(1, Number(query.get('limit')) || 10));
    if (lat == null || lon == null) throw upstreamFail('Butuh lat & lon', 'parameter koordinat tidak lengkap');

    const token = await getServiceToken();
    const url = `${BACKOFFICE}/api/venues/nearby?latitude=${lat}&longitude=${lon}&radius=${radius}&limit=${limit}&offset=0`;
    const call = () => fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    // BE kadang membalas 5xx sesaat; satu percobaan ulang menghindarkan kartu
    // kosong yang tidak perlu (terbukti muncul sekali di trace staging).
    let res = await call();
    if (res.status >= 500) res = await call();
    if (!res.ok) throw upstreamFail('Layanan tempat menolak permintaan', `HTTP ${res.status}`);
    const body = await res.json();
    // BE menghilangkan field `data` bila tidak ada tempat di radius itu
    // (contoh: Semarang -> { status, rows: 0 }). Itu bukan error.
    const raw = Array.isArray(body?.data) ? body.data : [];
    if (raw.length === 0 && body?.rows !== 0 && !Array.isArray(body?.data)) {
      throw upstreamFail('Bentuk respons tempat tidak dikenal', 'data bukan array');
    }

    const venues = raw.map((v) => {
      const { lat: vLat, lng: vLon } = pickCoords(v);
      return {
        id: v.id,
        name: v.name,
        address: v.address ?? '',
        lat: vLat,
        lng: vLon,
        activities: (v.activities ?? []).map((a) => a.name).filter(Boolean),
        images: (v.images ?? []).map((im) => im.url).filter(Boolean),
        distanceKm: lat != null && vLat != null ? distanceKm(lat, lon, vLat, vLon) : null,
      };
    });

    return { venues, count: venues.length };
  },
});
