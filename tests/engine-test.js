const path = process.argv[2] || require('path').join(__dirname, '../games/wajhain/engine.js');
require(path);
const { Game } = globalThis.Wajhain;
globalThis.Wajhain.TIMES.minReact = 0;
const assert = require('assert');

function setup(n) {
  const g = new Game();
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'لاعب' + i, 't' + i);
  assert.strictEqual(g.apply('p0', { op: 'start' }), null);
  g.turn = 0; g.beginTurn();
  return g;
}
const settle = (g) => { let n = 0; while (['duel', 'showdown', 'between'].includes(g.phase) && n++ < 10) { g.clearTimer(); g.onTimeout(); } g.clearTimer && g.timer === null; };
const ok = (g, pid, m) => { const e = g.apply(pid, m); assert.strictEqual(e, null, `${pid} ${JSON.stringify(m)} -> ${e}`); settle(g); };
const bad = (g, pid, m) => assert.notStrictEqual(g.apply(pid, m), null);
const live = (g, id) => g.player(id).cards.filter(c => !c.out).length;

// 1) الراتب ويمشي الدور
let g = setup(3);
ok(g, 'p0', { op: 'action', type: 'salary' });
assert.strictEqual(g.player('p0').coins, 3);
assert.strictEqual(g.cur().id, 'p1');
bad(g, 'p0', { op: 'action', type: 'salary' });

// 2) ضريبة كذب وانكشف
g = setup(3);
g.player('p0').cards = [{ ch: 'thief', out: false }, { ch: 'guard', out: false }];
ok(g, 'p0', { op: 'action', type: 'tax' });
assert.strictEqual(g.phase, 'challenge');
ok(g, 'p1', { op: 'challenge' });
assert.strictEqual(g.phase, 'lose'); assert.strictEqual(g.loss.pid, 'p0');
ok(g, 'p0', { op: 'lose', index: 0 });
assert.strictEqual(g.player('p0').coins, 2);
assert.strictEqual(g.cur().id, 'p1');

// 3) ضريبة صادق: المكذّب يخسر والكرت يتبدل
g = setup(3);
g.player('p0').cards = [{ ch: 'sheikh', out: false }, { ch: 'guard', out: false }];
ok(g, 'p0', { op: 'action', type: 'tax' });
ok(g, 'p2', { op: 'challenge' });
assert.strictEqual(g.loss.pid, 'p2');
ok(g, 'p2', { op: 'lose', index: 1 });
assert.strictEqual(g.player('p0').coins, 5);
assert.strictEqual(live(g, 'p2'), 1);

// 4) قنص + حامية كذّابة مكشوفة = يطيح بالكرتين
g = setup(3);
g.player('p0').coins = 3;
g.player('p0').cards = [{ ch: 'sniper', out: false }, { ch: 'guard', out: false }];
g.player('p1').cards = [{ ch: 'thief', out: false }, { ch: 'joker', out: false }];
ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' });
assert.strictEqual(g.player('p0').coins, 0);
ok(g, 'p1', { op: 'pass' }); ok(g, 'p2', { op: 'pass' });
assert.strictEqual(g.phase, 'block');
bad(g, 'p2', { op: 'block', ch: 'guard' });
ok(g, 'p1', { op: 'block', ch: 'guard' });
assert.strictEqual(g.phase, 'blockChallenge');
ok(g, 'p0', { op: 'challenge' });
// p1 كذب: يخسر كرت، بعدين القنص يمشي ويخسر الثاني
assert.strictEqual(g.phase, 'lose'); assert.strictEqual(g.loss.pid, 'p1');
ok(g, 'p1', { op: 'lose', index: 0 });
assert.strictEqual(live(g, 'p1'), 0);
assert.strictEqual(g.cur().id, 'p2');

