# Rencana: refactor UI `current-weather` jadi satu kartu

**Status: BELUM DIKERJAKAN.** Rencana + daftar tugas, ditulis 2 Des 2026.

Sasaran: `src/components/CurrentWeather.vue` — widget `current-detail` di katalog
(api-marker-nya bernama `current-weather`). Isinya 8 kartu terpisah yang sekarang
dipakai di kolom dashboard **dan** di iframe embed 420 px.

Masalah yang dilaporkan: *"terlihat ramai karena tiap value dipecah per card lalu
ngumpul di satu area"*. Dokumen ini menelusuri sebabnya, lalu mengusulkan bentuk
satu kartu + aturan ikon/animasi.

## 0. Batas cakupan (dikunci 2 Des 2026)

| Keputusan | Isi |
|---|---|
| **Yang diubah** | hanya `src/components/CurrentWeather.vue` — 8 kartu → **1 kartu utuh** |
| **Yang TIDAK disentuh** | widget `current` (`HeroWeatherCard.vue`), walau ia juga menampilkan suhu |
| **Widget lain** | apa pun yang menampilkan data serupa (prakiraan, aktivitas, dsb.) dibiarkan |
| **Duplikasi data** | diterima untuk sementara — bukan alasan mengubah widget lain |
| **Nilai yang wajib tetap ada** | **semuanya, 8**: suhu, angin, arah angin, kelembapan, visibilitas, indeks UV, fase bulan, matahari |

Artinya: pekerjaan ini murni **menata ulang 8 nilai itu ke dalam satu kartu**, bukan
menggabungkan widget, bukan memindahkan nilai ke widget lain, dan bukan menghapus
nilai karena "sudah ada di hero".

---

## 1. Isi sekarang (angka, bukan kesan)

| Hal | Jumlah |
|---|---|
| Baris file | **1166** |
| Kartu | **8** — Suhu, Angin, Arah Angin, Kelembapan, Indeks UV, Visibilitas, Fase Bulan, Matahari |
| Ilustrasi SVG latar (satu adegan per kartu) | **12 blok `<svg>`** — kampung, turbin, kompas, hutan hujan, pantai UV, gunung, busur bulan, teluk matahari |
| `@keyframes` | **14** |
| Kelas animasi dipakai di template | **28** (`animate-pulse`, `turbine-spin`, `mini-drop-bob`, `mini-uv-glow`, `drift-right`, `fall`, `flash`, …) |
| Hue aksen tile ikon | **6** (orange, teal, indigo ×3, blue, amber ×2) |
| Grid | `grid-cols-2 md:grid-cols-3 lg:grid-cols-5`, dua kartu `col-span-2` |
| Tinggi widget di lebar 420 px | **± 900 px** (4 baris kartu) |

## 2. Kenapa terlihat ramai — enam sebab

Diukur dari tangkapan `/tmp/cd-before-420.png` (embed 420 px, tema gelap):

1. **Delapan adegan ilustrasi bersaing.** Setiap kartu punya pemandangan penuh
   (kampung + termometer, ladang turbin, kompas bintang, hutan hujan, pantai
   payung, gunung, busur bulan, teluk matahari). Delapan latar berbeda dalam satu
   blok = mata tidak punya titik fokus.
2. **Teks menabrak ilustrasi.** Label "Suhu udara saat ini" dan "Hembusan angin
   rata-rata" duduk di atas bukit/hijauan — kontras rendah, terbaca kotor.
3. **Enam hue berbeda** (oranye, teal, indigo, biru, amber) membuat 8 kartu
   terbaca sebagai 8 produk berbeda, bukan satu widget.
4. **Ritme tinggi tidak rata.** Kartu `col-span-2` (Fase Bulan, Matahari) jauh
   lebih pendek/lebar dari kartu biasa → baris terlihat patah, dua kali.
5. **Pola berulang.** Fase Bulan dan Matahari sama-sama "ikon di kanan + dua
   kolom Terbit/Terbenam" → informasi berbeda, bentuk sama, jadi terasa dobel.
6. **Anggaran animasi jebol.** 28 kelas animasi berjalan bersamaan (pulse, turbin
   berputar, tetes bergoyang, UV berdenyut, garis angin mengalir). Selain ramai,
   ini juga ongkos CPU/baterai di perangkat lemah dan di dalam iframe.

Tambahan: nilai besar menyatu dengan satuannya (`8.6km/jam`) sehingga di lebar
sempit jadi satu blok tebal yang sulit dibaca.

## 3. Arah desain: satu kartu, satu fokus

**Satu kartu** dengan garis pemisah tipis (hairline), bukan 8 kartu berilustrasi.
Kedelapan nilai tetap ada; hanya wadahnya jadi satu, dan hanya satu angka yang
boleh besar (suhu). Susunan yang diusulkan:

