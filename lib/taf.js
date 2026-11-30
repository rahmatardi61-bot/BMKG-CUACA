// ═══════════════════════════════════════════════════════════════════════════
// Parser TAF (Terminal Aerodrome Forecast) → prakiraan per periode.
//
// Teks TAF memuat prakiraan untuk masa berlaku, lalu kelompok perubahan:
//
//   TAF WIII 300500Z 3006/0112 01012KT 7000 SCT020
//       TEMPO 3010/3014 3000 TSRA FEW018CB BKN019
//       BECMG 3014/3016 18004KT=
//
//   TAF WARR 300500Z 3006/0106 10010KT 9999 FEW020
//       PROB30 TEMPO 3006/3009 4000 TSRA SCT018CB=
//
// Yang diambil: masa berlaku, kelompok dasar, dan tiap kelompok perubahan
// (TEMPO sementara, BECMG berangsur, FM mulai saat tertentu), termasuk PROB30/40.
// Tidak ada prakiraan buatan sendiri di sini — semua dari teks BMKG.
//
// Waktu: tanggal+jam pada teks hanya "DDHH" ("3010" = tanggal 30 jam 10 UTC).
// Tahun & bulan diambil dari field `valid_from` upstream sebagai acuan.
// ═══════════════════════════════════════════════════════════════════════════
import { lowestCeiling, scanGroup } from './metar.js';

const toMs = (s) => {
  if (!s) return null;
  const t = Date.parse(String(s).replace(' ', 'T') + 'Z');
  return Number.isNaN(t) ? null : t;
};

/** "YYYY-MM-DD HH:mm:ss" dari epoch ms (UTC), supaya sama dengan gaya field upstream. */
const isoUtc = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/**
 * "3010" (tanggal 30 jam 10 UTC) → epoch ms, memakai bulan/tahun dari `refMs`.
 * Kalau tanggalnya jauh di belakang acuan (TAF melintasi bulan), maju sebulan.
 */
export function instant(dayHour, refMs) {
  const day = Number(dayHour.slice(0, 2));
  const hour = Number(dayHour.slice(2, 4));
  if (!Number.isFinite(day) || !Number.isFinite(hour)) return null;
  const r = new Date(refMs);
  const build = (y, m) => Date.UTC(y, m, day, hour, 0, 0);
  let t = build(r.getUTCFullYear(), r.getUTCMonth());
  if (t < refMs - 15 * 86400_000) t = build(r.getUTCFullYear(), r.getUTCMonth() + 1);
  return t;
}

const CHANGE = /^(TEMPO|BECMG|INTER|FM)$/;
/** Awal kelompok perubahan: TEMPO/BECMG/INTER, FM (boleh menempel "FM301200"), PROB30/40. */
const startsChange = (t) => CHANGE.test(t) || /^FM\d{6}$/.test(t) || /^PROB\d{2}$/.test(t);

/**
 * @param {string} text isi `data_text`, mis. "TAF WIII 300500Z 3006/0112 …"
 * @param {string|null} [validFrom] field `valid_from` upstream (acuan bulan/tahun)
 * @returns {null | {
 *   station: string, issuedDayHourMin: string|null,
 *   base: object, changes: Array<object>, raw: string
 * }}
 */
export function parseTaf(text, validFrom = null) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const raw = text.trim();
  const tokens = raw.replace(/=$/, '').split(/\s+/);
  if (tokens[0] !== 'TAF') return null;

  let i = 1;
  if (tokens[i] === 'AMD' || tokens[i] === 'COR') i++;
  const station = tokens[i];
  if (!station || !/^[A-Z]{4}$/.test(station)) return null;

  i++; // lewati kode stasiun
  const issued = /^\d{6}Z$/.test(tokens[i] ?? '') ? tokens[i] : null;
  if (issued) i++;
  const refMs = toMs(validFrom) ?? Date.now();

  // Masa berlaku: "3006/0112"
  const validity = tokens[i];
  let validFromMs = refMs;
  let validUntilMs = null;
  if (/^\d{4}\/\d{4}$/.test(validity ?? '')) {
    const [a, b] = validity.split('/');
    validFromMs = instant(a, refMs);
    validUntilMs = instant(b, validFromMs);
    i++;
  }

  // Kelompok dasar sampai penanda perubahan pertama
  const rest = tokens.slice(i);
  let cut = rest.findIndex(startsChange);
  const baseTokens = cut === -1 ? rest : rest.slice(0, cut);
  const baseGroup = scanGroup(baseTokens);
  const base = {
    wind: baseGroup.wind,
    visibilityM: baseGroup.visibilityM,
    visibilityOrMore: baseGroup.visibilityOrMore,
    cavok: baseGroup.cavok,
    weather: baseGroup.weather,
    clouds: baseGroup.clouds,
    ceilingFt: lowestCeiling(baseGroup.clouds),
  };

  // Kelompok perubahan
  const changes = [];
  let prob = null;
  for (let k = cut === -1 ? rest.length : cut; k < rest.length; k++) {
    const t = rest[k];
    if (/^PROB\d{2}$/.test(t)) { prob = t; continue; }

    // FM301200 = mulai tanggal 30 jam 12:00 (boleh menempel di token FM)
    const fm = t === 'FM' ? (rest[k + 1] ?? '') : t.slice(2);
    if (t === 'FM' || /^FM\d{6}$/.test(t)) {
      const m = fm.match(/^(\d{2})(\d{2})(\d{2})$/);
      if (!m) continue;
      const fromMs = instant(m[1] + m[2], validFromMs);
      const next = rest.findIndex((x, idx) => idx > k + 1 && startsChange(x));
      const endMs = next === -1 ? validUntilMs : instant((rest[next + 1] ?? '').slice(0, 4), validFromMs);
      const g = scanGroup(rest.slice(k + 2, next === -1 ? rest.length : next));
      changes.push(makeChange('FM', prob, fromMs, endMs, g));
      prob = null;
      k += 1;
      continue;
    }

    if (CHANGE.test(t)) {
      const period = (rest[k + 1] ?? '').match(/^(\d{4})\/(\d{4})$/);
      if (!period) continue;
      const fromMs = instant(period[1], validFromMs);
      const toMsPeriod = instant(period[2], fromMs);
      const next = rest.findIndex((x, idx) => idx > k + 1 && startsChange(x));
      const g = scanGroup(rest.slice(k + 2, next === -1 ? rest.length : next));
      changes.push(makeChange(t, prob, fromMs, toMsPeriod, g));
      prob = null;
      k += 1;
    }
  }

  return {
    station,
    issuedDayHourMin: issued?.slice(0, 6) ?? null,
    validFrom: validFromMs ? isoUtc(validFromMs) : null,
    validUntil: validUntilMs ? isoUtc(validUntilMs) : null,
    base,
    changes,
    raw,
  };
}

function makeChange(kind, probability, fromMs, toMs, g) {
  return {
    kind, // TEMPO | BECMG | INTER | FM
    probability: probability ?? null, // PROB30 | PROB40 | null
    from: fromMs ? isoUtc(fromMs) : null,
    to: toMs ? isoUtc(toMs) : null,
    wind: g.wind,
    visibilityM: g.visibilityM,
    visibilityOrMore: g.visibilityOrMore,
    weather: g.weather,
    clouds: g.clouds,
    ceilingFt: lowestCeiling(g.clouds),
  };
}
