/* الدجل — رسومات الكروت (زمن القوافل).
   كل كرت لوحة: سماء ولون خاص فيه، وشخصية مرسومة ظل على الأفق، ونقشة نجدية على الإطار.
   كلها SVG بالكود: خفيفة على الجوال وتنرسم بأي مقاس. */
(function (root) {
  'use strict';

  const INK = '#1B1420';
  const GOLD = '#E8B04A';
  const PAPER = '#EEDDB8';
  let uid = 0;

  // نافذة القوس اللي فيها المشهد
  const ARCH = 'M18 198 V94 Q18 22 100 16 Q182 22 182 94 V198 Z';

  const stars = (list, op = 0.85) => list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFF4D6" opacity="${op}"/>`).join('');

  const SCENES = {
    // شيخ القبيلة: غروب ذهبي، وبيت الشعر وراه، وبشته بزري ذهب
    sheikh: (u) => ({
      sky: [['0', '#5A2F55'], ['0.55', '#E0874A'], ['1', '#F7CD78']],
      body: `
        <circle cx="92" cy="112" r="46" fill="#FFE6A8" opacity="0.95"/>
        <path d="M18 160 Q60 142 100 152 T182 146 V198 H18 Z" fill="#B8643A"/>
        <path d="M120 172 L128 142 L152 134 L176 142 L182 152 V176 Z" fill="#2A1A1E"/>
        <path d="M152 134 V172 M138 139 V172 M166 139 V172" stroke="#5a3a30" stroke-width="1.2"/>
        <path d="M18 178 Q100 166 182 180 V198 H18 Z" fill="#6E3320"/>
        <g fill="${INK}">
          <path d="M80 94 Q80 72 92 71 Q104 72 104 94 L108 112 L76 112 Z"/>
          <path d="M84 84 Q92 104 100 84 L100 95 Q92 104 84 95 Z"/>
          <path d="M58 116 Q66 106 80 104 L104 104 Q118 106 126 116 L136 186 Q92 192 48 186 Z"/>
          <path d="M126 96 Q131 86 138 92 L144 186 L140 186 L135 95 Q131 93 129 98 Z"/>
          <path d="M120 116 L134 128 L131 133 L118 124 Z"/>
        </g>
        <path d="M80 77 Q92 73 104 77" stroke="#000" stroke-width="4.5" fill="none"/>
        <path d="M80 82 Q92 78 104 82" stroke="#000" stroke-width="2" fill="none"/>
        <path d="M86 106 L78 186 M98 106 L106 186" stroke="${GOLD}" stroke-width="2.6" fill="none"/>
        <path d="M58 116 Q66 106 80 104 M104 104 Q118 106 126 116" stroke="${GOLD}" stroke-width="1.6" fill="none" opacity="0.8"/>
        <g fill="${GOLD}" stroke="#8a5a14" stroke-width="0.8">
          <ellipse cx="146" cy="188" rx="9" ry="3.2"/><ellipse cx="146" cy="184" rx="9" ry="3.2"/><ellipse cx="146" cy="180" rx="9" ry="3.2"/>
          <ellipse cx="160" cy="189" rx="8" ry="3"/>
        </g>`,
    }),

    // الصعلوك: ليل أخضر وهلال، ملثّم على صخرة وخنجره يلمع
    thief: (u) => ({
      sky: [['0', '#04110F'], ['0.6', '#123A30'], ['1', '#2E6150']],
      body: `
        ${stars([[40, 50, 1.4], [62, 34, 1], [92, 46, 1.2], [118, 30, 0.9], [170, 92, 1.1], [30, 96, 0.9], [76, 70, 0.8]])}
        <mask id="m${u}"><rect width="200" height="200" fill="#fff"/><circle cx="148" cy="52" r="15" fill="#000"/></mask>
        <circle cx="141" cy="58" r="17" fill="#F5E7B8" mask="url(#m${u})"/>
        <path d="M110 198 V168 Q150 150 182 160 V198 Z" fill="#0E2E26"/>
        <path d="M18 198 V176 L40 164 L64 170 L84 160 L108 168 L114 198 Z" fill="#0A2620"/>
        <g fill="${INK}">
          <circle cx="76" cy="110" r="11.5"/>
          <path d="M84 104 Q104 98 114 116 Q100 109 86 117 Z"/>
          <path d="M64 120 Q76 115 90 122 L100 146 L86 152 L92 166 L60 166 L56 146 Z"/>
          <path d="M86 126 L114 131 L113 137 L84 134 Z"/>
        </g>
        <rect x="66" y="107" width="13" height="2.8" rx="1.4" fill="${GOLD}"/>
        <path d="M114 128 Q132 126 142 114 Q138 132 116 138 Z" fill="#DCE3E6"/>
        <rect x="109" y="128" width="6" height="10" rx="1.5" fill="${GOLD}"/>
        <g fill="${GOLD}"><circle cx="54" cy="174" r="3"/><circle cx="62" cy="180" r="2.6"/><circle cx="48" cy="182" r="2.4"/></g>
        <circle cx="58" cy="156" r="7" fill="#3a2a1a" stroke="${GOLD}" stroke-width="1"/>`,
    }),

    // الرامي: شمس حمرا كبيرة، وهو على راس الطعس شادّ قوسه
    sniper: (u) => ({
      sky: [['0', '#3A0D12'], ['0.5', '#C2412F'], ['1', '#F7A055']],
      body: `
        <circle cx="100" cy="122" r="60" fill="#FFB36B" opacity="0.9"/>
        <circle cx="100" cy="122" r="44" fill="#FFD49A"/>
        <path d="M18 112 L182 112" stroke="#FFE7C2" stroke-width="0.8" opacity="0.5"/>
        <path d="M18 172 Q100 128 182 168 V198 H18 Z" fill="#2A0D10"/>
        <g fill="${INK}">
          <circle cx="90" cy="80" r="9"/>
          <path d="M84 76 Q70 73 64 85 Q76 80 84 85 Z"/>
          <path d="M84 88 L98 88 L103 122 L82 122 Z"/>
          <path d="M84 119 L72 150 L79 151 L91 126 L99 151 L106 150 L99 119 Z"/>
          <path d="M86 94 L74 99 L76 104 L89 100 Z"/>
          <path d="M95 92 L124 89 L124 95 L97 98 Z"/>
          <path d="M139 92 L152 90 L140 96 Z"/>
        </g>
        <path d="M124 58 Q144 92 124 128" stroke="${INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
        <path d="M124 58 L75 101 L124 128" stroke="${INK}" stroke-width="1" fill="none"/>
        <path d="M75 101 L148 91" stroke="${INK}" stroke-width="1.8"/>`,
    }),

    // العرّاف: سما بنفسجية بنجوم، عين في السما، ونار ودخان يلتف
    joker: (u) => ({
      sky: [['0', '#0E0820'], ['0.55', '#3A2266'], ['1', '#6E4FA6']],
      body: `
        ${stars([[30, 60, 1.2], [52, 38, 0.9], [150, 40, 1.3], [170, 70, 0.9], [36, 120, 0.8], [166, 120, 1], [120, 28, 0.8], [76, 30, 1]])}
        <path d="M58 62 Q100 34 142 62 Q100 90 58 62 Z" fill="none" stroke="${GOLD}" stroke-width="1.6" opacity="0.7"/>
        <circle cx="100" cy="62" r="9.5" fill="${GOLD}" opacity="0.6"/>
        <circle cx="100" cy="62" r="4" fill="#0E0820"/>
        <radialGradient id="f${u}"><stop offset="0" stop-color="#FFB04A" stop-opacity="0.75"/><stop offset="1" stop-color="#FFB04A" stop-opacity="0"/></radialGradient>
        <circle cx="100" cy="168" r="58" fill="url(#f${u})"/>
        <path d="M18 182 Q100 172 182 182 V198 H18 Z" fill="#1A0F2E"/>
        <g fill="${INK}">
          <path d="M60 182 Q62 136 100 130 Q138 136 140 182 Z"/>
          <path d="M76 140 Q72 92 100 86 Q128 92 124 140 Z"/>
          <ellipse cx="74" cy="152" rx="9" ry="5" transform="rotate(-20 74 152)"/>
          <ellipse cx="126" cy="152" rx="9" ry="5" transform="rotate(20 126 152)"/>
        </g>
        <ellipse cx="100" cy="112" rx="11" ry="14" fill="#000"/>
        <circle cx="95.5" cy="110" r="1.8" fill="${GOLD}"/><circle cx="104.5" cy="110" r="1.8" fill="${GOLD}"/>
        <path d="M100 150 C80 132 120 116 100 98 S82 74 104 58" stroke="#D6C6F0" stroke-width="3" fill="none" opacity="0.45" stroke-linecap="round"/>
        <path d="M86 188 Q84 172 92 166 Q92 174 98 170 Q96 158 104 150 Q106 164 112 166 Q118 172 114 188 Z" fill="#F59A4B"/>
        <path d="M94 188 Q94 178 100 172 Q103 180 107 178 Q109 184 106 188 Z" fill="#FFE08A"/>`,
    }),

    // الفارس: فجر أزرق، واقف بدرعه المنقوش ورمحه بالراية
    guard: (u) => ({
      sky: [['0', '#0C1C30'], ['0.55', '#2F6B9A'], ['1', '#B5D3E6']],
      body: `
        ${stars([[44, 44, 1.6], [152, 36, 1], [130, 60, 0.7]], 0.9)}
        <path d="M18 150 L50 128 L74 142 L104 120 L136 140 L160 126 L182 138 V198 H18 Z" fill="#1E3A57"/>
        <path d="M18 182 Q100 172 182 182 V198 H18 Z" fill="#0E1C2B"/>
        <path d="M141 30 V188" stroke="${INK}" stroke-width="3.2"/>
        <path d="M141 18 L147 34 L135 34 Z" fill="#DCE3E6"/>
        <path d="M142 38 L166 44 L142 51 Z" fill="#C2413A"/>
        <g fill="${INK}">
          <circle cx="100" cy="76" r="11"/>
          <path d="M100 56 L104 67 L96 67 Z"/>
          <path d="M87 78 Q100 98 113 78 L115 93 L85 93 Z"/>
          <path d="M80 92 L120 92 L127 150 L73 150 Z"/>
          <path d="M80 148 L95 148 L93 186 L80 186 Z"/>
          <path d="M106 148 L121 148 L121 186 L108 186 Z"/>
          <path d="M118 96 L141 110 L141 117 L116 104 Z"/>
        </g>
        <circle cx="78" cy="124" r="30" fill="#2F6B9A" stroke="${INK}" stroke-width="3"/>
        <circle cx="78" cy="124" r="22" fill="none" stroke="${GOLD}" stroke-width="1.8"/>
        <path d="M78 104 L83 118 L98 118 L86 127 L90 141 L78 132 L66 141 L70 127 L58 118 L73 118 Z" fill="${GOLD}" opacity="0.9"/>
        <circle cx="78" cy="124" r="4.5" fill="${INK}"/>`,
    }),
  };

  // نقشة مثلثات نجدية صغيرة
  const tri = (y, color) => {
    let d = '';
    for (let x = 22; x < 178; x += 12) d += `M${x} ${y + 6} L${x + 6} ${y} L${x + 12} ${y + 6} Z `;
    return `<path d="${d}" fill="${color}" opacity="0.55"/>`;
  };

  function card(ch, def, opts = {}) {
    const u = ++uid;
    const s = SCENES[ch](u);
    const c = def.color;
    const sky = s.sky.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join('');
    const full = !opts.mini;
    const lines = full ? [def.power, def.counter].filter(Boolean) : [];
    return `<svg class="art" viewBox="0 0 200 280" role="img" aria-label="${def.name}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1">${sky}</linearGradient>
        <clipPath id="a${u}"><path d="${ARCH}"/></clipPath>
        <linearGradient id="p${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6E8C8"/><stop offset="1" stop-color="#DCC497"/></linearGradient>
      </defs>
      <rect width="200" height="280" rx="15" fill="url(#p${u})"/>
      <rect x="7" y="7" width="186" height="266" rx="10" fill="none" stroke="${c}" stroke-width="1.6"/>
      <g clip-path="url(#a${u})"><rect width="200" height="200" fill="url(#s${u})"/>${s.body}</g>
      <path d="${ARCH}" fill="none" stroke="${INK}" stroke-width="3.2"/>
      <path d="M100 8 L105 14 L100 20 L95 14 Z" fill="${c}"/>
 <path d="M12 200 H188 L180 220 L188 240 H12 L20 220 Z" fill="${c}"/>
      <path d="M12 200 H188 L180 220 L188 240 H12 L20 220 Z" fill="none" stroke="${INK}" stroke-width="2"/>
      <text x="100" y="230" text-anchor="middle" font-family="Aref Ruqaa, serif" font-weight="700" font-size="29" fill="#FFF6E0">${def.name}</text>
      ${lines.length ? lines.map((l, i) => `<text x="100" y="${257 + i * 13}" text-anchor="middle" font-family="IBM Plex Sans Arabic, sans-serif" font-weight="${i ? 500 : 700}" font-size="${i ? 10.5 : 12}" fill="${i ? '#6a4a3a' : '#2a1a16'}">${l}</text>`).join('') : tri(258, c)}
    </svg>`;
  }

  // ظهر الكرت: نيلي الليل، شبكة معيّنات، وختم «الدجل»
  function back() {
    const u = ++uid;
    return `<svg class="art" viewBox="0 0 200 280" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="d${u}" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="22" height="22" fill="#211A3A"/><path d="M0 0 H22 M0 0 V22" stroke="${GOLD}" stroke-width="1" opacity="0.35"/>
          <circle cx="11" cy="11" r="1.6" fill="${GOLD}" opacity="0.5"/>
        </pattern>
      </defs>
      <rect width="200" height="280" rx="15" fill="#9E2A2B"/>
      <rect x="9" y="9" width="182" height="262" rx="9" fill="url(#d${u})" stroke="${GOLD}" stroke-width="2"/>
      ${tri(18, GOLD)}${tri(256, GOLD)}
      <circle cx="100" cy="140" r="40" fill="#9E2A2B" stroke="${GOLD}" stroke-width="3"/>
      <circle cx="100" cy="140" r="33" fill="none" stroke="${PAPER}" stroke-width="1" opacity="0.6"/>
      <text x="100" y="152" text-anchor="middle" font-family="Lalezar, sans-serif" font-size="32" fill="${GOLD}">الدجل</text>
    </svg>`;
  }

  root.CardArt = { card, back };
})(typeof window !== 'undefined' ? window : globalThis);
