// Tipe untuk lib/marine-derive.js (dipakai komponen Vue via TS).
import type { ApiMarineDoc, ApiMarineSlot } from '../src/types/api';

export type WaveStatus = 'aman' | 'waspada' | 'siaga' | 'bahaya';

export interface MarineSpan {
  min: number;
  max: number;
}

export interface MarineDay {
  date: string;
  label: string | null;
  slot: ApiMarineSlot;
  wave: MarineSpan | null;
  temp: MarineSpan | null;
  wind: MarineSpan | null;
  h: number;
}

export interface DerivedMarine {
  weather: string;
  weatherToday: string[];
  windFrom: string;
  currentTo: string;
  waveCat: string;
  waveCatWorst: string;
  status: WaveStatus;
  current: ApiMarineSlot | null;
  wave: MarineSpan | null;
  tide: MarineSpan | null;
  temp: MarineSpan | null;
  wind: MarineSpan | null;
  gust: MarineSpan | null;
  days: MarineDay[];
  hasTides: boolean;
  issuedWib: string | null;
  validFromWib: string | null;
  updatedWib: string | null;
  validToWib: string | null;
}

export const WAVE_ORDER: string[];

export function waveStatus(cat: string | null | undefined): WaveStatus;
export function deriveMarine(doc: ApiMarineDoc | null | undefined): DerivedMarine | null;
export function slotLabel(slot: { time?: string } | null | undefined): string;
export function wibDateTime(iso: string | null | undefined): string | null;
export function wibTime(iso: string | null | undefined): string | null;
