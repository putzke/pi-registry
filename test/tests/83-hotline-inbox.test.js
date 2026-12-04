// The Hotline inbox and Settings → Project hotlines (index.html).
//
//  - The nav item appears once a hotline exists; its badge counts voicemails
//    waiting on me plus unassigned ones.
//  - Assigned to me / Unassigned / Everyone; oldest first; a general-mailbox message shows
//    whatever project is in scope.
//  - "Log as interaction" opens the ordinary dialog PREFILLED (project, date,
//    Phone, Incoming, transcript, a "Call back" follow-up to the assignee,
//    prefilled but unticked) and
//    only SUGGESTS the contact whose phone matches; saving closes the
//    voicemail out against the new interaction.
//  - A Spanish voicemail can mark the contact LEP.
//  - Dismiss records a reason and creates no interaction.
//  - Reassign saves and asks the receiver to email the new assignee.
//  - "Log next contact" links a next contact to the original interaction,
//    can resolve its follow-up, and the thread shows in the dialog.
//  - New call (the dialpad): line + project + contact/number + my phone go to
//    the receiver; afterwards Log this call (prefilled, Outgoing) or Don't log.
//  - Settings: a menu hotline with extensions is saved; a removed extension is
//    switched off, not deleted; "what callers hear" matches the receiver.
const path = require('path');
const { pathToFileURL } = require('url');

