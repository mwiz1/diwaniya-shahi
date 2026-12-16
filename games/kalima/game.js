/* كلمة وحدة — القوانين (لعبة تعاونية).
   واحد بالدور ما يشوف الكلمة، والباقين كل واحد يكتب تلميحة وحدة بالسر.
   التلميحات المتشابهة تنشال قبل ما يشوفها، وبعدين يحاول يعرف الكلمة من اللي بقي. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle, norm, clean } = root.PartyBase || require('../../core/base.js');
  const { CATS } = root.DiwaniyaWords || require('../../assets/words.js');

  const SETTINGS = [
    { key: 'laps', label: 'كم مرة يخمّن كل واحد؟', def: 1, options: [[1, 'مرة'], [2, 'مرتين'], [3, '٣ مرات']] },
  ];
  const CLUE_MS = 60000, GUESS_MS = 45000, RESULT_MS = 8000;
  const ALL = [];
  for (const [id, c] of Object.entries(CATS)) for (const w of c.words) ALL.push([w, id]);

  // كلمتين متشابهات؟ (نفس الكلمة، أو وحدة داخل الثانية، أو نفس الجذر تقريبًا)
  function same(a, b) {
    a = norm(a).replace(/ /g, ''); b = norm(b).replace(/ /g, '');
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) return true;
    return false;
  }

  class Kalima extends BaseGame {
    constructor(onChange) { super(onChange, { min: 3, max: 8, settings: SETTINGS }); this.used = []; this.team = 0; this.tries = 0; }

    startGame() {
      const humans = this.active().filter((p) => !p.bot).map((p) => p.id);
      this.guessersList = [];
      for (let l = 0; l < this.settings.laps; l++) this.guessersList.push(...shuffle(humans));
      this.gi = -1;
      this.team = 0;
      this.tries = 0;
      this.next();
    }

    ok(id) { const p = this.player(id); return p && !p.waiting && (p.connected || p.bot); }
    givers() { return this.active().filter((p) => p.id !== this.guesser && (p.connected || p.bot)).map((p) => p.id); }

    next() {
      this.gi++;
      while (this.gi < this.guessersList.length && !this.ok(this.guessersList[this.gi])) this.gi++;
      if (this.gi >= this.guessersList.length) { this.phase = 'over'; this.clearTimer(); return; }
      this.round = this.gi + 1;
      this.guesser = this.guessersList[this.gi];
      let pool = ALL.filter(([w]) => !this.used.includes(w));
      if (!pool.length) { this.used = []; pool = ALL; }
      const [w, cat] = pool[Math.floor(Math.random() * pool.length)];
      this.used.push(w);
      this.word = w;
      this.cat = cat;
      this.clues = {};
      this.result = null;
      this.phase = 'clue';
      this.setTimer(CLUE_MS);
    }

    onAct(p, m) {
      if (m.op === 'clue') {
        if (this.phase !== 'clue' || p.id === this.guesser) return 'مو وقته.';
        const t = clean(m.text, 24);
        if (!t) return 'اكتب تلميحة.';
        if (t.trim().split(/\s+/).length > 2) return 'كلمة وحدة بس (أو كلمتين بالكثير).';
        this.clues[p.id] = t;
        if (this.givers().every((id) => id in this.clues)) this.review();
        return null;
      }
      if (m.op === 'guess') {
        if (this.phase !== 'guess' || p.id !== this.guesser) return 'مو دورك.';
        return this.finish(clean(m.text, 30), false);
      }
      if (m.op === 'skip') {
        if (this.phase !== 'guess' || p.id !== this.guesser) return 'مو دورك.';
        return this.finish(null, true);
      }
      return 'حركة مو معروفة.';
    }

    review() {
      const ids = Object.keys(this.clues);
      this.cancelled = {};
      for (const a of ids) {
        if (same(this.clues[a], this.word)) this.cancelled[a] = 'نفس الكلمة';
        for (const b of ids) if (a !== b && same(this.clues[a], this.clues[b])) this.cancelled[a] = 'تكررت';
      }
      this.phase = 'guess';
      this.setTimer(GUESS_MS);
    }

    finish(text, skipped) {
      const right = !!text && same(text, this.word) && norm(text).replace(/ /g, '').length >= norm(this.word).replace(/ /g, '').length - 1;
      this.tries++;
      if (right) {
        this.team++;
        this.scores[this.guesser] = (this.scores[this.guesser] || 0) + 2;
        for (const id of Object.keys(this.clues)) if (!this.cancelled[id]) this.scores[id] = (this.scores[id] || 0) + 1;
      }
      this.result = { right, guess: text, skipped };
      this.phase = 'result';
      this.setTimer(RESULT_MS);
      return null;
    }

    onTimeout() {
      if (this.phase === 'clue') this.review();
      else if (this.phase === 'guess') this.finish(null, true);
      else if (this.phase === 'result') this.next();
    }

    onLeaveMidGame(id) {
      if (id === this.guesser && this.phase !== 'result') this.next();
      else if (this.phase === 'clue' && this.givers().every((x) => x in this.clues)) this.review();
    }

    gameView(pid) {
      const isG = pid === this.guesser;
      const show = this.phase === 'result';
      const v = {
        guesser: this.guesser,
        word: isG && !show ? null : this.word,
        catName: CATS[this.cat].name,
        wrote: Object.keys(this.clues),
        team: this.team, tries: this.tries,
        turnN: this.gi + 1, turns: this.guessersList.length,
        result: this.result,
      };
      if (this.phase === 'clue' && !isG) v.myClue = this.clues[pid] || null;
      if (this.phase === 'guess' || show) {
        // اللي يخمّن يشوف التلميحات الصالحة بس، والباقين يشوفون كل شي
        v.clues = Object.entries(this.clues).map(([by, t]) => ({ by, t: isG && !show && this.cancelled[by] ? null : t, x: this.cancelled[by] || null }));
      }
      return v;
    }

    botMove(id) {
      if (this.phase !== 'clue' || id === this.guesser || id in this.clues) return null;
      // البوت يكتب اسم الفئة أو كلمة من نفس الفئة (عشان تتكرر أحيانًا مثل الحقيقة)
      const ws = CATS[this.cat].words.filter((w) => w !== this.word);
      const t = Math.random() < 0.4 ? CATS[this.cat].name : ws[Math.floor(Math.random() * ws.length)];
      return { op: 'clue', text: t.split(' ')[0], delay: 3000 + Math.random() * 8000 };
    }
  }

  const api = { Kalima, SETTINGS, same };
  root.KalimaGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
