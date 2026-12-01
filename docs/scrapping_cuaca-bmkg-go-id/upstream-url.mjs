// ═══════════════════════════════════════════════════════════════════════════
// PETA ROUTE GATEWAY → URL UPSTREAM ASLI BMKG
// ---------------------------------------------------------------------------
// Gateway kita memakai nama route yang rapi (/api/weather/current) sementara
// upstream BMKG memakai path internal (api/presentwx/coord) dan nama query
// berbeda (lat&long, lat&lng). Sheet audit butuh URL asli itu apa adanya —
// kalau ditulis manual di sheet, pasti basi.
//
// Satu sumber: dipakai capture_widget_screenshots.js (sheet 25 widget) dan
// capture_card_screenshots.js (sheet kartu dashboard). Kalau menambah endpoint
// di api/, tambahkan juga di sini.
//
// upgrade: kalau nanti banyak endpoint, ambil otomatis dari lib/upstream.js
// (path upstream sudah ada di pemanggilan bmkgFetch) — sekarang dipetakan
// tangan karena jumlahnya masih ~20 dan bentuk query-nya beda-beda.
// ═══════════════════════════════════════════════════════════════════════════

const UPSTREAM = 'https://cuaca.bmkg.go.id';
const DWT = 'https://publik.bmkg.go.id';
const NOWCAST = 'https://www.bmkg.go.id';
const OFFICIAL = 'https://api.bmkg.go.id';
const DATAWEB = 'https://dataweb.bmkg.go.id/maritim/fisp';
const AVIATION = 'https://web-aviation.bmkg.go.id/api/v1';
const BACKOFFICE = 'https://backoffice-dev-bmkg.vedata.online';

// [route, (search) => url upstream]. Query upstream ditulis eksplisit karena
// namanya sering beda dengan route kita (lon→long, lon→lng) atau diganti kode.
const ROUTES = [
  ['/api/weather/current', (s) => `${UPSTREAM}/api/presentwx/coord?lat=${s.get('lat')}&lon=${s.get('lon')}`],
  ['/api/weather/forecast', (s) => `${UPSTREAM}/api/df/v1/forecast/coord?lat=${s.get('lat')}&lon=${s.get('lon')}`],
  ['/api/weather/forecast-official', (s) => `${OFFICIAL}/publik/prakiraan-cuaca?adm4=${s.get('adm4')}`],
  ['/api/weather/alerts', (s) => `${UPSTREAM}/api/public/weather/warning?lat=${s.get('lat')}&long=${s.get('lon')}`],
  ['/api/weather/amendment', (s) => `${UPSTREAM}/api/df/v1/amandemen/coord?lat=${s.get('lat')}&lon=${s.get('lon')}`],
  ['/api/weather/sun-times', (s) => `${UPSTREAM}/api/v1/sunset/json?lat=${s.get('lat')}&lng=${s.get('lon')}`],
  ['/api/weather/cyclones', () => `${UPSTREAM}/api/v1/tcwc/cyclone/all`],
  ['/api/weather/weekly-temperature', (s) => `${UPSTREAM}/api/public/weather/weekly-temperature?lat=${s.get('lat')}&long=${s.get('lon')}`],
  // RSS resmi; provinsi disaring di server kita, bukan parameter upstream
  ['/api/weather/nowcast', () => `${NOWCAST}/alerts/nowcast/id`],
  ['/api/geo/region', (s) => `${UPSTREAM}/api/df/v1/adm/coord?lat=${s.get('lat')}&lon=${s.get('lon')}`],
  ['/api/geo/district-weather', (s) => `${DWT}/event/source/dwt/apiDF_${s.get('kind') === 'kereta' ? 'Kereta' : 'Darat'}` +
    `/manifest_times.json + <file terbaru>`],
  ['/api/marine-weather/nearest', (s) => `${UPSTREAM}/api/v1/public/maritim/nearest-location?lat=${s.get('lat')}&long=${s.get('lon')}`],
  // dataweb: dua dokumen untuk mode koordinat (daftar + geojson polygon)
  ['/api/marine/regions', (s) => (s.has('lat')
    ? `${DATAWEB}/multi-api/wipro_id-en.json + wilpro_wport_en-id.json (titik-dalam-poligon)`
    : `${DATAWEB}/multi-api/wipro_id-en.json`)],
  ['/api/marine/region', (s) => `${DATAWEB}/multi-api/perairan/{code}.json${s.get('code') ? ` (code=${s.get('code')})` : ''}`],
  ['/api/marine/ports', (s) => (s.has('lat')
    ? `${DATAWEB}/multi-api/port_id-en.json + pelabuhan/{code}.json`
    : `${DATAWEB}/multi-api/port_id-en.json`)],
  ['/api/marine/port', (s) => `${DATAWEB}/multi-api/pelabuhan/{code}.json${s.get('code') ? ` (code=${s.get('code')})` : ''}`],
  ['/api/marine/geo', () => `${DATAWEB}/multi-api/wilpro_wport_en-id.json`],
  ['/api/marine/warnings', () => `${DATAWEB}/multi-api/wave-warning.json + api/warning/banjirrob/banjirrob_combine.json`],
  ['/api/aviation/metar', () => `${AVIATION}/metar-speci/{icao}`],
  ['/api/aviation/summary', () => `${AVIATION}/metar-speci/{icao,icao,…}`],
  ['/api/aviation/taf', () => `${AVIATION}/taf/{icao}`],
  ['/api/aviation/sigmet', (s) => (s.get('fir') ? `${AVIATION}/sigmet/${s.get('fir')}` : `${AVIATION}/sigmet?db=ID`)],
  // BE internal (MOCOMM) — bukan BMKG
  ['/api/regions/highlights', () => `${BACKOFFICE}/api/regions/highlights`],
  ['/api/venues/nearby', (s) => `${BACKOFFICE}/api/venues/nearby?latitude=${s.get('lat')}&longitude=${s.get('lon')}` +
    `&radius=${s.get('radius')}&limit=${s.get('limit')}&offset=0`],
  ['/api/widget-search', (s) => `${NOWCAST}/api/cuaca/search?q=${s.get('q')}`],
  ['/api/news', () => `${UPSTREAM}/blog/wp-json/wp/v2/posts`],
];

