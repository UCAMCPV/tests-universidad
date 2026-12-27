const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.TEST_URL || 'http://127.0.0.1:8000';

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => sessionStorage.setItem('tu-gate', '1'));
    for (const bank of ['ABD/abd-banco-final-t1', 'CalidadSoftware/cs-banco-final-t4-7']) {
      await page.goto(base + '/' + bank + '.html');
      const count = await page.evaluate(() => {
        const {QS, grade, startRun} = window.__banco;
        for (const q of QS) {
          startRun([q], 'study', 'Prueba');
          route();
          if (q.t === 'diag' && document.querySelectorAll('.g-drop').length !== q.ans.length)
            throw Error('Faltan zonas en P' + q.n);
          const run = window.__run();
          if (q.ans) {
            for (const word of q.ans) revealOne(q);
          } else {
            run.ans[q.id] = ['test','calc'].includes(q.t) ? q.key[0] : q.key;
          }
          if (!grade(q, run.ans[q.id]).full) throw Error('Corrección de P' + q.n);
          run.checked[q.id] = true;
          route();
          if (!document.querySelector('#retry')) throw Error('Falta repetir en P' + q.n);
        }
        return QS.length;
      });
      assert.equal(count, 300);
    }
    await page.click('#retry');
    assert.equal(await page.locator('#check').count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
