/* كلمة وحدة — الشاشة */
(function () {
  'use strict';
  const { Kalima, SETTINGS } = window.KalimaGame;

  function form(c, key, ph, op, btn) {
    return c.keep(key, () => {
      const inp = c.h('input', { maxlength: '24', placeholder: ph, autocomplete: 'off' });
      const f = c.h('form', { class: 'pt-input-row' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, btn));
      f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) { c.sfx('pop'); c.act({ op, text: t }); } });
      return f;
    });
  }

  function clueCards(v, c, hideCancelled) {
    return c.h('div', { class: 'kl-clues' }, v.clues.map((x, i) => c.h('div', { class: 'kl-clue' + (x.x ? ' gone' : ''), style: `--i:${i}` },
      c.h('span', { class: 'kl-t', text: x.t == null ? '✕' : x.t }),
      c.h('span', { class: 'kl-by' }, c.faceOf(x.by, c.name(x.by), 'kl-f'), c.name(x.by)),
      x.x && !hideCancelled ? c.h('small', { class: 'kl-x', text: x.x }) : null)));
  }

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me, isG = v.guesser === me;
    if (!prev || prev.turnN !== v.turnN) { c.drop('kl-'); if (prev && prev.phase !== 'lobby') c.intro('يخمّن الحين', isG ? 'أنت!' : c.name(v.guesser)); }
    if (v.phase === 'result' && (!prev || prev.phase !== 'result')) c.sfx(v.result.right ? 'win' : 'lose');
    if (v.phase === 'guess' && (!prev || prev.phase !== 'guess')) c.sfx('reveal');
    const head = c.h('div', { class: 'kl-head' },
      c.h('span', { class: 'pt-kicker', text: `الدور ${c.ar(v.turnN)} من ${c.ar(v.turns)}` }),
      c.h('span', { class: 'kl-team', text: `عرفتوا ${c.ar(v.team)} من ${c.ar(v.tries)}` }));
    const who = c.h('div', { class: 'kl-guesser' }, c.faceOf(v.guesser, c.name(v.guesser), 'kl-gf'), c.h('b', { text: isG ? 'أنت اللي تخمّن' : `${c.name(v.guesser)} يخمّن` }));
    let body;
    if (v.phase === 'clue') {
      body = isG
        ? [c.h('div', { class: 'kl-word hidden' }, c.h('span', { text: '؟' })), c.h('p', { class: 'kl-status' }, `الشلة يكتبون لك تلميحات (${c.ar(v.wrote.length)} كتبوا) `, c.timer()), c.h('p', { class: 'pt-note', text: 'غمّض عيونك 😄 لا تشوف جوالاتهم.' })]
        : [c.h('div', { class: 'kl-word' }, c.h('small', { text: v.catName }), c.h('b', { text: v.word })),
          v.myClue ? c.h('p', { class: 'kl-status' }, 'كتبت: ', c.h('b', { text: v.myClue }), ' — ننتظر الباقين… ', c.timer())
            : [c.h('p', { class: 'kl-status' }, 'اكتب تلميحة وحدة. إذا كتب أحد نفس تلميحتك تنشال الثنتين! ', c.timer()), form(c, 'kl-clue-' + v.turnN, 'كلمة وحدة', 'clue', 'أرسل')]];
    } else if (v.phase === 'guess') {
      body = isG
        ? [c.h('p', { class: 'kl-status' }, 'هذي التلميحات اللي بقت. وش الكلمة؟ ', c.timer()), clueCards(v, c, true), form(c, 'kl-guess-' + v.turnN, 'جوابك', 'guess', 'جاوب'), c.h('button', { class: 'pt-link', type: 'button', onclick: () => c.act({ op: 'skip' }) }, 'ما أدري، عدّها')]
        : [c.h('div', { class: 'kl-word' }, c.h('small', { text: v.catName }), c.h('b', { text: v.word })), c.h('p', { class: 'kl-status' }, `${c.name(v.guesser)} يفكّر… `, c.timer()), clueCards(v, c)];
    } else {
      const r = v.result;
      body = [
        c.h('div', { class: 'kl-word ' + (r.right ? 'ok' : 'bad') }, c.h('small', { text: 'الكلمة كانت' }), c.h('b', { text: v.word })),
        c.h('p', { class: 'kl-status', text: r.right ? `عرفها! 🎉 +٢ لـ${c.name(v.guesser)} و+١ لكل تلميحة صالحة` : r.skipped ? 'ما جاوب.' : `جاوب «${r.guess}» وطلع غلط.` }),
        clueCards(v, c),
      ];
    }
    c.stage.replaceChildren(c.h('div', { class: 'kl' }, head, who, ...[].concat(...[body])));
  }

  function renderOver(v, c, prev) {
    if (!prev || prev.phase !== 'over') c.sfx('reveal');
    const pct = v.tries ? v.team / v.tries : 0;
    const msg = pct === 1 ? 'كاملة! تفاهم أسطوري 🤝' : pct >= 0.7 ? 'تفاهم قوي 👏' : pct >= 0.4 ? 'مو بطال… بس تقدرون أحسن' : 'الشلة تحتاج تتفاهم أكثر 😂';
    c.stage.replaceChildren(c.h('div', { class: 'kl kl-over' },
      c.h('h2', { class: 'pt-big', text: `عرفتوا ${c.ar(v.team)} من ${c.ar(v.tries)}` }),
      c.h('p', { class: 'kl-status', text: msg }),
      c.board(), c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>لعبة تعاونية: الشلة كلها فريق واحد يحاول يوصّل الكلمة للي يخمّن.</p>
    <h3>اللعب</h3>
    <ol>
      <li>واحد بالدور ما يشوف الكلمة. الباقين يشوفونها.</li>
      <li>كل واحد يكتب <b>تلميحة وحدة</b> بالسر (كلمة، أو كلمتين بالكثير).</li>
      <li>قبل ما يشوفها اللي يخمّن: أي تلميحات متشابهة تنشال كلها، وأي تلميحة هي نفس الكلمة تنشال.</li>
      <li>اللي يخمّن يشوف التلميحات الباقية، وعنده محاولة وحدة.</li>
    </ol>
    <h3>النقاط</h3>
    <p>إذا عرفها: هو ياخذ ٢، وكل واحد تلميحته ما انشالت ياخذ ١. والهدف الكبير: كم كلمة عرفتوا من كم.</p>
    <p>السر: لا تكتب أوضح تلميحة! لأن غيرك بيكتبها، وتنشال الثنتين 😄</p>
    <p class="pt-src">مستوحاة من ألعاب التلميحات التعاونية مثل «Just One»، بكلمات من عندنا.</p>`;

  window.Party.game({ id: 'kalima', goal: 'ساعدوا صاحبكم يعرف الكلمة', title: 'كلمة وحدة', tagline: 'ساعدوا صاحبكم يعرف الكلمة بتلميحة وحدة. والمتشابه ينشال!', icon: 'kalima', Game: Kalima, settings: SETTINGS, rules: RULES, render, tickSound: false });
})();
