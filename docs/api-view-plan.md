# Rencana: endpoint *view model* per kebutuhan widget

**Status: BELUM DIKERJAKAN.** Dokumen ini rencana + daftar tugas. Ditulis 1 Des 2026
setelah diskusi usulan awal: *"refactor api proxy jadi per widget — misal
`/current-status?lat&lon` yang isinya hanya yang dibutuhkan UI kartu Kondisi Terkini"*.

Keputusan yang **sudah** diambil: arahnya **per kebutuhan (view model), bukan per widget**.
Sisanya masih tugas terbuka (§5).

Bekal: `docs/api-contract.md` (kontrak yang berlaku sekarang), `docs/widget-embed.md`
(26 widget), `docs/scrapping_cuaca-bmkg-go-id/upstream-url.mjs` (peta route → upstream).

---

## 1. Masalah yang mau diselesaikan

Kutipan angka nyata dari `docs/screenshots/widgets/dump.json` (capture Jakarta):

| Fakta | Angka |
|---|---|
| Request yang ditembak `loadCity()` untuk **setiap** widget berkota | **10 endpoint** serentak |
| Byte yang diterima widget `current` (kartu Kondisi Terkini) | **25.767 char** |
| — dari itu, `/api/marine/ports` | 10.259 char (**40%**, dipakai kartu lain) |
| — dari itu, `/api/weather/forecast` | 10.112 char (kartu hanya ambil 6 jam + min/max) |
| — yang benar-benar jadi isi kartu (`/api/weather/current`) | 494 char |
| Lapisan penerjemah bentuk sebelum menyentuh komponen | **2** (`lib/normalize.js` 315 baris → `src/services/bmkg/adapters.ts` 147 baris) + `nowcast.ts` + `openData.ts` |

Jadi satu kartu kecil menerima ±50× data yang ia tampilkan, lewat 10 request, dan
bentuk akhirnya dirakit di browser oleh 4 file.

## 2. Usulan awal dan kenapa tidak dipakai apa adanya

Usulan awal: **satu endpoint per widget** (`/current-status`, `/forecast-status`, … 26 route).

Yang benar dari usulan itu:

- Bentuk akhir benar-benar ditentukan UI, bukan rantai normalizer bertingkat.
- Partner tidak perlu tahu 10 endpoint untuk satu kartu.

Yang membuatnya tidak diambil:

| Alasan | Akibat |
|---|---|
| 26 widget → 26 route | `api/weather/` saja sudah 9 file. Jadi 26 handler + 26 tipe + 26 dokumentasi + 26 assert. |
| 11 dari 26 widget memakai bundle data yang sama | `/current-status`, `/comfort-status`, `/air-status`, `/transport-status`, … akan mengembalikan ±70% isi yang sama. Duplikasi pindah dari browser ke server. |
| Bentuk mengikuti widget = kontrak yang tidak bisa dipakai ulang | Begitu desain kartu berubah, **kontrak publik** berubah — bertabrakan dengan janji di `api-contract.md` ("jangan ganti nama/arti field, hanya menambah"). Partner (BE/mobile) ikut rusak karena perubahan tampilan kita. |

Endpoint per widget itu **endpoint tampilan**, bukan API. Untuk POC internal boleh;
untuk dijual ke partner tidak.

## 3. Arah yang diambil: 4 *view model*

Endpoint baru yang menjawab **pertanyaan**, bukan menjawab komponen. Satu endpoint
melayani banyak widget, dan tetap punya arti di luar UI kita.

| Usulan endpoint | Menjawab | Widget yang memakai |
|---|---|---|
| `/api/view/now?lat&lon` | "sekarang di sini bagaimana" — observasi + turunan (`feelLike`, `uvIndex`) + jam berjalan | `current`, `current-detail`, 6 × `activity-*`, `transport` |
| `/api/view/week?lat&lon` | "seminggu ke depan" — jam-jaman + harian + min/max | `forecast`, `activity-*`, `land-activity` |
| `/api/view/hazards?lat&lon` | "ada bahaya apa" — alerts + nowcast (per provinsi) + siklon | `alerts`, `activity-*` |
| `/api/view/marine?lat&lon` | "laut di sini bagaimana" — perairan + pelabuhan terdekat + pasut | `marine`, `port-tide`, `wave`, `maritime-shipping`, `maritime-coastal` |

Prinsip yang menjaga ini tetap sehat:

1. **Endpoint lama tidak dihapus.** `/api/weather/*`, `/api/marine/*` tetap = kontrak
   yang sudah dijanjikan. `view/*` adalah lapisan agregat di atasnya, bukan pengganti.
2. **`view/*` menyusun, bukan menerjemahkan.** Nama field tetap milik `lib/normalize.js`;
   yang dipindah dari browser ke server hanya *pemilihan* field + turunan (skor, ikon,
   narasi) — bahan yang hari ini ada di `adapters.ts`, `nowcast.ts`, `openData.ts`.
3. **Urutan upstream tetap 1:1.** `view/now` memanggil `presentwx/coord` + `forecast/coord`
   sekali; tidak ada cache respons (aturan yang sudah berlaku).
4. **Turunan ditandai.** Field hasil hitungan kita tetap masuk `derived`, sesuai
   `api-contract.md`.

Migrasi bertahap, satu view per commit, widget lama tetap jalan selama migrasi.

