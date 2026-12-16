/* المافيا — القوانين. الجوال هو الراوي.
   الليل: المافيا يختارون ضحية، والطبيب يحمي واحد، والمحقق يكشف واحد.
   النهار: الكل يتناقش ويصوّت يطلّعون مين. الأهالي يفوزون إذا طلّعوا كل المافيا،
   والمافيا يفوزون إذا صار عددهم يساوي الأهالي أو أكثر. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle } = root.PartyBase || require('../../core/base.js');

  const SETTINGS = [
    { key: 'day', label: 'وقت النقاش بالنهار', def: 120, options: [[60, 'دقيقة'], [120, 'دقيقتين'], [180, '٣ دقايق'], [300, '٥ دقايق']] },
    { key: 'reveal', label: 'إذا طلع أحد، نكشف دوره؟', def: true, options: [[true, 'إيه'], [false, 'لا']] },
  ];
  const ROLE_MS = 15000, NIGHT_MS = 40000, DAWN_MS = 7000, VERDICT_MS = 7000;
  const ROLES = {
    mafia: { name: 'مافيا', team: 'mafia' },
    doctor: { name: 'الطبيب', team: 'town' },
    detective: { name: 'المحقق', team: 'town' },
    citizen: { name: 'من أهل الحارة', team: 'town' },
  };

  class Mafia extends BaseGame {
    constructor(onChange) { super(onChange, { min: 5, max: 12, settings: SETTINGS }); }

    startGame() {
      const ids = shuffle(this.active().map((p) => p.id));
      const n = ids.length;
      const m = n >= 10 ? 3 : n >= 7 ? 2 : 1;
      this.role = {};
      ids.forEach((id, i) => { this.role[id] = i < m ? 'mafia' : i === m ? 'doctor' : i === m + 1 ? 'detective' : 'citizen'; });
      this.order = shuffle(ids);
      this.alive = {};
      for (const id of ids) this.alive[id] = true;
      this.ready = {};
      this.night = 0;
      this.checks = {}; // نتايج المحقق
      this.lastSave = null;
      this.history = [];
      this.winner = null;
      this.phase = 'roles';
      this.setTimer(ROLE_MS);
    }

    living() { return this.order.filter((id) => this.alive[id]); }
    livingOf(team) { return this.living().filter((id) => ROLES[this.role[id]].team === team); }
    present(id) { const p = this.player(id); return p && (p.connected || p.bot); }

    startNight() {
      this.night++;
      this.round = this.night;
      this.acts = { kill: {}, save: null, check: null };
      this.phase = 'night';
      this.setTimer(NIGHT_MS);
    }

    nightDone() {
      const L = this.living();
      const mafiaOk = this.livingOf('mafia').filter((id) => this.present(id)).every((id) => id in this.acts.kill);
      const doc = L.find((id) => this.role[id] === 'doctor');
      const det = L.find((id) => this.role[id] === 'detective');
      return mafiaOk && (!doc || !this.present(doc) || this.acts.save) && (!det || !this.present(det) || this.acts.check);
    }

    dawn() {
      // هدف المافيا: الأكثر اختيار بينهم، وإذا تعادلوا: آخر واحد اختاروه
      const picks = Object.values(this.acts.kill);
      let target = null;
      if (picks.length) {
        const cnt = {};
        for (const t of picks) cnt[t] = (cnt[t] || 0) + 1;
        const max = Math.max(...Object.values(cnt));
        const top = Object.keys(cnt).filter((k) => cnt[k] === max);
        target = top.length === 1 ? top[0] : picks[picks.length - 1];
      }
      const saved = target && this.acts.save === target;
      if (target && !saved) this.alive[target] = false;
      this.lastSave = this.acts.save;
      if (this.acts.check) {
        const det = this.living().concat(target ? [target] : []).find((id) => this.role[id] === 'detective');
        if (det) this.checks[this.acts.check] = ROLES[this.role[this.acts.check]].team;
      }
      this.dawnNews = { killed: target && !saved ? target : null, saved: !!saved, role: target && !saved && this.settings.reveal ? this.role[target] : null };
      this.history.push({ night: this.night, killed: this.dawnNews.killed, saved: this.dawnNews.saved });
      this.phase = 'dawn';
      this.setTimer(DAWN_MS);
    }

    startDay() {
      if (this.checkWin()) return;
      this.votes = {};
      this.phase = 'day';
      this.setTimer(this.settings.day * 1000);
    }

    dayDone() { return this.living().filter((id) => this.present(id)).every((id) => id in this.votes); }

    verdict() {
      const cnt = {};
      for (const t of Object.values(this.votes)) if (t !== 'skip') cnt[t] = (cnt[t] || 0) + 1;
      const skips = Object.values(this.votes).filter((t) => t === 'skip').length;
      const max = Math.max(0, ...Object.values(cnt));
      const top = Object.keys(cnt).filter((k) => cnt[k] === max);
      let out = null;
      if (max > 0 && top.length === 1 && max > skips) out = top[0];
      if (out) this.alive[out] = false;
      this.verdictNews = { out, role: out && this.settings.reveal ? this.role[out] : null, count: cnt, skips };
      this.phase = 'verdict';
      this.setTimer(VERDICT_MS);
    }

    checkWin() {
      const m = this.livingOf('mafia').length, t = this.livingOf('town').length;
      let w = null;
      if (m === 0) w = 'town';
      else if (m >= t) w = 'mafia';
      if (!w) return false;
      this.winner = w;
      this.phase = 'over';
      this.clearTimer();
      for (const id of this.order) if (ROLES[this.role[id]].team === w) this.scores[id] = (this.scores[id] || 0) + 1;
      return true;
    }

    onAct(p, m) {
      const id = p.id;
      if (!this.role || !(id in this.role)) return 'تدخل الجولة الجاية.';
      if (m.op === 'ready') {
        if (this.phase !== 'roles') return null;
        this.ready[id] = true;
        if (this.order.filter((x) => this.present(x)).every((x) => this.ready[x])) this.startNight();
        return null;
      }
      if (!this.alive[id]) return 'أنت طلعت من اللعبة 👻';
      const t = m.target;
      if (m.op === 'night') {
        if (this.phase !== 'night') return 'مو وقت الليل.';
        if (!this.alive[t]) return 'اختر واحد حي.';
        const r = this.role[id];
        if (r === 'mafia') { if (this.role[t] === 'mafia') return 'هذا من جماعتك!'; this.acts.kill[id] = t; }
        else if (r === 'doctor') { if (t === this.lastSave) return 'ما تقدر تحمي نفس الشخص ليلتين ورا بعض.'; this.acts.save = t; }
        else if (r === 'detective') { if (t === id) return 'تكشف نفسك؟ 😄'; if (this.acts.check) return 'كشفت خلاص الليلة.'; this.acts.check = t; }
        else return 'أنت نايم 😴';
        if (this.nightDone()) this.dawn();
        return null;
      }
      if (m.op === 'vote') {
        if (this.phase !== 'day') return 'مو وقت التصويت.';
        if (t !== 'skip' && (!this.alive[t] || t === id)) return 'اختر واحد حي غيرك.';
        this.votes[id] = t;
        if (this.dayDone()) this.verdict();
        return null;
      }
      return 'حركة مو معروفة.';
    }

    onTimeout() {
      if (this.phase === 'roles') this.startNight();
      else if (this.phase === 'night') this.dawn();
      else if (this.phase === 'dawn') this.startDay();
      else if (this.phase === 'day') this.verdict();
      else if (this.phase === 'verdict') { if (!this.checkWin()) this.startNight(); }
    }

    onLeaveMidGame(id) {
      if (this.alive && this.alive[id]) {
        this.alive[id] = false;
        this.say(`${this.player(id).name} طلع من الديوانية`);
        if (this.checkWin()) return;
        if (this.phase === 'night' && this.nightDone()) this.dawn();
        else if (this.phase === 'day' && this.dayDone()) this.verdict();
      }
    }

    gameView(pid) {
      const r = this.role && this.role[pid];
      const dead = r && !this.alive[pid];
      const over = this.phase === 'over';
      const seeAll = over || dead;
      const roles = {};
      if (r) {
        for (const id of this.order) {
          if (seeAll || id === pid || (r === 'mafia' && this.role[id] === 'mafia')) roles[id] = this.role[id];
          else if (!this.alive[id] && this.settings.reveal) roles[id] = this.role[id];
        }
      }
      const v = {
        order: this.order,
        alive: this.alive,
        myRole: r || null,
        dead: !!dead,
        roles,
        night: this.night,
        ready: Object.keys(this.ready || {}),
        winner: this.winner,
        mafiaCount: this.order ? this.order.filter((id) => this.role[id] === 'mafia').length : 0,
      };
      if (this.phase === 'night') {
        if (r === 'mafia' || seeAll) v.kills = this.acts.kill;
        if (r === 'doctor' || seeAll) v.save = this.acts.save;
        if (r === 'doctor') v.lastSave = this.lastSave;
        if (r === 'detective' || seeAll) v.check = this.acts.check;
        v.acted = r === 'mafia' ? pid in this.acts.kill : r === 'doctor' ? !!this.acts.save : r === 'detective' ? !!this.acts.check : true;
      }
      if (r === 'detective' || seeAll) v.checks = this.checks;
      if (this.phase === 'dawn') v.news = this.dawnNews;
      if (this.phase === 'day') v.votes = this.votes;
      if (this.phase === 'verdict') { v.verdict = this.verdictNews; v.votes = this.votes; }
      return v;
    }

    botMove(id) {
      if (!this.role || !(id in this.role)) return null;
      if (this.phase === 'roles' && !this.ready[id]) return { op: 'ready', delay: 1500 + Math.random() * 2500 };
      if (!this.alive[id]) return null;
      const L = this.living();
      const pick = (a) => a[Math.floor(Math.random() * a.length)];
      const r = this.role[id];
      if (this.phase === 'night') {
        if (r === 'mafia' && !(id in this.acts.kill)) {
          const mates = Object.values(this.acts.kill);
          const t = mates.length && Math.random() < 0.8 ? mates[0] : pick(L.filter((x) => this.role[x] !== 'mafia'));
          return { op: 'night', target: t, delay: 3000 + Math.random() * 6000 };
        }
        if (r === 'doctor' && !this.acts.save) return { op: 'night', target: pick(L.filter((x) => x !== this.lastSave)), delay: 3000 + Math.random() * 6000 };
        if (r === 'detective' && !this.acts.check) {
          const unknown = L.filter((x) => x !== id && !(x in this.checks));
          if (unknown.length) return { op: 'night', target: pick(unknown), delay: 3000 + Math.random() * 6000 };
        }
        return null;
      }
      if (this.phase === 'day' && !(id in this.votes)) {
        const others = L.filter((x) => x !== id);
        let t;
        if (r === 'detective') t = others.find((x) => this.checks[x] === 'mafia');
        if (!t && r === 'mafia') t = pick(others.filter((x) => this.role[x] !== 'mafia'));
        if (!t) {
          // نتبع الأغلبية أحيانًا
          const cnt = {};
          for (const x of Object.values(this.votes)) if (x !== 'skip' && x !== id) cnt[x] = (cnt[x] || 0) + 1;
          const lead = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
          t = lead && Math.random() < 0.6 ? lead : Math.random() < 0.15 ? 'skip' : pick(others);
        }
        return { op: 'vote', target: t, delay: 6000 + Math.random() * 12000 };
      }
      return null;
    }
  }

  const api = { Mafia, ROLES, SETTINGS };
  root.MafiaGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
