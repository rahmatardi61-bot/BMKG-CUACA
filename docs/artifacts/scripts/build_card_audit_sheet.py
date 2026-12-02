#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Build sheet "Audit Card + Screenshot" di docs/bmkg-api-mapping.xlsx
# ---------------------------------------------------------------------------
# ACUAN = halaman /widgets. Satu baris sheet = satu widget, jumlah & urutan
# SAMA dengan /widgets. Bukan per komponen dashboard.
#
# Sumber data (semua dibaca, tidak ada yang diketik ulang di sini):
#   api/widget-catalog.js          → daftar widget (id, nama, needsCity) = /api/widget-catalog
#   src/pages/WidgetsPage.vue      → badge status (alwaysMock/mixedData), mockFallback, DATA_NOTES
#   docs/screenshots/widgets/      → PNG per widget + dump.json (request API tiap widget)
#
# Regenerate (urutan penting):
#   1) dev server / prod jalan di :5173 (butuh /api/embed-token) — data live
#   2) node docs/scrapping-api-bmkg/cuaca-bmkg-go-id/capture_widget_screenshots.js
#   3) python3 docs/artifacts/scripts/build_card_audit_sheet.py
# Sheet "API Maritim" dibuat skrip lain: build_maritim_sheet.py
# ═══════════════════════════════════════════════════════════════════════════
import json
import os
import re
import subprocess
from PIL import Image
import openpyxl
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))  # repo root
CARD_DIR = os.path.join(BASE, 'docs', 'screenshots', 'widgets')
XLSX = os.path.join(BASE, 'docs', 'bmkg-api-mapping.xlsx')
SHEET = 'Audit Card + Screenshot'
G_BUDGET = 2200   # preview sample per baris (yang utuh ada di sheet 'Sample Full');
                  # lebih besar = baris mentok batas tinggi 409pt Excel

# ── 1. daftar widget: satu sumber dengan /widgets ──────────────────────────
catalog = open(os.path.join(BASE, 'api', 'widget-catalog.js'), encoding='utf-8').read()
WIDGETS = [{'id': i, 'name': n, 'city': c == 'true'} for i, n, c in
           re.findall(r"\{ id: '([a-z0-9-]+)', name: '([^']+)', needsCity: (\w+)", catalog)]

page = open(os.path.join(BASE, 'src', 'pages', 'WidgetsPage.vue'), encoding='utf-8').read()
def id_list(var):
    block = re.search(var + r" = computed\(\(\) => WIDGETS\.filter\(w => \[(.*?)\]\.includes", page, re.S).group(1)
    return re.findall(r"'([a-z0-9-]+)'", block)
ALWAYS_MOCK = id_list('const alwaysMock')
MIXED = id_list('const mixedData')

def page_block(wid):
    """blok literal satu widget di WIDGETS: [{ id: 'x', ... }, ...]"""
    m = re.search(r"\{\s*id: '" + wid + r"',(.*?)\n  \},", page, re.S)
    return m.group(1) if m else ''

MOCK_FALLBACK = {w['id']: (lambda b: (re.search(r"mockFallback: '((?:[^'\\]|\\.)*)'", b, re.S) or [None, ''])[1])(page_block(w['id']))
                 for w in WIDGETS}

# DATA_NOTES: catatan "Sumber data" per widget di /widgets (dipakai apa adanya)
notes_src = page[page.index('const DATA_NOTES'):]
notes_src = notes_src[:notes_src.index('\nconst noteParts')]

def js_array(key):
    """ambil isi array JS setelah `key: [` dengan pelacakan kutip + kurung."""
    m = re.search(r"^\s{2}'?" + re.escape(key) + r"'?: \[", notes_src, re.M)
    if not m:
        return []
    i, depth, quote = m.end() - 1, 0, None
    while i < len(notes_src):
        ch = notes_src[i]
        if quote:
            if ch == '\\':
                i += 2
                continue
            if ch == quote:
                quote = None
        elif ch in '\'"`':
            quote = ch
        elif ch == '[':
            depth += 1
        elif ch == ']':
            depth -= 1
            if depth == 0:
                break
        i += 1
    body = notes_src[m.end():i]
    return [s.replace("\\'", "'") for s in re.findall(r"'((?:[^'\\]|\\.)*)'", body)]

