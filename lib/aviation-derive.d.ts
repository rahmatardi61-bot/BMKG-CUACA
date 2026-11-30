// Tipe untuk lib/aviation-derive.js (dipakai komponen Vue via TS).
import type { ApiMetar } from '../src/types/api';

export type ParameterStatus = 'aman' | 'waspada' | 'siaga' | 'bahaya';

export interface DerivedParameter {
  label: string;
  value: string;
  status: ParameterStatus;
}

export interface DerivedAviation {
  category: ApiMetar['category']; // bisa null bila laporan tidak lengkap
  riskScore: number;
  riskLevel: 'Rendah' | 'Sedang' | 'Tinggi' | 'Bahaya';
  parameters: DerivedParameter[];
  advisories: Array<{ status: 'safe' | 'warning' | 'danger' | 'info'; text: string }>;
  description: string;
}

export function weatherLabel(code: string): string;
export function riskScore(metar: ApiMetar): number;
export function riskLevel(score: number): DerivedAviation['riskLevel'];
export function ageMinutes(observedAt: string | null, now?: number): number | null;
export function timeWib(observedAt: string | null): string | null;
export function timeWibDay(isoUtc: string | null): string | null;
export function describeTaf(
  taf: import('./taf.js').Taf | null,
): Array<{ status: 'safe' | 'warning' | 'danger' | 'info'; text: string }>;
export function deriveAviation(metar: ApiMetar | null): DerivedAviation | null;
