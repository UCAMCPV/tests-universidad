/* Convierte el DATA del «Banco final Tomo 1» (HTML autónomo del profesor) al formato de window.GUIA (assets/guia.js).
   Uso: node scripts/banco-final-a-guia.cjs "<banco>.html" ABD/banco-final-t1 */
const fs = require("fs"), path = require("path");
const [src, out] = process.argv.slice(2);
const line = fs.readFileSync(src, "utf8").split("\n").find(l => l.startsWith("const DATA = "));
if (!line) throw new Error("No se encuentra «const DATA = » en " + src);
const D = JSON.parse(line.slice("const DATA = ".length).replace(/;\s*$/, ""));

const L = "ABCDEFGHIJKLMNOP", LT = "abcdefgh";
const DIF = { F: 0, I: 1, D: 2 };
const MIN = { test: 1.5, multi: 2, calc: 4, huecos: 2.5, unir: 3, diag: 2.5, orden: 2 };
const T2 = { test: "test", multi: "multi", calc: "calc", huecos: "huecos", unir: "rel", diag: "diag", orden: "ord" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hm = m => { m = Math.round(m / 5) * 5; return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`; };
const range = ns => `P${ns[0]}–P${ns[ns.length - 1]}`;

const qs = [], etapas = [], zonesAll = {};
let n = 0, eN = 0, totalMin = 0;
const orig = {}; // "T4-P5" → n global
const etapaOf = {};

/* Letras de un banco de palabras; las palabras repetidas se reparten y sus casillas son intercambiables */
function bankAnswers(bank, ans) {
  const b = bank.map((w, i) => ({ l: L[i], w }));
  const used = new Set();
  const a = ans.map(w => {
    const i = bank.findIndex((x, j) => x === w && !used.has(j));
    if (i < 0) throw new Error("palabra fuera del banco: " + w);
    used.add(i); return L[i];
  });
  const groups = {};
  ans.forEach((w, k) => (groups[w] = groups[w] || []).push(k));
  const inter = Object.values(groups).filter(g => g.length > 1);
  return { b, a, inter };
}

function optWhy(q) {
  const w = [];
  q.key.forEach(i => w.push(`<b>${LT[i]})</b> ${q.opts[i].why}`));
  q.opts.forEach((o, i) => {
    if (q.key.includes(i)) return;
    w.push(`<i>Por qué no la ${LT[i]}):</i> ${o.why}${o.alt ? ` <span class="g-muted">(${o.alt})</span>` : ""}`);
  });
  return w;
}

function extras(q, w) {
  if (q.trampa) w.push(`<i>Trampa:</i> ${q.trampa}`);
  if (q.en) w.push(`<i>Inglés del examen:</i> ${q.en}`);
  return w;
}

/* Zonas de arrastre: rectángulo discontinuo de cada casilla, a la derecha del círculo numerado y por encima de la pista */
function diagZones(svg, k) {
  const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*stroke-dasharray[^>]*\/>((?:<text[^>]*>[^<]*<\/text>)*)/g)].map(m => {
    const r = m.slice(1, 5).map(Number);
    /* Parte superior de la primera línea de la pista, relativa al rectángulo */
    const tops = [...m[5].matchAll(/<text x="[\d.]+" y="([\d.]+)" font-size="(\d+)"/g)].map(t => +t[1] - +t[2] / 2 - r[1]);
    r.push(tops.length ? Math.min(...tops) : r[3]);
    return r;
  });
  const circ = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="15"[^>]*\/><text[^>]*>(\d+)<\/text>/g)].map(m => [+m[1], +m[2], +m[3]]);
  const zones = [];
  for (const [cx, cy, num] of circ) {
    const r = rects.find(r => r[0] === cx && r[1] === cy);
    zones[num - 1] = [r[0] + 18, r[1] + 5, r[2] - 24, Math.max(20, Math.min(34, r[4] - 7))];
  }
  if (zones.length !== k || zones.some(z => !z)) throw new Error("zonas incompletas");
  return zones;
}
function solvedSvg(svg, zones, words) {
  let t = "";
  zones.forEach(([x, y, w, h], k) => {
    t += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#E6F4EA"/>` +
      `<text x="${x + w / 2}" y="${y + h / 2 + 1}" font-size="17" font-weight="bold" fill="#147D3B" text-anchor="middle" dominant-baseline="middle">${words[k]}</text>`;
  });
  return svg.replace(/<\/svg>\s*$/, t + "</svg>");
}

