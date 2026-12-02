// ═══════════════════════════════════════════════════════════════════════════
// Screenshot semua widget /widgets + rekam request API tiap widget
// (untuk sheet "Audit Card + Screenshot" di docs/bmkg-api-mapping.xlsx).
//
// Acuan = halaman /widgets: satu baris sheet = satu widget, urutan sama.
// Daftar id/urutan dibaca dari api/widget-catalog.js (sumber yang sama dengan
// /widgets & /api/widget-catalog), bukan diketik ulang di sini.
//
// Prasyarat: dev server / deployment prod jalan di APP_URL (default :5173,
// karena /api/embed-token hanya ada di server — baik dev maupun prod).
//
// REPLAY=<dump.json lama> → kalau upstream BMKG sedang tidak terjangkau, request
// /api/** dijawab dengan respons yang terekam di dump lama (dicocokkan pada
// path+query, kota sama). Hasilnya screenshot & sample "terekam", bukan live —
// dicatat di dump.replayFrom dan disebut di sheet.
// Jalankan dari root repo: node docs/scrapping-api-bmkg/cuaca-bmkg-go-id/capture_widget_screenshots.js
// Output: docs/screenshots/widgets/<judul>-<id>.png + dump.json
//
// Bentuk gambar (biar rapi di sel Excel):
//   - isi widget <= SHOT_H  -> dipotong 4:3 (420x560), sisa latar di bawahnya
//   - isi lebih tinggi      -> apa adanya (memanjang), supaya tidak ada yang hilang
// Isi yang memanjang = ringkasan berisi banyak baris (drawer/sidebar).
// ═══════════════════════════════════════════════════════════════════════════
import { chromium } from 'playwright';
import { upstreamUrl } from './upstream-url.mjs';
import fs from 'fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = join(ROOT, 'docs', 'screenshots', 'widgets');
const APP = process.env.APP_URL || 'http://localhost:5173';
fs.mkdirSync(OUT, { recursive: true });

// ── daftar widget: satu sumber dengan /widgets ─────────────────────────────
const catalog = fs.readFileSync(join(ROOT, 'api', 'widget-catalog.js'), 'utf8');
const WIDGETS = [...catalog.matchAll(/\{ id: '([a-z0-9-]+)', name: '([^']+)', needsCity: (\w+)/g)]
  .map(([, id, name, needsCity]) => ({ id, name, city: needsCity === 'true' }));
if (!WIDGETS.length) throw new Error('katalog widget kosong — periksa api/widget-catalog.js');
console.log(`katalog: ${WIDGETS.length} widget`);

// nama file = judul widget + id (mis. "peringatan-dini-cuaca-alerts.png")
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fileOf = (w) => `${slug(w.name)}-${w.id}.png`;

const CITY = process.env.CITY || 'DKI Jakarta';
const token = (await (await fetch(`${APP}/api/embed-token`)).json()).token;
if (!token) throw new Error('token kosong dari /api/embed-token — cek .env (KEYCLOAK_*)');

// ── mode replay: jawab /api/** dari respons terekam (upstream mati) ─────────
const keyOf = (u) => { const s = String(u); const i = s.indexOf('/api/'); return i >= 0 ? s.slice(i) : s; };
const replay = new Map();
let replayAt = null;
if (process.env.REPLAY) {
  const old = JSON.parse(fs.readFileSync(process.env.REPLAY, 'utf8'));
  replayAt = old.at;
  for (const w of Object.values(old.widgets || {})) {
    for (const c of w.calls || []) {
      if (c.status !== 200 || !c.sample) continue;
      const k = keyOf(c.url);
      if (!replay.has(k)) replay.set(k, c.sample);
    }
  }
  console.log(`replay: ${replay.size} respons terekam (${process.env.REPLAY})`);
}

const b = await chromium.launch({ channel: 'chrome' });
// 420px = lebar maksimum widget (max-w-[400px] + padding); 2x supaya tajam di sel.
// Tinggi 560 = 4:3 dari 420 - dipakai memotong widget yang isinya pendek.
const SHOT_W = 420;
const SHOT_H = 560;
const ctx = await b.newContext({ viewport: { width: SHOT_W, height: SHOT_H }, deviceScaleFactor: 2 });
// rekam fetch tanpa v-api-marker: embed.html sengaja tidak memuat alat dev,
// jadi window.fetch di-patch dari sini (URL + status + body per request).
await ctx.addInitScript(() => {
  const orig = window.fetch.bind(window);
  window.__calls = [];
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? '';
    // dicatat SEGERA (sebelum body dibaca): kalau halaman ditutup saat body
    // masih dibaca, request tetap muncul di sheet
    const entry = { url, method: init?.method ?? 'GET', status: 0, sample: '', done: false };
    window.__calls.push(entry);
    try {
      const res = await orig(input, init);
      entry.status = res.status;
      res.clone().text()
        .then((body) => { entry.sample = body.slice(0, 100_000); entry.done = true; })
        .catch(() => { entry.done = true; });
      return res;
    } catch (e) {
      // CORS / offline: request gagal sebelum ada respons — tetap dicatat,
      // jangan sampai widget tampak "tidak memanggil API apa pun".
      entry.status = 'GAGAL';
      entry.sample = String(e);
      entry.done = true;
      throw e;
    }
  };
});

