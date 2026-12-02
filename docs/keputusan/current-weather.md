# Keputusan: refactor UI `current-weather` jadi satu kartu

> **SELESAI (2 Des 2026).** Dokumen ini disimpan sebagai catatan: sebab keramaian diukur,
> susunan akhir, dan aturan yang dipegang. Bukan lagi daftar tugas — untuk itu lihat
> `../rencana/`.

**OPSI A dan OPSI B sudah dikerjakan — menunggu pilihan final.**
A = satu kartu tanpa ilustrasi. B = A + satu latar atmosfer yang warnanya ikut
kondisi cuaca. Bedanya hanya lapisan latar; struktur & data identik, jadi memilih
salah satu = membuang/menyimpan satu blok kecil di template.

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

## 1a. Opsi B — latar atmosfer (sudah dikerjakan)

Satu gradien untuk seluruh kartu; teks tetap di panel, jadi kontras tidak
bergantung pada warna langit. Enam tone dipilih dari kondisi + siang/malam:

| Tone | Kapan | Contoh isi |
|---|---|---|
| `clear` | cerah | biru langit → krem keemasan + Glow matahari |
| `cloudy` | berawan/mendung | abu-biru dingin, glow tipis |
| `rain` | hujan/gerimis | biru kelabu, tanpa glow |
| `storm` | petir/kilat | ungu tua + glow violet |
| `fog` | kabut/asap | abu netral, tanpa glow |
| `night` | di luar sunrise–sunset | biru malam + glow pucat |

Detail implementasi yang penting:

- **Siang/malam** dihitung dari `sunrise`–`sunset` API kota itu (bukan jam
  perangkat), memakai offset WIB/WITA seperti busur matahari.
- **Ikon ikut malam**: kalau tone = `night`, ikon `Sun`/`SunDim`/`CloudSun` dari API
  ditukar ke `Moon`/`CloudMoon`. Sebelumnya jam 22.30 masih menampilkan matahari.
- **Glow dipisah terang/gelap.** Amber di atas biru tua jadi cokelat keruh — versi
  gelap memakai cahaya pucat alfa rendah (`.14`), bukan kuning pekat.
- Panel baris 2–4 memakai latar 95% (bukan 100%) supaya gradien masih terasa di
  tepi, tanpa mengorbankan kontras teks.
- Tetap **0 keyframes**; yang ada hanya transisi CSS titik busur & jarum arah.

Verifikasi visual (tangkapan di `docs/artifacts/screenshots/current-weather/`):
`after-b-embed-420-dark/light`, `after-b-embed-420-night` (jam dipaksa 22.30),
`after-b-embed-420-storm` (respons diubah jadi "Hujan Petir"), `after-b-embed-420-cloudy`,
`after-b-dash-800-dark/light`.

## 1c. Pengayaan visual (lanjutan opsi B)

Kesan "flat polos" setelah B dijawab dengan empat hal, semuanya kecil:

| Bagian | Sebelum (B) | Sekarang |
|---|---|---|
| Badge ikon | lingkaran abu netral | kotak `rounded-xl` + **border + latar + ikon berwarna per tone** (amber/violet/sky/indigo/slate) |
| Ikon sel (angin, arah, kelembapan, visibilitas) | abu semua | tiap ikon punya warna tipis sendiri (sky/amber/cyan/violet) |
| UV | teks biasa | **pill** ber-border & berwarna mengikuti 5 tingkat UV |
| Busur matahari | garis lurus 1px + titik | **SVG kurva Bezier**: trek abu + jalur amber yang terisi sesuai jam, titik di atas kurva |

Animasi (semua SVG/ikon, satu per tone): matahari **berputar** 26 dtk,
awan **bergoyang** 7 dtk, hujan **turun-naik** 1,8 dtk, petir **berkedip**
4 dtk, bulan **berdenyut** 5 dtk. Busur terisi lewat transisi
`stroke-dashoffset` 700 ms. Semua dimatikan saat `prefers-reduced-motion: reduce`
(sudah diuji: `animation-name` jadi `none`).

Dua jebakan yang ketemu saat mengerjakan:

1. **`pathLength="100"` + `vector-effect="non-scaling-stroke"`** → Chrome
   menggambar dasharray di posisi salah (potongan amber muncul di ujung kanan
   padahal jam baru 11). Solusi: panjang kurva dihitung sendiri (60 sampel) dan
   `vector-effect` dibuang.
