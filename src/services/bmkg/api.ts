// Klien API cuaca.bmkg.go.id
// - /api/df/* WAJIB proxy: tanpa CORS (+butuh Referer yang terlarang di-set browser)
// - /api/public/* + /api/v1/public/* WAJIB proxy: 401 tanpa x-public-token, dan token
//   hanya bisa diekstrak server-side dari HTML upstream (diblok CORS di browser)
// - /blog/wp-json/* + /alerts (RSS www.bmkg.go.id) WAJIB proxy: tanpa CORS
// - /api/presentwx/*, /api/v1/sunset, /api/v1/tcwc/*, api.bmkg.go.id
//   → direct (ACAO *), sudah diverifikasi

// Mode akses via env VITE_BMKG_PROXY (build-time):
//   (kosong)          → otomatis: dev = path-style (vite proxy), prod = '/api/bmkg' (function)
//   '/api/bmkg' dsb.  → paksa base proxy tertentu
//   'direct'          → TANPA proxy: langsung https://cuaca.bmkg.go.id/<path>
//                       (host khusus tetap diarahkan: alerts→www., event→publik.
//                        — sama seperti routing di api/bmkg.ts).
//                       Catatan: df/public/blog/alerts tidak punya CORS / butuh header
//                       khusus → gagal di browser → fallback mock (untuk eksperimen,
//                       bukan produksi).
// Override per-sesi via query (pola VITE_API_MARKER) — buat komparasi 2 tab di
// devtools: tab normal (proxy) vs tab ?direct=1 (lihat mana yang kena blok CORS)
const QUERY_MODE = /[?&]direct=1/.test(window.location.search) ? 'direct'
  : /[?&]proxy=1/.test(window.location.search) ? 'proxy' : '';
const PROXY_RAW = QUERY_MODE || import.meta.env.VITE_BMKG_PROXY || (import.meta.env.DEV ? 'dev' : '');
const PROXY_MODE = PROXY_RAW.toLowerCase();
// base default = route function /api/bmkg; env berawalan '/' dipakai apa adanya
const PROXY_BASE = PROXY_MODE === 'dev' || PROXY_MODE === 'direct' ? ''
  : PROXY_RAW.startsWith('/') ? PROXY_RAW : '/api/bmkg';
export const BMKG_BASE = 'https://cuaca.bmkg.go.id';

/** Static client key (dari __NUXT_DATA__ baseline — publik milik situs BMKG) */
import { getToken } from '../embedToken'
import { traceId } from '../trace';

export const BMKG_API_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjFjNWFkZWUxYzY5MzM0NjY2N2EzZWM0MWRlMjBmZWZhNDcxOTNjYzcyZDgwMGRiN2ZmZmFlMWVhYjcxZGYyYjQiLCJpYXQiOjE3MDE1ODMzNzl9.D1VNpMoTUVFOUuQW0y2vSjttZwj0sKBX33KyrkaRMcQ';

const TIMEOUT_MS = 10000;

/** Proxy /api/bmkg dijaga token Keycloak → sertakan Authorization hanya di jalur itu. */
async function withAuth(url: string, headers: Record<string, string>): Promise<Record<string, string>> {
  if (!url.startsWith('/api/bmkg')) return headers;
  const token = await getToken().catch(() => '');
  if (!token) throw new Error('Token akses tidak tersedia');
  return { ...headers, Authorization: `Bearer ${token}` };
}

