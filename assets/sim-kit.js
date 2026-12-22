// Shared base of the small project simulations on the Research page. A card opts in with
//   <figure class="pfig" data-sim="vildar" data-sim-src="assets/sims/vildar.js?v=1"><img ...still image...></figure>
// The kit loads that file when the card comes near, and the file calls ProjectSim('vildar', {...}) once:
//
//   label     required: what the simulation shows, for screen readers (one or two sentences)
//   duration  required: length of the loop in seconds of simulated time; `t` runs 0..duration, then starts again
//             (a short fade hides the jump)
//   speed     simulated seconds per real second (default 1)
//   start     where in the loop it begins (default 0): just before something happens
//   still     the moment shown while paused under prefers-reduced-motion (default: start)
//   colors    { light: {name: css color}, dark: {...} }: read them as s.C.name; they follow the page's light/dark switch.
//             `bg` (behind the drawing) and `bad` (a reading in trouble) are also used by the kit
//   controls  up to two, short texts: a switch { id, text, title, on: true, color: 'name of a color' } -> s.on[id],
//             or a button { id, text, title, press: function (s) {...} }
//   tag       corner of the small "illustrative model" note the kit draws: 'br' (default), 'bl', 'tr' or 'tl'; keep that corner
//             free. Its color is colors.tag, else colors.dim, else colors.text; colors.halo, if given, outlines it
//   room      width in rem kept for the reading (its longest text), so that the bar never changes height during play
//   init(s)   once, before the first frame, and again at each restart of the loop: reset any state here
//   step(s, dt)   optional: advance state by the fixed step dt = 0.02 simulated seconds. Prefer drawing as a function of s.t
//   draw(s)   required: draw one frame on s.ctx; the canvas is s.w x s.h CSS pixels (about 250x200 to 610x510)
//   read(s)   the reading at the right of the bar: { value: '34 km/h', note: 'true speed 35 km/h', low: false }
//
// On `s`: ctx, w, h, t, on, C, u (a unit for sizes: 1 at 440 px wide), small (w < 330), still (reduced motion), and the
// helpers below. The kit does the rest: pause button, looping, running only in view, sharp canvas, light/dark, reduced motion.
// Without scripts, or if a file fails, the card keeps its still image.