2. **`preserveAspectRatio="none"`** bikin tebal garis melar kalau viewBox jauh
   dari ukuran asli. viewBox dipilih `400×40` — mendekati lebar 380–520 px dan
   tinggi `h-10`, jadi skala X/Y hampir sama.

Tinggi kartu: 372 px di 420 (dari 329), 298 px di dashboard 800 (dari 255) —
tambahan datang dari busur + label jamnya. Tanpa scroll horizontal di 360/420/768.

## 1d. Struktur ulang: panel bersarang (lanjutan masukan "masih polos")

Masukan: selain ikon metrik belum ber-border, blok matahari terlalu kecil untuk
porsinya, dan kartu masih terasa kosong walau ada isinya. Penyebabnya bukan
warna, tapi **tidak ada panel**: semua isi duduk langsung di atas latar, jadi
mata tidak melihat blok.

Yang dipakai sekarang (pola yang sama dengan `AirQualityCard`/`PortTideCard`):

| Bagian | Sebelum | Sekarang |
|---|---|---|
| Tepi atas kartu | tidak ada | garis aksen 1,5 px bergradien sesuai tone |
| Baris suhu | satu baris teks abu | tiga **chip** ber-border (Terasa / Maks / Min) |
| 4 sel metrik | ikon telanjang + angka | tiap sel jadi **panel** `rounded-[4px]` ber-border, ikon di **chip ber-border & berwarna**, ditutup **batang progres** |
| Arah angin | angka "N" | "N" + keterangan `dari utara` (batang tidak masuk akal untuk arah) |
| UV & bulan | satu baris teks terpisah, dipisah garis | **baris kedua** tepat di bawah 4 sel, tanpa garis pemisah: UV (5 pip tingkat) & fase bulan (batang iluminasi) sebagai 2 kartu selebar 50% |
| Matahari | garis 1 px + titik 7 px | **blok utuh**: judul + "Panjang hari 12j 29m", busur 56 px, penanda **ikon matahari/bulan 24 px**, chip jam terbit/terbenam, keterangan "Siang tersisa 6j 20m" |
| Latar panel | 95% opak | 85% — tone cuaca masih terasa di seluruh kartu, kontras tetap |

Susunan sel: **baris 1** = 4 kartu (angin, arah, kelembapan, visibilitas) —
2 kolom di bawah 640 px, 4 kolom di atasnya. **Baris 2** = 2 kartu (UV, fase
bulan) masing-masing 50% lebar. Tidak ada garis pemisah antar baris; keduanya
satu pita dengan `gap` 8 px. Semua sel bentuknya sama: chip ikon ber-border,
nilai, satu baris kaki (batang progres / 5 pip UV / keterangan).

Tinggi kartu: 580 px di 420, 470 px di 800. Tanpa scroll horizontal di 360.

Angka keterangan dihitung dari jam kota, bukan dikarang: `Panjang hari` =
terbenam − terbit, `Siang tersisa` = terbenam − sekarang, dan setelah lewat
terbenam berubah jadi `Sudah terbenam 4j 34m lalu` (diverifikasi dengan jam
dipaksa 22.30). Nilai yang tidak ada tetap `—` + keterangan `tidak terukur`,
bukan batang kosong.

## 1e. Adegan SVG di area suhu (lanjutan)

Gradien saja masih terasa datar, jadi area suhu sekarang punya **adegan SVG
beranimasi** yang mengikuti kondisi di kartu itu — bukan ilustrasi tetap.

| Scene | Kapan | Isi |
|---|---|---|
| `clear` | cerah | piringan matahari + 12 sinar berputar 48 dtk |
| `cloudy` | berawan/mendung | dua awan bergeser bolak-balik (26 & 18 dtk) |
| `rain` | hujan/gerimis | awan + 6 garis air jatuh berulang 1,7 dtk |
| `storm` | petir/kilat | awan + air + kilat berkedip 5 dtk |
| `fog` | kabut/asap | tiga garis kabut melayang |
| `night` | di luar terbit–terbenam | bulan + 8 bintang berkelip |

Tiga keputusan teknis yang penting:

