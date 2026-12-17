// 6G testbed: one radio signal carries data to a receiver and, at the same time, finds a moving target by its echo.
// Model (toy units): an 8-element array splits its power between two beams, 1/3 to the receiver and 2/3 to the target; a
// beam that is switched off leaves all power to the other. Array pattern: g(a) = sin(8x) / (8 sin x), x = pi/2 (sin a - sin a0), for the drawing.
// Each burst holds 64 random 16-point symbols d on 64 subcarriers. The receiver gets d + noise, SNR ~ power / distance^2.
// The testbed divides its echo by the d it sent and transforms it: a peak at range = delay * c / 2, SNR ~ power / range^4.
// Waves are slowed down to be seen; still echoes (walls, receiver) count as already removed.
(function () {
  var LOOP = 24, T = 2, V = 6.5, K = 64, SPAN = 16, RMAX = 6, BINS = 96, LV = [-.9487, -.3162, .3162, .9487], RAD = Math.PI / 180;
  var A = { x: .74, y: 1.9, a: -42 }, B = { x: 5.66, y: 1.9, a: -138 }, H = .46;   // the two arrays (metres, degrees), height of the beams
  var bursts, cache;
  function gain(a, a0) { var x = Math.PI / 2 * (Math.sin(a - A.a * RAD) - Math.sin(a0 - A.a * RAD)), d = 8 * Math.sin(x); return Math.abs(d) < 1e-6 ? 1 : Math.abs(Math.sin(8 * x) / d); }
  function target(t) { var p = (t / LOOP) * 6.2832 + 2.5; return { x: 3.05 + 1.2 * Math.cos(p), y: .75 + .38 * Math.sin(p) }; }
  function polar(p) { return { r: Math.hypot(p.x - A.x, p.y - A.y), a: Math.atan2(p.y - A.y, p.x - A.x) }; }
  function split(on) { return { data: on.data ? (on.sense ? 1 / 3 : 1) : 0, sense: on.sense ? (on.data ? 2 / 3 : 1) : 0 }; }
  function snr(P) { return 10 * Math.log10(200 * P.data); }
  // burst k: where it meets the target, and the range profile (dB above the noise) worked out from its echo
  function echo(k, P) {
    k = (k + 12) % 12; var key = k + '/' + P.sense; if (cache[key]) return cache[key];
    var b = bursts[k], o = target(k * T), q = polar(o), i, m; for (i = 0; i < 4; i++) { o = target(k * T + q.r / V); q = polar(o); }
    var amp = Math.sqrt(340 * P.sense) / (q.r * q.r), re = [], im = [], db = [], top = 0;
    for (m = 0; m < K; m++) {
      var w = .5 - .5 * Math.cos(6.2832 * (m + .5) / K), f = -6.2832 * m * q.r / SPAN, d = b.d[m], n = b.n[m], d2 = d[0] * d[0] + d[1] * d[1];
      re[m] = w * (amp * Math.cos(f) + (n[0] * d[0] + n[1] * d[1]) / d2 * .707); im[m] = w * (amp * Math.sin(f) + (n[1] * d[0] - n[0] * d[1]) / d2 * .707);
    }
    for (i = 0; i <= BINS; i++) {
      var sr = 0, si = 0, g = 6.2832 * i / BINS * RMAX / SPAN;
      for (m = 0; m < K; m++) { var c = Math.cos(g * m), z = Math.sin(g * m); sr += re[m] * c - im[m] * z; si += re[m] * z + im[m] * c; }
      db[i] = 10 * Math.log10((sr * sr + si * si) / (K * .375 * 1.89) + .05); if (db[i] > db[top]) top = i;
    }
    var l = db[top - 1] || 0, r = db[top + 1] || 0, fine = top + .5 * (l - r) / (l - 2 * db[top] + r);
    return cache[key] = { at: o, r: q.r, a: q.a, db: db, est: fine / BINS * RMAX, peak: db[top] };
  }
  // the latest range known at time t: from this burst once its echo is back, else from the one before
  function latest(t, P) { var k = Math.floor(t / T), e = echo(k, P); return t - k * T > 2 * e.r / V ? e : echo(k - 1, P); }

  ProjectSim('testbed-6g', {
    label: 'in a radio lab, an antenna array sends one signal in two beams. One beam carries data to a second array; the other follows a moving target, and its echo gives the distance to the target.',
    room: 7.5, duration: LOOP, start: 1.9, still: 8.86,
    colors: {
      light: { bg: '#dfe4f3', wall: '#c3cbe6', foam: '#8b99cd', foam2: '#7483bd', floor: '#eceef7', floor2: '#d6dbed', tile: 'rgba(50,60,120,.09)', text: '#22284a', dim: '#434b74', halo: 'rgba(236,238,247,.9)', sig: '#f07a12', sigT: '#9c3c00', echo: '#008577', echoT: '#005f55',
        frame: '#39406b', face: '#f7f8fd', elem: '#8d97bd', metal: '#aeb6cf', shine: '#ffffff', cart: '#4a5384', shade: 'rgba(40,45,90,.2)', bench: '#aab3d3', screen: '#171b36', grid: '#333a66', sText: '#e8ebfa', sDim: '#aab2d8', sSig: '#ffb95a', sEcho: '#5fe6d2', bad: '#c0362c' },
      dark: { bg: '#12152b', wall: '#1b2044', foam: '#333c78', foam2: '#272f62', floor: '#262c52', floor2: '#171b38', tile: 'rgba(170,185,255,.07)', text: '#eef0ff', dim: '#b4bce2', halo: 'rgba(20,24,50,.85)', sig: '#ffb24d', sigT: '#ffc777', echo: '#55e0cc', echoT: '#7ff0df',
        frame: '#5c66a3', face: '#1c2148', elem: '#7c87c0', metal: '#8f99bd', cart: '#6b76b4', shade: 'rgba(0,0,0,.4)', bench: '#0d1023', screen: '#090b1a', grid: '#2a3059', bad: '#ff8a7a' }
    },
    tag: 'tl',
    controls: [
      { id: 'data', text: 'Data', title: 'Beam to the receiver on or off', color: 'sig' },
      { id: 'sense', text: 'Sensing', title: 'Beam to the target on or off', color: 'echo' }
    ],
    init: function (s) {
      var r = s.rand(64), pick = function () { return LV[Math.floor(r() * 4)]; };
      var pair = function () { var m = Math.sqrt(-2 * Math.log(1 - r())), p = 6.2832 * r(); return [m * Math.cos(p), m * Math.sin(p)]; };   // Gaussian noise
      bursts = []; cache = {};
      for (var k = 0; k < 12; k++) { var b = { d: [], n: [], e: [] }; for (var m = 0; m < K; m++) { b.d.push([pick(), pick()]); b.n.push(pair()); b.e.push(pair()); } bursts.push(b); }
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, P = split(s.on), t = s.t, k = Math.floor(t / T), tb = t - k * T, i, j;
      var sh = h * .62, wall = Math.max(30, sh * .27), m = w / 6.4, ky = (sh - wall) / 2.75, any = P.data + P.sense > 0;
      var X = function (x, y, z) { return [x * m, wall + (2.75 - y) * ky - (z || 0) * m]; };   // the lab seen from the front and above
      var now = target(t), q = polar(now), e = echo(k, P), hit = e.r / V, back = 2 * hit, arrive = (B.x - A.x) / V;
      // room: foam wedges on the wall, floor tiles
      s.box(0, 0, w, wall, 0, C.wall); var fw = w / Math.round(w / 17), fy = Math.max(19, wall * .42);
      for (i = 0; i * fw < w; i++) { s.shape([[i * fw, wall], [(i + .5) * fw, fy], [(i + .5) * fw, wall]], C.foam); s.shape([[(i + .5) * fw, fy], [(i + 1) * fw, wall], [(i + .5) * fw, wall]], C.foam2); }
      var fl = g.createLinearGradient(0, wall, 0, sh); fl.addColorStop(0, C.floor2); fl.addColorStop(1, C.floor); s.box(0, wall, w, sh - wall, 0, fl);
      for (i = .4; i < 6.4; i += .8) s.line([X(i, 2.75), [w / 2 + (i * m - w / 2) * 1.12, sh]], C.tile, 1);
      for (j = .55; j < 2.75; j += .55) s.line([X(0, j), X(6.4, j)], C.tile, 1);
      var ring = []; for (i = 0; i <= 48; i++) { var o = target(i / 48 * LOOP); ring.push(X(o.x, o.y)); } s.alpha(.45, function () { s.line(ring, C.dim, 1.2, [1, 5]); });

      s.box(0, sh, w, h - sh, 0, C.bench);

      // beams, from the array pattern; then the burst travelling out along both, and the echo coming back
      function petal(a0, R, p) {
        var pts = [], c = X(A.x, A.y, H); for (var a = -100; a <= 22; a += 1.5) { var r = R * gain(a * RAD, a0); pts.push(X(A.x + r * Math.cos(a * RAD), A.y + r * Math.sin(a * RAD), H)); } pts.push(c);
        var gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], R * m); gr.addColorStop(0, C.sig); gr.addColorStop(1, C.sig + '30');
        s.alpha(.3 + .45 * p, function () { s.shape(pts, gr); }); s.alpha(.25 + .35 * p, function () { s.line(pts, C.sig, .8); });
      }
      if (P.data) petal(0, B.x - A.x + .1, P.data); if (P.sense) petal(q.a, q.r + .12, P.sense);
      function arc(c, r, a0, half, color, al, lw) { var pts = []; for (var f = -1; f <= 1.01; f += .2) pts.push(X(c.x + r * Math.cos(a0 + f * half), c.y + r * Math.sin(a0 + f * half), H)); s.alpha(al, function () { s.line(pts, color, lw); }); }
      for (i = 0; i < 4 && any; i++) {
        var r = V * tb - i * .2, f = 1 - i * .2; if (r < .12) continue;
        if (P.data && r < B.x - A.x - .1) arc(A, r, 0, .16, C.sig, f * (.45 + .55 * P.data), (2.2 + P.data) * s.u + .6);
        if (P.sense && r < e.r - .08) arc(A, r, e.a, .17, C.sig, f * (.45 + .55 * P.sense), (2.2 + P.sense) * s.u + .6);
        r = V * (tb - hit) - i * .2; if (P.sense && r > .14 && r < e.r - .1) { var near = 1 - r / e.r; arc(e.at, r, e.a + Math.PI, .24 + .34 * near, C.echo, f * .95, 2.4 * s.u + .6); arc(e.at, r, e.a + Math.PI, .5 + .4 * near, C.echo, f * (.12 + .3 * near), 1.6 * s.u + .4); }
      }

      // cables from the arrays to their screens
      [[A, -1], [B, 1]].forEach(function (a) { var c = X(a[0].x, a[0].y), x = w / 2 + a[1] * (w / 2 - 13); g.strokeStyle = C.frame; g.lineWidth = 1.6 * s.u + .6; g.beginPath(); g.moveTo(c[0], c[1]); g.bezierCurveTo(x, c[1], x, c[1] + 10, x, sh + 12); g.stroke(); });

      // arrays on stands; their elements light up when they send or receive
      function array(p, glow, col) {
        var d = [Math.sin(-p.a * RAD) * .42, Math.cos(p.a * RAD) * .42], c = X(p.x, p.y), hh = .3, lw = 5 * s.u + 1.5, at = function (a, b) { return X(p.x + a * d[0], p.y + a * d[1], H + b * hh); };
        g.save(); g.translate(c[0], c[1]); g.scale(1, .34); s.dot(0, 0, .42 * m, C.shade); g.restore();
        s.line([X(p.x, p.y, H), X(p.x, p.y, .12)], C.frame, 3.4 * s.u + 1); [[-.22, -.14], [.22, -.14], [.02, .2]].forEach(function (l) { s.line([X(p.x, p.y, .18), X(p.x + l[0], p.y + l[1])], C.frame, 2.2 * s.u + .8); });
        var q4 = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), at(-1, -1)]; s.shape(q4, C.frame); s.line(q4, C.frame, lw); s.shape([at(-.95, -.93), at(.95, -.93), at(.95, .93), at(-.95, .93)], C.face);
        for (var a = 0; a < 8; a++) for (var b = 0; b < 5; b++) { var z = at((a - 3.5) / 4.1, (b - 2) / 2.6); s.dot(z[0], z[1], 1.5 * s.u + .35, C.elem); if (glow > .02) s.alpha(glow, function () { s.dot(z[0], z[1], 1.9 * s.u + .5, col); }); }
      }
      var fade = function (x) { return x < 0 ? 0 : Math.exp(-x * 3.2); }, rx = P.sense ? fade(tb - back) : 0, tx = any ? fade(tb) : 0;
      array(A, Math.max(rx, tx), rx > tx ? C.echo : C.sig); array(B, P.data ? fade(tb - arrive) : 0, C.sig);

      // target: a metal ball on a small cart
      var c = X(now.x, now.y), ball = X(now.x, now.y, H), br = .17 * m + 1, lit = P.sense ? fade(tb - hit) : 0;
      g.save(); g.translate(c[0], c[1]); g.scale(1, .36); s.dot(0, 0, .34 * m, C.shade); g.restore();
      s.line([ball, [c[0], c[1] - .12 * m]], C.metal, 3 * s.u + 1); s.box(c[0] - .24 * m, c[1] - .17 * m, .48 * m, .15 * m, .06 * m, C.cart); [-1, 1].forEach(function (v) { s.dot(c[0] + v * .15 * m, c[1] - .01 * m, .055 * m, C.frame); });
      if (lit > .02) s.alpha(lit, function () { var gl = g.createRadialGradient(ball[0], ball[1], br * .8, ball[0], ball[1], br * 2.6); gl.addColorStop(0, C.echo + 'cc'); gl.addColorStop(1, C.echo + '00'); s.dot(ball[0], ball[1], br * 2.6, gl); });
      var bg = g.createRadialGradient(ball[0] - br * .35, ball[1] - br * .4, br * .1, ball[0], ball[1], br); bg.addColorStop(0, C.shine); bg.addColorStop(.45, C.metal); bg.addColorStop(1, C.cart); s.dot(ball[0], ball[1], br, bg);

      // labels
      var L = function (str, p, dy, color) { s.text(str, p[0], p[1] + dy, color, { align: 'center', halo: C.halo }); };
      L('target', c, 11, C.text); L('sender', [Math.max(34, A.x * m), X(0, A.y)[1]], 15, C.text); L('receiver', [Math.min(w - 36, B.x * m), X(0, B.y)[1]], 15, C.text);
      if (P.data) L('data', X(3.5, A.y, H), -12 * s.u - 6, C.sigT);

      if (P.sense && !s.small) L('echo', X(s.lerp(A.x, now.x, .68) - .06, s.lerp(A.y, now.y, .68), H), 16 * s.u + 9, C.echoT);

      // two instrument screens on the bench, each wired to its array
      var by = sh + 7, bh = h - by - 8, ew = (w - 24) * (s.small ? .6 : .66), dx = 16 + ew, dw = w - dx - 8;
      s.box(8, by, ew, bh, 7, C.screen); s.box(dx, by, dw, bh, 7, C.screen);
      s.text('echo by distance', 16, by + 11, P.sense ? C.sEcho : C.sDim); s.text('received data', dx + 8, by + 11, P.data ? C.sSig : C.sDim);
      var gx = 18, gw = ew - 20, gy = by + bh - 16, gh = bh - 36, GX = function (r) { return gx + r / RMAX * gw; }, GY = function (v) { return gy - s.clamp(v + 1, 0, 34) / 34 * gh; };
      for (i = 0; i <= RMAX; i += 2) { s.line([[GX(i), gy - gh], [GX(i), gy]], C.grid, 1); s.text(i + ' m', GX(i), gy + 8, C.sDim, { size: 10, weight: 500, align: i === 0 ? 'left' : i === RMAX ? 'right' : 'center' }); }
      s.line([[gx, gy], [gx + gw, gy]], C.grid, 1);
      if (P.sense) {
        var front = V * tb / 2, old = echo(k - 1, P), curve = function (db, a, b) { var pts = []; for (var n = 0; n <= BINS; n++) { var v = n / BINS * RMAX; if (v >= a && v <= b) pts.push([GX(v), GY(db[n])]); } return pts; };
        var nw = curve(e.db, 0, front), od = curve(old.db, front, RMAX), fresh = 1 - s.ramp(tb, 0, .35);   // the trace before fades as the new one is drawn
        if (od.length > 1) { s.alpha(.2 * fresh, function () { s.shape(od.concat([[GX(RMAX), gy], [od[0][0], gy]]), C.sEcho); }); s.alpha(.35 + .65 * fresh, function () { s.line(od, C.sEcho, 1.4 + .4 * fresh); }); }
        if (nw.length > 1) { s.alpha(.2, function () { s.shape(nw.concat([[nw[nw.length - 1][0], gy], [gx, gy]]), C.sEcho); }); s.line(nw, C.sEcho, 1.8); }
        if (front < RMAX) s.alpha(.7, function () { s.line([[GX(front), gy - gh], [GX(front), gy]], C.sText, 1); });
        var last = latest(t, P); if (last === e || front < last.est) s.alpha(last === e ? 1 : .45 + .55 * fresh, function () { s.dot(GX(last.est), GY(last.peak), 3.2, C.sText); });
      } else s.text('off', gx + gw / 2, gy - gh / 2, C.sDim, { align: 'center' });
      var cs = Math.min(dw - 14, bh - 24) / 2, cx = dx + dw / 2, cy = by + 19 + cs, sc = cs / 1.22, sd = Math.sqrt(.5 / (200 * (P.data || 1)));
      if (P.data) {
        LV.forEach(function (a) { LV.forEach(function (b) { g.strokeStyle = C.grid; g.lineWidth = 1; g.strokeRect(cx + a * sc - sc * .24, cy + b * sc - sc * .24, sc * .48, sc * .48); }); });
        [k - 1, k].forEach(function (n, v) {   // each burst's points come in as it reaches the receiver
          var b = bursts[(n + 12) % 12];
          for (i = 0; i < K; i++) { var age = t - n * T - arrive - i * .008; if (age > 0) s.alpha(v ? s.ramp(age, 0, .15) : 1 - s.ramp(tb - arrive, 0, .8), function () { s.dot(cx + (b.d[i][0] + b.e[i][0] * sd) * sc, cy + (b.d[i][1] + b.e[i][1] * sd) * sc, 1 + .7 * s.u, C.sSig); }); }
        });
      } else s.text('off', cx, cy, C.sDim, { align: 'center' });
    },
    read: function (s) {
      var P = split(s.on), e = P.sense ? latest(s.t, P) : null, d = P.data ? 'data SNR ' + Math.round(snr(P)) + ' dB' : 'no data sent';
      if (!P.data && !P.sense) return { value: 'idle', note: 'nothing is sent', low: true };
      return { value: e ? e.est.toFixed(1) + ' m' : 'no range', note: (e ? 'range · ' : '') + d, low: !e };
    }
  });
})();
