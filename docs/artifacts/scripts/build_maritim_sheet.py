#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Build sheet "API Maritim" di docs/bmkg-api-mapping.xlsx
# ---------------------------------------------------------------------------
# Padanan sheet "API Penerbangan": daftar endpoint, field, temuan uji langsung,
# dan nilai turunan — untuk basis resmi dataweb.bmkg.go.id/maritim/fisp.
#
# Regenerate: python3 docs/artifacts/scripts/build_maritim_sheet.py
# Sumber kebenaran: docs/penjelas/maritim.md (hasil uji 1 Des 2026) + lib/marine.js
# ═══════════════════════════════════════════════════════════════════════════
import os
import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
XLSX = os.path.join(BASE, 'docs', 'bmkg-api-mapping.xlsx')
SHEET = 'API Maritim'

thin = Border(*[Side(style='thin', color='D0D5DD')] * 4)
wrap = Alignment(wrap_text=True, vertical='top')
head_fill = PatternFill('solid', fgColor='1F3864')
head_font = Font(bold=True, color='FFFFFF', size=10)
sub_fill = PatternFill('solid', fgColor='DDEBF7')

STATUS_FILL = {
    'LIVE': ('C6EFCE', '✅ LIVE'),
    'LIVE (opsional)': ('C6EFCE', '✅ LIVE (opsional)'),
    'TIDAK DIPAKAI': ('E7E6E6', '🔌 TIDAK DIPAKAI'),
    'GAGAL': ('FFC7CE', '❌ GAGAL'),
}

# ── 9 endpoint upstream (semua GET, tanpa autentikasi, TANPA CORS) ──────────
ENDPOINTS = [
    ('Daftar pelabuhan (ID/EN)', 'GET /multi-api/port_id-en.json', '—', '—',
     'Objek bersarang { provinsi: { kode: { id, en } } }',
     'id, en (bilingual)',
     'PortTideCard, halaman /maritim, pemilih 680 pelabuhan',
     '/api/marine/ports', 'LIVE'),
    ('Daftar perairan (ID/EN)', 'GET /multi-api/wipro_id-en.json', '—', '—',
     'Objek bersarang { grup: { kode: { id, en } } }',
     'id, en; kode M.* (43) & P.* (336)',
     'MarineMap, WaveRadarMap, halaman /maritim, pemilih 379 wilayah',
     '/api/marine/regions', 'LIVE'),
    ('Cuaca perairan', 'GET /multi-api/perairan/{code}.json', 'code (M.01, P.J.03)', '—',
     'Objek: code, name{id,en}, issued, valid_from/to, forecast_day1[24], forecast_day2-4[17]',
     'time, weather, temp_avg, rh_avg, wind_from/speed/gust, wave_cat, wave_height, current_to/speed',
     'Kartu maritim, strip 24 jam, H+1..H+3, popup peta',
     '/api/marine/region', 'LIVE'),
    ('Cuaca pelabuhan', 'GET /multi-api/pelabuhan/{code}.json', 'code (XA001)', '—',
     'Sama seperti perairan + visibility & tides per titik',
     'idem + visibility (KM), tides (meter)',
     'PortTideCard (pasut), halaman /maritim',
     '/api/marine/port', 'LIVE'),
    ('Peta perairan & pelabuhan', 'GET /multi-api/wilpro_wport_en-id.json', '—', '—',
     'GeoJSON FeatureCollection 1055 fitur = 379 Polygon/MultiPolygon + 676 Point',
     'properties.ID_MAR, properties.perairan{id,en}, properties.code/name/province (Point)',
     'Layer batas wilayah MarineMap (Point difilter)',
     '/api/marine/geo', 'LIVE'),
    ('Peringatan gelombang tinggi', 'GET /multi-api/wave-warning.json', '—', '—',
     'Objek: title{id,en}, subjudul, regions{provinsi: {synoptic, valid_from/until, warning{sedang,tinggi,sangat_tinggi,ekstrem}}}',
     'warning[tier][].code, .id; synoptic.id',
     'Warna & label peta (satu-satunya sumber kategori), blok peringatan /maritim',
     '/api/marine/warnings', 'LIVE'),
    ('Peringatan banjir rob', 'GET /api/warning/banjirrob/banjirrob_combine.json', '—', '—',
     'Objek: title, condition, recommendation, validity{start,end}, idprovince[], province[], daily_forecasts[3]{date, areas{kode: {idkecamatan, kecamatan, kabkota, provinsi}}}',
     'daily_forecasts[].areas[].idkecamatan (BPS 6 digit)',
     'Blok banjir pesisir di halaman /maritim',
     '/api/marine/warnings', 'LIVE'),
    ('Subsection produk', 'GET /multi-api/subsection.json', '—', '—',
     'Objek: detail_produk.{cuaca_maritim, cuaca_pelabuhan}.{judul_produk, sub_judul}',
     'judul_produk.id/en, sub_judul.id/en',
     '— (judul sudah hardcoded di UI, tidak dipanggil)',
     '—', 'TIDAK DIPAKAI'),
    ('Glosarium maritim', 'GET /multi-api/glosarium_maritim.json', '—', '—',
     'Objek: glossary_maritim.{gelombang[7], parameter[], cuaca[]}',
     'gelombang[].id (7 kategori)',
     'Urutan kategori gelombang (disalin ke WAVE_CAT_MID/WAVE_ORDER)',
     '—', 'TIDAK DIPAKAI'),
]

