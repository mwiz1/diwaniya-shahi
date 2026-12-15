/* اختبارات اللعب الكامل للبلوت: node tests/baloot-play-test.js */
const Core = require('../games/baloot/score.js');
globalThis.BalootCore = Core;
const P = require('../games/baloot/cards.js');

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log('✗', name, '\n   got ', JSON.stringify(got), '\n   want', JSON.stringify(want)); }
}

// الأكلة
eq('صن: الأكبر من اللون', P.trickWinner([{ seat: 0, card: 'HK' }, { seat: 1, card: 'HA' }, { seat: 2, card: 'SA' }, { seat: 3, card: 'HT' }], null), 1);
eq('حكم: الولد يغلب', P.trickWinner([{ seat: 0, card: 'HA' }, { seat: 1, card: 'S7' }, { seat: 2, card: 'SJ' }, { seat: 3, card: 'S9' }], 'S'), 2);
eq('حكم: التسعة فوق الإكة', P.trickWinner([{ seat: 0, card: 'SA' }, { seat: 1, card: 'S9' }, { seat: 2, card: 'ST' }, { seat: 3, card: 'S8' }], 'S'), 1);
eq('أبناط الحكم', P.points('SJ', 'S') + P.points('S9', 'S') + P.points('HJ', 'S'), 36);

// المشاريع
const lab = (h, m) => P.detectProjects(h, m).map((p) => p.id).sort();
eq('سرا', lab(['H7', 'H8', 'H9', 'SA', 'DK', 'C7', 'C9', 'DQ'], 'sun'), ['sira']);
eq('خمسين', lab(['HT', 'HJ', 'HQ', 'HK', 'SA', 'D7', 'C9', 'DQ'], 'sun'), ['fifty']);
eq('مية تسلسل', lab(['H9', 'HT', 'HJ', 'HQ', 'HK', 'SA', 'D7', 'C9'], 'sun'), ['hundred']);
eq('أربعمية في الصن', lab(['HA', 'SA', 'DA', 'CA', 'H7', 'S9', 'D8', 'CJ'], 'sun'), ['four']);
eq('الإكك في الحكم مية', lab(['HA', 'SA', 'DA', 'CA', 'H7', 'S9', 'D8', 'CJ'], 'hokm'), ['hundred']);
eq('أربع تسعات ولا شي', lab(['H9', 'S9', 'D9', 'C9', 'H7', 'SJ', 'D8', 'CK'], 'sun'), []);
eq('مية + سرا', lab(['HK', 'SK', 'DK', 'CK', 'H7', 'H8', 'H9', 'CA'], 'sun'), ['hundred', 'sira']);

// الغلطات
eq('قاطع', P.violationOf(['H7', 'S8'], 'S8', [{ seat: 0, card: 'HA' }], 'D', false), 'qate3');
eq('ما دقّ بحكم', P.violationOf(['D7', 'S8'], 'S8', [{ seat: 0, card: 'HA' }], 'D', false), 'daqq');
eq('ما كبّر بحكم', P.violationOf(['DJ', 'D7'], 'D7', [{ seat: 0, card: 'D9' }], 'D', false), 'kabbar');
eq('كبّر صح', P.violationOf(['DJ', 'D7'], 'DJ', [{ seat: 0, card: 'D9' }], 'D', false), null);
eq('ما يقدر يكبّر', P.violationOf(['D8', 'D7'], 'D7', [{ seat: 0, card: 'D9' }], 'D', false), null);
eq('مقفول وبدأ بالحكم', P.violationOf(['DJ', 'H7'], 'DJ', [], 'D', true), 'locked');
eq('مقفول وما عنده غير حكم', P.violationOf(['DJ', 'D7'], 'DJ', [], 'D', true), null);
eq('صن: بس القطع', P.violationOf(['D7', 'S8'], 'S8', [{ seat: 0, card: 'HA' }], null, false), null);
eq('إكة صح', P.akaValid('HT', ['HA']), true);
eq('إكة غلط', P.akaValid('HT', []), false);

