<script setup lang="ts">
// ═══════════════════════════════════════════════════════════════════════════
// Halaman "Maritim" — data resmi dataweb.bmkg.go.id/maritim/fisp.
//
// Yang ditampilkan hanya yang benar-benar ada di API: prakiraan per jam satu
// wilayah perairan (gelombang, angin, arus, suhu), pelabuhan terdekat (pasut &
// jarak pandang), plus dua produk peringatan (gelombang tinggi & banjir rob).
// Tidak ada peta di sini — batas wilayah sudah ada di kartu dashboard.
// ═══════════════════════════════════════════════════════════════════════════
import { computed, onMounted, ref, watch } from 'vue';
import { AlertTriangle, Anchor, Compass, RefreshCw, Search, Waves } from 'lucide-vue-next';
import { api } from '../services/bmkg/api';
import { CITY_COORDS } from '../composables/useBmkgWeather';
import { deriveMarine, slotLabel, waveStatus, wibDateTime } from '../../lib/marine-derive.js';
import type { ApiMarineDoc, ApiMarineEntry, ApiMarineWarnings, ApiMarineSlot } from '../types/api';

const props = defineProps<{
  selectedCity?: string;
  userLat?: number | null;
  userLng?: number | null;
}>();

const loading = ref(true);
const error = ref('');
const region = ref<ApiMarineDoc | null>(null);
const port = ref<ApiMarineDoc | null>(null);
const portDistance = ref<number | null>(null);
const warnings = ref<ApiMarineWarnings | null>(null);

// Daftar untuk pemilih wilayah — 379 baris, dimuat sekali.
const regions = ref<ApiMarineEntry[]>([]);
const q = ref('');
const showList = ref(false);

// Daftar pelabuhan (680 baris). Dimuat saat panelnya dibuka saja.
const ports = ref<ApiMarineEntry[]>([]);
const portQ = ref('');
const showPorts = ref(false);
const portsLoading = ref(false);
/** pelabuhan pilihan (detail): pasut & jarak pandang per jam */
const pickedPort = ref<ApiMarineDoc | null>(null);

const derived = computed(() => deriveMarine(region.value));

const STATUS_CLASS: Record<string, string> = {
  aman: 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
  waspada: 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10',
  siaga: 'text-orange-600 dark:text-orange-400 border-orange-500/30 bg-orange-500/10',
  bahaya: 'text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10',
};

const filtered = computed(() => {
  const t = q.value.toLowerCase().trim();
  const rows = t ? regions.value.filter((r) => `${r.name} ${r.code} ${r.region}`.toLowerCase().includes(t)) : regions.value;
  return rows.slice(0, 60);
});

const filteredPorts = computed(() => {
  const t = portQ.value.toLowerCase().trim();
  const rows = t ? ports.value.filter((r) => `${r.name} ${r.code} ${r.region}`.toLowerCase().includes(t)) : ports.value;
  return rows.slice(0, 60);
});

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const m = (v: number | null | undefined) => (v == null ? '–' : `${nf.format(v)} m`);
const kt = (v: number | null | undefined) => (v == null ? '–' : `${nf.format(v)} kt`);
const deg = (v: number | null | undefined) => (v == null ? '–' : `${nf.format(v)}°C`);
const km = (v: number | null | undefined) => (v == null ? '–' : `${nf.format(v)} km`);

/** rentang ringkas: kalau min == max, jangan tulis dua kali */
const range = (fmt: (v: number | null | undefined) => string, r: { min: number; max: number } | null) =>
  r == null ? '–' : r.min === r.max ? fmt(r.min) : `${fmt(r.min)} – ${fmt(r.max)}`;

/** pelabuhan yang ditampilkan: pilihan pengguna, atau yang terdekat */
const shownPort = computed(() => pickedPort.value ?? port.value);
const shownPortDistance = computed(() => (pickedPort.value ? null : portDistance.value));

