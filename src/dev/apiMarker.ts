// ═══════════════════════════════════════════════════════════════════════════
// API BOX MARKER — alat dev (BUKAN untuk publik)
// ---------------------------------------------------------------------------
// Cara kerja:
//  1. `window.fetch` di-patch (dev-only, via initApiMarkerDevTools di main.ts)
//     → SEMUA request terekam otomatis: URL asli + status + sample response.
//  2. Directive `v-api-marker="'cardId'"` di tiap kartu → border 3px + chip
//     + tooltip (nama API, query terakhir, sample response).
//  3. Panel kecil kanan-bawah: rekap semua API — yang terpakai vs yang tidak
//     pernah dipanggil (kandidat dibuang), per analogi v-chip/v-tooltip
//     Vuetify (project ini tidak pakai Vuetify → dibuat manual dengan DOM).
//
// Border:
//  - merah    = nilai kartu dari API live
//  - amber    = campuran (ada child/nilai yang pakai API, ada yang mock/statis)
//  - abu-abu  = MOCK (data mock/estimasi, tanpa API live)
// ═══════════════════════════════════════════════════════════════════════════
import type { Directive } from 'vue';

// Aktif jika salah satu:
//   1. dev server (`npm run dev`)                 — otomatis
//   2. env VITE_API_MARKER=1 (Vercel/.env lokal)  — selalu aktif di build itu
//   3. URL ?apimarker=1                           — aktif sesi itu saja
// MATI jika URL memuat ?apimarker=0 (menang atas semua di atas) — dipakai saat
// membandingkan tampilan tanpa border/chip, tanpa perlu ubah env atau restart.
const MARKER_PARAM = /[?&]apimarker=([^&]*)/.exec(window.location.search)?.[1];
export const MARKER_ACTIVE =
  MARKER_PARAM === '0'
    ? false
    : MARKER_PARAM === '1' ||
      import.meta.env.VITE_API_MARKER === '1' ||
      import.meta.env.DEV;
const DEV = MARKER_ACTIVE;