// لعبات كاملة بالبوتات: الورق ما يضيع، المجموع صح، والبوت النظيف ما يغلط
let games = 0, bad = 0, violClean = 0, redeals = 0, qaids = 0;
const outcomes = {};
for (let g = 0; g < 3000; g++) {
  let h = new P.Hand({ dealer: g % 4, scores: [g % 160, (g * 7) % 160] });
  let guard = 0;
  while (h.phase === 'bid1' || h.phase === 'bid2') {
    const b = P.botBid(h, h.turn);
    const err = h.bid(h.turn, b.bid, b.suit);
    if (err) { bad++; console.log('bid err', err, b); break; }
    if (++guard > 20) { bad++; break; }
  }
  if (h.phase === 'redeal') { redeals++; continue; }
  if (h.hands.some((x) => x.length !== 8)) { bad++; console.log('hand size', h.hands.map((x) => x.length)); }
  const all = new Set(h.hands.flat());
  if (all.size !== 32) { bad++; console.log('cards lost'); }
  guard = 0;
  while (h.phase === 'double') {
    const s = h.dbl.team === 0 ? 0 : 1;
    h.double(s, P.botDouble(h, s));
    if (++guard > 10) { bad++; break; }
  }
  const sloppy = g % 2 === 0;
  guard = 0;
  while (h.phase === 'play' || h.phase === 'trickEnd') {
    if (h.phase === 'trickEnd') { h.collect(); continue; }
    if (sloppy && h.tricks.length >= 1) {
      const q = P.botQaid(h, h.turn);
      if (q) { h.callQaid(h.turn, q); qaids++; break; }
    }
    const m = P.botPlay(h, h.turn, sloppy);
    const err = h.play(h.turn, m.card, m);
    if (err) { bad++; console.log('play err', err); break; }
    if (++guard > 40) { bad++; break; }
  }
  if (h.phase !== 'done') { bad++; console.log('not done', h.phase); continue; }
  games++;
  if (!sloppy && h.viol.length) violClean++;
  const r = h.result;
  if (r.error) { bad++; console.log('score err', r.error, JSON.stringify(r.h)); continue; }
  outcomes[r.outcome] = (outcomes[r.outcome] || 0) + 1;
  if (!h.qaid) {
    const M = Core.MODES[h.mode];
    if (h.taken[0] + h.taken[1] !== M.total) { bad++; console.log('abnat sum', h.taken, h.mode); }
  }
}
eq('٣٠٠٠ لعبة بالبوتات بدون أخطاء', bad, 0);
eq('البوت النظيف ما يغلط ولا مرة', violClean, 0);
console.log('   لعبات:', games, '· إعادة توزيع:', redeals, '· قيود:', qaids, '· النتائج:', JSON.stringify(outcomes));

// شراء: أشكل يعطي المكشوفة للخوي
{
  const h = new P.Hand({ dealer: 0, scores: [0, 0] });
  const fu = h.faceUp;
  h.bid(1, 'pass'); h.bid(2, 'pass');
  eq('أشكل مسموح للي يسار الموزع', h.bidOptions(3).includes('ashkal'), true);
  h.bid(3, 'ashkal');
  eq('أشكل: صن والمكشوفة عند الخوي', [h.mode, h.hands[1].includes(fu), h.receiver], ['sun', true, 1]);
}
{
  const h = new P.Hand({ dealer: 0, scores: [0, 0] });
  eq('الأول ما يقدر يقول أشكل', h.bidOptions(1).includes('ashkal'), false);
  h.bid(1, 'hokm');
  eq('بعد الحكم: صن أو بس', h.bidOptions(2), ['sun', 'pass']);
  h.bid(2, 'sun');
  eq('الصن يغلب الحكم', [h.mode, h.buyer], ['sun', 2]);
}
{
  const h = new P.Hand({ dealer: 0, scores: [0, 0] });
  for (let i = 0; i < 4; i++) h.bid(h.turn, 'pass');
  eq('الجولة الثانية', h.phase, 'bid2');
  const err = h.bid(h.turn, 'thani', P.suit(h.faceUp));
  eq('ثاني بنفس اللون ممنوع', !!err, true);
  for (let i = 0; i < 4; i++) h.bid(h.turn, 'pass');
  eq('الكل بس: إعادة توزيع', h.phase, 'redeal');
}
{
  // دبل الصن ممنوع إذا ما تحقق الشرط
  const h = new P.Hand({ dealer: 0, scores: [50, 50] });
  h.bid(1, 'sun');
  eq('صن بدون دبل يبدأ على طول', h.phase, 'play');
  const h2 = new P.Hand({ dealer: 0, scores: [120, 80] });
  h2.bid(1, 'pass'); h2.bid(2, 'sun');
  eq('صن: المشتري فوق ١٠٠ والخصم تحت: فيه دبل', h2.phase, 'double');
}

console.log(`\n${pass} نجحت، ${fail} فشلت`);
process.exit(fail ? 1 : 0);
