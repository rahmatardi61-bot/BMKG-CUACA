// ═══════════════════════════════════════════════════════════════════════════
// Parser METAR/SPECI — mengubah string OPMET mentah jadi angka.
//
// BMKG hanya mengirim teks: "METAR WIII 300730Z 35006KT 280V060 8000 SCT020
// 29/25 Q1010 NOSIG=". Tidak ada field terstruktur, jadi di sinilah teks itu
// dibaca. Semua nilai yang keluar dari sini berasal dari teks itu sendiri —
// tidak ada nilai tambahan, tidak ada default karangan.
//
// Waktu TIDAK diambil dari sini: teks METAR hanya memuat tanggal+jam UTC
// ("300730Z", tanpa bulan/tahun). Pakai field `observed_time` dari record
// upstream. Yang dikembalikan parser: `dayHourMin` mentah, untuk diperiksa.
// ═══════════════════════════════════════════════════════════════════════════

/** Kode cuaca sekarang (boleh dirangkai: TSRA, -SHRA, +TSRAGR) dan kode "recent" (RETS). */
const WX = /^(?:\+|-|VC)?(?:MI|PR|BC|DR|BL|SH|TS|FZ|RA|SN|DZ|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|SQ|PO|FC|SS|DS)+$/;

/** Ambang kategori penerbangan. Sumber: aturan ICAO/FAA (VFR/MVFR/IFR/LIFR).
 *  ponytail: BMKG punya ambang sendiri yang belum kita dapat rujukannya — kalau
 *  nanti diberi, ganti angka di sini dan perbarui docs/penjelas/penerbangan.md. */
const CEILING_FT = { vfr: 3000, mvfr: 1000, ifr: 500 };
const VIS_KM = { vfr: 8, mvfr: 4.8, ifr: 1.6 };

const ft = (s) => (s ? Number(s) * 100 : null);
const metres = (s) => (s ? Number(s) : null);
const signed = (s) => (s?.startsWith('M') ? -Number(s.slice(1)) : Number(s));

/**
 * @param {string} text isi `data_text`, mis. "METAR WIII 300730Z 35006KT ... NOSIG="
 * @returns {null | {
 *   type: 'METAR'|'SPECI', station: string, dayHourMin: string,
 *   wind: { dirDeg: number|null, speedKt: number|null, gustKt: number|null, variable: boolean, dirFromDeg: number|null, dirToDeg: number|null } | null,
 *   visibilityM: number | null, visibilityOrMore: boolean, cavok: boolean,
 *   weather: string[], recentWeather: string[],
 *   clouds: { cover: string, baseFt: number|null }[],
 *   ceilingFt: number | null,
 *   tempC: number|null, dewpointC: number|null, qnhHpa: number|null,
 *   trend: string|null, category: 'VFR'|'MVFR'|'IFR'|'LIFR', raw: string
 * }}
 */
export function parseMetar(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const raw = text.trim();
  const body = raw.replace(/=$/, '');
  const tokens = body.split(/\s+/);

  const start = tokens.findIndex((t) => t === 'METAR' || t === 'SPECI');
  if (start === -1) return null;

  // Antara jenis laporan dan stasiun bisa ada penanda koreksi:
  //   "METAR COR WAHI 300930Z …"  (lihat kasus nyata WAHI 30 Nov 2026)
  const corrected = tokens[start + 1] === 'COR';
  const offset = corrected ? 1 : 0;

  // "METAR WIII 300730Z" — tanpa tiga bagian ini bukan laporan yang kita kenal.
  const station = tokens[start + 1 + offset];
  const stamp = tokens[start + 2 + offset];
  if (!station || !/^[A-Z]{4}$/.test(station) || !/^\d{6}Z$/.test(stamp ?? '')) return null;

  const g = scanGroup(tokens.slice(start + 3 + offset));
  const ceilingFt = lowestCeiling(g.clouds);

  return {
    type: tokens[start],
    station,
    corrected,
    dayHourMin: stamp.slice(0, 6),
    ...g,
    ceilingFt,
    category: flightCategory({ ...g, ceilingFt }),
    raw,
  };
}

/**
 * Pisahkan daftar record upstream jadi METAR rutin (type_code SA) dan SPECI
 * (SP), masing-masing yang terbaru. Urutan upstream tidak dijamin, jadi selalu
 * bandingkan observed_time.
 * @template {{ type_code?: string, observed_time?: string }} T
 * @param {T[]} records
 * @returns {{ metar: T | null, speci: T | null }}
 */
export function splitReports(records = []) {
  // Bila dua record punya waktu yang sama (laporan asli + koreksi "COR"),
  // yang dikoreksi menang.
  const isCor = (r) => /^(?:METAR|SPECI)\s+COR\b/.test(String(r.data_text ?? ''));
  const newer = (a, b) => {
    const ta = String(a.observed_time ?? '');
    const tb = String(b.observed_time ?? '');
    if (tb !== ta) return tb > ta ? b : a;
    return isCor(b) && !isCor(a) ? b : a;
  };
  const newest = (rows) => (rows.length ? rows.reduce(newer) : null);
  const sa = records.filter((r) => (r.type_code ?? 'SA') === 'SA');
  const sp = records.filter((r) => r.type_code === 'SP');
  return { metar: newest(sa) ?? newest(records), speci: newest(sp) };
}

/** Dasar awan terendah dari BKN/OVC/VV (FEW/SCT bukan ceiling). */
export function lowestCeiling(clouds = []) {
  const bases = clouds
    .filter((c) => ['BKN', 'OVC', 'VV'].includes(c.cover) && c.baseFt != null)
    .map((c) => c.baseFt);
  return bases.length ? Math.min(...bases) : null;
}

