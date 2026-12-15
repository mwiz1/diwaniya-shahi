/* اختبارات محرك حساب البلوت والدكّة: node tests/baloot-test.js */
const B = require('../games/baloot/score.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log('✗', name, '\n   got ', JSON.stringify(got), '\n   want', JSON.stringify(want)); }
}
// النقاط [المشتري، الخصم] والمشتري دايم فريق 0 في هذي الحالات
const pts = (h) => { const r = B.scoreHand(Object.assign({ buyer: 0 }, h)); return r.error ? r.error : r.points; };

// بند ١٦ من الملخص (بعد تعديل: المشتري الأقل يخسر)
eq('حكم ٧٧ مقابل ٨٥: المشتري خسر', pts({ mode: 'hokm', abnat: [77, 85] }), [0, 16]);
eq('حكم ٨٦ مقابل ٧٦', pts({ mode: 'hokm', abnat: [86, 76] }), [8, 8]);
eq('حكم ٧٦ مقابل ٨٦: المشتري خسر', pts({ mode: 'hokm', abnat: [76, 86] }), [0, 16]);
eq('صن ٦٧ مقابل ٦٣', pts({ mode: 'sun', abnat: [67, 63] }), [14, 12]);
eq('صن ٦٥ مقابل ٦٥ تعادل', pts({ mode: 'sun', abnat: [65, 65] }), [13, 13]);
eq('حكم ٦٢ + خمسين ضد ١٠٠', pts({ mode: 'hokm', abnat: [62, 100], projects: [['fifty'], []] }), [11, 10]);
eq('صن مدبّل والمشتري خسر', pts({ mode: 'sun', abnat: [50, 80], double: 2 }), [0, 52]);
eq('حكم ٧٠ ضد ٩٢ + كل المشاريع', pts({ mode: 'hokm', abnat: [70, 92], projects: [['sira'], ['fifty']] }), [0, 16 + 2 + 5]);

// التقريب
eq('حكم ٨٥ ← ٨', B.roundOpp('hokm', 85), 8);
eq('حكم ٨٦ ← ٩', B.roundOpp('hokm', 86), 9);
eq('حكم ٨١ ← ٨', B.roundOpp('hokm', 81), 8);
eq('صن ٦٣ ← ١٢', B.roundOpp('sun', 63), 12);
eq('صن ٦٧ ← ١٤', B.roundOpp('sun', 67), 14);
eq('صن ٦٥ ← ١٣', B.roundOpp('sun', 65), 13);
eq('صن ٤٥ ← ٩', B.roundOpp('sun', 45), 9);
// المجموع دايم ١٦ أو ٢٦ لما المشتري يفوز بدون مشاريع ولا دبل
let sumOk = true;
for (let a = 82; a <= 162; a++) { const r = pts({ mode: 'hokm', abnat: [a, null] }); if (r[0] + r[1] !== 16) sumOk = false; }
for (let a = 66; a <= 130; a++) { const r = pts({ mode: 'sun', abnat: [a, null] }); if (r[0] + r[1] !== 26) sumOk = false; }
eq('المجموع ثابت ١٦ / ٢٦', sumOk, true);

// يكفي تدخل أبناط فريق واحد
eq('أبناط الخصم بس', pts({ mode: 'hokm', abnat: [null, 76] }), [8, 8]);
eq('مجموع غلط', pts({ mode: 'hokm', abnat: [80, 80] }), 'مجموع الأبناط لازم ١٦٢');

// المشاريع
eq('الأقوى ياخذ والثاني لا', pts({ mode: 'hokm', abnat: [100, 62], projects: [['hundred'], ['fifty', 'sira']] }), [16 - 6 + 10, 6]);
eq('تساوي بدون تحديد', B.scoreHand({ mode: 'hokm', buyer: 0, abnat: [100, 62], projects: [['fifty'], ['fifty']] }).needTie, true);
eq('تساوي والخصم أقوى بالمقعد', pts({ mode: 'hokm', abnat: [120, 42], projects: [['fifty'], ['fifty']], projTie: 1 }), [12, 4 + 5]);
eq('مشروع الخصم يقلب المقارنة', pts({ mode: 'hokm', abnat: [100, 62], projects: [[], ['fifty', 'fifty']] }), [0, 26]);
eq('أربعمية بالحكم ممنوعة', pts({ mode: 'hokm', abnat: [100, 62], projects: [['four'], []] }), 'الأربعمية للصن بس');
eq('أربعمية بالصن ٤٠', pts({ mode: 'sun', abnat: [70, 60], projects: [['four'], []] }), [14 + 40, 12]);

