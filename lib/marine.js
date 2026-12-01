// ═══════════════════════════════════════════════════════════════════════════
// MARITIM BMKG (dataweb.bmkg.go.id/maritim/fisp) — satu tempat untuk:
//   1. daftar kode perairan/pelabuhan (`.json` besar, di-cache di memori proses)
//   2. menentukan wilayah mana yang memuat satu koordinat (titik-dalam-poligon)
//   3. menormalkan dok prakiraan (per jam) ke bentuk gateway kita
//   4. meringkas dok ke bentuk ramah-UI (lib/marine-derive.js, dipakai FE)
//
// Catatan bentuk upstream (diuji 1 Des 2026):
//   • waktu prakiraan UTC `YYYY-MM-DD HH:00 UTC`; `issued` = siklus 12 UTC,
//     `valid_from` = 00 UTC hari berikutnya. Dokumentasi BMKG menyebut "00 UTC"
//     untuk `issued` — itu keliru.
//   • `forecast_day1` = 24 titik per jam; `forecast_day2-4` = 17 titik per 3
//     jam (8 + 8 + 1: hari terakhir hanya 00:00).
//   • satuan: gelombang/pasut meter, angin/gust/arus knot, suhu °C,
//     kelembapan %, jarak pandang km.
//   • geojson menggabungkan 379 polygon perairan + 676 Point pelabuhan dalam
//     satu FeatureCollection — WAJIB difilter per `geometry.type`.
//   • nama field BMKG bilingual `{ id, en }`; yang dipakai di sini `id`.
// ═══════════════════════════════════════════════════════════════════════════
import { maritimFetch } from './upstream.js';

// ponytail: daftar kode & geojson itu statis (berubah saat BMKG menambah
// wilayah, bukan tiap siklus prakiraan) → cache memori proses, TTL panjang.
// Tidak ada cache untuk dok prakiraan: itu data, dan cache data pernah membuat
// perubahan upstream tidak terlihat lalu BE disalahkan (lihat docs/api-contract.md).
const REGISTRY_TTL = 6 * 60 * 60 * 1000;
const memo = new Map();

function memoize(key, load, ttl = REGISTRY_TTL) {
  const hit = memo.get(key);
  if (hit && Date.now() < hit.exp) return hit.data;
  const data = load();
  memo.set(key, { data, exp: Date.now() + ttl });
  // gagal → jangan simpan janji yang ditolak
  data.catch(() => memo.delete(key));
  return data;
}

// ── 1. Daftar kode ────────────────────────────────────────────────────────

/** @typedef {{ code: string; name: string; nameEn: string; region: string; kind: 'perairan' | 'pelabuhan' }} MarineEntry */

/** Ratakan `{ provinsi: { kode: {id,en} } }` jadi baris datar. */
function flatten(grouped) {
  const rows = [];
  for (const [region, codes] of Object.entries(grouped ?? {})) {
    for (const [code, v] of Object.entries(codes ?? {})) {
      rows.push({ code, name: String(v?.id ?? ''), nameEn: String(v?.en ?? ''), region });
    }
  }
  return rows;
}

export function getPerairanList() {
  return memoize('perairan', async () => flatten(await maritimFetch('multi-api/wipro_id-en.json'))
    .map((r) => ({ ...r, kind: 'perairan' })));
}

export function getPelabuhanList() {
  return memoize('pelabuhan', async () => {
    const rows = flatten(await maritimFetch('multi-api/port_id-en.json')).map((r) => ({ ...r, kind: 'pelabuhan' }));
    // Koordinat hanya ada di geojson (`Point` fitur). 4 pelabuhan tidak punya
    // titik → `lat`/`lon` null, bukan 0,0 (0,0 adalah titik di laut lepas).
    const geo = await getGeo();
    const coords = new Map();
    for (const f of geo?.features ?? []) {
      if (f?.geometry?.type !== 'Point') continue;
      const c = f.geometry.coordinates ?? [];
      if (f?.properties?.code) coords.set(String(f.properties.code), { lon: c[0], lat: c[1] });
    }
    return rows.map((r) => ({ ...r, ...(coords.get(r.code) ?? { lat: null, lon: null }) }));
  });
}

