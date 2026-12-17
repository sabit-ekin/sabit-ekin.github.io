// Cognitive radio for CubeSats: three small satellites pass over a ground station and share a band of eight channels with
// its licensed users. The band is drawn as a spectrum waterfall: newest moment at the top, sliding down to the ground.
// Model: each channel is a two-state (busy/free) chain with exponential holding times, seeded (mean 1.5 s busy, 2.1 s free).
// Sensing on (idealised): a CubeSat listens before and while it sends; it keeps its channel while that is free, stops the
// moment a licensed user appears, and sends the rest on the nearest free channel, or waits when there is none.
// Sensing off: random channel for every message, sent blind; a message is lost if it overlaps a licensed user or another
// CubeSat, so the chance of a loss is at least the share of the band in use.
(function () {
  var N = 8, SATS = 3, LOOP = 24, SPAN = 4.4, MSG = .64, GAP = .14, WARM = 7, RUN = .8;   // SPAN: seconds of history in view
  var users, sats, msgs, done, rnd, mode, noise, ran = 0;

  function userAt(ch, t) { return users[ch].find(function (b) { return t >= b[0] && t < b[1]; }); }
  function free(ch, t, me) { return !userAt(ch, t) && !sats.some(function (q) { return q !== me && q.m && q.ch === ch; }); }
  function place(i, t) { return ((t / LOOP + i / SATS) % 1 + 1) % 1 * 1.24 - .12; }           // across the sky, 0..1 in view
  function setup(s) {
    var r = s.rand(41); rnd = s.rand(9); users = []; msgs = []; done = []; mode = s.on.sense;
    function hold(mean, min) { return min - Math.log(1 - r()) * (mean - min); }
    for (var c = 0; c < N; c++) for (var t = -WARM - 2 * r(), l = users[c] = []; t < LOOP + 1;) { t += hold(2.1, .7); var b = t + hold(1.5, .8); l.push([t, b, r()]); t = b; }
    sats = [0, 1, 2].map(function (i) { return { i: i, ch: 1 + i * 2, fx: 1 + i * 2, next: -WARM + i * .26, left: MSG, m: null, last: null }; });
    for (var q = -WARM; q < -.001; q += .02) tick(s, q, .02);
  }
  function finish(q, t, cut) { var m = q.m; m.b = t; q.m = null; q.next = t + GAP; q.left = cut ? Math.max(.3, q.left - (t - m.a)) : MSG; m.cut = cut; if (!cut) { done.push(!m.lost); if (done.length > 12) done.shift(); } }
  function tick(s, t, dt) {
    var sense = s.on.sense;
    sats.forEach(function (q) {
      var f = place(q.i, t), up = f > .03 && f < .97, m = q.m, best = -1, c;
      if (m) {
        if (sense && !m.blind && userAt(q.ch, t)) finish(q, t, true);
        else if (t - m.a >= q.left) finish(q, t, false);
      } else if (up && t >= q.next) {
        if (sense) { for (c = 0; c < N; c++) if (free(c, t, q) && (best < 0 || Math.abs(c - q.ch) < Math.abs(best - q.ch))) best = c; }
        else { best = Math.floor(rnd() * N); q.left = MSG; }
        if (best >= 0) { q.ch = best; q.m = { ch: best, a: t, b: null, lost: false, blind: !sense, hits: [], from: q.last && q.last.cut && t - q.last.b < .5 ? q.last : null }; q.last = q.m; msgs.push(q.m); }
      }
      q.fx += (q.ch - q.fx) * Math.min(1, dt * 20);
    });
    sats.forEach(function (q) {                                              // overlaps: the message is lost, and the other side is disturbed
      var m = q.m; if (!m || free(q.ch, t, q)) return;
      var h = m.hits[m.hits.length - 1]; if (h && t - h[1] < .05) h[1] = t; else m.hits.push([t, t]); m.lost = true;
    });
    msgs = msgs.filter(function (m) { return m.b == null || t - m.b < SPAN + RUN + .2; });
  }

  ProjectSim('cubesat-cr', {
    label: 'three CubeSats cross the sky over a ground station and share eight radio channels with licensed users. With sensing on they move their messages into the channels that are free; with sensing off they collide with the licensed users and messages are lost.',
    room: 8.8, duration: LOOP, start: 0, still: 9,
    colors: {
      light: { bg: '#dcebf5', sky1: '#7fb2dc', sky2: '#fbe3c8', fall: '#f4f8fc', lane: '#d5e1ee', user: '#e9ab3f', user2: '#f6cd7d', userEdge: '#b87812', sat: '#0f6f93', sat2: '#2b9fc4', beam: '#2b9fc4', lost: '#c42b45', ok: '#0b6b4d', num: '#2b1c00', ink: '#24384d', dim: '#24384d', ground: '#a9cdb0', ground2: '#86b596', body: '#f7f9fb', edge: '#4a5f76', panel: '#274d7d', cell: '#6d97cb', mark: '#ffffff', bar: '#e3edf6', bad: '#b4233c' },
      dark: { bg: '#0d1430', sky1: '#0b1030', sky2: '#3a2c63', fall: '#0c1229', lane: '#202a4d', user: '#c98a2b', user2: '#f0bd60', userEdge: '#ffd58a', sat: '#2fb7d6', sat2: '#8cecff', beam: '#63def5', lost: '#e2476a', ok: '#6fe3b4', num: '#1c1200', ink: '#e6ecff', dim: '#c3cdec', ground: '#1d4448', ground2: '#12292f', body: '#dfe6f5', edge: '#8fa2c9', panel: '#2c56a0', cell: '#7fa9ee', mark: '#ffffff', bar: '#141b3a', bad: '#ff8ba0' }
    },
    controls: [{ id: 'sense', text: 'Sensing', title: 'CubeSats listen for licensed users before and while they send', on: true, color: 'sat' }],
    init: setup,
    step: function (s, dt) { ran = performance.now(); tick(s, s.t, dt); },
    draw: function (s) {
      if (s.on.sense !== mode) { if (s.still || performance.now() - ran > 250) { var now = s.t; setup(s); for (var q = 0; q < now; q += .02) tick(s, q, .02); } mode = s.on.sense; }   // paused: show the other case at once
      var g = s.ctx, C = s.C, w = s.w, h = s.h, t = s.t, k = s.clamp(s.u, .72, 1.25), sense = s.on.sense;
      var skyH = Math.round(h * .22), barH = s.small ? 18 : 21, y0 = skyH + barH, y1 = h - (s.small ? 44 : 48), H = y1 - y0, v = H / SPAN, lw = w / N;
      var X = function (c) { return (c + .5) * lw; }, Y = function (a) { return y0 + (t - a) * v; }, skyY = function (f) { return skyH * (.4 + .5 * f * f); }, i;

      // sky
      var gr = g.createLinearGradient(0, 0, 0, skyH); gr.addColorStop(0, C.sky1); gr.addColorStop(1, C.sky2); g.fillStyle = gr; g.fillRect(0, 0, w, y0);
      if (s.dark) for (i = 0; i < 34; i++) s.alpha(.25 + .35 * ((i * 37 % 10) / 10), function () { s.dot((i * 0.6180 % 1) * w, (i * 0.7549 % 1) * skyH, .6 + (i % 3) * .3, C.ink); });

      // waterfall: lanes, faint noise, licensed users, messages
      g.save(); g.beginPath(); g.rect(0, y0, w, H + 2); g.clip();
      g.fillStyle = C.fall; g.fillRect(0, y0, w, H + 2);
      if (!noise) { noise = document.createElement('canvas'); noise.width = noise.height = 128; var n = noise.getContext('2d'), r = s.rand(3); n.fillStyle = '#7d93b5'; for (i = 0; i < 520; i++) { n.globalAlpha = .05 + .13 * r(); n.fillRect(Math.floor(r() * 64) * 2, Math.floor(r() * 64) * 2, 2 + 4 * r(), 2); } }
      g.save(); g.translate(0, y0 + (t * v) % 128); g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, -130, w, H + 260); g.restore();
      for (i = 1; i < N; i++) { g.fillStyle = C.lane; g.fillRect(i * lw - .5, y0, 1, H + 2); }
      users.forEach(function (l, c) {
        l.forEach(function (b, n) {
          if (b[0] > t || t - b[1] > SPAN) return;
          var a = b[1] > t ? y0 - 10 : Y(b[1]), e = Y(b[0]), x = c * lw + 2, bw = lw - 4; if (e - a < 1) return;
          g.save(); g.beginPath(); g.roundRect(x, a, bw, e - a, Math.min(6, (e - a) / 2)); g.clip();
          g.fillStyle = C.user; g.fillRect(x, a, bw, e - a);
          g.fillStyle = C.user2; for (var y = e - 3, j = 0; y > a; y -= 5, j++) { var z = .45 + .5 * Math.abs(Math.sin(j * 2.4 + n * 5 + c * 3)); g.globalAlpha = .5; g.fillRect(x + bw * (1 - z) / 2, y, bw * z, 2); }
          g.restore();
        });
      });
      msgs.forEach(function (m) {                                            // the licensed user feels the collision too: a torn red band across its block
        m.hits.forEach(function (f) { var a = Y(f[1] + .02), e = Y(f[0]), x = m.ch * lw + 2, bw = lw - 4, pts = [[x, e]], j; for (j = 0; j <= 8; j++) pts.push([x + bw * j / 8, a + (j % 2 ? 3 : -1)]); for (j = 8; j >= 0; j--) pts.push([x + bw * j / 8, e + (j % 2 ? -3 : 1)]); s.alpha(.42, function () { s.shape(pts, C.lost); }); });
      });
      msgs.forEach(function (m) {                                            // a hop: the rest of a message moves to another channel
        var o = m.from; if (o) s.alpha(.75, function () { var a = Y(o.b) + 2, e = Y(m.a) - 2, d = Math.sign(m.ch - o.ch) * Math.min(lw * .25, 12); if (m.ch !== o.ch) s.line([[X(o.ch) + d, a], [X(m.ch) - d, e]], C.sat, 2, [.1, 4.5]); });
      });
      msgs.forEach(function (m) {
        var a = m.b == null ? y0 - 8 : Y(m.b) + 1, e = Y(m.a) - 1, L = Math.max(3, e - a), cw = Math.min(lw * .5, 24), x = X(m.ch), mid = Y((m.a + (m.b == null ? t : m.b)) / 2), old = m.b == null ? 0 : (t - m.b) / SPAN;
        if (m.b != null && a > y1 + 4) return;
        s.alpha(m.lost ? 1 - s.ramp(old, .45, .85) : 1, function () {
          s.box(x - cw / 2 - 1.5, a - 1.5, cw + 3, L + 3, 7, C.fall); s.box(x - cw / 2, a, cw, L, 6, m.lost ? C.lost : C.sat);
          if (m.b == null) return;
          if (m.lost) { var d = Math.min(5, L * .26); s.line([[x - d, mid - d], [x + d, mid + d]], C.mark, 2); s.line([[x - d, mid + d], [x + d, mid - d]], C.mark, 2); }
          else if (L > 12) { var ew = cw * .6, eh = Math.min(ew * .68, L * .5); g.strokeStyle = C.fall; g.lineWidth = 1.3; g.lineJoin = 'round'; g.strokeRect(x - ew / 2, mid - eh / 2, ew, eh); s.line([[x - ew / 2, mid - eh / 2], [x, mid + eh * .1], [x + ew / 2, mid - eh / 2]], C.fall, 1.3); }
        });
      });
      g.restore();

      // ground and receiver
      gr = g.createLinearGradient(0, y1 - 8, 0, h); gr.addColorStop(0, C.ground); gr.addColorStop(1, C.ground2); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, y1 + 5); g.quadraticCurveTo(w / 2, y1 - 9, w, y1 + 5); g.lineTo(w, h); g.lineTo(0, h); g.fill();
      var dx = w / 2, dy = y1 + 8, got = 0;
      msgs.forEach(function (m) {
        if (m.lost || m.b == null) return; var p = (t - m.b - SPAN + .25) / RUN; if (p <= 0) return;
        if (p >= 1) { got = Math.max(got, 1 - (p - 1) * 3); return; }
        var f = s.ease(p), x = s.lerp(X(m.ch), dx, f), y = s.lerp(y1 + 2, dy - 4, f) - Math.sin(Math.PI * f) * 4; s.dot(x, y, 3.6 - 1.2 * f, C.sat);
      });
      if (got > 0) [0, .5].forEach(function (o) { var p = 1 - got + o * got; s.alpha((1 - p) * .9, function () { g.strokeStyle = C.sat; g.lineWidth = 2; g.beginPath(); g.arc(dx, dy - 9 * k, (6 + 18 * p) * k, 3.5, 5.9); g.stroke(); }); });
      s.line([[dx - 7 * k, dy + 22 * k], [dx, dy + 6 * k], [dx + 7 * k, dy + 22 * k]], C.edge, 2.4 * k);
      g.fillStyle = C.body; g.strokeStyle = C.edge; g.lineWidth = 1.4; g.beginPath(); g.moveTo(dx - 17 * k, dy - 3 * k); g.quadraticCurveTo(dx, dy + 21 * k, dx + 17 * k, dy - 3 * k); g.closePath(); g.fill(); g.stroke();
      s.line([[dx, dy + 5 * k], [dx, dy - 9 * k]], C.edge, 1.6); s.dot(dx, dy - 9 * k, 2.6 * k, C.sat);
      s.box(8, h - 32, 11, 11, 3, C.user); s.text('licensed user', 24, h - 26, C.ink);
      s.box(9.5, h - 16, 8, 12, 3, C.sat); s.text('CubeSat', 24, h - 10, C.ink);

      // what the CubeSats know about each channel
      g.fillStyle = C.bar; g.fillRect(0, skyH, w, barH);
      sats.forEach(function (q) {                                            // beams, under the channel marks
        var m = q.m; if (!m) return; var x = place(q.i, t) * w, y = skyY(x / w - .5), bx = (q.fx + .5) * lw, c = m.lost ? C.lost : C.beam;
        s.alpha(.4, function () { s.shape([[x - 1.5, y], [x + 1.5, y], [bx + lw * .26, y0], [bx - lw * .26, y0]], c); });
        s.line([[x, y], [bx, y0 - 1]], m.lost ? C.lost : C.sat, 1.6, m.lost ? [4, 4] : null);
      });
      for (i = 0; i < N; i++) {
        var busy = !!userAt(i, t), mine = sats.some(function (q) { return q.m && q.ch === i; }), x = X(i), y = skyH + barH / 2, R = barH / 2 - 2.5;
        if (sense && busy) { s.box(x - lw / 2 + 2, skyH + 2, lw - 4, barH - 2, [5, 5, 0, 0], C.user); s.text(String(i + 1), x, y + .5, C.num, { align: 'center', size: 11 }); }
        else if (sense && mine) { s.dot(x, y, R + 1, C.sat); s.text(String(i + 1), x, y + .5, C.fall, { align: 'center', size: 11 }); }
        else if (sense) { s.dot(x, y, R, C.bar); g.strokeStyle = C.ok; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, R, 0, 6.2832); g.stroke(); s.text(String(i + 1), x, y + .5, C.ok, { align: 'center', size: 11 }); }
        else s.text('?', x, y + .5, C.dim, { align: 'center', size: 12 });
      }

      // CubeSats
      sats.forEach(function (q) {
        var x = place(q.i, t) * w, f = x / w - .5, y = skyY(f), z = 8.5 * k;
        g.save(); g.translate(x, y); g.rotate(f * .3);
        [-1, 1].forEach(function (d) { var px = d > 0 ? z * .75 : -z * 2.75; s.line([[0, 0], [d * z, 0]], C.edge, 2); s.box(px, -z * .55, z * 2, z * 1.1, 2, C.panel); g.fillStyle = C.cell; for (var j = 0; j < 4; j++) g.fillRect(px + 1.5 + j * (z * 2 - 2) / 4, -z * .55 + 1.5, (z * 2 - 2) / 4 - 1.2, z * 1.1 - 3); });
        s.box(-z * .72, -z * .72, z * 1.44, z * 1.44, 2.5, C.edge); s.box(-z * .72 + 1.2, -z * .72 + 1.2, z * 1.44 - 2.4, z * 1.44 - 2.4, 2, C.body); s.dot(0, z * .05, z * .28, C.sat); g.restore();
      });
    },
    read: function () {
      var ok = done.filter(Boolean).length, n = done.length;
      return { value: ok + ' of ' + n, note: 'last messages got through', low: n > 0 && ok / n < .8 };
    }
  });
})();
