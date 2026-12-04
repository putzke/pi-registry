// A dialog with a Cancel button closes only by Cancel / ✕ / its own buttons
// (Jeff, Dec 2026). Reported on DEV: an edited interaction summary "didn't
// save" the first time — the server log showed no save was ever sent. A click
// on the dimmed backdrop closed the edit dialog and discarded the edit, and
// nothing on screen told that apart from a save. Dialogs without Cancel
// (read-only, "Close" only) still close on the backdrop.
module.exports = {
  name: 'edit dialogs ignore a click outside; Cancel / ✕ close them',
  async run({ t }) {
    t.seed();
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();
      const p = app.page;
      const isOpen = () => p.evaluate(() => document.getElementById('modal-ov').classList.contains('open'));
      const backdrop = async () => { await p.mouse.click(5, 5); await p.waitForTimeout(150); };
      const id = await p.evaluate(() => String(DB.get('interactions')[0].id));

      await p.evaluate(async id => { await openEditIntModal(id); }, id);
      await p.fill('#f-isu', 'typed but not saved');
      await backdrop();
      t.ok(await isOpen(), 'a click outside the Edit interaction dialog does not close it');
      t.eq(await p.evaluate(() => document.getElementById('f-isu').value), 'typed but not saved', 'and the typing is still there');
      await p.click('#m-ftr button:text-is("Cancel")'); await p.waitForTimeout(100);
      t.ok(!(await isOpen()), 'Cancel closes it');

      await p.evaluate(async id => { await openEditIntModal(id); }, id);
      await p.click('.mhdr button'); await p.waitForTimeout(100);
      t.ok(!(await isOpen()), 'the ✕ closes it');

      // Another edit dialog with Cancel: the contact dialog.
      const sid = await p.evaluate(() => String(DB.get('stakeholders')[0].id));
      await p.evaluate(async sid => { await openStakeModal(sid); }, sid);
      await backdrop();
      t.ok(await isOpen(), 'the same for the contact dialog');
      await p.evaluate(() => closeM());

      // A dialog with no Cancel still closes on the backdrop.
      await p.evaluate(() => openM('Info', '<p>Read only</p>', '<button class="btn" onclick="closeM()">Close</button>'));
      await backdrop();
      t.ok(!(await isOpen()), 'a Close-only dialog still closes on a click outside');
    } finally { await app.close(); }
  }
};
