# Dokumen Pengajuan Pengembangan — BMKG

Folder ini berisi **dokumen untuk diserahkan ke BMKG** sebagai kelengkapan pengajuan
pengembangan. Isinya sengaja dipisahkan dari `docs/` (yang merupakan catatan kerja
internal: rencana, TODO, temuan upstream mati, status mock).

Aturan folder ini:

- **Hanya markdown** (`.md`) dan gambar (`.png`/`.jpg` di `gambar/`). Tidak ada kode, tidak
  ada file xlsx.
- **Tidak ada nilai rahasia.** Variabel konfigurasi ditulis sebagai *nama* dengan nilai
  contoh yang disamarkan (`<TOKEN>`, `<ISI_DI_SINI>`). Nilai sebenarnya hanya ada di
  server.
- **Tidak ada catatan internal.** Yang belum tersedia ditulis sebagai *batasan yang
  diketahui* beserta sebabnya — bukan sebagai TODO.

## Daftar keluaran yang menjadi lingkup folder ini

Diambil dari daftar requirement pengajuan (10 butir). Folder ini **hanya** memuat
butir **4–7**; butir lainnya dikelola terpisah.

| No | Keluaran (sesuai daftar resmi) | Dokumen di folder ini |
|---|---|---|
| 1 | Frontend reusable module dan/atau backend reusable module sesuai komponen prioritas | — (di luar lingkup) |
| 2 | Source code | — (di luar lingkup) |
| 3 | Package/build artifact sesuai kebutuhan teknologi | — (di luar lingkup) |
| **4** | **Konfigurasi, parameter, interface, dan dependency** | [`04-konfigurasi-parameter-interface-dependency.md`](04-konfigurasi-parameter-interface-dependency.md) |
| **5** | **Dokumentasi teknis dan panduan instalasi/integrasi** | [`05-dokumentasi-teknis-instalasi-integrasi.md`](05-dokumentasi-teknis-instalasi-integrasi.md) |
| **6** | **Contoh penggunaan** | [`06-contoh-penggunaan.md`](06-contoh-penggunaan.md) |
| **7** | **Hasil pengujian dan perbaikan** | [`07-hasil-pengujian-dan-perbaikan.md`](07-hasil-pengujian-dan-perbaikan.md) |
| 8 | Bukti demonstrasi penggunaan kembali | — (di luar lingkup) |
| 9 | Dokumentasi serah terima teknis | — (di luar lingkup) |
| 10 | Bukti pelaksanaan transfer pengetahuan | — (di luar lingkup) |

Nomor file mengikuti nomor keluaran resmi, supaya mudah dicocokkan saat diperiksa.

## Ringkas isi tiap dokumen

| Dokumen | Menjawab |
|---|---|
| **04** | Variabel konfigurasi apa saja yang ada dan mana yang wajib; endpoint apa saja yang tersedia beserta parameternya; bentuk antarmuka (respons & error); pustaka yang dipakai |
| **05** | Bagaimana sistem disusun; cara memasang dari nol; cara menjalankan di server; cara mengintegrasikan widget dan API dari aplikasi lain |
| **06** | Contoh permintaan dan respons nyata per kategori layanan; contoh pemasangan widget; contoh pemakaian dari server |
| **07** | Apa yang diuji dan hasilnya; apa yang ditemukan lalu diperbaiki; apa yang belum diuji |

## Keadaan dokumen

| Dokumen | Keadaan |
|---|---|
| 04 | Lengkap |
| 05 | Lengkap |
| 06 | Lengkap |
| 07 | Lengkap — angka hasil uji dapat diperiksa ulang dengan menjalankan `node lib/*.check.js` |
