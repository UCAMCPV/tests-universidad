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
      assert.equal(await page.locator('#retry .kbd').textContent(), 'T');
      await page.click('#retry .kbd');
      assert.equal(await page.locator('#check').count(), 1);
      await page.evaluate(() => {
        const {QS, grade, startRun} = window.__banco;
        const q = QS.find(q => q.t === 'diag');
        startRun([q], 'study', 'Prueba');
        route();
        for (const word of q.ans) revealOne(q);
        const run = window.__run();
        const answers = run.ans[q.id];
        const different = answers.findIndex((value, i) => strip(q.ans[i]) !== strip(q.ans[0]));
        if (different <= 0) throw Error('Se necesitan dos respuestas distintas');
        [answers[0], answers[different]] = [answers[different], answers[0]];
        route();
        if (grade(q, answers).full) throw Error('Se esperaba una respuesta incorrecta');
      });
      const targets = page.locator('#qcard .g-drop');
      const submitted = await targets.evaluateAll(nodes => nodes.map(node => node.textContent));
      await page.click('#check');
      assert.deepEqual(await targets.evaluateAll(nodes => nodes.map(node => node.textContent.slice(2))), submitted);
      assert.equal(await page.locator('#qcard .g-drop:visible').count(), submitted.length);
      assert.equal(await page.locator('#qcard .g-drop.s-ko:disabled').count(), 2);
      assert.equal(await page.locator('#qcard .g-drop.s-ok:disabled').count(), submitted.length - 2);
      await page.keyboard.press('t');
      assert.equal(await page.locator('#check:disabled').count(), 1);
      assert.equal(await page.locator('#retry').count(), 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
