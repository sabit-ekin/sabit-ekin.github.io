// Rural IoT: tags on cattle reach the gateway on the hill, sensors buried in the soil do not. A drone that carries a gateway
// hears them from above; the dry patch turns up, is watered, and the drone's way back confirms it.
// Model: link budget of each buried 915 MHz sensor, worked out live for the hill and for the drone where it is now:
//   loss = free space (4 pi d / wavelength) + passing the soil surface (Fresnel, 2c / (c + sqrt(e - 1 + c^2)), c = sine of the
//   elevation angle, so it is poor toward the low hill and good straight up) + attenuation in the soil (pi f e" / (c0 sqrt e)
//   per metre, so wet soil hides a sensor more). e comes from the moisture by Topp's equation; e", the transmit power, the antenna
//   loss and the field (800 m wide) are illustrative. A message counts as heard when it is above the receiver's limit.
(function () {
  var X = [.2, .36, .52, .68], DEPTH = [.8, .86, .95, .78], WET = [.31, .28, .11, .3], DRY = .18;   // sensors: place, metres deep, moisture
  var COWS = [{ x: .11, y: .05, c: 'cow1', f: 1 }, { x: .285, y: .015, c: 'cow2', f: -1 }, { x: .395, y: .062, c: 'cow1', f: 1 }, { x: .645, y: .02, c: 'cow3', f: -1 }];
  var WIDE = 800, HILL = { x: .91, up: 40 }, UP = 30, BUDGET = 5 - 8 + 123, K = 2 * Math.PI * 915e6 / 3e8, PAD = .82, END = 28, EVERY = 1.4;
  var moist, known, valve, front, msgs, fly, sent, hit, stepped, bg, reach;

  function margin(m, depth, dx, up) {   // dB above the limit
    var d = Math.hypot(dx, up), c = up / d, e = 3.03 + 9.3 * m + 146 * m * m - 76.7 * m * m * m;
    return BUDGET - 20 * Math.log10(2 * K * d) + 20 * Math.log10(2 * c / (c + Math.sqrt(e - 1 + c * c))) - 8.686 * K / 2 * (.3 + 7 * m) / Math.sqrt(e) * depth;
  }
  function path(s, t) {   // drone: place 0..1, height 0..1
    var x = t < 13 ? s.lerp(.8, .13, s.clamp((t - 2.4) / 9.6, 0, 1)) : s.lerp(.13, .8, s.clamp((t - 14.6) / 9.6, 0, 1));
    return { x: s.lerp(PAD, x, s.ramp(t, 1.6, 3) * (1 - s.ramp(t, 23.6, 25.4))), z: s.ramp(t, .5, 2.2) * (1 - s.ramp(t, 24.8, 27)) };
  }
  function drone(s) { var p = path(s, s.t), f = s.ease(fly); return { x: s.lerp(PAD, p.x, f), z: p.z * f }; }
  function reset(s) { moist = WET.slice(); known = [null, null, null, null]; valve = [0, 0, 0, 0]; front = [0, 0, 0, 0]; msgs = []; sent = {}; hit = -9; fly = s.on.drone ? 1 : 0; s.was = s.on.drone; }
  function every(id, t, first, gap) { var k = Math.floor((t - first) / gap); if (k < 0 || sent[id] === k) return false; sent[id] = k; return true; }
  function step(s, dt) {
    var t = s.t; stepped = performance.now(); s.was = s.on.drone;
    fly = s.clamp(fly + (s.on.drone ? dt : -dt) / 1.6, 0, 1);
    var D = drone(s);
    X.forEach(function (x, i) {
      if (every('s' + i, t, .3 + (3 - i) * .35, EVERY)) {
        var air = D.z > .8 && margin(moist[i], DEPTH[i], (x - D.x) * WIDE, UP) > 0, hill = margin(moist[i], DEPTH[i], (HILL.x - x) * WIDE, HILL.up) > 0;
        msgs.push({ i: i, t: t, len: air ? .7 : 1.25, air: air, ok: air || hill, m: moist[i] });
      }
      if (valve[i] && t > valve[i] && t < valve[i] + 7) front[i] = Math.min(1.35, front[i] + .3 * dt);   // water sinks in ...
      if (front[i] > DEPTH[i]) moist[i] = Math.min(.25, moist[i] + .06 * dt);   // ... and reaches the sensor
    });
    COWS.forEach(function (c, i) { if (every('c' + i, t, .9 + i * .8, 3.2)) msgs.push({ cow: i, t: t, len: 1, ok: true }); });
    msgs = msgs.filter(function (m) {
      if (t < m.t + m.len) return true;
      if (m.ok && m.cow == null) { known[m.i] = m.m; if (m.m < DRY && !valve[m.i]) valve[m.i] = t + .7; } else if (m.ok) hit = t;
      return t < m.t + m.len + (m.ok ? 0 : .45);
    });
  }

  // ---- drawing; places are fractions of the width, heights fractions of the height ----
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function ground(x) { return .585 - .15 * smooth(.7, .82, x) + .006 * Math.sin(x * 11); }
  function scenery(s) {   // everything that stands still, drawn once
    var key = [s.w, s.h, s.dark].join(); if (bg && bg.key === key) return bg;
    var cv = document.createElement('canvas'), w = s.w, h = s.h, u = s.u, C = s.C, g = cv.getContext('2d'), rnd = s.rand(5), real = s.ctx, i, x, y;
    cv.width = w * 2; cv.height = h * 2; g.scale(2, 2); cv.key = key; s.ctx = g;
    function fill(c, f, to) { g.fillStyle = c; g.beginPath(); g.moveTo(0, to || h); for (var q = 0; q <= 1.001; q += .02) g.lineTo(q * w, f(q) * h); g.lineTo(w, to || h); g.fill(); }
    function grad(a, b, c1, c2) { var q = g.createLinearGradient(0, a * h, 0, b * h); q.addColorStop(0, c1); q.addColorStop(1, c2); return q; }
    function dot(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
    function ray(a, b, c, d, col, lw) { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    g.fillStyle = grad(0, .5, C.sky1, C.sky2); g.fillRect(0, 0, w, h);
    if (s.dark) for (i = 0; i < 46; i++) { g.globalAlpha = .25 + .6 * rnd(); dot(rnd() * w, rnd() * h * .38, .5 + rnd() * .7, '#fff'); }
    g.globalAlpha = 1; x = .5 * w; y = .105 * h; [20, 32, 46, 64, 90].forEach(function (r) { g.globalAlpha = .08; soft(g, C.sun, x, y, r * u, r * u); }); g.globalAlpha = 1;
    dot(x, y, 12 * u, C.sun); if (s.dark) dot(x + 5 * u, y - 3 * u, 10.5 * u, C.sky1);
    fill(C.far, function (q) { return .4 + .03 * Math.sin(q * 7 + 1) + .014 * Math.sin(q * 17); });
    fill(C.mid, function (q) { return .455 + .02 * Math.sin(q * 6 + 3.4); });
    x = .07 * w; y = .455 * h; g.fillStyle = C.barn; g.fillRect(x, y - 11 * u, 20 * u, 13 * u); g.fillStyle = C.roof; g.beginPath(); g.moveTo(x - 2 * u, y - 10.5 * u); g.lineTo(x + 4 * u, y - 17 * u); g.lineTo(x + 16 * u, y - 17 * u); g.lineTo(x + 22 * u, y - 10.5 * u); g.fill();   // a barn
    for (i = 0; i < 9; i++) { x = (.2 + i * .058 + rnd() * .02) * w; dot(x, .466 * h, (4 + 4 * rnd()) * u, C.tree); }
    g.fillStyle = grad(.45, .62, C.grass1, C.grass2); g.beginPath(); g.moveTo(0, h); for (x = 0; x <= 1.001; x += .02) g.lineTo(x * w, (.478 - .105 * smooth(.66, .85, x)) * h); g.lineTo(w, h); g.fill();
    for (i = 0; i < 70; i++) { x = rnd(); y = s.lerp(.5 - .1 * smooth(.66, .85, x), ground(x), rnd()) * h; g.globalAlpha = .45; ray(x * w, y, x * w + 1.5 * u, y - 3 * u, C.blade, 1); } g.globalAlpha = 1;
    fill(grad(.5, 1, C.soil1, C.soil2), ground);   // the cut through the soil
    [[.11, C.soil2, .35], [.27, C.soil3, .5]].forEach(function (b) { g.globalAlpha = b[2]; fill(b[1], function (q) { return ground(q) * .6 + .235 + b[0] + .008 * Math.sin(q * 15 + b[0] * 30); }); }); g.globalAlpha = 1;
    for (i = 0; i < 44; i++) { x = rnd(); y = s.lerp(ground(x) + .06, 1, rnd()); g.globalAlpha = .5; g.fillStyle = C.stone; g.beginPath(); g.ellipse(x * w, y * h, (1.5 + 3 * rnd()) * u, (1 + 1.6 * rnd()) * u, rnd() - .5, 0, 6.3); g.fill(); } g.globalAlpha = 1;
    g.strokeStyle = C.grass2; g.lineWidth = 5 * Math.max(.7, u); g.lineJoin = 'round'; g.beginPath(); for (x = 0; x <= 1.001; x += .02) g.lineTo(x * w, ground(x) * h); g.stroke();
    for (i = 0; i < 120; i++) { x = (i + rnd()) / 120; y = ground(x) * h; ray(x * w, y + 1, (x + (rnd() - .5) * .008) * w, y - (3 + 4 * rnd()) * u, rnd() > .5 ? C.blade : C.grass2, 1.3); }
    s.ctx = real; return bg = cv;
  }
  function soft(g, color, x, y, rx, ry) {   // an ellipse of color with a soft edge
    var q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, color); q.addColorStop(.5, color); q.addColorStop(1, color + '00');
    g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  function cow(s, c, i, w, h) {
    var g = s.ctx, C = s.C, z = Math.max(.72, s.u) * (1 - (c.y - .015) * 2.6), amble = Math.sin(s.t * .22 + i * 2), down = s.ease(.5 + 1.3 * Math.sin(s.t * .5 + i * 1.9)), x = (c.x + .012 * amble) * w, y = (ground(c.x) - c.y) * h, col = C[c.c], leg = 1.3 * Math.sin(s.t * 2.2 + i) * Math.abs(Math.cos(s.t * .22 + i * 2));
    g.save(); g.translate(x, y); g.scale(z * c.f, z); g.fillStyle = 'rgba(20,25,20,.2)'; g.beginPath(); g.ellipse(0, .5, 17, 2.6, 0, 0, 6.3); g.fill();
    s.line([[-9, -9], [-9 - leg, -.5]], C.hide, 2.8); s.line([[8, -9], [8 + leg, -.5]], C.hide, 2.8); s.line([[-12, -9], [-12 + leg, 0]], col, 3.2); s.line([[11, -9], [11 - leg, 0]], col, 3.2);
    s.line([[-15, -18], [-17.5 - Math.sin(s.t * 1.7 + i), -8]], col, 1.5);   // tail
    g.fillStyle = col; g.beginPath(); g.moveTo(-15, -19); g.bezierCurveTo(-9, -21, 5, -19, 11, -21); g.bezierCurveTo(17, -20, 16, -9, 11, -7.5); g.bezierCurveTo(3, -5, -7, -5.5, -13, -7.5); g.bezierCurveTo(-17, -10, -17, -17, -15, -19); g.fill();
    g.translate(12, -16); g.rotate(s.lerp(-.5, .75, down)); s.line([[-2, 1], [6, 0]], col, 8); g.translate(8, 0); g.rotate(s.lerp(.85, .5, down));   // neck, then head
    g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, 4.4, 3.9, 0, 0, 6.3); g.fill(); s.shape([[-.5, -3.6], [8, -2.3], [8, 2.3], [-.5, 3.6]], C.face); s.box(6.2, -2.5, 3.4, 5, 2, C.nose); s.line([[-1.5, -3], [-4.5, -5.5]], col, 2.4); s.dot(2, -1.4, .85, '#1d1a18'); g.restore();
    g.save(); g.translate(x, y); g.scale(z * c.f, z); g.translate(12, -16); g.rotate(s.lerp(-.5, .75, down)); s.line([[1, -4], [1.6, 4.4]], C.tagc, 1.8); s.box(-.6, 3.6, 4.8, 4.2, 1.2, C.tagc); g.restore();   // collar and tag
    return [x + c.f * 14 * z, y - 18 * z];
  }
  function bead(s, x, y, color, r) { s.dot(x, y, r + 1.5, '#fff'); s.dot(x, y, r, color); }
  function mast(s, x, y, top) {
    var C = s.C, k = Math.max(.75, s.u), n = 5, i, f, b = function (f) { return s.lerp(8, 2, f) * k; }, Y = function (f) { return s.lerp(y, top, f); };
    s.line([[x - b(0), y], [x - 2 * k, top], [x + 2 * k, top], [x + b(0), y]], C.steel, 1.8 * k);
    for (i = 0; i < n; i++) { f = i / n; s.line([[x - b(f), Y(f)], [x + b(f + 1 / n), Y(f + 1 / n)], [x - b(f + 1 / n), Y(f + 1 / n)], [x + b(f), Y(f)]], C.steel, 1 * k); }
    s.line([[x, top], [x, top - 10 * k]], C.steel, 2.4 * k); s.box(x - 5 * k, top - 1, 10 * k, 7 * k, 2, C.tagc);
    var a = (s.t - hit) / .7; if (a < 1) s.alpha(1 - a, function () { [1, 2].forEach(function (r) { [0, Math.PI].forEach(function (d) { s.ctx.strokeStyle = C.tagc; s.ctx.lineWidth = 2; s.ctx.beginPath(); s.ctx.arc(x, top - 8 * k, (4 + r * 5 * (.6 + a * .6)) * k, d - .7, d + .7); s.ctx.stroke(); }); }); });
  }
  function copter(s, x, y, on) {
    var g = s.ctx, C = s.C, k = Math.max(.75, s.u); g.save(); g.translate(x, y); g.scale(k, k);
    s.line([[-15, -4], [0, 0], [15, -4]], C.drone, 2.6); s.line([[-6, 3], [-8, 9], [-3, 9]], C.drone, 1.5); s.line([[6, 3], [8, 9], [3, 9]], C.drone, 1.5);
    [-15, 15].forEach(function (r, i) { s.line([[r, -4], [r, -7]], C.drone, 2); var q = on ? 9 * (.75 + .25 * Math.cos(s.t * 31 + i)) : 9; s.alpha(on ? .75 : 1, function () { s.line([[r - q, -7.5], [r + q, -7.5]], C.rotor, 2); }); });
    s.box(-8, -5, 16, 9, 4, C.drone); s.box(-4.5, 4, 9, 5, 1.5, C.sig); s.line([[0, 9], [0, 13]], C.sig, 1.6); s.dot(0, -1, 1.7, on ? '#7dffb0' : '#9aa3ad'); g.restore();
  }
  function drop(s, x, y, r, level, color) {   // a drop filled up to the moisture
    var g = s.ctx; g.save(); g.beginPath(); g.moveTo(x, y - r * 1.5); g.bezierCurveTo(x + r * .5, y - r * .7, x + r, y - r * .2, x + r, y + r * .25); g.arc(x, y + r * .25, r, 0, Math.PI); g.bezierCurveTo(x - r, y - r * .2, x - r * .5, y - r * .7, x, y - r * 1.5); g.closePath();
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); g.strokeStyle = color; g.lineWidth = 1.3; g.stroke(); g.clip(); g.fillStyle = color; g.fillRect(x - r, y + r * 1.25 - r * 2.75 * level, 2 * r, 3 * r); g.restore();
  }

  ProjectSim('rural-iot', {
    label: 'a pasture cut open to show the soil. Messages from tags on grazing cattle reach a gateway on the hill, but those from four buried soil sensors fade out in the ground. A drone carrying a gateway flies over, hears the sensors, and finds a dry patch, which is then watered.',
    room: 6.2, duration: END, start: .2, still: 6.85,
    colors: {
      light: { bg: '#8a4f36', sky1: '#8fc4e6', sky2: '#fbe9c9', sun: '#fff3c4', far: '#a9c3b4', mid: '#8fb27f', tree: '#5f8a5e', barn: '#a8402f', roof: '#6d3a32', grass1: '#a9c46c', grass2: '#6f9f45', blade: '#4f8136', straw: '#e3c777',
        soil1: '#7d4530', soil2: '#5f3325', soil3: '#4a271d', stone: '#a8775c', sand: '#d9a86c', crack: '#4a2415', damp: '#2f6f9e', water: '#4aa8dc', steel: '#4c5866', drone: '#39434f', rotor: '#5c6874', sig: '#0b7f8c', tagc: '#b4500a', cow1: '#8a4326', cow2: '#33302f', cow3: '#a8673a', hide: '#4b2a1c', face: '#f6ece0', nose: '#e3b9a4', cap: '#e9eef0',
        text: '#1d2b36', under: '#fff4e6', dry: '#ffd08a', wet: '#a9e0ff', bad: '#b3372b' },
      dark: { bg: '#3a2119', sky1: '#0f1a33', sky2: '#3d4a6b', sun: '#f3ecd2', far: '#2c3c50', mid: '#26423f', tree: '#1b3232', barn: '#5c2a27', roof: '#3b2224', grass1: '#3a5a3c', grass2: '#2f5233', blade: '#55803f', straw: '#9c8a4d',
        soil1: '#4f2c20', soil2: '#3a2018', soil3: '#2a1711', stone: '#7a5542', sand: '#b3834f', crack: '#26120a', damp: '#26608c', water: '#6cc3f2', steel: '#a9b6c6', drone: '#c3ccd8', rotor: '#dfe6ee', sig: '#1fa7b3', tagc: '#e08a2e', cow1: '#9a5434', cow2: '#57504e', cow3: '#b0744a', hide: '#4a2d22',
        text: '#f2f4f8', bad: '#ff9a86' }
    },
    tag: 'tl',
    controls: [{ id: 'drone', text: 'Drone', title: 'Fly a drone that carries a gateway over the field', color: 'sig' }],
    init: reset, step: step,
    draw: function (s) {
      if (s.was !== s.on.drone && performance.now() - stepped > 120) { var now = s.t; reset(s); for (s.t = 0; s.t < now; s.t += .02) step(s, .02); s.t = now; stepped = 0; }   // switched while paused: work out this moment again
      var g = s.ctx, C = s.C, w = s.w, h = s.h, u = s.u, k = Math.max(.75, u), t = s.t, D = drone(s), M = .235 * h, small = s.small;
      var dx = D.x * w, dy = s.lerp(ground(PAD) * h - 10 * k, .285 * h + 1.5 * Math.sin(t * 2.1), D.z), top = .15 * h;
      g.drawImage(scenery(s), 0, 0, w, h);
      // grass and soil at each sensor; the soil is colored once its reading is in
      X.forEach(function (x, i) {
        var px = x * w, gy = ground(x) * h, sy = gy + DEPTH[i] * M, r = .074 * w, dryness = s.clamp((.2 - WET[i]) / .06, 0, 1) * (1 - s.clamp(front[i] / .9, 0, 1));
        if (dryness) s.alpha(.8 * dryness, function () { soft(g, C.straw, px, gy - .028 * h, 1.1 * r, .36 * r); });
        function patch(color, a, depth) { s.alpha(a, function () { g.beginPath(); g.rect(0, gy + 3, w, h); g.clip(); soft(g, color, px, gy + depth * .42, r * 1.15, depth * .72); }); }
        if (known[i] != null) {
          var isDry = known[i] < DRY; patch(isDry ? C.sand : C.damp, isDry ? .8 : .72, sy - gy + 22 * k);
          if (isDry) s.alpha(1 - s.clamp(front[i], 0, 1), function () { [[-.6, .1, -.45, .3, -.62, .5], [.5, .06, .36, .26, .52, .44], [-.12, .05, -.02, .2, -.16, .38]].forEach(function (c) { s.line([[px + c[0] * r, gy + c[1] * M * 1.5 + 5], [px + c[2] * r, gy + c[3] * M * 1.5], [px + c[4] * r, gy + c[5] * M * 1.5]], C.crack, 1.4); }); });
        }
        if (front[i] && (known[i] == null || known[i] < DRY)) patch(C.damp, .85, front[i] * M + 6);
      });
      mast(s, HILL.x * w, ground(HILL.x) * h - 3, top);
      s.box(PAD * w - 13 * k, ground(PAD) * h - 3 * k, 26 * k, 3 * k, 1.5, C.steel);
      // where the drone hears a typical sensor, from the model
      if (!reach) for (reach = 0; margin(.3, .8, reach, UP) > 0;) reach++;
      if (D.z > .5) s.alpha((D.z - .5) * 2, function () { var b = reach / WIDE * w, q = g.createLinearGradient(0, dy, 0, ground(D.x) * h); q.addColorStop(0, C.sig); q.addColorStop(1, s.dark ? 'rgba(31,167,179,.22)' : 'rgba(11,127,140,.16)'); g.globalAlpha *= .5; g.fillStyle = q; g.beginPath(); g.moveTo(dx - 3 * k, dy + 10 * k); g.lineTo(dx - b, ground(D.x) * h); g.lineTo(dx + b, ground(D.x) * h); g.lineTo(dx + 3 * k, dy + 10 * k); g.fill(); });
      var tags = COWS.map(function (c, i) { return cow(s, c, i, w, h); });
      // sprinkler over the dry patch
      X.forEach(function (x, i) {
        var on = valve[i] ? s.ramp(t, valve[i], valve[i] + .5) * (1 - s.ramp(t, valve[i] + 6.6, valve[i] + 7.2)) : 0, px = x * w, gy = ground(x) * h; if (!valve[i]) return;
        s.line([[px, gy], [px, gy - 9 * k]], C.steel, 2.4 * k); s.box(px - 4 * k, gy - 11 * k, 8 * k, 3 * k, 1.5, C.steel);
        if (on) s.alpha(on, function () { for (var j = 0; j < 44; j++) { var f = (t * .9 + j * .7549) % 1, v = 2 * ((j * .5698) % 1) - 1; s.dot(px + v * f * .085 * w, gy - 11 * k - 4 * f * (1 - f) * .1 * h * (1.15 - .5 * Math.abs(v)) + f * 9 * k, 1.5 * k * (1 - .4 * f), C.water); } });
      });
      copter(s, dx, dy, D.z > .02);
      // sensors: rings that weaken on their way up, then the message itself
      X.forEach(function (x, i) {
        var px = x * w, gy = ground(x) * h, sy = gy + DEPTH[i] * M;
        msgs.forEach(function (m) {
          if (m.i !== i) return; var a = t - m.t;
          [0, .22].forEach(function (lag) { var f = (a - lag) / .9; if (f > 0 && f < 1) s.alpha(.9 * (1 - f), function () { g.strokeStyle = C.wet; g.lineWidth = 1.8; g.beginPath(); g.arc(px, sy - 8 * k, 5 * k + f * DEPTH[i] * M * .95, -2.3, -.84); g.stroke(); }); });
        });
        s.box(px - 4.5 * k, sy - 8 * k, 9 * k, 16 * k, 3.5 * k, C.cap); s.box(px - 4.5 * k, sy - 1 * k, 9 * k, 3 * k, 0, C.sig); s.line([[px, sy - 8 * k], [px, sy - 13 * k]], C.cap, 1.8 * k);
        var v = known[i], ly = sy + 17 * k, old = v < DRY && front[i] > DEPTH[i], col = v == null || old ? C.under : v < DRY ? C.dry : C.wet, str = v == null ? '?' : (old && !small ? 'was ' : '') + Math.round(v * 100) + '%' + (v < DRY && !old && !small ? ' dry' : '');   // old: watered since
        if (v != null) drop(s, px - (v < DRY && !small ? (old ? 29 : 26) : small ? 14 : 16), ly, 4.2, s.clamp(v / .4, 0, 1), col);
        s.text(str, px + (v == null ? 0 : 5), ly, col, { align: 'center', weight: 700, halo: C.soil3 });
      });
      msgs.forEach(function (m) {
        var a = (t - m.t) / m.len, f = s.ease(a), A, B, i;
        if (m.cow != null) { A = tags[m.cow]; B = [HILL.x * w, top - 8 * k]; for (i = 4; i >= 0; i--) { var q = Math.max(0, f - i * .035); s.alpha(1 - i * .2, function () { var x = s.lerp(A[0], B[0], q), y = s.lerp(A[1], B[1], q) - 4 * q * (1 - q) * .07 * h; if (i) s.dot(x, y, 2 * k, C.tagc); else bead(s, x, y, C.tagc, 2.4 * k); }); } return; }
        var gy = ground(X[m.i]) * h; A = [X[m.i] * w, gy + DEPTH[m.i] * M - 14 * k];
        if (m.air) { B = [dx, dy + 12 * k]; var P = [s.lerp(A[0], B[0], f), s.lerp(A[1], B[1], f)]; s.line([A, P], '#fff', 4); s.line([A, P], C.sig, 2.2); bead(s, P[0], P[1], C.sig, 3.2 * k); return; }
        // toward the hill: it fades out at the surface
        var up = gy + 3 - A[1], x = A[0] + .05 * w * Math.min(1, a), y = A[1] + up * s.ease(Math.min(1, a * 1.05));
        if (a < 1) s.alpha(1 - .75 * a, function () { bead(s, x, y, C.sig, 2.8 * k); });
        else s.alpha(1 - (t - m.t - m.len) / .45, function () { var r = 3.6 * k; [[C.soil3, 5], ['#ffd9cf', 2.2]].forEach(function (c) { s.line([[x - r, y + 3 - r], [x + r, y + 3 + r]], c[0], c[1]); s.line([[x - r, y + 3 + r], [x + r, y + 3 - r]], c[0], c[1]); }); });
      });
      s.text('gateway', Math.min(HILL.x * w, w - 28), ground(HILL.x) * h + 13, C.under, { align: 'center', halo: C.soil3 });
      if (D.z > .5 && D.x < .66) s.alpha(s.clamp((.66 - D.x) * 50, 0, 1), function () { s.text('flying gateway', s.clamp(dx, 48, w), dy - 19 * k, C.text, { align: 'center' }); });
      s.text('soil sensors', 10, h - 11, C.under, {});
    },
    read: function () {
      var n = 0, dry = false; known.forEach(function (v) { if (v != null) { n++; if (v < DRY) dry = true; } });
      if (dry && front.some(function (f, i) { return f > DEPTH[i]; })) return { value: 'Watered', note: 'drone rechecks it' };
      if (dry) return { value: 'Dry patch', note: front.some(Boolean) ? 'watered only there' : 'sensor 3 of 4', low: true };
      if (n === 4) return { value: 'Soil is fine', note: 'all 4 heard' };
      return { value: n + ' of 4 heard', note: n ? 'drone listens' : 'blocked by soil', low: !n };
    }
  });
})();