/** agregat pasut & jarak pandang hari ini (dari 24 titik per jam) */
const portAgg = computed(() => {
  const h = shownPort.value?.hourly ?? [];
  const tides = h.map((s) => s.tides).filter((v): v is number => typeof v === 'number');
  const vis = h.map((s) => s.visibilityKm).filter((v): v is number => typeof v === 'number');
  const high = tides.length ? Math.max(...tides) : null;
  const low = tides.length ? Math.min(...tides) : null;
  return {
    high,
    low,
    highAt: high == null ? null : h.find((s) => s.tides === high)?.time ?? null,
    lowAt: low == null ? null : h.find((s) => s.tides === low)?.time ?? null,
    visMin: vis.length ? Math.min(...vis) : null,
    visMax: vis.length ? Math.max(...vis) : null,
    // 8 titik pasut berikutnya untuk deret ringkas
    series: h.slice(0, 8).map((s) => ({ time: s.time, label: slotLabel(s), tide: s.tides ?? null })),
  };
});

/** strip 24 jam: satu titik per jam (hari ini) + per 3 jam sesudahnya */
const strip = computed<ApiMarineSlot[]>(() => region.value?.hourly ?? []);

/** Titik acuan: GPS bila ada, kalau tidak koordinat kota terpilih. */
const anchor = computed<{ lat: number; lon: number }>(() => {
  if (props.userLat != null && props.userLng != null) return { lat: props.userLat, lon: props.userLng };
  const city = props.selectedCity ?? '';
  return CITY_COORDS[city] ?? CITY_COORDS['DKI Jakarta'];
});

async function loadRegion(code?: string) {
  loading.value = true;
  error.value = '';
  try {
    let target = code ?? '';
    if (!target) {
      const c = anchor.value;
      const at = await api.marineRegionAt(c.lat, c.lon);
      target = at.region?.code ?? '';
      if (!target) throw new Error('Tidak ada wilayah perairan di sekitar lokasi ini');
    }
    const c = anchor.value;
    const [doc, nearby, warn] = await Promise.all([
      api.marineRegion(target),
      api.marinePortNearby(c.lat, c.lon).catch(() => null),
      api.marineWarnings().catch(() => null),
    ]);
    region.value = doc.region;
    port.value = nearby?.port ?? null;
    portDistance.value = nearby?.distanceKm ?? null;
    warnings.value = warn;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat data maritim';
  } finally {
    loading.value = false;
  }
}

async function openPorts() {
  showPorts.value = !showPorts.value;
  if (!showPorts.value || ports.value.length) return;
  portsLoading.value = true;
  try {
    ports.value = (await api.marinePorts()).ports ?? [];
  } catch {
    ports.value = [];
  } finally {
    portsLoading.value = false;
  }
}

/** satu pelabuhan: `pickedPort` + tetap tandai sebagai "terdekat" bila sama */
async function pickPort(code: string) {
  showPorts.value = false;
  portQ.value = '';
  try {
    pickedPort.value = (await api.marinePort(code)).port;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat pelabuhan';
  }
}

async function pick(code: string) {
  pickedByUser.value = true;
  showList.value = false;
  q.value = '';
  port.value = null;
  portDistance.value = null;
  await loadRegion(code);
}

/** peringatan gelombang untuk wilayah ini (cocokkan kode, bukan nama) */
const waveHit = computed(() => {
  const code = region.value?.code;
  if (!code || !warnings.value) return null;
  for (const r of warnings.value.wave.regions) {
    for (const tier of r.warnings) {
      const hit = tier.areas.find((a) => a.code === code);
      if (hit) return { region: r.region, tier: tier.tier, area: hit.name, synoptic: r.synoptic };
    }
  }
  return null;
});

/** banjir rob hari ini untuk perairan pesisir mana pun (peringatan nasional) */
const robToday = computed(() => warnings.value?.rob.days[0] ?? null);

onMounted(async () => {
  await loadRegion();
  api.marineRegions().then((r) => { regions.value = r.regions ?? []; }).catch(() => {});
});

// GPS biasanya baru selesai SETELAH mount → muat ulang wilayah begitu titik
// acuan berubah, kecuali pengguna sudah memilih wilayah sendiri.
const pickedByUser = ref(false);
watch(anchor, () => {
  if (pickedByUser.value) return;
  void loadRegion();
});
</script>

