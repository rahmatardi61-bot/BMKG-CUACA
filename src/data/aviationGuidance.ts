// ═══════════════════════════════════════════════════════════════════════════
// PANDUAN PENERBANGAN — konten yang MEMANG bukan data cuaca.
//
// Dipisahkan dari data stasiun supaya jelas: apa yang boleh berubah tiap 30
// menit (METAR/TAF/SIGMET dari BMKG) dan apa yang tidak pernah datang dari API.
//
// Isi berkas ini HANYA dua hal:
//   1. SOP pra-terbang  — prosedur, bukan pengukuran.
//   2. Kontak darurat   — nomor telepon; BMKG tidak menerbitkannya sebagai API.
//
// PERINGATAN: nomor di bawah diwarisi dari data lama dan BELUM diverifikasi ke
// narahubung BMKG. Jangan menambah nomor baru tanpa sumber. Kalau nanti daftar
// resmi diterbitkan BMKG, ganti seluruh `CONTACTS` dengan sumber itu.
//
// Sektor yang benar-benar tidak punya sumber (PIREP) tidak didaftarkan di sini —
// lihat `UNSOURCED_SECTORS` untuk cara UI menandainya.
// ═══════════════════════════════════════════════════════════════════════════

/** Sektor yang tidak punya sumber BMKG sama sekali. Jangan diisi angka. */
export const UNSOURCED_SECTORS = new Set(['pirep']);

/**
 * Perkiraan FIR dari koordinat. Indonesia hanya punya dua FIR:
 * WIIF (Jakarta — Jawa, Sumatera, Kalimantan) dan WAAF (Ujung Pandang —
 * Sulawesi, Bali/Nusa Tenggara, Maluku, Papua).
 * ponytail: batasnya didekati dengan garis bujur 116° BT + Sulawesi Selatan;
 * cukup untuk memilih FIR, bukan untuk navigasi. Ganti kalau BMKG memberi batas resmi.
 * @returns {'WIIF'|'WAAF'}
 */
export function firForCoords(lon: number): 'WIIF' | 'WAAF' {
  return Number(lon) >= 116 ? 'WAAF' : 'WIIF';
}

/** SOP umum — berlaku di bandara mana pun. Ditampilkan apa adanya. */
export const SOP_COMMON = [
  'Dapatkan clearance ATIS terbaru sebelum pushback.',
  'Koordinasikan dengan ATC Arrival/Departure sebelum memasuki runway.',
  'Periksa SIGMET dan TAF terbaru dari BMKG sebelum departure.',
  'Laporkan turbulensi yang dijumpai ke ATC sebagai PIREP.',
];

/** SOP tambahan per ICAO, bila ada yang khusus. Kosong = cukup SOP umum. */
export const SOP_BY_ICAO: Record<string, string[]> = {
  WIHH: ['Aktifkan proteksi petir pada avionik jika memasuki area cumulonimbus.'],
  WIII: ['Aktifkan proteksi petir pada avionik jika memasuki area cumulonimbus.'],
};

/**
 * Kontak darurat per ICAO.
 * BELUM DIVERIFIKASI — lihat peringatan di kepala berkas.
 */
export const CONTACTS: Record<string, Array<{ label: string; number: string }>> = {
  WIHH: [
    { label: 'ATC TWR Halim', number: '021-5591550' },
    { label: 'MWO Jakarta', number: '021-6541539' },
    { label: 'ACC Jakarta', number: '021-5501008' },
    { label: 'Basarnas Pusat', number: '115' },
  ],
  WIII: [
    { label: 'ATC TWR Soetta', number: '021-5591550' },
    { label: 'MWO Jakarta', number: '021-6541539' },
    { label: 'ACC Jakarta', number: '021-5501008' },
    { label: 'Basarnas Pusat', number: '115' },
  ],
  WARR: [
    { label: 'ATC Juanda', number: '031-8667451' },
    { label: 'ATC Approach Juanda', number: '031-8667452' },
    { label: 'Basarnas Surabaya', number: '115' },
  ],
  WICC: [
    { label: 'ATC Husein Sastranegara', number: '022-6031355' },
    { label: 'Basarnas Bandung', number: '115' },
  ],
  WIMM: [
    { label: 'ATC Kualanamu', number: '061-88810001' },
    { label: 'MWO Medan', number: '061-6617477' },
    { label: 'Basarnas Medan', number: '115' },
  ],
  WAAA: [
    { label: 'ATC Sultan Hasanuddin', number: '0411-554111' },
    { label: 'Basarnas Makassar', number: '115' },
  ],
  WADD: [
    { label: 'ATC Ngurah Rai', number: '0361-9351011' },
    { label: 'Basarnas Bali', number: '115' },
  ],
  WAHS: [
    { label: 'ATC Ahmad Yani', number: '024-7603333' },
    { label: 'Basarnas Semarang', number: '115' },
  ],
  WAMM: [
    { label: 'ATC Sam Ratulangi', number: '0431-863111' },
    { label: 'Basarnas Manado', number: '115' },
  ],
  WIPP: [
    { label: 'ATC SMB II Palembang', number: '0711-411111' },
    { label: 'Basarnas Nasional', number: '115' },
  ],
  WIBB: [
    { label: 'ATC SSK II Pekanbaru', number: '0761-571411' },
    { label: 'Basarnas Riau', number: '115' },
  ],
  WIDD: [
    { label: 'ATC Hang Nadim', number: '0778-761411' },
    { label: 'Bea Cukai Batam', number: '0778-462211' },
    { label: 'Basarnas Kepri', number: '115' },
  ],
};

export function sopFor(icao: string): string[] {
  return [...SOP_COMMON, ...(SOP_BY_ICAO[icao] ?? [])];
}

export function contactsFor(icao: string): Array<{ label: string; number: string }> {
  return CONTACTS[icao] ?? [];
}