1. **Ukuran tetap 240×110 di kanan**, bukan `inset-0`. Dengan `slice` adegan
   terpotong saat kartu 800 px; dengan `none` bentuknya gepeng. Kotak tetap
   membuat bentuk sama di semua lebar kartu.
2. **Awan satu `<path>`**, bukan tumpukan lingkaran. Alfa bertumpuk membuat tepi
   tiap lingkaran terlihat — hasilnya seperti gelembung/noda, bukan awan.
3. **Warna dari `currentColor`** lewat `tone.scene` (mis. `text-sky-500/35`),
   jadi satu adegan dipakai dua tema tanpa duplikasi kelas.

Semua animasi adegan dimatikan pada `prefers-reduced-motion: reduce`
(diuji: `animation-name` = `none` untuk elemen `wx-*`). Bulan digambar sebagai
piringan penuh, bukan mengikuti fase — fase hanya di teks (ditandai `shortcut:`).

## 1b. Sebelum vs sesudah (opsi A — struktur & data)

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| Baris `CurrentWeather.vue` | 1166 | **224** |
| Kartu | 8 | **1** |
| Blok `<svg>` ilustrasi adegan | 12 | **0** (hanya ikon Lucide) |
| `@keyframes` | 14 | **0** |
| Kelas animasi berulang | 28 | **0** (dua transisi CSS biasa: titik busur & jarum arah) |
| Hue aksen tile ikon | 6 | **0** tile; warna hanya status UV (5 tingkat) |
| Tinggi kartu di 360–480 px | ± 900 px halaman | **329 px** |
| Tinggi kartu di 768 px | 4 baris kartu | **255 px** |
| Scroll horizontal 360–768 px | — | tidak ada |
| Animasi berjalan tanpa interaksi | 28 | **0** |

Yang tetap ada: kedelapan nilai (suhu, angin, arah angin, kelembapan, visibilitas,
UV, fase bulan, matahari), label BMKG, indikator arah angin, dan busur matahari.

## 2. Isi sebelum refactor (angka, bukan kesan)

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

## 3. Kenapa terlihat ramai — enam sebab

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

## 4. Arah desain: satu kartu, satu fokus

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

### Pilihan ilustrasi (keduanya sudah jadi, tinggal pilih)

| Opsi | Hasil | Ongkos |
|---|---|---|
| **A. Tanpa ilustrasi** ✅ jadi | paling rapi & paling ringan | kehilangan suasana visual |
| **B. Satu latar atmosfer** ✅ jadi | ada suasana, tetap satu fokus | ~25 baris peta tone di komponen |
| **C. Pertahankan ilustrasi per kartu** | tidak menyelesaikan masalah | — |

Selisih A dan B: satu blok latar (2 div gradien + 1 div glow) dan satu computed
`tone` berisi 6 entri warna. Tidak ada perbedaan struktur, data, atau performa
yang berarti — keduanya 0 keyframes.

## 5. Apa yang dihapus

- 12 blok `<svg>` adegan → **1 ikon cuaca + 1 kompas + 1 busur** (opsi B: + 1 gradien).
- 14 `@keyframes` → **≤ 3**.
- 8 kartu + `col-span` → **1 kartu**, grid internal.
- Tile ikon berwarna (8 buah) → ikon polos.
- Label deskriptif panjang ("Hembusan angin rata-rata", "Suhu udara saat ini") →
  dihapus atau jadi `title`/tooltip, karena nama metrik sudah cukup.

## 6. Temuan data yang ikut terlihat (bukan soal desain, tapi kelihatan di UI)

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

## 7. Risiko & penjaga

| Risiko | Penjaga |
|---|---|
| Iframe embed 420 px jadi terlalu tinggi / ada scroll horizontal | verifikasi di 360/420/768 px, tidak boleh ada scroll horizontal, target tinggi ≤ 560 px |
| `/widgets` salah ukur preview | preview diukur `ResizeObserver` (`WidgetsPage.vue`) — cek ulang setelah perubahan |
| Tema gelap/terang berbeda hasil | screenshot banding 2 tema × 3 lebar |
| Sheet `Audit Card + Screenshot` jadi basi | regenerate `capture_widget_screenshots.js` → `build_card_audit_sheet.py` (butuh BMKG hidup) |
| Kehilangan info yang dipakai kartu lain | daftar nilai yang dipakai sekarang dicatat di §1; jangan ada yang hilang tanpa disebut |
| Dashboard & embed memakai komponen yang sama | satu perubahan, dua tempat — uji keduanya, bukan hanya embed |

