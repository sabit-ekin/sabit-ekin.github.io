// Hybrid visible-light/RF V2X: two cars talk through headlamp and taillight light; when a van cuts in between, the road
// bends or fog comes in, the light link drops and radio through a roadside unit carries the brake warning instead.
// Model (illustrative units): received light P = cos^m(a) cos(b) exp(-BETA d) / d^2 (Lambertian beam, Beer-Lambert fog), a and b
// the angles off the two cars' axes; the link is up when the van is not in the path, b is inside the receiver's view and
// P > 1 / RANGE^2. Radio is up within RADIO meters of a roadside unit. A linked car follows the lead car's speed after LAG;
// without a link its driver reacts to the vehicle in front after REACT. All four switch settings are computed once, so a
// click shows its outcome at any moment, paused or not. The warning's trip is drawn slowed down.
(function () {
  var DT = .02, END = 24, V = 11, GAP = 28, M = 31, VIEW = .35, RANGE = 45, BETA = .08, RADIO = 70, LAG = .7, REACT = 1.2, BRAKE = 5.6, TRIP = .7;
  var road = [], S0 = -90, runs = {}, things = [], RSU = [-30, 48, 112, 168, 226, 290], cam, fogA = 0;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); }, ease = function (t, a, b) { var f = clamp((t - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };

  // ---- the road and the traffic ----
  function pose(q, lat) {                                                    // a place along the road; lat: meters left of its middle
    var i = clamp(q - S0, 0, road.length - 2), k = Math.floor(i), f = i - k, a = road[k], b = road[k + 1], h = a.h + (b.h - a.h) * f;
    return { x: a.x + (b.x - a.x) * f - Math.sin(h) * lat, y: a.y + (b.y - a.y) * f + Math.cos(h) * lat, h: h };
  }
  function leadV(t) { return V - 5 * (ease(t, BRAKE, BRAKE + 1.1) - ease(t, BRAKE + 2.6, BRAKE + 5)); }
  function vanLat(t) { return 1.8 - 3.6 * (ease(t, 1.6, 3.4) - ease(t, 11.4, 13.2)); }
  function link(e, l, v, vl, on) {                                           // which link is up, and why light is not
    var a = pose(e + 2.2, -1.8), b = pose(l - 2.2, -1.8), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), dir = Math.atan2(dy, dx), p = Math.abs(dir - b.h), r = Math.abs(dir - a.h);
    var P = Math.pow(Math.cos(p), M) * Math.cos(r) / (d * d), min = 1 / RANGE / RANGE, why = '';
    if (v > e && v < l && vl < -.2) why = 'blocked'; else if (P < min || r > VIEW) why = 'out of view'; else if (on.fog && P * Math.exp(-BETA * d) < min) why = 'lost in fog';
    var near = RSU.reduce(function (m, q) { return Math.abs(q - (e + l) / 2 - 20) < Math.abs(m - (e + l) / 2 - 20) ? q : m; });
    return { up: !why ? 'light' : on.radio && Math.abs(near - e) < RADIO ? 'radio' : '', why: why, rsu: near, d: d };
  }
  function run(on) {                                                         // one loop with these switches
    var out = { e: [], l: [], v: [], k: [], brake: [], got: null }, l = GAP, e = 0, v = 13.5, ve = V, vv = V;
    for (var i = 0, t = 0; t <= END + .1; i++, t = i * DT) {
      var vl = vanLat(t), k = link(e, l, v, vl, on), ahead = vl < 1 && v > e;
      if (out.got == null && t >= BRAKE && k.up) { out.got = t; out.by = k.up; }
      out.e.push(e); out.l.push(l); out.v.push(v); out.k.push(k);
      var past = out.k[i - Math.round(LAG / DT)], known = past && past.up && k.up || t < LAG && k.up;
      var want = known ? leadV(t - LAG) : ahead ? leadV(t - REACT * 2) : leadV(t - REACT), room = ahead && !known ? v - e - 14.5 : l - e - GAP;
      var a = clamp(3.2 * (want - ve) + .5 * room, known ? -4.5 : -7, 2.2); ve = Math.max(0, ve + a * DT); out.brake.push(a < -.9);
      var tv = t < 11.4 ? leadV(t - REACT) : V + 7 * ease(t, 11.8, 14); vv += clamp(3 * (tv - vv) + (t < 11.4 ? .3 * (l - 14.5 - v) : 0), -6, 3) * DT;
      l += leadV(t) * DT; e += ve * DT; v += vv * DT;
    }
    return out;
  }
  function state(s) {
    var r = runs[s.on.radio + '' + s.on.fog], i = clamp(Math.floor(s.t / DT + .001), 0, r.e.length - 2), k = r.k[i], since = s.t - BRAKE;
    return { e: r.e[i], l: r.l[i], v: r.v[i], vl: vanLat(s.t), k: k, up: k.up, why: k.why, since: since, got: r.got, by: r.by, trip: r.got == null ? 0 : clamp((s.t - r.got) / TRIP, 0, 1), late: r.got > BRAKE + .5, warn: since > 0 && (r.got == null ? since < 8 : s.t < r.got + 4.2), brake: r.brake[i], lead: since > 0 && since < 2.6 };
  }

  // ---- drawing in perspective: meters in, pixels out ----
  function at(p, z) { var dx = p.x - cam.x, dy = p.y - cam.y, d = dx * cam.c + dy * cam.s; return [cam.cx + cam.f * (dx * cam.s - dy * cam.c) / Math.max(d, .5), cam.hy + cam.f * (cam.z - z) / Math.max(d, .5), d]; }
  function off(p, fwd, left) { return { x: p.x + Math.cos(p.h) * fwd - Math.sin(p.h) * left, y: p.y + Math.sin(p.h) * fwd + Math.cos(p.h) * left, h: p.h }; }
  function rgb(c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
  function tint(c, f, d, C) {                                                // f: brightness of the face; d: distance, for haze and fog
    var a = rgb(c), b = rgb(C.haze), k = 1 - Math.exp(-d * .0035 - Math.max(0, d - 26) * .022 * fogA); return 'rgb(' + a.map(function (v, i) { return Math.round(clamp(v * f, 0, 255) * (1 - k) + b[i] * k); }) + ')';
  }
  function face(s, pts, color) { var g = s.ctx; s.shape(pts, color); g.strokeStyle = color; g.lineWidth = cam.f * .07 / Math.max(6, pts[0][2]); g.lineJoin = 'round'; g.stroke(); }
  function solid(s, p, prof, color) {                                  // a body: its outline from the side [forward, up, half width], drawn across
    var A = prof.map(function (q) { return at(off(p, q[0], q[2]), q[1]); }), B = prof.map(function (q) { return at(off(p, q[0], -q[2]), q[1]); }), n = prof.length;
    var seen = function (q) { var a = 0; q.forEach(function (u, i) { var v = q[(i + 1) % q.length]; a += u[0] * v[1] - v[0] * u[1]; }); return a > 0; };
    for (var i = 0; i < n; i++) { var j = (i + 1) % n, q = [A[i], A[j], B[j], B[i]], up = (prof[j][0] - prof[i][0]) / Math.hypot(prof[j][0] - prof[i][0], prof[j][1] - prof[i][1]); if (seen(q)) face(s, q, tint(color, .86 + .26 * up, A[i][2], s.C)); }
    if (seen(B)) face(s, B, tint(color, .68, B[0][2], s.C)); else if (seen(A.slice().reverse())) face(s, A, tint(color, .62, A[0][2], s.C));
  }
  function wheels(s, p, xs, r, w) { xs.forEach(function (x) { [r, r * .5].forEach(function (q, k) { var c = []; for (var a = 0; a < 6.2; a += .45) c.push(at(off(p, x + Math.cos(a) * q, -w), r + Math.sin(a) * q)); s.shape(c, k ? '#8d93a3' : '#14161f'); }); }); }
  function shadow(s, p, a, b, w) { s.shape([[a, w], [b, w], [b, -w - .5], [a, -w - .5]].map(function (q) { return at(off(p, q[0], q[1]), 0); }), s.C.shade); }
  function lamps(s, p, x, w, z, color, r, glow) { [w, -w].forEach(function (y) { var q = at(off(p, x, y), z), k = cam.f / q[2]; if (glow) s.glow(q[0], q[1], k * glow, color, .75); s.box(q[0] - r * k * 1.3, q[1] - r * k * .7, r * k * 2.6, r * k * 1.4, r * k * .6, color); }); }
  function car(s, p, color, brake) {
    shadow(s, p, -2.4, 2.4, .95);
    solid(s, p, [[-2.2, .3, .92], [-2.25, .82, .92], [-1.95, .98, .9], [1.3, .95, .9], [2.15, .76, .88], [2.25, .3, .88]], color); wheels(s, p, [-1.4, 1.4], .34, .93);
    solid(s, p, [[-1.85, .95, .8], [-1.2, 1.46, .64], [.25, 1.46, .64], [1.15, .95, .78]], '#2a3350');
    solid(s, p, [[-1.15, 1.44, .64], [-1.05, 1.52, .6], [.15, 1.52, .6], [.25, 1.44, .64]], color);
    lamps(s, p, -2.27, .66, .74, s.C.tail, .13, brake ? 1.5 : .5); if (brake) lamps(s, p, -1.55, 0, 1.26, s.C.tail, .09, .7);
  }
  function van(s, p, turn) {
    shadow(s, p, -3.1, 3.1, 1.1);
    solid(s, p, [[1.2, .4, 1.02], [1.2, 2.1, .95], [2.1, 2.05, .95], [2.75, 1.25, 1], [3, 1.1, 1], [3, .4, 1]], s.C.cab); wheels(s, p, [2], .42, 1.04);
    solid(s, p, [[-3, .5, 1.1], [-3, 2.85, 1.1], [1.3, 2.85, 1.1], [1.3, .5, 1.1]], s.C.van); wheels(s, p, [-1.9], .42, 1.12);
    lamps(s, p, -3.05, .95, .62, s.C.tail, .11, .4); if (turn && s.t * 1.5 % 1 < .55) lamps(s, off(p, 0, turn * .475), -3.05, .475, .9, '#ffb02e', .12, .8);
  }
  function cone(s, p, x, dir, len, spread, color, a) {                       // light from a pair of lamps, fading along its way
    var q = at(off(p, x, 0), .6), e = at(off(p, x + dir * len, 0), .25), g = s.ctx.createLinearGradient(q[0], q[1], e[0], e[1]); g.addColorStop(0, color); g.addColorStop(1, color + '00');
    s.alpha(a, function () { s.shape([[0, .75, .6], [len, .75 + len * spread, .1], [len, -.75 - len * spread, .1], [0, -.75, .6]].map(function (k) { return at(off(p, x + dir * k[0], k[1]), k[2]); }), g); });
  }
  function waves(s, a, b, color, phase) {                                    // radio: wavefronts spreading from a to b
    var g = s.ctx, L = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.atan2(b[1] - a[1], b[0] - a[0]), gap = 11 * Math.max(.75, s.u);
    g.save(); g.strokeStyle = color; g.lineWidth = 2 * Math.max(.8, s.u); g.lineCap = 'round';
    for (var d = (phase % 1) * gap + 5; d < L - 4; d += gap) { g.globalAlpha = .95 * Math.min(1, (L - d) / 20, d / 12); g.beginPath(); g.arc(a[0], a[1], d, w - Math.min(.5, 7 / d + .05), w + Math.min(.5, 7 / d + .05)); g.stroke(); } g.restore();
  }
  function pill(s, str, x, y, color, icon) {
    s.ctx.font = '600 ' + (s.small ? 10 : 11) + 'px "Noto Sans", system-ui, sans-serif'; var w = s.ctx.measureText(str).width + 26; x = clamp(x, w / 2 + 6, s.w - w / 2 - 6);
    s.box(x - w / 2, y - 10, w, 20, 10, s.C.pill); if (icon) s.dot(x - w / 2 + 11, y, 3.6, color); else { s.line([[x - w / 2 + 8, y - 3], [x - w / 2 + 14, y + 3]], color, 2); s.line([[x - w / 2 + 8, y + 3], [x - w / 2 + 14, y - 3]], color, 2); } s.text(str, x - w / 2 + 19, y + .5, s.C.text);
  }
  function warn(s, x, y) {                                                   // the brake warning: a small "!" sign
    var r = 10.5 * Math.max(.85, s.u); s.glow(x, y, r * 2.4, s.C.warn, .5); var g = s.ctx, t = [[x, y - r], [x + r, y + r * .75], [x - r, y + r * .75]]; s.shape(t, s.C.warn); g.strokeStyle = s.C.warn; g.lineWidth = r * .5; g.lineJoin = 'round'; g.stroke(); s.text('!', x, y + r * .16, '#2a1c00', { size: r * 1.5, weight: 800, align: 'center' });
  }
  function scenery(s, o) {
    var p = pose(o.q, o.lat), a = at(p, 0), k = cam.f / a[2], C = s.C; if (a[2] < 7 || a[0] < -60 * s.u || a[0] > s.w + 60 * s.u) return;
    if (o.rsu) {
      var on = s.on.radio, top = at(p, 7.2); s.line([a, top], tint(C.mast, 1, a[2], C), k * .22); s.box(a[0] - k * .5, a[1] - k * 1.3, k, k * 1.3, 2, tint(C.mast, .85, a[2], C));
      [-.5, .5].forEach(function (x) { s.box(top[0] + k * x - k * .16, top[1] - k * .9, k * .32, k * 1.5, k * .14, on ? C.radio : tint(C.mast, 1.2, a[2], C)); }); return;
    }
    if (o.post) { s.line([a, at(p, .9)], tint('#e8e4da', C.lit, a[2], C), k * .1); return; }
    s.alpha(.5, function () { s.ctx.fillStyle = C.shade; s.ctx.beginPath(); s.ctx.ellipse(a[0] + k * .6, a[1], k * o.r * 1.1, k * o.r * .32, 0, 0, 7); s.ctx.fill(); });
    if (o.tree) s.line([a, at(p, o.r * 1.4)], tint('#5a4038', C.lit, a[2], C), k * .3);
    var z = o.tree ? o.r * 1.9 : o.r * .45, c = at(p, z); s.dot(c[0], c[1], k * o.r, tint(C.leaf, .82, a[2], C)); s.dot(c[0] - k * o.r * .22, c[1] - k * o.r * .22, k * o.r * .72, tint(C.leaf, 1.05, a[2], C));
  }

  ProjectSim('v2x', {
    label: 'two cars on a road at dusk talk through headlamp and taillight light. A van cuts in between them and the light link drops; radio through a roadside unit takes over, so the brake warning still arrives in time. Later a bend breaks the light link again.',
    room: 7.3, duration: END, start: 0, still: BRAKE + .62,
    colors: {
      light: { bg: '#4b4a78', sky0: '#5a5f9e', sky1: '#e79a8b', sky2: '#ffd3a0', sun: '#fff0c4', hill0: '#8b6f9c', hill1: '#5d5a88', haze: '#b7a3ad', ground0: '#8f8580', ground1: '#3f5a56', leaf: '#4f7a68', lit: .9, road: '#4a4a62', edge: '#e9dcc6', mark: '#f3e6c8', shade: 'rgba(22,20,45,.42)', mast: '#c9c6d6', text: '#fffaf0', dim: '#fffaf0', pill: 'rgba(27,26,52,.86)', halo: 'rgba(27,26,52,.75)',
        beam: '#ffd777', tail: '#ff4a45', radio: '#5ff0e4', warn: '#ffc93c', you: '#2fa39c', lead: '#f0dfc6', van: '#b9b4d6', cab: '#8d86b8', bad: '#c0362c', radioDot: '#12807a', fogDot: '#7b6f93' },
      dark: { bg: '#131a30', sky0: '#101735', sky1: '#33305f', sky2: '#93607f', sun: '#f3b9a0', hill0: '#2d2c52', hill1: '#1d2140', haze: '#565574', ground0: '#333654', ground1: '#172a30', leaf: '#2d5149', lit: .6, road: '#272a40', edge: '#b7ad9d', mark: '#cbbf9f', shade: 'rgba(4,6,18,.5)', mast: '#8f90ac', pill: 'rgba(10,13,30,.88)', halo: 'rgba(10,13,30,.8)', you: '#26867f', lead: '#d0bfa6', van: '#8581a8', cab: '#625d8c', bad: '#ff8a7a', radioDot: '#5ff0e4', fogDot: '#b7aed0' }
    },
    tag: 'br',
    controls: [{ id: 'radio', text: 'Radio', title: 'Switch the radio backup through the roadside units on or off', on: true, color: 'radioDot' }, { id: 'fog', text: 'Fog', title: 'Bring in fog, which absorbs and scatters the light', on: false, color: 'fogDot' }],
    init: function (s) {
      if (road.length) return;
      for (var i = 0, x = 0, y = 0, h = 0; i < 720; i++) { road.push({ x: x, y: y, h: h }); var q = S0 + i; h += (.004 * Math.sin(q / 34) * (q < 120) + .03 * (ease(q, 158, 176) - ease(q, 206, 228))); x += Math.cos(h); y += Math.sin(h); }
      [true, false].forEach(function (r) { [true, false].forEach(function (f) { runs[r + '' + f] = run({ radio: r, fog: f }); }); });
      var rnd = s.rand(11); RSU.forEach(function (q) { things.push({ q: q, lat: 7.5, rsu: true }); });
      for (q = -60; q < 400; q += 12) { things.push({ q: q, lat: 5.2, post: true }, { q: q, lat: -5.2, post: true }); for (i = 0; i < 2; i++) { var big = rnd() > .4, left = i > 0; things.push({ q: q + rnd() * 12, lat: left ? 12 + rnd() * 26 : -8 - rnd() * 5, tree: big && left, r: big && left ? 1.7 + rnd() * 1.2 : .6 + rnd() * .5 }); } }
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, st = state(s), E = pose(st.e, -1.8), L = pose(st.l, -1.8), N = pose(st.v, st.vl), i;
      // camera: behind the pair, to their right, following them
      var dir = Math.atan2(L.y - E.y, L.x - E.x) + .62, f = Math.min(1.36 * w, 1.92 * h), D = 46;
      cam = { c: Math.cos(dir), s: Math.sin(dir), z: 12.5, f: f, cx: w * .54, hy: Math.max(h * .17, h * .84 - f * .35) }; cam.x = (E.x + L.x) / 2 - cam.c * D; cam.y = (E.y + L.y) / 2 - cam.s * D; fogA = s.on.fog ? 1 : 0;
      // sky, sun, hills, ground
      var sky = g.createLinearGradient(0, 0, 0, cam.hy); sky.addColorStop(0, C.sky0); sky.addColorStop(.65, C.sky1); sky.addColorStop(1, C.sky2); g.fillStyle = sky; g.fillRect(0, 0, w, cam.hy + 2);
      var sx = cam.cx + f * Math.tan(clamp(dir - .5, -1.2, 1.2)); var sg = g.createRadialGradient(sx, cam.hy, 0, sx, cam.hy, 150 * s.u); sg.addColorStop(0, C.sun + 'cc'); sg.addColorStop(.45, C.sun + '3c'); sg.addColorStop(1, C.sun + '00'); g.fillStyle = sg; g.fillRect(0, 0, w, cam.hy); s.dot(sx, cam.hy - 9 * s.u, 14 * s.u, C.sun);
      [[C.hill0, 24, 5, 0], [C.hill1, 13, 9, 2]].forEach(function (k) { var pts = [[0, cam.hy + 2]]; for (var x = 0; x <= w + 12; x += 12) { var a = dir - Math.atan((x - cam.cx) / f); pts.push([x, cam.hy - s.u * k[1] * (.55 + .3 * Math.sin(a * k[2] + k[3]) + .15 * Math.sin(a * k[2] * 2.7))]); } pts.push([w + 12, cam.hy + 2]); s.shape(pts, k[0]); });
      var gr = g.createLinearGradient(0, cam.hy, 0, h); gr.addColorStop(0, C.ground0); gr.addColorStop(.3, C.ground1); gr.addColorStop(1, C.ground1); g.fillStyle = gr; g.fillRect(0, cam.hy, w, h - cam.hy);
      // road
      var strip = function (a, b, q0, q1, color, step) { var A = [], B = []; for (var q = q0; q <= q1; q += step) { var u = at(pose(q, a), 0), v = at(pose(q, b), 0); if (u[2] > 2 && v[2] > 2) { A.push(u); B.unshift(v); } } if (A.length > 1) s.shape(A.concat(B), color); };
      var q0 = Math.floor(st.e / 2) * 2 - 26, q1 = q0 + 330; strip(4.7, -4.7, q0, q1, C.road, 2); strip(4.2, 4.02, q0, q0 + 130, C.edge, 2); strip(-4.02, -4.2, q0, q0 + 130, C.edge, 2);
      for (i = Math.floor(q0 / 8) * 8; i < q0 + 130; i += 8) strip(.09, -.09, i, i + 3, C.mark, 1);
      // fog lies over the ground, thicker with distance
      if (fogA) { var fg = g.createLinearGradient(0, cam.hy - 60 * s.u, 0, h); fg.addColorStop(0, 'transparent'); fg.addColorStop(.22, C.haze); fg.addColorStop(1, 'transparent'); s.alpha(.85, function () { g.fillStyle = fg; g.fillRect(0, 0, w, h); }); }
      // everything that stands on the ground, far to near
      var cut = st.why === 'blocked', reach = fogA ? 13 : 23, up = st.up === 'light', items = things.filter(function (o) { return Math.abs(o.q - st.e - 30) < 95; }).map(function (o) { return { d: at(pose(o.q, o.lat), 0)[2], f: function () { scenery(s, o); } }; });
      items.push({ d: at(L, 0)[2], f: function () { car(s, L, C.lead, st.lead); } }, { d: at(N, 0)[2], f: function () { van(s, N, s.t > 1 && s.t < 3.2 ? -1 : s.t > 10.8 && s.t < 13 ? 1 : 0); } }, { d: at(E, 0)[2], f: function () { car(s, E, C.you, st.brake); } },
        { d: at(L, 0)[2] - .5, f: function () { cone(s, L, -2.3, -1, cut ? st.l - st.v - 5.3 : Math.min(reach, st.k.d), .12, C.tail, st.lead ? .75 : .5); } },
        { d: at(E, 0)[2] + .5, f: function () { cone(s, E, 2.3, 1, cut ? st.v - st.e - 5.3 : reach, .13, C.beam, .8); if (up) { [.5, -.5].forEach(function (y, k) { var a = at(off(E, 2.3, y), .65), b = at(off(L, -2.3, y), .72); s.line([a, b], k ? C.tail : C.beam, 1.6 * Math.max(.8, s.u)); s.packets(k ? [b, a] : [a, b], k ? '#ffb3a8' : '#fff3cf', s.t * 1.6, 17 * s.u, 2.6 * Math.max(.8, s.u)); }); } } });
      items.sort(function (a, b) { return b.d - a.d; }).forEach(function (o) { o.f(); });
      // radio through the roadside unit
      var mast = at(pose(st.k.rsu, 7.5), 7.2), el = at(L, 1.6), ee = at(E, 1.6), mid = at(pose((st.e + st.l) / 2, -1.8), 1), radio = st.up === 'radio';
      if (radio) { waves(s, el, mast, C.radio, s.t * 1.6); waves(s, mast, ee, C.radio, s.t * 1.6); s.glow(mast[0], mast[1], 22 * s.u, C.radio, .6); }
      // the warning on its way
      if (st.warn) {
        var T = st.trip, A = [el[0], el[1] - 13 * s.u], B = [ee[0], ee[1] - 17 * s.u], P = T <= 0 ? A : st.by === 'light' ? [s.lerp(A[0], B[0], T), s.lerp(A[1], B[1], T)] : T < .5 ? [s.lerp(A[0], mast[0], T * 2), s.lerp(A[1], mast[1], T * 2)] : [s.lerp(mast[0], B[0], T * 2 - 1), s.lerp(mast[1], B[1], T * 2 - 1)];
        warn(s, P[0], P[1]);
      }
      // labels
      pill(s, up ? 'light link' : 'light ' + st.why, mid[0] + 34 * s.u, mid[1] + 34 * s.u, up ? C.beam : C.tail, up);
      if (mast[0] > 0 && mast[0] < w) pill(s, s.on.radio ? radio ? 'radio link' : 'radio ready' : 'radio off', mast[0], Math.max(14, mast[1] - 20 * Math.max(.8, s.u)), s.on.radio ? C.radio : C.tail, s.on.radio);
    },
    read: function (s) {
      var st = state(s);
      return { value: st.up === 'light' ? 'Light link' : st.up === 'radio' ? 'Radio link' : 'No link', note: st.warn ? st.trip <= 0 ? 'brake warning stuck' : st.trip < 1 ? 'brake warning sent' : st.late ? 'brake warning late' : 'brake warning in time' : st.up ? 'cars share their speed' : 'drivers on their own', low: !st.up };
    }
  });
})();
