<script setup lang="ts">
// Widget `current-detail` (api-marker: current-weather).
//
// Dulu 8 kartu terpisah, masing-masing dengan ilustrasi SVG latar sendiri
// (kampung, turbin, hutan hujan, pantai UV, gunung, busur bulan, teluk matahari).
// Di iframe 420 px hasilnya 8 adegan bersaing + teks menabrak ilustrasi.
//
// Sekarang: SATU kartu, tanpa ilustrasi (opsi A). Delapan nilai tetap lengkap —
// suhu, angin, arah angin, kelembapan, visibilitas, indeks UV, fase bulan,
// matahari — hanya wadahnya satu dan hanya satu angka yang besar.
//
// Aturan yang dipegang di sini:
//   · satu set ikon Lucide, monokrom, stroke 1.75 — tanpa tile berwarna
//   · warna hanya untuk status (tingkat UV), bukan hiasan
//   · animasi hanya transisi titik busur matahari (bukan keyframes berulang)
//   · nilai yang tidak ada tampil '—', bukan '0'
import { computed, ref, onMounted, onUnmounted } from 'vue';
import {
  Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudRainWind,
  CloudSun, Cloudy, Eye, Moon, Navigation, Snowflake, Sun, Sunrise, Sunset,
  SunDim, Droplets, Wind,
} from 'lucide-vue-next';
import type { WeatherData } from '../types/weather';
import type { AdditionalWeatherInfo } from '../data/weatherHelpers';
import { getAdditionalWeatherData } from '../data/weatherHelpers';

const props = defineProps<{
  weatherData: WeatherData;
  cities: string[];
  selectedCity: string;
  additionalInfo?: AdditionalWeatherInfo;
}>();

defineEmits<{
  (e: 'select-city', city: string): void;
  (e: 'delete-city', city: string): void;
}>();

// ── Jam berjalan: cukup 1 menit, posisi busur matahari tidak berubah per detik
const currentTime = ref(new Date());
let clockIntervalId: ReturnType<typeof setInterval> | null = null;
let alignTimer: ReturnType<typeof setTimeout> | null = null;

const currentMinute = computed(() => {
  const t = currentTime.value;
  return t.getHours() * 60 + t.getMinutes();
});

onMounted(() => {
  const msUntilNextMinute = (60 - new Date().getSeconds()) * 1000;
  alignTimer = setTimeout(() => {
    currentTime.value = new Date();
    clockIntervalId = setInterval(() => { currentTime.value = new Date(); }, 60000);
  }, msUntilNextMinute);
});

onUnmounted(() => {
  if (alignTimer) clearTimeout(alignTimer);
  if (clockIntervalId) clearInterval(clockIntervalId);
});

const additionalWeatherData = computed(
  () => props.additionalInfo || getAdditionalWeatherData(props.selectedCity),
);

// ── Busur matahari: rasio 0 (terbit) … 1 (terbenam) untuk posisi titik ───────
const sunRatio = computed(() => {
  const a = additionalWeatherData.value;
  if (!a?.sunrise || !a?.sunset) return null;
  void currentMinute.value; // ikut bergerak tiap menit

  // kota di WITA punya offset berbeda dari WIB
  const city = props.selectedCity.toLowerCase();
  const offset = /makassar|denpasar/.test(city) ? 8 : 7;
  const utc = currentTime.value.getTime() + currentTime.value.getTimezoneOffset() * 60000;
  const cityTime = new Date(utc + 3600000 * offset);
  const now = cityTime.getHours() * 60 + cityTime.getMinutes();

  const [srH, srM] = a.sunrise.split(':').map(Number);
  const [ssH, ssM] = a.sunset.split(':').map(Number);
  const rise = srH * 60 + srM;
  const set = ssH * 60 + ssM;

  if (now < rise) return 0;
  if (now >= set) return 1;
  return Math.max(0, Math.min(1, (now - rise) / (set - rise)));
});

// ── Ikon cuaca: SATU ikon, dipetakan dari `weatherData.icon` ─────────────────
const ICONS = {
  Sun, Moon, Cloud, Cloudy, CloudSun, CloudMoon, CloudRain, CloudRainWind,
  CloudLightning, CloudFog, Snowflake, SunDim,
} as const;

const weatherIcon = computed(
  () => ICONS[(props.weatherData.icon as keyof typeof ICONS)] ?? ICONS.Cloud,
);

// ── Tingkat UV resmi 5 tingkat (dulu hanya 2: 'Sangat Tinggi' / 'Sedang') ────
const uv = computed(() => {
  const v = props.weatherData.uvIndex;
  if (!Number.isFinite(v)) return { value: '—', label: '', tone: 'text-slate-400' };
  if (v <= 2) return { value: v, label: 'Rendah', tone: 'text-emerald-500 dark:text-emerald-400' };
  if (v <= 5) return { value: v, label: 'Sedang', tone: 'text-yellow-500 dark:text-yellow-400' };
  if (v <= 7) return { value: v, label: 'Tinggi', tone: 'text-orange-500 dark:text-orange-400' };
  if (v <= 10) return { value: v, label: 'Sangat Tinggi', tone: 'text-red-500 dark:text-red-400' };
  return { value: v, label: 'Ekstrem', tone: 'text-purple-500 dark:text-purple-400' };
});

// ── Nilai yang tidak ada → '—'. `visibility` 0 berarti upstream kosong
//    (adapters.ts: `o.visibility ?? 0`), bukan benar-benar nol kilometer.
const visibility = computed(() =>
  props.weatherData.visibility > 0
    ? { value: props.weatherData.visibility, unit: 'km' }
    : { value: '—', unit: '' },
);

