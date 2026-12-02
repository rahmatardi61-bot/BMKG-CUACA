<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  Building2, TreePine, Waves, MapPin,
  Sun, ArrowDown, Moon, Cloud, Flag,
  ChevronLeft, ChevronRight, CornerUpRight
} from 'lucide-vue-next';
import { cityAnalysisMap } from '../data/mockData';
import { buildCityAnalysis } from '../services/analysisNarrative';
import { api } from '../services/bmkg/api';
import { CITY_COORDS } from '../../lib/cities.js';
import { forecastToHourly } from '../services/bmkg/adapters';
import { placeImage } from '../data/placeImage';
import type { WeatherData } from '../types/weather';

const props = defineProps<{
  selectedCity: string;
  weatherData?: WeatherData | null;
  /** koordinat wilayah dari BE; dipakai bila kota tidak ada di CITY_COORDS */
  lat?: number;
  lon?: number;
}>();

const emit = defineEmits<{
  (e: 'select-course', course: GolfCourse): void;
}>();

// ─── Types ────────────────────────────────────────────────────────────────────
interface HourlyForecast {
  time: string;
  isCurrent?: boolean;
  temp: number;
  windSpeed: number;
  windDirIcon: any;
  rain: number;
  icon: any;
}

interface GolfCourse {
  id: string | number;
  /** URL foto dari BE (kalau ada); kosong = pakai aset lokal */
  imageUrl?: string;
  /** nama aktivitas dari BE, mis. "YOGA", "PANAHAN" */
  venueActivities?: string[];
  name: string;
  distance: string;
  location: string;
  lat: number;
  lng: number;
  comfortIndex: 'Nyaman' | 'Cukup';
  comfortEmoji: string;
  rainWarning: string;
  uvWarning: string;
  hourly: HourlyForecast[];
  advisorType: 'land' | 'sea';
  colorKey: string;
  category: 'golf' | 'park' | 'beach' | 'heritage' | 'commercial' | 'nature';
  tags: string[];
}

// ─── Carousel State for Mobile ────────────────────────────────────────────────
const mobileIndex = ref(0);
const slideDir = ref<'left' | 'right'>('left');

const prevSlide = () => {
  if (mobileIndex.value === 0) return;
  slideDir.value = 'right';
  mobileIndex.value--;
};

const nextSlide = () => {
  const total = golfCourses.value.length;
  if (mobileIndex.value >= total - 1) return;
  slideDir.value = 'left';
  mobileIndex.value++;
};



// ── Touchscreen Swipe Handling ──────────────────────────────────────────────
const touchStartX = ref(0);
const touchEndX = ref(0);

const handleTouchStart = (e: TouchEvent) => {
  touchStartX.value = e.changedTouches[0].screenX;
};
const handleTouchEnd = (e: TouchEvent) => {
  touchEndX.value = e.changedTouches[0].screenX;
  handleSwipe();
};
const handleSwipe = () => {
  const threshold = 40;
  const diff = touchStartX.value - touchEndX.value;
  if (Math.abs(diff) > threshold) {
    if (diff > 0) {
      nextSlide();
    } else {
      prevSlide();
    }
  }
};

// Reset index on city change to avoid index out of bounds
import { watch } from 'vue';
watch(() => props.selectedCity, () => {
  mobileIndex.value = 0;
});

// ─── City advisor from cityAnalysisMap ────────────────────────────────────────
const cityAdvisor = computed(() => {
  if (!props.selectedCity) return null;
  // Narasi dinamis dari kondisi cuaca saat ini (live/mock); fallback: map statis lama
  if (props.weatherData) return buildCityAnalysis(props.weatherData, props.selectedCity);
  const lc = props.selectedCity.toLowerCase();
  if (cityAnalysisMap[props.selectedCity]) return cityAnalysisMap[props.selectedCity];
  if (lc.includes('jakarta') || lc.includes('gambir')) return cityAnalysisMap['DKI Jakarta'];
  if (lc.includes('surabaya') || lc.includes('gubeng')) return cityAnalysisMap['Surabaya'];
  if (lc.includes('bandung') || lc.includes('braga')) return cityAnalysisMap['Bandung'];
  if (lc.includes('medan') || lc.includes('sikambing')) return cityAnalysisMap['Medan'];
  if (lc.includes('semarang') || lc.includes('pandanaran')) return cityAnalysisMap['Semarang'];
  if (lc.includes('makassar') || lc.includes('mariso')) return cityAnalysisMap['Makassar'];
  if (lc.includes('palembang') || lc.includes('ilir barat')) return cityAnalysisMap['Palembang'];
  if (lc.includes('batam') || lc.includes('belian')) return cityAnalysisMap['Batam'];
  if (lc.includes('pekanbaru') || lc.includes('tampan')) return cityAnalysisMap['Pekanbaru'];
  if (lc.includes('denpasar') || lc.includes('bali') || lc.includes('kuta') || lc.includes('dauh puri')) return cityAnalysisMap['Denpasar'];
  return null;
});

