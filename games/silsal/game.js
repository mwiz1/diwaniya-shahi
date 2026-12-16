/* السلسال — القوانين.
   كل واحد يكتب جملة. الجملة تروح للي بعده يرسمها، والرسمة تروح للي بعده يوصفها بجملة،
   وهكذا لين يرجع السلسال لصاحبه. آخر شي نفتح السلاسل وحدة وحدة ونشوف وش صارت الجملة 😂 */
(function (root) {
  'use strict';
  const { BaseGame, shuffle, clean } = root.PartyBase || require('../../core/base.js');

  const SETTINGS = [
    { key: 'draw', label: 'وقت الرسم', def: 90, options: [[60, 'دقيقة'], [90, 'دقيقة ونص'], [120, 'دقيقتين']] },
  ];
  const WRITE_MS = 50000, DESC_MS = 45000;
  const MAX_POINTS = 6000;
  const BOT_TEXTS = ['جمل يشرب شاهي', 'قطو لابس شماغ', 'سيارة طايرة فوق البحر', 'صقر يلعب كورة', 'شايب يرقص عرضة', 'نخلة تتكلم بالجوال', 'دلة تطبخ كبسة', 'بطريق في الصحراء', 'خيمة تحت المطر', 'أسد ياكل آيسكريم'];

  class Silsal extends BaseGame {
    constructor(onChange) { super(onChange, { min: 3, max: 8, settings: SETTINGS }); }

    startGame() {
      this.order = shuffle(this.active().map((p) => p.id));
      this.n = this.order.length;
      this.chains = this.order.map(() => []);
      this.step = -1;
      this.nextStep();
    }

    typeAt(s) { return s === 0 ? 'write' : s % 2 ? 'draw' : 'describe'; }
    chainOf(id, s) { const i = this.order.indexOf(id); return ((i - s) % this.n + this.n) % this.n; }
    workerOf(k, s) { return this.order[(k + s) % this.n]; }

    nextStep() {
      this.step++;
      if (this.step >= this.n) { this.startAlbum(); return; }
      this.round = this.step + 1;
      this.done = {};
      this.phase = 'work';
      const t = this.typeAt(this.step);
      this.setTimer(t === 'draw' ? this.settings.draw * 1000 : t === 'write' ? WRITE_MS : DESC_MS);
    }

    who() { return this.order.filter((id) => { const p = this.player(id); return p && (p.connected || p.bot); }); }

    submit(id, entry) {
      const k = this.chainOf(id, this.step);
      this.chains[k][this.step] = Object.assign({ by: id }, entry);
      this.done[id] = true;
      if (this.who().every((x) => this.done[x])) {
        // الكل سلّم: ننتظر ثانيتين عشان اللي يعدّل يلحق، وبعدين نكمل
        if (this.deadline - this.now() > 2500) this.setTimer(2500);
      }
    }

    fillAndNext() {
      const t = this.typeAt(this.step);
      for (let k = 0; k < this.n; k++) {
        if (!this.chains[k][this.step]) {
          const by = this.workerOf(k, this.step);
          this.chains[k][this.step] = t === 'draw' ? { by, ink: [], empty: true } : { by, text: '…', empty: true };
        }
      }
      this.nextStep();
    }

    onAct(p, m) {
      if (m.op === 'next') {
        if (p.id !== this.hostId) return 'صاحب الغرفة يقلّب.';
        if (this.phase !== 'album') return null;
        this.albumStep++;
        if (this.albumStep >= this.n) { this.albumChain++; this.albumStep = 0; }
        if (this.albumChain >= this.n) { this.phase = 'over'; this.clearTimer(); }
        return null;
      }
      if (this.phase !== 'work') return 'استنى.';
      if (!this.order.includes(p.id)) return 'تدخل الجولة الجاية.';
      // تقدر تعدّل اللي سلّمته لين تخلص الخطوة (مثل اللعبة الأصلية)
      const t = this.typeAt(this.step);
      if (m.op === 'text' && (t === 'write' || t === 'describe')) {
        const text = clean(m.text, 60);
        if (!text) return 'اكتب شي.';
        this.submit(p.id, { text });
        return null;
      }
      if (m.op === 'ink' && t === 'draw') {
        const strokes = Array.isArray(m.ink) ? m.ink.slice(0, 400) : [];
        let pts = 0;
        const clean2 = [];
        for (const s of strokes) {
          if (!s || !Array.isArray(s.p)) continue;
          const p2 = s.p.slice(0, 2000).map((v) => Math.max(0, Math.min(1000, v | 0)));
          pts += p2.length;
          if (pts > MAX_POINTS * 2) break;
          clean2.push({ c: (s.c | 0) % 12, w: (s.w | 0) % 4, p: p2 });
        }
        this.submit(p.id, { ink: clean2 });
        return null;
      }
      return 'حركة مو معروفة.';
    }

    startAlbum() {
      this.phase = 'album';
      this.albumChain = 0;
      this.albumStep = 0;
      this.clearTimer();
    }

    onTimeout() { if (this.phase === 'work') this.fillAndNext(); }

    onLeaveMidGame() { if (this.phase === 'work' && this.who().every((x) => this.done[x])) this.fillAndNext(); }

    gameView(pid) {
      const v = { order: this.order, n: this.n, step: this.step };
      if (this.phase === 'work') {
        v.type = this.typeAt(this.step);
        v.done = Object.keys(this.done);
        if (this.order.includes(pid)) {
          const k = this.chainOf(pid, this.step);
          v.mine = !!this.done[pid];
          v.prev = this.step > 0 ? this.chains[k][this.step - 1] : null;
        }
      }
      if (this.phase === 'album' || this.phase === 'over') {
        const k = Math.min(this.albumChain, this.n - 1);
        v.albumChain = this.albumChain;
        v.albumStep = this.phase === 'over' ? this.n - 1 : this.albumStep;
        v.owner = this.order[k];
        v.items = this.chains[k].slice(0, v.albumStep + 1);
      }
      return v;
    }

    botMove(id) {
      if (this.phase === 'album' && id === this.hostId) return null;
      if (this.phase !== 'work' || this.done[id] || !this.order.includes(id)) return null;
      const t = this.typeAt(this.step);
      const pick = BOT_TEXTS[Math.floor(Math.random() * BOT_TEXTS.length)];
      if (t === 'draw') {
        // خربشة بسيطة: دائرة وخطوط
        const cx = 300 + Math.random() * 400, cy = 300 + Math.random() * 300, r = 80 + Math.random() * 120;
        const circle = [];
        for (let a = 0; a <= 6.3; a += 0.3) circle.push(Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a)));
        return { op: 'ink', ink: [{ c: 0, w: 1, p: circle }, { c: 1, w: 1, p: [cx - r, cy + r + 40, cx + r, cy + r + 40] }], delay: 5000 + Math.random() * 8000 };
      }
      return { op: 'text', text: pick, delay: 3000 + Math.random() * 6000 };
    }
  }

  const api = { Silsal, SETTINGS };
  root.SilsalGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