for (const T of D.temas) {
  for (const S of T.stages) {
    eN++;
    const e = { n: eN, title: S.titulo, hilo: [S.hilo], ret: S.retain, tabla: [], bloques: [] };
    let eMin = 10; const eNs = [];
    for (const sec of S.secs) {
      const bNs = [];
      for (const q of sec.qs) {
        n++; bNs.push(n); eNs.push(n); etapaOf[n] = eN; orig[`T${T.tema}-P${q.n}`] = n;
        eMin += MIN[q.t];
        const g = { n, t: T2[q.t], m: [`Tema ${T.tema}`, q.sec, q.ref], d: DIF[q.dif], o0: `T${T.tema}-P${q.n}`, s: [q.stem] };
        if (q.ex_code) g.code = esc(q.ex_code);
        if (q.pista) g.pista = q.pista;
        if (q.t === "test" || q.t === "calc" || q.t === "multi") {
          g.o = q.opts.map(o => o.t);
          g.a = q.t === "multi" ? q.key.slice() : q.key[0];
          g.r = q.key.map(i => `<b>${LT[i]})</b> ${q.opts[i].t}`);
          g.w = [];
          if (q.t === "calc") { if (q.formula) g.w.push(`<b>Fórmula:</b> ${q.formula}`); if (q.des) g.w.push(`<b>Desarrollo:</b> ${q.des}`); }
          g.w = g.w.concat(optWhy(q));
          extras(q, g.w);
        } else if (q.t === "huecos" || q.t === "diag") {
          const { b, a, inter } = bankAnswers(q.bank, q.ans);
          g.b = b; g.a = a; g.k = a.length;
          if (inter.length) g.interchangeable = inter;
          g.bh = `BANCO DE PALABRAS · sobran ${q.bank.length - q.ans.length}`;
          if (q.t === "huecos") g.s.push(q.text.replace(/⟦(\d+)⟧/g, "{{$1}}"));
          g.r = a.map((l, k) => `<b>${k + 1}</b> → ${l} · ${q.ans[k]}`);
          g.w = extras(q, [q.ex]);
          if (q.t === "diag") {
            const vb = q.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
            g.img = [+vb[1], +vb[2]];
            const z = diagZones(q.svg, g.k);
            zonesAll[n] = z;
            g.svg = q.svg;
            g.ssvg = q.sol || solvedSvg(q.svg, z, q.ans);
          }
        } else if (q.t === "unir") {
          g.c = q.concepts;
          g.df = q.defs.map((h, i) => ({ l: L[i], h }));
          /* Definiciones con el mismo texto: cada concepto recibe una letra distinta y son intercambiables */
          const rel = bankAnswers(q.defs, q.key.map(i => q.defs[i]));
          g.a = rel.a;
          if (rel.inter.length) g.interchangeable = rel.inter;
          g.r = g.a.map((l, k) => `<b>${k + 1}</b> → ${l}`);
          g.w = extras(q, [q.ex]);
        } else if (q.t === "orden") {
          g.it = q.items.map((h, i) => ({ l: L[i], h }));
          g.a = q.key.map(i => L[i]);
          g.r = [g.a.join(" → ")];
          g.w = extras(q, [q.ex]);
        }
        qs.push(g);
      }
      const id = eN + sec.letter;
      const diaps = sec.repaso.map(r => r.diap).filter(Boolean).join(", ");
      const secs = [...new Set(sec.qs.map(q => q.sec))].sort((x, y) => x.localeCompare(y, "es", { numeric: true }));
      e.tabla.push([`${id} · ${sec.title}`, secs.length > 1 ? `${secs[0]}–${secs[secs.length - 1]}` : secs[0], diaps, range(bNs)]);
      e.bloques.push({
        id, title: sec.title, range: range(bNs),
        antesHead: `ANTES DE EMPEZAR — ${S.unidad}${diaps ? " · " + T.ulabel + " diap. " + diaps : ""}`,
        antes: [sec.mapa_txt], mapa: sec.mapa,
        teoria: sec.repaso.map(r => ({ t: r.t, diap: r.diap, p: r.p, lab: r.lab || "" })),
        idea: sec.ruta.map(r => `<b>${r[1]}:</b> ${r[4]}`).join("<br>"),
        qs: bNs
      });
    }
    e.meta = `${S.unidad} · ${eNs.length} preguntas · ${range(eNs)} · unos ${hm(eMin)}`;
    totalMin += eMin;
    etapas.push(e);
  }
}

