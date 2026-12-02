const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('bmkg.auth.session', JSON.stringify({ user: 'dev', exp: Date.now() + 864e5 })));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  const state = async (label) => {
    const s = await p.evaluate(() => ({
      path: location.pathname,
      heading: (document.querySelector('h1,h2')?.textContent || '').trim().slice(0, 30),
      activeMenu: [...document.querySelectorAll('a')].filter(a => /border-l-4/.test(a.className)).map(a => a.textContent.trim()).join('|'),
      iframe: document.querySelector('iframe')?.src || null,
      hasMaint: /Pemeliharaan Sistem/.test(document.body.innerText),
    }));
    console.log(`${label.padEnd(26)} path=${s.path.padEnd(14)} iframe=${s.iframe ? 'ada' : '-'} maint=${s.hasMaint} active=${s.activeMenu || '-'}`);
  };
  await p.goto('http://localhost:5173/?apimarker=0', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3000);
  await state('awal /');
  // klik menu di drawer mobile: buka drawer via toggle, lalu klik
  for (const tab of ['Weather for Traffic', 'Penerbangan', 'Maritim', 'Beranda']) {
    await p.click('#nav-drawer-toggle-desktop');
    await p.waitForTimeout(400);
    await p.click(`#nav-tab-drawer-${tab.toLowerCase().replace(/ /g, '-')}`);
    await p.waitForTimeout(tab === 'Maritim' ? 4000 : 1200);
    await state('klik ' + tab);
  }
  // refresh di /penerbangan
  await p.goto('http://localhost:5173/penerbangan', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2500);
  await state('refresh /penerbangan');
  // back button
  await p.goBack(); await p.waitForTimeout(1500);
  await state('tombol back');
  console.log('error halaman:', errs.length ? errs[0] : '-');
  await p.screenshot({ path: '/tmp/route-refresh.png' });
  await b.close();
})();