const metrics = computed(() => [
  { key: 'angin', label: 'Angin', icon: Wind, value: props.weatherData.windSpeed, unit: 'km/jam' },
  { key: 'arah', label: 'Arah', icon: Navigation, value: additionalWeatherData.value?.windDir ?? '—', unit: '' },
  { key: 'kelembapan', label: 'Kelembapan', icon: Droplets, value: props.weatherData.humidity, unit: '%' },
  { key: 'visibilitas', label: 'Visibilitas', icon: Eye, ...visibility.value },
]);

const arrowAngle = computed(() => additionalWeatherData.value?.windAngle ?? 0);
</script>

<template>
  <div
    v-api-marker:current-weather
    class="weather-card overflow-hidden rounded-[4px] border border-white/60 bg-white/80 shadow-sm backdrop-blur-xl dark:border-white/[0.06] dark:bg-brand-navy-900/75"
  >
    <!-- ── Baris 1: suhu — satu-satunya angka besar di kartu ini ───────────── -->
    <div class="flex items-start gap-3.5 px-4 pb-3.5 pt-4">
      <div class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-300">
        <component :is="weatherIcon" class="h-6 w-6" :stroke-width="1.75" />
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span class="text-[38px] font-black leading-none tabular-nums text-slate-800 dark:text-white">
            {{ weatherData.temp }}
          </span>
          <span class="text-sm font-bold text-slate-400 dark:text-slate-500">°C</span>
          <span class="ml-1 truncate text-[13px] font-bold text-slate-600 dark:text-slate-300">
            {{ weatherData.status }}
          </span>
        </div>
        <p class="mt-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          Terasa {{ weatherData.feelLike }}°
          <span class="px-1 text-slate-300 dark:text-slate-600">·</span>
          Maks {{ weatherData.tempMax }}° / Min {{ weatherData.tempMin }}°
        </p>
      </div>
    </div>

    <!-- ── Baris 2: 4 sel. Garis pemisah dari gap 1px, bukan border per kartu ── -->
    <div class="grid grid-cols-2 gap-px border-t border-slate-200/70 bg-slate-200/70 sm:grid-cols-4 dark:border-white/[0.06] dark:bg-white/[0.06]">
      <div
        v-for="m in metrics"
        :key="m.key"
        class="bg-white/80 px-3.5 py-3 dark:bg-brand-navy-900/75"
      >
        <div class="flex items-center gap-1.5 text-slate-400 dark:text-slate-500">
          <!-- ikon arah satu-satunya yang bergerak: transisi 400ms saat nilai berubah -->
          <component
            :is="m.icon"
            class="h-3.5 w-3.5 shrink-0"
            :stroke-width="1.75"
            :style="m.key === 'arah' ? { transform: `rotate(${arrowAngle}deg)`, transition: 'transform 400ms ease' } : undefined"
          />
          <span class="truncate text-[10px] font-bold uppercase tracking-wider">{{ m.label }}</span>
        </div>
        <p class="mt-1.5 flex items-baseline gap-1 leading-none">
          <span
            class="text-xl font-black tabular-nums"
            :class="m.value === '—' ? 'text-slate-300 dark:text-slate-600' : 'text-slate-800 dark:text-white'"
          >{{ m.value }}</span>
          <span v-if="m.unit" class="text-[10px] font-bold text-slate-400 dark:text-slate-500">{{ m.unit }}</span>
        </p>
      </div>
    </div>

    <!-- ── Baris 3: UV + fase bulan, satu baris keterangan ──────────────────── -->
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-200/70 px-4 py-2.5 dark:border-white/[0.06]">
      <span class="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <Sun class="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" :stroke-width="1.75" />
        UV
        <b class="font-black tabular-nums text-slate-800 dark:text-white">{{ uv.value }}</b>
        <span v-if="uv.label" class="font-bold" :class="uv.tone">{{ uv.label }}</span>
      </span>
      <span class="text-slate-200 dark:text-slate-700">·</span>
      <span class="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <Moon class="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" :stroke-width="1.75" />
        <b class="font-bold text-slate-700 dark:text-slate-200">{{ additionalWeatherData?.moonPhase }}</b>
        <span v-if="additionalWeatherData?.moonIllumination" class="tabular-nums">
          {{ additionalWeatherData.moonIllumination }}%
        </span>
      </span>
    </div>

    <!-- ── Baris 4: busur matahari — garis tipis, satu titik bergerak ────────── -->
    <div class="border-t border-slate-200/70 px-4 py-3 dark:border-white/[0.06]">
     <div class="mx-auto flex w-full max-w-[520px] items-center gap-2.5">
      <span class="flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
        <Sunrise class="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" :stroke-width="1.75" />
        <b class="tabular-nums text-slate-800 dark:text-white">{{ additionalWeatherData?.sunrise ?? '—' }}</b>
      </span>

      <div class="relative h-px flex-1 bg-slate-200 dark:bg-white/10">
        <span
          v-if="sunRatio !== null"
          class="absolute -top-[3px] h-[7px] w-[7px] -translate-x-1/2 rounded-full bg-amber-400 transition-[left] duration-700 ease-out"
          :style="{ left: `${sunRatio * 100}%` }"
        />
      </div>

      <span class="flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
        <b class="tabular-nums text-slate-800 dark:text-white">{{ additionalWeatherData?.sunset ?? '—' }}</b>
        <Sunset class="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" :stroke-width="1.75" />
      </span>
     </div>
    </div>
  </div>
</template>
