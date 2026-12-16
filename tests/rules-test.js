// اختبار شامل لكل حالات وجهين: كل حركة × (صادق/كاذب) × (تكذيب/بدون) × (صدّ صادق/كاذب/بدون)
require(process.argv[2] || require('path').join(__dirname, '../games/wajhain/engine.js'));
const { Game, ACTIONS } = globalThis.Wajhain;
globalThis.Wajhain.TIMES.minReact = 0;
const assert = require('assert');

let passed = 0;
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

// التكذيب القديم = المدّعي يصمل والمكذّب يكشف (هذا اللي يصير لو ما أحد ردّ)
function settle(g) { let n = 0; while (['duel', 'showdown', 'between'].includes(g.phase) && n++ < 10) { g.clearTimer(); g.onTimeout(); } }
function raw(g, pid, m) { const e = g.apply(pid, m); assert.strictEqual(e, null, `${pid} ${JSON.stringify(m)} => ${e}`); }
function ok(g, pid, m) { const e = g.apply(pid, m); assert.strictEqual(e, null, `${pid} ${JSON.stringify(m)} => ${e}`); settle(g); }
function bad(g, pid, m) { const e = g.apply(pid, m); assert.notStrictEqual(e, null, `المفروض يرفض: ${pid} ${JSON.stringify(m)}`); }
function hand(g, pid, a, b) { g.player(pid).cards = [{ ch: a, out: false }, { ch: b, out: false }]; }
function live(g, pid) { return g.player(pid).cards.filter((c) => !c.out).length; }
function game(n = 3, recycle = true) {
  const g = new Game();
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'ل' + i, 't' + i);
  g.settings.recycle = recycle;
  ok(g, 'p0', { op: 'start' });
  if (g.phase === 'pick') g.players.forEach((p) => ok(g, p.id, { op: 'pick', ch: 'guard' }));
  g.turn = 0; g.beginTurn();
  return g;
}
const passAll = (g, ...ids) => ids.forEach((id) => ok(g, id, { op: 'pass' }));
const loseFirst = (g, pid) => { if (g.phase === 'lose') { assert.strictEqual(g.loss.pid, pid); ok(g, pid, { op: 'lose', index: g.player(pid).cards.findIndex((c) => !c.out) }); } };

