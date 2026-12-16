/* سين جيم — الشاشة */
(function () {
  'use strict';
  const { SinJim, SETTINGS } = window.SinJimGame;
  const LET = ['أ', 'ب', 'ج', 'د'];

  function strip(v, c) {
    return c.h('div', { class: 'pt-strip sj-strip' }, v.players.filter((p) => !p.waiting).map((p) => {
      const done = v.phase === 'q' && v.answered && v.answered.includes(p.id);
      const g = v.phase === 'reveal' && v.gains ? v.gains[p.id] : null;
      const st = v.streak && v.streak[p.id] >= 3;
      return c.h('div', { class: 'pt-mini' + (done ? ' done' : '') + (p.connected || p.bot ? '' : ' off') },
        c.faceOf(p.id, p.name),
        c.h('span', { class: 'nm', text: p.name }),
        c.h('span', { class: 'sc', text: c.ar(p.score) }),
        st && c.h('span', { class: 'sj-fire', title: 'سلسلة صح', text: '🔥' }),
        g ? c.h('span', { class: 'sj-gain', text: '+' + c.ar(g) }) : null);
    }));
  }

  function render(v, c, prev) {
    const st = c.stage;
    const newQ = !prev || prev.qi !== v.qi || prev.phase === 'lobby';
    if (v.phase === 'over') return renderOver(v, c, prev);
    const q = v.q;
    const reveal = v.phase === 'reveal';
    if (newQ) c.sfx('flip');
    if (newQ && prev && prev.phase !== 'lobby' && v.qi === v.n - 1) c.intro('ركّز زين', 'السؤال الأخير!');
    if (reveal && (!prev || prev.phase !== 'reveal')) {
      if (v.mine === v.ans) { c.sfx('right'); c.buzz(30); }
      else if (v.mine != null) { c.sfx('wrong'); c.buzz([40, 60, 40]); }
      else c.sfx('drum');
    }
    const me = v.me;
    const pickers = (i) => reveal ? Object.entries(v.picks).filter(([, a]) => a === i).map(([k]) => k) : [];
    const card = c.h('div', { class: 'sj-card' + (newQ ? ' enter' : '') },
      c.h('div', { class: 'sj-meta' },
        c.h('span', { class: 'sj-cat sj-' + q.catId, text: q.cat }),
        c.h('span', { class: 'sj-count', text: `سؤال ${c.ar(v.qi + 1)} من ${c.ar(v.n)}` })),
      c.h('p', { class: 'sj-q', text: q.text }));
    const opts = c.h('div', { class: 'sj-opts' + (newQ ? ' enter' : '') + (reveal ? ' reveal' : '') + (v.mine != null ? ' chosen' : '') }, q.opts.map((o, i) => {
      const cls = ['sj-opt'];
      if (v.mine === i) cls.push('mine');
      if (reveal && i === v.ans) cls.push('right');
      else if (reveal && v.mine === i) cls.push('wrong');
      const who = pickers(i);
      return c.h('button', {
        type: 'button', class: cls.join(' '), style: `--i:${i}`,
        disabled: reveal || v.mine != null || !c.me || c.me.waiting,
        onclick: () => { c.sfx('tap'); c.act({ op: 'ans', i }); },
      },
      c.h('span', { class: 'sj-let', text: LET[i] }),
      c.h('span', { class: 'sj-txt', text: o }),
      who.length ? c.h('span', { class: 'sj-who' }, who.slice(0, 6).map((id) => c.faceOf(id, c.name(id), 'sj-wf'))) : null);
    }));
    let status;
    if (c.me && c.me.waiting) status = 'تدخل مع الشلة من اللعبة الجاية. تفرّج الحين 👀';
    else if (!reveal) status = v.mine != null ? 'جاوبت! ننتظر الباقين…' : 'اختر جوابك، والأسرع ياخذ نقاط أكثر';
    else if (v.mine === v.ans) status = `صح عليك! +${c.ar(v.gains[me] || 0)}`;
    else if (v.mine != null) status = 'للأسف غلط. الجواب الصح باللون الأخضر';
    else status = 'ما لحقت تجاوب';
    const fastest = reveal && v.fastest ? c.h('p', { class: 'sj-fast' }, '⚡ أسرع جواب صح: ', c.h('b', { text: c.name(v.fastest) })) : null;
    st.replaceChildren(c.h('div', { class: 'sj' },
      c.h('div', { class: 'sj-top' }, c.h('span', { class: 'sj-secs' }, reveal ? '' : c.timer())),
      card, opts,
      c.h('p', { class: 'sj-status' + (reveal ? (v.mine === v.ans ? ' good' : ' bad') : ''), text: status }),
      fastest,
      strip(v, c)));
  }

  function renderOver(v, c, prev) {
    const ps = v.players.filter((p) => !p.waiting).slice().sort((a, b) => b.score - a.score);
    if (!prev || prev.phase !== 'over') { c.sfx(ps[0] && ps[0].id === v.me ? 'win' : 'reveal'); }
    const top = ps.slice(0, 3);
    const order = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : top;
    const podium = c.h('div', { class: 'sj-podium' }, order.map((p) => {
      const place = ps.indexOf(p) + 1;
      return c.h('div', { class: 'sj-pod p' + place },
        place === 1 && c.h('span', { class: 'sj-crown', text: '👑' }),
        c.faceOf(p.id, p.name),
        c.h('b', { text: p.name }),
        c.h('span', { class: 'sj-pscore', text: c.ar(p.score) + ' نقطة' }),
        c.h('div', { class: 'sj-step', text: c.ar(place) }));
    }));
    const best = Object.entries(v.right || {}).sort((a, b) => b[1] - a[1])[0];
    c.stage.replaceChildren(c.h('div', { class: 'sj sj-over' },
      c.h('h2', { class: 'pt-big', text: ps[0] ? `${ps[0].name} فاز!` : 'خلصت' }),
      podium,
      best && c.h('p', { class: 'pt-kicker', text: `أكثر واحد جاوب صح: ${c.name(best[0])} (${c.ar(best[1])} من ${c.ar(v.n)})` }),
      c.board(),
      c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>أسئلة عامة من كل باب: السعودية، والدين، والجغرافيا، والتاريخ، والعلوم، والرياضة، واللغة، والأكل والسوالف، والتقنية. كل سؤال له أربع خيارات وجواب واحد صح.</p>
    <h3>النقاط</h3>
    <ul>
      <li>الجواب الصح ياخذ <b>١٠ نقاط</b>.</li>
      <li>وفوقها لين <b>١٠ نقاط زيادة</b> على السرعة: كل ما جاوبت أسرع تاخذ أكثر.</li>
      <li>إذا جاوبت صح ثلاث مرات ورا بعض وفوق 🔥 تاخذ <b>٥ نقاط</b> زيادة على كل جواب.</li>
      <li>الغلط ما ينقص منك شي، بس يقطع السلسلة.</li>
    </ul>
    <h3>الإعدادات</h3>
    <p>صاحب الغرفة يختار عدد الأسئلة، ووقت كل سؤال، والفئة. وما يتكرر السؤال في نفس الجلسة لين تخلص أسئلة الفئة.</p>
    <p class="pt-src">الأسئلة مكتوبة من معلومات عامة ومراجعة من موسوعات ومواقع رسمية. إذا لقيت جواب تشوفه غلط، قل لنا ونعدّله.</p>`;

  window.Party.game({
    id: 'sinjim', goal: 'جاوب صح وأسرع من الشلة',
    title: 'سين جيم',
    tagline: 'أسئلة من كل باب. جاوب صح وأسرع من الشلة.',
    icon: 'sinjim',
    Game: SinJim,
    settings: SETTINGS,
    rules: RULES,
    render,
    botDelay: [1500, 9000],
  });
})();
