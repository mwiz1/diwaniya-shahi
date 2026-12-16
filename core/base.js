/* الأساس المشترك لكل الألعاب: اللاعبين، والغرفة، والوقت، والحفظ.
   كل لعبة ترث من BaseGame وتكتب قوانينها بس. يشتغل في المتصفح وفي node (للاختبارات). */
(function (root) {
  'use strict';

  const clean = (s, n = 16) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
  const shuffle = (a, rnd = Math.random) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  // نطبّع الكلام العربي عشان «أحمد» و«احمد» و«الأحمد» يحسبون نفس الجواب
  const norm = (s) => String(s || '')
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^ال(?=\S{2,})/, '')
    .replace(/ ال(?=\S{2,})/g, ' ');

  class BaseGame {
    constructor(onChange, opts = {}) {
      this.onChange = onChange || (() => {});
      this.min = opts.min || 2;
      this.max = opts.max || 8;
      this.schema = opts.settings || [];
      this.players = [];
      this.hostId = null;
      this.phase = 'lobby';
      this.round = 0;
      this.settings = {};
      for (const s of this.schema) this.settings[s.key] = s.def;
      this.deadline = 0;
      this.total = 0;
      this.scores = {};
      this.feed = []; // أحداث قصيرة تطلع للكل (من جاوب، من فاز…)
      this.feedId = 0;
    }

    now() { return Date.now(); }

    /* ---------- اللاعبين ---------- */
    addPlayer(id, name, token, bot) {
      if (this.players.length >= this.max) throw new Error(`الغرفة مليانة (${this.max} لاعبين).`);
      name = clean(name) || 'ضيف';
      let n = name, k = 2;
      while (this.players.some((p) => p.name === n)) n = `${name} ${k++}`;
      const p = { id, name: n, token, bot: !!bot, connected: true, waiting: this.phase !== 'lobby' };
      this.players.push(p);
      if (!this.hostId) this.hostId = id;
      if (!(id in this.scores)) this.scores[id] = 0;
      return p;
    }
    player(id) { return this.players.find((p) => p.id === id); }
    active() { return this.players.filter((p) => !p.waiting); }
    setConnected(id, on) { const p = this.player(id); if (p) p.connected = on; }
    removePlayer(id) {
      this.players = this.players.filter((p) => p.id !== id);
      delete this.scores[id];
      if (this.hostId === id) this.hostId = this.players[0] ? this.players[0].id : null;
    }

    /* ---------- الوقت ---------- */
    setTimer(ms) { this.total = ms; this.deadline = ms ? this.now() + ms : 0; }
    clearTimer() { this.deadline = 0; this.total = 0; }
    tick() {
      if (this.deadline && this.now() >= this.deadline) {
        this.deadline = 0;
        this.onTimeout();
        this.changed();
        return true;
      }
      return false;
    }

    say(text, kind) {
      this.feed.push({ id: ++this.feedId, text, kind: kind || '' });
      if (this.feed.length > 12) this.feed.shift();
    }
    changed() { this.onChange(); }

    /* ---------- الأوامر ---------- */
    apply(pid, m) {
      if (!m || typeof m !== 'object') return 'طلب غلط.';
      const p = this.player(pid);
      if (!p) return 'ما أنت في الغرفة.';
      const isHost = pid === this.hostId;
      try {
        switch (m.op) {
          case 'start':
            if (!isHost) return 'صاحب الغرفة بس يبدأ.';
            if (this.phase !== 'lobby') return 'اللعبة بادية.';
            if (this.players.length < this.min) return `تحتاجون ${this.min} لاعبين على الأقل.`;
            for (const q of this.players) { q.waiting = false; this.scores[q.id] = 0; }
            this.round = 0;
            this.feed = [];
            this.startGame();
            break;
          case 'again':
            if (!isHost) return 'صاحب الغرفة بس يعيدها.';
            this.phase = 'lobby';
            this.clearTimer();
            for (const q of this.players) q.waiting = false;
            break;
          case 'kick': {
            if (!isHost) return 'صاحب الغرفة بس يطلّع.';
            const t = this.player(m.target);
            if (!t || t.id === this.hostId) return 'ما ينفع.';
            if (this.phase !== 'lobby') { t.waiting = true; t.connected = false; this.onLeaveMidGame(t.id); }
            else this.removePlayer(t.id);
            break;
          }
          case 'settings': {
            if (!isHost) return 'صاحب الغرفة بس يغيّر.';
            if (this.phase !== 'lobby') return 'غيّرها قبل تبدون.';
            for (const s of this.schema) {
              if (m.settings && s.key in m.settings) {
                const v = m.settings[s.key];
                if (s.options.some((o) => o[0] === v)) this.settings[s.key] = v;
              }
            }
            break;
          }
          default: {
            if (this.phase === 'lobby') return 'اللعبة ما بدت.';
            if (p.waiting) return 'تدخل الجولة الجاية.';
            const err = this.onAct(p, m);
            if (err) return err;
          }
        }
      } catch (e) {
        return e.message || 'صار خطأ.';
      }
      this.changed();
      return null;
    }

    view(pid) {
      return Object.assign({
        me: pid,
        hostId: this.hostId,
        phase: this.phase,
        round: this.round,
        settings: this.settings,
        min: this.min, max: this.max,
        players: this.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot, connected: p.connected, waiting: p.waiting, score: this.scores[p.id] || 0 })),
        msLeft: this.deadline ? Math.max(0, this.deadline - this.now()) : 0,
        msTotal: this.total,
        feed: this.feed,
      }, this.phase === 'lobby' ? {} : this.gameView(pid));
    }

    snapshot() {
      const base = {};
      for (const k of Object.keys(this)) {
        if (k === 'onChange' || k === 'schema') continue;
        base[k] = this[k];
      }
      base.msLeft = this.deadline ? Math.max(0, this.deadline - this.now()) : 0;
      return JSON.parse(JSON.stringify(base));
    }
    restore(s) {
      const left = s.msLeft;
      Object.assign(this, s);
      delete this.msLeft;
      this.deadline = left ? this.now() + Math.max(left, 3000) : 0;
      for (const p of this.players) if (!p.bot) p.connected = false;
    }

    /* ---------- تكتبها كل لعبة ---------- */
    startGame() { throw new Error('startGame'); }
    onAct() { return 'حركة مو معروفة.'; }
    onTimeout() {}
    onLeaveMidGame() {}
    gameView() { return {}; }
    botMove() { return null; }
  }

  const api = { BaseGame, shuffle, norm, clean };
  root.PartyBase = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
