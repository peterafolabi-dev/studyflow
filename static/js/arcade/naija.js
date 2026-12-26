/* Know Your Naija: ten timed questions about states, capitals, food, language and history. */
(function () {
  var A = window.Arcade, root = A.root, SECS = 12;
  var CAP = { Abia: 'Umuahia', Adamawa: 'Yola', 'Akwa Ibom': 'Uyo', Anambra: 'Awka', Bauchi: 'Bauchi', Bayelsa: 'Yenagoa', Benue: 'Makurdi', Borno: 'Maiduguri', 'Cross River': 'Calabar', Delta: 'Asaba', Ebonyi: 'Abakaliki', Edo: 'Benin City', Ekiti: 'Ado-Ekiti', Enugu: 'Enugu', Gombe: 'Gombe', Imo: 'Owerri', Jigawa: 'Dutse', Kaduna: 'Kaduna', Kano: 'Kano', Katsina: 'Katsina', Kebbi: 'Birnin Kebbi', Kogi: 'Lokoja', Kwara: 'Ilorin', Lagos: 'Ikeja', Nasarawa: 'Lafia', Niger: 'Minna', Ogun: 'Abeokuta', Ondo: 'Akure', Osun: 'Osogbo', Oyo: 'Ibadan', Plateau: 'Jos', Rivers: 'Port Harcourt', Sokoto: 'Sokoto', Taraba: 'Jalingo', Yobe: 'Damaturu', Zamfara: 'Gusau' };
  var GEN = [
    ['In which year did Nigeria gain independence?', '1960', '1957', '1963', '1970'], ['Which two rivers meet at Lokoja?', 'Niger and Benue', 'Niger and Kaduna', 'Benue and Cross', 'Ogun and Osun'],
    ['Olumo Rock is in which city?', 'Abeokuta', 'Ibadan', 'Jos', 'Akure'], ['Zuma Rock stands near which city?', 'Abuja', 'Lagos', 'Kano', 'Enugu'],
    ['Who won the Nobel Prize in Literature in 1986?', 'Wole Soyinka', 'Chinua Achebe', 'Ben Okri', 'Buchi Emecheta'], ['Who designed Nigeria’s flag?', 'Taiwo Akinkunmi', 'Nnamdi Azikiwe', 'Herbert Macaulay', 'Ben Enwonwu'],
    ['Who wrote “Half of a Yellow Sun”?', 'Chimamanda Ngozi Adichie', 'Sefi Atta', 'Flora Nwapa', 'Chinua Achebe'], ['What is tuwo shinkafa made from?', 'Rice', 'Yam', 'Beans', 'Plantain'],
    ['Moi moi is made from what?', 'Beans', 'Corn', 'Cassava', 'Rice'], ['Garri is made from what?', 'Cassava', 'Yam', 'Millet', 'Maize'], ['Suya is best described as what?', 'Spiced grilled meat', 'Fried dough', 'Pounded yam', 'Fermented locust beans'],
    ['Afang soup is most linked with which people?', 'Ibibio and Efik', 'Tiv', 'Hausa', 'Nupe'], ['Who is known as the father of Afrobeat?', 'Fela Kuti', 'King Sunny Adé', 'Ebenezer Obey', 'Victor Uwaifo'],
    ['Yankari Game Reserve is in which state?', 'Bauchi', 'Plateau', 'Borno', 'Kwara'], ['The Argungu Fishing Festival is held in which state?', 'Kebbi', 'Sokoto', 'Niger', 'Kogi'], ['Ariaria Market is in which city?', 'Aba', 'Onitsha', 'Owerri', 'Nnewi'],
    ['Which festival is held in Osogbo each year?', 'Osun-Osogbo', 'Eyo', 'Durbar', 'Ofala'], ['“Ina kwana?” is a morning greeting in which language?', 'Hausa', 'Yoruba', 'Igbo', 'Tiv'], ['“Ẹ káàárọ̀” means what in Yoruba?', 'Good morning', 'Thank you', 'Goodbye', 'Welcome'],
    ['“Daalụ” means what in Igbo?', 'Thank you', 'Good night', 'Come here', 'Sorry'], ['Which city became the capital of Nigeria in 1991?', 'Abuja', 'Lagos', 'Kaduna', 'Calabar'], ['How many states does Nigeria have?', '36', '30', '37', '34'],
    ['Who is on the ₦500 note?', 'Nnamdi Azikiwe', 'Obafemi Awolowo', 'Ahmadu Bello', 'Murtala Mohammed'], ['The Nok terracottas were first found in which state?', 'Kaduna', 'Osun', 'Edo', 'Kano'], ['Nigeria won Olympic gold in men’s football in which year?', '1996', '1994', '2000', '2008'],
    ['Agbada is what?', 'A wide flowing robe', 'A drum', 'A soup', 'A dance'], ['Which drum is called the “talking drum”?', 'Gángan', 'Udu', 'Ekwe', 'Ogene']];
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function build() {
    var qs = shuffle(GEN).slice(0, 5).map(function (g) { return { q: g[0], a: g[1], o: shuffle(g.slice(1)) }; });
    shuffle(Object.keys(CAP)).slice(0, 5).forEach(function (s, i) {
      if (i % 2 && CAP[s] !== s) { var o = shuffle(Object.keys(CAP).filter(function (k) { return k !== s; })).slice(0, 3); qs.push({ q: CAP[s] + ' is the capital of which state?', a: s, o: shuffle(o.concat(s)) }); }
      else { var c = shuffle(Object.keys(CAP).filter(function (k) { return k !== s; })).slice(0, 3).map(function (k) { return CAP[k]; }); qs.push({ q: 'What is the capital of ' + s + ' State?', a: CAP[s], o: shuffle(c.concat(CAP[s])) }); }
    });
    return shuffle(qs);
  }
  function start() {
    var qs = build(), n = 0, score = 0, timer;
    function ask() {
      if (n >= qs.length) return A.over('naija', score, start);
      var q = qs[n], left = SECS, done = false;
      root.innerHTML = '<div class="max-w-xl mx-auto"><div class="flex justify-between text-sm"><span>Question ' + (n + 1) + ' of ' + qs.length + '</span><span>Score <b>' + score + '</b></span></div><div class="mt-2 h-2 rounded-full overflow-hidden bg-slate-700"><div id="k-t" class="h-full" style="width:100%;background:#f5b80e;transition:width .1s linear"></div></div>' +
        '<h2 class="font-display text-xl font-bold mt-5 mb-4">' + A.esc(q.q) + '</h2><div class="grid gap-2">' + q.o.map(function (o, i) { return '<button data-o="' + i + '" class="' + A.optBtn + '">' + A.esc(o) + '</button>'; }).join('') + '</div><p id="k-m" class="mt-4 text-sm min-h-[1.5rem]" role="status"></p></div>';
      function answer(i) {
        if (done) return; done = true; clearInterval(timer); var ok = i >= 0 && q.o[i] === q.a, gain = ok ? 100 + Math.round(50 * left / SECS) : 0; score += gain;
        root.querySelectorAll('[data-o]').forEach(function (b, k) { b.disabled = true; if (q.o[k] === q.a) b.style.cssText = 'background:#14532d;color:#fff;border-color:#4ade80'; else if (k === i) b.style.cssText = 'background:#7f1d1d;color:#fff;border-color:#f87171'; });
        document.getElementById('k-m').textContent = ok ? 'Correct! +' + gain : (i < 0 ? 'Time up. ' : 'Not quite. ') + 'It is ' + q.a + '.'; n++; setTimeout(ask, ok ? 900 : 1900);
      }
      root.querySelectorAll('[data-o]').forEach(function (b) { b.onclick = function () { answer(Number(b.dataset.o)); }; });
      timer = setInterval(function () { left -= .1; var t = document.getElementById('k-t'); if (!t) return clearInterval(timer); t.style.width = Math.max(0, left / SECS * 100) + '%'; if (left <= 0) answer(-1); }, 100);
    }
    ask();
  }
  root.innerHTML = '<div class="text-center py-10"><p class="text-5xl" aria-hidden="true">🇳🇬</p><p class="mt-3 mb-5 text-sm">Ten questions, 12 seconds each. Faster answers score more.</p><button id="go" class="' + A.btn + '">Start</button></div>';
  document.getElementById('go').onclick = start;
})();
