<script setup lang="ts">
// Widget `current-detail` (api-marker: current-weather).
//
// Dulu 8 kartu terpisah, masing-masing dengan ilustrasi SVG latar sendiri
// (kampung, turbin, hutan hujan, pantai UV, gunung, busur bulan, teluk matahari).
// Di iframe 420 px hasilnya 8 adegan bersaing + teks menabrak ilustrasi.
//
// Sekarang: SATU kartu — latar atmosfer sesuai kondisi, teks di atas panel.
// Delapan nilai tetap lengkap; hanya satu angka yang besar (suhu).
//
// Pola visual mengikuti widget lain di dashboard ini (AirQualityCard,
// PortTideCard): panel bersarang `rounded-[4px]` + border, chip ikon berwarna,
// batang progres tipis, dan badge pil untuk status. Token warna memakai
// `brand-navy-*`, bukan hex lepas.
//
// Aturan di sini:
//   · ikon selalu di dalam chip ber-border (badge utama & 4 sel metrik)
//   · warna = status (tingkat UV, tone cuaca), bukan hiasan acak
//   · nilai kosong tampil '—', bukan '0'
//   · animasi halus & mati saat `prefers-reduced-motion`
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

// ── Busur matahari: rasio 0 (terbit) … 1 (terbenam) ─────────────────────────
const rise = computed(() => minutesOf(additionalWeatherData.value?.sunrise));
const set = computed(() => minutesOf(additionalWeatherData.value?.sunset));

const sunRatio = computed(() => {
  if (rise.value === null || set.value === null) return null;
  const now = cityNowMinutes.value;
  if (now < rise.value) return 0;
  if (now >= set.value) return 1;
  return Math.max(0, Math.min(1, (now - rise.value) / (set.value - rise.value)));
});

// ── Opsi B: SATU latar atmosfer, dipilih dari kondisi + siang/malam ─────────
// Glow dipisah terang/gelap: amber di atas biru tua jadi cokelat keruh, jadi
// versi gelap memakai cahaya pucat alfa rendah (bukan kuning pekat).
type Tone = {
  light: string;
  dark: string;
  glowLight?: string;
  glowDark?: string;
  badge: string;   // chip ikon utama: border + latar + warna ikon
  accent: string;  // garis aksen 1,5px di tepi atas kartu
  anim: string;    // kelas keyframes di <style>
};

