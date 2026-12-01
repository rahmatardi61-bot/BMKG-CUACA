// ═══════════════════════════════════════════════════════════════════════════
// Bentuk respons /api/* (lihat docs/api-contract.md).
//
// Ini BUKAN bentuk BMKG. Dashboard & widget memakai tipe ini, jadi nama field
// di sini = nama field di kontrak partner. Kalau salah satu berubah, dua
// pemakai ikut berubah — itu memang tujuannya (satu kebenaran).
// ═══════════════════════════════════════════════════════════════════════════

export interface ApiRegion {
  province: string;
  city: string;
  district: string;
  village: string;
  codes: { adm1: string; adm2: string; adm3: string; adm4: string };
  lat: number;
  lon: number;
  timezone?: string;
  distanceKm?: number;
}

export interface ApiHour {
  date: string;
  time: string;
  temp: number;
  /** 0–100 INTENSITAS hujan (mm × 20), bukan peluang hujan — lihat kontrak */
  precipitation: number;
  condition: string;
  humidity: number;
  windSpeed: number;
  windDirection: string;
  windDirectionDeg: number;
  /** null = BMKG tidak mengirim data, bukan "0 km" */
  visibility: number | null;
}

export interface ApiForecast {
  region: ApiRegion;
  hours: ApiHour[];
}

export interface ApiCurrent {
  region: ApiRegion;
  observation: ApiHour & {
    /** TURUNAN — bukan data BMKG (heat index kasar, UV dari tutupan awan) */
    derived: { feelLike: number; uvIndex: number };
  };
}

export interface ApiAlerts {
  alerts: Array<{ day: string; severity: string; description: string }>;
}

export interface ApiNowcast {
  total: number;
  alerts: Array<{ id: string; severity: string; title: string; description: string; region: string; date: string }>;
}

export interface ApiWeeklyTemp {
  daily: Array<{ date: string; temperature: number }>;
  weekly: Array<{ date: string; temperature: number }>;
}

export interface ApiCyclones {
  cyclones: Array<{ id: string | null; title: string | null; bulletin: string | null; gale: string[] }>;
}

export interface ApiSunTimes {
  date: string;
  timezone: string;
  sunrise: string;
  sunset: string;
  firstLight: string | null;
  lastLight: string | null;
  moonrise: string | null;
  moonset: string | null;
  moonPhase: string | null;
  moonIllumination: string | null;
}

export interface ApiRegionHighlights {
  regions: Array<{
    name: string;
    provinceCode: string;
    regencyCode: string;
    latitude: number;
    longitude: number;
  }>;
}

export interface ApiVenue {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  activities: string[];
  images: string[];
  distanceKm: number | null;
}

export interface ApiVenuesNearby {
  venues: ApiVenue[];
  count?: number;
}

export interface ApiMarineNearest {
  marine: { code: string; name: string; wilayah: string; geometry: unknown };
}

export interface ApiAmendment {
  region: ApiRegion;
  count: number;
  items: unknown[];
}

export interface ApiNews {
  videos: Array<{ title: string; url: string; thumbnail: string | null }>;
  posts: Array<{
    id: number | null;
    date: string;
    category: string;
    title: string;
    summary: string;
    imageUrl: string | null;
    link: string | null;
  }>;
  warnings: string[];
}

export interface ApiMetar {
  type: 'METAR' | 'SPECI';
  station: string;
  /** true bila laporan bertanda COR (koreksi dari laporan sebelumnya). */
  corrected: boolean;
  dayHourMin: string;
  wind: {
    dirDeg: number | null; speedKt: number | null; gustKt: number | null;
    variable: boolean; dirFromDeg: number | null; dirToDeg: number | null;
  } | null;
  visibilityM: number | null;
  visibilityOrMore: boolean;
  cavok: boolean;
  weather: string[];
  recentWeather: string[];
  clouds: Array<{ cover: string; baseFt: number | null }>;
  ceilingFt: number | null;
  tempC: number | null;
  dewpointC: number | null;
  qnhHpa: number | null;
  trend: string | null;
  /** null = stasiun tidak melaporkan visibilitas/awan, kategori tidak bisa ditentukan. */
  category: 'VFR' | 'MVFR' | 'IFR' | 'LIFR' | null;
  raw: string;
}

export interface ApiAviationMetar {
  station: { icao: string; name: string; city: string; lat: number; lon: number; distanceKm: number | null };
  observedAt: string | null;
  /** false = tidak ada bandara dalam 100 km; angka bandara sengaja tidak dikirim. */
  withinRange?: boolean;
  metar: ApiMetar | null;
  /** SPECI terakhir (laporan khusus saat kondisi berubah). null = tidak ada. */
  speci: { observedAt: string | null; metar: ApiMetar | null } | null;
  note?: string;
  source: string;
}