const getAdvisorForCourse = (course: GolfCourse) => {
  const advisor = cityAdvisor.value;
  if (!advisor) return { label: 'Info Cuaca', text: `${course.rainWarning} ${course.uvWarning}` };
  if (course.advisorType === 'sea') return { label: advisor.sea.title, text: advisor.sea.desc };
  return { label: advisor.land.title, text: advisor.land.desc };
};

// ─── Color palette per card ───────────────────────────────────────────────────
const COLOR_MAP: Record<string, { topBar: string; icon: string; advisorBg: string; border: string }> = {
  blue:    { topBar: 'from-blue-500 via-blue-400 to-indigo-500',    icon: 'bg-blue-100 text-blue-600 dark:bg-blue-500/30 dark:text-blue-300',       advisorBg: 'bg-blue-50/80 dark:bg-blue-900/20 border-blue-100 dark:border-blue-500/10',       border: 'border-blue-200/60 dark:border-blue-500/10' },
  emerald: { topBar: 'from-emerald-500 via-green-400 to-teal-500',  icon: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/30 dark:text-emerald-300', advisorBg: 'bg-emerald-50/80 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-500/10', border: 'border-emerald-200/60 dark:border-emerald-500/10' },
  cyan:    { topBar: 'from-cyan-500 via-sky-400 to-blue-400',       icon: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-500/30 dark:text-cyan-300',         advisorBg: 'bg-cyan-50/80 dark:bg-cyan-900/20 border-cyan-100 dark:border-cyan-500/10',         border: 'border-cyan-200/60 dark:border-cyan-500/10' },
  amber:   { topBar: 'from-amber-500 via-yellow-400 to-orange-400', icon: 'bg-amber-100 text-amber-600 dark:bg-amber-500/30 dark:text-amber-300',     advisorBg: 'bg-amber-50/80 dark:bg-amber-900/20 border-amber-100 dark:border-amber-500/10',     border: 'border-amber-200/60 dark:border-amber-500/10' },
  purple:  { topBar: 'from-purple-500 via-violet-400 to-fuchsia-400', icon: 'bg-purple-100 text-purple-600 dark:bg-purple-500/30 dark:text-purple-300', advisorBg: 'bg-purple-50/80 dark:bg-purple-900/20 border-purple-100 dark:border-purple-500/10', border: 'border-purple-200/60 dark:border-purple-500/10' },
  rose:    { topBar: 'from-rose-500 via-pink-400 to-fuchsia-500',   icon: 'bg-rose-100 text-rose-600 dark:bg-rose-500/30 dark:text-rose-300',         advisorBg: 'bg-rose-50/80 dark:bg-rose-900/20 border-rose-100 dark:border-rose-500/10',         border: 'border-rose-200/60 dark:border-rose-500/10' },
  teal:    { topBar: 'from-teal-500 via-cyan-400 to-emerald-400',   icon: 'bg-teal-100 text-teal-600 dark:bg-teal-500/30 dark:text-teal-300',         advisorBg: 'bg-teal-50/80 dark:bg-teal-900/20 border-teal-100 dark:border-teal-500/10',         border: 'border-teal-200/60 dark:border-teal-500/10' },
  orange:  { topBar: 'from-orange-500 via-amber-400 to-yellow-400', icon: 'bg-orange-100 text-orange-600 dark:bg-orange-500/30 dark:text-orange-300', advisorBg: 'bg-orange-50/80 dark:bg-orange-900/20 border-orange-100 dark:border-orange-500/10', border: 'border-orange-200/60 dark:border-orange-500/10' },
  indigo:  { topBar: 'from-indigo-500 via-blue-400 to-violet-500',  icon: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/30 dark:text-indigo-300', advisorBg: 'bg-indigo-50/80 dark:bg-indigo-900/20 border-indigo-100 dark:border-indigo-500/10', border: 'border-indigo-200/60 dark:border-indigo-500/10' },
};
const getColor = (key: string) => COLOR_MAP[key] ?? COLOR_MAP.blue;

const getCategoryIcon = (category: GolfCourse['category']) => {
  if (category === 'beach') return Waves;
  if (category === 'park' || category === 'nature') return TreePine;
  if (category === 'heritage') return Flag;
  return Building2;
};

// ─── Golf courses computed ────────────────────────────────────────────────────
// Daftar POI = konten kurasi (tetap), tapi NILAI CUACANYA live dari
// df/forecast/coord per titik (lihat loadLivePoiWeather di bawah).
// ── Tempat dari BE (menggantikan daftar statis) ───────────────────────────
// Cuaca per tempat tetap dari /api/weather/forecast (live). Kalau BE gagal atau
// tidak ada tempat di radius kota ini, daftar statis di bawah dipakai apa adanya.
const venuePois = ref<GolfCourse[] | null>(null);
const getIconComponent = (weatherIcon: string, timeStr: string) => {
  const hr = parseInt(timeStr.split(':')[0]);
  const isNight = hr >= 18 || hr < 6;
  if (isNight && (weatherIcon === 'Sun' || weatherIcon === 'SunDim')) return Moon;
  return weatherIcon === 'Sun' ? Sun : (weatherIcon === 'SunDim' ? Sun : Cloud);
};

/** true = BE sudah menjawab dengan isi; selain itu kartu tidak dirender */
const venuesReady = computed(() => !!venuePois.value?.length);

const colorKeys = ['amber', 'blue', 'purple', 'emerald', 'orange', 'cyan', 'rose', 'teal'];

async function loadVenues(city: string) {
  venuePois.value = null;
  // Koordinat: dari daftar kota lokal, kalau tidak ada pakai koordinat BE.
  const coords = CITY_COORDS[city] ?? (props.lat != null && props.lon != null ? { lat: props.lat, lon: props.lon } : null);
  if (!coords) return; // tanpa koordinat: tidak ada yang bisa dicari
  try {
    const { venues } = await api.venuesNearby(coords.lat, coords.lon, 5000, 10);
    if (!venues?.length) return;
    venuePois.value = venues.map((v, i) => ({
      id: v.id,
      name: v.name,
      distance: `Radius • ${v.distanceKm ?? '-'} km`,
      location: v.address,
      lat: v.lat,
      lng: v.lng,
      comfortIndex: 'Cukup' as const,
      comfortEmoji: '😐',
      rainWarning: '',
      uvWarning: '',
      hourly: [],
      advisorType: 'land' as const,
      colorKey: colorKeys[i % colorKeys.length],
      category: 'commercial' as const,
      tags: v.activities,
      venueActivities: v.activities,
      imageUrl: placeImage(v.images?.[0]), // BE boleh kosong → gambar fallback yang sama dipakai drawer
    }));
  } catch {
    /* gagal: biarkan kosong, state kosong yang tampil */
  }
}

watch(() => props.selectedCity, (city) => { void loadVenues(city); }, { immediate: true });

/** Tempat = apa yang dikirim BE. Statis/mock tidak dipakai lagi. */
const staticPois = computed<GolfCourse[]>(() => venuePois.value ?? []);

// ─── Cuaca LIVE per titik POI (df/forecast/coord) ────────────────────────────
// Menimpa comfort/rain/uv/harian hasil hardcode; nilai statis tetap dipakai
// sebagai fallback selama request berjalan atau kalau request gagal.
const liveByPoi = ref<Record<string | number, Partial<GolfCourse>>>({});

const loadLivePoiWeather = async (pois: GolfCourse[]) => {
  const targets = pois.filter(p => p.lat !== 0 || p.lng !== 0);
  const out: Record<string | number, Partial<GolfCourse>> = {};
  await Promise.all(targets.map(async (p) => {
    try {
      const res = await api.forecast(p.lat, p.lng);
      const hourly = forecastToHourly(res);
      if (!hourly.length) return;
      // slot pertama grup hari ini = jam terdekat (aturan sama dgn strip web asli)
      const now = hourly[0];
      const rainPct = Math.max(...hourly.slice(0, 12).map(h => h.precipitation ?? 0));
      const st = (now.status || '').toLowerCase();
      const uv = /petir|hujan/.test(st) ? 2 : /berawan/.test(st) ? 5 : 8;
      const nyaman = now.temp <= 26;
      out[p.id] = {
        comfortIndex: nyaman ? 'Nyaman' : 'Cukup',
        comfortEmoji: now.temp <= 26 ? '😊' : now.temp <= 31 ? '😐' : '🥵',
        rainWarning: rainPct >= 60
          ? `Potensi hujan tinggi (${rainPct}%) dalam 12 jam ke depan — siapkan jas hujan.`
          : rainPct >= 30
            ? `Ada potensi hujan ringan (${rainPct}%) — pantau perubahan cuaca.`
            : `Tidak ada potensi hujan berarti (${rainPct}%) di sekitar lokasi ini.`,
        uvWarning: uv >= 8
          ? `Indeks UV tinggi (${now.temp}°C). Gunakan tabir surya & hindari paparan lama di siang hari.`
          : `Suhu ${now.temp}°C, angin ${now.windSpeed ?? '-'} km/jam — ${nyaman ? 'nyaman untuk aktivitas luar ruangan.' : 'cukup gerah, jaga hidrasi.'}`,
        hourly: hourly.slice(0, 4).map((h, i) => ({
          time: h.time,
          isCurrent: i === 0,
          temp: h.temp,
          windSpeed: h.windSpeed ?? 0,
          windDirIcon: ArrowDown,
          rain: (h.precipitation ?? 0) / 100,
          icon: getIconComponent(/cerah/i.test(h.status) && !/berawan/i.test(h.status) ? 'Sun' : 'Cloud', h.time),
        })),
      };
    } catch {
      /* fallback: nilai statis POI */
    }
  }));
  liveByPoi.value = out;
};

/** POI + nilai live (kalau sudah termuat) */
const golfCourses = computed<GolfCourse[]>(() =>
  staticPois.value.map(c => ({ ...c, ...(liveByPoi.value[c.id] ?? {}) })));

watch(staticPois, (list) => { void loadLivePoiWeather(list); }, { immediate: true });

// Computed active course for mobile carousel view
const activeMobileCourse = computed(() => {
  const courses = golfCourses.value;
  if (!courses || courses.length === 0) return null;
  return courses[mobileIndex.value] || courses[0];
});

const transitionName = computed(() =>
  slideDir.value === 'left' ? 'slide-left' : 'slide-right'
);

const getCourseImage = (course: GolfCourse) => {
  if (course.imageUrl) return course.imageUrl;
  const images: Record<string | number, string> = {
    // Jakarta
    101: '/monas.webp', // Monas
    102: '/royale_golf.webp', // Royale Golf
    103: '/senayan_park.webp', // SPARK
    // Surabaya
    201: '/taman_bungkul.webp', // Taman Bungkul
    202: '/ciputra_golf.webp', // Ciputra Golf
    203: '/tunjungan.webp', // Tunjungan
    // Bandung
    301: '/dago_golf.webp', // Dago Golf
    302: '/kawah_putih.webp', // Kawah Putih
    303: '/braga.webp', // Braga
    // Medan
    401: '/taman_cadika.webp', // Cadika
    402: '/royal_sumatra.webp', // Royal Sumatra
    403: '/pos_bloc.webp', // Pos Bloc
    // Semarang
    411: '/lawang_sewu.webp', // Lawang Sewu
    412: '/gombel_golf.webp', // Gombel
    413: '/kota_lama.webp', // Kota Lama
    // Makassar
    501: '/losari.webp', // Pantai Losari
    502: '/padi_valley.webp', // Padi Valley
    503: '/cpi.webp', // CPI
    // Palembang
    511: '/ampera.webp', // Ampera
    512: '/palembang_golf.webp', // Palembang Golf
    513: '/jakabaring.webp', // Jakabaring
    // Batam
    521: '/barelang.webp', // Barelang
    522: '/south_links.webp', // SouthLinks
    523: '/ocarina.webp', // Ocarina
    // Pekanbaru
    531: '/labersa.webp', // Labersa
    532: '/alam_mayang.webp', // Alam Mayang
    533: '/riau_creative.webp', // Creative Hub
    // Denpasar/Bali
    601: '/bali_golf.webp', // Bali Golf
    602: '/kuta_beach.webp', // Kuta
    603: '/beachwalk.webp', // Beachwalk
  };
  return placeImage(images[course.id]);
};

// Map specific tag categories to distinct, vibrant styling
const getTagClass = (tag: string) => {
  const t = tag.toLowerCase();
  
  // History & Education: Warm Amber
  if (t.includes('sejarah') || t.includes('edukasi') || t.includes('budaya') || t.includes('seni')) {
    return 'bg-amber-50/90 text-amber-600 border-amber-200/50 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20';
  }
  
  // Sports & Facilities: Cool Blue
  if (t.includes('olahraga') || t.includes('golf') || t.includes('fasilitas') || t.includes('publik')) {
    return 'bg-blue-50/90 text-blue-600 border-blue-200/50 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20';
  }
  
  // Premium & Lifestyle: Royal Purple
  if (t.includes('premium') || t.includes('resor') || t.includes('gaya hidup') || t.includes('belanja')) {
    return 'bg-purple-50/90 text-purple-600 border-purple-200/50 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20';
  }
  
  // Culinary: Sunset Rose
  if (t.includes('kuliner') || t.includes('makanan') || t.includes('restoran')) {
    return 'bg-rose-50/90 text-rose-600 border-rose-200/50 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20';
  }
  
  // Nature & Parks: Fresh Emerald/Green
  if (t.includes('taman') || t.includes('keluarga') || t.includes('alam') || t.includes('petualangan') || t.includes('sejuk')) {
    return 'bg-emerald-50/90 text-emerald-600 border-emerald-200/50 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20';
  }
  
  // Maritime & Water: Sky Cyan
  if (t.includes('bahari') || t.includes('surfing') || t.includes('sungai') || t.includes('sunset') || t.includes('danau') || t.includes('pantai')) {
    return 'bg-cyan-50/90 text-cyan-600 border-cyan-200/50 dark:bg-cyan-500/10 dark:text-cyan-400 dark:border-cyan-500/20';
  }
  
  // Photography & Communities: Creative Indigo
  if (t.includes('fotografi') || t.includes('pemandangan') || t.includes('road trip') || t.includes('komunitas')) {
    return 'bg-indigo-50/90 text-indigo-600 border-indigo-200/50 dark:bg-indigo-500/10 dark:text-indigo-400 dark:border-indigo-500/20';
  }
  
  // Fallback styling
  return 'bg-slate-50/90 text-slate-550 border-slate-200/40 dark:bg-slate-700/40 dark:text-slate-400 dark:border-slate-600/30';
};

// Open route on Google Maps
const openRoute = (course: GolfCourse) => {
  const query = `${course.name}, ${course.location}`;
  const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  window.open(url, '_blank');
};
</script>

<template>
  <div class="space-y-2.5" v-api-marker:around-activity>
    <!-- ── Header ───────────────────────────────────────────────────────────── -->
    <div class="flex items-center justify-between">
      <h3 class="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
        Aktivitas Sekitar
      </h3>
      <button
        type="button"
        class="group flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-600 hover:text-blue-700 dark:text-brand-cyan dark:hover:text-brand-cyan/80 transition-colors duration-300 cursor-pointer"
      >
        <span>Selengkapnya</span>
        <svg class="w-3 h-3 transform transition-transform group-hover:translate-x-0.5 duration-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12h14M12 5l7 7-7 7"/>
        </svg>
      </button>
    </div>

    <!-- ─── MOBILE VIEW: 1 Card Carousel ──────────────────────────────────── -->
    <div class="block md:hidden space-y-2">
      <div 
        class="relative w-full"
        @touchstart="handleTouchStart"
        @touchend="handleTouchEnd"
      >
        <!-- Prev button -->
        <button
          type="button"
          @click="prevSlide"
          :disabled="mobileIndex === 0"
          class="absolute left-1.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/90 dark:bg-brand-navy-800/90 border border-slate-200/60 dark:border-brand-navy-600/40 text-slate-500 hover:text-slate-700 dark:hover:text-slate-350 shadow-md opacity-60 hover:opacity-100 transition-all duration-200 disabled:opacity-0 disabled:pointer-events-none cursor-pointer"
        >
          <ChevronLeft class="w-4 h-4" />
        </button>

        <!-- Viewport -->
        <div class="w-full overflow-hidden relative" style="min-height: 180px;">
          <Transition :name="transitionName" mode="out-in">
            <div
              v-if="activeMobileCourse"
              :key="activeMobileCourse.id"
              @click="emit('select-course', activeMobileCourse)"
              class="rounded-[4px] overflow-hidden shadow-sm bg-white/75 dark:bg-brand-navy-900/65 backdrop-blur-md border w-full cursor-pointer hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-[transform,box-shadow,border-color] duration-300 ease-out transform-gpu"
              :class="getColor(activeMobileCourse.colorKey).border"
            >
              <!-- Gradient top strip -->
              <div class="h-[3px] w-full bg-gradient-to-r" :class="getColor(activeMobileCourse.colorKey).topBar"></div>
 
              <div class="p-3.5 px-4">
                <!-- Name + Location & Route Button Row -->
                <div class="flex items-center justify-between gap-2 mb-2.5">
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="w-8 h-8 rounded-[4px] flex items-center justify-center shrink-0" :class="getColor(activeMobileCourse.colorKey).icon">
                      <component :is="getCategoryIcon(activeMobileCourse.category)" class="w-4 h-4" />
                    </div>
                    <div class="min-w-0 flex-1">
                      <h4 class="text-[13px] font-bold text-slate-800 dark:text-white leading-tight line-clamp-1">
                        {{ activeMobileCourse.name }}
                      </h4>
                      <p class="text-[10px] text-slate-400 dark:text-slate-400 mt-0.5 flex items-center gap-0.5 min-w-0">
                        <MapPin class="w-2.5 h-2.5 shrink-0" />
                        <span class="truncate">{{ activeMobileCourse.distance }}</span>
                      </p>
                    </div>
                  </div>
                  
                  <!-- Route Button (Circular wrapper + Blue diamond + White CornerUpRight arrow) -->
                  <button 
                    type="button" 
                    @click.stop="openRoute(activeMobileCourse)"
                    class="w-8 h-8 rounded-full flex items-center justify-center bg-slate-50/80 dark:bg-brand-navy-950/40 hover:bg-blue-50 dark:hover:bg-brand-cyan/10 border border-slate-200/40 dark:border-brand-navy-800/40 shadow-sm transition-all duration-300 shrink-0 cursor-pointer active:scale-95 group/route"
                  >
                    <div class="w-4.5 h-4.5 rounded-[3px] bg-blue-600 dark:bg-brand-cyan rotate-45 flex items-center justify-center shadow-sm group-hover/route:bg-blue-700 dark:group-hover/route:bg-brand-cyan/85 transition-colors">
                      <CornerUpRight class="w-2.5 h-2.5 text-white dark:text-brand-navy-950 -rotate-45" />
                    </div>
                  </button>
                </div>
 
                <!-- Two Column Content Layout (Left: Premium Image, Right: Specs & Advisor) -->
                <div class="flex gap-3.5 items-start">
                  <!-- Left column: Premium Image (1x1 square) -->
                  <div class="w-[90px] h-[90px] shrink-0 rounded-[4px] overflow-hidden border border-slate-200/50 dark:border-slate-800/40 relative aspect-square">
                    <img 
                      :src="getCourseImage(activeMobileCourse)" 
                      :alt="activeMobileCourse.name" 
                      class="w-full h-full object-cover" 
                      loading="lazy"
                    />
                  </div>

                  <!-- Right column: Details -->
                  <div class="flex-1 min-w-0 space-y-1.5">
                    <!-- Comfort + Chips row -->
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 shrink-0"
                        :class="activeMobileCourse.comfortIndex === 'Nyaman'
                          ? 'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                          : 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'"
                      >
                        {{ activeMobileCourse.comfortIndex }} {{ activeMobileCourse.comfortEmoji }}
                      </span>
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-medium flex items-center gap-1 shrink-0"
                        :class="activeMobileCourse.advisorType === 'sea'
                          ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300 dark:border dark:border-sky-500/25'
                          : 'backdrop-blur-sm bg-white/60 text-slate-600 border border-slate-200/60 dark:bg-white/10 dark:text-slate-200 dark:border-white/15'"
                      >
                        <component :is="activeMobileCourse.advisorType === 'sea' ? Waves : TreePine" class="w-2.5 h-2.5" />
                        {{ activeMobileCourse.advisorType === 'sea' ? 'Pesisir' : 'Darat' }}
                      </span>
                    </div>

                    <!-- Advisor box from cityAnalysisMap (clamped to 2 lines for perfect mobile display) -->
                    <div class="rounded-[4px] p-2 border space-y-0.5" :class="getColor(activeMobileCourse.colorKey).advisorBg">
                      <p class="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400/80 leading-none">
                        {{ getAdvisorForCourse(activeMobileCourse).label }}
                      </p>
                      <p class="text-[10px] text-slate-650 dark:text-slate-200 leading-normal line-clamp-2">
                        {{ getAdvisorForCourse(activeMobileCourse).text }}
                      </p>
                    </div>
                  </div>
                </div>

                <!-- Tags & Real-time Weather Info Row -->
                <div class="flex items-center justify-between gap-2 mt-2.5">
                  <!-- Category Tags (Positioned below image block, memanjang ke kanan) -->
                  <div class="flex flex-wrap gap-1">
                    <span
                      v-for="tag in activeMobileCourse.tags"
                      :key="tag"
                      class="px-1.5 py-0.5 rounded text-[9px] font-semibold border tracking-wide transition-colors"
                      :class="getTagClass(tag)"
                    >
                      {{ tag }}
                    </span>
                  </div>

                  <!-- Weather Info (Temp + Icon) -->
                  <div 
                    v-if="activeMobileCourse.hourly && activeMobileCourse.hourly.length"
                    class="flex items-center gap-1 px-2 py-0.5 rounded-lg backdrop-blur-sm bg-white/60 dark:bg-white/10 border border-slate-200/50 dark:border-white/15 text-slate-600 dark:text-slate-200 text-[10px] font-extrabold shrink-0 shadow-sm"
                  >
                    <component 
                      :is="activeMobileCourse.hourly.find(h => h.isCurrent)?.icon || activeMobileCourse.hourly[1]?.icon || activeMobileCourse.hourly[0]?.icon" 
                      class="w-3.5 h-3.5 text-amber-500 dark:text-brand-cyan" 
                    />
                    <span>{{ activeMobileCourse.hourly.find(h => h.isCurrent)?.temp ?? activeMobileCourse.hourly[1]?.temp ?? activeMobileCourse.hourly[0]?.temp }}°C</span>
                  </div>
                </div>
              </div>
            </div>
          </Transition>
        </div>
 
        <!-- Next button -->
        <button
          type="button"
          @click="nextSlide"
          :disabled="mobileIndex >= golfCourses.length - 1"
          class="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/90 dark:bg-brand-navy-800/90 border border-slate-200/60 dark:border-brand-navy-600/40 text-slate-500 hover:text-slate-700 dark:hover:text-slate-350 shadow-md opacity-60 hover:opacity-100 transition-all duration-200 disabled:opacity-0 disabled:pointer-events-none cursor-pointer"
        >
          <ChevronRight class="w-4 h-4" />
        </button>
      </div>
 
    </div>

    <!-- State kosong = tampilan default (juga selama fetch). Kartu hanya bila ada isi. -->
    <div v-if="!venuesReady" class="px-3.5 py-6 rounded-[4px] border border-dashed border-slate-300 dark:border-slate-700 text-center">
      <p class="text-[12px] font-bold text-slate-600 dark:text-slate-300">
        Belum ada tempat terdaftar di sekitar kota ini
      </p>
      <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
        Data tempat berasal dari layanan kami. Coba pilih kota lain atau perluas radius.
      </p>
    </div>

    <!-- ─── DESKTOP VIEW: Multi-Card Flex Row (MD and up) ──────────────────── -->
    <div v-if="venuesReady" class="hidden md:block relative w-full">
      <!-- Scrollable row -->
      <div
        ref="desktopScroll"
        class="flex flex-row gap-3.5 w-full overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-1.5 px-0"
      >
        <div
          v-for="course in golfCourses"
          :key="course.id"
          @click="emit('select-course', course)"
          class="snap-start shrink-0 w-[425px] rounded-[4px] overflow-hidden shadow-sm bg-white/75 dark:bg-brand-navy-900/65 backdrop-blur-md border cursor-pointer group"
          :class="getColor(course.colorKey).border"
        >
          <!-- Gradient top strip -->
          <div class="h-[3px] w-full bg-gradient-to-r" :class="getColor(course.colorKey).topBar"></div>
   
          <div class="p-3.5">
            <!-- Name + Location & Route Button Row -->
            <div class="flex items-center justify-between gap-2 mb-2.5">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  class="w-8 h-8 rounded-[4px] flex items-center justify-center shrink-0"
                  :class="getColor(course.colorKey).icon"
                >
                  <component :is="getCategoryIcon(course.category)" class="w-4 h-4" />
                </div>
                <div class="min-w-0 flex-1">
                  <h4 class="text-[13px] font-bold text-slate-800 dark:text-white leading-tight line-clamp-1">
                    {{ course.name }}
                  </h4>
                  <p class="text-[10px] text-slate-400 dark:text-slate-400 mt-0.5 flex items-center gap-0.5 min-w-0">
                    <MapPin class="w-2.5 h-2.5 shrink-0" />
                    <span class="truncate">{{ course.distance }}</span>
                  </p>
                </div>
              </div>
              
              <!-- Route Button (Circular wrapper + Blue diamond + White CornerUpRight arrow) -->
              <button 
                type="button" 
                @click.stop="openRoute(course)"
                class="w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm bg-white/60 dark:bg-white/10 hover:bg-blue-50 dark:hover:bg-brand-cyan/10 border border-slate-200/50 dark:border-white/15 shadow-sm transition-all duration-300 shrink-0 cursor-pointer active:scale-95 group/route"
              >
                <div class="w-4.5 h-4.5 rounded-[3px] bg-blue-600 dark:bg-brand-cyan rotate-45 flex items-center justify-center shadow-sm group-hover/route:bg-blue-700 dark:group-hover/route:bg-brand-cyan/85 transition-colors">
                  <CornerUpRight class="w-2.5 h-2.5 text-white dark:text-brand-navy-950 -rotate-45" />
                </div>
              </button>
            </div>
  
            <!-- Two Column Content Layout (Left: Premium Image, Right: Specs & Advisor) -->
            <div class="flex gap-3.5 items-start">
              <!-- Left column: Premium Image (1x1 square) -->
              <div class="w-[95px] h-[95px] shrink-0 rounded-[4px] overflow-hidden border border-slate-200/50 dark:border-slate-800/40 relative aspect-square">
                <img 
                  :src="getCourseImage(course)" 
                  :alt="course.name" 
                  class="w-full h-full object-cover" 
                  loading="lazy"
                />
              </div>
  
              <!-- Right column: Details -->
              <div class="flex-1 min-w-0 space-y-2">
                <!-- Comfort + Chips row -->
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 shrink-0"
                    :class="course.comfortIndex === 'Nyaman'
                      ? 'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                      : 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'"
                  >
                    {{ course.comfortIndex }} {{ course.comfortEmoji }}
                  </span>
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-medium flex items-center gap-1 shrink-0"
                    :class="course.advisorType === 'sea'
                      ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300 dark:border dark:border-sky-500/25'
                      : 'backdrop-blur-sm bg-white/60 text-slate-600 border border-slate-200/60 dark:bg-white/10 dark:text-slate-200 dark:border-white/15'"
                  >
                    <component :is="course.advisorType === 'sea' ? Waves : TreePine" class="w-2.5 h-2.5" />
                    {{ course.advisorType === 'sea' ? 'Pesisir' : 'Darat' }}
                  </span>
                </div>
  
                <!-- Advisor box from cityAnalysisMap -->
                <div
                  class="rounded-[4px] p-2.5 border space-y-0.5"
                  :class="getColor(course.colorKey).advisorBg"
                >
                  <p class="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400/80 leading-none">
                    {{ getAdvisorForCourse(course).label }}
                  </p>
                  <p class="text-[11px] text-slate-650 dark:text-slate-200 leading-relaxed line-clamp-2">
                    {{ getAdvisorForCourse(course).text }}
                  </p>
                </div>
              </div>
            </div>
  
            <!-- Tags & Real-time Weather Info Row -->
            <div class="flex items-center justify-between gap-2 mt-2.5">
              <!-- Category Tags (Positioned below image block, memanjang ke kanan) -->
              <div class="flex flex-wrap gap-1">
                <span
                  v-for="tag in course.tags"
                  :key="tag"
                  class="px-1.5 py-0.5 rounded text-[9px] font-semibold border tracking-wide transition-colors"
                  :class="getTagClass(tag)"
                >
                  {{ tag }}
                </span>
              </div>

              <!-- Weather Info (Temp + Icon) -->
              <div 
                v-if="course.hourly && course.hourly.length"
                class="flex items-center gap-1 px-2 py-0.5 rounded-lg backdrop-blur-sm bg-white/60 dark:bg-white/10 border border-slate-200/50 dark:border-white/15 text-slate-600 dark:text-slate-200 text-[10px] font-extrabold shrink-0 shadow-sm"
              >
                <component 
                  :is="course.hourly.find(h => h.isCurrent)?.icon || course.hourly[1]?.icon || course.hourly[0]?.icon" 
                  class="w-3.5 h-3.5 text-amber-500 dark:text-brand-cyan" 
                />
                <span>{{ course.hourly.find(h => h.isCurrent)?.temp ?? course.hourly[1]?.temp ?? course.hourly[0]?.temp }}°C</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Slide left transition */
.slide-left-enter-active,
.slide-left-leave-active {
  transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
}
.slide-left-enter-from { transform: translateX(30px); opacity: 0; }
.slide-left-leave-to   { transform: translateX(-30px); opacity: 0; }

/* Slide right transition */
.slide-right-enter-active,
.slide-right-leave-active {
  transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
}
.slide-right-enter-from { transform: translateX(-30px); opacity: 0; }
.slide-right-leave-to   { transform: translateX(30px); opacity: 0; }
</style>
