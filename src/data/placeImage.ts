// Foto tempat: satu sumber untuk kartu "Aktivitas Sekitar" DAN drawer detail
// lokasi. BE boleh tidak mengirim `images[]` (sekarang memang kosong untuk semua
// venue Yogyakarta) — dua tempat itu harus jatuh ke gambar yang SAMA, jangan
// sampai kartu bergambar dan detail lokasinya kosong.
export const PLACE_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1568992687947-868a62a9f521?auto=format&fit=crop&w=300&q=80';

export function placeImage(url?: string | null): string {
  return url || PLACE_FALLBACK_IMAGE;
}