// 5) سرقة وصدّ صادق بالجوكر
g = setup(3);
g.player('p1').coins = 5;
g.player('p1').cards = [{ ch: 'joker', out: false }, { ch: 'guard', out: false }];
ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' });
ok(g, 'p1', { op: 'pass' }); ok(g, 'p2', { op: 'pass' });
ok(g, 'p1', { op: 'block', ch: 'joker' });
ok(g, 'p0', { op: 'challenge' });
assert.strictEqual(g.loss.pid, 'p0');
ok(g, 'p0', { op: 'lose', index: 0 });
assert.strictEqual(g.player('p1').coins, 5);
assert.strictEqual(g.player('p0').coins, 2);

// 6) سرقة تمشي
g = setup(3);
g.player('p1').coins = 1;
ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' });
ok(g, 'p1', { op: 'pass' }); ok(g, 'p2', { op: 'pass' });
ok(g, 'p1', { op: 'pass' });
assert.strictEqual(g.player('p0').coins, 3); assert.strictEqual(g.player('p1').coins, 0);

// 7) فزعة يصدها أي أحد
g = setup(3);
ok(g, 'p0', { op: 'action', type: 'aid' });
assert.strictEqual(g.phase, 'block');
ok(g, 'p2', { op: 'block', ch: 'sheikh' });
ok(g, 'p0', { op: 'pass' }); ok(g, 'p1', { op: 'pass' });
assert.strictEqual(g.player('p0').coins, 2); assert.strictEqual(g.cur().id, 'p1');

// 8) التبديل
g = setup(3);
ok(g, 'p0', { op: 'action', type: 'swap' });
ok(g, 'p1', { op: 'pass' }); ok(g, 'p2', { op: 'pass' });
assert.strictEqual(g.phase, 'swap');
const v = g.view('p0'); assert.strictEqual(v.swap.options.length, 4);
assert.strictEqual(g.view('p1').swap.options, undefined);
bad(g, 'p0', { op: 'swap', keep: [0] });
ok(g, 'p0', { op: 'swap', keep: [2, 3] });
const deckTotal = g.deck.length + g.players.reduce((s, p) => s + p.cards.length, 0);
assert.strictEqual(deckTotal, 15);

// 9) ١٠ ريالات = لازم طعنة
g = setup(3);
g.player('p0').coins = 10;
bad(g, 'p0', { op: 'action', type: 'salary' });
ok(g, 'p0', { op: 'action', type: 'stab', target: 'p1' });
assert.strictEqual(g.player('p0').coins, 3); assert.strictEqual(g.loss.pid, 'p1');

// 10) الإخفاء
g = setup(3);
const vv = g.view('p1');
assert.ok(vv.players[0].cards.every(c => c.hidden && !c.ch));
assert.ok(vv.players[1].cards.every(c => c.ch));
assert.ok(!JSON.stringify(vv).includes('"token"'));

// 11) ثنائي + فوز
g = new Game(); g.addPlayer('a', 'أ', 'ta'); g.addPlayer('b', 'ب', 'tb');
ok(g, 'a', { op: 'start' });
assert.strictEqual(g.phase, 'action'); assert.strictEqual(g.player('a').coins, 1);
assert.strictEqual(g.player('a').cards.length, 2);
assert.strictEqual(g.deck.length + 4, 15);
for (const ch of ["sheikh","thief","sniper","joker","guard"]) assert.strictEqual(g.deck.filter(c=>c===ch).length + g.players.flatMap(p=>p.cards).filter(c=>c.ch===ch).length, 3);
const actor = g.cur().id, other = actor === 'a' ? 'b' : 'a';
g.player(actor).coins = 7; g.player(other).cards[0].out = true;
ok(g, actor, { op: 'action', type: 'stab', target: other });
assert.strictEqual(g.phase, 'over'); assert.strictEqual(g.winner, actor);
ok(g, 'a', { op: 'rematch' });
assert.strictEqual(g.phase, 'lobby');

// 12) ٨ لاعبين
g = setup(8);
for (const ch of ["sheikh","thief","sniper","joker","guard"]) assert.strictEqual(g.deck.filter(c=>c===ch).length + g.players.flatMap(p=>p.cards).filter(c=>c.ch===ch).length, 4);
assert.strictEqual(g.view("p0").copies, 4);
assert.strictEqual(g.deck.length, 20 - 16);

