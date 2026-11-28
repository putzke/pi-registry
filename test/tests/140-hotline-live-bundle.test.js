// sql/fixes/2026-11-28_hotline_live_bundle.sql — the one paste that puts the
// hotline on LIVE. It must carry the six hotline migrations unchanged, and add
// LIVE's two-step rule (aal2) to the hotline tables and the hotline-audio
// storage, which the DEV-written migrations leave out. Run here in a
// rolled-back transaction: a staff session without the code sees nothing.
const fs = require('fs');
const path = require('path');

module.exports = {
  name: 'hotline LIVE bundle — the six migrations unchanged, plus the two-step rule',
  async run({ t, db }) {
    const root = path.join(__dirname, '..', '..');
    const read = f => fs.readFileSync(path.join(root, f), 'utf8');
    const bundle = read('sql/fixes/2026-11-28_hotline_live_bundle.sql');
    const files = ['sql/2026-10-12_hotlines.sql', 'sql/2026-10-17_hotline_live_transcript.sql', 'sql/2026-10-18_hotline_junk_cleanup.sql',
      'sql/2026-10-19_hotline_menu_recording.sql', 'sql/2026-10-25_hotline_voicemail_recording.sql', 'sql/2026-11-28_team_hotline_email.sql'];
    let last = -1;
    for (const f of files) {
      const at = bundle.indexOf(read(f));
      t.ok(at > last, `${f} is in the bundle, unchanged and in order`);
      last = at;
    }

    t.seed();
    const c = await db.pool.connect();
    try {
      await c.query('begin');
      await c.query(bundle);
      await c.query(`insert into pi_hotlines (name, phone_number) values ('Bundle Test','+18015550188')`);
      await c.query(`insert into storage.buckets (id, name) values ('hotline-audio','hotline-audio') on conflict do nothing`);
      await c.query(`insert into storage.objects (bucket_id, name) values ('hotline-audio', 'messages/1.mp3')`);
      const as = async (claims, q) => {
        await c.query('savepoint s'); await c.query('set local role authenticated');
        await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
        let out; try { out = (await c.query(q)).rows[0].n; } catch (e) { out = 'denied: ' + e.message; }
        await c.query('rollback to savepoint s');
        return out;
      };
      const staff = { email: 'staff@sunrise.example' };
      t.ok(await as({ ...staff, aal: 'aal2' }, `select count(*)::int n from pi_hotlines`) >= 1, 'staff signed in with the code see the hotlines');
      t.eq(await as({ ...staff, aal: 'aal1' }, `select count(*)::int n from pi_hotlines`), 0, 'staff with only a password see none');
      t.eq(await as({ ...staff, aal: 'aal1' }, `select count(*)::int n from pi_hotline_settings`), 0, '…nor the settings');
      t.eq(await as({ ...staff, aal: 'aal2' }, `select count(*)::int n from storage.objects where bucket_id='hotline-audio'`), 1, 'staff with the code can reach recordings');
      t.eq(await as({ ...staff, aal: 'aal1' }, `select count(*)::int n from storage.objects where bucket_id='hotline-audio'`), 0, 'without the code, no recordings');
      t.eq(await as({ email: 'anyone@stranger.example', aal: 'aal2' }, `select count(*)::int n from pi_hotlines`), 0, 'a non-staff login sees nothing');
      const pol = (await c.query(`select count(*)::int n from pg_policies where tablename like 'pi_hotline%' and policyname='pi_staff_or_client' and qual ilike '%aal2%'`)).rows[0].n;
      t.eq(pol, 5, 'all five hotline tables carry the two-step rule');
    } finally { await c.query('rollback').catch(() => {}); c.release(); }
  },
};