if (replay.size) {
  await ctx.route('**/api/**', async (route) => {
    const body = replay.get(keyOf(route.request().url()));
    if (!body) return route.continue();       // tidak terekam → biarkan gagal apa adanya
    return route.fulfill({ status: 200, contentType: 'application/json', body });
  });
}

const dump = { at: new Date().toISOString(), city: CITY, widgets: {} };
if (replay.size) { dump.replayFrom = process.env.REPLAY; dump.replayAt = replayAt; }
for (const w of WIDGETS) {
  const p = await ctx.newPage();
  const q = new URLSearchParams({ widget: w.id, theme: 'dark', token });
  if (w.city) q.set('city', CITY);
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  try {
    await p.goto(`${APP}/embed.html?${q}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    // tunggu sampai tidak ada teks "Memuat…" lagi (maks 20 dtk) — token + data
    for (let i = 0; i < 20; i++) {
      await p.waitForTimeout(1000);
      const busy = await p.evaluate(() => /Memuat/.test(document.body.innerText));
      if (!busy && i >= 4) break;
    }
    // widget pencarian baru menembak API setelah pengunjung mengetik
    if (w.id === 'search') {
      await p.fill('input', 'sleman');
      await p.waitForTimeout(2500);
    }
    await p.waitForTimeout(1200); // biarkan peta/animasi tenang
    // tinggi ISI (#app), bukan tinggi halaman - viewport tidak boleh ikut terukur
    const h = await p.evaluate(() => {
      const el = document.getElementById('app') || document.body;
      return Math.ceil(el.getBoundingClientRect().height);
    });
    const fits = h <= SHOT_H;
    await p.screenshot({
      path: join(OUT, fileOf(w)),
      animations: 'disabled',
      ...(fits
        ? { clip: { x: 0, y: 0, width: SHOT_W, height: SHOT_H } }   // 4:3
        : { fullPage: true }),                                     // memanjang
    });
    // tunggu semua body selesai dibaca (maks 6 dtk) — kalau tidak, sample kosong
    await p.waitForFunction(() => (window.__calls || []).every((c) => c.done), null, { timeout: 6000 }).catch(() => {});
    const calls = await p.evaluate(() => window.__calls || []);
    dump.widgets[w.id] = {
      name: w.name, city: w.city, height: h,
      shape: fits ? '4:3' : 'panjang',
      png: fileOf(w),
      calls: calls
        .filter((c) => !/\/api\/embed-token|\/api\/embed-verify/.test(c.url)) // token = gerbang, bukan data widget
        // `url` = yang dipanggil browser (route gateway kita)
        // `upstream` = URL asli BMKG di balik route itu (dipetakan upstream-url.mjs)
        .map((c) => {
          const u = new globalThis.URL(c.url, APP);
          const up = upstreamUrl(u.pathname, u.search);
          return { ...c, url: APP + c.url.startsWith('/') ? c.url : c.url, upstream: up.url, proxied: up.proxied };
        }),
      errors: errs,
    };
    console.log(`${w.id.padEnd(20)} ${h}px  ${calls.length} request  ${errs.length ? 'ERR ' + errs[0] : ''}`);
  } catch (e) {
    console.log(`${w.id.padEnd(20)} GAGAL: ${String(e).slice(0, 100)}`);
    dump.widgets[w.id] = { name: w.name, png: null, calls: [], errors: [String(e).slice(0, 200)] };
  }
  await p.close();
}
fs.writeFileSync(join(OUT, 'dump.json'), JSON.stringify(dump, null, 1));
console.log(`OK — ${Object.keys(dump.widgets).length} widget → ${OUT}`);
await b.close();