```
┌──────────────────────────────────────────────────────┐
│  (ikon cuaca)   31°C   Cerah            terasa 34°    │  baris 1 — suhu (1 nilai besar)
├──────────────────────────────────────────────────────┤
│  ANGIN        ARAH         KELEMBAPAN    VISIBILITAS │  baris 2 — 4 sel
│  8.6 km/jam   N · 30°      70%           10 km       │  (2×2 di bawah 480 px)
├──────────────────────────────────────────────────────┤
│  UV 5 Sedang    •    Bulan: Last Quarter · 39%       │  baris 3 — chip
├──────────────────────────────────────────────────────┤
│  Matahari   ↑ 05:27  ─────────●─────────  ↓ 17:56    │  baris 4 — satu busur
└──────────────────────────────────────────────────────┘
```

8 kartu lama → 8 nilai di dalam 1 kartu:

| Kartu lama | Jadi apa |
|---|---|
| Suhu | baris 1 (satu-satunya angka besar) |
| Angin, Arah Angin, Kelembapan, Visibilitas | 4 sel baris 2 |
| Indeks UV, Fase Bulan | chip baris 3 (satu baris, dua keterangan) |
| Matahari | busur baris 4 (terbit → terbenam, penanda posisi sekarang) |

Aturan yang mengikat bentuk ini:

| Aturan | Alasan |
|---|---|
| **Satu latar, bukan delapan.** Ikon cuaca besar di baris 1 = satu-satunya ilustrasi. Sisa kartu bersih. | Menghapus enam dari tujuh titik fokus. |
| **Satu set ikon, monokrom.** Lucide, `stroke-width 1.75`, 16 px, warna `slate-400/500`. Tanpa tile berwarna. | Tile berwarna per kartu itulah sumber pelangi. |
| **Warna hanya untuk status**, bukan hiasan: UV (5 tingkat resmi), visibilitas `< 1 km`, angin `≥ 25 kt`. Satu token per tingkat. | Warna jadi berarti, bukan dekorasi. |
| **Anggaran animasi: maksimal 3.** (a) transisi angka saat data berubah, (b) jarum arah angin `transform` 400 ms saat nilai berubah, (c) opsional satu loop lambat pada ikon cuaca utama. | 28 → ≤ 3. |
| **Tidak ada teks di atas ilustrasi.** Semua nilai duduk di atas permukaan kartu polos. | Kontras & keterbacaan. |
| **Satuan terpisah dari angka**, kecil dan lebih pudar (`31°` + `C`). | `8.6km/jam` sekarang menyatu. |
| **Nilai kosong tampil `—`**, bukan `0`. | Lihat §5. |

### Pilihan ilustrasi (perlu keputusanmu)

| Opsi | Hasil | Ongkos |
|---|---|---|
| **A. Tanpa ilustrasi** — hanya ikon cuaca + tipografi | paling rapi, paling ringan, paling cepat | kehilangan "rasa" visual yang sekarang ada |
| **B. Satu latar atmosfer** di balik kartu (gradien langit sesuai kondisi: cerah/hujan/malam), teks di atas panel solid | tetap ada suasana, tetap satu fokus | 1 SVG gradien, ~30 baris |
| **C. Pertahankan ilustrasi per kartu** | tidak menyelesaikan masalah | — |

**Rekomendasi: B**, karena dashboard ini memang ingin terasa hidup, dan satu latar
gradien tidak menambah titik fokus seperti delapan adegan.

## 4. Apa yang dihapus

- 12 blok `<svg>` adegan → **1 ikon cuaca + 1 kompas + 1 busur** (opsi B: + 1 gradien).
- 14 `@keyframes` → **≤ 3**.
- 8 kartu + `col-span` → **1 kartu**, grid internal.
- Tile ikon berwarna (8 buah) → ikon polos.
- Label deskriptif panjang ("Hembusan angin rata-rata", "Suhu udara saat ini") →
  dihapus atau jadi `title`/tooltip, karena nama metrik sudah cukup.

## 5. Temuan data yang ikut terlihat (bukan soal desain, tapi kelihatan di UI)

1. **`visibility` `null` tampil sebagai `0 km`.** `src/services/bmkg/adapters.ts:71`
   memakai `o.visibility ?? 0`. Kontrak (`docs/api-contract.md`) menyebut `null`
   memang terjadi saat upstream kosong. Di layar: "0 km — Udara cerah bersih",
   saling bertentangan. Untuk nilai yang tidak ada, pakai `—`.
