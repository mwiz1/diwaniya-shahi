/* الإطار المشترك لواجهة الألعاب: الصفحة الأولى، والاتصال، وغرفة الانتظار، والبوتات، والأصوات.
   كل لعبة تنادي Party.game({...}) وتعطيه قوانينها وطريقة رسمها. */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (k === 'style') e.style.cssText = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const k of kids.flat()) {
      if (k == null || k === false) continue;
      e.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return e;
  }
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);
  const rid = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  const SIX_HOURS = 6 * 3600 * 1000;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  let G; // تعريف اللعبة
  let KEYS;
  const store = {
    area: (k) => (k === KEYS.session || k === KEYS.host ? sessionStorage : localStorage),
    get(k) { try { return JSON.parse(this.area(k).getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { this.area(k).setItem(k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { this.area(k).removeItem(k); } catch (_) {} },
  };

  const S = { mode: null, game: null, net: null, conns: new Map(), me: null, code: null, sess: null, view: null, prev: null, faces: {}, deadline: 0, total: 0, seenFeed: 0, keep: new Map(), botTimers: new Map() };

  /* ---------- الأصوات ---------- */
  let actx, noiseBuf;
  const muted = () => !!store.get('diwaniya.mute');
  function audio() {
    if (muted()) return null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (_) { return null; }
    if (!noiseBuf) {
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return actx;
  }
  function tone(f, at, dur, { type = 'sine', vol = 0.15, to } = {}) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + at;
    const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(at, dur, { f = 1200, to, q = 1, type = 'bandpass', vol = 0.2 } = {}) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + at;
    const s = a.createBufferSource(); s.buffer = noiseBuf;
    const fl = a.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(a.destination); s.start(t); s.stop(t + dur + 0.05);
  }
  const SFX = {
    tap() { tone(660, 0, 0.08, { type: 'triangle', vol: 0.1 }); },
    tick() { tone(1500, 0, 0.04, { type: 'square', vol: 0.03 }); },
    card() { hiss(0, 0.09, { f: 2600, q: 0.8, vol: 0.25 }); },
    flip() { hiss(0, 0.06, { f: 3200, vol: 0.2 }); tone(900, 0.03, 0.08, { type: 'triangle', vol: 0.06 }); },
    shuffle() { for (let i = 0; i < 9; i++) hiss(i * 0.045, 0.05, { f: 2400 + Math.random() * 900, vol: 0.16 }); },
    right() { tone(784, 0, 0.14, { type: 'triangle', vol: 0.16 }); tone(1175, 0.1, 0.28, { type: 'triangle', vol: 0.14 }); },
    wrong() { tone(220, 0, 0.32, { type: 'sawtooth', vol: 0.06, to: 150 }); },
    bell() { tone(1318, 0, 1.1, { vol: 0.12 }); tone(2637, 0, 0.6, { vol: 0.04 }); },
    coin() { for (let i = 0; i < 3; i++) tone(2600 + Math.random() * 700, i * 0.07, 0.2, { vol: 0.06 }); },
    pop() { tone(420, 0, 0.09, { vol: 0.14, to: 900 }); },
    whoosh() { hiss(0, 0.35, { f: 400, to: 2400, q: 0.7, vol: 0.18 }); },
    drum() { tone(110, 0, 0.3, { vol: 0.35, to: 50 }); hiss(0, 0.08, { type: 'lowpass', f: 600, vol: 0.2 }); },
    reveal() { tone(392, 0, 0.18, { type: 'triangle', vol: 0.12 }); tone(523, 0.12, 0.18, { type: 'triangle', vol: 0.12 }); tone(659, 0.24, 0.4, { type: 'triangle', vol: 0.14 }); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 3 ? 0.7 : 0.2, { type: 'triangle', vol: 0.15 })); hiss(0.4, 0.6, { type: 'highpass', f: 5000, vol: 0.05 }); },
    lose() { [392, 349, 311, 262].forEach((f, i) => tone(f, i * 0.18, 0.3, { type: 'triangle', vol: 0.1 })); },
    night() { tone(196, 0, 1.6, { vol: 0.1 }); tone(233, 0.4, 1.4, { vol: 0.07 }); hiss(0, 1.5, { type: 'lowpass', f: 300, vol: 0.06 }); },
    day() { [523, 659, 784].forEach((f, i) => tone(f, i * 0.1, 0.5, { vol: 0.09 })); },
  };
  function sfx(name) { try { (G.sounds && G.sounds[name] ? G.sounds[name] : SFX[name] || (() => {}))({ tone, hiss }); } catch (_) {} }
  function buzz(p) { try { if (navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate) navigator.vibrate(p); } catch (_) {} }

  /* ---------- الشاشات والرسائل ---------- */
  function show(id) {
    document.querySelectorAll('.pt-screen').forEach((s) => { s.hidden = s.id !== 'screen-' + id; });
    document.body.dataset.screen = id;
  }
  let toastTimer, toastQ = [];
  function toast(msg, kind) {
    toastQ.push({ msg, kind });
    if (toastQ.length === 1) nextToast();
  }
  function nextToast() {
    const t = $('#pt-toast');
    const it = toastQ[0];
    if (!it) { t.classList.remove('on'); return; }
    t.textContent = it.msg;
    t.dataset.kind = it.kind || '';
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastQ.shift(); t.classList.remove('on'); setTimeout(nextToast, 220); }, toastQ.length > 2 ? 1400 : 2600);
  }
  function banner(msg) { const b = $('#pt-banner'); b.hidden = !msg; b.textContent = msg || ''; }

  function openSheet(title, body, opts = {}) {
    const sh = $('#pt-sheet');
    $('#pt-sheet-title').textContent = title || '';
    $('#pt-sheet-body').replaceChildren(body);
    sh.dataset.dismiss = opts.dismissable === false ? '' : '1';
    sh.hidden = false;
    const f = sh.querySelector('input, button:not([data-x])');
    if (f && opts.focus !== false) f.focus({ preventScroll: true });
  }
  function closeSheet() { $('#pt-sheet').hidden = true; }

  function goHome(msg) {
    if (S.net) S.net.destroy();
    clearInterval(S.ticker);
    for (const t of S.botTimers.values()) clearTimeout(t);
    S.botTimers.clear();
    Object.assign(S, { net: null, mode: null, view: null, prev: null, game: null, seenFeed: 0 });
    S.conns.clear(); S.keep.clear();
    closeSheet(); banner(null);
    $('#pt-room').hidden = true;
    $('.pt-leave').hidden = true;
    $('#pt-emote').hidden = true;
    show('home');
    $('#home-msg').textContent = msg || '';
    history.replaceState(null, '', location.pathname);
  }

  async function keepAwake() {
    try { if ('wakeLock' in navigator && !S.wake) { S.wake = await navigator.wakeLock.request('screen'); S.wake.addEventListener('release', () => { S.wake = null; }); } } catch (_) {}
  }

  /* ---------- لحظات سينمائية مشتركة ---------- */
  let introTimer, introQ = [];
  // مقدمة مثل الأفلام: شريطين أسود من فوق وتحت، والعنوان في النص
  function intro(kicker, title) {
    const el = $('#pt-intro');
    if (el.classList.contains('on')) { introQ.push([kicker, title]); return; }
    el.querySelector('.pt-intro-k').textContent = kicker || '';
    el.querySelector('.pt-intro-t').textContent = title || '';
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    sfx('whoosh');
    clearTimeout(introTimer);
    introTimer = setTimeout(() => { el.classList.remove('on'); const n = introQ.shift(); if (n) setTimeout(() => intro(n[0], n[1]), 150); }, REDUCED ? 900 : 2300);
  }
  function confetti(items) {
    if (REDUCED) return;
    const box = h('div', { class: 'pt-confetti', 'aria-hidden': 'true' });
    const L = items || ['✨', '🎉', '⭐', '🫖', '🌟'];
    for (let i = 0; i < 40; i++) {
      box.append(h('span', { text: L[Math.floor(Math.random() * L.length)], style: `--x:${(Math.random() * 100).toFixed(1)}vw;--t:${(2.2 + Math.random() * 2).toFixed(2)}s;--d:${(Math.random() * 0.9).toFixed(2)}s;--r:${Math.round(Math.random() * 720 - 360)}deg` }));
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 5500);
  }
  // تفاعلات سريعة تطير على الشاشة عند الكل
  const EMOTES = ['😂', '🔥', '😱', '🤔', '👏', '🤥', '☕'];
  function showEmote(pid, e) {
    if (!EMOTES.includes(e)) return;
    const p = S.view && S.view.players.find((x) => x.id === pid);
    const el = h('div', { class: 'pt-emote-fly', style: `--x:${(10 + Math.random() * 80).toFixed(0)}vw` }, h('span', { class: 'e', text: e }), h('small', { text: p ? p.name : '' }));
    document.body.append(el);
    setTimeout(() => el.remove(), 2600);
  }
  function sendEmote(e) {
    if (Date.now() - (S.lastEmote || 0) < 900) return;
    S.lastEmote = Date.now();
    if (S.mode === 'host') { broadcast({ t: 'emote', pid: S.me, e }); showEmote(S.me, e); }
    else if (S.net) S.net.send({ t: 'emote', e });
  }

  /* ---------- الصور ---------- */
  const botFace = (pid) => { let x = 0; for (const c of String(pid)) x = (x * 31 + c.charCodeAt(0)) >>> 0; const L = window.Faces.PRESETS; return 'p:' + L[x % L.length].id; };
  const faceOf = (pid, name, cls) => window.Faces.el(S.faces[pid] || (String(pid).startsWith('bot_') ? botFace(pid) : null), name, cls);

  /* ---------- صاحب الغرفة ---------- */
  function netReady(then) {
    if (typeof window.Peer === 'function') return true;
    show('connecting');
    $('#connecting-text').textContent = 'نجهّز الاتصال…';
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (typeof window.Peer === 'function') { clearInterval(iv); then(); }
      else if (Date.now() - t0 > 15000) { clearInterval(iv); goHome('ما قدرنا نشغّل الاتصال. حدّث الصفحة، وإذا تكرر جرّب شبكة ثانية.'); }
    }, 300);
    return false;
  }
  function slowHint(msg) {
    clearTimeout(S.slow);
    S.slow = setTimeout(() => { if (document.body.dataset.screen === 'connecting') $('#connecting-text').textContent = msg; }, 15000);
  }

  function startHost(sess, resume, offline) {
    if (!offline && !netReady(() => startHost(sess, resume))) return;
    S.mode = 'host'; S.sess = sess; S.me = sess.pid; S.code = sess.code;
    const g = new G.Game(() => hostSync());
    S.game = g;
    let restored = false;
    if (resume) {
      const saved = store.get(KEYS.host);
      if (saved && saved.code === sess.code && Date.now() - saved.at < SIX_HOURS) {
        try { g.restore(saved.game); restored = true; S.faces = saved.faces || {}; } catch (e) { console.warn(e); }
      }
    }
    if (!restored) g.addPlayer(sess.pid, sess.name, sess.token);
    g.setConnected(sess.pid, true);
    S.faces[sess.pid] = window.Faces.get();
    clearInterval(S.ticker);
    S.ticker = setInterval(() => { if (S.game) S.game.tick(); }, 250);
    if (offline) { S.ready = true; S.code = '—'; hostSync(); return; }
    show('connecting');
    $('#connecting-text').textContent = resume ? 'نرجّع غرفتك…' : 'نجهّز الغرفة…';
    S.ready = false;
    S.net = new window.PartyNet.HostNet({
      code: sess.code, resume,
      onReady(code) { sess.code = code; S.code = code; sess.at = Date.now(); store.set(KEYS.session, sess); S.ready = true; banner(null); hostSync(); },
      onMessage: hostMessage,
      onLeave: hostLeave,
      onError(t) {
        if (t === 'network') banner('فيه مشكلة في الإنترنت، نحاول نرجع…');
        else { store.del(KEYS.session); goHome('ما قدرنا نرجّع الغرفة. سوّ غرفة جديدة.'); }
      },
    });
    S.net.start();
    slowHint('الاتصال طوّل شوي… تأكد من الإنترنت، أو جرّب الواي فاي بدل بيانات الجوال، أو حدّث الصفحة.');
  }

  function hostMessage(conn, d) {
    if (!d || typeof d !== 'object') return;
    const g = S.game;
    if (d.t === 'hello') {
      const token = String(d.token || '').slice(0, 40);
      if (!token) return;
      let p = g.players.find((x) => x.token === token);
      if (!p) {
        try { p = g.addPlayer('p_' + rid(6), String(d.name || ''), token); }
        catch (e) { return S.net.send(conn, { t: 'err', msg: e.message, fatal: true }); }
      }
      for (const [c, pid] of S.conns) if (pid === p.id && c !== conn) { S.conns.delete(c); try { c.close(); } catch (_) {} }
      S.conns.set(conn, p.id);
      g.setConnected(p.id, true);
      S.net.send(conn, { t: 'welcome', pid: p.id, code: S.code });
      S.faces[p.id] = window.Faces.clean(d.face);
      broadcast({ t: 'faces', f: S.faces });
      hostSync();
    } else if (d.t === 'act') {
      const pid = S.conns.get(conn);
      if (!pid) return;
      const err = g.apply(pid, d.m);
      if (err) S.net.send(conn, { t: 'err', msg: err });
    } else if (d.t === 'emote') {
      const pid = S.conns.get(conn);
      if (pid && EMOTES.includes(d.e)) { broadcast({ t: 'emote', pid, e: d.e }); showEmote(pid, d.e); }
    } else if (d.t === 'ink') {
      // خطوط الرسم: تنتقل على طول للكل بدون ما تمر على حالة اللعبة كلها
      const pid = S.conns.get(conn);
      if (pid && G.onInk) { const ok = G.onInk(S.game, pid, d.s); if (ok) relayInk(d.s, conn); }
    }
  }
  function broadcast(msg, except) { for (const c of S.conns.keys()) if (c !== except) S.net.send(c, msg); }
  function relayInk(s, except) { broadcast({ t: 'ink', s }, except); if (G.drawInk) G.drawInk(s, true); }

  function hostLeave(conn) {
    const pid = S.conns.get(conn);
    S.conns.delete(conn);
    if (!pid || [...S.conns.values()].includes(pid)) return;
    S.game.setConnected(pid, false);
    hostSync();
  }

  function hostSync() {
    if (!S.game || !S.ready) return;
    const g = S.game;
    for (const [c, pid] of S.conns) S.net.send(c, { t: 'state', v: g.view(pid) });
    receiveView(g.view(S.me));
    store.set(KEYS.host, { code: S.code, at: Date.now(), game: g.snapshot(), faces: S.faces });
    scheduleBots();
  }

  /* ---------- البوتات (عند صاحب الغرفة بس) ---------- */
  const BOT_NAMES = ['سالم', 'نورة', 'فهد', 'ريم', 'خالد', 'هيا', 'بندر', 'لطيفة', 'مشعل', 'العنود', 'ناصر'];
  function addBot() {
    const g = S.game;
    if (!g) return;
    const used = new Set(g.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has('🤖 ' + n)) || 'بوت';
    try {
      const id = 'bot_' + rid(6);
      g.addPlayer(id, '🤖 ' + name, 'bot_' + rid(), true);
      S.faces[id] = window.Faces.randomPreset();
      broadcast({ t: 'faces', f: S.faces });
      g.changed();
    } catch (e) { toast(e.message); }
  }
  const SPEED = /[?&]fast=1/.test(location.search) ? 0.15 : 1;
  function scheduleBots() {
    const g = S.game;
    if (!g || g.phase === 'lobby') return;
    for (const p of g.players) {
      if (!p.bot || p.waiting || S.botTimers.has(p.id)) continue;
      let m;
      try { m = g.botMove(p.id); } catch (e) { console.warn(e); m = null; }
      if (!m) continue;
      const [a, b] = G.botDelay || [900, 2600];
      const delay = (m.delay != null ? m.delay : a + Math.random() * (b - a)) * SPEED;
      S.botTimers.set(p.id, setTimeout(() => {
        S.botTimers.delete(p.id);
        if (!S.game) return;
        let m2;
        try { m2 = S.game.botMove(p.id); } catch (_) { m2 = null; }
        if (m2) { delete m2.delay; const err = S.game.apply(p.id, m2); if (err) console.debug('bot', p.name, err, m2); }
        scheduleBots();
      }, delay));
    }
  }

  /* ---------- الضيف ---------- */
  function startClient(sess) {
    if (!netReady(() => startClient(sess))) return;
    S.mode = 'client'; S.sess = sess; S.code = sess.code; S.me = sess.pid || null;
    show('connecting');
    $('#connecting-text').textContent = `ندوّر على غرفة ${sess.code}…`;
    S.net = new window.PartyNet.ClientNet({
      code: sess.code,
      onOpen() { S.net.send({ t: 'hello', token: sess.token, name: sess.name, face: window.Faces.get() }); },
      onMessage: clientMessage,
      onClose() { if (S.view) banner('انقطع الاتصال… نرجّعك'); },
      onError(t) { if (t === 'notfound') { store.del(KEYS.session); goHome(`ما لقينا غرفة ${sess.code}. تأكد من الرقم، وإن صاحب الغرفة فاتح الصفحة.`); } },
    });
    S.net.start();
    slowHint('ندوّر على الغرفة… تأكد إن صاحب الغرفة فاتح الصفحة، وجرّب الواي فاي أو بيانات الجوال بدلها.');
  }
  function clientMessage(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'welcome') { S.me = d.pid; S.sess.pid = d.pid; S.sess.at = Date.now(); store.set(KEYS.session, S.sess); banner(null); }
    else if (d.t === 'state' && d.v) { banner(null); receiveView(d.v); }
    else if (d.t === 'err') { if (d.fatal) { store.del(KEYS.session); goHome(d.msg); } else toast(d.msg, 'bad'); }
    else if (d.t === 'faces' && d.f && typeof d.f === 'object') {
      S.faces = {};
      for (const [k, f] of Object.entries(d.f)) S.faces[k] = window.Faces.clean(f);
      if (S.view) receiveView(S.view, true);
    } else if (d.t === 'ink' && G.drawInk) G.drawInk(d.s, true);
    else if (d.t === 'emote') showEmote(d.pid, d.e);
  }

  function act(m) {
    if (S.mode === 'host') { const err = S.game.apply(S.me, m); if (err) toast(err, 'bad'); }
    else if (S.net) S.net.send({ t: 'act', m });
  }
  function sendInk(s) {
    if (S.mode === 'host') { if (G.onInk && G.onInk(S.game, S.me, s)) broadcast({ t: 'ink', s }); }
    else if (S.net) S.net.send({ t: 'ink', s });
  }

  function leave() {
    const isHost = S.mode === 'host' && S.code !== '—';
    if (!confirm(isHost ? 'إذا طلعت تنقفل الغرفة على الكل. متأكد؟' : 'تبي تطلع من الغرفة؟')) return;
    store.del(KEYS.session);
    if (S.mode === 'host') store.del(KEYS.host);
    goHome();
  }

  /* ---------- استلام الحالة ---------- */
  function receiveView(v, sameState) {
    const prev = sameState ? S.prev : S.view;
    if (!sameState) S.prev = S.view;
    S.view = v;
    S.deadline = Date.now() + (v.msLeft || 0);
    S.total = v.msTotal || 0;
    $('#pt-room').hidden = !S.code || S.code === '—';
    $('.pt-leave').hidden = false;
    $('#pt-room-code').textContent = S.code || '';
    // الأحداث الجديدة تطلع كرسائل قصيرة
    if (v.feed) {
      for (const f of v.feed) if (f.id > S.seenFeed) { if (S.seenFeed || f.id === 1) toast(f.text, f.kind); }
      S.seenFeed = v.feed.length ? v.feed[v.feed.length - 1].id : 0;
    }
    if (v.phase === 'lobby') {
      $('#pt-emote').hidden = true;
      show('wait');
      renderWait(v);
    } else {
      show('table');
      keepAwake();
      $('#pt-emote').hidden = false;
      const started = !prev || prev.phase === 'lobby';
      try { G.render(v, ctx(v), prev); } catch (e) { console.error(e); }
      if (started && !sameState) intro(G.goal || 'يلا نبدأ', G.title);
      if (v.phase === 'over' && prev && prev.phase !== 'over') setTimeout(() => confetti(G.confetti), 300);
    }
  }

  function ctx(v) {
    const me = v.players.find((p) => p.id === v.me);
    return {
      h, ar, act, sfx, buzz, toast, faceOf, pick, intro, confetti,
      me, isHost: v.me === v.hostId, mode: S.mode,
      stage: $('#stage'),
      name: (id) => { const p = v.players.find((x) => x.id === id); return p ? p.name : '؟'; },
      player: (id) => v.players.find((x) => x.id === id),
      // عنصر يبقى بين الرسمات (عشان الكتابة ما تنمسح)
      keep(key, make) { if (!S.keep.has(key)) S.keep.set(key, make()); return S.keep.get(key); },
      drop(prefix) { for (const k of [...S.keep.keys()]) if (k.startsWith(prefix)) S.keep.delete(k); },
      sheet: openSheet, closeSheet,
      sendInk,
      again() {
        return v.me === v.hostId
          ? h('button', { class: 'btn btn-tea', type: 'button', onclick: () => act({ op: 'again' }) }, 'العبوا مرة ثانية')
          : h('p', { class: 'pt-note', text: 'ننتظر صاحب الغرفة يبدأ جولة جديدة…' });
      },
      timer: () => h('span', { class: 'pt-secs', 'data-secs': '' }),
      board(list, opts = {}) { return scoreBoard(v, list, opts); },
    };
  }

  function scoreBoard(v, list, opts) {
    const ps = (list || v.players.filter((p) => !p.waiting)).slice().sort((a, b) => b.score - a.score);
    let rank = 0, last = null;
    return h('ol', { class: 'pt-board' + (opts.big ? ' big' : '') }, ps.map((p, i) => {
      if (p.score !== last) { rank = i + 1; last = p.score; }
      return h('li', { class: (rank === 1 ? 'first ' : '') + (p.id === v.me ? 'me' : '') },
        h('span', { class: 'pt-rank', text: ar(rank) }),
        faceOf(p.id, p.name, 'pt-bface'),
        h('span', { class: 'pt-bname', text: p.name }),
        h('span', { class: 'pt-bscore', text: ar(p.score) }));
    }));
  }

  /* ---------- غرفة الانتظار ---------- */
  function inviteLink() { return location.origin + location.pathname + '?room=' + S.code; }
  function renderWait(v) {
    const offline = S.code === '—';
    $('#wait-code').textContent = offline ? 'على جهاز واحد' : ar(S.code);
    $('#wait-code-box').classList.toggle('offline', offline);
    $('#wait-share').hidden = offline;
    $('#btn-wa').href = 'https://wa.me/?text=' + encodeURIComponent(`تعال العب ${G.title} في ديوانية شاهي ☕\nرقم الغرفة: ${S.code}\n${inviteLink()}`);
    $('#wait-count').textContent = `${ar(v.players.length)} من ${ar(v.max)}`;
    $('#wait-players').replaceChildren(...v.players.map((p, i) =>
      h('li', { class: 'pt-wp' + (p.id === v.me ? ' me' : '') + (p.connected ? '' : ' off'), style: `--i:${i}` },
        faceOf(p.id, p.name, 'pt-wface'),
        h('span', { class: 'pt-wname', text: p.name }),
        p.id === v.hostId && h('span', { class: 'pt-tag', text: 'صاحب الغرفة' }),
        !p.connected && h('span', { class: 'pt-tag off', text: 'منقطع' }),
        v.me === v.hostId && p.id !== v.hostId &&
          h('button', { class: 'pt-kick', type: 'button', 'aria-label': 'طلّع ' + p.name, onclick: () => act({ op: 'kick', target: p.id }) }, '✕'))));
    const isHost = v.me === v.hostId;
    const few = v.players.length < v.min;
    const btn = $('#btn-start');
    btn.hidden = !isHost;
    btn.disabled = few;
    btn.textContent = few ? `تحتاجون ${ar(v.min)} لاعبين على الأقل` : 'ابدأ اللعب';
    $('#btn-bot').hidden = !isHost || v.players.length >= v.max || G.noBots;
    $('#wait-note').textContent = isHost
      ? (few ? (G.noBots ? 'أرسل رابط الدعوة للشلة.' : 'أرسل رابط الدعوة للشلة، أو أضف لاعب تجريبي وجرّب لحالك.') : 'إذا اكتملت الشلة اضغط ابدأ.')
      : 'ننتظر صاحب الغرفة يبدأ…';
    // الإعدادات
    const box = $('#wait-settings');
    box.replaceChildren(...(G.settings || []).map((s) =>
      h('fieldset', { class: 'pt-set' + (isHost ? '' : ' ro') },
        h('legend', { text: s.label }),
        h('div', { class: 'pt-chips' }, s.options.map(([val, label]) =>
          h('button', {
            type: 'button', class: 'pt-chip' + (v.settings[s.key] === val ? ' on' : ''), disabled: !isHost,
            'aria-pressed': String(v.settings[s.key] === val),
            onclick: () => act({ op: 'settings', settings: { [s.key]: val } }),
          }, label))))));
    box.hidden = !(G.settings || []).length;
    closeSheet();
    S.keep.clear();
  }

  /* ---------- الوقت ---------- */
  function tickTimer() {
    const left = Math.max(0, S.deadline - Date.now());
    const bar = $('#pt-timer');
    const live = S.total > 0 && document.body.dataset.screen === 'table' && S.view && left > 0;
    bar.hidden = !live;
    if (live) {
      bar.style.setProperty('--p', (left / S.total).toFixed(4));
      bar.classList.toggle('low', left < 5000);
      const secs = Math.ceil(left / 1000);
      document.querySelectorAll('[data-secs]').forEach((e) => { e.textContent = ar(secs); });
      if (secs !== S.lastSec) { S.lastSec = secs; if (secs <= 5 && secs > 0 && G.tickSound !== false) sfx('tick'); }
    } else document.querySelectorAll('[data-secs]').forEach((e) => { e.textContent = ''; });
    requestAnimationFrame(tickTimer);
  }

  /* ---------- الهيكل ---------- */
  function shell() {
    const icon = G.icon ? `../../assets/art/icons/${G.icon}.webp` : '';
    document.body.classList.add('pt', 'pt-' + G.id);
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="pt-bg" aria-hidden="true"></div>
      <div id="pt-timer" class="pt-timer" hidden></div>
      <header class="pt-top">
        <a class="pt-back" href="../../#inside" aria-label="ارجع للديوانية">‹ الديوانية</a>
        <strong class="pt-title"></strong>
        <span class="pt-tools">
          <span id="pt-room" class="pt-room" hidden>غرفة <b id="pt-room-code"></b></span>
          <button id="pt-rules-btn" class="pt-ibtn" type="button" aria-label="القوانين">؟</button>
          <button id="pt-sound" class="pt-ibtn" type="button" aria-label="الصوت">🔊</button>
          <button class="pt-ibtn pt-leave" type="button" data-leave aria-label="اطلع من الغرفة" hidden>⎋</button>
        </span>
      </header>
      <div id="pt-banner" class="pt-banner" role="status" hidden></div>

      <main class="pt-main">
        <section id="screen-home" class="pt-screen pt-home">
          ${icon ? `<img class="pt-hicon" src="${icon}" alt="" onerror="this.remove()">` : ''}
          <h1 class="pt-htitle"></h1>
          <p class="pt-htag"></p>
          <div class="pt-you">
            <button id="home-face" class="pt-face-btn" type="button" aria-label="غيّر صورتك" aria-expanded="false"></button>
            <label class="visually-hidden" for="in-name">اسمك</label>
            <input id="in-name" maxlength="16" placeholder="اكتب اسمك" autocomplete="off">
          </div>
          <div id="home-picker" class="pt-paper pt-picker" hidden></div>
          <button id="btn-create" class="btn btn-tea pt-wide" type="button">سوّ غرفة وادعُ الشلة</button>
          <form id="home-form" class="pt-join" autocomplete="off">
            <label class="visually-hidden" for="in-code">رقم الغرفة</label>
            <input id="in-code" inputmode="numeric" pattern="[0-9]*" placeholder="رقم الغرفة" maxlength="4">
            <button class="btn btn-ghost" type="submit">ادخل</button>
          </form>
          <button id="btn-solo" class="pt-link" type="button" hidden>جرّبها لحالك مع بوتات (بدون إنترنت)</button>
          <p id="home-msg" class="pt-msg" role="alert"></p>
        </section>

        <section id="screen-connecting" class="pt-screen pt-connecting" hidden>
          <div class="pt-spinner" aria-hidden="true"></div>
          <p id="connecting-text">نتصل…</p>
          <button id="btn-cancel" class="btn btn-ghost" type="button">إلغاء</button>
        </section>

        <section id="screen-wait" class="pt-screen pt-wait" hidden>
          <div id="wait-code-box" class="pt-code">
            <span>رقم الغرفة</span>
            <strong id="wait-code"></strong>
          </div>
          <div id="wait-share" class="pt-share">
            <button id="btn-copy" class="btn btn-ghost" type="button">انسخ رابط الدعوة</button>
            <a id="btn-wa" class="btn btn-mint" target="_blank" rel="noopener">أرسلها واتساب</a>
          </div>
          <h2 class="pt-h2">في الديوانية <small id="wait-count"></small></h2>
          <ul id="wait-players" class="pt-wplayers"></ul>
          <div id="wait-settings" class="pt-settings"></div>
          <div class="pt-wait-actions">
            <button id="btn-start" class="btn btn-tea pt-wide" type="button">ابدأ اللعب</button>
            <button id="btn-bot" class="btn btn-ghost" type="button">+ لاعب تجريبي</button>
          </div>
          <p id="wait-note" class="pt-note"></p>
          <button class="pt-link" type="button" data-leave>اطلع من الغرفة</button>
        </section>

        <section id="screen-table" class="pt-screen pt-table" hidden>
          <div id="stage" class="pt-stage"></div>
        </section>
      </main>

      <div id="pt-sheet" class="pt-sheet" hidden>
        <div class="pt-paper pt-sheet-card" role="dialog" aria-modal="true" aria-labelledby="pt-sheet-title">
          <h2 id="pt-sheet-title"></h2>
          <div id="pt-sheet-body"></div>
        </div>
      </div>
      <div id="pt-rules" class="pt-sheet" hidden>
        <div class="pt-paper pt-sheet-card pt-rules" role="dialog" aria-modal="true" aria-labelledby="pt-rules-title">
          <div class="pt-rules-head"><h2 id="pt-rules-title"></h2><button class="pt-ibtn dark" type="button" data-x aria-label="سكّر">✕</button></div>
          <div id="pt-rules-body"></div>
        </div>
      </div>
      <div id="pt-intro" class="pt-intro" aria-hidden="true"><div class="pt-intro-bar"></div><div class="pt-intro-text"><span class="pt-intro-k"></span><strong class="pt-intro-t"></strong></div><div class="pt-intro-bar"></div></div>
      <div id="pt-emote" class="pt-emote" hidden>
        <div id="pt-emotes" class="pt-emotes" hidden></div>
        <button id="pt-emote-btn" class="pt-emote-btn" type="button" aria-label="تفاعل">😄</button>
      </div>
      <div id="pt-toast" class="pt-toast" role="status" aria-live="polite"></div>
      <div id="pt-veil" class="pt-veil" aria-hidden="true"></div>`);
    document.title = G.title + ' — ديوانية شاهي';
    $('.pt-title').textContent = G.title;
    $('.pt-htitle').textContent = G.title;
    $('.pt-htag').textContent = G.tagline || '';
    $('#pt-rules-title').textContent = 'قوانين ' + G.title;
    $('#pt-rules-body').innerHTML = G.rules || '';
  }

  function bind() {
    const nameIn = $('#in-name'), codeIn = $('#in-code');
    nameIn.value = store.get('diwaniya.name') || '';
    codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/\D/g, '').slice(0, 4); });
    const needName = () => {
      const n = nameIn.value.trim();
      if (!n) { $('#home-msg').textContent = 'اكتب اسمك أول.'; nameIn.focus(); return null; }
      store.set('diwaniya.name', n);
      return n;
    };
    $('#btn-create').addEventListener('click', () => {
      const name = needName(); if (!name) return;
      $('#home-msg').textContent = '';
      store.del(KEYS.host);
      startHost({ code: window.PartyNet.makeCode(), token: rid(), pid: 'p_' + rid(6), name, host: true, at: Date.now() }, false);
    });
    $('#btn-solo').hidden = !!G.noBots;
    $('#btn-solo').addEventListener('click', () => {
      const name = needName(); if (!name) return;
      startHost({ code: '—', token: rid(), pid: 'p_' + rid(6), name, host: true, at: Date.now() }, false, true);
    });
    $('#home-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = needName(); if (!name) return;
      const code = codeIn.value.trim();
      if (!/^\d{4}$/.test(code)) { $('#home-msg').textContent = 'رقم الغرفة ٤ أرقام.'; codeIn.focus(); return; }
      $('#home-msg').textContent = '';
      const old = store.get(KEYS.session);
      startClient({ code, token: old && old.code === code && !old.host ? old.token : rid(), name, host: false, at: Date.now() });
    });
    $('#btn-cancel').addEventListener('click', () => { store.del(KEYS.session); goHome(); });
    document.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', leave));
    $('#btn-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(inviteLink()); toast('نسخت الرابط ✅'); } catch (_) { prompt('انسخ الرابط:', inviteLink()); }
    });
    $('#btn-start').addEventListener('click', () => { audio(); act({ op: 'start' }); });
    $('#btn-bot').addEventListener('click', addBot);
    $('#pt-emotes').replaceChildren(...EMOTES.map((e) => h('button', { type: 'button', class: 'pt-em', 'aria-label': 'تفاعل ' + e, onclick: () => { sendEmote(e); $('#pt-emotes').hidden = true; } }, e)));
    $('#pt-emote-btn').addEventListener('click', () => { $('#pt-emotes').hidden = !$('#pt-emotes').hidden; });
    const syncSound = () => { $('#pt-sound').textContent = muted() ? '🔇' : '🔊'; };
    syncSound();
    $('#pt-sound').addEventListener('click', () => { store.set('diwaniya.mute', !muted()); syncSound(); });
    const rules = $('#pt-rules');
    $('#pt-rules-btn').addEventListener('click', () => { rules.hidden = false; rules.querySelector('[data-x]').focus(); });
    rules.querySelector('[data-x]').addEventListener('click', () => { rules.hidden = true; });
    rules.addEventListener('click', (e) => { if (e.target === rules) rules.hidden = true; });
    $('#pt-sheet').addEventListener('click', (e) => { if (e.target.id === 'pt-sheet' && $('#pt-sheet').dataset.dismiss) closeSheet(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!rules.hidden) rules.hidden = true;
      else if (!$('#pt-sheet').hidden && $('#pt-sheet').dataset.dismiss) closeSheet();
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.body.dataset.screen === 'table') keepAwake(); });
    // أول ضغطة تفتح الصوت (المتصفحات تمنعه قبلها)
    addEventListener('pointerdown', () => audio(), { once: true });
    // الصورة
    const fb = $('#home-face'), box = $('#home-picker');
    const paint = () => fb.replaceChildren(window.Faces.el(window.Faces.get(), nameIn.value || '؟'));
    paint();
    fb.addEventListener('click', () => { box.hidden = !box.hidden; fb.setAttribute('aria-expanded', String(!box.hidden)); if (!box.hidden) window.Faces.picker(box, paint); });
    nameIn.addEventListener('input', () => { if (!window.Faces.get()) paint(); });
    // ستارة الدخول: نفس ستارة المنيو، تنكشف
    const veil = $('#pt-veil');
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: REDUCED ? 1 : 600, fill: 'forwards', easing: 'ease-out' });
  }

  function boot() {
    shell();
    bind();
    requestAnimationFrame(tickTimer);
    const params = new URLSearchParams(location.search);
    const roomParam = (params.get('room') || '').replace(/\D/g, '').slice(0, 4);
    if (roomParam) $('#in-code').value = roomParam;
    const sess = store.get(KEYS.session);
    if (sess && Date.now() - (sess.at || 0) < SIX_HOURS && (!roomParam || roomParam === sess.code) && sess.code !== '—') {
      if (sess.host) startHost(sess, true); else startClient(sess);
      return;
    }
    show('home');
    if (roomParam) { $('#home-msg').textContent = `أنت مدعو لغرفة ${ar(roomParam)}. اكتب اسمك واضغط ادخل.`; (store.get('diwaniya.name') ? $('#in-code') : $('#in-name')).focus(); }
  }

  window.Party = {
    h, ar, sfx, tone, hiss,
    game(def) {
      G = def;
      KEYS = { session: G.id + '.session', host: G.id + '.host' };
      window.PartyNet.setGame(G.id);
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    },
    get state() { return S; },
  };
})();
