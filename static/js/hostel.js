// The exam-night block on the front page. 24 topics at 45 minutes each, shared
// equally over the nights you have left, reading from 8pm and never past 6am.
(function () {
  var wrap = document.getElementById('exam-block');
  if (!wrap) return;
  var range = wrap.querySelector('input'), wall = wrap.querySelector('.block-wall');
  var say = wrap.querySelector('[data-say]'), scene = wrap.querySelector('.block-scene'), sun = wrap.querySelector('.block-sun');
  var TOPICS = 24, MIN = 45, MOST = 13; // 13 topics fit between 8pm and 6am
  var SKY = ['#150f26', '#221742', '#3a2560', '#75427c', '#d9736b', '#ff9d6b'];
  var cells = [];
  for (var n = 14; n >= 1; n--) {
    var d = document.createElement('div');
    d.className = 'block-night';
    d.innerHTML = '<span class="win"></span><b></b>' + (n === 1 ? 'last<i> night</i>' : n + '<i> to go</i>');
    wall.appendChild(d);
    cells.push({ n: n, win: d.firstChild, time: d.children[1] });
  }
  function clock(min) {
    var h = (20 + Math.floor(min / 60)) % 24, m = Math.round(min % 60);
    return (h % 12 || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h >= 12 ? 'pm' : 'am');
  }
  function draw() {
    var nights = +range.value, base = Math.floor(TOPICS / nights), extra = TOPICS % nights, latest = 0, missed = 0;
    cells.forEach(function (c) {
      var topics = 0;
      if (c.n <= nights) topics = base + (nights - c.n < extra ? 1 : 0);
      if (topics > MOST) { missed += topics - MOST; topics = MOST; }
      var mins = topics * MIN;
      latest = Math.max(latest, mins);
      c.win.className = 'win' + (mins ? ' on' : '');
      c.time.innerHTML = mins ? clock(mins).replace(/([ap]m)/, '<i>$1</i>') : '&nbsp;';
    });
    var late = Math.max(0, Math.min(5, Math.round((latest - 180) / 80)));
    scene.style.backgroundColor = SKY[late];
    sun.style.top = missed ? '0.6rem' : latest > 520 ? '2.6rem' : '100%';
    var bed = clock(latest), txt;
    if (missed) txt = 'Start the night before and you read till daybreak. At 6am there are still ' + missed + ' topics left, and the exam is at 9.';
    else if (nights === 2) txt = 'Start 2 nights before and the light goes off at ' + bed + ', twice.';
    else if (latest > 270) txt = 'Start ' + nights + ' nights before and you are up till ' + bed + ' on every one of them.';
    else txt = 'Start ' + nights + ' nights before and your light is off by ' + bed + '. Every topic is covered and you sleep.';
    say.textContent = txt;
    range.setAttribute('aria-valuetext', nights + (nights === 1 ? ' night before' : ' nights before'));
  }
  var touched = false;
  range.addEventListener('input', function () { touched = true; draw(); });
  ['pointerdown', 'keydown'].forEach(function (e) { range.addEventListener(e, function () { touched = true; }); });
  draw();
  // Once, when it first comes into view, slide from cramming to a planned fortnight.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) return;
    io.disconnect();
    var t = setTimeout(function step() {
      if (touched || +range.value >= 10) return;
      range.value = +range.value + 1; draw();
      t = setTimeout(step, 330);
    }, 2600);
  }, { threshold: 0.6 });
  io.observe(wall);
})();