// ── Definisi API: urutan match penting (spesifik dulu) ──────────────────────
type ApiDef = { id: string; short: string; name: string; urlHint: string };
const API_DEFS: (ApiDef & { match: RegExp })[] = [
  { id: 'official-forecast', short: 'open-data', name: 'Open Data RESMI: prakiraan-cuaca (adm4)', urlHint: 'api.bmkg.go.id/publik/prakiraan-cuaca?adm4=…', match: /api\.bmkg\.go\.id\/publik\/prakiraan-cuaca/ },
  { id: 'nowcast', short: 'nowcast', name: 'Peringatan Dini Nowcast (RSS resmi)', urlHint: 'www.bmkg.go.id/alerts/nowcast/id', match: /\/alerts\/nowcast\/id/ },
  { id: 'public-warning-cyclone', short: 'cyclone', name: 'Public API: peringatan siklon', urlHint: '…/api/public/weather/warning/cyclone', match: /api\/public\/weather\/warning\/cyclone/ },
  { id: 'public-warning', short: 'warning', name: 'Public API: peringatan cuaca', urlHint: '…/api/public/weather/warning?lat&long', match: /api\/public\/weather\/warning|\/api\/weather\/alerts/ },
  { id: 'public-weekly', short: 'weekly-t', name: 'Public API: suhu mingguan', urlHint: '…/api/public/weather/weekly-temperature', match: /weekly-temperature|\/api\/weather\/weekly-temperature/ },
  { id: 'public-video', short: 'video', name: 'Public API: video berita', urlHint: '…/api/public/weather/video-latest', match: /video-latest/ },
  { id: 'public-banners', short: 'banners', name: 'Public API: banner', urlHint: '…/api/public/banners', match: /\/api\/public\/banners/ },
  { id: 'df-forecast', short: 'df/coord', name: 'DF Forecast: prakiraan 10 hari + per jam', urlHint: '…/api/df/v1/forecast/coord?lat&lon', match: /api\/df\/v1\/forecast\/coord|\/api\/weather\/forecast/ },
  { id: 'df-adm', short: 'df/adm', name: 'DF Adm: resolve wilayah admin', urlHint: '…/api/df/v1/adm/coord?lat&lon', match: /api\/df\/v1\/adm\/coord|\/api\/geo\/region/ },
  { id: 'df-amandemen', short: 'amandemen', name: 'DF Amandemen: update peringatan', urlHint: '…/api/df/v1/amandemen/coord', match: /amandemen\/coord|\/api\/weather\/amendment/ },
  { id: 'presentwx', short: 'present', name: 'Present Weather: cuaca saat ini', urlHint: '…/api/presentwx/coord?lat&lon', match: /api\/presentwx\/coord|\/api\/weather\/current/ },
  { id: 'sunset', short: 'sunset', name: 'API v1: waktu matahari terbit/terbenam', urlHint: '…/api/v1/sunset/json', match: /api\/v1\/sunset\/json|\/api\/(sky|weather)\/sun-times/ },
  { id: 'maritim-nearest', short: 'maritim-ish', name: 'Cuaca BMKG: wilayah laut terdekat (basis lama)', urlHint: '…/api/v1/public/maritim/nearest-location', match: /\/maritime-weather\/nearest|\/marine-weather\/nearest/ },
  { id: 'tcwc-cyclone', short: 'tcwc', name: 'TCWC: siklon tropis', urlHint: '…/api/v1/tcwc/cyclone/all', match: /tcwc\/cyclone|\/api\/weather\/cyclones/ },
  { id: 'tews', short: 'tews', name: 'Open Data: gempa (TEWS)', urlHint: 'data.bmkg.go.id/DataMKG/TEWS/…', match: /DataMKG\/TEWS/ },
  { id: 'maritim-regions', short: 'wil-perairan', name: 'Maritim: daftar/pencarian 379 wilayah perairan', urlHint: 'dataweb.bmkg.go.id/maritim/fisp/multi-api/wipro_id-en.json', match: /\/api\/marine\/regions/ },
  { id: 'maritim-region', short: 'perairan', name: 'Maritim: prakiraan per jam satu wilayah', urlHint: '…/multi-api/perairan/{code}.json', match: /\/api\/marine\/region/ },
  { id: 'maritim-ports', short: 'pl-list', name: 'Maritim: daftar 680 pelabuhan', urlHint: '…/multi-api/port_id-en.json', match: /\/api\/marine\/ports/ },
  { id: 'maritim-port', short: 'pelabuhan', name: 'Maritim: pelabuhan + pasut per jam', urlHint: '…/multi-api/pelabuhan/{code}.json', match: /\/api\/marine\/port/ },
  { id: 'maritim-geo', short: 'geo-maritim', name: 'Maritim: 379 polygon + 676 titik pelabuhan', urlHint: '…/multi-api/wilpro_wport_en-id.json', match: /\/api\/marine\/geo/ },
  { id: 'maritim-warnings', short: 'peringatan', name: 'Maritim: gelombang tinggi + banjir rob', urlHint: '…/multi-api/wave-warning.json + banjirrob_combine.json', match: /\/api\/marine\/warnings/ },
  { id: 'dwt', short: 'dwt', name: 'DWT: cuaca kecamatan/stasiun (jalan+kereta)', urlHint: 'dwt.bmkg.go.id/event/source/dwt/apiDF_*', match: /dwt\/apiDF_/ },
  { id: 'blog-wp', short: 'berita', name: 'Berita WordPress BMKG (WP REST)', urlHint: 'cuaca.bmkg.go.id/blog/wp-json/wp/v2/…', match: /\/blog\/wp-json|\/api\/news/ },
  { id: 'overpass', short: 'overpass', name: 'Overpass API: POI OpenStreetMap', urlHint: 'overpass-api.de/api/interpreter', match: /overpass-api\.de/ },
  { id: 'nominatim', short: 'nominatim', name: 'Nominatim: geocode OSM', urlHint: 'nominatim.openstreetmap.org/search', match: /nominatim\.openstreetmap\.org/ },
  { id: 'osrm', short: 'osrm', name: 'OSRM: routing', urlHint: 'router.project-osrm.org/route', match: /router\.project-osrm\.org/ },
  { id: 'satelit', short: 'satelit', name: 'Citra Satelit inderaja (fallback <img>, bukan fetch)', urlHint: 'inderaja.bmkg.go.id/IMAGE/HIMA/H08_*.png', match: /inderaja\.bmkg\.go\.id/ },
  { id: 'satellite-modelrun', short: 'sat-tile-api', name: 'Satellite Tile API: daftar 18 frame (modelrun)', urlHint: 'satellite.bmkg.go.id/api22/modelrun', match: /satellite\.bmkg\.go\.id\/api22\/modelrun/ },
  { id: 'aviation-summary', short: 'aviation-sum', name: 'Web Aviation: ringkasan semua bandara (METAR+SPECI, 22 stasiun, 1 request)', urlHint: 'web-aviation.bmkg.go.id/api/v1/metar-speci/{icao,icao,…}', match: /\/api\/aviation\/summary/ },
  { id: 'aviation-metar', short: 'METAR', name: 'Web Aviation: METAR + SPECI terakhir per bandara', urlHint: 'web-aviation.bmkg.go.id/api/v1/metar-speci/{icao}', match: /\/api\/aviation\/metar/ },
  { id: 'aviation-taf', short: 'TAF', name: 'Web Aviation: prakiraan terminal (TAF) per periode', urlHint: 'web-aviation.bmkg.go.id/api/v1/taf/{icao}', match: /\/api\/aviation\/taf/ },
  { id: 'aviation-sigmet', short: 'SIGMET', name: 'Web Aviation: SIGMET aktif (CNL & kedaluwarsa disaring)', urlHint: 'web-aviation.bmkg.go.id/api/v1/sigmet', match: /\/api\/aviation\/sigmet/ },
  { id: 'local-json', short: 'lokal', name: 'File mock lokal (snapshot/aset)', urlHint: '/data/*.json', match: /^\/(data|sectors|ports)\.json/ },
];

