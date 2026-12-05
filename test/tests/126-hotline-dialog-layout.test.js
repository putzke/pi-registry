// Edit hotline dialog laid out in call order (Nov 2026, Jeff): numbered,
// colour-coded steps, no sideways scrolling, radio buttons and checkboxes at
// their natural size, and the "What callers hear" preview one line per step.
// Dec 2026 (Jeff): the flow strip became the dialog's tabs — Line, the five
// steps, What callers hear — so the window no longer scrolls; a skipped step's
// tab greys out.
module.exports = {
  name: 'hotline dialog — call-order tabs, no scrolling, natural-size controls',
  async run({ t }) {
    t.seed();
    const ids = (await t.sql(`select id from pi_projects order by id limit 3`)).map(r => String(r.id));
    const [h] = await t.sql(`insert into pi_hotlines (name, phone_number, spanish_enabled, greeting_mode, greeting_text, active)
      values ('Layout Hotline','+18015550142',true,'voice','Thank you for calling.',true) returning id`);
    for (const [i, p] of ids.entries())
      await t.sql(`insert into pi_hotline_extensions (hotline_id, digit, project_id, label, active) values ($1,$2,$3,$4,true)`,
        [h.id, String(i + 1), p, 'a fairly long menu label for project number ' + (i + 1)]);
    const app = await t.open('index.html', { viewport: { width: 1280, height: 900 } });
    try {
      // Wait for the hotline list to load before opening it (it loads after boot).
      await app.page.waitForFunction(id => (DB.get('hotlines') || []).some(x => String(x.id) === id)
        && (DB.get('hotline_extensions') || []).filter(x => String(x.hotlineId) === id).length === 3, String(h.id), { timeout: 10000 });
      await app.page.evaluate(id => { setView('settings'); openHotlineModal(id); }, String(h.id));
      const r = await app.page.evaluate(() => {
        const b = document.getElementById('m-body');
        const steps = [...b.querySelectorAll('section.hl-step[id^="hl-step-"]')].map(s => s.id.replace('hl-step-', ''));
        _dlgShow('hl-tabs', 'route'); const radio = document.querySelector('input[name="f-hl-mode"]').getBoundingClientRect().width;
        _dlgShow('hl-tabs', 'es'); const check = document.getElementById('f-hl-es').getBoundingClientRect().width;
        const lines = [...document.querySelectorAll('#f-hl-preview .hl-hear-line')].length;
        const tabs = [...document.querySelectorAll('#hl-tabs .hot-tab')].map(c => c.dataset.pane);
        // every tab the same height, none scrolling
        const hs = new Set(); let scrolls = false;
        for (const k of tabs) { _dlgShow('hl-tabs', k); hs.add(b.clientHeight); if (b.scrollHeight > b.clientHeight + 1 && k !== 'route') scrolls = k; }
        _dlgShow('hl-tabs', 'line');
        return { steps, tabs, sw: b.scrollWidth, cw: b.clientWidth, radio, check, lines, heights: hs.size, scrolls,
          chips: [...document.querySelectorAll('#hl-tabs .hot-tab')].filter(c => c.querySelector('.hl-num')).map(c => c.dataset.pane + (c.classList.contains('off') ? ':off' : '')) };
      });
      t.eq(r.steps, ['greet', 'es', 'route', 'ring', 'vm'], 'the steps follow the call: greeting, Spanish, menu, ring the PI Lead, voicemail');
      t.ok(r.sw <= r.cw + 1, 'nothing runs off the right edge (no sideways scrolling)');
      t.ok(r.radio < 30 && r.check < 30, 'radio buttons and checkboxes keep their natural size (were stretched to full width)');
      t.eq(r.tabs, ['line', 'greet', 'es', 'route', 'ring', 'vm', 'hear'], 'the tabs follow the call: the line, the five steps, then what callers hear');
      t.ok(r.heights === 1 && r.scrolls === false, `every tab the same height; only a long menu (Projects & menu) may scroll (${r.scrolls || ''})`);
      t.eq(r.chips, ['greet', 'es', 'route', 'ring', 'vm'], 'every step is on for a menu hotline with Spanish and ringing');
      t.ok(r.lines >= 5, '“What callers hear” is one line per step');
      const off = await app.page.evaluate(() => {
        document.getElementById('f-hl-es').checked = false; _hotSyncVis();
        document.querySelector('input[name="f-hl-mode"][value="one"]').checked = true; _hotModeChanged();
        return { chips: [...document.querySelectorAll('#hl-tabs .hot-tab.off')].map(c => c.dataset.pane),
          esWrap: document.getElementById('f-hl-es-wrap').style.display, menu: document.getElementById('f-hl-menu').style.display,
          one: document.getElementById('f-hl-one').style.display };
      });
      t.eq(off.chips, ['es', 'route'], 'Spanish off and one project grey out those two steps');
      t.ok(off.esWrap === 'none' && off.menu === 'none' && off.one === '', 'and hide their fields');
      // Settings: colour-coded groups with a jump strip; ring fields keep their size.
      const st = await app.page.evaluate(() => { closeM(); setView('settings');
        const c = document.querySelector('#main .content');
        return { groups: [...document.querySelectorAll('.set-group')].map(g => g.id.replace('set-g-', '')),
          chips: document.querySelectorAll('.set-strip .set-chip').length,
          cards: document.querySelectorAll('.set-group .set-card').length,
          ids: ['mfa-card-body', 'team-card-body', 'hotline-card-body', 'client-access-panel', 'integrity-results', 'duplicate-results', 'claude-api-key-input'].every(id => document.getElementById(id)),
          danger: /Danger zone/.test(document.getElementById('main').textContent),
          sw: c.scrollWidth, cw: c.clientWidth,
          day: (document.querySelector('#hotline-card-body .rf-day-l span') || {}).textContent };
      });
      t.eq(st.groups, ['account', 'team', 'phone', 'data', 'about', 'danger'], 'Settings is grouped: account, team & access, hotlines, data tools, about, troubleshooting');
      t.ok(st.chips === 6 && st.cards === 10 && st.ids, 'a chip per group, and all ten cards (Text size added Dec 2026) with their contents kept');
      t.ok(!st.danger && st.sw <= st.cw + 1, 'no "Danger zone" (nothing there deletes data) and no sideways scrolling');
      t.eq(st.day, 'Sun', 'the business-day boxes are labelled buttons');
      t.eq(app.errors, [], 'no page errors');
    } finally { await app.close(); }
  },
};
