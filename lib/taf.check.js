// ═══════════════════════════════════════════════════════════════════════════
// UJI PARSER TAF — teks di bawah ini diambil apa adanya dari
// GET /api/v1/taf/{icao} (30 Nov 2026), termasuk kelompok PROB30, BECMG,
// dan TAF yang melintasi pergantian bulan (3006/0106).
//
// Jalankan: node lib/taf.check.js
// ═══════════════════════════════════════════════════════════════════════════
import { instant, parseTaf } from './taf.js';

let checks = 0;
let failures = 0;
function eq(label, a, b) {
  checks++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    failures++;
    console.log(`✗ ${label}\n    hasil   : ${JSON.stringify(a)}\n    harusnya: ${JSON.stringify(b)}`);
  }
}

const REF = '2026-11-30 06:00:00';

// ── 1. TAF dengan TEMPO + BECMG (WIII) ─────────────────────────────────────
{
  const t = parseTaf(
    'TAF WIII 300500Z 3006/0112 01012KT 7000 SCT020 TEMPO 3010/3014 3000 TSRA FEW018CB BKN019 BECMG 3014/3016 18004KT=',
    REF,
  );
  eq('stasiun', t.station, 'WIII');
  eq('jam terbit', t.issuedDayHourMin, '300500');
  eq('masa berlaku', [t.validFrom, t.validUntil], ['2026-11-30 06:00:00', '2026-12-01 12:00:00']);
  eq('angin dasar', [t.base.wind.dirDeg, t.base.wind.speedKt], [10, 12]);
  eq('visibility dasar', t.base.visibilityM, 7000);
  eq('awan dasar', t.base.clouds, [{ cover: 'SCT', baseFt: 2000 }]);
  eq('dua kelompok perubahan', t.changes.length, 2);

  const [tempo, becmg] = t.changes;
  eq('TEMPO jenis & periode', [tempo.kind, tempo.from, tempo.to], ['TEMPO', '2026-11-30 10:00:00', '2026-11-30 14:00:00']);
  eq('TEMPO visibility', tempo.visibilityM, 3000);
  eq('TEMPO cuaca', tempo.weather, ['TSRA']);
  eq('TEMPO ceiling dari BKN', tempo.ceilingFt, 1900);
  eq('BECMG jenis & angin', [becmg.kind, becmg.wind.dirDeg, becmg.wind.speedKt], ['BECMG', 180, 4]);
}

// ── 2. PROB30 TEMPO (dua kali) — peluang harus ikut terbaca ───────────────
{
  const t = parseTaf(
    'TAF WARR 300500Z 3006/0106 10010KT 9999 FEW020 PROB30 TEMPO 3006/3009 4000 TSRA SCT018CB PROB30 TEMPO 3011/3015 4000 TSRA SCT018CB=',
    REF,
  );
  eq('dua kelompok', t.changes.length, 2);
  eq('peluang PROB30', t.changes.map((c) => c.probability), ['PROB30', 'PROB30']);
  eq('jenis TEMPO', t.changes.map((c) => c.kind), ['TEMPO', 'TEMPO']);
  eq('periode kelompok kedua', [t.changes[1].from, t.changes[1].to], ['2026-11-30 11:00:00', '2026-11-30 15:00:00']);
}

// ── 3. TAF melintasi bulan: 3006/0106 dan BECMG di tanggal 01 ─────────────
{
  const t = parseTaf(
    'TAF WAAA 300500Z 3006/0112 30012KT 9999 SCT018 TEMPO 3006/3009 4000 TSRA FEW017CB BECMG 3010/3012 10005KT BECMG 0101/0103 29012KT=',
    REF,
  );
  eq('validUntil masuk Desember', t.validUntil, '2026-12-01 12:00:00');
  eq('tiga kelompok', t.changes.length, 3);
  eq('BECMG tanggal 01 Desember', [t.changes[2].from, t.changes[2].to], ['2026-12-01 01:00:00', '2026-12-01 03:00:00']);
  eq('angin BECMG terakhir', [t.changes[2].wind.dirDeg, t.changes[2].wind.speedKt], [290, 12]);
}

// ── 4. TAF tanpa kelompok perubahan ───────────────────────────────────────
{
  const t = parseTaf('TAF WADD 300500Z 3006/0112 15010KT 9999 SCT016=', REF);
  eq('tanpa perubahan', t.changes.length, 0);
  eq('masa berlaku tetap terbaca', [t.validFrom, t.validUntil], ['2026-11-30 06:00:00', '2026-12-01 12:00:00']);
}

// ── 5. FM (mulai jam tertentu) ────────────────────────────────────────────
{
  const t = parseTaf('TAF WIII 300500Z 3006/0112 01012KT 9999 SCT020 FM301800 20010KT 4000 RA BKN010=', REF);
  eq('satu kelompok FM', t.changes.length, 1);
  eq('FM jenis & mulai', [t.changes[0].kind, t.changes[0].from], ['FM', '2026-11-30 18:00:00']);
  eq('FM visibility & ceiling', [t.changes[0].visibilityM, t.changes[0].ceilingFt], [4000, 1000]);
  eq('FM berakhir di akhir masa berlaku', t.changes[0].to, '2026-12-01 12:00:00');
}

// ── 6. TAF AMD & COR ──────────────────────────────────────────────────────
{
  eq('TAF AMD stasiun', parseTaf('TAF AMD WIII 300530Z 3006/0112 01012KT 9999 SCT020=', REF).station, 'WIII');
  eq('TAF COR stasiun', parseTaf('TAF COR WIMM 300530Z 3006/0106 04010KT 9999 SCT018=', REF).station, 'WIMM');
}

// ── 7. instant(): tanggal yang jauh di belakang acuan → bulan berikutnya ──
{
  const refMs = Date.parse('2026-11-30T06:00:00Z');
  eq('0101 setelah 30 Nov = 1 Des', new Date(instant('0101', refMs)).toISOString().slice(0, 10), '2026-12-01');
  eq('0101 sebelum 30 Nov tetap Nov', new Date(instant('0101', Date.parse('2026-11-05T00:00:00Z'))).toISOString().slice(0, 10), '2026-11-01');
}

// ── 8. Bukan TAF → null ───────────────────────────────────────────────────
eq('METAR bukan TAF', parseTaf('METAR WIII 300730Z 35006KT 8000 SCT020 29/25 Q1010 NOSIG=', REF), null);
eq('teks kosong', parseTaf('', REF), null);

console.log(`\n${failures ? '✗' : '✓'} ${checks - failures}/${checks} pemeriksaan lolos`);
process.exit(failures ? 1 : 0);
