"use strict";

let RUN = null, TIMER = null;
function startRun(qs, mode, label, origin, start, opts = {}) {
  if (!qs.length) { toast('No hay preguntas en esta selección.'); return; }
  RUN = {ids: qs.map(q => q.id), i: start || 0, mode, label, origin: origin || 'inicio', ans:{}, checked:{}, hints:{}, conf:{}, elim:{}, out:{}, perm:{}, t0: Date.now(), done:false, kind: opts.kind || 'prac', cut: opts.cut || null, limit: opts.minutes || null, src: opts.src || null};
  if (ST.shuffle) qs.forEach(q => { if (q.opts) RUN.perm[q.id] = shuffle(q.opts.map((_, i) => i)); });
  if (opts.minutes) RUN.deadline = Date.now() + opts.minutes * 60000;
  touchDay(); save(); nav('run');
}
const order = q => (RUN && RUN.perm[q.id]) || (q.opts || []).map((_, i) => i);
const shownL = (q, orig) => LT[order(q).indexOf(orig)];
function answered(q, a) {
  if (a == null) return false;
  if (q.t === 'test' || q.t === 'calc') return true;
  if (q.t === 'multi') return a.length === q.key.length;
  if (q.t === 'orden') return true;
  return a.every(v => v !== '');
}
function grade(q, a) {
  if (q.t === 'test' || q.t === 'calc') { const ok = a === q.key[0]; return {full: ok, score: ok ? 1 : 0, good: ok ? 1 : 0, total: 1}; }
  if (q.t === 'multi') { const s = new Set(a || []); const good = q.key.filter(k => s.has(k)).length; const ok = good === q.key.length && s.size === q.key.length; return {full: ok, score: ok ? 1 : 0, good, total: q.key.length}; }
  let items;
  if (q.t === 'huecos' || q.t === 'diag') items = q.ans.map((c, i) => ({i, u: a ? a[i] : '', ok: !!a && a[i] !== '' && strip(q.bank[a[i]]) === strip(c)}));
  else if (q.t === 'unir') items = q.key.map((c, i) => ({i, u: a ? a[i] : '', ok: !!a && a[i] === c}));
  else items = q.key.map((c, i) => ({i, u: a ? a[i] : '', ok: !!a && a[i] === c}));
  const good = items.filter(x => x.ok).length;
  return {full: good === items.length, score: good / items.length, good, total: items.length, items};
}
function tick() {
  const el = $('#timer'); if (!RUN || !RUN.deadline) return;
  const left = Math.max(0, RUN.deadline - Date.now());
  if (el) { el.textContent = `${String(Math.floor(left/60e3)).padStart(2,'0')}:${String(Math.floor(left/1e3)%60).padStart(2,'0')}`; el.classList.toggle('low', left < 5*60e3); }
  if (left <= 0) { clearInterval(TIMER); toast('Se acabó el tiempo: se corrige lo respondido.'); finishExam(); }
}
function finishExam() {
  if (!RUN || RUN.done) return;
  RUN.done = true; clearInterval(TIMER);
  RUN.ids.forEach(id => { RUN.checked[id] = true; record(QBY[id], grade(QBY[id], RUN.ans[id]), false, RUN.conf[id]); });
  RUN.t1 = Date.now();
  if (RUN.kind === 'sim') { const ok = RUN.ids.filter(id => grade(QBY[id], RUN.ans[id]).full).length; ST.sims.push({t: RUN.t1, n: RUN.ids.length, ok, cut: RUN.cut, min: Math.round((RUN.t1 - RUN.t0)/60e3), src: RUN.src}); save(); }
  nav('resultado');
}
function vRun(main) {
  if (!RUN) { nav('inicio'); return; }
  if (RUN.done && RUN.mode === 'exam') { nav('resultado'); return; }
  const id = RUN.ids[RUN.i], q = QBY[id], exam = RUN.mode === 'exam', checked = !!RUN.checked[id];
  const nAns = RUN.ids.filter(x => answered(QBY[x], RUN.ans[x])).length;
  const pct = 100 * (RUN.i + (checked ? 1 : 0)) / RUN.ids.length;
  const wrap = h('div', {class:'stack', style:'max-width:980px;margin:0 auto'});
  main.append(wrap);
  wrap.append(h('div', {class:'runhead'}, h('button', {class:'btn ghost small', onclick: () => { if (exam && !RUN.done) confirmBox('¿Salir del simulacro? Se perderán las respuestas que no hayas entregado.', () => { RUN = null; nav('inicio'); }); else nav(RUN.origin === 'estudiar' && ST.lastStudy ? ST.lastStudy : RUN.origin); }}, '← Salir'),
    h('div', {class:'progress'}, h('i', {style:`width:${pct}%`})), h('span', {class:'tn hint'}, `${RUN.i + 1} / ${RUN.ids.length}${exam ? ` · ${nAns} respondidas` : ''}`), RUN.deadline ? h('span', {class:'timer tn', id:'timer'}, '—') : null),
    h('div', {class:'eyebrow'}, RUN.label));
  const card = h('article', {class:'q g-q', id:'qcard', 'data-id': q.id});
  const flagB = h('button', {class:'btn small ghost', id:'flag', title:'Marcar (F)', 'aria-pressed': String(!!ST.flag[id]), onclick: () => toggleFlag(id)}, ST.flag[id] ? 'Marcada' : 'Marcar');
  card.append(h('div', {class:'qhead'}, h('span', {class:'qn ' + q.dif}, `P${q.n}`), h('span', {class:'chip ' + q.dif}, DIF[q.dif]),
    h('span', {class:'hint'}, `T${q.tema} · Etapa ${q.et} · ${SECN[q.sk][0]} ${SECN[q.sk][1]} · ${q.sec} · ${TIPOS[q.t]} · ${MIN[q.t]} min`), h('span', {class:'grow'}), flagB));
  const body = h('div', {class:'qbody'});
  body.append(h('div', {class:'row', style:'gap:6px'}, certChips(q)), h('div', {class:'hint'}, 'Referencia · ' + strip(q.ref)));
  let stem = q.stem; if (q.t === 'multi') stem = stem.replace(/\((Elige (dos|tres)\.)\)/, '<b>($1)</b>');
  body.append(h('div', {class:'stem', html: stem}));
  if (q.ex_code) body.append(h('pre', {class:'exh'}, q.ex_code));
  if (q.en) body.append(h('div', {class:'en', html: q.en.startsWith('(') ? q.en.slice(1, -1) : `<i>${EN_LABEL}:</i> «${q.en}»`}));
  const setCheck = () => { const c = $('#check'); if (c) c.disabled = !answered(q, RUN.ans[id]); };
  body.append(widget(q, RUN.ans[id], checked, a => { RUN.ans[id] = a; setCheck(); if (exam) drawNav(); }, {elim: RUN.elim[id] || [], out: RUN.out[id] || []}));
  card.append(body);
  if (!exam && !checked) { const hb = h('div', {class:'helpbar', id:'helpbar'}), hs = h('div', {class:'stack sm', id:'hints'}); card.append(h('div', {class:'qfoot', style:'flex-direction:column;align-items:stretch'}, hb, hs)); }
  wrap.append(card);
  if (checked) wrap.append(feedback(q, RUN.ans[id], RUN.hints[id], RUN.conf[id]));
  const confSeg = h('div', {class:'row', style:'gap:6px'}, h('span', {class:'hint'}, '¿Seguro?'), h('div', {class:'seg', id:'confSeg'}, ...[['seguro', 'Seguro', 'S'], ['dudo', 'Dudo', 'D']].map(([v, l, k]) => h('button', {'data-v': v, 'aria-pressed': String(RUN.conf[id] === v), onclick: () => setConf(id, v)}, l, h('span', {class:'kbd'}, k)))));
  const last = RUN.i === RUN.ids.length - 1;
  wrap.append(h('div', {class:'actions'},
    h('div', {class:'row'},
      h('button', {class:'btn', id:'prev', disabled: RUN.i === 0, onclick: () => { RUN.i--; nav('run'); }}, '← Anterior'),
      !exam ? h('button', {class:'btn ghost', id:'sum', onclick: () => openHelp(q)}, 'Resumen y teoría ', h('span', {class:'kbd'}, 'R')) : null,
      !exam && checked ? h('button', {class:'btn', id:'retry', 'aria-keyshortcuts':'T', onclick: retryQuestion}, 'Repetir pregunta', h('span', {class:'kbd', 'aria-hidden':'true'}, 'T')) : null),
    h('div', {class:'row'}, !checked ? confSeg : null,
      exam ? [h('button', {class:'btn', id:'next', disabled: last, onclick: nextQ}, 'Siguiente →'), h('button', {class:'btn primary', id:'finish', onclick: () => { const left = RUN.ids.length - RUN.ids.filter(x => answered(QBY[x], RUN.ans[x])).length; left ? confirmBox(`Quedan ${left} preguntas sin responder. ¿Entregar igualmente?`, finishExam) : finishExam(); }}, 'Entregar y corregir')]
        : checked ? h('button', {class:'btn primary', id:'next', onclick: nextQ}, last ? 'Ver resultado' : 'Siguiente', h('span', {class:'kbd'}, 'Enter'))
        : [h('button', {class:'btn ghost', id:'skip', onclick: () => { if (!last) { RUN.i++; nav('run'); } else nav('resultado'); }}, 'Saltar'), h('button', {class:'btn primary', id:'check', disabled: true, onclick: doCheck}, 'Comprobar', h('span', {class:'kbd'}, 'Enter'))])));
  const navBox = h('div', {class:'card stack sm'});
  const drawNav = () => { navBox.innerHTML = ''; navBox.append(h('div', {class:'eyebrow'}, exam ? 'Ir a la pregunta · azul = respondida · ◥ = marcada' : 'Esta serie · verde/rojo = corregida'), h('div', {class:'qgrid'}, RUN.ids.map((x, i) => {
    const g = RUN.checked[x] ? grade(QBY[x], RUN.ans[x]) : null;
    return h('button', {class: [i === RUN.i ? 'cur' : '', g ? (g.full ? 'ok' : 'bad') : '', ST.flag[x] ? 'fl' : '', ST.notes[x] ? 'nt' : ''].join(' '), style: !g && answered(QBY[x], RUN.ans[x]) ? 'background:var(--accent-soft);border-color:var(--accent)' : '', onclick: () => { RUN.i = i; nav('run'); }}, i + 1); }))); };
  drawNav(); wrap.append(navBox);
  setCheck();
  if (!exam && !checked) buildHelp(q);
  if (RUN.deadline) { tick(); TIMER = setInterval(tick, 1000); }
}
function setConf(id, v) { RUN.conf[id] = RUN.conf[id] === v ? null : v; document.querySelectorAll('#confSeg button').forEach(b => b.setAttribute('aria-pressed', String(RUN.conf[id] === b.dataset.v))); }
function toggleFlag(id) { if (ST.flag[id]) delete ST.flag[id]; else ST.flag[id] = 1; save(); const b = $('#flag'); if (b) { b.setAttribute('aria-pressed', String(!!ST.flag[id])); b.textContent = ST.flag[id] ? 'Marcada' : 'Marcar'; } toast(ST.flag[id] ? 'Pregunta marcada' : 'Marca quitada'); }
function doCheck() {
  const id = RUN.ids[RUN.i], q = QBY[id], a = RUN.ans[id];
  if (!answered(q, a)) return;
  const result = grade(q, a);
  RUN.checked[id] = true; record(q, result, !!RUN.hints[id], RUN.conf[id]); route.keep = true; nav('run');
  const feedback = $('#fb');
  questionControls.showOutcome(feedback, result.full, 0);
  feedback.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'start'});
}
function retryQuestion() {
  const id = RUN.ids[RUN.i];
  for (const byQuestion of [RUN.ans, RUN.checked, RUN.hints, RUN.conf, RUN.elim, RUN.out]) {
    delete byQuestion[id];
  }
  nav('run');
  const stem = $('#qcard .stem');
  stem.tabIndex = -1;
  stem.focus({preventScroll:true});
  stem.scrollIntoView({block:'start'});
}
function nextQ() { if (RUN.i < RUN.ids.length - 1) { RUN.i++; nav('run'); } else if (RUN.mode === 'exam') finishExam(); else { RUN.done = true; RUN.t1 = Date.now(); nav('resultado'); } }
function confirmBox(msg, yes) {
  openSheet([h('h2', {}, 'Confirma'), h('p', {}, msg), h('div', {class:'row'}, h('button', {class:'btn primary', id:'cy', onclick: () => { closeSheet(); yes(); }}, 'Sí, continuar'), h('button', {class:'btn', onclick: closeSheet}, 'Cancelar'))], 'Confirmación');
}

