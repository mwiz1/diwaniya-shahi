/* الشايب — الشاشة */
(function () {
  'use strict';
  const { Shayeb } = window.ShayebGame;
  const PC = window.PartyCards;
  let lastHover = null, lastFly = 0;

  // نحسب تداخل الورق عشان يدخل في عرض الشاشة مهما كثر
  function overlap(el, n, w, max) {
    const avail = Math.min(max, innerWidth - 28);
    const step = n > 1 ? Math.min(w * 0.72, (avail - w) / (n - 1)) : w;
    el.style.setProperty('--m', ((step - w) / 2).toFixed(1) + 'px');
    return el;
  }

  function fan(n, opts, c) {
    // ورق مقلوب على شكل مروحة
    const wrap = c.h('div', { class: 'sh-fan' + (opts.big ? ' big' : '') + (opts.pick ? ' pick' : '') + (opts.deal ? ' deal' : '') });
    const spread = Math.min(opts.big ? 7 : 4, 70 / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      const rot = (i - (n - 1) / 2) * spread;
      const card = PC.el(null, { tag: opts.pick ? 'button' : 'div', cls: (opts.hover === i ? 'hov' : '') });
      card.style.setProperty('--r', rot + 'deg');
      card.style.setProperty('--i', i);
      if (opts.pick) {
        card.type = 'button';
        card.setAttribute('aria-label', `اسحب الورقة رقم ${c.ar(i + 1)}`);
        card.addEventListener('click', () => { c.sfx('card'); c.act({ op: 'draw', i }); });
        card.addEventListener('pointerenter', () => { if (lastHover !== i) { lastHover = i; c.act({ op: 'hover', i }); } });
      }
      wrap.append(card);
    }
    return overlap(wrap, n, opts.big ? 84 : 62, opts.big ? 620 : 420);
  }

  function seat(v, c, id) {
    const p = c.player(id);
    const n = v.counts[id];
    const cls = ['pt-mini', 'sh-seat'];
    if (v.turn === id) cls.push('turn');
    if (v.target === id) cls.push('target');
    if (v.out.includes(id)) cls.push('safe');
    if (!(p.connected || p.bot)) cls.push('off');
    return c.h('div', { class: cls.join(' ') },
      c.faceOf(id, p.name),
      c.h('span', { class: 'nm', text: p.name }),
      v.out.includes(id) ? c.h('span', { class: 'sh-safe', text: 'نجا' }) : c.h('span', { class: 'sh-n', text: c.ar(n) + ' ورقة' }),
      v.losses[id] ? c.h('span', { class: 'sh-old', title: 'كم مرة صار الشايب', text: '👴'.repeat(Math.min(3, v.losses[id])) }) : null);
  }

  function fly(v, c) {
    const L = v.last;
    if (!L || L.id === lastFly) return;
    const first = lastFly === 0;
    lastFly = L.id;
    if (first) return;
    c.sfx('card');
    const box = c.h('div', { class: 'sh-fly' + (L.paired ? ' paired' : '') });
    const card = PC.el(L.card, { cls: 'sh-fly-card' });
    box.append(card);
    if (L.paired) {
      box.append(c.h('span', { class: 'sh-pair', text: `زوج ${PC.RANK_PL[L.paired]}!` }));
      setTimeout(() => c.sfx('coin'), 500);
    }
    if (L.card && PC.rank(L.card) === 'K' && L.by === v.me) { setTimeout(() => c.sfx('wrong'), 450); c.buzz([60, 40, 60]); }
    document.body.append(box);
    setTimeout(() => box.remove(), 1500);
  }

  function render(v, c, prev) {
    if (!prev || prev.round !== v.round) { lastFly = 0; lastHover = null; }
    fly(v, c);
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me;
    const myTurn = v.turn === me;
    const iAmTarget = v.target === me;
    if (myTurn && (!prev || prev.turn !== me)) { c.sfx('pop'); c.buzz(25); }
    const others = v.order.filter((id) => id !== me);
    const seats = c.h('div', { class: 'pt-strip sh-seats' }, others.map((id) => seat(v, c, id)));

    let center;
    const tName = v.target ? c.name(v.target) : '';
    if (myTurn && v.target) {
      center = c.h('div', { class: 'sh-center' },
        c.h('p', { class: 'pt-big sh-call', text: `دورك! اسحب من ${tName}` }),
        c.h('p', { class: 'pt-kicker' }, 'اختر ورقة من ورقه، وانتبه من الشايب 👴 ', c.timer()),
        fan(v.counts[v.target], { big: true, pick: true, deal: !prev || prev.turn !== me }, c));
    } else if (v.turn) {
      center = c.h('div', { class: 'sh-center' },
        c.h('p', { class: 'pt-kicker', text: iAmTarget ? `${c.name(v.turn)} بيسحب منك… خلّك ثابت 😐` : `${c.name(v.turn)} يسحب من ${tName}` }),
        !iAmTarget && v.target ? fan(v.counts[v.target], { hover: v.hover }, c) : null);
    }
    const pile = c.h('div', { class: 'sh-pile', title: 'الأزواج اللي نزلت' },
      v.pile.length ? v.pile.slice(-1).map(([a, b]) => c.h('div', { class: 'sh-pair-cards' }, PC.el(a, { cls: 'sm' }), PC.el(b, { cls: 'sm' }))) : null,
      c.h('span', { text: `${c.ar(v.pileN)} زوج نزل` }));

    let mine = null;
    if (v.hand) {
      const n = v.hand.length;
      const spread = Math.min(8, 80 / Math.max(1, n));
      const handEl = c.h('div', { class: 'sh-hand' + (iAmTarget ? ' targeted' : '') }, v.hand.map((card, i) => {
        const el = PC.el(card, { cls: (iAmTarget && v.hover === i ? 'hov' : '') + (v.last && v.last.by === me && v.last.card === card && (!prev || !prev.last || prev.last.id !== v.last.id) ? ' fresh' : '') });
        el.style.setProperty('--r', ((i - (n - 1) / 2) * spread) + 'deg');
        el.style.setProperty('--i', i);
        return el;
      }));
      overlap(handEl, n, 76, 720);
      mine = c.h('div', { class: 'sh-me' + (myTurn ? ' turn' : '') },
        n ? handEl : c.h('p', { class: 'pt-big', text: 'خلّصت ورقك ونجوت 🎉' }),
        n ? c.h('div', { class: 'pt-row' },
          c.h('span', { class: 'sh-mine-n', text: `ورقك: ${c.ar(n)}` }),
          c.h('button', { class: 'btn btn-ghost sh-shuf', type: 'button', onclick: () => { c.sfx('shuffle'); c.act({ op: 'shuffle' }); } }, 'اخلط ورقي')) : null);
    } else {
      mine = c.h('p', { class: 'pt-note', text: 'تدخل من الجولة الجاية. تفرّج الحين 👀' });
    }
    c.stage.replaceChildren(c.h('div', { class: 'sh' }, seats, c.h('div', { class: 'sh-mid' }, center, pile), mine));
  }

  function renderOver(v, c, prev) {
    const lose = v.loser;
    if (!prev || prev.phase !== 'over') c.sfx(lose === v.me ? 'lose' : 'win');
    const board = v.order.map((id) => Object.assign({}, c.player(id))).filter(Boolean);
    c.stage.replaceChildren(c.h('div', { class: 'sh sh-over' },
      lose ? c.h('div', { class: 'sh-reveal' },
        PC.el(v.loserCard, { cls: 'sh-king' }),
        c.faceOf(lose, c.name(lose), 'sh-lface'),
        c.h('h2', { class: 'pt-big', text: lose === v.me ? 'أنت الشايب! 👴' : `${c.name(lose)} هو الشايب! 👴` }),
        c.h('p', { class: 'pt-kicker', text: 'الباقين نجوا. وكل واحد نجا ياخذ نقطة.' })) : null,
      c.h('h3', { class: 'pt-h2', text: 'النجاة في الجلسة' }),
      c.board(board),
      c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>نشيل شايب (K) واحد من الورق، فيبقى ثلاث شيبان: اثنين يتزاوجون، وواحد يبقى بلا زوج. اللي يبقى معه آخر شي هو <b>الشايب</b> ويخسر.</p>
    <h3>اللعب</h3>
    <ol>
      <li>نوزّع الورق كله، وكل الأزواج اللي معك (نفس الرقم) تنزل لحالها.</li>
      <li>في دورك تسحب ورقة مقلوبة من ورق اللي جنبك.</li>
      <li>إذا طلع لك زوج ينزل على طول. وإذا ما طلع، تبقى الورقة عندك.</li>
      <li>الدور ينتقل للي سحبت منه، ويسحب من اللي بعده.</li>
      <li>اللي يخلّص ورقه ينجو ويطلع من الدور.</li>
    </ol>
    <h3>حركات</h3>
    <ul>
      <li><b>اخلط ورقي:</b> تخلط ترتيب ورقك عشان اللي بيسحب منك ما يعرف وين الشايب.</li>
      <li>لما أحد يسحب منك تشوف إصبعه على أي ورقة واقف 😏.</li>
      <li>إذا خلص وقتك، نسحب عنك ورقة عشوائية.</li>
    </ul>
    <p class="pt-src">قوانين «الشايب» هي نفس فكرة لعبة «Old Maid» المعروفة عالميًا، بنسختها الخليجية اللي يكون فيها الخاسر الشايب.</p>`;

  window.Party.game({
    id: 'shayeb', goal: 'لا يبقى معك الشايب 👴',
    title: 'الشايب',
    tagline: 'اسحب ونزّل الأزواج، ولا يبقى معك الشايب.',
    icon: 'shayeb',
    Game: Shayeb,
    rules: RULES,
    render,
    botDelay: [900, 2200],
  });
})();
