// The dashboard project card no longer carries a follow-up tag (Jeff, Nov
// 2026). "N overdue follow-ups" crowded "Last report" and "· client update
// due" into wrapping. The card keeps the report chips; follow-ups stay on the
// dashboard's stat cards and the Follow-ups view.
module.exports = {
  name: 'dashboard — project cards carry the report chips, no follow-up tag',
  async run({ t }) {
    t.seed();
    const [A] = (await t.sql(`select id::text id from pi_projects where status='Active' order by id limit 1`)).map(r => r.id);
    await t.sql(`insert into pi_interactions (project_id, interaction_date, channel, direction, summary, logged_by, follow_up, follow_up_done, follow_up_due, follow_up_note)
                 values ($1,'2026-01-05','Phone','Incoming','x','ZZZ',true,false,'2026-01-07','OVERDUE ZQX ACTION')`, [A]);
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();
      const r = await app.page.evaluate(async () => {
        localStorage.setItem('cc_proj_scope', 'all');
        S.view = 'dashboard'; render();
        await new Promise(r => setTimeout(r, 300));
        const cards = [...document.querySelectorAll('#main div[onclick^="filterByProject"]')];
        const text = cards.map(c => c.textContent).join(' | ');
        return { n: cards.length, tags: document.querySelectorAll('.dash-fu-tag').length,
          fuText: /\d+ (overdue|open) follow-up/.test(text), report: /Last report:|No report shared yet/.test(text),
          fn: typeof window._dashOpenFollowups };
      });
      t.ok(r.n > 0, 'project cards render');
      t.eq(r.tags, 0, 'no follow-up tag on the cards');
      t.ok(!r.fuText, 'no "N overdue/open follow-ups" text on the cards');
      t.ok(r.report, 'the report chip is still there');
      t.eq(r.fn, 'undefined', 'the tag\'s click handler went with it');
    } finally { await app.close(); }
  },
};
