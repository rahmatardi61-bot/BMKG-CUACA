// BMKG Open Data resmi (11 Sep 2026) — knowledge base partner:
//   - dataweb.bmkg.go.id/maritim/fisp → lewat gateway /api/marine/* (TANPA CORS)
//   - publik.bmkg.go.id/event/source/dwt/* → tanpa CORS (lewat proxy: dev vite /event,
//     prod /api-bmkg?path=event%2F… — lihat bmkgProxied di api.ts)
// Semua fetch module-cached; dipakai TransportWeather/LandBased/WaveRadar/MarineMap/Advisor.

import { api } from './api';

// Maritim: SELURUH data lewat gateway (/api/marine/*). Basis lama
// maritim.bmkg.go.id/public_api hanya menjawab 302 ke /apidoc sejak 1 Des 2026;
// basis resminya sekarang dataweb.bmkg.go.id/maritim/fisp (lihat docs/penjelas/maritim.md).
// Cache 30 menit di memori browser DIPERTAHANKAN hanya untuk dok prakiraan
// (data, bukan kredensial) — tapi TTL-nya pendek supaya perubahan upstream cepat
// terlihat, dan dok yang sama tidak diambil ulang saat halaman berpindah tab.
const CACHE_TTL = 10 * 60 * 1000;
const cache = new Map<string, { data: unknown; at: number }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.data as T;
  try {
    const data = await load();
    cache.set(key, { data, at: Date.now() });
    return data;
  } catch {
    return null; // caller handles fallback
  }
}

// ── MARITIM (lewat gateway) ────────────────────────────────────────────────

export interface MarineSlot {
  time: string;
  weather: string;
  temp: number | null;
  humidity: number | null;
  windFrom: string;
  windSpeed: number | null;
  windGust: number | null;
  waveCat: string;
  waveHeight: number | null;
  currentTo: string;
  currentSpeed: number | null;
  /** pelabuhan saja — pasut per jam, meter */
  tides?: number | null;
  /** pelabuhan saja — jarak pandang, KILOMETER */
  visibilityKm?: number | null;
}

export interface MarineDoc {
  code: string;
  name: string;
  nameEn: string;
  kind: 'perairan' | 'pelabuhan';
  issued: string;
  validFrom: string;
  validTo: string;
  forecaster: string | null;
  hourly: MarineSlot[];
  threeHourly: MarineSlot[];
}

/** daftar 379 wilayah perairan (kode baru M.01 / P.J.03) */
export async function getPerairanList(): Promise<Array<{ code: string; name: string; region: string }> | null> {
  return cached('maritim:perairan:list', async () => (await api.marineRegions()).regions ?? []);
}

/** dok prakiraan satu wilayah perairan, per jam */
export async function getPerairanByCode(code: string): Promise<MarineDoc | null> {
  if (!code) return null;
  return cached(`maritim:perairan:${code}`, async () => (await api.marineRegion(code)).region);
}

/** wilayah perairan untuk satu titik (memuat titik itu, atau terdekat) */
export async function perairanAt(lat: number, lng: number): Promise<{ code: string; name: string } | null> {
  try {
    const r = await api.marineRegionAt(lat, lng);
    return r.region ? { code: r.region.code, name: r.region.name } : null;
  } catch {
    return null;
  }
}

/**
 * Kategori gelombang per kode wilayah ('P.J.03').
 * ponytail: basis lama punya SATU bulk (`overview/gelombang.json` → today/h2/h3);
 * dataweb tidak punya padanannya — kategori kini menempel per dok, jadi peta
 * harus mengambil dok per wilayah yang terlihat.
 */
export interface WaveOverviewEntry {
  waveCat?: string;
  waveHeight?: number;
}

export async function getOverviewGelombangTyped(): Promise<Record<string, WaveOverviewEntry> | null> {
  return null; // diisi per wilayah oleh MarineMap (lihat loadWaveFor)
}

/** geojson gabungan: 379 polygon perairan + 676 Point pelabuhan */
export async function getWilayahPerairanGeo(): Promise<{ features: Array<{ type: string; geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }> } | null> {
  return cached('maritim:geo', () => api.marineGeo());
}

/**
 * Kategori gelombang per kode wilayah — SATU request.
 * ponytail: kategori per wilayah ada di dok masing-masing, jadi "semua wilayah"
 * berarti 379 request. Yang diambil di sini hanya wilayah BERPERINGATAN
 * (wave-warning.json, 1 request, resmi) — itu juga yang berguna di peta.
 * Wilayah tanpa peringatan tidak diwarnai (abu netral), bukan dianggap tenang.
 */
