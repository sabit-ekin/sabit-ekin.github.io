// mmWave radar health sensing: one desk radar splits its beam to the neck and the wrist of a seated person at once. Each
// heartbeat reaches the neck first and the wrist a little later; the radar times that delay from the two skin motions.
// Model (illustrative, body time slowed to 0.3x): pulse wave speed c = C0 e^(G a), the Moens-Korteweg relation with a wall
// that stiffens as pressure rises with the effort a (0 rest .. 1 squeezing a ball); arrival = path / c. The reading is the
// lag with the highest cross-correlation between the two noisy skin-motion traces, not the true value.
(function () {
  var C0 = 7.2, G = .34, NECK = .18, WRIST = .7, PRE = .06, WIN = .46, N = 116, SLOW = 10, PS = 24, PE = 54;   // m/s, m, s; s.t / SLOW = body seconds
  var beats, a, push, rnd, rest;
  function wave(x, k) { function b(m, w) { return Math.exp(-Math.pow((x - m) / w, 2)); } return x < -.05 ? 0 : b(.085, .042) + k * b(.17, .06) + .34 * b(.27, .05); }   // systolic peak, shoulder, reflected wave
  function beat(t0) {
    var c = C0 * Math.exp(G * a), b = { t0: t0, c: c, tn: t0 + NECK / c, tw: t0 + WRIST / c, rr: 60 / (64 + 26 * a), n: [], w: [], a: a };
    b.z = b.tn - PRE;                                                           // the display starts just before the neck pulse
    for (var i = 0; i < N; i++) { var t = b.z + i * WIN / (N - 1); b.n.push(wave(t - b.tn, .34) + (rnd() - .5) * .05); b.w.push(.82 * wave(t - b.tw, .22) + (rnd() - .5) * .05); }
    function score(m) { for (var q = 0, i = 0; i < N - 32; i++) q += b.n[i] * b.w[i + m]; return q; }
    for (var m = 1, k = 1; m < 31; m++) if (score(m) > score(k)) k = m;
    var p = score(k - 1), q = score(k), r = score(k + 1); b.ms = (k + .5 * (p - r) / (p - 2 * q + r)) * WIN / (N - 1) * 1000;
    beats.push(b); if (beats.length > 7) beats.shift();
  }
  function done(b, T) { return !b.miss && T > b.tw + .13; }   // the delay of this beat is known (a beat without the neck beam has none)

  ProjectSim('radar-bp', {
    label: 'a small desk radar points two beams at a seated person, one at the neck and one at the wrist. Each heartbeat moves the skin at the neck first and at the wrist a moment later, and the radar measures that delay. When the person squeezes a ball, the pulse travels faster and the delay gets shorter.',
    room: 8.1, duration: 93, speed: 3, start: 15, still: 50,
    colors: {
      light: { bg: '#f4e8db', wall: '#ead8c6', sun: '#fff6e6', text: '#43302c', edge: '#faefe1', desk: '#3f7a7c', desk2: '#2c5f63', onDesk: '#ffffff', chair: '#6f2b41', skin: '#eeb491', skin2: '#d99873', hair: '#4b3230', shirt: '#86a48b', shirt2: '#6d8c74', art: '#b3263a', pulse: '#ff4d4d', radar: '#7a2d48', radar2: '#571c32', lens: '#f7d9b0', bn: '#c27600', bw: '#0c7f9c', ball: '#e0a03a', leaf: '#6f9272', pot: '#b0614f',
        panel: '#152231', grid: '#2b3b4e', ptext: '#f2ede2', tag: '#aebccb', neck: '#ffc857', wrist: '#6fdcf0', bad: '#b3261e' },
      dark: { bg: '#1d1a2b', wall: '#27233a', sun: '#3a3356', text: '#f0e6dc', edge: '#1d1a2b', desk: '#28555b', desk2: '#1b3f45', chair: '#54233a', skin: '#d99d7c', skin2: '#bb7f60', hair: '#2c1e22', shirt: '#64806b', shirt2: '#4e6956', art: '#8f1c30', pulse: '#ff6a62', radar: '#86354f', radar2: '#5b2036', bn: '#ffc857', bw: '#6fdcf0', ball: '#d8973a', leaf: '#4f7057', pot: '#8a4a3d',
        panel: '#0e1620', grid: '#223040', bad: '#ff9a8c' }
    },
    controls: [
      { id: 'two', text: 'Two beams', title: 'Point a beam at the neck as well as the wrist', on: true, color: 'neck' },
      { id: 'sq', text: 'Squeeze', title: 'Let the person squeeze the ball now', press: function (s) { push = s.t + 26; } }
    ],
    init: function (s) { beats = []; a = 0; push = 0; rnd = s.rand(11); beat(-.62); rest = beats[0].ms; },
    step: function (s, dt) {
      s.sq = (s.t > PS && s.t < PE) || s.t < push; a += ((s.sq ? 1 : 0) - a) * dt / (s.sq ? 4 : 6);
      var b = beats[beats.length - 1]; if (!s.on.two) b.miss = true; if (s.t / SLOW >= b.t0 + b.rr) beat(b.t0 + b.rr);
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, T = s.t / SLOW, two = s.on.two, rh = Math.round(h * .56), b = beats[beats.length - 1], old = beats[beats.length - 2];
      var k = Math.min(rh / 180, w / 330), W = w / k, X = 88 + (W - 330) * .42, R = W - 58;      // the scene: 180 units high, W wide
      var neck = [X + 10, 67], wri = [X + 116, 135], lens = [R - 22, 118], at = { n: T - b.tn, w: T - b.tw };
      function G1(x, y, x2, y2, p, q) { var r = g.createLinearGradient(x, y, x2, y2); r.addColorStop(0, p); r.addColorStop(1, q); return r; }
      function glow(x, y, r, c, a) { var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c + '00'); s.alpha(a, function () { s.dot(x, y, r, q); }); }   // fades to its own color, not to gray
      function round(P) { var o = [P[0]]; for (var i = 1; i < P.length; i++) [.25, .75].forEach(function (e) { o.push([s.lerp(P[i - 1][0], P[i][0], e), s.lerp(P[i - 1][1], P[i][1], e)]); }); o.push(P[P.length - 1]); return o; }   // cut corners
      function soft(x) { return x < 0 ? 0 : Math.exp(-x * 7) * Math.min(1, x * 40); }

      g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
      g.save(); g.beginPath(); g.rect(0, 0, w, rh); g.clip(); g.scale(k, k); g.translate(0, rh / k - 180);
      g.fillStyle = G1(0, -40, 0, 160, C.bg, C.wall); g.fillRect(0, -60, W, 240);
      s.dot(X + 4, 62, 92, C.sun);                                                               // a soft round light on the wall
      // plant and chair
      var px = W - 20; [[-.5, 30], [.1, 42], [.6, 28]].forEach(function (l) { g.save(); g.translate(px, 128); g.rotate(l[0]); g.fillStyle = C.leaf; g.beginPath(); g.ellipse(0, -l[1] * .62, 6.5, l[1] * .5, 0, 0, 6.2832); g.fill(); g.restore(); });
      g.fillStyle = C.pot; g.beginPath(); g.moveTo(px - 12, 126); g.lineTo(px + 12, 126); g.lineTo(px + 9, 150); g.lineTo(px - 9, 150); g.fill();
      s.box(X - 48, 62, 96, 110, 22, C.chair);
      // person
      s.box(X - 11, 48, 22, 34, 9, C.skin2);
      g.fillStyle = G1(X - 50, 0, X + 50, 0, C.shirt2, C.shirt); g.beginPath(); g.moveTo(X - 14, 76); g.quadraticCurveTo(X, 86, X + 14, 76); g.quadraticCurveTo(X + 46, 80, X + 50, 104); g.lineTo(X + 52, 160); g.lineTo(X - 50, 160); g.lineTo(X - 50, 104); g.quadraticCurveTo(X - 46, 80, X - 14, 76); g.fill();
      s.box(X - 20, 12, 40, 46, 19, C.skin); s.dot(X - 20, 37, 4.5, C.skin); s.dot(X + 20, 37, 4.5, C.skin);
      g.fillStyle = C.hair; g.beginPath(); g.moveTo(X - 21, 33); g.bezierCurveTo(X - 25, 2, X + 25, 2, X + 21, 33); g.bezierCurveTo(X + 17, 22, X + 4, 24, X - 6, 20); g.bezierCurveTo(X - 12, 24, X - 18, 24, X - 21, 33); g.fill();
      g.strokeStyle = C.hair; g.lineWidth = 1.7; g.lineCap = 'round'; [-8, 8].forEach(function (e) { g.beginPath(); g.arc(X + e, 36, 3, .3, 2.84); g.stroke(); }); g.beginPath(); g.arc(X, 44, 5, .5, 2.64); g.stroke();
      // desk, then the arms on it
      g.fillStyle = G1(0, 148, 0, 180, C.desk, C.desk2); g.fillRect(0, 148, W, 40);
      var sq = s.ease(a), bx = X - 18, by = 135;
      s.line([[X - 41, 96], [X - 57, 136], [bx - 21, 139]], C.shirt2, 20); s.line([[bx - 18, 139], [bx - 10, 140]], C.skin2, 13);
      g.fillStyle = C.ball; g.beginPath(); g.ellipse(bx, by + 3 * sq, 13 + 1.5 * sq, 13 - 3 * sq, 0, 0, 6.2832); g.fill(); s.alpha(.45, function () { s.dot(bx + 3, by - 6 + 5 * sq, 2.6, '#fff'); });
      [0, 1, 2].forEach(function (i) { var y = by - 4 + 4 * sq + i * (5 - .5 * sq); s.line([[bx - 11, y + 1], [bx + 2 + 6 * sq - i, y]], C.skin2, 5.6); s.line([[bx - 11, y + 1], [bx + 2 + 6 * sq - i, y]], C.skin, 4.4); });
      s.line([[X + 41, 96], [X + 58, 136], [X + 96, 137]], C.shirt, 21); s.line([[X + 100, 138], [X + 122, 139]], C.skin, 13); s.line([[X + 124, 139], [X + 137, 142]], C.skin, 10);
      // artery from the heart to the neck and to the wrist; the pulse runs along both at speed c
      var H = [X + 9, 108], A1 = [H, [X + 9, 90], neck], A2 = [H, [X + 14, 90], [X + 36, 91], [X + 45, 104], [X + 60, 135], [X + 96, 137], wri];
      [A1, A2].forEach(function (P, j) {
        for (var m = 0; m < 2; m++) P = round(P);
        s.line(P, C.art, 2.6);
        var f = (T - b.t0) * b.c / (j ? WRIST : NECK), L = 0, seg = P.slice(1).map(function (p, i) { var d = Math.hypot(p[0] - P[i][0], p[1] - P[i][1]); L += d; return d; });
        for (var i = 9; i >= 0; i--) {
          var q = f - i * (j ? .022 : .07); if (q <= 0 || q >= 1) continue;
          var d = q * L, n = 0; while (d > seg[n]) d -= seg[n++]; var e = d / seg[n], x = s.lerp(P[n][0], P[n + 1][0], e), y = s.lerp(P[n][1], P[n + 1][1], e);
          if (!i) glow(x, y, 15, C.pulse, .8); s.dot(x, y, 4.6 - i * .36, i ? C.pulse : '#fff');
        }
      });
      var hb = 1 + .22 * soft(T - b.t0); g.save(); g.translate(H[0], H[1]); g.scale(hb, hb); g.fillStyle = C.pulse; g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-15, -2, -7, -11, 0, -4); g.bezierCurveTo(7, -11, 15, -2, 0, 8); g.fill(); g.restore();
      // radar beams: a soft cone each, with wavefronts moving out; the skin answers when the pulse arrives
      [[neck, C.bn, two, at.n, 9], [wri, C.bw, true, at.w, 7]].forEach(function (m) {
        if (!m[2]) return;
        var p = m[0], dx = p[0] - lens[0], dy = p[1] - lens[1], D = Math.hypot(dx, dy), wd = m[4];
        g.save(); g.translate(lens[0], lens[1]); g.rotate(Math.atan2(dy, dx));
        var gr = G1(0, 0, D, 0, m[1], m[1] + '30');
        g.globalAlpha = .55; g.fillStyle = gr; g.beginPath(); g.moveTo(0, -2); g.lineTo(D, -wd); g.lineTo(D, wd); g.lineTo(0, 2); g.fill();
        g.strokeStyle = m[1]; g.lineWidth = 1.8; g.lineCap = 'round';
        for (var d = s.t * 7 % 15 + 6; d < D - 5; d += 15) { var an = Math.atan(wd / D) * .95; g.globalAlpha = .9 * Math.min(1, (D - d) / 25, d / 14); g.beginPath(); g.arc(0, 0, d, -an, an); g.stroke(); }
        g.restore();
        var z = soft(m[3]); glow(p[0], p[1], 14 + 12 * z, m[1], .3 + .6 * z); s.dot(p[0], p[1], 3.4 + 1.6 * z, m[1]); s.dot(p[0], p[1], 1.5, '#fff');
        if (m[3] > 0 && m[3] < .3) s.alpha(1 - m[3] / .3, function () { g.strokeStyle = m[1]; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], 5 + 50 * m[3], 0, 6.2832); g.stroke(); });
      });
      // the radar
      s.alpha(.25, function () { g.fillStyle = '#000'; g.beginPath(); g.ellipse(R, 152, 30, 4, 0, 0, 6.2832); g.fill(); });
      s.box(R - 5, 136, 10, 12, 2, C.radar2); s.box(R - 16, 146, 32, 5, 2.5, C.radar2);
      s.box(R - 22, 98, 42, 41, 9, C.radar2); s.box(R - 22, 96, 38, 41, 9, C.radar); s.box(R - 25, 103, 7, 27, 3.5, C.lens); s.dot(R + 6, 106, 2.2, C.wrist);
      g.restore();
      // scene labels, in plain pixels
      var Y = function (y) { return (y - 180) * k + rh; }, lb = { align: 'center', halo: C.edge };
      if (two) s.text('neck', (X + 24) * k, Y(57), C.text, { halo: C.edge });
      s.text('wrist', wri[0] * k, Y(135) - 24 * k, C.text, lb); s.text('radar', (R - 2) * k, Y(96) - 11, C.text, lb);
      s.text(s.sq ? 'squeezing' : 'at rest', bx * k, Y(165), C.onDesk, { align: 'center' });

      // display: skin motion at the two spots during one heartbeat, and the delay between them
      var ph = h - rh, x0 = s.small ? 44 : 54, aw = w - x0 - 12, ah = (ph - 62) / 2, dw = WIN * 1000, z0 = two ? 0 : b.tw - b.tn;
      var XT = function (t) { return x0 + t / WIN * aw; }, row = [rh + 20 + ah, rh + 24 + 2 * ah], by0 = rh + ph - 27;
      s.box(0, rh, w, ph, 0, C.panel); s.box(0, rh, w, 3, 0, C.grid);
      s.text('skin motion seen by the radar', 12, rh + 14, C.tag, { weight: 500 }); if (w > 300) s.text('slow motion', w - 12, rh + 14, C.tag, { weight: 500, align: 'right' });
      for (var i = 1; i < 5; i++) s.line([[XT(i * .1), rh + 26], [XT(i * .1), row[1]]], C.grid, 1);
      function trace(q, key, y, col, upto, al) {
        var pts = []; q[key].forEach(function (v, i) { var t = i * WIN / (N - 1) - (two ? 0 : q.tw - q.tn); if (t >= 0 && (al < 1 ? t > upto : t <= upto)) pts.push([XT(t), y - s.clamp(v, -.05, 1.15) * ah * .84]); });
        if (pts.length > 1) s.alpha(al, function () { s.line(pts, col, al < 1 ? 1.5 : 2.3); }); return pts[pts.length - 1];
      }
      var now = T - b.z - z0;
      [['n', 'neck', C.neck, two], ['w', 'wrist', C.wrist, true]].forEach(function (r, j) {
        s.text(r[1], 12, row[j] - ah * .3, r[3] ? r[2] : C.tag, { size: s.small ? 11 : 12 }); s.line([[x0, row[j]], [w - 12, row[j]]], C.grid, 1);
        if (!r[3]) { s.text('no beam here', x0 + 8, row[j] - ah * .3, C.tag, { weight: 500, halo: C.panel }); return; }
        function has(q) { return q && !(q.miss && !j && two); }
        if (has(old)) trace(old, r[0], row[j], r[2], Math.max(0, now) + .02, .3);
        if (now > 0 && has(b)) { var e = trace(b, r[0], row[j], r[2], now, 1); if (e && now < WIN) { glow(e[0], e[1], 10, r[2], .7); s.dot(e[0], e[1], 3, r[2]); } }
      });
      // one bar per heartbeat: its length is the measured delay
      if (!two) { s.text('one spot: nothing to compare', x0, by0, C.ptext); return; }
      var up = PRE + .05, list = beats.filter(function (q) { return done(q, T); }).reverse(), nw = list[0] === b, f = nw ? s.ease((T - b.tw - .13) / .05) : 1;
      s.text('delay', 12, by0, C.ptext, { size: s.small ? 11 : 12 });
      list.slice(0, 4).forEach(function (q, i) {
        var y = by0 + (i ? (i - 1 + f) * 6 + 3 : 0), x = XT(up), L = q.ms / dw * aw * (i ? 1 : f);
        if (!i) {
          if (nw) { s.line([[x, row[0] - ah * .5], [x, y]], C.neck, 1.3, [3, 3]); s.line([[x + L, row[1] - ah * .42], [x + L, y]], C.wrist, 1.3, [3, 3]); }
          s.box(x, y - 4, L, 8, 2, C.ptext); s.alpha(f, function () { s.text(Math.round(q.ms) + ' ms', x + L + 8, y, C.ptext, { size: s.small ? 12 : 14, weight: 700 }); });
        } else s.alpha(.62 - i * .13, function () { s.box(x, y - 1.5, L, 3, 1.5, C.ptext); });
      });
    },
    read: function (s) {
      if (!s.on.two) return { value: 'unknown', note: 'one beam sees one spot', low: true };
      var q = beats.filter(function (b) { return done(b, s.t / SLOW); }).pop(), ms = q ? Math.round(q.ms) : 0;
      return { value: q ? ms + ' ms' : 'measuring…', note: q && q.ms < rest * .9 ? 'shorter during effort' : 'from neck to wrist' };
    }
  });
})();
