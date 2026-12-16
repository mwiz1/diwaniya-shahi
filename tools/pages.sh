#!/bin/bash
# يعيد بناء صفحات كل الألعاب اللي على الإطار المشترك
cd "$(dirname "$0")/.."
node tools/page.js sinjim "سين جيم" questions.js game.js ui.js
node tools/page.js shayeb "الشايب" game.js ui.js
node tools/page.js kadhab "كذّاب" game.js ui.js
node tools/page.js dakheel "مين الدخيل؟" ../../assets/words.js game.js ui.js
node tools/page.js rasm "ارسم وخمّن" ../../assets/words.js game.js ui.js
node tools/page.js mafia "المافيا" game.js ui.js
node tools/page.js mawja "على الموجة" game.js ui.js
node tools/page.js kalima "كلمة وحدة" ../../assets/words.js game.js ui.js
node tools/page.js jamaa "مع الجماعة" game.js ui.js
node tools/page.js qaddir "قدّرها" game.js ui.js
node tools/page.js silsal "السلسال" game.js ui.js
true
