// UAV-to-wearable links: a drone circles a person in a metal hall and stops to send a very short (ultra-wideband) pulse to
// a worn sensor. The direct path and the echoes arrive one after another; behind the body the echoes carry the link.
// Model: 3-D image method, one bounce each off floor, roof and side walls (the side toward the viewer is open, and the far
// end answers later than the chart shows). A path of length d arrives after d / c with power -20 log10(d) dB, less the loss
// of its bounce and of the body: 90 dB per metre inside torso or head (ellipsoids), at most 26 dB, when the wave creeps
// around. The loss values, the noise and the level needed are illustrative.
(function () {
  var C0 = .3, HX = 3.5, HY = 3.3, HZ = 7, R = 2, ALT = 2.45;                     // metres per ns; hall half width, height, far end; orbit
  var STOPS = 8, T = 2.8, FLY = .9, RATE = 24, SPAN = 34, LIMIT = -30, TOP = -5, LOW = -38;   // seconds per stop, ns shown per second, dB
  var MIRRORS = [{ name: 'Floor echo', a: 1, at: 0, loss: 8 }, { name: 'Roof echo', a: 1, at: HY, loss: 1 }, { name: 'Wall echo', a: 0, at: -HX, loss: 1 }, { name: 'Wall echo', a: 0, at: HX, loss: 1 }];
  var BODY = [{ c: [0, 1.12, 0], r: [.2, .44, .24] }, { c: [.02, 1.7, 0], r: [.16, .17, .16] }];
  var WORN = [{ name: 'chest', p: [.22, 1.27, -.04] }, { name: 'wrist', p: [.07, .9, -.31] }, { name: 'head', p: [.02, 1.91, 0] }], worn = 0;
  var noise = [], bar = null;

  function mix(a, b, f) { return a.map(function (v, i) { return v + (b[i] - v) * f; }); }
  function len(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
  function inside(a, b) {                                                        // metres of a-b inside the body, and where it enters (0..1)
    var L = len(a, b), m = 0, enter = 1;
    BODY.forEach(function (e) {
      var A = 0, B = 0, D = -1;
      for (var i = 0; i < 3; i++) { var p = (a[i] - e.c[i]) / e.r[i], q = (b[i] - a[i]) / e.r[i]; A += q * q; B += p * q; D += p * p; }
      var k = B * B - A * D; if (k <= 0) return;
      k = Math.sqrt(k); var f = Math.max(0, (-B - k) / A), g = Math.min(1, (-B + k) / A); if (g > f) { m += (g - f) * L; enter = Math.min(enter, f); }
    });
    return { m: m, enter: enter };
  }
  function paths(s, tx) {                                                        // every path from the drone to the sensor
    var rx = WORN[worn].p, out = [{ name: 'Direct path', pts: [tx, rx], loss: 0 }];
    if (s.on.echo) MIRRORS.forEach(function (m) { var im = tx.slice(); im[m.a] = 2 * m.at - im[m.a]; out.push({ name: m.name, pts: [tx, mix(im, rx, (m.at - im[m.a]) / (rx[m.a] - im[m.a])), rx], loss: m.loss }); });
    out.forEach(function (p) {
      p.d = 0; var m = 0; for (var i = 1; i < p.pts.length; i++) { p.d += len(p.pts[i - 1], p.pts[i]); m += inside(p.pts[i - 1], p.pts[i]).m; }
      p.body = Math.min(26, 90 * m); p.ns = p.d / C0; p.db = -20 * Math.log10(p.d) - p.loss - p.body;
    });
    return out;
  }
  function state(p) { return p.body > 20 ? 'blocked' : p.body > 6 ? 'weaker' : ''; }
  function best(ps) { return ps.reduce(function (a, b) { return b.db > a.db ? b : a; }); }
  function spot(k) { var a = -k * 2 * Math.PI / STOPS; return [R * Math.cos(a), ALT, R * Math.sin(a)]; }
  function now(s) {                                                              // where the drone is, and how far the current pulse has come
    var k = Math.floor(s.t / T), q = s.t - k * T, f = k - 1 + s.ease(q / FLY), p = spot(f), ns = (q - FLY) * RATE;
    p[1] += .03 * Math.sin(s.t * 2.2);
    return { k: k, pos: p, ns: ns, tilt: s.ease(q / FLY) * (1 - s.ease(q / FLY)) * 4 * (p[2] > 0 ? 1 : -1) };
  }

  ProjectSim('uav-wearables', {
    label: 'a drone circles a person in a metal hall and sends short radio pulses to a sensor worn on the body. A chart shows the direct path and the echoes from floor, roof and walls arriving one after another. When the body blocks the direct path, the echoes still reach the sensor.',
    room: 5.4, duration: STOPS * T, start: 3 * T + 2.3, still: 4 * T + FLY + 31.2 / RATE,
    colors: {
      light: { bg: '#dbe4ec', back: '#c9d5e0', side: '#b7c6d4', roof: '#a9bac9', floor: '#e6dfd3', floor2: '#cfc5b4', rib: 'rgba(52,78,104,.16)', foam: 'rgba(52,78,104,.22)', lamp: '#ffffff', crate: '#c2a37c', crate2: '#a98a64', shade: 'rgba(40,45,60,.22)',
        panel: '#f7f9fb', grid: 'rgba(40,60,85,.13)', text: '#1d2c3d', dim: '#4a5b6d', tag: '#24384b', direct: '#c2410c', echo: '#2451c4', echoFill: 'rgba(36,81,196,.14)', halo: 'rgba(247,249,251,.9)',
        skin: '#c98f6b', hair: '#3a2c2a', shirt: '#4c7a78', sleeve: '#3d6664', legs: '#35435a', legs2: '#2a3548', sensor: '#ffd23f', rim: '#1d2c3d', drone: '#2a3646', drone2: '#51637a', rotor: 'rgba(42,54,70,.3)', bad: '#b42318' },
      dark: { bg: '#141b26', back: '#26344a', side: '#1d293b', roof: '#172130', floor: '#33404f', floor2: '#202a38', rib: 'rgba(170,200,235,.09)', foam: 'rgba(170,200,235,.16)', lamp: '#fff3d0', crate: '#6d5a45', crate2: '#544534', shade: 'rgba(0,0,0,.38)',
        panel: '#0d131c', grid: 'rgba(180,205,235,.13)', text: '#eef3f9', dim: '#a9b8ca', tag: '#c3d0df', direct: '#ffab4a', echo: '#6fc3ff', echoFill: 'rgba(111,195,255,.16)', halo: 'rgba(13,19,28,.88)',
        skin: '#d9a37f', hair: '#120e10', shirt: '#5f9a96', sleeve: '#4b7f7c', legs: '#5b6d8c', legs2: '#46556f', rim: '#0d131c', drone: '#dfe7f0', drone2: '#92a4ba', rotor: 'rgba(223,231,240,.3)', bad: '#ff8a7a' }
    },
    tag: 'tl',
    controls: [
      { id: 'echo', text: 'Echoes', title: 'Metal walls, roof and floor that reflect the pulses, or walls lined with absorber', on: true, color: 'echo' },
      { id: 'worn', text: 'Sensor', title: 'Move the sensor: chest, wrist or head', press: function () { worn = (worn + 1) % WORN.length; } }
    ],
    init: function (s) { var r = s.rand(11); for (var i = 0; i < 241; i++) noise[i] = .5 + r(); },
    draw: function (s) {
      if (!bar && (bar = document.querySelector('[data-sim="uav-wearables"] .sim-read'))) bar.style.minWidth = '100px';   // a steady width: else the bar may wrap for some readings only, and the canvas changes height
      var g = s.ctx, C = s.C, w = s.w, h = s.h, hs = Math.round(h * .63), S = Math.min((hs - 12) / 3.75, w / 8.3), cx = w / 2, hy = hs - 9 - 1.6 * S, n = now(s);
      function M(z) { return S * 7 / (7 + z); }                                   // pixels per metre at depth z; the eye is 1.6 m up, 7 m away
      function P(p) { var m = M(p[2]); return [cx + p[0] * m, hy - (p[1] - 1.6) * m]; }
      function glow(x, y, r, c, a) { s.alpha(a, function () { var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c + '00'); s.dot(x, y, r, q); }); }   // fades to the same color (c: #rrggbb)
      function quad(a, color) { s.shape(a.map(P), color); }
      var ps = paths(s, n.pos), flying = n.ns < 0, rx = WORN[worn].p, top = best(ps), lit = .3 + .25 * s.clamp(Math.max(1 + n.ns / 6, -2.6 - n.ns / 6), 0, 1);

      // ---- the hall ----
      g.save(); g.beginPath(); g.rect(0, 0, w, hs); g.clip();
      s.box(0, 0, w, hs, 0, C.bg);
      var Z = -3, X = HX, Y = HY, i, k;
      quad([[-X, Y, Z], [X, Y, Z], [X, Y, HZ], [-X, Y, HZ]], C.roof);
      quad([[-X, 0, Z], [-X, Y, Z], [-X, Y, HZ], [-X, 0, HZ]], C.side); quad([[X, 0, Z], [X, Y, Z], [X, Y, HZ], [X, 0, HZ]], C.side);
      quad([[-X, 0, HZ], [X, 0, HZ], [X, Y, HZ], [-X, Y, HZ]], C.back);
      var fl = g.createLinearGradient(0, P([0, 0, HZ])[1], 0, hs); fl.addColorStop(0, C.floor2); fl.addColorStop(1, C.floor); quad([[-X, 0, Z], [X, 0, Z], [X, 0, HZ], [-X, 0, HZ]], fl);
      if (s.on.echo) {                                                           // ribbed metal, or rows of absorber wedges
        for (i = -X + .35; i < X; i += .35) s.line([P([i, 0, HZ]), P([i, Y, HZ])], C.rib, 1.5);
        for (i = -2.5; i < HZ; i += .6) [-X, X].forEach(function (x) { s.line([P([x, 0, i]), P([x, Y, i])], C.rib, 1.5); });
      } else {
        g.fillStyle = C.foam; g.beginPath();
        for (k = .25; k < Y; k += .5) for (i = -X + .25; i < X; i += .5) { var a = P([i - .18, k - .15, HZ]), b = P([i, k + .17, HZ]), c = P([i + .18, k - .15, HZ]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); }
        [-X, X].forEach(function (x) { for (k = .25; k < Y; k += .5) for (i = -1.75; i < HZ; i += .5) { var a = P([x, k - .15, i - .18]), b = P([x, k + .17, i]), c = P([x, k - .15, i + .18]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); } });
        g.fill();
      }
      [-1.9, 1.9].forEach(function (x) { quad([[x - .22, Y, -.3], [x + .22, Y, -.3], [x + .22, Y, 3], [x - .22, Y, 3]], C.lamp); });
      [[-2.9, 0, .8], [-2.2, 0, .55], [2.6, 0, .7]].forEach(function (q) { var a = P([q[0] - q[2] / 2, q[2], 2.6]), m = q[2] * M(2.6); s.box(a[0], a[1], m, m, 2, C.crate); s.box(a[0], a[1] + m * .42, m, m * .16, 0, C.crate2); });
      function disc(x, z, r) { var p = P([x, 0, z]); g.fillStyle = C.shade; g.beginPath(); g.ellipse(p[0], p[1], r * M(z), r * M(z) * .22, 0, 0, 6.2832); g.fill(); }
      disc(0, 0, .48); disc(n.pos[0], n.pos[2], .42);
      var ring = []; for (i = 0; i <= 48; i++) ring.push(P([R * Math.cos(i * Math.PI / 24), ALT, R * Math.sin(i * Math.PI / 24)]));
      s.alpha(.45, function () { s.line(ring, C.dim, 1, [2, 5]); });

      // ---- paths, pulses, drone and person, from back to front ----
      function leg(p, i) {
        var a = p.pts[i - 1], b = p.pts[i], q = inside(a, b), col = p.name === 'Direct path' ? C.direct : C.echo, f = s.clamp((p.db + 36) / 26, p === ps[0] ? .5 : .12, 1), hit = q.m > .04;
        s.alpha(lit * (p === ps[0] ? 1.6 : 1 + .6 * s.clamp(1 - (top.db - p.db) / 4, 0, 1)) * (.35 + .65 * f), function () {
          s.line([P(a), P(hit ? mix(a, b, q.enter) : b)], col, (1 + 1.6 * f) * Math.max(.8, s.u)); if (hit) s.line([P(mix(a, b, q.enter)), P(b)], col, 1.5, [2, 4]);
        });
      }
      function along(p, d) { for (var i = 1; i < p.pts.length; i++) { var L = len(p.pts[i - 1], p.pts[i]); if (d <= L || i === p.pts.length - 1) return { p: mix(p.pts[i - 1], p.pts[i], Math.min(1, d / L)), i: i }; d -= L; } }
      function pulse(p) {
        var d = n.ns * C0; if (flying || d > p.d + .5) return;
        var e = along(p, Math.min(d, p.d)), b = along(p, Math.max(0, d - .55)), pts = [P(b.p)], col = p.name === 'Direct path' ? C.direct : C.echo, f = s.clamp((p.db + 38) / 26, .25, 1), q = P(e.p);
        if (e.i > b.i) { pts.push(P(p.pts[1])); glow(P(p.pts[1])[0], P(p.pts[1])[1], 13 * s.u + 4, col, .7); } pts.push(q);
        s.alpha(.35 + .65 * f, function () { s.line(pts, col, 2.5 + 2.5 * f * s.u); }); if (d < p.d) { glow(q[0], q[1], 9 * s.u + 4, col, .6); s.dot(q[0], q[1], 2 + 1.6 * s.u, col); s.dot(q[0], q[1], 1 + .7 * s.u, '#fff'); }
      }
      function draw(front) {
        ps.forEach(function (p) { for (var i = 1; i < p.pts.length; i++) if (((p.pts[i - 1][2] + p.pts[i][2]) / 2 < .3) === front) leg(p, i); });
        if ((n.pos[2] < .3) === front) drone();
        ps.forEach(function (p) { if (!flying && (along(p, Math.min(p.d, n.ns * C0)).p[2] < .3) === front) pulse(p); });
      }
      function drone() {
        var p = P(n.pos), m = M(n.pos[2]) * .95; g.save(); g.translate(p[0], p[1]); g.rotate(n.tilt * .12);
        if (!flying && n.ns < 12) s.alpha(.5 * (1 - n.ns / 12), function () { g.strokeStyle = C.direct; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, (.3 + n.ns * .07) * m, 0, 6.2832); g.stroke(); });
        s.line([[-.17 * m, .05 * m], [-.2 * m, .19 * m]], C.drone2, .035 * m); s.line([[.17 * m, .05 * m], [.2 * m, .19 * m]], C.drone2, .035 * m);
        s.line([[-.42 * m, -.07 * m], [0, 0], [.42 * m, -.07 * m]], C.drone2, .06 * m); s.line([[-.28 * m, -.12 * m], [0, 0], [.28 * m, -.12 * m]], C.drone2, .04 * m);
        [[-.28, -.15, .15], [.28, -.15, .15], [-.42, -.11, .2], [.42, -.11, .2]].forEach(function (q, i) {
          g.fillStyle = C.rotor; g.beginPath(); g.ellipse(q[0] * m, q[1] * m, q[2] * m, q[2] * m * .24, 0, 0, 6.2832); g.fill(); var c = Math.cos(s.t * 17 + i) * q[2] * m; s.line([[q[0] * m - c, q[1] * m], [q[0] * m + c, q[1] * m]], C.drone, 1.2);
        });
        s.box(-.18 * m, -.1 * m, .36 * m, .18 * m, .08 * m, C.drone); s.dot(0, .11 * m, .05 * m, C.direct); g.restore();
      }
      function person() {
        var Q = function (x, y) { return P([x, y, 0]); }, m = S;
        s.line([Q(-.06, .8), Q(-.1, .1)], C.legs2, .19 * m); s.line([Q(.06, .8), Q(.08, .1)], C.legs, .2 * m);
        s.line([Q(-.08, .05), Q(.02, .05)], C.rim, .1 * m); s.line([Q(.1, .05), Q(.21, .05)], C.rim, .1 * m);
        var a = Q(-.2, 1.53); s.box(a[0], a[1], .4 * m, .8 * m, .17 * m, C.shirt);
        a = Q(.02, 1.7); s.line([Q(0, 1.6), Q(0, 1.45)], C.skin, .13 * m); s.dot(a[0], a[1], .165 * m, C.skin);
        g.fillStyle = C.hair; g.beginPath(); g.arc(a[0], a[1], .172 * m, 2.1, 5.9); g.closePath(); g.fill(); s.dot(a[0] + .1 * m, a[1] + .005 * m, .018 * m + .4, C.rim);
        s.line([Q(-.03, 1.4), Q(-.05, 1.14)], C.sleeve, .14 * m); s.line([Q(-.05, 1.14), Q(.06, .9)], C.skin, .1 * m); a = Q(.08, .85); s.dot(a[0], a[1], .065 * m, C.skin);
      }
      draw(false); person(); draw(true);
      var r = P(rx), e = 0; if (!flying) ps.forEach(function (p) { var q = n.ns - p.ns; if (q > 0 && q < 5) e = Math.max(e, (1 - q / 5) * s.clamp((p.db + 34) / 22, 0, 1)); });   // the sensor lights up with each arrival
      glow(r[0], r[1], (10 + 16 * e) * s.u + 4, C.sensor, .35 + .5 * e); s.box(r[0] - 4 * s.u - 1.5, r[1] - 4 * s.u - 1.5, 8 * s.u + 3, 8 * s.u + 3, 2.5, C.rim); s.box(r[0] - 2.6 * s.u - 1, r[1] - 2.6 * s.u - 1, 5.2 * s.u + 2, 5.2 * s.u + 2, 1.5, C.sensor);
      g.restore();

      // ---- received power against delay ----
      s.box(0, hs, w, h - hs, 0, C.panel);
      var ax = 12, aw = w - 24, ay = h - 17, ah = ay - hs - 24, A = function (ns) { return ax + ns / SPAN * aw; }, B = function (db) { return ay - s.clamp((db - LOW) / (TOP - LOW), 0, 1) * ah; };
      var cur = paths(s, spot(n.k)), old = paths(s, spot(n.k - 1)), at = flying ? 0 : Math.min(n.ns, SPAN), N = 240;
      function level(ps, ns, i) { var v = Math.pow(10, -3.5) * noise[i]; ps.forEach(function (p) { var q = (ns - p.ns) / .32; if (q * q < 16) v += Math.pow(10, p.db / 10) * Math.exp(-q * q); }); return 10 * Math.log10(v); }
      function curve(ps, from, to, a) {
        var pts = []; for (var i = 0; i <= N; i++) { var ns = i / N * SPAN; if (ns >= from && ns <= to) pts.push([A(ns), B(level(ps, ns, i))]); } if (pts.length < 2) return;
        s.alpha(a, function () { s.shape([[pts[0][0], ay]].concat(pts, [[pts[pts.length - 1][0], ay]]), C.echoFill); s.line(pts, C.echo, 1.8); });
        g.save(); g.beginPath(); g.rect(0, hs, A(ps[0].ns + 1.2), h - hs); g.clip(); s.alpha(a, function () { s.line(pts.filter(function (p) { return p[0] > A(ps[0].ns - 1.4); }), C.direct, 2.4); }); g.restore();
      }
      for (i = 0; i <= 30; i += 10) { s.line([[A(i), ay], [A(i), hs + 24]], C.grid, 1); s.text(i + (i === 30 ? ' ns' : ''), A(i), h - 8, C.dim, { size: 10, weight: 500, align: i ? 'center' : 'left' }); }
      s.line([[ax, ay], [ax + aw, ay]], C.dim, 1);
      var shownPs = flying ? old : cur; curve(old, at, SPAN, flying ? 1 : .3); if (!flying) { curve(cur, 0, at, 1); if (at < SPAN) s.line([[A(at), ay], [A(at), hs + 24]], C.text, 1.2); }
      s.text('received at the ' + WORN[worn].name, w - 10, hs + 12, C.text, { align: 'right' });
      var d = shownPs[0], ec = shownPs.slice(1), hid = state(d);
      if (flying || n.ns > d.ns) s.text(hid ? (s.small ? '' : 'direct, ') + hid : 'direct', Math.max(ax, A(d.ns) - (hid ? (s.small ? 54 : 88) : 40)), B(Math.max(d.db, -33)) - 9, C.direct, { halo: C.halo });
      if (ec.length) { var b1 = best(ec); if (flying || n.ns > b1.ns) s.text(b1.name.split(' ')[0].toLowerCase(), A(b1.ns) + (b1.ns > 24 ? -6 : 2), B(b1.db) - 8, C.echo, { halo: C.halo, align: b1.ns > 24 ? 'right' : 'left' }); }
    },
    read: function (s) {
      var n = now(s), all = paths(s, spot(n.k)), got = all.filter(function (p) { return p.ns <= n.ns; });   // what has arrived of this pulse; before that, the last stop's result
      if (!got.length) got = all = paths(s, spot(n.k - 1));
      var b = best(got), hid = state(all[0]);
      if (b.db < LIMIT) return got.length < all.length ? { value: 'Waiting…', note: 'direct is ' + hid } : { value: 'Link lost', note: 'direct is blocked', low: true };
      return { value: b.name, note: hid ? (b === all[0] ? 'body weakens it' : 'direct is ' + hid) : 'arrives at ' + Math.round(b.ns) + ' ns' };
    }
  });
})();