# ── temuan dari uji langsung 1 Des 2026 ────────────────────────────────────
TEMUAN = [
    ('Basis lama MATI', 'Seluruh maritim.bmkg.go.id/public_api/* menjawab 302 → /apidoc sejak 1 Des 2026 — bukan 503, bukan CORS.'),
    ('Efek samping redirect', 'fetch mengikuti redirect → res.ok tetap true → JSON.parse gagal ("Unexpected token \'<\'") → gateway dulu menjawab 502 yang menyesatkan. Kini maritimFetch memeriksa status + content-type.'),
    ('CORS', 'TIDAK ada access-control-allow-origin sama sekali. Wajib lewat gateway same-origin (beda dari basis lama yang CORS *).'),
    ('Autentikasi', 'Tidak ada. 9/9 endpoint menjawab 200 tanpa header apa pun.'),
    ('Cache upstream', 'cache-control: max-age=60.'),
    ('issued BUKAN 00 UTC', 'Dokumentasi BMKG menyebut "diperbarui sekitar 00 UTC" — yang 00 UTC itu valid_from. issued = 12:00 UTC (terbukti di M.01, M.11, P.AG.01). Memakai issued untuk label membuat jam tampak 12 jam lebih tua.'),
    ('forecast_day2-4 bukan 3 hari', '17 titik = 8 + 8 + 1. Hari ke-4 hanya punya 00:00 UTC. Cakupan sebenarnya 48 jam.'),
    ('forecast_day1 per jam', '24 titik 00:00–23:00 UTC (bukan per 3 jam).'),
    ('visibility satuannya KM', 'Nilai 10 = 10 km. Di basis lama dokumentasi internal kita mencatatnya "meter" → kartu mencetak "10 m".'),
    ('Kode tidak ada → 404 XML', 'Bucket statis: <Error><Code>NoSuchKey</Code>. Bukan JSON. Kode case-sensitive, tanpa alias (m.11 ≠ M.11).'),
    ('Kode wilayah BERUBAH', 'Teluk Jakarta: F.09 (lama) → P.J.03 (baru). Tidak ada tabel pemetaan resmi.'),
    ('nearest-location tidak pindah', 'Masih di cuaca.bmkg.go.id/api/v1/public/maritim (butuh x-public-token) dan mengembalikan kode LAMA.'),
    ('Jembatan lewat nama GAGAL', '2 dari 4 kota: "Perairan Gresik - Surabaya" & "Perairan Spermonde Makassar" tidak ada di daftar baru. Karena itu penentuan wilayah memakai titik-dalam-poligon.'),
    ('Titik di darat', 'Jakarta pusat tidak masuk polygon mana pun (memang darat) → jatuh ke wilayah TERDEKAT, ditandai exact=false.'),
    ('Pasut selalu ada', '10 pelabuhan acak → `tides` 24/24 titik, tidak ada null. Tidak ada endpoint pasut terpisah.'),
    ('Tidak ada bulk kategori', 'Basis lama punya overview/gelombang.json (232 wilayah, 1 request). dataweb tidak punya padanannya → peta hanya mewarnai wilayah yang masuk wave-warning (1 request).'),
    ('Tidak ada pencarian server-side', 'Filter kode/nama harus di klien setelah mengunduh daftar (port_id 54 KB, wipro_id 33 KB).'),
    ('Skala naik', '232 → 379 perairan; 294 → 680 pelabuhan (676 berkoordinat, 4 tanpa titik).'),
    ('Geojson campur geometri', 'Satu koleksi: 379 polygon + 676 Point. Basis lama murni 232 polygon. Tanpa filter, 676 marker menutupi peta.'),
    ('Properti geojson berubah', 'WP_1 / WP_IMM / WilPel → ID_MAR + perairan{id,en} + slug.'),
    ('Tidak ada spec mesin', 'Tidak ada OpenAPI/Swagger; /apidoc teksnya hardcoded di bundle JS. Payload _payload.json halaman itu kosong.'),
    ('Tanpa peringatan deprecation', 'public_api/* tidak memberi header/pesan apa pun, hanya 302 diam-diam.'),
    ('Biaya ambil', '25 request berurutan → 25/25 200 dalam 5 detik (~0,11 s/dok). geojson 831 KB tapi gzip, 0,4–0,8 s.'),
]

