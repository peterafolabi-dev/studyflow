/* Study Studio: renders AI-built study assets in the browser. Audio and narration use the free built-in speech voices. */
(function () {
  var host = document.getElementById('studio'), out = document.getElementById('studio-out');
  if (!host) return;
  var BASE = host.dataset.base, cache = {}, speakToken = 0;
  var btn = 'rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold px-4 py-2 text-sm transition';
  var ghost = 'rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition';
  function esc(t) { var d = document.createElement('div'); d.textContent = t == null ? '' : t; return d.innerHTML; }
  function csrf() { var m = document.cookie.match(/csrftoken=([^;]+)/); return m ? decodeURIComponent(m[1]) : ''; }
  function stopSpeech() { speakToken++; if (window.speechSynthesis) speechSynthesis.cancel(); }

  function load(kind, force) {
    stopSpeech();
    document.querySelectorAll('.studio-tab').forEach(function (t) { t.classList.toggle('border-brand-500', t.dataset.kind === kind); });
    if (cache[kind] && !force) return render(kind, cache[kind]);
    out.innerHTML = '<p class="text-sm text-slate-500">Building it from your document… this takes a few seconds.</p>';
    fetch(BASE + kind + '/', { method: 'POST', headers: { 'X-CSRFToken': csrf() } })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) { out.innerHTML = '<p class="text-sm text-rose-600">' + esc(res.d.error || 'Something went wrong.') + '</p><button id="retry" class="mt-3 ' + btn + '">Try again</button>'; document.getElementById('retry').onclick = function () { load(kind, true); }; return; }
        cache[kind] = res.d.data; render(kind, res.d.data);
      }).catch(function () { out.innerHTML = '<p class="text-sm text-rose-600">Could not reach the server. Check your connection.</p>'; });
  }

  function download(canvas, name) { var a = document.createElement('a'); a.download = name; a.href = canvas.toDataURL('image/png'); a.click(); }

  /* ---------- Mind map (SVG tree) ---------- */
  function mindmap(d) {
    var rowH = 34, gap = 22, leftW = 170, midW = 190, childW = 230, y = 20, nodes = [], links = [], colors = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#6366f1', '#14b8a6'];
    d.branches.forEach(function (b, i) {
      var top = y, kids = b.children.length ? b.children : [''];
      kids.forEach(function (c, k) { if (c) nodes.push({ x: leftW + midW + 30, y: y, w: childW, t: c, c: colors[i % 7], kid: 1 }); y += rowH; });
      var by = top + (kids.length * rowH - rowH) / 2;
      nodes.push({ x: leftW, y: by, w: midW, t: b.title, c: colors[i % 7] });
      links.push({ x1: leftW - 10, y1: 0, x2: leftW, y2: by + 14, c: colors[i % 7] });
      b.children.forEach(function (c, k) { links.push({ x1: leftW + midW, y1: by + 14, x2: leftW + midW + 30, y2: top + k * rowH + 14, c: colors[i % 7] }); });
      y += gap;
    });
    var H = Math.max(y, 120), cy = H / 2, W = leftW + midW + 30 + childW + 20;
    links.forEach(function (l) { if (l.y1 === 0) l.y1 = cy; });
    var svg = '<svg id="mm" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" style="max-width:100%;height:auto;font-family:Inter,Arial,sans-serif;background:#fff">';
    links.forEach(function (l) { var mx = (l.x1 + l.x2) / 2; svg += '<path d="M' + l.x1 + ' ' + l.y1 + ' C' + mx + ' ' + l.y1 + ' ' + mx + ' ' + l.y2 + ' ' + l.x2 + ' ' + l.y2 + '" fill="none" stroke="' + l.c + '" stroke-width="2"/>'; });
    svg += '<rect x="4" y="' + (cy - 22) + '" width="' + (leftW - 14) + '" height="44" rx="12" fill="#4c1d95"/><foreignObject x="8" y="' + (cy - 20) + '" width="' + (leftW - 22) + '" height="40"><div xmlns="http://www.w3.org/1999/xhtml" style="color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;height:40px;text-align:center;line-height:1.1">' + esc(d.center) + '</div></foreignObject>';
    nodes.forEach(function (n) {
      svg += '<rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="28" rx="8" fill="' + (n.kid ? '#fff' : n.c) + '" stroke="' + n.c + '"/>' +
        '<foreignObject x="' + (n.x + 6) + '" y="' + n.y + '" width="' + (n.w - 12) + '" height="28"><div xmlns="http://www.w3.org/1999/xhtml" style="color:' + (n.kid ? '#1e293b' : '#fff') + ';font-size:' + (n.kid ? 11 : 12) + 'px;font-weight:' + (n.kid ? 500 : 700) + ';display:flex;align-items:center;height:28px;line-height:1.1;overflow:hidden">' + esc(n.t) + '</div></foreignObject>';
    });
    return svg + '</svg>';
  }
  function renderMindmap(d) {
    out.innerHTML = '<div class="flex flex-wrap gap-2 mb-4"><button id="dl" class="' + btn + '">Save as image</button><button id="re" class="' + ghost + '">Regenerate</button></div><div class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">' + mindmap(d) + '</div>';
    document.getElementById('re').onclick = function () { load('mindmap', true); };
    document.getElementById('dl').onclick = function () {
      var svg = document.getElementById('mm'), vb = svg.viewBox.baseVal, scale = 2;
      var clone = svg.cloneNode(true); clone.setAttribute('width', vb.width); clone.setAttribute('height', vb.height);
      var img = new Image(), url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
      img.onload = function () { var c = document.createElement('canvas'); c.width = vb.width * scale; c.height = vb.height * scale; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); download(c, 'mind-map.png'); };
      img.src = url;
    };
  }

  /* ---------- Report ---------- */
  function renderReport(d) {
    var html = '<h2 class="font-display text-2xl font-bold">' + esc(d.title) + '</h2>';
    if (d.intro) html += '<p class="mt-3 text-slate-700 dark:text-slate-300">' + esc(d.intro) + '</p>';
    d.sections.forEach(function (s) { html += '<h3 class="font-display text-lg font-bold mt-5">' + esc(s.heading) + '</h3><p class="mt-1 whitespace-pre-line text-slate-700 dark:text-slate-300">' + esc(s.body) + '</p>'; });
    if (d.conclusion) html += '<h3 class="font-display text-lg font-bold mt-5">Conclusion</h3><p class="mt-1 text-slate-700 dark:text-slate-300">' + esc(d.conclusion) + '</p>';
    out.innerHTML = '<div class="flex flex-wrap gap-2 mb-4"><button id="pr" class="' + btn + '">Print / save as PDF</button><button id="cp" class="' + ghost + '">Copy text</button><button id="re" class="' + ghost + '">Regenerate</button></div><article id="rep">' + html + '</article>';
    document.getElementById('re').onclick = function () { load('report', true); };
    document.getElementById('cp').onclick = function () { navigator.clipboard && navigator.clipboard.writeText(document.getElementById('rep').innerText).then(function () { document.getElementById('cp').textContent = 'Copied ✓'; }); };
    document.getElementById('pr').onclick = function () {
      var w = window.open('', '_blank'); if (!w) return;
      w.document.write('<html><head><title>' + esc(d.title) + '</title><style>body{font-family:Georgia,serif;max-width:720px;margin:32px auto;padding:0 16px;line-height:1.6;color:#111}h2{font-size:26px}h3{margin-top:22px}</style></head><body>' + document.getElementById('rep').innerHTML + '</body></html>');
      w.document.close(); w.focus(); w.print();
    };
  }

  /* ---------- Infographic ---------- */
  function renderInfographic(d) {
    var html = '<div id="info" style="background:linear-gradient(160deg,#0f172a,#312e81);color:#fff;padding:28px;border-radius:20px;font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto">' +
      '<p style="font-size:11px;letter-spacing:3px;color:#a5b4fc;font-weight:700">STUDYFLOW · STUDY GUIDE</p><h2 style="font-size:26px;font-weight:800;margin:8px 0 4px">' + esc(d.title) + '</h2><p style="color:#cbd5e1;font-size:14px">' + esc(d.tagline) + '</p>';
    if (d.stats.length) { html += '<div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap">'; d.stats.forEach(function (s) { html += '<div style="flex:1;min-width:110px;background:#ffffff14;border-radius:14px;padding:12px;text-align:center"><div style="font-size:26px;font-weight:800;color:#a5b4fc">' + esc(s.value) + '</div><div style="font-size:12px;color:#e2e8f0">' + esc(s.label) + '</div></div>'; }); html += '</div>'; }
    if (d.steps.length) { html += '<div style="margin-top:18px">'; d.steps.forEach(function (s, i) { html += '<div style="display:flex;gap:10px;margin-bottom:10px"><div style="flex:none;width:28px;height:28px;border-radius:50%;background:#6366f1;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:13px">' + (i + 1) + '</div><div><div style="font-weight:700;font-size:14px">' + esc(s.title) + '</div><div style="font-size:13px;color:#cbd5e1">' + esc(s.text) + '</div></div></div>'; }); html += '</div>'; }
    if (d.takeaways.length) { html += '<div style="margin-top:14px;background:#ffffff14;border-radius:14px;padding:14px"><div style="font-weight:800;font-size:13px;margin-bottom:6px">KEY TAKEAWAYS</div>'; d.takeaways.forEach(function (t) { html += '<div style="font-size:13px;margin:4px 0">✅ ' + esc(t) + '</div>'; }); html += '</div>'; }
    html += '<p style="margin-top:16px;font-size:11px;color:#94a3b8;text-align:center">studyflow-xt1x.onrender.com</p></div>';
    out.innerHTML = '<div class="flex flex-wrap gap-2 mb-4"><button id="dl" class="' + btn + '">Save as image</button><button id="re" class="' + ghost + '">Regenerate</button></div>' + html;
    document.getElementById('re').onclick = function () { load('infographic', true); };
    document.getElementById('dl').onclick = function () {
      if (!window.html2canvas) { alert('Image export could not load. Take a screenshot instead.'); return; }
      html2canvas(document.getElementById('info'), { scale: 2, backgroundColor: null }).then(function (c) { download(c, 'study-infographic.png'); });
    };
  }

  /* ---------- Speech helpers ---------- */
  function voices() { return window.speechSynthesis ? speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : []; }
  function speakLines(lines, onLine, onDone, rate) {
    if (!window.speechSynthesis) { onDone(); return; }
    var token = ++speakToken, vs = voices(), i = 0;
    function pick(speaker) { if (!vs.length) return null; return speaker === 'Tunde' ? (vs[1] || vs[0]) : vs[0]; }
    (function next() {
      if (token !== speakToken) return;
      if (i >= lines.length) return onDone();
      var l = lines[i], u = new SpeechSynthesisUtterance(l.text);
      var v = pick(l.speaker); if (v) u.voice = v; u.rate = rate(); u.pitch = l.speaker === 'Tunde' ? 0.8 : 1.15;
      u.onstart = function () { onLine(i); }; u.onend = function () { i++; next(); }; u.onerror = function () { i++; next(); };
      speechSynthesis.speak(u);
    })();
  }

  /* ---------- Audio overview ---------- */
  function renderAudio(d) {
    var html = '<div class="flex flex-wrap items-center gap-2 mb-4"><button id="play" class="' + btn + '">▶ Play overview</button><button id="stop" class="' + ghost + '">Stop</button>' +
      '<label class="text-sm text-slate-500 ml-2">Speed <select id="spd" class="rounded-lg border border-slate-300 dark:border-slate-600 dark:bg-slate-900 px-2 py-1"><option value="0.9">Slow</option><option value="1" selected>Normal</option><option value="1.2">Fast</option></select></label><button id="re" class="' + ghost + '">Regenerate</button></div>' +
      '<p class="text-xs text-slate-500 mb-3">Voices come from your phone or browser, so they sound different on each device. Works offline once generated.</p><div id="lines" class="space-y-2">';
    d.script.forEach(function (l, i) { html += '<div data-i="' + i + '" class="rounded-xl px-4 py-3 text-sm bg-slate-50 dark:bg-slate-800"><strong>' + esc(l.speaker) + ':</strong> ' + esc(l.line) + '</div>'; });
    out.innerHTML = html + '</div>';
    function mark(i) { document.querySelectorAll('#lines > div').forEach(function (el) { el.classList.toggle('ring-2', +el.dataset.i === i); el.classList.toggle('ring-brand-500', +el.dataset.i === i); }); var el = document.querySelector('#lines > div[data-i="' + i + '"]'); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    document.getElementById('play').onclick = function () {
      if (!window.speechSynthesis) { alert('Your browser cannot read text aloud. Try Chrome.'); return; }
      speechSynthesis.cancel();
      speakLines(d.script.map(function (l) { return { speaker: l.speaker, text: l.line }; }), mark, function () { mark(-1); }, function () { return parseFloat(document.getElementById('spd').value); });
    };
    document.getElementById('stop').onclick = function () { stopSpeech(); mark(-1); };
    document.getElementById('re').onclick = function () { load('audio', true); };
  }

  /* ---------- Video overview (narrated slides) ---------- */
  function renderVideo(d) {
    var n = d.slides.length, cur = 0, playing = false;
    out.innerHTML = '<div id="stage" class="relative rounded-2xl overflow-hidden text-white" style="background:linear-gradient(160deg,#0f172a,#312e81);aspect-ratio:16/9;min-height:230px"></div>' +
      '<div class="mt-3 h-1.5 rounded bg-slate-200 dark:bg-slate-700"><div id="bar" class="h-1.5 rounded bg-brand-600" style="width:0"></div></div>' +
      '<div class="mt-4 flex flex-wrap items-center gap-2"><button id="pv" class="' + ghost + '">⏮</button><button id="pl" class="' + btn + '">▶ Play with narration</button><button id="nx" class="' + ghost + '">⏭</button><button id="re" class="' + ghost + '">Regenerate</button></div>' +
      '<p class="text-xs text-slate-500 mt-3">A narrated slideshow made in your browser, not a downloadable video file. Use a screen recorder if you want to save it.</p>';
    function show(i) {
      cur = Math.max(0, Math.min(n - 1, i)); var s = d.slides[cur];
      var bl = s.bullets.map(function (b) { return '<li class="mt-2">' + esc(b) + '</li>'; }).join('');
      document.getElementById('stage').innerHTML = '<div class="absolute inset-0 p-5 sm:p-10 flex flex-col justify-center"><p class="text-xs tracking-widest text-indigo-300 font-bold">SLIDE ' + (cur + 1) + ' / ' + n + '</p><h3 class="font-display text-xl sm:text-3xl font-extrabold mt-2">' + esc(s.title) + '</h3><ul class="mt-3 text-sm sm:text-lg text-slate-200 list-disc pl-5">' + bl + '</ul></div>';
      document.getElementById('bar').style.width = ((cur + 1) / n * 100) + '%';
    }
    function pause() { playing = false; stopSpeech(); document.getElementById('pl').textContent = '▶ Play with narration'; }
    function play() {
      if (!window.speechSynthesis) { alert('Your browser cannot read text aloud. You can still click through the slides.'); return; }
      playing = true; document.getElementById('pl').textContent = '⏸ Pause';
      var token = ++speakToken; speechSynthesis.cancel();
      (function go(i) {
        if (token !== speakToken || i >= n) { if (token === speakToken) pause(); return; }
        show(i); var u = new SpeechSynthesisUtterance(d.slides[i].narration || d.slides[i].title), vs = voices(); if (vs[0]) u.voice = vs[0];
        u.onend = function () { setTimeout(function () { go(i + 1); }, 400); }; u.onerror = function () { go(i + 1); };
        speechSynthesis.speak(u);
      })(cur);
    }
    document.getElementById('pl').onclick = function () { playing ? pause() : play(); };
    document.getElementById('pv').onclick = function () { pause(); show(cur - 1); };
    document.getElementById('nx').onclick = function () { pause(); show(cur + 1); };
    document.getElementById('re').onclick = function () { load('video', true); };
    show(0);
  }

  function render(kind, d) { ({ mindmap: renderMindmap, report: renderReport, infographic: renderInfographic, audio: renderAudio, video: renderVideo })[kind](d); }
  document.querySelectorAll('.studio-tab').forEach(function (t) { t.onclick = function () { load(t.dataset.kind); }; });
  if (window.speechSynthesis) speechSynthesis.getVoices();
  window.addEventListener('beforeunload', stopSpeech);
})();
