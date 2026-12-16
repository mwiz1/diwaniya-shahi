const { SinJim } = require('../games/sinjim/game.js');
const { Q } = require('../games/sinjim/questions.js');
const { fakeClock, advance, assert, autoplay } = require('./party-helpers.js');

assert(Q.every((q) => q.length === 6 && new Set(q.slice(2)).size === 4), 'كل سؤال له ٤ خيارات مختلفة');
assert(new Set(Q.map((q) => q[1])).size === Q.length, 'ما فيه سؤال مكرر');

const g = new SinJim(() => {}); fakeClock(g);
g.addPlayer('a', 'أحمد', 't1'); g.addPlayer('b', 'بندر', 't2', true);
assert(g.apply('b', { op: 'start' }) !== null, 'غير صاحب الغرفة ما يبدأ');
assert(g.apply('a', { op: 'start' }) === null, 'البداية');
assert(g.phase === 'q' && g.qs.length === 10, '١٠ أسئلة');
const q = g.qs[0];
advance(2000);
g.apply('a', { op: 'ans', i: q.ans });
assert(g.apply('a', { op: 'ans', i: 0 }) !== null, 'ما تجاوب مرتين');
g.apply('b', { op: 'ans', i: (q.ans + 1) % 4 });
assert(g.phase === 'reveal', 'الكشف لما الكل يجاوب');
assert(g.scores.a >= 10 && g.scores.a <= 20 && g.scores.b === 0, 'النقاط: ' + g.scores.a);
advance(6000); g.tick();
assert(g.phase === 'q' && g.qi === 1, 'السؤال الثاني بعد الكشف');
advance(21000); g.tick();
assert(g.phase === 'reveal', 'الوقت يخلص → كشف');
autoplay(g);
assert(g.phase === 'over', 'اللعبة تخلص');
const v = g.view('a');
assert(v.players.length === 2 && v.right, 'عرض النهاية');
// الأسئلة ما تتكرر في الجلسة
g.apply('a', { op: 'again' }); g.apply('a', { op: 'start' });
const first = new Set(g.used.slice(0, 10));
assert(g.qs.every((x) => true) && g.used.length === 20 && new Set(g.used).size === 20, 'ما تكرر سؤال في الجولة الثانية');
// الفئة
g.apply('a', { op: 'again' }); g.apply('a', { op: 'settings', settings: { cat: 'ksa', count: 15 } }); g.apply('a', { op: 'start' });
assert(g.qs.length === 15 && g.qs.every((x) => x.cat === 'ksa'), 'فئة السعودية بس');
// حفظ ورجوع
const snap = g.snapshot(); const g2 = new SinJim(() => {}); fakeClock(g2); g2.restore(snap);
assert(g2.qs.length === 15 && g2.phase === g.phase, 'الحفظ والرجوع');
// لاعب يدخل وسط اللعبة
g.addPlayer('c', 'ضيف', 't3');
assert(g.player('c').waiting && g.apply('c', { op: 'ans', i: 0 }) !== null, 'اللي يدخل بالنص ينتظر');
