const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const base = resolve(__dirname, "../ABD/banco-final-t1");
const ctx = { window: {} };
for (const file of ["data.js", "diagramas.js"]) runInNewContext(readFileSync(resolve(base, file), "utf8"), ctx);
const g = ctx.window.GUIA, zones = ctx.window.GUIA_DIAGRAMAS;

test("el banco final conserva 300 preguntas en 16 etapas, numeradas en orden", () => {
  assert.equal(g.qs.length, 300);
  assert.equal(g.etapas.length, 16);
  assert.deepEqual(JSON.parse(JSON.stringify(g.etapas.flatMap(e => e.bloques.flatMap(b => b.qs)))), Array.from({ length: 300 }, (_, i) => i + 1));
  for (const e of g.etapas) {
    assert.equal(e.meta.split(" · ").length, 5, `Etapa ${e.n}: meta`);
    for (const b of e.bloques) assert.match(b.id, new RegExp("^" + e.n + "[A-Z]$"));
  }
});

test("cada pregunta tiene enunciado, respuesta y solucionario coherentes", () => {
  const counts = {};
  for (const q of g.qs) {
    counts[q.t] = (counts[q.t] || 0) + 1;
    assert.equal(q.n, g.qs.indexOf(q) + 1);
    assert(q.s.length && q.s.every(Boolean), `P${q.n}: enunciado`);
    assert(q.r.length && q.w.length && q.w.every(Boolean), `P${q.n}: solucionario`);
    if (q.t === "test" || q.t === "calc") assert(Number.isInteger(q.a) && q.a >= 0 && q.a < q.o.length, `P${q.n}: respuesta`);
    else if (q.t === "multi") {
      assert(q.a.length >= 2 && new Set(q.a).size === q.a.length, `P${q.n}: multirrespuesta`);
      assert(q.a.every(k => k >= 0 && k < q.o.length), `P${q.n}: opción inexistente`);
    } else {
      const bank = q.b || q.df || q.it;
      assert.equal(new Set(q.a).size, q.a.length, `P${q.n}: letras repetidas`);
      assert(q.a.every(a => bank.some(b => b.l === a)), `P${q.n}: respuesta sin opción`);
      if (q.t === "huecos") assert.equal((q.s[1].match(/\{\{\d+\}\}/g) || []).length, q.a.length, `P${q.n}: huecos`);
      if (q.t === "rel") assert.equal(q.c.length, q.a.length);
      if (q.t === "ord") assert.equal(q.it.length, q.a.length);
    }
  }
  assert.deepEqual(counts, { rel: 36, test: 84, huecos: 36, diag: 36, calc: 12, multi: 60, ord: 36 });
});

test("cada diagrama SVG tiene una zona válida por casilla, sin solapamientos", () => {
  const diags = g.qs.filter(q => q.t === "diag");
  assert.equal(Object.keys(zones).length, diags.length);
  for (const q of diags) {
    assert(q.svg && q.ssvg, `P${q.n}: falta el SVG`);
    const z = zones[q.n];
    assert.equal(z.length, q.k, `P${q.n}: falta alguna casilla`);
    for (const [i, [x, y, w, h]] of z.entries()) {
      assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= q.img[0] && y + h <= q.img[1], `P${q.n}: zona fuera del diagrama`);
      for (const [a, b, c, d] of z.slice(i + 1)) assert(x + w <= a || a + c <= x || y + h <= b || b + d <= y, `P${q.n}: zonas solapadas`);
    }
  }
});
