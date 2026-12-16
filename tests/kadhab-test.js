const { Kadhab } = require('../games/kadhab/game.js');
const { fakeClock, advance, assert, autoplay } = require('./party-helpers.js');
let ended = 0;
for (let n = 3; n <= 6; n++) for (let t = 0; t < 40; t++) {
  const g = new Kadhab(() => {}); fakeClock(g);
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'ل' + i, 't' + i, true);
  g.apply('p0', { op: 'start' });
  autoplay(g, 60000);
  const total = Object.values(g.hands).flat().length + g.pile.length;
  if (total !== 52) { assert(false, 'عدد الورق تغيّر ' + total); break; }
  if (g.phase === 'over') ended++;
}
assert(ended >= 150, `الألعاب تخلص (${ended}/160)`);
const g = new Kadhab(() => {}); fakeClock(g);
g.addPlayer('a', 'أ', '1'); g.addPlayer('b', 'ب', '2'); g.addPlayer('c', 'ج', '3');
g.apply('a', { op: 'start' });
const t = g.turn; const o = g.order.filter((x) => x !== t);
assert(g.apply(o[0], { op: 'play', cards: [g.hands[o[0]][0]] }) !== null, 'مو دورك');
assert(g.apply(t, { op: 'play', cards: g.hands[t].slice(0, 5) }) !== null, 'أكثر من ٤ ممنوع');
const lieCard = g.hands[t].find((c) => !c.startsWith('A')) ;
g.apply(t, { op: 'play', cards: [lieCard] });
assert(g.phase === 'window' && g.claim.rank === 'A', 'الادعاء: إكّة');
assert(g.apply(t, { op: 'call' }) !== null, 'ما يكذّب نفسه');
const before = g.hands[t].length;
g.apply(o[0], { op: 'call' });
assert(g.reveal.lie && g.hands[t].length === before + 1, 'الكذاب ياخذ الكومة');
advance(5000); g.tick();
assert(g.phase === 'play' && g.need === 1, 'الدور يكمل والرقم يزيد');
const t2 = g.turn; const truth = g.hands[t2].filter((c) => c.startsWith('2'));
if (truth.length) {
  g.apply(t2, { op: 'play', cards: truth });
  const caller = g.order.find((x) => x !== t2); const cb = g.hands[caller].length;
  g.apply(caller, { op: 'call' });
  assert(!g.reveal.lie && g.hands[caller].length === cb + truth.length, 'اللي يكذّب الصادق ياخذ الكومة');
}
