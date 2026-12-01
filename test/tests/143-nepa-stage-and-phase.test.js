// NEPA classification vs stage vs phase (DEV, Dec 2026, Jeff).
// Before: the CE stage list repeated the classification ("CE"), every stage
// list carried "N/A" (a classification, not a stage), the Phase list carried
// "CatEx / CE" (the classification again), and the NEPA / Compliance section
// was collapsed behind a small arrow — easy to miss, so a CE project could
// sit with Classification N/A and no checklist. Now: CE stages read Pre-NEPA /
// CE in progress / CE approved / Post-NEPA, no N/A stage, no CatEx phase (an
// old one is kept, never silently changed), the section is always open with a
// hint, and the portal doesn't call a design-phase CE "Construction".
const fs = require('fs'), path = require('path');
module.exports = {
  name: 'NEPA — stage names, no N/A stage, no CatEx phase, section always open',
  async run({ t }) {
    t.seed();
    const app = await t.open('index.html', { email: 'putzke@demo.test' });
    try {
      await app.ready();
      const p = app.page;
      p.on('dialog', d => d.accept());
      const r = await p.evaluate(async () => {
        const pr = (DB.get('projects') || []).find(x => x.status === 'Active');
        // An old record: phase CatEx / CE, CE with the old "CE" stage.
        const all = DB.get('projects'); const i = all.findIndex(x => x.id === pr.id);
        all[i] = Object.assign({}, all[i], { phase: 'CatEx / CE', nepaClassification: 'CE', nepaStage: 'CE', pid: '23317' });
        _syncCache.projects = all;
        openProjModal(pr.id);
        const sec = document.getElementById('nepa-section');
        const out = {
          secShown: getComputedStyle(sec).display !== 'none',
          hint: (document.querySelector('.nepa-hint') || {}).textContent || '',
          stageOpts: [...document.querySelectorAll('#f-pns option')].map(o => o.textContent),
          stageSel: document.getElementById('f-pns').value,
          phaseOpts: [...document.querySelectorAll('#f-pph option')].map(o => o.textContent),
          phaseSel: document.getElementById('f-pph').value,
        };
        document.getElementById('f-pnc').value = 'EA'; _updateNepaStages('EA');
        out.eaOpts = [...document.querySelectorAll('#f-pns option')].map(o => o.textContent);
        document.getElementById('f-pnc').value = 'CE'; _updateNepaStages('CE');
        document.getElementById('f-pns').value = 'CE approved / Post-NEPA';
        document.getElementById('f-pph').value = 'Design';
        await saveProj();
        const after = DB.get('projects').find(x => String(x.id) === String(pr.id));
        out.saved = { stage: after.nepaStage, cls: after.nepaClassification, phase: after.phase };
        // A fresh project: no CatEx phase offered at all.
        closeM(); openProjModal();
        out.newPhaseOpts = [...document.querySelectorAll('#f-pph option')].map(o => o.textContent);
        out.newSecShown = getComputedStyle(document.getElementById('nepa-section')).display !== 'none';
        closeM();
        return out;
      });
      t.ok(r.secShown && r.newSecShown, 'the NEPA / Compliance section is always open');
      t.ok(/checklist/i.test(r.hint) && /Deliverables/.test(r.hint), 'a hint says the classification adds the checklist to Deliverables');
      t.eq(JSON.stringify(r.stageOpts), JSON.stringify(['Pre-NEPA', 'CE in progress', 'CE approved / Post-NEPA']), 'CE stages say what they mean; no "CE", no N/A');
      t.eq(r.stageSel, 'CE in progress', 'an old "CE" stage opens as "CE in progress"');
      t.ok(!r.eaOpts.includes('N/A') && r.eaOpts.includes('EA - Final / FONSI'), 'EA stages keep their steps, without N/A');
      t.ok(r.phaseOpts.includes('CatEx / CE') && r.phaseSel === 'CatEx / CE', 'a project that still has the old CatEx phase keeps it');
      t.ok(!r.newPhaseOpts.includes('CatEx / CE') && r.newPhaseOpts.includes('Design'), 'a new project is not offered "CatEx / CE" as a phase');
      t.eq(JSON.stringify(r.saved), JSON.stringify({ stage: 'CE approved / Post-NEPA', cls: 'CE', phase: 'Design' }), 'saved as chosen');
      // Switching to N/A sets the checklist aside; switching back restores it.
      const k = await p.evaluate(async () => {
        const pr = (DB.get('projects') || []).find(x => x.nepaClassification === 'CE');
        const all = DB.get('projects'); const i = all.findIndex(x => x.id === pr.id);
        const cl = (all[i].nepaChecklist || []).slice();
        const ceKey = NEPA_CHECKLISTS.CE[0].key, ci = cl.findIndex(x => x.key === ceKey);
        cl[ci] = Object.assign({}, cl[ci], { checked: true, checkedDate: '2026-11-02', checkedBy: 'PUT' });
        all[i] = Object.assign({}, all[i], { nepaChecklist: cl }); _syncCache.projects = all;
        const key = ceKey;
        const pick = async cls => {
          openProjModal(pr.id);
          document.getElementById('f-pnc').value = cls; _updateNepaStages(cls);
          await saveProj();
          return DB.get('projects').find(x => String(x.id) === String(pr.id));
        };
        const na = await pick('N/A');
        const panelNA = _nepaPanelHTML(na);
        const back = await pick('CE');
        const item = (back.nepaChecklist || []).find(x => x.key === key) || {};
        return {
          items: cl.length, worked: cl.filter(x => x.checked || x.startedDate || x.na).length, naKept: (na.nepaChecklist || []).length, naLive: _nepaLive(na.nepaChecklist).length,
          panelNA, backChecked: item.checked, backDate: item.checkedDate, backParked: (back.nepaChecklist || []).some(x => x.parked),
          backLive: _nepaLive(back.nepaChecklist).length,
        };
      });
      t.ok(k.items > 1, 'the CE checklist was loaded on save');
      t.ok(k.worked >= 1 && k.naKept === k.worked, 'N/A keeps every item with work on it, set aside (' + k.naKept + ')');
      t.eq(k.naLive, 0, 'and nothing counts it while N/A');
      t.eq(k.panelNA, '', 'no checklist panel while N/A');
      t.ok(k.backChecked === true && k.backDate === '2026-11-02', 'choosing CE again brings back the tick and its date');
      t.ok(!k.backParked && k.backLive > 0, 'the restored checklist is whole and counts again');
    } finally { await app.close(); }

    // Portal banner: a CE approved in design is not "Construction Phase".
    const portal = fs.readFileSync(path.join(__dirname, '../../client-portal.html'), 'utf8');
    const src = portal.slice(portal.indexOf('function nepaBanner('), portal.indexOf('\n}\n', portal.indexOf('function nepaBanner(')) + 3);
    const nepaBanner = new Function('esc', src + '\nreturn nepaBanner;')(x => String(x));
    t.ok(/NEPA cleared/.test(nepaBanner({ nepa_classification: 'CE', nepa_stage: 'CE approved / Post-NEPA' })), 'portal: CE approved reads "NEPA cleared"');
    t.ok(/Construction Phase/.test(nepaBanner({ nepa_classification: 'EA', nepa_stage: 'Post-NEPA / Construction' })), 'portal: Post-NEPA / Construction still reads Construction Phase');
    t.ok(/CE in progress/.test(nepaBanner({ nepa_classification: 'CE', nepa_stage: 'CE in progress' })), 'portal: CE in progress shown as the stage');
  }
};
