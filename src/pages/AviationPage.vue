<script setup lang="ts">
// Halaman Penerbangan — daftar seluruh bandara di layanan kita, dari
// GET /api/aviation/summary (1 permintaan untuk 22 bandara), lalu detail per
// bandara dari /api/aviation/metar + /api/aviation/taf saat baris dibuka.
//
// Semua angka berasal dari laporan BMKG. Yang dihitung di sini hanya
// pengelompokan & kalimat (lib/aviation-derive.js), bukan nilai cuaca.
import { computed, onMounted, ref } from 'vue';
import { AlertTriangle, ChevronDown, Plane, Radio, RefreshCw } from 'lucide-vue-next';
import { api } from '../services/bmkg/api';
import type { ApiAviationMetar, ApiAviationSigmet, ApiAviationTaf } from '../types/api';
import { deriveAviation, describeTaf, timeWib, timeWibDay } from '../../lib/aviation-derive.js';

type Row = Awaited<ReturnType<typeof api.aviationSummary>>['stations'][number];

const summary = ref<{ stations: Row[]; checkedAt: string; withData: number } | null>(null);
const sigmet = ref<ApiAviationSigmet | null>(null);
const error = ref('');
const loading = ref(true);

// Detail per bandara: hanya diambil saat barisnya dibuka.
const openIcao = ref<string | null>(null);
const detail = ref<Record<string, { metar: ApiAviationMetar | null; taf: ApiAviationTaf | null; loading: boolean }>>({});

const CATEGORY_CLASS: Record<string, string> = {
  VFR: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
  MVFR: 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10',
  IFR: 'border-orange-500/40 text-orange-600 dark:text-orange-400 bg-orange-500/10',
  LIFR: 'border-red-500/40 text-red-600 dark:text-red-400 bg-red-500/10',
};

const counts = computed(() => {
  const out: Record<string, number> = { VFR: 0, MVFR: 0, IFR: 0, LIFR: 0, '-': 0 };
  for (const s of summary.value?.stations ?? []) out[s.category ?? '-'] = (out[s.category ?? '-'] ?? 0) + 1;
  return out;
});

const nf = new Intl.NumberFormat('id-ID');
const visText = (m: number | null) => (m == null ? '–' : `${nf.format(m)} m`);
const windText = (kt: number | null) => (kt == null ? '–' : kt === 0 ? 'tenang' : `${kt} kt`);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [s, sg] = await Promise.all([api.aviationSummary(), api.aviationSigmet()]);
    summary.value = { stations: s.stations, checkedAt: s.checkedAt, withData: s.withData };
    sigmet.value = sg;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat data penerbangan';
  } finally {
    loading.value = false;
  }
}

async function toggle(icao: string) {
  if (openIcao.value === icao) { openIcao.value = null; return; }
  openIcao.value = icao;
  if (detail.value[icao]) return;
  detail.value[icao] = { metar: null, taf: null, loading: true };
  try {
    const [m, t] = await Promise.all([
      api.aviationMetar({ icao }).catch(() => null),
      api.aviationTaf({ icao }).catch(() => null),
    ]);
    detail.value[icao] = { metar: m, taf: t, loading: false };
  } catch {
    detail.value[icao] = { metar: null, taf: null, loading: false };
  }
}

const derived = (icao: string) => {
  const m = detail.value[icao]?.metar?.metar;
  return m ? deriveAviation(m as never) : null;
};
const tafLines = (icao: string) => describeTaf((detail.value[icao]?.taf?.taf ?? null) as never);

onMounted(load);
</script>

