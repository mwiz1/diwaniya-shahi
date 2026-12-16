/* مين الدخيل؟ — الشاشة */
(function () {
  'use strict';
  const { Dakheel, SETTINGS } = window.DakheelGame;
  let peek = false;

  function secret(v, c) {
    if (v.spectator) return c.h('div', { class: 'dk-secret spect' }, c.h('p', { text: 'تتفرج هالجولة 👀' }));
    const d = v.iAmDakheel;
    const card = c.h('button', {
      type: 'button',
      class: 'dk-secret' + (d ? ' dakheel' : '') + (peek ? ' open' : ''),
      'aria-pressed': String(peek),
      onclick: () => { peek = !peek; c.sfx('flip'); card.classList.toggle('open', peek); },
    },
    c.h('span', { class: 'dk-face dk-front' }, c.h('b', { text: 'اضغط وشوف دورك' }), c.h('small', { text: 'غطّه عن اللي جنبك 🤫' })),
    c.h('span', { class: 'dk-face dk-back' },
      d ? c.h('b', { class: 'dk-role', text: 'أنت الدخيل 🕵🏻' }) : c.h('small', { text: 'الكلمة السرية' }),
      d ? c.h('span', { text: `الفئة: ${v.catName}. لمّح مثلهم ولا تنكشف!` }) : c.h('b', { class: 'dk-word', text: v.word }),
      !d ? c.h('small', { text: `الفئة: ${v.catName}` }) : null));
    return card;
  }

  function clueBoard(v, c) {
    return c.h('div', { class: 'dk-clues' }, v.turnOrder.map((id) => {
      const mine = v.clues.filter((x) => x.by === id);
      const now = v.current === id;
      return c.h('div', { class: 'dk-row' + (now ? ' now' : '') + (id === v.me ? ' me' : '') },
        c.faceOf(id, c.name(id), 'dk-rface'),
        c.h('span', { class: 'dk-rname', text: c.name(id) }),
        c.h('span', { class: 'dk-bubbles' },
          mine.map((x) => c.h('span', { class: 'dk-bub', text: x.text })),
          now ? c.h('span', { class: 'dk-bub typing', text: '…' }) : null));
    }));
  }

  function clueInput(v, c) {
    const key = `clue-${v.round}-${v.clues.length}`;
    const form = c.keep(key, () => {
      const inp = c.h('input', { maxlength: '30', placeholder: 'تلميحة قصيرة (كلمة أو كلمتين)', autocomplete: 'off', 'aria-label': 'تلميحتك' });
      const f = c.h('form', { class: 'pt-input-row dk-input' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, 'أرسل'));
      f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; c.sfx('pop'); c.act({ op: 'clue', text: t }); });
      setTimeout(() => inp.focus({ preventScroll: true }), 50);
      return f;
    });
    return form;
  }

  function voteGrid(v, c, mode) {
    return c.h('div', { class: 'dk-vote' }, v.turnOrder.map((id) => {
      const cnt = v.count ? v.count[id] || 0 : null;
      const isD = v.dakheel === id;
      const b = c.h(mode === 'vote' ? 'button' : 'div', {
        class: 'dk-cand' + (v.myVote === id ? ' picked' : '') + (v.voted.includes(id) && mode === 'vote' ? ' done' : '') + (isD ? ' caught' : ''),
        type: mode === 'vote' ? 'button' : null,
        disabled: mode === 'vote' && (id === v.me || v.spectator) ? true : null,
        onclick: mode === 'vote' ? () => { c.sfx('tap'); c.act({ op: 'vote', target: id }); } : null,
      },
      c.faceOf(id, c.name(id)),
      c.h('span', { class: 'nm', text: c.name(id) + (id === v.me ? ' (أنت)' : '') }),
      cnt != null ? c.h('span', { class: 'dk-cnt', text: cnt ? `${c.ar(cnt)} صوت` : '—' }) : null,
      isD && mode !== 'vote' ? c.h('span', { class: 'dk-tag', text: 'الدخيل' }) : null);
      return b;
    }));
  }

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const newRound = !prev || prev.round !== v.round;
    if (newRound) { peek = false; c.sfx('shuffle'); c.drop('clue-'); if (prev && prev.phase !== 'lobby') c.intro('خذ دورك السري', `الجولة ${c.ar(v.round)}`); }
    if (v.current === v.me && (!prev || prev.current !== v.me)) { c.sfx('pop'); c.buzz(30); }
    if (v.phase !== (prev && prev.phase)) {
      if (v.phase === 'vote') c.sfx('drum');
      if (v.phase === 'guess') c.sfx('reveal');
      if (v.phase === 'result') c.sfx(v.result.win === 'dakheel' ? (v.iAmDakheel ? 'win' : 'lose') : (v.iAmDakheel ? 'lose' : 'win'));
    }
    const head = c.h('p', { class: 'pt-kicker', text: `الجولة ${c.ar(v.round)} من ${c.ar(v.rounds)}` });
    let body;
    if (v.phase === 'clue') {
      const mine = v.current === v.me;
      body = [
        c.h('p', { class: 'dk-status' }, mine ? 'دورك تلمّح! لا تفضح الكلمة ولا تبعد عنها ' : `دور ${c.name(v.current)} يلمّح… `, c.timer()),
        mine ? clueInput(v, c) : null,
        c.h('p', { class: 'pt-note', text: `لفة التلميحات ${c.ar(v.clueRound)} من ${c.ar(v.clueRounds)}` }),
        clueBoard(v, c),
      ];
    } else if (v.phase === 'vote') {
      body = [
        c.h('p', { class: 'dk-status' }, v.myVote ? 'صوّتت. تقدر تغيّر صوتك لين يخلص الوقت ' : 'تناقشوا… وبعدين صوّتوا: مين الدخيل؟ ', c.timer()),
        voteGrid(v, c, 'vote'),
        c.h('p', { class: 'pt-note', text: `صوّت ${c.ar(v.voted.length)} من ${c.ar(v.turnOrder.length)}` }),
        clueBoard(v, c),
      ];
    } else if (v.phase === 'guess') {
      const me = v.iAmDakheel;
      body = [
        c.h('div', { class: 'dk-caught' }, c.faceOf(v.dakheel, c.name(v.dakheel), 'dk-bigface'), c.h('h2', { class: 'pt-big', text: me ? 'انكشفت! 😬' : `${c.name(v.dakheel)} هو الدخيل!` })),
        c.h('p', { class: 'dk-status' }, me ? 'آخر فرصة: وش الكلمة؟ إذا عرفتها تفوز ' : 'بس عنده فرصة أخيرة يخمّن الكلمة… ', c.timer()),
        me ? c.h('div', { class: 'dk-opts' }, v.options.map((w) => c.h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => c.act({ op: 'guess', word: w }) }, w))) : null,
        voteGrid(v, c, 'show'),
      ];
    } else if (v.phase === 'result') {
      const r = v.result;
      const dWin = r.win === 'dakheel';
      body = [
        c.h('div', { class: 'dk-caught' },
          c.faceOf(v.dakheel, c.name(v.dakheel), 'dk-bigface'),
          c.h('h2', { class: 'pt-big', text: dWin ? `${c.name(v.dakheel)} (الدخيل) فاز! 🕵🏻` : 'الشلة صادت الدخيل! 🎉' })),
        c.h('p', { class: 'dk-word-reveal' }, 'الكلمة كانت: ', c.h('b', { text: v.word })),
        c.h('p', { class: 'pt-kicker', text: !r.caught ? 'محد عرفه، وأخذ ٣ نقاط.' : r.guess === null ? 'ما لحق يخمّن.' : dWin ? `خمّن «${r.guess}» صح وأخذ نقطتين.` : `خمّن «${r.guess}» وطلع غلط.` }),
        voteGrid(v, c, 'show'),
      ];
    }
    c.stage.replaceChildren(c.h('div', { class: 'dk' }, head, secret(v, c), ...[].concat(body)));
  }

  function renderOver(v, c, prev) {
    const ps = v.players.filter((p) => !p.waiting).sort((a, b) => b.score - a.score);
    if (!prev || prev.phase !== 'over') c.sfx(ps[0] && ps[0].id === v.me ? 'win' : 'reveal');
    c.stage.replaceChildren(c.h('div', { class: 'dk dk-over' },
      c.h('h2', { class: 'pt-big', text: ps[0] ? `${ps[0].name} أشطر واحد الليلة!` : 'خلصت' }),
      c.board(),
      c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>الكل ياخذ نفس الكلمة السرية إلا واحد: <b>الدخيل</b>. الدخيل يعرف الفئة بس (مثلًا «أكلات»)، وما يعرف الكلمة.</p>
    <h3>التلميحات</h3>
    <ol>
      <li>بالدور، كل واحد يكتب تلميحة قصيرة عن الكلمة.</li>
      <li>لا تلمّح واضح مرة (الدخيل بيعرفها)، ولا تبعد مرة (بيشكّون فيك).</li>
      <li>الدخيل يلمّح مثلهم ويحاول يفهم الكلمة من تلميحاتهم.</li>
    </ol>
    <h3>التصويت</h3>
    <p>بعد التلميحات تتناقشون (بصوتكم أو في القروب)، وكل واحد يصوّت مين الدخيل.</p>
    <ul>
      <li>إذا الدخيل أخذ أكثر الأصوات لحاله: انكشف، وعنده فرصة أخيرة يختار الكلمة من ٨ خيارات.</li>
      <li>إذا انكشف وما عرف الكلمة: كل الشلة ياخذون نقطة.</li>
      <li>إذا انكشف وعرف الكلمة: الدخيل ياخذ نقطتين.</li>
      <li>إذا ما انكشف: الدخيل ياخذ ٣ نقاط.</li>
      <li>وكل واحد صوّت على الدخيل صح ياخذ نقطة زيادة.</li>
    </ul>
    <p class="pt-src">الفكرة من ألعاب الحفلات المعروفة عالميًا مثل «Spyfall» و«Undercover» و«Chameleon»، بقوانين مبسطة.</p>`;

  window.Party.game({
    id: 'dakheel', goal: 'واحد منكم دخيل… اكشفوه',
    title: 'مين الدخيل؟',
    tagline: 'الكل يعرف الكلمة إلا واحد. اكشفوه قبل يكشفها.',
    icon: 'dakheel',
    Game: Dakheel,
    settings: SETTINGS,
    rules: RULES,
    render,
    tickSound: false,
  });
})();
