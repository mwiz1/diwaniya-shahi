const { Shayeb } = require('../games/shayeb/game.js');
const C = require('../core/cards.js');
const { fakeClock, advance, assert, autoplay } = require('./party-helpers.js');
for (let n = 2; n <= 6; n++) {
  for (let t = 0; t < 30; t++) {
    const g = new Shayeb(() => {}); fakeClock(g);
    for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'لاعب' + i, 't' + i, i > 0);
    g.apply('p0', { op: 'start' });
    const total = Object.values(g.hands).flat().length + g.pile.length * 2;
    if (t === 0) assert(total === 51, `${n} لاعبين: ٥١ ورقة`);
    // ما فيه زوج في يد أحد بعد التوزيع
    if (t === 0) assert(Object.values(g.hands).every((h) => new Set(h.map(C.rank)).size === h.length), 'ما فيه أزواج باقية');
    autoplay(g);
    if (t === 0) assert(g.phase === 'over', `${n} لاعبين: تخلص`);
    const left = Object.values(g.hands).flat();
    if (left.length !== 1 || C.rank(left[0]) !== 'K') { assert(false, 'آخر ورقة لازم تكون شايب: ' + left); break; }
  }
}
assert(true, 'آخر ورقة دايم شايب (١٥٠ لعبة)');
const g = new Shayeb(() => {}); fakeClock(g);
g.addPlayer('a', 'أ', '1'); g.addPlayer('b', 'ب', '2'); g.addPlayer('c', 'ج', '3');
g.apply('a', { op: 'start' });
const t = g.turn, other = g.order.find((x) => x !== t);
assert(g.apply(other, { op: 'draw', i: 0 }) !== null, 'مو دورك');
const tgt = g.targetOf(t); const before = g.hands[tgt].length;
g.apply(t, { op: 'draw', i: 0 });
assert(g.hands[tgt].length === before - 1 || g.phase === 'over', 'السحب ينقص ورق اللي جنبك');
assert(g.view(t).last && g.view(t).last.card, 'الساحب يشوف الورقة');
const third = g.order.find((x) => x !== t && x !== tgt);
assert(g.view(third).last.card === null, 'الثالث ما يشوفها');
advance(26000); g.tick();
assert(g.last.id === 2 || g.phase === 'over', 'الوقت يخلص فيسحب عنه');
