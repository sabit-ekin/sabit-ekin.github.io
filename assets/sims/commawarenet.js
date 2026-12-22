// CommAwareNet: a smart room at dusk where a ceiling light and a terahertz beam share the work of two users.
// Model (metres, toy units). Both users want the same data rate D.
//  - Light: the lamp is lit anyway, so it carries the desk user's data for free: Lambertian line of sight,
//    h = cos(phi) cos(psi) / d^2, and SNR goes with h^2.
//  - Terahertz: one narrow beam shared in time. Direct path: SNR = K / d^2, cut when the straight line crosses the
//    bookshelf (segment against box). Path by the smart surface: SNR = K r / (d1 + d2)^2, mirror-like with a loss r; each tile
//    gets the phase -2 pi (d1 + d2) / wavelength that makes all the small reflections add up at the user (that pattern is drawn,
//    with a wavelength of 0.7 m, far longer than a real terahertz one, so that it can be seen).
//  - A user with capacity C = log2(1 + SNR) needs the beam for D / C of the time. Terahertz energy = the sum of these shares
//    (at most 1); when the sum is above 1, everybody on the beam gets less.
// Everything is a function of the time and the two switches, so a switch also works while paused.
(function () {
  var RX = 7, RY = 3.7, RZ = 2.65, T = 20;                                           // room; the back corner is 0,0,0
  var AP = [.12, 2.5, 2.3], LAMP = [1.95, 1.95, 2.05], DESK = [1.95, 2, .98], SH = { x0: 4.2, x1: 4.5, y0: 1, y1: 2.9, z: 1.8 };
  var SURF = { x: 5.5, z: 1.58, w: 1.7, h: 1.15, nx: 9, nz: 6 }, K = 2500, LOSS = .22, D = 2.66;
  var WALK = [[3.3, 2.5], [4.4, 3.42], [5.45, 2.9], [5.95, 2.25], [6.2, 1.3], [5.5, .62], [4.35, .5], [3.45, 1.1]];
  var path = [], len = 0, stop2 = 0, books;

  // the stroll: a closed smooth curve through WALK, with a rest at the first point and one behind the bookshelf
  for (var i = 0; i < WALK.length; i++) for (var j = 0; j < 24; j++) {
    var a = WALK[(i + 7) % 8], b = WALK[i], c = WALK[(i + 1) % 8], e = WALK[(i + 2) % 8], f = j / 24;
    var p = [0, 1].map(function (k) { return .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * f * f * f); });
    if (path.length) len += Math.hypot(p[0] - path[path.length - 1][0], p[1] - path[path.length - 1][1]);
    p.push(len); path.push(p); if (i === 3 && !j) stop2 = len;
  }
  len += Math.hypot(path[0][0] - path[path.length - 1][0], path[0][1] - path[path.length - 1][1]); path.push([path[0][0], path[0][1], len]);
  function glide(t, a, b) { var q = Math.max(0, Math.min(1, (t - a) / (b - a))), r = .16; return (q < r ? q * q / (2 * r) : q > 1 - r ? 1 - r - (1 - q) * (1 - q) / (2 * r) : q - r / 2) / (1 - r); }
  function walker(t) {                                                                // x, y, distance walked, speed 0..1, heading
    t = (t % T + T) % T; var s = t < 11 ? stop2 * glide(t, 1.6, 6.2) : stop2 + (len - stop2) * glide(t, 11, 19), i = 1;
    while (i < path.length - 1 && path[i][2] < s) i++;
    var a = path[i - 1], b = path[i], f = (s - a[2]) / (b[2] - a[2] || 1), m = Math.min(Math.max(t < 11 ? Math.min(t - 1.6, 6.2 - t) : Math.min(t - 11, 19 - t), 0) * 2, 1);
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: s, m: m, hx: b[0] - a[0], hy: b[1] - a[1] };
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
  function hit(a, b) {                                                                // where the line a-b enters the bookshelf (0..1), or -1
    var lo = 0, hi = 1, A = [SH.x0, SH.y0, 0], B = [SH.x1, SH.y1, SH.z];
    for (var k = 0; k < 3; k++) { var d = b[k] - a[k] || 1e-9, u = (A[k] - a[k]) / d, v = (B[k] - a[k]) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); }
    return lo < hi ? lo : -1;
  }
  function tablet(p) { return [p.x, p.y, 1.12]; }
  function clear(t) { return hit(AP, tablet(walker(t))) < 0 ? 1 : 0; }
  function mean(t, back, span) { for (var n = 0, i = 0; i < 12; i++) n += clear(t - back - span * i / 12); return n / 12; }   // tracking takes a moment: fades in and out
  function cap(snr) { return Math.log(1 + snr) / Math.LN2; }
  function model(s) {
    var w = walker(s.t), u = tablet(w), sc = [SURF.x, .05, SURF.z], direct = mean(s.t, 0, .35), bounce = s.on.surface ? 1 - mean(s.t, .12, .4) : 0;
    var d1 = dist(AP, sc) + dist(sc, u), via = direct < .5, cW = !via ? cap(K / Math.pow(dist(AP, u), 2)) : s.on.surface ? cap(K * LOSS / (d1 * d1)) : 0;
    var ld = dist(LAMP, DESK), co = (LAMP[2] - DESK[2]) / ld, lh = co * co / (ld * ld), cL = s.on.light ? cap(1000 * lh * lh) : 0;
    var byLight = Math.min(1, cL / D), need = (1 - byLight) * D / cap(K / Math.pow(dist(AP, DESK), 2)), needW = cW ? D / cW : 0, sum = need + needW, k = Math.min(1, 1 / (sum || 1));
    return { w: w, u: u, sc: sc, direct: direct, bounce: bounce, via: via, at: hit(AP, u), desk: byLight + (1 - byLight) * k, walk: needW ? k : 0, deskT: need * k, walkT: needW * k, energy: Math.min(1, sum) };
  }

  ProjectSim('commawarenet', {
    label: 'a room seen from a corner. The ceiling light carries data to a person at a desk while a narrow terahertz beam follows a person walking with a tablet. When a bookshelf blocks the beam, a smart surface on the wall redirects it around the shelf.',
    room: 8.8, duration: T, start: 3.6, still: 8.4,
    colors: {
      light: { bg: '#4a4468', bg2: '#37325a', wall: '#6f6590', wall2: '#5d547f', trim: '#8b80ab', floor: '#8f7a8c', floor2: '#836f83', slab: '#453d62', line: 'rgba(255,240,230,.10)', shade: 'rgba(24,16,44,.34)', sky1: '#2e4a7d', sky2: '#e79a7c', wood: '#b98a6b', wood2: '#8e6550', wood3: '#694838', cloth: '#e2856e', cloth2: '#7fa8c9', skin: '#f0c7a6', hair: '#43304a', pants: '#2c2745', screen: '#26223f', hard: '#3a2f55', tile: '#4d4372', gold: '#ffd77a', thz: '#7ff3df', leaf: '#6fae8d', pot: '#c96f62', rug: '#6d5c86', text: '#fff8ee', dim: '#e3dcf2', chip: 'rgba(30,24,54,.88)', halo: 'rgba(45,39,72,.85)', bad: '#b3261e', warn: '#ff9d8c' },
      dark: { bg: '#1d1a30', bg2: '#131124', wall: '#443c63', wall2: '#383155', trim: '#5f5680', floor: '#5c4d62', floor2: '#544659', slab: '#272140', sky1: '#132349', sky2: '#8a5266', wood: '#8d6750', wood2: '#684a3c', wood3: '#472f28', pants: '#1c182e', screen: '#16132a', hard: '#241c3a', tile: '#332b52', rug: '#473a5e', chip: 'rgba(14,11,28,.9)', halo: 'rgba(20,17,36,.85)', bad: '#ff9d8c' }
    },
    tag: 'bl',
    controls: [
      { id: 'surface', text: 'Surface', title: 'Smart surface on the wall: redirects the terahertz beam', color: 'thz' },
      { id: 'light', text: 'Light link', title: 'Send data over the ceiling light; without it, the terahertz beam serves both users', color: 'gold' }],
    init: function (s) {
      var r = s.rand(11), hues = ['#e2856e', '#7fa8c9', '#e8c07a', '#8fb79a', '#c7a3cf', '#efe2cf'];
      books = []; for (var q = 0; q < 4; q++) for (var y = SH.y0 + .1; y < SH.y1 - .22;) { var b = .07 + r() * .08; if (r() > .16) books.push([y, b, .07 + q * .43, .2 + r() * .13, hues[r() * 6 | 0]]); y += b + .012; }
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, M = model(s), P = M.w;
      // ---- view from a corner: the camera stands higher when the card is taller ----
      var az = .39, z = 1 + .08 * s.ramp(h / w, .68, .84), ca = Math.cos(az), sa = Math.sin(az), el, k, W = RX * ca + RY * sa, H;
      for (el = .72; ; el -= .03) { H = (RX * sa + RY * ca) * Math.sin(el) + RZ * Math.cos(el) + .16; k = (w - 18) / W * z; if (H * k <= h - 18 || el < .5) break; }
      k = Math.min(k, (h - 18) / H); var se = Math.sin(el), ce = Math.cos(el), ox = (w - W * k) / 2 + RY * sa * k, oy = (h - H * k) / 2 + RZ * ce * k;
      function pt(x, y, z) { return [ox + (x * ca - y * sa) * k, oy + ((x * sa + y * ca) * se - (z || 0) * ce) * k]; }
      function at(q) { return pt(q[0], q[1], q[2]); }
      function face(qs, color) { s.shape(qs.map(at), color); }
      function block(x0, x1, y0, y1, z0, z1, top, front, side) {
        face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], front); face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], side); face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top);
      }
      function flat(x, y, r, fn) { var c = pt(x, y); g.save(); g.translate(c[0], c[1]); g.scale(1, se); fn(r * k); g.restore(); }   // circles lying on the floor
      function glow(x, y, r, color, a) {                                              // fades to the same color: the kit's s.glow fades to black, which leaves a dark ring here
        var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, color); q.addColorStop(1, color + '00'); s.alpha(a, function () { s.dot(x, y, r, q); });
      }
      function shadow(x, y, r) { flat(x, y, r, function (R) { glow(0, 0, R, '#140c28', .5); }); }

      // ---- room ----
      var bg = g.createRadialGradient(w * .5, h * .45, 10, w * .5, h * .5, w * .75); bg.addColorStop(0, C.bg); bg.addColorStop(1, C.bg2); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      block(0, RX, 0, RY, -.16, 0, C.floor, C.slab, C.slab);
      for (var i = 1; i < 8; i++) { var fx = RX * i / 8; s.line([pt(fx, 0), pt(fx, RY)], C.line, 1); } for (i = 1; i < 4; i++) s.line([pt(0, RY * i / 4), pt(RX, RY * i / 4)], C.line, 1);
      face([[0, 0, 0], [RX, 0, 0], [RX, 0, RZ], [0, 0, RZ]], C.wall); face([[0, 0, 0], [0, RY, 0], [0, RY, RZ], [0, 0, RZ]], C.wall2);
      s.line([pt(0, RY, RZ), pt(0, 0, RZ), pt(RX, 0, RZ)], C.trim, Math.max(2, .07 * k)); s.line([pt(0, RY, .03), pt(0, 0, .03), pt(RX, 0, .03)], C.shade, Math.max(1, .05 * k));
      // window with the evening sky
      var w1 = pt(.7, 0, 2.2), w2 = pt(.7, 0, 1.05), sky = g.createLinearGradient(0, w1[1], 0, w2[1] + .5 * k); sky.addColorStop(0, C.sky1); sky.addColorStop(1, C.sky2);
      face([[.62, 0, .97], [3.28, 0, .97], [3.28, 0, 2.28], [.62, 0, 2.28]], C.trim); face([[.7, 0, 1.05], [3.2, 0, 1.05], [3.2, 0, 2.2], [.7, 0, 2.2]], sky);
      face([[.7, 1.05], [.7, 1.3], [1.1, 1.3], [1.1, 1.5], [1.4, 1.5], [1.4, 1.2], [2.2, 1.2], [2.2, 1.42], [2.6, 1.42], [2.6, 1.05]].map(function (q) { return [q[0], 0, q[1]]; }), C.shade);
      s.line([pt(1.95, 0, 1.05), pt(1.95, 0, 2.2)], C.trim, Math.max(1.5, .05 * k));
      flat(5.85, 2.1, 1.05, function (R) { s.dot(0, 0, R, C.rug); g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, R * .8, 0, 7); g.stroke(); });
      // warm light of the lamp on the floor and the wall
      flat(LAMP[0], LAMP[1], 2.3, function (R) { glow(0, 0, R, C.gold, .42); }); var lw = pt(1.95, 0, 1.7); glow(lw[0], lw[1], 1.9 * k, C.gold, .2);

      // ---- smart surface: each tile shows its phase ----
      var on = s.on.surface, X0 = SURF.x - SURF.w / 2, Z0 = SURF.z - SURF.h / 2, tw = SURF.w / SURF.nx, th = SURF.h / SURF.nz, m = .07;
      if (M.bounce > .02) { var gc = at(M.sc); glow(gc[0], gc[1], 1.5 * k, C.thz, .34 * M.bounce); }
      face([[X0 - m, 0, Z0 - m], [X0 + SURF.w + m, 0, Z0 - m], [X0 + SURF.w + m, 0, Z0 + SURF.h + m], [X0 - m, 0, Z0 + SURF.h + m]], C.hard);
      for (i = 0; i < SURF.nx; i++) for (var j = 0; j < SURF.nz; j++) {
        var x = X0 + i * tw, z = Z0 + j * th, q = [x + tw / 2, 0, z + th / 2], o = .012, t4 = [[x + o, 0, z + o], [x + tw - o, 0, z + o], [x + tw - o, 0, z + th - o], [x + o, 0, z + th - o]];
        face(t4, C.tile); if (on) { g.globalAlpha = (.1 + .8 * M.bounce) * (.5 + .5 * Math.cos(6.2832 * (dist(AP, q) + dist(q, M.u)) / .7)) + .05; face(t4, C.thz); g.globalAlpha = 1; }
      }

      // ---- beams: a thin line with moving dashes ----
      function beam(a, b, f) {
        if (f < .03) return; var A = at(a), B = at(b); s.alpha(f, function () {
          s.alpha(.2, function () { s.line([A, B], C.thz, Math.max(5, .17 * k)); }); s.line([A, B], C.thz, Math.max(1.4, .035 * k));
          g.save(); g.lineDashOffset = -(s.t * 46) % 20; s.line([A, B], '#fff', Math.max(2, .05 * k), [4, 16]); g.restore(); });
      }
      function person(x, y, z, shirt, walk, dist, dir) {                              // dir: where the person looks on the screen (-1, 1; 0 = at us)
        var p = pt(x, y, z), K1 = k * ce, b = Math.abs(Math.sin(dist * 4.2)) * .03 * walk * K1, X = p[0], Y = p[1] - b, st = Math.sin(dist * 4.2) * .24 * walk * k, lw = .17 * k;
        s.line([[X - .08 * k, Y - .85 * K1], [X - .08 * k + st, p[1] - .05 * K1]], C.pants, lw); s.line([[X + .08 * k, Y - .85 * K1], [X + .08 * k - st, p[1] - .05 * K1]], C.pants, lw);
        s.box(X - .22 * k, Y - 1.52 * K1, .44 * k, .78 * K1, .17 * k, shirt); s.dot(X, Y - 1.77 * K1, .19 * k, C.skin);
        g.fillStyle = C.hair; g.beginPath(); g.arc(X - dir * .025 * k, Y - 1.8 * K1, .2 * k, Math.PI * .98 + dir * .25, Math.PI * 2.02 + dir * .25); g.fill();
      }
      function walkman() {
        var dir = P.hx * ca - P.hy * sa < 0 ? -1 : 1, K1 = k * ce; shadow(P.x, P.y, .5); person(P.x, P.y, 0, C.cloth, P.m, P.s, dir);
        var c = at(M.u), X = c[0] + dir * .06 * k; s.line([[X - dir * .22 * k, c[1] - .22 * K1], [X - dir * .14 * k, c[1] + .06 * K1], [X, c[1] + .06 * K1]], C.skin, .09 * k);
        s.box(X - .15 * k, c[1] - .12 * K1, .3 * k, .24 * K1, 2, C.screen); s.box(X - .11 * k, c[1] - .085 * K1, .22 * k, .17 * K1, 1, M.walk ? C.thz : C.hard);
      }
      var behind = P.x < 4.4 && P.y < SH.y1 || P.y < .8 && P.x < 5, cut = M.at >= 0, stopAt = cut ? [0, 1, 2].map(function (n) { return s.lerp(AP[n], M.u[n], M.at); }) : M.u, share = function (f) { return f ? .55 + .45 * Math.min(1, f * 1.6) : 0; };

      // ---- things from back to front ----
      beam(AP, M.sc, M.bounce * share(M.walkT));
      var pl = pt(6.62, .42); shadow(6.62, .42, .45); for (i = -2; i < 3; i++) { g.save(); g.translate(pl[0], pl[1] - .4 * k); g.rotate(i * .42); g.fillStyle = C.leaf; g.beginPath(); g.ellipse(0, -.42 * k, .1 * k, .4 * k, 0, 0, 7); g.fill(); g.restore(); } s.box(pl[0] - .19 * k, pl[1] - .42 * k, .38 * k, .44 * k, .08 * k, C.pot);
      // desk user: sits behind the desk, facing us
      shadow(1.95, 1.75, 1); person(1.95, 1.2, -.4, C.cloth2, 0, 0, 0);
      block(1.15, 1.3, 1.6, 2.35, 0, .7, C.wood2, C.wood3, C.wood3); block(2.6, 2.75, 1.6, 2.35, 0, .7, C.wood2, C.wood2, C.wood3); block(1.1, 2.8, 1.55, 2.4, .68, .76, C.wood, C.wood2, C.wood3);
      face([[1.7, 1.95, .77], [2.2, 1.95, .77], [2.2, 2.02, 1.1], [1.7, 2.02, 1.1]], C.screen); var dr = at(DESK);
      if (behind) { walkman(); beam(AP, M.u, M.direct * share(M.walkT)); } else beam(AP, stopAt, Math.max(M.direct * share(M.walkT), cut && !on ? .5 : 0));
      // bookshelf
      shadow(4.35, 1.95, 1.2); block(SH.x0, SH.x1, SH.y0, SH.y1, 0, SH.z, C.wood, C.wood2, C.wood2);
      for (i = 0; i < 4; i++) face([[SH.x1, SH.y0 + .07, .06 + i * .43], [SH.x1, SH.y1 - .07, .06 + i * .43], [SH.x1, SH.y1 - .07, .42 + i * .43], [SH.x1, SH.y0 + .07, .42 + i * .43]], C.wood3);
      books.forEach(function (b) { g.globalAlpha = s.dark ? .62 : .9; face([[SH.x1, b[0], b[2]], [SH.x1, b[0] + b[1], b[2]], [SH.x1, b[0] + b[1], b[2] + b[3]], [SH.x1, b[0], b[2] + b[3]]], b[4]); }); g.globalAlpha = 1;
      if (!behind) { walkman(); if (!cut) beam(AP, M.u, M.direct * share(M.walkT)); }
      beam(M.sc, M.u, M.bounce * share(M.walkT));
      if (cut) { var xp = at(stopAt); s.alpha(1 - M.direct, function () { s.line([xp, at(M.u)], C.warn, 1.2, [2, 5]); s.dot(xp[0], xp[1], 6.5, C.chip); s.line([[xp[0] - 2.6, xp[1] - 2.6], [xp[0] + 2.6, xp[1] + 2.6]], C.warn, 1.8); s.line([[xp[0] + 2.6, xp[1] - 2.6], [xp[0] - 2.6, xp[1] + 2.6]], C.warn, 1.8); }); }
      beam(AP, DESK, share(M.deskT));

      // ---- ceiling light: wide soft cone with slow dots when it carries data ----
      var lp = at(LAMP), r0 = .26 * k, r1 = .95 * k, fl = pt(LAMP[0], LAMP[1], .76), cone = g.createLinearGradient(0, lp[1], 0, fl[1] + r1 * se); cone.addColorStop(0, C.gold); cone.addColorStop(1, 'rgba(255,215,122,.05)');
      s.alpha(s.on.light ? .5 : .26, function () { g.fillStyle = cone; g.beginPath(); g.moveTo(lp[0] - r0, lp[1]); g.lineTo(fl[0] - r1, fl[1]); g.ellipse(fl[0], fl[1], r1, r1 * se, 0, Math.PI, 0, true); g.lineTo(lp[0] + r0, lp[1]); g.fill(); });
      if (s.on.light) for (i = -1; i < 2; i++) s.packets([[lp[0] + i * r0 * .5, lp[1] + 3], [dr[0] + i * .2 * k, dr[1] - .06 * k]], '#fff3cf', s.t * 1.1 + i * .33, .42 * k, Math.max(1.6, .042 * k));
      s.line([pt(1.95, 0, RZ), pt(1.95, 1.95, RZ), [lp[0], lp[1] - .1 * k]], C.hard, Math.max(1.5, .04 * k));
      glow(lp[0], lp[1], .8 * k, C.gold, .5); g.fillStyle = C.hard; g.beginPath(); g.ellipse(lp[0], lp[1] - .02 * k, .34 * k, .34 * k * se, 0, 0, 7); g.fill(); s.box(lp[0] - .34 * k, lp[1] - .13 * k, .68 * k, .12 * k, .05 * k, C.hard); g.fillStyle = C.gold; g.beginPath(); g.ellipse(lp[0], lp[1] + .02 * k, .27 * k, .27 * k * se * .8, 0, 0, 7); g.fill();
      // terahertz source on the left wall
      var ap = at(AP); glow(ap[0], ap[1], .5 * k, C.thz, .4); s.box(ap[0] - .13 * k, ap[1] - .16 * k, .26 * k, .32 * k, .07 * k, C.hard); s.dot(ap[0] + .04 * k, ap[1], Math.max(2, .06 * k), C.thz);

      // ---- labels ----
      var big = s.small ? 10 : 11; s.text('terahertz', ap[0] - .16 * k, ap[1] - .34 * k, C.text, { size: big, halo: C.halo });
      var sl = pt(SURF.x, 0, SURF.z + SURF.h / 2 + .24); s.text('smart surface', Math.min(sl[0], w - 42), sl[1], C.text, { size: big, align: 'center', halo: C.halo });
      function chip(str, x, y, level, color) {                                       // what serves a user, with bars for the data received
        g.font = '600 ' + big + 'px "Noto Sans", system-ui, sans-serif'; var cw = g.measureText(str).width + 27; x = s.clamp(x - cw / 2, 4, w - cw - 4); y = Math.min(y, h - 11);
        s.box(x, y - 9, cw, 18, 9, C.chip); for (var b = 0; b < 3; b++) { var f = level * 3 > b + .5; s.box(x + 7 + b * 4, y + 4 - (4 + b * 2.5), 3, 4 + b * 2.5, 1, f ? color : 'rgba(255,255,255,.28)'); }
        s.text(str, x + 21, y + .5, level ? C.text : C.warn, { size: big });
      }
      var lf = pt(1.2, 2.4); chip(s.on.light ? 'light' : 'direct', lf[0], lf[1] + 13, M.desk, s.on.light ? C.gold : C.thz);
      var wp = pt(P.x, P.y); chip(!M.walk ? 'no link' : M.via ? 'via surface' : 'direct', wp[0], wp[1] + 13, M.walk, C.thz);
    },
    read: function (s) {
      var M = model(s), d = Math.round((M.desk + M.walk) * 50);
      return { value: 'Data ' + d + '%', note: !M.walk ? 'one user is cut off' : M.via ? 'surface redirects the beam' : 'both users served', low: !M.walk };
    }
  });
})();
