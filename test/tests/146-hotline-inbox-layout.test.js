// The Hotline inbox layout (Jeff, 2026-12-04: staff found the old row of six
// identical buttons confusing — two lit at once, "Waiting (3)" beside "All (3)",
// an "Oldest first" that looked clickable, undecided calls hidden in a
// history-looking "Calls" tab).
//
//  - Real tabs: Voicemails to review · Calls to log · History. The first two
//    carry a count (red when there is work, grey at zero); History has none.
//  - A separate, labelled "Show" filter under the tabs: Assigned to me /
//    Unassigned / Everyone on the review tab; Voicemails / Calls in History.
//  - Sort is a real select (oldest or newest first).
//  - "Nothing assigned to you" offers the voicemails that ARE waiting.
//  - Calls to log lists only calls still waiting for Log / Don't log.
//  - On a card, "Assigned to" sits in the action row; a phone match is
//    labelled "Suggested contact".
//  - Mobile uses the same names and counts.
module.exports = {
  name: 'hotline inbox — tabs, Show filter, sort, empty state',
  async run({ t }) {
    t.seed();
    const [A] = (await t.sql(`select id from pi_projects where status='Active' order by id limit 1`)).map(r => String(r.id));
    await t.sql(`insert into pi_team_members (name, initials, email, active) values ('Jeff P','PUT','putzke@demo.test',true),('Sam H','SHA','sha@demo.test',true)`);
    const [h] = await t.sql(`insert into pi_hotlines (name, phone_number, project_id) values ('Line','+18015550101',$1) returning id`, [A]);
    const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
    const ins = (to, d, sid) => t.sql(`insert into pi_hotline_messages (hotline_id, project_id, caller_number, call_sid, transcript, transcript_status, status, assigned_to, received_at)
        values ($1,$2,'+18015550199',$3,'hello','done','pending',$4,$5) returning id`, [h.id, A, sid, to, ago(d)]).then(r => String(r[0].id));
    const sOld = await ins('SHA', 3, 'CA1'), sNew = await ins('SHA', 1, 'CA2');
    const [dec] = await t.sql(`insert into pi_hotline_calls (hotline_id, project_id, to_number, placed_by, placed_by_email, status, outcome)
        values ($1,$2,'+18015550111','PUT','putzke@demo.test','completed','not_logged') returning id`, [h.id, A]);

    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();
      await app.page.waitForFunction(() => typeof setHotFilter === 'function' && document.querySelector('.topbar'));
      await app.page.evaluate(() => { S.projectFilter = null; S.hotTab = null; S.hotWho = null; setView('hotline'); });
      const ui = () => app.page.evaluate(() => ({
        tabs: [...document.querySelectorAll('#hot-tabs .hot-tab')].map(b => ({ k: b.dataset.tab, on: b.classList.contains('on'), text: b.textContent.trim(), red: !!b.querySelector('.hot-count-on') })),
        seg: [...document.querySelectorAll('#hot-filters .hot-seg-btn')].map(b => (b.classList.contains('on') ? '*' : '') + b.textContent.trim()),
        filters: document.getElementById('hot-filters')?.textContent.replace(/\s+/g, ' ').trim() || '',
        cards: [...document.querySelectorAll('.hot-card')].map(c => c.dataset.id),
        empty: document.querySelector('#hot-list .hot-empty')?.textContent.trim() || '',
        oldButtons: [...document.querySelectorAll('button')].filter(b => /^(Waiting|Logged & dismissed|Mine|All) ?\(/.test(b.textContent.trim())).length,
      }));

      let u = await ui();
      t.eq(u.tabs.map(x => x.k), ['pending', 'calls', 'closed'], 'three tabs, in order');
      t.ok(/^Voicemails to review\s*2$/.test(u.tabs[0].text) && u.tabs[0].red && u.tabs[0].on, 'Voicemails to review: selected, count 2 in red');
      t.ok(/^Calls to log\s*0$/.test(u.tabs[1].text) && !u.tabs[1].red, 'Calls to log: 0 in grey (the decided call does not count)');
      t.eq(u.tabs[2].text, 'History', 'History has no count');
      t.eq(u.oldButtons, 0, 'the old Waiting / Mine / All buttons are gone');
      t.eq(u.seg, ['Assigned to me · 0', 'Unassigned · 0', '*Everyone · 2'], 'with nothing of mine waiting it opens on Everyone');
      t.ok(/^Show/.test(u.filters) && /Sort/.test(u.filters) && await app.page.evaluate(() => !!document.querySelector('select#hot-order')), 'the filter row is labelled “Show”, and Sort is a real select');
      t.eq(u.cards, [sOld, sNew], 'oldest first by default');
      await app.page.evaluate(() => setHotFilter('hotOrder', 'newest'));
      t.eq((await ui()).cards, [sNew, sOld], 'Newest first reverses it');

      await app.page.evaluate(() => setHotFilter('hotWho', 'mine'));
      u = await ui();
      t.ok(u.cards.length === 0 && /^Nothing assigned to you\. 2 voicemails are waiting for others — show everyone’s\.$/.test(u.empty), 'nothing of mine: says so and offers the others');
      await app.page.evaluate(() => document.querySelector('#hot-list .hot-empty a').click());
      t.eq((await ui()).seg[2], '*Everyone · 2', '…and the link shows them');

      const card = await app.page.evaluate(id => { const c = document.querySelector(`.hot-card[data-id="${id}"]`); return { acts: !!c.querySelector('.hot-acts select[onchange^="hotReassign"]'), top: c.querySelectorAll('select').length }; }, sOld);
      t.ok(card.acts && card.top === 1, '“Assigned to” sits in the action row, with the buttons');

      await app.page.evaluate(() => setHotFilter('hotTab', 'calls'));
      u = await ui();
      t.ok(u.tabs[1].on && !u.filters && /No calls waiting to be logged/.test(u.empty), 'Calls to log: only undecided calls — none here');
      await app.page.evaluate(() => setHotFilter('hotTab', 'closed'));
      u = await ui();
      t.eq(u.seg, ['*Voicemails', 'Calls'], 'History: Show Voicemails / Calls');
      t.ok(/Period/.test(u.filters) && /Group/.test(u.filters), '…with Period and Group');
      await app.page.evaluate(() => setHotFilter('hotHistKind', 'calls'));
      t.eq(await app.page.evaluate(() => [...document.querySelectorAll('#hot-list tr.hot-call')].map(r => r.dataset.id)), [String(dec.id)], 'History → Calls lists the decided call');
    } finally { await app.close(); }

    // Mobile: same names, same counts.
    const mob = await t.open('mobile.html', { email: 'putzke@demo.test' });
    try {
      await mob.ready();
      await mob.page.waitForFunction(() => typeof renderHotline === 'function' && document.getElementById('hot-body'));
      await mob.page.evaluate(() => { document.getElementById('hot-who').value = 'all'; renderHotline(); });
      const heads = await mob.page.evaluate(() => [...document.querySelectorAll('#hot-body .hot-head')].map(h => h.firstChild.textContent.trim() + ' ' + h.querySelector('.hot-count').textContent));
      t.eq(heads, ['Voicemails to review 2'], 'mobile: “Voicemails to review” with its count');
      const opts = await mob.page.evaluate(() => [...document.querySelectorAll('#hot-who option')].map(o => o.textContent));
      t.eq(opts, ['Assigned to me & unassigned', 'Everyone’s'], 'mobile: the Showing choices use the desktop words');
    } finally { await mob.close(); }
  },
};
