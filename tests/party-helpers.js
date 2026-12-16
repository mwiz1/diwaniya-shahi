// أدوات اختبار مشتركة: ساعة وهمية ولعب البوتات لين تخلص اللعبة
let NOW = 1e12;
function fakeClock(g) { g.now = () => NOW; }
function advance(ms) { NOW += ms; }
function assert(c, m) { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); }
// يشغّل اللعبة بالبوتات والوقت لين تخلص
function autoplay(g, maxSteps = 20000) {
  let steps = 0;
  while (g.phase !== 'over' && g.phase !== 'lobby' && steps++ < maxSteps) {
    let moved = false;
    for (const p of g.players) {
      if (p.waiting) continue;
      const m = g.botMove(p.id);
      if (m) { delete m.delay; const err = g.apply(p.id, m); if (!err) moved = true; }
    }
    if (!moved) { advance(1000); g.tick(); }
  }
  return steps;
}
module.exports = { fakeClock, advance, assert, autoplay };
