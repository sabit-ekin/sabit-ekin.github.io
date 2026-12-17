// mmWave & THz channels: humid air spreads terahertz pulses until neighboring bits run together; a layered mirror undoes it.
// Model (time in bit slots, illustrative units): group velocity dispersion turns a Gaussian pulse of width T0 into a chirped one,
//   A(x; D) = (1 + D^2)^(-1/4) exp(-x^2 / (2 T0^2 (1 + D^2))) exp(i (D x^2 / (2 T0^2 (1 + D^2)) - atan(D) / 2)),  width T0 sqrt(1 + D^2),
// where D = |b2| L / T0^2 grows with the distance L traveled (dry air: 15% of the humid b2). Fields of neighboring pulses add, then
// |E|^2 is received, sampled once per slot and compared with the mean sampled level. The mirror adds the opposite dispersion (early
// colors go deeper, so late ones catch up); it is matched to the air of the moment and leaves 4%. The last leg down to the receiver is
// short and adds no dispersion; attenuation and noise are left out. The loop opens with a plain mirror;
// the layers come out at OPEN. Colors stand for the frequencies inside a pulse: all together white, spread out a rainbow.
(function () {
  var BITS = [1, 0, 1, 1, 0, 0, 1, 0], SLOT = .9, T0 = .17, HUMID = 4.75, DRY = .15 * HUMID, LEFT = .04, OPEN = 3, M = 5, SHOW = 7, WAVES = 8;
  var RGB = [[255, 96, 72], [96, 232, 120], [92, 138, 255]], W0 = [0, 0, 0].map(function (z, i) { return tint(0, 0, i); });
  var F = { re: 0, im: 0, c: [0, 0, 0] }, gains = {}, mol;
  function bit(k) { return BITS[(k % 8 + 8) % 8]; }
  function tint(x, D, i) {                                                  // share of color i (early, middle, late) at delay x inside a pulse
    var q = 1 + D * D, c = D * x / (T0 * q) - (i - 1) * .8; return Math.exp(-c * c / (2 * (.5 / q + .16)));
  }
  function field(x, D) {                                                    // all pulses at delay x; D(k): dispersion of pulse k. Fills F
    var r = 0, m = 0, c = F.c; c[0] = c[1] = c[2] = 1e-6;
    for (var k = Math.ceil(x - 3); k <= x + 3; k++) if (bit(k)) {
      var d = D(k), y = x - k, q = 1 + d * d, e = y * y / (2 * T0 * T0 * q), a = Math.pow(q, -.25) * Math.exp(-e), p = d * e - Math.atan(d) / 2;
      if (a < .004) continue;
      r += a * Math.cos(p); m += a * Math.sin(p);
      for (var i = 0; i < 3; i++) c[i] += a * a * tint(y, d, i) / W0[i];
    }
    F.re = r; F.im = m; return r * r + m * m;
  }
  function color(a) {
    var c = F.c, o = [0, 1, 2].map(function (j) { return c[0] * RGB[0][j] + c[1] * RGB[1][j] + c[2] * RGB[2][j]; }), top = Math.max(o[0], o[1], o[2]);
    return 'rgba(' + o.map(function (v) { return Math.round(255 * v / top); }).join() + ',' + a + ')';
  }
  function gain(D) {                                                        // puts the mean sampled level (the threshold) at 0.5
    if (!gains[D]) { for (var k = 0, m = 0; k < 8; k++) m += field(k, function () { return D; }) / 8; gains[D] = .5 / m; } return gains[D];
  }
  function model(s) {
    var o = { now: s.t / SLOT, air: s.on.humid ? HUMID : DRY };
    o.comp = function (k) { return s.on.comp && k + M > OPEN / SLOT; };     // did pulse k reach the mirror after the layers came out?
    o.rx = function (k) { return o.air * (o.comp(k) ? LEFT : 1); };
    o.at = 1.25;                                                            // slots from the mirror to the receiver
    o.level = function (x) { var k = Math.floor(x), f = x - k, G = gain(o.rx(k)) * (1 - f) + gain(o.rx(k + 1)) * f; return G * field(x, o.rx); };
    o.end = o.now - M - o.at;                                               // delay now at the receiver
    o.read = function (k) { return o.level(k) > .5 ? 1 : 0; };
    return o;
  }

  ProjectSim('mmwave-thz', {
    label: 'short terahertz pulses, one per bit, cross humid air. Water vapor slows some of their frequencies more than others, so the pulses spread into each other and the receiver misreads bits. A layered mirror brings the frequencies back together and the bits are readable again.',
    room: 8.6, duration: 24 * SLOT, start: 0, still: 12.4,
    colors: {
      light: { bg: '#4a548f', sky1: '#3d4a88', sky2: '#775f92', hill1: '#5a5187', hill2: '#453f70', panel: '#262b52', text: '#ffffff', dim: '#d3d6ee', metal: '#c9cfe6', metal2: '#8f97bd', water: '#9fd8ff', haze: '#cfe6ff', line: '#ffe3a3', wrong: '#ffb3ab', wrongbg: '#7d2a3c', comp: '#ffd277', bad: '#c0362c' },
      dark: { bg: '#171b38', sky1: '#12162f', sky2: '#3c2d52', hill1: '#2a2445', hill2: '#1e1a35', panel: '#0e1126', dim: '#b4b9da', metal: '#aab2d2', metal2: '#6a7299', wrongbg: '#6d2234', bad: '#ff8a7a' }
    },
    tag: 'tl',
    controls: [
      { id: 'comp', text: 'Compensate', title: 'Use a layered mirror, matched to the air, that brings the spread pulses back together', color: 'comp' },
      { id: 'humid', text: 'Humid air', title: 'Fill the path with water vapor, which spreads terahertz pulses', color: 'water' }
    ],
    init: function (s) {
      var r = s.rand(11); mol = [];
      for (var i = 0; i < 20; i++) mol.push({ x: (i + .2 + .6 * r()) / 20, y: ((i * 7) % 20 + r()) / 20, low: i % 5 > 2, a: r() * 6.28, v: (r() - .5) * 1.2, p: r() * 6.28, keep: i % 7 === 3 });
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, v = s.clamp(h / 300, .62, 1.25), o = model(s), i;
      var S = h * .6, ly = 20 + S * .24, H = S * .2, x0 = 30 * v, mx = w - 50 * v, ry = S - 15 * v, px = (mx - x0) / M, now = o.now;
      // sky, hills, humid air
      var sky = g.createLinearGradient(0, 0, 0, S); sky.addColorStop(0, C.sky1); sky.addColorStop(1, C.sky2); g.fillStyle = sky; g.fillRect(0, 0, w, S);
      hill(C.hill1, S * .78, S * .07, 2.1, .4); hill(C.hill2, S * .9, S * .05, 1.4, 2.6);
      if (s.on.humid) { var hz = g.createLinearGradient(0, 0, 0, S); hz.addColorStop(0, 'transparent'); hz.addColorStop(.45, C.haze); hz.addColorStop(1, 'transparent'); s.alpha(.2, function () { g.fillStyle = hz; g.fillRect(0, 0, w, S); }); }
      mol.forEach(function (m) {
        if (!s.on.humid && !m.keep) return;
        var low = m.low && S - ly - H > 62, R = 2.9 * v, a = m.a + m.v * s.t;   // keep clear of the labels
        var X = x0 + 18 * v + m.x * (mx - x0 - (low ? 100 : 36) * v), Y = (low ? s.lerp(ly + H + 28, S - 14, m.y) : s.lerp(24, ly + H - 4, m.y)) + 2.5 * v * Math.sin(s.t * .8 + m.p);
        s.alpha(.85, function () { [-.91, .91].forEach(function (q) { s.dot(X + Math.cos(a + q) * R * 1.25, Y + Math.sin(a + q) * R * 1.25, R * .62, '#fff'); }); s.dot(X, Y, R, C.water); });
      });
      // masts, mirror
      s.line([[x0 - 13 * v, ly], [x0 - 13 * v, S]], C.metal2, 3.5 * v); s.line([[mx + 32 * v, ly - 8 * v], [mx + 32 * v, S]], C.metal2, 3.5 * v);
      var out = s.on.comp ? s.ramp(s.t, OPEN - .9, OPEN) : 0, L = 21 * v, gap = 8.5 * v;
      s.line([[mx + 6 * v, ly - 4 * v], [mx + 32 * v, ly + 4 * v]], C.metal2, 3 * v);
      for (i = 2; i >= 0; i--) {                                            // nearest layer: late color; deepest: early color
        var off = i * gap * out * .707, cx = mx + off, cy = ly - off, hit = 0;
        if (i && !out) continue;
        if (out) { field(now - M, function () { return o.air; }); hit = s.clamp(F.c[2 - i] * 2.2, 0, 1) * out; }
        s.line([[cx - L * .707, cy - L * .707], [cx + L * .707, cy + L * .707]], C.metal, 5.5 * v);
        if (out) s.alpha(out, function () { var c = 'rgb(' + RGB[2 - i].join() + ')'; s.line([[cx - L * .707, cy - L * .707], [cx + L * .707, cy + L * .707]], c, 3 * v); s.glow(cx, cy, 17 * v, c, .75 * hit); });
      }
      // pulses: through the air, then down to the receiver
      ribbon(mx - x0, function (d) { return [x0 + d, ly]; }, 0, function (d) { return now - d / px; }, function (d) { var D = o.air * d / px / M; return function () { return D; }; });
      ribbon(ry - ly, function (d) { return [mx, ly + d]; }, 1, function (d) { return now - M - d / (ry - ly) * o.at; }, function () { return o.rx; });
      // transmitter and receiver horns
      s.box(x0 - 22 * v, ly - 8 * v, 14 * v, 16 * v, 3 * v, C.metal); s.shape([[x0 - 9 * v, ly - 4 * v], [x0 + 3 * v, ly - 10 * v], [x0 + 3 * v, ly + 10 * v], [x0 - 9 * v, ly + 4 * v]], C.metal);
      s.shape([[mx - 11 * v, ry], [mx + 11 * v, ry], [mx + 4.5 * v, ry + 9 * v], [mx - 4.5 * v, ry + 9 * v]], C.metal); s.box(mx - 8 * v, ry + 8 * v, 16 * v, 8 * v, 2 * v, C.metal);
      s.text('transmitter', x0 - 4 * v, ly + H + 11, C.text); s.text('receiver', mx - 28 * v, ry + 4 * v, C.text, { align: 'right' });
      s.text(out > .5 ? 'layered mirror' : 'plain mirror', w - 8, 11, C.text, { align: 'right' });
      s.text(s.on.humid ? 'humid air' : 'dry air', (x0 + mx) / 2, ly + H + 11, C.text, { align: 'center' });
      // what the receiver sees: newest at the right, under the receiver
      s.box(0, S, w, h - S, 0, C.panel);
      var row = s.clamp(h * .052, 12, 17), bx = 34, bw = mx - bx, sx = bw / SHOW, by = h - 2 * row - 8, top = S + 7, ah = by - top - 2, N = Math.ceil(bw / 1.5), P = [], gr = g.createLinearGradient(bx, 0, mx, 0);
      var X = function (x) { return mx - (o.end - x) * sx; }, Y = function (l) { return by - (l < 1 ? l : 1.4 - .4 * Math.exp((1 - l) / .4)) / 1.42 * ah; };   // strong peaks are rounded off
      for (i = 0; i <= N; i++) { var l = o.level(o.end - SHOW * (1 - i / N)); P.push([bx + bw * i / N, Y(l)]); if (i % 6 === 0 || i === N) gr.addColorStop(i / N, color(1)); }
      s.alpha(.42, function () { s.shape([[bx, by]].concat(P, [[mx, by]]), gr); }); s.line(P, gr, 1.8);
      s.line([[bx, by], [mx, by]], C.dim, 1); s.line([[bx, Y(.5)], [mx, Y(.5)]], C.line, 1.3, [5, 4]);
      s.text('1', 22, Y(.5) - 8, C.line, { align: 'center' }); s.text('0', 22, Y(.5) + 8, C.line, { align: 'center' });
      s.text('sent', 6, by + 3 + row * .62, C.dim); s.text('read', 6, by + 3 + row * 1.62, C.dim);
      for (var k = Math.ceil(o.end - SHOW + .15); k <= o.end; k++) {
        var b = o.read(k), bad = b !== bit(k), q = X(k);
        s.alpha(Math.min(1, (o.end - k) * 5, (q - bx) / (sx * .3)), function () {
          s.dot(q, Y(o.level(k)), s.small ? 2.2 : 2.8, '#fff'); s.text(bit(k), q, by + 3 + row * .62, C.dim, { align: 'center' });
          if (bad) { s.box(q - 9, by + 3 + row * 1.08, 18, row, 4, C.wrongbg); g.strokeStyle = C.wrong; g.lineWidth = 1.2; g.stroke(); }
          s.text(b, q, by + 3 + row * 1.62, bad ? C.wrong : C.text, { align: 'center', weight: 700 });
        });
      }
      function hill(c, y, a, f, p) { g.fillStyle = c; g.beginPath(); g.moveTo(0, S); for (var x = 0; x <= w + 12; x += 12) g.lineTo(x, y + a * Math.sin(x / w * f * 3.14 + p) + a * .4 * Math.sin(x / w * f * 8 + p)); g.lineTo(w, S); g.fill(); }
      function ribbon(len, at, down, delay, disp) {                         // envelope and carrier of the field along a straight path
        var n = Math.ceil(len), A = down ? H * .7 : H, a = at(0), z = at(len), G = g.createLinearGradient(a[0], a[1], z[0], z[1]), up = [], lo = [], wave = [];
        for (var j = 0; j <= n; j++) {
          var d = len * j / n, x = delay(d), e = Math.sqrt(field(x, disp(d))) * A, c = x * WAVES * 6.2832, f = (F.re * Math.cos(c) - F.im * Math.sin(c)) * A, p = at(d);
          up.push(down ? [p[0] + e, p[1]] : [p[0], p[1] - e]); lo.push(down ? [p[0] - e, p[1]] : [p[0], p[1] + e]); wave.push(down ? [p[0] + f, p[1]] : [p[0], p[1] - f]);
          if (j % 5 === 0 || j === n) G.addColorStop(j / n, color(s.clamp(e / A * 8, 0, 1)));
        }
        s.alpha(.4, function () { s.shape(up.concat(lo.reverse()), G); }); s.line(wave, G, 1.5 * Math.max(v, .8));
      }
    },
    read: function (s) {
      var o = model(s), n = 0, k = Math.floor(o.end), wide = Math.sqrt(1 + Math.pow(o.rx(k), 2));
      for (var i = Math.ceil(o.end - SHOW + .15); i <= k; i++) if (o.read(i) !== bit(i)) n++;
      return { value: n + (n === 1 ? ' bit' : ' bits') + ' wrong', note: 'received pulse width ×' + wide.toFixed(1), low: n > 0 };
    }
  });
})();
