/* Ayò: the seed board game. Six pits each, four seeds a pit. Sow to the right; a last seed that makes 2 or 3
   in the computer's pits captures them, and so do the pits before it that also hold 2 or 3. */
(function () {
  var A = window.Arcade, root = A.root;
  // Pits 0-5 are yours (left to right), 6-11 are the computer's (right to left as you see them).
  function side(i) { return i < 6 ? 0 : 1; }
  function total(b, p) { var s = 0; for (var i = p * 6; i < p * 6 + 6; i++) s += b[i]; return s; }
  function play(st, i) {
    var b = st.b.slice(), won = st.won.slice(), p = st.turn, n = b[i], j = i, path = []; b[i] = 0;
    while (n) { j = (j + 1) % 12; if (j === i) continue; b[j]++; path.push(j); n--; }
    var got = [], k = j; while (side(k) !== p && (b[k] === 2 || b[k] === 3)) { got.push(k); k = (k + 11) % 12; if (got.length === 6) break; }
    var sum = got.reduce(function (a, q) { return a + b[q]; }, 0);
    if (sum && sum === total(b, 1 - p)) { got = []; sum = 0; }          // you may not take everything and leave them hungry
    got.forEach(function (q) { b[q] = 0; }); won[p] += sum;
    return { b: b, won: won, turn: 1 - p, path: path, got: got, sum: sum };
  }
  function moves(st) {
    var p = st.turn, m = []; for (var i = p * 6; i < p * 6 + 6; i++) if (st.b[i]) m.push(i);
    if (total(st.b, 1 - p) === 0) m = m.filter(function (i) { return total(play(st, i).b, 1 - p) > 0; });   // feed an empty side if you can
    return m;
  }
  function finished(st) { return st.won[0] > 24 || st.won[1] > 24 || !moves(st).length; }
  function settle(st) { return [st.won[0] + total(st.b, 0), st.won[1] + total(st.b, 1)]; }
  function value(st, depth, a, z) {
    if (finished(st)) { var f = settle(st); return (f[1] - f[0]) * 10; }
    if (!depth) return (st.won[1] - st.won[0]) * 4 + (total(st.b, 1) - total(st.b, 0)) * .25;
    var ms = moves(st), v = st.turn ? -1e9 : 1e9;
    for (var i = 0; i < ms.length; i++) { var w = value(play(st, ms[i]), depth - 1, a, z); if (st.turn) { v = Math.max(v, w); a = Math.max(a, v); } else { v = Math.min(v, w); z = Math.min(z, v); } if (a >= z) break; }
    return v;
  }
  function think(st, level) {
    var ms = moves(st); if (level === 0 && Math.random() < .45) return ms[Math.floor(Math.random() * ms.length)];
    var best = -1e9, pick = ms[0]; ms.forEach(function (m) { var v = value(play(st, m), [1, 3, 6][level], -1e9, 1e9) + Math.random() * .3; if (v > best) { best = v; pick = m; } }); return pick;
  }
  if (window.AYO_TEST) { window.Ayo = { play: play, moves: moves, finished: finished, settle: settle, think: think }; return; }

  var css = '<style>.ay{max-width:560px;margin:0 auto}.ay-b{background:linear-gradient(#9a5f2f,#6f3f1c);border:3px solid #4d2a11;border-radius:34px;padding:14px;box-shadow:inset 0 3px 0 rgba(255,255,255,.18)}.ay-r{display:grid;grid-template-columns:repeat(6,1fr);gap:7px}.ay-r+.ay-r{margin-top:12px}' +
    '.ay-p{position:relative;display:block!important;width:100%;min-width:0!important;aspect-ratio:1;border:0;border-radius:50%;background:radial-gradient(circle at 50% 35%,#3a1f0c,#57310f 70%,#7a4a22);box-shadow:inset 0 5px 9px rgba(0,0,0,.6);cursor:default;padding:0}.ay-p.can{cursor:pointer;outline:3px solid #f5b80e;outline-offset:-1px}.ay-p.can:hover{filter:brightness(1.3)}.ay-p:focus-visible{outline:4px solid #fff}.ay-p.last{outline:3px solid #7dd3fc}.ay-p.got{outline:3px solid #4ade80}' +
    '.ay-p i{position:absolute;width:19%;height:19%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e8eef0,#93a5a2 60%,#5d6f6d)}.ay-p b{position:absolute;right:2%;bottom:0;min-width:1.35em;padding:0 .25em;border-radius:99px;background:rgba(10,8,5,.82);color:#fff;font-size:.78rem;line-height:1.35em}.ay-s{display:flex;justify-content:space-between;gap:1rem;margin:.6rem 0;font-weight:700}</style>';
  var SPOT = [[40, 40], [22, 30], [58, 28], [28, 56], [56, 56], [40, 16], [40, 66], [12, 46], [70, 44], [22, 14], [60, 12], [16, 66], [64, 68]];
  function pit(st, i, can, hl) {
    var n = st.b[i], s = ''; for (var k = 0; k < Math.min(n, SPOT.length); k++) s += '<i style="left:' + SPOT[k][0] + '%;top:' + SPOT[k][1] + '%"></i>';
    return '<button type="button" class="ay-p' + (can ? ' can' : '') + (hl || '') + '" data-i="' + i + '"' + (can ? '' : ' disabled') + ' aria-label="' + (side(i) ? 'Computer' : 'Your') + ' pit ' + (side(i) ? 12 - i : i + 1) + ', ' + n + ' seeds">' + s + '<b>' + n + '</b></button>';
  }
  function start(level) {
    var st = { b: Array(12).fill(4), won: [0, 0], turn: 0 }, busy = false, count = 0, note = 'Your turn. Pick one of your pits.', mark = {};
    function render() {
      var ms = !busy && !st.turn ? moves(st) : [], hl = function (i) { return (mark.got || []).indexOf(i) >= 0 ? ' got' : mark.last === i ? ' last' : ''; };
      var top = '', bot = ''; for (var i = 11; i > 5; i--) top += pit(st, i, false, hl(i)); for (i = 0; i < 6; i++) bot += pit(st, i, ms.indexOf(i) >= 0, hl(i));
      root.innerHTML = css + '<div class="ay"><div class="ay-s"><span>Computer: ' + st.won[1] + '</span><span>First to 25 wins</span></div><div class="ay-b"><div class="ay-r">' + top + '</div><div class="ay-r">' + bot + '</div></div><div class="ay-s"><span>You: ' + st.won[0] + '</span></div><p class="text-center text-sm" role="status">' + A.esc(note) + '</p></div>';
      root.querySelectorAll('.can').forEach(function (b) { b.onclick = function () { go(Number(b.dataset.i)); }; });
    }
    function sow(i, done) {                       // drop the seeds one at a time so you can follow the move
      var end = play(st, i), b = st.b.slice(), k = 0; busy = true; b[i] = 0; mark = {};
      var show = function () { var keep = st.b; st.b = b; render(); st.b = keep; };
      show(); var step = Math.max(45, Math.min(170, 1300 / end.path.length));
      var h = setInterval(function () { if (!root.isConnected) return clearInterval(h); b[end.path[k]]++; mark = { last: end.path[k] }; k++; show(); if (k >= end.path.length) { clearInterval(h); setTimeout(function () { mark = { last: end.path[k - 1], got: end.got }; st = end; busy = false; count++; done(end); }, 220); } }, step);
    }
    function ended() { if (!finished(st) && count < 160) return false; var f = settle(st), pts = Math.min(700, f[0] * 10 + (f[0] > f[1] ? 100 + level * 60 : 0)); note = f[0] > f[1] ? 'You win ' + f[0] + ' to ' + f[1] + '!' : f[0] === f[1] ? 'A draw, 24 each.' : 'Computer wins ' + f[1] + ' to ' + f[0] + '.'; busy = true; render(); setTimeout(function () { A.over('ayo', pts, menu); }, 1700); return true; }
    function go(i) { if (busy || st.turn) return; sow(i, function (e) { if (ended()) return; note = (e.sum ? 'You took ' + e.sum + ' seeds. ' : '') + 'Computer is thinking…'; busy = true; render(); setTimeout(function () { sow(think(st, level), function (r) { if (ended()) return; note = (r.sum ? 'Computer took ' + r.sum + ' seeds. ' : '') + 'Your turn.'; render(); var f = root.querySelector('.can'); if (f) f.focus({ preventScroll: true }); }); }, 450); }); }
    render();
  }
  function menu() {
    root.innerHTML = '<div class="text-center py-6 max-w-md mx-auto"><p class="text-5xl" aria-hidden="true">🫘</p><p class="mt-3 text-sm">Pick a pit on your side and its seeds are dropped one by one to the right. If your last seed makes 2 or 3 in the computer’s pits, you capture them. First to 25 seeds wins.</p><div class="mt-5 grid gap-2 sm:grid-cols-3">' +
      ['Easy', 'Normal', 'Ayò champion'].map(function (n, i) { return '<button data-l="' + i + '" class="' + A.btn + '">' + n + '</button>'; }).join('') + '</div></div>';
    root.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { start(Number(b.dataset.l)); }; });
  }
  menu();
})();
