<script setup lang="ts">
// Kartu Pelabuhan & Pasut — sumber RESMI: dataweb.bmkg.go.id/maritim/fisp
// (dipilih pelabuhan terdekat dari koordinat kota di useBmkgWeather.loadPort).
// Atribusi "BMKG" wajib untuk pemakaian Open Data.
//
// Bentuk data: API maritim BMKG mengirim prakiraan PER JAM (24 titik hari ini),
// bukan lagi 4 slot ringkasan. Pasut ada di setiap titik (`tides`, meter) —
// basis lama hanya memberi high_tide/low_tide sekali sehari.
import { computed } from 'vue';
import {
  Anchor,
  Waves,
  Wind,
  Thermometer,
  Droplets,
  Eye,
  Sunrise,
  Sunset,
  Loader2,
} from 'lucide-vue-next';
import type { PortInfo } from '../composables/useBmkgWeather';
import { slotLabel, wibDateTime } from '../../lib/marine-derive.js';

const props = defineProps<{
  port: PortInfo | null;
  selectedCity?: string;
  loading?: boolean;
}>();

const slot = computed(() => props.port?.slot ?? null);

/** 24 titik per jam hari ini */
const hours = computed(() => props.port?.hours ?? []);
const tides = computed(() =>
  hours.value.map((s) => s.tides).filter((v): v is number => typeof v === 'number'));

/** pasang tertinggi & surut terendah hari ini + jam kejadiannya */
const tide = computed(() => {
  if (!tides.value.length) return null;
  const high = Math.max(...tides.value);
  const low = Math.min(...tides.value);
  const at = (v: number) => hours.value.find((s) => s.tides === v)?.time ?? null;
  return { high, low, highAt: at(high), lowAt: at(low) };
});

const visKm = computed(() => {
  const v = hours.value.map((s) => s.visibilityKm).filter((n): n is number => typeof n === 'number');
  return v.length ? `${Math.min(...v)}–${Math.max(...v)} km` : '-';
});

const metrics = computed(() => {
  const s = slot.value;
  if (!s) return [];
  return [
    { icon: Thermometer, label: 'Suhu', value: s.temp != null ? `${s.temp}°C` : '-', tone: 'text-rose-500 dark:text-rose-400' },
    { icon: Droplets, label: 'Kelembapan', value: s.humidity != null ? `${s.humidity}%` : '-', tone: 'text-blue-500 dark:text-blue-400' },
    { icon: Wind, label: 'Angin', value: `${s.windFrom ? `${s.windFrom} ` : ''}${s.windSpeed ?? '-'}${s.windGust != null ? `–${s.windGust}` : ''} kt`, tone: 'text-teal-500 dark:text-teal-400' },
    { icon: Eye, label: 'Jarak Pandang', value: visKm.value, tone: 'text-indigo-500 dark:text-indigo-400' },
  ];
});

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const fmtM = (v: number | null | undefined) => (v == null ? '-' : `${nf.format(v)} m`);
</script>

<template>
  <div class="rounded-[4px] border border-slate-200/60 dark:border-brand-navy-800 bg-white dark:bg-brand-navy-950/60 p-3" v-api-marker:port-tide>
    <div v-if="loading" class="flex items-center gap-2 py-3 text-[11px] text-slate-500">
      <Loader2 class="w-3.5 h-3.5 animate-spin" /> Memuat pelabuhan terdekat…
    </div>

    <div v-else-if="!port || !slot" class="flex flex-col items-center gap-1 py-3 text-center">
      <Anchor class="w-5 h-5 text-slate-400" />
      <p class="text-[12px] font-bold text-slate-700 dark:text-slate-200">Data pelabuhan belum tersedia</p>
      <p class="text-[10px] text-slate-500 leading-relaxed max-w-[240px]">
        Tidak ada pelabuhan terdekat untuk lokasi ini.
      </p>
    </div>

    <template v-else>
      <div class="flex items-start gap-2">
        <Anchor class="w-4 h-4 text-brand-cyan shrink-0 mt-0.5" />
        <div class="flex-1 min-w-0">
          <h4 class="text-xs font-bold text-slate-800 dark:text-white truncate">{{ port.name }}</h4>
          <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
            Kode {{ port.portId }} · {{ slot.weather || 'cuaca terpantau' }}
            <template v-if="slot.time"> · {{ slotLabel(slot) }}</template>
          </p>
        </div>
      </div>

      <!-- Gelombang per titik (bukan ringkasan harian) -->
      <div class="mt-3 flex items-center gap-2 flex-wrap">
        <span class="flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <Waves class="w-3 h-3" /> Gelombang {{ fmtM(slot.waveHeight) }} ({{ slot.waveCat || '-' }})
        </span>
      </div>

      <!-- Metrik -->
      <div class="grid grid-cols-2 gap-2 mt-3">
        <div v-for="m in metrics" :key="m.label" class="bg-slate-50/70 dark:bg-brand-navy-800/40 rounded-[4px] p-2">
          <div class="flex items-center gap-1">
            <component :is="m.icon" class="w-3 h-3" :class="m.tone" />
            <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{{ m.label }}</span>
          </div>
          <p class="text-[11px] font-bold text-slate-700 dark:text-slate-200 mt-0.5">{{ m.value }}</p>
        </div>
      </div>

      <!-- Pasut: tertinggi/terendah hari ini dari 24 titik per jam -->
      <div v-if="tide" class="mt-2 grid grid-cols-2 gap-2">
        <div class="bg-slate-50/70 dark:bg-brand-navy-800/40 rounded-[4px] p-2">
          <div class="flex items-center gap-1">
            <Sunrise class="w-3 h-3 text-amber-500 dark:text-amber-400" />
            <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Pasang</span>
          </div>
          <p class="text-[11px] font-bold text-slate-700 dark:text-slate-200 mt-0.5">
            {{ fmtM(tide.high) }} · {{ wibDateTime(tide.highAt)?.split(' ')[1] ?? '-' }}
          </p>
        </div>
        <div class="bg-slate-50/70 dark:bg-brand-navy-800/40 rounded-[4px] p-2">
          <div class="flex items-center gap-1">
            <Sunset class="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
            <span class="text-[9px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">Surut</span>
          </div>
          <p class="text-[11px] font-bold text-slate-700 dark:text-slate-200 mt-0.5">
            {{ fmtM(tide.low) }} · {{ wibDateTime(tide.lowAt)?.split(' ')[1] ?? '-' }}
          </p>
        </div>
      </div>
      <p v-else class="text-[9px] text-slate-400 dark:text-slate-500 mt-2 italic">
        Data pasut belum tersedia untuk pelabuhan ini.
      </p>

      <p class="text-[9px] text-slate-400 dark:text-slate-500 mt-2 leading-normal">
        Sumber BMKG dataweb — angin {{ slot.windSpeed ?? '-' }} kt dari {{ slot.windFrom || '-' }}, arus
        {{ slot.currentSpeed ?? '-' }} kt ke {{ slot.currentTo || '-' }}. Pasut = tertinggi/terendah hari ini.
      </p>
    </template>
  </div>
</template>
