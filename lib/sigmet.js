// ═══════════════════════════════════════════════════════════════════════════
// SIGMET: memilih bulletin yang benar-benar Berlaku sekarang.
//
// Tidak boleh asal tampil. Satu hari ada ~63 bulletin untuk 2 FIR Indonesia
// (WIIF Jakarta, WAAF Ujung Pandang) dan sebagian besar BUKAN peringatan baru:
//
//   "WAAF SIGMET 09 VALID 300723/300915 WAAA- WAAF UJUNG PANDANG FIR
//    CNL SIGMET 05 300515/300915="
//
// Itu bulletin nomor 09 yang tugasnya MEMBATALKAN nomor 05. Kalau daftar
// mentah ditampilkan, pengguna melihat peringatan yang sudah dicabut.
//
// Aturan di sini:
//   1. Kumpulkan nomor yang dibatalkan dari semua bulletin ("CNL SIGMET 05").
//   2. Buang bulletin pembatalnya sendiri (isinya administratif, bukan cuaca).
//   3. Buang bulletin yang nomornya dibatalkan.
//   4. Sisakan yang valid_from <= sekarang <= valid_until.
//   5. Bila satu nomor punya beberapa versi, ambil filling_time terbaru.
// ═══════════════════════════════════════════════════════════════════════════

/** Fenomena dari teks SIGMET. Yang tidak dikenal dibiarkan sebagai kode tipe. */
const PHENOMENA = [
  [/\bVA\b|VOLCANIC ASH/i, 'abu vulkanik'],
  [/TROPICAL CYCLONE|\bTC\b/i, 'siklon tropis'],
  [/SEV TURB/i, 'turbulensi kuat'],
  [/SEV ICE/i, 'icing kuat'],
  [/EMBD TS|OBSC TS|FRQ TS|SQL TS|\bTS\b/i, 'thunderstorm'],
  [/SEV MTW|MTN WAVE/i, 'gelombang gunung'],
  [/HVY DS|DUSTSTORM/i, 'badai debu'],
];

/** Tingkat bahaya untuk UI. */
const DANGER = new Set(['abu vulkanik', 'siklon tropis', 'thunderstorm']);

const toMs = (s) => {
  if (!s) return null;
  const t = Date.parse(String(s).replace(' ', 'T') + 'Z');
  return Number.isNaN(t) ? null : t;
};

/** Nomor yang dibatalkan sebuah bulletin, mis. "CNL SIGMET 05 …" → "05". */
function cancelledSequence(text) {
  return String(text ?? '').match(/CNL SIGMET\s+([0-9A-Z]+)/i)?.[1] ?? null;
}

/**
 * @param {Array<{ type_code?: string, ats_code?: string, sequence_code?: string,
 *   valid_from?: string, valid_until?: string, filling_time?: string,
 *   insert_time?: string, data_text?: string }>} records
 * @param {number} [now] epoch ms (untuk uji)
 * @returns {{ bulletins: Array<object>, dropped: { cancelled: number, expired: number, duplicate: number } }}
 */
export function activeSigmet(records, now = Date.now()) {
  const dropped = { cancelled: 0, expired: 0, duplicate: 0 };

  // 1. Nomor yang dibatalkan (dibaca dari semua bulletin, termasuk yang kedaluwarsa)
  const cancelled = new Set();
  for (const r of records) {
    const seq = cancelledSequence(r.data_text);
    if (seq) cancelled.add(`${r.ats_code ?? ''}/${seq}`);
  }

  // 2–4. Saring
  const alive = [];
  for (const r of records) {
    const key = `${r.ats_code ?? ''}/${r.sequence_code ?? ''}`;
    if (cancelledSequence(r.data_text)) { dropped.cancelled++; continue; } // bulletin pembatal
    if (cancelled.has(key)) { dropped.cancelled++; continue; }             // nomor yang dibatalkan
    const from = toMs(r.valid_from);
    const until = toMs(r.valid_until);
    if (from == null || until == null || now < from || now > until) { dropped.expired++; continue; }
    alive.push(r);
  }

  // 5. Satu nomor satu bulletin — versi terbaru yang dipakai
  const latest = new Map();
  for (const r of alive) {
    const key = `${r.ats_code ?? ''}/${r.sequence_code ?? ''}`;
    const stamp = toMs(r.filling_time) ?? toMs(r.insert_time) ?? 0;
    const prev = latest.get(key);
    if (prev && (toMs(prev.filling_time) ?? 0) >= stamp) { dropped.duplicate++; continue; }
    if (prev) dropped.duplicate++;
    latest.set(key, r);
  }

  const bulletins = [...latest.values()]
    .map((r) => {
      const text = String(r.data_text ?? '');
      const phenomenon = PHENOMENA.find(([re]) => re.test(text))?.[1] ?? (r.type_code === 'WS' ? 'cuaca signifikan' : String(r.type_code ?? ''));
      return {
        fir: r.ats_code ?? null,
        sequence: r.sequence_code ?? null,
        code: r.type_code ?? null, // WS | WC | WV
        phenomenon,
        danger: DANGER.has(phenomenon),
        levels: [...new Set(text.match(/FL\d{2,3}/g) ?? [])],
        validFrom: r.valid_from ?? null,
        validUntil: r.valid_until ?? null,
        text,
      };
    })
    .sort((a, b) => String(a.validFrom).localeCompare(String(b.validFrom)));

  return { bulletins, dropped };
}