/* ---------- الحركات العامة ---------- */
test('الراتب: +١، بدون تكذيب ولا صدّ', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'salary' });
  assert.strictEqual(g.player('p0').coins, 3); assert.strictEqual(g.cur().id, 'p1');
});
test('العيدية بدون صدّ: +٢', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'aid' });
  assert.strictEqual(g.phase, 'block'); passAll(g, 'p1', 'p2');
  assert.strictEqual(g.player('p0').coins, 4);
});
test('العيدية: ما تنكذّب (ما فيها ادّعاء)', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'aid' });
  bad(g, 'p1', { op: 'challenge' });
});
test('العيدية: أي لاعب يصدّها بالشيخ، وغير الشيخ مرفوض', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'aid' });
  bad(g, 'p2', { op: 'block', ch: 'thief' });
  bad(g, 'p2', { op: 'block', ch: 'guard' });
  bad(g, 'p2', { op: 'block', ch: 'joker' });
  ok(g, 'p2', { op: 'block', ch: 'sheikh' });
  passAll(g, 'p0', 'p1');
  assert.strictEqual(g.player('p0').coins, 2);
});
test('العيدية: صدّ الشيخ الكذّاب ينكشف، والعيدية تمشي', () => {
  const g = game(); hand(g, 'p2', 'thief', 'guard');
  ok(g, 'p0', { op: 'action', type: 'aid' });
  ok(g, 'p2', { op: 'block', ch: 'sheikh' });
  ok(g, 'p0', { op: 'challenge' });
  loseFirst(g, 'p2');
  assert.strictEqual(g.player('p0').coins, 4); assert.strictEqual(live(g, 'p2'), 1);
});
test('العيدية: صدّ الشيخ الصادق، المكذّب يخسر والعيدية ما تمشي', () => {
  const g = game(); hand(g, 'p2', 'sheikh', 'guard');
  ok(g, 'p0', { op: 'action', type: 'aid' });
  ok(g, 'p2', { op: 'block', ch: 'sheikh' });
  ok(g, 'p1', { op: 'challenge' });
  loseFirst(g, 'p1');
  assert.strictEqual(g.player('p0').coins, 2); assert.strictEqual(live(g, 'p2'), 2);
});
test('الطعنة: ٧ ريالات، ما تنكذّب ولا تنصدّ', () => {
  const g = game(); g.player('p0').coins = 7;
  ok(g, 'p0', { op: 'action', type: 'stab', target: 'p1' });
  assert.strictEqual(g.phase, 'lose'); assert.strictEqual(g.player('p0').coins, 0);
  bad(g, 'p1', { op: 'block', ch: 'guard' }); bad(g, 'p2', { op: 'challenge' });
  loseFirst(g, 'p1'); assert.strictEqual(live(g, 'p1'), 1);
});
test('الطعنة: تحتاج ٧ ريالات', () => {
  const g = game(); g.player('p0').coins = 6; bad(g, 'p0', { op: 'action', type: 'stab', target: 'p1' });
});
test('١٠ ريالات أو أكثر: لازم طعنة، وكل شي ثاني مرفوض', () => {
  const g = game(); g.player('p0').coins = 10;
  for (const t of ['salary', 'aid', 'tax', 'swap']) bad(g, 'p0', { op: 'action', type: t });
  bad(g, 'p0', { op: 'action', type: 'steal', target: 'p1' });
  bad(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' });
  ok(g, 'p0', { op: 'action', type: 'stab', target: 'p1' });
});
test('الطعنة على لاعب معه كرت واحد: يطيح من اللعبة على طول', () => {
  const g = game(); g.player('p1').cards[0].out = true; g.player('p0').coins = 7;
  ok(g, 'p0', { op: 'action', type: 'stab', target: 'p1' });
  assert.strictEqual(live(g, 'p1'), 0); assert.strictEqual(g.cur().id, 'p2');
});

/* ---------- الشيخ: الضريبة ---------- */
test('الضريبة صادق بدون تكذيب: +٣', () => {
  const g = game(); hand(g, 'p0', 'sheikh', 'guard');
  ok(g, 'p0', { op: 'action', type: 'tax' }); passAll(g, 'p1', 'p2');
  assert.strictEqual(g.player('p0').coins, 5);
});
test('الضريبة كذب بدون تكذيب: تمشي +٣', () => {
  const g = game(); hand(g, 'p0', 'thief', 'guard');
  ok(g, 'p0', { op: 'action', type: 'tax' }); passAll(g, 'p1', 'p2');
  assert.strictEqual(g.player('p0').coins, 5);
});
test('الضريبة صادق ومكذَّب: المكذّب يخسر، والشيخ يتبدل، و+٣', () => {
  const g = game(); hand(g, 'p0', 'sheikh', 'guard');
  ok(g, 'p0', { op: 'action', type: 'tax' }); ok(g, 'p1', { op: 'challenge' });
  loseFirst(g, 'p1');
  assert.strictEqual(g.player('p0').coins, 5); assert.strictEqual(live(g, 'p0'), 2);
});
test('الضريبة كذب ومكذَّب: الكذّاب يخسر، وما ياخذ شي', () => {
  const g = game(); hand(g, 'p0', 'thief', 'guard');
  ok(g, 'p0', { op: 'action', type: 'tax' }); ok(g, 'p2', { op: 'challenge' });
  loseFirst(g, 'p0');
  assert.strictEqual(g.player('p0').coins, 2); assert.strictEqual(live(g, 'p0'), 1);
});
test('الضريبة: ما تنصدّ', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'tax' }); bad(g, 'p1', { op: 'block', ch: 'sheikh' });
});