function matchApiId(url: string): string {
  for (const d of API_DEFS) if (d.match.test(url)) return d.id;
  return 'lainnya';
}

// ── Store: request terakhir per API ──────────────────────────────────────────
export type ApiCall = { url: string; method: string; status: number; sample: string; at: string };
const callsById = new Map<string, ApiCall[]>();
const totalById = new Map<string, number>();

/** Dipanggil dari patch window.fetch (dev-only). Tidak melempar error. */
export function recordApiCall(url: string, method: string, status: number, body: string): void {
  const id = matchApiId(url);
  const call: ApiCall = { url, method, status, sample: body.slice(0, 100_000), at: new Date().toISOString() };
  const list = callsById.get(id) ?? [];
  list.push(call);
  if (list.length > 3) list.shift();
  callsById.set(id, list);
  totalById.set(id, (totalById.get(id) ?? 0) + 1);
}

export function callCount(id: string): number { return totalById.get(id) ?? 0; }
export function lastCall(id: string): ApiCall | undefined { const l = callsById.get(id); return l?.[l.length - 1]; }

// ── Markers per kartu ─────────────────────────────────────────────────────────
export type CardMarker = {
  kind: 'live' | 'mixed' | 'mock';
  apis: string[];            // id API (harus ada di API_DEFS, atau 'lainnya')
  parts?: { type: 'live' | 'mock' | 'est'; label: string }[]; // rincian per bagian
  note?: string;
};
export const CARD_MARKERS: Record<string, CardMarker> = {
  hero: {
    kind: 'live', apis: ['df-forecast', 'presentwx'],
    note: "Kartu 'Hari Ini' = kondisi live saat ini; strip 7 hari = slot pertama tiap grup (df-forecast). API tidak punya tmin/tmax & probabilitas hujan → keduanya di-skip (badge % = tp×20, aproksimasi).",
  },
  'current-weather': {
    kind: 'live', apis: ['df-forecast', 'df-adm', 'presentwx', 'sunset'],
    parts: [{ type: 'est', label: 'UV: proksi tcc (bukan UV asli)' }, { type: 'est', label: '"Terasa seperti": rumus t + (hu-50)/10' }],
    note: 'Info matahari (sunset API), wilayah (df/adm).',
  },
  'forecast-panel': {
    kind: 'live', apis: ['df-forecast', 'official-forecast'],
    note: 'Tab Suhu = satu suhu per hari (slot pertama, tanpa min/max). Fallback resmi open-data bila df kosong.',
  },
  alerts: {
    kind: 'live', apis: ['public-warning', 'public-warning-cyclone', 'nowcast'],
    note: 'Nowcast (resmi, per provinsi) menang atas warning internal. Cyclone terdampak jarang (hanya saat ada siklon).',
  },
  news: {
    kind: 'live', apis: ['blog-wp', 'public-video'],
    parts: [{ type: 'mock', label: 'Fallback: artikel mock saat WP 502 (sering)' }],
  },
  earthquake: { kind: 'live', apis: ['tews'], note: 'autogempa + gempadirasakan, 2 endpoint TEWS.' },
  satellite: {
    kind: 'live', apis: ['satellite-modelrun', 'satelit'],
    note: 'Peta Leaflet interaktif + tile Himawari (satellite.bmkg.go.id/api22, CORS *, 18 frame @10 mnt; modelrun terekam fetch, tile dimuat Leaflet via <img> → tak tampak di patch). Fallback mock: inderaja PNG.',
  },
  'major-cities': {
    kind: 'mock', apis: [], parts: [{ type: 'mock', label: 'Kartu mock: landmark + nama kota (auto-geser & fetch sengaja dimatikan, 16 Sep)' }],
  },
  transport: {
    kind: 'mixed', apis: ['dwt', 'maritim-regions', 'maritim-region'],
    parts: [
      { type: 'live', label: 'Jalan Raya: DWT kecamatan terdekat' },
      { type: 'live', label: 'Kereta: DWT stasiun terdekat (178 stasiun)' },
      { type: 'live', label: 'Maritim: perairan resmi (fix currentSlot 15 Sep)' },
      { type: 'mock', label: 'Penerbangan: MOCK/PAUSED (menunggu data partner)' },
    ],
  },
  'weather-activity': {
    kind: 'mixed', apis: ['df-forecast', 'maritim-regions', 'maritim-region', 'maritim-ports', 'aviation-metar', 'aviation-taf'],
    parts: [
      { type: 'live', label: 'Aktivitas umum: forecast live' },
      { type: 'live', label: 'Aktivitas penerbangan: METAR + SPECI bandara terdekat, prakiraan dari TAF' },
      { type: 'live', label: 'Pesisir & Laut: gelombang, cuaca, suhu, kelembapan, arus — dok PERAIRAN wilayah titik ini' },
      { type: 'live', label: 'Pelayaran: gelombang, angin+gust, arus — dok PERAIRAN + pelabuhan terdekat' },
      { type: 'est', label: 'ISPU/AQI: ESTIMASI sintetis (tidak ada sumber resmi)' },
      { type: 'mock', label: 'Indeks kenyamanan: label mock' },
    ],
  },
  'marine-map': {
    kind: 'mixed', apis: ['maritim-geo', 'maritim-warnings'],
    parts: [
      { type: 'live', label: 'Batas 379 polygon resmi dari geojson (Point pelabuhan difilter — dulu 676 pin menutupi peta)' },
      { type: 'live', label: 'Warna & label HANYA wilayah yang masuk wave-warning (dataweb tidak punya bulk kategori)' },
      { type: 'live', label: 'Klik polygon → dok prakiraan per jam wilayah itu (1 request per klik)' },
      { type: 'mock', label: 'Layer angin/cuaca: SNAPSHOT mock (sectors.json) — API maritim tidak punya angin per wilayah' },
      { type: 'mock', label: 'Mode Pelabuhan: snapshot ports.json (13) — hanya pelabuhan TERDEKAT yang live (680 di API)' },
    ],
  },
  'port-tide': {
    kind: 'live', apis: ['maritim-ports'],
    parts: [
      { type: 'live', label: 'Pelabuhan terdekat dari koordinat → 24 titik per jam (bukan 4 slot ringkasan)' },
      { type: 'live', label: 'Pasang/Surut = max/min `tides` hari ini — API tidak punya tabel pasut terpisah' },
      { type: 'live', label: 'Jarak pandang `visibility` dalam KILOMETER (basis lama meter)' },
    ],
    note: 'Dok yang sama dipakai widget & /maritim, jadi request-nya ikut cache 10 menit (bukan hit ulang tiap render).',
  },
  'around-activity': {
    kind: 'mixed', apis: ['df-forecast', 'overpass'],
    parts: [{ type: 'mock', label: 'Daftar POI: kurasi mock (cityLandmarks)' }],
    note: 'Nilai cuaca per titik POI live (1 request df/coord per POI).',
  },
  'land-based': {
    kind: 'mixed', apis: ['df-forecast', 'dwt', 'overpass', 'nominatim', 'osrm'],
    parts: [{ type: 'mock', label: 'Pilihan lokasi awal: daftar mock' }],
    note: 'Forecast per titik rute live; fallback mock saat API gagal.',
  },
  'maritime-advisor': {
    kind: 'mixed', apis: ['maritim-regions', 'maritim-region', 'maritim-ports'],
    parts: [
      { type: 'live', label: 'Tingkat risiko + skor: turunan kita dari kategori resmi wave_cat' },
      { type: 'live', label: 'Drawer Pelayaran: gelombang, angin+gust, arus, jarak pandang, rentang pasut (dok PELABUHAN terdekat)' },
      { type: 'live', label: 'Drawer Pesisir: gelombang pesisir, cuaca, suhu, kelembapan, arus (dok PERAIRAN wilayah titik ini)' },
      { type: 'live', label: 'Status cuaca: kalimat disusun dari nilai dok, bukan narasi tetap' },
      { type: 'mock', label: 'Drawer Migas/Wisata/Umum (dibuka lewat parameter embed): parameter & advisori masih mock' },
      { type: 'mock', label: 'SOP checklist & kontak darurat: panduan, bukan data cuaca (nomor belum diverifikasi)' },
    ],
    note: 'Tanpa tab: satu drawer = satu sektor. "Pesisir & Laut" → drawer Pesisir, "Aktivitas Pelayaran" → drawer Pelayaran. Jarak pandang & pasut hanya ada di dok pelabuhan; rentang pasut = max/min tides hari ini (bukan tabel pasut resmi).',
  },
  'aviation-advisor': {
    kind: 'mixed', apis: ['aviation-metar', 'aviation-taf', 'aviation-sigmet'],
    parts: [
      { type: 'live', label: 'Sektor komersial & kargo: METAR (parameter, kategori, skor risiko)' },
      { type: 'live', label: 'Prakiraan: TAF (TEMPO/BECMG/FM, PROB30/40)' },
      { type: 'live', label: 'Sektor SIGMET: bulletin yang berlaku, disaring per FIR bandara' },
      { type: 'mock', label: 'SOP checklist & kontak darurat: panduan, bukan data cuaca (nomor belum diverifikasi)' },
    ],
    note: 'Kategori VFR/MVFR/IFR/LIFR & skor risiko = turunan kita, bukan kategori resmi BMKG.',
  },
  'aviation-page': {
    kind: 'live', apis: ['aviation-summary', 'aviation-sigmet', 'aviation-metar', 'aviation-taf'],
    parts: [
      { type: 'live', label: 'Daftar 22 bandara: 1 permintaan summary (METAR+SPECI sekaligus)' },
      { type: 'live', label: 'SIGMET aktif: disaring dari bulletin pembatalan & kedaluwarsa' },
      { type: 'live', label: 'Detail baris: METAR + TAF, diambil saat baris diklik' },
    ],
    note: 'Kategori VFR/MVFR/IFR/LIFR = turunan kita (ambang ICAO/FAA), bukan kategori resmi BMKG.',
  },
  'maritim-page': {
    kind: 'live', apis: ['maritim-regions', 'maritim-region', 'maritim-ports', 'maritim-port', 'maritim-warnings'],
    parts: [
      { type: 'live', label: 'Wilayah perairan: titik-dalam-poligon dari geojson (379 polygon), bukan pencocokan nama' },
      { type: 'live', label: 'Prakiraan per JAM: 24 titik hari ini + 17 titik per 3 jam' },
      { type: 'live', label: 'Pelabuhan terdekat + pasut per jam (`tides` meter)' },
      { type: 'live', label: 'Peringatan gelombang tinggi & banjir rob per kecamatan' },
      { type: 'live', label: 'Pemilih 379 perairan & 680 pelabuhan — filter di klien (API tanpa pencarian)' },
    ],
    note: 'Status warna (aman/waspada/siaga/bahaya) = turunan kita dari kategori resmi wave_cat, bukan keputusan BMKG. Tanpa peta: batas wilayah ada di kartu dashboard.',
  },
  'marine-weather': {
    kind: 'live', apis: ['maritim-nearest'],
    parts: [{ type: 'live', label: 'Wilayah laut terdekat — SATU-SATUNYA maritim yang masih di cuaca.bmkg.go.id (kode lama F.09)' }],
    note: 'Kode wilayah basis lama tidak bisa dipetakan ke kode dataweb lewat nama: 2 dari 4 kota gagal.',
  },
  'location-search': {
    kind: 'mock', apis: [],
    parts: [{ type: 'mock', label: 'POI statis (poiSearchData.ts)' }],
  },
};

