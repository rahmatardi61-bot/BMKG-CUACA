// ═══════════════════════════════════════════════════════════════════════════
// Turunan dari METAR untuk drawer penerbangan: kartu parameter, kategori,
// skor risiko, dan satu kalimat ringkasan.
//
// ATURAN: tidak ada angka baru di sini. Semua nilai dibaca dari hasil
// parseMetar(). Satu-satunya yang "dihitung" adalah status, skor risiko, dan
// ringkasan — itu memang tugas kita, dan ditandai sebagai turunan di
// docs/api-contract.md. Ambang status ditulis terbuka di bawah supaya bisa
// ditinjau, bukan disembunyikan di dalam template.
// ═══════════════════════════════════════════════════════════════════════════

const WX_ID = {
  TS: 'thunderstorm', TSRA: 'thunderstorm + hujan', TRA: 'hujan lebat',
  RA: 'hujan', '-RA': 'hujan ringan', '+RA': 'hujan lebat', SHRA: 'hujan lokal',
  DZ: 'gerimis', BR: 'kabut tipis', FG: 'kabut', HZ: 'kabut asap', FU: 'asap',
  VA: 'abu vulkanik', SN: 'salju', GR: 'hujan es', SQ: 'squall',
};

/** Terjemahan kode cuaca OPMET; kalau tidak dikenal, kodenya ditampilkan apa adanya. */
export function weatherLabel(code) {
  return WX_ID[code] ?? code;
}

/** aman / waspada / siaga / bahaya — ambangnya milik kita, bukan BMKG. */
function statusVis(visibilityM, orMore) {
  if (visibilityM == null) return 'aman';
  if (orMore || visibilityM >= 8000) return 'aman';
  if (visibilityM >= 5000) return 'waspada';
  if (visibilityM >= 1600) return 'siaga';
  return 'bahaya';
}

function statusCeiling(ceilingFt) {
  if (ceilingFt == null) return 'aman';
  if (ceilingFt > 3000) return 'aman';
  if (ceilingFt >= 1000) return 'waspada';
  if (ceilingFt >= 500) return 'siaga';
  return 'bahaya';
}

function statusWind(speedKt, gustKt) {
  const peak = Math.max(speedKt ?? 0, gustKt ?? 0);
  if (peak >= 25) return 'bahaya';
  if (peak >= 20) return 'siaga';
  if (peak >= 12) return 'waspada';
  return 'aman';
}

/** 0–100. Basis dari kategori, ditambah angin/gust/petir/visibilitas buruk. */
export function riskScore(metar) {
  // Kategori null = stasiun tidak melaporkan visibilitas/awan. Skor tidak
  // boleh terlihat aman hanya karena datanya tidak ada.
  const base = { VFR: 10, MVFR: 35, IFR: 65, LIFR: 85 }[metar.category] ?? 50;
  const peak = Math.max(metar.wind?.speedKt ?? 0, metar.wind?.gustKt ?? 0);
  let extra = 0;
  if (peak >= 25) extra += 10;
  else if (peak >= 15) extra += 5;
  if ((metar.weather ?? []).some((w) => w.includes('TS'))) extra += 10;
  if (metar.visibilityM != null && metar.visibilityM < 3000) extra += 5;
  return Math.min(100, base + extra);
}

export function riskLevel(score) {
  if (score <= 25) return 'Rendah';
  if (score <= 50) return 'Sedang';
  if (score <= 75) return 'Tinggi';
  return 'Bahaya';
}

/** Selisih menit antara `observedAt` (UTC, "YYYY-MM-DD HH:mm:ss") dan sekarang. */
export function ageMinutes(observedAt, now = Date.now()) {
  if (!observedAt) return null;
  const t = Date.parse(String(observedAt).replace(' ', 'T') + 'Z');
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((now - t) / 60000));
}