## 8. TODO

### Tahap 0 — baseline
- [x] Tangkapan **sebelum** (embed 420 px, tema gelap) disimpan di
      `docs/artifacts/screenshots/current-weather/before-420-dark.png`. Breakpoint lain
      tidak diambil sebelum refactor — dicatat sebagai kurang lengkap, bukan diklaim ada.
- [x] Tinggi sebelum: ± 900 px di 420 px (8 kartu). Sesudah: 329 px.
- [x] Daftar nilai wajib tetap ada: 8 metrik di §0, semuanya ada di komponen baru.

### Tahap 1 — kerangka satu kartu (hanya `CurrentWeather.vue`) ✅
- [x] Tulis ulang template: 1 kartu, 4 baris (§4), pemisah garis 1 px dari `gap-px`.
- [x] Grid internal: 2 kolom < 640 px, 4 kolom ≥ 640 px; tanpa `col-span`.
- [x] Hapus 12 `<svg>` adegan; tinggal ikon cuaca + ikon sel + busur matahari (garis CSS).
- [x] (opsi B) satu gradien latar + glow + panel 95% untuk teks (§1a).

### Tahap 2 — ikon & tipografi ✅
- [x] Satu set ikon Lucide, 14–24 px, `stroke-1.75`, monokrom; tile berwarna dihapus.
- [x] Skala: angka suhu 38 px, angka sel 20 px, label 10 px uppercase; satuan dipisah & pudar.
- [x] Label deskriptif panjang ('Suhu udara saat ini', 'Hembusan angin rata-rata') dihapus.

### Tahap 3 — animasi ✅
- [x] 14 keyframes → 0; 28 kelas animasi → 0.
- [x] Jarum arah angin: `transform` transition 400 ms pada ikon, bukan loop.
- [x] Titik busur matahari: `transition-[left]` 700 ms, bergerak tiap menit.
- [ ] `prefers-reduced-motion` — belum perlu selama tidak ada animasi berulang;
      tinjau lagi kalau opsi B menambah gerakan.

### Tahap 4 — data & label ✅ (khusus komponen ini)
- [x] `visibility` 0/`null` → `—` pudar (bukan `0 km`). Dilakukan di komponen, bukan di
      `adapters.ts` — supaya widget lain tidak ikut berubah.
- [x] Skala UV 5 tingkat (Rendah/Sedang/Tinggi/Sangat Tinggi/Ekstrem).
- [x] Label bulan tidak lagi memakai kata 'Terbit/Terbenam' yang sama dengan matahari;
      baris bulan jadi 'fase + iluminasi', baris terakhir khusus matahari.

### Tahap 5 — verifikasi
- [x] Tangkapan sesudah di 360/420/480/768 px + dashboard 800 px, tema terang & gelap.
- [x] Tinggi kartu 329 px (360–480 px) dan 255 px (768 px) — jauh di bawah target 560 px.
- [x] Tanpa scroll horizontal; tidak ada teks di atas ilustrasi; animasi berjalan 0.
- [x] Dashboard dan embed sama-sama benar (komponen yang sama).
- [ ] Regenerate `docs/screenshots/widgets/` + sheet — **tertahan**: skrip capture masih
      mengunci `WIDGETS.length !== 25` padahal katalog sudah 26 (§TODO Tahap 0 di
      `docs/rencana/api-view.md`).")

## 9. Pertanyaan yang masih terbuka

1. **Pakai A atau B?** Keduanya sudah ada dan hanya berbeda di lapisan latar.
   Perbandingan tangkapan: `after-*` (A) vs `after-b-*` (B) di
   `docs/artifacts/screenshots/current-weather/`.
2. **Baris 2 di layar lebar**: 4 sel sejajar, atau 4 sel + satu tren kecil?
   Rencana ini **tanpa** tren/sparkline (tidak ada data historis di endpoint kita).
   Kalau mau, itu pekerjaan terpisah.

Sudah terjawab dan tidak perlu dibahas lagi: cakupan (§0), duplikasi dengan hero
(diterima), pemilih kota (memang **tidak ada** di komponen ini — `cities` hanya
prop yang tidak dirender jadi UI).