// ── Directive v-api-marker ───────────────────────────────────────────────────
const BORDER: Record<CardMarker['kind'], string> = {
  live: '#ef4444',  // merah — API live
  mixed: '#f59e0b', // amber — campuran (child pakai API)
  mock: '#94a3b8',  // abu — mock/statis
};

function el(tag: string, style: Partial<CSSStyleDeclaration>, text?: string): HTMLElement {
  const n = document.createElement(tag);
  Object.assign(n.style, style);
  if (text !== undefined) n.textContent = text;
  return n;
}

/**
 * Respons BMKG dikirim sebagai JSON satu baris tanpa spasi — kalau ditempel apa
 * adanya di <pre>, hasilnya dinding karakter yang mustahil dibaca. Cetak ulang
 * dengan indentasi. Bukan JSON (respons error teks/HTML) → biarkan apa adanya.
 */
function prettyJson(text: string): string {
  try { return JSON.stringify(JSON.parse(text), null, 2); } catch { return text; }
}

function defOf(id: string): ApiDef | undefined {
  return API_DEFS.find(d => d.id === id);
}
function defName(id: string): string {
  if (id === 'lainnya') return 'Lainnya (tidak terpetakan)';
  return defOf(id)?.name ?? id;
}

const tooltip = el('div', {
  position: 'fixed', zIndex: '1000000', display: 'none',
  minWidth: '220px', maxWidth: '440px',
  background: '#0f172a', color: '#e2e8f0',
  border: `2px solid ${BORDER.live}`, borderRadius: '8px',
  padding: '10px 12px', fontSize: '11px', lineHeight: '1.45',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  boxShadow: '0 8px 24px rgba(0,0,0,.45)', userSelect: 'text', cursor: 'auto',
  maxHeight: '70vh', overflowY: 'auto',
});
document.body?.appendChild(tooltip);

