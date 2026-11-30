// ═══════════════════════════════════════════════════════════════════════════
// UJI PARSER METAR — semua contoh di bawah adalah teks yang BENAR-BENAR terbit
// dari web-aviation.bmkg.go.id (direkam 30 Nov 2026), bukan karangan. Kalau
// parser berubah, uji ini yang menentukan masih benar atau tidak.
//
// Jalankan: node lib/metar.check.js
// ═══════════════════════════════════════════════════════════════════════════
import { ageMinutes, deriveAviation, riskLevel, riskScore, timeWib, weatherLabel } from './aviation-derive.js';
import { flightCategory, parseMetar, splitReports } from './metar.js';

let checks = 0;
let failures = 0;
function eq(label, a, b) {
  checks++;
  const same = JSON.stringify(a) === JSON.stringify(b);
  if (!same) {
    failures++;
    console.log(`✗ ${label}\n    parser : ${JSON.stringify(a)}\n    harusnya: ${JSON.stringify(b)}`);
  }
}

// ── 1. Contoh biasa: angin + variasi + visibility + SCT ────────────────────
{
  const m = parseMetar('METAR WIII 300730Z 35006KT 280V060 8000 SCT020 29/25 Q1010 NOSIG=');
  eq('WIII station', m.station, 'WIII');
  eq('WIII tipe', m.type, 'METAR');
  eq('WIII dayHourMin', m.dayHourMin, '300730');
  eq('WIII angin', [m.wind.dirDeg, m.wind.speedKt, m.wind.gustKt], [350, 6, null]);
  eq('WIII variasi arah', [m.wind.dirFromDeg, m.wind.dirToDeg], [280, 60]);
  eq('WIII visibility', [m.visibilityM, m.visibilityOrMore], [8000, false]);
  eq('WIII awan', m.clouds, [{ cover: 'SCT', baseFt: 2000 }]);
  eq('WIII ceiling (SCT bukan ceiling)', m.ceilingFt, null);
  eq('WIII suhu/embun', [m.tempC, m.dewpointC], [29, 25]);
  eq('WIII QNH', m.qnhHpa, 1010);
  eq('WIII trend', m.trend, 'NOSIG');
}

// ── 2. Hujan + awan CB + cuaca "recent" + RMK harus diabaikan ──────────────
{
  const m = parseMetar(
    'METAR WAAA 300700Z 09008KT 8000 -RA FEW017CB SCT018 26/25 Q1011 RETS NOSIG RMK CB IN APCH=',
  );
  eq('WAAA cuaca', m.weather, ['-RA']);
  eq('WAAA recent', m.recentWeather, ['TS']);
  eq('WAAA awan CB', m.clouds, [
    { cover: 'FEW', baseFt: 1700 },
    { cover: 'SCT', baseFt: 1800 },
  ]);
  eq('WAAA trend berhenti di RMK', m.trend, 'NOSIG');
}

// ── 3. Thunderstorm + visibility rendah → IFR ──────────────────────────────
{
  const m = parseMetar('METAR WARI 300730Z 18018KT 2000 TSRA FEW015CB SCT017 33/23 Q1011 RMK CB OTF=');
  eq('WARI cuaca', m.weather, ['TSRA']);
  eq('WARI visibility', m.visibilityM, 2000);
  eq('WARI kategori', m.category, 'IFR');
}

// ── 4. Kasus paling kotor: RVR (R17/P2000), "TS RA" terpisah, TEMPO TL… ───
{
  const m = parseMetar(
    'METAR WITT 300630Z 33007KT 1200 R17/P2000 R35/1700 TS RA FEW016CB BKN017 28/24 Q1011 TEMPO TL0800 500 +TSRA=',
  );
  eq('WITT visibility (bukan RVR/angka sesudah TL)', m.visibilityM, 1200);
  eq('WITT cuaca terpisah-pisah', m.weather, ['TS', 'RA']);
  eq('WITT trend TEMPO (sisa teks diabaikan)', m.trend, 'TEMPO');
  eq('WITT ceiling dari BKN', m.ceilingFt, 1700);
  eq('WITT kategori', m.category, 'LIFR');
}