module.exports = {
  name: 'hotline inbox — log, dismiss, reassign, threads, settings',
  async run({ t }) {
    t.seed();
    const L = await import(pathToFileURL(path.join(__dirname, '..', '..', 'supabase', 'functions', 'hotline', 'logic.mjs')).href);
    const [A, B] = (await t.sql(`select id from pi_projects where status='Active' order by id limit 2`)).map(r => String(r.id));
    await t.sql(`update pi_projects set lead='PUT' where id=$1`, [A]);
    await t.sql(`insert into pi_team_members (name, initials, email, phone, active) values ('Jeff P','PUT','putzke@demo.test','801-555-0177',true),('Sam H','SHA','sha@demo.test',null,true)`);
    // A contact on project A whose phone matches the first caller.
    const [st] = await t.sql(`select s.id from pi_stakeholders s join pi_project_stakeholders l on l.stakeholder_id = s.id::text
                               where l.project_id=$1 and coalesce(s.is_archived,false)=false order by s.id limit 1`, [A]);
    await t.sql(`update pi_stakeholders set phone='801-555-0142', lep=false where id=$1`, [st.id]);
    // A contact on project A only, whose phone matches a caller to project B — the widened match.
    const [st2] = await t.sql(`select s.id from pi_stakeholders s join pi_project_stakeholders l on l.stakeholder_id = s.id::text
                               where l.project_id=$1 and s.id<>$3 and coalesce(s.is_archived,false)=false
                                 and not exists (select 1 from pi_project_stakeholders x where x.stakeholder_id = s.id::text and x.project_id=$2)
                               order by s.id limit 1`, [A, B, st.id]);
    await t.sql(`update pi_stakeholders set phone='(385) 555-0122' where id=$1`, [st2.id]);
    const [h] = await t.sql(`insert into pi_hotlines (name, phone_number, spanish_enabled) values ('Region One','+18015550101',true) returning id`);
    await t.sql(`insert into pi_hotline_extensions (hotline_id, digit, project_id, label) values ($1,'1',$2,'the first project'),($1,'2',$3,'the second project')`, [h.id, A, B]);
    // The inbox's history shows the last 30 days, so these dates move with the
    // calendar: the October fixtures shifted by whole weeks (weekdays, and so
    // "two working days later", stay the same) to land within the last fortnight.
    const SHIFT = 7 * Math.max(0, Math.ceil((Date.now() - Date.parse('2026-10-17T00:00:00Z')) / (7 * 864e5)));
    const D = (iso) => { const s = new Date(Date.parse(iso.length === 10 ? iso + 'T12:00:00Z' : iso) + SHIFT * 864e5).toISOString(); return iso.length === 10 ? s.slice(0, 10) : s; };
    const ins = (o) => t.sql(`insert into pi_hotline_messages (hotline_id, extension_digit, project_id, language, caller_number, call_sid,
        recording_path, recording_seconds, transcript, transcript_status, status, assigned_to, received_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',$11,$12) returning id`,
      [h.id, o.d, o.p, o.lang || 'en', o.from, o.sid, o.rec || null, o.sec || 30, o.tr || null, o.ts || 'pending', o.to || null, o.at]).then(r => String(r[0].id));
    const m1 = await ins({ d: '1', p: A, from: '+18015550142', sid: 'CA1', rec: 'messages/1.mp3', tr: 'Hi, the detour sign on 400 North is down.', ts: 'done', to: 'PUT', at: D('2026-10-10T15:00:00Z') });
    const m2 = await ins({ d: '0', p: null, lang: 'es', from: '+13855550111', sid: 'CA2', ts: 'none', at: D('2026-10-09T15:00:00Z') });
    const m3 = await ins({ d: '2', p: B, from: '+13855550122', sid: 'CA3', to: 'SHA', at: D('2026-10-08T15:00:00Z') });
    const m4 = await ins({ d: '2', p: B, from: '+13855550133', sid: 'CA4', to: 'SHA', at: D('2026-10-07T15:00:00Z') });

    const app = await t.open('index.html', { email: 'putzke@demo.test' });   // initials PUT
    const notified = [];
    await app.page.route('**/functions/v1/hotline/notify', async route => {
      notified.push({ auth: route.request().headers()['authorization'], body: JSON.parse(route.request().postData() || '{}') });
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"sent":true}' });
    });
    const callbacks = [];
    await app.page.route('**/functions/v1/hotline/callback', async route => {
      callbacks.push(JSON.parse(route.request().postData() || '{}'));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"sid":"CAx"}' });
    });
    const dials = [];
    await app.page.route('**/functions/v1/hotline/dial', async route => {
      const body = JSON.parse(route.request().postData() || '{}');
      dials.push(body);
      // What the receiver does: write the call row first, then ring.
      const [c] = await t.sql(`insert into pi_hotline_calls (hotline_id, project_id, stakeholder_id, to_number, ring_number, placed_by, placed_by_email, status)
                               values ($1,$2,$3,$4,$5,$6,'putzke@demo.test','ringing') returning id`,
        [body.hotlineId, body.projectId, body.stakeholderId, body.to, body.ringMe, body.placedBy]);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, callId: c.id }) });
    });
    try {
      await app.ready();
      await app.page.evaluate(() => { window.confirm = () => true; window.alert = () => {}; });
      // ready() resolves once the data is in; the first render follows a moment later.
      await app.page.waitForFunction(() => typeof _hotWaitingForMe === 'function' && document.querySelector('.topbar'));
      await app.page.evaluate(() => refreshBadges());
      t.ok(await app.page.evaluate(() => document.getElementById('nav-hotline').style.display !== 'none'), 'the Hotline nav item shows once a hotline exists');
      t.eq(await app.page.evaluate(() => document.getElementById('nb-hot').textContent), '2', 'badge = mine (1) + unassigned (1)');

      await app.page.evaluate(() => setView('hotline'));
      const ids = () => app.page.evaluate(() => [...document.querySelectorAll('.hot-card')].map(c => c.dataset.id));
      t.eq(await ids(), [m1], 'opens on Mine');
      await app.page.evaluate(() => setHotFilter('hotWho', 'all'));
      t.eq(await ids(), [m4, m3, m2, m1], 'All, oldest first');
      await app.page.evaluate(B => { S.projectFilter = B; render(); }, B);
      t.eq(await ids(), [m4, m3, m2], 'scoped to a project: its messages plus the general mailbox');
      await app.page.evaluate(() => { S.projectFilter = null; render(); });
      const card1 = await app.page.evaluate(id => document.querySelector(`.hot-card[data-id="${id}"]`).textContent, m1);
      t.ok(/detour sign/.test(card1) && /Number matches/.test(card1) && /Play recording/.test(card1), 'a card shows the transcript, the phone match and the recording');
      const card2 = await app.page.evaluate(id => document.querySelector(`.hot-card[data-id="${id}"]`).textContent, m2);
      t.ok(/Español · LEP/.test(card2) && /General mailbox/.test(card2) && /listen to the recording/.test(card2), 'a Spanish general-mailbox message says so');

      // ── a match from another project is suggested, labelled, and added when picked ──
      const card3 = await app.page.evaluate(id => document.querySelector(`.hot-card[data-id="${id}"]`).textContent, m3);
      const aName = (await t.sql(`select name from pi_projects where id=$1`, [A]))[0].name;
      t.ok(/Number matches/.test(card3) && /— on /.test(card3) && card3.includes(aName), 'a contact on another project matches by phone, and the card says where they are');
      await app.page.evaluate(id => hotLog(id), m3);
      const use3 = await app.page.evaluate(() => document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]')?.textContent || '');
      t.ok(/\(on /.test(use3) && use3.includes(aName) && await app.page.evaluate(() => document.getElementById('f-is').value === ''), 'the Log dialog offers them, labelled, without attaching');
      const setProj = (p) => app.page.evaluate(p => { const el = document.getElementById('f-ip'); el.value = p; el.dispatchEvent(new Event('change')); }, p);
      await app.page.evaluate(() => document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]').click());
      const sel = () => app.page.evaluate(() => document.getElementById('f-is').value);
      const btn = () => app.page.evaluate(() => document.getElementById('hot-use-btns').textContent);
      t.ok(await sel() === String(st2.id), '“Use …” selects them');
      t.eq((await t.sql(`select count(*)::int n from pi_project_stakeholders where stakeholder_id=$1 and project_id=$2`, [String(st2.id), B]))[0].n, 0, '…without adding them to any project yet');
      await setProj(A);
      t.ok(await sel() === String(st2.id) && !/\(on /.test(await btn()), 'switch the project to theirs: still selected, and the “on …” label goes');
      await setProj(B);
      t.ok(await sel() === String(st2.id) && /\(on /.test(await btn()), 'switch back: the label returns');
      await app.page.evaluate(() => closeM());
      // Saved under their own project: no stray link to the project they called.
      const [m5r] = await t.sql(`insert into pi_hotline_messages (hotline_id, extension_digit, project_id, language, caller_number, call_sid, recording_seconds, transcript_status, status, received_at)
        values ($1,'2',$2,'en','+13855550122','CA5',20,'none','pending',$3) returning id`, [h.id, B, D('2026-10-06T15:00:00Z')]);
      await app.page.evaluate(() => _hotReload());
      await app.page.evaluate(id => hotLog(id), String(m5r.id));
      await app.page.evaluate(() => document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]').click());
      await setProj(A);
      await app.page.evaluate(() => { document.getElementById('f-isu').value = 'Meant the SR-154 project.'; return saveInt(); });
      const m5 = await t.until(async () => (await t.sql(`select logged_interaction_id from pi_hotline_messages where id=$1 and status='logged'`, [m5r.id]))[0]);
      const [i5] = m5 ? await t.sql(`select project_id, stakeholder_id from pi_interactions where id=$1`, [m5.logged_interaction_id]) : [{}];
      t.ok(i5 && String(i5.project_id) === A && String(i5.stakeholder_id) === String(st2.id), 'logged under the project they meant, with them as the contact');
      t.eq((await t.sql(`select count(*)::int n from pi_project_stakeholders where stakeholder_id=$1 and project_id=$2`, [String(st2.id), B]))[0].n, 0, 'no stray link to the hotline’s project');

      // ── log m1 ────────────────────────────────────────────────────────
      const intsBefore = (await t.sql(`select count(*)::int n from pi_interactions`))[0].n;
      await app.page.evaluate(id => hotLog(id), m1);
      const form = await app.page.evaluate(() => ({
        title: document.querySelector('#modal-ov .modal-title, #modal-ov h2, #modal-ov .mhead')?.textContent || document.getElementById('modal-ov').textContent.slice(0, 80),
        proj: document.getElementById('f-ip').value, ch: document.getElementById('f-ic').value, dir: document.getElementById('f-idr').value,
        date: document.getElementById('f-id').value, sum: document.getElementById('f-isu').value,
        fu: document.getElementById('f-ifu').checked, fun: document.getElementById('f-ifun').value, fud: document.getElementById('f-ifud').value,
        stake: document.getElementById('f-is').value, useBtn: !!document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]'),
      }));
      t.ok(/Log hotline voicemail/.test(form.title), 'the Log dialog opens for the voicemail');
      t.ok(form.proj === A && form.ch === 'Phone' && form.dir === 'Incoming' && form.date === D('2026-10-10'), 'prefilled: project, Phone, Incoming, the day it was left');
      t.ok(/^Hotline voicemail \(Region One, pressed 1\)/.test(form.sum) && /detour sign/.test(form.sum), 'the summary starts from the transcript');
      t.ok(!form.fu && /^Call back at \(801\) 555-0142/.test(form.fun) && form.fud === D('2026-10-13'), 'the “Call back” follow-up is prefilled (due two working days later) but NOT ticked');
      // This voicemail does need a scheduled call-back: tick it.
      await app.page.evaluate(() => { const cb = document.getElementById('f-ifu'); cb.checked = true; cb.dispatchEvent(new Event('change')); });
      t.ok(form.stake === '' && form.useBtn, 'the matching contact is suggested, not attached');
      await app.page.evaluate(() => document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]').click());
      await app.page.evaluate(() => saveInt());
      const logged = await t.until(async () => (await t.sql(`select * from pi_hotline_messages where id=$1 and status='logged'`, [m1]))[0]);
      t.ok(logged && logged.logged_interaction_id && logged.closed_by === 'PUT' && logged.audio_purge_after, 'the voicemail is closed out against the interaction, with a recording clean-up date');
      const [int1] = await t.sql(`select * from pi_interactions where id=$1`, [logged && logged.logged_interaction_id]);
      t.ok(int1 && String(int1.stakeholder_id) === String(st.id) && int1.channel === 'Phone' && int1.direction === 'Incoming' && int1.follow_up === true, 'the interaction carries the chosen contact and the follow-up');
      t.eq((await t.sql(`select count(*)::int n from pi_interactions`))[0].n, intsBefore + 1, 'exactly one interaction');
      const days = (new Date(logged.audio_purge_after) - new Date(logged.closed_at)) / 864e5;
      t.ok(Math.round(days) === 90, 'recording kept 90 days after logging');

      // ── Spanish m2: choose a project, mark LEP ─────────────────────────
      await app.page.evaluate(id => hotLog(id), m2);
      t.ok(await app.page.evaluate(() => document.getElementById('f-ihot-lep')?.checked === true), 'Spanish: “mark as LEP” offered and ticked');
      t.eq(await app.page.evaluate(() => document.getElementById('f-ip').value), '', 'general mailbox: the project is left for staff to choose');
      await app.page.evaluate(({ A, sid }) => { const ps = document.getElementById('f-ip'); ps.value = A; updateIntStakeholders(); _intSetStake(sid); }, { A, sid: String(st.id) });
      await app.page.evaluate(() => saveInt());
      t.ok(await t.until(async () => (await t.sql(`select lep from pi_stakeholders where id=$1`, [st.id]))[0].lep === true), 'the contact is now marked LEP');
      t.ok(await t.until(async () => (await t.sql(`select status from pi_hotline_messages where id=$1`, [m2]))[0].status === 'logged'), 'Spanish voicemail logged');

      // ── dismiss m3 ─────────────────────────────────────────────────────
      const n0 = (await t.sql(`select count(*)::int n from pi_interactions`))[0].n;
      await app.page.evaluate(id => hotDismiss(id), m3);
      await app.page.evaluate(() => { document.getElementById('f-hd-reason').value = 'Wrong number'; document.getElementById('f-hd-note').value = 'asked for the DMV'; });
      await app.page.evaluate(() => saveHotDismiss());
      const [d3] = await t.sql(`select * from pi_hotline_messages where id=$1`, [m3]);
      t.ok(d3.status === 'dismissed' && d3.dismiss_reason === 'Wrong number — asked for the DMV' && d3.closed_by === 'PUT', 'dismissed with the reason');
      t.eq((await t.sql(`select count(*)::int n from pi_interactions`))[0].n, n0, 'dismissing creates no interaction');

      // ── reassign m4 ────────────────────────────────────────────────────
      await app.page.evaluate(id => hotReassign(id, 'PUT'), m4);
      const [r4] = await t.sql(`select assigned_to, assigned_by from pi_hotline_messages where id=$1`, [m4]);
      t.ok(r4.assigned_to === 'PUT' && r4.assigned_by === 'PUT', 'reassigned');
      t.ok(notified.length === 1 && String(notified[0].body.messageId) === m4 && /^Bearer /.test(notified[0].auth), 'the receiver was asked to email the new assignee, with my session');

      // ── closed list ────────────────────────────────────────────────────
      await app.page.evaluate(() => setHotFilter('hotTab', 'closed'));
      const closed = await app.page.evaluate(() => document.getElementById('hot-list').textContent);
      t.ok(/Logged by PUT/.test(closed) && /Dismissed — Wrong number/.test(closed) && /Open interaction/.test(closed), 'Logged & dismissed lists both, with a link to the interaction');

      // ── threads ────────────────────────────────────────────────────────
      const parentId = String(logged.logged_interaction_id);
      await app.page.evaluate(id => openEditIntModal(id), parentId);
      t.ok(await app.page.evaluate(() => !!document.querySelector('#modal-ov button[onclick^="logRelatedInt"]')), 'the edit dialog has “Log next contact”');
      await app.page.evaluate(id => logRelatedInt(id), parentId);
      await app.page.waitForFunction(() => /Next contact on/.test(document.getElementById('modal-ov').textContent));
      t.ok(await app.page.evaluate(() => document.getElementById('f-irelres') && document.getElementById('f-irelres').checked), '“This resolves the follow-up” is offered, ticked');
      await app.page.evaluate(() => { document.getElementById('f-isu').value = 'Called back; crew reset the sign.'; document.getElementById('f-idr').value = 'Outgoing'; });
      await app.page.evaluate(() => saveInt());
      const child = await t.until(async () => (await t.sql(`select * from pi_interactions where related_to=$1`, [parentId]))[0]);
      t.ok(child && /crew reset/.test(child.summary), 'the callback is its own interaction, linked to the voicemail');
      const [par] = await t.sql(`select follow_up_done, follow_up_resolution from pi_interactions where id=$1`, [parentId]);
      t.ok(par.follow_up_done === true && /Replied by phone/.test(par.follow_up_resolution || ''), 'and resolves the voicemail’s follow-up');
      await app.page.evaluate(id => openEditIntModal(id), parentId);
      t.ok(await app.page.evaluate(() => /Conversation · 2 contacts/.test(document.getElementById('modal-ov').textContent)), 'the voicemail’s dialog shows the conversation');
      await app.page.evaluate(() => closeM());

      // ── Settings ───────────────────────────────────────────────────────
      await app.page.evaluate(() => setView('settings'));
      t.ok(await app.page.evaluate(() => /Region One/.test(document.getElementById('hotline-card-body').textContent)), 'Settings lists the hotline');
      await app.page.evaluate(({ A, B }) => {
        openHotlineModal();
        document.getElementById('f-hl-name').value = 'Weber County';
        document.getElementById('f-hl-num').value = '(801) 555-0199';
        document.querySelector('input[name="f-hl-mode"][value="menu"]').checked = true; _hotModeChanged();
        _hotAddExt();
        const rows = document.querySelectorAll('#f-hl-exts .hot-ext-row');
        rows[0].querySelector('.hx-proj').value = A; rows[0].querySelector('.hx-label').value = 'the first project';
        rows[1].querySelector('.hx-proj').value = B; rows[1].querySelector('.hx-label').value = 'the second project';
        document.getElementById('f-hl-es').checked = false;
        document.getElementById('f-hl-assignee').value = 'SHA'; _hotPreview();
      }, { A, B });
      const preview = await app.page.evaluate(() => document.getElementById('f-hl-preview').textContent);
      const want = L.menuText({ spanish_enabled: false }, [{ digit: '1', label: 'the first project' }, { digit: '2', label: 'the second project' }], 'en');
      t.ok(preview.includes(want), '“What callers hear” matches the receiver’s own menu');
      await app.page.evaluate(() => saveHotline());
      const [wh] = await t.sql(`select * from pi_hotlines where name='Weber County'`);
      t.ok(wh && wh.phone_number === '+18015550199' && wh.spanish_enabled === false && !wh.project_id, 'the hotline is saved, number in E.164');
      t.eq(wh.default_assignee, 'SHA', 'the fallback person (no PI Lead / general mailbox) is saved');
      const greet = await app.page.evaluate(() => _hotGreeting({ name: 'Test Hotline' }, 'en'));
      t.ok(/the Test hotline\./.test(greet) && greet === L.greetingParts({ name: 'Test Hotline' }, 'en').replace(/<[^>]+>/g, ''), 'the greeting preview matches the receiver and never says “Hotline hotline”');
      t.eq((await t.sql(`select digit from pi_hotline_extensions where hotline_id=$1 and active order by digit`, [wh.id])).map(r => r.digit), ['1', '2'], 'two extensions');
      await app.page.evaluate(id => { openHotlineModal(id); document.querySelectorAll('#f-hl-exts .hot-ext-row')[1].remove(); }, String(wh.id));
      await app.page.evaluate(() => saveHotline());
      const ex = await t.sql(`select digit, active from pi_hotline_extensions where hotline_id=$1 order by digit`, [wh.id]);
      t.eq(ex, [{ digit: '1', active: true }, { digit: '2', active: false }], 'a removed extension is switched off, not deleted');
      t.eq(JSON.stringify(await app.page.evaluate(() => HOT_NOT_US_AREA)), JSON.stringify(L.NOT_US_AREA_CODES), 'the app refuses the same Caribbean / Bermuda area codes as the receiver');
      t.ok(await app.page.evaluate(() => /outside the United States/.test(_hotWhyNot('268-555-0100', 'the number to call')) && _hotWhyNot('801-652-4008', 'x') === '' && !_hotCallable('+18765550100')),
        'the dialog explains a Caribbean number instead of sending it');
      t.ok(L.menuText({ spanish_enabled: true }, [{ digit: '1', label: 'x' }], 'en') === await app.page.evaluate(() => _hotMenuText({ spanishEnabled: true }, [{ digit: '1', label: 'x' }], 'en'))
        && L.menuText({ spanish_enabled: true }, [{ digit: '1', label: 'x', label_es: 'y' }], 'es') === await app.page.evaluate(() => _hotMenuText({ spanishEnabled: true }, [{ digit: '1', label: 'x', labelEs: 'y' }], 'es')),
        'the app’s menu text and the receiver’s agree, English and Spanish');
      // The page's CSP falls back to default-src 'self' for audio; without a
      // media-src naming both Supabase projects the player loads nothing.
      const csp = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'index.html'), 'utf8').match(/Content-Security-Policy" content="([^"]*)"/)[1];
      const media = (csp.match(/media-src([^;]*)/) || [, ''])[1];
      t.ok(/ncfbblhlsiglxkoiounv\.supabase\.co/.test(media) && /oxbonrnilvadszgfctfl\.supabase\.co/.test(media), 'the CSP lets the recording player load audio from both Supabase projects');
      // ── Ring-through settings ─────────────────────────────────────────
      await app.page.evaluate(() => { setView('settings'); });
      const def = await app.page.evaluate(() => { const el = document.getElementById('hot-defaults');
        return { on: el.querySelector('.rf-on').checked, secs: el.querySelector('.rf-secs').value, start: el.querySelector('.rf-start').value, end: el.querySelector('.rf-end').value,
          days: [...el.querySelectorAll('.rf-day')].filter(x => x.checked).map(x => x.value).join(',') }; });
      t.ok(def.on && def.secs === '12' && def.start === '07:00' && def.end === '18:00' && def.days === '1,2,3,4,5', 'Settings opens on the defaults: ring the PI Lead 12 s, Mon–Fri 7:00–18:00');
      const alerts = [];
      await app.page.exposeFunction('_testAlert', m => { alerts.push(m); });
      await app.page.evaluate(() => { window.alert = m => window._testAlert(String(m)); });
      await app.page.evaluate(() => { document.querySelector('#hot-defaults .rf-secs').value = '3'; return saveHotlineDefaults(); });
      await t.until(async () => alerts.length > 0);
      t.ok(/5 to 60/.test(alerts[0] || '') && (await t.sql(`select count(*)::int n from pi_hotline_settings`))[0].n === 0, 'a ring time under 5 seconds is refused, nothing saved');
      await app.page.evaluate(() => { const el = document.getElementById('hot-defaults');
        el.querySelector('.rf-secs').value = '15'; el.querySelector('.rf-start').value = '06:30';
        el.querySelector('.rf-day[value="6"]').checked = true; return saveHotlineDefaults(); });
      const gs = await t.until(async () => (await t.sql(`select * from pi_hotline_settings where id=1`))[0]);
      t.ok(gs && gs.ring_enabled === true && gs.ring_seconds === 15 && gs.hours_start === '06:30' && gs.hours_end === '18:00' && gs.hours_days === '1,2,3,4,5,6',
        'the all-hotlines defaults save: 15 s, 6:30–18:00, Mon–Sat');
      t.ok(await app.page.evaluate(() => /Rings the PI Lead 15 s, Mon–Sat 6:30 am–6:00 pm/.test(document.getElementById('hotline-card-body').textContent)), 'each hotline row says what happens when a call comes in');
      // The app reads the layers exactly as the receiver does.
      const cases = [
        [null, {}, null],
        [{ ringEnabled: false, ringSeconds: 15, hoursStart: '06:00', hoursEnd: '17:00', hoursDays: '1,2,3', timezone: 'America/Denver' }, { ringMode: 'on' }, { hoursStart: '09:00' }],
        [{ ringEnabled: true }, { ringSeconds: 99, ringMode: 'off' }, { ringMode: 'on', hoursDays: '0,6' }],
      ];
      const snake = o => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [{ ringEnabled: 'ring_enabled', ringSeconds: 'ring_seconds', ringMode: 'ring_mode', hoursStart: 'hours_start', hoursEnd: 'hours_end', hoursDays: 'hours_days', timezone: 'timezone' }[k], v]));
      const appRes = await app.page.evaluate(cs => cs.map(c => _hotRingSettings(...c)), cases);
      t.eq(appRes, cases.map(c => L.ringSettings(snake(c[0]), snake(c[1]), snake(c[2]))), 'the app and the receiver resolve ringing and hours the same way');
      // A hotline's own settings, and a project's on its menu.
      await app.page.evaluate(id => openHotlineModal(id), String(wh.id));
      await app.page.evaluate(B => {
        _hotAddExt(); const rs = document.querySelectorAll('#f-hl-exts .hot-ext-row'); rs[1].querySelector('.hx-proj').value = B; rs[1].querySelector('.hx-label').value = 'the second project';
        const sel = document.getElementById('f-hl-ruse'); sel.value = 'custom'; _hotToggleCustom(sel);
        const r = document.getElementById('f-hl-ring'); r.querySelector('.rf-secs').value = '20'; r.querySelector('.rf-end').value = '17:00';
        const row = document.querySelector('#f-hl-exts .hot-ext-row'); row.querySelector('.hx-hours-btn').click();
        const es = row.querySelector('.hx-ruse'); es.value = 'custom'; _hotToggleCustom(es);
        const c = row.querySelector('.rf-custom'); c.querySelector('.rf-start').value = '08:00'; c.querySelector('.rf-end').value = '12:00';
        _hotPreview();
      }, B);
      t.ok(await app.page.evaluate(() => /rings for 20 seconds/.test(document.getElementById('f-hl-preview').textContent)), '“What callers hear” includes the ringing');
      await app.page.evaluate(() => saveHotline());
      const wh2 = await t.until(async () => (await t.sql(`select * from pi_hotlines where id=$1 and ring_seconds is not null`, [wh.id]))[0]);
      t.ok(wh2 && wh2.ring_mode === 'on' && wh2.ring_seconds === 20 && wh2.hours_start === '06:30' && wh2.hours_end === '17:00', 'a hotline can have its own ring time and hours');
      const exs = await t.sql(`select digit, ring_mode, hours_start, hours_end from pi_hotline_extensions where hotline_id=$1 and active order by digit`, [wh.id]);
      t.ok(exs[0].hours_start === '08:00' && exs[0].hours_end === '12:00' && exs[0].ring_mode === 'on' && exs[1].hours_start === null && exs[1].ring_mode === null,
        'a project on the menu can have its own hours; the other keeps the hotline’s');
      await app.page.evaluate(id => openHotlineModal(id), String(wh.id));
      t.ok(await app.page.evaluate(() => document.getElementById('f-hl-ruse').value === 'custom'
        && document.querySelector('#f-hl-exts .hot-ext-row .hx-ruse').value === 'custom'), 'reopening shows both custom settings');
      await app.page.evaluate(() => { const sel = document.getElementById('f-hl-ruse'); sel.value = 'default'; _hotToggleCustom(sel); return saveHotline(); });
      const wh3 = await t.until(async () => (await t.sql(`select * from pi_hotlines where id=$1 and ring_seconds is null`, [wh.id]))[0]);
      t.ok(wh3 && wh3.ring_mode === null && wh3.hours_start === null && wh3.hours_days === null, 'back to “Use the defaults” clears the hotline’s own settings');
      // ── Call back from the hotline number ───────────────────────────────
      await app.page.evaluate(() => { S.hotTab = 'pending'; S.hotWho = 'all'; S.projectFilter = null; setView('hotline'); });
      t.ok(await app.page.evaluate(id => !!document.querySelector(`.hot-card[data-id="${id}"] button[onclick^="hotCallBack"]`), m4), 'a waiting voicemail has a Call back button');
      await app.page.evaluate(id => hotCallBack(id), m4);
      t.eq(await app.page.evaluate(() => document.getElementById('f-hcb-phone').value), '(801) 555-0177', '“Ring me at” is prefilled from my PI team entry');
      t.ok(await app.page.evaluate(() => /not recorded/.test(document.getElementById('modal-body')?.textContent || document.body.textContent)), 'the dialog says the call is not recorded');
      await app.page.evaluate(() => hotCallBackGo());
      await app.page.waitForFunction(() => !S.hotCallId);
      t.ok(callbacks.length === 1 && String(callbacks[0].messageId) === m4 && callbacks[0].ringMe === '+18015550177', 'Call me now asks the receiver to ring my phone for that voicemail');
      t.eq(await app.page.evaluate(() => localStorage.getItem('cc_callback_phone')), '(801) 555-0177', 'my number is remembered for next time');

      // ── New call — the dialpad ──────────────────────────────────────────
      await app.page.evaluate(A => { S.projectFilter = A; S.hotTab = 'pending'; setView('hotline'); }, A);
      t.ok(await app.page.evaluate(() => !!document.querySelector('.topbar button[onclick^="hotNewCall"]')), 'the Hotline view has a New call button');
      await app.page.evaluate(() => hotNewCall());
      const nc = await app.page.evaluate(() => ({
        line: document.getElementById('f-hnc-line').value, proj: document.getElementById('f-hnc-proj').value,
        projOpts: [...document.getElementById('f-hnc-proj').options].map(o => o.value),
        stakes: [...document.getElementById('f-hnc-stake').options].map(o => o.value), me: document.getElementById('f-hnc-me').value }));
      t.ok(nc.line === String(h.id) && nc.proj === A && nc.projOpts.includes(B) && !nc.projOpts.some(v => v && v !== A && v !== B),
        'it opens on the hotline serving the project in scope, offering only that hotline’s projects');
      t.ok(nc.stakes.includes(String(st.id)) && nc.me === '(801) 555-0177', 'the project’s contacts with a phone are offered; Ring me at is prefilled');
      await app.page.evaluate(id => { const s = document.getElementById('f-hnc-stake'); s.value = id; s.onchange(); }, String(st.id));
      t.eq(await app.page.evaluate(() => document.getElementById('f-hnc-to').value), '(801) 555-0142', 'picking a contact fills the number');
      await app.page.evaluate(() => { const i = document.getElementById('f-hnc-to'); i.value = '(801) 555-0199'; i.oninput(); });
      t.eq(await app.page.evaluate(() => document.getElementById('f-hnc-stake').value), '', 'typing another number drops the contact, so the log can’t name the wrong person');
      await app.page.evaluate(id => { const s = document.getElementById('f-hnc-stake'); s.value = id; s.onchange(); }, String(st.id));
      await app.page.evaluate(() => hotNewCallGo());
      await app.page.waitForFunction(() => /Log this call/.test(document.body.textContent) && /press 1/.test(document.body.textContent));
      t.ok(dials.length === 1 && dials[0].to === '+18015550142' && dials[0].ringMe === '+18015550177' && String(dials[0].hotlineId) === String(h.id)
        && dials[0].projectId === A && String(dials[0].stakeholderId) === String(st.id) && dials[0].placedBy === 'PUT',
        'Call me now asks the receiver to place the call: line, number, my phone, project, contact');
      const [call1] = await t.sql(`select id from pi_hotline_calls order by id desc limit 1`);
      await app.page.evaluate(() => refreshBadges());
      const badgeWithCall = await app.page.evaluate(() => Number(document.getElementById('nb-hot').textContent));
      // Log it: the ordinary dialog, prefilled.
      await app.page.evaluate(id => hotCallLog(String(id)), call1.id);
      const lf = await app.page.evaluate(() => ({ p: document.getElementById('f-ip').value, s: document.getElementById('f-is').value,
        c: document.getElementById('f-ic').value, d: document.getElementById('f-idr').value, su: document.getElementById('f-isu').value,
        title: document.getElementById('modal-ov').textContent }));
      t.ok(/Log hotline call/.test(lf.title) && lf.p === A && lf.s === String(st.id) && lf.c === 'Phone' && lf.d === 'Outgoing' && /Called \(801\) 555-0142 from the Region One hotline/.test(lf.su),
        'Log this call opens the dialog prefilled: project, contact, Phone, Outgoing');
      await app.page.evaluate(() => { document.getElementById('f-isu').value += 'Explained the weekend closure.'; return saveInt(); });
      const c1 = await t.until(async () => (await t.sql(`select outcome, logged_interaction_id, decided_by from pi_hotline_calls where id=$1 and outcome is not null`, [call1.id]))[0]) || {};
      const [li] = c1.logged_interaction_id ? await t.sql(`select direction, summary from pi_interactions where id=$1`, [c1.logged_interaction_id]) : [{}];
      t.ok(c1.outcome === 'logged' && li.direction === 'Outgoing' && /weekend closure/.test(li.summary) && c1.decided_by === 'PUT', 'saving marks the call logged against the new interaction');
      t.eq(await app.page.evaluate(() => Number(document.getElementById('nb-hot').textContent)), badgeWithCall - 1, 'a call waiting on my decision counts on the badge until it is decided');
      // A second call, not logged.
      await app.page.evaluate(() => hotNewCall());
      await app.page.evaluate(() => { document.getElementById('f-hnc-to').value = '435-555-0188'; return hotNewCallGo(); });
      await app.page.waitForFunction(() => /Don’t log/.test(document.body.textContent));
      const [call2] = await t.sql(`select id from pi_hotline_calls order by id desc limit 1`);
      const ints2 = (await t.sql(`select count(*)::int n from pi_interactions`))[0].n;
      await app.page.evaluate(id => hotCallSkip(String(id)), call2.id);
      t.eq((await t.sql(`select outcome from pi_hotline_calls where id=$1`, [call2.id]))[0].outcome, 'not_logged', 'Don’t log records the choice');
      t.eq((await t.sql(`select count(*)::int n from pi_interactions`))[0].n, ints2, '…and creates no interaction');
      await app.page.evaluate(() => { S.hotHistKind = 'calls'; setHotFilter('hotTab', 'closed'); });
      const rows = await app.page.evaluate(() => [...document.querySelectorAll('.hot-call')].map(r => r.textContent));
      t.ok(rows.length === 2 && /Not logged/.test(rows[0]) && /Logged/.test(rows[1]) && /by PUT/.test(rows[1]), 'History → Calls lists each call, who placed it and what was decided');
      // ── The history table: toolbar beside the title, sortable, groupable ─
      const tb = await app.page.evaluate(() => { const t = document.querySelector('.topbar'); const kids = [...t.children];
        return { tools: kids.findIndex(k => k.id === 'hot-tools'), sp: kids.findIndex(k => k.classList.contains('topbar-sp')), proj: !!document.querySelector('#hot-tools #hot-proj') }; });
      t.ok(tb.tools === 1 && tb.sp > tb.tools && tb.proj, 'New call and the project picker sit right after the title, not pushed to the right');
      const callIds = () => app.page.evaluate(() => [...document.querySelectorAll("#hot-list tr.hot-call")].map(r => r.dataset.id));
      const newestFirst = await callIds();
      await app.page.evaluate(() => hotSortBy('when'));
      const oldestFirst = await callIds();
      t.ok(newestFirst.length === 2 && oldestFirst.join() === newestFirst.slice().reverse().join(), 'newest first by default; clicking Date & time reverses it');
      t.ok(await app.page.evaluate(() => /▲/.test(document.querySelector('th[data-sort="when"]').textContent)), 'the sorted column shows its direction');
      await app.page.evaluate(() => { S.hotSort = null; hotToggleGroup(); });
      const grp = await app.page.evaluate(() => [...document.querySelectorAll('#hot-list tr')].map(r => r.className));
      t.ok(grp.filter(c => c === 'hot-group').length >= 1 && grp[1] === 'hot-group' && grp.filter(c => c === 'hot-call').length === 2, 'Group by caller puts a header row over each number’s calls');
      await app.page.evaluate(() => { S.hotGroup = false; render(); });
      // ── An answered hotline call waits for review ────────────────────
      const [ac] = await t.sql(`insert into pi_hotline_calls (direction, hotline_id, project_id, to_number, ring_number, placed_by, placed_by_email, call_sid, status, duration_seconds)
        values ('inbound',$1,$2,'+18015550142','+18015550177','PUT','putzke@demo.test','CA${'9'.repeat(32)}','completed',95) returning id`, [h.id, A]);
      await app.page.evaluate(async () => { await _hotReload(); S.projectFilter = null; S.hotTab = 'calls'; setView('hotline'); });
      const inRow = await app.page.evaluate(id => document.querySelector(`.hot-call[data-id="${id}"]`)?.textContent || '', String(ac.id));
      t.ok(/Answered call to Region One/.test(inRow) && /answered by PUT/.test(inRow) && /1:35/.test(inRow) && /Not decided yet/.test(inRow), 'Calls to log shows the answered call: who took it, how long, not yet decided');
      await app.page.evaluate(id => hotCallLog(String(id)), ac.id);
      const af = await app.page.evaluate(() => ({ d: document.getElementById('f-idr').value, su: document.getElementById('f-isu').value,
        use: !!document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]'), stake: document.getElementById('f-is').value }));
      t.ok(af.d === 'Incoming' && /^Hotline call from \(801\) 555-0142 to the Region One hotline, answered by PUT \(1:35\)\./.test(af.su) && af.use && af.stake === '',
        'Log this call opens prefilled as Incoming, and only suggests the contact whose phone matches');
      await app.page.evaluate(() => { document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]').click(); document.getElementById('f-isu').value += 'Asked about night work.'; return saveInt(); });
      const acDone = await t.until(async () => (await t.sql(`select outcome, logged_interaction_id from pi_hotline_calls where id=$1 and outcome is not null`, [ac.id]))[0]);
      const [aInt] = acDone ? await t.sql(`select direction, stakeholder_id from pi_interactions where id=$1`, [acDone.logged_interaction_id]) : [{}];
      t.ok(acDone && acDone.outcome === 'logged' && aInt.direction === 'Incoming' && String(aInt.stakeholder_id) === String(st.id), 'saved: an Incoming interaction with the chosen contact; the call is marked logged');
      // ── An outbound call to a typed number that belongs to a contact ─
      const [oc] = await t.sql(`insert into pi_hotline_calls (hotline_id, project_id, to_number, ring_number, placed_by, placed_by_email, status)
        values ($1,$2,'+18015550142','+18015550177','PUT','putzke@demo.test','completed') returning id`, [h.id, A]);
      await app.page.evaluate(async () => { await _hotReload(); render(); });
      await app.page.evaluate(id => hotCallLog(String(id)), oc.id);
      const of = await app.page.evaluate(() => ({ d: document.getElementById('f-idr').value, stake: document.getElementById('f-is').value,
        use: !!document.querySelector('#modal-ov button[onclick^="_hotUseMatch"]') }));
      t.ok(of.d === 'Outgoing' && of.use && of.stake === '', 'an outbound call to a number that matches a contact suggests them too (not attached)');
      await app.page.evaluate(() => closeM());
      // ── General mailbox: the match names the contact's project ─────────
      const wl = await app.page.evaluate(({ sid, A }) => {
        const s = DB.getActive('stakeholders').find(x => String(x.id) === sid);
        return { none: _hotWhereLabel(s, ''), own: _hotWhereLabel(s, A), name: _hotProjName(A) };
      }, { sid: String(st.id), A });
      t.ok(wl.none === 'on ' + wl.name && wl.own === '', 'with no project yet the match says which project the contact is on; on their own project it says nothing');
      // ── The Hotline view refreshes every 30 s; other views every 60 s ──
      const ticks = await app.page.evaluate(() => {
        const real = window._bgRefreshTick; let n = 0; window._bgRefreshTick = () => { n++; };
        const out = [];
        S.view = 'hotline';   _bgLastTickAt = Date.now() - 31000; _bgRefreshTimer(); out.push(n);
        S.view = 'dashboard'; _bgLastTickAt = Date.now() - 31000; _bgRefreshTimer(); out.push(n);
        _bgLastTickAt = Date.now() - 61000; _bgRefreshTimer(); out.push(n);
        window._bgRefreshTick = real; S.view = 'hotline';
        return out;
      });
      t.eq(ticks, [1, 1, 2], 'Hotline refreshes after 30 s; other views wait the full minute');
      t.eq(app.errors, [], 'no page errors');
    } finally { await app.close(); }
  },
};
