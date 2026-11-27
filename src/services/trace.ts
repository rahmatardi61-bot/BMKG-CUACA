// Satu traceId per page load, dikirim sebagai header X-B3-TraceId ke gateway.
// Tanpa ini setiap fetch jadi trace sendiri di Zipkin, sehingga satu halaman
// tampil sebagai belasan pohon terpisah — bukan satu pohon.
//
// ponytail: cukup 16 hex acak; tidak perlu Zipkin SDK. Kalau nanti butuh span
// dari browser (root "page load"), itu langkah berikutnya: butuh endpoint
// penerima span di server.
const KEY = 'bmkg.traceId';
const PATTERN = /^[0-9a-f]{16}$/;

function make(): string {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** traceId untuk sesi page load ini (dibuat sekali, disimpan di sessionStorage). */
export function traceId(): string {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved && PATTERN.test(saved)) return saved;
    const fresh = make();
    sessionStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    return make(); // storage diblokir: tetap jalan, hanya tidak bertahan antar reload
  }
}