/**
 * URL upstream asli untuk satu request gateway.
 * @param {string} pathname path/URL apa adanya dari browser
 * @param {string} [search] query string (boleh kosong)
 * @returns {{url: string, proxied: boolean}} `proxied` = lewat gateway kita
 */
export function upstreamUrl(pathname, search = '') {
  const raw = String(pathname);
  // URL absolut (TEWS, satelit) = sudah URL asli, bukan proxy
  if (/^https?:\/\//.test(raw) && !/localhost|127\.0\.0\.1/.test(raw)) {
    return { url: raw, proxied: false };
  }
  // dibuang origin lokal: http://localhost:5173/api/weather/current?…
  let p = raw.replace(/^https?:\/\/[^/]+/, '');
  let s = search || '';
  const qi = p.indexOf('?');
  if (qi >= 0) {
    s = s || p.slice(qi + 1);
    p = p.slice(0, qi);
  }
  const params = new URLSearchParams(s);

  // proxy mentah /api/bmkg?path=api%2Fdf%2F… → bangun dari path upstream
  const rawPath = params.get('path');
  if (rawPath) {
    const rest = new URLSearchParams(params);
    rest.delete('path');
    const host = rawPath.startsWith('alerts/') ? NOWCAST : rawPath.startsWith('event/') ? DWT : UPSTREAM;
    const q = rest.toString();
    return { url: `${host}/${decodeURIComponent(rawPath)}${q ? `?${q}` : ''}`, proxied: true };
  }

  for (const [route, build] of ROUTES) {
    if (p === route) return { url: build(params, p), proxied: true };
  }
  // file statis lokal /data/*.json — bukan upstream
  if (/^\/(data|sectors|ports)\.json$/.test(p)) return { url: p, proxied: false };
  return { url: `${p}${s ? `?${s}` : ''}`, proxied: false };
}
