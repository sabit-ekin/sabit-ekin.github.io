// Small FORMULA3 simulation on the Research page (figure.pfig[data-sim="formula3"]): a room seen from above in which
// people walk through a 15 GHz (FR3) link. Visitors switch the RIS tiles and the reflector array on and off and see
// the link find another way around a blocked path. The room, the two-minute scenario and the link model are those of
// the indoor scene on https://vines-formula3.github.io/ (assets/js/pwe-model.js, seed 210), so the figures agree; it is
// an illustrative model, not a measurement. Colors are the --sim-* tokens (site.css). It loops while on screen,
// and starts paused under prefers-reduced-motion. Without this script the card keeps its still image.
(function () {
  var fig = document.querySelector('.pfig[data-sim="formula3"]');
  if (!fig || !window.ResizeObserver || !('IntersectionObserver' in window)) return;

  // ---- Link model (FR3 values and geometry as in pwe-model.js; meters, seconds, dB) ----
  var W = 10, H = 7.4, WALL = .16, DOOR = { y0: 1.55, y1: 2.65 }, AP = { x: .85, y: 6.55 }, PERSON_R = .34;
  var BW = .6, S1M = 44, BLOCK = 16, NLOS = -22, RIS = -6, MRA = -7, SE_MAX = 7.5, ETA = .75, TARGET = 2;
  var TURN = 35 * Math.PI / 180, NT = 18, NM = 7, SEED = 210, DT = .05, N = 2400;   // 2400 steps = 2 minutes
  function hyp(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function lin(db) { return Math.pow(10, db / 10); }
  function segDist(a, b, p) {
    var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
  }
  function makeWorld() {
    var s = SEED;
    function rand() { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    function r(a, b) { return a + rand() * (b - a); }
    function target(p) { p.tx = r(1.2, 8.8); p.ty = r(1.3, 6.5); }
    function person(x, y, entering) {
      var p = { x: x, y: y, tx: x, ty: y, speed: r(.45, .7), pause: 0, state: entering ? 'entering' : 'in', a: 0, w: 0 };
      if (entering) { p.tx = 1.4; p.ty = (DOOR.y0 + DOOR.y1) / 2; } else target(p);
      return p;
    }
    function userAt(t) { return { x: 5 + 3.1 * Math.sin(t * .21) + .6 * Math.sin(t * .57), y: 4.25 + 1.75 * Math.sin(t * .29 + 1.2) + .35 * Math.cos(t * .71) }; }
    var w = { t: 0, tiles: [], panels: [], user: userAt(0), best: [] }, i;
    for (i = 0; i < NT; i++) w.tiles.push({ x: 1.25 + i * 7.5 / (NT - 1), y: WALL + .1 });
    [[2.7, 4.2], [5.2, 6.7]].forEach(function (e) {
      var pn = { x: W - WALL - .08, y: (e[0] + e[1]) / 2, y0: e[0], y1: e[1], tiles: [] };
      for (var i = 0; i < NM; i++) pn.tiles.push({ x: pn.x, y: e[0] + (e[1] - e[0]) * (i + .5) / NM, ang: 0 });
      w.panels.push(pn);
    });
    var people = w.people = [person(3.2, 2.2), person(6.4, 4.8), person(8.2, 2.6)], timer = r(6, 10);
    function hits(a, b) { return people.filter(function (p) { return segDist(a, b, p) < PERSON_R; }); }
    w.step = function () {
      w.t += DT; timer -= DT;
      if (timer <= 0) {
        timer = r(7, 12);
        var inside = people.filter(function (p) { return p.state !== 'leaving'; });
        if (inside.length <= 1 ? true : inside.length >= 4 ? false : rand() < .5) people.push(person(-.3, (DOOR.y0 + DOOR.y1) / 2, true));
        else { var q = inside[Math.floor(rand() * inside.length)]; q.state = 'leaving'; q.tx = -.4; q.ty = (DOOR.y0 + DOOR.y1) / 2; q.pause = 0; }
      }
      for (var k = people.length - 1; k >= 0; k--) {
        var p = people[k];
        if (p.pause > 0) { p.pause -= DT; continue; }
        var dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), mv = p.speed * DT;
        p.w += mv;
        if (d <= mv) {
          p.x = p.tx; p.y = p.ty;
          if (p.state === 'leaving') { people.splice(k, 1); continue; }
          if (p.state === 'entering') p.state = 'in';
          p.pause = r(.4, 2.2); target(p);
        } else { p.x += dx / d * mv; p.y += dy / d * mv; }
      }
      var u = w.user = userAt(w.t), ahead = userAt(w.t + 1.1), cand = [];
      w.tiles.forEach(function (tl, i) {
        tl.blocked = hits(AP, tl).length > 0 || hits(tl, u).length > 0;
        tl.d = hyp(AP, tl) + hyp(tl, u);
        if (!tl.blocked) cand.push({ i: i, d: hyp(AP, tl) + hyp(tl, ahead) });   // beams are steered ahead of the user
      });
      w.best = cand.sort(function (a, b) { return a.d - b.d; }).slice(0, 3).map(function (c) { return c.i; });
      w.panels.forEach(function (pn) {
        pn.d = hyp(AP, pn) + hyp(pn, u); pn.live = 0;
        pn.tiles.forEach(function (t) {   // law of reflection: each tile faces halfway between the access point and the user
          var la = hyp(AP, t), lb = hyp(u, t), mx = (AP.x - t.x) / la + (u.x - t.x) / lb, my = (AP.y - t.y) / la + (u.y - t.y) / lb;
          var ideal = Math.atan2(-my, -mx);
          t.ang = Math.max(-TURN, Math.min(TURN, ideal));
          t.on = Math.abs(ideal) <= TURN && !hits(AP, t).length && !hits(t, u).length;
          if (t.on) pn.live++;
        });
      });
      w.los = hits(AP, u);
    };
    w.link = function (ris, mra) {   // received power by route, and the data rate in Gbps
      var base = S1M - 20 * Math.log10(Math.max(1, hyp(AP, w.user))), o = { los: lin(base - w.los.length * BLOCK), ris: 0, mra: 0 };
      if (ris) {
        var ds = w.tiles.filter(function (t) { return !t.blocked; }).map(function (t) { return t.d; }).sort(function (a, b) { return a - b; });
        if (ds.length) o.ris = lin(S1M - 20 * Math.log10(ds[0]) + RIS + 10 * Math.log10(Math.min(3, ds.length)));
      }
      w.panels.forEach(function (pn) { pn.p = mra && pn.live ? lin(S1M - 20 * Math.log10(pn.d) + MRA + 20 * Math.log10(pn.live / NM)) : 0; o.mra += pn.p; });
      o.all = o.los + lin(base + NLOS) + o.ris + o.mra;
      o.rate = BW * Math.min(SE_MAX, ETA * Math.log2(1 + o.all));
      return o;
    };
    return w;
  }

  // The whole scenario for the four settings, for the strip and the "below 2 Gbps" figure
  var on = { ris: true, mra: true }, runs = {};
  function key() { return (on.ris ? 'r' : '') + (on.mra ? 'm' : ''); }
  (function () {
    var w = makeWorld(), keys = ['', 'r', 'm', 'rm'];
    keys.forEach(function (c) { runs[c] = { rate: new Float32Array(N), below: 0 }; });
    for (var i = 0; i < N; i++) {
      w.step();
      keys.forEach(function (c) { var v = w.link(c.indexOf('r') >= 0, c.indexOf('m') >= 0).rate; runs[c].rate[i] = v; if (v < TARGET) runs[c].below += DT; });
    }
  })();

  // ---- Page elements ----
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches, playing = !still, visible = false;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  var cv = el('canvas'), ctx = cv.getContext('2d'), bar = el('div', 'simbar');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Simulation, seen from above: people walk through a room and block the 15 GHz link between an access point and a user. Smart-surface (RIS) tiles on one wall and a reflector array on another send the signal around them.');
  var play = el('button', 'sim-play'), read = el('p', 'sim-read', '<b></b><span></span>');
  play.type = 'button';
  function toggle(id, text, title) {
    var b = el('button', 'sim-tog ' + id, '<i aria-hidden="true"></i>' + text);
    b.type = 'button'; b.title = title; b.setAttribute('aria-pressed', on[id]);
    b.addEventListener('click', function () { on[id] = !on[id]; b.setAttribute('aria-pressed', on[id]); summary(); draw(); });
    return b;
  }
  bar.append(play, toggle('ris', 'RIS', 'Smart-surface (RIS) tiles on the top wall'), toggle('mra', 'Reflectors', 'Metallic reflector array on the right wall'), read);
  fig.append(cv, bar); fig.classList.add('sim');
  function setPlay(p) {
    playing = p; play.setAttribute('aria-label', p ? 'Pause the simulation' : 'Play the simulation');
    play.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (p ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' : '<path d="M8 5v14l11-7z"/>') + '</svg>';
    kick();
  }
  play.addEventListener('click', function () { setPlay(!playing); });
  function summary() { var s = runs[key()].below; read.lastChild.innerHTML = 'below 2 Gbps: ' + (s >= 10 ? s.toFixed(0) : s.toFixed(1)) + ' s<i> of 2 min</i>'; }

  // ---- Drawing ----
  var C = {}, cw, ch, roomH, sc, ox, oy, strip, world = makeWorld(), k = 0, phase = 0, shown = 0, glow = { los: 1, ris: 0, mra: 0 };
  function colors() {
    var cs = getComputedStyle(fig);
    ['out', 'floor', 'grid', 'wall', 'edge', 'desk', 'text', 'dim', 'halo', 'los', 'ris', 'mra', 'bad', 'hair', 'body', 'user', 'ap', 'off', 'shade'].forEach(function (n) { C[n] = cs.getPropertyValue('--sim-' + n).trim(); });
  }
  function X(x) { return ox + x * sc; } function Y(y) { return oy + y * sc; }
  function layout() {
    var d = animLoop.dpr();
    cw = fig.clientWidth; ch = fig.clientHeight - bar.offsetHeight;
    cv.style.height = ch + 'px'; cv.width = Math.round(cw * d); cv.height = Math.round(ch * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    strip = 24; roomH = ch - strip - 24; sc = Math.min(roomH / H, (cw - 24) / W); ox = (cw - sc * W) / 2; oy = 9;
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function path(pts, color, width, alpha, dash) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = ctx.lineCap = 'round'; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); pts.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.y)); }); ctx.stroke(); ctx.restore();
  }
  function cone(a, b0, b1, color, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(X(a.x), Y(a.y)); ctx.lineTo(X(b0.x), Y(b0.y)); ctx.lineTo(X(b1.x), Y(b1.y)); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function label(text, x, y, align, color) {
    ctx.font = '600 ' + (sc < 30 ? 10 : 11) + 'px "Noto Sans", system-ui, sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = C.halo; ctx.lineWidth = 3.5; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function packets(pts, color) {
    var seg = pts.slice(1).map(function (p, i) { return hyp(pts[i], p); }), L = seg.reduce(function (a, b) { return a + b; }, 0);
    for (var d = phase * 1.3; d < L; d += 1.3) {
      var r = d, i = 0; while (r > seg[i]) r -= seg[i++];
      var f = r / seg[i]; ctx.beginPath(); ctx.arc(X(pts[i].x + (pts[i + 1].x - pts[i].x) * f), Y(pts[i].y + (pts[i + 1].y - pts[i].y) * f), 3.2, 0, 6.283);
      ctx.fillStyle = C.halo; ctx.fill(); ctx.beginPath(); ctx.arc(X(pts[i].x + (pts[i + 1].x - pts[i].x) * f), Y(pts[i].y + (pts[i + 1].y - pts[i].y) * f), 2.2, 0, 6.283); ctx.fillStyle = color; ctx.fill();
    }
  }
  function figure(p, a, coat, step) {   // a person from above: feet, shoulders, head
    ctx.save(); ctx.translate(X(p.x), Y(p.y));
    ctx.fillStyle = C.shade; ctx.beginPath(); ctx.ellipse(sc * .06, sc * .1, sc * .31, sc * .3, 0, 0, 6.283); ctx.fill();
    ctx.rotate(a); ctx.fillStyle = C.hair;
    [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.ellipse(sc * .16 * s * step, sc * .12 * s, sc * .12, sc * .065, 0, 0, 6.283); ctx.fill(); });
    ctx.fillStyle = coat; ctx.beginPath(); ctx.ellipse(0, 0, sc * .17, sc * .33, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(sc * .02, 0, sc * .145, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.arc(-sc * .02, -sc * .04, sc * .07, 0, 6.283); ctx.fill();
    ctx.restore();
  }
  // what never moves (the room, and the strip with the whole run), drawn once per size, theme and setting
  var base = document.createElement('canvas'), baseKey = '';
  function backdrop() {
    var id = [cv.width, cv.height, C.out, C.floor, key()].join(), real = ctx, i; if (id === baseKey) return base;
    baseKey = id; base.width = cv.width; base.height = cv.height; ctx = base.getContext('2d'); ctx.setTransform(cv.width / cw, 0, 0, cv.height / ch, 0, 0);
    ctx.clearRect(0, 0, cw, ch); ctx.fillStyle = C.out; ctx.fillRect(0, 0, cw, ch);
    // room
    ctx.save(); ctx.shadowColor = C.shade; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; ctx.fillStyle = C.wall; rr(X(-.12), Y(-.12), sc * (W + .24), sc * (H + .24), 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = C.floor; rr(X(WALL), Y(WALL), sc * (W - 2 * WALL), sc * (H - 2 * WALL), 3); ctx.fill();
    ctx.fillRect(X(-.14), Y(DOOR.y0), sc * .4, sc * (DOOR.y1 - DOOR.y0));
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (i = 1; i < W; i++) { ctx.moveTo(X(i), Y(WALL)); ctx.lineTo(X(i), Y(H - WALL)); } for (i = 1; i < H; i++) { ctx.moveTo(X(WALL), Y(i)); ctx.lineTo(X(W - WALL), Y(i)); } ctx.stroke();
    [[4.35, .75, 1.55, .72], [6.35, .75, 1.25, .6], [.4, 3.9, .7, 1.5], [8.45, 3.9, .6, 1.2]].forEach(function (d) {   // furniture, for the picture only
      ctx.fillStyle = C.shade; rr(X(d[0] + .05), Y(d[1] + .09), sc * d[2], sc * d[3], sc * .1); ctx.fill();
      ctx.fillStyle = C.desk; rr(X(d[0]), Y(d[1]), sc * d[2], sc * d[3], sc * .1); ctx.fill();
    });
    var run = runs[key()].rate, x0 = ox, x1 = ox + sc * W, yb = ch - 7, yt = yb - strip + 6, n = Math.round(x1 - x0), y = function (v) { return yb - (yb - yt) * Math.min(v, 5) / 5; };
    ctx.save(); ctx.globalAlpha = .55; ctx.fillStyle = C.floor; rr(x0 - 4, yt - 4, n + 8, yb - yt + 8, 4); ctx.fill(); ctx.restore();
    ctx.fillStyle = C.bad; for (i = 0; i < N; i++) if (run[i] < TARGET) ctx.fillRect(x0 + i / N * n, yt - 1, n / N + .7, yb - yt + 2);
    ctx.globalAlpha = .35; ctx.strokeStyle = C.text; ctx.lineWidth = 1.2; ctx.beginPath(); for (i = 0; i < N; i += 6) ctx[i ? 'lineTo' : 'moveTo'](x0 + i / N * n, y(run[i])); ctx.stroke();
    ctx = real; return base;
  }
  function draw() {
    var u = world.user, e = world.link(on.ris, on.mra), i, met = e.rate >= TARGET;
    ctx.clearRect(0, 0, cw, ch); ctx.drawImage(backdrop(), 0, 0, cw, ch);

    // routes: direct (faded behind whoever stands in it), over the tiles, over the reflectors
    var ang = Math.atan2(u.y - AP.y, u.x - AP.x), len = hyp(AP, u), first = null;
    world.los.forEach(function (p) { var f = ((p.x - AP.x) * (u.x - AP.x) + (p.y - AP.y) * (u.y - AP.y)) / (len * len); if (!first || f < first.f) first = { f: f, p: p }; });
    var end = first ? Math.max(.06, first.f) : 1, hit = { x: AP.x + (u.x - AP.x) * end, y: AP.y + (u.y - AP.y) * end };
    var half = .13, R = len * end;
    cone(AP, { x: AP.x + R * Math.cos(ang - half), y: AP.y + R * Math.sin(ang - half) }, { x: AP.x + R * Math.cos(ang + half), y: AP.y + R * Math.sin(ang + half) }, C.los, .16);
    path([AP, hit], C.los, 2.2, .95); if (first) path([hit, u], C.bad, 1.6, .75, [4, 5]);
    var routes = [{ p: first ? 0 : e.los, pts: [AP, u], c: C.los }];
    if (on.ris) world.best.forEach(function (idx, n) {
      var t = world.tiles[idx], pts = [AP, { x: t.x, y: t.y + .12 }, u];
      path(pts, C.ris, n ? 1.1 : 2.2, (n ? .12 : .3) + (n ? .3 : .6) * glow.ris); if (!n) routes.push({ p: e.ris, pts: pts, c: C.ris });
    });
    var top = null;
    if (on.mra) world.panels.forEach(function (pn) {
      var live = pn.tiles.filter(function (t) { return t.on; }); if (!live.length) return;
      cone(AP, live[0], live[live.length - 1], C.mra, .05 + .06 * glow.mra); cone(u, live[0], live[live.length - 1], C.mra, .08 + .16 * glow.mra);
      live.forEach(function (t) { path([t, u], C.mra, 1, .18 + .4 * glow.mra); });
      if (!top || pn.p > top.p) top = { p: pn.p, pts: [AP, pn, u], c: C.mra };
    });
    if (top) { routes.push({ p: e.mra, pts: top.pts, c: C.mra }); path(top.pts.slice(0, 2), C.mra, 1.4, .2 + .6 * glow.mra); }
    routes.sort(function (a, b) { return b.p - a.p; });
    if (routes[0].p > e.all * .05 && e.rate > .5) packets(routes[0].pts, routes[0].c);

    // tiles, reflectors, access point
    world.tiles.forEach(function (t, i) {
      var w = sc * 7.5 / 17 * .78, h = Math.max(5, sc * .2), hot = on.ris && world.best.indexOf(i) >= 0;
      ctx.save(); ctx.globalAlpha = on.ris ? (hot ? 1 : t.blocked ? .18 : .45) : 1; ctx.fillStyle = on.ris ? C.ris : C.off;
      if (hot) { ctx.globalAlpha = .22; rr(X(t.x) - w / 2 - 3, Y(t.y) - h / 2 - 3, w + 6, h + 6, 4); ctx.fill(); ctx.globalAlpha = 1; }
      rr(X(t.x) - w / 2, Y(t.y) - h / 2, w, h, 1.5); ctx.fill(); ctx.restore();
    });
    world.panels.forEach(function (pn) {
      path([{ x: W - WALL, y: pn.y0 }, { x: W - WALL, y: pn.y1 }], C.edge, 2, .5);
      pn.tiles.forEach(function (t) {
        var a = on.mra ? t.ang : 0, hl = .105, dx = Math.sin(a) * hl, dy = -Math.cos(a) * hl;
        path([{ x: t.x - dx, y: t.y - dy }, { x: t.x + dx, y: t.y + dy }], on.mra && t.on ? C.mra : C.off, Math.max(3, sc * .1), on.mra ? (t.on ? 1 : .6) : 1);
      });
    });
    ctx.fillStyle = C.shade; rr(X(AP.x - .2) + 1.5, Y(AP.y - .2) + 2.5, sc * .42, sc * .42, 3); ctx.fill(); ctx.fillStyle = C.ap; rr(X(AP.x - .21), Y(AP.y - .21), sc * .42, sc * .42, 3); ctx.fill();
    ctx.fillStyle = C.los; ctx.beginPath(); ctx.arc(X(AP.x), Y(AP.y), sc * .09, 0, 6.283); ctx.fill();

    // people, the user, labels
    world.people.forEach(function (p) {
      var a = Math.atan2(p.ty - p.y, p.tx - p.x), d = Math.atan2(Math.sin(a - p.a), Math.cos(a - p.a)); p.a += d * (p.turn ? .12 : 1); p.turn = 1;
      figure(p, p.a, C.body, p.pause > 0 ? .25 : Math.sin(p.w * 7));
    });
    var pulse = (Math.sin(world.t * 3) + 1) / 2;
    ctx.save(); ctx.globalAlpha = .32 - .16 * pulse; ctx.fillStyle = met ? C.ris : C.bad; ctx.beginPath(); ctx.arc(X(u.x), Y(u.y), sc * (.42 + .14 * pulse), 0, 6.283); ctx.fill(); ctx.restore();
    figure(u, ang + Math.PI, C.user, .25);
    label('user', X(u.x), Y(u.y) + sc * .62, 'center', C.text);
    label(sc < 30 ? 'AP' : 'access point', X(AP.x + .4), Y(AP.y + .18), 'left', C.text);
    label(on.ris ? 'RIS tiles' : 'RIS tiles off', X(1.05), Y(.66), 'left', on.ris ? C.ris : C.dim);
    label(on.mra ? 'reflector array' : 'reflector array off', X(W - .42), Y(2.42), 'right', on.mra ? C.mra : C.dim);
    label((sc < 27 ? '' : '15 GHz · ') + 'illustrative model', X(W - .42), Y(H - .42), 'right', C.dim);
    if (first) label('blocked', X(first.p.x), Y(first.p.y) - sc * .62, 'center', C.bad);

    // strip: throughput over the two minutes, with the time below 2 Gbps marked
    var run = runs[key()].rate, x0 = ox, x1 = ox + sc * W, yb = ch - 7, yt = yb - strip + 6, n = Math.round(x1 - x0), y = function (v) { return yb - (yb - yt) * Math.min(v, 5) / 5; };
    [[0, k, 1]].forEach(function (p) {
      ctx.save(); ctx.globalAlpha = p[2]; ctx.strokeStyle = C.text; ctx.lineWidth = 1.2; ctx.beginPath();
      for (i = p[0]; i < p[1]; i += 6) ctx[i ? 'lineTo' : 'moveTo'](x0 + i / N * n, y(run[i])); ctx.stroke(); ctx.restore();
    });
    ctx.save(); ctx.strokeStyle = C.dim; ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y(TARGET)); ctx.lineTo(x1, y(TARGET)); ctx.stroke(); ctx.restore();
    ctx.fillStyle = C.text; ctx.beginPath(); ctx.arc(x0 + k / N * n, y(e.rate), 3, 0, 6.283); ctx.fill();
    if (ox > 50) {
      ctx.font = '600 10px "Noto Sans", system-ui, sans-serif';
      ctx.textAlign = 'right'; ctx.fillText('2 Gbps', x0 - 7, y(TARGET)); ctx.textAlign = 'left'; ctx.fillText('2 min', x1 + 7, y(TARGET));
    }

    if (playing ? world.t - shown > .3 || world.t < shown : true) { shown = world.t; read.firstChild.textContent = e.rate.toFixed(1) + ' Gbps'; read.classList.toggle('low', !met); }
    return e;
  }
  function advance() { if (k >= N) { world = makeWorld(); k = 0; } world.step(); k++; }

  // ---- Running: twice real time, so people walk at a natural pace ----
  var going = false, last = 0, acc = 0;
  function frame(now) {
    var dt = last ? Math.min(.1, (now - last) / 1000) : 0; last = now; acc += dt * 2;
    while (acc >= DT) { acc -= DT; advance(); }
    var e = world.link(on.ris, on.mra);
    ['ris', 'mra'].forEach(function (n) { glow[n] += (Math.sqrt(e[n] / e.all) - glow[n]) * Math.min(1, dt * 8); });
    phase = (phase + dt * (.3 + e.rate / 3)) % 1;
    cv.style.opacity = Math.max(0, Math.min(1, k / 20, (N - k) / 20));   // the scenario loops: a short fade hides the jump
    draw();
  }
  function kick() { var go = playing && visible && !document.hidden; if (go !== going) { going = go; last = 0; animLoop[go ? 'add' : 'remove'](frame); } }   // the shared loop, see sim-kit.js
  animLoop.changed.push(function () { layout(); draw(); });
  function refresh() { colors(); draw(); }
  for (var i = still ? 740 : 620; i--;) advance();   // start just before someone blocks the link (paused: while they do)
  colors(); setPlay(playing); summary();
  var sized = new ResizeObserver(function () { layout(); draw(); }); sized.observe(fig); sized.observe(bar);   // the bar wraps on very narrow screens
  new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; last = 0; kick(); }).observe(fig);
  document.addEventListener('visibilitychange', function () { last = 0; kick(); });
  new MutationObserver(refresh).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh);
  if (document.fonts) document.fonts.ready.then(draw);
})();
