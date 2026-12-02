# Operasional — deploy staging, trace, dan log

Satu tempat untuk hal-hal yang dibutuhkan saat menjalankan layanan: cara men-deploy, dan cara melihat apa yang terjadi setelah jalan.

## Deploy staging


Tujuan: server staging **tidak** menyimpan kode. Image diambil dari registry,
config hanya beberapa file kecil.

Semua alamat dan kredensial di bawah ditulis sebagai `<...>`. Nilai aslinya
diminta ke team lead atau dibaca dari `.env` di server. **Jangan** menyalin IP
atau password ke dokumen, tiket, atau chat.

### Berkas di server (satu directory, mis. `/opt/service-isdp`)

```
/opt/service-isdp/
  docker-compose.yml     <- dari repo, tidak perlu diubah
  loki-config.yaml       <- dari repo
  .env                   <- dibuat manual, JANGAN commit
```

Semua perintah dijalankan **dari directory itu**, karena path
`./loki-config.yaml` relatif terhadap `docker-compose.yml`.

### 1. Prasyarat

```
docker compose version
docker login <REGISTRY_HOST>                     # kalau registry private
curl -s -o /dev/null -w '%{http_code}\n' <ZIPKIN_URL>/api/v2/services
```

`docker login` hanya perlu sekali per server.

### 2. Isi .env

Yang wajib disesuaikan (nilai dari team lead):

```
OBS_ENV=staging
OBS_SERVICE=service-isdp
ZIPKIN_URL=
KEYCLOAK_REALM_URL=
KEYCLOAK_CLIENT_ID=
KEYCLOAK_CLIENT_SECRET=

# Layanan BE (MOCOMM): daftar kota + tempat sekitar.
BACKOFFICE_URL=
```

Foto venue tidak butuh env: BE mengirim `images[].url` sebagai URL absolut
(`https://assets.<host>/bmkg/venues/...`), jadi kita tidak menyusun base sendiri
dan tidak ada host gambar yang perlu diganti di sini.

`LOKI_URL` **tidak perlu** diisi: `docker-compose.yml` memaksa
`http://loki:3100` untuk service `app`. Ini disengaja supaya `.env` yang tersalin
dari mesin lain (mis. berisi `127.0.0.1`) tidak membuat log hilang tanpa error.

### 3. Jalankan

```
docker compose pull          # ambil image terbaru dari registry
docker compose up -d         # app + loki (container_name: service-isdp)
docker compose ps            # dua-duanya harus running
```

Loki butuh 30-45 detik sampai `/ready` menjadi `200`; `503` di awal itu normal.

### 4. Verifikasi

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

### 5. Grafana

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

### 6. Update versi

```
# di lokal
./docker.sh

# di server
docker compose pull && docker compose up -d
```

Tidak ada `git pull`. Kalau server punya satu script deploy (mis.
`~/deploy/fe-public.sh`), script itu bisa dibuat memanggil dua perintah di atas.

### 7. Build dari source (opsional, untuk debugging)

```
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

### 8. Kalau ada masalah

| Gejala | Cek |
|---|---|
| `pull` denied | `docker login <REGISTRY_HOST>` |
| port 4021 sudah dipakai | `ss -lptn 'sport = :4021'` - hentikan container/proses lama |
| `/ready` 503 > 2 menit | `docker compose logs loki` |
| app hidup, Loki kosong | `docker compose exec app env \| grep LOKI` harus `http://loki:3100` |
| Grafana health gagal | port 3100 tidak terbuka untuk IP Grafana |
| Zipkin kosong | host tidak bisa keluar ke `<ZIPKIN_URL>` |

### 9. Membongkar

```
docker compose down          # stop, data log tetap
docker compose down -v       # stop + hapus volume log
```


## Observability — trace & log


Kode: `lib/observability.js` (tanpa dependensi). Semua nilai rahasia dan alamat
infrastruktur ada di `.env` / `.env.example` (dengan nilai kosong), **tidak** di
dokumen ini.

### Env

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

### Yang dikirim aplikasi

| Ke | Apa | Kapan |
|---|---|---|
| Zipkin | span `SERVER` per request API + span `CLIENT` `upstream.bmkg` | setiap request, dikirim per batch 1 detik |
| Loki | satu baris JSON per request: `ts, level, msg, app, env, traceId, path, status, ms` | setiap request, batch 2 detik |
| stdout | baris JSON yang sama | selalu (untuk `docker logs` / Promtail) |

Respons API membawa header `X-Trace-Id`; nilainya sama dengan `traceId` di log dan
di Zipkin. Ini yang menghubungkan log <-> trace.

### Menjalankan Loki

```
docker run -d --name loki -p 3100:3100 grafana/loki:3.1.0 \
  -config.file=/etc/loki/local-config.yaml
```

Atau lewat compose (lihat `docker-compose.yml`, service `loki`). App memakai
`LOKI_URL=http://loki:3100` bila satu network dengan Loki.

### Menyambungkan Grafana ke Loki kita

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

### Query LogQL yang berguna

```
{app="service-isdp"}                                    # semua log
{app="service-isdp", env="staging"}                     # hanya staging
{app="service-isdp"} | json | path="/api/embed-token"   # satu endpoint
{app="service-isdp"} | json | status >= 400             # yang gagal
{app="service-isdp"} | json | ms > 100                  # yang lambat
{app="service-isdp"} | json | traceId="<id>"            # satu request
sum(count_over_time({app="service-isdp"}[1m]))          # request per menit
```

### Dari log ke trace

1. Ambil `traceId` dari satu baris log.
2. Buka `<ZIPKIN_URL>/zipkin/traces/<traceId>`.
3. Span `SERVER` = request masuk; span `CLIENT upstream.bmkg` = panggilan ke BMKG.
   Selisih durasinya menunjukkan di mana waktu habis.

Bisa juga dibuat bisa diklik: tambahkan *derived field* pada datasource Loki di
Grafana, `traceId` -> `<ZIPKIN_URL>/zipkin/traces/${__value.raw}`.

### Catatan keamanan

- Loki tanpa auth: siapa pun yang bisa menjangkau port 3100 dapat menulis dan
  membaca log. Batasi ke jaringan internal atau tambahkan auth.
- Kredensial hanya di `.env` (gitignored) atau `--env-file` saat deploy.
  Jangan di `Dockerfile`, jangan di dokumen.