<template>
  <main class="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-8 flex-grow min-w-0" v-api-marker:maritim-page>
    <!-- Judul + sumber -->
    <div class="flex flex-wrap items-end justify-between gap-3 mb-4 pr-0 sm:pr-[110px]">
      <div>
        <h1 class="text-lg font-black tracking-tight text-slate-800 dark:text-white">Cuaca Maritim</h1>
        <p class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          dataweb.bmkg.go.id — prakiraan per jam
          <template v-if="derived">· {{ region?.name }} · rilis {{ derived.updatedWib }}</template>
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:border-brand-cyan hover:text-brand-cyan transition-colors cursor-pointer"
          @click="showList = !showList"
        >
          <Search class="w-3 h-3" /> Wilayah
        </button>
        <button
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:border-brand-cyan hover:text-brand-cyan transition-colors cursor-pointer"
          @click="openPorts"
        >
          <Anchor class="w-3 h-3" /> Pelabuhan
        </button>
        <button
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:border-brand-cyan hover:text-brand-cyan transition-colors cursor-pointer"
          @click="loadRegion(region?.code)"
        >
          <RefreshCw class="w-3 h-3" :class="loading ? 'animate-spin' : ''" /> Muat ulang
        </button>
      </div>
    </div>

    <!-- Pemilih wilayah (379 baris, filter di klien) -->
    <div v-if="showList" class="mb-4 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 p-3 min-w-0">
      <input
        v-model="q"
        type="text"
        placeholder="Cari wilayah perairan atau kode (mis. Teluk Jakarta, P.J.03)…"
        class="w-full px-3 py-2 rounded-[4px] bg-white dark:bg-brand-navy-950 border border-slate-200/60 dark:border-brand-navy-800 text-[12px] text-slate-800 dark:text-slate-100 outline-none focus:border-brand-cyan"
      >
      <div class="mt-2 max-h-64 overflow-y-auto">
        <button
          v-for="r in filtered"
          :key="r.code"
          class="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[4px] text-left hover:bg-slate-100 dark:hover:bg-brand-navy-900 transition-colors cursor-pointer"
          @click="pick(r.code)"
        >
          <span class="text-[12px] font-semibold text-slate-700 dark:text-slate-200">{{ r.name }}</span>
          <span class="text-[10px] font-mono text-slate-500">{{ r.code }} · {{ r.region }}</span>
        </button>
      </div>
    </div>

    <!-- Pemilih pelabuhan (680 baris) -->
    <div v-if="showPorts" class="mb-4 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 p-3 min-w-0">
      <input
        v-model="portQ"
        type="text"
        placeholder="Cari pelabuhan atau kode (mis. Belawan, XB001)…"
        class="w-full px-3 py-2 rounded-[4px] bg-white dark:bg-brand-navy-950 border border-slate-200/60 dark:border-brand-navy-800 text-[12px] text-slate-800 dark:text-slate-100 outline-none focus:border-brand-cyan"
      >
      <div v-if="portsLoading" class="mt-2 text-[11px] text-slate-500">Memuat 680 pelabuhan…</div>
      <div v-else class="mt-2 max-h-64 overflow-y-auto">
        <button
          v-for="r in filteredPorts"
          :key="r.code"
          class="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[4px] text-left hover:bg-slate-100 dark:hover:bg-brand-navy-900 transition-colors cursor-pointer"
          @click="pickPort(r.code)"
        >
          <span class="text-[12px] font-semibold text-slate-700 dark:text-slate-200">{{ r.name }}</span>
          <span class="text-[10px] font-mono text-slate-500">{{ r.code }} · {{ r.region }}</span>
        </button>
      </div>
    </div>

    <!-- Error jujur: tidak ada data pengganti -->
    <div v-if="error" class="rounded-[4px] border border-rose-500/30 bg-rose-500/8 px-3 py-2.5 mb-4">
      <div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
        <AlertTriangle class="w-3.5 h-3.5" /> Gagal memuat
      </div>
      <p class="text-[11.5px] text-rose-700 dark:text-rose-300 mt-1">{{ error }}</p>
    </div>

    <div v-if="loading && !derived" class="p-10 text-center text-[12px] text-slate-500">Memuat prakiraan maritim…</div>

    <template v-else-if="derived && region">
      <!-- Kartu utama: kondisi perairan -->
      <div class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white dark:bg-brand-navy-950/60 p-4 mb-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-500">Wilayah perairan</p>
            <h2 class="text-[17px] font-black text-slate-800 dark:text-white leading-tight">{{ region.name }}</h2>
            <p class="text-[11px] text-slate-500">{{ region.code }} · berlaku {{ wibDateTime(region.validFrom) }} → {{ wibDateTime(region.validTo) }}</p>
          </div>
          <span class="px-2.5 py-1 rounded-full border text-[10px] font-black tracking-wider uppercase" :class="STATUS_CLASS[derived.status]">
            {{ derived.waveCat }}
          </span>
        </div>

        <dl class="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Gelombang</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ range(m, derived.wave) }}</dd>
          </div>
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Suhu</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ range(deg, derived.temp) }}</dd>
          </div>
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Angin</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ range(kt, derived.wind) }}</dd>
            <dd class="text-[10px] text-slate-500">dari {{ derived.windFrom }} · gust {{ kt(derived.gust?.max) }}</dd>
          </div>
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Arus</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ kt(derived.current?.currentSpeed) }}</dd>
            <dd class="text-[10px] text-slate-500">ke {{ derived.currentTo }}</dd>
          </div>
        </dl>

        <p class="mt-2 text-[11px] text-slate-500">
          Kondisi hari ini: {{ derived.weatherToday.join(' · ') }}
        </p>
      </div>

      <!-- Peringatan gelombang (kalau wilayah ini masuk daftar) -->
      <div v-if="waveHit" class="rounded-[4px] border border-amber-500/30 bg-amber-500/8 px-3 py-2.5 mb-4">
        <div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
          <Waves class="w-3.5 h-3.5" /> Peringatan gelombang {{ waveHit.tier.replace('_', ' ') }} — {{ waveHit.region }}
        </div>
        <p class="text-[11.5px] text-amber-800 dark:text-amber-200/90 mt-1 leading-relaxed">{{ waveHit.synoptic }}</p>
      </div>

      <!-- Strip per jam: 24 titik hari ini, geser horizontal -->
      <div class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white dark:bg-brand-navy-950/60 p-3 mb-4">
        <p class="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Prakiraan per jam (UTC+7)</p>
        <div class="flex gap-2 overflow-x-auto no-scrollbar pb-1 w-full min-w-0">
          <div
            v-for="slot in strip"
            :key="slot.time"
            class="shrink-0 w-[92px] rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 px-2 py-1.5"
            :class="waveStatus(slot.waveCat) === 'aman' ? '' : '!border-amber-500/40 bg-amber-500/5'"
          >
            <p class="text-[9.5px] font-black text-slate-500 truncate">{{ slotLabel(slot) }}</p>
            <p class="text-[12px] font-black text-slate-800 dark:text-white">{{ deg(slot.temp) }}</p>
            <p class="text-[10px] text-slate-600 dark:text-slate-300 truncate">{{ slot.weather }}</p>
            <p class="text-[10px] text-slate-500">{{ m(slot.waveHeight) }} · {{ slot.waveCat }}</p>
            <p class="text-[10px] text-slate-500">{{ kt(slot.windSpeed) }} {{ slot.windFrom }}</p>
          </div>
        </div>
      </div>

      <!-- H+1..H+3 -->
      <div v-if="derived.days.length > 1" class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white dark:bg-brand-navy-950/60 p-3 mb-4">
        <p class="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Hari berikutnya (per 3 jam)</p>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div v-for="d in derived.days.slice(1)" :key="d.date" class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-500">{{ wibDateTime(d.date + 'T00:00:00Z') }}</p>
            <p class="text-[12px] font-black text-slate-800 dark:text-white mt-0.5">{{ range(m, d.wave) }}</p>
            <p class="text-[10.5px] text-slate-600 dark:text-slate-300">{{ d.slot.weather }}</p>
            <p class="text-[10px] text-slate-500">{{ range(deg, d.temp) }} · {{ kt(d.wind?.max) }}</p>
          </div>
        </div>
      </div>

      <!-- Pelabuhan: pasut & jarak pandang. Satu-satunya sumber pasut di API maritim. -->
      <div v-if="shownPort" class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white dark:bg-brand-navy-950/60 p-4 mb-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-slate-500">
              {{ pickedPort ? 'Pelabuhan pilihan' : 'Pelabuhan terdekat' }}
            </p>
            <h2 class="text-[17px] font-black text-slate-800 dark:text-white leading-tight">{{ shownPort.name }}</h2>
            <p class="text-[11px] text-slate-500">
              {{ shownPort.code }}<template v-if="shownPortDistance != null"> · ± {{ shownPortDistance }} km dari lokasi</template>
            </p>
          </div>
          <Anchor class="w-4 h-4 text-slate-400" />
        </div>

        <dl class="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Pasang tertinggi</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ m(portAgg.high) }}</dd>
            <dd class="text-[10px] text-slate-500">{{ portAgg.highAt ? slotLabel({ time: portAgg.highAt }) : '–' }}</dd>
          </div>
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Surut terendah</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ m(portAgg.low) }}</dd>
            <dd class="text-[10px] text-slate-500">{{ portAgg.lowAt ? slotLabel({ time: portAgg.lowAt }) : '–' }}</dd>
          </div>
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Jarak pandang</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ range(km, portAgg.visMin != null ? { min: portAgg.visMin, max: portAgg.visMax ?? portAgg.visMin } : null) }}</dd>
          </div>
          <div class="rounded-[4px] bg-slate-50 dark:bg-brand-navy-900/60 px-3 py-2">
            <dt class="text-[9.5px] font-black uppercase tracking-wider text-slate-500">Gelombang</dt>
            <dd class="text-[13px] font-black text-slate-800 dark:text-white">{{ m(shownPort.hourly[0]?.waveHeight) }}</dd>
            <dd class="text-[10px] text-slate-500">{{ shownPort.hourly[0]?.waveCat }}</dd>
          </div>
        </dl>

        <!-- Deret pasut 8 jam pertama (meter) -->
        <div v-if="portAgg.series.some((s) => s.tide != null)" class="mt-3">
          <p class="text-[9.5px] font-black uppercase tracking-wider text-slate-500 mb-1">Pasut per jam (m)</p>
          <div class="flex gap-1.5 overflow-x-auto no-scrollbar w-full min-w-0">
            <div
              v-for="s in portAgg.series"
              :key="s.time"
              class="shrink-0 rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 px-2 py-1 text-center"
            >
              <p class="text-[9px] font-black text-slate-500">{{ s.label }}</p>
              <p class="text-[11.5px] font-black text-slate-800 dark:text-white">{{ m(s.tide) }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Banjir rob: peringatan nasional per kecamatan -->
      <div v-if="robToday" class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white dark:bg-brand-navy-950/60 p-4">
        <div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
          <Compass class="w-3.5 h-3.5" /> Banjir pesisir (rob) — {{ robToday.date }}
        </div>
        <p class="text-[11.5px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{{ warnings?.rob.condition }}</p>
        <p class="mt-2 text-[11px] font-black text-slate-700 dark:text-slate-200">{{ robToday.areas.length }} kecamatan</p>
        <div class="mt-1.5 flex flex-wrap gap-1.5">
          <span
            v-for="a in robToday.areas.slice(0, 24)"
            :key="a.districtCode"
            class="px-2 py-0.5 rounded-full border border-slate-300/50 dark:border-brand-navy-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
          >{{ a.district }}, {{ a.regency }}</span>
          <span v-if="robToday.areas.length > 24" class="px-2 py-0.5 text-[10px] text-slate-500">+{{ robToday.areas.length - 24 }} lainnya</span>
        </div>
      </div>

      <p class="mt-4 text-[10.5px] leading-relaxed text-slate-500 dark:text-slate-400">
        Sumber: BMKG <span class="font-mono">dataweb.bmkg.go.id/maritim/fisp</span> — data pemodelan, diperbarui tiap siklus
        prakiraan. Waktu pada kartu dikonversi ke WIB (sumber UTC). Satuan: gelombang &amp; pasut meter, angin knot,
        jarak pandang km. Status warna (aman/waspada/siaga/bahaya) adalah turunan aplikasi dari kategori resmi
        <span class="font-mono">wave_cat</span>, bukan keputusan BMKG.
      </p>
    </template>
  </main>
</template>