async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; }
  catch {
    try {
      const ta = el('textarea', { position: 'fixed', opacity: '0' }, t) as HTMLTextAreaElement;
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch { return false; }
  }
}

function miniBtn(label: string): HTMLElement {
  return el('button', {
    background: '#334155', color: '#e2e8f0', border: 'none', borderRadius: '4px',
    padding: '1px 7px', fontSize: '10px', cursor: 'pointer', fontWeight: '700', flexShrink: '0',
  }, label);
}

function copyBtn(getText: () => string): HTMLElement {
  const b = miniBtn('\u{1F4CB} salin');
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const ok = await copyText(getText());
    b.textContent = ok ? '\u2705 tersalin' : '\u274c gagal';
    setTimeout(() => { b.textContent = '\u{1F4CB} salin'; }, 1200);
  });
  return b;
}

function tRow(label: string, value: string, color = '#94a3b8', copyValue?: string): HTMLElement {
  const row = el('div', { margin: '2px 0', display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: '6px' });
  row.appendChild(el('span', { color, fontWeight: '700' }, label));
  // minWidth 0: tanpa ini teks panjang menolak menyusut dan tombol salin terlempar ke baris bawah
  row.appendChild(el('span', { color: '#e2e8f0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', flex: '1 1 0', minWidth: '0' }, value));
  if (copyValue !== undefined) row.appendChild(copyBtn(() => copyValue));
  return row;
}

