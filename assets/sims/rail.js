// Intelligent track transitions: an optical fiber along the rail sees the weak spot that grows where a bridge meets its embankment.
// Model: the rail is a beam on an elastic foundation, EI w'''' + k(x) (w - g(x))+ = q + axle loads, solved by finite differences at
// every step. The support k is about five times stiffer on the bridge; it only pushes (the + sign), so the rail hangs over a gap.
// Fiber strain at the rail foot = -z w'', averaged over the fiber's 0.75 m gauge length. Ballast settles by dg/dt = A f(x) p^2, with p
// the pressure on it and f largest in the fill beside the bridge; tamping brings g back to 0. Axles are quasi-static, the constants are
// illustrative, and vertical movement is drawn about 70 times too large. Strain is given relative to a new track (g = 0).
(function () {
  var DX = .15, X0 = -21, N = 241, EI = 6.4e6, Z = .08, Q = 3e3, A = .0024, V = 12, HEAD = -14.5, ALERT = 1.7, WEAK = -1.8, NEAR = 100;   // m, N, s
  var SLOT = 5.6, SLOTS = 5, IN = 1.7, WORK = 3.7;                                          // each slot is one train or one repair
  var k = [], soft = [], load = [], g = [], touch = [], w = [], eps = [], d = [], e = [], c = [], y = [], ref = 1, i;
  for (i = 0; i < N; i++) { var x0 = X0 + i * DX, f0 = Math.max(0, Math.min(1, (x0 + .4) / .8)); f0 *= f0 * (3 - 2 * f0); k[i] = 25e6 + 105e6 * f0; soft[i] = (1 - f0) * (.05 + Math.exp(-Math.pow((x0 + 1.9) / 1.15, 2))); }
  // vehicles: middle (behind the head of the train), length, distance between bogies, axle spacing, load per axle
  var TRAIN = [{ m: -6.2, l: 12.4, b: 7.6, a: 2.2, p: 16e4, loco: 1 }, { m: -18, l: 9.6, b: 6, a: 1.8, p: 15e4 }, { m: -28.4, l: 9.6, b: 6, a: 1.8, p: 15e4 }], TAMPER = [{ m: 0, l: 10, b: 7.6, a: 1.4, p: 5e4, tamper: 1 }];

  function solve(cars, head) {
    var a = EI / Math.pow(DX, 4), it, i, j, n;
    for (i = 0; i < N; i++) load[i] = Q;
    cars.forEach(function (v) { [-1, 1].forEach(function (b) { [-1, 1].forEach(function (q) { var f = (head + v.m + b * v.b / 2 + q * v.a / 2 - X0) / DX, i = Math.floor(f); if (i >= 0 && i < N - 1) { load[i] += v.p * (1 - f + i) / DX; load[i + 1] += v.p * (f - i) / DX; } }); }); });
    for (it = 0; it < 10; it++) {                                                            // repeat until it is settled where the rail touches its support
      for (i = 0; i < N; i++) {
        var end = i < 1 || i > N - 2, s = touch[i] ? k[i] : 0, p1 = i ? e[i - 1] : 0, p2 = i > 1 ? c[i - 2] : 0;
        d[i] = (end ? 1 : i < 2 || i > N - 3 ? 5 : 6) * a + s - (i ? p1 * p1 * d[i - 1] : 0) - (i > 1 ? p2 * p2 * d[i - 2] : 0);
        e[i] = ((i < 1 || i > N - 3 ? -2 : -4) * a - (i ? c[i - 1] * d[i - 1] * p1 : 0)) / d[i]; c[i] = a / d[i];
        y[i] = load[i] + s * g[i] - (i ? p1 * y[i - 1] : 0) - (i > 1 ? p2 * y[i - 2] : 0);
      }
      for (i = N - 1; i >= 0; i--) w[i] = y[i] / d[i] - (i < N - 1 ? e[i] * w[i + 1] : 0) - (i < N - 2 ? c[i] * w[i + 2] : 0);
      for (n = i = 0; i < N; i++) if ((w[i] > g[i]) !== touch[i]) { touch[i] = !touch[i]; n++; }
      if (!n) break;
    }
    for (i = 0; i < N; i++) { eps[i] = 0; if (i > 2 && i < N - 3) for (j = i - 2; j <= i + 2; j++) eps[i] -= Z * (w[j - 1] - 2 * w[j] + w[j + 1]) / DX / DX / 5 / ref; }
  }
  function fresh() { for (var i = 0; i < N; i++) { g[i] = 0; touch[i] = true; } }
  function at(arr, x) { var f = Math.max(0, Math.min(N - 1.001, (x - X0) / DX)), i = Math.floor(f); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); }
  function near(arr) { var m = 0; for (var i = NEAR; i < NEAR + 45; i++) m = Math.max(m, arr[i]); return m; }   // peak within a few meters of the joint
  fresh(); var top = 0; for (var h0 = -8; h0 < 34; h0 += .3) { solve(TRAIN, h0); top = Math.max(top, near(eps)); } ref = top;

  var cars, head, slot, env, part, old, peak, flag, work, stones;                                   // flag: 0 none, 1 weak spot found, 2 being repaired, 3 repaired
  function mix(a, b, f) { var o = '#'; for (var i = 1; i < 7; i += 2) { var p = parseInt(a.substr(i, 2), 16), q = parseInt(b.substr(i, 2), 16); o += ('0' + Math.round(p + (q - p) * f).toString(16)).slice(-2); } return o; }
  function heat(C, v) { v = Math.max(0, Math.min(1, (v - .8) / (ALERT - .8))); return v < .5 ? mix(C.fiber, C.warm, v * 2) : mix(C.warm, C.hot, v * 2 - 1); }

  ProjectSim('rail', {
    label: 'trains run from an embankment onto a bridge. An optical fiber along the rail shows the strain under each axle. With every train the ballast beside the bridge settles a little more and the strain there grows, until the weak spot is flagged and repaired. With the fiber off, the dip grows unseen.',
    room: 7.5, duration: SLOT * SLOTS, start: .7, still: 2 * SLOT + 1.78,
    colors: {
      light: { bg: '#f3efe4', sky1: '#a9d3e6', sky2: '#fdeccb', sun: '#fff8e0', hill1: '#b5cfc0', hill2: '#8fb59b', water1: '#86bccb', water2: '#4f8fa6', soil1: '#ad8158', soil2: '#775033', fill: '#cda577', stone: '#8b8a86', stone2: '#c3c0b8', gap: '#2a1c14', tie: '#5b4030', steel: '#4c525c', steel2: '#8a2f3f', deck: '#6b2231', wall: '#d9d2c4', wall2: '#b3aa99', loco: '#8d2638', loco2: '#f2d9a0', car: '#2f6f78', car2: '#235159', ore: '#5a4a42', under: '#2b2d33', glass: '#26323f', tamper: '#f0b323', text: '#2b2118', dim: '#5d5548', onsoil: '#fff6e6', halo: '#f6ecd0', panel: '#fffaf0', grid: '#d8cfbd', fiber: '#00918a', warm: '#e8930c', hot: '#c9242b', off: '#6f675a', good: '#1f7a4d', bad: '#b3261e' },
      dark: { bg: '#101623', sky1: '#131c38', sky2: '#4a3f63', sun: '#f3ecd2', hill1: '#2c3350', hill2: '#202943', water1: '#2c4468', water2: '#16243f', soil1: '#584234', soil2: '#33261f', fill: '#6d5341', stone: '#6a6c74', stone2: '#8d9099', tie: '#8a6a50', steel: '#b4bcc9', steel2: '#a2465a', deck: '#7b3042', wall: '#7c7c88', wall2: '#55566a', loco: '#b23a50', loco2: '#f0cf8a', car: '#3b8790', car2: '#2b646d', ore: '#3b302e', under: '#151821', glass: '#ffe2a0', text: '#f3efe6', dim: '#c3c7d6', onsoil: '#fbf0dd', halo: '#1a2140', panel: '#0c1220', grid: '#2c374f', fiber: '#3fe0cf', warm: '#ffc04d', hot: '#ff5d57', off: '#98a2b8', good: '#5fd79b', bad: '#ff8a7a' }
    },
    tag: 'tl',
    controls: [{ id: 'fiber', text: 'Fiber', title: 'Switch the fiber sensor on or off', color: 'fiber' }],
    init: function (s) {
      fresh(); slot = -1; old = []; env = null; peak = 1; flag = 0; work = 0; head = HEAD; cars = TRAIN; solve(cars, HEAD);
      if (!stones) { var r = s.rand(5); stones = []; for (var i = 0; i < 260; i++) stones.push([r(), r(), r()]); }
    },
    step: function (s, dt) {
      var n = Math.floor(s.t / SLOT), q = s.t - n * SLOT, i, on = s.on.fiber;
      if (n !== slot) {                                                                      // next: a repair if the fiber asked for one, else a train
        slot = n; if (env && !part) old.push(env); if (old.length > 3) old.shift();
        cars = flag === 1 && on ? TAMPER : TRAIN; env = null; if (cars === TRAIN) flag = 0; else peak = 1;
      }
      if (!on) { env = null; old = []; peak = 0; flag = flag > 1 ? flag : 0; }
      if (cars === TRAIN) head = HEAD + V * q;
      else { head = WEAK - 19 * (1 - s.ramp(q, 0, IN)) + 19 * s.ramp(q, WORK, SLOT); work = s.ramp(q, IN, IN + .3) * (1 - s.ramp(q, WORK - .3, WORK)); flag = q > WORK - .3 ? 3 : 2; }
      solve(cars, head);
      if (cars === TAMPER) { if (work > .9) for (i = 0; i < N; i++) g[i] *= 1 - 3.2 * dt; return; }
      for (i = 0; i < N; i++) { var p = k[i] * Math.max(0, w[i] - g[i]) / 6e4; g[i] += A * soft[i] * p * p * dt; }
      for (i = 1; i < N - 1; i++) g[i] += .02 * (g[i - 1] - 2 * g[i] + g[i + 1]);
      if (!on) return;
      if (!env) { env = eps.map(function () { return 0; }); part = head > -8; }                // part: switched on too late to see this train whole
      for (i = 0; i < N; i++) env[i] = Math.max(env[i], eps[i]);
      var m = near(env); if (m > Math.max(1, peak) || head > 3 && !part) peak = Math.max(1, m); if (m > ALERT) flag = 1;
    },

    draw: function (s) {
      var c = s.ctx, C = s.C, W = s.w, H = s.h, ph = Math.round(H * .35), gh = H - ph, ry = gh * .63, S = W / (s.small ? 17 : 24), jx = W * .58, E = 72 * S, on = s.on.fiber, i, x;
      var X = function (m) { return jx + m * S; }, Y = function (m) { return ry + at(w, m) * E; }, rail = S * .2, tie = S * .26, under = rail + tie, m0 = -jx / S - .3, m1 = (W - jx) / S + .3;
      function grad(y0, y1, a, b) { var q = c.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; }
      c.save(); c.beginPath(); c.rect(0, 0, W, gh); c.clip();
      // sky, hills, river
      s.box(0, 0, W, gh, 0, grad(0, gh * .8, C.sky1, C.sky2)); [2.6, 1.7, 1.1, .75].forEach(function (q, j) { s.alpha([.12, .18, .3, 1][j] * (s.dark && j < 3 ? .45 : 1), function () { s.dot(W * .86, gh * .2, S * q, C.sun); }); });
      [[.5, C.hill1, 1.1, .4], [.6, C.hill2, 1.9, 2.6]].forEach(function (q) { var pts = [[0, gh]]; for (i = 0; i <= 24; i++) pts.push([i / 24 * W, gh * (q[0] - .06 * Math.sin(i / 3.8 * q[2] + q[3]))]); pts.push([W, gh]); s.shape(pts, q[1]); });
      var wy = gh * .86; s.box(jx, wy, W - jx, gh - wy, 0, grad(wy, gh, C.water1, C.water2));
      [[1.3, .12], [4.2, .2], [6.8, .3], [8.3, .65], [6.6, .8]].forEach(function (q, j) { var a = X(q[0] + .2 * Math.sin(s.t * .9 + j * 2)), b = wy + (gh - wy) * q[1]; s.line([[a, b], [a + S * .8, b]], C.sky2, 1.2); });
      // embankment, with the looser fill beside the bridge
      var by = ry + under + S * .75; s.box(0, by - S * .3, jx + S * .4, gh, 0, grad(by, gh, C.soil1, C.soil2));
      s.alpha(.55, function () { s.shape([[X(-4.6), by - S * .3], [jx, by - S * .3], [jx, gh], [X(-1.2), gh]], C.fill); });
      s.alpha(.4, function () { for (i = 0; i < 45; i++) s.dot(stones[i][0] * jx, by + S * .5 + stones[i][1] * (gh - by), S * (.05 + .09 * stones[i][2]), C.soil2); });
      // bridge: pier, truss, deck; then the abutment
      var dy = ry + under + S * .42, ty = dy + S * 1.55, px = X(5.6); s.box(px - S * .55, ty, S * 1.1, gh - ty, 0, C.wall2); s.box(px - S * .8, ty - 1, S * 1.6, S * .35, 2, C.wall);
      var zig = []; for (i = 0; i < 9; i++) zig.push([X(.9 + i * 1.25), i % 2 ? ty - 2 : dy]); s.line(zig, C.steel2, S * .13); s.line([[jx + S * .5, ty - 2], [W + 5, ty - 2]], C.steel2, S * .2);
      s.box(jx, ry + under, W - jx, S * .45, 0, C.deck);
      s.box(jx, ry + under + S * .45, S * .95, gh, 0, C.wall); s.box(jx + S * .65, ry + under + S * .45, S * .3, gh, 0, C.wall2); s.box(jx - S * .1, ry + under, S * 1.3, S * .5, 2, C.wall);
      // ballast: its top follows what is left of it under the ties, and the gap below a hanging tie stays dark
      var bed = [], hang = [], base = []; for (x = m0; x <= 0; x += .2) { var gy = at(g, x), wv = at(w, x); bed.push([X(x), ry + under + Math.max(gy, wv) * E]); base.unshift([X(x), by + gy * E * .8]); hang.push([X(x), ry + under + wv * E]); }
      s.shape(bed.concat(hang.slice().reverse()), C.gap);
      c.save(); s.shape(bed.concat(base), C.stone); c.clip();
      stones.forEach(function (q, j) { s.dot(q[0] * jx, ry + under + q[1] * S * 1.3, S * (.06 + .06 * q[2]), j % 3 ? C.stone2 : C.steel); }); c.restore();
      for (x = Math.ceil(m0 / .6) * .6; x < m1; x += .6) s.box(X(x) - S * .14, Y(x) + rail - 1, S * .28, tie + 1, 1.5, C.tie);

      // vehicles ride on the bent rail, so they tilt into the dip
      cars.forEach(function (v) {
        var xa = head + v.m - v.b / 2, xb = head + v.m + v.b / 2; if (xb + v.l < m0 || xa - v.l > m1) return;
        var r = S * .45, ya = (Y(xa - v.a / 2) + Y(xa + v.a / 2)) / 2, yb = (Y(xb - v.a / 2) + Y(xb + v.a / 2)) / 2, L = v.l * S, l = -L / 2;
        c.save(); c.translate(X(head + v.m), (ya + yb) / 2); c.rotate(Math.atan2(yb - ya, v.b * S));
        s.box(l + 2, -S * 1.25, L - 4, S * .4, 2, C.under); s.box(l - S * .3, -S * 1.05, L + S * (v === cars[0] ? .3 : .6), S * .13, 1, C.under);
        if (v.loco) {
          c.fillStyle = grad(-S * 3.9, -S, mix(C.loco, '#ffffff', .18), C.loco); c.beginPath(); c.roundRect(l, -S * 3.7, L, S * 2.6, [S * .3, S * 1.1, S * .25, S * .15]); c.fill();
          s.box(l, -S * 1.95, L, S * .22, 0, C.loco2); s.box(l + L * .8, -S * 3.3, L * .13, S * .95, [S * .12, S * .5, S * .1, S * .1], C.glass); s.box(l + L * .7, -S * 3.3, L * .06, S * .95, 3, C.glass);
          for (i = 0; i < 5; i++) s.box(l + L * (.08 + i * .05), -S * 3.2, L * .026, S * .85, 1, C.under);
          for (i = 1; i < 5; i++) s.alpha(s.dark ? .22 : .13, function () { s.dot(L / 2 - S * .22, -S * 1.6, S * .26 * i, C.loco2); }); s.dot(L / 2 - S * .22, -S * 1.6, S * .18, '#fff8dc');
        } else if (v.tamper) {
          s.box(l, -S * 2, L, S * .9, 3, C.tamper); s.box(L * .24, -S * 3.5, L * .24, S * 1.8, [S * .2, S * .6, 2, 2], C.tamper); s.box(L * .31, -S * 3.2, L * .14, S * .9, 3, C.glass); s.box(l + S * .2, -S * 2.9, L * .24, S * 1.1, 3, C.tamper);
          var down = work * S * (.95 + .12 * Math.sin(s.t * 38)); s.box(-S * 1.25, -S * 3.3, S * .2, S * 2, 1, C.tamper); s.box(S * 1.05, -S * 3.3, S * .2, S * 2, 1, C.tamper); s.box(-S * 1.4, -S * 3.5, S * 2.8, S * .4, 3, C.under);                          // tamping unit
          [-.62, .62].forEach(function (q) { s.box(S * q - S * .12, -S * 2.9 + down, S * .24, S * 2.3, 2, C.under); s.shape([[S * q - S * .16, -S * .7 + down], [S * q + S * .16, -S * .7 + down], [S * q, -S * .1 + down]], C.under); });
        } else {
          s.shape([[l + L * .1, -S * 3.15], [l + L * .3, -S * 3.6], [l + L * .5, -S * 3.3], [l + L * .72, -S * 3.65], [l + L * .9, -S * 3.15]], C.ore);
          s.shape([[l + 3, -S * 3.2], [L / 2 - 3, -S * 3.2], [L / 2 - 3, -S * 2.1], [L / 2 - S * 1.2, -S * 1.1], [l + S * 1.2, -S * 1.1], [l + 3, -S * 2.1]], grad(-S * 3.2, -S, C.car, C.car2)); s.box(l + 1, -S * 3.3, L - 2, S * .25, 2, C.car2);
          for (i = 1; i < 6; i++) s.box(l + L * i / 6 - 1, -S * 3.1, 2, S * 1.9, 0, C.car2);
        }
        c.restore();
        [xa, xb].forEach(function (b) { var y0 = Y(b) - r; s.box(X(b) - (v.a / 2 + .35) * S, y0 - S * .22, (v.a + .7) * S, S * .36, 3, C.under); [-1, 1].forEach(function (q) { var a = b + q * v.a / 2, yy = Y(a) - r; s.dot(X(a), yy, r, C.under); s.dot(X(a), yy, r * .72, C.stone); s.dot(X(a) + Math.cos(a / .45) * r * .42, yy + Math.sin(a / .45) * r * .42, r * .16, C.under); s.dot(X(a), yy, r * .2, C.under); }); });
      });

      // rail, and the fiber at its foot colored by strain, with light running through it
      var path = [], col = c.createLinearGradient(0, 0, W, 0); for (x = m0; x < m1; x += .25) path.push([X(x), Y(x) + rail * .4]);
      s.line(path, C.steel, rail * .9);
      var fy = path.map(function (q) { return [q[0], q[1] + rail * .75]; }); fy.unshift([7, gh], [7, fy[2][1]]); fy.splice(2, 2);
      for (i = 0; i <= 48; i++) col.addColorStop(i / 48, heat(C, at(eps, (i / 48 * W - jx) / S)));
      if (on) { s.alpha(.35, function () { s.line(fy, col, S * .42); }); s.line(fy, col, Math.max(2.2, S * .15)); s.packets(fy.slice().reverse(), '#ffffff', s.t * 1.4, S * 3.4, Math.max(1, S * .06)); } else s.line(fy, C.off, 1.5, [3, 5]);

      // names, and what the monitor says about the spot
      var ly = gh - S * .55 - 4, tx = X(WEAK), say = ['', 'weak spot', 'repairing', 'repaired'][on || flag > 1 ? flag : 0];
      s.text('bridge', X(s.small ? 3 : 3.2), ly, s.dark ? C.text : '#0f2c38', { align: 'center' });
      c.font = '700 11px "Noto Sans", system-ui, sans-serif'; var tw = c.measureText(say).width + 28, bx = Math.min(tx - tw / 2, jx - tw - 3), yb2 = ly - 10, tone = [0, C.hot, C.warm, C.good][flag];
      if (!say || bx > 100) s.text('embankment', say ? (bx + 14) / 2 : jx * .42, ly, C.onsoil, { align: 'center' });
      if (say) {
        s.shape([[tx - 5, yb2 + 1], [tx + 5, yb2 + 1], [tx, yb2 - 7]], C.panel); s.box(bx, yb2, tw, 20, 10, C.panel); s.dot(bx + 11, yb2 + 10, 6.5, tone);
        if (flag === 3) s.line([[bx + 8, yb2 + 10], [bx + 10.3, yb2 + 12.5], [bx + 14.2, yb2 + 7.6]], C.panel, 1.8); else s.text(flag === 1 ? '!' : '…', bx + 11, yb2 + (flag === 1 ? 10.5 : 7.5), C.panel, { align: 'center', weight: 800 });
        s.text(say, bx + 21, yb2 + 10.5, C.text, { size: 11, weight: 700 });
      }
      c.restore();

      // the monitor: strain along the fiber, on the same scale as the track above
      s.box(0, gh, W, ph, 0, C.panel); s.box(0, gh, W, 2, 0, C.grid);
      var zy = gh + ph * .66, uy = (zy - gh - 14) / 2, P = function (arr) { var o = []; for (x = m0; x < m1; x += .15) o.push([X(x), zy - at(arr, x) * uy]); return o; };
      s.line([[jx, gh + 4], [jx, gh + ph - 4]], C.grid, 1.5, [2, 5]); s.line([[0, zy], [W, zy]], C.grid, 1.2);
      s.text(s.small ? 'fiber strain' : 'strain along the fiber', 10, gh + 14, C.text);
      if (!on) { s.line([[0, zy], [W, zy]], C.off, 1.5, [3, 5]); s.text('no data', jx / 2, zy - ph * .28, C.off, { align: 'center', size: 13 }); return; }
      var ay = zy - ALERT * uy; s.line([[X(-4.6), ay], [W, ay]], C.hot, 1.3, [5, 4]); s.text('alert level', W - 8, ay + 10, C.hot, { align: 'right' });
      old.forEach(function (q, j) { s.alpha(.35 + .12 * j, function () { s.line(P(q), C.off, 1.1); }); });
      var hg = c.createLinearGradient(0, zy, 0, ay); hg.addColorStop(.47, C.fiber); hg.addColorStop(.74, C.warm); hg.addColorStop(1, C.hot);
      if (env) { var ep = P(env); s.alpha(.28, function () { s.shape([[ep[0][0], zy]].concat(ep, [[ep[ep.length - 1][0], zy]]), hg); }); }
      s.line(P(eps), hg, 2.2);
      if (env && near(env) > 1.05) { var bi = NEAR; for (i = NEAR; i < NEAR + 45; i++) if (env[i] > env[bi]) bi = i; s.dot(X(X0 + bi * DX), zy - env[bi] * uy, 4.4, C.panel); s.dot(X(X0 + bi * DX), zy - env[bi] * uy, 3.2, heat(C, env[bi])); }
    },
    read: function (s) {
      if (!s.on.fiber) return { value: 'no data', note: 'the dip grows unseen' };
      if (flag === 2) return { value: 'repairing', note: 'ballast is packed again' };
      if (flag === 3) return { value: 'repaired', note: 'next train will test it' };
      return { value: peak ? '×' + peak.toFixed(1) : 'measuring', note: 'strain vs new track', low: flag === 1 };
    }
  });
})();
