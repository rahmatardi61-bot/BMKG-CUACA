# Observability: Zipkin (trace) + Loki/Grafana (log)

Kode: `lib/observability.js` (tanpa dependensi). Semua nilai rahasia dan alamat
infrastruktur ada di `.env` / `.env.example` (dengan nilai kosong), **tidak** di
dokumen ini.

## Env

```
ZIPKIN_URL=            # endpoint span (diisi di .env, sesuai environment)
ZIPKIN_USER=
ZIPKIN_PASS=
LOKI_URL=              # endpoint Loki (compose memaksa http://loki:3100)
LOKI_USER=
LOKI_PASS=
OBS_SERVICE=service-isdp # nama di Zipkin & label Loki
OBS_ENV=staging
```

Cara mendapatkan nilai-nilai itu: minta ke team lead / lihat `.env` server.
Jangan pernah menaruhnya di dokumen, tiket, chat, atau commit.

## Yang dikirim aplikasi

| Ke | Apa | Kapan |
|---|---|---|
| Zipkin | span `SERVER` per request API + span `CLIENT` `upstream.bmkg` | setiap request, dikirim per batch 1 detik |
| Loki | satu baris JSON per request: `ts, level, msg, app, env, traceId, path, status, ms` | setiap request, batch 2 detik |
| stdout | baris JSON yang sama | selalu (untuk `docker logs` / Promtail) |

Respons API membawa header `X-Trace-Id`; nilainya sama dengan `traceId` di log dan
di Zipkin. Ini yang menghubungkan log <-> trace.

## Menjalankan Loki

```
docker run -d --name loki -p 3100:3100 grafana/loki:3.1.0 \
  -config.file=/etc/loki/local-config.yaml
```

Atau lewat compose (lihat `docker-compose.yml`, service `loki`). App memakai
`LOKI_URL=http://loki:3100` bila satu network dengan Loki.

## Menyambungkan Grafana ke Loki kita

Butuh kredensial admin Grafana (dari team lead, jangan ditulis di repo).

```
# daftarkan datasource (ganti <GRAFANA_URL> dan <LOKI_URL>)
curl -u <user>:<pass> -H 'Content-Type: application/json' -X POST \
  --data '{"name":"Loki ISDP staging","type":"loki","access":"proxy","url":"<LOKI_URL>","jsonData":{}}' \
  <GRAFANA_URL>/api/datasources

# uji dari sisi Grafana (bukan dari host aplikasi)
curl -u <user>:<pass> <GRAFANA_URL>/api/datasources/uid/<uid>/health
```

Balasan `{"message":"Data source successfully connected.","status":"OK"}` berarti
Grafana bisa membaca Loki. Kalau gagal, hampir selalu masalah firewall/routing:
port Loki tidak terbuka untuk IP Grafana.

Hapus datasource yang tidak dipakai:

```
curl -u <user>:<pass> -X DELETE <GRAFANA_URL>/api/datasources/uid/<uid>
```

## Query LogQL yang berguna

```
{app="service-isdp"}                                    # semua log
{app="service-isdp", env="staging"}                     # hanya staging
{app="service-isdp"} | json | path="/api/embed-token"   # satu endpoint
{app="service-isdp"} | json | status >= 400             # yang gagal
{app="service-isdp"} | json | ms > 100                  # yang lambat
{app="service-isdp"} | json | traceId="<id>"            # satu request
sum(count_over_time({app="service-isdp"}[1m]))          # request per menit
```

## Dari log ke trace

1. Ambil `traceId` dari satu baris log.
2. Buka `<ZIPKIN_URL>/zipkin/traces/<traceId>`.
3. Span `SERVER` = request masuk; span `CLIENT upstream.bmkg` = panggilan ke BMKG.
   Selisih durasinya menunjukkan di mana waktu habis.

Bisa juga dibuat bisa diklik: tambahkan *derived field* pada datasource Loki di
Grafana, `traceId` -> `<ZIPKIN_URL>/zipkin/traces/${__value.raw}`.

## Catatan keamanan

- Loki tanpa auth: siapa pun yang bisa menjangkau port 3100 dapat menulis dan
  membaca log. Batasi ke jaringan internal atau tambahkan auth.
- Kredensial hanya di `.env` (gitignored) atau `--env-file` saat deploy.
  Jangan di `Dockerfile`, jangan di dokumen.
