/* ورق اللعب المشترك (الكوتشينة) بطابع نجدي: الشايب والبنت والولد مرسومين، والظهر سدو.
   منطق الورق (بدون واجهة) يشتغل في node للاختبار. */
(function (root) {
  'use strict';
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const SUITS = ['S', 'H', 'D', 'C'];
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANK_AR = { A: 'الإكّة', J: 'الولد', Q: 'البنت', K: 'الشايب', 2: 'الاثنين', 3: 'الثلاثة', 4: 'الأربعة', 5: 'الخمسة', 6: 'الستة', 7: 'السبعة', 8: 'الثمانية', 9: 'التسعة', 10: 'العشرة' };
  const RANK_PL = { A: 'إكك', J: 'أولاد', Q: 'بنات', K: 'شيبان', 2: 'اثنينات', 3: 'ثلاثات', 4: 'أربعات', 5: 'خمسات', 6: 'ستات', 7: 'سبعات', 8: 'ثمانيات', 9: 'تسعات', 10: 'عشرات' };
  const deck = () => { const d = []; for (const s of SUITS) for (const r of RANKS) d.push(r + s); return d; };
  const rank = (c) => c.slice(0, -1);
  const suit = (c) => c.slice(-1);

  const logic = { RANKS, SUITS, SYM, RANK_AR, RANK_PL, deck, rank, suit };

  // ---------- الرسم (في المتصفح بس) ----------
  const FACE_ART = { K: 'shayeb', Q: 'shayla', J: 'shmagh' };
  function el(card, opts = {}) {
    const d = document.createElement(opts.tag || 'div');
    d.className = 'pc' + (opts.cls ? ' ' + opts.cls : '');
    if (!card || !/^(A|[2-9]|10|J|Q|K)[SHDC]$/.test(card)) { d.classList.add('back'); d.innerHTML = '<i class="pc-back"></i>'; return d; }
    const r = rank(card), s = suit(card);
    d.classList.add(s === 'H' || s === 'D' ? 'red' : 'black');
    d.dataset.card = card;
    d.setAttribute('aria-label', `${RANK_AR[r]} ${({ S: 'سبيت', H: 'هاس', D: 'ديمن', C: 'شريا' })[s]}`);
    const corner = `<span class="pc-c"><b>${r}</b><i>${SYM[s]}</i></span>`;
    let mid;
    if (FACE_ART[r] && root.Faces) mid = `<span class="pc-art">${root.Faces.presetSvg(FACE_ART[r])}</span>`;
    else if (r === 'A') mid = `<span class="pc-ace">${SYM[s]}</span>`;
    else mid = `<span class="pc-mid">${SYM[s]}</span>`;
    d.innerHTML = corner + mid + corner.replace('pc-c', 'pc-c pc-c2');
    return d;
  }

  const api = Object.assign({}, logic, { el });
  root.PartyCards = api;
  if (typeof module !== 'undefined') module.exports = logic;
})(typeof window !== 'undefined' ? window : globalThis);