<template>
  <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-8 flex-grow" v-api-marker:aviation-page>
    <!-- Judul + ringkasan -->
    <div class="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div>
        <h1 class="text-lg font-black tracking-tight text-slate-800 dark:text-white">Cuaca Penerbangan</h1>
        <p class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          METAR &amp; TAF resmi BMKG (web-aviation.bmkg.go.id) untuk
          {{ summary?.stations.length ?? 0 }} bandara
          <template v-if="summary?.checkedAt"> · diperiksa {{ timeWib(summary.checkedAt.slice(0, 19).replace('T', ' ')) }}</template>
        </p>
      </div>
      <button
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:border-indigo-500/40 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
        @click="load"
      >
        <RefreshCw class="w-3 h-3" :class="loading ? 'animate-spin' : ''" />
        Muat ulang
      </button>
    </div>

    <!-- Kategori ringkas -->
    <div v-if="summary" class="flex flex-wrap items-center gap-2 mb-4">
      <span
        v-for="key in ['VFR', 'MVFR', 'IFR', 'LIFR']"
        :key="key"
        class="px-2.5 py-1 rounded-full border text-[10px] font-black tracking-wider"
        :class="CATEGORY_CLASS[key]"
      >{{ key }} {{ counts[key] }}</span>
      <span v-if="counts['-']" class="px-2.5 py-1 rounded-full border border-slate-300/50 dark:border-brand-navy-800 text-[10px] font-black tracking-wider text-slate-500">
        TANPA LAPORAN {{ counts['-'] }}
      </span>
    </div>

    <!-- SIGMET aktif -->
    <div
      v-if="sigmet?.count"
      class="mb-4 rounded-[4px] border border-red-500/30 bg-red-500/8 px-3 py-2.5"
    >
      <div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400">
        <Radio class="w-3.5 h-3.5 shrink-0" />
        {{ sigmet.count }} SIGMET aktif — FIR {{ sigmet.fir.join(' & ') }}
      </div>
      <ul class="mt-1 space-y-0.5">
        <li
          v-for="b in sigmet.bulletins"
          :key="`${b.fir}-${b.sequence}`"
          class="text-[10px] font-semibold text-slate-600 dark:text-slate-300"
        >{{ b.fir }} #{{ b.sequence }} — {{ b.phenomenon }}<template v-if="b.levels.length"> ({{ b.levels.join(' – ') }})</template> · berlaku sampai {{ timeWib(b.validUntil) }}</li>
      </ul>
    </div>

    <!-- Galat -->
    <div v-if="error" class="rounded-[4px] border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
      {{ error }}
    </div>

    <!-- Memuat -->
    <div v-else-if="loading && !summary" class="py-16 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
      Memuat METAR seluruh bandara…
    </div>

    <!-- Daftar bandara -->
    <div v-else-if="summary" class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 overflow-hidden">
      <div class="hidden md:grid grid-cols-[1fr_repeat(5,auto)] gap-3 px-3 py-2 bg-slate-100/60 dark:bg-brand-navy-900/40 text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <span>Bandara</span><span>Kategori</span><span>Visibilitas</span><span>Angin</span><span>Cuaca</span><span>Diamati</span>
      </div>

      <div
        v-for="s in summary.stations"
        :key="s.icao"
        class="border-t border-slate-200/50 dark:border-brand-navy-800/60 first:border-t-0"
      >
        <button
          class="w-full text-left px-3 py-2.5 grid grid-cols-2 md:grid-cols-[1fr_repeat(5,auto)] gap-x-3 gap-y-1 items-center hover:bg-slate-50 dark:hover:bg-brand-navy-900/40 transition-colors cursor-pointer"
          @click="toggle(s.icao)"
        >
          <span class="col-span-2 md:col-span-1 flex items-center gap-2 min-w-0">
            <ChevronDown class="w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform" :class="openIcao === s.icao ? 'rotate-180' : ''" />
            <span class="font-black text-[11px] text-slate-800 dark:text-white shrink-0">{{ s.icao }}</span>
            <span class="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">{{ s.name }}</span>
            <span class="text-[10px] text-slate-400 dark:text-slate-500 truncate">{{ s.city }}</span>
            <span v-if="s.speciAt" class="ml-auto shrink-0 px-1.5 py-0.5 rounded-full bg-red-500/15 border border-red-500/40 text-[8px] font-black text-red-600 dark:text-red-400">SPECI</span>
          </span>
          <span
            class="w-fit px-2 py-0.5 rounded-full border text-[9px] font-black tracking-wider"
            :class="s.category ? CATEGORY_CLASS[s.category] : 'border-slate-300/50 dark:border-brand-navy-800 text-slate-400'"
          >{{ s.category ?? '—' }}</span>
          <span class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{{ visText(s.visibilityM) }}</span>
          <span class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{{ windText(s.windKt) }}</span>
          <span class="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{{ s.weather.length ? s.weather.join(' ') : '—' }}</span>
          <span class="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{{ timeWib(s.observedAt) ?? '—' }}</span>
        </button>

        <!-- Detail saat baris dibuka -->
        <div v-if="openIcao === s.icao" class="px-3 pb-3 pt-1 bg-slate-50/70 dark:bg-brand-navy-900/30">
          <div v-if="detail[s.icao]?.loading" class="text-[10px] font-semibold text-slate-500 dark:text-slate-400 py-2">
            Mengambil laporan {{ s.icao }}…
          </div>
          <template v-else>
            <div v-if="derived(s.icao)" class="grid grid-cols-2 md:grid-cols-3 gap-2 mb-2">
              <div
                v-for="p in derived(s.icao)!.parameters"
                :key="p.label"
                class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white/70 dark:bg-brand-navy-950/40 px-2.5 py-1.5"
              >
                <div class="text-[8px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">{{ p.label }}</div>
                <div class="text-[11px] font-black text-slate-800 dark:text-white">{{ p.value }}</div>
              </div>
            </div>

            <div v-if="detail[s.icao]?.metar?.metar" class="text-[10px] font-mono text-slate-600 dark:text-slate-300 break-all mb-1.5">
              {{ detail[s.icao]!.metar!.metar!.raw }}
            </div>

            <div v-if="tafLines(s.icao).length" class="space-y-1">
              <div class="text-[9px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Prakiraan (TAF) sampai {{ timeWibDay(detail[s.icao]?.taf?.validUntil ?? null) }}
              </div>
              <div
                v-for="(line, i) in tafLines(s.icao)"
                :key="i"
                class="flex items-start gap-1.5 text-[10px] font-semibold leading-snug"
                :class="line.status === 'danger' ? 'text-red-600 dark:text-red-400' : line.status === 'warning' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-300'"
              >
                <AlertTriangle v-if="line.status !== 'info'" class="w-3 h-3 shrink-0 mt-0.5" />
                <span>{{ line.text }}</span>
              </div>
            </div>
            <div v-else-if="detail[s.icao] && !detail[s.icao]!.taf?.taf" class="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              TAF tidak tersedia untuk bandara ini.
            </div>

            <div v-if="detail[s.icao]?.metar?.speci" class="mt-1.5 text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400">
              SPECI {{ timeWib(detail[s.icao]!.metar!.speci!.observedAt) }} — {{ detail[s.icao]!.metar!.speci!.metar?.raw }}
            </div>
          </template>
        </div>
      </div>
    </div>

    <p class="mt-3 text-[10px] font-semibold text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
      <Plane class="w-3 h-3 shrink-0" />
      Kategori VFR/MVFR/IFR/LIFR dihitung dari visibilitas &amp; ceiling dengan ambang ICAO/FAA (bukan kategori resmi BMKG).
    </p>
  </main>
</template>