const TONES: Record<'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'night', Tone> = {
  clear: {
    light: 'linear-gradient(135deg, #dbeafe 0%, #eef2ff 50%, #fef7e6 100%)',
    dark: 'linear-gradient(135deg, #0b2545 0%, #12385e 55%, #33285a 100%)',
    glowLight: 'radial-gradient(circle, rgba(251,191,36,.30) 0%, rgba(251,191,36,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(255,237,213,.14) 0%, rgba(255,237,213,0) 72%)',
    badge: 'border-amber-300/80 bg-gradient-to-br from-amber-200/70 to-amber-50 text-amber-600 dark:border-amber-400/40 dark:from-amber-400/20 dark:to-amber-400/5 dark:text-amber-300',
    accent: 'via-amber-400/60',
    anim: 'wx-sun',
  },
  cloudy: {
    light: 'linear-gradient(135deg, #e2e8f0 0%, #dbeafe 30%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #111c2e 0%, #1c2b3f 60%, #243348 100%)',
    glowLight: 'radial-gradient(circle, rgba(148,163,184,.20) 0%, rgba(148,163,184,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(203,213,225,.10) 0%, rgba(203,213,225,0) 72%)',
    badge: 'border-slate-400/50 bg-gradient-to-br from-slate-100 to-white text-slate-500 dark:border-white/20 dark:from-white/[0.12] dark:to-white/[0.04] dark:text-slate-200',
    accent: 'via-slate-400/60',
    anim: 'wx-cloud',
  },
  rain: {
    light: 'linear-gradient(135deg, #dbeafe 0%, #c7d2fe 40%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #0b1220 0%, #16243a 55%, #1e3a5f 100%)',
    badge: 'border-sky-300/80 bg-gradient-to-br from-sky-200/70 to-sky-50 text-sky-600 dark:border-sky-400/40 dark:from-sky-400/20 dark:to-sky-400/5 dark:text-sky-300',
    accent: 'via-sky-400/60',
    anim: 'wx-rain',
  },
  storm: {
    light: 'linear-gradient(135deg, #e2e8f0 0%, #c4b5fd 45%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #0a0f1a 0%, #1e1b4b 55%, #312e81 100%)',
    glowLight: 'radial-gradient(circle, rgba(167,139,250,.22) 0%, rgba(167,139,250,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(196,181,253,.15) 0%, rgba(196,181,253,0) 72%)',
    badge: 'border-violet-300/80 bg-gradient-to-br from-violet-200/70 to-violet-50 text-violet-600 dark:border-violet-400/40 dark:from-violet-400/20 dark:to-violet-400/5 dark:text-violet-300',
    accent: 'via-violet-400/60',
    anim: 'wx-bolt',
  },
  fog: {
    light: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 50%, #cbd5e1 100%)',
    dark: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #334155 100%)',
    badge: 'border-slate-400/40 bg-gradient-to-br from-slate-100 to-white text-slate-500 dark:border-white/20 dark:from-white/[0.12] dark:to-white/[0.04] dark:text-slate-300',
    accent: 'via-slate-400/50',
    anim: 'wx-cloud',
  },
  night: {
    light: 'linear-gradient(135deg, #dbeafe 0%, #c7d2fe 55%, #e9d5ff 100%)',
    dark: 'linear-gradient(135deg, #050b17 0%, #101a33 55%, #1e1b4b 100%)',
    glowLight: 'radial-gradient(circle, rgba(226,232,240,.20) 0%, rgba(226,232,240,0) 72%)',
    glowDark: 'radial-gradient(circle, rgba(226,232,240,.12) 0%, rgba(226,232,240,0) 72%)',
    badge: 'border-indigo-300/80 bg-gradient-to-br from-indigo-200/70 to-indigo-50 text-indigo-600 dark:border-indigo-400/40 dark:from-indigo-400/20 dark:to-indigo-400/5 dark:text-indigo-300',
    accent: 'via-indigo-400/60',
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

// ── Tingkat UV resmi 5 tingkat ──────────────────────────────────────────────
const uv = computed(() => {
  const v = props.weatherData.uvIndex;
  if (!Number.isFinite(v)) {
    return {
      value: '—', label: 'Tanpa data', level: 0,
      box: 'border-slate-200/70 dark:border-white/10',
      text: 'text-slate-400 dark:text-slate-500',
      bar: 'bg-slate-300 dark:bg-slate-600',
    };
  }
  const base = { value: v };
  if (v <= 2) return { ...base, label: 'Rendah', level: 1, box: 'border-emerald-400/40 dark:border-emerald-400/30', text: 'text-emerald-600 dark:text-emerald-300', bar: 'bg-emerald-400' };
  if (v <= 5) return { ...base, label: 'Sedang', level: 2, box: 'border-yellow-400/40 dark:border-yellow-400/30', text: 'text-yellow-600 dark:text-yellow-300', bar: 'bg-yellow-400' };
  if (v <= 7) return { ...base, label: 'Tinggi', level: 3, box: 'border-orange-400/40 dark:border-orange-400/30', text: 'text-orange-600 dark:text-orange-300', bar: 'bg-orange-400' };
  if (v <= 10) return { ...base, label: 'Sangat Tinggi', level: 4, box: 'border-red-400/40 dark:border-red-400/30', text: 'text-red-600 dark:text-red-300', bar: 'bg-red-400' };
  return { ...base, label: 'Ekstrem', level: 5, box: 'border-purple-400/40 dark:border-purple-400/30', text: 'text-purple-600 dark:text-purple-300', bar: 'bg-purple-400' };
});

const uvPips = computed(() => Array.from({ length: 5 }, (_, i) => i < uv.value.level));

// ── Nilai yang tidak ada → '—'. `visibility` 0 berarti upstream kosong
//    (adapters.ts: `o.visibility ?? 0`), bukan benar-benar nol kilometer.
const visibility = computed(() =>
  props.weatherData.visibility > 0
    ? { value: props.weatherData.visibility, unit: 'km' }
    : { value: '—', unit: '' },
);

// Arah angin kode 8 mata angin → kata Indonesia untuk keterangan sel
const DIR_WORDS: Record<string, string> = {
  N: 'utara', NE: 'timur laut', E: 'timur', SE: 'tenggara',
  S: 'selatan', SW: 'barat daya', W: 'barat', NW: 'barat laut',
};

const card = 'rounded-[4px] border p-2.5';

// Setiap sel: chip ikon ber-border + nilai + batang progres (atau keterangan).
// Skala batang dipilih dari rentang wajar tiap besaran, bukan angka karangan.
const metrics = computed(() => {
  const d = additionalWeatherData.value;
  const pct = (v: number, max: number) => Math.max(4, Math.min(100, Math.round((v / max) * 100)));
  return [
    {
      key: 'angin', label: 'Angin', icon: Wind,
      value: props.weatherData.windSpeed, unit: 'km/jam',
      chip: 'border-sky-400/40 bg-sky-500/10 text-sky-500 dark:border-sky-400/30 dark:text-sky-300',
      bar: 'bg-sky-400/80',
      pct: Number.isFinite(props.weatherData.windSpeed) ? pct(props.weatherData.windSpeed, 40) : null,
      note: '',
      noteTone: '',
    },
    {
      key: 'arah', label: 'Arah', icon: Navigation,
      value: d?.windDir ?? '—', unit: '',
      chip: 'border-amber-400/40 bg-amber-500/10 text-amber-500 dark:border-amber-400/30 dark:text-amber-300',
      bar: 'bg-amber-400/80',
      pct: null,
      note: `dari ${DIR_WORDS[d?.windDir ?? ''] ?? 'arah tak terbaca'}`,
      noteTone: 'text-amber-600/90 dark:text-amber-300/80',
    },
    {
      key: 'kelembapan', label: 'Kelembapan', icon: Droplets,
      value: props.weatherData.humidity, unit: '%',
      chip: 'border-cyan-400/40 bg-cyan-500/10 text-cyan-500 dark:border-cyan-400/30 dark:text-cyan-300',
      bar: 'bg-cyan-400/80',
      pct: Number.isFinite(props.weatherData.humidity) ? Math.max(4, Math.min(100, props.weatherData.humidity)) : null,
      note: '',
      noteTone: '',
    },
    {
      key: 'visibilitas', label: 'Visibilitas', icon: Eye,
      ...visibility.value,
      chip: 'border-violet-400/40 bg-violet-500/10 text-violet-500 dark:border-violet-400/30 dark:text-violet-300',
      bar: 'bg-violet-400/80',
      pct: props.weatherData.visibility > 0 ? pct(props.weatherData.visibility, 10) : null,
      note: props.weatherData.visibility > 0 ? '' : 'tidak terukur',
      noteTone: 'text-slate-400 dark:text-slate-500',
    },
  ];
});

const arrowAngle = computed(() => additionalWeatherData.value?.windAngle ?? 0);

// ── Blok matahari: panjang hari & sisa siang, dihitung dari jam kota ─────────
const minutesText = (m: number) => `${Math.floor(m / 60)}j ${String(Math.round(m % 60)).padStart(2, '0')}m`;

const dayLength = computed(() => {
  if (rise.value === null || set.value === null) return null;
  return minutesText(set.value - rise.value);
});

// "Siang tersisa 6j 09m" — kalau sudah lewat terbenam, sebutkan itu apa adanya
const sunCaption = computed(() => {
  if (rise.value === null || set.value === null) return 'Jam terbit/terbenam belum tersedia';
  const now = cityNowMinutes.value;
  if (now < rise.value) return `${minutesText(rise.value - now)} lagi matahari terbit`;
  if (now >= set.value) return `Sudah terbenam ${minutesText(now - set.value)} lalu`;
  return `Siang tersisa ${minutesText(set.value - now)}`;
});

const moonIllumination = computed(() => {
  const raw = additionalWeatherData.value?.moonIllumination;
  if (!raw) return null;
  return raw.includes('%') ? raw : `${raw}%`;
});
// weatherHelpers mengirim string "39.95%", bukan angka
const moonPct = computed(() => {
  const v = Number.parseFloat(String(moonIllumination.value ?? ''));
  return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
});

// ── Busur matahari: titik dihitung di kurva Bezier kuadrat yang sama dengan SVG
// viewBox 400x56 dengan elemen h-14 (56px): skala X & Y hampir sama, jadi tebal
// garis tidak melar. `vector-effect` tidak dipakai — bersama dasharray ia
// membuat Chrome menggambar potongan amber di tempat yang salah.
const ARC = { x0: 8, y0: 52, x1: 200, y1: -6, x2: 392, y2: 52, w: 400, h: 56 };

const sunPoint = computed(() => {
  const t = sunRatio.value;
  if (t === null) return null;
  const u = 1 - t;
  const x = u * u * ARC.x0 + 2 * u * t * ARC.x1 + t * t * ARC.x2;
  const y = u * u * ARC.y0 + 2 * u * t * ARC.y1 + t * t * ARC.y2;
  return { left: `${(x / ARC.w) * 100}%`, top: `${(y / ARC.h) * 100}%` };
});

const arcPath = `M${ARC.x0} ${ARC.y0} Q${ARC.x1} ${ARC.y1} ${ARC.x2} ${ARC.y2}`;

// Panjang kurva dihitung sendiri: `pathLength` bertabrakan dengan dasharray.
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
</script>

<template>
  <div
    v-api-marker:current-weather
    class="weather-card relative overflow-hidden rounded-[4px] border border-slate-200/70 shadow-sm dark:border-brand-navy-800"
  >
    <!-- SATU latar atmosfer untuk seluruh kartu, warnanya ikut kondisi.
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
    <!-- garis aksen di tepi atas, pola yang sama dengan kartu lain -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 z-10 h-[1.5px] bg-gradient-to-r from-transparent to-transparent"
      :class="tone.accent"
    />

    <div class="relative">
      <!-- ── A. Suhu — satu-satunya angka besar di kartu ini ──────────────── -->
      <div class="flex items-start gap-3.5 px-4 pb-4 pt-4">
        <div
          class="grid h-12 w-12 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,.6)] backdrop-blur-sm dark:shadow-none"
          :class="tone.badge"
        >
          <component :is="weatherIcon" class="h-6 w-6" :class="tone.anim" :stroke-width="1.9" />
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
          <!-- dulu satu baris teks abu; sekarang tiga chip supaya tidak kosong -->
          <div class="mt-2 flex flex-wrap items-center gap-1">
            <span class="rounded-md border border-white/70 bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300">
              Terasa <b class="font-black text-slate-700 dark:text-white">{{ weatherData.feelLike }}°</b>
            </span>
            <span class="rounded-md border border-white/70 bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300">
              Maks <b class="font-black text-slate-700 dark:text-white">{{ weatherData.tempMax }}°</b>
            </span>
            <span class="rounded-md border border-white/70 bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300">
              Min <b class="font-black text-slate-700 dark:text-white">{{ weatherData.tempMin }}°</b>
            </span>
          </div>
        </div>
      </div>

      <!-- ── B. Empat sel metrik: chip ikon ber-border + batang progres ───── -->
      <div class="grid grid-cols-2 gap-2 border-t border-slate-200/70 bg-white/85 p-2.5 sm:grid-cols-4 dark:border-brand-navy-800 dark:bg-brand-navy-950/85">
        <div
          v-for="m in metrics"
          :key="m.key"
          class="rounded-[4px] border border-slate-200/60 bg-slate-50/70 p-2.5 dark:border-brand-navy-800 dark:bg-brand-navy-900/60"
        >
          <div class="flex items-center gap-1.5">
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-md border" :class="m.chip">
              <component
                :is="m.icon"
                class="h-3.5 w-3.5"
                :stroke-width="2"
                :style="m.key === 'arah' ? { transform: `rotate(${arrowAngle}deg)`, transition: 'transform 400ms ease' } : undefined"
              />
            </span>
            <span class="truncate text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {{ m.label }}
            </span>
          </div>
          <p class="mt-1.5 flex items-baseline gap-1 leading-none">
            <span
              class="text-xl font-black tabular-nums"
              :class="m.value === '—' ? 'text-slate-300 dark:text-slate-600' : 'text-slate-800 dark:text-white'"
            >{{ m.value }}</span>
            <span v-if="m.unit" class="text-[10px] font-bold text-slate-400 dark:text-slate-500">{{ m.unit }}</span>
          </p>
          <div v-if="m.pct !== null" class="mt-2 h-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
            <div class="h-full rounded-full transition-[width] duration-700 ease-out" :class="m.bar" :style="{ width: `${m.pct}%` }" />
          </div>
          <p
            v-else-if="m.note"
            class="mt-2 truncate text-[9px] font-bold uppercase tracking-wider"
            :class="m.noteTone"
          >{{ m.note }}</p>
          <p v-else class="mt-2 h-1" />
        </div>
      </div>

      <!-- ── C. UV & bulan: dua panel kecil, bukan satu baris teks ────────── -->
      <div class="grid grid-cols-2 gap-2 border-t border-slate-200/70 bg-white/85 p-2.5 dark:border-brand-navy-800 dark:bg-brand-navy-950/85">
        <div :class="[card, uv.box, 'bg-white/70 dark:bg-brand-navy-900/60']">
          <div class="flex items-center gap-1.5">
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-amber-400/40 bg-amber-500/10 text-amber-500 dark:border-amber-400/30 dark:text-amber-300">
              <Sun class="wx-sun h-3.5 w-3.5" :stroke-width="2" />
            </span>
            <span class="truncate text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Indeks UV
            </span>
          </div>
          <p class="mt-1.5 flex items-baseline gap-1.5 leading-none">
            <span class="text-xl font-black tabular-nums text-slate-800 dark:text-white">{{ uv.value }}</span>
            <span class="truncate text-[10px] font-black uppercase tracking-wider" :class="uv.text">{{ uv.label }}</span>
          </p>
          <div class="mt-2 flex gap-1">
            <span
              v-for="(on, i) in uvPips"
              :key="i"
              class="h-1 flex-1 rounded-full"
              :class="on ? uv.bar : 'bg-slate-200/90 dark:bg-white/10'"
            />
          </div>
        </div>

        <div :class="[card, 'border-indigo-400/40 bg-white/70 dark:border-indigo-400/30 dark:bg-brand-navy-900/60']">
          <div class="flex items-center gap-1.5">
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-indigo-400/40 bg-indigo-500/10 text-indigo-500 dark:border-indigo-400/30 dark:text-indigo-300">
              <Moon class="h-3.5 w-3.5" :stroke-width="2" />
            </span>
            <span class="truncate text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Fase Bulan
            </span>
          </div>
          <p class="mt-1.5 flex items-baseline gap-1.5 leading-none">
            <span class="truncate text-[13px] font-black text-slate-800 dark:text-white">
              {{ additionalWeatherData?.moonPhase ?? '—' }}
            </span>
            <span v-if="moonIllumination !== null" class="text-[10px] font-bold tabular-nums text-slate-400 dark:text-slate-500">
              {{ moonIllumination }}
            </span>
          </p>
          <div class="mt-2 h-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
            <div class="h-full rounded-full bg-indigo-400/80" :style="{ width: `${moonPct}%` }" />
          </div>
        </div>
      </div>

      <!-- ── D. Matahari: satu blok utuh, bukan garis tipis ───────────────── -->
      <div class="border-t border-slate-200/70 bg-white/85 p-3 dark:border-brand-navy-800 dark:bg-brand-navy-950/85">
        <div class="w-full">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5">
              <span class="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-amber-400/40 bg-amber-500/10 text-amber-500 dark:border-amber-400/30 dark:text-amber-300">
                <Sun class="h-3.5 w-3.5" :stroke-width="2" />
              </span>
              <span class="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Matahari
              </span>
            </span>
            <span v-if="dayLength" class="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              Panjang hari <b class="font-black text-slate-700 dark:text-white">{{ dayLength }}</b>
            </span>
          </div>

          <div class="relative mt-2 h-14">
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

            <!-- penanda: ikon, bukan titik 7px — ini unit besar, bukan garis waktu -->
            <span
              v-if="sunPoint"
              class="absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-amber-400/70 bg-white text-amber-500 shadow-sm transition-[left,top] duration-700 ease-out dark:border-amber-300/50 dark:bg-brand-navy-900 dark:text-amber-300"
              :style="sunPoint"
            >
              <component :is="isDay ? Sun : Moon" class="h-3.5 w-3.5" :stroke-width="2" />
            </span>
          </div>

          <div class="mt-1.5 flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/10 px-2 py-1 text-[11px] font-bold text-amber-700 dark:border-amber-400/30 dark:text-amber-300">
              <Sunrise class="h-3.5 w-3.5" :stroke-width="2" />
              <span class="tabular-nums">{{ additionalWeatherData?.sunrise ?? '—' }}</span>
            </span>
            <span class="truncate text-[10px] font-semibold text-slate-400 dark:text-slate-500">{{ sunCaption }}</span>
            <span class="flex items-center gap-1.5 rounded-md border border-orange-400/40 bg-orange-500/10 px-2 py-1 text-[11px] font-bold text-orange-700 dark:border-orange-400/30 dark:text-orange-300">
              <span class="tabular-nums">{{ additionalWeatherData?.sunset ?? '—' }}</span>
              <Sunset class="h-3.5 w-3.5" :stroke-width="2" />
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
