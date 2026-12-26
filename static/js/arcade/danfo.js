/* Danfo Dash: three lanes, potholes, go-slow traffic and passengers to pick up. */
(function () {
  var A = window.Arcade, root = A.root, W = 360, H = 520, LANE = 86, X0 = 51;
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); }
  function lx(l) { return X0 + LANE * l + LANE / 2; }

  function bus(c, x, y, tilt, hurt) {
    c.save(); c.translate(x, y); c.rotate(tilt);
    c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, -25, -42, 56, 94, 10);
    c.fillStyle = '#17191e'; [[-29, -32], [23, -32], [-29, 20], [23, 20]].forEach(function (p) { rr(c, p[0], p[1], 6, 18, 2); });
    c.fillStyle = hurt ? '#ff8a5c' : '#f5b80e'; rr(c, -26, -46, 52, 92, 10);
    c.fillStyle = '#17191e'; c.fillRect(-26, -8, 52, 4); c.fillRect(-26, 2, 52, 4);
    c.fillStyle = '#9ed3ea'; rr(c, -20, -36, 40, 15, 4); c.fillStyle = '#5f8ea3'; rr(c, -19, 30, 38, 9, 3);
    c.fillStyle = '#7a4b22'; c.fillRect(-15, 10, 18, 15); c.fillStyle = '#1d4ed8'; c.fillRect(4, 12, 11, 12);
    c.fillStyle = '#fff7d6'; c.fillRect(-23, -47, 9, 4); c.fillRect(14, -47, 9, 4); c.fillStyle = '#dc2626'; c.fillRect(-23, 43, 9, 4); c.fillRect(14, 43, 9, 4);
    c.restore();
  }
  var DRAW = {
    pothole: function (c, x, y) { c.fillStyle = '#23262c'; c.beginPath(); c.ellipse(x, y, 27, 17, .1, 0, 7); c.fill(); c.fillStyle = '#5b6f7f'; c.beginPath(); c.ellipse(x + 2, y + 3, 18, 9, .1, 0, 7); c.fill(); },
    car: function (c, x, y, o) { c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, x - 22, y - 36, 50, 80, 12); c.fillStyle = o.col; rr(c, x - 24, y - 40, 48, 80, 13); c.fillStyle = '#1f2a36'; rr(c, x - 18, y - 22, 36, 15, 4); rr(c, x - 17, y + 18, 34, 10, 4); c.fillStyle = '#ef4444'; c.fillRect(x - 21, y + 35, 9, 4); c.fillRect(x + 12, y + 35, 9, 4); },
    goat: function (c, x, y, o, t) { c.save(); c.translate(x + Math.sin(t * 3) * 5, y); c.fillStyle = '#f3ead9'; c.beginPath(); c.ellipse(0, 0, 18, 11, 0, 0, 7); c.fill(); c.beginPath(); c.arc(19, -6, 7, 0, 7); c.fill(); c.fillStyle = '#6b4a2b'; c.beginPath(); c.ellipse(-4, -2, 8, 6, 0, 0, 7); c.fill(); c.strokeStyle = '#3b2a1a'; c.lineWidth = 3; [-10, -4, 6, 12].forEach(function (d, i) { c.beginPath(); c.moveTo(d, 9); c.lineTo(d + Math.sin(t * 9 + i) * 3, 19); c.stroke(); }); c.restore(); },
    block: function (c, x, y) { c.fillStyle = '#e5e7eb'; rr(c, x - 34, y - 11, 68, 22, 3); c.fillStyle = '#dc2626'; for (var i = 0; i < 4; i++) c.fillRect(x - 34 + i * 18, y - 11, 9, 22); },
    rider: function (c, x, y, o, t) { var b = Math.sin(t * 7 + x) * 3; c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.arc(x, y, 25, 0, 7); c.fill(); c.fillStyle = o.col; rr(c, x - 10, y - 5 + b, 20, 21, 7); c.fillStyle = '#6b3f1d'; c.beginPath(); c.arc(x, y - 13 + b, 9, 0, 7); c.fill(); c.strokeStyle = '#6b3f1d'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + 8, y + b); c.lineTo(x + 17, y - 15 - b); c.stroke(); }
  };

  function start() {
    root.innerHTML = '<div class="text-center"><p class="text-sm mb-2"><b id="d-s">0</b> points · <b id="d-p">0</b> passengers · <span id="d-l" aria-label="lives">❤️❤️❤️</span></p>' +
      '<canvas id="d-c" width="' + W * 2 + '" height="' + H * 2 + '" role="img" aria-label="Danfo Dash road" class="mx-auto rounded-xl touch-none max-w-full" style="width:360px;max-height:66vh;object-fit:contain"></canvas>' +
      '<p class="text-xs text-slate-500 dark:text-slate-400 mt-2">Tap the left or right side of the road, or use the arrow keys.</p></div>';
    var cv = document.getElementById('d-c'), c = cv.getContext('2d'); c.scale(2, 2);
    var lane = 1, x = lx(1), dist = 0, riders = 0, lives = 3, hurt = 0, things = [], pops = [], gap = 0, t = 0, last = 0, over = false, raf, shown = '';
    var cols = ['#0e7490', '#7c3aed', '#e5e7eb', '#166534', '#b91c1c'], cloth = ['#db2777', '#16a34a', '#2563eb', '#ea580c'];
    function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
    function move(d) { lane = Math.max(0, Math.min(2, lane + d)); }
    function key(e) { var k = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[e.key]; if (k) { e.preventDefault(); if (!e.repeat) move(k); } }
    document.addEventListener('keydown', key);
    cv.addEventListener('pointerdown', function (e) { var r = cv.getBoundingClientRect(); move(e.clientX - r.left < r.width / 2 ? -1 : 1); });
    function points() { return Math.min(5000, Math.floor(dist / 40) + riders * 25); }
    function spawn() {
      // never block all three lanes: one lane stays open, and sometimes holds a passenger
      var open = Math.floor(Math.random() * 3), n = dist > 5000 && Math.random() < .55 ? 2 : 1, lanes = [0, 1, 2].filter(function (l) { return l !== open; });
      if (n === 1) lanes = [pick(lanes)];
      lanes.forEach(function (l) { things.push({ k: pick(['pothole', 'pothole', 'car', 'car', 'goat', 'block']), l: l, y: -60, col: pick(cols) }); });
      if (Math.random() < .5) things.push({ k: 'rider', l: open, y: -60, col: pick(cloth) });
    }
    function draw() {
      c.fillStyle = '#3f8a45'; c.fillRect(0, 0, W, H); c.fillStyle = '#a8653a'; c.fillRect(X0 - 24, 0, LANE * 3 + 48, H); c.fillStyle = '#474c55'; c.fillRect(X0, 0, LANE * 3, H);
      c.fillStyle = '#f8fafc'; for (var i = -1; i < 9; i++) { var y = i * 70 + dist % 70; c.fillRect(X0 + LANE - 2, y, 4, 34); c.fillRect(X0 + LANE * 2 - 2, y, 4, 34); }
      for (i = -1; i < 5; i++) { y = i * 150 + dist % 150; [[11, 0], [W - 11, 75]].forEach(function (p) { c.fillStyle = '#2d6e34'; c.beginPath(); c.arc(p[0], y + p[1], 17, 0, 7); c.fill(); c.fillStyle = '#57a84f'; c.beginPath(); c.arc(p[0] - 4, y + p[1] - 5, 9, 0, 7); c.fill(); }); }
      things.forEach(function (o) { DRAW[o.k](c, lx(o.l), o.y, o, t); });
      if (!(hurt > 0 && Math.floor(t * 14) % 2)) bus(c, x, H - 88, (lx(lane) - x) * .006, hurt > 0);
      c.textAlign = 'center'; c.font = '700 16px system-ui,sans-serif'; pops.forEach(function (p) { c.fillStyle = p.col; c.globalAlpha = Math.max(0, p.life); c.fillText(p.s, p.x, p.y); c.globalAlpha = 1; });
    }
    function frame(ts) {
      if (over) return; var dt = Math.min(.04, (ts - last) / 1000 || 0); last = ts;
      if (!document.hidden) {
        t += dt; hurt -= dt; var v = Math.min(640, 250 + dist / 55) * (hurt > 0 ? .55 : 1); dist += v * dt; gap -= v * dt; x += (lx(lane) - x) * Math.min(1, dt * 14);
        if (gap <= 0) { spawn(); gap = Math.max(195, 300 - dist / 200); }
        things.forEach(function (o) {
          o.y += v * dt * (o.k === 'car' ? .78 : 1);
          if (o.hit || Math.abs(o.y - (H - 88)) > (o.k === 'car' ? 74 : 50) || Math.abs(lx(o.l) - x) > 42) return;
          if (o.k === 'rider') { o.hit = o.gone = true; riders++; pops.push({ s: pick(['Enter with your change!', 'O wa o!', '+25']), x: x, y: H - 150, life: 1, col: '#fde047' }); }
          else if (hurt <= 0) { o.hit = true; lives--; hurt = 1.3; pops.push({ s: pick(['Ah ah!', 'Jeez!', 'Oga, easy!']), x: x, y: H - 150, life: 1, col: '#fecaca' }); }
        });
        things = things.filter(function (o) { return !o.gone && o.y < H + 80; }); pops.forEach(function (p) { p.y -= 45 * dt; p.life -= dt; }); pops = pops.filter(function (p) { return p.life > 0; });
        draw(); var sig = points() + '|' + riders + '|' + lives;
        if (sig !== shown) { shown = sig; document.getElementById('d-s').textContent = points(); document.getElementById('d-p').textContent = riders; document.getElementById('d-l').textContent = '❤️'.repeat(Math.max(0, lives)) || '💥'; }
        if (lives <= 0) { over = true; document.removeEventListener('keydown', key); cancelAnimationFrame(raf); return setTimeout(function () { A.over('danfo', points(), start); }, 500); }
      }
      raf = requestAnimationFrame(frame);
    }
    draw(); raf = requestAnimationFrame(frame);
  }
  root.innerHTML = '<div class="text-center py-10"><p class="text-5xl" aria-hidden="true">🚐</p><p class="mt-3 mb-5 text-sm">You have three lives. Pick up passengers for 25 points each.</p><button id="go" class="' + A.btn + '">Start driving</button></div>';
  document.getElementById('go').onclick = start;
})();