DATA_NOTES = {w['id']: js_array(w['id']) for w in WIDGETS}

dump = json.load(open(os.path.join(CARD_DIR, 'dump.json'), encoding='utf-8'))
dw = dump['widgets']

# ── 2. jaga aturan: jumlah & urutan baris = /widgets ──────────────────────
ids = [w['id'] for w in WIDGETS]
# jumlah baris = jumlah katalog (tidak di-hardcode: katalog berubah, mis. saat
# maritime-advisor dipecah jadi maritime-shipping + maritime-coastal)
# entri dump yang sudah tidak ada di katalog (mis. maritime-advisor yang dipecah)
# diabaikan, tapi urutan sisanya harus tetap sama dengan /widgets
assert [i for i in dw if i in ids] == [i for i in ids if i in dw], \
    'urutan dump.json beda dengan katalog — jalankan capture_widget_screenshots.js'
USANG = [i for i in dw if i not in ids]
if USANG:
    print(f'catatan: entri dump usang diabaikan: {", ".join(USANG)}')
# entri dump yang belum ada (widget baru setelah capture terakhir) dibiarkan
# kosong apa adanya: lebih jujur daripada meminjam data widget lain
TANPA_DUMP = [i for i in ids if i not in dw]
if TANPA_DUMP:
    print(f'PERINGATAN: belum ada hasil capture untuk {", ".join(TANPA_DUMP)} — baris diisi kosong')
assert len(ALWAYS_MOCK) + len(MIXED) <= len(ids) and set(ALWAYS_MOCK) | set(MIXED) <= set(ids)

STATUS = {
    'live': ('✅ LIVE', 'C6EFCE'),
    'mixed': ('⚠️ CAMPURAN', 'FFEB9C'),
    'mock': ('🔌 MOCK', 'E7E6E6'),
}
# badge di /widgets → status sheet (A3 menjelaskan padanannya)
def kind_of(wid):
    if wid in ALWAYS_MOCK:
        return 'mock'
    if wid in MIXED:
        return 'mixed'
    return 'live'

# ── 3. siapkan JPEG ter-resize untuk embed ────────────────────────────────
tmp = os.path.join(CARD_DIR, '.sheet')
os.makedirs(tmp, exist_ok=True)
DISP_W = 240  # sempit tapi tetap terbaca; lebih lebar = baris mentok batas 409pt Excel
for w in WIDGETS:
    ent = dw.get(w['id']) or {}
    src = os.path.join(CARD_DIR, ent.get('png') or '')
    if not ent.get('png') or not os.path.exists(src):
        continue
    im = Image.open(src).convert('RGB')
    im.resize((DISP_W, round(im.height * DISP_W / im.width)), Image.LANCZOS).save(
        os.path.join(tmp, f"{w['id']}.jpg"), quality=82)

# ── 4. rakit sheet ────────────────────────────────────────────────────────
wb = openpyxl.load_workbook(XLSX)
if SHEET in wb.sheetnames:
    del wb[SHEET]
ws = wb.create_sheet(SHEET, index=wb.sheetnames.index('Audit Content Card') + 1)

thin = Border(*[Side(style='thin', color='D0D5DD')] * 4)
wrap = Alignment(wrap_text=True, vertical='top')
head_fill = PatternFill('solid', fgColor='1F3864')
head_font = Font(bold=True, color='FFFFFF', size=10)

