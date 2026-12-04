// The ROW register's bottom line (Dec 2026, Jeff): per parcel, has the owner
// been reached, who can sign, and what is the next step — read from what is
// already logged, never typed twice.
//   • Reached = an Incoming / In-person contact with a parcel contact, or a
//     sentiment graded on the ROW outreach notes. Outgoing attempts alone are
//     "Not yet · N attempts".
//   • Next step = the soonest open follow-up on those contacts' interactions;
//     else the parcel's Current status (the old Notes field); else ⚠.
//   • Outreach history = every contact attempt by date, per parcel; the print
//     dialog can limit it to parcels not yet reached.
// The printed register sits in the quick-report frame (letterhead, margins);
// the mailing list is .xlsx-only.
module.exports = {
  name: 'ROW register — reached, next step and outreach history',
  async run({ t }) {
    t.seed();
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();
      const proj = (await t.sql(`select id from pi_projects where pid='25-3W-DESIGN'`))[0];
      await app.page.evaluate(id => { S.projectFilter = id; setView('parcels'); }, String(proj.id));
      await app.page.waitForTimeout(200);

      const r = await app.page.evaluate(() => {
        const parcels = (DB.get('parcels') || []).filter(p => String(p.projectId) === String(S.projectFilter));
        const owned = parcels.filter(p => _parcOwners(p.id).length);
        const [A, B, C] = owned;
        const sidA = _parcOwners(A.id)[0].stake.id, sidB = _parcOwners(B.id)[0].stake.id;
        // Clean slate for the three parcels' contacts, cache only (no writes).
        const ids = new Set(owned.slice(0, 3).flatMap(p => _parcOwners(p.id).map(o => String(o.stake.id))));
        _syncCache.interactions = (_syncCache.interactions || []).filter(i => !ids.has(String(i.stakeholderId)));
        _syncCache.parcel_outreach = (_syncCache.parcel_outreach || []).filter(o => !ids.has(String(o.stakeholderId)));
        // DB.get hands out copies; set the notes on the cached rows themselves.
        const setNotes = (P, v) => { P.notes = v; (_syncCache.parcels || []).forEach(x => { if (String(x.id) === String(P.id)) x.notes = v; }); };
        setNotes(A, ''); setNotes(B, 'Waiting on title report'); setNotes(C, '');
        const pid = String(S.projectFilter);
        _syncCache.interactions.push(
          {id: 900001, projectId: pid, stakeholderId: String(sidA), date: '2026-10-06', channel: 'Mail', direction: 'Outgoing', summary: 'First letter', loggedBy: 'PUT'},
          {id: 900002, projectId: pid, stakeholderId: String(sidA), date: '2026-11-10', channel: 'Mail', direction: 'Outgoing', summary: 'Second letter', loggedBy: 'PUT',
           followUp: true, followUpNote: 'Certified letter', followUpDue: '2026-12-01', followUpDone: false},
          {id: 900003, projectId: pid, stakeholderId: String(sidA), date: '2026-09-01', channel: 'Phone', direction: 'Outgoing', summary: 'Earliest call', loggedBy: 'PUT',
           followUp: true, followUpNote: 'Later task', followUpDue: '2027-03-01', followUpDone: false},
          {id: 900004, projectId: pid, stakeholderId: String(sidB), date: '2026-10-01', channel: 'Phone', direction: 'Incoming', summary: 'Owner called back', loggedBy: 'PUT'});
        const out = {
          aReach: _parcReached(A), bReach: _parcReached(B), cReach: _parcReached(C),
          aNext: _parcNextStep(A), bNext: _parcNextStep(B), cNext: _parcNextStep(C),
          aHist: _parcIntsFor(A).map(i => i.summary),
        };
        // A graded sentiment alone counts as reached.
        _syncCache.parcel_outreach.push({id: 1, parcelId: C.id, stakeholderId: _parcOwners(C.id)[0].stake.id, sentiment: 'Willing'});
        out.cGraded = _parcReached(C).reached;
        _syncCache.parcel_outreach.pop();
        out.cols = _rowRegCols(false).map(c => c.h);
        out.regA = _rowRegisterRows().find(x => x[0] === A.parcelNumber);
        out.histCols = _rowHistCols(false).map(c => c.h);
        out.histA = _rowHistRows().filter(x => x[0] === A.parcelNumber).map(x => x[1]);
        let html = ''; const o = window.showInlineReport; window.showInlineReport = x => { html = x; };
        _rowPrintBuild({hist: 'open', brief: false});
        out.openOnly = html;
        _rowPrintBuild({hist: 'none', brief: false});
        out.none = html;
        window.showInlineReport = o;
        out.A = A.parcelNumber; out.B = B.parcelNumber;
        return out;
      });

      t.eq(r.aReach.reached, false, 'outgoing attempts alone are not "reached"');
      t.eq(r.aReach.n, 3, 'the attempts are counted');
      t.eq(r.aReach.last, '2026-11-10', 'with the last attempt date');
      t.eq(r.bReach.reached, true, 'an incoming contact means reached');
      t.eq(r.bReach.firstReply, '2026-10-01', 'dated by the first reply');
      t.eq(r.cReach.reached, false, 'nothing logged is not reached');
      t.eq(r.cGraded, true, 'a graded sentiment alone counts as reached');

      t.eq(r.aNext.kind, 'fu', 'an open follow-up is the next step');
      t.eq(r.aNext.text, 'Certified letter', 'the soonest-due one, not the earliest logged');
      t.eq(r.aNext.due, '2026-12-01', 'with its due date');
      t.eq(r.aNext.more, 1, 'and how many more are open');
      t.eq(r.bNext.kind, 'status', 'no follow-up → the current status');
      t.eq(r.bNext.text, 'Waiting on title report', 'shown as typed');
      t.eq(r.cNext.kind, 'none', 'neither → no next step');

      t.eq(r.aHist, ['Earliest call', 'First letter', 'Second letter'], 'the history runs oldest first');
      ['Reached', 'Can sign', 'Next step', 'Next step due', 'Current status'].forEach(h =>
        t.ok(r.cols.includes(h), `the workbook register has ${h}`));
      t.eq(r.cols.includes('Notes'), false, 'Notes is now Current status');
      t.eq(r.regA[r.cols.indexOf('Reached')], 'Not yet', 'register row: reached');
      t.eq(r.regA[r.cols.indexOf('Next step')], 'Certified letter', 'register row: next step');
      t.eq(r.histCols[0], 'Parcel #', 'the Outreach history sheet is per parcel');
      t.eq(r.histA, ['2026-09-01', '2026-10-06', '2026-11-10'], 'one row per attempt, by date');

      t.ok(r.openOnly.includes('Parcel ' + r.A), 'history "not yet reached" includes the unreached parcel');
      t.eq(r.openOnly.includes('Parcel ' + r.B + ' '), false, 'and leaves out the reached one');
      t.ok(/No next step/.test(r.openOnly), 'a parcel with no next step is flagged');
      t.eq(/Outreach history/.test(r.none), false, '"Leave out" prints no history');
      t.eq(/Agent briefing/.test(r.none), false, 'and the briefing can be left out');

      // The print dialog: Cancel-only, so a backdrop click can't lose it.
      await app.page.evaluate(() => printRowRegister());
      await app.page.waitForTimeout(150);
      const dlg = await app.page.evaluate(() => ({
        open: document.getElementById('modal-ov').classList.contains('open'),
        radios: document.querySelectorAll('input[name="rowp-hist"]').length,
      }));
      t.ok(dlg.open, 'Print register opens a dialog first');
      t.eq(dlg.radios, 3, 'with the three outreach-history choices');
      await app.page.evaluate(() => _rowPrintGo());
      await app.page.waitForTimeout(300);
      const printed = await app.page.evaluate(() => {
        const f = document.getElementById('inline-rpt-frame');
        return f ? (f.getAttribute('srcdoc') || '') : '';
      });
      t.ok(/class="rpt-frame"/.test(printed) && /Outreach history/.test(printed), 'Print preview opens the framed register');

      // The report package's running strip sits inside the same content margins.
      const strip = await app.page.evaluate(() => _rptRunningStrip({title: 'T', sub: 'S', right: 'R', date: 'D'}));
      t.ok(strip.includes('padding:0 ' + 12 + 'mm'), 'the package running strip has the body side margins');
      t.eq(/running:/.test(await app.page.evaluate(() => _rowPrintBuild.toString())), false,
           'the register prints its title block in the body, not as a full-width strip');

      t.eq(app.errors, [], 'no page errors');
    } finally {
      await app.close();
    }
  },
};