/* ---------- pistas escalonadas */
function buildHelp(q) {
  const bar = $('#helpbar'), hs = $('#hints'), id = q.id;
  const L = hintLevels(q);
  const draw = () => {
    const u = RUN.hints[id] || 0;
    hs.innerHTML = ''; L.slice(0, u).forEach(l => l.el && hs.append(l.el()));
    bar.innerHTML = '';
    if (u < L.length) bar.append(h('button', {class:'btn small', id:'hbtn', onclick: () => { RUN.hints[id] = u + 1; const lv = L[u]; if (lv.apply) lv.apply(); else draw(); }}, `Pista ${u + 1} de ${L.length}`, h('span', {class:'kbd'}, 'P')), h('span', {class:'hint'}, L[u].label));
    else bar.append(h('span', {class:'hint'}, 'Has usado todas las pistas. Si aciertas ahora, cuenta como acierto pero la pregunta no sube de caja.'));
    bar.append(h('span', {class:'grow'}), h('button', {class:'btn ghost small', onclick: () => openHelp(q, 'blk')}, 'Teoría del bloque'), h('button', {class:'btn ghost small', onclick: () => openHelp(q, 'ruta')}, 'Hoja de ruta'));
  };
  draw();
}
function hintLevels(q) {
  const rel = relBlocks(q), sec = secOf(q), T = temaBy(q.tema);
  const L = [{label: 'Dónde mirar y qué explica el bloque', el: () => box('pista', 'Dónde mirar', P(`${strip(q.ref)} · sección ${SECN[q.sk][0]} ${SECN[q.sk][1]}, apartado ${q.sec}.`), ...(rel.length ? rel : []).slice(0, 1).map(([b]) => h('div', {}, h('b', {html: b.t}), P(b.p[0]))))},
    {label: 'Qué mirar en el enunciado', el: () => box('pista', 'Qué mirar en el enunciado', P(q.pista))}];
  if (q.formula) L.push({label: 'La fórmula que necesitas', el: () => box('retain', 'La fórmula que necesitas', h('p', {class:'fx'}, q.formula))});
  if (q.t === 'test' || q.t === 'calc') {
    L.push({label: 'Descartar una opción', apply: () => eliminate(q)});
    L.push({label: 'Descartar otra opción', el: () => box('trampa', 'Quedan dos', P('Una es la correcta y la otra suena bien pero falla en un detalle. Léelas frase a frase y busca la palabra que lo cambia todo.')), apply: () => eliminate(q)});
  } else if (q.t === 'multi') {
    L.push({label: 'Descartar una opción falsa', apply: () => eliminate(q)});
  } else if (q.t === 'huecos' || q.t === 'diag' || q.t === 'unir') {
    L.push({label: q.t === 'unir' ? 'Tachar las definiciones que sobran' : 'Tachar las palabras que sobran', el: () => box('pista', 'Banco depurado', P('Lo tachado no va en ninguna casilla.')), apply: () => strikeOut(q)});
    L.push({label: 'Colocar una respuesta correcta', apply: () => revealOne(q)});
  } else L.push({label: 'Colocar el primer paso', apply: () => revealOne(q)});
  return L;
}
function eliminate(q) {
  const id = q.id, cur = RUN.elim[id] || [];
  const cand = q.opts.map((o, i) => i).filter(i => !q.opts[i].ok && !cur.includes(i));
  const removed = cand.length ? cand[Math.floor(Math.random() * cand.length)] : null;
  if (removed !== null) cur.push(removed);
  RUN.elim[id] = cur;
  const a = RUN.ans[id];
  if (q.t === 'multi' && a) RUN.ans[id] = a.filter(x => !cur.includes(x)); else if (cur.includes(a)) delete RUN.ans[id];
  route.keep = true; nav('run');
  const choice = $('#qcard [data-o="' + removed + '"]');
  if (choice) questionControls.crossOut($('#qcard'), choice, $('#hbtn') || $('#check'));
}
function strikeOut(q) {
  const id = q.id;
  if (q.t === 'unir') RUN.out[id] = q.defs.map((_, i) => i).filter(i => !q.key.includes(i));
  else { const need = q.ans.map(strip); const used = new Set(); RUN.out[id] = q.bank.map((w, i) => i).filter(i => { const k = need.findIndex((x, j) => x === strip(q.bank[i]) && !used.has(j)); if (k >= 0) { used.add(k); return false; } return true; }); }
  const a = RUN.ans[id]; if (a) RUN.ans[id] = a.map(v => RUN.out[id].includes(v) ? '' : v);
  route.keep = true; nav('run');
  const card = $('#qcard');
  card.querySelectorAll('.g-out').forEach(choice => questionControls.crossOut(card, choice, $('#hbtn') || $('#check')));
}
function revealOne(q) {
  const id = q.id;
  if (q.t === 'orden') {
    const a = (RUN.ans[id] || q.items.map((_, i) => i)).slice();
    const pos = q.key.findIndex((k, i) => a[i] !== k); if (pos >= 0) { const j = a.indexOf(q.key[pos]); [a[pos], a[j]] = [a[j], a[pos]]; }
    RUN.ans[id] = a;
  } else {
    const n = q.t === 'unir' ? q.key.length : q.ans.length;
    const a = (RUN.ans[id] || Array(n).fill('')).slice();
    const g = grade(q, a);
    const it = g.items.find(x => !x.ok);
    if (it) {
      // Una palabra puede aparecer varias veces. Conserva las copias ya bien colocadas.
      const want = q.t === 'unir' ? q.key[it.i] : q.bank.findIndex((w, i) =>
        strip(w) === strip(q.ans[it.i]) && !g.items[a.indexOf(i)]?.ok);
      const j = a.indexOf(want);
      if (j >= 0) a[j] = '';
      a[it.i] = want;
    }
    RUN.ans[id] = a;
  }
  route.keep = true; nav('run');
}

