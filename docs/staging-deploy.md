# Staging: app dari registry + Loki (tanpa clone repo)

Tujuan: server staging **tidak** menyimpan kode. Image diambil dari registry,
config hanya 2 file kecil.

## Berkas di server (satu directory, mis. `/opt/bmkg-cuaca`)

```
/opt/bmkg-cuaca/
  docker-compose.yml     <- dari repo, tidak perlu diubah
  loki-config.yaml       <- dari repo
  .env                   <- dibuat manual, JANGAN commit
```

Semua perintah dijalankan **dari directory itu**, karena path
`./loki-config.yaml` relatif terhadap `docker-compose.yml`.

## 1. Prasyarat

```
docker compose version
docker login registry-dev.rumahaplikasi.com:5000        # kalau registry private
curl -s -o /dev/null -w '%{http_code}\n' http://172.11.12.124:9411/api/v2/services
```

`docker login` hanya perlu sekali per server.

## 2. Database .env

Minimal berisi kunci yang dipakai runtime. Yang wajib disesuaikan:

```
OBS_ENV=staging
OBS_SERVICE=bmkg-cuaca
KEYCLOAK_REALM_URL=...
KEYCLOAK_CLIENT_ID=...
KEYCLOAK_CLIENT_SECRET=...
```

`LOKI_URL` **tidak perlu** diisi - `docker-compose.yml` memaksa `http://loki:3100`.
Kalau `.env` disalin dari lokal, pastikan tidak ada spasi di sekitar `=`.

## 3. Jalankan

```
docker compose pull          # ambil image terbaru dari registry
docker compose up -d         # app + loki
docker compose ps            # dua-duanya harus running
```

Loki butuh 30-45 detik sampai `/ready` menjadi `200`; `503` di awal itu normal.

## 4. Verifikasi

```
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:4021/v3/api-docs
curl -sD - -o /dev/null http://localhost:4021/v3/api-docs | grep -i x-trace-id
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3100/ready
curl -sG --data-urlencode 'query={app="bmkg-cuaca"}' \
  http://localhost:3100/loki/api/v1/query_range | head -c 200
curl -s -u admin:*** http://172.11.12.124:9411/api/v2/services
```

Harapan: `200`, ada `X-Trace-Id`, `200`, ada baris log JSON, dan `bmkg-cuaca`
muncul di daftar service Zipkin.

## 5. Grafana

Datasource baru khusus staging (jangan menimpa yang lain):

```
curl -u admin:*** -H 'Content-Type: application/json' -X POST \
  --data '{"name":"Loki ISDP staging","type":"loki","access":"proxy","url":"http://<IP-STAGING>:3100"}' \
  http://172.11.12.124:3000/api/datasources

curl -u admin:*** http://172.11.12.124:3000/api/datasources/uid/<uid>/health
```

Query di Explore:

```
{app="bmkg-cuaca", env="staging"}
{app="bmkg-cuaca"} |= "error"
```

## 6. Update versi

```
# di lokal
./docker.sh
# di server
docker compose pull && docker compose up -d
```

Tidak ada `git pull`.

## 7. Build dari source (opsional, untuk debugging)

```
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

## 8. Kalau ada masalah

| Gejala | Cek |
|---|---|
| `pull` denied | `docker login` ke registry |
| `/ready` 503 > 2 menit | `docker compose logs loki` |
| app hidup, Loki kosong | `docker compose exec app env \| grep LOKI` harus `http://loki:3100` |
| Grafana health gagal | port 3100 tidak terbuka ke IP Grafana |
| Zipkin kosong | server tidak bisa keluar ke 9411 atau `ZIPKIN_URL` salah |

## 9. Membongkar

```
docker compose down          # stop, data log tetap
docker compose down -v       # stop + hapus volume log
```
