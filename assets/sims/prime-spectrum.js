// Prime Spectrum, Better Use: satellite TV links leave the crowded band below 10 GHz for Ku/Ka, which frees that band for
// phones. The price is rain fade; a rain forecast moves the link to a second, dry site before the rain arrives.
// Model: rain attenuation along each satellite path, A = sum of k R^a dL over the path below the cloud, with a Gaussian rain
// cell R(x). k and a are rounded, illustrative values: rain hardly touches 4 GHz and hurts 20 GHz. A link is lost when A is
// above its margin. Changing sites takes HAND seconds. Rain AI on: the change starts when the forecast (the cell moved on at
// its present speed for LEAD seconds) is above the limit. Off: it starts only once the signal is lost. One block below
// 10 GHz serves one phone. All of it is a function of time and the two switches. The satellite is drawn far too close.
(function () {
  var END = 25, DT = .05, MARGIN = 8, LEAD = 4, HAND = 2.4, PEAK = 52, SIZE = .09, KM = 5.5, N = 24;
  var BAND = { low: { k: .0001, a: 1.6 }, high: { k: .09, a: 1.06 } }, DISH = [.1, .9], REACH = [.264, -.264];   // dish, and how far its path runs sideways below the cloud (share of the width)
  var SLOTS = 6, TV = 4, PEOPLE = [.73, .605, .8, .37, .285, .205], plans = {}, drops;

  function cell(t) { return -.24 + .075 * (t - 4.2) + .02 * Math.sin(t * .9); }
  function ahead(t) { return cell(t) + (.075 + .018 * Math.cos(t * .9)) * LEAD; }
  function slice(x, i, f, b) { var q = (DISH[i] + REACH[i] * f - x) / SIZE; return b.k * Math.pow(PEAK * Math.exp(-q * q), b.a) * KM / N; }
  function fade(x, i, b) { for (var A = 0, n = 0; n < N; n++) A += slice(x, i, (n + .5) / N, b); return A; }   // dB on path i with the cell at x
  function plan(move, ai) {                                                     // which site carries the link, and the changes under way
    var key = move + '-' + ai; if (plans[key]) return plans[key];
    var b = move ? BAND.high : BAND.low, live = 0, since = -1, out = [];
    for (var t = 0; t < END + 1; t += DT) {
      if (since < 0 && (ai ? fade(ahead(t), live, b) : fade(cell(t), live, b)) > MARGIN) since = t;
      if (since >= 0 && t - since >= HAND) { live = 1 - live; since = -1; }
      out.push({ live: live, f: since < 0 ? 0 : (t - since) / HAND });
    }
    return plans[key] = out;
  }
  function state(s) {
    var p = plan(s.on.move, s.on.ai)[Math.round(s.t / DT)], b = s.on.move ? BAND.high : BAND.low, x = cell(s.t), A = [fade(x, 0, b), fade(x, 1, b)];
    return { live: p.live, f: p.f, x: x, A: A, b: b, lost: A[p.live] > MARGIN };
  }
  function moved(s, i) { return s.on.move ? s.ramp(s.t, 1 + i * .4, 2.1 + i * .4) : 0; }    // block i: 0 below 10 GHz, 1 in Ku/Ka
  function served(s) { for (var n = SLOTS - TV, i = 0; i < TV; i++) if (moved(s, i) > .6) n++; return n; }

  ProjectSim('prime-spectrum', {
    label: 'satellite TV links move from the crowded band below 10 gigahertz up to Ku and Ka bands, and phones in the city use the freed band. When a rain cell crosses, a forecast moves the link to a second, dry dish before the rain weakens it.',
    room: 7.0, duration: END, start: .4, still: 9.6,
    colors: {
      light: { bg: '#cfe3f1', sky2: '#f8eeda', far: '#b7cddc', near: '#93b0c4', win: '#e9f3f8', ground: '#b9c9a8', soil: '#d8dfc8', panel: '#fbf7ec', slot: '#ddd8c8', text: '#1d2b3a', dim: '#445566', halo: 'rgba(248,247,240,.85)', sat: '#a04400', mob: '#0b6a66', ink: '#fff', ai: '#5f35ad', rain: '#2f5f90', cloud: '#7f97af', cloud2: '#a5b8ca', dish: '#8a2638', metal: '#5f7184', man: '#4b5c70', off: '#7a8794', bad: '#b3261e', screen: '#16202c' },
      dark: { bg: '#0d1734', sky2: '#3a315c', far: '#222f5f', near: '#33447a', win: '#ffd88a', ground: '#23383c', soil: '#182a30', panel: '#0b1122', slot: '#232d4a', text: '#f0f3fb', dim: '#b3bfdb', halo: 'rgba(12,18,40,.8)', sat: '#ffbe4a', mob: '#5fe0cf', ink: '#10182c', ai: '#c9b0ff', rain: '#93c2f5', cloud: '#586a94', cloud2: '#7487b3', dish: '#e08a98', metal: '#9fb0cc', man: '#c3cde4', off: '#8190b0', bad: '#ff8a7a', screen: '#060a14' }
    },
    tag: 'tl',
    controls: [{ id: 'ai', text: 'Rain AI', title: 'Change sites before the rain arrives; when off, only after the signal is lost', color: 'ai' },
      { id: 'move', text: 'Migrate', title: 'Move the satellite links up to Ku/Ka; when off, they stay below 10 GHz', color: 'sat' }],
    init: function (s) {
      if (drops) return; var r = s.rand(11); drops = [];
      for (var i = 0; i < 90; i++) drops.push({ x: (r() + r() + r() + r() - 2) * .11, p: r(), v: 1.1 + r() * .5 });
    },
    draw: function (s) {
      var g = s.ctx, C = s.C, w = s.w, h = s.h, v = Math.min(w / 440, h / 285), t = s.t, q = state(s), n = served(s);
      var gy = h * .7, top = h * .8, cb = h * .3, sx = w / 2, sy = h * .11, dy = gy - 22 * v, m = 0, i;
      for (i = 0; i < TV; i++) m += moved(s, i) / TV;
      // sky, skyline and ground
      var sky = g.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, C.bg); sky.addColorStop(1, C.sky2); g.fillStyle = sky; g.fillRect(0, 0, w, gy);
      [[.0, 40, .07], [.15, 62, .08], [.24, 46, .07], [.33, 78, .075], [.62, 70, .08], [.71, 50, .07], [.79, 66, .07], [.94, 44, .08]].forEach(function (b) { s.box(b[0] * w, gy - b[1] * v, b[2] * w, b[1] * v, [3, 3, 0, 0], C.far); });
      s.box(0, gy, w, top - gy, 0, C.soil); s.box(0, gy, w, 3.5 * v, 0, C.ground);

      // where the forecast puts the rain: the shaded strip here, its cloud further down
      var ax = ahead(t), rr = SIZE * 1.55 * w, cy = cb - .12 * rr, ghost = s.on.ai && s.on.move ? s.ramp(ax, -.12, .04) * s.ramp(-ax, -1.14, -1) : 0, X = ax * w, sh = g.createLinearGradient(0, cb, 0, gy);
      sh.addColorStop(0, C.ai); sh.addColorStop(1, 'transparent');
      if (ghost) s.alpha(ghost * .34, function () { s.shape([[X - rr * .8, cy + rr * .2], [X + rr * .8, cy + rr * .2], [X + rr * .72, gy], [X - rr * .88, gy]], sh); });

      // satellite beams: the wave gets shorter in Ku/Ka, and rain eats it on the way down
      function beam(i, reach, a) {
        var x0 = DISH[i] * w, L = Math.hypot(sx - x0, sy - dy), wave = s.lerp(26, 11, m) * v, nx = (sy - dy) / L, ny = (x0 - sx) / L, k = Math.ceil(L / 2), cum = 0, f0 = (dy - cb) / (dy - sy), pts = [];
        for (var j = 0; j <= k * reach; j++) {
          var f = j / k, up = (1 - f) / f0, d = f * L;                          // up: 1 at the cloud, 0 at the dish
          if (up < 1) cum += slice(q.x, i, up, q.b) * N / k / f0;
          var amp = s.clamp(1 - cum / MARGIN * .85, 0, 1), y = Math.sin((d / wave - t * 2.2) * 6.2832) * 4.2 * v * amp * Math.min(1, d / 14, (L - d) / 14);
          pts.push([s.lerp(sx, x0, f) + nx * y, s.lerp(sy, dy, f) + ny * y]);
          if (pts.length > 8 || j + 1 > k * reach) { s.alpha(a * amp, function () { s.line(pts, C.sat, 2.4 * Math.max(v, .8)); }); pts = [pts[pts.length - 1]]; }
        }
      }
      DISH.forEach(function (d, i) { s.alpha(.45, function () { s.line([[sx, sy], [d * w, dy]], C.sat, 1, [2, 5]); }); });
      beam(q.live, 1, 1); if (q.f) beam(1 - q.live, s.ease(q.f), .75);

      // TV building in the middle, with its big screen, fed by fiber from both dishes
      var bw = 78 * v, bh = 74 * v, bx = sx - bw / 2, by = gy - bh; s.box(bx, by, bw, bh, [5, 5, 0, 0], C.near);
      for (i = 0; i < 8; i++) s.box(bx + (9 + i % 4 * 17) * v, gy - (i < 4 ? 26 : 13) * v, 9 * v, 7 * v, 1.5, C.win);
      var fy = gy + 4 * v; DISH.forEach(function (d, i) {
        var on = i === q.live && !q.lost, p = [[d * w, gy], [d * w, fy], [sx, fy], [sx, gy]]; s.line(p, on ? C.sat : C.off, on ? 2 : 1.2);
        if (on) s.packets(p, C.sat, t * 1.6, 22 * v, 2.8 * Math.max(v, .8));
      });
      var tw = 66 * v, th = 37 * v, tx = sx - tw / 2, ty = by + 5 * v; s.box(tx, ty, tw, th, 4 * v, C.screen);
      g.save(); g.beginPath(); g.roundRect(tx + 2 * v, ty + 2 * v, tw - 4 * v, th - 4 * v, 3 * v); g.clip();
      if (!q.lost) {
        s.box(tx, ty, tw, th, 0, '#f6b36b'); s.dot(sx + Math.sin(t * .5) * 18 * v, ty + 15 * v, 7 * v, '#fff1c4');
        s.shape([[tx, ty + th], [tx, ty + 25 * v], [tx + 18 * v, ty + 15 * v], [tx + 37 * v, ty + 29 * v], [tx + 50 * v, ty + 21 * v], [tx + tw, ty + 30 * v], [tx + tw, ty + th]], '#8a3f5d');
      } else if (tw > 58) s.text('no signal', sx, ty + th / 2, '#fff', { align: 'center', size: 10.5 });
      else { var e = 6 * v; s.line([[sx - e, ty + th / 2 - e], [sx + e, ty + th / 2 + e]], '#fff', 2); s.line([[sx + e, ty + th / 2 - e], [sx - e, ty + th / 2 + e]], '#fff', 2); }
      g.restore();

      // cell tower: more blocks below 10 GHz, more rings
      var cx = w * .667, ct = gy - 62 * v; s.line([[cx - 7 * v, gy], [cx, ct], [cx + 7 * v, gy]], C.metal, 2 * v); s.line([[cx - 5 * v, gy - 18 * v], [cx + 3.4 * v, gy - 32 * v], [cx - 2 * v, gy - 44 * v]], C.metal, 1.2 * v); s.dot(cx, ct, 3.2 * v, C.mob);
      for (i = 0; i < n; i++) { var r = ((t * .35 + i / n) % 1); s.alpha((1 - r) * .75, function () { g.strokeStyle = C.mob; g.lineWidth = 1.8 * v; g.beginPath(); g.arc(cx, ct, (6 + r * 44) * v, -2.6, -.54); g.stroke(); }); }

      // people with phones: served ones have signal arcs, the others wait
      PEOPLE.forEach(function (p, i) {
        var x = p * w, ok = i < n, y = gy + 1; s.box(x - 4.5 * v, y - 15 * v, 9 * v, 15 * v, [4.5 * v, 4.5 * v, 1, 1], C.man); s.dot(x, y - 19.5 * v, 4 * v, C.man);
        s.box(x + 4 * v, y - 14 * v, 5 * v, 8 * v, 1.2, ok ? C.mob : C.off);
        if (ok) for (var k = 0; k < 2; k++) { g.strokeStyle = C.mob; g.lineWidth = 1.7 * v; g.beginPath(); g.arc(x + 6.5 * v, y - 16 * v, (5 + k * 4) * v, -1.9, -.1); g.stroke(); }
        else for (k = 0; k < 3; k++) s.dot(x + (3 + k * 4.5) * v, y - 22 * v, 1.4 * v, C.off);
      });

      // dishes, turned to the satellite
      DISH.forEach(function (d, i) {
        var x = d * w, on = i === q.live, c = on && q.lost ? C.off : C.dish; s.shape([[x - 8 * v, gy], [x - 2 * v, dy + 6 * v], [x + 2 * v, dy + 6 * v], [x + 8 * v, gy]], C.metal);
        g.save(); g.translate(x, dy + 3 * v); g.rotate(Math.atan2(sx - x, dy - sy)); g.fillStyle = c; g.beginPath(); g.ellipse(0, -3 * v, 17 * v, 13 * v, 0, 0, 3.1416); g.fill(); s.alpha(.35, function () { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, -3 * v, 17 * v, 4 * v, 0, 0, 6.2832); g.fill(); });
        s.line([[-11 * v, -2 * v], [0, -14 * v], [11 * v, -2 * v]], C.metal, 1.2 * v); s.dot(0, -14 * v, 2.6 * v, c); g.restore();
      });

      // rain: the cell now, and where the forecast puts it
      function cloud(x, y, r) { g.beginPath(); g.moveTo(x - r, y + .2 * r); g.bezierCurveTo(x - 1.3 * r, y - .1 * r, x - .95 * r, y - .45 * r, x - .6 * r, y - .34 * r); g.bezierCurveTo(x - .5 * r, y - .85 * r, x + .15 * r, y - .92 * r, x + .3 * r, y - .48 * r); g.bezierCurveTo(x + .65 * r, y - .72 * r, x + 1.05 * r, y - .4 * r, x + .9 * r, y - .1 * r); g.bezierCurveTo(x + 1.22 * r, y, x + 1.15 * r, y + .2 * r, x + .95 * r, y + .2 * r); g.closePath(); }
      var rx = q.x * w;
      if (ghost) s.alpha(ghost, function () {
        s.alpha(.2, function () { g.fillStyle = C.ai; cloud(X, cy, rr); g.fill(); });
        g.strokeStyle = C.ai; g.lineWidth = 1.5; g.setLineDash([5, 4]); cloud(X, cy, rr); g.stroke(); g.setLineDash([]);
        s.alpha(s.ramp(ax, .08, .14) * s.ramp(-ax, -.92, -.86), function () { s.text('forecast', X, cy - rr * .14, C.ai, { align: 'center', halo: C.halo }); });
      });
      g.strokeStyle = C.rain; g.lineWidth = 1.4 * Math.max(v, .75); g.lineCap = 'round'; g.globalAlpha = .75; g.beginPath();
      drops.forEach(function (d) { var f = (d.p + t * d.v) % 1, y = s.lerp(cb, gy - 8 * v, f), x = rx + d.x * w - f * 6 * v; g.moveTo(x, y); g.lineTo(x - 1.4 * v, y + 8 * v); }); g.stroke(); g.globalAlpha = 1;
      var cg = g.createLinearGradient(0, cy - rr * .8, 0, cb); cg.addColorStop(0, C.cloud2); cg.addColorStop(1, C.cloud); g.fillStyle = cg; cloud(rx, cy, rr); g.fill();

      // satellite
      [-1, 1].forEach(function (k) { s.box(sx + (k < 0 ? -31 : 11) * v, sy - 6 * v, 20 * v, 12 * v, 1.5, '#3f67a8'); s.line([[sx + k * 21 * v, sy - 6 * v], [sx + k * 21 * v, sy + 6 * v]], '#a9c4ee', 1); s.line([[sx + k * 7 * v, sy], [sx + k * 11 * v, sy]], C.metal, 2 * v); });
      s.box(sx - 8 * v, sy - 9 * v, 16 * v, 17 * v, 3 * v, '#d9a441'); s.dot(sx, sy + 9 * v, 3.4 * v, C.metal);

      // state of each dish, and its rain fade
      function at(str, i, y, c, pill) { g.font = '600 ' + (s.small ? 10 : 11) + 'px "Noto Sans", system-ui, sans-serif'; var hw = g.measureText(str).width / 2, x = s.clamp(DISH[i] * w, hw + 11, w - hw - 11); if (pill) s.box(x - hw - 6, y - 8.5, hw * 2 + 12, 17, 8.5, C.panel); s.text(str, x, y, c, { align: 'center', halo: pill ? null : C.halo }); }
      DISH.forEach(function (d, i) {
        var on = i === q.live; at(on ? (q.lost ? 'lost' : 'live') : q.f ? 'linking' : 'standby', i, s.lerp(gy + 7 * v, top, .5), on ? (q.lost ? C.bad : C.sat) : C.dim);
        if (q.A[i] > 1) s.alpha(s.ramp(q.A[i], 1, 2), function () { at('rain −' + Math.round(q.A[i]) + ' dB', i, dy - 29 * v, q.A[i] > MARGIN ? C.bad : C.text, true); });
      });

      // the spectrum: satellite blocks move up, phones fill the gaps
      s.box(0, top, w, h - top, 0, C.panel);
      var pw = w - 20, lo = pw * .57, bl = lo / SLOTS, hi = 10 + pw * .63, bu = pw * .37 / TV, ph = (h - top) * .46, py = top + (h - top) * .14, ly = (py + ph + h) / 2;
      function block(x, y, ww, c, tv) {
        s.box(x + 1.5, y, ww - 3, ph, 4, c); var mx = x + ww / 2, my = y + ph / 2;
        if (tv) s.text('TV', mx, my + .5, C.ink, { align: 'center', size: 10, weight: 700 }); else { s.box(mx - 3.2, my - 5.5, 6.4, 11, 1.6, C.ink); s.box(mx - 2, my - 4, 4, 6, .5, c); }
      }
      for (i = 0; i < SLOTS + TV; i++) s.box(i < SLOTS ? 11.5 + i * bl : hi + (i - SLOTS) * bu + 1.5, py, (i < SLOTS ? bl : bu) - 3, ph, 4, C.slot);
      for (i = 0; i < SLOTS - TV; i++) block(10 + i * bl, py, bl, C.mob);
      for (i = 0; i < TV; i++) { var k = SLOTS - 1 - i, f = s.ramp(moved(s, i), .5, 1); if (f) s.alpha(f, function () { block(10 + k * bl, py + (1 - f) * 8, bl, C.mob); }); }
      for (i = 0; i < TV; i++) { f = moved(s, i); block(s.lerp(10 + (SLOTS - 1 - i) * bl, hi + (TV - 1 - i) * bu, f), py - Math.sin(f * 3.1416) * ph * .6, s.lerp(bl, bu, f), C.sat, true); }
      s.text('below 10 GHz', 12, ly, C.text); s.text('Ku / Ka', hi + 2, ly, C.text);
    },
    read: function (s) { var q = state(s); return { value: q.lost ? 'Signal lost' : 'TV on air', note: served(s) + ' of ' + SLOTS + ' phones served', low: q.lost }; }
  });
})();