/* ---------- panel lateral: teoría sin salir de la pregunta */
function openSheet(kids, label) {
  closeSheet();
  const bg = h('div', {class:'sheet-bg', id:'sbg', onclick: closeSheet});
  const sh = h('aside', {class:'sheet', id:'sheet', role:'dialog', 'aria-modal':'true', 'aria-label': label || 'Panel'}, h('div', {class:'row'}, h('span', {class:'grow'}), h('button', {class:'btn small', onclick: closeSheet}, 'Cerrar ', h('span', {class:'kbd'}, 'Esc'))), h('div', {class:'stack'}, kids));
  document.body.append(bg, sh);
}
function closeSheet() { const a = $('#sheet'), b = $('#sbg'); a && a.remove(); b && b.remove(); }
function openHelp(q, tab) {
  const sec = secOf(q), S = stageBy(q.tema, q.et), T = temaBy(q.tema);
  const rel = relBlocks(q);
  const tabs = [['blk', 'Teoría del bloque'], ['ruta', 'Hoja de ruta'], ['ret', 'Retener de la etapa']];
  const draw = k => {
    const content = k === 'blk' ? (rel.length ? rel : sec.repaso.map((b, i) => [b, i])).map(([b, i]) => repasoBlock(T, sec, b, i, true, [])) :
      k === 'ruta' ? [rutaTable(sec, false), h('p', {class:'hint'}, 'Pulsa una fila para abrir su explicación.')] :
      [box('retain', 'Lo que debes retener', UL_(S.retain))];
    openSheet([h('div', {class:'eyebrow'}, `Ayuda para P${q.n} · T${q.tema} · Etapa ${q.et} · ${SECN[q.sk][0]} ${SECN[q.sk][1]}`), h('h2', {}, S.titulo),
      h('div', {class:'seg'}, tabs.map(([v, l]) => h('button', {'aria-pressed': String(v === k), onclick: () => draw(v)}, l))), ...content,
      h('button', {class:'btn small ghost', onclick: () => { closeSheet(); nav(`estudiar/${q.tema}/${q.et}/${q.sk}/repaso`); }}, 'Abrir la sección completa →')], 'Ayuda');
  };
  draw(tab || 'blk');
}