/**
 * Baca satu kelompok teks OPMET (badan METAR, atau kelompok prakiraan TAF).
 * Dipakai parseMetar() dan lib/taf.js supaya aturan bacanya cuma ada di satu
 * tempat. Berhenti di RMK dan di penanda trend (NOSIG/BECMG/TEMPO) — sesudah
 * itu teksnya bukan lagi kondisi yang sedang diamati.
 * @param {string[]} tokens
 */
export function scanGroup(tokens) {
  const out = {
    wind: null,
    visibilityM: null,
    visibilityOrMore: false,
    cavok: false,
    weather: [],
    recentWeather: [],
    clouds: [],
    tempC: null,
    dewpointC: null,
    qnhHpa: null,
    trend: null,
  };

  for (const t of tokens) {
    if (t === 'RMK') break;

    // Begitu trend muncul, sisa teks adalah prakiraan (mis. "TEMPO TL0800 500
    // +TSRA"), bukan kondisi sekarang. Berhenti di sini supaya angka prakiraan
    // tidak tercampur ke nilai observasi.
    if (/^(NOSIG|BECMG|TEMPO)$/.test(t)) { out.trend = t; break; }
    if (t === 'CAVOK') { out.cavok = true; out.visibilityM = 10000; out.visibilityOrMore = true; continue; }

    // Angin: 35006KT / 18018G30KT / VRB02KT / (MPS untuk stasiun luar)
    let m = t.match(/^(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/);
    if (m) {
      const factor = m[4] === 'MPS' ? 1.94384 : 1; // MPS → knot
      const kt = (v) => Math.round(Number(v) * factor);
      out.wind = {
        dirDeg: m[1] === 'VRB' ? null : Number(m[1]),
        speedKt: kt(m[2]),
        gustKt: m[3] ? kt(m[3]) : null,
        variable: m[1] === 'VRB',
        dirFromDeg: null,
        dirToDeg: null,
      };
      continue;
    }
    // Variasi arah: 280V060 (muncul tepat setelah angin)
    m = t.match(/^(\d{3})V(\d{3})$/);
    if (m && out.wind) {
      out.wind.dirFromDeg = Number(m[1]);
      out.wind.dirToDeg = Number(m[2]);
      continue;
    }

    // Visibilitas: 8000 (meter) / 9999 (≥10 km)
    m = t.match(/^(\d{4})$/);
    if (m && out.visibilityM === null) {
      out.visibilityM = m[1] === '9999' ? 10000 : Number(m[1]);
      out.visibilityOrMore = m[1] === '9999';
      continue;
    }
    // Visibilitas satuan mil (stasiun luar negeri): 1/2SM, 10SM
    m = t.match(/^(\d+)?(?:\s)?(\d\/\d)?SM$/);
    if (m) {
      const miles = m[1] ? Number(m[1]) : m[2] ? Number(m[2].split('/')[0]) / Number(m[2].split('/')[1]) : null;
      if (miles != null) { out.visibilityM = Math.round(miles * 1609.34); continue; }
    }

    // Cuaca "recent": RETS, RERA, …
    if (/^RE[A-Z]{2,4}$/.test(t)) { out.recentWeather.push(t.slice(2)); continue; }
    if (WX.test(t) && !/^(BECMG|TEMPO)$/.test(t)) { out.weather.push(t); continue; }

    // Awan: FEW020, SCT020CB, BKN015, OVC008, VV002, NSC
    m = t.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3})?(CB|TCU)?$/);
    if (m) { out.clouds.push({ cover: m[1], baseFt: ft(m[2]) }); continue; }
    if (/^(NSC|NCD|SKC|CLR)$/.test(t)) { out.clouds.push({ cover: t, baseFt: null }); continue; }

    // Suhu/titik embun: 29/25, M01/M03, 29/ (embun tidak dilaporkan)
    m = t.match(/^(M?\d{2})\/(M?\d{2})?$/);
    if (m) {
      out.tempC = signed(m[1]);
      out.dewpointC = m[2] ? signed(m[2]) : null;
      continue;
    }

    // Tekanan: Q1010 (hPa) atau A2992 (inci Hg)
    m = t.match(/^Q(\d{3,4})$/);
    if (m) { out.qnhHpa = Number(m[1]); continue; }
    m = t.match(/^A(\d{4})$/);
    if (m) { out.qnhHpa = Math.round(Number(m[1]) / 100 * 33.8639); continue; }
  }

  return out;
}


/**
 * Kategori penerbangan dari visibilitas & ceiling. Ambil yang paling buruk dari
 * keduanya. Ambang: lihat CEILING_FT / VIS_KM di atas.
 * @param {{ visibilityM: number|null, ceilingFt: number|null, cavok?: boolean }} p
 * @returns {'VFR'|'MVFR'|'IFR'|'LIFR'|null} null = stasiun tidak melaporkan
 *   visibilitas maupun awan (muncul sebagai "////" pada laporan otomatis),
 *   jadi kategori tidak boleh ditebak.
 */
export function flightCategory({ visibilityM, ceilingFt, cavok }) {
  if (cavok) return 'VFR';
  if (visibilityM == null && ceilingFt == null) return null;
  const visKm = visibilityM == null ? Infinity : visibilityM / 1000;
  const ceil = ceilingFt == null ? Infinity : ceilingFt;
  if (visKm < VIS_KM.ifr || ceil < CEILING_FT.ifr) return 'LIFR';
  if (visKm < VIS_KM.mvfr || ceil < CEILING_FT.mvfr) return 'IFR';
  if (visKm <= VIS_KM.vfr || ceil <= CEILING_FT.vfr) return 'MVFR';
  return 'VFR';
}