/** "2026-11-30 08:30:00" (UTC) → "30/11 15:30 WIB" (dengan tanggal, untuk prakiraan). */
export function timeWibDay(isoUtc) {
  if (!isoUtc) return null;
  const t = Date.parse(String(isoUtc).replace(' ', 'T') + 'Z');
  if (Number.isNaN(t)) return null;
  const wib = new Date(t + 7 * 3600_000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mi = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${mi} WIB`;
}

/** "2026-11-30 08:30:00" (UTC) → "15:30 WIB". */
export function timeWib(observedAt) {
  if (!observedAt) return null;
  const t = Date.parse(String(observedAt).replace(' ', 'T') + 'Z');
  if (Number.isNaN(t)) return null;
  const wib = new Date(t + 7 * 3600_000);
  return `${String(wib.getUTCHours()).padStart(2, '0')}:${String(wib.getUTCMinutes()).padStart(2, '0')} WIB`;
}

const nf = new Intl.NumberFormat('id-ID');

const cloudText = (clouds = []) =>
  clouds.map((c) => (c.baseFt == null ? c.cover : `${c.cover} ${nf.format(c.baseFt)} ft`)).join(' · ');

/**
 * Kelompok perubahan TAF → kalimat prakiraan. Ini satu-satunya tempat di UI
 * yang boleh menyebut "prakiraan": isinya memang dari TAF BMKG, bukan tebakan.
 * @param {ReturnType<import('./taf.js').parseTaf>} taf
 */
export function describeTaf(taf) {
  if (!taf?.changes?.length) return [];
  return taf.changes.map((c) => {
    const bits = [];
    if (c.weather?.length) bits.push(c.weather.map((w) => `${weatherLabel(w)} (${w})`).join(', '));
    if (c.visibilityM != null) bits.push(`jarak pandang ${nf.format(c.visibilityM)} m`);
    if (c.clouds?.length) bits.push(`awan ${cloudText(c.clouds)}`);
    if (c.ceilingFt != null) bits.push(`ceiling ${nf.format(c.ceilingFt)} ft`);
    if (c.wind) bits.push(`angin ${c.wind.variable ? 'VRB' : `${c.wind.dirDeg}°`} ${c.wind.speedKt} kt`);

    const kind = c.probability ? `${c.probability} ${c.kind}` : c.kind;
    const bahaya = (c.weather ?? []).some((w) => w.includes('TS')) || (c.visibilityM != null && c.visibilityM < 1600);
    return {
      status: bahaya ? 'danger' : c.kind === 'BECMG' || c.kind === 'FM' ? 'info' : 'warning',
      text: `Prakiraan ${kind} ${timeWibDay(c.from)}–${timeWibDay(c.to)}: ${bits.join(', ')}.`,
    };
  });
}

/**
 * Ubah hasil parseMetar → hal-hal yang ditampilkan drawer.
 * @param {ReturnType<import('./metar.js').parseMetar>} metar
 */
export function deriveAviation(metar) {
  if (!metar) return null;

  const vis = metar.visibilityM;
  const parameters = [
    {
      label: 'Visibilitas Landas',
      value: vis == null ? 'Tidak dilaporkan' : `${nf.format(vis)} m${metar.visibilityOrMore ? ' atau lebih' : ''}`,
      status: statusVis(vis, metar.visibilityOrMore),
    },
    {
      label: 'Angin',
      value: metar.wind && metar.wind.speedKt === 0 && !metar.wind.gustKt
        ? 'Tenang (0 kt)'
        : metar.wind
        ? [
            metar.wind.variable ? 'Arah berubah (VRB)' : `${metar.wind.dirDeg}°`,
            `${metar.wind.speedKt} kt`,
            metar.wind.gustKt ? `gust ${metar.wind.gustKt} kt` : '',
            metar.wind.dirFromDeg != null ? `(variasi ${metar.wind.dirFromDeg}°–${metar.wind.dirToDeg}°)` : '',
          ].filter(Boolean).join(' · ')
        : 'Tidak dilaporkan',
      status: statusWind(metar.wind?.speedKt, metar.wind?.gustKt),
    },
    {
      label: 'Ceiling',
      value: metar.ceilingFt == null
        ? 'Tidak ada BKN/OVC'
        : `${nf.format(metar.ceilingFt)} ft`,
      status: statusCeiling(metar.ceilingFt),
    },
    {
      label: 'Suhu / Titik Embun',
      value: `${metar.tempC ?? '–'}° / ${metar.dewpointC ?? '–'}°C`,
      status: 'aman',
    },
    {
      label: 'Tekanan (QNH)',
      value: metar.qnhHpa == null ? 'Tidak dilaporkan' : `${metar.qnhHpa} hPa`,
      status: 'aman',
    },
  ];

  // Awanku ditampilkan apa adanya dari laporan (bukan diterjemahkan jadi "cerah").
  if (metar.clouds?.length) {
    parameters.push({
      label: 'Awan',
      value: metar.clouds
        .map((c) => (c.baseFt == null ? c.cover : `${c.cover} ${nf.format(c.baseFt)} ft`))
        .join(' · '),
      status: statusCeiling(metar.ceilingFt),
    });
  }

  if (metar.weather?.length) {
    parameters.push({
      label: 'Cuaca',
      value: `${metar.weather.map((w) => `${weatherLabel(w)} (${w})`).join(', ')}`,
      status: metar.weather.some((w) => w.includes('TS')) ? 'bahaya' : 'waspada',
    });
  }

  const score = riskScore(metar);
  const ringkas = [
    metar.wind
      ? metar.wind.speedKt === 0 && !metar.wind.gustKt
        ? 'angin tenang'
        : `angin ${metar.wind.variable ? 'VRB' : `${metar.wind.dirDeg}°`} ${metar.wind.speedKt} kt`
      : null,
    vis == null ? null : `jarak pandang ${nf.format(vis)} m`,
    metar.clouds?.length ? `awan ${metar.clouds.map((c) => (c.baseFt == null ? c.cover : `${c.cover} ${nf.format(c.baseFt)} ft`)).join(', ')}` : null,
    metar.tempC == null ? null : `suhu ${metar.tempC}°C`,
    metar.qnhHpa == null ? null : `QNH ${metar.qnhHpa} hPa`,
  ].filter(Boolean).join(', ');

  // Pengganti teks "Status Cuaca" pada sektor yang sumbernya METAR. Semua di
  // bawah ini berasal dari laporan yang sama — tidak ada prakiraan, karena
  // prakiraan baru masuk lewat TAF (tahap berikutnya).
  const advisories = [{ status: 'info', text: `Laporan resmi apa adanya: ${metar.raw}` }];
  if (metar.category == null) {
    advisories.push({
      status: 'warning',
      text: 'Stasiun tidak melaporkan visibilitas maupun awan pada laporan terakhir (tanda "////"), jadi kategori penerbangan tidak bisa ditentukan.',
    });
  }
  if ((metar.weather ?? []).some((w) => w.includes('TS'))) {
    advisories.unshift({ status: 'danger', text: 'Thunderstorm tercatat pada laporan terakhir (kode TS).' });
  }
  if (metar.category !== 'VFR') {
    advisories.push({
      status: metar.category === 'MVFR' ? 'warning' : 'danger',
      text: `Kategori ${metar.category} menurut ambang yang kita pakai (visibilitas & ceiling), bukan kategori resmi BMKG.`,
    });
  }
  if (metar.trend === 'NOSIG') {
    advisories.push({ status: 'safe', text: 'Laporan menyebut NOSIG: tidak ada perubahan signifikan yang diperkirakan.' });
  } else if (metar.trend) {
    advisories.push({
      status: 'info',
      text: `Laporan menyebut ${metar.trend}: perubahan diperkirakan. Rincian prakiraan belum tersedia di layanan ini.`,
    });
  }

  return {
    category: metar.category,
    riskScore: score,
    riskLevel: riskLevel(score),
    parameters,
    advisories,
    description: `METAR ${metar.station}: ${ringkas}. ${metar.category ? `Kategori ${metar.category}.` : 'Kategori tidak bisa ditentukan (data tidak lengkap).'}`,
  };
}
