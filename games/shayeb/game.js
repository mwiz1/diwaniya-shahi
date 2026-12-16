/* الشايب — القوانين.
   نشيل شايب واحد (K) من الورق، فيبقى ثلاث شيبان: اثنين يتزاوجون وواحد يبقى بلا زوج.
   كل واحد يسحب ورقة من اللي جنبه، وإذا طلع له زوج ينزّله. اللي يخلص ورقه ينجو،
   وآخر واحد يبقى معه الشايب هو الخسران. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle } = root.PartyBase || require('../../core/base.js');
  const C = root.PartyCards || require('../../core/cards.js');

  const TURN_MS = 25000;

  class Shayeb extends BaseGame {
    constructor(onChange) {
      super(onChange, { min: 2, max: 6 });
      this.losses = {};
    }

    startGame() {
      let d = C.deck();
      const kings = d.filter((c) => C.rank(c) === 'K');
      const drop = kings[Math.floor(Math.random() * 4)];
      d = shuffle(d.filter((c) => c !== drop));
      this.order = shuffle(this.active().map((p) => p.id));
      this.hands = {};
      for (const id of this.order) this.hands[id] = [];
      d.forEach((c, i) => this.hands[this.order[i % this.order.length]].push(c));
      this.pile = [];
      this.out = [];
      for (const id of this.order) this.dropPairs(id, true);
      for (const id of this.order) this.hands[id] = shuffle(this.hands[id]);
      this.last = null;
      this.hover = null;
      this.loser = null;
      this.phase = 'draw';
      this.round++;
      for (const id of this.order) if (!this.hands[id].length) this.out.push(id);
      this.turn = this.order.find((id) => this.hands[id].length);
      this.checkEnd();
      if (this.phase === 'draw') this.setTimer(TURN_MS);
    }

    // نزّل كل الأزواج من يد اللاعب
    dropPairs(id, quiet) {
      const h = this.hands[id];
      const by = {};
      for (const c of h) (by[C.rank(c)] = by[C.rank(c)] || []).push(c);
      const gone = [];
      for (const cs of Object.values(by)) for (let i = 0; i + 1 < cs.length; i += 2) gone.push(cs[i], cs[i + 1]);
      if (gone.length) {
        this.hands[id] = h.filter((c) => !gone.includes(c));
        for (let i = 0; i < gone.length; i += 2) this.pile.push([gone[i], gone[i + 1], id]);
      }
      return gone.length / 2;
    }

    alive() { return this.order.filter((id) => this.hands[id].length); }
    nextAlive(id) {
      const n = this.order.length;
      let i = this.order.indexOf(id);
      for (let k = 1; k <= n; k++) { const x = this.order[(i + k) % n]; if (x !== id && this.hands[x].length) return x; }
      return null;
    }
    targetOf(id) { return this.nextAlive(id); }

    onAct(p, m) {
      if (m.op === 'shuffle') {
        if (!this.hands || !this.hands[p.id]) return 'ما معك ورق.';
        this.hands[p.id] = shuffle(this.hands[p.id]);
        this.shuffled = { by: p.id, n: (this.shuffled ? this.shuffled.n : 0) + 1 };
        return null;
      }
      if (m.op === 'hover') {
        if (this.phase !== 'draw' || this.turn !== p.id) return 'مو دورك.';
        const i = m.i == null ? null : m.i | 0;
        this.hover = i;
        return null;
      }
      if (m.op !== 'draw') return 'حركة مو معروفة.';
      if (this.phase !== 'draw') return 'استنى.';
      if (this.turn !== p.id) return 'مو دورك.';
      return this.draw(p.id, m.i | 0);
    }

    draw(id, i) {
      const from = this.targetOf(id);
      if (!from) return 'ما فيه أحد تسحب منه.';
      const th = this.hands[from];
      if (i < 0 || i >= th.length) i = Math.floor(Math.random() * th.length);
      const card = th.splice(i, 1)[0];
      this.hands[id].push(card);
      const r = C.rank(card);
      let paired = null;
      const mate = this.hands[id].find((c) => c !== card && C.rank(c) === r);
      if (mate) {
        this.hands[id] = this.hands[id].filter((c) => c !== card && c !== mate);
        this.pile.push([mate, card, id]);
        paired = r;
      } else {
        // الورقة الجديدة تنحط في مكان عشوائي عشان محد يعرف وينها
        this.hands[id].pop();
        this.hands[id].splice(Math.floor(Math.random() * (this.hands[id].length + 1)), 0, card);
      }
      this.last = { by: id, from, card, paired, id: (this.last ? this.last.id : 0) + 1 };
      this.hover = null;
      const name = (x) => this.player(x).name;
      if (paired) this.say(`${name(id)} سحب من ${name(from)} وطلع له زوج ${C.RANK_PL[paired]}`);
      for (const x of [from, id]) {
        if (!this.hands[x].length && !this.out.includes(x)) {
          this.out.push(x);
          this.say(`${name(x)} خلّص ورقه ونجا 🎉`, 'good');
        }
      }
      if (this.checkEnd()) return null;
      // الدور ينتقل للي سحبنا منه، وهو يسحب من اللي بعده
      this.turn = this.hands[from].length ? from : this.nextAlive(id);
      this.setTimer(TURN_MS);
      return null;
    }

    checkEnd() {
      const alive = this.alive();
      if (alive.length > 1) return false;
      this.phase = 'over';
      this.clearTimer();
      this.loser = alive[0] || null;
      if (this.loser) {
        this.losses[this.loser] = (this.losses[this.loser] || 0) + 1;
        this.say(`${this.player(this.loser).name} طلع الشايب! 👴`, 'bad');
      }
      for (const id of this.order) if (id !== this.loser) this.scores[id] = (this.scores[id] || 0) + 1;
      return true;
    }

    onTimeout() {
      if (this.phase === 'draw') {
        const from = this.targetOf(this.turn);
        if (from) this.draw(this.turn, Math.floor(Math.random() * this.hands[from].length));
      }
    }

    onLeaveMidGame(id) {
      if (!this.hands || !this.hands[id] || !this.hands[id].length) return;
      // ورق اللي طلع يروح للي بعده
      const to = this.nextAlive(id);
      if (to) { this.hands[to].push(...this.hands[id]); this.dropPairs(to); this.hands[to] = shuffle(this.hands[to]); }
      this.hands[id] = [];
      this.order = this.order.filter((x) => x !== id);
      if (!this.checkEnd() && this.turn === id) { this.turn = to; this.setTimer(TURN_MS); }
    }

    gameView(pid) {
      const last = this.last && (this.last.by === pid || this.last.from === pid) ? this.last : (this.last && Object.assign({}, this.last, { card: null }));
      return {
        order: this.order,
        counts: Object.fromEntries(this.order.map((id) => [id, this.hands[id].length])),
        hand: this.hands[pid] || null,
        turn: this.turn,
        target: this.phase === 'draw' ? this.targetOf(this.turn) : null,
        out: this.out,
        pile: this.pile.slice(-6),
        pileN: this.pile.length,
        last,
        hover: this.hover,
        shuffled: this.shuffled || null,
        loser: this.loser,
        losses: this.losses,
        // الخسران يشوف الكل ورقته الأخيرة
        loserCard: this.phase === 'over' && this.loser ? this.hands[this.loser][0] : null,
      };
    }

    botMove(id) {
      if (this.phase !== 'draw' || this.turn !== id) return null;
      const from = this.targetOf(id);
      if (!from) return null;
      return { op: 'draw', i: Math.floor(Math.random() * this.hands[from].length) };
    }
  }

  const api = { Shayeb };
  root.ShayebGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