export function getGlosarium() {
  return memoize('glosarium', () => maritimFetch('multi-api/glosarium_maritim.json'));
}

/** GeoJSON gabungan polygon perairan + Point pelabuhan (831 KB, gzip). */
export function getGeo() {
  return memoize('geo', () => maritimFetch('multi-api/wilpro_wport_en-id.json'));
}

// ── 2. Wilayah yang memuat satu koordinat ────────────────────────────────

const inRing = (ring, lon, lat) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** Polygon → ring luar saja (lubang diabaikan: cukup untuk "di perairan mana"). */
function ringsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates?.[0]];
  if (geometry.type === 'MultiPolygon') return (geometry.coordinates ?? []).map((p) => p?.[0]);
  return [];
}

/**
 * Cari wilayah perairan yang memuat koordinat. Dipakai karena kode wilayah
 * NEAREST (`api/v1/public/maritim/nearest-location`) masih kode LAMA dan tidak
 * bisa dijembatani lewat nama (2 dari 4 kota gagal dicocokkan).
 * @returns {Promise<{ code: string; name: string } | null>}
 */
export async function findPerairan(lat, lon) {
  const geo = await getGeo();
  for (const f of geo?.features ?? []) {
    if (f?.geometry?.type === 'Point') continue;
    for (const ring of ringsOf(f.geometry)) {
      if (Array.isArray(ring) && ring.length > 2 && inRing(ring, lon, lat)) {
        const p = f.properties ?? {};
        return { code: String(p.ID_MAR ?? ''), name: String(p.perairan?.id ?? p.Met_Area ?? '') };
      }
    }
  }
  return null;
}

/** Titik tengah ring (rata-rata verteks) — cukup untuk memilih yang terdekat. */
function centroidOf(geometry) {
  const ring = ringsOf(geometry).find((r) => Array.isArray(r) && r.length > 2);
  if (!ring) return null;
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return { lon: (Math.min(...lons) + Math.max(...lons)) / 2, lat: (Math.min(...lats) + Math.max(...lats)) / 2 };
}

/**
 * Perairan untuk satu titik: yang MEMUAT titik itu, atau terdekat bila titik
 * ada di darat (Jakarta pusat memang bukan laut → jatuh ke Teluk Jakarta).
 * @returns {Promise<{ code: string; name: string; exact: boolean } | null>}
 */
export async function perairanAt(lat, lon) {
  const exact = await findPerairan(lat, lon);
  if (exact) return { ...exact, exact: true };

  const geo = await getGeo();
  let best = null;
  let bestD = Infinity;
  for (const f of geo?.features ?? []) {
    if (f?.geometry?.type === 'Point') continue;
    const c = centroidOf(f.geometry);
    if (!c) continue;
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
    if (d < bestD) {
      bestD = d;
      const p = f.properties ?? {};
      best = { code: String(p.ID_MAR ?? ''), name: String(p.perairan?.id ?? p.Met_Area ?? '') };
    }
  }
  return best ? { ...best, exact: false } : null;
}

// ── 3. Normalisasi dok prakiraan ─────────────────────────────────────────

/** '2026-11-29 00:00 UTC' → '2026-11-29T00:00:00Z' (biar bisa di-Date) */
const isoUtc = (t) => (String(t ?? '').match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/) ?? []).slice(1).join('T').replace(/$/, ':00Z');

