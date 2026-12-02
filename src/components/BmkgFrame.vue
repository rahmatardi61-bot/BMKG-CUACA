<script setup lang="ts">
// Peta resmi BMKG di dalam iframe.
//
// Kenapa ada dua bentuk: tidak semua situs BMKG mengizinkan dirinya di-iframe.
// Diperiksa 2 Des 2026 (curl + Chrome):
//   maritim.bmkg.go.id/inawis   → 200, tanpa X-Frame-Options     → bisa
//   signature.bmkg.go.id/dwt    → 403 Cloudflare + X-Frame-Options: SAMEORIGIN
//   inasiam.bmkg.go.id          → 403 Cloudflare + X-Frame-Options: SAMEORIGIN
//
// Kalau tetap dipaksa, browser menampilkan kotak rusak. Jadi untuk yang menolak,
// kita tampilkan penjelasan + tombol buka di tab baru — bukan halaman error.
import { ExternalLink } from 'lucide-vue-next';

defineProps<{
  src: string;
  title: string;
  /** false = situsnya menolak di-iframe (header/CSP) → tampilkan tombol, bukan iframe */
  embeddable?: boolean;
}>();
</script>

<template>
  <div class="flex-grow w-full px-4 sm:px-6 lg:px-8 pb-8">
    <div class="mx-auto max-w-[1216px]">
      <!-- Bisa di-iframe: peta memenuhi layar -->
      <iframe
        v-if="embeddable !== false"
        :src="src"
        :title="title"
        class="w-full rounded-[4px] border border-slate-200/70 bg-slate-100 shadow-sm dark:border-white/[0.08] dark:bg-brand-navy-900"
        style="height: calc(100vh - 12rem); min-height: 520px"
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
        allow="fullscreen; geolocation"
      ></iframe>

      <!-- Menolak di-iframe -->
      <div
        v-else
        class="flex flex-col items-center justify-center gap-4 rounded-[4px] border border-slate-200/70 bg-white/70 px-6 py-16 text-center shadow-sm dark:border-white/[0.08] dark:bg-brand-navy-900/60"
      >
        <div class="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500">
          <ExternalLink class="h-5 w-5" :stroke-width="1.75" />
        </div>
        <div class="space-y-1.5">
          <p class="text-sm font-black text-slate-800 dark:text-white">
            {{ title }} dibuka di tab baru
          </p>
          <p class="mx-auto max-w-md text-[12px] font-medium leading-relaxed text-slate-500 dark:text-slate-400">
            Situs BMKG ini menolak ditampilkan di dalam halaman lain
            (<span class="font-mono text-[11px]">X-Frame-Options: SAMEORIGIN</span>),
            jadi tidak bisa dipasang sebagai peta di sini.
          </p>
        </div>
        <a
          :href="src"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-2 rounded-[4px] bg-blue-600 px-4 py-2 text-[11px] font-black uppercase tracking-wider text-white transition hover:bg-blue-700 dark:bg-brand-cyan dark:text-brand-navy-950 dark:hover:bg-brand-cyan/90"
        >
          Buka {{ title }}
          <ExternalLink class="h-3.5 w-3.5" :stroke-width="2.25" />
        </a>
      </div>
    </div>
  </div>
</template>
