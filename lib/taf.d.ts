// Tipe untuk lib/taf.js (dipakai komponen Vue & endpoint).
export interface TafGroup {
  wind: {
    dirDeg: number | null; speedKt: number | null; gustKt: number | null;
    variable: boolean; dirFromDeg: number | null; dirToDeg: number | null;
  } | null;
  visibilityM: number | null;
  visibilityOrMore: boolean;
  cavok?: boolean;
  weather: string[];
  clouds: Array<{ cover: string; baseFt: number | null }>;
  ceilingFt: number | null;
}

export interface TafChange extends TafGroup {
  kind: 'TEMPO' | 'BECMG' | 'INTER' | 'FM';
  probability: string | null;
  from: string | null;
  to: string | null;
}

export interface Taf {
  station: string;
  issuedDayHourMin: string | null;
  validFrom: string | null;
  validUntil: string | null;
  base: TafGroup;
  changes: TafChange[];
  raw: string;
}

export function instant(dayHour: string, refMs: number): number | null;
export function parseTaf(text: string, validFrom?: string | null): Taf | null;
