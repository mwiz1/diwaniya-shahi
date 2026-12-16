/* الصفحة الرئيسية: المدخل السينمائي والمنيو */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, REDUCED ? Math.min(ms, 60) : ms));
  const anim = (el, frames, opts) => {
    if (REDUCED) opts = Object.assign({}, opts, { duration: 1, delay: 0 });
    const a = el.animate(frames, Object.assign({ fill: 'forwards' }, opts));
    return a.finished.catch(() => {});
  };

  /* ---------- الأصوات (مصنوعة بالمتصفح) ---------- */
  let actx, noiseBuf, ambient;
  const muted = () => !!store.get('diwaniya.mute');
  function audio() {
    if (muted()) return null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (_) { return null; }
    if (!noiseBuf) {
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return actx;
  }
  function noise(at, dur, { type = 'lowpass', f = 800, f2, q = 1, vol = 0.2, attack = 0.02, loop = false } = {}) {
    const a = audio(); if (!a) return null;
    const src = a.createBufferSource(); src.buffer = noiseBuf; src.loop = loop;
    const flt = a.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f, a.currentTime + at);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, a.currentTime + at + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, a.currentTime + at);
    g.gain.exponentialRampToValueAtTime(vol, a.currentTime + at + attack);
    if (!loop) g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
    src.connect(flt).connect(g).connect(a.destination);
    src.start(a.currentTime + at);
    if (!loop) src.stop(a.currentTime + at + dur + 0.05);
    return { src, g };
  }
  function tone(at, f, dur, { type = 'sine', vol = 0.2, f2 } = {}) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, a.currentTime + at);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + at + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, a.currentTime + at);
    g.gain.exponentialRampToValueAtTime(vol, a.currentTime + at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
    o.connect(g).connect(a.destination);
    o.start(a.currentTime + at); o.stop(a.currentTime + at + dur + 0.05);
  }
  const SFX = {
    whoosh() { noise(0, 1.4, { type: 'bandpass', f: 300, f2: 1400, q: 0.8, vol: 0.12, attack: 0.6 }); },
    creak() {
      // صرير الباب الخشب: نغمة منشارية تتذبذب ببطء
      const a = audio(); if (!a) return;
      const o = a.createOscillator(); o.type = 'sawtooth';
      const lfo = a.createOscillator(); lfo.frequency.value = 23;
      const lg = a.createGain(); lg.gain.value = 18; lfo.connect(lg).connect(o.frequency);
      o.frequency.setValueAtTime(140, a.currentTime);
      o.frequency.linearRampToValueAtTime(95, a.currentTime + 1.3);
      const flt = a.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 900; flt.Q.value = 6;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.06, a.currentTime + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 1.4);
      o.connect(flt).connect(g).connect(a.destination);
      o.start(); lfo.start(); o.stop(a.currentTime + 1.5); lfo.stop(a.currentTime + 1.5);
    },
    thud() { tone(0, 90, 0.35, { f2: 45, vol: 0.4 }); noise(0, 0.25, { f: 400, vol: 0.18 }); },
    latch() { tone(0, 1900, 0.06, { type: 'square', vol: 0.05 }); tone(0.07, 1300, 0.08, { type: 'square', vol: 0.05 }); },
    chain() { for (let i = 0; i < 4; i++) tone(i * 0.06, 2400 + Math.random() * 800, 0.08, { type: 'triangle', vol: 0.03 }); },
    pick() { tone(0, 520, 0.12, { type: 'triangle', vol: 0.12 }); tone(0.08, 780, 0.25, { type: 'triangle', vol: 0.1 }); },
  };
  // جو مستمر: ريح برا، وطقطقة نار داخل
  function startAmbient(kind) {
    stopAmbient();
    const a = audio(); if (!a) return;
    if (kind === 'wind') {
      const n = noise(0, 1, { type: 'bandpass', f: 320, q: 0.5, vol: 0.018, attack: 2.5, loop: true });
      ambient = { stop() { if (n) { n.g.gain.setTargetAtTime(0.0001, a.currentTime, 0.4); n.src.stop(a.currentTime + 1.6); } } };
    } else {
      // نار هادية: همس دافي واطي، وطقطقة خفيفة متباعدة (مو صوت مزعج)
      const n = noise(0, 1, { type: 'lowpass', f: 170, q: 0.5, vol: 0.022, attack: 2.5, loop: true });
      let alive = true;
      const crackle = () => {
        if (!alive || muted()) return;
        const big = Math.random() < 0.15;
        noise(0, big ? 0.07 : 0.035, { type: 'bandpass', f: 700 + Math.random() * 900, q: 1.2, vol: big ? 0.018 : 0.008 + Math.random() * 0.008, attack: 0.004 });
        setTimeout(crackle, 350 + Math.random() * 1600);
      };
      setTimeout(crackle, 1200);
      ambient = { stop() { alive = false; if (n) { n.g.gain.setTargetAtTime(0.0001, a.currentTime, 0.5); n.src.stop(a.currentTime + 2); } } };
    }
  }
  function stopAmbient() { if (ambient) { ambient.stop(); ambient = null; } }

  /* ---------- النجوم ---------- */
  function drawSky() {
    const c = $('#sky');
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const stars = [];
    const n = Math.round((W * H) / 9000);
    for (let i = 0; i < n; i++) {
      stars.push({ x: Math.random() * W, y: Math.random() * H * 0.75, r: Math.random() * 1.3 + 0.2, p: Math.random() * 6.3, s: 0.4 + Math.random() * 1.4 });
    }
    let raf;
    const frame = (t) => {
      g.clearRect(0, 0, W, H);
      for (const s of stars) {
        const tw = REDUCED ? 0.8 : 0.55 + 0.45 * Math.sin(t / 1000 * s.s + s.p);
        g.globalAlpha = tw * (1 - s.y / (H * 0.9));
        g.fillStyle = s.r > 1.2 ? '#FFE9C2' : '#E8E4FF';
        g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill();
      }
      if (body.dataset.stage === 'outside') raf = requestAnimationFrame(frame);
      else raf = null;
    };
    drawSky.restart = () => { if (!raf) raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
  }

  /* ---------- صورة الديوانية: عريضة للكمبيوتر، وطويلة للجوال ---------- */
  const tall = () => innerWidth / innerHeight < 0.8;
  function fitRoom() {
    const room = $('#room'), img = room.querySelector('.room-img');
    const t = tall();
    room.classList.toggle('tall', t);
    const src = t ? 'assets/art/inside-tall.webp' : 'assets/art/inside.webp';
    if (!img.src.endsWith(src)) img.src = src;
  }

  /* ---------- الجمر يطير من النار ---------- */
  function embers() {
    const c = $('#embers');
    const g = c.getContext('2d');
    let W, H, parts = [], raf = null;
    const size = () => { const r = c.getBoundingClientRect(); W = c.width = r.width; H = c.height = r.height; };
    size(); addEventListener('resize', size);
    const spawn = () => ({ x: W * ((tall() ? 0.5 : 0.64) + (Math.random() - 0.5) * 0.06), y: H * (tall() ? 0.85 : 0.82), vx: (Math.random() - 0.5) * 0.4, vy: -(0.6 + Math.random() * 1.2), life: 0, max: 90 + Math.random() * 120, r: 0.8 + Math.random() * 1.8 });
    const frame = () => {
      g.clearRect(0, 0, W, H);
      if (parts.length < 46 && Math.random() < 0.5) parts.push(spawn());
      parts = parts.filter((p) => p.life < p.max);
      for (const p of parts) {
        p.life++; p.x += p.vx + Math.sin(p.life / 14) * 0.35; p.y += p.vy; p.vy *= 0.995;
        const a = 1 - p.life / p.max;
        g.globalAlpha = a;
        g.fillStyle = p.life % 9 < 5 ? '#FFC566' : '#FF8A2A';
        g.beginPath(); g.arc(p.x, p.y, p.r * (0.6 + a * 0.6), 0, 6.283); g.fill();
      }
      raf = body.dataset.stage === 'inside' ? requestAnimationFrame(frame) : null;
    };
    embers.start = () => { if (!raf && !REDUCED) { size(); raf = requestAnimationFrame(frame); } };
  }

  /* ---------- لوحات الألعاب ---------- */
  function buildPlaques() {
    const ul = $('#plaques');
    const list = window.DIWANIYA_GAMES || [];
    ul.replaceChildren(...list.map((gm, i) => {
      const li = document.createElement('li');
      li.className = 'plq-li';
      li.innerHTML = `
        <a class="plq" href="${gm.href}" style="--i:${i}" aria-describedby="d-${gm.id}">
          <img class="plq-img" src="assets/art/plaque.webp" alt="" draggable="false">
          <span class="plq-body">
            <img class="plq-icon" src="assets/art/icons/${gm.icon}.webp" alt="" draggable="false" onerror="this.remove()">
            <span class="plq-text">
              <span class="plq-name"></span>
              <span class="plq-meta"></span>
            </span>
          </span>
          ${gm.fresh ? '<span class="plq-new">جديدة عليكم</span>' : ''}
        </a>
        <p class="plq-desc" id="d-${gm.id}"></p>`;
      li.querySelector('.plq-name').textContent = gm.name;
      li.querySelector('.plq-meta').textContent = gm.players + ' لاعبين';
      li.querySelector('.plq-desc').textContent = gm.desc;
      const a = li.querySelector('.plq');
      a.addEventListener('mouseenter', () => SFX.chain());
      a.addEventListener('click', (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
        e.preventDefault();
        goToGame(a);
      });
      return li;
    }));
  }

  /* ---------- الحركة: دخول وطلوع ---------- */
  let busy = false;
  const cam = $('#cam-out');
  const doorCam = $('#door-cam');
  const leafL = $('.leaf-l'), leafR = $('.leaf-r');

  // نقرّب الكاميرا على الباب: نحرك الصورة بحيث الباب يجي نص الشاشة ويكبر
  function doorTransform(scale) {
    const box = $('.wall-box').getBoundingClientRect();
    const dx = box.left + box.width * 0.5, dy = box.top + box.height * 0.775;
    cam.style.transformOrigin = `${dx}px ${dy}px`;
    return `translate(${innerWidth / 2 - dx}px, ${innerHeight / 2 - dy}px) scale(${scale})`;
  }

  async function enter() {
    if (busy) return; busy = true;
    SFX.whoosh(); stopAmbient();
    const title = $('.gate-title');
    anim(title, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-30px)' }], { duration: 500, easing: 'ease-in' });
    await anim(cam, [{ transform: 'none' }, { transform: doorTransform(5.5), filter: 'brightness(.55)' }], { duration: 1700, easing: 'cubic-bezier(.55,0,.35,1)' });
    // الباب يملأ الشاشة
    body.dataset.stage = 'door';
    $('#doorway').style.visibility = 'visible';
    $('#inside').style.visibility = 'hidden';
    leafL.style.transform = leafR.style.transform = 'none';
    doorCam.style.transform = 'none';
    await anim(doorCam, [{ opacity: 0, transform: 'scale(.82)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: 'ease-out' });
    SFX.latch();
    await wait(380);
    SFX.creak();
    anim(leafL, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(-104deg)' }], { duration: 1500, easing: 'cubic-bezier(.45,0,.2,1)' });
    await anim(leafR, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(104deg)' }], { duration: 1500, delay: 90, easing: 'cubic-bezier(.45,0,.2,1)' });
    // نعدّي من الباب لداخل
    const inside = $('#inside');
    inside.style.visibility = 'visible';
    inside.style.opacity = 0;
    SFX.whoosh();
    anim(doorCam, [{ transform: 'none', opacity: 1 }, { transform: 'scale(3.2)', opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.5,0,.6,1)' });
    await anim(inside, [{ opacity: 0, transform: 'scale(1.18)' }, { opacity: 1, transform: 'none' }], { duration: 1100, easing: 'cubic-bezier(.3,0,.2,1)' });
    arriveInside();
    busy = false;
  }

  function arriveInside(quick) {
    body.dataset.stage = 'inside';
    for (const id of ['doorway', 'inside', 'outside']) $('#' + id).style.visibility = '';
    $('#inside').style.opacity = '';
    try { sessionStorage.setItem('diwaniya.inside', '1'); } catch (_) {}
    buildPlaques();
    embers.start();
    startAmbient('fire');
    if (!quick) $('#btn-out').focus({ preventScroll: true });
  }

  async function goOut() {
    if (busy) return; busy = true;
    try { sessionStorage.removeItem('diwaniya.inside'); } catch (_) {}
    stopAmbient();
    const inside = $('#inside');
    const door = $('#doorway');
    door.style.visibility = 'visible';
    leafL.style.transform = 'rotateY(-104deg)'; leafR.style.transform = 'rotateY(104deg)';
    SFX.whoosh();
    anim(doorCam, [{ transform: 'scale(3.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.3,0,.3,1)' });
    await anim(inside, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 900, easing: 'ease-in' });
    body.dataset.stage = 'door';
    inside.style.visibility = 'hidden';
    SFX.creak();
    anim(leafL, [{ transform: 'rotateY(-104deg)' }, { transform: 'rotateY(0)' }], { duration: 1200, easing: 'cubic-bezier(.5,0,.8,.6)' });
    await anim(leafR, [{ transform: 'rotateY(104deg)' }, { transform: 'rotateY(0)' }], { duration: 1200, delay: 60, easing: 'cubic-bezier(.5,0,.8,.6)' });
    SFX.thud();
    doorCam.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 });
    await wait(450);
    // نرجع للخلف لين يبان السور كامل
    const outside = $('#outside');
    outside.style.visibility = 'visible';
    cam.style.transform = doorTransform(5.5);
    cam.style.filter = 'brightness(.55)';
    await anim(door, [{ opacity: 1 }, { opacity: 0 }], { duration: 450 });
    body.dataset.stage = 'outside';
    door.style.visibility = ''; door.style.opacity = ''; outside.style.visibility = '';
    drawSky.restart();
    await anim(cam, [{ transform: doorTransform(5.5), filter: 'brightness(.55)' }, { transform: 'none', filter: 'none' }], { duration: 1600, easing: 'cubic-bezier(.2,.6,.2,1)' });
    cam.getAnimations().forEach((a) => a.cancel());
    cam.style.transform = ''; cam.style.filter = '';
    const title = $('.gate-title');
    title.getAnimations().forEach((a) => a.cancel());
    anim(title, [{ opacity: 0, transform: 'translateY(-20px)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'ease-out' });
    startAmbient('wind');
    busy = false;
    $('#btn-enter').focus({ preventScroll: true });
  }

  // نروح للعبة: اللوحة تتأرجح وتضوي، والكاميرا تقرّب عليها، والليل يغطي الشاشة
  async function goToGame(a) {
    if (busy) return; busy = true;
    SFX.pick();
    a.classList.add('chosen');
    document.querySelectorAll('.plq').forEach((p) => {
      if (p !== a) anim(p.parentElement, [{ opacity: 1 }, { opacity: 0.15, transform: 'scale(.96)' }], { duration: 400, easing: 'ease-out' });
    });
    const r = a.getBoundingClientRect();
    const dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight / 2 - (r.top + r.height / 2);
    anim(a, [
      { transform: 'none' },
      { transform: 'rotate(4deg)', offset: 0.2 },
      { transform: `translate(${dx}px, ${dy}px) scale(1.5) rotate(-2deg)`, offset: 0.7 },
      { transform: `translate(${dx}px, ${dy}px) scale(1.7)` },
    ], { duration: 950, easing: 'cubic-bezier(.4,0,.2,1)' });
    anim($('#room'), [{ transform: 'none' }, { transform: 'scale(1.12)' }], { duration: 1300, easing: 'ease-in' });
    await wait(700);
    stopAmbient();
    await anim($('#veil'), [{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-in' });
    location.href = a.getAttribute('href');
  }

  // حركة خفيفة للمشهد مع الماوس (عمق)
  function parallax() {
    if (REDUCED || matchMedia('(pointer: coarse)').matches) return;
    const room = $('#room');
    let tx = 0, ty = 0, x = 0, y = 0, on = false;
    addEventListener('pointermove', (e) => {
      tx = (e.clientX / innerWidth - 0.5) * -18;
      ty = (e.clientY / innerHeight - 0.5) * -10;
      if (!on) { on = true; requestAnimationFrame(step); }
    });
    function step() {
      x += (tx - x) * 0.06; y += (ty - y) * 0.06;
      if (body.dataset.stage === 'inside' && !busy) room.style.transform = `translate(${x}px, ${y}px) scale(1.04)`;
      if (Math.abs(tx - x) > 0.1 || Math.abs(ty - y) > 0.1) requestAnimationFrame(step); else on = false;
    }
  }

  /* ---------- اسمك وصورتك ---------- */
  function bindYou() {
    const KEY = 'diwaniya.name';
    const btn = $('#you-face'), box = $('#you-picker'), name = $('#you-name');
    name.value = store.get(KEY) || '';
    const paint = () => btn.replaceChildren(Faces.el(Faces.get(), name.value || '؟'));
    paint();
    name.addEventListener('input', () => { store.set(KEY, name.value.trim().slice(0, 16)); if (!Faces.get()) paint(); });
    btn.addEventListener('click', () => {
      box.hidden = !box.hidden;
      btn.setAttribute('aria-expanded', String(!box.hidden));
      if (!box.hidden) Faces.picker(box, paint);
    });
  }

  function syncSound() { $('#btn-sound').textContent = muted() ? '🔇' : '🔊'; }

  function boot() {
    fitRoom();
    addEventListener('resize', fitRoom);
    drawSky();
    embers();
    bindYou();
    parallax();
    syncSound();
    addEventListener('resize', () => { if (body.dataset.stage === 'outside') drawSky(); });
    $('#btn-enter').addEventListener('click', enter);
    $('#btn-out').addEventListener('click', goOut);
    $('#btn-sound').addEventListener('click', () => {
      store.set('diwaniya.mute', !muted());
      syncSound();
      if (muted()) stopAmbient(); else startAmbient(body.dataset.stage === 'inside' ? 'fire' : 'wind');
    });
    // إذا رجعت من لعبة، تكون داخل الديوانية على طول
    let back = false;
    try { back = sessionStorage.getItem('diwaniya.inside') === '1'; } catch (_) {}
    if (back || location.hash === '#inside') {
      arriveInside(true);
      $('#inside').animate([{ opacity: 0 }, { opacity: 1 }], { duration: REDUCED ? 1 : 600 });
    }
    // لو رجع بزر «رجوع» المتصفح بعد ما طلعت الستارة
    addEventListener('pageshow', (e) => {
      if (e.persisted) {
        $('#veil').getAnimations().forEach((a) => a.cancel());
        document.querySelectorAll('.plq-li, .plq, #room').forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
        document.querySelectorAll('.plq.chosen').forEach((el) => el.classList.remove('chosen'));
        busy = false;
      }
    });
  }
  boot();
})();
