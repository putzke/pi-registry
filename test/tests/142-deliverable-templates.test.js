// Deliverable templates are saved for the whole team (Dec 2026, Jeff).
// Before: the Template library's cache name "templates" had no Supabase table,
// so every save went to /rest/v1/undefined (404, "Could not find the table
// 'public.undefined'"), an edited / new / deleted template was gone on reload,
// and Apply always used the built-in TEMPLATES. Now: pi_deliverable_templates
// (sql/2026-12-01_deliverable_templates.sql), the editor works on a copy and
// writes on Save, a new template can be given deliverables, and Apply copies
// the SAVED template — never touching deliverables already on a project.
module.exports = {
  name: 'deliverable templates — saved to their own table, shared, applied as saved',
  async run({ t }) {
    t.seed();
    // The migration's own seed is truncated by the harness reset, so this
    // starts empty — the case the built-in fallback exists for.
    t.eq((await t.sql('select count(*)::int n from pi_deliverable_templates'))[0].n, 0, 'starts empty in the harness');

    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    const bad = [];
    app.page.on('request', rq => { if (/\/rest\/v1\/undefined/.test(rq.url())) bad.push(rq.url()); });
    try {
      await app.ready();
      const projId = await app.page.evaluate(() => String((DB.get('projects').find(p => p.status === 'Active') || DB.get('projects')[0]).id));
      const before = (await t.sql(`select id, contracted_qty, status from pi_deliverables where project_id = $1 order by id`, [projId]));

      // Open the library with nothing stored: the four built-ins show, nothing is written.
      const view = await app.page.evaluate(() => { S.view = 'deliverables'; S.delTab = 'templates'; render(); return document.getElementById('main').innerHTML; });
      t.ok(/Construction PI/.test(view) && /Full lifecycle/.test(view), 'the built-in templates show while the table is empty');
      await app.page.waitForTimeout(600);
      t.eq((await t.sql('select count(*)::int n from pi_deliverable_templates'))[0].n, 0, 'viewing the library writes nothing');

      // Edit a built-in: rename it, add a row, save. All four are written once.
      await app.page.evaluate(async () => {
        const c = getTpls().find(x => x.name === 'Construction PI');
        tplEdit(c.id);
        const n = document.getElementById('tpl-name'); n.value = 'Construction PI (Sunrise)'; n.dispatchEvent(new Event('input'));
        tplAddRow();
        tplUpdateRow(S.tplDraft.deliverables.length - 1, 'type', 'Website update');
        tplUpdateRow(S.tplDraft.deliverables.length - 1, 'contractedQty', 7);
        await tplSave();
      });
      const rows = await t.until(async () => {
        const r = await t.sql('select name, jsonb_array_length(deliverables) n from pi_deliverable_templates order by sort_order');
        return r.length === 4 ? r : null;
      });
      t.ok(rows && rows.length === 4, 'the first save writes all four templates (none disappear)');
      const edited = (rows || []).find(r => r.name === 'Construction PI (Sunrise)');
      t.ok(edited && edited.n === 6, 'the edited template is saved with its new deliverable');

      // A NEW template can be given deliverables before it is saved.
      await app.page.evaluate(async () => {
        tplEdit('');
        const n = document.getElementById('tpl-name'); n.value = 'Water line'; n.dispatchEvent(new Event('input'));
        tplAddRow(); tplAddRow();
        await tplSave();
      });
      const nw = await t.until(async () => (await t.sql(`select jsonb_array_length(deliverables) n from pi_deliverable_templates where name = 'Water line'`))[0]);
      t.eq(nw && nw.n, 2, 'a new template saves with the deliverables added to it');

      // Cancel throws edits away.
      await app.page.evaluate(() => {
        const w = getTpls().find(x => x.name === 'Water line');
        tplEdit(w.id); tplAddRow(); tplCancel();
      });
      await app.page.waitForTimeout(400);
      t.eq((await t.sql(`select jsonb_array_length(deliverables) n from pi_deliverable_templates where name = 'Water line'`))[0].n, 2, 'Cancel saves nothing');

      // Apply uses the SAVED template, and leaves existing deliverables alone.
      const tplId = await app.page.evaluate(() => String(getTpls().find(x => x.name === 'Construction PI (Sunrise)').id));
      const opts = await app.page.evaluate(async ({ projId, tplId }) => {
        openTplApply(projId, tplId);
        const o = [...document.querySelectorAll('#f-tat option')].map(x => x.textContent);
        await applyTpl();
        return o;
      }, { projId, tplId });
      t.ok(opts.some(o => /Water line/.test(o)) && opts.some(o => /Sunrise/.test(o)), 'the Apply dialog lists the saved templates');
      const after = await t.until(async () => {
        const r = await t.sql(`select id, contracted_qty, status, deliverable_type as type from pi_deliverables where project_id = $1 order by id`, [projId]);
        return r.length === before.length + 6 ? r : null;
      });
      t.ok(after, 'apply adds the saved template\'s six items');
      t.ok(after && after.some(r => r.type === 'Website update' && Number(r.contracted_qty) === 7), 'including the row added in the editor');
      const kept = (after || []).filter(r => before.some(b => String(b.id) === String(r.id)));
      t.eq(JSON.stringify(kept.map(r => [String(r.id), r.contracted_qty, r.status])),
        JSON.stringify(before.map(r => [String(r.id), r.contracted_qty, r.status])), 'existing deliverables are unchanged');

      // Delete removes it for everyone; nothing is ever posted to /undefined.
      await app.page.evaluate(async () => { tplEdit(getTpls().find(x => x.name === 'Water line').id); await confirmTplDelete(); });
      const gone = await t.until(async () => (await t.sql(`select count(*)::int n from pi_deliverable_templates where name = 'Water line'`))[0].n === 0 ? true : null);
      t.ok(gone, 'delete removes the template from the table');
      t.eq(bad.length, 0, 'no request goes to /rest/v1/undefined');
    } finally { await app.close(); }

    // A second browser sees the team's templates.
    const app2 = await t.open('index.html', { email: 'other@demo.test' });
    try {
      await app2.ready();
      const names = await app2.page.evaluate(() => getTpls().map(x => x.name));
      t.ok(names.includes('Construction PI (Sunrise)') && names.length === 4, 'another user sees the saved templates after a reload');
    } finally { await app2.close(); }

    // The migration: staff-only, anon refused, two-step rule copied from pi_projects.
    const sqlText = require('fs').readFileSync(require('path').join(__dirname, '../../sql/2026-12-01_deliverable_templates.sql'), 'utf8');
    t.ok(/revoke all on public\.pi_deliverable_templates from anon/.test(sqlText), 'anon has no access');
    t.ok(/qual ilike '%aal2%'/.test(sqlText) && /'aal2'/.test(sqlText), 'LIVE gets the two-step (aal2) rule when pi_projects has it');
    t.ok(/where not exists \(select 1 from pi_deliverable_templates\)/.test(sqlText), 'the built-ins are seeded only into an empty table');
    t.ok(!/pi_deliverables\b(?!_)/.test(sqlText.replace(/--.*$/gm, '')), 'the migration does not touch pi_deliverables');
  }
};
