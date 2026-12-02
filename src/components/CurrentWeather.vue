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
//   · ikon Lucide stroke 1.75; badge ikon diberi border + warna sesuai tone
//   · warna = status (tingkat UV, tone cuaca), bukan hiasan acak
//   · animasi: badge ikon (satu per tone) + busur matahari SVG yang terisi
//     mengikuti waktu; semuanya berhenti saat `prefers-reduced-motion`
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

// ── Jam lokal kota: dipakai busur matahari DAN penentuan siang/malam ────────
const cityNowMinutes = computed(() => {
  void currentMinute.value; // ikut bergerak tiap menit
  // kota di WITA punya offset berbeda dari WIB
  const offset = /makassar|denpasar/.test(props.selectedCity.toLowerCase()) ? 8 : 7;
  const utc = currentTime.value.getTime() + currentTime.value.getTimezoneOffset() * 60000;
  const t = new Date(utc + 3600000 * offset);
  return t.getHours() * 60 + t.getMinutes();
});

const minutesOf = (hhmm?: string) => {
  const [h, m] = (hhmm ?? '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

const isDay = computed(() => {
  const rise = minutesOf(additionalWeatherData.value?.sunrise);
  const set = minutesOf(additionalWeatherData.value?.sunset);
  if (rise === null || set === null) return true;
  return cityNowMinutes.value >= rise && cityNowMinutes.value < set;
});

// ── Busur matahari: rasio 0 (terbit) … 1 (terbenam) untuk posisi titik ───────
const sunRatio = computed(() => {
  const rise = minutesOf(additionalWeatherData.value?.sunrise);
  const set = minutesOf(additionalWeatherData.value?.sunset);
  if (rise === null || set === null) return null;

  const now = cityNowMinutes.value;
  if (now < rise) return 0;
  if (now >= set) return 1;
  return Math.max(0, Math.min(1, (now - rise) / (set - rise)));
});

// ── Opsi B: SATU latar atmosfer, dipilih dari kondisi + siang/malam ─────────
// Teks tetap di panel, jadi kontras tidak bergantung pada gradien.
// Glow dipisah terang/gelap: amber di atas biru tua jadi cokelat keruh, jadi versi
// gelap memakai cahaya pucat alfa rendah (bukan kuning pekat).
// `badge` = border + latar + warna ikon; `anim` = kelas keyframes di <style>.
type Tone = {
  light: string;
  dark: string;
  glowLight?: string;
  glowDark?: string;
  badge: string;
  anim: string;
};

const TONES: Record<'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'night', Tone> = {
  clear: {
    light: 'linear-gradient(135deg, #dbeafe 0%, #eef2ff 50%, #fef7e6 100%)',
    dark: 'linear-gradient(135deg, #0b2545 0%, #12385e 55%, #33285a 100%)',
    glowLight: 'radial-gradient(circle, rgba(251,191,36,.30) 0%, rgba(251,191,36,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(255,237,213,.14) 0%, rgba(255,237,213,0) 72%)',
    badge: 'border-amber-300/80 bg-amber-50 text-amber-500 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300',
    anim: 'wx-sun',
  },
  cloudy: {
    light: 'linear-gradient(135deg, #e2e8f0 0%, #dbeafe 30%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #111c2e 0%, #1c2b3f 60%, #243348 100%)',
    glowLight: 'radial-gradient(circle, rgba(148,163,184,.20) 0%, rgba(148,163,184,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(203,213,225,.10) 0%, rgba(203,213,225,0) 72%)',
    badge: 'border-slate-400/50 bg-slate-100/90 text-slate-500 dark:border-white/20 dark:bg-white/[0.08] dark:text-slate-200',
    anim: 'wx-cloud',
  },
  rain: {
    light: 'linear-gradient(135deg, #dbeafe 0%, #c7d2fe 40%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #0b1220 0%, #16243a 55%, #1e3a5f 100%)',
    badge: 'border-sky-300/80 bg-sky-50 text-sky-500 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-300',
    anim: 'wx-rain',
  },
  storm: {
    light: 'linear-gradient(135deg, #e2e8f0 0%, #c4b5fd 45%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #0a0f1a 0%, #1e1b4b 55%, #312e81 100%)',
    glowLight: 'radial-gradient(circle, rgba(167,139,250,.22) 0%, rgba(167,139,250,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(196,181,253,.15) 0%, rgba(196,181,253,0) 72%)',
    badge: 'border-violet-300/80 bg-violet-50 text-violet-500 dark:border-violet-400/40 dark:bg-violet-400/10 dark:text-violet-300',
    anim: 'wx-bolt',
  },
  fog: {
    light: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 50%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #334155 100%)',
    badge: 'border-slate-400/40 bg-slate-100/80 text-slate-500 dark:border-white/20 dark:bg-white/[0.08] dark:text-slate-300',
    anim: 'wx-cloud',
  },
  night: {
    light: 'linear-gradient(135deg, #dbeafe 0%, #c7d2fe 55%, #e9d5ff 100%)',
    dark: 'linear-gradient(135deg, #050b17 0%, #101a33 55%, #1e1b4b 100%)',
    glowLight: 'radial-gradient(circle, rgba(226,232,240,.20) 0%, rgba(226,232,240,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(226,232,240,.12) 0%, rgba(226,232,240,0) 72%)',
    badge: 'border-indigo-300/80 bg-indigo-50 text-indigo-500 dark:border-indigo-400/40 dark:bg-indigo-400/10 dark:text-indigo-300',
    anim: 'wx-moon',
  },
};

const tone = computed<Tone>(() => {
  const st = `${props.weatherData.status} ${props.weatherData.icon}`.toLowerCase();
  if (!isDay.value) return TONES.night;
  if (/petir|kilat|lightning/.test(st)) return TONES.storm;
  if (/hujan|gerimis|rain/.test(st)) return TONES.rain;
  if (/kabut|asap|fog/.test(st)) return TONES.fog;
  if (/berawan|mendung|cloud/.test(st)) return TONES.cloudy;
  return TONES.clear;
});

// ── Ikon cuaca: SATU ikon, dipetakan dari `weatherData.icon` ─────────────────
const ICONS = {
  Sun, Moon, Cloud, Cloudy, CloudSun, CloudMoon, CloudRain, CloudRainWind,
  CloudLightning, CloudFog, Snowflake, SunDim,
} as const;

// malam: ikon matahari dari API tidak masuk akal di jam 22 — tukar ke bulan
const NIGHT_SWAP: Record<string, keyof typeof ICONS> = {
  Sun: 'Moon', SunDim: 'Moon', CloudSun: 'CloudMoon',
};

const weatherIcon = computed(() => {
  const raw = props.weatherData.icon as keyof typeof ICONS;
  const key = !isDay.value && NIGHT_SWAP[raw] ? NIGHT_SWAP[raw] : raw;
  return ICONS[key] ?? ICONS.Cloud;
});

// ── Tingkat UV resmi 5 tingkat (dulu hanya 2: 'Sangat Tinggi' / 'Sedang') ────
const uv = computed(() => {
  const v = props.weatherData.uvIndex;
  const base = 'rounded-full border px-2 py-0.5';
  if (!Number.isFinite(v)) {
    return { value: '—', label: '', chip: `${base} border-slate-200 bg-white/70 text-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-500` };
  }
  if (v <= 2) return { value: v, label: 'Rendah', chip: `${base} border-emerald-300/80 bg-emerald-50 text-emerald-600 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300` };
  if (v <= 5) return { value: v, label: 'Sedang', chip: `${base} border-yellow-300/80 bg-yellow-50 text-yellow-600 dark:border-yellow-400/40 dark:bg-yellow-400/10 dark:text-yellow-300` };
  if (v <= 7) return { value: v, label: 'Tinggi', chip: `${base} border-orange-300/80 bg-orange-50 text-orange-600 dark:border-orange-400/40 dark:bg-orange-400/10 dark:text-orange-300` };
  if (v <= 10) return { value: v, label: 'Sangat Tinggi', chip: `${base} border-red-300/80 bg-red-50 text-red-600 dark:border-red-400/40 dark:bg-red-400/10 dark:text-red-300` };
  return { value: v, label: 'Ekstrem', chip: `${base} border-purple-300/80 bg-purple-50 text-purple-600 dark:border-purple-400/40 dark:bg-purple-400/10 dark:text-purple-300` };
});

// ── Busur matahari: titik dihitung di kurva Bezier kuadrat yang sama dengan SVG
// viewBox sengaja 400x40 mendekati ukuran nyata (h-10, lebar 380-520): dengan
// `preserveAspectRatio="none"` skala X dan Y jadi hampir sama, jadi tebal garis
// tidak melar di ujung kurva. `vector-effect` tidak dipakai — bersama dasharray
// ia membuat Chrome menggambar potongan amber di tempat yang salah.
const ARC = { x0: 6, y0: 36, x1: 200, y1: -4, x2: 394, y2: 36, w: 400, h: 40 };

const sunPoint = computed(() => {
  const t = sunRatio.value;
  if (t === null) return null;
  const u = 1 - t;
  const x = u * u * ARC.x0 + 2 * u * t * ARC.x1 + t * t * ARC.x2;
  const y = u * u * ARC.y0 + 2 * u * t * ARC.y1 + t * t * ARC.y2;
  return { left: `${(x / ARC.w) * 100}%`, top: `${(y / ARC.h) * 100}%` };
});

const arcPath = `M${ARC.x0} ${ARC.y0} Q${ARC.x1} ${ARC.y1} ${ARC.x2} ${ARC.y2}`;

// Panjang kurva dihitung sendiri: `pathLength` + `vector-effect` bikin Chrome
// menggambar dasharray tidak sesuai offset. Satuan user space, bukan 0-100.
const arcLength = (() => {
  const pt = (t: number) => {
    const u = 1 - t;
    return [
      u * u * ARC.x0 + 2 * u * t * ARC.x1 + t * t * ARC.x2,
      u * u * ARC.y0 + 2 * u * t * ARC.y1 + t * t * ARC.y2,
    ];
  };
  let len = 0;
  let prev = pt(0);
  for (let i = 1; i <= 60; i++) {
    const cur = pt(i / 60);
    len += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    prev = cur;
  }
  return len;
})();

// ── Nilai yang tidak ada → '—'. `visibility` 0 berarti upstream kosong
//    (adapters.ts: `o.visibility ?? 0`), bukan benar-benar nol kilometer.
const visibility = computed(() =>
  props.weatherData.visibility > 0
    ? { value: props.weatherData.visibility, unit: 'km' }
    : { value: '—', unit: '' },
);

// Ikon sel diberi warna tipis supaya barisnya tidak jadi abu-abu rata.
const metrics = computed(() => [
  { key: 'angin', label: 'Angin', icon: Wind, value: props.weatherData.windSpeed, unit: 'km/jam', tint: 'text-sky-400/80 dark:text-sky-300/70' },
  { key: 'arah', label: 'Arah', icon: Navigation, value: additionalWeatherData.value?.windDir ?? '—', unit: '', tint: 'text-amber-400/80 dark:text-amber-300/70' },
  { key: 'kelembapan', label: 'Kelembapan', icon: Droplets, value: props.weatherData.humidity, unit: '%', tint: 'text-cyan-400/80 dark:text-cyan-300/70' },
  { key: 'visibilitas', label: 'Visibilitas', icon: Eye, ...visibility.value, tint: 'text-violet-400/80 dark:text-violet-300/70' },
]);

const arrowAngle = computed(() => additionalWeatherData.value?.windAngle ?? 0);
</script>

<template>
  <div
    v-api-marker:current-weather
    class="weather-card relative overflow-hidden rounded-[4px] border border-white/60 shadow-sm dark:border-white/[0.06]"
  >
    <!-- Opsi B: SATU latar atmosfer untuk seluruh kartu, warnanya ikut kondisi.
         Dua lapis karena `dark:` tidak bisa dipakai di inline style. -->
    <div class="pointer-events-none absolute inset-0 dark:hidden" :style="{ background: tone.light }" />
    <div class="pointer-events-none absolute inset-0 hidden dark:block" :style="{ background: tone.dark }" />
    <div
      v-if="tone.glowLight"
      class="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full dark:hidden"
      :style="{ background: tone.glowLight }"
    />
    <div
      v-if="tone.glowDark"
      class="pointer-events-none absolute -right-16 -top-24 hidden h-80 w-80 rounded-full dark:block"
      :style="{ background: tone.glowDark }"
    />

    <div class="relative">
    <!-- ── Baris 1: suhu — satu-satunya angka besar di kartu ini ───────────── -->
    <div class="flex items-start gap-3.5 px-4 pb-3.5 pt-4">
      <div
        class="grid h-11 w-11 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,.55)] backdrop-blur-sm dark:shadow-none"
        :class="tone.badge"
      >
        <component :is="weatherIcon" class="h-6 w-6" :class="tone.anim" :stroke-width="1.75" />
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
        class="bg-white/95 px-3.5 py-3 dark:bg-[#0b1421]/95"
      >
        <div class="flex items-center gap-1.5 text-slate-400 dark:text-slate-500">
          <!-- ikon arah satu-satunya yang bergerak: transisi 400ms saat nilai berubah -->
          <component
            :is="m.icon"
            class="h-3.5 w-3.5 shrink-0"
            :stroke-width="1.75"
            :style="m.key === 'arah' ? { transform: `rotate(${arrowAngle}deg)`, transition: 'transform 400ms ease' } : undefined"
            :class="m.tint"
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
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-200/70 bg-white/95 px-4 py-2.5 dark:border-white/[0.06] dark:bg-[#0b1421]/95">
      <span class="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <Sun class="wx-sun h-3.5 w-3.5 shrink-0 text-amber-400/90 dark:text-amber-300/80" :stroke-width="1.75" />
        <span class="inline-flex items-center gap-1 font-bold" :class="uv.chip">
          UV <b class="font-black tabular-nums">{{ uv.value }}</b>
          <span v-if="uv.label">{{ uv.label }}</span>
        </span>
      </span>
      <span class="text-slate-200 dark:text-slate-700">·</span>
      <span class="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <Moon class="h-3.5 w-3.5 shrink-0 text-indigo-400/80 dark:text-indigo-300/70" :stroke-width="1.75" />
        <b class="font-bold text-slate-700 dark:text-slate-200">{{ additionalWeatherData?.moonPhase }}</b>
        <span v-if="additionalWeatherData?.moonIllumination" class="tabular-nums">
          {{ additionalWeatherData.moonIllumination }}%
        </span>
      </span>
    </div>

    <!-- ── Baris 4: busur matahari — garis tipis, satu titik bergerak ────────── -->
    <div class="border-t border-slate-200/70 bg-white/95 px-4 py-3 dark:border-white/[0.06] dark:bg-[#0b1421]/95">
     <div class="mx-auto w-full max-w-[520px]">
      <div class="relative h-10">
        <svg
          class="absolute inset-0 h-full w-full overflow-visible"
          :viewBox="`0 0 ${ARC.w} ${ARC.h}`"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            :d="arcPath"
            fill="none"
            class="stroke-slate-200 dark:stroke-white/10"
            stroke-width="1.5"
            stroke-linecap="round"
          />
          <!-- jalur terisi = perjalanan matahari sampai sekarang -->
          <path
            v-if="sunRatio !== null"
            :d="arcPath"
            fill="none"
            class="stroke-amber-400 transition-[stroke-dashoffset] duration-700 ease-out dark:stroke-amber-300/80"
            stroke-width="1.5"
            stroke-linecap="round"
            :stroke-dasharray="arcLength"
            :stroke-dashoffset="arcLength * (1 - sunRatio)"
          />
        </svg>
        <span
          v-if="sunPoint"
          class="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400 ring-2 ring-amber-400/25 transition-[left,top] duration-700 ease-out dark:bg-amber-300"
          :style="sunPoint"
        />
      </div>
      <div class="mt-1 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
        <span class="flex items-center gap-1">
          <Sunrise class="h-3.5 w-3.5 text-amber-400/90 dark:text-amber-300/80" :stroke-width="1.75" />
          <b class="tabular-nums text-slate-800 dark:text-white">{{ additionalWeatherData?.sunrise ?? '—' }}</b>
        </span>
        <span class="flex items-center gap-1">
          <b class="tabular-nums text-slate-800 dark:text-white">{{ additionalWeatherData?.sunset ?? '—' }}</b>
          <Sunset class="h-3.5 w-3.5 text-orange-400/90 dark:text-orange-300/80" :stroke-width="1.75" />
        </span>
      </div>
     </div>
    </div>
    </div>
  </div>
</template>

<style scoped>
/* Satu animasi per tone badge. Pelan & kecil — ini penanda kondisi, bukan
   pertunjukan; semuanya berhenti saat pengguna minta gerak minimal. */
.wx-sun { animation: wx-turn 26s linear infinite; }
.wx-cloud { animation: wx-sway 7s ease-in-out infinite; }
.wx-rain { animation: wx-fall 1.8s ease-in-out infinite; } /* shortcut: ikon ikut bergerak, bukan titik hujan satu per satu — path Lucide tidak bisa ditarget; ganti kalau perlu animasi per tetes */
.wx-bolt { animation: wx-flash 4s ease-in-out infinite; }
.wx-moon { animation: wx-glow 5s ease-in-out infinite; }

@keyframes wx-turn { to { transform: rotate(360deg); } }
@keyframes wx-sway {
  0%, 100% { transform: translateX(-1.5px); }
  50% { transform: translateX(1.5px); }
}
@keyframes wx-fall {
  0% { transform: translateY(-2px); opacity: 0.6; }
  60%, 100% { transform: translateY(1.5px); opacity: 1; }
}
@keyframes wx-flash {
  0%, 90%, 100% { opacity: 1; }
  93% { opacity: 0.35; }
  96% { opacity: 1; }
  98% { opacity: 0.55; }
}
@keyframes wx-glow {
  0%, 100% { opacity: 0.8; }
  50% { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .wx-sun, .wx-cloud, .wx-rain, .wx-bolt, .wx-moon { animation: none; }
}
</style>
