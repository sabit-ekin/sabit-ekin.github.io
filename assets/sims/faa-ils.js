// Airborne NAVAID measurements: a drone with a software-defined radio crosses the approach path of a runway and measures the
// localizer of its instrument landing system. Seen from behind the drone, facing the runway.
// Model: two overlapping Gaussian lobes, squinted to either side of the centerline, carry the 90 Hz tone (left) and the 150 Hz
// tone (right); depth of modulation m = 0.4 * lobe / (sum of lobes), and DDM = m90 - m150, which is zero on the course line.
// The spinning propellers multiply the received envelope: r(t) = [1 + m90 cos(2 pi 90 t) + m150 cos(2 pi 150 t)] p(t) + noise,
// p(t) = 1 + blade-rate tones of four rotors with a second harmonic. Each reading correlates 0.1 s of r with 0, 90 and 150 Hz.
// A steady reference tone passes through the same propellers, so its envelope is p(t) + noise: dividing by it removes the ripple.
// Lateral distances are to scale at the drone (full scale, DDM 0.155, about 107 m off); the runway is drawn shortened.
(function () {
  'use strict';
  var T = 21, FS = 1000, HOP = .04, DIST = 3000, DEG = 180 / Math.PI, SQ = 2, S2 = 9.8, SPAN = 118, SHIFT = .55;
  var PASS = [[.8, 9.2, 1], [11.2, 19.6, -1]]; // start, end, direction of each crossing
  var P, REF, N1, cache = {}; // propeller gain, reference tone, receiver noise, readings
  function passAt(t) { return t < 10.4 ? 0 : 1; }
  function gain(th, side) { var d = th - side * SQ; return Math.exp(-d * d / (2 * S2)); } // side -1: 90 Hz lobe, +1: 150 Hz lobe
  function tones(x, shift) { var th = x / DIST * DEG - shift, a = gain(th, -1), b = gain(th, 1); return [.4 * a / (a + b), .4 * b / (a + b)]; }

  // All readings along the flight, for one setting of the beam: { x, m: true depths, raw: with propellers, fix: after the reference tone }
  function measure(s, shift) {
    if (cache[shift]) return cache[shift];
    var i, k, n = (T + 1) * FS, out = [];
    if (!P) {
      var rnd = s.rand(11), rot = [[83, .5, 0], [87, .37, 2], [91.5, .43, 4], [78, .31, 1]].map(function (r) { return { f: r[0], w: r[1], q: r[2], ph: rnd() * 6.28 }; });
      P = new Float32Array(n); REF = new Float32Array(n); N1 = new Float32Array(n);
      for (i = 0; i < n; i++) {
        var p = 1; rot.forEach(function (r) { r.ph += 6.2832 * (r.f + 2.5 * Math.sin(r.w * i / FS + r.q)) / FS; p += .026 * Math.cos(r.ph) + .012 * Math.cos(2 * r.ph + r.q); });
        P[i] = p; REF[i] = p + .03 * (rnd() + rnd() - 1); N1[i] = .03 * (rnd() + rnd() - 1);
      }
    }
    function depths(i0, x, m, fix) { // correlate 0.1 s with 0, 90 and 150 Hz
      var dc = 0, c9 = 0, s9 = 0, c15 = 0, s15 = 0;
      for (k = 0; k < 100; k++) {
        var a = 6.2832 * 90 * k / FS, b = 6.2832 * 150 * k / FS, r = (1 + m[0] * Math.cos(a) + m[1] * Math.cos(b)) * P[i0 + k] + N1[i0 + k];
        if (fix) r /= REF[i0 + k];
        dc += r; c9 += r * Math.cos(a); s9 += r * Math.sin(a); c15 += r * Math.cos(b); s15 += r * Math.sin(b);
      }
      return [2 * Math.hypot(c9, s9) / dc, 2 * Math.hypot(c15, s15) / dc];
    }
    for (i = 0; i * HOP <= T; i++) { var t = i * HOP, x = flight(s, t), m = tones(x, shift), i0 = Math.round(t * FS); out.push({ x: x, m: m, raw: depths(i0, x, m, false), fix: depths(i0, x, m, true) }); }
    return cache[shift] = out;
  }
  function flight(s, t) { // lateral position in meters, right of the centerline > 0
    var p = PASS[passAt(t)], f = s.clamp((t - p[0]) / (p[1] - p[0]), 0, 1); f = s.lerp(f, s.ease(f), .6);
    return p[2] * SPAN * (2 * f - 1);
  }
  function ddm(m) { return m[0] - m[1]; }
  // Where the measured DDM crosses zero: a line fitted to the readings within 60 m of the centerline
  function zero(list) {
    var n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    list.forEach(function (q) { if (Math.abs(q.x) > 60) return; var y = ddm(q.y); n++; sx += q.x; sy += y; sxx += q.x * q.x; sxy += q.x * y; });
    var b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n; return -a / b;
  }
  function now(s) { // readings of this pass up to now; the newest one slides in
    var key = s.on.ref ? 'fix' : 'raw', p = PASS[passAt(s.t)], all = measure(s, s.on.shift ? SHIFT : 0), end = Math.min(s.t, p[1]), out = [];
    for (var i = Math.ceil(p[0] / HOP); i * HOP <= end; i++) out.push({ x: all[i].x, m: all[i].m, raw: all[i].raw, y: all[i][key] });
    var f = end / HOP - i + 1, a = all[i - 1], b = all[i];
    function mix(k) { return [s.lerp(a[k][0], b[k][0], f), s.lerp(a[k][1], b[k][1], f)]; }
    if (out.length) out.push({ x: s.lerp(a.x, b.x, f), m: mix('m'), raw: mix('raw'), y: mix(key) });
    return out;
  }

  ProjectSim('faa-ils', {
    label: 'a drone with a radio crosses the approach to a runway. The localizer sends a 90 hertz tone to the left and a 150 hertz tone to the right; their difference is zero on the centerline. Propellers add ripple to the measurement, and a reference tone removes it.',
    room: 8.8, duration: T, start: 2.6, still: 7.4,
    colors: {
      light: {
        bg: '#2b2c4a', sky1: '#3d4478', sky2: '#a8688f', sky3: '#f2a47c', hill: '#4c4470', land1: '#5a5f7c', land2: '#2b3c50', road: '#343748', road2: '#50506a', paint: '#e9e6f0',
        panel: '#1d2036', grid: '#4a5076', text: '#f6f2fa', dim: '#b9bdd8', tag: '#ffffff', halo: '#4a4474', a90: '#ffbf5e', b150: '#6fdcea', ref: '#c9ff9e', warn: '#ffa796', body: '#f0edf5', body2: '#a9a7c2', arm: '#55577a', pod: '#a8405c', star: 0, bad: '#b3372b'
      },
      dark: {
        bg: '#12142a', sky1: '#0d1130', sky2: '#2d2a5c', sky3: '#7a4a78', hill: '#1c1b3a', land1: '#222c40', land2: '#131e2c', road: '#1a1c2b', road2: '#2b2c42',
        panel: '#0c0e1c', grid: '#343a5c', tag: '#d9dcf2', halo: '#171a3c', star: 1, bad: '#ff9484'
      }
    },
    tag: 'tr',
    controls: [
      { id: 'ref', text: 'Ref. tone', title: 'Use the reference tone to remove the propeller ripple', color: 'ref' },
      { id: 'shift', text: 'Beam shift', title: 'Turn the localizer beams slightly off the runway centerline', on: false, color: 'a90' }
    ],
    init: function (s) {
      var r = s.rand(5); s.stars = []; for (var i = 0; i < 46; i++) s.stars.push([r(), r(), r()]);
      measure(s, 0);
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, u = Math.max(.62, s.u), sh = Math.round(h * .6), hz = sh * .3, cx = w / 2, edge = Math.max(44, 44 * u), i, q, z;
      var px = (w / 2 - edge - 6 * u) / SPAN, gh = sh * .56, zl = 5.4, t = s.t, list = now(s), x = flight(s, t), shift = s.on.shift ? SHIFT : 0;
      function G(X, z) { return [cx + X * px / z, hz + gh / z]; } // ground point: meters aside, distance (1 = under the drone)
      function strip(x0, x1, z0, z1, c) { s.shape([G(x0, z0), G(x1, z0), G(x1, z1), G(x0, z1)], c); }
      var gr = g.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, C.sky1); gr.addColorStop(.6, C.sky2); gr.addColorStop(1, C.sky3); s.box(0, 0, w, hz + 1, 0, gr);
      if (C.star) s.stars.forEach(function (q) { s.alpha(.25 + .6 * q[2] * (.75 + .25 * Math.sin(t * 1.5 + q[0] * 40)), function () { s.dot(q[0] * w, q[1] * hz * .75, .5 + .7 * q[2], '#fff'); }); });
      // far hills, ground
      g.fillStyle = C.hill; g.beginPath(); g.moveTo(0, hz + 1); for (i = 0; i <= 24; i++) g.lineTo(i / 24 * w, hz - sh * (.098 + .026 * Math.sin(i * .42 + 3.6) + .009 * Math.sin(i * 1.9))); g.lineTo(w, hz + 1); g.fill();
      gr = g.createLinearGradient(0, hz, 0, sh); gr.addColorStop(0, C.land1); gr.addColorStop(1, C.land2); s.box(0, hz, w, sh - hz, 0, gr);

      // runway: surface, markings, lights
      var A = G(0, 1.12), B = G(0, 4.7); gr = g.createLinearGradient(0, B[1], 0, A[1]); gr.addColorStop(0, C.road2); gr.addColorStop(1, C.road); strip(-30, 30, 1.12, 4.7, gr);
      s.alpha(.85, function () {
        for (i = 0; i < 8; i++) { q = -26 + i * 6.8 + (i > 3 ? 2 : 0); strip(q, q + 3.6, 1.17, 1.3, C.paint); }
        for (z = 1.5; z < 4.4; z *= 1.22) strip(-1.1, 1.1, z, z * 1.1, C.paint);
      });
      for (z = 1.12; z < 4.8; z *= 1.14) [-33, 33].forEach(function (X) { var q = G(X, z); s.glow(q[0], q[1], 7 * u / z, '#ffe9b0', .5); s.dot(q[0], q[1], Math.max(.7, 1.9 * u / z), '#fff3cf'); });
      for (i = -4; i <= 4; i++) { q = G(i * 7.6, 1.1); s.glow(q[0], q[1], 5 * u, '#7dffb0', .45); s.dot(q[0], q[1], 1.5 * u, '#a8ffca'); }
      [1.0, .9, .82].forEach(function (z) { for (var i = -2; i <= 2; i++) { var q = G(i * 4.5, z); if (q[1] < sh) s.dot(q[0], q[1], 1.4 * u, '#fff3cf'); } });

      // the two lobes: distance from the array grows with the lobe gain; arcs run outward, closer together for 150 Hz
      var L = G(0, zl), foot = hz + gh * .98;
      function ray(th, r) { var X = (th + shift) / DEG * DIST; return [L[0] + r * X * px, L[1] + r * (foot - L[1]) * (1 - .01 * th * th)]; }
      [[-1, C.a90, .2], [1, C.b150, .12]].forEach(function (b) {
        var path = [L], R = function (th) { return 1.06 * Math.pow(gain(th, b[0]), 3); };
        for (var th = -7; th <= 7.01; th += .35) path.push(ray(th, R(th)));
        g.save(); g.beginPath(); path.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.closePath();
        var gl = g.createLinearGradient(0, L[1], 0, foot); gl.addColorStop(0, b[1]); gl.addColorStop(1, 'transparent');
        g.globalAlpha = .2; g.fillStyle = b[1]; g.fill(); g.globalAlpha = .35; g.fillStyle = gl; g.fill(); g.globalAlpha = .8; g.strokeStyle = b[1]; g.lineWidth = 1.3; g.stroke(); g.clip();
        for (var r = (t * .16) % b[2]; r < 1.1; r += b[2]) { g.globalAlpha = .55 * (1 - r * .6); var arc = []; for (th = -6; th <= 6; th += 1) arc.push(ray(th, r)); s.line(arc, b[1], 1.2 + r); }
        g.restore();
      });

      // localizer array at the far end, and the small mast of the reference tone
      var aw = 24 * u, ah = 11 * u; s.box(L[0] - aw, L[1] - 2 * u, aw * 2, 2.4 * u, 1, C.arm);
      for (i = -3; i <= 3; i++) { s.line([[L[0] + i * 7.4 * u, L[1]], [L[0] + i * 7.4 * u, L[1] - ah]], '#f3eef4', 1.5 * u); s.dot(L[0] + i * 7.4 * u, L[1] - ah, 1.7 * u, '#ff8d7a'); }
      var M = [L[0] + 42 * u, L[1] - 15 * u]; s.line([[M[0], L[1] + 1], M], C.body2, 1.8 * u); s.dot(M[0], M[1], 2.4 * u, s.on.ref ? C.ref : C.arm);

      // drone
      var v = (flight(s, t + .05) - flight(s, t - .05)) / .1, dx = cx + x * px, dy = hz + gh * .5 + 2.2 * u * Math.sin(t * 1.7), k = 1.3 * u;
      if (s.on.ref) { var to = [dx, dy - 5 * k]; s.alpha(.45, function () { s.line([M, to], C.ref, 1.2); }); s.glow(M[0], M[1], 12 * u, C.ref, .5); s.packets([M, to], C.ref, t * 1.4, 22 * u, 1.9 * u); }
      var gnd = G(x, 1); g.save(); g.translate(gnd[0], gnd[1]); g.scale(1, .22); s.glow(0, 0, 34 * u, '#000', .5); g.restore();

      // chart under the scene: DDM against lateral position, so the point stays right below the drone
      s.box(0, sh, w, h - sh, 0, C.panel);
      var y0 = sh + (h - sh) * .52, hy = (h - sh) * .4, Y = function (d) { return y0 - s.clamp(d / .22, -1.12, 1.12) * hy; }, XX = function (X) { return cx + X * px; };
      s.line([[cx, sh + 8], [cx, h - 8]], C.grid, 1, [2, 4]); s.line([[XX(-SPAN), y0], [XX(SPAN), y0]], C.grid, 1.2);
      s.line([[dx, dy + 14 * k], [dx, h - 8]], C.dim, 1, [1.5, 4]);
      var fade = 1 - s.ramp(t, PASS[0][1] + .6, 10.4) * (t < 10.4 ? 1 : 0), last = list[list.length - 1];
      s.alpha(fade, function () {
        if (list.length > 1) {
          if (s.on.ref) s.alpha(.5, function () { s.line(list.map(function (q) { return [XX(q.x), Y(ddm(q.raw))]; }), C.warn, 1); });
          s.line(list.map(function (q) { return [XX(q.x), Y(ddm(q.y))]; }), s.on.ref ? C.ref : C.warn, s.on.ref ? 2.4 : 1.8);
          s.glow(XX(last.x), Y(ddm(last.y)), 10 * u, s.on.ref ? C.ref : C.warn, .6); s.dot(XX(last.x), Y(ddm(last.y)), 3.6 * u, '#fff');
        }
        var p = PASS[passAt(t)], a = s.ramp(x * p[2], 60, 72);
        if (a && list.length > 1) s.alpha(a, function () { // where the difference is zero
          var z0 = zero(list), off = Math.round(Math.abs(z0)), bad = off > 8; g.strokeStyle = bad ? C.warn : '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(XX(z0), y0, 5.5 * u, 0, 6.2832); g.stroke();
          s.text(bad ? 'zero ' + off + ' m ' + (z0 > 0 ? 'right' : 'left') : 'zero on centerline', XX(-SPAN) + 4, h - 12, bad ? C.warn : C.text, { halo: C.panel });
        });
      });
      if (!s.small) { s.text(s.on.ref ? 'corrected' : 'with ripple', XX(SPAN) - 4, sh + 13, s.on.ref ? C.ref : C.warn, { align: 'right', halo: C.panel }); if (s.on.ref) s.text('with ripple', XX(SPAN) - 4, sh + 27, C.warn, { align: 'right', halo: C.panel }); }

      // strength of the two tones, at the sides
      var m = (last || { y: tones(x, shift) }).y;
      [[8 * u, C.a90, '90 Hz', m[0], 'left'], [w - 8 * u, C.b150, '150 Hz', m[1], 'right']].forEach(function (b) {
        var bw = 11 * u, bx = b[4] === 'left' ? b[0] : b[0] - bw, by = sh + 24, bh = h - by - 9, f = s.clamp(b[3] / .4, .03, 1) * bh;
        s.box(bx, by, bw, bh, 3, C.grid); s.box(bx, by + bh - f, bw, f, 3, b[1]); s.text(b[2], b[0], sh + 13, b[1], { align: b[4] });
      });

      // the drone on top of everything
      g.save(); g.translate(dx, dy); g.rotate(s.clamp(v * .0042, -.16, .16));
      [[-17, -6, .8], [17, -6, .8], [-25, 1, 1], [25, 1, 1]].forEach(function (a, i) {
        var ax = a[0] * k, ay = a[1] * k, rr = 13 * k * a[2], spin = t * 7 * (i % 2 ? 1 : -1) + i;
        s.line([[0, 0], [ax, ay + 2 * k]], C.arm, 3.4 * k * a[2]); s.box(ax - 2.2 * k, ay - 2 * k, 4.4 * k, 6 * k, 2 * k, C.body2);
        g.fillStyle = 'rgba(255,255,255,.26)'; g.beginPath(); g.ellipse(ax, ay - 3 * k, rr, 3.4 * k * a[2], 0, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = .9; g.stroke();
        s.line([[ax - Math.cos(spin) * rr, ay - 3 * k - Math.sin(spin) * 3 * k], [ax + Math.cos(spin) * rr, ay - 3 * k + Math.sin(spin) * 3 * k]], 'rgba(255,255,255,.75)', 1.2 * k);
      });
      s.box(-10 * k, -5 * k, 20 * k, 11 * k, 5 * k, C.body); s.box(-10 * k, 1 * k, 20 * k, 5 * k, 3 * k, C.body2);
      s.box(-6.5 * k, 6 * k, 13 * k, 8 * k, 2.4 * k, C.pod); s.line([[0, -5 * k], [0, -14 * k]], '#f3eef4', 1.4 * k); s.dot(0, -14 * k, 1.8 * k, s.on.ref ? C.ref : '#f3eef4');
      s.dot(-25 * k, 5.5 * k, 1.7 * k, '#ff6b6b'); s.dot(25 * k, 5.5 * k, 1.7 * k, '#6bf0a0'); g.restore();

      s.text('localizer', L[0] - aw - 6 * u, L[1] - 9 * u, '#fff', { align: 'right', halo: C.halo });
      if (s.on.ref && !s.small) s.text('reference tone', M[0] - 4 * u, M[1] - 12 * u, C.ref, { halo: C.halo });
    },
    read: function (s) {
      var l = now(s), q = l[l.length - 1]; if (!q) return { value: 'DDM …', note: 'difference of the two tones' };
      var d = ddm(q.y), e = 0, n = Math.min(50, l.length); l.slice(-50).forEach(function (r) { var k = ddm(r.y) - ddm(r.m); e += k * k / n; });
      var rough = Math.sqrt(e) > .012;
      return { value: 'DDM ' + Math.abs(d).toFixed(3), note: rough ? 'propeller ripple' : Math.abs(d) < .012 ? 'tones equal: on course' : d > 0 ? '90 Hz stronger: left' : '150 Hz stronger: right', low: rough };
    }
  });
})();
