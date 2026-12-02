# Keputusan: maritim pindah ke basis baru (dataweb)

> **SELESAI (1 Des 2026).** Disimpan sebagai catatan: apa yang diambil dari `dataweb`, bentuk
> gateway, dan yang sengaja tidak dibuat.

Bekal faktualnya di `docs/penjelas/maritim.md` (9 endpoint, bentuk per jam, 4 klaim
dokumentasi BMKG yang keliru, hasil uji). Dokumen ini isinya **keputusan + apa yang
dikerjakan**, bukan spesifikasi API.

Latar: BMKG memindahkan seluruh data maritim ke `dataweb.bmkg.go.id/maritim/fisp`.
Basis lama (`maritim.bmkg.go.id/public_api/*`) hanya menjawab 302 ke `/apidoc`.
Kita ikut arus: menyesuaikan diri, walau arah sebenarnya sebaliknya.

## 1. Keputusan yang diambil

| Keputusan | Alasan |
|---|---|
| **Satu grup `marine` untuk sumber dataweb, `marine-weather` untuk basis lama** | `nearest-location` masih di `cuaca.bmkg.go.id` dan memakai kode lama. Mencampurnya di satu grup membuat orang menebak asal & arti kode. |
| **`/api/marine/nearest` → `/api/marine-weather/nearest`** | Nama grup = asal data. Yang dataweb tetap `marine`. |
| **Daftar & geometri di-cache 6 jam di server; dok prakiraan TIDAK** | Daftar/geojson statis (berubah saat BMKG menambah wilayah). Dok prakiraan adalah data — cache respons pernah membuat perubahan BE tidak terlihat lalu BE disalahkan. |
| **Penentuan wilayah pakai titik-dalam-poligon, bukan `nearest-location`** | Kode lama tidak bisa dijembatani ke kode baru: 2 dari 4 kota gagal dicocokkan lewat nama. |
| **Titik di darat → wilayah TERDEKAT, ditandai `exact: false`** | Jakarta pusat memang bukan laut; tanpa ini halaman kosong untuk sebagian besar pengguna. |
| **Pasut diambil dari dok pelabuhan (`tides` per jam)** | API maritim BMKG tidak punya endpoint pasut sendiri. |
| **Peta mewarnai hanya wilayah berperingatan** | Tidak ada bulk kategori seperti basis lama (232 wilayah dalam 1 request). Mengambil 379 dok per muat peta tidak masuk akal. Abu netral ≠ dianggap tenang. |
| **Tidak ada peta di halaman `/maritim`** | Peta batas wilayah sudah ada di kartu dashboard (`MarineMap`). Menambah peta kedua = duplikasi yang paling mahal dan paling mudah salah. |

## 2. Yang dikerjakan

### Fondasi
- `lib/upstream.js`: `MARITIM_UPSTREAM` → `dataweb.bmkg.go.id/maritim/fisp`;
  `maritimFetch()` **memeriksa status + `content-type` sebelum parse** → 302/404
  berbadan XML berhenti jadi `502 UPSTREAM_ERROR` yang menyesatkan.
- `lib/marine.js`: daftar kode (379/680), geometri, titik-dalam-poligon +
  cadangan terdekat, normalizer dok prakiraan, normalizer peringatan.
- `lib/marine-derive.js` (+ `.d.ts`): agregat harian, status, label waktu — dipakai
  halaman dan kartu.

### Gateway (7 endpoint)
| Endpoint | Ganti dari |
|---|---|
| `marine/regions` | `marine/nearest` (untuk keperluan penentuan wilayah) |
| `marine/region` | — (baru; dulu detail diambil langsung dari browser) |
| `marine/ports` | `marine/ports` (bentuk & sumber baru) |
| `marine/port` | — (baru) |
| `marine/geo` | — (baru; dulu `static/wilayah_perairan.json` dari browser) |
| `marine/warnings` | — (baru; dua produk yang belum ada padanannya) |
| `marine-weather/nearest` | `marine/nearest` (nama baru, sumber sama) |

`marine/waves` **dihapus**: `overview/gelombang.json` tidak punya pengganti.