// 13) التأكيد يمدّد الوقت مرة وحدة
g = setup(3);
ok(g, 'p0', { op: 'action', type: 'tax' });
g.deadline = Date.now() + 1000;
ok(g, 'p1', { op: 'hold' });
assert.ok(g.deadline - Date.now() > 5000);
g.deadline = Date.now() + 1000;
ok(g, 'p1', { op: 'hold' });
assert.ok(g.deadline - Date.now() < 2000);
assert.ok(g.log.some(l => l.sfx === 'shuffle'));
g.clearTimer();

// 14) وضع التدوير (الافتراضي): الكرت الميت يرجع للكومة
g = setup(3);
assert.strictEqual(g.settings.recycle, true);
let before = g.deck.length;
g.player('p0').cards = [{ ch: 'thief', out: false }, { ch: 'guard', out: false }];
ok(g, 'p0', { op: 'action', type: 'tax' });
ok(g, 'p1', { op: 'challenge' });
ok(g, 'p0', { op: 'lose', index: 0 });
assert.strictEqual(g.deck.length, before + 1);
assert.ok(g.player('p0').cards[0].out && g.player('p0').cards[0].ch === 'thief');
assert.ok(g.log.some(l => l.text.includes('رجع للكومة')));

// 15) الكلاسيكي: الكرت الميت يبقى برا، والإعداد يتغير بس من صاحب الغرفة وقبل البداية
g = new Game();
['p0', 'p1', 'p2'].forEach((id, i) => g.addPlayer(id, 'ل' + i, 't' + i));
bad(g, 'p1', { op: 'settings', settings: { recycle: false } });
ok(g, 'p0', { op: 'settings', settings: { recycle: false } });
assert.strictEqual(g.view('p1').settings.recycle, false);
ok(g, 'p0', { op: 'start' });
bad(g, 'p0', { op: 'settings', settings: { recycle: true } });
g.turn = 0; g.beginTurn();
before = g.deck.length;
g.player('p0').cards = [{ ch: 'thief', out: false }, { ch: 'guard', out: false }];
ok(g, 'p0', { op: 'action', type: 'tax' });
ok(g, 'p1', { op: 'challenge' });
ok(g, 'p0', { op: 'lose', index: 0 });
assert.strictEqual(g.deck.length, before);
// الإعداد يبقى بعد جولة ثانية
g.phase = 'over'; ok(g, 'p0', { op: 'rematch' });
assert.strictEqual(g.settings.recycle, false);
g.clearTimer();

// 16) طرد لاعب وبوت
g = new Game();
g.addPlayer('p0', 'ص', 't0'); g.addPlayer('p1', 'ض', 't1'); g.addPlayer('b1', '🤖 سالم', 'tb', true);
assert.strictEqual(g.view('p0').players[2].bot, true);
bad(g, 'p1', { op: 'kick', target: 'b1' });
bad(g, 'p0', { op: 'kick', target: 'p0' });
ok(g, 'p0', { op: 'kick', target: 'p1' });
assert.strictEqual(g.players.length, 2);
const snap = g.snapshot(); const g2 = new Game(); g2.restore(snap);
assert.strictEqual(g2.player('b1').connected, true);

