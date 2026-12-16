/* قدّرها — الشاشة */
(function () {
  'use strict';
  const { Qaddir, SETTINGS } = window.QaddirGame;
  const fmt = (n, c) => c.ar(Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 }).replace(/,/g, '٬').replace('.', '٫'));

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me;
    const newQ = !prev || prev.qi !== v.qi;
    if (newQ) { c.drop('qd-'); c.sfx('flip'); if (prev && prev.phase !== 'lobby' && v.qi === v.n - 1) c.intro('قدّرها زين', 'السؤال الأخير!'); }
    if (v.phase === 'result' && (!prev || prev.phase !== 'result')) { c.sfx('reveal'); const mine = v.ranks.find((x) => x.id === me); if (mine && mine.pts >= 3) setTimeout(() => c.sfx('win'), 600); }
    const card = c.h('div', { class: 'jm-card qd-card' + (newQ ? ' enter' : '') }, c.h('small', { text: `سؤال ${c.ar(v.qi + 1)} من ${c.ar(v.n)}` }), c.h('p', { text: v.q }));
    let body;
    if (v.phase === 'answer') {
      body = [
        v.mine != null ? c.h('p', { class: 'jm-status' }, 'تقديرك: ', c.h('b', { text: fmt(v.mine, c) + ' ' + v.unit }), ' — ننتظر الباقين… ', c.timer())
          : c.h('p', { class: 'jm-status' }, 'قدّرها! الأقرب ياخذ أكثر ', c.timer()),
        v.mine == null && c.me && !c.me.waiting ? c.keep('qd-in-' + v.qi, () => {
          const inp = c.h('input', { inputmode: 'decimal', placeholder: 'رقم' + (v.unit ? ` (${v.unit})` : ''), autocomplete: 'off', class: 'qd-in' });
          const f = c.h('form', { class: 'pt-input-row' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, 'أرسل'));
          f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) { c.sfx('pop'); c.act({ op: 'answer', n: t }); } });
          setTimeout(() => inp.focus({ preventScroll: true }), 60);
          return f;
        }) : null,
      ];
    } else {
      body = [
        c.h('div', { class: 'qd-answer' }, c.h('small', { text: 'الجواب' }), c.h('b', { text: fmt(v.answer, c) }), c.h('span', { text: v.unit })),
        c.h('ol', { class: 'qd-ranks' }, v.ranks.map((x, i) => c.h('li', { class: (x.pts >= 3 ? 'top ' : '') + (x.id === me ? 'me' : ''), style: `--i:${i}` },
          c.faceOf(x.id, c.name(x.id), 'qd-f'), c.h('span', { class: 'qd-nm', text: c.name(x.id) }), c.h('span', { class: 'qd-n', text: fmt(x.n, c) }),
          c.h('span', { class: 'qd-p', text: x.pts ? '+' + c.ar(x.pts) : '' })))),
      ];
    }
    const strip = c.h('div', { class: 'pt-strip' }, v.players.filter((p) => !p.waiting).map((p) => c.h('div', { class: 'pt-mini' + (v.phase === 'answer' && v.wrote.includes(p.id) ? ' done' : '') },
      c.faceOf(p.id, p.name), c.h('span', { class: 'nm', text: p.name }), c.h('span', { class: 'sc', text: c.ar(p.score) }))));
    c.stage.replaceChildren(c.h('div', { class: 'jm qd' }, card, ...body, strip));
  }

  function renderOver(v, c, prev) {
    const ps = v.players.filter((p) => !p.waiting).sort((a, b) => b.score - a.score);
    if (!prev || prev.phase !== 'over') c.sfx(ps[0] && ps[0].id === v.me ? 'win' : 'reveal');
    c.stage.replaceChildren(c.h('div', { class: 'jm jm-over' }, c.h('h2', { class: 'pt-big', text: ps[0] ? `${ps[0].name} أدق واحد بالتقدير! 🎯` : 'خلصت' }), c.board(), c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>أسئلة جوابها رقم، مثل «كم ارتفاع برج خليفة؟». محد يعرفها بالضبط، فقدّر!</p>
    <h3>النقاط</h3>
    <ul>
      <li>الأقرب للجواب ياخذ <b>٣</b>، والثاني <b>٢</b>، والثالث <b>١</b>.</li>
      <li>إذا جبتها بالضبط تقريبًا (فرق ١٪ أو أقل) تاخذ <b>+٢</b> زيادة.</li>
      <li>المتعادلين ياخذون نفس النقاط.</li>
    </ul>
    <p>تقدر تكتب الأرقام بالعربي أو بالإنجليزي، والكسور بالفاصلة.</p>
    <p class="pt-src">الأجوبة من مصادر عامة معروفة. بعضها تقريبي ومكتوب كذا في السؤال.</p>`;

  window.Party.game({ id: 'qaddir', goal: 'الأقرب للرقم يفوز', title: 'قدّرها', tagline: 'أسئلة جوابها رقم. الأقرب ياخذ النقاط.', icon: 'sidq', Game: Qaddir, settings: SETTINGS, rules: RULES, render, tickSound: false });
})();
