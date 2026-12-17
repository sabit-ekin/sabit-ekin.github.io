// Offshore lifting safety: before a crane lifts, a small robot climbs its wire rope with a mm-wave radar; the image shows
// a hidden broken strand (assumed to lie under grease, which mm waves pass), the digital twin marks the rope, and the load is set down instead of lifted.
// Radar model (a toy, really computed): a row of antennas across the rope, moved along it, records s(a) = sum of
// g e^(-j2kr) over points on the strands, plus noise; back projection I(x,y) = |sum over a of s(a) e^(+j2kr)|, summed row by
// row as the robot climbs, so the picture sharpens as the aperture grows. Wavelength 8 mm, stand-off 80 mm, pixels 2 mm.
// Twin: the same scan of a healthy rope; a strand whose image has under half of the expected echo is marked broken.
// Rope: n of 6 strands share the load, wear grows as (load/n)^5 and takes the next strand at 1 (Miner's rule, sped up).
// The rope is drawn thicker than life, and its small sway during the scan is ignored.
(function () {
  var WL = 8, R = 80, P = 2, NX = 40, NY = 88, NA = 20, M = 12, ROWS = NY + 2 * M, Q = 4, STAGES = ROWS / Q;
  var N = 6, PITCH = 28, BROKEN = 3, K2 = 4 * Math.PI / WL;                       // strands in view, mm between them, the broken one
  var T0 = .8, T1 = 8.8, ACT = 9.8, END = 15, HOIST = 1.6, RISE = 4.5, SEA = '#f6fbfc';
  var table, scans = {}, parts;

  // ---- radar ----
  function middle(c) { return NY * P / 2 + (c - (N - 1) / 2) * PITCH; }
  function rope(broken) {                                                         // points [x, y, echo] in mm
    var pts = [];
    for (var c = -1; c <= N; c++) for (var i = 0; i <= 10; i++) {
      var f = i / 10, x = (f - .5) * 40, y = middle(c) - x * .5, hit = broken && c === BROKEN;
      if (hit && f > .15 && f < .75) continue;                                    // the gap; the loose end sticks out sideways
      if (hit && f >= .75) { x += 2 + (f - .75) * 34; y -= (f - .75) * 60; }
      pts.push([x + NX, y, hit ? .9 : .4 + .6 * Math.sin(Math.PI * f)]);
    }
    return pts;
  }
  function wave() {                                                               // e^(j2kr) / r^3 for every pixel-antenna offset
    var W = NX + 2 * NA, H = NY + M + 1, o = { W: W, c: new Float32Array(W * H), s: new Float32Array(W * H) };
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) { var r = Math.hypot(i * P, j * P, R), g = Math.pow(R / r, 3); o.c[j * W + i] = g * Math.cos(K2 * r); o.s[j * W + i] = g * Math.sin(K2 * r); }
    return o;
  }
  function scan(s, kind, k) {                                                     // the image after k + 1 stages (4 rows each), made once when first needed
    table = table || wave();
    var o = scans[kind] = scans[kind] || { pts: rope(kind === 'broken'), noise: kind === 'twin' ? 0 : 1.2, rnd: s.rand(5), re: new Float32Array(NX * NY), im: new Float32Array(NX * NY), img: [] };
    for (var n = o.img.length * Q; n < (k + 1) * Q; n++) {
      var ay = NY - 1 + M - n;
      for (var a = 0; a < NA; a++) {
        var ax = NX / 2 - NA + 1 + 2 * a, sr = (o.rnd() - .5) * o.noise, si = (o.rnd() - .5) * o.noise;
        o.pts.forEach(function (q) { var r = Math.hypot(q[0] - ax * P, q[1] - ay * P, R), g = q[2] * Math.pow(R / r, 3); sr += g * Math.cos(K2 * r); si -= g * Math.sin(K2 * r); });
        for (var y = 0, i = 0; y < NY; y++) for (var x = 0, row = Math.abs(y - ay) * table.W; x < NX; x++, i++) { var e = row + Math.abs(x - ax), c = table.c[e], d = table.s[e]; o.re[i] += sr * c - si * d; o.im[i] += sr * d + si * c; }
      }
      if (n % Q === Q - 1) { var m = o.re.map(function (v, i) { return Math.hypot(v, o.im[i]); }); m.top = m.reduce(function (a, b) { return Math.max(a, b); }); o.img.push(m); }
    }
    return o.img[k];
  }
  function strand(s, c, k) {                                                      // 0 not seen yet, 1 as the twin expects, 2 broken
    var passed = NY - 1 + M - (k + 1) * Q;
    if (k < STAGES - 1 && passed > middle(c) / P - 16) return 0;
    var a = scan(s, s.on.defect ? 'broken' : 'sound', k), b = scan(s, 'twin', k), ab = 0, bb = 0;
    for (var x = 10; x < 31; x++) for (var d = -2; d < 3; d++) { var i = Math.round((middle(c) - (x * P - NX) * .5) / P + d) * NX + x; ab += a[i] * b[i]; bb += b[i] * b[i]; }
    return ab / bb < .5 ? 2 : 1;
  }

  // ---- rope under load: when do the next strands give way if nobody looks? ----
  function wearOut() {
    var out = [], n = N - 1, wear = 0;
    for (var t = 0; t < END && n > 2; t += .02) { var load = 1 + (t > HOIST && t < HOIST + RISE + 2 ? .3 : 0) + .06 * Math.sin(2.2 * t); wear += Math.pow(load * N / n, 5) * .02 / 44; if (wear > 1) { wear = 0; n--; out.push(t); } }
    return out;
  }
  function heat(v) { var S = [[9, 18, 38], [62, 30, 112], [186, 48, 98], [248, 146, 62], [255, 244, 190]], f = Math.min(3.999, v * 4), i = f | 0; f -= i; return S[i].map(function (a, j) { return a + (S[i + 1][j] - a) * f; }); }

  var HEAT = []; for (var h0 = 0; h0 < 256; h0++) HEAT.push(heat(Math.pow(h0 / 255, .85)));   // colors, ready made

  // everything that happens, as a function of the time and the two switches
  function now(s) {
    var t = s.t, o = { p: s.on.radar ? s.clamp((t - T0) / (T1 - T0), 0, 1) : 0, lift: 0, fall: -1, frayed: 0, strands: [] };
    o.k = Math.floor(o.p * STAGES) - 1;
    for (var c = 0; c < N; c++) o.strands.push(o.k < 0 ? 0 : strand(s, c, o.k));
    o.found = o.strands.indexOf(2) >= 0; o.done = o.p === 1;
    if (o.found && o.done) o.lift = -s.ramp(t, ACT, ACT + 2.6); else if (!s.on.radar || o.done) { o.go = s.on.radar ? ACT : HOIST; o.lift = s.ramp(t, o.go, o.go + RISE); }
    if (!s.on.radar && s.on.defect) { parts = parts || wearOut(); o.frayed = parts.filter(function (q) { return t > q; }).length; if (o.frayed === parts.length) o.fall = t - parts[parts.length - 1]; }
    return o;
  }

  var pic = document.createElement('canvas'), pc, px, was, painted; pic.width = NX; pic.height = NY; pc = pic.getContext('2d'); px = pc.createImageData(NX, NY);
  function key(s) { return s.on.radar + ' ' + s.on.defect; }

  ProjectSim('offshore', {
    label: 'a small robot with a radar climbs the wire rope of an offshore crane before a lift. The radar image sharpens as it climbs and shows a hidden broken strand. The digital twin marks the rope and the crane sets the load down instead of lifting it.',
    room: 7.9, duration: END, speed: 1, start: .5, still: 10.6, tag: 'bl',
    colors: {
      light: { bg: '#cfe3ea', sky1: '#a9cfe0', sky2: '#fbe9d2', sun: '#fff6dc', far: '#4f93a6', sea: '#2a7389', sea2: '#1d5f75', foam: '#bfe3ea', steel: '#8b3148', steel2: '#6b2138', deck: '#dcae4f', leg: '#b98a3c', hut: '#f3ece0', glass: '#4d8294', rope: '#3c4650', lay: '#95a3ad', load: '#e07a35', load2: '#b4571d', hull: '#33475c', cabin: '#f3ece0', robot: '#f7f9fa', robot2: '#41586b', beam: '#e0468a', panel: '#0f1c30', line: '#33496a', text: '#eef4f8', soft: '#a9bccd', ok: '#5fd6b8', alarm: '#ff8a76', tag: SEA, bad: '#c0362c' },
      dark: { bg: '#101a2a', sky1: '#0c1526', sky2: '#2b3a55', sun: '#e9eefb', far: '#1d4558', sea: '#15384a', sea2: '#0e2a3a', foam: '#4f8799', steel: '#a8455f', steel2: '#7a2c43', deck: '#a9833a', leg: '#7c5f2c', hut: '#8f939c', glass: '#ffd988', rope: '#56626d', lay: '#a3b0ba', load: '#cf6f30', load2: '#8f4517', hull: '#4a6079', cabin: '#a3a8b2', robot: '#e3e9ee', robot2: '#5c7589', beam: '#ff7db4', panel: '#0a1424', bad: '#ff8a7a' }
    },
    controls: [
      { id: 'radar', text: 'Radar scan', title: 'Inspect the rope with the radar before the lift', color: 'beam' },
      { id: 'defect', text: 'Defect', title: 'The rope has a hidden broken strand', color: 'bad' }
    ],
    init: function (s) { was = key(s); },
    step: function (s) { if (key(s) !== was) { was = key(s); s.t = 0; } },          // a switch starts the story again
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, t = s.t, o = now(s), q = s.clamp(Math.min(w / 440, h / 290), .62, 1.35);
      var pw = Math.round(w * (s.small ? .47 : .43)), left = w - pw - 8, S0 = h * .17, S1 = h * .6, rx = left * .62, rw = 15 * q;   // the rope and both pictures share S0..S1
      var level = h * .86, top = h * .07, up = -o.lift * h * (o.lift < 0 ? .03 : .18), drop = 0, tilt = 0, i, c;
      function wavy(y, a, len, sp, color) { g.fillStyle = color; g.beginPath(); g.moveTo(0, h); for (var x = 0; x <= w + 8; x += 8) g.lineTo(x, y + a * Math.sin(x / len + t * sp) + a * .5 * Math.sin(x / len * 2.3 - t * sp * .7)); g.lineTo(w, h); g.fill(); }
      function at(y) { return S0 + y / (NY * P) * (S1 - S0); }                      // mm along the rope to the screen
      function cross(x, y, r, color) { s.line([[x - r, y - r], [x + r, y + r]], color, 2); s.line([[x - r, y + r], [x + r, y - r]], color, 2); }
      // sky and far sea
      var sk = g.createLinearGradient(0, 0, 0, level); sk.addColorStop(0, C.sky1); sk.addColorStop(1, C.sky2); g.fillStyle = sk; g.fillRect(0, 0, w, h);
      if (s.dark) { var r = s.rand(3); for (i = 0; i < 26; i++) s.dot(r() * left, r() * h * .5, .5 + r() * .7, 'rgba(255,255,255,' + (.25 + r() * .5) + ')'); }
      [[40, .12], [26, .2], [11, 3]].forEach(function (r) { s.alpha(r[1] * (s.dark ? .4 : 1.4), function () { s.dot(left * .2, h * .16, r[0] * q, C.sun); }); });
      g.fillStyle = C.far; g.fillRect(0, h * .78, w, h); wavy(level - h * .035, 1.6 * q, 30 * q, .7, C.far);
      // platform: legs, deck, hut, crane
      var dy = h * .6, dw = left * .4, cx = left * .24;
      [.1, .82].forEach(function (f) { s.box(dw * f - 4 * q, dy, 8 * q, h * .36, 2, C.leg); });
      s.line([[dw * .1, dy + 8 * q], [dw * .82, level]], C.leg, 2.4 * q); s.line([[dw * .82, dy + 8 * q], [dw * .1, level]], C.leg, 2.4 * q);
      s.box(-9, dy, dw + 9, 9 * q, 3 * q, C.deck); s.box(-9, dy + 5 * q, dw + 9, 4 * q, 2, 'rgba(60,35,10,.22)');
      s.box(-6, dy - 24 * q, left * .13 + 6, 24 * q, 3 * q, C.hut); s.box(left * .035, dy - 18 * q, left * .06, 6 * q, 1.5, C.glass);
      s.box(cx - 8 * q, dy - 34 * q, 16 * q, 34 * q, 2 * q, C.steel2); var bx = cx, by = dy - 42 * q, mx = cx - 5 * q, my = by - 36 * q;
      s.line([[cx - 14 * q, by], [mx, my], [cx + 3 * q, by]], C.steel2, 3 * q); s.line([[mx, my], [rx, top]], C.rope, 1.2 * q);
      var a = Math.atan2(top - by, rx - bx), L = Math.hypot(rx - bx, top - by), n = Math.max(5, Math.round(L / (13 * q)));   // lattice boom
      g.save(); g.translate(bx, by); g.rotate(a); var zig = [];
      for (i = 0; i <= n; i++) { var f = i / n, b = (7 - 4 * f) * q; zig.push([f * L, i % 2 ? b : -b]); } 
      s.line(zig, C.steel, 1.4 * q); s.line([[0, -7 * q], [L, -3 * q]], C.steel, 2.6 * q); s.line([[0, 7 * q], [L, 3 * q]], C.steel2, 2.6 * q); g.restore();
      s.box(cx - 19 * q, by - 5 * q, 34 * q, 17 * q, 4 * q, C.steel); s.box(cx + 4 * q, by - 1 * q, 8 * q, 7 * q, 1.5 * q, C.glass);
      // where the load is: hanging, rising, or falling into the sea
      var hook = S1 + h * .055 + up, cut = at(middle(BROKEN)) + up, surf = level - h * .075;
      if (o.fall >= 0) { var dep = surf - hook, v = Math.min(1, .5 * h * 3.2 * o.fall * o.fall / dep), hit = Math.sqrt(2 * dep / (h * 3.2)), aft = Math.max(0, o.fall - hit); drop = dep * v + (aft ? 10 * q * Math.sin(aft * 3) * Math.exp(-aft) : 0); tilt = .16 * Math.min(1, o.fall * 1.5); }
      // supply boat, under the load until it is lifted
      var away = s.ease((t - (o.go == null ? 1e3 : o.go) - .9) / 4.2) * (w - rx + 120 * q), boat = rx + 10 * q + away, deck = S1 + h * .24 + Math.sin(t * 1.3) * q * (o.lift < 0 ? 1 + o.lift : 1), bw = Math.min(58 * q, left * .36);
      s.shape([[boat - bw, deck], [boat + bw + 12 * q, deck - 5 * q], [boat + bw, level + 12 * q], [boat - bw + 5 * q, level + 12 * q]], C.hull); s.line([[boat - bw, deck], [boat + bw + 12 * q, deck - 5 * q]], C.foam, 1.4 * q);
      s.box(boat + bw - 22 * q, deck - 20 * q, 20 * q, 18 * q, 3 * q, C.cabin); s.box(boat + bw - 12 * q, deck - 16 * q, 9 * q, 6 * q, 1.5, C.glass);
      // rope: from outside it looks regular, the broken strand does not show
      function lay(y0, y1, off) {
        if (y1 <= y0) return; var gr = g.createLinearGradient(rx - rw / 2, 0, rx + rw / 2, 0); gr.addColorStop(0, C.rope); gr.addColorStop(.4, C.lay); gr.addColorStop(1, C.rope);
        g.save(); g.beginPath(); g.roundRect(rx - rw / 2, y0, rw, y1 - y0, 2); g.clip(); g.fillStyle = gr; g.fill();
        var st = at(PITCH) - S0, y = at(middle(0)) + off; y -= Math.ceil((y - y0) / st) * st; for (; y < y1 + st; y += st) s.line([[rx - rw * .6, y + rw * .3 + st / 2], [rx + rw * .6, y - rw * .3 + st / 2]], C.rope, 2 * q); g.restore();
      }
      function frays(y, dir, m) { for (var i = 0; i < m; i++) { var d = (i % 2 ? 1 : -1), z = (5 + i * 2.2) * q; s.line([[rx + d * rw * .3, y], [rx + d * (rw * .5 + z * .5), y + dir * z * .6], [rx + d * (rw * .5 + z), y + dir * z * .4]], C.lay, 1.8 * q); } }
      if (o.fall < 0) { lay(top, hook, up); if (o.frayed) { frays(cut, -1, 2 * o.frayed); frays(cut, 1, o.frayed); } }
      else { lay(top, Math.max(top + 6 * q, cut), up); frays(Math.max(top + 6 * q, cut), 1, 4); }
      s.dot(rx, top, 8 * q, C.steel2); s.dot(rx, top, 3 * q, C.lay);
      // hook, slings and container
      var lw = 27 * q, lh = h * .085, sl = h * .06;
      g.save(); g.translate(rx, hook + drop); if (o.fall >= 0) { g.rotate(tilt); var sag = s.ramp(o.fall, hit, hit + .6), hl = hook - cut; [[C.rope, 1], [C.lay, .4]].forEach(function (k) { g.strokeStyle = k[0]; g.lineWidth = rw * k[1] * .85; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, -hl * .5, 34 * q * sag, -hl * s.lerp(.7, .5, sag), 46 * q * sag, s.lerp(-hl, h * .11, sag)); g.stroke(); }); }
      s.line([[-lw + 4 * q, sl], [0, 2 * q], [lw - 4 * q, sl]], C.rope, 1.6 * q); s.box(-7 * q, -5 * q, 14 * q, 10 * q, 3 * q, C.deck);
      s.box(-lw, sl, 2 * lw, lh, 2.5 * q, C.load); s.box(-lw, sl + lh * .72, 2 * lw, lh * .28, 2, C.load2); for (i = -4; i < 5; i++) s.line([[i * lw * .21, sl + 4 * q], [i * lw * .21, sl + lh - 4 * q]], C.load2, 1.2 * q); g.restore();
      // front sea, splash
      wavy(level + h * .03, 2.4 * q, 24 * q, 1.1, C.sea); wavy(level + h * .085, 2 * q, 34 * q, -.8, C.sea2);
      if (o.fall >= 0 && aft > 0 && aft < 1.1) for (i = -5; i < 6; i++) s.alpha(1 - aft / 1.1, function () { s.dot(rx + i * 9 * q * (.5 + aft), level + h * .03 - (70 - 8 * Math.abs(i)) * q * aft * 2.2 * (1.05 - aft), (4.4 - .4 * Math.abs(i)) * q, SEA); });
      // robot on the rope, its radar looking at the strands
      var ry = s.lerp(S1, S0, o.p) + (o.done && o.lift < 0 ? up : 0), beamOn = s.on.radar && o.p > 0 && !o.done, dx = rx + rw / 2 + 15 * q;
      if (s.on.radar) {
        if (beamOn) { g.save(); g.globalAlpha = .4; g.fillStyle = C.beam; g.beginPath(); g.moveTo(dx, ry); g.lineTo(rx - rw / 2, ry - 12 * q); g.lineTo(rx - rw / 2, ry + 12 * q); g.fill(); g.restore(); for (i = 0; i < 3; i++) { var z = (t * 1.4 + i / 3) % 1; s.alpha(1 - z * .6, function () { g.strokeStyle = C.beam; g.lineWidth = 1.8 * q; g.beginPath(); g.arc(dx + 2 * q, ry, (4 + z * 22) * q, Math.PI - .5, Math.PI + .5); g.stroke(); }); } }
        [-1, 1].forEach(function (d) { s.line([[dx + 6 * q, ry + d * 7 * q], [rx + rw / 2 + 2 * q, ry + d * 14 * q]], C.robot2, 2.6 * q); s.dot(rx + rw / 2 + 2 * q, ry + d * 14 * q, 3.6 * q, C.robot2); });
        s.box(dx, ry - 10 * q, 20 * q, 20 * q, 5 * q, C.robot); s.box(dx - 1, ry - 6 * q, 5 * q, 12 * q, 2 * q, C.robot2); s.dot(dx + 13 * q, ry, 3 * q, o.found ? C.alarm : C.ok);
      }
      if (o.found && o.done) { g.strokeStyle = C.bad; g.lineWidth = 2.2 * q; g.beginPath(); g.ellipse(rx, cut, rw * .95, rw * .8, 0, 0, 6.2832); g.stroke(); }
      // panel: radar image and digital twin, level with the rope
      var X = left, py = 8, ph = S1 + 27 - py, gap = s.small ? 8 : 14, cw = (pw - 3 * gap) / 2, ix = X + gap, tx = ix + cw + gap, H = S1 - S0;
      s.box(X, py + 3, pw, ph, 10, 'rgba(5,15,30,.25)'); s.box(X, py, pw, ph, 10, C.panel);
      s.text(w < 400 ? 'radar' : 'radar image', ix + cw / 2, (py + S0) / 2 + 1, C.text, { align: 'center' }); s.text(w < 400 ? 'twin' : 'digital twin', tx + cw / 2, (py + S0) / 2 + 1, C.text, { align: 'center' });
      s.box(ix, S0, cw, H, 4, 'rgb(9,18,38)');
      if (o.p > 0) {
        var kind = s.on.defect ? 'broken' : 'sound', fk = s.clamp(o.p * STAGES - 1, 0, STAGES - 1), k = Math.floor(fk), A = scan(s, kind, k), B = scan(s, kind, Math.min(STAGES - 1, k + 1)), F = fk - k, D = px.data;
        F = Math.round(F * 12) / 12; var id = kind + k + ' ' + F;
        if (id !== painted) {
          painted = id; var fa = (1 - F) / A.top * 255, fb = F / B.top * 255;
          for (i = 0; i < NX * NY; i++) { var col = HEAT[Math.min(255, A[i] * fa + B[i] * fb) | 0]; D[4 * i] = col[0]; D[4 * i + 1] = col[1]; D[4 * i + 2] = col[2]; D[4 * i + 3] = 255; }
          pc.putImageData(px, 0, 0);
        }
        g.save(); g.globalAlpha = s.ramp(o.p, 0, .06); g.beginPath(); g.roundRect(ix, S0, cw, H, 4); g.clip(); g.imageSmoothingEnabled = true; g.drawImage(pic, 4, 0, NX - 8, NY, ix, S0, cw, H); g.restore();
        if (beamOn) { var sy = s.clamp(ry, S0, S1); s.line([[dx + 22 * q, ry], [X, sy]], C.beam, 1.2, [3, 4]); s.line([[ix, sy], [ix + cw, sy]], C.beam, 1.6); }
      } else s.text(s.on.radar ? 'ready' : 'off', ix + cw / 2, S0 + H / 2, C.soft, { align: 'center' });
      // twin: each strand is open until seen, then solid (as expected) or split (broken)
      var tw = Math.min(cw * .62, H * .34), tc = tx + cw / 2, lh2 = H / (NY * P) * PITCH * .3;
      s.box(tc - tw / 2, S0, tw, H, 4, 'rgba(120,170,200,.12)'); g.strokeStyle = C.line; g.lineWidth = 1; g.strokeRect(tc - tw / 2 + .5, S0 + .5, tw - 1, H - 1);
      for (c = 0; c < N; c++) {
        var yc = at(middle(c)), st = o.strands[c], sl2 = H / (NY * P) * 9, E = [[tc - tw * .4, yc + sl2], [tc + tw * .4, yc - sl2]];
        if (st === 0) s.line(E, C.line, lh2 * .8); else if (st === 1) s.line(E, C.ok, lh2 * .8);
        else { s.line([E[0], [tc - tw * .28, yc + sl2 * .7]], C.alarm, lh2 * .8); s.line([[tc + tw * .28, yc - sl2 * .7], E[1]], C.alarm, lh2 * .8); cross(tc, yc, 4 * q, C.alarm); }
        if (st === 2) [ix + cw / 2, tc].forEach(function (x) { g.strokeStyle = C.alarm; g.lineWidth = 1.8; g.beginPath(); g.ellipse(x, yc, Math.min(cw * .49, tw * .72), H / N * .62, 0, 0, 6.2832); g.stroke(); });
      }
      // verdict under the pictures
      var vy = S1 + 14, mid = X + pw / 2;
      if (!s.on.radar) s.text('not inspected', mid, vy, C.soft, { align: 'center' });
      else if (o.found) s.text('broken strand', mid, vy, C.alarm, { align: 'center', weight: 700 });
      else if (o.done) s.text('all strands intact', mid, vy, C.ok, { align: 'center', weight: 700 });
      else { s.box(ix, vy - 2, pw - 2 * gap, 4, 2, C.line); if (o.p > 0) s.box(ix, vy - 2, (pw - 2 * gap) * o.p, 4, 2, C.beam); }
    },
    read: function (s) {
      var o = now(s);
      if (!s.on.radar) return o.fall >= 0 ? { value: 'rope failed', note: 'the break was not seen', low: true } : { value: 'no scan', note: o.frayed ? 'strands are giving way' : 'rope condition unknown', low: o.frayed > 0 };
      if (o.found) return { value: 'replace rope', note: o.done ? 'set the load down' : 'broken strand found', low: true };
      return o.done ? { value: 'rope OK', note: 'the lift goes ahead' } : { value: Math.round(o.p * 100) + '%', note: 'of the rope scanned' };
    }
  });
})();