function normalizeSlot(s = {}, docs) {
  const slot = {
    time: isoUtc(s.time),
    weather: String(s.weather ?? ''),
    temp: s.temp_avg ?? null,
    humidity: s.rh_avg ?? null,
    windFrom: String(s.wind_from ?? ''),
    windSpeed: s.wind_speed ?? null,
    windGust: s.wind_gust ?? null,
    waveCat: String(s.wave_cat ?? ''),
    waveHeight: s.wave_height ?? null,
    currentTo: String(s.current_to ?? ''),
    currentSpeed: s.current_speed ?? null,
  };
  // `tides`/`visibility` hanya ada di dok pelabuhan — jangan bikin field
  // bernilai null untuk perairan (pemanggil membedakan dari ada/tidaknya kunci).
  if (docs === 'pelabuhan') {
    slot.tides = s.tides ?? null;
    slot.visibilityKm = s.visibility ?? null;
  }
  return slot;
}

/**
 * Dok prakiraan perairan/pelabuhan → bentuk gateway.
 * Nama field diterjemahkan (`{id,en}` → `name`), satuan TIDAK diubah tetapi
 * dinyatakan di `units` supaya pemanggil tidak menebak (dulu `visibility`
 * dikira meter padahal km).
 */
export function normalizeMarineDoc(doc = {}, kind = 'perairan') {
  const station = doc.nama_stasiun
    ? { name: doc.nama_stasiun, address: doc.alamat_stasiun ?? '', phone: doc.telp_stasiun ?? '', email: doc.email_stasiun ?? '' }
    : null;
  return {
    code: String(doc.code ?? ''),
    name: String(doc.name?.id ?? doc.name ?? ''),
    nameEn: String(doc.name?.en ?? ''),
    kind,
    issued: isoUtc(doc.issued),
    validFrom: isoUtc(doc.valid_from),
    validTo: isoUtc(doc.valid_to),
    forecaster: doc.nama_prakirawan ?? null,
    letterNumber: doc.no_surat ?? null,
    station,
    units: { waveHeight: 'm', tides: 'm', windSpeed: 'knot', windGust: 'knot', currentSpeed: 'knot', temp: 'C', humidity: '%', visibility: 'km' },
    hourly: (doc.forecast_day1 ?? []).map((s) => normalizeSlot(s, kind)),
    threeHourly: (doc['forecast_day2-4'] ?? []).map((s) => normalizeSlot(s, kind)),
  };
}

// ── 4. Peringatan ────────────────────────────────────────────────────────

/** Peringatan gelombang tinggi: `{ regions: { <provinsi>: {...} } }` → datar. */
export function normalizeWaveWarning(raw = {}) {
  const regions = raw.regions ?? {};
  return {
    title: raw.title?.id ?? 'Peringatan Gelombang Tinggi',
    subtitle: raw.subjudul?.id ?? '',
    regions: Object.entries(regions).map(([region, v]) => ({
      region,
      synoptic: v?.synoptic?.id ?? '',
      validFrom: v?.valid_from ?? null,
      validUntil: v?.valid_until ?? null,
      timeZone: v?.time_zone ?? 'WIB',
      // tier: sedang | tinggi | sangat_tinggi | ekstrem → hanya yang berisi
      warnings: Object.entries(v?.warning ?? {})
        .filter(([, list]) => Array.isArray(list) && list.length)
        .map(([tier, list]) => ({ tier, areas: list.map((a) => ({ code: String(a.code ?? ''), name: String(a.id ?? '') })) })),
    })),
  };
}

/** Peringatan banjir pesisir (rob) per kecamatan, 3 hari. */
export function normalizeBanjirRob(raw = {}) {
  return {
    title: raw.title?.id ?? 'Peringatan Dini Banjir Pesisir (Rob)',
    condition: raw.condition?.id ?? '',
    recommendation: raw.recommendation?.id ?? '',
    validity: raw.validity ?? null,
    provinces: (raw.province ?? []).map((p, i) => ({ code: String(raw.idprovince?.[i] ?? ''), name: String(p ?? '') })),
    days: (raw.daily_forecasts ?? []).map((d) => ({
      date: d?.date ?? '',
      areas: Object.values(d?.areas ?? {}).map((a) => ({
        districtCode: String(a.idkecamatan ?? ''),
        district: String(a.kecamatan ?? ''),
        regency: String(a.kabkota ?? ''),
        province: String(a.provinsi ?? ''),
      })),
    })),
  };
}