# ── nilai turunan (bukan kiriman BMKG) ────────────────────────────────────
TURUNAN = [
    ('Status warna kartu', 'aman / waspada / siaga / bahaya — dipetakan dari kategori resmi wave_cat (Tenang & Rendah = aman, Sedang = waspada, Tinggi = siaga, Sangat tinggi ke atas = bahaya). Ambang milik kita.'),
    ('Pasang/Surut di PortTideCard', 'max/min `tides` dari 24 titik hari ini + jam kejadiannya (WIB). BUKAN tabel pasut resmi — API tidak menyediakannya.'),
    ('Rentang min–max', 'Gelombang/suhu/angin/arus di kartu = agregat 24 titik per jam. Kalau min == max, UI menulis satu angka (dulu "10 km – 10 km").'),
    ('Konversi waktu', 'Seluruh waktu upstream UTC → WIB (UTC+7) di UI. `issued` dipakai sebagai label "rilis", bukan "berlaku".'),
    ('Wilayah untuk satu titik', 'Titik-dalam-poligon (379 polygon). Bila tidak ada yang memuat titik → centroid terdekat, exact=false. Ini pengganti nearest-location yang kode lamanya tidak bisa dijembatani.'),
    ('Warna peta', 'Hanya wilayah yang masuk wave-warning diberi warna & label. Abu netral = TIDAK ADA PERINGATAN, bukan "tenang".'),
    ('Cache', 'Gateway: daftar & geojson 6 jam (statis); dok prakiraan TIDAK di-cache. Browser: 10 menit per kode (dulu 30).'),
    ('Isi drawer advisor', 'Kartu "Pesisir & Laut" → tab Pesisir memakai dok PERAIRAN (gelombang, cuaca, suhu, kelembapan, arus). Kartu "Aktivitas Pelayaran" → tab Pelayaran memakai dok PELABUHAN (gelombang, angin+gust, arus, jarak pandang, rentang pasut). Jarak pandang & pasut tidak ada di dok perairan.'),
]

wb = openpyxl.load_workbook(XLSX)
if SHEET in wb.sheetnames:
    del wb[SHEET]
idx = wb.sheetnames.index('API Penerbangan') + 1 if 'API Penerbangan' in wb.sheetnames else len(wb.sheetnames)
ws = wb.create_sheet(SHEET, index=idx)

ws.merge_cells('A1:J1')
ws['A1'] = 'API MARITIM — dataweb.bmkg.go.id/maritim/fisp (basis resmi sejak 1 Des 2026)'
ws['A1'].font = Font(bold=True, size=13)
ws.merge_cells('A2:J2')
ws['A2'] = ('Pengganti maritim.bmkg.go.id/public_api/* yang kini hanya menjawab 302 ke /apidoc. '
            '9 endpoint GET, tanpa autentikasi, TANPA CORS → wajib lewat gateway same-origin /api/marine/*. '
            'Hasil uji langsung 1 Des 2026 (bukan salinan dokumentasi BMKG — 4 klaim di /apidoc ternyata keliru, lihat blok TEMUAN).')
ws['A2'].font = Font(size=9, italic=True, color='555555')
ws.merge_cells('A3:J3')
ws['A3'] = 'Status: ✅ LIVE = dipakai UI  |  🔌 TIDAK DIPAKAI = tersedia tapi belum dipakai'
ws['A3'].font = Font(size=9, bold=True, color='555555')

# ── tabel endpoint ────────────────────────────────────────────────────────
hdr = ['No', 'Data', 'Endpoint upstream', 'Query wajib', 'Query opsional', 'Bentuk respons',
       'Field penting', 'Dipakai di (redesign)', 'Gateway kita', 'Status']
for c, h in enumerate(hdr, 1):
    cell = ws.cell(row=5, column=c, value=h)
    cell.fill, cell.font, cell.border = head_fill, head_font, thin
    cell.alignment = Alignment(horizontal='center', vertical='center')

