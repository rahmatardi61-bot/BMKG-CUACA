# BMKG Cuaca — halaman publik, dashboard demo, dan API gateway

Redesign web BMKG: halaman publik bervue, dashboard demo, **API gateway `/api/*`** yang
membungkus API BMKG jadi satu kontrak, dan **25 widget** yang bisa disematkan di web mitra.

Stack: **Vue 3 (`<script setup>`) + TypeScript + Vite + Tailwind + Leaflet**.
Lapisan `api/` memakai gaya Vercel (`export default { fetch }`, `runtime: 'nodejs'`),
di produksi dijalankan `server.mjs` (sajikan `dist/` + `api/`).

> Riwayat & alasan keputusan ada di **[`docs/README.md`](docs/README.md)** (index dokumentasi).
> Jangan mulai dari kode tanpa membaca `docs/api-contract.md` dan `docs/widget-embed.md`.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:5173 — API ikut jalan lewat plugin Vite
npm run build    # vue-tsc + tsc + vite build (wajib lolos sebelum commit)
```

`npm run dev` menyalakan frontend **dan** `api/` sekaligus, jadi tidak perlu dua terminal.
Env: `cp .env.example .env` lalu isi — tanpa itu endpoint `/api/*` menjawab 401.

Semua halaman **di-gate login** kecuali `/embed.html` (kalau di-gate, iframe di web mitra
akan menampilkan halaman login). Routing ditulis di `src/main.ts` — tanpa vue-router.

## Halaman

| Route | Isi | Auth |
|---|---|---|
| `/` | dashboard demo — semua kartu, sumber data live | **login** |
| `/widgets` | dokumentasi widget + kode sematkan + preview | **login** |
| `/penerbangan` | cuaca penerbangan: 22 bandara (METAR/TAF/SIGMET) — juga tab "Penerbangan" di menu header | **login** |
| `/maritim` | cuaca maritim: 379 perairan, 680 pelabuhan, pasut, peringatan gelombang — juga tab "Maritim" di menu header | **login** |
| `/api-docs` | dokumentasi API gateway (25 endpoint) | **login** |
| `/v3/api-docs` | OpenAPI 3.0.3 (JSON) untuk Swagger/Postman/generator | publik |
| `/ai/`, `/ai-docs.md` | manifest widget + dokumen untuk konsumen AI | publik |
| `/embed.html` | halaman embed (`?widget=&city=&theme=&token=`) — **satu-satunya yang tanpa login** | publik (butuh token) |
| `/compare` | perbandingan desain lama vs baru | login |

## API

Satu gerbang token (Keycloak realm `bmkg-partner`, model **A**) untuk dashboard, widget,
dan mitra. **Tanpa versi di URL** — karena itu nama/arti field tidak boleh berubah, hanya
boleh ditambah, dan setiap perubahan dicatat di `docs/api-contract.md` bagian *Riwayat*.

```bash
# katalog endpoint (tanpa auth)
curl -s localhost:5173/api | jq '.endpoints[].path'

# satu endpoint
TOKEN=$(curl -s localhost:5173/api/embed-token | jq -r .token)
curl -H "Authorization: Bearer $TOKEN" "localhost:5173/api/weather/forecast?lat=-6.2&lon=106.8"
```

Aturan yang mengikat (detail: `docs/api-contract.md`):

- tidak ada data contoh di lapisan ini — BMKG gagal ⇒ `502 UPSTREAM_ERROR`, bukan angka karangan
- error selalu `{ error, code, reason }`; pakai `code`
- `precipitation` = **intensitas** hujan 0–100, **bukan** peluang
- `feelLike` & `uvIndex` ada di dalam objek `derived` — **bukan** data BMKG

## Struktur

```
api/          satu file per endpoint (defineEndpoint di lib/endpoint.js)
  weather/ geo/ marine/ marine-weather/ aviation/ regions/ venues/  …  + index.js (katalog) + v3/api-docs.js
lib/          normalize.js (bentuk respons) · http.js (gerbang & error) ·
              upstream.js (header BMKG, marine, aviation) · jwt.js · openapi.js ·
              observability.js · marine.js · metar.js · taf.js · sigmet.js ·
              aviation-derive.js · aviation-stations.js
src/          Vue: pages/ components/ embed/ services/bmkg/ (client gateway)
  embed/      EmbedApp.vue — 25 widget, dipilih lewat ?widget=
public/       embed.js, bmkg-embed.js (loader), ai/ (manifest), ai-docs.md
docs/         knowledge base — mulai dari docs/README.md
```

## Cabang

- **`master` dibekukan** — dilarang push/merge, dijaga `.githooks/pre-push`.
  Aktifkan hook: `git config core.hooksPath .githooks`.
- Kerja di branch fitur. Jangan push tanpa diminta.

## Repo serumpun

| Repo | Peran |
|---|---|
| `bmkg_cuaca` (ini) | halaman publik + dashboard + gateway `/api/*` |
| `bmkg-service-isdp` | **unit deploy** Service ISDP; menerima salinan `api/`, `lib/`, widget, `docs/` |
| `bmkg-backoffice` | backoffice BE (sumber `/api/regions/highlights`, `/api/venues/nearby`) |
| `bmkg-embed-examples` | 4 repo contoh embed mandiri (vanilla/Vue/React/Angular) |

Deploy: `docs/staging-deploy.md` · log & trace: `docs/observability.md`.
