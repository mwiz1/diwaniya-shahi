const { Dakheel } = require('../games/dakheel/game.js');
const { fakeClock, advance, assert, autoplay } = require('./party-helpers.js');
let ok = 0;
for (let n = 3; n <= 8; n++) for (let t = 0; t < 20; t++) {
  const g = new Dakheel(() => {}); fakeClock(g);
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'ل' + i, 't' + i, true);
  g.apply('p0', { op: 'start' });
  autoplay(g);
  if (g.phase === 'over') ok++;
}
assert(ok === 120, 'كل الألعاب تخلص ' + ok);
const g = new Dakheel(() => {}); fakeClock(g);
['a', 'b', 'c', 'd'].forEach((x, i) => g.addPlayer(x, x, x));
g.apply('a', { op: 'settings', settings: { clues: 1 } });
g.apply('a', { op: 'start' });
const d = g.dakheel;
assert(g.view(d).iAmDakheel && g.view(d).word === null, 'الدخيل ما يشوف الكلمة');
const c = g.turnOrder.find((x) => x !== d);
assert(g.view(c).word === g.word, 'الباقين يشوفون الكلمة');
assert(g.turnOrder[0] !== d, 'الدخيل ما يبدأ');
const cur = g.current();
assert(g.apply(cur, { op: 'clue', text: 'قبل ' + g.word + ' بعد' }) !== null, 'ممنوع تقول الكلمة');
for (const id of g.turnOrder) g.apply(id, { op: 'clue', text: 'تلميحة' });
assert(g.phase === 'vote', 'بعد التلميحات التصويت');
for (const id of g.turnOrder) g.apply(id, { op: 'vote', target: id === d ? g.turnOrder.find((x) => x !== d) : d });
assert(g.phase === 'guess' && g.options.includes(g.word), 'انكشف الدخيل: يخمّن');
const wrong = g.options.find((w) => w !== g.word);
g.apply(d, { op: 'guess', word: wrong });
assert(g.result.win === 'town' && g.scores[c] === 2 && g.scores[d] === 0, 'الشلة كسبت');
// مغادرة الدخيل
advance(10000); g.tick();
const d2 = g.dakheel; g.setConnected(d2, false); g.onLeaveMidGame(d2);
assert(g.phase === 'clue' && g.dakheel !== d2, 'إذا طلع الدخيل نعيد الجولة');
