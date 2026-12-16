/* كذّاب — الشاشة */
(function () {
  'use strict';
  const { Kadhab } = window.KadhabGame;
  const PC = window.PartyCards;
  let sel = new Set();

  function overlap(el, n, w, max) {
    const avail = Math.min(max, innerWidth - 28);
    const step = n > 1 ? Math.min(w * 0.7, (avail - w) / (n - 1)) : w;
    el.style.setProperty('--m', ((step - w) / 2).toFixed(1) + 'px');
    return el;
  }

  function seat(v, c, id) {
    const p = c.player(id);
    const cls = ['pt-mini', 'kd-seat'];
    if (v.turn === id && v.phase === 'play') cls.push('turn');
    if (v.claim && v.claim.by === id) cls.push('claimer');
    if (v.claim && v.claim.passed.includes(id)) cls.push('done');
    if (!(p.connected || p.bot)) cls.push('off');
    return c.h('div', { class: cls.join(' ') },
      c.faceOf(id, p.name),
      c.h('span', { class: 'nm', text: p.name }),
      c.h('span', { class: 'kd-n', text: c.ar(v.counts[id]) + ' ورقة' }));
  }

  function pileEl(v, c) {
    const n = Math.min(v.pileN, 14);
    const box = c.h('div', { class: 'kd-pile' });
    for (let i = 0; i < n; i++) {
      const b = PC.el(null);
      b.style.setProperty('--rot', ((i * 47) % 30 - 15) + 'deg');
      b.style.setProperty('--x', ((i * 13) % 20 - 10) + 'px');
      box.append(b);
    }
    return c.h('div', { class: 'kd-pilebox' }, box, c.h('span', { class: 'kd-pn', text: v.pileN ? `الكومة: ${c.ar(v.pileN)}` : 'الكومة فاضية' }));
  }

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me;
    if (!v.hand || (prev && prev.turn !== v.turn)) sel = new Set();
    for (const x of [...sel]) if (!v.hand || !v.hand.includes(x)) sel.delete(x);
    const myTurn = v.phase === 'play' && v.turn === me;
    if (myTurn && (!prev || prev.turn !== me || prev.phase !== 'play')) { c.sfx('pop'); c.buzz(25); }
    if (v.claim && (!prev || !prev.claim || prev.claim.id !== v.claim.id)) c.sfx('card');
    if (v.phase === 'reveal' && (!prev || prev.phase !== 'reveal')) {
      c.sfx('reveal');
      setTimeout(() => c.sfx(v.reveal.taker === me ? 'wrong' : v.reveal.caller === me && v.reveal.lie ? 'right' : 'drum'), 600);
    }

    const seats = c.h('div', { class: 'pt-strip kd-seats' }, v.order.filter((id) => id !== me).map((id) => seat(v, c, id)));
    const needTxt = PC.RANK_AR[v.need];

    let center;
    if (v.phase === 'reveal') {
      const r = v.reveal;
      center = c.h('div', { class: 'kd-reveal' },
        c.h('div', { class: 'kd-cards' }, r.cards.map((x, i) => { const e = PC.el(x, { cls: PC.rank(x) === r.rank ? 'ok' : 'bad' }); e.style.setProperty('--i', i); return e; })),
        c.h('div', { class: 'kd-stamp ' + (r.lie ? 'lie' : 'truth'), text: r.lie ? 'كذّاب!' : 'صادق!' }),
        c.h('p', { class: 'pt-kicker', text: `${c.name(r.taker)} ياخذ الكومة (${c.ar(r.n)} ورقة)` }));
    } else if (v.phase === 'window' && v.claim) {
      const cl = v.claim;
      const mine = cl.by === me;
      const passed = cl.passed.includes(me);
      center = c.h('div', { class: 'kd-claim' },
        c.h('div', { class: 'kd-bubble' },
          c.faceOf(cl.by, c.name(cl.by), 'kd-bface'),
          c.h('p', null, c.h('b', { text: mine ? 'أنت' : c.name(cl.by) }), ` ${mine ? 'نزّلت' : 'نزّل'} `, c.h('strong', { text: `${c.ar(cl.n)} ${cl.n === 1 ? '' : '× '}${PC.RANK_AR[cl.rank]}` }))),
        pileEl(v, c),
        mine ? c.h('p', { class: 'pt-kicker' }, 'ننتظر الشلة… يصدقونك؟ ', c.timer())
          : passed ? c.h('p', { class: 'pt-kicker', text: 'صدّقته. ننتظر الباقين…' })
          : c.h('div', { class: 'pt-row kd-btns' },
            c.h('button', { class: 'btn btn-danger kd-call', type: 'button', onclick: () => { c.buzz(40); c.act({ op: 'call' }); } }, 'كذّاب!'),
            c.h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => c.act({ op: 'pass' }) }, 'أصدّقه'),
            c.timer()));
    } else {
      center = c.h('div', { class: 'kd-claim' },
        c.h('p', { class: 'kd-need' }, 'المطلوب الحين: ', c.h('b', { text: needTxt })),
        pileEl(v, c),
        c.h('p', { class: 'pt-kicker' }, myTurn ? 'دورك! اختر ورقك ونزّله' : `دور ${c.name(v.turn)}… `, myTurn ? ' ' : '', c.timer()));
    }

    let mine;
    if (v.hand) {
      const n = v.hand.length;
      const hand = c.h('div', { class: 'kd-hand' + (myTurn ? ' active' : '') }, v.hand.map((card) => {
        const b = PC.el(card, { tag: 'button', cls: sel.has(card) ? 'sel' : '' });
        b.type = 'button';
        b.disabled = !myTurn;
        b.addEventListener('click', () => {
          if (sel.has(card)) sel.delete(card);
          else if (sel.size < 4) sel.add(card);
          else { c.toast('أربع أوراق بالكثير'); return; }
          c.sfx('tap');
          render(window.Party.state.view, c, window.Party.state.view);
        });
        return b;
      }));
      overlap(hand, n, 70, 760);
      const k = sel.size;
      const own = [...sel].filter((x) => PC.rank(x) === v.need).length;
      mine = c.h('div', { class: 'kd-me' },
        myTurn ? c.h('div', { class: 'pt-row' },
          c.h('button', {
            class: 'btn btn-tea kd-play', type: 'button', disabled: !k,
            onclick: () => { c.sfx('card'); c.act({ op: 'play', cards: [...sel] }); sel = new Set(); },
          }, k ? `نزّل ${c.ar(k)} وقل: ${PC.RANK_AR[v.need]}` : 'اختر من ورقة لأربع'),
          k ? c.h('span', { class: 'kd-hint ' + (own === k ? 'ok' : 'lie'), text: own === k ? 'صادق 😇' : 'تكذب 😏' }) : null) : null,
        hand,
        c.h('span', { class: 'kd-mine-n', text: `ورقك: ${c.ar(n)}` }));
    } else mine = c.h('p', { class: 'pt-note', text: 'تدخل من الجولة الجاية. تفرّج الحين 👀' });

    c.stage.replaceChildren(c.h('div', { class: 'kd' }, seats, center, mine));
  }

  function renderOver(v, c, prev) {
    const w = v.winner;
    if (!prev || prev.phase !== 'over') c.sfx(w === v.me ? 'win' : 'reveal');
    const best = Object.entries(v.catches || {}).sort((a, b) => b[1] - a[1])[0];
    c.stage.replaceChildren(c.h('div', { class: 'kd kd-over' },
      c.faceOf(w, c.name(w), 'kd-wface'),
      c.h('h2', { class: 'pt-big', text: w === v.me ? 'خلّصت ورقك وفزت! 🏆' : `${c.name(w)} فاز! 🏆` }),
      best && c.h('p', { class: 'pt-kicker', text: `أقوى صيّاد كذب: ${c.name(best[0])} (${c.ar(best[1])} مرات)` }),
      c.h('h3', { class: 'pt-h2', text: 'الفوز في الجلسة' }),
      c.board(),
      c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>أول واحد يخلّص ورقه يفوز. بس تنزّل ورقك مقلوب وتقول وش هو، والشلة يا يصدقونك يا يصيحون «كذّاب!».</p>
    <h3>اللعب</h3>
    <ol>
      <li>نوزّع الكوتشينة كلها.</li>
      <li>المطلوب يمشي بالترتيب: إكّة، اثنين، ثلاثة… لين الشايب، وبعدها يرجع للإكّة.</li>
      <li>في دورك تنزّل من ورقة لأربع أوراق مقلوبة، وتقول إنها كلها من الرقم المطلوب. صادق أو تكذب، على كيفك.</li>
      <li>بعد ما تنزّل، الباقين عندهم ٧ ثواني يصيحون «كذّاب!» أو يصدقونك.</li>
    </ol>
    <h3>إذا أحد صاح «كذّاب!»</h3>
    <ul>
      <li>نقلب الورق اللي نزل.</li>
      <li>إذا فيه ولو ورقة وحدة غلط: الكذّاب ياخذ الكومة كلها.</li>
      <li>إذا طلع صادق: اللي صاح ياخذ الكومة كلها.</li>
    </ul>
    <p>إذا نزّلت آخر ورقك ومحد صادك، فزت.</p>
    <p class="pt-src">هذي نفس فكرة اللعبة العالمية المعروفة بأسماء مثل «Cheat» و«I Doubt It».</p>`;

  window.Party.game({
    id: 'kadhab', goal: 'خلّص ورقك… بالصدق أو بالكذب',
    title: 'كذّاب',
    tagline: 'نزّل ورقك مقلوب وقل وش هو. صادق ولا تكذب؟',
    icon: 'kadhab',
    Game: Kadhab,
    rules: RULES,
    render,
    botDelay: [1000, 3000],
  });
})();
