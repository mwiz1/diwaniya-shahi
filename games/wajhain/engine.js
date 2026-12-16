/* الدجل — محرك القواعد. يشتغل عند صاحب الغرفة فقط، والباقين يستلمون نسخة مخفية. */
(function (root) {
  'use strict';

  const CHARS = {
    sheikh: { name: 'الشيخ', icon: '🏕️', color: '#C9962B', power: 'الإتاوة: خذ ٣ دنانير', counter: 'يردّ العطيّة' },
    thief:  { name: 'الصعلوك', icon: '🗡️', color: '#3F7D5C', power: 'اسلب دينارين من لاعب', counter: 'يردّ السلب' },
    sniper: { name: 'الرامي', icon: '🏹', color: '#B3322B', power: 'ادفع ٣ وأسقط كرت لاعب', counter: '' },
    joker:  { name: 'العرّاف', icon: '🔮', color: '#6B4BA1', power: 'اسحب كرتين وبدّل كروتك', counter: 'يردّ السلب' },
    guard:  { name: 'الفارس', icon: '🛡️', color: '#2F6B9A', power: '', counter: 'يردّ الرمية' },
  };
  const CHAR_IDS = Object.keys(CHARS);

  const ACTIONS = {
    salary: { name: 'الكسب', icon: '🪙', desc: 'خذ دينار', cost: 0, claim: null, target: false, blockers: null },
    aid:    { name: 'العطيّة', icon: '🤲', desc: 'خذ دينارين', cost: 0, claim: null, target: false, blockers: ['sheikh'] },
    stab:   { name: 'الثأر', icon: '⚔️', desc: 'ادفع ٧ وأسقط كرت', cost: 7, claim: null, target: true, blockers: null },
    tax:    { name: 'الإتاوة', icon: '🏕️', desc: 'خذ ٣ دنانير', cost: 0, claim: 'sheikh', target: false, blockers: null },
    steal:  { name: 'السلب', icon: '🗡️', desc: 'اسلب دينارين', cost: 0, claim: 'thief', target: true, blockers: ['thief', 'joker'] },
    snipe:  { name: 'الرمية', icon: '🏹', desc: 'ادفع ٣ وأسقط كرت', cost: 3, claim: 'sniper', target: true, blockers: ['guard'] },
    swap:   { name: 'الكهانة', icon: '🔮', desc: 'بدّل كروتك', cost: 0, claim: 'joker', target: false, blockers: null },
  };

  // دورك ٣٠ ثانية، التكذيب والصد ١٥. وأي حركة تمشي على طول بدون ما ننتظر الوقت يخلص.
  const TIMES = { action: 30000, react: 15000, duel: 15000, lose: 15000, swap: 20000, pick: 20000, offline: 3000, hold: 8000, showdown: 4200, between: 2600, minReact: 3500 };
  const POINTS = { win: 3, catch: 1, bluff: 1 };
  // ألقاب الجولة: كل لقب مربوط بإحصائية، ويروح لصاحب أعلى رقم بس إذا ما فيه تعادل
  const AWARD_STATS = [['twoface', 'bluffs'], ['honest', 'truths'], ['busted', 'caught'], ['detective', 'catches']];
  const MAX_PLAYERS = 8;
  const MUST_STAB = 10;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function fail(msg) {
    const e = new Error(msg);
    e.userFacing = true;
    return e;
  }

  const isAlive = (p) => p.cards.some((c) => !c.out);

  class Game {
    constructor(onChange) {
      this.onChange = onChange || function () {};
      this.players = [];
      this.hostId = null;
      this.timer = null;
      this.round = 0;
      // نقاط الجلسة تبقى من جولة لجولة
      this.session = {};
      // recycle: الكرت اللي يطيح يرجع للكومة (الافتراضي). false = كلاسيكي، يبقى برا اللعب
      this.settings = { recycle: true };
      this.reset();
    }

    reset() {
      this.clearTimer();
      this.phase = 'lobby';
      this.deck = [];
      this.turn = 0;
      this.ctx = null;
      this.react = null;
      this.loss = null;
      this.swap = null;
      this.picks = null;
      this.winner = null;
      this.log = [];
      this.logSeq = 0;
      this.lastReveal = null;
      this.roundStats = {};
      this.showdown = null;
      this.duel = null;
      this.awards = [];
    }

    /* ---------- أدوات ---------- */
    player(id) { return this.players.find((p) => p.id === id); }
    name(id) { const p = this.player(id); return p ? p.name : '؟'; }
    cur() { return this.players[this.turn]; }
    aliveIds() { return this.players.filter(isAlive).map((p) => p.id); }
    inGame() { return !['lobby', 'over'].includes(this.phase); }

    addLog(text, kind, sfx) {
      this.log.push({ id: ++this.logSeq, text, kind: kind || 'info', sfx: sfx || null });
      if (this.log.length > 120) this.log.splice(0, this.log.length - 120);
    }

    draw() {
      const c = this.deck.pop();
      return c || CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)];
    }

    clearTimer() {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.deadline = 0;
      this.timerMs = 0;
    }

    armTimer(ms) {
      this.clearTimer();
      this.deadline = Date.now() + ms;
      this.timerMs = ms;
      this.timer = setTimeout(() => {
        this.timer = null;
        this.deadline = 0;
        try { this.onTimeout(); } catch (e) { console.error(e); }
        this.onChange();
      }, ms);
    }

    /* ---------- اللاعبين ---------- */
    addPlayer(id, name, token, bot) {
      if (this.phase !== 'lobby') throw fail('اللعبة بدأت، انتظر الجولة الجاية');
      if (this.players.length >= MAX_PLAYERS) throw fail('الغرفة فل (٨ لاعبين)');
      let clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'ضيف';
      const base = clean;
      let n = 2;
      while (this.players.some((p) => p.name === clean)) clean = base + ' ' + n++;
      const p = { id, name: clean, token, coins: 0, cards: [], connected: true, bot: !!bot };
      this.players.push(p);
      if (!this.hostId) this.hostId = id;
      return p;
    }

    setConnected(id, on) {
      const p = this.player(id);
      if (!p) return;
      p.connected = on;
      if (!on && this.phase === 'lobby' && id !== this.hostId) {
        this.players = this.players.filter((x) => x.id !== id);
        return;
      }
      if (!on && this.react && this.react.eligible.includes(id) && !this.react.passed.includes(id)) {
        this.react.passed.push(id);
        if (this.react.passed.length >= this.react.eligible.length) this.allPassed();
      } else if (!on && this.timer) {
        const waitingOn =
          (this.phase === 'action' && this.cur().id === id) ||
          (this.phase === 'lose' && this.loss.pid === id) ||
          (this.phase === 'swap' && this.swap.pid === id);
        if (waitingOn) this.armTimer(TIMES.offline);
      }
    }

    /* ---------- الأوامر ---------- */
    apply(pid, m) {
      try {
        if (!this.player(pid)) throw fail('ما لقيناك في الغرفة');
        switch (m && m.op) {
          case 'start': this.start(pid); break;
          case 'pick': this.pick(pid, m.ch); break;
          case 'action': this.doAction(pid, m.type, m.target); break;
          case 'pass': this.pass(pid); break;
          case 'hold': this.hold(pid); break;
          case 'challenge': this.challenge(pid); break;
          case 'insist': this.insist(pid, !!m.yes); break;
          case 'recheck': this.recheck(pid, !!m.reveal); break;
          case 'block': this.block(pid, m.ch); break;
          case 'lose': this.chooseLoss(pid, m.index); break;
          case 'swap': this.chooseSwap(pid, m.keep); break;
          case 'rematch': this.rematch(pid); break;
          case 'again': this.again(pid); break;
          case 'settings': this.setSettings(pid, m.settings); break;
          case 'kick': this.kick(pid, m.target); break;
          default: throw fail('حركة غير معروفة');
        }
        this.onChange();
        return null;
      } catch (e) {
        if (e.userFacing) return e.message;
        console.error(e);
        return 'صار خطأ، جرّب مرة ثانية';
      }
    }

    start(pid) {
      if (pid !== this.hostId) throw fail('صاحب الغرفة بس يقدر يبدأ');
      if (this.phase !== 'lobby') throw fail('اللعبة شغالة');
      const n = this.players.length;
      if (n < 2) throw fail('تحتاجون لاعبين على الأقل');
      this.reset();
      this.round++;
      // ٢–٦ لاعبين: ٣ نسخ من كل شخصية (١٥ كرت). ٧–٨: ٤ نسخ (٢٠ كرت). دايم بالتساوي.
      const copies = n > 6 ? 4 : 3;
      this.copies = copies;
      for (const ch of CHAR_IDS) for (let i = 0; i < copies; i++) this.deck.push(ch);
      shuffle(this.deck);
      this.players.forEach((p) => { p.cards = []; p.coins = n === 2 ? 1 : 2; });
      this.turn = Math.floor(Math.random() * n);
      // الكروت دايم عشوائية، محد يختار كرته
      this.players.forEach((p) => { p.cards = [{ ch: this.draw(), out: false }, { ch: this.draw(), out: false }]; });
      this.addLog(n === 2 ? 'بدأت الجولة! كل واحد معه دينار وكرتين' : 'بدأت الجولة! كل واحد معه دينارين وكرتين', 'sys', 'shuffle');
      this.beginTurn();
    }

    pick(pid, ch) {
      if (this.phase !== 'pick') throw fail('مو وقت الاختيار');
      if (!CHARS[ch]) throw fail('شخصية غير معروفة');
      if (this.picks[pid]) throw fail('اخترت خلاص');
      this.picks[pid] = ch;
      if (this.players.every((p) => this.picks[p.id])) this.finishPick();
    }

    finishPick() {
      this.clearTimer();
      // الكرت المختار ينسحب من نفس الكومة، عشان تبقى ١٥ كرت بالتساوي
      this.players.forEach((p) => {
        const ch = this.picks[p.id] || CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)];
        const at = this.deck.indexOf(ch);
        if (at >= 0) this.deck.splice(at, 1);
        p.cards = [{ ch, out: false }];
      });
      shuffle(this.deck);
      this.players.forEach((p) => p.cards.push({ ch: this.draw(), out: false }));
      this.picks = null;
      this.addLog('كل واحد أخذ كرته الثانية عشوائي. يلا!', 'sys', 'shuffle');
      this.beginTurn();
    }

    beginTurn() {
      this.phase = 'action';
      this.ctx = null;
      this.react = null;
      this.loss = null;
      this.swap = null;
      const p = this.cur();
      this.armTimer(p.connected ? TIMES.action : TIMES.offline);
    }

    doAction(pid, type, targetId) {
      if (this.phase !== 'action') throw fail('مو وقت الحركات');
      const p = this.cur();
      if (p.id !== pid) throw fail('مو دورك');
      const A = ACTIONS[type];
      if (!A) throw fail('حركة غير معروفة');
      if (p.coins >= MUST_STAB && type !== 'stab') throw fail('معك ١٠ دنانير أو أكثر، لازم تاخذ ثأرك');
      if (p.coins < A.cost) throw fail('ما معك دنانير كفاية');
      let t = null;
      if (A.target) {
        t = this.player(targetId);
        if (!t || t.id === pid || !isAlive(t)) throw fail('اختر لاعب ثاني');
        if (type === 'steal' && t.coins === 0) throw fail('هذا ما معه ولا دينار');
      }
      p.coins -= A.cost;
      this.lastReveal = null;
      this.ctx = { type, actor: pid, target: t ? t.id : null, claim: A.claim, blocker: null, blockClaim: null, challenger: null };

      const a = p.name;
      const tn = t ? t.name : '';
      const lines = {
        salary: `${a} أخذ الكسب (+١)`,
        aid: `${a} يطلب العطيّة (+٢)`,
        stab: `${a} دفع ٧ وأخذ ثأره من ${tn}!`,
        tax: `${a} يقول إنه الشيخ وبياخذ الإتاوة (+٣)`,
        steal: `${a} يقول إنه الصعلوك وبيسلب ${tn}`,
        snipe: `${a} يقول إنه الرامي، ودفع ٣ عشان يرمي ${tn}`,
        swap: `${a} يقول إنه العرّاف وبيبدّل كروته`,
      };
      this.addLog(lines[type], type === 'stab' ? 'attack' : 'action', { salary: 'coins', stab: 'stab', tax: 'ch-sheikh', steal: 'ch-thief', snipe: 'ch-sniper', swap: 'ch-joker' }[type]);

      if (A.claim) this.openReact('challenge', this.aliveIds().filter((id) => id !== pid));
      else if (A.blockers) this.openBlock();
      else this.execute();
    }

    openReact(phase, eligible) {
      this.phase = phase;
      this.react = { eligible, passed: eligible.filter((id) => !this.player(id).connected), openedAt: Date.now() };
      if (this.react.passed.length >= eligible.length) return this.allPassed();
      this.armTimer(TIMES.react);
    }

    openBlock() {
      const A = ACTIONS[this.ctx.type];
      if (A.target) {
        const t = this.player(this.ctx.target);
        if (!isAlive(t)) return this.endTurn();
        this.openReact('block', [t.id]);
      } else {
        this.openReact('block', this.aliveIds().filter((id) => id !== this.ctx.actor));
      }
    }

    /* لما أحد يضغط «كذّاب!» ويطلع له التأكيد، نعطيه ثواني زيادة مرة وحدة بس */
    hold(pid) {
      if (!this.react || !this.react.eligible.includes(pid) || this.react.passed.includes(pid)) return;
      this.react.held = this.react.held || [];
      if (this.react.held.includes(pid)) return;
      this.react.held.push(pid);
      if (this.deadline - Date.now() < TIMES.hold) this.armTimer(TIMES.hold);
    }

    pass(pid) {
      if (!this.react) throw fail('ما فيه شي تمرّره');
      if (!this.react.eligible.includes(pid)) throw fail('مو لك هالمرة');
      if (this.react.passed.includes(pid)) return;
      this.react.passed.push(pid);
      if (this.react.passed.length >= this.react.eligible.length) {
        // لو الكل مرّر بسرعة، يبقى الادّعاء على الشاشة ٣٫٥ ثانية على الأقل عشان الكل يقرأه
        const shown = Date.now() - (this.react.openedAt || 0);
        if (shown < TIMES.minReact) this.armTimer(TIMES.minReact - shown);
        else this.allPassed();
      }
    }

    stat(pid, key, points) {
      const z = { wins: 0, points: 0, bluffs: 0, truths: 0, caught: 0, catches: 0 };
      const s = this.session[pid] || (this.session[pid] = { ...z });
      const r = this.roundStats[pid] || (this.roundStats[pid] = { bluffs: 0, truths: 0, caught: 0, catches: 0 });
      if (key) { s[key]++; if (key in r) r[key]++; }
      if (points) s.points += points;
    }

    // ادّعاء محد كذّبه: إذا كان معه الكرت فهو صادق، وإلا كذبة مشت
    tallyUnchallenged(pid, claim) {
      const p = this.player(pid);
      if (!p) return;
      if (p.cards.some((c) => !c.out && c.ch === claim)) this.stat(pid, 'truths');
      else this.stat(pid, 'bluffs', POINTS.bluff);
    }

    allPassed() {
      this.clearTimer();
      const ph = this.phase;
      this.react = null;
      if (ph === 'challenge') { this.tallyUnchallenged(this.ctx.actor, this.ctx.claim); this.afterClaimOK(); }
      else if (ph === 'block') this.execute();
      else if (ph === 'blockChallenge') {
        this.tallyUnchallenged(this.ctx.blocker, this.ctx.blockClaim);
        this.addLog(`محد كذّب ${this.name(this.ctx.blocker)}، والحركة انصدّت`, 'block');
        this.endTurn();
      }
    }

    challenge(pid) {
      if (!['challenge', 'blockChallenge'].includes(this.phase)) throw fail('مو وقت التكذيب');
      if (!this.react.eligible.includes(pid) || this.react.passed.includes(pid)) throw fail('ما تقدر تكذّب الحين');
      this.clearTimer();
      const stage = this.phase === 'challenge' ? 'action' : 'block';
      const claimantId = stage === 'action' ? this.ctx.actor : this.ctx.blocker;
      const claim = stage === 'action' ? this.ctx.claim : this.ctx.blockClaim;
      this.ctx.challenger = pid;
      this.react = null;
      this.addLog(`${this.name(pid)} قال لـ${this.name(claimantId)}: كذّاب!`, 'challenge', 'liar');
      // الصملة: المدّعي يصمل ولا ينسحب، وبعدين المكذّب يكشف ولا يتراجع
      this.duel = { claimant: claimantId, challenger: pid, claim, stage, step: 'insist' };
      this.phase = 'duel';
      this.armTimer(this.player(claimantId).connected ? TIMES.duel : TIMES.offline);
    }

    // المدّعي: يصمل (متأكد إن معه الكرت) ولا ينسحب ويدفع دينار
    insist(pid, yes) {
      const d = this.duel;
      if (this.phase !== 'duel' || !d || d.step !== 'insist' || d.claimant !== pid) throw fail('مو دورك تقرر');
      this.clearTimer();
      const c = this.player(d.claimant);
      const ch = this.player(d.challenger);
      if (!yes) {
        const paid = Math.min(1, c.coins);
        c.coins -= paid; ch.coins += paid;
        this.addLog(`${c.name} انسحب: ما معه ${CHARS[d.claim].name}${paid ? `، ودفع دينار لـ${ch.name}` : ''}`, 'lie', 'busted');
        this.stat(c.id, 'caught');
        this.stat(ch.id, 'catches', POINTS.catch);
        this.duel = null;
        if (this.checkWin()) return;
        // انسحب من الحركة: تبطل. انسحب من الصدّ: الحركة تمشي
        return d.stage === 'action' ? this.endTurn() : this.execute();
      }
      this.addLog(`${c.name} صمل: «معي ${CHARS[d.claim].name}!»`, 'block', 'block');
      d.step = 'recheck';
      this.armTimer(ch.connected ? TIMES.duel : TIMES.offline);
    }

    // المكذّب بعد ما صمل خصمه: يكشف ورقه ولا يتراجع ويدفع دينار
    recheck(pid, reveal) {
      const d = this.duel;
      if (this.phase !== 'duel' || !d || d.step !== 'recheck' || d.challenger !== pid) throw fail('مو دورك تقرر');
      this.clearTimer();
      const c = this.player(d.claimant);
      if (reveal) return this.startShowdown();
      const ch = this.player(d.challenger);
      const paid = Math.min(1, ch.coins);
      ch.coins -= paid; c.coins += paid;
      this.addLog(`${ch.name} تراجع عن التكذيب${paid ? ` ودفع دينار لـ${c.name}` : ''}`, 'truth', 'coins');
      this.duel = null;
      this.ctx.challenger = null;
      this.tallyUnchallenged(c.id, d.claim);
      if (d.stage === 'action') return this.afterClaimOK();
      this.addLog(`الصدّ ثبت، والحركة ما مشت`, 'block');
      return this.endTurn();
    }

    // لحظة الكشف: الكل يشوف الكرت ينقلب قبل ما أحد يخسر
    startShowdown() {
      const d = this.duel;
      this.duel = null;
      const c = this.player(d.claimant);
      this.showdown = { claimant: d.claimant, challenger: d.challenger, claim: d.claim, stage: d.stage, honest: c.cards.some((k) => !k.out && k.ch === d.claim) };
      this.phase = 'showdown';
      this.armTimer(TIMES.showdown);
    }

    finishShowdown() {
      const s = this.showdown;
      this.showdown = null;
      this.resolveChallenge(s.claimant, s.challenger, s.claim, s.stage);
    }

    resolveChallenge(claimantId, challengerId, claim, stage) {
      const c = this.player(claimantId);
      const idx = c.cards.findIndex((k) => !k.out && k.ch === claim);
      if (idx >= 0) {
        this.addLog(`${c.name} طلع صادق، معه ${CHARS[claim].name}`, 'truth');
        this.lastReveal = { pid: c.id, ch: claim, seq: this.logSeq };
        this.stat(c.id, 'truths');
        this.deck.push(claim);
        shuffle(this.deck);
        c.cards[idx] = { ch: this.draw(), out: false };
        this.requireLoss(challengerId, stage === 'action' ? 'claimHonest' : 'blockHonest');
      } else {
        this.addLog(`انكشف ${c.name}! ما معه ${CHARS[claim].name}`, 'lie');
        this.stat(c.id, 'caught');
        this.stat(challengerId, 'catches', POINTS.catch);
        this.requireLoss(claimantId, stage === 'action' ? 'actionLie' : 'blockLie');
      }
    }

    block(pid, ch) {
      if (this.phase !== 'block') throw fail('مو وقت الصدّ');
      if (!this.react.eligible.includes(pid) || this.react.passed.includes(pid)) throw fail('ما تقدر تصدّ الحين');
      const A = ACTIONS[this.ctx.type];
      if (!A.blockers.includes(ch)) throw fail('هالشخصية ما تصدّ هالحركة');
      this.clearTimer();
      this.ctx.blocker = pid;
      this.ctx.blockClaim = ch;
      this.react = null;
      this.addLog(`${this.name(pid)} يقول إنه ${CHARS[ch].name} ويصدّ!`, 'block', 'ch-' + ch);
      this.openReact('blockChallenge', this.aliveIds().filter((id) => id !== pid));
    }

    requireLoss(pid, next) {
      const p = this.player(pid);
      const live = p.cards.map((c, i) => i).filter((i) => !p.cards[i].out);
      if (live.length === 0) return this.cont(next);
      if (live.length === 1) {
        this.revealCard(p, live[0]);
        return this.cont(next);
      }
      this.phase = 'lose';
      this.loss = { pid, next };
      this.armTimer(p.connected ? TIMES.lose : TIMES.offline);
    }

    chooseLoss(pid, index) {
      if (this.phase !== 'lose' || this.loss.pid !== pid) throw fail('مو مطلوب منك تكشف كرت');
      const p = this.player(pid);
      const c = p.cards[index];
      if (!c || c.out) throw fail('اختر كرت مخفي');
      this.clearTimer();
      this.revealCard(p, index);
      const next = this.loss.next;
      this.loss = null;
      this.cont(next);
    }

    revealCard(p, i) {
      p.cards[i].out = true;
      const ch = CHARS[p.cards[i].ch];
      // وضع التدوير: الكرت يبان عند اللاعب كروح طايحة، بس نسخته ترجع للكومة وتنخلط
      const back = this.settings.recycle;
      if (back) {
        this.deck.push(p.cards[i].ch);
        shuffle(this.deck);
      }
      this.addLog(`${p.name} خسر ${ch.name} ${ch.icon}${back ? ' (رجع للكومة)' : ''}`, 'loss', 'slap');
      if (!isAlive(p)) this.addLog(`${p.name} طاح من اللعبة`, 'out', 'out');
    }

    cont(next) {
      if (this.checkWin()) return;
      switch (next) {
        case 'claimHonest': return this.afterClaimOK();
        case 'actionLie': return this.endTurn();
        case 'blockHonest':
          this.addLog('الصدّ ثبت، والحركة ما مشت', 'block');
          return this.endTurn();
        case 'blockLie': return this.execute();
        default: return this.endTurn();
      }
    }

    afterClaimOK() {
      const A = ACTIONS[this.ctx.type];
      if (A.blockers) this.openBlock();
      else this.execute();
    }

    execute() {
      this.clearTimer();
      this.react = null;
      const { type } = this.ctx;
      const a = this.player(this.ctx.actor);
      const t = this.ctx.target ? this.player(this.ctx.target) : null;
      switch (type) {
        case 'salary': a.coins += 1; break;
        case 'aid': a.coins += 2; this.addLog(`${a.name} أخذ العطيّة (+٢)`, 'coin', 'coins'); break;
        case 'tax': a.coins += 3; this.addLog(`${a.name} أخذ الإتاوة (+٣)`, 'coin', 'coins'); break;
        case 'steal': {
          if (!isAlive(t)) break;
          const amt = Math.min(2, t.coins);
          t.coins -= amt;
          a.coins += amt;
          this.addLog(`${a.name} سلب ${amt === 2 ? 'دينارين' : 'دينار'} من ${t.name}`, 'coin', 'steal');
          break;
        }
        case 'stab':
        case 'snipe':
          if (t && isAlive(t)) {
            if (type === 'snipe') this.addLog(`الرمية أصابت ${t.name}`, 'attack', 'shot');
            return this.requireLoss(t.id, 'executed');
          }
          break;
        case 'swap': return this.startSwap(a);
      }
      this.endTurn();
    }

    startSwap(a) {
      const liveIdx = a.cards.map((c, i) => i).filter((i) => !a.cards[i].out);
      const options = liveIdx.map((i) => a.cards[i].ch).concat([this.draw(), this.draw()]);
      this.swap = { pid: a.id, options, keep: liveIdx.length, liveIdx };
      this.phase = 'swap';
      this.armTimer(a.connected ? TIMES.swap : TIMES.offline);
    }

    chooseSwap(pid, keep) {
      if (this.phase !== 'swap' || this.swap.pid !== pid) throw fail('مو وقت الكهانة');
      if (!Array.isArray(keep)) throw fail('اختر الكروت');
      const uniq = [...new Set(keep.map(Number))];
      if (uniq.length !== this.swap.keep || uniq.some((i) => !(i >= 0 && i < this.swap.options.length))) {
        throw fail(`اختر ${this.swap.keep === 1 ? 'كرت واحد' : 'كرتين'}`);
      }
      this.finishSwap(uniq);
    }

    finishSwap(keep) {
      this.clearTimer();
      const s = this.swap;
      const a = this.player(s.pid);
      s.liveIdx.forEach((ci, k) => { a.cards[ci].ch = s.options[keep[k]]; });
      s.options.forEach((ch, i) => { if (!keep.includes(i)) this.deck.push(ch); });
      shuffle(this.deck);
      this.swap = null;
      this.addLog(`${a.name} بدّل كروته`, 'action', 'shuffle');
      this.endTurn();
    }

    endTurn() {
      this.clearTimer();
      this.ctx = null;
      this.react = null;
      this.loss = null;
      this.swap = null;
      if (this.checkWin()) return;
      const n = this.players.length;
      for (let k = 1; k <= n; k++) {
        const i = (this.turn + k) % n;
        if (isAlive(this.players[i])) { this.turn = i; break; }
      }
      // وقفة قصيرة عشان الكل يستوعب وش صار قبل الدور الجاي
      this.phase = 'between';
      this.armTimer(TIMES.between);
    }

    checkWin() {
      if (!this.inGame()) return this.phase === 'over';
      const alive = this.players.filter(isAlive);
      if (alive.length > 1) return false;
      this.clearTimer();
      this.phase = 'over';
      this.ctx = null; this.react = null; this.loss = null; this.swap = null;
      this.winner = alive[0] ? alive[0].id : null;
      if (alive[0]) {
        this.addLog(` ${alive[0].name} كسب الجولة!`, 'win', 'win');
        this.stat(alive[0].id, 'wins', POINTS.win);
      }
      this.awards = [];
      for (const [id, key] of AWARD_STATS) {
        const rows = Object.entries(this.roundStats).filter(([pid]) => this.player(pid)).map(([pid, r]) => [pid, r[key]]);
        const max = Math.max(0, ...rows.map((r) => r[1]));
        const top = rows.filter((r) => r[1] === max);
        if (max > 0 && top.length === 1) this.awards.push({ id, pid: top[0][0], count: max });
      }
      return true;
    }

    // جولة ثانية على طول بنفس اللاعبين، والنقاط تبقى
    again(pid) {
      if (pid !== this.hostId) throw fail('صاحب الغرفة بس يقدر يبدأ جولة ثانية');
      if (this.phase !== 'over') throw fail('الجولة ما خلصت');
      this.players = this.players.filter((p) => p.connected || p.bot || p.id === this.hostId);
      if (this.players.length < 2) throw fail('تحتاجون لاعبين على الأقل');
      this.phase = 'lobby';
      this.start(pid);
    }

    rematch(pid) {
      if (pid !== this.hostId) throw fail('صاحب الغرفة بس يقدر يعيد');
      if (this.phase !== 'over') throw fail('الجولة ما خلصت');
      this.players = this.players.filter((p) => p.connected || p.id === this.hostId);
      this.players.forEach((p) => { p.cards = []; p.coins = 0; });
      this.reset();
    }

    kick(pid, target) {
      if (pid !== this.hostId) throw fail('صاحب الغرفة بس يقدر يطلّع أحد');
      if (this.phase !== 'lobby') throw fail('ما تقدر تطلّع أحد وسط الجولة');
      if (target === this.hostId) throw fail('ما تقدر تطلّع نفسك');
      if (!this.player(target)) throw fail('اللاعب مو موجود');
      this.players = this.players.filter((p) => p.id !== target);
    }

    setSettings(pid, st) {
      if (pid !== this.hostId) throw fail('صاحب الغرفة بس يغيّر الإعدادات');
      if (this.phase !== 'lobby') throw fail('ما تقدر تغيّر الإعدادات وسط الجولة');
      if (!st || typeof st !== 'object') throw fail('إعدادات غير صحيحة');
      if ('recycle' in st) this.settings.recycle = !!st.recycle;
    }

    onTimeout() {
      switch (this.phase) {
        case 'action': {
          const p = this.cur();
          if (p.coins >= MUST_STAB) {
            const targets = this.aliveIds().filter((id) => id !== p.id);
            this.doAction(p.id, 'stab', targets[Math.floor(Math.random() * targets.length)]);
          } else {
            this.doAction(p.id, 'salary');
          }
          break;
        }
        case 'challenge':
        case 'block':
        case 'blockChallenge':
          this.allPassed();
          break;
        case 'lose': {
          const p = this.player(this.loss.pid);
          const i = p.cards.findIndex((c) => !c.out);
          this.revealCard(p, i);
          const next = this.loss.next;
          this.loss = null;
          this.cont(next);
          break;
        }
        case 'swap':
          this.finishSwap(this.swap.liveIdx.map((_, k) => k));
          break;
        case 'pick':
          this.finishPick();
          break;
        case 'showdown':
          this.finishShowdown();
          break;
        case 'duel':
          // ما ردّ: المدّعي يصمل، والمكذّب يكشف
          if (this.duel.step === 'insist') this.insist(this.duel.claimant, true);
          else this.startShowdown();
          break;
        case 'between':
          this.beginTurn();
          break;
      }
    }

    /* ---------- اللي يشوفه كل لاعب ---------- */
    view(me) {
      const inGame = this.phase !== 'lobby';
      return {
        phase: this.phase,
        hostId: this.hostId,
        round: this.round,
        me,
        turn: inGame && this.players[this.turn] ? this.players[this.turn].id : null,
        players: this.players.map((p) => ({
          id: p.id,
          name: p.name,
          coins: p.coins,
          connected: p.connected,
          bot: !!p.bot,
          alive: !inGame || isAlive(p),
          cards: p.cards.map((c) => (c.out || p.id === me ? { ch: c.ch, out: c.out } : { hidden: true })),
        })),
        ctx: this.ctx ? { ...this.ctx } : null,
        react: this.react ? { eligible: this.react.eligible.slice(), passed: this.react.passed.slice() } : null,
        loss: this.loss ? { pid: this.loss.pid } : null,
        showdown: this.showdown ? { ...this.showdown } : null,
        duel: this.duel ? { ...this.duel } : null,
        swap: this.swap ? (this.swap.pid === me ? { pid: this.swap.pid, options: this.swap.options.slice(), keep: this.swap.keep } : { pid: this.swap.pid }) : null,
        picked: this.picks ? this.players.map((p) => p.id).filter((id) => this.picks[id]) : null,
        myPick: this.picks ? this.picks[me] || null : null,
        msLeft: this.deadline ? Math.max(0, this.deadline - Date.now()) : 0,
        msTotal: this.timerMs || 0,
        log: this.log.slice(-60),
        winner: this.winner,
        deck: this.deck.length,
        copies: this.copies || 3,
        settings: { ...this.settings },
        lastReveal: this.lastReveal,
        awards: this.awards.slice(),
        board: this.players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, ...(this.session[p.id] || { wins: 0, points: 0, bluffs: 0, truths: 0, caught: 0, catches: 0 }) }))
          .sort((a, b) => b.points - a.points || b.wins - a.wins),
      };
    }

    snapshot() {
      const s = {};
      for (const k of ['players', 'hostId', 'round', 'copies', 'settings', 'phase', 'deck', 'turn', 'ctx', 'react', 'loss', 'swap', 'picks', 'winner', 'log', 'logSeq', 'lastReveal', 'showdown', 'duel', 'session', 'roundStats', 'awards']) s[k] = this[k];
      return JSON.parse(JSON.stringify(s));
    }

    restore(s) {
      Object.assign(this, s);
      this.players.forEach((p) => { if (p.id !== this.hostId && !p.bot) p.connected = false; });
      if (this.inGame()) {
        const ms = { action: TIMES.action, challenge: TIMES.react, block: TIMES.react, blockChallenge: TIMES.react, lose: TIMES.lose, swap: TIMES.swap, pick: TIMES.pick, showdown: TIMES.showdown, duel: TIMES.duel, between: TIMES.between }[this.phase];
        if (ms) this.armTimer(ms);
      }
    }
  }

  root.Wajhain = { Game, CHARS, CHAR_IDS, ACTIONS, TIMES, POINTS, MAX_PLAYERS, MUST_STAB, isAlive };
})(typeof window !== 'undefined' ? window : globalThis);
