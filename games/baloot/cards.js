/* البلوت — محرك اللعب الكامل: التوزيع، الشراء، الدبل، الأكلات، المشاريع، الغلطات، القيد، والبوتات.
   صافي بدون شاشة: يشتغل في المتصفح وفي الاختبارات. يعتمد على BalootCore (score.js) للحساب. */
(function (root) {
  'use strict';

  const Core = root.BalootCore || (typeof require !== 'undefined' ? require('./score.js') : null);

  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_AR = { S: 'سبيت', H: 'هاص', D: 'ديمن', C: 'شريا' };
  const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANKS = ['7', '8', '9', 'T', 'J', 'Q', 'K', 'A']; // ترتيب التسلسل الطبيعي
  const RANK_AR = { '7': '٧', '8': '٨', '9': '٩', T: '١٠', J: 'ولد', Q: 'بنت', K: 'شايب', A: 'إكة' };
  const SUN_ORDER = ['A', 'T', 'K', 'Q', 'J', '9', '8', '7'];
  const TRUMP_ORDER = ['J', '9', 'A', 'T', 'K', 'Q', '8', '7'];
  const PTS = { A: 11, T: 10, K: 4, Q: 3, J: 2, '9': 0, '8': 0, '7': 0 };
  const TRUMP_PTS = { J: 20, '9': 14, A: 11, T: 10, K: 4, Q: 3, '8': 0, '7': 0 };

  const suit = (c) => c[0];
  const rank = (c) => c.slice(1);
  const team = (seat) => seat % 2;
  const next = (seat, k = 1) => (seat + k) % 4;
  const cardAr = (c) => `${RANK_AR[rank(c)]} ${SUIT_SYM[suit(c)]}`;

  function deck() {
    const d = [];
    for (const s of SUITS) for (const r of RANKS) d.push(s + r);
    return d;
  }
  function shuffle(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function points(c, trump) { return suit(c) === trump ? TRUMP_PTS[rank(c)] : PTS[rank(c)]; }
  // قوة الورقة: كل ما كبر الرقم أقوى
  function power(c, trump, led) {
    if (trump && suit(c) === trump) return 100 + (8 - TRUMP_ORDER.indexOf(rank(c)));
    if (suit(c) === led) return 10 + (8 - SUN_ORDER.indexOf(rank(c)));
    return 0;
  }
  function trickWinner(trick, trump) {
    const led = suit(trick[0].card);
    let best = trick[0];
    for (const t of trick) if (power(t.card, trump, led) > power(best.card, trump, led)) best = t;
    return best.seat;
  }
  function sortHand(hand, trump) {
    const order = trump ? [trump, ...SUITS.filter((s) => s !== trump)] : SUITS;
    // نخلي الألوان تتناوب أحمر وأسود عشان العين تفرّقها
    return hand.slice().sort((a, b) => {
      const sa = order.indexOf(suit(a));
      const sb = order.indexOf(suit(b));
      if (sa !== sb) return sa - sb;
      const ord = suit(a) === trump ? TRUMP_ORDER : SUN_ORDER;
      return ord.indexOf(rank(a)) - ord.indexOf(rank(b));
    });
  }

  /* ---------- المشاريع ---------- */
  const TYPE_RANK = { sira: 1, fifty: 2, hundred: 3, four: 4 };
  const KIND_SUB = { hokm: { A: 45, K: 44, Q: 43, J: 42, T: 41 }, sun: { K: 44, Q: 43, J: 42, T: 41 } };

  function seqProjects(cards) {
    const out = [];
    for (const s of SUITS) {
      const idx = cards.filter((c) => suit(c) === s).map((c) => RANKS.indexOf(rank(c))).sort((a, b) => a - b);
      let run = [];
      const flush = () => {
        if (run.length >= 3) {
          const id = run.length >= 5 ? 'hundred' : run.length === 4 ? 'fifty' : 'sira';
          out.push({ id, kind: 'seq', suit: s, top: run[run.length - 1], cards: run.map((i) => s + RANKS[i]), sub: 50 + run[run.length - 1] });
        }
        run = [];
      };
      for (const i of idx) {
        if (run.length && i !== run[run.length - 1] + 1) flush();
        run.push(i);
      }
      flush();
    }
    return out;
  }
  function kindProjects(cards, mode) {
    const out = [];
    for (const r of ['A', 'K', 'Q', 'J', 'T']) {
      const four = cards.filter((c) => rank(c) === r);
      if (four.length !== 4) continue;
      if (r === 'A') out.push({ id: mode === 'sun' ? 'four' : 'hundred', kind: 'kind', r, cards: four, sub: KIND_SUB[mode].A || 45 });
      else out.push({ id: 'hundred', kind: 'kind', r, cards: four, sub: KIND_SUB[mode][r] });
    }
    return out;
  }
  const projValue = (list, mode) => list.reduce((s, p) => s + (Core.PROJECTS[p.id][mode] || 0), 0);
  // أفضل مجموعة مشاريع من ٨ أوراق، والورقة ما تنحسب في مشروعين
  function detectProjects(hand, mode) {
    const kinds = kindProjects(hand, mode);
    const used = new Set(kinds.flatMap((p) => p.cards));
    const a = kinds.concat(seqProjects(hand.filter((c) => !used.has(c))));
    const b = seqProjects(hand);
    const usedB = new Set(b.flatMap((p) => p.cards));
    const b2 = b.concat(kindProjects(hand.filter((c) => !usedB.has(c)), mode));
    return projValue(a, mode) >= projValue(b2, mode) ? a : b2;
  }
  function projKey(p) { return TYPE_RANK[p.id] * 100 + p.sub; }
  const projLabel = (p) => Core.PROJECTS[p.id].label + (p.kind === 'kind' ? ` (${RANK_AR[p.r]})` : '');

  /* ---------- الغلطات (اللعب حر، والبرنامج يسجّلها بس) ---------- */
  const VIOLATIONS = {
    qate3: 'قاطع',
    kabbar: 'ما كبّر بحكم',
    daqq: 'ما دقّ بحكم',
    aka: 'إكة غلط',
    locked: 'بدأ بالحكم وهو مقفول',
  };
  function legalCards(hand, trick, trump, locked) {
    if (!trick.length) {
      if (trump && locked) {
        const non = hand.filter((c) => suit(c) !== trump);
        if (non.length) return non;
      }
      return hand.slice();
    }
    const led = suit(trick[0].card);
    const follow = hand.filter((c) => suit(c) === led);
    if (!trump) return follow.length ? follow : hand.slice();
    const topTrump = Math.max(0, ...trick.filter((t) => suit(t.card) === trump).map((t) => power(t.card, trump, led)));
    if (follow.length) {
      if (led === trump) {
        const higher = follow.filter((c) => power(c, trump, led) > topTrump);
        return higher.length ? higher : follow;
      }
      return follow;
    }
    const trumps = hand.filter((c) => suit(c) === trump);
    if (!trumps.length) return hand.slice();
    const higher = trumps.filter((c) => power(c, trump, led) > topTrump);
    return higher.length ? higher : trumps;
  }
  // وش الغلطة (إذا فيه) في رمي هالورقة
  function violationOf(hand, card, trick, trump, locked) {
    if (!trick.length) {
      if (trump && locked && suit(card) === trump && hand.some((c) => suit(c) !== trump)) return 'locked';
      return null;
    }
    const led = suit(trick[0].card);
    const hasLed = hand.some((c) => suit(c) === led);
    if (hasLed && suit(card) !== led) return 'qate3';
    if (!trump) return null;
    const topTrump = Math.max(0, ...trick.filter((t) => suit(t.card) === trump).map((t) => power(t.card, trump, led)));
    const canBeat = (cs) => cs.some((c) => suit(c) === trump && power(c, trump, led) > topTrump);
    if (led === trump) {
      if (canBeat(hand) && power(card, trump, led) <= topTrump) return 'kabbar';
      return null;
    }
    if (!hasLed) {
      const trumps = hand.filter((c) => suit(c) === trump);
      if (trumps.length && suit(card) !== trump) return 'daqq';
      if (suit(card) === trump && topTrump && canBeat(trumps) && power(card, trump, led) <= topTrump) return 'kabbar';
    }
    return null;
  }
  // الإكة صح إذا ما فيه ورقة أكبر منها في نفس اللون ما انلعبت
  function akaValid(card, played) {
    const s = suit(card);
    const i = SUN_ORDER.indexOf(rank(card));
    for (let k = 0; k < i; k++) if (!played.includes(s + SUN_ORDER[k])) return false;
    return true;
  }

  /* ---------- اللعبة الوحدة (من التوزيع لين الحساب) ---------- */
  class Hand {
    constructor(opts) {
      // opts: { dealer, scores:[a,b] (نتيجة الصكّة قبلها), rnd }
      if (opts && opts.restore) { Object.assign(this, JSON.parse(JSON.stringify(opts.restore))); return; }
      const d = shuffle(deck(), opts.rnd);
      this.dealer = opts.dealer;
      this.scores = opts.scores.slice();
      this.hands = [0, 1, 2, 3].map(() => d.splice(0, 5));
      this.faceUp = d.shift();
      this.stock = d;
      this.phase = 'bid1';
      this.turn = next(this.dealer);
      this.acted = 0;
      this.said = [null, null, null, null];
      this.best = null;
      this.mode = null;
      this.trump = null;
      this.buyer = null;
      this.receiver = null;
      this.dbl = { level: 1, team: null };
      this.trick = [];
      this.lead = null;
      this.tricks = [];
      this.taken = [0, 0];
      this.tcount = [0, 0];
      this.init = null;
      this.decl = [[], [], [], []];
      this.declOpen = false;
      this.baloot = null;
      this.balootSeat = null;
      this.played = [];
      this.viol = [];
      this.qaid = null;
      this.result = null;
      this.events = [];
      this.seq = 0;
    }
    ev(kind, data) { this.seq++; this.events.push(Object.assign({ kind, seq: this.seq }, data || {})); if (this.events.length > 30) this.events.shift(); }

    canAshkal(seat) { return seat === next(this.dealer, 3) || seat === this.dealer; }
    bidOptions(seat) {
      if (seat !== this.turn) return [];
      if (this.phase === 'bid1') {
        const o = [];
        if (!this.best) o.push('hokm');
        o.push('sun');
        if (this.canAshkal(seat)) o.push('ashkal');
        o.push('pass');
        return o;
      }
      if (this.phase === 'bid2') {
        const o = [];
        if (!this.best) o.push('thani');
        o.push('sun', 'pass');
        return o;
      }
      return [];
    }
    // يرجع رسالة غلط أو null
    bid(seat, b, suitPick) {
      if (this.phase !== 'bid1' && this.phase !== 'bid2') return 'مو وقت الشراء';
      if (seat !== this.turn) return 'مو دورك';
      if (!this.bidOptions(seat).includes(b)) return 'ما يصير';
      const fu = suit(this.faceUp);
      if (b === 'thani' && (!SUITS.includes(suitPick) || suitPick === fu)) return 'اختر لون غير لون الورقة المكشوفة';
      const label = { hokm: `حكم ${SUIT_SYM[fu]}`, sun: 'صن', ashkal: 'أشكل', pass: 'بس', thani: `ثاني ${SUIT_SYM[suitPick] || ''}` }[b];
      this.said[seat] = label;
      this.ev('bid', { seat, bid: b, label });
      if (b === 'sun' || b === 'ashkal') return this.finalize({ type: 'sun', seat, ashkal: b === 'ashkal' });
      if (b === 'hokm') this.best = { type: 'hokm', seat, suit: fu };
      if (b === 'thani') this.best = { type: 'hokm', seat, suit: suitPick };
      this.acted++;
      if (this.acted >= 4) {
        if (this.best) return this.finalize(this.best);
        if (this.phase === 'bid1') {
          this.phase = 'bid2';
          this.acted = 0;
          this.said = [null, null, null, null];
          this.turn = next(this.dealer);
          this.ev('round2');
          return null;
        }
        this.phase = 'redeal';
        this.ev('redeal');
        return null;
      }
      this.turn = next(this.turn);
      return null;
    }
    finalize(best) {
      this.mode = best.type;
      this.trump = best.type === 'hokm' ? best.suit : null;
      this.buyer = best.seat;
      this.receiver = best.ashkal ? next(best.seat, 2) : best.seat;
      for (let s = 0; s < 4; s++) {
        if (s === this.receiver) this.hands[s].push(this.faceUp, ...this.stock.splice(0, 2));
        else this.hands[s].push(...this.stock.splice(0, 3));
      }
      this.init = this.hands.map((h) => h.slice());
      // البلوت: الشايب والبنت من الحكم عند نفس اللاعب
      if (this.trump) {
        for (let s = 0; s < 4; s++) if (this.hands[s].includes(this.trump + 'K') && this.hands[s].includes(this.trump + 'Q')) this.balootSeat = s;
      }
      this.ev('bought', { seat: this.buyer, mode: this.mode, trump: this.trump, ashkal: !!best.ashkal, receiver: this.receiver });
      this.lead = next(this.dealer);
      const canDouble = this.mode === 'hokm' || Core.sunDoubleAllowed(this.scores, team(this.buyer));
      if (canDouble) {
        this.phase = 'double';
        this.dbl = { level: 1, team: 1 - team(this.buyer) };
        this.turn = null;
      } else this.startPlay();
      return null;
    }
    dblLabel(level) { return Core.DOUBLES.find((d) => d.level === level).label; }
    double(seat, raise) {
      if (this.phase !== 'double') return 'مو وقت الدبل';
      if (team(seat) !== this.dbl.team) return 'مو دوركم';
      if (!raise) { this.ev('dblPass', { seat }); this.startPlay(); return null; }
      this.dbl.level++;
      this.ev('double', { seat, level: this.dbl.level, label: this.dblLabel(this.dbl.level) });
      if (this.dbl.level >= 5) { this.startPlay(); return null; }
      this.dbl.team = 1 - this.dbl.team;
      return null;
    }
    get locked() { return this.dbl.level === 2 || this.dbl.level === 4; }
    startPlay() {
      this.phase = 'play';
      this.turn = this.lead;
      this.said = [null, null, null, null];
    }
    myProjects(seat) { return this.init ? detectProjects(this.init[seat], this.mode) : []; }
    canDeclare(seat) {
      return this.phase === 'play' && this.tricks.length === 0 && seat === this.turn && !this.decl[seat].length && this.myProjects(seat).length > 0;
    }
    play(seat, card, opt = {}) {
      if (this.phase !== 'play') return 'مو وقت اللعب';
      if (seat !== this.turn) return 'مو دورك';
      const hand = this.hands[seat];
      if (!hand.includes(card)) return 'الورقة مو معك';
      if (opt.declare && this.canDeclare(seat)) {
        this.decl[seat] = this.myProjects(seat);
        this.ev('declare', { seat, labels: this.decl[seat].map(projLabel) });
      }
      const v = violationOf(hand, card, this.trick, this.trump, this.locked);
      const t = this.tricks.length;
      if (v) this.viol.push({ seat, type: v, trick: t, card });
      let aka = false;
      if (opt.aka && this.trump && suit(card) !== this.trump) {
        aka = true;
        if (!akaValid(card, this.played)) this.viol.push({ seat, type: 'aka', trick: t, card });
        this.ev('aka', { seat });
      }
      hand.splice(hand.indexOf(card), 1);
      this.trick.push({ seat, card, aka });
      this.played.push(card);
      // بلوت: لما يرمي الثانية من الشايب والبنت
      if (this.balootSeat === seat && suit(card) === this.trump && (rank(card) === 'K' || rank(card) === 'Q')) {
        const other = this.trump + (rank(card) === 'K' ? 'Q' : 'K');
        if (this.played.includes(other) && this.baloot == null) { this.baloot = team(seat); this.balootBy = seat; this.ev('baloot', { seat }); }
      }
      this.ev('play', { seat, card });
      if (this.trick.length === 4) {
        this.phase = 'trickEnd';
        this.turn = null;
      } else this.turn = next(seat);
      return null;
    }
    // تنادى بعد وقفة قصيرة عشان الكل يشوف الأكلة
    collect() {
      if (this.phase !== 'trickEnd') return;
      const w = trickWinner(this.trick, this.trump);
      let pts = this.trick.reduce((s, t) => s + points(t.card, this.trump), 0);
      const last = this.tricks.length === 7;
      if (last) pts += 10;
      // غشيم: خويه قطع إكته بحكم
      for (const t of this.trick) {
        if (t.aka && w === next(t.seat, 2) && suit(this.trick.find((x) => x.seat === w).card) === this.trump) this.ev('ghasheem', { seat: w });
      }
      this.taken[team(w)] += pts;
      this.tcount[team(w)]++;
      this.tricks.push({ cards: this.trick, winner: w, pts });
      this.trick = [];
      if (this.tricks.length === 1) this.declOpen = true;
      this.ev('trick', { winner: w, pts, n: this.tricks.length });
      if (this.tricks.length === 8) return this.finish();
      this.phase = 'play';
      this.turn = w;
    }
    canQaid() { return (this.phase === 'play' || this.phase === 'trickEnd') && this.tricks.length >= 1 && !this.qaid; }
    callQaid(seat, type) {
      if (!this.canQaid()) return 'القيد يفتح بعد أول أكلة';
      if (!VIOLATIONS[type]) return 'نوع القيد غلط';
      const found = this.viol.find((v) => v.type === type && team(v.seat) !== team(seat));
      const winTeam = found ? team(seat) : 1 - team(seat);
      this.qaid = { seat, type, ok: !!found, found: found || null, team: winTeam };
      this.ev('qaid', { seat, type, ok: !!found });
      return this.finish();
    }
    projectsByTeam() {
      const lists = [[], []];
      for (let s = 0; s < 4; s++) lists[team(s)].push(...this.decl[s].map((p) => Object.assign({ seat: s }, p)));
      return lists;
    }
    // مين أقوى بالمشاريع: النوع، بعدين القوة، بعدين المقعد (يمين الموزع أول)
    projWinner() {
      const lists = this.projectsByTeam();
      const prio = (s) => (s - next(this.dealer) + 4) % 4;
      let best = null;
      for (let t = 0; t < 2; t++) {
        for (const p of lists[t]) {
          const k = projKey(p);
          if (!best || k > best.k || (k === best.k && prio(p.seat) < prio(best.seat))) best = { k, seat: p.seat, team: t };
        }
      }
      return best ? best.team : null;
    }
    finish() {
      const lists = this.projectsByTeam();
      const projects = [lists[0].map((p) => p.id), lists[1].map((p) => p.id)];
      const h = { mode: this.mode, buyer: team(this.buyer), projects, double: this.dbl.level };
      if (this.trump && this.baloot != null) h.baloot = this.baloot;
      const pw = this.projWinner();
      if (pw != null) h.projTie = pw;
      if (this.qaid) h.qaid = this.qaid.team;
      else if (this.tcount[0] === 8) h.kaboot = 0;
      else if (this.tcount[1] === 8) h.kaboot = 1;
      else h.abnat = this.taken.slice();
      // projTie يفيد بس إذا تساوى النوع، وإلا الحساب يقرر بالنوع ونفس النتيجة
      const r = Core.scoreHand(h);
      this.result = Object.assign({ h, abnat: this.taken.slice(), tcount: this.tcount.slice() }, r);
      this.phase = 'done';
      this.turn = null;
      this.ev('done', { outcome: r.outcome });
      return null;
    }

    // اللي يشوفه لاعب معيّن (أو متفرج seat = -1)
    view(seat) {
      const o = JSON.parse(JSON.stringify(this));
      o.hands = this.hands.map((h, s) => (s === seat ? sortHand(h, this.trump) : h.length));
      delete o.stock;
      delete o.init;
      o.viol = this.phase === 'done' ? this.viol : [];
      // المشاريع تبان للكل بعد أول أكلة، وقبلها كل واحد يشوف مشروعه بس
      // نوع المشروع ينقال بصوت عالي، والورق نفسه يبان بعد أول أكلة
      o.decl = this.decl.map((d, s) => d.map((p) => ({ id: p.id, label: projLabel(p), cards: this.declOpen || s === seat || this.phase === 'done' ? p.cards : null })));
      o.myProjects = seat >= 0 && this.canDeclare(seat) ? this.myProjects(seat).map(projLabel) : [];
      o.legal = seat >= 0 && this.phase === 'play' && this.turn === seat ? legalCards(this.hands[seat], this.trick, this.trump, this.locked) : [];
      o.bidOptions = seat >= 0 ? this.bidOptions(seat) : [];
      o.locked = this.locked;
      o.canQaid = this.canQaid();
      o.balootSeat = this.balootSeat === seat ? seat : null;
      return o;
    }
  }

  /* ---------- البوتات ---------- */
  const rnd = Math.random;
  function hokmStrength(cards, s) {
    let v = 0;
    for (const c of cards) {
      if (suit(c) === s) v += { J: 3, '9': 2.2, A: 1.5, T: 1.1, K: 0.6, Q: 0.6, '8': 0.5, '7': 0.5 }[rank(c)];
      else if (rank(c) === 'A') v += 1;
      else if (rank(c) === 'T') v += 0.3;
    }
    return v;
  }
  function sunStrength(cards) {
    let v = 0;
    for (const c of cards) v += { A: 2, T: 1, K: 0.5, Q: 0.2 }[rank(c)] || 0;
    return v;
  }
  function botBid(h, seat) {
    const opts = h.bidOptions(seat);
    const mine = h.hands[seat];
    const withFace = mine.concat(h.faceUp);
    if (opts.includes('sun') && sunStrength(withFace) >= 6.2) return { bid: 'sun' };
    if (opts.includes('hokm') && hokmStrength(withFace, suit(h.faceUp)) >= 4.4) return { bid: 'hokm' };
    if (opts.includes('ashkal') && sunStrength(mine) >= 5.5 && rnd() < 0.5) return { bid: 'ashkal' };
    if (opts.includes('thani')) {
      let bestS = null;
      let bestV = 0;
      for (const s of SUITS) {
        if (s === suit(h.faceUp)) continue;
        const v = hokmStrength(mine, s);
        if (v > bestV) { bestV = v; bestS = s; }
      }
      if (bestV >= 4.6) return { bid: 'thani', suit: bestS };
    }
    return { bid: 'pass' };
  }
  function botDouble(h, seat) {
    const cards = h.hands[seat];
    if (h.mode === 'hokm') {
      const v = hokmStrength(cards, h.trump);
      if (h.dbl.level === 1) return v >= 5.5 && rnd() < 0.5;
      return v >= 6.5 && rnd() < 0.3;
    }
    return sunStrength(cards) >= 7 && rnd() < 0.4;
  }
  // البوت يلعب قانوني أغلب الوقت، وأحيانًا يغلط (sloppy) عشان تقدر تقيّد عليه
  function botPlay(h, seat, sloppy) {
    const hand = h.hands[seat];
    const trump = h.trump;
    let legal = legalCards(hand, h.trick, trump, h.locked);
    if (sloppy && h.trick.length && rnd() < 0.008) {
      const wrong = hand.filter((c) => !legal.includes(c));
      if (wrong.length) return { card: wrong[Math.floor(rnd() * wrong.length)] };
    }
    const byPow = (led) => (a, b) => power(a, trump, led) - power(b, trump, led);
    const pts = (c) => points(c, trump);
    let card;
    if (!h.trick.length) {
      // يبدأ: الإكك أول، والمشتري في الحكم يسحب الحكم إذا معه الولد
      const aces = legal.filter((c) => rank(c) === 'A' && suit(c) !== trump && akaValid(c, h.played));
      const myTeamBought = team(seat) === team(h.buyer);
      const trumps = legal.filter((c) => suit(c) === trump);
      if (trump && myTeamBought && trumps.includes(trump + 'J')) card = trump + 'J';
      else if (aces.length) card = aces[0];
      else {
        const nonTrump = legal.filter((c) => suit(c) !== trump);
        const pool = nonTrump.length ? nonTrump : legal;
        card = pool.slice().sort((a, b) => pts(a) - pts(b) || SUN_ORDER.indexOf(rank(b)) - SUN_ORDER.indexOf(rank(a)))[0];
      }
    } else {
      const led = suit(h.trick[0].card);
      const winSeat = trickWinner(h.trick, trump);
      const winCard = h.trick.find((t) => t.seat === winSeat).card;
      const partnerWins = winSeat === next(seat, 2);
      const lastToPlay = h.trick.length === 3;
      const beats = legal.filter((c) => power(c, trump, led) > power(winCard, trump, led));
      if (partnerWins && (lastToPlay || power(winCard, trump, led) >= 100 || akaValid(winCard, h.played.filter((c) => c !== winCard)))) {
        // خويه ماسكها: يعطيه أبناط بدون ما يضيّع حكم
        const give = legal.filter((c) => suit(c) !== trump || !beats.includes(c));
        const pool = give.length ? give : legal;
        card = pool.slice().sort((a, b) => pts(b) - pts(a))[0];
      } else if (beats.length) {
        card = beats.slice().sort(byPow(led))[0];
        if (lastToPlay) card = beats.slice().sort((a, b) => pts(b) - pts(a) || byPow(led)(a, b))[0];
      } else {
        card = legal.slice().sort((a, b) => pts(a) - pts(b) || byPow(led)(a, b))[0];
      }
    }
    const aka = !!(trump && suit(card) !== trump && rank(card) !== 'A' && akaValid(card, h.played) && h.trick.length === 0 && rnd() < 0.6);
    return { card, aka, declare: h.canDeclare(seat) };
  }
  // البوت يقيّد إذا شاف غلطة من الخصم (مو كل مرة)
  function botQaid(h, seat) {
    if (!h.canQaid()) return null;
    const v = h.viol.find((x) => team(x.seat) !== team(seat) && x.trick < h.tricks.length);
    if (v && rnd() < 0.55) return v.type;
    return null;
  }

  const api = { SUITS, SUIT_AR, SUIT_SYM, RANKS, RANK_AR, SUN_ORDER, TRUMP_ORDER, VIOLATIONS, deck, shuffle, points, power, trickWinner, sortHand, detectProjects, projLabel, legalCards, violationOf, akaValid, Hand, botBid, botDouble, botPlay, botQaid, cardAr, suit, rank, team, next };
  root.BalootPlay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