export async function getWaveCats(): Promise<Record<string, string>> {
  return (await cached('maritim:wave-warning', () => api.marineWarnings()))?.wave?.regions
    ?.flatMap((r) => r.warnings.flatMap((tier) =>
      tier.areas.map((a) => [a.code, tierLabel(tier.tier)] as const)))
    .reduce<Record<string, string>>((acc, [code, cat]) => {
      if (code && cat) acc[code] = cat;
      return acc;
    }, {}) ?? {};
}

/** tier dataweb (sedang|tinggi|sangat_tinggi|ekstrem) → label kategori glosarium */
export function tierLabel(tier: string): string {
  return ({ sedang: 'Sedang', tinggi: 'Tinggi', sangat_tinggi: 'Sangat tinggi', ekstrem: 'Ekstrem' })[tier] ?? '';
}

export const WAVE_CAT_MID: Record<string, number> = {
  'tenang': 0.3, 'rendah': 0.9, 'sedang': 1.9, 'tinggi': 3.2,
  'sangat tinggi': 5.0, 'ekstrem': 7.5, 'sangat ekstrem': 10.0,
};

/** slot "hari ini" dok maritim: titik terdekat ke sekarang, atau titik pertama */
export function currentSlot(doc: MarineDoc | null): MarineSlot | null {
  const slots = doc?.hourly ?? [];
  return slots.find((s) => Date.parse(s.time) >= Date.now() - 3600_000) ?? slots[0] ?? null;
}

// ─ MARITIM pelabuhan (680 baris, 676 berkoordinat) ─────────────────────────

export interface PelabuhanInfo {
  code: string;
  name: string;
  region: string;
  lat: number | null;
  lon: number | null;
}

export async function getPelabuhanList(): Promise<PelabuhanInfo[] | null> {
  return cached('maritim:pelabuhan:list', async () =>
    ((await api.marinePorts()).ports ?? []).map((p) => ({
      code: p.code,
      name: p.name,
      region: p.region,
      lat: p.lat ?? null,
      lon: p.lon ?? null,
    })));
}

/** dok pelabuhan: SATU-SATUNYA sumber pasut (`tides`, meter) di API maritim */
export async function getPelabuhanByCode(code: string): Promise<MarineDoc | null> {
  if (!code) return null;
  return cached(`maritim:pelabuhan:${code}`, async () => (await api.marinePort(code)).port);
}

/** pelabuhan terdekat dari satu titik (koordinat dari geojson Point) */
export async function getNearestPelabuhan(lat: number, lon: number): Promise<MarineDoc | null> {
  try {
    return (await api.marinePortNearby(lat, lon)).port ?? null;
  } catch {
    return null;
  }
}

/**
 * Data maritim satu titik untuk kartu transport + drawer advisor.
 * `region` = dok perairan (cuaca, suhu, RH, angin, arus, gelombang);
 * `port` = pelabuhan terdekat, satu-satunya sumber jarak pandang & pasut.
 */
export interface MaritimLive {
  waveDesc: string;
  waveCat: string;
  warningDesc: string;
  wilpel: string;
  code: string;
  region: MarineSlot;
  port: {
    code: string;
    name: string;
    slot: MarineSlot;
    tideMin: number | null;
    tideMax: number | null;
  } | null;
}

/**
 * Rakit data maritim untuk satu titik: dok perairan + pelabuhan terdekat.
 * Dipakai dashboard (App.vue) DAN widget embed — satu jalur, satu bentuk.
 */
export async function loadMaritimLive(lat: number, lon: number): Promise<MaritimLive | null> {
  const [wilayah, portDoc] = await Promise.all([perairanAt(lat, lon), getNearestPelabuhan(lat, lon)]);
  if (!wilayah) return null;
  const doc = await getPerairanByCode(wilayah.code);
  const region = currentSlot(doc);
  if (!region) return null;
  const portSlot = currentSlot(portDoc);
  const tides = (portDoc?.hourly ?? [])
    .map((x) => x.tides)
    .filter((v): v is number => typeof v === 'number');
  return {
    waveDesc: region.waveHeight != null ? `Gelombang ${region.waveHeight} m` : 'Gelombang terpantau',
    waveCat: region.waveCat || '',
    warningDesc: '',
    wilpel: wilayah.name,
    code: wilayah.code,
    region,
    port: portDoc && portSlot ? {
      code: portDoc.code,
      name: portDoc.name,
      slot: portSlot,
      tideMin: tides.length ? Math.min(...tides) : null,
      tideMax: tides.length ? Math.max(...tides) : null,
    } : null,
  };
}

