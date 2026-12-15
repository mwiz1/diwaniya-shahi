/* البلوت — محرك الحساب والدكّة.
   ملف صافي بدون شاشة: نفسه يشتغل في المتصفح وفي الاختبارات (node tests/baloot-test.js). */
(function (root) {
  'use strict';

  const TARGET = 152;
  const STREAK_OUT = 3;

  const MODES = {
    hokm: { label: 'حكم', total: 162, pts: 16, kaboot: 25, perPt: 10 },
    sun: { label: 'صن', total: 130, pts: 26, kaboot: 44, perPt: 5 },
  };

  // قيمة المشروع بالنتيجة (مو بالأبناط). rank للمقارنة: الأقوى ياخذ.
  const PROJECTS = {
    sira: { label: 'سرا', hokm: 2, sun: 4, rank: 1 },
    fifty: { label: 'خمسين', hokm: 5, sun: 10, rank: 2 },
    hundred: { label: 'مية', hokm: 10, sun: 20, rank: 3 },
    four: { label: 'أربعمية', hokm: null, sun: 40, rank: 4 },
  };
  const PROJECT_IDS = ['sira', 'fifty', 'hundred', 'four'];
  const BALOOT = 2;

  const DOUBLES = [
    { level: 1, label: 'بدون دبل', mult: 1 },
    { level: 2, label: 'دبل', mult: 2, locked: true },
    { level: 3, label: 'ثري', mult: 3 },
    { level: 4, label: 'فور', mult: 4, locked: true },
    { level: 5, label: 'قهوة', mult: 1, qahwa: true },
  ];

  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);
  const other = (t) => 1 - t;

  /* التقريب: ينقرّب الخصم بس.
     حكم: ÷١٠، والخمسة تنزل والستة تطلع (٨٥ ← ٨، ٨٦ ← ٩).
     صن: لأقرب عشرة ×٢ ÷١٠، والخمسة تبقى بالضبط (٦٣ ← ١٢، ٦٧ ← ١٤، ٦٥ ← ١٣). */
  function roundOpp(mode, abnat) {
    if (mode === 'hokm') return Math.floor((abnat + 4) / 10);
    return abnat % 10 === 5 ? abnat / 5 : 2 * Math.round(abnat / 10);
  }

  const projPts = (mode, list) => list.reduce((s, id) => s + (PROJECTS[id][mode] || 0), 0);
  const topRank = (list) => list.reduce((m, id) => Math.max(m, PROJECTS[id].rank), 0);

  /* حساب لعبة وحدة.
     h = {
       mode: 'hokm' | 'sun',
       buyer: 0 | 1,
       abnat: [a0, a1]      // يكفي واحد، والثاني يتحسب من المجموع
       projects: [[ids], [ids]],
       projTie: 0 | 1       // إذا تساوى أقوى مشروعين: مين الأقوى بالمقعد
       baloot: null | 0 | 1 // (حكم بس) دايم لصاحبه وما يتضاعف
       double: 1..5,
       kaboot: null | 0 | 1,
       qaid: null | 0 | 1,  // الفريق اللي كسب القيد
     }
     يرجع { points:[p0,p1], winner, outcome, qahwa, lines } أو { error }. */
  function scoreHand(input) {
    const h = Object.assign({ projects: [[], []], baloot: null, double: 1, kaboot: null, qaid: null, projTie: null }, input);
    const M = MODES[h.mode];
    if (!M) return { error: 'اختر حكم أو صن' };
    if (h.buyer !== 0 && h.buyer !== 1) return { error: 'مين المشتري؟' };
    const D = DOUBLES.find((d) => d.level === h.double);
    if (!D) return { error: 'مستوى الدبل غلط' };
    const projects = [(h.projects[0] || []).slice(), (h.projects[1] || []).slice()];
    for (const list of projects) {
      for (const id of list) {
        if (!PROJECTS[id]) return { error: 'مشروع غير معروف' };
        if (PROJECTS[id][h.mode] == null) return { error: 'الأربعمية للصن بس' };
      }
    }
    if (h.baloot != null && h.mode !== 'hokm') return { error: 'البلوت للحكم بس' };

    const b = h.buyer;
    const o = other(b);
    const lines = [];
    const bal = [0, 0];
    if (h.baloot === 0 || h.baloot === 1) bal[h.baloot] = BALOOT;

    // مين ياخذ المشاريع: صاحب أقوى مشروع ياخذ مشاريعه كلها، والثاني ما ياخذ شي.
    const r = [topRank(projects[0]), topRank(projects[1])];
    let projWinner = null;
    if (r[0] > r[1]) projWinner = 0;
    else if (r[1] > r[0]) projWinner = 1;
    else if (r[0] > 0) {
      if (h.projTie !== 0 && h.projTie !== 1) return { error: 'المشروعين متساوين: مين الأقوى بالمقعد؟', needTie: true };
      projWinner = h.projTie;
    }
    const proj = [0, 0];
    if (projWinner != null) proj[projWinner] = projPts(h.mode, projects[projWinner]);
    const projAll = projPts(h.mode, projects[0]) + projPts(h.mode, projects[1]);

    let base = [0, 0];
    let outcome;
    let winner;

    if (h.qaid === 0 || h.qaid === 1) {
      winner = h.qaid;
      outcome = 'qaid';
      base[winner] = M.pts + projAll;
      lines.push(`قيد: ${ar(M.pts)} كاملة` + (projAll ? ` + كل المشاريع ${ar(projAll)}` : ''));
    } else if (h.kaboot === 0 || h.kaboot === 1) {
      winner = h.kaboot;
      outcome = 'kaboot';
      const own = projPts(h.mode, projects[winner]);
      base[winner] = M.kaboot + own;
      lines.push(`كبوت ${ar(M.kaboot)}` + (own ? ` + مشاريعهم ${ar(own)}` : ''));
    } else {
      const a = (h.abnat || []).map((x) => (x === '' || x == null ? null : Number(x)));
      if (a[0] == null && a[1] == null) return { error: 'اكتب أبناط فريق واحد على الأقل' };
      if (a[0] == null) a[0] = M.total - a[1];
      if (a[1] == null) a[1] = M.total - a[0];
      if (!Number.isInteger(a[0]) || !Number.isInteger(a[1]) || a[0] < 0 || a[1] < 0) return { error: 'الأبناط لازم أرقام صحيحة' };
      if (a[0] + a[1] !== M.total) return { error: `مجموع الأبناط لازم ${ar(M.total)}` };

      // المقارنة بالأبناط: الأبناط + المشاريع (والبلوت) محوّلة لأبناط.
      const cmp = (t) => a[t] + proj[t] * M.perPt + bal[t] * M.perPt;
      const cb = cmp(b);
      const co = cmp(o);
      lines.push(`المشتري ${ar(cb)} مقابل ${ar(co)}`);

      if (cb > co) {
        winner = b;
        outcome = 'made';
        if (D.mult > 1 || D.qahwa) {
          base[b] = M.pts + proj[0] + proj[1];
          lines.push(`مدبّلة: المشتري ياخذ الكل ${ar(M.pts)}`);
        } else {
          const op = roundOpp(h.mode, a[o]);
          base[o] = op + proj[o];
          base[b] = M.pts - op + proj[b];
          lines.push(`أبناط الخصم ${ar(a[o])} ← ${ar(op)}، والمشتري ${ar(M.pts)} − ${ar(op)} = ${ar(M.pts - op)}`);
        }
      } else if (cb < co) {
        winner = o;
        outcome = 'lost';
        base[o] = M.pts + projAll;
        lines.push(`المشتري خسر: الخصم ياخذ ${ar(M.pts)}` + (projAll ? ` + كل المشاريع ${ar(projAll)}` : ''));
      } else {
        winner = null;
        outcome = 'tie';
        base = [M.pts / 2 + proj[0], M.pts / 2 + proj[1]];
        lines.push(`تعادل: ${ar(M.pts / 2)} و${ar(M.pts / 2)}`);
      }
    }

    if (projWinner != null && outcome !== 'qaid' && outcome !== 'lost' && outcome !== 'kaboot') {
      const names = projects[projWinner].map((id) => PROJECTS[id].label).join(' + ');
      lines.push(`مشاريع (${names}) +${ar(proj[projWinner])}`);
    }

    const mult = D.mult;
    const points = [base[0] * mult + bal[0], base[1] * mult + bal[1]];
    if (mult > 1) lines.push(`${D.label} ×${ar(mult)}`);
    if (bal[0] || bal[1]) lines.push(`بلوت +${ar(BALOOT)} (ما يتضاعف)`);
    if (D.qahwa) lines.push('قهوة ☕: الصكّة كلها للفايز');

    if (winner == null) winner = points[0] > points[1] ? 0 : points[1] > points[0] ? 1 : null;
    return { points, winner, outcome, qahwa: !!D.qahwa && winner != null, lines, mode: h.mode, buyer: b, double: h.double };
  }

  /* دبل الصن مسموح بس إذا اللي يدبّل تحت ١٠٠ والمشتري فوق ١٠٠. */
  function sunDoubleAllowed(scores, buyer) {
    return scores[other(buyer)] < 100 && scores[buyer] > 100;
  }

  /* الصكّة: أول فريق يوصل ١٥٢. إذا الاثنين وصلوا، الأكثر. وإذا تساووا نكمل. */
  function sakkaWinner(scores) {
    const [s0, s1] = scores;
    if (s0 < TARGET && s1 < TARGET) return null;
    if (s0 === s1) return null;
    return s0 > s1 ? 0 : 1;
  }

  /* الدكّة والتبديل بعد الصكّة.
     st = { teams: [[id,id],[id,id]], bench: [ids], streak: { team, n }, seatedAt: {id: رقم الصكّة} , sakkaNo }
     يرجع نسخة جديدة + حدث يوصف وش صار. */
  function rotate(st, winTeam) {
    const s = JSON.parse(JSON.stringify(st));
    const lose = other(winTeam);
    s.sakkaNo = (s.sakkaNo || 0) + 1;
    const n = s.streak && s.streak.team === winTeam ? s.streak.n + 1 : 1;
    s.streak = { team: winTeam, n };
    const ev = { type: 'stay', out: [], in: [], team: null, streak: n };

    if (!s.bench.length) return { st: s, ev };

    // ٣ صكّات ورا بعض: الفايز يطلع وهو مرفوع الراس، والخسران يبقى.
    const leaving = n >= STREAK_OUT ? winTeam : lose;
    if (n >= STREAK_OUT) ev.type = 'tla3to';
    else ev.type = 'swap';
    ev.team = leaving;

    if (s.bench.length >= 2) {
      const out = s.teams[leaving].slice();
      const inn = s.bench.splice(0, 2);
      s.teams[leaving] = inn;
      s.bench.push(...out);
      ev.out = out;
      ev.in = inn;
    } else {
      // واحد بس في الدكّة: يدخل بدال اللي قعد على الطاولة أطول وقت من الفريق الطالع.
      const team = s.teams[leaving];
      const seat = (s.seatedAt[team[0]] || 0) <= (s.seatedAt[team[1]] || 0) ? 0 : 1;
      const out = team[seat];
      const inn = s.bench.shift();
      team[seat] = inn;
      s.bench.push(out);
      ev.out = [out];
      ev.in = [inn];
    }
    for (const id of ev.in) s.seatedAt[id] = s.sakkaNo;
    if (leaving === winTeam || ev.type === 'tla3to') s.streak = { team: null, n: 0 };
    return { st: s, ev };
  }

  root.BalootCore = { TARGET, STREAK_OUT, MODES, PROJECTS, PROJECT_IDS, DOUBLES, BALOOT, roundOpp, scoreHand, sunDoubleAllowed, sakkaWinner, rotate, ar };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BalootCore;
})(typeof window !== 'undefined' ? window : globalThis);
