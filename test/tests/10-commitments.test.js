// The Commitments view's project selector.
//
// It was the one list view without one: Interactions, Follow-ups, Deliverables,
// Reports and Meetings all carry a project select, and Issues and Comments have
// their own. On Commitments the only way to see a single project's commitments
// was to select that project somewhere else and navigate in — and once there,
// no way back to all projects without leaving the view.
module.exports = {
  name: 'commitments — project selector scopes the view; Overdue · Open · Fulfilled tabs',
  async run({ t }) {
    t.seed();
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();

      const totals = await t.sql(
        `select p.id, p.pid, count(c.id)::int n
           from pi_projects p left join pi_commitments c on c.project_id::text = p.id::text
          group by p.id, p.pid order by p.id`);
      t.gt(totals.length, 1, 'seed has commitments across more than one project');
      const grand = totals.reduce((a, r) => a + r.n, 0);

      // The status filter defaults to "Open & overdue" (see below), so widen it
      // to All statuses first — these checks are about the PROJECT selector.
      await app.page.evaluate(() => {
        S.projectFilter = null; setView('commitments');
        S.commStatus = ''; renderCommitments(document.getElementById('main'));   // '' = everything
      });
      await app.page.waitForTimeout(200);

      const sel = () => app.page.evaluate(() => {
        const s = [...document.querySelectorAll('#main select')]
          .find(x => /All projects/.test(x.innerHTML));
        return s ? { opts: s.options.length, value: s.value,
                     count: (document.getElementById('comm-shown') || {}).textContent || '' }
                 : null;
      });

      let v = await sel();
      t.ok(v, 'the view renders a project select');
      t.eq(v.opts, totals.length + 1, 'it lists every project plus "All projects"');
      t.eq(v.value, '', 'defaults to All projects when nothing is scoped');
      t.ok(v.count.includes(String(grand)),
           `unscoped shows every commitment (${grand}) — got "${v.count.trim()}"`);

      // Scoping through the select must filter the list and stick in the control.
      const target = totals.find(r => r.n > 0);
      await app.page.evaluate(id => {
        const s = [...document.querySelectorAll('#main select')]
          .find(x => /All projects/.test(x.innerHTML));
        s.value = id; s.dispatchEvent(new Event('change'));
      }, String(target.id));
      await app.page.waitForTimeout(200);

      v = await sel();
      t.eq(v.value, String(target.id), 'the chosen project stays selected after re-render');
      t.ok(v.count.includes(String(target.n)),
           `scoped shows only that project's commitments (${target.n}) — got "${v.count.trim()}"`);

      // It writes the shared scope, so arriving from elsewhere pre-selects.
      const shared = await app.page.evaluate(() => String(S.projectFilter));
      t.eq(shared, String(target.id), 'it sets the same S.projectFilter the other views use');

      // And there is a way back to all projects without leaving the view.
      await app.page.evaluate(() => {
        const s = [...document.querySelectorAll('#main select')]
          .find(x => /All projects/.test(x.innerHTML));
        s.value = ''; s.dispatchEvent(new Event('change'));
      });
      await app.page.waitForTimeout(200);
      v = await sel();
      t.ok(v.count.includes(String(grand)), 'selecting All projects restores the full list');

      // ── status filter: the nav badge has to be reachable ────────────────
      // The badge counts open + overdue. The filter select was built from
      // COMM_STATUSES (['Open','Fulfilled']), so "Overdue" could not be picked
      // and no single choice matched the badge — an overdue commitment was
      // counted in the sidebar and invisible in every selectable filter.
      const stored = (await t.sql(`
        select count(*) filter (where status='Open')::int open_stored,
               count(*) filter (where status='Open' and due_date < current_date)::int overdue,
               count(*) filter (where status='Fulfilled')::int fulfilled
          from pi_commitments`))[0];
      t.gt(stored.overdue, 0, 'seed has at least one overdue commitment');
      const open = stored.open_stored - stored.overdue;   // Open but not yet past due

      // Tabs since Dec 2026 (Jeff): Overdue · Open · Fulfilled. The status
      // select is gone — a tab always shows what is selected, which is the
      // bug the select had (it read "All statuses" while showing overdue).
      const view = () => app.page.evaluate(() => {
        const txt = document.getElementById('main').textContent;
        return {
          tabs: [...document.querySelectorAll('#comm-tabs .comm-tab')].map(b => ({ k: b.dataset.tab, on: b.classList.contains('on'), n: Number(b.querySelector('.comm-count').textContent) })),
          statusSelect: [...document.querySelectorAll('#main select')].some(x => /All statuses/.test(x.innerHTML)),
          oldTiles: !!document.querySelector('#main [title^="Show only"]'),
          shown: (/(\d+) commitments?/.exec(document.getElementById('comm-shown').textContent) || [])[1],
          badge: (document.getElementById('nb-comm') || {}).textContent,
          rowsOverdue: (txt.match(/Overdue/g) || []).length,
        };
      });

      // Arriving through the nav is the case that matters.
      await app.page.evaluate(() => { S.projectFilter = null; setView('commitments'); });
      await app.page.waitForTimeout(200);
      let s = await view();
      t.eq(s.tabs.map(x => x.k), ['Overdue', 'Open', 'Fulfilled'], 'three tabs, in order');
      t.ok(!s.statusSelect && !s.oldTiles, 'the status select and the count tiles are gone');
      t.ok(s.tabs[0].on, 'with something past due it opens on Overdue');
      t.eq(s.tabs[0].n, stored.overdue, 'Overdue counts the past-due commitments');
      t.eq(s.tabs[1].n, open, 'Open counts the rest of the unfulfilled');
      t.eq(s.tabs[2].n, stored.fulfilled, 'Fulfilled counts the fulfilled');
      t.eq(String(s.tabs[0].n + s.tabs[1].n), s.badge, 'Overdue + Open = the nav badge');
      t.eq(s.shown, String(stored.overdue), 'the list on arrival is the overdue ones');
      t.gt(s.rowsOverdue, 0, 'the overdue commitment is visible on arrival');

      for (const [val, want] of [['Open', open], ['Fulfilled', stored.fulfilled], ['Overdue', stored.overdue]]) {
        await app.page.evaluate(v => document.querySelector(`#comm-tabs .comm-tab[data-tab="${v}"]`).click(), val);
        await app.page.waitForTimeout(150);
        s = await view();
        t.eq(s.shown, String(want), `the ${val} tab shows ${want}`);
        t.ok(s.tabs.find(x => x.k === val).on, `and its tab is lit`);
      }
      // The older combined value still works for code that sets it.
      await app.page.evaluate(() => { S.commStatus = 'open-overdue'; renderCommitments(document.getElementById('main')); });
      t.eq((await view()).shown, String(open + stored.overdue), '"open-overdue" still lists what the badge counts');

      // Search narrows within the tab.
      const one = (await t.sql(`select commitment from pi_commitments where status='Open' and due_date < current_date limit 1`))[0].commitment;
      await app.page.evaluate(w => { S.commStatus = 'Overdue'; S.commSearch = w; renderCommitments(document.getElementById('main')); }, one.slice(0, 25));
      t.ok(Number((await view()).shown) >= 1, 'search finds the overdue commitment by its text');
      await app.page.evaluate(() => { S.commSearch = 'zzzz-no-such'; renderCommitments(document.getElementById('main')); });
      t.eq((await view()).shown, '0', 'and a search with no match shows none');

      t.eq(app.errors, [], 'no page errors during the run');
    } finally {
      await app.close();
    }
  },
};
