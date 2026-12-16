/* سين جيم — القوانين (تشتغل عند صاحب الغرفة، وفي node للاختبار) */
(function (root) {
  'use strict';
  const { BaseGame, shuffle } = root.PartyBase || require('../../core/base.js');
  const { CATS, Q } = root.SinJimBank || require('./questions.js');

  const SETTINGS = [
    { key: 'count', label: 'كم سؤال؟', def: 10, options: [[10, '١٠'], [15, '١٥'], [20, '٢٠'], [30, '٣٠']] },
    { key: 'time', label: 'وقت كل سؤال', def: 20, options: [[15, '١٥ ثانية'], [20, '٢٠ ثانية'], [30, '٣٠ ثانية']] },
    { key: 'cat', label: 'الفئة', def: 'all', options: [['all', 'من كل باب'], ...Object.entries(CATS)] },
  ];
  const REVEAL_MS = 5500;
  const BASE = 10;      // نقاط الجواب الصح
  const SPEED = 10;     // لين ١٠ نقاط زيادة على السرعة
  const STREAK = 5;     // ثلاث صح ورا بعض وفوق

  class SinJim extends BaseGame {
    constructor(onChange) {
      super(onChange, { min: 1, max: 8, settings: SETTINGS });
      this.used = []; // ما نكرر نفس السؤال في نفس الجلسة
    }

    pickQuestions() {
      const n = this.settings.count;
      let pool = Q.map((q, i) => i).filter((i) => this.settings.cat === 'all' || Q[i][0] === this.settings.cat);
      let fresh = pool.filter((i) => !this.used.includes(i));
      if (fresh.length < n) { this.used = this.used.filter((i) => !pool.includes(i)); fresh = pool; }
      let picked;
      if (this.settings.cat === 'all') {
        // نوزّع على الفئات بالتساوي تقريبًا
        const byCat = {};
        for (const i of shuffle(fresh)) (byCat[Q[i][0]] = byCat[Q[i][0]] || []).push(i);
        const cats = shuffle(Object.keys(byCat));
        picked = [];
        while (picked.length < n && cats.some((c) => byCat[c].length)) {
          for (const c of cats) if (byCat[c].length && picked.length < n) picked.push(byCat[c].pop());
        }
        picked = shuffle(picked);
      } else picked = shuffle(fresh).slice(0, n);
      this.used.push(...picked);
      return picked.map((i) => {
        const [cat, text, right, ...wrong] = Q[i];
        const opts = shuffle([right, ...wrong]);
        return { cat, text, opts, ans: opts.indexOf(right) };
      });
    }

    startGame() {
      this.qs = this.pickQuestions();
      this.qi = -1;
      this.streak = {};
      this.right = {};
      for (const p of this.active()) { this.streak[p.id] = 0; this.right[p.id] = 0; }
      this.next();
    }

    next() {
      this.qi++;
      if (this.qi >= this.qs.length) {
        this.phase = 'over';
        this.clearTimer();
        return;
      }
      this.round = this.qi + 1;
      this.phase = 'q';
      this.answers = {};
      this.gains = {};
      this.qStart = this.now();
      this.setTimer(this.settings.time * 1000);
    }

    waitingFor() {
      return this.active().filter((p) => (p.connected || p.bot) && !(p.id in this.answers));
    }

    onAct(p, m) {
      if (m.op !== 'ans') return 'حركة مو معروفة.';
      if (this.phase !== 'q') return 'استنى السؤال الجاي.';
      if (p.id in this.answers) return 'جاوبت خلاص.';
      const i = m.i | 0;
      if (i < 0 || i > 3) return 'اختر جواب.';
      this.answers[p.id] = { i, t: Math.min(this.now() - this.qStart, this.total) };
      if (!this.waitingFor().length) this.reveal();
    }

    reveal() {
      const q = this.qs[this.qi];
      this.phase = 'reveal';
      let fastest = null;
      for (const p of this.active()) {
        const a = this.answers[p.id];
        if (a && a.i === q.ans) {
          const speed = Math.round(SPEED * (1 - a.t / this.total));
          this.streak[p.id] = (this.streak[p.id] || 0) + 1;
          const bonus = this.streak[p.id] >= 3 ? STREAK : 0;
          this.gains[p.id] = BASE + Math.max(0, speed) + bonus;
          this.scores[p.id] = (this.scores[p.id] || 0) + this.gains[p.id];
          this.right[p.id] = (this.right[p.id] || 0) + 1;
          if (!fastest || a.t < this.answers[fastest].t) fastest = p.id;
        } else {
          this.streak[p.id] = 0;
        }
      }
      this.fastest = fastest;
      this.setTimer(REVEAL_MS);
    }

    onTimeout() {
      if (this.phase === 'q') this.reveal();
      else if (this.phase === 'reveal') this.next();
    }

    onLeaveMidGame() { if (this.phase === 'q' && !this.waitingFor().length) this.reveal(); }

    gameView(pid) {
      const q = this.qs[this.qi];
      const v = {
        qi: this.qi,
        n: this.qs.length,
        streak: this.streak,
        right: this.right,
      };
      if (q) {
        v.q = { cat: CATS[q.cat], catId: q.cat, text: q.text, opts: q.opts };
        v.answered = Object.keys(this.answers);
        v.mine = pid in this.answers ? this.answers[pid].i : null;
      }
      if (this.phase === 'reveal') {
        v.ans = q.ans;
        v.picks = Object.fromEntries(Object.entries(this.answers).map(([k, a]) => [k, a.i]));
        v.gains = this.gains;
        v.fastest = this.fastest;
      }
      return v;
    }

    botMove(id) {
      if (this.phase !== 'q' || id in this.answers) return null;
      const q = this.qs[this.qi];
      const smart = Math.random() < 0.62;
      const i = smart ? q.ans : Math.floor(Math.random() * 4);
      return { op: 'ans', i, delay: 1500 + Math.random() * Math.min(this.total - 2000, 11000) };
    }
  }

  const api = { SinJim, SETTINGS };
  root.SinJimGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
