// SpiderNET: a demand-driven elastic network. Small base stations sleep until people need them; each person gets a service
// zone that takes in just enough stations for their demand, and the zones move, merge and shrink with the people.
// Model (illustrative units; 1 = one city block between stations):
//   rate    a station has 3 slots, one per person, each worth log2(1 + SINR) / 3 (at most 2); SINR = d^-3.5 / (0.1 + 0.05 x sum of
//           load x d^-3.5 of the others): the cloud that coordinates the stations leaves 5% of their interference.
//   zone    person by person, small demands first: add the best free slot until the rates meet the demand (0.8 at rest, 1.9 at the
//           event, 2.1 for a stream at home) or 7 stations are in use; the zone reaches the farthest one. Replanned every 0.3 s,
//           with a bonus for stations in use (1.25) or awake (1.3), and 15% to spare before giving one up, so zones do not flicker.
//   energy  (awake + 0.1 x asleep) / all: a sleeping station draws a tenth of an awake one. Always on = 100%.
// Left out: the always-on control station that does the waking (the same in both cases).
(function () {
  var DUR = 24, SLOTS = 3, SLEEP = .1, GO = 9, VEN = [[-.5, .5], [1.5, .5]], TINT = ['#ffd7a8', '#f7a8b8', '#a8d8ff', '#c9b8ff', '#b6f0c8', '#ffe9a3'];
  var ST = [], people, ev, lastV, done, clk, plan, bg, zone, key, glow;
  for (var m = -3; m <= 3; m++) for (var n = -3; n <= 3; n++) if (!((m + n) & 1)) ST.push({ a: (m + n) / 2, b: (n - m) / 2 });
  ST.sort(function (p, q) { return p.a + p.b - q.a - q.b; });
  var PAIRS = []; ST.forEach(function (p, i) { ST.forEach(function (q, j) { if (j > i && Math.hypot(p.a - q.a, p.b - q.b) < 1.45) PAIRS.push([i, j]); }); });
  function dist(p, q) { return Math.hypot(p.a - q.a, p.b - q.b); }
  function venueAt(a, b) { for (var v = 0; v < 2; v++) if (Math.abs(a - VEN[v][0]) < .499 && Math.abs(b - VEN[v][1]) < .499) return v; return -1; }

  // ---- people walk along the streets (whole-number lines), and across the square or the park ----
  function edge(a, b, v) {                                                     // nearest point on the streets around a venue
    var c = VEN[v], da = a - c[0], db = b - c[1];
    return Math.abs(da) > Math.abs(db) ? [c[0] + (da < 0 ? -.5 : .5), b] : [a, c[1] + (db < 0 ? -.5 : .5)];
  }
  function out(x, y) { return 9 * Math.max(0, Math.abs(x - y) - 3, Math.abs(x + y) - 3); }
  function turn(x, y, b) {                                                     // the cross street nearest to b that meets streets x and y inside the view
    for (var best = 0, d = 99, k = -3; k <= 3; k++) { var e = Math.abs(k - b) + out(x, k) + out(y, k); if (e < d) { d = e; best = k; } }
    return best;
  }
  function whole(v) { return Math.abs(v - Math.round(v)) < .001; }
  function route(p, to) {
    var q = [], P = [p.a, p.b], T = to, v = venueAt(p.a, p.b), w = venueAt(to[0], to[1]), x, y;
    if (v >= 0) q.push(P = edge(P[0], P[1], v));
    if (w >= 0) T = edge(to[0], to[1], w);
    var i = whole(P[0]) ? 0 : 1, j = whole(T[0]) ? 0 : 1, put = function (s, c) { q.push(i ? [c, s] : [s, c]); };   // i, j: which way the streets of P and T run
    if (i === j) { if (P[i] !== T[i]) { x = turn(P[i], T[i], (P[1 - i] + T[1 - i]) / 2); put(P[i], x); put(T[i], x); } }
    else if (!out(P[i], T[j])) put(P[i], T[j]);
    else { x = turn(P[i], P[i], P[1 - i]); y = turn(x, T[j], T[i]); put(P[i], x); put(y, x); put(y, T[j]); }
    q.push(T); if (w >= 0) q.push(to);
    p.q = q; p.v = 1.02;
  }
  function gather(s, v) { ev = { v: v, until: s.t + GO }; lastV = v; done = true; people.forEach(function (p) { if (p.spot) route(p, [VEN[v][0] + p.spot[0], VEN[v][1] + p.spot[1]]); }); }

  // ---- who needs which station ----
  function replan() {
    var load = ST.map(function (x) { return x.used / SLOTS; }), free = ST.map(function () { return SLOTS; });
    var P = people.map(function (p) { return ST.map(function (x) { return Math.pow(Math.max(.2, dist(p, x)), -3.5); }); });
    var had = people.map(function (p) { return p.set; }), open = people.slice().sort(function (p, q) { return p.need - q.need; }); people.forEach(function (p) { p.set = []; p.rate = 0; });
    while (open.length) open = open.filter(function (p) {
      var i = people.indexOf(p), all = 0, best = -1, top = 0, gain = 0; ST.forEach(function (x, j) { all += load[j] * P[i][j]; });
      ST.forEach(function (x, j) {
        if (!free[j] || p.set.indexOf(j) >= 0) return;
        var r = Math.min(6, Math.log2(1 + P[i][j] / (.1 + .05 * Math.max(0, all - load[j] * P[i][j])))) / SLOTS, g = r * (had[i].indexOf(j) >= 0 ? 1.25 : 1) * (x.hold > 0 || free[j] < SLOTS ? 1.3 : 1);
        if (g > top) { top = g; best = j; gain = r; }
      });
      if (best < 0) return false;
      p.set.push(best); p.rate += gain; free[best]--;
      return p.rate < p.need * (had[i].length > p.set.length ? 1.15 : 1) && p.set.length < 7;
    });
    ST.forEach(function (x, j) { x.used = SLOTS - free[j]; if (x.used) x.hold = .7; });
  }

  // ---- the city, drawn once for each size and theme, then kept as a picture ----
  function city(s, G) {
    var C = s.C, g = s.ctx, k = G.cx, r = s.rand(11), P = G.p, i, d = g.getTransform().a;
    function copy() { var c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height; c.g = c.getContext('2d'); return c; }
    function flat(a0, b0, a1, b1, z, c) { s.shape([P(a0, b0, z), P(a1, b0, z), P(a1, b1, z), P(a0, b1, z)], c); }
    function wallL(a0, a1, b, z0, z1, c) { s.shape([P(a0, b, z0), P(a1, b, z0), P(a1, b, z1), P(a0, b, z1)], c); }
    function wallR(a, b0, b1, z0, z1, c) { s.shape([P(a, b0, z0), P(a, b1, z0), P(a, b1, z1), P(a, b0, z1)], c); }
    function tree(a, b) { var p = P(a, b), z = k * .08; s.dot(p[0] + z * .3, p[1], z * .8, C.shade); s.dot(p[0], p[1] - z * .9, z, C.tree); s.dot(p[0] - z * .25, p[1] - z * 1.15, z * .6, C.leaf); }
    function house(a0, b0, a1, b1, lo, hi) {
      var z = k * (lo + r() * (hi - lo)), o = k * .05;
      flat(a1, b0 + .02, a1 + .12, b1 + .02, 0, C.shade); wallL(a0, a1, b1, 0, z, C.wallL); wallR(a1, b0, b1, 0, z, C.wallR); flat(a0, b0, a1, b1, z, C.roof);
      for (var y = k * .07; y < z - o; y += k * .11) for (var f = .2; f < .9; f += .32) {
        var u = s.lerp(a0, a1, f), v = s.lerp(b0, b1, f);
        if (r() < .34) wallL(u, u + .045, b1, y, y + o, C.win); if (r() < .2) wallR(a1, v, v + .045, y, y + o, C.win2);
      }
    }
    s.box(0, 0, s.w, s.h, 0, C.street);
    for (i = -6; i <= 6; i++) { s.line([P(i, -6), P(i, 6)], C.mark, 1, [k * .08, k * .1]); s.line([P(-6, i), P(6, i)], C.mark, 1, [k * .08, k * .1]); }
    for (var q = -8; q <= 8; q++) for (var a = -6; a <= 6; a++) {
      var b = q - a, v = venueAt(a + .5, b + .5); if (Math.abs(a - b) > 5) continue;
      flat(a + .13, b + .13, a + .87, b + .87, 0, v === 0 ? C.plaza : v === 1 ? C.grass : C.walk);
      if (v === 0) flat(a + .24, b + .24, a + .76, b + .76, 0, C.plaza2);
      else if (v === 1) [[.2, .2], [.5, .17], [.8, .19], [.18, .5], [.19, .8]].forEach(function (o) { tree(a + o[0], b + o[1]); });
      else {
        house(a + .2, b + .2, a + .46, b + .46, .1, .24); house(a + .2, b + .56, a + .46, b + .8, .15, .34);
        if (r() < .5) house(a + .56, b + .2, a + .8, b + .46, .12, .28); else tree(a + .66, b + .33);
        house(a + .56, b + .56, a + .8, b + .8, .28, .6);
      }
    }
    var vg = g.createRadialGradient(s.w / 2, s.h / 2, Math.min(s.w, s.h) * .35, s.w / 2, s.h / 2, Math.max(s.w, s.h) * .68); vg.addColorStop(0, C.bg + '00'); vg.addColorStop(1, C.bg + 'e6'); s.box(0, 0, s.w, s.h, 0, vg);
    bg = copy(); bg.g.drawImage(g.canvas, 0, 0); zone = copy(); zone.g.setTransform(d, 0, 0, d, 0, 0);
    glow = copy(); glow.width = glow.height = 64; var gr = glow.g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, C.lamp); gr.addColorStop(.35, C.lamp + '88'); gr.addColorStop(1, C.lamp + '00'); glow.g.fillStyle = gr; glow.g.fillRect(0, 0, 64, 64);
  }

  ProjectSim('spidernet', {
    label: 'a city at night with many small base stations. People walk about and gather for an event. Only the stations they need wake up and link around them; the rest sleep, so the network uses less energy than with every station always on.',
    room: 6.5, duration: DUR, start: .6, still: 8.4,
    colors: {
      light: { bg: '#2b3560', street: '#37426f', mark: 'rgba(255,255,255,.1)', walk: '#465285', roof: '#7c88bb', wallL: '#55619a', wallR: '#434e82', win: '#ffd98a', win2: '#dcb777', shade: 'rgba(15,20,50,.3)', plaza: '#6a6797', plaza2: '#7a75a6', grass: '#3f7469', tree: '#2f6a5b', leaf: '#4c9077', text: '#ffffff', dim: '#d5dcf5', halo: 'rgba(30,38,74,.9)', lamp: '#ffc95c', zone: '#7fe9e0', link: '#b8fff6', off: '#aab4da', pole: '#dfe5fb', panel: 'rgba(30,38,74,.86)', bad: '#c0362c' },
      dark: { bg: '#0b1020', street: '#141b32', walk: '#1c2543', roof: '#36436f', wallL: '#263156', wallR: '#1b2443', win: '#f2c56a', win2: '#b98f4c', shade: 'rgba(0,0,0,.35)', plaza: '#38355a', plaza2: '#454069', grass: '#1d443d', tree: '#1b4a40', leaf: '#2d6b59', dim: '#aab5d8', halo: 'rgba(11,16,32,.9)', off: '#7a86b2', panel: 'rgba(11,16,32,.86)', bad: '#ff8a7a' }
    },
    tag: 'br',
    controls: [
      { id: 'elastic', text: 'Elastic', title: 'Wake stations only where people need them', on: true, color: 'lamp' },
      { text: 'Crowd', title: 'Call people together, at the square or in the park', press: function (s) { s.t = Math.min(s.t, DUR - GO - 7); gather(s, lastV === 1 ? 0 : 1); } }
    ],
    init: function (s) {
      var r = s.rand(21), i = 0; people = []; ev = null; lastV = 1; done = false; clk = 0; plan = 0;
      ST.forEach(function (x) { x.used = 0; x.hold = 0; x.lev = 0; });
      while (people.length < 10) {
        var a = r() * 8 - 4, b = r() * 8 - 4; if (i++ & 1) a = Math.round(a); else b = Math.round(b);
        if (Math.abs(a - b) > 3.1 || Math.abs(a + b) > 3.1 || people.some(function (p) { return Math.hypot(p.a - a, p.b - b) < .75; })) continue;
        var k = people.length; people.push({ a: a, b: b, home: [a, b], q: [], v: 0, need: .8, R: .5, set: [], link: ST.map(function () { return 0; }), c: TINT[k % 6], ph: r() * 6 });
      }
      [[-.08, -.06], [-.28, .12], [.14, -.27], [.16, -.02], [-.04, .18], [.14, .2], [-.12, -.28]].forEach(function (o, k) { people[k].spot = o; });
      replan(); ST.forEach(function (x) { x.lev = x.used ? 1 : 0; }); people.forEach(function (p) { p.set.forEach(function (j) { p.link[j] = 1; }); });
    },
    step: function (s, dt) {
      clk += dt;
      if (!done && s.t > 1.4) gather(s, 0);
      if (ev && s.t > ev.until) { ev = null; people.forEach(function (p) { if (p.spot) route(p, p.home); }); }
      people.forEach(function (p, i) {
        var go = p.v * dt; p.walk = p.q.length > 0;
        while (go > 0 && p.q.length) { var t = p.q[0], d = Math.hypot(t[0] - p.a, t[1] - p.b); if (d <= go) { p.a = t[0]; p.b = t[1]; p.q.shift(); go -= d; } else { p.a += (t[0] - p.a) / d * go; p.b += (t[1] - p.b) / d * go; go = 0; } }
        p.there = ev && p.spot && venueAt(p.a, p.b) === ev.v;
        p.busy = p.there || i === 8 && !ev && s.t > 15.5 && s.t < 22;                 // streaming: at the event, or one person at home later on
        p.need = p.there ? 1.9 : p.busy ? 2.1 : .8; p.bub = s.lerp(p.bub || 0, p.busy && !p.there ? 1 : 0, dt * 6);
      });
      if ((plan -= dt) <= 0) { plan = .3; replan(); }
      ST.forEach(function (x) { if (!x.used) x.hold -= dt; x.lev = s.clamp(x.lev + (x.hold > 0 ? dt * 2.4 : -dt * 1.6), 0, 1); });
      people.forEach(function (p) {
        var far = .4; p.set.forEach(function (j) { far = Math.max(far, dist(p, ST[j])); }); p.R += (far + .14 - p.R) * dt * 5;
        for (var j = 0; j < ST.length; j++) p.link[j] += ((p.set.indexOf(j) >= 0 ? 1 : 0) - p.link[j]) * dt * 7;
      });
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, cx = s.w / 7.1, cy = Math.min((s.h - 42 - cx * .5) / 6, cx * .9), ox = s.w / 2, oy = (s.h - 18 + cx * .5) / 2, el = s.on.elastic;
      var G = { cx: cx, p: function (a, b, z) { return [ox + (a - b) * cx, oy + (a + b) * cy - (z || 0)]; } }, now = [s.w, s.h, s.dark, g.getTransform().a].join();
      if (key !== now) { key = now; city(s, G); }
      g.drawImage(bg, 0, 0, s.w, s.h);
      var ph = Math.max(9, cx * .24), q2 = Math.SQRT2;
      ST.forEach(function (x) { x.e = el ? s.ease(x.lev) : 1; x.p = G.p(x.a, x.b); x.top = x.p[1] - cx * s.lerp(.13, .5, x.e); });
      people.forEach(function (p) { p.p = G.p(p.a, p.b); p.y = p.p[1] - (p.walk ? Math.abs(Math.sin(clk * 9 + p.ph)) * ph * .12 : p.there ? Math.abs(Math.sin(clk * 4 + p.ph)) * ph * .22 : 0); });
      // light on the ground under the awake stations
      ST.forEach(function (x) { if (x.e > .02) { g.globalAlpha = .5 * x.e; g.drawImage(glow, x.p[0] - cx * .62, x.p[1] - cy * .62, cx * 1.24, cy * 1.24); } }); g.globalAlpha = 1;
      if (el) {
        // service zones: one merged outline around everybody's circle
        var z = zone.g, ring = function (p, d) { z.beginPath(); z.ellipse(p.p[0], p.p[1], p.R * q2 * cx + d, p.R * q2 * cy + d, 0, 0, 7); };
        z.globalCompositeOperation = 'source-over'; z.clearRect(0, 0, s.w, s.h); z.fillStyle = C.zone; people.forEach(function (p) { ring(p, .8); z.fill(); });
        z.globalCompositeOperation = 'destination-out'; z.globalAlpha = 1; people.forEach(function (p) { ring(p, -.8); z.fill(); }); z.globalCompositeOperation = 'source-over';
        z.beginPath(); people.forEach(function (p) { var a = p.R * q2 * cx; z.moveTo(p.p[0] + a, p.p[1]); z.ellipse(p.p[0], p.p[1], a, p.R * q2 * cy, 0, 0, 7); }); z.globalAlpha = .17; z.fill(); z.globalAlpha = 1;
        g.drawImage(zone, 0, 0, s.w, s.h);
        // the web between awake neighbors
        PAIRS.forEach(function (o) { var p = ST[o[0]], q = ST[o[1]], a = Math.min(p.e, q.e); if (a > .05) { g.globalAlpha = a * .6; s.line([[p.p[0], p.top], [q.p[0], q.top]], C.lamp, 1); } }); g.globalAlpha = 1;
      } else ST.forEach(function (x) { g.globalAlpha = .5; g.strokeStyle = C.lamp; g.lineWidth = 1; g.beginPath(); g.ellipse(x.p[0], x.p[1], .5 * q2 * cx, .5 * q2 * cy, 0, 0, 7); g.stroke(); g.globalAlpha = 1; });
      // links from stations to people
      people.forEach(function (p) {
        var to = [p.p[0], p.y - ph * .55], near = 0; if (!el) ST.forEach(function (x, j) { if (dist(p, x) < dist(p, ST[near])) near = j; });
        ST.forEach(function (x, j) { var a = el ? p.link[j] : j === near ? 1 : 0; if (a < .04) return; var l = [[x.p[0], x.top], to]; g.globalAlpha = a * .75; s.line(l, C.link, 1.1); g.globalAlpha = a; s.packets(l, '#ffffff', clk * 1.3 + j * .3, 22 * s.u + 8, Math.max(1.2, 1.7 * s.u)); });
        g.globalAlpha = 1;
      });
      // stations and people, back to front
      ST.concat(people).sort(function (p, q) { return p.p[1] - q.p[1]; }).forEach(function (o) {
        var x = o.p[0], y = o.p[1], w = cx * .035;
        g.fillStyle = C.shade; g.beginPath(); g.ellipse(x, y, o.need ? ph * .28 : w * 2, o.need ? ph * .13 : w, 0, 0, 7); g.fill();
        if (o.need) {
          s.box(x - ph * .2, o.y - ph * .62, ph * .4, ph * .62, ph * .18, o.c); s.dot(x, o.y - ph * .8, ph * .2, '#fff1e2');
          if (o.bub > .05 && !s.small) s.alpha(o.bub, function () { var r = ph * .32, by = o.y - ph * 1.42; s.dot(x, by, r, C.text); s.shape([[x - r * .32, by - r * .5], [x + r * .55, by], [x - r * .32, by + r * .5]], C.bg); });
          return;
        }
        var e = o.e, r = cx * s.lerp(.042, .06, e); s.line([[x, y], [x, o.top]], e > .5 ? C.pole : C.off, Math.max(1.2, cx * .03));
        if (el && e > .02 && e < .98 && o.hold > 0) { g.globalAlpha = 1 - e; g.strokeStyle = C.lamp; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, cx * .6 * e, cy * .6 * e, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
        if (e > .3) { g.globalAlpha = e; g.drawImage(glow, x - r * 3.6, o.top - r * 3.6, r * 7.2, r * 7.2); s.dot(x, o.top, r, '#fff3cf'); g.strokeStyle = C.lamp; g.lineWidth = 1.3; [1.9, 2.9].forEach(function (k) { g.beginPath(); g.arc(x, o.top, r * k, -.6, .6); g.moveTo(x - r * k * Math.cos(.6), o.top - r * k * Math.sin(.6)); g.arc(x, o.top, r * k, Math.PI + .6, Math.PI - .6, true); g.stroke(); }); g.globalAlpha = 1; }
        else { s.dot(x, o.top, r + .8, C.off); s.dot(x, o.top, r * .55, C.street); }
      });
      if (ev && el) { var t = G.p(VEN[ev.v][0] - .42, VEN[ev.v][1] - .42); s.text('event', t[0], t[1] - cx * .3, C.text, { align: 'center', halo: C.halo }); }
      // key
      var ky = s.h - 10; s.box(6, ky - 10, 118, 20, 10, C.panel); s.line([[17, ky + 5], [17, ky - 3]], C.pole, 1.6); s.dot(17, ky - 4, 2.8, C.lamp); s.text('awake', 24, ky + .5, C.text, { size: 10 });
      s.line([[71, ky + 5], [71, ky + 1]], C.off, 1.6); s.dot(71, ky, 2.6, C.off); s.text('asleep', 78, ky + .5, C.text, { size: 10 });
    },
    read: function (s) {
      var n = s.on.elastic ? ST.filter(function (x) { return x.hold > 0; }).length : ST.length;
      return { value: Math.round((n + SLEEP * (ST.length - n)) / ST.length * 100) + '% energy', note: n + ' of ' + ST.length + ' stations on', low: !s.on.elastic };
    }
  });
})();