// ── 5. Angin VRB + 9999 (≥10 km) → VFR ─────────────────────────────────────
{
  const m = parseMetar('METAR WAMM 300630Z VRB06KT 9999 SCT019 31/26 Q1012 NOSIG=');
  eq('WAMM angin variable', [m.wind.variable, m.wind.dirDeg, m.wind.speedKt], [true, null, 6]);
  eq('WAMM visibility ≥10km', [m.visibilityM, m.visibilityOrMore], [10000, true]);
  eq('WAMM kategori', m.category, 'VFR');
}

// ── 6. Stasiun otomatis (AUTO) + NCD ───────────────────────────────────────
{
  const m = parseMetar('METAR WABI 300700Z AUTO 33007KT 300V360 9999 NCD 32/27 Q1007 NOSIG=');
  eq('WABI AUTO diabaikan', m.weather, []);
  eq('WABI NCD', m.clouds, [{ cover: 'NCD', baseFt: null }]);
  eq('WABI visibility', m.visibilityM, 10000);
}

// ── 7. Ceiling rendah (BKN009) → IFR, meski visibility bagus ───────────────
{
  const m = parseMetar('METAR WAKT 300700Z 07005KT 3000 FU BKN009 25/23 Q1010 NOSIG=');
  eq('WAKT cuaca asap', m.weather, ['FU']);
  eq('WAKT ceiling', m.ceilingFt, 900);
  eq('WAKT kategori (ceiling 900 ft = IFR)', m.category, 'IFR');
}

// ── 8. Gust ────────────────────────────────────────────────────────────────
{
  const m = parseMetar('METAR WAVV 300700Z 15016G28KT 9999 FEW020 27/15 Q1017 NOSIG=');
  eq('WAVV gust', [m.wind.speedKt, m.wind.gustKt], [16, 28]);
}

// ── 9. Ceiling 1.500 ft → MVFR meski visibility 10 km ──────────────────────
{
  const m = parseMetar('METAR WAHI 300730Z 20005KT 130V270 9999 BKN015 29/25 Q1010 NOSIG=');
  eq('WAHI ceiling', m.ceilingFt, 1500);
  eq('WAHI kategori', m.category, 'MVFR');
}

// ── 10. SPECI + embun tidak dilaporkan + CAVOK + suhu negatif ──────────────
{
  const m = parseMetar('SPECI WIII 300745Z 36005KT CAVOK 29/ Q1010=');
  eq('SPECI tipe', m.type, 'SPECI');
  eq('SPECI CAVOK', [m.cavok, m.visibilityM], [true, 10000]);
  eq('SPECI embun kosong', m.dewpointC, null);
  eq('SPECI kategori', m.category, 'VFR');

  const cold = parseMetar('METAR UUEE 300730Z 24003MPS 9999 BKN020 M01/M03 Q1020 NOSIG=');
  eq('MPS → knot', cold.wind.speedKt, 6);
  eq('suhu negatif', [cold.tempC, cold.dewpointC], [-1, -3]);
  eq('tekanan inci Hg', parseMetar('METAR KLAX 300753Z 24006KT 10SM FEW015 18/12 A2992=').qnhHpa, 1013);
}

// ── 10b. Laporan otomatis tanpa data: "////" tidak boleh jadi VFR ─────────
{
  const m = parseMetar('METAR WAHL 301000Z AUTO VRB02KT //// ////// 26/25 Q1011=');
  eq('//// → visibilitas null', m.visibilityM, null);
  eq('//// → awan kosong', m.clouds, []);
  eq('tanpa visibilitas & awan → kategori null (bukan VFR)', m.category, null);
  eq('CAVOK tetap VFR', flightCategory({ visibilityM: 10000, ceilingFt: null, cavok: true }), 'VFR');
  eq('visibilitas ada → kategori tetap dihitung', flightCategory({ visibilityM: 4500, ceilingFt: 1000 }), 'IFR');
}

