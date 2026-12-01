// ═══════════════════════════════════════════════════════════════════════════
// Turunan maritim untuk UI: ringkasan harian dari 24 titik per jam, status,
// label, dan pemilihan waktu. Dipakai /maritim dan widget pasut.
//
// ATURAN sama seperti lib/aviation-derive.js: tidak ada angka baru. Semua
// nilai diambil dari dok prakiraan BMKG; yang "dihitung" hanya agregat
// (min/max per hari) dan status — dan itu disebut turunan di kontrak.
// ═══════════════════════════════════════════════════════════════════════════
// ponytail: timeWib/timeWibDay di aviation-derive menuntut format
// 'YYYY-MM-DD HH:MM' (bukan ISO) — dok maritim sudah ISO, jadi diurai di sini.
const WIB_OFFSET = 7 * 3600_000;
function wib(iso) {
  const t = Date.parse(String(iso ?? ''));
  if (Number.isNaN(t)) return null;
  return new Date(t + WIB_OFFSET);
}
const pad = (n) => String(n).padStart(2, '0');

/** 2026-11-28T12:00:00Z → "28/11 19:00 WIB" */
export function wibDateTime(iso) {
  const d = wib(iso);
  return d ? `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} WIB` : null;
}

/** 2026-11-28T12:00:00Z → "19:00 WIB" */
export function wibTime(iso) {
  const d = wib(iso);
  return d ? `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} WIB` : null;
}

/** Urutan resmi dari glosarium BMKG (gelombang). */
export const WAVE_ORDER = ['Tenang', 'Rendah', 'Sedang', 'Tinggi', 'Sangat tinggi', 'Ekstrem', 'Sangat Ekstrem'];

/** Kategori gelombang → status kartu. Ambang milik kita, bukan BMKG. */
export function waveStatus(cat) {
  const i = WAVE_ORDER.findIndex((w) => w.toLowerCase() === String(cat ?? '').toLowerCase());
  if (i <= 1) return 'aman';        // Tenang / Rendah
  if (i === 2) return 'waspada';    // Sedang
  if (i === 3) return 'siaga';      // Tinggi
  return 'bahaya';                  // Sangat tinggi ke atas
}

const nums = (list) => list.filter((n) => typeof n === 'number' && Number.isFinite(n));
const span = (list) => {
  const v = nums(list);
  return v.length ? { min: Math.min(...v), max: Math.max(...v) } : null;
};
const top = (list) => {
  const counts = new Map();
  for (const v of list) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};
const uniq = (list) => [...new Set(list.filter(Boolean))];

/**
 * Ringkas satu dok prakiraan jadi kartu: kondisi dominan hari ini, rentang
 * angka, dan per hari (H+0..H+3) untuk strip.
 * @param {ReturnType<import('./marine.js').normalizeMarineDoc>} doc
 */
export function deriveMarine(doc) {
  if (!doc) return null;
  const all = [...doc.hourly, ...doc.threeHourly];
  if (!all.length) return null;

  const wave = span(all.map((s) => s.waveHeight));
  const tide = span(all.map((s) => s.tides));
  const temp = span(all.map((s) => s.temp));
  const wind = span(all.map((s) => s.windSpeed));
  const gust = span(all.map((s) => s.windGust));

  // Per hari (tanggal), urut sesuai dok.
  const byDay = new Map();
  for (const s of all) {
    const day = String(s.time).slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(s);
  }
  const days = [...byDay.entries()].map(([date, slots], i) => ({
    date,
    label: wibDateTime(`${date}T00:00:00Z`),
    // slot tengah hari = wakil hari itu (stabil, tidak bergantung jam terbit)
    slot: slots[Math.min(Math.floor(slots.length / 2), slots.length - 1)],
    wave: span(slots.map((s) => s.waveHeight)),
    temp: span(slots.map((s) => s.temp)),
    wind: span(slots.map((s) => s.windSpeed)),
    h: i,
  }));

  const now = doc.hourly.find((s) => Date.parse(s.time) >= Date.now() - 3600_000) ?? doc.hourly[0];

  return {
    // dipakai kartu utama
    weather: top(all.map((s) => s.weather)),
    weatherToday: uniq(doc.hourly.map((s) => s.weather)),
    windFrom: top(all.map((s) => s.windFrom)),
    currentTo: top(all.map((s) => s.currentTo)),
    waveCat: top(all.map((s) => s.waveCat)),
    waveCatWorst: WAVE_ORDER.filter((w) => all.some((s) => String(s.waveCat ?? '').toLowerCase() === w.toLowerCase())).pop() ?? '',
    status: waveStatus(top(all.map((s) => s.waveCat))),
    current: now ?? null,
    wave,
    tide,
    temp,
    wind,
    gust,
    days,
    hasTides: tide != null,
    issuedWib: wibDateTime(doc.issued),
    validFromWib: wibDateTime(doc.validFrom),
    updatedWib: wibDateTime(doc.issued),
    validToWib: wibDateTime(doc.validTo),
  };
}

/** Label slot untuk strip: "07:00" bila hari ini, "30/11 03:00" bila bukan. */
export function slotLabel(slot) {
  const d = wib(slot?.time);
  if (!d) return '';
  const now = new Date(Date.now() + WIB_OFFSET);
  const sameDay = d.getUTCDate() === now.getUTCDate() && d.getUTCMonth() === now.getUTCMonth();
  const hh = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return sameDay ? hh : `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${hh}`;
}