// 17) النقاط والألقاب والجولة الثانية
g = setup(3);
// p0 يكذب إنه الشيخ ويمشي
g.player('p0').cards = [{ ch: 'thief', out: false }, { ch: 'guard', out: false }];
ok(g, 'p0', { op: 'action', type: 'tax' });
ok(g, 'p1', { op: 'pass' }); ok(g, 'p2', { op: 'pass' });
assert.strictEqual(g.session.p0.bluffs, 1); assert.strictEqual(g.session.p0.points, 1);
// p1 يكذب ويكشفه p2
g.player('p1').cards = [{ ch: 'guard', out: false }, { ch: 'joker', out: false }];
ok(g, 'p1', { op: 'action', type: 'tax' });
ok(g, 'p2', { op: 'challenge' });
ok(g, 'p1', { op: 'lose', index: 0 });
assert.strictEqual(g.session.p1.caught, 1); assert.strictEqual(g.session.p2.catches, 1); assert.strictEqual(g.session.p2.points, 1);
// p2 صادق
g.player('p2').cards = [{ ch: 'sheikh', out: false }, { ch: 'sheikh', out: false }];
ok(g, 'p2', { op: 'action', type: 'tax' });
ok(g, 'p0', { op: 'pass' }); ok(g, 'p1', { op: 'pass' });
assert.strictEqual(g.session.p2.truths, 1);
// نخلص الجولة: p2 يفوز
g.player('p0').cards.forEach(c => c.out = true);
g.player('p1').cards.forEach(c => c.out = true);
g.player('p0').cards[1].out = false;
g.turn = 2; g.beginTurn(); g.player('p2').coins = 7;
ok(g, 'p2', { op: 'action', type: 'stab', target: 'p0' });
assert.strictEqual(g.phase, 'over'); assert.strictEqual(g.winner, 'p2');
assert.strictEqual(g.session.p2.wins, 1); assert.strictEqual(g.session.p2.points, 1 + 3);
const aw = Object.fromEntries(g.awards.map(a => [a.id, a.pid]));
assert.strictEqual(aw.twoface, 'p0'); assert.strictEqual(aw.busted, 'p1'); assert.strictEqual(aw.detective, 'p2'); assert.strictEqual(aw.honest, 'p2');
const vb = g.view('p0').board; assert.strictEqual(vb[0].id, 'p2');
// جولة ثانية: النقاط تبقى، والكروت تتوزع من جديد
bad(g, 'p1', { op: 'again' });
ok(g, 'p0', { op: 'again' });
assert.strictEqual(g.phase, 'action'); assert.strictEqual(g.round, 2);
assert.strictEqual(g.session.p2.points, 4); assert.deepStrictEqual(g.awards, []);
assert.ok(g.players.every(p => p.cards.length === 2 && p.cards.every(c => !c.out) && p.coins === 2));
// التعادل ما يعطي لقب
g.roundStats = { p0: { bluffs: 1, truths: 0, caught: 0, catches: 0 }, p1: { bluffs: 1, truths: 0, caught: 0, catches: 0 } };
g.player('p1').cards.forEach(c => c.out = true); g.player('p2').cards.forEach(c => c.out = true);
g.endTurn();
assert.ok(!g.awards.some(a => a.id === 'twoface'));
g.clearTimer();

// 18) لحظة الكشف والوقفة
g = setup(3);
g.player('p0').cards = [{ ch: 'thief', out: false }, { ch: 'guard', out: false }];
g.apply('p0', { op: 'action', type: 'tax' });
g.apply('p1', { op: 'challenge' });
assert.strictEqual(g.phase, 'duel');
assert.strictEqual(g.view('p2').duel.honest, undefined); // ما نكشف الصدق قبل وقته
g.apply('p0', { op: 'insist', yes: true });
g.apply('p1', { op: 'recheck', reveal: true });
assert.strictEqual(g.phase, 'showdown');
assert.strictEqual(g.view('p2').showdown.honest, false);
assert.strictEqual(g.player('p0').cards.every(c => !c.out), true);
g.clearTimer(); g.onTimeout();
assert.strictEqual(g.phase, 'lose'); assert.strictEqual(g.loss.pid, 'p0');
g.apply('p0', { op: 'lose', index: 0 });
assert.strictEqual(g.phase, 'between'); assert.strictEqual(g.cur().id, 'p1');
g.clearTimer(); g.onTimeout();
assert.strictEqual(g.phase, 'action');
g.clearTimer();

console.log('كل الاختبارات نجحت ✅');
process.exit(0);
