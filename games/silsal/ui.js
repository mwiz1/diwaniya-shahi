/* السلسال — الشاشة */
(function () {
  'use strict';
  const { Silsal, SETTINGS } = window.SilsalGame;
  const COLORS = ['#1E0A0B', '#B3261E', '#E8892A', '#F2C230', '#3E8E5E', '#2F6B9A', '#7A4A2A', '#9B5FB8', '#F08FB0', '#8A8A8A', '#FFFFFF', '#FFF8EC'];
  const WIDTHS = [4, 9, 18, 34];

  function paint(cv, ink) {
    const g = cv.getContext('2d');
    g.fillStyle = '#FFF8EC';
    g.fillRect(0, 0, 1000, 750);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of ink || []) {
      const p = s.p; if (!p || p.length < 2) continue;
      g.strokeStyle = COLORS[s.c] || COLORS[0];
      g.lineWidth = WIDTHS[s.w] || 9;
      g.beginPath(); g.moveTo(p[0], p[1] * 0.75);
      if (p.length === 2) g.lineTo(p[0] + 0.5, p[1] * 0.75);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1] * 0.75);
      g.stroke();
    }
  }
  const view = (c, ink) => { const cv = c.h('canvas', { class: 'sl-canvas', width: '1000', height: '750' }); paint(cv, ink); return c.h('div', { class: 'sl-board' }, cv); };

  // اللي قاعد يشتغل عليه الحين: إذا خلص الوقت نسلّمه لحاله عشان ما يضيع
  const W = { key: null, get: null, sent: false, editing: false };
  setInterval(() => {
    const P = window.Party && window.Party.state;
    if (!P || !P.view || P.view.phase !== 'work' || !W.get || W.sent) return;
    const left = P.deadline - Date.now();
    if (left > 0 && left < 1600) {
      const m = W.get();
      if (m && W.act) { W.sent = true; W.act(m); }
    }
  }, 250);

  // لوح الرسم المحلي: نرسل الرسمة كاملة لما يضغط «سلّم»
  function pad(c, key) {
    return c.keep(key, () => {
      const st = { ink: [], color: 0, width: 1 };
      const cv = c.h('canvas', { class: 'sl-canvas', width: '1000', height: '750', 'aria-label': 'لوح الرسم' });
      paint(cv, []);
      let cur = null;
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)]; };
      cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); cur = { c: st.color, w: st.width, p: pos(e) }; st.ink.push(cur); paint(cv, st.ink); });
      cv.addEventListener('pointermove', (e) => {
        if (!cur) return;
        const [x, y] = pos(e); const n = cur.p.length;
        if (Math.abs(cur.p[n - 2] - x) + Math.abs(cur.p[n - 1] - y) < 4) return;
        cur.p.push(x, y);
        const g = cv.getContext('2d'); g.strokeStyle = COLORS[cur.c]; g.lineWidth = WIDTHS[cur.w]; g.lineCap = 'round';
        g.beginPath(); g.moveTo(cur.p[n - 2], cur.p[n - 1] * 0.75); g.lineTo(x, y * 0.75); g.stroke();
      });
      const end = () => { cur = null; };
      W.drawGet = () => ({ op: 'ink', ink: st.ink });
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      const tools = c.h('div', { class: 'rs-tools' },
        c.h('div', { class: 'rs-colors' }, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => c.h('button', { type: 'button', class: 'rs-col' + (i === 0 ? ' on' : ''), style: `--c:${COLORS[i]}`, 'aria-label': 'لون', onclick: (e) => { st.color = i; tools.querySelectorAll('.rs-col, .rs-erase').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }))),
        c.h('div', { class: 'rs-widths' }, WIDTHS.map((w, i) => c.h('button', { type: 'button', class: 'rs-w' + (i === 1 ? ' on' : ''), style: `--s:${Math.max(4, w / 2)}px`, 'aria-label': 'سماكة', onclick: (e) => { st.width = i; tools.querySelectorAll('.rs-w').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }))),
        c.h('button', { type: 'button', class: 'rs-erase', 'aria-label': 'ممحاة', onclick: (e) => { st.color = 11; tools.querySelectorAll('.rs-col').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, '🧽'),
        c.h('button', { type: 'button', class: 'rs-act', onclick: () => { st.ink.pop(); paint(cv, st.ink); } }, '↶ تراجع'),
        c.h('button', { type: 'button', class: 'rs-act', onclick: () => { st.ink = []; paint(cv, st.ink); } }, '🗑 امسح'));
      return c.h('div', { class: 'sl-pad' }, c.h('div', { class: 'sl-board can' }, cv), tools,
        c.h('button', { class: 'btn btn-tea pt-wide', type: 'button', onclick: () => { if (!st.ink.length && !confirm('تسلّم رسمة فاضية؟')) return; c.sfx('pop'); W.editing = false; c.act({ op: 'ink', ink: st.ink }); } }, 'تم ✓'));
    });
  }

  function textForm(c, key, ph) {
    return c.keep(key, () => {
      const inp = c.h('input', { maxlength: '60', placeholder: ph, autocomplete: 'off' });
      const f = c.h('form', { class: 'pt-input-row sl-form' }, inp, c.h('button', { class: 'btn btn-tea', type: 'submit' }, 'سلّم'));
      f.addEventListener('submit', (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) { c.sfx('pop'); W.editing = false; c.act({ op: 'text', text: t }); } });
      setTimeout(() => inp.focus({ preventScroll: true }), 60);
      W.textGet = () => { const t = inp.value.trim(); return t ? { op: 'text', text: t } : null; };
      return f;
    });
  }

  function progress(v, c) {
    return c.h('div', { class: 'pt-strip' }, v.order.map((id) => c.h('div', { class: 'pt-mini' + (v.done && v.done.includes(id) ? ' done' : '') }, c.faceOf(id, c.name(id)), c.h('span', { class: 'nm', text: c.name(id) }))));
  }

  function render(v, c, prev) {
    if (v.phase === 'album' || v.phase === 'over') return renderAlbum(v, c, prev);
    W.act = c.act;
    if (!prev || prev.step !== v.step) { W.sent = false; W.editing = false; W.drawGet = W.textGet = null; c.drop('sl-'); if (prev && prev.phase === 'work') c.intro(v.type === 'draw' ? 'الجملة وصلتك، ارسمها' : 'وصلتك رسمة، وش هي؟', v.type === 'draw' ? 'ارسم! ✏️' : 'وصّفها! 💬'); }
    const head = c.h('p', { class: 'pt-kicker', text: `الخطوة ${c.ar(v.step + 1)} من ${c.ar(v.n)}` });
    let body;
    if (v.mine === undefined) body = [c.h('p', { class: 'pt-big', text: 'تتفرج هالجولة 👀' })];
    else if (v.mine && !W.editing) body = [c.h('p', { class: 'pt-big', text: 'سلّمت ✓' }), c.h('p', { class: 'sl-status' }, 'ننتظر الباقين… ', c.timer()),
      c.h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { W.editing = true; W.sent = false; render(v, c, v); } }, 'أبي أعدّل ✏️')];
    else if (v.type === 'write') body = [
      c.h('p', { class: 'pt-big', text: 'اكتب جملة غريبة' }),
      c.h('p', { class: 'sl-status' }, 'اللي بعدك بيرسمها. خلها ممتعة: «قطو يسوق دباب في الثمامة» ', c.timer()),
      textForm(c, 'sl-w-' + v.step, 'جملتك'),
    ];
    else if (v.type === 'draw') body = [
      c.h('div', { class: 'sl-prompt' }, c.h('small', { text: 'ارسم هذي:' }), c.h('b', { text: v.prev.text })),
      c.h('p', { class: 'sl-status' }, 'بدون كتابة! ', c.timer()),
      pad(c, 'sl-d-' + v.step),
    ];
    else body = [
      c.h('p', { class: 'sl-status' }, 'وش هذي الرسمة؟ وصفها بجملة ', c.timer()),
      view(c, v.prev.ink),
      textForm(c, 'sl-t-' + v.step, 'وش تشوف؟'),
    ];
    W.get = v.mine && !W.editing ? null : () => (v.type === 'draw' ? (W.drawGet ? W.drawGet() : null) : (W.textGet ? W.textGet() : null));
    c.stage.replaceChildren(c.h('div', { class: 'sl' }, head, ...body, progress(v, c)));
  }

  function renderAlbum(v, c, prev) {
    if (!prev || prev.albumStep !== v.albumStep || prev.albumChain !== v.albumChain) c.sfx(v.items.length % 2 ? 'pop' : 'flip');
    if (prev && prev.phase === 'work') c.intro('خلّصنا! نفتح السلاسل', 'الألبوم 📖');
    const isHost = c.isHost;
    const over = v.phase === 'over';
    const items = v.items.map((it, i) => c.h('div', { class: 'sl-item' + (i === v.items.length - 1 && !over ? ' fresh' : '') },
      c.h('span', { class: 'sl-by' }, c.faceOf(it.by, c.name(it.by), 'sl-f'), c.name(it.by), i === 0 ? ' كتب:' : it.ink ? ' رسم:' : ' وصفها:'),
      it.ink ? view(c, it.ink) : c.h('p', { class: 'sl-text', text: it.text })));
    c.stage.replaceChildren(c.h('div', { class: 'sl sl-album' },
      c.h('h2', { class: 'pt-big', text: `سلسال ${c.name(v.owner)}` }),
      c.h('p', { class: 'pt-kicker', text: `السلسال ${c.ar(Math.min(v.albumChain, v.n - 1) + 1)} من ${c.ar(v.n)}` }),
      ...items,
      over ? c.again() : isHost ? c.h('button', { class: 'btn btn-tea pt-wide sl-next', type: 'button', onclick: () => c.act({ op: 'next' }) }, v.albumStep < v.n - 1 ? 'اللي بعده ⬇' : 'السلسال الجاي') : c.h('p', { class: 'pt-note', text: 'صاحب الغرفة يقلّب…' })));
    const last = c.stage.querySelector('.sl-item.fresh');
    if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const RULES = `
    <h3>الفكرة</h3>
    <p>مثل لعبة «الهاتف الخربان»، بس بالرسم 😂</p>
    <h3>اللعب</h3>
    <ol>
      <li>كل واحد يكتب جملة غريبة.</li>
      <li>الجملة تروح للي بعده، ويرسمها (بدون كتابة).</li>
      <li>الرسمة تروح للي بعده، ويوصفها بجملة بدون ما يشوف الجملة الأصلية.</li>
      <li>وهكذا، رسم ثم وصف، لين كل سلسال يلف على الكل.</li>
      <li>آخر شي صاحب الغرفة يفتح السلاسل وحدة وحدة، وتشوفون كيف تغيّرت الجملة.</li>
    </ol>
    <p>ما فيها نقاط. هي للضحك 😄</p>
    <p class="pt-src">مستوحاة من ألعاب «الرسم والوصف» المعروفة مثل «Telestrations».</p>`;

  window.Party.game({ id: 'silsal', goal: 'اكتب جملة غريبة', title: 'السلسال', tagline: 'جملة تصير رسمة، والرسمة تصير جملة… وآخر شي تضحكون.', icon: 'silsal', Game: Silsal, settings: SETTINGS, rules: RULES, render, tickSound: false });
})();