/* --------- widgets: pintan la pregunta con la respuesta actual; si lock, marcan aciertos y errores */
function widget(q, a, lock, set, ex) {
  const elim = ex.elim || [], out = ex.out || [];
  if (q.t === 'test' || q.t === 'calc' || q.t === 'multi') {
    const multi = q.t === 'multi', need = q.key.length;
    let sel = new Set(multi ? (a || []) : (a == null ? [] : [a]));
    const wrap = h('div', {class:'opts', role: multi ? 'group' : 'radiogroup'});
    const cnt = multi ? h('div', {class:'hint'}) : null;
    const upd = () => { [...wrap.children].forEach(b => { const o = +b.dataset.o; b.setAttribute('aria-checked', String(sel.has(o))); b.setAttribute('aria-pressed', String(sel.has(o))); }); if (cnt) cnt.textContent = `${sel.size} de ${need} elegidas (elige ${need === 2 ? 'dos' : 'tres'})`; };
    order(q).forEach((o, pos) => {
      const op = q.opts[o];
      let cls = 'opt' + (multi ? ' multi' : '');
      if (lock) cls += op.ok ? ' okk' : (sel.has(o) ? ' badd' : '');
      else if (elim.includes(o)) cls += ' gone';
      const b = h('button', {class: cls, 'data-o': o, disabled: lock || elim.includes(o), role: multi ? 'checkbox' : 'radio'}, h('span', {class:'lt'}, LT[pos]), h('div', {class:'grow'}, h('div', {html: op.t}),
        lock ? h('div', {class:'exp'}, h('div', {}, h('span', {class:'vf ' + (op.ok ? 'v' : 'f')}, op.ok ? '✔ V' : '✘ F'), sel.has(o) ? h('b', {style:'margin-left:6px'}, '← tu respuesta ') : ' ', h('span', {html: op.why})), op.alt ? h('div', {class:'alt', html: '<b>Cuándo cambiaría:</b> ' + op.alt}) : null) : null));
      b.addEventListener('click', () => {
        if (multi) { if (sel.has(o)) sel.delete(o); else { if (sel.size >= need) { toast(`Solo ${need === 2 ? 'dos' : 'tres'}: quita una antes`); return; } sel.add(o); } set([...sel]); }
        else { sel = new Set([o]); set(o); }
        upd();
      });
      wrap.append(b);
    });
    upd();
    return h('div', {class:'stack sm'}, wrap, cnt);
  }
  if (['huecos', 'diag', 'unir'].includes(q.t)) {
    const matching = q.t === 'unir';
    const words = matching ? q.defs : q.bank;
    const n = matching ? q.concepts.length : q.ans.length;
    const vals = (a || Array(n).fill('')).slice();
    const result = lock ? grade(q, vals) : null;
    const controls = [];
    const diagramTargets = [];
    let viewport;
    let selected = null;
    const status = h('span', {class:'g-diagram-status', role:'status'});
    const bank = h('div', {class:matching ? 'defs' : 'bankw'}, words.map((word, i) => h(lock ? 'span' : 'button', {
      class:(matching ? 'definition' : 'g-chip') + (lock ? '' : ' g-drag-choice'),
      'data-choice': i, disabled: out.includes(i), type: 'button',
      onclick: lock ? null : () => {
        selected = selected === i ? null : i;
        sync();
        status.textContent = selected === null ? 'Selección cancelada' : `Opción ${UL[i]} seleccionada. Pulsa una casilla o usa su desplegable`;
      }
    }, h('span', {class:'g-choice-text', html: `<b>${UL[i]}${matching ? '' : '.'}</b> ${word}`}),
       h('span', {class:'g-choice-status', hidden:true}))));
    function sync() {
      controls.forEach((select, i) => {
        select.replaceChildren(h('option', {value:'', 'aria-label':'Sin seleccionar'}), ...words.flatMap((word, j) => {
          if (out.includes(j) || (vals[i] !== j && vals.includes(j))) return [];
          return [h('option', {value:String(j)}, matching ? UL[j] : `${UL[j]}. ${strip(word)}`)];
        }));
        select.value = vals[i];
      });
      diagramTargets.forEach((target, i) => {
        const value = vals[i];
        const answer = value === '' ? '' : `${UL[value]} · ${strip(words[value])}`;
        const correct = result?.items[i].ok;
        const verdict = !lock ? '' : correct ? 'Correcta' : 'Incorrecta';
        target.textContent = lock ? `${correct ? '✓' : '✗'} ${answer || '—'}` : answer;
        target.dataset.value = value;
        target.classList.toggle('g-filled', value !== '');
        target.classList.toggle('s-ok', lock && correct);
        target.classList.toggle('s-ko', lock && !correct);
        const label = `Casilla ${i + 1}, ${answer || 'vacía'}${verdict ? `, ${verdict}` : ''}`;
        target.title = label;
        target.setAttribute('aria-label', label);
      });
      [...bank.children].forEach((choice, i) => {
        const used = vals.includes(i);
        choice.classList.toggle('g-used', used || out.includes(i));
        choice.classList.toggle('g-out', out.includes(i));
        if (!lock) choice.setAttribute('aria-pressed', String(selected === i));
        const label = choice.querySelector('.g-choice-status');
        label.hidden = !used && !out.includes(i);
        label.textContent = out.includes(i) ? ' · Descartada' : ' · En uso';
      });
    }
    function place(i, value) {
      selected = null;
      const previous = vals.slice();
      const other = value === '' ? -1 : vals.indexOf(value);
      if (other !== -1 && other !== i) vals[other] = '';
      vals[i] = value;
      sync();
      if (value !== '' && !previous.includes(value)) {
        const card = bank.closest('.g-q');
        questionControls.clearPokemon(card);
        questionControls.crossOut(card, bank.children[value], controls[i]);
      }
      status.textContent = value === '' ? `Casilla ${i + 1} vaciada` : `Opción ${UL[value]} colocada en la casilla ${i + 1}`;
      set(vals.slice());
    }
    const mk = i => {
      if (lock) {
        const correct = matching ? UL[q.key[i]] : q.ans[i];
        const given = vals[i] === '' ? '—' : matching ? UL[vals[i]] : words[vals[i]];
        return h('span', {class:'res ' + (result.items[i].ok ? 'ok' : 'bad'), html: result.items[i].ok ? correct : `${given} → <b>${correct}</b>`});
      }
      const select = h('select', {'aria-label': matching ? `Letra para ${strip(q.concepts[i])}` : `Casilla ${i + 1}`});
      controls[i] = select;
      select.addEventListener('change', () => place(i, select.value === '' ? '' : +select.value));
      if (matching) return select;
      return h('span', {class:'banco-drop', 'data-bank-drop':i},
        h('button', {type:'button', class:'btn small', onclick: () => { if (selected !== null) place(i, selected); }, 'aria-label':`Colocar opción en casilla ${i + 1}`}, i + 1), select);
    };
    let slots;
    if (q.t === 'huecos') {
      slots = h('p', {class:'htext'});
      q.text.split(/⟦(\d+)⟧/).forEach((text, i) => {
        if (i % 2 === 0) {
          slots.insertAdjacentHTML('beforeend', text);
          return;
        }
        if (lock) slots.append(h('span', {class:'hn'}, `(${text})`));
        slots.append(mk(+text - 1));
      });
    } else {
      slots = h('div', {class:'slots'}, Array.from({length:n}, (_, i) =>
        h('div', {class:'slot' + (lock ? (result.items[i].ok ? ' ok' : ' bad') : ''), 'data-bank-drop':matching && !lock ? i : null},
          matching && !lock
            ? h('button', {class:'sn', type:'button', 'aria-label':`Colocar opción en ${strip(q.concepts[i])}`,
                onclick: () => { if (selected !== null) place(i, selected); }}, i + 1)
            : lock ? h('span', {class:'sn'}, i + 1) : null,
          matching ? h('span', {class:'grow', html:q.concepts[i]}) : null, mk(i))));
    }
    let diagram = q.t === 'diag' ? figure(q.svg, 'Diagrama') : null;
    const zones = diagram && (window.GUIA_DIAGRAMAS?.[QS.indexOf(q) + 1] ??
      Array.from(diagram.querySelectorAll('rect[stroke-dasharray]'), rect =>
        [rect.x, rect.y, rect.width, rect.height].map(attr => attr.baseVal.value)));
    if (zones?.length === n) {
      const canvas = h('div', {class:'g-diagram-canvas'}, h('div', {class:'g-svg', html:q.svg}));
      const {width, height} = canvas.querySelector('svg').viewBox.baseVal;
      zones.forEach(([x, y, w, hgt], i) => {
        const target = h('button', {type:'button', class:'g-drop banco-drop', 'data-bank-drop':i,
          style:`left:${x / width * 100}%;top:${y / height * 100}%;width:${w / width * 100}%;height:${hgt / height * 100}%;margin:0`,
          disabled:lock, onclick:lock ? null : () => place(i, selected ?? '')});
        diagramTargets.push(target);
        canvas.append(target);
      });
      viewport = h('div', {class:'g-diagram-scroll', tabindex:0, role:'group', 'aria-label':lock ? 'Respuestas en el diagrama' : 'Diagrama interactivo'}, canvas);
      diagram = h('div', {class:'g-diagram-figure'}, viewport);
    }
    sync();
    const exercise = h('div', {class:'stack sm'},
      h('div', {class:'eyebrow'}, matching ? `${n} conceptos · ${words.length} definiciones · sobran ${words.length - n}` : `Banco de palabras · sobran ${words.length - n}`),
      lock ? null : h('div', {class:'hint'}, 'Arrastra una opción a su casilla, selecciónala y pulsa el número, o usa el desplegable'),
      matching ? h('div', {class:'unir'}, slots, bank) : [bank, diagram, slots], lock ? null : status);
    if (!lock) {
      questionControls.wireDrag(exercise, '.g-drag-choice, .g-drop.g-filled', '[data-bank-drop]',
        source => +(source.dataset.choice ?? source.dataset.value), (target, value) => place(+target.dataset.bankDrop, value), viewport);
      exercise.addEventListener('keydown', event => {
        if (event.key === 'Escape' && selected !== null) {
          selected = null;
          sync();
          status.textContent = 'Selección cancelada';
        }
      });
    }
    return exercise;
  }
  if (q.t === 'orden') {
    const ord = (a || q.items.map((_, i) => i)).slice();
    const ol = h('ol', {class:lock ? 'olist' : 'olist sortable', 'aria-label':'Pasos a ordenar'});
    const status = h('span', {class:'g-diagram-status', role:'status'});
    let dropAnimation;
    function move(from, to, keyboard = false) {
      if (to < 0 || to >= ord.length) return;
      if (from !== to) {
        ord.splice(to, 0, ord.splice(from, 1)[0]);
        set(ord.slice());
        draw();
        status.textContent = `Paso ${UL[ord[to]]} movido a la posición ${to + 1} de ${ord.length}`;
      }
      const row = ol.children[to];
      dropAnimation?.cancel();
      if (keyboard) row.focus();
      else if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        dropAnimation = row.animate([
          {transform:'translateX(-4px)'},
          {transform:'translateX(3px)'},
          {transform:'translateX(-1px)'},
          {transform:'translateX(0)'}
        ], {duration:230, easing:'ease-out'});
      }
    }
    function draw() {
      ol.replaceChildren(...ord.map((idx, pos) => h('li', {
        'data-i':idx, 'data-order-source':lock ? null : pos, tabindex:lock ? null : 0,
        class:lock ? (q.key[pos] === idx ? 'ok' : 'bad') : null,
        onkeydown:lock ? null : event => {
          if (event.target !== event.currentTarget || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          move(pos, pos + (event.key === 'ArrowUp' ? -1 : 1), true);
        }
      }, h('span', {class:'pos'}, pos + 1), h('b', {class:'mono', style:'color:var(--accent)'}, UL[idx]),
      h('span', {class:'grow g-choice-text', html:q.items[idx]}),
      lock
        ? (q.key[pos] === idx ? '✓' : h('span', {class:'hint'}, `aquí va ${UL[q.key[pos]]}`))
        : [h('span', {class:'order-drop before', 'data-order-drop':pos, 'aria-hidden':'true'}),
           h('span', {class:'order-drop after', 'data-order-drop':pos + 1, 'aria-hidden':'true'})])));
    }
    draw();
    if (!lock) questionControls.wireDrag(ol, '[data-order-source]', '[data-order-drop]', source => +source.dataset.orderSource,
      (target, from) => {
        const boundary = +target.dataset.orderDrop;
        move(from, boundary > from ? boundary - 1 : boundary);
      });
    return h('div', {class:'stack sm'}, lock ? null : h('div', {class:'hint'}, 'Arrastra un paso hasta la línea de inserción. Con el teclado, usa ↑ y ↓ sobre el paso enfocado'), ol, lock ? null : status);
  }
}