## 4. Risiko yang harus dijaga saat mengerjakan

| Risiko | Penjaga |
|---|---|
| `lib/normalize.check.js` + `lib/fixtures/expected.json` (93 assert) jadi tidak relevan | assert lama **tidak diubah**; `view/*` ditambah assert sendiri yang membandingkan hasilnya dengan gabungan endpoint lama untuk fixture yang sama |
| Turunan pindah ke server → web/mobile/embed bisa beda hasil | satu implementasi saja; `adapters.ts` dihapus per widget yang sudah migrasi, tidak dibiarkan dobel |
| Sheet xlsx & `public/ai/*` menyebut daftar endpoint | regenerate (`build_ai_docs.mjs`, `build_card_audit_sheet.py`) setelah route baru masuk `api/index.js` |
| Endpoint agregat = 1 request gagal mematikan seluruh kartu | tiap bagian `view/*` gagal sendiri-sendiri (`null`), sama seperti `Promise.all(... .catch(() => null))` hari ini |
| Gerbang token 4-kunci tidak cocok untuk agregat | `view/*` wajib lewat `defineEndpoint()` yang sama; **jangan** bikin jalur auth kedua |

## 5. TODO

### Tahap 0 — bereskan yang menghalangi (kecil, wajib dulu)
- [ ] `capture_widget_screenshots.js:29` — `WIDGETS.length !== 25` **gagal** karena katalog
      sekarang 26 (`d74c277` pecah `maritime-advisor` → `maritime-shipping` + `maritime-coastal`).
      Ganti jadi "cocokkan dengan `api/widget-catalog.js`", jangan tulis 26.
- [ ] `build_card_audit_sheet.py:94` — `assert len(ids) == 25` sama, ikut gagal.
- [ ] `build_card_audit_sheet.py` docstring + A2 masih menulis "25 widget" → ikut jumlah katalog.
- [ ] Regenerate `docs/screenshots/widgets/` + sheet setelah dua hal di atas (26 baris).

### Tahap 1 — ukur dulu, jangan tebak
- [ ] Buat `lib/view.check.js`: untuk 5 kota, bandingkan `view/now` vs
      `weather/current` + `weather/forecast` (field, nilai, urutan jam). Cetak selisih byte.
- [ ] Catat baseline di dokumen ini: byte & jumlah request **sebelum** (angka §1) vs sesudah.

### Tahap 2 — satu endpoint percobaan
- [ ] `api/view/now.js` — hanya untuk widget `current` + `current-detail`.
- [ ] `lib/view-now.js` — susun dari `normalizeCurrent` + jam pertama `normalizeForecast`
      + turunan (`feelLike`, `uvIndex`, ikon, teks kondisi) yang dipindah dari `adapters.ts`.
- [ ] `src/composables/useBmkgWeather.ts`: `loadCity()` memakai `view/now` (bukan 10 request)
      untuk bagian kondisi terkini; sisanya tetap.
- [ ] `src/services/bmkg/adapters.ts`: `currentToWeatherData` + `descToIcon` pindah ke server,
      **dihapus** dari klien (jangan dobel).
- [ ] Verifikasi: `current` & `current-detail` di dashboard + `embed.html?widget=current`
      tampil identik dengan sebelum (screenshot banding), 1 request bukan 10.

### Tahap 3 — putuskan lanjut atau berhenti
- [ ] Kalau Tahap 2 terbukti lebih enak: lanjut `view/week`, `view/hazards`, `view/marine`
      (satu commit masing-masing).
- [ ] Kalau tidak: hapus `api/view/now.js`, tulis alasannya di sini, tutup dokumen ini.

### Tahap 4 — kalau lanjut
- [ ] `api/index.js`: daftar `view/*` (katalog `/api`).
- [ ] `api/v3/api-docs.js`: schema OpenAPI untuk 4 route baru.
- [ ] `docs/api-contract.md`: tabel endpoint + bagian *Riwayat*.
- [ ] `docs/widget-embed.md`: kolom "Sumber data" 26 widget → sebut `view/*` bila sudah migrasi.
- [ ] Regenerate `public/ai/*` + `docs/ai-consume.md` (`node docs/artifacts/scripts/build_ai_docs.mjs`).
- [ ] Regenerate sheet: `capture_widget_screenshots.js` → `build_card_audit_sheet.py`
      (peta route baru wajib masuk `upstream-url.mjs`, kalau tidak kolom "URL asli BMKG"
      jadi `⚠ belum dipetakan`).

## 6. Pertanyaan yang belum dijawab (butuh keputusanmu)

1. **Endpoint lama tetap hidup selamanya, atau dipensiunkan setelah semua widget migrasi?**
   Pertahankan = dua permukaan yang harus dijaga; pensiunkan = memutus partner yang sudah
   memakai `api-contract.md`.
2. **`view/*` untuk partner juga, atau hanya dipakai aplikasi kita sendiri?**
   Kalau untuk partner, bentuk field-nya harus stabil dan masuk kontrak resmi.
3. **Siapa yang menghitung turunan tingkat lanjut** (skor risiko maritim/penerbangan,
   indeks kenyamanan, narasi) — sekarang di komponen Vue, jadi mobile harus menulis ulang.
   Memindahkannya ke `view/*` adalah keuntungan terbesar dari seluruh rencana ini,
   tapi juga yang paling banyak kodenya.