/* ---------- الحرامي: السرقة ---------- */
test('السرقة بدون تكذيب ولا صدّ: ياخذ ريالين', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' });
  passAll(g, 'p1', 'p2'); passAll(g, 'p1');
  assert.strictEqual(g.player('p0').coins, 4); assert.strictEqual(g.player('p1').coins, 0);
});
test('السرقة من واحد معه ريال: ياخذ ريال بس', () => {
  const g = game(); g.player('p1').coins = 1;
  ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2', 'p1');
  assert.strictEqual(g.player('p0').coins, 3); assert.strictEqual(g.player('p1').coins, 0);
});
test('السرقة من واحد ما معه شي: مرفوضة', () => {
  const g = game(); g.player('p1').coins = 0; bad(g, 'p0', { op: 'action', type: 'steal', target: 'p1' });
});
test('السرقة: يصدّها الحرامي أو الجوكر بس (الحامية والشيخ مرفوضين)', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2');
  bad(g, 'p1', { op: 'block', ch: 'guard' }); bad(g, 'p1', { op: 'block', ch: 'sheikh' }); bad(g, 'p1', { op: 'block', ch: 'sniper' });
  ok(g, 'p1', { op: 'block', ch: 'joker' });
});
test('السرقة: اللي مو مستهدف ما يقدر يصدّ', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2');
  bad(g, 'p2', { op: 'block', ch: 'thief' });
});
test('السرقة: صدّ بالحرامي، محد كذّبه: ما تمشي', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2');
  ok(g, 'p1', { op: 'block', ch: 'thief' }); passAll(g, 'p0', 'p2');
  assert.strictEqual(g.player('p0').coins, 2); assert.strictEqual(g.player('p1').coins, 2);
});
test('السرقة: صدّ بالجوكر كذب، وانكشف: يخسر كرت وتنسرق ريالاته', () => {
  const g = game(); hand(g, 'p1', 'sheikh', 'guard');
  ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2');
  ok(g, 'p1', { op: 'block', ch: 'joker' }); ok(g, 'p0', { op: 'challenge' });
  loseFirst(g, 'p1');
  assert.strictEqual(live(g, 'p1'), 1); assert.strictEqual(g.player('p0').coins, 4); assert.strictEqual(g.player('p1').coins, 0);
});
test('السرقة: صدّ بالحرامي صادق، والسارق كذّبه: السارق يخسر', () => {
  const g = game(); hand(g, 'p1', 'thief', 'guard');
  ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2');
  ok(g, 'p1', { op: 'block', ch: 'thief' }); ok(g, 'p0', { op: 'challenge' });
  loseFirst(g, 'p0');
  assert.strictEqual(live(g, 'p0'), 1); assert.strictEqual(g.player('p1').coins, 2);
});
test('السرقة كذب ومكذَّبة: السارق يخسر وما يصير صدّ', () => {
  const g = game(); hand(g, 'p0', 'guard', 'sheikh');
  ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); ok(g, 'p1', { op: 'challenge' });
  loseFirst(g, 'p0');
  assert.strictEqual(g.player('p1').coins, 2); assert.notStrictEqual(g.phase, 'block');
});
test('السرقة صادقة ومكذَّبة: المكذّب يخسر، والمستهدف يقدر يصدّ بعدها', () => {
  const g = game(); hand(g, 'p0', 'thief', 'sheikh');
  ok(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); ok(g, 'p2', { op: 'challenge' });
  loseFirst(g, 'p2');
  assert.strictEqual(g.phase, 'block'); assert.deepStrictEqual(g.react.eligible, ['p1']);
});