// البلوت: دايم لصاحبه وما يتضاعف
eq('بلوت مع مشروع أقوى للخصم', pts({ mode: 'hokm', abnat: [100, 62], projects: [[], ['fifty']], baloot: 0 }), [10 + 2, 6 + 5]);
eq('بلوت والمشتري خسر', pts({ mode: 'hokm', abnat: [60, 102], baloot: 0 }), [2, 16]);
eq('بلوت ما يتضاعف', pts({ mode: 'hokm', abnat: [100, 62], baloot: 0, double: 2 }), [32 + 2, 0]);
eq('البلوت يدخل المقارنة', pts({ mode: 'hokm', abnat: [71, 91], baloot: 0, projects: [['sira'], []] }), [0 + 16 - 9 + 2 + 2, 9]);

// الدبل
eq('دبل والمشتري فاز ياخذ الكل', pts({ mode: 'hokm', abnat: [90, 72], double: 2 }), [32, 0]);
eq('ثري', pts({ mode: 'hokm', abnat: [60, 102], double: 3 }), [0, 48]);
eq('فور بمشاريع', pts({ mode: 'hokm', abnat: [60, 102], double: 4, projects: [[], ['sira']] }), [0, (16 + 2) * 4]);
const q = B.scoreHand({ mode: 'hokm', buyer: 0, abnat: [90, 72], double: 5 });
eq('قهوة', [q.qahwa, q.winner], [true, 0]);
eq('دبل صن مسموح', B.sunDoubleAllowed([120, 80], 0), true);
eq('دبل صن ممنوع', B.sunDoubleAllowed([90, 80], 0), false);

// كبوت وقيد
eq('كبوت حكم', pts({ mode: 'hokm', kaboot: 0 }), [25, 0]);
eq('كبوت صن مدبّل', pts({ mode: 'sun', kaboot: 1, double: 2 }), [0, 88]);
eq('قيد صحيح للخصم', pts({ mode: 'hokm', qaid: 1, projects: [['fifty'], []] }), [0, 16 + 5]);

// الصكّة
eq('ما خلصت', B.sakkaWinner([150, 120]), null);
eq('فاز', B.sakkaWinner([152, 120]), 0);
eq('الاثنين عدّوا والأكثر يفوز', B.sakkaWinner([160, 170]), 1);
eq('الاثنين عدّوا وتعادل', B.sakkaWinner([160, 160]), null);

// الدكّة
const st0 = { teams: [['a', 'b'], ['c', 'd']], bench: ['e', 'f', 'g'], streak: { team: null, n: 0 }, seatedAt: {}, sakkaNo: 0 };
let r = B.rotate(st0, 0);
eq('الخسران يطلع لآخر الدكّة', [r.st.teams, r.st.bench, r.ev.type], [[['a', 'b'], ['e', 'f']], ['g', 'c', 'd'], 'swap']);
r = B.rotate(r.st, 0);
eq('فوز ثاني', [r.st.teams[1], r.st.streak.n], [['g', 'c'], 2]);
r = B.rotate(r.st, 0);
eq('٣ ورا بعض: الفايز يطلع والخسران يبقى', [r.ev.type, r.st.teams, r.st.bench], ['tla3to', [['d', 'e'], ['g', 'c']], ['f', 'a', 'b']]);
eq('السلسلة تنصفّر', r.st.streak.n, 0);
// واحد في الدكّة
const st1 = { teams: [['a', 'b'], ['c', 'd']], bench: ['e'], streak: { team: null, n: 0 }, seatedAt: { a: 0, b: 0, c: 0, d: 2 }, sakkaNo: 3 };
r = B.rotate(st1, 0);
eq('واحد بالدكّة يدخل بدال الأقدم', [r.st.teams[1], r.st.bench], [['e', 'd'], ['c']]);
// ما فيه دكّة
r = B.rotate({ teams: [['a', 'b'], ['c', 'd']], bench: [], streak: { team: 0, n: 2 }, seatedAt: {}, sakkaNo: 2 }, 0);
eq('بدون دكّة نفس الفرق', [r.ev.type, r.st.teams], ['stay', [['a', 'b'], ['c', 'd']]]);

console.log(`\n${pass} نجحت، ${fail} فشلت`);
process.exit(fail ? 1 : 0);