ws.merge_cells('A1:K1')
ws['A1'] = 'AUDIT WIDGET EMBED + SCREENSHOT — komponen, API yang dipakai, query, sample response'
ws['A1'].font = Font(bold=True, size=13)
ws.merge_cells('A2:K2')
ws['A2'] = (f'Acuan: {len(WIDGETS)} widget di halaman /widgets — satu baris = satu widget, urutan sama. '
            'Daftar widget dibaca dari api/widget-catalog.js (sumber yang sama dengan /widgets & /api/widget-catalog), '
            'bukan diketik ulang di sheet ini. '
            f'Screenshot = iframe widget itu sendiri (docs/screenshots/widgets/), diambil {dump["at"][:10]} dari embed.html dengan kota {dump["city"]} '
            + (f'dan respons TEREKAM dari capture {str(dump.get("replayAt"))[:10]} (upstream BMKG tidak terjangkau saat capture). '
               if dump.get('replayAt') else 'dan data live. ')
            + 'Kolom "Sample Response" = respons asli per endpoint yang dipanggil widget itu saat dimuat '
            '(utuh selama muat dalam satu sel; batas Excel 32.767 char — sisanya di sheet "Sample Full"). '
            'Kolom "URL asli BMKG" = alamat upstream sesungguhnya di balik route gateway kita (peta route: '
            'docs/scrapping-api-bmkg/cuaca-bmkg-go-id/upstream-url.mjs, satu sumber dengan skrip capture). '
            'Kolom "Query / URL terakhir (gateway)" = yang benar-benar dipanggil browser; *(proxy) merah = endpoint tidak bisa diakses langsung (CORS / header khusus). '
            'Kolom "Field dipakai UI" = catatan Sumber data milik /widgets itu sendiri.')
if TANPA_DUMP:
    ws['A2'] = ws['A2'].value + (f' CATATAN: baris {", ".join(TANPA_DUMP)} belum punya screenshot/sample — '
                                 'widget ini lahir setelah capture terakhir dan capture ulang tidak bisa '
                                 'dijalankan saat sheet dibuat (upstream BMKG tidak terjangkau).')
ws['A2'].font = Font(size=9, italic=True, color='555555')
ws.merge_cells('A3:K3')
ws['A3'] = ('Status mengikuti badge di /widgets: ✅ LIVE = "API / SUMBER LIVE"  |  ⚠️ CAMPURAN = "CAMPURAN / OLAHAN"  '
            '|  🔌 MOCK = "MOCK / STATIS". Sumber: BMKG = angka/respons dari layanan BMKG; MOCOMM = data kota/tempat dari layanan internal (BE).')
ws['A3'].font = Font(size=9, bold=True, color='555555')

headers = ['No', 'Komponen', 'Screenshot', 'Status', 'Sumber', 'API dipakai (endpoint)',
           'URL asli BMKG (upstream di balik gateway)', 'Query / URL terakhir (gateway kita)',
           'Sample Response (per endpoint, utuh selama muat di sel)',
           'Field dipakai UI + penjelasan', 'Bagian statis / olahan']
for c, h in enumerate(headers, 1):
    cell = ws.cell(row=4, column=c, value=h)
    cell.fill, cell.font, cell.border = head_fill, head_font, thin
    cell.alignment = Alignment(horizontal='center', vertical='center')

# endpoint gateway kita → tidak bisa dipanggil browser langsung (butuh Bearer) = proxy
PROXIED = ('/api/',)

def bare(url):
    """http://localhost:5173/api/weather/current?lat=… → ('/api/weather/current', 'lat=…')"""
    u = re.sub(r'^https?://[^/]+', '', url)
    path, _, query = u.partition('?')
    return path, query