function renderTooltip(marker: CardMarker, cardId: string): void {
  tooltip.textContent = '';
  const kindLabel = marker.kind === 'live' ? 'LIVE' : marker.kind === 'mixed' ? 'CAMPURAN' : 'MOCK';
  tooltip.style.borderColor = BORDER[marker.kind];
  tooltip.appendChild(el('div', { fontWeight: '800', fontSize: '12px', marginBottom: '6px' },
    `API BOX · ${cardId} — ${kindLabel}`));

  if (marker.apis.length === 0) {
    tooltip.appendChild(el('div', { color: '#94a3b8', margin: '2px 0' }, 'Tidak ada API live.'));
  }
  for (const id of marker.apis) {
    const head = el('div', { marginTop: '6px', borderBottom: '1px solid #334155', paddingBottom: '3px' });
    head.appendChild(el('span', { color: '#fbbf24', fontWeight: '800', marginRight: '6px' }, '▸'));
    head.appendChild(el('span', { color: '#f8fafc', fontWeight: '800' }, defName(id)));
    tooltip.appendChild(head);

    const n = callCount(id);
    const last = lastCall(id);
    tooltip.appendChild(tRow('calls', String(n), n > 0 ? '#4ade80' : '#64748b'));
    if (last) {
      tooltip.appendChild(tRow('query', `${last.method} ${last.url.slice(0, 300)}`, '#7dd3fc', `${last.method} ${last.url}`));
      // dipotong SETELAH diindentasi: memotong JSON mentah bikin hasilnya tak bisa di-parse
      const pretty = prettyJson(last.sample);
      const LIMIT = 4000;
      const shown = pretty.slice(0, LIMIT);
      const pre = el('pre', {
        // scroll ADA DI SINI, bukan di kartu API BOX: satu area kode = satu scroll,
        // supaya tooltip-nya tidak ikut memanjang dan kartu lain tidak terdorong
        whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', tabSize: '2',
        maxHeight: '360px', overflow: 'auto',
        background: '#1e293b', borderRadius: '4px', padding: '6px 8px', fontSize: '10px', color: '#a5f3fc', margin: '2px 0 6px',
      }, shown);
      // default terbuka; tombol kecil untuk melipat kalau tooltip-nya sudah terlalu panjang
      const fold = miniBtn('\u25be lipat');
      fold.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = pre.style.display !== 'none';
        pre.style.display = open ? 'none' : '';
        fold.textContent = open ? '\u25b8 buka' : '\u25be lipat';
      });

      const sh = el('div', { color: '#64748b', marginTop: '4px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' });
      sh.appendChild(el('span', { flex: '1 1 auto', minWidth: '0' }, `sample (status ${last.status}, ${last.sample.length} ch${pretty.length > LIMIT ? `, tampil ${LIMIT}` : ''}):`));
      // tombol salin tetap memberi respons MENTAH (yang bisa dipakai ulang), bukan hasil indentasi
      sh.appendChild(copyBtn(() => last.sample));
      sh.appendChild(fold);
      tooltip.appendChild(sh);
      tooltip.appendChild(pre);
    } else {
      tooltip.appendChild(tRow('sample', 'belum ada call terekam (klik/setel ulang halaman bila seharusnya ada)', '#64748b'));
    }
  }
  if (marker.parts?.length) {
    const parts = el('div', { marginTop: '6px' });
    for (const p of marker.parts) {
      const dot = p.type === 'live' ? '🟢' : p.type === 'est' ? '🟡' : '🔌';
      parts.appendChild(el('div', { margin: '2px 0' }, `${dot} ${p.label}`));
    }
    tooltip.appendChild(parts);
  }
  if (marker.note) {
    tooltip.appendChild(el('div', { marginTop: '6px', color: '#cbd5e1', fontStyle: 'italic' }, '💡 ' + marker.note));
  }
}

