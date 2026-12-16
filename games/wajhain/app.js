/* الدجل — الواجهة وربط الغرفة */
(function () {
  'use strict';

  const { Game, CHARS, CHAR_IDS, ACTIONS, MUST_STAB } = window.Wajhain;
  const { HostNet, ClientNet, makeCode } = window.WajhainNet;

  /* ---------- أدوات صغيرة ---------- */
  const $ = (s) => document.querySelector(s);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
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
  // الجلسة والغرفة لكل تبويب لحاله (sessionStorage) عشان تبويبين على نفس الجهاز ما يتلخبطون،
  // والاسم والصوت يتذكرهم الجهاز كله (localStorage).
  const PER_TAB = new Set(['wajhain.session', 'wajhain.host']);
  const area = (k) => (PER_TAB.has(k) ? sessionStorage : localStorage);
  const store = {
    get(k) { try { return JSON.parse(area(k).getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { area(k).setItem(k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { area(k).removeItem(k); } catch (_) {} },
  };
  const KEYS = { session: 'wajhain.session', host: 'wajhain.host', name: 'diwaniya.name', mute: 'diwaniya.mute' };
  const SIX_HOURS = 6 * 3600 * 1000;
  const rid = (n = 12) =>
    Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const ar = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);
  const EMOTES = ['😂', '🔥', '😱', '🤔', '👏', '🤥'];

  const S = {
    mode: null, game: null, net: null, conns: new Map(),
    me: null, code: null, sess: null, view: null, prev: null,
    deadline: 0, total: 0, seenLog: 0, prevOut: null,
    sheetKey: null, swapSel: [], lastEmote: 0, wakeLock: null,
  };

  /* ---------- الشاشات ---------- */
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== 'screen-' + id; });
    document.body.dataset.screen = id;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
  }

  function banner(msg) {
    const b = $('#net-banner');
    b.hidden = !msg;
    b.textContent = msg || '';
  }

  function goHome(msg) {
    if (S.net) S.net.destroy();
    S.net = null; S.mode = null; S.view = null; S.game = null; S.conns.clear();
    S.handSig = null; S.dealtRound = null;
    closeSheet();
    banner(null);
    show('home');
    $('#home-msg').textContent = msg || '';
    history.replaceState(null, '', location.pathname);
  }

  /* ---------- الأصوات ---------- */
  // كل الأصوات مصنوعة بالمتصفح نفسه (Web Audio)، ما فيه ملفات صوت.
  let actx, noiseBuf;
  function audio() {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function noise() {
    const c = audio();
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  // نغمة: تردد، متى تبدأ، كم تطول
  function tone(f, at, dur, o = {}) {
    const c = audio();
    const t = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    env(g, t, o.vol || 0.15, o.attack || 0.005, dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  // تشويش مفلتر: للطلقة والطعنة وخلط الكروت
  function hiss(at, dur, o = {}) {
    const c = audio();
    const t = c.currentTime + at;
    const src = c.createBufferSource();
    src.buffer = noise();
    const f = c.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, t);
    if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur);
    f.Q.value = o.q || 1;
    const g = c.createGain();
    env(g, t, o.vol || 0.3, o.attack || 0.004, dur);
    src.connect(f).connect(g).connect(c.destination);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.05);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  const SOUNDS = {
    // ريالات تطيح على بعض
    coins() {
      for (let i = 0; i < 5; i++) {
        const at = i * 0.065 + rnd(0, 0.02);
        tone(rnd(2500, 3300), at, 0.28, { vol: 0.07 });
        tone(rnd(4100, 5000), at, 0.18, { vol: 0.04 });
        hiss(at, 0.03, { filter: 'highpass', f: 5000, vol: 0.1 });
      }
    },
    // سكين تشق الهوا وبعدين تضرب
    stab() {
      hiss(0, 0.22, { f: 500, fTo: 4500, q: 2.5, vol: 0.4, attack: 0.09 });
      tone(170, 0.2, 0.2, { to: 45, vol: 0.55 });
      hiss(0.2, 0.09, { filter: 'lowpass', f: 900, vol: 0.45 });
    },
    // القنّاص يلقّم
    cock() {
      hiss(0, 0.03, { filter: 'highpass', f: 3000, vol: 0.35 });
      tone(1800, 0, 0.03, { type: 'square', vol: 0.04 });
      hiss(0.14, 0.05, { f: 2000, q: 3, vol: 0.4 });
      tone(1100, 0.14, 0.05, { type: 'square', vol: 0.05 });
    },
    // طلقة وصداها
    shot() {
      hiss(0, 0.45, { filter: 'lowpass', f: 5000, fTo: 250, vol: 0.95, attack: 0.002 });
      tone(130, 0, 0.25, { to: 38, vol: 0.6 });
      hiss(0.1, 0.7, { filter: 'lowpass', f: 900, fTo: 150, vol: 0.18 });
    },
    // خلط الكروت
    shuffle() {
      let at = 0;
      for (let i = 0; i < 18; i++) {
        at += rnd(0.018, 0.04);
        hiss(at, 0.025, { f: rnd(2200, 4500), q: 0.9, vol: 0.28 });
      }
      hiss(at + 0.06, 0.06, { filter: 'lowpass', f: 1300, vol: 0.35 });
    },
    // خطوات حرامي على أطراف أصابعه، وبعدين يخطف
    steal() {
      [330, 392, 466, 392].forEach((f, i) => tone(f, i * 0.1, 0.08, { type: 'triangle', vol: 0.13 }));
      hiss(0.42, 0.18, { f: 3500, fTo: 700, q: 2, vol: 0.25 });
      tone(2900, 0.55, 0.2, { vol: 0.06 });
      tone(3400, 0.62, 0.2, { vol: 0.05 });
    },
    // جرس الغلط
    liar() {
      tone(140, 0, 0.38, { type: 'sawtooth', vol: 0.11 });
      tone(147, 0, 0.38, { type: 'square', vol: 0.05 });
      buzz([60, 40, 60]);
    },
    truth() {
      tone(784, 0, 0.3, { type: 'triangle', vol: 0.13 });
      tone(1175, 0.1, 0.45, { type: 'triangle', vol: 0.11 });
    },
    // وا وا وااا
    busted() {
      [392, 370, 349].forEach((f, i) => tone(f, i * 0.22, 0.24, { type: 'triangle', vol: 0.14 }));
      tone(330, 0.66, 0.7, { type: 'triangle', vol: 0.14, to: 300 });
    },
    // درع
    block() {
      tone(700, 0, 0.5, { type: 'triangle', vol: 0.15 });
      tone(1050, 0, 0.4, { vol: 0.08 });
      tone(1580, 0, 0.3, { vol: 0.05 });
      hiss(0, 0.05, { filter: 'highpass', f: 3000, vol: 0.2 });
    },
    // كرت ينقلب على الطاولة
    slap() {
      hiss(0, 0.08, { filter: 'lowpass', f: 2500, vol: 0.5 });
      tone(110, 0, 0.15, { to: 60, vol: 0.3 });
      buzz(150);
    },
    out() {
      tone(85, 0, 0.9, { to: 32, vol: 0.5 });
      hiss(0, 0.7, { filter: 'lowpass', f: 400, fTo: 70, vol: 0.4 });
    },
    win() {
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.13, 0.22, { type: 'triangle', vol: 0.14 }));
      [523, 659, 784, 1047].forEach((f) => tone(f, 0.42, 0.9, { type: 'triangle', vol: 0.09 }));
    },
    turn() {
      tone(660, 0, 0.15, { vol: 0.12 });
      tone(880, 0.12, 0.22, { vol: 0.12 });
      buzz(80);
    },
    ask() { tone(520, 0, 0.14, { type: 'triangle', vol: 0.1 }); },
    // طبلة تتسارع قبل ما ينقلب الكرت
    drumroll() {
      let at = 0;
      for (let i = 0; i < 26; i++) {
        const gap = 0.09 - i * 0.0025;
        hiss(at, 0.06, { filter: 'lowpass', f: 700, vol: 0.18 + i * 0.012 });
        tone(95, at, 0.06, { vol: 0.12 + i * 0.006 });
        at += Math.max(0.03, gap);
      }
      hiss(at, 0.35, { filter: 'lowpass', f: 3000, fTo: 500, vol: 0.5 });
      tone(70, at, 0.35, { to: 40, vol: 0.4 });
    },
  };
  /* أصوات الشخصيات: كل وحدة لها نغمتها لما أحد يدّعيها أو تنكشف صادقة */
  // نغمة وتر (مثل العود): نبرة قوية تخف بسرعة
  function pluck(f, at, dur, vol) {
    tone(f, at, dur, { type: 'triangle', vol, attack: 0.003 });
    tone(f * 2, at, dur * 0.5, { type: 'sine', vol: vol * 0.35, attack: 0.003 });
  }
  // ضربة دف
  function drum(at, vol = 0.45) {
    tone(110, at, 0.28, { to: 48, vol });
    hiss(at, 0.06, { filter: 'lowpass', f: 900, vol: vol * 0.6 });
  }
  Object.assign(SOUNDS, {
    // الشيخ: دفّين ثقال، وبعدها جملة عود على مقام حجاز، ودنانير ترنّ
    'ch-sheikh'() {
      drum(0); drum(0.26, 0.38);
      [293.7, 311.1, 370, 392, 370].forEach((f, i) => pluck(f, 0.5 + i * 0.12, 0.42, 0.12));
      [2600, 3100, 3500].forEach((f, i) => tone(f, 1.15 + i * 0.07, 0.35, { vol: 0.05 }));
    },
    // الصعلوك: خنجر ينسل من غمده ويرنّ
    'ch-thief'() {
      hiss(0, 0.32, { f: 1500, fTo: 7000, q: 4, vol: 0.35, attack: 0.2 });
      [3300, 4870, 6200].forEach((f, i) => tone(f, 0.3, 0.9 - i * 0.2, { vol: 0.07 - i * 0.015 }));
      pluck(220, 0.55, 0.3, 0.08);
    },
    // الرامي: الوتر يتشد، ينطلق، والسهم يشق الهوا ويضرب
    'ch-sniper'() {
      hiss(0, 0.45, { f: 300, fTo: 900, q: 8, vol: 0.18, attack: 0.35 });
      tone(160, 0.45, 0.35, { type: 'triangle', to: 95, vol: 0.3 });
      tone(320, 0.45, 0.2, { type: 'sine', to: 190, vol: 0.12 });
      hiss(0.5, 0.35, { f: 5000, fTo: 900, q: 1.5, vol: 0.3 });
      tone(140, 0.88, 0.12, { to: 60, vol: 0.4 });
      hiss(0.88, 0.05, { filter: 'lowpass', f: 1200, vol: 0.4 });
    },
    // العرّاف: نار تطقطق ورنين غامض يطلع
    'ch-joker'() {
      for (let i = 0; i < 9; i++) hiss(rnd(0, 0.9), 0.02, { filter: 'highpass', f: rnd(1500, 4000), vol: rnd(0.12, 0.25) });
      [440, 466, 554, 587, 698].forEach((f, i) => {
        tone(f, 0.1 + i * 0.16, 0.9, { vol: 0.06, attack: 0.08 });
        tone(f * 1.006, 0.1 + i * 0.16, 0.9, { vol: 0.04, attack: 0.08 });
      });
    },
    // الفارس: سيف يضرب الدرع، وصهيل خفيف من بعيد
    'ch-guard'() {
      [523, 829, 1241, 1677].forEach((f, i) => tone(f, 0, 1.1 - i * 0.2, { type: i ? 'sine' : 'triangle', vol: 0.14 - i * 0.025 }));
      tone(95, 0, 0.25, { to: 55, vol: 0.4 });
      hiss(0, 0.05, { filter: 'highpass', f: 3500, vol: 0.3 });
      tone(900, 0.55, 0.5, { type: 'sawtooth', to: 600, vol: 0.025 });
    },
  });

  function play(name) {
    if (store.get(KEYS.mute) || !SOUNDS[name]) return;
    try { SOUNDS[name](); } catch (_) {}
  }
  // المتصفح ما يسمح بالصوت قبل أول لمسة، فنفتحه مع أول ضغطة
  document.addEventListener('pointerdown', () => { try { audio(); } catch (_) {} }, { once: true });
  function buzz(p) {
    const touched = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (navigator.vibrate && touched && !store.get(KEYS.mute)) navigator.vibrate(p);
  }

  function syncSoundBtn() { $('#btn-sound').textContent = store.get(KEYS.mute) ? '🔇' : '🔊'; }

  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && !S.wakeLock) {
        S.wakeLock = await navigator.wakeLock.request('screen');
        S.wakeLock.addEventListener('release', () => { S.wakeLock = null; });
      }
    } catch (_) {}
  }

  /* ---------- صاحب الغرفة ---------- */
  // إذا مكتبة الاتصال ما تحمّلت، نقول وش السالفة بدل ما نعلق
  // ننتظر مكتبة الاتصال لين تتحمّل (لين ١٥ ثانية)، وبعدها نقول وش السالفة بدل التعليق
  function netReady(then) {
    if (typeof window.Peer === 'function') return true;
    show('connecting');
    $('#connecting-text').textContent = 'نجهّز الاتصال…';
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (typeof window.Peer === 'function') { clearInterval(iv); then(); }
      else if (Date.now() - t0 > 15000) {
        clearInterval(iv);
        goHome('ما قدرنا نشغّل الاتصال، لأن الإنترنت قطع أثناء التحميل. حدّث الصفحة، وإذا تكرر جرّب شبكة ثانية.');
      }
    }, 300);
    return false;
  }

  // إذا طوّل الاتصال، نوضّح للاعب وش يسوي
  function slowHint(msg) {
    clearTimeout(S.slowTimer);
    S.slowTimer = setTimeout(() => {
      if (document.body.dataset.screen === 'connecting') $('#connecting-text').textContent = msg;
    }, 15000);
  }

  function startHost(sess, resume) {
    if (!netReady(() => startHost(sess, resume))) return;
    S.mode = 'host';
    S.sess = sess;
    S.me = sess.pid;
    S.code = sess.code;
    const g = new Game(() => hostSync());
    S.game = g;
    let restored = false;
    if (resume) {
      const saved = store.get(KEYS.host);
      if (saved && saved.code === sess.code && Date.now() - saved.at < SIX_HOURS) {
        g.restore(saved.game);
        restored = true;
      }
    }
    if (!restored) g.addPlayer(sess.pid, sess.name, sess.token);
    const savedFaces = restored && store.get(KEYS.host).faces;
    S.faces = Object.assign({}, savedFaces || {}, { [sess.pid]: window.Faces.get() });

    show('connecting');
    $('#connecting-text').textContent = resume ? 'نرجّع غرفتك…' : 'نجهّز الغرفة…';
    S.ready = false;
    S.net = new HostNet({
      code: sess.code,
      resume,
      onReady(code) {
        sess.code = code;
        S.code = code;
        sess.at = Date.now();
        store.set(KEYS.session, sess);
        S.ready = true;
        banner(null);
        hostSync();
      },
      onMessage: hostMessage,
      onLeave: hostLeave,
      onError(t) {
        if (t === 'network') banner('فيه مشكلة في الاتصال بالإنترنت، نحاول نرجع…');
        else { store.del(KEYS.session); goHome('ما قدرنا نرجّع الغرفة. سوّ غرفة جديدة.'); }
      },
    });
    S.net.start();
    slowHint('الاتصال طوّل شوي… تأكد من الإنترنت. إذا ما زبط، جرّب الواي فاي أو بيانات الجوال بدلها، أو حدّث الصفحة.');
  }

  function hostMessage(conn, d) {
    if (!d || typeof d !== 'object') return;
    const g = S.game;
    if (d.t === 'hello') {
      const token = String(d.token || '').slice(0, 40);
      if (!token) return;
      let p = g.players.find((x) => x.token === token);
      if (!p) {
        if (g.phase !== 'lobby') {
          return S.net.send(conn, { t: 'err', msg: 'اللعبة بدأت. انتظر لين تخلص الجولة وادخل بعدها.', fatal: true });
        }
        try { p = g.addPlayer('p_' + rid(6), String(d.name || ''), token); }
        catch (e) { return S.net.send(conn, { t: 'err', msg: e.message, fatal: true }); }
      }
      for (const [c, pid] of S.conns) {
        if (pid === p.id && c !== conn) { S.conns.delete(c); try { c.close(); } catch (_) {} }
      }
      S.conns.set(conn, p.id);
      g.setConnected(p.id, true);
      S.net.send(conn, { t: 'welcome', pid: p.id, code: S.code });
      S.faces[p.id] = window.Faces.clean(d.face);
      broadcastFaces();
      hostSync();
    } else if (d.t === 'act') {
      const pid = S.conns.get(conn);
      if (!pid) return;
      const err = g.apply(pid, d.m);
      if (err) S.net.send(conn, { t: 'err', msg: err });
    } else if (d.t === 'emote') {
      const pid = S.conns.get(conn);
      if (pid && EMOTES.includes(d.e)) broadcastEmote(pid, d.e);
    }
  }

  function broadcastFaces() {
    for (const c of S.conns.keys()) S.net.send(c, { t: 'faces', f: S.faces });
  }

  function hostLeave(conn) {
    const pid = S.conns.get(conn);
    S.conns.delete(conn);
    if (!pid) return;
    if ([...S.conns.values()].includes(pid)) return;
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

  /* ---------- اللاعبين التجريبيين (يشتغلون عند صاحب الغرفة بس) ---------- */
  const BOT_NAMES = ['سالم', 'نورة', 'فهد', 'ريم', 'خالد', 'هيا', 'بندر'];
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

  function addBot() {
    const g = S.game;
    if (!g) return;
    const used = new Set(g.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has('🤖 ' + n)) || 'بوت';
    try {
      const id = 'bot_' + rid(6);
      g.addPlayer(id, '🤖 ' + name, 'bot_' + rid(), true);
      S.faces[id] = window.Faces.randomPreset();
      broadcastFaces();
      g.onChange();
    } catch (e) { toast(e.message); }
  }

  function scheduleBots() {
    clearTimeout(S.botTimer);
    const g = S.game;
    if (!g || !g.players.some((p) => p.bot) || g.phase === 'lobby' || g.phase === 'over') return;
    S.botTimer = setTimeout(() => {
      const bots = g.players.filter((p) => p.bot).sort(() => Math.random() - 0.5);
      for (const b of bots) {
        const m = botDecide(g.view(b.id));
        if (m) {
          const err = g.apply(b.id, m);
          if (err) console.warn('bot', b.name, err, m);
          return;
        }
      }
    }, 2400 + Math.random() * 2200);
  }

  // عقل البوت: يلعب بشكل معقول، ويكذب أحيانًا
  function botDecide(v) {
    const me = v.me;
    const self = P(v, me);
    if (!self) return null;
    const live = self.cards.filter((c) => !c.out);
    const has = (ch) => live.some((c) => c.ch === ch);
    const others = v.players.filter((p) => p.id !== me && p.alive);
    const eligible = v.react && v.react.eligible.includes(me) && !v.react.passed.includes(me);
    switch (v.phase) {
      case 'pick':
        return v.myPick ? null : { op: 'pick', ch: pickOne(CHAR_IDS) };
      case 'action': {
        if (v.turn !== me || !others.length) return null;
        if (self.coins >= MUST_STAB || (self.coins >= 7 && Math.random() < 0.75)) return { op: 'action', type: 'stab', target: pickOne(others).id };
        const rich = others.filter((p) => p.coins > 0);
        const opts = [['salary', 1], ['aid', 1.5], ['tax', has('sheikh') ? 6 : 1.2], ['swap', has('joker') ? 1.5 : 0.4]];
        if (rich.length) opts.push(['steal', has('thief') ? 5 : 0.8]);
        if (self.coins >= 3) opts.push(['snipe', has('sniper') ? 6 : 0.7]);
        let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
        let type = 'salary';
        for (const [t, w] of opts) { if ((r -= w) <= 0) { type = t; break; } }
        if (type === 'steal') return { op: 'action', type, target: pickOne(rich).id };
        if (type === 'snipe') return { op: 'action', type, target: pickOne(others).id };
        return { op: 'action', type };
      }
      case 'challenge':
      case 'blockChallenge': {
        if (!eligible) return null;
        const claim = v.phase === 'challenge' ? v.ctx.claim : v.ctx.blockClaim;
        let p = 0.12 + live.filter((c) => c.ch === claim).length * 0.25;
        if (v.ctx.target === me && v.ctx.type === 'snipe') p += 0.2;
        if (v.phase === 'blockChallenge' && v.ctx.actor === me) p += 0.15;
        return Math.random() < p ? { op: 'challenge' } : { op: 'pass' };
      }
      case 'block': {
        if (!eligible) return null;
        const blockers = ACTIONS[v.ctx.type].blockers;
        const real = blockers.find(has);
        if (real && Math.random() < 0.9) return { op: 'block', ch: real };
        const bluff = v.ctx.type === 'snipe' ? 0.45 : v.ctx.type === 'aid' ? 0.08 : 0.2;
        if (Math.random() < bluff) return { op: 'block', ch: pickOne(blockers) };
        return { op: 'pass' };
      }
      case 'duel': {
        const d = v.duel;
        if (!d) return null;
        if (d.step === 'insist' && d.claimant === me) return { op: 'insist', yes: has(d.claim) || Math.random() < 0.35 };
        if (d.step === 'recheck' && d.challenger === me) return { op: 'recheck', reveal: Math.random() < 0.5 + live.filter((c) => c.ch === d.claim).length * 0.2 };
        return null;
      }
      case 'lose': {
        if (!v.loss || v.loss.pid !== me) return null;
        const idx = self.cards.map((c, i) => i).filter((i) => !self.cards[i].out);
        return { op: 'lose', index: pickOne(idx) };
      }
      case 'swap': {
        if (!v.swap || v.swap.pid !== me || !v.swap.options) return null;
        const idx = v.swap.options.map((_, i) => i).sort(() => Math.random() - 0.5);
        return { op: 'swap', keep: idx.slice(0, v.swap.keep) };
      }
    }
    return null;
  }

  function broadcastEmote(pid, e) {
    for (const c of S.conns.keys()) S.net.send(c, { t: 'emote', pid, e });
    showEmote(pid, e);
  }

  /* ---------- اللاعب الضيف ---------- */
  function startClient(sess) {
    if (!netReady(() => startClient(sess))) return;
    S.mode = 'client';
    S.sess = sess;
    S.code = sess.code;
    S.me = sess.pid || null;
    show('connecting');
    $('#connecting-text').textContent = `ندوّر على غرفة ${sess.code}…`;
    S.net = new ClientNet({
      code: sess.code,
      onOpen() { S.net.send({ t: 'hello', token: sess.token, name: sess.name, face: window.Faces.get() }); },
      onMessage: clientMessage,
      onClose() { if (S.view) banner('انقطع الاتصال… نرجّعك'); },
      onError(t) {
        if (t === 'notfound') {
          store.del(KEYS.session);
          goHome(`ما لقينا غرفة ${sess.code}. تأكد من الرقم، وإن صاحب الغرفة فاتح الصفحة.`);
        }
      },
    });
    S.net.start();
    slowHint('ندوّر على الغرفة… إذا طوّل: تأكد إن صاحب الغرفة فاتح الصفحة، وجرّب الواي فاي أو بيانات الجوال بدلها.');
  }

  function clientMessage(d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'welcome') {
      S.me = d.pid;
      S.sess.pid = d.pid;
      S.sess.at = Date.now();
      store.set(KEYS.session, S.sess);
      banner(null);
    } else if (d.t === 'state' && d.v) {
      banner(null);
      receiveView(d.v);
    } else if (d.t === 'err') {
      if (d.fatal) { store.del(KEYS.session); goHome(d.msg); }
      else toast(d.msg);
    } else if (d.t === 'emote' && EMOTES.includes(d.e)) {
      showEmote(d.pid, d.e);
    } else if (d.t === 'faces' && d.f && typeof d.f === 'object') {
      S.faces = {};
      for (const [k, f] of Object.entries(d.f)) S.faces[k] = window.Faces.clean(f);
      if (S.view) receiveView(S.view);
    }
  }

  function act(m) {
    if (S.mode === 'host') {
      const err = S.game.apply(S.me, m);
      if (err) toast(err);
    } else if (S.net) {
      S.net.send({ t: 'act', m });
    }
  }

  function sendEmote(e) {
    if (Date.now() - S.lastEmote < 900) return;
    S.lastEmote = Date.now();
    if (S.mode === 'host') broadcastEmote(S.me, e);
    else if (S.net) { S.net.send({ t: 'emote', e }); }
  }

  function leave() {
    const isHost = S.mode === 'host';
    const msg = isHost
      ? 'إذا طلعت تنقفل الغرفة على الكل. متأكد؟'
      : 'تبي تطلع من الغرفة؟';
    if (!confirm(msg)) return;
    store.del(KEYS.session);
    if (isHost) store.del(KEYS.host);
    goHome();
  }

  /* ---------- استلام الحالة ---------- */
  function receiveView(v) {
    const prev = S.view;
    S.prev = prev;
    S.view = v;
    S.deadline = Date.now() + (v.msLeft || 0);
    S.total = v.msTotal || 0;
    if (v.phase === 'lobby') {
      show('wait');
      renderWait(v);
      S.prevOut = null;
      S.seenLog = 0;
    } else {
      show('table');
      keepAwake();
      renderTable(v, prev);
    }
  }

  const P = (v, id) => v.players.find((p) => p.id === id);
  // صور اللاعبين: تنتقل لحالها (مو مع كل حركة) عشان ما نثقّل الاتصال
  const botFace = (pid) => { let h = 0; for (const c of pid) h = (h * 31 + c.charCodeAt(0)) >>> 0; const L = window.Faces.PRESETS; return 'p:' + L[h % L.length].id; };
  const faceOf = (pid, name, cls) => window.Faces.el((S.faces || {})[pid] || (String(pid).startsWith('bot_') ? botFace(pid) : null), name, cls);
  const nm = (v, id) => (P(v, id) ? P(v, id).name : '؟');

  /* ---------- غرفة الانتظار ---------- */
  function inviteLink() {
    return location.origin + location.pathname + '?room=' + S.code;
  }

  function renderWait(v) {
    $('#wait-code').textContent = S.code;
    const link = inviteLink();
    $('#btn-wa').href = 'https://wa.me/?text=' + encodeURIComponent(`تعال العب الدجل في ديوانية شاهي ☕👑\nرقم الغرفة: ${S.code}\n${link}`);
    $('#wait-count').textContent = `(${ar(v.players.length)} من ٨)`;
    const list = $('#wait-players');
    list.replaceChildren(
      ...v.players.map((p) =>
        h('li', { class: 'wait-player' + (p.id === v.me ? ' is-me' : '') },
          faceOf(p.id, p.name, 'wp-face'),
          h('span', { class: 'wp-name', text: p.name }),
          p.id === v.hostId && h('span', { class: 'wp-tag', text: 'صاحب الغرفة' }),
          p.id === v.me && h('span', { class: 'wp-tag you', text: 'أنت' }),
          p.bot && h('span', { class: 'wp-tag bot', text: 'تجريبي' }),
          !p.connected && h('span', { class: 'wp-tag off', text: 'منقطع' }),
          v.me === v.hostId && p.id !== v.hostId &&
            h('button', { class: 'wp-kick', type: 'button', 'aria-label': `طلّع ${p.name}`, title: 'طلّعه من الغرفة', onclick: () => act({ op: 'kick', target: p.id }) }, '✕')))
    );
    const isHost = v.me === v.hostId;
    const alone = v.players.length < 2;
    const btn = $('#btn-start');
    btn.hidden = !isHost;
    btn.disabled = alone;
    btn.textContent = alone ? 'ننتظر لاعب ثاني على الأقل…' : 'ابدأ اللعب';
    $('#btn-bot').hidden = !isHost || v.players.length >= 8;
    $('#wait-note').textContent = isHost
      ? (alone ? 'أرسل رابط الدعوة للشباب، أو أضف لاعب تجريبي 🤖 وجرّب اللعبة لحالك.' : 'إذا اكتملت الشلة اضغط ابدأ.')
      : `ننتظر ${nm(v, v.hostId)} يبدأ اللعبة…`;
    renderSettings(v, isHost);
    closeSheet();
  }

  // صاحب الغرفة يختار الوضع، والباقين يشوفونه بس
  function renderSettings(v, isHost) {
    const mode = v.settings && v.settings.recycle === false ? 'classic' : 'recycle';
    document.querySelectorAll('#wait-settings input[name=mode]').forEach((r) => {
      r.checked = r.value === mode;
      r.disabled = !isHost;
    });
    $('#wait-settings').classList.toggle('readonly', !isHost);
  }

  /* ---------- الكروت ---------- */
  // الرسمة نفسها جاية من art.js
  const svgEl = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const artOf = (ch, mini) => svgEl(window.CardArt.card(ch, CHARS[ch], { mini }));
  const backArt = () => svgEl(window.CardArt.back());
  // كل شخصية وحركتها: تضغط كرتك وتستخدمه على طول
  const POWER_OF = { sheikh: 'tax', thief: 'steal', sniper: 'snipe', joker: 'swap' };
  const CLAIMS = ['tax', 'steal', 'snipe', 'swap'];

  function cardFace(ch, cls, extra) {
    const c = CHARS[ch];
    return h('div', { class: 'card face ' + (cls || ''), style: `--c:${c.color}`, title: c.name },
      artOf(ch, /mini/.test(cls || '')),
      extra);
  }

  function miniCard(c, flip, deal) {
    const el = c.hidden
      ? h('div', { class: 'card mini back' }, backArt())
      : cardFace(c.ch, 'mini' + (c.out ? ' out' : '') + (flip ? ' flip-in' : ''));
    if (deal >= 0) { el.classList.add('deal'); el.style.setProperty('--d', (deal * 0.07).toFixed(2) + 's'); }
    return el;
  }

  function bigCard(c, i, opts) {
    const ch = CHARS[c.ch];
    const inner = [artOf(c.ch), c.out && h('span', { class: 'stamp', text: 'طاحت' })];
    const cls = 'card big face' + (c.out ? ' out' : '') + (opts.flip ? ' flip-in' : '') + (opts.pickable ? ' pickable' : '');
    if (opts.pickable) {
      return h('button', { class: cls, style: `--c:${ch.color}`, type: 'button', 'aria-label': `اكشف ${ch.name}`, onclick: () => act({ op: 'lose', index: i }) }, inner);
    }
    if (c.out) return h('div', { class: cls, style: `--c:${ch.color}` }, inner);
    // كرتك زر: تضغطه في دورك وتستخدم قوته
    return h('button', { class: cls + ' usable', style: `--c:${ch.color}`, type: 'button', 'data-ch': c.ch, 'aria-label': ch.name, onclick: () => useCard(c.ch) }, inner);
  }
  function useCard(ch) {
    const v = S.view;
    const meP = v && P(v, v.me);
    if (!meP || v.phase !== 'action' || v.turn !== v.me) return;
    const type = POWER_OF[ch];
    if (!type) return toast(`${CHARS[ch].name} ما له حركة، بس ${CHARS[ch].counter}`);
    if (!canDo(v, type)) return toast(type === 'snipe' ? 'الرمية تبي ٣ دنانير' : type === 'steal' ? 'محد معه دنانير تنسلب' : 'لازم تاخذ ثأرك الحين');
    chooseAction(type);
  }
  function canDo(v, type) {
    const meP = P(v, v.me);
    const A = ACTIONS[type];
    if (v.phase !== 'action' || v.turn !== v.me || !meP) return false;
    if (meP.coins < A.cost) return false;
    if (meP.coins >= MUST_STAB && type !== 'stab') return false;
    if (type === 'steal' && !v.players.some((p) => p.id !== v.me && p.alive && p.coins > 0)) return false;
    return true;
  }

  /* ---------- الطاولة ---------- */
  function statusFor(v) {
    const me = v.me;
    const ctx = v.ctx;
    const A = ctx ? ACTIONS[ctx.type] : null;
    const actor = ctx ? nm(v, ctx.actor) : '';
    const target = ctx && ctx.target ? nm(v, ctx.target) : '';
    const eligible = v.react && v.react.eligible.includes(me) && !v.react.passed.includes(me);
    const meP = P(v, me);
    switch (v.phase) {
      case 'pick':
        return { title: 'اختاروا كروتكم', sub: v.myPick ? 'ننتظر الخصم يختار…' : 'اختر الشخصية اللي تبدأ فيها، والثانية تجيك عشوائي' };
      case 'action':
        if (v.turn === me) {
          return {
            title: 'دورك! اختر حركة',
            sub: '',
            tone: 'mine',
          };
        }
        return { title: `دور ${nm(v, v.turn)}`, sub: 'ننتظره يختار حركته…' };
      case 'challenge': {
        const claim = CHARS[ctx.claim];
        if (ctx.actor === me) return { title: `ادّعيت إنك ${claim.name}`, sub: 'ننتظر نشوف أحد بيكذّبك…' };
        return {
          title: `${actor} يقول إنه ${claim.name}`,
          sub: `${A.name}${target ? ' على ' + (ctx.target === me ? 'ك' : target) : ''}. تصدّقه؟`,
          tone: eligible ? 'ask' : '',
        };
      }
      case 'block': {
        if (eligible) {
          const t = { aid: `${actor} يبي العطيّة`, steal: `${actor} بيسلبك!`, snipe: `${actor} بيرميك!` }[ctx.type];
          return { title: t, sub: 'تصدّه ولا تخليه يمشي؟', tone: 'ask' };
        }
        if (ctx.actor === me) return { title: A.name, sub: 'ننتظر نشوف أحد بيصدّك…' };
        return { title: `${actor}: ${A.name}${target ? ' على ' + target : ''}`, sub: 'ننتظر أحد يصدّ…' };
      }
      case 'blockChallenge': {
        const bc = CHARS[ctx.blockClaim];
        if (ctx.blocker === me) return { title: `صدّيت بـ${bc.name}`, sub: 'ننتظر نشوف أحد بيكذّبك…' };
        return { title: `${nm(v, ctx.blocker)} يصدّ بـ${bc.name}`, sub: 'تصدّقه؟', tone: eligible ? 'ask' : '' };
      }
      case 'duel': {
        const d = v.duel;
        const claim = CHARS[d.claim].name;
        if (d.step === 'insist') {
          if (d.claimant === me) return { title: 'كذّبوك! تصمل ولا تنسحب؟', sub: `${nm(v, d.challenger)} يقول ما معك ${claim}`, tone: 'ask' };
          return { title: `${nm(v, d.challenger)}: «${nm(v, d.claimant)} كذّاب!»`, sub: `ننتظر ${nm(v, d.claimant)} يصمل إن معه ${claim} ولا ينسحب…` };
        }
        if (d.challenger === me) return { title: `${nm(v, d.claimant)} صمل!`, sub: `يحلف إن معه ${claim}. تكشف ولا تتراجع؟`, tone: 'ask' };
        return { title: `${nm(v, d.claimant)} صمل!`, sub: `ننتظر ${nm(v, d.challenger)} يكشف الورق ولا يتراجع…`, tone: d.claimant === me ? 'mine' : '' };
      }
      case 'lose':
        if (v.loss.pid === me) return { title: 'اختر كرت تكشفه', sub: 'اضغط على واحد من كروتك تحت', tone: 'danger' };
        return { title: `${nm(v, v.loss.pid)} يختار كرت يكشفه`, sub: 'لحظة…' };
      case 'swap':
        if (v.swap.pid === me) return { title: 'اختر الكروت اللي تبقيها', sub: 'الباقي يرجع للكومة', tone: 'mine' };
        return { title: `${nm(v, v.swap.pid)} يبدّل كروته 🃏`, sub: 'لحظة…' };
      case 'showdown': {
        const s = v.showdown;
        return { title: `${nm(v, s.challenger)} قال: كذّاب!`, sub: `لحظة الحقيقة… معه ${CHARS[s.claim].name}؟`, tone: 'danger' };
      }
      case 'between': {
        const last = v.log[v.log.length - 1];
        return { title: last ? last.text : '', sub: v.turn === me ? 'الدور الجاي: دورك' : `الدور الجاي: ${nm(v, v.turn)}` };
      }
      case 'over':
        return v.winner === me
          ? { title: 'كسبت الجولة!', sub: 'الشلة كلها تحت أمرك', tone: 'mine' }
          : { title: `${nm(v, v.winner)} كسب الجولة`, sub: 'الجولة خلصت' };
    }
    return { title: '', sub: '' };
  }

  function renderTable(v, prev) {
    const me = v.me;
    const meP = P(v, me);
    $('#table-code').textContent = S.code;

    // أي كروت انكشفت توها
    const outNow = new Set();
    v.players.forEach((p) => p.cards.forEach((c, i) => { if (c.out) outNow.add(`${v.round}:${p.id}:${i}`); }));
    const fresh = (pid, i) => S.prevOut && !S.prevOut.has(`${v.round}:${pid}:${i}`) && outNow.has(`${v.round}:${pid}:${i}`);

    // المقاعد: اللي بعدك بالترتيب
    const idx = v.players.findIndex((p) => p.id === me);
    const order = v.players.slice(idx + 1).concat(v.players.slice(0, Math.max(0, idx)));
    $('#seats').dataset.count = order.length;
    // جولة جديدة؟ نوزّع الكروت بحركة ونعرض مقدمة الجولة
    const dealNow = !!prev && S.dealtRound !== v.round;
    if (S.dealtRound !== v.round) { S.dealtRound = v.round; if (dealNow) roundIntro(v); }

    // الجلسة: الشلة قاعدين بقوس حول المجلس، اللي بعدك على يمينك، وأنت تحت في النص
    const n = order.length;
    $('#seats').replaceChildren(...order.map((p, si) => {
      const a = 2 * Math.PI - (Math.PI * (si + 1)) / (n + 1);
      const x = 50 + 41 * Math.cos(a);
      const y = 47 + 45 * Math.sin(a);
      const cls = ['seat'];
      if (v.turn === p.id && v.phase !== 'over') cls.push('is-turn');
      if (!p.alive) cls.push('is-dead');
      if (!p.connected) cls.push('is-off');
      if (v.ctx && v.ctx.target === p.id) cls.push('is-target');
      if (v.ctx && (v.ctx.actor === p.id || v.ctx.blocker === p.id)) cls.push('is-claim');
      if (v.duel && (v.duel.claimant === p.id || v.duel.challenger === p.id)) cls.push('is-claim');
      if (v.winner === p.id) cls.push('is-winner');
      let badge = null;
      if (v.react && v.react.eligible.includes(p.id)) {
        badge = v.react.passed.includes(p.id)
          ? h('span', { class: 'seat-badge ok', text: 'صدّقه' })
          : h('span', { class: 'seat-badge wait', text: '…' });
      }
      const bump = prev && P(prev, p.id) && P(prev, p.id).coins !== p.coins ? ' bump' : '';
      return h('div', { class: cls.join(' '), 'data-pid': p.id, style: `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%` },
        h('div', { class: 'seat-face' },
          faceOf(p.id, p.name),
          h('span', { class: 'coins seat-coins' + bump, title: 'دنانير' }, ar(p.coins)),
          badge),
        h('div', { class: 'seat-name' },
          h('span', { text: p.name.replace(/🤖\s*/u, '') }),
          !p.connected && h('span', { class: 'off-dot', title: 'منقطع', text: '📵' })),
        h('div', { class: 'seat-cards' }, p.cards.map((c, i) => miniCard(c, fresh(p.id, i), dealNow ? si * 2 + i : -1))));
    }));
    const mf = $('#me-face');
    if (mf && meP) mf.replaceChildren(faceOf(me, meP.name));

    // الحالة
    const st = statusFor(v);
    const status = $('#status');
    status.dataset.tone = st.tone || '';
    const titleEl = $('#status-title');
    if (titleEl.textContent !== st.title) {
      titleEl.textContent = st.title;
      titleEl.classList.remove('slam'); void titleEl.offsetWidth; titleEl.classList.add('slam');
    }
    renderShowdown(v);
    $('#status-sub').textContent = st.sub;

    const newLogs = v.log.filter((l) => l.id > S.seenLog);
    $('#ticker').replaceChildren(...v.log.slice(-1).map((l) => h('li', { class: 'k-' + l.kind, text: l.text })));

    // الردود
    renderReact(v);

    // أنا
    $('#me-name').textContent = meP ? meP.name + (meP.alive ? '' : ' (طحت)') : '';
    const mc = $('#me-coins');
    mc.textContent = meP ? ar(meP.coins) : '';
    if (prev && meP && P(prev, me) && P(prev, me).coins !== meP.coins) { mc.classList.remove('bump'); void mc.offsetWidth; mc.classList.add('bump'); }
    const losing = v.phase === 'lose' && v.loss.pid === me;
    $('#me').classList.toggle('is-turn', v.turn === me && v.phase === 'action');
    $('#me').classList.toggle('is-losing', losing);
    $('#me').classList.toggle('is-dead', meP && !meP.alive);
    // ما نعيد رسم كروتك إلا إذا تغيّرت، عشان حركتها الهادية ما تتقطع
    const handSig = JSON.stringify([v.round, meP ? meP.cards : null, losing]);
    if (handSig !== S.handSig || dealNow) {
      S.handSig = handSig;
      const cards = meP ? meP.cards.map((c, i) => bigCard(c, i, { flip: fresh(me, i), pickable: losing && !c.out })) : [];
      if (dealNow) cards.forEach((el, i) => { el.classList.add('deal'); el.style.setProperty('--d', (0.55 + i * 0.15).toFixed(2) + 's'); });
      $('#hand').replaceChildren(...cards);
    }
    renderActions(v);

    // النوافذ
    syncSheet(v);

    // تنبيهات
    if (prev && prev.phase !== 'lobby') {
      const myTurnNow = v.phase === 'action' && v.turn === me;
      const myTurnBefore = prev.phase === 'action' && prev.turn === me;
      if (myTurnNow && !myTurnBefore) setTimeout(() => play('turn'), 500);
      const eligNow = v.react && v.react.eligible.includes(me) && !v.react.passed.includes(me);
      const eligBefore = prev.react && prev.react.eligible.includes(me) && !prev.react.passed.includes(me) && prev.phase === v.phase;
      if (eligNow && !eligBefore && !newLogs.some((l) => l.sfx)) play('ask');
    }
    if (prev && newLogs.length) {
      // كل حدث له صوته، وإذا صارت كذا حركة مع بعض نشغّلها ورا بعض
      newLogs.filter((l) => l.sfx).slice(-3).forEach((l, i) => setTimeout(() => play(l.sfx), i * 420));
      const big = [...newLogs].reverse().find((l) => ['out', 'win'].includes(l.kind));
      if (big) popUp(big);
    }
    S.seenLog = v.log.length ? v.log[v.log.length - 1].id : 0;
    S.prevOut = outNow;
    if (!$('#rules').hidden) renderCount(v);

    // إذا تبدّل كرتك بعد ما أثبت صدقك، نعلمك وش سحبت
    if (prev && prev.phase !== 'lobby' && v.phase !== 'swap' && prev.phase !== 'swap' && meP) {
      const old = P(prev, me);
      if (old) {
        meP.cards.forEach((c, i) => {
          const o = old.cards[i];
          if (o && !c.out && !o.out && o.ch !== c.ch) toast(`رجّعت كرتك للكومة وسحبت: ${CHARS[c.ch].name} ${CHARS[c.ch].icon}`);
        });
      }
    }
  }


  function renderReact(v) {
    const box = $('#react');
    const me = v.me;
    const r = v.react;
    const kids = [];
    if (r && r.eligible.includes(me)) {
      if (r.passed.includes(me)) {
        kids.push(h('p', { class: 'react-note', text: 'صدّقته، ننتظر الباقين…' }));
      } else if (v.phase === 'challenge' || v.phase === 'blockChallenge') {
        const claimant = v.phase === 'challenge' ? v.ctx.actor : v.ctx.blocker;
        const claim = CHARS[v.phase === 'challenge' ? v.ctx.claim : v.ctx.blockClaim];
        kids.push(
          h('button', { class: 'btn btn-danger react-btn', type: 'button', 'data-key': 'challenge', onclick: () => act({ op: 'challenge' }) }, 'كذّاب!', h('kbd', { text: 'C' })),
          h('button', { class: 'btn btn-ghost react-btn', type: 'button', 'data-key': 'pass', onclick: () => act({ op: 'pass' }) }, 'أصدّقه', h('kbd', { text: 'P' })));
      } else if (v.phase === 'block') {
        const A = ACTIONS[v.ctx.type];
        const mine = myLive(v);
        A.blockers.forEach((ch, i) => {
          const c = CHARS[ch];
          const has = mine.includes(ch);
          kids.push(h('button', { class: 'btn btn-mint react-btn block-btn' + (has ? ' is-true' : ' is-bluff'), type: 'button', 'data-key': i === 0 ? 'block' : 'block2', onclick: () => act({ op: 'block', ch }) },
            h('span', { text: `أصدّ بـ${c.name}` }),
            h('span', { class: 'truth-tag', text: has ? 'معك' : 'كذبة' }),
            h('kbd', { text: i === 0 ? 'B' : 'N' })));
        });
        kids.push(h('button', { class: 'btn btn-ghost react-btn', type: 'button', 'data-key': 'pass', onclick: () => act({ op: 'pass' }) }, 'خلّه يمشي', h('kbd', { text: 'P' })));
      }
    }
    // الصملة
    const d = v.duel;
    if (v.phase === 'duel' && d) {
      const claim = CHARS[d.claim].name;
      if (d.step === 'insist' && d.claimant === me) {
        const has = myLive(v).includes(d.claim);
        kids.push(
          h('button', { class: 'btn btn-tea react-btn duel-btn', type: 'button', 'data-key': 'challenge', onclick: () => act({ op: 'insist', yes: true }) },
            h('span', { text: `أصمل، معي ${claim}` }), h('span', { class: 'truth-tag', text: has ? 'معك' : 'كذبة' })),
          h('button', { class: 'btn btn-ghost react-btn duel-btn', type: 'button', 'data-key': 'pass', onclick: () => act({ op: 'insist', yes: false }) },
            h('span', { text: 'أنسحب' }), h('small', { text: 'تبطل حركتك وتدفع له دينار' })));
      } else if (d.step === 'recheck' && d.challenger === me) {
        kids.push(
          h('button', { class: 'btn btn-danger react-btn duel-btn', type: 'button', 'data-key': 'challenge', onclick: () => act({ op: 'recheck', reveal: true }) },
            h('span', { text: 'اكشف الورق' }), h('small', { text: 'اللي يطلع غلطان يخسر كرت' })),
          h('button', { class: 'btn btn-ghost react-btn duel-btn', type: 'button', 'data-key': 'pass', onclick: () => act({ op: 'recheck', reveal: false }) },
            h('span', { text: 'أتراجع' }), h('small', { text: 'تدفع له دينار وحركته تمشي' })));
      }
    }
    box.replaceChildren(...kids);
    box.hidden = kids.length === 0;
  }

  // كروتك الحية الحين (اللي ما طاحت)
  const myLive = (v) => { const p = P(v, v.me); return p ? p.cards.filter((c) => !c.out && c.ch).map((c) => c.ch) : []; };

  // شريط الحركات: ثلاث حركات بدون ادّعاء، وزر «ادّعِ» للشخصيات. وكرتك نفسه تضغطه وتستخدمه.
  function renderActions(v) {
    const me = v.me;
    const meP = P(v, me);
    const box = $('#actions');
    const hint = $('#hand-hint');
    if (!meP || !meP.alive || v.phase === 'over') { box.replaceChildren(); box.hidden = true; hint.textContent = ''; return; }
    box.hidden = false;
    const myTurn = v.phase === 'action' && v.turn === me;
    const forced = meP.coins >= MUST_STAB;
    const SHORT = { salary: '+١', aid: '+٢', stab: 'بـ٧ دنانير' };
    const btns = ['salary', 'aid', 'stab'].map((type, i) => {
      const A = ACTIONS[type];
      return h('button', {
        class: 'act act-' + type + (forced && type === 'stab' && myTurn ? ' act-forced' : ''),
        type: 'button', disabled: !canDo(v, type), 'data-key': String(i + 1), onclick: () => chooseAction(type),
      }, h('span', { class: 'act-icon', text: A.icon }), h('span', { class: 'act-name', text: A.name }), h('span', { class: 'act-desc', text: SHORT[type] }));
    });
    btns.push(h('button', {
      class: 'act act-claim', type: 'button', disabled: !myTurn || forced, 'data-key': '4', onclick: openClaimSheet,
    }, h('span', { class: 'act-icon', text: '🎭' }), h('span', { class: 'act-name', text: 'ادّعِ' }), h('span', { class: 'act-desc', text: 'صادق أو دجّال' })));
    box.replaceChildren(...btns);
    hint.textContent = myTurn ? (forced ? 'معك ١٠ دنانير: لازم تاخذ ثأرك' : 'اضغط كرتك تستخدمه، أو ادّعِ شخصية ما هي معك') : '';
  }

  // ادّعِ: الشخصيات الأربع اللي لها حركة، وتعرف وش معك ووش دجل
  function openClaimSheet() {
    const v = S.view;
    const mine = myLive(v);
    const grid = h('div', { class: 'claim-grid' }, CLAIMS.map((type, i) => {
      const A = ACTIONS[type];
      const has = mine.includes(A.claim);
      const ok = canDo(v, type);
      return h('button', { class: 'claim-opt' + (has ? ' is-true' : ' is-bluff'), type: 'button', disabled: !ok, 'data-key': String(i + 1),
        onclick: () => { closeSheet(); chooseAction(type); } },
        bigLike(A.claim),
        h('span', { class: 'claim-tag', text: has ? ' معك' : ' دجل' }));
    }));
    openSheet('claim', 'وش تدّعي؟', [grid, h('button', { class: 'btn btn-ghost sheet-cancel', type: 'button', onclick: closeSheet }, 'إلغاء')], true);
  }

  function chooseAction(type) {
    const A = ACTIONS[type];
    if (!A.target) return act({ op: 'action', type });
    openTargetSheet(type);
  }

  /* ---------- النوافذ ---------- */
  function openSheet(key, title, body, dismissable) {
    S.sheetKey = key;
    $('#sheet-title').textContent = title;
    $('#sheet-body').replaceChildren(...body);
    const sh = $('#sheet');
    sh.hidden = false;
    sh.dataset.dismissable = dismissable ? '1' : '';
    const first = sh.querySelector('button:not([disabled])');
    if (first && matchMedia('(hover: hover)').matches) first.focus();
  }

  function closeSheet() {
    S.sheetKey = null;
    $('#sheet').hidden = true;
  }

  function openTargetSheet(type) {
    const v = S.view;
    const A = ACTIONS[type];
    const list = v.players.filter((p) => p.id !== v.me && p.alive);
    const body = [
      h('div', { class: 'target-list' }, list.map((p) => {
        const disabled = type === 'steal' && p.coins === 0;
        const live = p.cards.filter((c) => !c.out).length;
        return h('button', {
          class: 'target', type: 'button', disabled,
          onclick: () => { closeSheet(); act({ op: 'action', type, target: p.id }); },
        },
        h('span', { class: 'target-name', text: p.name }),
        h('span', { class: 'target-meta', text: `${ar(live)} ${live === 1 ? 'كرت' : 'كروت'} · ${ar(p.coins)} دينار` }));
      })),
      h('button', { class: 'btn btn-ghost sheet-cancel', type: 'button', onclick: closeSheet }, 'إلغاء'),
    ];
    openSheet('target:' + type, `${A.icon} ${A.name}: على مين؟`, body, true);
  }

  function syncSheet(v) {
    const me = v.me;
    if (v.phase === 'swap' && v.swap.pid === me && v.swap.options) {
      const key = `swap:${v.round}:${v.log.length}`;
      if (S.sheetKey !== key) { S.swapSel = []; buildSwapSheet(v, key); }
      return;
    }
    if (v.phase === 'pick' && !v.myPick) {
      const key = 'pick:' + v.round;
      if (S.sheetKey !== key) {
        openSheet(key, 'اختر كرتك الأولى', [
          h('div', { class: 'pick-grid' }, CHAR_IDS.map((ch) => h('button', { class: 'pick-btn', type: 'button', onclick: () => act({ op: 'pick', ch }) }, bigLike(ch)))),
        ], false);
      }
      return;
    }
    if (v.phase === 'over') {
      const key = 'over:' + v.round;
      if (S.sheetKey !== key) buildOverSheet(v, key);
      return;
    }
    if (S.sheetKey === 'board') { $('#sheet-body').replaceChildren(...boardBody(v), h('button', { class: 'btn btn-ghost sheet-cancel', type: 'button', onclick: closeSheet }, 'سكّر')); return; }
    if (S.sheetKey && (S.sheetKey.startsWith('target:') || S.sheetKey === 'claim') && v.phase === 'action' && v.turn === me) return;
    if (S.sheetKey) closeSheet();
  }

  function bigLike(ch) {
    const c = CHARS[ch];
    return h('div', { class: 'card big face', style: `--c:${c.color}` }, artOf(ch));
  }

  function buildSwapSheet(v, key) {
    const s = v.swap;
    const grid = h('div', { class: 'swap-grid' });
    const confirmBtn = h('button', { class: 'btn btn-tea', type: 'button', disabled: true, onclick: () => act({ op: 'swap', keep: S.swapSel.slice() }) }, 'خلاص، أبي هذي');
    const hint = h('p', { class: 'swap-hint' });
    const paint = () => {
      grid.querySelectorAll('.swap-opt').forEach((b) => {
        const i = Number(b.dataset.i);
        const on = S.swapSel.includes(i);
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      confirmBtn.disabled = S.swapSel.length !== s.keep;
      hint.textContent = `اخترت ${ar(S.swapSel.length)} من ${ar(s.keep)}`;
    };
    s.options.forEach((ch, i) => {
      grid.append(h('button', {
        class: 'swap-opt', type: 'button', 'data-i': i, 'aria-pressed': 'false',
        onclick: () => {
          const at = S.swapSel.indexOf(i);
          if (at >= 0) S.swapSel.splice(at, 1);
          else {
            if (S.swapSel.length >= s.keep) S.swapSel.shift();
            S.swapSel.push(i);
          }
          paint();
        },
      }, bigLike(ch), h('span', { class: 'swap-src', text: i < s.keep ? 'كان معك' : 'جديد' })));
    });
    openSheet(key, `🃏 خلّ معك ${s.keep === 1 ? 'كرت واحد' : 'كرتين'}`, [grid, hint, confirmBtn], false);
    paint();
  }

  function buildOverSheet(v, key) {
    const isHost = v.me === v.hostId;
    const w = P(v, v.winner);
    const body = [
      h('div', { class: 'winner' },
        h('div', { class: 'winner-crown', text: '👑' }),
        h('div', { class: 'winner-name', text: w ? w.name : '—' }),
        h('div', { class: 'winner-sub', text: v.winner === v.me ? 'كسبت الجولة!' : 'كسب الجولة' })),
      v.awards && v.awards.length ? h('div', { class: 'awards' }, v.awards.map((a, i) => awardCard(v, a, i))) : null,
      h('h3', { class: 'sheet-sub', text: '🏆 ترتيب الجلسة' }),
      ...boardBody(v),
      isHost
        ? h('div', { class: 'over-actions' },
            h('button', { class: 'btn btn-tea btn-big', type: 'button', onclick: () => act({ op: 'again' }) }, 'جولة ثانية 🔄'),
            h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => act({ op: 'rematch' }) }, 'رجوع للغرفة'))
        : h('p', { class: 'wait-note', text: `ننتظر ${nm(v, v.hostId)} يبدأ جولة ثانية…` }),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: closeSheet }, 'شوف الطاولة'),
    ];
    openSheet(key, `خلصت الجولة ${ar(v.round)}`, body, true);
    if (S.confettiRound !== v.round) { S.confettiRound = v.round; confetti(); }
  }

  /* ---------- الترتيب والألقاب ---------- */
  const cw = (n, one, two, many) => (n === 1 ? one : n === 2 ? two : `${ar(n)} ${n <= 10 ? many : one}`);
  const AWARDS = {
    twoface: { icon: '🎭', title: 'الدجّال', line: (n) => `مشّت له ${cw(n, 'كذبة', 'كذبتين', 'كذبات')} بدون ما ينكشف` },
    honest: { icon: '😇', title: 'الصادق الأمين', line: (n) => `صدق ${cw(n, 'مرة', 'مرتين', 'مرات')}` },
    busted: { icon: '🚨', title: 'المقفوط', line: (n) => `انكشف كذبه ${cw(n, 'مرة', 'مرتين', 'مرات')}` },
    detective: { icon: '🔍', title: 'كاشف الكذب', line: (n) => `كشف ${cw(n, 'كذّاب', 'كذّابين', 'كذّابين')}` },
  };

  function awardCard(v, a, i) {
    const def = AWARDS[a.id];
    if (!def) return null;
    return h('div', { class: 'award' + (a.pid === v.me ? ' is-me' : ''), style: `--i:${i}` },
      h('span', { class: 'award-icon', text: def.icon }),
      h('span', { class: 'award-title', text: def.title }),
      h('span', { class: 'award-name', text: nm(v, a.pid) }),
      h('span', { class: 'award-line', text: def.line(a.count) }));
  }

  function boardBody(v) {
    const medals = ['🥇', '🥈', '🥉'];
    const rows = (v.board || []).map((r, i) => h('tr', { class: r.id === v.me ? 'is-me' : '' },
      h('td', { class: 'b-rank', text: medals[i] || ar(i + 1) }),
      h('td', { class: 'b-name', text: r.name }),
      h('td', { text: ar(r.wins) }),
      h('td', { class: 'b-points', text: ar(r.points) })));
    return [
      h('table', { class: 'board' },
        h('thead', null, h('tr', null,
          h('th', { text: '' }),
          h('th', { text: 'اللاعب' }),
          h('th', { title: 'مرات الفوز', text: '🏆' }),
          h('th', { title: 'النقاط', text: '⭐' }))),
        h('tbody', null, rows)),
      h('p', { class: 'board-legend', text: `⭐ النقاط: فوز +${ar(3)}، كشف كذّاب +${ar(1)}، كذبة مشت +${ar(1)}` }),
    ];
  }

  function openBoard() {
    if (!S.view) return;
    openSheet('board', '🏆 ترتيب الجلسة', [
      ...boardBody(S.view),
      h('button', { class: 'btn btn-ghost sheet-cancel', type: 'button', onclick: closeSheet }, 'سكّر'),
    ], true);
  }

  /* ---------- لقطات سينمائية ---------- */

  // لحظة الكشف: كذّاب! ← طبلة ← الكرت ينقلب ← الحكم
  let sdTimers = [];
  function renderShowdown(v) {
    const box = $('#showdown');
    if (v.phase !== 'showdown' || !v.showdown) {
      if (!box.hidden && !box.classList.contains('leaving')) {
        box.classList.add('leaving');
        sdTimers.push(setTimeout(() => { box.hidden = true; box.classList.remove('leaving'); }, 350));
      }
      S.sdKey = null;
      return;
    }
    const s = v.showdown;
    const key = `${v.round}|${v.log.length ? v.log[v.log.length - 1].id : 0}`;
    if (S.sdKey === key) return;
    S.sdKey = key;
    sdTimers.forEach(clearTimeout);
    sdTimers = [];
    const me = v.me;
    const ch = CHARS[s.claim];
    const question = s.claimant === me ? `معك ${ch.name}؟` : `معه ${ch.name}؟`;
    let verdict;
    if (s.honest) verdict = s.claimant === me ? 'طلعت صادق' : s.challenger === me ? 'غلطت! بتخسر كرت' : 'طلع صادق';
    else verdict = s.claimant === me ? 'انكشفت!' : s.challenger === me ? 'صدت الكذّاب!' : 'انكشف! كذّاب';

    box.replaceChildren(
      h('div', { class: 'sd-stage' },
        h('div', { class: 'sd-names', text:
          s.challenger === me ? `أنت قلت لـ${nm(v, s.claimant)}:`
          : s.claimant === me ? `${nm(v, s.challenger)} قال لك:`
          : `${nm(v, s.challenger)} قال لـ${nm(v, s.claimant)}:` }),
        h('div', { class: 'sd-shout', text: 'كذّاب!' }),
        h('div', { class: 'sd-q', text: question }),
        h('div', { class: 'sd-card' },
          h('div', { class: 'sd-inner' },
            h('div', { class: 'card big back sd-back' }, backArt()),
            s.honest
              ? h('div', { class: 'card big face sd-front', style: `--c:${ch.color}` }, artOf(s.claim))
              : h('div', { class: 'card big sd-front sd-empty' },
                  artOf(s.claim),
                  h('span', { class: 'sd-x', text: '✕' }),
                  h('span', { class: 'sd-empty-name', text: `ما معه ${ch.name}` })))),
        h('div', { class: 'sd-verdict ' + (s.honest ? 'is-truth' : 'is-lie'), text: verdict })));
    box.classList.remove('leaving', 'revealed');
    box.dataset.result = s.honest ? 'truth' : 'lie';
    box.hidden = false;
    play('drumroll');
    sdTimers.push(setTimeout(() => {
      box.classList.add('revealed');
      play(s.honest ? 'truth' : 'busted');
      if (s.honest) setTimeout(() => play('ch-' + s.claim), 450);
      if (!s.honest) buzz([80, 40, 120]);
    }, 1900));
  }
  let introTimer;
  function roundIntro(v) {
    const el = $('#intro');
    el.querySelector('.intro-kicker').textContent = v.round === 1 ? 'وزّعنا الكروت' : 'النقاط محفوظة، والكروت جديدة';
    el.querySelector('.intro-title').textContent = `الجولة ${ar(v.round)}`;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(introTimer);
    introTimer = setTimeout(() => el.classList.remove('on'), 2300);
  }

  function confetti() {
    const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    const items = ['🪙', '🪙', '🃏', '✨', '🎭'];
    for (let i = 0; i < 36; i++) {
      box.append(h('span', {
        text: items[Math.floor(Math.random() * items.length)],
        style: `--x:${(Math.random() * 100).toFixed(1)}vw;--t:${(2.2 + Math.random() * 2).toFixed(2)}s;--d:${(Math.random() * 0.9).toFixed(2)}s;--r:${Math.round(Math.random() * 720 - 360)}deg`,
      }));
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 5500);
  }

  // الكرت يميل مع الماوس (بالكمبيوتر بس)
  function bindTilt() {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const hand = $('#hand');
    hand.addEventListener('pointermove', (e) => {
      const c = e.target.closest('.card.big');
      if (!c) return;
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `perspective(700px) rotateY(${(x * 16).toFixed(1)}deg) rotateX(${(-y * 16).toFixed(1)}deg) translateY(-6px)`;
    });
    hand.addEventListener('pointerout', (e) => {
      const c = e.target.closest('.card.big');
      if (c && !c.contains(e.relatedTarget)) c.style.transform = '';
    });
  }

  /* ---------- مؤثرات ---------- */
  let popTimer;
  function popUp(entry) {
    const p = $('#pop');
    const icon = { truth: '😇', lie: '🤥', out: '💀', win: '🏆' }[entry.kind] || '';
    p.replaceChildren(h('span', { class: 'pop-icon', text: icon }), h('span', { class: 'pop-text', text: entry.text }));
    p.dataset.kind = entry.kind;
    p.classList.remove('on');
    void p.offsetWidth;
    p.classList.add('on');
    clearTimeout(popTimer);
    popTimer = setTimeout(() => p.classList.remove('on'), 2200);
  }

  function showEmote(pid, e) {
    const anchor = pid === S.me ? $('#me') : document.querySelector(`.seat[data-pid="${CSS.escape(pid)}"]`);
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const f = h('div', { class: 'float-emote', text: e, style: `left:${r.left + r.width / 2}px;top:${r.top + 10}px` });
    document.body.append(f);
    setTimeout(() => f.remove(), 1600);
  }

  function tickTimer() {
    const fill = $('#timer-fill');
    if (fill) {
      const left = Math.max(0, S.deadline - Date.now());
      const frac = S.total ? left / S.total : 0;
      fill.style.transform = `scaleX(${frac})`;
      fill.classList.toggle('low', frac < 0.3);
    }
    requestAnimationFrame(tickTimer);
  }

  /* ---------- القوانين ---------- */
  function buildRules() {
    const body = $('#rules-body');
    body.append(
      h('p', { class: 'rules-lede', text: 'كل واحد يبدأ بكرتين مقلوبين ودينارين. الكرتين هم أرواحك: إذا انكشفوا الاثنين تطلع من اللعبة. آخر واحد يبقى معه كرت يكسب.' }),
      h('h3', { text: 'الشخصيات' }),
      h('div', { class: 'rules-cards' }, CHAR_IDS.map((ch) => bigLike(ch))),
      h('h3', { text: 'حسبة الكروت' }),
      h('div', { id: 'rules-count', class: 'rules-count' }),
      h('h3', { text: 'الحركات' }),
      h('ul', { class: 'rules-actions' }, Object.values(ACTIONS).map((A) =>
        h('li', null,
          h('b', { text: `${A.icon} ${A.name}` }),
          ` ${A.desc}. `,
          A.claim ? `تدّعي إنك ${CHARS[A.claim].name}.` : 'ما تحتاج تدّعي شي.',
          A.blockers ? ` يصدّها: ${A.blockers.map((b) => CHARS[b].name).join(' أو ')}.` : ''))),
      h('h3', { text: 'الكذب والتكذيب' }),
      h('ul', { class: 'rules-list' },
        h('li', { text: 'تقدر تدّعي أي شخصية حتى لو ما هي معك.' }),
        h('li', { text: 'أي أحد يقدر يقول «كذّاب!». بعدها تجي الصملة: المدّعي يصمل إن معه الكرت، ولا ينسحب (تبطل حركته ويدفع دينار للي كذّبه، وما يخسر كرت).' }),
        h('li', { text: 'إذا صمل، اللي كذّبه يقرر: يكشف الورق، ولا يتراجع (يدفع دينار للي صمل وحركته تمشي). يعني تقدر تصمل وأنت كذّاب وتخوّفه.' }),
        h('li', { text: 'إذا انكشف الورق وطلع المدّعي كذاب، يكشف كرت وتبطل حركته.' }),
        h('li', { text: 'وإذا طلع صادق، اللي كذّبه يكشف كرت، والصادق يبدّل كرته اللي بيّنها بكرت جديد من الكومة.' }),
        h('li', { text: 'الصدّ نفسه ادّعاء، يعني تقدرون تكذّبون اللي صدّ.' }),
        h('li', { text: 'العطيّة: دينارين من بيت المال. أي أحد يقدر يردّها لو قال إنه الشيخ.' }),
        h('li', { text: 'إذا بدأ دورك ومعك ١٠ دنانير أو أكثر، لازم تاخذ ثأرك.' }),
        h('li', { text: 'الكروت تتوزع عشوائي دايم، محد يختار كرته. وفي جولة الاثنين كل واحد يبدأ بدينار بس.' }),
        h('li', { text: 'صاحب الغرفة يختار قبل البداية: الكروت اللي تطيح ترجع للكومة وتنخلط (ممكن تنسحب من جديد)، أو تطلع من اللعب نهائيًا (الكلاسيكي).' }),
        h('li', { text: 'الكومة دايم بالتساوي: من ٢ لين ٦ لاعبين فيها ٣ نسخ من كل شخصية (١٥ كرت)، ولـ ٧ أو ٨ لاعبين ٤ نسخ (٢٠ كرت).' })),
      h('h3', { text: 'الكيبورد' }),
      h('p', { class: 'rules-keys', text: 'الأرقام ١ إلى ٤ للحركات (وفي نافذة «ادّعِ» للشخصيات)، C للتكذيب، B و N للصدّ، P للتمرير، Esc يسكّر النوافذ.' })
    );
  }

  // كم نسخة من كل شخصية في هالجولة، وكم طاح منها قدام الكل
  function renderCount(v) {
    const box = $('#rules-count');
    if (!box) return;
    const inGame = v && v.phase !== 'lobby';
    if (!inGame) {
      box.replaceChildren(h('p', { class: 'rules-lede', text: 'لين ٦ لاعبين: ٣ نسخ من كل شخصية. ٧ أو ٨ لاعبين: ٤ نسخ. وإذا بدأت الجولة تشوف هنا كم طاح من كل شخصية.' }));
      return;
    }
    const dead = {};
    v.players.forEach((p) => p.cards.forEach((c) => { if (c.out) dead[c.ch] = (dead[c.ch] || 0) + 1; }));
    if (v.settings && v.settings.recycle !== false) {
      const times = (n) => (n === 0 ? '٠' : n === 1 ? 'مرة' : n === 2 ? 'مرتين' : `${ar(n)} ${n <= 10 ? 'مرات' : 'مرة'}`);
      box.replaceChildren(
        h('p', { class: 'rules-lede', text: `في هالجولة: ${ar(v.copies)} نسخ من كل شخصية (${ar(v.copies * 5)} كرت). الوضع: الكروت اللي تطيح ترجع للكومة ♻️، يعني ممكن أحد يسحبها من جديد. فالحسبة هنا كم مرة طاحت كل شخصية، مو كم باقي.` }),
        h('table', { class: 'count-table' },
          h('thead', null, h('tr', null, h('th', { text: 'الشخصية' }), h('th', { text: 'طاحت في هالجولة' }))),
          h('tbody', null, CHAR_IDS.map((ch) => h('tr', null,
            h('td', { text: `${CHARS[ch].icon} ${CHARS[ch].name}` }),
            h('td', { text: times(dead[ch] || 0) }))))));
      return;
    }
    box.replaceChildren(
      h('p', { class: 'rules-lede', text: `في هالجولة: ${ar(v.copies)} نسخ من كل شخصية (${ar(v.copies * 5)} كرت). الوضع الكلاسيكي: الكرت اللي يطيح ما يرجع.` }),
      h('table', { class: 'count-table' },
        h('thead', null, h('tr', null, h('th', { text: 'الشخصية' }), h('th', { text: 'طاح' }), h('th', { text: 'باقي في اللعب' }))),
        h('tbody', null, CHAR_IDS.map((ch) => {
          const d = dead[ch] || 0;
          return h('tr', { class: d >= v.copies ? 'all-dead' : '' },
            h('td', { text: `${CHARS[ch].icon} ${CHARS[ch].name}` }),
            h('td', { text: ar(d) }),
            h('td', { text: ar(v.copies - d) }));
        }))));
  }

  function openRules() { renderCount(S.view); $('#rules').hidden = false; $('#rules [data-close]').focus(); }
  function closeRules() { $('#rules').hidden = true; }

  /* ---------- الأحداث ---------- */
  function bind() {
    const nameIn = $('#in-name');
    const codeIn = $('#in-code');
    nameIn.value = store.get(KEYS.name) || '';
    codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 4); });

    const needName = () => {
      const n = nameIn.value.trim();
      if (!n) { $('#home-msg').textContent = 'اكتب اسمك أول.'; nameIn.focus(); return null; }
      store.set(KEYS.name, n);
      return n;
    };

    $('#btn-create').addEventListener('click', () => {
      const name = needName();
      if (!name) return;
      $('#home-msg').textContent = '';
      store.del(KEYS.host);
      startHost({ code: makeCode(), token: rid(), pid: 'p_' + rid(6), name, host: true, at: Date.now() }, false);
    });

    $('#home-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = needName();
      if (!name) return;
      const code = codeIn.value.trim();
      if (!/^\d{4}$/.test(code)) { $('#home-msg').textContent = 'رقم الغرفة ٤ أرقام.'; codeIn.focus(); return; }
      $('#home-msg').textContent = '';
      const old = store.get(KEYS.session);
      const token = old && old.code === code && !old.host ? old.token : rid();
      startClient({ code, token, name, host: false, at: Date.now() });
    });

    $('#btn-cancel').addEventListener('click', () => { store.del(KEYS.session); goHome(); });
    document.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', leave));

    $('#btn-copy').addEventListener('click', async () => {
      const link = inviteLink();
      try { await navigator.clipboard.writeText(link); toast('نسخت الرابط ✅'); }
      catch (_) { prompt('انسخ الرابط:', link); }
    });

    $('#btn-start').addEventListener('click', () => act({ op: 'start' }));
    $('#btn-bot').addEventListener('click', addBot);
    $('#btn-board').addEventListener('click', () => (S.view && S.view.phase === 'over' ? buildOverSheet(S.view, 'over:' + S.view.round) : openBoard()));
    bindTilt();
    document.querySelectorAll('#wait-settings input[name=mode]').forEach((r) => r.addEventListener('change', () => {
      if (r.checked) act({ op: 'settings', settings: { recycle: r.value === 'recycle' } });
    }));

    $('#btn-sound').addEventListener('click', () => {
      store.set(KEYS.mute, !store.get(KEYS.mute));
      syncSoundBtn();
    });


    document.querySelectorAll('[data-open="rules"]').forEach((b) => b.addEventListener('click', openRules));
    $('#rules [data-close]').addEventListener('click', closeRules);
    $('#rules').addEventListener('click', (e) => { if (e.target.id === 'rules') closeRules(); });
    $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet' && $('#sheet').dataset.dismissable) closeSheet(); });

    $('#emotes').replaceChildren(...EMOTES.map((e) => h('button', { class: 'emote', type: 'button', 'aria-label': 'تفاعل ' + e, onclick: () => { sendEmote(e); $('#emotes').hidden = true; } }, e)));
    $('#btn-emote').addEventListener('click', () => { $('#emotes').hidden = !$('#emotes').hidden; });

    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea')) return;
      if (e.key === 'Escape') {
        if (!$('#rules').hidden) return closeRules();
        if (!$('#sheet').hidden && $('#sheet').dataset.dismissable) return closeSheet();
        return;
      }
      if (document.body.dataset.screen !== 'table' || e.ctrlKey || e.metaKey || e.altKey) return;
      const map = { c: 'challenge', 'ؤ': 'challenge', p: 'pass', 'ح': 'pass', b: 'block', 'لا': 'block', n: 'block2', 'ى': 'block2' };
      let key = map[e.key.toLowerCase()];
      if (!key && /^[1-7١-٧]$/.test(e.key)) key = String('١٢٣٤٥٦٧'.includes(e.key) ? '١٢٣٤٥٦٧'.indexOf(e.key) + 1 : e.key);
      if (!key) return;
      const scope = $('#sheet').hidden ? document : $('#sheet');
      const btn = scope.querySelector(`[data-key="${key}"]:not([disabled])`);
      if (btn) { e.preventDefault(); btn.click(); }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && document.body.dataset.screen === 'table') keepAwake();
    });
  }

  /* ---------- البداية ---------- */
  // المجلس في نص الجلسة: زولية سدو، ونار، ودلّة وفناجين، وكومة الكروت
  const MAJLIS = `<svg viewBox="0 0 300 170" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="mj-glow"><stop offset="0" stop-color="#FFB04A" stop-opacity=".6"/><stop offset="1" stop-color="#FFB04A" stop-opacity="0"/></radialGradient>
      <radialGradient id="mj-coal"><stop offset="0" stop-color="#FFD27A"/><stop offset=".5" stop-color="#E2552B"/><stop offset="1" stop-color="#5a1a10"/></radialGradient>
      <pattern id="mj-sadu" width="24" height="14" patternUnits="userSpaceOnUse">
        <rect width="24" height="14" fill="#9E2A2B"/><path d="M0 14 L6 7 L12 14 L18 7 L24 14" fill="none" stroke="#F3E6CF" stroke-width="2"/><path d="M12 1 L15 4 L12 7 L9 4 Z" fill="#1E0A0B"/>
      </pattern>
      <pattern id="mj-in" width="18" height="18" patternUnits="userSpaceOnUse">
        <rect width="18" height="18" fill="#5A1E22"/><path d="M9 2 L16 9 L9 16 L2 9 Z" fill="none" stroke="#7a2a2e" stroke-width="1.4"/><circle cx="9" cy="9" r="1.5" fill="#C9962B" opacity=".55"/>
      </pattern>
    </defs>
    <ellipse class="mj-halo" cx="150" cy="96" rx="150" ry="74" fill="url(#mj-glow)"/>
    <ellipse cx="150" cy="106" rx="134" ry="55" fill="#120507" opacity=".55"/>
    <ellipse cx="150" cy="98" rx="134" ry="55" fill="url(#mj-sadu)"/>
    <ellipse cx="150" cy="98" rx="114" ry="43" fill="url(#mj-in)"/>
    <ellipse cx="150" cy="98" rx="106" ry="38" fill="none" stroke="#E8B04A" stroke-width="1.4" stroke-dasharray="2 5" opacity=".75"/>
    <g fill="#F3E6CF" opacity=".9">${Array.from({ length: 22 }, (_, k) => { const a = (k / 22) * Math.PI * 2; return `<rect x="${(150 + Math.cos(a) * 136 - 1).toFixed(1)}" y="${(98 + Math.sin(a) * 57 - 3).toFixed(1)}" width="2" height="6" transform="rotate(${(a * 180 / Math.PI + 90).toFixed(0)} ${(150 + Math.cos(a) * 136).toFixed(1)} ${(98 + Math.sin(a) * 57).toFixed(1)})"/>`; }).join('')}</g>
    <ellipse cx="150" cy="110" rx="26" ry="8" fill="#1E0A0B" opacity=".6"/>
    <ellipse cx="150" cy="107" rx="20" ry="5.5" fill="url(#mj-coal)" class="mj-coal"/>
    <path d="M130 110 L170 104 M132 104 L168 111" stroke="#3a2418" stroke-width="4.5" stroke-linecap="round"/>
    <g class="mj-flame">
      <path d="M134 106 Q131 88 141 79 Q141 89 147 85 Q145 70 156 60 Q158 79 164 81 Q171 90 166 106 Z" fill="#F07A35"/>
      <path class="mj-flame2" d="M139 106 Q138 92 146 86 Q149 94 153 90 Q153 80 159 74 Q161 88 163 92 Q165 100 161 106 Z" fill="#F9A94B"/>
      <path class="mj-flame3" d="M144 106 Q144 96 150 90 Q154 98 157 96 Q159 101 157 106 Z" fill="#FFE59A"/>
    </g>
    <g transform="translate(204 66)">
      <path class="mj-steam" d="M8 -4 Q2 -14 9 -22 Q15 -30 8 -40" stroke="#F3E6CF" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M0 38 Q-2 22 5 15 Q0 8 7 4 L15 4 Q22 8 17 15 Q24 22 22 38 Z" fill="#E8B04A"/>
      <path d="M7 4 Q11 -6 15 4" fill="#C9962B"/><circle cx="11" cy="-2" r="2.2" fill="#E8B04A"/>
      <path d="M4 20 Q-8 16 -13 4 Q-6 11 3 14" fill="#E8B04A"/>
      <path d="M20 12 Q29 12 29 21 Q29 30 22 32" stroke="#C9962B" stroke-width="2.6" fill="none"/>
      <path d="M2 26 H20" stroke="#9c6a16" stroke-width="1.6"/>
      <ellipse cx="11" cy="39" rx="12" ry="2.6" fill="#9c6a16"/>
    </g>
    <g transform="translate(238 98)">
      <path class="mj-steam s2" d="M5 -2 Q1 -9 6 -15 Q10 -21 5 -28" stroke="#F3E6CF" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <path d="M0 0 L11 0 L9 8 L2 8 Z" fill="#F3E6CF"/><path d="M1 2 H10" stroke="#C9962B" stroke-width="1.2"/>
      <path d="M-10 10 L1 10 L-1 18 L-8 18 Z" fill="#F3E6CF"/><path d="M-9 12 H0" stroke="#C9962B" stroke-width="1.2"/>
    </g>
    <g transform="translate(70 92)">
      <ellipse cx="18" cy="16" rx="18" ry="5" fill="#C9962B"/>
      <path d="M4 15 Q8 6 18 6 Q28 6 32 15" fill="#E8B04A"/>
      <g fill="#7a3a1e"><ellipse cx="12" cy="11" rx="3" ry="2"/><ellipse cx="19" cy="9" rx="3" ry="2"/><ellipse cx="25" cy="12" rx="3" ry="2"/><ellipse cx="17" cy="13" rx="3" ry="2"/></g>
    </g>
    <g transform="translate(96 60) rotate(-10)">
      <rect x="0" y="0" width="26" height="36" rx="3" fill="#9E2A2B" stroke="#E8B04A" stroke-width="1.2"/>
      <rect x="4" y="-3" width="26" height="36" rx="3" fill="#211A3A" stroke="#E8B04A" stroke-width="1.2"/>
      <circle cx="17" cy="15" r="6" fill="#9E2A2B" stroke="#E8B04A" stroke-width="1"/>
    </g>
  </svg><div class="embers">${'<i></i>'.repeat(10)}</div>`;

  function bindFace() {
    const btn = $('#home-face');
    const box = $('#home-picker');
    const paint = () => btn.replaceChildren(window.Faces.el(window.Faces.get(), $('#in-name').value || '؟'));
    paint();
    btn.addEventListener('click', () => {
      box.hidden = !box.hidden;
      btn.setAttribute('aria-expanded', String(!box.hidden));
      if (!box.hidden) window.Faces.picker(box, () => paint());
    });
    $('#in-name').addEventListener('input', () => { if (!window.Faces.get()) paint(); });
  }

  function boot() {
    $('.majlis').innerHTML = MAJLIS;
    bindFace();
    // مروحة الكروت في الصفحة الأولى
    document.querySelectorAll('.fan-card[data-ch]').forEach((el) => { el.replaceChildren(artOf(el.dataset.ch)); });
    buildRules();
    bind();
    syncSoundBtn();
    requestAnimationFrame(tickTimer);

    const params = new URLSearchParams(location.search);
    const roomParam = (params.get('room') || '').replace(/\D/g, '').slice(0, 4);
    if (roomParam) $('#in-code').value = roomParam;

    const sess = store.get(KEYS.session);
    const fresh = sess && Date.now() - (sess.at || 0) < SIX_HOURS;
    if (fresh && (!roomParam || roomParam === sess.code)) {
      if (sess.host) startHost(sess, true);
      else startClient(sess);
      return;
    }
    show('home');
    if (roomParam) {
      $('#home-msg').textContent = `أنت مدعو لغرفة ${roomParam}. اكتب اسمك واضغط ادخل.`;
      $('#in-name').focus();
    }
  }

  boot();
})();
