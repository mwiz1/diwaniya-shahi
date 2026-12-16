const { Mafia } = require('../games/mafia/game.js');
const { fakeClock, advance, assert, autoplay } = require('./party-helpers.js');
const wins = { town: 0, mafia: 0 }; let ended = 0;
for (let n = 5; n <= 12; n++) for (let t = 0; t < 25; t++) {
  const g = new Mafia(() => {}); fakeClock(g);
  for (let i = 0; i < n; i++) g.addPlayer('p' + i, 'ل' + i, 't' + i, true);
  g.apply('p0', { op: 'start' });
  autoplay(g, 30000);
  if (g.phase === 'over') { ended++; wins[g.winner]++; }
}
assert(ended === 200, `كل الألعاب تخلص (${ended}) — الأهالي ${wins.town} والمافيا ${wins.mafia}`);
const g = new Mafia(() => {}); fakeClock(g);
for (let i = 0; i < 6; i++) g.addPlayer('p' + i, 'ل' + i, 't' + i);
g.apply('p0', { op: 'start' });
const maf = g.order.find((x) => g.role[x] === 'mafia');
const doc = g.order.find((x) => g.role[x] === 'doctor');
const det = g.order.find((x) => g.role[x] === 'detective');
const cit = g.order.find((x) => g.role[x] === 'citizen');
assert(Object.keys(g.view(cit).roles).length === 1, 'المواطن يشوف دوره بس');
for (const id of g.order) g.apply(id, { op: 'ready' });
assert(g.phase === 'night', 'الليل يبدأ لما الكل جاهز');
assert(g.apply(maf, { op: 'night', target: maf }) !== null, 'المافيا ما يقتل نفسه');
g.apply(maf, { op: 'night', target: cit });
g.apply(doc, { op: 'night', target: cit });
g.apply(det, { op: 'night', target: maf });
assert(g.phase === 'dawn' && g.alive[cit] && g.dawnNews.saved, 'الطبيب أنقذه');
assert(g.view(det).checks[maf] === 'mafia', 'المحقق عرف المافيا');
assert(!g.view(cit).checks, 'غير المحقق ما يشوف النتيجة');
advance(8000); g.tick();
assert(g.phase === 'day', 'النهار');
for (const id of g.living()) g.apply(id, { op: 'vote', target: id === maf ? cit : maf });
assert(g.phase === 'verdict' && !g.alive[maf], 'طلّعوا المافيا');
advance(8000); g.tick();
assert(g.phase === 'over' && g.winner === 'town', 'الأهالي فازوا');
