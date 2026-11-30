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

export interface ApiError {
  error: string;
  code: 'UNAUTHORIZED' | 'BAD_REQUEST' | 'UPSTREAM_ERROR' | 'NOT_FOUND';
  reason?: string;
}
