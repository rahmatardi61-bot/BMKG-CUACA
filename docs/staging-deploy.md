# Staging: app dari registry + Loki (tanpa clone repo)

Tujuan: server staging **tidak** menyimpan kode. Image diambil dari registry,
config hanya beberapa file kecil.

Semua alamat dan kredensial di bawah ditulis sebagai `<...>`. Nilai aslinya
diminta ke team lead atau dibaca dari `.env` di server. **Jangan** menyalin IP
atau password ke dokumen, tiket, atau chat.

## Berkas di server (satu directory, mis. `/opt/service-isdp`)

```
/opt/service-isdp/
  docker-compose.yml     <- dari repo, tidak perlu diubah
  loki-config.yaml       <- dari repo
  .env                   <- dibuat manual, JANGAN commit
```

Semua perintah dijalankan **dari directory itu**, karena path
`./loki-config.yaml` relatif terhadap `docker-compose.yml`.

## 1. Prasyarat

```
docker compose version
docker login <REGISTRY_HOST>                     # kalau registry private
curl -s -o /dev/null -w '%{http_code}\n' <ZIPKIN_URL>/api/v2/services
```

`docker login` hanya perlu sekali per server.

## 2. Isi .env

Yang wajib disesuaikan (nilai dari team lead):

```
OBS_ENV=staging
OBS_SERVICE=service-isdp
ZIPKIN_URL=
KEYCLOAK_REALM_URL=
KEYCLOAK_CLIENT_ID=
KEYCLOAK_CLIENT_SECRET=

# Layanan BE (MOCOMM): tempat + foto venue.
# BACKOFFICE_IMAGE_BASE kosong = tanpa foto dari BE (kartu pakai aset lokal).
BACKOFFICE_URL=
BACKOFFICE_IMAGE_BASE=
```

`BACKOFFICE_IMAGE_BASE` di staging memakai host internal yang melayani
`/bmkg/venues/...` (nginx → volume gambar BE). Saat subdomain publik tersedia,
cukup ganti satu baris ini lalu `docker compose up -d` — tanpa build ulang.

`LOKI_URL` **tidak perlu** diisi: `docker-compose.yml` memaksa
`http://loki:3100` untuk service `app`. Ini disengaja supaya `.env` yang tersalin
dari mesin lain (mis. berisi `127.0.0.1`) tidak membuat log hilang tanpa error.

## 3. Jalankan

```
docker compose pull          # ambil image terbaru dari registry
docker compose up -d         # app + loki (container_name: service-isdp)
docker compose ps            # dua-duanya harus running
```

Loki butuh 30-45 detik sampai `/ready` menjadi `200`; `503` di awal itu normal.

## 4. Verifikasi

```
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:4021/v3/api-docs
curl -sD - -o /dev/null http://localhost:4021/v3/api-docs | grep -i x-trace-id
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3100/ready
curl -sG --data-urlencode 'query={app="service-isdp"}' \
  http://localhost:3100/loki/api/v1/query_range | head -c 200
curl -s -u <user>:<pass> <ZIPKIN_URL>/api/v2/services
```

Harapan: `200`, ada `X-Trace-Id`, `200`, ada baris log JSON, dan `service-isdp`
muncul di daftar service Zipkin.

## 5. Grafana

Datasource baru khusus staging (jangan menimpa milik tim lain):

```
curl -u <user>:<pass> -H 'Content-Type: application/json' -X POST \
  --data '{"name":"Loki ISDP staging","type":"loki","access":"proxy","url":"http://<IP-SERVER>:3100","jsonData":{}}' \
  <GRAFANA_URL>/api/datasources

curl -u <user>:<pass> <GRAFANA_URL>/api/datasources/uid/<uid>/health
```

`jsonData: {}` harus ada, dan pastikan JSON-nya satu baris utuh - nama yang
terpotong oleh baris baru membuat Grafana membalas `bad request data`.

Query di Explore:

```
{app="service-isdp", env="staging"}
{app="service-isdp"} |= "error"
```

## 6. Update versi

```
# di lokal
./docker.sh

# di server
docker compose pull && docker compose up -d
```

Tidak ada `git pull`. Kalau server punya satu script deploy (mis.
`~/deploy/fe-public.sh`), script itu bisa dibuat memanggil dua perintah di atas.

## 7. Build dari source (opsional, untuk debugging)

```
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

## 8. Kalau ada masalah

| Gejala | Cek |
|---|---|
| `pull` denied | `docker login <REGISTRY_HOST>` |
| port 4021 sudah dipakai | `ss -lptn 'sport = :4021'` - hentikan container/proses lama |
| `/ready` 503 > 2 menit | `docker compose logs loki` |
| app hidup, Loki kosong | `docker compose exec app env \| grep LOKI` harus `http://loki:3100` |
| Grafana health gagal | port 3100 tidak terbuka untuk IP Grafana |
| Zipkin kosong | host tidak bisa keluar ke `<ZIPKIN_URL>` |

## 9. Membongkar

```
docker compose down          # stop, data log tetap
docker compose down -v       # stop + hapus volume log
```