### Klien
- `openData.ts`: seluruh maritim lewat gateway; cache 30 → 10 menit; `parseWaveRange`
  hilang (tidak ada lagi string "0.5 - 1.25 m").
- `MarineMap.vue`: filter `geometry.type !== 'Point'` (dulu 676 pelabuhan akan
  tergambar sebagai poligon), properti `ID_MAR`/`perairan.id`, popup memakai dok baru,
  warna dari `wave-warning`.
- `WaveRadarMap.vue`: zona = polygon perairan berperingatan; 60 request per muat → 1.
- `PortTideCard.vue`: bentuk per jam; pasang/surut = max/min hari ini dari 24 titik;
  `visibility` km (dulu dikira meter).
- `App.vue` kartu transport "Maritim": status dari `wave_cat` resmi.
- `src/pages/MaritimPage.vue` (baru) + route tab `Maritim` (dulu `UnderMaintenance`),
  deep link `/maritim`.

## 3. Isi halaman `/maritim`

Hanya yang benar-benar ada di API:

1. **Kartu wilayah** — nama, kode, `issued`/`valid`, kategori gelombang (warna status),
   rentang gelombang/suhu/angin+gust/arus, kondisi hari ini.
2. **Peringatan gelombang** — bila wilayah itu masuk `wave-warning` (cocok kode, bukan nama).
3. **Strip 24 jam** — per jam: suhu, cuaca, gelombang, angin.
4. **H+1..H+3** — ringkasan per 3 jam.
5. **Pelabuhan terdekat / pilihan** — pasang tertinggi & surut terendah hari ini + deret
   pasut 8 jam, jarak pandang, gelombang.
6. **Banjir rob** — peringatan nasional per kecamatan untuk hari pertama.

Pemilih wilayah (379) dan pelabuhan (680) memakai filter di klien — API tidak punya
pencarian server-side.

## 4. Yang sengaja TIDAK dibuat

- Peta di `/maritim` (lihat keputusan di atas).
- Grafik/chart pasut — cukup deret angka; komponen chart baru = perawatan baru.
- Endpoint pasut terpisah — datanya sudah menempel di dok pelabuhan.
- Layer angin per wilayah — API maritim tidak menyediakannya.
- Pencarian server-side, paginasi, bookmark pelabuhan — belum ada yang meminta.
- Menyimpan riwayat/prakiraan lama — bukan kebutuhan sekarang.

## 5. Perbaikan yang ikut terbawa

| Dulu | Sekarang |
|---|---|
| `marine/ports` & `marine/waves` → 502 "Unexpected token '<'" | error jelas: `UPSTREAM_ERROR` + `reason` (kode tidak ada / HTTP / XML) |
| `visibility` dianggap meter | km, dan satuan ditulis di `units` |
| Cache 30 menit di browser untuk maritim | 10 menit; daftar/geometri di server 6 jam |
| `MarineMap` membaca `WP_1`/`WP_IMM` (properti mati) | `ID_MAR` + `perairan.id`, geometri difilter |
| `WaveRadarMap` menembak 60 dok per muat | 1 request (`wave-warning`) |
| Kartu pasut kosong ("belum tersedia") | hidup: pasut per jam ada di semua pelabuhan (10 sampel 24/24) |

## 6. Risiko

- **`dataweb` adalah bucket statis.** 404 berbadan XML, tanpa CORS, `max-age=60`.
  Kalau BMKG mengubah struktur lagi, tidak ada pemberitahuan — sama seperti kejadian 1 Des.
- **Kode wilayah tidak stabil antar-basis.** Apa pun yang menyimpan kode (`F.09`)
  harus dipetakan ulang; jangan pernah menaruh kode maritim di kunci permanen.
- **`daily_forecasts` rob hanya muncul saat ada potensi rob.** Hari ini 2 provinsi;
  hari lain bisa kosong — halaman menyembunyikan bloknya, bukan mengarang.
- **`forecast_day2-4` hanya 17 titik.** UI yang menghitung "H+4 penuh" akan menampilkan
  satu titik tengah malam.
- **Peta hanya mewarnai wilayah berperingatan.** Bisa terbaca sebagai "tidak ada data
  gelombang" padahal artinya "tidak ada peringatan" — sudah ditulis di catatan widget.