// ── DWT (angin/cuaca per kecamatan & stasiun kereta) ────────────────────────

/** satu stasiun DWT dari bentuk normal /api/geo/district-weather */
export interface DwtWeather {
  lat: number; lng: number; kecamatan: string; wilayah: string;
  humidity: number; temp: number; kodeCuaca: string; windSpeed: number; windDir: string;
}

/** satu stasiun dari /api/geo/district-weather */
type ApiStation = {
  province: string; wilayah: string; district: string; lat: number; lon: number;
  observation: { humidity: number; temp: number; conditionCode: string; windDirection: string; windSpeed: number };
};

/** Stasiun DWT terbaru lewat gateway (/api/geo/district-weather). */
async function fetchDwtStations(kind: 'Darat' | 'Kereta'): Promise<ApiStation[]> {
  const rows = await cached<ApiStation[]>(`dwt-${kind}-${new Date().toISOString().slice(0, 13)}`, async () => {
    const res = await api.districtWeather(kind === 'Kereta' ? 'kereta' : 'darat');
    return res.stations ?? [];
  });
  return rows ?? [];
}

/** stasiun terdekat dari sebuah titik; `maxDeg` membatasi jarak (derajat) */
async function nearestStation(kind: 'Darat' | 'Kereta', lat: number, lng: number, maxDeg: number): Promise<DwtWeather | null> {
  const stations = await fetchDwtStations(kind);
  if (!stations.length) return null;
  let best: { s: ApiStation; d: number } | null = null;
  for (const s of stations) {
    if (typeof s.lat !== 'number' || typeof s.lon !== 'number') continue;
    const d = (s.lat - lat) ** 2 + (s.lon - lng) ** 2;
    if (!best || d < best.d) best = { s, d };
  }
  if (!best || best.d > maxDeg ** 2) return null;
  const st = best.s;
  return {
    lat: st.lat, lng: st.lon,
    kecamatan: st.district, wilayah: st.wilayah,
    humidity: st.observation.humidity, temp: st.observation.temp,
    kodeCuaca: st.observation.conditionCode,
    windSpeed: st.observation.windSpeed, windDir: st.observation.windDirection,
  };
}

/** cuaca DWT stasiun terdekat dari titik (jarak maks 2°) */
export async function dwtWeatherAt(lat: number, lng: number): Promise<DwtWeather | null> {
  return nearestStation('Darat', lat, lng, 2);
}

/** status transport dari kode cuaca DWT */
export function kodeToStatus(kode: string): 'Aman' | 'Waspada' | 'Awas' {
  const k = parseInt(kode) || 0;
  if (k <= 4) return 'Aman';      // cerah - berawan tebal
  if (k <= 8) return 'Waspada';   // kabut/gerimis (visibilitas ↓)
  return 'Awas';                  // hujan lokal ke atas
}

/** doc perairan stasiun kereta terdekat (178 stasiun, hanya Jawa) */
/** stasiun kereta terdekat (hanya Jawa, jarak maks 0.5°) */
export async function dwtKeretaAt(lat: number, lng: number): Promise<DwtWeather | null> {
  return nearestStation('Kereta', lat, lng, 0.5);
}

/** centroid polygon geojson (rata-rata titik ring pertama) — cukup untuk peta zona */
export function geoCentroid(feature: { geometry: { coordinates: unknown } }): { lat: number; lng: number } | null {
  const c = feature.geometry.coordinates as unknown;
  // Polygon: [[ring]]; MultiPolygon: [[[ring]]]
  const first = Array.isArray(c) ? (c as unknown[])[0] : null;
  const second = Array.isArray(first) ? (first as unknown[])[0] : null;
  const ring = (Array.isArray(second) && Array.isArray((second as unknown[])[0]) ? second : first) as number[][] | null;
  if (!ring?.length || typeof ring[0][0] !== 'number') return null;
  let sx = 0, sy = 0;
  for (const p of ring) { sx += p[0]; sy += p[1]; }
  return { lat: sy / ring.length, lng: sx / ring.length };
}