/* ---------- القنّاص: القنص ---------- */
test('القنص: يحتاج ٣ ريالات', () => {
  const g = game(); g.player('p0').coins = 2; bad(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' });
});
test('القنص بدون تكذيب ولا صدّ: المستهدف يخسر كرت، والقنّاص دفع ٣', () => {
  const g = game(); g.player('p0').coins = 3;
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' });
  assert.strictEqual(g.player('p0').coins, 0);
  passAll(g, 'p1', 'p2'); passAll(g, 'p1'); loseFirst(g, 'p1');
  assert.strictEqual(live(g, 'p1'), 1);
});
test('القنص: تصدّه الحامية بس (الحرامي والجوكر مرفوضين)', () => {
  const g = game(); g.player('p0').coins = 3;
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); passAll(g, 'p1', 'p2');
  bad(g, 'p1', { op: 'block', ch: 'thief' }); bad(g, 'p1', { op: 'block', ch: 'joker' }); bad(g, 'p1', { op: 'block', ch: 'sheikh' });
  ok(g, 'p1', { op: 'block', ch: 'guard' });
});
test('القنص: صدّته الحامية، محد كذّب: ما أحد يخسر، والـ٣ ريالات راحت', () => {
  const g = game(); g.player('p0').coins = 3;
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); passAll(g, 'p1', 'p2');
  ok(g, 'p1', { op: 'block', ch: 'guard' }); passAll(g, 'p0', 'p2');
  assert.strictEqual(live(g, 'p1'), 2); assert.strictEqual(g.player('p0').coins, 0);
});
test('القنص: حامية كذّابة وانكشفت = يطيح بالكرتين', () => {
  const g = game(); g.player('p0').coins = 3; hand(g, 'p1', 'sheikh', 'thief');
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); passAll(g, 'p1', 'p2');
  ok(g, 'p1', { op: 'block', ch: 'guard' }); ok(g, 'p2', { op: 'challenge' });
  loseFirst(g, 'p1'); loseFirst(g, 'p1');
  assert.strictEqual(live(g, 'p1'), 0);
});
test('القنص: حامية صادقة ومكذَّبة: القنّاص يخسر، والمستهدف سالم', () => {
  const g = game(); g.player('p0').coins = 3; hand(g, 'p1', 'guard', 'thief');
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); passAll(g, 'p1', 'p2');
  ok(g, 'p1', { op: 'block', ch: 'guard' }); ok(g, 'p0', { op: 'challenge' });
  loseFirst(g, 'p0');
  assert.strictEqual(live(g, 'p1'), 2); assert.strictEqual(live(g, 'p0'), 1);
});
test('القنص كذب ومكذَّب: القنّاص يخسر كرت والـ٣ ريالات ما ترجع', () => {
  const g = game(); g.player('p0').coins = 3; hand(g, 'p0', 'guard', 'sheikh');
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); ok(g, 'p1', { op: 'challenge' });
  loseFirst(g, 'p0');
  assert.strictEqual(g.player('p0').coins, 0); assert.strictEqual(live(g, 'p1'), 2);
});
test('القنص صادق، والمستهدف كذّبه غلط وعنده كرتين: يخسر كرت، وبعدها يقدر يصدّ بالحامية', () => {
  const g = game(); g.player('p0').coins = 3; hand(g, 'p0', 'sniper', 'sheikh');
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); ok(g, 'p1', { op: 'challenge' });
  loseFirst(g, 'p1');
  assert.strictEqual(g.phase, 'block'); assert.deepStrictEqual(g.react.eligible, ['p1']);
});
test('القنص صادق، والمستهدف كذّبه غلط وعنده كرت واحد: يطيح، وما فيه صدّ', () => {
  const g = game(); g.player('p0').coins = 3; hand(g, 'p0', 'sniper', 'sheikh'); g.player('p1').cards[0].out = true;
  ok(g, 'p0', { op: 'action', type: 'snipe', target: 'p1' }); ok(g, 'p1', { op: 'challenge' });
  assert.strictEqual(live(g, 'p1'), 0); assert.strictEqual(g.cur().id, 'p2');
});

/* ---------- الجوكر: التبديل ---------- */
test('التبديل: ما ينصدّ، ويختار من ٤ كروت', () => {
  const g = game(); ok(g, 'p0', { op: 'action', type: 'swap' });
  bad(g, 'p1', { op: 'block', ch: 'joker' });
  passAll(g, 'p1', 'p2');
  assert.strictEqual(g.phase, 'swap'); assert.strictEqual(g.swap.options.length, 4);
  ok(g, 'p0', { op: 'swap', keep: [2, 3] });
});
test('التبديل بكرت واحد حي: يختار من ٣ ويبقي واحد', () => {
  const g = game(); g.player('p0').cards[0].out = true;
  ok(g, 'p0', { op: 'action', type: 'swap' }); passAll(g, 'p1', 'p2');
  assert.strictEqual(g.swap.options.length, 3); bad(g, 'p0', { op: 'swap', keep: [0, 1] });
  ok(g, 'p0', { op: 'swap', keep: [2] }); assert.ok(g.player('p0').cards[0].out);
});
test('التبديل كذب ومكذَّب: يخسر كرت وما يبدّل', () => {
  const g = game(); hand(g, 'p0', 'guard', 'sheikh');
  ok(g, 'p0', { op: 'action', type: 'swap' }); ok(g, 'p1', { op: 'challenge' });
  loseFirst(g, 'p0'); assert.notStrictEqual(g.phase, 'swap');
});