2. **Label UV hanya dua tingkat** (`uvIndex >= 8 ? 'Sangat Tinggi' : 'Sedang'`),
   padahal skala resmi 5 tingkat (Rendah/Sedang/Tinggi/Sangat Tinggi/Ekstrem).
   Nilai 0–2 sekarang dilabeli "Sedang".
3. **"Terbit/Terbenam" dipakai dua kali** untuk dua hal berbeda (jam bulan dan
   jam matahari) → mudah disalahpahami. Beri label eksplisit: "Bulan terbit",
   "Matahari terbit".

## 6. Risiko & penjaga

| Risiko | Penjaga |
|---|---|
| Iframe embed 420 px jadi terlalu tinggi / ada scroll horizontal | verifikasi di 360/420/768 px, tidak boleh ada scroll horizontal, target tinggi ≤ 560 px |
| `/widgets` salah ukur preview | preview diukur `ResizeObserver` (`WidgetsPage.vue`) — cek ulang setelah perubahan |
| Tema gelap/terang berbeda hasil | screenshot banding 2 tema × 3 lebar |
| Sheet `Audit Card + Screenshot` jadi basi | regenerate `capture_widget_screenshots.js` → `build_card_audit_sheet.py` (butuh BMKG hidup) |
| Kehilangan info yang dipakai kartu lain | daftar nilai yang dipakai sekarang dicatat di §1; jangan ada yang hilang tanpa disebut |
| Dashboard & embed memakai komponen yang sama | satu perubahan, dua tempat — uji keduanya, bukan hanya embed |

## 7. TODO

### Tahap 0 — baseline (jangan langsung desain)
- [ ] Simpan tangkapan **sebelum**: 360/420/768/1280 px × tema terang & gelap ke
      `docs/artifacts/screenshots/current-weather/before-*.png`.
- [ ] Catat tinggi aktual tiap breakpoint di dokumen ini.
- [ ] Daftar final nilai yang wajib tetap ada (8 metrik + turunannya).

### Tahap 1 — kerangka satu kartu (hanya `CurrentWeather.vue`)
- [ ] Tulis ulang template `CurrentWeather.vue`: 1 kartu, 4 baris (§3), garis hairline.
- [ ] Grid internal: 2 kolom ≤ 480 px, 4 kolom ≥ 768 px; tanpa `col-span`.
- [ ] Hapus 12 `<svg>` adegan; sisipkan ikon cuaca + kompas + busur matahari.
- [ ] (kalau opsi B) satu gradien latar + panel solid untuk teks.

### Tahap 2 — ikon & tipografi
- [ ] Satu set ikon Lucide, 16 px, `stroke-1.75`, monokrom; hapus tile berwarna.
- [ ] Skala tipografi: angka hero 40–48 px, angka sel 20 px, label 10 px uppercase;
      satuan dipisah, lebih pudar.
- [ ] Hapus label deskriptif panjang.

### Tahap 3 — animasi
- [ ] Hapus 14 keyframes, sisakan ≤ 3; hapus 28 kelas animasi.
- [ ] Jarum angin: `transform` transition, dipicu perubahan nilai — bukan loop.
- [ ] Hormati `prefers-reduced-motion` (matikan loop yang tersisa).

### Tahap 4 — data & label
- [ ] `visibility ?? 0` → `—` saat `null` (dan cek apakah ada konsumen lain yang
      bergantung pada `0`).
- [ ] Skala UV 5 tingkat.
- [ ] Label "Bulan terbit/terbenam" vs "Matahari terbit/terbenam".

### Tahap 5 — verifikasi
- [ ] Tangkapan **sesudah** di breakpoint & tema yang sama, taruh berdampingan.
- [ ] Cek: tinggi ≤ 560 px di 420 px, tanpa scroll horizontal, tidak ada teks di
      atas ilustrasi, jumlah animasi berjalan ≤ 3.
- [ ] Dashboard (`lg`) dan embed (`420`) sama-sama benar.
- [ ] Regenerate `docs/screenshots/widgets/` + sheet (26 baris).

## 8. Pertanyaan yang masih terbuka

1. **Ilustrasi: A (tanpa), B (satu gradien atmosfer), atau C (tetap per kartu)?**
   Rekomendasi **B**. Ini satu-satunya keputusan yang masih menahan Tahap 1.
2. **Baris 2 di layar lebar**: 4 sel sejajar, atau 4 sel + satu tren kecil?
   Rencana ini **tanpa** tren/sparkline (tidak ada data historis di endpoint kita).
   Kalau mau, itu pekerjaan terpisah.

Sudah terjawab dan tidak perlu dibahas lagi: cakupan (§0), duplikasi dengan hero
(diterima), pemilih kota (memang **tidak ada** di komponen ini — `cities` hanya
prop yang tidak dirender jadi UI).