// One loop draws every simulation in view (FORMULA3's too, see formula3-sim.js): at most about 60 times a second, also on
// 120 Hz screens. It watches the time it takes; on a computer that cannot keep up it draws each card about 30 times a
// second, taking turns (level 1), and then also less finely (level 2). banner.js and site.js follow window.animGap.
window.animLoop = (function () {
  var runs = [], raf = 0, last = 0, no = 0, every = 1, gaps = [], busy = 0, slow = 0, need = 45, probe = 0, me = { level: 0, changed: [] };
  function judge() {
    var mean = gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length, usual = gaps.slice().sort(function (a, b) { return a - b; })[gaps.length >> 2];
    var bad = mean > usual * 1.35 || busy / gaps.length > 9 || mean > 45; gaps = []; busy = 0;
    // a steady 30 a second is either a computer that is too slow or a browser saving battery: draw half as often for a
    // moment; if the frames then come faster, it was the drawing
    if (probe === 1) { probe = 2; need = 45; if (usual < 25) { bad = true; slow = 1; } }
    else if (usual > 25 && !probe) { probe = 1; need = 12; every = 2; return; }
    slow = bad ? slow + 1 : 0;
    if (slow > 1 && me.level < 2) { me.level++; slow = 0; window.animGap = 30; if (me.level === 2) me.changed.forEach(function (f) { f(); }); }
    every = Math.max(1, Math.round((me.level ? 33 : 16) / usual));
  }
  function tick(now) {
    raf = 0; no++; if (last && now - last < 250) gaps.push(now - last); last = now;
    var t = performance.now(); runs.slice().forEach(function (f, i) { if ((no + i) % every === 0) f(now); }); busy += performance.now() - t;
    if (gaps.length >= need) judge();
    ask();
  }
  function ask() { if (!raf && runs.length) raf = requestAnimationFrame(tick); else if (!runs.length) last = 0; }
  me.add = function (f) { if (runs.indexOf(f) < 0) runs.push(f); gaps = []; busy = 0; slow = 0; ask(); };   // a card starting up is no sign of a slow computer
  me.remove = function (f) { runs = runs.filter(function (g) { return g !== f; }); };
  me.dpr = function () { return Math.min(devicePixelRatio || 1, me.level === 2 ? 1.5 : 2); };
  return me;
})();
(function () {
  var figs = {}, DT = .02, mqStill = matchMedia('(prefers-reduced-motion: reduce)'), mqDark = matchMedia('(prefers-color-scheme: dark)');
  if (!window.ResizeObserver || !('IntersectionObserver' in window)) return;
  document.querySelectorAll('.pfig[data-sim-src]').forEach(function (fig) {
    figs[fig.dataset.sim] = fig;
    var near = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      near.disconnect();
      var s = document.createElement('script'); s.src = fig.dataset.simSrc; document.body.append(s);
    }, { rootMargin: '500px' });
    near.observe(fig);
  });
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  var clears = {};   // the same color, fully transparent
  function clear(color) {
    if (!clears[color]) { var c = el('canvas').getContext('2d'); c.fillStyle = color; c.fillRect(0, 0, 1, 1); var p = c.getImageData(0, 0, 1, 1).data; clears[color] = 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',0)'; }
    return clears[color];
  }
  function isDark() { var t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : mqDark.matches; }

  window.ProjectSim = function (name, def) {
    var fig = figs[name]; if (!fig || fig.classList.contains('sim')) return;
    var cv = el('canvas'), ctx = cv.getContext('2d'), bar = el('div', 'simbar'), play = el('button', 'sim-play'), read = el('p', 'sim-read', '<b></b><span></span>');
    var playing = !mqStill.matches, visible = false, going = false, last = 0, acc = 0, shown = 0, dots = [];
    var s = { ctx: ctx, w: 0, h: 0, u: 1, t: 0, on: {}, C: {}, small: false, still: mqStill.matches };

    // ---- helpers for the drawings ----
    s.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    s.lerp = function (a, b, f) { return a + (b - a) * f; };
    s.ease = function (f) { f = s.clamp(f, 0, 1); return f * f * (3 - 2 * f); };
    s.ramp = function (t, a, b) { return s.ease((t - a) / (b - a)); };          // 0 before a, 1 after b, smooth between
    s.rand = function (seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
    s.alpha = function (a, fn) { ctx.save(); ctx.globalAlpha *= s.clamp(a, 0, 1); fn(); ctx.restore(); };
    s.line = function (pts, color, width, dash) {                              // pts: [[x, y], ...]
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 1.5; ctx.lineCap = ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
      ctx.beginPath(); pts.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); ctx.stroke(); ctx.restore();
    };
    s.shape = function (pts, color) { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); ctx.closePath(); ctx.fill(); };
    s.box = function (x, y, w, h, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
    s.dot = function (x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, 6.2832); ctx.fill(); };
    s.glow = function (x, y, r, color, a) { ctx.save(); ctx.globalAlpha *= a == null ? .5 : a; var g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, clear(color)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.restore(); };
    s.text = function (str, x, y, color, o) {                                  // o: size, weight, align, halo (a color drawn around the letters)
      o = o || {}; ctx.font = (o.weight || 600) + ' ' + Math.max(10, o.size || (s.small ? 10 : 11)) + 'px "Noto Sans", system-ui, sans-serif'; ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (o.halo) { ctx.strokeStyle = o.halo; ctx.lineWidth = 3.5; ctx.strokeText(str, x, y); } ctx.fillStyle = color; ctx.fillText(str, x, y);
    };
    s.packets = function (pts, color, phase, gap, r) {                         // dots moving along a path; phase 0..1 repeats
      var seg = pts.slice(1).map(function (p, i) { return Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); }), L = seg.reduce(function (a, b) { return a + b; }, 0);
      gap = gap || 30; phase = (phase % 1 + 1) % 1;
      for (var d = phase * gap; d < L; d += gap) { var q = d, i = 0; while (i < seg.length - 1 && q > seg[i]) q -= seg[i++]; var f = q / seg[i]; s.dot(s.lerp(pts[i][0], pts[i + 1][0], f), s.lerp(pts[i][1], pts[i + 1][1], f), r || 2.4, color); }
    };

    // ---- elements ----
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Simulation: ' + def.label);
    play.type = 'button'; bar.append(play);
    (def.controls || []).forEach(function (c) {
      var b = el('button', 'sim-tog' + (c.press ? ' act' : ' own'), (c.press ? '' : '<i aria-hidden="true"></i>') + c.text);
      b.type = 'button'; b.title = c.title;
      if (c.press) b.addEventListener('click', function () { c.press(s); if (!playing) setPlay(true); });
      else {
        s.on[c.id] = c.on !== false; b.setAttribute('aria-pressed', s.on[c.id]); dots.push([b, c]);
        b.addEventListener('click', function () { s.on[c.id] = !s.on[c.id]; b.setAttribute('aria-pressed', s.on[c.id]); draw(true); });
      }
      bar.append(b);
    });
    if (def.room) read.style.minWidth = def.room + 'rem';
    bar.append(read);
    function colors() {
      s.dark = isDark(); s.C = Object.assign({}, def.colors.light, s.dark ? def.colors.dark : null);
      fig.style.setProperty('--sim-out', s.C.bg || 'transparent'); if (s.C.bad) fig.style.setProperty('--sim-bad', s.C.bad);
      dots.forEach(function (d) { d[0].style.setProperty('--dot', s.C[d[1].color] || 'currentColor'); });
    }
    function layout() {
      var d = animLoop.dpr(), w = fig.clientWidth, h = fig.clientHeight - bar.offsetHeight;
      if (w < 50 || h < 50) return;
      s.w = w; s.h = h; s.u = w / 440; s.small = w < 330;
      cv.style.height = h + 'px'; cv.width = Math.round(w * d); cv.height = Math.round(h * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    }
    function draw(force) {
      if (!s.w) return;
      ctx.clearRect(0, 0, s.w, s.h); ctx.save(); def.draw(s); ctx.restore();
      var c = def.tag || 'br', right = c[1] === 'r';   // every drawing says that it is a model, not measured results
      s.text('illustrative model', right ? s.w - 8 : 8, c[0] === 't' ? 11 : s.h - 10, s.C.tag || s.C.dim || s.C.text, { size: 10, weight: 500, align: right ? 'right' : 'left', halo: s.C.halo });
      var now = performance.now();
      if (force || now - shown > 150) {
        shown = now; var r = def.read ? def.read(s) : {};
        read.firstChild.textContent = r.value || ''; read.lastChild.textContent = r.note || ''; read.classList.toggle('low', !!r.low);
      }
    }
    function reset(t) { s.t = 0; if (def.init) def.init(s); if (def.step) while (s.t < t) { def.step(s, DT); s.t += DT; } else s.t = t; }
    function advance() { if (s.t + DT >= def.duration) { reset(0); return; } if (def.step) def.step(s, DT); s.t += DT; }
    function frame(now) {
      var dt = last ? Math.min(.1, (now - last) / 1000) : 0; last = now; acc += dt * (def.speed || 1);
      while (acc >= DT) { acc -= DT; advance(); }
      var fade = .4 * (def.speed || 1); cv.style.opacity = s.clamp(Math.min((s.t + .02) / fade, (def.duration - s.t) / fade), 0, 1);
      var t = s.t; s.t = t + acc; draw(); s.t = t;   // acc: time not yet stepped, so that slow simulations move smoothly too
    }
    function kick() { var go = playing && visible && !document.hidden; if (go !== going) { going = go; last = 0; animLoop[go ? 'add' : 'remove'](frame); } }
    function setPlay(p) {
      playing = p; play.setAttribute('aria-label', (p ? 'Pause' : 'Play') + ' the simulation');
      play.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (p ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' : '<path d="M8 5v14l11-7z"/>') + '</svg>';
      kick();
    }
    play.addEventListener('click', function () { setPlay(!playing); });
    function refresh() { colors(); draw(true); }

    colors(); reset((s.still && def.still != null ? def.still : def.start) || 0);
    var r0 = def.read ? def.read(s) : {}; read.firstChild.textContent = r0.value || ''; read.lastChild.textContent = r0.note || '';
    fig.append(cv, bar); fig.classList.add('sim'); setPlay(playing);
    animLoop.changed.push(function () { layout(); draw(true); });
    var sized = new ResizeObserver(function () { layout(); draw(true); }); sized.observe(fig); sized.observe(bar);
    new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; last = 0; kick(); }).observe(fig);   // only the cards in view run
    document.addEventListener('visibilitychange', function () { last = 0; kick(); });
    new MutationObserver(refresh).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    mqDark.addEventListener('change', refresh);
    if (document.fonts) document.fonts.ready.then(function () { draw(true); });
    // for tests: ProjectSim.all.vildar.seek(12.5) shows that moment, paused
    window.ProjectSim.all[name] = { s: s, def: def, seek: function (t) { setPlay(false); reset(t); cv.style.opacity = 1; draw(true); } };
  };
  window.ProjectSim.all = {};
})();
