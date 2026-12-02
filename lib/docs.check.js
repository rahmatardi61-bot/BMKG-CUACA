// Penjaga: tiga tempat yang mendokumentasikan endpoint harus menyebut daftar
// yang sama — katalog mesin (GET /api), spesifikasi /v3/api-docs, dan halaman
// /api-docs. Jalankan: node lib/docs.check.js
//
// Kenapa perlu: 2 Des 2026 empat endpoint /api/aviation/* sudah ada di katalog
// dan di aplikasi, tapi belum masuk openapi.js maupun apiDocs.data.ts — tidak
// ada yang gagal, jadi tidak ada yang sadar. Pemeriksaan ini yang menyadarkan.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import catalog from '../api/index.js';
import { buildOpenApi } from './openapi.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const res = await catalog.fetch(new Request('http://localhost/api'));
const catalogPaths = (await res.json()).endpoints.map((e) => e.path).sort();

// '/api' = katalog itu sendiri, bukan endpoint data
const specPaths = Object.keys(buildOpenApi('http://localhost').paths)
  .filter((p) => p !== '/api').sort();

const pageSrc = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'apiDocs.data.ts'), 'utf8');
const pagePaths = [...pageSrc.matchAll(/path: '(\/api[^']+)'/g)].map((m) => m[1]).sort();

const diff = (a, b) => a.filter((p) => !b.includes(p));

assert.deepEqual(diff(catalogPaths, specPaths), [], 'endpoint ada di katalog tapi tidak di /v3/api-docs');
assert.deepEqual(diff(specPaths, catalogPaths), [], 'endpoint ada di /v3/api-docs tapi tidak di katalog');
assert.deepEqual(diff(catalogPaths, pagePaths), [], 'endpoint ada di katalog tapi tidak di halaman /api-docs');
assert.deepEqual(diff(pagePaths, catalogPaths), [], 'endpoint ada di halaman /api-docs tapi tidak di katalog');

// $ref yang menggantung bikin Swagger menampilkan skema kosong tanpa error
const spec = buildOpenApi('http://localhost');
const names = new Set(Object.keys(spec.components.schemas));
const dangling = new Set();
JSON.stringify(spec, (_, v) => {
  if (v && v.$ref && !names.has(v.$ref.split('/').pop())) dangling.add(v.$ref);
  return v;
});
assert.deepEqual([...dangling], [], 'schema $ref menunjuk nama yang tidak ada');

console.log(`ok — ${catalogPaths.length} endpoint, ${names.size} schema, tiga sumber dokumen cocok`);