/* Formulario: fórmulas por tema y cifras clave */
/* Formulario: fórmulas por tema y cifras clave. f, why, k, v y nota son texto plano en el original: se escapan */
const etapaN = (tema, et) => D.temas.slice(0, D.temas.findIndex(t => t.tema === tema)).reduce((a, t) => a + t.stages.length, 0) + +et;
const temasF = [];
for (const T of D.temas) {
  const rows = D.forms.filter(f => f.tema === T.tema).map(f => {
    const ns = f.qs.map(id => orig[id]).filter(Boolean);
    const donde = ns.map(x => { const q = qs[x - 1]; return `Tema ${T.tema} · etapa ${etapaOf[x]} · apartado ${q.m[1]} · ${q.m[2]}`; }).join("<br>");
    const links = ns.map(x => `<a href="#p${x}">P${x}</a>`).join(", ");
    return [`<span class="g-fx">${esc(f.f)}</span><br><span class="g-muted">${esc(f.why)}</span>`, `${donde}${links ? `<br>Practica: ${links}` : ""}`];
  });
  if (rows.length) temasF.push({ t: `Tema ${T.tema} · ${T.titulo}`, head: ["Fórmula y por qué", "Dónde se explica"], rows });
}
const cif = D.cifras.map(c => { const e = etapaN(c.tema, c.et); return [`<b>${esc(c.k)}</b>`, esc(c.v), `<span class="g-muted">${esc(c.nota || "")}</span>`, `<a class="g-nowrap" href="#etapa-${e}">Etapa ${e}</a><br><span class="g-muted g-nowrap">Tema ${c.tema}</span>`]; });
temasF.push({ t: "Cifras y valores por defecto que pregunta Oracle", intro: "Salen de «Lo que debes retener» de cada etapa. En la certificación no se pide memorizar tablas enteras, pero estas cifras aparecen como dato o como distractor.", head: ["Qué", "Valor", "Para qué sirve saberlo", "Dónde"], rows: cif });

const GUIA = {
  etapas, qs,
  formulario: {
    intro: "Las fórmulas que usan los cálculos del banco, con la etapa, el apartado y la diapositiva donde se explican, y las cifras y valores por defecto que Oracle pregunta. Consúltalo cuando te atasques: elegir la fórmula adecuada forma parte del ejercicio.",
    metodo: ["¿Qué magnitud pide? Escríbela con su unidad.", "Subraya los datos con sus unidades (KB o bytes, minutos o segundos, valor acumulado o tasa).", "Elige la fórmula y di por qué es esa.", "Sustituye y opera paso a paso.", "Aplica suelo o techo cuando toque: filas que caben, suelo; bloques o grupos necesarios, techo.", "Comprueba el orden de magnitud y descarta la opción confusora: suele salir de un despiste concreto (unidades, acumulado sin restar, media en vez de pico)."],
    temas: temasF
  },
  solIntro: "Para cada pregunta: la respuesta, el porqué de cada opción (también de las incorrectas), la trampa habitual y cómo se pregunta en el examen de certificación en inglés. Al terminar cada bloque se abre su idea clave.",
  temas: D.temas.map(T => ({ tema: T.tema, titulo: T.titulo, refs: T.refs }))
};

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "data.js"),
  `/* Datos generados a partir del «Banco final de certificación · Tomo 1» (Dr. Richard Avilés López, ${D.meta.version}).\n   ${qs.length} preguntas de los temas ${D.temas.map(t => t.tema).join(", ")}, en ${etapas.length} etapas. */\nwindow.GUIA = ${JSON.stringify(GUIA)};\n`);
let z = "/* Zonas de las casillas de cada diagrama SVG, calculadas a partir de sus rectángulos discontinuos.\n   Coordenadas [x, y, ancho, alto] en unidades del viewBox, en orden de casilla. */\nwindow.GUIA_DIAGRAMAS = {\n";
z += Object.entries(zonesAll).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(",\n") + "\n};\n";
fs.writeFileSync(path.join(out, "diagramas.js"), z);

const cnt = {}; qs.forEach(q => cnt[q.t] = (cnt[q.t] || 0) + 1);
console.log(JSON.stringify({ n: qs.length, etapas: etapas.length, cnt, total: hm(totalMin), inter: qs.filter(q => q.interchangeable).length }));
