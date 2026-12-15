/* البلوت — الغرفة والحاسبة والدكّة.
   جهاز صاحب الغرفة يمسك الحالة، والباقين يشوفونها كاملة (ما فيها أسرار في وضع الحاسبة). */
(function () {
  'use strict';

  const C = window.BalootCore;
  const ar = C.ar;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // الجلسة لكل تبويب (sessionStorage)، والاسم والصوت وآخر جلسة للجهاز كله (localStorage)
  const KEYS = { session: 'baloot.session', host: 'baloot.host', last: 'baloot.last', name: 'diwaniya.name', mute: 'diwaniya.mute' };
  const PER_TAB = new Set([KEYS.session, KEYS.host]);
  const area = (k) => (PER_TAB.has(k) ? sessionStorage : localStorage);
  const store = {
    get(k) { try { return JSON.parse(area(k).getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { area(k).setItem(k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { area(k).removeItem(k); } catch (_) {} },
  };
  const HALF_DAY = 12 * 3600 * 1000;
  const rid = (n = 12) =>
    Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

  /* ============ الغرفة (تشتغل عند صاحب الغرفة بس) ============ */
  const P = window.BalootPlay;
  // كم ينتظر البرنامج قبل ما يلعب عن اللاعب (بالملّي ثانية)
  const LIMIT = { bid1: 30000, bid2: 30000, double: 15000, play: 45000 };
  const AWAY_WAIT = 9000;
  // للتجربة بس: ?fast=1 يسرّع البوتات والوقفات
  const SPEED = /[?&]fast=1/.test(location.search) ? 0.12 : 1;
  const SNAP_KEYS = ['players', 'hostId', 'phase', 'mode', 'teams', 'bench', 'streak', 'seatedAt', 'sakkaNo', 'scores', 'hands', 'sakkas', 'stats', 'pending', 'winner', 'seq', 'last', 'dealer', 'dealNo', 'deal'];

  class Room {
    constructor(s) {
      const src = s ? JSON.parse(JSON.stringify(s)) : {};
      delete src.g; delete src.seats; delete src.clock;
      Object.assign(this, {
        players: [], hostId: null, phase: 'lobby', mode: 'play',
        teams: [[null, null], [null, null]], bench: [], streak: { team: null, n: 0 }, seatedAt: {}, sakkaNo: 0,
        scores: [0, 0], hands: [], sakkas: [], stats: {}, pending: null, winner: null, seq: 0, last: null,
        dealer: null, dealNo: 0, deal: null, clock: null,
      }, src);
      if (this.deal) this.deal = new P.Hand({ restore: this.deal });
      // رجعنا من نسخة ما فيها الورق: نوزّع من جديد
      if (!this.deal && this.mode === 'play' && this.phase === 'play') this.newDeal();
    }
    snapshot() {
      const o = {};
      for (const k of SNAP_KEYS) o[k] = this[k];
      return JSON.parse(JSON.stringify(o));
    }

    /* ---- اللعب الكامل ---- */
    // المقاعد بترتيب اللعب: فريق، خصم، خوي، خصم (عكس عقارب الساعة)
    seats() { return [this.teams[0][0], this.teams[1][0], this.teams[0][1], this.teams[1][1]]; }
    seatOf(id) { return this.seats().indexOf(id); }
    // مين يلعب المقعد: بوت (أو لاعب بالاسم بدون جوال)، لاعب حاضر، أو لاعب طاح نته
    ctl(seat) {
      const p = this.p(this.seats()[seat]);
      if (!p || p.bot || p.local) return 'bot';
      return p.connected ? 'human' : 'away';
    }
    playing() { return this.mode === 'play' && this.phase === 'play' && this.deal; }
    newDeal() {
      this.dealer = this.dealer == null ? Math.floor(Math.random() * 4) : (this.dealer + 1) % 4;
      this.deal = new P.Hand({ dealer: this.dealer, scores: this.scores });
      this.deal.no = ++this.dealNo;
      this.clock = null;
    }
    // لما تخلص التوزيعة: تنكتب في الورقة مثل الحاسبة بالضبط
    afterDeal() {
      const d = this.deal;
      if (!d || d.phase !== 'done' || d.recorded) return;
      d.recorded = true;
      this.doneAt = Date.now();
      const r = d.result;
      if (r.error) { this.mark('dealErr', { msg: r.error }); return; }
      this.hands.push({ h: r.h, points: r.points, lines: r.lines, outcome: r.outcome, winner: r.winner, qahwa: r.qahwa, by: 'الطاولة', abnat: r.abnat });
      this.scores = [this.scores[0] + r.points[0], this.scores[1] + r.points[1]];
      const w = r.qahwa ? r.winner : C.sakkaWinner(this.scores);
      if (w != null) this.finishSakka(w);
      this.mark('hand', { outcome: r.outcome, double: r.h.double, baloot: r.h.baloot != null, qahwa: r.qahwa, end: w != null, auto: true });
    }
    // مين لازم يتحرك الحين، وكم ننتظره
    actor() {
      const d = this.deal;
      if (!this.playing()) return null;
      const base = [d.no, d.phase, d.turn, d.dbl.team, d.dbl.level, d.tricks.length, d.trick.length];
      if (d.phase === 'redeal') return { k: base.join('|'), wait: 2200 };
      if (d.phase === 'trickEnd') return { k: base.join('|'), wait: d.tricks.length === 7 ? 1900 : 1350 };
      if (d.phase === 'done') return { k: base.join('|'), wait: 12000 };
      const seats = d.phase === 'double' ? [d.dbl.team, d.dbl.team + 2] : [d.turn];
      const ctl = seats.map((s) => this.ctl(s));
      const k = base.concat(ctl).join('|');
      if (ctl.includes('human')) return { k, seats, human: true, wait: LIMIT[d.phase] || 30000 };
      if (ctl.includes('away')) return { k, seats, human: true, wait: AWAY_WAIT };
      return { k, seats, bot: true, wait: 700 + Math.random() * 900 };
    }
    tickClock(now) {
      const a = this.actor();
      if (!a) { this.clock = null; return; }
      if (!a.human) a.wait *= SPEED;
      if (!this.clock || this.clock.k !== a.k) this.clock = { k: a.k, seats: a.seats || [], human: !!a.human, bot: !!a.bot, total: Math.round(a.wait), until: now + a.wait };
    }
    // الحركة التلقائية: بوت يلعب، أو الوقت خلص، أو ننتقل للأكلة/التوزيعة الجاية
    autoRun(k) {
      if (!this.clock || this.clock.k !== k || !this.playing()) return false;
      const d = this.deal;
      const isBot = (s) => this.ctl(s) === 'bot';
      const realBot = (s) => { const p = this.p(this.seats()[s]); return !!(p && p.bot); };
      switch (d.phase) {
        case 'redeal': this.newDeal(); return true;
        case 'trickEnd': d.collect(); break;
        case 'done': this.newDeal(); return true;
        case 'bid1':
        case 'bid2': {
          const s = d.turn;
          const b = isBot(s) ? P.botBid(d, s) : { bid: 'pass' };
          d.bid(s, b.bid, b.suit);
          break;
        }
        case 'double': {
          const s = d.dbl.team;
          d.double(s, this.clock.bot ? P.botDouble(d, s) : false);
          break;
        }
        case 'play': {
          const s = d.turn;
          if (realBot(s)) {
            const q = P.botQaid(d, s);
            if (q) { d.callQaid(s, q); break; }
          }
          const m = P.botPlay(d, s, realBot(s));
          d.play(s, m.card, isBot(s) ? m : { declare: true });
          break;
        }
        default: return false;
      }
      this.clock = null;
      this.afterDeal();
      return true;
    }
    p(id) { return this.players.find((x) => x.id === id); }
    seated() { return [...this.teams[0], ...this.teams[1]].filter(Boolean); }
    teamOf(id) { return this.teams[0].includes(id) ? 0 : this.teams[1].includes(id) ? 1 : -1; }
    // المقاعد بالتناوب: فريق ١، فريق ٢، فريق ١، فريق ٢ — عشان الخوي يقابل خويه
    placeNew(id) {
      if (this.phase === 'lobby') {
        for (const [t, i] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          if (!this.teams[t][i]) { this.teams[t][i] = id; this.seatedAt[id] = this.sakkaNo; return; }
        }
      }
      this.bench.push(id);
    }
    uniqueName(name) {
      let n = String(name || '').trim().slice(0, 16) || 'لاعب';
      const base = n;
      let k = 2;
      while (this.players.some((x) => x.name === n)) n = `${base} ${ar(k++)}`;
      return n;
    }
    addPlayer(id, name, token, local) {
      if (this.players.length >= 8) throw new Error('full');
      const p = { id, name: this.uniqueName(name), token, connected: !local, local: !!local };
      this.players.push(p);
      this.placeNew(id);
      return p;
    }
    removeFrom(id) {
      for (const t of this.teams) { const i = t.indexOf(id); if (i >= 0) t[i] = null; }
      this.bench = this.bench.filter((x) => x !== id);
    }
    pos(id) {
      for (let t = 0; t < 2; t++) { const i = this.teams[t].indexOf(id); if (i >= 0) return { t, i }; }
      const b = this.bench.indexOf(id);
      return b >= 0 ? { b } : null;
    }
    put(pos, id) {
      if (pos.t != null) this.teams[pos.t][pos.i] = id;
      else this.bench[pos.b] = id;
    }
    mark(kind, extra) { this.seq++; this.last = Object.assign({ kind, seq: this.seq }, extra || {}); }

    apply(pid, m) {
      const me = this.p(pid);
      if (!me) return 'مو لاعب في الغرفة';
      const host = pid === this.hostId;
      const inTeam = this.teamOf(pid) >= 0;
      switch (m.op) {
        case 'swap': {
          if (!host) return 'بس صاحب الغرفة يرتّب';
          const a = this.pos(m.a);
          const b = m.seat ? { t: m.seat.t, i: m.seat.i } : this.pos(m.b);
          if (!a || !b) return 'اختيار غلط';
          const other = b.t != null ? this.teams[b.t][b.i] : this.bench[b.b];
          this.put(a, other || null);
          this.put(b, m.a);
          this.bench = this.bench.filter(Boolean);
          if (b.t != null) this.seatedAt[m.a] = this.sakkaNo;
          if (other && a.t != null) this.seatedAt[other] = this.sakkaNo;
          // فريق تغيّر واحد منه: سلسلة فوزه تنتهي
          if (this.streak.team != null && (a.t === this.streak.team || b.t === this.streak.team) && a.t !== b.t) this.streak = { team: null, n: 0 };
          this.mark('seats');
          return null;
        }
        case 'shuffle': {
          if (!host) return 'بس صاحب الغرفة يخلّط';
          if (this.phase === 'play' && (this.hands.length || this.mode === 'play')) return 'خلّطوا بعد ما تخلص الصكّة';
          const ids = this.seated();
          for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
          const slots = [[0, 0], [1, 0], [0, 1], [1, 1]];
          this.teams = [[null, null], [null, null]];
          ids.forEach((id, k) => { const [t, i] = slots[k]; this.teams[t][i] = id; });
          this.streak = { team: null, n: 0 };
          this.mark('shuffle');
          return null;
        }
        case 'addLocal': {
          if (!host) return 'بس صاحب الغرفة يضيف';
          if (this.players.length >= 8) return 'الغرفة فيها ٨';
          const p = this.addPlayer('l_' + rid(6), m.name, null, true);
          this.mark('join', { id: p.id });
          return null;
        }
        case 'addBot': {
          if (!host) return 'بس صاحب الغرفة يضيف';
          if (this.players.length >= 8) return 'الغرفة فيها ٨';
          const names = ['أبو سعد', 'الشايب', 'بو ناصر', 'القرم', 'أبو شهاب', 'ولد الحارة', 'أبو ريان', 'الذيب'];
          const free = names.filter((n) => !this.players.some((x) => x.name === n + ' 🤖'));
          const p = this.addPlayer('b_' + rid(6), (free[0] || 'بوت') + ' 🤖', null, true);
          p.bot = true;
          this.mark('join', { id: p.id });
          return null;
        }
        case 'kick': {
          if (!host || m.id === this.hostId) return 'ما تقدر';
          if (this.phase !== 'lobby' && this.teamOf(m.id) >= 0) return 'بدّله بواحد من الدكّة أول';
          this.removeFrom(m.id);
          this.players = this.players.filter((x) => x.id !== m.id);
          this.mark('kick');
          return null;
        }
        case 'start': {
          if (!host) return 'بس صاحب الغرفة يبدأ';
          if (this.phase !== 'lobby') return null;
          if (this.seated().length < 4) return 'نبي ٤ على الطاولة';
          this.phase = 'play';
          this.scores = [0, 0];
          this.hands = [];
          this.seated().forEach((id) => { if (this.seatedAt[id] == null) this.seatedAt[id] = this.sakkaNo; });
          if (this.mode === 'play') { this.dealer = null; this.newDeal(); }
          this.mark('start');
          return null;
        }
        case 'hand': {
          if (this.phase !== 'play') return 'الصكّة مو شغالة';
          if (this.mode === 'play') return 'الحساب تلقائي في اللعب الكامل';
          if (!inTeam && !host) return 'بس اللي على الطاولة يسجّلون';
          const h = Object.assign({}, m.h);
          if (h.mode === 'sun' && h.double > 1 && h.double < 5 && !C.sunDoubleAllowed(this.scores, h.buyer)) {
            return 'دبل الصن: لازم اللي يدبّل تحت ١٠٠ والمشتري فوق ١٠٠';
          }
          const r = C.scoreHand(h);
          if (r.error) return r.error;
          this.hands.push({ h, points: r.points, lines: r.lines, outcome: r.outcome, winner: r.winner, qahwa: r.qahwa, by: me.name });
          this.scores = [this.scores[0] + r.points[0], this.scores[1] + r.points[1]];
          let w = r.qahwa ? r.winner : C.sakkaWinner(this.scores);
          if (w != null) this.finishSakka(w);
          this.mark('hand', { outcome: r.outcome, double: h.double, baloot: h.baloot != null, qahwa: r.qahwa, end: w != null });
          return null;
        }
        case 'undo': {
          if (!inTeam && !host) return 'بس اللي على الطاولة';
          if (this.mode === 'play') return 'ما فيه تراجع في اللعب الكامل';
          if ((this.phase !== 'play' && this.phase !== 'end') || !this.hands.length) return 'ما فيه شي ترجع عنه';
          const x = this.hands.pop();
          this.scores = [this.scores[0] - x.points[0], this.scores[1] - x.points[1]];
          this.phase = 'play';
          this.pending = null;
          this.winner = null;
          this.mark('undo', { by: me.name });
          return null;
        }
        case 'next': {
          if (this.phase !== 'end') return null;
          if (!inTeam && !host) return 'بس اللي على الطاولة';
          const w = this.winner;
          const teams = JSON.parse(JSON.stringify(this.teams));
          this.tally(w, teams);
          this.sakkas.push({ teams, winner: w, scores: this.scores.slice(), hands: this.hands.length, ev: this.pending.ev });
          this.teams = this.pending.st.teams;
          this.bench = this.pending.st.bench;
          this.streak = this.pending.st.streak;
          this.seatedAt = this.pending.st.seatedAt;
          this.sakkaNo = this.pending.st.sakkaNo;
          const ev = this.pending.ev;
          this.pending = null;
          this.winner = null;
          this.scores = [0, 0];
          this.hands = [];
          this.phase = 'play';
          if (this.mode === 'play') this.newDeal();
          this.mark('next', { ev });
          return null;
        }
        case 'setMode': {
          if (!host) return 'بس صاحب الغرفة يختار';
          if (this.phase !== 'lobby') return 'تختارون قبل ما تبدأ الصكّة';
          this.mode = m.mode === 'calc' ? 'calc' : 'play';
          this.mark('mode');
          return null;
        }
        case 'bid':
        case 'double':
        case 'play':
        case 'qaid':
        case 'dealNext': {
          if (!this.playing()) return 'مو وقت اللعب';
          const d = this.deal;
          const seat = this.seatOf(pid);
          if (seat < 0) return 'أنت في الدكّة: تتفرج بس';
          let err = null;
          if (m.op === 'bid') err = d.bid(seat, String(m.b || ''), m.suit ? String(m.suit) : null);
          else if (m.op === 'double') err = d.double(seat, !!m.raise);
          else if (m.op === 'play') err = d.play(seat, String(m.card || ''), { declare: !!m.declare, aka: !!m.aka });
          else if (m.op === 'qaid') err = d.callQaid(seat, String(m.type || ''));
          else if (m.op === 'dealNext') {
            // نخلي النتيجة تبان للكل شوي قبل ما أحد يقلب
            if (d.phase !== 'done' || Date.now() - (this.doneAt || 0) < 4000) return null;
            this.newDeal();
            return null;
          }
          if (err) return err;
          this.clock = null;
          this.afterDeal();
          return null;
        }
        default:
          return 'أمر غير معروف';
      }
    }

    finishSakka(w) {
      this.phase = 'end';
      this.winner = w;
      this.pending = C.rotate({ teams: this.teams, bench: this.bench, streak: this.streak, seatedAt: this.seatedAt, sakkaNo: this.sakkaNo }, w);
    }

    tally(w, teams) {
      const st = (id) => (this.stats[id] = this.stats[id] || { played: 0, won: 0, kaboot: 0, doubles: 0, cur: 0, best: 0, qaid: 0 });
      for (let t = 0; t < 2; t++) {
        for (const id of teams[t]) {
          if (!id) continue;
          const s = st(id);
          s.played++;
          if (t === w) { s.won++; s.cur++; s.best = Math.max(s.best, s.cur); } else s.cur = 0;
          for (const h of this.hands) {
            if (h.winner !== t) continue;
            if (h.outcome === 'kaboot') s.kaboot++;
            if (h.outcome === 'qaid') s.qaid++;
            if (h.h.double > 1) s.doubles++;
          }
        }
      }
    }

    // كل لاعب يشوف ورقه بس
    view(pid) {
      const o = this.snapshot();
      delete o.deal;
      o.seats = this.seats();
      if (this.deal) o.g = this.deal.view(o.seats.indexOf(pid));
      if (this.clock) o.clock = { seats: this.clock.seats, human: this.clock.human, bot: this.clock.bot, total: this.clock.total, left: Math.max(0, Math.round(this.clock.until - Date.now())) };
      return o;
    }
  }

  /* ============ الأصوات ============ */
  // نغمات مصنوعة بالمتصفح + تسجيلات الشباب من مجلد sounds (إذا موجودة)
  let actx;
  const muted = () => !!store.get(KEYS.mute);
  function audio() {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(f, at, dur, o = {}) {
    const c = audio();
    const t = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.14, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  const SYNTH = {
    write() { tone(1400, 0, 0.05, { type: 'triangle', vol: 0.06 }); tone(1800, 0.06, 0.05, { type: 'triangle', vol: 0.05 }); },
    coins() { [0, 0.07, 0.15].forEach((d, i) => tone(2100 + i * 260, d, 0.18, { type: 'triangle', vol: 0.07 })); },
    swap() { tone(420, 0, 0.18, { to: 640, type: 'triangle', vol: 0.08 }); tone(640, 0.16, 0.2, { to: 420, type: 'triangle', vol: 0.07 }); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.35, { type: 'triangle', vol: 0.11 })); },
    undo() { tone(700, 0, 0.12, { to: 380, type: 'sine', vol: 0.08 }); },
    card() { tone(260, 0, 0.05, { to: 140, type: 'triangle', vol: 0.12 }); tone(1900, 0, 0.025, { type: 'square', vol: 0.015 }); },
    sweep() { tone(900, 0, 0.16, { to: 320, type: 'sine', vol: 0.05 }); },
    deal() { for (let i = 0; i < 6; i++) tone(300 + i * 18, i * 0.05, 0.04, { to: 160, type: 'triangle', vol: 0.06 }); },
    ping() { tone(880, 0, 0.1, { type: 'sine', vol: 0.07 }); tone(1320, 0.09, 0.16, { type: 'sine', vol: 0.06 }); },
  };
  let manifest = null;
  fetch('sounds/manifest.json').then((r) => (r.ok ? r.json() : {})).then((m) => { manifest = m || {}; }).catch(() => { manifest = {}; });
  // يشغّل تسجيل الشباب إذا موجود، وإذا لا يرجع false
  function voice(name) {
    const list = manifest && manifest[name];
    if (!list || !list.length || muted()) return false;
    const a = new Audio('sounds/' + list[Math.floor(Math.random() * list.length)]);
    a.play().catch(() => {});
    return true;
  }
  function sfx(name) {
    if (muted()) return;
    try { SYNTH[name] && SYNTH[name](); } catch (_) {}
  }

  /* ============ الواجهة ============ */
  const S = { role: null, net: null, room: null, me: null, v: null, code: null, sel: null, calc: null, lastSeq: 0, conns: new Map(), slow: null };

  function show(id) {
    for (const s of $$('.screen')) s.hidden = s.id !== id;
    window.scrollTo(0, 0);
  }
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function banner(msg) {
    const b = $('#net-banner');
    b.textContent = msg || '';
    b.hidden = !msg;
  }
  function inviteUrl() { return `${location.origin}${location.pathname}?room=${S.code}`; }

  function openSheet(title, html, cls) {
    $('#sheet-title').textContent = title;
    $('#sheet-body').innerHTML = html;
    $('#sheet .sheet-card').className = 'sheet-card ' + (cls || '');
    $('#sheet').hidden = false;
  }
  function closeSheet() { $('#sheet').hidden = true; S.calc = null; S.sheetKind = null; }

  const name = (id) => { const p = S.v && S.v.players.find((x) => x.id === id); return p ? p.name : '—'; };
  const myTeam = () => (S.v ? (S.v.teams[0].includes(S.me) ? 0 : S.v.teams[1].includes(S.me) ? 1 : -1) : -1);
  const teamNames = (t, teams) => (teams || S.v.teams)[t].filter(Boolean).map(name).join(' و') || '—';
  // لنا ولهم من عين اللي يشوف، واللي في الدكّة يشوف الأسماء
  function teamLabel(t) {
    const mt = myTeam();
    if (mt < 0) {
      const first = S.v.teams[t].find(Boolean);
      return first ? 'فريق ' + name(first).replace(/\s*🤖/u, '') : '—';
    }
    return t === mt ? 'لنا' : 'لهم';
  }
  // ترتيب الأعمدة: فريقي أول (يمين)
  const order = () => (myTeam() === 1 ? [1, 0] : [0, 1]);
  const canWrite = () => S.v && (myTeam() >= 0 || S.v.hostId === S.me);
  const isHost = () => S.v && S.v.hostId === S.me;

  function render() {
    const v = S.v;
    if (!v) return;
    $('#room-code').textContent = S.code;
    $('#btn-sound').textContent = muted() ? '🔇' : '🔊';
    const el = $('#room');
    if (v.phase === 'lobby') el.innerHTML = lobbyHtml();
    else if (v.mode === 'play' && v.g) el.innerHTML = gameHtml();
    else el.innerHTML = playHtml();
    if (S.sheetKind === 'qaid' && !(v.g && v.g.canQaid)) closeSheet();
    if (S.sheetKind === 'ledger') openSheet('ورقة الحساب', ledgerHtml(), 'b-ledger-card');
    if (S.sheetKind === 'end' && v.phase !== 'end') closeSheet();
    if (v.phase === 'end' && S.sheetKind !== 'end') openEnd();
    else if (S.sheetKind === 'end') openEnd();
    if (S.sheetKind === 'board') openBoard();
  }

  function seatBtn(t, i) {
    const id = S.v.teams[t][i];
    const sel = S.sel && (S.sel === id);
    const p = id && S.v.players.find((x) => x.id === id);
    const off = p && !p.connected && !p.local;
    return `<button class="b-seat t${t}${sel ? ' sel' : ''}${id ? '' : ' empty'}${id === S.me ? ' me' : ''}" data-seat="${t},${i}" ${id ? `data-pid="${id}"` : ''} type="button">
      ${id ? `<b>${esc(name(id))}</b>${p.local ? '<small>بالاسم</small>' : ''}${off ? '<small class="off">طاح نته 📶</small>' : ''}` : '<span>مقعد فاضي</span>'}
    </button>`;
  }

  function tableHtml() {
    // الخوي يقابل خويه: فريقي تحت وفوق، والخصوم يمين ويسار
    const mt = myTeam() === 1 ? 1 : 0;
    const ot = 1 - mt;
    const meIdx = S.v.teams[mt].indexOf(S.me);
    const bottom = meIdx === 1 ? 1 : 0;
    return `<div class="b-table">
      <div class="b-felt"><span>${teamLabel(mt)}</span><span>${teamLabel(ot)}</span></div>
      <div class="pos top">${seatBtn(mt, 1 - bottom)}</div>
      <div class="pos right">${seatBtn(ot, 0)}</div>
      <div class="pos left">${seatBtn(ot, 1)}</div>
      <div class="pos bottom">${seatBtn(mt, bottom)}</div>
    </div>`;
  }

  function benchHtml() {
    const v = S.v;
    const items = v.bench.map((id, k) => {
      const p = v.players.find((x) => x.id === id);
      const next = k < 2 && v.bench.length >= 2 ? ' next' : k < 1 ? ' next' : '';
      return `<li><button type="button" class="b-bench-p${S.sel === id ? ' sel' : ''}${id === S.me ? ' me' : ''}${next}" data-pid="${id}">
        <i>${ar(k + 1)}</i><b>${esc(p ? p.name : '—')}</b>${p && !p.connected && !p.local ? '<small class="off">📶</small>' : ''}${isHost() && v.phase === 'lobby' && id !== v.hostId ? `<span class="b-kick" data-kick="${id}" role="button" aria-label="طرد">✕</span>` : ''}
      </button></li>`;
    }).join('');
    return `<section class="b-bench">
      <h3>الدكّة ${v.bench.length ? `<small>${ar(v.bench.length)} ينتظرون</small>` : ''}</h3>
      ${v.bench.length ? `<ol>${items}</ol>` : '<p class="b-muted">ما فيه أحد ينتظر. إذا جاء خامس يقعد هنا.</p>'}
    </section>`;
  }

  const wide = () => window.matchMedia('(min-width: 960px)').matches;
  const hasBots = () => S.v.players.some((p) => p.bot);

  function lobbyHtml() {
    const v = S.v;
    const host = isHost();
    const seatedN = v.teams.flat().filter(Boolean).length;
    const four = seatedN === 4;
    return `
      <div class="b-wrap b-grid">
        <div class="b-main">
          <h2 class="wait-title">الطاولة</h2>
          ${host ? '<p class="b-hint">اضغط لاعب وبعدين لاعب ثاني أو مقعد فاضي عشان تبدّلهم.</p>' : ''}
          ${tableHtml()}
          ${benchHtml()}
          ${host ? `
            <form class="b-add" data-form="addLocal">
              <input name="n" maxlength="16" placeholder="أضف لاعب بالاسم (بدون جوال)" aria-label="اسم اللاعب" autocomplete="off">
              <button class="btn btn-ghost" type="submit">أضف</button>
            </form>
            <div class="b-row">
              <button class="btn btn-ghost" type="button" data-act="bot" ${v.players.length >= 8 ? 'disabled' : ''}>أضف بوت 🤖</button>
              <button class="btn btn-ghost" type="button" data-act="shuffle" ${four ? '' : 'disabled'}>🎲 خلّط الفرق</button>
            </div>
            <button class="btn btn-tea btn-big" type="button" data-act="start" ${four ? '' : 'disabled'}>${four ? 'ابدأ الصكّة' : `ننتظر ${ar(4 - seatedN)} على الطاولة…`}</button>
            ${four ? '' : '<p class="wait-note">لحالك؟ أضف بوتات 🤖 وجرّب.</p>'}
          ` : '<p class="wait-note">صاحب الغرفة يرتّب الفرق ويبدأ.</p>'}
        </div>
        <aside class="b-side">
          <div class="ticket"><span>رقم الغرفة</span><strong class="ticket-code" dir="ltr">${S.code}</strong></div>
          <div class="share-row">
            <button class="btn btn-ghost" type="button" data-act="copy">انسخ رابط الدعوة</button>
            <a class="btn btn-mint" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('تعال بلوت 🂡 ' + inviteUrl())}">أرسله واتساب</a>
          </div>
          <fieldset class="settings b-modes" ${host ? '' : 'disabled'}>
            <legend>وش بتلعبون؟</legend>
            <label class="mode"><input type="radio" name="bmode" value="play" ${v.mode === 'play' ? 'checked' : ''}><span class="mode-name">لعب كامل 🂡</span><span class="mode-desc">كل واحد ورقه على جواله، والشراء والدبل والقيد والحساب تلقائي. اللي بالاسم بدون جوال يلعب عنه بوت.</span></label>
            <label class="mode"><input type="radio" name="bmode" value="calc" ${v.mode === 'calc' ? 'checked' : ''}><span class="mode-name">حاسبة بس ✍️</span><span class="mode-desc">تلعبون بورق حقيقي، وواحد يسجّل الأبناط هنا، والحساب والدكّة علينا.</span></label>
          </fieldset>
        </aside>
      </div>`;
  }

  function ledgerHtml() {
    const v = S.v;
    const [a, b] = order();
    const rows = v.hands.map((x, k) => {
      const tag = { kaboot: 'كبوت', qaid: 'قيد', lost: 'خسر', tie: 'تعادل' }[x.outcome] || '';
      const dbl = x.h.double > 1 ? C.DOUBLES.find((d) => d.level === x.h.double).label : '';
      const buyerMark = (t) => (x.h.buyer === t ? '<em title="المشتري">★</em>' : '');
      return `<li class="b-line" data-hand="${k}">
        <span class="b-num${x.winner === a ? ' win' : ''}">${buyerMark(a)}${ar(x.points[a])}</span>
        <span class="b-mid"><small>${C.MODES[x.h.mode].label}${dbl ? ' · ' + dbl : ''}${tag ? ' · ' + tag : ''}</small></span>
        <span class="b-num${x.winner === b ? ' win' : ''}">${buyerMark(b)}${ar(x.points[b])}</span>
      </li>`;
    }).join('');
    return `<section class="b-paper" aria-label="ورقة الحساب">
      <header class="b-paper-head"><span>${esc(teamLabel(a))}</span><span>${esc(teamLabel(b))}</span></header>
      <ol class="b-lines">${rows || '<li class="b-line empty"><span class="b-mid">الورقة فاضية. أول لعبة تنكتب هنا.</span></li>'}</ol>
      <footer class="b-total">
        <span>${ar(v.scores[a])}</span><span class="b-mid"><small>من ${ar(C.TARGET)}</small></span><span>${ar(v.scores[b])}</span>
      </footer>
    </section>`;
  }

  function scoreHead() {
    const v = S.v;
    return `<div class="b-score">${order().map((t) => {
      const pct = Math.min(100, (v.scores[t] / C.TARGET) * 100);
      const crowns = v.streak.team === t && v.streak.n ? '👑'.repeat(v.streak.n) : '';
      return `<div class="b-team t${t}${myTeam() === t ? ' mine' : ''}">
        <div class="b-team-top"><strong>${esc(teamLabel(t))}</strong><span class="b-crowns" title="صكّات ورا بعض">${crowns}</span></div>
        <div class="b-team-names">${esc(teamNames(t))}</div>
        <div class="b-big">${ar(v.scores[t])}</div>
        <div class="b-bar"><i style="width:${pct}%"></i></div>
      </div>`;
    }).join('')}</div>`;
  }

  function playHtml() {
    const v = S.v;
    const host = isHost();
    const botTools = host && hasBots() && v.phase === 'play'
      ? `<div class="b-row b-bot-row">
          <button class="btn btn-ghost" type="button" data-act="botHand">🤖 لعبة عشوائية</button>
          <button class="btn btn-ghost" type="button" data-act="botSakka">⏩ خلّص الصكّة</button>
        </div>` : '';
    return `<div class="b-wrap b-grid">
      <div class="b-main">
        ${scoreHead()}
        ${canWrite() ? `<button class="btn btn-tea btn-big b-write" type="button" data-act="calc" ${v.phase !== 'play' ? 'disabled' : ''}>✍️ سجّل لعبة</button>` : '<p class="wait-note">أنت في الدكّة: تتفرج على الحساب لين يجي دورك.</p>'}
        ${botTools}
        ${ledgerHtml()}
        ${canWrite() && v.hands.length ? '<button class="text-btn" type="button" data-act="undo">↩︎ تراجع عن آخر لعبة</button>' : ''}
      </div>
      <aside class="b-side">
        ${benchHtml()}
        ${host ? `<details class="b-host-tools" ${wide() || S.toolsOpen ? 'open' : ''}><summary>أدوات صاحب الغرفة</summary>
          <p class="b-hint">تبدّل لاعب طاح نته: اضغطه وبعدين اضغط واحد من الدكّة.</p>
          ${tableHtml()}
          <form class="b-add" data-form="addLocal">
            <input name="n" maxlength="16" placeholder="أضف لاعب بالاسم للدكّة" aria-label="اسم اللاعب" autocomplete="off">
            <button class="btn btn-ghost" type="submit">أضف</button>
          </form>
          <button class="btn btn-ghost" type="button" data-act="bot" ${v.players.length >= 8 ? 'disabled' : ''}>أضف بوت للدكّة 🤖</button>
        </details>` : ''}
      </aside>
    </div>`;
  }

  /* ============ الطاولة: اللعب الكامل ============ */
  const SYM = P.SUIT_SYM;
  const RED = { H: 1, D: 1 };
  const COURT = { J: 'ولد', Q: 'بنت', K: 'شايب' };
  const VIOL_HELP = {
    qate3: 'عنده من اللون ونزّل غيره',
    kabbar: 'يقدر يعلّي بالحكم وما علّى',
    daqq: 'ما عنده من اللون وعنده حكم وما دقّ',
    aka: 'قال إكة وفيه ورقة أكبر منها ما طلعت',
    locked: 'الدبل مقفول وبدأ بالحكم وعنده غيره',
  };
  const POS = ['bottom', 'right', 'top', 'left'];

  function cardHtml(c, cls = '', tag = 'span', attrs = '') {
    const s = c[0];
    const r = c.slice(1);
    const R = r === 'T' ? '10' : r;
    const mid = COURT[r] ? `<b class="court">${COURT[r]}</b>` : `<b class="pip">${SYM[s]}</b>`;
    return `<${tag} class="card ${RED[s] ? 'red' : 'blk'} ${cls}" ${attrs} aria-label="${esc(P.cardAr(c))}"${tag === 'button' ? ' type="button"' : ''}>
      <i class="ix" aria-hidden="true">${R}<em>${SYM[s]}</em></i>${mid}<i class="ix ix2" aria-hidden="true">${R}<em>${SYM[s]}</em></i></${tag}>`;
  }
  const backs = (n) => `<span class="g-backs" aria-label="${ar(n)} ورقات">${'<i></i>'.repeat(Math.min(n, 8))}</span>`;

  const mySeat = () => (S.v && S.v.seats ? S.v.seats.indexOf(S.me) : -1);
  const seatName = (s) => name(S.v.seats[s]);
  const seatTeamLabel = (s) => teamLabel(P.team(s));
  function modeLabel(g) {
    if (!g.mode) return '';
    const m = g.mode === 'hokm' ? `حكم <span class="${RED[g.trump] ? 'red' : ''}">${SYM[g.trump]}</span>` : 'صن';
    const d = g.dbl.level > 1 ? ` · ${C.DOUBLES.find((x) => x.level === g.dbl.level).label}${g.locked ? ' 🔒' : ''}` : '';
    return m + d;
  }
  function clockFor(s) {
    const k = S.v.clock;
    if (!k || !k.seats.includes(s)) return '';
    if (k.bot) return '<i class="g-think" aria-label="يفكّر"><b></b><b></b><b></b></i>';
    const left = Math.max(0, k.left - (Date.now() - S.clockAt));
    return `<i class="g-clock" style="--t:${k.total}ms;--d:-${k.total - left}ms" aria-hidden="true"></i>`;
  }
  function bidLabel(b, g) {
    return { hokm: `حكم ${SYM[P.suit(g.faceUp)]}`, sun: 'صن', ashkal: 'أشكل', pass: 'بس' }[b] || b;
  }

  function plateHtml(s, g) {
    const v = S.v;
    const id = v.seats[s];
    const p = v.players.find((x) => x.id === id);
    const me = s === mySeat();
    const said = (g.phase === 'bid1' || g.phase === 'bid2') && g.said[s] ? `<span class="g-said">${esc(g.said[s])}</span>` : '';
    const decl = g.decl[s].length ? `<span class="g-decl">${g.decl[s].map((x) => esc(x.label)).join(' + ')}</span>` : '';
    const bl = g.balootBy === s ? '<span class="g-decl gold">بلوت</span>' : '';
    const auto = !p || p.bot ? '' : p.local ? '<small>يلعب عنه بوت</small>' : !p.connected ? '<small class="off">طاح نته 📶</small>' : '';
    const n = typeof g.hands[s] === 'number' ? g.hands[s] : g.hands[s].length;
    const turn = S.v.clock && S.v.clock.seats.includes(s);
    return `<div class="g-plate pos-${POS[rel(s)]} t${P.team(s)}${P.team(s) === P.team(mySeat() < 0 ? 0 : mySeat()) ? ' ours' : ''}${turn ? ' turn' : ''}${me ? ' me' : ''}">
      <div class="g-name"><b>${esc(p ? p.name : '—')}</b>${s === g.dealer ? '<span class="g-dealer" title="الموزّع">موزّع</span>' : ''}${s === g.buyer ? '<span class="g-buyer" title="المشتري">★</span>' : ''}</div>
      ${auto}${me ? '' : backs(n)}${said}${decl}${bl}${clockFor(s)}
    </div>`;
  }
  const rel = (s) => (s - (mySeat() < 0 ? 0 : mySeat()) + 4) % 4;

  function centerHtml(g) {
    if (g.phase === 'bid1' || g.phase === 'bid2') {
      return `<div class="g-face">${cardHtml(g.faceUp, 'big')}<span>${g.phase === 'bid2' ? 'الجولة الثانية' : 'المكشوفة'}</span></div>`;
    }
    if (g.phase === 'redeal') return '<div class="g-note">كلهم قالوا بس<br><small>نوزّع من جديد…</small></div>';
    if (g.phase === 'double') {
      return `<div class="g-note"><span class="g-mode">${modeLabel(g)}</span><small>اشتراها ${esc(seatName(g.buyer))}${g.receiver !== g.buyer ? ` وراحت المكشوفة لـ${esc(seatName(g.receiver))}` : ''}</small></div>`;
    }
    if (g.phase === 'done') return resultHtml(g);
    const trick = g.phase === 'trickEnd' || g.trick.length ? g.trick : [];
    const win = g.phase === 'trickEnd' ? P.trickWinner(g.trick, g.trump) : null;
    return `<div class="g-trick">${trick.map((t) => cardHtml(t.card, `at-${POS[rel(t.seat)]}${S.fly.has(t.card) ? ' fly' : ''}${win === t.seat ? ' won' : ''}`, 'span', `style="--z:${g.trick.indexOf(t)}"`) + (t.aka ? `<span class="g-aka at-${POS[rel(t.seat)]}">إكة</span>` : '')).join('')}</div>`;
  }

  function resultHtml(g) {
    const r = g.result;
    if (!r) return '';
    const [a, b] = order();
    const buyerT = P.team(g.buyer);
    let head;
    if (r.outcome === 'qaid') {
      const q = g.qaid;
      head = q.ok ? `⚖️ قيد صح! ${esc(seatName(q.seat))} مسك ${esc(seatName(q.found.seat))}: ${esc(P.VIOLATIONS[q.type])} (${esc(P.cardAr(q.found.card))})`
        : `⚖️ قيد غلط: ${esc(seatName(q.seat))} قال «${esc(P.VIOLATIONS[q.type])}» وما فيه`;
    } else if (r.outcome === 'kaboot') head = `🔥 كبوت لـ${teamLabel(r.winner) === 'لنا' ? 'نا' : 'هم'}!`;
    else if (r.outcome === 'lost') head = myTeam() === buyerT ? 'اشترينا وطحنا 😬' : myTeam() >= 0 ? 'اشتروا وطاحوا 😏' : `${esc(teamLabel(buyerT))} اشتروا وطاحوا`;
    else if (r.outcome === 'tie') head = 'تعادل: النص بالنص';
    else head = r.winner === myTeam() ? 'كسبناها 👏' : `اللعبة لـ${teamLabel(r.winner) === 'لهم' ? 'هم' : ' ' + teamLabel(r.winner)}`;
    const seated = mySeat() >= 0;
    return `<div class="g-result" role="status">
      <h3>${head}</h3>
      <div class="g-res-nums">${[a, b].map((t) => `<div class="${r.winner === t ? 'win' : ''}"><span>${esc(teamLabel(t))}</span><strong>${ar(r.points[t])}</strong><small>${ar(g.taken[t])} بنط · ${ar(g.tcount[t])} أكلات</small></div>`).join('')}</div>
      <details class="g-res-more"><summary>كيف انحسبت؟</summary><ul class="b-out-lines">${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>
      ${seated && S.v.phase === 'play' ? '<button class="btn btn-tea" type="button" data-act="dealNext">التوزيعة الجاية</button>' : ''}
    </div>`;
  }

  function statusText(g) {
    const me = mySeat();
    const who = (s) => (s === me ? 'دورك' : `دور ${esc(seatName(s))}`);
    switch (g.phase) {
      case 'bid1': case 'bid2': return g.turn === me ? 'دورك: تشتري؟' : `ننتظر ${esc(seatName(g.turn))} يقرر…`;
      case 'double': return me >= 0 && P.team(me) === g.dbl.team ? (g.dbl.level === 1 ? 'تدبّلون؟' : `يبون ${C.DOUBLES.find((x) => x.level === g.dbl.level).label}… تردّون؟`) : `ننتظر ${esc(seatTeamLabel(g.dbl.team))} على الدبل…`;
      case 'play': return who(g.turn) + (g.turn === me && g.trick.length === 0 ? ': ابدأ' : '');
      case 'trickEnd': { const w = P.trickWinner(g.trick, g.trump); return `الأكلة لـ${w === me ? 'ك' : esc(seatName(w))}`; }
      default: return '';
    }
  }

  function actionsHtml(g) {
    const me = mySeat();
    if (me < 0) return '<p class="wait-note">أنت في الدكّة: تتفرج لين يجي دورك.</p>';
    const btns = [];
    if ((g.phase === 'bid1' || g.phase === 'bid2') && g.turn === me) {
      for (const b of g.bidOptions) {
        if (b === 'thani') {
          for (const s of P.SUITS) if (s !== P.suit(g.faceUp)) btns.push(`<button class="btn btn-ghost g-suit ${RED[s] ? 'red' : ''}" type="button" data-bid="thani" data-suit="${s}">ثاني ${SYM[s]}</button>`);
        } else btns.push(`<button class="btn ${b === 'pass' ? 'btn-ghost' : 'btn-tea'}" type="button" data-bid="${b}">${bidLabel(b, g)}</button>`);
      }
    } else if (g.phase === 'double' && P.team(me) === g.dbl.team) {
      const nxt = C.DOUBLES.find((x) => x.level === g.dbl.level + 1);
      if (nxt) btns.push(`<button class="btn btn-tea" type="button" data-dbl="1">${nxt.label}${g.dbl.level + 1 === 2 || g.dbl.level + 1 === 4 ? ' 🔒' : ''}</button>`);
      btns.push('<button class="btn btn-ghost" type="button" data-dbl="0">بس، العب</button>');
    } else if (g.phase === 'play' && g.turn === me) {
      if (g.myProjects.length) btns.push(`<button class="g-chip${S.declare ? ' on' : ''}" type="button" data-act="declare" aria-pressed="${S.declare}">${S.declare ? '✓ ' : ''}أعلن ${esc(g.myProjects.join(' + '))}</button>`);
      if (S.lift && g.trump && !g.trick.length && P.suit(S.lift) !== g.trump && P.rank(S.lift) !== 'A') btns.push(`<button class="g-chip${S.akaOn ? ' on' : ''}" type="button" data-act="aka" aria-pressed="${S.akaOn}">${S.akaOn ? '✓ ' : ''}إكة</button>`);
    }
    if (g.canQaid && me >= 0) btns.push('<button class="g-chip qaid" type="button" data-act="qaid">⚖️ قيّد</button>');
    return btns.length ? `<div class="g-actions">${btns.join('')}</div>` : '';
  }

  function handHtml(g) {
    const me = mySeat();
    if (me < 0) return '';
    const cards = g.hands[me];
    const myTurn = g.phase === 'play' && g.turn === me;
    const tip = myTurn && !S.tipped ? '<p class="g-tip">اضغط الورقة ترتفع، واضغطها مرة ثانية ترميها</p>' : '';
    const warn = myTurn && S.lift && !g.legal.includes(S.lift) ? `<p class="g-warn">انتبه: هذي ${esc(P.VIOLATIONS[P.violationOf(cards, S.lift, g.trick, g.trump, g.locked)] || 'غلط')}، يقدرون يقيّدون عليك</p>` : '';
    return `${tip}${warn}<div class="g-hand${myTurn ? ' live' : ''}" style="--n:${cards.length}">${cards.map((c) =>
      cardHtml(c, `${S.lift === c ? 'up' : ''}${myTurn && !g.legal.includes(c) ? ' bad' : ''}`, 'button', `data-card="${c}" ${myTurn ? '' : 'aria-disabled="true"'}`)).join('')}</div>
      ${g.balootSeat === me && g.trump && g.balootBy == null ? '<p class="g-tip gold">معك بلوت 👑 ينحسب لحاله لما ترمي الثانية</p>' : ''}`;
  }

  function gameHtml() {
    const v = S.v;
    const g = v.g;
    const host = isHost();
    const [a, b] = order();
    const pill = (t) => `<div class="g-pill t${t}${myTeam() === t ? ' mine' : ''}"><span>${esc(teamLabel(t))}</span><strong>${ar(v.scores[t])}</strong>${v.streak.team === t && v.streak.n ? `<i>${'👑'.repeat(v.streak.n)}</i>` : ''}</div>`;
    const seatsOrder = [0, 1, 2, 3].sort((x, y) => rel(x) - rel(y));
    return `<div class="b-wrap b-grid g-wrap">
      <div class="b-main g-main">
        <div class="g-bar">${pill(a)}<button class="g-mid" type="button" data-act="ledger" aria-label="ورقة الحساب"><span class="g-mode">${modeLabel(g) || 'التوزيع'}</span><small>من ${ar(C.TARGET)} · 📜</small></button>${pill(b)}</div>
        <div class="g-table phase-${g.phase}">
          ${seatsOrder.map((s) => plateHtml(s, g)).join('')}
          <div class="g-center">${centerHtml(g)}</div>
        </div>
        <p class="g-status" aria-live="polite">${statusText(g)}</p>
        ${actionsHtml(g)}
        ${handHtml(g)}
      </div>
      <aside class="b-side">
        ${wide() ? ledgerHtml() : ''}
        ${benchHtml()}
        ${host ? `<details class="b-host-tools" ${S.toolsOpen ? 'open' : ''}><summary>أدوات صاحب الغرفة</summary>
          <p class="b-hint">تبدّل لاعب طاح نته: اضغطه وبعدين اضغط واحد من الدكّة. ورقه ينتقل للي يقعد مكانه.</p>
          ${tableHtml()}
          <button class="btn btn-ghost" type="button" data-act="bot" ${v.players.length >= 8 ? 'disabled' : ''}>أضف بوت للدكّة 🤖</button>
        </details>` : ''}
      </aside>
    </div>`;
  }

  function openQaid(step) {
    const g = S.v.g;
    if (!g || !g.canQaid) return closeSheet();
    S.sheetKind = 'qaid';
    if (!step) {
      const types = g.trump ? Object.keys(P.VIOLATIONS) : ['qate3'];
      openSheet('قيّد على مين غلط؟', `<p class="b-muted">القيد ينهي اللعبة. إذا صح تاخذونها كاملة، وإذا غلط تروح لهم.</p>
        <div class="g-qaid">${types.map((t) => `<button class="g-qaid-btn" type="button" data-qtype="${t}"><b>${P.VIOLATIONS[t]}</b><small>${VIOL_HELP[t]}</small></button>`).join('')}</div>`);
    } else {
      openSheet('متأكد؟', `<p class="g-confirm">تقيّد: <b>${P.VIOLATIONS[step]}</b></p>
        <p class="b-muted">إذا ما فيه غلطة من الخصم، اللعبة كاملة تروح لهم.</p>
        <div class="b-row"><button class="btn btn-tea" type="button" data-qgo="${step}">إيه، قيّد</button><button class="btn btn-ghost" type="button" data-close>لا، رجوع</button></div>`);
    }
  }

  // الأحداث الجديدة في التوزيعة (للأصوات وحركة الورق)
  function dealFresh(g) {
    S.fly = new Set();
    if (!g) return [];
    if (S.gNo !== g.no) {
      S.gNo = g.no;
      S.gSeq = g.seq;
      S.lift = null;
      S.declare = true;
      S.akaOn = false;
      return [{ kind: 'newDeal' }];
    }
    const fresh = g.events.filter((e) => e.seq > (S.gSeq || 0));
    S.gSeq = g.seq;
    for (const e of fresh) if (e.kind === 'play') S.fly.add(e.card);
    const mine = mySeat() >= 0 && Array.isArray(g.hands[mySeat()]) ? g.hands[mySeat()] : [];
    if (S.lift && !mine.includes(S.lift)) S.lift = null;
    return fresh;
  }
  function reactDeal(g, fresh) {
    if (!g || !fresh.length) return;
    const me = mySeat();
    for (const e of fresh) {
      if (e.kind === 'newDeal') sfx('deal');
      else if (e.kind === 'play') sfx('card');
      else if (e.kind === 'trick') sfx(me >= 0 && P.team(e.winner) === P.team(me) ? 'coins' : 'sweep');
      else if (e.kind === 'bought') sfx('write');
      else if (e.kind === 'double') { if (!voice('double')) sfx('swap'); toast(`${seatName(e.seat)}: ${e.label}!`); }
      else if (e.kind === 'baloot') { if (!voice('baloot')) sfx('coins'); toast(`بلوت لـ${seatName(e.seat)} 👑`); }
      else if (e.kind === 'ghasheem') toast(`غشيم 🤦 ${seatName(e.seat)} قطع إكة خويه`);
      else if (e.kind === 'qaid') { if (!voice(e.ok ? 'qaid-sah' : 'qaid-ghalat')) sfx(e.ok ? 'win' : 'undo'); }
      else if (e.kind === 'declare') toast(`${seatName(e.seat)}: ${e.labels.join(' + ')}`);
    }
    const myTurnNow = me >= 0 && ((g.phase === 'play' || g.phase === 'bid1' || g.phase === 'bid2') && g.turn === me || (g.phase === 'double' && P.team(me) === g.dbl.team));
    const key = [g.no, g.phase, g.tricks.length, g.trick.length, g.dbl.level].join('|');
    if (myTurnNow && S.turnKey !== key) { sfx('ping'); try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(25); } catch (_) {} }
    S.turnKey = myTurnNow ? key : null;
  }

  /* ---------- البوتات: لعبة عشوائية معقولة للتجربة ---------- */
  function randomHand(scores) {
    const r = Math.random;
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const mode = r() < 0.65 ? 'hokm' : 'sun';
    const buyer = r() < 0.5 ? 0 : 1;
    const h = { mode, buyer, projects: [[], []], double: 1 };
    for (const t of [0, 1]) {
      const x = r();
      if (x < 0.06) h.projects[t].push('hundred');
      else if (x < 0.16) h.projects[t].push('fifty');
      else if (x < 0.36) h.projects[t].push('sira');
    }
    if (h.projects[0].length && h.projects[1].length && h.projects[0][0] === h.projects[1][0]) h.projTie = pick([0, 1]);
    if (mode === 'sun' && r() < 0.04) h.projects[buyer] = ['four'];
    if (mode === 'hokm' && r() < 0.12) h.baloot = pick([0, 1]);
    const d = r();
    if (d < 0.1 && (mode === 'hokm' || C.sunDoubleAllowed(scores, buyer))) h.double = d < 0.015 ? 3 : 2;
    const k = r();
    if (k < 0.05) h.kaboot = r() < 0.8 ? buyer : 1 - buyer;
    else if (k < 0.08) h.qaid = pick([0, 1]);
    else {
      const M = C.MODES[mode];
      // المشتري يكسب أغلب الوقت، فالخصم ياخذ أقل من النص عادة
      const share = Math.min(0.9, Math.max(0.05, (r() < 0.72 ? 0.18 + r() * 0.3 : 0.5 + r() * 0.3)));
      const opp = Math.round(M.total * share);
      h.abnat = [null, null];
      h.abnat[1 - buyer] = opp;
    }
    return h;
  }
  let botRun = null;
  function botHand() {
    if (!S.v || S.v.phase !== 'play') return false;
    let h;
    for (let i = 0; i < 20; i++) { h = randomHand(S.v.scores); if (!C.scoreHand(h).error) break; }
    send({ op: 'hand', h });
    return true;
  }
  function botSakka() {
    clearInterval(botRun);
    botRun = setInterval(() => {
      if (!S.v || S.v.phase !== 'play' || !botHand()) clearInterval(botRun);
    }, 900);
  }

  /* ---------- الحاسبة ---------- */
  function newCalc() {
    return { mode: 'hokm', buyer: null, kind: 'normal', who: null, val: '', projects: [[], []], baloot: null, double: 1, kaboot: null, qaid: null, projTie: null };
  }
  function calcInput(c) {
    const h = { mode: c.mode, buyer: c.buyer, projects: c.projects, double: c.double, projTie: c.projTie };
    if (c.mode === 'hokm') h.baloot = c.baloot;
    if (c.kind === 'kaboot') h.kaboot = c.kaboot;
    else if (c.kind === 'qaid') h.qaid = c.qaid;
    else {
      const who = c.who == null ? 1 - c.buyer : c.who;
      h.abnat = [null, null];
      h.abnat[who] = c.val === '' ? null : Number(c.val);
    }
    return h;
  }
  function calcResult(c) {
    if (c.buyer == null) return { error: 'مين اشترى؟' };
    if (c.kind === 'kaboot' && c.kaboot == null) return { error: 'مين جاب الكبوت؟' };
    if (c.kind === 'qaid' && c.qaid == null) return { error: 'مين كسب القيد؟' };
    if (c.mode === 'sun' && c.double > 1 && c.double < 5 && !C.sunDoubleAllowed(S.v.scores, c.buyer)) {
      return { error: 'دبل الصن: لازم اللي يدبّل تحت ١٠٠ والمشتري فوق ١٠٠' };
    }
    return C.scoreHand(calcInput(c));
  }
  const seg = (key, items, cur) => `<div class="b-seg" role="group">${items.map(([val, label, dis]) =>
    `<button type="button" data-set="${key}" data-val="${val}" class="${String(cur) === String(val) ? 'on' : ''}" ${dis ? 'disabled' : ''}>${label}</button>`).join('')}</div>`;

  function openCalc() {
    if (!S.calc) S.calc = newCalc();
    S.sheetKind = 'calc';
    const c = S.calc;
    const [a, b] = order();
    const teamSeg = (key, cur) => seg(key, [[a, esc(teamLabel(a))], [b, esc(teamLabel(b))]], cur);
    const who = c.who == null && c.buyer != null ? 1 - c.buyer : c.who;
    const projBtns = (t) => C.PROJECT_IDS.filter((id) => c.mode === 'sun' || id !== 'four').map((id) =>
      `<button type="button" class="b-chip" data-proj="${t},${id}">+ ${C.PROJECTS[id].label}</button>`).join('');
    const projList = (t) => c.projects[t].map((id, k) => `<button type="button" class="b-chip on" data-unproj="${t},${k}">${C.PROJECTS[id].label} ✕</button>`).join('');
    const sunLock = c.mode === 'sun' && c.buyer != null && !C.sunDoubleAllowed(S.v.scores, c.buyer);
    const dbl = C.DOUBLES.map((d) => [d.level, d.label, sunLock && d.level > 1 && d.level < 5]);

    openSheet('سجّل لعبة', `
      <div class="b-calc">
       <div class="b-calc-fields">
        <div class="b-field"><span class="b-lab">نوع اللعب</span>${seg('mode', [['hokm', 'حكم'], ['sun', 'صن']], c.mode)}</div>
        <div class="b-field"><span class="b-lab">مين اشترى؟</span>${teamSeg('buyer', c.buyer)}</div>
        <div class="b-field"><span class="b-lab">وش صار؟</span>${seg('kind', [['normal', 'عادي'], ['kaboot', 'كبوت'], ['qaid', 'قيد']], c.kind)}</div>
        ${c.kind === 'normal' ? `
          <div class="b-field">
            <span class="b-lab">أبناط مين؟</span>
            ${teamSeg('who', who)}
            <input id="calc-val" class="b-abnat" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="${c.mode === 'hokm' ? 'من ١٦٢' : 'من ١٣٠'}" value="${esc(c.val)}" aria-label="الأبناط" dir="ltr">
            <small class="b-muted">العادة: الخصم يعدّ أكله، والمشتري ياخذ الباقي.</small>
          </div>` : ''}
        ${c.kind === 'kaboot' ? `<div class="b-field"><span class="b-lab">مين جاب الكبوت؟</span>${teamSeg('kaboot', c.kaboot)}</div>` : ''}
        ${c.kind === 'qaid' ? `<div class="b-field"><span class="b-lab">مين كسب القيد؟</span>${teamSeg('qaid', c.qaid)}</div>` : ''}
        <div class="b-field"><span class="b-lab">المشاريع</span>
          ${[a, b].map((t) => `<div class="b-proj"><b>${esc(teamLabel(t))}</b><div class="b-chips">${projList(t)}${projBtns(t)}${c.mode === 'hokm' ? `<button type="button" class="b-chip${c.baloot === t ? ' on gold' : ''}" data-baloot="${t}">بلوت${c.baloot === t ? ' ✓' : ''}</button>` : ''}</div></div>`).join('')}
        </div>
        <div id="calc-tie"></div>
        <div class="b-field"><span class="b-lab">الدبل</span>${seg('double', dbl, c.double)}${sunLock ? '<small class="b-muted">دبل الصن: بس إذا اللي يدبّل تحت ١٠٠ والمشتري فوق ١٠٠.</small>' : ''}</div>
       </div>
       <div class="b-calc-side">
        <div id="calc-out" class="b-out"></div>
        <button id="calc-save" class="btn btn-tea btn-big" type="button" data-act="save">سجّل</button>
       </div>
      </div>`, 'b-calc-card');
    updateCalcOut();
  }

  function updateCalcOut() {
    const c = S.calc;
    if (!c) return;
    const r = calcResult(c);
    const out = $('#calc-out');
    const save = $('#calc-save');
    const tie = $('#calc-tie');
    const [a, b] = order();
    tie.innerHTML = r.needTie ? `<div class="b-field"><span class="b-lab">المشروعين متساوين: مين أقوى بالمقعد؟</span>${seg('projTie', [[a, esc(teamLabel(a))], [b, esc(teamLabel(b))]], c.projTie)}<small class="b-muted">الأقوى: يمين الموزع، بعده اللي قدامه، بعده يساره، والموزع آخر واحد.</small></div>` : '';
    if (r.error) {
      out.innerHTML = `<p class="b-err">${esc(r.error)}</p>`;
      save.disabled = true;
      return;
    }
    save.disabled = false;
    out.innerHTML = `<div class="b-out-nums">${[a, b].map((t) => `<div><span>${esc(teamLabel(t))}</span><strong>${ar(r.points[t])}</strong></div>`).join('')}</div>
      <ul class="b-out-lines">${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
  }

  /* ---------- نهاية الصكّة ---------- */
  function openEnd() {
    const v = S.v;
    if (v.phase !== 'end' || !v.pending) return;
    S.sheetKind = 'end';
    const w = v.winner;
    const ev = v.pending.ev;
    const mine = myTeam() === w;
    let swap = '';
    if (ev.type === 'tla3to') {
      swap = `<p class="b-ev gold">👑 ثلاث صكّات ورا بعض! ${esc(teamNames(w))} يطلعون مرفوعين الراس.</p>`;
    } else if (ev.type === 'swap') {
      swap = `<p class="b-ev">يقومون للدكّة: <b>${esc(ev.out.map(name).join(' و'))}</b></p>`;
    } else {
      swap = '<p class="b-ev">ما فيه دكّة: نفس الفرق تكمل.</p>';
    }
    if (ev.in.length) swap += `<p class="b-ev in">يدخلون: <b>${esc(ev.in.map(name).join(' و'))}</b></p>`;
    openSheet(mine ? 'صكّة لنا! 🎉' : `الصكّة لـ${teamLabel(w) === 'لهم' ? 'هم' : ' ' + teamLabel(w)}`, `
      <div class="b-end">
        <div class="b-end-score">${order().map((t) => `<div class="${t === w ? 'win' : ''}"><span>${esc(teamLabel(t))}</span><strong>${ar(v.scores[t])}</strong></div>`).join('')}</div>
        ${v.hands.length && v.hands[v.hands.length - 1].qahwa ? '<p class="b-ev gold">☕ قهوة! الصكّة انحسمت مرة وحدة.</p>' : ''}
        ${swap}
        ${canWrite() ? `<button class="btn btn-tea btn-big" type="button" data-act="next">الصكّة الجاية</button>
        ${v.mode === 'play' ? '' : '<button class="text-btn" type="button" data-act="undo">↩︎ لحظة، آخر لعبة غلط</button>'}` : '<p class="wait-note">ننتظر اللي على الطاولة يبدؤون الصكّة الجاية.</p>'}
      </div>`, 'b-end-card');
  }

  function openBoard() {
    const v = S.v;
    S.sheetKind = 'board';
    const rows = v.players.map((p) => ({ p, s: v.stats[p.id] || { played: 0, won: 0, kaboot: 0, doubles: 0, best: 0, qaid: 0 } }))
      .sort((x, y) => y.s.won - x.s.won || x.s.played - y.s.played);
    const hist = v.sakkas.slice().reverse().map((k, i) => `<li><b>${ar(v.sakkas.length - i)}</b> ${esc(teamNames(k.winner, k.teams))} <span>${ar(k.scores[k.winner])} – ${ar(k.scores[1 - k.winner])}</span>${k.ev && k.ev.type === 'tla3to' ? ' 👑' : ''}</li>`).join('');
    openSheet('ترتيب الجلسة 🏆', `
      <table class="b-board"><thead><tr><th>اللاعب</th><th>فاز</th><th>لعب</th><th>أطول سلسلة</th><th>كبوت</th></tr></thead>
      <tbody>${rows.map(({ p, s }) => `<tr class="${p.id === S.me ? 'me' : ''}"><td>${esc(p.name)}</td><td>${ar(s.won)}</td><td>${ar(s.played)}</td><td>${ar(s.best)}</td><td>${ar(s.kaboot)}</td></tr>`).join('')}</tbody></table>
      <h3 class="b-h3">الصكّات</h3>
      ${hist ? `<ol class="b-hist">${hist}</ol>` : '<p class="b-muted">ما خلصت ولا صكّة للحين.</p>'}`);
  }

  /* ---------- الأحداث من الحالة ---------- */
  function onState(v, first) {
    const prevSeq = S.v ? S.v.seq : 0;
    S.v = v;
    S.clockAt = Date.now();
    store.set(KEYS.last, { at: Date.now(), code: S.code, me: S.me, v });
    if (S.room == null) store.set(KEYS.session, { code: S.code, token: S.token, name: S.name, host: false });
    const fresh = dealFresh(v.g);
    render();
    if (!first) reactDeal(v.g, fresh);
    if (!first && v.last && v.last.seq > prevSeq) react(v.last);
  }

  function react(ev) {
    if (ev.kind === 'hand') {
      const said =
        (ev.qahwa && voice('qahwa')) ||
        (ev.outcome === 'kaboot' && voice('kaboot')) ||
        (ev.outcome === 'qaid' && voice('qaid-sah')) ||
        (ev.outcome === 'lost' && voice('khisir')) ||
        (ev.double > 1 && voice('double')) ||
        (ev.baloot && voice('baloot'));
      if (!said) sfx(ev.end ? 'win' : 'coins');
      else if (ev.end) setTimeout(() => sfx('win'), 900);
      const line = document.querySelector('.b-lines .b-line:last-child');
      if (line) line.classList.add('fresh');
    } else if (ev.kind === 'next') {
      if (!(ev.ev && ev.ev.type === 'tla3to' && voice('tla3to'))) sfx('swap');
      if (ev.ev && ev.ev.in && ev.ev.in.length) toast(`دخلوا من الدكّة: ${ev.ev.in.map(name).join(' و')}`);
    } else if (ev.kind === 'undo') {
      sfx('undo');
      toast(`${ev.by} تراجع عن آخر لعبة`);
    } else if (ev.kind === 'start') {
      sfx('swap');
    }
  }

  function send(m) {
    if (S.room) {
      const err = S.room.apply(S.me, m);
      if (err) return toast(err);
      hostBroadcast();
    } else if (S.net) {
      S.net.send({ t: 'op', m });
    }
  }

  /* ---------- صاحب الغرفة ---------- */
  function hostBroadcast() {
    const room = S.room;
    room.tickClock(Date.now());
    for (const [conn, pid] of S.conns) S.net.send(conn, { t: 'state', v: room.view(pid), you: pid });
    store.set(KEYS.host, { code: S.code, me: S.me, room: room.snapshot(), at: Date.now() });
    onState(room.view(S.me));
    schedule();
  }
  // المؤقت عند صاحب الغرفة: البوتات، الوقت، والانتقال بين الأكلات
  function schedule() {
    clearTimeout(S.autoT);
    const room = S.room;
    if (!room || !room.clock) return;
    const k = room.clock.k;
    S.autoT = setTimeout(() => {
      if (S.room !== room) return;
      if (room.autoRun(k)) hostBroadcast();
    }, Math.max(0, room.clock.until - Date.now()));
  }

  function startHost(sess, restoreFrom) {
    try { S.net && S.net.destroy(); } catch (_) {}
    S.net = null;
    S.conns = new Map();
    S.v = null;
    S.role = 'host';
    S.name = sess.name;
    S.token = sess.token;
    S.me = sess.pid;
    S.code = sess.code;
    if (restoreFrom) {
      S.room = new Room(restoreFrom);
      S.room.hostId = S.me;
      S.room.players.forEach((p) => { if (!p.local) p.connected = p.id === S.me; });
      const mine = S.room.p(S.me);
      if (mine) mine.token = sess.token;
    } else {
      S.room = new Room();
      S.room.hostId = S.me;
      S.room.addPlayer(S.me, sess.name, sess.token);
    }
    show('screen-connecting');
    $('#connecting-text').textContent = 'نجهّز الغرفة…';
    netReady(() => {
      S.net = new window.BalootNet.HostNet({
        code: S.code,
        resume: !!restoreFrom && sess.resume,
        onReady(code) {
          S.code = code;
          store.set(KEYS.session, { code, token: S.token, name: S.name, host: true, pid: S.me });
          history.replaceState(null, '', `${location.pathname}?room=${code}`);
          banner('');
          show('screen-room');
          hostBroadcast();
        },
        onMessage(conn, d) {
          if (!d || typeof d !== 'object') return;
          if (d.t === 'hello') {
            const token = String(d.token || '').slice(0, 40);
            if (!token) return;
            const room = S.room;
            let p = room.players.find((x) => x.token === token);
            // رجع بعد ما انتقلت الغرفة: نعرفه باسمه إذا كان طايح
            if (!p) p = room.players.find((x) => !x.local && !x.connected && x.name === String(d.name || '').trim().slice(0, 16) && x.id !== S.me);
            if (!p) {
              try { p = room.addPlayer('p_' + rid(6), String(d.name || ''), token); }
              catch (_) { S.net.send(conn, { t: 'full' }); return; }
            }
            p.token = token;
            p.connected = true;
            S.conns.set(conn, p.id);
            room.mark('join', { id: p.id });
            hostBroadcast();
          } else if (d.t === 'op') {
            const pid = S.conns.get(conn);
            if (!pid) return;
            const err = S.room.apply(pid, d.m || {});
            if (err) S.net.send(conn, { t: 'err', msg: err });
            else hostBroadcast();
          }
        },
        onLeave(conn) {
          const pid = S.conns.get(conn);
          S.conns.delete(conn);
          const p = pid && S.room.p(pid);
          if (p && ![...S.conns.values()].includes(pid)) { p.connected = false; hostBroadcast(); }
        },
        onError(kind) {
          banner(kind === 'id' ? 'رقم الغرفة مستخدم. سوّ غرفة جديدة.' : 'الشبكة فيها مشكلة… نحاول نرجع');
        },
      });
      S.net.start();
    });
  }

  /* ---------- اللاعب ---------- */
  function startClient(sess) {
    try { S.net && S.net.destroy(); } catch (_) {}
    S.net = null;
    S.conns = new Map();
    S.v = null;
    S.role = 'client';
    S.room = null;
    S.name = sess.name;
    S.token = sess.token;
    S.code = sess.code;
    show('screen-connecting');
    $('#connecting-text').textContent = `ندخل غرفة ${sess.code}…`;
    store.set(KEYS.session, { code: sess.code, token: sess.token, name: sess.name, host: false });
    netReady(() => {
      S.net = new window.BalootNet.ClientNet({
        code: sess.code,
        onOpen() { banner(''); S.net.send({ t: 'hello', token: S.token, name: S.name }); },
        onMessage(d) {
          if (!d) return;
          if (d.t === 'state') {
            const first = !S.v;
            S.me = d.you;
            if ($('#screen-room').hidden) show('screen-room');
            history.replaceState(null, '', `${location.pathname}?room=${S.code}`);
            onState(d.v, first);
          } else if (d.t === 'err') toast(d.msg);
          else if (d.t === 'full') { leave(); homeMsg('الغرفة فيها ٨، ما فيه مكان.'); }
        },
        onClose() { if (S.v) banner('انقطع الاتصال بصاحب الغرفة… نحاول نرجع 📶'); },
        onError(kind) {
          if (kind === 'notfound') {
            leave();
            homeMsg('ما لقينا الغرفة. تأكد من الرقم، أو صاحب الغرفة طلع.');
          }
        },
      });
      S.net.start();
    });
  }

  function netReady(then) {
    const t0 = Date.now();
    (function wait() {
      if (window.Peer) return then();
      if (Date.now() - t0 > 15000) { leave(); homeMsg('ما قدرنا نحمّل الاتصال. حدّث الصفحة وجرّب مرة ثانية.'); return; }
      setTimeout(wait, 200);
    })();
  }

  function leave() {
    clearInterval(botRun);
    clearTimeout(S.autoT);
    try { S.net && S.net.destroy(); } catch (_) {}
    Object.assign(S, { role: null, net: null, room: null, me: null, v: null, code: null, sel: null, calc: null, sheetKind: null });
    S.conns = new Map();
    store.del(KEYS.session);
    store.del(KEYS.host);
    $('#sheet').hidden = true;
    banner('');
    history.replaceState(null, '', location.pathname);
    renderHome();
    show('screen-home');
  }
  function homeMsg(m) { $('#home-msg').textContent = m || ''; }

  function renderHome() {
    $('#in-name').value = store.get(KEYS.name) || '';
    const last = store.get(KEYS.last);
    const ok = last && last.v && Date.now() - last.at < HALF_DAY && (last.v.hands.length || last.v.sakkas.length);
    const btn = $('#btn-resume');
    btn.hidden = !ok;
    if (ok) {
      const v = last.v;
      btn.innerHTML = `↻ كمّل آخر جلسة <small>(${ar(v.scores[0])} – ${ar(v.scores[1])}، ${ar(v.sakkas.length)} صكّة خلصت)</small>`;
    }
  }

  function readName() {
    const n = $('#in-name').value.trim().slice(0, 16);
    if (!n) { homeMsg('اكتب اسمك أول'); $('#in-name').focus(); return null; }
    store.set(KEYS.name, n);
    homeMsg('');
    return n;
  }

  /* ---------- الضغطات ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-leave]')) {
      if (S.v && S.v.phase !== 'lobby' && !confirm('أكيد تطلع من الغرفة؟')) return;
      return leave();
    }
    if (t.closest('[data-close]') || t.id === 'sheet') return closeSheet();

    const kick = t.closest('[data-kick]');
    if (kick) { e.stopPropagation(); return send({ op: 'kick', id: kick.dataset.kick }); }

    // ترتيب المقاعد (صاحب الغرفة)
    const seat = t.closest('[data-seat], .b-bench-p');
    if (seat && isHost()) {
      const pid = seat.dataset.pid || null;
      if (!S.sel) {
        if (pid) { S.sel = pid; render(); }
        return;
      }
      if (pid === S.sel) { S.sel = null; return render(); }
      const a = S.sel;
      S.sel = null;
      if (pid) send({ op: 'swap', a, b: pid });
      else if (seat.dataset.seat) { const [st, si] = seat.dataset.seat.split(',').map(Number); send({ op: 'swap', a, seat: { t: st, i: si } }); }
      return render();
    }

    const set = t.closest('[data-set]');
    if (set && S.calc) {
      const k = set.dataset.set;
      let val = set.dataset.val;
      if (['buyer', 'who', 'kaboot', 'qaid', 'double', 'projTie'].includes(k)) val = Number(val);
      S.calc[k] = val;
      if (k === 'mode') {
        if (val === 'sun') { S.calc.baloot = null; S.calc.projects = S.calc.projects.map((l) => l.filter((x) => x !== 'four')); }
        else S.calc.projects = S.calc.projects.map((l) => l.filter((x) => x !== 'four'));
        if (val === 'sun' && S.calc.buyer != null && !C.sunDoubleAllowed(S.v.scores, S.calc.buyer) && S.calc.double < 5) S.calc.double = 1;
      }
      if (k === 'buyer') {
        S.calc.who = null;
        if (S.calc.mode === 'sun' && !C.sunDoubleAllowed(S.v.scores, val) && S.calc.double > 1 && S.calc.double < 5) S.calc.double = 1;
      }
      sfx('write');
      return openCalc();
    }
    const pj = t.closest('[data-proj]');
    if (pj && S.calc) { const [tt, id] = pj.dataset.proj.split(','); S.calc.projects[Number(tt)].push(id); S.calc.projTie = null; sfx('write'); return openCalc(); }
    const up = t.closest('[data-unproj]');
    if (up && S.calc) { const [tt, k] = up.dataset.unproj.split(',').map(Number); S.calc.projects[tt].splice(k, 1); S.calc.projTie = null; return openCalc(); }
    const bl = t.closest('[data-baloot]');
    if (bl && S.calc) { const tt = Number(bl.dataset.baloot); S.calc.baloot = S.calc.baloot === tt ? null : tt; sfx('write'); return openCalc(); }

    // اللعب الكامل
    const cardBtn = t.closest('.g-hand [data-card]');
    if (cardBtn && S.v && S.v.g) {
      const g = S.v.g;
      const c = cardBtn.dataset.card;
      if (!(g.phase === 'play' && g.turn === mySeat())) return;
      if (S.lift !== c) { S.lift = c; S.akaOn = false; sfx('write'); return render(); }
      S.tipped = true;
      const aka = S.akaOn && g.trump && !g.trick.length && P.suit(c) !== g.trump;
      S.lift = null;
      return send({ op: 'play', card: c, declare: S.declare && g.myProjects.length > 0, aka });
    }
    const bidBtn = t.closest('[data-bid]');
    if (bidBtn) return send({ op: 'bid', b: bidBtn.dataset.bid, suit: bidBtn.dataset.suit || null });
    const dblBtn = t.closest('[data-dbl]');
    if (dblBtn) return send({ op: 'double', raise: dblBtn.dataset.dbl === '1' });
    const qt = t.closest('[data-qtype]');
    if (qt) return openQaid(qt.dataset.qtype);
    const qg = t.closest('[data-qgo]');
    if (qg) { closeSheet(); return send({ op: 'qaid', type: qg.dataset.qgo }); }

    const line = t.closest('.b-line[data-hand]');
    if (line) {
      const x = S.v.hands[Number(line.dataset.hand)];
      return openSheet(`لعبة ${ar(Number(line.dataset.hand) + 1)}`, `<ul class="b-out-lines">${x.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p class="b-muted">سجّلها: ${esc(x.by)}</p>`);
    }

    const act = t.closest('[data-act]');
    if (!act) return;
    switch (act.dataset.act) {
      case 'copy':
        navigator.clipboard.writeText(inviteUrl()).then(() => toast('نسخنا الرابط 👍'), () => toast(inviteUrl()));
        break;
      case 'shuffle': send({ op: 'shuffle' }); break;
      case 'bot': send({ op: 'addBot' }); break;
      case 'botHand': botHand(); break;
      case 'botSakka': botSakka(); break;
      case 'start': send({ op: 'start' }); break;
      case 'calc': S.calc = newCalc(); openCalc(); break;
      case 'save': {
        const r = calcResult(S.calc);
        if (r.error) return;
        const h = calcInput(S.calc);
        closeSheet();
        send({ op: 'hand', h });
        break;
      }
      case 'undo':
        if (confirm('تبي تمسح آخر لعبة من الورقة؟')) { closeSheet(); send({ op: 'undo' }); }
        break;
      case 'next': closeSheet(); send({ op: 'next' }); break;
      case 'dealNext': send({ op: 'dealNext' }); break;
      case 'declare': S.declare = !S.declare; render(); break;
      case 'aka': S.akaOn = !S.akaOn; render(); break;
      case 'qaid': openQaid(); break;
      case 'ledger': S.sheetKind = 'ledger'; openSheet('ورقة الحساب', ledgerHtml(), 'b-ledger-card'); break;
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.name === 'bmode' && isHost()) send({ op: 'setMode', mode: e.target.value });
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'calc-val' && S.calc) {
      const clean = e.target.value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 3);
      if (clean !== e.target.value) e.target.value = clean;
      S.calc.val = clean;
      updateCalcOut();
    }
  });

  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.id === 'home-form') {
      e.preventDefault();
      const n = readName();
      const code = $('#in-code').value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
      if (!n) return;
      if (code.length !== 4) return homeMsg('رقم الغرفة ٤ أرقام');
      return startClient({ code, token: rid(), name: n });
    }
    if (f.dataset.form === 'addLocal') {
      e.preventDefault();
      const n = f.n.value.trim();
      if (!n) return;
      send({ op: 'addLocal', name: n });
      f.n.value = '';
    }
  });

  $('#btn-create').addEventListener('click', () => {
    const n = readName();
    if (!n) return;
    startHost({ code: window.BalootNet.makeCode(), token: rid(), pid: 'p_' + rid(6), name: n });
  });
  $('#btn-resume').addEventListener('click', () => {
    const n = readName();
    if (!n) return;
    const last = store.get(KEYS.last);
    if (!last) return;
    const pid = last.me && last.v.players.some((p) => p.id === last.me) ? last.me : 'p_' + rid(6);
    const room = JSON.parse(JSON.stringify(last.v));
    if (!room.players.some((p) => p.id === pid)) {
      if (room.players.length >= 8) return homeMsg('الجلسة فيها ٨');
      room.players.push({ id: pid, name: n, token: null, connected: true, local: false });
      room.bench.push(pid);
    }
    startHost({ code: window.BalootNet.makeCode(), token: rid(), pid, name: n }, room);
  });
  $('#btn-cancel').addEventListener('click', leave);
  $('#btn-sound').addEventListener('click', () => { store.set(KEYS.mute, !muted()); render(); });
  $('#btn-board').addEventListener('click', openBoard);
  $('#btn-invite').addEventListener('click', () => {
    openSheet('ادعُ الشلة', `<div class="ticket"><span>رقم الغرفة</span><strong class="ticket-code" dir="ltr">${S.code}</strong></div>
      <div class="share-row"><button class="btn btn-ghost" type="button" data-act="copy">انسخ الرابط</button>
      <a class="btn btn-mint" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('تعال بلوت 🂡 ' + inviteUrl())}">واتساب</a></div>
      <p class="b-muted">اللي يدخل والطاولة مليانة يقعد في الدكّة.</p>`);
  });
  document.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('b-host-tools')) S.toolsOpen = e.target.open; }, true);
  let wasWide = wide();
  window.addEventListener('resize', () => { if (wide() !== wasWide) { wasWide = wide(); render(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  /* ---------- البداية ---------- */
  (function boot() {
    const params = new URLSearchParams(location.search);
    const roomQ = (params.get('room') || '').replace(/\D/g, '').slice(0, 4);
    const sess = store.get(KEYS.session);
    const hostSnap = store.get(KEYS.host);
    renderHome();
    if (sess && sess.host && hostSnap && hostSnap.code === sess.code) {
      return startHost({ code: sess.code, token: sess.token, pid: sess.pid, name: sess.name, resume: true }, hostSnap.room);
    }
    if (sess && !sess.host && (!roomQ || roomQ === sess.code)) return startClient(sess);
    if (roomQ) {
      $('#in-code').value = roomQ;
      homeMsg(store.get(KEYS.name) ? '' : 'اكتب اسمك وادخل');
      if (store.get(KEYS.name)) { show('screen-home'); $('#btn-join').focus(); return; }
    }
    show('screen-home');
  })();
})();