export interface ApiSigmetBulletin {
  fir: string | null;
  sequence: string | null;
  code: 'WS' | 'WC' | 'WV' | null;
  phenomenon: string;
  danger: boolean;
  levels: string[];
  validFrom: string | null;
  validUntil: string | null;
  text: string;
}

export interface ApiTafChange {
  kind: 'TEMPO' | 'BECMG' | 'INTER' | 'FM';
  probability: string | null;
  from: string | null;
  to: string | null;
  wind: { dirDeg: number | null; speedKt: number | null; gustKt: number | null; variable: boolean } | null;
  visibilityM: number | null;
  weather: string[];
  clouds: Array<{ cover: string; baseFt: number | null }>;
  ceilingFt: number | null;
}

export interface ApiAviationTaf {
  station: { icao: string; name: string; city: string; lat: number; lon: number; distanceKm: number | null };
  issuedAt: string | null;
  validFrom: string | null;
  validUntil: string | null;
  withinRange?: boolean;
  taf: {
    station: string;
    validFrom: string | null;
    validUntil: string | null;
    base: {
      wind: ApiTafChange['wind'];
      visibilityM: number | null;
      weather: string[];
      clouds: Array<{ cover: string; baseFt: number | null }>;
      ceilingFt: number | null;
    };
    changes: ApiTafChange[];
    raw: string;
  } | null;
  note?: string;
  source: string;
}

export interface ApiAviationStationRow {
  icao: string; name: string; city: string; lat: number; lon: number;
  observedAt: string | null;
  category: 'VFR' | 'MVFR' | 'IFR' | 'LIFR' | null;
  visibilityM: number | null;
  windKt: number | null;
  weather: string[];
  ceilingFt: number | null;
  speciAt: string | null;
}

export interface ApiAviationSummary {
  count: number;
  withData: number;
  stations: ApiAviationStationRow[];
  checkedAt: string;
  source: string;
}

export interface ApiAviationSigmet {
  count: number;
  fir: string[];
  bulletins: ApiSigmetBulletin[];
  dropped: { cancelled: number; expired: number; duplicate: number };
  checkedAt: string;
  source: string;
}

// ── Maritim (dataweb.bmkg.go.id/maritim/fisp) ────────────────────────────────
export interface ApiMarineEntry {
  code: string;
  name: string;
  nameEn: string;
  region: string;
  kind: 'perairan' | 'pelabuhan';
  /** hanya pada daftar pelabuhan: dari geojson Point (4 pelabuhan tidak punya) */
  lat?: number | null;
  lon?: number | null;
}

export interface ApiMarineSlot {
  /** ISO UTC, mis. 2026-11-29T00:00:00Z */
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
  /** hanya pelabuhan — pasut per jam, meter */
  tides?: number | null;
  /** hanya pelabuhan — jarak pandang, KILOMETER (bukan meter) */
  visibilityKm?: number | null;
}

export interface ApiMarineDoc {
  code: string;
  name: string;
  nameEn: string;
  kind: 'perairan' | 'pelabuhan';
  issued: string;
  validFrom: string;
  validTo: string;
  forecaster: string | null;
  letterNumber: string | null;
  station: { name: string; address: string; phone: string; email: string } | null;
  units: Record<string, string>;
  /** 24 titik per jam (hari ini) */
  hourly: ApiMarineSlot[];
  /** 17 titik per 3 jam (hari ke-4 hanya 00:00) */
  threeHourly: ApiMarineSlot[];
}

export interface ApiMarineRegions {
  count?: number;
  regions?: ApiMarineEntry[];
  region?: { code: string; name: string; exact: boolean } | null;
}

export interface ApiMarinePorts {
  count?: number;
  ports?: ApiMarineEntry[];
  port?: ApiMarineDoc;
  distanceKm?: number;
}

export interface ApiMarineWarnings {
  wave: {
    title: string;
    subtitle: string;
    regions: Array<{
      region: string;
      synoptic: string;
      validFrom: string | null;
      validUntil: string | null;
      timeZone: string;
      warnings: Array<{ tier: string; areas: Array<{ code: string; name: string }> }>;
    }>;
  };
  rob: {
    title: string;
    condition: string;
    recommendation: string;
    validity: { start: string; end: string } | null;
    provinces: Array<{ code: string; name: string }>;
    days: Array<{
      date: string;
      areas: Array<{ districtCode: string; district: string; regency: string; province: string }>;
    }>;
  };
}

export interface ApiError {
  error: string;
  code: 'UNAUTHORIZED' | 'BAD_REQUEST' | 'UPSTREAM_ERROR' | 'NOT_FOUND';
  reason?: string;
}