row = 6
for no, (data, ep, wajib, opsional, bentuk, field, dipakai, gw, status) in enumerate(ENDPOINTS, 1):
    vals = [no, data, ep, wajib, opsional, bentuk, field, dipakai, gw, status]
    for c, v in enumerate(vals, 1):
        cell = ws.cell(row=row, column=c, value=v)
        cell.border = thin
        cell.font = Font(size=9)
        if c in (2, 3, 6, 7, 8):
            cell.alignment = wrap
        if c == 10:
            fill, label = STATUS_FILL[status]
            cell.value = label
            cell.fill = PatternFill('solid', fgColor=fill)
            cell.alignment = Alignment(vertical='top')
    ws.row_dimensions[row].height = 46
    row += 1

# ── blok TEMUAN ──────────────────────────────────────────────────────────
row += 1
ws.merge_cells(f'A{row}:J{row}')
ws[f'A{row}'] = 'TEMUAN DARI UJI LANGSUNG (bukan dari dokumen)'
ws[f'A{row}'].font = Font(bold=True, size=11)
ws[f'A{row}'].fill = sub_fill
row += 1
for label, detail in TEMUAN:
    ws.cell(row=row, column=1, value='•')
    c2 = ws.cell(row=row, column=2, value=label)
    c2.font = Font(bold=True, size=9)
    ws.merge_cells(start_row=row, start_column=3, end_row=row, end_column=10)
    c3 = ws.cell(row=row, column=3, value=detail)
    c3.font = Font(size=9)
    c3.alignment = wrap
    for c in range(1, 11):
        ws.cell(row=row, column=c).border = thin
    ws.row_dimensions[row].height = 28
    row += 1

# ── blok NILAI TURUNAN ──────────────────────────────────────────────────
row += 1
ws.merge_cells(f'A{row}:J{row}')
ws[f'A{row}'] = 'NILAI TURUNAN (bukan kiriman BMKG) DAN AMBANGNYA'
ws[f'A{row}'].font = Font(bold=True, size=11)
ws[f'A{row}'].fill = sub_fill
row += 1
for label, detail in TURUNAN:
    ws.cell(row=row, column=1, value='•')
    c2 = ws.cell(row=row, column=2, value=label)
    c2.font = Font(bold=True, size=9)
    ws.merge_cells(start_row=row, start_column=3, end_row=row, end_column=10)
    c3 = ws.cell(row=row, column=3, value=detail)
    c3.font = Font(size=9)
    c3.alignment = wrap
    for c in range(1, 11):
        ws.cell(row=row, column=c).border = thin
    ws.row_dimensions[row].height = 28
    row += 1

# ── pemetaan ke endpoint gateway ────────────────────────────────────────
row += 1
ws.merge_cells(f'A{row}:J{row}')
ws[f'A{row}'] = 'PEMETAAN KE GATEWAY KITA (/api/*)'
ws[f'A{row}'].font = Font(bold=True, size=11)
ws[f'A{row}'].fill = sub_fill
row += 1
GATEWAY = [
    ('/api/marine/regions', 'marine/regions.js', '?lat&lon → region{code,name,exact}; tanpa itu → 379 baris (+ ?q= filter)'),
    ('/api/marine/region', 'marine/region.js', '?code= → dok per jam satu perairan'),
    ('/api/marine/ports', 'marine/ports.js', '?lat&lon → pelabuhan terdekat + dok (tides, visibilityKm); tanpa itu → 680 baris (+ ?q=)'),
    ('/api/marine/port', 'marine/port.js', '?code= → satu pelabuhan (sumber pasut)'),
    ('/api/marine/geo', 'marine/geo.js', 'GeoJSON gabungan apa adanya (filter geometry di klien)'),
    ('/api/marine/warnings', 'marine/warnings.js', 'wave + rob dalam satu respons'),
    ('/api/marine-weather/nearest', 'marine-weather/nearest.js', 'basis LAMA cuaca.bmkg.go.id; kode lama F.09'),
]
for gw, f, note in GATEWAY:
    for c, v in enumerate([gw, f, note], 1):
        cell = ws.cell(row=row, column=c if c < 3 else 3, value=v)
        cell.border = thin
        cell.font = Font(size=9, name='Courier New') if c < 3 else Font(size=9)
        cell.alignment = wrap
    ws.merge_cells(start_row=row, start_column=3, end_row=row, end_column=10)
    ws.row_dimensions[row].height = 24
    row += 1

for col, w in {'A': 5, 'B': 26, 'C': 34, 'D': 18, 'E': 12, 'F': 40, 'G': 40, 'H': 34, 'I': 26, 'J': 16}.items():
    ws.column_dimensions[col].width = w
ws.freeze_panes = 'A6'

wb.save(XLSX)
print(f"OK — sheet '{SHEET}': {len(ENDPOINTS)} endpoint, {len(TEMUAN)} temuan, {len(TURUNAN)} turunan")
