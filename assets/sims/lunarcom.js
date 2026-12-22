// LunarCom: a rover's data comes down from the Moon on a narrow laser, or on a wide, slower radio link when clouds block the light.
// Model: the cloud water L on a path is a sum of Gaussian puffs that drift with the wind and swell a little; the laser loses
// A_OPT * L dB (blocked above MARGIN), while radio passes. Data needs D = 1.28 s from the Moon (the real light time), and so
// does a "switch" command going up: a station that only reacts to the fade loses a full round trip of data. The radio beacon
// comes in on a path upwind: the cloud water it sees (here taken as known exactly) is what the laser meets H seconds later,
// so the same loss rule, plus a guard time, gives the forecast; the papers learn this step from data. Everything is a
// function of time; sizes are not to scale.
(function () {
  var D = 1.28, DUR = 25, DT = .02, PRE = 6, A_OPT = 40, MARGIN = 6, WIND = .077, GUARD = .4, RATE = 8, SLOW = 3, BIN = .4;
  var P = [.36, .8], R = [.64, .16], B = [.09, .24], CY = .47, FC = (CY - R[1]) / (P[1] - R[1]), E = (1 - FC) * D;   // station, relay, beacon satellite, cloud height
  function at(a, y) { return P[0] + (a[0] - P[0]) * (P[1] - y) / (P[1] - a[1]); }   // where the path from the station to a crosses height y
  var H = (at(R, CY) - at(B, CY)) / WIND;                                          // warning time the beacon gives
  var PUFFS = [];                                                                    // x at t = 0, height, radius (share of the width), swelling
  [[7.2, [[-.062, .012, .042], [-.022, -.03, .056], [.03, -.012, .05], [.07, .014, .036]]],
   [17.6, [[-.15, .016, .042], [-.1, -.018, .06], [-.035, -.045, .07], [.04, -.03, .066], [.1, -.008, .056], [.152, .018, .04]]]].forEach(function (c) {
    c[1].forEach(function (p, i) { PUFFS.push({ dx: p[0], x: at(R, CY) - WIND * c[0] + p[0], y: CY + p[1], r: p[2], k: i * 1.7 + c[0] }); });
  });
  function swell(p, t) { return p.r * (1 + .06 * Math.sin(t * .7 + p.k)); }
  function water(a, t) { var L = 0; PUFFS.forEach(function (p) { var d = (p.x + WIND * t - at(a, p.y)) / swell(p, t) / .62; if (d * d < 12) L += Math.exp(-d * d); }); return L; }
  // tables over time: laser blocked at the cloud, beacon dimmed by a cloud, and the forecast "the laser will be blocked when data sent after this command arrives"
  var N = Math.round((DUR + 2 * PRE) / DT), loss = [], warn = [], ahead = [], i, k, g = Math.round(GUARD / DT);
  function ix(t) { return Math.max(0, Math.min(N - 1, Math.round((t + PRE) / DT))); }
  for (i = 0; i < N; i++) { loss[i] = A_OPT * water(R, i * DT - PRE); warn[i] = A_OPT * water(B, i * DT - PRE); }
  for (i = 0; i < N; i++) for (k = ix(i * DT - PRE + 2 * D - E - H) - g, ahead[i] = false; k <= ix(i * DT - PRE + 2 * D - E - H) + g; k++) if (warn[k] > MARGIN) ahead[i] = true;
  function blocked(t) { return loss[ix(t)] > MARGIN; }
  function command(on, t) { return on.radio && (on.pred ? ahead[ix(t)] : blocked(t - E)) ? 'radio' : 'laser'; }   // what the station asks for at time t
  function sent(on, t) { return command(on, t - D); }                                                              // what the relay uses at time t
  function got(on, t) { return sent(on, t - D) === 'radio' ? 'radio' : blocked(t - E) ? 'lost' : 'laser'; }          // what arrives at the station at time t
  function lost(on, t) { for (var n = 0, k = 0; k / RATE <= t; k++) if (got(on, k / RATE) === 'lost') n++; return n; }
  var seed = 11, stars = [], lights = [];
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  for (i = 0; i < 90; i++) stars.push([rnd(), rnd(), .4 + rnd() * .8, .25 + rnd() * .6]);
  for (i = 0; i < 46; i++) { g = rnd() * 6.2832; k = Math.sqrt(rnd()) * .9; lights.push([.36 + .2 * k * Math.cos(g), .055 * k * Math.sin(g), .5 + rnd() * .7]); }

  function fade(color, a) { return color + ('0' + Math.round(a * 255).toString(16)).slice(-2); }   // '#rrggbb' made see-through

  ProjectSim('lunarcom', {
    label: 'a rover on the Moon sends data to a station on Earth by laser. A radio beacon sees clouds coming, so the data moves to the radio link before the clouds block the laser, and goes back to the laser when the sky clears.',
    room: 5.1, duration: DUR, start: 2.4, still: 18,
    colors: {
      light: { bg: '#1d2750', sky: '#33407a', earth: '#2f6f9f', deep: '#17375f', land: '#3f8a7c', air: '#8fd0ff', cloud: '#eef1fb', shade: '#a9b3d6', moon: '#d9d3c6', crater: '#bdb5a6', edge: '#8d8779', metal: '#dfe5f3', panel: '#5b86d6', text: '#f5f3ec', dim: '#c3cbe6', laser: '#ffc15a', radio: '#74e0d2', beacon: '#d3b5ff', predDot: '#8a5cc9', radioDot: '#1f8f82', lost: '#ff9a8c', strip: '#111a38', bad: '#c0362c' },
      dark: { bg: '#080c1c', sky: '#172044', earth: '#1f5279', deep: '#0c2240', land: '#2b6a60', air: '#6fb6ea', cloud: '#cdd3e8', shade: '#818bb0', moon: '#c4beb1', crater: '#a59e90', strip: '#060a18', predDot: '#d3b5ff', radioDot: '#74e0d2', bad: '#ff8a7a' }
    },
    tag: 'tl',
    controls: [{ id: 'pred', text: 'Prediction', title: 'Use the radio beacon to see clouds coming', color: 'predDot' }, { id: 'radio', text: 'Radio link', title: 'Allow switching from laser to radio', color: 'radioDot' }],
    draw: function (s) {
      var c = s.ctx, C = s.C, w = s.w, h = s.h, t = s.t, on = s.on, m = s.clamp(s.u, .74, 1.35), strip = s.clamp(h * .2, 44, 74), S = h - strip, narrow = w < 400;
      function pt(a) { return [a[0] * w, a[1] * S]; }
      function glow(x, y, r, color, a) { var q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, fade(color, a)); q.addColorStop(1, fade(color, 0)); s.dot(x, y, r, q); }
      function place(a, turn, fn) { c.save(); c.translate(a[0], a[1]); c.rotate(turn); c.scale(m, m); fn(); c.restore(); }   // draw a small object at a, in its own units
      function on2(a, b, f) { return [s.lerp(a[0], b[0], f), s.lerp(a[1], b[1], f)]; }
      var p = pt(P), r = pt(R), b = pt(B), hit = on2(r, p, FC), now = got(on, t), py = -99, j, f, q;

      // space, stars, Moon
      q = c.createLinearGradient(0, 0, 0, S); q.addColorStop(0, C.bg); q.addColorStop(1, C.sky); c.fillStyle = q; c.fillRect(0, 0, w, h);
      stars.forEach(function (a) { s.alpha(a[3], function () { s.dot(a[0] * w, a[1] * S * .85, a[2] * m, C.text); }); });
      var mr = Math.min(.115 * w, .21 * S), mx = .965 * w - mr, my = .4 * S;
      glow(mx, my, mr * 1.7, C.moon, .22); s.dot(mx, my, mr, C.moon);
      c.save(); c.beginPath(); c.arc(mx, my, mr, 0, 6.2832); c.clip();
      [[-.35, .2, .2], [.3, -.15, .26], [.1, .55, .17], [-.62, -.2, .12], [.62, .42, .12], [-.1, -.35, .1]].forEach(function (a) { s.dot(mx + a[0] * mr, my + a[1] * mr, a[2] * mr, C.crater); });
      q = c.createRadialGradient(mx - mr * .5, my - mr * .5, mr * .5, mx - mr * .3, my - mr * .3, mr * 1.5); q.addColorStop(0, 'rgba(12,16,40,0)'); q.addColorStop(1, 'rgba(12,16,40,.75)'); c.fillStyle = q; c.fillRect(mx - mr, my - mr, 2 * mr, 2 * mr); c.restore();
      var ra = -1.95, rv = [mx + Math.cos(ra) * (mr + 7 * m), my + Math.sin(ra) * (mr + 7 * m)];
      s.line([rv, r], C.dim, 1, [2, 4]); s.packets([rv, r], C.text, t * 1.6, 15 * m, 1.6 * m);

      // beacon: a thin radio path upwind of the laser; a cloud on it gives the warning
      var seen = on.pred && warn[ix(t)] > MARGIN, bh = on2(b, p, (CY - B[1]) / (P[1] - B[1]));
      // radio beam: wide, with wavefronts. Each point of the path shows what the relay was sending when it left
      function cone(f, o) { var x = on2(r, p, f), k = (4 + 62 * f) * m * o; return [x[0] + k, x[1] + k * .3]; }
      function runs() { var out = [], a = null; for (var j = 0; j <= 50; j++) { var y = sent(on, t - j / 50 * D) === 'radio'; if (y && a == null) a = j / 50; if (a != null && (!y || j === 50)) { out.push([a, y ? 1.3 : j / 50]); a = null; } } return out; }
      runs().forEach(function (a) {
        s.alpha(.28, function () { s.shape([cone(a[0], -1), cone(a[0], 1), cone(a[1], 1), cone(a[1], -1)], C.radio); });
        for (f = (t / D) % .125; f < 1.1; f += .125) if (f >= a[0] && f <= a[1]) wave(f);
      });
      function wave(f) { var x = on2(r, p, f + .035), l = cone(f, -.92), e = cone(f, .92); s.alpha(.75, function () { c.strokeStyle = C.radio; c.lineWidth = 1.5 * m; c.lineCap = 'round'; c.beginPath(); c.moveTo(l[0], l[1]); c.quadraticCurveTo(x[0], x[1] + 6 * m, e[0], e[1]); c.stroke(); }); }
      // laser: thin and bright; below the clouds only what gets through
      [[7, .25], [1.9, 1]].forEach(function (a) {
        q = c.createLinearGradient(r[0], r[1], p[0], p[1]);
        for (j = 0; j <= 60; j++) { f = j / 60; q.addColorStop(f, fade(C.laser, sent(on, t - f * D) !== 'laser' ? 0 : f < FC ? a[1] : a[1] * Math.pow(10, -loss[ix(t - (f - FC) * D)] / 20))); }
        s.line([r, p], q, a[0] * m);
      });

      // Earth with its air, land and the lights of towns
      var er = 1.25 * w, ex = .42 * w, ey = p[1] + 11 * m + er; c.save();
      q = c.createRadialGradient(ex, ey, er * .985, ex, ey, er + 26 * m); q.addColorStop(.25, fade(C.air, .45)); q.addColorStop(1, fade(C.air, 0)); s.dot(ex, ey, er + 26 * m, q);
      q = c.createLinearGradient(0, ey - er, 0, h); q.addColorStop(0, C.earth); q.addColorStop(1, C.deep); s.dot(ex, ey, er, q); c.beginPath(); c.arc(ex, ey, er, 0, 6.2832); c.clip();
      c.fillStyle = C.land; [[.36, .0, .2, .055], [.5, .05, .13, .05], [.82, .13, .14, .045], [.07, .13, .1, .05]].forEach(function (a) { c.beginPath(); c.ellipse(a[0] * w, ey - er + a[1] * w + 9 * m, a[2] * w, a[3] * w, .06, 0, 6.2832); c.fill(); });
      lights.forEach(function (a) { s.alpha(.55, function () { s.dot(a[0] * w, ey - er + a[1] * w + 9 * m, a[2] * m, '#ffe2a0'); }); }); c.restore();

      if (on.pred) { s.alpha(.85, function () { s.line([b, p], C.beacon, 1.2 * m, [1, 5 * m]); }); s.packets([b, p], C.beacon, t * .8, 46 * m, 1.9 * m); }
      // station: a dish for radio and a dome for the laser
      var x = p[0], y = p[1] + 13 * m;
      place([x, y], 0, function () {
        s.dot(0, -8, 9, C.metal); s.box(-25, -8, 46, 9, 2, C.metal); s.alpha(.35, function () { s.box(-25, -3, 46, 4, 2, C.deep); }); s.line([[1, -10], [4, -16]], C.deep, 3);
        s.line([[-18, -8], [-18, -14]], C.metal, 2.4); c.translate(-18, -17); c.rotate(.5); c.fillStyle = C.metal; c.beginPath(); c.arc(0, -5, 8, .25, Math.PI - .25); c.closePath(); c.fill(); s.line([[0, 0], [0, -8]], C.metal, 1.2);
      });
      if (now !== 'lost') glow(x + 3 * m, y - 16 * m, 17 * m, C[now], .55);

      // clouds: shade, body, light from above
      var puffs = PUFFS.map(function (a) { var x = a.x - a.dx + WIND * t, k = 1 - s.ramp(x, .68, .9); return [(x + a.dx * k) * w, s.lerp(CY, a.y, k) * S, swell(a, t) * w * .86 * k]; }).filter(function (a) { return a[0] > -.1 * w && a[2] > .5; });   // past the laser a cloud dissolves
      s.alpha(.96, function () { puffs.forEach(function (a) { s.dot(a[0], a[1] + a[2] * .16, a[2], C.shade); }); puffs.forEach(function (a) { s.dot(a[0], a[1] - a[2] * .05, a[2] * .95, C.cloud); }); });
      puffs.forEach(function (a) { q = c.createLinearGradient(0, a[1] - a[2], 0, a[1] + a[2] * .5); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(1, 'rgba(255,255,255,0)'); s.dot(a[0], a[1] - a[2] * .1, a[2] * .86, q); });
      if (seen) { glow(bh[0], bh[1], 20 * m, C.beacon, .8); s.dot(bh[0], bh[1], 4 * m, '#6b3fb5'); c.strokeStyle = '#6b3fb5'; c.lineWidth = 1.6; c.beginPath(); c.arc(bh[0], bh[1], 8 * m, 0, 6.2832); c.stroke(); }
      if (blocked(t) && sent(on, t - FC * D) === 'laser') glow(hit[0], hit[1] - 5 * m, 22 * m, C.laser, .9);

      // packets: many on the laser, few on radio; those that meet a cloud are lost there
      for (k = Math.floor(t * RATE); k > (t - 2.2 * D) * RATE; k--) {
        var ts = k / RATE, kind = sent(on, ts), z = ((k * 37) % 17) / 17 - .5; f = (t - ts) / D; var gone = kind === 'laser' && blocked(ts + FC * D);
        if (kind === 'radio') { if (k % SLOW === 0 && f < 1) { q = on2(r, p, f); s.dot(q[0], q[1], 3.6 * m, C.bg); s.dot(q[0], q[1], 2.8 * m, C.radio); } }
        else if (f < (gone ? FC : 1)) { q = on2(r, p, f); s.dot(q[0], q[1], 2.5 * m, '#fff3d6'); }
        else if (gone && f < FC + .6) { q = (f - FC) / .6; var a = hit[0] + z * 66 * m * s.ease(q), o = hit[1] - 8 * m - Math.sin(q * 2.6) * 16 * m, d = 3 * m; s.alpha(1 - q * q, function () { [d, -d].forEach(function (e) { s.line([[a - d, o - e], [a + d, o + e]], '#c0281c', 2); }); }); }
      }
      // the station's command going up to the relay
      for (k = 0; k < 64; k++) { var tc = t - k / 64 * D; if (command(on, tc) !== command(on, tc - D / 64)) { q = on2(p, r, k / 64); py = q[1] + 10 * m; pill('to ' + command(on, tc), q[0] + (s.small ? 30 : 42) * m, q[1] + 10 * m, C[command(on, tc)]); s.dot(q[0], q[1], 4.6 * m, C.text); s.dot(q[0], q[1], 2.8 * m, C[command(on, tc)]); break; } }
      function pill(str, x, y, color) { c.font = '600 ' + (s.small ? 10 : 11) + 'px "Noto Sans", system-ui, sans-serif'; var l = c.measureText(str).width + 14; x = s.clamp(x, l / 2 + 6, w - l / 2 - 6); s.box(x - l / 2 - 1, y - 10, l + 2, 20, 10, color); s.box(x - l / 2, y - 9, l, 18, 9, C.strip); s.text(str, x, y + .5, color, { align: 'center' }); }

      // relay, beacon satellite, rover
      function sat(a, turn, color) { place(a, turn, function () { s.box(-17, -3.5, 34, 7, 1.5, C.panel); [-11.5, 11.5].forEach(function (x) { s.line([[x, -3.5], [x, 3.5]], C.metal, .8); }); s.box(-5.5, -6, 11, 12, 2.5, C.metal); s.dot(0, 6, 2.6, color); }); }
      sat(r, -.5, C.laser); if (on.pred) sat(b, .5, C.beacon);
      place(rv, ra + Math.PI / 2, function () { s.box(-8, -3, 16, 5, 2, C.metal); s.line([[3, -3], [3, -9]], C.metal, 1.6); s.box(0, -12, 6, 4, 1.5, C.metal); [-6, 0, 6].forEach(function (x) { s.dot(x, 4, 2.7, C.edge); }); });

      // labels
      s.text('relay', r[0] - 20 * m, r[1] - 4 * m, C.text, { align: 'right' }); s.text('rover', Math.min(w - 8, rv[0] + 44 * m), rv[1] - (narrow ? 13 : 7) * m, C.text, { align: 'right' });
      if (on.pred) s.text('beacon', Math.max(8, b[0] - 20 * m), b[1] - 17 * m, C.beacon); s.text('station', x + 28 * m, y - 2 * m, C.text, { halo: C.deep });
      var up = sent(on, t - .1); q = on2(r, p, .16); if (narrow || Math.abs(q[1] + 3 * m - py) > 19) s.text(up, q[0] + (narrow ? -19 : up === 'radio' ? 22 : 12) * m, q[1] + 3 * m, C[up], { size: narrow ? 11 : 13, weight: 700, align: narrow ? 'right' : 'left' });
      if (seen) pill('cloud ahead', bh[0] - 8 * m, bh[1] + .17 * S, C.beacon);

      // what has arrived, bar by bar, with the beacon's forecast ahead of now
      var n = Math.round(DUR / BIN), X = 10, W = w - 20, bw = W / n, y0 = h - 9, bh2 = strip - 29, run = 0;
      s.box(0, S, w, strip, 0, C.strip); s.text('data received', X, S + 11, C.dim); s.line([[X, y0 + 2], [X + W, y0 + 2]], C.dim, 1);
      for (k = 0; k < n && k * BIN < t; k++) {
        var st = got(on, (k + .5) * BIN), hh = st === 'laser' ? 1 : st === 'radio' ? .34 : 0, part = s.clamp((t - k * BIN) / BIN, 0, 1);
        if (hh) s.box(X + k * bw + .6, y0 - bh2 * hh * part, bw - 1.2, bh2 * hh * part, 1.5, C[st]); else s.box(X + k * bw + .6, y0 - 2.5, bw - 1.2, 2.5, 1, C.lost);
        if (st === 'lost') run++; if (run && (st !== 'lost' || k === n - 1 || (k + 1) * BIN >= t)) { if (run * bw > 24) s.text('lost', X + (k + (st === 'lost' ? 1 : 0) - run / 2) * bw, y0 - 11, C.lost, { align: 'center' }); run = 0; }
      }
      if (on.pred) {
        var pts = []; for (f = t; f <= Math.min(t + H - .1, DUR); f += .1) pts.push([X + f / DUR * W, y0 - bh2 * Math.max(.02, Math.pow(10, -warn[ix(f - H - E)] / 20))]);
        if (pts.length > 1) s.line(pts, C.beacon, 1.6, [3, 4]); s.text('forecast', w - 10, S + 11, C.beacon, { align: 'right' }); s.line([[w - 78 * (s.small ? .92 : 1), S + 11], [w - 62 * (s.small ? .95 : 1), S + 11]], C.beacon, 1.6, [3, 4]);
      }
    },
    read: function (s) { var a = got(s.on, s.t), n = lost(s.on, s.t); return { value: a === 'lost' ? 'No data' : a === 'laser' ? 'On laser' : 'On radio', note: n + ' packets lost', low: a === 'lost' }; }
  });
})();
