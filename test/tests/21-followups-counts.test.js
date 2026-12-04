// The Follow-ups counts have to be readable as a set, not as three numbers to
// add up.
//
// Overdue is a SUBSET of open here — an overdue follow-up is still open, it is
// just late — which is the opposite of Commitments, where a past-due row is
// promoted out of Open into its own Overdue status. Two views using the same
// word for different sets is what made "14 Open / 12 Overdue" read as 26
// outstanding when the real answer is 14.
//
// So the arithmetic is asserted here in both directions: the badge equals the
// open-and-overdue list, and overdue is contained within it, never added to it.
module.exports = {
  name: 'follow-ups — Overdue · Coming up · Resolved tabs add up to the badge',
  async run({ t }) {
    t.seed();
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();

      // Truth from the database, scoped the way the view scopes by default:
      // assigned to the signed-in user, all projects.
      const n = (await t.sql(`
        with mine as (
          select * from pi_interactions
           where follow_up and coalesce(nullif(follow_up_assigned_to,''), logged_by) = 'PUT')
        select count(*) filter (where not coalesce(follow_up_done,false))::int outstanding,
               count(*) filter (where not coalesce(follow_up_done,false)
                                  and follow_up_due < current_date)::int overdue,
               count(*) filter (where not coalesce(follow_up_done,false)
                                  and (follow_up_due is null or follow_up_due >= current_date))::int notdue,
               count(*) filter (where coalesce(follow_up_done,false))::int resolved
          from mine`))[0];
      t.gt(n.outstanding, 0, 'the signed-in user has outstanding follow-ups');
      t.gt(n.overdue, 0, 'some of them are overdue');
      t.eq(n.overdue + n.notdue, n.outstanding,
           'overdue and not-yet-due partition the outstanding set');

      await app.page.evaluate(() => { S.fuProj = ''; S.projectFilter = ''; setView('followups'); });
      await app.page.waitForTimeout(200);

      // Tabs since Dec 2026 (Jeff): Overdue · Coming up · Resolved. The first
      // two split the outstanding set, so they add up to the badge — the old
      // "Open & overdue / Overdue of those" tiles had to explain that they did
      // NOT add up; tabs that partition the set need no explaining.
      const view = () => app.page.evaluate(() => {
        const main = document.getElementById('main');
        const tabs = [...main.querySelectorAll('#fu-tabs .fu-tab')].map(b => ({
          k: b.dataset.tab, on: b.classList.contains('on'),
          label: b.firstChild.textContent.trim(),
          n: Number(b.querySelector('.fu-count').textContent) }));
        return { tabs, badge: Number(document.getElementById('nb-fu').textContent),
                 badgeTitle: document.getElementById('nb-fu').getAttribute('title') || '',
                 seg: [...main.querySelectorAll('#fu-filters .fu-seg-btn')].map(b => (b.classList.contains('on') ? '*' : '') + b.dataset.k),
                 oldSelects: !!(document.getElementById('fu-status') || document.getElementById('fu-user')),
                 oldTiles: main.querySelectorAll('.scope-stat').length,
                 rows: main.querySelectorAll('tbody tr').length };
      });

      let v = await view();
      t.eq(v.tabs.map(x => x.k + ':' + x.label), ['overdue:Overdue', 'upcoming:Coming up', 'resolved:Resolved'], 'three tabs, in order');
      t.ok(!v.oldSelects && v.oldTiles === 0, 'the status / user dropdowns and the count tiles are gone');
      t.eq(v.seg, ['*mine', 'unassigned', 'all'], 'Show: Assigned to me (selected) / Not assigned / Everyone');

      // ── the number the user asked about ─────────────────────────────────
      t.eq(v.badge, n.outstanding, 'the sidebar badge counts everything outstanding');
      t.eq(v.tabs[0].n, n.overdue, 'Overdue counts the overdue ones');
      t.eq(v.tabs[1].n, n.notdue, 'Coming up counts the rest of the outstanding');
      t.eq(v.tabs[0].n + v.tabs[1].n, v.badge, 'Overdue + Coming up = the badge');
      t.eq(v.tabs[2].n, n.resolved, 'Resolved counts the resolved');
      t.ok(/overdue ones included/i.test(v.badgeTitle), 'the badge tooltip explains what it counts');

      // ── the default tab, and each tab's list ────────────────────────────
      t.ok(v.tabs[0].on, 'with something overdue it opens on Overdue');
      t.eq(v.rows, n.overdue, 'and lists exactly the overdue');
      for (const [k, want] of [['upcoming', n.notdue], ['resolved', n.resolved], ['overdue', n.overdue]]) {
        await app.page.evaluate(k => document.querySelector(`#fu-tabs .fu-tab[data-tab="${k}"]`).click(), k);
        await app.page.waitForTimeout(150);
        v = await view();
        t.eq(v.rows, want, `"${k}" lists ${want}`);
        t.ok(v.tabs.find(x => x.k === k).on, `and its tab is lit`);
      }
      // 'all' is still accepted by code that sets it (no tab lit).
      await app.page.evaluate(() => { S.fuStatus = 'all'; renderFollowups(document.getElementById('main')); });
      v = await view();
      t.eq(v.rows, n.outstanding + n.resolved, '"all" lists everything');

      // Everyone: counts follow the Show filter.
      const everyone = (await t.sql(`select count(*) filter (where not coalesce(follow_up_done,false))::int o from pi_interactions where follow_up`))[0].o;
      await app.page.evaluate(() => { S.fuStatus = null; document.querySelector('#fu-filters .fu-seg-btn[data-k="all"]').click(); });
      v = await view();
      t.eq(v.tabs[0].n + v.tabs[1].n, everyone, 'Everyone: the two tabs add up to every outstanding follow-up');

      t.eq(app.errors, [], 'no page errors during the run');
    } finally {
      await app.close();
    }
  },
};