def build_upstream_map(urls):
    """URL asli BMKG untuk tiap request gateway. Peta route-nya ada di
    docs/scrapping-api-bmkg/cuaca-bmkg-go-id/upstream-url.mjs — satu sumber dengan skrip
    capture, jadi tidak ada tabel kedua yang bisa basi. Satu panggilan node
    untuk semua URL (bukan satu proses per URL)."""
    pairs = sorted({bare(u) for u in urls if '/api/' in bare(u)[0]})
    if not pairs:
        return {}
    # pairs lewat env, bukan stdin: `node -e` tidak menjamin stdin terbaca sebagai skrip
    js = ('import("./upstream-url.mjs").then(m => {'
          'const a = JSON.parse(process.env.PAIRS);'
          'process.stdout.write(JSON.stringify(a.map(([p, q]) => m.upstreamUrl(p, q))));'
          '});')
    try:
        out = subprocess.run(['node', '-e', js], cwd=os.path.join(BASE, 'docs', 'scrapping-api-bmkg/cuaca-bmkg-go-id'),
                             env={**os.environ, 'PAIRS': json.dumps(pairs)},
                             capture_output=True, text=True, timeout=60)
        data = json.loads(out.stdout)
        return {pair: d for pair, d in zip(pairs, data)}
    except Exception as e:  # jangan gagalkan seluruh sheet gara-gara kolom ini
        print(f'PERINGATAN: peta upstream gagal ({e}) — kolom "URL asli" dibiarkan kosong')
        return {}

UPSTREAM_MAP = build_upstream_map(
    [c['url'] for w in WIDGETS for c in (dw.get(w['id']) or {}).get('calls', [])])

def upstream_of(url):
    path, query = bare(url)
    if '/api/' not in path:
        return url  # sudah URL asli (TEWS, satelit) atau file statis lokal
    hit = UPSTREAM_MAP.get((path, query))
    return (hit or {}).get('url') or '⚠ belum dipetakan di upstream-url.mjs'

# loadCity() di src/composables/useBmkgWeather.ts menembak endpoint ini SERENTAK
# untuk semua widget berkota — bukan pilihan per widget. Digabung jadi satu baris
# supaya kolom API tidak 10 baris identik di 13 widget.
BUNDLE = {
    '/api/weather/forecast', '/api/weather/current', '/api/weather/sun-times',
    '/api/weather/alerts', '/api/weather/amendment', '/api/marine-weather/nearest',
    '/api/geo/region', '/api/weather/nowcast', '/api/weather/cyclones', '/api/marine/ports',
}

# urutan tampil: endpoint yang biasanya jadi sumber utama widget lebih dulu
BUNDLE_ORDER = ['/api/weather/current', '/api/weather/forecast', '/api/weather/alerts',
                '/api/marine/ports', '/api/weather/nowcast', '/api/geo/region',
                '/api/weather/sun-times', '/api/weather/amendment', '/api/weather/cyclones',
                '/api/marine-weather/nearest']

def path_of(url):
    return url.replace('http://localhost:5173', '').split('?')[0]

