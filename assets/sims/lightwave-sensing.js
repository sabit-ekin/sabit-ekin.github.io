// Light-wave sensing: a lamp lights a seated person, and the light reflected from the chest shows how they breathe.
// Model: a small patch of the chest reflects the lamp's light to a photodetector beside it, P ~ 1 / (d1^2 d2^2) with d1 = d2 = D - x,
// so a chest that rises x = 8 mm at D = 0.9 m changes P by about 4x/D, a few percent (plus a 0.6 mm heartbeat and seeded noise).
// The trace is that small change, magnified; the chest is drawn moving about ten times more than it does. The estimate averages
// over one heartbeat, finds the peaks (one per breath) and takes 60 / (time between the last two) as breaths per minute;
// when the averaged light stays within a narrow band for 3 s, it calls that a pause.
(function () {
  var D = .9, RISE = .008, HEART = .0006, BEAT = 70 / 60, DS = .06, WIN = 24, N = Math.round(WIN / DS), AVG = Math.round(1 / BEAT / DS), MIN = .005, TOP = .042;
  // the breathing script: rate in breaths per minute, depth relative to a full breath
  var PARTS = [{ t: 0, rate: 14, depth: 1 }, { t: 12, rate: 27, depth: .7 }, { t: 24.6, rate: 0, depth: 0 }, { t: 36, rate: 14, depth: 1 }], END = 50;
  var NAMES = ['steady', 'fast', 'pause'], data, T, next, phase, rate, depth, chest, peaks, up, ext, state, since, began, flat;
  function part(t) { var i = PARTS.length - 1; while (PARTS[i].t > t) i--; return i; }
  function breath(f) { f -= Math.floor(f); return f < .42 ? .5 - .5 * Math.cos(Math.PI * f / .42) : .5 + .5 * Math.cos(Math.PI * (f - .42) / .58); }   // in a little faster than out
  function power(x) { return Math.pow(D / (D - x), 4); }

  // one sample of the photodetector, then the estimate
  function sample(s) {
    var lit = s.on.lamp, beat = Math.pow(.5 + .5 * Math.cos(6.2832 * BEAT * T), 3), p = (lit ? power(chest * RISE + beat * HEART) : .02) - 1 + (s.rnd() + s.rnd() - 1) * .0006, q = { t: T, p: p, c: null };
    data.push(q); if (data.length > N) data.shift();
    if (!lit) { state = null; peaks = []; since = T; ext = null; return; }
    if (T - since < (AVG + 1) * DS) return;
    var m = 0, n = data.length; for (var i = n - AVG; i < n; i++) m += data[i].p / AVG;
    var mid = data[n - 1 - (AVG >> 1)];
    if (!ext) { ext = { v: m, q: mid }; flat = { v: m, t: mid.t }; up = null; }   // direction not known yet
    if (Math.abs(m - flat.v) > MIN) flat = { v: m, t: mid.t };              // still moving
    if (up === null) { if (Math.abs(m - ext.v) > MIN) { up = m > ext.v; ext = { v: m, q: mid }; } }
    else if (up ? m > ext.v : m < ext.v) ext = { v: m, q: mid };
    else if (Math.abs(m - ext.v) > MIN) {                 // turned by more than any heartbeat does: a peak or a trough
      if (up) { ext.q.peak = true; peaks.push(ext.q.t); if (peaks.length > 2) peaks.shift(); }
      up = !up; ext = { v: m, q: mid };
    }
    var k = peaks.length;
    if (T - flat.t > 3) { if (!state || state.name !== 2) began = flat.t; state = { name: 2, hold: T - began }; peaks = []; }
    else if (k > 1) { var r = 60 / (peaks[1] - peaks[0]); state = { name: r > 21 ? 1 : 0, rate: r }; }
    else state = null;
    var c = state ? state.name : null, was = n > 1 ? data[n - 2].c : null; q.c = c;
    if (c != null && c !== was) { var from = c === 2 ? began : peaks[0]; data.forEach(function (d) { if (d.t >= from) d.c = c; }); }   // color the trace from where the pattern began
  }
  function move(s, dt, t) {
    var P = PARTS[part(Math.max(0, t))], f = Math.min(1, dt / .5);
    if (P.rate) rate = P.rate; else if (depth < .02) phase = 0;
    phase += rate / 60 * dt; depth += (P.depth - depth) * f; chest = depth * breath(phase); T += dt;
    if (T >= next) { next += DS; sample(s); }
  }

  ProjectSim('lightwave-sensing', {
    label: 'a lamp lights a person resting in an armchair. As the chest rises and falls, the light it reflects to a photodetector changes slightly, and the trace of that light shows steady breathing, fast breathing, then a pause in which only a small heartbeat ripple is left.',
    room: 4.6, duration: END, speed: 1.5, start: 8.5, still: 35.2,
    colors: {
      light: {
        wall: '#64485a', wall2: '#4a3446', floor: '#3c2a38', rug: '#4f7470', text: '#fff4df', dim: '#ecd9c8', halo: 'rgba(66,46,62,.85)', light: '#ffd27a', fade: 'rgba(255,210,122,.35)', out: 'rgba(255,210,122,0)', night: '#2c3d63', moon: '#f4ecd2', frame: '#8a6a6e',
        chair: '#963f58', chair2: '#7b3048', cloth: '#5fa39b', cloth2: '#4b877f', legs: '#3f6d78', legs2: '#325864', skin: '#e9b48e', hair: '#4b2f2c', wood: '#c99a62', wood2: '#a5794a', metal: '#e8dccb', det: '#7d2b45', leaf: '#6f9a78', pot: '#d9b08a', dark: 'rgba(24,26,58,.42)',
        panel: '#fff8ec', edge: '#ead9c0', ink: '#43303c', ink2: '#6e5a63', c0: '#1f7a72', c1: '#b4560f', c2: '#8d2f7c', none: '#85737b', bad: '#b3261e'
      },
      dark: {
        wall: '#40303f', wall2: '#2a1f2c', floor: '#211823', rug: '#2f4c4b', dim: '#d6c4ba', halo: 'rgba(40,29,40,.85)', night: '#17233f', frame: '#5d474c', chair: '#7a2f47', chair2: '#602338', cloth: '#4b8a83', cloth2: '#3a6f69', legs: '#31555f', legs2: '#26444d', skin: '#d9a27d', hair: '#33201f', wood: '#a67c4c', wood2: '#83603a', leaf: '#55805f', pot: '#b38d6a',
        panel: '#191219', edge: '#3a2b38', ink: '#f5e9da', ink2: '#bfaeb2', c0: '#6fd3c6', c1: '#ffb055', c2: '#eb9be0', none: '#94838c', bad: '#ff8a7a'
      }
    },
    tag: 'tl',
    controls: [
      { id: 'lamp', text: 'Lamp', title: 'Switch the lamp off: the person still breathes, but there is no reflected light to sense', color: 'c1' },
      { id: 'pattern', text: 'Pattern', title: 'Go to the next breathing pattern: steady, fast, a pause', press: function (s) { var i = part(s.t) + 1; s.t = PARTS[i < PARTS.length ? i : 1].t; } }
    ],
    init: function (s) {
      s.rnd = s.rand(11); data = []; peaks = []; state = ext = null; chest = 0; up = null; T = since = next = began = -WIN; depth = 1; rate = 14; phase = 14 / 60 * (END - 36 - WIN);   // the phase that makes the loop's end meet its start
      while (T < 0) move(s, .02, 0);                                       // the trace is already there when the loop begins
    },
    step: function (s, dt) { move(s, dt, s.t); },

    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, lit = s.on.lamp, ph = Math.max(84, h * .35), rh = h - ph, k = Math.min(rh / 198, w / 374), fy = rh - 15 * k, b = chest;
      function at(x, y, fn) { g.save(); g.translate(x, y); g.scale(k, k); fn(); g.restore(); }
      function glow(x, y, r, a) { var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, C.light); q.addColorStop(1, C.out); s.alpha(a, function () { s.dot(x, y, r, q); }); }   // fades to the light's own color, so no dark ring
      function path(d, color) { g.fillStyle = color; g.fill(new Path2D(d)); }
      function grad(x0, y0, x1, y1, c0, c1) { var q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, c0); q.addColorStop(1, c1); return q; }
      var px = Math.max(62 * k, w * .5 - 128 * k), tx = Math.min(w - 57 * k, w * .5 + 138 * k), now = tx - 50 * k;   // person, table, and where the wire reaches the trace
      var cx = px + (18 + 10 * b) * k, cy = fy - 84 * k, lx = tx - 9 * k, ly = fy - 137 * k, dx = tx - 37 * k, dy = fy - 77 * k;   // chest, lamp, photodetector

      // room
      g.save(); g.beginPath(); g.rect(0, 0, w, rh); g.clip();
      s.box(0, 0, w, rh, 0, grad(0, 0, 0, rh, C.wall, C.wall2)); s.box(0, fy - 8 * k, w, rh, 0, C.floor);
      g.fillStyle = C.rug; g.beginPath(); g.ellipse(px + 50 * k, fy + 4 * k, 112 * k, 8 * k, 0, 0, 6.2832); g.fill();
      at((px + tx) / 2 - 12 * k, fy - 168 * k, function () {                   // window at night
        s.box(-27, 0, 54, 60, 5, C.frame); s.box(-23, 4, 46, 52, 3, C.night); s.dot(8, 19, 7, C.moon); s.dot(5, 17, 6.4, C.night);
        s.dot(-13, 14, 1, C.moon); s.dot(-5, 40, 1, C.moon); s.dot(14, 42, 1, C.moon); s.dot(-15, 32, .8, C.moon); s.box(-1.2, 4, 2.4, 52, 0, C.frame); s.box(-23, 29, 46, 2.4, 0, C.frame);
      });
      if (lit) { glow(lx, ly, 190 * k, .3); glow(cx, cy, 95 * k, .2); }

      // table with a plant, seen from the side
      at(tx, fy, function () {
        s.box(-5, -56, 10, 54, 3, C.wood2); s.box(-22, -5, 44, 6, 3, C.wood2); s.box(-46, -61, 92, 8, 4, C.wood); s.box(-46, -61, 92, 3, 2, 'rgba(255,240,210,.25)');
      });

      if (lit) {                                                             // light from the lamp to the chest
        var cone = g.createLinearGradient(lx, 0, cx, 0); cone.addColorStop(0, C.light); cone.addColorStop(1, C.fade);
        s.alpha(.6, function () { s.shape([[lx - 7 * k, ly - 12 * k], [cx - 16 * k, cy - 18 * k], [cx - 16 * k, cy + 22 * k], [lx - 1 * k, ly + 9 * k]], cone); });
      }

      // armchair and person, facing right; the chest front moves with the breath
      at(px, fy, function () {
        var f = 10 * b, r = -1.6 * b;
        s.box(-40, -12, 6, 13, 2, C.wood2); s.box(18, -12, 6, 13, 2, C.wood2);
        path('M-54 -24 L-50 -104 Q-48 -118 -36 -116 Q-24 -114 -24 -100 L-18 -24 Z', C.chair2);
        s.box(-44, -46, 74, 22, 8, C.chair2);
        s.line([[40, -48], [51, -44], [57, -9]], C.legs2, 12); path('M50 -2 Q50 -11 58 -10 Q71 -8 73 -1 Q73 1 69 1 L52 1 Q50 1 50 -2 Z', C.hair); s.line([[-8, -50], [42, -50]], C.legs, 17); s.line([[42, -50], [45, -9]], C.legs, 13);
        path('M38 -2 Q38 -11 46 -10 Q60 -8 62 -1 Q62 1 58 1 L40 1 Q38 1 38 -2 Z', C.hair);
        s.line([[0, -118 + r], [0, -104]], C.skin, 12);                       // neck
        var body = 'M-24 -44 C-28 -64 -27 -88 -21 ' + (-101 + r) + ' C-17 ' + (-111 + r) + ' -5 ' + (-112 + r) + ' 3 ' + (-109 + r) + ' C' + (13 + f * .7) + ' ' + (-104 + r) + ' ' + (18 + f) + ' -94 ' + (18 + f) + ' -84 C' + (18 + f) + ' -72 ' + (14 + f * .4) + ' -58 16 -44 Z';
        path(body, grad(-26, 0, 24, 0, C.cloth2, C.cloth));
        if (lit) { g.save(); g.clip(new Path2D(body)); g.globalAlpha = .55 + .4 * b; var q = g.createRadialGradient(20 + f, -84, 0, 20 + f, -84, 34); q.addColorStop(0, C.light); q.addColorStop(1, C.out); g.fillStyle = q; g.fillRect(-30, -120, 70, 80); g.restore(); }
        // head, resting back a little with eyes closed
        g.save(); g.translate(1, -134 + r); g.rotate(-.06);
        s.dot(0, 0, 16.5, C.skin); path('M15 -4 Q21 1 20 4 Q18 6 14 5 Z', C.skin);
        path('M14 -9 C8 -8 2 -8 0 -3 C-1 3 -3 5 -5 9 C-7 14 -12 13 -14 9 C-20 -1 -17 -14 -7 -18 C3 -22 14 -18 14 -9 Z', C.hair); s.dot(-3, 3, 3.6, C.skin);
        g.strokeStyle = C.hair; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.arc(10, -1, 3, .3, 2.5); g.stroke(); g.beginPath(); g.arc(11, 7, 3.4, .5, 1.9); g.stroke();
        g.restore();
        // side of the chair, then the arm resting on it
        path('M-50 -12 L-50 -50 Q-50 -62 -38 -62 L18 -62 Q27 -62 27 -53 Q27 -46 22 -44 L22 -18 Q22 -11 15 -11 L-49 -11 Z', C.chair); s.box(-46, -60, 68, 4, 2, 'rgba(255,220,200,.16)');
        s.line([[-10, -97 + r], [-15, -70], [10, -67]], C.cloth2, 12); s.line([[12, -67], [20, -66]], C.skin, 9);
      });

      // the part of the light that comes back, brighter as the chest rises (exaggerated)
      var sw = lit ? s.clamp(b, 0, 1) : 0;
      if (lit) {
        s.alpha(.12 + .5 * sw, function () { s.shape([[cx, cy - 2 * k], [dx - 6 * k, dy - 8 * k], [dx - 6 * k, dy + 8 * k], [cx, cy + 4 * k]], C.light); });
        s.packets([[cx, cy], [dx - 6 * k, dy]], C.light, s.t * .9, 22 * k, (1.3 + 2.1 * sw) * k);
        glow(dx - 6 * k, dy, (14 + 26 * sw) * k, .3 + .6 * sw); s.dot(cx, cy + k, 3.2 * k, '#fff3cf');
      }

      // lamp, photodetector on its stand, and its wire to the trace
      at(tx, fy, function () {
        s.box(6, -65, 26, 5, 2.5, C.metal); s.line([[19, -64], [30, -112], [8, -140]], C.metal, 3.4); s.dot(30, -112, 3.4, C.metal);
        g.save(); g.translate(0, -141); g.rotate(.42); path('M9 -6 Q9 -10 4 -10 L-3 -10 L-13 -13 Q-17 0 -13 13 L-3 10 L4 10 Q9 10 9 6 Z', C.metal); g.fillStyle = lit ? '#fff3cf' : C.ink2; g.beginPath(); g.ellipse(-13.5, 0, 3, 12, 0, 0, 6.2832); g.fill(); g.restore();
        s.box(-40, -63, 18, 3, 1.5, C.ink2); s.box(-32.5, -70, 3, 9, 0, C.ink2); s.box(-41, -88, 20, 21, 5, C.det); s.box(-44, -84, 6, 13, 2.5, lit ? C.light : C.none);
        s.box(34, -70, 12, 10, 2, C.pot); path('M39 -69 Q26 -82 33 -92 Q42 -84 40 -69 Z M41 -69 Q40 -88 50 -93 Q53 -80 43 -69 Z', C.leaf);
      });
      if (!lit) s.box(0, 0, w, rh, 0, C.dark);
      g.restore();
      s.text('photodetector', Math.min(dx + 2 * k, tx + 22 * k - 44), fy - 88 * k - 9, C.text, { align: 'center', halo: C.halo });

      // trace of the received light, magnified, colored by the pattern the system finds
      s.box(0, rh, w, ph, 0, C.panel); s.box(0, rh, w, 1.5, 0, C.edge);
      var ax = 12, ay = rh + ph - 11, ah = ph - 40, Y = function (p) { return ay - s.clamp((p + .001) / TOP, 0, 1.08) * ah; }, X = function (t) { return now - (T - t) / WIN * (now - ax); };
      s.text('reflected light', ax, rh + 14, C.ink); if (w > 300) s.text('magnified', ax + (s.small ? 80 : 90), rh + 14, C.ink2, { weight: 500 });
      s.line([[ax, ay + 3], [now, ay + 3]], C.edge, 1.5); s.line([[now, rh], [now, ay + 3]], C.edge, 1.5, [2, 4]);
      var cols = [C.c0, C.c1, C.c2], run = [], col = null;
      data.forEach(function (q, i) { var c = q.c == null ? C.none : cols[q.c], pt = [X(q.t), Y(q.p)]; if (c !== col && run.length) { run.push(pt); s.line(run, col, 2); run = []; } col = c; run.push(pt); });
      if (run.length > 1) s.line(run, col, 2);
      data.forEach(function (q) { if (q.peak) { var y = Y(q.p) - 7; s.dot(X(q.t), y, 2.3, C.ink2); } });
      if (lit && state && state.name === 2) { var room = now - X(began); s.alpha((room - 58) / 6, function () { s.text('heartbeat', now - 8, ay - 17, C.c2, { align: 'right' }); }); }
      var e = data[data.length - 1]; s.line([[dx, fy - 61 * k], [now - 2 * k, fy - 61 * k], [now, fy - 57 * k], [now, rh]], C.ink2, 1.6); if (lit) s.packets([[now, fy - 56 * k], [now, rh], [now, rh + 1]], C.light, s.t, 18 * k, 2);
      s.dot(now, Y(e.p), 4.2, col); s.dot(now, Y(e.p), 1.7, C.panel);

      // the name it gives to the pattern
      var nx = now + 14, row = Math.min(22, (ph - 16) / 3), hit = lit && state ? state.name : -1;
      NAMES.forEach(function (n, i) {
        var y = rh + ph / 2 + (i - 1) * row, on = i === hit;
        if (on) { s.box(nx - 4, y - row / 2 + 1, Math.min(74, w - nx - 2), row - 2, row / 2, cols[i]); s.text(n, nx + 5, y + .5, C.panel, { weight: 700 }); }
        else s.text(n, nx + 5, y + .5, C.ink2, { weight: 500 });
      });
    },
    read: function (s) {
      var r = !s.on.lamp ? ['no light', 'lamp is off', true] : !state ? ['wait…', 'counting'] : state.name === 2 ? ['pause', 'for ' + Math.round(state.hold) + ' s'] : [String(Math.round(state.rate)), 'breaths / min'];
      s.ctx.font = '400 10.9px "Noto Sans", system-ui, sans-serif'; while (s.ctx.measureText(r[1]).width < 69) r[1] = '\u00a0' + r[1];   // notes of one width, so the bar never changes its number of rows
      return { value: r[0], note: r[1], low: !!r[2] };
    }
  });
})();
