/* على الموجة — القوانين.
   بين طرفين (مثل بارد ↔ حار) فيه نقطة سرية. واحد بالدور (العرّاف) يشوفها ويكتب تلميحة وحدة،
   والباقين كل واحد يحط المؤشر وين يتوقع النقطة. كل ما قربت أكثر تاخذ نقاط أكثر. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle, clean } = root.PartyBase || require('../../core/base.js');

  const PAIRS = [
    ['بارد', 'حار'], ['ممل', 'ممتع'], ['رخيص', 'غالي'], ['سهل', 'صعب'], ['صحي', 'مضر'], ['قديم', 'حديث'],
    ['ما له داعي', 'ضروري'], ['أكلة خفيفة', 'أكلة ثقيلة'], ['مخيف', 'مطمّن'], ['هادي', 'مزعج'], ['صغير', 'كبير'],
    ['يُنسى', 'ما يُنسى'], ['مبالغ فيه', 'يستاهل'], ['للعيال', 'للشيبان'], ['شتوي', 'صيفي'], ['رومانسي', 'مو رومانسي'],
    ['عادة سيئة', 'عادة حلوة'], ['مهارة سهلة', 'مهارة صعبة'], ['شي ريحته حلوة', 'شي ريحته شينة'], ['ناعم', 'خشن'],
    ['بطيء', 'سريع'], ['نادر', 'منتشر'], ['ممنوع', 'مسموح'], ['تقليدي', 'غريب'], ['داخل البيت', 'برا البيت'],
    ['أسوأ هدية', 'أحلى هدية'], ['تافه', 'مهم'], ['مضحك', 'جاد'], ['أكل مقبول', 'أكل لذيذ'], ['شي يتأجل', 'شي لازم الحين'],
    ['شخصية شريرة', 'شخصية طيبة'], ['مكان هادي', 'مكان زحمة'], ['تطبيق ما يُستخدم', 'تطبيق ما نستغني عنه'],
    ['يستاهل الانتظار', 'ما يستاهل الانتظار'], ['مشهور شوي', 'مشهور مرة'], ['خطير', 'آمن'], ['يدوم شوي', 'يدوم طويل'],
    ['خليجي', 'عالمي'], ['أكل الصبح', 'أكل الليل'], ['شي تسويه مرة بالسنة', 'شي تسويه كل يوم'], ['رياضة هادية', 'رياضة عنيفة'],
    ['كلام يزعّل', 'كلام يفرّح'], ['هواية للكبار', 'هواية للصغار'], ['طعم حلو', 'طعم مر'], ['لبس رسمي', 'لبس بيت'],
  ];
  const SETTINGS = [
    { key: 'laps', label: 'كم مرة يكون كل واحد العرّاف؟', def: 1, options: [[1, 'مرة'], [2, 'مرتين']] },
  ];
  const CLUE_MS = 60000, GUESS_MS = 45000, REVEAL_MS = 7000;

  const pointsFor = (d) => (d <= 4 ? 4 : d <= 10 ? 3 : d <= 17 ? 2 : d <= 25 ? 1 : 0);

  class Mawja extends BaseGame {
    constructor(onChange) { super(onChange, { min: 2, max: 8, settings: SETTINGS }); this.usedPairs = []; }

    startGame() {
      const humans = this.active().filter((p) => !p.bot).map((p) => p.id);
      this.psychics = [];
      for (let l = 0; l < this.settings.laps; l++) this.psychics.push(...shuffle(humans));
      this.pi = -1;
      this.next();
    }

    next() {
      this.pi++;
      while (this.pi < this.psychics.length && !this.ok(this.psychics[this.pi])) this.pi++;
      if (this.pi >= this.psychics.length) { this.phase = 'over'; this.clearTimer(); return; }
      this.round = this.pi + 1;
      this.psychic = this.psychics[this.pi];
      let pool = PAIRS.map((_, i) => i).filter((i) => !this.usedPairs.includes(i));
      if (!pool.length) { this.usedPairs = []; pool = PAIRS.map((_, i) => i); }
      const i = pool[Math.floor(Math.random() * pool.length)];
      this.usedPairs.push(i);
      this.pair = PAIRS[i];
      this.target = 5 + Math.floor(Math.random() * 91);
      this.clue = null;
      this.guesses = {};
      this.gains = {};
      this.phase = 'clue';
      this.setTimer(CLUE_MS);
    }

    ok(id) { const p = this.player(id); return p && !p.waiting && (p.connected || p.bot); }
    guessers() { return this.active().filter((p) => p.id !== this.psychic && (p.connected || p.bot)).map((p) => p.id); }

    onAct(p, m) {
      if (m.op === 'clue') {
        if (this.phase !== 'clue' || p.id !== this.psychic) return 'مو دورك.';
        const t = clean(m.text, 40);
        if (!t) return 'اكتب تلميحة.';
        this.clue = t;
        this.phase = 'guess';
        this.setTimer(GUESS_MS);
        return null;
      }
      if (m.op === 'guess') {
        if (this.phase !== 'guess' || p.id === this.psychic) return 'مو وقته.';
        const v = Math.max(0, Math.min(100, Math.round(+m.v)));
        if (!Number.isFinite(v)) return 'اختر مكان.';
        this.guesses[p.id] = { v, locked: !!m.lock };
        if (this.guessers().every((id) => this.guesses[id] && this.guesses[id].locked)) this.reveal();
        return null;
      }
      return 'حركة مو معروفة.';
    }

    reveal() {
      let total = 0, n = 0;
      for (const id of this.guessers()) {
        const g = this.guesses[id];
        const pts = g ? pointsFor(Math.abs(g.v - this.target)) : 0;
        this.gains[id] = pts;
        this.scores[id] = (this.scores[id] || 0) + pts;
        total += pts; n++;
      }
      const ps = n ? Math.round(total / n) : 0;
      this.gains[this.psychic] = ps;
      this.scores[this.psychic] = (this.scores[this.psychic] || 0) + ps;
      this.phase = 'reveal';
      this.setTimer(REVEAL_MS);
    }

    onTimeout() {
      if (this.phase === 'clue') { this.say('العرّاف ما لحق يلمّح! ننتقل للي بعده'); this.next(); }
      else if (this.phase === 'guess') this.reveal();
      else if (this.phase === 'reveal') this.next();
    }

    onLeaveMidGame(id) {
      if (id === this.psychic && (this.phase === 'clue' || this.phase === 'guess')) this.next();
      else if (this.phase === 'guess' && this.guessers().every((x) => this.guesses[x] && this.guesses[x].locked)) this.reveal();
    }

    gameView(pid) {
      const me = pid === this.psychic;
      const show = this.phase === 'reveal';
      return {
        psychic: this.psychic,
        pair: this.pair,
        target: me || show ? this.target : null,
        clue: this.clue,
        guesses: show ? this.guesses : Object.fromEntries(Object.entries(this.guesses).map(([k, g]) => [k, k === pid ? g : { locked: g.locked }])),
        gains: show ? this.gains : null,
        turnN: this.pi + 1,
        turns: this.psychics.length,
      };
    }

    botMove(id) {
      if (this.phase !== 'guess' || id === this.psychic || (this.guesses[id] && this.guesses[id].locked)) return null;
      // البوت يخمّن قريب من النقطة أحيانًا
      const v = Math.random() < 0.5 ? this.target + Math.round((Math.random() - 0.5) * 30) : Math.round(Math.random() * 100);
      return { op: 'guess', v: Math.max(0, Math.min(100, v)), lock: true, delay: 3000 + Math.random() * 8000 };
    }
  }

  const api = { Mawja, SETTINGS, pointsFor, PAIRS };
  root.MawjaGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
