// WCAG 2.1 AA text contrast, on every screen staff use (Jeff, 2026-12-04:
// "the faint red text over black is hard to read for my staff").
//
// axe-core's color-contrast rule runs over each desktop view, the mobile
// screens and the importer tabs, at normal AND Large text. It must find
// nothing. The audit that started this found 152 failures: --red (#AD2B2B)
// used as text on navy (1.9–2.7:1), white counts on amber badges (2.2),
// white on the green Resolve buttons (3.0), dim avatar colours, and the light
// apps' grey helper text.
//
// Report and print documents are white pages built for clients; they are
// not shown here and are not part of this test.
//
// If this fails: the message lists each element, its two colours and the
// ratio. Use the text-safe tokens (--red-tx, --green-tx, --amber-tx, --sky-tx
// on the dark desktop; the darker greys on mobile and the importer) rather
// than the fill colours.
const path = require('path');
const AXE = path.join(__dirname, '..', 'node_modules', 'axe-core', 'axe.min.js');

async function audit(page, label) {
  await page.addScriptTag({ path: AXE }).catch(() => {});
  const res = await page.evaluate(async () => {
    // A toast that is fading out (showToast sets opacity 0, then removes it
    // 400ms later) blends into the page mid-fade; it is leaving, not being
    // read. One still fully shown is audited like anything else.
    document.querySelectorAll('[role="status"]').forEach(t => { if (t.style.opacity === '0') t.remove(); });
    const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations'] });
    const out = [];
    for (const v of r.violations) for (const n of v.nodes) {
      const d = (n.any[0] || {}).data || {};
      out.push(`${n.target.join(' ')} ${(n.html||'').slice(0,90).replace(/\s+/g,' ')} — ${d.fgColor} on ${d.bgColor} = ${d.contrastRatio}:1 (needs ${d.expectedContrastRatio})`);
    }
    return out;
  });
  return res.map(s => `[${label}] ${s}`);
}

const VIEWS = ['dashboard', 'projects', 'master', 'interactions', 'followups', 'hotline', 'outreach',
  'commitments', 'comments', 'tribal', 'deliverables', 'meetings', 'issues', 'parcels', 'team', 'reports', 'settings'];

module.exports = {
  name: 'contrast — WCAG AA text contrast on every view, normal and Large text',
  async run({ t }) {
    t.seed();
    const bad = [];

    for (const size of ['normal', 'large']) {
      const app = await t.open('index.html', { email: 'putzke@demo.test' });
      try {
        await app.ready();
        await app.page.evaluate(sz => { if (sz === 'large') localStorage.setItem('cc_text_size', 'large'); else localStorage.removeItem('cc_text_size'); ccApplyTextSize(); }, size);
        for (const v of VIEWS) {
          const ok = await app.page.evaluate(v => { try { S.projectFilter = null; setView(v); return true; } catch (e) { return String(e); } }, v);
          if (ok !== true) { bad.push(`[desktop ${v}] did not open: ${ok}`); continue; }
          await app.page.waitForTimeout(250);
          bad.push(...await audit(app.page, `desktop ${size} ${v}`));
        }
      } finally { await app.close(); }
    }

    const mob = await t.open('mobile.html', { email: 'putzke@demo.test' });
    try {
      await mob.ready();
      const screens = await mob.page.evaluate(() => [...document.querySelectorAll('.screen')].map(s => s.id).filter(id => !/detail|edit/.test(id)));
      for (const sc of screens) {
        const ok = await mob.page.evaluate(sc => { try { showScreen(sc); return true; } catch (e) { return String(e); } }, sc);
        if (ok !== true) continue;
        await mob.page.waitForTimeout(250);
        bad.push(...await audit(mob.page, `mobile ${sc}`));
      }
    } finally { await mob.close(); }

    const imp = await t.open('importer.html', { email: 'putzke@demo.test' });
    try {
      await imp.page.waitForFunction(() => typeof switchImpTab === 'function');
      for (const tab of ['stakeholders', 'interactions', 'parcels']) {
        const ok = await imp.page.evaluate(tab => { try { switchImpTab(tab); return true; } catch (e) { return String(e); } }, tab);
        if (ok !== true) { bad.push(`[importer ${tab}] did not open: ${ok}`); continue; }
        await imp.page.waitForTimeout(150);
        bad.push(...await audit(imp.page, `importer ${tab}`));
      }
    } finally { await imp.close(); }

    const uniq = [...new Set(bad)];
    if (process.env.CONTRAST_DUMP) require('fs').writeFileSync(process.env.CONTRAST_DUMP, uniq.join('\n'));
    t.eq(uniq.length, 0, `no text below WCAG AA contrast${uniq.length ? ':\n  ' + uniq.slice(0, 60).join('\n  ') + (uniq.length > 60 ? `\n  …and ${uniq.length - 60} more` : '') : ''}`);
  },
};
