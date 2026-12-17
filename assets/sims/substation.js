// Substation protection: four acoustic sensors on the fence hear a loud sound, locate it, and alert operators if it is a gunshot.
// Model (distances in meters, map to scale): sensor i hears the sound at t_i = |p - s_i| / 343 m/s, plus a timing error of up to
// 1 ms; the drawing slows this K times. Each time difference puts the source on a hyperbola, |p - s_i| - |p - s_1| = 343 (t_i - t_1);
// the position is the least-squares fit to the three differences. The classifier is a stand-in for the AI: a logistic score of the
// rise time and the length of the sound heard (gunshot: short and sudden; horn and thunder: slow and long). No measured data.
(function () {
  var K = 8, V = 343, E = 9, T0 = .7, FX = 38, FY = 26, ROAD = 51;   // E: seconds per event, T0: when the sound starts, FX and FY: half the fence
  var SENS = [[-FX, -FY], [FX, -FY], [FX, FY], [-FX, FY]], HOUSE = [25, 10];
  var KINDS = {   // loudness (0..1) q seconds after the sound arrives, and the distance between the crests drawn
    shot: { name: 'gunshot', gap: 4, env: function (q) { return Math.exp(-q / .02) + .22 * Math.exp(-Math.pow((q - .085) / .014, 2)); } },
    horn: { name: 'truck horn', gap: 8, env: function (q) { return Math.min(1, q / .04) * (q < .27 ? .8 : .8 * Math.max(0, 1 - (q - .27) / .05)); } },
    thunder: { name: 'thunder', gap: 13, env: function (q) { return Math.min(1, q / .16) * Math.exp(-Math.max(0, q - .2) / .22) * (.72 + .28 * Math.sin(q * 41)); } }
  };
  var LOOP = [['shot', 17, -46], ['horn'], ['thunder', -640, -190]];
  var MORE = [['shot', 57, -8], ['horn', 24], ['shot', 3, -46], ['thunder', 600, -230], ['shot', -61, -4]], more = 0;   // the Next button goes through these
  var ev, roadShift, pic, picKey;

  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function truckX(t) { return -130 + (83 + 2.4 * t + roadShift) % 260; }
  function hash(i) { var v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); }

  function event(s, def, slot) {
    var k = KINDS[def[0]], p = def[0] === 'horn' ? [truckX(slot * E + T0), ROAD + 2.4] : [def[1], def[2]], rnd = s.rand(11 + Math.round(p[0])), e = { kind: def[0], k: k, p: p };
    e.lead = Math.max(0, Math.hypot(p[0], p[1]) - 105) / V;                                       // a far sound is shown from when it nears the map
    e.t = SENS.map(function (q) { return dist(p, q) / V + (rnd() - .5) * .002; });                 // arrival times, s
    e.at = e.t.map(function (q) { return T0 + (q - e.lead) * K; });                                // the same on the drawing's clock
    e.order = [0, 1, 2, 3].sort(function (a, b) { return e.t[a] - e.t[b]; });
    e.near = dist(p, SENS[e.order[0]]); e.last = e.at[e.order[3]]; e.done = e.last + 1.3;          // done: the verdict
    var f = e.order[0], diff = e.order.slice(1).map(function (i) { return [i, V * (e.t[i] - e.t[f])]; });
    e.curves = diff.map(function (d) {                                                            // hyperbola around sensors f and i, nearer to f
      var A = SENS[f], B = SENS[d[0]], D = dist(A, B), c = D / 2, a = Math.min(d[1] / 2, c * .999), b = Math.sqrt(c * c - a * a), ux = (A[0] - B[0]) / D, uy = (A[1] - B[1]) / D, pts = [];
      for (var i = -40; i <= 40; i++) { var th = i / 40 * 3, x = a * Math.cosh(th), y = b * Math.sinh(th); pts.push([(A[0] + B[0]) / 2 + ux * x - uy * y, (A[1] + B[1]) / 2 + uy * x + ux * y]); }
      return { at: e.at[d[0]], pts: pts };
    });
    var best = [0, 0], step = 20;                                                                 // least squares: a grid that closes in, slowly, since the valley is narrow
    for (var pass = 0; pass < 11; pass++, step /= 2) {
      var c0 = best, low = Infinity;
      for (var i = -10; i <= 10; i++) for (var j = -10; j <= 10; j++) {
        var q = [c0[0] + i * step, c0[1] + j * step], err = 0, r = dist(q, SENS[f]);
        diff.forEach(function (d) { var z = dist(q, SENS[d[0]]) - r - d[1]; err += z * z; });
        if (err < low) { low = err; best = q; }
      }
    }
    e.est = best; e.far = Math.hypot(best[0], best[1]) > 150;
    e.side = (best[1] < -15 ? 'north' : best[1] > 15 ? 'south' : '') + (Math.abs(best[0]) < 30 ? '' : (Math.abs(best[1]) > 15 ? '-' : '') + (best[0] > 0 ? 'east' : 'west'));
    var top = 0, rise = 0, len = 0, n; for (n = 0; n < 900; n++) top = Math.max(top, k.env(n / 1000));
    for (n = 0; n < 900; n++) { var m = k.env(n / 1000) / top; if (!rise && m > .9) rise = n + 1; if (m > .2) len++; }
    e.score = 1 / (1 + Math.exp(rise / 25 + len / 110 - 3.2)); e.threat = e.score > .5;
    return e;
  }

  // where things go: the map, then the panel beside it (wide) or below it (narrow)
  function layout(s) {
    var wide = s.w > 400, w = s.w, h = s.h, pw = wide ? Math.round(w * .33) : w, ph = wide ? h : Math.round(s.clamp(h * .37, 88, 120)), L = { wide: wide, mw: wide ? w - pw : w, mh: wide ? h : h - ph };
    L.px = wide ? L.mw : 0; L.py = wide ? 0 : L.mh; L.pw = pw; L.ph = ph; L.k = Math.min(L.mw / 152, L.mh / 120);
    L.X = function (x) { return L.mw / 2 + x * L.k; }; L.Y = function (y) { return L.mh / 2 + y * L.k; }; L.P = function (p) { return [L.X(p[0]), L.Y(p[1])]; };
    if (wide) { L.tr = [L.px + 12, 26, pw - 22, h - 168]; L.cl = [L.px + 12, h - 126, pw - 24]; L.op = [L.px + 10, h - 58, pw - 20, 46]; }
    else { var c = Math.round(w * .56); L.tr = [8, L.py + 5, c - 14, ph - 10]; L.cl = [c + 4, L.py + 13, w - c - 14]; L.op = [c + 2, L.py + ph - 42, w - c - 10, 35]; }
    return L;
  }

  // the part that never moves, drawn once per size and theme
  function backdrop(s, L) {
    var key = [s.w, s.h, s.dark].join(); if (key === picKey) return; picKey = key;
    var d = Math.min(devicePixelRatio || 1, 2), C = s.C, g, k = L.k, X = L.X, Y = L.Y, r = s.rand(5), i;
    pic = document.createElement('canvas'); pic.width = L.mw * d; pic.height = L.mh * d; g = pic.getContext('2d'); g.scale(d, d);
    function rect(x, y, w, h, rad, c) { g.fillStyle = c; g.beginPath(); g.roundRect(X(x), Y(y), w * k, h * k, rad * k); g.fill(); }
    function disc(x, y, q, c) { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), q * k, 0, 6.2832); g.fill(); }
    function wire(a, c, w, dash) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); a.forEach(function (p, n) { g[n ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1])); }); g.stroke(); g.setLineDash([]); }
    function glow(x, y, q, a) { var v = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), q * k); v.addColorStop(0, C.lamp); v.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = v; g.fillRect(X(x - q), Y(y - q), 2 * q * k, 2 * q * k); g.globalAlpha = 1; }
    function block(x, y, w, h, z, top, side) { rect(x + 1.5, y + 1, w + 2.5, h + 1.5, 1.5, C.shade); rect(x, y, w, h, 1.2, side); rect(x, y - z, w, h, 1.2, top); }   // a box seen from above and a little from the front
    var sky = g.createLinearGradient(0, 0, L.mw * .5, L.mh); sky.addColorStop(0, C.land); sky.addColorStop(1, C.bg); g.fillStyle = sky; g.fillRect(0, 0, L.mw, L.mh);
    rect(-400, ROAD - 5, 800, 10, 0, C.road); rect(HOUSE[0] - 4, FY, 8, ROAD - FY - 4, 0, C.road); wire([[-200, ROAD], [200, ROAD]], C.mark, Math.max(1, .7 * k), [5 * k, 5 * k]);
    for (i = 0; i < 60; i++) {                                                                    // trees
      var x = (r() - .5) * 230, y = (r() - .5) * 190, q = 2.6 + r() * 2.4;
      if ((Math.abs(x) < FX + 9 && Math.abs(y) < FY + 9) || Math.abs(y - ROAD) < 11 || (Math.abs(x) < 46 && y < 0) || (Math.abs(x) < 68 && Math.abs(y) < 24)) continue;
      disc(x + 1.4, y + 1.6, q, C.shade); disc(x, y, q, C.tree); disc(x - q * .25, y - q * .3, q * .6, C.leaf);
    }
    rect(-FX - 1, -FY - 1, 2 * FX + 5, 2 * FY + 5, 3, C.shade); rect(-FX - 2, -FY - 2, 2 * FX + 4, 2 * FY + 4, 3, C.pad);
    glow(-14, 8, 30, .34); glow(HOUSE[0], 14, 24, .4);
    for (i = 0; i < 3; i++) wire([[-300, -27 + i * 9], [-54, -22 + i * 9], [-28, -17 + i * 4]], C.wire, 1);   // the power line coming in, the busbars, the transformers
    wire([[-54, -26], [-54, 0]], C.wire, 1.8 * k); wire([[-57, -17], [-51, -9]], C.wire, k); wire([[-51, -17], [-57, -9]], C.wire, k); for (i = 0; i < 3; i++) disc(-54, -22 + i * 9, 1.3, C.bush);
    for (i = 0; i < 3; i++) { wire([[-28, -17 + i * 4], [28, -17 + i * 4]], C.steel, Math.max(1.2, .8 * k)); [-28, -10, 10, 28].forEach(function (x) { disc(x, -17 + i * 4, 1.1, C.bush); }); }
    [-23, -2].forEach(function (x) {
      [-4, 0, 4].forEach(function (o, n) { wire([[x + o, -17 + n * 4], [x + o, 5]], C.wire, 1); });
      block(x - 10, 4, 3, 10, 2, C.fin, C.side); block(x + 7, 4, 3, 10, 2, C.fin, C.side); block(x - 7, 2, 14, 14, 3.5, C.unit, C.side); [-4, 0, 4].forEach(function (o) { disc(x + o, 4, 1.5, C.bush); });
    });
    block(HOUSE[0] - 8, HOUSE[1] - 4, 16, 12, 4, C.roof, C.wall); rect(HOUSE[0] - 5, HOUSE[1] + 5, 3.4, 2, .4, C.lamp); rect(HOUSE[0] + 1.6, HOUSE[1] + 5, 3.4, 2, .4, C.lamp);
    var gate = [HOUSE[0] - 4, HOUSE[0] + 4];                                                       // fence
    wire([[gate[1], FY], [FX, FY], [FX, -FY], [-FX, -FY], [-FX, FY], [gate[0], FY]], C.fence, Math.max(1.3, .8 * k));
    for (i = -FX; i <= FX; i += 7.6) { disc(i, -FY, .9, C.fence); if (i < gate[0] || i > gate[1]) disc(i, FY, .9, C.fence); } for (i = -FY; i <= FY; i += 7.4) { disc(-FX, i, .9, C.fence); disc(FX, i, .9, C.fence); }
  }

  function mark(s, x, y, r, warn) {   // triangle with "!" or disc with a check: the meaning does not rest on color
    var C = s.C;
    if (warn) { s.shape([[x, y - r * 1.1], [x + r * 1.15, y + r * .85], [x - r * 1.15, y + r * .85]], C.alert); s.line([[x, y - r * .4], [x, y + r * .15]], C.ink, 1.7); s.dot(x, y + r * .53, 1.1, C.ink); }
    else { s.dot(x, y, r, C.ok); s.line([[x - r * .42, y + r * .02], [x - r * .1, y + r * .36], [x + r * .46, y - r * .32]], C.ink, 1.7); }
  }

  ProjectSim('substation', {
    label: 'seen from above at dusk, four acoustic sensors on the fence of an electric substation hear a loud sound at slightly different moments. The time differences give curves that cross at the source. A classifier tells a gunshot, which alerts the operators, from a truck horn or thunder, which do not.',
    room: 7.7, duration: LOOP.length * E, start: .3, still: 6.4,
    colors: {
      light: { bg: '#2f4a55', land: '#4a6470', tree: '#2c4d49', leaf: '#3f6a5c', road: '#3a4450', mark: '#b9a774', pad: '#7d8589', fence: '#cdd6da', steel: '#3d4850', wire: '#202c36', bush: '#e2cfae', unit: '#a9b6bb', fin: '#8d9ba1', side: '#59666d', roof: '#b98d72', wall: '#6d4f43', lamp: '#ffd58a', shade: 'rgba(12,22,30,.32)',
        panel: '#1d2c38', row: '#273a48', text: '#f5f1e6', dim: '#bccad3', tag: '#e6edf0', halo: '#2f454f', wave: '#ffdf9a', sens: '#8fe3f2', ink: '#12222c', alert: '#ff9b85', alertbg: '#8c2f26', ok: '#9fe0b4', truck: '#d8dee2', cab: '#c5624f', bad: '#b3372b' },
      dark: { bg: '#101b25', land: '#1c2c38', tree: '#12272b', leaf: '#1d3b39', road: '#1c232c', mark: '#8a7c55', pad: '#3f484f', fence: '#97a4ab', steel: '#7d8a92', wire: '#78858d', bush: '#c9b591', unit: '#6b7880', fin: '#55626a', side: '#2c363d', roof: '#7c5c4b', wall: '#463229', shade: 'rgba(0,0,0,.4)', panel: '#0b131b', row: '#15212c', halo: '#14212b', truck: '#a9b2b8', cab: '#a54f40', bad: '#ff9b85' }
    },
    tag: 'tl',
    controls: [
      { id: 'cls', text: 'Classifier', title: 'Tell gunshots from harmless sounds; when off, every loud sound raises an alert', color: 'sens' },
      { id: 'new', text: 'Next', title: 'Next event: another sound from another place', press: function (s) {
        var slot = Math.floor(s.t / E), t = slot * E + .25, d = MORE[more++ % MORE.length];
        roadShift += 2.4 * (s.t - t); if (d[0] === 'horn') roadShift += d[1] - truckX(slot * E + T0) + 260;   // the truck drives on, or is put where it will sound its horn
        s.t = t; ev[slot] = event(s, d, slot);
      } }
    ],
    init: function (s) { roadShift = 0; ev = LOOP.map(function (d, i) { return event(s, d, i); }); },
    draw: function (s) {
      var g = s.ctx, C = s.C, L = layout(s), k = L.k, X = L.X, Y = L.Y, slot = Math.min(ev.length - 1, Math.floor(s.t / E)), e = ev[slot], t = s.t - slot * E, i;
      var show = s.ramp(t, 0, .3) * (1 - s.ramp(t, E - .5, E - .05)), loud = !s.on.cls, alarm = t > e.done && (loud || e.threat), final = s.ramp(t, e.done, e.done + .4) * show, hue = alarm ? C.alert : C.ok;
      backdrop(s, L); g.drawImage(pic, 0, 0, L.mw, L.mh);
      g.save(); g.beginPath(); g.rect(0, 0, L.mw, L.mh); g.clip();
      // the truck, seen from above, with its headlamps
      var tx = X(truckX(s.t)), ty = Y(ROAD + 2.4), f = g.createLinearGradient(tx, 0, tx + 26 * k, 0); f.addColorStop(0, C.lamp); f.addColorStop(1, 'transparent');
      g.globalAlpha = .4; s.shape([[tx, ty - k], [tx + 26 * k, ty - 5 * k], [tx + 26 * k, ty + 5 * k], [tx, ty + k]], f); g.globalAlpha = 1;
      s.box(tx - 16 * k, ty - 1.6 * k, 17 * k, 4.8 * k, k, C.shade); s.box(tx - 16 * k, ty - 2.2 * k, 11.5 * k, 4.4 * k, .7 * k, C.truck); s.box(tx - 4 * k, ty - 2 * k, 4.4 * k, 4 * k, 1.2 * k, C.cab);
      // sound: rings at the distance it has travelled, as strong as the loudness that left the source then
      var a = (t - T0) / K + e.lead, src = L.P(e.p);
      if (t > T0) for (i = 0; i < 26; i++) {
        var r = a * V - i * e.k.gap; if (r <= 0) break;
        var al = e.k.env(i * e.k.gap / V) * show * (e.lead ? .75 : s.clamp(1.1 - r / 190, 0, 1)); if (al < .03) continue;
        g.globalAlpha = al; g.strokeStyle = C.wave; g.lineWidth = i ? 1.5 : 2.6; g.beginPath(); g.arc(src[0], src[1], r * k, 0, 6.2832); g.stroke();
        if (!i) { g.globalAlpha = al * .22; g.lineWidth = 9 * Math.max(.7, s.u); g.stroke(); }
      }
      g.globalAlpha = 1;
      if (t > T0 && t < T0 + 1.6 && !e.lead) { s.alpha(show * (1 - s.ramp(t, T0 + .5, T0 + 1.6)), function () { s.glow(src[0], src[1], 14 * k, C.wave, .7); s.dot(src[0], src[1], 1.8 * k, C.wave); }); }
      // each sensor after the first adds one curve of possible places
      e.curves.forEach(function (c) {
        var n = Math.round(40 * s.ramp(t, c.at, c.at + 1.1)); if (!n) return;
        var pts = c.pts.slice(40 - n, 41 + n).map(L.P); s.alpha(show * .16, function () { s.line(pts, C.sens, 6); }); s.alpha(show * .95, function () { s.line(pts, C.sens, 1.6, [6, 4]); });
      });
      // sensors, wired to the control house
      SENS.forEach(function (q, n) {
        var p = L.P(q), on = t > e.at[n], d = t - e.at[n], R = s.small ? 7 : 8.5, hp = L.P(HOUSE), path = [p, [p[0] + (q[0] < 0 ? 1 : -1) * 4 * k, hp[1]], [hp[0], hp[1]]];
        if (on && d < 1.2) { s.alpha((1 - d / 1.2) * show, function () { s.line(path, C.sens, 1.2); s.packets(path, C.sens, d * 2.2, 22, 2); g.strokeStyle = C.sens; g.lineWidth = 2; g.beginPath(); g.arc(p[0], p[1], R + d * 14, 0, 6.2832); g.stroke(); }); }
        s.dot(p[0] + 1, p[1] + 2, R + 1, C.shade); s.dot(p[0], p[1], R + 1.6, C.ink); s.dot(p[0], p[1], R, on && show > .5 ? C.sens : C.dim); s.text(String(n + 1), p[0], p[1] + .5, C.ink, { size: 10, weight: 800, align: 'center' });
      });
      // the place found, and what it was
      var fix = s.ramp(t, e.last + .2, e.last + 1.1), name = loud ? 'loud sound' : e.k.name;
      if (fix && !e.far) {
        var p = L.P(e.est), R = s.lerp(24, 7.5, fix) * k, col = t > e.done ? hue : C.text;
        s.alpha(fix * show, function () {
          if (t > e.done) s.glow(p[0], p[1], (16 + (alarm ? 2.5 * Math.sin((t - e.done) * 4) : 0)) * k, hue, .5);
          g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(p[0], p[1], R, 0, 6.2832); g.stroke(); s.dot(p[0], p[1], 2 * k, col);
          g.globalAlpha *= .4; g.lineWidth = 1.5; g.beginPath(); g.arc(p[0], p[1], R * 1.5, 0, 6.2832); g.stroke();
        });
        s.alpha(final, function () {   // the name goes beside sounds north of the site and on the road, below the others
          var beside = Math.abs(e.p[1]) > 36, dir = e.p[0] < 20 ? 1 : -1;
          s.text(name, beside ? p[0] + dir * 12 * k : s.clamp(p[0], 34, L.mw - 34), p[1] + (beside ? 0 : 12 * k + 5), C.text, { align: beside ? dir > 0 ? 'left' : 'right' : 'center', weight: 700, halo: C.halo, size: s.small ? 10.5 : 12 });
        });
      } else if (fix) s.alpha(final, function () { [name, 'far away'].forEach(function (q, n) { s.text(q, e.p[0] > 0 ? L.mw - 8 : 8, L.mh / 2 + n * 14, C.text, { align: e.p[0] > 0 ? 'right' : 'left', weight: 700, halo: C.halo, size: s.small ? 10.5 : 12 }); }); });
      g.restore();

      // panel: what each sensor hears
      s.box(L.px, L.py, L.pw, L.ph, 0, C.panel);
      var Tr = L.tr, rh = Tr[3] / 4, x0 = Tr[0] + 20, tw = Tr[2] - 20, tx0 = .4, span = 6.2, XT = function (q) { return x0 + (q - tx0) / span * tw; }, first = e.at[e.order[0]];
      if (L.wide) s.text('what each sensor hears', Tr[0], 14, C.dim, { size: 10.5 });
      SENS.forEach(function (q, n) {
        var y = Tr[1] + rh * n, m = y + rh / 2, on = t > e.at[n], amp = Math.sqrt(e.near / dist(e.p, q)) * (rh / 2 - 2.5);
        s.box(x0 - 2, y + 1.5, tw + 4, rh - 3, 4, C.row); s.text(String(n + 1), Tr[0] + 7, m + .5, on ? C.sens : C.dim, { align: 'center', weight: 700 });
        g.globalAlpha = show; g.strokeStyle = C.wave; g.lineWidth = 1.3; g.beginPath();
        for (var x = x0 + 1, z = 0; x < x0 + tw && x < XT(t); x += 2, z++) {
          var d = (tx0 + (x - x0 + 2) / tw * span - e.at[n]) / K, v = .7; if (d > 0) v += e.k.env(Math.max(0, d - .004)) * amp * (e.kind === 'horn' ? (z % 2 ? 1 : .55) : .65 + .35 * hash(z + n * 31));
          g.moveTo(x, m - v); g.lineTo(x, m + v);
        }
        g.stroke(); g.globalAlpha = 1;
        if (on && n !== e.order[0]) s.alpha(show * s.ramp(t, e.at[n], e.at[n] + .4), function () { var yb = y + rh - 5; s.line([[XT(first), yb], [XT(e.at[n]), yb]], C.sens, 2); s.line([[XT(e.at[n]), yb - 3], [XT(e.at[n]), yb + 2]], C.sens, 2); });   // its delay after the first
      });
      if (t > first) s.alpha(show * .8, function () { s.line([[XT(first), Tr[1] + 1], [XT(first), Tr[1] + Tr[3] - 1]], C.sens, 1, [3, 3]); });

      // the classifier: how much it sounds like a gunshot, and the line it has to pass
      var M = L.cl, by = M[1] + (L.wide ? 13 : 10), got = s.ramp(t, first + .3, e.done) * show * e.score;
      s.text(loud ? 'classifier off' : L.wide ? 'sounds like a gunshot?' : 'a gunshot?', M[0], M[1], loud ? C.dim : C.text, { size: L.wide ? 10.5 : 10 });
      s.alpha(loud ? .35 : 1, function () {
        s.box(M[0], by, M[2], 9, 4.5, C.row); if (!loud && got > .01) s.box(M[0], by, Math.max(9, M[2] * got), 9, 4.5, e.threat && got > .5 ? C.alert : C.sens);
        s.line([[M[0] + M[2] / 2, by - 2], [M[0] + M[2] / 2, by + 11]], C.text, 1.5);
      });
      if (L.wide) { s.text('no', M[0], by + 19, C.dim, { size: 10 }); s.text('yes', M[0] + M[2], by + 19, C.dim, { size: 10, align: 'right' }); }

      // the operators
      var O = L.op, mid = O[1] + O[3] / 2, red = alarm ? final : 0;
      s.box(O[0], O[1], O[2], O[3], 8, C.row); s.alpha(red, function () { s.box(O[0], O[1], O[2], O[3], 8, C.alertbg); });
      mark(s, O[0] + (L.wide ? 22 : 15), mid, L.wide ? 10 : 7.5, red > .5);
      s.text('operators', O[0] + (L.wide ? 42 : 28), mid - (L.wide ? 9 : 7), red > .5 ? C.text : C.dim, { size: 10 });
      s.text(red > .5 ? 'alert' : 'all clear', O[0] + (L.wide ? 42 : 28), mid + (L.wide ? 8 : 7), C.text, { size: L.wide ? 14 : 12, weight: 700 });
    },
    read: function (s) {
      var slot = Math.min(ev.length - 1, Math.floor(s.t / E)), e = ev[slot], t = s.t - slot * E, n = e.at.filter(function (q) { return t > q; }).length, slow = 'sound slowed ' + K + '×', where = e.far ? ', far away' : e.kind === 'horn' ? ', road' : ', ' + e.side + ' side';
      if (t < e.done) return { value: n === 4 ? 'locating…' : n ? n + ' of 4 heard' : 'listening', note: slow };
      if (s.on.cls) return { value: e.threat ? 'Alert' : 'No alert', note: e.k.name + where };
      return { value: e.threat ? 'Alert' : 'False alarm', note: e.threat ? 'loud sound' + where : 'it was only ' + (e.kind === 'horn' ? 'a truck horn' : 'thunder'), low: !e.threat };
    }
  });
})();
