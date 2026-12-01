const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1150, height: 950 } })).newPage();
  const tok = await (await fetch('http://localhost:5173/api/embed-token')).json();
  for (const city of ['DKI Jakarta', 'Semarang', 'Denpasar', 'Gorontalo']) {
    await p.goto(`http://localhost:5173/embed.html?widget=aviation-advisor&city=${encodeURIComponent(city)}&token=${tok.token}`, { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(7000);
    const r = await p.evaluate(() => {
      const t = document.body.innerText.replace(/\s+/g, ' ');
      return {
        tabs: [...document.querySelectorAll('.side-advisor-drawer button')].map(b => (b.textContent || '').trim()).filter(x => /^(KOMERSIAL|KARGO|SIGMET|PIREP)$/i.test(x)),
        judul: document.querySelector('.side-advisor-drawer h3')?.textContent.trim() || '-',
        banner: (t.match(/METAR \w{4}[^\n]{0,30}/) || ['(tidak ada)'])[0],
        contoh: /data contoh|DATA CONTOH/i.test(t),
      };
    });
    console.log(city.padEnd(12), '| tabs:', r.tabs.join(','), '| judul:', r.judul, '| banner:', r.banner.slice(0, 40), '| contoh:', r.contoh);
  }
  await b.close();
})().catch(e => console.log('ERR', e.message.slice(0, 300)));
