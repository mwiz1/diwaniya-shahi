/* صورتك في الديوانية: صور جاهزة مرسومة، أو صورة من جوالك (نصغّرها قبل ما ننقلها للشلة).
   الصورة تنحفظ في الجهاز وتمشي معك في كل الألعاب. */
(function (root) {
  'use strict';

  const KEY = 'diwaniya.face';
  const INK = '#1B1420';

  // وجه بسيط: عيون وشنب اختياري
  const face = (skin, o = {}) => `
    <ellipse cx="50" cy="50" rx="15" ry="18" fill="${skin}"/>
    <ellipse cx="44" cy="49" rx="1.9" ry="2.3" fill="${INK}"/><ellipse cx="56" cy="49" rx="1.9" ry="2.3" fill="${INK}"/>
    ${o.mustache ? `<path d="M42 59 Q50 55 58 59 Q50 61 42 59 Z" fill="${o.mustache}"/>` : ''}
    ${o.beard ? `<path d="M35 52 Q36 74 50 76 Q64 74 65 52 Q62 66 50 66 Q38 66 35 52 Z" fill="${o.beard}"/>` : ''}`;
  const thobe = (c) => `<path d="M12 100 Q14 74 50 70 Q86 74 88 100 Z" fill="${c}"/><path d="M46 70 L50 82 L54 70" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1.5"/>`;
  // غترة أو شماغ فوق الراس ونازلة على الكتوف
  // الغترة على مرحلتين: الطرف اللي ورا الوجه، وبعدين اللي فوق الجبهة
  const ghutraBack = (fill) => `<path d="M31 54 Q29 26 50 24 Q71 26 69 54 L77 84 Q63 74 50 74 Q37 74 23 84 Z" fill="${fill}"/>`;
  const ghutraTop = (fill) => `<path d="M33 46 Q32 25 50 24 Q68 25 67 46 Q60 37 50 37 Q40 37 33 46 Z" fill="${fill}"/><path d="M33 46 Q40 37 50 37 Q60 37 67 46" stroke="rgba(0,0,0,.12)" stroke-width="1.2" fill="none"/>`;
  const man = (fillG, skin, o) => `${ghutraBack(fillG)}${face(skin, o)}${ghutraTop(fillG)}`;
  const agal = `<path d="M33 31 Q50 23 67 31" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M34 35.5 Q50 28.5 66 35.5" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const checks = (id) => `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#fff"/><rect width="2.6" height="2.6" fill="#C2413A"/></pattern>`;

  const PRESETS = [
    { id: 'shmagh', label: 'شماغ', bg: '#9E2A2B', draw: (u) => `<defs>${checks('c' + u)}</defs>${thobe('#F3EEE4')}${man(`url(#c${u})`, '#C98E63', { mustache: INK })}${agal}` },
    { id: 'ghutra', label: 'غترة', bg: '#2F6B9A', draw: () => `${thobe('#F3EEE4')}${man('#FBFAF6', '#B07A52', { mustache: INK })}${agal}` },
    { id: 'shayeb', label: 'الشايب', bg: '#C9962B', draw: () => `${thobe('#5A3A2A')}<path d="M30 100 L40 72 L60 72 L70 100 Z" fill="#E8B04A" opacity=".9"/>${man('#FBFAF6', '#C38B62', { beard: '#F3F1EC', mustache: '#F3F1EC' })}${agal}` },
    { id: 'shayla', label: 'الشيلة', bg: '#6B4BA1', draw: () => `<path d="M12 100 Q14 72 50 68 Q86 72 88 100 Z" fill="${INK}"/>${face('#DDA77A')}<path d="M30 58 Q26 22 50 20 Q74 22 70 58 L74 84 Q62 70 66 52 Q64 34 50 33 Q36 34 34 52 Q38 70 26 84 Z" fill="${INK}"/><path d="M36 36 Q50 28 64 36" stroke="#E8B04A" stroke-width="1.6" fill="none"/>` },
    { id: 'mulatham', label: 'الملثّم', bg: '#3F7D5C', draw: () => `${thobe('#2A2A30')}<path d="M30 56 Q28 24 50 22 Q72 24 70 56 L74 82 Q50 72 26 82 Z" fill="#33302E"/><ellipse cx="50" cy="50" rx="15" ry="18" fill="#3D3936"/><rect x="38" y="45" width="24" height="9" rx="4" fill="#C98E63"/><ellipse cx="44" cy="49.5" rx="1.9" ry="2.2" fill="${INK}"/><ellipse cx="56" cy="49.5" rx="1.9" ry="2.2" fill="${INK}"/>` },
    { id: 'taqiya', label: 'الطاقية', bg: '#5DB386', draw: () => `${thobe('#F3EEE4')}${face('#D59A6E')}<path d="M35 44 Q35 28 50 27 Q65 28 65 44 Z" fill="#FBFAF6"/><path d="M36 41 H64" stroke="#d9d2c4" stroke-width="1.4"/>` },
    { id: 'falcon', label: 'الصقر', bg: '#B5D3E6', draw: () => `<path d="M24 100 Q20 62 46 46 Q60 38 70 44 Q60 50 62 62 Q66 80 78 100 Z" fill="#7A5A3E"/><path d="M40 44 Q44 22 62 24 Q76 26 74 40 Q70 52 58 52 Q46 52 40 44 Z" fill="#8B6A4A"/><path d="M42 40 Q46 26 60 26 Q70 28 70 36 Q60 32 52 36 Q46 38 42 40 Z" fill="#9E2A2B"/><path d="M66 37 Q78 38 76 48 Q73 44 68 44 Z" fill="#E8B04A"/><circle cx="60" cy="38" r="2.2" fill="${INK}"/><path d="M34 68 Q42 76 52 72 M32 80 Q42 88 54 82" stroke="#5a3f2a" stroke-width="2" fill="none"/>` },
    { id: 'camel', label: 'الذلول', bg: '#E8B04A', draw: () => `<path d="M30 100 Q32 72 40 60 Q44 44 42 34 Q44 24 56 24 Q68 24 72 30 Q78 30 78 36 Q74 42 66 40 Q58 40 58 48 Q58 64 64 74 Q70 86 70 100 Z" fill="#9C6A3A"/><circle cx="63" cy="31" r="2" fill="${INK}"/><path d="M48 28 Q50 20 56 22" stroke="#7a5230" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M40 60 Q52 64 60 56" stroke="#C2413A" stroke-width="3" fill="none"/><path d="M42 66 L40 74 M48 67 L48 75 M54 65 L56 73" stroke="#F3E6CF" stroke-width="2"/>` },
    { id: 'dallah', label: 'الدلّة', bg: '#2B0E10', draw: () => `<path d="M38 86 Q36 66 42 58 Q38 50 44 44 L56 44 Q62 50 58 58 Q64 66 62 86 Z" fill="#E8B04A"/><path d="M44 44 Q50 30 56 44" fill="#C9962B"/><circle cx="50" cy="30" r="3.4" fill="#E8B04A"/><path d="M42 62 Q26 56 20 40 Q28 46 38 52" fill="#E8B04A"/><path d="M60 52 Q72 52 72 64 Q72 74 62 76" stroke="#C9962B" stroke-width="3.5" fill="none"/><path d="M40 70 H60" stroke="#9c6a16" stroke-width="2"/><ellipse cx="50" cy="88" rx="16" ry="3" fill="#9c6a16"/><path d="M48 22 Q44 14 50 8 M54 22 Q58 14 53 6" stroke="#F3E6CF" stroke-width="2" fill="none" opacity=".6"/>` },
    { id: 'palm', label: 'النخلة', bg: '#1E3A57', draw: () => `<circle cx="70" cy="28" r="8" fill="#F5E7B8"/><path d="M48 100 Q50 72 52 46" stroke="#7a5230" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M52 46 Q34 34 18 44 Q34 38 52 48 Z M52 46 Q70 32 86 42 Q70 38 52 48 Z M52 46 Q40 26 28 24 Q42 30 52 46 Z M52 46 Q64 24 78 22 Q64 30 52 46 Z M52 46 Q50 28 54 18 Q56 30 52 46 Z" fill="#5DB386"/><circle cx="48" cy="52" r="3" fill="#E89B2A"/><circle cx="55" cy="53" r="3" fill="#E89B2A"/><path d="M0 92 Q50 80 100 94 V100 H0 Z" fill="#C2641B"/>` },
  ];
  const BY_ID = Object.fromEntries(PRESETS.map((p) => [p.id, p]));
  let uid = 0;

  function presetSvg(id) {
    const p = BY_ID[id] || PRESETS[0];
    return `<svg viewBox="0 0 100 100" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="${p.bg}"/>${p.draw(++uid)}</svg>`;
  }

  // الصورة نقبلها بس إذا جاهزة من عندنا أو صورة JPEG صغيرة
  function clean(f) {
    if (typeof f !== 'string') return null;
    if (f.startsWith('p:') && BY_ID[f.slice(2)]) return f;
    if (/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(f) && f.length < 24000) return f;
    return null;
  }

  // اللي يتحط داخل الدائرة: صورة، أو رسمة، أو أول حرف من الاسم
  function inner(f, name) {
    f = clean(f);
    if (f && f.startsWith('data:')) return `<img src="${f}" alt="" draggable="false">`;
    if (f) return presetSvg(f.slice(2));
    const ch = String(name || '؟').replace(/🤖\s*/u, '').trim().charAt(0) || '؟';
    return `<span class="face-letter">${ch.replace(/[<>&"]/g, '')}</span>`;
  }
  function el(f, name, cls = '') {
    const d = document.createElement('span');
    d.className = 'pface ' + cls;
    d.innerHTML = inner(f, name);
    return d;
  }

  const get = () => { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (_) { return null; } };
  const set = (f) => { try { localStorage.setItem(KEY, JSON.stringify(clean(f))); } catch (_) {} };
  const randomPreset = () => 'p:' + PRESETS[Math.floor(Math.random() * PRESETS.length)].id;

  // نصغّر صورة الجوال لمربع ٩٦ بكسل، عشان تنتقل للشلة بسرعة
  function fromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) return reject(new Error('اختر صورة'));
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const S = 96;
        const c = document.createElement('canvas');
        c.width = S; c.height = S;
        const k = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, S, S);
        URL.revokeObjectURL(url);
        let q = 0.8;
        let out = c.toDataURL('image/jpeg', q);
        while (out.length > 20000 && q > 0.3) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ما قدرنا نقرأ الصورة')); };
      img.src = url;
    });
  }

  // شبكة الاختيار: صورة من الجوال + الصور الجاهزة
  function picker(container, onPick) {
    const cur = get();
    const tiles = PRESETS.map((p) => `<button type="button" class="face-opt${cur === 'p:' + p.id ? ' on' : ''}" data-face="p:${p.id}" aria-label="${p.label}">${presetSvg(p.id)}<small>${p.label}</small></button>`).join('');
    container.innerHTML = `<div class="face-grid">
      <label class="face-opt face-upload${cur && cur.startsWith('data:') ? ' on' : ''}">
        ${cur && cur.startsWith('data:') ? `<img src="${cur}" alt="">` : '<span class="face-plus">＋</span>'}
        <small>صورتك</small>
        <input type="file" accept="image/*" hidden>
      </label>${tiles}</div>
      <p class="face-msg" role="status"></p>`;
    const msg = container.querySelector('.face-msg');
    container.querySelectorAll('[data-face]').forEach((b) => b.addEventListener('click', () => { set(b.dataset.face); picker(container, onPick); onPick && onPick(get()); }));
    container.querySelector('input[type=file]').addEventListener('change', async (e) => {
      try {
        const f = await fromFile(e.target.files[0]);
        set(f);
        picker(container, onPick);
        onPick && onPick(get());
      } catch (err) { msg.textContent = err.message; }
    });
  }

  root.Faces = { PRESETS, get, set, clean, inner, el, picker, randomPreset, presetSvg };
})(window);
