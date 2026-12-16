/* على الموجة — الشاشة */
(function () {
  'use strict';
  const { Mawja, SETTINGS } = window.MawjaGame;
  const NS = 'http://www.w3.org/2000/svg';
  const CX = 200, CY = 200, R = 170;
  let local = 50;

  const ang = (v) => Math.PI * (v / 100);
  const pt = (v, r = R) => [CX + r * Math.cos(ang(v)), CY - r * Math.sin(ang(v))];
  function wedge(a, b, fill) {
    a = Math.max(0, a); b = Math.min(100, b);
    const [x1, y1] = pt(a), [x2, y2] = pt(b);
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', `M${CX} ${CY} L${x1} ${y1} A${R} ${R} 0 0 0 ${x2} ${y2} Z`);
    p.setAttribute('fill', fill);
    return p;
  }
  function el(tag, attrs) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; }

  function dial(v, c, opts) {
    const svg = el('svg', { viewBox: '0 0 400 230', class: 'mw-dial' });
    svg.append(el('path', { d: `M${CX - R} ${CY} A${R} ${R} 0 0 1 ${CX + R} ${CY} Z`, fill: '#2A1210', stroke: '#E8B04A', 'stroke-width': '4' }));
    // خطوط السدو على القوس
    for (let i = 0; i <= 20; i++) { const [x1, y1] = pt(i * 5, R - 6), [x2, y2] = pt(i * 5, R - (i % 5 ? 14 : 22)); svg.append(el('line', { x1, y1, x2, y2, stroke: 'rgba(243,230,207,.35)', 'stroke-width': '2' })); }
    if (opts.target != null) {
      const t = opts.target;
      [[25, '#7A4A2A'], [17, '#C2641B'], [10, '#E89B2A'], [4, '#9E2A2B']].forEach(([d, f]) => svg.append(wedge(t - d, t + d, f)));
      [[21, '١'], [13.5, '٢'], [7, '٣'], [0, '٤']].forEach(([d, s]) => {
        for (const sign of d ? [-1, 1] : [1]) {
          const vv = t + sign * d; if (vv < 0 || vv > 100) continue;
          const [x, y] = pt(vv, R - 40);
          const tx = el('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: '#F3E6CF', 'font-size': '18', 'font-family': 'Lalezar' });
          tx.textContent = s; svg.append(tx);
        }
      });
    }
    // تخمينات الشلة وقت الكشف
    if (opts.guesses) {
      for (const [id, g] of Object.entries(opts.guesses)) {
        if (g.v == null) continue;
        const [x, y] = pt(g.v, R + 2);
        svg.append(el('line', { x1: CX, y1: CY, x2: x, y2: y, stroke: id === v.me ? '#5DB386' : 'rgba(243,230,207,.55)', 'stroke-width': id === v.me ? '4' : '2' }));
      }
    }
    // المؤشر
    let line, knob;
    if (opts.needle != null) {
      const g = el('g', { class: 'mw-needle' });
      const [x, y] = pt(opts.needle, R - 8);
      line = el('line', { x1: CX, y1: CY, x2: x, y2: y, stroke: '#F3E6CF', 'stroke-width': '6', 'stroke-linecap': 'round' });
      knob = el('circle', { cx: x, cy: y, r: '11', fill: '#E89B2A', stroke: '#1E0A0B', 'stroke-width': '3' });
      g.append(line, knob);
      svg.append(g);
    }
    svg.append(el('circle', { cx: CX, cy: CY, r: '16', fill: '#E8B04A', stroke: '#1E0A0B', 'stroke-width': '3' }));
    if (opts.drag) {
      svg.classList.add('drag');
      const set = (e) => {
        const r = svg.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width * 400 - CX, y = CY - (e.clientY - r.top) / r.height * 230;
        let a = Math.atan2(Math.max(0, y), x);
        local = Math.round(Math.max(0, Math.min(100, a / Math.PI * 100)));
        const [nx, ny] = pt(local, R - 8);
        if (line) { line.setAttribute('x2', nx); line.setAttribute('y2', ny); knob.setAttribute('cx', nx); knob.setAttribute('cy', ny); }
      };
      svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); set(e); });
      svg.addEventListener('pointermove', (e) => { if (e.buttons) set(e); });
    }
    return svg;
  }

  function labels(v, c) {
    return c.h('div', { class: 'mw-labels' }, c.h('span', { class: 'mw-l b', text: v.pair[1] }), c.h('span', { class: 'mw-l a', text: v.pair[0] }));
  }

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me;
    const isPsy = v.psychic === me;
    if (!prev || prev.turnN !== v.turnN) { local = 50; c.drop('mw-'); if (prev && prev.phase !== 'lobby') c.intro('العرّاف الحين', isPsy ? 'أنت!' : c.name(v.psychic)); }
    if (v.phase === 'reveal' && (!prev || prev.phase !== 'reveal')) { c.sfx('reveal'); const g = v.gains[me]; if (g >= 3) setTimeout(() => c.sfx('win'), 500); }
    if (isPsy && v.phase === 'clue' && (!prev || prev.phase !== 'clue' || prev.turnN !== v.turnN)) { c.sfx('pop'); c.buzz(30); }
    const head = c.h('p', { class: 'pt-kicker', text: `الدور ${c.ar(v.turnN)} من ${c.ar(v.turns)} · العرّاف: ${c.name(v.psychic)}` });
    let top, dialEl, bottom;
    if (v.phase === 'clue') {
      top = c.h('p', { class: 'mw-status' }, isPsy ? 'أنت العرّاف! شوف وين النقطة، واكتب تلميحة وحدة تدلهم عليها ' : `${c.name(v.psychic)} يفكر بتلميحة… `, c.timer());
      dialEl = dial(v, c, { target: isPsy ? v.target : null });
      bottom = isPsy ? c.keep('mw-clue-' + v.turnN, () => {
        const inp = c.h('input', { maxlength: '40', placeholder: 'مثلًا: شاهي الصبح', autocomplete: 'off' });
        const f = c.h('form', { class: 'pt-input-row' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, 'أرسل'));
        f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) c.act({ op: 'clue', text: t }); });
        return f;
      }) : c.h('p', { class: 'pt-note', text: 'العرّاف يشوف المنطقة اللي فيها النقاط، وأنتم لا.' });
    } else if (v.phase === 'guess') {
      const mine = v.guesses[me];
      const locked = mine && mine.locked;
      if (locked && mine.v != null) local = mine.v;
      top = c.h('div', { class: 'mw-cluebox' }, c.h('small', { text: 'التلميحة' }), c.h('b', { text: v.clue }));
      if (isPsy) {
        dialEl = dial(v, c, { target: v.target });
        bottom = c.h('p', { class: 'mw-status' }, 'الشلة يحطون المؤشر… ', c.timer());
      } else {
        dialEl = dial(v, c, { needle: local, drag: !locked });
        bottom = locked ? c.h('p', { class: 'mw-status' }, 'ثبّتّ! ننتظر الباقين… ', c.timer())
          : c.h('div', { class: 'pt-row' }, c.h('button', { class: 'btn btn-tea', type: 'button', onclick: () => { c.sfx('tap'); c.act({ op: 'guess', v: local, lock: true }); } }, 'ثبّت المؤشر هنا'), c.timer());
      }
    } else {
      top = c.h('div', { class: 'mw-cluebox' }, c.h('small', { text: 'التلميحة' }), c.h('b', { text: v.clue || '—' }));
      dialEl = dial(v, c, { target: v.target, guesses: v.guesses });
      bottom = c.h('div', { class: 'mw-gains' }, Object.entries(v.gains).map(([id, g]) => c.h('span', { class: 'mw-gain' + (g >= 3 ? ' hi' : '') },
        c.faceOf(id, c.name(id), 'mw-gf'), c.name(id), ` +${c.ar(g)}`, id === v.psychic ? ' (العرّاف)' : '')));
    }
    c.stage.replaceChildren(c.h('div', { class: 'mw' }, head, top, c.h('div', { class: 'mw-dialbox' }, dialEl, labels(v, c)), bottom,
      c.h('div', { class: 'pt-strip' }, v.players.filter((p) => !p.waiting).map((p) => c.h('div', { class: 'pt-mini' + (p.id === v.psychic ? ' turn' : '') + (v.guesses[p.id] && v.guesses[p.id].locked && v.phase === 'guess' ? ' done' : '') },
        c.faceOf(p.id, p.name), c.h('span', { class: 'nm', text: p.name }), c.h('span', { class: 'sc', text: c.ar(p.score) }))))));
  }

  function renderOver(v, c, prev) {
    const ps = v.players.filter((p) => !p.waiting).sort((a, b) => b.score - a.score);
    if (!prev || prev.phase !== 'over') c.sfx(ps[0] && ps[0].id === v.me ? 'win' : 'reveal');
    c.stage.replaceChildren(c.h('div', { class: 'mw mw-over' }, c.h('h2', { class: 'pt-big', text: ps[0] ? `${ps[0].name} على الموجة! 📡` : 'خلصت' }), c.board(), c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>فيه مقياس بين طرفين، مثل «بارد» و«حار». وفيه نقطة سرية على المقياس محد يشوفها إلا <b>العرّاف</b>.</p>
    <h3>اللعب</h3>
    <ol>
      <li>العرّاف يشوف وين النقطة، ويكتب تلميحة وحدة. مثلًا النقطة قريبة من «حار» شوي، يكتب «شاهي الصبح».</li>
      <li>الباقين كل واحد يسحب المؤشر للمكان اللي يتوقعه، ويثبّته.</li>
      <li>نكشف النقطة: كل ما قربت أكثر تاخذ نقاط أكثر (٤، ٣، ٢، ١).</li>
      <li>العرّاف ياخذ متوسط نقاط الشلة، يعني يستفيد إذا كانت تلميحته واضحة.</li>
    </ol>
    <p>البوتات تخمّن بس، وما تكون العرّاف.</p>
    <p class="pt-src">مستوحاة من فكرة ألعاب «المقياس» مثل «Wavelength»، بمقاييس وكلام من عندنا.</p>`;

  window.Party.game({ id: 'mawja', goal: 'لمّح بكلمة ولقّوا النقطة', title: 'على الموجة', tagline: 'لمّح بكلمة، وخلّ الشلة يحطون المؤشر على النقطة السرية.', icon: 'mawja', Game: Mawja, settings: SETTINGS, rules: RULES, render, tickSound: false });
})();