/* ---------- عامة ---------- */
test('اللي يطيح ما يقدر يكذّب ولا يصدّ ولا ياخذ دور', () => {
  const g = game(); g.player('p2').cards.forEach((c) => (c.out = true));
  ok(g, 'p0', { op: 'action', type: 'tax' });
  assert.ok(!g.react.eligible.includes('p2')); bad(g, 'p2', { op: 'challenge' });
  passAll(g, 'p1'); assert.strictEqual(g.cur().id, 'p1');
  ok(g, 'p1', { op: 'action', type: 'salary' }); assert.strictEqual(g.cur().id, 'p0');
});
test('ما تقدر تستهدف نفسك أو لاعب طايح', () => {
  const g = game(); g.player('p0').coins = 7; g.player('p2').cards.forEach((c) => (c.out = true));
  bad(g, 'p0', { op: 'action', type: 'stab', target: 'p0' }); bad(g, 'p0', { op: 'action', type: 'stab', target: 'p2' });
});
test('مو دورك = مرفوض', () => { const g = game(); bad(g, 'p1', { op: 'action', type: 'salary' }); });
test('ما تقدر تكذّب نفسك', () => { const g = game(); ok(g, 'p0', { op: 'action', type: 'tax' }); bad(g, 'p0', { op: 'challenge' }); });
test('الإخفاء: كروت غيرك مقلوبة، والطايحة مكشوفة للكل', () => {
  const g = game(); g.player('p1').cards[0].out = true;
  const v = g.view('p0');
  assert.ok(v.players[1].cards[0].ch && v.players[1].cards[0].out);
  assert.ok(v.players[1].cards[1].hidden && !v.players[1].cards[1].ch);
  assert.ok(v.players[0].cards.every((c) => c.ch));
});
test('الصادق: كرته يرجع للكومة ويسحب بداله (عدد الكروت ثابت)', () => {
  const g = game(3, false); hand(g, 'p0', 'sheikh', 'guard');
  const total = () => g.deck.length + g.players.reduce((s, p) => s + p.cards.length, 0);
  const before = total();
  ok(g, 'p0', { op: 'action', type: 'tax' }); ok(g, 'p1', { op: 'challenge' });
  assert.strictEqual(total(), before);
});

/* ---------- ١٠٠٠ جولة عشوائية: نتأكد إن ما فيه حالة تخرب اللعبة ---------- */
test('١٠٠٠ جولة عشوائية بكل الأعداد (٢–٨) والوضعين، بدون ولا خطأ', () => {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  for (let round = 0; round < 1000; round++) {
    const n = 2 + (round % 7);
    const recycle = round % 2 === 0;
    const g = new Game();
    for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'ل' + i, 't' + i);
    g.settings.recycle = recycle;
    ok(g, 'p0', { op: 'start' });
    const copies = n > 6 ? 4 : 3;
    let steps = 0;
    while (g.phase !== 'over' && steps++ < 3000) {
      // ثوابت: عدد الكروت، والريالات ما تنزل تحت الصفر
      const all = g.players.flatMap((p) => p.cards);
      const counted = g.deck.length + (recycle ? all.filter((c) => !c.out).length : all.length);
      if (g.phase !== 'pick' && g.phase !== 'swap') assert.strictEqual(counted, copies * 5, `عدد الكروت غلط في ${g.phase}`);
      assert.ok(g.players.every((p) => p.coins >= 0));
      const ph = g.phase;
      if (ph === 'showdown' || ph === 'between') { g.clearTimer(); g.onTimeout(); continue; }
      if (ph === 'duel') {
        const d = g.duel;
        if (d.step === 'insist') raw(g, d.claimant, { op: 'insist', yes: Math.random() < 0.6 });
        else raw(g, d.challenger, { op: 'recheck', reveal: Math.random() < 0.6 });
        continue;
      }
      if (ph === 'pick') { const p = g.players.find((x) => !g.picks[x.id]); ok(g, p.id, { op: 'pick', ch: pick(Object.keys(globalThis.Wajhain.CHARS)) }); continue; }
      if (ph === 'action') {
        const p = g.cur(); const others = g.players.filter((x) => x !== p && x.cards.some((c) => !c.out));
        let type = p.coins >= 10 ? 'stab' : pick(Object.keys(ACTIONS));
        if (p.coins < ACTIONS[type].cost) type = 'salary';
        let target;
        if (ACTIONS[type].target) { const pool = type === 'steal' ? others.filter((x) => x.coins > 0) : others; if (!pool.length) type = 'salary'; else target = pick(pool).id; }
        ok(g, p.id, { op: 'action', type, target }); continue;
      }
      if (ph === 'challenge' || ph === 'blockChallenge' || ph === 'block') {
        const waiting = g.react.eligible.filter((id) => !g.react.passed.includes(id));
        const who = pick(waiting); const r = Math.random();
        if (ph === 'block' && r < 0.4) ok(g, who, { op: 'block', ch: pick(ACTIONS[g.ctx.type].blockers) });
        else if (ph !== 'block' && r < 0.3) raw(g, who, { op: 'challenge' });
        else ok(g, who, { op: 'pass' });
        continue;
      }
      if (ph === 'lose') { const p = g.player(g.loss.pid); ok(g, p.id, { op: 'lose', index: pick(p.cards.map((c, i) => i).filter((i) => !p.cards[i].out)) }); continue; }
      if (ph === 'swap') { const idx = g.swap.options.map((_, i) => i).sort(() => Math.random() - 0.5); ok(g, g.swap.pid, { op: 'swap', keep: idx.slice(0, g.swap.keep) }); continue; }
      throw new Error('حالة غير متوقعة: ' + ph);
    }
    assert.strictEqual(g.phase, 'over', 'الجولة ما خلصت');
    assert.strictEqual(g.players.filter((p) => p.cards.some((c) => !c.out)).length, 1);
    assert.ok(g.winner);
    g.clearTimer();
  }
});

