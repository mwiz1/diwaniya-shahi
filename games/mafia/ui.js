/* المافيا — الشاشة. الجوال هو الراوي. */
(function () {
  'use strict';
  const { Mafia, ROLES, SETTINGS } = window.MafiaGame;
  const ICON = { mafia: '🗡️', doctor: '🩺', detective: '🔍', citizen: '🏠' };
  const DESC = {
    mafia: 'كل ليلة تختارون أنت وجماعتك واحد تطلّعونه. بالنهار مثّل إنك من أهل الحارة.',
    doctor: 'كل ليلة تختار واحد تحميه من المافيا (تقدر تحمي نفسك). بس ما تحمي نفس الشخص ليلتين ورا بعض.',
    detective: 'كل ليلة تكشف واحد: هل هو مافيا ولا لا. استخدم المعلومة بالنهار بذكاء.',
    citizen: 'ما عندك قوة بالليل، بس صوتك بالنهار هو اللي يطلّع المافيا. ركّز وناقش.',
  };
  let flipped = false;

  function roleCard(v, c) {
    const r = v.myRole;
    const mates = r === 'mafia' ? v.order.filter((id) => v.roles[id] === 'mafia' && id !== v.me) : [];
    const card = c.h('button', { type: 'button', class: 'mf-card' + (flipped ? ' open' : '') + ' r-' + r, onclick: () => { flipped = !flipped; c.sfx('flip'); card.classList.toggle('open', flipped); } },
      c.h('span', { class: 'mf-side mf-front' }, c.h('b', { text: 'اضغط وشوف دورك' }), c.h('small', { text: 'خلّ الجوال بعيد عن عيونهم 🤫' })),
      c.h('span', { class: 'mf-side mf-back' },
        c.h('span', { class: 'mf-icon', text: ICON[r] }),
        c.h('b', { class: 'mf-rname', text: r === 'citizen' ? 'أنت من أهل الحارة' : 'أنت ' + ROLES[r].name }),
        c.h('small', { text: DESC[r] }),
        mates.length ? c.h('span', { class: 'mf-mates' }, 'جماعتك: ', mates.map((id) => c.h('b', { text: c.name(id) + ' ' }))) : null));
    return card;
  }

  function grid(v, c, opts) {
    const L = v.order.filter((id) => v.alive[id]);
    return c.h('div', { class: 'mf-grid' }, L.map((id) => {
      const pickers = opts.pickers ? opts.pickers(id) : [];
      const dis = opts.disable ? opts.disable(id) : false;
      return c.h(opts.onPick ? 'button' : 'div', {
        type: opts.onPick ? 'button' : null,
        class: 'mf-p' + (opts.chosen === id ? ' chosen' : '') + (v.roles[id] === 'mafia' && v.myRole === 'mafia' ? ' mate' : ''),
        disabled: opts.onPick && dis ? true : null,
        onclick: opts.onPick && !dis ? () => { c.sfx('tap'); opts.onPick(id); } : null,
      },
      c.faceOf(id, c.name(id)),
      c.h('span', { class: 'nm', text: c.name(id) + (id === v.me ? ' (أنت)' : '') }),
      v.checks && v.checks[id] ? c.h('span', { class: 'mf-check ' + v.checks[id], text: v.checks[id] === 'mafia' ? 'مافيا!' : 'نظيف' }) : null,
      opts.extra ? opts.extra(id) : null,
      pickers.length ? c.h('span', { class: 'mf-pickers' }, pickers.map((x) => c.faceOf(x, c.name(x), 'mf-pf'))) : null);
    }));
  }

  function deadList(v, c) {
    const dead = v.order.filter((id) => !v.alive[id]);
    if (!dead.length) return null;
    return c.h('div', { class: 'mf-dead' }, c.h('span', { class: 'pt-kicker', text: 'طلعوا: ' }), dead.map((id) => c.h('span', { class: 'mf-dchip' },
      c.faceOf(id, c.name(id), 'mf-df'), c.name(id), v.roles[id] ? ` (${ICON[v.roles[id]]} ${ROLES[v.roles[id]].name})` : '')));
  }

  function render(v, c, prev) {
    const mood = v.phase === 'night' || v.phase === 'roles' ? 'night' : 'day';
    document.body.dataset.mood = v.phase === 'over' ? '' : mood;
    if (v.phase === 'over') return renderOver(v, c, prev);
    if (!prev || prev.phase === 'lobby') flipped = false;
    if (prev && prev.phase !== v.phase) {
      if (v.phase === 'night') { c.sfx('night'); c.intro('الحارة نايمة… والمافيا صاحين', `الليلة ${c.ar(v.night)} 🌙`); }
      if (v.phase === 'day') c.intro('تناقشوا وصوّتوا', 'النهار ☀️');
      if (v.phase === 'dawn') { c.sfx('day'); setTimeout(() => c.sfx(v.news.killed ? 'drum' : 'win'), 500); }
      if (v.phase === 'verdict') c.sfx('drum');
    }
    if (!v.myRole) {
      c.stage.replaceChildren(c.h('div', { class: 'mf' }, c.h('p', { class: 'pt-big', text: 'اللعبة بادية 👀' }), c.h('p', { class: 'pt-note', text: 'تدخل من الجولة الجاية.' })));
      return;
    }
    const me = v.me;
    const r = v.myRole;
    let main;
    if (v.phase === 'roles') {
      const ready = v.ready.includes(me);
      main = [
        c.h('p', { class: 'mf-narr', text: `في الحارة ${c.ar(v.mafiaCount)} مافيا مندسّين… وكل واحد عنده دور سري.` }),
        roleCard(v, c),
        ready ? c.h('p', { class: 'pt-note', text: `جاهز. ننتظر الباقين (${c.ar(v.ready.length)} من ${c.ar(v.order.length)})` })
          : c.h('button', { class: 'btn btn-tea pt-wide mf-ready', type: 'button', onclick: () => c.act({ op: 'ready' }) }, 'فهمت دوري'),
        c.timer(),
      ];
    } else if (v.phase === 'night') {
      const dead = v.dead;
      let action;
      if (dead) action = [c.h('p', { class: 'mf-narr', text: 'أنت طلعت 👻 تقدر تتفرج على كل شي، بس لا تقول للأحياء!' }), grid(v, c, { pickers: (id) => Object.entries(v.kills || {}).filter(([, t]) => t === id).map(([k]) => k) })];
      else if (r === 'mafia') action = [
        c.h('p', { class: 'mf-narr', text: 'يا مافيا… مين تطلّعون الليلة؟ 🗡️' }),
        grid(v, c, { chosen: v.kills[me], disable: (id) => v.roles[id] === 'mafia', onPick: (id) => c.act({ op: 'night', target: id }), pickers: (id) => Object.entries(v.kills).filter(([, t]) => t === id).map(([k]) => k) }),
        c.h('p', { class: 'pt-note', text: 'اتفقوا على واحد. إذا اختلفتوا ناخذ الأكثر، وإذا تعادلتوا ناخذ آخر اختيار.' }),
      ];
      else if (r === 'doctor') action = [
        c.h('p', { class: 'mf-narr', text: 'يا طبيب… مين تحمي الليلة؟ 🩺' }),
        grid(v, c, { chosen: v.save, disable: (id) => id === v.lastSave, onPick: (id) => c.act({ op: 'night', target: id }) }),
      ];
      else if (r === 'detective') action = [
        c.h('p', { class: 'mf-narr', text: v.check ? 'الليلة كشفت. النتيجة توصلك الصبح 🔍' : 'يا محقق… مين تكشف الليلة؟ 🔍' }),
        grid(v, c, { chosen: v.check, disable: (id) => id === me || !!v.check, onPick: (id) => c.act({ op: 'night', target: id }) }),
      ];
      else action = [c.h('div', { class: 'mf-sleep' }, c.h('span', { class: 'mf-z', text: 'Z z z' }), c.h('p', { class: 'mf-narr', text: 'الحارة نايمة… سكّر عيونك وانتظر الصبح 😴' }))];
      main = [c.h('h2', { class: 'pt-big', text: `الليلة ${c.ar(v.night)} 🌙` }), ...action, c.h('p', { class: 'pt-kicker' }, c.timer())];
    } else if (v.phase === 'dawn') {
      const n = v.news;
      main = [
        c.h('h2', { class: 'pt-big', text: 'طلع الصبح ☀️' }),
        n.killed ? c.h('div', { class: 'mf-news bad' }, c.faceOf(n.killed, c.name(n.killed), 'mf-nface'), c.h('p', null, c.h('b', { text: n.killed === me ? 'أنت' : c.name(n.killed) }), ' انقتل الليلة 💀'), n.role ? c.h('small', { text: `وكان ${ROLES[n.role].name} ${ICON[n.role]}` }) : null)
          : c.h('div', { class: 'mf-news good' }, c.h('p', { text: n.saved ? 'المافيا حاولوا… بس الطبيب أنقذ الضحية! محد مات 🎉' : 'ليلة هادية… محد مات.' })),
      ];
    } else if (v.phase === 'day') {
      const myVote = v.votes[me];
      main = [
        c.h('h2', { class: 'pt-big', text: 'النهار: تناقشوا وصوّتوا' }),
        c.h('p', { class: 'mf-narr' }, 'مين تشكّون فيه؟ الأكثر أصوات يطلع. ', c.timer()),
        v.dead ? c.h('p', { class: 'pt-note', text: 'أنت طلعت، ما تصوّت 👻' }) : null,
        grid(v, c, {
          chosen: myVote,
          disable: (id) => id === me || v.dead,
          onPick: v.dead ? null : (id) => c.act({ op: 'vote', target: id }),
          pickers: (id) => Object.entries(v.votes).filter(([, t]) => t === id).map(([k]) => k),
        }),
        !v.dead ? c.h('button', { class: 'btn btn-ghost' + (myVote === 'skip' ? ' on' : ''), type: 'button', onclick: () => c.act({ op: 'vote', target: 'skip' }) }, myVote === 'skip' ? 'اخترت: محد يطلع' : 'محد يطلع اليوم') : null,
      ];
    } else if (v.phase === 'verdict') {
      const vd = v.verdict;
      main = [
        vd.out ? c.h('div', { class: 'mf-news bad' }, c.faceOf(vd.out, c.name(vd.out), 'mf-nface'), c.h('p', null, 'الحارة طلّعت ', c.h('b', { text: c.name(vd.out) })), vd.role ? c.h('small', { text: `وطلع ${ROLES[vd.role].name} ${ICON[vd.role]}` }) : null)
          : c.h('div', { class: 'mf-news' }, c.h('p', { text: 'ما اتفقتوا… محد طلع اليوم.' })),
      ];
    }
    c.stage.replaceChildren(c.h('div', { class: 'mf' }, ...[].concat(main), deadList(v, c),
      r && v.phase !== 'roles' ? c.h('p', { class: 'mf-me', text: `دورك: ${ICON[r]} ${ROLES[r].name}${v.dead ? ' (طلعت)' : ''}` }) : null));
  }

  function renderOver(v, c, prev) {
    const w = v.winner;
    const mine = v.myRole && ROLES[v.myRole].team === w;
    if (!prev || prev.phase !== 'over') c.sfx(mine ? 'win' : 'lose');
    c.stage.replaceChildren(c.h('div', { class: 'mf mf-over' },
      c.h('h2', { class: 'pt-big', text: w === 'town' ? 'أهل الحارة فازوا! 🏠🎉' : 'المافيا فازوا! 🗡️' }),
      c.h('div', { class: 'mf-all' }, v.order.map((id) => c.h('div', { class: 'mf-p' + (v.alive[id] ? '' : ' gone') },
        c.faceOf(id, c.name(id)), c.h('span', { class: 'nm', text: c.name(id) }), c.h('small', { text: `${ICON[v.roles[id]]} ${ROLES[v.roles[id]].name}` })))),
      c.board(), c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>في الحارة مافيا مندسّين بين الأهالي. الجوال هو الراوي، وكل واحد ياخذ دور سري على جواله. تلعبونها وأنتم قاعدين مع بعض أو في مكالمة.</p>
    <h3>الأدوار</h3>
    <ul>
      <li>🗡️ <b>المافيا</b> (واحد لين ٣ حسب العدد): يعرفون بعض، وكل ليلة يطلّعون واحد.</li>
      <li>🩺 <b>الطبيب</b>: كل ليلة يحمي واحد. إذا اختاره المافيا ما يموت.</li>
      <li>🔍 <b>المحقق</b>: كل ليلة يكشف واحد هل هو مافيا ولا لا.</li>
      <li>🏠 <b>أهل الحارة</b>: ما عندهم قوة، بس صوتهم بالنهار هو السلاح.</li>
    </ul>
    <h3>الليل والنهار</h3>
    <ol>
      <li><b>الليل:</b> كل واحد يسوي حركته بسرية على جواله.</li>
      <li><b>الصبح:</b> الراوي يعلن مين انقتل.</li>
      <li><b>النهار:</b> تتناقشون، وكل واحد يصوّت يطلّع مين (أو «محد يطلع»). الأكثر أصوات يطلع.</li>
    </ol>
    <h3>الفوز</h3>
    <p>أهل الحارة يفوزون إذا طلّعوا كل المافيا. والمافيا يفوزون إذا صار عددهم يساوي عدد الأهالي.</p>
    <p class="pt-src">قوانين «المافيا» المشهورة (وتُعرف أيضًا بـ«Werewolf»)، بالأدوار الأساسية.</p>`;

  window.Party.game({
    id: 'mafia', goal: 'في الحارة مافيا مندسّين',
    title: 'المافيا',
    tagline: 'أدوار سرية، والجوال هو الراوي. الليل للمافيا والنهار للتصويت.',
    icon: 'mafia',
    Game: Mafia,
    settings: SETTINGS,
    rules: RULES,
    render,
    tickSound: false,
  });
})();
