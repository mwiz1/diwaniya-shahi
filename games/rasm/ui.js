/* ارسم وخمّن — الشاشة واللوح */
(function () {
  'use strict';
  const { Rasm, SETTINGS } = window.RasmGame;
  const COLORS = ['#1E0A0B', '#B3261E', '#E8892A', '#F2C230', '#3E8E5E', '#2F6B9A', '#7A4A2A', '#9B5FB8', '#F08FB0', '#8A8A8A', '#FFFFFF', '#FFF8EC'];
  const PALETTE = [0, 1, 2, 3, 4, 5, 6, 7];
  const WIDTHS = [4, 9, 18, 34];
  const BG = '#FFF8EC';

  // حالة اللوح عند هذا الجهاز
  const B = { turn: null, chunks: [], maxQ: -1, canvas: null, ctx: null, color: 0, width: 1, erase: false, q: 0, strokes: [], seenClose: 0 };

  function drawChunk(g, ch) {
    const p = ch.p;
    if (!p || p.length < 2) return;
    g.strokeStyle = COLORS[ch.c] || COLORS[0];
    g.lineWidth = WIDTHS[ch.w] || 9;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(p[0], p[1] * 0.75);
    if (p.length === 2) g.lineTo(p[0] + 0.1, p[1] * 0.75);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1] * 0.75);
    g.stroke();
  }
  function redraw() {
    if (!B.ctx) return;
    const g = B.ctx;
    // نطبّق المسح والتراجع بالترتيب
    let list = [];
    for (const ch of B.chunks) {
      if (ch.t === 'clear') list = [];
      else if (ch.t === 'undo') list = list.filter((x) => x.k !== ch.k);
      else list.push(ch);
    }
    g.fillStyle = BG;
    g.fillRect(0, 0, 1000, 750);
    for (const ch of list) drawChunk(g, ch);
    // الخط اللي للحين يرسمه (ما انرسل) لازم يبقى ظاهر
    const live = B.live && B.live();
    if (live) drawChunk(g, live);
  }
  function addChunk(ch, draw) {
    if (B.chunks.some((x) => x.q === ch.q)) return;
    B.chunks.push(ch);
    if (ch.q > B.maxQ) B.maxQ = ch.q;
    if (draw && ch.t === 'l' && B.ctx) drawChunk(B.ctx, ch);
    else if (draw) redraw();
  }
  // الحالة الكاملة من صاحب الغرفة + اللي وصلنا وهو للحين ما دخل فيها
  function mergeView(ink) {
    const serverQ = new Set(ink.map((x) => x.q));
    const maxServer = ink.reduce((a, x) => Math.max(a, x.q), -1);
    const extra = B.chunks.filter((x) => !serverQ.has(x.q) && x.q > maxServer);
    B.chunks = ink.concat(extra);
    B.maxQ = B.chunks.reduce((a, x) => Math.max(a, x.q), -1);
    redraw();
  }

  function board(v, c, canDraw) {
    const key = 'board-' + v.turnN;
    const wrap = c.keep(key, () => {
      B.chunks = []; B.maxQ = -1; B.q = 0; B.strokes = [];
      const cv = c.h('canvas', { class: 'rs-canvas', width: '1000', height: '750', 'aria-label': 'لوح الرسم' });
      B.canvas = cv;
      B.ctx = cv.getContext('2d');
      const box = c.h('div', { class: 'rs-board' }, cv);
      let cur = null, buf = [], timer = null;
      B.live = () => (cur && buf.length >= 4 ? { c: cur.c, w: cur.w, p: buf } : null);
      const pos = (e) => {
        const r = cv.getBoundingClientRect();
        return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)];
      };
      const flush = () => {
        if (!cur || buf.length < 2) return;
        const ch = { t: 'l', k: cur.k, q: B.maxQ + 1, c: cur.c, w: cur.w, p: buf.slice() };
        addChunk(ch, true);
        c.sendInk(ch);
        buf = buf.slice(-2);
      };
      cv.addEventListener('pointerdown', (e) => {
        if (!box.classList.contains('can')) return;
        e.preventDefault();
        cv.setPointerCapture(e.pointerId);
        cur = { k: (Date.now() % 1e7) + Math.floor(Math.random() * 1000), c: B.erase ? 11 : B.color, w: B.width };
        B.strokes.push(cur.k);
        buf = pos(e);
        clearInterval(timer);
        timer = setInterval(flush, 70);
      });
      cv.addEventListener('pointermove', (e) => {
        if (!cur) return;
        const [x, y] = pos(e);
        const n = buf.length;
        if (n >= 2 && Math.abs(buf[n - 2] - x) + Math.abs(buf[n - 1] - y) < 4) return;
        buf.push(x, y);
        // نرسم على طول عند الرسام عشان يحس إنها سلسة
        if (n >= 2) { const g = B.ctx; g.strokeStyle = COLORS[cur.c]; g.lineWidth = WIDTHS[cur.w]; g.lineCap = 'round'; g.beginPath(); g.moveTo(buf[n - 2], buf[n - 1] * 0.75); g.lineTo(x, y * 0.75); g.stroke(); }
        if (buf.length > 120) flush();
      });
      const end = () => { if (!cur) return; if (buf.length === 2) buf.push(buf[0] + 1, buf[1]); flush(); cur = null; buf = []; clearInterval(timer); };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      return box;
    });
    wrap.classList.toggle('can', canDraw);
    mergeView(v.ink || []);
    return wrap;
  }

  function tools(c) {
    const send = (s) => { s.q = B.maxQ + 1; addChunk(s, true); c.sendInk(s); };
    const box = c.h('div', { class: 'rs-tools' },
      c.h('div', { class: 'rs-colors' }, PALETTE.map((i) => c.h('button', {
        type: 'button', class: 'rs-col' + (!B.erase && B.color === i ? ' on' : ''), style: `--c:${COLORS[i]}`, 'aria-label': 'لون',
        onclick: (e) => { B.color = i; B.erase = false; box.querySelectorAll('.rs-col, .rs-erase').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); },
      }))),
      c.h('div', { class: 'rs-widths' }, WIDTHS.map((w, i) => c.h('button', {
        type: 'button', class: 'rs-w' + (B.width === i ? ' on' : ''), style: `--s:${Math.max(4, w / 2)}px`, 'aria-label': 'سماكة',
        onclick: (e) => { B.width = i; box.querySelectorAll('.rs-w').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); },
      })),
      c.h('button', { type: 'button', class: 'rs-erase' + (B.erase ? ' on' : ''), 'aria-label': 'ممحاة', onclick: (e) => { B.erase = true; box.querySelectorAll('.rs-col').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, '🧽'),
      c.h('button', { type: 'button', class: 'rs-act', onclick: () => { const k = B.strokes.pop(); if (k != null) send({ t: 'undo', k }); } }, '↶ تراجع'),
      c.h('button', { type: 'button', class: 'rs-act', onclick: () => { B.strokes = []; send({ t: 'clear' }); } }, '🗑 امسح')));
    return box;
  }

  function guessBox(v, c) {
    return c.keep('guess-' + v.turnN, () => {
      const inp = c.h('input', { maxlength: '30', placeholder: 'وش ترسم؟ اكتب تخمينك', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'تخمينك' });
      const f = c.h('form', { class: 'pt-input-row rs-guess' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, 'خمّن'));
      f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; c.act({ op: 'guess', text: t }); inp.value = ''; inp.focus({ preventScroll: true }); });
      return f;
    });
  }

  function chat(v, c) {
    return c.h('ul', { class: 'rs-chat' },
      v.order.map((id) => c.h('li', { class: 'ok' }, c.h('b', { text: c.name(id) }), ' عرفها ✓')),
      v.chat.slice().reverse().slice(0, 8).map((x) => c.h('li', { class: x.close ? 'close' : '' }, c.h('b', { text: c.name(x.by) + ': ' }), x.text, x.close ? c.h('span', { class: 'rs-close', text: ' قريب!' }) : null)));
  }

  function players(v, c) {
    return c.h('div', { class: 'pt-strip rs-players' }, v.players.filter((p) => !p.waiting).map((p) => c.h('div', {
      class: 'pt-mini' + (p.id === v.drawer ? ' turn' : '') + (v.guessed[p.id] ? ' done' : ''),
    }, c.faceOf(p.id, p.name), c.h('span', { class: 'nm', text: (p.id === v.drawer ? '✏️ ' : '') + p.name }), c.h('span', { class: 'sc', text: c.ar(p.score) }))));
  }

  function render(v, c, prev) {
    if (v.phase === 'over') return renderOver(v, c, prev);
    const me = v.me;
    const drawing = v.drawer === me;
    if (!prev || prev.turnN !== v.turnN) { c.drop('board-'); c.drop('guess-'); if (prev && prev.phase !== 'lobby') c.intro('دور الرسم', drawing ? 'أنت ترسم ✏️' : c.name(v.drawer)); }
    if (v.closeHint && v.closeHint !== B.seenClose) { B.seenClose = v.closeHint; c.toast('قريب! 🔥 قربت مرة', 'gold'); }
    if (prev && prev.order && v.order.length > prev.order.length) c.sfx(v.order[v.order.length - 1] === me ? 'right' : 'coin');
    if (v.phase === 'reveal' && (!prev || prev.phase !== 'reveal')) c.sfx('reveal');
    if (drawing && v.phase === 'pick' && (!prev || prev.phase !== 'pick' || prev.turnN !== v.turnN)) { c.sfx('pop'); c.buzz(30); }

    const head = c.h('p', { class: 'pt-kicker', text: `الدور ${c.ar(v.turnN)} من ${c.ar(v.turns)}` });
    let top, main, bottom;
    if (v.phase === 'pick') {
      top = c.h('p', { class: 'rs-status' }, drawing ? 'اختر كلمة ترسمها ' : `${c.name(v.drawer)} يختار كلمة… `, c.timer());
      main = drawing
        ? c.h('div', { class: 'rs-choices' }, v.choices.map((w) => c.h('button', { class: 'btn btn-tea', type: 'button', onclick: () => { c.sfx('tap'); c.act({ op: 'pick', word: w }); } }, w)))
        : c.h('div', { class: 'rs-wait' }, c.faceOf(v.drawer, c.name(v.drawer), 'rs-bigface'), c.h('p', { class: 'pt-big', text: '✏️' }));
    } else {
      const reveal = v.phase === 'reveal';
      top = reveal
        ? c.h('p', { class: 'rs-word-reveal' }, 'الكلمة: ', c.h('b', { text: v.word }))
        : drawing ? c.h('p', { class: 'rs-status' }, 'ارسم: ', c.h('b', { class: 'rs-myword', text: v.word }), ' ', c.timer())
        : v.word ? c.h('p', { class: 'rs-status' }, 'عرفتها: ', c.h('b', { text: v.word }), ' ✓ ', c.timer())
        : c.h('p', { class: 'rs-status' }, c.h('span', { class: 'rs-hint', text: v.hint }), c.h('small', { text: ` (${c.ar(v.letters)} حروف) ` }), c.timer());
      main = board(v, c, drawing && !reveal);
      bottom = c.h('div', { class: 'rs-under' },
        drawing && !reveal ? tools(c) : null,
        !drawing && !v.word && !reveal ? guessBox(v, c) : null,
        chat(v, c));
    }
    c.stage.replaceChildren(c.h('div', { class: 'rs' + (drawing ? ' drawing' : '') }, head, top, main, bottom, players(v, c)));
  }

  function renderOver(v, c, prev) {
    const ps = v.players.filter((p) => !p.waiting).sort((a, b) => b.score - a.score);
    if (!prev || prev.phase !== 'over') c.sfx(ps[0] && ps[0].id === v.me ? 'win' : 'reveal');
    c.stage.replaceChildren(c.h('div', { class: 'rs rs-over' },
      c.h('h2', { class: 'pt-big', text: ps[0] ? `${ps[0].name} فنّان الليلة! 🎨` : 'خلصت' }),
      c.board(), c.again()));
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>بالدور واحد يرسم كلمة بإصبعه (أو بالماوس)، والباقين يخمّنون وش يرسم.</p>
    <h3>اللعب</h3>
    <ol>
      <li>الرسام يختار كلمة من ثلاث.</li>
      <li>يرسمها بدون كتابة حروف أو أرقام.</li>
      <li>الباقين يكتبون تخميناتهم. إذا قربت من الكلمة يطلع لك «قريب!».</li>
      <li>بعد نص الوقت يبان أول حرف من الكلمة.</li>
      <li>أول ما أحد يعرفها، الوقت الباقي يصير ٣٠ ثانية بالكثير.</li>
    </ol>
    <h3>النقاط</h3>
    <ul>
      <li>اللي يعرف ياخذ <b>١٠ نقاط</b>، وفوقها لين ١٠ على السرعة.</li>
      <li>الرسام ياخذ <b>٤ نقاط</b> على كل واحد عرف.</li>
    </ul>
    <p>البوتات تخمّن بس، وما ترسم 🤖.</p>
    <p class="pt-src">نفس فكرة ألعاب «ارسم وخمّن» المعروفة مثل «Pictionary».</p>`;

  window.Party.game({
    id: 'rasm', goal: 'واحد يرسم والباقين يخمّنون',
    title: 'ارسم وخمّن',
    tagline: 'واحد يرسم والباقين يخمّنون. أسرع واحد ياخذ أكثر.',
    icon: 'rasm',
    Game: Rasm,
    settings: SETTINGS,
    rules: RULES,
    render,
    tickSound: false,
    onInk: (g, pid, s) => g.addInk(pid, s),
    drawInk: (s) => addChunk(s, true),
  });
})();