function attachMarker(root: HTMLElement, cardId: string, marker: CardMarker): void {
  if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
  root.style.border = `3px solid ${BORDER[marker.kind]}`;
  root.style.borderRadius = '6px';

  const chip = el('span', {
    position: 'absolute', top: '4px', right: '4px', zIndex: '99999',
    background: BORDER[marker.kind], color: '#fff',
    borderRadius: '999px', padding: '2px 9px',
    fontSize: '10px', fontWeight: '800', letterSpacing: '0.4px',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    boxShadow: '0 2px 6px rgba(0,0,0,.3)', cursor: 'help',
    maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  });
  const labels = marker.kind === 'mock' ? ['MOCK'] : marker.apis.map(id => defOf(id)?.short ?? id);
  chip.textContent = marker.kind === 'mock' ? '🔌 MOCK' : `⚡ ${labels.join(' · ')}`;
  chip.addEventListener('mouseenter', () => {
    renderTooltip(marker, cardId);
    tooltip.style.display = 'block';
    const r = chip.getBoundingClientRect();
    const w = Math.min(tooltip.offsetWidth, 480);
    const h = tooltip.offsetHeight;
    let left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
    let top = r.bottom + 8;
    if (top + h > window.innerHeight) top = Math.max(8, r.top - h - 8);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });
  chip.addEventListener('mouseleave', () => { hideTimer = window.setTimeout(hideTooltip, 350); });
  root.appendChild(chip);
}

