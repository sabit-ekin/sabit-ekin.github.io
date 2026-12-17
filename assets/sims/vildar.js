// ViLDAR: a roadside photodetector estimates the speed of an approaching car from its headlamps.
// Model: received power P(d) = K cos^3(a) / r^2, with r the distance and a the angle off the road (illustrative units).
// The estimate turns each noisy power sample back into a distance and fits a line (distance against time) over 0.7 s.
// Earlier cars' curves stay on the chart: the faster the car, the steeper its curve.
(function () {
  var LANE = 4, FAR = 62, NEAR = 7, CARS = [{ v: 35, c: 'car1' }, { v: 55, c: 'car2' }, { v: 25, c: 'car3' }], GAP = 1.1, MPH = .44704;
  var t0 = 0; CARS.forEach(function (c) { c.t0 = t0; c.len = (FAR - NEAR) / (c.v * MPH); t0 += c.len + GAP; });
  var LONG = Math.max.apply(null, CARS.map(function (c) { return c.len; }));
  var samples, est, cur, past;
  function power(d) { var r2 = d * d + LANE * LANE; return 4200 * Math.pow(d / Math.sqrt(r2), 3) / r2; }
  function distOf(p) { var a = 3, b = 90; for (var i = 0; i < 16; i++) { var m = (a + b) / 2; if (power(m) > p) a = m; else b = m; } return a; }   // P(d) falls steadily beyond 3 m
  function carAt(t) { for (var i = CARS.length - 1; i >= 0; i--) if (t >= CARS[i].t0) return CARS[i]; return CARS[0]; }
  function dist(c, t) { return FAR - (t - c.t0) * c.v * MPH; }

  ProjectSim('vildar', {
    label: 'a car drives toward a roadside photodetector at night. The light received from its headlamps rises as it comes closer, and the shape of that curve gives its speed.',
    room: 7.8, duration: t0, speed: 1, start: 1.2, still: 2.6,
    colors: {
      light: { bg: '#26324a', road: '#3a4358', mark: '#c9b26a', grass: '#2b4a45', text: '#f3f0e6', dim: '#b9c2d4', beam: '#ffd977', curve: '#ffcf5c', fit: '#7fe0d0', panel: '#1b2538', pole: '#93a0b8', det: '#7fe0d0', car1: '#c8506a', car2: '#5b93d6', car3: '#d98b4a', bad: '#c0362c' },
      dark: { bg: '#141b2a', road: '#272e3d', grass: '#1c332f', panel: '#0e1420', bad: '#ff8a7a' }
    },
    tag: 'tl',
    controls: [{ id: 'sun', text: 'Daylight', title: 'Add daylight noise at the detector', on: false, color: 'curve' }],
    init: function (s) { samples = []; past = []; est = null; cur = CARS[0]; s.rnd = s.rand(7); },
    step: function (s, dt) {
      var c = carAt(s.t), d = dist(c, s.t); if (c !== cur) { past.push({ c: cur, q: samples }); cur = c; samples = []; est = null; }
      if (d < NEAR) return;
      var n = (s.rnd() + s.rnd() - 1) * (s.on.sun ? 1.1 : .12), p0 = power(d); samples.push({ t: s.t - c.t0, p: p0 + n, e: distOf(Math.max(.9, p0 + n)) });
      var k = samples.length; if (k < 35) return;
      var sx = 0, sy = 0, sxx = 0, sxy = 0, m = 35;
      for (var i = k - m; i < k; i++) { var q = samples[i], dd = q.e; sx += q.t; sy += dd; sxx += q.t * q.t; sxy += q.t * dd; }
      var v = -(m * sxy - sx * sy) / (m * sxx - sx * sx) / MPH; est = est == null ? v : est + (v - est) * .05;
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, u = s.u, ph = h * .42, rh = h - ph, ry = rh * .62, rw = rh * .44;   // road strip on top, chart below
      s.box(0, 0, w, rh, 0, C.grass); s.box(0, ry - rw / 2, w, rw, 0, C.road);
      if (s.on.sun) s.alpha(.16, function () { s.box(0, 0, w, rh, 0, '#ffe9b0'); });
      s.line([[0, ry], [w, ry]], C.mark, 2, [14 * u, 12 * u]);
      var px = w - 34 * u, X = function (d) { return px - (d / FAR) * (w - 60 * u); };
      var c = cur, d = Math.max(dist(c, s.t), -20), x = X(d), cy = ry + rw * .25, seen = d > NEAR, py = ry - rw / 2 - 12 * u;
      // headlamp light, then the part that reaches the detector
      g.save(); g.beginPath(); g.rect(0, 0, w, rh); g.clip();
      var L = 150 * u, gr = g.createLinearGradient(x, 0, x + L, 0); gr.addColorStop(0, C.beam); gr.addColorStop(1, 'transparent');
      g.globalAlpha = .5; g.fillStyle = gr; g.beginPath(); g.moveTo(x, cy - 5 * u); g.lineTo(x + L, cy - 44 * u); g.lineTo(x + L, cy + 30 * u); g.lineTo(x, cy + 5 * u); g.fill(); g.globalAlpha = 1;
      if (seen) { var pw = s.clamp(power(d) / 40, .15, 1); s.alpha(pw, function () { s.line([[x, cy], [px, py]], C.beam, 1.2 + 2.5 * pw); }); s.packets([[x, cy], [px, py]], C.beam, s.t * 2, 26 * u, 1.5 + 1.5 * pw); s.glow(px, py, (12 + 26 * pw) * u, C.beam, .25 + .5 * pw); }
      // car seen from above
      var cl = 44 * u, cw = 19 * u; s.box(x - cl, cy - cw / 2, cl, cw, 6 * u, C[c.c]); s.box(x - cl * .72, cy - cw * .38, cl * .42, cw * .76, 3 * u, 'rgba(10,15,28,.55)'); s.dot(x - 2, cy - cw * .3, 2.6 * u, '#fff6d8'); s.dot(x - 2, cy + cw * .3, 2.6 * u, '#fff6d8');
      g.restore();
      s.line([[px, py], [px, py - 12 * u]], C.pole, 3 * u); s.box(px - 7 * u, py - 5 * u, 14 * u, 10 * u, 3, C.det);
      s.text('photodetector', w - 10, py - 22 * u, C.text, { align: 'right' });
      if (x - cl > 4 && x < w - 90 * u) s.text(c.v + ' mph', x - cl / 2, cy + cw / 2 + 10 * u, C.text, { align: 'center' });
      // received power over time, one curve per car
      s.box(0, rh, w, ph, 0, C.panel);
      var ax = 12, aw = w - 24, ay = rh + ph - 10, ah = ph - 30, top = power(NEAR);
      s.text('received light', ax, rh + 13, C.dim); s.text('time', ax + aw, ay - 8, C.dim, { align: 'right', weight: 500 }); s.line([[ax, ay], [ax + aw, ay]], C.dim, 1);
      function curve(q, color, width) {
        var pts = q.map(function (p) { return [ax + p.t / LONG * aw * .96, ay - s.clamp(p.p / top, 0, 1.08) * ah]; });
        if (pts.length > 1) s.line(pts, color, width); return pts[pts.length - 1];
      }
      past.forEach(function (o) { s.alpha(.5, function () { var e = curve(o.q, C[o.c.c], 1.6); s.text(o.c.v, e[0] - 8, e[1] + 4, C.text, { align: 'right' }); }); });
      var e = curve(samples, C[c.c], 2.6); if (e) { s.glow(e[0], e[1], 12, C.curve, .6); s.dot(e[0], e[1], 3.6, C.curve); }
    },
    read: function (s) { return { value: est == null ? 'measuring…' : Math.round(est) + ' mph', note: 'estimated · true ' + cur.v + ' mph', low: est != null && Math.abs(est - cur.v) > cur.v * .15 }; }
  });
})();