// ── 11. Masukan bukan METAR → null, bukan crash ────────────────────────────
eq('null untuk teks kosong', parseMetar(''), null);
eq('null untuk bukan METAR', parseMetar('SIGMET WS-JKT SEV TURB'), null);

// ── 12. Ambang kategori (batas persis) ─────────────────────────────────────
eq('vis 8 km = MVFR', flightCategory({ visibilityM: 8000, ceilingFt: null }), 'MVFR');
eq('vis 8,1 km = VFR', flightCategory({ visibilityM: 8100, ceilingFt: null }), 'VFR');
eq('ceiling 3000 ft = MVFR', flightCategory({ visibilityM: 10000, ceilingFt: 3000 }), 'MVFR');
eq('ceiling 3100 ft = VFR', flightCategory({ visibilityM: 10000, ceilingFt: 3100 }), 'VFR');
eq('vis 1,5 km = LIFR', flightCategory({ visibilityM: 1500, ceilingFt: null }), 'LIFR');
eq('ceiling 400 ft = LIFR', flightCategory({ visibilityM: 10000, ceilingFt: 400 }), 'LIFR');

// ── 12a. METAR koreksi ("METAR COR …") ────────────────────────────────────
{
  const m = parseMetar('METAR COR WAHI 300930Z 15004KT 110V200 8000 BKN015 28/25 Q1011 NOSIG=');
  eq('COR: stasiun tetap terbaca', m.station, 'WAHI');
  eq('COR: ditandai koreksi', m.corrected, true);
  eq('COR: ceiling & kategori', [m.ceilingFt, m.category], [1500, 'MVFR']);
  eq('tanpa COR: corrected false', parseMetar('METAR WAHI 300930Z 15004KT 8000 BKN015 28/25 Q1011=').corrected, false);
  eq('station sampah ditolak', parseMetar('METAR XXX 300930Z 15004KT 8000 SCT015='), null);
}

// ── 12b. METAR vs SPECI: masing-masing yang terbaru ────────────────────────
{
  const records = [
    { type_code: 'SA', observed_time: '2026-11-30 09:00:00', data_text: 'a' },
    { type_code: 'SP', observed_time: '2026-11-30 09:15:00', data_text: 'b' },
    { type_code: 'SA', observed_time: '2026-11-30 09:30:00', data_text: 'c' },
  ];
  const { metar, speci } = splitReports(records);
  eq('METAR terbaru dipilih (walau SPECI lebih baru)', metar.data_text, 'c');
  eq('SPECI terpisah', speci.data_text, 'b');
  eq('tanpa SPECI → null', splitReports([records[0]]).speci, null);
  eq('daftar kosong aman', splitReports([]), { metar: null, speci: null });

  // Laporan asli & koreksi pada waktu yang sama → yang COR dipakai
  const tie = splitReports([
    { type_code: 'SA', observed_time: '2026-11-30 09:30:00', data_text: 'METAR WAHI 300930Z 8000 SCT015=' },
    { type_code: 'SA', observed_time: '2026-11-30 09:30:00', data_text: 'METAR COR WAHI 300930Z 8000 BKN015=' },
  ]);
  eq('waktu sama: versi COR dipakai', tie.metar.data_text.includes('COR'), true);
}

