/* قدّرها — القوانين.
   أسئلة جوابها رقم، ومحد يعرفه بالضبط. كل واحد يكتب تقديره، والأقرب ياخذ النقاط.
   الأرقام من مصادر عامة معروفة (موسوعات وجهات رسمية)، وبعضها تقريبي ومكتوب كذا في السؤال. */
(function (root) {
  'use strict';
  const { BaseGame, shuffle } = root.PartyBase || require('../../core/base.js');

  // [السؤال، الجواب، الوحدة]
  const QS = [
    ['كم ارتفاع برج خليفة في دبي؟', 828, 'متر'],
    ['كم ارتفاع برج الساعة في مكة المكرمة؟', 601, 'متر'],
    ['كم ارتفاع برج المملكة في الرياض تقريبًا؟', 302, 'متر'],
    ['كم ارتفاع قمة إيفرست (حسب قياس ٢٠٢٠)؟', 8849, 'متر'],
    ['كم عدد سور القرآن الكريم؟', 114, 'سورة'],
    ['كم عدد آيات سورة البقرة؟', 286, 'آية'],
    ['كم عدد عظام جسم الإنسان البالغ؟', 206, 'عظمة'],
    ['كم درجة غليان الماء بالفهرنهايت؟', 212, 'درجة'],
    ['كم عدد الدول الأعضاء في الأمم المتحدة؟', 193, 'دولة'],
    ['في أي سنة وُقّعت اتفاقية امتياز النفط في السعودية (بداية أرامكو)؟', 1933, ''],
    ['كم كان عدد سكان السعودية في تعداد ٢٠٢٢ (بالمليون، تقريبًا)؟', 32.2, 'مليون'],
    ['كم مساحة السعودية تقريبًا (بالألف كيلومتر مربع)؟', 2150, 'ألف كم²'],
    ['كم مفتاح في البيانو العادي؟', 88, 'مفتاح'],
    ['كم يوم تقريبًا في السنة الهجرية؟', 354, 'يوم'],
    ['كم سرعة الصوت في الهواء تقريبًا؟', 343, 'متر/ثانية'],
    ['كم عدد المنتخبات في كأس العالم ٢٠٢٦؟', 48, 'منتخب'],
    ['كم عدد أسنان الإنسان البالغ الكاملة؟', 32, 'سن'],
    ['كم دقيقة في الأسبوع؟', 10080, 'دقيقة'],
    ['كم ثانية في اليوم؟', 86400, 'ثانية'],
    ['في أي سنة نزل أول آيفون؟', 2007, ''],
    ['في أي سنة سقطت غرناطة؟', 1492, ''],
    ['في أي سنة تأسست شركة جوجل؟', 1998, ''],
    ['كم درجة حرارة سطح الشمس تقريبًا؟', 5500, 'درجة مئوية'],
    ['كم عدد الدول العربية في الجامعة العربية؟', 22, 'دولة'],
    ['كم عدد المناطق الإدارية في السعودية؟', 13, 'منطقة'],
    ['كم طول نهر النيل تقريبًا؟', 6650, 'كم'],
    ['كم بُعد القمر عن الأرض تقريبًا (بالألف كيلومتر)؟', 384, 'ألف كم'],
    ['كم عدد الكروموسومات في خلية الإنسان؟', 46, ''],
    ['كم قلب عند الأخطبوط؟', 3, 'قلوب'],
    ['كم ورقة في الكوتشينة بدون الجوكر؟', 52, 'ورقة'],
    ['في أي سنة ميلادية أُعلن توحيد المملكة؟', 1932, ''],
    ['كم سرعة الفهد القصوى تقريبًا؟', 110, 'كم/ساعة'],
    ['كم لاعب في فريق الرغبي (الاتحاد) داخل الملعب؟', 15, 'لاعب'],
    ['كم مربع في رقعة الشطرنج؟', 64, 'مربع'],
    ['كم طول ملعب كرة القدم الموصى به للمباريات الدولية؟', 105, 'متر'],
    ['في أي سنة تأسس نادي الاتحاد؟', 1927, ''],
    ['في أي سنة تأسس نادي الهلال؟', 1957, ''],
    ['في أي سنة تأسس نادي النصر؟', 1955, ''],
    ['في أي سنة تأسس النادي الأهلي السعودي؟', 1937, ''],
    ['في أي سنة هبط الإنسان على القمر أول مرة؟', 1969, ''],
    ['كم قيمة أكبر ورقة نقدية سعودية متداولة؟', 500, 'ريال'],
    ['كم عدد سكان العالم تقريبًا (بالمليار، ٢٠٢٤)؟', 8.1, 'مليار'],
    ['كم طول خط قطار الحرمين السريع تقريبًا؟', 450, 'كم'],
    ['كم كيلو تقريبًا بالسيارة من الرياض إلى جدة؟', 950, 'كم'],
    ['كم كيلو تقريبًا بالسيارة من الرياض إلى الدمام؟', 400, 'كم'],
    ['كم عدد حروف اللغة الإنجليزية؟', 26, 'حرف'],
    ['كم عدد كواكب المجموعة الشمسية؟', 8, 'كواكب'],
    ['كم سنة يستغرق كوكب زحل ليدور حول الشمس تقريبًا؟', 29, 'سنة'],
    ['كم مرة يدق قلب الإنسان البالغ في الدقيقة وهو مرتاح (متوسط تقريبي)؟', 70, 'دقة'],
    ['كم لتر دم تقريبًا في جسم الإنسان البالغ؟', 5, 'لتر'],
    ['كم ساعة تقريبًا رحلة الطيارة من الرياض إلى لندن (مباشر)؟', 6.5, 'ساعة'],
    ['في أي سنة تأسست الأمم المتحدة؟', 1945, ''],
    ['كم عدد اللاعبين في فريق كرة الماء داخل المسبح (مع الحارس)؟', 7, 'لاعبين'],
    ['كم درجة حرارة جسم الإنسان الطبيعية تقريبًا؟', 37, 'درجة مئوية'],
    ['كم عدد أيام شهر رمضان بالكثير؟', 30, 'يوم'],
    ['كم كيلو مسافة الماراثون (تقريبًا)؟', 42.195, 'كم'],
  ];
  const SETTINGS = [
    { key: 'count', label: 'كم سؤال؟', def: 8, options: [[5, '٥'], [8, '٨'], [12, '١٢']] },
  ];
  const ANS_MS = 35000, RESULT_MS = 8000;

  class Qaddir extends BaseGame {
    constructor(onChange) { super(onChange, { min: 2, max: 8, settings: SETTINGS }); this.used = []; }

    startGame() {
      let pool = QS.map((_, i) => i).filter((i) => !this.used.includes(i));
      if (pool.length < this.settings.count) { this.used = []; pool = QS.map((_, i) => i); }
      this.qs = shuffle(pool).slice(0, this.settings.count);
      this.used.push(...this.qs);
      this.qi = -1;
      this.next();
    }

    next() {
      this.qi++;
      if (this.qi >= this.qs.length) { this.phase = 'over'; this.clearTimer(); return; }
      this.round = this.qi + 1;
      this.answers = {};
      this.ranks = null;
      this.phase = 'answer';
      this.setTimer(ANS_MS);
    }

    who() { return this.active().filter((p) => p.connected || p.bot).map((p) => p.id); }

    onAct(p, m) {
      if (m.op !== 'answer') return 'حركة مو معروفة.';
      if (this.phase !== 'answer') return 'استنى.';
      const n = Number(String(m.n).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g, '.'));
      if (!Number.isFinite(n) || n < 0 || n > 1e9) return 'اكتب رقم.';
      this.answers[p.id] = n;
      if (this.who().every((id) => id in this.answers)) this.score();
      return null;
    }

    score() {
      const ans = QS[this.qs[this.qi]][1];
      const list = Object.entries(this.answers).map(([id, n]) => ({ id, n, d: Math.abs(n - ans) })).sort((a, b) => a.d - b.d);
      // الأقرب ٣، والثاني ٢، والثالث ١ (والمتعادلين ياخذون نفس النقاط). والإصابة شبه الدقيقة +٢
      const pts = [3, 2, 1];
      let rank = 0, lastD = null;
      list.forEach((x, i) => {
        if (x.d !== lastD) { rank = i; lastD = x.d; }
        x.pts = (pts[rank] || 0) + (x.d <= Math.max(ans * 0.01, 0.0001) ? 2 : 0);
        if (list.length === 1) x.pts = x.d <= ans * 0.1 ? 3 : 0;
        this.scores[x.id] = (this.scores[x.id] || 0) + x.pts;
      });
      this.ranks = list;
      this.phase = 'result';
      this.setTimer(RESULT_MS);
    }

    onTimeout() {
      if (this.phase === 'answer') this.score();
      else if (this.phase === 'result') this.next();
    }

    onLeaveMidGame() { if (this.phase === 'answer' && this.who().every((id) => id in this.answers)) this.score(); }

    gameView(pid) {
      const q = QS[this.qs[this.qi]];
      return {
        q: q ? q[0] : null, unit: q ? q[2] : '',
        answer: this.phase === 'result' ? q[1] : null,
        qi: this.qi, n: this.qs.length,
        wrote: Object.keys(this.answers),
        mine: pid in this.answers ? this.answers[pid] : null,
        ranks: this.ranks,
      };
    }

    botMove(id) {
      if (this.phase !== 'answer' || id in this.answers) return null;
      const a = QS[this.qs[this.qi]][1];
      const f = 1 + (Math.random() - 0.5) * (Math.random() < 0.5 ? 0.3 : 1.2);
      let n = a * f;
      n = a >= 1000 && a < 2100 && Number.isInteger(a) ? Math.round(a + (Math.random() - 0.5) * 60) : a < 20 ? Math.round(n * 10) / 10 : Math.round(n);
      return { op: 'answer', n: Math.max(0, n), delay: 4000 + Math.random() * 10000 };
    }
  }

  const api = { Qaddir, SETTINGS, QS };
  root.QaddirGame = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