/* ---------- الصملة ---------- */
test('الصملة: المكذَّب ينسحب = حركته تبطل، ما يخسر كرت، ويدفع دينار', () => {
  const g = game(3); hand(g, 'p0', 'guard', 'guard'); g.player('p0').coins = 2; g.player('p1').coins = 2;
  raw(g, 'p0', { op: 'action', type: 'tax' }); raw(g, 'p1', { op: 'challenge' });
  assert.strictEqual(g.phase, 'duel'); assert.strictEqual(g.duel.step, 'insist');
  bad(g, 'p1', { op: 'insist', yes: true });
  ok(g, 'p0', { op: 'insist', yes: false });
  assert.strictEqual(live(g, 'p0'), 2); assert.strictEqual(g.player('p0').coins, 1); assert.strictEqual(g.player('p1').coins, 3);
});
test('الصملة: انسحب من الصدّ = الحركة تمشي', () => {
  const g = game(3); hand(g, 'p1', 'guard', 'guard'); g.player('p1').coins = 2; g.player('p0').coins = 0;
  raw(g, 'p0', { op: 'action', type: 'steal', target: 'p1' }); passAll(g, 'p1', 'p2');
  raw(g, 'p1', { op: 'block', ch: 'thief' }); raw(g, 'p0', { op: 'challenge' });
  ok(g, 'p1', { op: 'insist', yes: false });
  assert.strictEqual(g.player('p0').coins, 2); assert.strictEqual(g.player('p1').coins, 0); assert.strictEqual(live(g, 'p1'), 2);
});
test('الصملة: صمل والمكذّب تراجع = الحركة تمشي والمكذّب يدفع دينار', () => {
  const g = game(3); hand(g, 'p0', 'guard', 'guard'); g.player('p0').coins = 2; g.player('p1').coins = 2;
  raw(g, 'p0', { op: 'action', type: 'tax' }); raw(g, 'p1', { op: 'challenge' });
  raw(g, 'p0', { op: 'insist', yes: true });
  assert.strictEqual(g.duel.step, 'recheck');
  ok(g, 'p1', { op: 'recheck', reveal: false });
  assert.strictEqual(g.player('p0').coins, 2 + 1 + 3); assert.strictEqual(g.player('p1').coins, 1);
  assert.strictEqual(live(g, 'p0'), 2); assert.strictEqual(live(g, 'p1'), 2);
});
test('الصملة: صمل وهو كذّاب والمكذّب كشف = يخسر كرت', () => {
  const g = game(3); hand(g, 'p0', 'guard', 'guard');
  raw(g, 'p0', { op: 'action', type: 'tax' }); raw(g, 'p1', { op: 'challenge' });
  raw(g, 'p0', { op: 'insist', yes: true }); ok(g, 'p1', { op: 'recheck', reveal: true });
  assert.strictEqual(g.phase, 'lose'); assert.strictEqual(g.loss.pid, 'p0');
});

for (const [name, fn] of cases) {
  try { fn(); passed++; console.log('✅ ' + name); }
  catch (e) { console.log('❌ ' + name + '\n   ' + e.message); process.exitCode = 1; }
}
console.log(`\n${passed} من ${cases.length} نجحت`);
process.exit();
