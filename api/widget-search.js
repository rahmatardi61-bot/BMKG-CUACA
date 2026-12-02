// ═══════════════════════════════════════════════════════════════════════════
// PENCARIAN LOKASI (dijaga token) — sumber: API BMKG sendiri
// ---------------------------------------------------------------------------
// GET /api/widget-search?q=sleman        Authorization: Bearer <jwt>
// → { items: [{ name, region, lat, lon, adm4, source }] }
//
// Sumber: https://cuaca.bmkg.go.id/api/df/v1/adm/search?keyword=…  (desa/
// kelurahan resmi BMKG, lengkap adm1–adm4 + koordinat + timezone). Satu domain
// dengan sumber cuaca lain, bukan www.bmkg.go.id.
//
// Endpoint itu menolak (403) tanpa header `Referer: https://cuaca.bmkg.go.id/`;
// tidak ada `x-api-key`, tidak ada HTML yang perlu di-scrape. Versi sebelumnya
// memakai www.bmkg.go.id/api/cuaca/search yang menuntut x-api-key hasil scrape
// halaman — sejak www dipagari challenge Cloudflare, jalur itu mati dan
// pencarian hanya menyisakan daftar kota kita.
//
// Kenapa tetap diproksi: browser partner tidak bisa mengirim Referer milik
// cuaca.bmkg.go.id, dan permintaan lintas origin dari domain partner tidak
// membawa Referer yang diharapkan.
//
// Kalau BMKG gagal, daftar kota kita (lib/cities.js) tetap dijadikan hasil
// supaya kolom pencarian tidak mati total.
// ═══════════════════════════════════════════════════════════════════════════
import { bearer, verifyJwt } from '../lib/jwt.js';
import { CITIES } from '../lib/cities.js';

export const config = { runtime: 'nodejs' };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'no-store',
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const BMKG_SEARCH = 'https://cuaca.bmkg.go.id/api/df/v1/adm/search';

// Tanpa cache respons: hasil pencarian selalu diambil baru. Tidak ada
// kredensial yang perlu disimpan — cukup Referer, dan itu selalu sama.

async function fromBmkg(q) {
  const res = await fetch(`${BMKG_SEARCH}?keyword=${encodeURIComponent(q)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://cuaca.bmkg.go.id/' },
  });
  if (res.status === 403) {
    // Referer ditolak → jalur ini berubah; sebut apa adanya, jangan diam.
    throw new Error('pencarian BMKG menolak Referer (403)');
  }
  if (!res.ok) throw new Error(`pencarian BMKG ${res.status}`);
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    name: r.desa || r.kecamatan || r.kotkab || q,
    region: [r.kecamatan, r.kotkab, r.provinsi].filter(Boolean).join(', '),
    lat: Number(r.lat),
    lon: Number(r.lon),
    adm4: r.adm4 || null,
    source: 'bmkg',
  }));
}

function fromLocal(q) {
  const needle = q.toLowerCase();
  return CITIES.filter((c) => c.name.toLowerCase().includes(needle)).map((c) => ({
    name: c.name,
    region: 'Kota yang didukung widget',
    lat: c.lat,
    lon: c.lon,
    adm4: null,
    source: 'bmkg-cities',
  }));
}

async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const token = bearer(req);
  if (!token) return json({ error: 'Tidak diotorisasi', reason: 'header Authorization: Bearer <jwt> wajib' }, 401);
  const res = await verifyJwt(token);
  if (!res.ok) return json({ error: 'Token tidak sah', reason: res.reason ?? 'ditolak' }, 401);

  const q = (new URL(req.url).searchParams.get('q') ?? '').trim();
  if (q.length < 2) return json({ items: [], reason: 'query minimal 2 karakter' });

  const local = fromLocal(q);

  try {
    const online = await fromBmkg(q);
    // buang duplikat nama yang sudah ada di daftar lokal
    const seen = new Set(local.map((i) => i.name.toLowerCase()));
    const items = online.filter((i) => i.name && !seen.has(i.name.toLowerCase()));
    return json({ items: [...local, ...items] });
  } catch (e) {
    // Jangan gagal total: daftar kota kita tetap berguna walau BMKG menolak.
    return json({
      items: local,
      warning: `pencarian BMKG gagal: ${String(e instanceof Error ? e.message : e).slice(0, 120)}`,
    });
  }
}

export default { fetch: handle };
