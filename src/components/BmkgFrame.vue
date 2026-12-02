<script setup lang="ts">
// Peta resmi BMKG per tab, dipasang sebagai iframe.
//
// Status 2 Des 2026 (diperiksa curl + Chrome berjendela):
//   maritim.bmkg.go.id/inawis   200, tanpa X-Frame-Options → tampil
//   signature.bmkg.go.id/dwt    403 Cloudflare + SAMEORIGIN → belum tampil
//   inasiam.bmkg.go.id          403 Cloudflare + SAMEORIGIN → belum tampil
//
// Kalau nanti IP/domain kita diizinkan BMKG, iframe ini langsung hidup —
// TIDAK ADA yang perlu diubah di kode.
//
// Kenapa tanpa deteksi gagal: frame cross-origin tidak bisa dibaca isinya, dan
// event `load` tetap menyala untuk halaman yang ditolak (diukur ~5,4 detik,
// sementara peta yang benar-benar jalan malah belum selesai). Deteksi otomatis
// hanya akan menebak. Jadi iframe tetap dipasang, dengan tombol buka-tab-baru
// yang selalu tersedia sebagai jalan keluar.
import { ExternalLink } from 'lucide-vue-next';

defineProps<{
  src: string;
  title: string;
}>();
</script>

<template>
  <div class="flex-grow w-full px-4 sm:px-6 lg:px-8 pb-8">
    <div class="mx-auto max-w-[1216px]">
      <!-- Jalan keluar: selalu ada, tidak menunggu deteksi apa pun -->
      <div class="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Peta resmi BMKG.
          <span class="text-slate-400 dark:text-slate-500">
            Kalau tidak tampil, buka langsung di tab baru.
          </span>
        </p>
        <a
          :href="src"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 rounded-[4px] border border-slate-200/80 bg-white/70 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-600 transition hover:border-blue-500/40 hover:text-blue-600 dark:border-white/[0.08] dark:bg-brand-navy-900/60 dark:text-slate-300 dark:hover:border-brand-cyan/40 dark:hover:text-brand-cyan"
        >
          Buka {{ title }}
          <ExternalLink class="h-3 w-3" :stroke-width="2.25" />
        </a>
      </div>

      <iframe
        :src="src"
        :title="title"
        class="block h-[calc(100vh-13rem)] min-h-[420px] w-full rounded-[4px] border border-slate-200/70 bg-slate-100 shadow-sm dark:border-white/[0.08] dark:bg-brand-navy-900"
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
        allow="fullscreen; geolocation; clipboard-write"
      ></iframe>
    </div>
  </div>
</template>
