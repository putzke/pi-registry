// Deliverables that run during Design or Construction (DEV, Nov 2026, Jeff).
// PIN 23317: design from the Start date, construction PI from the Precon date.
// Before: one pace start for every recurring item (precon, else start), the
// Precon date hidden and wiped while the phase was Design, and the PI report
// opening line naming only today's phase. Now a design period exists when the
// Precon date falls AFTER the Start date; each deliverable's runsDuring picks
// its window; projects with no design period are unchanged.
module.exports = {
  name: 'deliverables — Design / Construction periods: pace, bars, dialog, report phase line',
  async run({ t }) {
    t.seed();
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();
      const r = await app.page.evaluate(() => {
        const now = new Date('2026-11-28T12:00:00');
        const P = { id: 'p_dc', pid: '23317', name: 'Two periods', status: 'Active', phase: 'Design',
          startDate: '2026-09-07', preconDate: '2027-04-05', endDate: '2027-10-29' };
        const L = { id: 'p_old', pid: '15905', name: 'Legacy', status: 'Active', phase: 'Construction',
          startDate: '2026-07-07', preconDate: '2026-06-17', endDate: '2026-12-11' };
        _syncCache.projects = (_syncCache.projects || []).concat([P, L]);
        const D = o => Object.assign({ projectId: 'p_dc', status: 'In progress', deliveredCount: 0, scopeType: 'recurring' }, o);
        const weekly = D({ id: 'w', type: 'Weekly construction update', freq: 'Weekly', contractedQty: 30, runsDuring: 'construction', status: 'Not started' });
        const monthly = D({ id: 'm', type: 'Monthly update', freq: 'Monthly', contractedQty: 7, deliveredCount: 2, runsDuring: 'design' });
        const site = D({ id: 's', type: 'Website update', freq: 'Monthly', contractedQty: 14, deliveredCount: 2 });
        const legacyW = D({ id: 'lw', projectId: 'p_old', freq: 'Weekly', contractedQty: 30, deliveredCount: 0, runsDuring: 'design' });
        const pw = _delPace(weekly, P, now), pm = _delPace(monthly, P, now), ps = _delPace(site, P, now), pl = _delPace(legacyW, L, now);
        // design item after design ends: not counted beyond its period
        const pmLate = _delPace(Object.assign({}, monthly, { deliveredCount: 7 - 1 }), P, new Date('2027-08-01T12:00:00'));
        _syncCache.deliverables = (_syncCache.deliverables || []).concat([weekly, monthly, site]);
        const html = renderDelScope('p_dc');
        const htmlOld = renderDelScope('p_old');
        // report opening line across a phase change
        const H = Object.assign({}, P, { phase: 'Construction', phaseHistory: [{ from: 'Design', to: 'Construction', date: '2027-04-05', by: 'JP' }] });
        return {
          w: { notYet: pw.notYet, past: pw.pastDue, behind: pw.behind, next: pw.next.toISOString().slice(0, 10) },
          m: { past: pm.pastDue, behind: pm.behind, notYet: pm.notYet },
          sNext: ps.next.toISOString().slice(0, 10),
          legacyStart: pl.starts.toISOString().slice(0, 10),
          mLate: { past: pmLate.pastDue, behind: pmLate.behind },
          hasCol: /<th>Runs during<\/th>/.test(html), hasBars: /class="del-periods"/.test(html),
          oldCol: /Runs during/.test(htmlOld), oldBars: /del-periods/.test(htmlOld),
          tags: (html.match(/data-runs="(\w+)"/g) || []).join(','),
          spans: _glancePhaseText(H, '2027-03-01', '2027-04-30'),
          before: _glancePhaseText(H, '2027-01-01', '2027-02-28'),
          after: _glancePhaseText(H, '2027-05-01', '2027-05-31'),
          noHist: _glancePhaseText(P, '2026-10-01', '2026-10-31'),
          field: _delRunsFieldHTML('p_dc', 'construction'), fieldOld: _delRunsFieldHTML('p_old', ''),
        };
      });
      t.ok(r.w.notYet && !r.w.past && !r.w.behind, 'a construction item is not due or behind before construction starts');
      t.eq(r.w.next, '2027-04-12', 'its first one is due a week after the precon date');
      t.ok(!r.m.past && !r.m.behind && !r.m.notYet, 'a design item paces from the start date');
      t.eq(r.sNext, '2026-12-06', 'a whole-project item on a two-period project paces from the start date');
      t.eq(r.legacyStart, '2026-06-17', 'a project with precon before start keeps the old rule (precon), whatever the tag');
      t.ok(!r.mLate.past && !r.mLate.behind, 'a design item is not counted past the end of design');
      t.ok(r.hasCol && r.hasBars, 'two-period project: Runs during column and period bars');
      t.ok(!r.oldCol && !r.oldBars, 'legacy project: no column, no bars');
      t.ok(/construction/.test(r.tags) && /design/.test(r.tags) && /whole/.test(r.tags), 'each row tagged');
      t.eq(r.spans, ', during the Design and Construction phases', 'a period spanning the change names both phases');
      t.eq(r.before, ', during the Design phase', 'before the change: Design');
      t.eq(r.after, ', during the Construction phase', 'after the change: Construction');
      t.eq(r.noHist, ', during the Design phase', 'no history: the current phase, as before');
      t.ok(/value="construction" checked/.test(r.field), 'dialog choice shown and selected');
      t.eq(r.fieldOld, '', 'no choice on a project with no design period');

      // Precon date: shown and kept while the phase is Design; dialog saves runsDuring.
      const p = app.page;
      const alerts = []; p.on('dialog', d => { alerts.push(d.message()); d.accept(); });
      const saved = await p.evaluate(async () => {
        const pr = (DB.get('projects') || []).find(x => x.status === 'Active');
        openProjModal(pr.id);
        const wrapShown = getComputedStyle(document.getElementById('precon-date-wrap')).display !== 'none';
        document.getElementById('f-pid').value = '23317';
        document.getElementById('f-pph').value = 'Design';
        document.getElementById('f-psd').value = '2026-09-07';
        document.getElementById('f-ped').value = '2027-10-29';
        document.getElementById('f-ppd').value = '2027-04-05';
        await saveProj();
        const after = (DB.get('projects') || []).find(x => String(x.id) === String(pr.id));
        S.projectFilter = after.id;
        openDelModal();
        const radio = document.querySelector('input[name=f-drun][value=construction]');
        const hasRadio = !!radio; if (radio) radio.checked = true;
        document.getElementById('f-ds').value = 'recurring'; toggleDelFields();
        document.getElementById('f-dfr').value = 'Weekly';
        document.getElementById('f-dcq').value = '30';
        saveDel();
        await new Promise(r => setTimeout(r, 400));
        const d = (DB.get('deliverables') || []).filter(x => String(x.projectId) === String(after.id)).pop();
        return { wrapShown, precon: after.preconDate, phase: after.phase, hasRadio, runs: d && d.runsDuring, id: d && d.id };
      });
      t.ok(saved.wrapShown, 'Precon date field shown whatever the phase');
      t.eq(saved.precon, '2027-04-05', 'Precon date kept when the phase is Design');
      t.ok(saved.hasRadio, 'dialog offers Runs during on a two-period project');
      t.eq(saved.runs, 'construction', 'runsDuring saved');
      const row = await t.sql(`select runs_during from pi_deliverables where id = ${Number(saved.id) || 0}`);
      t.eq(row.length && row[0].runs_during, 'construction', 'stored in pi_deliverables.runs_during');
    } finally { await app.close(); }
  },
};
