/* مين الدخيل؟ — القوانين.
   الكل ياخذ نفس الكلمة السرية إلا واحد (الدخيل) ياخذ اسم الفئة بس.
   بالدور كل واحد يكتب تلميحة قصيرة عن الكلمة، بعدها الكل يصوّت مين الدخيل.
   إذا انكشف الدخيل، عنده فرصة أخيرة يخمّن الكلمة من بين خيارات. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle, clean } = root.PartyBase || require('../../core/base.js');
  const { CATS } = root.DiwaniyaWords || require('../../assets/words.js');

  const SETTINGS = [
    { key: 'rounds', label: 'كم جولة؟', def: 3, options: [[3, '٣'], [5, '٥'], [7, '٧']] },
    { key: 'clues', label: 'كم لفة تلميحات؟', def: 2, options: [[1, 'لفة وحدة'], [2, 'لفتين']] },
    { key: 'cat', label: 'الفئة', def: 'all', options: [['all', 'كل شي'], ...Object.entries(CATS).map(([k, c]) => [k, c.name])] },
  ];
  const CLUE_MS = 45000, VOTE_MS = 60000, GUESS_MS = 30000, RESULT_MS = 9000;
  const BOT_CLUES = ['شي معروف', 'نشوفه كثير', 'له ريحة؟ يمكن', 'كلنا جربناه', 'يذكرني بالصيف', 'كبير شوي', 'أحبه', 'موجود عندنا', 'غالي أحيانًا', 'يفرّح', 'قديم', 'له لون مميز'];

  class Dakheel extends BaseGame {
    constructor(onChange) {
      super(onChange, { min: 3, max: 8, settings: SETTINGS });
      this.usedWords = [];
    }

    startGame() {
      this.order = shuffle(this.active().map((p) => p.id));
      this.dakheelCount = {};
      this.newRound();
    }

    newRound() {
      this.round++;
      const catIds = this.settings.cat === 'all' ? Object.keys(CATS) : [this.settings.cat];
      const cat = catIds[Math.floor(Math.random() * catIds.length)];
      let words = CATS[cat].words.filter((w) => !this.usedWords.includes(w));
      if (!words.length) words = CATS[cat].words;
      const word = words[Math.floor(Math.random() * words.length)];
      this.usedWords.push(word);
      // الدخيل: نحاول ما نكرر نفس الشخص
      const live = this.order.filter((id) => this.player(id) && !this.player(id).waiting);
      const least = Math.min(...live.map((id) => this.dakheelCount[id] || 0));
      const pool = live.filter((id) => (this.dakheelCount[id] || 0) === least);
      this.dakheel = pool[Math.floor(Math.random() * pool.length)];
      this.dakheelCount[this.dakheel] = (this.dakheelCount[this.dakheel] || 0) + 1;
      this.cat = cat;
      this.word = word;
      this.clues = [];
      // أول واحد يلمّح مو الدخيل
      const first = live.filter((id) => id !== this.dakheel)[Math.floor(Math.random() * (live.length - 1))];
      const i = live.indexOf(first);
      this.turnOrder = live.slice(i).concat(live.slice(0, i));
      this.ci = 0;
      this.votes = {};
      this.options = null;
      this.result = null;
      this.phase = 'clue';
      this.setTimer(CLUE_MS);
    }

    current() { return this.turnOrder[this.ci % this.turnOrder.length]; }
    totalClues() { return this.turnOrder.length * this.settings.clues; }

    onAct(p, m) {
      if (m.op === 'clue') {
        if (this.phase !== 'clue') return 'مو وقت التلميح.';
        if (this.current() !== p.id) return 'مو دورك.';
        const text = clean(m.text, 30);
        if (!text) return 'اكتب تلميحة.';
        if (this.word && text.replace(/\s/g, '').includes(this.word.replace(/\s/g, ''))) return 'لا تقول الكلمة نفسها 😅';
        return this.addClue(p.id, text);
      }
      if (m.op === 'vote') {
        if (this.phase !== 'vote') return 'مو وقت التصويت.';
        if (!this.order.includes(m.target) || m.target === p.id) return 'اختر واحد غيرك.';
        this.votes[p.id] = m.target;
        if (this.voters().every((id) => id in this.votes)) this.tally();
        return null;
      }
      if (m.op === 'guess') {
        if (this.phase !== 'guess' || p.id !== this.dakheel) return 'مو لك.';
        const w = String(m.word || '');
        if (!this.options.includes(w)) return 'اختر من الخيارات.';
        return this.finish(w === this.word, w);
      }
      return 'حركة مو معروفة.';
    }

    voters() { return this.turnOrder.filter((id) => { const p = this.player(id); return p && !p.waiting && (p.connected || p.bot); }); }

    addClue(id, text) {
      this.clues.push({ by: id, text, r: Math.floor(this.ci / this.turnOrder.length) });
      this.ci++;
      if (this.ci >= this.totalClues()) { this.phase = 'vote'; this.setTimer(VOTE_MS); }
      else this.setTimer(CLUE_MS);
      return null;
    }

    tally() {
      const count = {};
      for (const t of Object.values(this.votes)) count[t] = (count[t] || 0) + 1;
      const max = Math.max(0, ...Object.values(count));
      const top = Object.keys(count).filter((k) => count[k] === max);
      const caught = max > 0 && top.length === 1 && top[0] === this.dakheel;
      this.count = count;
      this.accused = top.length === 1 ? top[0] : null;
      for (const [v, t] of Object.entries(this.votes)) if (t === this.dakheel && v !== this.dakheel) this.scores[v] = (this.scores[v] || 0) + 1;
      if (caught) {
        const pool = shuffle(CATS[this.cat].words.filter((w) => w !== this.word)).slice(0, 7);
        this.options = shuffle([this.word, ...pool]);
        this.phase = 'guess';
        this.setTimer(GUESS_MS);
      } else {
        this.scores[this.dakheel] = (this.scores[this.dakheel] || 0) + 3;
        this.result = { caught: false, win: 'dakheel' };
        this.phase = 'result';
        this.setTimer(RESULT_MS);
      }
    }

    finish(right, guess) {
      if (right) this.scores[this.dakheel] = (this.scores[this.dakheel] || 0) + 2;
      else for (const id of this.turnOrder) if (id !== this.dakheel) this.scores[id] = (this.scores[id] || 0) + 1;
      this.result = { caught: true, guess: guess || null, win: right ? 'dakheel' : 'town' };
      this.phase = 'result';
      this.setTimer(RESULT_MS);
      return null;
    }

    onTimeout() {
      if (this.phase === 'clue') this.addClue(this.current(), '…');
      else if (this.phase === 'vote') this.tally();
      else if (this.phase === 'guess') this.finish(false, null);
      else if (this.phase === 'result') {
        if (this.round >= this.settings.rounds) { this.phase = 'over'; this.clearTimer(); }
        else this.newRound();
      }
    }

    onLeaveMidGame(id) {
      if (!this.turnOrder || !this.turnOrder.includes(id)) return;
      if (id === this.dakheel && this.phase !== 'result') {
        this.say('الدخيل طلع من الغرفة! نبدأ جولة جديدة');
        this.round--;
        this.order = this.order.filter((x) => x !== id);
        if (this.order.length < 3) { this.phase = 'over'; this.clearTimer(); return; }
        return this.newRound();
      }
      if (this.phase === 'clue') {
        const cur = this.current();
        const idx = this.turnOrder.indexOf(id);
        const pos = this.ci % this.turnOrder.length;
        this.turnOrder = this.turnOrder.filter((x) => x !== id);
        // نعدّل العداد عشان ما ينقز أحد
        const lap = Math.floor(this.ci / (this.turnOrder.length + 1));
        this.ci = lap * this.turnOrder.length + (idx < pos ? pos - 1 : pos);
        if (cur === id) this.setTimer(CLUE_MS);
        if (this.ci >= this.totalClues()) { this.phase = 'vote'; this.setTimer(VOTE_MS); }
      } else if (this.phase === 'vote') {
        this.turnOrder = this.turnOrder.filter((x) => x !== id);
        delete this.votes[id];
        if (this.voters().every((x) => x in this.votes)) this.tally();
      }
    }

    gameView(pid) {
      const isD = pid === this.dakheel;
      const inRound = this.turnOrder && this.turnOrder.includes(pid);
      const show = this.phase === 'result' || this.phase === 'over';
      return {
        catName: CATS[this.cat].name,
        word: show || (inRound && !isD) ? this.word : null,
        iAmDakheel: inRound && isD,
        spectator: !inRound,
        turnOrder: this.turnOrder,
        current: this.phase === 'clue' ? this.current() : null,
        clueRound: this.phase === 'clue' ? Math.floor(this.ci / this.turnOrder.length) + 1 : null,
        clueRounds: this.settings.clues,
        clues: this.clues,
        voted: Object.keys(this.votes),
        myVote: this.votes[pid] || null,
        votes: this.phase === 'guess' || show ? this.votes : null,
        count: this.phase === 'guess' || show ? this.count : null,
        dakheel: this.phase === 'guess' || show ? this.dakheel : null,
        options: this.phase === 'guess' ? this.options : null,
        result: this.result,
        rounds: this.settings.rounds,
      };
    }

    botMove(id) {
      if (this.phase === 'clue' && this.current() === id) {
        const used = this.clues.map((x) => x.text);
        const free = BOT_CLUES.filter((t) => !used.includes(t));
        const pick = (free.length ? free : BOT_CLUES)[Math.floor(Math.random() * (free.length || BOT_CLUES.length))];
        return { op: 'clue', text: pick, delay: 2500 + Math.random() * 3000 };
      }
      if (this.phase === 'vote' && !(id in this.votes) && this.turnOrder.includes(id)) {
        const others = this.turnOrder.filter((x) => x !== id);
        const t = id !== this.dakheel && Math.random() < 0.35 ? this.dakheel : others[Math.floor(Math.random() * others.length)];
        return { op: 'vote', target: t === id ? others[0] : t, delay: 3000 + Math.random() * 6000 };
      }
      if (this.phase === 'guess' && id === this.dakheel) {
        const w = Math.random() < 0.35 ? this.word : this.options[Math.floor(Math.random() * this.options.length)];
        return { op: 'guess', word: w, delay: 3000 + Math.random() * 3000 };
      }
      return null;
    }
  }

  const api = { Dakheel, SETTINGS };
  root.DakheelGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
