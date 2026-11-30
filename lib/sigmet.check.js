// ═══════════════════════════════════════════════════════════════════════════
// UJI PENYARING SIGMET — record di bawah ini diambil apa adanya dari
// GET /api/v1/sigmet?db=ID (30 Nov 2026). Yang paling penting diuji:
// bulletin "CNL SIGMET" tidak boleh muncul sebagai peringatan aktif.
//
// Jalankan: node lib/sigmet.check.js
// ═══════════════════════════════════════════════════════════════════════════
import { activeSigmet } from './sigmet.js';

let checks = 0;
let failures = 0;
function eq(label, a, b) {
  checks++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    failures++;
    console.log(`✗ ${label}\n    hasil   : ${JSON.stringify(a)}\n    harusnya: ${JSON.stringify(b)}`);
  }
}

const rec = (over) => ({
  type_code: 'WS',
  ats_code: 'WAAF',
  sequence_code: '10',
  valid_from: '2026-11-30 07:32:00',
  valid_until: '2026-11-30 10:00:00',
  filling_time: '2026-11-30 07:32:00',
  data_text: 'WAAF SIGMET 10 VALID 300732/301000 WAAA- WAAF UJUNG PANDANG FIR EMBD TS OBS WI S0351 E13556 TOP FL520 MOV WSW 05KT INTSF=',
  ...over,
});

// Waktu acuan: 30 Nov 2026 08:00 UTC
const NOW = Date.parse('2026-11-30T08:00:00Z');

// ── 1. Bulletin aktif: fenomena, level, masa berlaku ──────────────────────
{
  const { bulletins } = activeSigmet([rec({})], NOW);
  eq('satu bulletin aktif', bulletins.length, 1);
  eq('fenomena thunderstorm', bulletins[0].phenomenon, 'thunderstorm');
  eq('ditandai berbahaya', bulletins[0].danger, true);
  eq('level FL520', bulletins[0].levels, ['FL520']);
  eq('fir', bulletins[0].fir, 'WAAF');
}

// ── 2. Bulletin pembatalan TIDAK boleh lolos, dan nomor yang dibatalkan ikut hilang ──
{
  const records = [
    rec({ sequence_code: '05', valid_from: '2026-11-30 05:15:00', valid_until: '2026-11-30 09:15:00',
          data_text: 'WAAF SIGMET 05 VALID 300515/300915 WAAA- WAAF UJUNG PANDANG FIR EMBD TS OBS WI ...=' }),
    rec({ sequence_code: '09', valid_from: '2026-11-30 07:23:00', valid_until: '2026-11-30 09:15:00',
          filling_time: '2026-11-30 07:23:00',
          data_text: 'WAAF SIGMET 09 VALID 300723/300915 WAAA- WAAF UJUNG PANDANG FIR CNL SIGMET 05 300515/300915=' }),
  ];
  const { bulletins, dropped } = activeSigmet(records, NOW);
  eq('semua hilang setelah pembatalan', bulletins.length, 0);
  eq('dua bulletin dibuang (pembatal + yang dibatalkan)', dropped.cancelled, 2);
}

// ── 3. Kedaluwarsa / belum berlaku ────────────────────────────────────────
{
  const records = [
    rec({ sequence_code: '01', valid_from: '2026-11-30 01:30:00', valid_until: '2026-11-30 07:30:00' }),
    rec({ sequence_code: '02', valid_from: '2026-11-30 09:00:00', valid_until: '2026-11-30 12:00:00' }),
  ];
  const { bulletins, dropped } = activeSigmet(records, NOW);
  eq('tidak ada yang aktif', bulletins.length, 0);
  eq('dua dianggap kedaluwarsa', dropped.expired, 2);
}

// ── 4. Satu nomor beberapa versi → pakai filling_time terbaru ─────────────
{
  const records = [
    rec({ sequence_code: '10', filling_time: '2026-11-30 07:32:00', data_text: 'WAAF SIGMET 10 ... OBS TOP FL520=' }),
    rec({ sequence_code: '10', filling_time: '2026-11-30 07:50:00', data_text: 'WAAF SIGMET 10 ... FCST TOP FL560=' }),
  ];
  const { bulletins } = activeSigmet(records, NOW);
  eq('tetap satu bulletin', bulletins.length, 1);
  eq('versi terbaru yang dipakai', bulletins[0].text.includes('FL560'), true);
}

// ── 5. Abu vulkanik & siklon tropis dikenali sebagai bahaya ───────────────
{
  const va = activeSigmet([rec({ type_code: 'WV', sequence_code: '07', data_text: 'WAAF SIGMET 07 VA CLD OBS AT 0630Z FL300 MOV E 20KT=' })], NOW);
  eq('abu vulkanik', [va.bulletins[0].phenomenon, va.bulletins[0].danger], ['abu vulkanik', true]);

  const tc = activeSigmet([rec({ type_code: 'WC', sequence_code: '03', data_text: 'WAAF SIGMET 03 TC OBS WI S0500 E12000 TOP FL450=' })], NOW);
  eq('siklon tropis', [tc.bulletins[0].phenomenon, tc.bulletins[0].danger], ['siklon tropis', true]);

  const turb = activeSigmet([rec({ sequence_code: '04', data_text: 'WIIF SIGMET 04 SEV TURB FCST FL180/FL380=' })], NOW);
  eq('turbulensi kuat bukan kategori bahaya', [turb.bulletins[0].phenomenon, turb.bulletins[0].danger], ['turbulensi kuat', false]);
  eq('dua level terbaca', turb.bulletins[0].levels, ['FL180', 'FL380']);
}

// ── 6. Dua FIR sekaligus, diurutkan menurut validFrom ─────────────────────
{
  const records = [
    rec({ ats_code: 'WIIF', sequence_code: '11', valid_from: '2026-11-30 07:45:00', valid_until: '2026-11-30 11:00:00' }),
    rec({ ats_code: 'WAAF', sequence_code: '10', valid_from: '2026-11-30 07:32:00', valid_until: '2026-11-30 10:00:00' }),
  ];
  const { bulletins } = activeSigmet(records, NOW);
  eq('dua FIR tampil', bulletins.map((b) => b.fir), ['WAAF', 'WIIF']);
}

// ── 7. Daftar kosong tidak meledak ────────────────────────────────────────
{
  const r = activeSigmet([], NOW);
  eq('kosong', [r.bulletins.length, r.dropped.cancelled, r.dropped.expired], [0, 0, 0]);
}

console.log(`\n${failures ? '✗' : '✓'} ${checks - failures}/${checks} pemeriksaan lolos`);
process.exit(failures ? 1 : 0);