// tooltip interaktif: tetap terbuka selama kursor di dalamnya (seleksi, scroll, salin);
// tutup saat kursor meninggalkan chip DAN tooltip
let hideTimer: ReturnType<typeof setTimeout> | undefined;
function hideTooltip(): void { tooltip.style.display = 'none'; }
tooltip.addEventListener('mouseenter', () => clearTimeout(hideTimer));
tooltip.addEventListener('mouseleave', hideTooltip);

export const apiMarkerDirective: Directive<HTMLElement, string> = {
  mounted(el, binding) {
    if (!DEV) return;
    // gunakan ARG directive (literal string) — nilai (value) adalah ekspresi JS,
    // arg lebih aman utk id bertanda hubung (v-api-marker:current-weather)
    const cardId = binding.arg ?? binding.value;
    const marker = CARD_MARKERS[cardId];
    if (!marker) { console.warn(`[api-marker] cardId tidak dikenal: ${cardId}`); return; }
    el.dataset.apiBox = cardId; // locator untuk skrip screenshot/dokumentasi
    attachMarker(el, cardId, marker);
  },
  unmounted() { if (DEV) tooltip.style.display = 'none'; },
};

// ── Patch window.fetch + panel rekap ─────────────────────────────────────────
export function initApiMarkerDevTools(): void {
  if (!DEV) return;
  const orig = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await orig(input, init);
    let url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? '';
    // prod: proxy → /api/bmkg?path=api%2Fdf%2F… (ter-encode) — tampilkan sebagai
    // /api/bmkg/api/df/…?<query> agar API_DEFS (regex path upstream) tetap match
    const m = /[?&]path=([^&]+)/.exec(url);
    if (m) {
      const rest = url.slice(m.index + m[0].length).replace(/^&/, '');
      url = `${url.slice(0, m.index)}/${decodeURIComponent(m[1])}${rest ? `?${rest}` : ''}`;
    }
    res.clone().text()
      .then(body => recordApiCall(url, init?.method ?? 'GET', res.status, body))
      .catch(() => { /* opaque/stream body — abaikan */ });
    return res;
  }) as typeof fetch;

  // Panel rekap (kanan-bawah, bisa di-klik untuk sembunyi/muncul)
  const panel = el('div', {
    position: 'fixed', right: '8px', bottom: '8px', zIndex: '1000000',
    background: '#0f172a', color: '#e2e8f0', border: '2px solid #f59e0b',
    borderRadius: '8px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: '10px', boxShadow: '0 8px 24px rgba(0,0,0,.45)', maxWidth: '360px',
  });
  const btn = el('button', {
    display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px',
    cursor: 'pointer', background: 'transparent', border: 'none', color: '#fbbf24',
    fontWeight: '800', fontSize: '11px',
  }, '■ API BOX MARKER (dev) — klik untuk buka/tutup');
  btn.addEventListener('click', () => { body.style.display = body.style.display === 'none' ? 'block' : 'none'; });

  // Hook ekstraksi data utk dokumentasi (skrip screenshot + sheet xlsx)
  (window as unknown as Record<string, unknown>).__apiBox = {
    cards: CARD_MARKERS,
    defs: Object.fromEntries(API_DEFS.map(d => [d.id, { name: d.name, urlHint: d.urlHint }])),
    calls: () => Object.fromEntries([...callsById].map(([id, list]) => [id, list])),
    totals: () => Object.fromEntries(totalById),
  };
  const body = el('div', {
    display: 'none', maxHeight: '50vh', overflow: 'auto', padding: '4px 10px 10px',
    borderTop: '1px solid #334155',
  });
  panel.appendChild(btn);
  panel.appendChild(body);
  document.body.appendChild(panel);

  setInterval(() => {
    if (body.style.display === 'none') return;
    body.textContent = '';
    body.appendChild(el('div', { color: '#94a3b8', margin: '4px 0' },
      `REKAP ${new Date().toLocaleTimeString()} — hijau = pernah dipanggil, abu = tidak/kandidat dibuang`));
    for (const d of API_DEFS) {
      const n = callCount(d.id);
      body.appendChild(el('div', { margin: '2px 0', color: n > 0 ? '#4ade80' : '#64748b' },
        `${n > 0 ? '✓' : '○'} ${String(n).padStart(3)}  ${d.short.padEnd(14)} ${d.name}`));
    }
    body.appendChild(el('div', { marginTop: '6px', color: '#94a3b8' },
      `lainnya: ${callCount('lainnya')} (tiles peta, dll. — lihat tooltip kartu utk URL asli)`));
  }, 2000);
}
