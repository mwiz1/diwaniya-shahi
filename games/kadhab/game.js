/* كذّاب — القوانين.
   الدور يطلب رقم بالترتيب (إكّة، ٢، ٣ … شايب، وبعدها يرجع). صاحب الدور ينزّل من ١ لـ٤ أوراق مقلوبة
   ويقول إنها من الرقم المطلوب، صادق أو كذّاب. أي واحد يقدر يصيح «كذّاب!»:
   إذا طلع كاذب ياخذ الكومة كلها، وإذا طلع صادق ياخذها اللي صاح. أول واحد يخلّص ورقه يفوز. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle } = root.PartyBase || require('../../core/base.js');
  const C = root.PartyCards || require('../../core/cards.js');

  const TURN_MS = 30000;
  const WINDOW_MS = 7000;
  const REVEAL_MS = 4200;

  class Kadhab extends BaseGame {
    constructor(onChange) { super(onChange, { min: 3, max: 6 }); }

    startGame() {
      const d = shuffle(C.deck());
      this.order = shuffle(this.active().map((p) => p.id));
      this.hands = {};
      for (const id of this.order) this.hands[id] = [];
      d.forEach((c, i) => this.hands[this.order[i % this.order.length]].push(c));
      for (const id of this.order) this.sortHand(id);
      this.pile = [];
      this.need = 0;
      this.turn = this.order[0];
      this.claim = null;
      this.reveal = null;
      this.winner = null;
      this.round++;
      this.phase = 'play';
      this.setTimer(TURN_MS);
    }

    sortHand(id) { this.hands[id].sort((a, b) => C.RANKS.indexOf(C.rank(a)) - C.RANKS.indexOf(C.rank(b))); }
    next(id) { const i = this.order.indexOf(id); return this.order[(i + 1) % this.order.length]; }
    needRank() { return C.RANKS[this.need % 13]; }
    others(id) { return this.order.filter((x) => x !== id); }

    onAct(p, m) {
      if (m.op === 'play') {
        if (this.phase !== 'play') return 'استنى.';
        if (this.turn !== p.id) return 'مو دورك.';
        const cards = Array.isArray(m.cards) ? [...new Set(m.cards.map(String))] : [];
        if (cards.length < 1 || cards.length > 4) return 'نزّل من ورقة لأربع.';
        if (!cards.every((c) => this.hands[p.id].includes(c))) return 'الورق مو معك.';
        return this.play(p.id, cards);
      }
      if (m.op === 'call' || m.op === 'pass') {
        if (this.phase !== 'window' || !this.claim) return 'فات الوقت.';
        if (this.claim.by === p.id) return 'ما تكذّب نفسك 😄';
        if (m.op === 'call') return this.call(p.id);
        this.claim.passed[p.id] = true;
        if (this.others(this.claim.by).every((x) => this.claim.passed[x] || !this.live(x))) this.endWindow();
        return null;
      }
      return 'حركة مو معروفة.';
    }

    live(id) { const p = this.player(id); return p && !p.waiting && (p.connected || p.bot); }

    play(id, cards) {
      this.hands[id] = this.hands[id].filter((c) => !cards.includes(c));
      this.pile.push(...cards);
      this.claim = { by: id, cards, rank: this.needRank(), n: cards.length, passed: {}, id: (this.claim ? this.claim.id : 0) + 1 };
      this.phase = 'window';
      this.setTimer(WINDOW_MS);
      return null;
    }

    call(caller) {
      const cl = this.claim;
      const lie = cl.cards.some((c) => C.rank(c) !== cl.rank);
      const taker = lie ? cl.by : caller;
      this.hands[taker].push(...this.pile);
      this.sortHand(taker);
      const n = this.pile.length;
      this.pile = [];
      this.reveal = { caller, by: cl.by, cards: cl.cards, rank: cl.rank, lie, taker, n };
      const nm = (x) => this.player(x).name;
      this.say(lie ? `${nm(caller)} صاد ${nm(cl.by)}! ياخذ ${n} ورقة` : `${nm(cl.by)} كان صادق! ${nm(caller)} ياخذ ${n} ورقة`, lie ? 'good' : 'bad');
      this.scoreCall = this.scoreCall || {};
      if (lie) this.scoreCall[caller] = (this.scoreCall[caller] || 0) + 1;
      this.phase = 'reveal';
      this.setTimer(REVEAL_MS);
      return null;
    }

    endWindow() {
      const cl = this.claim;
      if (!this.hands[cl.by].length) return this.win(cl.by);
      this.advance(cl.by);
    }

    advance(from) {
      this.need++;
      this.turn = this.next(from);
      this.claim = null;
      this.reveal = null;
      this.phase = 'play';
      this.setTimer(TURN_MS);
    }

    win(id) {
      this.winner = id;
      this.phase = 'over';
      this.clearTimer();
      this.scores[id] = (this.scores[id] || 0) + 1;
      this.say(`${this.player(id).name} خلّص ورقه وفاز! 🏆`, 'gold');
    }

    onTimeout() {
      if (this.phase === 'play') {
        // خلص الوقت: ننزّل عنه ورقة من الرقم المطلوب إذا عنده، وإلا أول ورقة
        const h = this.hands[this.turn];
        const own = h.filter((c) => C.rank(c) === this.needRank());
        this.play(this.turn, own.length ? own : [h[0]]);
      } else if (this.phase === 'window') this.endWindow();
      else if (this.phase === 'reveal') {
        const r = this.reveal;
        if (!this.hands[r.by].length) return this.win(r.by);
        this.advance(r.by);
      }
    }

    onLeaveMidGame(id) {
      if (!this.order || !this.order.includes(id)) return;
      const left = this.hands[id];
      const others = this.others(id);
      left.forEach((c, i) => this.hands[others[i % others.length]].push(c));
      for (const x of others) this.sortHand(x);
      const wasTurn = this.turn === id;
      const nx = this.next(id);
      this.order = others;
      delete this.hands[id];
      if (this.order.length < 2) { this.win(this.order[0]); return; }
      if (this.claim && this.claim.by === id) { this.claim = null; this.turn = nx; this.phase = 'play'; this.setTimer(TURN_MS); }
      else if (wasTurn) { this.turn = nx; this.setTimer(TURN_MS); }
    }

    gameView(pid) {
      return {
        order: this.order,
        counts: Object.fromEntries(this.order.map((id) => [id, this.hands[id].length])),
        hand: this.hands[pid] || null,
        turn: this.turn,
        need: this.needRank(),
        pileN: this.pile.length,
        claim: this.claim ? { by: this.claim.by, rank: this.claim.rank, n: this.claim.n, id: this.claim.id, passed: Object.keys(this.claim.passed) } : null,
        reveal: this.reveal,
        winner: this.winner,
        catches: this.scoreCall || {},
      };
    }

    botMove(id) {
      const h = this.hands && this.hands[id];
      if (!h) return null;
      if (this.phase === 'play' && this.turn === id) {
        const need = this.needRank();
        const own = h.filter((c) => C.rank(c) === need);
        let cards;
        if (own.length) {
          cards = own.slice(0, 4);
          if (cards.length < 4 && Math.random() < 0.2) {
            const extra = h.find((c) => C.rank(c) !== need);
            if (extra) cards.push(extra);
          }
        } else {
          // ما عنده: يكذب بورقة (وأحيانًا ثنتين)
          const pool = shuffle(h);
          cards = pool.slice(0, Math.random() < 0.25 && pool.length > 2 ? 2 : 1);
        }
        return { op: 'play', cards, delay: 1200 + Math.random() * 2000 };
      }
      if (this.phase === 'window' && this.claim && this.claim.by !== id && !this.claim.passed[id]) {
        const cl = this.claim;
        const mine = h.filter((c) => C.rank(c) === cl.rank).length;
        let p = 0.1;
        if (mine + cl.n > 4) p = 1;
        else if (this.hands[cl.by].length === 0) p = 0.65;
        else if (cl.n >= 3) p = 0.3;
        else if (mine >= 2) p = 0.25;
        return Math.random() < p ? { op: 'call', delay: 900 + Math.random() * 2500 } : { op: 'pass', delay: 1500 + Math.random() * 3000 };
      }
      return null;
    }
  }

  const api = { Kadhab };
  root.KadhabGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