async function request(url: string, headers: Record<string, string> = {}): Promise<Response> {
  // dev-only: permudah membaca — request via proxy localhost dicetak sebagai URL upstream aslinya
  if (import.meta.env.DEV && url.startsWith('/')) {
    console.info(`[BMKG API] ${BMKG_BASE}${url}`);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: await withAuth(url, headers), signal: ctrl.signal });
    if (!res.ok) throw new Error(`BMKG ${res.status} ${url}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/** GET ke proxy dengan token (untuk pemanggil yang tidak memakai getJson). */
export async function proxiedFetch(url: string): Promise<Response> {
  return fetch(url, { headers: await withAuth(url, { Accept: 'application/json' }) });
}

/** GET dengan retry sekali (network flake) */
async function getJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  try {
    return (await (await request(url, headers)).json()) as T;
  } catch (e) {
    return (await (await request(url, headers)).json()) as T;
  }
}

const qs = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');

/**
 * URL lewat proxy.
 * - dev   → path-style: `/api/df/...` (prefix vite proxy = segmen pertama path)
 * - prod  → `/api/bmkg?path=<encoded>&<query>` → Vercel function api/bmkg.ts / server.mjs
 *   (route polos sesuai nama file, tanpa catch-all)
 */
/** Host upstream untuk sebuah path — cerminan routing di api/bmkg.ts. */
function upstreamUrl(p: string): string {
  const host = p.startsWith('alerts/') ? 'https://www.bmkg.go.id'
    : p.startsWith('event/') ? 'https://publik.bmkg.go.id'
    : 'https://cuaca.bmkg.go.id';
  return `${host}/${p}`;
}

/**
 * URL untuk family yang butuh proxy.
 * - 'dev'    → `/event/...` (prefix = segmen pertama path, ditangani vite proxy)
 * - 'proxy'  → `/api/bmkg?path=<encoded>` (api/bmkg.ts di Vercel / server.mjs)
 * - 'direct' → langsung upstream, tanpa header khusus (lihat komentar di atas)
 * Prioritas: query (?direct=1/?proxy=1) > env VITE_BMKG_PROXY > otomatis.
 */
export function bmkgProxied(path: string): string {
  const p = path.replace(/^\//, '');
  if (PROXY_MODE === 'direct') return upstreamUrl(p);
  if (PROXY_MODE === 'dev') return `/${p}`;
  return `${PROXY_BASE}?path=${encodeURIComponent(p)}`;
}

if (QUERY_MODE) console.info(`[BMKG API] mode override via query → ${PROXY_MODE}`);

function proxiedUrl(path: string, params: Record<string, string | number | undefined> = {}): string {
  const base = bmkgProxied(path);
  const q = qs(params);
  return q ? `${base}${base.includes('?') ? '&' : '?'}${q}` : base;
}

/**
 * Lewat proxy — dipakai untuk family yang butuh header khusus:
 * /api/df/*, /api/public/*, /api/v1/public/*, /blog/wp-json/*, /alerts
 */
export function bmkgProxy<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  return getJson<T>(proxiedUrl(path, params));
}

/**
 * Direct dari browser (ACAO *): /api/presentwx/* dan /api/v1/* (butuh X-API-KEY).
 */
export function bmkgDirect<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const q = qs(params);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (path.startsWith('api/v1/')) headers['X-API-KEY'] = BMKG_API_KEY;
  return getJson<T>(`${BMKG_BASE}/${path.replace(/^\//, '')}${q ? `?${q}` : ''}`, headers);
}

/**
 * Nowcast RSS (peringatan dini cuaca) — host `www.bmkg.go.id`, TIDAK punya header
 * CORS → lewat proxy (dev: vite `/alerts`; prod: api/bmkg.ts?path=alerts/…).
 */
export function bmkgNowcastRss(): Promise<string> {
  return request(bmkgProxied('alerts/nowcast/id')).then(r => r.text());
}

// ── Endpoint berbentuk normal ────────────────────────────────────────────────
// Dashboard & widget TIDAK lagi memanggil path upstream BMKG. Nama & bentuk
// field di sini sama dengan kontrak partner (docs/api-contract.md), jadi kalau
// kontrak berubah, produk kita ikut berubah — itu yang membuat kontrak teruji
// oleh pemakaian sendiri, bukan cuma janji di dokumen.
import type {
  ApiAlerts,
  ApiAmendment,
  ApiAviationMetar,
  ApiAviationSigmet,
  ApiAviationSummary,
  ApiAviationTaf,
  ApiCurrent,
  ApiCyclones,
  ApiForecast,
  ApiMarineNearest, ApiMarineRegions, ApiMarinePorts, ApiMarineDoc, ApiMarineWarnings,
  ApiNews,
  ApiNowcast,
  ApiRegionHighlights,
  ApiVenuesNearby,
  ApiSunTimes,
  ApiWeeklyTemp,
} from '../../types/api';

/** GET ke endpoint /api/* dengan token (gerbangnya sama dengan proxy lama). */
async function apiGet<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const q = qs(params);
  const url = `${path}${q ? `?${q}` : ''}`;
  const token = await getToken().catch(() => '');
  if (!token) throw new Error('Token akses tidak tersedia');
  if (import.meta.env.DEV) console.info(`[BMKG API] ${url}`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'X-B3-TraceId': traceId(), // satu trace per page load, bukan per request
      },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`API ${res.status} ${path}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  forecast: (lat: number, lon: number) => apiGet<ApiForecast>('/api/weather/forecast', { lat, lon }),
  current: (lat: number, lon: number) => apiGet<ApiCurrent>('/api/weather/current', { lat, lon }),
  region: (lat: number, lon: number) => apiGet<{ region: ApiForecast['region'] }>('/api/geo/region', { lat, lon }),
  alerts: (lat: number, lon: number) => apiGet<ApiAlerts>('/api/weather/alerts', { lat, lon }),
  nowcast: (province: string) => apiGet<ApiNowcast>('/api/weather/nowcast', { province }),
  weeklyTemp: (lat: number, lon: number) => apiGet<ApiWeeklyTemp>('/api/weather/weekly-temperature', { lat, lon }),
  cyclones: () => apiGet<ApiCyclones>('/api/weather/cyclones'),
  amendment: (lat: number, lon: number) => apiGet<ApiAmendment>('/api/weather/amendment', { lat, lon }),
  sunTimes: (lat: number, lon: number) => apiGet<ApiSunTimes>('/api/weather/sun-times', { lat, lon }),
  marineNearest: (lat: number, lon: number) => apiGet<ApiMarineNearest>('/api/marine-weather/nearest', { lat, lon }),

  // ── Maritim (dataweb.bmkg.go.id/maritim/fisp) ──────────────────────────
  /** Daftar 379 wilayah perairan, atau `q` untuk mencari. Tanpa argumen: semua. */
  marineRegions: (p: { q?: string } = {}) => apiGet<ApiMarineRegions>('/api/marine/regions', p),
  /** Wilayah perairan untuk satu titik (memuat titik itu, atau terdekat). */
  marineRegionAt: (lat: number, lon: number) => apiGet<ApiMarineRegions>('/api/marine/regions', { lat, lon }),
  /** Prakiraan per jam satu wilayah perairan. */
  marineRegion: (code: string) => apiGet<{ region: ApiMarineDoc }>('/api/marine/region', { code }),
  /** Daftar 680 pelabuhan, atau `q` untuk mencari. */
  marinePorts: (p: { q?: string } = {}) => apiGet<ApiMarinePorts>('/api/marine/ports', p),
  /** Pelabuhan terdekat + dok penuh (pasut & jarak pandang). */
  marinePortNearby: (lat: number, lon: number) => apiGet<ApiMarinePorts>('/api/marine/ports', { lat, lon }),
  /** Satu pelabuhan (pasut hanya ada di sini). */
  marinePort: (code: string) => apiGet<{ port: ApiMarineDoc }>('/api/marine/port', { code }),
  /** Peringatan gelombang tinggi + banjir rob. */
  marineWarnings: () => apiGet<ApiMarineWarnings>('/api/marine/warnings'),
  /** GeoJSON 379 polygon perairan + 676 Point pelabuhan (satu koleksi). */
  marineGeo: () => apiGet<{ type: string; features: Array<{ type: string; geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }> }>('/api/marine/geo'),
  news: () => apiGet<ApiNews>('/api/news'),
  regionHighlights: () => apiGet<ApiRegionHighlights>('/api/regions/highlights'),
  /** METAR terakhir: pilih stasiun lewat `icao`, atau `lat`/`lon` (bandara terdekat). */
  aviationMetar: (p: { icao?: string; lat?: number; lon?: number }) =>
    apiGet<ApiAviationMetar>('/api/aviation/metar', p),
  /** Semua bandara dalam satu panggilan (1 permintaan upstream untuk 22 stasiun). */
  aviationSummary: () => apiGet<ApiAviationSummary>('/api/aviation/summary'),
  /** TAF (prakiraan terminal) yang berlaku sekarang, sudah diurai per periode. */
  aviationTaf: (p: { icao?: string; lat?: number; lon?: number }) =>
    apiGet<ApiAviationTaf>('/api/aviation/taf', p),
  /** SIGMET yang berlaku sekarang. Tanpa `fir` = seluruh Indonesia. */
  aviationSigmet: (fir?: string) => apiGet<ApiAviationSigmet>('/api/aviation/sigmet', { fir }),
  venuesNearby: (lat: number, lon: number, radius = 5000, limit = 10) =>
    apiGet<ApiVenuesNearby>('/api/venues/nearby', { lat, lon, radius, limit }),
  forecastOfficial: (adm4: string) => apiGet<ApiForecast>('/api/weather/forecast-official', { adm4 }),
  districtWeather: (kind: 'darat' | 'kereta' = 'darat') =>
    apiGet<{
      file: string;
      stations: Array<{
        province: string; wilayah: string; district: string; lat: number; lon: number;
        observation: { humidity: number; temp: number; conditionCode: string; windDirection: string; windSpeed: number };
      }>;
    }>('/api/geo/district-weather', { kind }),
};