row = 5
for no, w in enumerate(WIDGETS, 1):
    wid = w['id']
    d = dw.get(wid) or {'calls': [], 'png': None, 'height': None}
    label, fill = STATUS[kind_of(wid)]

    ws.cell(row=row, column=1, value=no)
    ws.cell(row=row, column=2, value=f"{w['name']}\n({wid})")

    img_path = os.path.join(tmp, f'{wid}.jpg')
    img_h = 0
    if os.path.exists(img_path):
        im = XLImage(img_path)
        img_h = im.height
        im.anchor = f'C{row}'
        ws.add_image(im)
    else:
        ws.cell(row=row, column=3, value='(screenshot tidak tersedia)')

    sc = ws.cell(row=row, column=4, value=label)
    sc.fill = PatternFill('solid', fgColor=fill)
    sc.alignment = Alignment(vertical='top')

    # E: sumber — MOCOMM bila widget memakai data kota/tempat dari BE
    mocomm = any('/api/regions/highlights' in c['url'] or '/api/venues/nearby' in c['url'] for c in d['calls'])
    ws.cell(row=row, column=5, value='MOCOMM (BE)' if mocomm else 'BMKG')

    # F/G/H: endpoint yang benar-benar dipanggil saat widget dimuat
    per_endpoint = {}
    for c in d['calls']:
        u = c['url']
        ext = not u.startswith('http://localhost') and not u.startswith('http') is False
        key = u if u.startswith('http') and '/api/' not in u.split('?')[0] else u.split('?')[0]
        per_endpoint.setdefault(key, []).append(c)

    e_lines, f_lines, g_blocks, up_lines = [], [], [], []
    if not per_endpoint:
        e_lines.append('— (tidak ada request API saat dimuat)')
        f_lines.append(('— (tidak ada request API)', False))
        up_lines.append('— (tidak ada request API)')
    bundle = {ep for ep in per_endpoint if path_of(ep) in BUNDLE}
    eps_order = sorted(bundle, key=lambda e: BUNDLE_ORDER.index(path_of(e)) if path_of(e) in BUNDLE_ORDER else 99)
    for ep, calls in per_endpoint.items():
        name = path_of(ep)
        last = calls[-1]
        proxied = 'localhost' in last['url'] and '/api/' in name
        if ep in bundle:
            continue
        e_lines.append(f'▸ {name} ({len(calls)}×)')
        up_lines.append(f"▸ {upstream_of(last['url'])}")
        f_lines.append((f"▸ [{last['status']}] {last['url']}", proxied))
        g_blocks.append((name, ' '.join((last.get('sample') or '').split())))
    if bundle:
        e_lines.append(f'▸ loadCity() — {len(bundle)} endpoint serentak')
        # satu baris per endpoint, urutan SAMA dengan kolom gateway di sebelahnya
        # (biar bisa dibaca berpasangan tanpa menghitung koma)
        for ep in eps_order:
            last = per_endpoint[ep][-1]
            up_lines.append(f"▸ {upstream_of(last['url'])}")
            f_lines.append((f"▸ [{last['status']}] {last['url']}", 'localhost' in last['url']))
        # sample: 3 endpoint pertama saja — 10 sample sekaligus membuat baris
        # setinggi batas Excel tanpa menambah informasi (utuh di sheet "Sample Full")
        eps = sorted(bundle, key=lambda e: BUNDLE_ORDER.index(path_of(e)) if path_of(e) in BUNDLE_ORDER else 99)
        for ep in eps[:3]:
            last = per_endpoint[ep][-1]
            g_blocks.append((path_of(ep), ' '.join((last.get('sample') or '').split())[:900]))
        if len(eps) > 3:
            g_blocks.append((f'(+{len(eps) - 3} endpoint lain dari loadCity())', ''))

    shown = {n: min(360, len(r)) for n, r in g_blocks}
    room = G_BUDGET - sum(len(n) + shown[n] + 8 for n, _ in g_blocks)
    for n, r in g_blocks:
        if room <= 0:
            break
        take = min(len(r) - shown[n], room)
        shown[n] += take
        room -= take
    g_text = []
    for n, r in g_blocks:
        if not r:
            g_text.append(f'▸ {n}\n(tidak ada response)')
            continue
        sisa = len(r) - shown[n]
        g_text.append(f'▸ {n}\n{r[:shown[n]]}' + (f' … [+{sisa} char — utuh di sheet "Sample Full"]' if sisa > 0 else ''))

    ws.cell(row=row, column=6, value='\n'.join(e_lines))
    ws.cell(row=row, column=7, value='\n'.join(up_lines))
    if any(pr for _, pr in f_lines):
        fnt = InlineFont(rFont='Courier New', sz=8)
        red = InlineFont(rFont='Courier New', sz=8, b=True, color='FFCC0000')
        rt = CellRichText()
        for i, (line, proxied) in enumerate(f_lines):
            rt.append(TextBlock(fnt, line if i == 0 else '\n' + line))
            if proxied:
                rt.append(TextBlock(red, ' *(proxy)'))
        ws.cell(row=row, column=8, value=rt)
    else:
        ws.cell(row=row, column=8, value='\n'.join(l for l, _ in f_lines))
    ws.cell(row=row, column=9, value='\n\n'.join(g_text) if g_text else '— (tidak ada response)')

    # J: catatan Sumber data milik /widgets — sumber kebenaran, dipakai apa adanya
    ws.cell(row=row, column=10, value='\n'.join(f'▸ {t}' for t in DATA_NOTES.get(wid, [])) or '—')
    ws.cell(row=row, column=11, value=MOCK_FALLBACK.get(wid) or '—')

    for c in range(1, 12):
        cell = ws.cell(row=row, column=c)
        cell.border = thin
        if c in (2, 6, 7, 8, 9, 10, 11):
            cell.alignment = wrap
        if c in (1, 2, 5, 6, 10, 11):
            cell.font = Font(size=9)
        if c in (7, 8, 9):
            cell.font = Font(size=8, name='Courier New')

    def est_h_of(col, chars):
        txt = str(ws.cell(row=row, column=col).value or '')
        return sum(max(1, -(-len(seg) // chars)) for seg in txt.split('\n')) * 10.5 + 6
    est_h = max(est_h_of(7, 60), est_h_of(8, 46), est_h_of(9, 92), est_h_of(10, 56), est_h_of(11, 40))
    ws.row_dimensions[row].height = min(409, max(90, est_h, img_h * 0.75 + 8)) if img_h else min(409, max(90, est_h))
    row += 1

for col, wd in {'A': 5, 'B': 28, 'C': 70, 'D': 14, 'E': 12, 'F': 28,
                'G': 58, 'H': 44, 'I': 88, 'J': 58, 'K': 32}.items():
    ws.column_dimensions[col].width = wd
ws.freeze_panes = 'A5'

# ══ sheet 'Sample Full': response mentah UTUH — tanpa dipotong ══
if 'Sample Full' in wb.sheetnames:  # tulis ulang, bukan bikin "Sample Full1"
    del wb['Sample Full']
sf = wb.create_sheet('Sample Full')
sf['A1'] = ('SAMPLE RESPONSE LENGKAP — respons asli utuh dari hasil fetch. '
            'Sel Excel maks 32.767 char → respons panjang dipecah per 30.000 char '
            '(kolom # = urutan potongan). Sumber: docs/screenshots/widgets/dump.json')
sf['A1'].font = Font(bold=True, size=11)
sf.merge_cells('A1:G1')
for c, (h, wd) in enumerate(zip(['Widget', 'Endpoint', '#', 'Status', 'URL (gateway)', 'URL asli BMKG (upstream)',
                                 'Response (utuh, potongan 30rb char)'],
                                [22, 30, 5, 8, 42, 52, 160]), start=1):
    cell = sf.cell(row=2, column=c, value=h)
    cell.font = Font(bold=True, size=9)
    cell.border = thin
    cell.alignment = Alignment(vertical='center')
    sf.column_dimensions[chr(64 + c)].width = wd

r = 3
for w in WIDGETS:
    for c in (dw.get(w['id']) or {}).get('calls', []):
        sample = c.get('sample') or ''
        if not sample:
            continue
        for ci, ch in enumerate((sample[i:i + 30000] for i in range(0, len(sample), 30000)), start=1):
            for col, v in enumerate([w['id'], c['url'].split('?')[0], ci, c['status'], c['url'],
                                      upstream_of(c['url']), ch], start=1):
                cell = sf.cell(row=r, column=col, value=v)
                cell.border = thin
                cell.font = Font(size=8, name='Courier New') if col == 7 else Font(size=9)
            sf.row_dimensions[r].height = 12
            r += 1
sf.freeze_panes = 'A3'

wb.save(XLSX)
print(f"OK — sheet '{SHEET}': {len(WIDGETS)} widget, gambar "
      f"{sum(1 for w in WIDGETS if os.path.exists(os.path.join(tmp, w['id'] + '.jpg')))}")