// ── 13. Turunan untuk drawer: tidak ada angka baru, hanya status & skor ────
{
  const m = parseMetar('METAR WIHH 300830Z 01005KT 7000 SCT017 32/25 Q1009 NOSIG=');
  const d = deriveAviation(m);
  eq('turunan kategori', d.category, 'MVFR');
  eq('turunan jumlah kartu', d.parameters.length, 6); // vis, angin, ceiling, suhu, QNH, awan
  eq('turunan label kartu', d.parameters.map((p) => p.label), [
    'Visibilitas Landas', 'Angin', 'Ceiling', 'Suhu / Titik Embun', 'Tekanan (QNH)', 'Awan',
  ]);
  eq('turunan visibility', d.parameters[0].value, '7.000 m');
  eq('turunan angin', d.parameters[1].value, '10° · 5 kt');
  eq('ringkasan angin tenang',
    deriveAviation(parseMetar('METAR WIHH 300830Z 00000KT 8000 SCT017 32/25 Q1009 NOSIG=')).description.includes('angin tenang'),
    true);
  eq('angin tenang dibaca "Tenang"',
    deriveAviation(parseMetar('METAR WIHH 300830Z 00000KT 8000 SCT017 32/25 Q1009 NOSIG=')).parameters[1].value,
    'Tenang (0 kt)');
  eq('turunan ceiling kosong (SCT bukan ceiling)', d.parameters[2].value, 'Tidak ada BKN/OVC');
  eq('turunan skor MVFR', [d.riskScore, d.riskLevel], [35, 'Sedang']);
  eq('advisories selalu memuat laporan resmi', d.advisories[0].text.startsWith('Laporan resmi apa adanya: METAR WIHH'), true);
  eq('NOSIG dibaca sebagai tanpa perubahan', d.advisories.at(-1).text.includes('tidak ada perubahan signifikan'), true);
  eq('NOSIG tidak memakai kalimat "perubahan diperkirakan"', d.advisories.some((a) => a.text.includes('perubahan diperkirakan')), false);
  eq('turunan ringkasan memuat stasiun', d.description.startsWith('METAR WIHH: angin 10° 5 kt'), true);

  // Kasus buruk: thunderstorm + visibility 1.200 m + ceiling 1.700 ft
  const bad = deriveAviation(
    parseMetar('METAR WITT 300630Z 33007KT 1200 R17/P2000 TS RA FEW016CB BKN017 28/24 Q1011 TEMPO TL0800 500 +TSRA='),
  );
  // LIFR 85 + petir 10 + visibility <3000 m 5 = 100 (skor dibatasi 100)
  eq('turunan LIFR skor tinggi', [bad.riskScore, bad.riskLevel], [100, 'Bahaya']);
  eq('turunan cuaca TS bahaya', bad.parameters.find((p) => p.label === 'Cuaca').status, 'bahaya');
  eq('turunan visibility siaga', bad.parameters[0].status, 'bahaya');
}

// ── 14. Label cuaca, risiko, dan waktu ─────────────────────────────────────
eq('label cuaca dikenal', weatherLabel('TSRA'), 'thunderstorm + hujan');
eq('label cuaca tak dikenal tampil apa adanya', weatherLabel('XXYY'), 'XXYY');
eq('riskLevel batas', [riskLevel(25), riskLevel(26), riskLevel(51), riskLevel(76)], ['Rendah', 'Sedang', 'Tinggi', 'Bahaya']);
eq('skor tak pernah lewat 100', riskScore({ category: 'LIFR', wind: { speedKt: 40, gustKt: 60 }, weather: ['TSRA'], visibilityM: 500 }), 100);
eq('umur laporan (45 menit)', ageMinutes('2026-11-30 08:00:00', Date.parse('2026-11-30T08:45:00Z')), 45);
eq('umur laporan tidak negatif', ageMinutes('2026-11-30 09:00:00', Date.parse('2026-11-30T08:45:00Z')), 0);
eq('jam WIB dari UTC', timeWib('2026-11-30 08:30:00'), '15:30 WIB');
eq('umur untuk tanggal kosong', [ageMinutes(null), timeWib(null)], [null, null]);

console.log(`\n${failures ? '✗' : '✓'} ${checks - failures}/${checks} pemeriksaan lolos`);
process.exit(failures ? 1 : 0);
