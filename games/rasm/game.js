/* ارسم وخمّن — القوانين.
   بالدور واحد يختار كلمة من ثلاث ويرسمها، والباقين يكتبون تخميناتهم.
   أسرع واحد يعرف ياخذ نقاط أكثر، والرسام ياخذ نقاط على كل واحد عرف. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle, norm, clean } = root.PartyBase || require('../../core/base.js');
  const { CATS } = root.DiwaniyaWords || require('../../assets/words.js');

  const SETTINGS = [
    { key: 'laps', label: 'كم مرة يرسم كل واحد؟', def: 1, options: [[1, 'مرة'], [2, 'مرتين'], [3, '٣ مرات']] },
    { key: 'time', label: 'وقت الرسم', def: 80, options: [[60, 'دقيقة'], [80, '٨٠ ثانية'], [100, '١٠٠ ثانية']] },
  ];
  const PICK_MS = 15000, REVEAL_MS = 6000;
  const MAX_INK = 4000; // حد أعلى لقطع الرسم عشان الاتصال ما يثقل

  // المسافة بين كلمتين (عشان نقول «قريب!»)
  function lev(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 9;
    const d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }

  const ALL = [];
  for (const c of Object.values(CATS)) for (const w of c.draw) if (!ALL.includes(w)) ALL.push(w);

  class Rasm extends BaseGame {
    constructor(onChange) {
      super(onChange, { min: 2, max: 8, settings: SETTINGS });
      this.usedWords = [];
    }

    startGame() {
      const humans = this.active().filter((p) => !p.bot).map((p) => p.id);
      this.drawers = [];
      for (let l = 0; l < this.settings.laps; l++) this.drawers.push(...shuffle(humans));
      this.di = -1;
      this.nextTurn();
    }

    nextTurn() {
      this.di++;
      while (this.di < this.drawers.length && !this.okPlayer(this.drawers[this.di])) this.di++;
      if (this.di >= this.drawers.length) { this.phase = 'over'; this.clearTimer(); return; }
      this.round = this.di + 1;
      this.drawer = this.drawers[this.di];
      let pool = ALL.filter((w) => !this.usedWords.includes(w));
      if (pool.length < 3) { this.usedWords = []; pool = ALL; }
      this.choices = shuffle(pool).slice(0, 3);
      this.word = null;
      this.ink = [];
      this.guessed = {};
      this.order = [];
      this.chat = [];
      this.phase = 'pick';
      this.setTimer(PICK_MS);
    }

    okPlayer(id) { const p = this.player(id); return p && !p.waiting && (p.connected || p.bot); }
    guessers() { return this.active().filter((p) => p.id !== this.drawer && (p.connected || p.bot)).map((p) => p.id); }

    pick(w) {
      this.word = w;
      this.usedWords.push(w);
      this.phase = 'draw';
      this.drawStart = this.now();
      this.setTimer(this.settings.time * 1000);
    }

    onAct(p, m) {
      if (m.op === 'pick') {
        if (this.phase !== 'pick' || p.id !== this.drawer) return 'مو دورك.';
        if (!this.choices.includes(m.word)) return 'اختر من الكلمات.';
        this.pick(m.word);
        return null;
      }
      if (m.op === 'guess') {
        if (this.phase !== 'draw') return 'استنى.';
        if (p.id === this.drawer) return 'أنت الرسام 😄';
        if (this.guessed[p.id]) return 'عرفتها خلاص.';
        const text = clean(m.text, 30);
        if (!text) return null;
        const g = norm(text), w = norm(this.word);
        if (g === w || g.replace(/ /g, '') === w.replace(/ /g, '')) return this.correct(p.id);
        const close = lev(g, w) <= (w.length > 4 ? 2 : 1);
        this.chat.push({ by: p.id, text, close: close || undefined, id: this.chat.length + 1 });
        if (this.chat.length > 40) this.chat.shift();
        if (close) this.privateHint = { to: p.id, id: (this.privateHint ? this.privateHint.id : 0) + 1 };
        return null;
      }
      return 'حركة مو معروفة.';
    }

    correct(id) {
      const left = Math.max(0, this.deadline - this.now());
      const pts = 10 + Math.round(10 * left / (this.settings.time * 1000));
      this.guessed[id] = pts;
      this.order.push(id);
      this.scores[id] = (this.scores[id] || 0) + pts;
      this.scores[this.drawer] = (this.scores[this.drawer] || 0) + 4;
      this.say(`${this.player(id).name} عرفها! +${pts}`, 'good');
      if (this.guessers().every((x) => this.guessed[x])) this.endTurn();
      else if (this.order.length === 1) {
        // أول واحد عرف: الوقت الباقي ينقص لـ٣٠ ثانية إذا كان أكثر
        if (left > 30000) this.setTimer(30000);
      }
      return null;
    }

    endTurn() {
      this.phase = 'reveal';
      this.setTimer(REVEAL_MS);
    }

    onTimeout() {
      if (this.phase === 'pick') this.pick(this.choices[Math.floor(Math.random() * 3)]);
      else if (this.phase === 'draw') this.endTurn();
      else if (this.phase === 'reveal') this.nextTurn();
    }

    onLeaveMidGame(id) {
      if (id === this.drawer && (this.phase === 'pick' || this.phase === 'draw')) { this.say('الرسام طلع! ننتقل للي بعده'); this.nextTurn(); }
      else if (this.phase === 'draw' && this.guessers().every((x) => this.guessed[x])) this.endTurn();
    }

    // خطوط الرسم تجي من الرسام بس
    addInk(pid, s) {
      if (pid !== this.drawer || this.phase !== 'draw' || !s || typeof s !== 'object') return false;
      if (s.t === 'clear') { this.ink = [{ t: 'clear', q: s.q | 0 }]; return true; }
      if (s.t === 'undo') { this.ink.push({ t: 'undo', k: s.k | 0, q: s.q | 0 }); return true; }
      if (s.t !== 'l' || !Array.isArray(s.p) || s.p.length > 400) return false;
      const n = this.ink.reduce((a, x) => a + (x.p ? x.p.length : 0), 0);
      if (n > MAX_INK * 2) return false;
      const p = s.p.map((v) => Math.max(0, Math.min(1000, v | 0)));
      this.ink.push({ t: 'l', k: s.k | 0, q: s.q | 0, c: (s.c | 0) % 12, w: (s.w | 0) % 4, p });
      return true;
    }

    hint() {
      if (!this.word) return null;
      const total = this.settings.time * 1000;
      const el = this.now() - this.drawStart;
      const chars = [...this.word];
      const show = el > total * 0.5 ? 1 : 0;
      return chars.map((ch, i) => (ch === ' ' ? ' ' : i < show ? ch : '_')).join('');
    }

    gameView(pid) {
      const drawing = pid === this.drawer;
      const knows = drawing || this.guessed[pid] || this.phase === 'reveal' || this.phase === 'over';
      return {
        drawer: this.drawer,
        choices: drawing && this.phase === 'pick' ? this.choices : null,
        word: knows ? this.word : null,
        hint: this.phase === 'draw' && !knows ? this.hint() : null,
        letters: this.word ? [...this.word].filter((c) => c !== ' ').length : 0,
        ink: this.phase === 'pick' ? [] : this.ink,
        guessed: this.guessed,
        order: this.order,
        chat: this.chat.slice(-12).map((x) => (x.close && x.by !== pid ? Object.assign({}, x, { close: undefined }) : x)),
        closeHint: this.privateHint && this.privateHint.to === pid ? this.privateHint.id : 0,
        turnN: this.di + 1,
        turns: this.drawers.length,
      };
    }

    botMove(id) {
      if (this.phase !== 'draw' || this.guessed[id] || id === this.drawer) return null;
      const el = this.now() - this.drawStart;
      const total = this.settings.time * 1000;
      // البوت يعرف الكلمة مع الوقت (ما يشوف الرسم)
      const chance = Math.min(0.85, el / total + 0.15);
      if (Math.random() < chance * 0.5) return { op: 'guess', text: this.word, delay: 4000 + Math.random() * 9000 };
      return { op: 'guess', text: ALL[Math.floor(Math.random() * ALL.length)], delay: 5000 + Math.random() * 9000 };
    }
  }

  const api = { Rasm, SETTINGS, lev };
  root.RasmGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
