/* مع الجماعة — الشاشة */
(function () {
  'use strict';
  const { Jamaa, SETTINGS } = window.JamaaGame;

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me;
    const newQ = !prev || prev.qi !== v.qi;
    if (newQ) { c.drop('jm-'); c.sfx('flip'); if (prev && prev.phase !== 'lobby' && v.qi === v.n - 1) c.intro('وش بيقولون؟', 'السؤال الأخير!'); }
    if (v.phase === 'result' && (!prev || prev.phase !== 'result')) {
      const myG = v.groups.find((g) => g.ids.includes(me));
      c.sfx(myG && myG.win ? 'win' : v.cap === me ? 'lose' : 'reveal');
    }
    const card = c.h('div', { class: 'jm-card' + (newQ ? ' enter' : '') }, c.h('small', { text: `سؤال ${c.ar(v.qi + 1)} من ${c.ar(v.n)}` }), c.h('p', { text: v.q }));
    let body;
    if (v.phase === 'answer') {
      body = [
        v.mine ? c.h('p', { class: 'jm-status' }, 'جوابك: ', c.h('b', { text: v.mine }), ' — ننتظر الشلة… ', c.timer())
          : c.h('p', { class: 'jm-status' }, 'جاوب مثل ما تتوقع أغلب الشلة بتجاوب ', c.timer()),
        !v.mine && c.me && !c.me.waiting ? c.keep('jm-in-' + v.qi, () => {
          const inp = c.h('input', { maxlength: '30', placeholder: 'جوابك', autocomplete: 'off' });
          const f = c.h('form', { class: 'pt-input-row' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, 'أرسل'));
          f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) { c.sfx('pop'); c.act({ op: 'answer', text: t }); } });
          setTimeout(() => inp.focus({ preventScroll: true }), 60);
          return f;
        }) : null,
      ];
    } else {
      body = [c.h('div', { class: 'jm-groups' }, v.groups.map((g, i) => c.h('div', { class: 'jm-g' + (g.win ? ' win' : '') + (g.ids.length === 1 ? ' alone' : ''), style: `--i:${i}` },
        c.h('b', { class: 'jm-ans', text: g.text }),
        c.h('span', { class: 'jm-n', text: g.ids.length > 1 ? `${c.ar(g.ids.length)} قالوها` : 'لحاله' }),
        c.h('span', { class: 'jm-faces' }, g.ids.map((id) => c.faceOf(id, c.name(id), 'jm-f'))),
        g.win ? c.h('span', { class: 'jm-plus', text: '+١ لكل واحد' }) : null))),
        !v.groups.some((g) => g.win) ? c.h('p', { class: 'jm-status', text: 'تعادل! محد ياخذ نقطة هالمرة.' }) : null];
    }
    const strip = c.h('div', { class: 'pt-strip' }, v.players.filter((p) => !p.waiting).map((p) => c.h('div', { class: 'pt-mini' + (v.phase === 'answer' && v.wrote.includes(p.id) ? ' done' : '') },
      c.faceOf(p.id, p.name), c.h('span', { class: 'nm', text: p.name }), c.h('span', { class: 'sc', text: c.ar(p.score) }),
      v.cap === p.id ? c.h('span', { class: 'jm-cap', title: 'الطاقية: اللي جاوب لحاله', text: '🧢' }) : null)));
    c.stage.replaceChildren(c.h('div', { class: 'jm' }, card, ...[].concat(body), strip));
  }

  function renderOver(v, c, prev) {
    const ps = v.players.filter((p) => !p.waiting).sort((a, b) => b.score - a.score);
    if (!prev || prev.phase !== 'over') c.sfx(ps[0] && ps[0].id === v.me ? 'win' : 'reveal');
    c.stage.replaceChildren(c.h('div', { class: 'jm jm-over' },
      c.h('h2', { class: 'pt-big', text: ps[0] ? `${ps[0].name} أكثر واحد مع الجماعة! 🐑` : 'خلصت' }),
      v.cap ? c.h('p', { class: 'jm-status', text: `والطاقية 🧢 آخر شي مع ${c.name(v.cap)} 😂` }) : null,
      c.board(), c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>ما يهم الجواب الصح. يهم إنك تجاوب <b>مثل أغلب الشلة</b>.</p>
    <h3>اللعب</h3>
    <ol>
      <li>يطلع سؤال، مثل «أحلى أكلة في رمضان؟».</li>
      <li>كل واحد يكتب جوابه بالسر.</li>
      <li>نجمع الأجوبة المتشابهة. أكبر مجموعة (لازم اثنين وفوق، وما تكون متعادلة) كل واحد فيها ياخذ نقطة.</li>
      <li>إذا فيه واحد بس جوابه لحاله، يلبس <b>الطاقية</b> 🧢 لين يجي غيره ياخذها منه.</li>
    </ol>
    <p>نحاول نجمع الأجوبة اللي كتابتها تختلف شوي (مثل «الكبسة» و«كبسه»). بس اكتبوا الجواب ببساطة عشان ينحسب مع الجماعة.</p>
    <p class="pt-src">مستوحاة من فكرة «Herd Mentality»، بأسئلة من عندنا.</p>`;

  window.Party.game({ id: 'jamaa', goal: 'جاوب مثل أغلب الشلة', title: 'مع الجماعة', tagline: 'جاوب مثل أغلب الشلة، ولا تلبس الطاقية 🧢', icon: 'jamaa', Game: Jamaa, settings: SETTINGS, rules: RULES, render, tickSound: false });
})();
